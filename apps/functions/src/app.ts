import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { logger } from 'firebase-functions';
import { shells } from './cors';
import { appCheck, HttpError, identify } from './lib';
import { account } from './routes/account';
import { artists } from './routes/artists';
import { pub } from './routes/public';
import { academy } from './routes/academy';
import { files } from './routes/files';
import { music } from './routes/music';
import { hooks, pay } from './routes/pay';
import { social } from './routes/social';
import { admin } from './routes/staff';
import { wallet } from './routes/wallet';

export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(shells);
app.use(hooks); // before the JSON reader: webhook signatures cover the exact bytes
// JSON only: a cross-site form cannot send this type, and no cookies are used, so CSRF has nothing to ride on.
app.use(express.json({ limit: '11mb', type: 'application/json' }));
const api = express.Router();
api.use(appCheck, identify, pub, account, wallet, artists, social, music, pay, academy, files, admin);
app.use('/api', api);
app.use((_req, _res) => {
  throw new HttpError(404, 'Not found.', 'not_found');
});
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  const status = (err as { status?: number }).status;
  if (status && status < 500) {
    res
      .status(status)
      .json({ error: status === 413 ? 'That file is too large.' : 'The request could not be read.', code: 'invalid' });
    return;
  }
  const ref = randomUUID().slice(0, 8);
  logger.error('unhandled', { ref, path: req.path, error: err instanceof Error ? err.stack : String(err) });
  res.status(500).json({ error: `Something went wrong on our side. Quote ${ref} to support.`, code: 'internal' });
});
