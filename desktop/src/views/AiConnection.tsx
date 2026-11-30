// Settings → AI connection (Nov 25): connect an AI assistant you already use to
// LoopStack, the way Resurf does. Pick the assistant, connect, check it's in use,
// copy a prompt to try, and choose what it may read. Access is live: the server
// re-reads it on every call. Nothing here, and nothing an assistant can do
// through it, changes Loop, a pump or a pod (SAFE-3); what it reads is
// observations, never instructions (SAFE-1).
import { useCallback, useEffect, useState } from 'react';
import { aiConnectBridge, type Access, type AiStatus, type AssistantId, type Scope } from '../data/aiConnect';
import { CopyButton, TileSelect, useAnnounce } from '../ui/kit';

const ASSISTANTS: { value: AssistantId; label: string }[] = [
  { value: 'claude-desktop', label: 'Claude Desktop' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'cursor', label: 'Cursor' },
];

const SCOPES: { id: Scope; title: string; detail: string }[] = [
  { id: 'glucose', title: 'Glucose and patterns', detail: 'Time in your ranges, averages, lows, the weekday heads-up, median by hour' },
  { id: 'meals', title: 'Favorite foods', detail: 'How each food went, absorption entered against observed' },
  { id: 'loop', title: 'Loop settings and what Loop did', detail: 'Settings in effect, Loop-adjusted against you-started, the changes timeline, your Loop build' },
  { id: 'buildNotes', title: 'Build notes', detail: 'Suggestions you’re tracking and the next-build brief' },
  { id: 'addNotes', title: 'Add notes', detail: 'Save a note into Notes when you ask it to' },
];

