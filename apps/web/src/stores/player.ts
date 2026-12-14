import type { Trace } from '@whipl/visualizer-engine';
import { createStore, type StoreApi } from 'zustand/vanilla';

// Player state (SYSTEM_ARCHITECTURE.md §5.3). One store per player instance, so a lesson can
// show several visualizers side by side.

/** Playback speeds offered by the speed slider (PRD.md FR-03: 0.25×–4×). */
export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export interface PlayerState {
  trace: Trace;
  index: number;
  playing: boolean;
  speed: Speed;
}

export interface PlayerActions {
  /** Moves to a step, clamped to the trace; stops playback when it reaches the end. */
  goTo: (index: number) => void;
  step: (delta: number) => void;
  /** Starts playback (from the beginning when at the last step) or pauses it. */
  togglePlay: () => void;
  pause: () => void;
  setSpeed: (speed: Speed) => void;
  /** A new trace (e.g. the input changed) starts again at step 0. */
  load: (trace: Trace) => void;
}

export type PlayerStore = StoreApi<PlayerState & PlayerActions>;

export function lastIndex(trace: Trace): number {
  return Math.max(0, trace.frames.length - 1);
}

export function createPlayerStore(trace: Trace, speed: Speed = 1): PlayerStore {
  return createStore<PlayerState & PlayerActions>()((set, get) => ({
    trace,
    index: 0,
    playing: false,
    speed,
    goTo: (index) => {
      const last = lastIndex(get().trace);
      const next = Math.min(Math.max(0, Math.round(index)), last);
      set({ index: next, playing: get().playing && next < last });
    },
    step: (delta) => {
      get().goTo(get().index + delta);
    },
    togglePlay: () => {
      const { playing, index } = get();
      if (playing) {
        set({ playing: false });
        return;
      }
      const last = lastIndex(get().trace);
      if (last === 0) return;
      set({ playing: true, index: index >= last ? 0 : index });
    },
    pause: () => {
      set({ playing: false });
    },
    setSpeed: (next) => {
      set({ speed: next });
    },
    load: (next) => {
      set({ trace: next, index: 0, playing: false });
    },
  }));
}
