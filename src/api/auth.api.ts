import { apiClient } from './client';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export const authApi = {
  login: (phone: string, password: string) =>
    apiClient.post<TokenPair>('/auth/login', { phone, password }).then((r) => r.data),

  registerPetOwner: (payload: { phone: string; password: string; fullName: string; email: string }) =>
    apiClient.post<TokenPair>('/auth/register', payload).then((r) => r.data),

  refresh: (refreshToken: string) =>
    apiClient.post<TokenPair>('/auth/refresh', { refreshToken }).then((r) => r.data),

  logout: (refreshToken: string) => apiClient.post('/auth/logout', { refreshToken }),

  /**
   * Gửi OTP khôi phục tới email của tài khoản. `phone` nhận SĐT hoặc email; trả cùng một
   * kết quả dù tài khoản có tồn tại hay không.
   */
  forgotPassword: (phone: string) =>
    apiClient
      .post<ForgotPasswordResult>('/auth/password/forgot', { phone })
      .then((r) => r.data),

  resetPassword: (payload: { phone: string; code: string; newPassword: string }) =>
    apiClient.post('/auth/password/reset', payload),

  /** Đổi mật khẩu khi đang đăng nhập - bước 1: gửi OTP tới email của tài khoản. */
  requestChangePasswordCode: () =>
    apiClient
      .post<ChangePasswordCodeResult>('/auth/password/change/request')
      .then((r) => r.data),

  /** Bước 2: mật khẩu hiện tại + OTP email + mật khẩu mới. */
  changePassword: (payload: { currentPassword: string; code: string; newPassword: string }) =>
    apiClient.post('/auth/password/change', payload),
};

export interface ChangePasswordCodeResult {
  sent: true;
  simulated: boolean;
  expiresInSeconds: number;
  /** Email đã che bớt, vd. bi***@example.com. */
  maskedEmail: string;
}

export interface ForgotPasswordResult {
  sent: true;
  /** Máy chủ dev (NOTIFICATION_PROVIDER=log): mã chỉ nằm trong log, không tới tay khách. */
  simulated: boolean;
  expiresInSeconds: number;
}
