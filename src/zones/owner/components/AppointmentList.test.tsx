import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AppointmentStatus,
  InvoiceStatus,
  PaymentMethod,
  PriorityColor,
  PRIORITY_COLOR_LABEL_VI,
} from '@/types/enums';
import { Appointment } from '@/types/models';
import { AppointmentList } from './AppointmentList';

afterEach(cleanup);

function makeAppointment(patch: Partial<Appointment> = {}): Appointment {
  return {
    id: 'appt-1',
    doctorId: '',
    branchId: 'branch-1',
    petId: 'pet-1',
    serviceId: 'svc-1',
    startAt: '2026-12-05T02:00:00.000Z',
    endAt: '2026-12-05T02:30:00.000Z',
    status: AppointmentStatus.CONFIRMED,
    priorityColor: null,
    photoUrls: [],
    videoUrls: [],
    commonSymptoms: [],
    otherSymptoms: null,
    address: null,
    notes: null,
    parentAppointmentId: null,
    cancelledByUserId: null,
    cancelledAt: null,
    cancelReason: null,
    pet: {
      id: 'pet-1',
      petCode: 'PET-001',
      ownerId: 'owner-1',
      name: '   ',
      breedId: 'breed-1',
      gender: 'MALE' as never,
      weight: null,
      birthDate: null,
      color: null,
      microchipId: null,
      avatarUrl: '',
      allergies: [],
      chronicConditions: [],
      notes: null,
    },
    branch: {
      id: 'branch-1',
      branchName: 'Chi nhánh Quận 1',
      address: '123 Lê Lợi',
      phone: '0901234567',
      description: null,
      openingHours: [],
      active: true,
    },
    paymentSummary: {
      invoiceId: 'inv-1',
      invoiceCode: 'INV-001',
      status: InvoiceStatus.PAID,
      paymentMethod: PaymentMethod.QR,
      paymentMethods: [PaymentMethod.QR],
      totalAmount: 250000,
      paidAmount: 250000,
      remainingAmount: 0,
      paid: true,
      paidAt: '2026-12-05T01:00:00.000Z',
    },
    ...patch,
  };
}

describe('AppointmentList (FIX-05, FIX-07, FIX-11) & PriorityColor order (FIX-15)', () => {
  it('shows clean fallback text without stethoscope icon when doctor is unassigned, and shows paymentSummary badge', () => {
    const { container } = render(
      <MemoryRouter>
        <AppointmentList
          appointments={[makeAppointment({ doctor: undefined })]}
          isLoading={false}
          emptyTitle="Trống"
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Thú cưng chưa đặt tên')).toBeTruthy();
    expect(screen.getByText('Chưa chỉ định bác sĩ')).toBeTruthy();
    expect(screen.getByText('Đã thanh toán')).toBeTruthy();
    expect(screen.getByText('Quét mã QR')).toBeTruthy();
    // Only paw, building, and chevron-right SVGs — no dangling stethoscope icon.
    expect(container.querySelectorAll('dl svg').length).toBe(2);
  });

  it('orders PriorityColor RED > ORANGE > YELLOW > BLUE > GREEN with swapped Vietnamese labels', () => {
    expect(Object.values(PriorityColor)).toEqual([
      PriorityColor.RED,
      PriorityColor.ORANGE,
      PriorityColor.YELLOW,
      PriorityColor.BLUE,
      PriorityColor.GREEN,
    ]);
    expect(PRIORITY_COLOR_LABEL_VI[PriorityColor.BLUE]).toBe('Xanh dương - Nhẹ');
    expect(PRIORITY_COLOR_LABEL_VI[PriorityColor.GREEN]).toBe('Xanh lá - Định kỳ');
  });
});
