import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { logger } from 'firebase-functions';
import { appCheck, HttpError, identify } from './lib';
import { account } from './routes/account';
import { artists } from './routes/artists';
import { pub } from './routes/public';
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
// The desktop and phone shells serve the same app from these fixed local origins. Nothing else is allowed across origins.
const SHELLS = new Set(['tauri://localhost', 'http://tauri.localhost', 'capacitor://localhost', 'https://localhost']);
app.use((req, res, next) => {
  const o = req.headers.origin;
  res.vary('Origin');
  if (!o || !SHELLS.has(o)) {
    next();
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', o);
  if (req.method !== 'OPTIONS') {
    next();
    return;
  }
  res
    .setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE')
    .setHeader('Access-Control-Allow-Headers', 'authorization, content-type, x-firebase-appcheck')
    .setHeader('Access-Control-Max-Age', '3600')
    .status(204)
    .end();
});
// JSON only: a cross-site form cannot send this type, and no cookies are used, so CSRF has nothing to ride on.
app.use(express.json({ limit: '11mb', type: 'application/json' }));
const api = express.Router();
api.use(appCheck, identify, pub, account, wallet, artists, social, admin);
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
