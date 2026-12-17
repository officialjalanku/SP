import React from 'react';

interface SearchHighlightProps {
  text: string;
  ranges: Array<[number, number]>;
  highlightClassName?: string;
}

export const SearchHighlight: React.FC<SearchHighlightProps> = ({
  text,
  ranges,
  highlightClassName = 'bg-amber-400/25 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200 rounded-[2px] px-0.5',
}) => {
  if (!ranges || ranges.length === 0) {
    return <>{text}</>;
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  ranges.forEach(([start, end], index) => {
    const safeStart = Math.max(cursor, start);
    const safeEnd = Math.min(text.length, end);
    if (safeStart > cursor) {
      parts.push(
        <React.Fragment key={`plain-${index}`}>
          {text.slice(cursor, safeStart)}
        </React.Fragment>
      );
    }
    if (safeEnd > safeStart) {
      parts.push(
        <mark key={`mark-${index}`} className={highlightClassName}>
          {text.slice(safeStart, safeEnd)}
        </mark>
      );
      cursor = safeEnd;
    }
  });

  if (cursor < text.length) {
    parts.push(<React.Fragment key="tail">{text.slice(cursor)}</React.Fragment>);
  }

  return <>{parts}</>;
};
