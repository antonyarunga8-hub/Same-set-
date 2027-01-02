import { useMutation } from '@tanstack/react-query';
import { CircleHelp, X } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Symbol } from './brand';
import { ApiError, media } from './lib';

// ---- toasts ----
const Toast = createContext<(m: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Toast);
export function Toasts({ children }: { children: ReactNode }) {
  const [t, set] = useState<{ m: string; bad: boolean; k: number } | null>(null);
  useEffect(() => {
    if (t) {
      const i = setTimeout(() => set(null), t.bad ? 8000 : 4000);
      return () => clearTimeout(i);
    }
  }, [t]);
  return (
    <Toast.Provider value={(m, bad = false) => set({ m, bad, k: Date.now() })}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8 pointer-events-none"
      >
        {t && (
          <div
            key={t.k}
            className={`panel pointer-events-auto flex max-w-md items-center gap-3 py-2 pl-5 pr-2 shadow-xl ${t.bad ? '!border-bad text-bad' : ''}`}
          >
            <span>{t.m}</span>
            <button className="grid size-10 place-items-center" aria-label="Dismiss" onClick={() => set(null)}>
              <X size={18} />
            </button>
          </div>
        )}
      </div>
    </Toast.Provider>
  );
}
/** Runs an action, shows its result, and keeps the button busy meanwhile. */
export function useAction<A = void, R = any>(
  fn: (a: A) => Promise<R>,
  o: { done?: string | ((r: R) => string | undefined); then?: (r: R) => unknown } = {},
) {
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r) => {
      await o.then?.(r);
      const m = typeof o.done === 'function' ? o.done(r) : o.done;
      if (m) toast(m);
    },
    onError: (e) => toast(e.message, true),
  });
}

