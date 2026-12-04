'use client';

import React, { useState } from 'react';
import { Film, Clock, Flame, Copy, Check, RotateCcw, Home } from 'lucide-react';
import { PartyRecapData } from '@/types/party';
import { formatShortDuration } from '@/lib/partyUtils';

interface PartyRecapModalProps {
  recap: PartyRecapData;
  onRejoin: () => void;
  onGoHome: () => void;
}

export function PartyRecapModal({ recap, onRejoin, onGoHome }: PartyRecapModalProps) {
  const [copied, setCopied] = useState(false);

  const topEmojiSummary =
    recap.topEmojis.length > 0
      ? recap.topEmojis.map((e) => `${e.emoji} ×${e.count}`).join('  ')
      : 'None yet';

  const handleCopyRecap = async () => {
    const lines = [
      `🎬 That's a Wrap — ${recap.roomTitle || 'Watch Party'} (${recap.roomCode})`,
      `⏱️ Total watch time: ${formatShortDuration(recap.totalWatchSeconds)}`,
      `🔥 Top emojis: ${topEmojiSummary}`,
      `📈 Biggest reaction spike: ${recap.peakSpikeTimestamp} (${recap.peakSpikeCount} reactions)`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090b]/95 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#27272a] bg-[#18181b] shadow-2xl">
        <div className="bg-gradient-to-r from-violet-600/20 via-fuchsia-500/15 to-rose-600/20 border-b border-[#27272a] px-6 py-5 text-center">
          <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-rose-500 text-white shadow-lg">
            <Film className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-extrabold text-white">That&apos;s a Wrap!</h2>
          <p className="mt-1 text-xs text-zinc-400">
            {recap.roomTitle || 'Movie Night'} · Room{' '}
            <span className="font-mono text-zinc-300">{recap.roomCode}</span>
          </p>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#27272a] bg-[#09090b] p-4">
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <Clock className="h-3.5 w-3.5 text-violet-400" />
                <span>Total Watch Time</span>
              </div>
              <p className="mt-1.5 font-mono text-xl font-bold text-white">
                {formatShortDuration(recap.totalWatchSeconds)}
              </p>
            </div>

            <div className="rounded-xl border border-[#27272a] bg-[#09090b] p-4">
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <Flame className="h-3.5 w-3.5 text-rose-400" />
                <span>Biggest Spike</span>
              </div>
              <p className="mt-1.5 font-mono text-xl font-bold text-white">
                {recap.peakSpikeTimestamp}
              </p>
              <p className="text-[11px] text-zinc-500">
                {recap.peakSpikeCount} {recap.peakSpikeCount === 1 ? 'reaction' : 'reactions'}
              </p>
            </div>
          </div>

          {/* Top 3 Emojis */}
          <div className="rounded-xl border border-[#27272a] bg-[#09090b] p-4">
            <p className="text-xs font-semibold text-zinc-400 mb-2.5">Top 3 Emojis Used</p>
            {recap.topEmojis.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {recap.topEmojis.map((item, idx) => (
                  <div
                    key={item.emoji}
                    className="flex flex-col items-center rounded-lg border border-zinc-800 bg-zinc-900/70 py-2.5"
                  >
                    <span className="text-[10px] font-semibold text-zinc-500">#{idx + 1}</span>
                    <span className="text-2xl my-0.5">{item.emoji}</span>
                    <span className="font-mono text-xs font-semibold text-zinc-200">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">No emoji reactions were sent during this party.</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={handleCopyRecap}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#27272a] bg-[#09090b] px-4 py-3 text-xs font-semibold text-zinc-200 transition hover:border-zinc-700 hover:text-white cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>Recap Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-violet-400" />
                  <span>Copy recap</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRejoin}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-rose-600 px-4 py-3 text-xs font-semibold text-white shadow-lg transition hover:from-violet-500 hover:to-rose-500 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Rejoin party</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onGoHome}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium text-zinc-400 transition hover:text-white cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Back to home</span>
          </button>
        </div>
      </div>
    </div>
  );
}
