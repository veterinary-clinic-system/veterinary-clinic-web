import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import { ToastProvider } from '@/components/basic';
import { messagingApi } from '@/api/messaging.api';
import { emitWithAck } from '@/api/messaging-socket';
import { CallProvider } from './CallProvider';

vi.mock('@/api/messaging.api', () => ({
  messagingApi: {
    rtcConfig: vi.fn(),
  },
}));

vi.mock('@/api/messaging-socket', () => ({
  emitWithAck: vi.fn(),
}));

const rtcConfigMock = vi.mocked(messagingApi.rtcConfig);
const emitWithAckMock = vi.mocked(emitWithAck);

class FakeMediaStreamTrack {
  id: string;
  kind: 'audio' | 'video';
  enabled = true;
  muted = false;
  onunmute: (() => void) | null = null;
  onmute: (() => void) | null = null;
  onended: (() => void) | null = null;
  private listeners = new Map<string, Set<() => void>>();

  constructor(kind: 'audio' | 'video', id: string) {
    this.kind = kind;
    this.id = id;
  }

  stop = vi.fn();

  addEventListener(type: string, cb: () => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(cb);
  }

  removeEventListener(type: string, cb: () => void) {
    this.listeners.get(type)?.delete(cb);
  }

  trigger(type: string) {
    if (type === 'unmute') {
      this.muted = false;
      this.onunmute?.();
    }
    this.listeners.get(type)?.forEach((cb) => cb());
  }
}

class FakeMediaStream {
  private tracks: FakeMediaStreamTrack[];
  private listeners = new Map<string, Set<() => void>>();

  constructor(tracks: FakeMediaStreamTrack[] = []) {
    this.tracks = [...tracks];
  }

  getTracks() {
    return [...this.tracks];
  }

  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === 'audio');
  }

  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === 'video');
  }

  addTrack(track: FakeMediaStreamTrack) {
    this.tracks.push(track);
    this.listeners.get('addtrack')?.forEach((cb) => cb());
  }

  addEventListener(type: string, cb: () => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(cb);
  }

  removeEventListener(type: string, cb: () => void) {
    this.listeners.get(type)?.delete(cb);
  }
}

class FakeRTCPeerConnection {
  static instances: FakeRTCPeerConnection[] = [];

  config: RTCConfiguration;
  signalingState: RTCSignalingState = 'stable';
  connectionState: RTCPeerConnectionState = 'new';
  iceConnectionState: RTCIceConnectionState = 'new';
  remoteDescription: RTCSessionDescriptionInit | null = null;
  localDescription: RTCSessionDescriptionInit | null = null;

  ontrack: ((event: { track: FakeMediaStreamTrack; streams: FakeMediaStream[] }) => void) | null =
    null;
  onicecandidate: ((event: { candidate: RTCIceCandidate | null }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;

  addTrack = vi.fn();
  addTransceiver = vi.fn();
  createOffer = vi.fn().mockResolvedValue({ type: 'offer', sdp: 'v=0-offer' });
  createAnswer = vi.fn().mockResolvedValue({ type: 'answer', sdp: 'v=0-answer' });
  setLocalDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.localDescription = desc;
  });
  setRemoteDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.remoteDescription = desc;
  });
  addIceCandidate = vi.fn().mockResolvedValue(undefined);
  getSenders = vi.fn(() => []);
  close = vi.fn(() => {
    this.signalingState = 'closed';
  });

  constructor(config: RTCConfiguration = {}) {
    this.config = config;
    FakeRTCPeerConnection.instances.push(this);
  }
}

function createFakeSocket() {
  const handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  return {
    id: 'sock-1',
    on(event: string, fn: (...args: unknown[]) => void) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(fn);
    },
    off(event: string, fn: (...args: unknown[]) => void) {
      handlers.get(event)?.delete(fn);
    },
    emitServer(event: string, payload: unknown) {
      handlers.get(event)?.forEach((fn) => fn(payload));
    },
  };
}

