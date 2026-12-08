import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { appointmentsApi } from '@/api/appointments.api';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  DescriptionList,
  Icon,
  Skeleton,
  SkeletonText,
  Timeline,
  TimelineEntry,
  TriageBadge,
} from '@/components/basic';
import { QueryErrorState } from '@/components/QueryErrorState';
import { AppointmentPaymentSummaryBadge } from '@/components/AppointmentPaymentSummaryBadge';
import { MessageDoctorButton } from '@/components/messaging/MessageDoctorButton';
import { MESSAGEABLE_APPOINTMENT_STATUSES } from '@/components/messaging/messaging-shared';
import { AppointmentStatus, COMMON_SYMPTOM_LABEL_VI, InvoiceStatus } from '@/types/enums';
import { Appointment } from '@/types/models';
import { formatPaymentMethods } from '@/utils/appointment-payment';
import { APPOINTMENT_STATUS_TONE, canCancel } from '@/utils/appointment-status';
import { getErrorMessage } from '@/utils/errors';
import { formatCurrency, formatDateTime, formatWeekdayDateTimeVN } from '@/utils/format';
import { APPOINTMENT_STATUS_LABEL_VI } from '@/utils/labels';
import { displayPetName } from '@/utils/pet-name';
import { CancelAppointmentDialog } from '../components/CancelAppointmentDialog';
import { InvoicePayButton } from '../pet-profile/InvoicePayButton';

type TimedEntry = TimelineEntry & { sortAt: number };

const toMs = (value: string | null | undefined): number => {
  const ms = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
};

function buildTimeline(appointment: Appointment): TimelineEntry[] {
  const status = appointment.status as AppointmentStatus;
  const isClosed =
    status === AppointmentStatus.CANCELLED || status === AppointmentStatus.NO_SHOW;
  const createdAt = (appointment as Appointment & { createdAt?: string }).createdAt;

  const entries: TimedEntry[] = [];

  if (createdAt) {
    entries.push({
      id: 'created',
      sortAt: toMs(createdAt),
      time: formatDateTime(createdAt),
      title: 'Đặt lịch thành công',
      tone: 'muted',
    });
  }

  entries.push({
    id: 'scheduled',
    sortAt: toMs(appointment.startAt),
    time: formatDateTime(appointment.startAt),
    title: isClosed ? 'Giờ hẹn khám (không diễn ra)' : 'Giờ hẹn khám',
    description: appointment.service?.item.itemName,
    tone: isClosed ? 'muted' : 'default',
  });

  // Lịch đã hủy / không đến thì không còn "Dự kiến kết thúc".
  if (!isClosed && status !== AppointmentStatus.COMPLETED) {
    entries.push({
      id: 'expected-end',
      sortAt: toMs(appointment.endAt),
      time: formatDateTime(appointment.endAt),
      title: 'Dự kiến kết thúc',
      tone: 'muted',
    });
  }

  const summary = appointment.paymentSummary;
  if (summary?.paidAt && summary.paidAmount > 0) {
    entries.push({
      id: 'paid',
      sortAt: toMs(summary.paidAt),
      time: formatDateTime(summary.paidAt),
      title: 'Đã thanh toán',
      description: formatCurrency(summary.paidAmount),
      tone: 'success',
    });
  }
  if (summary?.refundedAt && (summary.refundedAmount ?? 0) > 0) {
    entries.push({
      id: 'refunded',
      sortAt: toMs(summary.refundedAt),
      time: formatDateTime(summary.refundedAt),
      title: 'Đã hoàn tiền',
      description: formatCurrency(summary.refundedAmount ?? 0),
      tone: 'success',
    });
  }

  if (appointment.cancelledAt) {
    entries.push({
      id: 'cancelled',
      sortAt: toMs(appointment.cancelledAt),
      time: formatDateTime(appointment.cancelledAt),
      title: status === AppointmentStatus.NO_SHOW ? 'Ghi nhận không đến' : 'Lịch hẹn đã hủy',
      description: (
        <>
          {appointment.cancelledBy?.fullName && (
            <p>Thực hiện bởi: {appointment.cancelledBy.fullName}</p>
          )}
          {appointment.cancelReason && <p className="mt-1">Lý do: {appointment.cancelReason}</p>}
        </>
      ),
      tone: 'danger',
    });
  } else if (status === AppointmentStatus.COMPLETED) {
    const completedAt =
      (appointment as Appointment & { updatedAt?: string }).updatedAt ?? appointment.endAt;
    entries.push({
      id: 'completed',
      sortAt: toMs(completedAt),
      time: formatDateTime(completedAt),
      title: 'Buổi khám đã hoàn tất',
      description: 'Chẩn đoán và đơn thuốc đã được lưu vào hồ sơ của bé.',
      tone: 'success',
    });
  }

  // Sắp xếp theo đúng trình tự thời gian thực tế (cũ → mới).
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.sortAt - b.entry.sortAt || a.index - b.index)
    .map(({ entry: { sortAt: _sortAt, ...rest } }) => rest);
}

