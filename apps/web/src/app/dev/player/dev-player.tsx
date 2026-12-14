'use client';

import { registry } from '@whipl/visualizer-engine';
import { useMemo } from 'react';

import { Player } from '../../../components/player/player';
import { BuiltinVisualizer } from '../../../features/visualizer/builtin-visualizer';
import { BUILTIN_FIXTURES, type Fixture, perfTrace } from './fixtures';

/** Steps every 64 ms at 1×, so at 4× it advances about once per display frame. */
function PerfPlayer({ title }: { title: string }) {
  // Built in the browser instead of shipping 2,000 frames in the HTML.
  const trace = useMemo(() => perfTrace(), []);
  return <Player trace={trace} title={title} baseStepMs={64} />;
}

export function DevPlayer({ fixture, title }: { fixture: Fixture; title: string }) {
  if (fixture === 'perf') return <PerfPlayer title={title} />;
  const type = BUILTIN_FIXTURES[fixture];
  return (
    <BuiltinVisualizer
      key={fixture}
      type={type}
      config={registry.get(type).defaultConfig}
      title={title}
      {...(fixture === 'worker' ? { maxInlineFrames: 10 } : {})}
    />
  );
}
