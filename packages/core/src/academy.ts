import { z } from 'zod';
import { camelot, harmonicMoves, type Key } from './dj';
import { GENRES, httpsUrl, isoDate, mediaId } from './schemas';

export const PATHWAYS = {
  dj: { label: 'DJ', about: 'From your first beatmatch to a full performance.' },
  production: { label: 'Music production', about: 'Make, arrange and finish your own tracks.' },
  songwriting: { label: 'Songwriting and composition', about: 'Melody, words, harmony and structure.' },
  vocals: { label: 'Voice and recording', about: 'Sing with care, and record it well.' },
  business: {
    label: 'Music business',
    about: 'Rights, releases, audiences and money. Includes Kenya and East Africa.',
  },
} as const;
export type Pathway = keyof typeof PATHWAYS;
export const PATHWAY_IDS = Object.keys(PATHWAYS) as [Pathway, ...Pathway[]];
export const SOUND_KINDS = [
  'track',
  'loop',
  'acapella',
  'one_shot',
  'effect',
  'stem',
  'midi',
  'project',
  'exercise',
] as const;
export const COURSE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
/** Learning stages. They describe progress here and are never a professional accreditation. */
export const STAGES = [
  'Explorer',
  'Beginner',
  'Developing',
  'Intermediate',
  'Advanced',
  'Professional development',
] as const;
export const COURSE_STATES = ['draft', 'under_review', 'verified', 'published', 'needs_review', 'archived'] as const;
export type CourseState = (typeof COURSE_STATES)[number];
/** Sources older than this go back to a person instead of quietly being presented as current. */
export const SOURCE_MAX_AGE_DAYS = 180;
export const NOT_ACCREDITED =
  'Issued by Same Set Academy for work completed on this platform. It is not an accredited qualification.';

const s = (max: number, min = 0) => z.string().trim().min(min).max(max);
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, 'Lowercase words joined by hyphens');
export const sourceSchema = z.object({
  id,
  title: s(200, 1),
  issuer: s(120, 1),
  url: httpsUrl,
  published: s(40).default(''),
  checkedOn: isoDate,
  applies: s(120).default(''),
});
export const lessonSchema = z.object({
  id,
  module: s(80, 1),
  title: s(120, 1),
  minutes: z.number().int().min(1).max(240),
  objectives: z.array(id).min(1).max(6),
  body: s(20000, 40),
  practice: s(2000, 10),
  sources: z.array(id).max(10),
  studio: z.boolean().default(false),
});
export const CALCS = [
  'tempo_shift',
  'beat_seconds',
  'phrase_seconds',
  'camelot_move',
  'royalty_split',
  'delay_ms',
  'wav_size',
  'songwriter_split',
] as const;
export const questionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('choice'),
    id,
    objective: id,
    level: z.number().int().min(1).max(3),
    prompt: s(600, 5),
    options: z.array(s(300, 1)).min(3).max(6),
    answer: z.number().int().min(0).max(5),
    why: s(600, 5),
  }),
  z.object({ kind: z.literal('calc'), id, objective: id, level: z.number().int().min(1).max(3), calc: z.enum(CALCS) }),
]);
export type Question = z.infer<typeof questionSchema>;
export const checkpointSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('quiz'),
    id,
    title: s(120, 1),
    objectives: z.array(id).min(1).max(12),
    instructions: s(2000, 5),
    passPercent: z.number().int().min(50).max(100),
  }),
  z.object({
    kind: z.literal('practical'),
    id,
    title: s(120, 1),
    objectives: z.array(id).min(1).max(12),
    instructions: s(2000, 5),
    evidence: z.enum(['audio', 'video', 'project', 'text']),
    /** Each retake uses the next brief, so a second try is a new piece of work on the same skills. */
    briefs: z.array(s(1500, 10)).min(2).max(12),
    criteria: z
      .array(z.object({ id, objective: id, text: s(300, 5) }))
      .min(2)
      .max(12),
    need: z.number().int().min(1).max(12),
  }),
]);
export type Checkpoint = z.infer<typeof checkpointSchema>;
export const courseSchema = z
  .object({
    slug: id,
    title: s(120, 3),
    pathway: z.enum(PATHWAY_IDS),
    level: z.enum(COURSE_LEVELS),
    order: z.number().int().min(0).max(99).default(0),
    summary: s(400, 10),
    region: s(200).default(''),
    prerequisites: z.array(id).max(6).default([]),
    access: z.enum(['free', 'member', 'paid']).default('free'),
    objectives: z
      .array(z.object({ id, text: s(240, 5) }))
      .min(1)
      .max(12),
    sources: z.array(sourceSchema).max(40),
    lessons: z.array(lessonSchema).min(1).max(40),
    questions: z.array(questionSchema).max(400),
    checkpoints: z.array(checkpointSchema).min(1).max(10),
  })
  .superRefine((c, x) => {
    const bad = (message: string) => x.addIssue({ code: 'custom', message });
    const obj = new Set(c.objectives.map((o) => o.id)),
      src = new Set(c.sources.map((o) => o.id));
    for (const l of [c.objectives, c.sources, c.lessons, c.questions, c.checkpoints])
      if (new Set(l.map((i) => i.id)).size !== l.length) bad('Two items share an ID.');
    for (const l of c.lessons) {
      if (l.objectives.some((o) => !obj.has(o))) bad(`Lesson "${l.title}" names an objective that does not exist.`);
      if (l.sources.some((o) => !src.has(o))) bad(`Lesson "${l.title}" names a source that does not exist.`);
    }
    for (const q of c.questions) {
      if (!obj.has(q.objective)) bad(`Question ${q.id} names an objective that does not exist.`);
      if (q.kind === 'choice' && q.answer >= q.options.length) bad(`Question ${q.id} has no such answer.`);
    }
    for (const k of c.checkpoints) {
      if (k.objectives.some((o) => !obj.has(o))) bad(`"${k.title}" names an objective that does not exist.`);
      if (k.kind === 'practical' && k.need > k.criteria.length) bad(`"${k.title}" needs more criteria than it has.`);
      if (k.kind === 'quiz')
        for (const o of k.objectives)
          if (!c.questions.some((q) => q.objective === o)) bad(`"${k.title}" has no question for objective ${o}.`);
    }
  });
