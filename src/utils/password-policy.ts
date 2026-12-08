/** Đồng bộ với backend (StrongPassword): 8-128 ký tự, có chữ hoa, chữ thường và chữ số. */
export const PASSWORD_POLICY_HINT = 'Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.';
export const PASSWORD_POLICY_MESSAGE =
  'Mật khẩu phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số';

export function checkPasswordPolicy(value: string): true | string {
  if (value.length < 8 || value.length > 128) return PASSWORD_POLICY_MESSAGE;
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value)) {
    return PASSWORD_POLICY_MESSAGE;
  }
  return true;
}
