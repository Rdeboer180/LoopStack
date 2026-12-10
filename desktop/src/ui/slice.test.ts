import { describe, expect, it } from 'vitest';
import { parse, toSearch } from '../nav';
import { sliceLabel, slicePick } from './Slice';

describe('a slice carried across tiles', () => {
  it('says which days and hours', () => {
    expect(sliceLabel({ weekday: 5, hour: 15, end: 17 })).toBe('Fridays, 3–5pm');
    expect(sliceLabel({ weekday: 7, hour: 6, end: 8 })).toBe('Every day, 6–8am');
    expect(sliceLabel({ weekday: 1, hour: 9 })).toBe('Mondays, 9–10am');
  });

  it('opens day-picked tiles on its weekday, or every day', () => {
    expect(slicePick({ weekday: 5, hour: 15 })).toBe('fri');
    expect(slicePick({ weekday: 7, hour: 6 })).toBe('all');
    expect(slicePick(undefined)).toBeNull();
  });

  it('survives the URL, including every day and where the stretch ends', () => {
    const { route } = parse('?view=dashboard&weekday=7&hour=6&to=8&tile=day-tracker&detail=1');
    expect(route.evidence).toEqual({ weekday: 7, hour: 6, end: 8 });
    expect(parse(toSearch(route)).route.evidence).toEqual({ weekday: 7, hour: 6, end: 8 });
  });

  it('drops a stretch end that is not after its start, and weekdays past 7', () => {
    expect(parse('?view=dashboard&weekday=2&hour=9&to=9').route.evidence).toEqual({ weekday: 2, hour: 9 });
    expect(parse('?view=dashboard&weekday=8&hour=9').route.evidence).toBeUndefined();
  });
});
