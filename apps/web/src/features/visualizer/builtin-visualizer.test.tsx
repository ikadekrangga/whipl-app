import { registry, runPlugin, type Trace } from '@whipl/visualizer-engine';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../../test/render';
import { BuiltinVisualizer } from './builtin-visualizer';
import type { TraceRequest } from './trace.worker';

function renderVisualizer(
  type: string,
  props: { config?: unknown; maxInlineFrames?: number } = {},
) {
  const view = renderWithIntl(
    <BuiltinVisualizer
      type={type}
      config={registry.get(type).defaultConfig}
      title="Contoh"
      {...props}
    />,
  );
  view.container.querySelector('details')?.setAttribute('open', '');
  return view;
}

const stepText = () => screen.getByTestId('player-step').textContent;
const button = (name: string) => screen.getByRole('button', { name });
const isDisabled = (element: HTMLElement) => (element as HTMLButtonElement).disabled;
const image = () => within(screen.getByRole('group', { name: 'Sel Citra' }));
const imageCells = () =>
  image()
    .getAllByRole<HTMLInputElement>('textbox')
    .map((input) => input.value);
const inputCell = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const select = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BuiltinVisualizer', () => {
  it('marks a cell of 300, says "Nilai 0–255" and disables Play (US-05 AC1)', () => {
    renderVisualizer('loop.pointwise');
    const cell = inputCell('baris 0 kolom 1');
    expect(isDisabled(button('Putar'))).toBe(false);

    fireEvent.change(cell, { target: { value: '300' } });
    expect(cell.getAttribute('aria-invalid')).toBe('true');
    const message = document.getElementById(cell.getAttribute('aria-describedby') ?? '');
    expect(message?.textContent).toBe('Nilai 0–255');
    expect(isDisabled(button('Putar'))).toBe(true);
    expect(screen.getByRole('status').textContent).toMatch(/Perbaiki input/);

    // Space must not get around the disabled button.
    const player = screen.getByRole('region', { name: 'Pemutar visualisasi Contoh' });
    fireEvent.keyDown(player, { key: ' ' });
    expect(screen.queryByRole('button', { name: 'Jeda' })).toBeNull();

    fireEvent.change(cell, { target: { value: '30' } });
    expect(cell.getAttribute('aria-invalid')).toBeNull();
    expect(isDisabled(button('Putar'))).toBe(false);
  });

  it('pauses a playing trace when the input becomes invalid', () => {
    renderVisualizer('loop.pointwise');
    fireEvent.click(button('Putar'));
    expect(button('Jeda')).toBeTruthy();
    fireEvent.change(inputCell('baris 0 kolom 0'), { target: { value: '' } });
    expect(isDisabled(button('Putar'))).toBe(true);
  });

  it('makes a new valid matrix with Acak and returns to step 0 (US-05 AC2)', () => {
    renderVisualizer('loop.pointwise');
    const before = imageCells();
    fireEvent.click(button('Maju satu langkah'));
    fireEvent.click(button('Maju satu langkah'));
    expect(stepText()).toMatch(/^Langkah 2 /);

    fireEvent.click(button('Acak'));
    const after = imageCells();
    expect(after).toHaveLength(9);
    expect(after).not.toEqual(before);
    for (const value of after) {
      expect(Number(value)).toBeGreaterThanOrEqual(0);
      expect(Number(value)).toBeLessThanOrEqual(255);
    }
    expect(stepText()).toMatch(/^Langkah 0 /);
    expect(isDisabled(button('Putar'))).toBe(false);

    fireEvent.click(button('Reset'));
    expect(imageCells()).toEqual(before);
  });

  it('flips binary cells, resizes the image and edits the structuring element', () => {
    renderVisualizer('morph.erosion');
    fireEvent.click(button('Maju satu langkah'));
    fireEvent.click(image().getByRole('button', { name: 'baris 0 kolom 0 nilai 0' }));
    expect(stepText()).toBe('Langkah 0 dari 50');
    expect(image().getByRole('button', { name: 'baris 0 kolom 0 nilai 1' })).toBeTruthy();

    select('Baris', '4');
    select('Kolom', '5');
    // 4×5 pixels, plus the opening and closing frame.
    expect(stepText()).toBe('Langkah 0 dari 21');

    const se = () => within(screen.getByRole('group', { name: 'Sel Structuring element' }));
    select('Bentuk', 'cross');
    expect(se().getAllByRole('button', { name: /nilai 1$/ })).toHaveLength(5);
    fireEvent.click(se().getByRole('button', { name: 'baris 0 kolom 0 nilai 0' }));
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Bentuk' }).value).toBe(
      'custom',
    );
    select('Ukuran', '5');
    expect(se().getAllByRole('button', { name: /nilai 1$/ })).toHaveLength(6);
    select('Bentuk', 'square');
    expect(se().getAllByRole('button', { name: /nilai 1$/ })).toHaveLength(25);
    expect(isDisabled(button('Putar'))).toBe(false);
  });

  it('edits a kernel by preset, size and cell, and toggles clip', () => {
    renderVisualizer('conv.convolution');
    const preset = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Preset' });
    const kernel = () => within(screen.getByRole('group', { name: 'Sel Kernel' }));
    expect(preset.value).toBe('sobel_x');

    select('Preset', 'mean');
    expect(kernel().getByRole<HTMLInputElement>('textbox', { name: 'baris 0 kolom 0' }).value).toBe(
      '0.111',
    );

    fireEvent.change(kernel().getByRole('textbox', { name: 'baris 0 kolom 0' }), {
      target: { value: '100' },
    });
    expect(screen.getByText('Nilai -99–99')).toBeTruthy();
    fireEvent.change(kernel().getByRole('textbox', { name: 'baris 0 kolom 0' }), {
      target: { value: '-0,5' },
    });
    expect(preset.value).toBe('custom');
    expect(isDisabled(button('Putar'))).toBe(false);

    select('Ukuran', '5');
    expect(kernel().getAllByRole('textbox')).toHaveLength(25);

    fireEvent.click(button('Maju satu langkah'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Batasi hasil ke 0–255' }));
    expect(stepText()).toMatch(/^Langkah 0 /);
  });

  it('shows the error of a number, a pair and a choice where they belong', () => {
    renderVisualizer('seg.region_growing');
    const seedRow = screen.getByRole('textbox', { name: 'Baris (y)' });
    fireEvent.change(seedRow, { target: { value: '9' } });
    expect(screen.getByText('Seed di luar citra')).toBeTruthy();
    fireEvent.change(seedRow, { target: { value: '99' } });
    expect(screen.getAllByText('Nilai 0–9')).toHaveLength(1);
    fireEvent.change(seedRow, { target: { value: '1' } });
    select('Ketetanggaan', '8');
    expect(isDisabled(button('Putar'))).toBe(false);
  });

  it('explains a broken config instead of showing a form', () => {
    renderVisualizer('loop.pointwise', { config: { image: [] } });
    expect(screen.queryByText('Ubah input dan parameter')).toBeNull();
    expect(screen.getByText(/ConfigError/)).toBeTruthy();
  });
});

