'use client';

import { useTranslations } from 'next-intl';

import { cn } from '../../../lib/utils';
import type { DraftErrors, DraftMatrix, DraftNumber } from './draft';

interface GridProps {
  matrix: DraftMatrix;
  /** What the cells belong to, e.g. "Citra". */
  label: string;
  onCellChange: (r: number, c: number, value: DraftNumber) => void;
}

const gridClass = 'grid w-max gap-0.5 [--cell:clamp(1.75rem,8vw,2.5rem)]';
const cellClass =
  'size-(--cell) rounded-sm border border-border-strong bg-surface text-center font-mono text-sm text-ink tabular-nums';

function columnsOf(matrix: DraftMatrix) {
  return { gridTemplateColumns: `repeat(${matrix[0]?.length ?? 0}, var(--cell))` };
}

/** A stored fraction (1/9) shows 3 decimals; what the user typed is shown as typed. */
function display(value: DraftNumber): string {
  return typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : value;
}

/** Editable numbers; an invalid cell gets a thick red edge, aria-invalid and the message. */
export function NumberGrid({
  matrix,
  label,
  onCellChange,
  path,
  errors,
  errorId,
  wide = false,
}: GridProps & { path: string; errors: DraftErrors; errorId: string; wide?: boolean }) {
  const t = useTranslations('player.params');
  return (
    <div className="overflow-x-auto p-1">
      <div
        role="group"
        aria-label={t('cells', { name: label })}
        className={cn(gridClass, wide && '[--cell:clamp(2.75rem,14vw,3.25rem)]')}
        style={columnsOf(matrix)}
      >
        {matrix.map((row, r) =>
          row.map((value, c) => {
            const invalid = errors.has(`${path}.${r}.${c}`);
            return (
              <input
                key={`${r},${c}`}
                type="text"
                inputMode={wide ? 'text' : 'numeric'}
                autoComplete="off"
                value={display(value)}
                aria-label={t('cell', { r, c })}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? errorId : undefined}
                onFocus={(event) => event.target.select()}
                onChange={(event) => onCellChange(r, c, event.target.value)}
                className={cn(cellClass, wide && 'h-10', invalid && 'border-2 border-danger')}
              />
            );
          }),
        )}
      </div>
    </div>
  );
}

/** 0/1 cells that flip on click; the value is the cell's text, so colour is only a help. */
export function ToggleGrid({ matrix, label, onCellChange }: GridProps) {
  const t = useTranslations('player.params');
  return (
    <div className="overflow-x-auto p-1">
      <div
        role="group"
        aria-label={t('cells', { name: label })}
        className={gridClass}
        style={columnsOf(matrix)}
      >
        {matrix.map((row, r) =>
          row.map((value, c) => (
            <button
              key={`${r},${c}`}
              type="button"
              aria-label={t('toggle', { r, c, value })}
              onClick={() => onCellChange(r, c, value === 1 ? 0 : 1)}
              className={cn(
                cellClass,
                'cursor-pointer hover:border-accent',
                value === 1 && 'border-accent bg-accent text-accent-ink',
              )}
            >
              {value}
            </button>
          )),
        )}
      </div>
    </div>
  );
}

export function withCell(
  matrix: DraftMatrix,
  r: number,
  c: number,
  value: DraftNumber,
): DraftMatrix {
  return matrix.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row));
}
