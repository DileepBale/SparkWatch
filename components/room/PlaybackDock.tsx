'use client';

import React, { useState } from 'react';
import { Coffee, ChevronDown, Flame, Play } from 'lucide-react';
import {
  REACTION_EMOJIS,
  SNACK_BREAK_PRESETS,
  SnackBreakPreset,
  SnackBreakState,
} from '@/types/party';

interface PlaybackDockProps {
  hypeLevel: number; // 0 to 100
  snackBreak: SnackBreakState;
  canControlPlayback: boolean;
  onTriggerReaction: (emoji: string) => void;
  onStartSnackBreak: (preset: SnackBreakPreset) => void;
  onEndSnackBreak: () => void;
}

export function PlaybackDock({
  hypeLevel,
  snackBreak,
  canControlPlayback,
  onTriggerReaction,
  onStartSnackBreak,
  onEndSnackBreak,
}: PlaybackDockProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  return (
    <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#27272a] bg-[#18181b]/95 px-4 py-3">
      {/* Left: Snack Break Dropdown */}
      <div className="relative">
        {snackBreak.active ? (
          <button
            type="button"
            disabled={!canControlPlayback}
            onClick={onEndSnackBreak}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Return from Break (3-2-1)</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={!canControlPlayback}
              onClick={() => setDropdownOpen((o) => !o)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#27272a] bg-[#09090b] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-amber-500/40 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <Coffee className="h-3.5 w-3.5 text-amber-400" />
              <span>Snack Break</span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>

            {dropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setDropdownOpen(false)}
                />
                <div className="absolute bottom-full left-0 z-40 mb-2 w-56 overflow-hidden rounded-xl border border-[#27272a] bg-[#18181b] p-1.5 shadow-2xl">
                  {SNACK_BREAK_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        onStartSnackBreak(preset);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span>{preset.emoji}</span>
                        <span className="font-medium">{preset.label}</span>
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {preset.minutes} min
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Center: Live Emoji Reaction Bar */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#27272a] bg-[#09090b] p-1">
        {REACTION_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onTriggerReaction(emoji)}
            aria-label={`React with ${emoji}`}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition hover:scale-125 hover:bg-zinc-800 active:scale-95 cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Right: Hype Meter */}
      <div className="flex items-center gap-2.5 min-w-[165px]">
        <div className="flex items-center gap-1 text-xs font-semibold text-zinc-300">
          <Flame
            className={`h-4 w-4 ${
              hypeLevel >= 80 ? 'text-rose-400 animate-bounce' : 'text-amber-400'
            }`}
          />
          <span>Hype</span>
        </div>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-[#27272a] bg-[#09090b]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-rose-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, hypeLevel))}%` }}
          />
        </div>
        <span className="w-8 text-right font-mono text-[11px] font-semibold text-zinc-300">
          {Math.round(hypeLevel)}%
        </span>
      </div>
    </div>
  );
}
