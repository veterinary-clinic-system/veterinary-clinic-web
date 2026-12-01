import { Permission, Role } from '@/types/enums';

/**
 * Danh sách quyền mặc định dự phòng cho từng vai trò (khớp DEFAULT_ROLE_PERMISSIONS phía BE),
 * chỉ dùng khi JWT/mock chưa nạp `permissions` từ GET /users/me.
 */
export function defaultPermissionsForRole(role: Role | undefined): readonly Permission[] {
  switch (role) {
    case Role.ADMIN:
      return Object.values(Permission);
    case Role.MANAGER:
      return [
        Permission.CUSTOMER_VIEW,
        Permission.CUSTOMER_CREATE,
        Permission.CUSTOMER_UPDATE,
        Permission.CUSTOMER_DELETE,
        Permission.PET_VIEW,
        Permission.PET_CREATE,
        Permission.PET_UPDATE,
        Permission.APPOINTMENT_VIEW,
        Permission.APPOINTMENT_CREATE,
        Permission.APPOINTMENT_UPDATE,
        Permission.APPOINTMENT_CANCEL,
        Permission.QUEUE_VIEW,
        Permission.QUEUE_MANAGE,
        Permission.MEDICAL_RECORD_VIEW,
        Permission.PRESCRIPTION_VIEW,
        Permission.VACCINATION_VIEW,
        Permission.LABORATORY_VIEW,
        Permission.CATALOG_VIEW,
        Permission.CATALOG_MANAGE,
        Permission.INVENTORY_VIEW,
        Permission.INVENTORY_IMPORT,
        Permission.INVENTORY_EXPORT,
        Permission.POS_SELL,
        Permission.INVOICE_VIEW,
        Permission.INVOICE_CREATE,
        Permission.PAYMENT_CREATE,
        Permission.PAYMENT_REFUND,
        Permission.EMPLOYEE_MANAGE,
        Permission.BRANCH_MANAGE,
        Permission.REPORT_VIEW,
      ];
    case Role.DOCTOR:
      return [
        Permission.CUSTOMER_VIEW,
        Permission.PET_VIEW,
        Permission.PET_UPDATE,
        Permission.APPOINTMENT_VIEW,
        Permission.APPOINTMENT_UPDATE,
        Permission.QUEUE_VIEW,
        Permission.QUEUE_MANAGE,
        Permission.MEDICAL_RECORD_VIEW,
        Permission.MEDICAL_RECORD_CREATE,
        Permission.MEDICAL_RECORD_UPDATE,
        Permission.PRESCRIPTION_VIEW,
        Permission.PRESCRIPTION_CREATE,
        Permission.VACCINATION_VIEW,
        Permission.VACCINATION_CREATE,
        Permission.LABORATORY_VIEW,
        Permission.LABORATORY_RESULT_ENTER,
        Permission.CATALOG_VIEW,
        Permission.INVENTORY_VIEW,
        Permission.INVOICE_VIEW,
      ];
    case Role.RECEPTIONIST:
      return [
        Permission.CUSTOMER_VIEW,
        Permission.CUSTOMER_CREATE,
        Permission.CUSTOMER_UPDATE,
        Permission.CUSTOMER_DELETE,
        Permission.PET_VIEW,
        Permission.PET_CREATE,
        Permission.PET_UPDATE,
        Permission.APPOINTMENT_VIEW,
        Permission.APPOINTMENT_CREATE,
        Permission.APPOINTMENT_UPDATE,
        Permission.APPOINTMENT_CANCEL,
        Permission.QUEUE_VIEW,
        Permission.QUEUE_MANAGE,
        Permission.MEDICAL_RECORD_VIEW,
        Permission.PRESCRIPTION_VIEW,
        Permission.VACCINATION_VIEW,
        Permission.LABORATORY_VIEW,
        Permission.CATALOG_VIEW,
        Permission.INVENTORY_VIEW,
        Permission.POS_SELL,
        Permission.INVOICE_VIEW,
        Permission.INVOICE_CREATE,
        Permission.PAYMENT_CREATE,
      ];
    case Role.PHARMACIST:
      return [
        Permission.CUSTOMER_VIEW,
        Permission.PET_VIEW,
        Permission.MEDICAL_RECORD_VIEW,
        Permission.PRESCRIPTION_VIEW,
        Permission.PRESCRIPTION_DISPENSE,
        Permission.VACCINATION_VIEW,
        Permission.CATALOG_VIEW,
        Permission.CATALOG_MANAGE,
        Permission.INVENTORY_VIEW,
        Permission.INVENTORY_IMPORT,
        Permission.INVENTORY_EXPORT,
        Permission.INVOICE_VIEW,
      ];
    case Role.STAFF:
      return [
        Permission.CUSTOMER_VIEW,
        Permission.CUSTOMER_CREATE,
        Permission.CUSTOMER_UPDATE,
        Permission.CATALOG_VIEW,
        Permission.INVENTORY_VIEW,
        Permission.POS_SELL,
        Permission.INVOICE_VIEW,
        Permission.INVOICE_CREATE,
        Permission.PAYMENT_CREATE,
      ];
    default:
      return [];
  }
}

export function effectivePermissions(
  role: Role | undefined,
  permissions?: readonly Permission[],
): readonly Permission[] {
  if (!role) return [];
  if (role === Role.ADMIN) return Object.values(Permission);
  if (permissions !== undefined) return permissions;
  return defaultPermissionsForRole(role);
}

export function hasPermission(
  role: Role | undefined,
  permissions: readonly Permission[] | undefined,
  required: Permission,
): boolean {
  if (!role) return false;
  if (role === Role.ADMIN) return true;
  return effectivePermissions(role, permissions).includes(required);
}

export function hasAnyPermission(
  role: Role | undefined,
  permissions: readonly Permission[] | undefined,
  required: readonly Permission[],
): boolean {
  if (required.length === 0) return true;
  if (!role) return false;
  if (role === Role.ADMIN) return true;
  const active = effectivePermissions(role, permissions);
  return required.some((perm) => active.includes(perm));
}

export function hasAllPermissions(
  role: Role | undefined,
  permissions: readonly Permission[] | undefined,
  required: readonly Permission[],
): boolean {
  if (required.length === 0) return true;
  if (!role) return false;
  if (role === Role.ADMIN) return true;
  const active = effectivePermissions(role, permissions);
  return required.every((perm) => active.includes(perm));
}
