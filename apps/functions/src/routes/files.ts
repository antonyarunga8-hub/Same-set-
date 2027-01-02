import express, { Router } from 'express';
import { z } from 'zod';
import { access } from '../pay';
import { bucket, db } from '../env';
import { audit, connected, fail, getDoc, limit, me, must, newId, now, parse, pid, rows, staff, type Doc } from '../lib';

export const files = Router();
const MAX = 25 * 1024 * 1024;
/** What a file is comes from its own first bytes, never from its name or what the browser claims. */
export function sniff(b: Buffer): { type: string; ext: string; kind: 'audio' | 'video' | 'midi' } | null {
  const a = (s: number, n: number) => b.toString('latin1', s, s + n);
  if (a(0, 4) === 'RIFF' && a(8, 4) === 'WAVE') return { type: 'audio/wav', ext: 'wav', kind: 'audio' };
  if (a(0, 3) === 'ID3' || (b[0] === 0xff && [0xfb, 0xf3, 0xf2, 0xfa].includes(b[1]!)))
    return { type: 'audio/mpeg', ext: 'mp3', kind: 'audio' };
  if (a(0, 4) === 'fLaC') return { type: 'audio/flac', ext: 'flac', kind: 'audio' };
  if (a(0, 4) === 'OggS') return { type: 'audio/ogg', ext: 'ogg', kind: 'audio' };
  if (a(0, 4) === 'MThd') return { type: 'audio/midi', ext: 'mid', kind: 'midi' };
  if (b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3)
    return b.includes('V_', 0, 'latin1')
      ? { type: 'video/webm', ext: 'webm', kind: 'video' }
      : { type: 'audio/webm', ext: 'webm', kind: 'audio' };
  if (a(4, 4) === 'ftyp')
    return a(8, 3) === 'M4A'
      ? { type: 'audio/mp4', ext: 'm4a', kind: 'audio' }
      : { type: 'video/mp4', ext: 'mp4', kind: 'video' };
  return null;
}
files.post(
  '/files',
  express.raw({ type: ['audio/*', 'video/*', 'application/octet-stream'], limit: MAX }),
  async (req, res) => {
    const q = parse(
      z.object({
        purpose: z.enum(['submission', 'sound']),
        rights: z.enum(['own_work', 'licensed', 'public_domain']),
        name: z.string().trim().max(120).default(''),
      }),
      req.query,
    );
    const c = q.purpose === 'sound' ? staff(req, 'academy.edit') : me(req);
    const b = ((req as { rawBody?: Buffer }).rawBody ?? req.body) as Buffer;
    if (Buffer.isBuffer(b) && b.length > MAX) fail(413, 'The file is over 25 MB.', 'too_large');
    if (!Buffer.isBuffer(b) || b.length < 64) return fail(400, 'Choose a file to upload.', 'invalid');
    const k = sniff(b) ?? fail(415, 'Use a WAV, MP3, FLAC, OGG, M4A, MP4, WebM or MIDI file.', 'unsupported');
    await limit(`file:${c.uid}`, 20, 3600);
    const used = (await rows(db.collection('files').where('ownerUid', '==', c.uid))).reduce((n, f) => n + f.size, 0);
    if (q.purpose === 'submission' && used + b.length > 500 * 1024 * 1024)
      fail(413, 'You have used your 500 MB. Delete an older submission first.', 'quota');
    const id = newId(),
      path = `files/${q.purpose}/${id}.${k.ext}`;
    await bucket()
      .file(path)
      .save(b, { resumable: false, contentType: k.type, metadata: { cacheControl: 'private' } });
    await db.doc(`files/${id}`).set({
      ownerUid: c.uid,
      purpose: q.purpose,
      path,
      type: k.type,
      kind: k.kind,
      ext: k.ext,
      size: b.length,
      name: q.name,
      rights: q.rights,
      at: now(),
    });
    if (q.purpose === 'sound') await audit(c.uid, 'sound.upload', `files/${id}`, { rights: q.rights });
    res.status(201).json({ id, kind: k.kind, size: b.length });
  },
);
export async function maySound(uid: string, s: Doc): Promise<boolean> {
  if (s.status !== 'published' || s.archived) return false;
  if (s.access === 'free') return true;
  const a = await access(uid);
  return s.access === 'member' ? a.member : a.unlocked.has(s.pack);
}
files.get('/files/:id', async (req, res) => {
  const c = me(req);
  const f = await must(`files/${pid(req)}`, 'That file');
  let ok = f.ownerUid === c.uid,
    save = true;
  if (!ok && f.purpose === 'submission') {
    ok = c.staff.has('academy.teach');
    if (!ok)
      for (const p of await rows(db.collection('portfolioItems').where('fileId', '==', f.id).limit(3)))
        ok ||= p.visibility === 'public' || (p.visibility === 'connections' && (await connected(c.uid, p.uid)));
  }
  if (!ok && f.purpose === 'sound') {
    const s = (await rows(db.collection('sounds').where('fileId', '==', f.id).limit(1)))[0];
    ok = c.staff.has('academy.edit') || (!!s && (await maySound(c.uid, s)));
    save = !!s?.download;
  }
  if (!ok) fail(404, 'That file was not found or is private.', 'not_found');
  const wants = req.query.save === '1';
  if (wants && !save) fail(403, 'This sound can be used here but not downloaded.', 'no_download');
  const [b] = await bucket().file(f.path).download();
  res
    .setHeader('Cache-Control', 'private, max-age=600')
    .setHeader('Content-Disposition', `${wants ? 'attachment' : 'inline'}; filename="same-set-${f.id}.${f.ext}"`)
    .type(f.type)
    .send(b);
});
files.delete('/files/:id', async (req, res) => {
  const c = me(req);
  const f = await must(`files/${pid(req)}`, 'That file');
  if (f.ownerUid !== c.uid) fail(404, 'That file was not found or is private.', 'not_found');
  if (
    (await rows(db.collection('submissions').where('fileId', '==', f.id).where('status', '==', 'waiting').limit(1)))
      .length
  )
    fail(409, 'An instructor is reviewing this. Withdraw the work first.');
  await bucket().file(f.path).delete({ ignoreNotFound: true });
  await db.doc(`files/${f.id}`).delete();
  res.json({ ok: true });
});
files.get('/sounds', async (req, res) => {
  const c = me(req);
  const [l, a, saved] = await Promise.all([
    rows(db.collection('sounds').where('status', '==', 'published').where('archived', '==', false).limit(1000)),
    access(c.uid),
    getDoc(`soundShelves/${c.uid}`),
  ]);
  res.json({
    sounds: l.map((s) => ({
      id: s.id,
      title: s.title,
      kind: s.kind,
      genre: s.genre,
      level: s.level,
      bpm: s.bpm,
      camelot: s.camelot,
      about: s.about,
      rights: s.rights,
      licence: s.licence,
      licenceUrl: s.licenceUrl,
      credit: s.credit,
      download: s.download,
      access: s.access,
      pack: s.pack,
      open: s.access === 'free' || (s.access === 'member' ? a.member : a.unlocked.has(s.pack)),
      fileId: s.fileId,
    })),
    saved: saved?.ids ?? [],
  });
});
files.put('/sounds/saved', async (req, res) => {
  const c = me(req);
  const { ids } = parse(z.object({ ids: z.array(z.string().regex(/^[\w:-]{1,80}$/)).max(1000) }), req.body);
  await db.doc(`soundShelves/${c.uid}`).set({ uid: c.uid, ids, at: now() });
  res.json({ ok: true });
});
