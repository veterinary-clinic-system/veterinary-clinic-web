import { ChangeEvent, InputHTMLAttributes, forwardRef, useId } from 'react';
import { normalizeNumericInputEvent } from '@/utils/numeric-input';
import { FieldWrapper, cn, describedBy } from './utils';

export type InputType = 'text' | 'number' | 'date' | 'time' | 'email' | 'tel' | 'password';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
  hint?: string;
  type?: InputType;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, type = 'text', id, className, onChange, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? `input-${generatedId}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    if (type === 'number') {
      normalizeNumericInputEvent(event);
    }
    onChange?.(event);
  }

  return (
    <FieldWrapper id={inputId} label={label} error={error} hint={hint}>
      <input
        ref={ref}
        id={inputId}
        type={type}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(errorId, hintId)}
        className={cn(
          'h-10 w-full min-w-0 rounded border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted',
          'focus:outline-none focus:ring-2 focus:ring-primary',
          'disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-destructive focus:ring-destructive',
          className,
        )}
        onChange={handleChange}
        {...rest}
      />
    </FieldWrapper>
  );
});
