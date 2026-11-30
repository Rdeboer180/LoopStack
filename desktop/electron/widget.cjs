// The widget's data: a small JSON snapshot in the shared App Group folder that
// the native WidgetKit extension (widget/Shared) reads. The page builds it from
// the data it already shows (src/desktop widgetSnapshot.ts); this checks its
// shape and writes it. It reads nothing from Loop or Nightscout itself, and
// nothing here writes to a pump, pod, CGM or Loop (SAFE-3). macOS only.
const { ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { writeAtomic } = require('./atomic.cjs');

const GROUP = 'L48NRSTM9T.group.com.ryandeboer.loopstack';
const FILE = 'loopstack-widget.json';
const MAX_POINTS = 300;
const MAX_BYTES = 200 * 1024;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v, max = 400) => (typeof v === 'string' ? v.slice(0, max) : null);

/** Rebuild the snapshot from only the fields the widget reads. Anything else is dropped; a bad shape is null. */
function cleanSnapshot(s) {
  if (!s || typeof s !== 'object' || s.v !== 1) return null;
  const band = s.band && num(s.band.low) != null && num(s.band.high) != null && num(s.band.urgentLow) != null ? { low: s.band.low, high: s.band.high, urgentLow: s.band.urgentLow } : null;
  if (!band || num(s.writtenAt) == null) return null;
  const g = s.glucose;
  const glucose = g && num(g.mgdl) != null && num(g.at) != null ? { mgdl: g.mgdl, trend: str(g.trend, 4) ?? '', trendLabel: str(g.trendLabel, 40) ?? '', at: g.at } : null;
  const points = (Array.isArray(s.points) ? s.points : []).filter((p) => Array.isArray(p) && num(p[0]) != null && num(p[1]) != null).slice(-MAX_POINTS).map((p) => [p[0], p[1]]);
  const tir = s.tirToday && num(s.tirToday.inRangePct) != null ? { inRangePct: s.tirToday.inRangePct, readings: num(s.tirToday.readings) ?? 0 } : null;
  const sd = s.siteDay && str(s.siteDay.verdict) != null ? {
    currentDay: num(s.siteDay.currentDay),
    verdict: str(s.siteDay.verdict),
    sites: num(s.siteDay.sites) ?? 0,
    buckets: (Array.isArray(s.siteDay.buckets) ? s.siteDay.buckets : []).slice(0, 4).map((b) => ({ label: str(b?.label, 12) ?? '', pct: num(b?.pct), readable: b?.readable === true })),
  } : null;
  const ln = s.loopNow ? { target: str(s.loopNow.target, 24), sensitivity: num(s.loopNow.sensitivity), carbRatio: num(s.loopNow.carbRatio), basal: num(s.loopNow.basal) } : null;
  return {
    v: 1, writtenAt: s.writtenAt, sample: s.sample === true, units: s.units === 'mmol' ? 'mmol' : 'mgdl', band, glucose, points,
    activeInsulinU: num(s.activeInsulinU), activeCarbsG: num(s.activeCarbsG), tirToday: tir, siteDay: sd, loopNow: ln,
  };
}

const groupDir = (home = os.homedir()) => path.join(home, 'Library', 'Group Containers', GROUP);

/** Write the cleaned snapshot. Returns { ok } or { ok:false, error }. */
function writeSnapshot(raw, home = os.homedir()) {
  const snap = cleanSnapshot(raw);
  if (!snap) return { ok: false, error: 'The widget snapshot was not in the expected shape.' };
  const text = JSON.stringify(snap);
  if (Buffer.byteLength(text) > MAX_BYTES) return { ok: false, error: 'The widget snapshot was too large.' };
  try {
    const dir = groupDir(home);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeAtomic(path.join(dir, FILE), text, 0o600);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not write the widget snapshot.' };
  }
}

/** Is the widget extension inside this app? Dev runs have none. */
function status() {
  if (process.platform !== 'darwin') return { available: false, installed: false };
  const appex = path.join(process.resourcesPath || '', '..', 'PlugIns', 'LoopStackWidget.appex');
  return { available: true, installed: fs.existsSync(appex) };
}

function register() {
  ipcMain.handle('widget:write', (_e, snap) => (process.platform === 'darwin' ? writeSnapshot(snap) : { ok: false, error: 'Widgets are for the Mac app.' }));
  ipcMain.handle('widget:status', () => status());
}

module.exports = { register, cleanSnapshot, writeSnapshot, groupDir, status, GROUP, FILE };
