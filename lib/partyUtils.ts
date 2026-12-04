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

const HASH_CHUNK_BYTES = 65536; // 64KB

/**
 * Computes a fast lightweight SHA-256 signature using only the first 64KB,
 * last 64KB, and exact byte size of the file (zero full-file hashing).
 */
export async function computeFastFileHash(file: File): Promise<string> {
  const headSlice = file.slice(0, Math.min(HASH_CHUNK_BYTES, file.size));
  const tailStart = Math.max(0, file.size - HASH_CHUNK_BYTES);
  const tailSlice = file.slice(tailStart, file.size);

  const [headBuf, tailBuf] = await Promise.all([
    headSlice.arrayBuffer(),
    tailSlice.arrayBuffer(),
  ]);

  const headBytes = new Uint8Array(headBuf);
  const tailBytes = new Uint8Array(tailBuf);
  const sizeBytes = new Uint8Array(8);
  const view = new DataView(sizeBytes.buffer);
  view.setBigUint64(0, BigInt(file.size), false);

  const combined = new Uint8Array(headBytes.length + tailBytes.length + sizeBytes.length);
  combined.set(headBytes, 0);
  combined.set(tailBytes, headBytes.length);
  combined.set(sizeBytes, headBytes.length + tailBytes.length);

  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', combined);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback FNV-1a 64-bit hex if crypto.subtle is unavailable (non-HTTPS LAN)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < combined.length; i += 1) {
    h1 ^= combined[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= combined[i] + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}-${file.size.toString(16)}`;
}

/**
 * Converts an SRT subtitle string (with comma milliseconds) into a WEBVTT string.
 */
export function convertSrtToVtt(raw: string): string {
  const normalized = raw.replace(/\uFEFF/g, '').replace(/\r\n|\r/g, '\n').trim();
  if (/^WEBVTT/i.test(normalized)) {
    return normalized;
  }

  // Convert SRT timestamp lines (HH:MM:SS,mmm --> HH:MM:SS,mmm) to VTT (HH:MM:SS.mmm)
  const converted = normalized.replace(
    /(\d{1,2}:\d{2}:\d{2}),(\d{3})(\s*-->\s*)(\d{1,2}:\d{2}:\d{2}),(\d{3})/g,
    (_, startTime, startMs, arrow, endTime, endMs) => {
      const padStart = startTime.length === 7 ? `0${startTime}` : startTime;
      const padEnd = endTime.length === 7 ? `0${endTime}` : endTime;
      return `${padStart}.${startMs}${arrow}${padEnd}.${endMs}`;
    },
  );

  return `WEBVTT\n\n${converted}\n`;
}
