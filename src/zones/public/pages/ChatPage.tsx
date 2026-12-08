import { ChangeEvent, FormEvent, Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { branchesApi } from '@/api/branches.api';
import { Link } from 'react-router-dom';
import { aiChatApi, AiChatBooking, AiChatDraft, AiChatResponse } from '@/api/prescreening.api';
import { filesApi } from '@/api/files.api';
import { Alert, Avatar, Button, Icon, TriageBadge, cn } from '@/components/basic';
import type { IconName } from '@/components/basic/Icon';
import { useAuth } from '@/context/AuthContext';
import { Role } from '@/types/enums';
import { getErrorMessage } from '@/utils/errors';
import { formatWeekdayDateTimeVN } from '@/utils/format';

interface DisplayMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  videos?: string[];
  response?: AiChatResponse;
}

interface PendingAttachment {
  id: string;
  file: File;
  type: 'image' | 'video';
  previewUrl: string;
}

// Khớp giới hạn của backend: /files/upload (loại tệp, dung lượng) và /ai-chat (số lượng).
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const MAX_IMAGES = 5;
const MAX_VIDEOS = 2;
const MAX_IMAGE_MB = 8;
const MAX_VIDEO_MB = 100;
/** Khớp `@MaxLength(2000)` của POST /ai-chat - chặn ngay ở ô nhập thay vì nhận lỗi 400. */
const MAX_MESSAGE_LENGTH = 2000;

/**
 * Trợ lý trả về dòng mở đầu bằng emoji (🩺, 📋, 🔍...). Máy không có font emoji (Linux,
 * Chromium tối giản) vẽ chúng thành ô vuông rỗng - đổi sang icon SVG của hệ thống.
 */
const EMOJI_ICONS: Array<[string, IconName, string]> = [
  ['🩺', 'stethoscope', 'text-primary'],
  ['📋', 'clipboard-check', 'text-primary'],
  ['🔍', 'search', 'text-primary'],
  ['💡', 'info', 'text-warning'],
  ['👉', 'arrow-right', 'text-primary'],
  ['📷', 'image', 'text-primary'],
  ['🎥', 'video', 'text-primary'],
  ['👁', 'search', 'text-primary'],
  ['⚠️', 'alert', 'text-warning'],
  ['⚠', 'alert', 'text-warning'],
  ['ℹ️', 'info', 'text-primary'],
  ['✅', 'check', 'text-success'],
  ['🎉', 'check', 'text-success'],
  ['💉', 'syringe', 'text-primary'],
  ['🐶', 'paw', 'text-primary'],
  ['🐱', 'paw', 'text-primary'],
  ['🐾', 'paw', 'text-primary'],
  ['☎', 'phone', 'text-primary'],
  ['🕘', 'clock', 'text-primary'],
];

function splitLeadingEmoji(line: string): { icon?: [IconName, string]; rest: string } {
  const indent = line.match(/^\s*/)?.[0] ?? '';
  const body = line.slice(indent.length);
  for (const [emoji, icon, tone] of EMOJI_ICONS) {
    if (body.startsWith(emoji)) {
      return { icon: [icon, tone], rest: indent + body.slice(emoji.length).replace(/^️/, '').trimStart() };
    }
  }
  return { rest: line };
}

/** Emoji lẻ giữa câu ("... nhé 🐾") cũng bỏ đi vì cùng lý do. */
function stripInlineEmoji(text: string): string {
  return text.replace(/\s*\p{Extended_Pictographic}️?/gu, '');
}

const WELCOME_MESSAGE: DisplayMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Xin chào! Em là **Trợ lý AI VetCare**.\n\n' +
    '1. **Đánh giá sơ bộ sức khỏe**: mô tả triệu chứng, hoặc gửi ảnh/video của bé.\n' +
    '2. **Đặt lịch khám tự động**: em sẽ hỏi những thông tin còn thiếu rồi đặt lịch ngay.\n' +
    '3. **Lịch tiêm phòng, lịch tái khám**: tra cứu khi bạn đã đăng nhập.\n\n' +
    'Xác nhận lịch hẹn, nhắc lịch tiêm và nhắc tái khám được gửi qua **Zalo** và **Gmail**.',
};

const SUGGESTED_QUESTIONS = [
  'Bé cún nhà em bị nôn mửa và bỏ ăn 2 ngày nay, có nguy hiểm không?',
  'Mèo bị ngứa và rụng lông thành từng mảng tròn, nên làm gì?',
  'Tôi muốn đặt lịch khám tổng quát cho bé mèo tại chi nhánh Quận 1 vào sáng mai',
  'Lịch tiêm phòng cho chó con gồm những mũi nào?',
];

