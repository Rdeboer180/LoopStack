// The launch loader (Nov 25, from the "loader-launch" concept and the LinkedIn demo): while LoopStack
// reads your Nightscout on launch, the mark is a chat bubble whose three bars are typing dots, each
// lifting in turn (160ms apart, on a 1.2s loop). When the read lands the ring opens and the three
// threads form, ink last; the emblem holds a beat, the loader lifts away, and the dashboard rises in.
// A read under 400ms never shows it (main.tsx). Reduced motion: still dots, then the emblem, no lift.
// Geometry is the mark's own (public/loopstack-mark.svg, ui/kit.tsx Mark).
import { useEffect, useId, useRef, useState } from 'react';
import { Mark } from './kit';

/** How long the read must take before the loader shows at all. */
export const LOADER_DELAY_MS = 400;
/** From "the read landed" to the emblem fully formed and held (threads 0.68s + 0.2s hold). */
export const READY_MS = 920;
/** The loader lifting away before the app takes its place. */
export const LIFT_MS = 320;

const CX = 45.9, CY = 48, R = 28, GAP = (43.85 * Math.PI) / 180;
const BARS = [
  { x: 50, y: 35.25, w: 30, ink: false, dx: 35.9 },
  { x: 60, y: 44.75, w: 30, ink: true, dx: 45.9 },
  { x: 50, y: 54.25, w: 21, ink: false, dx: 55.9 },
] as const;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const prog = (t: number, s: number, d: number) => clamp((t - s) / d);
function bez(x1: number, y1: number, x2: number, y2: number) {
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 30; i++) { t = (lo + hi) / 2; const cx = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t; if (cx < x) lo = t; else hi = t; }
    return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  };
}
/** The house ease-out, cubic-bezier(0.2, 0.8, 0, 1). */
const OUT = bez(0.2, 0.8, 0, 1);

/** The ring, open by `o` (0 = the closed bubble, 1 = the mark's gap). Pure. */
export function ringPath(o: number): string {
  const th = GAP * clamp(o), p = (a: number) => `${(CX + R * Math.cos(a)).toFixed(3)} ${(CY - R * Math.sin(a)).toFixed(3)}`;
  return `M${p(th)} A${R} ${R} 0 0 0 ${p(Math.PI)} A${R} ${R} 0 0 0 ${p(-th)}`;
}

export interface MarkPose {
  scale: number;
  alpha: number;
  ring: string;
  bars: { x: number; y: number; w: number; opacity: number; ink: boolean }[];
}

/**
 * The mark at `t` seconds after the loader appeared. `ready` is when the read landed (s), or null
 * while it's still running. `still` drops the typing bob (reduced motion). Pure, so it's tested.
 */
export function markPose(t: number, ready: number | null, still = false): MarkPose {
  const pop = still ? 1 : OUT(prog(t, 0, 0.24));
  const r = ready ?? Infinity;
  const open = OUT(prog(t, r, 0.3));
  const formed = [OUT(prog(t, r + 0.06, 0.42)), OUT(prog(t, r + 0.18, 0.5)), OUT(prog(t, r + 0.12, 0.42))];
  return {
    scale: 0.86 + 0.14 * pop,
    alpha: pop,
    ring: ringPath(open),
    bars: BARS.map((b, i) => {
      const ph = (((t - 0.24 - i * 0.16) % 1.2) + 1.2) % 1.2;
      const lift = still || t < 0.24 ? 0 : Math.sin(Math.PI * clamp(ph / 0.48));
      const e = formed[i];
      const ey = Math.min(1, e * 1.8), ew = Math.max(0, (e - 0.2) / 0.8);
      return {
        x: lerp(b.dx - 3.25, b.x, ew),
        y: lerp(CY - 3.25 - 2.6 * lift * (1 - e), b.y, ey),
        w: lerp(6.5, b.w, ew),
        opacity: lerp(still ? 0.75 : 0.5 + 0.5 * lift, 1, e),
        ink: b.ink,
      };
    }),
  };
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The typing mark, animated by the clock. `readyAt` is a performance.now() time, or null while reading. */
function TypingMark({ readyAt, size = 76 }: { readyAt: number | null; size?: number }) {
  const gid = `ldr${useId().replace(/:/g, '')}`;
  const start = useRef(performance.now());
  const [now, setNow] = useState(start.current);
  const still = reducedMotion();
  useEffect(() => {
    let raf = 0;
    const tick = () => { setNow(performance.now()); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const t = (now - start.current) / 1000;
  const ready = readyAt == null ? null : (readyAt - start.current) / 1000;
  // Reduced motion: the emblem appears whole once the read lands.
  const pose = markPose(still && ready != null ? ready + 2 : t, ready, still);
  return (
    <svg width={size} height={(size * 70) / 80} viewBox="10 15 80 70" aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="14" x2="0" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--mark-gradient-start)' }} />
          <stop offset="1" style={{ stopColor: 'var(--mark-gradient-end)' }} />
        </linearGradient>
      </defs>
      <g transform="translate(-1.2 1.8)">
        <g transform={`translate(16 78) scale(${pose.scale}) translate(-16 -78)`} opacity={pose.alpha}>
          <path d={pose.ring} fill="none" stroke={`url(#${gid})`} strokeWidth={11} />
          <polygon points="33.3,75.2 18.8,60.7 13,81" fill={`url(#${gid})`} stroke={`url(#${gid})`} strokeWidth={2} strokeLinejoin="round" />
          {pose.bars.map((b, i) => (
            <rect key={i} x={b.x} y={b.y} width={b.w} height={6.5} rx={3.25} opacity={b.opacity} fill={b.ink ? undefined : `url(#${gid})`} style={b.ink ? { fill: 'var(--ink-900)' } : undefined} />
          ))}
        </g>
      </g>
    </svg>
  );
}

/**
 * The window while LoopStack reads on launch: the sidebar with the brand (the nav arrives with the
 * data) and, in the main area, the typing mark and what's being read.
 */
export function LaunchLoader({ days, readyAt, lifting }: { days: number; readyAt: number | null; lifting: boolean }) {
  return (
    <div className={`app launch${window.loopstack?.desktop ? ' in-electron' : ''}`}>
      <aside className="sidebar" aria-label="LoopStack">
        <div className="brand"><Mark /><span className="wordmark">LoopStack</span></div>
      </aside>
      <div className="main-col launch-main">
        <div className={`launch-loader${lifting ? ' lifting' : ''}`} role="status" aria-live="polite">
          <TypingMark readyAt={readyAt} />
          <p className="launch-status">{readyAt == null ? `Reading the last ${days} days…` : 'Ready'}</p>
        </div>
      </div>
    </div>
  );
}
