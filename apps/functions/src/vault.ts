import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { db, EMULATED, env } from './env';
import { fail, type Doc } from './lib';

/**
 * Server settings for outside services. In production they come only from the environment and Secret Manager. In the emulator,
 * tests may also place them in `_emulator/config`, which no production build ever reads.
 */
export async function conf(k: string, d = ''): Promise<string> {
  if (env(k) || !EMULATED) return env(k, d);
  return String((await db.doc('_emulator/config').get()).data()?.[k] ?? d);
}
/** The real address of a service. Only the emulator can point it at a local stand-in. */
export const origin = async (name: string, real: string) => (EMULATED && (await conf(`${name}_ORIGIN`))) || real;

async function key(): Promise<Buffer> {
  const k = env('TOKEN_ENCRYPTION_KEY');
  if (k) {
    const b = Buffer.from(k, 'base64');
    return b.length === 32 ? b : fail(503, 'Secure storage is not configured correctly.', 'not_configured');
  }
  if (!EMULATED) return fail(503, 'Secure storage is not configured yet.', 'not_configured');
  const ref = db.doc('_emulator/tokenKey');
  return Buffer.from(
    await db.runTransaction(async (t) => {
      const had = (await t.get(ref)).data()?.k;
      if (had) return had as string;
      const made = randomBytes(32).toString('base64');
      t.set(ref, { k: made });
      return made;
    }),
    'base64',
  );
}
/** `about` ties a secret to its owner, so a value copied onto another record will not open. */
export async function lock(text: string, about: string): Promise<string> {
  const iv = randomBytes(12),
    c = createCipheriv('aes-256-gcm', await key(), iv);
  c.setAAD(Buffer.from(about));
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
}
export async function unlock(box: string, about: string): Promise<string> {
  const [iv, tag, body] = box.split('.').map((x) => Buffer.from(x, 'base64'));
  const d = createDecipheriv('aes-256-gcm', await key(), iv!);
  d.setAAD(Buffer.from(about));
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(body!), d.final()]).toString('utf8');
}
export const macOf = async (text: string) =>
  createHmac('sha256', await key())
    .update(text)
    .digest('base64url')
    .slice(0, 32);
export const same = (a: string, b: string) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export interface Reply {
  status: number;
  body: any;
}
/** Calls an outside service. Only reads are repeated by default: repeating a charge could charge twice. */
export async function http(
  url: string,
  o: { method?: string; headers?: Record<string, string>; body?: string; tries?: number } = {},
): Promise<Reply> {
  const tries = o.tries ?? ((o.method ?? 'GET') === 'GET' ? 3 : 1);
  for (let i = 1; ; i++) {
    let wait = 400 * 2 ** i;
    try {
      const r = await fetch(url, {
        method: o.method ?? 'GET',
        headers: o.headers,
        body: o.body,
        signal: AbortSignal.timeout(20_000),
        redirect: 'error',
      });
      const text = await r.text();
      let body: Doc | string = text;
      try {
        body = JSON.parse(text);
      } catch {
        // Some errors are plain text. The status says enough.
      }
      if (i >= tries || (r.status !== 429 && r.status < 500)) return { status: r.status, body };
      wait = Math.max(wait, Number(r.headers.get('retry-after') ?? 0) * 1000);
      if (wait > 10_000) return { status: r.status, body };
    } catch {
      if (i >= tries) return { status: 0, body: null };
    }
    await new Promise((f) => setTimeout(f, wait));
  }
}
