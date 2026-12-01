import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conversation } from '@/api/messaging.api';
import { ToastProvider } from '@/components/basic';
import { MessageThread } from './MessageThread';

const uploadMock = vi.fn();
const messagesMock = vi.fn();
const markReadMock = vi.fn();
const sendMock = vi.fn();

vi.mock('@/api/files.api', () => ({
  filesApi: {
    upload: (...args: unknown[]) => uploadMock(...args),
  },
}));

vi.mock('@/api/messaging.api', () => ({
  MESSAGING_PAGE_SIZE: 30,
  messagingKeys: {
    conversations: () => ['messaging', 'conversations'],
    messages: (id: string) => ['messaging', 'messages', id],
    unread: () => ['messaging', 'unread'],
  },
  messagingApi: {
    messages: (...args: unknown[]) => messagesMock(...args),
    markRead: (...args: unknown[]) => markReadMock(...args),
    send: (...args: unknown[]) => sendMock(...args),
  },
  resolveMessageImages: (message: { imageUrls?: string[]; imageUrl?: string | null }) =>
    message.imageUrls?.length ? message.imageUrls : message.imageUrl ? [message.imageUrl] : [],
}));

vi.mock('@/components/calls/call-context', () => ({
  useCall: () => null,
}));

function makeConversation(id: string, name: string): Conversation {
  return {
    id,
    counterpart: {
      id: `doc-${id}`,
      userId: `doc-user-${id}`,
      role: 'DOCTOR',
      fullName: name,
      avatarUrl: null,
      phone: null,
    },
    lastMessageAt: null,
    lastMessagePreview: null,
    unreadCount: 0,
    counterpartLastReadAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
  };
}

const createObjectUrlSpy = vi.fn(() => 'blob:preview-1');
const revokeObjectUrlSpy = vi.fn();

beforeEach(() => {
  uploadMock.mockReset();
  messagesMock.mockReset();
  markReadMock.mockReset();
  sendMock.mockReset();
  createObjectUrlSpy.mockClear();
  revokeObjectUrlSpy.mockClear();
  messagesMock.mockResolvedValue([]);
  markReadMock.mockResolvedValue(undefined);
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: createObjectUrlSpy,
    revokeObjectURL: revokeObjectUrlSpy,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MessageThread image validation & conversation switch cleanup (FIX-09)', () => {
  it('rejects image/gif files and only accepts JPG, PNG, WebP', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <MemoryRouter>
            <MessageThread
              conversation={makeConversation('conv-1', 'BS. Lan')}
              myUserId="owner-1"
              viewer="owner"
              basePath="/my/messages"
            />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.accept).toBe('image/jpeg,image/png,image/webp');

    const gifFile = new File(['GIF89a'], 'funny.gif', { type: 'image/gif' });
    fireEvent.change(fileInput, { target: { files: [gifFile] } });

    expect(await screen.findByText('Chỉ hỗ trợ tệp hình ảnh (JPG, PNG, WebP).')).toBeTruthy();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it('clears pendingImages and revokes object URLs when conversationId changes', async () => {
    uploadMock.mockResolvedValue({ url: 'https://cdn.example.com/chat/1.png' });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const renderTree = (conversation: Conversation) => (
      <QueryClientProvider client={client}>
        <ToastProvider>
          <MemoryRouter>
            <MessageThread
              conversation={conversation}
              myUserId="owner-1"
              viewer="owner"
              basePath="/my/messages"
            />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    );

    const { container, rerender } = render(renderTree(makeConversation('conv-1', 'BS. Lan')));

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File(['png-bytes'], 'pet.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    await waitFor(() => {
      expect(uploadMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByLabelText('Ảnh sắp gửi')).toBeTruthy();

    rerender(renderTree(makeConversation('conv-2', 'BS. Minh')));

    await waitFor(() => {
      expect(screen.queryByLabelText('Ảnh sắp gửi')).toBeNull();
    });
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:preview-1');
  });
});
