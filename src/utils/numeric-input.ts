import type { ChangeEvent } from 'react';

/**
 * Loại bỏ các số 0 đứng đầu dư thừa khi người dùng nhập vào ô số:
 * - "05" -> "5", "007" -> "7", "00" -> "0", "00.5" -> "0.5", "-05" -> "-5"
 * - Giữ nguyên "", "0", "0.5", "0.05", "0,5", "10", "100".
 */
export function normalizeNumericInputValue(raw: string): string {
  if (raw === '') return '';
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const normalized = unsigned.replace(/^0+(?=\d)/, '');
  return negative ? `-${normalized}` : normalized;
}

/**
 * Chuẩn hóa trực tiếp giá trị trên thẻ <input type="number"> ngay trong sự kiện onChange
 * (kể cả khi state React giữ nguyên "0" khi người dùng gõ "00", DOM vẫn bỏ số 0 dư ngay lập tức).
 */
export function normalizeNumericInputEvent(event: ChangeEvent<HTMLInputElement>): string {
  const normalized = normalizeNumericInputValue(event.currentTarget.value);
  if (normalized !== event.currentTarget.value) {
    event.currentTarget.value = normalized;
  }
  return normalized;
}
