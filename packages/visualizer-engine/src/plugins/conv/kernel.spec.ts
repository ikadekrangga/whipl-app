import { describe, expect, it } from 'vitest';

import { isSymmetric180, KERNEL_PRESETS, kernelSchema, tidy, toOutput } from './kernel.js';

describe('kernels', () => {
  it('accepts 3×3 and 5×5 kernels with values in −99..99', () => {
    expect(kernelSchema.safeParse(KERNEL_PRESETS.mean).success).toBe(true);
    const five = Array.from({ length: 5 }, () => new Array<number>(5).fill(-99));
    expect(kernelSchema.safeParse(five).success).toBe(true);
  });

  it.each([
    ['4×4', Array.from({ length: 4 }, () => [0, 0, 0, 0])],
    [
      '3×2',
      [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
    ],
    [
      'above 99',
      [
        [100, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ],
    ],
  ])('rejects a %s kernel', (_, kernel) => {
    expect(kernelSchema.safeParse(kernel).success).toBe(false);
  });

  it('every preset is valid; smoothing sums to 1, derivatives to 0', () => {
    const sum = (k: number[][]) => tidy(k.flat().reduce((a, b) => a + b, 0));
    for (const kernel of Object.values(KERNEL_PRESETS)) {
      expect(kernelSchema.safeParse(kernel).success).toBe(true);
    }
    expect(sum(KERNEL_PRESETS.mean)).toBe(1);
    expect(sum(KERNEL_PRESETS.gaussian)).toBe(1);
    expect(sum(KERNEL_PRESETS.sobel_x)).toBe(0);
    expect(sum(KERNEL_PRESETS.laplacian)).toBe(0);
  });

  it('knows which presets are symmetric under a 180° rotation', () => {
    expect(isSymmetric180(KERNEL_PRESETS.mean)).toBe(true);
    expect(isSymmetric180(KERNEL_PRESETS.gaussian)).toBe(true);
    expect(isSymmetric180(KERNEL_PRESETS.laplacian)).toBe(true);
    expect(isSymmetric180(KERNEL_PRESETS.sobel_x)).toBe(false);
    expect(isSymmetric180(KERNEL_PRESETS.sobel_y)).toBe(false);
  });

  it('tidies floating-point noise and clips only when asked', () => {
    expect(tidy(0.1 + 0.2)).toBe(0.3);
    expect(Object.is(tidy(-0.00001), 0)).toBe(true);
    expect(toOutput(-760, false)).toBe(-760);
    expect(toOutput(-760, true)).toBe(0);
    expect(toOutput(300.4, true)).toBe(255);
    expect(toOutput(102.5, true)).toBe(103);
  });
});
