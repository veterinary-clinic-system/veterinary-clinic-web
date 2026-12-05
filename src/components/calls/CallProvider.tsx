import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { CallMedia, CallStatus, messagingApi } from '@/api/messaging.api';
import { emitWithAck } from '@/api/messaging-socket';
import { useToast } from '@/components/basic';
import { CallContext, CallContextValue } from './call-context';
import { CallOverlay } from './CallOverlay';
import { CallPeer, CallState, IDLE_CALL, SignalPayload, endedTextFor } from './call-types';

/** Màn hình "đã kết thúc" hiện bao lâu rồi tự đóng. */
const ENDED_SCREEN_MS = 2500;

/** STUN dự phòng khi không tải được cấu hình từ máy chủ (không lưu cache để lần sau thử lại). */
const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: ['stun:stun.cloudflare.com:3478'] },
];

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

interface IncomingEvent {
  callId: string;
  conversationId: string;
  media: CallMedia;
  caller: { userId: string; fullName: string; avatarUrl: string | null };
}

async function acquireMedia(media: CallMedia): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const attempts: MediaStreamConstraints[] =
    media === 'VIDEO'
      ? [
          { audio: AUDIO_CONSTRAINTS, video: true },
          { audio: true, video: true },
          // Không có camera thì thử chỉ micro - gọi video vẫn nghe/xem được bên kia.
          { audio: AUDIO_CONSTRAINTS, video: false },
          { audio: true, video: false },
          { audio: false, video: true },
        ]
      : [
          { audio: AUDIO_CONSTRAINTS, video: false },
          { audio: true, video: false },
        ];

  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      stream.getAudioTracks().forEach((track) => {
        track.enabled = true;
      });
      return stream;
    } catch {
      // Thử phương án dự phòng tiếp theo.
    }
  }
  return null;
}

function trackIdsKey(tracks: MediaStreamTrack[]): string {
  return tracks.map((track) => track.id).sort().join(',');
}

/** Đọc qua hàm để TypeScript không thu hẹp signalingState qua các lần await. */
function isPeerOpen(pc: RTCPeerConnection): boolean {
  return pc.signalingState !== 'closed';
}

/**
 * Quản lý cuộc gọi thoại/video WebRTC cho chủ nuôi và bác sĩ. Một cuộc gọi tại một thời
 * điểm. Máy chủ chỉ làm tổng đài + chuyển tín hiệu; người gọi tạo offer sau khi bên kia
 * nhận máy, nên chỉ đúng tab đã nhận máy mới bắt tay WebRTC.
 */
