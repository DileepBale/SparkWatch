'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, Share2, X, ExternalLink } from 'lucide-react';
import { buildJoinUrl } from '@/lib/partyUtils';

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  roomTitle: string;
}

export function InviteModal({ isOpen, onClose, roomCode, roomTitle }: InviteModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const joinUrl = buildJoinUrl(roomCode);
  const shareText = `Join my Watch Party for "${roomTitle || 'Movie Night'}"! Room code: ${roomCode}`;
  const encodedUrl = encodeURIComponent(joinUrl);
  const encodedText = encodeURIComponent(`${shareText} ${joinUrl}`);

  const whatsappHref = `https://wa.me/?text=${encodedText}`;
  const telegramHref = `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(shareText)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodedText}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Watch Party · ${roomTitle || 'Movie Night'}`,
          text: shareText,
          url: joinUrl,
        });
      } catch {
        // user cancelled share
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#27272a] bg-[#18181b] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#27272a] px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-white">Invite Friends</h3>
            <p className="text-xs text-zinc-400">
              Room key stays in the URL hash — zero server tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* QR Code */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#27272a] bg-[#09090b] p-5">
            <div className="rounded-xl bg-white p-3 shadow-lg">
              <QRCodeSVG value={joinUrl} size={156} level="M" />
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Scan to join room{' '}
              <span className="font-mono font-bold text-violet-300">{roomCode}</span>
            </p>
          </div>

          {/* Copy Link Input */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={joinUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5 font-mono text-xs text-zinc-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-500 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>

          {/* Share Buttons */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={handleNativeShare}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500/40 hover:text-white cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 text-violet-400" />
              <span>Share</span>
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5 text-xs font-medium text-emerald-300 transition hover:border-emerald-500/40"
            >
              <span>WhatsApp</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5 text-xs font-medium text-sky-300 transition hover:border-sky-500/40"
            >
              <span>Telegram</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={xHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#27272a] bg-[#09090b] px-3 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600"
            >
              <span>X</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
