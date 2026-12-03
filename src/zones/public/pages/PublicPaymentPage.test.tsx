import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { AxiosError } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicSepayTicket, sepayApi } from '@/api/billing.api';
import { PaymentStatus } from '@/types/enums';
import { PublicPaymentPage } from './PublicPaymentPage';

vi.mock('@/api/billing.api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/billing.api')>();
  return {
    ...actual,
    sepayApi: {
      ...actual.sepayApi,
      publicTicket: vi.fn(),
    },
  };
});

const publicTicketMock = vi.mocked(sepayApi.publicTicket);

const VALID_UUID = '11111111-2222-3333-4444-555555555555';

function renderAt(code: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/pay/${code}`]}>
        <Routes>
          <Route path="/pay/:code" element={<PublicPaymentPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PublicPaymentPage (/pay/:code)', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('chặn mã không đúng định dạng UUID phía client mà không gọi API', () => {
    renderAt('HD000020');

    expect(publicTicketMock).not.toHaveBeenCalled();
    expect(screen.getByText('Mã thanh toán không hợp lệ')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Tra cứu lịch hẹn' }).getAttribute('href')).toBe(
      '/my/appointments',
    );
  });

  it('hiển thị màn hình thân thiện khi API trả 404', async () => {
    publicTicketMock.mockRejectedValueOnce(
      new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 404,
        statusText: 'Not Found',
        headers: {},
        config: {} as never,
        data: { message: 'Not found' },
      }),
    );

    renderAt(VALID_UUID);

    expect(await screen.findByText('Không tìm thấy phiếu thanh toán')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tra cứu lịch hẹn' })).toBeTruthy();
  });

  it('hiển thị QR + thông tin chuyển khoản khi PENDING và tự ẩn QR khi chuyển sang SUCCESS', async () => {
    const pendingTicket: PublicSepayTicket = {
      paymentId: VALID_UUID,
      status: PaymentStatus.PENDING,
      paidAt: null,
      invoiceCode: 'HD000099',
      amount: 350000,
      qrImageUrl: 'https://qr.sepay.vn/img?acc=3693299999',
      transferContent: 'VC HD000099',
      accountNumber: '3693299999',
      bankCode: 'TCB',
      bankName: 'Techcombank',
      branchName: 'VetCare Quận 1',
    };
    const paidTicket: PublicSepayTicket = {
      ...pendingTicket,
      status: PaymentStatus.SUCCESS,
      paidAt: '2026-12-02T03:15:00.000Z', // 10:15 02/12/2026 VN
      qrImageUrl: null,
    };

    publicTicketMock.mockResolvedValueOnce(pendingTicket).mockResolvedValueOnce(paidTicket);

    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderAt(VALID_UUID);

    expect(await screen.findByText('Hóa đơn HD000099')).toBeTruthy();
    expect(screen.getByAltText('Mã QR chuyển khoản VietQR').getAttribute('src')).toBe(
      pendingTicket.qrImageUrl,
    );
    expect(screen.getByText('3693299999')).toBeTruthy();
    expect(screen.getByText('VC HD000099')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sao chép số tài khoản' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sao chép nội dung chuyển khoản' })).toBeTruthy();

    await vi.advanceTimersByTimeAsync(3_100);

    expect(await screen.findByText('Thanh toán thành công')).toBeTruthy();
    expect(screen.getByText('10:15 02/12/2026')).toBeTruthy();
    expect(screen.queryByAltText('Mã QR chuyển khoản VietQR')).toBeNull();
  });

  it.each([
    ['EXPIRED', 'Mã thanh toán đã hết hạn'],
    ['CANCELLED', 'Phiếu thanh toán đã bị hủy'],
    [PaymentStatus.FAILED, 'Thanh toán không thành công'],
    [PaymentStatus.REFUNDED, 'Giao dịch đã được hoàn tiền'],
  ] as const)('ẩn QR và hiện hướng dẫn rõ khi trạng thái là %s', async (status, heading) => {
    publicTicketMock.mockResolvedValueOnce({
      paymentId: VALID_UUID,
      status,
      paidAt: null,
      invoiceCode: 'HD000100',
      amount: 200000,
      qrImageUrl: 'https://qr.sepay.vn/img?should-not-render',
    });

    renderAt(VALID_UUID);

    expect(await screen.findByText(heading)).toBeTruthy();
    expect(screen.queryByAltText('Mã QR chuyển khoản VietQR')).toBeNull();
  });
});
