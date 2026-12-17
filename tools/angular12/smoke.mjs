import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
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
const scratch = mkdtempSync(join(tmpdir(), 'ng-xray-angular12-smoke-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function startServer(root) {
  return createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const path = resolve(root, pathname === '/' ? 'index.html' : pathname.slice(1));
    try {
      assert(path.startsWith(root + sep));
      const content = readFileSync(path);
      response.setHeader('content-type', {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.json': 'application/json',
      }[extname(path)] ?? 'application/octet-stream');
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
  virtualConsole.on('error', (...args) => errors.push(args.find((arg) => arg?.stack) ?? new Error(args.join(' '))));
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
      window.eval(await response.text());
    }

    const target = document.querySelector('#customer');
    const deadline = Date.now() + 5000;
    while (target?.textContent.trim() !== 'Nina Okafor' && Date.now() < deadline) {
      if (errors.length) throw errors[0];
      await setTimeout(20);
    }
    if (errors.length) throw errors[0];
    assert.equal(target?.textContent.trim(), 'Nina Okafor', 'The app did not render the HTTP response');

    const host = document.querySelector('ng-xray-overlay');
    if (disabled) {
      assert.equal(host, null, 'Production should leave the inspector disabled by default');
      return;
    }
    const overlay = host?.shadowRoot;
    assert(overlay, 'The overlay did not mount');
    assert.equal(overlay.querySelector('.count')?.textContent.trim(), '1', 'The interceptor missed the response');
    overlay.querySelector('.pill').click();

    target.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, composed: true }));
    await new Promise((done) => window.requestAnimationFrame(done));
    assert.match(overlay.querySelector('.request')?.textContent, /GET\s*\/assets\/customers\.json\s*200/);
    assert.equal(overlay.querySelector('.path code')?.textContent, 'data.items[0].customerName');

    target.click();
    const next = overlay.querySelector('[aria-label="Next match"]');
    assert(next, 'Click did not lock the result');
    next.click();
    assert.equal(overlay.querySelector('.path code')?.textContent, 'featuredCustomer.customerName');
    overlay.querySelector('.path button').click();
    assert.equal(overlay.querySelector('.manual-path')?.value, 'featuredCustomer.customerName');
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

  const fixtureNode = process.env.NG_XRAY_ANGULAR12_NODE ?? process.execPath;
  execFileSync(fixtureNode, ['node_modules/@angular/cli/bin/ng', 'build', '--configuration', 'production'], {
    cwd: scratch,
    stdio: 'inherit',
  });

  const server = startServer(join(scratch, 'dist'));
  try {
    await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${server.address().port}/`;
    await verify(url, false);
    console.log('Angular CLI 12 AOT production app: overlay mounted, captured the HTTP response, and inspected both JSON paths');
    await verify(`${url}?default`, true);
    console.log('Angular CLI 12 AOT production app: overlay stayed disabled with default configuration');
  } finally {
    await new Promise((done) => server.close(done));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
