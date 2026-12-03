import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { auditApi, AuditLogRow } from '@/api/audit.api';
import { employeesApi } from '@/api/employees.api';
import { Badge, Button, DatePicker, Modal, Select, Table } from '@/components/basic';
import type { Column } from '@/components/basic';
import { AUDIT_ACTION_LABEL_VI, AUDIT_ENTITY_LABEL_VI } from '@/types/enums';
import { formatDateTime, maskDeletedPhone } from '@/utils/format';

const LIMIT = 20;

const SENSITIVE_ACTIONS = new Set(['DELETE', 'PAYMENT', 'STOCK_ADJUSTMENT', 'CANCEL']);

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [actorUserId, setActorUserId] = useState('');
  const [action, setAction] = useState('');
  const [entityName, setEntityName] = useState('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [detail, setDetail] = useState<AuditLogRow | null>(null);

  const filtersQuery = useQuery({ queryKey: ['audit-filters'], queryFn: () => auditApi.filters() });

  const employeesQuery = useQuery({
    queryKey: ['audit-employees'],
    queryFn: () => employeesApi.list({ limit: 100 }),
  });

  const logsQuery = useQuery({
    queryKey: ['audit-logs', page, actorUserId, action, entityName, from, to],
    queryFn: () =>
      auditApi.list({
        page,
        limit: LIMIT,
        actorUserId: actorUserId || undefined,
        action: action || undefined,
        entityName: entityName || undefined,
        from: from ?? undefined,
        to: to ?? undefined,
      }),
  });

  function applyFilter(setter: (value: string) => void) {
    return (value: string) => {
      setter(value);
      setPage(1);
    };
  }

  function applyDateFilter(setter: (value: string | null) => void) {
    return (value: string | null) => {
      setter(value);
      setPage(1);
    };
  }

  const columns: Column<AuditLogRow>[] = [
    {
      key: 'createdAt',
      header: 'Thời điểm',
      width: '170px',
      minWidth: '150px',
      className: 'whitespace-nowrap tabular-nums text-muted',
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: 'actor',
      header: 'Người thực hiện',
      width: '220px',
      minWidth: '180px',
      className: 'whitespace-nowrap',
      render: (row) =>
        row.actorUserId ? (
          <div>
            <p className="font-medium text-foreground">{row.actorName ?? 'Tài khoản đã xóa'}</p>
            <p className="text-xs text-muted tabular-nums">{row.actorPhone ?? row.actorUserId}</p>
          </div>
        ) : (
          <span className="text-muted">Hệ thống</span>
        ),
    },
    {
      key: 'action',
      header: 'Hành động',
      width: '160px',
      minWidth: '140px',
      className: 'whitespace-nowrap',
      render: (row) => (
        <Badge variant={SENSITIVE_ACTIONS.has(row.action) ? 'warning' : 'outline'}>
          {AUDIT_ACTION_LABEL_VI[row.action] ?? row.action}
        </Badge>
      ),
    },
    {
      key: 'entityName',
      header: 'Đối tượng',
      width: '180px',
      minWidth: '160px',
      className: 'whitespace-nowrap',
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{AUDIT_ENTITY_LABEL_VI[row.entityName] ?? row.entityName}</p>
          {row.entityId && (
            <p className="font-mono text-xs text-muted">{row.entityId.slice(0, 8)}…</p>
          )}
        </div>
      ),
    },
    {
      key: 'ipAddress',
      header: 'IP',
      width: '130px',
      minWidth: '110px',
      className: 'whitespace-nowrap font-mono text-xs text-muted',
      render: (row) => row.ipAddress ?? '—',
    },
    {
      key: 'changes',
      header: '',
      width: '110px',
      minWidth: '90px',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (
        <Button variant="ghost" size="sm" onClick={() => setDetail(row)}>
          Chi tiết
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Nhật ký kiểm toán</h1>
        <p className="text-muted">
          Ghi lại mọi thao tác trọng yếu trên hệ thống. Bản ghi là bất biến — không sửa, không xóa
          được.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 rounded border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          label="Người thực hiện"
          value={actorUserId}
          onChange={applyFilter(setActorUserId)}
          options={[
            { value: '', label: 'Tất cả' },
            ...(employeesQuery.data?.data ?? [])
              .filter((employee) => employee.userId)
              .map((employee) => ({
                value: employee.userId as string,
                label: `${employee.fullName} (${maskDeletedPhone(employee.phone)})`,
              })),
          ]}
        />
        <Select
          label="Hành động"
          value={action}
          onChange={applyFilter(setAction)}
          options={[
            { value: '', label: 'Tất cả' },
            ...(filtersQuery.data?.actions ?? []).map((value) => ({
              value,
              label: AUDIT_ACTION_LABEL_VI[value] ?? value,
            })),
          ]}
        />
        <Select
          label="Đối tượng"
          value={entityName}
          onChange={applyFilter(setEntityName)}
          options={[
            { value: '', label: 'Tất cả' },
            ...(filtersQuery.data?.entities ?? []).map((value) => ({
              value,
              label: AUDIT_ENTITY_LABEL_VI[value] ?? value,
            })),
          ]}
        />
        <DatePicker label="Từ ngày" value={from} onChange={applyDateFilter(setFrom)} max={to ?? undefined} />
        <DatePicker label="Đến ngày" value={to} onChange={applyDateFilter(setTo)} min={from ?? undefined} />
      </div>

      <Table
        minWidth="980px"
        columns={columns}
        data={logsQuery.data?.data ?? []}
        getRowId={(row) => row.id}
        page={page}
        limit={LIMIT}
        total={logsQuery.data?.total ?? 0}
        onPageChange={setPage}
        loading={logsQuery.isLoading}
        error={logsQuery.isError}
        onRetry={() => void logsQuery.refetch()}
        emptyMessage="Không có bản ghi nào khớp bộ lọc."
      />

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Chi tiết bản ghi"
        className="max-w-3xl"
      >
        {detail && <AuditDetail row={detail} />}
      </Modal>
    </div>
  );
}

function AuditDetail({ row }: { row: AuditLogRow }) {
  const diff = row.changes?.diff;
  const diffEntries = diff ? Object.entries(diff) : [];

  return (
    <div className="flex flex-col gap-4 text-sm">
      <dl className="grid grid-cols-2 gap-3">
        <Field label="Thời điểm" value={formatDateTime(row.createdAt)} />
        <Field
          label="Người thực hiện"
          value={row.actorName ? `${row.actorName} (${row.actorPhone ?? '—'})` : 'Hệ thống'}
        />
        <Field label="Hành động" value={AUDIT_ACTION_LABEL_VI[row.action] ?? row.action} />
        <Field
          label="Đối tượng"
          value={AUDIT_ENTITY_LABEL_VI[row.entityName] ?? row.entityName}
        />
        <Field label="Mã đối tượng" value={row.entityId ?? '—'} mono />
        <Field label="Địa chỉ IP" value={row.ipAddress ?? '—'} mono />
      </dl>

      {diffEntries.length > 0 && (
        <section>
          <h3 className="mb-2 font-medium">Các trường đã thay đổi</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead>
                <tr className="bg-surface-muted text-left">
                  <th className="px-3 py-2">Trường</th>
                  <th className="px-3 py-2">Giá trị cũ</th>
                  <th className="px-3 py-2">Giá trị mới</th>
                </tr>
              </thead>
              <tbody>
                {diffEntries.map(([field, change]) => (
                  <tr key={field} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-mono text-xs">{field}</td>
                    <td className="px-3 py-2 text-muted">{renderValue(change.before)}</td>
                    <td className="px-3 py-2 font-medium">{renderValue(change.after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {diffEntries.length === 0 && row.changes && (
        <p className="text-muted">
          Bản ghi này không có ảnh chụp trước/sau — xem dữ liệu thô bên dưới.
        </p>
      )}

      <details className="rounded border border-border">
        <summary className="cursor-pointer px-3 py-2 text-muted">Dữ liệu thô</summary>
        <pre className="max-h-80 overflow-auto px-3 pb-3 text-xs">
          {JSON.stringify(row.changes ?? {}, null, 2)}
        </pre>
      </details>

      {row.userAgent && (
        <p className="break-all text-xs text-muted">Trình duyệt: {row.userAgent}</p>
      )}
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={mono ? 'font-mono text-xs' : ''}>{value}</dd>
    </div>
  );
}

function renderValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
