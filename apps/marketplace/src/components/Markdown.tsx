import { Fragment, type ReactNode } from 'react';

/** Minimal, safe markdown for legal documents: ## headings, -/1. lists,
 * > quotes, **bold** and paragraphs. Produces React elements (no raw HTML). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>));
}
export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <div className="space-y-4 leading-relaxed text-foreground/90">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => /^\s*[-*] /.test(l))) return <ul key={i} className="list-disc space-y-1.5 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*] /, ''))}</li>)}</ul>;
        if (lines.every((l) => /^\s*\d+\. /.test(l))) return <ol key={i} className="list-decimal space-y-1.5 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*\d+\. /, ''))}</li>)}</ol>;
        if (b.startsWith('> ')) return <blockquote key={i} className="rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm">{inline(lines.map((l) => l.replace(/^> ?/, '')).join(' '))}</blockquote>;
        return (
          <Fragment key={i}>
            {lines.map((l, j) => {
              if (l.startsWith('### ')) return <h3 key={j} className="pt-2 font-bold">{inline(l.slice(4))}</h3>;
              if (l.startsWith('## ')) return <h2 key={j} className="pt-3 text-lg font-bold">{inline(l.slice(3))}</h2>;
              if (l.startsWith('# ')) return <h2 key={j} className="pt-3 text-xl font-bold">{inline(l.slice(2))}</h2>;
              if (/^\s*[-*] /.test(l)) return <ul key={j} className="list-disc pl-5"><li>{inline(l.replace(/^\s*[-*] /, ''))}</li></ul>;
              return l.trim() ? <p key={j}>{inline(l)}</p> : null;
            })}
          </Fragment>
        );
      })}
    </div>
  );
}
