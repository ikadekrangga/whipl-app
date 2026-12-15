import { plugins } from '../../../lib/visualizer-plugins';

import type { Field, MatrixField, NumberField } from './fields';

// The form edits a draft: the plugin's config, where a number the user typed is kept as text
// until it is valid. Untouched numbers stay exact (a 1/9 kernel is not rounded by its display).

export type DraftNumber = number | string;
export type DraftMatrix = DraftNumber[][];
export type Draft = Readonly<Record<string, unknown>>;

export type DraftError =
  | { code: 'number' | 'integer' }
  | { code: 'range'; min: number; max: number }
  /** A rule of the plugin itself, with its own (Indonesian) message. */
  | { code: 'rule'; message: string };

/** Errors keyed by config path, e.g. "image.0.2" or "seed.y". */
export type DraftErrors = ReadonlyMap<string, DraftError>;

export interface Validated {
  /** The config to run; null while something is invalid. */
  config: unknown;
  errors: DraftErrors;
}

/** Typed text → number; a decimal comma is fine. NaN when it is not a number. */
export function toNumber(value: DraftNumber): number {
  if (typeof value === 'number') return value;
  const text = value.trim().replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : Number.NaN;
}

function resolve(field: Field, value: unknown): unknown {
  switch (field.kind) {
    case 'matrix':
    case 'kernel':
      return (value as DraftMatrix).map((row) => row.map(toNumber));
    case 'number':
      return toNumber(value as DraftNumber);
    case 'group':
      return resolveAll(field.fields, value as Draft);
    default:
      return value;
  }
}

function resolveAll(fields: readonly Field[], draft: Draft): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.name, resolve(field, draft[field.name])]));
}

/** The range rule at a path, when the path points at a number. */
function numberAt(
  fields: readonly Field[],
  config: unknown,
  path: readonly PropertyKey[],
): { rule: NumberField; value: number } | null {
  let field: Field | undefined;
  let candidates = fields;
  let value = config;
  for (const key of path) {
    const inGroup = candidates.find((candidate) => candidate.name === key);
    if (inGroup !== undefined) {
      field = inGroup;
      candidates = inGroup.kind === 'group' ? inGroup.fields : [];
    }
    value = (value as Record<PropertyKey, unknown> | undefined)?.[key];
  }
  return field !== undefined && 'min' in field && typeof value === 'number'
    ? { rule: field, value }
    : null;
}

function describe(
  fields: readonly Field[],
  config: unknown,
  path: readonly PropertyKey[],
  message: string,
): DraftError {
  const target = numberAt(fields, config, path);
  if (target !== null) {
    const { rule, value } = target;
    if (Number.isNaN(value)) return { code: 'number' };
    if (value < rule.min || value > rule.max) {
      return { code: 'range', min: rule.min, max: rule.max };
    }
    if (rule.integer && !Number.isInteger(value)) return { code: 'integer' };
  }
  return { code: 'rule', message };
}

/** Checks a draft with the plugin's own configSchema, the same rules the API applies. */
export function validateDraft(type: string, fields: readonly Field[], draft: Draft): Validated {
  const config = resolveAll(fields, draft);
  const parsed = plugins.get(type).configSchema.safeParse(config);
  if (parsed.success) return { config: parsed.data, errors: new Map() };
  const errors = new Map<string, DraftError>();
  for (const { path, message } of parsed.error.issues) {
    const key = path.join('.');
    if (!errors.has(key)) errors.set(key, describe(fields, config, path, message));
  }
  // A plugin's rules compare values ("seed outside the image"); they say something useful only
  // once every number is right.
  const numberErrors = [...errors].filter(([, error]) => error.code !== 'rule');
  return { config: null, errors: numberErrors.length > 0 ? new Map(numberErrors) : errors };
}

/** Errors at a path and below it. */
export function errorsUnder(errors: DraftErrors, path: string): DraftError[] {
  return [...errors]
    .filter(([key]) => key === path || key.startsWith(`${path}.`))
    .map(([, e]) => e);
}

/** Keeps the overlapping cells; new cells get `fill`. */
export function resizeMatrix(
  matrix: DraftMatrix,
  rows: number,
  columns: number,
  fill: number,
): DraftMatrix {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: columns }, (_, c) => matrix[r]?.[c] ?? fill),
  );
}

/** Resizes a square kernel or structuring element around its centre. */
export function resizeCentred<T>(matrix: readonly (readonly T[])[], size: number, fill: T): T[][] {
  const shift = (matrix.length - size) / 2;
  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => matrix[r + shift]?.[c + shift] ?? fill),
  );
}

const ATTEMPTS = 50;

/**
 * A new random matrix of the same size that the plugin accepts (US-05 AC2). Some plugins
 * narrow the range or look at the pixels (Otsu with 8 levels, a seed on the background), so
 * candidates are checked, with smaller maxima when the full range is never valid.
 */
export function randomizeMatrix(
  type: string,
  fields: readonly Field[],
  field: MatrixField,
  draft: Draft,
): Draft {
  const current = draft[field.name] as DraftMatrix;
  let fallback = draft;
  for (const max of [field.max, 15, 7, 1].filter((m, i) => i === 0 || m < field.max)) {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const matrix = current.map((row) =>
        row.map(() => field.min + Math.floor(Math.random() * (max - field.min + 1))),
      );
      const next = { ...draft, [field.name]: matrix };
      const { errors } = validateDraft(type, fields, next);
      if (errors.size === 0) return next;
      // Another field is wrong (e.g. half-typed): a matrix without errors of its own will do.
      if (fallback === draft && errorsUnder(errors, field.name).length === 0) fallback = next;
    }
  }
  return fallback;
}
