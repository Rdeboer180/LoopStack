export interface Reading { at: number; mgdl: number }
export interface RequestDay { label: string; weekday: number; slots: Reading[][] }
export interface Draft {
  preset: number;
  question: string;
  dates: number[];
  start: number;
  end: number;
}
export interface RequestSnapshot {
  title: string;
  question: string;
  start: number;
  end: number;
  rows: { label: string; slots: Reading[][] }[];
}

// Use local calendar time, including both occurrences of a repeated hour.
export function requestDay(date: Date, readings: Reading[]): RequestDay {
  const slots: Reading[][] = Array.from({ length: 48 }, () => []);
  for (const point of readings) {
    const t = new Date(point.at);
    if (t.toDateString() !== date.toDateString() || !Number.isFinite(point.mgdl) || point.mgdl <= 0) continue;
    slots[t.getHours() * 2 + Math.floor(t.getMinutes() / 30)].push(point);
  }
  return { label: date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), weekday: date.getDay(), slots };
}

export const presets = [
  ['Overnight', 'Why does my glucose rise in the middle of the night? What should we look at together?', 0, 12],
  ['Morning rise', 'Can we look at why my glucose is high in the morning, especially before breakfast?', 12, 20],
  ['After meals', 'Could we review the rise after dinner and how long it lasts?', 36, 46],
  ['Settings', 'Could we review which settings were active during these hours and how they fit this pattern?', 0, 12],
  ['Activity', 'What might explain the difference between practice days and other afternoons?', 30, 38],
  ['Weekend', 'What stands out about my weekend mornings compared with Friday?', 12, 24],
  ['Custom', '', 14, 18],
] as const;

export function newDraft(days: RequestDay[], preset = 0): Draft {
  const [, question, start, end] = presets[preset];
  const week = days.map((_, i) => i).slice(-7);
  const weekdays = [[0,1,2,3,4,5,6],[1,2,3,4,5],[5],[3,5],[1,3,5],[5,6,0],[5]][preset];
  const dates = week.filter(i => weekdays.includes(days[i].weekday));
  return { preset, question, start, end, dates: dates.length ? dates : week.slice(-1) };
}

export const clock = (slot: number) => slot === 48 ? 'Midnight (end)' :
  (Math.floor(slot / 2) % 12 || 12) + (slot % 2 ? ':30' : '') + (slot < 24 ? ' am' : ' pm');

export function snapshot(days: RequestDay[], draft: Draft): RequestSnapshot {
  const { preset, question, dates, start, end } = draft;
  return {
    title: presets[preset][0], question: question.trim(), start, end,
    rows: dates.map(i => ({
      label: days[i].label,
      slots: days[i].slots.slice(start, end).map(slot => slot.map(p => ({...p}))),
    })),
  };
}

export function evidence(request: RequestSnapshot) {
  const included = request.rows.filter(row => row.slots.some(s => s.length));
  const above = included.filter(row => row.slots.some(s => s.some(p => p.mgdl > 180)));
  const gaps = request.rows.some(row => row.slots.some(s => !s.length));
  return { count: included.length, above: above.length, gaps, valid: !!request.question && included.length > 0 };
}
