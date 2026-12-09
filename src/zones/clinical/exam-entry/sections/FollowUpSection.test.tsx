import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appointmentsApi } from '@/api/appointments.api';
import { SlotStatus } from '@/types/enums';
import { addVnDays, todayLocalIso } from '@/utils/format';
import { FollowUpSection } from './FollowUpSection';

afterEach(cleanup);

vi.mock('@/api/branches.api', () => ({
  branchesApi: { list: vi.fn(() => Promise.resolve([{ id: 'br-1', branchName: 'Quận 1' }])) },
}));
vi.mock('@/api/doctors.api', () => ({
  doctorsApi: {
    listPublic: vi.fn(() => Promise.resolve([{ id: 'doc-1', fullName: 'BS. Lê Văn An' }])),
  },
}));
vi.mock('@/api/catalog.api', () => ({
  catalogApi: {
    services: vi.fn(() =>
      Promise.resolve({
        data: [{ id: 'sv-1', durationMinutes: 30, item: { itemName: 'Tiêm phòng dại' } }],
      }),
    ),
  },
}));

const slot = (start: string, status: SlotStatus) => ({
  start: start.slice(11, 16),
  end: '',
  startAt: start,
  endAt: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(),
  status,
});

vi.mock('@/api/appointments.api', () => ({
  appointmentsApi: {
    staffDayCalendar: vi.fn(),
    scheduleFollowUp: vi.fn(),
  },
}));

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FollowUpSection
          appointmentId="ap-1"
          appt={{ doctorId: 'doc-1', branchId: 'br-1', serviceId: 'sv-1' }}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const DAY = addVnDays(todayLocalIso(), 7); // yyyy-mm-dd, trong khoảng cho phép
const [Y, M, D] = DAY.split('-');
const FREE_AT = `${DAY}T02:00:00.000Z`; // 09:00 giờ VN
const BOOKED_AT = `${DAY}T02:30:00.000Z`;

describe('FollowUpSection', () => {
  it('chỉ cho chọn giờ còn trống trong lưới khung giờ và hiện lý do lỗi của máy chủ', async () => {
    vi.mocked(appointmentsApi.staffDayCalendar).mockResolvedValue({
      date: DAY,
      dayOfWeek: 3,
      isBranchOpen: true,
      slots: [
        slot(FREE_AT, SlotStatus.FREE),
        slot(BOOKED_AT, SlotStatus.BOOKED),
      ],
    } as never);
    vi.mocked(appointmentsApi.scheduleFollowUp).mockRejectedValue({
      response: { data: { message: 'Khung giờ này vừa được đặt — vui lòng chọn khung giờ khác' } },
    });

    renderSection();

    const time = screen.getByLabelText('Giờ khám') as HTMLSelectElement;
    expect(time.disabled).toBe(true);

    const dateInput = screen.getByLabelText('Ngày tái khám');
    fireEvent.change(dateInput, { target: { value: `${D}/${M}/${Y}` } });
    fireEvent.blur(dateInput);

    await waitFor(() => expect(time.disabled).toBe(false));
    const values = Array.from(time.options)
      .map((o) => o.value)
      .filter(Boolean);
    expect(values).toEqual([FREE_AT]);

    fireEvent.change(time, { target: { value: FREE_AT } });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lịch tái khám' }));

    await screen.findByRole('alert');
    expect(appointmentsApi.scheduleFollowUp).toHaveBeenCalledWith('ap-1', {
      doctorId: 'doc-1',
      branchId: 'br-1',
      serviceId: 'sv-1',
      startAt: FREE_AT,
    });
    expect(screen.getByRole('alert').textContent).toContain('Khung giờ này vừa được đặt');
  });
});
