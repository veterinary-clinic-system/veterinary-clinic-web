import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import { InfiniteData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { filesApi } from '@/api/files.api';
import {
  ChatMessage,
  Conversation,
  MESSAGING_PAGE_SIZE,
  messagingApi,
  messagingKeys,
  resolveMessageImages,
} from '@/api/messaging.api';
import { Avatar, Button, Icon, Skeleton, cn, useToast } from '@/components/basic';
import { QueryErrorState } from '@/components/QueryErrorState';
import { useCall } from '@/components/calls/call-context';
import { getErrorMessage } from '@/utils/errors';
import { maskDeletedPhone, toVnDateKey } from '@/utils/format';
import { appendMessageToCache } from './messaging-shared';
import { formatDayDivider, formatMessageTime, keepLastWordTogether } from './messaging-format';

const ACCEPTED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ACCEPTED_IMAGE_TYPES = Array.from(ACCEPTED_IMAGE_MIME_TYPES).join(',');
const MAX_CHAT_IMAGES = 10;

interface PendingImage {
  id: string;
  name: string;
  previewUrl: string;
  url?: string;
  status: 'uploading' | 'done' | 'error';
}

interface MessageThreadProps {
  conversation: Conversation;
  myUserId: string;
  viewer: 'owner' | 'doctor';
  basePath: string;
}

function dayKey(value: string): string {
  return toVnDateKey(value);
}

function CallLogRow({ message, mine }: { message: ChatMessage; mine: boolean }) {
  const call = message.call;
  const missed = call && ['MISSED', 'REJECTED', 'CANCELLED'].includes(call.status);
  return (
    <div className="flex justify-center py-1">
      <span
        className={cn(
          'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs',
          missed && !mine
            ? 'border-danger/30 bg-danger-soft text-danger'
            : 'border-border bg-surface text-muted',
        )}
      >
        <Icon name={call?.media === 'VIDEO' ? 'video' : 'phone'} className="h-3.5 w-3.5" />
        {message.body}
        <span className="text-muted">· {formatMessageTime(message.createdAt)}</span>
      </span>
    </div>
  );
}

export function MessageThread({ conversation, myUserId, viewer, basePath }: MessageThreadProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const call = useCall();
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  const pendingImagesRef = useRef<PendingImage[]>([]);
  pendingImagesRef.current = pendingImages;
  const keepOffsetRef = useRef<number | null>(null);
  // Người dùng đang ở cuối luồng thì giữ ở cuối khi có tin mới/ảnh tải xong; đang đọc tin cũ thì để yên.
  const stickToBottomRef = useRef(true);
  const conversationId = conversation.id;
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;

  useEffect(() => {
    setLightbox(null);
    setPendingImages((prev) => {
      if (prev.length === 0) return prev;
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  }, [conversationId]);

  useEffect(() => {
    if (!lightbox) return undefined;
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightbox(null);
      } else if (event.key === 'ArrowLeft' && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length }
            : null,
        );
      } else if (event.key === 'ArrowRight' && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null,
        );
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [lightbox]);

  useEffect(() => {
    return () => {
      pendingImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const messages = useInfiniteQuery({
    queryKey: messagingKeys.messages(conversationId),
    queryFn: ({ pageParam }) =>
      messagingApi.messages(conversationId, { before: pageParam, limit: MESSAGING_PAGE_SIZE }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (oldest) =>
      oldest.length < MESSAGING_PAGE_SIZE ? undefined : oldest[0]?.createdAt,
    staleTime: Infinity,
  });

  const ordered = useMemo(
    () => (messages.data ? [...messages.data.pages].reverse().flat() : []),
    [messages.data],
  );
  const lastId = ordered[ordered.length - 1]?.id;

  // Đánh dấu đã đọc khi đang mở cuộc trò chuyện có tin mới (và tab đang hiện).
  useEffect(() => {
    if (conversation.unreadCount <= 0) return undefined;
    const markRead = () => {
      if (document.visibilityState !== 'visible') return;
      void messagingApi.markRead(conversationId).then(() => {
        void queryClient.invalidateQueries({ queryKey: messagingKeys.conversations() });
        void queryClient.invalidateQueries({ queryKey: messagingKeys.unread() });
      });
    };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [conversationId, conversation.unreadCount, queryClient]);

  const lastMessage = ordered[ordered.length - 1];
  const lastIsMine = lastMessage?.senderUserId === myUserId;

  // Tin mới -> cuộn xuống cuối; tải tin cũ -> giữ nguyên chỗ đang đọc.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (keepOffsetRef.current !== null) {
      el.scrollTop = el.scrollHeight - keepOffsetRef.current;
      keepOffsetRef.current = null;
      return;
    }
    if (stickToBottomRef.current || lastIsMine) {
      el.scrollTop = el.scrollHeight;
      stickToBottomRef.current = true;
    }
  }, [lastId, lastIsMine, messages.data?.pages.length]);

  // Khi khung cuộn đổi chiều cao (thêm/bỏ dải ảnh đính kèm, bàn phím ảo, thẻ cuộc gọi...),
  // giữ sát đáy nếu người dùng đang ở cuối cuộc trò chuyện để tin cuối không bị cắt.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastHeight = el.clientHeight;
    const content = el.firstElementChild;
    const observer = new ResizeObserver(() => {
      const heightChanged = el.clientHeight !== lastHeight;
      lastHeight = el.clientHeight;
      if (stickToBottomRef.current && keepOffsetRef.current === null) {
        el.scrollTop = el.scrollHeight;
      } else if (heightChanged && el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
        el.scrollTop = el.scrollHeight;
      }
    });
    observer.observe(el);
    if (content) observer.observe(content);
    return () => observer.disconnect();
  }, [conversationId, messages.isLoading]);

  function onScroll() {
    const el = scrollRef.current;
    if (el) stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  function onMediaLoaded() {
    const el = scrollRef.current;
    if (el && stickToBottomRef.current && keepOffsetRef.current === null)
      el.scrollTop = el.scrollHeight;
  }

  const sendMutation = useMutation({
    mutationFn: (payload: { body?: string; imageUrl?: string; imageUrls?: string[] }) =>
      messagingApi.send(conversationId, payload),
    onSuccess: (message) => {
      queryClient.setQueryData<InfiniteData<ChatMessage[]>>(
        messagingKeys.messages(conversationId),
        (data) => appendMessageToCache(data, message),
      );
      void queryClient.invalidateQueries({ queryKey: messagingKeys.conversations() });
    },
    onError: (error) => toast.show(getErrorMessage(error, 'Chưa gửi được tin nhắn'), 'error'),
  });

  const isUploading = pendingImages.some((item) => item.status === 'uploading');
  const readyImageUrls = pendingImages
    .filter((item) => item.status === 'done' && item.url)
    .map((item) => item.url as string);
  const canSend =
    (Boolean(draft.trim()) || readyImageUrls.length > 0) &&
    !isUploading &&
    !sendMutation.isPending;

  function clearPendingImages() {
    setPendingImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  }

  function removePendingImage(id: string) {
    setPendingImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if ((!body && readyImageUrls.length === 0) || isUploading || sendMutation.isPending) return;
    const payload: { body?: string; imageUrl?: string; imageUrls?: string[] } = {};
    if (body) payload.body = body;
    if (readyImageUrls.length > 0) {
      payload.imageUrls = readyImageUrls;
      payload.imageUrl = readyImageUrls[0];
    }
    sendMutation.mutate(payload, {
      onSuccess: () => {
        setDraft('');
        clearPendingImages();
      },
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  async function onPickImages(event: ChangeEvent<HTMLInputElement>) {
    const rawFiles = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (rawFiles.length === 0) return;

    const validFiles = rawFiles.filter((file) =>
      ACCEPTED_IMAGE_MIME_TYPES.has(file.type.toLowerCase()),
    );
    if (validFiles.length < rawFiles.length) {
      toast.show('Chỉ hỗ trợ tệp hình ảnh (JPG, PNG, WebP).', 'error');
    }
    if (validFiles.length === 0) return;

    const remaining = Math.max(0, MAX_CHAT_IMAGES - pendingImages.length);
    if (remaining === 0) {
      toast.show(`Tối đa ${MAX_CHAT_IMAGES} ảnh cho mỗi tin nhắn.`, 'info');
      return;
    }
    if (validFiles.length > remaining) {
      toast.show(
        `Tối đa ${MAX_CHAT_IMAGES} ảnh cho mỗi tin nhắn — các ảnh vượt quá đã được bỏ qua.`,
        'info',
      );
    }

    const targetConversationId = conversationId;
    const picked = validFiles.slice(0, remaining);
    const items: PendingImage[] = picked.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      status: 'uploading',
    }));
    setPendingImages((prev) => [...prev, ...items]);

    await Promise.all(
      picked.map(async (file, index) => {
        const id = items[index].id;
        try {
          const uploaded = await filesApi.upload('chat-images', file);
          if (conversationIdRef.current !== targetConversationId) return;
          setPendingImages((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, status: 'done', url: uploaded.url } : item,
            ),
          );
        } catch (error) {
          if (conversationIdRef.current !== targetConversationId) return;
          setPendingImages((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: 'error' } : item)),
          );
          toast.show(getErrorMessage(error, `Không tải được ảnh ${file.name}`), 'error');
        }
      }),
    );
  }

  function loadOlder() {
    const el = scrollRef.current;
    if (el) keepOffsetRef.current = el.scrollHeight - el.scrollTop;
    void messages.fetchNextPage();
  }

  const peer = conversation.counterpart;
  const seenAt = conversation.counterpartLastReadAt
    ? new Date(conversation.counterpartLastReadAt)
    : null;
  const lastMine = [...ordered]
    .reverse()
    .find((m) => m.senderUserId === myUserId && m.kind !== 'CALL');
  const seenLastMine = Boolean(lastMine && seenAt && seenAt >= new Date(lastMine.createdAt));
  const callBusy = call ? call.state.phase !== 'idle' && call.state.phase !== 'ended' : true;

  return (
    <section
      aria-label={`Trò chuyện với ${peer.fullName}`}
      className="flex h-full min-h-0 flex-col"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5 sm:px-4">
        <Link
          to={basePath}
          aria-label="Quay lại danh sách"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-surface-muted lg:hidden"
        >
          <Icon name="chevron-left" />
        </Link>
        <Avatar name={peer.fullName} src={peer.avatarUrl} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-foreground">{peer.fullName}</h2>
          <p className="truncate text-xs text-muted">
            {viewer === 'owner'
              ? 'Bác sĩ thú y'
              : `Chủ thú cưng${peer.phone ? ` · ${maskDeletedPhone(peer.phone)}` : ''}`}
          </p>
        </div>
        {call && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={callBusy}
              onClick={() => void call.startCall(conversationId, 'AUDIO', peer)}
              aria-label={`Gọi thoại cho ${peer.fullName}`}
              title="Gọi thoại"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="phone" />
            </button>
            <button
              type="button"
              disabled={callBusy}
              onClick={() => void call.startCall(conversationId, 'VIDEO', peer)}
              aria-label={`Gọi video cho ${peer.fullName}`}
              title="Gọi video"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="video" />
            </button>
          </div>
        )}
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto bg-surface-muted/40 px-3 py-4 sm:px-5"
      >
        {messages.isLoading ? (
          <div aria-busy="true" aria-label="Đang tải tin nhắn" className="space-y-3">
            <Skeleton className="h-10 w-2/3 rounded-xl" />
            <Skeleton className="ml-auto h-10 w-1/2 rounded-xl" />
            <Skeleton className="h-16 w-3/5 rounded-xl" />
          </div>
        ) : messages.isError ? (
          <QueryErrorState
            error={messages.error}
            title="Không tải được tin nhắn"
            onRetry={() => void messages.refetch()}
          />
        ) : ordered.length === 0 ? (
          <div
            role="status"
            className="flex h-full flex-col items-center justify-center text-center"
          >
            <span aria-hidden="true" className="text-3xl opacity-60">
              👋
            </span>
            <p className="mt-2 font-medium text-foreground">Bắt đầu cuộc trò chuyện</p>
            <p className="mt-1 max-w-xs text-sm text-muted">
              {viewer === 'owner'
                ? `Gửi câu hỏi hoặc ảnh của bé cho ${peer.fullName}. Trường hợp khẩn cấp, hãy gọi hoặc đến phòng khám ngay.`
                : `Gửi lời dặn dò hoặc hỏi thăm ${peer.fullName} về tình trạng của bé.`}
            </p>
          </div>
        ) : (
          <ol className="space-y-1.5" aria-live="polite" aria-relevant="additions">
            {messages.hasNextPage && (
              <li className="flex justify-center pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  loading={messages.isFetchingNextPage}
                  onClick={loadOlder}
                >
                  Xem tin cũ hơn
                </Button>
              </li>
            )}
            {ordered.map((message, index) => {
              const mine = message.senderUserId === myUserId;
              const prev = ordered[index - 1];
              const showDay = !prev || dayKey(prev.createdAt) !== dayKey(message.createdAt);
              const images = resolveMessageImages(message);
              const hasText = Boolean(message.body?.trim());
              return (
                <li key={message.id}>
                  {showDay && (
                    <p className="py-2 text-center text-xs font-medium text-muted">
                      {formatDayDivider(message.createdAt)}
                    </p>
                  )}
                  {message.kind === 'CALL' ? (
                    <CallLogRow message={message} mine={mine} />
                  ) : (
                    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'flex max-w-[80%] flex-col gap-1 sm:max-w-[70%]',
                          mine ? 'items-end' : 'items-start',
                        )}
                      >
                        <span className="sr-only">{mine ? 'Bạn: ' : `${peer.fullName}: `}</span>
                        {images.length > 0 && (
                          <div
                            className={cn(
                              'overflow-hidden',
                              images.length === 1
                                ? 'max-w-[280px] sm:max-w-[320px]'
                                : images.length === 2
                                  ? 'grid max-w-[320px] grid-cols-2 gap-1.5'
                                  : 'grid max-w-[340px] grid-cols-2 gap-1.5 sm:grid-cols-3',
                            )}
                          >
                            {images.map((url, imgIdx) => (
                              <button
                                key={`${message.id}-img-${imgIdx}`}
                                type="button"
                                onClick={() => setLightbox({ images, index: imgIdx })}
                                aria-label={`Xem ảnh đính kèm ${imgIdx + 1}`}
                                className="block w-full overflow-hidden rounded-xl border border-border/50 bg-surface p-0 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                              >
                                <img
                                  src={url}
                                  alt={`Ảnh đính kèm ${imgIdx + 1}`}
                                  loading="lazy"
                                  onLoad={onMediaLoaded}
                                  className={cn(
                                    'block w-full object-cover transition-transform hover:scale-[1.02]',
                                    images.length === 1
                                      ? 'max-h-72 rounded-xl'
                                      : images.length === 2
                                        ? 'h-40 rounded-lg'
                                        : 'aspect-square rounded-lg',
                                  )}
                                />
                              </button>
                            ))}
                          </div>
                        )}
                        {hasText ? (
                          <div
                            className={cn(
                              'rounded-xl px-3 py-2 text-sm shadow-sm',
                              mine
                                ? 'bg-primary text-primary-foreground'
                                : 'border border-border bg-surface text-foreground',
                            )}
                          >
                            <p className="whitespace-pre-wrap break-words [text-wrap:pretty]">
                              {keepLastWordTogether(message.body ?? '')}
                            </p>
                            <p
                              className={cn(
                                'mt-1 text-right text-base',
                                mine ? 'text-primary-foreground/80' : 'text-muted',
                              )}
                            >
                              {formatMessageTime(message.createdAt)}
                            </p>
                          </div>
                        ) : (
                          <p
                            className={cn(
                              'px-1 text-base text-muted',
                              mine ? 'text-right' : 'text-left',
                            )}
                          >
                            {formatMessageTime(message.createdAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  {mine && message.id === lastMine?.id && seenLastMine && (
                    <p className="mt-0.5 text-right text-base text-muted">Đã xem</p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="shrink-0 border-t border-border bg-surface">
        {pendingImages.length > 0 && (
          <div
            aria-label="Ảnh sắp gửi"
            className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2"
          >
            {pendingImages.map((item) => (
              <div
                key={item.id}
                className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted"
              >
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className={cn(
                    'h-full w-full object-cover',
                    item.status === 'uploading' && 'opacity-50',
                  )}
                />
                {item.status === 'uploading' && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 px-1 text-center text-base font-medium leading-tight text-white">
                    Đang tải…
                  </span>
                )}
                {item.status === 'error' && (
                  <span className="absolute inset-0 flex items-center justify-center bg-danger/70 px-1 text-center text-base font-medium leading-tight text-white">
                    Lỗi
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removePendingImage(item.id)}
                  aria-label={`Bỏ ảnh ${item.name}`}
                  className="absolute right-0.5 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-base leading-none text-white hover:bg-black"
                >
                  ×
                </button>
              </div>
            ))}
            <span className="text-xs text-muted">
              {pendingImages.length}/{MAX_CHAT_IMAGES} ảnh
            </span>
          </div>
        )}

        <form onSubmit={submit} className="flex items-end gap-2 p-2 sm:p-3">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={ACCEPTED_IMAGE_TYPES}
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => void onPickImages(event)}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={isUploading || sendMutation.isPending || pendingImages.length >= MAX_CHAT_IMAGES}
            aria-label="Gửi ảnh"
            title={`Gửi ảnh (tối đa ${MAX_CHAT_IMAGES} ảnh)`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <Icon name="image" />
          </button>
          <label htmlFor={`composer-${conversationId}`} className="sr-only">
            Nội dung tin nhắn
          </label>
          <textarea
            id={`composer-${conversationId}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={2000}
            placeholder={isUploading ? 'Đang tải ảnh lên…' : 'Nhập tin nhắn…'}
            title="Enter để gửi, Shift+Enter để xuống dòng"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <Button
            type="submit"
            aria-label="Gửi tin nhắn"
            disabled={!canSend}
            loading={sendMutation.isPending}
            className="h-11 w-11 shrink-0 px-0"
          >
            {!sendMutation.isPending && <Icon name="send" className="h-4 w-4" />}
          </Button>
        </form>
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh đính kèm"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="flex w-full max-w-4xl items-center justify-between gap-3 pb-3 text-white"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="text-sm font-medium tabular-nums">
              {lightbox.index + 1} / {lightbox.images.length}
            </span>
            <div className="flex items-center gap-3">
              <a
                href={lightbox.images[lightbox.index]}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-white/80 hover:text-white hover:underline"
              >
                Mở tab mới
              </a>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng xem ảnh"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex max-h-[82vh] w-full max-w-4xl items-center justify-center"
            onClick={(event) => event.stopPropagation()}
          >
            {lightbox.images.length > 1 && (
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={() =>
                  setLightbox((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index - 1 + prev.images.length) % prev.images.length,
                        }
                      : null,
                  )
                }
                className="absolute left-2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <Icon name="chevron-left" className="h-5 w-5" />
              </button>
            )}

            <img
              src={lightbox.images[lightbox.index]}
              alt={`Ảnh đính kèm ${lightbox.index + 1}`}
              className="max-h-[82vh] max-w-full rounded-lg object-contain shadow-2xl"
            />

            {lightbox.images.length > 1 && (
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                onClick={() =>
                  setLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null,
                  )
                }
                className="absolute right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <Icon name="chevron-right" className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
