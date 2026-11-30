// The sync folder's tracked file, as the phone reads and writes it. The Mac
// already keeps this file (desktop/electron/foldersync.cjs): one per data
// source, loopstack-tracked-<scope>.json, holding { v: 1, scope, updated,
// items }. These rules match that module line for line, so either side can
// write the file and the other reads the same records. Pure: the caller does
// the file reading and writing. Observations only (SAFE-1); nothing here
// touches Loop, a pump or a pod.
import { cleanItems, mergeItems, type PortableItem } from '@/lib/tracking/transfer';

export const SYNC_SCOPE = /^[a-z0-9-]{1,40}$/;
export const MAX_SYNC_BYTES = 900 * 1024;
const FILE = /^loopstack-tracked-([a-z0-9-]{1,40})\.json$/;

export const trackedFileName = (scope: string) => `loopstack-tracked-${scope}.json`;

/** The scope a file name holds, or null for anything that isn't a tracked file. */
export function scopeOfFile(name: string): string | null {
  const m = FILE.exec(name);
  return m ? m[1] : null;
}

/** 'missing' is safe to create; 'unreadable' is never written over, since it may be another device's records. */
export type FileStatus = 'missing' | 'ok' | 'unreadable';
export interface FileState { status: FileStatus; items: PortableItem[]; updated?: string }

/** Read a file's text (null when there is no file). Damaged, oversized or foreign reads as unreadable. */
export function readTrackedFile(text: string | null, scope: string): FileState {
  if (!SYNC_SCOPE.test(scope)) return { status: 'unreadable', items: [] };
  if (text == null) return { status: 'missing', items: [] };
  if (new TextEncoder().encode(text).length > MAX_SYNC_BYTES) return { status: 'unreadable', items: [] };
  try {
    const v = JSON.parse(text);
    if (!v || v.v !== 1 || v.scope !== scope) return { status: 'unreadable', items: [] };
    return { status: 'ok', items: cleanItems(v.items), updated: typeof v.updated === 'string' ? v.updated : undefined };
  } catch {
    return { status: 'unreadable', items: [] };
  }
}

export type SyncResult =
  | { ok: true; items: PortableItem[]; changedLocal: boolean; write: string | null }
  | { ok: false; error: string };

const canon = (list: readonly PortableItem[]) => JSON.stringify([...list].sort((a, b) => a.id.localeCompare(b.id)));

/**
 * Merge this device's records with the folder's. `write` is the file's new
 * text when it would change, else null; `changedLocal` says the folder taught
 * this device something.
 */
export function syncTracked(local: readonly PortableItem[], file: FileState, scope: string, now = new Date()): SyncResult {
  if (!SYNC_SCOPE.test(scope)) return { ok: false, error: 'Unknown data source.' };
  if (file.status === 'unreadable') return { ok: false, error: 'The sync file in iCloud Drive could not be read, so nothing was written. If it is still downloading, try again in a minute.' };
  const merged = mergeItems(cleanItems(local), file.items);
  const changedLocal = merged.added > 0 || merged.updated > 0;
  if (canon(merged.items) === canon(file.items)) return { ok: true, items: merged.items, changedLocal, write: null };
  const text = JSON.stringify({ v: 1, scope, updated: now.toISOString(), items: merged.items });
  if (new TextEncoder().encode(text).length > MAX_SYNC_BYTES) return { ok: false, error: 'That is too large to sync.' };
  return { ok: true, items: merged.items, changedLocal, write: text };
}

export type ScopePick = { kind: 'use'; scope: string } | { kind: 'choose'; scopes: string[] } | { kind: 'waiting' };

/**
 * Which file this phone follows. The person's own pick wins; then the file for
 * this phone's Nightscout site; then the only Nightscout file in the folder
 * (a phone on Apple Health alone follows the Mac). Several files and no
 * match: the person chooses. The sample patient's file is never followed.
 */
export function pickScope(files: readonly string[], opts: { chosen?: string | null; preferred?: string | null }): ScopePick {
  const scopes = [...new Set(files.map(scopeOfFile).filter((s): s is string => !!s && s !== 'sample'))].sort();
  if (opts.chosen && opts.chosen !== 'sample' && SYNC_SCOPE.test(opts.chosen) && (scopes.includes(opts.chosen) || scopes.length === 0)) return { kind: 'use', scope: opts.chosen };
  const preferred = opts.preferred && opts.preferred !== 'sample' && opts.preferred !== 'ns' && SYNC_SCOPE.test(opts.preferred) ? opts.preferred : null;
  if (preferred && scopes.includes(preferred)) return { kind: 'use', scope: preferred };
  const ns = scopes.filter((s) => s.startsWith('ns-'));
  if (ns.length === 1) return { kind: 'use', scope: ns[0] };
  if (ns.length > 1) return { kind: 'choose', scopes: ns };
  return preferred ? { kind: 'use', scope: preferred } : { kind: 'waiting' };
}
