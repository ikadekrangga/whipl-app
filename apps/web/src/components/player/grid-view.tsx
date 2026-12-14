import type { CellState, GridSnapshot } from '@whipl/visualizer-engine';
import { CheckIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { memo, useMemo } from 'react';

import { cn } from '../../lib/utils';
import { cellStates, formatValue } from './cell-states';

// Literal class names, so Tailwind finds them. Colours and non-colour markers come from the
// cell-state tokens (PRD.md §11): the same look as CellSwatch in the legend.
const fillClasses: Record<CellState, string> = {
  current: 'bg-cell-current-fill',
  window: 'bg-cell-window-fill',
  read: 'bg-cell-read-fill',
  written: 'bg-cell-written-fill',
  match: 'bg-cell-match-fill',
  mismatch: 'bg-cell-mismatch-fill',
};

function borderClass(states: readonly CellState[]): string {
  if (states.includes('current')) return 'border-[3px] border-cell-current-mark';
  if (states.includes('window')) return 'border-2 border-dashed border-cell-window-mark';
  return 'border border-border';
}

interface CellProps {
  value: number | null;
  states: readonly CellState[];
  label: string;
}

function Cell({ value, states, label }: CellProps) {
  const fill = states[0];
  return (
    <div
      role="gridcell"
      aria-label={label}
      data-states={states.join(' ') || undefined}
      className={cn(
        'relative flex size-(--cell) items-center justify-center rounded-sm font-mono text-sm text-ink tabular-nums motion-safe:transition-colors',
        fill === undefined ? 'bg-surface' : fillClasses[fill],
        borderClass(states),
      )}
    >
      <span aria-hidden="true">{formatValue(value)}</span>
      {states.includes('read') ? (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-cell-read-mark"
        />
      ) : null}
      {states.includes('mismatch') ? (
        <XIcon
          aria-hidden="true"
          strokeWidth={3}
          className="absolute top-0 right-0 size-3 text-cell-mismatch-mark"
        />
      ) : states.includes('match') || states.includes('written') ? (
        <CheckIcon
          aria-hidden="true"
          strokeWidth={3}
          className={cn(
            'absolute top-0 right-0 size-3',
            states.includes('match') ? 'text-cell-match-mark' : 'text-cell-written-mark',
          )}
        />
      ) : null}
    </div>
  );
}

/**
 * One array of a frame as a grid (SYSTEM_ARCHITECTURE.md §6: role="grid", every cell labelled
 * "baris r kolom c nilai v, <state>"). Rows and columns are the array's own 0-based indices,
 * as in the code. Memoised per snapshot: an unchanged snapshot is not drawn again.
 */
export const GridView = memo(function GridView({ grid }: { grid: GridSnapshot }) {
  const t = useTranslations('player.grid');
  const states = useMemo(() => cellStates(grid), [grid]);
  const name = grid.label ?? grid.id;
  const columns = grid.data[0]?.length ?? 0;

  return (
    <figure className="grid min-w-0 gap-2">
      <figcaption className="flex items-baseline gap-2 text-sm">
        <span className="font-mono font-medium text-ink">{name}</span>
        {grid.dtype === undefined ? null : (
          <span className="font-mono text-xs text-muted">{grid.dtype}</span>
        )}
      </figcaption>
      <div className="overflow-x-auto pb-1">
        <div
          role="grid"
          aria-readonly="true"
          aria-label={t('label', { name })}
          aria-rowcount={grid.data.length}
          aria-colcount={columns}
          className="grid w-max gap-0.5 [--cell:clamp(1.75rem,8vw,2.5rem)]"
          style={{ gridTemplateColumns: `repeat(${columns}, var(--cell))` }}
        >
          {grid.data.map((row, r) => (
            <div role="row" key={r} className="contents">
              {row.map((value, c) => {
                const cellStatesHere = states.get(`${r},${c}`) ?? [];
                const valueText = value === null ? t('empty') : formatValue(value);
                const stateText = cellStatesHere.map((state) => t(`states.${state}`)).join(', ');
                return (
                  <Cell
                    key={c}
                    value={value}
                    states={cellStatesHere}
                    label={
                      stateText === ''
                        ? t('cell', { r, c, value: valueText })
                        : t('cellWithState', { r, c, value: valueText, states: stateText })
                    }
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
});
