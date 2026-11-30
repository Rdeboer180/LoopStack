import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './state';
import { onDatasetChange } from './data/current';
import { boot, periodPref } from './data/source';
import { LaunchLoader, LIFT_MS, LOADER_DELAY_MS, READY_MS } from './ui/LaunchLoader';
import { bootLoopBuild } from './data/loopBuild';
import { bootBuildNotes } from './data/buildNotes';
import { bootAiConnect } from './data/aiConnect';
import { scheduleOnMac } from './data/notify';
import { startWidgetSync } from './data/widgetSync';
import { loadWorkspace, resolvedAppearance } from './layout/saved';
// Tokens come from the LoopStack system, not a copy (COL-1).
import '../../src/styles/tokens.css';
import './styles/app.css';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');

// Apply the saved appearance before any data connector can delay first paint.
try {
  const preference = loadWorkspace(window.localStorage).current.appearance;
  const theme = resolvedAppearance(preference, window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
} catch { /* The shell still offers session-only appearance when storage is blocked. */ }

/** Remounts the app when the dataset changes, so every view and the shared thread start from the new data. */
function Root() {
  const [version, setVersion] = useState(0);
  useEffect(() => onDatasetChange(() => setVersion((v) => v + 1)), []);
  return (
    <StoreProvider key={version}>
      <App />
    </StoreProvider>
  );
}

/**
 * Launch: read Nightscout first when connected, so the first paint is the person's own data rather
 * than the sample patient's under the person's name. A read that takes longer than 400ms shows the
 * launch loader (the mark typing); when it lands the emblem forms, the loader lifts, and the app
 * rises in. A quick read goes straight to the app.
 */
type Stage = 'wait' | 'reading' | 'ready' | 'lift' | 'app';
function Launch({ read }: { read: Promise<void> }) {
  const [stage, setStage] = useState<Stage>('wait');
  const [readyAt, setReadyAt] = useState<number | null>(null);
  const shown = useRef(false);
  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => { if (alive) setStage((s) => { if (s === 'wait') { shown.current = true; return 'reading'; } return s; }); }, LOADER_DELAY_MS);
    void read.then(() => {
      if (!alive) return;
      window.clearTimeout(t);
      setReadyAt(performance.now());
      setStage((s) => (s === 'wait' ? 'app' : 'ready'));
    });
    return () => { alive = false; window.clearTimeout(t); };
  }, [read]);
  useEffect(() => {
    if (stage === 'ready') { const t = window.setTimeout(() => setStage('lift'), READY_MS); return () => window.clearTimeout(t); }
    if (stage === 'lift') { const t = window.setTimeout(() => setStage('app'), LIFT_MS); return () => window.clearTimeout(t); }
    if (stage === 'app' && shown.current) {
      // The dashboard rises in under the lifted loader (styles: "Launch loader").
      document.documentElement.classList.add('ls-arrive');
      const t = window.setTimeout(() => document.documentElement.classList.remove('ls-arrive'), 900);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [stage]);
  if (stage === 'app') return <Root />;
  if (stage === 'wait') return null;
  return <LaunchLoader days={periodPref()} readyAt={readyAt} lifting={stage === 'lift'} />;
}

void bootLoopBuild().catch(() => undefined);
bootBuildNotes();
bootAiConnect();
// The Mac widget reads a small snapshot of what the dashboard shows; rewritten each time the data is read.
startWidgetSync();
// Heads-ups queue while the app is open, rebuilt each time the data is read again (and every 6 hours, so weekly ones come round again).
scheduleOnMac();
onDatasetChange(() => { scheduleOnMac(); });
window.setInterval(() => { scheduleOnMac(); }, 6 * 3_600_000);
const read = boot().then((error) => {
  if (error) {
    try { window.sessionStorage.setItem('loopstack.ns.error', error); } catch { /* Rendering must not depend on browser storage. */ }
  }
});
createRoot(rootEl).render(
  <StrictMode>
    {window.loopstack?.nightscout ? <Launch read={read} /> : <Root />}
  </StrictMode>,
);
