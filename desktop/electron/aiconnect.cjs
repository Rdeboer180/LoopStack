// AI connection (Settings → AI connection, Nov 25): connect an assistant you run
// (Claude Desktop, Claude Code, Cursor) to LoopStack's MCP server
// (mcp-server.mjs), the way Resurf does. This file:
//   - writes the summaries the server reads (ai-snapshot.json) and your Access
//     choices (ai-access.json) to this app's own folder;
//   - adds or removes LoopStack's entry in an assistant's config, only when you
//     press Connect or Disconnect, keeping a backup and never overwriting a
//     config it can't read;
//   - says whether it's connected and whether the assistant used it lately;
//   - hands notes an assistant added (ai-inbox.json) to the app's Notes.
// Nothing here talks to the network or touches Loop, a pump or a pod (SAFE-3).
const { app, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { writeAtomic } = require('./atomic.cjs');

const NAME = 'loopstack';
const SCOPES = ['glucose', 'meals', 'loop', 'buildNotes', 'addNotes'];
const DEFAULT_ACCESS = { glucose: true, meals: true, loop: true, buildNotes: true, addNotes: false };
const MAX_SNAPSHOT = 2 * 1024 * 1024;
/** A call within this long counts as "in use now". */
const IN_USE_MS = 10 * 60 * 1000;

const dataDir = () => app.getPath('userData');
const inData = (f) => path.join(dataDir(), f);
/** The server sits outside the app archive (asarUnpack), so an assistant can run it. */
const serverPath = () => (app.isPackaged
  ? path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'mcp-server.mjs')
  : path.join(__dirname, 'mcp-server.mjs'));

/** How an assistant starts the server: LoopStack's own binary running as Node, so no separate Node install is needed. */
function entry() {
  return { command: process.execPath, args: [serverPath(), dataDir()], env: { ELECTRON_RUN_AS_NODE: '1' } };
}

const ASSISTANTS = {
  'claude-desktop': { label: 'Claude Desktop', config: () => path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'), writes: true, restart: 'Quit and reopen Claude Desktop to pick it up.' },
  cursor: { label: 'Cursor', config: () => path.join(os.homedir(), '.cursor', 'mcp.json'), writes: true, restart: 'Reload Cursor to pick it up.' },
  // Claude Code keeps its user servers in a file the CLI rewrites while it runs, so LoopStack only reads it and gives you the command.
  'claude-code': { label: 'Claude Code', config: () => path.join(os.homedir(), '.claude.json'), writes: false, restart: 'Start a new Claude Code session to pick it up.' },
};

const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
/** The one-line command for Claude Code. Pure given the entry. */
function claudeCodeCommand(e = entry()) {
  return `claude mcp add --scope user ${NAME} --env ELECTRON_RUN_AS_NODE=1 -- ${[e.command, ...e.args].map(shq).join(' ')}`;
}

function readConfig(file) {
  if (!fs.existsSync(file)) return { ok: true, json: {}, existed: false };
  try {
    const text = fs.readFileSync(file, 'utf8');
    const json = text.trim() ? JSON.parse(text) : {};
    if (!json || typeof json !== 'object' || Array.isArray(json)) return { ok: false, error: 'That config isn’t a JSON object, so LoopStack left it alone.' };
    return { ok: true, json, existed: true };
  } catch {
    return { ok: false, error: 'That config has a JSON error, so LoopStack left it alone. Fix it or use Manual setup.' };
  }
}

/** The config with LoopStack's entry added (or removed). Pure. */
function withEntry(json, e) {
  const next = { ...json, mcpServers: { ...(json.mcpServers && typeof json.mcpServers === 'object' ? json.mcpServers : {}) } };
  if (e) next.mcpServers[NAME] = e; else delete next.mcpServers[NAME];
  return next;
}

/** Is our entry there, and does it point at this copy of LoopStack? Pure. */
function entryState(json, e = entry()) {
  const cur = json?.mcpServers?.[NAME];
  if (!cur) return 'none';
  const same = cur.command === e.command && Array.isArray(cur.args) && cur.args[0] === e.args[0];
  return same ? 'connected' : 'stale';
}

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
function access() {
  const raw = readJson(inData('ai-access.json'));
  const out = { ...DEFAULT_ACCESS };
  if (raw && typeof raw === 'object') for (const k of SCOPES) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  return out;
}

function status(id) {
  const a = ASSISTANTS[id];
  if (!a) return { ok: false, error: 'Unknown assistant.' };
  const cfg = readConfig(a.config());
  const state = cfg.ok ? entryState(cfg.json) : 'unreadable';
  const beat = readJson(inData('ai-heartbeat.json'));
  const at = beat?.at ? Date.parse(beat.at) : NaN;
  return {
    ok: true,
    assistant: id,
    label: a.label,
    state,
    canWrite: a.writes,
    configPath: a.config(),
    restart: a.restart,
    inUse: Number.isFinite(at) && Date.now() - at < IN_USE_MS,
    lastUsed: Number.isFinite(at) ? beat.at : null,
    lastClient: beat?.client ?? null,
    hasData: fs.existsSync(inData('ai-snapshot.json')),
    serverExists: fs.existsSync(serverPath()),
    manual: { json: JSON.stringify({ mcpServers: { [NAME]: entry() } }, null, 2), command: claudeCodeCommand() },
    access: access(),
    dataDir: dataDir(),
  };
}

function connect(id, on) {
  const a = ASSISTANTS[id];
  if (!a) return { ok: false, error: 'Unknown assistant.' };
  if (!a.writes) return { ok: false, error: `Use the command under Manual setup for ${a.label}.` };
  const file = a.config();
  const cfg = readConfig(file);
  if (!cfg.ok) return cfg;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // One backup of what was there before LoopStack first touched it.
    if (cfg.existed && !fs.existsSync(`${file}.loopstack-backup`)) fs.copyFileSync(file, `${file}.loopstack-backup`);
    writeAtomic(file, `${JSON.stringify(withEntry(cfg.json, on ? entry() : null), null, 2)}\n`);
    return status(id);
  } catch {
    return { ok: false, error: `Couldn’t write ${a.label}’s config.` };
  }
}

