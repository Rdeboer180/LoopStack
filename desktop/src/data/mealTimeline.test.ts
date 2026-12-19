import { describe, expect, it } from 'vitest';
import { mealResponses } from './meals';
import { mealTimeline } from './mealTimeline';

const minute = 60000;
function meal(start: number, extra = 0, split = false) {
  return mealResponses({
    glucose: Array.from({ length: 100 }, (_, i) => ({ at: start + i * 5 * minute, mgdl: extra + (i === 66 ? 170 : 110) })),
    boluses: [],
    iob: [{ at: start, u: -0.5 }, { at: start + 180 * minute, u: 1 }],
    cob: [{ at: start, g: 20 }, { at: start + 180 * minute, g: 0 }],
    carbs: [start, ...(split ? [start + 180 * minute] : [])].map(at => ({ at, grams: 20, name: 'Snack', absorptionMin: 180 })),
  }, start, start + 500 * minute).recent.find(m => m.at === start)!;
}

describe('food evidence', () => {
  const a = meal(0);
  const b = meal(100000000, 10);
  const partial = meal(200000000, 50, true);
  it('keeps one cohort and aligns the late peak and the logged duration', () => {
    const data = mealTimeline([a, b, partial], null);
    expect(data.count).toBe(2);
    expect(data.peak).toBe(11);
    expect(data.values.glucose[11]).toBe(175);
    expect(data.entered).toBe(180);
    expect(data.values.insulin[0]).toBe(-0.5);
    expect(data.values.carbs[6]).toBe(0);
  });
  it('leaves missing readings blank and stops at the next meal', () => {
    const data = mealTimeline([a, b, partial], partial.id);
    expect(data.values.insulin[1]).toBeNull();
    for (const row of Object.values(data.values)) expect(row[6]).toBeNull();
    expect(mealTimeline([a, {...b, active: undefined}], null).values.carbs[0]).toBeNull();
  });
  it('shows a single date when a full comparison is unavailable', () => {
    expect(mealTimeline([a, partial], null).selected).toBe(a);
    expect(mealTimeline([], null).values.glucose.every(v => v == null)).toBe(true);
  });
});
