import React, { Component, memo, useMemo, type ErrorInfo, type ReactNode } from 'react';
import { highlightHtmlContent, renderLatexCached } from '../../utils/mathParser';

export class KatexErrorBoundary extends Component<
  { rawLatex: string; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { rawLatex: string; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Isolated per-formula math boundary
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fmm math-error-fallback" role="note" aria-label="Raw LaTeX fallback">
          <code>{this.props.rawLatex}</code>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface KatexMathBlockProps {
  latex: string;
  displayMode?: boolean;
  highlightTokens?: readonly string[];
}

export const KatexMathBlock = memo(function KatexMathBlock({
  latex,
  displayMode = true,
  highlightTokens,
}: KatexMathBlockProps) {
  const renderedHtml = useMemo(() => {
    const base = renderLatexCached(latex, displayMode);
    if (highlightTokens && highlightTokens.length > 0) {
      return highlightHtmlContent(base, highlightTokens);
    }
    return base;
  }, [latex, displayMode, highlightTokens]);

  return (
    <KatexErrorBoundary rawLatex={latex}>
      {renderedHtml ? (
        <div
          className="fmm"
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      ) : (
        <div className="fmm">
          <code>{latex}</code>
        </div>
      )}
    </KatexErrorBoundary>
  );
});
