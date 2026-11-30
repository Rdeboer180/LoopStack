// The tile → detail transform (design pass, Nov 23): the tile you press becomes
// the detail's main panel, one shared element through the View Transitions API,
// so the eye never loses the number it clicked. The dashboard recedes, the
// detail's other content arrives after the panel lands, Back reverses into the
// same tile. Timings live in app.css (::view-transition-*); reduced motion gets
// a short crossfade with no movement. Without View Transitions it just navigates.
//
// Fuzzy load (board consensus, Nov 24: "ghost of the real shape"): while the panel
// grows, what fills it is the tile's own picture, stretched and blurred mid-flight,
// focusing into the detail as it lands. Nothing appears the tile didn't already
// show. The tile's headline number travels on its own (ls-num), crisp the whole
// way, and only when the detail shows the very same number.
import { flushSync } from 'react-dom';

type Vt = { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void>; skipTransition: () => void };
type VtDoc = Document & { startViewTransition?: (cb: () => void) => Vt };
const HERO = 'ls-hero';
const NUM = 'ls-num';
/** A tile's headline number, on dashboard tiles, the Glance, and in details. */
const NUM_SEL = '.big-num, .cgm-value .num, .gl-big, .gl-now-num, .gl-ring-num';
/** The element a detail was opened from, so Back can land in the same place. */
let openedFrom: string | null = null;
/** The digits that tile showed when it was opened, so Back only flies the number home to a tile that shows it. */
let openedDigits = '';
/** Where the dashboard was scrolled when the detail opened, so Back returns there. */
let dashScroll = 0;
/** Extra ways a detail can open (Nov 26, Favorite foods' More details). */
export interface ExpandOpts {
  /** The element in the detail the pressed one becomes, in place of the detail's first panel. */
  into?: string;
  /** Pieces that travel on their own, crisp, from the tile to the detail and back: selectors on each side. `text` scales by height so words never stretch. */
  carry?: { from: string; to: string; text?: boolean }[];
  /** Where focus lands on the dashboard after Back, in place of the tile or its Details button. */
  focusBack?: string;
  /** Positions the detail (its own scroll rule) before its picture is taken. */
  settle?: () => void;
}
let opened: ExpandOpts = {};
const carryName = (i: number) => `ls-carry-${i}`;
const carryCls = (c: { text?: boolean }) => (c.text ? 'ls-carry ls-carry-text' : 'ls-carry');
/** The transition running now: a second press skips it instead of fighting it. */
let active: Vt | null = null;
/** Bones → full data (Nov 24): the detail draws in its real layout from the first frame, as
 *  low-fidelity shapes (app.css, "ls-bones"): text as bars the width of each line, charts as soft
 *  blocks, colour greyed. The transition's picture of the detail is live, so the bones are what
 *  grows inside the panel. Once it lands they fill in ("ls-reveal"). Nothing moves when they do:
 *  the bones are the real layout. Reduced motion skips straight to the data. */
let bonesTimer = 0;
/** How long the bones stay once the panel has landed, before the data fills in. */
const BONES_HOLD_MS = 260;
const rootCls = () => document.documentElement.classList;
function bones(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !(document as VtDoc).startViewTransition) return;
  rootCls().remove('ls-reveal');
  rootCls().add('ls-bones');
  clearTimeout(bonesTimer);
  // If the transition never finishes (a hidden window, a skipped run), the data still arrives.
  bonesTimer = window.setTimeout(reveal, 1500);
}
function reveal(): void {
  clearTimeout(bonesTimer);
  if (!rootCls().contains('ls-bones')) return;
  rootCls().remove('ls-bones');
  rootCls().add('ls-reveal');
  bonesTimer = window.setTimeout(() => rootCls().remove('ls-reveal'), 600);
}
function clearBones(): void { clearTimeout(bonesTimer); rootCls().remove('ls-bones', 'ls-reveal'); }

