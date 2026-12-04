'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  VideoOff,
  Volume2,
  VolumeX,
  CheckCircle2,
  Crown,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { Participant } from '@/types/party';
import { useAudioAnalyser } from '@/hooks/useAudioAnalyser';

interface VideoTileProps {
  participant: Participant;
  stream: MediaStream | null;
  isLocal: boolean;
  compact?: boolean;
  pttActive?: boolean;
}

export function VideoTile({
  participant,
  stream,
  isLocal,
  compact = false,
  pttActive = false,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [localVolume, setLocalVolume] = useState(1);
  const [localMuted, setLocalMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [trackVersion, setTrackVersion] = useState(0);

  const effectiveMicLive = isLocal
    ? (participant.movieModeMic ? pttActive : participant.micEnabled) && !participant.mutedByHost
    : participant.micEnabled && !participant.mutedByHost && !localMuted;

  const { isSpeaking } = useAudioAnalyser(stream, effectiveMicLive, 16);

  const hasLiveVideoTrack = Boolean(
    stream &&
      participant.camEnabled &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );

  // Re-check when remote tracks change or unmute
  useEffect(() => {
    if (!stream) return;
    const bump = () => setTrackVersion((v) => v + 1);
    stream.addEventListener('addtrack', bump);
    stream.addEventListener('removetrack', bump);
    const tracks = stream.getTracks();
    tracks.forEach((t) => {
      t.addEventListener('unmute', bump);
      t.addEventListener('ended', bump);
    });
    return () => {
      stream.removeEventListener('addtrack', bump);
      stream.removeEventListener('removetrack', bump);
      tracks.forEach((t) => {
        t.removeEventListener('unmute', bump);
        t.removeEventListener('ended', bump);
      });
    };
  }, [stream]);

  // Video element stays muted so browser autoplay NEVER freezes remote video black
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.muted = true;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream, hasLiveVideoTrack, trackVersion]);

  // Dedicated <audio> element for remote peer audio with autoplay-unlock fallback
  useEffect(() => {
    const el = audioRef.current;
    if (!el || isLocal) return;

    if (!stream) {
      el.srcObject = null;
      return;
    }

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = localMuted;
    el.volume = localMuted ? 0 : localVolume;

    if (!localMuted) {
      el.play()
        .then(() => setAudioBlocked(false))
        .catch(() => setAudioBlocked(true));
    }
  }, [stream, isLocal, localMuted, localVolume, trackVersion]);

  // Auto-retry audio playback on next user gesture if autoplay was blocked
  useEffect(() => {
    if (!audioBlocked || isLocal) return;
    const unlock = () => {
      const el = audioRef.current;
      if (!el) return;
      el.muted = localMuted;
      el.volume = localMuted ? 0 : localVolume;
      el.play()
        .then(() => setAudioBlocked(false))
        .catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [audioBlocked, isLocal, localMuted, localVolume]);

  return (
    <div
      className={`group relative overflow-hidden rounded-xl border bg-[#09090b] transition-all duration-200 ${
        compact ? 'aspect-video' : 'aspect-video min-h-[160px]'
      } ${
        isSpeaking
          ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_20px_rgba(52,211,153,0.28)]'
          : participant.isReady
            ? 'border-emerald-500/50'
            : 'border-[#27272a]'
      }`}
    >
      {stream && (
        <>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${isLocal ? '-scale-x-100' : ''} ${
              hasLiveVideoTrack ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
            }`}
          />
          {!isLocal && <audio ref={audioRef} autoPlay playsInline className="hidden" />}
        </>
      )}

      {/* Avatar Fallback when camera is off */}
      {!hasLiveVideoTrack && (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-[#121216] to-[#09090b]">
          <div
            className={`flex items-center justify-center rounded-full border transition-transform duration-200 ${
              compact ? 'h-12 w-12 text-2xl' : 'h-16 w-16 text-4xl'
            } ${
              isSpeaking
                ? 'border-emerald-400 bg-emerald-500/15 scale-110'
                : 'border-zinc-800 bg-zinc-900/90'
            }`}
          >
            <span className="select-none">{participant.avatar}</span>
          </div>
        </div>
      )}

      {/* Top Badges: Host + Ready + Speaking */}
      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
        <div className="flex items-center gap-1">
          {participant.isHost && (
            <span className="inline-flex items-center gap-1 rounded-md bg-violet-600/85 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
              <Crown className="h-2.5 w-2.5" />
              Host
            </span>
          )}
          {participant.isReady && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
              <CheckCircle2 className="h-2.5 w-2.5" />
              Ready
            </span>
          )}
        </div>

        {participant.mutedByHost && (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
            <ShieldAlert className="h-2.5 w-2.5" />
            Host Muted
          </span>
        )}
      </div>

      {/* Tap-to-unmute badge if browser blocked autoplay audio */}
      {!isLocal && audioBlocked && !localMuted && (
        <button
          type="button"
          onClick={() => {
            const el = audioRef.current;
            if (!el) return;
            el.muted = false;
            el.volume = localVolume;
            el.play()
              .then(() => setAudioBlocked(false))
              .catch(() => {});
          }}
          className="absolute top-8 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-black shadow-lg hover:bg-amber-400 cursor-pointer"
        >
          <Volume2 className="h-3 w-3" />
          <span>Tap to hear</span>
        </button>
      )}

      {/* Bottom Name & Mic/Cam Status */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-medium text-white">
            {participant.name}
            {isLocal ? ' (You)' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!participant.camEnabled && <VideoOff className="h-3.5 w-3.5 text-zinc-400" />}
          {participant.movieModeMic && !(isLocal && pttActive) ? (
            <span
              title="Movie-mode mic (Push-to-Talk)"
              className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1 py-0.5 text-[10px] text-amber-300"
            >
              <Radio className="h-3 w-3" />
            </span>
          ) : effectiveMicLive ? (
            <Mic
              className={`h-3.5 w-3.5 ${isSpeaking ? 'text-emerald-400' : 'text-zinc-200'}`}
            />
          ) : (
            <MicOff className="h-3.5 w-3.5 text-rose-400" />
          )}
        </div>
      </div>

      {/* Per-Friend Audio Controls on Hover (Remote Peers Only) */}
      {!isLocal && (
        <div className="absolute inset-x-2 top-8 flex items-center justify-between gap-2 rounded-lg border border-zinc-700/80 bg-black/80 px-2 py-1 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={() => setLocalMuted((m) => !m)}
            title={localMuted ? 'Unmute friend locally' : 'Mute friend locally'}
            className="rounded p-1 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            {localMuted || localVolume === 0 ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-violet-400" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={localMuted ? 0 : localVolume}
            onChange={(e) => {
              const next = Number(e.target.value);
              setLocalVolume(next);
              if (next > 0 && localMuted) setLocalMuted(false);
            }}
            aria-label={`Volume for ${participant.name}`}
            className="h-1 flex-1 accent-violet-500 cursor-pointer"
          />
          <span className="w-7 text-right font-mono text-[10px] text-zinc-300">
            {localMuted ? '0%' : `${Math.round(localVolume * 100)}%`}
          </span>
        </div>
      )}
    </div>
  );
}
