import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicLayout } from './PublicLayout';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
}));

vi.mock('./public/GardenBackdrop', () => ({
  GardenBackdrop: () => <div data-testid="garden-backdrop" />,
}));

vi.mock('./public/useGardenMotion', () => ({
  useGardenMotion: () => ({ paused: false, toggle: vi.fn() }),
}));

function renderPublicRoute(pathname: string) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="*" element={<div data-testid="page-outlet">Nội dung trang</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('PublicLayout — bố cục chat toàn màn hình & ẩn footer/nút nổi', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hiển thị PublicFooter và nút điều khiển chuyển động trên trang thường', () => {
    const { container } = renderPublicRoute('/services');
    const wrapper = container.querySelector('.garden-experience')!;

    expect(wrapper.getAttribute('data-fullscreen')).toBe('false');
    expect(wrapper.className).toContain('min-h-screen');
    expect(wrapper.className).not.toContain('overflow-hidden');
    expect(container.querySelector('footer.pet-footer')).toBeTruthy();
    expect(container.querySelector('.garden-motion-control')).toBeTruthy();
    expect(screen.getByTestId('page-outlet')).toBeTruthy();
  });

  it.each(['/chat', '/chat/', '/CHAT/', '/my/messages', '/my/messages/conv-123'])(
    'ẩn PublicFooter và .garden-motion-control, khóa viewport trừ --pwa-prompts-space cho route %s',
    (route) => {
      const { container } = renderPublicRoute(route);
      const wrapper = container.querySelector('.garden-experience')!;
      const main = container.querySelector('main')!;
      const header = container.querySelector('header')!;

      expect(wrapper.getAttribute('data-fullscreen')).toBe('true');
      expect(wrapper.className).toContain('h-[calc(100dvh-var(--pwa-prompts-space,0px))]');
      expect(wrapper.className).toContain('overflow-hidden');
      expect(main.className).toContain('min-h-0');
      expect(main.className).toContain('overflow-hidden');
      expect(container.querySelector('footer.pet-footer')).toBeNull();
      expect(container.querySelector('.garden-motion-control')).toBeNull();

      // Header trên route chat fullscreen luôn cố định hiển thị dù có sự kiện cuộn window.
      Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 240 });
      fireEvent.scroll(window);
      expect(header.getAttribute('data-hidden')).toBe('false');
    },
  );
});
