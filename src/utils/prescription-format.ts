/**
 * Hiển thị 1 dòng đơn thuốc có nhãn rõ ràng, tránh in các con số trần khó phân biệt
 * (tổng số lượng / liều mỗi lần / số lần mỗi ngày).
 *  vd. "SL: 4 ml · Liều/lần: 4 ml · 4 lần/ngày · 1 ngày · Uống"
 */
export function describeDose(dosage: string | null | undefined, unit?: string | null): string | null {
  const value = (dosage ?? '').trim();
  if (!value) return null;
  // Liều chỉ là số -> gắn đơn vị thuốc cho dễ đọc.
  if (/^\d+([.,]\d+)?$/.test(value) && unit) return `${value} ${unit}`;
  return value;
}

export function describeFrequency(frequency: string | null | undefined): string | null {
  const value = (frequency ?? '').trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) return `${value} lần/ngày`;
  return value;
}

export function prescriptionLineParts(item: {
  quantity: number;
  dosage: string | null;
  frequency: string | null;
  durationDays: number;
  unit?: string | null;
}): string[] {
  const parts: string[] = [];
  parts.push(`SL: ${item.quantity}${item.unit ? ` ${item.unit}` : ''}`);
  const dose = describeDose(item.dosage, item.unit);
  if (dose) parts.push(`Liều/lần: ${dose}`);
  const freq = describeFrequency(item.frequency);
  if (freq) parts.push(freq);
  if (item.durationDays > 0) parts.push(`${item.durationDays} ngày`);
  return parts;
}
