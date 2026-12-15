import { registry, runPlugin, type Trace } from '@whipl/visualizer-engine';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import messages from '../../../messages/id.json';
import { locale, timeZone } from '../../lib/i18n/config';

import { renderWithIntl } from '../../test/render';
import { Player } from './player';

const erosion = runPlugin('morph.erosion', registry.get('morph.erosion').defaultConfig);
const last = erosion.frames.length - 1;

function renderPlayer(trace: Trace = erosion, baseStepMs?: number) {
  return renderWithIntl(
    <Player trace={trace} title="Erosi" {...(baseStepMs === undefined ? {} : { baseStepMs })} />,
  );
}

const stepText = () => screen.getByTestId('player-step').textContent;
const button = (name: string) => screen.getByRole('button', { name });

afterEach(() => {
  vi.useRealTimers();
});

describe('Player', () => {
  // About 0.7 s alone, but over 5 s when turbo runs lint, typecheck and build beside it.
  it(
    'steps forward and back, and shows the step, the code line and the window (US-04 AC1)',
    { timeout: 15_000 },
    () => {
      renderPlayer();
      expect(stepText()).toBe(`Langkah 0 dari ${last}`);
      expect(button('Mundur satu langkah')).toHaveProperty('disabled', true);

      for (let i = 0; i < 3; i++) fireEvent.click(button('Maju satu langkah'));
      expect(stepText()).toBe(`Langkah 3 dari ${last}`);

      const frame = erosion.frames[3];
      const current = screen
        .getAllByRole('listitem')
        .filter((li) => li.getAttribute('aria-current'));
      expect(current).toHaveLength(1);
      expect(current[0]?.textContent).toContain(erosion.code[(frame?.line ?? 0) - 1]);

      const pad = screen.getByRole('grid', { name: 'Grid A (padding 0)' });
      const windowCells = within(pad)
        .getAllByRole('gridcell')
        .filter((cell) => cell.getAttribute('data-states')?.includes('window'));
      expect(windowCells).toHaveLength(9);
      expect(windowCells[0]?.getAttribute('aria-label')).toMatch(
        /^baris \d+ kolom \d+ nilai \d+, .*dalam jendela/,
      );

      fireEvent.click(button('Mundur satu langkah'));
      expect(stepText()).toBe(`Langkah 2 dari ${last}`);
      fireEvent.click(button('Ke langkah terakhir'));
      expect(stepText()).toBe(`Langkah ${last} dari ${last}`);
      fireEvent.click(button('Ke langkah pertama'));
      expect(stepText()).toBe(`Langkah 0 dari ${last}`);
    },
  );

  it('plays on requestAnimationFrame at the chosen speed and stops at the last step (US-04 AC2)', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    renderPlayer(erosion, 100);

    fireEvent.change(screen.getByRole('slider', { name: 'Kecepatan' }), { target: { value: '3' } });
    fireEvent.click(button('Putar'));
    expect(button('Jeda')).toBeTruthy();

    // 2× of 100 ms: one step per 50 ms.
    act(() => {
      vi.advanceTimersByTime(16 + 500);
    });
    const index = Number(/\d+/.exec(stepText() ?? '')?.[0]);
    expect(index).toBeGreaterThanOrEqual(9);
    expect(index).toBeLessThanOrEqual(11);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(stepText()).toBe(`Langkah ${last} dari ${last}`);
    expect(button('Putar')).toBeTruthy();
  });

  it('pauses where it is', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    renderPlayer(erosion, 100);
    fireEvent.click(button('Putar'));
    act(() => {
      vi.advanceTimersByTime(16 + 300);
    });
    fireEvent.click(button('Jeda'));
    const paused = stepText();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(stepText()).toBe(paused);
    expect(paused).not.toBe(`Langkah 0 dari ${last}`);
  });

  it('steps with ← and → and plays with Space when the player has focus (US-04 AC4)', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    renderPlayer();
    const player = screen.getByRole('region', { name: 'Pemutar visualisasi Erosi' });
    expect(player.dataset['ready']).toBe('true');
    player.focus();
    fireEvent.keyDown(player, { key: 'ArrowRight' });
    fireEvent.keyDown(player, { key: 'ArrowRight' });
    expect(stepText()).toBe(`Langkah 2 dari ${last}`);
    fireEvent.keyDown(player, { key: 'ArrowLeft' });
    expect(stepText()).toBe(`Langkah 1 dari ${last}`);

    fireEvent.keyDown(player, { key: ' ' });
    expect(button('Jeda')).toBeTruthy();
    fireEvent.keyDown(player, { key: ' ' });
    expect(button('Putar')).toBeTruthy();

    // A modified key or a key the focused control owns is left alone.
    fireEvent.keyDown(player, { key: 'ArrowRight', ctrlKey: true });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Posisi langkah' }), {
      key: 'ArrowRight',
    });
    fireEvent.keyDown(button('Putar'), { key: ' ' });
    expect(stepText()).toBe(`Langkah 1 dari ${last}`);
    expect(button('Putar')).toBeTruthy();
  });

  it('seeks with the scrubber and names its value', () => {
    renderPlayer();
    const scrubber = screen.getByRole('slider', { name: 'Posisi langkah' });
    fireEvent.change(scrubber, { target: { value: '7' } });
    expect(stepText()).toBe(`Langkah 7 dari ${last}`);
    expect(scrubber.getAttribute('aria-valuetext')).toBe(`Langkah 7 dari ${last}`);
  });

  it('shows vars, narration, output and why a trace stopped', () => {
    const stopped: Trace = {
      source: 'playground',
      code: ['print(x)'],
      status: 'error',
      error: { line: 1, type: 'NameError', message: "name 'x' is not defined" },
      frames: [
        {
          index: 0,
          line: 1,
          phase: 'Awal',
          narration: 'Mencetak x.',
          vars: { x: '3' },
          summaries: { img: 'shape=(64,64)' },
          stdout: 'halo',
          grids: [{ id: 'a', data: [[1.239, null]] }],
        },
      ],
    };
    renderPlayer(stopped);
    expect(screen.getByText('Mencetak x.')).toBeTruthy();
    expect(screen.getByText('Awal')).toBeTruthy();
    expect(screen.getByText('shape=(64,64)')).toBeTruthy();
    expect(screen.getByText('halo')).toBeTruthy();
    expect(screen.getAllByRole('status')[0]?.textContent).toContain('NameError');
    expect(button('Putar')).toHaveProperty('disabled', true);
    const cells = screen.getAllByRole('gridcell');
    expect(cells.map((cell) => cell.getAttribute('aria-label'))).toEqual([
      'baris 0 kolom 0 nilai 1.24',
      'baris 0 kolom 1 nilai kosong',
    ]);
  });

  it('starts a new trace at step 0', () => {
    const { rerender } = renderPlayer();
    fireEvent.click(button('Maju satu langkah'));
    const other = runPlugin('morph.erosion', registry.get('morph.erosion').defaultConfig);
    rerender(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
        <Player trace={other} title="Erosi" />
      </NextIntlClientProvider>,
    );
    expect(stepText()).toBe(`Langkah 0 dari ${last}`);
  });
});
