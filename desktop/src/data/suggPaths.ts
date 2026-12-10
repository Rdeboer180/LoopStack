// Suggestions' paths (Dec 9): which path a visit opens on, and what each path counts.
import type { SuggPath } from '../nav';
import { eligibleForBuild, stepOf, type Suggestion, type SuggestionKind } from './suggestions';
import type { Tracked } from './tracked';

/** Still on the list: not hidden and not already built. */
export const live = (t: Record<string, Tracked>) => (s: Suggestion) => t[s.id]?.state !== 'dismissed' && t[s.id]?.state !== 'built';

/** A reading at least half a percent from what's on file: the Settings path's count. */
export const differs = (s: Suggestion) => s.reading != null && (stepOf(s) ?? 0) >= 0.005;

/** With no path in the link, open where there's the most to act on: ready settings, then ready foods, then Settings. */
export function defaultPath(all: readonly Suggestion[], tracked: Record<string, Tracked>): SuggPath {
  const ready = (k: SuggestionKind) => all.some((s) => s.kind === k && live(tracked)(s) && eligibleForBuild(s).ok);
  return ready('setting') ? 'settings' : ready('food') ? 'meals' : 'settings';
}
