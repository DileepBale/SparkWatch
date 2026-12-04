'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SyncClockState } from '@/types/party';

export const INITIAL_SYNC_CLOCK: SyncClockState = {
  isPlaying: false,
  baseTimeSec: 0,
  updatedAtMs: 0,
  countdownActive: false,
  countdownValue: 0,
};

export function computeClockSeconds(clock: SyncClockState, nowMs: number): number {
  if (!clock.isPlaying) return Math.max(0, clock.baseTimeSec);
  const elapsed = Math.max(0, (nowMs - clock.updatedAtMs) / 1000);
  return Math.max(0, clock.baseTimeSec + elapsed);
}

interface UseSyncClockOptions {
  clock: SyncClockState;
  onClockChange: (nextClock: SyncClockState) => void;
}

export function useSyncClock({ clock, onClockChange }: UseSyncClockOptions) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [countdownNumber, setCountdownNumber] = useState<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!clock.isPlaying) return;

    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);

    return () => window.clearInterval(interval);
  }, [clock.isPlaying]);

  const displaySeconds = clock.isPlaying
    ? computeClockSeconds(clock, Math.max(nowMs, clock.updatedAtMs))
    : Math.max(0, clock.baseTimeSec);

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearCountdownTimer();
  }, [clearCountdownTimer]);

  const runLocalCountdownOverlay = useCallback(
    (onComplete?: () => void) => {
      clearCountdownTimer();
      let step = 3;
      setCountdownNumber(3);

      countdownTimerRef.current = window.setInterval(() => {
        step -= 1;
        if (step > 0) {
          setCountdownNumber(step);
        } else if (step === 0) {
          setCountdownNumber(0);
          if (onComplete) onComplete();
        } else {
          setCountdownNumber(null);
          clearCountdownTimer();
        }
      }, 900);
    },
    [clearCountdownTimer],
  );

  const playNow = useCallback(() => {
    const now = Date.now();
    const current = computeClockSeconds(clock, now);
    setNowMs(now);
    onClockChange({
      isPlaying: true,
      baseTimeSec: current,
      updatedAtMs: now,
      countdownActive: false,
      countdownValue: 0,
    });
  }, [clock, onClockChange]);

  const pauseNow = useCallback(() => {
    const now = Date.now();
    const current = computeClockSeconds(clock, now);
    setNowMs(now);
    onClockChange({
      isPlaying: false,
      baseTimeSec: current,
      updatedAtMs: now,
      countdownActive: false,
      countdownValue: 0,
    });
  }, [clock, onClockChange]);

  const setPartyTime = useCallback(
    (seconds: number, keepPlaying?: boolean) => {
      const now = Date.now();
      const safe = Math.max(0, seconds);
      const nextPlaying = keepPlaying ?? clock.isPlaying;
      setNowMs(now);
      onClockChange({
        isPlaying: nextPlaying,
        baseTimeSec: safe,
        updatedAtMs: now,
        countdownActive: false,
        countdownValue: 0,
      });
    },
    [clock.isPlaying, onClockChange],
  );

  return {
    displaySeconds,
    countdownNumber,
    runLocalCountdownOverlay,
    playNow,
    pauseNow,
    setPartyTime,
  };
}