const PROMPT = 'Using LoopStack, what stands out in my last two weeks, and what would be worth raising with my care team? Observations only, please.';

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export function AiConnection() {
  const bridge = aiConnectBridge();
  const announce = useAnnounce();
  const [assistant, setAssistant] = useState<AssistantId>('claude-desktop');
  const [st, setSt] = useState<AiStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = (r: AiStatus | { ok: false; error: string }) => { if (r.ok) { setSt(r); setError(null); } else setError(r.error); };
  const check = useCallback(async (id: AssistantId, say = false) => {
    if (!bridge) return;
    setBusy(true);
    try {
      const r = await bridge.status(id);
      apply(r);
      if (say && r.ok) announce(r.state === 'connected' ? `Connected to ${r.label}${r.inUse ? ', in use now' : ''}.` : `${r.label} isn’t connected.`);
    } finally { setBusy(false); }
  }, [bridge, announce]);
  useEffect(() => { void check(assistant); }, [assistant, check]);

  if (!bridge) {
    return (
      <section className="panel stack-12" aria-labelledby="aiconn-h">
        <h2 id="aiconn-h" className="h3">AI connection</h2>
        <p className="small">Connecting an AI assistant needs the LoopStack app on your Mac.</p>
      </section>
    );
  }


  const run = async (f: () => Promise<AiStatus | { ok: false; error: string }>, done: (s: AiStatus) => string) => {
    setBusy(true); setNote(null);
    try { const r = await f(); apply(r); if (r.ok) { const m = done(r); setNote(m); announce(m); } } finally { setBusy(false); }
  };
  const setScope = async (id: Scope, on: boolean) => {
    if (!st) return;
    setSt({ ...st, access: { ...st.access, [id]: on } });
    const r = await bridge.setAccess({ [id]: on } as Partial<Access>);
    if (r.ok) setSt((s) => (s ? { ...s, access: r.access } : s)); else setError(r.error);
  };

  const connected = st?.state === 'connected';
  const chip = !st ? null
    : st.state === 'connected' ? <span className="ai-chip on">✓ Connected</span>
    : st.state === 'stale' ? <span className="ai-chip warn">Points at another copy</span>
    : st.state === 'unreadable' ? <span className="ai-chip warn">Config unreadable</span>
    : <span className="ai-chip">Not connected</span>;
  const use = !st ? '' : st.inUse ? 'In use now' : st.lastUsed ? `Last used ${ago(st.lastUsed)}${st.lastClient ? ` by ${st.lastClient}` : ''}` : connected ? 'Not used yet' : '';

  return (
    <section className="panel stack-16" aria-labelledby="aiconn-h">
      <div className="stack-4">
        <h2 id="aiconn-h" className="h3">AI connection</h2>
        <p className="small">Let an AI assistant you already use read what LoopStack shows you, on this Mac. You choose what it can read. It can’t change Loop, your pump or your settings.</p>
      </div>

      <ul className="ai-rows" aria-label="Connection">
        <li>
          <span className="strong">Assistant</span>
          <TileSelect<AssistantId> label="Assistant" value={assistant} options={ASSISTANTS} onChange={(v) => { setAssistant(v); setNote(null); }} />
        </li>
        <li>
          <span className="row wrap" style={{ gap: 12 }}>{chip}<span className="small">{use}</span></span>
          <span className="row" style={{ gap: 8 }}>
            {st && !connected && st.canWrite && <button type="button" className="cta glass-green" disabled={busy} onClick={() => void run(() => bridge.connect(assistant), (s) => `LoopStack added to ${s.label}. ${s.restart}`)}>Connect</button>}
            <button type="button" className="quiet-btn" disabled={busy} onClick={() => void check(assistant, true)}>Check</button>
          </span>
        </li>
        <li>
          <span className="strong">Try a prompt</span>
          <CopyButton text={PROMPT} copiedLabel="Prompt copied" />
        </li>
        <li className="ai-disclosure">
          <details>
            <summary><span className="strong">Manual setup</span></summary>
            {st && (
              <div className="stack-8">
                {assistant === 'claude-code'
                  ? <><p className="small">Run this in Terminal, then start a new Claude Code session.</p><pre className="ai-code">{st.manual.command}</pre><CopyButton text={st.manual.command} label="Copy command" copiedLabel="Command copied" /></>
                  : <><p className="small">Add this to {st.label}’s config at <code>{st.configPath}</code>, then {st.restart.charAt(0).toLowerCase() + st.restart.slice(1)}</p><pre className="ai-code">{st.manual.json}</pre><CopyButton text={st.manual.json} label="Copy config" copiedLabel="Config copied" /></>}
              </div>
            )}
          </details>
        </li>
      </ul>

      <div className="stack-8">
        <h3 className="label">Access</h3>
        <ul className="ai-rows" aria-label="What the assistant can read">
          {SCOPES.map((s) => {
            const on = st?.access[s.id] ?? false;
            return (
              <li key={s.id}>
                <span className="stack-4"><span className="strong">{s.title}</span><span className="caption">{s.detail}</span></span>
                <button type="button" role="switch" aria-checked={on} aria-label={`${s.title}: ${on ? 'on' : 'off'}`} className={`switch${on ? ' on' : ''}`} disabled={!st} onClick={() => void setScope(s.id, !on)}>
                  <span className="switch-knob" />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="caption">Assistants can’t change Loop, your pump or pod, or your settings, and can’t edit or delete notes. What they read are observations, never dosing advice. Changes here apply right away.</p>
      </div>

      <details className="ai-advanced">
        <summary><span className="strong">Advanced</span></summary>
        {st && (
          <div className="stack-8">
            <dl className="facts">
              <div><dt>LoopStack data for the assistant</dt><dd>{st.hasData ? 'Ready' : 'Not written yet: open your data once'}</dd></div>
              <div><dt>Folder</dt><dd><code>{st.dataDir}</code></dd></div>
              <div><dt>{st.label} config</dt><dd><code>{st.configPath}</code></dd></div>
            </dl>
            <p className="caption">What you allow is sent to the assistant you connect, and handled under its own privacy terms. Nothing else leaves this Mac. LoopStack backs up a config before it first changes it.</p>
            {st.state !== 'none' && st.canWrite && <button type="button" className="quiet-btn" disabled={busy} onClick={() => void run(() => bridge.disconnect(assistant), (s) => `LoopStack removed from ${s.label}. ${s.restart}`)}>Disconnect {st.label}</button>}
            {!st.serverExists && <p className="caption error">The server file isn’t next to this copy of LoopStack. Reinstall LoopStack.</p>}
          </div>
        )}
      </details>

      {error && <p className="caption error" role="alert">{error}</p>}
      <p className="caption" role="status">{note ?? ''}</p>
    </section>
  );
}
