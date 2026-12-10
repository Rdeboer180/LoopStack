// Suggestions (PRODUCT.md SAFE-5a): what LoopStack's own readings point at,
// split into paths: Meal patterns (favorite foods), Settings (therapy
// settings) and Profiles (Loop presets, not read yet). Track one to watch it build
// confidence; once it's Readable, within a 20% step and not a safety limit,
// it can go into your next build, where it arrives in Loop as a proposal you
// confirm. The Ready list exports a Claude-ready brief or opens Build in
// Ask & build. Copy states readings, never instructions (SAFE-1).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DATA, MEALS, PERIOD, SUGGESTIONS } from '../data/current';
import { USABLE_N } from '../data/derive';
import { CONFIDENCE_LABEL, eligibleForBuild, fmtValue, foodId, readingLine, stepOf, type Suggestion, type SuggestionKind } from '../data/suggestions';
import { badgeNow, markSuggestionsSeen, toPortable, useTracked, type Tracked } from '../data/tracked';
import { encodeTransfer, parseTransfer } from '@/lib/tracking/transfer';
import { openNextBuild } from '../data/intent';
import { nextBuildBridge, briefFor } from '../data/nextBuild';
import { SUGG_PATHS, type Go, type SuggPath } from '../nav';
import { defaultPath, differs, live } from '../data/suggPaths';
import { CopyButton, ICheck, IChevron, IMeal, IPlus, IPresets, ISettings, Reveal, Segmented, useAnnounce } from '../ui/kit';

/** The confidence grade as the shared flag family: Readable green, Caveated amber, not enough data muted. */
const CONF_FLAG = { good: 'on', limited: 'dose', unusable: 'muted' } as const;

type Tab = 'building' | 'ready';

/** The badge counts as they were when the view opened, before it marks everything seen. */
const badgeSnapshot = () => badgeNow(SUGGESTIONS.map((s) => ({ id: s.id, ready: eligibleForBuild(s).ok })));

const KIND: Record<Exclude<SuggPath, 'profiles'>, SuggestionKind> = { meals: 'food', settings: 'setting' };
const PATH_ICON: Record<SuggPath, ReactNode> = { meals: <IMeal />, settings: <ISettings />, profiles: <IPresets /> };
const PATH_NAME: Record<SuggPath, string> = { meals: 'Meal patterns', settings: 'Settings', profiles: 'Profiles' };

/** The three paths, in the top bar: each names where it comes from and what's in it, so the two kinds of reading never blur. */
function PathSwitcher({ path, go, tracked }: { path: SuggPath; go: Go; tracked: Record<string, Tracked> }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSlot(document.getElementById('topbar-paths')); }, []);
  const v = SUGGESTIONS.filter(live(tracked));
  const foods = v.filter((s) => s.kind === 'food');
  const foodReady = foods.filter((s) => eligibleForBuild(s).ok).length;
  const settingsOff = v.filter((s) => s.kind === 'setting' && differs(s)).length;
  const sub: Record<SuggPath, string> = {
    meals: foods.length ? `${foodReady} ready · ${foods.length - foodReady} building` : 'Nothing to read yet',
    settings: settingsOff ? `${settingsOff} differ from file` : 'All read as on file',
    profiles: 'Not read yet',
  };
  const bar = (
    <div role="group" aria-label="Suggestion paths" className="sugg-paths glass">
      {SUGG_PATHS.map((k) => (
        <button key={k} type="button" aria-pressed={k === path} className={k === 'settings' && settingsOff ? 'attn' : undefined} onClick={() => go({ path: k }, { replace: true })}>
          <span className="sugg-path-icon" aria-hidden="true">{PATH_ICON[k]}</span>
          <span className="sugg-path-text"><span className="sugg-path-name">{PATH_NAME[k]}</span><span className="sugg-path-sub">{k === 'settings' && settingsOff > 0 && <span className="sugg-path-dot" aria-hidden="true" />}{sub[k]}</span></span>
        </button>
      ))}
    </div>
  );
  return slot ? createPortal(bar, slot) : bar;
}

