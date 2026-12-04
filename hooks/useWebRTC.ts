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
    iceCandidatePoolSize: 4,
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
      { urls: 'stun:stun.relay.metered.ca:80' },
      {
        urls: 'turn:global.relay.metered.ca:80',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
      {
        urls: 'turn:global.relay.metered.ca:80?transport=tcp',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
      {
        urls: 'turn:global.relay.metered.ca:443',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
      {
        urls: 'turns:global.relay.metered.ca:443?transport=tcp',
        username: 'openrelayproject',
        credential: 'openrelayproject',
      },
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
  const [remoteMovieStreams, setRemoteMovieStreams] = useState<Record<string, MediaStream>>({});
  const [connectedPeerIds, setConnectedPeerIds] = useState<string[]>([]);

  const peerRef = useRef<Peer | null>(null);
  const myPeerIdRef = useRef<string>('');
  const dataConnsRef = useRef<Map<string, DataConnection>>(new Map());
  const cameraCallsRef = useRef<Map<string, MediaConnection>>(new Map());
  const screenCallsRef = useRef<Map<string, MediaConnection>>(new Map());
  const movieCallsRef = useRef<Map<string, MediaConnection>>(new Map());

  const dummyMediaRef = useRef<{ stream: MediaStream; cleanup: () => void } | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const movieStreamRef = useRef<MediaStream | null>(null);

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

  const attachCameraCallRef = useRef<(call: MediaConnection) => void>(() => {});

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

    cameraCallsRef.current.forEach((call, peerId) => {
      const pc = call.peerConnection;
      if (!pc) return;

      let replacedVideo = false;
      let replacedAudio = false;

      const transceivers = pc.getTransceivers?.() ?? [];
      if (transceivers.length > 0) {
        transceivers.forEach((transceiver) => {
          const kind = transceiver.sender.track?.kind ?? transceiver.receiver.track?.kind;
          if (kind === 'video' && videoTrack) {
            replacedVideo = true;
            transceiver.sender.replaceTrack(videoTrack).catch(() => {});
          } else if (kind === 'audio' && audioTrack) {
            replacedAudio = true;
            transceiver.sender.replaceTrack(audioTrack).catch(() => {});
          }
        });
      } else {
        pc.getSenders().forEach((sender) => {
          if (sender.track?.kind === 'video' && videoTrack) {
            replacedVideo = true;
            sender.replaceTrack(videoTrack).catch(() => {});
          } else if (sender.track?.kind === 'audio' && audioTrack) {
            replacedAudio = true;
            sender.replaceTrack(audioTrack).catch(() => {});
          }
        });
      }

      // If peer connection lacks a video/audio transceiver when we now have live hardware tracks, renegotiate
      const needsVideoCall = Boolean(cameraTrackRef.current && !replacedVideo);
      const needsAudioCall = Boolean(micTrackRef.current && !replacedAudio);
      if ((needsVideoCall || needsAudioCall) && peerRef.current && !peerRef.current.destroyed) {
        try {
          call.close();
        } catch {
          // ignore
        }
        cameraCallsRef.current.delete(peerId);
        try {
          const nextCall = peerRef.current.call(peerId, buildOutgoingStream(), {
            metadata: { type: 'camera' },
          });
          if (nextCall) {
            attachCameraCallRef.current(nextCall);
          }
        } catch {
          // ignore
        }
      }
    });
  }, [buildOutgoingStream, getDummyMedia]);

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
      const movCall = movieCallsRef.current.get(peerId);
      if (movCall) {
        try {
          movCall.close();
        } catch {
          // ignore
        }
        movieCallsRef.current.delete(peerId);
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
      setRemoteMovieStreams((prev) => {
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

      const pc = call.peerConnection;
      if (pc) {
        pc.addEventListener('iceconnectionstatechange', () => {
          if (pc.iceConnectionState === 'failed' && typeof pc.restartIce === 'function') {
            try {
              pc.restartIce();
            } catch {
              // ignore
            }
          }
        });
      }

      let cleanupTrackListener: (() => void) | null = null;

      call.on('stream', (remoteStream) => {
        if (cleanupTrackListener) cleanupTrackListener();
        const update = () => {
          setRemoteCameraStreams((prev) => ({
            ...prev,
            [call.peer]: new MediaStream(remoteStream.getTracks()),
          }));
        };
        update();
        remoteStream.addEventListener('addtrack', update);
        remoteStream.addEventListener('removetrack', update);
        cleanupTrackListener = () => {
          remoteStream.removeEventListener('addtrack', update);
          remoteStream.removeEventListener('removetrack', update);
        };
      });

      call.on('close', () => {
        if (cleanupTrackListener) cleanupTrackListener();
        if (cameraCallsRef.current.get(call.peer) === call) {
          cameraCallsRef.current.delete(call.peer);
        }
        setRemoteCameraStreams((prev) => {
          if (!(call.peer in prev)) return prev;
          const next = { ...prev };
          delete next[call.peer];
          return next;
        });
      });

      call.on('error', () => {
        if (cameraCallsRef.current.get(call.peer) === call) {
          cameraCallsRef.current.delete(call.peer);
        }
      });
    },
    [],
  );

  useEffect(() => {
    attachCameraCallRef.current = attachCameraCall;
  }, [attachCameraCall]);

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

    let cleanupTrackListener: (() => void) | null = null;

    call.on('stream', (remoteStream) => {
      if (cleanupTrackListener) cleanupTrackListener();
      const update = () => {
        setRemoteScreenStreams((prev) => ({
          ...prev,
          [call.peer]: new MediaStream(remoteStream.getTracks()),
        }));
      };
      update();
      remoteStream.addEventListener('addtrack', update);
      remoteStream.addEventListener('removetrack', update);
      cleanupTrackListener = () => {
        remoteStream.removeEventListener('addtrack', update);
        remoteStream.removeEventListener('removetrack', update);
      };
    });

    call.on('close', () => {
      if (cleanupTrackListener) cleanupTrackListener();
      if (screenCallsRef.current.get(call.peer) === call) {
        screenCallsRef.current.delete(call.peer);
      }
      setRemoteScreenStreams((prev) => {
        if (!(call.peer in prev)) return prev;
        const next = { ...prev };
        delete next[call.peer];
        return next;
      });
    });

    call.on('error', () => {
      if (screenCallsRef.current.get(call.peer) === call) {
        screenCallsRef.current.delete(call.peer);
      }
    });
  }, []);

  const attachMovieCall = useCallback((call: MediaConnection) => {
    const existing = movieCallsRef.current.get(call.peer);
    if (existing && existing !== call) {
      try {
        existing.close();
      } catch {
        // ignore
      }
    }
    movieCallsRef.current.set(call.peer, call);

    let cleanupTrackListener: (() => void) | null = null;

    call.on('stream', (remoteStream) => {
      if (cleanupTrackListener) cleanupTrackListener();
      const update = () => {
        setRemoteMovieStreams((prev) => ({
          ...prev,
          [call.peer]: new MediaStream(remoteStream.getTracks()),
        }));
      };
      update();
      remoteStream.addEventListener('addtrack', update);
      remoteStream.addEventListener('removetrack', update);
      cleanupTrackListener = () => {
        remoteStream.removeEventListener('addtrack', update);
        remoteStream.removeEventListener('removetrack', update);
      };
    });

    call.on('close', () => {
      if (cleanupTrackListener) cleanupTrackListener();
      if (movieCallsRef.current.get(call.peer) === call) {
        movieCallsRef.current.delete(call.peer);
      }
      setRemoteMovieStreams((prev) => {
        if (!(call.peer in prev)) return prev;
        const next = { ...prev };
        delete next[call.peer];
        return next;
      });
    });

    call.on('error', () => {
      if (movieCallsRef.current.get(call.peer) === call) {
        movieCallsRef.current.delete(call.peer);
      }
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

        // If we are currently streaming a movie file, also push movie stream to the newcomer
        if (movieStreamRef.current && peerRef.current && !peerRef.current.destroyed) {
          try {
            const movCall = peerRef.current.call(conn.peer, movieStreamRef.current, {
              metadata: { type: 'movie' },
            });
            if (movCall) {
              attachMovieCall(movCall);
            }
          } catch {
            // ignore
          }
        }

        // Fallback safety: if no camera/audio call is established within 2.5s, initiate one
        window.setTimeout(() => {
          if (!isDestroyedRef.current && dataConnsRef.current.has(conn.peer) && !cameraCallsRef.current.has(conn.peer)) {
            callPeerCamera(conn.peer);
          }
        }, 2500);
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
    [attachMovieCall, attachScreenCall, callPeerCamera, removePeerConnection, syncConnectedIds],
  );

  useEffect(() => {
    attachDataConnectionRef.current = attachDataConnection;
  }, [attachDataConnection]);

  // Initialize PeerJS instance
  useEffect(() => {
    let cancelled = false;
    let activePeer: Peer | null = null;
    let retryTimer: number | null = null;
    let watchdogTimer: number | null = null;
    isDestroyedRef.current = false;
    let retryCount = 0;
    const dataConns = dataConnsRef.current;
    const cameraCalls = cameraCallsRef.current;
    const screenCalls = screenCallsRef.current;
    const movieCalls = movieCallsRef.current;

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

        let pendingHostConn: DataConnection | null = null;

        const connectToHost = () => {
          if (cancelled || !activePeer || activePeer.destroyed || isHost) return;
          if (dataConns.has(hostPeerId)) return;
          if (pendingHostConn && !pendingHostConn.open) {
            try {
              pendingHostConn.close();
            } catch {
              // ignore
            }
          }
          const conn = activePeer.connect(hostPeerId, { reliable: true });
          pendingHostConn = conn;
          attachDataConnection(conn);
        };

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
            connectToHost();
            if (watchdogTimer !== null) window.clearInterval(watchdogTimer);
            watchdogTimer = window.setInterval(() => {
              if (cancelled || dataConns.has(hostPeerId)) {
                if (watchdogTimer !== null) {
                  window.clearInterval(watchdogTimer);
                  watchdogTimer = null;
                }
                return;
              }
              connectToHost();
            }, 4500);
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
          } else if (kind === 'movie') {
            call.answer();
            attachMovieCall(call);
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

          const isTransientNetworkError =
            errType === 'network' ||
            errType === 'server-error' ||
            errType === 'socket-error' ||
            errType === 'socket-closed' ||
            (err.message && err.message.toLowerCase().includes('lost connection to server'));

          if (isTransientNetworkError && retryCount < 4) {
            retryCount += 1;
            setConnectionStatus('connecting');
            setConnectionError(null);
            if (retryTimer !== null) {
              window.clearTimeout(retryTimer);
            }
            retryTimer = window.setTimeout(() => {
              if (cancelled) return;
              if (activePeer && !activePeer.destroyed && activePeer.disconnected) {
                try {
                  activePeer.reconnect();
                  return;
                } catch {
                  // fall through to re-init
                }
              }
              if (activePeer && !activePeer.destroyed) {
                activePeer.destroy();
              }
              initPeer();
            }, 2000 * retryCount);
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
      if (watchdogTimer !== null) {
        window.clearInterval(watchdogTimer);
        watchdogTimer = null;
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

      movieCalls.forEach((call) => {
        try {
          call.close();
        } catch {
          // ignore
        }
      });
      movieCalls.clear();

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
          systemAudio: 'include',
        } as DisplayMediaStreamOptions);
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

  const startMovieStream = useCallback(
    (stream: MediaStream) => {
      movieStreamRef.current = stream;
      movieCallsRef.current.forEach((c) => {
        try {
          c.close();
        } catch {
          // ignore
        }
      });
      movieCallsRef.current.clear();

      if (peerRef.current && !peerRef.current.destroyed) {
        dataConnsRef.current.forEach((_, peerId) => {
          try {
            const call = peerRef.current!.call(peerId, stream, {
              metadata: { type: 'movie' },
            });
            if (call) {
              attachMovieCall(call);
            }
          } catch {
            // ignore
          }
        });
      }
    },
    [attachMovieCall],
  );

  const stopMovieStream = useCallback(() => {
    movieStreamRef.current = null;
    movieCallsRef.current.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    movieCallsRef.current.clear();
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
    stopMovieStream();
    setLocalStream(null);
  }, [stopMovieStream, stopScreenShare]);

  return {
    myPeerId,
    connectionStatus,
    connectionError,
    mediaPermissionError,
    localStream,
    localScreenStream,
    remoteCameraStreams,
    remoteScreenStreams,
    remoteMovieStreams,
    connectedPeerIds,
    broadcast,
    sendToPeer,
    disconnectPeer,
    setCameraEnabled,
    syncMicrophoneState,
    startScreenShare,
    stopScreenShare,
    startMovieStream,
    stopMovieStream,
    stopAllMedia,
  };
}
