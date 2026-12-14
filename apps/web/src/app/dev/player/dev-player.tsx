'use client';

import { useMemo } from 'react';

import { Player } from '../../../components/player/player';
import { type Fixture, fixtureTrace } from './fixtures';

// The perf fixture steps every 64 ms at 1×, so at 4× it advances about once per display frame.
const BASE_STEP_MS: Record<Fixture, number> = { erosion: 500, perf: 64 };

/** Builds the fixture in the browser, as lessons will (T8.2), instead of shipping 2,000 frames in the HTML. */
export function DevPlayer({ fixture, title }: { fixture: Fixture; title: string }) {
  const trace = useMemo(() => fixtureTrace(fixture), [fixture]);
  return <Player trace={trace} title={title} baseStepMs={BASE_STEP_MS[fixture]} />;
}
