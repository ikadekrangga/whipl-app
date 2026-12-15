'use client';

import { runTrace } from '@whipl/visualizer-engine/core';
import { RotateCcwIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { type Draft, validateDraft } from '../../components/player/params/draft';
import { fieldsOf } from '../../components/player/params/fields';
import { ParamsForm } from '../../components/player/params/params-form';
import { Player, type PlayerProps } from '../../components/player/player';
import { Button } from '../../components/ui/button';
import { plugins } from '../../lib/visualizer-plugins';
import { useBuiltinTrace } from './use-builtin-trace';

export interface BuiltinVisualizerProps {
  /** Plugin type, e.g. "morph.erosion". */
  type: string;
  /** Starting config, and what Reset returns to; give a new `key` to load another one. */
  config: unknown;
  title: string;
  maxInlineFrames?: number;
  /** Playback reached the last step (see Player). */
  onEnd?: () => void;
  layout?: PlayerProps['layout'];
}

/**
 * A built-in visualizer with its input and parameter form (PRD.md FR-03, US-05). Its plugin
 * must be loaded (usePlugin) before it renders.
 */
export function BuiltinVisualizer(props: BuiltinVisualizerProps) {
  const valid = plugins.get(props.type).configSchema.safeParse(props.config).success;
  // A broken config has no form to show; the player explains the error.
  return valid ? (
    <EditableVisualizer {...props} />
  ) : (
    <Player
      trace={runTrace(plugins.get(props.type), props.config)}
      title={props.title}
      onEnd={props.onEnd}
      layout={props.layout}
    />
  );
}

function EditableVisualizer({
  type,
  config,
  title,
  maxInlineFrames,
  onEnd,
  layout,
}: BuiltinVisualizerProps) {
  const t = useTranslations('player.params');
  const fields = useMemo(() => fieldsOf(plugins.toJsonSchema(type)), [type]);
  const [draft, setDraft] = useState(config as Draft);
  // The last valid config stays on screen while the user fixes the input.
  const [running, setRunning] = useState(config);
  const { errors } = useMemo(() => validateDraft(type, fields, draft), [type, fields, draft]);
  const { trace, pending } = useBuiltinTrace(type, running, maxInlineFrames);

  const change = (next: Draft) => {
    setDraft(next);
    const validated = validateDraft(type, fields, next);
    if (validated.errors.size === 0) setRunning(validated.config);
  };

  let playBlocked: string | undefined;
  if (errors.size > 0) playBlocked = t('blocked');
  else if (pending) playBlocked = t('pending');

  return (
    <div className="grid min-w-0 gap-4">
      <details className="rounded-lg border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 font-medium text-ink">{t('title')}</summary>
        <div className="grid gap-5 border-t border-border p-3 sm:p-4">
          <ParamsForm type={type} fields={fields} draft={draft} errors={errors} onChange={change} />
          <Button variant="outline" className="w-fit" onClick={() => change(config as Draft)}>
            <RotateCcwIcon aria-hidden="true" />
            {t('reset')}
          </Button>
        </div>
      </details>
      <Player trace={trace} title={title} playBlocked={playBlocked} onEnd={onEnd} layout={layout} />
    </div>
  );
}