const QUICK_ACTIONS: Array<{ label: string; message: string; icon: 'calendar' | 'syringe' | 'stethoscope' }> = [
  { label: 'Đặt lịch khám', message: 'Tôi muốn đặt lịch khám cho bé', icon: 'calendar' },
  { label: 'Lịch tiêm phòng', message: 'Bé nhà em có lịch tiêm vắc-xin nào sắp tới không?', icon: 'syringe' },
  { label: 'Lịch tái khám', message: 'Kiểm tra lịch tái khám cho bé', icon: 'stethoscope' },
];

/** Markdown tối giản mà trợ lý dùng: **đậm**, _nghiêng_, và dòng "---" ngăn đoạn. */
function renderRichText(content: string): ReactNode {
  return content.split('\n').map((line, lineIndex, lines) => {
    if (line.trim() === '---') {
      return <hr key={lineIndex} className="my-2 border-border" />;
    }
    const { icon, rest } = splitLeadingEmoji(line);
    const parts = stripInlineEmoji(rest).split(/(\*\*[^*]+\*\*|(?<![\p{L}\d])_[^_]+_(?![\p{L}\d]))/u).map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={index} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.length > 2 && part.startsWith('_') && part.endsWith('_')) {
        return (
          <em key={index} className="text-muted">
            {part.slice(1, -1)}
          </em>
        );
      }
      return <Fragment key={index}>{part}</Fragment>;
    });
    return (
      <Fragment key={lineIndex}>
        {icon && (
          <Icon name={icon[0]} className={cn('mr-1.5 inline-block h-4 w-4 -translate-y-px align-middle', icon[1])} />
        )}
        {parts}
        {lineIndex < lines.length - 1 && '\n'}
      </Fragment>
    );
  });
}

function formatDateTime(iso: string): string {
  return formatWeekdayDateTimeVN(iso);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const CHANNEL_LABEL: Record<string, string> = { ZALO: 'Zalo', EMAIL: 'Gmail', SMS: 'SMS', PUSH: 'Thông báo app' };

function BookingCard({ booking, notifications }: { booking: AiChatBooking; notifications: AiChatResponse['notifications'] }) {
  return (
    <div className="mt-1 rounded-xl border border-success/40 bg-success-soft p-4 text-foreground">
      <p className="flex items-center gap-2 font-semibold text-success">
        <Icon name="check" className="h-4 w-4" />
        Đã đặt lịch thành công
      </p>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
        <div>
          <dt className="inline text-muted">Bé: </dt>
          <dd className="inline font-semibold">{booking.petName}</dd>
        </div>
        <div>
          <dt className="inline text-muted">Thời gian: </dt>
          <dd className="inline font-semibold">{formatDateTime(booking.startAt)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="inline text-muted">Chi nhánh: </dt>
          <dd className="inline font-semibold">
            {booking.branchName} <span className="font-normal text-muted">- {booking.branchAddress}</span>
          </dd>
        </div>
        <div>
          <dt className="inline text-muted">Dịch vụ: </dt>
          <dd className="inline font-semibold">{booking.serviceName}</dd>
        </div>
        {booking.doctorName && (
          <div>
            <dt className="inline text-muted">Bác sĩ khám: </dt>
            <dd className="inline font-semibold">{booking.doctorName}</dd>
          </div>
        )}
        <div>
          <dt className="inline text-muted">Mã lịch hẹn: </dt>
          <dd className="inline font-mono font-semibold">#{booking.code}</dd>
        </div>
      </dl>

      <ul className="mt-3 flex flex-wrap gap-2 border-t border-success/20 pt-3" aria-label="Kết quả gửi xác nhận">
        {(notifications?.deliveries ?? []).map((delivery) => {
          const sent = delivery.status === 'SENT';
          return (
            <li
              key={delivery.channel}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-base font-medium',
                sent ? 'bg-surface text-success' : 'bg-warning-soft text-warning',
              )}
            >
              <Icon name={delivery.channel === 'EMAIL' ? 'mail' : 'phone'} className="h-3.5 w-3.5" />
              {CHANNEL_LABEL[delivery.channel] ?? delivery.channel}: {sent ? 'đã gửi' : 'chưa gửi được, sẽ thử lại'}
            </li>
          );
        })}
        {!notifications?.deliveries.length && (
          <li className="text-base text-warning">Chưa gửi được tin xác nhận - lễ tân sẽ liên hệ lại.</li>
        )}
      </ul>
      {notifications?.simulated && (
        <p className="mt-2 text-base text-muted">Môi trường thử nghiệm: tin nhắn chỉ được ghi log, chưa gửi thật.</p>
      )}
    </div>
  );
}

