// Where a pattern goes after its detail page (desktop audit, Dec 6). The desktop is where people
// dissect a pattern, then act on it: ask about it, see what LoopStack is tracking, draft a feature
// for their own Loop, or take the numbers with them. Every action here is quiet; the screen's one
// primary stays "Share with care team" in the top bar (LAYOUT-6, GLASS-5).
// Nothing here writes anywhere: the question is copied (SAFE-7: the same summary the AI connection
// reads, no raw readings, no Nightscout address), and a feature still goes through Build's reviewed
// diff and dosing confirmation (SAFE-3).
import type { Go } from '../nav';
import { TILES, type TileKind } from '../layout/model';
import { dataSummary } from '../data/ai';
import { DAILY, LUNCH, PERIOD, READ, TEXT } from '../data/current';
import { glucose as gv, unitLabel as gunit } from '@/lib/glucoseUnits';
import { openBuildFrom } from '../data/intent';
import { CopyButton } from './kit';
import { downloadCsv } from './Focus';

/** Tiles whose detail already leads somewhere (the hour inspector, the review queue) or isn't a pattern (messages, device state). */
const SKIP: TileKind[] = ['hour-evidence', 'review-queue', 'care-thread', 'device-life', 'glucose-now'];

/** A glucose value in the person's unit, blank when missing. */
const mg = (v: number | null | undefined) => (v == null ? null : gv(v));

/** CSV for detail pages that had none. The other pattern tiles carry their own in the focus bar. */
const CSV: Partial<Record<TileKind, () => void>> = {
  'what-loop-did': () => {
    const s = dataSummary();
    downloadCsv(
      `loopstack-what-loop-did-${s.days}d.csv`,
      ['Hour', 'Scheduled (U/hr)', 'Delivered, median (U/hr)', 'Days less than scheduled', 'Days more than scheduled', 'Days suspended'],
      s.whatLoopDid.hours.map((h) => [h.hour, h.scheduledUph, h.deliveredMedianUph, h.daysLess, h.daysMore, h.daysSuspended]),
    );
  },
  meals: () => {
    const s = dataSummary();
    downloadCsv(
      `loopstack-favorite-foods-${s.days}d.csv`,
      ['Food', 'Times', 'Carbs, median (g)', `Rise, median (${gunit()})`, 'Peak after, median (min)', 'Absorption entered, median (min)', 'Absorption observed, median (min)', 'Back near start, median (min)'],
      s.meals.map((m) => [m.meal, m.times, m.medianCarbsG, mg(m.medianRiseMgdl), m.medianPeakAfterMin, m.medianEnteredAbsorptionMin, m.medianObservedAbsorptionMin, m.medianMinutesBackNearStart]),
    );
  },
  'daily-glucose': () => downloadCsv(
    `loopstack-daily-glucose-${PERIOD.days}d.csv`,
    ['Day', 'Counted', `Mean (${gunit()})`, `5th percentile (${gunit()})`, `25th (${gunit()})`, `75th (${gunit()})`, `95th (${gunit()})`, 'In range (%)', 'Below (%)', 'Above (%)', 'Readings'],
    DAILY.days.map((d) => [d.label, d.usable ? 'yes' : 'no', mg(d.meanMgdl), mg(d.p5), mg(d.p25), mg(d.p75), mg(d.p95), d.inRangePct, d.belowPct, d.abovePct, d.readings]),
  ),
  'key-numbers': () => downloadCsv(
    `loopstack-key-numbers-${PERIOD.days}d.csv`,
    ['Measure', 'This period', 'Period before'],
    [
      [`Average glucose (${gunit()})`, mg(READ.meanMgdl), mg(READ.prev?.meanMgdl)],
      ['GMI (%)', READ.gmiPct, READ.prev?.gmiPct ?? null],
      ['Variability, CV (%)', READ.cvPct, READ.prev?.cvPct ?? null],
      ['In range (%)', READ.inRangePct, READ.prev?.inRangePct ?? null],
      ['Sensor worn (%)', READ.sensorWornPct, null],
      ['Time in automation (%)', READ.automationPct, null],
    ],
  ),
  'before-after': () => downloadCsv(
    `loopstack-before-after.csv`,
    ['Side', 'Time of day (hours)', `Median glucose (${gunit()})`],
    [
      ...LUNCH.before.map(([h, g]) => [LUNCH.beforeLabel, h, mg(g)] as const),
      ...LUNCH.after.map(([h, g]) => [LUNCH.afterLabel, h, mg(g)] as const),
    ],
  ),
};

/** The finding sentence each tile already shows (observations only, SAFE-1), to start a feature from. */
const finding = (kind: TileKind): string => ({
  'what-loop-did': TEXT.loopFinding,
  'day-tracker': TEXT.dayTrackerFinding,
  'heads-ups': TEXT.headsUpBody,
  'before-after': TEXT.lunchFinding,
} as Partial<Record<TileKind, string>>)[kind] ?? '';

/** What the Build page opens with: where the pattern came from, then room for the feature. */
export const patternSeed = (kind: TileKind) => {
  const f = finding(kind).trim();
  return `From ${TILES[kind].title}, ${PERIOD.label}${f ? `: ${f}` : ''}\n\nA feature for my Loop that would help with this: `;
};

const question = (kind: TileKind) => () =>
  `Using LoopStack, what does my "${TILES[kind].title}" show for ${PERIOD.label}, and what limits the comparison? Observations only.\n\n${JSON.stringify(dataSummary(), null, 2)}`;

export function DetailNext({ kind, go }: { kind: TileKind; go: Go }) {
  if (SKIP.includes(kind)) return null;
  const csv = CSV[kind];
  return (
    <section className="detail-next" aria-labelledby="detail-next-h">
      <h2 id="detail-next-h" className="label">Take this further</h2>
      <div className="row wrap">
        <CopyButton text={question(kind)} label="Copy question for your assistant" copiedLabel="Copied: paste it into your assistant" />
        <button type="button" className="quiet-btn" onClick={() => go({ view: 'suggestions', tile: null })}>See what LoopStack is tracking</button>
        <button type="button" className="quiet-btn" onClick={() => { openBuildFrom(patternSeed(kind)); go({ view: 'assistant', tile: null }); }}>Build a feature from this</button>
        {csv && <button type="button" className="quiet-btn" onClick={csv}>Download CSV</button>}
      </div>
      <p className="caption">The question carries the dashboard’s summary, not your readings. A feature starts from this pattern and is drafted as a diff you review; nothing reaches your Loop until you build it.</p>
    </section>
  );
}
