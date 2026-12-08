import { useTheme } from '../../app/appearanceContext';

export function ColorModeToggle({ className = '' }: { className?: string }) {
  const { colorMode, toggleColorMode } = useTheme();
  const dark = colorMode === 'dark';

  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-control bg-surface text-body transition-colors duration-150 hover:bg-surface-hover sm:h-9 sm:w-9 ${className}`}
      onClick={toggleColorMode}
    >
      {dark ? (
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m0-14-1.4 1.4M6.4 17.6 5 19" />
        </svg>
      ) : (
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <path d="M20.8 14.2A8.8 8.8 0 0 1 9.8 3.2a8.8 8.8 0 1 0 11 11Z" />
        </svg>
      )}
    </button>
  );
}
