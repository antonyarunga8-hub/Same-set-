// Prints a new Ed25519 autograph signing key for Secret Manager. Pipe it; never save it to a file in the repository.
// Usage: node scripts/new-signing-key.mjs | firebase functions:secrets:set AUTOGRAPH_SIGNING_KEY --data-file -
import { generateKeyPairSync } from 'node:crypto';
process.stdout.write(
  Buffer.from(generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'),
);
