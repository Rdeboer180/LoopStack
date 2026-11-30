import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PortableItem } from '@/lib/tracking/transfer';
import { trackScope } from './scope';
import { pickScope, readTrackedFile, scopeOfFile, syncTracked, trackedFileName } from './trackedFile';

const item = (o: Partial<PortableItem> = {}): PortableItem => ({ id: 'isf', state: 'tracked', since: '2026-11-01', updated: '2026-11-05', history: [{ date: '2026-11-05', confidence: 'good', reading: 42 }], ...o });
const fileText = (scope: string, items: PortableItem[]) => JSON.stringify({ v: 1, scope, updated: '2026-11-20T10:00:00.000Z', items });
const NOW = new Date('2026-11-27T12:00:00Z');

// The Mac's own module, loaded with Electron stubbed out the way its node tests do.
function macSync() {
  const req = createRequire(import.meta.url);
  const M = req('module') as { _load: (r: string, ...a: unknown[]) => unknown };
  const o = M._load;
  M._load = (r: string, ...a: unknown[]) => (r === 'electron' ? { app: { getPath: () => os.tmpdir(), on() {} }, BrowserWindow: { getAllWindows: () => [] }, dialog: {}, ipcMain: { handle() {} } } : o(r, ...a));
  try {
    return req(path.resolve(__dirname, '../../../desktop/electron/foldersync.cjs')) as {
      syncFolder: (folder: string, scope: string, local: PortableItem[], now?: Date) => { ok: boolean; items?: PortableItem[]; changedLocal?: boolean; wrote?: boolean; error?: string };
      fileName: (scope: string) => string;
    };
  } finally { M._load = o; }
}

describe('scope', () => {
  it('matches the Mac for the same Nightscout site however it is typed', () => {
    const a = trackScope('nightscout', 'https://My.Site.example/');
    expect(a).toMatch(/^ns-[a-z0-9]+$/);
    expect(trackScope('nightscout', 'my.site.example')).toBe(a);
    expect(trackScope('nightscout', '')).toBe('ns');
    expect(trackScope('synthetic', 'https://a.example')).toBe('sample');
  });
});

describe('the tracked file', () => {
  it('names files the way the Mac does, and reads scopes back', () => {
    expect(trackedFileName('ns-abc')).toBe(macSync().fileName('ns-abc'));
    expect(scopeOfFile('loopstack-tracked-ns-abc.json')).toBe('ns-abc');
    expect(scopeOfFile('.loopstack-tracked-ns-abc.json.icloud')).toBeNull();
    expect(scopeOfFile('notes.json')).toBeNull();
  });

  it('reads missing, ok and unreadable, and never accepts another scope', () => {
    expect(readTrackedFile(null, 'ns-a').status).toBe('missing');
    expect(readTrackedFile(fileText('ns-a', [item()]), 'ns-a')).toMatchObject({ status: 'ok', items: [item()] });
    expect(readTrackedFile(fileText('ns-b', [item()]), 'ns-a').status).toBe('unreadable');
    expect(readTrackedFile('{nope', 'ns-a').status).toBe('unreadable');
    expect(readTrackedFile(JSON.stringify({ v: 2, scope: 'ns-a', items: [] }), 'ns-a').status).toBe('unreadable');
    expect(readTrackedFile('x'.repeat(900 * 1024 + 1), 'ns-a').status).toBe('unreadable');
  });

  it('never writes over a file it could not read', () => {
    expect(syncTracked([item()], { status: 'unreadable', items: [] }, 'ns-a', NOW).ok).toBe(false);
  });

  it('writes nothing when the folder already holds the same records', () => {
    const r = syncTracked([item()], readTrackedFile(fileText('ns-a', [item()]), 'ns-a'), 'ns-a', NOW);
    expect(r).toMatchObject({ ok: true, changedLocal: false, write: null });
  });

  it('learns from the folder and writes the merged records back', () => {
    const folder = [item({ id: 'carbRatio' }), item({ state: 'staged', updated: '2026-11-06', history: [{ date: '2026-11-06', confidence: 'limited', reading: 40 }] })];
    const r = syncTracked([item()], readTrackedFile(fileText('ns-a', folder), 'ns-a'), 'ns-a', NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r.changedLocal).toBe(true);
    const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
    expect(byId.isf.state).toBe('staged');
    expect(byId.isf.history.map((h) => h.date)).toEqual(['2026-11-05', '2026-11-06']);
    expect(JSON.parse(r.write!)).toMatchObject({ v: 1, scope: 'ns-a', updated: NOW.toISOString() });
  });

  it('gives the same records and file as the Mac for the same folder', () => {
    const cases: Array<{ local: PortableItem[]; folder: PortableItem[] | null }> = [
      { local: [item()], folder: null },
      { local: [item()], folder: [item()] },
      { local: [item(), item({ id: 'basal-07' })], folder: [item({ id: 'carbRatio' }), item({ state: 'built', builtAt: '2026-11-10', commit: 'abc123', updated: '2026-11-10' })] },
      { local: [item({ state: 'dismissed', updated: '2026-11-09' })], folder: [item({ state: 'staged', updated: '2026-11-08' })] },
    ];
    const mac = macSync();
    for (const c of cases) {
      const d = fs.mkdtempSync(path.join(os.tmpdir(), 'parity-'));
      const name = trackedFileName('ns-a');
      if (c.folder) fs.writeFileSync(path.join(d, name), fileText('ns-a', c.folder));
      const phone = syncTracked(c.local, readTrackedFile(c.folder ? fileText('ns-a', c.folder) : null, 'ns-a'), 'ns-a', NOW);
      const m = mac.syncFolder(d, 'ns-a', c.local, NOW);
      if (!phone.ok) throw new Error(phone.error);
      expect(m.ok).toBe(true);
      expect(phone.items).toEqual(m.items);
      expect(phone.changedLocal).toBe(m.changedLocal);
      expect(phone.write != null).toBe(m.wrote);
      if (phone.write) expect(phone.write).toBe(fs.readFileSync(path.join(d, name), 'utf8'));
    }
  });
});

describe('which file the phone follows', () => {
  const f = (...scopes: string[]) => scopes.map(trackedFileName);
  it('takes the file for its own Nightscout site', () => {
    expect(pickScope(f('ns-a', 'ns-b'), { preferred: 'ns-b' })).toEqual({ kind: 'use', scope: 'ns-b' });
  });
  it('follows the only Nightscout file when the phone has none of its own', () => {
    expect(pickScope(f('ns-a', 'sample'), { preferred: null })).toEqual({ kind: 'use', scope: 'ns-a' });
  });
  it('asks when there are several and nothing matches', () => {
    expect(pickScope(f('ns-a', 'ns-b'), { preferred: 'ns-c' })).toEqual({ kind: 'choose', scopes: ['ns-a', 'ns-b'] });
  });
  it('keeps the person’s pick, but never the sample patient', () => {
    expect(pickScope(f('ns-a', 'ns-b'), { chosen: 'ns-a', preferred: 'ns-b' })).toEqual({ kind: 'use', scope: 'ns-a' });
    expect(pickScope(f('sample'), { chosen: 'sample' })).toEqual({ kind: 'waiting' });
  });
  it('starts its own file when the folder is empty and it has a site, else waits', () => {
    expect(pickScope([], { preferred: 'ns-a' })).toEqual({ kind: 'use', scope: 'ns-a' });
    expect(pickScope([], { preferred: 'ns' })).toEqual({ kind: 'waiting' });
    expect(pickScope([], {})).toEqual({ kind: 'waiting' });
  });
});
