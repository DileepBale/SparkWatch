'use client';

import React, { useState } from 'react';
import {
  Clock,
  CheckCircle2,
  Play,
  Pause,
  Timer,
  Tv,
  X,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { Participant, SyncClockState } from '@/types/party';
import { formatClock, parseTimestampInput } from '@/lib/partyUtils';

interface AnyOttModeProps {
  clock: SyncClockState;
  displaySeconds: number;
  participants: Participant[];
  localReady: boolean;
  canControlPlayback: boolean;
  onToggleReady: () => void;
  onSetPartyTime: (seconds: number) => void;
  onCountdownAndPlay: () => void;
  onPause: () => void;
  onPlay: () => void;
}

export function AnyOttMode({
  clock,
  displaySeconds,
  participants,
  localReady,
  canControlPlayback,
  onToggleReady,
  onSetPartyTime,
  onCountdownAndPlay,
  onPause,
  onPlay,
}: AnyOttModeProps) {
  const [showTimeModal, setShowTimeModal] = useState(false);
  const [timeInput, setTimeInput] = useState(formatClock(displaySeconds));
  const [timeError, setTimeError] = useState<string | null>(null);

  const readyCount = participants.filter((p) => p.isReady).length;

  const openSetTimeModal = () => {
    setTimeInput(formatClock(displaySeconds));
    setTimeError(null);
    setShowTimeModal(true);
  };

  const handleSaveTime = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseTimestampInput(timeInput);
    if (parsed === null) {
      setTimeError('Enter time as hh:mm:ss or mm:ss (e.g. 00:42:15 or 42:15).');
      return;
    }
    onSetPartyTime(parsed);
    setShowTimeModal(false);
  };

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-[#27272a] bg-gradient-to-b from-[#18181b] to-[#09090b] p-6">
      {/* Top Info */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Any OTT Sync</h3>
            <p className="text-xs text-zinc-400">
              Netflix, Prime Video, JioHotstar, Disney+, Apple TV+
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
              clock.isPlaying
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                clock.isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
              }`}
            />
            {clock.isPlaying ? 'Party Clock Running' : 'Paused'}
          </span>
        </div>
      </div>

      {/* Center Shared Master Clock */}
      <div className="my-4 flex flex-col items-center text-center">
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
          Shared Master Party Clock
        </span>
        <div className="mt-3 rounded-2xl border border-[#27272a] bg-[#09090b] px-8 py-5 shadow-inner shadow-black/60">
          <span className="font-mono text-5xl font-extrabold tracking-tight text-white tabular-nums sm:text-6xl">
            {formatClock(displaySeconds)}
          </span>
        </div>
        <p className="mt-3 max-w-md text-xs text-zinc-400">
          Pause your streaming app at the exact timestamp above, click{' '}
          <strong className="text-zinc-200">I&apos;m ready</strong>, then hit{' '}
          <strong className="text-zinc-200">Countdown &amp; play</strong> together.
        </p>

        {/* Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onToggleReady}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
              localReady
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500'
                : 'border border-[#27272a] bg-[#18181b] text-zinc-200 hover:border-emerald-500/50 hover:text-white'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{localReady ? "I'm ready!" : "I'm ready"}</span>
          </button>

          <button
            type="button"
            disabled={!canControlPlayback}
            onClick={openSetTimeModal}
            className="inline-flex items-center gap-2 rounded-xl border border-[#27272a] bg-[#18181b] px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:border-violet-500/50 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Clock className="h-4 w-4 text-violet-400" />
            <span>Set the party time</span>
          </button>

          {clock.isPlaying ? (
            <button
              type="button"
              disabled={!canControlPlayback}
              onClick={onPause}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-600/25 transition hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Pause className="h-4 w-4 fill-current" />
              <span>Pause clock</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!canControlPlayback}
                onClick={onCountdownAndPlay}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-rose-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Timer className="h-4 w-4" />
                <span>Countdown &amp; play</span>
              </button>
              <button
                type="button"
                disabled={!canControlPlayback}
                onClick={onPlay}
                className="inline-flex items-center gap-2 rounded-xl border border-[#27272a] bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
            </>
          )}
        </div>

        {!canControlPlayback && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-amber-300">
            <Lock className="h-3.5 w-3.5" />
            <span>Host has enabled &ldquo;Only I control playback&rdquo;.</span>
          </p>
        )}
      </div>

      {/* Ready Checklist Strip */}
      <div className="rounded-xl border border-[#27272a] bg-[#09090b]/80 p-3.5">
        <div className="flex items-center justify-between text-xs mb-2.5">
          <span className="font-semibold text-zinc-300">Ready Check</span>
          <span className="font-mono text-zinc-400">
            {readyCount}/{participants.length} ready
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {participants.map((p) => (
            <div
              key={p.id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                p.isReady
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400'
              }`}
            >
              <span>{p.avatar}</span>
              <span className="font-medium">{p.name}</span>
              {p.isReady && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
            </div>
          ))}
        </div>
      </div>

      {/* Set the Party Time Modal */}
      {showTimeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#27272a] bg-[#18181b] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white">Set the party time</h4>
              <button
                type="button"
                onClick={() => setShowTimeModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400 mb-3">
              Updates the shared clock for everyone in the room (`hh:mm:ss` or `mm:ss`).
            </p>
            <form onSubmit={handleSaveTime} className="space-y-3">
              <input
                type="text"
                value={timeInput}
                onChange={(e) => {
                  setTimeInput(e.target.value);
                  setTimeError(null);
                }}
                placeholder="00:42:15"
                className="w-full rounded-xl border border-[#27272a] bg-[#09090b] px-4 py-2.5 font-mono text-lg text-white focus:border-violet-500 focus:outline-none"
                autoFocus
              />
              {timeError && (
                <p className="flex items-center gap-1.5 text-xs text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{timeError}</span>
                </p>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowTimeModal(false)}
                  className="rounded-xl border border-[#27272a] px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer"
                >
                  Update clock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
