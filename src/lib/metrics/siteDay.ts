// Site day: time in range by day of the pump site (day 1, 2, 3, 4+), across the
// recent site changes. Asked for by people who want to look back at their sites
// without reminders, and who wonder whether the last day of a site runs higher.
//
// Observations only (SAFE-1). It says how glucose ran on each site day, never
// that the site caused it (SAFE-4): sensor changes, weekday mix and meals all
// fall on site days too. Below the minimum it says "not enough yet" and shows no
// verdict (VIS-3). A site day with too few readings is left out and drawn as
// missing (VIS-4).
//
// Shared by the desktop dashboard and, later, the phone.

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const SLOT = 5 * MIN;

/** Fewest site changes before any verdict. */
export const MIN_SITES = 4;
/** Fewest usable site-days in a bucket before it can be compared. */
export const MIN_SITE_DAYS = 4;
/** A site-day counts when at least this share of its 5-minute slots has a reading. */
export const COVERAGE = 0.7;
/** A site-day shorter than this (a site ended early, today so far) isn't counted. */
export const MIN_DAY_HOURS = 12;
/** Gaps under this many points of time in range read as "about the same". */
export const PRACTICAL_GAP = 5;

export type SiteDayNumber = 1 | 2 | 3 | 4;

export interface SiteDayCell {
  /** False when the day is too short or has too few readings to count. */
  usable: boolean;
  /** Why it isn't counted, when it isn't. */
  cause: 'short' | 'sparse' | 'in-progress' | null;
  inRangePct: number | null;
  meanMgdl: number | null;
  readings: number;
}

export interface SiteRow {
  /** When the site went in, epoch ms. */
  start: number;
  /** Hours the site was worn (to now, for the current site). */
  hours: number;
  current: boolean;
  /** Day 1, 2, 3, then 4 and beyond folded into the fourth cell. */
  days: (SiteDayCell | null)[];
}

export interface SiteDayBucket {
  day: SiteDayNumber;
  label: string;
  /** Usable site-days in this bucket. */
  siteDays: number;
  /** Mean of each usable site-day's time in range. */
  inRangePct: number | null;
  meanMgdl: number | null;
  readings: number;
  /** Enough site-days to compare. */
  readable: boolean;
}

export type SiteDayVerdict =
  | { kind: 'not-enough'; text: string }
  | { kind: 'flat'; text: string; gapPts: number }
  | { kind: 'differs'; text: string; gapPts: number; best: SiteDayNumber; worst: SiteDayNumber };

export interface SiteDayReport {
  /** Site changes inside the window (the current site included). */
  sites: number;
  /** Usable site-days across all buckets. */
  siteDays: number;
  windowDays: number;
  /** Day of the current site, 1-based; null when no site change is recorded. */
  currentDay: number | null;
  currentStart: number | null;
  buckets: SiteDayBucket[];
  /** Newest first. */
  rows: SiteRow[];
  verdict: SiteDayVerdict;
}

export interface SiteDayInput {
  /** Site, pod or cannula changes, epoch ms, any order. */
  siteChanges: readonly number[];
  glucose: readonly { at: number; mgdl: number }[];
  now: number;
  windowDays: number;
  band: { low: number; high: number };
}

export const siteDayLabel = (d: SiteDayNumber) => (d === 4 ? 'Day 4+' : `Day ${d}`);
const r1 = (v: number) => Math.round(v * 10) / 10;

function readDay(glucose: readonly { at: number; mgdl: number }[], from: number, to: number, now: number, band: SiteDayInput['band']): SiteDayCell {
  const within = glucose.filter((g) => g.at >= from && g.at < to);
  const slots = new Set(within.map((g) => Math.floor((g.at - from) / SLOT))).size;
  const lengthMs = Math.min(to, now) - from;
  const inRange = within.filter((g) => g.mgdl >= band.low && g.mgdl <= band.high).length;
  const read = {
    inRangePct: within.length ? r1((inRange / within.length) * 100) : null,
    meanMgdl: within.length ? Math.round(within.reduce((t, g) => t + g.mgdl, 0) / within.length) : null,
    readings: within.length,
  };
  if (to > now) return { usable: false, cause: 'in-progress', ...read };
  if (lengthMs < MIN_DAY_HOURS * HOUR) return { usable: false, cause: 'short', ...read };
  if (slots < (lengthMs / SLOT) * COVERAGE) return { usable: false, cause: 'sparse', ...read };
  return { usable: true, cause: null, ...read };
}

