import { describe, expect, it } from 'vitest';
import { markPose, ringPath } from './LaunchLoader';

describe('launch loader mark', () => {
  it('types while the read runs: three dots, ring closed', () => {
    const p = markPose(1, null);
    expect(p.bars.map((b) => b.w)).toEqual([6.5, 6.5, 6.5]);
    expect(p.ring).toBe(ringPath(0));
    // the dots lift in turn: not all at the same height mid-loop
    expect(new Set(p.bars.map((b) => b.y.toFixed(2))).size).toBeGreaterThan(1);
  });
  it('forms the emblem once the read lands: the ring opens, the threads reach full width', () => {
    const p = markPose(5, 2);
    expect(p.ring).toBe(ringPath(1));
    expect(p.bars.map((b) => b.w)).toEqual([30, 30, 21]);
    expect(p.bars.map((b) => b.opacity)).toEqual([1, 1, 1]);
    expect(p.bars[1].ink).toBe(true);
  });
  it('reduced motion: no typing bob', () => {
    const a = markPose(0.5, null, true), b = markPose(0.9, null, true);
    expect(a.bars.map((x) => x.y)).toEqual(b.bars.map((x) => x.y));
  });
});
