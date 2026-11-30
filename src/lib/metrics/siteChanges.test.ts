import { describe, expect, it } from 'vitest';
import { siteChangeTimes } from './siteChanges';

describe('siteChangeTimes', () => {
  it('keeps site, pod and cannula changes, oldest first, and folds a re-upload', () => {
    const t = siteChangeTimes([
      { eventType: 'Pod Change', created_at: '2026-11-10T19:00:00Z' },
      { eventType: 'Temp Basal', created_at: '2026-11-10T19:05:00Z' },
      { eventType: 'Site Change', created_at: '2026-11-07T22:00:00Z' },
      { eventType: 'Site Change', timestamp: '2026-11-07T22:00:00Z' },
      { eventType: 'Cannula Change', created_at: '2026-11-04T22:00:00Z' },
      { eventType: 'Sensor Start', created_at: '2026-11-01T22:00:00Z' },
    ]);
    expect(t.map((ms) => new Date(ms).toISOString())).toEqual(['2026-11-04T22:00:00.000Z', '2026-11-07T22:00:00.000Z', '2026-11-10T19:00:00.000Z']);
  });

  it('ignores records without a usable time', () => {
    expect(siteChangeTimes([{ eventType: 'Site Change' }, { eventType: 'Site Change', created_at: 'not a date' }])).toEqual([]);
  });
});
