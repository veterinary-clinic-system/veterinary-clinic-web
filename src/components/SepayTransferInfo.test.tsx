import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SepayTransferInfo } from './SepayTransferInfo';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SepayTransferInfo (FIX-10)', () => {
  it('renders formatted bank display and copies accountNumber and transferContent with visual feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <SepayTransferInfo
        ticket={{
          bankCode: 'MB',
          accountNumber: '090123456789',
          amount: 250000,
          transferContent: 'VETCARE INV2026001',
        }}
      />,
    );

    expect(screen.getByText('MB Bank (MB)')).toBeTruthy();
    expect(screen.getByText('090123456789')).toBeTruthy();
    expect(screen.getByText('VETCARE INV2026001')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép số tài khoản' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('090123456789');
    });
    expect(screen.getByRole('button', { name: 'Sao chép số tài khoản' }).textContent).toContain(
      'Đã sao chép',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép nội dung chuyển khoản' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('VETCARE INV2026001');
    });
    expect(
      screen.getByRole('button', { name: 'Sao chép nội dung chuyển khoản' }).textContent,
    ).toContain('Đã sao chép');
  });
});
