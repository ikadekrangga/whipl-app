/**
 * Non-colour markers for each cell state (PRD.md §11). Every state must be
 * distinguishable without colour; colour values are defined in T7.1.
 */
export const cellStateMarkers = {
  current: 'thick-border',
  window: 'dashed-border',
  read: 'corner-dot',
  written: 'check-icon',
  match: 'check-icon',
  mismatch: 'cross-icon',
} as const;
