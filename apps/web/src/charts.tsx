import { useId, useState, type ReactNode } from 'react';

/** One measure, one colour, one axis. Every bar can be reached by pointer or keyboard, and the numbers are also a table. */
export function Columns({
  data,
  unit,
  title,
  short,
}: {
  data: { label: string; value: number }[];
  unit: string;
  title: string;
  short?: (l: string, i: number) => string;
}) {
  const [on, set] = useState<number | null>(null);
  const id = useId();
  const top = Math.max(...data.map((d) => d.value), 0);
  const step = niceStep(top);
  const max = Math.max(step, Math.ceil(top / step) * step);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
  const every = Math.ceil(data.length / 6);
  const d = on === null ? null : data[on];
  const move = (n: number) => set((c) => Math.max(0, Math.min(data.length - 1, (c ?? (n > 0 ? -1 : data.length)) + n)));
  return (
    <figure aria-labelledby={id}>
      <figcaption id={id} className="mb-2 flex min-h-7 flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-semibold">{title}</span>
        <span className="tabular-nums text-dim" aria-live="polite">
          {d ? `${d.label}: ${d.value.toLocaleString()} ${unit}` : ''}
        </span>
      </figcaption>
      <div className="grid grid-cols-[auto_1fr] gap-x-2">
        <div className="relative h-44 w-9 text-right text-sm tabular-nums text-dim" aria-hidden>
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2 leading-none"
              style={{ top: `${100 - (t / max) * 100}%` }}
            >
              {t.toLocaleString()}
            </span>
          ))}
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label={`${title}. Use the left and right arrow keys to read each value.`}
          className="relative h-44"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              move(e.key === 'ArrowRight' ? 1 : -1);
            }
          }}
          onPointerLeave={() => set(null)}
          onBlur={() => set(null)}
        >
          {ticks.map((t) => (
            <i
              key={t}
              className="absolute inset-x-0 border-t border-line"
              style={{ top: `${100 - (t / max) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((x, i) => (
              <span
                key={x.label}
                className="relative flex h-full min-w-0 flex-1 items-end justify-center"
                onPointerEnter={() => set(i)}
                onPointerDown={() => set(i)}
              >
                <span
                  className="w-full max-w-10 rounded-t-[4px] bg-blue transition-opacity"
                  style={{
                    height: x.value ? `max(2px, ${(x.value / max) * 100}%)` : 0,
                    opacity: on === null || on === i ? 1 : 0.45,
                  }}
                />
              </span>
            ))}
          </div>
        </div>
        <span />
        <div className="mt-1.5 flex overflow-x-clip text-sm text-dim" aria-hidden>
          {data.map((x, i) => (
            <span key={x.label} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
              {i % every === 0 && data.length - i >= every / 2 ? (short ? short(x.label, i) : x.label) : ''}
            </span>
          ))}
        </div>
      </div>
      <details className="mt-3">
        <summary className="text-[0.95rem] text-dim">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="data w-full">
            <thead>
              <tr>
                <th>When</th>
                <th className="!text-right">{unit}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((x) => (
                <tr key={x.label}>
                  <td>{x.label}</td>
                  <td className="text-right tabular-nums">{x.value.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
function niceStep(top: number) {
  if (top <= 0) return 1;
  const raw = top / 4,
    p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
}
/** A ranked list whose bars share one scale. The value is always written beside the bar. */
export function Ranks({
  items,
  value,
}: {
  items: { name: string; sub?: string; n: number; note: string }[];
  value?: string;
}) {
  const max = Math.max(...items.map((i) => i.n), 1);
  return (
    <ol className="space-y-3" aria-label={value}>
      {items.map((x, i) => (
        <li key={`${x.name}${x.sub}`} className="grid grid-cols-[1.6rem_1fr_auto] items-baseline gap-x-2">
          <span className="tabular-nums text-dim">{i + 1}</span>
          <span className="min-w-0">
            <span className="font-medium [overflow-wrap:anywhere]">{x.name}</span>
            {x.sub && <span className="text-dim"> {x.sub}</span>}
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-raise">
              <span className="block h-full rounded-full bg-blue" style={{ width: `${(x.n / max) * 100}%` }} />
            </span>
          </span>
          <span className="tabular-nums text-dim">{x.note}</span>
        </li>
      ))}
    </ol>
  );
}
/**
 * The signature connection animation. `done` of `total` is real completed work and fills the ring. With no total the ring
 * stays open, because we do not know how long is left and do not pretend to.
 */
export function InPhase({
  done = 0,
  total = 0,
  state = 'busy',
  children,
}: {
  done?: number;
  total?: number;
  state?: 'busy' | 'good' | 'bad' | 'still';
  children?: ReactNode;
}) {
  const busy = state === 'busy';
  const C = 2 * Math.PI * 104;
  const tone = state === 'good' ? 'var(--good)' : state === 'bad' ? 'var(--bad)' : 'var(--blue)';
  return (
    <div className="relative mx-auto size-60">
      <svg viewBox="0 0 240 240" className="size-full" aria-hidden>
        <circle cx="120" cy="120" r="104" fill="none" stroke="var(--line)" strokeWidth="4" />
        {total > 0 && (
          <circle
            cx="120"
            cy="120"
            r="104"
            fill="none"
            stroke={tone}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${(done / total) * C} ${C}`}
            transform="rotate(-90 120 120)"
            style={{ transition: 'stroke-dasharray .5s ease' }}
          />
        )}
        <g className={busy ? 'orbit' : ''}>
          <circle cx="120" cy="120" r="84" fill="none" stroke="var(--line)" strokeDasharray="2 9" strokeWidth="2" />
          <circle cx="120" cy="36" r="7" fill="var(--mark-a1)" />
        </g>
        <g className={busy ? 'orbit orbit-b' : ''}>
          <circle cx="120" cy="120" r="64" fill="none" stroke="var(--line)" strokeDasharray="2 7" strokeWidth="2" />
          <circle cx="120" cy="56" r="6" fill="var(--mark-b1)" />
        </g>
        <g className={busy ? 'wave' : ''} fill={tone}>
          {[18, 34, 52, 40, 60, 40, 52, 34, 18].map((h, i) => (
            <rect
              key={i}
              x={82 + i * 8.6}
              y={120 - h / 2}
              width="4.6"
              height={h}
              rx="2.3"
              style={{ animationDelay: `${i * -0.13}s` }}
            />
          ))}
        </g>
      </svg>
      {children}
    </div>
  );
}