const scroller = () => document.getElementById('main');
/** Move focus without scrolling the view the transition is drawing. */
const focusQuiet = (el: Element | null) => { (el as HTMLElement | null)?.focus?.({ preventScroll: true }); };
/** The digits a number shows, so "87%" in a tile and "87 %" in a panel count as the same number. */
const digitsOf = (el: Element | null) => {
  if (!el) return '';
  // What's drawn, not the screen-reader copy beside it (Num and the Glance's Count render both).
  let t = el.textContent ?? '';
  el.querySelectorAll('.sr-only, .gl-sr').forEach((s) => { t = t.replace(s.textContent ?? '', ''); });
  return t.replace(/[^\d.,]/g, '');
};
const named = (el: Element | null, name: string, cls = '') => {
  if (!el) return;
  const st = (el as HTMLElement).style;
  st.viewTransitionName = name;
  if (cls && name) st.setProperty('view-transition-class', cls); else st.removeProperty('view-transition-class');
};
/** Name an element for the next transition (or clear it with ''). `cls` sets its view-transition-class. */
export const vtName = named;
const q = (sel: string | undefined) => (sel ? document.querySelector<HTMLElement>(sel) : null);
/** The headline number in `scope` that shows exactly `digits`, or null. Never pairs two different numbers. */
function sameNumber(scope: ParentNode | null, digits: string): HTMLElement | null {
  if (!scope || !digits) return null;
  return [...scope.querySelectorAll<HTMLElement>(NUM_SEL)].find((n) => digitsOf(n) === digits && n.getClientRects().length > 0) ?? null;
}

/** Every class a transition puts on <html>. Each run clears them all first, so a run skipped by a newer one never leaves its own behind. */
const VT_CLASSES = ['ls-vt', 'ls-vt-back', 'ls-vt-into', 'ls-tile', 'ls-tile-back'];
function run(update: () => void, before: () => void, after: () => void, done: () => void, classes: string[]): void {
  const doc = document as VtDoc;
  if (!doc.startViewTransition) { update(); after(); done(); return; }
  active?.skipTransition();
  const root = document.documentElement;
  before();
  root.classList.remove(...VT_CLASSES);
  root.classList.add(...classes);
  try {
    const t = doc.startViewTransition(() => { flushSync(update); after(); });
    active = t;
    // A skipped transition rejects these; skipping is expected when a second press arrives.
    t.ready.catch(() => undefined);
    t.updateCallbackDone.catch(() => undefined);
    t.finished.catch(() => undefined).finally(() => {
      if (active !== t) return; // a newer transition owns the classes now
      active = null;
      root.classList.remove(...VT_CLASSES);
      done();
    });
  } catch {
    root.classList.remove(...VT_CLASSES);
    update(); after(); done();
  }
}

/** Open a detail from `el` (a Glance tile, or a dashboard tile). `selector` finds that element again for Back. */
export function expandFrom(el: Element | null, selector: string, update: () => void, opts: ExpandOpts = {}): void {
  openedFrom = selector;
  opened = opts;
  const node = el as HTMLElement | null;
  dashScroll = scroller()?.scrollTop ?? 0;
  const tileNum = node?.querySelector<HTMLElement>(NUM_SEL) ?? null;
  const digits = digitsOf(tileNum);
  openedDigits = digits;
  let panelNum: HTMLElement | null = null;
  let into: HTMLElement | null = null;
  const carried: (HTMLElement | null)[] = [];
  const sources = (opts.carry ?? []).map((c) => q(c.from));
  run(update,
    () => {
      named(node, HERO); named(tileNum, NUM);
      sources.forEach((s, i) => named(s, carryName(i), carryCls(opts.carry![i])));
      bones();
    },
    () => {
      named(node, '');
      named(tileNum, '');
      sources.forEach((s) => named(s, ''));
      // The detail opens at its top, whatever the dashboard's scroll was, unless it places itself.
      const sc = scroller(); if (sc) sc.scrollTop = 0;
      opts.settle?.();
      into = q(opts.into);
      named(into, HERO);
      (opts.carry ?? []).forEach((c, i) => { const t = q(c.to); carried.push(t); named(t, carryName(i), carryCls(c)); });
      panelNum = sameNumber(document.querySelector('.detail-page .detail-grid > :first-child'), digits);
      named(panelNum, NUM);
    },
    // Focus goes to the way back once the panel has landed, so keyboard and VoiceOver users keep their place.
    () => {
      named(panelNum, '');
      named(into, '');
      carried.forEach((t) => named(t, ''));
      // The bones hold a beat after the panel lands, so the eye registers the layout, then the data snaps in.
      clearTimeout(bonesTimer);
      bonesTimer = window.setTimeout(reveal, BONES_HOLD_MS);
      focusQuiet(document.querySelector('.detail-page .back-btn'));
    },
    opts.into ? ['ls-vt', 'ls-vt-into'] : ['ls-vt']);
}

