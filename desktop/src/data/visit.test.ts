import { describe, expect, it } from 'vitest';
import { DATA } from './current';
import { captureWindow, forRecipient, initialWindow, readBookmarks, type Bookmark } from './visit';

const origin = { tile: 'hour-evidence', view: 'dashboard', evidence: { weekday: 5, hour: 7 } } as const;
const saved: Bookmark = {
  origin,
  id: 'morning',
  privateNote: 'private reminder',
  included: true,
  title: 'Morning',
  period: 'Oct 30 – Nov 12',
  question: 'Before breakfast?',
  fact: 'Friday mornings',
  window: captureWindow(initialWindow(origin), 'Morning'),
};

describe('desktop visit bookmarks', () => {
  it('preserves the selected weekday and hour', () => {
    expect(saved.window?.start).toBe(14);
    expect(saved.window?.end).toBe(16);
    expect(saved.window?.rows.map((r) => r.label)).toEqual(['Fri, Oct 30', 'Fri, Nov 6']);
    expect(saved.window?.rows.every((r) => r.slots.length === 2)).toBe(true);
  });
  it('keeps the selected days and a specific daily reading', () => {
    const pick = initialWindow({ tile: 'day-tracker', view: 'dashboard', pick: 'wke' });
    expect(pick.dates.every((i) => [0, 6].includes(DATA.requestDays[i].weekday))).toBe(true);
    expect(initialWindow({ tile: 'daily-glucose', view: 'dashboard', day: 4 }).dates).toEqual([4]);
  });
  it('keeps the exact interval of an expanded pattern', () => {
    const pattern = initialWindow({
      tile: 'what-loop-did',
      view: 'dashboard',
      interval: { start: 15, end: 18, weekday: 5 },
    });
    expect(pattern).toMatchObject({ start: 30, end: 36, dates: [0, 7] });
  });
  it('strips private text and navigation, excludes unchecked items, and freezes evidence', () => {
    const packet = forRecipient([saved, { ...saved, title: 'omitted', included: false }]);
    expect(packet).toHaveLength(1);
    expect(Object.keys(packet[0]).sort()).toEqual(['fact', 'period', 'question', 'title', 'window']);
    expect(JSON.stringify(packet)).not.toContain('private reminder');
    expect(packet[0].window?.rows).not.toBe(saved.window?.rows);
    expect(packet[0].window).toEqual(saved.window);
  });
  it('restores local notes without accepting corrupt snapshots', () => {
    expect(readBookmarks(JSON.stringify([saved, null, { ...saved, window: { rows: [] } }]))).toEqual([saved]);
    expect(readBookmarks('invalid')).toEqual([]);
  });
});
