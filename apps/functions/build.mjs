// Bundles the API with the shared core and writes a standalone package for `firebase deploy`
// (Cloud Build cannot resolve pnpm's workspace: protocol).
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const dependencies = Object.fromEntries(Object.entries(pkg.dependencies).filter(([k]) => !k.startsWith('@same-set/')));
mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  external: Object.keys(dependencies).flatMap((d) => [d, `${d}/*`]),
});
writeFileSync(
  'dist/package.json',
  JSON.stringify(
    { name: 'same-set-functions', private: true, type: 'module', main: 'index.js', engines: pkg.engines, dependencies },
    null,
    2,
  ),
);
// The Firebase CLI looks for its SDK beside the bundle. firebase.json keeps this link out of deployments.
if (!existsSync('dist/node_modules')) symlinkSync(resolve('node_modules'), 'dist/node_modules', 'junction');
// Non-secret settings (.env.<project-id>) travel with the bundle. Secrets stay in Secret Manager.
for (const f of readdirSync('.')) if (/^\.env(\.|$)/.test(f)) copyFileSync(f, `dist/${f}`);
