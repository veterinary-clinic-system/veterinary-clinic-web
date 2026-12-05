import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appointmentsApi } from '@/api/appointments.api';
import { branchesApi } from '@/api/branches.api';
import { doctorsApi } from '@/api/doctors.api';
import { queueApi } from '@/api/queue.api';
import { AppointmentPaymentSummaryBadge } from '@/components/AppointmentPaymentSummaryBadge';
import {
  Badge,
  Button,
  DataColumn,
  DataTable,
  Icon,
  PageHeader,
  Select,
  TriageBadge,
  useToast,
} from '@/components/basic';
import { useAuth } from '@/context/AuthContext';
import { AppointmentStatus } from '@/types/enums';
import { Appointment } from '@/types/models';
import { APPOINTMENT_STATUS_TONE } from '@/utils/appointment-status';
import { getErrorMessage } from '@/utils/errors';
import {
  formatDate,
  formatTime,
  isDeletedPhone,
  maskDeletedPhone,
  todayLocalIso,
  toVnDateKey,
} from '@/utils/format';
import { APPOINTMENT_STATUS_LABEL_VI } from '@/utils/labels';
import { displayPetName } from '@/utils/pet-name';
import { CheckInDateMismatchDialog } from '../appointments/CheckInDateMismatchDialog';
import { MarkNoShowDialog } from '../appointments/MarkNoShowDialog';

const LIMIT = 20;

function canMarkNoShow(appointment: Appointment): boolean {
  return (
    appointment.status === AppointmentStatus.PENDING ||
    appointment.status === AppointmentStatus.CONFIRMED
  );
}

