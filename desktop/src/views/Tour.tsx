import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { add, type Layout } from '../layout/model';
import { parse } from '../nav';
import { Dashboard } from './Dashboard';
import { IEdit, ISettings, Mark, IDashboard, ISuggest, IReview, INote, IChanges, ILibrary, ISpark } from '../ui/kit';
import { SYNTHETIC } from '../data/synthetic';
import { snapshot, newDraft } from '../data/requests';
import { WindowChart } from './Findings';
import './tour.css';

const stops = [
  [
    '.demo-source',
    'Connect your data',
    'In Settings, find Your data. Enter your Nightscout address and read-only token and choose Connect. This practice screen accepts no credentials.',
  ],
  [
    '.demo-edit',
    'Make this dashboard yours',
    'Choose Edit layout to arrange the tiles you use most. You can come back here any time.',
  ],
  [
    '.demo-layout .lib-row.draggable',
    'Add a widget',
    'Drag the highlighted tile from the library onto your layout, or click to add it at the end. This practice layout won’t change yours.',
  ],
  [
    '.demo-layout .arrange-grid',
    'Move a tile',
    'Drag a tile by its header or focus it and use the arrow keys. Drag a corner to resize. Choose Done to finish.',
  ],
  [
    '.visit-chart',
    'Read the pattern',
    'The bold line shows the average. The lighter lines show individual days. Use View selected readings to check the numbers.',
  ],
  [
    '.demo-suggestions',
    'Explore Suggestions',
    'Open Suggestions to see patterns in your history. Track a reading to follow it as more days come in.',
  ],
  [
    '.demo-grade',
    'Check confidence',
    'Readable means there is enough evidence to review. Caveated means there are limitations. Not enough data means more history is needed. A grade cannot explain the cause.',
  ],
  [
    '.demo-save',
    'Save what you noticed',
    'Use Save on a tile or expanded view. Choose the days and hours to keep. Save to Notes keeps a reminder private. Add to packet puts the finding in a draft.',
  ],
  [
    '.demo-note',
    'Keep a private reminder',
    'Notes keeps your observation with its source. Open original returns to the panel. Your private reminder stays out of the packet.',
  ],
  [
    '.demo-question',
    'Write the visit question',
    'Tell your care team what you want to understand. Add to packet brings your question and selected readings into the draft.',
  ],
  [
    '.demo-draft',
    'Build a packet',
    'Open Share with care team or Visit packet. Check each finding you want to include. Leave settings unchecked to keep them out of the packet.',
  ],
  [
    '.demo-preview',
    'Check before sharing',
    'Preview packet shows your question and evidence together. Prepare packet creates a local simulation. Nothing is sent.',
  ],
  [
    '.demo-review',
    'Find Care-team review',
    'Open Care-team review to see the packet from the clinician’s side. The chart uses the dates and hours you picked.',
  ],
  [
    '.demo-summary',
    'Review the question together',
    'Start with the question, then check the sample size and gaps. Return to the draft to change your selection. Replay the tour beside Settings whenever you like.',
  ],
] as const;

export function Tour() {
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className="nav-item tour-start"
        aria-label="Take the tour"
        title="Take the tour"
        onClick={() => set(true)}
      >
        <span className="tour-help" aria-hidden="true">
          ?
        </span>
        <span className="nav-label">Take the tour</span>
      </button>
      {open && createPortal(<Walkthrough exit={() => set(false)} />, document.body)}
    </>
  );
}

const sample = snapshot(SYNTHETIC.requestDays, { ...newDraft(SYNTHETIC.requestDays), start: 12, end: 24 });
const question = 'Why does my glucose rise before breakfast, even on days I eat later?';
const practice: Layout = add(add({ version: 1, preset: 'custom', tiles: [] }, 'heads-ups'), 'day-tracker');
const editRoute = parse('?view=dashboard&edit=1').route;
const noop = () => {};

