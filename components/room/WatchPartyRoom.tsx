'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Radio,
  UserPlus,
  PictureInPicture2,
  LogOut,
  Users,
  Tv,
  MonitorPlay,
  HardDrive,
  MonitorUp,
  PanelRightClose,
  PanelRightOpen,
  Film,
  Coffee,
  Wifi,
  AlertCircle,
} from 'lucide-react';
import {
  CallItPrediction,
  ChatMessage,
  FloatingReaction,
  HostControlsState,
  LocalMediaPreferences,
  Participant,
  PartyRecapData,
  PeerDataMessage,
  Poll,
  ScreenShareState,
  SidebarTab,
  SnackBreakPreset,
  SnackBreakState,
  SyncClockState,
  VideoFileSyncState,
  VideoLayoutMode,
  WatchMode,
  YouTubeSyncState,
} from '@/types/party';
import { INITIAL_SYNC_CLOCK, useSyncClock } from '@/hooks/useSyncClock';
import { useWebRTC } from '@/hooks/useWebRTC';
import { useVideoFileSync } from '@/hooks/useVideoFileSync';
import { formatClock, generateShortId } from '@/lib/partyUtils';
import { VideoCallGrid } from '@/components/video-call/VideoCallGrid';
import { PopOutFaces } from '@/components/video-call/PopOutFaces';
import { AnyOttMode } from '@/components/modes/AnyOttMode';
import { YouTubeSyncMode } from '@/components/modes/YouTubeSyncMode';
import { VideoFileSync } from '@/components/modes/VideoFileSync';
import { ScreenShareMode } from '@/components/modes/ScreenShareMode';
import { PlaybackDock } from './PlaybackDock';
import { SidebarTabs } from './SidebarTabs';
import { InviteModal } from './InviteModal';

interface WatchPartyRoomProps {
  roomCode: string;
  initialRoomTitle: string;
  isHost: boolean;
  prefs: LocalMediaPreferences;
  initialStream: MediaStream | null;
  onLeave: (recap: PartyRecapData) => void;
  onKicked: (reason: string) => void;
}

