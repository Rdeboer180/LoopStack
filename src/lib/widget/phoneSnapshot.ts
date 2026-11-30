// The phone's widget snapshot: what the Home Screen and Lock Screen widget reads
// (widget/Shared). Built from the data the phone already holds, so it can never
// show something the app doesn't. Observations only (SAFE-1); nothing here
// writes to a pump, pod, CGM or Loop (SAFE-3).
import type { DataSnapshot } from '@/data/sources/types';
import { isSample } from '@/data/sources/hooks';
import { classifyTrend, trendArrow, trendLabel } from '@/lib/glucoseStatus';
import { loadTargetRange } from '@/data/loopTherapyStore';
import { realLoopTherapy, rangeAt, minutesOfDay, isfAt, carbRatioAt, basalRateAt } from '@/data/loopTherapy';
import { buildWidgetSnapshot, type WidgetSnapshot } from './snapshot';
import { unit } from '@/lib/glucoseUnits';


export function phoneWidgetSnapshot(s: DataSnapshot, now = Date.now()): WidgetSnapshot {
  const range = loadTargetRange();
  const band = { low: range.lowMgdl, high: range.highMgdl, urgentLow: range.urgentLowMgdl ?? 54 };
  const cg = s.currentGlucose.data;
  const kind = cg ? classifyTrend(cg.ratePer5min) : null;
  const at = cg ? Date.parse(cg.lastUpdatedIso) : NaN;
  const points = (s.recentGlucose.data ?? []).map((g) => [Date.parse(g.iso), g.mgdl] as [number, number]);

  // Today so far, scored against the same band the rest of the app uses.
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  const today = points.filter((p) => p[0] >= midnight.getTime() && p[0] <= now);
  const inRange = today.filter((p) => p[1] >= band.low && p[1] <= band.high).length;

  const when = new Date(now);
  const r = rangeAt(realLoopTherapy.correctionRange, minutesOfDay(when));
  return buildWidgetSnapshot({
    now,
    sample: isSample(s.currentGlucose),
    units: unit,
    band,
    glucose: cg && kind && Number.isFinite(at) ? { mgdl: cg.mgdl, trend: trendArrow[kind], trendLabel: trendLabel[kind].toLowerCase(), at } : null,
    points,
    activeInsulinU: s.currentLoopIob.data ?? null,
    activeCarbsG: null,
    tirToday: today.length >= 12 ? { inRangePct: Math.round((inRange / today.length) * 1000) / 10, readings: today.length } : null,
    siteDay: s.siteDay.data ?? null,
    loopNow: { target: r.low || r.high ? `${r.low}–${r.high}` : null, sensitivity: isfAt(realLoopTherapy, when), carbRatio: carbRatioAt(realLoopTherapy, when), basal: basalRateAt(realLoopTherapy, when) },
  });
}

