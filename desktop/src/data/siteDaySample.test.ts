import { describe, expect, it } from 'vitest';
import { SYNTHETIC } from './synthetic';
import { sampleFor } from './sampleHistory';

describe('Site day on the sample patient', () => {
  it('reads the 14-day sample from its last 30 days of pods, current pod on day 3', () => {
    const s = SYNTHETIC.SITE_DAY;
    expect(s.sites).toBeGreaterThanOrEqual(9);
    expect(s.currentDay).toBe(3);
    expect(s.verdict.kind).toBe('differs');
    expect(s.verdict).toMatchObject({ worst: 3 });
  });

  it('builds the same reading for longer sample periods from the Nightscout path', () => {
    const s = sampleFor(90).SITE_DAY;
    expect(s.windowDays).toBe(90);
    expect(s.verdict.kind).toBe('differs');
  });
});