export function WatchPartyRoom({
  roomCode,
  initialRoomTitle,
  isHost,
  prefs,
  initialStream,
  onLeave,
  onKicked,
}: WatchPartyRoomProps) {
  const [roomTitle, setRoomTitle] = useState(initialRoomTitle || 'Movie Night');
  const [watchMode, setWatchMode] = useState<WatchMode>('ott');
  const [layoutMode, setLayoutMode] = useState<VideoLayoutMode>('cinema');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<SidebarTab>('chat');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [popOutOpen, setPopOutOpen] = useState(false);

  // Local media & PTT states
  const [camEnabled, setCamEnabled] = useState(prefs.camEnabled);
  const [micEnabled, setMicEnabled] = useState(prefs.micEnabled);
  const [movieModeMic, setMovieModeMic] = useState(prefs.movieModeMic);
  const [pttPressed, setPttPressed] = useState(false);
  const [mutedByHost, setMutedByHost] = useState(false);
  const [localReady, setLocalReady] = useState(false);

  // Room shared states
  const [clock, setClock] = useState<SyncClockState>(INITIAL_SYNC_CLOCK);
  const [youtube, setYoutube] = useState<YouTubeSyncState>({
    url: '',
    videoId: null,
    isPlaying: false,
    currentTime: 0,
    updatedAtMs: 0,
  });
  const [videoFile, setVideoFile] = useState<VideoFileSyncState>({
    fileName: null,
    isPlaying: false,
    currentTime: 0,
    updatedAtMs: 0,
  });
  const [screenShare, setScreenShare] = useState<ScreenShareState>({
    sharerId: null,
    sharerName: null,
    active: false,
  });
  const [snackBreak, setSnackBreak] = useState<SnackBreakState>({
    active: false,
    emoji: '🍿',
    label: 'Snack break',
    startedBy: '',
    endsAtMs: 0,
    durationSec: 0,
  });
  const [snackRemainingSec, setSnackRemainingSec] = useState(0);

  const [hostControls, setHostControls] = useState<HostControlsState>({
    onlyHostControlsPlayback: false,
    isLocked: false,
  });

  const [remoteParticipants, setRemoteParticipants] = useState<Record<string, Participant>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [hypeLevel, setHypeLevel] = useState(0);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [prediction, setPrediction] = useState<CallItPrediction | null>(null);

  // Recap analytics
  const [joinedAt] = useState<number>(() => Date.now());
  const emojiCountsRef = useRef<Record<string, number>>({});
  const reactionSpikesRef = useRef<Record<number, number>>({});
  const totalReactionsRef = useRef<number>(0);

  const [assignedPeerId, setAssignedPeerId] = useState<string>(() =>
    isHost ? `wp-${roomCode}-host` : `wp-${roomCode}-local`,
  );

  const localParticipant: Participant = useMemo(
    () => ({
      id: assignedPeerId,
      name: prefs.displayName,
      avatar: prefs.avatar,
      isHost,
      camEnabled,
      micEnabled: movieModeMic ? pttPressed && !mutedByHost : micEnabled && !mutedByHost,
      movieModeMic,
      isSpeaking: false,
      isReady: localReady,
      mutedByHost,
      joinedAt,
    }),
    [
      assignedPeerId,
      prefs.displayName,
      prefs.avatar,
      isHost,
      camEnabled,
      micEnabled,
      movieModeMic,
      pttPressed,
      mutedByHost,
      localReady,
      joinedAt,
    ],
  );

  const allParticipants = useMemo(() => {
    const others = Object.values(remoteParticipants).sort((a, b) => a.joinedAt - b.joinedAt);
    return [localParticipant, ...others];
  }, [localParticipant, remoteParticipants]);

  const canControlPlayback = isHost || !hostControls.onlyHostControlsPlayback;

  // Refs for authoritative host state snapshots
  const roomStateSnapshotRef = useRef({
    roomTitle,
    watchMode,
    clock,
    youtube,
    videoFile,
    screenShare,
    snackBreak,
    hostControls,
    polls,
    prediction,
    allParticipants,
  });

  useEffect(() => {
    roomStateSnapshotRef.current = {
      roomTitle,
      watchMode,
      clock,
      youtube,
      videoFile,
      screenShare,
      snackBreak,
      hostControls,
      polls,
      prediction,
      allParticipants,
    };
  }, [
    roomTitle,
    watchMode,
    clock,
    youtube,
    videoFile,
    screenShare,
    snackBreak,
    hostControls,
    polls,
    prediction,
    allParticipants,
  ]);

  const activeTabRef = useRef<SidebarTab>(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const broadcastRef = useRef<(msg: PeerDataMessage) => void>(() => {});
  const sendToPeerRef = useRef<(peerId: string, msg: PeerDataMessage) => void>(() => {});
  const disconnectPeerRef = useRef<(peerId: string) => void>(() => {});
  const stopAllMediaRef = useRef<() => void>(() => {});
  const videoFileSyncHandlerRef = useRef<(fromPeerId: string, msg: PeerDataMessage) => boolean>(
    () => false,
  );

  const {
    displaySeconds,
    countdownNumber,
    runLocalCountdownOverlay,
    playNow,
    pauseNow,
    setPartyTime,
  } = useSyncClock({
    clock,
    onClockChange: (next) => {
      setClock(next);
      broadcastRef.current({ type: 'clock-sync', clock: next });
    },
  });

  const appendSystemMessage = useCallback((text: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}-${generateShortId(4)}`,
        senderId: 'system',
        senderName: 'System',
        senderAvatar: '🎬',
        text,
        timestamp: Date.now(),
        isSystem: true,
      },
    ]);
  }, []);

  const spawnReactionLocally = useCallback(
    (emoji: string, senderId: string, senderName: string, partyTimestampSec: number) => {
      const id = `rx-${Date.now()}-${generateShortId(4)}`;
      const xPercent = 12 + Math.random() * 76;
      setFloatingReactions((prev) => [
        ...prev.slice(-24),
        { id, emoji, senderId, senderName, xPercent, createdAt: Date.now() },
      ]);

      // Track recap stats
      totalReactionsRef.current += 1;
      emojiCountsRef.current[emoji] = (emojiCountsRef.current[emoji] || 0) + 1;
      const bucketSec = Math.floor(partyTimestampSec / 15) * 15;
      reactionSpikesRef.current[bucketSec] = (reactionSpikesRef.current[bucketSec] || 0) + 1;

      // Update Hype Meter & trigger confetti at 100%
      setHypeLevel((prev) => {
        const next = prev + 16;
        if (next >= 100) {
          try {
            confetti({
              particleCount: 80,
              spread: 75,
              origin: { y: 0.72 },
              colors: ['#8b5cf6', '#ec4899', '#f43f5e', '#fbbf24', '#34d399'],
            });
          } catch {
            // ignore confetti errors in headless tests
          }
          return 0;
        }
        return next;
      });

      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2400);
    },
    [],
  );

  // Gentle hype decay over time
  useEffect(() => {
    const timer = window.setInterval(() => {
      setHypeLevel((prev) => (prev > 0 ? Math.max(0, prev - 3) : 0));
    }, 1200);
    return () => window.clearInterval(timer);
  }, []);

  const handlePeerMessage = useCallback(
    (fromPeerId: string, msg: PeerDataMessage) => {
      switch (msg.type) {
        case 'hello': {
          const joining = msg.participant;
          if (isHost && roomStateSnapshotRef.current.hostControls.isLocked) {
            const alreadyKnown = roomStateSnapshotRef.current.allParticipants.some(
              (p) => p.id === joining.id,
            );
            if (!alreadyKnown) {
              sendToPeerRef.current(fromPeerId, {
                type: 'room-locked-reject',
                reason: 'The host has locked this watch party.',
              });
              window.setTimeout(() => disconnectPeerRef.current(fromPeerId), 150);
              return;
            }
          }

          const isNewParticipant = !roomStateSnapshotRef.current.allParticipants.some(
            (p) => p.id === joining.id,
          );
          if (isNewParticipant) {
            appendSystemMessage(`${joining.avatar} ${joining.name} joined the party`);
          }
          setRemoteParticipants((prev) => ({
            ...prev,
            [joining.id]: joining,
          }));

          if (isHost) {
            const snap = roomStateSnapshotRef.current;
            const peerIds = Array.from(
              new Set([
                ...snap.allParticipants.map((p) => p.id),
                joining.id,
                fromPeerId,
              ]),
            );
            sendToPeerRef.current(fromPeerId, {
              type: 'room-state',
              roomTitle: snap.roomTitle,
              hostId: assignedPeerId,
              watchMode: snap.watchMode,
              clock: snap.clock,
              youtube: snap.youtube,
              videoFile: snap.videoFile,
              screenShare: snap.screenShare,
              snackBreak: snap.snackBreak,
              hostControls: snap.hostControls,
              participants: snap.allParticipants,
              polls: snap.polls,
              prediction: snap.prediction,
              peerIds,
            });
            broadcastRef.current({ type: 'peer-list', peerIds });
          }
          break;
        }

        case 'room-state': {
          setRoomTitle(msg.roomTitle);
          setWatchMode(msg.watchMode);
          setClock(msg.clock);
          setYoutube(msg.youtube);
          setVideoFile(msg.videoFile);
          setScreenShare(msg.screenShare);
          setSnackBreak(msg.snackBreak);
          setHostControls(msg.hostControls);
          setPolls(msg.polls);
          setPrediction(msg.prediction);
          setRemoteParticipants((prev) => {
            const next = { ...prev };
            msg.participants.forEach((p) => {
              if (p.id !== assignedPeerId) {
                next[p.id] = p;
              }
            });
            return next;
          });
          break;
        }

        case 'participant-update': {
          if (msg.participantId === assignedPeerId) return;
          setRemoteParticipants((prev) => {
            const existing = prev[msg.participantId];
            if (!existing) return prev;
            return {
              ...prev,
              [msg.participantId]: { ...existing, ...msg.patch },
            };
          });
          break;
        }

        case 'participant-left': {
          const leaving = roomStateSnapshotRef.current.allParticipants.find(
            (p) => p.id === msg.participantId,
          );
          if (leaving) {
            appendSystemMessage(`${leaving.avatar} ${leaving.name} left the party`);
          }
          setRemoteParticipants((prev) => {
            if (!(msg.participantId in prev)) return prev;
            const next = { ...prev };
            delete next[msg.participantId];
            return next;
          });
          break;
        }

        case 'watch-mode':
          setWatchMode(msg.mode);
          break;

        case 'clock-sync':
          setClock(msg.clock);
          break;

        case 'countdown-trigger':
          runLocalCountdownOverlay(() => {
            setClock({
              isPlaying: true,
              baseTimeSec: msg.targetBaseTimeSec,
              updatedAtMs: Date.now(),
              countdownActive: false,
              countdownValue: 0,
            });
          });
          break;

        case 'youtube-sync':
          setYoutube(msg.youtube);
          break;

        case 'file-sync':
          setVideoFile(msg.videoFile);
          break;

        case 'screen-share-state':
          setScreenShare(msg.screenShare);
          break;

        case 'snack-break':
          setSnackBreak(msg.snackBreak);
          if (msg.snackBreak.active) {
            appendSystemMessage(
              `${msg.snackBreak.emoji} ${msg.snackBreak.label} (${Math.round(
                msg.snackBreak.durationSec / 60,
              )}m) started by ${msg.snackBreak.startedBy}`,
            );
          }
          break;

        case 'chat':
          setMessages((prev) => [...prev, msg.message]);
          if (activeTabRef.current !== 'chat') {
            setUnreadChatCount((c) => c + 1);
          }
          break;

        case 'reaction':
          spawnReactionLocally(
            msg.emoji,
            msg.senderId,
            msg.senderName,
            msg.partyTimestampSec,
          );
          break;

        case 'host-controls':
          setHostControls(msg.hostControls);
          break;

        case 'host-action':
          if (msg.targetPeerId === assignedPeerId) {
            if (msg.action === 'mute') {
              setMutedByHost(true);
              setMicEnabled(false);
              appendSystemMessage('Host muted your microphone.');
            } else if (msg.action === 'unmute') {
              setMutedByHost(false);
              appendSystemMessage('Host unmuted your microphone.');
            } else if (msg.action === 'kick') {
              stopAllMediaRef.current();
              onKicked('You were removed from the party by the host.');
            }
          }
          break;

        case 'room-locked-reject':
          stopAllMediaRef.current();
          onKicked(msg.reason);
          break;

        case 'poll-create':
          setPolls((prev) => [msg.poll, ...prev]);
          break;

        case 'poll-vote':
          setPolls((prev) =>
            prev.map((poll) => {
              if (poll.id !== msg.pollId) return poll;
              return {
                ...poll,
                options: poll.options.map((opt) => {
                  const cleaned = opt.voterIds.filter((id) => id !== msg.voterId);
                  if (opt.id === msg.optionId) {
                    return { ...opt, voterIds: [...cleaned, msg.voterId] };
                  }
                  return { ...opt, voterIds: cleaned };
                }),
              };
            }),
          );
          break;

        case 'prediction-create':
          setPrediction(msg.prediction);
          break;

        case 'prediction-guess':
          setPrediction((prev) => {
            if (!prev || prev.id !== msg.predictionId) return prev;
            return {
              ...prev,
              guesses: {
                ...prev.guesses,
                [msg.guess.peerId]: msg.guess,
              },
            };
          });
          break;

        case 'prediction-reveal':
          setPrediction((prev) => {
            if (!prev || prev.id !== msg.predictionId) return prev;
            return { ...prev, revealed: true };
          });
          break;

        default:
          videoFileSyncHandlerRef.current(fromPeerId, msg);
          break;
      }
    },
    [
      appendSystemMessage,
      assignedPeerId,
      isHost,
      onKicked,
      runLocalCountdownOverlay,
      spawnReactionLocally,
    ],
  );

  const handlePeerDisconnected = useCallback(
    (peerId: string) => {
      const target = roomStateSnapshotRef.current.allParticipants.find((p) => p.id === peerId);
      if (target) {
        appendSystemMessage(`${target.avatar} ${target.name} disconnected`);
      }
      setRemoteParticipants((prev) => {
        if (!(peerId in prev)) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
    },
    [appendSystemMessage],
  );

  const {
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
  } = useWebRTC({
    roomCode,
    isHost,
    localParticipant,
    initialStream,
    onMessage: handlePeerMessage,
    onPeerDisconnected: handlePeerDisconnected,
    onPeerIdAssigned: (id) => setAssignedPeerId(id),
  });

  const hostParticipantId = useMemo(() => {
    const found = allParticipants.find((p) => p.isHost);
    return found?.id || `wp-${roomCode.toUpperCase()}-host`;
  }, [allParticipants, roomCode]);

  const videoFileSync = useVideoFileSync({
    localPeerId: localParticipant.id,
    hostPeerId: hostParticipantId,
    isHost,
    canControlPlayback,
    connectedPeerIds,
    broadcast,
    sendToPeer,
  });

  useEffect(() => {
    videoFileSyncHandlerRef.current = videoFileSync.handleSyncMessage;
  }, [videoFileSync.handleSyncMessage]);

  useEffect(() => {
    broadcastRef.current = broadcast;
    sendToPeerRef.current = sendToPeer;
    disconnectPeerRef.current = disconnectPeer;
    stopAllMediaRef.current = stopAllMedia;
  }, [broadcast, sendToPeer, disconnectPeer, stopAllMedia]);

  // Broadcast local participant updates whenever mic/cam/ready/movieMode changes
  useEffect(() => {
    if (!myPeerId) return;
    broadcast({
      type: 'participant-update',
      participantId: myPeerId,
      patch: {
        camEnabled,
        micEnabled: movieModeMic ? pttPressed && !mutedByHost : micEnabled && !mutedByHost,
        movieModeMic,
        isReady: localReady,
        mutedByHost,
      },
    });
  }, [
    myPeerId,
    camEnabled,
    micEnabled,
    movieModeMic,
    pttPressed,
    mutedByHost,
    localReady,
    broadcast,
  ]);

  // Sync hardware mic track whenever micEnabled / movieModeMic / pttPressed / mutedByHost changes
  useEffect(() => {
    syncMicrophoneState({
      micEnabled,
      movieModeMic,
      pttPressed,
      mutedByHost,
    });
  }, [micEnabled, movieModeMic, pttPressed, mutedByHost, syncMicrophoneState]);

  // Spacebar Push-to-Talk listener when Movie-Mode Mic is active
  useEffect(() => {
    if (!movieModeMic) {
      return;
    }

    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isEditable(e.target)) {
        e.preventDefault();
        setPttPressed(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setPttPressed(false);
      }
    };

    const onBlur = () => setPttPressed(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [movieModeMic]);

  const handleCountdownAndPlay = useCallback(() => {
    if (!canControlPlayback) return;
    const targetSec = displaySeconds;
    broadcast({ type: 'countdown-trigger', targetBaseTimeSec: targetSec });
    runLocalCountdownOverlay(() => {
      const nextClock: SyncClockState = {
        isPlaying: true,
        baseTimeSec: targetSec,
        updatedAtMs: Date.now(),
        countdownActive: false,
        countdownValue: 0,
      };
      setClock(nextClock);
      broadcast({ type: 'clock-sync', clock: nextClock });
    });
  }, [canControlPlayback, displaySeconds, broadcast, runLocalCountdownOverlay]);

  const handleEndSnackBreak = useCallback(() => {
    if (!canControlPlayback) return;
    const cleared: SnackBreakState = {
      active: false,
      emoji: '🍿',
      label: 'Snack break',
      startedBy: '',
      endsAtMs: 0,
      durationSec: 0,
    };
    setSnackBreak(cleared);
    broadcast({ type: 'snack-break', snackBreak: cleared });
    handleCountdownAndPlay();
  }, [canControlPlayback, broadcast, handleCountdownAndPlay]);

  // Snack break live countdown timer
  useEffect(() => {
    if (!snackBreak.active) {
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((snackBreak.endsAtMs - Date.now()) / 1000));
      setSnackRemainingSec(rem);
      if (rem === 0 && isHost) {
        handleEndSnackBreak();
      }
    };

    const initialTimer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 500);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [snackBreak.active, snackBreak.endsAtMs, isHost, handleEndSnackBreak]);

  const handleToggleCam = async () => {
    const next = !camEnabled;
    const actual = await setCameraEnabled(next);
    setCamEnabled(actual);
  };

  const handleToggleMic = () => {
    if (mutedByHost) return;
    if (movieModeMic) {
      setMovieModeMic(false);
      setPttPressed(false);
      setMicEnabled(true);
      return;
    }
    setMicEnabled((m) => !m);
  };

  const handleToggleMovieModeMic = () => {
    if (mutedByHost) return;
    setPttPressed(false);
    setMovieModeMic((prev) => {
      const next = !prev;
      if (next) setMicEnabled(false);
      return next;
    });
  };

  const handleStartSnackBreak = (preset: SnackBreakPreset) => {
    if (!canControlPlayback) return;
    pauseNow();
    if (watchMode === 'youtube' && youtube.isPlaying) {
      const nextYt = { ...youtube, isPlaying: false, updatedAtMs: Date.now() };
      setYoutube(nextYt);
      broadcast({ type: 'youtube-sync', youtube: nextYt });
    }
    if (watchMode === 'file' && videoFileSync.videoRef.current && !videoFileSync.videoRef.current.paused) {
      videoFileSync.videoRef.current.pause();
    }

    const durationSec = preset.minutes * 60;
    const nextBreak: SnackBreakState = {
      active: true,
      emoji: preset.emoji,
      label: preset.label,
      startedBy: prefs.displayName,
      endsAtMs: Date.now() + durationSec * 1000,
      durationSec,
    };
    setSnackRemainingSec(durationSec);
    setSnackBreak(nextBreak);
    broadcast({ type: 'snack-break', snackBreak: nextBreak });
    appendSystemMessage(
      `${preset.emoji} ${preset.label} (${preset.minutes}m) started by ${prefs.displayName}`,
    );
  };

  const handleTriggerReaction = (emoji: string) => {
    const partySec = Math.floor(displaySeconds);
    spawnReactionLocally(emoji, localParticipant.id, localParticipant.name, partySec);
    broadcast({
      type: 'reaction',
      emoji,
      senderId: localParticipant.id,
      senderName: localParticipant.name,
      partyTimestampSec: partySec,
    });
  };

  const handleSendMessage = (text: string) => {
    const message: ChatMessage = {
      id: `msg-${Date.now()}-${generateShortId(4)}`,
      senderId: localParticipant.id,
      senderName: localParticipant.name,
      senderAvatar: localParticipant.avatar,
      text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, message]);
    broadcast({ type: 'chat', message });
  };

  const handleCreatePoll = (question: string, options: string[]) => {
    const poll: Poll = {
      id: `poll-${Date.now()}-${generateShortId(4)}`,
      question,
      options: options.map((text, idx) => ({
        id: `opt-${idx}-${generateShortId(3)}`,
        text,
        voterIds: [],
      })),
      createdBy: localParticipant.name,
      createdAt: Date.now(),
    };
    setPolls((prev) => [poll, ...prev]);
    broadcast({ type: 'poll-create', poll });
  };

  const handleVotePoll = (pollId: string, optionId: string) => {
    const voterId = localParticipant.id;
    setPolls((prev) =>
      prev.map((poll) => {
        if (poll.id !== pollId) return poll;
        return {
          ...poll,
          options: poll.options.map((opt) => {
            const cleaned = opt.voterIds.filter((id) => id !== voterId);
            if (opt.id === optionId) {
              return { ...opt, voterIds: [...cleaned, voterId] };
            }
            return { ...opt, voterIds: cleaned };
          }),
        };
      }),
    );
    broadcast({ type: 'poll-vote', pollId, optionId, voterId });
  };

  const handleCreatePrediction = (question: string) => {
    const nextPred: CallItPrediction = {
      id: `pred-${Date.now()}-${generateShortId(4)}`,
      question,
      revealed: false,
      createdBy: localParticipant.name,
      createdAt: Date.now(),
      guesses: {},
    };
    setPrediction(nextPred);
    broadcast({ type: 'prediction-create', prediction: nextPred });
  };

  const handleSubmitGuess = (predictionId: string, guessText: string) => {
    const guess = {
      peerId: localParticipant.id,
      peerName: localParticipant.name,
      peerAvatar: localParticipant.avatar,
      guess: guessText,
      submittedAt: Date.now(),
    };
    setPrediction((prev) => {
      if (!prev || prev.id !== predictionId) return prev;
      return {
        ...prev,
        guesses: {
          ...prev.guesses,
          [localParticipant.id]: guess,
        },
      };
    });
    broadcast({ type: 'prediction-guess', predictionId, guess });
  };

  const handleRevealPrediction = (predictionId: string) => {
    setPrediction((prev) => {
      if (!prev || prev.id !== predictionId) return prev;
      return { ...prev, revealed: true };
    });
    broadcast({ type: 'prediction-reveal', predictionId });
  };

  const handleStartScreenShare = async () => {
    const stream = await startScreenShare(() => {
      const nextState: ScreenShareState = {
        sharerId: null,
        sharerName: null,
        active: false,
      };
      setScreenShare(nextState);
      broadcast({ type: 'screen-share-state', screenShare: nextState });
    });

    if (stream) {
      const nextState: ScreenShareState = {
        sharerId: localParticipant.id,
        sharerName: localParticipant.name,
        active: true,
      };
      setScreenShare(nextState);
      setWatchMode('screen');
      broadcast({ type: 'screen-share-state', screenShare: nextState });
      broadcast({ type: 'watch-mode', mode: 'screen' });
    }
  };

  const handleStopScreenShare = () => {
    stopScreenShare();
    const nextState: ScreenShareState = {
      sharerId: null,
      sharerName: null,
      active: false,
    };
    setScreenShare(nextState);
    broadcast({ type: 'screen-share-state', screenShare: nextState });
  };

  const handleLeaveParty = () => {
    if (myPeerId) {
      broadcast({ type: 'participant-left', participantId: myPeerId });
    }
    stopAllMedia();

    const totalWatchSeconds = Math.max(
      1,
      Math.round((Date.now() - joinedAt) / 1000),
    );
    const topEmojis = Object.entries(emojiCountsRef.current)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([emoji, count]) => ({ emoji, count }));

    let bestBucketSec = 0;
    let bestBucketCount = 0;
    Object.entries(reactionSpikesRef.current).forEach(([secStr, cnt]) => {
      if (cnt > bestBucketCount) {
        bestBucketCount = cnt;
        bestBucketSec = Number(secStr);
      }
    });

    onLeave({
      roomCode,
      roomTitle,
      totalWatchSeconds,
      totalReactions: totalReactionsRef.current,
      topEmojis,
      peakSpikeTimestamp: formatClock(bestBucketSec),
      peakSpikeCount: bestBucketCount,
      participantCount: allParticipants.length,
    });
  };

  const WATCH_MODES: Array<{ id: WatchMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'ott', label: 'Any OTT', icon: Tv },
    { id: 'youtube', label: 'YouTube Sync', icon: MonitorPlay },
    { id: 'file', label: 'Video File Sync', icon: HardDrive },
    { id: 'screen', label: 'Screen Share', icon: MonitorUp },
  ];

  return (
    <div className="flex min-h-screen lg:h-screen flex-col lg:overflow-hidden bg-[#09090b] text-zinc-100">
      {/* Top Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272a] bg-[#18181b]/95 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-rose-500 text-white">
            <Film className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold text-white">{roomTitle}</h1>
              <span className="rounded-md border border-[#27272a] bg-[#09090b] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-300">
                {roomCode}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Users className="h-3 w-3" />
                {allParticipants.length} {allParticipants.length === 1 ? 'person' : 'people'}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Wifi className="h-3 w-3 text-violet-400" />
                {connectionStatus === 'solo'
                  ? 'Solo Preview'
                  : connectionStatus === 'connected'
                    ? 'P2P Connected'
                    : connectionStatus === 'waiting-host'
                      ? 'Waiting for Host…'
                      : connectionStatus === 'error'
                        ? 'Signaling Issue'
                        : 'Connecting…'}
              </span>
            </div>
          </div>
        </div>

        {/* Center/Right Quick Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Cam Toggle */}
          <button
            type="button"
            onClick={handleToggleCam}
            title={camEnabled ? 'Turn camera off' : 'Turn camera on'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              camEnabled
                ? 'border border-[#27272a] bg-[#09090b] text-zinc-200 hover:border-zinc-700'
                : 'bg-rose-600/90 text-white hover:bg-rose-500'
            }`}
          >
            {camEnabled ? <Video className="h-3.5 w-3.5 text-emerald-400" /> : <VideoOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{camEnabled ? 'Cam' : 'Cam Off'}</span>
          </button>

          {/* Quick Mic Toggle */}
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={mutedByHost}
            title={micEnabled ? 'Mute mic' : 'Unmute mic'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 cursor-pointer ${
              micEnabled && !movieModeMic && !mutedByHost
                ? 'border border-[#27272a] bg-[#09090b] text-zinc-200 hover:border-zinc-700'
                : 'bg-rose-600/90 text-white hover:bg-rose-500'
            }`}
          >
            {micEnabled && !movieModeMic && !mutedByHost ? (
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {mutedByHost ? 'Host Muted' : movieModeMic ? 'PTT Mode' : micEnabled ? 'Mic' : 'Muted'}
            </span>
          </button>

          {/* Movie-Mode Mic (Push-to-Talk) Status & Hold Button */}
          <button
            type="button"
            aria-label="Movie-mode mic toggle"
            aria-pressed={movieModeMic}
            onClick={handleToggleMovieModeMic}
            onPointerDown={() => movieModeMic && !mutedByHost && setPttPressed(true)}
            onPointerUp={() => setPttPressed(false)}
            onPointerCancel={() => setPttPressed(false)}
            onPointerLeave={() => setPttPressed(false)}
            title="Movie-Mode Mic: keep muted & hold Spacebar to talk"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition touch-none select-none cursor-pointer ${
              movieModeMic
                ? pttPressed
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 ring-2 ring-emerald-400/40'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-[#27272a] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {movieModeMic ? (pttPressed ? 'Talking…' : 'Movie Mic (Space)') : 'Movie Mic'}
            </span>
          </button>

          {/* Invite */}
          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Invite</span>
          </button>

          {/* Pop-out Faces */}
          <button
            type="button"
            aria-label="Pop-out faces"
            aria-pressed={popOutOpen}
            onClick={() => setPopOutOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              popOutOpen
                ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                : 'border-[#27272a] bg-[#09090b] text-zinc-200 hover:border-zinc-700'
            }`}
          >
            <PictureInPicture2 className="h-3.5 w-3.5 text-violet-400" />
            <span className="hidden lg:inline">Pop-out faces</span>
          </button>

          {/* Sidebar Collapse */}
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="rounded-xl border border-[#27272a] bg-[#09090b] p-1.5 text-zinc-300 hover:text-white cursor-pointer"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>

          {/* Leave */}
          <button
            type="button"
            onClick={handleLeaveParty}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Leave</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row lg:overflow-hidden">
        {/* Left / Center Stage */}
        <main className="relative flex flex-1 min-w-0 flex-col gap-3 p-3 sm:p-4 lg:overflow-y-auto">
          {/* Permission / Signaling Notices */}
          {(mediaPermissionError || connectionError) && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>{mediaPermissionError || connectionError}</span>
            </div>
          )}

          {/* Snack Break Live Banner */}
          {snackBreak.active && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-100">
              <div className="flex items-center gap-2 font-semibold">
                <Coffee className="h-4 w-4 text-amber-400" />
                <span>
                  {snackBreak.emoji} {snackBreak.label} — paused by {snackBreak.startedBy}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                  {formatClock(snackRemainingSec)}
                </span>
                {canControlPlayback && (
                  <button
                    type="button"
                    onClick={handleEndSnackBreak}
                    className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-black hover:bg-amber-400 cursor-pointer"
                  >
                    Resume Now
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Watch Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#27272a] bg-[#18181b] p-1">
              {WATCH_MODES.map((m) => {
                const Icon = m.icon;
                const active = watchMode === m.id && layoutMode === 'cinema';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setLayoutMode('cinema');
                      setWatchMode(m.id);
                      if (canControlPlayback) {
                        broadcast({ type: 'watch-mode', mode: m.id });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-violet-600 to-rose-600 text-white shadow'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {movieModeMic && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                <span>
                  Mic muted (Movie Mode) — hold{' '}
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono">Space</kbd> or press
                </span>
                <button
                  type="button"
                  onPointerDown={() => !mutedByHost && setPttPressed(true)}
                  onPointerUp={() => setPttPressed(false)}
                  onPointerCancel={() => setPttPressed(false)}
                  onPointerLeave={() => setPttPressed(false)}
                  className={`rounded-md px-2.5 py-1 text-[10px] font-bold touch-none select-none cursor-pointer ${
                    pttPressed
                      ? 'bg-emerald-400 text-black'
                      : 'bg-zinc-800 text-white hover:bg-zinc-700'
                  }`}
                >
                  {pttPressed ? 'Talking…' : 'Hold to Talk'}
                </button>
                <button
                  type="button"
                  onClick={handleToggleMic}
                  className="rounded-md bg-amber-500 px-2 py-1 text-[10px] font-bold text-black hover:bg-amber-400 cursor-pointer"
                >
                  Always-On Mic
                </button>
              </div>
            )}
          </div>

          {/* Stage View: Focus Video Call Grid OR Active Watch Mode */}
          <div className="relative flex-1 min-h-0 overflow-y-auto">
            {layoutMode === 'focus' ? (
              <div className="h-full rounded-2xl border border-[#27272a] bg-[#18181b]/70 p-4 overflow-y-auto">
                <VideoCallGrid
                  participants={allParticipants}
                  localPeerId={localParticipant.id}
                  localStream={localStream}
                  remoteCameraStreams={remoteCameraStreams}
                  layoutMode="focus"
                  pttActive={pttPressed}
                  onToggleLayout={() => setLayoutMode('cinema')}
                />
              </div>
            ) : (
              <>
                {watchMode === 'ott' && (
                  <AnyOttMode
                    clock={clock}
                    displaySeconds={displaySeconds}
                    participants={allParticipants}
                    localReady={localReady}
                    canControlPlayback={canControlPlayback}
                    onToggleReady={() => setLocalReady((r) => !r)}
                    onSetPartyTime={(sec) => setPartyTime(sec)}
                    onCountdownAndPlay={handleCountdownAndPlay}
                    onPause={pauseNow}
                    onPlay={playNow}
                  />
                )}

                {watchMode === 'youtube' && (
                  <YouTubeSyncMode
                    youtube={youtube}
                    canControlPlayback={canControlPlayback}
                    onUpdateYouTube={(next) => {
                      setYoutube(next);
                      broadcast({ type: 'youtube-sync', youtube: next });
                    }}
                  />
                )}

                {watchMode === 'file' && (
                  <VideoFileSync
                    videoRef={videoFileSync.videoRef}
                    objectUrl={videoFileSync.objectUrl}
                    fileName={videoFileSync.fileName}
                    fileHash={videoFileSync.fileHash}
                    fileDuration={videoFileSync.fileDuration}
                    isHashing={videoFileSync.isHashing}
                    subtitleUrl={videoFileSync.subtitleUrl}
                    subtitleName={videoFileSync.subtitleName}
                    participants={allParticipants}
                    localPeerId={localParticipant.id}
                    peerFileMeta={videoFileSync.peerFileMeta}
                    mismatchByPeerId={videoFileSync.mismatchByPeerId}
                    bufferingPeerIds={videoFileSync.bufferingPeerIds}
                    syncStatusText={videoFileSync.syncStatusText}
                    clockOffsetMs={videoFileSync.clockOffsetMs}
                    canControlPlayback={canControlPlayback}
                    autoplayBlocked={videoFileSync.autoplayBlocked}
                    onDismissAutoplayBlocked={() => videoFileSync.setAutoplayBlocked(false)}
                    onSelectVideoFile={videoFileSync.selectVideoFile}
                    onLoadedMetadata={videoFileSync.handleLoadedMetadata}
                    onSelectSubtitleFile={videoFileSync.selectSubtitleFile}
                    onClearSubtitles={videoFileSync.clearSubtitles}
                    onPlay={videoFileSync.handleLocalPlay}
                    onPause={videoFileSync.handleLocalPause}
                    onSeeked={videoFileSync.handleLocalSeeked}
                    onWaiting={videoFileSync.handleWaiting}
                    onCanPlay={videoFileSync.handleCanPlay}
                  />
                )}

                {watchMode === 'screen' && (
                  <ScreenShareMode
                    localScreenStream={localScreenStream}
                    remoteScreenStreams={remoteScreenStreams}
                    screenShare={screenShare}
                    canControlPlayback={canControlPlayback}
                    onStartScreenShare={handleStartScreenShare}
                    onStopScreenShare={handleStopScreenShare}
                  />
                )}
              </>
            )}

            {/* Floating Emoji Reactions Overlay */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {floatingReactions.map((rx) => (
                <div
                  key={rx.id}
                  style={{ left: `${rx.xPercent}%` }}
                  className="animate-float-up absolute bottom-4 flex flex-col items-center"
                >
                  <span className="text-4xl drop-shadow-lg">{rx.emoji}</span>
                  <span className="mt-0.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200">
                    {rx.senderName}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Playback Action Bar & Social Dock */}
          <PlaybackDock
            hypeLevel={hypeLevel}
            snackBreak={snackBreak}
            canControlPlayback={canControlPlayback}
            onTriggerReaction={handleTriggerReaction}
            onStartSnackBreak={handleStartSnackBreak}
            onEndSnackBreak={handleEndSnackBreak}
          />
        </main>

        {/* Right Collapsible Sidebar */}
        {sidebarOpen && (
          <aside className="flex w-full lg:w-[360px] lg:max-w-[360px] shrink-0 flex-col gap-3 border-t lg:border-t-0 lg:border-l border-[#27272a] bg-[#18181b]/95 p-3 min-h-[420px] lg:min-h-0">
            {layoutMode === 'cinema' && (
              <VideoCallGrid
                participants={allParticipants}
                localPeerId={localParticipant.id}
                localStream={localStream}
                remoteCameraStreams={remoteCameraStreams}
                layoutMode="cinema"
                pttActive={pttPressed}
                onToggleLayout={() => setLayoutMode('focus')}
              />
            )}

            <SidebarTabs
              activeTab={activeTab}
              onTabChange={(tab) => {
                setActiveTab(tab);
                if (tab === 'chat') {
                  setUnreadChatCount(0);
                }
              }}
              messages={messages}
              unreadChatCount={unreadChatCount}
              participants={allParticipants}
              localPeerId={localParticipant.id}
              isHost={isHost}
              hostControls={hostControls}
              polls={polls}
              prediction={prediction}
              fileMismatchByPeerId={videoFileSync.mismatchByPeerId}
              onSendMessage={handleSendMessage}
              onUpdateHostControls={(next) => {
                setHostControls(next);
                broadcast({ type: 'host-controls', hostControls: next });
              }}
              onHostPeerAction={(targetPeerId, action) => {
                broadcast({ type: 'host-action', targetPeerId, action });
                if (action === 'kick') {
                  window.setTimeout(() => disconnectPeer(targetPeerId), 150);
                }
              }}
              onCreatePoll={handleCreatePoll}
              onVotePoll={handleVotePoll}
              onCreatePrediction={handleCreatePrediction}
              onSubmitGuess={handleSubmitGuess}
              onRevealPrediction={handleRevealPrediction}
            />
          </aside>
        )}
      </div>

      {/* Synchronized Full-Screen 3-2-1 Play! Countdown Overlay */}
      {countdownNumber !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm pointer-events-none">
          <div className="flex flex-col items-center text-center animate-pulse">
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-rose-400 bg-clip-text text-8xl font-extrabold text-transparent drop-shadow-2xl sm:text-9xl">
              {countdownNumber > 0 ? countdownNumber : 'Play!'}
            </span>
            <span className="mt-2 text-sm font-semibold uppercase tracking-[0.25em] text-zinc-300">
              Press play together
            </span>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      <InviteModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        roomCode={roomCode}
        roomTitle={roomTitle}
      />

      {/* Pop-out PiP Faces */}
      <PopOutFaces
        isOpen={popOutOpen}
        onClose={() => setPopOutOpen(false)}
        participants={allParticipants}
        localPeerId={localParticipant.id}
        localStream={localStream}
        remoteCameraStreams={remoteCameraStreams}
      />
    </div>
  );
}
