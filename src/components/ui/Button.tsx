// ─── Button — Reusable themed button ─────────────────────────────────────────

import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
}

const variantStyles: Record<string, string> = {
  primary:
    'text-primary-ink font-semibold shadow-sm hover:shadow-md active:scale-[0.97]',
  secondary:
    'border-2 font-medium hover:shadow-sm active:scale-[0.97]',
  ghost:
    'font-medium hover:opacity-80 active:scale-[0.97]',
  danger:
    'text-white font-semibold shadow-sm hover:shadow-md active:scale-[0.97]',
};

const sizeStyles: Record<string, string> = {
  sm: 'px-3 py-1.5 text-sm rounded-lg gap-1.5',
  md: 'px-5 py-2.5 text-base rounded-xl gap-2',
  lg: 'px-8 py-3.5 text-lg rounded-xl gap-2.5',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  className = '',
  disabled,
  style,
  ...props
}) => {
  const baseStyle =
    'inline-flex items-center justify-center transition-all duration-200 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2';

  const disabledStyle = disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : '';

  // Dynamic color styles via CSS variables
  const colorStyle: React.CSSProperties = {
    ...style,
    ...(variant === 'primary' && {
      background: 'var(--primary-button-gradient)',
      outlineColor: 'var(--accent-deep)',
    }),
    ...(variant === 'secondary' && {
      borderColor: 'var(--accent-deep)',
      color: 'var(--accent-deep)',
      outlineColor: 'var(--accent-deep)',
    }),
    ...(variant === 'ghost' && {
      color: 'var(--color-muted-text)',
      outlineColor: 'var(--color-primary)',
    }),
    ...(variant === 'danger' && {
      backgroundColor: 'var(--color-danger)',
      outlineColor: 'var(--color-danger)',
    }),
  };

  return (
    <button
      className={`${baseStyle} ${variantStyles[variant]} ${sizeStyles[size]} ${disabledStyle} ${className}`}
      disabled={disabled}
      style={colorStyle}
      {...props}
    >
      {icon && <span className="flex-shrink-0">{icon}</span>}
      {children}
    </button>
  );
};

