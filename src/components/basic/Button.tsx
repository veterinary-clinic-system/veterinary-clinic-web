import { ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from './utils';

export type ButtonVariant = 'primary' | 'secondary' | 'warning' | 'destructive' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:ring-primary',
  secondary:
    'border border-border bg-surface text-foreground hover:bg-surface-muted focus-visible:ring-primary',
  warning:
    'bg-warning text-primary-foreground shadow-sm hover:bg-warning/90 focus-visible:ring-warning',
  destructive:
    'bg-destructive text-primary-foreground hover:bg-destructive/90 focus-visible:ring-destructive',
  ghost: 'bg-transparent text-foreground hover:bg-surface-muted focus-visible:ring-primary',
};

const SIZE_BASE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-9 gap-1.5 text-base',
  md: 'min-h-10 gap-2 text-base',
  lg: 'min-h-12 gap-2 text-base',
};

const SIZE_PX_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3',
  md: 'px-4',
  lg: 'px-6',
};

const SIZE_PY_CLASSES: Record<ButtonSize, string> = {
  sm: 'py-1.5',
  md: 'py-2',
  lg: 'py-2.5',
};

const SPINNER_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
};

function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, fullWidth = false, disabled, type = 'button', className, children, ...rest },
  ref,
) {
  const hasCustomPx = typeof className === 'string' && /(?:^|\s)(?:[a-z0-9-]+:)*!?px-/.test(className);
  const hasCustomPy = typeof className === 'string' && /(?:^|\s)(?:[a-z0-9-]+:)*!?py-/.test(className);

  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-sans font-semibold transition-colors',
        'focus-visible:outline-none focus-visible:ring-2',
        'disabled:cursor-not-allowed disabled:opacity-60',
        VARIANT_CLASSES[variant],
        SIZE_BASE_CLASSES[size],
        !hasCustomPx && SIZE_PX_CLASSES[size],
        !hasCustomPy && SIZE_PY_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner className={SPINNER_SIZE_CLASSES[size]} />}
      {children}
    </button>
  );
});