export function CallProvider({ socket, children }: { socket: Socket | null; children: ReactNode }) {
  const toast = useToast();
  const [state, setStateValue] = useState<CallState>(IDLE_CALL);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteAudioStream, setRemoteAudioStream] = useState<MediaStream | null>(null);
  const [remoteVideoStream, setRemoteVideoStream] = useState<MediaStream | null>(null);
  const [remoteVideoLive, setRemoteVideoLive] = useState(false);

  // Cập nhật đồng bộ vào ref ngay khi đổi state để các hàm async (accept/startCall/onSignal)
  // không đọc nhầm trạng thái cũ trước khi React render lại.
  const stateRef = useRef(state);
  const setState = useCallback((next: CallState) => {
    stateRef.current = next;
    setStateValue(next);
  }, []);
  const patch = useCallback(
    (next: Partial<CallState>) => setState({ ...stateRef.current, ...next }),
    [setState],
  );
  // Đọc qua hàm để TypeScript không thu hẹp kiểu qua các lần await (ref đổi giữa chừng).
  const phaseNow = useCallback(() => stateRef.current.phase, []);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const signalQueueRef = useRef<Promise<void>>(Promise.resolve());
  const iceServersRef = useRef<RTCIceServer[] | null>(null);
  const endedTimer = useRef<number | null>(null);

  const releaseMedia = useCallback(() => {
    const pc = pcRef.current;
    pcRef.current = null;
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;
      pc.getSenders().forEach((sender) => sender.track?.stop());
      pc.close();
    }
    localRef.current?.getTracks().forEach((track) => track.stop());
    localRef.current = null;
    pendingCandidates.current = [];
    signalQueueRef.current = Promise.resolve();
    setLocalStream(null);
    setRemoteStream(null);
    setRemoteAudioStream(null);
    setRemoteVideoStream(null);
    setRemoteVideoLive(false);
  }, []);

  const showEnded = useCallback(
    (text: string) => {
      releaseMedia();
      patch({ phase: 'ended', endedText: text });
      if (endedTimer.current) window.clearTimeout(endedTimer.current);
      endedTimer.current = window.setTimeout(() => setState(IDLE_CALL), ENDED_SCREEN_MS);
    },
    [patch, releaseMedia, setState],
  );

  const iceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    if (iceServersRef.current && iceServersRef.current.length > 0) {
      return iceServersRef.current;
    }
    try {
      const fetched = (await messagingApi.rtcConfig()).iceServers;
      if (Array.isArray(fetched) && fetched.length > 0) {
        iceServersRef.current = fetched;
        return fetched;
      }
    } catch {
      // Không lưu cache rỗng khi lỗi mạng để lần gọi sau thử tải lại cấu hình TURN/STUN.
    }
    return DEFAULT_STUN_SERVERS;
  }, []);

  const sendSignal = useCallback((callId: string, data: SignalPayload) => {
    void emitWithAck('call:signal', { callId, data });
  }, []);

  const createPeer = useCallback(
    async (callId: string, media: CallMedia, isOfferer: boolean): Promise<RTCPeerConnection> => {
      const servers = await iceServers();
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      const pc = new RTCPeerConnection({ iceServers: servers });
      pcRef.current = pc;

      const local = localRef.current;
      if (local) {
        local.getTracks().forEach((track) => pc.addTrack(track, local));
      }
      // Chỉ phía tạo offer mới thêm transceiver recvonly khi thiếu thiết bị; phía nhận
      // sẽ tự tạo transceiver khớp với m-line trong offer khi gọi setRemoteDescription.
      if (isOfferer) {
        if (!local?.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'recvonly' });
        if (media === 'VIDEO' && !local?.getVideoTracks().length) {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      const remoteTracks: MediaStreamTrack[] = [];
      let lastAudioKey = '';
      let lastVideoKey = '';

      pc.ontrack = (event) => {
        if (pcRef.current !== pc) return;
        const incoming = event.streams[0]?.getTracks().length
          ? [...event.streams[0].getTracks(), event.track]
          : [event.track];

        let changed = false;
        incoming.forEach((track) => {
          if (!remoteTracks.some((existing) => existing.id === track.id)) {
            remoteTracks.push(track);
            changed = true;
          }
          if (track.kind === 'video') {
            setRemoteVideoLive(!track.muted);
            track.onunmute = () => {
              if (pcRef.current === pc) setRemoteVideoLive(true);
            };
            track.onmute = () => {
              if (pcRef.current === pc) setRemoteVideoLive(false);
            };
            track.onended = () => {
              if (pcRef.current === pc) setRemoteVideoLive(false);
            };
          }
        });

        const audioTracks = remoteTracks.filter((track) => track.kind === 'audio');
        const audioKey = trackIdsKey(audioTracks);
        if (audioKey && audioKey !== lastAudioKey) {
          lastAudioKey = audioKey;
          setRemoteAudioStream(new MediaStream(audioTracks));
        }

        const videoTracks = remoteTracks.filter((track) => track.kind === 'video');
        const videoKey = trackIdsKey(videoTracks);
        if (videoKey && videoKey !== lastVideoKey) {
          lastVideoKey = videoKey;
          setRemoteVideoStream(new MediaStream(videoTracks));
        }

        if (changed) {
          setRemoteStream(new MediaStream(remoteTracks));
        }
      };

      pc.onicecandidate = (event) => {
        if (pcRef.current !== pc) return;
        if (event.candidate && event.candidate.candidate) {
          sendSignal(callId, { candidate: event.candidate.toJSON() });
        }
      };

      const markConnected = () => {
        if (pcRef.current !== pc || stateRef.current.callId !== callId) return;
        if (stateRef.current.phase !== 'active') {
          patch({ phase: 'active', connectedAt: Date.now() });
        }
      };

      const markFailed = () => {
        if (pcRef.current !== pc || stateRef.current.callId !== callId) return;
        void emitWithAck('call:end', { callId, reason: 'MEDIA_ERROR' });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') markConnected();
        else if (pc.connectionState === 'failed') markFailed();
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          markConnected();
        } else if (pc.iceConnectionState === 'failed') {
          markFailed();
        }
      };

      return pc;
    },
    [iceServers, patch, sendSignal],
  );

  const flushCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingCandidates.current;
    pendingCandidates.current = [];
    for (const candidate of queued) {
      if (pc.signalingState === 'closed') break;
      await pc.addIceCandidate(candidate).catch(() => undefined);
    }
  }, []);

  // --- Sự kiện từ máy chủ ---------------------------------------------------------
  useEffect(() => {
    if (!socket) return undefined;
    const onIncoming = (event: IncomingEvent) => {
      if (stateRef.current.phase !== 'idle' && stateRef.current.phase !== 'ended') return;
      if (endedTimer.current) window.clearTimeout(endedTimer.current);
      // Tải trước cấu hình STUN/TURN khi đang đổ chuông để bấm nghe máy là kết nối ngay.
      void iceServers();
      setState({
        ...IDLE_CALL,
        phase: 'incoming',
        role: 'callee',
        callId: event.callId,
        conversationId: event.conversationId,
        media: event.media,
        peer: { fullName: event.caller.fullName, avatarUrl: event.caller.avatarUrl },
      });
    };

    const onAccepted = async (event: { callId: string; calleeSocketId: string }) => {
      const current = stateRef.current;
      if (current.callId !== event.callId) return;
      if (current.role === 'callee') {
        // Tab khác của mình đã nhận máy: tắt chuông ở tab này.
        if (event.calleeSocketId !== socket?.id) {
          releaseMedia();
          setState(IDLE_CALL);
        }
        return;
      }
      patch({ phase: 'connecting' });
      try {
        const pc = await createPeer(event.callId, current.media, true);
        if (
          stateRef.current.callId !== event.callId ||
          pcRef.current !== pc ||
          pc.signalingState === 'closed'
        ) {
          return;
        }
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal(event.callId, { description: offer });
      } catch {
        if (stateRef.current.callId === event.callId) {
          void emitWithAck('call:end', { callId: event.callId, reason: 'MEDIA_ERROR' });
        }
      }
    };

    const onSignal = (event: { callId: string; data: SignalPayload }) => {
      // Xếp hàng tuần tự để candidate không chạy đè lên setRemoteDescription(offer/answer).
      signalQueueRef.current = signalQueueRef.current.then(async () => {
        const pc = pcRef.current;
        if (!pc || !isPeerOpen(pc) || stateRef.current.callId !== event.callId) {
          return;
        }
        try {
          if ('description' in event.data) {
            await pc.setRemoteDescription(event.data.description);
            await flushCandidates(pc);
            if (
              event.data.description.type === 'offer' &&
              pcRef.current === pc &&
              isPeerOpen(pc)
            ) {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendSignal(event.callId, { description: answer });
            }
          } else if ('candidate' in event.data) {
            const candidate = event.data.candidate;
            if (!candidate || !candidate.candidate) return;
            if (pc.remoteDescription) {
              // Bỏ qua candidate đơn lẻ không tương thích (mDNS .local / IPv6) thay vì cắt cuộc gọi.
              await pc.addIceCandidate(candidate).catch(() => undefined);
            } else {
              pendingCandidates.current.push(candidate);
            }
          }
        } catch {
          if (pcRef.current === pc && stateRef.current.callId === event.callId) {
            void emitWithAck('call:end', { callId: event.callId, reason: 'MEDIA_ERROR' });
          }
        }
      });
    };

    const onEnded = (event: { callId: string; status: CallStatus; reason?: string }) => {
      const current = stateRef.current;
      if (current.callId !== event.callId) return;
      // Người nhận tự từ chối/bỏ lỡ thì không cần màn hình kết thúc.
      if (current.phase === 'incoming') {
        releaseMedia();
        setState(IDLE_CALL);
        if (event.status === 'MISSED' || event.status === 'CANCELLED') {
          toast.show(`Cuộc gọi nhỡ từ ${current.peer.fullName}`, 'info');
        }
        return;
      }
      showEnded(endedTextFor(event.status, event.reason, current.peer.fullName));
    };

    socket.on('call:incoming', onIncoming);
    socket.on('call:accepted', onAccepted);
    socket.on('call:signal', onSignal);
    socket.on('call:ended', onEnded);
    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:accepted', onAccepted);
      socket.off('call:signal', onSignal);
      socket.off('call:ended', onEnded);
    };
  }, [
    socket,
    createPeer,
    flushCandidates,
    iceServers,
    patch,
    releaseMedia,
    sendSignal,
    setState,
    showEnded,
    toast,
  ]);

  // Đóng tab giữa cuộc gọi: máy chủ tự kết thúc khi socket rớt; ở đây chỉ dọn thiết bị.
  useEffect(() => () => releaseMedia(), [releaseMedia]);

  // --- Hành động của người dùng ------------------------------------------------------
  const startCall = useCallback(
    async (conversationId: string, media: CallMedia, peer: CallPeer) => {
      if (stateRef.current.phase !== 'idle' && stateRef.current.phase !== 'ended') {
        toast.show('Bạn đang trong một cuộc gọi khác', 'error');
        return;
      }
      if (endedTimer.current) window.clearTimeout(endedTimer.current);
      void iceServers();
      setState({ ...IDLE_CALL, phase: 'outgoing', role: 'caller', conversationId, media, peer });

      const local = await acquireMedia(media);
      if (phaseNow() !== 'outgoing') {
        local?.getTracks().forEach((track) => track.stop());
        return;
      }
      localRef.current = local;
      setLocalStream(local);
      const hasAudio = Boolean(local?.getAudioTracks().length);
      patch({
        localMediaMissing: !local,
        localAudioMissing: !hasAudio,
        micOn: hasAudio,
        camOn: Boolean(local?.getVideoTracks().length),
      });

      const ack = await emitWithAck<{
        ok: boolean;
        error?: string;
        callId?: string;
        status?: CallStatus;
        reason?: string;
      }>('call:invite', { conversationId, media });
      if (!ack.ok || !ack.callId) {
        showEnded(ack.error ?? 'Không thực hiện được cuộc gọi.');
        return;
      }
      if (phaseNow() !== 'outgoing') {
        // Người dùng đã bấm hủy trong lúc chờ máy chủ: hủy luôn cuộc gọi vừa tạo.
        void emitWithAck('call:end', { callId: ack.callId });
        return;
      }
      patch({ callId: ack.callId });
      if (ack.status && ack.status !== 'RINGING') {
        showEnded(endedTextFor(ack.status, ack.reason, peer.fullName));
      }
    },
    [iceServers, patch, phaseNow, setState, showEnded, toast],
  );

  const accept = useCallback(async () => {
    const current = stateRef.current;
    if (current.phase !== 'incoming' || !current.callId) return;
    patch({ phase: 'connecting' });

    const local = await acquireMedia(current.media);
    if (phaseNow() !== 'connecting' || stateRef.current.callId !== current.callId) {
      // Người gọi đã hủy trong lúc trình duyệt hỏi quyền micro/camera.
      local?.getTracks().forEach((track) => track.stop());
      return;
    }
    localRef.current = local;
    setLocalStream(local);
    const hasAudio = Boolean(local?.getAudioTracks().length);
    patch({
      localMediaMissing: !local,
      localAudioMissing: !hasAudio,
      micOn: hasAudio,
      camOn: Boolean(local?.getVideoTracks().length),
    });

    // Tạo sẵn kết nối trước khi báo nhận máy để không lỡ offer đến sớm.
    await createPeer(current.callId, current.media, false);
    if (phaseNow() !== 'connecting' || stateRef.current.callId !== current.callId) {
      releaseMedia();
      return;
    }
    const ack = await emitWithAck('call:accept', { callId: current.callId });
    if (!ack.ok) {
      releaseMedia();
      setState(IDLE_CALL);
      toast.show(ack.error ?? 'Cuộc gọi đã kết thúc', 'info');
    }
  }, [createPeer, patch, phaseNow, releaseMedia, setState, toast]);

  const reject = useCallback(() => {
    const current = stateRef.current;
    if (!current.callId) return;
    void emitWithAck('call:reject', { callId: current.callId });
    releaseMedia();
    setState(IDLE_CALL);
  }, [releaseMedia, setState]);

  const hangUp = useCallback(() => {
    const current = stateRef.current;
    if (current.callId) {
      void emitWithAck('call:end', { callId: current.callId });
      // Máy chủ sẽ gửi call:ended; nếu mất mạng thì tự đóng sau thời gian chờ ack.
      showEnded('Cuộc gọi đã kết thúc.');
    } else {
      showEnded('Cuộc gọi đã hủy.');
    }
  }, [showEnded]);

  const toggleMic = useCallback(() => {
    const tracks = localRef.current?.getAudioTracks() ?? [];
    if (tracks.length === 0) return;
    const next = !stateRef.current.micOn;
    tracks.forEach((track) => (track.enabled = next));
    patch({ micOn: next });
  }, [patch]);

  const toggleCam = useCallback(() => {
    const tracks = localRef.current?.getVideoTracks() ?? [];
    if (tracks.length === 0) return;
    const next = !stateRef.current.camOn;
    tracks.forEach((track) => (track.enabled = next));
    patch({ camOn: next });
  }, [patch]);

  const value = useMemo<CallContextValue | null>(
    () =>
      socket
        ? {
            state,
            startCall,
            accept,
            reject,
            hangUp,
            toggleMic,
            toggleCam,
            localStream,
            remoteStream,
            remoteAudioStream,
            remoteVideoStream,
            remoteVideoLive,
          }
        : null,
    [
      socket,
      state,
      startCall,
      accept,
      reject,
      hangUp,
      toggleMic,
      toggleCam,
      localStream,
      remoteStream,
      remoteAudioStream,
      remoteVideoStream,
      remoteVideoLive,
    ],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      <CallOverlay />
    </CallContext.Provider>
  );
}
