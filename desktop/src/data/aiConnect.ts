// The renderer's half of the AI connection (Settings → AI connection, Nov 25):
// keeps the snapshot an assistant reads current, and files notes an assistant
// added into Notes. The main process (electron/aiconnect.cjs) does the writing.
import { DATA, onDatasetChange } from './current';
import { buildAiSnapshot } from './aiSnapshot';
import { addAssistantNotes } from './notes';
import { repoSummary } from './ai';
import { githubBridge, loopBuildNow, onLoopBuild, type Commit } from './loopBuild';

export type AssistantId = 'claude-desktop' | 'claude-code' | 'cursor';
export type Scope = 'glucose' | 'meals' | 'loop' | 'buildNotes' | 'addNotes';
export type Access = Record<Scope, boolean>;
export interface AiStatus {
  ok: true; assistant: AssistantId; label: string; state: 'none' | 'connected' | 'stale' | 'unreadable'; canWrite: boolean;
  configPath: string; restart: string; inUse: boolean; lastUsed: string | null; lastClient: string | null; hasData: boolean; serverExists: boolean;
  manual: { json: string; command: string }; access: Access; dataDir: string;
}
type Fail = { ok: false; error: string };
export interface AiConnectBridge {
  status: (id: AssistantId) => Promise<AiStatus | Fail>;
  connect: (id: AssistantId) => Promise<AiStatus | Fail>;
  disconnect: (id: AssistantId) => Promise<AiStatus | Fail>;
  setAccess: (next: Partial<Access>) => Promise<{ ok: true; access: Access } | Fail>;
  saveSnapshot: (snap: unknown) => Promise<{ ok: boolean }>;
  takeInbox: () => Promise<{ ok: true; items: { text: string; forEndo?: boolean; at?: string; from?: string | null }[] }>;
}
export const aiConnectBridge = (): AiConnectBridge | null => (window.loopstack as { aiConnect?: AiConnectBridge } | undefined)?.aiConnect ?? null;

/** Notes an assistant added, filed into Notes. Returns how many. */
export async function collectAssistantNotes(): Promise<number> {
  const b = aiConnectBridge();
  if (!b) return 0;
  try {
    const r = await b.takeInbox();
    return r.ok ? addAssistantNotes(r.items, DATA.PERIOD.label, DATA.source === 'nightscout' ? 'nightscout' : 'synthetic') : 0;
  } catch { return 0; }
}

/** Startup: write the snapshot now and whenever the data is read again; pick up assistant notes on focus and each minute. */
export function bootAiConnect(): void {
  const b = aiConnectBridge();
  if (!b) return;
  let commits: Commit[] = [];
  const save = () => { try { void b.saveSnapshot(buildAiSnapshot(DATA, new Date(), repoSummary(loopBuildNow(), commits))).catch(() => undefined); } catch { /* the assistant reads the last good one */ } };
  save();
  onDatasetChange(save);
  onLoopBuild(save);
  // Recent commit titles, once at launch when your Loop repo is connected.
  const gh = githubBridge();
  if (gh) void gh.config().then(async (c) => { if (!c.connected) return; const r = await gh.commits(); if (r.ok) { commits = r.commits; save(); } }).catch(() => undefined);
  void collectAssistantNotes();
  window.addEventListener('focus', () => { void collectAssistantNotes(); });
  window.setInterval(() => { void collectAssistantNotes(); }, 60_000);
}
