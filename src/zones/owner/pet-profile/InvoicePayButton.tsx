import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sepayApi } from '@/api/billing.api';
import { Button } from '@/components/basic';
import { SepayTransferInfo } from '@/components/SepayTransferInfo';
import { PaymentStatus } from '@/types/enums';
import { getErrorMessage } from '@/utils/errors';
import { formatCurrency } from '@/utils/format';

/**
 * Chủ nuôi tự thanh toán hoá đơn "Chưa thanh toán" bằng mã VietQR. Trước đây danh sách chỉ là
 * chữ tĩnh và API tạo QR chỉ mở cho thu ngân (403).
 */
export function InvoicePayButton({
  invoiceId,
  petId,
  align = 'right',
}: {
  invoiceId: string;
  petId?: string;
  align?: 'left' | 'right';
}) {
  const queryClient = useQueryClient();
  const ticketMutation = useMutation({ mutationFn: () => sepayApi.createQrForOwner(invoiceId) });
  const ticket = ticketMutation.data;

  const statusQuery = useQuery({
    queryKey: ['owner-sepay-ticket', ticket?.paymentId],
    queryFn: () => sepayApi.publicTicket(ticket!.paymentId),
    enabled: !!ticket,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return !status || status === PaymentStatus.PENDING ? 3_000 : false;
    },
  });
  const paid = statusQuery.data?.status === PaymentStatus.SUCCESS;

  // Làm mới hồ sơ sức khoẻ và danh sách/chi tiết lịch hẹn MỘT lần khi vừa thanh toán xong.
  useEffect(() => {
    if (!paid) return;
    if (petId) {
      void queryClient.invalidateQueries({ queryKey: ['pets', petId, 'owner-health-record'] });
    }
    void queryClient.invalidateQueries({ queryKey: ['appointments'] });
  }, [paid, petId, queryClient]);

  if (paid) {
    return <p className="text-sm font-semibold text-success">Đã thanh toán, cảm ơn bạn!</p>;
  }

  if (!ticket) {
    return (
      <div className={`flex flex-col gap-1 ${align === 'left' ? 'items-start' : 'items-end'}`}>
        <Button
          size="sm"
          onClick={() => ticketMutation.mutate()}
          loading={ticketMutation.isPending}
          disabled={ticketMutation.isPending}
        >
          Thanh toán
        </Button>
        {ticketMutation.isError && (
          <p
            className={`max-w-[260px] text-xs text-danger ${
              align === 'left' ? 'text-left' : 'text-right'
            }`}
          >
            {getErrorMessage(ticketMutation.error, 'Chưa tạo được mã thanh toán, vui lòng thử lại.')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="w-full rounded-lg border border-border bg-surface-muted p-4 text-center sm:w-auto sm:min-w-80">
      <p className="text-sm font-semibold text-foreground">
        Quét mã để thanh toán {formatCurrency(ticket.amount)}
      </p>
      <img
        src={ticket.qrImageUrl}
        alt={`Mã QR thanh toán hóa đơn ${ticket.invoiceCode}`}
        className="mx-auto mt-3 w-full max-w-56 rounded-lg border border-border bg-white p-1.5"
      />
      <SepayTransferInfo ticket={ticket} compact className="mt-3 bg-surface" />
      <p className="mt-2 text-xs text-muted">Hệ thống tự xác nhận khi nhận được tiền.</p>
    </div>
  );
}
