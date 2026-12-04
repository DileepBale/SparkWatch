import { RecentRoom } from '@/types/party';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECENT_ROOMS_KEY = 'watchparty_recent_rooms_v1';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[idx];
  }
  return code;
}

export function generateShortId(length = 6): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function parseJoinInput(raw: string): {
  valid: boolean;
  roomCode?: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Paste a party link or 6-character room code.' };
  }

  // Match #join=XXXXXX anywhere in a pasted URL or fragment
  const hashMatch = trimmed.match(/#join=([A-Za-z0-9]{6})(?:&|$|\s)/i);
  if (hashMatch) {
    return { valid: true, roomCode: hashMatch[1].toUpperCase() };
  }

  // Direct 6-char room code
  if (/^[A-Za-z0-9]{6}$/.test(trimmed)) {
    return { valid: true, roomCode: trimmed.toUpperCase() };
  }

  // Check if user pasted a URL with malformed #join=
  if (trimmed.includes('#join=')) {
    return {
      valid: false,
      error: 'Invalid room code in link. Codes must be 6 letters or numbers.',
    };
  }

  return {
    valid: false,
    error: 'Enter a valid 6-character code (e.g. K9M4P2) or a /#join=CODE link.',
  };
}

export function readRoomCodeFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash) return null;
  const match = hash.match(/^#join=([A-Za-z0-9]{6})/i);
  return match ? match[1].toUpperCase() : null;
}

export function buildJoinUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `/#join=${roomCode}`;
  return `${window.location.origin}/#join=${roomCode.toUpperCase()}`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function formatShortDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function parseTimestampInput(input: string): number | null {
  const cleaned = input.trim();
  if (!cleaned) return null;
  const parts = cleaned.split(':').map((p) => p.trim());
  if (parts.length < 1 || parts.length > 3) return null;

  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => Number.isNaN(n) || n < 0)) return null;

  if (nums.length === 1) {
    return nums[0];
  }
  if (nums.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const pathMatch = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
      if (pathMatch) return pathMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function loadRecentRooms(): RecentRoom[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentRoom =>
        Boolean(item && typeof item.roomCode === 'string' && typeof item.lastJoinedAt === 'number'),
    );
  } catch {
    return [];
  }
}

export function saveRecentRoom(room: RecentRoom): RecentRoom[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = loadRecentRooms().filter((r) => r.roomCode !== room.roomCode);
    const updated = [room, ...existing].slice(0, 5);
    window.localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export function createDummyMediaStream(): {
  stream: MediaStream;
  cleanup: () => void;
} {
  const stream = new MediaStream();
  let audioCtx: AudioContext | null = null;
  let canvasTimer: number | null = null;

  try {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
      const dest = audioCtx.createMediaStreamDestination();
      const oscillator = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      oscillator.connect(gain);
      gain.connect(dest);
      oscillator.start();
      const audioTrack = dest.stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = false;
        stream.addTrack(audioTrack);
      }
    }
  } catch {
    // Ignore if AudioContext cannot initialize before gesture
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, 16, 16);
      canvasTimer = window.setInterval(() => {
        ctx.fillRect(0, 0, 16, 16);
      }, 1000);
    }
    const videoStream = canvas.captureStream(1);
    const videoTrack = videoStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = false;
      stream.addTrack(videoTrack);
    }
  } catch {
    // Ignore in headless environments without canvas.captureStream
  }

  return {
    stream,
    cleanup: () => {
      if (canvasTimer !== null) {
        window.clearInterval(canvasTimer);
      }
      stream.getTracks().forEach((t) => t.stop());
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    },
  };
}
