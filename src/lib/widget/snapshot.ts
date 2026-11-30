// The widget snapshot: what the native widget reads (widget/Shared/Snapshot.swift).
// One small JSON file, version 1, every time in epoch milliseconds. The Mac app
// writes it into the App Group folder (desktop/electron/widget.cjs) and the phone
// does the same through its widget plugin. The widget reads it; it never reaches
// Nightscout, Health or Loop, and nothing here writes to a pump, pod, CGM or Loop
// (SAFE-3). Observations only (SAFE-1).
import type { SiteDayReport } from '@/lib/metrics/siteDay';

export interface WidgetSnapshot {
  v: 1;
  writtenAt: number;
  /** Made-up numbers: the widget says "Sample data". */
  sample: boolean;
  units: 'mgdl' | 'mmol';
  band: { low: number; high: number; urgentLow: number };
  glucose: { mgdl: number; trend: string; trendLabel: string; at: number } | null;
  /** [epoch ms, mg/dL], the last 24 hours, oldest first. */
  points: [number, number][];
  activeInsulinU: number | null;
  activeCarbsG: number | null;
  tirToday: { inRangePct: number; readings: number } | null;
  siteDay: {
    currentDay: number | null;
    verdict: string;
    sites: number;
    buckets: { label: string; pct: number | null; readable: boolean }[];
  } | null;
  loopNow: { target: string | null; sensitivity: number | null; carbRatio: number | null; basal: number | null } | null;
}

export interface WidgetInput {
  now: number;
  sample: boolean;
  /** The app's glucose unit; the widget follows it unless its own setting says otherwise. */
  units?: 'mgdl' | 'mmol';
  band: WidgetSnapshot['band'];
  glucose: WidgetSnapshot['glucose'];
  points: readonly (readonly [number, number])[];
  activeInsulinU: number | null;
  activeCarbsG: number | null;
  tirToday: WidgetSnapshot['tirToday'];
  siteDay: SiteDayReport | null;
  loopNow: WidgetSnapshot['loopNow'];
}

const DAY = 24 * 3_600_000;
const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** The widget's site-day panel: day 1, 2, 3 and 4+ (only when some site reached it). Null when no site is recorded at all. */
export function widgetSiteDay(r: SiteDayReport | null): WidgetSnapshot['siteDay'] {
  if (!r || (r.sites === 0 && r.currentDay == null)) return null;
  return {
    currentDay: r.currentDay,
    verdict: r.verdict.text,
    sites: r.sites,
    buckets: r.buckets
      .filter((b) => b.day < 4 || b.siteDays > 0)
      .map((b) => ({ label: b.label, pct: b.readable && finite(b.inRangePct) ? Math.round(b.inRangePct) : null, readable: b.readable })),
  };
}

export function buildWidgetSnapshot(i: WidgetInput): WidgetSnapshot {
  const points = i.points
    .filter((p) => finite(p[0]) && finite(p[1]) && p[0] >= i.now - DAY && p[0] <= i.now)
    .map((p) => [Math.round(p[0]), Math.round(p[1])] as [number, number])
    .sort((a, b) => a[0] - b[0])
    .slice(-300);
  return {
    v: 1,
    writtenAt: i.now,
    sample: i.sample,
    units: i.units ?? 'mgdl',
    band: i.band,
    glucose: i.glucose && finite(i.glucose.mgdl) && finite(i.glucose.at) ? i.glucose : null,
    points,
    activeInsulinU: finite(i.activeInsulinU) ? Math.round(i.activeInsulinU * 100) / 100 : null,
    activeCarbsG: finite(i.activeCarbsG) ? Math.round(i.activeCarbsG) : null,
    tirToday: i.tirToday && finite(i.tirToday.inRangePct) ? i.tirToday : null,
    siteDay: widgetSiteDay(i.siteDay),
    loopNow: i.loopNow,
  };
}
