// A route shell that shows its own heading (e.g. a job center workspace) provides a
// function of the route telling whether the outermost page of that route hides its
// heading. Drawers and nested pages always keep theirs.
export const PAGE_HEADING_HIDDEN = Symbol('pageHeadingHidden')
