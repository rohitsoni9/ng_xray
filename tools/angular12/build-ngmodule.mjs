import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const tooling = fileURLToPath(new URL('./', import.meta.url));
const output = fileURLToPath(new URL('../../dist/ng-xray/', import.meta.url));
const manifestPath = join(output, 'package.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const scratch = mkdtempSync(join(tmpdir(), 'ng-xray-ngmodule-'));
const require = createRequire(import.meta.url);
const { needsLinking } = require('@angular/compiler-cli/linker');

try {
  const runCompiler = (script, ...args) =>
    execFileSync(process.execPath, [`node_modules/@angular/compiler-cli/${script}`, ...args], {
      cwd: tooling,
      stdio: 'inherit',
    });

  runCompiler(
    'ngcc/main-ngcc.js',
    '--source',
    'node_modules',
    '--properties',
    'es2015',
    '--first-only',
  );
  runCompiler('src/main.js', '-p', 'tsconfig.lib.json', '--outDir', scratch);

  const entry = join(output, 'ngmodule');
  const bundle = 'fesm2015/ng-xray-vision-ngmodule.js';
  const bundlePath = join(entry, bundle);
  await build({
    absWorkingDir: scratch,
    entryPoints: [join(scratch, 'ngmodule/public-api.js')],
    outfile: bundlePath,
    bundle: true,
    format: 'esm',
    target: 'es2015',
    // CLI 12 scans raw source for literal ɵɵngDeclare identifiers before invoking Babel.
    charset: 'utf8',
    external: ['@angular/*', 'rxjs', 'rxjs/*'],
  });
  if (!needsLinking(bundlePath, readFileSync(bundlePath, 'utf8'))) {
    throw new Error(
      'Angular CLI 12 cannot detect the partial Ivy declarations in the NgModule bundle.',
    );
  }

  cpSync(scratch, join(entry, 'types'), {
    recursive: true,
    filter: (path) => !path.endsWith('.js'),
  });
  const typings = 'types/ngmodule/public-api.d.ts';
  writeFileSync(
    join(entry, 'package.json'),
    JSON.stringify(
      {
        type: 'module',
        module: `./${bundle}`,
        es2015: `./${bundle}`,
        fesm2015: `./${bundle}`,
        typings: `./${typings}`,
        sideEffects: false,
      },
      null,
      2,
    ) + '\n',
  );

  manifest.exports['./ngmodule'] = {
    types: `./ngmodule/${typings}`,
    default: `./ngmodule/${bundle}`,
  };
  for (const peer of ['@angular/core', '@angular/common', '@angular/router']) {
    manifest.peerDependencies[peer] = '>=12.0.0';
  }
  manifest.peerDependencies.rxjs = '^6.5.3 || ^7.4.0';
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
