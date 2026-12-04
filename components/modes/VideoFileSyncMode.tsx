'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  HardDrive,
  Upload,
  Lock,
  Activity,
  Radio,
  Volume2,
  VolumeX,
  MonitorUp,
  Maximize,
  AlertTriangle,
} from 'lucide-react';
import { VideoFileSyncState } from '@/types/party';

interface CapturableVideoElement extends HTMLVideoElement {
  captureStream?: (fps?: number) => MediaStream;
  mozCaptureStream?: (fps?: number) => MediaStream;
}

interface VideoFileSyncModeProps {
  videoFile: VideoFileSyncState;
  canControlPlayback: boolean;
  remoteMovieStreams: Record<string, MediaStream>;
  onUpdateVideoFile: (next: VideoFileSyncState) => void;
  onStartMovieStream: (stream: MediaStream) => void;
  onStopMovieStream: () => void;
  onSwitchToScreenShare: () => void;
}

export function VideoFileSyncMode({
  videoFile,
  canControlPlayback,
  remoteMovieStreams,
  onUpdateVideoFile,
  onStartMovieStream,
  onStopMovieStream,
  onSwitchToScreenShare,
}: VideoFileSyncModeProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [driftStatus, setDriftStatus] = useState<string>('Waiting for file');
  const [streamToFriends, setStreamToFriends] = useState<boolean>(true);
  const [streamAudioOk, setStreamAudioOk] = useState<boolean | null>(null);
  const [streamingActive, setStreamingActive] = useState<boolean>(false);

  const [localAutoplayBlocked, setLocalAutoplayBlocked] = useState<boolean>(false);
  const [remoteMuted, setRemoteMuted] = useState<boolean>(false);
  const [remoteVolume, setRemoteVolume] = useState<number>(1);
  const [remoteAutoplayBlocked, setRemoteAutoplayBlocked] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const suppressSyncUntilRef = useRef<number>(0);
  const programmaticSeekRef = useRef<boolean>(false);
  const latestRemoteRef = useRef<VideoFileSyncState>(videoFile);
  const capturedStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    latestRemoteRef.current = videoFile;
  }, [videoFile]);

  const remoteEntries = Object.values(remoteMovieStreams);
  const incomingMovieStream = !objectUrl && remoteEntries.length > 0 ? remoteEntries[0] : null;
  const incomingHasAudio = Boolean(
    incomingMovieStream && incomingMovieStream.getAudioTracks().length > 0,
  );

  // Stop movie stream on unmount if user switches mode or leaves
  useEffect(() => {
    return () => {
      onStopMovieStream();
    };
  }, [onStopMovieStream]);

  // Clean up object URL on change or unmount
  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [objectUrl]);

  // Attach incoming WebRTC movie stream (muted <video> + dedicated <audio> so autoplay never freezes video)
  useEffect(() => {
    const vidEl = remoteVideoRef.current;
    const audEl = remoteAudioRef.current;
    if (!vidEl) return;

    if (incomingMovieStream) {
      if (vidEl.srcObject !== incomingMovieStream) {
        vidEl.srcObject = incomingMovieStream;
      }
      vidEl.muted = true;
      vidEl.play().catch(() => {});

      if (audEl) {
        if (audEl.srcObject !== incomingMovieStream) {
          audEl.srcObject = incomingMovieStream;
        }
        audEl.muted = remoteMuted;
        audEl.volume = remoteMuted ? 0 : remoteVolume;
        if (!remoteMuted) {
          audEl
            .play()
            .then(() => setRemoteAutoplayBlocked(false))
            .catch(() => setRemoteAutoplayBlocked(true));
        }
      }
    } else {
      vidEl.srcObject = null;
      if (audEl) audEl.srcObject = null;
    }
  }, [incomingMovieStream, remoteMuted, remoteVolume]);

  // Auto-unlock incoming movie audio on next user gesture
  useEffect(() => {
    if (!remoteAutoplayBlocked || !incomingMovieStream) return;
    const unlock = () => {
      const audEl = remoteAudioRef.current;
      if (!audEl) return;
      audEl.muted = remoteMuted;
      audEl.volume = remoteMuted ? 0 : remoteVolume;
      audEl
        .play()
        .then(() => setRemoteAutoplayBlocked(false))
        .catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [remoteAutoplayBlocked, incomingMovieStream, remoteMuted, remoteVolume]);

  const tryCaptureAndStream = () => {
    const el = videoRef.current as CapturableVideoElement | null;
    if (!el || !streamToFriends || !objectUrl) return;

    // Wait until video actually has decoded frames/audio before capturing;
    // if already captured without audio, allow re-capturing once playing.
    const existingAudioCount = capturedStreamRef.current?.getAudioTracks().length ?? 0;
    if (streamingActive && existingAudioCount > 0) return;

    try {
      const captureFn = el.captureStream || el.mozCaptureStream;
      if (!captureFn) {
        setStreamingActive(false);
        setStreamAudioOk(false);
        return;
      }
      const captured = captureFn.call(el);
      if (captured && captured.getTracks().length > 0) {
        const hasAudio = captured.getAudioTracks().length > 0;
        capturedStreamRef.current = captured;
        onStartMovieStream(captured);
        setStreamingActive(true);
        setStreamAudioOk(hasAudio);
      }
    } catch {
      setStreamingActive(false);
      setStreamAudioOk(false);
    }
  };

  const handleToggleStreamToFriends = () => {
    const next = !streamToFriends;
    setStreamToFriends(next);
    if (!next) {
      onStopMovieStream();
      setStreamingActive(false);
      setStreamAudioOk(null);
      capturedStreamRef.current = null;
    } else if (objectUrl) {
      tryCaptureAndStream();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    onStopMovieStream();
    setStreamingActive(false);
    setStreamAudioOk(null);
    setLocalAutoplayBlocked(false);
    capturedStreamRef.current = null;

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

  // Apply incoming play/pause/seek immediately when playing local copy
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !objectUrl) return;

    const expectedTime = videoFile.isPlaying
      ? videoFile.currentTime + Math.max(0, (Date.now() - videoFile.updatedAtMs) / 1000)
      : videoFile.currentTime;

    suppressSyncUntilRef.current = Date.now() + 1400;
    if (Math.abs(el.currentTime - expectedTime) > 0.8) {
      programmaticSeekRef.current = true;
      el.currentTime = expectedTime;
    }

    if (videoFile.isPlaying && el.paused) {
      el.play()
        .then(() => setLocalAutoplayBlocked(false))
        .catch(() => {
          el.muted = true;
          el.play().catch(() => {});
          setLocalAutoplayBlocked(true);
        });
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
      const diff = expected - el.currentTime;
      const absDiff = Math.abs(diff);

      if (absDiff > 2.2) {
        suppressSyncUntilRef.current = Date.now() + 1400;
        programmaticSeekRef.current = true;
        el.currentTime = expected;
        el.playbackRate = 1;
        setDriftStatus(`Re-synced (${Math.round(absDiff * 1000)}ms jump)`);
      } else if (absDiff > 0.18) {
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

  const broadcastLocalState = (isPlaying: boolean, fromSeek = false) => {
    const el = videoRef.current;
    if (!el) return;
    if (fromSeek && programmaticSeekRef.current) {
      programmaticSeekRef.current = false;
      return;
    }
    if (Date.now() < suppressSyncUntilRef.current) return;

    if (!canControlPlayback) {
      suppressSyncUntilRef.current = Date.now() + 900;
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
            <h4 className="text-xs font-bold text-white">Video File Sync &amp; P2P Stream</h4>
            <p className="text-[11px] text-zinc-400">
              {localFileName
                ? localFileName
                : incomingMovieStream
                  ? `Watching live stream (${videoFile.fileName || 'Host movie'})`
                  : 'Pick a movie to stream directly to friends or drift-sync local copies'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {objectUrl ? (
            <>
              <button
                type="button"
                onClick={handleToggleStreamToFriends}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  streamToFriends && streamingActive
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#27272a] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Radio className="h-3 w-3" />
                <span>
                  {!streamToFriends
                    ? 'Stream Off (Local only)'
                    : streamingActive
                      ? streamAudioOk === false
                        ? 'Streaming (No audio track)'
                        : 'Streaming Video + Audio'
                      : 'Press Play to Stream'}
                </span>
              </button>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27272a] bg-[#09090b] px-2.5 py-1 font-mono text-[11px] text-cyan-300">
                <Activity className="h-3 w-3" />
                {driftStatus}
              </span>
            </>
          ) : incomingMovieStream ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setRemoteMuted((m) => !m);
                  setRemoteAutoplayBlocked(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 cursor-pointer"
              >
                {remoteMuted || remoteAutoplayBlocked ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                    <span>Unmute Movie</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Movie Audio On</span>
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
                aria-label="Movie stream volume"
                className="w-20 accent-cyan-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => remoteVideoRef.current?.requestFullscreen?.().catch(() => {})}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 cursor-pointer"
              >
                <Maximize className="h-3.5 w-3.5" />
                <span>Fullscreen</span>
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27272a] bg-[#09090b] px-2.5 py-1 font-mono text-[11px] text-cyan-300">
              <Activity className="h-3 w-3" />
              {driftStatus}
            </span>
          )}

          <label className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>{objectUrl ? 'Change File' : 'Choose Video File'}</span>
            <input type="file" accept="video/*" onChange={handleFileChange} className="hidden" />
          </label>
        </div>
      </div>

      {objectUrl && streamToFriends && streamAudioOk === false && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Browser didn&apos;t expose an audio track from this file (e.g. MKV/AC3 codec). Use an
              MP4/WebM file or switch to Tab Screen Share for sound.
            </span>
          </span>
          <button
            type="button"
            onClick={onSwitchToScreenShare}
            className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-black hover:bg-amber-400 cursor-pointer"
          >
            Switch to Screen Share
          </button>
        </div>
      )}

      {incomingMovieStream && !incomingHasAudio && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Host&apos;s movie stream currently has no audio track — ask them to press Play or use MP4/Tab Share.</span>
        </p>
      )}

      {!canControlPlayback && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300">
          <Lock className="h-3.5 w-3.5" />
          <span>Host controls playback for this room.</span>
        </p>
      )}

      <div className="relative flex-1 min-h-[260px] overflow-hidden rounded-xl border border-[#27272a] bg-[#09090b]">
        {objectUrl ? (
          <div className="relative h-full w-full">
            <video
              ref={videoRef}
              src={objectUrl}
              controls
              playsInline
              onPlaying={() => {
                if (streamToFriends) {
                  tryCaptureAndStream();
                }
              }}
              onPlay={() => broadcastLocalState(true)}
              onPause={() => broadcastLocalState(false)}
              onSeeked={() => broadcastLocalState(!videoRef.current?.paused, true)}
              className="h-full max-h-[480px] w-full object-contain bg-black"
            />
            {localAutoplayBlocked && (
              <button
                type="button"
                onClick={() => {
                  const el = videoRef.current;
                  if (!el) return;
                  el.muted = false;
                  el.play().catch(() => {});
                  setLocalAutoplayBlocked(false);
                }}
                className="absolute top-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-black shadow-xl hover:bg-amber-400 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
                <span>Tap to unmute your synced movie</span>
              </button>
            )}
          </div>
        ) : incomingMovieStream ? (
          <div className="relative h-full w-full">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full max-h-[480px] w-full object-contain bg-black"
            />
            <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
            {remoteAutoplayBlocked && !remoteMuted && (
              <button
                type="button"
                onClick={() => {
                  const audEl = remoteAudioRef.current;
                  if (!audEl) return;
                  setRemoteMuted(false);
                  audEl.muted = false;
                  audEl.volume = remoteVolume;
                  audEl
                    .play()
                    .then(() => setRemoteAutoplayBlocked(false))
                    .catch(() => {});
                }}
                className="absolute top-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-black shadow-xl hover:bg-amber-400 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
                <span>Tap to enable movie sound</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-6 text-center">
            <label className="flex cursor-pointer flex-col items-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                <Upload className="h-7 w-7" />
              </div>
              <h4 className="text-sm font-semibold text-white">Drop or choose a local video file</h4>
              <p className="mt-1 max-w-md text-xs text-zinc-400">
                Choose a movie file to stream it live to your friends over WebRTC, or pick matching
                local copies for 2-second drift-sync (<code className="text-zinc-300">0.98x</code>–
                <code className="text-zinc-300">1.02x</code>).
              </p>
              <input type="file" accept="video/*" onChange={handleFileChange} className="hidden" />
            </label>

            <button
              type="button"
              onClick={onSwitchToScreenShare}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#27272a] bg-[#18181b] px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-emerald-500/40 hover:text-white cursor-pointer"
            >
              <MonitorUp className="h-3.5 w-3.5 text-emerald-400" />
              <span>Or share a browser tab / app window</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
