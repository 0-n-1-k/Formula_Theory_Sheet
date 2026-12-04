import React, { memo, useMemo } from 'react';
import { renderTextWithMath } from '../../utils/mathParser';

export interface SecondaryMathTextProps {
  className: string;
  content: string;
  as?: 'div' | 'li' | 'span';
  highlightTokens?: readonly string[];
}

export const SecondaryMathText = memo(function SecondaryMathText({
  className,
  content,
  as: Tag = 'div',
  highlightTokens,
}: SecondaryMathTextProps) {
  const parsedHtml = useMemo(
    () => renderTextWithMath(content, highlightTokens),
    [content, highlightTokens]
  );
  return (
    <Tag
      className={className || undefined}
      dangerouslySetInnerHTML={{ __html: parsedHtml }}
    />
  );
});
