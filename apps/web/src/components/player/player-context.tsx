'use client';

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';

import {
  type PlayerActions,
  type PlayerState,
  type PlayerStore,
  createPlayerStore,
} from '../../stores/player';
import type { Trace } from '@whipl/visualizer-engine';

const PlayerStoreContext = createContext<PlayerStore | null>(null);

/** Gives the player below its own store; a new `trace` is loaded and starts at step 0. */
export function PlayerProvider({ trace, children }: { trace: Trace; children: ReactNode }) {
  const [store] = useState(() => createPlayerStore(trace));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    store.getState().load(trace);
  }, [store, trace]);
  return <PlayerStoreContext.Provider value={store}>{children}</PlayerStoreContext.Provider>;
}

export function usePlayerStore(): PlayerStore {
  const store = useContext(PlayerStoreContext);
  if (store === null) throw new Error('usePlayer must be used inside <PlayerProvider>');
  return store;
}

/** Subscribes to one slice of the player state, re-rendering only when it changes. */
export function usePlayer<T>(selector: (state: PlayerState & PlayerActions) => T): T {
  return useStore(usePlayerStore(), selector);
}
