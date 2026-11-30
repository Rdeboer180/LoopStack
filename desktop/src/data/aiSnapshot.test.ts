import { describe, expect, it } from 'vitest';
import { buildAiSnapshot } from './aiSnapshot';
import { DATA } from './current';

describe('what a connected AI assistant can read', () => {
  const s = buildAiSnapshot(DATA, new Date('2026-11-25T12:00:00Z'));
  it('is versioned, dated and says where it came from', () => {
    expect(s.v).toBe(1);
    expect(s.updated).toBe('2026-11-25T12:00:00.000Z');
    expect(['nightscout', 'sample']).toContain(s.source);
  });
  it('carries the same numbers the app shows', () => {
    expect((s.glucose as { averageMgdl: number }).averageMgdl).toBe(DATA.READ.meanMgdl);
    expect((s.loop as { whatLoopDid: { loopAdjustedPct: number } }).whatLoopDid.loopAdjustedPct).toBe(DATA.INSULIN.algorithmPct);
  });
  it('never words an instruction and never pairs basal against bolus (SAFE-1, DATA-1)', () => {
    const text = JSON.stringify(s);
    expect(text).not.toMatch(/\b(you should|increase your|decrease your|take \d+ ?U)\b/i);
    expect(text).not.toMatch(/basal\s*[:/]\s*bolus|bolus\s*[:/]\s*basal/i);
  });
  it('stays small enough to hand an assistant whole', () => {
    expect(JSON.stringify(s).length).toBeLessThan(200_000);
  });
});
