import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@/types/enums';
import { PublicHeader } from './PublicHeader';

interface MockUser {
  sub: string;
  phone: string;
  role: Role;
  branchId: string | null;
}

let mockUser: MockUser | null = null;
const mockLogout = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, logout: mockLogout }),
}));

vi.mock('@/components/messaging/UnreadMessagesBadge', () => ({
  UnreadMessagesBadge: ({ className }: { className?: string }) => (
    <span data-testid="unread-badge" className={className}>
      2
    </span>
  ),
}));

function setScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value,
  });
}

function fireScroll(y: number) {
  setScrollY(y);
  fireEvent.scroll(window);
}

function RouteSwitcher() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/services')}>
      Tới dịch vụ
    </button>
  );
}

function renderHeader(options: { initialPath?: string; fullscreen?: boolean } = {}) {
  const { initialPath = '/', fullscreen = false } = options;
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <PublicHeader fullscreen={fullscreen} />
      <Routes>
        <Route path="*" element={<RouteSwitcher />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PublicHeader — sticky gọn đầu trang & Headroom auto-hide', () => {
  beforeEach(() => {
    mockUser = null;
    mockLogout.mockReset();
    setScrollY(0);
  });

  afterEach(() => {
    cleanup();
    setScrollY(0);
  });

  it('ẩn khi cuộn xuống qua 64px (vượt hysteresis 8px), hiện lại khi cuộn lên hoặc về sát đầu trang', () => {
    const { container } = renderHeader();
    const header = container.querySelector('header')!;

    expect(header.getAttribute('data-hidden')).toBe('false');
    expect(header.className).toContain('translate-y-0');

    // Cuộn nhẹ dưới ngưỡng ẩn (<= 64px) vẫn giữ hiển thị.
    fireScroll(52);
    expect(header.getAttribute('data-hidden')).toBe('false');

    // Cuộn xuống qua 64px với bước >= 8px -> ẩn header.
    fireScroll(120);
    expect(header.getAttribute('data-hidden')).toBe('true');
    expect(header.className).toContain('-translate-y-full');

    // Rung cuộn lên nhỏ hơn hysteresis (< 8px) -> giữ nguyên trạng thái ẩn.
    fireScroll(115);
    expect(header.getAttribute('data-hidden')).toBe('true');

    // Cuộn lên >= 8px -> hiện lại header.
    fireScroll(96);
    expect(header.getAttribute('data-hidden')).toBe('false');
    expect(header.className).toContain('translate-y-0');

    // Ẩn lại rồi kéo về vùng sát đầu trang (<= 48px) -> luôn hiện.
    fireScroll(200);
    expect(header.getAttribute('data-hidden')).toBe('true');
    fireScroll(40);
    expect(header.getAttribute('data-hidden')).toBe('false');
  });

  it('không tự ẩn trên trang chat toàn màn hình (fullscreen=true)', () => {
    const { container } = renderHeader({ initialPath: '/chat', fullscreen: true });
    const header = container.querySelector('header')!;

    fireScroll(180);
    expect(header.getAttribute('data-hidden')).toBe('false');
    expect(header.className).toContain('translate-y-0');
  });

  it('click link trong header chuyển route rồi cuộn xuống -> header vẫn tự ẩn bình thường', () => {
    const { container } = renderHeader({ initialPath: '/' });
    const header = container.querySelector('header')!;
    const servicesLink = screen.getByRole('link', { name: 'Dịch vụ' });

    // Mô phỏng thao tác click chuột giữ focus trên thẻ <a> sau chuyển route SPA.
    fireEvent.mouseDown(servicesLink);
    act(() => {
      servicesLink.focus();
    });
    fireEvent.click(servicesLink);

    expect(document.activeElement).toBe(servicesLink);
    expect(header.getAttribute('data-hidden')).toBe('false');

    fireScroll(180);
    expect(header.getAttribute('data-hidden')).toBe('true');
  });

  it('giữ header hiện khi Drawer mobile mở, nhưng sau khi đóng (trigger nhận lại focus) cuộn xuống vẫn tự ẩn', () => {
    const { container } = renderHeader();
    const header = container.querySelector('header')!;
    const openBtn = screen.getByRole('button', { name: 'Mở menu' });

    fireScroll(140);
    expect(header.getAttribute('data-hidden')).toBe('true');

    fireEvent.mouseDown(openBtn);
    act(() => {
      openBtn.focus();
    });
    fireEvent.click(openBtn);
    expect(header.getAttribute('data-hidden')).toBe('false');

    fireScroll(260);
    expect(header.getAttribute('data-hidden')).toBe('false');

    // Đóng Drawer -> useDismissableLayer khôi phục focus về nút trigger trong header.
    const closeBtn = screen.getByRole('button', { name: 'Đóng' });
    fireEvent.mouseDown(closeBtn);
    fireEvent.click(closeBtn);

    expect(document.activeElement).toBe(openBtn);
    fireScroll(360);
    expect(header.getAttribute('data-hidden')).toBe('true');
  });

  it('giữ header hiện khi Dropdown mở, tự ẩn sau khi đóng (kể cả trigger nhận lại focus) và đồng bộ đóng khi đổi route', () => {
    mockUser = { sub: 'owner-1', phone: '0901234567', role: Role.PET_OWNER, branchId: null };
    const { container } = renderHeader();
    const header = container.querySelector('header')!;
    const trigger = screen.getByRole('button', { name: 'Menu tài khoản' });

    const desktopNav = header.querySelector('nav > div:nth-child(2)')!;
    expect(desktopNav.className).toContain('xl:flex');
    expect(screen.getByRole('button', { name: 'Mở menu' }).className).toContain('xl:hidden');

    // Mở Dropdown -> giữ header hiện.
    fireEvent.mouseDown(trigger);
    act(() => {
      trigger.focus();
    });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();

    fireScroll(220);
    expect(header.getAttribute('data-hidden')).toBe('false');

    // Đóng Dropdown bằng Escape -> trigger nhận lại focus nhưng cuộn xuống vẫn ẩn header.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireScroll(320);
    expect(header.getAttribute('data-hidden')).toBe('true');

    // Mở lại Dropdown rồi chuyển route bên ngoài (như Back/Forward) -> Dropdown tự đóng đồng bộ.
    fireScroll(0);
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tới dịch vụ' }));
    expect(screen.queryByRole('menu')).toBeNull();

    fireScroll(200);
    expect(header.getAttribute('data-hidden')).toBe('true');
  });

  it('giữ header luôn hiện khi điều hướng bàn phím (Tab hoặc :focus-visible) vào header và ẩn lại khi blur', () => {
    const { container } = renderHeader();
    const header = container.querySelector('header')!;
    const navLink = screen.getByRole('link', { name: 'Dịch vụ' });

    // 1. Điều hướng bằng phím Tab.
    fireEvent.keyDown(window, { key: 'Tab' });
    fireEvent.focus(navLink);
    fireScroll(180);
    expect(header.getAttribute('data-hidden')).toBe('false');

    // Khi focus rời khỏi header, cuộn xuống sẽ ẩn lại bình thường.
    act(() => {
      fireEvent.blur(navLink, { relatedTarget: document.body });
    });
    fireScroll(280);
    expect(header.getAttribute('data-hidden')).toBe('true');
  });

  it('giữ header hiện khi phần tử khớp :focus-visible ngay từ đầu (ví dụ Tab từ thanh địa chỉ)', () => {
    const { container } = renderHeader();
    const header = container.querySelector('header')!;
    const navLink = screen.getByRole('link', { name: 'Dịch vụ' });

    const matchesSpy = vi
      .spyOn(navLink, 'matches')
      .mockImplementation((selector: string) => selector === ':focus-visible');

    fireEvent.focus(navLink);
    fireScroll(180);
    expect(header.getAttribute('data-hidden')).toBe('false');

    matchesSpy.mockRestore();
  });

  it('tự hiện lại header khi chuyển route', () => {
    const { container } = renderHeader({ initialPath: '/' });
    const header = container.querySelector('header')!;

    fireScroll(220);
    expect(header.getAttribute('data-hidden')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Tới dịch vụ' }));
    expect(header.getAttribute('data-hidden')).toBe('false');
  });
});
