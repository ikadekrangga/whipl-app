import { describe, expect, it } from 'vitest';

import { MAX_TERMS, parseHeadline, START, STOP, toTsQuery } from './search-query.js';

describe('toTsQuery', () => {
  it('ANDs the words and prefix-matches the last one', () => {
    expect(toTsQuery('Erosi')).toBe('erosi:*');
    expect(toTsQuery('  zero   Padding ')).toBe('zero & padding:*');
    expect(toTsQuery('citra 2D')).toBe('citra & 2d:*');
    expect(toTsQuery('dilasi ü')).toBe('dilasi & ü:*');
  });

  it.each([
    ["erosi' OR 1=1 --", 'erosi & or & 1 & 1:*'],
    ['a & b | !c', 'a & b & c:*'],
    ['eros:* & (dilasi)', 'eros & dilasi:*'],
    [`'";\\`, null],
    ['&:*!', null],
  ])('keeps only letters and digits of %j', (q, expected) => {
    expect(toTsQuery(q)).toBe(expected);
  });

  it(`uses at most ${MAX_TERMS} words`, () => {
    const q = Array.from({ length: 20 }, (_, i) => `w${i}`).join(' ');
    expect(toTsQuery(q)?.split(' & ')).toHaveLength(MAX_TERMS);
  });
});

describe('parseHeadline', () => {
  it('turns markers into offsets of the plain snippet', () => {
    const headline = `Operasi ${START}erosi${STOP} mengecilkan objek; ${START}erosi${STOP} lagi`;
    const { snippet, highlights } = parseHeadline(headline);
    expect(snippet).toBe('Operasi erosi mengecilkan objek; erosi lagi');
    expect(highlights.map(({ start, end }) => snippet.slice(start, end))).toEqual([
      'erosi',
      'erosi',
    ]);
  });

  it('ignores stray or empty markers', () => {
    expect(parseHeadline(`a${STOP}b${START}${STOP}c`)).toEqual({ snippet: 'abc', highlights: [] });
  });
});