describe('CallProvider & CallOverlay audio playback and WebRTC reliability', () => {
  const originalRTCPeerConnection = globalThis.RTCPeerConnection;
  const originalMediaStream = globalThis.MediaStream;
  const originalMediaDevices = navigator.mediaDevices;
  let playSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    FakeRTCPeerConnection.instances = [];
    globalThis.RTCPeerConnection = FakeRTCPeerConnection as unknown as typeof RTCPeerConnection;
    globalThis.MediaStream = FakeMediaStream as unknown as typeof MediaStream;
    playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(() => Promise.resolve());
    rtcConfigMock.mockResolvedValue({
      iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }],
    });
    emitWithAckMock.mockResolvedValue({ ok: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockResolvedValue(new FakeMediaStream([new FakeMediaStreamTrack('audio', 'local-a1')])),
      },
    });
  });

  afterEach(() => {
    cleanup();
    playSpy.mockRestore();
    globalThis.RTCPeerConnection = originalRTCPeerConnection;
    globalThis.MediaStream = originalMediaStream;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
  });

  it('plays remote audio via dedicated non-hidden <audio> element even during a video call without remote camera and recovers from autoplay NotAllowedError', async () => {
    const socket = createFakeSocket();
    const autoplayErr = Object.assign(new Error('Autoplay blocked'), { name: 'NotAllowedError' });
    playSpy.mockRejectedValueOnce(autoplayErr).mockResolvedValue(undefined);

    render(
      <ToastProvider>
        <CallProvider socket={socket as unknown as Socket}>
          <div>app</div>
        </CallProvider>
      </ToastProvider>,
    );

    socket.emitServer('call:incoming', {
      callId: 'call-vid-1',
      conversationId: 'conv-1',
      media: 'VIDEO',
      caller: { userId: 'u-caller', fullName: 'BS. Lê Văn An', avatarUrl: null },
    });

    fireEvent.click(await screen.findByRole('button', { name: /Nghe máy/i }));

    await waitFor(() => {
      expect(emitWithAckMock).toHaveBeenCalledWith('call:accept', { callId: 'call-vid-1' });
    });

    const pc = FakeRTCPeerConnection.instances[0];
    expect(pc).toBeDefined();
    // Callee không tạo transceiver recvonly dư trước khi nhận offer.
    expect(pc.addTransceiver).not.toHaveBeenCalled();

    const remoteAudioTrack = new FakeMediaStreamTrack('audio', 'remote-a1');
    const remoteStream = new FakeMediaStream([remoteAudioTrack]);
    pc.ontrack?.({ track: remoteAudioTrack, streams: [remoteStream] });

    const audioEl = screen.getByTestId('remote-call-audio') as HTMLAudioElement;
    expect(audioEl.className).not.toContain('hidden');
    expect(audioEl.muted).toBe(false);
    expect(audioEl.volume).toBe(1);

    // Khi trình duyệt chặn tự phát âm thanh -> hiện nút bật loa, bấm vào sẽ gọi play() lại và ẩn cảnh báo.
    const unlockBtn = await screen.findByRole('button', {
      name: /Bấm để bật âm thanh cuộc gọi/i,
    });
    fireEvent.click(unlockBtn);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Bấm để bật âm thanh cuộc gọi/i })).toBeNull();
    });
    expect(playSpy).toHaveBeenCalledTimes(2);

    // Remote video trong cuộc gọi video không bị ẩn bằng CSS hidden (display:none) và luôn muted.
    const videoEl = document.querySelector('video') as HTMLVideoElement;
    expect(videoEl).toBeTruthy();
    expect(videoEl.muted).toBe(true);
    expect(videoEl.className).not.toContain('hidden');
  });

  it('does not abort accept() when mediaDevices is unavailable (synchronous stateRef) and ignores single bad ICE candidates without hanging up', async () => {
    const socket = createFakeSocket();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });
    rtcConfigMock.mockRejectedValueOnce(new Error('network blip'));

    render(
      <ToastProvider>
        <CallProvider socket={socket as unknown as Socket}>
          <div>app</div>
        </CallProvider>
      </ToastProvider>,
    );

    socket.emitServer('call:incoming', {
      callId: 'call-audio-1',
      conversationId: 'conv-1',
      media: 'AUDIO',
      caller: { userId: 'u-caller', fullName: 'Nguyễn Minh Anh', avatarUrl: null },
    });

    fireEvent.click(await screen.findByRole('button', { name: /Nghe máy/i }));

    await waitFor(() => {
      expect(emitWithAckMock).toHaveBeenCalledWith('call:accept', { callId: 'call-audio-1' });
    });

    const pc = FakeRTCPeerConnection.instances[0];
    expect(pc).toBeDefined();
    // Dùng STUN dự phòng khi /messaging/rtc-config lỗi thay vì iceServers rỗng.
    expect((pc.config.iceServers ?? []).length).toBeGreaterThan(0);

    // Giả lập candidate mDNS/IPv6 lỗi sau offer -> KHÔNG được gọi call:end MEDIA_ERROR.
    pc.addIceCandidate.mockRejectedValueOnce(new Error('Unsupported mDNS candidate'));

    socket.emitServer('call:signal', {
      callId: 'call-audio-1',
      data: { description: { type: 'offer', sdp: 'v=0-remote-offer' } },
    });
    socket.emitServer('call:signal', {
      callId: 'call-audio-1',
      data: { candidate: { candidate: 'candidate:bad .local', sdpMid: '0', sdpMLineIndex: 0 } },
    });

    await waitFor(() => {
      expect(pc.setRemoteDescription).toHaveBeenCalledWith({
        type: 'offer',
        sdp: 'v=0-remote-offer',
      });
      expect(pc.createAnswer).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(pc.addIceCandidate).toHaveBeenCalledTimes(1);
    });

    expect(emitWithAckMock).not.toHaveBeenCalledWith('call:end', {
      callId: 'call-audio-1',
      reason: 'MEDIA_ERROR',
    });

    // iceconnectionstatechange = connected cũng chuyển cuộc gọi sang trạng thái active.
    pc.iceConnectionState = 'connected';
    pc.oniceconnectionstatechange?.();

    expect(await screen.findByText(/0:00/)).toBeTruthy();
  });
});
