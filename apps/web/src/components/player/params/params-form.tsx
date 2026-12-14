'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Input } from '../../ui/input';
import { FieldErrors, SelectField } from './controls';
import { type Draft, type DraftErrors, type DraftMatrix, randomizeMatrix } from './draft';
import type { Field } from './fields';
import { KernelEditor } from './kernel-editor';
import { MatrixEditor } from './matrix-editor';
import { type SE, SEEditor } from './se-editor';

type Params = ReturnType<typeof useTranslations<'player.params'>>;

/** The translation of a config name or option; a name without one is shown as it is. */
function labelOf(t: Params, group: 'fields' | 'options', name: string): string {
  const key = `${group}.${name}` as Parameters<Params['has']>[0];
  return t.has(key) ? t(key as 'title') : name;
}

interface FieldsProps {
  fields: readonly Field[];
  draft: Draft;
  errors: DraftErrors;
  onChange: (next: Draft) => void;
  /** Config path of the group, with its dot: "" or "seed.". */
  prefix?: string;
}

const isEditor = (field: Field) => ['matrix', 'kernel', 'se'].includes(field.kind);

/**
 * The parameter form of any plugin, generated from its config fields. Values are cast per
 * field kind: the draft starts as a config that passed configSchema (BuiltinVisualizer).
 */
export function ParamsForm({ type, ...props }: FieldsProps & { type: string }) {
  const t = useTranslations('player.params');
  const { fields, draft, errors, onChange } = props;
  const titleOf = (field: Field) => labelOf(t, 'fields', field.name);
  const simple = fields.filter((field) => !isEditor(field));

  return (
    <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
      {fields.filter(isEditor).map((field) => {
        const title = titleOf(field);
        const set = (value: unknown) => onChange({ ...draft, [field.name]: value });
        const value = draft[field.name];
        if (field.kind === 'matrix') {
          return (
            <MatrixEditor
              key={field.name}
              field={field}
              title={title}
              value={value as DraftMatrix}
              errors={errors}
              onChange={set}
              onRandomize={() => onChange(randomizeMatrix(type, fields, field, draft))}
            />
          );
        }
        if (field.kind === 'kernel') {
          return (
            <KernelEditor
              key={field.name}
              field={field}
              title={title}
              value={value as DraftMatrix}
              errors={errors}
              onChange={set}
            />
          );
        }
        return (
          <SEEditor
            key={field.name}
            name={field.name}
            title={title}
            value={value as SE}
            errors={errors}
            onChange={set}
          />
        );
      })}
      {simple.length === 0 ? null : (
        <div className="flex min-w-0 flex-wrap items-start gap-4">
          <SimpleFields {...props} fields={simple} />
        </div>
      )}
    </div>
  );
}

function SimpleFields({ fields, draft, errors, onChange, prefix = '' }: FieldsProps) {
  const t = useTranslations('player.params');
  const id = useId();
  return fields.map((field) => {
    const label = labelOf(t, 'fields', field.name);
    const value = draft[field.name];
    const set = (next: unknown) => onChange({ ...draft, [field.name]: next });
    const fieldId = `${id}-${field.name}`;
    const path = `${prefix}${field.name}`;

    if (field.kind === 'choice') {
      return (
        <SelectField
          key={field.name}
          id={fieldId}
          label={label}
          value={String(value)}
          options={field.options.map((option) => ({
            value: String(option),
            label: labelOf(t, 'options', String(option)),
          }))}
          onChange={(next) => set(field.options.find((option) => String(option) === next))}
        />
      );
    }
    if (field.kind === 'boolean') {
      return (
        <label key={field.name} className="flex min-h-11 items-center gap-2 self-end text-sm">
          <input
            type="checkbox"
            checked={value === true}
            onChange={(event) => set(event.target.checked)}
            className="size-5 accent-(--color-accent)"
          />
          {label}
        </label>
      );
    }
    if (field.kind === 'group') {
      return (
        <fieldset key={field.name} className="grid gap-1">
          <legend className="text-sm font-semibold text-ink">{label}</legend>
          <div className="flex flex-wrap items-start gap-3">
            <SimpleFields
              fields={field.fields}
              draft={value as Draft}
              errors={errors}
              onChange={set}
              prefix={`${path}.`}
            />
          </div>
          {/* A rule about the pair (e.g. "outside the image"); each number shows its own. */}
          {errors.has(path) ? (
            <FieldErrors id={`${fieldId}-error`} errors={errors} path={path} />
          ) : null}
        </fieldset>
      );
    }
    const invalid = errors.has(path);
    return (
      <div key={field.name} className="grid max-w-52 content-start gap-1">
        <label htmlFor={fieldId} className="text-sm font-medium text-ink">
          {label}
        </label>
        <Input
          id={fieldId}
          inputMode="decimal"
          autoComplete="off"
          value={String(value)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${fieldId}-error` : undefined}
          onChange={(event) => set(event.target.value)}
          className="w-24"
        />
        <FieldErrors id={`${fieldId}-error`} errors={errors} path={path} />
      </div>
    );
  });
}
