'use client';

import { useMemo } from 'react';

import { Player } from '../../../components/player/player';
import { BuiltinVisualizer } from '../../../features/visualizer/builtin-visualizer';
import { usePlugin } from '../../../features/visualizer/use-plugin';
import { BUILTIN_FIXTURES, type Fixture, perfTrace } from './fixtures';

/** Steps every 64 ms at 1×, so at 4× it advances about once per display frame. */
function PerfPlayer({ title }: { title: string }) {
  // Built in the browser instead of shipping 2,000 frames in the HTML.
  const trace = useMemo(() => perfTrace(), []);
  return <Player trace={trace} title={title} baseStepMs={64} />;
}

function FixturePlayer({ fixture, title }: { fixture: Exclude<Fixture, 'perf'>; title: string }) {
  const type = BUILTIN_FIXTURES[fixture];
  const state = usePlugin(type);
  if (state.status !== 'ready') return null;
  return (
    <BuiltinVisualizer
      key={fixture}
      type={type}
      config={state.plugin.defaultConfig}
      title={title}
      {...(fixture === 'worker' ? { maxInlineFrames: 10 } : {})}
    />
  );
}

export function DevPlayer({ fixture, title }: { fixture: Fixture; title: string }) {
  if (fixture === 'perf') return <PerfPlayer title={title} />;
  return <FixturePlayer fixture={fixture} title={title} />;
}
