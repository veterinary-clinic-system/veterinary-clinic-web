import axios from 'axios';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PublicSepayTicket, sepayApi } from '@/api/billing.api';
import { Badge, Button, Card, CardBody, Icon, Skeleton } from '@/components/basic';
import { SepayTransferInfo } from '@/components/SepayTransferInfo';
import { PaymentStatus } from '@/types/enums';
import { formatCurrency, formatDateTime } from '@/utils/format';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POLL_INTERVAL_MS = 3_000;

function isPendingStatus(status: PublicSepayTicket['status'] | undefined): boolean {
  return status === PaymentStatus.PENDING;
}

function isSuccessStatus(status: PublicSepayTicket['status'] | undefined): boolean {
  return status === PaymentStatus.SUCCESS || status === 'COMPLETED';
}

function getClosedCopy(status: PublicSepayTicket['status']): {
  badge: string;
  title: string;
  description: string;
} {
  if (status === 'EXPIRED') {
    return {
      badge: 'Đã hết hạn',
      title: 'Mã thanh toán đã hết hạn',
      description:
        'Liên kết thanh toán này đã quá thời gian hiệu lực. Vui lòng không chuyển khoản theo mã cũ; hãy liên hệ phòng khám hoặc đăng nhập để tạo mã mới.',
    };
  }
  if (status === 'CANCELLED') {
    return {
      badge: 'Đã hủy',
      title: 'Phiếu thanh toán đã bị hủy',
      description:
        'Phiên thanh toán này đã được hủy. Vui lòng không chuyển khoản theo mã cũ và liên hệ quầy lễ tân nếu cần hỗ trợ.',
    };
  }
  if (status === PaymentStatus.REFUNDED) {
    return {
      badge: 'Đã hoàn tiền',
      title: 'Giao dịch đã được hoàn tiền',
      description:
        'Khoản thanh toán này đã được ghi nhận hoàn tiền. Vui lòng liên hệ phòng khám nếu bạn cần thêm thông tin.',
    };
  }
  return {
    badge: 'Không thành công',
    title: 'Thanh toán không thành công',
    description:
      'Giao dịch chưa hoàn tất hoặc đã kết thúc. Vui lòng liên hệ phòng khám hoặc đăng nhập để kiểm tra hóa đơn và thanh toán lại.',
  };
}

function ActionLinks() {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
      <Link
        to="/"
        className="inline-flex min-h-touch items-center justify-center rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Về trang chủ
      </Link>
      <Link
        to="/my/appointments"
        className="inline-flex min-h-touch items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 font-medium text-foreground transition-colors hover:bg-surface-muted"
      >
        Tra cứu lịch hẹn
      </Link>
    </div>
  );
}

