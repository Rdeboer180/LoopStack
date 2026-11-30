// Which person's records a file holds. The Mac keeps tracked records per data
// source: 'sample' for the sample patient, or 'ns-' and a hash of the
// Nightscout site, so two sites (a parent with two children, say) never mix.
// The phone uses the same rule so both land on the same file name. Pure.

export type SyncSource = 'synthetic' | 'nightscout';

/** 'sample', or 'ns-' and a hash of the Nightscout site ('ns' when the address is empty). */
export function trackScope(source: SyncSource, url?: string | null): string {
  if (source === 'synthetic') return 'sample';
  const site = (url ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!site) return 'ns';
  let h = 0x811c9dc5;
  for (const ch of site) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; }
  return 'ns-' + h.toString(36);
}
