// One-time bootstrap. Uses your own Google credentials (gcloud auth application-default login).
// Usage: node scripts/grant-super-admin.mjs <project-id> <email>
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
const [projectId, email] = process.argv.slice(2);
if (!projectId || !email) {
  console.error('Usage: node scripts/grant-super-admin.mjs <project-id> <email>');
  process.exit(1);
}
initializeApp({ projectId, ...(process.env.FIRESTORE_EMULATOR_HOST ? {} : { credential: applicationDefault() }) });
const u = await getAuth().getUserByEmail(email),
  ref = getFirestore().doc(`users/${u.uid}`),
  d = await ref.get();
if (!d.exists) {
  console.error('That person must finish registration first.');
  process.exit(1);
}
const taken = await getFirestore()
  .collection('users')
  .where('staffRoles', 'array-contains', 'super_admin')
  .limit(1)
  .get();
if (!taken.empty) {
  console.error('A Super Administrator already exists. Grant roles in Admin > People.');
  process.exit(1);
}
await ref.update({ staffRoles: ['super_admin'] });
await getFirestore()
  .collection('auditEvents')
  .add({
    actor: 'bootstrap',
    action: 'user.roles',
    target: ref.path,
    details: { after: ['super_admin'] },
    at: new Date().toISOString(),
  });
console.log('Done.');
