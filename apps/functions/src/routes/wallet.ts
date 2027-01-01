import { Router } from 'express';
import { z } from 'zod';
import { walletCardSchema, type WalletCardInput } from '@same-set/core';
import { reindex } from '../engine';
import { bucket, db } from '../env';
import {
  audit,
  code,
  connected,
  emit,
  fail,
  getDoc,
  getMany,
  limit,
  me,
  must,
  newId,
  now,
  parse,
  pid,
  rows,
  staff,
  artistAccess,
  type Ctx,
  type Doc,
} from '../lib';
import { ownMedia } from './account';

export const wallet = Router();
const view = async (cards: Doc[]) => {
  const ids = cards.flatMap((c) => c.autographIds ?? []);
  const m = ids.length ? await getMany('autographs', ids) : new Map<string, Doc>();
  return cards.map((c) => ({
    ...c,
    autographs: (c.autographIds ?? [])
      .map((i: string) => m.get(i))
      .filter(Boolean)
      .map(publicAutograph),
  }));
};
export const publicAutograph = (a: Doc) => ({
  id: a.id,
  artistId: a.artistId,
  artistName: a.artistName,
  authenticity: a.authenticity,
  editionName: a.editionName,
  editionNumber: a.editionNumber,
  editionLimit: a.editionLimit,
  eventTitle: a.eventTitle,
  eventDate: a.eventDate,
  method: a.method,
  issuedAt: a.issuedAt,
  status: a.status,
  signature: a.signature,
  hash: a.hash,
});

wallet.get('/wallet', async (req, res) => {
  const c = me(req);
  res.json(
    await view(
      (await rows(db.collection('walletCards').where('ownerUid', '==', c.uid).limit(1000))).sort((a, b) =>
        b.date.localeCompare(a.date),
      ),
    ),
  );
});
async function fromEvent(b: WalletCardInput): Promise<WalletCardInput> {
  if (!b.eventId) return b;
  const e = await must(`events/${b.eventId}`, 'That event');
  if (!['published', 'completed'].includes(e.status)) fail(404, 'That event was not found.', 'not_found');
  return {
    ...b,
    artistName: e.artistName,
    concertName: e.title,
    tour: e.tour ?? '',
    venue: e.venueName ?? '',
    city: e.city,
    country: e.country,
    date: e.date,
  };
}
const photos = (b: WalletCardInput) => [...b.memory.photoIds, ...(b.autographImageId ? [b.autographImageId] : [])];
wallet.post('/wallet', async (req, res) => {
  const c = me(req);
  await limit(`card:${c.uid}`, 60, 3600);
  const b = await fromEvent(parse(walletCardSchema, req.body));
  await ownMedia(c.uid, photos(b));
  const id = b.eventId ? `${c.uid}_${b.eventId}` : newId();
  try {
    await db
      .doc(`walletCards/${id}`)
      .create({
        ...b,
        ownerUid: c.uid,
        recordNo: `SS-${code(4)}-${code(4)}`,
        attendance: 'self_reported',
        autographIds: [],
        createdAt: now(),
        updatedAt: now(),
      });
  } catch (e: any) {
    if (e.code === 6) fail(409, 'This concert is already in your wallet.', 'exists');
    throw e;
  }
  await reindex(c.uid);
  if (b.eventId && c.settings.discoverable && c.settings.matchOnConcerts) {
    const others = (
      await rows(
        db
          .collection('matchIndex')
          .where('discoverable', '==', true)
          .where('eventIds', 'array-contains', b.eventId)
          .limit(6),
      )
    ).filter((o) => o.id !== c.uid);
    for (const o of others.slice(0, 3))
      await emit('wallet.event_shared', {
        subjectUid: c.uid,
        otherUid: o.id,
        eventId: b.eventId,
        eventTitle: b.concertName,
      });
  }
  res.status(201).json({ id });
});
async function mine(c: Ctx, id: string) {
  const d = await must(`walletCards/${id}`, 'That card');
  return d.ownerUid === c.uid ? d : fail(404, 'That card was not found.', 'not_found');
}
wallet.put('/wallet/:id', async (req, res) => {
  const c = me(req);
  const cur = await mine(c, pid(req));
  const input = parse(walletCardSchema, req.body);
  // A card tied to an event or an autograph keeps its facts; only the personal parts change.
  const fixed =
    cur.eventId || cur.autographIds.length
      ? {
          eventId: cur.eventId,
          artistName: cur.artistName,
          concertName: cur.concertName,
          tour: cur.tour,
          venue: cur.venue,
          city: cur.city,
          country: cur.country,
          date: cur.date,
        }
      : { eventId: null };
  const b = { ...input, ...fixed };
  await ownMedia(c.uid, photos(b as WalletCardInput));
  await db.doc(`walletCards/${cur.id}`).update({ ...b, updatedAt: now() });
  await reindex(c.uid);
  res.json({ ok: true });
});
wallet.delete('/wallet/:id', async (req, res) => {
  const c = me(req);
  const cur = await mine(c, pid(req));
  if (cur.autographIds.length)
    fail(
      409,
      'This card holds an issued autograph, so it cannot be removed. You can make it private.',
      'has_autograph',
    );
  await db.doc(`walletCards/${cur.id}`).delete();
  await reindex(c.uid);
  res.json({ ok: true });
});
wallet.get('/cards/:id', async (req, res) => {
  const d = await must(`walletCards/${pid(req)}`, 'That card');
  const v = req.ctx?.uid;
  const ok =
    v === d.ownerUid ||
    d.visibility === 'public' ||
    (d.visibility === 'connections' && !!v && (await connected(v, d.ownerUid)));
  if (!ok) fail(404, 'That card was not found or is private.', 'not_found');
  const [full] = await view([d]);
  const p = await getDoc(`profiles/${d.ownerUid}`);
  res.json({
    ...full,
    mine: v === d.ownerUid,
    owner: p?.handle ?? null,
    ...(v === d.ownerUid
      ? {}
      : {
          memory: {
            favouriteMoment: d.memory.favouriteMoment,
            favouriteSong: d.memory.favouriteSong,
            photoIds: d.memory.photoIds,
          },
          autographImageId: null,
        }),
  });
});