export function AppointmentsListPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [branchId, setBranchId] = useState(user?.branchId ?? '');
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState<AppointmentStatus | ''>('');
  const [page, setPage] = useState(1);
  const [noShowTarget, setNoShowTarget] = useState<Appointment | null>(null);
  const [checkInConfirmTarget, setCheckInConfirmTarget] = useState<Appointment | null>(null);
  const [checkInConfirmError, setCheckInConfirmError] = useState<string | null>(null);

  const branchesQuery = useQuery({ queryKey: ['branches'], queryFn: () => branchesApi.list() });
  const doctorsQuery = useQuery({
    queryKey: ['doctors-public', branchId],
    queryFn: () => doctorsApi.listPublic(branchId || undefined),
  });

  const listQuery = useQuery({
    queryKey: ['appointments-list', branchId, doctorId, status, page],
    queryFn: () =>
      appointmentsApi.list({
        page,
        limit: LIMIT,
        branchId: branchId || undefined,
        doctorId: doctorId || undefined,
        status: status || undefined,
      }),
    
    placeholderData: (prev) => prev,
  });

  const checkInMutation = useMutation({
    mutationFn: ({ appointmentId }: { appointmentId: string; fromDialog?: boolean }) =>
      queueApi.checkIn({ appointmentId }),
    onSuccess: (entry) => {
      setCheckInConfirmTarget(null);
      setCheckInConfirmError(null);
      toast.show(`Đã tiếp nhận — số thứ tự ${entry.ticketNumber}.`, 'success');
      void queryClient.invalidateQueries({ queryKey: ['appointments-list'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
    },
    onError: (error, variables) => {
      const message = getErrorMessage(error);
      if (variables.fromDialog) {
        setCheckInConfirmError(message);
        return;
      }
      toast.show(message, 'error');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (appointmentId: string) =>
      appointmentsApi.update(appointmentId, { status: AppointmentStatus.CONFIRMED }),
    onSuccess: () => {
      toast.show('Đã xác nhận lịch hẹn.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['appointments-list'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  function handleCheckIn(appointment: Appointment) {
    if (toVnDateKey(appointment.startAt) !== todayLocalIso()) {
      setCheckInConfirmError(null);
      setCheckInConfirmTarget(appointment);
      return;
    }
    checkInMutation.mutate({ appointmentId: appointment.id });
  }

  const columns: DataColumn<Appointment>[] = [
    {
      key: 'startAt',
      header: 'Thời gian',
      className: 'whitespace-nowrap',
      render: (appointment) => (
        <Link
          to={`/staff/appointments/${appointment.id}`}
          onClick={(event) => event.stopPropagation()}
          className="block tabular-nums hover:underline"
        >
          <span className="block font-medium text-foreground">{formatTime(appointment.startAt)}</span>
          <span className="block text-xs text-muted">{formatDate(appointment.startAt)}</span>
        </Link>
      ),
    },
    {
      key: 'pet',
      header: 'Thú cưng / Chủ nuôi',
      render: (appointment) => {
        const phone = appointment.pet?.owner?.phone;
        const petTitle = appointment.pet ? displayPetName(appointment.pet.name) : 'Chưa có hồ sơ';
        const breedName = appointment.pet?.breed?.breedName;
        return (
          <div className="max-w-[205px]">
            <span className="block truncate font-medium text-foreground" title={breedName ? `${petTitle} (${breedName})` : petTitle}>
              {petTitle}
              {breedName ? <span className="font-normal text-muted"> · {breedName}</span> : null}
            </span>
            {phone ? (
              isDeletedPhone(phone) ? (
                <span className="block truncate text-xs italic text-muted">{maskDeletedPhone(phone)}</span>
              ) : (
                <a
                  href={`tel:${phone.replace(/\s/g, '')}`}
                  onClick={(event) => event.stopPropagation()}
                  className="block truncate text-xs text-primary hover:underline tabular-nums"
                >
                  {phone}
                </a>
              )
            ) : (
              <span className="block text-xs text-muted">—</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'service',
      header: 'Dịch vụ / Bác sĩ',
      hideBelow: 'md',
      render: (appointment) => {
        const serviceName = appointment.service?.item.itemName ?? '—';
        const doctorName = appointment.doctor?.fullName;
        return (
          <div className="max-w-[215px]">
            <span className="block truncate font-medium text-foreground" title={serviceName}>
              {serviceName}
            </span>
            <span className="block truncate text-xs text-muted" title={doctorName ?? undefined}>
              {doctorName ?? 'Chưa gán bác sĩ'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'payment',
      header: 'Thanh toán',
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      render: (appointment) => (
        <AppointmentPaymentSummaryBadge
          summary={appointment.paymentSummary}
          appointmentStatus={appointment.status}
        />
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      className: 'whitespace-nowrap',
      render: (appointment) => (
        <span className="flex flex-col items-start gap-1">
          <Badge variant={APPOINTMENT_STATUS_TONE[appointment.status] ?? 'neutral'}>
            {APPOINTMENT_STATUS_LABEL_VI[appointment.status]}
          </Badge>
          {appointment.priorityColor && <TriageBadge color={appointment.priorityColor} />}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-stack">
      <PageHeader
        title="Lịch hẹn"
        description="Toàn bộ lịch hẹn của phòng khám, lọc theo chi nhánh, bác sĩ và trạng thái."
        actions={
          <Link to="/staff/calendar">
            <Button variant="secondary">
              <Icon name="calendar" className="h-4 w-4" />
              Xem dạng lịch
            </Button>
          </Link>
        }
      />

      <DataTable
        columns={columns}
        data={listQuery.data?.data ?? []}
        getRowId={(appointment) => appointment.id}
        loading={listQuery.isLoading}
        error={listQuery.isError}
        onRetry={() => void listQuery.refetch()}
        page={listQuery.data?.page}
        limit={listQuery.data?.limit}
        total={listQuery.data?.total}
        onPageChange={setPage}
        onRowClick={(appointment) => navigate(`/staff/appointments/${appointment.id}`)}
        emptyTitle="Không có lịch hẹn nào khớp bộ lọc"
        emptyDescription="Thử bỏ bớt điều kiện lọc, hoặc chuyển sang chế độ lịch để xem cả tuần."
        toolbar={
          <>
            <Select
              label="Chi nhánh"
              value={branchId}
              onChange={(value) => {
                setBranchId(value);
                setDoctorId('');
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả chi nhánh' },
                ...(branchesQuery.data ?? []).map((branch) => ({
                  value: branch.id,
                  label: branch.branchName,
                })),
              ]}
            />
            <Select
              label="Bác sĩ"
              value={doctorId}
              onChange={(value) => {
                setDoctorId(value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả bác sĩ' },
                ...(doctorsQuery.data ?? []).map((doctor) => ({
                  value: doctor.id,
                  label: doctor.fullName,
                })),
              ]}
            />
            <Select
              label="Trạng thái"
              value={status}
              onChange={(value) => {
                setStatus(value as AppointmentStatus | '');
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả trạng thái' },
                ...Object.values(AppointmentStatus).map((value) => ({
                  value,
                  label: APPOINTMENT_STATUS_LABEL_VI[value],
                })),
              ]}
            />
          </>
        }
        rowActions={(appointment) =>
          canMarkNoShow(appointment) ? (
            <div className="flex flex-wrap items-center justify-end gap-1">
              {appointment.status === AppointmentStatus.PENDING && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="whitespace-nowrap px-2 py-1"
                  loading={
                    confirmMutation.isPending && confirmMutation.variables === appointment.id
                  }
                  onClick={() => confirmMutation.mutate(appointment.id)}
                >
                  Xác nhận
                </Button>
              )}
              <Button
                size="sm"
                className="whitespace-nowrap px-2 py-1"
                loading={
                  checkInMutation.isPending &&
                  checkInMutation.variables?.appointmentId === appointment.id &&
                  !checkInMutation.variables?.fromDialog
                }
                onClick={() => handleCheckIn(appointment)}
              >
                Check-in
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="whitespace-nowrap px-2 py-1"
                onClick={() => setNoShowTarget(appointment)}
              >
                Không đến
              </Button>
            </div>
          ) : null
        }
      />

      <CheckInDateMismatchDialog
        appointment={checkInConfirmTarget}
        loading={
          checkInMutation.isPending &&
          checkInMutation.variables?.appointmentId === checkInConfirmTarget?.id
        }
        error={checkInConfirmError}
        onCancel={() => {
          if (checkInMutation.isPending) return;
          setCheckInConfirmTarget(null);
          setCheckInConfirmError(null);
        }}
        onConfirm={(appointment) => {
          setCheckInConfirmError(null);
          checkInMutation.mutate({ appointmentId: appointment.id, fromDialog: true });
        }}
      />

      <MarkNoShowDialog appointment={noShowTarget} onClose={() => setNoShowTarget(null)} />
    </div>
  );
}
