// Site, pod and cannula changes, read from Nightscout-style treatment records.
// Apple Health has no such event, so a source without treatments has none and
// the Site day card says where they come from instead of showing a guess.

const SITE_CHANGE = /site change|pod change|cannula change/i;

/** When each site change went in, epoch ms, oldest first, duplicates (re-uploads) folded. */
export function siteChangeTimes(
  treatments: readonly { eventType?: string | null; created_at?: string; timestamp?: string }[],
): number[] {
  const times = treatments
    .filter((t) => SITE_CHANGE.test(t.eventType ?? ''))
    .map((t) => Date.parse(t.created_at ?? t.timestamp ?? ''))
    .filter((ms) => Number.isFinite(ms));
  return [...new Set(times)].sort((a, b) => a - b);
}