export function ChatPage() {
  const { user } = useAuth();
  const isOwner = user?.role === Role.PET_OWNER;

  const [messages, setMessages] = useState<DisplayMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState<AiChatDraft | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const sessionEpochRef = useRef(0);

  // Chỉ cuộn KHUNG CHAT tới tin mới nhất. scrollIntoView cuộn cả cửa sổ, kéo trang xuống tận
  // footer và làm khung chat co lại trên màn hình thấp.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, isUploadingFiles, isSendingMessage]);

  // Giải phóng ảnh xem trước còn treo khi rời trang.
  useEffect(() => () => attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.previewUrl)), []);

  const queryClient = useQueryClient();
  const mutation = useMutation({ mutationFn: aiChatApi.send });
  const busy = isSendingMessage || isUploadingFiles;

  function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const accepted: PendingAttachment[] = [];
    const problems: string[] = [];
    let images = attachments.filter((a) => a.type === 'image').length;
    let videos = attachments.filter((a) => a.type === 'video').length;

    for (const file of files) {
      const isImage = IMAGE_TYPES.includes(file.type);
      const isVideo = VIDEO_TYPES.includes(file.type);
      const sizeMb = file.size / 1024 / 1024;
      if (!isImage && !isVideo) {
        problems.push(`${file.name}: chỉ nhận ảnh JPG/PNG/WEBP hoặc video MP4/MOV/WEBM`);
      } else if (isImage && sizeMb > MAX_IMAGE_MB) {
        problems.push(`${file.name}: ảnh vượt quá ${MAX_IMAGE_MB} MB`);
      } else if (isVideo && sizeMb > MAX_VIDEO_MB) {
        problems.push(`${file.name}: video vượt quá ${MAX_VIDEO_MB} MB`);
      } else if (isImage && images >= MAX_IMAGES) {
        problems.push(`Tối đa ${MAX_IMAGES} ảnh mỗi lần gửi`);
      } else if (isVideo && videos >= MAX_VIDEOS) {
        problems.push(`Tối đa ${MAX_VIDEOS} video mỗi lần gửi`);
      } else {
        if (isImage) images += 1;
        else videos += 1;
        accepted.push({
          id: crypto.randomUUID(),
          file,
          type: isVideo ? 'video' : 'image',
          previewUrl: URL.createObjectURL(file),
        });
      }
    }

    setAttachments((prev) => [...prev, ...accepted]);
    setError(problems.length > 0 ? [...new Set(problems)].join('. ') : null);
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function clearAttachments() {
    attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.previewUrl));
    setAttachments([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function startNewSession() {
    // Tăng epoch để mọi upload hoặc response từ phiên cũ còn in-flight đều bị bỏ qua.
    sessionEpochRef.current += 1;
    clearAttachments();
    setMessages([WELCOME_MESSAGE]);
    setSessionId(undefined);
    setDraft(undefined);
    setInput('');
    setError(null);
    setIsUploadingFiles(false);
    setIsSendingMessage(false);
    mutation.reset();
    inputRef.current?.focus();
  }

  async function uploadPendingFiles(
    filesToUpload: PendingAttachment[],
    requestEpoch: number,
  ): Promise<{ images: string[]; videos: string[] } | null> {
    setIsUploadingFiles(true);
    try {
      const uploaded = await Promise.all(
        filesToUpload.map(async (att) => ({
          type: att.type,
          url: (await filesApi.upload(att.type === 'image' ? 'symptom-photos' : 'symptom-videos', att.file)).url,
        })),
      );
      if (sessionEpochRef.current !== requestEpoch) {
        return null;
      }
      const uploadedIds = new Set(filesToUpload.map((item) => item.id));
      filesToUpload.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setAttachments((prev) => prev.filter((item) => !uploadedIds.has(item.id)));
      return {
        images: uploaded.filter((u) => u.type === 'image').map((u) => u.url),
        videos: uploaded.filter((u) => u.type === 'video').map((u) => u.url),
      };
    } finally {
      if (sessionEpochRef.current === requestEpoch) {
        setIsUploadingFiles(false);
      }
    }
  }

  async function send(text: string) {
    const trimmed = text.trim();
    const pendingFiles = attachmentsRef.current;
    if ((!trimmed && pendingFiles.length === 0) || busy) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setError(
        `Tin nhắn quá dài (${trimmed.length.toLocaleString('vi-VN')} ký tự) - bạn vui lòng rút gọn dưới ` +
          `${MAX_MESSAGE_LENGTH.toLocaleString('vi-VN')} ký tự.`,
      );
      return;
    }

    const requestEpoch = sessionEpochRef.current;
    const currentSessionId = sessionId;
    const currentDraft = draft;
    setError(null);
    let media = { images: [] as string[], videos: [] as string[] };
    if (pendingFiles.length > 0) {
      try {
        const uploaded = await uploadPendingFiles(pendingFiles, requestEpoch);
        if (!uploaded || sessionEpochRef.current !== requestEpoch) return;
        media = uploaded;
      } catch (uploadError) {
        if (sessionEpochRef.current !== requestEpoch) return;
        setError(getErrorMessage(uploadError, 'Không tải lên được ảnh/video. Vui lòng thử lại.'));
        return;
      }
    }

    if (sessionEpochRef.current !== requestEpoch) return;

    const content =
      trimmed || (media.videos.length > 0 ? 'Em gửi video tình trạng của bé' : 'Em gửi ảnh triệu chứng của bé');
    const userMessageId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      {
        id: userMessageId,
        role: 'user',
        content,
        images: media.images.length > 0 ? media.images : undefined,
        videos: media.videos.length > 0 ? media.videos : undefined,
      },
    ]);
    setInput('');
    setIsSendingMessage(true);

    mutation.mutate(
      {
        sessionId: currentSessionId,
        message: content,
        images: media.images,
        videos: media.videos,
        draft: currentDraft,
      },
      {
        onSuccess: (response) => {
          if (sessionEpochRef.current !== requestEpoch) return;
          setIsSendingMessage(false);
          setSessionId(response.sessionId);
          setDraft(response.draft);
          if (response.booking) {
            // Trợ lý vừa tạo lịch (và có thể cả hồ sơ bé mới): danh sách lịch/bé đang cache phải
            // tải lại, nếu không khách mở "Lịch hẹn" sẽ không thấy lịch vừa đặt.
            void queryClient.invalidateQueries({ queryKey: ['appointments'] });
            void queryClient.invalidateQueries({ queryKey: ['pets', 'mine'] });
          }
          setMessages((prev) => [
            ...prev,
            { id: crypto.randomUUID(), role: 'assistant', content: response.reply, response },
          ]);
          inputRef.current?.focus();
        },
        onError: (sendError) => {
          if (sessionEpochRef.current !== requestEpoch) return;
          setIsSendingMessage(false);
          // Không để lại bong bóng của tin gửi thất bại; trả chữ về ô nhập để khách sửa/gửi lại.
          setMessages((prev) => prev.filter((m) => m.id !== userMessageId));
          setInput(trimmed);
          setError(getErrorMessage(sendError, 'Không gửi được tin nhắn. Vui lòng thử lại.'));
        },
      },
    );
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(input);
  }

  const lastMessageId = messages[messages.length - 1]?.id;
  const hasStartedChat = messages.length > 1;

  return (
    <div className="pet-chat mx-auto flex h-full min-h-0 w-full max-w-4xl flex-1 flex-col overflow-hidden px-3 py-2 sm:px-4 sm:py-3">
      <div className="flex shrink-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-10 sm:w-10"
          >
            <Icon name="sparkles" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
              Trợ lý AI sức khỏe &amp; đặt lịch
            </h1>
            {!hasStartedChat && (
              <p className="mt-0.5 hidden text-xs leading-relaxed text-muted sm:block">
                Mô tả triệu chứng, gửi ảnh hoặc video để sàng lọc sơ bộ và hỗ trợ đặt lịch khám.
              </p>
            )}
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={startNewSession}
          className="shrink-0"
          title="Bắt đầu cuộc trò chuyện mới và xóa ngữ cảnh hiện tại"
        >
          <Icon name="plus" className="h-4 w-4" />
          Phiên mới
        </Button>
      </div>

      {!hasStartedChat && (
        <Alert tone="warning" className="mt-2.5 shrink-0 py-2 text-xs">
          Đánh giá của AI chỉ mang tính sàng lọc ban đầu. Nếu bé khó thở, co giật hoặc chảy máu, hãy đưa bé tới phòng
          khám ngay.
        </Alert>
      )}

      {!isOwner && !hasStartedChat && (
        <p className="mt-2 shrink-0 text-xs text-muted">
          <Link to="/login" state={{ from: { pathname: '/chat' } }} className="font-semibold text-primary hover:underline">
            Đăng nhập
          </Link>{' '}
          để trợ lý dùng hồ sơ bé có sẵn và tra cứu lịch tiêm, lịch tái khám.
        </p>
      )}

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Nội dung trò chuyện"
        className="scrollbar-thin mt-2.5 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-3.5 shadow-sm sm:p-5"
      >
        {messages.map((message) => {
          const isUser = message.role === 'user';
          const response = message.response;
          const isLatest = message.id === lastMessageId;

          return (
            <div key={message.id} className={cn('flex gap-3', isUser && 'flex-row-reverse')}>
              {isUser ? (
                <Avatar name="Bạn" size="sm" />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
                >
                  <Icon name="sparkles" className="h-4 w-4" />
                </span>
              )}

              <div
                className={cn(
                  'flex w-fit min-w-0 max-w-[85%] flex-col gap-2 rounded-2xl px-4 py-3 text-sm shadow-sm sm:max-w-[78%]',
                  isUser ? 'bg-primary text-primary-foreground' : 'border border-border bg-surface-muted text-foreground',
                )}
              >
                {response?.triage && (
                  <div>
                    <TriageBadge color={response.triage.priorityColor} />
                  </div>
                )}

                {message.images && (
                  <div className="flex flex-wrap gap-2">
                    {message.images.map((url) => (
                      <a key={url} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg">
                        <img src={url} alt="Ảnh triệu chứng" className="h-28 w-28 object-cover sm:h-36 sm:w-36" loading="lazy" />
                      </a>
                    ))}
                  </div>
                )}
                {message.videos?.map((url, index) => (
                  <div key={url} className="flex flex-col gap-1.5">
                    <video src={url} controls preload="metadata" className="max-h-56 w-64 max-w-full rounded-lg bg-black/80" />
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        'inline-flex items-center gap-1.5 text-xs font-medium underline-offset-2 hover:underline',
                        isUser ? 'text-primary-foreground/90' : 'text-primary',
                      )}
                    >
                      <Icon name="video" className="h-3.5 w-3.5" />
                      Video {index + 1} đã gửi
                    </a>
                  </div>
                ))}

                <div className="whitespace-pre-wrap leading-relaxed">{renderRichText(message.content)}</div>

                {response?.booking && <BookingCard booking={response.booking} notifications={response.notifications} />}

                {response?.requiresLogin && !isOwner && (
                  <div>
                    <Link
                      to="/login"
                      state={{ from: { pathname: '/chat' } }}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      <Icon name="user" className="h-3.5 w-3.5" />
                      Đăng nhập để xem lịch của bé
                    </Link>
                  </div>
                )}

                {isLatest && response?.triage?.priorityColor === 'RED' && <EmergencyCallButtons />}

                {isLatest &&
                  response &&
                  response.quickReplies.length > 0 &&
                  (() => {
                    const isRed = response.triage?.priorityColor === 'RED';
                    const uniqueReplies = Array.from(new Set(response.quickReplies)).filter(
                      (reply) => !(isRed && reply.toLowerCase().includes('đặt lịch')),
                    );
                    if (uniqueReplies.length === 0) return null;
                    return (
                      <div className="flex flex-wrap gap-2 pt-1" aria-label="Trả lời nhanh">
                        {uniqueReplies.map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            disabled={busy}
                            onClick={() => void send(reply)}
                            className="rounded-full border border-primary/40 bg-surface px-3 py-1 text-xs font-medium text-primary transition hover:bg-primary/10 disabled:opacity-50"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                {isLatest &&
                  response?.suggestBooking &&
                  !response.booking &&
                  response.triage?.priorityColor !== 'RED' && (
                  <Link to="/booking" className="text-xs font-medium text-muted underline-offset-2 hover:text-primary hover:underline">
                    Hoặc tự chọn bác sĩ & giờ khám
                  </Link>
                )}
              </div>
            </div>
          );
        })}

        {messages.length === 1 && (
          <div className="mt-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Gợi ý câu hỏi</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SUGGESTED_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => void send(question)}
                  className="rounded-xl border border-border bg-surface p-3 text-left text-xs text-foreground transition hover:border-primary/40 hover:bg-primary/5 sm:text-sm"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        )}

        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted" role="status">
            <Icon name="sparkles" className="h-4 w-4 animate-pulse text-primary" />
            {isUploadingFiles ? 'Đang tải ảnh/video lên...' : 'Trợ lý đang phân tích...'}
          </div>
        )}
      </div>

      {error && (
        <Alert tone="danger" className="mt-2 shrink-0 py-2 text-xs">
          {error}
        </Alert>
      )}

      {attachments.length > 0 && (
        <div className="mt-2 shrink-0 rounded-2xl border border-border bg-surface p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-foreground">Tệp đính kèm ({attachments.length})</span>
            <button type="button" onClick={clearAttachments} className="text-muted hover:text-danger">
              Xóa tất cả
            </button>
          </div>
          <ul className="mt-1.5 flex max-h-24 flex-wrap gap-2 overflow-y-auto">
            {attachments.map((att) => (
              <li
                key={att.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted p-1 pr-2 text-xs"
              >
                {att.type === 'image' ? (
                  <img src={att.previewUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                ) : (
                  <video src={att.previewUrl} muted className="h-10 w-10 rounded-lg bg-foreground object-cover" />
                )}
                <span className="flex max-w-[160px] flex-col">
                  <span className="truncate font-medium text-foreground">{att.file.name}</span>
                  <span className="text-base text-muted">
                    {formatFileSize(att.file.size)} · {att.type === 'image' ? 'Ảnh' : 'Video'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  aria-label={`Bỏ ${att.file.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                >
                  <Icon name="close" className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-2 shrink-0">
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-1.5 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40">
          <input
            ref={fileInputRef}
            type="file"
            accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(',')}
            multiple
            className="hidden"
            onChange={handleFileSelect}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            aria-label="Đính kèm ảnh hoặc video triệu chứng"
            title="Đính kèm ảnh hoặc video triệu chứng"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted transition hover:bg-surface-muted hover:text-primary disabled:opacity-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
              />
            </svg>
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(event) => setInput(event.target.value.slice(0, MAX_MESSAGE_LENGTH))}
            aria-label="Tin nhắn cho trợ lý"
            placeholder={
              attachments.length > 0
                ? 'Mô tả thêm về ảnh/video (hoặc bấm Gửi)...'
                : 'Mô tả triệu chứng của bé, hoặc nhắn để đặt lịch khám...'
            }
            className="min-w-0 flex-1 bg-transparent px-2 text-base text-foreground placeholder:text-muted focus:outline-none"
          />
          <Button
            type="submit"
            size="md"
            disabled={(!input.trim() && attachments.length === 0) || busy}
            loading={busy}
            className="rounded-xl px-5 font-semibold"
          >
            Gửi
          </Button>
        </div>
        {input.length > MAX_MESSAGE_LENGTH * 0.8 && (
          <p
            className={cn(
              'mt-1 px-2 text-right text-base',
              input.length >= MAX_MESSAGE_LENGTH ? 'text-danger' : 'text-muted',
            )}
            aria-live="polite"
          >
            {input.length.toLocaleString('vi-VN')}/{MAX_MESSAGE_LENGTH.toLocaleString('vi-VN')} ký tự
          </p>
        )}
      </form>

      {!hasStartedChat && (
        <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1.5 px-1 text-base">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={busy}
              onClick={() => void send(action.message)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-foreground transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
            >
              <Icon name={action.icon} className="h-3.5 w-3.5" />
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Ca Đỏ - Cấp cứu: nút gọi thẳng hotline từng chi nhánh (tel:), không bắt khách tự tra số. */
function EmergencyCallButtons() {
  const { data: branches } = useQuery({ queryKey: ['branches'], queryFn: branchesApi.list });
  const withPhone = (branches ?? []).filter((branch) => branch.phone);
  if (withPhone.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1" aria-label="Gọi hotline cấp cứu">
      {withPhone.map((branch) => (
        <a
          key={branch.id}
          href={`tel:${branch.phone.replace(/\s/g, '')}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-danger px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
        >
          <Icon name="phone" className="h-3.5 w-3.5" />
          Gọi cấp cứu {branch.branchName.replace(/^Phòng khám thú y\s*/i, '')} · {branch.phone}
        </a>
      ))}
    </div>
  );
}
