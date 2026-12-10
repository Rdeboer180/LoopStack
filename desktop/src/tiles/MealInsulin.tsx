// "What Loop did after you ate" in a favorite food (Dec 9). What Loop did's grammar, scoped to a meal:
// the schedule Loop worked to is the dotted line (VIS-A1), the temp basal it ran against it is the
// solid bar, held back below the line and extra above, both in insulin orange (COL-6), with the
// count behind each hour (VIS-3) and the words beside the colour (COL-5). Automatic boluses are
// marks above the hour; your own bolus at entry is the mark at the start. Carbs absorbing (Loop's
// count) is the soft green band along the top. Solid ground, no glass (GLASS-1).
// Observations only (SAFE-1): what Loop did, not what to change.
import type { MealResponse } from '../data/meals';
import { foodInsulin, foodInsulinLine, MEAL_HOURS, mealInsulin, type FoodInsulin, type MealInsulin } from '../data/mealInsulin';
import { Fit } from '../ui/kit';

/** Below this, an hour draws no bar: a few hundredths of a unit is the schedule, not a story. */
const MIN_U = 0.05;
const COL_LABEL = (k: number) => (k === 0 ? 'Hour you ate' : `+${k}h`);
const fmtU = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(2)}`;

function Chart({ f, picked, absorbMin, W, H }: { f: FoodInsulin; picked: MealInsulin | null; absorbMin: number | null; W: number; H: number }) {
  const pad = { L: 8, R: 8, T: 30, B: 40 };
  const pw = W - pad.L - pad.R;
  const ph = H - pad.T - pad.B;
  const colW = pw / MEAL_HOURS;
  const nets = [...f.hours.map((h) => h.basalNetU ?? 0), ...(picked?.hours.map((h) => h.basalNetU ?? 0) ?? [])];
  // One locked scale for every hour (VIS-1), at least ±0.5 U so a small hold-back doesn't look dramatic.
  const m = Math.max(0.5, ...nets.map(Math.abs));
  const mid = pad.T + ph / 2;
  const Y = (u: number) => mid - (u / m) * (ph / 2);
  const X = (k: number) => pad.L + k * colW;
  const bw = Math.min(36, colW * 0.46);
  const autoMax = Math.max(0.01, ...f.hours.map((h) => h.autoU ?? 0));
  const absorbW = absorbMin == null ? 0 : Math.min(pw, (absorbMin / 60) * colW);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${foodInsulinLine(f)} ${f.manualMedianU != null ? `You bolused a median ${f.manualMedianU.toFixed(2)} U at entry.` : ''}`} style={{ display: 'block' }}>
      {absorbW > 0 && <>
        <rect x={pad.L} y={4} width={absorbW} height={10} rx={5} style={{ fill: 'var(--graph-carb-soft)' }} />
        <text x={pad.L + 6} y={24} fontSize="10" style={{ fill: 'var(--ink-700)' }}>Carbs absorbing, Loop’s count</text>
      </>}
      {Array.from({ length: MEAL_HOURS - 1 }, (_, k) => <line key={k} x1={X(k + 1)} x2={X(k + 1)} y1={pad.T} y2={pad.T + ph} style={{ stroke: 'var(--ink-200)' }} />)}
      {/* The schedule Loop worked to: the reference (VIS-A1). */}
      <line x1={pad.L} x2={pad.L + pw} y1={mid} y2={mid} style={{ stroke: 'var(--ink-500)' }} strokeDasharray="2 3" />
      <text x={pad.L + pw} y={mid - 4} fontSize="10" textAnchor="end" style={{ fill: 'var(--ink-700)' }}>scheduled</text>
      <text x={pad.L + pw} y={pad.T + 10} fontSize="10" textAnchor="end" style={{ fill: 'var(--ink-700)' }}>extra ↑</text>
      <text x={pad.L + pw} y={pad.T + ph - 2} fontSize="10" textAnchor="end" style={{ fill: 'var(--ink-700)' }}>held back ↓</text>
      {f.hours.map((h) => {
        const cx = X(h.offset) + colW / 2;
        const v = h.basalNetU;
        const top = v == null ? mid : Math.min(Y(v), mid);
        const hgt = v == null ? 0 : Math.abs(Y(v) - mid);
        const p = picked?.hours[h.offset];
        return (
          <g key={h.offset}>
            {h.n > 0 && v != null && Math.abs(v) >= MIN_U && <rect x={cx - bw / 2} y={top} width={bw} height={hgt} rx={2} style={{ fill: 'var(--graph-insulin)' }} />}
            {h.n === 0 && <text x={cx} y={mid + 4} fontSize="10" textAnchor="middle" style={{ fill: 'var(--ink-700)' }}>no data</text>}
            {h.n > 0 && v != null && Math.abs(v) >= MIN_U && <text x={cx} y={v > 0 ? top - 4 : top + hgt + 12} fontSize="10" textAnchor="middle" style={{ fill: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>{fmtU(v)} U</text>}
            {/* The time picked: an outline over the median. */}
            {p && p.basalNetU != null && Math.abs(p.basalNetU) >= MIN_U && <rect x={cx - bw / 2 - 3} y={Math.min(Y(p.basalNetU), mid)} width={bw + 6} height={Math.abs(Y(p.basalNetU) - mid)} rx={2} fill="none" style={{ stroke: 'var(--ink-900)' }} strokeWidth="1.5" />}
            {/* Automatic boluses: a mark above the hour, sized to the median. */}
            {f.hasAuto && (h.autoU ?? 0) >= 0.05 && <g>
              <path d={`M${cx + bw / 2 + 6} ${pad.T - 2}l4 6l-4 6l-4 -6z`} style={{ fill: 'var(--graph-insulin)', opacity: 0.35 + 0.65 * ((h.autoU ?? 0) / autoMax) }} />
              <text x={cx + bw / 2 + 13} y={pad.T + 8} fontSize="10" style={{ fill: 'var(--ink-900)' }}>{(h.autoU ?? 0).toFixed(2)} U auto</text>
            </g>}
            <text x={cx} y={H - 22} fontSize="11" textAnchor="middle" style={{ fill: 'var(--ink-900)' }}>{COL_LABEL(h.offset)}</text>
            <text x={cx} y={H - 8} fontSize="10" textAnchor="middle" style={{ fill: 'var(--ink-700)' }}>{h.n ? `${h.less + h.suspended} less · ${h.more} more of ${h.n}` : '—'}</text>
          </g>
        );
      })}
      {/* Your bolus at entry: the mark at the start. */}
      {f.manualMedianU != null && f.manualMedianU > 0 && <g>
        <path d={`M${pad.L + 4} ${pad.T + 14}l5 -8h-10z`} style={{ fill: 'var(--ink-900)' }} />
        <text x={pad.L + 14} y={pad.T + 14} fontSize="10" fontWeight="600" style={{ fill: 'var(--ink-900)' }}>You: {f.manualMedianU.toFixed(2)} U</text>
      </g>}
    </svg>
  );
}

