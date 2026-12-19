import { describe, it, expect } from 'vitest';
import { requestDay, evidence, newDraft, snapshot, presets } from './requests';
import { REPORT_STYLES } from './reportStyles';
import { scopedSections } from '../views/Review';

const start = (day: number, hour = 0, min = 0) => new Date(2026, 11, day, hour, min);
const days = Array.from({length:14}, (_, i) => requestDay(start(i+1), i === 9 ? [] : [
  {at: +start(i+1,5,59),mgdl:201},
  {at: +start(i+1,6),mgdl:180},
  {at: +start(i+1,6,30),mgdl:181},
  {at: +start(i+1,10),mgdl:250},
]));

describe('packet time windows', () => {
  it('keeps only the chosen date and half hour, excluding the end boundary', () => {
    const out = snapshot(days,{...newDraft(days),dates:[0],start:12,end:13});
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0].slots).toEqual([[{at:+start(1,6),mgdl:180}]]);
    expect(evidence(out)).toEqual({count:1,above:0,gaps:false,valid:true});
    expect(out.rows[0].slots[0][0]).not.toBe(days[0].slots[12][0]);
  });
  it('counts days with highs once and excludes missing days', () => {
    const result = snapshot(days,{...newDraft(days),dates:[0,1,9],start:10,end:21});
    expect(evidence(result)).toEqual({count:2,above:2,gaps:true,valid:true});
  });
  it('rejects empty text, missing days and windows without data', () => {
    for (const changes of [{question:' '},{dates:[]},{dates:[9]},{start:40,end:44}]) {
      expect(evidence(snapshot(days,{...newDraft(days),...changes})).valid).toBe(false);
    }
  });
  it('starts presets in the most recent week and separates question windows', () => {
    expect(presets).toHaveLength(7);
    expect(newDraft(days).dates).toEqual([7,8,9,10,11,12,13]);
    expect(newDraft(days,1).dates.every(i=>days[i].weekday>0 && days[i].weekday<6)).toBe(true);
    expect(newDraft(days,2).dates.map(i=>days[i].weekday)).toEqual([5]);
    expect(newDraft(days,6).question).toBe('');
  });
  it('omits unselected blocks for every report layout', () => {
    for (const style of REPORT_STYLES) {
      const visible = scopedSections(style,[]).flatMap(s=>s.blocks);
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.every(id=>['read','stats','agp','tir','trends','compare'].includes(id))).toBe(true);
      expect(scopedSections(style,['day','question','notes','changes','loop'])).toEqual(style.sections);
    }
  });
});
