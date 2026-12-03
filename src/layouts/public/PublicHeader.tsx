import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Avatar, Drawer, DropdownMenu, Icon, cn } from '@/components/basic';
import { useAuth } from '@/context/AuthContext';
import { UnreadMessagesBadge } from '@/components/messaging/UnreadMessagesBadge';
import { Role } from '@/types/enums';

export interface PublicHeaderProps {
  /** Trang chat toàn màn hình: header luôn cố định trên cùng (shrink-0), không tự ẩn theo cuộn. */
  fullscreen?: boolean;
}

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

const HIDE_SCROLL_Y = 64;
const SHOW_NEAR_TOP_Y = 48;
const SCROLL_DELTA_PX = 8;

const KEYBOARD_NAV_KEYS = new Set([
  'Tab',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
]);

function matchesFocusVisible(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  try {
    return target.matches(':focus-visible');
  } catch {
    return false;
  }
}

const PUBLIC_NAV: NavItem[] = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/services', label: 'Dịch vụ' },
  { to: '/doctors', label: 'Bác sĩ' },
  { to: '/branches', label: 'Chi nhánh' },
  { to: '/chat', label: 'Tư vấn AI' },
];

const OWNER_NAV: NavItem[] = [
  { to: '/my/pets', label: 'Thú cưng của tôi' },
  { to: '/my/appointments', label: 'Lịch hẹn' },
  { to: '/my/messages', label: 'Tin nhắn' },
];

function desktopNavClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'relative inline-flex shrink-0 items-center whitespace-nowrap py-1.5 text-base transition-colors',
    isActive
      ? 'font-semibold text-primary after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-primary'
      : 'text-foreground hover:text-primary',
  );
}

function drawerNavClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'flex min-h-touch items-center rounded-lg px-3 text-base transition-colors',
    isActive
      ? 'bg-primary/10 font-semibold text-primary'
      : 'text-foreground hover:bg-surface-muted',
  );
}

