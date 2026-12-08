import { useEffect, useRef, useState } from 'react';
import { formatBankDisplay, SepayQrTicket } from '@/api/billing.api';
import { cn, Icon } from '@/components/basic';
import { formatCurrency } from '@/utils/format';

type CopyField = 'accountNumber' | 'transferContent';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below when clipboard permission is unavailable
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface SepayTransferInfoProps {
  ticket: Pick<
    SepayQrTicket,
    'bankCode' | 'bankName' | 'accountNumber' | 'amount' | 'transferContent'
  >;
  className?: string;
  compact?: boolean;
}

export function SepayTransferInfo({ ticket, className, compact = false }: SepayTransferInfoProps) {
  const [copiedField, setCopiedField] = useState<CopyField | null>(null);
  const [copyFailedField, setCopyFailedField] = useState<CopyField | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const handleCopy = async (field: CopyField, value: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedField(field);
      setCopyFailedField(null);
    } else {
      setCopiedField(null);
      setCopyFailedField(field);
    }
    timerRef.current = window.setTimeout(() => {
      setCopiedField(null);
      setCopyFailedField(null);
      timerRef.current = null;
    }, 2000);
  };

  const renderCopyButton = (field: CopyField, value: string, ariaLabel: string) => {
    const copied = copiedField === field;
    const failed = copyFailedField === field;
    return (
      <button
        type="button"
        onClick={() => void handleCopy(field, value)}
        aria-label={ariaLabel}
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium transition-colors',
          copied
            ? 'border-primary/40 bg-primary/10 text-primary'
            : failed
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-border bg-surface text-foreground hover:bg-surface-muted',
        )}
      >
        {copied && <Icon name="check" className="h-3.5 w-3.5" />}
        <span>{copied ? 'Đã sao chép' : failed ? 'Thử lại' : 'Sao chép'}</span>
      </button>
    );
  };

  return (
    <dl
      className={cn(
        'rounded-lg border border-border bg-surface-muted/60 text-left',
        compact ? 'space-y-1.5 p-2.5 text-xs' : 'space-y-2 p-3.5 text-sm',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <dt className="shrink-0 text-muted">Ngân hàng</dt>
        <dd className="text-right font-medium text-foreground">
          {formatBankDisplay(ticket.bankCode, ticket.bankName)}
        </dd>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <dt className="shrink-0 text-muted">Số tài khoản</dt>
        <dd className="ml-auto flex max-w-full items-center justify-end gap-2">
          <span className="select-all whitespace-nowrap font-mono font-medium tabular-nums text-foreground">
            {ticket.accountNumber}
          </span>
          {renderCopyButton('accountNumber', ticket.accountNumber, 'Sao chép số tài khoản')}
        </dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt className="shrink-0 text-muted">Số tiền</dt>
        <dd className="text-right font-semibold tabular-nums text-foreground">
          {formatCurrency(ticket.amount)}
        </dd>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <dt className="shrink-0 text-muted">Nội dung CK</dt>
        <dd className="ml-auto flex max-w-full items-center justify-end gap-2">
          <span className="select-all whitespace-nowrap text-right font-mono font-semibold text-foreground">
            {ticket.transferContent}
          </span>
          {renderCopyButton(
            'transferContent',
            ticket.transferContent,
            'Sao chép nội dung chuyển khoản',
          )}
        </dd>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {copiedField === 'accountNumber'
          ? 'Đã sao chép số tài khoản'
          : copiedField === 'transferContent'
            ? 'Đã sao chép nội dung chuyển khoản'
            : ''}
      </span>
    </dl>
  );
}
