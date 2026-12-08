import { Fragment, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PermissionCode, permissionsApi } from '@/api/permissions.api';
import {
  Badge,
  Button,
  Icon,
  Skeleton,
  useToast,
} from '@/components/basic';
import { QueryErrorState } from '@/components/QueryErrorState';
import { Role } from '@/types/enums';
import { getErrorMessage } from '@/utils/errors';
import { ROLE_LABEL_VI } from '@/utils/labels';

const PERMISSION_LABEL_VI: Record<string, string> = {
  CUSTOMER_VIEW: 'Xem khách hàng',
  CUSTOMER_CREATE: 'Tạo khách hàng',
  CUSTOMER_UPDATE: 'Sửa khách hàng',
  CUSTOMER_DELETE: 'Xóa khách hàng',
  PET_VIEW: 'Xem thú cưng',
  PET_CREATE: 'Tạo thú cưng',
  PET_UPDATE: 'Sửa thú cưng',
  PET_DELETE: 'Xóa thú cưng',
  APPOINTMENT_VIEW: 'Xem lịch hẹn',
  APPOINTMENT_CREATE: 'Tạo lịch hẹn',
  APPOINTMENT_UPDATE: 'Cập nhật lịch hẹn',
  APPOINTMENT_CANCEL: 'Hủy lịch hẹn',
  QUEUE_VIEW: 'Xem hàng chờ',
  QUEUE_MANAGE: 'Điều phối hàng chờ',
  MEDICAL_RECORD_VIEW: 'Xem hồ sơ bệnh án',
  MEDICAL_RECORD_CREATE: 'Tạo hồ sơ bệnh án',
  MEDICAL_RECORD_UPDATE: 'Cập nhật hồ sơ bệnh án',
  PRESCRIPTION_VIEW: 'Xem đơn thuốc',
  PRESCRIPTION_CREATE: 'Kê đơn thuốc',
  PRESCRIPTION_DISPENSE: 'Cấp phát đơn thuốc',
  VACCINATION_VIEW: 'Xem tiêm chủng',
  VACCINATION_CREATE: 'Ghi nhận tiêm chủng',
  LABORATORY_VIEW: 'Xem xét nghiệm',
  LABORATORY_RESULT_ENTER: 'Nhập kết quả xét nghiệm',
  CATALOG_VIEW: 'Xem danh mục',
  CATALOG_MANAGE: 'Quản lý danh mục',
  INVENTORY_VIEW: 'Xem tồn kho',
  INVENTORY_IMPORT: 'Nhập kho',
  INVENTORY_EXPORT: 'Xuất kho & điều chỉnh',
  POS_SELL: 'Bán hàng tại quầy (POS)',
  INVOICE_VIEW: 'Xem hóa đơn',
  INVOICE_CREATE: 'Tạo hóa đơn',
  PAYMENT_CREATE: 'Thu tiền / thanh toán',
  PAYMENT_REFUND: 'Hoàn tiền',
  EMPLOYEE_MANAGE: 'Quản lý nhân sự',
  BRANCH_MANAGE: 'Quản lý chi nhánh',
  ROLE_MANAGE: 'Quản lý phân quyền',
  REPORT_VIEW: 'Xem báo cáo',
  AUDIT_VIEW: 'Xem nhật ký kiểm toán',
};

function permissionLabel(code: PermissionCode): string {
  return PERMISSION_LABEL_VI[code] ?? code;
}

