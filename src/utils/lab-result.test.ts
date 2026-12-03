import { describe, expect, it } from 'vitest';
import { getMeaningfulLabResultText } from './lab-result';

describe('getMeaningfulLabResultText', () => {
  it('lọc chuỗi rỗng và sentinel JSON rỗng kể cả khi có khoảng trắng bên trong', () => {
    expect(getMeaningfulLabResultText(null)).toBeNull();
    expect(getMeaningfulLabResultText(undefined)).toBeNull();
    expect(getMeaningfulLabResultText('')).toBeNull();
    expect(getMeaningfulLabResultText('   ')).toBeNull();
    expect(getMeaningfulLabResultText('{}')).toBeNull();
    expect(getMeaningfulLabResultText('[]')).toBeNull();
    expect(getMeaningfulLabResultText('{ }')).toBeNull();
    expect(getMeaningfulLabResultText('[ ]')).toBeNull();
    expect(getMeaningfulLabResultText(' { \n\t } ')).toBeNull();
    expect(getMeaningfulLabResultText('[\r\n  \t ]')).toBeNull();
  });

  it('giữ nguyên kết quả thực đã cắt khoảng trắng đầu cuối', () => {
    expect(getMeaningfulLabResultText('  Âm tính Parvo  ')).toBe('Âm tính Parvo');
    expect(getMeaningfulLabResultText('{ "WBC": 10.2 }')).toBe('{ "WBC": 10.2 }');
    expect(getMeaningfulLabResultText('[1, 2]')).toBe('[1, 2]');
  });
});
