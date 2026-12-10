import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM module without types
import { blocksChange, checkCopy } from '../../../scripts/system/core.mjs';
import { patternSeed } from './DetailNext';
import { TILES } from '../layout/model';
import { PERIOD } from '../data/current';

describe('Build a feature from this (detail page → Build)', () => {
  it('starts from the tile, the period and the finding the tile already shows', () => {
    const seed = patternSeed('what-loop-did');
    expect(seed).toContain(TILES['what-loop-did'].title);
    expect(seed).toContain(PERIOD.label);
    expect(seed.endsWith('A feature for my Loop that would help with this: ')).toBe(true);
  });

  it('carries observations only: nothing the safety gate blocks (SAFE-1, SAFE-3, SAFE-5)', () => {
    for (const kind of ['what-loop-did', 'day-tracker', 'heads-ups', 'before-after', 'meals', 'site-day'] as const) {
      const blocked = (checkCopy(patternSeed(kind)) as { code: string }[]).filter((f) => blocksChange(f));
      expect(blocked, kind).toEqual([]);
    }
  });
});
