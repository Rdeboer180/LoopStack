// What Loop did with insulin after a meal (Favorite foods, Dec 9): hour by hour from the entry,
// the temp basal Loop ran against the schedule it worked to (held back, about as scheduled, extra,
// suspended), its automatic boluses, and the bolus the person gave at entry. The same hourly
// readings and ±15% tolerance as What Loop did (VIS-A1, VIS-A2), so the two agree.
// Clock hours: the entry's own hour is hour 0, so its first bar can include a little before eating.
// A window stops at the next separate meal (its insulin is that meal's). Observations only (SAFE-1).
import type { MealResponse } from './meals';
import { loopPatternInputs } from './loopPatterns';
import type { PatternInputs } from './patterns';
import type { Day } from './current';

/** Hours read after an entry: long enough for most absorption, short enough to stay this meal's. */
export const MEAL_HOURS = 6;
/** Delivery within this share of the schedule reads as about as scheduled (What Loop did's tolerance). */
export const TOLERANCE = 0.15;

export type HourCall = 'less' | 'about' | 'more' | 'suspended' | 'nodata';

export interface MealHour {
  /** Hours after the entry's clock hour: 0 is the hour it was entered in. */
  offset: number;
  /** Temp basal delivered minus scheduled over the hour, U; null with no data. */
  basalNetU: number | null;
  /** Automatic boluses in the hour, U; null when the source doesn't carry them. */
  autoU: number | null;
  call: HourCall;
}

export interface MealInsulin {
  id: string;
  /** Bolus the person gave within 15 minutes of the entry, U. */
  manualU: number;
  hours: MealHour[];
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The dataset's day label for a time: "Fri 30". */
export const dayOf = (ms: number) => { const d = new Date(ms); return `${WD[d.getDay()]} ${d.getDate()}`; };

const call = (rate: number, sched: number): HourCall => {
  if (rate <= 0.001) return 'suspended';
  if (sched <= 0) return rate > 0.05 ? 'more' : 'about';
  const r = rate / sched;
  return r < 1 - TOLERANCE ? 'less' : r > 1 + TOLERANCE ? 'more' : 'about';
};

/** One meal, hour by hour from its entry. */
export function mealInsulin(m: Pick<MealResponse, 'id' | 'at' | 'bolusU' | 'splitMin'>, inp: PatternInputs = loopPatternInputs()): MealInsulin {
  const start = new Date(m.at);
  const h0 = start.getHours();
  // Stop at the next separate meal: after it, the insulin is that meal's.
  const lastOffset = m.splitMin == null ? MEAL_HOURS - 1 : Math.min(MEAL_HOURS - 1, Math.floor((start.getMinutes() + m.splitMin) / 60) - 1);
  const hours: MealHour[] = [];
  for (let k = 0; k <= Math.max(0, lastOffset); k++) {
    const at = new Date(start);
    at.setHours(h0 + k, 0, 0, 0);
    const day = dayOf(at.getTime()) as Day;
    const h = at.getHours();
    const known = inp.days.includes(day) && inp.state[day]?.[h] != null && inp.state[day][h] !== 'x';
    if (!known) { hours.push({ offset: k, basalNetU: null, autoU: null, call: 'nodata' }); continue; }
    const rate = inp.rate(day, h);
    const sched = inp.schedOf ? inp.schedOf(day, h) : inp.sched[h];
    hours.push({ offset: k, basalNetU: rate - sched, autoU: inp.autoBolus ? inp.autoBolus(day, h) : null, call: call(rate, sched) });
  }
  return { id: m.id, manualU: m.bolusU, hours };
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

export interface FoodHour {
  offset: number;
  /** Median net temp basal over the times with data, U. */
  basalNetU: number | null;
  /** Median automatic bolus, U; null when the source has none. */
  autoU: number | null;
  /** How many of the times read each way. */
  less: number; about: number; more: number; suspended: number;
  /** Times with data in this hour. */
  n: number;
}

export interface FoodInsulin {
  /** Times read. */
  n: number;
  manualMedianU: number | null;
  hours: FoodHour[];
  /** Whether the source carries automatic boluses at all. */
  hasAuto: boolean;
}

/** A food across its times: medians per hour after eating, with the count behind each (VIS-3). */
export function foodInsulin(meals: readonly Pick<MealResponse, 'id' | 'at' | 'bolusU' | 'splitMin'>[], inp: PatternInputs = loopPatternInputs()): FoodInsulin {
  const each = meals.map((m) => mealInsulin(m, inp));
  const hours: FoodHour[] = Array.from({ length: MEAL_HOURS }, (_, offset) => {
    const at = each.map((e) => e.hours[offset]).filter((x): x is MealHour => !!x && x.call !== 'nodata');
    const count = (c: HourCall) => at.filter((x) => x.call === c).length;
    return {
      offset,
      basalNetU: median(at.map((x) => x.basalNetU!)),
      autoU: inp.autoBolus ? median(at.map((x) => x.autoU ?? 0)) : null,
      less: count('less'), about: count('about'), more: count('more'), suspended: count('suspended'),
      n: at.length,
    };
  });
  return { n: meals.length, manualMedianU: median(meals.map((m) => m.bolusU)), hours, hasAuto: !!inp.autoBolus };
}

const ordinal = (k: number) => (k === 0 ? 'the hour you ate' : `hour ${k + 1}`);
const u = (x: number) => `${Math.abs(x).toFixed(2)} U`;

/** One plain sentence: where Loop most often held basal back and where it most often gave extra. Observations only. */
export function foodInsulinLine(f: FoodInsulin): string {
  const read = f.hours.filter((h) => h.n >= 2);
  if (!read.length) return 'Not enough Loop data around these times yet.';
  const held = read.filter((h) => h.less + h.suspended > h.n / 2);
  const extra = read.filter((h) => h.more > h.n / 2);
  const parts: string[] = [];
  if (held.length) {
    const h = held.reduce((a, b) => ((b.basalNetU ?? 0) < (a.basalNetU ?? 0) ? b : a));
    parts.push(`Loop most often ran basal below schedule ${held.length === 1 ? `in ${ordinal(h.offset)}` : `in ${held.length} of the ${MEAL_HOURS} hours, most in ${ordinal(h.offset)}`} (median ${u(h.basalNetU ?? 0)} less, on ${h.less + h.suspended} of ${h.n} times)`);
  }
  if (extra.length) {
    const h = extra.reduce((a, b) => ((b.basalNetU ?? 0) > (a.basalNetU ?? 0) ? b : a));
    parts.push(`${parts.length ? ', and above it' : 'Loop most often ran basal above schedule'} ${extra.length === 1 ? `in ${ordinal(h.offset)}` : `in ${extra.length} of the hours, most in ${ordinal(h.offset)}`} (median ${u(h.basalNetU ?? 0)} more, on ${h.more} of ${h.n} times)`);
  }
  const autoTotal = f.hasAuto ? f.hours.reduce((s, h) => s + (h.autoU ?? 0), 0) : 0;
  const tail = f.hasAuto && autoTotal >= 0.05 ? ` Automatic boluses added a median ${autoTotal.toFixed(2)} U over the ${MEAL_HOURS} hours.` : '';
  if (!parts.length) return `Basal ran about as scheduled after most of these times.${tail}`;
  return `${parts.join('')}.${tail}`;
}
