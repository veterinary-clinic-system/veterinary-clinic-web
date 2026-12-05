import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appointmentsApi } from '@/api/appointments.api';
import { queueApi } from '@/api/queue.api';
import { ToastProvider } from '@/components/basic';
import { AppointmentStatus, Role } from '@/types/enums';
import { addVnDays, todayLocalIso } from '@/utils/format';
import { AppointmentsListPage } from './AppointmentsListPage';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'staff-1', phone: '0900000002', role: Role.RECEPTIONIST, branchId: 'branch-1' },
  }),
}));

vi.mock('@/api/branches.api', () => ({
  branchesApi: {
    list: vi.fn().mockResolvedValue([{ id: 'branch-1', branchName: 'Phòng khám thú y Quận 1' }]),
  },
}));

vi.mock('@/api/doctors.api', () => ({
  doctorsApi: {
    listPublic: vi.fn().mockResolvedValue([{ id: 'doc-1', fullName: 'BS. Hoàng Gia Huy' }]),
  },
}));

vi.mock('@/api/appointments.api', () => ({
  appointmentsApi: {
    list: vi.fn(),
    update: vi.fn(),
    markNoShow: vi.fn(),
  },
}));

vi.mock('@/api/queue.api', () => ({
  queueApi: {
    checkIn: vi.fn(),
  },
}));

const listAppointments = vi.mocked(appointmentsApi.list);
const checkInMock = vi.mocked(queueApi.checkIn);

function makeAppointment(id: string, petName: string, dateYmd: string) {
  return {
    id,
    doctorId: 'doc-1',
    doctor: { id: 'doc-1', fullName: 'BS. Hoàng Gia Huy' },
    branchId: 'branch-1',
    petId: `pet-${id}`,
    pet: {
      id: `pet-${id}`,
      name: petName,
      owner: { id: 'owner-1', fullName: 'Nguyễn Minh Anh', phone: '0911111111' },
    },
    serviceId: 'svc-1',
    service: { id: 'svc-1', item: { itemName: 'Khám tổng quát' } },
    startAt: `${dateYmd}T08:00:00+07:00`,
    endAt: `${dateYmd}T08:30:00+07:00`,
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
    paymentSummary: null,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <AppointmentsListPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('AppointmentsListPage off-date check-in dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    document.getElementById('modal-root')?.remove();
    vi.restoreAllMocks();
  });

  it('opens the VetCare CheckInDateMismatchDialog instead of window.confirm for off-date appointments', async () => {
    const today = todayLocalIso();
    const futureDate = addVnDays(today, 4);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    listAppointments.mockResolvedValue({
      data: [makeAppointment('appt-future', 'Luna', futureDate)],
      total: 1,
      page: 1,
      limit: 20,
    } as never);
    checkInMock.mockResolvedValue({ id: 'q-1', ticketNumber: 12 } as never);

    renderPage();

    const checkInBtn = await screen.findByRole('button', { name: 'Check-in' });
    fireEvent.click(checkInBtn);

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(checkInMock).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Check-in lịch hẹn khác ngày?')).toBeTruthy();
    expect(within(dialog).getByText('Đến sớm 4 ngày')).toBeTruthy();
    expect(within(dialog).getByText('Luna')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Giữ nguyên lịch' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(checkInMock).not.toHaveBeenCalled();

    fireEvent.click(checkInBtn);
    const reopened = screen.getByRole('dialog');
    fireEvent.click(within(reopened).getByRole('button', { name: 'Vẫn check-in hôm nay' }));

    await waitFor(() => {
      expect(checkInMock).toHaveBeenCalledWith({ appointmentId: 'appt-future' });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(await screen.findByText('Đã tiếp nhận — số thứ tự 12.')).toBeTruthy();
  });

  it('keeps the VetCare dialog open with an inline error alert when off-date check-in fails', async () => {
    const futureDate = addVnDays(todayLocalIso(), 2);
    listAppointments.mockResolvedValue({
      data: [makeAppointment('appt-fail', 'Milo', futureDate)],
      total: 1,
      page: 1,
      limit: 20,
    } as never);
    checkInMock.mockRejectedValue(
      new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {} as never,
        data: { message: 'Bé Milo đã có lượt chờ trong hôm nay.' },
      }),
    );

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Check-in' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vẫn check-in hôm nay' }));

    expect(
      await within(dialog).findByText('Bé Milo đã có lượt chờ trong hôm nay.'),
    ).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('checks in same-day appointments immediately without opening the off-date warning dialog', async () => {
    const today = todayLocalIso();
    const confirmSpy = vi.spyOn(window, 'confirm');

    listAppointments.mockResolvedValue({
      data: [makeAppointment('appt-today', 'Bông', today)],
      total: 1,
      page: 1,
      limit: 20,
    } as never);
    checkInMock.mockResolvedValue({ id: 'q-2', ticketNumber: 5 } as never);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Check-in' }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => {
      expect(checkInMock).toHaveBeenCalledWith({ appointmentId: 'appt-today' });
    });
  });
});