export function Suggestions({ go, path }: { go: Go; path?: SuggPath }) {
  const t = useTracked();
  const today = DATA.today;
  // Chosen once per visit when the link names no path, so tracking a card never moves you to another path.
  const [fallback] = useState(() => defaultPath(SUGGESTIONS, t.all));
  const open = path ?? fallback;

  // Each visit records today's grade for everything you track: the confidence history.
  useEffect(() => {
    t.record(today, SUGGESTIONS.map((s) => ({ id: s.id, confidence: s.confidence, reading: s.reading })));
    // Something staged that no longer passes the gate goes back to tracking, so the next build never lists more than it builds.
    for (const s of SUGGESTIONS) if (t.all[s.id]?.state === 'staged' && !eligibleForBuild(s).ok) t.unstage(s.id, today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
  // Opening Suggestions clears the nav badge: everything here is seen, and every ready tracked reading announced.
  const [arrived] = useState(() => badgeSnapshot());
  // While you're here, anything you track or that turns ready counts as seen too (it only writes when something changed).
  useEffect(() => { markSuggestionsSeen(SUGGESTIONS.map((s) => ({ id: s.id, ready: eligibleForBuild(s).ok }))); });

  return (
    <div className="suggestions stack-16">
      <PathSwitcher path={open} go={go} tracked={t.all} />
      {(arrived.fresh > 0 || arrived.reached > 0) && <p className="caption" role="status">{[arrived.fresh ? `${arrived.fresh} new since your last visit` : '', arrived.reached ? `${arrived.reached} tracked ${arrived.reached === 1 ? 'reading' : 'readings'} reached confidence` : ''].filter(Boolean).join(' · ')}</p>}
      {open === 'profiles' ? <Profiles /> : <PathView key={open} path={open} go={go} t={t} />}
    </div>
  );
}

const RANGE = () => `${PERIOD.label}, ${PERIOD.days} days, ${USABLE_N} usable`;

/** Presets aren't read yet: say what this path will hold, and that it stays observation only. */
function Profiles() {
  return (
    <section className="panel stack-12" aria-labelledby="sugg-h">
      <div className="row" style={{ alignItems: 'center', gap: 12 }}>
        <span className="sugg-path-badge" aria-hidden="true"><IPresets /></span>
        <h2 id="sugg-h" className="title">How your Loop presets have gone</h2>
      </div>
      <p className="small">This path is for your presets (Workout, Pre-meal and your own): how often each was on, and where glucose went while it was. LoopStack doesn’t read presets from Nightscout yet, so there’s nothing here.</p>
      <p className="caption">Observations only. Presets stay in Loop’s own settings and never go into a build: only settings and favorite foods can.</p>
    </section>
  );
}

function PathView({ path, go, t }: { path: Exclude<SuggPath, 'profiles'>; go: Go; t: ReturnType<typeof useTracked> }) {
  const announce = useAnnounce();
  const today = DATA.today;
  const kind = KIND[path];
  const pool = SUGGESTIONS.filter((s) => s.kind === kind);
  // Open on Ready when anything here is ready: those are the readings you can act on (UX pass, Nov 25).
  const [tab, setTab] = useState<Tab>(() => (pool.some((s) => eligibleForBuild(s).ok && live(t.all)(s)) ? 'ready' : 'building'));

  const visible = pool.filter(live(t.all));
  // Settings read largest step first: the furthest from what's on file leads.
  const byStep = (a: Suggestion, b: Suggestion) => (stepOf(b) ?? -1) - (stepOf(a) ?? -1) || a.label.localeCompare(b.label);
  // Ready is every reading that can go into a build, tracked or not, so a click never moves a card between tabs.
  const ready = visible.filter((s) => eligibleForBuild(s).ok).sort(kind === 'setting' ? byStep : () => 0);
  // Readable first, then Caveated; readings with too little data fold into one group so they don't bury the rest.
  const RANK = { good: 0, limited: 1, unusable: 2 } as const;
  const building = visible.filter((s) => !ready.includes(s)).sort((a, b) => RANK[a.confidence] - RANK[b.confidence] || (kind === 'setting' ? byStep(a, b) : a.label.localeCompare(b.label)));
  const collecting = building.filter((s) => s.confidence === 'unusable' && !t.all[s.id]);
  const shown = building.filter((s) => !collecting.includes(s));
  // The next build holds both paths, so its count and actions cover everything staged.
  const stagedAll = SUGGESTIONS.filter((s) => t.all[s.id]?.state === 'staged' && eligibleForBuild(s).ok);
  const dismissed = pool.filter((s) => t.all[s.id]?.state === 'dismissed');
  // Foods tracked from Favorite foods that have no reading to suggest yet.
  const watched = path === 'meals' ? MEALS.groups.filter((g) => { const id = foodId(g.name); return t.all[id] && t.all[id].state !== 'dismissed' && t.all[id].state !== 'built' && !SUGGESTIONS.some((x) => x.id === id); }) : [];
  const whose = DATA.source === 'synthetic' ? 'the sample patient’s' : 'your';

  return (
    <>
      <section className="panel stack-12" aria-labelledby="sugg-h">
        <div className="row between wrap">
          <div className="row" style={{ alignItems: 'center', gap: 12 }}>
            <span className={`sugg-path-badge${path === 'settings' ? ' attn' : ''}`} aria-hidden="true">{PATH_ICON[path]}</span>
            <h2 id="sugg-h" className="title">{path === 'meals' ? 'How your favorite foods absorb' : 'Where your readings and what’s on file differ'}</h2>
          </div>
          <Segmented label="Show" items={[{ value: 'building', label: `Building confidence · ${shown.length}` }, { value: 'ready', label: `Ready · ${ready.length}` }]} value={tab} onChange={setTab} />
        </div>
        <p className="small">{path === 'meals'
          ? `From the meal ledger: each favorite’s observed done-time against the absorption it’s entered with, from ${whose} Nightscout history. A reading that’s Readable and within a 20% step can go into your next build, where it updates the favorite’s absorption time in Loop.`
          : `Basal, carb ratio and sensitivity from the Tuning engine, read from ${whose} Nightscout history, largest step first. A reading that’s Readable, within a 20% step and not a safety limit can go into your next build, where Loop shows it as a proposal you confirm in Loop’s own settings.`}</p>
        <p className="caption">{RANGE()}{DATA.source === 'synthetic' ? ' · sample suggestions for the synthetic patient' : ''}</p>
      </section>

      {tab === 'building' ? (
        <>
          {shown.length
            ? <ul className="sugg-list">{shown.map((s) => <Card key={s.id} s={s} tracked={t.all[s.id] ?? null} t={t} today={today} announce={announce} />)}</ul>
            : <section className="panel"><p className="small">{collecting.length ? 'Nothing readable yet. Everything below is still collecting data.' : 'Nothing building right now. Readings that can go into a build are under Ready.'}</p></section>}
          {watched.length > 0 && (
            <section className="panel stack-8" aria-labelledby="watched-h">
              <div className="row between wrap">
                <h3 id="watched-h" className="h3">Foods you’re watching · {watched.length}</h3>
                <button type="button" className="text-btn" onClick={() => go({ view: 'dashboard', tile: 'meals' })}>Open Favorite foods</button>
              </div>
              <p className="caption">Tracked from Favorite foods. Nothing to suggest yet: each shows here as a reading once its meals point to a different absorption time.</p>
              <ul className="collecting-list">
                {watched.map((g) => (
                  <li key={g.name}>
                    <div className="stack-4" style={{ minWidth: 0 }}><span className="small strong">{g.name}</span><span className="caption">{g.n} times in {MEALS.days} days</span></div>
                    <button type="button" className="track-btn glass on" aria-pressed="true" aria-label={`Watching ${g.name}. Press to stop`} onClick={() => { t.forget(foodId(g.name)); announce(`Stopped watching ${g.name}.`); }}>Watching</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {collecting.length > 0 && (
            <details className="panel sugg-collecting">
              <summary><span className="strong">Still collecting data · {collecting.length}</span><span className="caption">Too few clean readings to read yet. Track one to watch it.</span></summary>
              <ul className="collecting-list">
                {collecting.map((s) => (
                  <li key={s.id}>
                    <div className="stack-4" style={{ minWidth: 0 }}><span className="small strong">{s.label}</span><span className="caption">{s.evidence}</span></div>
                    <button type="button" className="track-btn glass" onClick={() => t.track(s.id, today, { date: today, confidence: s.confidence, reading: s.reading })}><IPlus />Track</button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      ) : (
        <>
          <section className="panel stack-12 ready-bar" aria-labelledby="ready-h">
            <div className="row between wrap">
              <div className="stack-4">
                <h3 id="ready-h" className="h3">Ready to act on</h3>
                <span className="caption">{ready.length} {path === 'meals' ? (ready.length === 1 ? 'food has' : 'foods have') : (ready.length === 1 ? 'setting has' : 'settings have')} reached confidence · {stagedAll.length} in your next build</span>
              </div>
              <ReadyActions staged={stagedAll} tracked={t.all} go={go} announce={announce} />
            </div>
          </section>
          {ready.length
            ? <ul className="sugg-list">{ready.map((s) => <Card key={s.id} s={s} tracked={t.all[s.id] ?? null} t={t} today={today} announce={announce} />)}</ul>
            : <section className="panel"><p className="small">Nothing ready yet. Track a reading under Building confidence; it lands here once it’s Readable and within a 20% step.</p></section>}
          <section className="panel"><ShareData tracked={t.all} announce={announce} /></section>
        </>
      )}

      {dismissed.length > 0 && (
        <details className="panel sugg-hidden">
          <summary className="caption">{dismissed.length} hidden</summary>
          <ul className="stack-4">{dismissed.map((s) => <li key={s.id} className="row between"><span className="small">{s.label}</span><button type="button" className="text-btn" onClick={() => t.forget(s.id)}>Show again</button></li>)}</ul>
        </details>
      )}
    </>
  );
}

/** Each path's own evidence picture. Settings: a ring on file, a dot at the reading, on a ±30% scale. Foods: the absorption entered (dashed) and the observed done-time (bar). */
export function EvidencePic({ s }: { s: Suggestion }) {
  if (s.reading == null || !(s.current > 0)) return null;
  const clamp = (x: number) => Math.min(97, Math.max(3, x));
  if (s.kind === 'setting') {
    const b = clamp(50 + ((s.reading - s.current) / s.current / 0.3) * 50);
    return (
      <div className="sugg-pic" role="img" aria-label={`On file ${fmtValue(s, s.current)}, reading ${fmtValue(s, s.reading)}`}>
        <div className="sugg-pic-track"><span className="sugg-pic-line" /><span className="sugg-pic-ring" style={{ left: '50%' }} /><span className="sugg-pic-dot" style={{ left: `${b}%` }} /></div>
        <div className="sugg-pic-legend caption"><span>ring: on file</span><span>dot: reading</span></div>
      </div>
    );
  }
  const max = Math.max(s.current, s.reading) * 1.3;
  return (
    <div className="sugg-pic" role="img" aria-label={`Entered as ${fmtValue(s, s.current)}, meals finish nearer ${fmtValue(s, s.reading)}`}>
      <div className="sugg-pic-time"><span className="sugg-pic-entered" style={{ width: `${(s.current / max) * 100}%` }} /><span className="sugg-pic-observed" style={{ left: `${(s.reading / max) * 100}%` }} /></div>
      <div className="sugg-pic-legend caption"><span>dashed: entered</span><span>bar: observed</span></div>
    </div>
  );
}

function Card({ s, tracked, t, today, announce }: { s: Suggestion; tracked: Tracked | null; t: ReturnType<typeof useTracked>; today: string; announce: (m: string) => void }) {
  const [confirmStop, setConfirmStop] = useState(false);
  useEffect(() => { if (!confirmStop) return; const id = window.setTimeout(() => setConfirmStop(false), 4000); return () => window.clearTimeout(id); }, [confirmStop]);
  const [open, setOpen] = useState(false);
  const gate = eligibleForBuild(s);
  const first = { date: today, confidence: s.confidence, reading: s.reading };
  const isStaged = tracked?.state === 'staged' && gate.ok;
  // A Readable reading leaves Building for Ready as soon as it's tracked: say so, since the card moves.
  const track = () => { t.track(s.id, today, first); announce(`Tracking ${s.label}.`); };
  const stage = () => { t.stage(s.id, today, first); announce(`${s.label} added to your next build. It’s under Ready.`); };
  const stop = () => {
    // Stopping clears the confidence history, so a second click confirms when there's history or it's in the next build.
    if (!confirmStop && ((tracked?.history.length ?? 0) > 1 || tracked?.state === 'staged')) { setConfirmStop(true); return; }
    t.forget(s.id); setConfirmStop(false); announce(`Stopped tracking ${s.label}.`);
  };
  const step = stepOf(s);
  return (
    <li className={`sugg-card panel${isStaged ? ' staged' : ''}`}>
      <div className="sugg-head">
        <div className="stack-4" style={{ minWidth: 0 }}>
          <span className="row wrap" style={{ alignItems: 'center' }}>
            <span className="strong">{s.label}</span>
            <span className={`flag ${CONF_FLAG[s.confidence]}`}>{CONFIDENCE_LABEL[s.confidence]}</span>
                      </span>
          <span className="small ink">{s.kind === 'food' && s.reading != null ? `Entered as ${fmtValue(s, s.current)}. Meals finish nearer ${fmtValue(s, s.reading)} (${Math.round((stepOf(s) ?? 0) * 100)}% ${s.reading > s.current ? 'longer' : 'shorter'}).` : readingLine(s)}</span>
          <span className="caption">{s.evidence}</span>
        </div>
        <EvidencePic s={s} />
        <div className="sugg-actions">
          {!tracked
            ? <button type="button" className="track-btn glass" onClick={track}><IPlus />Track</button>
            : <button type="button" className="track-btn glass on" aria-pressed="true" aria-label={confirmStop ? `Stop tracking ${s.label}? Its confidence history is cleared` : `Tracking ${s.label}. Press to stop`} onClick={stop}>{confirmStop ? 'Stop tracking?' : 'Tracking'}</button>}
          {/* One primary per screen (the Ready tab's Build), so the per-card action is quiet. A reading that can't go in says why, in words, instead of a disabled button. */}
          {isStaged
            ? <button type="button" className="quiet-btn" aria-pressed="true" onClick={() => t.unstage(s.id, today)}><ICheck />In next build</button>
            : gate.ok && <button type="button" className="quiet-btn" onClick={stage}><IPlus />Add to next build</button>}
          <button type="button" className="expand-btn" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details for ${s.label}`} onClick={() => setOpen((o) => !o)}><IChevron /></button>
        </div>
      </div>
      {!gate.ok && <span className="caption gate-note">Not for the next build yet: {gate.reason.charAt(0).toLowerCase() + gate.reason.slice(1)}</span>}
      <Reveal open={open}>
        <div className="sugg-detail stack-8">
          <dl className="sugg-facts">
            <div><dt className="caption">On file</dt><dd className="strong">{fmtValue(s, s.current)}</dd></div>
            <div><dt className="caption">Reading</dt><dd className="strong">{fmtValue(s, s.reading)}</dd></div>
            <div><dt className="caption">Step</dt><dd className="strong">{step == null ? '—' : `${Math.round(step * 100)}%`}</dd></div>
            <div><dt className="caption">Confidence</dt><dd className="strong">{CONFIDENCE_LABEL[s.confidence]}</dd></div>
          </dl>
          <p className="small">{s.note}</p>
          {tracked && tracked.history.length > 0 && (
            <div className="stack-4">
              <span className="label">Confidence since you started tracking ({tracked.since})</span>
              <ol className="conf-history" aria-label="Confidence by day">
                {tracked.history.map((h) => <li key={h.date} title={`${h.date}: ${CONFIDENCE_LABEL[h.confidence]}, ${fmtValue(s, h.reading)}`}><span className={`dot conf-${h.confidence}`} aria-hidden="true" /><span className="caption">{h.date}</span></li>)}
              </ol>
            </div>
          )}
          {s.kind === 'setting'
            ? <p className="caption">In your next build this arrives in Loop as a proposal on its own screen: on file → reading, with this evidence. Loop saves it only if you confirm it there, under Loop’s guardrails.</p>
            : <p className="caption">In your next build this updates the favorite’s absorption time in Loop; you still pick the favorite and confirm every carb entry on the phone.</p>}
          {tracked?.state !== 'staged' && <div><button type="button" className="text-btn" onClick={() => t.dismiss(s.id, today)}>Hide this suggestion</button></div>}
        </div>
      </Reveal>
    </li>
  );
}

/** Copy the tracked records as text, and paste records copied from the phone or another Mac. */
export function ShareData({ tracked, announce }: { tracked: Record<string, Tracked>; announce: (m: string) => void }) {
  const t = useTracked();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const say = (m: string, error = false) => { setNote({ text: m, error }); announce(m); };
  const items = toPortable(tracked);
  const kind = DATA.source === 'synthetic' ? 'sample' : 'real';

  const doImport = () => {
    const p = parseTransfer(text);
    if (!p.ok) { say(p.error, true); return; }
    if (p.kind && p.kind !== kind) { say(kind === 'sample' ? 'That copy is from your own data. The sample patient only takes sample copies.' : 'That copy is from the sample patient. It would mix demo data into your own.', true); return; }
    const r = t.importItems(p.items);
    setText('');
    setOpen(false);
    say(`Imported: ${r.added} new, ${r.updated} updated.`);
  };
  return (
    <div className="stack-8">
      <h3 className="label">Move between devices</h3>
      <div className="row wrap" role="group" aria-label="Move your tracking between devices">
        <CopyButton disabled={!items.length} text={() => encodeTransfer(items, DATA.source === 'synthetic' ? 'Sample patient' : 'Your Nightscout', DATA.today, kind)} label="Copy confidence data" copiedLabel={`Copied ${items.length} ${items.length === 1 ? 'item' : 'items'}`} />
        <button type="button" className="quiet-btn" aria-expanded={open} aria-controls="share-paste" onClick={() => setOpen((v) => !v)}>Paste from another device</button>
      </div>
      {!items.length && <span className="caption">Copy needs something tracked first. Track a suggestion to start its confidence history.</span>}
      {open && (
        <div className="stack-8">
          <label className="label" htmlFor="share-paste">Paste what you copied from LoopStack on your phone or another Mac</label>
          <textarea autoCorrect="off" autoCapitalize="off" spellCheck={false} id="share-paste" className="input" rows={4} autoFocus placeholder="Paste here, then Import" value={text} onChange={(e) => setText(e.target.value)} />
          <div><button type="button" className="quiet-btn" disabled={!text.trim()} onClick={doImport}>Import</button></div>
        </div>
      )}
      {note && <span className={`caption${note.error ? ' error' : ''}`} role={note.error ? 'alert' : 'status'}>{note.text}</span>}
    </div>
  );
}

function ReadyActions({ staged, tracked, go, announce }: { staged: Suggestion[]; tracked: Record<string, Tracked>; go: Go; announce: (m: string) => void }) {
  const bridge = nextBuildBridge();
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const brief = useMemo(() => briefFor(staged, tracked, DATA.today), [staged, tracked]);
  const exportIt = async () => {
    setNote(null);
    if (!bridge) {
      // Browser demo: download the brief.
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([brief], { type: 'text/markdown' }));
      a.download = `LoopStack next build, ${DATA.today}.md`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      const text = `Downloaded ${a.download}.`;
      setNote({ text, error: false });
      announce(text);
      return;
    }
    const r = await bridge.exportBrief({ markdown: brief });
    if (!r.ok) { setNote({ text: r.error, error: true }); return; }
    if (r.canceled) return;
    const text = `Saved: ${r.path?.split('/').pop() ?? 'the brief'}.`;
    setNote({ text, error: false });
    announce(text);
  };
  return (
    <div className="stack-4" style={{ alignItems: 'flex-end' }}>
      <div className="row wrap" role="group" aria-label="Your next build">
        <button type="button" className="quiet-btn" disabled={!staged.length} onClick={exportIt}>Export</button>
        <button type="button" className="cta glass-green" disabled={!staged.length} onClick={() => { openNextBuild(); go({ view: 'assistant' }); }}>Build</button>
      </div>
      {!staged.length && <span className="caption">Add a ready item to your next build first.</span>}
      {note && <span className={`caption${note.error ? ' error' : ''}`} role={note.error ? 'alert' : 'status'}>{note.text}</span>}
    </div>
  );
}
