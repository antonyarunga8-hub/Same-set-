import { createHmac, generateKeyPairSync } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { patchDoc } from './helpers';

/**
 * A local stand-in for Spotify, Apple Music, Paystack, Safaricom and PayPal. It answers in the shapes their documents
 * describe, so our real adapters run unchanged. It proves our side of the work. It is not proof that a live account works.
 */
export const PORT = 5310;
const HERE = `http://127.0.0.1:${PORT}`;
export const KEY = 'sk_test_fixture_only';
export const stub = {
  seen: [] as { method: string; path: string; body: any; headers: Record<string, unknown> }[],
  down: new Set<string>(),
  ended: false,
  refreshes: 0,
  card: 'success' as 'success' | 'failed' | 'abandoned',
  charge: 'success' as 'success' | 'failed',
  /** What Paystack claims was paid, when it differs from what we asked. */
  says: null as number | null,
  mpesa: 'wait' as 'wait' | 'paid' | 'cancelled',
  paypal: 'CREATED' as 'CREATED' | 'APPROVED' | 'COMPLETED',
  orders: new Map<string, any>(),
  captures: 0,
  refunds: new Map<string, any>(),
};
const artists = (n: string[]) =>
  n.map((name) => ({ name, external_urls: { spotify: 'https://open.spotify.com/artist/fixture' } }));
