'use client';

import { runTrace, type Trace } from '@whipl/visualizer-engine/core';
import { useEffect, useMemo, useState } from 'react';

import { plugins } from '../../lib/visualizer-plugins';
import type { TraceRequest } from './trace.worker';

/** Longer traces are generated in a Web Worker, so the page stays responsive (T8.2). */
export const MAX_INLINE_FRAMES = 1000;

export interface BuiltinTrace {
  trace: Trace;
  /** True while the worker is still producing the full trace; `trace` is then its beginning. */
  pending: boolean;
}

/**
 * Runs a built-in plugin in the browser whenever its (valid) config changes. The length is not
 * known beforehand: the run starts here, and one that passes `maxInlineFrames` moves to a worker.
 */
export function useBuiltinTrace(
  type: string,
  config: unknown,
  maxInlineFrames: number = MAX_INLINE_FRAMES,
): BuiltinTrace {
  const inline = useMemo(
    () => runTrace(plugins.get(type), config, maxInlineFrames),
    [type, config, maxInlineFrames],
  );
  // The beginning of a long trace is not a trace that hit the step limit.
  const beginning = useMemo<Trace>(() => ({ ...inline, status: 'ok' }), [inline]);
  const [full, setFull] = useState<{ inline: Trace; trace: Trace } | null>(null);
  const tooLong = inline.status === 'step_limit';

  useEffect(() => {
    if (!tooLong) return undefined;
    const worker = new Worker(new URL('./trace.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Trace>) => setFull({ inline, trace: data });
    // A worker that cannot start (e.g. blocked) must not cost the user the result.
    worker.onerror = () => setFull({ inline, trace: runTrace(plugins.get(type), config) });
    worker.postMessage({ type, config } satisfies TraceRequest);
    return () => worker.terminate();
  }, [tooLong, inline, type, config]);

  if (!tooLong) return { trace: inline, pending: false };
  return full?.inline === inline
    ? { trace: full.trace, pending: false }
    : { trace: beginning, pending: true };
}