export function RolePermissionsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const catalogQuery = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: () => permissionsApi.catalog(),
  });
  const matrixQuery = useQuery({
    queryKey: ['permission-matrix'],
    queryFn: () => permissionsApi.matrix(),
  });

  const [draft, setDraft] = useState<Record<string, Set<PermissionCode>>>({});

  useEffect(() => {
    if (!matrixQuery.data) return;
    setDraft(
      Object.fromEntries(matrixQuery.data.map((row) => [row.role, new Set(row.permissions)])),
    );
  }, [matrixQuery.data]);

  const roles = useMemo(
    () => (matrixQuery.data ?? []).map((row) => row.role),
    [matrixQuery.data],
  );

  const saveMutation = useMutation({
    mutationFn: (role: Role) =>
      permissionsApi.setRolePermissions(role, [...(draft[role] ?? new Set())]),
    onSuccess: (result) => {
      toast.show(
        `Đã lưu ${result.permissions.length} quyền cho ${ROLE_LABEL_VI[result.role]}.`,
        'success',
      );
      void queryClient.invalidateQueries({ queryKey: ['permission-matrix'] });
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  const resetMutation = useMutation({
    mutationFn: (role: Role) => permissionsApi.resetRole(role),
    onSuccess: (result) => {
      toast.show(`Đã khôi phục quyền mặc định cho ${ROLE_LABEL_VI[result.role]}.`, 'success');
      void queryClient.invalidateQueries({ queryKey: ['permission-matrix'] });
    },
    onError: (error) => toast.show(getErrorMessage(error), 'error'),
  });

  function toggle(role: Role, permission: PermissionCode) {
    setDraft((prev) => {
      const next = new Set(prev[role] ?? []);
      if (next.has(permission)) {
        next.delete(permission);
      } else {
        next.add(permission);
      }
      return { ...prev, [role]: next };
    });
  }

  function isDirty(role: Role): boolean {
    const saved = matrixQuery.data?.find((row) => row.role === role);
    if (!saved) return false;
    const current = draft[role] ?? new Set();
    return (
      saved.permissions.length !== current.size ||
      saved.permissions.some((permission) => !current.has(permission))
    );
  }

  if (catalogQuery.isLoading || matrixQuery.isLoading) {
    return (
      <div className="flex flex-col gap-stack">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (catalogQuery.isError || matrixQuery.isError) {
    return (
      <QueryErrorState
        error={catalogQuery.error ?? matrixQuery.error}
        title="Không tải được ma trận phân quyền"
        onRetry={() => {
          void catalogQuery.refetch();
          void matrixQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Phân quyền</h1>
        <p className="mt-1 text-sm text-muted">
          Hệ thống kiểm tra quyền trên từng thao tác. Thay đổi có hiệu lực trong vòng một phút.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 border-b border-border bg-surface-muted">
            <tr className="text-left">
              <th className="px-4 py-3 align-bottom font-semibold text-foreground whitespace-nowrap">
                Quyền hạn
              </th>
              {roles.map((role) => {
                const dirty = role !== Role.ADMIN && isDirty(role);
                return (
                  <th
                    key={role}
                    className="px-3 py-3 text-center align-top font-semibold text-foreground whitespace-nowrap"
                  >
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="whitespace-nowrap">{ROLE_LABEL_VI[role]}</span>
                        {dirty && <Badge variant="warning">Chưa lưu</Badge>}
                      </div>
                      {role === Role.ADMIN ? (
                        <Badge variant="outline">Toàn quyền</Badge>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            disabled={!dirty}
                            loading={saveMutation.isPending && saveMutation.variables === role}
                            onClick={() => saveMutation.mutate(role)}
                            aria-label={`Lưu quyền cho ${ROLE_LABEL_VI[role]}`}
                          >
                            Lưu
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={resetMutation.isPending && resetMutation.variables === role}
                            onClick={() => resetMutation.mutate(role)}
                            title="Khôi phục bộ quyền mặc định"
                            aria-label={`Khôi phục bộ quyền mặc định cho ${ROLE_LABEL_VI[role]}`}
                            className={dirty ? 'text-foreground' : 'text-muted/70 hover:text-foreground'}
                          >
                            <Icon name="history" className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {(catalogQuery.data ?? []).map((group) => (
              <Fragment key={group.group}>
                <tr className="border-t border-border bg-surface-muted/50">
                  <td
                    colSpan={roles.length + 1}
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    {group.group}
                  </td>
                </tr>
                {group.permissions.map((permission) => {
                  const label = permissionLabel(permission);
                  return (
                    <tr key={permission} className="border-t border-border hover:bg-surface-muted/40">
                      <td className="px-4 py-2 font-medium text-foreground" title={permission}>
                        {label}
                      </td>
                      {roles.map((role) => (
                        <td key={role} className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${label} cho ${ROLE_LABEL_VI[role]}`}
                            checked={
                              role === Role.ADMIN ? true : (draft[role]?.has(permission) ?? false)
                            }
                            disabled={role === Role.ADMIN}
                            onChange={() => toggle(role, permission)}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
