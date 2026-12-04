'use client';

import React from 'react';
import {
  HardDrive,
  Upload,
  Lock,
  Activity,
  Captions,
  X,
  Info,
  AlertTriangle,
  CheckCircle2,
  Volume2,
  Loader2,
} from 'lucide-react';
import { FileMetaInfo, Participant } from '@/types/party';
import { formatClock } from '@/lib/partyUtils';

interface VideoFileSyncProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  objectUrl: string | null;
  fileName: string | null;
  fileHash: string | null;
  fileDuration: number | null;
  isHashing: boolean;
  subtitleUrl: string | null;
  subtitleName: string | null;
  participants: Participant[];
  localPeerId: string;
  peerFileMeta: Record<string, FileMetaInfo>;
  mismatchByPeerId: Record<string, boolean>;
  bufferingPeerIds: string[];
  syncStatusText: string;
  clockOffsetMs: number;
  canControlPlayback: boolean;
  autoplayBlocked: boolean;
  onDismissAutoplayBlocked: () => void;
  onSelectVideoFile: (file: File) => void;
  onLoadedMetadata: () => void;
  onSelectSubtitleFile: (file: File) => void;
  onClearSubtitles: () => void;
  onPlay: () => void;
  onPause: () => void;
  onSeeked: () => void;
  onWaiting: () => void;
  onCanPlay: () => void;
}

