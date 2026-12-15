import 'katex/dist/katex.min.css';

import type { ComponentProps } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

import { cn } from '../../lib/utils';
import { remarkDisplayMath } from './display-math';

// SECURITY_GUIDELINES.md §7. Lesson and series text comes from authors, so it is rendered as
// data: raw HTML in the Markdown is dropped (no rehype-raw), and the tree is sanitized
// with an allowlist before KaTeX adds its own markup. No dangerouslySetInnerHTML is needed.

const codeClasses = defaultSchema.attributes?.['code'] ?? [];

/** GitHub's allowlist (no script, iframe, style or on* attributes; http(s)/mailto links only). */
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    // remark-math marks formulas with these classes; rehype-katex renders them afterwards.
    code: [...codeClasses, ['className', 'language-math', 'math-inline', 'math-display']],
  },
};

const externalLink = { rel: 'noopener noreferrer nofollow' } as const;

/** An absolute http(s) link leaves the site. */
function isExternal(href: string | undefined): boolean {
  return href !== undefined && /^https?:\/\//i.test(href);
}

function Anchor({
  href,
  children,
  node: _node,
  ...props
}: ComponentProps<'a'> & { node?: unknown }) {
  return (
    <a
      {...props}
      href={href}
      className="text-accent underline underline-offset-4 hover:text-ink"
      {...(isExternal(href) ? externalLink : {})}
    >
      {children}
    </a>
  );
}

const components: Components = {
  a: Anchor,
  h1: ({ node: _node, ...props }) => (
    <h2 className="mt-10 text-2xl font-semibold tracking-tight" {...props} />
  ),
  h2: ({ node: _node, ...props }) => (
    <h2 className="mt-10 text-2xl font-semibold tracking-tight" {...props} />
  ),
  h3: ({ node: _node, ...props }) => <h3 className="mt-8 text-xl font-semibold" {...props} />,
  h4: ({ node: _node, ...props }) => <h4 className="mt-6 text-lg font-semibold" {...props} />,
  p: ({ node: _node, ...props }) => <p className="mt-4" {...props} />,
  ul: ({ node: _node, ...props }) => <ul className="mt-4 list-disc space-y-1 pl-6" {...props} />,
  ol: ({ node: _node, ...props }) => <ol className="mt-4 list-decimal space-y-1 pl-6" {...props} />,
  blockquote: ({ node: _node, ...props }) => (
    <blockquote className="mt-4 border-l-4 border-border-strong pl-4 text-muted" {...props} />
  ),
  pre: ({ node: _node, ...props }) => (
    <pre
      className="mt-4 overflow-x-auto rounded-md border border-border bg-subtle p-4 font-mono text-sm"
      {...props}
    />
  ),
  code: ({ node: _node, className, ...props }) => (
    <code className={cn('font-mono text-[0.9em]', className)} {...props} />
  ),
  table: ({ node: _node, ...props }) => (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm" {...props} />
    </div>
  ),
  th: ({ node: _node, ...props }) => (
    <th className="border-b border-border-strong px-3 py-2 font-semibold" {...props} />
  ),
  td: ({ node: _node, ...props }) => <td className="border-b border-border px-3 py-2" {...props} />,
  hr: ({ node: _node, ...props }) => <hr className="my-8 border-border" {...props} />,
  img: ({ node: _node, alt, ...props }) => (
    // Author images have unknown sizes, which next/image needs.
    <img alt={alt ?? ''} loading="lazy" className="mt-4 max-w-full rounded-md" {...props} />
  ),
};

/** Lesson and series text: GitHub-flavoured Markdown with KaTeX formulas ($…$ and $$…$$). */
export function MarkdownRenderer({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={cn('markdown text-ink', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkDisplayMath]}
        rehypePlugins={[
          [rehypeSanitize, schema],
          [rehypeKatex, { throwOnError: false, strict: 'ignore' }],
        ]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
