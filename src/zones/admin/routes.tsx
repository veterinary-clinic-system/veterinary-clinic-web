import { lazy } from 'react';
import { Route } from 'react-router-dom';
import { RequireAuth } from '@/routes/RequireAuth';
import { Permission } from '@/types/enums';
import {
  COUNTER_ROLES,
  MANAGEMENT_ROLES,
  SYSTEM_ROLES,
  WAREHOUSE_ROLES,
} from '@/types/permission-groups';

const PosPage = lazy(() => import('./pages/PosPage').then((m) => ({ default: m.PosPage })));
const BillingListPage = lazy(() =>
  import('./pages/BillingListPage').then((m) => ({ default: m.BillingListPage })),
);
const InvoiceDetailPage = lazy(() =>
  import('./pages/InvoiceDetailPage').then((m) => ({ default: m.InvoiceDetailPage })),
);
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })),
);
const InventoryAlertsPage = lazy(() =>
  import('./pages/InventoryAlertsPage').then((m) => ({ default: m.InventoryAlertsPage })),
);
const CatalogAdminPage = lazy(() =>
  import('./pages/CatalogAdminPage').then((m) => ({ default: m.CatalogAdminPage })),
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const ProductsPage = lazy(() =>
  import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage })),
);
const CategoriesPage = lazy(() =>
  import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
);
const SuppliersPage = lazy(() =>
  import('./pages/SuppliersPage').then((m) => ({ default: m.SuppliersPage })),
);
const PurchaseOrdersPage = lazy(() =>
  import('./pages/PurchaseOrdersPage').then((m) => ({ default: m.PurchaseOrdersPage })),
);
const GoodsReceiptPage = lazy(() =>
  import('./pages/GoodsReceiptPage').then((m) => ({ default: m.GoodsReceiptPage })),
);
const StockTakePage = lazy(() =>
  import('./pages/StockTakePage').then((m) => ({ default: m.StockTakePage })),
);
const PharmacyPage = lazy(() =>
  import('./pages/PharmacyPage').then((m) => ({ default: m.PharmacyPage })),
);
const EmployeesPage = lazy(() =>
  import('./pages/EmployeesPage').then((m) => ({ default: m.EmployeesPage })),
);
const BranchesAdminPage = lazy(() =>
  import('./pages/BranchesAdminPage').then((m) => ({ default: m.BranchesAdminPage })),
);
const UsersAdminPage = lazy(() =>
  import('./pages/UsersAdminPage').then((m) => ({ default: m.UsersAdminPage })),
);
const RolePermissionsPage = lazy(() =>
  import('./pages/RolePermissionsPage').then((m) => ({ default: m.RolePermissionsPage })),
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
);

export function adminRoutes() {
  return [
    
    <Route
      key="pos"
      element={<RequireAuth allow={COUNTER_ROLES} permissions={[Permission.POS_SELL]} />}
    >
      <Route path="/staff/pos" element={<PosPage />} />
    </Route>,

    <Route
      key="billing"
      element={<RequireAuth allow={COUNTER_ROLES} permissions={[Permission.INVOICE_VIEW]} />}
    >
      <Route path="/staff/billing" element={<BillingListPage />} />
      <Route path="/staff/billing/:id" element={<InvoiceDetailPage />} />
    </Route>,

    <Route
      key="warehouse"
      element={<RequireAuth allow={WAREHOUSE_ROLES} permissions={[Permission.INVENTORY_VIEW]} />}
    >
      <Route path="/staff/inventory" element={<InventoryPage />} />
      <Route path="/staff/inventory/alerts" element={<InventoryAlertsPage />} />
      <Route path="/staff/suppliers" element={<SuppliersPage />} />
      <Route path="/staff/purchase-orders" element={<PurchaseOrdersPage />} />
      <Route path="/staff/goods-receipts" element={<GoodsReceiptPage />} />
      <Route path="/staff/stock-takes" element={<StockTakePage />} />
    </Route>,

    <Route
      key="warehouse-catalog"
      element={<RequireAuth allow={WAREHOUSE_ROLES} permissions={[Permission.CATALOG_VIEW]} />}
    >
      <Route path="/staff/products" element={<ProductsPage />} />
      <Route path="/staff/categories" element={<CategoriesPage />} />
    </Route>,

    <Route
      key="warehouse-pharmacy"
      element={
        <RequireAuth
          allow={WAREHOUSE_ROLES}
          permissions={[Permission.PRESCRIPTION_DISPENSE, Permission.PRESCRIPTION_VIEW]}
        />
      }
    >
      <Route path="/staff/pharmacy" element={<PharmacyPage />} />
    </Route>,

    <Route
      key="manage-catalog"
      element={<RequireAuth allow={MANAGEMENT_ROLES} permissions={[Permission.CATALOG_MANAGE]} />}
    >
      <Route path="/staff/catalog" element={<CatalogAdminPage />} />
    </Route>,

    <Route
      key="manage-reports"
      element={<RequireAuth allow={MANAGEMENT_ROLES} permissions={[Permission.REPORT_VIEW]} />}
    >
      <Route path="/staff/reports" element={<ReportsPage />} />
    </Route>,

    <Route
      key="manage-employees"
      element={
        <RequireAuth allow={MANAGEMENT_ROLES} permissions={[Permission.EMPLOYEE_MANAGE]} />
      }
    >
      <Route path="/staff/employees" element={<EmployeesPage />} />
    </Route>,

    <Route
      key="admin-branches"
      element={<RequireAuth allow={SYSTEM_ROLES} permissions={[Permission.BRANCH_MANAGE]} />}
    >
      <Route path="/staff/branches" element={<BranchesAdminPage />} />
    </Route>,

    <Route
      key="admin-users"
      element={<RequireAuth allow={SYSTEM_ROLES} permissions={[Permission.EMPLOYEE_MANAGE]} />}
    >
      <Route path="/staff/users" element={<UsersAdminPage />} />
    </Route>,

    <Route
      key="admin-permissions"
      element={<RequireAuth allow={SYSTEM_ROLES} permissions={[Permission.ROLE_MANAGE]} />}
    >
      <Route path="/staff/permissions" element={<RolePermissionsPage />} />
    </Route>,

    <Route
      key="admin-audit"
      element={<RequireAuth allow={SYSTEM_ROLES} permissions={[Permission.AUDIT_VIEW]} />}
    >
      <Route path="/staff/audit-logs" element={<AuditLogsPage />} />
    </Route>,
  ];
}
