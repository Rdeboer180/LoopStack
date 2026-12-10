// One slice of the week, carried across tiles (desktop, Dec 9). Pick "Fridays, 3–5pm" in one
// place and every tile that reads by weekday or hour opens on it: Day tracker and Hour by hour take
// the weekday, Weekday by hour takes the weekday and hour, What Loop did selects the hour. The
// slice lives in the route (weekday, hour, to), so it can be linked and survives Back.
import type { Go, HourSelection, Route } from '../nav';
import { TILES, type TileKind } from '../layout/model';
import { rangeLabel } from '../data/derive';
import { dayPickOf, type DayPick } from './Focus';

const WD_PLURAL = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

/** "Fridays, 3–5pm" · "Every day, 6–8am". */
export function sliceLabel(s: HourSelection): string {
  const day = s.weekday >= 0 && s.weekday <= 6 ? WD_PLURAL[s.weekday] : 'Every day';
  return `${day}, ${rangeLabel(s.hour, s.end ?? s.hour + 1)}`;
}

/** The day pick a tile should open on for the slice. */
export const slicePick = (s: HourSelection | undefined): DayPick | null => (s ? dayPickOf(s.weekday) : null);

/** Tiles that read the slice, in the order of the jumps. */
export const SLICE_TILES: TileKind[] = ['day-tracker', 'hour-by-hour', 'hour-evidence', 'what-loop-did'];

/** "Look at this across tiles": sets the slice and stays where you are. */
export function lookAt(go: Go, s: HourSelection) {
  go({ evidence: s, sel: s.hour, mode: 'hours' }, { replace: true });
}

/** Under the top bar while a slice is set: what it is, where else to see it, and Clear. */
export function SliceBar({ route, go }: { route: Route; go: Go }) {
  const s = route.evidence;
  if (!s || route.edit) return null;
  const jumps = SLICE_TILES.filter((k) => k !== route.tile);
  return (
    <section className="slice-bar" aria-label="The slice you're looking at">
      <span className="small">Looking at <b className="strong">{sliceLabel(s)}</b></span>
      <span className="caption">See it in</span>
      <div className="row wrap slice-jumps">
        {jumps.map((k) => (
          <button key={k} type="button" className="text-btn" onClick={() => go({ tile: k, sel: s.hour, mode: 'hours' })}>{TILES[k].title}</button>
        ))}
      </div>
      <button type="button" className="quiet-btn slice-clear" onClick={() => go({ evidence: undefined }, { replace: true })}>Clear</button>
    </section>
  );
}
