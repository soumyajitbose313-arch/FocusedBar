import React from 'react';
import { usePreferences } from '../../app/appearanceContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export const BrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M3.75 7.5V4.75a1 1 0 0 1 1-1H7.5M16.5 3.75h2.75a1 1 0 0 1 1 1V7.5M20.25 16.5v2.75a1 1 0 0 1-1 1H16.5M7.5 20.25H4.75a1 1 0 0 1-1-1V16.5" />
    <circle cx="12" cy="12" r="3.25" fill="var(--accent-primary)" stroke="none" /><circle cx="12" cy="12" r="1.2" fill="var(--on-accent)" stroke="none" />
  </svg>
);

export const BrandLoader: React.FC<{ label?: string; size?: 'compact' | 'page' }> = ({ label = 'Loading', size = 'compact' }) => {
  const { preferences } = usePreferences();
  const reducedMotion = useReducedMotion(preferences.reducedMotion);
  return <div role="status" aria-label={label} className={`brand-loader brand-loader-${size} ${reducedMotion ? 'brand-loader-reduced' : ''}`}>
    <span className="brand-loader-orbit" aria-hidden="true" />
    <span className="brand-loader-mark"><BrandMark className="brand-loader-icon" /></span>
    <span className="sr-only">{label}</span>
  </div>;
};
