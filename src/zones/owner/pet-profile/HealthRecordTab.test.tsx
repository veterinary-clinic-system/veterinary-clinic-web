import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { petsApi, type OwnerPetHealthRecord } from '@/api/pets.api';
import { LabTestStatus } from '@/types/enums';
import { HealthRecordTab } from './HealthRecordTab';

afterEach(cleanup);

vi.mock('@/api/pets.api', () => ({
  petsApi: { ownerHealthRecord: vi.fn() },
}));

const ownerHealthRecord = vi.mocked(petsApi.ownerHealthRecord);

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <HealthRecordTab petId="pet-luna" />
    </QueryClientProvider>,
  );
}

describe('HealthRecordTab', () => {
  it('shows all owner-visible health record groups', async () => {
    ownerHealthRecord.mockResolvedValue({
      medicalHistory: [],
      vaccinations: [],
      prescriptions: [],
      labTests: [],
      invoices: [],
    } satisfies OwnerPetHealthRecord);

    renderTab();

    expect(await screen.findByText('Sổ tiêm chủng')).toBeTruthy();
    expect(screen.getByText('Đơn thuốc')).toBeTruthy();
    expect(screen.getByText('Kết quả xét nghiệm')).toBeTruthy();
    expect(screen.getByText('Hóa đơn khám bệnh')).toBeTruthy();
    expect(screen.getAllByText('Chưa có dữ liệu.')).toHaveLength(4);
  });

  it('shows a retryable error without presenting an empty record', async () => {
    ownerHealthRecord.mockRejectedValue(new Error('Forbidden'));

    renderTab();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được hồ sơ sức khỏe',
    );
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
    expect(screen.queryByText('Chưa có dữ liệu.')).toBeNull();
  });

  it('lọc chuỗi sentinel JSON rỗng có khoảng trắng như "{ }" và "[ ]" ở kết quả xét nghiệm', async () => {
    ownerHealthRecord.mockResolvedValue({
      medicalHistory: [],
      vaccinations: [],
      prescriptions: [],
      invoices: [],
      labTests: [
        {
          labTestId: 'lt-1',
          medicalRecordId: 'mr-1',
          orderedAt: '2026-12-03T08:00:00.000Z',
          testName: 'Công thức máu',
          status: LabTestStatus.COMPLETED,
          resultText: '{ }',
          resultFileUrls: [],
        },
        {
          labTestId: 'lt-2',
          medicalRecordId: 'mr-1',
          orderedAt: '2026-12-03T08:10:00.000Z',
          testName: 'Sinh hóa máu',
          status: LabTestStatus.COMPLETED,
          resultText: '[ ]',
          resultFileUrls: [],
        },
        {
          labTestId: 'lt-3',
          medicalRecordId: 'mr-1',
          orderedAt: '2026-12-03T08:20:00.000Z',
          testName: 'Test nhanh Parvo',
          status: LabTestStatus.COMPLETED,
          resultText: 'Âm tính',
          resultFileUrls: [],
        },
      ],
    } satisfies OwnerPetHealthRecord);

    renderTab();

    expect(await screen.findByText('Công thức máu')).toBeTruthy();
    expect(screen.queryByText('{ }')).toBeNull();
    expect(screen.queryByText('[ ]')).toBeNull();
    expect(screen.getAllByText('Chưa có kết quả dạng văn bản.')).toHaveLength(2);
    expect(screen.getByText('Âm tính')).toBeTruthy();
  });
});
