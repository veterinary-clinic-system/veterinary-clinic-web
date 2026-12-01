import { describe, expect, it } from 'vitest';
import { normalizeCountInput, parseCountValue } from './stock-take';

describe('stock-take count helpers (FIX-17)', () => {
  it('normalizes leading zeros while preserving empty string and zero', () => {
    expect(normalizeCountInput('')).toBe('');
    expect(normalizeCountInput('0')).toBe('0');
    expect(normalizeCountInput('00')).toBe('0');
    expect(normalizeCountInput('05')).toBe('5');
    expect(normalizeCountInput('00120')).toBe('120');
  });

  it('parses non-negative integers and flags negative or decimal values as NaN', () => {
    expect(parseCountValue(undefined)).toBeNull();
    expect(parseCountValue('')).toBeNull();
    expect(parseCountValue('0')).toBe(0);
    expect(parseCountValue('15')).toBe(15);
    expect(Number.isNaN(parseCountValue('-3'))).toBe(true);
    expect(Number.isNaN(parseCountValue('2.5'))).toBe(true);
    expect(Number.isNaN(parseCountValue('abc'))).toBe(true);
  });
});
