import type { Route } from '../nav';
import { TILES, type TileKind } from '../layout/model';
import { DATA, DAY, HEADS_UP, READ, PATIENT, CGM_NOW, TEXT, MEALS } from './current';
import { newDraft, snapshot, type Draft, type RequestSnapshot } from './requests';
import { inPick, type DayPick } from '../ui/Focus';

export interface Origin {
  tile: TileKind | null;
  view: Route['view'];
  evidence?: Route['evidence'];
  mode?: Route['mode'];
  sel?: number;
  pick?: DayPick;
  food?: string;
  day?: number;
  interval?: { start: number; end: number; weekday?: number };
}
export interface Finding {
  title: string;
  period: string;
  fact: string;
  question: string;
  window?: RequestSnapshot;
}
export interface Bookmark extends Finding {
  id: string;
  origin: Origin;
  privateNote: string;
  included: boolean;
}

// A packet is a value snapshot. Never spread a bookmark into a recipient object.
export function forRecipient(items: Bookmark[]): Finding[] {
  return items
    .filter((b) => b.included)
    .map(({ title, period, fact, question, window }) => ({
      title,
      period,
      fact,
      question,
      ...(window ? { window: structuredClone(window) } : {}),
    }));
}

export function initialWindow(origin: Origin): Draft {
  const days = DATA.requestDays;
  const draft = newDraft(days, 6);
  draft.start = 0;
  draft.end = 48;
  draft.dates = days.flatMap((day, i) => (!origin.pick || inPick(day.label, origin.pick) ? [i] : []));
  if (origin.tile === 'hour-evidence' || origin.tile === 'heads-ups') {
    const weekday = origin.evidence?.weekday ?? HEADS_UP?.weekday ?? DAY.weekday;
    draft.dates = days.flatMap((d, i) => (d.weekday === weekday ? [i] : []));
    draft.start = (origin.evidence?.hour ?? HEADS_UP?.stretch[0] ?? 12) * 2;
    draft.end = origin.tile === 'heads-ups' && HEADS_UP ? HEADS_UP.stretch[1] * 2 : Math.min(48, draft.start + 2);
  }
  if (origin.day != null) draft.dates = days[origin.day] ? [origin.day] : [];
  if (origin.interval) {
    const { start, end, weekday } = origin.interval;
    draft.start = start * 2;
    draft.end = Math.min(end * 2, 48);
    if (weekday != null) draft.dates = days.flatMap((day, i) => (day.weekday === weekday ? [i] : []));
  } else if (origin.tile === 'what-loop-did' && origin.sel != null) {
    const width = origin.mode === 'blocks' ? 6 : 2;
    draft.start = origin.sel * width;
    draft.end = draft.start + width;
  }
  return draft;
}
export function captureWindow(draft: Draft, title: string) {
  return { ...snapshot(DATA.requestDays, { ...draft, question: '' }), title };
}
export function describeTile(tile: TileKind) {
  switch (tile) {
    case 'glucose-now':
      return CGM_NOW.mgdl == null ? 'No current glucose reading' : CGM_NOW.mgdl + ' mg/dL · ' + CGM_NOW.trendLabel;
    case 'time-in-range':
      return READ.inRangePct + '% in 70–180 mg/dL · ' + READ.sensorWornPct + '% sensor coverage';
    case 'key-numbers':
      return READ.meanMgdl ? 'Average glucose ' + READ.meanMgdl + ' mg/dL' : 'No readings';
    case 'device-life':
      return 'Pod age ' + PATIENT.podAge + ' · Sensor ' + PATIENT.sensorDay;
    case 'before-after':
      return TEXT.lunchFinding;
    case 'heads-ups':
      return HEADS_UP?.title ?? 'No current heads-up';
    case 'meals':
      return MEALS.groups.length + ' named foods in ' + MEALS.days + ' days';
    case 'care-thread':
      return 'Conversation bookmarked. Messages are excluded.';
    case 'review-queue':
      return 'Review queue · ' + MEALS.groups.length + ' named foods';
    default:
      return '';
  }
}
export function readBookmarks(raw: string | null): Bookmark[] {
  try {
    const values: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(values)) return [];
    return values.filter(
      (b) =>
        b &&
        typeof b.id === 'string' &&
        typeof b.included === 'boolean' &&
        ['title', 'question', 'fact', 'privateNote', 'period'].every((k) => typeof b[k] === 'string') &&
        b.origin &&
        (!b.origin.tile || Object.hasOwn(TILES, b.origin.tile)) &&
        (!b.window ||
          (Number.isInteger(b.window.start) &&
            b.window.end > b.window.start &&
            b.window.end <= 48 &&
            Array.isArray(b.window.rows) &&
            b.window.rows.length &&
            b.window.rows.every(
              (r: RequestSnapshot['rows'][number]) =>
                typeof r.label === 'string' &&
                Array.isArray(r.slots) &&
                r.slots.length === b.window.end - b.window.start &&
                r.slots.every((s) => Array.isArray(s) && s.every((p) => Number.isFinite(p?.mgdl)))
            )))
    );
  } catch {
    return [];
  }
}
