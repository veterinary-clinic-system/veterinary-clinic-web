import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/basic';
import { LabTestStatus, MedicalRecordStatus } from '@/types/enums';
import type { MedicalRecord } from '@/types/models';
import { LabTestsSection } from './LabTestsSection';

afterEach(cleanup);

vi.mock('@/api/examinations.api', () => ({
  examinationsApi: { addLabTest: vi.fn() },
}));

vi.mock('@/api/laboratories.api', () => ({
  laboratoriesApi: { saveResults: vi.fn() },
}));

function renderSection(record: MedicalRecord, readOnly: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <LabTestsSection record={record} readOnly={readOnly} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const BASE_RECORD: MedicalRecord = {
  id: 'mr-1',
  appointmentId: 'ap-1',
  petId: 'pet-1',
  doctorId: 'doc-1',
  visitReason: 'Khám định kỳ',
  generalCondition: null,
  notes: null,
  status: MedicalRecordStatus.COMPLETED,
  completedAt: '2026-12-03T09:00:00.000Z',
  createdAt: '2026-12-03T08:00:00.000Z',
  labTestOrders: [
    {
      id: 'lt-1',
      medicalRecordId: 'mr-1',
      createdAt: '2026-12-03T08:05:00.000Z',
      testName: 'Xét nghiệm máu tổng quát',
      status: LabTestStatus.COMPLETED,
      resultText: '{ }',
      resultFileUrls: [],
      resultDate: '2026-12-03T08:30:00.000Z',
      results: [],
    },
    {
      id: 'lt-2',
      medicalRecordId: 'mr-1',
      createdAt: '2026-12-03T08:06:00.000Z',
      testName: 'Soi phân',
      status: LabTestStatus.COMPLETED,
      resultText: ' [ \n ] ',
      resultFileUrls: [],
      resultDate: '2026-12-03T08:35:00.000Z',
      results: [],
    },
    {
      id: 'lt-3',
      medicalRecordId: 'mr-1',
      createdAt: '2026-12-03T08:07:00.000Z',
      testName: 'Test nhanh Giardia',
      status: LabTestStatus.COMPLETED,
      resultText: 'Âm tính',
      resultFileUrls: [],
      resultDate: '2026-12-03T08:40:00.000Z',
      results: [],
    },
  ],
};

describe('LabTestsSection — lọc sentinel JSON rỗng có khoảng trắng (WEB-R2-01)', () => {
  it('không hiển thị "{ }", "[ ]" hay "Có kết quả" khi kết quả chỉ là JSON rỗng, và ẩn nút sửa khi readOnly', () => {
    renderSection(BASE_RECORD, true);

    expect(screen.queryByText('{ }')).toBeNull();
    expect(screen.queryByText('[ ]')).toBeNull();
    expect(screen.queryByRole('button', { name: /Nhập kết quả|Sửa kết quả/ })).toBeNull();
    expect(screen.getAllByText(/Chưa ghi nhận chi tiết kết quả/)).toHaveLength(2);
    expect(screen.getByText('Âm tính')).toBeTruthy();
    expect(screen.getAllByText(/Có kết quả/)).toHaveLength(1);
  });
});