export type Course = z.infer<typeof courseSchema>;

// ---- questions made from numbers ----
function rng(seed: number) {
  let x = (seed % 2147483646) + 1;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
}
const pick = <T>(r: () => number, l: readonly T[]) => l[Math.floor(r() * l.length)]!;
/** What the learner sees, plus the answer, which stays on the server until the attempt is handed in. */
export interface Asked {
  qid: string;
  objective: string;
  level: number;
  prompt: string;
  options: string[] | null;
  unit: string;
  answer: number;
  tolerance: number;
  why: string;
}
function calc(kind: (typeof CALCS)[number], r: () => number): Omit<Asked, 'qid' | 'objective' | 'level'> {
  const num = (prompt: string, answer: number, unit: string, why: string, tolerance = 0.06) => ({
    prompt,
    answer,
    unit,
    why,
    tolerance,
    options: null,
  });
  switch (kind) {
    case 'tempo_shift': {
      const a = 118 + Math.floor(r() * 12),
        b = a + (1 + Math.floor(r() * 5)) * (r() < 0.5 ? -1 : 1);
      const v = Math.round(((b - a) / a) * 1000) / 10;
      return num(
        `Your track is ${a} BPM and the one playing is ${b} BPM. By what percentage must you change your track’s speed? Use a minus sign for slower, and one decimal place.`,
        v,
        '%',
        `(${b} - ${a}) / ${a} x 100 = ${v}%.`,
      );
    }
    case 'beat_seconds': {
      const b = pick(r, [75, 80, 96, 100, 120, 125, 128, 150]);
      const v = Math.round((60 / b) * 1000) / 1000;
      return num(
        `How many seconds does one beat last at ${b} BPM? Use three decimal places.`,
        v,
        'seconds',
        `60 / ${b} = ${v}.`,
        0.002,
      );
    }
    case 'phrase_seconds': {
      const b = pick(r, [80, 96, 100, 120, 128, 150]),
        n = pick(r, [16, 32, 64]);
      const v = Math.round(((n * 60) / b) * 10) / 10;
      return num(
        `How long is a ${n}-beat phrase at ${b} BPM, in seconds? Use one decimal place.`,
        v,
        'seconds',
        `${n} x 60 / ${b} = ${v}.`,
      );
    }
    case 'camelot_move': {
      const k: Key = { tonic: Math.floor(r() * 12), minor: r() < 0.5 };
      const c = camelot(k),
        good = harmonicMoves(c)[1 + Math.floor(r() * 3)]!;
      const wrong = new Set<string>();
      while (wrong.size < 3) {
        const w = camelot({ tonic: Math.floor(r() * 12), minor: r() < 0.5 });
        if (!harmonicMoves(c).includes(w)) wrong.add(w);
      }
      const options = [good, ...wrong].sort(() => r() - 0.5);
      return {
        prompt: `The track playing is in ${c} on the Camelot wheel. Which of these is a usual harmonic move?`,
        options,
        answer: options.indexOf(good),
        unit: '',
        tolerance: 0,
        why: `From ${c} the usual moves are ${harmonicMoves(c).slice(1).join(', ')}, or staying in ${c}.`,
      };
    }
    case 'royalty_split': {
      const total = (2 + Math.floor(r() * 18)) * 5000,
        p = pick(r, [15, 20, 25, 30, 40]);
      const v = Math.round(total * (1 - p / 100));
      return num(
        `A release earns KES ${total.toLocaleString('en-KE')}. Your distributor keeps ${p}%. How much is left for you, in shillings?`,
        v,
        'KES',
        `${total} x ${100 - p}% = ${v}.`,
        0.5,
      );
    }
    case 'songwriter_split': {
      const n = 2 + Math.floor(r() * 3),
        mine = pick(r, [40, 50, 60]);
      const v = Math.round(((100 - mine) / n) * 10) / 10;
      return num(
        `You agree to hold ${mine}% of a song, and ${n} co-writers share the rest equally. What percentage does each co-writer hold? Use one decimal place.`,
        v,
        '%',
        `(100 - ${mine}) / ${n} = ${v}%.`,
      );
    }
    case 'delay_ms': {
      const b = pick(r, [75, 100, 120, 125, 150]),
        d = pick(r, [
          [1, 'quarter-note'],
          [0.5, 'eighth-note'],
          [0.25, 'sixteenth-note'],
        ] as const);
      const v = Math.round((60000 / b) * d[0]);
      return num(
        `What delay time, in milliseconds, gives a ${d[1]} echo at ${b} BPM?`,
        v,
        'ms',
        `60,000 / ${b} x ${d[0]} = ${v}.`,
        1,
      );
    }
    case 'wav_size': {
      const m = 2 + Math.floor(r() * 5),
        bits = pick(r, [16, 24] as const);
      const v = Math.round((44100 * (bits / 8) * 2 * 60 * m) / 1e5) / 10;
      return num(
        `How big is a ${m}-minute stereo WAV at 44.1 kHz and ${bits}-bit, in megabytes (millions of bytes)? Use one decimal place.`,
        v,
        'MB',
        `44,100 x ${bits / 8} bytes x 2 channels x ${m * 60} seconds = ${v} million bytes.`,
        0.15,
      );
    }
  }
}
export function ask(q: Question, seed: number): Asked {
  const r = rng(seed);
  for (let i = 0; i < 5; i++) r();
  const base = { qid: q.id, objective: q.objective, level: q.level };
  if (q.kind === 'calc') return { ...base, ...calc(q.calc, r) };
  const order = q.options.map((_, i) => ({ i, k: r() })).sort((a, b) => a.k - b.k);
  return {
    ...base,
    prompt: q.prompt,
    options: order.map((o) => q.options[o.i]!),
    answer: order.findIndex((o) => o.i === q.answer),
    unit: '',
    tolerance: 0,
    why: q.why,
  };
}
/**
 * Builds a quiz with one question for each objective and, where there are enough, two. A retake tests the same objectives at
 * the same levels, and never shows a question this learner has already seen. Returns null when the bank has run dry.
 */
