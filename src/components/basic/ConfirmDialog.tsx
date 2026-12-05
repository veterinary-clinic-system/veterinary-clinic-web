import { MouseEvent, ReactNode, useCallback, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button, ButtonVariant } from './Button';
import { Icon, IconName } from './Icon';
import { useDismissableLayer } from './use-dismissable-layer';
import { cn } from './utils';

export type ConfirmDialogTone = 'primary' | 'warning' | 'danger' | 'info';

export interface ConfirmDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmIcon?: IconName;
  destructive?: boolean;
  tone?: ConfirmDialogTone;
  eyebrow?: string;
  icon?: IconName;
  badge?: ReactNode;
  children?: ReactNode;
  loading?: boolean;
  className?: string;
}

interface ToneVisual {
  accentBar: string;
  medallion: string;
  defaultIcon: IconName;
  defaultEyebrow: string;
  confirmVariant: ButtonVariant;
}

const TONE_VISUALS: Record<ConfirmDialogTone, ToneVisual> = {
  primary: {
    accentBar: 'bg-[#2d8a6e]',
    medallion: 'border-[#18705b]/25 bg-[#edf5ef] text-[#18705b]',
    defaultIcon: 'clipboard-check',
    defaultEyebrow: 'Xác nhận hệ thống',
    confirmVariant: 'primary',
  },
  warning: {
    accentBar: 'bg-warning',
    medallion: 'border-warning/30 bg-warning-soft text-warning',
    defaultIcon: 'alert',
    defaultEyebrow: 'Cảnh báo xác nhận',
    confirmVariant: 'warning',
  },
  danger: {
    accentBar: 'bg-danger',
    medallion: 'border-danger/30 bg-danger-soft text-danger',
    defaultIcon: 'alert',
    defaultEyebrow: 'Cảnh báo thao tác',
    confirmVariant: 'destructive',
  },
  info: {
    accentBar: 'bg-info',
    medallion: 'border-info/25 bg-info-soft text-info',
    defaultIcon: 'info',
    defaultEyebrow: 'Thông báo hệ thống',
    confirmVariant: 'primary',
  },
};

const MODAL_ROOT_ID = 'modal-root';

function getOrCreateModalRoot(): HTMLElement {
  let root = document.getElementById(MODAL_ROOT_ID);
  if (!root) {
    root = document.createElement('div');
    root.id = MODAL_ROOT_ID;
    document.body.appendChild(root);
  }
  return root;
}

export function ConfirmDialog({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  confirmIcon,
  destructive = false,
  tone,
  eyebrow,
  icon,
  badge,
  children,
  loading = false,
  className,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const resolvedTone: ConfirmDialogTone = tone ?? (destructive ? 'danger' : 'primary');
  const visual = TONE_VISUALS[resolvedTone];
  const resolvedIcon = icon ?? visual.defaultIcon;
  const resolvedEyebrow = eyebrow ?? visual.defaultEyebrow;

  const handleDismiss = useCallback(() => {
    if (!loading) {
      onCancel();
    }
  }, [loading, onCancel]);

  useDismissableLayer(dialogRef, {
    open,
    onDismiss: handleDismiss,
    trapFocus: true,
    lockScroll: true,
    closeOnOutsideClick: false,
  });

  if (!open) return null;

  function handleBackdropMouseDown(event: MouseEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (event.target === event.currentTarget && !loading) {
      onCancel();
    }
  }

  const hasCustomMaxWidth =
    typeof className === 'string' && /(?:^|\s)(?:[a-z0-9-]+:)*!?max-w-/.test(className);

  return createPortal(
    <div
      className="vetcare-dialog vetcare-dialog-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4"
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        data-vetcare-dialog-tone={resolvedTone}
        className={cn(
          'vetcare-dialog-panel flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl bg-surface text-foreground focus:outline-none',
          !hasCustomMaxWidth && 'max-w-md',
          className,
        )}
      >
        <div aria-hidden="true" className={cn('h-1 w-full shrink-0', visual.accentBar)} />

        <div className="vetcare-dialog-header relative flex shrink-0 items-center justify-between gap-3 overflow-hidden px-5 py-3">
          <Icon
            name="paw"
            className="pointer-events-none absolute -right-2 -top-2 !h-16 !w-16 rotate-12 text-[#b9edce] opacity-[0.09]"
          />

          <div className="relative flex min-w-0 items-center gap-2.5">
            <span className="vetcare-dialog-brand-badge flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
              <Icon name="stethoscope" className="!h-4 !w-4" />
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[0.9375rem] font-bold tracking-tight text-[#f5faf8]">
                VetCare<span className="text-[#b9edce]">.</span>
              </span>
              <span aria-hidden="true" className="h-3.5 w-px bg-white/25" />
              <span className="truncate text-[0.875rem] font-medium text-[#d4eddd]">
                {resolvedEyebrow}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            disabled={loading}
            aria-label="Đóng"
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#c8d6d5] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b9edce] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="close" className="!h-4 !w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
                visual.medallion,
              )}
              aria-hidden="true"
            >
              <Icon name={resolvedIcon} className="h-5 w-5" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={titleId} className="text-lg font-bold leading-snug tracking-tight text-foreground">
                  {title}
                </h2>
                {badge}
              </div>

              <div id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-muted">
                {description}
              </div>
            </div>
          </div>

          {children && <div className="mt-4">{children}</div>}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border bg-surface-muted px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end">
          <Button variant="secondary" onClick={handleDismiss} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={visual.confirmVariant} onClick={onConfirm} loading={loading}>
            {!loading && confirmIcon && <Icon name={confirmIcon} className="!h-4 !w-4" />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    getOrCreateModalRoot(),
  );
}
