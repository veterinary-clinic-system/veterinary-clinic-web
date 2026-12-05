import { describe, expect, it } from 'vitest';
import { normalizeNumericInputValue } from './numeric-input';

describe('normalizeNumericInputValue', () => {
  it('strips redundant leading zeros from integers while keeping 0 and empty string', () => {
    expect(normalizeNumericInputValue('')).toBe('');
    expect(normalizeNumericInputValue('0')).toBe('0');
    expect(normalizeNumericInputValue('00')).toBe('0');
    expect(normalizeNumericInputValue('000')).toBe('0');
    expect(normalizeNumericInputValue('05')).toBe('5');
    expect(normalizeNumericInputValue('007')).toBe('7');
    expect(normalizeNumericInputValue('01230')).toBe('1230');
    expect(normalizeNumericInputValue('50')).toBe('50');
  });

  it('preserves valid decimals and strips redundant leading zeros before decimal digits', () => {
    expect(normalizeNumericInputValue('0.5')).toBe('0.5');
    expect(normalizeNumericInputValue('0.05')).toBe('0.05');
    expect(normalizeNumericInputValue('0,5')).toBe('0,5');
    expect(normalizeNumericInputValue('00.5')).toBe('0.5');
    expect(normalizeNumericInputValue('05.25')).toBe('5.25');
    expect(normalizeNumericInputValue('-05')).toBe('-5');
    expect(normalizeNumericInputValue('-00')).toBe('-0');
    expect(normalizeNumericInputValue('-0.5')).toBe('-0.5');
    expect(normalizeNumericInputValue('-00.5')).toBe('-0.5');
  });
});
