import {
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  timingSafeEqual,
  verify,
  type KeyObject,
} from 'node:crypto';
import { canonicalize, type CertificatePayload, type SignedPayload } from '@same-set/core';
import { db, EMULATED, env } from './env';
import { fail, type Doc } from './lib';

const spki = (k: KeyObject) => k.export({ type: 'spki', format: 'der' }).toString('base64');
const idOf = (pub: string) => createHash('sha256').update(pub).digest('hex').slice(0, 16);
let active: Promise<{ key: KeyObject; pub: string; kid: string }> | undefined;

/** Production keys come only from Secret Manager. The emulator makes a throwaway key that lives in emulator data. */
async function load() {
  let pem = env('AUTOGRAPH_SIGNING_KEY') && Buffer.from(env('AUTOGRAPH_SIGNING_KEY'), 'base64').toString();
  if (!pem) {
    if (!EMULATED) fail(503, 'Autograph signing is not configured yet.', 'not_configured');
    const ref = db.doc('_emulator/signingKey');
    pem = await db.runTransaction(async (t) => {
      const had = (await t.get(ref)).data()?.pem;
      if (had) return had as string;
      const made = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
      t.set(ref, { pem: made });
      return made;
    });
  }
  const key = createPrivateKey(pem!),
    pub = spki(createPublicKey(key));
  return { key, pub, kid: idOf(pub) };
}
const current = () =>
  (active ??= load().catch((e) => {
    active = undefined;
    throw e;
  }));

export async function publicKeys(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const p of env('AUTOGRAPH_PREVIOUS_PUBLIC_KEYS').split(',').filter(Boolean)) out[idOf(p)] = p;
  const c = await current();
  out[c.kid] = c.pub;
  return out;
}
export async function seal(payload: SignedPayload | CertificatePayload) {
  const { key, kid } = await current(),
    bytes = Buffer.from(canonicalize(payload));
  return {
    payloadJson: bytes.toString(),
    hash: createHash('sha256').update(bytes).digest('hex'),
    seal: sign(null, bytes, key).toString('base64'),
    keyId: kid,
  };
}
export async function checkSeal(a: Doc): Promise<boolean> {
  const pub = (await publicKeys())[a.keyId];
  if (!pub || typeof a.payloadJson !== 'string') return false;
  const bytes = Buffer.from(a.payloadJson);
  return (
    createHash('sha256').update(bytes).digest('hex') === a.hash &&
    verify(
      null,
      bytes,
      createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' }),
      Buffer.from(a.seal, 'base64'),
    ) &&
    (JSON.parse(a.payloadJson) as SignedPayload).id === a.id
  ); // a valid seal copied onto another record must fail
}

const STEP = 30;
const mac = (secret: string, sid: string, w: number) =>
  createHmac('sha256', secret).update(`${sid}:${w}`).digest('base64url').slice(0, 22);
/** Station QR codes rotate every 30 s, so a photo of one stops working within a minute. */
export const stationToken = (secret: string, sid: string) => {
  const w = Math.floor(Date.now() / 1000 / STEP);
  return { token: `${w}.${mac(secret, sid, w)}`, refreshInMs: (w + 1) * STEP * 1000 - Date.now() };
};
export function checkStationToken(secret: string, sid: string, token: string): boolean {
  const [w, m] = token.split('.');
  const n = Number(w),
    cur = Math.floor(Date.now() / 1000 / STEP);
  if (!m || !Number.isInteger(n) || n > cur || n < cur - 1) return false;
  const want = Buffer.from(mac(secret, sid, n)),
    got = Buffer.from(m);
  return want.length === got.length && timingSafeEqual(want, got);
}
