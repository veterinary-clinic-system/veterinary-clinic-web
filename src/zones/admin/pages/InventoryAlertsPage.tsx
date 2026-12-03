import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { branchesApi } from '@/api/branches.api';
import { inventoryApi } from '@/api/inventory.api';
import {
  Badge,
  Button,
  ClientPagedTable,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  useToast,
} from '@/components/basic';
import type { Column } from '@/components/basic';
import { useAuth } from '@/context/AuthContext';
import { InventoryTransactionType, Permission } from '@/types/enums';
import { InventoryAlertRow } from '@/types/models';
import { getErrorMessage } from '@/utils/errors';
import { formatDate } from '@/utils/format';
import {
  EXPIRING_SOON_DAYS,
  EXPIRY_BADGE_VARIANT,
  expiryLabel,
  expiryLevel,
} from '@/utils/inventory';
import { hasPermission } from '@/utils/permissions';

interface AlertGroup {
  key: string;
  title: string;
  hint: string;
  rows: InventoryAlertRow[];
  
  showBatch: boolean;
}

export function InventoryAlertsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user, permissions } = useAuth();
  const canExport = hasPermission(user?.role, permissions, Permission.INVENTORY_EXPORT);
  const [branchId, setBranchId] = useState('');
  const [disposeTarget, setDisposeTarget] = useState<InventoryAlertRow | null>(null);
  const [disposeQuantity, setDisposeQuantity] = useState('');
  const [disposeNote, setDisposeNote] = useState('');

  const branchesQuery = useQuery({ queryKey: ['branches'], queryFn: () => branchesApi.list() });

  useEffect(() => {
    if (!branchId && branchesQuery.data?.length) {
      setBranchId(branchesQuery.data[0].id);
    }
  }, [branchId, branchesQuery.data]);

  const alertsQuery = useQuery({
    queryKey: ['inventory-alerts', branchId],
    queryFn: () => inventoryApi.alerts(branchId || undefined),
    enabled: Boolean(branchId),
  });

  function openDisposeModal(row: InventoryAlertRow) {
    setDisposeTarget(row);
    setDisposeQuantity(String(row.quantity));
    setDisposeNote(
      row.batchNo
        ? `Xuất hủy lô ${row.batchNo} đã hết hạn`
        : 'Xuất hủy hàng đã hết hạn',
    );
  }

  function closeDisposeModal() {
    setDisposeTarget(null);
    setDisposeQuantity('');
    setDisposeNote('');
  }

  const parsedDisposeQty = Number(disposeQuantity);
  const validDisposeQty =
    disposeTarget !== null &&
    Number.isInteger(parsedDisposeQty) &&
    parsedDisposeQty >= 1 &&
    parsedDisposeQty <= disposeTarget.quantity;

  const disposeMutation = useMutation({
    mutationFn: () =>
      inventoryApi.issue({
        itemId: disposeTarget!.itemId,
        branchId: disposeTarget!.branchId,
        batchId: disposeTarget!.batchId,
        quantity: parsedDisposeQty,
        type: InventoryTransactionType.EXPIRED,
        note: disposeNote.trim(),
      }),
    onSuccess: () => {
      const target = disposeTarget;
      toast.show(
        target
          ? `Đã xuất hủy ${parsedDisposeQty} từ lô ${target.batchNo ?? 'hết hạn'} (${target.itemName}).`
          : 'Đã xuất hủy lô hàng hết hạn.',
        'success',
      );
      closeDisposeModal();
      void queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  function handleDisposeSubmit(event: FormEvent) {
    event.preventDefault();
    if (!disposeTarget || !validDisposeQty || !disposeNote.trim()) return;
    disposeMutation.mutate();
  }

  const alerts = alertsQuery.data;

  const groups: AlertGroup[] = [
    {
      key: 'outOfStock',
      title: 'Hết hàng',
      hint: 'Tồn bằng 0 — không bán và không cấp phát được.',
      rows: alerts?.outOfStock ?? [],
      showBatch: false,
    },
    {
      key: 'expired',
      title: 'Đã hết hạn',
      hint: 'Còn nằm trong kho nhưng không được bán. Cần lập phiếu xuất hủy.',
      rows: alerts?.expired ?? [],
      showBatch: true,
    },
    {
      key: 'lowStock',
      title: 'Sắp hết hàng',
      hint: 'Tồn đã chạm ngưỡng tối thiểu của mặt hàng.',
      rows: alerts?.lowStock ?? [],
      showBatch: false,
    },
    {
      key: 'expiringSoon',
      title: 'Sắp hết hạn',
      hint: `Còn hạn nhưng dưới ${EXPIRING_SOON_DAYS} ngày.`,
      rows: alerts?.expiringSoon ?? [],
      showBatch: true,
    },
  ];

  function columnsFor(group: AlertGroup): Column<InventoryAlertRow>[] {
    const base: Column<InventoryAlertRow>[] = [
      {
        key: 'itemCode',
        header: 'Mã hàng',
        render: (row) => <span className="font-mono text-xs text-muted">{row.itemCode}</span>,
      },
      {
        key: 'itemName',
        header: 'Mặt hàng',
        render: (row) => (
          <button
            type="button"
            onClick={() => navigate(`/staff/inventory?item=${row.itemId}&branch=${row.branchId}`)}
            className="font-medium text-primary hover:underline"
          >
            {row.itemName}
          </button>
        ),
      },
      { key: 'quantity', header: 'Số lượng', render: (row) => row.quantity },
    ];

    if (!group.showBatch) {
      base.push({
        key: 'minimumStock',
        header: 'Ngưỡng tối thiểu',
        render: (row) => (row.minimumStock > 0 ? row.minimumStock : '—'),
      });
      return base;
    }

    base.push(
      {
        key: 'batchNo',
        header: 'Lô',
        render: (row) => <span className="font-mono">{row.batchNo ?? '—'}</span>,
      },
      {
        key: 'expiryDate',
        header: 'Hạn dùng',
        render: (row) => (
          <div className="flex items-center gap-2">
            <span>{row.expiryDate ? formatDate(row.expiryDate) : '—'}</span>
            <Badge variant={EXPIRY_BADGE_VARIANT[expiryLevel(row.expiryDate)]}>
              {expiryLabel(row.expiryDate)}
            </Badge>
          </div>
        ),
      },
    );

    if (group.key === 'expired' && canExport) {
      base.push({
        key: 'actions',
        header: '',
        align: 'right',
        className: 'whitespace-nowrap text-right',
        render: (row) =>
          row.batchId && row.quantity > 0 ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => openDisposeModal(row)}
            >
              Xuất hủy lô
            </Button>
          ) : null,
      });
    }

    return base;
  }

  const totalAlerts = groups.reduce((sum, group) => sum + group.rows.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Cảnh báo tồn kho</h1>
        <Button variant="secondary" onClick={() => navigate('/staff/inventory')}>
          Về trang tồn kho
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded border border-border bg-surface p-4">
        <Select
          label="Chi nhánh"
          value={branchId}
          onChange={setBranchId}
          options={(branchesQuery.data ?? []).map((b) => ({ value: b.id, label: b.branchName }))}
        />
        {alertsQuery.isLoading ? (
          <Skeleton className="h-4 w-96 max-w-full" />
        ) : (
          <p className="text-sm text-muted">
            {alertsQuery.isError
              ? 'Chưa đếm được cảnh báo — lời gọi tới máy chủ đã hỏng.'
              : `${totalAlerts} cảnh báo. Hệ thống cũng tự quét mỗi sáng và đẩy thông báo cho người phụ trách kho.`}
          </p>
        )}
      </div>

      {}
      {alertsQuery.isError ? (
        <ErrorState
          title="Không tải được cảnh báo tồn kho"
          description="Máy chủ không trả lời. Chưa thể kết luận kho có cảnh báo nào hay không."
          onRetry={() => void alertsQuery.refetch()}
        />
      ) : (
        groups.map((group) => (
          <section key={group.key} className="flex flex-col gap-2">
            <div className="flex items-baseline gap-3">
              <h2 className="text-lg font-medium">{group.title}</h2>
              <Badge variant={group.rows.length > 0 ? 'warning' : 'outline'}>
                {group.rows.length}
              </Badge>
            </div>
            <p className="text-sm text-muted">{group.hint}</p>
            {}
            <ClientPagedTable
              columns={columnsFor(group)}
              data={group.rows}
              getRowId={(row) => `${group.key}:${row.batchId ?? row.inventoryItemId}`}
              loading={alertsQuery.isLoading}
              emptyMessage="Không có cảnh báo nào ở nhóm này."
              resetKeys={[branchId]}
            />
          </section>
        ))
      )}

      <Modal
        open={disposeTarget !== null}
        onClose={closeDisposeModal}
        title={disposeTarget ? `Xuất hủy lô hết hạn — ${disposeTarget.itemName}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={closeDisposeModal}>
              Hủy
            </Button>
            <Button
              type="submit"
              form="dispose-expired-batch-form"
              variant="destructive"
              loading={disposeMutation.isPending}
              disabled={!validDisposeQty || !disposeNote.trim()}
            >
              Xác nhận xuất hủy
            </Button>
          </>
        }
      >
        {disposeTarget && (
          <form
            id="dispose-expired-batch-form"
            onSubmit={handleDisposeSubmit}
            className="flex flex-col gap-4"
          >
            <div className="rounded-lg border border-border bg-surface-muted p-3 text-sm">
              <p className="font-medium text-foreground">
                {disposeTarget.itemName}{' '}
                <span className="font-mono text-xs text-muted">({disposeTarget.itemCode})</span>
              </p>
              <p className="mt-1 text-muted">
                Lô <span className="font-mono text-foreground">{disposeTarget.batchNo ?? '—'}</span>
                {disposeTarget.expiryDate ? ` · HSD ${formatDate(disposeTarget.expiryDate)}` : ''}
                {' · '}Tồn lô hiện tại:{' '}
                <strong className="tabular-nums text-foreground">{disposeTarget.quantity}</strong>
              </p>
            </div>

            <Input
              label="Số lượng xuất hủy"
              type="number"
              required
              min={1}
              max={disposeTarget.quantity}
              step={1}
              value={disposeQuantity}
              onChange={(event) => setDisposeQuantity(event.target.value)}
              hint={`Nhập từ 1 đến ${disposeTarget.quantity}. Mặc định xuất hủy toàn bộ lô hết hạn.`}
              error={
                disposeQuantity !== '' && !validDisposeQty
                  ? `Số lượng phải là số nguyên từ 1 đến ${disposeTarget.quantity}.`
                  : undefined
              }
            />

            <Input
              label="Lý do / ghi chú"
              required
              value={disposeNote}
              onChange={(event) => setDisposeNote(event.target.value)}
              placeholder="Ví dụ: Xuất hủy lô thuốc hết hạn theo biên bản kiểm kho"
            />
          </form>
        )}
      </Modal>
    </div>
  );
}
