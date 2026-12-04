'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MonitorUp, MonitorOff, Maximize, Volume2, VolumeX, AlertTriangle } from 'lucide-react';
import { ScreenShareState } from '@/types/party';

interface ScreenShareModeProps {
  localScreenStream: MediaStream | null;
  remoteScreenStreams: Record<string, MediaStream>;
  screenShare: ScreenShareState;
  canControlPlayback: boolean;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
}

export function ScreenShareMode({
  localScreenStream,
  remoteScreenStreams,
  screenShare,
  canControlPlayback,
  onStartScreenShare,
  onStopScreenShare,
}: ScreenShareModeProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [remoteVolume, setRemoteVolume] = useState(1);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [screenShareSupported] = useState(() =>
    typeof navigator !== 'undefined' ? Boolean(navigator.mediaDevices?.getDisplayMedia) : true,
  );

  const remoteEntries = Object.entries(remoteScreenStreams);
  const activeRemote =
    (screenShare.sharerId && remoteScreenStreams[screenShare.sharerId]) ||
    remoteEntries[0]?.[1] ||
    null;

  const activeStream = localScreenStream || activeRemote;
  const isLocalSharing = Boolean(localScreenStream);
  const localHasAudio = Boolean(
    localScreenStream && localScreenStream.getAudioTracks().length > 0,
  );
  const remoteHasAudio = Boolean(activeRemote && activeRemote.getAudioTracks().length > 0);

  useEffect(() => {
    const vidEl = videoRef.current;
    const audEl = audioRef.current;
    if (!vidEl) return;

    if (activeStream) {
      if (vidEl.srcObject !== activeStream) {
        vidEl.srcObject = activeStream;
      }
      vidEl.muted = true;
      vidEl.play().catch(() => {});

      if (audEl && !isLocalSharing) {
        if (audEl.srcObject !== activeStream) {
          audEl.srcObject = activeStream;
        }
        audEl.muted = remoteMuted;
        audEl.volume = remoteMuted ? 0 : remoteVolume;
        if (!remoteMuted) {
          audEl
            .play()
            .then(() => setAutoplayBlocked(false))
            .catch(() => setAutoplayBlocked(true));
        }
      }
    } else {
      vidEl.srcObject = null;
      if (audEl) audEl.srcObject = null;
    }
  }, [activeStream, isLocalSharing, remoteMuted, remoteVolume]);

  useEffect(() => {
    if (!autoplayBlocked || isLocalSharing || !activeStream) return;
    const unlock = () => {
      const audEl = audioRef.current;
      if (!audEl) return;
      audEl.muted = remoteMuted;
      audEl.volume = remoteMuted ? 0 : remoteVolume;
      audEl
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked, isLocalSharing, activeStream, remoteMuted, remoteVolume]);

  const handleFullscreen = () => {
    const el = videoRef.current;
    if (el?.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 rounded-2xl border border-[#27272a] bg-[#18181b]/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <MonitorUp className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white">P2P Screen Share</h4>
            <p className="text-[11px] text-zinc-400">
              {isLocalSharing
                ? localHasAudio
                  ? 'You are sharing your screen + audio'
                  : 'Sharing screen only (no audio track selected)'
                : screenShare.active && screenShare.sharerName
                  ? `${screenShare.sharerName} is sharing their screen${
                      remoteHasAudio ? ' + audio' : ''
                    }`
                  : 'Stream a browser tab or window with system audio'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLocalSharing && activeStream && (
            <>
              <button
                type="button"
                onClick={() => {
                  setRemoteMuted((m) => !m);
                  setAutoplayBlocked(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 cursor-pointer"
              >
                {remoteMuted || autoplayBlocked ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                    <span>Unmute Screen</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Audio On</span>
                  </>
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={remoteMuted ? 0 : remoteVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRemoteVolume(v);
                  if (v > 0 && remoteMuted) setRemoteMuted(false);
                }}
                aria-label="Screen share volume"
                className="w-20 accent-emerald-400 cursor-pointer"
              />
            </>
          )}

          {activeStream && (
            <button
              type="button"
              onClick={handleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 cursor-pointer"
            >
              <Maximize className="h-3.5 w-3.5" />
              <span>Fullscreen</span>
            </button>
          )}

          {isLocalSharing ? (
            <button
              type="button"
              onClick={onStopScreenShare}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 cursor-pointer"
            >
              <MonitorOff className="h-4 w-4" />
              <span>Stop Sharing</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!canControlPlayback || !screenShareSupported}
              onClick={onStartScreenShare}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <MonitorUp className="h-4 w-4" />
              <span>Share Screen</span>
            </button>
          )}
        </div>
      </div>

      {isLocalSharing && !localHasAudio && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            No audio track was captured. To share sound, click <strong>Stop Sharing</strong>, pick
            a <strong>Browser Tab</strong> (or Entire Screen), and check{' '}
            <strong>&ldquo;Also share tab audio&rdquo;</strong>.
          </span>
        </div>
      )}

      <div className="relative flex-1 min-h-[260px] overflow-hidden rounded-xl border border-[#27272a] bg-[#09090b]">
        {activeStream ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full max-h-[480px] w-full object-contain bg-black"
            />
            {!isLocalSharing && <audio ref={audioRef} autoPlay playsInline className="hidden" />}
            {!isLocalSharing && autoplayBlocked && !remoteMuted && (
              <button
                type="button"
                onClick={() => {
                  const audEl = audioRef.current;
                  if (!audEl) return;
                  setRemoteMuted(false);
                  audEl.muted = false;
                  audEl.volume = remoteVolume;
                  audEl
                    .play()
                    .then(() => setAutoplayBlocked(false))
                    .catch(() => {});
                }}
                className="absolute top-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-black shadow-xl hover:bg-amber-400 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
                <span>Tap to enable screen sound</span>
              </button>
            )}
          </>
        ) : (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
              <MonitorUp className="h-7 w-7" />
            </div>
            <h4 className="text-sm font-semibold text-white">No screen share active</h4>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              {screenShareSupported ? (
                <>
                  Click <strong>Share Screen</strong> and select a browser tab with &ldquo;Share
                  tab audio&rdquo; checked to stream directly over WebRTC alongside face cams.
                </>
              ) : (
                <>
                  Screen sharing isn&apos;t supported on this mobile browser, but you can watch
                  when a desktop friend shares their screen or streams in{' '}
                  <strong>Video File Sync</strong>.
                </>
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
