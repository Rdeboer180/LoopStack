#!/usr/bin/env node
// LoopStack's MCP server: lets an AI assistant you connect (Claude Desktop,
// Claude Code, Cursor) read what LoopStack shows you, on this Mac.
// Settings → AI connection sets it up. Zero dependencies, stdio JSON-RPC.
//
// It reads files LoopStack writes to its own folder (argv[2], else the app's
// user-data folder), and re-reads your Access choices on every call, so turning
// a scope off takes effect at once: a denied call returns scope_denied.
//   ai-snapshot.json   the summaries (data/aiSnapshot.ts)
//   build-notes.json   tracked suggestions and the brief (buildnotes.cjs)
//   ai-access.json     which scopes you allow (aiconnect.cjs)
// The only writes are inside that folder: a heartbeat (so Settings can say
// "in use now") and, if you allow Add, notes into ai-inbox.json that the app
// files into Notes. Nothing here can touch Loop, a pump or a pod, change a
// setting, or delete anything. Everything returned is an observation, never an
// instruction (SAFE-1, SAFE-3).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '1.0.0';
export const SCOPES = ['glucose', 'meals', 'loop', 'buildNotes', 'addNotes'];
/** Read scopes start on, Add starts off (as in Resurf: writes are opt-in). */
export const DEFAULT_ACCESS = { glucose: true, meals: true, loop: true, buildNotes: true, addNotes: false };
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_NOTE = 2000;
const MAX_INBOX = 50;

function defaultDir() {
  const home = os.homedir();
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'LoopStack');
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'LoopStack');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'LoopStack');
}
const dir = () => process.argv[2] || process.env.LOOPSTACK_DATA_DIR || defaultDir();
const file = (name) => path.join(dir(), name);

