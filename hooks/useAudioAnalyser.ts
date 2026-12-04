'use client';

import { useEffect, useRef, useState } from 'react';

interface AudioAnalyserResult {
  isSpeaking: boolean;
  level: number; // 0 to 1
}

export function useAudioAnalyser(
  stream: MediaStream | null,
  enabled: boolean,
  threshold = 18,
): AudioAnalyserResult {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const lastSpokeRef = useRef<number>(0);

  const canAnalyze = Boolean(enabled && stream && stream.getAudioTracks().length > 0);

  useEffect(() => {
    if (!canAnalyze || !stream) {
      return;
    }

    const audioTracks = stream.getAudioTracks();
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextCtor) {
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;

    try {
      audioCtx = new AudioContextCtor();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const audioOnlyStream = new MediaStream(audioTracks);
      source = audioCtx.createMediaStreamSource(audioOnlyStream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (cancelled || !analyser) return;

        const hasLiveEnabledTrack = audioTracks.some(
          (track) => track.readyState === 'live' && track.enabled,
        );

        if (!hasLiveEnabledTrack) {
          setIsSpeaking(false);
          setLevel(0);
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        const voiceBins = Math.min(dataArray.length, 48);
        for (let i = 0; i < voiceBins; i += 1) {
          sum += dataArray[i];
        }
        const avg = voiceBins > 0 ? sum / voiceBins : 0;
        const normalized = Math.min(1, avg / 90);
        setLevel(normalized);

        const now = performance.now();
        if (avg >= threshold) {
          lastSpokeRef.current = now;
          setIsSpeaking(true);
        } else if (now - lastSpokeRef.current > 300) {
          setIsSpeaking(false);
        }

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    } catch {
      // ignore AudioContext initialization failures
    }

    return () => {
      cancelled = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      try {
        source?.disconnect();
        analyser?.disconnect();
      } catch {
        // ignore disconnect errors
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [canAnalyze, stream, threshold]);

  return {
    isSpeaking: canAnalyze ? isSpeaking : false,
    level: canAnalyze ? level : 0,
  };
}
