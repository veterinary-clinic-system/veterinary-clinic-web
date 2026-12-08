import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { branchesApi } from '@/api/branches.api';
import { StockTakeListParams, stockTakesApi } from '@/api/inventory.api';
import {
  Badge,
  Button,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Skeleton,
  SkeletonText,
  Table,
  Textarea,
  useToast,
} from '@/components/basic';
import type { BadgeVariant, Column, SortOrder } from '@/components/basic';
import { QueryErrorState } from '@/components/QueryErrorState';
import {
  STOCK_TAKE_STATUS_LABEL_VI,
  StockTake,
  StockTakeItem,
  StockTakeStatus,
} from '@/types/models';
import { getErrorMessage } from '@/utils/errors';
import { formatDate, formatDateTime } from '@/utils/format';
import { normalizeCountInput, parseCountValue } from '@/utils/stock-take';

const LIMIT = 20;

function statusVariant(status: StockTakeStatus): BadgeVariant {
  switch (status) {
    case StockTakeStatus.DRAFT:
      return 'warning';
    case StockTakeStatus.CONFIRMED:
      return 'success';
    case StockTakeStatus.CANCELLED:
      return 'destructive';
  }
}

export function StockTakePage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [branchId, setBranchId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | StockTakeStatus>('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('DESC');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [confirmNote, setConfirmNote] = useState('');
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  const branchesQuery = useQuery({ queryKey: ['branches'], queryFn: () => branchesApi.list() });

  useEffect(() => {
    if (!branchId && branchesQuery.data?.length) {
      setBranchId(branchesQuery.data[0].id);
    }
  }, [branchId, branchesQuery.data]);

  const params: StockTakeListParams = {
    page,
    limit: LIMIT,
    sortBy,
    sortOrder,
    branchId: branchId || undefined,
    status: statusFilter || undefined,
  };

  const listQuery = useQuery({
    queryKey: ['stock-takes', params],
    queryFn: () => stockTakesApi.list(params),
    enabled: Boolean(branchId),
    placeholderData: (prev) => prev,
  });

  const detailQuery = useQuery({
    queryKey: ['stock-take', detailId],
    queryFn: () => stockTakesApi.getOne(detailId!),
    enabled: detailId !== null,
  });

  useEffect(() => {
    const stockTake = detailQuery.data;
    if (!stockTake) return;
    setCounts(
      Object.fromEntries(
        (stockTake.items ?? []).map((line) => [
          line.id,
          line.countedQuantity === null ? '' : String(line.countedQuantity),
        ]),
      ),
    );
    setConfirmNote(stockTake.note ?? '');
  }, [detailQuery.data]);

  const detail = detailQuery.data;
  // Sắp xếp các dòng theo mã hàng (SP…, TH…, VX…) để dễ đối chiếu khi kiểm đếm.
  const items = useMemo(
    () =>
      [...(detail?.items ?? [])].sort((a, b) =>
        (a.item?.code ?? '').localeCompare(b.item?.code ?? '', 'vi', { numeric: true }),
      ),
    [detail?.items],
  );
  const isDraft = detail?.status === StockTakeStatus.DRAFT;

  const {
    validEntries,
    hasInvalidCount,
    hasClearedSavedCount,
    hasUnsavedChanges,
    discrepancyLines,
    increaseCount,
    decreaseCount,
    matchedCount,
  } = useMemo(() => {
    const entries: { line: StockTakeItem; counted: number; diff: number }[] = [];
    let invalid = false;
    let clearedSaved = false;
    let unsaved = false;

    for (const line of items) {
      if (isDraft) {
        const parsed = parseCountValue(counts[line.id]);
        if (parsed !== null && Number.isNaN(parsed)) {
          invalid = true;
        } else if (parsed === null && line.countedQuantity !== null) {
          clearedSaved = true;
        } else if (parsed !== null) {
          entries.push({ line, counted: parsed, diff: parsed - line.systemQuantity });
        }
        if ((parsed !== null && Number.isNaN(parsed)) || parsed !== line.countedQuantity) {
          unsaved = true;
        }
      } else if (line.countedQuantity !== null) {
        entries.push({
          line,
          counted: line.countedQuantity,
          diff: line.countedQuantity - line.systemQuantity,
        });
      }
    }

    const discrepancies = entries.filter((entry) => entry.diff !== 0);
    return {
      validEntries: entries,
      hasInvalidCount: invalid,
      hasClearedSavedCount: clearedSaved,
      hasUnsavedChanges: unsaved,
      discrepancyLines: discrepancies,
      increaseCount: discrepancies.filter((entry) => entry.diff > 0).length,
      decreaseCount: discrepancies.filter((entry) => entry.diff < 0).length,
      matchedCount: entries.length - discrepancies.length,
    };
  }, [items, counts, isDraft]);

  const liveCountedCount = validEntries.length;
  const uncountedCount = Math.max(0, items.length - liveCountedCount);

  const createMutation = useMutation({
    mutationFn: () => stockTakesApi.create({ branchId }),
    onSuccess: (stockTake) => {
      toast.show(`Đã tạo phiếu ${stockTake.stockTakeCode}.`, 'success');
      setDetailId(stockTake.id);
      void queryClient.invalidateQueries({ queryKey: ['stock-takes'] });
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  const saveCountsMutation = useMutation({
    mutationFn: (id: string) =>
      stockTakesApi.submitCounts(
        id,
        validEntries.map((entry) => ({
          stockTakeItemId: entry.line.id,
          countedQuantity: entry.counted,
        })),
      ),
    onSuccess: () => {
      toast.show('Đã lưu số đếm.', 'success');
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
    onSettled: (_data, _error, id) => {
      void queryClient.invalidateQueries({ queryKey: ['stock-take', id] });
      void queryClient.invalidateQueries({ queryKey: ['stock-takes'] });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) =>
      stockTakesApi.confirm(id, {
        note: confirmNote.trim() || undefined,
        items: validEntries.map((entry) => ({
          stockTakeItemId: entry.line.id,
          countedQuantity: entry.counted,
        })),
      }),
    onSuccess: (stockTake) => {
      setConfirmDialogOpen(false);
      toast.show(`Đã xác nhận phiếu ${stockTake.stockTakeCode}, tồn kho đã điều chỉnh.`, 'success');
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
    },
    onError: (error) => {
      setConfirmDialogOpen(false);
      toast.show(getErrorMessage(error), 'error');
    },
    onSettled: (_data, _error, id) => {
      void queryClient.invalidateQueries({ queryKey: ['stock-take', id] });
      void queryClient.invalidateQueries({ queryKey: ['stock-takes'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => stockTakesApi.cancel(id),
    onSuccess: () => {
      toast.show('Đã hủy phiếu kiểm kê.', 'success');
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
    onSettled: (_data, _error, id) => {
      void queryClient.invalidateQueries({ queryKey: ['stock-take', id] });
      void queryClient.invalidateQueries({ queryKey: ['stock-takes'] });
    },
  });

  function discrepancyOf(line: StockTakeItem): number | null {
    const parsed = parseCountValue(counts[line.id]);
    if (parsed === null || Number.isNaN(parsed)) return null;
    return parsed - line.systemQuantity;
  }

  function closeDetailModal() {
    setConfirmDialogOpen(false);
    setDetailId(null);
  }

  const columns: Column<StockTake>[] = [
    {
      key: 'stockTakeCode',
      header: 'Mã phiếu',
      width: '160px',
      minWidth: '140px',
      className: 'whitespace-nowrap',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDetailId(row.id);
          }}
          className="font-mono font-semibold text-primary hover:underline"
        >
          {row.stockTakeCode}
        </button>
      ),
    },
    {
      key: 'branch',
      header: 'Chi nhánh',
      width: '200px',
      minWidth: '160px',
      className: 'whitespace-nowrap font-medium text-foreground',
      render: (row) => row.branch?.branchName ?? '—',
    },
    {
      key: 'takenDate',
      header: 'Ngày kiểm',
      sortable: true,
      width: '150px',
      minWidth: '130px',
      className: 'whitespace-nowrap tabular-nums text-muted',
      render: (row) => formatDate(row.takenDate),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      width: '150px',
      minWidth: '130px',
      className: 'whitespace-nowrap',
      render: (row) => (
        <Badge variant={statusVariant(row.status)}>{STOCK_TAKE_STATUS_LABEL_VI[row.status]}</Badge>
      ),
    },
    {
      key: 'confirmedAt',
      header: 'Xác nhận lúc',
      width: '170px',
      minWidth: '150px',
      className: 'whitespace-nowrap tabular-nums text-muted',
      render: (row) => (row.confirmedAt ? formatDateTime(row.confirmedAt) : '—'),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      width: '140px',
      minWidth: '120px',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={(e) => {
            e.stopPropagation();
            setDetailId(row.id);
          }}
        >
          Xem chi tiết
        </Button>
      ),
    },
  ];

  const data = listQuery.data;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Kiểm kê</h1>
        <Button
          onClick={() => createMutation.mutate()}
          loading={createMutation.isPending}
          disabled={!branchId}
        >
          Tạo phiếu kiểm kê
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded border border-border bg-surface p-4">
        <Select
          label="Chi nhánh"
          value={branchId}
          onChange={(value) => {
            setBranchId(value);
            setPage(1);
          }}
          options={(branchesQuery.data ?? []).map((b) => ({ value: b.id, label: b.branchName }))}
        />
        <Select
          label="Trạng thái"
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as '' | StockTakeStatus);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Tất cả' },
            ...Object.values(StockTakeStatus).map((status) => ({
              value: status,
              label: STOCK_TAKE_STATUS_LABEL_VI[status],
            })),
          ]}
        />
        <p className="text-sm text-muted">
          Tạo phiếu là chụp số tồn hệ thống ngay lúc đó — số đếm sau này được đối chiếu với mốc
          này, không phải với tồn tại thời điểm xác nhận.
        </p>
      </div>

      <Table
        minWidth="920px"
        columns={columns}
        data={data?.data ?? []}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        error={listQuery.isError}
        onRetry={() => void listQuery.refetch()}
        onRowClick={(row) => setDetailId(row.id)}
        emptyMessage="Chưa có phiếu kiểm kê nào."
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(nextSortBy, nextOrder) => {
          setSortBy(nextSortBy);
          setSortOrder(nextOrder);
          setPage(1);
        }}
        page={data?.page}
        limit={data?.limit}
        total={data?.total}
        onPageChange={setPage}
      />

      <Modal
        open={detailId !== null}
        onClose={closeDetailModal}
        title={detail ? `Phiếu kiểm kê ${detail.stockTakeCode}` : 'Chi tiết phiếu kiểm kê'}
        className="max-w-5xl"
        footer={
          <>
            <Button variant="secondary" onClick={closeDetailModal}>
              Đóng
            </Button>
            {isDraft && detailId && (
              <>
                <Button
                  variant="destructive"
                  onClick={() => cancelMutation.mutate(detailId)}
                  loading={cancelMutation.isPending}
                  disabled={saveCountsMutation.isPending || confirmMutation.isPending}
                >
                  Hủy phiếu
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => saveCountsMutation.mutate(detailId)}
                  loading={saveCountsMutation.isPending}
                  disabled={
                    liveCountedCount === 0 ||
                    hasInvalidCount ||
                    hasClearedSavedCount ||
                    confirmMutation.isPending ||
                    cancelMutation.isPending
                  }
                >
                  Lưu số đếm
                </Button>
                <Button
                  onClick={() => setConfirmDialogOpen(true)}
                  loading={confirmMutation.isPending}
                  disabled={
                    liveCountedCount === 0 ||
                    hasInvalidCount ||
                    hasClearedSavedCount ||
                    saveCountsMutation.isPending ||
                    cancelMutation.isPending
                  }
                >
                  Xác nhận &amp; điều chỉnh tồn
                </Button>
              </>
            )}
          </>
        }
      >
        {detailQuery.isLoading ? (
          <div className="space-y-4 py-2" aria-busy="true" aria-label="Đang tải phiếu kiểm kê">
            <Skeleton className="h-6 w-56" />
            <SkeletonText lines={6} />
          </div>
        ) : detailQuery.isError ? (
          <QueryErrorState
            error={detailQuery.error}
            title="Không tải được chi tiết phiếu kiểm kê"
            onRetry={() => void detailQuery.refetch()}
          />
        ) : detail ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={statusVariant(detail.status)}>
                {STOCK_TAKE_STATUS_LABEL_VI[detail.status]}
              </Badge>
              {detail.branch?.branchName && (
                <span className="text-sm font-medium text-foreground">
                  {detail.branch.branchName}
                </span>
              )}
              <span className="text-sm text-muted">Ngày kiểm {formatDate(detail.takenDate)}</span>
              {detail.confirmedAt && (
                <span className="text-sm text-muted">
                  Xác nhận lúc {formatDateTime(detail.confirmedAt)}
                </span>
              )}
            </div>

            {!isDraft && (
              <p className="rounded border border-border bg-surface-muted p-3 text-sm text-muted">
                Phiếu {STOCK_TAKE_STATUS_LABEL_VI[detail.status].toLowerCase()} — chỉ xem, không sửa
                được nữa. Phiếu đã xác nhận đã sinh các dòng sổ cái bất biến.
              </p>
            )}

            <Table
              minWidth="780px"
              columns={[
                {
                  key: 'code',
                  header: 'Mã',
                  width: '120px',
                  minWidth: '100px',
                  className: 'whitespace-nowrap font-mono text-xs text-muted',
                  render: (row) => row.item?.code ?? '—',
                },
                {
                  key: 'itemName',
                  header: 'Mặt hàng',
                  width: '260px',
                  minWidth: '200px',
                  className: 'font-medium text-foreground',
                  render: (row) => row.item?.itemName ?? '(Mặt hàng đã xóa)',
                },
                {
                  key: 'systemQuantity',
                  header: 'Hệ thống',
                  width: '110px',
                  minWidth: '90px',
                  align: 'right',
                  className: 'whitespace-nowrap tabular-nums text-muted',
                  render: (row) => row.systemQuantity,
                },
                {
                  key: 'countedQuantity',
                  header: 'Đếm thực tế',
                  width: '140px',
                  minWidth: '130px',
                  align: 'center',
                  className: 'whitespace-nowrap',
                  render: (row) => {
                    if (!isDraft) {
                      return (
                        <span className="tabular-nums font-medium">
                          {row.countedQuantity ?? '—'}
                        </span>
                      );
                    }
                    const parsed = parseCountValue(counts[row.id]);
                    const isInvalid = parsed !== null && Number.isNaN(parsed);
                    const isClearedSaved = row.countedQuantity !== null && parsed === null;
                    return (
                      <div className="flex flex-col items-center gap-1">
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          aria-label={`Đếm thực tế ${row.item?.itemName ?? row.id}`}
                          className="w-24 text-center tabular-nums"
                          error={
                            isInvalid
                              ? 'Số nguyên ≥ 0'
                              : isClearedSaved
                                ? 'Không thể xóa trống số đã lưu'
                                : undefined
                          }
                          value={counts[row.id] ?? ''}
                          onChange={(e) =>
                            setCounts((prev) => ({
                              ...prev,
                              [row.id]: normalizeCountInput(e.target.value),
                            }))
                          }
                        />
                        {isClearedSaved && (
                          <button
                            type="button"
                            onClick={() =>
                              setCounts((prev) => ({
                                ...prev,
                                [row.id]: String(row.countedQuantity),
                              }))
                            }
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            Khôi phục ({row.countedQuantity})
                          </button>
                        )}
                      </div>
                    );
                  },
                },
                {
                  key: 'discrepancy',
                  header: 'Chênh lệch',
                  width: '140px',
                  minWidth: '130px',
                  align: 'center',
                  headerClassName: 'whitespace-nowrap text-center',
                  className: 'whitespace-nowrap font-medium tabular-nums',
                  render: (row) => {
                    if (isDraft && row.countedQuantity !== null && parseCountValue(counts[row.id]) === null) {
                      return <span className="text-xs font-medium text-danger">cần nhập số</span>;
                    }
                    const diff = isDraft
                      ? discrepancyOf(row)
                      : row.countedQuantity === null
                        ? null
                        : row.countedQuantity - row.systemQuantity;
                    if (diff === null) return <span className="font-normal text-muted">chưa đếm</span>;
                    if (diff === 0) return <span className="font-normal text-muted">khớp</span>;
                    return (
                      <span className={diff > 0 ? 'text-success' : 'text-danger'}>
                        {formatSignedDiff(diff)}
                      </span>
                    );
                  },
                },
                {
                  key: 'note',
                  header: 'Ghi chú',
                  minWidth: '140px',
                  className: 'text-muted',
                  render: (row) => row.note ?? '—',
                },
              ]}
              data={items}
              getRowId={(row) => row.id}
              loading={detailQuery.isLoading}
              emptyMessage="Phiếu không có dòng nào."
            />

            <Textarea
              label="Lý do chung"
              rows={2}
              disabled={!isDraft}
              value={confirmNote}
              onChange={(e) => setConfirmNote(e.target.value)}
              hint="Đi vào ghi chú của các dòng sổ cái không có lý do riêng."
            />

            {isDraft ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
                <p>
                  Dòng chưa đếm sẽ bị bỏ qua khi xác nhận — không bị coi là thiếu toàn bộ.{' '}
                  <strong className="font-semibold text-foreground">
                    Đã đếm {liveCountedCount}/{items.length} dòng.
                  </strong>
                </p>
                {hasInvalidCount ? (
                  <span className="text-xs font-medium text-danger">
                    Có dòng nhập số không hợp lệ (chỉ nhập số nguyên ≥ 0).
                  </span>
                ) : hasClearedSavedCount ? (
                  <span className="text-xs font-medium text-danger">
                    Không thể xóa trống dòng đã lưu — vui lòng nhập số mới (≥ 0) hoặc khôi phục số đã lưu.
                  </span>
                ) : hasUnsavedChanges ? (
                  <span className="text-xs text-warning">
                    Có thay đổi chưa lưu — hệ thống sẽ lưu cùng lúc khi xác nhận.
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted">
                Đã kiểm kê <strong className="text-foreground">{liveCountedCount}</strong>/
                {items.length} dòng ({discrepancyLines.length} dòng chênh lệch).
              </p>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmDialogOpen}
        onCancel={() => {
          if (!confirmMutation.isPending) setConfirmDialogOpen(false);
        }}
        onConfirm={() => {
          if (detailId) confirmMutation.mutate(detailId);
        }}
        loading={confirmMutation.isPending}
        title={
          detail ? `Xác nhận phiếu kiểm kê ${detail.stockTakeCode}` : 'Xác nhận phiếu kiểm kê'
        }
        confirmLabel="Xác nhận & điều chỉnh tồn"
        cancelLabel="Quay lại"
        description={
          <div className="space-y-3">
            <p>
              Sau khi xác nhận, hệ thống sẽ lưu các số đếm vừa nhập, điều chỉnh tồn kho thực tế và
              khóa phiếu này trong cùng một thao tác.
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted/60 p-3 text-xs">
              <div>
                Đã đếm:{' '}
                <strong className="text-foreground">
                  {liveCountedCount}/{items.length} dòng
                </strong>
              </div>
              <div>
                Bỏ qua chưa đếm: <strong className="text-foreground">{uncountedCount} dòng</strong>
              </div>
              <div>
                Khớp hệ thống: <strong className="text-foreground">{matchedCount} dòng</strong>
              </div>
              <div>
                Chênh lệch:{' '}
                <strong className="text-foreground">
                  {increaseCount > 0 ? `+${increaseCount} tăng` : '0 tăng'} ·{' '}
                  {decreaseCount > 0 ? `${decreaseCount} giảm` : '0 giảm'}
                </strong>
              </div>
            </div>
            {discrepancyLines.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">Danh sách dòng chênh lệch:</p>
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded border border-border p-2 text-xs">
                  {discrepancyLines.slice(0, 6).map(({ line, counted, diff }) => (
                    <li key={line.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground">
                        {line.item?.itemName ?? '(Mặt hàng đã xóa)'}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {line.systemQuantity} → {counted}{' '}
                        <strong className={diff > 0 ? 'text-success' : 'text-danger'}>
                          ({formatSignedDiff(diff)})
                        </strong>
                      </span>
                    </li>
                  ))}
                </ul>
                {discrepancyLines.length > 6 && (
                  <p className="text-xs text-muted">
                    … và {discrepancyLines.length - 6} dòng chênh lệch khác.
                  </p>
                )}
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}

/** "+5" / "−23" — dùng dấu trừ Unicode dính liền với số, không bị tách như dấu gạch nối. */
function formatSignedDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  if (diff < 0) return `−${Math.abs(diff)}`;
  return '0';
}
