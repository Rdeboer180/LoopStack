// What an AI assistant you connect can read (Settings → AI connection, Nov 25).
// LoopStack writes this snapshot to its own folder on this Mac after each load;
// the MCP server (electron/mcp-server.mjs) serves it, one section per access
// scope, and only the sections you've allowed. It is the same numbers and the
// same observation sentences the app shows: nothing new is computed here, no
// raw readings leave the summaries, and nothing in it is an instruction (SAFE-1).
import type { Dataset } from './dataset';
import { BANDS } from './ranges';

export const AI_SNAPSHOT_VERSION = 1;

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const r1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);

export interface AiSnapshot {
  v: typeof AI_SNAPSHOT_VERSION;
  updated: string;
  source: 'nightscout' | 'sample';
  period: { label: string; days: number };
  glucose: Record<string, unknown>;
  meals: Record<string, unknown>;
  loop: Record<string, unknown>;
}

/** The snapshot for `D`. Pure: the app writes it, the tests read it. */
/** `repo` is what LoopStack read of your Loop repo (data/ai.ts repoSummary), when it's connected. */
export function buildAiSnapshot(D: Dataset, now = new Date(), repo: unknown = null): AiSnapshot {
  const m = D.READ.mine;
  const t = D.THERAPY;
  const L = D.LOWS;
  return {
    v: AI_SNAPSHOT_VERSION,
    updated: now.toISOString(),
    source: D.source === 'nightscout' ? 'nightscout' : 'sample',
    period: { label: D.PERIOD.label, days: D.PERIOD.days },
    glucose: {
      yourRanges: { urgentLowBelow: BANDS.urgentLow, lowBelow: BANDS.low, highAbove: BANDS.high },
      timeInRanges: { urgentLowPct: r1(m.urgentPct), lowPct: r1(m.lowPct), inRangePct: r1(m.inRangePct), highPct: r1(m.highPct), veryHighPct: r1(m.veryHighPct) },
      averageMgdl: D.READ.meanMgdl, gmiPct: D.READ.gmiPct, cvPct: D.READ.cvPct, sensorWornPct: D.READ.sensorWornPct,
      previousPeriod: D.READ.prev,
      now: D.CGM_NOW.mgdl == null ? null : { mgdl: D.CGM_NOW.mgdl, trend: D.CGM_NOW.trendLabel, minutesAgo: D.CGM_NOW.ageMin },
      lows: { count: L.low.all.count, lowestMgdl: L.low.all.lowestMgdl, overnight: L.low.overnight.count, urgentLows: L.urgentLow.all.count },
      headsUp: D.HEADS_UP ? { title: D.HEADS_UP.title, detail: D.HEADS_UP.detail, kind: D.HEADS_UP.kind } : null,
      pattern: D.TEXT.pattern,
      medianByHour: D.AGP.hours.map((h, i) => ({ hour: h, median: Math.round(D.AGP.p50[i]), p25: Math.round(D.AGP.p25[i]), p75: Math.round(D.AGP.p75[i]) })),
    },
    meals: {
      days: D.MEALS.days,
      foods: D.MEALS.groups.map((g) => ({
        name: g.name, times: g.n, medianCarbsG: g.medianCarbsG, medianRiseMgdl: g.medianRiseMgdl, medianPeakAfterMin: g.medianPeakAfterMin,
        absorptionEnteredMin: g.medianEnteredMin, absorptionObservedMin: g.medianObservedMin, outcomes: g.outcomes,
      })),
    },
    loop: {
      settingsInEffect: {
        from: t.from,
        correctionRange: t.correctionRange.map((r) => ({ from: hhmm(r.startMinutes), low: r.low, high: r.high })),
        preMealRange: t.preMealRange,
        glucoseSafetyLimitMgdl: t.glucoseSafetyLimitMgdl,
        maxBasalUPerHr: t.maxBasalRate, maxBolusU: t.maxBolus, insulinDurationHours: t.insulinDurationHours,
        basalUPerHr: t.basalSchedule.map((e) => ({ from: hhmm(e.startMinutes), value: e.value })),
        carbRatioGPerU: t.carbRatioSchedule.map((e) => ({ from: hhmm(e.startMinutes), value: e.value })),
        sensitivityMgdlPerU: t.insulinSensitivitySchedule.map((e) => ({ from: hhmm(e.startMinutes), value: e.value })),
      },
      whatLoopDid: {
        closedLoopPct: D.READ.automationPct, gaps: D.READ.automationGaps,
        totalDailyU: D.INSULIN.totalDailyU, loopAdjustedPct: D.INSULIN.algorithmPct, youStartedPct: D.INSULIN.userPct,
        finding: D.TEXT.loopFinding,
      },
      settingsChanges: D.CHANGES.map((c) => ({ date: c.date, setting: c.setting, from: c.from, to: c.to, status: c.status, review: c.reviewDate })),
      // Your Loop build: version, patches, customizations, builds and recent commit titles (what Chat used to see).
      loopRepo: repo,
    },
  };
}
