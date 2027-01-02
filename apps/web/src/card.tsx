import { BadgeCheck, Star } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AUTHENTICITY, type Authenticity, type Signature } from '@same-set/core';
import { Symbol } from './brand';
import { MARK } from './brand-paths';
import { fmtDate, save } from './lib';

export interface Autograph {
  id: string;
  artistId: string;
  artistName: string;
  authenticity: Authenticity;
  editionName: string;
  editionNumber: number;
  editionLimit: number;
  eventTitle: string;
  eventDate: string;
  method: string;
  issuedAt: string;
  status: string;
  signature: string;
  hash: string;
}
export interface Card {
  id: string;
  recordNo: string;
  eventId: string | null;
  artistName: string;
  concertName: string;
  tour: string;
  venue: string;
  city: string;
  country: string;
  date: string;
  category: string;
  favourite: boolean;
  visibility: string;
  attendance: 'self_reported' | 'station_verified';
  autographImageId: string | null;
  autographs: Autograph[];
  memory: {
    favouriteMoment: string;
    favouriteSong: string;
    experience: string;
    friends: string[];
    interactions: string;
    notes: string;
    photoIds: string[];
  };
}

/** Small seeded generator: the same record number always lights the same stage. */
function seeded(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
const LIGHTS = [
  ['#3d7bff', '#8f73ff'],
  ['#2f6bff', '#35d6ff'],
  ['#8f73ff', '#ff5fa8'],
  ['#3d7bff', '#ffc069'],
  ['#22b8a6', '#3d7bff'],
  ['#ff6a5c', '#8f73ff'],
] as const;
export function stage(seed: string) {
  const r = seeded(seed),
    [a, b] = LIGHTS[Math.floor(r() * LIGHTS.length)]!;
  const n = 4 + Math.floor(r() * 4);
  const beams = Array.from({ length: n }, (_, i) => {
    const x = 40 + ((i + 0.2 + r() * 0.6) * 420) / n,
      lean = (r() - 0.5) * 300,
      w = 50 + r() * 90;
    return {
      d: `M${x - 5} -10 L${x + 5} -10 L${x + lean + w} 620 L${x + lean - w} 620 Z`,
      c: i % 2 ? b : a,
      o: 0.32 + r() * 0.34,
      x,
    };
  });
  let crowd = 'M0 700 L0 600';
  for (let x = 0; x < 500;) {
    const w = 26 + r() * 26,
      h = 14 + r() * 26;
    crowd += ` Q${x + w / 2} ${598 - h * 1.7} ${x + w} 600`;
    if (r() > 0.72) crowd += ` l3 ${-40 - r() * 46} l9 -3 l3 ${0} L${x + w + 15} 600`;
    x += w + (r() > 0.72 ? 15 : 0);
  }
  crowd += ' L520 600 L520 700 Z';
  return { a, b, beams, crowd, glowX: 120 + r() * 260, glowY: 430 + r() * 90 };
}
/** `wide` frames the lights and glow in a banner, where the default would show only the crowd. */
export function StageArt({ seed, wide = false }: { seed: string; wide?: boolean }) {
  const s = stage(seed),
    id = `s${seed.replace(/\W/g, '')}`;
  return (
    <svg
      className="pass-art"
      viewBox="0 0 500 700"
      preserveAspectRatio={wide ? 'xMidYMid slice' : 'xMidYMax slice'}
      aria-hidden
    >
      <defs>
        {(
          [
            ['a', s.a],
            ['b', s.b],
          ] as const
        ).map(([k, c]) => (
          <linearGradient key={k} id={`${id}${k}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".95" />
            <stop offset=".12" stopColor={c} stopOpacity=".9" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </linearGradient>
        ))}
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor={s.b} stopOpacity=".75" />
          <stop offset="1" stopColor={s.b} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="500" height="700" fill="#070b1a" />
      <ellipse cx={s.glowX} cy={s.glowY} rx="330" ry="210" fill={`url(#${id}g)`} />
      <g style={{ mixBlendMode: 'screen' }}>
        {s.beams.map((b, i) => (
          <path key={i} className="beam" d={b.d} fill={`url(#${id}${b.c === s.a ? 'a' : 'b'})`} opacity={b.o} />
        ))}
      </g>
      <path d={s.crowd} fill="#03050d" />
    </svg>
  );
}
const line = (s: [number, number][]) => s.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
export const strokes = (s: string | Signature): Signature => (typeof s === 'string' ? JSON.parse(s) : s);
export function Ink({
  signature,
  className = '',
  label,
}: {
  signature: string | Signature;
  className?: string;
  label: string;
}) {
  return (
    <svg viewBox="0 0 600 240" role="img" aria-label={label} className={`ink ${className}`}>
      {strokes(signature).map((s, i) => (
        <path
          key={i}
          d={line(s)}
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ animationDelay: `${i * 0.35}s` }}
        />
      ))}
    </svg>
  );
}

export const attendance = (c: Pick<Card, 'attendance'>) =>
  c.attendance === 'station_verified' ? 'Verified at the signing table' : 'Self-reported';
/** Sizes the name so its longest word fits on one line. Letter widths are estimates for the display face, in ems. */
const em = (w: string) =>
  [...w].reduce(
    (n, c) => n + (/[mwMW@%]/.test(c) ? 1.2 : /[iljtfrI.,'!&-]/.test(c) ? 0.64 : /[A-Z0-9]/.test(c) ? 0.98 : 0.86),
    0,
  );
export const nameSize = (n: string, room = 86) =>
  `${Math.max(5.5, Math.min(15, room / Math.max(1, ...n.split(/\s+/).map(em)))).toFixed(2)}cqw`;
export function Pass({ card, to, live }: { card: Card; to?: string; live?: boolean }) {
  const sig = card.autographs?.find((a) => a.status === 'valid');
  const inner = (
    <>
      <StageArt seed={card.recordNo} />
      <span className="pass-body">
        <span className="flex items-start justify-between gap-2">
          <span className="pass-name" style={{ fontSize: nameSize(card.artistName, card.favourite ? 62 : 84) }}>
            {card.artistName}
          </span>
          {card.favourite && (
            <Star
              aria-label="Favourite"
              className="size-[11cqw] max-h-6 max-w-6 shrink-0 fill-[#ffc069] text-[#ffc069]"
            />
          )}
        </span>
        {sig && (
          <Ink
            signature={sig.signature}
            label={`Signature of ${sig.artistName}`}
            className="my-auto w-full text-white drop-shadow-[0_2px_10px_#000a]"
          />
        )}
        <span className="block space-y-[3.5cqw]">
          <span className="flex items-end justify-between gap-2">
            <span className="min-w-0">
              <small className="font-semibold" style={{ fontSize: 'max(5cqw,13px)' }}>
                {card.concertName}
              </small>
              <small>{[card.venue, card.city].filter(Boolean).join(', ')}</small>
              <small>{fmtDate(card.date)}</small>
            </span>
            <Symbol mono className="h-[13cqw] w-auto shrink-0 opacity-90" />
          </span>
          <span className="pass-tear block" />
          <span className="flex items-end justify-between gap-2">
            <small className="whitespace-nowrap tabular-nums">{card.recordNo}</small>
            <small className="flex items-center gap-1 text-right">
              {sig ? (
                <>
                  {sig.editionName} {sig.editionNumber}/{sig.editionLimit}
                </>
              ) : card.attendance === 'station_verified' ? (
                <>
                  <BadgeCheck size={14} aria-hidden />
                  Verified
                </>
              ) : (
                'Self-reported'
              )}
            </small>
          </span>
        </span>
      </span>
    </>
  );
  return to ? (
    <Link to={to} className="pass" aria-label={`${card.artistName}, ${card.concertName}, ${fmtDate(card.date)}`}>
      {inner}
    </Link>
  ) : (
    <div className={`pass ${live ? 'pass-live' : ''}`}>{inner}</div>
  );
}
export function Qr({ value, label, size = 220 }: { value: string; label: string; size?: number }) {
  const [s, set] = useState('');
  useEffect(() => {
    void QRCode.toDataURL(value, {
      margin: 2,
      width: size * 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#060914', light: '#ffffff' },
    }).then(set);
  }, [value, size]);
  return s ? (
    <img src={s} alt={label} width={size} height={size} className="rounded-2xl" />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-2xl bg-raise" />
  );
}
export const AuthLabel = ({ a }: { a: Authenticity }) => (
  <div>
    <p
      className={`font-semibold ${a === 'artist_authenticated' ? 'text-good' : a === 'representative_issued' ? 'text-lamp' : ''}`}
    >
      {AUTHENTICITY[a].label}
    </p>
    <p className="text-dim">{AUTHENTICITY[a].detail}</p>
  </div>
);

/** Draws the card at print size, with the QR code when there is an autograph to verify. */
export async function downloadCard(c: Card, verifyUrl: string | null) {
  const W = 1000,
    H = 1400,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  await document.fonts.ready;
  const s = stage(c.recordNo);
  g.scale(2, 2);
  g.fillStyle = '#070b1a';
  g.fillRect(0, 0, 500, 700);
  const rg = g.createRadialGradient(s.glowX, s.glowY, 0, s.glowX, s.glowY, 320);
  rg.addColorStop(0, `${s.b}aa`);
  rg.addColorStop(1, `${s.b}00`);
  g.fillStyle = rg;
  g.fillRect(0, 0, 500, 700);
  g.globalCompositeOperation = 'screen';
  for (const b of s.beams) {
    const l = g.createLinearGradient(0, 0, 0, 620);
    l.addColorStop(0, '#ffffff');
    l.addColorStop(0.12, b.c);
    l.addColorStop(1, `${b.c}00`);
    g.globalAlpha = b.o;
    g.fillStyle = l;
    g.fill(new Path2D(b.d));
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#03050d';
  g.fill(new Path2D(s.crowd));
  g.fillStyle = '#f4f6ff';
  g.textBaseline = 'top';
  let size = 60;
  const set = () => {
    g.font = `800 ${size}px "Anybody Variable", sans-serif`;
  };
  set();
  while (g.measureText(c.artistName).width > 436 && size > 26) {
    size -= 2;
    set();
  }
  g.fillText(c.artistName, 32, 34, 436);
  const sig = c.autographs.find((a) => a.status === 'valid');
  if (sig) {
    g.save();
    g.translate(40, 190);
    g.scale(0.7, 0.7);
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.lineCap = g.lineJoin = 'round';
    for (const st of strokes(sig.signature)) g.stroke(new Path2D(line(st)));
    g.restore();
  }
  g.save();
  g.translate(32, 452);
  g.scale(0.66, 0.66);
  g.fill(new Path2D(MARK.left + MARK.right));
  g.restore();
  const t = (x: string, y: number, w = 500, px = 19) => {
    g.font = `${w} ${px}px "Familjen Grotesk Variable", sans-serif`;
    g.fillText(x, 32, y, verifyUrl ? 310 : 436);
  };
  t(c.concertName, 520, 700, 23);
  t([c.venue, c.city, c.country].filter(Boolean).join(', '), 552);
  t(fmtDate(c.date), 578);
  t(
    `${c.recordNo}   ${sig ? `${sig.editionName} ${sig.editionNumber}/${sig.editionLimit}` : attendance(c)}`,
    640,
    600,
    17,
  );
  if (verifyUrl) {
    const q = new Image();
    q.src = await QRCode.toDataURL(verifyUrl, { margin: 2, width: 240 });
    await q.decode();
    g.drawImage(q, 358, 560, 112, 112);
  }
  cv.toBlob((b) => b && save(b, `${c.recordNo}.png`), 'image/png');
}

export function SignPad({ on, label }: { on: (s: Signature) => void; label: string }) {
  const [s, set] = useState<[number, number][][]>([]);
  const live = useRef<[number, number][] | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const at = (e: React.PointerEvent): [number, number] => {
    const r = box.current!.getBoundingClientRect();
    return [
      Math.round(Math.max(0, Math.min(600, ((e.clientX - r.left) / r.width) * 600)) * 10) / 10,
      Math.round(Math.max(0, Math.min(240, ((e.clientY - r.top) / r.height) * 240)) * 10) / 10,
    ];
  };
  const end = () => {
    if (!live.current) return;
    live.current = null;
    const k = s.filter((x) => x.length > 1);
    set(k);
    on(k);
  };
  return (
    <div>
      <svg
        ref={box}
        viewBox="0 0 600 240"
        role="img"
        aria-label={label}
        className="w-full touch-none rounded-2xl border border-line bg-[#070b1a] text-white"
        style={{ cursor: 'crosshair' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          live.current = [at(e)];
          set([...s, live.current]);
        }}
        onPointerMove={(e) => {
          const l = live.current;
          if (!l || l.length >= 1500) return;
          const p = at(e),
            q = l.at(-1)!;
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5) return;
          l.push(p);
          set([...s.slice(0, -1), [...l]]);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <line x1="40" x2="560" y1="190" y2="190" stroke="#ffffff30" strokeDasharray="4 8" />
        {s.map((x, i) => (
          <path
            key={i}
            d={line(x)}
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <div className="mt-2 flex items-center justify-between">
        <p className="text-dim">Sign with a finger, stylus or mouse.</p>
        <button
          type="button"
          className="btn btn-text"
          onClick={() => {
            set([]);
            on([]);
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
