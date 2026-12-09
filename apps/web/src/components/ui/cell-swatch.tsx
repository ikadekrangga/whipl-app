import type { CellState } from '@whipl/ui-tokens';
import { CheckIcon, XIcon } from 'lucide-react';

import { cn } from '../../lib/utils';

// Literal class names per state, so Tailwind finds them. Each state has a colour and a
// non-colour marker (PRD.md §11, @whipl/ui-tokens cellStateMarkers).
const stateClasses: Record<CellState, string> = {
  current: 'bg-cell-current-fill border-[3px] border-cell-current-mark',
  window: 'bg-cell-window-fill border-2 border-dashed border-cell-window-mark',
  read: 'bg-cell-read-fill border border-border',
  written: 'bg-cell-written-fill border border-border',
  match: 'bg-cell-match-fill border border-border',
  mismatch: 'bg-cell-mismatch-fill border border-border',
};

/** One grid cell drawn in a state; the label is given by the surrounding text. */
export function CellSwatch({ state, value }: { state: CellState; value: number }) {
  return (
    <span
      aria-hidden="true"
      data-state={state}
      className={cn(
        'relative inline-flex size-12 shrink-0 items-center justify-center rounded-sm font-mono text-lg text-ink tabular-nums',
        stateClasses[state],
      )}
    >
      {value}
      {state === 'read' ? (
        <span className="absolute top-1 right-1 size-2 rounded-full bg-cell-read-mark" />
      ) : null}
      {state === 'written' || state === 'match' ? (
        <CheckIcon
          strokeWidth={3}
          className={cn(
            'absolute top-0.5 right-0.5 size-3.5',
            state === 'written' ? 'text-cell-written-mark' : 'text-cell-match-mark',
          )}
        />
      ) : null}
      {state === 'mismatch' ? (
        <XIcon
          strokeWidth={3}
          className="absolute top-0.5 right-0.5 size-3.5 text-cell-mismatch-mark"
        />
      ) : null}
    </span>
  );
}
