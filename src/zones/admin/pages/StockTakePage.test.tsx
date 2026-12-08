import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/basic';
import { StockTakeStatus } from '@/types/enums';
import { StockTakePage } from './StockTakePage';

const listMock = vi.fn();
const getOneMock = vi.fn();
const submitCountsMock = vi.fn();
const confirmMock = vi.fn();

vi.mock('@/api/branches.api', () => ({
  branchesApi: {
    list: vi.fn().mockResolvedValue([
      {
        id: 'branch-1',
        branchName: 'Chi nhánh Quận 1',
        address: '123 Lê Lợi',
        phone: '0901234567',
        openingHours: {},
        active: true,
      },
    ]),
  },
}));

vi.mock('@/api/inventory.api', () => ({
  stockTakesApi: {
    list: (...args: unknown[]) => listMock(...args),
    getOne: (...args: unknown[]) => getOneMock(...args),
    create: vi.fn(),
    submitCounts: (...args: unknown[]) => submitCountsMock(...args),
    confirm: (...args: unknown[]) => confirmMock(...args),
    cancel: vi.fn(),
  },
}));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <StockTakePage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  listMock.mockReset();
  getOneMock.mockReset();
  submitCountsMock.mockReset();
  confirmMock.mockReset();
});

afterEach(cleanup);

describe('StockTakePage live counting, atomic confirm & null item safety (FIX-17, FIX-18)', () => {
  it('updates live counted progress, normalizes leading zeros, renders deleted items safely, and confirms atomically in one request', async () => {
    listMock.mockResolvedValue({
      data: [
        {
          id: 'st-1',
          stockTakeCode: 'ST-2026-001',
          branchId: 'branch-1',
          branch: { id: 'branch-1', branchName: 'Chi nhánh Quận 1' },
          status: StockTakeStatus.DRAFT,
          takenDate: '2026-12-01',
          note: null,
          confirmedAt: null,
          createdAt: '2026-12-01T02:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
    });

    getOneMock.mockResolvedValue({
      id: 'st-1',
      stockTakeCode: 'ST-2026-001',
      branchId: 'branch-1',
      branch: { id: 'branch-1', branchName: 'Chi nhánh Quận 1' },
      status: StockTakeStatus.DRAFT,
      takenDate: '2026-12-01',
      note: null,
      confirmedAt: null,
      createdAt: '2026-12-01T02:00:00.000Z',
      items: [
        {
          id: 'line-1',
          itemId: 'item-1',
          item: { id: 'item-1', code: 'MED-01', itemName: 'Kháng sinh Amox' },
          systemQuantity: 10,
          countedQuantity: null,
          note: null,
        },
        {
          id: 'line-2',
          itemId: 'item-deleted',
          item: null,
          systemQuantity: 3,
          countedQuantity: null,
          note: null,
        },
      ],
    });

    confirmMock.mockResolvedValue({
      id: 'st-1',
      stockTakeCode: 'ST-2026-001',
      status: StockTakeStatus.CONFIRMED,
    });

    renderPage();

    const detailBtn = await screen.findByRole('button', { name: 'Xem chi tiết' });
    fireEvent.click(detailBtn);

    expect(await screen.findByText('Đã đếm 0/2 dòng.')).toBeTruthy();
    expect(screen.getByText('(Mặt hàng đã xóa)')).toBeTruthy();

    const saveBtn = screen.getByRole('button', { name: 'Lưu số đếm' }) as HTMLButtonElement;
    const confirmTriggerBtn = screen.getByRole('button', {
      name: /Xác nhận & điều chỉnh tồn/i,
    }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    expect(confirmTriggerBtn.disabled).toBe(true);

    const countInput = screen.getByLabelText('Đếm thực tế Kháng sinh Amox') as HTMLInputElement;
    fireEvent.change(countInput, { target: { value: '05' } });

    expect(countInput.value).toBe('5');
    expect(screen.getByText('Đã đếm 1/2 dòng.')).toBeTruthy();
    expect(screen.getByText('\u22125')).toBeTruthy();
    expect(saveBtn.disabled).toBe(false);
    expect(confirmTriggerBtn.disabled).toBe(false);

    fireEvent.click(confirmTriggerBtn);

    expect(await screen.findByText('Xác nhận phiếu kiểm kê ST-2026-001')).toBeTruthy();
    expect(screen.getByText('Danh sách dòng chênh lệch:')).toBeTruthy();

    const confirmButtons = screen.getAllByRole('button', {
      name: /Xác nhận & điều chỉnh tồn/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(confirmMock).toHaveBeenCalledTimes(1);
      expect(confirmMock).toHaveBeenCalledWith('st-1', {
        note: undefined,
        items: [{ stockTakeItemId: 'line-1', countedQuantity: 5 }],
      });
    });
    expect(submitCountsMock).not.toHaveBeenCalled();
  });

  it('blocks saving/confirming when a previously saved count is cleared, allows restoring it, and refreshes state on confirm conflict', async () => {
    const draftDetail = {
      id: 'st-2',
      stockTakeCode: 'ST-2026-002',
      branchId: 'branch-1',
      branch: { id: 'branch-1', branchName: 'Chi nhánh Quận 1' },
      status: StockTakeStatus.DRAFT,
      takenDate: '2026-12-01',
      note: null,
      confirmedAt: null,
      createdAt: '2026-12-01T02:00:00.000Z',
      items: [
        {
          id: 'line-saved',
          itemId: 'item-1',
          item: { id: 'item-1', code: 'MED-01', itemName: 'Kháng sinh Amox' },
          systemQuantity: 10,
          countedQuantity: 8,
          note: null,
        },
      ],
    };

    listMock.mockResolvedValue({
      data: [draftDetail],
      total: 1,
      page: 1,
      limit: 20,
    });

    getOneMock
      .mockResolvedValueOnce(draftDetail)
      .mockResolvedValueOnce({ ...draftDetail, status: StockTakeStatus.CONFIRMED });

    confirmMock.mockRejectedValueOnce(new Error('Phiếu kiểm kê đã được xác nhận trước đó'));

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    const countInput = (await screen.findByLabelText(
      'Đếm thực tế Kháng sinh Amox',
    )) as HTMLInputElement;
    expect(countInput.value).toBe('8');

    fireEvent.change(countInput, { target: { value: '' } });

    expect(screen.getByText('Không thể xóa trống số đã lưu')).toBeTruthy();
    const saveBtn = screen.getByRole('button', { name: 'Lưu số đếm' }) as HTMLButtonElement;
    const confirmTriggerBtn = screen.getByRole('button', {
      name: /Xác nhận & điều chỉnh tồn/i,
    }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    expect(confirmTriggerBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục (8)' }));
    expect(countInput.value).toBe('8');
    expect(saveBtn.disabled).toBe(false);
    expect(confirmTriggerBtn.disabled).toBe(false);

    fireEvent.click(confirmTriggerBtn);
    const confirmButtons = await screen.findAllByRole('button', {
      name: /Xác nhận & điều chỉnh tồn/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(getOneMock).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText(/Phiếu đã xác nhận — chỉ xem, không sửa được nữa/i),
    ).toBeTruthy();
    expect(screen.queryByText(/đã đã/i)).toBeNull();
  });
});
