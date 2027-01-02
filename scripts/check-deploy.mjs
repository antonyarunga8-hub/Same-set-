// Fails if a deployment would be missing something, or would ship something it must not.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
const problems = [];
const need = (ok, what) => {
  if (!ok) problems.push(what);
};
const fb = JSON.parse(readFileSync('firebase.json', 'utf8'));
for (const f of [
  fb.firestore.rules,
  fb.firestore.indexes,
  fb.storage.rules,
  `${fb.hosting.public}/index.html`,
  `${fb.hosting.public}/sw.js`,
  `${fb.hosting.public}/deck.worklet.js`,
  `${fb.functions[0].source}/index.js`,
  `${fb.functions[0].source}/package.json`,
])
  need(existsSync(f), `Missing ${f}`);
need(
  Object.keys(fb.functions[0]).length && fb.functions[0].ignore.includes('node_modules'),
  'Functions would upload node_modules',
);
const pkg = JSON.parse(readFileSync(`${fb.functions[0].source}/package.json`, 'utf8'));
need(
  !Object.values(pkg.dependencies).some((v) => v.startsWith('workspace:')),
  'Functions depend on a workspace package',
);
const headers = fb.hosting.headers.flatMap((h) => h.headers.map((x) => x.key));
for (const h of ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Frame-Options'])
  need(headers.includes(h), `Hosting does not send ${h}`);
const csp = fb.hosting.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
need(!/unsafe-eval|script-src[^;]*unsafe-inline/.test(csp), 'The content policy allows inline scripts');
const names = readFileSync('.env.example', 'utf8');
for (const [, k] of readFileSync('apps/functions/src/index.ts', 'utf8').matchAll(/'([A-Z_]{8,})'/g))
  need(names.includes(k), `.env.example does not mention ${k}`);
const assets = `${fb.hosting.public}/assets`;
for (const f of readdirSync(assets).filter((x) => x.endsWith('.js'))) {
  const t = readFileSync(`${assets}/${f}`, 'utf8');
  need(!/sk-ant-|sk_(live|test)_|BEGIN (RSA |EC )?PRIVATE KEY|"private_key"/.test(t), `Possible secret in ${f}`);
  need(!t.includes('sourceMappingURL=data:'), `Inline source map in ${f}`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Deployment files are complete.');
