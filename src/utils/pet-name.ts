export const PET_NAME_MAX_LENGTH = 60;
export const UNNAMED_PET_LABEL = 'Thú cưng chưa đặt tên';

const FORBIDDEN_MARKUP_OR_SQL_PATTERN =
  /(?:--|[<>;=]|\/\*|\*\/|'\s*(?:or|and|union|select|drop|delete|insert|update)\b)/i;
const ALLOWED_PET_NAME_CHARS = /^[\p{L}\p{M}\p{N} .'\-()]+$/u;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** Chuẩn hóa tên thú cưng: chuẩn hóa Unicode NFC, bỏ khoảng trắng đầu/cuối và gộp khoảng trắng thừa. */
export function normalizePetName(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/**
 * Kiểm tra hợp lệ tên thú cưng dùng chung cho mọi form tạo/cập nhật.
 * Khớp với `is-valid-pet-name.validator.ts` phía backend.
 * Trả về chuỗi lỗi tiếng Việt nếu không hợp lệ, hoặc `null` nếu hợp lệ.
 */
export function validatePetName(raw: string): string | null {
  const normalized = normalizePetName(raw);
  if (!normalized) {
    return 'Vui lòng nhập tên thú cưng.';
  }
  if (normalized.length > PET_NAME_MAX_LENGTH) {
    return `Tên thú cưng tối đa ${PET_NAME_MAX_LENGTH} ký tự.`;
  }
  if (FORBIDDEN_MARKUP_OR_SQL_PATTERN.test(normalized)) {
    return 'Tên thú cưng không được chứa ký tự đặc biệt hoặc chuỗi không hợp lệ (<, >, ;, =, --, /*).';
  }
  if (!ALLOWED_PET_NAME_CHARS.test(normalized)) {
    return "Tên thú cưng chỉ được chứa chữ cái, số, khoảng trắng và các dấu - . ' ( ).";
  }
  if (!HAS_LETTER_OR_DIGIT.test(normalized)) {
    return 'Tên thú cưng phải có ít nhất một chữ cái hoặc chữ số.';
  }
  return null;
}

/** Hiển thị tên an toàn cho dữ liệu cũ bị trống hoặc toàn khoảng trắng. */
export function displayPetName(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : UNNAMED_PET_LABEL;
}
