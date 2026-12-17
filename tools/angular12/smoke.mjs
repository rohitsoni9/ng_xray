import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const tooling = fileURLToPath(new URL('./', import.meta.url));
const tarball = process.argv[2];
if (!tarball) {
  throw new Error('Pass the ng-xray-vision npm tarball as the first argument.');
}
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'ng-xray-angular12-smoke-')));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function startServer(root) {
  return createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const path = resolve(root, pathname === '/' ? 'index.html' : pathname.slice(1));
    try {
      assert(path.startsWith(root + sep));
      const content = readFileSync(path);
      response.setHeader(
        'content-type',
        {
          '.html': 'text/html',
          '.js': 'application/javascript',
          '.json': 'application/json',
        }[extname(path)] ?? 'application/octet-stream',
      );
      response.end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
}

async function verify(url, disabled) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error));
  virtualConsole.on('error', (...args) =>
    errors.push(args.find((arg) => arg?.stack) ?? new Error(args.join(' '))),
  );
  const dom = await JSDOM.fromURL(url, {
    pretendToBeVisual: true,
    runScripts: 'outside-only',
    virtualConsole,
  });
  const { window } = dom;
  const { document } = window;

  try {
    // The fixture emits no dynamic imports. Evaluate its CLI-emitted scripts in index order.
    for (const script of document.querySelectorAll('script[src]')) {
      const response = await fetch(script.src);
      assert(response.ok, `Could not load ${script.src}`);
      try {
        window.eval(await response.text());
      } catch (error) {
        throw new Error(`Browser bundle ${new URL(script.src).pathname} failed: ${error.message}`);
      }
    }

    let target = document.querySelector('#customer');
    const deadline = Date.now() + 5000;
    while (target?.textContent.trim() !== 'Nina Okafor' && Date.now() < deadline) {
      if (errors.length) throw errors[0];
      await setTimeout(20);
      target = document.querySelector('#customer');
    }
    if (errors.length) throw errors[0];
    assert.equal(
      target?.textContent.trim(),
      'Nina Okafor',
      'The app did not render the HTTP response',
    );

    const host = document.querySelector('ng-xray-overlay');
    if (disabled) {
      assert.equal(host, null, 'Production should leave the inspector disabled by default');
      return;
    }
    const overlay = host?.shadowRoot;
    assert(overlay, 'The overlay did not mount');
    assert.equal(
      overlay.querySelector('.count')?.textContent.trim(),
      '1',
      'The interceptor missed the response',
    );
    overlay.querySelector('.pill').click();

    target.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, composed: true }));
    await new Promise((done) => window.requestAnimationFrame(done));
    assert.equal(
      overlay.querySelector('.endpoint')?.textContent.trim(),
      'API /api/customers.json?location=main&sort=createdAt',
    );
    assert.match(overlay.querySelector('.request')?.textContent, /200/);
    assert.equal(overlay.querySelector('.path code')?.textContent, 'data.items[0].customerName');

    target.click();
    const next = overlay.querySelector('[aria-label="Next match"]');
    assert(next, 'Click did not lock the result');
    next.click();
    assert.equal(overlay.querySelector('.path code')?.textContent, 'featuredCustomer.customerName');
    overlay.querySelector('.path button').click();
    assert.equal(overlay.querySelector('.manual-path')?.value, 'featuredCustomer.customerName');
    const urlButton = overlay.querySelector('.url-actions button');
    const fullUrl = new URL('/api/customers.json?location=main&sort=createdAt', url).href;
    assert.equal(overlay.querySelector('.endpoint')?.getAttribute('title'), fullUrl);
    const description = overlay.getElementById(urlButton.getAttribute('aria-describedby'));
    assert.equal(description?.textContent.trim(), `API URL ${fullUrl}`);
    urlButton.click();
    assert.equal(overlay.querySelector('input[aria-label="Full API URL"]')?.value, fullUrl);

    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    overlay.querySelector('.pill').click();
    const hover = async (id) => {
      document
        .querySelector(id)
        .dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, composed: true }));
      await new Promise((done) => window.requestAnimationFrame(done));
    };
    await hover('#open-count');
    assert.equal(overlay.querySelector('.path code')?.textContent, 'counts.open');
    assert.equal(overlay.querySelector('.value')?.textContent, '278');

    await hover('#age-count');
    assert.equal(overlay.querySelector('.path code')?.textContent, 'workItems');
    assert.equal(overlay.querySelector('.value')?.textContent, '4');
    assert.match(overlay.querySelector('.derivation')?.textContent, /Age 7 and below/);

    await hover('#missing-source');
    assert.match(overlay.querySelector('[role=status]')?.textContent, /Source data unavailable/);
    await hover('#no-match');
    assert.match(overlay.querySelector('[role=status]')?.textContent, /No matching API value/);
    if (errors.length) throw errors[0];
  } finally {
    window.close();
  }
}

try {
  cpSync(join(tooling, 'smoke-app'), scratch, { recursive: true });
  cpSync(join(tooling, 'package.json'), join(scratch, 'package.json'));
  cpSync(join(tooling, 'package-lock.json'), join(scratch, 'package-lock.json'));
  execFileSync(npm, ['install', '--ignore-scripts', '--no-audit', '--no-fund', resolve(tarball)], {
    cwd: scratch,
    stdio: 'inherit',
  });

  const require = createRequire(join(scratch, 'package.json'));
  const installed = join(scratch, 'node_modules/ng-xray-vision');
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
  const secondary = JSON.parse(readFileSync(join(installed, 'ngmodule/package.json'), 'utf8'));
  const entry = manifest.exports['./ngmodule'];
  assert.equal(require.resolve('ng-xray-vision/ngmodule'), resolve(installed, entry.default));
  assert.equal(resolve(installed, 'ngmodule', secondary.module), resolve(installed, entry.default));
  assert.equal(resolve(installed, 'ngmodule', secondary.typings), resolve(installed, entry.types));
  assert.match(readFileSync(resolve(installed, entry.types), 'utf8'), /class NgXrayModule/);
  assert.match(
    readFileSync(resolve(installed, manifest.exports['.'].types), 'utf8'),
    /provideNgXray/,
  );

  const fixtureNode = process.env.NG_XRAY_ANGULAR12_NODE ?? process.execPath;
  const cliArgs = ['node_modules/@angular/cli/bin/ng', 'build', '--configuration', 'production'];
  if (!process.env.NG_XRAY_ANGULAR12_NODE && Number(process.versions.openssl.split('.')[0]) >= 3) {
    // Angular CLI 12's webpack uses legacy hashing when run on a newer workspace Node.
    cliArgs.unshift('--openssl-legacy-provider');
  }
  execFileSync(fixtureNode, cliArgs, {
    cwd: scratch,
    stdio: 'inherit',
  });

  const server = startServer(join(scratch, 'dist'));
  try {
    await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${server.address().port}/`;
    await verify(url, false);
    console.log(
      'Angular CLI 12 AOT production app: verified text matches, the exact dashboard count, and the derived count source',
    );
    await verify(`${url}?default`, true);
    console.log(
      'Angular CLI 12 AOT production app: overlay stayed disabled with default configuration',
    );
  } finally {
    await new Promise((done) => server.close(done));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
