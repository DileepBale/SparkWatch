'use client';

import React from 'react';
import { Users, Maximize2, PanelRight } from 'lucide-react';
import { Participant, VideoLayoutMode } from '@/types/party';
import { VideoTile } from './VideoTile';

interface VideoCallGridProps {
  participants: Participant[];
  localPeerId: string;
  localStream: MediaStream | null;
  remoteCameraStreams: Record<string, MediaStream>;
  layoutMode: VideoLayoutMode;
  pttActive: boolean;
  onToggleLayout: () => void;
}

export function VideoCallGrid({
  participants,
  localPeerId,
  localStream,
  remoteCameraStreams,
  layoutMode,
  pttActive,
  onToggleLayout,
}: VideoCallGridProps) {
  const visibleParticipants = participants.slice(0, 8);
  const count = visibleParticipants.length;

  const gridClass =
    layoutMode === 'focus'
      ? count <= 1
        ? 'grid-cols-1 max-w-2xl mx-auto'
        : count === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : count <= 4
            ? 'grid-cols-2'
            : 'grid-cols-2 lg:grid-cols-4'
      : count <= 1
        ? 'grid-cols-1'
        : 'grid-cols-2';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
          <Users className="h-3.5 w-3.5 text-violet-400" />
          <span>
            {count === 1 ? 'Solo Preview' : `Live Video Call (${count}/8)`}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleLayout}
          title={
            layoutMode === 'cinema'
              ? 'Switch to Video Call Focus View'
              : 'Switch to Cinema View'
          }
          className="inline-flex items-center gap-1 rounded-lg border border-[#27272a] bg-[#09090b] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white cursor-pointer"
        >
          {layoutMode === 'cinema' ? (
            <>
              <Maximize2 className="h-3 w-3 text-violet-400" />
              <span>Focus Cams</span>
            </>
          ) : (
            <>
              <PanelRight className="h-3 w-3 text-rose-400" />
              <span>Cinema View</span>
            </>
          )}
        </button>
      </div>

      <div className={`grid gap-2 ${gridClass}`}>
        {visibleParticipants.map((p) => {
          const isLocal = p.id === localPeerId;
          const stream = isLocal ? localStream : remoteCameraStreams[p.id] ?? null;
          return (
            <VideoTile
              key={p.id}
              participant={p}
              stream={stream}
              isLocal={isLocal}
              compact={layoutMode === 'cinema'}
              pttActive={isLocal ? pttActive : false}
            />
          );
        })}
      </div>

      {count === 1 && (
        <p className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/40 px-2.5 py-1.5 text-center text-[11px] text-zinc-400">
          Solo camera preview active — invite friends with the link or QR code!
        </p>
      )}
    </div>
  );
}
