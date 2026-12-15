// remark-math treats `$$x$$` written on one line as inline math, also when it stands on a line
// of its own inside a paragraph. Authors write display formulas that way (the seed content
// does), so such a formula is taken out of its paragraph and shown as a display formula, as it
// would be with `$$` on lines of their own. `$$x$$` inside a sentence stays inline.

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
  position?: { start: { offset?: number }; end: { offset?: number } };
}

/** A `$$…$$` formula with nothing else on its source line. */
function isOwnLineFormula(node: MdNode, source: string): boolean {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (node.type !== 'inlineMath' || start === undefined || end === undefined) return false;
  if (!source.startsWith('$$', start)) return false;
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = source.indexOf('\n', end);
  const rest = source.slice(end, lineEnd === -1 ? source.length : lineEnd);
  return source.slice(lineStart, start).trim() === '' && rest.trim() === '';
}

/** The node remark-math makes for a fenced `$$` block. */
function displayMath(value: string): MdNode {
  return {
    type: 'math',
    value,
    data: {
      hName: 'pre',
      hChildren: [
        {
          type: 'element',
          tagName: 'code',
          properties: { className: ['language-math', 'math-display'] },
          children: [{ type: 'text', value }],
        },
      ],
    },
  };
}

/** A paragraph of the given children without the line breaks at its ends, or nothing. */
function paragraph(children: MdNode[]): MdNode[] {
  const trimmed = children.map((child) => ({ ...child }));
  const first = trimmed[0];
  const last = trimmed.at(-1);
  if (first?.type === 'text') first.value = first.value?.trimStart() ?? '';
  if (last?.type === 'text') last.value = last.value?.trimEnd() ?? '';
  const content = trimmed.filter((child) => child.type !== 'text' || child.value !== '');
  return content.length === 0 ? [] : [{ type: 'paragraph', children: content }];
}

function splitParagraph(node: MdNode, source: string): MdNode[] {
  const children = node.children ?? [];
  if (!children.some((child) => isOwnLineFormula(child, source))) return [node];
  const result: MdNode[] = [];
  let pending: MdNode[] = [];
  for (const child of children) {
    if (isOwnLineFormula(child, source)) {
      result.push(...paragraph(pending), displayMath(child.value ?? ''));
      pending = [];
    } else {
      pending.push(child);
    }
  }
  result.push(...paragraph(pending));
  return result;
}

export function remarkDisplayMath() {
  return (tree: MdNode, file: { value: unknown }): void => {
    const source = String(file.value);
    const visit = (node: MdNode): void => {
      if (node.children === undefined) return;
      node.children = node.children.flatMap((child) =>
        child.type === 'paragraph' ? splitParagraph(child, source) : [child],
      );
      node.children.forEach(visit);
    };
    visit(tree);
  };
}
