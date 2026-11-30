// Glucose units. LoopStack measures, stores and scores everything in mg/dL; this is the
// display layer: the number you read, the unit beside it, and what you type into a field.
// mmol/L shows one decimal (3.9–10.0 for 70–180), the way clinics in the UK, Australia,
// Canada and much of Europe print it. One factor, 18.0182, for values and for differences
// alike. Nothing here changes a stored value, a band, or anything in Loop.
//
// The choice is kept in localStorage and read once when the app loads; changing it reloads
// the app (like changing your ranges does), so every label and chart draws from one answer.

export type GlucoseUnit = 'mgdl' | 'mmol';

export const MMOL_PER_MGDL = 1 / 18.0182;
const KEY = 'loopstack.glucoseUnit';

export function loadUnit(): GlucoseUnit {
  try {
    return window.localStorage.getItem(KEY) === 'mmol' ? 'mmol' : 'mgdl';
  } catch {
    return 'mgdl';
  }
}

export function saveUnit(next: GlucoseUnit): void {
  try {
    window.localStorage.setItem(KEY, next);
  } catch { /* the choice just doesn't stick */ }
}

/** Whether the person has chosen a unit yet (so a Nightscout profile's unit can be the first default). */
export function hasChosenUnit(): boolean {
  try {
    return window.localStorage.getItem(KEY) != null;
  } catch {
    return false;
  }
}

/** The unit in force for this session. */
export let unit: GlucoseUnit = loadUnit();
export const isMmol = (): boolean => unit === 'mmol';

/** For tests and the settings view: set the session's unit without reloading. */
export function setSessionUnit(next: GlucoseUnit): void {
  unit = next;
}

export const unitLabel = (u: GlucoseUnit = unit): string => (u === 'mmol' ? 'mmol/L' : 'mg/dL');
export const unitPerU = (u: GlucoseUnit = unit): string => `${unitLabel(u)} per U`;

export const toMmol = (mgdl: number): number => mgdl * MMOL_PER_MGDL;
export const toMgdl = (mmol: number): number => mmol / MMOL_PER_MGDL;

/** A reading or band edge as written: 112, or 6.2. */
export function glucose(mgdl: number | null | undefined, u: GlucoseUnit = unit): string {
  if (mgdl == null || !Number.isFinite(mgdl)) return '—';
  return u === 'mmol' ? toMmol(mgdl).toFixed(1) : String(Math.round(mgdl));
}

/** A difference as written, without a sign: 20, or 1.1. Zero never shows as "0.0" or "-0". */
export function glucoseDelta(mgdl: number | null | undefined, u: GlucoseUnit = unit): string {
  if (mgdl == null || !Number.isFinite(mgdl)) return '—';
  const v = Math.abs(u === 'mmol' ? toMmol(mgdl) : mgdl);
  return u === 'mmol' ? v.toFixed(1) : String(Math.round(v));
}

/** With its unit: "112 mg/dL", "6.2 mmol/L". */
export const glucoseU = (mgdl: number | null | undefined, u: GlucoseUnit = unit): string => `${glucose(mgdl, u)} ${unitLabel(u)}`;

/** A range as written: "70–180", "3.9–10.0". */
export const glucoseRange = (low: number, high: number, u: GlucoseUnit = unit): string => `${glucose(low, u)}–${glucose(high, u)}`;

/** Insulin sensitivity: mg/dL (or mmol/L) per unit. mmol/L shows one decimal: 45 mg/dL per U is 2.5 mmol/L per U. */
export const sensitivity = (mgdlPerU: number, u: GlucoseUnit = unit): string => `${glucose(mgdlPerU, u)} ${unitPerU(u)}`;

/**
 * What a person typed into a glucose field, as mg/dL. Accepts "5.6" or "5,6" in mmol/L and
 * "101" in mg/dL. Null when it isn't a number.
 */
export function parseGlucose(text: string, u: GlucoseUnit = unit): number | null {
  const n = Number(String(text).trim().replace(',', '.'));
  if (!Number.isFinite(n) || String(text).trim() === '') return null;
  return u === 'mmol' ? Math.round(toMgdl(n)) : n;
}

/** The text of an <input> for a stored mg/dL value. */
export const glucoseInput = (mgdl: number, u: GlucoseUnit = unit): string => (u === 'mmol' ? toMmol(mgdl).toFixed(1) : String(Math.round(mgdl)));

const NUM = '(\\d+(?:\\.\\d+)?)';
const WITH_UNIT = new RegExp(`${NUM}(?:\\s*(?:–|-|to)\\s*${NUM})?\\s*mg\\/dL`, 'g');

/**
 * Sentences that engines wrote in mg/dL ("48% of readings below 70 mg/dL", "about 20 mg/dL lower",
 * "70–180 mg/dL") read in the chosen unit. Only a number directly followed by the unit is changed,
 * so a percentage, a count or an hour is never touched. A list that puts the unit after the last
 * number only ("66 and 70 mg/dL") isn't something this can read; write those with glucose().
 */
export function convertText(text: string, u: GlucoseUnit = unit): string {
  if (u !== 'mmol' || !text.includes('mg/dL')) return text;
  return text
    .replace(WITH_UNIT, (_m, a: string, b?: string) => `${b != null ? `${glucose(Number(a), u)}–${glucose(Number(b), u)}` : glucose(Number(a), u)} mmol/L`)
    .replace(/mg\/dL/g, 'mmol/L');
}

/** convertText over every string in a value (objects and arrays are copied; other values pass through). */
export function convertDeep<T>(value: T, u: GlucoseUnit = unit): T {
  if (u !== 'mmol') return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return convertText(v, u);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return walk(value) as T;
}

/** A mg/dL value as a number in the chosen unit, for components that format numbers themselves (counters, charts). */
export const inUnit = (mgdl: number, u: GlucoseUnit = unit): number => (u === 'mmol' ? toMmol(mgdl) : mgdl);
/** Decimal places a glucose number carries: 0 in mg/dL, 1 in mmol/L. */
export const unitDigits = (u: GlucoseUnit = unit): number => (u === 'mmol' ? 1 : 0);

/** The first value above a band edge, as clinics print the next band: 181 in mg/dL, 10.1 in mmol/L (after 10.0). */
export function glucoseAbove(mgdl: number, u: GlucoseUnit = unit): string {
  return u === 'mmol' ? (Number(toMmol(mgdl).toFixed(1)) + 0.1).toFixed(1) : String(Math.round(mgdl) + 1);
}

/** Gridline values (in mg/dL) that land on round numbers in the chosen unit: every 50 mg/dL, or every 3 mmol/L. */
export function glucoseGrid(u: GlucoseUnit = unit): number[] {
  return u === 'mmol'
    ? Array.from({ length: 8 }, (_, i) => toMgdl((i + 1) * 3))
    : [50, 100, 150, 200, 250, 300, 350, 400];
}

/** A gridline label with no trailing ".0": 6, not 6.0. */
export function glucoseTick(mgdl: number, u: GlucoseUnit = unit): string {
  return u === 'mmol' ? String(Number(toMmol(mgdl).toFixed(1))) : String(Math.round(mgdl));
}

/** The last value of a band that ends just under an edge: 69 under 70 in mg/dL, 3.8 under 3.9 in mmol/L. */
export function glucoseBelow(mgdl: number, u: GlucoseUnit = unit): string {
  return u === 'mmol' ? (Number(toMmol(mgdl).toFixed(1)) - 0.1).toFixed(1) : String(Math.round(mgdl) - 1);
}