// ---- controls ----
type Kind = 'main' | 'side' | 'text' | 'bad';
export function Button({
  kind = 'side',
  busy,
  className = '',
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; busy?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      disabled={p.disabled || busy}
      aria-busy={busy}
      className={`btn btn-${kind} ${className}`}
    >
      {children}
    </button>
  );
}
export function Field({
  label,
  help,
  error,
  children,
}: {
  label: string;
  help?: ReactNode;
  error?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {children(id)}
      {help && <p className="mt-1.5 text-[0.95rem] text-dim">{help}</p>}
      {error && <p className="mt-1.5 text-bad">{error}</p>}
    </div>
  );
}
type TextProps = {
  label: string;
  value: string;
  on: (v: string) => void;
  help?: ReactNode;
  type?: string;
  required?: boolean;
  max?: number;
  rows?: number;
  auto?: string;
  placeholder?: string;
  min?: string;
};
export function Text({
  label,
  value,
  on,
  help,
  type = 'text',
  required,
  max,
  rows,
  auto,
  placeholder,
  min,
}: TextProps) {
  const p = {
    value,
    required,
    maxLength: max,
    placeholder,
    autoComplete: auto,
    className: 'field',
    onChange: (e: { target: { value: string } }) => on(e.target.value),
  };
  return (
    <Field label={label} help={help}>
      {(id) => (rows ? <textarea id={id} rows={rows} {...p} /> : <input id={id} type={type} min={min} {...p} />)}
    </Field>
  );
}
export function Select({
  label,
  value,
  on,
  options,
  help,
}: {
  label: string;
  value: string;
  on: (v: string) => void;
  options: readonly (readonly [string, string])[];
  help?: ReactNode;
}) {
  return (
    <Field label={label} help={help}>
      {(id) => (
        <select id={id} className="field" value={value} onChange={(e) => on(e.target.value)}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
export function Check({
  label,
  help,
  value,
  on,
  disabled,
}: {
  label: ReactNode;
  help?: ReactNode;
  value: boolean;
  on: (v: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex gap-3">
      <input
        id={id}
        type="checkbox"
        checked={value}
        disabled={disabled}
        onChange={(e) => on(e.target.checked)}
        className="mt-1 size-5 shrink-0 accent-[var(--blue)]"
      />
      <div>
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {help && <p className="text-[0.95rem] text-dim">{help}</p>}
      </div>
    </div>
  );
}
export function Chips({
  label,
  options,
  value,
  on,
  max,
}: {
  label: string;
  options: readonly string[];
  value: string[];
  on: (v: string[]) => void;
  max?: number;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const a = value.includes(o);
          return (
            <button
              type="button"
              key={o}
              className="chip min-h-10"
              aria-pressed={a}
              disabled={!a && !!max && value.length >= max}
              onClick={() => on(a ? value.filter((x) => x !== o) : [...value, o])}
            >
              {o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
export function TagInput({
  label,
  value,
  on,
  help,
  max = 30,
}: {
  label: string;
  value: string[];
  on: (v: string[]) => void;
  help?: string;
  max?: number;
}) {
  const [t, set] = useState('');
  const add = () => {
    const n = t
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x && !value.includes(x));
    if (n.length) on([...value, ...n].slice(0, max));
    set('');
  };
  return (
    <Field label={label} help={help ?? 'Press Enter to add each one.'}>
      {(id) => (
        <div>
          {value.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {value.map((x) => (
                <span key={x} className="chip">
                  {x}
                  <button
                    type="button"
                    aria-label={`Remove ${x}`}
                    className="-mr-2 grid size-7 place-items-center"
                    onClick={() => on(value.filter((y) => y !== x))}
                  >
                    <X size={15} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            id={id}
            className="field"
            value={t}
            onChange={(e) => set(e.target.value)}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                add();
              }
            }}
          />
        </div>
      )}
    </Field>
  );
}
export function Form({
  on,
  children,
  className = 'space-y-5',
}: {
  on: () => unknown;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      className={className}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        on();
      }}
    >
      {children}
    </form>
  );
}
export function Tabs({
  value,
  on,
  items,
  label,
}: {
  value: string;
  on: (v: string) => void;
  items: readonly (readonly [string, string])[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {items.map(([v, l]) => (
        <button key={v} type="button" className="chip min-h-10" aria-pressed={v === value} onClick={() => on(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

// ---- layout ----
export function Head({
  title,
  children,
  intro,
  help,
}: {
  title: string;
  children?: ReactNode;
  intro?: ReactNode;
  help?: string;
}) {
  useEffect(() => {
    document.title = `${title} | Same Set`;
  }, [title]);
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1>{title}</h1>
        {intro && <p className="mt-3 max-w-[60ch] text-dim">{intro}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {help && (
          <Link to={`/help/${help}`} className="btn btn-text">
            <CircleHelp size={18} aria-hidden />
            How this works
          </Link>
        )}
        {children}
      </div>
    </header>
  );
}
export const Panel = ({
  title,
  children,
  action,
  className = '',
}: {
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) => (
  <section className={`panel p-5 sm:p-6 ${className}`}>
    {(title || action) && (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {title && <h2>{title}</h2>}
        {action}
      </div>
    )}
    {children}
  </section>
);
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="panel empty px-6 py-14 text-center">
    <Symbol size={46} className="mx-auto mb-5 opacity-80" />
    <h2>{title}</h2>
    {children && <div className="mx-auto mt-2 max-w-[46ch] text-dim">{children}</div>}
    {action && <div className="mt-6 flex justify-center">{action}</div>}
  </div>
);
export const Loading = ({ label = 'Loading' }: { label?: string }) => (
  <div role="status" className="grid gap-4">
    <span className="sr-only">{label}</span>
    {[70, 100, 85].map((w) => (
      <div key={w} className="h-16 animate-pulse rounded-2xl bg-raise" style={{ width: `${w}%` }} />
    ))}
  </div>
);
export function Problem({ error, retry }: { error: Error; retry?: () => void }) {
  const e = error as ApiError;
  return (
    <Empty
      title={e.status === 404 ? 'Nothing here' : e.status === 403 ? 'Not available to you' : 'That did not load'}
      action={retry && e.status !== 404 && e.status !== 403 ? <Button onClick={retry}>Try again</Button> : undefined}
    >
      {e.message}
      {e.code === 'mfa_required' && (
        <>
          {' '}
          <Link className="link" to="/app/settings">
            Open Settings
          </Link>
        </>
      )}
    </Empty>
  );
}
export function Load<T>({
  q,
  children,
}: {
  q: { data?: T; error: Error | null; isPending: boolean; refetch: () => unknown };
  children: (d: T) => ReactNode;
}) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) return <Problem error={q.error} retry={() => void q.refetch()} />;
  return <Loading />;
}
export function Modal({
  title,
  close,
  children,
  wide,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const r = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = r.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={r}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className={`panel m-auto max-h-[92dvh] w-[calc(100vw-2rem)] overflow-y-auto p-0 text-ink backdrop:bg-black/70 ${wide ? 'max-w-4xl' : 'max-w-lg'}`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-panel px-6 pb-2 pt-4">
        <h2 id={id}>{title}</h2>
        <button
          className="grid size-11 place-items-center rounded-full hover:bg-raise"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
      </div>
      <div className="px-6 pb-6 pt-2">{children}</div>
    </dialog>
  );
}
/** One dialog for every action that needs a written reason. */
export function Reason({
  title,
  label,
  action,
  bad,
  close,
  run,
}: {
  title: string;
  label: string;
  action: string;
  bad?: boolean;
  close: () => void;
  run: (note: string) => Promise<unknown>;
}) {
  const [n, set] = useState('');
  const a = useAction(() => run(n.trim()), { then: close });
  return (
    <Modal title={title} close={close}>
      <Form on={() => a.mutate()}>
        <Text label={label} rows={4} value={n} on={set} required max={500} />
        <div className="flex justify-end gap-3">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" kind={bad ? 'bad' : 'main'} busy={a.isPending}>
            {action}
          </Button>
        </div>
      </Form>
    </Modal>
  );
}

export function Photo({ id, alt, className = '' }: { id: string; alt: string; className?: string }) {
  const q = useQuery({
    queryKey: ['media', id],
    queryFn: () => media(id),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
  return q.data ? (
    <img src={q.data} alt={alt} className={className} />
  ) : (
    <div role="img" aria-label={q.error ? `${alt} (unavailable)` : alt} className={`bg-raise ${className}`} />
  );
}
export function Avatar({ p, size = 44 }: { p: { displayName: string; photoId?: string | null }; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-raise font-bold text-ink"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {p.photoId ? (
        <Photo id={p.photoId} alt="" className="size-full object-cover" />
      ) : (
        [...p.displayName][0]?.toUpperCase()
      )}
    </span>
  );
}
export const Stat = ({ n, label }: { n: ReactNode; label: string }) => (
  <div className="min-w-0">
    {/* A word or a large sum is wider than a count, so it is set smaller to stay inside its column. */}
    <div
      className={`show tabular-nums ${String(n).length > 8 ? 'text-xl leading-9 sm:text-2xl sm:leading-9' : 'text-3xl'}`}
      data-stat
    >
      {n}
    </div>
    <div className="text-dim">{label}</div>
  </div>
);
export const Status = ({ v, good, bad }: { v: string; good?: boolean; bad?: boolean }) => (
  <span className={`font-semibold ${good ? 'text-good' : bad ? 'text-bad' : ''}`}>{v}</span>
);

// ---- markdown: builds React elements, so stored text can never become HTML ----
const SAFE = /^(https:\/\/|\/(?!\/)|#|mailto:)/;
function inline(t: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`|!?\[[^\]]*\]\([^)\s]+\))/g).map((x, i) => {
    if (x.startsWith('**') && x.length > 4) return <strong key={i}>{x.slice(2, -2)}</strong>;
    if (x.startsWith('`') && x.length > 2) return <code key={i}>{x.slice(1, -1)}</code>;
    const m = /^(!?)\[([^\]]*)\]\(([^)\s]+)\)$/.exec(x);
    if (!m) return x;
    const [, img, label, href] = m as unknown as [string, string, string, string];
    if (img) {
      const id = /^media:([A-Za-z0-9]+)$/.exec(href);
      return id ? <Photo key={i} id={id[1]!} alt={label} className="rounded-2xl" /> : null;
    }
    const guide = /^(?:\.\/)?([a-z0-9-]+)\.md$/.exec(href);
    if (guide)
      return (
        <Link key={i} className="link" to={`/help/${guide[1]}`}>
          {label}
        </Link>
      );
    if (!SAFE.test(href)) return label;
    return href.startsWith('/') ? (
      <Link key={i} className="link" to={href}>
        {label}
      </Link>
    ) : (
      <a key={i} className="link" href={href} rel="noopener noreferrer">
        {label}
      </a>
    );
  });
}
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const L = text.replace(/\r/g, '').split('\n');
  let i = 0;
  const cells = (r: string) =>
    r
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
  while (i < L.length) {
    const l = L[i]!;
    const k = i;
    const h = /^(#{1,4}) (.+)/.exec(l);
    if (!l.trim()) {
      i++;
      continue;
    }
    if (l.startsWith('```')) {
      i++;
      const b: string[] = [];
      while (i < L.length && !L[i]!.startsWith('```')) b.push(L[i++]!);
      i++;
      out.push(
        <pre key={k}>
          <code>{b.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    if (h) {
      i++;
      out.push(h[1]!.length <= 2 ? <h2 key={k}>{inline(h[2]!)}</h2> : <h3 key={k}>{inline(h[2]!)}</h3>);
      continue;
    }
    if (l.startsWith('|') && /^\|[\s:|-]+\|?$/.test(L[i + 1] ?? '')) {
      const hd = cells(l);
      i += 2;
      const b: string[][] = [];
      while (L[i]?.startsWith('|')) b.push(cells(L[i++]!));
      out.push(
        <table key={k}>
          <thead>
            <tr>
              {hd.map((c, j) => (
                <th key={j}>{inline(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.map((r, j) => (
              <tr key={j}>
                {r.map((c, n) => (
                  <td key={n}>{inline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    const li = /^(\s*)([-*]|\d+\.) /;
    if (li.test(l)) {
      const ord = /^\s*\d/.test(l);
      const b: string[] = [];
      while (i < L.length && (li.test(L[i]!) || (/^\s{2,}\S/.test(L[i]!) && b.length))) {
        const x = L[i++]!;
        if (li.test(x)) b.push(x.replace(li, ''));
        else b[b.length - 1] += ` ${x.trim()}`;
      }
      const c = b.map((x, j) => <li key={j}>{inline(x)}</li>);
      out.push(ord ? <ol key={k}>{c}</ol> : <ul key={k}>{c}</ul>);
      continue;
    }
    const b: string[] = [];
    while (i < L.length && L[i]!.trim() && !/^(#{1,4} |```|\||\s*([-*]|\d+\.) )/.test(L[i]!)) b.push(L[i++]!);
    if (!b.length) b.push(L[i++]!);
    out.push(<p key={k}>{inline(b.join(' '))}</p>);
  }
  return <div className="prose">{out}</div>;
}