export function PublicPaymentPage() {
  const { code = '' } = useParams<{ code: string }>();
  const trimmedCode = code.trim();
  const isValidUuid = UUID_RE.test(trimmedCode);

  const ticketQuery = useQuery({
    queryKey: ['public-sepay-ticket', trimmedCode],
    queryFn: () => sepayApi.publicTicket(trimmedCode),
    enabled: isValidUuid,
    retry: false,
    refetchInterval: (query) => (isPendingStatus(query.state.data?.status) ? POLL_INTERVAL_MS : false),
  });

  if (!isValidUuid) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Card>
          <CardBody className="p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning-soft text-warning">
              <Icon name="alert" className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              Mã thanh toán không hợp lệ
            </h1>
            <p className="mt-2 text-sm text-muted">
              Liên kết thanh toán không đúng định dạng. Vui lòng kiểm tra lại đường dẫn do phòng
              khám gửi, hoặc đăng nhập để tra cứu lịch hẹn của bạn.
            </p>
            <ActionLinks />
          </CardBody>
        </Card>
      </div>
    );
  }

  if (ticketQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card>
          <CardBody className="space-y-4 p-8">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-5 w-40" />
            <div className="grid gap-6 sm:grid-cols-[208px_1fr]">
              <Skeleton className="h-52 w-52 rounded-lg" />
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }

  if (ticketQuery.isError || !ticketQuery.data) {
    const status = axios.isAxiosError(ticketQuery.error) ? ticketQuery.error.response?.status : undefined;
    const isNotFound = status === 400 || status === 404;

    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Card>
          <CardBody className="p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning-soft text-warning">
              <Icon name="alert" className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              {isNotFound ? 'Không tìm thấy phiếu thanh toán' : 'Không tải được thông tin thanh toán'}
            </h1>
            <p className="mt-2 text-sm text-muted">
              {isNotFound
                ? 'Phiếu thanh toán không tồn tại hoặc đã bị xóa. Vui lòng kiểm tra lại liên kết, hoặc đăng nhập để tra cứu lịch hẹn.'
                : 'Hệ thống đang gặp sự cố kết nối. Vui lòng thử tải lại sau ít giây.'}
            </p>
            {!isNotFound && (
              <div className="mt-5">
                <Button variant="secondary" onClick={() => void ticketQuery.refetch()}>
                  Thử tải lại
                </Button>
              </div>
            )}
            <ActionLinks />
          </CardBody>
        </Card>
      </div>
    );
  }

  const ticket = ticketQuery.data;

  if (isSuccessStatus(ticket.status)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Card>
          <CardBody className="p-8 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
              <Icon name="check" className="h-7 w-7" />
            </span>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Badge variant="success">Đã thanh toán</Badge>
              {ticket.invoiceCode && (
                <span className="rounded bg-surface-muted px-2 py-0.5 font-mono text-xs text-muted">
                  {ticket.invoiceCode}
                </span>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-semibold text-foreground">Thanh toán thành công</h1>
            <p className="mt-2 text-sm text-muted">
              Hệ thống đã ghi nhận khoản thanh toán cho hóa đơn của bạn. Vui lòng không chuyển khoản
              lại.
            </p>

            <dl className="mt-6 space-y-2 rounded-lg border border-border bg-surface-muted/50 p-4 text-left text-sm">
              {ticket.branchName && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Chi nhánh</dt>
                  <dd className="text-right font-medium text-foreground">{ticket.branchName}</dd>
                </div>
              )}
              {ticket.invoiceCode && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Mã hóa đơn</dt>
                  <dd className="text-right font-mono font-medium text-foreground">
                    {ticket.invoiceCode}
                  </dd>
                </div>
              )}
              {typeof ticket.amount === 'number' && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Số tiền</dt>
                  <dd className="text-right font-semibold tabular-nums text-foreground">
                    {formatCurrency(ticket.amount)}
                  </dd>
                </div>
              )}
              {ticket.paidAt && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Thời gian ghi nhận</dt>
                  <dd className="text-right tabular-nums text-foreground">
                    {formatDateTime(ticket.paidAt)}
                  </dd>
                </div>
              )}
            </dl>

            <ActionLinks />
          </CardBody>
        </Card>
      </div>
    );
  }

  if (!isPendingStatus(ticket.status)) {
    const closed = getClosedCopy(ticket.status);
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Card>
          <CardBody className="p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
              <Icon name="alert" className="h-6 w-6" />
            </span>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Badge variant="destructive">{closed.badge}</Badge>
              {ticket.invoiceCode && (
                <span className="rounded bg-surface-muted px-2 py-0.5 font-mono text-xs text-muted">
                  {ticket.invoiceCode}
                </span>
              )}
            </div>
            <h1 className="mt-3 text-xl font-semibold text-foreground">{closed.title}</h1>
            <p className="mt-2 text-sm text-muted">{closed.description}</p>
            {(ticket.branchName || typeof ticket.amount === 'number') && (
              <dl className="mt-5 space-y-2 rounded-lg border border-border bg-surface-muted/50 p-4 text-left text-sm">
                {ticket.branchName && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Chi nhánh</dt>
                    <dd className="text-right font-medium text-foreground">{ticket.branchName}</dd>
                  </div>
                )}
                {typeof ticket.amount === 'number' && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Số tiền</dt>
                    <dd className="text-right font-semibold tabular-nums text-foreground">
                      {formatCurrency(ticket.amount)}
                    </dd>
                  </div>
                )}
              </dl>
            )}
            <ActionLinks />
          </CardBody>
        </Card>
      </div>
    );
  }

  const hasTransferDetails = Boolean(
    ticket.bankCode &&
      ticket.accountNumber &&
      ticket.transferContent &&
      typeof ticket.amount === 'number',
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardBody className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Thanh toán VietQR · VetCare
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-foreground">
                {ticket.invoiceCode ? `Hóa đơn ${ticket.invoiceCode}` : 'Thanh toán hóa đơn'}
              </h1>
              {ticket.branchName && (
                <p className="mt-1 text-sm text-muted">{ticket.branchName}</p>
              )}
            </div>
            <Badge variant="warning">Chờ thanh toán</Badge>
          </div>

          <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-start">
            {ticket.qrImageUrl && (
              <div className="flex shrink-0 flex-col items-center gap-2">
                <img
                  src={ticket.qrImageUrl}
                  alt="Mã QR chuyển khoản VietQR"
                  className="h-56 w-56 rounded-xl border border-border bg-white object-contain p-2 shadow-sm"
                />
                <span className="text-xs text-muted">Quét mã bằng ứng dụng ngân hàng</span>
              </div>
            )}

            <div className="w-full min-w-0 flex-1 space-y-4">
              {hasTransferDetails ? (
                <SepayTransferInfo
                  ticket={{
                    bankCode: ticket.bankCode!,
                    bankName: ticket.bankName ?? undefined,
                    accountNumber: ticket.accountNumber!,
                    amount: ticket.amount!,
                    transferContent: ticket.transferContent!,
                  }}
                />
              ) : (
                <div className="rounded-lg border border-border bg-surface-muted/60 p-4 text-sm text-muted">
                  Phiếu thanh toán đang ở trạng thái chờ xác nhận. Vui lòng hoàn tất chuyển khoản
                  theo mã QR đã nhận tại phòng khám.
                </div>
              )}

              {ticket.expiresAt && (
                <p className="text-xs text-muted">
                  Hiệu lực đến:{' '}
                  <strong className="tabular-nums text-foreground">
                    {formatDateTime(ticket.expiresAt)}
                  </strong>
                </p>
              )}

              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-lg border border-primary/25 bg-primary/5 p-3.5 text-sm text-foreground"
              >
                <Icon name="clock" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <p className="font-medium">Đang chờ ngân hàng xác nhận</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Giữ nguyên nội dung chuyển khoản và giữ trang này mở — hệ thống tự kiểm tra mỗi
                    3 giây và xác nhận ngay khi tiền về.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Link to="/" className="text-sm font-medium text-primary hover:underline">
              ← Về trang chủ
            </Link>
            <Link to="/my/appointments" className="text-sm font-medium text-primary hover:underline">
              Tra cứu lịch hẹn →
            </Link>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
