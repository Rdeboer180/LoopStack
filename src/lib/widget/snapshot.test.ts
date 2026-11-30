import { describe, expect, it } from 'vitest';
import { buildWidgetSnapshot, widgetSiteDay, type WidgetInput } from './snapshot';
import { computeSiteDays } from '@/lib/metrics/siteDay';

const NOW = Date.UTC(2026, 10, 29, 12, 0);
const base = (o: Partial<WidgetInput> = {}): WidgetInput => ({
  now: NOW, sample: false, band: { low: 70, high: 180, urgentLow: 54 },
  glucose: { mgdl: 112, trend: '↘', trendLabel: 'falling slowly', at: NOW - 4 * 60_000 },
  points: [[NOW - 5 * 60_000, 114], [NOW - 10 * 60_000, 120]], activeInsulinU: 1.234, activeCarbsG: 21.6,
  tirToday: { inRangePct: 74, readings: 210 }, siteDay: null, loopNow: null, ...o,
});

describe('buildWidgetSnapshot', () => {
  it('writes version 1, rounds, and sorts points oldest first', () => {
    const s = buildWidgetSnapshot(base());
    expect(s.v).toBe(1);
    expect(s.points.map((p) => p[0])).toEqual([NOW - 10 * 60_000, NOW - 5 * 60_000]);
    expect(s.activeInsulinU).toBe(1.23);
    expect(s.activeCarbsG).toBe(22);
  });

  it('drops points older than 24 hours or in the future, and bad numbers', () => {
    const s = buildWidgetSnapshot(base({ points: [[NOW - 25 * 3_600_000, 100], [NOW + 60_000, 100], [NOW - 60_000, NaN], [NOW - 60_000, 130]] }));
    expect(s.points).toEqual([[NOW - 60_000, 130]]);
  });

  it('keeps a missing reading as null, never a zero', () => {
    const s = buildWidgetSnapshot(base({ glucose: null, activeInsulinU: null, tirToday: null }));
    expect(s.glucose).toBeNull();
    expect(s.activeInsulinU).toBeNull();
    expect(s.tirToday).toBeNull();
  });
});

describe('widgetSiteDay', () => {
  it('is null with no site recorded', () => {
    expect(widgetSiteDay(computeSiteDays({ siteChanges: [], glucose: [], now: NOW, windowDays: 30, band: { low: 70, high: 180 } }))).toBeNull();
  });

  it('carries the verdict and shows "not enough yet" as null, not zero (VIS-3)', () => {
    const r = computeSiteDays({ siteChanges: [NOW - 30 * 3_600_000], glucose: [], now: NOW, windowDays: 30, band: { low: 70, high: 180 } });
    const w = widgetSiteDay(r)!;
    expect(w.currentDay).toBe(2);
    expect(w.verdict).toContain('Not enough');
    expect(w.buckets.every((b) => b.pct === null && !b.readable)).toBe(true);
  });
});
