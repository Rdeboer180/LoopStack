// Keeps the Mac widget's file fresh: every time a dataset loads, the numbers the
// dashboard already shows are boiled down to one small snapshot and handed to the
// app's shell, which writes it into the shared App Group folder (electron/widget.cjs).
// The widget reads that file and nothing else. Read only (SAFE-3).
import { CGM_NOW, DAILY, DATA, SITE_DAY, onDatasetChange } from './current';
import { BANDS } from './ranges';
import { rangeAt, minutesOfDay, isfAt, carbRatioAt, basalRateAt } from '@/data/loopTherapy';
import { buildWidgetSnapshot, type WidgetSnapshot } from '@/lib/widget/snapshot';
import { unit } from '@/lib/glucoseUnits';

const HOUR = 3_600_000;
const MIN = 60_000;

export interface WidgetBridge {
  write: (snap: WidgetSnapshot) => Promise<{ ok: boolean; error?: string }>;
  status: () => Promise<{ available: boolean; installed: boolean }>;
}

/** The snapshot for the dataset in force. Sample data is shifted to "now" and labelled sample. */
export function currentWidgetSnapshot(now = Date.now()): WidgetSnapshot {
  const sample = DATA.source !== 'nightscout';
  const fetchedMs = DATA.fetchedAt ? Date.parse(DATA.fetchedAt) : now;
  const midnight = new Date(fetchedMs); midnight.setHours(0, 0, 0, 0);
  // Real data: each point's hour is relative to the fetch day's midnight.
  let points = (CGM_NOW.day ?? CGM_NOW.points).map((p) => [midnight.getTime() + p[0] * HOUR, p[1]] as [number, number]);
  const last = points.length ? points[points.length - 1] : null;
  let readingAt = last && CGM_NOW.mgdl != null && last[1] === CGM_NOW.mgdl ? last[0] : fetchedMs - CGM_NOW.ageMin * MIN;
  if (sample) {
    // The sample patient is dated Nov 13. Slide it to now so the widget can draw it; it says "Sample data".
    const shift = now - 2 * MIN - readingAt;
    points = points.map((p) => [p[0] + shift, p[1]] as [number, number]);
    readingAt += shift;
  }
  const t = DATA.THERAPY;
  const at = new Date(now);
  const r = rangeAt(t.correctionRange, minutesOfDay(at));
  const today = DAILY.today;
  return buildWidgetSnapshot({
    now,
    sample,
    units: unit,
    band: { low: BANDS.low, high: BANDS.high, urgentLow: BANDS.urgentLow },
    glucose: CGM_NOW.mgdl == null ? null : { mgdl: CGM_NOW.mgdl, trend: CGM_NOW.trend, trendLabel: CGM_NOW.trendLabel, at: readingAt },
    points,
    activeInsulinU: CGM_NOW.activeInsulinU,
    activeCarbsG: CGM_NOW.activeCarbsG,
    tirToday: today && today.inRangePct != null ? { inRangePct: today.inRangePct, readings: today.readings } : null,
    siteDay: SITE_DAY,
    loopNow: { target: r.low || r.high ? `${r.low}–${r.high}` : null, sensitivity: isfAt(t, at), carbRatio: carbRatioAt(t, at), basal: basalRateAt(t, at) },
  });
}

let started = false;

/** Write now and after each dataset change. A no-op outside the Mac app. */
export function startWidgetSync(): void {
  const bridge = (window as unknown as { loopstack?: { widget?: WidgetBridge; platform?: string } }).loopstack;
  if (started || !bridge?.widget || bridge.platform !== 'darwin') return;
  started = true;
  const push = () => { void bridge.widget!.write(currentWidgetSnapshot()).catch(() => undefined); };
  push();
  onDatasetChange(push);
}
