// Starts the Firebase emulators, or runs one command against them: node scripts/emulators.mjs ["command"]
import { spawn } from 'node:child_process';
const command = process.argv[2];
const base = '--project demo-same-set --only auth,firestore,storage,functions';
const child = spawn(
  `pnpm exec firebase ${command ? `emulators:exec ${base} "${command}"` : `emulators:start ${base}`}`,
  { stdio: 'inherit', shell: true, env: { FUNCTIONS_DISCOVERY_TIMEOUT: '90', ...process.env } },
);
child.on('exit', (code) => process.exit(code ?? 1));
