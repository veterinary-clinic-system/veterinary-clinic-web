import { Badge } from '@/components/basic';
import { AppointmentStatus } from '@/types/enums';
import { AppointmentPaymentSummary } from '@/types/models';
import { getPaymentSummaryBadgeInfo } from '@/utils/appointment-payment';
import { formatCurrency } from '@/utils/format';

export function AppointmentPaymentSummaryBadge({
  summary,
  appointmentStatus,
  showMethod = true,
  showAmounts = false,
  className = '',
}: {
  summary: AppointmentPaymentSummary | null | undefined;
  appointmentStatus?: AppointmentStatus;
  showMethod?: boolean;
  showAmounts?: boolean;
  className?: string;
}) {
  const info = getPaymentSummaryBadgeInfo(summary, appointmentStatus);
  if (!info) return null;

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`.trim()}>
      <Badge variant={info.variant}>{info.label}</Badge>
      {showMethod && info.methodLabel && (
        <span className="text-xs text-muted">{info.methodLabel}</span>
      )}
      {showAmounts && summary && summary.totalAmount > 0 && (
        <span className="text-xs tabular-nums text-muted">
          {summary.paid
            ? formatCurrency(summary.paidAmount || summary.totalAmount)
            : `${formatCurrency(summary.paidAmount)} / ${formatCurrency(summary.totalAmount)}`}
        </span>
      )}
    </span>
  );
}
