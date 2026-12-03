import {
  InputHTMLAttributes,
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { todayLocalIso } from '@/utils/format';
import { Icon } from './Icon';
import {
  DMY_DATE_RE,
  ISO_DATE_RE,
  WEEKDAY_LABELS,
  buildMonthGrid,
  formatMaskedTyping,
  isSingleCharEdit,
  isWithinBounds,
  isoDateToDisplay,
  parseDateInput,
  parseYm,
  shiftMonth,
} from './date-picker-utils';
import { FieldWrapper, cn, describedBy } from './utils';

const POPOVER_WIDTH = 304;
const POPOVER_ESTIMATED_HEIGHT = 340;

export interface DatePickerProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> {
  label?: string;
  error?: string;
  hint?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  min?: string;
  max?: string;
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker(
  {
    label,
    error,
    hint,
    value,
    onChange,
    min,
    max,
    id,
    className,
    disabled,
    readOnly,
    required,
    placeholder = 'dd/mm/yyyy',
    onBlur,
    onKeyDown,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? `date-${generatedId}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  const wrapperRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const innerInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedValue = value && value.trim() !== '' ? value.trim() : null;

  const [text, setText] = useState(() => isoDateToDisplay(normalizedValue));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => parseYm(normalizedValue || todayLocalIso()));
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    setText(isoDateToDisplay(normalizedValue));
    if (normalizedValue && ISO_DATE_RE.test(normalizedValue)) {
      setView(parseYm(normalizedValue));
    }
  }, [normalizedValue]);

  const setInputRefs = useCallback(
    (node: HTMLInputElement | null) => {
      innerInputRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const updatePopoverPosition = useCallback(() => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportW = window.innerWidth || 1280;
    const viewportH = window.innerHeight || 720;
    const spaceBelow = viewportH - rect.bottom;
    const openAbove = spaceBelow < POPOVER_ESTIMATED_HEIGHT && rect.top > POPOVER_ESTIMATED_HEIGHT;
    const top = openAbove
      ? Math.max(8, rect.top - POPOVER_ESTIMATED_HEIGHT - 6)
      : Math.min(viewportH - 16, rect.bottom + 6);
    const left = Math.max(8, Math.min(rect.left, viewportW - POPOVER_WIDTH - 8));
    setPosition({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (wrapperRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        innerInputRef.current?.focus();
      }
    }

    function handleReposition() {
      updatePopoverPosition();
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePopoverPosition]);

  const todayIso = todayLocalIso();
  const canPickToday = isWithinBounds(todayIso, min, max);
  const cells = useMemo(() => buildMonthGrid(view.year, view.month), [view.year, view.month]);

  function commitIso(iso: string | null) {
    if (iso === null) {
      setText('');
      if (normalizedValue !== null) onChange(null);
      return;
    }
    if (!isWithinBounds(iso, min, max)) return;
    setText(isoDateToDisplay(iso));
    setView(parseYm(iso));
    if (iso !== normalizedValue) onChange(iso);
  }

  function handleTextChange(raw: string) {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setText('');
      if (normalizedValue !== null) onChange(null);
      return;
    }

    if (ISO_DATE_RE.test(trimmed)) {
      const parsedIso = parseDateInput(trimmed);
      if (parsedIso && isWithinBounds(parsedIso, min, max)) {
        commitIso(parsedIso);
        return;
      }
      setText(trimmed);
      return;
    }

    if (DMY_DATE_RE.test(trimmed)) {
      const parsedDmy = parseDateInput(trimmed);
      if (parsedDmy && isWithinBounds(parsedDmy, min, max)) {
        const isPasteLike = raw.length - text.length > 1 || !isSingleCharEdit(text, raw);
        if (isPasteLike || trimmed.length === 10) {
          commitIso(parsedDmy);
        } else {
          setText(trimmed);
          setView(parseYm(parsedDmy));
          if (parsedDmy !== normalizedValue) onChange(parsedDmy);
        }
        return;
      }
      setText(trimmed);
      return;
    }

    const masked = formatMaskedTyping(raw, text);
    setText(masked);

    if (masked.length === 10) {
      const parsed = parseDateInput(masked);
      if (parsed && isWithinBounds(parsed, min, max)) {
        setView(parseYm(parsed));
        if (parsed !== normalizedValue) onChange(parsed);
      }
    }
  }

  function handleInputBlur(event: React.FocusEvent<HTMLInputElement>) {
    const trimmed = text.trim();
    if (trimmed === '') {
      if (normalizedValue !== null) {
        onChange(null);
        setText(isoDateToDisplay(normalizedValue));
      }
    } else {
      const parsed = parseDateInput(trimmed);
      if (parsed && isWithinBounds(parsed, min, max)) {
        setText(isoDateToDisplay(parsed));
        setView(parseYm(parsed));
        if (parsed !== normalizedValue) onChange(parsed);
      } else {
        setText(isoDateToDisplay(normalizedValue));
      }
    }
    onBlur?.(event);
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && !open && !disabled && !readOnly) {
      event.preventDefault();
      setView(parseYm(normalizedValue || todayIso));
      setOpen(true);
    } else if (event.key === 'Enter' && text.trim()) {
      const parsed = parseDateInput(text);
      if (parsed && isWithinBounds(parsed, min, max)) {
        commitIso(parsed);
        setOpen(false);
      }
    }
    onKeyDown?.(event);
  }

  function togglePopover() {
    if (disabled || readOnly) return;
    setOpen((prev) => {
      if (!prev) {
        setView(parseYm(normalizedValue || todayIso));
      }
      return !prev;
    });
  }

  const hasCustomWidth =
    typeof className === 'string' && /(?:^|\s)(?:[a-z0-9-]+:)*!?w-/.test(className);
  const showClear = Boolean(normalizedValue) && !disabled && !readOnly && !required;

  const yearOptions = useMemo(() => {
    const minYear = min && ISO_DATE_RE.test(min) ? Number(min.slice(0, 4)) : 1950;
    const maxYear = max && ISO_DATE_RE.test(max) ? Number(max.slice(0, 4)) : Number(todayIso.slice(0, 4)) + 10;
    const start = Math.min(minYear, view.year);
    const end = Math.max(maxYear, view.year);
    const years: number[] = [];
    for (let y = end; y >= start; y -= 1) {
      years.push(y);
    }
    return years;
  }, [min, max, todayIso, view.year]);

  return (
    <FieldWrapper id={inputId} label={label} error={error} hint={hint}>
      <div
        ref={wrapperRef}
        className={cn(
          'relative flex h-10 min-w-0 items-center rounded border border-border bg-surface text-sm text-foreground',
          'focus-within:outline-none focus-within:ring-2 focus-within:ring-primary',
          disabled && 'cursor-not-allowed opacity-60',
          error && 'border-destructive focus-within:ring-destructive',
          !hasCustomWidth && 'w-full',
          className,
        )}
      >
        <input
          ref={setInputRefs}
          id={inputId}
          type="text"
          size={10}
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          onChange={(event) => handleTextChange(event.target.value)}
          onBlur={handleInputBlur}
          onKeyDown={handleInputKeyDown}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(errorId, hintId)}
          className="h-full w-full min-w-0 flex-1 bg-transparent pl-3 pr-1 text-sm tabular-nums text-foreground placeholder:text-muted focus:outline-none disabled:cursor-not-allowed"
          {...rest}
        />

        {showClear && (
          <button
            type="button"
            onClick={() => {
              commitIso(null);
              innerInputRef.current?.focus();
            }}
            aria-label="Xóa ngày"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={disabled || readOnly}
          onClick={togglePopover}
          aria-label="Mở lịch chọn ngày"
          aria-expanded={open}
          aria-haspopup="dialog"
          className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed"
        >
          <Icon name="calendar" className="h-4 w-4" />
        </button>
      </div>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Chọn ngày"
            style={{ top: `${position.top}px`, left: `${position.left}px`, width: `${POPOVER_WIDTH}px` }}
            className="fixed z-[60] rounded-xl border border-border bg-surface p-3 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={() => setView((cur) => shiftMonth(cur.year, cur.month, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <Icon name="chevron-left" className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Chọn tháng"
                  value={view.month}
                  onChange={(event) =>
                    setView((cur) => ({ ...cur, month: Number(event.target.value) }))
                  }
                  className="rounded border border-border bg-surface px-1.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((monthNum) => (
                    <option key={monthNum} value={monthNum}>
                      Tháng {monthNum}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Chọn năm"
                  value={view.year}
                  onChange={(event) =>
                    setView((cur) => ({ ...cur, year: Number(event.target.value) }))
                  }
                  className="rounded border border-border bg-surface px-1.5 py-1 text-xs font-medium tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {yearOptions.map((yearNum) => (
                    <option key={yearNum} value={yearNum}>
                      {yearNum}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-label="Tháng sau"
                onClick={() => setView((cur) => shiftMonth(cur.year, cur.month, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <Icon name="chevron-right" className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 text-center">
              {WEEKDAY_LABELS.map((dayLabel) => (
                <span key={dayLabel} className="py-1 text-xs font-medium text-muted">
                  {dayLabel}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5">
              {cells.map((cell) => {
                const selected = cell.iso === normalizedValue;
                const isToday = cell.iso === todayIso;
                const outOfRange = !isWithinBounds(cell.iso, min, max);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={outOfRange}
                    aria-label={isoDateToDisplay(cell.iso)}
                    aria-pressed={selected}
                    onClick={() => {
                      commitIso(cell.iso);
                      setOpen(false);
                      innerInputRef.current?.focus();
                    }}
                    className={cn(
                      'flex h-9 w-full items-center justify-center rounded-lg text-xs tabular-nums transition-colors',
                      'focus:outline-none focus:ring-2 focus:ring-primary',
                      selected
                        ? 'bg-primary font-semibold text-primary-foreground'
                        : isToday
                          ? 'border border-primary/50 bg-primary/10 font-semibold text-primary hover:bg-primary/20'
                          : cell.inCurrentMonth
                            ? 'text-foreground hover:bg-surface-muted'
                            : 'text-muted/60 hover:bg-surface-muted',
                      outOfRange && 'cursor-not-allowed opacity-35 hover:bg-transparent',
                    )}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
              <button
                type="button"
                disabled={!canPickToday}
                onClick={() => {
                  commitIso(todayIso);
                  setOpen(false);
                  innerInputRef.current?.focus();
                }}
                className="rounded px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Hôm nay
              </button>
              {!required && (
                <button
                  type="button"
                  onClick={() => {
                    commitIso(null);
                    setOpen(false);
                    innerInputRef.current?.focus();
                  }}
                  className="rounded px-2 py-1 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground"
                >
                  Xóa
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </FieldWrapper>
  );
});
