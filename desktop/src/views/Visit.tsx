import { createContext, useContext, useState, useEffect, useRef, type ReactNode } from 'react';
import { TILES, type TileKind } from '../layout/model';
import { DAY, PERIOD } from '../data/current';
import { currentScope } from '../data/tracked';
import { describeTile, captureWindow, initialWindow, readBookmarks, type Origin, type Bookmark } from '../data/visit';
import { evidence } from '../data/requests';
import { openFood } from '../data/intent';
import type { Go, Route } from '../nav';
import { dayPickOf, type DayPick } from '../ui/Focus';
import { RequestEditor, windowLabel } from './Requests';
import { Findings, WindowChart } from './Findings';
import './visit.css';
import type { Draft } from '../data/requests';
import type { PacketPart } from '../state';
import type { Dispatch, SetStateAction } from 'react';
interface Extras {
  drafts: Draft[];
  parts: PacketPart[];
  selectedNotes: string[];
  food: string;
}

interface VisitState {
  extras: Extras;
  setExtras: Dispatch<SetStateAction<Extras>>;
  originalId: string | null;
  showOriginal: (id: string | null) => void;
  items: Bookmark[];
  put: (b: Bookmark) => void;
  remove: (id: string) => void;
  edit: (b: Bookmark) => void;
  go: Go;
  route: Route;
  packet: boolean;
  setPacket: (value: boolean) => void;
  picks: Partial<Record<TileKind, DayPick>>;
  setPick: (tile: TileKind, pick: DayPick) => void;
}
const Context = createContext<VisitState | null>(null);
export const useVisit = () => useContext(Context)!;

export function VisitProvider({ go, route, children }: { go: Go; route: Route; children: ReactNode }) {
  const key = 'loopstack.visit.v1.' + currentScope();
  const [items, setItems] = useState(() => {
    try {
      return readBookmarks(localStorage.getItem(key));
    } catch {
      return [];
    }
  });
  const [extras, setExtras] = useState<Extras>({ drafts: [], parts: [], selectedNotes: [], food: '' });
  const [originalId, showOriginal] = useState<string | null>(null);
  const [failed, warn] = useState(false);
  const [editor, edit] = useState<Bookmark | null>(null);
  const [packet, setPacket] = useState(false);
  const [picks, setPicks] = useState<VisitState['picks']>({});
  function persist(next: Bookmark[]) {
    setItems(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn(false);
    } catch {
      warn(true);
    }
  }
  function put(b: Bookmark) {
    persist(items.some((it) => it.id === b.id) ? items.map((it) => (it.id === b.id ? b : it)) : [b, ...items]);
  }
  const remove = (id: string) => persist(items.filter((it) => it.id !== id));
  const setPick = (tile: TileKind, pick: DayPick) => setPicks((p) => ({ ...p, [tile]: pick }));
  return (
    <Context.Provider
      value={{
        originalId,
        showOriginal,
        extras,
        setExtras,
        items,
        put,
        remove,
        edit,
        go,
        route,
        packet,
        setPacket,
        picks,
        setPick,
      }}
    >
      {children}
      {failed && (
        <p className="visit-warning panel" role="alert">
          Storage full or unavailable. Visit edits are temporary until saved.
        </p>
      )}
      {editor && <Editor key={editor.id} item={editor} close={() => edit(null)} />}
    </Context.Provider>
  );
}

export function useDaySelection(tile: TileKind, initial: DayPick) {
  const { picks, setPick } = useVisit();
  return [picks[tile] ?? initial, (day: DayPick) => setPick(tile, day)] as const;
}

