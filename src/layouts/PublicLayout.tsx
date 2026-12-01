import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/components/basic';
import { PublicFooter } from './public/PublicFooter';
import { PublicHeader } from './public/PublicHeader';
import { GardenBackdrop } from './public/GardenBackdrop';
import { useGardenMotion } from './public/useGardenMotion';

function isFullscreenChatPath(pathname: string): boolean {
  return (
    pathname === '/chat' ||
    pathname === '/my/messages' ||
    pathname.startsWith('/my/messages/')
  );
}

export function PublicLayout() {
  const { pathname } = useLocation();
  const { paused, toggle } = useGardenMotion();
  const fullscreen = isFullscreenChatPath(pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <div
      className={cn(
        'pet-public garden-experience flex flex-col',
        fullscreen ? 'h-dvh overflow-hidden' : 'min-h-screen',
      )}
      data-motion={paused ? 'paused' : 'playing'}
    >
      <GardenBackdrop paused={paused} />
      <a
        href="#noi-dung-chinh"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:font-medium focus:text-primary-foreground"
      >
        Bỏ qua điều hướng, tới nội dung chính
      </a>

      <PublicHeader />

      <main
        id="noi-dung-chinh"
        className={cn(
          'flex-1',
          fullscreen && 'flex min-h-0 flex-col overflow-hidden',
        )}
      >
        <Outlet />
      </main>

      {!fullscreen && <PublicFooter />}
      {!fullscreen && (
        <button
          type="button"
          className="garden-motion-control"
          onClick={toggle}
          aria-pressed={paused}
          aria-label={paused ? 'Bật chuyển động nền' : 'Tạm dừng chuyển động nền'}
        >
          <span aria-hidden="true">{paused ? '▷' : 'Ⅱ'}</span>
          <span>{paused ? 'Bật chuyển động' : 'Dừng chuyển động'}</span>
        </button>
      )}
    </div>
  );
}
