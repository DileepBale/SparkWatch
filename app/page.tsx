'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { LocalMediaPreferences, PartyRecapData, RecentRoom } from '@/types/party';
import {
  generateRoomCode,
  loadRecentRooms,
  readRoomCodeFromHash,
  saveRecentRoom,
} from '@/lib/partyUtils';
import { LandingPage } from '@/components/landing/LandingPage';
import { PreJoinModal } from '@/components/landing/PreJoinModal';
import { WatchPartyRoom } from '@/components/room/WatchPartyRoom';
import { PartyRecapModal } from '@/components/room/PartyRecapModal';

type AppView = 'landing' | 'prejoin' | 'room' | 'recap';

export default function HomePage() {
  const [view, setView] = useState<AppView>('landing');
  const [roomCode, setRoomCode] = useState<string>('');
  const [roomTitle, setRoomTitle] = useState<string>('Movie Night');
  const [isHost, setIsHost] = useState<boolean>(false);

  const [recentRoom, setRecentRoom] = useState<RecentRoom | null>(null);
  const [prefs, setPrefs] = useState<LocalMediaPreferences | null>(null);
  const [preJoinStream, setPreJoinStream] = useState<MediaStream | null>(null);
  const [recapData, setRecapData] = useState<PartyRecapData | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Load recent room + check #join=<room-code> on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const recents = loadRecentRooms();
      if (recents.length > 0) {
        setRecentRoom(recents[0]);
      }

      const hashCode = readRoomCodeFromHash();
      if (hashCode) {
        const matched = recents.find((r) => r.roomCode === hashCode);
        let tabIsHost = false;
        try {
          tabIsHost = window.sessionStorage.getItem('watchparty_host_room') === hashCode;
        } catch {
          tabIsHost = false;
        }
        setRoomCode(hashCode);
        setRoomTitle(tabIsHost ? matched?.roomTitle || 'Watch Party' : 'Watch Party');
        setIsHost(tabIsHost);
        setView('prejoin');
      }
    }, 0);

    const handleHashChange = () => {
      const code = readRoomCodeFromHash();
      if (code && view === 'landing') {
        setRoomCode(code);
        setRoomTitle('Watch Party');
        setIsHost(false);
        setView('prejoin');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', handleHashChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartParty = useCallback((movieTitle: string) => {
    const newCode = generateRoomCode(6);
    const title = movieTitle || 'Movie Night';
    try {
      window.sessionStorage.setItem('watchparty_host_room', newCode);
    } catch {
      // ignore sessionStorage errors
    }
    setNoticeBanner(null);
    setRoomCode(newCode);
    setRoomTitle(title);
    setIsHost(true);
    setView('prejoin');
  }, []);

  const handleJoinParty = useCallback((code: string) => {
    const upper = code.toUpperCase();
    try {
      if (window.sessionStorage.getItem('watchparty_host_room') === upper) {
        window.sessionStorage.removeItem('watchparty_host_room');
      }
    } catch {
      // ignore
    }
    setNoticeBanner(null);
    setRoomCode(upper);
    setRoomTitle('Watch Party');
    setIsHost(false);
    setView('prejoin');
  }, []);

  const handleRejoinRecent = useCallback((room: RecentRoom) => {
    try {
      if (room.isHost) {
        window.sessionStorage.setItem('watchparty_host_room', room.roomCode);
      } else {
        window.sessionStorage.removeItem('watchparty_host_room');
      }
    } catch {
      // ignore
    }
    setNoticeBanner(null);
    setRoomCode(room.roomCode);
    setRoomTitle(room.roomTitle || 'Movie Night');
    setIsHost(room.isHost);
    setView('prejoin');
  }, []);

  const handleCompletePreJoin = useCallback(
    (selectedPrefs: LocalMediaPreferences, stream: MediaStream | null) => {
      setPrefs(selectedPrefs);
      setPreJoinStream(stream);
      window.history.replaceState(null, '', `/#join=${roomCode}`);
      const updated = saveRecentRoom({
        roomCode,
        roomTitle,
        lastJoinedAt: Date.now(),
        isHost,
      });
      if (updated.length > 0) {
        setRecentRoom(updated[0]);
      }
      setView('room');
    },
    [roomCode, roomTitle, isHost],
  );

  const handleCancelPreJoin = useCallback(() => {
    if (window.location.hash) {
      window.history.replaceState(null, '', '/');
    }
    setView('landing');
  }, []);

  const handleLeaveRoom = useCallback((recap: PartyRecapData) => {
    setPreJoinStream(null);
    setRecapData(recap);
    setView('recap');
  }, []);

  const handleKicked = useCallback((reason: string) => {
    setPreJoinStream(null);
    if (window.location.hash) {
      window.history.replaceState(null, '', '/');
    }
    setNoticeBanner(reason);
    setView('landing');
  }, []);

  const handleRejoinFromRecap = useCallback(() => {
    setRecapData(null);
    setView('prejoin');
  }, []);

  const handleGoHomeFromRecap = useCallback(() => {
    setRecapData(null);
    if (window.location.hash) {
      window.history.replaceState(null, '', '/');
    }
    setView('landing');
  }, []);

  if (view === 'room' && prefs) {
    return (
      <WatchPartyRoom
        key={`${roomCode}-${isHost ? 'host' : 'guest'}`}
        roomCode={roomCode}
        initialRoomTitle={roomTitle}
        isHost={isHost}
        prefs={prefs}
        initialStream={preJoinStream}
        onLeave={handleLeaveRoom}
        onKicked={handleKicked}
      />
    );
  }

  return (
    <>
      {noticeBanner && (
        <div className="fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-500/40 bg-[#18181b] px-4 py-2.5 text-xs font-medium text-rose-200 shadow-2xl">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{noticeBanner}</span>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="ml-2 rounded p-0.5 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <LandingPage
        recentRoom={recentRoom}
        onStartParty={handleStartParty}
        onJoinParty={handleJoinParty}
        onRejoinRecent={handleRejoinRecent}
      />

      {view === 'prejoin' && (
        <PreJoinModal
          roomCode={roomCode}
          roomTitle={roomTitle}
          isHost={isHost}
          initialPrefs={prefs ?? undefined}
          onCancel={handleCancelPreJoin}
          onJoin={handleCompletePreJoin}
        />
      )}

      {view === 'recap' && recapData && (
        <PartyRecapModal
          recap={recapData}
          onRejoin={handleRejoinFromRecap}
          onGoHome={handleGoHomeFromRecap}
        />
      )}
    </>
  );
}
