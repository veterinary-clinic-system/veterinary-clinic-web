import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/basic';
import { WalkInModal } from './WalkInModal';

const lookupByPhoneMock = vi.fn();
const walkInMock = vi.fn();

vi.mock('@/api/catalog.api', () => ({
  catalogApi: {
    services: vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 100, totalPages: 1 } }),
  },
}));

vi.mock('@/api/doctors.api', () => ({
  doctorsApi: {
    listPublic: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/api/pets.api', () => ({
  speciesApi: {
    list: vi.fn().mockResolvedValue([]),
    breedsFor: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/api/customers.api', () => ({
  customersApi: {
    lookupByPhone: (...args: unknown[]) => lookupByPhoneMock(...args),
  },
}));

vi.mock('@/api/queue.api', () => ({
  queueApi: {
    walkIn: (...args: unknown[]) => walkInMock(...args),
  },
}));

vi.mock('@/api/files.api', () => ({
  filesApi: {
    upload: vi.fn(),
  },
}));

function renderModal() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WalkInModal open branchId="branch-1" onClose={vi.fn()} onDone={vi.fn()} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  lookupByPhoneMock.mockReset();
  walkInMock.mockReset();
});

afterEach(cleanup);

describe('WalkInModal phone lookup & pet validation (FIX-05, FIX-14)', () => {
  it('displays full customer info card, hides ownerFullName input, and warns when customer is inactive', async () => {
    lookupByPhoneMock.mockResolvedValue({
      found: true,
      customer: {
        id: 'cust-1',
        fullName: 'Nguyễn Văn An',
        phone: '0901234567',
        email: 'an@example.com',
        address: '12 Lê Lợi, Q.1',
        isActive: false,
      },
      pets: [
        {
          id: 'pet-1',
          name: 'Miu',
          breed: { breedName: 'Mèo Anh lông ngắn' },
        },
      ],
    });

    renderModal();

    const phoneInput = screen.getByLabelText(/Số điện thoại chủ nuôi/i);
    fireEvent.change(phoneInput, { target: { value: '0901234567' } });

    await waitFor(
      () => {
        expect(lookupByPhoneMock).toHaveBeenCalledWith('0901234567');
      },
      { timeout: 2000 },
    );

    expect(await screen.findByText('Nguyễn Văn An')).toBeTruthy();
    expect(screen.getByText('an@example.com')).toBeTruthy();
    expect(screen.getByText('12 Lê Lợi, Q.1')).toBeTruthy();
    expect(screen.getByText('1 thú cưng')).toBeTruthy();
    expect(screen.getByText(/tạm ngưng hoạt động/i)).toBeTruthy();
    expect(screen.queryByLabelText(/Họ tên chủ nuôi/i)).toBeNull();
  });

  it('shows new customer badge + optional email/address fields and rejects emoji-only pet name', async () => {
    lookupByPhoneMock.mockResolvedValue({
      found: false,
      customer: null,
      pets: [],
    });

    renderModal();

    const phoneInput = screen.getByLabelText(/Số điện thoại chủ nuôi/i);
    fireEvent.change(phoneInput, { target: { value: '0988777666' } });

    await waitFor(
      () => {
        expect(lookupByPhoneMock).toHaveBeenCalledWith('0988777666');
      },
      { timeout: 2000 },
    );

    expect(await screen.findByText('Khách hàng mới')).toBeTruthy();
    expect(screen.getByLabelText(/Họ tên chủ nuôi/i)).toBeTruthy();
    expect(screen.getByLabelText(/Email \(tùy chọn\)/i)).toBeTruthy();
    expect(screen.getByLabelText(/Địa chỉ \(tùy chọn\)/i)).toBeTruthy();

    const petNameInput = screen.getByLabelText(/Tên thú cưng/i);
    fireEvent.change(petNameInput, { target: { value: '🐶🐱' } });
    expect(await screen.findByText(/chỉ được chứa chữ cái, số/i)).toBeTruthy();
    fireEvent.change(petNameInput, { target: { value: '...' } });
    expect(await screen.findByText(/ít nhất một chữ cái hoặc chữ số/i)).toBeTruthy();
  });
});
