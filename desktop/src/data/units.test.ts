import { afterEach, describe, expect, it } from 'vitest';
import { convertDeep, setSessionUnit } from '@/lib/glucoseUnits';
import { rangeText, STANDARD } from './ranges';
import { fmtValue } from './suggestions';
import { SYNTHETIC } from './synthetic';
import { buildGlance } from './glance';
import { mealLines } from './noteAnchors';

afterEach(() => setSessionUnit('mgdl'));

describe('mmol/L display on the desktop', () => {
  it('writes the standard bands the way clinics print them', () => {
    setSessionUnit('mmol');
    expect(rangeText(STANDARD)).toBe('3.9–10.0');
    setSessionUnit('mgdl');
    expect(rangeText(STANDARD)).toBe('70–180');
  });

  it('writes insulin sensitivity in the chosen unit and leaves other settings alone', () => {
    setSessionUnit('mmol');
    expect(fmtValue({ target: 'isf', unit: 'mg/dL per U' }, 45)).toBe('2.5 mmol/L per U');
    expect(fmtValue({ target: 'carbRatio', unit: 'g per U' }, 10)).toBe('1:10');
    expect(fmtValue({ target: 'basal', unit: 'U/h' }, 0.85)).toBe('0.85 U/h');
    setSessionUnit('mgdl');
    expect(fmtValue({ target: 'isf', unit: 'mg/dL per U' }, 45)).toBe('45 mg/dL per U');
  });

  it('leaves no mg/dL in the sample patient’s sentences, and keeps every other number', () => {
    setSessionUnit('mmol');
    const text = convertDeep(SYNTHETIC.TEXT);
    for (const [k, v] of Object.entries(text)) expect(v, k).not.toContain('mg/dL');
    expect(text.pattern).toBe('Fridays 3–6pm run low in 48% of readings, 4 of 4 weeks. Each follows a 12:15pm lunchtime run.');
    expect(text.dayTrackerFinding).toContain('mmol/L');
    expect(text.dayTrackerFinding).toContain('3.7 mmol/L');
  });

  it('shows the glance headline average in the chosen unit', () => {
    const mg = buildGlance(SYNTHETIC).headline;
    setSessionUnit('mmol');
    const mm = buildGlance(SYNTHETIC).headline;
    const avgMg = Number(mg.match(/average (\d+)/)![1]);
    expect(mm).toContain(`average ${(avgMg / 18.0182).toFixed(1)}`);
  });

  it('keeps meal notes in the chosen unit', () => {
    const meal = { when: 'Fri, Nov 6, 12:10pm', carbsG: 60, bolusU: 6, startMgdl: 108, peakMgdl: 198, peakAfterMin: 75, outcome: 'high', observedMin: null, enteredMin: 180 } as unknown as Parameters<typeof mealLines>[0];
    expect(mealLines(meal)[1]).toContain('Glucose 108, peaked at 198');
  });
});
