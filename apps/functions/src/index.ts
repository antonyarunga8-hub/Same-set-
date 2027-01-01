import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { app } from './app';
import { processEvent, tick } from './engine';
import { EMULATED } from './env';

setGlobalOptions({ region: 'europe-west1', maxInstances: 10 });
// Declared only when deployed, so local work needs no Secret Manager access.
const secrets = EMULATED
  ? []
  : [
      'AUTOGRAPH_SIGNING_KEY',
      ...(process.env.USE_AI_SECRET === 'true' ? ['ANTHROPIC_API_KEY'] : []),
      ...(process.env.USE_TICKETMASTER_SECRET === 'true' ? ['TICKETMASTER_API_KEY'] : []),
    ];
export const api = onRequest({ memory: '512MiB', timeoutSeconds: 120, secrets, invoker: 'public' }, app);
export const onOutbox = onDocumentCreated({ document: 'outbox/{id}', retry: true }, (e) => processEvent(e.params.id));
export const scheduler = onSchedule({ schedule: 'every 5 minutes', timeoutSeconds: 300 }, async () => {
  await tick();
});
