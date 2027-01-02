import { useId } from 'react';
import { MARK, NAME } from './brand-paths';

/** The Same Set symbol. `mono` takes the text colour, for use on artwork and busy backgrounds. */
export function Symbol({
  size = 34,
  mono = false,
  className = '',
}: {
  size?: number;
  mono?: boolean;
  className?: string;
}) {
  const id = useId();
  const box = {
    viewBox: `0 0 ${MARK.w} ${MARK.h}`,
    height: size,
    width: (size * MARK.w) / MARK.h,
    'aria-hidden': true,
    className,
  };
  if (mono)
    return (
      <svg {...box}>
        <path fill="currentColor" d={MARK.left + MARK.right} />
      </svg>
    );
  return (
    <svg {...box}>
      <defs>
        {['a', 'b'].map((k) => (
          <linearGradient key={k} id={id + k} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={MARK.h}>
            <stop stopColor={`var(--mark-${k}1)`} />
            <stop offset="1" stopColor={`var(--mark-${k}2)`} />
          </linearGradient>
        ))}
      </defs>
      <path fill={`url(#${id}a)`} d={MARK.left + MARK.join} />
      <path fill={`url(#${id}b)`} d={MARK.right} />
    </svg>
  );
}
/** The horizontal logo, in the same proportions as assets/brand/svg/logo-horizontal-*.svg. */
export function Lockup({ height = 34, mono = false }: { height?: number; mono?: boolean }) {
  const cap = height * 0.42,
    k = cap / NAME.cap;
  return (
    <span role="img" aria-label="Same Set" className="inline-flex items-center" style={{ gap: height * 0.216 }}>
      <Symbol size={height} mono={mono} />
      <svg
        aria-hidden
        viewBox={`0 ${-NAME.cap * 1.1} ${NAME.w} ${NAME.cap * 1.2}`}
        width={NAME.w * k}
        height={NAME.cap * 1.2 * k}
      >
        <path fill="currentColor" d={NAME.d} />
      </svg>
    </span>
  );
}
/** Fills the screen while the app starts or a session is restored. */
export const Splash = () => (
  <div role="status" className="grid min-h-dvh place-items-center">
    <span className="sr-only">Loading</span>
    <Symbol size={84} className="splash" />
  </div>
);
