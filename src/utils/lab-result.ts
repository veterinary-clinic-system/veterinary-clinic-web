/**
 * Trả về nội dung kết quả xét nghiệm dạng chữ khi có ý nghĩa,
 * lọc chuỗi trống và sentinel JSON rỗng (`{}`, `[]`, `{ }`, `[ ]`, ...).
 */
export function getMeaningfulLabResultText(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  const compact = trimmed.replace(/\s+/g, '');
  if (compact === '{}' || compact === '[]') return null;
  return trimmed;
}
