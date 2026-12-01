import { MessagingWorkspace } from '@/components/messaging/MessagingWorkspace';

export function MyMessagesPage() {
  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-1 flex-col overflow-hidden px-2 py-2 sm:px-4 sm:py-3">
      <div className="mb-2 flex shrink-0 items-baseline justify-between gap-3 px-1">
        <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
          Tin nhắn
        </h1>
        <p className="hidden truncate text-xs text-muted sm:block">
          Trao đổi trực tiếp với bác sĩ đã khám cho bé, gửi ảnh hoặc gọi thoại/video.
        </p>
      </div>
      <MessagingWorkspace basePath="/my/messages" viewer="owner" />
    </div>
  );
}
