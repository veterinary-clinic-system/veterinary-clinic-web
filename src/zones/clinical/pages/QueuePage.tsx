import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { vi } from 'date-fns/locale';
import { branchesApi } from '@/api/branches.api';
import { queueApi } from '@/api/queue.api';
import {
  Badge,
  Button,
  DatePicker,
  Icon,
  PageHeader,
  Select,
  StatTile,
  Table,
  TriageBadge,
  usePagination,
  useToast,
} from '@/components/basic';
import type { Column } from '@/components/basic';
import { useAuth } from '@/context/AuthContext';
import {
  Permission,
  QueueEntry,
  QueueSource,
  QueueStatus,
  QUEUE_SOURCE_LABEL_VI,
  QUEUE_STATUS_LABEL_VI,
} from '@/types/models';
import { getErrorMessage } from '@/utils/errors';
import { formatTime, maskDeletedPhone, todayLocalIso } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { displayPetName } from '@/utils/pet-name';
import { AssignDoctorModal } from '../queue/AssignDoctorModal';
import { CancelQueueEntryDialog } from '../queue/CancelQueueEntryDialog';
import { CheckInModal } from '../queue/CheckInModal';
import { WalkInModal } from '../queue/WalkInModal';

const today = () => todayLocalIso();

const PAGE_SIZE = 20;

