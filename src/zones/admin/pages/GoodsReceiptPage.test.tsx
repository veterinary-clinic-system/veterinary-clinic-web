import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { goodsReceiptsApi, purchaseOrdersApi } from '@/api/inventory.api';
import { ToastProvider } from '@/components/basic';
import { PurchaseOrderStatus } from '@/types/enums';
import { GoodsReceiptPage } from './GoodsReceiptPage';

vi.mock('@/api/branches.api', () => ({
  branchesApi: {
    list: vi.fn().mockResolvedValue([{ id: 'branch-1', branchName: 'Chi nhánh Quận 1' }]),
  },
}));

vi.mock('@/api/inventory.api', () => ({
  goodsReceiptsApi: {
    list: vi.fn(),
    getOne: vi.fn(),
    create: vi.fn(),
  },
  purchaseOrdersApi: {
    list: vi.fn(),
    getOne: vi.fn(),
  },
}));

const listReceipts = vi.mocked(goodsReceiptsApi.list);
const listOrders = vi.mocked(purchaseOrdersApi.list);
const getOrder = vi.mocked(purchaseOrdersApi.getOne);

function renderPage(initialPath = '/staff/goods-receipts?po=po-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <GoodsReceiptPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('GoodsReceiptPage batch code layout & validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listReceipts.mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 } as never);
    listOrders.mockResolvedValue({
      data: [
        {
          id: 'po-1',
          poCode: 'PO-2026-001',
          supplierId: 'sup-1',
          supplier: { id: 'sup-1', name: 'Công ty Dược Thú Y' },
          status: PurchaseOrderStatus.ORDERED,
        },
      ],
      total: 1,
      page: 1,
      limit: 100,
    } as never);
    getOrder.mockResolvedValue({
      id: 'po-1',
      poCode: 'PO-2026-001',
      supplierId: 'sup-1',
      supplier: { id: 'sup-1', name: 'Công ty Dược Thú Y' },
      status: PurchaseOrderStatus.ORDERED,
      items: [
        {
          id: 'poi-1',
          itemId: 'item-1',
          item: { id: 'item-1', code: 'MED-01', itemName: 'Amoxicillin 250mg' },
          quantity: 50,
          receivedQuantity: 0,
          unitCost: 3000,
        },
      ],
    } as never);
  });

  afterEach(() => {
    cleanup();
    document.getElementById('modal-root')?.remove();
  });

  it('aligns receiving line fields from the top (items-start grid) so required batch error never pushes inputs upward', async () => {
    renderPage();

    const dialog = await screen.findByRole('dialog');
    expect(dialog.className).toContain('max-w-2xl');

    const batchInput = await within(dialog).findByLabelText('Mã lô *');
    const qtyInput = within(dialog).getByLabelText('Thực nhận');

    // Lỗi "Bắt buộc" hiển thị dưới Mã lô và vô hiệu hóa nút xác nhận.
    expect(within(dialog).getByText('Bắt buộc')).toBeTruthy();
    const submitBtn = within(dialog).getByRole('button', {
      name: 'Xác nhận nhập kho',
    }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    // Hàng chứa 3 trường (Thực nhận, Mã lô, Hạn dùng) dùng grid items-start, không dùng items-end.
    const rowContainer = batchInput.closest('div')?.parentElement;
    expect(rowContainer?.className).toContain('grid');
    expect(rowContainer?.className).toContain('items-start');
    expect(rowContainer?.className).not.toContain('items-end');
    expect(rowContainer?.contains(qtyInput)).toBe(true);

    // Nhập mã lô hợp lệ -> ẩn lỗi "Bắt buộc" và bật nút xác nhận.
    fireEvent.change(batchInput, { target: { value: 'LOT-2026-01' } });
    expect(within(dialog).queryByText('Bắt buộc')).toBeNull();
    expect(submitBtn.disabled).toBe(false);
  });
});
