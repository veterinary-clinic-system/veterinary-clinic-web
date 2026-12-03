import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ForbiddenState } from '@/components/basic';
import { useAuth } from '@/context/AuthContext';
import { Permission, Role, STAFF_ROLES } from '@/types/enums';
import { hasAnyPermission } from '@/utils/permissions';

export function RequireAuth({
  allow,
  permissions: requiredPermissions,
  forbiddenTitle,
  forbiddenDescription,
}: {
  allow?: Role[];
  permissions?: Permission[];
  forbiddenTitle?: string;
  forbiddenDescription?: string;
}) {
  const { user, permissions, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const roleDenied = Boolean(allow && !allow.includes(user.role));
  const permissionDenied = Boolean(
    requiredPermissions &&
      requiredPermissions.length > 0 &&
      !hasAnyPermission(user.role, permissions, requiredPermissions),
  );

  if (roleDenied || permissionDenied) {
    const isStaff = STAFF_ROLES.includes(user.role);
    const inStaffConsole = location.pathname.startsWith('/staff');

    if (isStaff !== inStaffConsole) {
      return <Navigate to={isStaff ? '/staff' : '/'} replace />;
    }

    return (
      <ForbiddenState
        title={forbiddenTitle}
        description={forbiddenDescription}
        backTo={isStaff ? '/staff' : '/'}
        backLabel={isStaff ? 'Về Tổng quan' : 'Về trang chủ'}
      />
    );
  }

  return <Outlet />;
}
