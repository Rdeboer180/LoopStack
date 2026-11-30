import { describe, expect, it } from 'vitest';
import { createMockDataSource } from '@/data/sources/mockDataSource';
import { phoneWidgetSnapshot } from './phoneSnapshot';

describe('phoneWidgetSnapshot', () => {
  const src = createMockDataSource();
  const now = Date.now();
  const snap = phoneWidgetSnapshot(src.getSnapshot(), now);

  it('is version 1 and labelled sample for the mock source', () => {
    expect(snap.v).toBe(1);
    expect(snap.sample).toBe(true);
  });

  it('carries a reading with a trend arrow and the band the app scores against', () => {
    expect(snap.glucose?.mgdl).toBeGreaterThan(0);
    expect(snap.glucose?.trend).toMatch(/[↑↗→↘↓]/);
    expect(snap.band.low).toBeLessThan(snap.band.high);
  });

  it('keeps every point inside the last 24 hours', () => {
    expect(snap.points.every((p) => p[0] <= now && p[0] >= now - 24 * 3_600_000)).toBe(true);
  });

  it('shows Loop settings for this hour as read-only numbers', () => {
    expect(snap.loopNow?.sensitivity).toBeGreaterThan(0);
    expect(snap.loopNow?.carbRatio).toBeGreaterThan(0);
  });
});
