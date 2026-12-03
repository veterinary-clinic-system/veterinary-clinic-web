import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { laboratoriesApi } from '@/api/laboratories.api';
import { LabTestStatus } from '@/types/enums';
import { LaboratoryTab } from './LaboratoryTab';

afterEach(cleanup);

vi.mock('@/api/laboratories.api', () => ({
  laboratoriesApi: {
    byPet: vi.fn(),
    trends: vi.fn(),
  },
}));

const byPet = vi.mocked(laboratoriesApi.byPet);

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LaboratoryTab petId="pet-1" />
    </QueryClientProvider>,
  );
}

describe('LaboratoryTab — lọc sentinel JSON rỗng có khoảng trắng', () => {
  it('ẩn "{ }" và "[ ]", không báo "Có kết quả" sai sự thật trên dòng đã hoàn tất không chi tiết', async () => {
    byPet.mockResolvedValue([
      {
        id: 'ord-1',
        medicalRecordId: 'mr-1',
        createdAt: '2026-12-03T08:00:00.000Z',
        testName: 'Huyết học',
        status: LabTestStatus.COMPLETED,
        resultText: '{ }',
        resultFileUrls: [],
        resultDate: '2026-12-03T08:20:00.000Z',
        results: [],
      },
      {
        id: 'ord-2',
        medicalRecordId: 'mr-1',
        createdAt: '2026-12-03T08:05:00.000Z',
        testName: 'Nước tiểu',
        status: LabTestStatus.ORDERED,
        resultText: '[ ]',
        resultFileUrls: [],
        resultDate: null,
        results: [],
      },
      {
        id: 'ord-3',
        medicalRecordId: 'mr-1',
        createdAt: '2026-12-03T08:10:00.000Z',
        testName: 'Ký sinh trùng máu',
        status: LabTestStatus.COMPLETED,
        resultText: 'Không phát hiện ký sinh trùng',
        resultFileUrls: [],
        resultDate: '2026-12-03T08:40:00.000Z',
        results: [],
      },
    ]);

    renderTab();

    expect(await screen.findByText('Huyết học')).toBeTruthy();
    expect(screen.queryByText('{ }')).toBeNull();
    expect(screen.queryByText('[ ]')).toBeNull();
    expect(screen.getByText(/Chưa ghi nhận chi tiết kết quả/)).toBeTruthy();
    expect(screen.getByText('Chưa có kết quả.')).toBeTruthy();
    expect(screen.getByText('Không phát hiện ký sinh trùng')).toBeTruthy();
    expect(screen.getAllByText(/Có kết quả/)).toHaveLength(1);
  });
});
