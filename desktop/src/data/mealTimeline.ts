import type { MealResponse } from './meals';

export const marks = Array.from({ length: 17 }, (_, i) => i * 30);
export const series = ['glucose', 'insulin', 'carbs'] as const;
export type Series = typeof series[number];
type Value = number | null;
type Readings = Record<Series, Value[]>;

function samples(meal: MealResponse): Readings {
  const glucose = new Map(meal.curve);
  return {
    glucose: marks.map(t => glucose.get(t) ?? null),
    insulin: marks.map((_, i) => meal.active?.[i]?.insulin ?? null),
    carbs: marks.map((_, i) => meal.active?.[i]?.carbs ?? null),
  };
}

// A fixed cohort across the entire comparison. Never substitute zero, or
// silently drop a meal from just one of the three panels.
function mean(values: Value[]): Value {
  let total = 0;
  for (const value of values) {
    if (value == null) return null;
    total += value;
  }
  return values.length ? total / values.length : null;
}

export function mealTimeline(meals: readonly MealResponse[], selected: string | null) {
  const rows = meals.map(meal => ({ meal, data: samples(meal) }));
  const complete = rows.filter(row => row.data.glucose.every(v => v != null));
  const single = rows.find(row => row.meal.id === selected) ?? (complete.length < 2 ? rows[0] : undefined);
  const included = single ? [single] : complete;
  const average = (key: Series) => marks.map((_, i) => mean(included.map(row => row.data[key][i])));
  const values = { glucose: average('glucose'), insulin: average('insulin'), carbs: average('carbs') };
  const bounds = (key: Series, min: number, max: number) => {
    for (const row of rows) for (const v of row.data[key]) {
      if (v != null) { min = Math.min(min, Math.floor(v)); max = Math.max(max, Math.ceil(v)); }
    }
    return { min, max };
  };
  const peak = values.glucose.reduce<number>((best, v, i, arr) => v != null && v > (arr[best] ?? -Infinity) ? i : best, 0);
  const entered = mean(included.map(row => row.meal.enteredMin));
  return {
    values, peak, entered: entered == null ? null : Math.round(entered),
    selected: single?.meal, count: complete.length,
    complete: new Set(complete.map(row => row.meal.id)),
    scales: { glucose: bounds('glucose', 50, 200), insulin: bounds('insulin', 0, 4), carbs: bounds('carbs', 0, 50) },
  };
}
