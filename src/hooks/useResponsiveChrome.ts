import { useCallback, useEffect, useRef, useState } from 'react';
import type { TabMode } from '../utils/storageSafety';

export interface UseResponsiveChromeOptions {
  goalOpen: boolean;
  tab: TabMode;
  onViewportResize?: (vw: number, vh: number) => void;
}

export function useResponsiveChrome({
  goalOpen,
  tab,
  onViewportResize,
}: UseResponsiveChromeOptions) {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [showTopBtn, setShowTopBtn] = useState<boolean>(false);
  const [indexDetached, setIndexDetached] = useState<boolean>(false);

  const topChromeRef = useRef<HTMLElement | null>(null);
  const fmbarRef = useRef<HTMLElement | null>(null);
  const onViewportResizeRef = useRef(onViewportResize);
  onViewportResizeRef.current = onViewportResize;

  const updateChromeHeight = useCallback(() => {
    try {
      const chromeEl = topChromeRef.current || document.querySelector<HTMLElement>('.top-chrome');
      const barEl = fmbarRef.current || document.querySelector<HTMLElement>('#fmbar');
      if (chromeEl) {
        const h = Math.ceil(chromeEl.getBoundingClientRect().height);
        if (h > 0) {
          document.documentElement.style.setProperty('--chrome-h', `${h}px`);
        }
      }
      if (barEl) {
        const bh = barEl.hidden ? 0 : Math.ceil(barEl.getBoundingClientRect().height);
        document.documentElement.style.setProperty('--fmbar-h', `${bh}px`);
      }
    } catch {
      // Ignore layout measurement errors in non-DOM environments
    }
  }, []);

  const prevIsMobileTabletRef = useRef<boolean>(
    typeof window !== 'undefined' ? window.innerWidth <= 1024 : false
  );

  useEffect(() => {
    updateChromeHeight();
    const handleResize = () => {
      updateChromeHeight();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isNowMobileTablet = vw <= 1024;
      if (isNowMobileTablet !== prevIsMobileTabletRef.current) {
        prevIsMobileTabletRef.current = isNowMobileTablet;
        if (isNowMobileTablet) {
          setSidebarOpen(false);
        }
      }
      onViewportResizeRef.current?.(vw, vh);
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, [updateChromeHeight, goalOpen, tab]);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setShowTopBtn(y > 400);
      setIndexDetached(y > 200);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleNavDrawer = useCallback(() => {
    setSidebarOpen((open) => !open);
  }, []);

  return {
    sidebarOpen,
    setSidebarOpen,
    toggleNavDrawer,
    showTopBtn,
    indexDetached,
    topChromeRef,
    fmbarRef,
    updateChromeHeight,
  };
}
