import { IconName } from '@/components/basic';
import { Permission, Role } from '@/types/enums';
import {
  CLINIC_ROLES,
  CLINICAL_CARE_ROLES,
  COUNTER_ROLES,
  CUSTOMER_ROLES,
  MANAGEMENT_ROLES,
  SYSTEM_ROLES,
  WAREHOUSE_ROLES,
} from '@/types/permission-groups';
import { hasAnyPermission } from '@/utils/permissions';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  roles?: Role[];
  permissions?: Permission[];
  end?: boolean;
}

export interface NavGroup {
  description?: string;
  icon?: IconName;
  label?: string;
  defaultOpen?: boolean;
  items: NavItem[];
}

export function getNavGroups(): NavGroup[] {
  return [
    {
      items: [{ to: '/staff', label: 'Tổng quan', icon: 'dashboard', end: true }],
    },
    {
      label: 'Tiếp đón & khám bệnh',
      description: 'Lịch hẹn, hồ sơ và chăm sóc thú cưng.',
      icon: 'stethoscope',
      defaultOpen: true,
      items: [
        {
          to: '/staff/queue',
          label: 'Hàng chờ',
          icon: 'queue',
          roles: CLINIC_ROLES,
          permissions: [Permission.QUEUE_VIEW],
        },
        {
          to: '/staff/customers',
          label: 'Khách hàng',
          icon: 'customers',
          roles: CUSTOMER_ROLES,
          permissions: [Permission.CUSTOMER_VIEW],
        },
        {
          to: '/staff/calendar',
          label: 'Lịch làm việc',
          icon: 'calendar',
          roles: CLINIC_ROLES,
          permissions: [Permission.APPOINTMENT_VIEW],
        },
        {
          to: '/staff/appointments',
          label: 'Lịch hẹn',
          icon: 'appointments',
          roles: CLINIC_ROLES,
          permissions: [Permission.APPOINTMENT_VIEW],
        },
        {
          to: '/staff/patients',
          label: 'Hồ sơ thú cưng',
          icon: 'paw',
          roles: CLINIC_ROLES,
          permissions: [Permission.PET_VIEW],
        },
        {
          to: '/staff/messages',
          label: 'Tin nhắn',
          icon: 'message',
          roles: [Role.DOCTOR],
        },
        {
          to: '/staff/laboratory',
          label: 'Xét nghiệm',
          icon: 'flask',
          roles: CLINICAL_CARE_ROLES,
          permissions: [Permission.LABORATORY_VIEW],
        },
        {
          to: '/staff/vaccinations/due',
          label: 'Nhắc lịch tiêm',
          icon: 'syringe',
          roles: CLINICAL_CARE_ROLES,
          permissions: [Permission.VACCINATION_VIEW],
        },
      ],
    },
    {
      label: 'Kho & cung ứng',
      description: 'Hàng hóa, nhập hàng và kiểm soát tồn kho.',
      icon: 'warehouse',
      defaultOpen: true,
      items: [
        {
          to: '/staff/products',
          label: 'Sản phẩm',
          icon: 'box',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.CATALOG_VIEW],
        },
        {
          to: '/staff/categories',
          label: 'Danh mục hàng hoá',
          icon: 'tag',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.CATALOG_VIEW],
        },
        {
          to: '/staff/suppliers',
          label: 'Nhà cung cấp',
          icon: 'truck',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.INVENTORY_VIEW],
        },
        {
          to: '/staff/purchase-orders',
          label: 'Đơn đặt hàng',
          icon: 'purchase-order',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.INVENTORY_VIEW],
        },
        {
          to: '/staff/goods-receipts',
          label: 'Nhận hàng',
          icon: 'inbox',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.INVENTORY_VIEW],
        },
        {
          to: '/staff/stock-takes',
          label: 'Kiểm kê',
          icon: 'clipboard-check',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.INVENTORY_VIEW],
        },
        {
          to: '/staff/inventory',
          label: 'Tồn kho',
          icon: 'warehouse',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.INVENTORY_VIEW],
          end: true,
        },
        {
          to: '/staff/inventory/alerts',
          label: 'Cảnh báo kho',
          icon: 'alert',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.INVENTORY_VIEW],
        },
      ],
    },
    {
      label: 'Bán hàng & thanh toán',
      description: 'Bán tại quầy, cấp thuốc và quản lý hóa đơn.',
      icon: 'receipt',
      defaultOpen: true,
      items: [
        {
          to: '/staff/pharmacy',
          label: 'Quầy thuốc',
          icon: 'pill',
          roles: WAREHOUSE_ROLES,
          permissions: [Permission.PRESCRIPTION_DISPENSE, Permission.PRESCRIPTION_VIEW],
        },
        {
          to: '/staff/pos',
          label: 'Bán hàng',
          icon: 'cart',
          roles: COUNTER_ROLES,
          permissions: [Permission.POS_SELL],
        },
        {
          to: '/staff/billing',
          label: 'Hoá đơn',
          icon: 'receipt',
          roles: COUNTER_ROLES,
          permissions: [Permission.INVOICE_VIEW],
        },
      ],
    },
    {
      label: 'Điều hành phòng khám',
      description: 'Báo cáo, dịch vụ, nhân sự và chi nhánh.',
      icon: 'building',
      items: [
        {
          to: '/staff/reports',
          label: 'Báo cáo',
          icon: 'chart',
          roles: MANAGEMENT_ROLES,
          permissions: [Permission.REPORT_VIEW],
        },
        {
          to: '/staff/catalog',
          label: 'Dịch vụ & thuốc',
          icon: 'catalog',
          roles: MANAGEMENT_ROLES,
          permissions: [Permission.CATALOG_MANAGE],
        },
        {
          to: '/staff/branches',
          label: 'Chi nhánh',
          icon: 'building',
          roles: SYSTEM_ROLES,
          permissions: [Permission.BRANCH_MANAGE],
        },
        {
          to: '/staff/employees',
          label: 'Hồ sơ nhân sự',
          icon: 'id-card',
          roles: MANAGEMENT_ROLES,
          permissions: [Permission.EMPLOYEE_MANAGE],
        },
      ],
    },
    {
      label: 'Hệ thống',
      description: 'Tài khoản, quyền truy cập và lịch sử hoạt động.',
      icon: 'shield',
      items: [
        {
          to: '/staff/users',
          label: 'Tài khoản',
          icon: 'user-cog',
          roles: SYSTEM_ROLES,
          permissions: [Permission.EMPLOYEE_MANAGE],
        },
        {
          to: '/staff/permissions',
          label: 'Phân quyền',
          icon: 'shield',
          roles: SYSTEM_ROLES,
          permissions: [Permission.ROLE_MANAGE],
        },
        {
          to: '/staff/audit-logs',
          label: 'Nhật ký kiểm toán',
          icon: 'history',
          roles: SYSTEM_ROLES,
          permissions: [Permission.AUDIT_VIEW],
        },
      ],
    },
  ];
}

export function navGroupsFor(
  role: Role | undefined,
  permissions?: readonly Permission[],
): NavGroup[] {
  return getNavGroups()
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const roleOk = !item.roles || Boolean(role && item.roles.includes(role));
        if (!roleOk) return false;
        if (!item.permissions || item.permissions.length === 0) return true;
        return hasAnyPermission(role, permissions, item.permissions);
      }),
    }))
    .filter((group) => group.items.length > 0);
}

export function getAllNavItems(): NavItem[] {
  return getNavGroups().flatMap((group) => group.items);
}

export const CLINICAL_HOME_ROLES = [Role.DOCTOR, Role.RECEPTIONIST];

const CLINICAL_PATH_PREFIXES = [
  '/staff/queue',
  '/staff/calendar',
  '/staff/appointments',
  '/staff/patients',
  '/staff/customers',
  '/staff/laboratory',
  '/staff/vaccinations',
  '/staff/messages',
];

export function isClinicalPath(pathname: string, role?: Role): boolean {
  if (pathname === '/staff') return Boolean(role && CLINICAL_HOME_ROLES.includes(role));
  return CLINICAL_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
