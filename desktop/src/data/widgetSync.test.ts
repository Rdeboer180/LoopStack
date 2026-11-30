import { describe, expect, it } from 'vitest';
import { currentWidgetSnapshot } from './widgetSync';

describe('currentWidgetSnapshot on the sample patient', () => {
  it('is labelled sample and its newest reading is a couple of minutes old', () => {
    const now = Date.UTC(2026, 10, 29, 15, 0);
    const s = currentWidgetSnapshot(now);
    expect(s.sample).toBe(true);
    expect(s.glucose).not.toBeNull();
    expect(now - s.glucose!.at).toBe(2 * 60_000);
    expect(s.points.length).toBeGreaterThan(50);
    expect(s.points.every((p) => p[0] <= now && p[0] >= now - 24 * 3_600_000)).toBe(true);
  });

  it('carries Site day, Loop settings for this hour, and today so far', () => {
    const s = currentWidgetSnapshot(Date.UTC(2026, 10, 29, 15, 0));
    expect(s.siteDay?.verdict).toContain('Day 3');
    expect(s.loopNow?.sensitivity).toBeGreaterThan(0);
    expect(s.tirToday?.readings).toBeGreaterThan(0);
  });
});
