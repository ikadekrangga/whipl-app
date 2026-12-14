'use client';

import type { Trace } from '@whipl/visualizer-engine';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useId, useSyncExternalStore } from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { Controls } from './controls';
import { GridView } from './grid-view';
import { CodePanel, ConsolePanel, NarrationPanel, VarsPanel } from './panels';
import { PlayerProvider, usePlayer, usePlayerStore } from './player-context';
import { BASE_STEP_MS, usePlayback } from './use-playback';

export interface PlayerProps {
  trace: Trace;
  /** Names the player for assistive technology, e.g. the visualizer's title. */
  title: string;
  /** Time per step at 1× speed. */
  baseStepMs?: number;
  /** Why the trace cannot be played now (e.g. invalid input); shown next to a disabled Play. */
  playBlocked?: string | undefined;
}

/** Plays any Trace (PRD.md FR-03): grids, pseudocode, variables, narration and output per step. */
export function Player({ trace, title, baseStepMs = BASE_STEP_MS, playBlocked }: PlayerProps) {
  return (
    <PlayerProvider trace={trace}>
      <PlayerView title={title} baseStepMs={baseStepMs} playBlocked={playBlocked} />
    </PlayerProvider>
  );
}

/** ← and → step, Space plays or pauses, unless the focused control owns the key. */
function isOwnKey(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return true;
  // Radix tabs move with the arrows; a button (tabs included) presses on Space.
  if (target.getAttribute('role') === 'tab') return true;
  return event.key === ' ' && target instanceof HTMLButtonElement;
}

const noSubscribe = () => () => undefined;

/** False in the server HTML and during hydration, true once the controls respond. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

// Below lg the grid and the code share one tab strip; from lg both show side by side.
const panelClass = 'mt-0 grid data-[state=inactive]:hidden lg:data-[state=inactive]:grid';

function PlayerView({
  title,
  baseStepMs,
  playBlocked,
}: {
  title: string;
  baseStepMs: number;
  playBlocked: string | undefined;
}) {
  const t = useTranslations('player');
  const store = usePlayerStore();
  const shortcutsId = useId();
  const hydrated = useHydrated();
  const trace = usePlayer((s) => s.trace);
  const frame = usePlayer((s) => s.trace.frames[s.index]);
  const playing = usePlayer((s) => s.playing);
  usePlayback(baseStepMs);
  const blocked = playBlocked !== undefined;
  useEffect(() => {
    if (blocked) store.getState().pause();
  }, [blocked, store]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || isOwnKey(event)) return;
    const actions = store.getState();
    if (event.key === 'ArrowRight') actions.step(1);
    else if (event.key === 'ArrowLeft') actions.step(-1);
    else if (event.key === ' ') {
      if (!blocked) actions.togglePlay();
    } else return;
    event.preventDefault();
  };

  return (
    <section
      aria-label={t('label', { title })}
      aria-describedby={shortcutsId}
      tabIndex={0}
      data-ready={hydrated || undefined}
      onKeyDown={onKeyDown}
      className="grid gap-4 rounded-lg border border-border bg-surface p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:p-4"
    >
      <p id={shortcutsId} className="sr-only">
        {t('controls.shortcuts')}
      </p>
      <Tabs defaultValue="grid" className="grid gap-3">
        <TabsList aria-label={t('tabs.label')} className="w-fit lg:hidden">
          <TabsTrigger value="grid">{t('tabs.grid')}</TabsTrigger>
          <TabsTrigger value="code">{t('tabs.code')}</TabsTrigger>
        </TabsList>
        <div className="grid gap-4 lg:grid-cols-[minmax(16rem,1fr)_2fr] lg:grid-rows-[auto_1fr]">
          <TabsContent value="code" forceMount className={panelClass}>
            <CodePanel code={trace.code} line={frame?.line ?? null} />
          </TabsContent>
          <TabsContent
            value="grid"
            forceMount
            className={`${panelClass} content-start lg:col-start-2 lg:row-span-2 lg:row-start-1`}
          >
            <div className="flex flex-wrap items-start gap-4">
              {(frame?.grids ?? []).map((grid) => (
                <GridView key={grid.id} grid={grid} />
              ))}
            </div>
          </TabsContent>
          <div className="grid content-start gap-4 md:grid-cols-3 lg:col-start-1 lg:row-start-2 lg:grid-cols-1">
            <NarrationPanel frame={frame} playing={playing} />
            <VarsPanel frame={frame} />
            <ConsolePanel trace={trace} frame={frame} />
          </div>
        </div>
      </Tabs>
      <div className="sticky bottom-0 -mx-3 border-t border-border bg-surface px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:-mx-4 sm:px-4">
        <Controls playBlocked={playBlocked} />
      </div>
    </section>
  );
}
