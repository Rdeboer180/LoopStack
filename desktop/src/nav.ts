// Every state the app can open in lives in the URL query, so each one can be
// linked, screenshotted or recorded directly:
//   ?view=dashboard                         My dashboard
//   ?view=dashboard&edit=1                  edit mode with the library open
//   ?view=dashboard&preset=before-visit     load a preset layout
//   ?view=dashboard&tile=what-loop-did&detail=1   a tile's detail face
//   ?view=review&patient=sam&section=loop   the care-team review
//   ?view=suggestions                       suggestions, tracked to confidence
//   ?view=suggestions&path=settings         one path: meals (favorite foods), settings, profiles
//   ?view=notes                             your notes, to sort for the endo or LoopStack
//   ?view=library                           the feature library
//   ?reset=1                                clear the saved layout
import type { Mode } from './data/derive';
import type { ReviewSection } from './data/review';
import { ALL_KINDS, PRESET_IDS, type PresetId, type TileKind } from './layout/model';

export type View = 'dashboard' | 'review' | 'notes' | 'changes' | 'suggestions' | 'library' | 'assistant' | 'settings';
const VIEWS: View[] = ['dashboard', 'review', 'notes', 'changes', 'suggestions', 'library', 'assistant', 'settings'];
/** Suggestions' three paths: favorite-food meal patterns, therapy settings, Loop presets (profiles). */
export type SuggPath = 'meals' | 'settings' | 'profiles';
export const SUGG_PATHS: SuggPath[] = ['meals', 'settings', 'profiles'];
const SECTIONS: ReviewSection[] = ['glucose', 'loop', 'changes', 'trends', 'notes'];

/** The slice of the week being looked at, carried across tiles: a weekday (0 = Sunday … 6, or 7 for every day), an hour, and optionally where the stretch ends. */
export interface HourSelection { weekday: number; hour: number; end?: number }

export interface Route {
  evidence?: HourSelection;
  view: View;
  edit: boolean;
  /** The tile whose detail face is open. */
  tile: TileKind | null;
  patient: string;
  section: ReviewSection;
  /** What Loop did: hours or 3-hour blocks, and the selected column. */
  mode: Mode;
  sel: number;
  /** Suggestions: the open path. Unset opens on the path that has the most to act on. */
  path?: SuggPath;
}

export interface Boot {
  route: Route;
  preset: PresetId | null;
  reset: boolean;
}

const int = (v: string | null, lo: number, hi: number, dflt: number) => {
  const n = v == null ? NaN : Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt;
};

export function parse(search: string): Boot {
  const q = new URLSearchParams(search);
  const view = (VIEWS as string[]).includes(q.get('view') ?? '') ? (q.get('view') as View) : 'dashboard';
  const t = q.get('tile');
  const tile = q.get('detail') === '1' && t && (ALL_KINDS as string[]).includes(t) ? (t as TileKind) : null;
  const s = q.get('section');
  const mode: Mode = q.get('mode') === 'blocks' ? 'blocks' : 'hours';
  const p = q.get('preset');
  const wd = q.get('weekday') ?? '';
  const hr = q.get('hour') ?? '';
  const to = q.get('to') ?? '';
  const end = /^(?:[1-9]|1[0-9]|2[0-4])$/.test(to) && Number(to) > Number(hr) ? Number(to) : undefined;
  const evidence = /^[0-7]$/.test(wd) && /^(?:[0-9]|1[0-9]|2[0-3])$/.test(hr) &&
    (view === 'dashboard' || view === 'assistant') ? { weekday: Number(wd), hour: Number(hr), ...(end ? { end } : {}) } : undefined;
  return {
    route: {
      view,
      evidence,
      edit: view === 'dashboard' && q.get('edit') === '1',
      tile: view === 'dashboard' ? tile : null,
      patient: q.get('patient') || 'sam',
      section: (SECTIONS as string[]).includes(s ?? '') ? (s as ReviewSection) : 'glucose',
      mode,
      sel: int(q.get('sel'), 0, mode === 'blocks' ? 7 : 23, mode === 'blocks' ? 2 : 7),
      ...(view === 'suggestions' && (SUGG_PATHS as string[]).includes(q.get('path') ?? '') ? { path: q.get('path') as SuggPath } : {}),
    },
    preset: p && (PRESET_IDS as string[]).includes(p) ? (p as PresetId) : null,
    reset: q.get('reset') === '1',
  };
}

export function toSearch(r: Route): string {
  const q = new URLSearchParams();
  q.set('view', r.view);
  if (r.evidence && (r.view === 'dashboard' || r.view === 'assistant')) {
    q.set('weekday', String(r.evidence.weekday));
    q.set('hour', String(r.evidence.hour));
    if (r.evidence.end) q.set('to', String(r.evidence.end));
  }
  if (r.view === 'dashboard') {
    if (r.edit) q.set('edit', '1');
    if (r.tile) {
      q.set('tile', r.tile);
      q.set('detail', '1');
      if (r.tile === 'what-loop-did') {
        if (r.mode !== 'hours') q.set('mode', r.mode);
        q.set('sel', String(r.sel));
      }
    }
  }
  if (r.view === 'suggestions' && r.path) q.set('path', r.path);
  if (r.view === 'review') {
    q.set('patient', r.patient);
    if (r.section !== 'glucose') q.set('section', r.section);
  }
  return `?${q.toString()}`;
}

export type Go = (patch: Partial<Route>, opts?: { replace?: boolean }) => void;
