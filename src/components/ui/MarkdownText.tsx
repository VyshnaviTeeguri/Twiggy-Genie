import type { ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[12px] text-ink"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let ordered = false;
  let key = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    if (ordered) {
      blocks.push(
        <ol key={key++} className="my-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={key++} className="my-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
    }
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
    const numMatch = line.match(/^\s*\d+\.\s+(.*)$/);

    if (bulletMatch) {
      if (ordered && listItems.length > 0) flushList();
      ordered = false;
      listItems.push(bulletMatch[1]);
      continue;
    }

    if (numMatch) {
      if (!ordered && listItems.length > 0) flushList();
      ordered = true;
      listItems.push(numMatch[1]);
      continue;
    }

    flushList();

    if (!line.trim()) {
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={key++} className="mt-3 mb-1 font-display text-sm font-bold text-ink">
          {renderInline(line.slice(4))}
        </h4>,
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={key++} className="mt-3 mb-1 font-display text-base font-bold text-ink">
          {renderInline(line.slice(3))}
        </h3>,
      );
    } else {
      blocks.push(
        <p key={key++} className="my-1.5 text-sm leading-relaxed text-ink first:mt-0 last:mb-0">
          {renderInline(line)}
        </p>,
      );
    }
  }

  flushList();

  return <div>{blocks}</div>;
}
