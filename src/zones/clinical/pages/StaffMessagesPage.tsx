import { MessagingWorkspace } from '@/components/messaging/MessagingWorkspace';

export function StaffMessagesPage() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="flex shrink-0 items-baseline justify-between gap-3">
        <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
          Tin nhắn
        </h1>
        <p className="hidden truncate text-xs text-muted sm:block">
          Trao đổi với chủ của các bé bạn đã hoặc đang khám — nhắn tin, gửi ảnh, gọi thoại/video.
        </p>
      </div>
      <MessagingWorkspace basePath="/staff/messages" viewer="doctor" />
    </div>
  );
}
