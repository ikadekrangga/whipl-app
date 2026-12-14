'use client';

import { useEffect } from 'react';

import { usePlayerStore } from './player-context';

/** Time per step at 1×; the speed slider divides it (0.25× → 2 s, 4× → 125 ms). */
export const BASE_STEP_MS = 500;

/**
 * Advances the player while it plays, on requestAnimationFrame (SYSTEM_ARCHITECTURE.md §5.3):
 * steps follow the clock, not the timer queue, and a slow frame catches up in one render
 * instead of queueing renders.
 */
export function usePlayback(baseStepMs: number = BASE_STEP_MS): void {
  const store = usePlayerStore();

  useEffect(() => {
    let frame = 0;
    let last = 0;
    let carried = 0;

    const tick = (now: number) => {
      const state = store.getState();
      if (!state.playing) return;
      if (last !== 0) carried += now - last;
      last = now;
      const stepMs = baseStepMs / state.speed;
      if (carried >= stepMs) {
        const steps = Math.floor(carried / stepMs);
        carried -= steps * stepMs;
        state.step(steps);
      }
      if (store.getState().playing) frame = requestAnimationFrame(tick);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      last = 0;
      carried = 0;
      frame = requestAnimationFrame(tick);
    };

    if (store.getState().playing) start();
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.playing && !previous.playing) start();
      if (!state.playing) cancelAnimationFrame(frame);
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [store, baseStepMs]);
}
