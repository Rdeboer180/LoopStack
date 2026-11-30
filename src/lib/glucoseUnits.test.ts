import { describe, expect, it } from 'vitest';
import {
  convertDeep, convertText, glucose, glucoseDelta, glucoseInput, glucoseRange, glucoseU, parseGlucose, sensitivity, toMgdl, toMmol, unitLabel,
} from './glucoseUnits';

describe('glucose values', () => {
  it('shows mg/dL as whole numbers and mmol/L with one decimal', () => {
    expect(glucose(112, 'mgdl')).toBe('112');
    expect(glucose(112, 'mmol')).toBe('6.2');
    expect(glucoseU(112, 'mmol')).toBe('6.2 mmol/L');
    expect(glucoseU(112, 'mgdl')).toBe('112 mg/dL');
  });

  it('matches how clinics print the standard bands', () => {
    expect(glucoseRange(70, 180, 'mmol')).toBe('3.9–10.0');
    expect(glucose(54, 'mmol')).toBe('3.0');
    expect(glucose(250, 'mmol')).toBe('13.9');
    expect(glucoseRange(70, 180, 'mgdl')).toBe('70–180');
  });

  it('shows differences without a sign and never as -0', () => {
    expect(glucoseDelta(-20, 'mgdl')).toBe('20');
    expect(glucoseDelta(-20, 'mmol')).toBe('1.1');
    expect(glucoseDelta(0, 'mmol')).toBe('0.0');
    expect(glucoseDelta(-0.4, 'mgdl')).toBe('0');
  });

  it('keeps a missing value as a dash, never a zero', () => {
    expect(glucose(NaN, 'mmol')).toBe('—');
    expect(glucoseDelta(Infinity, 'mgdl')).toBe('—');
  });

  it('writes insulin sensitivity in the chosen unit', () => {
    expect(sensitivity(45, 'mgdl')).toBe('45 mg/dL per U');
    expect(sensitivity(45, 'mmol')).toBe('2.5 mmol/L per U');
  });

  it('round-trips through the conversion factor', () => {
    expect(toMmol(180)).toBeCloseTo(9.99, 2);
    expect(toMgdl(5.6)).toBeCloseTo(100.9, 1);
    expect(unitLabel('mmol')).toBe('mmol/L');
  });
});

describe('typing a value', () => {
  it('reads mmol/L with a point or a comma and stores mg/dL', () => {
    expect(parseGlucose('5.6', 'mmol')).toBe(101);
    expect(parseGlucose('5,6', 'mmol')).toBe(101);
    expect(parseGlucose('3.9', 'mmol')).toBe(70);
    expect(parseGlucose('101', 'mgdl')).toBe(101);
  });

  it('refuses text that isn’t a number', () => {
    expect(parseGlucose('', 'mmol')).toBeNull();
    expect(parseGlucose('abc', 'mgdl')).toBeNull();
  });

  it('writes the stored value back into a field in the chosen unit', () => {
    expect(glucoseInput(70, 'mmol')).toBe('3.9');
    expect(glucoseInput(70, 'mgdl')).toBe('70');
  });

  it('a value comes back within 1 mg/dL after a trip through a one-decimal mmol/L field', () => {
    // One decimal can't hold every mg/dL (60 is 3.33), so a form must keep the stored value when the field wasn't edited.
    for (let mgdl = 40; mgdl <= 400; mgdl += 1) {
      expect(Math.abs((parseGlucose(glucoseInput(mgdl, 'mmol'), 'mmol') ?? 0) - mgdl)).toBeLessThanOrEqual(1);
    }
  });
});

describe('sentences written in mg/dL', () => {
  it('converts only a number that is directly followed by the unit', () => {
    expect(convertText('Friday 3–6pm: 48% of readings below 70 mg/dL, 4 of the last 4 Fridays.', 'mmol'))
      .toBe('Friday 3–6pm: 48% of readings below 3.9 mmol/L, 4 of the last 4 Fridays.');
  });

  it('converts a range and a difference', () => {
    expect(convertText('In range is 70–180 mg/dL.', 'mmol')).toBe('In range is 3.9–10.0 mmol/L.');
    expect(convertText('lunch peaks were about 20 mg/dL lower.', 'mmol')).toBe('lunch peaks were about 1.1 mmol/L lower.');
    expect(convertText('45 mg/dL per U', 'mmol')).toBe('2.5 mmol/L per U');
  });

  it('turns a bare unit label into the other unit', () => {
    expect(convertText('Glucose, mg/dL', 'mmol')).toBe('Glucose, mmol/L');
  });

  it('leaves mg/dL text alone in mg/dL', () => {
    const s = 'below 70 mg/dL, 20 mg/dL lower';
    expect(convertText(s, 'mgdl')).toBe(s);
  });

  it('converts every string in a nested value and leaves the rest', () => {
    const v = { a: 'below 70 mg/dL', n: 70, list: ['up 20 mg/dL', { t: 'x' }], when: new Date(0) };
    const out = convertDeep(v, 'mmol');
    expect(out.a).toBe('below 3.9 mmol/L');
    expect(out.n).toBe(70);
    expect(out.list[0]).toBe('up 1.1 mmol/L');
    expect(out.when).toBe(v.when);
  });
});

describe('chart gridlines', () => {
  it('sit on round numbers in the chosen unit', async () => {
    const { glucoseGrid, glucoseTick } = await import('./glucoseUnits');
    expect(glucoseGrid('mgdl').slice(0, 3)).toEqual([50, 100, 150]);
    expect(glucoseGrid('mmol').map((v) => glucoseTick(v, 'mmol')).slice(0, 5)).toEqual(['3', '6', '9', '12', '15']);
    expect(glucoseTick(108, 'mgdl')).toBe('108');
  });
});

describe('band edges', () => {
  it('writes the band just above and just below an edge without overlap', async () => {
    const { glucoseAbove, glucoseBelow } = await import('./glucoseUnits');
    expect(glucoseBelow(70, 'mgdl')).toBe('69');
    expect(glucoseBelow(70, 'mmol')).toBe('3.8');
    expect(glucoseBelow(65, 'mmol')).toBe('3.5');
    expect(glucoseAbove(180, 'mgdl')).toBe('181');
    expect(glucoseAbove(180, 'mmol')).toBe('10.1');
  });
});
