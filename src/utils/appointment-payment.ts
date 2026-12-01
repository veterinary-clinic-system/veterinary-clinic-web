import type { BadgeVariant } from '@/components/basic';
import { AppointmentStatus, InvoiceStatus, PaymentMethod } from '@/types/enums';
import { AppointmentPaymentSummary } from '@/types/models';

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case PaymentMethod.CASH:
      return 'Tiền mặt';
    case PaymentMethod.E_WALLET:
      return 'Ví điện tử';
    case PaymentMethod.CREDIT_CARD:
      return 'Thẻ tín dụng';
    case PaymentMethod.BANK_TRANSFER:
      return 'Chuyển khoản';
    case PaymentMethod.QR:
      return 'Quét mã QR';
  }
}

export function formatPaymentMethods(
  summary: AppointmentPaymentSummary | null | undefined,
): string | null {
  if (!summary) return null;
  const methods =
    summary.paymentMethods && summary.paymentMethods.length > 0
      ? summary.paymentMethods
      : summary.paymentMethod
        ? [summary.paymentMethod]
        : [];
  if (methods.length === 0) return null;
  const unique = Array.from(new Set(methods));
  return unique.map(paymentMethodLabel).join(', ');
}

export function getPaymentSummaryBadgeInfo(
  summary: AppointmentPaymentSummary | null | undefined,
  appointmentStatus?: AppointmentStatus,
): { label: string; variant: BadgeVariant; methodLabel: string | null } | null {
  const closedWithoutInvoice =
    !summary?.invoiceId &&
    (appointmentStatus === AppointmentStatus.CANCELLED ||
      appointmentStatus === AppointmentStatus.NO_SHOW);
  if (closedWithoutInvoice) return null;

  const methodLabel = formatPaymentMethods(summary);

  if (!summary) {
    return { label: 'Chưa thanh toán', variant: 'warning', methodLabel: null };
  }

  if (summary.paid || summary.status === InvoiceStatus.PAID) {
    return { label: 'Đã thanh toán', variant: 'success', methodLabel };
  }

  switch (summary.status) {
    case InvoiceStatus.PARTIALLY_PAID:
      return { label: 'Trả một phần', variant: 'warning', methodLabel };
    case InvoiceStatus.REFUNDED:
      return { label: 'Đã hoàn tiền', variant: 'destructive', methodLabel };
    case InvoiceStatus.CANCELLED:
      return { label: 'Hóa đơn đã hủy', variant: 'outline', methodLabel };
    case InvoiceStatus.PENDING:
    default:
      return { label: 'Chưa thanh toán', variant: 'warning', methodLabel };
  }
}
