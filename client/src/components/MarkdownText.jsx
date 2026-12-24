import { Fragment } from 'react';

function renderInline(text, keyPrefix = '') {
  if (!text) return null;
  // Matches: **bold**, `code`, [Citation N]/[Source N], *italic*, _italic_
  const tokenRegex =
    /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[(?:Citation|Source)\s+\d+\]|(?<!\*)\*[^*\n]+\*(?!\*)|(?<![a-zA-Z0-9])_[^_\n]+_(?![a-zA-Z0-9]))/g;
  const parts = String(text).split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700/80 text-[12px] font-mono text-brand-700 dark:text-brand-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (/^\[(?:Citation|Source)\s+\d+\]$/.test(part)) {
      return (
        <span
          key={key}
          className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 text-[11px] font-semibold align-baseline"
        >
          {part.slice(1, -1)}
        </span>
      );
    }

    if (
      ((part.startsWith('*') && part.endsWith('*')) ||
        (part.startsWith('_') && part.endsWith('_'))) &&
      part.length > 2
    ) {
      return (
        <em key={key} className="italic text-slate-700 dark:text-slate-300">
          {part.slice(1, -1)}
        </em>
      );
    }

    return <Fragment key={key}>{part}</Fragment>;
  });
}

export default function MarkdownText({ content = '' }) {
  if (!content) return null;

  const blocks = [];
  const lines = String(content).replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="rounded-xl bg-slate-900 text-slate-100 text-xs font-mono p-3 overflow-x-auto my-1.5"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const titleText = headingMatch[2].replace(/\*\*/g, '');
      blocks.push(
        <h4
          key={`h-${i}`}
          className="text-sm font-bold text-slate-900 dark:text-white pt-1.5 first:pt-0"
        >
          {renderInline(titleText, `h-${i}`)}
        </h4>
      );
      i++;
      continue;
    }

    // Standalone bold heading line like "**The Latency Improvement**"
    if (/^\*\*[^*]+\*\*:?$/.test(trimmed)) {
      blocks.push(
        <h4
          key={`bh-${i}`}
          className="text-sm font-bold text-slate-900 dark:text-white pt-1.5 first:pt-0"
        >
          {trimmed.replace(/^\*\*|\*\*:?$/g, '')}
        </h4>
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteText = trimmed.replace(/^>\s?/, '');
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="border-l-2 border-brand-500 pl-3 py-0.5 text-slate-600 dark:text-slate-300 italic text-[13px]"
        >
          {renderInline(quoteText, `q-${i}`)}
        </blockquote>
      );
      i++;
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item, `li-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item, `oli-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInline(trimmed, `p-${i}`)}
      </p>
    );
    i++;
  }

  return <div className="space-y-2 text-[13.5px]">{blocks}</div>;
}
