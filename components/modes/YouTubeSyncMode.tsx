'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MonitorPlay, Link2, AlertCircle, Lock, RefreshCw } from 'lucide-react';
import { YouTubeSyncState } from '@/types/party';
import { extractYouTubeId } from '@/lib/partyUtils';

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YouTubeSyncModeProps {
  youtube: YouTubeSyncState;
  canControlPlayback: boolean;
  onUpdateYouTube: (next: YouTubeSyncState) => void;
}

export function YouTubeSyncMode({
  youtube,
  canControlPlayback,
  onUpdateYouTube,
}: YouTubeSyncModeProps) {
  const [urlInput, setUrlInput] = useState(youtube.url || '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [apiReady, setApiReady] = useState(() =>
    typeof window !== 'undefined' ? Boolean(window.YT?.Player) : false,
  );

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const suppressBroadcastUntilRef = useRef<number>(0);
  const latestStateRef = useRef<YouTubeSyncState>(youtube);
  const canControlRef = useRef(canControlPlayback);

  useEffect(() => {
    latestStateRef.current = youtube;
    canControlRef.current = canControlPlayback;
  }, [youtube, canControlPlayback]);

  // Load YouTube IFrame API once
  useEffect(() => {
    if (apiReady || window.YT?.Player) {
      return;
    }

    const existingScript = document.getElementById('yt-iframe-api');
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      setApiReady(true);
    };

    if (!existingScript) {
      const tag = document.createElement('script');
      tag.id = 'yt-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.body.appendChild(tag);
    }
  }, [apiReady]);

  // Create or update YT.Player when videoId changes
  useEffect(() => {
    if (!apiReady || !youtube.videoId || !playerContainerRef.current || !window.YT?.Player) {
      return;
    }

    if (playerRef.current) {
      try {
        suppressBroadcastUntilRef.current = Date.now() + 1200;
        playerRef.current.loadVideoById(youtube.videoId, youtube.currentTime);
        if (!youtube.isPlaying) {
          playerRef.current.pauseVideo();
        }
      } catch {
        // recreate if needed
      }
      return;
    }

    const mountNode = document.createElement('div');
    mountNode.className = 'w-full h-full';
    playerContainerRef.current.innerHTML = '';
    playerContainerRef.current.appendChild(mountNode);

    const player = new window.YT.Player(mountNode, {
      videoId: youtube.videoId,
      playerVars: {
        autoplay: youtube.isPlaying ? 1 : 0,
        rel: 0,
        modestbranding: 1,
        enablejsapi: 1,
      },
      events: {
        onReady: () => {
          suppressBroadcastUntilRef.current = Date.now() + 1200;
          const expected = latestStateRef.current.isPlaying
            ? latestStateRef.current.currentTime +
              (Date.now() - latestStateRef.current.updatedAtMs) / 1000
            : latestStateRef.current.currentTime;
          if (expected > 0.5) {
            player.seekTo(expected, true);
          }
          if (latestStateRef.current.isPlaying) {
            player.playVideo();
          } else {
            player.pauseVideo();
          }
        },
        onStateChange: (event) => {
          if (Date.now() < suppressBroadcastUntilRef.current) return;
          if (!canControlRef.current) {
            // Revert unauthorized playback toggle
            suppressBroadcastUntilRef.current = Date.now() + 800;
            if (latestStateRef.current.isPlaying) {
              player.playVideo();
            } else {
              player.pauseVideo();
            }
            return;
          }

          const YTState = window.YT?.PlayerState;
          if (!YTState) return;
          const currentTime = player.getCurrentTime?.() ?? 0;

          if (event.data === YTState.PLAYING) {
            onUpdateYouTube({
              ...latestStateRef.current,
              isPlaying: true,
              currentTime,
              updatedAtMs: Date.now(),
            });
          } else if (event.data === YTState.PAUSED) {
            onUpdateYouTube({
              ...latestStateRef.current,
              isPlaying: false,
              currentTime,
              updatedAtMs: Date.now(),
            });
          }
        },
      },
    });

    playerRef.current = player;

    return () => {
      // keep player alive across state changes unless component unmounts
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady, youtube.videoId]);

  // Destroy player on unmount
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  // Apply remote YouTube sync updates within 0.5s
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !youtube.videoId) return;

    const expectedTime = youtube.isPlaying
      ? youtube.currentTime + Math.max(0, (Date.now() - youtube.updatedAtMs) / 1000)
      : youtube.currentTime;

    try {
      const actualTime = player.getCurrentTime?.() ?? 0;
      const drift = Math.abs(actualTime - expectedTime);

      suppressBroadcastUntilRef.current = Date.now() + 900;
      if (drift > 0.5) {
        player.seekTo(expectedTime, true);
      }
      const state = player.getPlayerState?.();
      const YTState = window.YT?.PlayerState;
      if (YTState) {
        if (youtube.isPlaying && state !== YTState.PLAYING && state !== YTState.BUFFERING) {
          player.playVideo();
        } else if (!youtube.isPlaying && state === YTState.PLAYING) {
          player.pauseVideo();
        }
      }
    } catch {
      // ignore if player not ready yet
    }
  }, [youtube]);

  // Periodic drift correction every 2s so everyone stays within 0.5s
  useEffect(() => {
    if (!youtube.videoId || !youtube.isPlaying) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const expected =
          latestStateRef.current.currentTime +
          (Date.now() - latestStateRef.current.updatedAtMs) / 1000;
        const actual = player.getCurrentTime?.() ?? 0;
        if (Math.abs(actual - expected) > 0.5) {
          suppressBroadcastUntilRef.current = Date.now() + 800;
          player.seekTo(expected, true);
        }
      } catch {
        // ignore
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [youtube.videoId, youtube.isPlaying]);

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canControlPlayback) return;
    const id = extractYouTubeId(urlInput);
    if (!id) {
      setUrlError('Paste a valid YouTube link or 11-character video ID.');
      return;
    }
    setUrlError(null);
    onUpdateYouTube({
      url: urlInput.trim(),
      videoId: id,
      isPlaying: false,
      currentTime: 0,
      updatedAtMs: Date.now(),
    });
  };

  const handleForceResync = () => {
    const player = playerRef.current;
    if (!player || !canControlPlayback) return;
    const current = player.getCurrentTime?.() ?? youtube.currentTime;
    onUpdateYouTube({
      ...youtube,
      currentTime: current,
      updatedAtMs: Date.now(),
    });
  };

  return (
    <div className="flex h-full flex-col gap-3 rounded-2xl border border-[#27272a] bg-[#18181b]/90 p-4">
      <form onSubmit={handleLoadUrl} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (urlError) setUrlError(null);
            }}
            disabled={!canControlPlayback}
            placeholder="Paste any YouTube URL (https://youtube.com/watch?v=...)"
            className="w-full rounded-xl border border-[#27272a] bg-[#09090b] py-2.5 pr-3 pl-9 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none disabled:opacity-50"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={!canControlPlayback}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <MonitorPlay className="h-4 w-4" />
            <span>Load Video</span>
          </button>
          {youtube.videoId && (
            <button
              type="button"
              disabled={!canControlPlayback}
              onClick={handleForceResync}
              title="Broadcast current timestamp to everyone"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-violet-400" />
              <span className="hidden sm:inline">Re-sync</span>
            </button>
          )}
        </div>
      </form>

      {urlError && (
        <p className="flex items-center gap-1.5 text-xs text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{urlError}</span>
        </p>
      )}

      {!canControlPlayback && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300">
          <Lock className="h-3.5 w-3.5" />
          <span>Host controls YouTube playback for this room.</span>
        </p>
      )}

      {/* Player Frame */}
      <div className="relative flex-1 min-h-[280px] overflow-hidden rounded-xl border border-[#27272a] bg-[#09090b]">
        {youtube.videoId ? (
          <div ref={playerContainerRef} className="h-full w-full min-h-[280px]" />
        ) : (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center p-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-red-400">
              <MonitorPlay className="h-7 w-7" />
            </div>
            <h4 className="text-sm font-semibold text-white">Synced YouTube Player</h4>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Paste a YouTube link above. Play, pause, and seek events sync across every peer within
              0.5 seconds.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
