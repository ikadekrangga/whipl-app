import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MarkdownRenderer } from './MarkdownRenderer';

function html(markdown: string): HTMLElement {
  return render(<MarkdownRenderer>{markdown}</MarkdownRenderer>).container;
}

/** No element or attribute in the output can run script. */
function expectInert(container: HTMLElement): void {
  expect(container.querySelector('script, iframe, object, embed, style, form, svg')).toBeNull();
  for (const element of container.querySelectorAll('*')) {
    for (const { name, value } of element.attributes) {
      expect(name.startsWith('on'), `${element.tagName} ${name}`).toBe(false);
      expect(value.replace(/\s/g, '').toLowerCase()).not.toMatch(/^(javascript|vbscript|data):/);
    }
  }
}

describe('MarkdownRenderer', () => {
  it('renders Markdown, GFM tables and KaTeX formulas', () => {
    const container = html(
      '## Erosi\n\nObjek **menyusut**: $A \\ominus B$\n\n$$A \\oplus B$$\n\n| a | b |\n|---|---|\n| 1 | 0 |',
    );
    expect(container.querySelector('h2')?.textContent).toBe('Erosi');
    expect(container.querySelector('strong')?.textContent).toBe('menyusut');
    expect(container.querySelectorAll('.katex')).toHaveLength(2);
    expect(container.querySelector('.katex-display')).not.toBeNull();
    // MathML keeps formulas readable for screen readers.
    expect(container.querySelector('math')).not.toBeNull();
    expect(container.querySelector('table td')?.textContent).toBe('1');
    expectInert(container);
  });

  it.each([
    ['a script element', '<script>alert(1)</script>'],
    ['an iframe', '<iframe src="https://evil.example"></iframe>'],
    ['an onerror handler', '<img src="x" onerror="alert(1)">'],
    ['inline style and event attributes', '<p style="color:red" onclick="alert(1)">x</p>'],
    ['an svg with onload', '<svg onload="alert(1)"></svg>'],
    ['a form', '<form action="https://evil.example"><button>x</button></form>'],
  ])('drops raw HTML (%s) and keeps the text around it', (_name, payload) => {
    const container = html(`Teks\n\n${payload}\n\nlagi`);
    expectInert(container);
    expect(container.textContent).toMatch(/^Teks\s+lagi$/);
  });

  it.each([
    ['javascript: link', '[klik](javascript:alert(1))'],
    ['javascript: with case and entities', '[klik](JaVaScRiPt&#58;alert(1))'],
    ['vbscript: link', '[klik](vbscript:msgbox(1))'],
    ['data: link', '[klik](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)'],
    ['javascript: image', '![x](javascript:alert(1))'],
    ['reference link', '[klik][x]\n\n[x]: javascript:alert(1)'],
  ])('drops a %s', (_name, payload) => {
    expectInert(html(payload));
  });

  it('shows a one-line $$ formula on its own line, and keeps $$ inside a sentence inline', () => {
    const container = html('$$A \\oplus B$$\n\nlalu $$x$$ di kalimat\n\n$$\ny\n$$');
    expect(container.querySelectorAll('.katex-display')).toHaveLength(2);
    expect(container.querySelectorAll('p .katex')).toHaveLength(1);
  });

  it('takes a $$ formula on its own line out of its paragraph', () => {
    const container = html('Didefinisikan sebagai:\n$$A \\ominus B$$\nNamun bukan invers.');
    expect([...(container.children[0]?.children ?? [])].map((node) => node.tagName)).toEqual([
      'P',
      'SPAN',
      'P',
    ]);
    expect(container.querySelector('.katex-display')).not.toBeNull();
    expect(container.querySelectorAll('p')[0]?.textContent).toBe('Didefinisikan sebagai:');
    expect(container.querySelectorAll('p')[1]?.textContent).toBe('Namun bukan invers.');
  });

  it('marks external links and leaves internal ones alone', () => {
    const container = html('[luar](https://example.com) dan [dalam](/series/erosi)');
    const [external, internal] = container.querySelectorAll('a');
    expect(external?.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect(internal?.getAttribute('href')).toBe('/series/erosi');
    expect(internal?.hasAttribute('rel')).toBe(false);
  });

  it('keeps KaTeX from running commands that could inject markup', () => {
    const container = html('$\\href{javascript:alert(1)}{x}$ $\\htmlId{a}{b}$');
    expectInert(container);
    expect(container.querySelector('a')).toBeNull();
  });

  it('does not let a heading id clobber page globals', () => {
    const container = html('<a id="csrfToken">x</a>\n\n[^1]\n\n[^1]: catatan');
    for (const element of container.querySelectorAll('[id]')) {
      expect(element.id.startsWith('user-content-')).toBe(true);
    }
  });
});
