'use client';

import React, { useEffect, useRef } from 'react';
import { MonitorUp, MonitorOff, Maximize, Volume2, VolumeX } from 'lucide-react';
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
  const [remoteMuted, setRemoteMuted] = React.useState(false);

  const remoteEntries = Object.entries(remoteScreenStreams);
  const activeRemote =
    (screenShare.sharerId && remoteScreenStreams[screenShare.sharerId]) ||
    remoteEntries[0]?.[1] ||
    null;

  const activeStream = localScreenStream || activeRemote;
  const isLocalSharing = Boolean(localScreenStream);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (activeStream) {
      el.srcObject = activeStream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [activeStream]);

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
                ? 'You are sharing your screen & audio'
                : screenShare.active && screenShare.sharerName
                  ? `${screenShare.sharerName} is sharing their screen`
                  : 'Stream a browser tab or window with system audio'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isLocalSharing && activeStream && (
            <button
              type="button"
              onClick={() => setRemoteMuted((m) => !m)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 cursor-pointer"
            >
              {remoteMuted ? (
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
              disabled={!canControlPlayback}
              onClick={onStartScreenShare}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <MonitorUp className="h-4 w-4" />
              <span>Share Screen</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-[280px] overflow-hidden rounded-xl border border-[#27272a] bg-[#09090b]">
        {activeStream ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isLocalSharing || remoteMuted}
            className="h-full max-h-[480px] w-full object-contain bg-black"
          />
        ) : (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center p-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
              <MonitorUp className="h-7 w-7" />
            </div>
            <h4 className="text-sm font-semibold text-white">No screen share active</h4>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Click <strong>Share Screen</strong> and select a browser tab with &ldquo;Share tab
              audio&rdquo; checked to stream directly over WebRTC alongside face cams.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