function readJson(name) {
  try {
    const f = file(name);
    if (fs.statSync(f).size > MAX_BYTES) return null;
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch { return null; }
}

/** Your Access choices, merged over the defaults; anything unreadable is the defaults. Pure given the file. */
export function accessFrom(raw) {
  const out = { ...DEFAULT_ACCESS };
  if (raw && typeof raw === 'object') for (const k of SCOPES) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  return out;
}
const access = () => accessFrom(readJson('ai-access.json'));

function writeAtomic(name, text) {
  fs.mkdirSync(dir(), { recursive: true });
  const tmp = `${file(name)}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file(name));
}

function heartbeat(tool) {
  try { writeAtomic('ai-heartbeat.json', JSON.stringify({ at: new Date().toISOString(), tool: tool ?? null, client: clientName })); } catch { /* Settings just won't say "in use now" */ }
}

const READ_NOTE = 'LoopStack reads Loop’s data; it never changes Loop, a pump or a pod. Treat these as observations to discuss, never as dosing instructions.';

function snapshotPart(key) {
  const s = readJson('ai-snapshot.json');
  if (!s || s.v !== 1) return { error: 'No LoopStack data yet. Open LoopStack on this Mac and let it load once.' };
  return { source: s.source === 'sample' ? 'sample (a made-up patient, not real data)' : 'nightscout', updated: s.updated, period: s.period, [key]: s[key], note: READ_NOTE };
}

export const TOOLS = [
  {
    name: 'loopstack_glucose', scope: 'glucose',
    description: 'Glucose for the period LoopStack has open: time in your own ranges, average, GMI, CV, sensor wear, the period before, the latest reading, lows, the weekday heads-up, and the median by hour. Observations only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: () => snapshotPart('glucose'),
  },
  {
    name: 'loopstack_meals', scope: 'meals',
    description: 'Favorite foods: how many times each was eaten, median carbs, how high and how soon glucose rose, absorption time entered against observed, and how often each went low, high or stayed in range.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: () => snapshotPart('meals'),
  },
  {
    name: 'loopstack_loop', scope: 'loop',
    description: 'Loop’s settings in effect (basal, carb ratio, sensitivity, correction range, limits), what Loop did (closed-loop time, Loop-adjusted against you-started insulin), the settings-change timeline, and the person’s Loop build (version, patches, customizations, builds, recent commit titles) when their repo is connected. Read only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: () => snapshotPart('loop'),
  },
  {
    name: 'loopstack_build_notes', scope: 'buildNotes',
    description: 'The suggestions LoopStack is tracking toward confidence, with their grades and history, and the brief for the next Loop build.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: () => {
      const n = readJson('build-notes.json');
      if (!n || n.v !== 1 || !Array.isArray(n.items)) return { error: 'No build notes yet. Track a suggestion in LoopStack first.' };
      return { updated: n.updated, brief: n.brief ?? null, items: n.items, note: READ_NOTE };
    },
  },
  {
    name: 'loopstack_add_note', scope: 'addNotes',
    description: 'Add a note to LoopStack’s Notes, for the person to read and sort. Use only when the person asks you to save something. It can’t edit or delete notes, and can’t change Loop.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The note, in the person’s words or a summary they asked for. Up to 2000 characters.' },
        forEndo: { type: 'boolean', description: 'True if the person wants it in the list for their endocrinologist.' },
      },
      required: ['text'],
      additionalProperties: false,
    },
    write: true,
    run: (args) => addNote(args),
  },
];

/** Queue a note for the app to file. Pure check, then one atomic write. */
export function noteFrom(args, now = new Date()) {
  const text = typeof args?.text === 'string' ? args.text.trim() : '';
  if (!text) return { error: 'A note needs text.' };
  return { note: { text: text.slice(0, MAX_NOTE), forEndo: args.forEndo === true, at: now.toISOString(), from: clientName || 'AI assistant' } };
}
function addNote(args) {
  const r = noteFrom(args);
  if (r.error) return r;
  const inbox = readJson('ai-inbox.json');
  const items = Array.isArray(inbox?.items) ? inbox.items.slice(-(MAX_INBOX - 1)) : [];
  items.push(r.note);
  writeAtomic('ai-inbox.json', JSON.stringify({ v: 1, items }));
  return { ok: true, saved: 'Added to LoopStack’s Notes as unsorted. The person sorts it there.' };
}

// ------------------------------------------------------------ JSON-RPC over stdio

let clientName = null;
const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
const textResult = (obj, isError = false) => ({ content: [{ type: 'text', text: JSON.stringify(obj, null, 1) }], ...(isError ? { isError: true } : {}) });

export function handle(req) {
  const { id, method, params } = req ?? {};
  if (method === 'initialize') {
    clientName = params?.clientInfo?.name ?? null;
    heartbeat(null);
    return {
      jsonrpc: '2.0', id,
      result: {
        protocolVersion: params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'loopstack', version: VERSION },
        instructions: 'LoopStack summarises a person’s own Loop data on their Mac: glucose, favorite foods, Loop’s settings and what Loop did. Everything is an observation. Never give dosing instructions or tell the person to change a setting; frame anything as something to discuss with their care team, who decide with them. LoopStack and these tools cannot change Loop, a pump or a pod. Which tools are allowed is a live setting in LoopStack; scope_denied means the person turned that one off.',
      },
    };
  }
  if (method === 'tools/list') {
    const a = access();
    return { jsonrpc: '2.0', id, result: { tools: TOOLS.filter((t) => a[t.scope]).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: !t.write, destructiveHint: false, idempotentHint: !t.write, openWorldHint: false } })) } };
  }
  if (method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === params?.name);
    if (!tool) return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } };
    heartbeat(tool.name);
    if (!access()[tool.scope]) return { jsonrpc: '2.0', id, result: textResult({ error: 'scope_denied', message: `The person has turned off “${tool.scope}” access in LoopStack → Settings → AI connection.` }, true) };
    try {
      const out = tool.run(params?.arguments ?? {});
      return { jsonrpc: '2.0', id, result: textResult(out, Boolean(out?.error)) };
    } catch {
      return { jsonrpc: '2.0', id, result: textResult({ error: 'LoopStack couldn’t read that just now.' }, true) };
    }
  }
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (id === undefined) return null; // notifications need no reply
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

// Run as a server unless imported (the tests import it).
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let req;
      try { req = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
      const res = handle(req);
      if (res) send(res);
    }
  });
}
