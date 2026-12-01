import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authApi } from '@/api/auth.api';
import { refreshAccessToken } from '@/api/client';
import { usersApi } from '@/api/doctors.api';
import { tokenStore } from '@/api/token-store';
import { Permission, STAFF_ROLES } from '@/types/enums';
import { AccessTokenPayload, decodeAccessToken, isTokenExpired } from '@/utils/jwt';

interface AuthContextValue {
  user: AccessTokenPayload | null;
  permissions?: Permission[];
  isLoading: boolean;
  login: (phone: string, password: string) => Promise<void>;
  registerPetOwner: (payload: {
    phone: string;
    password: string;
    fullName: string;
    email?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AccessTokenPayload | null>(null);
  const [livePermissions, setLivePermissions] = useState<{
    userId: string;
    role: AccessTokenPayload['role'];
    items: Permission[];
  } | null>(null);
  const [sessionNonce, setSessionNonce] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const setUserFromAccessToken = useCallback((accessToken: string) => {
    const payload = decodeAccessToken(accessToken);
    setUser(payload && !isTokenExpired(payload) ? payload : null);
  }, []);

  const applyTokens = useCallback(
    (accessToken: string, refreshToken: string) => {
      tokenStore.setAccessToken(accessToken);
      tokenStore.setRefreshToken(refreshToken);
      setLivePermissions(null);
      setSessionNonce((nonce) => nonce + 1);
      setUserFromAccessToken(accessToken);
    },
    [setUserFromAccessToken],
  );

  useEffect(() => {
    const bootstrap = async () => {
      if (!tokenStore.getRefreshToken()) {
        setIsLoading(false);
        return;
      }
      try {
        // Dùng chung promise refresh cấp module: StrictMode (dev) chạy effect 2 lần,
        // gọi /auth/refresh hai lần với cùng refresh token sẽ bị backend xoay vòng → 401.
        // refreshAccessToken() đã lưu cặp token mới vào tokenStore.
        setUserFromAccessToken(await refreshAccessToken());
      } catch {
        tokenStore.clear();
        setLivePermissions(null);
      } finally {
        setIsLoading(false);
      }
    };
    void bootstrap();
  }, [setUserFromAccessToken]);

  const userId = user?.sub;
  const userRole = user?.role;

  useEffect(() => {
    setLivePermissions(null);
    if (!userId || !userRole || !STAFF_ROLES.includes(userRole)) {
      return;
    }
    let cancelled = false;
    void usersApi
      .me()
      .then((profile) => {
        if (!cancelled && Array.isArray(profile?.permissions)) {
          setLivePermissions({
            userId,
            role: userRole,
            items: profile.permissions,
          });
        }
      })
      .catch(() => {
        // Giữ fallback theo role nếu /users/me tạm lỗi mạng hoặc chưa trả permissions.
      });
    return () => {
      cancelled = true;
    };
  }, [userId, userRole, sessionNonce]);

  const permissions =
    user &&
    livePermissions &&
    livePermissions.userId === user.sub &&
    livePermissions.role === user.role
      ? livePermissions.items
      : undefined;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      permissions,
      isLoading,
      login: async (phone, password) => {
        const tokens = await authApi.login(phone, password);
        applyTokens(tokens.accessToken, tokens.refreshToken);
      },
      registerPetOwner: async (payload) => {
        const tokens = await authApi.registerPetOwner(payload);
        applyTokens(tokens.accessToken, tokens.refreshToken);
      },
      logout: async () => {
        const refreshToken = tokenStore.getRefreshToken();
        tokenStore.clear();
        setUser(null);
        setLivePermissions(null);
        if (refreshToken) {
          await authApi.logout(refreshToken).catch(() => undefined);
        }
      },
    }),
    [user, permissions, isLoading, applyTokens],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