export function buildQuiz(
  course: Pick<Course, 'questions'>,
  objectives: string[],
  past: { qid: string; prompt: string; objective: string; level: number }[][],
  seed: number,
): Asked[] | { short: string } {
  const r = rng(seed);
  const seen = new Set(past.flat().map((a) => a.qid)),
    prompts = new Set(past.flat().map((a) => a.prompt));
  const first = past[0];
  const out: Asked[] = [];
  for (const o of objectives) {
    const levels = first ? first.filter((a) => a.objective === o).map((a) => a.level) : [null];
    for (const level of levels) {
      const l = course.questions
        .filter((q) => q.objective === o && (level === null || q.level === level) && !out.some((a) => a.qid === q.id))
        .filter((q) => q.kind === 'calc' || !seen.has(q.id))
        .map((q) => ({ q, k: r() }))
        .sort((a, b) => a.k - b.k);
      const one = l[0]?.q;
      if (!one) return { short: o };
      let a = ask(one, Math.floor(r() * 1e9));
      for (let i = 0; i < 40 && prompts.has(a.prompt); i++) a = ask(one, Math.floor(r() * 1e9));
      if (prompts.has(a.prompt)) return { short: o };
      out.push(a);
    }
  }
  return out;
}
export const markAnswer = (a: Asked, given: number | null | undefined) =>
  typeof given === 'number' && Number.isFinite(given) && Math.abs(given - a.answer) <= a.tolerance;
