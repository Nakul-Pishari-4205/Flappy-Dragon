import { useState } from 'react';
import { Check, Pencil, Trophy } from 'lucide-react';
import { getSkinById } from '../game/skins';
import { soundEngine } from '../game/sound';
import { LeaderboardEntry, PlayerProfile } from '../services/leaderboardService';
import { DragonPreview } from './DragonPreview';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  currentUid: string | null;
  profile: PlayerProfile | null;
  localBestScore: number;
  onSignIn: () => void;
  onUpdateName: (newName: string) => Promise<void>;
}

export function LeaderboardPanel({
  entries,
  loading,
  currentUid,
  profile,
  localBestScore,
  onSignIn,
  onUpdateName,
}: LeaderboardPanelProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile?.displayName ?? '');
  const [savingName, setSavingName] = useState(false);

  const playerRankIndex = currentUid
    ? entries.findIndex((e) => e.uid === currentUid)
    : -1;

  const startEdit = () => {
    soundEngine.playUiClick();
    setNameDraft(profile?.displayName ?? 'DragonRider');
    setEditingName(true);
  };

  const submitName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim().slice(0, 24);
    if (!trimmed) return;
    setSavingName(true);
    try {
      await onUpdateName(trimmed);
      soundEngine.playUnlock();
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Player Standing Banner */}
      <div className="p-4 border-b border-slate-800/80 bg-[#111726]">
        {currentUid && profile ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              {editingName ? (
                <form
                  onSubmit={submitName}
                  className="flex items-center gap-2 flex-1 min-w-0"
                >
                  <input
                    type="text"
                    value={nameDraft}
                    maxLength={24}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Callsign"
                    aria-label="Player callsign"
                    className="flex-1 min-w-0 bg-[#0B0F19] border border-slate-700 rounded-md px-2.5 py-1 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="min-w-[36px] min-h-[36px] p-1.5 rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors shrink-0 flex items-center justify-center"
                    aria-label="Save callsign"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-100 truncate">
                    {profile.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={startEdit}
                    className="min-w-[32px] min-h-[32px] p-1.5 text-slate-400 hover:text-amber-400 transition-colors shrink-0 flex items-center justify-center"
                    aria-label="Edit callsign"
                    title="Edit callsign"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <span className="font-mono-nums text-xs text-amber-400 font-semibold whitespace-nowrap shrink-0">
                {playerRankIndex >= 0 ? `Rank #${playerRankIndex + 1}` : 'Unranked'}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span>
                Best:{' '}
                <strong className="font-mono-nums text-slate-200">
                  {profile.bestScore}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Burned:{' '}
                <strong className="font-mono-nums text-slate-200">
                  {profile.totalObstaclesBurned}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Runs:{' '}
                <strong className="font-mono-nums text-slate-200">
                  {profile.gamesPlayed}
                </strong>
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-100">
                Compete Globally
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Local Best:{' '}
                <span className="font-mono-nums text-amber-400 font-semibold">
                  {localBestScore}
                </span>{' '}
                · Sign in to rank
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onSignIn();
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        )}
      </div>

      {/* Leaderboard List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-400">
            Loading rankings...
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Trophy className="w-7 h-7 text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-300">
              No scores posted yet
            </p>
            <p className="text-xs text-slate-500">
              Fly a run while signed in to claim the #1 throne.
            </p>
          </div>
        ) : (
          entries.map((entry, idx) => {
            const rank = idx + 1;
            const isMe = currentUid === entry.uid;
            const skin = getSkinById(entry.skinId);
            const rankColor =
              rank === 1
                ? 'text-amber-400'
                : rank === 2
                ? 'text-slate-200'
                : rank === 3
                ? 'text-orange-400'
                : 'text-slate-500';

            return (
              <div
                key={entry.uid}
                className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
                  isMe ? 'bg-amber-500/10' : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono-nums text-sm font-bold w-6 text-right shrink-0 ${rankColor}`}
                  >
                    {rank}
                  </span>
                  <DragonPreview skin={skin} size="sm" animated={false} />
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        isMe ? 'text-amber-300' : 'text-slate-100'
                      }`}
                    >
                      {entry.displayName}
                      {isMe ? ' (You)' : ''}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {skin.name} ·{' '}
                      <span className="font-mono-nums">
                        {entry.obstaclesBurned}
                      </span>{' '}
                      burned
                    </p>
                  </div>
                </div>
                <span className="font-mono-nums text-base font-bold text-slate-100 shrink-0">
                  {entry.bestScore}
                </span>
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-slate-800/80 bg-[#0E1320] text-center text-[11px] text-slate-500 shrink-0">
        Created by Nakul Pishari
      </div>
    </div>
  );
}
