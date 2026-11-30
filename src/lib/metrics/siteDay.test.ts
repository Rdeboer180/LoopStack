import { describe, expect, it } from 'vitest';
import { computeSiteDays, MIN_SITES } from './siteDay';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 29, 9, 0);
const band = { low: 70, high: 180 };

/** Pods every 72 hours back from `lastAgoH` hours before now; glucose every 5 minutes from `level(hoursIntoSite)`. */
function fixture({ pods, lastAgoH = 30, level, gap }: { pods: number; lastAgoH?: number; level: (h: number) => number; gap?: (t: number) => boolean }) {
  const last = NOW - lastAgoH * HOUR;
  const siteChanges = Array.from({ length: pods }, (_, i) => last - i * 72 * HOUR);
  const first = siteChanges[siteChanges.length - 1];
  const glucose: { at: number; mgdl: number }[] = [];
  for (let t = first; t <= NOW; t += 5 * MIN) {
    if (gap?.(t)) continue;
    const start = Math.max(...siteChanges.filter((s) => s <= t));
    glucose.push({ at: t, mgdl: level((t - start) / HOUR) });
  }
  return { siteChanges, glucose };
}

describe('computeSiteDays', () => {
  it('says not enough below the minimum number of sites (VIS-3)', () => {
    const r = computeSiteDays({ ...fixture({ pods: 3, level: () => 120 }), now: NOW, windowDays: 30, band });
    expect(r.sites).toBe(3);
    expect(r.verdict.kind).toBe('not-enough');
    expect(r.verdict.text).toContain(`3 of ${MIN_SITES}`);
  });

  it('reads a later site day that runs out of range more often', () => {
    // In range on days 1–2; day 3 sits at 200 for half of each day.
    const level = (h: number) => (h >= 48 && h % 24 < 12 ? 200 : 120);
    const r = computeSiteDays({ ...fixture({ pods: 8, level }), now: NOW, windowDays: 30, band });
    expect(r.buckets[0].inRangePct).toBe(100);
    expect(r.buckets[2].inRangePct).toBe(50);
    expect(r.verdict).toMatchObject({ kind: 'differs', best: 1, worst: 3, gapPts: 50 });
    expect(r.verdict.text).toBe('Day 3 of your sites ran 50 points lower in range than day 1, across your last 8 sites.');
  });

  it('calls a small gap about the same', () => {
    const level = (h: number) => (h >= 48 && h % 24 < 0.5 ? 200 : 120);
    const r = computeSiteDays({ ...fixture({ pods: 8, level }), now: NOW, windowDays: 30, band });
    expect(r.verdict.kind).toBe('flat');
  });

  it('marks the current site day as in progress and leaves it out', () => {
    const r = computeSiteDays({ ...fixture({ pods: 6, lastAgoH: 30, level: () => 120 }), now: NOW, windowDays: 30, band });
    expect(r.currentDay).toBe(2);
    const cur = r.rows[0];
    expect(cur.current).toBe(true);
    expect(cur.days[0]?.usable).toBe(true);
    expect(cur.days[1]?.cause).toBe('in-progress');
  });

  it('leaves out a site day with too few readings (VIS-4)', () => {
    // A sensor gap over most of one day.
    const pods = fixture({ pods: 6, level: () => 120 });
    const gapFrom = pods.siteChanges[2] + DAY + 2 * HOUR;
    const withGap = fixture({ pods: 6, level: () => 120, gap: (t) => t >= gapFrom && t < gapFrom + 12 * HOUR });
    const r = computeSiteDays({ ...withGap, now: NOW, windowDays: 30, band });
    const row = r.rows.find((x) => x.start === pods.siteChanges[2])!;
    expect(row.days[1]).toMatchObject({ usable: false, cause: 'sparse' });
  });

  it('leaves out a short final day when a site ends early', () => {
    const r = computeSiteDays({ ...fixture({ pods: 6, level: () => 120 }), now: NOW, windowDays: 30, band });
    // 72-hour pods have no fourth day.
    expect(r.buckets[3].siteDays).toBe(0);
    expect(r.rows[1].days[3]).toBeNull();
  });
});
