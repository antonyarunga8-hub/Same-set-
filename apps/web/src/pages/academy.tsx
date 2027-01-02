import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router';
import {
  camelot,
  chordMidi,
  CLEAR_PULSE,
  findBeats,
  GENRES,
  NOT_ACCREDITED,
  PATHWAY_IDS,
  PATHWAYS,
  PRACTICE_TRACKS,
  SOUND_KINDS,
  STAGES,
  wav,
  type Pathway,
} from '@same-set/core';
import {
  del,
  fileBlob,
  fmtDate,
  fmtTime,
  patch,
  post,
  put,
  save,
  uploadFile,
  useGet,
  useRefresh,
  words,
  type Me,
} from '../lib';
import {
  Button,
  Check,
  Chips,
  Empty,
  Field,
  Form,
  Head,
  Load,
  Markdown,
  Modal,
  Panel,
  Select,
  Stat,
  Status,
  Tabs,
  TagInput,
  Text,
  useAction,
} from '../ui';
import { InPhase } from '../charts';
import { renderPractice } from '../dj/engine';
import { tape } from '../dj/tape';
import { Offers } from './pay';

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const LIVE = 15_000;
export function AcademyShell() {
  return (
    <>
      <nav aria-label="Academy" className="mb-8 flex flex-wrap gap-x-6 border-b border-line pb-3">
        {[
          ['/app/academy', 'Courses'],
          ['/app/academy/me', 'My learning'],
          ['/app/academy/artist', 'Artist development'],
          ['/app/academy/sounds', 'Sound library'],
        ].map(([to, l]) => (
          <NavLink
            key={to}
            to={to!}
            end
            className={({ isActive }) =>
              `py-2 font-medium ${isActive ? 'underline decoration-2 underline-offset-8' : 'text-dim hover:text-ink'}`
            }
          >
            {l}
          </NavLink>
        ))}
      </nav>
      <Outlet context={useOutletContext<Me>()} />
    </>
  );
}
const LEVEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;
const ACCESS = { free: 'Free', member: 'For members', paid: 'Paid course' } as const;
/** Progress is passed checkpoints. Reading alone never fills it. */
function Progress({ done, of }: { done: number; of: number }) {
  return (
    <span className="block">
      <span className="block h-2 overflow-hidden rounded-full bg-raise">
        <span className="block h-full rounded-full bg-blue" style={{ width: `${of ? (done / of) * 100 : 0}%` }} />
      </span>
      <span className="mt-1 block text-[0.95rem] text-dim">
        {done} of {of} checkpoints passed
      </span>
    </span>
  );
}
const passed = (e: any) => Object.values((e?.checkpoints ?? {}) as Record<string, any>).filter((k) => k.passed).length;