export function Save({
  tile,
  title,
  fact,
  food,
  day,
  interval,
  compact = false,
}: {
  tile?: TileKind;
  title?: string;
  fact?: string;
  food?: string;
  day?: number;
  interval?: Origin['interval'];
  compact?: boolean;
}) {
  const { route, edit, items, picks } = useVisit();
  const label = title ?? TILES[tile!].title;
  const origin: Origin = {
    tile: tile ?? null,
    view: route.view,
    food,
    day,
    interval,
    pick: tile
      ? picks[tile] ??
        (tile === 'day-tracker'
          ? dayPickOf(DAY.weekday)
          : tile === 'hour-by-hour' || tile === 'time-in-range'
          ? 'all'
          : undefined)
      : undefined,
    evidence: tile === 'hour-evidence' ? route.evidence : undefined,
    ...(tile === 'what-loop-did' ? { mode: route.mode, sel: route.sel } : {}),
  };
  const detail = fact ?? describeTile(tile!);
  const previous = items.find(
    (b) =>
      b.title === label &&
      b.fact === detail &&
      b.period === PERIOD.label &&
      JSON.stringify(b.origin) === JSON.stringify(origin)
  );
  return (
    <button
      type="button"
      className={'visit-save ' + (compact ? 'compact' : 'quiet-btn')}
      title={'Save ' + label + ' to Notes or add to packet'}
      aria-label={(previous ? 'Edit saved ' : 'Save ') + label}
      onClick={() =>
        edit(
          previous ?? {
            id: crypto.randomUUID(),
            title: label,
            origin,
            period: PERIOD.label,
            fact: detail,
            question: '',
            privateNote: '',
            included: false,
          }
        )
      }
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill={previous ? 'currentColor' : 'none'}
        aria-hidden="true"
      >
        <path d="M5 3h14v18l-7-5-7 5z" />
      </svg>
      <span>{previous ? 'Saved' : 'Save'}</span>
    </button>
  );
}

function Editor({ item, close }: { item: Bookmark; close: () => void }) {
  const { items, put, setPacket, edit, go } = useVisit();
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState(item.privateNote);
  const [question, ask] = useState(item.question);
  const existing = items.some((b) => b.id === item.id);
  const [attach, setAttach] = useState(
    !!item.window ||
      (!existing &&
        !!item.origin.tile &&
        ['day-tracker', 'daily-glucose', 'hour-by-hour', 'hour-evidence', 'heads-ups', 'what-loop-did'].includes(
          item.origin.tile
        ))
  );
  const [replace, setReplace] = useState(!item.window);
  const [draft, setDraft] = useState(() => initialWindow(item.origin));
  const window = attach ? (!replace && item.window ? item.window : captureWindow(draft, item.title)) : undefined;
  const invalid = !!window && !evidence(window).count;
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function save(add: boolean) {
    put({ ...item, privateNote: note.trim(), question: question.trim(), window, included: add || item.included });
    close();
    if (add) setPacket(true);
    else go({ view: 'notes' });
  }
  return (
    <dialog className="visit-dialog" aria-labelledby="visit-name" ref={dialog} onCancel={close}>
      <div className="row between">
        <span className="label">Save to Notes · {item.period}</span>
        <button className="text-btn" onClick={close}>
          Cancel
        </button>
      </div>
      <div className="visit-cols">
        <section className="panel stack-12">
          <h2 id="visit-name" className="title">
            {item.title}
          </h2>
          {item.fact && <p>{item.fact}</p>}
          <label className="row">
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
            Attach selected glucose readings
          </label>
          {window &&
            (!replace ? (
              <>
                <Findings items={[{ ...item, question: '', window }]} />
                <button className="quiet-btn" onClick={() => setReplace(true)}>
                  Replace with a window from {PERIOD.label}
                </button>
              </>
            ) : (
              <>
                <span className="caption">{PERIOD.label} · Local time</span>
                <RequestEditor single drafts={[draft]} change={(next) => setDraft(next[0])} />
                {!invalid && <WindowChart item={window} />}
                {item.window && (
                  <button className="text-btn" onClick={() => setReplace(false)}>
                    Restore saved readings
                  </button>
                )}
              </>
            ))}
        </section>
        <aside className="panel stack-16">
          <h3 className="h3">For my next visit</h3>
          <label>
            Private note
            <textarea
              maxLength={2000}
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What was different?"
            />
          </label>
          <span className="caption">Only you can read this note. It stays out of the packet.</span>
          <label>
            Question for my care team
            <textarea
              rows={3}
              maxLength={320}
              value={question}
              onChange={(e) => ask(e.target.value)}
              placeholder="What would you like to understand?"
            />
          </label>
          <p className="small">The packet includes the finding, your question and any attached readings.</p>
          {invalid && <p role="status">Choose hours with readings or uncheck the attachment.</p>}
          {existing && (
            <button
              className="text-btn"
              onClick={() =>
                edit({
                  ...item,
                  id: crypto.randomUUID(),
                  window: undefined,
                  included: false,
                  privateNote: '',
                  question: '',
                })
              }
            >
              Save a different selection
            </button>
          )}
          <button className="solid-btn" disabled={invalid} onClick={() => save(false)}>
            {item.included ? 'Update Notes and draft' : 'Save to Notes'}
          </button>
          <button className="quiet-btn" disabled={invalid} onClick={() => save(true)}>
            {item.included ? 'Review in packet' : 'Add to packet'}
          </button>
        </aside>
      </div>
    </dialog>
  );
}

