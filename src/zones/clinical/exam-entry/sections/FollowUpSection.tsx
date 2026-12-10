import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { appointmentsApi } from '@/api/appointments.api';
import { branchesApi } from '@/api/branches.api';
import { catalogApi } from '@/api/catalog.api';
import { doctorsApi } from '@/api/doctors.api';
import { Button, DatePicker, Select } from '@/components/basic';
import { SlotStatus } from '@/types/enums';
import { addVnDays, formatTime, todayLocalIso } from '@/utils/format';
import { slotFitsService } from '@/zones/public/booking/slot-fit';
import { extractApiMessage } from '../api-utils';
import { Section } from '../Section';

/**
 * Đặt lịch tái khám: chọn NGÀY rồi chọn GIỜ trong các khung còn trống của bác sĩ.
 *
 * Trước đây là ô nhập ngày-giờ tự do, nên giờ lẻ (vd. 16:11) không khớp lưới khung 30 phút
 * của backend và bị từ chối, còn giao diện chỉ báo chung chung "Đặt lịch tái khám thất bại".
 */
export function FollowUpSection({
  appointmentId,
  appt,
}: {
  appointmentId: string;
  appt: { doctorId: string; branchId: string; serviceId: string };
}) {
  const [branchId, setBranchId] = useState(appt.branchId);
  const [doctorId, setDoctorId] = useState(appt.doctorId);
  const [serviceId, setServiceId] = useState(appt.serviceId);
  const [date, setDate] = useState<string | null>(null);
  const [startAt, setStartAt] = useState('');

  const branchesQuery = useQuery({ queryKey: ['branches'], queryFn: () => branchesApi.list() });
  const doctorsQuery = useQuery({
    queryKey: ['doctors-public', branchId],
    queryFn: () => doctorsApi.listPublic(branchId),
  });
  const servicesQuery = useQuery({
    queryKey: ['services', 'for-followup'],
    queryFn: () => catalogApi.services({ limit: 100 }),
  });
  const dayQuery = useQuery({
    queryKey: ['followup-day', branchId, doctorId, date],
    queryFn: () => appointmentsApi.staffDayCalendar(branchId, doctorId, date!),
    enabled: !!branchId && !!doctorId && !!date,
  });

  const service = servicesQuery.data?.data.find((s) => s.id === serviceId);
  const duration = service?.durationMinutes ?? 30;

  // Chỉ những khung còn trống, chưa qua và đủ thời lượng dịch vụ liên tục.
  const freeSlots = useMemo(() => {
    const day = dayQuery.data;
    if (!day || !day.isBranchOpen) return [];
    return day.slots.filter(
      (slot) => slot.status === SlotStatus.FREE && slotFitsService(day.slots, slot, duration),
    );
  }, [dayQuery.data, duration]);

  const followUpMutation = useMutation({
    mutationFn: () =>
      appointmentsApi.scheduleFollowUp(appointmentId, {
        doctorId,
        branchId,
        serviceId,
        startAt,
      }),
  });

  const resetTime = () => {
    setStartAt('');
    followUpMutation.reset();
  };

  const slotHint = !date
    ? 'Chọn ngày trước để xem giờ còn trống.'
    : dayQuery.isLoading
      ? 'Đang tải khung giờ...'
      : dayQuery.isError
        ? 'Không tải được lịch của bác sĩ.'
        : dayQuery.data && !dayQuery.data.isBranchOpen
          ? 'Chi nhánh đóng cửa ngày này.'
          : freeSlots.length === 0
            ? `Không còn khung giờ trống đủ ${duration} phút trong ngày này.`
            : undefined;

  return (
    <Section title="Đặt lịch tái khám">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (startAt) followUpMutation.mutate();
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <Select
          label="Chi nhánh"
          value={branchId}
          onChange={(value) => {
            setBranchId(value);
            setDoctorId('');
            resetTime();
          }}
          options={(branchesQuery.data ?? []).map((b) => ({ value: b.id, label: b.branchName }))}
          error={branchesQuery.isError ? 'Không tải được danh sách chi nhánh.' : undefined}
        />
        <Select
          label="Bác sĩ"
          value={doctorId}
          onChange={(value) => {
            setDoctorId(value);
            resetTime();
          }}
          placeholder="Chọn bác sĩ"
          options={(doctorsQuery.data ?? []).map((d) => ({ value: d.id, label: d.fullName }))}
          error={doctorsQuery.isError ? 'Không tải được danh sách bác sĩ.' : undefined}
        />
        <Select
          label="Dịch vụ"
          value={serviceId}
          onChange={(value) => {
            setServiceId(value);
            resetTime();
          }}
          options={(servicesQuery.data?.data ?? []).map((s) => ({
            value: s.id,
            label: `${s.item.itemName} (${s.durationMinutes} phút)`,
          }))}
          error={servicesQuery.isError ? 'Không tải được danh mục dịch vụ.' : undefined}
        />
        <DatePicker
          label="Ngày tái khám"
          value={date}
          min={todayLocalIso()}
          max={addVnDays(todayLocalIso(), 180)}
          onChange={(value) => {
            setDate(value);
            resetTime();
          }}
        />
        <Select
          label="Giờ khám"
          value={startAt}
          onChange={(value) => {
            setStartAt(value);
            followUpMutation.reset();
          }}
          placeholder={freeSlots.length > 0 ? 'Chọn giờ' : '—'}
          disabled={freeSlots.length === 0}
          aria-describedby={slotHint ? 'followup-slot-hint' : undefined}
          options={freeSlots.map((slot) => ({
            value: slot.startAt,
            label: `${formatTime(slot.startAt)}`,
          }))}
        />
        <Button
          type="submit"
          loading={followUpMutation.isPending}
          disabled={!startAt || !doctorId || !serviceId}
        >
          Đặt lịch tái khám
        </Button>
      </form>
      {/* Gợi ý đặt dưới cả hàng thay vì trong ô "Giờ khám": nếu nằm trong ô, ô đó cao hơn các ô
          khác và bị lệch lên khi căn đáy (items-end). */}
      {slotHint && (
        <p id="followup-slot-hint" className="mt-2 text-sm text-muted">
          {slotHint}
        </p>
      )}
      {followUpMutation.isSuccess && followUpMutation.data && (
        <p className="mt-2 text-sm text-success">
          Đã đặt lịch tái khám —{' '}
          <Link to={`/staff/appointments/${followUpMutation.data.id}`} className="underline">
            xem lịch hẹn mới
          </Link>
        </p>
      )}
      {followUpMutation.isError && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          Đặt lịch tái khám thất bại:{' '}
          {extractApiMessage(followUpMutation.error) ?? 'vui lòng thử lại.'}
        </p>
      )}
    </Section>
  );
}
