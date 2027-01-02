import { z } from 'zod';
import { ARTIST_PERMISSION_IDS, STAFF_ROLE_IDS } from './rbac';

export const GENRES = [
  'Afrobeats',
  'Amapiano',
  'Gengetone',
  'Benga',
  'Bongo Flava',
  'Alternative',
  'Alternative R&B',
  'R&B',
  'Hip-hop',
  'Pop',
  'Rock',
  'Indie',
  'Jazz',
  'Soul',
  'Electronic',
  'House',
  'Reggae',
  'Dancehall',
  'Gospel',
  'Folk',
  'Classical',
  'Metal',
  'Country',
  'Latin',
] as const;
export const HUMOUR = [
  'Sarcasm',
  'Wordplay',
  'Observational',
  'Memes',
  'Satire',
  'Lighthearted',
  'Intellectual',
  'Absurd',
] as const;
export const PERSONALITY_QUESTIONS = [
  { id: 'spot', low: 'Back of the room', high: 'Front of the crowd' },
  { id: 'plan', low: 'Decide on the day', high: 'Plan months ahead' },
  { id: 'sing', low: 'Listen quietly', high: 'Sing every word' },
  { id: 'group', low: 'One good friend', high: 'The bigger the group' },
  { id: 'after', low: 'Home after the encore', high: 'Out until sunrise' },
] as const;

