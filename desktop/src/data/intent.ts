// One-shot hand-offs between views: Suggestions → Build opens Ask & build on
// the Next build mode. Cleared after the current task rather than on read, so
// React's double-run of state initializers in development sees it both times.
let nextBuild = false;
export const openNextBuild = () => { nextBuild = true; };

/** The food to open when Favorite foods' full page loads (a home card was picked). Read once. */
let food: string | null = null;
export const openFood = (name: string) => { food = name; };
export const takeFood = () => { const f = food; window.setTimeout(() => { food = null; }, 0); return f; };
export const takeNextBuild = () => {
  const v = nextBuild;
  if (v) setTimeout(() => { nextBuild = false; }, 0);
  return v;
};

// Care-team glance → its Notes links open the detail on Notes.
let careNotes = false;
export const openCareNotes = () => { careNotes = true; };
export const takeCareNotes = () => {
  const v = careNotes;
  if (v) setTimeout(() => { careNotes = false; }, 0);
  return v;
};

// A tile's detail page → Build: the pattern the person was looking at becomes the
// start of the feature description. An observation only, never a therapy value
// (SAFE-5): the person writes the feature; the draft still goes through SAFE-3.
let buildFrom: string | null = null;
export const openBuildFrom = (pattern: string) => { buildFrom = pattern; };
export const takeBuildFrom = () => {
  const v = buildFrom;
  if (v) setTimeout(() => { buildFrom = null; }, 0);
  return v;
};

// Share → "Save or email the PDF": open the review with its Save as PDF button focused.
// Nothing is saved or sent until the person presses it.
let reviewExport = false;
export const openReviewExport = () => { reviewExport = true; };
export const takeReviewExport = () => {
  const v = reviewExport;
  if (v) setTimeout(() => { reviewExport = false; }, 0);
  return v;
};
