import type { CellState, GridSnapshot } from '@whipl/visualizer-engine';

/** When a cell has several states (a window cell that also matches), the fill comes from the
 * first of these; the markers of every state are still drawn. */
const FILL_PRIORITY: readonly CellState[] = [
  'current',
  'mismatch',
  'match',
  'written',
  'read',
  'window',
];

/** States per cell, keyed `r,c`, in fill-priority order. */
export function cellStates(grid: GridSnapshot): Map<string, CellState[]> {
  const byCell = new Map<string, Set<CellState>>();
  for (const { r, c, state } of grid.cells ?? []) {
    const key = `${r},${c}`;
    const states = byCell.get(key) ?? new Set<CellState>();
    states.add(state);
    byCell.set(key, states);
  }
  const ordered = new Map<string, CellState[]>();
  for (const [key, states] of byCell) {
    ordered.set(
      key,
      FILL_PRIORITY.filter((state) => states.has(state)),
    );
  }
  return ordered;
}

/** A cell value as shown: integers as they are, other numbers to at most 2 decimals. */
export function formatValue(value: number | null): string {
  if (value === null) return '';
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(2)));
}
