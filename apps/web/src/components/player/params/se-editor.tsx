'use client';

import { seMatrix } from '@whipl/visualizer-engine/core';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { EditorFrame, FieldErrors, SelectField } from './controls';
import { type DraftErrors, resizeCentred } from './draft';
import { ToggleGrid } from './matrix-inputs';

export type SE = Parameters<typeof seMatrix>[0];

const SHAPES = ['square', 'cross', 'custom'] as const;
const SIZES = ['3', '5'].map((size) => ({ value: size, label: `${size}×${size}` }));

/** A structuring element: square, cross, or custom as soon as a cell is flipped. */
export function SEEditor({
  name,
  title,
  value,
  errors,
  onChange,
}: {
  name: string;
  title: string;
  value: SE;
  errors: DraftErrors;
  onChange: (next: SE) => void;
}) {
  const t = useTranslations('player.params');
  const id = useId();
  const cells = seMatrix(value);

  const change = (shape: string, size: number) => {
    if (shape === 'custom') onChange({ shape, cells: resizeCentred(cells, size, 0) });
    else onChange({ shape: shape === 'cross' ? 'cross' : 'square', size: size === 5 ? 5 : 3 });
  };

  return (
    <EditorFrame title={title}>
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          id={`${id}-shape`}
          label={t('shape')}
          value={value.shape}
          options={SHAPES.map((shape) => ({ value: shape, label: t(`shapes.${shape}`) }))}
          onChange={(next) => change(next, cells.length)}
        />
        <SelectField
          id={`${id}-size`}
          label={t('size')}
          value={String(cells.length)}
          options={SIZES}
          onChange={(next) => change(value.shape, Number(next))}
        />
      </div>
      <ToggleGrid
        matrix={cells}
        label={title}
        onCellChange={(r, c, next) =>
          onChange({
            shape: 'custom',
            cells: cells.map((row, i) =>
              row.map((v, j) => (i === r && j === c ? Number(next) : v)),
            ),
          })
        }
      />
      <FieldErrors id={`${id}-errors`} errors={errors} path={name} />
    </EditorFrame>
  );
}
