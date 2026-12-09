import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePreferences } from '../../app/appearanceContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { BrandMark } from './BrandLoader';

type EntrancePhase = 'opening' | 'revealing' | 'complete';

export const OpeningTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { preferences } = usePreferences();
  const reducedMotion = useReducedMotion(preferences.reducedMotion);
  const [phase, setPhase] = useState<EntrancePhase>('opening');
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const isOpening = phase !== 'complete';

  useLayoutEffect(() => {
    const surface = overlay.current;
    const mark = logo.current;
    if (phase !== 'opening' || !surface || !mark) return;

    const viewport = window.visualViewport;
    let resizeFrame = 0;

    const fitViewport = () => {
      if (!viewport) return;
      surface.style.left = `${viewport.offsetLeft}px`;
      surface.style.top = `${viewport.offsetTop}px`;
      surface.style.width = `${viewport.width}px`;
      surface.style.height = `${viewport.height}px`;
    };

    const onViewportChange = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(fitViewport);
    };

    fitViewport();
    viewport?.addEventListener('resize', onViewportChange);
    viewport?.addEventListener('scroll', onViewportChange);

    const reveal = window.setTimeout(() => {
      fitViewport();
      const anchor = content.current?.querySelector<HTMLElement>('[data-brand-anchor]');
      const from = mark.getBoundingClientRect();
      const to = anchor?.getBoundingClientRect();
      const visible = surface.getBoundingClientRect();

      if (!reducedMotion && to && to.width && to.height
        && to.left >= visible.left && to.right <= visible.right
        && to.top >= visible.top && to.bottom <= visible.bottom) {
        mark.style.setProperty('--travel-x', `${to.left + (to.width - from.width) / 2 - from.left}px`);
        mark.style.setProperty('--travel-y', `${to.top + (to.height - from.height) / 2 - from.top}px`);
        mark.style.setProperty('--travel-scale', String(to.width / from.width));
        surface.dataset.logoFlight = 'true';
      }

      setPhase('revealing');
    }, reducedMotion ? 90 : 360);

    return () => {
      window.clearTimeout(reveal);
      cancelAnimationFrame(resizeFrame);
      viewport?.removeEventListener('resize', onViewportChange);
      viewport?.removeEventListener('scroll', onViewportChange);
    };
  }, [phase, reducedMotion]);

  useEffect(() => {
    if (!isOpening) return;
    const blockKeyboard = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    document.addEventListener('keydown', blockKeyboard, true);
    return () => document.removeEventListener('keydown', blockKeyboard, true);
  }, [isOpening]);

  useEffect(() => {
    if (phase !== 'revealing') return;
    // Complete even when a browser skips the CSS transition.
    const finish = window.setTimeout(() => setPhase('complete'), reducedMotion ? 150 : 660);
    return () => window.clearTimeout(finish);
  }, [phase, reducedMotion]);

  return (
    <>
      <div ref={content} inert={isOpening} className={`entrance-content entrance-content-${phase}`}>
        {children}
      </div>
      {isOpening && (
        <div
          ref={overlay}
          className={`entrance-overlay entrance-overlay-${phase}${reducedMotion ? ' entrance-reduced' : ''}`}
          aria-hidden="true"
        >
          <div
            className="entrance-backdrop"
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === 'opacity') {
                setPhase('complete');
              }
            }}
          />
          <div className="entrance-atmosphere">
            <div className="entrance-aurora entrance-aurora-left" />
            <div className="entrance-aurora entrance-aurora-right" />
            <div className="entrance-halo" />
            <div className="entrance-ring entrance-ring-outer"><span /></div>
            <div className="entrance-ring entrance-ring-inner"><span /></div>
            <div className="entrance-spark entrance-spark-one" />
            <div className="entrance-spark entrance-spark-two" />
            <div className="entrance-spark entrance-spark-three" />
          </div>
          <div ref={logo} className="entrance-logo">
            <div className="entrance-logo-inner"><BrandMark className="entrance-logo-icon" /></div>
          </div>
        </div>
      )}
    </>
  );
};
