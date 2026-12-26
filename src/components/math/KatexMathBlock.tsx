import React, { Component, memo, useEffect, useMemo, useRef, type ErrorInfo, type ReactNode } from 'react';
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
  const boxRef = useRef<HTMLDivElement | null>(null);

  const renderedHtml = useMemo(() => {
    const base = renderLatexCached(latex, displayMode);
    if (highlightTokens && highlightTokens.length > 0) {
      return highlightHtmlContent(base, highlightTokens);
    }
    return base;
  }, [latex, displayMode, highlightTokens]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.deltaY === 0) return;

      const inner = el.querySelector<HTMLElement>('.katex-display');
      const scroller =
        el.scrollWidth > el.clientWidth + 1
          ? el
          : inner && inner.scrollWidth > inner.clientWidth + 1
            ? inner
            : null;
      if (!scroller) return;

      const maxScroll = scroller.scrollWidth - scroller.clientWidth;
      if (maxScroll <= 1) return;

      const multiplier =
        e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? scroller.clientWidth : 1;
      const delta = -e.deltaY * multiplier;

      e.preventDefault();
      scroller.scrollLeft += delta;
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [renderedHtml]);

  return (
    <KatexErrorBoundary rawLatex={latex}>
      {renderedHtml ? (
        <div
          ref={boxRef}
          className="fmm"
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      ) : (
        <div ref={boxRef} className="fmm">
          <code>{latex}</code>
        </div>
      )}
    </KatexErrorBoundary>
  );
});
