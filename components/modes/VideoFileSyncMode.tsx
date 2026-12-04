'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HardDrive, Upload, Lock, Activity } from 'lucide-react';
import { VideoFileSyncState } from '@/types/party';

interface VideoFileSyncModeProps {
  videoFile: VideoFileSyncState;
  canControlPlayback: boolean;
  onUpdateVideoFile: (next: VideoFileSyncState) => void;
}

export function VideoFileSyncMode({
  videoFile,
  canControlPlayback,
  onUpdateVideoFile,
}: VideoFileSyncModeProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [driftStatus, setDriftStatus] = useState<string>('Waiting for file');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const suppressSyncUntilRef = useRef<number>(0);
  const latestRemoteRef = useRef<VideoFileSyncState>(videoFile);

  useEffect(() => {
    latestRemoteRef.current = videoFile;
  }, [videoFile]);

  // Clean up object URL on change or unmount
  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [objectUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setObjectUrl(nextUrl);
    setLocalFileName(file.name);
    setDriftStatus('Synced · 0ms');

    if (canControlPlayback) {
      onUpdateVideoFile({
        fileName: file.name,
        isPlaying: false,
        currentTime: 0,
        updatedAtMs: Date.now(),
      });
    }
  };

  // Apply incoming play/pause/seek immediately
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !objectUrl) return;

    const expectedTime = videoFile.isPlaying
      ? videoFile.currentTime + Math.max(0, (Date.now() - videoFile.updatedAtMs) / 1000)
      : videoFile.currentTime;

    suppressSyncUntilRef.current = Date.now() + 700;
    if (Math.abs(el.currentTime - expectedTime) > 0.6) {
      el.currentTime = expectedTime;
    }

    if (videoFile.isPlaying && el.paused) {
      el.play().catch(() => {});
    } else if (!videoFile.isPlaying && !el.paused) {
      el.pause();
    }
  }, [videoFile, objectUrl]);

  // 2-second drift-sync heartbeat with micro-playbackRate nudges (0.98x / 1.02x)
  useEffect(() => {
    if (!objectUrl) return;

    const interval = window.setInterval(() => {
      const el = videoRef.current;
      const remote = latestRemoteRef.current;
      if (!el) return;

      if (!remote.isPlaying) {
        if (el.playbackRate !== 1) el.playbackRate = 1;
        setDriftStatus('Paused · Synced');
        return;
      }

      const expected =
        remote.currentTime + Math.max(0, (Date.now() - remote.updatedAtMs) / 1000);
      const diff = expected - el.currentTime; // positive => local is behind
      const absDiff = Math.abs(diff);

      if (absDiff > 2.0) {
        suppressSyncUntilRef.current = Date.now() + 600;
        el.currentTime = expected;
        el.playbackRate = 1;
        setDriftStatus(`Re-synced (${Math.round(absDiff * 1000)}ms jump)`);
      } else if (absDiff > 0.15) {
        const nudgeRate = diff > 0 ? 1.02 : 0.98;
        el.playbackRate = nudgeRate;
        setDriftStatus(`Nudging ${nudgeRate.toFixed(2)}x · ${Math.round(absDiff * 1000)}ms`);
      } else {
        if (el.playbackRate !== 1) el.playbackRate = 1;
        setDriftStatus(`Synced · ±${Math.round(absDiff * 1000)}ms`);
      }
    }, 2000);

    return () => window.clearInterval(interval);
  }, [objectUrl]);

  const broadcastLocalState = (isPlaying: boolean) => {
    const el = videoRef.current;
    if (!el) return;
    if (Date.now() < suppressSyncUntilRef.current) return;
    if (!canControlPlayback) {
      suppressSyncUntilRef.current = Date.now() + 600;
      if (latestRemoteRef.current.isPlaying) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
      return;
    }

    onUpdateVideoFile({
      fileName: localFileName || videoFile.fileName,
      isPlaying,
      currentTime: el.currentTime,
      updatedAtMs: Date.now(),
    });
  };

  return (
    <div className="flex h-full flex-col gap-3 rounded-2xl border border-[#27272a] bg-[#18181b]/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white">Local Video Drift-Sync</h4>
            <p className="text-[11px] text-zinc-400">
              {localFileName ? localFileName : 'Zero server upload · Select the same file on each device'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27272a] bg-[#09090b] px-2.5 py-1 font-mono text-[11px] text-cyan-300">
            <Activity className="h-3 w-3" />
            {driftStatus}
          </span>

          <label className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>{objectUrl ? 'Change File' : 'Choose Video File'}</span>
            <input
              type="file"
              accept="video/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {videoFile.fileName && localFileName && videoFile.fileName !== localFileName && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          Party file is <strong className="font-mono">{videoFile.fileName}</strong>, while your
          selected file is <strong className="font-mono">{localFileName}</strong>.
        </p>
      )}

      {!canControlPlayback && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300">
          <Lock className="h-3.5 w-3.5" />
          <span>Host controls playback for this room.</span>
        </p>
      )}

      <div className="relative flex-1 min-h-[280px] overflow-hidden rounded-xl border border-[#27272a] bg-[#09090b]">
        {objectUrl ? (
          <video
            ref={videoRef}
            src={objectUrl}
            controls
            playsInline
            onPlay={() => broadcastLocalState(true)}
            onPause={() => broadcastLocalState(false)}
            onSeeked={() => broadcastLocalState(!videoRef.current?.paused)}
            className="h-full max-h-[480px] w-full object-contain bg-black"
          />
        ) : (
          <label className="flex h-full min-h-[280px] cursor-pointer flex-col items-center justify-center p-6 text-center transition hover:bg-zinc-900/40">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
              <Upload className="h-7 w-7" />
            </div>
            <h4 className="text-sm font-semibold text-white">Drop or choose a local video file</h4>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Plays locally via <code className="text-zinc-300">URL.createObjectURL()</code>. A
              2-second heartbeat smoothly nudges playback rate (<code className="text-zinc-300">0.98x</code>
              –<code className="text-zinc-300">1.02x</code>) to stay frame-synced.
            </p>
            <input
              type="file"
              accept="video/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        )}
      </div>
    </div>
  );
}