/** Trạng thái hoàn tiền cho lịch đã hủy/không đến nhưng đã thu tiền. */
function getRefundInfo(appointment: Appointment): string | null {
  const status = appointment.status as AppointmentStatus;
  const summary = appointment.paymentSummary;
  if (status !== AppointmentStatus.CANCELLED && status !== AppointmentStatus.NO_SHOW) return null;
  if (!summary || (summary.paidAmount <= 0 && (summary.refundedAmount ?? 0) <= 0)) return null;
  const refunded = summary.refundedAmount ?? 0;
  if (refunded > 0 && refunded >= summary.paidAmount) {
    return `Đã hoàn đủ ${formatCurrency(refunded)}`;
  }
  if (refunded > 0) {
    return `Đã hoàn ${formatCurrency(refunded)} / ${formatCurrency(summary.paidAmount)}`;
  }
  return `Chưa hoàn tiền (${formatCurrency(summary.paidAmount)}) — vui lòng liên hệ chi nhánh để được hỗ trợ hoàn tiền`;
}

export function MyAppointmentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [cancelOpen, setCancelOpen] = useState(false);

  const {
    data: appointment,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['appointments', id],
    queryFn: () => appointmentsApi.getOne(id),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Skeleton className="h-10 w-2/3" />
        <SkeletonText lines={8} className="mt-6" />
      </div>
    );
  }

  if (isError || !appointment) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <QueryErrorState
          error={error}
          title="Không xem được lịch hẹn này"
          description={getErrorMessage(
            error,
            'Lịch hẹn không tồn tại, hoặc không thuộc về tài khoản của bạn.',
          )}
          onRetry={() => void refetch()}
        />
        <Button variant="secondary" className="mt-4" onClick={() => navigate('/my/appointments')}>
          Về danh sách lịch hẹn
        </Button>
      </div>
    );
  }

  const status = appointment.status as AppointmentStatus;
  const cancellable = canCancel(status);
  const rebookable = !cancellable;
  const summary = `${formatDateTime(appointment.startAt)} · ${appointment.service?.item.itemName ?? 'Khám thú y'}`;
  const paymentSummary = appointment.paymentSummary;
  const remainingAmount = paymentSummary
    ? Math.max(
        0,
        paymentSummary.remainingAmount ?? paymentSummary.totalAmount - paymentSummary.paidAmount,
      )
    : 0;
  const payableInvoiceId =
    paymentSummary?.invoiceId &&
    !paymentSummary.paid &&
    paymentSummary.status === InvoiceStatus.PENDING &&
    paymentSummary.paidAmount <= 0 &&
    remainingAmount > 0 &&
    status !== AppointmentStatus.CANCELLED &&
    status !== AppointmentStatus.NO_SHOW
      ? paymentSummary.invoiceId
      : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link
        to="/my/appointments"
        className="inline-flex min-h-touch items-center gap-1 text-sm text-primary hover:underline"
      >
        <Icon name="chevron-left" className="h-4 w-4" />
        Lịch hẹn của tôi
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {formatWeekdayDateTimeVN(appointment.startAt)}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {appointment.service?.item.itemName ?? 'Khám thú y'}
            {appointment.pet && ` · ${displayPetName(appointment.pet.name)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={APPOINTMENT_STATUS_TONE[status] ?? 'neutral'}>
            {APPOINTMENT_STATUS_LABEL_VI[status]}
          </Badge>
          <AppointmentPaymentSummaryBadge
            summary={appointment.paymentSummary}
            appointmentStatus={status}
            showMethod={false}
          />
          {appointment.priorityColor && <TriageBadge color={appointment.priorityColor} />}
        </div>
      </div>

      {}
      <div className="mt-5 flex flex-wrap gap-2">
        {cancellable && (
          <Button variant="secondary" onClick={() => setCancelOpen(true)}>
            <Icon name="close" className="h-4 w-4" />
            Hủy lịch hẹn
          </Button>
        )}
        {MESSAGEABLE_APPOINTMENT_STATUSES.includes(status) && appointment.doctorId && (
          <MessageDoctorButton doctorId={appointment.doctorId} />
        )}
        {rebookable && (
          <Button onClick={() => navigate('/booking', { state: { petId: appointment.petId } })}>
            <Icon name="calendar" className="h-4 w-4" />
            Đặt lịch mới cho bé này
          </Button>
        )}
        {appointment.branch?.phone && (
          <a
            href={`tel:${appointment.branch.phone.replace(/\s/g, '')}`}
            className="inline-flex min-h-touch items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-foreground hover:bg-surface-muted"
          >
            <Icon name="phone" className="h-4 w-4" />
            Gọi chi nhánh
          </a>
        )}
      </div>

      {appointment.cancelledAt && (
        <Alert
          tone="danger"
          title={status === AppointmentStatus.NO_SHOW ? 'Ghi nhận không đến' : 'Lịch hẹn đã hủy'}
          className="mt-5"
        >
          {appointment.cancelReason ?? 'Không có lý do được ghi lại.'}
        </Alert>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_18rem]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle as="h2">Thông tin buổi khám</CardTitle>
            </CardHeader>
            <CardBody>
              <DescriptionList
                items={[
                  { label: 'Chi nhánh', value: appointment.branch?.branchName },
                  { label: 'Địa chỉ', value: appointment.branch?.address, wide: true },
                  {
                    label: 'Bác sĩ',
                    value: appointment.doctor?.fullName ?? 'Phòng khám sắp xếp',
                  },
                  {
                    label: 'Dịch vụ',
                    value: appointment.service?.item.itemName,
                  },
                  {
                    label: 'Giá tham khảo',
                    value:
                      appointment.service?.item.unitPrice !== undefined
                        ? formatCurrency(appointment.service.item.unitPrice)
                        : null,
                  },
                  {
                    label: 'Thanh toán',
                    value: (
                      <AppointmentPaymentSummaryBadge
                        summary={appointment.paymentSummary}
                        appointmentStatus={status}
                        showMethod={false}
                        showAmounts
                      />
                    ),
                  },
                  ...(getRefundInfo(appointment)
                    ? [{ label: 'Hoàn tiền', value: getRefundInfo(appointment) }]
                    : []),
                  ...(formatPaymentMethods(appointment.paymentSummary)
                    ? [
                        {
                          label: 'Phương thức thanh toán',
                          value: formatPaymentMethods(appointment.paymentSummary),
                        },
                      ]
                    : []),
                  ...(appointment.paymentSummary?.invoiceCode
                    ? [
                        {
                          label: 'Mã hóa đơn',
                          value: appointment.paymentSummary.invoiceCode,
                        },
                      ]
                    : []),
                  ...(status === AppointmentStatus.CANCELLED ||
                  status === AppointmentStatus.NO_SHOW
                    ? []
                    : [{ label: 'Kết thúc dự kiến', value: formatDateTime(appointment.endAt) }]),
                ]}
              />
              {payableInvoiceId && (
                <div className="mt-4 flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/40 p-4">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Thanh toán trực tuyến bằng VietQR
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {remainingAmount > 0
                        ? `Còn lại ${formatCurrency(remainingAmount)}. Tạo mã QR để chuyển khoản và tự động đối soát.`
                        : 'Tạo mã QR để chuyển khoản và tự động đối soát hóa đơn này.'}
                    </p>
                  </div>
                  <InvoicePayButton
                    invoiceId={payableInvoiceId}
                    petId={appointment.petId ?? undefined}
                    align="left"
                  />
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle as="h2">Thú cưng</CardTitle>
              {appointment.petId && (
                <Link
                  to={`/my/pets/${appointment.petId}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Xem hồ sơ
                </Link>
              )}
            </CardHeader>
            <CardBody>
              <DescriptionList
                items={[
                  {
                    label: 'Tên',
                    value: appointment.pet ? displayPetName(appointment.pet.name) : null,
                  },
                  { label: 'Giống', value: appointment.pet?.breed?.breedName },
                  { label: 'Loài', value: appointment.pet?.breed?.species?.speciesName },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle as="h2">Triệu chứng đã khai</CardTitle>
            </CardHeader>
            <CardBody>
              {appointment.commonSymptoms.length === 0 &&
              !appointment.otherSymptoms &&
              appointment.photoUrls.length === 0 &&
              appointment.videoUrls.length === 0 ? (
                <p className="text-sm text-muted">Không có mô tả triệu chứng.</p>
              ) : (
                <>
                  {appointment.commonSymptoms.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {appointment.commonSymptoms.map((symptom) => (
                        <li key={symptom}>
                          <Badge variant="outline">{COMMON_SYMPTOM_LABEL_VI[symptom]}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                  {appointment.otherSymptoms && (
                    <p className="mt-3 whitespace-pre-line text-sm text-foreground">
                      {appointment.otherSymptoms}
                    </p>
                  )}
                  {appointment.photoUrls.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-3">
                      {appointment.photoUrls.map((url, index) => (
                        <li key={url}>
                          <a href={url} target="_blank" rel="noopener noreferrer">
                            <img
                              src={url}
                              alt={`Ảnh triệu chứng ${index + 1}`}
                              loading="lazy"
                              className="h-24 w-24 rounded-lg border border-border object-cover"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  {appointment.videoUrls.length > 0 && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {appointment.videoUrls.map((url) => (
                        <video
                          key={url}
                          src={url}
                          controls
                          preload="metadata"
                          className="w-full rounded-lg border border-border"
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </CardBody>
          </Card>
        </div>

        <Card as="section" className="h-fit">
          <CardHeader>
            <CardTitle as="h2">Diễn biến</CardTitle>
          </CardHeader>
          <CardBody>
            <Timeline entries={buildTimeline(appointment)} />
          </CardBody>
        </Card>
      </div>

      <CancelAppointmentDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        appointmentId={appointment.id}
        summary={summary}
      />
    </div>
  );
}
