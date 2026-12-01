import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppointmentStatus, InvoiceStatus, Permission, Role } from '@/types/enums';
import { AppointmentDetailPage } from './AppointmentDetailPage';

const useAuthMock = vi.fn();
const getAppointmentMock = vi.fn();
const getPrescreeningMock = vi.fn();
const getByAppointmentMock = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('@/api/appointments.api', () => ({
  appointmentsApi: {
    getOne: (...args: unknown[]) => getAppointmentMock(...args),
    update: vi.fn(),
    cancel: vi.fn(),
    markNoShow: vi.fn(),
  },
}));

vi.mock('@/api/prescreening.api', () => ({
  prescreeningApi: {
    getForAppointment: (...args: unknown[]) => getPrescreeningMock(...args),
    rerun: vi.fn(),
  },
}));

vi.mock('@/api/billing.api', () => ({
  billingApi: {
    getByAppointment: (...args: unknown[]) => getByAppointmentMock(...args),
    generate: vi.fn(),
  },
}));

const BASE_APPOINTMENT = {
  id: 'appt-1',
  petId: 'pet-1',
  pet: { id: 'pet-1', name: 'Bé Bông' },
  owner: { id: 'owner-1', fullName: 'Nguyễn Văn A', phone: '0901234567' },
  branch: { id: 'b-1', branchName: 'Chi nhánh Q1' },
  doctor: { id: 'doc-1', fullName: 'BS. Minh' },
  service: { id: 'svc-1', item: { itemName: 'Khám tổng quát' } },
  status: AppointmentStatus.CONFIRMED,
  startAt: '2026-12-02T02:00:00.000Z',
  endAt: '2026-12-02T02:30:00.000Z',
  priorityColor: null,
  commonSymptoms: [],
  otherSymptoms: null,
  photoUrls: [],
  videoUrls: [],
  notes: null,
  cancelledAt: null,
  cancelReason: null,
  cancelledBy: null,
  paymentSummary: {
    invoiceId: 'inv-1',
    invoiceCode: 'INV-001',
    status: InvoiceStatus.PENDING,
    paid: false,
    totalAmount: 200000,
    paidAmount: 0,
    paymentMethod: null,
    paymentMethods: [],
  },
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/appointments/appt-1']}>
        <Routes>
          <Route path="/staff/appointments/:id" element={<AppointmentDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useAuthMock.mockReset();
  getAppointmentMock.mockReset();
  getPrescreeningMock.mockReset();
  getByAppointmentMock.mockReset();
  getPrescreeningMock.mockResolvedValue(null);
});

afterEach(cleanup);

describe('Clinical AppointmentDetailPage billing RBAC (FIX-16)', () => {
  it('hides /staff/billing links for DOCTOR and shows plain invoice status instead', async () => {
    useAuthMock.mockReturnValue({
      user: { sub: 'doc-1', role: Role.DOCTOR },
      permissions: undefined,
      isLoading: false,
    });
    getAppointmentMock.mockResolvedValue(BASE_APPOINTMENT);
    getByAppointmentMock.mockResolvedValue({
      id: 'inv-1',
      invoiceCode: 'INV-001',
      paid: false,
    });

    renderPage();

    expect(await screen.findByText(/\(chưa thanh toán\)/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Xem hóa đơn|INV-001/i })).toBeNull();
  });

  it('allows MANAGER with INVOICE_CREATE to generate invoice when missing and open billing links when present', async () => {
    useAuthMock.mockReturnValue({
      user: { sub: 'mgr-1', role: Role.MANAGER },
      permissions: undefined,
      isLoading: false,
    });
    getAppointmentMock.mockResolvedValue({ ...BASE_APPOINTMENT, paymentSummary: null });
    getByAppointmentMock.mockResolvedValue(null);

    const { unmount } = renderPage();

    expect(await screen.findByRole('button', { name: 'Tạo hóa đơn' })).toBeTruthy();
    unmount();

    getAppointmentMock.mockResolvedValue(BASE_APPOINTMENT);
    getByAppointmentMock.mockResolvedValue({
      id: 'inv-1',
      invoiceCode: 'INV-001',
      paid: false,
    });
    renderPage();

    const invoiceLink = await screen.findByRole('link', { name: /Xem hóa đơn/i });
    expect(invoiceLink.getAttribute('href')).toBe('/staff/billing/inv-1');
  });

  it('skips invoice fetch and hides billing link when RECEPTIONIST lacks INVOICE_VIEW', async () => {
    useAuthMock.mockReturnValue({
      user: { sub: 'rec-1', role: Role.RECEPTIONIST },
      permissions: [Permission.APPOINTMENT_VIEW],
      isLoading: false,
    });
    getAppointmentMock.mockResolvedValue(BASE_APPOINTMENT);

    renderPage();

    expect(await screen.findByText('Bạn không có quyền truy cập thông tin hóa đơn.')).toBeTruthy();
    await waitFor(() => {
      expect(getByAppointmentMock).not.toHaveBeenCalled();
    });
    expect(screen.queryByRole('link', { name: /Xem hóa đơn|INV-001/i })).toBeNull();
  });
});
