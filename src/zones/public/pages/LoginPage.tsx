import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { isAxiosError } from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { tokenStore } from '@/api/token-store';
import { Alert, Button, Input } from '@/components/basic';
import { useAuth } from '@/context/AuthContext';
import { STAFF_ROLES } from '@/types/enums';
import { getErrorMessage } from '@/utils/errors';
import { decodeAccessToken } from '@/utils/jwt';
import { AuthCard } from '../components/AuthCard';

interface LoginFormValues {
  phone: string;
  password: string;
}

interface LocationState {
  from?: { pathname: string; search?: string };
  passwordReset?: boolean;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>();

  const from = (location.state as LocationState | null)?.from;
  const passwordReset = !!(location.state as LocationState | null)?.passwordReset;

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values.phone.trim(), values.password);
      const accessToken = tokenStore.getAccessToken();
      const payload = accessToken ? decodeAccessToken(accessToken) : null;
      const isStaff = !!payload && STAFF_ROLES.includes(payload.role);
      const roleHome = isStaff ? '/staff' : '/my/pets';

      const target = from && !isStaff ? `${from.pathname}${from.search ?? ''}` : roleHome;
      navigate(target, { replace: true });
    } catch (error) {
      // Backend trả thông điệp tiếng Anh cho 401 — hiện câu tiếng Việt thay vào đó.
      setServerError(
        isAxiosError(error) && error.response?.status === 401
          ? 'Số điện thoại hoặc mật khẩu không đúng.'
          : getErrorMessage(error, 'Số điện thoại hoặc mật khẩu không đúng.'),
      );
    }
  };

  return (
    <AuthCard
      title="Đăng nhập"
      description="Theo dõi hồ sơ thú cưng, lịch hẹn và đơn thuốc của bạn."
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Đăng ký
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Số điện thoại"
          type="tel"
          autoComplete="tel"
          autoFocus
          error={errors.phone?.message}
          {...register('phone', { required: 'Vui lòng nhập số điện thoại' })}
        />

        <Input
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', { required: 'Vui lòng nhập mật khẩu' })}
        />
        <p className="-mt-2 text-right text-sm">
          <Link to="/forgot-password" className="font-medium text-primary hover:underline">
            Quên mật khẩu?
          </Link>
        </p>

        {passwordReset && !serverError && (
          <Alert tone="success">Đã đặt mật khẩu mới. Đăng nhập bằng số điện thoại và mật khẩu mới.</Alert>
        )}
        {serverError && <Alert tone="danger">{serverError}</Alert>}

        <Button type="submit" fullWidth size="lg" loading={isSubmitting}>
          Đăng nhập
        </Button>
      </form>

      <p className="mt-5 border-t border-border pt-5 text-sm text-muted">
        Bạn không cần tài khoản để đặt lịch khám.{' '}
        <Link to="/booking" className="font-medium text-primary hover:underline">
          Đặt lịch ngay
        </Link>
      </p>
    </AuthCard>
  );
}
