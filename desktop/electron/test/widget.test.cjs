const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const M = require('module');
const o = M._load;
M._load = (r, ...a) => (r === 'electron' ? { ipcMain: { handle() {} } } : o(r, ...a));
const { cleanSnapshot, writeSnapshot, groupDir, FILE } = require('../widget.cjs');

const snap = (o = {}) => ({
  v: 1, writtenAt: 1_790_000_000_000, sample: false, units: 'mgdl', band: { low: 70, high: 180, urgentLow: 54 },
  glucose: { mgdl: 112, trend: '↘', trendLabel: 'falling slowly', at: 1_789_999_700_000 },
  points: [[1_789_999_400_000, 118], [1_789_999_700_000, 112]], activeInsulinU: 1.2, activeCarbsG: 22,
  tirToday: { inRangePct: 74, readings: 210 },
  siteDay: { currentDay: 3, verdict: 'Day 3 of your sites ran 14 points lower in range than day 2, across your last 10 sites.', sites: 10, buckets: [{ label: 'Day 1', pct: 86, readable: true }, { label: 'Day 4+', pct: null, readable: false }] },
  loopNow: { target: '100–110', sensitivity: 45, carbRatio: 10, basal: 0.9 },
  ...o,
});

test('a good snapshot passes through with only the fields the widget reads', () => {
  const out = cleanSnapshot({ ...snap(), token: 'secret', extra: { a: 1 } });
  assert.equal(out.v, 1);
  assert.equal(out.token, undefined);
  assert.equal(out.extra, undefined);
  assert.deepEqual(out.points, [[1_789_999_400_000, 118], [1_789_999_700_000, 112]]);
  assert.equal(out.siteDay.buckets[1].pct, null);
});

test('a wrong version, missing band or non-object is refused', () => {
  assert.equal(cleanSnapshot(null), null);
  assert.equal(cleanSnapshot(snap({ v: 2 })), null);
  assert.equal(cleanSnapshot(snap({ band: { low: 70 } })), null);
  assert.equal(cleanSnapshot(snap({ writtenAt: 'now' })), null);
});

test('bad points and values are dropped, not passed on', () => {
  const out = cleanSnapshot(snap({ points: [[1, 2], ['x', 3], [4], [5, NaN], [6, 7]], activeInsulinU: 'lots', glucose: { mgdl: 'x', at: 1 } }));
  assert.deepEqual(out.points, [[1, 2], [6, 7]]);
  assert.equal(out.activeInsulinU, null);
  assert.equal(out.glucose, null);
});

test('points are capped at the newest 300', () => {
  const many = Array.from({ length: 500 }, (_, i) => [i, 100]);
  const out = cleanSnapshot(snap({ points: many }));
  assert.equal(out.points.length, 300);
  assert.equal(out.points[0][0], 200);
});

test('it writes one file, loopstack-widget.json, in the group folder, and nothing else', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-'));
  const r = writeSnapshot(snap(), home);
  assert.equal(r.ok, true);
  assert.deepEqual(fs.readdirSync(groupDir(home)), [FILE]);
  const back = JSON.parse(fs.readFileSync(path.join(groupDir(home), FILE), 'utf8'));
  assert.equal(back.glucose.mgdl, 112);
});

test('a bad snapshot writes nothing', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'widget-'));
  assert.equal(writeSnapshot({ v: 9 }, home).ok, false);
  assert.equal(fs.existsSync(groupDir(home)), false);
});
