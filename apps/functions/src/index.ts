import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { app } from './app';
import { processEvent, tick } from './engine';
import { refreshDue } from './music';
import { payTick } from './pay';
import { academyTick } from './routes/academy';
import { logger } from 'firebase-functions';
import { EMULATED } from './env';

setGlobalOptions({ region: 'europe-west1', maxInstances: 10 });
// Declared only when deployed, so local work needs no Secret Manager access.
const secrets = EMULATED
  ? []
  : [
      'AUTOGRAPH_SIGNING_KEY',
      ...(process.env.USE_AI_SECRET === 'true' ? ['ANTHROPIC_API_KEY'] : []),
      ...(process.env.USE_TICKETMASTER_SECRET === 'true' ? ['TICKETMASTER_API_KEY'] : []),
      ...(process.env.USE_SPOTIFY_SECRET === 'true' ? ['SPOTIFY_CLIENT_SECRET'] : []),
      ...(process.env.USE_APPLE_MUSIC_SECRET === 'true' ? ['APPLE_MUSIC_PRIVATE_KEY'] : []),
      ...(process.env.USE_PAYSTACK_SECRET === 'true' ? ['PAYSTACK_SECRET_KEY'] : []),
      ...(process.env.USE_PAYSTACK_WEBHOOK_SECRET === 'true' ? ['PAYSTACK_WEBHOOK_SECRET'] : []),
      ...(process.env.USE_MPESA_SECRET === 'true' ? ['MPESA_CONSUMER_SECRET', 'MPESA_PASSKEY'] : []),
      ...(process.env.USE_PAYPAL_SECRET === 'true' ? ['PAYPAL_CLIENT_SECRET'] : []),
      // Needed by music connections, M-Pesa and payouts: it encrypts what we must be able to read back.
      ...([
        'USE_SPOTIFY_SECRET',
        'USE_APPLE_MUSIC_SECRET',
        'USE_PAYSTACK_SECRET',
        'USE_MPESA_SECRET',
        'USE_PAYPAL_SECRET',
      ].some((k) => process.env[k] === 'true')
        ? ['TOKEN_ENCRYPTION_KEY']
        : []),
    ];
export const api = onRequest({ memory: '512MiB', timeoutSeconds: 120, secrets, invoker: 'public' }, app);
export const onOutbox = onDocumentCreated({ document: 'outbox/{id}', retry: true }, (e) => processEvent(e.params.id));
export const scheduler = onSchedule({ schedule: 'every 5 minutes', timeoutSeconds: 300, secrets }, async () => {
  // Each job runs even if another fails.
  for (const [name, job] of Object.entries({ tick, payTick, refreshDue, academyTick }))
    await job().catch((e: unknown) => logger.error('scheduled job failed', { name, error: String(e) }));
});