export function gradeQuiz(asked: Asked[], given: (number | null)[], passPercent: number) {
  const marks = asked.map((a, i) => markAnswer(a, given[i]));
  const percent = Math.round((marks.filter(Boolean).length / asked.length) * 100);
  const missed = [...new Set(asked.filter((_, i) => !marks[i]).map((a) => a.objective))];
  return { marks, percent, passed: percent >= passPercent, missed };
}
/** Lessons that teach what was not shown yet, most relevant first. */
export const lessonsFor = (c: Pick<Course, 'lessons'>, objectives: string[]) =>
  c.lessons
    .map((l) => ({ l, n: l.objectives.filter((o) => objectives.includes(o)).length }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .map(({ l }) => ({ id: l.id, title: l.title, practice: l.practice }));

export function stageOf(x: { passed: number; completed: { level: string }[] }): (typeof STAGES)[number] {
  const has = (l: string) => x.completed.filter((c) => c.level === l).length;
  if (has('advanced') && x.completed.length >= 4) return 'Professional development';
  if (has('advanced')) return 'Advanced';
  if (has('intermediate')) return 'Intermediate';
  if (x.completed.length) return 'Developing';
  return x.passed ? 'Beginner' : 'Explorer';
}

// ---- learner records ----
export const learnerSchema = z.object({
  goals: z.array(s(200, 1)).max(10).default([]),
  interests: z.array(z.enum(GENRES)).max(12).default([]),
  pathways: z.array(z.enum(PATHWAY_IDS)).max(5).default([]),
  weeklyMinutes: z.number().int().min(0).max(6000).default(0),
  selfRating: z.partialRecord(z.enum(PATHWAY_IDS), z.number().int().min(1).max(5)).default({}),
  releasePlan: s(4000).default(''),
  visibility: z.enum(['private', 'connections', 'public']).default('private'),
  trainingConsent: z.literal(false).default(false),
});
export const portfolioItemSchema = z.object({
  title: s(120, 1),
  kind: z.enum(['track', 'mix', 'performance', 'song', 'project', 'other']),
  about: s(1000).default(''),
  link: httpsUrl.or(z.literal('')).default(''),
  submissionId: z
    .string()
    .regex(/^[A-Za-z0-9]{1,40}$/)
    .nullable()
    .default(null),
  visibility: z.enum(['private', 'connections', 'public']).default('private'),
});
export const submissionSchema = z.object({
  text: s(8000).default(''),
  fileId: mediaId.nullable().default(null),
  /** Measured by the learner's browser from the file itself. Shown to the reviewer as such. */
  measured: z
    .object({
      seconds: z.number().min(0).max(36000),
      peakDb: z.number().min(-200).max(20),
      bpm: z.number().min(0).max(300),
    })
    .partial()
    .nullable()
    .default(null),
});
export const reviewSchema = z.object({
  marks: z
    .array(z.object({ id, met: z.boolean(), note: s(1000, 5) }))
    .min(1)
    .max(12),
  summary: s(3000, 10),
});
export const sessionSchema = z.object({
  seconds: z.number().int().min(1).max(36000),
  tracks: z.array(s(160, 1)).max(60),
  score: z.number().int().min(0).max(100).nullable(),
  notes: z.array(s(400)).max(40),
  challenge: s(60).default(''),
  challengePassed: z.boolean().default(false),
  recorded: z.boolean().default(false),
});
/** Certificates are sealed with the same key and method as autographs. */
export interface CertificatePayload {
  v: 1;
  type: 'certificate';
  id: string;
  learnerName: string;
  learnerUid: string;
  kind: 'course' | 'pathway';
  subject: string;
  basis: string[];
  issuer: 'Same Set Academy';
  approvedBy: string;
  issuedAt: string;
}
