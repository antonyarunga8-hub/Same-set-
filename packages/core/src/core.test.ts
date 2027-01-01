import { describe, expect, it } from 'vitest';
import { buildCalendar, toIcs } from './calendar';
import {
  canonicalize,
  conditionsMet,
  DEFAULT_AUTOMATIONS,
  DEFAULT_SETTINGS,
  fill,
  isoDate,
  match,
  PLATFORMS,
  resourcePatchSchema,
  resourceSchema,
  RESOURCES,
  searchKey,
  searchTokens,
  sharedStarters,
  signatureSchema,
  STAFF_ROLES,
  staffPermissions,
  toCsv,
  walletCardSchema,
  type MatchSubject,
} from './index';

const person = (p: Partial<MatchSubject['profile']> = {}, x: Partial<MatchSubject> = {}): MatchSubject => ({
  profile: { favouriteArtists: [], favouriteSongs: [], genres: [], humour: [], personality: {}, ...p },
  settings: { matchOnHumour: true, matchOnPersonality: true, matchOnConcerts: true },
  concerts: [],
  concertArtists: [],
  ...x,
});

describe('compatibility', () => {
  it('gives no score and no reasons without shared evidence', () => {
    expect(match(person(), person())).toMatchObject({ score: 0, reasons: [] });
    expect(match(person({ favouriteArtists: ['A'] }), person({ favouriteArtists: ['B'] }))).toMatchObject({
      score: 0,
      reasons: [],
    });
  });
  it('is symmetric and ignores case and accents', () => {
    const a = person({ favouriteArtists: ['Beyoncé', 'Artist B'], genres: ['Jazz'] }),
      b = person({ favouriteArtists: ['beyonce'], genres: ['Jazz', 'Soul'] });
    expect(match(a, b).score).toBe(match(b, a).score);
    expect(match(a, b).reasons[0]).toBe('You both love Beyoncé');
  });
  it('uses humour only when both opted in', () => {
    const a = person({ humour: ['Satire'] }),
      b = person({ humour: ['Satire'] });
    expect(match(a, b).reasons).toHaveLength(1);
    b.settings = { ...b.settings, matchOnHumour: false };
    expect(match(a, b)).toMatchObject({ score: 0, dimensions: [] });
  });
  it('one shared item is not a perfect match; scores stay within 0 to 100', () => {
    const one = person({ favouriteArtists: ['X'] });
    expect(match(one, one).score).toBeLessThan(50);
    const full = person(
      {
        favouriteArtists: ['X', 'Y', 'Z'],
        genres: ['Jazz', 'Soul', 'Pop'],
        humour: ['Satire', 'Memes', 'Wordplay'],
        personality: { spot: 1, plan: 2, sing: 3 },
      },
      { concerts: ['e1', 'e2'], concertArtists: ['X', 'Y'] },
    );
    expect(match(full, full).score).toBe(100);
    expect(sharedStarters(match(full, full)).length).toBeGreaterThan(0);
  });
});
describe('integrity', () => {
  it('canonical form does not depend on key order and keeps array order', () => {
    expect(canonicalize({ b: 1, a: [2, { d: null, c: 'x' }] })).toBe('{"a":[2,{"c":"x","d":null}],"b":1}');
    expect(canonicalize({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(() => canonicalize(NaN)).toThrow();
  });
  it('rejects empty and out-of-box signatures', () => {
    expect(signatureSchema.safeParse([]).success).toBe(false);
    expect(
      signatureSchema.safeParse([
        [
          [0, 0],
          [1, 1],
        ],
      ]).success,
    ).toBe(false);
    expect(signatureSchema.safeParse([Array.from({ length: 9 }, (_, i) => [i * 100, 1])]).success).toBe(false);
  });
});
describe('roles', () => {
  it('only super administrators hold every permission or can grant roles', () => {
    for (const [id, r] of Object.entries(STAFF_ROLES))
      expect((r.permissions as readonly string[]).includes('roles.manage')).toBe(id === 'super_admin');
  });
  it('unknown and prototype roles grant nothing', () =>
    expect(staffPermissions(['nope', 'constructor', '__proto__']).size).toBe(0));
});
describe('resources', () => {
  it('rejects unknown fields and bad values', () => {
    expect(resourceSchema('crm').safeParse({ name: 'A', admin: true }).success).toBe(false);
    expect(resourceSchema('crm').parse({ name: 'A' })).toMatchObject({
      stage: 'new',
      tags: [],
      marketingConsent: false,
    });
    expect(resourcePatchSchema('events').safeParse({ ticketUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(resourcePatchSchema('content').parse({ title: 'x' })).toEqual({ title: 'x' });
  });
  it('title and gate fields exist', () => {
    for (const r of Object.values(RESOURCES))
      for (const n of [r.titleField, ...(r.gates ?? []).map((g) => g.field)])
        expect(r.fields.some((x) => x.name === n)).toBe(true);
  });
  it('csv escapes quotes and formulas', () =>
    expect(toCsv([{ a: '=1+1', b: 'x "y", z', c: -4 }], ['a', 'b', 'c'])).toBe('a,b,c\r\n\'=1+1,"x ""y"", z",-4'));
  it('search key matches stored tokens', () =>
    expect(searchTokens('Uhuru Gardens, Nairobi')).toContain(searchKey('nairo')));
});
describe('dates', () =>
  it('rejects impossible dates', () => {
    expect(isoDate.safeParse('2027-02-30').success).toBe(false);
    expect(walletCardSchema.parse({ artistName: 'A', concertName: 'B', date: '2027-02-28' }).visibility).toBe(
      'private',
    );
  }));
describe('privacy', () =>
  it('defaults are opt-in', () =>
    expect(DEFAULT_SETTINGS).toMatchObject({
      discoverable: false,
      consent: { marketing: false, analytics: false, ai: false },
    })));
describe('automation', () => {
  it('default automations validate', () => {
    for (const { id: _, ...a } of DEFAULT_AUTOMATIONS)
      expect(resourceSchema('automations').safeParse({ ...a, enabled: true }).error).toBeUndefined();
  });
  it('conditions and templates', () => {
    expect(conditionsMet([{ field: 'n', op: 'gte', value: 3 }], { n: 2 })).toBe(false);
    expect(conditionsMet([{ field: 'constructor', op: 'exists' }], {})).toBe(false);
    expect(fill('{{a}}-{{constructor}}', { a: 1 })).toBe('1-');
  });
});
describe('calendar', () => {
  const c = buildCalendar();
  it('covers 26 weeks on nine channels, January to June 2027', () => {
    expect(c).toHaveLength(26 * 9);
    expect(new Set(c.map((e) => e.id)).size).toBe(c.length);
    expect(c[0]!.date).toBe('2027-01-01');
    expect(c.at(-1)!.date).toBe('2027-06-30');
    for (let w = 1; w <= 26; w++)
      expect(new Set(c.filter((e) => e.week === w).map((e) => e.platform)).size).toBe(PLATFORMS.length);
  });
  it('matches the CMS resource and claims no results', () => {
    for (const { id: _, ...e } of c) {
      expect(resourceSchema('calendar').safeParse(e).error).toBeUndefined();
      expect(e.actual).toBeNull();
    }
  });
  it('X captions leave room for a link', () =>
    c.filter((e) => e.platform === 'X').forEach((e) => expect(e.caption.length).toBeLessThan(250)));
  it('exports a valid calendar file', () => {
    const i = toIcs(c);
    expect(i.match(/BEGIN:VEVENT/g)).toHaveLength(234);
    expect(i.split('\r\n').every((l) => [...l].length <= 75)).toBe(true);
  });
});