function Walkthrough({ exit }: { exit: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [i, set] = useState(0);
  const [layout, arrange] = useState(practice);
  const [selector, title, copy] = stops[i];
  const editing = i === 2 || i === 3;
  function next() {
    if (i === 2 && layout.tiles.length === 2) arrange(add(layout, 'hour-evidence'));
    if (i === stops.length - 1) exit();
    else set(i + 1);
  }
  useLayoutEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    const root = modal.current!;
    const target = root.querySelector<HTMLElement>(selector) ?? root.querySelector<HTMLElement>('.tile-library')!;
    const ring = root.querySelector<HTMLElement>('.tour-ring')!;
    const coach = root.querySelector<HTMLElement>('.tour-coach')!;
    const frame = root.querySelector<HTMLElement>('.tour-stage')!;
    // Only the two practice steps expose editing. All other controls are examples.
    frame.inert = !editing;
    const layoutGrid = root.querySelector<HTMLElement>('.arrange-grid');
    const library = root.querySelector<HTMLElement>('.tile-library');
    if (layoutGrid) layoutGrid.inert = i !== 3;
    if (library) library.inert = i !== 2;
    if (editing)
      root.querySelectorAll<HTMLElement>('.lib-row, .tile-library button').forEach((el) => (el.inert = el !== target));
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const position = () => {
      const b = target.getBoundingClientRect();
      const w = innerWidth,
        h = innerHeight;
      const left = Math.max(6, b.left - 6),
        top = Math.max(6, b.top - 6);
      const right = Math.min(w - 6, b.right + 6),
        bottom = Math.min(h - 6, b.bottom + 6);
      Object.assign(ring.style, {
        left: left + 'px',
        top: top + 'px',
        width: right - left + 'px',
        height: bottom - top + 'px',
      });
      const space = Math.max(w - right, left);
      coach.style.width = Math.min(350, Math.max(240, space - 32)) + 'px';
      const cw = coach.offsetWidth,
        ch = coach.offsetHeight;
      let x = left > w - right ? left - cw - 18 : right + 18;
      let y = (top + bottom - ch) / 2;
      if (space < cw + 28) {
        x = (w - cw) / 2;
        y = top > h - bottom ? top - ch - 16 : bottom + 16;
      }
      coach.style.left = Math.max(10, Math.min(x, w - cw - 10)) + 'px';
      coach.style.top = Math.max(10, Math.min(y, h - ch - 10)) + 'px';
    };
    const observer = new ResizeObserver(position);
    observer.observe(target);
    observer.observe(coach);
    root.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    position();
    coach.querySelector<HTMLButtonElement>('.solid-btn')?.focus({ preventScroll: true });
    return () => {
      observer.disconnect();
      root.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
    };
  }, [i, selector, editing, layout]);
  const page =
    i === 0
      ? 'Settings'
      : editing
      ? 'Arrange your dashboard'
      : i < 5
      ? 'My dashboard'
      : i < 7
      ? 'Suggestions'
      : i === 7
      ? 'My dashboard'
      : i < 10
      ? 'Notes'
      : i < 12
      ? 'Visit packet'
      : 'Care-team review';
  return (
    <dialog
      className="tour-modal"
      ref={modal}
      aria-labelledby="tour-title"
      onCancel={exit}
      onKeyDown={(e) => {
        if (e.defaultPrevented || (e.target as HTMLElement).closest('.arrange-grid')) return;
        if (e.key === 'ArrowRight') next();
        if (e.key === 'ArrowLeft' && i) set(i - 1);
      }}
    >
      <div className={'tour-stage app' + (window.loopstack?.desktop ? ' in-electron' : '')}>
        <aside className="sidebar">
          <div className="brand">
            <Mark />
            <span className="wordmark">LoopStack</span>
          </div>
          <nav>
            {[
              'My dashboard',
              'Care-team review',
              'Changes',
              'Notes',
              'Suggestions',
              'Feature library',
              'Ask & build',
            ].map((name, j) => {
              const Icon = [IDashboard, IReview, IChanges, INote, ISuggest, ILibrary, ISpark][j];
              return (
                <div
                  key={name}
                  className={'nav-item ' + (j === 1 ? 'demo-review' : j === 4 ? 'demo-suggestions' : '')}
                  aria-current={page === name ? 'page' : undefined}
                >
                  <Icon />
                  <span className="nav-label">{name}</span>
                </div>
              );
            })}
          </nav>
          <div className="nav-item tour-start">
            <ISettings />
            <span className="nav-label">Settings</span>
          </div>
        </aside>
        <div className="main-col">
          <header className="topbar glass">
            <h2 className="top-title">{page}</h2>
            <span className="spacer" />
            {i === 1 && (
              <span className="toggle-btn icon-only demo-edit">
                <IEdit />
              </span>
            )}
            {editing && (
              <button className="cta glass-green" onClick={() => set(4)}>
                Done
              </button>
            )}
          </header>
          <p className="sample-note">Practice only · Your dashboard and visit draft stay unchanged.</p>
          {editing ? (
            <div className="content demo-layout">
              <Dashboard
                route={editRoute}
                go={() => set(4)}
                layout={layout}
                setLayout={arrange}
                onPreset={noop}
                onReset={noop}
                layouts={{ active: null, dirty: false, count: 0, open: false, onToggle: noop, checkpoint: noop }}
              />
            </div>
          ) : (
            <div className="content">
              <div className="visit-cols tour-grid">
                {i === 0 ? (
                  <section className="panel stack-12 demo-source">
                    <h2 className="h3">Your data</h2>
                    <p>Showing the sample patient</p>
                    {['Nightscout address', 'Read-only token', 'Your name'].map((t, j) => (
                      <label key={t}>
                        {t}
                        <input disabled value={['https://example.invalid', '••••••••', 'Sam R.'][j]} />
                      </label>
                    ))}
                    <div>
                      <button className="solid-btn" disabled>
                        Connect
                      </button>
                    </div>
                    <small>Sample only · Connections are disabled during the tour.</small>
                  </section>
                ) : i === 5 || i === 6 ? (
                  <section className="panel stack-16">
                    <h2 className="h3">Morning settings</h2>
                    <div className="demo-grade visit-private stack-8">
                      <strong>Confidence · Caveated</strong>
                      <p>One morning is missing. Breakfast times vary.</p>
                    </div>
                    <div>
                      <span className="quiet-btn">Track</span>
                    </div>
                  </section>
                ) : i === 8 || i === 9 ? (
                  <section className="panel stack-16">
                    <h2 className="h3">Saved for later</h2>
                    <span>Morning glucose · Nov 6 – 12 · 6 am to noon</span>
                    <div className="visit-private demo-note">
                      <b>Private note</b>
                      <p>Check my calendar before the visit.</p>
                    </div>
                    <div className="demo-question stack-12">
                      <b>Question for my care team</b>
                      <p>{question}</p>
                      <div>
                        <span className="solid-btn">Add to packet</span>
                      </div>
                    </div>
                  </section>
                ) : i === 10 || i === 11 ? (
                  <section className="panel stack-16 demo-draft">
                    <h2 className="h3">Saved in Notes</h2>
                    <label className="row">
                      <input type="checkbox" readOnly checked /> Morning glucose · 6 am to noon
                    </label>
                    <p>{question}</p>
                    <label className="row">
                      <input type="checkbox" readOnly /> Morning settings
                    </label>
                  </section>
                ) : (
                  <section className="panel stack-12">
                    {i >= 12 && (
                      <div className="demo-summary stack-8">
                        <span className="label">Sam’s question</span>
                        <h2 className="h3">{question}</h2>
                      </div>
                    )}
                    <h3 className="h3">Morning glucose</h3>
                    <p>Nov 6 – 12 · 6 am to noon · 6 mornings with readings · Sunday missing</p>
                    <WindowChart item={sample} />
                    <span className="text-btn">View selected readings</span>
                  </section>
                )}
                <aside className="panel stack-12 demo-save">
                  <h2 className="h3">{i === 0 ? 'Getting started' : i === 7 ? 'Save to Notes' : 'Visit packet'}</h2>
                  {i === 7 ? (
                    <>
                      <p>Private note</p>
                      <div className="visit-private">Check my calendar before the visit.</div>
                      <span className="solid-btn">Save to Notes</span>
                      <span className="quiet-btn">Add to packet</span>
                    </>
                  ) : i === 0 ? (
                    <span>Explore LoopStack with sample data.</span>
                  ) : (
                    <>
                      <p>Private reminders stay in Notes.</p>
                      <span className="solid-btn demo-preview">Preview packet</span>
                    </>
                  )}
                </aside>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="tour-ring" aria-hidden="true" />
      <div className="tour-coach panel stack-12">
        <div className="row between">
          <span className="label">
            Desktop tour · {i + 1} of {stops.length}
          </span>
          <button className="text-btn" onClick={exit}>
            Exit tour
          </button>
        </div>
        <progress aria-label="Tour progress" value={i + 1} max={stops.length} />
        <h2 id="tour-title" className="h3" aria-live="polite">
          {title}
        </h2>
        <p>{copy}</p>
        <div className="row between">
          <button disabled={!i} className="quiet-btn" onClick={() => set(i - 1)}>
            Back
          </button>
          <button className="solid-btn" onClick={next}>
            {i === 13 ? 'Finish' : 'Next →'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
