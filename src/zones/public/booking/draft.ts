import { CommonSymptom } from '@/types/enums';
import { NewPetFormState, PetMode, PhotoItem, SelectedSlot, Step } from './types';

export const BOOKING_DRAFT_STORAGE_KEY = 'vetcare:booking-draft:v1';
export const BOOKING_DRAFT_TTL_MS = 30 * 60 * 1000;

export interface BookingDraft {
  step: Step;
  branchId: string;
  serviceId: string;
  doctorId: string | null;
  weekOf: string;
  selectedSlot: SelectedSlot | null;
  phone: string;
  ownerFullName: string;
  email: string;
  petMode: PetMode;
  petId: string;
  newPet: NewPetFormState;
  commonSymptoms: CommonSymptom[];
  otherSymptoms: string;
  photoItems: PhotoItem[];
  videoItems: PhotoItem[];
  paymentOption: 'AT_CLINIC' | 'SEPAY_QR';
  savedAt: number;
}

export function saveBookingDraft(draft: Omit<BookingDraft, 'savedAt'>): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const payload: BookingDraft = {
      ...draft,
      photoItems: draft.photoItems.filter((item) => item.status === 'done' && item.url),
      videoItems: draft.videoItems.filter((item) => item.status === 'done' && item.url),
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(BOOKING_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

export function loadBookingDraft(now: number = Date.now()): BookingDraft | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(BOOKING_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BookingDraft> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.savedAt !== 'number') {
      clearBookingDraft();
      return null;
    }
    if (now - parsed.savedAt > BOOKING_DRAFT_TTL_MS || now < parsed.savedAt - 60_000) {
      clearBookingDraft();
      return null;
    }
    return parsed as BookingDraft;
  } catch {
    clearBookingDraft();
    return null;
  }
}

export function clearBookingDraft(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.removeItem(BOOKING_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
