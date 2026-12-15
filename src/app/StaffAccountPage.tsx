import { ChangePasswordCard } from '@/components/ChangePasswordCard';
import { PageHeader } from '@/components/basic';

/** Tài khoản nhân viên: đổi mật khẩu bằng mật khẩu hiện tại + OTP email. */
export function StaffAccountPage() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader
        title="Tài khoản của tôi"
        description="Đổi mật khẩu đăng nhập. Mã OTP được gửi tới email của tài khoản."
      />
      <ChangePasswordCard />
    </div>
  );
}
