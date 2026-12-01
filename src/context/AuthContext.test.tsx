import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Permission, Role } from '@/types/enums';
import { AuthProvider, useAuth } from './AuthContext';

const loginMock = vi.fn();
const logoutMock = vi.fn();
const meMock = vi.fn();

vi.mock('@/api/auth.api', () => ({
  authApi: {
    login: (...args: unknown[]) => loginMock(...args),
    registerPetOwner: vi.fn(),
    logout: (...args: unknown[]) => logoutMock(...args),
  },
}));

vi.mock('@/api/doctors.api', () => ({
  usersApi: {
    me: (...args: unknown[]) => meMock(...args),
  },
}));

vi.mock('@/api/client', () => ({
  refreshAccessToken: vi.fn(),
}));

vi.mock('@/api/token-store', () => ({
  tokenStore: {
    getRefreshToken: vi.fn(() => null),
    setAccessToken: vi.fn(),
    setRefreshToken: vi.fn(),
    clear: vi.fn(),
  },
}));

function makeJwt(sub: string, role: Role): string {
  const payload = btoa(
    JSON.stringify({
      sub,
      phone: '0900000000',
      role,
      branchId: 'branch-1',
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `hdr.${payload}.sig`;
}

function Harness() {
  const { user, permissions, login } = useAuth();
  return (
    <div>
      <span data-testid="user-id">{user?.sub ?? 'none'}</span>
      <span data-testid="perms">{permissions ? permissions.join(',') : 'undefined'}</span>
      <button type="button" onClick={() => void login('user-a', 'pw')}>
        Login A
      </button>
      <button type="button" onClick={() => void login('user-b', 'pw')}>
        Login B
      </button>
    </div>
  );
}

beforeEach(() => {
  loginMock.mockReset();
  logoutMock.mockReset();
  meMock.mockReset();
});

afterEach(cleanup);

describe('AuthContext direct user switch permission reset (FIX-16)', () => {
  it('clears previous livePermissions immediately when user changes without logout', async () => {
    loginMock.mockImplementation(async (phone: string) => ({
      accessToken:
        phone === 'user-a'
          ? makeJwt('staff-a', Role.RECEPTIONIST)
          : makeJwt('staff-b', Role.MANAGER),
      refreshToken: `refresh-${phone}`,
    }));

    let resolveSecondMe!: (value: { permissions: Permission[] }) => void;
    meMock
      .mockResolvedValueOnce({ permissions: [Permission.APPOINTMENT_VIEW] })
      .mockImplementationOnce(
        () =>
          new Promise<{ permissions: Permission[] }>((resolve) => {
            resolveSecondMe = resolve;
          }),
      );

    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Login A' }));
    await waitFor(() => {
      expect(screen.getByTestId('user-id').textContent).toBe('staff-a');
      expect(screen.getByTestId('perms').textContent).toBe(Permission.APPOINTMENT_VIEW);
    });

    // Switch directly to user B without calling logout()
    fireEvent.click(screen.getByRole('button', { name: 'Login B' }));
    await waitFor(() => {
      expect(screen.getByTestId('user-id').textContent).toBe('staff-b');
      // Must NOT retain staff-a's permissions while /users/me for staff-b is still pending
      expect(screen.getByTestId('perms').textContent).toBe('undefined');
    });

    resolveSecondMe({ permissions: [Permission.REPORT_VIEW, Permission.INVOICE_VIEW] });
    await waitFor(() => {
      expect(screen.getByTestId('perms').textContent).toBe(
        `${Permission.REPORT_VIEW},${Permission.INVOICE_VIEW}`,
      );
    });
  });
});
