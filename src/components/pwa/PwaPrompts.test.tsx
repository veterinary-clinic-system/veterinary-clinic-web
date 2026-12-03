import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PwaPrompts } from './PwaPrompts';

let mockOnline = true;
let mockInstallMode: 'prompt' | 'ios' | null = null;

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

vi.mock('@/hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => mockOnline,
}));

vi.mock('@/hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({
    mode: mockInstallMode,
    install: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

function setupMockServiceWorker(
  initialController: ServiceWorker | null,
  registerImpl?: () => Promise<ServiceWorkerRegistration>,
) {
  const target = new EventTarget();
  const update = vi.fn().mockResolvedValue(undefined);
  const defaultRegistration = { update } as unknown as ServiceWorkerRegistration;
  const register = vi.fn(registerImpl ?? (() => Promise.resolve(defaultRegistration)));
  const swContainer = Object.assign(target, {
    controller: initialController,
    register,
  });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: swContainer,
  });
  return { swContainer, register, update };
}

describe('PwaPrompts — tự đăng ký SW không ép reload, throttle visibilitychange & TTL preloadError', () => {
  const originalLocation = window.location;
  const reloadSpy = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00.000Z'));
    mockOnline = true;
    mockInstallMode = null;
    reloadSpy.mockReset();
    window.sessionStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload: reloadSpy },
    });
    setupMockServiceWorker(null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('tự đăng ký /sw.js với scope "/" và gọi registration.update() định kỳ + throttle 60s khi tab quay lại visible', async () => {
    const { register, update } = setupMockServiceWorker(null);

    render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(register).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });

    // Chưa đủ 60s kể từ lúc đăng ký -> không spam update().
    act(() => {
      vi.advanceTimersByTime(30_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(update).not.toHaveBeenCalled();

    // Sau 60s quay lại tab visible -> gọi update() 1 lần.
    act(() => {
      vi.advanceTimersByTime(31_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(update).toHaveBeenCalledTimes(1);

    // Gọi lại ngay trong cửa sổ throttle -> bỏ qua.
    act(() => {
      vi.advanceTimersByTime(10_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(update).toHaveBeenCalledTimes(1);

    // Sau 1 giờ -> timer định kỳ gọi update() thêm 1 lần.
    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('hủy an toàn nếu unmount trước khi navigator.serviceWorker.register() hoàn tất', async () => {
    let resolveRegister!: (reg: ServiceWorkerRegistration) => void;
    const update = vi.fn().mockResolvedValue(undefined);
    setupMockServiceWorker(
      null,
      () =>
        new Promise<ServiceWorkerRegistration>((resolve) => {
          resolveRegister = resolve;
        }),
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );

    unmount();

    await act(async () => {
      resolveRegister({ update } as unknown as ServiceWorkerRegistration);
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('bắt lỗi khi register() hoặc registration.update() bị reject, không sinh unhandledRejection hay crash', async () => {
    const unhandledSpy = vi.fn();
    process.on('unhandledRejection', unhandledSpy);

    // 1. register() reject
    const { register: failingRegister } = setupMockServiceWorker(null, () =>
      Promise.reject(new Error('SW blocked')),
    );
    const first = render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(failingRegister).toHaveBeenCalledTimes(1);
    first.unmount();

    // 2. registration.update() reject
    const update = vi.fn().mockRejectedValue(new Error('Network offline'));
    setupMockServiceWorker(null, () =>
      Promise.resolve({ update } as unknown as ServiceWorkerRegistration),
    );
    render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(65_000);
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });

    expect(update).toHaveBeenCalledTimes(1);
    expect(unhandledSpy).not.toHaveBeenCalled();

    process.off('unhandledRejection', unhandledSpy);
  });

  it('khi đã có controller, nhiều đợt controllerchange liên tiếp chỉ hiện UpdateBanner và tuyệt đối không ép reload', async () => {
    const { swContainer } = setupMockServiceWorker({} as ServiceWorker);

    render(
      <MemoryRouter initialEntries={['/chat']}>
        <PwaPrompts />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByText('Đã có phiên bản mới')).toBeNull();

    // Đợt cập nhật 1 (sau 65s).
    act(() => {
      vi.advanceTimersByTime(65_000);
      swContainer.dispatchEvent(new Event('controllerchange'));
    });
    expect(screen.getByText('Đã có phiên bản mới')).toBeTruthy();
    expect(reloadSpy).not.toHaveBeenCalled();

    // Bấm "Để sau" ẩn banner.
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Đã có phiên bản mới')).toBeNull();

    // Đợt cập nhật 2 và 3 liên tiếp -> hiện lại banner, vẫn không tự reload.
    act(() => {
      vi.advanceTimersByTime(70_000);
      swContainer.dispatchEvent(new Event('controllerchange'));
      vi.advanceTimersByTime(70_000);
      swContainer.dispatchEvent(new Event('controllerchange'));
    });
    expect(screen.getByText('Đã có phiên bản mới')).toBeTruthy();
    expect(reloadSpy).not.toHaveBeenCalled();

    // Chỉ reload khi người dùng bấm "Tải lại".
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('khi cài mới lần đầu (chưa có controller), controllerchange đầu tiên không hiện UpdateBanner; lần cập nhật sau mới hiện', async () => {
    const { swContainer } = setupMockServiceWorker(null);

    render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      swContainer.dispatchEvent(new Event('controllerchange'));
    });
    expect(screen.queryByText('Đã có phiên bản mới')).toBeNull();
    expect(reloadSpy).not.toHaveBeenCalled();

    // Đợt cập nhật kế tiếp trong cùng phiên mở dài -> hiện UpdateBanner, không tự reload.
    act(() => {
      swContainer.dispatchEvent(new Event('controllerchange'));
    });
    expect(screen.getByText('Đã có phiên bản mới')).toBeTruthy();
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it('vite:preloadError chặn lặp reload trong 60s và cho phép khôi phục lại sau >60s', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );

    const firstEvent = new Event('vite:preloadError', { cancelable: true });
    act(() => {
      window.dispatchEvent(firstEvent);
    });
    expect(firstEvent.defaultPrevented).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    // Trong vòng 60s -> chặn lặp vô hạn.
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    const secondEvent = new Event('vite:preloadError', { cancelable: true });
    act(() => {
      window.dispatchEvent(secondEvent);
    });
    expect(secondEvent.defaultPrevented).toBe(false);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    // Quá 60s (phiên mở dài qua đợt deploy kế tiếp) -> cho phép tự khôi phục lại.
    act(() => {
      vi.advanceTimersByTime(31_000);
    });
    const thirdEvent = new Event('vite:preloadError', { cancelable: true });
    act(() => {
      window.dispatchEvent(thirdEvent);
    });
    expect(thirdEvent.defaultPrevented).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(2);
  });

  it('vite:preloadError không crash và không reload khi sessionStorage ném lỗi', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <PwaPrompts />
      </MemoryRouter>,
    );

    const event = new Event('vite:preloadError', { cancelable: true });
    expect(() => {
      act(() => {
        window.dispatchEvent(event);
      });
    }).not.toThrow();

    expect(event.defaultPrevented).toBe(false);
    expect(reloadSpy).not.toHaveBeenCalled();
  });

  it('ẩn thẻ mời cài app trên route /chat/ và /my/messages/123 (kể cả viết hoa hoặc có dấu / cuối)', () => {
    mockInstallMode = 'prompt';

    for (const path of ['/chat/', '/CHAT/', '/my/messages/123']) {
      render(
        <MemoryRouter initialEntries={[path]}>
          <PwaPrompts />
        </MemoryRouter>,
      );

      act(() => {
        vi.advanceTimersByTime(25_000);
      });

      expect(screen.queryByRole('region', { name: 'Cài ứng dụng' })).toBeNull();
      cleanup();
    }
  });
});