export function AcademyHome() {
  const q = useGet('/academy');
  const [path, set] = useState('all'),
    [level, setLevel] = useState('all');
  return (
    <>
      <Head
        title="Same Set Academy"
        intro="Learn to DJ, produce, write, sing and run your music. You move on by showing what you can do."
        help="academy-students"
      >
        <Link className="btn btn-side" to="/app/dj">
          DJ Studio
        </Link>
      </Head>
      <Load q={q}>
        {(d) => {
          const mine = new Map<string, any>(d.enrolments.map((e: any) => [e.slug, e]));
          const now = d.enrolments
            .filter((e: any) => !e.completedAt)
            .sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt))[0];
          const at = now && d.courses.find((c: any) => c.slug === now.slug);
          if (!d.courses.length)
            return (
              <Empty
                title="No courses are open yet"
                action={
                  <Link className="btn btn-main" to="/app/dj">
                    Practise in the DJ Studio
                  </Link>
                }
              >
                Every course is checked by a person before it opens. The studio and practice tracks are ready now.
              </Empty>
            );
          const l = d.courses.filter(
            (c: any) => (path === 'all' || c.pathway === path) && (level === 'all' || c.level === level),
          );
          return (
            <>
              {at && (
                <Panel className="mb-9">
                  <div className="flex flex-wrap items-center justify-between gap-5">
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="text-dim">Carry on</p>
                      <h2 className="mb-3">{at.title}</h2>
                      <Progress done={passed(now)} of={at.checkpoints} />
                    </div>
                    <Link
                      className="btn btn-main"
                      to={now.last ? `/app/academy/c/${at.slug}/l/${now.last}` : `/app/academy/c/${at.slug}`}
                    >
                      Open
                    </Link>
                  </div>
                </Panel>
              )}
              <div className="mb-8 grid gap-4 sm:grid-cols-2">
                <Select
                  label="Pathway"
                  value={path}
                  on={set}
                  options={[
                    ['all', 'All pathways'],
                    ...PATHWAY_IDS.map((p) => [p, PATHWAYS[p].label] as [string, string]),
                  ]}
                />
                <Select
                  label="Level"
                  value={level}
                  on={setLevel}
                  options={[['all', 'All levels'], ...(Object.entries(LEVEL) as [string, string][])]}
                />
              </div>
              {PATHWAY_IDS.filter((p) => l.some((c: any) => c.pathway === p)).map((p) => (
                <section key={p} className="mb-10">
                  <h2>{PATHWAYS[p].label}</h2>
                  <p className="mb-4 mt-1 text-dim">{PATHWAYS[p].about}</p>
                  <ul className="border-b border-line">
                    {l
                      .filter((c: any) => c.pathway === p)
                      .map((c: any) => (
                        <li key={c.slug} className="border-t border-line">
                          <Link
                            to={`/app/academy/c/${c.slug}`}
                            className="grid gap-x-8 gap-y-3 py-5 sm:grid-cols-[1fr_13rem]"
                          >
                            <span>
                              <span className="text-lg font-semibold">{c.title}</span>
                              <span className="mt-1 block text-dim">{c.summary}</span>
                            </span>
                            <span className="text-dim">
                              <span className="block text-ink">{LEVEL[c.level as 'beginner']}</span>
                              {c.lessons} lessons, about {Math.round((c.minutes / 60) * 2) / 2} hours
                              <span className="block">
                                {mine.has(c.slug)
                                  ? mine.get(c.slug).completedAt
                                    ? 'Finished'
                                    : 'Joined'
                                  : ACCESS[c.access as 'free']}
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
              {!l.length && <Empty title="No course fits both choices">Try another level.</Empty>}
              <p className="text-dim">{NOT_ACCREDITED}</p>
            </>
          );
        }}
      </Load>
    </>
  );
}

// ---- course ----
const KSTATE = (c: any, k: any) => {
  const e = c.enrolment?.checkpoints?.[k.id];
  if (e?.passed) return { t: 'Passed', good: true };
  if (c.submissions.some((s: any) => s.checkpoint === k.id && s.status === 'waiting'))
    return { t: 'With an instructor' };
  return { t: e?.attempts ? 'Not yet' : 'Not tried' };
};
export function CoursePage() {
  const { slug } = useParams();
  const q = useGet(`/academy/courses/${slug}`, { refetchInterval: LIVE });
  const r = useRefresh(),
    go = useNavigate();
  const [skip, setSkip] = useState('');
  const join = useAction(async (s: boolean) => {
    try {
      await post(`/academy/courses/${slug}/enrol`, { skip: s });
    } catch (e) {
      if ((e as { code?: string }).code === 'prerequisite') return setSkip((e as Error).message);
      throw e;
    }
    setSkip('');
    await r('/academy');
  }, {});
  const talk = useAction((id: string) => post(`/communities/${id}/join`), { then: () => go('/app/community') });
  const cert = useAction(() => post('/academy/certificates', { kind: 'course', slug }), {
    done: 'Asked. A person checks your work before it is issued.',
    then: () => (r('/academy'), go('/app/academy/me')),
  });
  return (
    <Load q={q}>
      {(c) => {
        const mods = [...new Set(c.lessons.map((l: any) => l.module))] as string[];
        const src = c.sources as any[];
        return (
          <>
            <Head title={c.title} intro={c.summary}>
              {c.enrolment ? (
                <>
                  <Link className="btn btn-side" to={`/app/academy/c/${slug}/tutor`}>
                    Ask the tutor
                  </Link>
                  <Link className="btn btn-main" to={`/app/academy/c/${slug}/l/${c.enrolment.last ?? c.lessons[0].id}`}>
                    {c.enrolment.last ? 'Carry on' : 'Start'}
                  </Link>
                </>
              ) : (
                c.open && (
                  <Button kind="main" busy={join.isPending} onClick={() => join.mutate(false)}>
                    Join the course
                  </Button>
                )
              )}
            </Head>
            <p className="mb-8 text-dim">
              {LEVEL[c.level as 'beginner']}.{' '}
              {c.reviewed ? `Checked by ${c.reviewed.by} on ${fmtDate(c.reviewed.at)}.` : ''}{' '}
              {c.region && `Applies to: ${c.region}.`}
              {c.needsReview && (
                <span className="font-semibold text-bad">
                  {' '}
                  Some sources are due to be checked again. Details may have changed.
                </span>
              )}
            </p>
            {!c.open && (
              <Panel title="Join this course" className="mb-8">
                <Offers
                  kind={c.access === 'member' ? ['membership', 'artist_plan'] : ['course']}
                  unlocks={c.access === 'member' ? undefined : c.slug}
                  empty="This course is not on sale right now."
                />
              </Panel>
            )}
            <div className="grid gap-10 md:grid-cols-[1fr_17rem]">
              <div>
                {mods.map((m) => (
                  <section key={m} className="mb-8">
                    <h2 className="mb-2">{m}</h2>
                    <ol className="border-b border-line">
                      {c.lessons
                        .filter((l: any) => l.module === m)
                        .map((l: any) => {
                          const e = c.enrolment?.lessons?.[l.id];
                          const row = (
                            <span className="flex flex-wrap justify-between gap-x-4 py-3.5">
                              <span className="font-medium">{l.title}</span>
                              <span className={e?.practisedAt ? 'text-good' : 'text-dim'}>
                                {e?.practisedAt ? `Practised, ${e.minutes} min` : e ? 'Opened' : `${l.minutes} min`}
                              </span>
                            </span>
                          );
                          return (
                            <li key={l.id} className="border-t border-line">
                              {c.enrolment && c.open ? <Link to={`/app/academy/c/${slug}/l/${l.id}`}>{row}</Link> : row}
                            </li>
                          );
                        })}
                    </ol>
                  </section>
                ))}
                <section>
                  <h2 className="mb-1">Checkpoints</h2>
                  <p className="mb-2 text-dim">
                    You finish the course by passing all of these. Opening a lesson does not count.
                  </p>
                  <ol className="border-b border-line">
                    {c.checkpoints.map((k: any) => {
                      const s = KSTATE(c, k);
                      const row = (
                        <span className="flex flex-wrap justify-between gap-x-4 py-3.5">
                          <span>
                            <span className="font-medium">{k.title}</span>
                            <span className="block text-dim">
                              {k.kind === 'quiz'
                                ? `Quiz, pass at ${k.passPercent}%`
                                : `Practical work, ${k.evidence}. Reviewed by an instructor`}
                            </span>
                          </span>
                          <Status v={s.t} good={s.good} />
                        </span>
                      );
                      return (
                        <li key={k.id} className="border-t border-line">
                          {c.enrolment && c.open ? <Link to={`/app/academy/c/${slug}/k/${k.id}`}>{row}</Link> : row}
                        </li>
                      );
                    })}
                  </ol>
                </section>
                {c.enrolment?.completedAt && (
                  <Panel title="Course finished" className="mt-8">
                    <p className="mb-4">You passed every checkpoint on {fmtDate(c.enrolment.completedAt)}.</p>
                    <Button kind="main" busy={cert.isPending} onClick={() => cert.mutate()}>
                      Ask for a certificate
                    </Button>
                  </Panel>
                )}
              </div>
              <aside className="space-y-8">
                {c.enrolment && <Progress done={passed(c.enrolment)} of={c.checkpoints.length} />}
                <section>
                  <h3 className="mb-2">You will be able to</h3>
                  <ul className="list-disc space-y-1.5 pl-5">
                    {c.objectives.map((o: any) => (
                      <li key={o.id}>{o.text}</li>
                    ))}
                  </ul>
                </section>
                {c.community && c.enrolment && (
                  <Button busy={talk.isPending} onClick={() => talk.mutate(c.community)}>
                    Join the class discussion
                  </Button>
                )}
                <section>
                  <h3 className="mb-2">Sources</h3>
                  <Sources l={src} />
                </section>
              </aside>
            </div>
            {skip && (
              <Modal title="One step first" close={() => setSkip('')}>
                <p>{skip}</p>
                <div className="mt-6 flex justify-end gap-3">
                  <Button onClick={() => setSkip('')}>Go back</Button>
                  <Button kind="main" busy={join.isPending} onClick={() => join.mutate(true)}>
                    I have the skills
                  </Button>
                </div>
              </Modal>
            )}
          </>
        );
      }}
    </Load>
  );
}
function Sources({ l }: { l: any[] }) {
  return l.length ? (
    <ul className="space-y-3">
      {l.map((s) => (
        <li key={s.url + s.title}>
          <a className="link" href={s.url} target="_blank" rel="noopener noreferrer">
            {s.title}
          </a>
          <span className="block text-[0.95rem] text-dim">
            {s.issuer}
            {s.applies && `, ${s.applies}`}. Checked {fmtDate(s.checkedOn)}
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-dim">None.</p>
  );
}
export function LessonPage() {
  const { slug, id } = useParams();
  const q = useGet(`/academy/courses/${slug}`);
  const r = useRefresh();
  const [minutes, setMinutes] = useState('20'),
    [note, setNote] = useState('');
  useEffect(() => {
    void post(`/academy/courses/${slug}/lessons/${id}`, {}).catch(() => undefined);
    setNote('');
  }, [slug, id]);
  const log = useAction(() => post(`/academy/courses/${slug}/lessons/${id}`, { minutes: Number(minutes), note }), {
    done: 'Practice saved.',
    then: () => (setNote(''), r('/academy', `/academy/courses/${slug}`)),
  });
  return (
    <Load q={q}>
      {(c) => {
        const i = c.lessons.findIndex((l: any) => l.id === id),
          l = c.lessons[i];
        if (!l?.body)
          return (
            <Empty
              title="Join the course to read this"
              action={
                <Link className="btn btn-main" to={`/app/academy/c/${slug}`}>
                  Open the course
                </Link>
              }
            />
          );
        const next = c.lessons[i + 1],
          e = c.enrolment?.lessons?.[id!];
        const k = c.checkpoints.find((x: any) => !c.enrolment?.checkpoints?.[x.id]?.passed);
        return (
          <article className="mx-auto max-w-3xl">
            <p className="mb-3">
              <Link className="link" to={`/app/academy/c/${slug}`}>
                {c.title}
              </Link>
              <span className="text-dim">
                , {l.module}, lesson {i + 1} of {c.lessons.length}
              </span>
            </p>
            <Head title={l.title} />
            <div className="prose">
              <Markdown text={l.body} />
            </div>
            <Panel title="Practise" className="mt-10">
              <p className="whitespace-pre-line">{l.practice}</p>
              {l.studio && (
                <Link className="btn btn-side mt-4" to="/app/dj">
                  Open the DJ Studio
                </Link>
              )}
              <Form on={() => log.mutate()} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
                  <Field label="Minutes">
                    {(x) => (
                      <input
                        id={x}
                        className="field"
                        type="number"
                        min={1}
                        max={600}
                        required
                        value={minutes}
                        onChange={(ev) => setMinutes(ev.target.value)}
                      />
                    )}
                  </Field>
                  <Text
                    label="What did you do?"
                    value={note}
                    on={setNote}
                    required
                    max={2000}
                    help="One line you will understand in a month."
                  />
                </div>
                <Button type="submit" busy={log.isPending}>
                  Save practice
                </Button>
                {e?.practisedAt && <p className="text-good">{e.minutes} minutes saved for this lesson.</p>}
              </Form>
            </Panel>
            <section className="mt-8">
              <h3 className="mb-2">Sources for this lesson</h3>
              <Sources l={c.sources.filter((s: any) => l.sources.includes(s.id))} />
            </section>
            <div className="mt-10 flex flex-wrap justify-between gap-3">
              <Link className="btn btn-side" to={`/app/academy/c/${slug}/tutor?lesson=${id}`}>
                Ask the tutor
              </Link>
              {next ? (
                <Link className="btn btn-main" to={`/app/academy/c/${slug}/l/${next.id}`}>
                  Next: {next.title}
                </Link>
              ) : (
                k && (
                  <Link className="btn btn-main" to={`/app/academy/c/${slug}/k/${k.id}`}>
                    Checkpoint: {k.title}
                  </Link>
                )
              )}
            </div>
          </article>
        );
      }}
    </Load>
  );
}

// ---- checkpoints ----
const Plan = ({ slug, l }: { slug: string; l: any[] }) =>
  l.length > 0 && (
    <Panel title="Before you try again">
      <ol className="list-decimal space-y-3 pl-5">
        {l.map((x) => (
          <li key={x.id}>
            <Link className="link" to={`/app/academy/c/${slug}/l/${x.id}`}>
              {x.title}
            </Link>
            <span className="block text-dim">{x.practice}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
export function CheckpointPage() {
  const { slug, id } = useParams();
  const q = useGet(`/academy/courses/${slug}`);
  return (
    <Load q={q}>
      {(c) => {
        const k = c.checkpoints.find((x: any) => x.id === id);
        if (!k) return <Empty title="No such checkpoint" />;
        return (
          <div className="mx-auto max-w-3xl">
            <p className="mb-3">
              <Link className="link" to={`/app/academy/c/${slug}`}>
                {c.title}
              </Link>
            </p>
            <Head title={k.title} intro={k.instructions} />
            <h3 className="mb-2">What this checks</h3>
            <ul className="mb-8 list-disc space-y-1 pl-5">
              {k.objectives.map((o: string) => (
                <li key={o}>{c.objectives.find((x: any) => x.id === o)?.text}</li>
              ))}
            </ul>
            {k.kind === 'quiz' ? <Quiz slug={slug!} k={k} /> : <Practical slug={slug!} k={k} />}
          </div>
        );
      }}
    </Load>
  );
}
function Quiz({ slug, k }: { slug: string; k: any }) {
  const q = useGet(`/academy/courses/${slug}/attempts/${k.id}`);
  const [run, setRun] = useState<any>(null),
    [a, set] = useState<(number | null)[]>([]);
  const r = useRefresh();
  const start = useAction(() => post(`/academy/courses/${slug}/quiz/${k.id}`), {
    then: (x: any) => (setRun(x), set(x.questions.map(() => null)), scrollTo(0, 0)),
  });
  const hand = useAction(() => post(`/academy/attempts/${run.id}`, { answers: a }), {
    then: () => (setRun(null), scrollTo(0, 0), r(`/academy/courses/${slug}`, '/academy')),
  });
  if (run)
    return (
      <Form on={() => hand.mutate()} className="space-y-8">
        <p className="text-dim">
          Attempt {run.n}. {a.filter((x) => x !== null).length} of {a.length} answered. Answers and reasons appear when
          you hand in.
        </p>
        {run.questions.map((x: any, i: number) =>
          x.options ? (
            <fieldset key={i} className="panel p-5">
              <legend className="float-left mb-3 font-semibold">
                {i + 1}. {x.prompt}
              </legend>
              <div className="clear-both space-y-1">
                {x.options.map((o: string, j: number) => (
                  <label key={j} className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      type="radio"
                      name={`q${i}`}
                      className="size-5 shrink-0 accent-[var(--blue)]"
                      checked={a[i] === j}
                      onChange={() => set(a.map((y, n) => (n === i ? j : y)))}
                    />
                    {o}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <div key={i} className="panel p-5">
              <Field label={`${i + 1}. ${x.prompt}`} help={`Answer in ${x.unit}`}>
                {(n) => (
                  <input
                    id={n}
                    className="field !w-44"
                    type="number"
                    step="any"
                    value={a[i] ?? ''}
                    onChange={(e) =>
                      set(a.map((y, m) => (m === i ? (e.target.value === '' ? null : Number(e.target.value)) : y)))
                    }
                  />
                )}
              </Field>
            </div>
          ),
        )}
        <Button type="submit" kind="main" busy={hand.isPending}>
          Hand in
        </Button>
      </Form>
    );
  return (
    <Load q={q}>
      {(d) => (
        <>
          {!d ? (
            <p className="mb-6">
              Pass mark {k.passPercent}%. There is no time limit. If you do not pass, you get feedback and a new set of
              questions on the same skills.
            </p>
          ) : (
            <div className="mb-8 space-y-8">
              <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
                <Stat n={`${d.percent}%`} label={d.passed ? 'Passed' : `Not yet. The pass mark is ${k.passPercent}%`} />
                {d.history.length > 1 && (
                  <Stat n={d.history.map((h: any) => `${h.percent}%`).join(', ')} label="each attempt so far" />
                )}
              </div>
              {d.missed.length > 0 && (
                <section>
                  <h2 className="mb-2">Not shown yet</h2>
                  <ul className="list-disc space-y-1 pl-5">
                    {d.missed.map((m: string) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </section>
              )}
              {!d.passed && <Plan slug={slug} l={d.plan} />}
              <section>
                <h2 className="mb-3">Your answers</h2>
                <ol className="border-b border-line">
                  {d.answers.map((x: any, i: number) => {
                    const say = (v: number | null) =>
                      v === null ? 'No answer' : x.options ? x.options[v] : `${v} ${x.unit}`;
                    return (
                      <li key={i} className="border-t border-line py-4">
                        <p className="font-semibold">
                          {i + 1}. {x.prompt}
                        </p>
                        <p className={`mt-1 ${x.right ? 'text-good' : 'text-bad'}`}>
                          {x.right ? 'Right' : 'Wrong'}: {say(x.yours)}
                        </p>
                        {!x.right && <p>Answer: {say(x.answer)}</p>}
                        <p className="mt-1 text-dim">{x.why}</p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          )}
          {!d?.passed && (
            <>
              <Button
                kind="main"
                busy={start.isPending}
                disabled={!!d && Date.parse(d.againAt) > Date.now()}
                onClick={() => start.mutate()}
              >
                {d ? 'Try new questions' : 'Start'}
              </Button>
              {d && Date.parse(d.againAt) > Date.now() && (
                <p className="mt-2 text-dim">You can try again from {fmtTime(d.againAt)}. Practise first.</p>
              )}
            </>
          )}
        </>
      )}
    </Load>
  );
}
/** Reads length, peak level and tempo from the file on this device, so feedback starts from facts. */
async function measure(b: Blob) {
  try {
    const c = new OfflineAudioContext(1, 1, 44100);
    const a = await c.decodeAudioData(await b.arrayBuffer());
    const x = a.getChannelData(0);
    let p = 0;
    for (let k = 0; k < a.numberOfChannels; k++)
      for (const v of a.getChannelData(k)) if (Math.abs(v) > p) p = Math.abs(v);
    const t = findBeats(x, a.sampleRate);
    return {
      seconds: Math.round(a.duration * 10) / 10,
      peakDb: Math.round(200 * Math.log10(Math.max(p, 1e-9))) / 10,
      ...(t.confidence >= CLEAR_PULSE ? { bpm: Math.round(t.bpm * 10) / 10 } : {}),
    };
  } catch {
    return null; // video without readable sound, MIDI and project files
  }
}
export const Measured = ({ m }: { m: any }) =>
  m && (
    <p className="text-dim">
      Measured on the learner’s device: {time(m.seconds ?? 0)} long, highest level {m.peakDb} dBFS
      {m.bpm ? `, about ${m.bpm} BPM` : ''}.
    </p>
  );
export function Play({ id, kind }: { id: string; kind?: string }) {
  const [u, set] = useState('');
  useEffect(() => () => URL.revokeObjectURL(u), [u]);
  const get = useAction(async () => set(URL.createObjectURL(await fileBlob(id))));
  if (!u)
    return (
      <Button busy={get.isPending} onClick={() => get.mutate()}>
        {kind === 'midi' ? 'Get the file' : 'Play'}
      </Button>
    );
  return kind === 'video' ? (
    <video controls src={u} className="w-full rounded-xl" />
  ) : kind === 'midi' ? (
    <a className="btn btn-side" href={u} download="same-set.mid">
      Save the file
    </a>
  ) : (
    <audio controls autoPlay src={u} className="w-full" />
  );
}
const SUB: Record<string, string> = {
  waiting: 'With an instructor',
  passed: 'Passed',
  not_yet: 'Not yet',
  withdrawn: 'Withdrawn',
};
function Practical({ slug, k }: { slug: string; k: any }) {
  const q = useGet(`/academy/courses/${slug}/practical/${k.id}`, { refetchInterval: LIVE });
  const me = useOutletContext<Me>();
  const r = useRefresh();
  const again = () => r(`/academy/courses/${slug}/practical/${k.id}`, `/academy/courses/${slug}`, '/academy');
  const [text, setText] = useState(''),
    [file, setFile] = useState<{ blob: Blob; name: string } | null>(null),
    [mine, setMine] = useState(false);
  const hand = useAction(
    async () => {
      const f = file && (await uploadFile(file.blob, 'submission', 'own_work', file.name));
      await post(`/academy/courses/${slug}/practical/${k.id}`, {
        text,
        fileId: f?.id ?? null,
        measured: file ? await measure(file.blob) : null,
      });
    },
    { done: 'Handed in. We will notify you when it is reviewed.', then: () => (setText(''), setFile(null), again()) },
  );
  const act = useAction((x: string) => post(`/academy/submissions/${x}`), { then: again });
  return (
    <Load q={q}>
      {(d) => (
        <div className="space-y-8">
          <section>
            <h3 className="mb-2">
              An instructor looks for these. You need {k.need} of {k.criteria.length}.
            </h3>
            <ul className="list-disc space-y-1 pl-5">
              {k.criteria.map((c: any) => (
                <li key={c.id}>{c.text}</li>
              ))}
            </ul>
          </section>
          {[...d.history].reverse().map((s: any) => (
            <Panel
              key={s.id}
              title={`Attempt ${s.n}`}
              action={<Status v={SUB[s.status]!} good={s.status === 'passed'} />}
            >
              <p className="text-dim">{s.brief}</p>
              {s.text && <p className="my-4 whitespace-pre-line">{s.text}</p>}
              <Measured m={s.measured} />
              {s.fileId && (
                <div className="mt-3">
                  <Play id={s.fileId} />
                </div>
              )}
              {s.review && (
                <div className="mt-5 border-t border-line pt-5">
                  <p className="whitespace-pre-line">{s.review.summary}</p>
                  <ul className="mt-4 space-y-3">
                    {s.review.marks.map((m: any) => (
                      <li key={m.id}>
                        <span className={`font-semibold ${m.met ? 'text-good' : 'text-bad'}`}>
                          {m.met ? 'Shown' : 'Not yet'}
                        </span>
                        : {k.criteria.find((c: any) => c.id === m.id)?.text}
                        <span className="block text-dim">{m.note}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-dim">
                    Reviewed by {s.review.by}, {fmtDate(s.review.at)}
                  </p>
                </div>
              )}
              {s.formative && (
                <div className="mt-5 border-t border-line pt-5">
                  <h3 className="mb-2">Early pointers from the AI tutor</h3>
                  <Markdown text={s.formative.text} />
                </div>
              )}
              {s.status === 'waiting' && (
                <div className="mt-5 flex flex-wrap gap-3">
                  {!s.formative && me.settings.consent.ai && (
                    <Button busy={act.isPending} onClick={() => act.mutate(`${s.id}/formative`)}>
                      Get early pointers
                    </Button>
                  )}
                  <Button kind="bad" busy={act.isPending} onClick={() => act.mutate(`${s.id}/withdraw`)}>
                    Withdraw
                  </Button>
                </div>
              )}
            </Panel>
          ))}
          <Plan slug={slug} l={d.plan} />
          {d.brief && (
            <Panel title={d.n > 1 ? `Attempt ${d.n}: a new brief on the same skills` : 'Your brief'}>
              <p className="mb-6 whitespace-pre-line text-lg">{d.brief}</p>
              <Form on={() => hand.mutate()}>
                {k.evidence !== 'text' && (
                  <div>
                    <Field
                      label={`Your ${k.evidence}`}
                      help="WAV, MP3, FLAC, OGG, M4A, MP4, WebM or MIDI, up to 25 MB. Only you and instructors can open it. It is never used to train AI."
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="file"
                          className="field"
                          accept={k.evidence === 'video' ? 'video/*' : 'audio/*,video/*,.mid,.midi'}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            setFile(f ? { blob: f, name: f.name } : null);
                          }}
                        />
                      )}
                    </Field>
                    {tape.last && k.evidence === 'audio' && (
                      <Button className="mt-3" onClick={() => setFile({ blob: tape.last!.blob, name: 'studio-mix' })}>
                        Use my last studio recording, {time(tape.last.seconds)}
                      </Button>
                    )}
                    {file && <p className="mt-2 font-semibold">Ready: {file.name}</p>}
                  </div>
                )}
                <Text
                  label={k.evidence === 'text' ? 'Your work' : 'Notes for the instructor'}
                  rows={k.evidence === 'text' ? 12 : 4}
                  value={text}
                  on={setText}
                  max={8000}
                  required={k.evidence === 'text'}
                />
                {k.evidence !== 'text' && (
                  <Check label="I made this, or may share everything in it" value={mine} on={setMine} />
                )}
                <Button
                  type="submit"
                  kind="main"
                  busy={hand.isPending}
                  disabled={k.evidence !== 'text' && (!file || !mine)}
                >
                  Hand in
                </Button>
              </Form>
            </Panel>
          )}
        </div>
      )}
    </Load>
  );
}

// ---- tutor ----
const ASK: [string, string, string][] = [
  ['question', 'Ask a question', ''],
  ['simpler', 'Explain more simply', 'Explain this lesson more simply.'],
  ['exercise', 'Set me an exercise', 'Set me one exercise for what I should practise next.'],
  ['revision', 'Revision questions', 'Write me five revision questions.'],
  ['gaps', 'Find my gaps', 'Where are my gaps, going by my results?'],
  ['plan', 'Plan my week', 'Plan my study for this week.'],
];
export function Tutor() {
  const { slug } = useParams();
  const me = useOutletContext<Me>();
  const lesson = new URLSearchParams(location.search).get('lesson') ?? '';
  const q = useGet(`/academy/tutor/${slug}`),
    c = useGet(`/academy/courses/${slug}`),
    a = useGet('/academy');
  const r = useRefresh();
  const [mode, setMode] = useState('question'),
    [text, set] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const ask = useAction(() => post('/academy/tutor', { slug, lesson, mode, question: text }), {
    then: async () => {
      set('');
      await r(`/academy/tutor/${slug}`);
      end.current?.scrollIntoView({ block: 'end' });
    },
  });
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-3">
        <Link className="link" to={`/app/academy/c/${slug}`}>
          {c.data?.title ?? 'Course'}
        </Link>
      </p>
      <Head
        title="AI study tutor"
        intro="Answers from this course’s checked lessons and shows which ones. It cannot hear your music, and it can be wrong."
        help="ai-tutor"
      />
      <Load q={q}>
        {(l) => (
          <div className="space-y-8">
            {l.map((t: any) => (
              <article key={t.id}>
                <p className="mb-3 font-semibold">{t.question}</p>
                <Panel>
                  {!t.grounded && (
                    <p className="mb-3 font-semibold text-bad">
                      This answer does not point to a lesson. Check it before you rely on it.
                    </p>
                  )}
                  <Markdown text={t.text} />
                  {t.lessons.length > 0 && (
                    <div className="mt-5 border-t border-line pt-4">
                      <h3 className="mb-1.5">From these lessons</h3>
                      <ol className="list-decimal pl-5">
                        {t.lessons.map((x: any) => (
                          <li key={x.id}>
                            <Link className="link" to={`/app/academy/c/${slug}/l/${x.id}`}>
                              {x.title}
                            </Link>
                          </li>
                        ))}
                      </ol>
                      <details className="mt-3">
                        <summary className="text-dim">Their sources</summary>
                        <div className="mt-2">
                          <Sources l={t.sources} />
                        </div>
                      </details>
                    </div>
                  )}
                </Panel>
              </article>
            ))}
          </div>
        )}
      </Load>
      <div ref={end} className="mt-8">
        {a.data?.tutor === false ? (
          <Empty title="The tutor is not set up yet">
            Lessons, practice, quizzes and instructor feedback all work without it.
          </Empty>
        ) : !me.settings.consent.ai ? (
          <Empty
            title="AI features are off"
            action={
              <Link className="btn btn-main" to="/app/settings">
                Open Settings
              </Link>
            }
          >
            When on, your question, this course and your results in it go to our AI provider to answer you.
          </Empty>
        ) : (
          <Form on={() => ask.mutate()}>
            <Tabs
              label="What do you need?"
              value={mode}
              on={(m) => {
                setMode(m);
                set(ASK.find((x) => x[0] === m)![2]);
              }}
              items={ASK.map((x) => [x[0], x[1]] as const)}
            />
            <Text label="Your question" rows={3} value={text} on={set} required max={1500} />
            <Button type="submit" kind="main" busy={ask.isPending}>
              {ask.isPending ? 'Thinking' : 'Ask'}
            </Button>
          </Form>
        )}
      </div>
    </div>
  );
}

// ---- my learning ----
export function MyLearning() {
  const q = useGet('/academy', { refetchInterval: LIVE }),
    m = useGet('/academy/mentoring');
  const r = useRefresh();
  const [topic, setTopic] = useState(''),
    [times, setTimes] = useState(''),
    [code, setCode] = useState('');
  const ask = useAction(() => post('/academy/mentoring', { topic, times }), {
    done: 'Asked. A mentor will reply with a time.',
    then: () => (setTopic(''), setTimes(''), r('/academy/mentoring')),
  });
  const join = useAction(() => post('/academy/cohorts/join', { code }), {
    done: (x: any) => `You joined ${x.name}.`,
    then: () => setCode(''),
  });
  return (
    <>
      <Head
        title="My learning"
        intro="Saved to your account, so it is the same on every device."
        help="academy-students"
      />
      <Load q={q}>
        {(d) => {
          const week = new Date(Date.now() - 7 * 864e5).toISOString();
          const mins =
            d.practice.filter((p: any) => p.at > week).reduce((n: number, p: any) => n + p.minutes, 0) +
            Math.round(d.sessions.filter((s: any) => s.at > week).reduce((n: number, s: any) => n + s.seconds, 0) / 60);
          const title = (s: string) => d.courses.find((c: any) => c.slug === s)?.title ?? words(s);
          return (
            <div className="space-y-10">
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                <Stat n={d.stage} label="stage" />
                <Stat
                  n={`${mins}${d.learner.weeklyMinutes ? ` of ${d.learner.weeklyMinutes}` : ''}`}
                  label="minutes this week"
                />
                <Stat n={d.enrolments.reduce((n: number, e: any) => n + passed(e), 0)} label="checkpoints passed" />
                <Stat n={d.enrolments.filter((e: any) => e.completedAt).length} label="courses finished" />
              </div>
              <section>
                <h2 className="mb-3">Courses</h2>
                {d.enrolments.length ? (
                  <ul className="border-b border-line">
                    {d.enrolments.map((e: any) => (
                      <li key={e.slug} className="border-t border-line">
                        <Link
                          to={`/app/academy/c/${e.slug}`}
                          className="grid items-center gap-x-8 gap-y-2 py-4 sm:grid-cols-[1fr_16rem]"
                        >
                          <span className="font-semibold">{title(e.slug)}</span>
                          <Progress
                            done={passed(e)}
                            of={d.courses.find((c: any) => c.slug === e.slug)?.checkpoints ?? 0}
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-dim">
                    You have not joined a course.{' '}
                    <Link className="link" to="/app/academy">
                      See the courses
                    </Link>
                  </p>
                )}
              </section>
              <section>
                <h2 className="mb-3">Work you handed in</h2>
                {d.submissions.length ? (
                  <ul className="border-b border-line">
                    {d.submissions.map((s: any) => (
                      <li key={s.id} className="border-t border-line">
                        <Link
                          className="flex flex-wrap justify-between gap-3 py-3"
                          to={`/app/academy/c/${s.slug}/k/${s.checkpoint}`}
                        >
                          <span>
                            {s.title}
                            <span className="block text-dim">
                              Attempt {s.n}, {fmtDate(s.at)}
                            </span>
                          </span>
                          <Status v={SUB[s.status]!} good={s.status === 'passed'} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-dim">Nothing yet.</p>
                )}
              </section>
              <section>
                <h2 className="mb-3">Certificates</h2>
                {d.certificates.length ? (
                  <ul className="border-b border-line">
                    {d.certificates.map((c: any) => (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3"
                      >
                        <span>
                          <span className="font-semibold">{c.subject}</span>
                          <span className="block text-dim">
                            {
                              {
                                waiting: 'Being checked by a person',
                                refused: 'Not issued. See your notifications',
                                revoked: 'Revoked',
                                issued: `Issued ${c.issuedAt && fmtDate(c.issuedAt)}`,
                              }[c.status as string]
                            }
                          </span>
                        </span>
                        {c.status === 'issued' && (
                          <Link className="btn btn-side" to={`/verify/certificate/${c.code}`}>
                            Open
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-dim">Finish a course, then ask for its certificate. A person approves each one.</p>
                )}
              </section>
              <div className="grid gap-10 md:grid-cols-2">
                <section>
                  <h2 className="mb-3">Studio sessions</h2>
                  {d.sessions.length ? (
                    <ul className="border-b border-line">
                      {d.sessions.slice(0, 10).map((s: any) => (
                        <li key={s.id} className="flex justify-between gap-3 border-t border-line py-3">
                          <span>
                            {fmtTime(s.at)}
                            <span className="block text-dim">
                              {time(s.seconds)}
                              {s.challenge && `, ${words(s.challenge)} ${s.challengePassed ? 'done' : 'not yet'}`}
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums">
                            {s.score === null ? 'Not scored' : s.score}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-dim">
                      End a session in the{' '}
                      <Link className="link" to="/app/dj">
                        DJ Studio
                      </Link>{' '}
                      to see it here.
                    </p>
                  )}
                </section>
                <section>
                  <h2 className="mb-3">Practice log</h2>
                  {d.practice.length ? (
                    <ul className="border-b border-line">
                      {d.practice.slice(0, 10).map((p: any) => (
                        <li key={p.id} className="border-t border-line py-3">
                          {p.note}
                          <span className="block text-dim">
                            {p.minutes} minutes, {title(p.slug)}, {fmtDate(p.at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-dim">Save practice at the end of any lesson.</p>
                  )}
                </section>
              </div>
              <Panel title="Mentoring">
                <Load q={m}>
                  {(l) => {
                    const mine = l.filter((x: any) => x.mine);
                    return (
                      mine.length > 0 && (
                        <ul className="mb-6 border-b border-line">
                          {mine.map((x: any) => (
                            <li key={x.id} className="border-t border-line py-3">
                              <span className="flex justify-between gap-4">
                                <span>{x.topic}</span>
                                <span className="font-semibold">
                                  {
                                    { asked: 'Asked', booked: 'Booked', done: 'Done', declined: 'Declined' }[
                                      x.status as string
                                    ]
                                  }
                                </span>
                              </span>
                              {x.when && (
                                <span className="block text-dim">
                                  {fmtTime(x.when)}
                                  {x.mentor && ` with ${x.mentor.displayName}`}
                                </span>
                              )}
                              {x.link && x.status === 'booked' && (
                                <a className="link" href={x.link} target="_blank" rel="noopener noreferrer">
                                  Join the call
                                </a>
                              )}
                              {x.notes && <p className="mt-2 whitespace-pre-line">{x.notes}</p>}
                            </li>
                          ))}
                        </ul>
                      )
                    );
                  }}
                </Load>
                <Form on={() => ask.mutate()}>
                  <Text label="What do you want help with?" value={topic} on={setTopic} required max={500} rows={2} />
                  <Text
                    label="Times that suit you"
                    value={times}
                    on={setTimes}
                    required
                    max={300}
                    help="Include your time zone."
                  />
                  <Button type="submit" busy={ask.isPending}>
                    Ask for a session
                  </Button>
                </Form>
              </Panel>
              <Panel title="Join a class">
                <Form on={() => join.mutate()}>
                  <Text
                    label="Class code"
                    value={code}
                    on={setCode}
                    required
                    max={6}
                    help="Your instructor gives you this. They will see your progress in that course."
                  />
                  <Button type="submit" busy={join.isPending}>
                    Join
                  </Button>
                </Form>
              </Panel>
            </div>
          );
        }}
      </Load>
    </>
  );
}

// ---- artist development ----
const SEE = [
  ['private', 'Only me'],
  ['connections', 'My connections'],
  ['public', 'Anyone who can see my profile'],
] as const;
export function ArtistDevelopment() {
  const q = useGet('/academy'),
    p = useGet('/academy/portfolio');
  const r = useRefresh();
  const [add, setAdd] = useState(false);
  const act = useAction(
    (x: [string, string | null]) =>
      x[1] ? patch(`/academy/portfolio/${x[0]}`, { visibility: x[1] }) : del(`/academy/portfolio/${x[0]}`),
    { done: 'Saved.', then: () => r('/academy/portfolio') },
  );
  return (
    <>
      <Head
        title="Artist development"
        intro="Where you are, where you want to be, and the work that shows it. Private unless you choose otherwise."
        help="artist-development"
      />
      <Load q={q}>
        {(d) => (
          <div className="space-y-10">
            <section>
              <h2 className="mb-4">Your stage</h2>
              <ol className="grid gap-x-3 gap-y-4 sm:grid-cols-6">
                {STAGES.map((s, i) => {
                  const on = i <= STAGES.indexOf(d.stage);
                  return (
                    <li key={s} aria-current={s === d.stage ? 'step' : undefined}>
                      <span className={`mb-2 block h-1.5 rounded-full ${on ? 'bg-blue' : 'bg-raise'}`} />
                      <span className={s === d.stage ? 'font-semibold' : 'text-dim'}>{s}</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-4 text-dim">
                This follows from checkpoints and courses you passed here. It is not a professional qualification.
              </p>
            </section>
            <Ready d={d} items={p.data ?? []} />
            <section>
              <div className="mb-3 flex items-baseline justify-between gap-4">
                <h2>Portfolio</h2>
                <Button onClick={() => setAdd(true)}>Add work</Button>
              </div>
              <Load q={p}>
                {(l) =>
                  l.length ? (
                    <ul className="border-b border-line">
                      {l.map((x: any) => (
                        <li key={x.id} className="grid gap-4 border-t border-line py-4 sm:grid-cols-[1fr_15rem]">
                          <div>
                            <span className="font-semibold">{x.title}</span>
                            <span className="block text-dim">{x.about || words(x.kind)}</span>
                            {x.link && (
                              <a className="link" href={x.link} target="_blank" rel="noopener noreferrer">
                                Open the link
                              </a>
                            )}
                            {x.fileId && (
                              <div className="mt-2">
                                <Play id={x.fileId} />
                              </div>
                            )}
                          </div>
                          <div>
                            <Select
                              label="Who sees it"
                              value={x.visibility}
                              on={(v) => act.mutate([x.id, v])}
                              options={SEE}
                            />
                            <Button kind="bad" className="mt-2" onClick={() => act.mutate([x.id, null])}>
                              Remove
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-dim">Add a mix, a song, a performance or work you handed in.</p>
                  )
                }
              </Load>
            </section>
            <Plans start={d.learner} />
            {add && <AddWork subs={d.submissions} close={() => (setAdd(false), void r('/academy/portfolio'))} />}
          </div>
        )}
      </Load>
    </>
  );
}
/** Plain yes or no facts, each tied to something on record. No score, and no promise of a career. */
function Ready({ d, items }: { d: any; items: any[] }) {
  const done = (p: Pathway) =>
    d.enrolments.some((e: any) => e.completedAt && d.courses.find((c: any) => c.slug === e.slug)?.pathway === p);
  const l: [string, boolean, string][] = [
    ['You have written down a goal', d.learner.goals.length > 0, 'Add one below.'],
    [
      'You practised in the last 7 days',
      [...d.practice, ...d.sessions].some((x: any) => Date.now() - Date.parse(x.at) < 7 * 864e5),
      'Save practice from a lesson or end a studio session.',
    ],
    [
      'An instructor passed a piece of your work',
      d.submissions.some((s: any) => s.status === 'passed'),
      'Hand in a practical checkpoint.',
    ],
    ['You have three pieces in your portfolio', items.length >= 3, `${items.length} so far.`],
    ['You finished a music business course', done('business'), 'It covers rights, splits and releases.'],
    ['You have a release plan', d.learner.releasePlan.length > 40, 'Write it below.'],
  ];
  return (
    <section>
      <h2 className="mb-3">Ready to release?</h2>
      <ul className="border-b border-line">
        {l.map(([t, ok, next]) => (
          <li key={t} className="flex flex-wrap justify-between gap-x-5 border-t border-line py-3">
            <span>{t}</span>
            <span className={ok ? 'font-semibold text-good' : 'text-dim'}>{ok ? 'Yes' : next}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
function Plans({ start }: { start: any }) {
  const [v, set] = useState(start);
  const r = useRefresh();
  const a = useAction(() => put('/academy/me', v), { done: 'Saved.', then: () => r('/academy') });
  return (
    <Panel title="Goals and plans">
      <Form on={() => a.mutate()}>
        <TagInput
          label="Goals"
          help="Press Enter after each one."
          value={v.goals}
          on={(goals) => set({ ...v, goals })}
          max={10}
        />
        <Field label="Minutes you want to practise each week">
          {(id) => (
            <input
              id={id}
              className="field !w-40"
              type="number"
              min={0}
              max={6000}
              value={v.weeklyMinutes}
              onChange={(e) => set({ ...v, weeklyMinutes: Number(e.target.value) })}
            />
          )}
        </Field>
        <Chips
          label="Styles you work in"
          options={GENRES}
          value={v.interests}
          on={(interests) => set({ ...v, interests })}
          max={12}
        />
        <fieldset>
          <legend className="mb-2 font-semibold">How sure do you feel today?</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {PATHWAY_IDS.map((p) => (
              <Select
                key={p}
                label={PATHWAYS[p].label}
                value={String(v.selfRating[p] ?? '')}
                on={(x) => {
                  const { [p]: _, ...rest } = v.selfRating;
                  set({ ...v, selfRating: x ? { ...rest, [p]: Number(x) } : rest });
                }}
                options={[
                  ['', 'Not rated'],
                  ['1', 'New to me'],
                  ['2', 'I know a little'],
                  ['3', 'I can do the basics'],
                  ['4', 'I am comfortable'],
                  ['5', 'I could teach it'],
                ]}
              />
            ))}
          </div>
        </fieldset>
        <Text
          label="Release plan"
          rows={6}
          value={v.releasePlan}
          on={(releasePlan) => set({ ...v, releasePlan })}
          max={4000}
          help="What, when, who is involved, agreed splits, and how people will hear it."
        />
        <Select
          label="Who sees my pathways and certificates"
          value={v.visibility}
          on={(visibility) => set({ ...v, visibility })}
          options={SEE}
        />
        <Button type="submit" kind="main" busy={a.isPending}>
          Save
        </Button>
      </Form>
    </Panel>
  );
}
function AddWork({ subs, close }: { subs: any[]; close: () => void }) {
  const [v, set] = useState({ title: '', kind: 'mix', about: '', link: '', submissionId: '', visibility: 'private' });
  const a = useAction(() => post('/academy/portfolio', { ...v, submissionId: v.submissionId || null }), {
    done: 'Added.',
    then: close,
  });
  const f = (k: keyof typeof v) => ({ value: v[k], on: (x: string) => set({ ...v, [k]: x }) });
  return (
    <Modal title="Add work" close={close}>
      <Form on={() => a.mutate()}>
        <Text label="Title" required max={120} {...f('title')} />
        <Select
          label="Kind"
          options={['mix', 'track', 'song', 'performance', 'project', 'other'].map((k) => [k, words(k)] as const)}
          {...f('kind')}
        />
        <Text label="About" rows={3} max={1000} {...f('about')} />
        <Text label="Link" type="url" help="Starts with https://" {...f('link')} />
        <Select
          label="Or work you handed in"
          options={[['', 'None'], ...subs.map((s) => [s.id, `${s.title}, attempt ${s.n}`] as const)]}
          {...f('submissionId')}
        />
        <Select label="Who sees it" options={SEE} {...f('visibility')} />
        <div className="flex justify-end gap-3">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" kind="main" busy={a.isPending}>
            Add
          </Button>
        </div>
      </Form>
    </Modal>
  );
}

// ---- sounds ----
type Item = {
  id: string;
  title: string;
  kind: string;
  genre: string;
  level: string;
  bpm: number | null;
  camelot: string;
  about: string;
  licence: string;
  licenceUrl?: string;
  credit: string;
  download: boolean;
  open: boolean;
  access: string;
  pack?: string;
  fileId?: string;
  make?: () => Promise<Blob>;
};
const PARTS = { full: undefined, drums: ['drums'], bass: ['bass'], chords: ['chords'] } as const;
/** Music this app writes itself. It is made on the device when asked for, so there is nothing to store or license from others. */
const OWN: Item[] = PRACTICE_TRACKS.flatMap((t) => {
  const base = {
    genre: t.genre,
    level: 'beginner',
    bpm: t.bpm,
    camelot: camelot(t.key),
    licence: 'Original work by Same Set. Use it freely, including in music you release.',
    credit: 'Same Set',
    download: true,
    open: true,
    access: 'free',
  };
  const audio = (o: object) => async () =>
    new Blob([wav(await renderPractice(t.id, 44100, o), 44100)], { type: 'audio/wav' });
  return [
    {
      ...base,
      id: `own:${t.id}:full`,
      title: t.title,
      kind: 'track',
      about: 'A full practice track with intro, break and outro.',
      make: audio({}),
    },
    ...(['drums', 'bass', 'chords'] as const).map((p) => ({
      ...base,
      id: `own:${t.id}:${p}`,
      title: `${t.title}, ${p}`,
      kind: 'stem',
      about: 'One part on its own, full length.',
      make: audio({ parts: [...PARTS[p]] }),
    })),
    {
      ...base,
      id: `own:${t.id}:loop`,
      title: `${t.title}, 4-bar drum loop`,
      kind: 'loop',
      about: 'Loops cleanly at the stated tempo.',
      make: audio({ parts: ['drums'], bars: 4, from: 16 }),
    },
    {
      ...base,
      id: `own:${t.id}:midi`,
      title: `${t.title}, chords`,
      kind: 'midi',
      about: 'A MIDI file to open in your music program.',
      make: async () => new Blob([chordMidi(t)], { type: 'audio/midi' }),
    },
  ];
});
export function Sounds() {
  const q = useGet('/sounds');
  const [v, set] = useState({
    text: '',
    kind: 'all',
    genre: 'all',
    level: 'all',
    key: '',
    min: '',
    max: '',
    saved: false,
  });
  const r = useRefresh();
  const keep = useAction((ids: string[]) => put('/sounds/saved', { ids }), { then: () => r('/sounds') });
  return (
    <>
      <Head
        title="Sound library"
        intro="Original, licensed or public domain. Each sound says what you may do with it. There is no commercial music here."
        help="sound-library"
      />
      <Load q={q}>
        {(d) => {
          const all: Item[] = [...OWN, ...d.sounds];
          const saved = new Set<string>(d.saved);
          const l = all.filter(
            (s) =>
              (v.kind === 'all' || s.kind === v.kind) &&
              (v.genre === 'all' || s.genre === v.genre) &&
              (v.level === 'all' || s.level === v.level) &&
              (!v.key || s.camelot === v.key.toUpperCase()) &&
              (!v.min || (s.bpm ?? 0) >= Number(v.min)) &&
              (!v.max || (!!s.bpm && s.bpm <= Number(v.max))) &&
              (!v.saved || saved.has(s.id)) &&
              `${s.title} ${s.about} ${s.genre}`.toLowerCase().includes(v.text.toLowerCase()),
          );
          const f = (k: 'kind' | 'genre' | 'level' | 'text' | 'key') => ({
            value: v[k],
            on: (x: string) => set({ ...v, [k]: x }),
          });
          return (
            <>
              <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Text label="Search" {...f('text')} />
                <Select
                  label="Kind"
                  options={[['all', 'All kinds'], ...SOUND_KINDS.map((k) => [k, words(k)] as const)]}
                  {...f('kind')}
                />
                <Select
                  label="Genre"
                  options={[
                    ['all', 'All genres'],
                    ...[...new Set(all.map((s) => s.genre).filter(Boolean))].sort().map((g) => [g, g] as const),
                  ]}
                  {...f('genre')}
                />
                <Select
                  label="Level"
                  options={[['all', 'All levels'], ...(Object.entries(LEVEL) as [string, string][])]}
                  {...f('level')}
                />
                <Text label="Key" placeholder="8A" max={3} {...f('key')} />
                {(['min', 'max'] as const).map((k) => (
                  <Field key={k} label={k === 'min' ? 'BPM from' : 'BPM to'}>
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        className="field"
                        value={v[k]}
                        onChange={(e) => set({ ...v, [k]: e.target.value })}
                      />
                    )}
                  </Field>
                ))}
                <div className="self-end pb-2">
                  <Check label="Only saved" value={v.saved} on={(saved) => set({ ...v, saved })} />
                </div>
              </div>
              <p role="status" className="mb-2 text-dim">
                {l.length} {l.length === 1 ? 'sound' : 'sounds'}
              </p>
              <ul className="border-b border-line">
                {l.map((s) => (
                  <Sound
                    key={s.id}
                    s={s}
                    saved={saved.has(s.id)}
                    keep={() =>
                      keep.mutate(saved.has(s.id) ? d.saved.filter((x: string) => x !== s.id) : [...d.saved, s.id])
                    }
                  />
                ))}
              </ul>
            </>
          );
        }}
      </Load>
    </>
  );
}
function Sound({ s, saved, keep }: { s: Item; saved: boolean; keep: () => void }) {
  const [u, set] = useState('');
  useEffect(() => () => URL.revokeObjectURL(u), [u]);
  const get = (k = false) => (s.make ? s.make() : fileBlob(s.fileId!, k));
  const play = useAction(async () => set(URL.createObjectURL(await get())));
  const down = useAction(async () => {
    const b = await get(true);
    save(
      b,
      `${s.title.replace(/[^\w ]/g, '')}.${{ 'audio/wav': 'wav', 'audio/midi': 'mid', 'audio/mpeg': 'mp3', 'audio/flac': 'flac', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }[b.type] ?? 'bin'}`,
    );
  });
  return (
    <li className="border-t border-line py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <span className="font-semibold">{s.title}</span>
          <span className="block text-dim">
            {[words(s.kind), s.genre, s.bpm && `${s.bpm} BPM`, s.camelot].filter(Boolean).join(', ')}
          </span>
        </div>
        {s.open ? (
          <div className="flex flex-wrap gap-2">
            {s.kind !== 'midi' && s.kind !== 'project' && !u && (
              <Button busy={play.isPending} onClick={() => play.mutate()} aria-label={`Play ${s.title}`}>
                Play
              </Button>
            )}
            {s.download && (
              <Button busy={down.isPending} onClick={() => down.mutate()} aria-label={`Download ${s.title}`}>
                Download
              </Button>
            )}
            <Button aria-pressed={saved} aria-label={`${saved ? 'Remove' : 'Save'} ${s.title}`} onClick={keep}>
              {saved ? 'Saved' : 'Save'}
            </Button>
          </div>
        ) : (
          <Link className="btn btn-side" to="/app/pay">
            {s.access === 'member' ? 'For members' : `In ${s.pack}`}
          </Link>
        )}
      </div>
      {u && <audio controls autoPlay src={u} className="mt-3 w-full" />}
      <details className="mt-2">
        <summary className="text-dim">About and licence</summary>
        <p className="mt-2">{s.about}</p>
        <p className="mt-1">
          {s.licence} {s.credit && `Credit: ${s.credit}.`} {!s.download && 'Use it here. It may not be downloaded.'}{' '}
          {s.licenceUrl && (
            <a className="link" href={s.licenceUrl} target="_blank" rel="noopener noreferrer">
              Full licence
            </a>
          )}
        </p>
      </details>
    </li>
  );
}

// ---- certificate, open to anyone ----
export function CertificatePage() {
  const { code } = useParams();
  const q = useGet(`/verify/certificate/${code}`);
  const row = (k: string, v: ReactNode) => (
    <div>
      <dt className="text-dim">{k}</dt>
      <dd className="font-semibold [overflow-wrap:anywhere]">{v}</dd>
    </div>
  );
  return (
    <div className="mx-auto max-w-2xl">
      <Load q={q}>
        {(c) =>
          c.result === 'unknown' ? (
            <Empty title="No certificate has this code">Check the code, or ask the person who gave it to you.</Empty>
          ) : (
            <>
              <Head
                title={
                  { valid: 'Genuine certificate', revoked: 'Certificate revoked', invalid: 'This record was changed' }[
                    c.result as string
                  ]!
                }
              />
              {c.result === 'invalid' && (
                <p className="mb-6 font-semibold text-bad">Its seal does not match. Do not rely on it.</p>
              )}
              {c.revokedAt && (
                <p className="mb-6 font-semibold text-bad">Revoked on {fmtDate(c.revokedAt)}. It no longer counts.</p>
              )}
              <Panel>
                <InPhase state={c.result === 'valid' ? 'good' : 'bad'} done={1} total={1} />
                <p className="show mt-6 text-center text-3xl">{c.learner}</p>
                <p className="mb-8 mt-2 text-center text-lg">{c.subject}</p>
                <dl className="grid gap-5 sm:grid-cols-2">
                  {row('Issued by', c.issuer)}
                  {row('Date', fmtDate(c.issuedAt))}
                  {row('Code', c.code)}
                  {row('Based on', c.basis.join('. '))}
                </dl>
                <p className="mt-6 border-t border-line pt-5 text-dim">{NOT_ACCREDITED}</p>
                <details className="mt-3">
                  <summary className="text-dim">Seal</summary>
                  <code className="mt-2 block break-all text-sm">{c.hash}</code>
                </details>
              </Panel>
              <div className="no-print mt-6 text-center">
                <Button onClick={() => print()}>Print or save as PDF</Button>
              </div>
            </>
          )
        }
      </Load>
    </div>
  );
}