/**
 * A link inside a dashboard tile that opens a detail ("Inspect those hours", "Open the thread",
 * "Table"…) leaves the tile by the same morph as its Details button (motion map, board call Nov 25):
 * the tile grows into the detail it opens, and Back shrinks it into the same tile. Anywhere else (a
 * detail page, edit mode) it just navigates.
 */
export function leaveTile(from: EventTarget | null, update: () => void): void {
  const tile = (from as Element | null)?.closest?.('article[data-tile]') ?? null;
  if (!tile || tile.closest('.detail-page, .editing') || tile.classList.contains('arrange')) { update(); return; }
  expandFrom(tile, `article[data-tile="${tile.getAttribute('data-tile')}"]`, update);
}

/** Back to the dashboard, shrinking the panel into the tile it came from, at the scroll it was left at. */
export function collapseTo(update: () => void): void {
  clearBones();
  const sel = openedFrom;
  const o = opened;
  let target: HTMLElement | null = null;
  let tileNum: HTMLElement | null = null;
  const shown = document.querySelector<HTMLElement>('.detail-page .detail-grid > :first-child')?.querySelector<HTMLElement>(NUM_SEL) ?? null;
  const digits = digitsOf(shown);
  // Only a number the tile itself showed flies home; any other stays in the panel and shrinks with it,
  // instead of fading out on its own over whatever tile sits where the panel was.
  const panelNum = digits && digits === openedDigits ? shown : null;
  // The panel it opened into, if it's still open; else the detail's first panel, as for any tile.
  const from = q(o.into);
  const pieces = (o.carry ?? []).map((c) => q(c.to));
  const homes: (HTMLElement | null)[] = [];
  run(update, () => {
    named(panelNum, NUM);
    named(from, HERO);
    pieces.forEach((p, i) => named(p, carryName(i), carryCls(o.carry![i])));
  }, () => {
    const sc = scroller(); if (sc) sc.scrollTop = dashScroll;
    target = sel ? (document.querySelector(sel) as HTMLElement | null) : null;
    named(target, HERO);
    tileNum = panelNum ? sameNumber(target, digits) : null;
    named(tileNum, NUM);
    (o.carry ?? []).forEach((c, i) => { const h = q(c.from); homes.push(h); named(h, carryName(i), carryCls(c)); });
  }, () => {
    named(target, '');
    named(tileNum, '');
    homes.forEach((h) => named(h, ''));
    // Back on the tile (or its Details button) you opened, looked up again: React may have redrawn it.
    const now = sel ? (document.querySelector(sel) as HTMLElement | null) : null;
    focusQuiet(q(o.focusBack) ?? (now?.matches('button') ? now : now?.querySelector('.detail-btn') ?? now));
  }, from ? ['ls-vt', 'ls-vt-back', 'ls-vt-into'] : ['ls-vt', 'ls-vt-back']);
  opened = {};
}

/**
 * A card that grows inside its own tile (Favorite foods, Nov 26): the same shared-element morph as
 * tile → detail, kept to the tile. Whatever `before` and `after` name travels; anything given the
 * view-transition-class "ff-sib" recedes as the card grows and settles back as it shrinks. The rest
 * of the page holds still. Timings live in favoritefoods.css; reduced motion gets the house crossfade.
 */
export function morphInTile(update: () => void, opts: { back: boolean; before: () => void; after: () => void; done: () => void }): void {
  run(update, opts.before, opts.after, opts.done, opts.back ? ['ls-tile', 'ls-tile-back'] : ['ls-tile']);
}
