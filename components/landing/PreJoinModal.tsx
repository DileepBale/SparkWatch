'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Radio,
  X,
  AlertTriangle,
  Sparkles,
  Check,
} from 'lucide-react';
import { EMOJI_AVATARS, LocalMediaPreferences } from '@/types/party';
import { useAudioAnalyser } from '@/hooks/useAudioAnalyser';

interface PreJoinModalProps {
  roomCode: string;
  roomTitle: string;
  isHost: boolean;
  initialPrefs?: Partial<LocalMediaPreferences>;
  onCancel: () => void;
  onJoin: (prefs: LocalMediaPreferences, previewStream: MediaStream | null) => void;
}

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

export function PreJoinModal({
  roomCode,
  roomTitle,
  isHost,
  initialPrefs,
  onCancel,
  onJoin,
}: PreJoinModalProps) {
  const [displayName, setDisplayName] = useState(
    initialPrefs?.displayName || (isHost ? 'Host' : ''),
  );
  const [avatar, setAvatar] = useState(initialPrefs?.avatar || '🍿');
  const [camEnabled, setCamEnabled] = useState(initialPrefs?.camEnabled ?? true);
  const [micEnabled, setMicEnabled] = useState(initialPrefs?.micEnabled ?? true);
  const [movieModeMic, setMovieModeMic] = useState(initialPrefs?.movieModeMic ?? false);
  const [agreedRules, setAgreedRules] = useState(false);

  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [permissionNote, setPermissionNote] = useState<string | null>(null);
  const [isCheckingDevices, setIsCheckingDevices] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camTrackRef = useRef<MediaStreamTrack | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const joinedRef = useRef(false);

  const { isSpeaking, level } = useAudioAnalyser(
    previewStream,
    micEnabled && !movieModeMic,
    14,
  );

  const rebuildStream = () => {
    const tracks: MediaStreamTrack[] = [];
    if (camTrackRef.current && camTrackRef.current.readyState === 'live') {
      tracks.push(camTrackRef.current);
    }
    if (micTrackRef.current && micTrackRef.current.readyState === 'live') {
      tracks.push(micTrackRef.current);
    }
    setPreviewStream(tracks.length > 0 ? new MediaStream(tracks) : null);
  };

  // Request initial camera/mic gently; fall back to Avatar-Only on denial
  useEffect(() => {
    let cancelled = false;

    const initDevices = async () => {
      setIsCheckingDevices(true);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamEnabled(false);
        setMicEnabled(false);
        setPermissionNote('Camera/microphone API unavailable — joining in Avatar-Only mode.');
        setIsCheckingDevices(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: AUDIO_CONSTRAINTS,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camTrackRef.current = stream.getVideoTracks()[0] ?? null;
        micTrackRef.current = stream.getAudioTracks()[0] ?? null;
        if (!camTrackRef.current) setCamEnabled(false);
        if (!micTrackRef.current) setMicEnabled(false);
        rebuildStream();
      } catch {
        if (cancelled) return;
        // Try audio-only fallback before falling back to avatar-only
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: AUDIO_CONSTRAINTS,
            video: false,
          });
          if (cancelled) {
            audioOnly.getTracks().forEach((t) => t.stop());
            return;
          }
          micTrackRef.current = audioOnly.getAudioTracks()[0] ?? null;
          setCamEnabled(false);
          setPermissionNote('Camera blocked or missing — Avatar-Only video mode active.');
          rebuildStream();
        } catch {
          if (cancelled) return;
          setCamEnabled(false);
          setMicEnabled(false);
          setPermissionNote(
            'Camera & mic permissions denied or unavailable — Avatar-Only mode ready.',
          );
        }
      } finally {
        if (!cancelled) setIsCheckingDevices(false);
      }
    };

    initDevices();

    return () => {
      cancelled = true;
      if (!joinedRef.current) {
        camTrackRef.current?.stop();
        micTrackRef.current?.stop();
      }
    };
  }, []);

  // Attach preview stream to <video>
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (previewStream && camEnabled) {
      el.srcObject = previewStream;
    } else {
      el.srcObject = null;
    }
  }, [previewStream, camEnabled]);

  const handleToggleCamera = async () => {
    if (camEnabled) {
      camTrackRef.current?.stop();
      camTrackRef.current = null;
      setCamEnabled(false);
      rebuildStream();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      if (track) {
        camTrackRef.current?.stop();
        camTrackRef.current = track;
        setCamEnabled(true);
        setPermissionNote(null);
        rebuildStream();
      }
    } catch {
      setCamEnabled(false);
      setPermissionNote('Could not access camera. Staying in Avatar-Only mode.');
    }
  };

  const handleToggleMic = async () => {
    if (micEnabled) {
      if (!movieModeMic) {
        micTrackRef.current?.stop();
        micTrackRef.current = null;
      } else if (micTrackRef.current) {
        micTrackRef.current.enabled = false;
      }
      setMicEnabled(false);
      rebuildStream();
      return;
    }

    if (micTrackRef.current && micTrackRef.current.readyState === 'live') {
      micTrackRef.current.enabled = !movieModeMic;
      setMicEnabled(true);
      rebuildStream();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: false,
      });
      const track = stream.getAudioTracks()[0];
      if (track) {
        track.enabled = !movieModeMic;
        micTrackRef.current = track;
        setMicEnabled(true);
        setPermissionNote(null);
        rebuildStream();
      }
    } catch {
      setMicEnabled(false);
      setPermissionNote('Microphone unavailable or denied.');
    }
  };

  const handleToggleMovieMode = async () => {
    const next = !movieModeMic;
    setMovieModeMic(next);
    if (next) {
      // Keep mic track ready but muted for instant spacebar Push-to-Talk
      if (micTrackRef.current) {
        micTrackRef.current.enabled = false;
      }
      setMicEnabled(false);
    } else if (micTrackRef.current) {
      micTrackRef.current.enabled = micEnabled;
    }
  };

  const handleCancel = () => {
    camTrackRef.current?.stop();
    micTrackRef.current?.stop();
    onCancel();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedRules) return;

    joinedRef.current = true;
    // Build final stream matching active toggles
    const finalTracks: MediaStreamTrack[] = [];
    if (camEnabled && camTrackRef.current && camTrackRef.current.readyState === 'live') {
      finalTracks.push(camTrackRef.current);
    } else {
      camTrackRef.current?.stop();
    }

    if (
      (micEnabled || movieModeMic) &&
      micTrackRef.current &&
      micTrackRef.current.readyState === 'live'
    ) {
      micTrackRef.current.enabled = micEnabled && !movieModeMic;
      finalTracks.push(micTrackRef.current);
    } else {
      micTrackRef.current?.stop();
    }

    onJoin(
      {
        displayName: displayName.trim() || (isHost ? 'Host' : 'Guest'),
        avatar,
        camEnabled,
        micEnabled: movieModeMic ? false : micEnabled,
        movieModeMic,
      },
      finalTracks.length > 0 ? new MediaStream(finalTracks) : null,
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md">
      <div className="w-full max-w-2xl max-h-[94vh] overflow-y-auto rounded-2xl border border-[#27272a] bg-[#18181b] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#27272a] px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-violet-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-violet-300 border border-violet-500/30">
                {roomCode}
              </span>
              <h2 className="text-base font-bold text-white">
                {roomTitle || 'Movie Night'} — Hair Check
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              {isHost
                ? 'Set up your camera & mic before starting the room.'
                : 'Preview your camera & mic before joining the party.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close pre-join lobby"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Video Preview Box */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <div className="md:col-span-7">
              <div
                className={`relative aspect-video w-full overflow-hidden rounded-xl border bg-[#09090b] transition-all ${
                  isSpeaking
                    ? 'border-emerald-400 ring-2 ring-emerald-400/40'
                    : 'border-[#27272a]'
                }`}
              >
                {camEnabled && previewStream ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full -scale-x-100 object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 pt-8 pb-12 bg-gradient-to-br from-zinc-900 to-[#09090b]">
                    <span className="text-5xl sm:text-6xl select-none">{avatar}</span>
                    <span className="text-[11px] sm:text-xs font-medium text-zinc-400 text-center">
                      {isCheckingDevices ? 'Checking camera…' : 'Camera is off · Avatar mode'}
                    </span>
                  </div>
                )}

                {/* Live Mic Level Pill */}
                <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur">
                  {movieModeMic ? (
                    <>
                      <Radio className="h-3.5 w-3.5 text-amber-400" />
                      <span>Movie-mode mic (Space to talk)</span>
                    </>
                  ) : micEnabled ? (
                    <>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500/70'
                        }`}
                      />
                      <span>Mic on</span>
                      <div className="ml-1 h-1.5 w-10 overflow-hidden rounded-full bg-zinc-700">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-75"
                          style={{ width: `${Math.round(level * 100)}%` }}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <MicOff className="h-3.5 w-3.5 text-rose-400" />
                      <span>Mic muted</span>
                    </>
                  )}
                </div>

                {/* Bottom Overlay Controls */}
                <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold shadow-lg transition cursor-pointer ${
                      camEnabled
                        ? 'bg-zinc-800/90 text-white hover:bg-zinc-700 border border-zinc-700'
                        : 'bg-rose-600 text-white hover:bg-rose-500'
                    }`}
                  >
                    {camEnabled ? (
                      <>
                        <Video className="h-3.5 w-3.5" />
                        <span>Cam On</span>
                      </>
                    ) : (
                      <>
                        <VideoOff className="h-3.5 w-3.5" />
                        <span>Cam Off</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold shadow-lg transition cursor-pointer ${
                      micEnabled && !movieModeMic
                        ? 'bg-zinc-800/90 text-white hover:bg-zinc-700 border border-zinc-700'
                        : 'bg-rose-600 text-white hover:bg-rose-500'
                    }`}
                  >
                    {micEnabled && !movieModeMic ? (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        <span>Mic On</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="h-3.5 w-3.5" />
                        <span>{movieModeMic ? 'PTT Muted' : 'Mic Muted'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {permissionNote && (
                <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                  <span>{permissionNote}</span>
                </div>
              )}
            </div>

            {/* Right Column: Name, Avatar, Movie-Mode */}
            <div className="md:col-span-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={24}
                    placeholder={isHost ? 'Host' : 'Your name'}
                    className="w-full rounded-xl border border-[#27272a] bg-[#09090b] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>

                {/* Emoji Avatar Selector (highlighted when camera is off) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Emoji Avatar
                    </label>
                    <span className="text-[11px] text-zinc-500">
                      {camEnabled ? 'Shown when cam off' : 'Active avatar'}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] p-2">
                    {EMOJI_AVATARS.map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        aria-label={`Select avatar ${emo}`}
                        aria-pressed={avatar === emo}
                        onClick={() => setAvatar(emo)}
                        className={`flex h-9 items-center justify-center rounded-lg text-xl transition cursor-pointer ${
                          avatar === emo
                            ? 'bg-violet-600/30 ring-2 ring-violet-500 scale-105'
                            : 'hover:bg-zinc-800'
                        }`}
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Movie-Mode Mic Toggle */}
                <button
                  type="button"
                  onClick={handleToggleMovieMode}
                  className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                    movieModeMic
                      ? 'border-amber-500/50 bg-amber-500/10'
                      : 'border-[#27272a] bg-[#09090b] hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Radio
                        className={`h-4 w-4 ${movieModeMic ? 'text-amber-400' : 'text-zinc-400'}`}
                      />
                      <span className="text-xs font-semibold text-white">Movie-mode mic</span>
                    </div>
                    <span
                      className={`inline-flex h-5 w-9 items-center rounded-full px-0.5 transition ${
                        movieModeMic ? 'bg-amber-500 justify-end' : 'bg-zinc-700 justify-start'
                      }`}
                    >
                      <span className="h-4 w-4 rounded-full bg-white shadow" />
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                    Keeps mic muted while the film plays; hold{' '}
                    <kbd className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[10px] text-zinc-200">
                      Spacebar
                    </kbd>{' '}
                    for Push-to-Talk.
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Rules Checkbox & Join Button */}
          <div className="flex flex-col gap-4 border-t border-[#27272a] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreedRules}
                onClick={() => setAgreedRules((v) => !v)}
                className={`flex h-5 w-5 items-center justify-center rounded-md border transition cursor-pointer ${
                  agreedRules
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-zinc-600 bg-[#09090b] hover:border-zinc-400'
                }`}
              >
                {agreedRules && <Check className="h-3.5 w-3.5" />}
              </button>
              <span>I agree to the Watch Party rules (be respectful, no spoilers).</span>
            </label>

            <button
              type="submit"
              disabled={!agreedRules}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/20 transition hover:from-violet-500 hover:to-rose-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Join the party</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
