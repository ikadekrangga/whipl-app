import { describe, expect, it } from 'vitest';

import {
  cellStateColors,
  cellStateMarkers,
  cellStates,
  contrastRatio,
  type ThemeName,
  themes,
  toCss,
} from './index.js';

const TEXT = 4.5; // WCAG 2.2 SC 1.4.3 (normal text)
const NON_TEXT = 3; // WCAG 2.2 SC 1.4.11 (UI components, graphics)
const themeNames: ThemeName[] = ['light', 'dark'];

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});

describe.each(themeNames)('%s theme (WCAG 2.2 AA)', (name) => {
  const t = themes[name];
  const grounds = { bg: t.bg, surface: t.surface, subtle: t.subtle };

  it.each(Object.entries(grounds))('text and links are readable on %s', (_, ground) => {
    for (const ink of [t.ink, t.muted, t.accent, t.danger]) {
      expect(contrastRatio(ink, ground)).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('text on an accent button, and control edges', () => {
    expect(contrastRatio(t.accentInk, t.accent)).toBeGreaterThanOrEqual(TEXT);
    for (const ground of [t.bg, t.surface]) {
      expect(contrastRatio(t.borderStrong, ground)).toBeGreaterThanOrEqual(NON_TEXT);
      expect(contrastRatio(t.accent, ground)).toBeGreaterThanOrEqual(NON_TEXT);
    }
  });

  it.each(cellStates)('cell state %s: readable numbers and a visible marker', (state) => {
    const { fill, mark } = cellStateColors[name][state];
    expect(contrastRatio(t.ink, fill)).toBeGreaterThanOrEqual(TEXT);
    expect(contrastRatio(mark, fill)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(contrastRatio(mark, t.surface)).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe('cellStateMarkers', () => {
  it('gives every cell state a non-colour marker', () => {
    expect(Object.keys(cellStateMarkers).sort()).toEqual([...cellStates].sort());
    for (const marker of Object.values(cellStateMarkers)) {
      expect(marker).not.toBe('');
    }
  });

  it('keeps every state apart by colour or marker', () => {
    for (const name of themeNames) {
      const seen = new Set(
        cellStates.map((s) => `${cellStateColors[name][s].fill}|${cellStateMarkers[s]}`),
      );
      // written and match share both on purpose (PRD.md §11: green + check).
      expect(seen.size).toBe(cellStates.length - 1);
    }
  });
});

describe('toCss', () => {
  const css = toCss();

  it('declares every colour for both themes, dark under prefers-color-scheme', () => {
    const [light = '', dark = ''] = css.split('@media (prefers-color-scheme: dark)');
    for (const [theme, block] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      expect(block).toContain(`--whipl-bg: ${themes[theme].bg};`);
      expect(block).toContain(`--whipl-border-strong: ${themes[theme].borderStrong};`);
      for (const state of cellStates) {
        expect(block).toContain(
          `--whipl-cell-${state}-fill: ${cellStateColors[theme][state].fill};`,
        );
        expect(block).toContain(
          `--whipl-cell-${state}-mark: ${cellStateColors[theme][state].mark};`,
        );
      }
    }
    expect(light).toContain('color-scheme: light;');
    expect(dark).toContain('color-scheme: dark;');
  });

  it('turns step transitions off under prefers-reduced-motion', () => {
    expect(css).toContain('--whipl-step-ms: 150ms;');
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[^}]*--whipl-step-ms: 0ms;/);
  });
});