export function SavedNotes() {
  const { items, edit, remove, go, setPick, put, setPacket, showOriginal } = useVisit();
  const [undo, restore] = useState<Bookmark | null>(null);
  function original({ origin: o, id }: Bookmark) {
    showOriginal(id);
    if (o.tile && o.pick) setPick(o.tile, o.pick);
    if (o.food) openFood(o.food);
    go({
      view: o.view,
      tile: o.tile,
      evidence: o.evidence,
      edit: false,
      ...(o.mode ? { mode: o.mode, sel: o.sel } : {}),
    });
  }
  if (!items.length && !undo) return null;
  return (
    <section className="stack-12" aria-label="Saved for later">
      <div className="row between">
        <h2 className="title">Saved for later · {items.length}</h2>
        <button className="quiet-btn" onClick={() => setPacket(true)}>
          Visit packet · {items.filter((i) => i.included).length}
        </button>
      </div>
      {undo && (
        <button
          className="text-btn"
          onClick={() => {
            put(undo);
            restore(null);
          }}
        >
          Undo removal of {undo.title}
        </button>
      )}
      {items.map((b) => (
        <article key={b.id} className="panel stack-12 visit-finding">
          <div className="row between wrap">
            <h3 className="h3">
              {b.title} · {b.period}
            </h3>
            <button className="text-btn" onClick={() => original(b)}>
              Open original{b.period !== PERIOD.label ? ' · current period' : ''}
            </button>
          </div>
          {b.fact && <p>{b.fact}</p>}
          {b.window && (
            <details>
              <summary>{windowLabel(b.window)} · Saved readings</summary>
              <Findings items={[b]} />
            </details>
          )}
          {b.privateNote && (
            <p className="visit-private">
              <b>Private note</b> · {b.privateNote}
            </p>
          )}
          {b.question && (
            <p>
              <b>Visit question</b> · {b.question}
            </p>
          )}
          <div className="row wrap">
            <button className="quiet-btn" onClick={() => edit(b)}>
              Edit note and question
            </button>
            <button
              className="solid-btn"
              onClick={() => {
                if (!b.included) put({ ...b, included: true });
                setPacket(true);
              }}
            >
              {b.included ? 'Review in packet' : 'Add to packet'}
            </button>
            <button
              className="text-btn"
              onClick={() => {
                restore(b);
                remove(b.id);
              }}
            >
              Remove bookmark
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

export function OriginalSelection() {
  const { items, originalId, showOriginal, edit, route } = useVisit();
  const source = items.find((b) => b.id === originalId);
  const matches = source && source.origin.view === route.view && source.origin.tile === route.tile && !route.edit;
  useEffect(() => {
    if (!matches && originalId) showOriginal(null);
  }, [matches, originalId, showOriginal]);
  if (!source || !matches) return null;
  return (
    <section className="panel stack-8 visit-original">
      <div className="row between wrap">
        <h2 className="h3">Saved selection · {source.title}</h2>
        <button className="text-btn" onClick={() => showOriginal(null)}>
          Dismiss
        </button>
      </div>
      <p className="small">Saved {source.period} · The panel below uses the current data.</p>
      {source.window && (
        <details open>
          <summary>{windowLabel(source.window)}</summary>
          <Findings items={[source]} />
        </details>
      )}
      <div>
        <button className="quiet-btn" onClick={() => edit(source)}>
          Edit note and question
        </button>
      </div>
    </section>
  );
}
