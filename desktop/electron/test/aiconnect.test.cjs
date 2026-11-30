const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const M = require('module');
const o = M._load;
M._load = (r, ...a) => (r === 'electron' ? { app: { getPath: () => os.tmpdir(), isPackaged: false }, ipcMain: { handle() {} } } : o(r, ...a));
const { withEntry, entryState, claudeCodeCommand, DEFAULT_ACCESS } = require('../aiconnect.cjs');

const E = { command: '/Apps/LoopStack.app/Contents/MacOS/LoopStack', args: ['/x/mcp-server.mjs', '/data'], env: { ELECTRON_RUN_AS_NODE: '1' } };

test('connect adds LoopStack beside the servers already there, and disconnect removes only it', () => {
  const before = { theme: 'dark', mcpServers: { other: { command: 'x' } } };
  const on = withEntry(before, E);
  assert.deepEqual(on.mcpServers.other, { command: 'x' });
  assert.equal(on.theme, 'dark');
  assert.deepEqual(on.mcpServers.loopstack, E);
  const off = withEntry(on, null);
  assert.deepEqual(off, before);
  assert.equal(before.mcpServers.loopstack, undefined, 'the original is never mutated');
});

test('says whether the entry points at this copy of LoopStack', () => {
  assert.equal(entryState({}, E), 'none');
  assert.equal(entryState(withEntry({}, E), E), 'connected');
  assert.equal(entryState(withEntry({}, { ...E, args: ['/old/mcp-server.mjs', '/data'] }), E), 'stale');
});

test('the Claude Code command quotes paths with spaces and quotes', () => {
  const cmd = claudeCodeCommand({ ...E, args: ["/Ryan's Folder/mcp-server.mjs", '/data dir'] });
  assert.match(cmd, /^claude mcp add --scope user loopstack --env ELECTRON_RUN_AS_NODE=1 -- /);
  assert.match(cmd, /'\/Ryan'\\''s Folder\/mcp-server.mjs'/);
  assert.match(cmd, /'\/data dir'/);
});

test('writes are opt-in: Add starts off, reads start on', () => {
  assert.equal(DEFAULT_ACCESS.addNotes, false);
  for (const k of ['glucose', 'meals', 'loop', 'buildNotes']) assert.equal(DEFAULT_ACCESS[k], true);
});

// The server, over real stdio, against a temp folder.
function rpc(dir, msgs) {
  const input = msgs.map((m, i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, ...m })).join('\n') + '\n';
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'mcp-server.mjs'), dir], { input, encoding: 'utf8' });
  return r.stdout.trim().split('\n').map((l) => JSON.parse(l));
}
const body = (res) => JSON.parse(res.result.content[0].text);

test('the server serves only allowed scopes, live, and says scope_denied otherwise', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-mcp-'));
  fs.writeFileSync(path.join(dir, 'ai-snapshot.json'), JSON.stringify({ v: 1, source: 'nightscout', updated: 'now', period: { label: 'Nov 10 – Nov 23', days: 14 }, glucose: { averageMgdl: 142 }, meals: {}, loop: {} }));
  let [, list, call] = rpc(dir, [{ method: 'initialize', params: {} }, { method: 'tools/list' }, { method: 'tools/call', params: { name: 'loopstack_glucose' } }]);
  assert.ok(list.result.tools.some((t) => t.name === 'loopstack_glucose'));
  assert.ok(!list.result.tools.some((t) => t.name === 'loopstack_add_note'), 'Add is off by default');
  assert.equal(body(call).glucose.averageMgdl, 142);
  assert.match(body(call).note, /never changes Loop/);
  fs.writeFileSync(path.join(dir, 'ai-access.json'), JSON.stringify({ glucose: false }));
  [, call] = rpc(dir, [{ method: 'initialize', params: {} }, { method: 'tools/call', params: { name: 'loopstack_glucose' } }]);
  assert.equal(body(call).error, 'scope_denied');
  assert.ok(fs.existsSync(path.join(dir, 'ai-heartbeat.json')), 'a call leaves a heartbeat for "in use now"');
});

test('Add notes, once allowed, queues a note for the app and nothing else', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-mcp-'));
  fs.writeFileSync(path.join(dir, 'ai-access.json'), JSON.stringify({ addNotes: true }));
  const [, empty, ok] = rpc(dir, [{ method: 'initialize', params: { clientInfo: { name: 'Claude' } } }, { method: 'tools/call', params: { name: 'loopstack_add_note', arguments: { text: '  ' } } }, { method: 'tools/call', params: { name: 'loopstack_add_note', arguments: { text: 'Ask about Friday afternoons', forEndo: true } } }]);
  assert.ok(empty.result.isError);
  assert.equal(body(ok).ok, true);
  const inbox = JSON.parse(fs.readFileSync(path.join(dir, 'ai-inbox.json'), 'utf8'));
  assert.equal(inbox.items.length, 1);
  assert.equal(inbox.items[0].text, 'Ask about Friday afternoons');
  assert.equal(inbox.items[0].forEndo, true);
  assert.equal(inbox.items[0].from, 'Claude');
});

test('no two main-process modules register the same channel (a clash stops the app from opening)', () => {
  const dir = path.join(__dirname, '..');
  const seen = new Map();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.cjs'))) {
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/ipcMain\.handle\('([^']+)'/g)) {
      assert.ok(!seen.has(m[1]), `'${m[1]}' is registered in both ${seen.get(m[1])} and ${f}`);
      seen.set(m[1], f);
    }
  }
});