const song = (name: string, artistName: string, genre: string) => ({
  attributes: {
    name,
    artistName,
    albumName: `${name} (Single)`,
    genreNames: [genre, 'Music'],
    url: 'https://music.apple.com/ke/song/fixture',
  },
});
function answer(
  method: string,
  path: string,
  q: URLSearchParams,
  body: any,
  h: Record<string, unknown>,
): [number, unknown] {
  for (const d of stub.down) if (path.includes(d)) return [503, { error: 'down' }];
  // Spotify
  if (path === '/api/token') {
    const f = new URLSearchParams(body);
    if (f.get('grant_type') === 'refresh_token') {
      stub.refreshes++;
      if (stub.ended) return [400, { error: 'invalid_grant' }];
      return [200, { access_token: 'sp-access-2', expires_in: 3600 }];
    }
    if (f.get('code') !== 'good-code' || !f.get('code_verifier')) return [400, { error: 'invalid_grant' }];
    return [
      200,
      { access_token: 'sp-access-1', refresh_token: 'sp-refresh', expires_in: 3600, scope: 'user-top-read' },
    ];
  }
  if (path.startsWith('/v1/me') && String(h.authorization).startsWith('Bearer sp-')) {
    if (stub.ended) return [401, {}];
    if (path === '/v1/me') return [200, { id: 'fixture', display_name: 'Fixture Listener' }];
    if (path.includes('top/artists')) return [200, { items: artists(['Fixture Secret Act', 'Ayub Ogada']) }];
    if (path.includes('top/tracks')) return [200, { items: [{ name: 'Kothbiro', artists: [{ name: 'Ayub Ogada' }] }] }];
    if (path.includes('recently-played'))
      return [
        200,
        {
          items: [
            { played_at: '2026-12-30T10:00:00Z', track: { name: 'Kothbiro', artists: [{ name: 'Ayub Ogada' }] } },
          ],
        },
      ];
    if (path.includes('/tracks'))
      return [
        200,
        {
          items: [{ added_at: '2026-12-01T10:00:00Z', track: { name: 'Daima', artists: [{ name: 'Eric Wainaina' }] } }],
        },
      ];
    return [200, { items: [{ name: 'Fixture list' }, null] }];
  }
  // Apple Music
  if (h['music-user-token']) {
    if (stub.ended || h['music-user-token'] === 'bad-user-token') return [403, {}];
    if (path.endsWith('/storefront')) return [200, { data: [{ id: 'ke' }] }];
    if (path.includes('/recent/')) return [200, { data: [song('Kothbiro', 'Ayub Ogada', 'Folk')] }];
    if (path.includes('heavy'))
      return [200, { data: [{ attributes: { name: 'En Mana Kuoyo', artistName: 'Ayub Ogada' } }] }];
    if (path.includes('/artists'))
      return [200, { data: [{ attributes: { name: 'Ayub Ogada' } }, { attributes: { name: 'Suzanna Owiyo' } }] }];
    if (path.includes('/songs')) {
      const o = Number(q.get('offset'));
      return [
        200,
        {
          data: Array.from({ length: o ? 20 : 100 }, (_, i) => song(`Song ${o + i}`, 'Suzanna Owiyo', 'Afro-fusion')),
          ...(o ? {} : { next: '/next' }),
        },
      ];
    }
    return [200, { data: [] }];
  }
  // Paystack
  if (h.authorization === `Bearer ${KEY}`) {
    if (path === '/transaction/initialize') {
      stub.orders.set(body.reference, body);
      return [
        200,
        { status: true, data: { authorization_url: `${HERE}/pay/${body.reference}`, reference: body.reference } },
      ];
    }
    const out = (ref: string, status: string) => {
      const o = stub.orders.get(ref);
      return {
        id: 4099260516,
        status,
        reference: ref,
        amount: stub.says ?? Number(o?.amount),
        currency: o?.currency,
        channel: 'card',
        gateway_response: status === 'success' ? 'Successful' : 'Declined',
        customer: { email: o?.email },
        authorization: { authorization_code: 'AUTH_fixture', last4: '4081', card_type: 'visa ', reusable: true },
      };
    };
    if (path.startsWith('/transaction/verify/')) {
      const ref = decodeURIComponent(path.split('/').pop()!);
      return stub.orders.has(ref)
        ? [200, { status: true, data: out(ref, stub.orders.get(ref).done ?? stub.card) }]
        : [404, { status: false }];
    }
    if (path === '/transaction/charge_authorization') {
      stub.orders.set(body.reference, { ...body, done: stub.charge });
      return [200, { status: true, data: out(body.reference, stub.charge) }];
    }
    if (path === '/refund') {
      stub.refunds.set(body.reference, body);
      return [200, { status: true, data: { id: 77, status: 'pending' } }];
    }
    if (path.startsWith('/transaction'))
      return [
        200,
        {
          status: true,
          data: [...stub.orders.keys()].map((r) => out(r, stub.orders.get(r).done ?? stub.card)),
          meta: { pageCount: 1 },
        },
      ];
  }
  // M-Pesa
  if (path === '/oauth/v1/generate') return [200, { access_token: 'mp', expires_in: '3599' }];
  if (path.includes('processrequest'))
    return [200, { ResponseCode: '0', CheckoutRequestID: `ws_CO_${body.AccountReference}` }];
  if (path.includes('stkpushquery')) {
    if (stub.mpesa === 'wait') return [500, { errorMessage: 'The transaction is being processed' }];
    return [200, { ResponseCode: '0', ResultCode: stub.mpesa === 'paid' ? '0' : '1032' }];
  }
  // PayPal
  if (path === '/v1/oauth2/token') return [200, { access_token: 'pp', expires_in: 32400 }];
  if (path === '/v2/checkout/orders') {
    stub.orders.set('PPORDER', body);
    return [200, { id: 'PPORDER', status: 'CREATED', links: [{ rel: 'payer-action', href: `${HERE}/approve` }] }];
  }
  if (path.startsWith('/v2/checkout/orders/')) {
    if (path.endsWith('/capture')) {
      stub.captures++;
      stub.paypal = 'COMPLETED';
    }
    const u = stub.orders.get('PPORDER').purchase_units[0];
    return [
      200,
      {
        id: 'PPORDER',
        status: stub.paypal,
        purchase_units: [
          {
            ...u,
            payments:
              stub.paypal === 'COMPLETED'
                ? { captures: [{ id: 'CAP1', status: 'COMPLETED', amount: u.amount }] }
                : undefined,
          },
        ],
      },
    ];
  }
  if (path.includes('/captures/')) return [201, { id: 'PPREF', status: 'COMPLETED' }];
  if (path.includes('verify-webhook-signature'))
    return [200, { verification_status: body.transmission_sig === 'good' ? 'SUCCESS' : 'FAILURE' }];
  return [404, { error: `no stand-in for ${method} ${path}` }];
}
let server: Server | undefined;
export async function startProviders() {
  server = createServer((req, res) => {
    const u = new URL(req.url!, HERE);
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let body: any = raw;
      try {
        body = JSON.parse(raw);
      } catch {
        /* forms */
      }
      stub.seen.push({ method: req.method!, path: u.pathname, body, headers: req.headers });
      const [status, out] = answer(req.method!, u.pathname, u.searchParams, body, req.headers);
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(out));
    });
  });
  await new Promise<void>((r) => server!.listen(PORT, '127.0.0.1', r));
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  await patchDoc('_emulator/config', {
    ...Object.fromEntries(
      ['SPOTIFY_API', 'SPOTIFY_ACCOUNTS', 'APPLE_MUSIC', 'PAYSTACK', 'MPESA', 'PAYPAL'].map((k) => [
        `${k}_ORIGIN`,
        HERE,
      ]),
    ),
    SPOTIFY_CLIENT_ID: 'fixture',
    SPOTIFY_CLIENT_SECRET: 'fixture',
    SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:5273/app/music/spotify',
    APPLE_TEAM_ID: 'TEAMFIXTUR',
    APPLE_MUSIC_KEY_ID: 'KEYFIXTURE',
    APPLE_MUSIC_PRIVATE_KEY: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'),
    PAYSTACK_SECRET_KEY: KEY,
    MPESA_CONSUMER_KEY: 'fixture',
    MPESA_CONSUMER_SECRET: 'fixture',
    MPESA_SHORTCODE: '174379',
    MPESA_PASSKEY: 'fixture',
    PUBLIC_ORIGIN: 'http://127.0.0.1:5273',
    PAYPAL_CLIENT_ID: 'fixture',
    PAYPAL_CLIENT_SECRET: 'fixture',
    PAYPAL_WEBHOOK_ID: 'WH-fixture',
  });
}
export const stopProviders = () => new Promise<void>((r) => (server ? server.close(() => r()) : r()));
export const paystackSign = (raw: string) => createHmac('sha512', KEY).update(raw).digest('hex');
