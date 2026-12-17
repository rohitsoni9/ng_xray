import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const tooling = fileURLToPath(new URL('./', import.meta.url));
const output = fileURLToPath(new URL('../../dist/ng-xray/', import.meta.url));
const manifestPath = join(output, 'package.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const scratch = mkdtempSync(join(tmpdir(), 'ng-xray-ngmodule-'));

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
  await build({
    entryPoints: [join(scratch, 'ngmodule/public-api.js')],
    outfile: join(entry, 'index.mjs'),
    bundle: true,
    format: 'esm',
    target: 'es2020',
    external: ['@angular/*', 'rxjs', 'rxjs/*'],
  });

  cpSync(scratch, join(entry, 'types'), {
    recursive: true,
    filter: (path) => !path.endsWith('.js'),
  });
  const typings = './types/ngmodule/public-api.d.ts';
  writeFileSync(
    join(entry, 'package.json'),
    JSON.stringify({ module: './index.mjs', typings, sideEffects: false }, null, 2) + '\n',
  );

  manifest.exports['./ngmodule'] = {
    types: `./ngmodule/${typings.slice(2)}`,
    default: './ngmodule/index.mjs',
  };
  for (const peer of ['@angular/core', '@angular/common', '@angular/router']) {
    manifest.peerDependencies[peer] = '>=12.0.0';
  }
  manifest.peerDependencies.rxjs = '^6.5.3 || ^7.4.0';
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