export function computeSiteDays(input: SiteDayInput): SiteDayReport {
  const { now, windowDays, band } = input;
  const from = now - windowDays * DAY;
  const changes = [...new Set(input.siteChanges)].filter((t) => t <= now).sort((a, b) => a - b);
  const current = changes.length ? changes[changes.length - 1] : null;
  const inWindow = changes.filter((t) => t >= from);
  const glucose = [...input.glucose].filter((g) => g.at >= from && g.at <= now).sort((a, b) => a.at - b.at);

  const rows: SiteRow[] = inWindow.map((start) => {
    const next = changes.find((t) => t > start);
    const end = next ?? now;
    const fullDays = Math.ceil((end - start) / DAY);
    const days: (SiteDayCell | null)[] = [null, null, null, null];
    for (let d = 0; d < Math.min(fullDays, 3); d += 1) {
      // The current site's last day runs to its natural end, so a day still under way reads as in progress.
      const to = next ? Math.min(start + (d + 1) * DAY, end) : start + (d + 1) * DAY;
      days[d] = readDay(glucose, start + d * DAY, to, next ? Infinity : now, band);
    }
    if (fullDays > 3) {
      // Day 4 and beyond: one cell, read across whatever remains of the site.
      const dayFrom = start + 3 * DAY;
      const cell = readDay(glucose, dayFrom, end, next ? Infinity : now, band);
      days[3] = next ? cell : { ...cell, usable: false, cause: 'in-progress' };
    }
    return { start, hours: Math.round((end - start) / HOUR), current: next == null, days };
  });

  const buckets: SiteDayBucket[] = ([1, 2, 3, 4] as const).map((day) => {
    const cells = rows.map((r) => r.days[day - 1]).filter((c): c is SiteDayCell => !!c && c.usable);
    const tir = cells.map((c) => c.inRangePct!).filter((v) => v != null);
    const means = cells.map((c) => c.meanMgdl!).filter((v) => v != null);
    return {
      day,
      label: siteDayLabel(day),
      siteDays: cells.length,
      inRangePct: tir.length ? r1(tir.reduce((a, b) => a + b, 0) / tir.length) : null,
      meanMgdl: means.length ? Math.round(means.reduce((a, b) => a + b, 0) / means.length) : null,
      readings: cells.reduce((t, c) => t + c.readings, 0),
      readable: cells.length >= MIN_SITE_DAYS,
    };
  });

  const siteDays = buckets.reduce((t, b) => t + b.siteDays, 0);
  const sites = rows.length;
  const readable = buckets.filter((b) => b.readable && b.inRangePct != null);

  let verdict: SiteDayVerdict;
  if (sites < MIN_SITES) {
    verdict = { kind: 'not-enough', text: `Not enough site changes yet: ${sites} of ${MIN_SITES} in the last ${windowDays} days.` };
  } else if (readable.length < 2) {
    verdict = { kind: 'not-enough', text: `Not enough site-days with readings yet to compare day 1 with later days.` };
  } else {
    const best = readable.reduce((a, b) => (b.inRangePct! > a.inRangePct! ? b : a));
    const worst = readable.reduce((a, b) => (b.inRangePct! < a.inRangePct! ? b : a));
    const gapPts = Math.round(best.inRangePct! - worst.inRangePct!);
    const span = `${readable[0].label.toLowerCase()} to ${readable[readable.length - 1].label.toLowerCase()}`;
    verdict = gapPts < PRACTICAL_GAP
      ? { kind: 'flat', gapPts, text: `Time in range held about the same from ${span} of your sites, across your last ${sites} sites.` }
      : {
        kind: 'differs', gapPts, best: best.day, worst: worst.day,
        text: `${worst.label} of your sites ran ${gapPts} points lower in range than ${best.label.toLowerCase()}, across your last ${sites} sites.`,
      };
  }

  return {
    sites,
    siteDays,
    windowDays,
    currentDay: current == null ? null : Math.floor((now - current) / DAY) + 1,
    currentStart: current,
    buckets,
    rows: [...rows].reverse(),
    verdict,
  };
}
