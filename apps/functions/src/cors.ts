import type { NextFunction, Request, Response } from 'express';

// The desktop and phone shells serve the same app from these fixed local origins. Nothing else is allowed across origins.
const SHELLS = new Set(['tauri://localhost', 'http://tauri.localhost', 'capacitor://localhost', 'https://localhost']);
export function shells(req: Request, res: Response, next: NextFunction) {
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
}