describe('long traces', () => {
  const posted: TraceRequest[] = [];
  class FakeWorker {
    static last: FakeWorker | undefined;
    onmessage: ((event: { data: Trace }) => void) | null = null;
    onerror: (() => void) | null = null;
    terminated = false;
    constructor() {
      FakeWorker.last = this;
    }
    postMessage(request: TraceRequest) {
      posted.push(request);
    }
    terminate() {
      this.terminated = true;
    }
  }

  it('come from the worker; Play waits for the full trace', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderVisualizer('morph.erosion', { maxInlineFrames: 10 });
    expect(stepText()).toBe('Langkah 0 dari 9');
    expect(isDisabled(button('Putar'))).toBe(true);
    expect(screen.queryByText(/batas jumlah langkah/)).toBeNull();

    const request = posted.at(-1);
    expect(request?.type).toBe('morph.erosion');
    act(() => {
      FakeWorker.last?.onmessage?.({ data: runPlugin('morph.erosion', request?.config) });
    });
    expect(stepText()).toBe('Langkah 0 dari 50');
    expect(isDisabled(button('Putar'))).toBe(false);

    // New input cancels the old run.
    const previous = FakeWorker.last;
    fireEvent.click(button('Acak'));
    expect(previous?.terminated).toBe(true);
    expect(isDisabled(button('Putar'))).toBe(true);
  });

  it('are generated on the page when the worker fails', () => {
    vi.stubGlobal('Worker', FakeWorker);
    renderVisualizer('morph.erosion', { maxInlineFrames: 10 });
    act(() => {
      FakeWorker.last?.onerror?.();
    });
    expect(stepText()).toBe('Langkah 0 dari 50');
  });
});
