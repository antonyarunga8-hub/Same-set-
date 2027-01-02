/** Runs the browser journeys for music, payments, the Academy and the studio, and keeps the pictures they take for the guides. */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const SHOTS = resolve(import.meta.dirname, '../assets/screenshots/test-fixtures');
const r = spawnSync('pnpm', ['exec', 'playwright', 'test', 'e2e/expansion.spec.ts'], {
  cwd: import.meta.dirname,
  env: { ...process.env, SHOTS },
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(r.status ?? 1);
