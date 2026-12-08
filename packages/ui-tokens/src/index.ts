/**
 * Whipl design tokens (PRD.md §11). The web app reads them as CSS variables from
 * `@whipl/ui-tokens/tokens.css` (built from `toCss()`); the light theme is the default and the
 * dark theme follows `prefers-color-scheme`.
 */

export type ThemeName = 'light' | 'dark';

export interface ThemeColors {
  /** Page ground. */
  bg: string;
  /** Cards, panels, inputs and the grid. */
  surface: string;
  /** Hover grounds, skeletons, secondary buttons. */
  subtle: string;
  /** Decorative lines (dividers, card edges). */
  border: string;
  /** Edges that identify a control (inputs): ≥ 3:1 against bg and surface. */
  borderStrong: string;
  ink: string;
  muted: string;
  /** Buttons, links and the focus ring. */
  accent: string;
  /** Text on an accent ground. */
  accentInk: string;
  danger: string;
}

export const themes: Record<ThemeName, ThemeColors> = {
  light: {
    bg: '#eef0f3',
    surface: '#ffffff',
    subtle: '#e2e5ea',
    border: '#d3d7de',
    borderStrong: '#6b7280',
    ink: '#0b0c0e',
    muted: '#4b5260',
    accent: '#1f2de6',
    accentInk: '#ffffff',
    danger: '#b91c1c',
  },
  dark: {
    bg: '#0f1114',
    surface: '#171a1f',
    subtle: '#22262d',
    border: '#2e333b',
    borderStrong: '#7c8491',
    ink: '#e8eaed',
    muted: '#9aa1ad',
    accent: '#7b97ff',
    accentInk: '#0b0c0e',
    danger: '#f87171',
  },
};

/** Cell states of the frame protocol (SYSTEM_ARCHITECTURE.md §5.1). */
export const cellStates = ['current', 'window', 'read', 'written', 'match', 'mismatch'] as const;
export type CellState = (typeof cellStates)[number];

/**
 * Non-colour markers for each cell state (PRD.md §11): every state must be distinguishable
 * without colour. The player (T8.1) draws them.
 */
export const cellStateMarkers = {
  current: 'thick-border',
  window: 'dashed-border',
  read: 'corner-dot',
  written: 'check-icon',
  match: 'check-icon',
  mismatch: 'cross-icon',
} as const satisfies Record<CellState, string>;

export interface CellColors {
  /** Cell ground; the theme's ink stays readable on it. */
  fill: string;
  /** Border, dot or icon colour of the state's marker. */
  mark: string;
}

export const cellStateColors: Record<ThemeName, Record<CellState, CellColors>> = {
  light: {
    current: { fill: '#ffd9b8', mark: '#c2410c' },
    window: { fill: '#dbe6ff', mark: '#1d4ed8' },
    read: { fill: '#fdefb2', mark: '#a16207' },
    written: { fill: '#cdf3df', mark: '#047857' },
    match: { fill: '#cdf3df', mark: '#047857' },
    mismatch: { fill: '#fddcdc', mark: '#b91c1c' },
  },
  dark: {
    current: { fill: '#4a2410', mark: '#fb923c' },
    window: { fill: '#16244d', mark: '#60a5fa' },
    read: { fill: '#3d2e05', mark: '#facc15' },
    written: { fill: '#0b3324', mark: '#34d399' },
    match: { fill: '#0b3324', mark: '#34d399' },
    mismatch: { fill: '#4a1212', mark: '#f87171' },
  },
};

export const radius = { sm: '4px', md: '6px', lg: '10px' } as const;

/** Base unit of the spacing scale (Tailwind's `--spacing`), and the layout widths. */
export const spacing = { unit: '0.25rem', content: '72rem', prose: '70ch' } as const;

/**
 * Font stacks. The first family of each is self-hosted by the web app (`next/font`), which
 * sets `--font-sans-loaded` / `--font-mono-loaded`.
 */
export const fonts = {
  sans: 'var(--font-sans-loaded), ui-sans-serif, system-ui, sans-serif',
  mono: 'var(--font-mono-loaded), ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

/** Step transitions (PRD.md §11: ≤ 150 ms; none under prefers-reduced-motion). */
export const motion = { stepMs: 150 } as const;

const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function colorVariables(theme: ThemeName): string[] {
  const lines = Object.entries(themes[theme]).map(
    ([name, value]) => `--whipl-${kebab(name)}: ${value};`,
  );
  for (const state of cellStates) {
    const { fill, mark } = cellStateColors[theme][state];
    lines.push(`--whipl-cell-${state}-fill: ${fill};`, `--whipl-cell-${state}-mark: ${mark};`);
  }
  return lines;
}

/** The stylesheet behind `@whipl/ui-tokens/tokens.css`. */
export function toCss(): string {
  const indent = (lines: string[], depth: number) =>
    lines.map((line) => `${'  '.repeat(depth)}${line}`).join('\n');
  const fixed = [
    ...Object.entries(radius).map(([name, value]) => `--whipl-radius-${name}: ${value};`),
    `--whipl-space-unit: ${spacing.unit};`,
    `--whipl-width-content: ${spacing.content};`,
    `--whipl-width-prose: ${spacing.prose};`,
    `--whipl-font-sans: ${fonts.sans};`,
    `--whipl-font-mono: ${fonts.mono};`,
    `--whipl-step-ms: ${motion.stepMs}ms;`,
  ];
  return [
    '/* Generated from @whipl/ui-tokens (src/index.ts). Do not edit. */',
    ':root {',
    indent(['color-scheme: light;', ...fixed, ...colorVariables('light')], 1),
    '}',
    '@media (prefers-color-scheme: dark) {',
    '  :root {',
    indent(['color-scheme: dark;', ...colorVariables('dark')], 2),
    '  }',
    '}',
    '@media (prefers-reduced-motion: reduce) {',
    '  :root {',
    '    --whipl-step-ms: 0ms;',
    '  }',
    '}',
    '',
  ].join('\n');
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio of two `#rrggbb` colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
