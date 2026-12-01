import { Link, Outlet, useLocation } from 'react-router-dom';
import { Icon } from '@/components/basic';

export function OwnerSpace() {
  const { pathname } = useLocation();
  const isMessagesViewport = pathname === '/my/messages' || pathname.startsWith('/my/messages/');

  if (isMessagesViewport) {
    return (
      <div className="owner-space flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </div>
    );
  }

  return (
    <div className="owner-space">
      <Outlet />
      <div className="owner-care-note">
        <Icon name="paw" className="h-5 w-5" />
        <p>Mỗi lần thăm khám, một bước gần hơn đến cuộc sống khỏe mạnh của bé.</p>
        <Link to="/chat">Hỏi trợ lý chăm sóc →</Link>
      </div>
    </div>
  );
}