const PURPOSES = ['profile', 'memory', 'autograph', 'artist', 'cms'] as const;
wallet.post('/media', async (req, res) => {
  const b = parse(
    z.object({
      data: z
        .string()
        .max(11_000_000)
        .regex(/^[A-Za-z0-9+/]+=*$/, 'Not a valid file'),
      purpose: z.enum(PURPOSES),
      artistId: z.string().max(40).optional(),
      alt: z.string().trim().max(300).default(''),
      rights: z.enum(['own_work', 'licensed', 'permission']),
      licence: z.string().trim().max(300).default(''),
    }),
    req.body,
  );
  const c =
    b.purpose === 'cms'
      ? staff(req, 'media.manage')
      : b.purpose === 'artist'
        ? (
            await artistAccess(
              req,
              b.artistId && /^[\w-]+$/.test(b.artistId) ? b.artistId : fail(400, 'Choose an artist.'),
              'profile.edit',
            )
          ).ctx
        : me(req);
  if (b.purpose === 'cms' && (!b.alt || (b.rights !== 'own_work' && !b.licence)))
    fail(400, 'Library images need alt text, and a licence note unless it is your own work.', 'invalid');
  await limit(`media:${c.uid}`, 40, 3600);
  // Decoding and re-encoding proves it is an image and drops GPS, EXIF and anything appended to the file.
  const { default: sharp } = await import('sharp');
  const img = await sharp(Buffer.from(b.data, 'base64'), { limitInputPixels: 50_000_000, failOn: 'error' })
    .metadata()
    .then((m) => (['jpeg', 'png', 'webp', 'heif'].includes(m.format ?? '') ? m : Promise.reject(new Error('format'))))
    .then(() =>
      sharp(Buffer.from(b.data, 'base64'), { limitInputPixels: 50_000_000 })
        .rotate()
        .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#05070f' })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer({ resolveWithObject: true }),
    )
    .catch(() => fail(400, 'Use a JPEG, PNG or WebP photo.', 'bad_image'));
  const id = newId(),
    path = `media/${id}.jpg`;
  await bucket().file(path).save(img.data, { contentType: 'image/jpeg', resumable: false });
  await db
    .doc(`media/${id}`)
    .set({
      ownerUid: c.uid,
      artistId: b.artistId ?? null,
      purpose: b.purpose,
      path,
      alt: b.alt,
      rights: b.rights,
      licence: b.licence,
      width: img.info.width,
      height: img.info.height,
      bytes: img.data.length,
      createdAt: now(),
    });
  if (b.purpose === 'cms') await audit(c.uid, 'media.upload', `media/${id}`, { rights: b.rights });
  res.status(201).json({ id });
});
wallet.get('/media/:id', async (req, res) => {
  const m = await must(`media/${pid(req)}`, 'That photo');
  const v = req.ctx?.uid;
  const open = m.purpose === 'artist' || m.purpose === 'cms';
  let ok = open || v === m.ownerUid || (m.purpose === 'profile' && !!v);
  if (!ok && m.purpose === 'memory')
    for (const d of await rows(db.collection('walletCards').where('memory.photoIds', 'array-contains', m.id).limit(3)))
      ok ||= d.visibility === 'public' || (d.visibility === 'connections' && !!v && (await connected(v, d.ownerUid)));
  if (!ok && req.ctx?.staff.has('moderation.act')) ok = true;
  if (!ok) fail(404, 'That photo was not found or is private.', 'not_found');
  const [buf] = await bucket().file(m.path).download();
  res
    .setHeader('Cache-Control', open ? 'public, max-age=86400' : 'private, max-age=600')
    .type('jpeg')
    .send(buf);
});