export function QueuePage() {
  const { user, permissions } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();

  const canManageQueue = hasPermission(user?.role, permissions, Permission.QUEUE_MANAGE);
  const canReceiveAtDesk =
    canManageQueue && hasPermission(user?.role, permissions, Permission.APPOINTMENT_CREATE);
  const canOpenExam = hasPermission(user?.role, permissions, Permission.MEDICAL_RECORD_CREATE);

  const [branchId, setBranchId] = useState('');
  const [date, setDate] = useState(today());
  const [showFinished, setShowFinished] = useState(false);

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<QueueEntry | null>(null);
  const [cancelTarget, setCancelTarget] = useState<QueueEntry | null>(null);

  const branchesQuery = useQuery({ queryKey: ['branches'], queryFn: () => branchesApi.list() });

  useEffect(() => {
    if (!branchId && branchesQuery.data?.length) {
      setBranchId(branchesQuery.data[0].id);
    }
  }, [branchId, branchesQuery.data]);

  const queueParams = {
    branchId: branchId || undefined,
    date,
    status: showFinished ? Object.values(QueueStatus) : undefined,
  };

  const queueQuery = useQuery({
    queryKey: ['queue', queueParams],
    queryFn: () => queueApi.list(queueParams),
    enabled: Boolean(branchId),
    
    refetchInterval: 30_000,
  });

  function invalidateQueue() {
    void queryClient.invalidateQueries({ queryKey: ['queue'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
  }

  const updateMutation = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: QueueStatus; reason?: string }) =>
      queueApi.update(id, { status, reason }),
    onSuccess: (entry) => {
      toast.show(`Số ${entry.ticketNumber}: ${QUEUE_STATUS_LABEL_VI[entry.status]}.`, 'success');
      invalidateQueue();
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  const columns: Column<QueueEntry>[] = [
    {
      key: 'ticketNumber',
      header: 'STT',
      align: 'center',
      className: 'whitespace-nowrap',
      render: (row) => <span className="text-lg font-bold tabular-nums text-primary">{row.ticketNumber}</span>,
    },
    {
      key: 'pet',
      header: 'Thú cưng / Chủ nuôi',
      render: (row) => {
        const petTitle = row.pet ? displayPetName(row.pet.name) : '—';
        const ownerLine = `${row.pet?.owner?.fullName ?? '—'} · ${maskDeletedPhone(row.pet?.owner?.phone)}`;
        return (
          <div className="flex max-w-[205px] flex-col">
            <Link
              to={`/staff/patients/${row.petId}`}
              title={petTitle}
              className="truncate font-medium text-primary hover:underline"
            >
              {petTitle}
            </Link>
            <span title={ownerLine} className="truncate text-xs text-muted">
              {row.pet?.owner?.fullName ?? '—'} ·{' '}
              <span className="tabular-nums">{maskDeletedPhone(row.pet?.owner?.phone)}</span>
            </span>
          </div>
        );
      },
    },
    {
      key: 'source',
      header: 'Nguồn',
      className: 'whitespace-nowrap',
      render: (row) => (
        <Badge variant={row.source === QueueSource.WALK_IN ? 'warning' : 'default'}>
          {QUEUE_SOURCE_LABEL_VI[row.source]}
        </Badge>
      ),
    },
    {
      key: 'service',
      header: 'Dịch vụ / Bác sĩ',
      render: (row) => {
        const serviceName = row.service?.item?.itemName ?? '—';
        const doctorName = row.doctor?.fullName;
        return (
          <div className="max-w-[195px]">
            <span title={serviceName} className="block truncate font-medium text-foreground">
              {serviceName}
            </span>
            <span title={doctorName ?? undefined} className="block truncate text-xs text-muted">
              {doctorName ?? 'Chưa gán bác sĩ'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'checkedInAt',
      header: 'Đã chờ',
      className: 'whitespace-nowrap',
      render: (row) =>
        isFinished(row.status) ? (
          <span className="tabular-nums text-muted">{formatTime(row.checkedInAt)}</span>
        ) : (
          <span className="tabular-nums text-muted">
            {formatDistanceToNowStrict(new Date(row.checkedInAt), { locale: vi })}
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      className: 'whitespace-nowrap',
      render: (row) => (
        <span className="flex flex-col items-start gap-1">
          <Badge variant={statusVariant(row.status)}>{QUEUE_STATUS_LABEL_VI[row.status]}</Badge>
          {row.priorityColor && <TriageBadge color={row.priorityColor} />}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      className: 'text-right',
      render: (row) => (
        <div className="flex max-w-[240px] flex-wrap items-center justify-end gap-1 ml-auto">
          {!isFinished(row.status) && canReceiveAtDesk && (
            <Button size="sm" variant="secondary" className="whitespace-nowrap px-2 py-1" onClick={() => setAssignTarget(row)}>
              {row.doctorId ? 'Đổi bác sĩ' : 'Gán bác sĩ'}
            </Button>
          )}
          {row.status === QueueStatus.ASSIGNED && canManageQueue && (
            <Button
              size="sm"
              className="whitespace-nowrap px-2 py-1"
              onClick={() => updateMutation.mutate({ id: row.id, status: QueueStatus.IN_ROOM })}
            >
              Gọi vào khám
            </Button>
          )}
          {row.status === QueueStatus.IN_ROOM && (
            <>
              {row.appointmentId && canOpenExam && (
                <Link
                  to={`/staff/appointments/${row.appointmentId}/exam`}
                  className="inline-flex min-h-9 items-center rounded-lg border border-border px-2 py-1 text-sm font-semibold hover:bg-surface-muted whitespace-nowrap"
                >
                  Phiếu khám
                </Link>
              )}
              {canManageQueue && (
                <Button
                  size="sm"
                  className="whitespace-nowrap px-2 py-1"
                  onClick={() => updateMutation.mutate({ id: row.id, status: QueueStatus.DONE })}
                >
                  Khám xong
                </Button>
              )}
            </>
          )}
          {!isFinished(row.status) && canReceiveAtDesk && (
            <Button size="sm" variant="ghost" className="whitespace-nowrap px-2 py-1" onClick={() => setCancelTarget(row)}>
              Hủy lượt
            </Button>
          )}
        </div>
      ),
    },
  ];

  const entries = queueQuery.data ?? [];
  
  const waiting = entries.filter(
    (e) => e.status === QueueStatus.WAITING || e.status === QueueStatus.ASSIGNED,
  ).length;
  const inRoom = entries.filter((e) => e.status === QueueStatus.IN_ROOM).length;

  const { page, setPage, pageItems } = usePagination(entries, PAGE_SIZE, [
    branchId,
    date,
    showFinished,
  ]);

  return (
    <div className="flex flex-col gap-stack">
      <PageHeader
        title="Hàng chờ"
        description="Danh sách tiếp nhận trong ngày, tự làm mới mỗi 30 giây."
        actions={
          canReceiveAtDesk ? (
            <>
              <Button variant="secondary" onClick={() => setCheckInOpen(true)} disabled={!branchId}>
                <Icon name="check" className="h-4 w-4" />
                Tiếp nhận (Check-in)
              </Button>
              <Button onClick={() => setWalkInOpen(true)} disabled={!branchId}>
                <Icon name="plus" className="h-4 w-4" />
                Tiếp nhận vãng lai
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-end gap-4 rounded border border-border bg-surface p-4">
        <Select
          label="Chi nhánh"
          value={branchId}
          onChange={setBranchId}
          options={(branchesQuery.data ?? []).map((b) => ({ value: b.id, label: b.branchName }))}
          placeholder="— Chọn chi nhánh —"
        />
        <DatePicker
          label="Ngày"
          value={date}
          required
          onChange={(next) => {
            if (next) setDate(next);
          }}
          className="w-44"
        />
        <label className="flex h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showFinished}
            onChange={(e) => setShowFinished(e.target.checked)}
          />
          Hiện cả lượt đã kết thúc
        </label>
      </div>

      {}
      <div className="grid grid-cols-2 gap-4 sm:max-w-md">
        <StatTile
          label="Đang chờ"
          value={waiting}
          icon="queue"
          tone={waiting > 4 ? 'warning' : 'default'}
        />
        <StatTile label="Trong phòng khám" value={inRoom} icon="stethoscope" />
      </div>

      <Table
        columns={columns}
        data={pageItems}
        getRowId={(row) => row.id}
        loading={queueQuery.isLoading}
        error={queueQuery.isError}
        onRetry={() => void queueQuery.refetch()}
        emptyMessage={branchId ? 'Hàng chờ đang trống.' : 'Chọn một chi nhánh để xem hàng chờ.'}
        page={page}
        limit={PAGE_SIZE}
        total={entries.length}
        onPageChange={setPage}
      />

      <CheckInModal
        open={checkInOpen}
        branchId={branchId}
        date={date}
        onClose={() => setCheckInOpen(false)}
        onDone={invalidateQueue}
      />

      <WalkInModal
        open={walkInOpen}
        branchId={branchId}
        onClose={() => setWalkInOpen(false)}
        onDone={invalidateQueue}
      />

      <AssignDoctorModal
        entry={assignTarget}
        onClose={() => setAssignTarget(null)}
        onDone={invalidateQueue}
      />

      {}
      <CancelQueueEntryDialog
        entry={cancelTarget}
        loading={updateMutation.isPending}
        onClose={() => setCancelTarget(null)}
        onConfirm={(reason) => {
          if (!cancelTarget) return;
          updateMutation.mutate(
            { id: cancelTarget.id, status: QueueStatus.CANCELLED, reason },
            { onSuccess: () => setCancelTarget(null) },
          );
        }}
      />
    </div>
  );
}

function isFinished(status: QueueStatus): boolean {
  return status === QueueStatus.DONE || status === QueueStatus.CANCELLED;
}

function statusVariant(status: QueueStatus): 'default' | 'success' | 'warning' | 'destructive' {
  switch (status) {
    case QueueStatus.WAITING:
      return 'warning';
    case QueueStatus.ASSIGNED:
      return 'default';
    case QueueStatus.IN_ROOM:
      return 'default';
    case QueueStatus.DONE:
      return 'success';
    case QueueStatus.CANCELLED:
      return 'destructive';
  }
}