export function PublicHeader({ fullscreen = false }: PublicHeaderProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const headerRef = useRef<HTMLElement>(null);
  const lastScrollYRef = useRef(0);
  const prevPathnameRef = useRef(location.pathname);
  const inputModalityRef = useRef<'unknown' | 'keyboard' | 'non-keyboard'>('unknown');
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [hidden, setHidden] = useState(false);

  const isOwner = user?.role === Role.PET_OWNER;
  const navItems = isOwner ? [...PUBLIC_NAV, ...OWNER_NAV] : PUBLIC_NAV;
  const keepVisible = fullscreen || menuOpen || accountMenuOpen || focusWithin;
  const isHidden = !keepVisible && hidden;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        inputModalityRef.current = 'non-keyboard';
        return;
      }
      if (!event.ctrlKey && !event.altKey && !event.metaKey && KEYBOARD_NAV_KEYS.has(event.key)) {
        inputModalityRef.current = 'keyboard';
      }
    }

    function onPointerInput() {
      inputModalityRef.current = 'non-keyboard';
    }

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerInput, true);
    window.addEventListener('mousedown', onPointerInput, true);
    window.addEventListener('touchstart', onPointerInput, { capture: true, passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerInput, true);
      window.removeEventListener('mousedown', onPointerInput, true);
      window.removeEventListener('touchstart', onPointerInput, true);
    };
  }, []);

  useEffect(() => {
    if (prevPathnameRef.current !== location.pathname) {
      prevPathnameRef.current = location.pathname;
      inputModalityRef.current = 'non-keyboard';
    }
    setMenuOpen(false);
    setAccountMenuOpen(false);
    setFocusWithin(false);
    setHidden(false);
    lastScrollYRef.current = Math.max(0, window.scrollY);
  }, [location.pathname]);

  function handleAccountMenuOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      inputModalityRef.current = 'non-keyboard';
      setFocusWithin(false);
    }
    setAccountMenuOpen(nextOpen);
  }

  function handleCloseMenu() {
    inputModalityRef.current = 'non-keyboard';
    setFocusWithin(false);
    setMenuOpen(false);
  }

  useEffect(() => {
    lastScrollYRef.current = Math.max(0, window.scrollY);
    if (keepVisible) {
      setHidden(false);
      return;
    }

    function onScroll() {
      const currentY = Math.max(0, window.scrollY);
      if (currentY <= SHOW_NEAR_TOP_Y) {
        setHidden(false);
        lastScrollYRef.current = currentY;
        return;
      }

      const delta = currentY - lastScrollYRef.current;
      if (Math.abs(delta) < SCROLL_DELTA_PX) return;

      if (delta > 0 && currentY > HIDE_SCROLL_Y) {
        setHidden(true);
      } else if (delta < 0) {
        setHidden(false);
      }
      lastScrollYRef.current = currentY;
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, [keepVisible]);

  // Khi đăng nhập chủ nuôi (8 mục điều hướng ở cỡ chữ >= 16px), chuyển sang Drawer dưới ngưỡng xl (1280px)
  // để hàng điều hướng desktop luôn gọn trên đúng 1 dòng mà không tràn ngang.
  const desktopNavVisibility = isOwner ? 'xl:flex' : 'lg:flex';
  const mobileOnlyVisibility = isOwner ? 'xl:hidden' : 'lg:hidden';
  const actionsDesktopMargin = isOwner ? 'xl:ml-0' : 'lg:ml-0';

  return (
    <header
      ref={headerRef}
      data-hidden={isHidden ? 'true' : 'false'}
      onPointerDownCapture={() => {
        inputModalityRef.current = 'non-keyboard';
        setFocusWithin(false);
      }}
      onMouseDownCapture={() => {
        inputModalityRef.current = 'non-keyboard';
        setFocusWithin(false);
      }}
      onFocusCapture={(event) => {
        const modality = inputModalityRef.current;
        const isKeyboardFocus =
          modality === 'keyboard' ||
          (modality === 'unknown' && matchesFocusVisible(event.target));
        setFocusWithin(isKeyboardFocus);
      }}
      onBlurCapture={(event) => {
        if (!headerRef.current?.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false);
        }
      }}
      className={cn(
        'pet-header sticky top-0 z-30 w-full shrink-0 border-b border-border bg-surface/95 backdrop-blur transition-transform duration-200 ease-out will-change-transform motion-reduce:transition-none',
        isHidden ? '-translate-y-full' : 'translate-y-0',
      )}
    >
      <nav
        aria-label="Điều hướng chính"
        className="mx-auto flex h-[58px] max-w-[1500px] items-center gap-3 px-3 sm:px-4 md:h-16 xl:gap-4 xl:px-6"
      >
        <Link to="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"
          >
            <Icon name="paw" className="h-5 w-5" />
          </span>
          <span className="hidden text-lg font-semibold text-foreground sm:block">
            Vet<span className="font-normal text-primary">Care</span>
          </span>
        </Link>

        <div
          className={cn(
            'hidden min-w-0 flex-1 items-center justify-center',
            isOwner ? 'gap-3.5 2xl:gap-5' : 'gap-4 xl:gap-6',
            desktopNavVisibility,
          )}
        >
          {PUBLIC_NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={desktopNavClass}>
              {item.label}
            </NavLink>
          ))}
          {isOwner && (
            <>
              <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
              {OWNER_NAV.map((item) => (
                <NavLink key={item.to} to={item.to} className={desktopNavClass}>
                  {item.label}
                  {item.to === '/my/messages' && <UnreadMessagesBadge className="ml-1.5" />}
                </NavLink>
              ))}
            </>
          )}
        </div>

        <div className={cn('ml-auto flex shrink-0 items-center gap-2', actionsDesktopMargin)}>
          <Link
            to="/booking"
            // Trang chủ trên điện thoại đã có nút "Đặt lịch cho bé" ngay khung đầu - không lặp hai CTA.
            className={cn(
              'min-h-touch shrink-0 whitespace-nowrap items-center rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90',
              location.pathname === '/' ? 'hidden sm:inline-flex' : 'inline-flex',
            )}
          >
            Đặt lịch khám
          </Link>

          {user ? (
            <DropdownMenu
              open={accountMenuOpen}
              onOpenChange={handleAccountMenuOpenChange}
              items={[
                { id: 'pets', label: 'Thú cưng của tôi', icon: 'paw', to: '/my/pets' },
                {
                  id: 'appointments',
                  label: 'Lịch hẹn của tôi',
                  icon: 'appointments',
                  to: '/my/appointments',
                },
                { id: 'messages', label: 'Tin nhắn', icon: 'message', to: '/my/messages' },
                { id: 'account', label: 'Tài khoản của tôi', icon: 'user', to: '/my/account' },
                { id: 'logout', label: 'Đăng xuất', icon: 'logout', onSelect: () => void logout() },
              ]}
              trigger={({ ref, onClick, ...aria }) => (
                <button
                  ref={ref}
                  type="button"
                  onClick={onClick}
                  {...aria}
                  aria-label="Menu tài khoản"
                  className="flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-lg hover:bg-surface-muted"
                >
                  <Avatar name={user.phone} size="sm" />
                </button>
              )}
            />
          ) : (
            <Link
              to="/login"
              className="hidden min-h-touch shrink-0 whitespace-nowrap items-center rounded-lg border border-border px-3.5 text-base font-medium text-foreground transition-colors hover:bg-surface-muted sm:inline-flex"
            >
              Đăng nhập
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Mở menu"
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border text-foreground hover:bg-surface-muted',
              mobileOnlyVisibility,
            )}
          >
            <Icon name="menu" className="h-5 w-5" />
          </button>
        </div>
      </nav>

      <Drawer
        open={menuOpen}
        onClose={handleCloseMenu}
        title="Điều hướng"
        side="left"
        width="sm"
        className={mobileOnlyVisibility}
      >
        <div className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={drawerNavClass}>
              <span className="flex-1">{item.label}</span>
              {item.to === '/my/messages' && <UnreadMessagesBadge className="ml-2" />}
            </NavLink>
          ))}

          <div className="mt-4 border-t border-border pt-4">
            {user ? (
              <>
                {isOwner && (
                  <NavLink to="/my/account" className={drawerNavClass}>
                    Tài khoản của tôi
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="flex min-h-touch w-full items-center rounded-lg px-3 text-left text-base text-muted hover:bg-surface-muted hover:text-foreground"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={drawerNavClass}>
                  Đăng nhập
                </NavLink>
                <NavLink to="/register" className={drawerNavClass}>
                  Đăng ký tài khoản
                </NavLink>
              </>
            )}
          </div>
        </div>
      </Drawer>
    </header>
  );
}
