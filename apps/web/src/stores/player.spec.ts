import type { Trace } from '@whipl/visualizer-engine';
import { describe, expect, it } from 'vitest';

import { createPlayerStore, lastIndex } from './player';

function trace(frames: number): Trace {
  return {
    source: 'builtin',
    code: ['x'],
    status: 'ok',
    frames: Array.from({ length: frames }, (_, index) => ({ index, line: 1, vars: {}, grids: [] })),
  };
}

describe('player store', () => {
  it('clamps steps to the trace', () => {
    const store = createPlayerStore(trace(5));
    store.getState().step(-1);
    expect(store.getState().index).toBe(0);
    store.getState().goTo(99);
    expect(store.getState().index).toBe(4);
    expect(lastIndex(trace(0))).toBe(0);
  });

  it('stops playing at the last step and replays from the start', () => {
    const store = createPlayerStore(trace(3));
    store.getState().togglePlay();
    expect(store.getState().playing).toBe(true);
    store.getState().step(5);
    expect(store.getState()).toMatchObject({ index: 2, playing: false });
    store.getState().togglePlay();
    expect(store.getState()).toMatchObject({ index: 0, playing: true });
    store.getState().pause();
    expect(store.getState().playing).toBe(false);
  });

  it('does not play a single-frame trace', () => {
    const store = createPlayerStore(trace(1));
    store.getState().togglePlay();
    expect(store.getState().playing).toBe(false);
  });

  it('starts a new trace at step 0, paused', () => {
    const store = createPlayerStore(trace(5));
    store.getState().goTo(3);
    store.getState().togglePlay();
    store.getState().setSpeed(4);
    store.getState().load(trace(2));
    expect(store.getState()).toMatchObject({ index: 0, playing: false, speed: 4 });
  });
});
