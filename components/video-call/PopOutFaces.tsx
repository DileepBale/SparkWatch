'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, PictureInPicture2, Move } from 'lucide-react';
import { Participant } from '@/types/party';

interface PopOutFacesProps {
  isOpen: boolean;
  onClose: () => void;
  participants: Participant[];
  localPeerId: string;
  localStream: MediaStream | null;
  remoteCameraStreams: Record<string, MediaStream>;
}

interface DocumentPiPApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

function PipTile({
  participant,
  stream,
  isLocal,
}: {
  participant: Participant;
  stream: MediaStream | null;
  isLocal: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasVideo = Boolean(
    stream &&
      participant.camEnabled &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      el.srcObject = stream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream, hasVideo]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
      {stream && hasVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className={`h-full w-full object-cover ${isLocal ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-zinc-900">
          <span className="text-3xl select-none">{participant.avatar}</span>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 py-1 text-[10px] font-medium text-white truncate">
        {participant.name}
        {isLocal ? ' (You)' : ''}
      </div>
    </div>
  );
}

function PopOutFacesInner({
  onClose,
  participants,
  localPeerId,
  localStream,
  remoteCameraStreams,
}: Omit<PopOutFacesProps, 'isOpen'>) {
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [useFallback, setUseFallback] = useState(false);
  const pipWindowRef = useRef<Window | null>(null);

  const [pos, setPos] = useState({ x: 24, y: 84 });
  const dragStateRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;

    const openDocumentPip = async () => {
      const docPip = (window as unknown as { documentPictureInPicture?: DocumentPiPApi })
        .documentPictureInPicture;

      if (!docPip?.requestWindow) {
        setUseFallback(true);
        return;
      }

      try {
        const pipWin = await docPip.requestWindow({ width: 420, height: 300 });
        if (cancelled) {
          pipWin.close();
          return;
        }
        pipWindowRef.current = pipWin;

        Array.from(document.styleSheets).forEach((sheet) => {
          try {
            if (sheet.href) {
              const link = pipWin.document.createElement('link');
              link.rel = 'stylesheet';
              link.href = sheet.href;
              pipWin.document.head.appendChild(link);
            } else if (sheet.cssRules) {
              const style = pipWin.document.createElement('style');
              style.textContent = Array.from(sheet.cssRules)
                .map((r) => r.cssText)
                .join('\n');
              pipWin.document.head.appendChild(style);
            }
          } catch {
            // ignore cross-origin styleSheet access errors
          }
        });

        pipWin.document.body.style.margin = '0';
        pipWin.document.body.style.backgroundColor = '#09090b';
        pipWin.document.body.style.color = '#f4f4f5';
        pipWin.document.title = 'Watch Party Faces';

        const root = pipWin.document.createElement('div');
        pipWin.document.body.appendChild(root);
        setPipContainer(root);

        pipWin.addEventListener('pagehide', () => {
          pipWindowRef.current = null;
          setPipContainer(null);
          onClose();
        });
      } catch {
        if (!cancelled) {
          setUseFallback(true);
        }
      }
    };

    openDocumentPip();

    return () => {
      cancelled = true;
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
      pipWindowRef.current = null;
    };
  }, [onClose]);

  useEffect(() => {
    if (!useFallback) return;

    const onMove = (e: MouseEvent) => {
      if (!dragStateRef.current) return;
      const dx = e.clientX - dragStateRef.current.startX;
      const dy = e.clientY - dragStateRef.current.startY;
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - 320, dragStateRef.current.origX + dx)),
        y: Math.max(8, Math.min(window.innerHeight - 220, dragStateRef.current.origY + dy)),
      });
    };
    const onUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [useFallback]);

  const gridContent = (
    <div className="grid grid-cols-2 gap-2 p-2.5">
      {participants.slice(0, 6).map((p) => {
        const isLocal = p.id === localPeerId;
        const stream = isLocal ? localStream : remoteCameraStreams[p.id] ?? null;
        return <PipTile key={p.id} participant={p} stream={stream} isLocal={isLocal} />;
      })}
    </div>
  );

  if (pipContainer) {
    return createPortal(
      <div className="min-h-screen bg-[#09090b] text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2 text-xs font-semibold">
          <span className="flex items-center gap-1.5">
            <PictureInPicture2 className="h-3.5 w-3.5 text-violet-400" />
            Party Faces ({participants.length})
          </span>
          <span className="text-[10px] text-zinc-400">Always on top</span>
        </div>
        {gridContent}
      </div>,
      pipContainer,
    );
  }

  if (useFallback) {
    return (
      <div
        style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
        className="fixed z-50 w-[330px] overflow-hidden rounded-2xl border border-violet-500/40 bg-[#18181b]/95 shadow-2xl shadow-black/70 backdrop-blur-md"
      >
        <div
          onMouseDown={(e) => {
            dragStateRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: pos.x,
              origY: pos.y,
            };
          }}
          className="flex cursor-move items-center justify-between border-b border-[#27272a] bg-[#09090b] px-3 py-2 select-none"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Move className="h-3.5 w-3.5 text-violet-400" />
            <span>Pop-out Faces (Mini Window)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close floating faces"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {gridContent}
      </div>
    );
  }

  return null;
}

export function PopOutFaces(props: PopOutFacesProps) {
  if (!props.isOpen) return null;
  return (
    <PopOutFacesInner
      onClose={props.onClose}
      participants={props.participants}
      localPeerId={props.localPeerId}
      localStream={props.localStream}
      remoteCameraStreams={props.remoteCameraStreams}
    />
  );
}
