import { describe, expect, it } from 'vitest';
import {
  displayPetName,
  normalizePetName,
  PET_NAME_MAX_LENGTH,
  UNNAMED_PET_LABEL,
  validatePetName,
} from './pet-name';

describe('pet-name utilities (FIX-05)', () => {
  it('accepts Vietnamese letters (including NFD combining marks), digits, spaces, and safe punctuation', () => {
    const nfdVietnamese = 'Be\u0301 Mu\u031b\u0323c';
    expect(normalizePetName(nfdVietnamese)).toBe('Bé Mực');
    expect(validatePetName(nfdVietnamese)).toBeNull();
    expect(validatePetName('Bé Mực 2')).toBeNull();
    expect(validatePetName("Lucky's (Jr.) - 01")).toBeNull();
    expect(normalizePetName('   Bé   Mực   ')).toBe('Bé Mực');
  });

  it('rejects empty, whitespace-only, over-length, markup, and SQLi inputs', () => {
    expect(validatePetName('')).toBeTruthy();
    expect(validatePetName('     ')).toBeTruthy();
    expect(validatePetName('a'.repeat(PET_NAME_MAX_LENGTH + 1))).toBeTruthy();
    expect(validatePetName('<script>alert(1)</script>')).toBeTruthy();
    expect(validatePetName("Miu'; DROP TABLE pets;--")).toBeTruthy();
    expect(validatePetName("Miu' OR 1")).toBeTruthy();
    expect(validatePetName("Miu' SELECT name")).toBeTruthy();
    expect(validatePetName("Miu' UNION ALL")).toBeTruthy();
    expect(validatePetName('---')).toBeTruthy();
  });

  it('displays safe fallback label for blank legacy names', () => {
    expect(displayPetName('Bông')).toBe('Bông');
    expect(displayPetName('   ')).toBe(UNNAMED_PET_LABEL);
    expect(displayPetName(null)).toBe(UNNAMED_PET_LABEL);
    expect(displayPetName(undefined)).toBe(UNNAMED_PET_LABEL);
  });
});