function register() {
  ipcMain.handle('aiconn:status', async (_e, id) => status(String(id)));
  ipcMain.handle('aiconn:connect', async (_e, id) => connect(String(id), true));
  ipcMain.handle('aiconn:disconnect', async (_e, id) => connect(String(id), false));
  ipcMain.handle('aiconn:access', async (_e, next) => {
    const cur = access();
    if (next && typeof next === 'object') for (const k of SCOPES) if (typeof next[k] === 'boolean') cur[k] = next[k];
    try { fs.mkdirSync(dataDir(), { recursive: true }); writeAtomic(inData('ai-access.json'), JSON.stringify(cur)); return { ok: true, access: cur }; }
    catch { return { ok: false, error: 'Couldn’t save that.' }; }
  });
  ipcMain.handle('aiconn:snapshot', async (_e, snap) => {
    if (!snap || typeof snap !== 'object' || snap.v !== 1) return { ok: false };
    const text = JSON.stringify(snap);
    if (Buffer.byteLength(text) > MAX_SNAPSHOT) return { ok: false };
    // The sample patient never overwrites your real data's snapshot.
    const prev = readJson(inData('ai-snapshot.json'));
    if (snap.source === 'sample' && prev && prev.source !== 'sample') return { ok: true, skipped: true };
    try { fs.mkdirSync(dataDir(), { recursive: true }); writeAtomic(inData('ai-snapshot.json'), text); return { ok: true }; }
    catch { return { ok: false }; }
  });
  // Notes an assistant added: handed over once, then the inbox is cleared.
  ipcMain.handle('aiconn:inbox', async () => {
    const f = inData('ai-inbox.json');
    const inbox = readJson(f);
    if (!inbox || !Array.isArray(inbox.items) || !inbox.items.length) return { ok: true, items: [] };
    try { writeAtomic(f, JSON.stringify({ v: 1, items: [] })); } catch { return { ok: true, items: [] }; }
    return { ok: true, items: inbox.items.filter((n) => n && typeof n.text === 'string').slice(0, 50) };
  });
}

module.exports = { register, withEntry, entryState, claudeCodeCommand, ASSISTANTS, DEFAULT_ACCESS };
