export type WatchMode = 'ott' | 'youtube' | 'file' | 'screen';

export type SidebarTab = 'chat' | 'people' | 'games';

export type VideoLayoutMode = 'cinema' | 'focus';

export const EMOJI_AVATARS = [
  '🍿',
  '🎬',
  '🦄',
  '🐼',
  '🦊',
  '👽',
  '🤖',
  '🐸',
  '👻',
  '🦁',
  '🐙',
  '🌶️',
] as const;

export const REACTION_EMOJIS = ['😂', '😱', '😭', '🔥', '❤️', '👏', '🤯', '💀'] as const;

export interface SnackBreakPreset {
  id: string;
  emoji: string;
  label: string;
  minutes: number;
}

export const SNACK_BREAK_PRESETS: SnackBreakPreset[] = [
  { id: 'snack', emoji: '🍿', label: 'Snack break', minutes: 5 },
  { id: 'bathroom', emoji: '🚻', label: 'Bathroom', minutes: 3 },
  { id: 'phone', emoji: '📞', label: 'Phone call', minutes: 5 },
  { id: 'refill', emoji: '🥤', label: 'Refill', minutes: 2 },
  { id: 'stretch', emoji: '🧘', label: 'Stretch', minutes: 2 },
];

export interface Participant {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  camEnabled: boolean;
  micEnabled: boolean;
  movieModeMic: boolean;
  isSpeaking: boolean;
  isReady: boolean;
  mutedByHost: boolean;
  joinedAt: number;
}

export interface LocalMediaPreferences {
  displayName: string;
  avatar: string;
  camEnabled: boolean;
  micEnabled: boolean;
  movieModeMic: boolean;
}

export interface SyncClockState {
  isPlaying: boolean;
  baseTimeSec: number;
  updatedAtMs: number;
  countdownActive: boolean;
  countdownValue: number; // 3, 2, 1, 0
}

export interface YouTubeSyncState {
  url: string;
  videoId: string | null;
  isPlaying: boolean;
  currentTime: number;
  updatedAtMs: number;
}

export interface VideoFileSyncState {
  fileName: string | null;
  isPlaying: boolean;
  currentTime: number;
  updatedAtMs: number;
}

export interface ScreenShareState {
  sharerId: string | null;
  sharerName: string | null;
  active: boolean;
}

export interface SnackBreakState {
  active: boolean;
  emoji: string;
  label: string;
  startedBy: string;
  endsAtMs: number;
  durationSec: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  senderId: string;
  senderName: string;
  xPercent: number;
  createdAt: number;
}

export interface PollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  createdBy: string;
  createdAt: number;
}

export interface PredictionGuess {
  peerId: string;
  peerName: string;
  peerAvatar: string;
  guess: string;
  submittedAt: number;
}

export interface FileMetaInfo {
  peerId: string;
  hash: string;
  duration: number;
  fileName: string;
}

export type VideoCmdAction = 'PLAY' | 'PAUSE' | 'SEEK';

export interface CallItPrediction {
  id: string;
  question: string;
  revealed: boolean;
  createdBy: string;
  createdAt: number;
  guesses: Record<string, PredictionGuess>;
}

export interface HostControlsState {
  onlyHostControlsPlayback: boolean;
  isLocked: boolean;
}

export interface RecentRoom {
  roomCode: string;
  roomTitle: string;
  lastJoinedAt: number;
  isHost: boolean;
}

export interface ReactionBucket {
  minuteLabel: string;
  timestampSec: number;
  count: number;
}

export interface PartyRecapData {
  roomCode: string;
  roomTitle: string;
  totalWatchSeconds: number;
  totalReactions: number;
  topEmojis: Array<{ emoji: string; count: number }>;
  peakSpikeTimestamp: string;
  peakSpikeCount: number;
  participantCount: number;
}

export type PeerDataMessage =
  | {
      type: 'hello';
      participant: Participant;
    }
  | {
      type: 'room-state';
      roomTitle: string;
      hostId: string;
      watchMode: WatchMode;
      clock: SyncClockState;
      youtube: YouTubeSyncState;
      videoFile: VideoFileSyncState;
      screenShare: ScreenShareState;
      snackBreak: SnackBreakState;
      hostControls: HostControlsState;
      participants: Participant[];
      polls: Poll[];
      prediction: CallItPrediction | null;
      peerIds: string[];
    }
  | {
      type: 'peer-list';
      peerIds: string[];
    }
  | {
      type: 'participant-update';
      participantId: string;
      patch: Partial<Participant>;
    }
  | {
      type: 'participant-left';
      participantId: string;
    }
  | {
      type: 'watch-mode';
      mode: WatchMode;
    }
  | {
      type: 'clock-sync';
      clock: SyncClockState;
    }
  | {
      type: 'countdown-trigger';
      targetBaseTimeSec: number;
    }
  | {
      type: 'youtube-sync';
      youtube: YouTubeSyncState;
    }
  | {
      type: 'file-sync';
      videoFile: VideoFileSyncState;
    }
  | {
      type: 'screen-share-state';
      screenShare: ScreenShareState;
    }
  | {
      type: 'snack-break';
      snackBreak: SnackBreakState;
    }
  | {
      type: 'chat';
      message: ChatMessage;
    }
  | {
      type: 'reaction';
      emoji: string;
      senderId: string;
      senderName: string;
      partyTimestampSec: number;
    }
  | {
      type: 'host-controls';
      hostControls: HostControlsState;
    }
  | {
      type: 'host-action';
      targetPeerId: string;
      action: 'mute' | 'unmute' | 'kick';
    }
  | {
      type: 'room-locked-reject';
      reason: string;
    }
  | {
      type: 'poll-create';
      poll: Poll;
    }
  | {
      type: 'poll-vote';
      pollId: string;
      optionId: string;
      voterId: string;
    }
  | {
      type: 'prediction-create';
      prediction: CallItPrediction;
    }
  | {
      type: 'prediction-guess';
      predictionId: string;
      guess: PredictionGuess;
    }
  | {
      type: 'prediction-reveal';
      predictionId: string;
    }
  | {
      type: 'FILE_META';
      peerId: string;
      hash: string;
      duration: number;
      fileName: string;
    }
  | {
      type: 'SYNC_PING';
      pingId: string;
      t1: number;
      senderId: string;
    }
  | {
      type: 'SYNC_PONG';
      pingId: string;
      t1: number;
      t2: number;
      t3: number;
      responderId: string;
    }
  | {
      type: 'VIDEO_CMD';
      action: VideoCmdAction;
      videoTime: number;
      executeAt: number;
      senderId: string;
    }
  | {
      type: 'SYNC_HEARTBEAT';
      hostTime: number;
      sentAt: number;
      isPlaying: boolean;
      senderId: string;
    }
  | {
      type: 'PEER_BUFFERING';
      peerId: string;
    }
  | {
      type: 'PEER_READY';
      peerId: string;
    };
