import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppointmentStatus, Gender, ItemType, PriorityColor } from '@/types/enums';
import { Appointment } from '@/types/models';
import { CheckInDateMismatchDialog } from './CheckInDateMismatchDialog';

afterEach(() => {
  cleanup();
  document.getElementById('modal-root')?.remove();
});

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'appt-1',
    doctorId: 'doc-1',
    doctor: {
      id: 'doc-1',
      fullName: 'BS. Hoàng Gia Huy',
      avatarUrl: '',
      yearOfStart: 2019,
      specialization: [],
      branch: { id: 'branch-1', branchName: 'Phòng khám thú y Quận 1' },
    },
    branchId: 'branch-1',
    petId: 'pet-1',
    pet: {
      id: 'pet-1',
      petCode: 'PET-001',
      ownerId: 'owner-1',
      breedId: 'br-1',
      name: 'Luna',
      breed: { id: 'br-1', speciesId: 'sp-1', breedName: 'Golden Retriever' },
      owner: {
        id: 'owner-1',
        fullName: 'Nguyễn Minh Anh',
        phone: '0911111111',
        avatarUrl: '',
      },
      gender: Gender.FEMALE,
      birthDate: null,
      weight: null,
      color: null,
      microchipId: null,
      allergies: [],
      chronicConditions: [],
      notes: null,
      avatarUrl: '',
    },
    serviceId: 'svc-1',
    service: {
      id: 'svc-1',
      itemId: 'item-1',
      durationMinutes: 30,
      requiresSpecialization: null,
      active: true,
      item: {
        id: 'item-1',
        code: 'SVC-01',
        itemName: 'Khám tổng quát',
        imageUrl: '',
        describe: null,
        itemType: ItemType.SERVICE,
        unitPrice: 250000,
        active: true,
        categoryId: null,
      },
    },
    startAt: '2026-12-09T01:00:00.000Z', // 08:00 ngày 09/12/2026 theo giờ VN
    endAt: '2026-12-09T01:30:00.000Z',
    status: AppointmentStatus.CONFIRMED,
    priorityColor: PriorityColor.RED,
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
    ...overrides,
  };
}

describe('CheckInDateMismatchDialog', () => {
  it('displays scheduled vs today dates, early-arrival delta, pet/owner/doctor details, and fires confirm/cancel', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const appointment = makeAppointment();

    render(
      <CheckInDateMismatchDialog
        appointment={appointment}
        today={new Date('2026-12-05T03:00:00.000Z')}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('VetCare')).toBeTruthy();
    expect(within(dialog).getByText('Lễ tân · Tiếp nhận lệch ngày')).toBeTruthy();
    expect(within(dialog).getByText('Đến sớm 4 ngày')).toBeTruthy();
    expect(within(dialog).getByText('09/12/2026')).toBeTruthy();
    expect(within(dialog).getAllByText('05/12/2026').length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText(/Luna/)).toBeTruthy();
    expect(within(dialog).getByText(/Golden Retriever/)).toBeTruthy();
    expect(within(dialog).getByText(/Nguyễn Minh Anh/)).toBeTruthy();
    expect(within(dialog).getByText('0911111111')).toBeTruthy();
    expect(within(dialog).getByText('Khám tổng quát')).toBeTruthy();
    expect(within(dialog).getByText('BS. Hoàng Gia Huy')).toBeTruthy();
    expect(within(dialog).getByText('Đỏ - Cấp cứu')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Vẫn check-in hôm nay' }));
    expect(onConfirm).toHaveBeenCalledWith(appointment);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Giữ nguyên lịch' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows overdue delta for past appointments, masks deleted phones, and renders inline API errors', () => {
    const pastAppointment = makeAppointment({
      startAt: '2026-12-02T01:00:00.000Z',
      priorityColor: null,
      pet: {
        ...makeAppointment().pet!,
        owner: {
          id: 'owner-del',
          fullName: 'Khách cũ',
          phone: 'del-999999',
          avatarUrl: '',
        },
      },
    });

    render(
      <CheckInDateMismatchDialog
        appointment={pastAppointment}
        today={new Date('2026-12-05T03:00:00.000Z')}
        error="Bé Luna đang có lượt chờ mở trong hôm nay."
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Quá hẹn 3 ngày')).toBeTruthy();
    expect(within(dialog).getByText('Tài khoản đã xóa')).toBeTruthy();
    expect(within(dialog).queryByText('del-999999')).toBeNull();
    expect(within(dialog).getByText('Bé Luna đang có lượt chờ mở trong hôm nay.')).toBeTruthy();
  });
});