const s = (max: number, min = 0) => z.string().trim().min(min).max(max);
/** A record ID. IDs become database paths, so slashes and dots never get through. A card for a listed event is named `<member>_<event>`. */
const recordId = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/, 'Not a valid ID');
const list = (max: number, len = 80) =>
  z
    .array(s(len, 1))
    .max(max)
    .transform((a) => [...new Set(a)]);
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');
export const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((u) => {
    try {
      return new URL(u).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Use a full https:// link');
export const mediaId = z.string().regex(/^[A-Za-z0-9]{10,40}$/);

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,24}$/, 'Use 3 to 24 letters, numbers or underscores');

export const profileSchema = z.object({
  handle: handleSchema,
  displayName: s(60, 1),
  bio: s(500).default(''),
  city: s(80).default(''),
  photoId: mediaId.nullable().default(null),
  favouriteArtists: list(30).default([]),
  favouriteSongs: list(30, 120).default([]),
  genres: z.array(z.enum(GENRES)).max(12).default([]),
  humour: z.array(z.enum(HUMOUR)).max(8).default([]),
  personality: z
    .partialRecord(z.enum(['spot', 'plan', 'sing', 'group', 'after']), z.number().int().min(1).max(5))
    .default({}),
});
export type Profile = z.infer<typeof profileSchema>;

export const settingsSchema = z.object({
  profileVisibility: z.enum(['public', 'connections', 'private']),
  discoverable: z.boolean(),
  matchOnHumour: z.boolean(),
  matchOnPersonality: z.boolean(),
  matchOnConcerts: z.boolean(),
  messagesFrom: z.enum(['connections', 'requests']),
  notify: z.object({ autographs: z.boolean(), social: z.boolean(), events: z.boolean() }),
  consent: z.object({ marketing: z.boolean(), analytics: z.boolean(), ai: z.boolean() }),
});
export type Settings = z.infer<typeof settingsSchema>;
/** Privacy by default: nothing shared, matched or sent until the person opts in. */
export const DEFAULT_SETTINGS: Settings = {
  profileVisibility: 'connections',
  discoverable: false,
  matchOnHumour: false,
  matchOnPersonality: false,
  matchOnConcerts: false,
  messagesFrom: 'connections',
  notify: { autographs: true, social: true, events: false },
  consent: { marketing: false, analytics: false, ai: false },
};

export const memorySchema = z.object({
  favouriteMoment: s(1000).default(''),
  favouriteSong: s(120).default(''),
  experience: s(4000).default(''),
  friends: list(20, 60).default([]),
  interactions: s(1000).default(''),
  notes: s(4000).default(''),
  photoIds: z.array(mediaId).max(12).default([]),
});
export type Memory = z.infer<typeof memorySchema>;

export const walletCardSchema = z.object({
  eventId: recordId.nullable().default(null),
  artistName: s(120, 1),
  concertName: s(160, 1),
  tour: s(160).default(''),
  venue: s(160).default(''),
  city: s(80).default(''),
  country: s(80).default(''),
  date: isoDate,
  category: s(40).default('Concert'),
  favourite: z.boolean().default(false),
  visibility: z.enum(['private', 'connections', 'public']).default('private'),
  autographImageId: mediaId.nullable().default(null),
  memory: memorySchema.prefault({}),
});
export type WalletCardInput = z.infer<typeof walletCardSchema>;

/** Ink strokes in a 600x240 box: signing captures vector data, so the signature itself is part of the signed record. */
export const signatureSchema = z
  .array(
    z
      .array(z.tuple([z.number().min(0).max(600), z.number().min(0).max(240)]))
      .min(2)
      .max(1500),
  )
  .min(1)
  .max(60)
  .refine((st) => st.reduce((n, x) => n + x.length, 0) >= 8, 'Draw a full signature');
export type Signature = z.infer<typeof signatureSchema>;

export const artistApplicationSchema = z.object({
  name: s(120, 1),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,60}$/),
  bio: s(3000, 20),
  genres: z.array(z.enum(GENRES)).min(1).max(6),
  links: z.array(httpsUrl).min(1).max(8),
  evidence: s(2000, 20),
  contactEmail: z.email().max(200),
});
export const artistProfileSchema = z.object({
  bio: s(3000, 1),
  genres: z.array(z.enum(GENRES)).min(1).max(6),
  links: z.array(httpsUrl).max(8),
  discography: z
    .array(
      z.object({
        title: s(160, 1),
        year: z.number().int().min(1900).max(2100),
        link: httpsUrl.or(z.literal('')).default(''),
      }),
    )
    .max(60)
    .default([]),
  photoId: mediaId.nullable().default(null),
  galleryIds: z.array(mediaId).max(24).default([]),
});
export const teamMemberSchema = z.object({
  handle: handleSchema,
  title: s(60, 1),
  permissions: z.array(z.enum(ARTIST_PERMISSION_IDS)).min(1),
});
export const artistEventSchema = z.object({
  title: s(160, 1),
  tour: s(160).default(''),
  kind: z.enum(['concert', 'festival', 'tour_date']).default('concert'),
  venueName: s(160, 1),
  city: s(80, 1),
  country: s(80, 1),
  date: isoDate,
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .or(z.literal(''))
    .default(''),
  ticketUrl: httpsUrl.or(z.literal('')).default(''),
  description: s(4000).default(''),
});
export const communityEventSchema = artistEventSchema.extend({ artistName: s(120, 1) });
export const editionSchema = z.object({
  name: s(120, 1),
  eventId: recordId,
  limit: z.number().int().min(1).max(100000),
  message: s(200).default(''),
  remoteAllowed: z.boolean().default(false),
});
export const postSchema = z.object({
  body: s(2000, 1),
  cardId: recordId.nullable().default(null),
  communityId: recordId.nullable().default(null),
  artistId: recordId.nullable().default(null),
});
export const reportSchema = z.object({
  targetType: z.enum(['user', 'post', 'comment', 'message', 'event', 'autograph', 'artist']),
  targetId: s(200, 1),
  reason: z.enum(['harassment', 'spam', 'impersonation', 'hate', 'sexual', 'forgery', 'other']),
  details: s(1000).default(''),
});
export const ticketSchema = z.object({
  subject: s(160, 3),
  category: z.enum(['account', 'autograph', 'artist', 'event', 'privacy', 'billing', 'music', 'academy', 'other']),
  body: s(4000, 10),
});
export const staffRolesSchema = z.object({ roles: z.array(z.enum(STAFF_ROLE_IDS)).max(STAFF_ROLE_IDS.length) });
