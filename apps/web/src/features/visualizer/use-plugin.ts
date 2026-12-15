'use client';

import type { RegisteredPlugin } from '@whipl/visualizer-engine/core';
import { useEffect, useState } from 'react';

import { loadPlugin } from '../../lib/visualizer-plugins';

export type PluginState =
  | { status: 'loading' }
  | { status: 'ready'; plugin: RegisteredPlugin }
  /** The frontend has no plugin of this type. */
  | { status: 'unknown' }
  /** Its code could not be downloaded. */
  | { status: 'failed' };

/** Loads the plugin group of a visualizer type on first use. */
export function usePlugin(type: string): PluginState {
  const [state, setState] = useState<PluginState & { type: string }>({ type, status: 'loading' });
  useEffect(() => {
    let current = true;
    loadPlugin(type).then(
      (plugin) => {
        if (current) {
          setState(
            plugin === null ? { type, status: 'unknown' } : { type, status: 'ready', plugin },
          );
        }
      },
      () => {
        if (current) setState({ type, status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [type]);
  return state.type === type ? state : { status: 'loading' };
}
