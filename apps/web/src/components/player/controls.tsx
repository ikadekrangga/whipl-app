'use client';

import {
  ChevronFirstIcon,
  ChevronLastIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { lastIndex, SPEEDS } from '../../stores/player';
import { Button } from '../ui/button';
import { usePlayer } from './player-context';

const rangeClass = 'h-11 min-w-0 cursor-pointer accent-(--color-accent)';

/** Step, play/pause, speed and scrubber. Every control is a native button or range with a name. */
export function Controls({ playBlocked }: { playBlocked?: string | undefined }) {
  const t = useTranslations('player');
  const index = usePlayer((s) => s.index);
  const last = usePlayer((s) => lastIndex(s.trace));
  const playing = usePlayer((s) => s.playing);
  const speed = usePlayer((s) => s.speed);
  const { goTo, step, togglePlay, setSpeed } = usePlayer((s) => s);
  const stepText = t('step', { index, last });
  const speedIndex = SPEEDS.indexOf(speed);

  return (
    <div role="group" aria-label={t('controls.label')} className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('controls.first')}
            disabled={index === 0}
            onClick={() => goTo(0)}
          >
            <ChevronFirstIcon aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('controls.back')}
            disabled={index === 0}
            onClick={() => step(-1)}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <Button
            size="icon"
            aria-label={playing ? t('controls.pause') : t('controls.play')}
            disabled={last === 0 || playBlocked !== undefined}
            onClick={togglePlay}
          >
            {playing ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('controls.forward')}
            disabled={index === last}
            onClick={() => step(1)}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('controls.last')}
            disabled={index === last}
            onClick={() => goTo(last)}
          >
            <ChevronLastIcon aria-hidden="true" />
          </Button>
        </div>
        <p data-testid="player-step" className="font-mono text-sm text-ink tabular-nums">
          {stepText}
        </p>
        <p role="status" className="text-sm font-medium text-ink empty:hidden">
          {playBlocked}
        </p>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">
          {t('controls.speed')}
          <input
            type="range"
            min={0}
            max={SPEEDS.length - 1}
            step={1}
            value={speedIndex}
            aria-valuetext={t('controls.speedValue', { speed })}
            onChange={(event) => {
              const next = SPEEDS[Number(event.target.value)];
              if (next !== undefined) setSpeed(next);
            }}
            className={`${rangeClass} w-24`}
          />
          <span aria-hidden="true" className="w-10 font-mono text-ink tabular-nums">
            {t('controls.speedValue', { speed })}
          </span>
        </label>
      </div>
      <input
        type="range"
        min={0}
        max={last}
        step={1}
        value={index}
        aria-label={t('controls.scrubber')}
        aria-valuetext={stepText}
        onChange={(event) => goTo(Number(event.target.value))}
        className={`${rangeClass} w-full`}
      />
    </div>
  );
}
