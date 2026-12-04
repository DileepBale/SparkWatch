'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Users,
  BarChart3,
  Send,
  Lock,
  Unlock,
  Shield,
  VolumeX,
  Volume2,
  UserX,
  CheckCircle2,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Eye,
  Plus,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import {
  CallItPrediction,
  ChatMessage,
  HostControlsState,
  Participant,
  Poll,
  SidebarTab,
} from '@/types/party';

interface SidebarTabsProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  messages: ChatMessage[];
  unreadChatCount: number;
  participants: Participant[];
  localPeerId: string;
  isHost: boolean;
  hostControls: HostControlsState;
  polls: Poll[];
  prediction: CallItPrediction | null;
  fileMismatchByPeerId?: Record<string, boolean>;
  onSendMessage: (text: string) => void;
  onUpdateHostControls: (next: HostControlsState) => void;
  onHostPeerAction: (peerId: string, action: 'mute' | 'unmute' | 'kick') => void;
  onCreatePoll: (question: string, options: string[]) => void;
  onVotePoll: (pollId: string, optionId: string) => void;
  onCreatePrediction: (question: string) => void;
  onSubmitGuess: (predictionId: string, guess: string) => void;
  onRevealPrediction: (predictionId: string) => void;
}

function SpoilerText({ text }: { text: string }) {
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({});
  const parts = text.split(/(\|\|[^|]+\|\|)/g);

  return (
    <span className="break-words">
      {parts.map((part, idx) => {
        if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
          const inner = part.slice(2, -2);
          const isRevealed = Boolean(revealedMap[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setRevealedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))}
              title={isRevealed ? 'Spoiler revealed' : 'Click to reveal spoiler'}
              className={`mx-0.5 inline rounded px-1.5 py-0.5 text-left transition cursor-pointer ${
                isRevealed
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'bg-zinc-700 text-transparent blur-[4px] select-none hover:bg-zinc-600'
              }`}
            >
              {inner}
            </button>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}

const QUICK_POLL_TEMPLATES = [
  { question: 'What next? 🍿', options: ['Next episode', 'Another movie', 'Call it a night'] },
  { question: 'Rate it ⭐', options: ['10/10 Masterpiece', 'Pretty good 👍', 'Meh 🤷', 'So bad it’s good'] },
  { question: 'Snacks? 🍕', options: ['Ordering pizza!', 'Popcorn refill', 'Good for now'] },
  { question: 'Keep going? 🌙', options: ['One more!', '15 min break', 'Sleep time'] },
];

export function SidebarTabs({
  activeTab,
  onTabChange,
  messages,
  unreadChatCount,
  participants,
  localPeerId,
  isHost,
  hostControls,
  polls,
  prediction,
  fileMismatchByPeerId = {},
  onSendMessage,
  onUpdateHostControls,
  onHostPeerAction,
  onCreatePoll,
  onVotePoll,
  onCreatePrediction,
  onSubmitGuess,
  onRevealPrediction,
}: SidebarTabsProps) {
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [showCustomPoll, setShowCustomPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('Yes, No, Maybe');

  const [predictionQuestion, setPredictionQuestion] = useState('');
  const [guessInput, setGuessInput] = useState('');

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setChatInput('');
  };

  const handleCreateCustomPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const q = pollQuestion.trim();
    const opts = pollOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (!q || opts.length < 2) return;
    onCreatePoll(q, opts);
    setPollQuestion('');
    setShowCustomPoll(false);
  };

  const handleCreatePrediction = (e: React.FormEvent) => {
    e.preventDefault();
    const q = predictionQuestion.trim();
    if (!q) return;
    onCreatePrediction(q);
    setPredictionQuestion('');
  };

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prediction || !guessInput.trim()) return;
    onSubmitGuess(prediction.id, guessInput.trim());
    setGuessInput('');
  };

  const myGuess = prediction ? prediction.guesses[localPeerId] : undefined;

  return (
    <div className="flex flex-1 min-h-0 flex-col rounded-xl border border-[#27272a] bg-[#09090b]">
      {/* Tab Header */}
      <div className="grid grid-cols-3 border-b border-[#27272a] p-1 gap-1">
        <button
          type="button"
          onClick={() => onTabChange('chat')}
          className={`relative flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
            activeTab === 'chat'
              ? 'bg-[#18181b] text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5 text-violet-400" />
          <span>Chat</span>
          {unreadChatCount > 0 && activeTab !== 'chat' && (
            <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
              {unreadChatCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onTabChange('people')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
            activeTab === 'people'
              ? 'bg-[#18181b] text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Users className="h-3.5 w-3.5 text-emerald-400" />
          <span>People ({participants.length})</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('games')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
            activeTab === 'games'
              ? 'bg-[#18181b] text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 text-rose-400" />
          <span>Polls</span>
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {/* CHAT TAB */}
        {activeTab === 'chat' && (
          <div className="flex h-full flex-col justify-between gap-2">
            <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  <p>No messages yet.</p>
                  <p className="mt-1 text-[11px]">
                    Tip: Wrap spoilers in <code className="text-zinc-300">||secret||</code>
                  </p>
                </div>
              ) : (
                messages.map((msg) =>
                  msg.isSystem ? (
                    <div
                      key={msg.id}
                      className="rounded-lg bg-zinc-900/70 px-2.5 py-1.5 text-center text-[11px] text-zinc-400"
                    >
                      {msg.text}
                    </div>
                  ) : (
                    <div key={msg.id} className="flex items-start gap-2 text-xs">
                      <span className="mt-0.5 text-base leading-none select-none">
                        {msg.senderAvatar}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-semibold text-zinc-200 truncate">
                            {msg.senderName}
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-0.5 text-zinc-300 leading-relaxed">
                          <SpoilerText text={msg.text} />
                        </p>
                      </div>
                    </div>
                  ),
                )
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Chat… (use ||spoiler|| to hide)"
                className="flex-1 rounded-xl border border-[#27272a] bg-[#18181b] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-600 text-white transition hover:bg-violet-500 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* PEOPLE & HOST CONTROLS TAB */}
        {activeTab === 'people' && (
          <div className="space-y-4">
            {isHost && (
              <div className="space-y-2 rounded-xl border border-violet-500/25 bg-violet-500/5 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-violet-300">
                  <Shield className="h-3.5 w-3.5" />
                  <span>Host Controls</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateHostControls({
                      ...hostControls,
                      onlyHostControlsPlayback: !hostControls.onlyHostControlsPlayback,
                    })
                  }
                  className="flex w-full items-center justify-between rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-2 text-xs text-zinc-200 cursor-pointer"
                >
                  <span>Only I control playback</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      hostControls.onlyHostControlsPlayback
                        ? 'bg-violet-600 text-white'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {hostControls.onlyHostControlsPlayback ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateHostControls({
                      ...hostControls,
                      isLocked: !hostControls.isLocked,
                    })
                  }
                  className="flex w-full items-center justify-between rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-2 text-xs text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    {hostControls.isLocked ? (
                      <Lock className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span>Lock party (no new guests)</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      hostControls.isLocked
                        ? 'bg-rose-600 text-white'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {hostControls.isLocked ? 'LOCKED' : 'OPEN'}
                  </span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              {participants.map((p) => {
                const isSelf = p.id === localPeerId;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#27272a] bg-[#18181b] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-lg">{p.avatar}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-white">
                            {p.name}
                            {isSelf ? ' (You)' : ''}
                          </span>
                          {p.isHost && (
                            <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold text-violet-300">
                              HOST
                            </span>
                          )}
                          {p.isReady && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          )}
                          {fileMismatchByPeerId[p.id] && (
                            <span
                              title="Mismatched file or duration"
                              className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300 border border-amber-500/30"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Mismatched file or duration
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-zinc-400 mt-0.5">
                          <span className="inline-flex items-center gap-0.5">
                            {p.camEnabled ? (
                              <Video className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <VideoOff className="h-3 w-3 text-zinc-500" />
                            )}
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            {p.micEnabled && !p.mutedByHost ? (
                              <Mic className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <MicOff className="h-3 w-3 text-rose-400" />
                            )}
                          </span>
                          {p.movieModeMic && <span className="text-amber-300">Movie-Mode</span>}
                        </div>
                      </div>
                    </div>

                    {isHost && !isSelf && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onHostPeerAction(p.id, p.mutedByHost ? 'unmute' : 'mute')
                          }
                          title={p.mutedByHost ? 'Allow guest mic' : 'Mute guest mic'}
                          className="rounded-lg border border-[#27272a] bg-[#09090b] p-1.5 text-zinc-300 hover:text-white cursor-pointer"
                        >
                          {p.mutedByHost ? (
                            <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <VolumeX className="h-3.5 w-3.5 text-amber-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onHostPeerAction(p.id, 'kick')}
                          title="Remove guest from party"
                          className="rounded-lg border border-[#27272a] bg-[#09090b] p-1.5 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* POLLS & "CALL IT" PREDICTIONS TAB */}
        {activeTab === 'games' && (
          <div className="space-y-5">
            {/* Quick Poll Templates */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Quick Polls
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomPoll((s) => !s)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-400 hover:text-violet-300 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Custom</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_POLL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.question}
                    type="button"
                    onClick={() => onCreatePoll(tpl.question, tpl.options)}
                    className="rounded-lg border border-[#27272a] bg-[#18181b] px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-200 transition hover:border-violet-500/40 hover:text-white cursor-pointer"
                  >
                    {tpl.question}
                  </button>
                ))}
              </div>

              {showCustomPoll && (
                <form
                  onSubmit={handleCreateCustomPoll}
                  className="space-y-2 rounded-xl border border-[#27272a] bg-[#18181b] p-2.5"
                >
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Poll question…"
                    className="w-full rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    placeholder="Comma-separated options"
                    className="w-full rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-violet-600 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer"
                  >
                    Launch Poll
                  </button>
                </form>
              )}
            </div>

            {/* Active Polls */}
            {polls.map((poll) => {
              const totalVotes = poll.options.reduce((sum, o) => sum + o.voterIds.length, 0);
              return (
                <div
                  key={poll.id}
                  className="space-y-2 rounded-xl border border-[#27272a] bg-[#18181b] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-xs font-bold text-white">{poll.question}</h5>
                    <span className="text-[10px] text-zinc-500">
                      {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {poll.options.map((opt) => {
                      const pct =
                        totalVotes > 0 ? Math.round((opt.voterIds.length / totalVotes) * 100) : 0;
                      const voted = opt.voterIds.includes(localPeerId);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onVotePoll(poll.id, opt.id)}
                          className={`relative w-full overflow-hidden rounded-lg border px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                            voted
                              ? 'border-violet-500 bg-violet-500/10 text-white'
                              : 'border-[#27272a] bg-[#09090b] text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-violet-600/20 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-2">
                            <span className="truncate font-medium">{opt.text}</span>
                            <span className="font-mono text-[10px] text-zinc-400">{pct}%</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* "Call It" Predictions */}
            <div className="space-y-2.5 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>&ldquo;Call it&rdquo; Predictions</span>
                </span>
              </div>

              {isHost && (
                <form onSubmit={handleCreatePrediction} className="flex gap-1.5">
                  <input
                    type="text"
                    value={predictionQuestion}
                    onChange={(e) => setPredictionQuestion(e.target.value)}
                    placeholder="Ask: Who's the culprit?"
                    className="flex-1 rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Ask
                  </button>
                </form>
              )}

              {prediction ? (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs font-semibold text-white">{prediction.question}</p>

                  {!prediction.revealed && !myGuess && (
                    <form onSubmit={handleGuessSubmit} className="flex gap-1.5">
                      <input
                        type="text"
                        value={guessInput}
                        onChange={(e) => setGuessInput(e.target.value)}
                        placeholder="Lock in your prediction…"
                        className="flex-1 rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer"
                      >
                        Lock
                      </button>
                    </form>
                  )}

                  {myGuess && !prediction.revealed && (
                    <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                      Locked in: <strong>{myGuess.guess}</strong> (hidden until host reveals)
                    </p>
                  )}

                  <div className="space-y-1">
                    {Object.values(prediction.guesses).map((g) => (
                      <div
                        key={g.peerId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex items-center gap-1.5 text-zinc-300">
                          <span>{g.peerAvatar}</span>
                          <span className="font-medium">{g.peerName}</span>
                        </span>
                        {prediction.revealed ? (
                          <span className="font-semibold text-rose-300">{g.guess}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                            <Lock className="h-3 w-3" />
                            Locked
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {isHost && !prediction.revealed && Object.keys(prediction.guesses).length > 0 && (
                    <button
                      type="button"
                      onClick={() => onRevealPrediction(prediction.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Reveal All</span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400">
                  {isHost
                    ? 'Pose a prediction question above before the twist!'
                    : 'Waiting for the host to start a prediction round.'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
