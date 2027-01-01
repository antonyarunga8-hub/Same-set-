import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

export const EMULATED = process.env.FUNCTIONS_EMULATOR === 'true';
const app = initializeApp();
export const auth = getAuth(app);
export const db = getFirestore(app);
db.settings({ ignoreUndefinedProperties: true });
export const bucket = () => getStorage(app).bucket();
export const env = (k: string, d = '') => process.env[k]?.trim() || d;
export const STAFF_MFA = !EMULATED && env('REQUIRE_STAFF_MFA', 'true') !== 'false';
export const APP_CHECK = !EMULATED && env('ENFORCE_APP_CHECK', 'true') !== 'false';
