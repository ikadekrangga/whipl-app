/** Cell states of a grid snapshot (SYSTEM_ARCHITECTURE.md §5.1). */
export const CELL_STATES = ['current', 'window', 'read', 'written', 'match', 'mismatch'] as const;

export type CellState = (typeof CELL_STATES)[number];
