'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileMetaInfo, PeerDataMessage, VideoCmdAction } from '@/types/party';
import { computeFastFileHash, convertSrtToVtt } from '@/lib/partyUtils';

interface UseVideoFileSyncOptions {
  localPeerId: string;
  hostPeerId: string;
  isHost: boolean;
  canControlPlayback: boolean;
  connectedPeerIds: string[];
  broadcast: (msg: PeerDataMessage) => void;
  sendToPeer: (peerId: string, msg: PeerDataMessage) => void;
}

interface PendingPing {
  peerId: string;
  t1: number;
}

interface OffsetSample {
  rtt: number;
  offset: number;
}

export function useVideoFileSync({
  localPeerId,
  hostPeerId,
  isHost,
  canControlPlayback,
  connectedPeerIds,
  broadcast,
  sendToPeer,
}: UseVideoFileSyncOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [fileDuration, setFileDuration] = useState<number | null>(null);
  const [isHashing, setIsHashing] = useState(false);

  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);

  const [peerFileMeta, setPeerFileMeta] = useState<Record<string, FileMetaInfo>>({});
  const [bufferingPeerIds, setBufferingPeerIds] = useState<string[]>([]);
  const [syncStatusText, setSyncStatusText] = useState<string>('Waiting for file');
  const [lastDriftMs, setLastDriftMs] = useState<number | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);

  // Refs for timers, NTP state, and echo-loop prevention
  const isRemoteActionRef = useRef<boolean>(false);
  const remoteLockTimerRef = useRef<number | null>(null);
  const scheduledCmdTimerRef = useRef<number | null>(null);
  const lastRemotePlayingRef = useRef<boolean>(false);
  const wasPlayingBeforeBufferRef = useRef<boolean>(false);

  const pendingHashRef = useRef<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const subtitleUrlRef = useRef<string | null>(null);

  const peerOffsetsRef = useRef<Record<string, number>>({});
  const offsetSamplesRef = useRef<Record<string, OffsetSample[]>>({});
  const pendingPingsRef = useRef<Record<string, PendingPing>>({});
  const pingedPeersRef = useRef<Set<string>>(new Set());
  const pingTimersRef = useRef<number[]>([]);

  const broadcastRef = useRef(broadcast);
  const sendToPeerRef = useRef(sendToPeer);
  const localPeerIdRef = useRef(localPeerId);
  const hostPeerIdRef = useRef(hostPeerId);
  const bufferingPeerIdsRef = useRef<string[]>([]);

  const activeSet = useMemo(() => new Set(connectedPeerIds), [connectedPeerIds]);

  const activeBufferingPeerIds = useMemo(
    () => bufferingPeerIds.filter((id) => id === localPeerId || activeSet.has(id)),
    [activeSet, bufferingPeerIds, localPeerId],
  );

  useEffect(() => {
    broadcastRef.current = broadcast;
    sendToPeerRef.current = sendToPeer;
    localPeerIdRef.current = localPeerId;
    hostPeerIdRef.current = hostPeerId;
    bufferingPeerIdsRef.current = activeBufferingPeerIds;
  }, [broadcast, sendToPeer, localPeerId, hostPeerId, activeBufferingPeerIds]);

  const runAsRemoteAction = useCallback((fn: () => void) => {
    isRemoteActionRef.current = true;
    if (remoteLockTimerRef.current !== null) {
      window.clearTimeout(remoteLockTimerRef.current);
    }
    try {
      fn();
    } finally {
      remoteLockTimerRef.current = window.setTimeout(() => {
        isRemoteActionRef.current = false;
        remoteLockTimerRef.current = null;
      }, 150);
    }
  }, []);

  // Cleanup all URLs and timers on unmount
  useEffect(() => {
    const pingTimers = pingTimersRef.current;
    return () => {
      if (remoteLockTimerRef.current !== null) {
        window.clearTimeout(remoteLockTimerRef.current);
      }
      if (scheduledCmdTimerRef.current !== null) {
        window.clearTimeout(scheduledCmdTimerRef.current);
      }
      pingTimers.forEach((id) => window.clearTimeout(id));
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (subtitleUrlRef.current) {
        URL.revokeObjectURL(subtitleUrlRef.current);
        subtitleUrlRef.current = null;
      }
    };
  }, []);

  // 3-round NTP-style PING/PONG handshake for each connected peer
  const startClockSyncWithPeer = useCallback((peerId: string) => {
    if (!peerId || peerId === localPeerIdRef.current) return;
    offsetSamplesRef.current[peerId] = [];

    for (let round = 0; round < 3; round += 1) {
      const timerId = window.setTimeout(() => {
        const pingId = `ping-${Date.now()}-${round}-${Math.random().toString(36).slice(2, 6)}`;
        const t1 = Date.now();
        pendingPingsRef.current[pingId] = { peerId, t1 };
        sendToPeerRef.current(peerId, {
          type: 'SYNC_PING',
          pingId,
          t1,
          senderId: localPeerIdRef.current,
        });
      }, round * 160);
      pingTimersRef.current.push(timerId);
    }
  }, []);

  // Trigger 3-round NTP handshake + re-share FILE_META when new peers connect
  useEffect(() => {
    connectedPeerIds.forEach((peerId) => {
      if (!pingedPeersRef.current.has(peerId)) {
        pingedPeersRef.current.add(peerId);
        startClockSyncWithPeer(peerId);

        if (fileHash && fileDuration !== null && fileName) {
          sendToPeerRef.current(peerId, {
            type: 'FILE_META',
            peerId: localPeerId,
            hash: fileHash,
            duration: fileDuration,
            fileName,
          });
        }
      }
    });

    // Clean up departed peers from ping tracking
    Array.from(pingedPeersRef.current).forEach((id) => {
      if (!activeSet.has(id)) {
        pingedPeersRef.current.delete(id);
      }
    });
  }, [activeSet, connectedPeerIds, fileDuration, fileHash, fileName, localPeerId, startClockSyncWithPeer]);

  // Combine connected remote peer FILE_META with local peer's FILE_META
  const activePeerFileMeta = useMemo(() => {
    const combined: Record<string, FileMetaInfo> = {};
    Object.entries(peerFileMeta).forEach(([peerId, meta]) => {
      if (activeSet.has(peerId)) {
        combined[peerId] = meta;
      }
    });
    if (fileHash && fileDuration !== null && fileName) {
      combined[localPeerId] = {
        peerId: localPeerId,
        hash: fileHash,
        duration: fileDuration,
        fileName,
      };
    }
    return combined;
  }, [activeSet, fileDuration, fileHash, fileName, localPeerId, peerFileMeta]);

  // Compute mismatch status for every peer against the Host's file signature
  const mismatchByPeerId = useMemo(() => {
    const result: Record<string, boolean> = {};
    const hostMeta = activePeerFileMeta[hostPeerId];
    if (!hostMeta) return result;

    Object.entries(activePeerFileMeta).forEach(([peerId, meta]) => {
      if (peerId === hostPeerId) {
        result[peerId] = false;
        return;
      }
      const hashDiffers = meta.hash !== hostMeta.hash;
      const durationDiffers = Math.abs(hostMeta.duration - meta.duration) > 0.5;
      result[peerId] = hashDiffers || durationDiffers;
    });

    return result;
  }, [activePeerFileMeta, hostPeerId]);

  // Select local video file (zero server upload) & compute fast 64KB+64KB+size SHA-256 hash
  const selectVideoFile = useCallback(async (file: File) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    pendingHashRef.current = null;

    setObjectUrl(nextUrl);
    setFileName(file.name);
    setFileHash(null);
    setFileDuration(null);
    setIsPlaying(false);
    setAutoplayBlocked(false);
    setIsHashing(true);
    setSyncStatusText('Computing fast signature…');

    try {
      const hash = await computeFastFileHash(file);
      // Verify file hasn't changed while hashing
      if (objectUrlRef.current !== nextUrl) return;
      pendingHashRef.current = hash;
      setFileHash(hash);
      setIsHashing(false);

      const el = videoRef.current;
      if (el && Number.isFinite(el.duration) && el.duration > 0) {
        setFileDuration(el.duration);
        setSyncStatusText('Paused • Ready to sync');
        broadcastRef.current({
          type: 'FILE_META',
          peerId: localPeerIdRef.current,
          hash,
          duration: el.duration,
          fileName: file.name,
        });
      }
    } catch {
      if (objectUrlRef.current === nextUrl) {
        setIsHashing(false);
        setSyncStatusText('Paused • Ready');
      }
    }
  }, []);

  const handleLoadedMetadata = useCallback(() => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration)) return;

    const duration = el.duration;
    setFileDuration(duration);
    setSyncStatusText('Paused • Ready to sync');

    const activeHash = pendingHashRef.current || fileHash;
    if (activeHash && fileName) {
      broadcastRef.current({
        type: 'FILE_META',
        peerId: localPeerIdRef.current,
        hash: activeHash,
        duration,
        fileName,
      });
    }
  }, [fileHash, fileName]);

  // Subtitle loader (.srt / .vtt -> in-memory WEBVTT Blob URL)
  const selectSubtitleFile = useCallback(async (file: File) => {
    try {
      const rawText = await file.text();
      const vttContent = convertSrtToVtt(rawText);
      const blob = new Blob([vttContent], { type: 'text/vtt' });
      const nextSubUrl = URL.createObjectURL(blob);

      if (subtitleUrlRef.current) {
        URL.revokeObjectURL(subtitleUrlRef.current);
      }
      subtitleUrlRef.current = nextSubUrl;
      setSubtitleUrl(nextSubUrl);
      setSubtitleName(file.name);
    } catch {
      // ignore invalid subtitle read
    }
  }, []);

  const clearSubtitles = useCallback(() => {
    if (subtitleUrlRef.current) {
      URL.revokeObjectURL(subtitleUrlRef.current);
      subtitleUrlRef.current = null;
    }
    setSubtitleUrl(null);
    setSubtitleName(null);
  }, []);

  const attemptPlay = useCallback((el: HTMLVideoElement) => {
    el.play()
      .then(() => {
        setAutoplayBlocked(false);
        setIsPlaying(true);
      })
      .catch(() => {
        el.muted = true;
        el.play()
          .then(() => {
            setIsPlaying(true);
            setAutoplayBlocked(true);
          })
          .catch(() => {});
      });
  }, []);

  const broadcastVideoCmd = useCallback((action: VideoCmdAction, videoTime: number) => {
    broadcastRef.current({
      type: 'VIDEO_CMD',
      action,
      videoTime,
      executeAt: Date.now() + 150,
      senderId: localPeerIdRef.current,
    });
  }, []);

  // Local <video> event handlers with echo-loop prevention
  const handleLocalPlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isRemoteActionRef.current) {
      setIsPlaying(true);
      return;
    }

    if (!canControlPlayback) {
      runAsRemoteAction(() => {
        el.pause();
        setIsPlaying(false);
      });
      return;
    }

    setIsPlaying(true);
    lastRemotePlayingRef.current = true;
    wasPlayingBeforeBufferRef.current = true;
    setSyncStatusText('In Sync • Playing');
    broadcastVideoCmd('PLAY', el.currentTime);
  }, [broadcastVideoCmd, canControlPlayback, runAsRemoteAction]);

  const handleLocalPause = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isRemoteActionRef.current) {
      setIsPlaying(false);
      return;
    }

    if (!canControlPlayback) {
      if (lastRemotePlayingRef.current) {
        runAsRemoteAction(() => {
          attemptPlay(el);
        });
      }
      return;
    }

    setIsPlaying(false);
    lastRemotePlayingRef.current = false;
    wasPlayingBeforeBufferRef.current = false;
    setSyncStatusText('Paused');
    broadcastVideoCmd('PAUSE', el.currentTime);
  }, [attemptPlay, broadcastVideoCmd, canControlPlayback, runAsRemoteAction]);

  const handleLocalSeeked = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isRemoteActionRef.current) return;

    if (!canControlPlayback) {
      return;
    }

    broadcastVideoCmd('SEEK', el.currentTime);
  }, [broadcastVideoCmd, canControlPlayback]);

  // Buffering lock handlers (onWaiting / onCanPlay)
  const handleWaiting = useCallback(() => {
    const el = videoRef.current;
    if (!el || isRemoteActionRef.current) return;
    if (el.paused && !lastRemotePlayingRef.current) return;

    wasPlayingBeforeBufferRef.current = !el.paused || lastRemotePlayingRef.current;
    setBufferingPeerIds((prev) =>
      prev.includes(localPeerIdRef.current) ? prev : [...prev, localPeerIdRef.current],
    );
    setSyncStatusText('Buffering locally…');
    broadcastRef.current({ type: 'PEER_BUFFERING', peerId: localPeerIdRef.current });

    if (!el.paused) {
      runAsRemoteAction(() => {
        el.pause();
        setIsPlaying(false);
      });
    }
  }, [runAsRemoteAction]);

  const handleCanPlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;

    const wasLocalBuffering = bufferingPeerIdsRef.current.includes(localPeerIdRef.current);
    if (!wasLocalBuffering) return;

    const remaining = bufferingPeerIdsRef.current.filter((id) => id !== localPeerIdRef.current);
    setBufferingPeerIds(remaining);
    broadcastRef.current({ type: 'PEER_READY', peerId: localPeerIdRef.current });

    if (remaining.length === 0 && wasPlayingBeforeBufferRef.current) {
      runAsRemoteAction(() => {
        attemptPlay(el);
        setSyncStatusText('In Sync • Playing');
      });
    } else if (remaining.length > 0) {
      setSyncStatusText('Waiting for peer buffer…');
    }
  }, [attemptPlay, runAsRemoteAction]);

  // Host 2000ms SYNC_HEARTBEAT broadcaster while playing
  useEffect(() => {
    if (!isHost || !isPlaying || !objectUrl || activeBufferingPeerIds.length > 0) {
      return;
    }

    const interval = window.setInterval(() => {
      const el = videoRef.current;
      if (!el || el.paused || el.seeking || el.readyState < 2) return;

      broadcastRef.current({
        type: 'SYNC_HEARTBEAT',
        hostTime: el.currentTime,
        sentAt: Date.now(),
        isPlaying: true,
        senderId: localPeerIdRef.current,
      });
      setSyncStatusText('In Sync • Host');
    }, 2000);

    return () => window.clearInterval(interval);
  }, [isHost, isPlaying, objectUrl, activeBufferingPeerIds.length]);

  // Handle incoming WebRTC File Sync protocol messages
  const handleSyncMessage = useCallback(
    (fromPeerId: string, msg: PeerDataMessage): boolean => {
      switch (msg.type) {
        case 'SYNC_PING': {
          const t2 = Date.now();
          sendToPeerRef.current(fromPeerId, {
            type: 'SYNC_PONG',
            pingId: msg.pingId,
            t1: msg.t1,
            t2,
            t3: Date.now(),
            responderId: localPeerIdRef.current,
          });
          return true;
        }

        case 'SYNC_PONG': {
          const t4 = Date.now();
          const pending = pendingPingsRef.current[msg.pingId];
          if (!pending) return true;
          delete pendingPingsRef.current[msg.pingId];

          const rtt = Math.max(0, t4 - msg.t1 - (msg.t3 - msg.t2));
          const offset = (msg.t2 - msg.t1 + (msg.t3 - t4)) / 2;

          const samples = offsetSamplesRef.current[pending.peerId] || [];
          samples.push({ rtt, offset });
          offsetSamplesRef.current[pending.peerId] = samples;

          // Select sample with lowest RTT for tightest NTP clock offset
          const best = samples.reduce((min, cur) => (cur.rtt < min.rtt ? cur : min), samples[0]);
          peerOffsetsRef.current[pending.peerId] = best.offset;

          if (pending.peerId === hostPeerIdRef.current) {
            setClockOffsetMs(Math.round(best.offset));
          }
          return true;
        }

        case 'FILE_META': {
          setPeerFileMeta((prev) => ({
            ...prev,
            [msg.peerId]: {
              peerId: msg.peerId,
              hash: msg.hash,
              duration: msg.duration,
              fileName: msg.fileName,
            },
          }));
          return true;
        }

        case 'VIDEO_CMD': {
          const el = videoRef.current;
          if (!el) return true;

          const senderOffset = peerOffsetsRef.current[msg.senderId] ?? 0;
          // executeAt is in sender's clock; Date.now() + senderOffset converts local clock to sender's clock
          const delayMs = Math.max(0, msg.executeAt - (Date.now() + senderOffset));

          if (scheduledCmdTimerRef.current !== null) {
            window.clearTimeout(scheduledCmdTimerRef.current);
          }

          scheduledCmdTimerRef.current = window.setTimeout(() => {
            scheduledCmdTimerRef.current = null;
            const targetVideo = videoRef.current;
            if (!targetVideo) return;

            runAsRemoteAction(() => {
              targetVideo.playbackRate = 1.0;
              if (Math.abs(targetVideo.currentTime - msg.videoTime) > 0.05) {
                targetVideo.currentTime = msg.videoTime;
              }
              if (msg.action === 'PLAY') {
                lastRemotePlayingRef.current = true;
                wasPlayingBeforeBufferRef.current = true;
                attemptPlay(targetVideo);
                setSyncStatusText('In Sync • Playing');
              } else if (msg.action === 'PAUSE') {
                lastRemotePlayingRef.current = false;
                wasPlayingBeforeBufferRef.current = false;
                targetVideo.pause();
                setIsPlaying(false);
                setSyncStatusText('Paused');
              } else if (msg.action === 'SEEK') {
                setSyncStatusText('In Sync • Seeked');
              }
            });
          }, delayMs);
          return true;
        }

        case 'SYNC_HEARTBEAT': {
          const el = videoRef.current;
          if (!el || isHost || !msg.isPlaying || el.readyState < 2 || el.seeking) {
            return true;
          }
          if (bufferingPeerIdsRef.current.length > 0) {
            return true;
          }

          const senderOffset = peerOffsetsRef.current[msg.senderId] ?? 0;
          const targetTime = msg.hostTime + (Date.now() + senderOffset - msg.sentAt) / 1000;
          const drift = targetTime - el.currentTime;
          const absDrift = Math.abs(drift);
          const driftMs = Math.round(absDrift * 1000);
          setLastDriftMs(driftMs);

          if (el.paused) {
            runAsRemoteAction(() => {
              el.currentTime = targetTime;
              el.playbackRate = 1.0;
              attemptPlay(el);
            });
            setSyncStatusText(`In Sync • ${driftMs}ms drift`);
            return true;
          }

          if (absDrift < 0.04) {
            if (el.playbackRate !== 1.0) el.playbackRate = 1.0;
            setSyncStatusText(`In Sync • ${driftMs}ms drift`);
          } else if (drift >= 0.04 && drift <= 0.5) {
            el.playbackRate = 1.03;
            setSyncStatusText('Catching up (1.03x)');
          } else if (drift <= -0.04 && drift >= -0.5) {
            el.playbackRate = 0.97;
            setSyncStatusText('Slowing down (0.97x)');
          } else {
            runAsRemoteAction(() => {
              el.currentTime = targetTime;
              el.playbackRate = 1.0;
            });
            setSyncStatusText(`Re-synced (${driftMs}ms jump)`);
          }
          return true;
        }

        case 'PEER_BUFFERING': {
          const el = videoRef.current;
          setBufferingPeerIds((prev) =>
            prev.includes(msg.peerId) ? prev : [...prev, msg.peerId],
          );
          if (el && !el.paused) {
            wasPlayingBeforeBufferRef.current = true;
            runAsRemoteAction(() => {
              el.pause();
              setIsPlaying(false);
            });
          }
          setSyncStatusText('Paused • Peer buffering…');
          return true;
        }

        case 'PEER_READY': {
          const el = videoRef.current;
          const remaining = bufferingPeerIdsRef.current.filter((id) => id !== msg.peerId);
          setBufferingPeerIds(remaining);

          if (remaining.length === 0 && wasPlayingBeforeBufferRef.current && el) {
            runAsRemoteAction(() => {
              attemptPlay(el);
              setSyncStatusText('In Sync • Playing');
            });
          }
          return true;
        }

        default:
          return false;
      }
    },
    [attemptPlay, isHost, runAsRemoteAction],
  );

  return {
    videoRef,
    objectUrl,
    fileName,
    fileHash,
    fileDuration,
    isHashing,
    subtitleUrl,
    subtitleName,
    peerFileMeta: activePeerFileMeta,
    mismatchByPeerId,
    bufferingPeerIds: activeBufferingPeerIds,
    syncStatusText,
    lastDriftMs,
    clockOffsetMs,
    isPlaying,
    autoplayBlocked,
    setAutoplayBlocked,
    selectVideoFile,
    handleLoadedMetadata,
    selectSubtitleFile,
    clearSubtitles,
    handleLocalPlay,
    handleLocalPause,
    handleLocalSeeked,
    handleWaiting,
    handleCanPlay,
    handleSyncMessage,
  };
}
