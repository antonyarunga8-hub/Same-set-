import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import {
  addPeriod,
  analyse,
  artistPart,
  artistsToTry,
  match,
  ask,
  buildQuiz,
  courseSchema,
  canMove,
  CALCS,
  gradeQuiz,
  kenyanPhone,
  lessonsFor,
  markAnswer,
  money,
  parseCsv,
  readHistoryFile,
  stageOf,
  type Play,
  type Question,
} from './index';

const p = (t: string, a: string, n: string, min: number | null, g?: string): Play => ({
  t,
  a,
  n,
  ms: min === null ? null : min * 60000,
  ...(g ? { g } : {}),
});
const plays = [
  p('2026-11-30T21:30:00.000Z', 'Ayub Ogada', 'Kothbiro', 5, 'Folk'),
  p('2026-12-01T08:00:00.000Z', 'Ayub Ogada', 'Kothbiro', 5, 'Folk'),
  p('2026-12-02T08:00:00.000Z', 'Eric Wainaina', 'Daima', 4),
  p('2026-12-02T08:05:00.000Z', 'Eric Wainaina', 'Daima', 0.2),
  p('2026-12-03T20:00:00.000Z', 'Eric Wainaina', 'Nchi', null),
];
describe('listening analytics', () => {
  const r = analyse(plays, { from: '2026-12-01', to: '2026-12-04', offset: 180 });
  it('adds up only recorded time, in the listener’s own days', () => {
    expect(r.hours).toBe(0.2); // 5 + 5 + 4 + 0.2 minutes: 21:30 UTC on 30 November is 1 December in Nairobi
    expect(r.timed).toBe(4);
    expect(r.plays).toBe(4); // the 12-second play is not counted as a play
    expect(r.series.map((s) => s.plays)).toEqual([2, 1, 1, 0]);
  });
  it('says nothing about time when no source recorded it', () => {
    const u = analyse([plays[4]!], { from: '2026-12-01', to: '2026-12-04' });
    expect(u.hours).toBeNull();
    expect(u.artists[0]!.hours).toBeNull();
    expect(u.plays).toBe(1);
  });
  it('ranks, finds first plays, streaks and genre coverage', () => {
    expect(r.artists.map((a) => [a.name, a.plays])).toEqual([
      ['Ayub Ogada', 2],
      ['Eric Wainaina', 2],
    ]);
    expect(r.longestStreak).toBe(3);
    expect(r.genreKnown).toBe(2);
    expect(r.milestones).toEqual(['3 days in a row with music']);
    expect(r.byHour[11]).toBe(2);
    expect(analyse(plays, { from: '2026-12-02', to: '2026-12-04' }).discoveries.map((d) => d.name)).toEqual([
      'Eric Wainaina',
    ]);
  });
  it('leaves hidden artists out of every figure', () =>
    expect(analyse(plays, { from: '2026-12-01', to: '2026-12-04', offset: 180, hidden: ['ayub ogada'] }).plays).toBe(
      2,
    ));
  it('is empty, not invented, with no plays', () => {
    const e = analyse([], { from: '2026-12-01', to: '2026-12-02' });
    expect([e.plays, e.hours, e.artists, e.milestones]).toEqual([0, null, [], []]);
  });
});
describe('history files', () => {
  it('reads both Spotify formats and keeps no address or device', () => {
    const f = readHistoryFile(
      'Streaming_History_Audio_2026.json',
      JSON.stringify([
        {
          ts: '2026-12-01T08:00:00Z',
          ms_played: 1000,
          ip_addr: '10.0.0.1',
          platform: 'x',
          master_metadata_track_name: 'Daima',
          master_metadata_album_artist_name: 'Eric Wainaina',
        },
        {
          ts: '2026-12-01T08:00:00Z',
          ms_played: 1000,
          master_metadata_track_name: null,
          master_metadata_album_artist_name: null,
        },
      ]),
    );
    expect(f).toEqual({
      source: 'spotify_file',
      skipped: 1,
      plays: [{ t: '2026-12-01T08:00:00.000Z', ms: 1000, a: 'Eric Wainaina', n: 'Daima' }],
    });
    const s = readHistoryFile(
      'StreamingHistory0.json',
      JSON.stringify([{ endTime: '2026-12-01 08:00', artistName: 'A', trackName: 'B', msPlayed: 5 }]),
    );
    expect(s.plays[0]!.t).toBe('2026-12-01T08:00:00.000Z');
  });
  it('reads Shazam and Apple files', () => {
    const z = readHistoryFile(
      'shazamlibrary.csv',
      'Shazam Library\nIndex,TagTime,Title,Artist,URL,TrackKey\n1,2026-12-01,"Hey, You",Ann,https://x,1\n',
    );
    expect(z.source).toBe('shazam_file');
    expect(z.plays[0]).toMatchObject({ a: 'Ann', n: 'Hey, You', ms: null });
    const a = readHistoryFile(
      'Apple Music Play Activity.csv',
      'Song Name,Event Start Timestamp,Play Duration Milliseconds,Genre\nDaima,2026-12-01T08:00:00Z,60000,Pop\nDaima,2026-12-01T08:00:00Z,0,Pop\n',
    );
    expect(a.plays).toEqual([
      { t: '2026-12-01T08:00:00.000Z', ms: 60000, a: 'Artist not in the file', n: 'Daima', g: 'Pop' },
    ]);
  });
  it('refuses other files', () => {
    expect(() => readHistoryFile('x.csv', 'a,b,c\n1,2,3')).toThrow(/recognise/);
    expect(parseCsv('a,b,c\r\n"x ""y""",2,3')).toEqual([{ a: 'x "y"', b: '2', c: '3' }]);
  });
});
describe('money', () => {
  it('only moves a payment forward', () => {
    expect(canMove('pending', 'succeeded')).toBe(true);
    expect(canMove('expired', 'succeeded')).toBe(true);
    expect(canMove('succeeded', 'failed')).toBe(false);
    expect(canMove('failed', 'succeeded')).toBe(false);
  });
  it('keeps billing dates inside the month', () => {
    expect(addPeriod('2027-01-31T10:00:00.000Z', 'month')).toBe('2027-02-28T10:00:00.000Z');
    expect(addPeriod('2028-02-29T10:00:00.000Z', 'year')).toBe('2029-02-28T10:00:00.000Z');
    expect(addPeriod('2027-12-15T10:00:00.000Z', 'month')).toBe('2028-01-15T10:00:00.000Z');
  });
  it('formats, splits and reads phone numbers', () => {
    expect(money(150050, 'KES').replace(/\s/g, ' ')).toBe('KES 1,500.50');
    expect(artistPart(999, 70) + (999 - artistPart(999, 70))).toBe(999);
    for (const x of ['0712 345 678', '+254712345678', '254712345678'])
      expect(kenyanPhone.parse(x)).toBe('254712345678');
    expect(kenyanPhone.safeParse('+14155550100').success).toBe(false);
  });
});
describe('assessment', () => {
  const choice = (id: string, objective: string, level: number): Question => ({
    kind: 'choice',
    id,
    objective,
    level,
    prompt: `Question ${id}?`,
    options: ['right', 'b', 'c', 'd'],
    answer: 0,
    why: 'Because.',
  });
  const questions: Question[] = [
    ...[1, 2, 3].map((n) => choice(`a${n}`, 'one', 1)),
    { kind: 'calc', id: 'k', objective: 'two', level: 2, calc: 'tempo_shift' },
  ];
  it('marks calculated answers correctly for every kind and many seeds', () => {
    for (const calc of CALCS)
      for (let s = 1; s < 60; s++) {
        const a = ask({ kind: 'calc', id: 'x', objective: 'o', level: 1, calc }, s * 7919);
        expect(Number.isFinite(a.answer)).toBe(true);
        expect(markAnswer(a, a.answer)).toBe(true);
        expect(markAnswer(a, a.answer + (a.options ? 1 : a.tolerance * 3 + 0.01))).toBe(false);
        if (a.options) expect(new Set(a.options).size).toBe(4);
      }
  });
  it('shuffles options and still knows the answer', () => {
    for (let s = 1; s < 30; s++) {
      const a = ask(questions[0]!, s * 104729);
      expect(a.options![a.answer]).toBe('right');
    }
  });
  it('gives a different but equal retake, and stops when it has no fresh question', () => {
    const past: any[] = [];
    for (let i = 0; i < 3; i++) {
      const q = buildQuiz({ questions }, ['one', 'two'], past, 1000 + i);
      if (!Array.isArray(q)) throw new Error('ran dry');
      expect(q.map((x) => [x.objective, x.level])).toEqual([
        ['one', 1],
        ['two', 2],
      ]);
      for (const old of past.flat()) expect(q.map((x) => x.prompt)).not.toContain(old.prompt);
      past.push(q);
    }
    expect(buildQuiz({ questions }, ['one', 'two'], past, 9)).toEqual({ short: 'one' });
  });
  it('reports the objectives that were missed', () => {
    const q = buildQuiz({ questions }, ['one', 'two'], [], 5) as ReturnType<typeof ask>[];
    const g = gradeQuiz(q, [q[0]!.answer, null], 70);
    expect(g).toEqual({ marks: [true, false], percent: 50, passed: false, missed: ['two'] });
    const l = (id: string, objectives: string[]) => ({ id, objectives, title: id, practice: 'x' }) as never;
    expect(lessonsFor({ lessons: [l('x', ['one']), l('y', ['two'])] }, g.missed).map((x) => x.id)).toEqual(['y']);
  });
  it('names stages from completed work only', () => {
    expect(stageOf({ passed: 0, completed: [] })).toBe('Explorer');
    expect(stageOf({ passed: 1, completed: [] })).toBe('Beginner');
    expect(stageOf({ passed: 9, completed: [{ level: 'advanced' }] })).toBe('Advanced');
  });
});
describe('match with connected music', () => {
  const s = (x: object) => ({
    profile: { favouriteArtists: [], favouriteSongs: [], genres: [], humour: [], personality: {} },
    settings: { matchOnHumour: false, matchOnPersonality: false, matchOnConcerts: false },
    concerts: [],
    concertArtists: [],
    ...x,
  });
  const l = (artists: string[]) => ({ artists, tracks: ['Daima'], albums: [], genres: ['Folk'] });
  it('uses listening only when both people supplied it', () => {
    expect(match(s({ listening: l(['A']) }), s({})).dimensions).toEqual([]);
    const m = match(s({ listening: l(['A', 'B']) }), s({ listening: l(['b', 'C']) }));
    expect(m.reasons).toEqual(['You both listen to B', 'You have both played Daima']);
    expect(m.score).toBe(12);
  });
  it('explains shared communities and suggests only artists they really list', () => {
    const a = s({ communities: ['Benga fans'] }),
      b = s({ communities: ['Benga fans'], profile: { ...s({}).profile, favouriteArtists: ['Nyashinski'] } });
    expect(match(a, b).reasons).toEqual(['You are both in Benga fans']);
    expect(artistsToTry(a, b)).toEqual(['Nyashinski']);
    expect(artistsToTry(b, b)).toEqual([]);
  });
});
describe('starter courses', () => {
  for (const c of COURSES)
    it(`${c.title} is complete and can be retaken`, () => {
      const r = courseSchema.safeParse(c);
      expect(r.error?.issues ?? []).toEqual([]);
      const k = c.checkpoints.find((x) => x.kind === 'quiz')!;
      for (let seed = 1; seed < 40; seed++) {
        const past: any[] = [];
        for (let i = 0; i < 3; i++) {
          const q = buildQuiz(c, k.objectives, past, seed * 7919 + i);
          expect(Array.isArray(q), `seed ${seed}, attempt ${i + 1}: ${JSON.stringify(q)}`).toBe(true);
          past.push(q);
        }
      }
      for (const o of c.objectives) expect(c.lessons.some((l) => l.objectives.includes(o.id))).toBe(true);
      const used = new Set(c.lessons.flatMap((l) => l.sources));
      expect(c.sources.filter((s) => !used.has(s.id)).map((s) => s.id)).toEqual([]);
    });
});
