'use client';

import { ShuffleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '../../ui/button';
import { EditorFrame, FieldErrors, SelectField } from './controls';
import { type DraftErrors, type DraftMatrix, resizeMatrix } from './draft';
import type { MatrixField } from './fields';
import { NumberGrid, ToggleGrid, withCell } from './matrix-inputs';

/** The sizes PRD.md FR-03 offers start at 3×3, even where a plugin also accepts 2. */
const SMALLEST_OFFERED = 3;

/** An image: click a cell to type a value, or to flip 0/1 in a binary image. */
export function MatrixEditor({
  field,
  title,
  value,
  errors,
  onChange,
  onRandomize,
}: {
  field: MatrixField;
  title: string;
  value: DraftMatrix;
  errors: DraftErrors;
  onChange: (next: DraftMatrix) => void;
  onRandomize: () => void;
}) {
  const t = useTranslations('player.params');
  const id = useId();
  const rows = value.length;
  const columns = value[0]?.length ?? 0;
  const binary = field.min === 0 && field.max === 1;
  const sizes = (current: number) => {
    const from = Math.min(current, Math.max(field.minSize, SMALLEST_OFFERED));
    return Array.from({ length: field.maxSize - from + 1 }, (_, i) => String(from + i)).map(
      (size) => ({ value: size, label: size }),
    );
  };

  return (
    <EditorFrame title={title}>
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          id={`${id}-rows`}
          label={t('rows')}
          value={String(rows)}
          options={sizes(rows)}
          onChange={(next) => onChange(resizeMatrix(value, Number(next), columns, field.min))}
        />
        <SelectField
          id={`${id}-columns`}
          label={t('columns')}
          value={String(columns)}
          options={sizes(columns)}
          onChange={(next) => onChange(resizeMatrix(value, rows, Number(next), field.min))}
        />
        <Button variant="outline" onClick={onRandomize}>
          <ShuffleIcon aria-hidden="true" />
          {t('randomize')}
        </Button>
      </div>
      {binary ? (
        <ToggleGrid
          matrix={value}
          label={title}
          onCellChange={(r, c, next) => onChange(withCell(value, r, c, next))}
        />
      ) : (
        <NumberGrid
          matrix={value}
          label={title}
          path={field.name}
          errors={errors}
          errorId={`${id}-errors`}
          onCellChange={(r, c, next) => onChange(withCell(value, r, c, next))}
        />
      )}
      <FieldErrors id={`${id}-errors`} errors={errors} path={field.name} />
    </EditorFrame>
  );
}
