import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePreferences } from '../../app/appearanceContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { BrandMark } from './BrandLoader';

export const OpeningTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { preferences } = usePreferences();
  const reducedMotion = useReducedMotion(preferences.reducedMotion);
  const [phase, setPhase] = useState<'opening' | 'revealing' | 'complete'>('opening');
  const completed = useRef(false);
  const logo = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const anchor = document.querySelector<HTMLElement>('[data-brand-anchor]');
    if (!anchor || !logo.current) return;
    const rect = anchor.getBoundingClientRect();
    const content = anchor.closest<HTMLElement>('.entrance-content');
    const transform = content ? getComputedStyle(content).transform : 'none';
    const offset = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
    logo.current.style.setProperty('--travel-x', `${rect.left + rect.width / 2 - window.innerWidth / 2}px`);
    logo.current.style.setProperty('--travel-y', `${rect.top + rect.height / 2 - offset - window.innerHeight / 2}px`);
    logo.current.style.setProperty('--travel-scale', String(rect.width / 88));
  });

  useEffect(() => {
    if (completed.current) return;
    const blockKeyboard = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    document.addEventListener('keydown', blockKeyboard, true);
    const unblock = () => document.removeEventListener('keydown', blockKeyboard, true);
    document.addEventListener('focusedbar-opening-complete', unblock, { once: true });
    const reveal = window.setTimeout(() => setPhase('revealing'), reducedMotion ? 0 : 500);
    const finish = window.setTimeout(() => {
      completed.current = true;
      setPhase('complete');
    }, reducedMotion ? 120 : 1450);
    return () => {
      document.removeEventListener('focusedbar-opening-complete', unblock);
      unblock();
      window.clearTimeout(reveal);
      window.clearTimeout(finish);
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (phase !== 'complete') return;
    // The capture listener is removed by this signal as soon as the page is interactive.
    document.dispatchEvent(new Event('focusedbar-opening-complete'));
  }, [phase]);

  return <>
    <div inert={phase !== 'complete'} className={`entrance-content ${phase === 'revealing' ? 'entrance-content-revealing' : ''} ${phase === 'complete' ? 'entrance-content-complete' : ''} ${reducedMotion ? 'entrance-reduced' : ''}`}>{children}</div>
    {phase !== 'complete' && <div className={`entrance-overlay ${phase === 'revealing' ? 'entrance-overlay-revealing' : ''} ${reducedMotion ? 'entrance-reduced' : ''}`} aria-hidden="true">
      <div className="entrance-backdrop" />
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
      <div ref={logo} className="entrance-logo"><div className="entrance-logo-inner"><BrandMark className="entrance-logo-icon" /></div></div>
    </div>}
  </>;
};
