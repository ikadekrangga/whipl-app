'use client';

import { KERNEL_PRESETS } from '@whipl/visualizer-engine/core';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { EditorFrame, FieldErrors, SelectField } from './controls';
import { type DraftErrors, type DraftMatrix, resizeCentred } from './draft';
import type { KernelField } from './fields';
import { NumberGrid, withCell } from './matrix-inputs';

type Preset = keyof typeof KERNEL_PRESETS;
const PRESETS = Object.keys(KERNEL_PRESETS) as Preset[];
const SIZES = ['3', '5'].map((size) => ({ value: size, label: `${size}×${size}` }));

const sameMatrix = (a: DraftMatrix, b: DraftMatrix) => JSON.stringify(a) === JSON.stringify(b);

/** A 3×3 or 5×5 kernel: a lesson preset, or any values from −99 to 99. */
export function KernelEditor({
  field,
  title,
  value,
  errors,
  onChange,
}: {
  field: KernelField;
  title: string;
  value: DraftMatrix;
  errors: DraftErrors;
  onChange: (next: DraftMatrix) => void;
}) {
  const t = useTranslations('player.params');
  const id = useId();
  const preset = PRESETS.find((name) => sameMatrix(KERNEL_PRESETS[name], value)) ?? 'custom';

  return (
    <EditorFrame title={title}>
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          id={`${id}-preset`}
          label={t('preset')}
          value={preset}
          options={[...PRESETS, 'custom' as const].map((name) => ({
            value: name,
            label: t(`presets.${name}`),
          }))}
          onChange={(next) => {
            // "custom" describes the current values; choosing it changes nothing.
            const chosen = PRESETS.find((name) => name === next);
            if (chosen !== undefined) onChange(KERNEL_PRESETS[chosen]);
          }}
        />
        <SelectField
          id={`${id}-size`}
          label={t('size')}
          value={String(value.length)}
          options={SIZES}
          onChange={(next) => onChange(resizeCentred(value, Number(next), 0))}
        />
      </div>
      <NumberGrid
        matrix={value}
        label={title}
        path={field.name}
        errors={errors}
        errorId={`${id}-errors`}
        onCellChange={(r, c, next) => onChange(withCell(value, r, c, next))}
        wide
      />
      <FieldErrors id={`${id}-errors`} errors={errors} path={field.name} />
    </EditorFrame>
  );
}
