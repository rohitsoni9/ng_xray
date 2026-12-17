import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const tooling = fileURLToPath(new URL('./', import.meta.url));
const require = createRequire(import.meta.url);
const { NodeJSFileSystem } = require('@angular/compiler-cli/src/ngtsc/file_system');
const { createEs2015LinkerPlugin } = require('@angular/compiler-cli/linker/babel');
const { transformSync } = require('@babel/core');
const tarball = process.argv[2];
if (!tarball) {
  throw new Error('Pass the ng-xray-vision npm tarball as the first argument.');
}
const scratch = mkdtempSync(join(tmpdir(), 'ng-xray-angular12-smoke-'));

try {
  const modules = join(scratch, 'node_modules');
  const installed = join(modules, 'ng-xray-vision');
  mkdirSync(installed, { recursive: true });
  execFileSync('tar', ['-xzf', resolve(tarball), '-C', installed, '--strip-components=1']);
  for (const dependency of ['@angular', 'rxjs', 'tslib', 'zone.js']) {
    symlinkSync(join(tooling, 'node_modules', dependency), join(modules, dependency), 'junction');
  }

  cpSync(join(tooling, 'smoke.app.ts'), join(scratch, 'app.ts'));
  writeFileSync(
    join(scratch, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2020',
        module: 'ES2020',
        moduleResolution: 'node',
        experimentalDecorators: true,
        strict: true,
        skipLibCheck: true,
        outDir: './aot',
        types: [],
      },
      angularCompilerOptions: { strictTemplates: true },
      files: ['app.ts'],
    }),
  );
  execFileSync(
    process.execPath,
    [
      join(tooling, 'node_modules/@angular/compiler-cli/src/main.js'),
      '-p',
      join(scratch, 'tsconfig.json'),
    ],
    { stdio: 'inherit' },
  );

  const fixture = join(scratch, 'app.cjs');
  await build({
    entryPoints: [join(scratch, 'aot/app.js')],
    outfile: fixture,
    bundle: true,
    platform: 'node',
    mainFields: ['es2015', 'module', 'main'],
    plugins: [
      {
        name: 'angular12-linker',
        setup(build) {
          build.onLoad({ filter: /ngmodule[\\/]index\.mjs$/ }, ({ path }) => {
            const linked = transformSync(readFileSync(path, 'utf8'), {
              filename: path,
              babelrc: false,
              configFile: false,
              plugins: [
                createEs2015LinkerPlugin({
                  fileSystem: new NodeJSFileSystem(),
                  logger: console,
                  sourceMapping: false,
                  unknownDeclarationVersionHandling: 'error',
                }),
              ],
            });
            return { contents: linked.code, loader: 'js' };
          });
        },
      },
    ],
  });

  const dom = new JSDOM('<app-root></app-root>', {
    pretendToBeVisual: true,
    runScripts: 'outside-only',
    url: 'https://example.test/',
  });
  try {
    const { window } = dom;
    for (const key of [
      'document',
      'Node',
      'Element',
      'HTMLElement',
      'Event',
      'MouseEvent',
      'XMLHttpRequest',
    ]) {
      globalThis[key] = window[key];
    }
    window.eval(readFileSync(require.resolve('zone.js'), 'utf8'));
    globalThis.Zone = window.Zone;
    globalThis.window = window;
    globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
    await require(fixture).smoke(process.argv.includes('--production'));
  } finally {
    dom.window.close();
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
