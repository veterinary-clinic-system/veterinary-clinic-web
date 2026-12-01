import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppointmentStatus, InvoiceStatus, PaymentStatus } from '@/types/enums';
import { MyAppointmentDetailPage } from './MyAppointmentDetailPage';

const getOneMock = vi.fn();
const createQrForOwnerMock = vi.fn();
const publicTicketMock = vi.fn();

vi.mock('@/api/appointments.api', () => ({
  appointmentsApi: {
    getOne: (...args: unknown[]) => getOneMock(...args),
  },
}));

vi.mock('@/api/billing.api', () => ({
  sepayApi: {
    createQrForOwner: (...args: unknown[]) => createQrForOwnerMock(...args),
    publicTicket: (...args: unknown[]) => publicTicketMock(...args),
  },
  formatBankDisplay: (code: string, name?: string) => (name ? `${name} (${code})` : code),
}));

vi.mock('@/components/messaging/MessageDoctorButton', () => ({
  MessageDoctorButton: () => null,
}));

vi.mock('../components/CancelAppointmentDialog', () => ({
  CancelAppointmentDialog: () => null,
}));

function renderDetail(id = 'appt-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/my/appointments/${id}`]}>
        <Routes>
          <Route path="/my/appointments/:id" element={<MyAppointmentDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { invalidateSpy };
}

const BASE_APPOINTMENT = {
  id: 'appt-1',
  petId: 'pet-1',
  pet: { id: 'pet-1', name: 'Bé Mực' },
  branch: { id: 'b-1', branchName: 'Chi nhánh Q1', address: '123 Lê Lợi', phone: '0901234567' },
  doctor: { id: 'doc-1', fullName: 'BS. Lan' },
  doctorId: 'doc-1',
  service: { id: 'svc-1', item: { itemName: 'Khám tổng quát', unitPrice: 200000 } },
  status: AppointmentStatus.CONFIRMED,
  startAt: '2026-12-02T02:00:00.000Z',
  endAt: '2026-12-02T02:30:00.000Z',
  priorityColor: null,
  commonSymptoms: [],
  otherSymptoms: null,
  photoUrls: [],
  videoUrls: [],
  cancelledAt: null,
  cancelReason: null,
  cancelledBy: null,
};

beforeEach(() => {
  getOneMock.mockReset();
  createQrForOwnerMock.mockReset();
  publicTicketMock.mockReset();
});

afterEach(cleanup);

describe('MyAppointmentDetailPage owner VietQR payment (FIX-11)', () => {
  it('mounts InvoicePayButton for unpaid active appointments and invalidates appointments + pet health record when paid', async () => {
    getOneMock.mockResolvedValue({
      ...BASE_APPOINTMENT,
      paymentSummary: {
        invoiceId: 'inv-1',
        invoiceCode: 'INV-001',
        status: InvoiceStatus.PENDING,
        paid: false,
        totalAmount: 200000,
        paidAmount: 0,
        remainingAmount: 200000,
        paymentMethod: null,
        paymentMethods: [],
      },
    });
    createQrForOwnerMock.mockResolvedValue({
      paymentId: 'pay-1',
      invoiceId: 'inv-1',
      invoiceCode: 'INV-001',
      amount: 200000,
      qrImageUrl: 'https://img.example.com/qr.png',
      transferContent: 'VETCARE INV001',
      accountNumber: '090123456789',
      bankCode: 'MB',
      bankName: 'MB Bank',
    });
    publicTicketMock.mockResolvedValue({
      status: PaymentStatus.SUCCESS,
      paidAt: '2026-12-01T10:00:00.000Z',
    });

    const { invalidateSpy } = renderDetail();

    const payBtn = await screen.findByRole('button', { name: 'Thanh toán' });
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(createQrForOwnerMock).toHaveBeenCalledWith('inv-1');
    });
    expect(await screen.findByText('Đã thanh toán, cảm ơn bạn!')).toBeTruthy();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['appointments'] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['pets', 'pet-1', 'owner-health-record'],
    });
  });

  it('does not mount InvoicePayButton when appointment is already paid or cancelled', async () => {
    getOneMock.mockResolvedValue({
      ...BASE_APPOINTMENT,
      status: AppointmentStatus.CANCELLED,
      cancelledAt: '2026-12-01T09:00:00.000Z',
      paymentSummary: {
        invoiceId: 'inv-2',
        invoiceCode: 'INV-002',
        status: InvoiceStatus.PENDING,
        paid: false,
        totalAmount: 200000,
        paidAmount: 0,
        remainingAmount: 200000,
        paymentMethod: null,
        paymentMethods: [],
      },
    });

    renderDetail('appt-2');

    expect(await screen.findByText('Thông tin buổi khám')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Thanh toán' })).toBeNull();
  });

  it('does not mount InvoicePayButton when invoice is PARTIALLY_PAID (paidAmount > 0)', async () => {
    getOneMock.mockResolvedValue({
      ...BASE_APPOINTMENT,
      status: AppointmentStatus.CONFIRMED,
      paymentSummary: {
        invoiceId: 'inv-3',
        invoiceCode: 'INV-003',
        status: InvoiceStatus.PARTIALLY_PAID,
        paid: false,
        totalAmount: 200000,
        paidAmount: 100000,
        remainingAmount: 100000,
        paymentMethod: null,
        paymentMethods: [],
      },
    });

    renderDetail('appt-3');

    expect(await screen.findByText('Thông tin buổi khám')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Thanh toán' })).toBeNull();
  });
});
