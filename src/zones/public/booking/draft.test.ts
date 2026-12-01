import { beforeEach, describe, expect, it } from 'vitest';
import {
  BOOKING_DRAFT_TTL_MS,
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
} from './draft';
import { createEmptyNewPet } from './types';

describe('booking sessionStorage draft (FIX-13)', () => {
  beforeEach(() => {
    clearBookingDraft();
  });

  it('saves, loads, and clears booking draft with only completed media items', () => {
    saveBookingDraft({
      step: 3,
      branchId: 'branch-1',
      serviceId: 'service-1',
      doctorId: 'doc-1',
      weekOf: '2026-12-05',
      selectedSlot: null,
      phone: '0901234567',
      ownerFullName: 'Nguyễn A',
      email: '',
      petMode: 'new',
      petId: '',
      newPet: createEmptyNewPet(),
      commonSymptoms: [],
      otherSymptoms: 'Ho nhẹ',
      photoItems: [
        { id: '1', name: 'done.jpg', status: 'done', url: 'https://cdn/done.jpg' },
        { id: '2', name: 'pending.jpg', status: 'uploading' },
      ],
      videoItems: [],
      paymentOption: 'SEPAY_QR',
    });

    const loaded = loadBookingDraft();
    expect(loaded?.step).toBe(3);
    expect(loaded?.branchId).toBe('branch-1');
    expect(loaded?.doctorId).toBe('doc-1');
    expect(loaded?.photoItems).toHaveLength(1);
    expect(loaded?.photoItems[0].url).toBe('https://cdn/done.jpg');

    clearBookingDraft();
    expect(loadBookingDraft()).toBeNull();
  });

  it('expires drafts older than 30 minutes', () => {
    saveBookingDraft({
      step: 3,
      branchId: 'branch-1',
      serviceId: 'service-1',
      doctorId: null,
      weekOf: '2026-12-05',
      selectedSlot: null,
      phone: '',
      ownerFullName: '',
      email: '',
      petMode: 'existing',
      petId: '',
      newPet: createEmptyNewPet(),
      commonSymptoms: [],
      otherSymptoms: '',
      photoItems: [],
      videoItems: [],
      paymentOption: 'AT_CLINIC',
    });

    const expired = loadBookingDraft(Date.now() + BOOKING_DRAFT_TTL_MS + 1000);
    expect(expired).toBeNull();
  });
});
