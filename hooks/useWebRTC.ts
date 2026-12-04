'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type Peer from 'peerjs';
import type { DataConnection, MediaConnection } from 'peerjs';
import { Participant, PeerDataMessage } from '@/types/party';
import { createDummyMediaStream, generateShortId } from '@/lib/partyUtils';

export type ConnectionStatus =
  | 'initializing'
  | 'solo'
  | 'connecting'
  | 'waiting-host'
  | 'connected'
  | 'error';

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ],
  },
};

interface UseWebRTCOptions {
  roomCode: string;
  isHost: boolean;
  localParticipant: Participant;
  initialStream: MediaStream | null;
  onMessage: (fromPeerId: string, message: PeerDataMessage) => void;
  onPeerDisconnected: (peerId: string) => void;
  onPeerIdAssigned: (peerId: string) => void;
}

export function useWebRTC({
  roomCode,
  isHost,
  localParticipant,
  initialStream,
  onMessage,
  onPeerDisconnected,
  onPeerIdAssigned,
}: UseWebRTCOptions) {
  const [myPeerId, setMyPeerId] = useState<string>('');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('initializing');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [mediaPermissionError, setMediaPermissionError] = useState<string | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(initialStream);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteCameraStreams, setRemoteCameraStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Record<string, MediaStream>>({});
  const [connectedPeerIds, setConnectedPeerIds] = useState<string[]>([]);

  const peerRef = useRef<Peer | null>(null);
  const myPeerIdRef = useRef<string>('');
  const dataConnsRef = useRef<Map<string, DataConnection>>(new Map());
  const cameraCallsRef = useRef<Map<string, MediaConnection>>(new Map());
  const screenCallsRef = useRef<Map<string, MediaConnection>>(new Map());

  const dummyMediaRef = useRef<{ stream: MediaStream; cleanup: () => void } | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const localParticipantRef = useRef<Participant>(localParticipant);
  const onMessageRef = useRef(onMessage);
  const onPeerDisconnectedRef = useRef(onPeerDisconnected);
  const onPeerIdAssignedRef = useRef(onPeerIdAssigned);

  useEffect(() => {
    localParticipantRef.current = localParticipant;
    onMessageRef.current = onMessage;
    onPeerDisconnectedRef.current = onPeerDisconnected;
    onPeerIdAssignedRef.current = onPeerIdAssigned;
  }, [localParticipant, onMessage, onPeerDisconnected, onPeerIdAssigned]);

  const isDestroyedRef = useRef(false);
  const hostRetryTimerRef = useRef<number | null>(null);

  const getDummyMedia = useCallback(() => {
    if (!dummyMediaRef.current) {
      dummyMediaRef.current = createDummyMediaStream();
    }
    return dummyMediaRef.current.stream;
  }, []);

  const buildOutgoingStream = useCallback((): MediaStream => {
    const dummy = getDummyMedia();
    const tracks: MediaStreamTrack[] = [];

    const activeVideo =
      cameraTrackRef.current && cameraTrackRef.current.readyState === 'live'
        ? cameraTrackRef.current
        : dummy.getVideoTracks()[0];

    const activeAudio =
      micTrackRef.current && micTrackRef.current.readyState === 'live'
        ? micTrackRef.current
        : dummy.getAudioTracks()[0];

    if (activeVideo) tracks.push(activeVideo);
    if (activeAudio) tracks.push(activeAudio);
    return new MediaStream(tracks);
  }, [getDummyMedia]);

  const syncTracksToPeerConnections = useCallback(() => {
    const dummy = getDummyMedia();
    const videoTrack =
      cameraTrackRef.current && cameraTrackRef.current.readyState === 'live'
        ? cameraTrackRef.current
        : dummy.getVideoTracks()[0] ?? null;

    const audioTrack =
      micTrackRef.current && micTrackRef.current.readyState === 'live'
        ? micTrackRef.current
        : dummy.getAudioTracks()[0] ?? null;

    cameraCallsRef.current.forEach((call) => {
      const pc = call.peerConnection;
      if (!pc) return;
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind === 'video' && videoTrack) {
          sender.replaceTrack(videoTrack).catch(() => {});
        } else if (sender.track?.kind === 'audio' && audioTrack) {
          sender.replaceTrack(audioTrack).catch(() => {});
        }
      });
    });
  }, [getDummyMedia]);

  const refreshLocalPreviewStream = useCallback(() => {
    const tracks: MediaStreamTrack[] = [];
    if (cameraTrackRef.current && cameraTrackRef.current.readyState === 'live') {
      tracks.push(cameraTrackRef.current);
    }
    if (micTrackRef.current && micTrackRef.current.readyState === 'live') {
      tracks.push(micTrackRef.current);
    }
    setLocalStream(tracks.length > 0 ? new MediaStream(tracks) : null);
    syncTracksToPeerConnections();
  }, [syncTracksToPeerConnections]);

  const syncConnectedIds = useCallback(() => {
    const ids = Array.from(dataConnsRef.current.keys());
    setConnectedPeerIds(ids);
    if (ids.length === 0) {
      setConnectionStatus(isHost ? 'solo' : 'connecting');
    } else {
      setConnectionStatus('connected');
    }
  }, [isHost]);

  const removePeerConnection = useCallback(
    (peerId: string) => {
      const dc = dataConnsRef.current.get(peerId);
      if (dc) {
        dataConnsRef.current.delete(peerId);
      }
      const camCall = cameraCallsRef.current.get(peerId);
      if (camCall) {
        try {
          camCall.close();
        } catch {
          // ignore
        }
        cameraCallsRef.current.delete(peerId);
      }
      const scrCall = screenCallsRef.current.get(peerId);
      if (scrCall) {
        try {
          scrCall.close();
        } catch {
          // ignore
        }
        screenCallsRef.current.delete(peerId);
      }
      setRemoteCameraStreams((prev) => {
        if (!(peerId in prev)) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      setRemoteScreenStreams((prev) => {
        if (!(peerId in prev)) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      syncConnectedIds();
      onPeerDisconnectedRef.current(peerId);
    },
    [syncConnectedIds],
  );

  const attachCameraCall = useCallback(
    (call: MediaConnection) => {
      const existing = cameraCallsRef.current.get(call.peer);
      if (existing && existing !== call) {
        try {
          existing.close();
        } catch {
          // ignore
        }
      }
      cameraCallsRef.current.set(call.peer, call);

      call.on('stream', (remoteStream) => {
        setRemoteCameraStreams((prev) => ({
          ...prev,
          [call.peer]: remoteStream,
        }));
      });

      call.on('close', () => {
        setRemoteCameraStreams((prev) => {
          if (!(call.peer in prev)) return prev;
          const next = { ...prev };
          delete next[call.peer];
          return next;
        });
      });

      call.on('error', () => {
        // handled by close / data connection cleanup
      });
    },
    [],
  );

  const attachScreenCall = useCallback((call: MediaConnection) => {
    const existing = screenCallsRef.current.get(call.peer);
    if (existing && existing !== call) {
      try {
        existing.close();
      } catch {
        // ignore
      }
    }
    screenCallsRef.current.set(call.peer, call);

    call.on('stream', (remoteStream) => {
      setRemoteScreenStreams((prev) => ({
        ...prev,
        [call.peer]: remoteStream,
      }));
    });

    call.on('close', () => {
      setRemoteScreenStreams((prev) => {
        if (!(call.peer in prev)) return prev;
        const next = { ...prev };
        delete next[call.peer];
        return next;
      });
    });
  }, []);

  const callPeerCamera = useCallback(
    (remotePeerId: string) => {
      const peer = peerRef.current;
      if (!peer || peer.destroyed || remotePeerId === myPeerIdRef.current) return;
      if (cameraCallsRef.current.has(remotePeerId)) return;

      try {
        const call = peer.call(remotePeerId, buildOutgoingStream(), {
          metadata: { type: 'camera' },
        });
        if (call) {
          attachCameraCall(call);
        }
      } catch {
        // ignore call errors
      }
    },
    [attachCameraCall, buildOutgoingStream],
  );

  const attachDataConnectionRef = useRef<(conn: DataConnection) => void>(() => {});

  const attachDataConnection = useCallback(
    (conn: DataConnection) => {
      const existing = dataConnsRef.current.get(conn.peer);
      if (existing && existing.open && existing !== conn) {
        conn.close();
        return;
      }

      const handleOpen = () => {
        if (isDestroyedRef.current) return;
        dataConnsRef.current.set(conn.peer, conn);
        syncConnectedIds();

        // Announce ourselves
        const selfPayload: Participant = {
          ...localParticipantRef.current,
          id: myPeerIdRef.current,
        };
        conn.send({ type: 'hello', participant: selfPayload } satisfies PeerDataMessage);

        // Deterministic caller selection to avoid duplicate WebRTC offers
        if (myPeerIdRef.current && myPeerIdRef.current < conn.peer) {
          callPeerCamera(conn.peer);
        }

        // If we are currently sharing screen, also push screen stream to the newcomer
        if (screenStreamRef.current && peerRef.current && !peerRef.current.destroyed) {
          try {
            const scrCall = peerRef.current.call(conn.peer, screenStreamRef.current, {
              metadata: { type: 'screen' },
            });
            if (scrCall) {
              attachScreenCall(scrCall);
            }
          } catch {
            // ignore
          }
        }
      };

      if (conn.open) {
        handleOpen();
      } else {
        conn.on('open', handleOpen);
      }

      conn.on('data', (raw) => {
        const msg = raw as PeerDataMessage;
        if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

        if (msg.type === 'peer-list') {
          // Ensure full mesh with all peers in room
          msg.peerIds.forEach((peerId) => {
            if (!peerId || peerId === myPeerIdRef.current) return;
            if (!dataConnsRef.current.has(peerId) && peerRef.current && !peerRef.current.destroyed) {
              const peerConn = peerRef.current.connect(peerId, { reliable: true });
              attachDataConnectionRef.current(peerConn);
            }
            if (myPeerIdRef.current && myPeerIdRef.current < peerId) {
              callPeerCamera(peerId);
            }
          });
        }

        onMessageRef.current(conn.peer, msg);
      });

      conn.on('close', () => {
        removePeerConnection(conn.peer);
      });

      conn.on('error', () => {
        removePeerConnection(conn.peer);
      });
    },
    [attachScreenCall, callPeerCamera, removePeerConnection, syncConnectedIds],
  );

  useEffect(() => {
    attachDataConnectionRef.current = attachDataConnection;
  }, [attachDataConnection]);

  // Initialize PeerJS instance
  useEffect(() => {
    let cancelled = false;
    let activePeer: Peer | null = null;
    let retryTimer: number | null = null;
    isDestroyedRef.current = false;
    let retryCount = 0;
    const dataConns = dataConnsRef.current;
    const cameraCalls = cameraCallsRef.current;
    const screenCalls = screenCallsRef.current;

    const initPeer = async () => {
      if (cancelled) return;
      try {
        const { default: PeerCtor } = await import('peerjs');
        if (cancelled) return;

        const hostPeerId = `wp-${roomCode.toUpperCase()}-host`;
        const desiredId = isHost ? hostPeerId : `wp-${roomCode.toUpperCase()}-${generateShortId(6)}`;

        const peer = new PeerCtor(desiredId, PEER_CONFIG);
        if (cancelled) {
          peer.destroy();
          return;
        }
        activePeer = peer;
        peerRef.current = peer;

        peer.on('open', (assignedId) => {
          if (cancelled) {
            peer.destroy();
            return;
          }
          myPeerIdRef.current = assignedId;
          setMyPeerId(assignedId);
          setConnectionError(null);
          onPeerIdAssignedRef.current(assignedId);

          if (isHost) {
            setConnectionStatus('solo');
          } else {
            setConnectionStatus('connecting');
            const conn = peer.connect(hostPeerId, { reliable: true });
            attachDataConnection(conn);
          }
        });

        peer.on('connection', (conn) => {
          if (cancelled) return;
          attachDataConnection(conn);
        });

        peer.on('call', (call) => {
          if (cancelled) return;
          const kind = (call.metadata as { type?: string } | undefined)?.type;
          if (kind === 'screen') {
            call.answer();
            attachScreenCall(call);
          } else {
            call.answer(buildOutgoingStream());
            attachCameraCall(call);
          }
        });

        peer.on('disconnected', () => {
          if (!cancelled && !peer.destroyed) {
            try {
              peer.reconnect();
            } catch {
              // ignore
            }
          }
        });

        peer.on('error', (err) => {
          if (cancelled) return;
          const errType = (err as { type?: string }).type;

          if (errType === 'peer-unavailable' && !isHost) {
            setConnectionStatus('waiting-host');
            if (retryTimer !== null) {
              window.clearTimeout(retryTimer);
            }
            retryTimer = window.setTimeout(() => {
              if (!cancelled && activePeer && !activePeer.destroyed) {
                const conn = activePeer.connect(hostPeerId, { reliable: true });
                attachDataConnection(conn);
              }
            }, 2500);
            return;
          }

          if (errType === 'unavailable-id' && isHost && retryCount < 4) {
            retryCount += 1;
            setConnectionStatus('connecting');
            peer.destroy();
            if (retryTimer !== null) {
              window.clearTimeout(retryTimer);
            }
            retryTimer = window.setTimeout(() => {
              if (!cancelled) initPeer();
            }, 1800);
            return;
          }

          setConnectionError(err.message || 'PeerJS signaling error');
          setConnectionStatus('error');
        });
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : 'Failed to initialize WebRTC');
          setConnectionStatus('error');
        }
      }
    };

    initPeer();

    return () => {
      cancelled = true;
      isDestroyedRef.current = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (hostRetryTimerRef.current !== null) {
        window.clearTimeout(hostRetryTimerRef.current);
        hostRetryTimerRef.current = null;
      }

      dataConns.forEach((conn) => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      });
      dataConns.clear();

      cameraCalls.forEach((call) => {
        try {
          call.close();
        } catch {
          // ignore
        }
      });
      cameraCalls.clear();

      screenCalls.forEach((call) => {
        try {
          call.close();
        } catch {
          // ignore
        }
      });
      screenCalls.clear();

      if (cameraTrackRef.current) {
        cameraTrackRef.current.stop();
        cameraTrackRef.current = null;
      }
      if (micTrackRef.current) {
        micTrackRef.current.stop();
        micTrackRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      if (dummyMediaRef.current) {
        dummyMediaRef.current.cleanup();
        dummyMediaRef.current = null;
      }

      if (activePeer && !activePeer.destroyed) {
        activePeer.destroy();
      }
      if (peerRef.current && peerRef.current !== activePeer && !peerRef.current.destroyed) {
        peerRef.current.destroy();
      }
      peerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, isHost]);

  const broadcast = useCallback((message: PeerDataMessage) => {
    dataConnsRef.current.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(message);
        } catch {
          // ignore send errors
        }
      }
    });
  }, []);

  const sendToPeer = useCallback((peerId: string, message: PeerDataMessage) => {
    const conn = dataConnsRef.current.get(peerId);
    if (conn && conn.open) {
      try {
        conn.send(message);
      } catch {
        // ignore
      }
    }
  }, []);

  const disconnectPeer = useCallback(
    (peerId: string) => {
      const conn = dataConnsRef.current.get(peerId);
      if (conn) {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }
      removePeerConnection(peerId);
    },
    [removePeerConnection],
  );

  // Camera Toggle with clean hardware track stop
  const setCameraEnabled = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      setMediaPermissionError(null);
      if (!enabled) {
        if (cameraTrackRef.current) {
          cameraTrackRef.current.stop();
          cameraTrackRef.current = null;
        }
        refreshLocalPreviewStream();
        return false;
      }

      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        });
        const track = camStream.getVideoTracks()[0];
        if (!track) return false;
        if (cameraTrackRef.current) {
          cameraTrackRef.current.stop();
        }
        cameraTrackRef.current = track;
        refreshLocalPreviewStream();
        return true;
      } catch {
        setMediaPermissionError('Camera unavailable or permission denied. Using Avatar mode.');
        return false;
      }
    },
    [refreshLocalPreviewStream],
  );

  // Seed initial tracks from pre-join lobby stream if provided (and re-acquire if Strict Mode stopped them)
  useEffect(() => {
    const vid = initialStream?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
    const aud = initialStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
    if (vid && localParticipantRef.current.camEnabled) {
      cameraTrackRef.current = vid;
    } else if (vid) {
      vid.stop();
    } else if (localParticipantRef.current.camEnabled) {
      void setCameraEnabled(true);
    }

    if (
      aud &&
      (localParticipantRef.current.micEnabled || localParticipantRef.current.movieModeMic)
    ) {
      aud.enabled =
        localParticipantRef.current.micEnabled && !localParticipantRef.current.movieModeMic;
      micTrackRef.current = aud;
    } else if (aud) {
      aud.stop();
    }
    syncTracksToPeerConnections();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mic & Movie-Mode Mic (Push-to-Talk) control
  const syncMicrophoneState = useCallback(
    async (opts: {
      micEnabled: boolean;
      movieModeMic: boolean;
      pttPressed: boolean;
      mutedByHost: boolean;
    }): Promise<{ micEnabled: boolean; trackActive: boolean }> => {
      setMediaPermissionError(null);
      const needsHardwareMic = (opts.micEnabled || opts.movieModeMic) && !opts.mutedByHost;

      if (!needsHardwareMic) {
        if (micTrackRef.current) {
          micTrackRef.current.stop();
          micTrackRef.current = null;
        }
        refreshLocalPreviewStream();
        return { micEnabled: false, trackActive: false };
      }

      if (!micTrackRef.current || micTrackRef.current.readyState !== 'live') {
        try {
          const audStream = await navigator.mediaDevices.getUserMedia({
            audio: AUDIO_CONSTRAINTS,
            video: false,
          });
          const track = audStream.getAudioTracks()[0];
          if (!track) {
            return { micEnabled: false, trackActive: false };
          }
          micTrackRef.current = track;
        } catch {
          setMediaPermissionError('Microphone unavailable or permission denied.');
          return { micEnabled: false, trackActive: false };
        }
      }

      const shouldUnmute = opts.movieModeMic
        ? opts.pttPressed && !opts.mutedByHost
        : opts.micEnabled && !opts.mutedByHost;

      if (micTrackRef.current) {
        micTrackRef.current.enabled = shouldUnmute;
      }
      refreshLocalPreviewStream();
      return { micEnabled: shouldUnmute, trackActive: true };
    },
    [refreshLocalPreviewStream],
  );

  const startScreenShare = useCallback(
    async (onEnded?: () => void): Promise<MediaStream | null> => {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: true,
        });
        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        screenStreamRef.current = displayStream;
        setLocalScreenStream(displayStream);

        const videoTrack = displayStream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            screenStreamRef.current?.getTracks().forEach((t) => t.stop());
            screenStreamRef.current = null;
            setLocalScreenStream(null);
            screenCallsRef.current.forEach((c) => {
              try {
                c.close();
              } catch {
                // ignore
              }
            });
            screenCallsRef.current.clear();
            if (onEnded) onEnded();
          };
        }

        // Push screen stream to all connected peers
        if (peerRef.current && !peerRef.current.destroyed) {
          dataConnsRef.current.forEach((_, peerId) => {
            try {
              const call = peerRef.current!.call(peerId, displayStream, {
                metadata: { type: 'screen' },
              });
              if (call) {
                attachScreenCall(call);
              }
            } catch {
              // ignore
            }
          });
        }

        return displayStream;
      } catch {
        return null;
      }
    },
    [attachScreenCall],
  );

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    screenCallsRef.current.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    screenCallsRef.current.clear();
  }, []);

  const stopAllMedia = useCallback(() => {
    if (cameraTrackRef.current) {
      cameraTrackRef.current.stop();
      cameraTrackRef.current = null;
    }
    if (micTrackRef.current) {
      micTrackRef.current.stop();
      micTrackRef.current = null;
    }
    stopScreenShare();
    setLocalStream(null);
  }, [stopScreenShare]);

  return {
    myPeerId,
    connectionStatus,
    connectionError,
    mediaPermissionError,
    localStream,
    localScreenStream,
    remoteCameraStreams,
    remoteScreenStreams,
    connectedPeerIds,
    broadcast,
    sendToPeer,
    disconnectPeer,
    setCameraEnabled,
    syncMicrophoneState,
    startScreenShare,
    stopScreenShare,
    stopAllMedia,
  };
}
