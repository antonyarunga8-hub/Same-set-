import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router';
import { CALCS, courseSchema, COURSE_LEVELS, PATHWAY_IDS, PATHWAYS, SOUND_KINDS, type Course } from '@same-set/core';
import { fmtDate, fmtTime, patch, post, put, uploadFile, useGet, useRefresh, words, type Me } from '../lib';
import {
  Button,
  Check,
  Empty,
  Field,
  Form,
  Head,
  Load,
  Markdown,
  Modal,
  Panel,
  Reason,
  Select,
  Stat,
  Status,
  Text,
  useAction,
} from '../ui';
import { Measured, Play } from './academy';

export function Teaching() {
  const q = useGet('/staff/academy/queue'),
    co = useGet('/staff/academy/cohorts'),
    m = useGet('/academy/mentoring'),
    c = useGet('/academy');
  const r = useRefresh();
  const [name, setName] = useState(''),
    [slug, setSlug] = useState(''),
    [edit, setEdit] = useState<any>(null);
  const make = useAction(() => post('/staff/academy/cohorts', { name, slug: slug || c.data.courses[0]?.slug }), {
    done: 'Class made. Give learners its code.',
    then: () => (setName(''), r('/staff/academy/cohorts')),
  });
  return (
    <>
      <Head title="Teaching" intro="Work waiting for review, your classes and mentoring." help="academy-instructors" />
      <div className="space-y-10">
        <section>
          <h2 className="mb-3">Waiting for review</h2>
          <Load q={q}>
            {(l) =>
              l.length ? (
                <ul className="border-b border-line">
                  {l.map((s: any) => (
                    <li key={s.id} className="border-t border-line">
                      <Link
                        to={`/admin/academy/review/${s.id}`}
                        className="flex flex-wrap justify-between gap-3 py-3.5"
                      >
                        <span>
                          <span className="font-semibold">{s.title}</span>
                          <span className="block text-dim">
                            {s.learner.displayName}, attempt {s.n}
                          </span>
                        </span>
                        <span className="text-dim">{fmtTime(s.at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">Nothing is waiting.</p>
              )
            }
          </Load>
        </section>
        <section>
          <h2 className="mb-3">Classes</h2>
          <Load q={co}>
            {(l) =>
              l.length ? (
                <div className="space-y-5">
                  {l.map((h: any) => (
                    <Panel key={h.id} title={h.name} action={<code className="text-lg">{h.code}</code>}>
                      <p className="mb-3 text-dim">{words(h.slug)}</p>
                      {h.members.length ? (
                        <div className="overflow-x-auto">
                          <table className="data w-full">
                            <thead>
                              <tr>
                                {['Learner', 'Lessons practised', 'Checkpoints passed', 'Finished'].map((x) => (
                                  <th key={x}>{x}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {h.members.map((x: any) => (
                                <tr key={x.person.uid}>
                                  <td>{x.person.displayName}</td>
                                  <td className="tabular-nums">{x.enrolled ? x.practised : 'Not joined'}</td>
                                  <td className="tabular-nums">{x.passed}</td>
                                  <td>{x.completedAt ? fmtDate(x.completedAt) : 'No'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p>Nobody has used the code yet.</p>
                      )}
                    </Panel>
                  ))}
                </div>
              ) : (
                <p className="text-dim">No classes yet.</p>
              )
            }
          </Load>
          {c.data?.courses.length > 0 && (
            <Panel title="New class" className="mt-5">
              <Form on={() => make.mutate()}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Text label="Name" value={name} on={setName} required max={80} />
                  <Select
                    label="Course"
                    value={slug || c.data.courses[0].slug}
                    on={setSlug}
                    options={c.data.courses.map((x: any) => [x.slug, x.title])}
                  />
                </div>
                <Button type="submit" busy={make.isPending}>
                  Make class
                </Button>
              </Form>
            </Panel>
          )}
        </section>
        <section>
          <h2 className="mb-3">Mentoring</h2>
          <Load q={m}>
            {(l) =>
              l.length ? (
                <ul className="border-b border-line">
                  {l.map((x: any) => (
                    <li
                      key={x.id}
                      className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-3.5"
                    >
                      <span className="min-w-0 flex-1 basis-64">
                        <span className="font-semibold">{x.learner.displayName}</span>: {x.topic}
                        <span className="block text-dim">{x.when ? fmtTime(x.when) : x.times}</span>
                      </span>
                      <Status v={words(x.status)} good={x.status === 'done'} />
                      {!x.mine && ['asked', 'booked'].includes(x.status) && (
                        <Button onClick={() => setEdit(x)}>{x.status === 'asked' ? 'Answer' : 'Add notes'}</Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">No requests.</p>
              )
            }
          </Load>
        </section>
      </div>
      {edit && <Mentor x={edit} close={() => (setEdit(null), void r('/academy/mentoring'))} />}
    </>
  );
}
function Mentor({ x, close }: { x: any; close: () => void }) {
  const [when, setWhen] = useState(''),
    [link, setLink] = useState(x.link),
    [notes, setNotes] = useState(x.notes);
  const a = useAction(
    (status: string) =>
      patch(`/academy/mentoring/${x.id}`, { status, link, notes, when: when ? new Date(when).toISOString() : x.when }),
    { done: 'Saved. The learner was told.', then: close },
  );
  return (
    <Modal title={x.learner.displayName} close={close}>
      <p>{x.topic}</p>
      <p className="mb-5 mt-1 text-dim">{x.times}</p>
      <Form on={() => a.mutate(x.status === 'asked' ? 'booked' : 'done')}>
        {x.status === 'asked' ? (
          <>
            <Field label="Time">
              {(id) => (
                <input
                  id={id}
                  className="field"
                  type="datetime-local"
                  required
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
              )}
            </Field>
            <Text label="Call link" type="url" value={link} on={setLink} help="Starts with https://" />
          </>
        ) : (
          <Text label="Notes for the learner" rows={6} value={notes} on={setNotes} required max={4000} />
        )}
        <div className="flex justify-end gap-3">
          {x.status === 'asked' && (
            <Button kind="bad" busy={a.isPending} onClick={() => a.mutate('declined')}>
              Decline
            </Button>
          )}
          <Button type="submit" kind="main" busy={a.isPending}>
            {x.status === 'asked' ? 'Book it' : 'Finish session'}
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
export function ReviewWork() {
  const { id } = useParams();
  const q = useGet(`/staff/academy/submissions/${id}`);
  return <Load q={q}>{(s) => <ReviewForm s={s} />}</Load>;
}
function ReviewForm({ s }: { s: any }) {
  const [m, set] = useState<Record<string, { met?: boolean; note: string }>>({}),
    [summary, setSummary] = useState('');
  const go = useNavigate(),
    r = useRefresh();
  const a = useAction(
    () =>
      post(`/staff/academy/submissions/${s.id}/review`, {
        marks: s.criteria.map((c: any) => ({ id: c.id, met: !!m[c.id]?.met, note: m[c.id]?.note ?? '' })),
        summary,
      }),
    {
      done: (x: any) => (x.passed ? 'Passed. The learner was told.' : 'Sent back with feedback.'),
      then: () => (r('/staff/academy/queue'), go('/admin/academy')),
    },
  );
  const met = s.criteria.filter((c: any) => m[c.id]?.met).length;
  return (
    <div className="mx-auto max-w-3xl">
      <Head
        title={s.title}
        intro={`${s.learner.displayName}, attempt ${s.n}. Opening this was written to the audit log.`}
        help="academy-assessment"
      />
      <Panel className="mb-8">
        <p className="mb-4">{s.brief}</p>
        {s.text && <p className="mb-4 whitespace-pre-line border-t border-line pt-4">{s.text}</p>}
        <Measured m={s.measured} />
        {s.file && (
          <div className="mt-4">
            <Play id={s.file.id} kind={s.file.kind} />
          </div>
        )}
      </Panel>
      {s.status !== 'waiting' ? (
        <Empty title="This was already reviewed" />
      ) : (
        <Form on={() => a.mutate()}>
          {s.criteria.map((c: any) => (
            <fieldset key={c.id} className="panel p-5">
              <legend className="float-left mb-3 font-semibold">{c.text}</legend>
              <div className="clear-both mb-4 flex gap-6">
                {[true, false].map((v) => (
                  <label key={String(v)} className="flex min-h-11 items-center gap-2">
                    <input
                      type="radio"
                      required
                      name={c.id}
                      className="size-5 accent-[var(--blue)]"
                      checked={m[c.id]?.met === v}
                      onChange={() => set({ ...m, [c.id]: { note: m[c.id]?.note ?? '', met: v } })}
                    />
                    {v ? 'Shown' : 'Not yet'}
                  </label>
                ))}
              </div>
              <Text
                label="What in the work shows this?"
                rows={2}
                required
                max={1000}
                value={m[c.id]?.note ?? ''}
                on={(note) => set({ ...m, [c.id]: { ...m[c.id], note } })}
              />
            </fieldset>
          ))}
          <Text
            label="Summary for the learner"
            rows={4}
            required
            max={3000}
            value={summary}
            on={setSummary}
            help="What worked, and the one thing to do next."
          />
          <p className="font-semibold" role="status">
            {met} of {s.criteria.length} shown. {s.need} needed, so this{' '}
            {met >= s.need ? 'passes' : 'does not pass yet'}.
          </p>
          <Button type="submit" kind="main" busy={a.isPending}>
            Send the review
          </Button>
        </Form>
      )}
    </div>
  );
}
export function Certificates() {
  const q = useGet('/staff/academy/certificates');
  const r = useRefresh();
  const [ask, set] = useState<{ id: string; move: string; title: string } | null>(null);
  return (
    <>
      <Head
        title="Certificates"
        intro="Each one needs a person to confirm the evidence. You cannot decide on your own."
        help="academy-assessment"
      />
      <Load q={q}>
        {(l) =>
          l.length ? (
            <ul className="border-b border-line">
              {l.map((c: any) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-4">
                  <span className="min-w-0 flex-1 basis-64">
                    <span className="font-semibold">
                      {c.learner.displayName}: {c.subject}
                    </span>
                    <span className="block text-dim">{c.basis.join('. ')}</span>
                  </span>
                  <Status v={words(c.status)} good={c.status === 'issued'} bad={c.status === 'revoked'} />
                  {c.status === 'waiting' ? (
                    <>
                      <Button kind="main" onClick={() => set({ id: c.id, move: 'issue', title: 'Issue' })}>
                        Issue
                      </Button>
                      <Button onClick={() => set({ id: c.id, move: 'refuse', title: 'Refuse' })}>Refuse</Button>
                    </>
                  ) : (
                    c.status === 'issued' && (
                      <>
                        <Link className="btn btn-side" to={`/verify/certificate/${c.code}`}>
                          Open
                        </Link>
                        <Button kind="bad" onClick={() => set({ id: c.id, move: 'revoke', title: 'Revoke' })}>
                          Revoke
                        </Button>
                      </>
                    )
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No requests yet" />
          )
        }
      </Load>
      {ask && (
        <Reason
          title={`${ask.title} certificate`}
          label="What did you check?"
          action={ask.title}
          bad={ask.move !== 'issue'}
          close={() => (set(null), void r('/staff/academy/certificates'))}
          run={(note) => post(`/staff/academy/certificates/${ask.id}/${ask.move}`, { note })}
        />
      )}
    </>
  );
}
export function AcademyAnalytics() {
  const q = useGet('/staff/academy/analytics');
  return (
    <>
      <Head
        title="Academy results"
        intro="Counted from saved records. Small numbers say little."
        help="academy-instructors"
      />
      <Load q={q}>
        {(d) => (
          <>
            <div className="mb-9 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
              <Stat n={d.learners} label="learners" />
              <Stat n={d.activeThisWeek} label="active this week" />
              <Stat n={d.waiting} label="waiting for review" />
              <Stat n={d.reviewHours === null ? 'None yet' : `${d.reviewHours} h`} label="average time to review" />
              <Stat n={d.certificates} label="certificates issued" />
            </div>
            {d.courses.length ? (
              <div className="panel overflow-x-auto">
                <table className="data w-full">
                  <thead>
                    <tr>
                      {[
                        'Course',
                        'Joined',
                        'Finished',
                        'Quiz attempts',
                        'Pass first time',
                        'Pass on a retake',
                        'Missed most',
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.courses.map((c: any) => (
                      <tr key={c.slug} className="tabular-nums">
                        <td>{words(c.slug)}</td>
                        <td>{c.enrolled}</td>
                        <td>{c.completed}</td>
                        <td>{c.attempts}</td>
                        <td>{c.firstPass === null ? 'None' : `${c.firstPass}%`}</td>
                        <td>{c.retakePass === null ? 'None' : `${c.retakePass}%`}</td>
                        <td>{c.hardest.map((h: any) => `${words(h.objective)} (${h.n})`).join(', ') || 'None'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Nobody has joined a course yet" />
            )}
          </>
        )}
      </Load>
    </>
  );
}

// ---- curriculum ----
const STATE: Record<string, string> = {
  draft: 'Draft',
  under_review: 'Under review',
  verified: 'Verified',
  published: 'Published',
  needs_review: 'Needs review',
  archived: 'Archived',
};
export function Curriculum() {
  const q = useGet('/staff/academy/courses');
  const r = useRefresh();
  const a = useAction(() => post('/staff/academy/install'), {
    done: (x: any) => (x.added ? `${x.added} courses added for review.` : 'They are all here already.'),
    then: () => r('/staff/academy/courses'),
  });
  return (
    <>
      <Head
        title="Curriculum"
        intro="Nothing opens to learners until someone who did not write it has checked it against its sources."
        help="academy-instructors"
      >
        <Button busy={a.isPending} onClick={() => a.mutate()}>
          Add starter courses
        </Button>
        <Link className="btn btn-main" to="/admin/academy/courses/new">
          New course
        </Link>
      </Head>
      <Load q={q}>
        {(l) =>
          l.length ? (
            <ul className="border-b border-line">
              {l.map((c: any) => (
                <li key={c.slug} className="border-t border-line">
                  <Link
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                    to={`/admin/academy/courses/${c.slug}`}
                  >
                    <span>
                      <span className="font-semibold">{c.title}</span>
                      <span className="block text-dim">
                        {PATHWAYS[c.pathway as 'dj'].label}, {words(c.level)}, version {c.version}
                        {c.liveVersion ? `. Learners see version ${c.liveVersion}` : '. Not open yet'}
                        {c.stale > 0 && `. ${c.stale} sources to check again`}
                      </span>
                    </span>
                    <Status v={STATE[c.state]!} good={c.state === 'published'} bad={c.state === 'needs_review'} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No courses yet">Add the starter courses, or write your own.</Empty>
          )
        }
      </Load>
    </>
  );
}
const MOVES: Record<string, [string, string, string, string[]]> = {
  submit: ['Send for review', 'What changed?', 'academy.edit', ['draft', 'needs_review']],
  recheck: [
    'I checked every source today',
    'What did you check?',
    'academy.review',
    ['under_review', 'needs_review', 'draft'],
  ],
  verify: ['Mark as verified', 'How did you check the facts against the sources?', 'academy.review', ['under_review']],
  publish: ['Publish to learners', 'Why is it ready?', 'academy.review', ['verified']],
  flag: ['Needs another look', 'What may be wrong?', 'academy.review', ['verified', 'published', 'under_review']],
  archive: ['Archive', 'Why?', 'academy.review', ['draft', 'under_review', 'verified', 'published', 'needs_review']],
};
const BLANK = {
  slug: '',
  title: '',
  pathway: 'dj',
  level: 'beginner',
  order: 50,
  summary: '',
  region: '',
  prerequisites: [],
  access: 'free',
  objectives: [],
  sources: [],
  lessons: [],
  questions: [],
  checkpoints: [],
};
export function CourseEditor() {
  const { slug } = useParams();
  const fresh = slug === 'new';
  const q = useGet(fresh ? null : `/staff/academy/courses/${slug}`);
  return fresh ? (
    <Editor start={BLANK} fresh />
  ) : (
    <Load q={q}>{(c) => <Editor key={`${c.version}${c.state}${c.updatedAt}`} start={c} />}</Load>
  );
}
function Editor({ start, fresh }: { start: any; fresh?: boolean }) {
  const me = useOutletContext<Me>();
  const [c, set] = useState<any>(start),
    [move, setMove] = useState(''),
    [look, setLook] = useState<any>(null);
  const go = useNavigate(),
    r = useRefresh();
  const slug = start.slug || c.slug;
  const dirty = c !== start;
  const check = courseSchema.safeParse(c);
  const a = useAction(() => put(`/staff/academy/courses/${slug}`, check.data as Course), {
    done: 'Saved as a draft. It needs review before learners see it.',
    then: async () => {
      await r('/staff/academy/courses', `/staff/academy/courses/${slug}`);
      if (fresh) go(`/admin/academy/courses/${slug}`, { replace: true });
    },
  });
  const f = (k: string) => ({ value: c[k] ?? '', on: (v: string) => set({ ...c, [k]: v }) });
  const list = (k: string) => ({ items: c[k] as any[], on: (v: any[]) => set({ ...c, [k]: v }) });
  const objectives = c.objectives.map((o: any) => [o.id, o.text || o.id] as [string, string]);
  const can = (p: string) => (me.permissions as string[]).includes(p);
  return (
    <>
      <p className="mb-3">
        <Link className="link" to="/admin/academy/courses">
          Curriculum
        </Link>
      </p>
      <Head title={c.title || 'New course'}>
        {!fresh && (
          <Status v={STATE[start.state]!} good={start.state === 'published'} bad={start.state === 'needs_review'} />
        )}
      </Head>
      {!fresh && (
        <Panel title="Review" className="mb-8">
          {start.reviewedAt && (
            <p className="mb-3 text-dim">
              Last verified by {start.reviewedByName}, {fmtDate(start.reviewedAt)}
            </p>
          )}
          {dirty ? (
            <p>Save your changes first.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {Object.entries(MOVES)
                .filter(([, m]) => m[3].includes(start.state) && can(m[2]))
                .map(([k, m]) => (
                  <Button
                    key={k}
                    kind={k === 'archive' ? 'bad' : k === 'publish' || k === 'verify' ? 'main' : 'side'}
                    onClick={() => setMove(k)}
                  >
                    {m[0]}
                  </Button>
                ))}
            </div>
          )}
          {start.history.length > 0 && (
            <details className="mt-5">
              <summary className="text-dim">History</summary>
              <ul className="mt-2 border-b border-line">
                {start.history.map((h: any) => (
                  <li key={h.id} className="border-t border-line py-2">
                    Version {h.version} {words(h.action).toLowerCase()} by {h.by}, {fmtTime(h.at)}
                    {h.note && <span className="block text-dim">{h.note}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Panel>
      )}
      <Form on={() => a.mutate()} className="space-y-8">
        <Panel title="About the course">
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Text label="Title" required max={120} {...f('title')} />
              {fresh && (
                <Text
                  label="Address"
                  required
                  max={80}
                  help="Lowercase words joined by hyphens. It cannot change later."
                  {...f('slug')}
                />
              )}
              <Select
                label="Pathway"
                options={PATHWAY_IDS.map((p) => [p, PATHWAYS[p].label] as const)}
                {...f('pathway')}
              />
              <Select label="Level" options={COURSE_LEVELS.map((l) => [l, words(l)] as const)} {...f('level')} />
              <Select
                label="Who can take it"
                options={[
                  ['free', 'Everyone'],
                  ['member', 'Members'],
                  ['paid', 'People who buy it'],
                ]}
                {...f('access')}
              />
              <Text label="Where or what version it applies to" max={200} {...f('region')} />
              <Text
                label="Courses to finish first"
                help="Addresses, separated by commas"
                value={c.prerequisites.join(', ')}
                on={(v) => set({ ...c, prerequisites: v.split(/,\s*/).filter(Boolean) })}
              />
            </div>
            <Text label="Summary" rows={2} required max={400} {...f('summary')} />
          </div>
        </Panel>
        <Rows
          title="Objectives"
          one="objective"
          {...list('objectives')}
          blank={() => ({ id: '', text: '' })}
          name={(o) => o.text}
        >
          {(o, s) => (
            <>
              <Text label="Short ID" value={o.id} on={(id) => s({ ...o, id })} required />
              <Text label="The learner can" value={o.text} on={(text) => s({ ...o, text })} required max={240} />
            </>
          )}
        </Rows>
        <Rows
          title="Sources"
          one="source"
          {...list('sources')}
          blank={() => ({
            id: '',
            title: '',
            issuer: '',
            url: '',
            published: '',
            checkedOn: new Date().toISOString().slice(0, 10),
            applies: '',
          })}
          name={(s) => `${s.title}${start.stale?.includes(s.id) ? ' (check again)' : ''}`}
        >
          {(o, s) => (
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ['id', 'Short ID'],
                  ['title', 'Title'],
                  ['issuer', 'Author or organisation'],
                  ['url', 'Link'],
                  ['published', 'Published'],
                  ['checkedOn', 'Last checked'],
                  ['applies', 'Software version or country'],
                ] as const
              ).map(([k, l]) => (
                <Text
                  key={k}
                  label={l}
                  type={k === 'checkedOn' ? 'date' : k === 'url' ? 'url' : 'text'}
                  value={o[k]}
                  on={(v) => s({ ...o, [k]: v })}
                  required={!['published', 'applies'].includes(k)}
                />
              ))}
            </div>
          )}
        </Rows>
        <Rows
          title="Lessons"
          one="lesson"
          {...list('lessons')}
          blank={() => ({
            id: '',
            module: '',
            title: '',
            minutes: 20,
            objectives: [],
            body: '',
            practice: '',
            sources: [],
            studio: false,
          })}
          name={(l) => `${l.module}: ${l.title}`}
        >
          {(o, s) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Text label="Short ID" value={o.id} on={(id) => s({ ...o, id })} required />
                <Text label="Module" value={o.module} on={(module) => s({ ...o, module })} required />
                <Text label="Title" value={o.title} on={(title) => s({ ...o, title })} required />
                <Num label="Minutes" value={o.minutes} on={(minutes) => s({ ...o, minutes })} />
              </div>
              <Text
                label="Lesson"
                rows={14}
                value={o.body}
                on={(body) => s({ ...o, body })}
                required
                help="Markdown: ## for headings, - for lists, **bold**."
              />
              <Button onClick={() => setLook(o)}>Preview</Button>
              <Text label="Practice" rows={3} value={o.practice} on={(practice) => s({ ...o, practice })} required />
              <Ticks
                label="Objectives it teaches"
                all={objectives}
                value={o.objectives}
                on={(v) => s({ ...o, objectives: v })}
              />
              <Ticks
                label="Sources it relies on"
                all={c.sources.map((x: any) => [x.id, x.title])}
                value={o.sources}
                on={(v) => s({ ...o, sources: v })}
              />
              <Check label="Link to the DJ Studio" value={o.studio} on={(studio) => s({ ...o, studio })} />
            </>
          )}
        </Rows>
        <Rows
          title="Questions"
          one="question"
          {...list('questions')}
          blank={() => ({
            kind: 'choice',
            id: '',
            objective: '',
            level: 1,
            prompt: '',
            options: ['', '', ''],
            answer: 0,
            why: '',
          })}
          name={(x) => x.prompt ?? `${words(x.calc)}, new numbers each time`}
        >
          {(o, s) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Text label="Short ID" value={o.id} on={(id) => s({ ...o, id })} required />
                <Select
                  label="Objective"
                  value={o.objective}
                  on={(objective) => s({ ...o, objective })}
                  options={[['', 'Choose'], ...objectives]}
                />
                <Select
                  label="Kind"
                  value={o.kind}
                  on={(kind) =>
                    s({
                      id: o.id,
                      objective: o.objective,
                      level: o.level,
                      ...(kind === 'calc'
                        ? { kind, calc: CALCS[0] }
                        : { kind, prompt: '', options: ['', '', ''], answer: 0, why: '' }),
                    })
                  }
                  options={[
                    ['choice', 'Multiple choice'],
                    ['calc', 'Calculation with new numbers'],
                  ]}
                />
                <Select
                  label="Level"
                  value={String(o.level)}
                  on={(l) => s({ ...o, level: Number(l) })}
                  options={['1', '2', '3'].map((x) => [x, x] as const)}
                />
              </div>
              {o.kind === 'calc' ? (
                <Select
                  label="Calculation"
                  value={o.calc}
                  on={(calc) => s({ ...o, calc })}
                  options={CALCS.map((x) => [x, words(x)] as const)}
                />
              ) : (
                <>
                  <Text label="Question" rows={2} value={o.prompt} on={(prompt) => s({ ...o, prompt })} required />
                  {o.options.map((x: string, i: number) => (
                    <div key={i} className="flex items-end gap-3">
                      <input
                        type="radio"
                        aria-label={`Option ${i + 1} is right`}
                        className="mb-3 size-5 shrink-0 accent-[var(--blue)]"
                        checked={o.answer === i}
                        onChange={() => s({ ...o, answer: i })}
                      />
                      <div className="flex-1">
                        <Text
                          label={`Option ${i + 1}${o.answer === i ? ', the right answer' : ''}`}
                          value={x}
                          on={(v) => s({ ...o, options: o.options.map((y: string, j: number) => (j === i ? v : y)) })}
                          required
                        />
                      </div>
                    </div>
                  ))}
                  {o.options.length < 6 && (
                    <Button onClick={() => s({ ...o, options: [...o.options, ''] })}>Add option</Button>
                  )}
                  <Text label="Why it is right" rows={2} value={o.why} on={(why) => s({ ...o, why })} required />
                </>
              )}
            </>
          )}
        </Rows>
        <Rows
          title="Checkpoints"
          one="checkpoint"
          {...list('checkpoints')}
          blank={() => ({ kind: 'quiz', id: '', title: '', objectives: [], instructions: '', passPercent: 80 })}
          name={(k) => k.title}
        >
          {(o, s) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Text label="Short ID" value={o.id} on={(id) => s({ ...o, id })} required />
                <Text label="Title" value={o.title} on={(title) => s({ ...o, title })} required />
                <Select
                  label="Kind"
                  value={o.kind}
                  on={(kind) =>
                    s({
                      id: o.id,
                      title: o.title,
                      objectives: o.objectives,
                      instructions: o.instructions,
                      kind,
                      ...(kind === 'quiz'
                        ? { passPercent: 80 }
                        : { evidence: 'audio', briefs: ['', ''], criteria: [], need: 2 }),
                    })
                  }
                  options={[
                    ['quiz', 'Quiz'],
                    ['practical', 'Practical work'],
                  ]}
                />
                {o.kind === 'quiz' ? (
                  <Num label="Pass mark, %" value={o.passPercent} on={(passPercent) => s({ ...o, passPercent })} />
                ) : (
                  <>
                    <Select
                      label="What they hand in"
                      value={o.evidence}
                      on={(evidence) => s({ ...o, evidence })}
                      options={['audio', 'video', 'project', 'text'].map((x) => [x, words(x)] as const)}
                    />
                    <Num label="Criteria needed to pass" value={o.need} on={(need) => s({ ...o, need })} />
                  </>
                )}
              </div>
              <Text
                label="Instructions"
                rows={3}
                value={o.instructions}
                on={(instructions) => s({ ...o, instructions })}
                required
              />
              <Ticks
                label="Objectives it checks"
                all={objectives}
                value={o.objectives}
                on={(v) => s({ ...o, objectives: v })}
              />
              {o.kind === 'practical' && (
                <>
                  <Text
                    label="Briefs, separated by a blank line"
                    help="At least two. Each retake uses the next one."
                    rows={8}
                    value={o.briefs.join('\n\n')}
                    on={(v) => s({ ...o, briefs: v.split(/\n\n/) })}
                    required
                  />
                  <Rows
                    title="Criteria"
                    one="criterion"
                    items={o.criteria}
                    on={(criteria) => s({ ...o, criteria })}
                    blank={() => ({ id: '', objective: '', text: '' })}
                    name={(x) => x.text}
                    inner
                  >
                    {(x, z) => (
                      <>
                        <Text label="Short ID" value={x.id} on={(id) => z({ ...x, id })} required />
                        <Select
                          label="Objective"
                          value={x.objective}
                          on={(objective) => z({ ...x, objective })}
                          options={[['', 'Choose'], ...objectives]}
                        />
                        <Text
                          label="What the instructor looks for"
                          value={x.text}
                          on={(text) => z({ ...x, text })}
                          required
                        />
                      </>
                    )}
                  </Rows>
                </>
              )}
            </>
          )}
        </Rows>
        {dirty && !check.success && (
          <div role="status" className="panel p-5">
            <h3 className="mb-2">Before you can save</h3>
            <ul className="list-disc space-y-1 pl-5">
              {check.error.issues.slice(0, 8).map((i, n) => (
                <li key={n}>
                  {i.path.map((p) => (typeof p === 'number' ? p + 1 : words(String(p)))).join(', ')}
                  {i.path.length > 0 && ': '}
                  {i.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button type="submit" kind="main" disabled={!dirty || !check.success} busy={a.isPending}>
          Save draft
        </Button>
      </Form>
      {move && (
        <Reason
          title={MOVES[move]![0]}
          label={MOVES[move]![1]}
          action={MOVES[move]![0]}
          bad={move === 'archive'}
          close={() => (setMove(''), void r('/staff/academy/courses', `/staff/academy/courses/${slug}`, '/academy'))}
          run={(note) => post(`/staff/academy/courses/${slug}/${move}`, { note })}
        />
      )}
      {look && (
        <Modal title={look.title || 'Preview'} close={() => setLook(null)} wide>
          <div className="prose">
            <Markdown text={look.body} />
          </div>
        </Modal>
      )}
    </>
  );
}
function Num({ label, value, on }: { label: string; value: number; on: (v: number) => void }) {
  return (
    <Field label={label}>
      {(id) => (
        <input id={id} className="field" type="number" value={value} onChange={(e) => on(Number(e.target.value))} />
      )}
    </Field>
  );
}
function Ticks({
  label,
  all,
  value,
  on,
}: {
  label: string;
  all: [string, string][];
  value: string[];
  on: (v: string[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">{label}</legend>
      {all.length ? (
        all.map(([id, t]) => (
          <Check
            key={id}
            label={t}
            value={value.includes(id)}
            on={(x) => on(x ? [...value, id] : value.filter((y) => y !== id))}
          />
        ))
      ) : (
        <p className="text-dim">Add some above first.</p>
      )}
    </fieldset>
  );
}
function Rows({
  title,
  one,
  items,
  on,
  blank,
  name,
  children,
  inner,
}: {
  title: string;
  one: string;
  items: any[];
  on: (v: any[]) => void;
  blank: () => any;
  name: (x: any) => string;
  children: (x: any, set: (v: any) => void) => ReactNode;
  inner?: boolean;
}) {
  const [open, set] = useState(-1);
  const swap = (i: number, j: number) => {
    const l = [...items];
    [l[i], l[j]] = [l[j], l[i]];
    on(l);
    set(j);
  };
  const body = (
    <>
      <ol className={items.length ? 'border-b border-line' : ''}>
        {items.map((x, i) => (
          <li key={i} className="border-t border-line">
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-4 py-2 text-left"
              aria-expanded={open === i}
              onClick={() => set(open === i ? -1 : i)}
            >
              <span className="min-w-0 truncate">
                {i + 1}. {name(x) || `New ${one}`}
              </span>
              <span className="text-dim">{open === i ? 'Close' : 'Edit'}</span>
            </button>
            {open === i && (
              <div className="space-y-4 pb-6 pt-2">
                {children(x, (v) => on(items.map((y, j) => (j === i ? v : y))))}
                <div className="flex flex-wrap gap-3">
                  {i > 0 && <Button onClick={() => swap(i, i - 1)}>Move up</Button>}
                  {i < items.length - 1 && <Button onClick={() => swap(i, i + 1)}>Move down</Button>}
                  <Button
                    kind="bad"
                    onClick={() => {
                      on(items.filter((_, j) => j !== i));
                      set(-1);
                    }}
                  >
                    Remove {one}
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <Button
        className="mt-4"
        onClick={() => {
          on([...items, blank()]);
          set(items.length);
        }}
      >
        Add {one}
      </Button>
    </>
  );
  return inner ? (
    <div>
      <h3 className="mb-2">{title}</h3>
      {body}
    </div>
  ) : (
    <Panel title={`${title} (${items.length})`}>{body}</Panel>
  );
}
/** Adds a sound with its rights. It stays hidden until a reviewer publishes it from the sound records. */
export function AddSound() {
  const [v, set] = useState({
    title: '',
    kind: 'loop',
    genre: '',
    level: 'beginner',
    bpm: '',
    camelot: '',
    about: '',
    rights: 'own_work',
    licence: '',
    licenceUrl: '',
    credit: '',
    access: 'free',
    pack: '',
    download: true,
  });
  const [file, setFile] = useState<File | null>(null);
  const f = (k: keyof typeof v) => ({ value: v[k] as string, on: (x: string) => set({ ...v, [k]: x }) });
  const r = useRefresh(),
    go = useNavigate();
  const a = useAction(
    async () => {
      const up = await uploadFile(file!, 'sound', v.rights, file!.name);
      await post('/staff/r/sounds', { ...v, bpm: v.bpm ? Number(v.bpm) : null, status: 'under_review', fileId: up.id });
    },
    { done: 'Saved for review.', then: () => (r('/staff/r/sounds'), go('/admin/r/sounds')) },
  );
  return (
    <div className="max-w-2xl">
      <Head
        title="Add a sound"
        intro="Only music we made, licensed or that is in the public domain. Keep the proof."
        help="asset-licensing"
      />
      <Form on={() => a.mutate()}>
        <Field label="File" help="WAV, MP3, FLAC, OGG, M4A or MIDI, up to 25 MB">
          {(id) => (
            <input
              id={id}
              type="file"
              required
              className="field"
              accept="audio/*,.mid,.midi"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          )}
        </Field>
        <Text label="Title" required max={120} {...f('title')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Kind" options={SOUND_KINDS.map((k) => [k, words(k)] as const)} {...f('kind')} />
          <Text label="Genre" max={40} {...f('genre')} />
          <Select label="Level" options={COURSE_LEVELS.map((k) => [k, words(k)] as const)} {...f('level')} />
          <Text label="BPM" type="number" {...f('bpm')} />
          <Text label="Key" placeholder="8A" max={3} {...f('camelot')} />
          <Select
            label="Rights"
            options={[
              ['own_work', 'We made it'],
              ['licensed', 'Licensed to us'],
              ['public_domain', 'Public domain'],
            ]}
            {...f('rights')}
          />
        </div>
        <Text label="About" rows={2} max={1000} {...f('about')} />
        <Text
          label="Licence and proof"
          rows={3}
          required
          max={1000}
          help="Who owns it, and what members may do with it."
          {...f('licence')}
        />
        <Text label="Licence link" type="url" {...f('licenceUrl')} />
        <Text label="Credit line" {...f('credit')} />
        <Select
          label="Who can use it"
          options={[
            ['free', 'Everyone'],
            ['member', 'Members'],
            ['pack', 'People who buy its pack'],
          ]}
          {...f('access')}
        />
        {v.access === 'pack' && <Text label="Pack name" required {...f('pack')} />}
        <Check label="Members may download it" value={v.download} on={(download) => set({ ...v, download })} />
        <Button type="submit" kind="main" busy={a.isPending} disabled={!file}>
          Save for review
        </Button>
      </Form>
    </div>
  );
}
