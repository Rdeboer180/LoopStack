import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM module without types
import { blocksChange, checkCopy } from '../../../scripts/system/core.mjs';
import { foodInsulin, foodInsulinLine, mealInsulin } from './mealInsulin';
import type { PatternInputs } from './patterns';
import type { Day } from './current';

// A Friday with a schedule of 1 U/hr: held back the hour of a 12:15 lunch, extra two hours later.
const DAY = 'Fri 13' as Day;
const rates = Array.from({ length: 24 }, (_, h) => (h === 12 ? 0.4 : h === 14 ? 1.6 : h === 15 ? 0 : 1));
const inp = (auto = true): PatternInputs => ({
  days: [DAY], sched: Array(24).fill(1), state: { [DAY]: Array(24).fill('a') } as PatternInputs['state'],
  rate: (_d, h) => rates[h], autoBolus: auto ? (_d, h) => (h === 13 ? 0.3 : 0) : undefined,
  hourlyGlucose: {} as PatternInputs['hourlyGlucose'], weekdayOf: () => 5,
});
const lunch = { id: 'a', at: new Date(2026, 10, 13, 12, 15).getTime(), bolusU: 4, splitMin: null };

describe('what Loop did after a meal', () => {
  it('reads each clock hour from the entry against the schedule, ±15%', () => {
    const m = mealInsulin(lunch, inp());
    expect(m.hours.map((h) => h.call)).toEqual(['less', 'about', 'more', 'suspended', 'about', 'about']);
    expect(m.hours[0].basalNetU).toBeCloseTo(-0.6);
    expect(m.hours[1].autoU).toBeCloseTo(0.3);
    expect(m.manualU).toBe(4);
  });

  it('stops at the next separate meal', () => {
    // 12:15 + 110 min = 2:05pm: the 12 and 1 o'clock hours count, the 2 o'clock hour is the next meal's.
    expect(mealInsulin({ ...lunch, splitMin: 110 }, inp()).hours).toHaveLength(2);
  });

  it('marks hours outside the data as no data, never as scheduled (VIS-4)', () => {
    const late = { ...lunch, at: new Date(2026, 10, 13, 22, 0).getTime() };
    expect(mealInsulin(late, inp()).hours.slice(2).every((h) => h.call === 'nodata')).toBe(true);
  });

  it('says it plainly, with the count, and nothing the safety gate blocks', () => {
    const f = foodInsulin([lunch, { ...lunch, id: 'b' }], inp());
    const line = foodInsulinLine(f);
    expect(line).toContain('on 2 of 2 times');
    expect((checkCopy(line) as { code: string }[]).filter((x) => blocksChange(x))).toEqual([]);
    expect(foodInsulin([lunch], inp(false)).hasAuto).toBe(false);
  });
});
