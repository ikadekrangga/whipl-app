// Shared limits (DEVELOPMENT_GUIDELINES.md: no magic numbers). Used by web, api and the
// visualizer engine, so every layer enforces the same values.

/** Frames one built-in visualizer may produce (SYSTEM_ARCHITECTURE.md §5.2). */
export const MAX_FRAMES = 5_000;

/** Traced line events in the Playground before `step_limit` (§5.4). */
export const MAX_STEPS = 2_000;

/** The Playground worker is terminated after this long without an answer (§5.4). */
export const PLAYGROUND_TIMEOUT_MS = 5_000;

/** Tracer snapshots (§5.4): larger arrays are summarised instead of drawn. */
export const TRACE_GRID_MAX_CELLS = 400;
export const TRACE_ROW_MAX_CELLS = 40;
export const TRACE_SCALAR_MAX_CHARS = 80;

/** Snippets (PRD FR-07). */
export const SNIPPET_MAX_CHARS = 20_000;
export const SNIPPET_TITLE_MAX_CHARS = 100;
export const SNIPPET_QUOTA = 200;
