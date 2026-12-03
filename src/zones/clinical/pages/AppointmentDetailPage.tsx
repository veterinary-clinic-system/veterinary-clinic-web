import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { useAuth } from '@/context/AuthContext';
import { appointmentsApi } from '@/api/appointments.api';
import { prescreeningApi } from '@/api/prescreening.api';
import { AppointmentPaymentSummaryBadge } from '@/components/AppointmentPaymentSummaryBadge';
import { Skeleton, SkeletonText } from '@/components/basic';
import { QueryErrorState } from '@/components/QueryErrorState';
import { billingApi } from '@/api/billing.api';
import {
  AppointmentStatus,
  COMMON_SYMPTOM_LABEL_VI,
  PRIORITY_COLOR_LABEL_VI,
  Permission,
  PriorityColor,
  Role,
} from '@/types/enums';
import { COUNTER_ROLES } from '@/types/permission-groups';
import { formatDateTime, maskDeletedPhone } from '@/utils/format';
import { APPOINTMENT_STATUS_LABEL_VI, triageColorClasses } from '@/utils/labels';
import { hasPermission } from '@/utils/permissions';
import { displayPetName } from '@/utils/pet-name';

export function AppointmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, permissions } = useAuth();
  const queryClient = useQueryClient();

  const canViewInvoice = hasPermission(user?.role, permissions, Permission.INVOICE_VIEW);
  const canViewBillingRoute = Boolean(
    user && COUNTER_ROLES.includes(user.role) && canViewInvoice,
  );
  const canCreateInvoice = Boolean(
    user &&
      COUNTER_ROLES.includes(user.role) &&
      hasPermission(user.role, permissions, Permission.INVOICE_CREATE),
  );

  const apptQuery = useQuery({
    queryKey: ['appointment', id],
    queryFn: () => appointmentsApi.getOne(id!),
    enabled: !!id,
  });
  const appt = apptQuery.data;

  const prescreeningQuery = useQuery({
    queryKey: ['prescreening', id],
    queryFn: () => prescreeningApi.getForAppointment(id!),
    enabled: !!id,
    retry: false,
  });
  // API trả 200 + null khi chưa chạy sàng lọc (bản cũ trả 404 - vẫn hiểu như nhau).
  const prescreeningNotFound =
    (prescreeningQuery.isSuccess && !prescreeningQuery.data) ||
    (prescreeningQuery.isError && (prescreeningQuery.error as AxiosError)?.response?.status === 404);

  const rerunMutation = useMutation({
    mutationFn: () => prescreeningApi.rerun(id!),
    onSuccess: (data) => queryClient.setQueryData(['prescreening', id], data),
  });

  const invoiceQuery = useQuery({
    queryKey: ['invoice-by-appointment', id],
    queryFn: () => billingApi.getByAppointment(id!),
    enabled: !!id && canViewInvoice,
  });

  const generateInvoiceMutation = useMutation({
    mutationFn: () => billingApi.generate(id!),
    onSuccess: (invoice) => queryClient.setQueryData(['invoice-by-appointment', id], invoice),
  });

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => appointmentsApi.cancel(id!, reason),
    onSuccess: (updated) => queryClient.setQueryData(['appointment', id], updated),
  });

  const noShowMutation = useMutation({
    mutationFn: (reason: string) => appointmentsApi.markNoShow(id!, reason || undefined),
    onSuccess: (updated) => queryClient.setQueryData(['appointment', id], updated),
  });

  const [endDialog, setEndDialog] = useState<'cancel' | 'no-show' | null>(null);
  const [endReason, setEndReason] = useState('');

  const [formPriority, setFormPriority] = useState<PriorityColor | ''>('');
  const [formStatus, setFormStatus] = useState<AppointmentStatus | ''>('');
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    if (appt) {
      setFormPriority(appt.priorityColor ?? '');
      setFormStatus(appt.status);
      setFormNotes(appt.notes ?? '');
    }
  }, [appt]);

  const updateMutation = useMutation({
    mutationFn: () =>
      appointmentsApi.update(id!, {
        priorityColor: formPriority || undefined,
        status: (formStatus || undefined) as AppointmentStatus | undefined,
        notes: formNotes,
      }),
    onSuccess: (updated) => queryClient.setQueryData(['appointment', id], updated),
  });

  if (apptQuery.isLoading) {
    return (
      <div className="flex flex-col gap-stack">
        <Skeleton className="h-12 w-2/3" />
        <SkeletonText lines={6} />
      </div>
    );
  }

  if (!appt) {
    return (
      <QueryErrorState
        error={apptQuery.error}
        title="Không tìm thấy lịch hẹn"
        description="Lịch hẹn có thể đã bị hủy, hoặc mã trong đường dẫn không đúng."
        onRetry={() => void apptQuery.refetch()}
      />
    );
  }

  const canOverride = hasPermission(user?.role, permissions, Permission.APPOINTMENT_UPDATE);

  const isFinished =
    appt.status === AppointmentStatus.COMPLETED ||
    appt.status === AppointmentStatus.CANCELLED ||
    appt.status === AppointmentStatus.NO_SHOW;
  // Đã hủy / khách không đến: hồ sơ đóng - không chạy lại AI (ghi đè mức ưu tiên lịch sử),
  // không đổi trạng thái, không tạo hóa đơn. Backend cũng chặn, đây chỉ để không mời bấm.
  const isClosed =
    appt.status === AppointmentStatus.CANCELLED || appt.status === AppointmentStatus.NO_SHOW;
  const isCheckedIn =
    appt.status === AppointmentStatus.CHECKED_IN || appt.status === AppointmentStatus.IN_PROGRESS;
  const isKeywordFallback = prescreeningQuery.data?.modelVersion === KEYWORD_TRIAGE_MODEL_VERSION;
  const suspectedDiseaseGroups = prescreeningQuery.data?.aiSuspectedDiseaseGroups ?? [];
  const aiDiseasePredictions = prescreeningQuery.data?.rawAiResponse?.diseases ?? [];
  const extractedSymptomKeywords = prescreeningQuery.data?.extractedSymptomKeywords ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Lịch hẹn — {appt.pet ? displayPetName(appt.pet.name) : 'Thú cưng'}
          </h1>
          <p className="text-muted">{formatDateTime(appt.startAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {}
          {user?.role === Role.DOCTOR &&
            !isFinished &&
            (isCheckedIn ? (
              <Link
                to={`/staff/appointments/${appt.id}/exam`}
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Bắt đầu khám
              </Link>
            ) : (
              <span
                className="rounded border border-border px-4 py-2 text-sm text-muted"
                title="Lễ tân phải check-in thú cưng trước khi ghi phiếu khám."
              >
                Chờ lễ tân check-in
              </span>
            ))}
          {!isFinished && (
            <button
              type="button"
              onClick={() => {
                setEndReason('');
                setEndDialog('cancel');
              }}
              className="rounded border border-destructive px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/10"
            >
              Hủy lịch hẹn
            </button>
          )}
          {}
          {!isFinished && !isCheckedIn && (
            <button
              type="button"
              onClick={() => {
                setEndReason('');
                setEndDialog('no-show');
              }}
              className="rounded border border-border px-4 py-2 text-sm font-medium hover:bg-surface-muted"
            >
              Khách không đến
            </button>
          )}
        </div>
      </div>

      {}
      {appt.cancelledAt && (
        <section className="rounded border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-medium text-destructive">
            {appt.status === AppointmentStatus.NO_SHOW ? 'Khách không đến' : 'Lịch hẹn đã bị hủy'}
          </p>
          <p className="mt-1">
            {/* Không có người hủy = tác vụ tự động đóng lịch quá ngày. */}
            Bởi <strong>{appt.cancelledBy?.fullName ?? 'Hệ thống (tự động)'}</strong> lúc{' '}
            {formatDateTime(appt.cancelledAt)}
          </p>
          <p className="mt-0.5 text-muted">Lý do: {appt.cancelReason ?? '—'}</p>
        </section>
      )}

      {endDialog && (
        <EndAppointmentDialog
          mode={endDialog}
          reason={endReason}
          onReasonChange={setEndReason}
          pending={cancelMutation.isPending || noShowMutation.isPending}
          error={
            cancelMutation.isError || noShowMutation.isError
              ? 'Không thực hiện được - vui lòng kiểm tra lại lý do và trạng thái lịch hẹn.'
              : null
          }
          onClose={() => setEndDialog(null)}
          onConfirm={() => {
            const done = () => setEndDialog(null);
            if (endDialog === 'cancel') {
              cancelMutation.mutate(endReason.trim(), { onSuccess: done });
            } else {
              noShowMutation.mutate(endReason.trim(), { onSuccess: done });
            }
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded border border-border bg-surface p-4">
          <h2 className="mb-3 font-medium">Thông tin lịch hẹn</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-muted">Thú cưng</dt>
            <dd>
              <Link to={`/staff/patients/${appt.petId}`} className="text-primary hover:underline">
                {appt.pet ? displayPetName(appt.pet.name) : '—'}
              </Link>
            </dd>
            <dt className="text-muted">Chủ nuôi</dt>
            <dd>
              {appt.pet?.owner?.fullName ?? '—'} · {maskDeletedPhone(appt.pet?.owner?.phone)}
            </dd>
            <dt className="text-muted">Bác sĩ</dt>
            <dd>{appt.doctor?.fullName ?? '—'}</dd>
            <dt className="text-muted">Chi nhánh</dt>
            <dd>{appt.branch?.branchName ?? '—'}</dd>
            <dt className="text-muted">Dịch vụ</dt>
            <dd>{appt.service?.item.itemName ?? '—'}</dd>
            <dt className="text-muted">Trạng thái</dt>
            <dd>{APPOINTMENT_STATUS_LABEL_VI[appt.status]}</dd>
            <dt className="text-muted">Thanh toán</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <AppointmentPaymentSummaryBadge
                summary={appt.paymentSummary}
                appointmentStatus={appt.status}
                showAmounts
              />
              {appt.paymentSummary?.invoiceId &&
                (canViewBillingRoute ? (
                  <Link
                    to={`/staff/billing/${appt.paymentSummary.invoiceId}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {appt.paymentSummary.invoiceCode ?? 'Xem hóa đơn'}
                  </Link>
                ) : appt.paymentSummary.invoiceCode ? (
                  <span className="font-mono text-xs text-muted">
                    {appt.paymentSummary.invoiceCode}
                  </span>
                ) : null)}
            </dd>
            <dt className="text-muted">Mức độ ưu tiên</dt>
            <dd>
              {appt.priorityColor ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${triageColorClasses(appt.priorityColor)}`}
                >
                  {PRIORITY_COLOR_LABEL_VI[appt.priorityColor]}
                </span>
              ) : (
                '—'
              )}
            </dd>
            <dt className="text-muted">Địa chỉ</dt>
            <dd>{appt.address ?? '—'}</dd>
          </dl>
        </section>

        <section className="rounded border border-border bg-surface p-4">
          <h2 className="mb-3 font-medium">Triệu chứng</h2>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {appt.commonSymptoms.length === 0 && (
              <span className="text-sm text-muted">Không có triệu chứng phổ biến được chọn.</span>
            )}
            {appt.commonSymptoms.map((s) => (
              <span key={s} className="rounded-full bg-surface-muted px-2 py-0.5 text-xs">
                {COMMON_SYMPTOM_LABEL_VI[s]}
              </span>
            ))}
          </div>
          <p className="text-sm">
            {}
            <span className="text-muted">Lý do khám / triệu chứng: </span>
            {stripAssistantTag(appt.otherSymptoms) ?? '—'}
          </p>
          {appt.photoUrls.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {appt.photoUrls.map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  <img
                    src={url}
                    alt="Ảnh triệu chứng"
                    className="h-20 w-full rounded object-cover"
                  />
                </a>
              ))}
            </div>
          )}
          {appt.videoUrls.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {appt.videoUrls.map((url) => (
                <video
                  key={url}
                  src={url}
                  controls
                  preload="metadata"
                  className="w-full rounded border border-border"
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded border border-border bg-surface p-4">
        <h2 className="mb-3 font-medium">Kết quả tiền sàng lọc AI</h2>
        {prescreeningQuery.isLoading ? (
          <SkeletonText lines={3} />
        ) : prescreeningNotFound ? (
          <div className="flex items-center justify-between">
            <p className="text-muted">Chưa có kết quả AI cho lịch hẹn này.</p>
            {!isFinished && (
            <button
              type="button"
              disabled={rerunMutation.isPending}
              onClick={() => rerunMutation.mutate()}
              className="rounded border border-border px-4 py-2 text-sm hover:bg-surface-muted disabled:opacity-50"
            >
              {rerunMutation.isPending ? 'Đang chạy…' : 'Chạy phân tích AI'}
            </button>
            )}
          </div>
        ) : prescreeningQuery.isError ? (
          <p className="text-destructive">Không thể tải kết quả AI.</p>
        ) : prescreeningQuery.data ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-sm text-muted">Nhóm bệnh nghi ngờ (AI)</p>
                {aiDiseasePredictions.length > 0 ? (
                  <ul className="space-y-1">
                    {aiDiseasePredictions.map((prediction) => (
                      <li key={prediction.disease} className="flex justify-between gap-3">
                        <span>{prediction.disease_name?.trim() || prediction.disease}</span>
                        <span className="font-medium text-primary">
                          {formatPredictionRate(
                            prediction.prevalence_rate ?? prediction.revalence_rate,
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    {suspectedDiseaseGroups.length > 0
                      ? suspectedDiseaseGroups.map((g) => g.diseaseName).join(', ')
                      : '—'}
                  </p>
                )}
              </div>
              <div>
                <p className="text-sm text-muted">Mức độ ưu tiên (AI)</p>
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${triageColorClasses(prescreeningQuery.data.aiPriorityColor)}`}
                >
                  {PRIORITY_COLOR_LABEL_VI[prescreeningQuery.data.aiPriorityColor]}
                </span>
              </div>
              <div>
                <p className="text-sm text-muted">Từ khóa triệu chứng</p>
                <p>{extractedSymptomKeywords.join(', ') || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-muted">Độ tin cậy phân loại / Tổng thể</p>
                <p>
                  {isKeywordFallback ? (
                    <span className="text-muted">Không áp dụng (đánh giá dự phòng theo từ khóa)</span>
                  ) : (
                    <>
                      {prescreeningQuery.data.nlpConfidence != null
                        ? `${Math.round(prescreeningQuery.data.nlpConfidence * 100)}%`
                        : '—'}{' '}
                      / {Math.round(prescreeningQuery.data.overallConfidence * 100)}%
                    </>
                  )}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-sm text-muted">Lý do phân loại AI</p>
                <p>{prescreeningQuery.data.rawAiResponse?.triage_result?.reasoning || '—'}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted" title={prescreeningQuery.data.modelVersion}>
                  Nguồn đánh giá:{' '}
                  {isKeywordFallback
                    ? 'Đánh giá dự phòng theo từ khóa (dịch vụ AI tạm gián đoạn)'
                    : 'Mô hình AI sàng lọc triệu chứng'}
                </p>
              </div>
            </div>
            {isFinished ? (
              <p className="text-xs text-muted">
                Lịch hẹn đã kết thúc - kết quả AI được giữ nguyên làm hồ sơ, không chạy lại.
              </p>
            ) : (
              <div>
                <button
                  type="button"
                  disabled={rerunMutation.isPending}
                  onClick={() => rerunMutation.mutate()}
                  className="rounded border border-border px-4 py-2 text-sm hover:bg-surface-muted disabled:opacity-50"
                >
                  {rerunMutation.isPending ? 'Đang chạy…' : 'Chạy lại phân tích AI'}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {canOverride && !isClosed && (
        <section className="rounded border border-border bg-surface p-4">
          <h2 className="mb-3 font-medium">Điều chỉnh mức độ ưu tiên / trạng thái</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="flex flex-wrap items-end gap-4"
          >
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">Mức độ ưu tiên</span>
              <select
                value={formPriority}
                onChange={(e) => setFormPriority(e.target.value as PriorityColor | '')}
                className="rounded border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="">— Chưa đặt —</option>
                {Object.values(PriorityColor).map((c) => (
                  <option key={c} value={c}>
                    {PRIORITY_COLOR_LABEL_VI[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">Trạng thái</span>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as AppointmentStatus)}
                className="rounded border border-border bg-surface px-3 py-2 text-sm"
              >
                {}
                {Object.values(AppointmentStatus)
                  .filter(
                    (s) => s !== AppointmentStatus.CANCELLED && s !== AppointmentStatus.NO_SHOW,
                  )
                  .map((s) => (
                    <option key={s} value={s}>
                      {APPOINTMENT_STATUS_LABEL_VI[s]}
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm">
              {}
              <span className="text-muted">Ghi chú nội bộ</span>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="rounded border border-border bg-surface px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {updateMutation.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
            {updateMutation.isSuccess && <span className="text-sm text-success">Đã lưu.</span>}
          </form>
        </section>
      )}

      <section className="rounded border border-border bg-surface p-4">
        <h2 className="mb-3 font-medium">Hóa đơn</h2>
        {!canViewInvoice && !canCreateInvoice ? (
          <p className="text-muted">Bạn không có quyền truy cập thông tin hóa đơn.</p>
        ) : invoiceQuery.isLoading ? (
          <SkeletonText lines={1} />
        ) : invoiceQuery.data ? (
          canViewBillingRoute ? (
            <Link
              to={`/staff/billing/${invoiceQuery.data.id}`}
              className="text-primary hover:underline"
            >
              Xem hóa đơn ({invoiceQuery.data.paid ? 'đã thanh toán' : 'chưa thanh toán'})
            </Link>
          ) : (
            <p className="text-sm text-foreground">
              Hóa đơn{' '}
              {invoiceQuery.data.invoiceCode ? (
                <span className="font-mono">{invoiceQuery.data.invoiceCode}</span>
              ) : null}{' '}
              ({invoiceQuery.data.paid ? 'đã thanh toán' : 'chưa thanh toán'})
            </p>
          )
        ) : isClosed ? (
          <p className="text-muted">Lịch hẹn đã hủy hoặc khách không đến - không tạo hóa đơn.</p>
        ) : canCreateInvoice ? (
          <button
            type="button"
            disabled={generateInvoiceMutation.isPending}
            onClick={() => generateInvoiceMutation.mutate()}
            className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {generateInvoiceMutation.isPending ? 'Đang tạo…' : 'Tạo hóa đơn'}
          </button>
        ) : (
          <p className="text-muted">Chưa có hóa đơn cho lịch hẹn này.</p>
        )}
      </section>
    </div>
  );
}

const KEYWORD_TRIAGE_MODEL_VERSION = 'keyword-rules-v1';

/** Lịch đặt qua trợ lý trước 20/11/2026 có tiền tố kỹ thuật "[Trợ lý AI]" trong lý do khám. */
function stripAssistantTag(text: string | null | undefined): string | null {
  const cleaned = text?.replace(/^\s*\[Trợ lý AI\]\s*/u, '').trim();
  return cleaned ? cleaned : null;
}

function formatPredictionRate(rate: number | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return '—';
  const percentage = rate <= 1 ? rate * 100 : rate;
  return `${Math.round(percentage * 10) / 10}%`;
}

function EndAppointmentDialog({
  mode,
  reason,
  onReasonChange,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  mode: 'cancel' | 'no-show';
  reason: string;
  onReasonChange: (value: string) => void;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const isCancel = mode === 'cancel';
  const reasonTooShort = isCancel && reason.trim().length < 3;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold">
          {isCancel ? 'Hủy lịch hẹn' : 'Đánh dấu khách không đến'}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {isCancel
            ? 'Lý do hủy được lưu lại kèm người thực hiện và thời điểm.'
            : 'Chỉ dùng khi khách chưa được tiếp nhận. Khách đã check-in rồi bỏ về thì hủy lượt chờ ở màn hình hàng chờ.'}
        </p>

        <label className="mt-4 flex flex-col gap-1 text-sm">
          <span className="text-muted">{isCancel ? 'Lý do hủy *' : 'Ghi chú (tùy chọn)'}</span>
          <textarea
            autoFocus
            rows={3}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder={
              isCancel ? 'Ví dụ: khách báo bận, xin dời sang tuần sau' : 'Khách không đến'
            }
            className="rounded border border-border bg-surface px-3 py-2 text-sm"
          />
          {isCancel && reason.length > 0 && reasonTooShort && (
            <span className="text-xs text-destructive">
              Vui lòng nhập lý do hủy tối thiểu 3 ký tự.
            </span>
          )}
        </label>

        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-border px-4 py-2 text-sm hover:bg-surface-muted"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={pending || reasonTooShort}
            onClick={onConfirm}
            className="rounded bg-destructive px-4 py-2 text-sm font-medium text-white hover:bg-destructive/90 disabled:opacity-50"
          >
            {pending ? 'Đang xử lý…' : 'Xác nhận'}
          </button>
        </div>
      </div>
    </div>
  );
}