export function VideoFileSync({
  videoRef,
  objectUrl,
  fileName,
  fileHash,
  fileDuration,
  isHashing,
  subtitleUrl,
  subtitleName,
  participants,
  localPeerId,
  peerFileMeta,
  mismatchByPeerId,
  bufferingPeerIds,
  syncStatusText,
  clockOffsetMs,
  canControlPlayback,
  autoplayBlocked,
  onDismissAutoplayBlocked,
  onSelectVideoFile,
  onLoadedMetadata,
  onSelectSubtitleFile,
  onClearSubtitles,
  onPlay,
  onPause,
  onSeeked,
  onWaiting,
  onCanPlay,
}: VideoFileSyncProps) {
  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectVideoFile(file);
    }
    e.target.value = '';
  };

  const handleSubtitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectSubtitleFile(file);
    }
    e.target.value = '';
  };

  const bufferingNames = bufferingPeerIds
    .map((id) => participants.find((p) => p.id === id)?.name || 'Peer')
    .join(', ');

  return (
    <div className="flex h-full flex-col gap-3 rounded-2xl border border-[#27272a] bg-[#18181b]/90 p-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h4 className="text-xs font-bold text-white">Local Video File Sync</h4>
              <span
                title="MP4 (H.264/AAC) works best in browsers. Dolby AC3/DTS audio tracks in .mkv files may play silently."
                className="group relative inline-flex cursor-help items-center text-zinc-400 hover:text-zinc-200"
              >
                <Info className="h-3.5 w-3.5" />
                <span className="pointer-events-none absolute top-full left-0 z-30 mt-1.5 hidden w-64 rounded-xl border border-[#27272a] bg-[#09090b] p-2.5 text-[11px] leading-snug text-zinc-300 shadow-2xl group-hover:block">
                  <strong>Codec tip:</strong> <code>.mp4</code> (H.264/AAC) works best in browsers.
                  Dolby AC3/DTS audio tracks in <code>.mkv</code> files may play silently.
                </span>
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              {fileName
                ? `${fileName}${fileDuration ? ` · ${formatClock(fileDuration)}` : ''}`
                : 'Zero server upload · Select the same local video file on each device'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live Sync Status Pill */}
          <span
            title={`NTP clock offset: ${clockOffsetMs >= 0 ? `+${clockOffsetMs}` : clockOffsetMs}ms`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              bufferingPeerIds.length > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : syncStatusText.startsWith('In Sync')
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-[#27272a] bg-[#09090b] text-cyan-300'
            }`}
          >
            {isHashing || bufferingPeerIds.length > 0 ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Activity className="h-3 w-3" />
            )}
            <span>{syncStatusText}</span>
          </span>

          {/* Add Subtitles (.srt / .vtt) */}
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-violet-500/40 hover:text-white cursor-pointer">
            <Captions className="h-3.5 w-3.5 text-violet-400" />
            <span>{subtitleName ? 'Change Subs' : 'Add Subtitles (.srt / .vtt)'}</span>
            <input
              type="file"
              accept=".srt,.vtt"
              onChange={handleSubtitleChange}
              className="hidden"
            />
          </label>

          {subtitleName && (
            <button
              type="button"
              onClick={onClearSubtitles}
              title={`Remove subtitles (${subtitleName})`}
              className="inline-flex items-center gap-1 rounded-xl border border-violet-500/30 bg-violet-500/10 px-2.5 py-2 text-[11px] text-violet-200 hover:bg-violet-500/20 cursor-pointer"
            >
              <span className="max-w-[90px] truncate">{subtitleName}</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {/* Video File Picker */}
          <label className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>{objectUrl ? 'Change File' : 'Choose Video File'}</span>
            <input type="file" accept="video/*" onChange={handleVideoChange} className="hidden" />
          </label>
        </div>
      </div>

      {/* Buffering Lock Banner */}
      {bufferingPeerIds.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-400" />
          <span>
            Buffering lock active — waiting for <strong>{bufferingNames}</strong> to finish
            buffering…
          </span>
        </div>
      )}

      {/* Host-Only Control Notice */}
      {!canControlPlayback && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300">
          <Lock className="h-3.5 w-3.5" />
          <span>Host controls playback for this room.</span>
        </p>
      )}

      {/* Video Player Surface */}
      <div className="relative flex-1 min-h-[260px] overflow-hidden rounded-xl border border-[#27272a] bg-[#09090b]">
        {objectUrl ? (
          <div className="relative h-full w-full">
            <video
              key={objectUrl}
              ref={videoRef}
              src={objectUrl}
              controls
              playsInline
              onLoadedMetadata={onLoadedMetadata}
              onPlay={onPlay}
              onPause={onPause}
              onSeeked={onSeeked}
              onWaiting={onWaiting}
              onCanPlay={onCanPlay}
              className="h-full max-h-[480px] w-full object-contain bg-black"
            >
              {subtitleUrl && (
                <track
                  key={subtitleUrl}
                  kind="subtitles"
                  src={subtitleUrl}
                  label={subtitleName || 'Subtitles'}
                  default
                />
              )}
            </video>

            {autoplayBlocked && (
              <button
                type="button"
                onClick={() => {
                  const el = videoRef.current;
                  if (!el) return;
                  el.muted = false;
                  el.play().catch(() => {});
                  onDismissAutoplayBlocked();
                }}
                className="absolute top-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-black shadow-xl hover:bg-amber-400 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
                <span>Tap to unmute movie</span>
              </button>
            )}
          </div>
        ) : (
          <label className="flex h-full min-h-[260px] cursor-pointer flex-col items-center justify-center p-6 text-center transition hover:bg-zinc-900/40">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
              <Upload className="h-7 w-7" />
            </div>
            <h4 className="text-sm font-semibold text-white">Drop or choose a local video file</h4>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              Plays locally via <code className="text-zinc-300">URL.createObjectURL()</code> with
              zero uploads, 64KB+64KB SHA-256 verification, NTP clock offset sync, and smooth{' '}
              <code className="text-zinc-300">0.97x</code>–<code className="text-zinc-300">1.03x</code>{' '}
              drift correction.
            </p>
            <p className="mt-2 text-[11px] text-zinc-500">
              Best compatibility: <strong className="text-zinc-300">.mp4 (H.264/AAC)</strong> ·
              Dolby AC3/DTS in <code className="text-zinc-400">.mkv</code> may play silently.
            </p>
            <input type="file" accept="video/*" onChange={handleVideoChange} className="hidden" />
          </label>
        )}
      </div>

      {/* Fast Signature Peer Verification Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27272a] bg-[#09090b]/80 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-zinc-400">File Verification:</span>
          {participants.map((p) => {
            const meta = peerFileMeta[p.id];
            const mismatched = Boolean(mismatchByPeerId[p.id]);
            return (
              <span
                key={p.id}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                  mismatched
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : meta
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-500'
                }`}
              >
                <span>{p.avatar}</span>
                <span className="font-medium">
                  {p.name}
                  {p.id === localPeerId ? ' (You)' : ''}
                </span>
                {mismatched ? (
                  <>
                    <AlertTriangle className="h-3 w-3 text-amber-400" />
                    <span>Mismatched file or duration</span>
                  </>
                ) : meta ? (
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                ) : (
                  <span>No file</span>
                )}
              </span>
            );
          })}
        </div>

        {fileHash && (
          <span className="font-mono text-[10px] text-zinc-500">
            SHA-256: {fileHash.slice(0, 10)}…
          </span>
        )}
      </div>
    </div>
  );
}
