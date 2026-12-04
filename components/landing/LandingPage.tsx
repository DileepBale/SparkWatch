'use client';

import React, { useState } from 'react';
import {
  Video,
  Tv,
  MonitorPlay,
  HardDrive,
  MonitorUp,
  Mic,
  PictureInPicture2,
  Play,
  Sparkles,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  Film,
} from 'lucide-react';
import { RecentRoom } from '@/types/party';
import { parseJoinInput } from '@/lib/partyUtils';

interface LandingPageProps {
  recentRoom: RecentRoom | null;
  onStartParty: (movieTitle: string) => void;
  onJoinParty: (roomCode: string) => void;
  onRejoinRecent: (room: RecentRoom) => void;
}

const FEATURES = [
  {
    icon: Video,
    title: 'Face Cams & Voice Chat',
    description:
      'Live multi-peer WebRTC video and crystal-clear voice with real-time speaking glow and per-friend volume controls.',
    accent: 'from-violet-500/20 to-fuchsia-500/20 text-violet-400 border-violet-500/20',
  },
  {
    icon: Tv,
    title: 'Any OTT Sync',
    description:
      'Watch Netflix, Prime Video, or JioHotstar side-by-side with a shared party clock, Ready checks, and 3-2-1 countdowns.',
    accent: 'from-rose-500/20 to-orange-500/20 text-rose-400 border-rose-500/20',
  },
  {
    icon: MonitorPlay,
    title: 'Synced YouTube',
    description:
      'Paste any YouTube link to embed and synchronize play, pause, and seek events across all friends within 0.5 seconds.',
    accent: 'from-red-500/20 to-rose-500/20 text-red-400 border-red-500/20',
  },
  {
    icon: HardDrive,
    title: 'Local Video Drift-Sync',
    description:
      'Load your own video file directly in the browser with zero server uploads and smooth micro-playbackRate drift correction.',
    accent: 'from-cyan-500/20 to-blue-500/20 text-cyan-400 border-cyan-500/20',
  },
  {
    icon: MonitorUp,
    title: 'Screen Share',
    description:
      'Stream any browser tab or window with system audio directly to every friend in the room alongside their face cams.',
    accent: 'from-emerald-500/20 to-teal-500/20 text-emerald-400 border-emerald-500/20',
  },
  {
    icon: Mic,
    title: 'Movie-Mode Mic',
    description:
      'Keep your mic automatically muted while the film plays and hold Spacebar for instant Push-to-Talk without audio echo.',
    accent: 'from-amber-500/20 to-yellow-500/20 text-amber-400 border-amber-500/20',
  },
  {
    icon: PictureInPicture2,
    title: 'Pop-Out PiP Face Cams',
    description:
      'Float your friends’ live video cams in an always-on-top mini window right over Netflix, Prime Video, or any full-screen app.',
    accent: 'from-purple-500/20 to-pink-500/20 text-purple-400 border-purple-500/20',
  },
];

export function LandingPage({
  recentRoom,
  onStartParty,
  onJoinParty,
  onRejoinRecent,
}: LandingPageProps) {
  const [movieTitle, setMovieTitle] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    onStartParty(movieTitle.trim());
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseJoinInput(joinInput);
    if (!parsed.valid || !parsed.roomCode) {
      setJoinError(parsed.error || 'Invalid party link or code.');
      return;
    }
    setJoinError(null);
    onJoinParty(parsed.roomCode);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 relative overflow-hidden">
      {/* Ambient cinema glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[780px] rounded-full bg-gradient-to-r from-violet-600/20 via-fuchsia-500/15 to-rose-500/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[340px] w-[500px] rounded-full bg-rose-600/10 blur-[120px]" />
      </div>

      {/* Top Nav */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-rose-500 shadow-lg shadow-violet-600/25">
            <Film className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">
            Spark<span className="text-violet-400">Sync</span>
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-400">
            <ShieldCheck className="h-3 w-3 text-emerald-400" />
            P2P · Zero Sign-Up
          </span>
        </div>

        {recentRoom && (
          <button
            type="button"
            onClick={() => onRejoinRecent(recentRoom)}
            className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3.5 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/20 hover:border-violet-400/50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-violet-400" />
            <span>
              Rejoin: <strong className="text-white">{recentRoom.roomTitle || recentRoom.roomCode}</strong>
            </span>
          </button>
        )}
      </header>

      {/* Hero Section */}
      <main className="relative z-10 mx-auto max-w-6xl px-6 pt-10 pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-[#18181b]/90 px-3.5 py-1.5 text-xs font-medium text-zinc-300 shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-rose-400" />
            <span>No accounts · No extensions · Client-side WebRTC rooms</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl leading-[1.08]">
            Watch together,{' '}
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-rose-400 bg-clip-text text-transparent">
              miles apart
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base text-zinc-400 sm:text-lg leading-relaxed">
            Free watch party with built-in video chat. No sign-up, no extension. Sync Netflix,
            Prime Video, YouTube, local files, or screen share while seeing your friends&apos; faces.
          </p>

          {/* Primary Start Card */}
          <div className="mt-9 rounded-2xl border border-[#27272a] bg-[#18181b]/90 p-5 sm:p-6 shadow-2xl shadow-black/50 backdrop-blur-md text-left">
            <form onSubmit={handleStart} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={movieTitle}
                  onChange={(e) => setMovieTitle(e.target.value)}
                  maxLength={80}
                  placeholder="What are you watching? (e.g. Dune: Part Two, Severance)"
                  className="w-full rounded-xl border border-[#27272a] bg-[#09090b] px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-rose-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-rose-500 active:scale-[0.99] cursor-pointer whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                Start a watch party
              </button>
            </form>

            {/* Divider */}
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#27272a]" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                or join a friend
              </span>
              <div className="h-px flex-1 bg-[#27272a]" />
            </div>

            {/* Secondary Join Bar */}
            <form onSubmit={handleJoin} className="flex flex-col gap-2">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => {
                    setJoinInput(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Paste a party link (/#join=K9M4P2) or 6-char room code"
                  className={`flex-1 rounded-xl border bg-[#09090b] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 ${
                    joinError
                      ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-[#27272a] focus:border-violet-500 focus:ring-violet-500/20'
                  }`}
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#27272a] bg-zinc-900 px-6 py-3 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 hover:border-zinc-700 cursor-pointer"
                >
                  <span>Join</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {joinError && (
                <p className="flex items-center gap-1.5 text-xs text-rose-400 pl-1" role="alert">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{joinError}</span>
                </p>
              )}
            </form>

            {/* Rejoin recent party pill inside hero card on mobile / prominent */}
            {recentRoom && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/20 bg-violet-500/5 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs text-zinc-300">
                  <RotateCcw className="h-3.5 w-3.5 text-violet-400" />
                  <span>
                    Recent party:{' '}
                    <span className="font-semibold text-white">
                      {recentRoom.roomTitle || 'Movie Night'}
                    </span>{' '}
                    <span className="font-mono text-zinc-400">({recentRoom.roomCode})</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRejoinRecent(recentRoom)}
                  className="rounded-lg bg-violet-600/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 cursor-pointer"
                >
                  Rejoin a recent party
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Feature Showcase Grid */}
        <section className="mt-20">
          <div className="mb-8 text-center">
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Everything you need for movie night
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Built on direct peer-to-peer WebRTC — your room key stays in your browser hash.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="group rounded-2xl border border-[#27272a] bg-[#18181b]/80 p-5 transition hover:border-zinc-700 hover:bg-[#18181b]"
                >
                  <div
                    className={`mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-gradient-to-br ${feat.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-semibold text-white">{feat.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