/** The section in a food's breakdown. `meals` is the scope picked above (all times or the last 3). */
export function MealInsulinSection({ meals, picked, absorbMin }: { meals: readonly MealResponse[]; picked: MealResponse | null; absorbMin: number | null }) {
  const f = foodInsulin(meals);
  const p = picked ? mealInsulin(picked) : null;
  return (
    <section className="ff-insulin stack-8" aria-labelledby="ff-insulin-h">
      <h3 id="ff-insulin-h" className="label">What Loop did after you ate</h3>
      <p className="small">{foodInsulinLine(f)}{f.manualMedianU != null ? ` You bolused a median ${f.manualMedianU.toFixed(2)} U at entry.` : ''}</p>
      <Fit className="ff-insulin-chart">{({ w, h }) => <Chart f={f} picked={p} absorbMin={absorbMin} W={w} H={h} />}</Fit>
      <span className="caption">Bars: median temp basal against the schedule Loop worked to, by clock hour from the entry, ±15% counted as scheduled (as in What Loop did). {p ? 'Outline: the time picked. ' : ''}{f.hasAuto ? 'Diamonds: automatic boluses. ' : 'This source doesn’t record automatic boluses. '}An hour stops counting at the next separate meal. What Loop did, not what to change.</span>
      <details className="method">
        <summary>See the hours</summary>
        <table className="ff-insulin-table">
          <caption className="sr-only">Temp basal against scheduled, by hour after eating</caption>
          <thead><tr><th scope="col">Hour</th><th scope="col">Times with data</th><th scope="col">Basal vs scheduled, median</th><th scope="col">Less</th><th scope="col">About</th><th scope="col">More</th><th scope="col">Suspended</th>{f.hasAuto && <th scope="col">Automatic bolus, median</th>}</tr></thead>
          <tbody>{f.hours.map((h) => <tr key={h.offset}><th scope="row">{COL_LABEL(h.offset)}</th><td>{h.n}</td><td>{h.basalNetU == null ? '—' : `${fmtU(h.basalNetU)} U`}</td><td>{h.less}</td><td>{h.about}</td><td>{h.more}</td><td>{h.suspended}</td>{f.hasAuto && <td>{(h.autoU ?? 0).toFixed(2)} U</td>}</tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}
