import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { authApi, ChangePasswordCodeResult } from '@/api/auth.api';
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from '@/components/basic';
import { getErrorMessage } from '@/utils/errors';
import { PASSWORD_POLICY_HINT, checkPasswordPolicy } from '@/utils/password-policy';

interface PasswordValues {
  currentPassword: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
}

const RESEND_SECONDS = 60;

/**
 * Đổi mật khẩu khi đang đăng nhập: mật khẩu hiện tại + mã OTP gửi về email của tài khoản.
 * Dùng chung cho chủ nuôi và nhân viên.
 */
export function ChangePasswordCard() {
  const toast = useToast();
  const form = useForm<PasswordValues>();
  const [sent, setSent] = useState<ChangePasswordCodeResult | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const requestCode = useMutation({
    mutationFn: () => authApi.requestChangePasswordCode(),
    onSuccess: (result) => {
      setSent(result);
      setCooldown(RESEND_SECONDS);
    },
  });

  const change = useMutation({
    mutationFn: (values: PasswordValues) =>
      authApi.changePassword({
        currentPassword: values.currentPassword,
        code: values.code.trim(),
        newPassword: values.newPassword,
      }),
    onSuccess: () => {
      form.reset();
      setSent(null);
      setCooldown(0);
      toast.show('Đã đổi mật khẩu', 'success');
    },
  });

  return (
    <Card as="section">
      <CardHeader>
        <CardTitle as="h2">Đổi mật khẩu</CardTitle>
      </CardHeader>
      <CardBody>
        <form
          onSubmit={form.handleSubmit((values) => change.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Mật khẩu hiện tại"
            type="password"
            autoComplete="current-password"
            error={form.formState.errors.currentPassword?.message}
            {...form.register('currentPassword', { required: 'Vui lòng nhập mật khẩu hiện tại' })}
          />
          <Input
            label="Mật khẩu mới"
            type="password"
            autoComplete="new-password"
            hint={PASSWORD_POLICY_HINT}
            error={form.formState.errors.newPassword?.message}
            {...form.register('newPassword', {
              required: 'Vui lòng nhập mật khẩu mới',
              validate: checkPasswordPolicy,
            })}
          />
          <Input
            label="Nhập lại mật khẩu mới"
            type="password"
            autoComplete="new-password"
            error={form.formState.errors.confirmPassword?.message}
            {...form.register('confirmPassword', {
              validate: (value, all) => value === all.newPassword || 'Mật khẩu nhập lại không khớp',
            })}
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="Mã OTP gửi qua email"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                hint={
                  sent
                    ? `Đã gửi mã tới ${sent.maskedEmail}. Mã có hiệu lực 10 phút.`
                    : 'Bấm "Gửi mã" để nhận mã 6 số qua email của tài khoản.'
                }
                error={form.formState.errors.code?.message}
                {...form.register('code', {
                  required: 'Vui lòng nhập mã OTP',
                  pattern: { value: /^\s*\d{6}\s*$/, message: 'Mã OTP gồm 6 chữ số' },
                })}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="sm:mb-6"
              loading={requestCode.isPending}
              disabled={cooldown > 0}
              onClick={() => requestCode.mutate()}
            >
              {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : sent ? 'Gửi lại mã' : 'Gửi mã'}
            </Button>
          </div>

          {sent?.simulated && (
            <Alert tone="warning">
              Máy chủ đang ở chế độ thử nghiệm: mã chỉ được ghi vào log máy chủ, không gửi thật.
            </Alert>
          )}
          {requestCode.isError && (
            <Alert tone="danger">
              {getErrorMessage(requestCode.error, 'Không gửi được mã. Vui lòng thử lại.')}
            </Alert>
          )}
          {change.isError && (
            <Alert tone="danger">
              {getErrorMessage(change.error, 'Không đổi được mật khẩu.')}
            </Alert>
          )}
          <Button type="submit" loading={change.isPending}>
            Đổi mật khẩu
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
