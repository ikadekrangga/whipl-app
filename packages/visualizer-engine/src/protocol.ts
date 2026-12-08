import { z } from 'zod';

// The single visualization contract (SYSTEM_ARCHITECTURE.md §5.1). Built-in plugins and the
// Playground tracer both produce a Trace; the player only understands this format.

export const CELL_STATES = ['current', 'window', 'read', 'written', 'match', 'mismatch'] as const;

export const cellStateSchema = z.enum(CELL_STATES);
export type CellState = z.infer<typeof cellStateSchema>;

export const cellSchema = z.object({
  r: z.number().int().min(0),
  c: z.number().int().min(0),
  state: cellStateSchema,
});
export type Cell = z.infer<typeof cellSchema>;

export const gridSnapshotSchema = z.object({
  /** Variable name, e.g. "pad". */
  id: z.string().min(1),
  /** Display label, e.g. "pad (zero padding)". */
  label: z.string().optional(),
  /** 2D; a 1D array is wrapped into one row. */
  data: z.array(z.array(z.number().nullable())),
  /** "uint8", "int64", "bool", "float64", "list". */
  dtype: z.string().optional(),
  cells: z.array(cellSchema).optional(),
});
export type GridSnapshot = z.infer<typeof gridSnapshotSchema>;

export const frameSchema = z.object({
  index: z.number().int().min(0),
  /** Active pseudocode/code line, 1-based. */
  line: z.number().int().min(1).nullable(),
  /** e.g. "Erosi" / "Dilasi" for opening. */
  phase: z.string().optional(),
  /** One sentence explaining the step. */
  narration: z.string().optional(),
  /** Scalar values as strings. */
  vars: z.record(z.string(), z.string()),
  grids: z.array(gridSnapshotSchema),
  /** Large arrays: "shape=(64,64) dtype=uint8 min=0 max=255". */
  summaries: z.record(z.string(), z.string()).optional(),
  /** Cumulative output (Playground). */
  stdout: z.string().optional(),
});
export type Frame = z.infer<typeof frameSchema>;

export const TRACE_STATUSES = ['ok', 'error', 'step_limit', 'timeout'] as const;

export const traceSchema = z.object({
  source: z.enum(['builtin', 'playground']),
  /** Pseudocode or user code lines. */
  code: z.array(z.string()),
  frames: z.array(frameSchema),
  status: z.enum(TRACE_STATUSES),
  error: z
    .object({
      line: z.number().int().min(1).nullable(),
      type: z.string(),
      message: z.string(),
    })
    .optional(),
});
export type Trace = z.infer<typeof traceSchema>;
