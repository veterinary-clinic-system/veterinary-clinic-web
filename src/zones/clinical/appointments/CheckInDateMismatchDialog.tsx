import { Alert, Badge, ConfirmDialog, Icon, TriageBadge } from '@/components/basic';
import { Appointment } from '@/types/models';
import {
  diffVnDays,
  formatDate,
  formatTime,
  formatWeekday,
  isDeletedPhone,
  maskDeletedPhone,
} from '@/utils/format';
import { displayPetName } from '@/utils/pet-name';

export interface CheckInDateMismatchDialogProps {
  appointment: Appointment | null;
  today?: Date;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (appointment: Appointment) => void;
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function CheckInDateMismatchDialog({
  appointment,
  today,
  loading = false,
  error = null,
  onCancel,
  onConfirm,
}: CheckInDateMismatchDialogProps) {
  if (!appointment) {
    return null;
  }

  const referenceToday = today ?? new Date();
  const apptDate = formatDate(appointment.startAt);
  const apptTime = formatTime(appointment.startAt);
  const apptWeekday = capitalizeFirst(formatWeekday(appointment.startAt));
  const todayDate = formatDate(referenceToday);
  const todayWeekday = capitalizeFirst(formatWeekday(referenceToday));
  const dayDiff = diffVnDays(referenceToday, appointment.startAt);

  const deltaLabel =
    dayDiff > 0
      ? `Đến sớm ${dayDiff} ngày`
      : dayDiff < 0
        ? `Quá hẹn ${Math.abs(dayDiff)} ngày`
        : 'Khác ngày hẹn';

  const description =
    dayDiff > 0
      ? `Lịch hẹn này được đặt sau hôm nay ${dayDiff} ngày. Vui lòng đối chiếu lại với chủ nuôi trước khi tiếp nhận sớm.`
      : dayDiff < 0
        ? `Lịch hẹn này đã qua ${Math.abs(dayDiff)} ngày so với ngày đặt ban đầu. Xác nhận nếu phòng khám vẫn tiếp nhận ca này hôm nay.`
        : `Lịch hẹn này vào ngày ${apptDate}, khác hôm nay (${todayDate}). Vui lòng xác nhận trước khi tiếp nhận.`;

  const petTitle = appointment.pet ? displayPetName(appointment.pet.name) : 'Chưa có hồ sơ';
  const breedName = appointment.pet?.breed?.breedName;
  const ownerName = appointment.pet?.owner?.fullName;
  const ownerPhone = appointment.pet?.owner?.phone;
  const deletedPhone = isDeletedPhone(ownerPhone);
  const phoneLabel = ownerPhone ? maskDeletedPhone(ownerPhone) : null;
  const serviceName = appointment.service?.item.itemName ?? 'Chưa rõ dịch vụ';
  const doctorName = appointment.doctor?.fullName ?? 'Chưa gán bác sĩ';

  return (
    <ConfirmDialog
      open
      tone="warning"
      eyebrow="Lễ tân · Tiếp nhận lệch ngày"
      icon="calendar"
      title="Check-in lịch hẹn khác ngày?"
      badge={
        <Badge variant="warning" className="text-[0.875rem]">
          <Icon name="clock" className="!h-3.5 !w-3.5" />
          {deltaLabel}
        </Badge>
      }
      description={description}
      cancelLabel="Giữ nguyên lịch"
      confirmLabel="Vẫn check-in hôm nay"
      confirmIcon="check"
      loading={loading}
      onCancel={onCancel}
      onConfirm={() => onConfirm(appointment)}
      className="max-w-[34rem]"
    >
      <div className="flex flex-col gap-3.5">
        <div
          aria-label="So sánh ngày hẹn và ngày tiếp nhận"
          className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr]"
        >
          <div className="rounded-lg border border-warning/30 bg-warning-soft/80 px-3.5 py-3">
            <span className="flex items-center gap-1.5 text-[0.875rem] font-medium text-warning">
              <Icon name="calendar" className="!h-4 !w-4" />
              Ngày hẹn đã đặt
            </span>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">{apptDate}</p>
            <p className="text-[0.875rem] text-muted tabular-nums">
              {apptTime} · {apptWeekday}
            </p>
          </div>

          <div className="flex justify-center" aria-hidden="true">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-muted text-primary">
              <Icon name="arrow-right" className="!h-4 !w-4 rotate-90 sm:rotate-0" />
            </span>
          </div>

          <div className="rounded-lg border border-primary/25 bg-primary-soft px-3.5 py-3">
            <span className="flex items-center gap-1.5 text-[0.875rem] font-medium text-primary">
              <Icon name="clipboard-check" className="!h-4 !w-4" />
              Hàng chờ tiếp nhận
            </span>
            <p className="mt-1 text-lg font-bold tabular-nums text-primary">{todayDate}</p>
            <p className="text-[0.875rem] text-[#2d5550]">Hôm nay · {todayWeekday}</p>
          </div>
        </div>

        <div className="vetcare-dialog-slip rounded-lg px-3.5 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#d4eddd] text-[#173e35]"
              >
                <Icon name="paw" className="!h-4 !w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">
                  {petTitle}
                  {breedName && <span className="font-normal text-muted"> · {breedName}</span>}
                </p>
                {(ownerName || phoneLabel) && (
                  <p className="truncate text-[0.875rem] text-muted">
                    {ownerName}
                    {ownerName && phoneLabel ? ' · ' : ''}
                    {phoneLabel && (
                      <span className={deletedPhone ? 'italic' : 'tabular-nums'}>{phoneLabel}</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {appointment.priorityColor && <TriageBadge color={appointment.priorityColor} />}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#dbe8df] pt-2.5 text-[0.875rem] text-muted">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Icon name="stethoscope" className="!h-4 !w-4 shrink-0 text-primary" />
              <span className="truncate font-medium text-foreground">{serviceName}</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Icon name="user" className="!h-4 !w-4 shrink-0 text-primary" />
              <span className="truncate">{doctorName}</span>
            </span>
          </div>
        </div>

        <p className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted/70 px-3 py-2.5 text-[0.875rem] leading-snug text-muted">
          <Icon name="info" className="mt-0.5 !h-4 !w-4 shrink-0 text-primary" />
          <span>
            Thú cưng sẽ được cấp số thứ tự vào hàng chờ hôm nay (
            <strong className="font-semibold tabular-nums text-foreground">{todayDate}</strong>) và
            lịch hẹn chuyển sang trạng thái{' '}
            <strong className="font-semibold text-foreground">Đã check-in</strong>.
          </span>
        </p>

        {error && (
          <Alert tone="danger" title="Không thể check-in">
            {error}
          </Alert>
        )}
      </div>
    </ConfirmDialog>
  );
}
