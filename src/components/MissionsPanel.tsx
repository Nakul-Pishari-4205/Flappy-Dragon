import { Check, Flame, Gem, Sparkles, Target, Trophy, Zap } from 'lucide-react';
import {
  DailyMissionProgress,
  DragonRankInfo,
  formatRemainingTime,
  getTimeUntilMidnightText,
} from '../game/missions';
import { TrophyProgress } from '../game/trophies';

interface MissionsPanelProps {
  missions: DailyMissionProgress[];
  trophies: TrophyProgress[];
  rank: DragonRankInfo;
  totalXp: number;
  multiplierFactor: number;
  multiplierRemainingMs: number;
  onClaimMission: (missionId: string) => void;
}

export function MissionsPanel({
  missions,
  trophies,
  rank,
  totalXp,
  multiplierFactor,
  multiplierRemainingMs,
  onClaimMission,
}: MissionsPanelProps) {
  const resetText = getTimeUntilMidnightText();
  const isBoostActive = multiplierFactor > 1 && multiplierRemainingMs > 0;

  return (
    <div className="flex flex-col h-full">
      {/* Dragon Rank & XP Header */}
      <div className="p-4 border-b border-slate-800/80 bg-[#111726] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-slate-400">
              Dragon Rank
            </p>
            <p className="text-sm font-bold text-slate-100 mt-0.5">
              Lv.<span className="font-mono-nums">{rank.level}</span>{' '}
              <span className="text-amber-400">{rank.title}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-slate-400">Total XP</p>
            <p className="font-mono-nums text-sm font-bold text-emerald-400 mt-0.5">
              {totalXp} XP
            </p>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>Next Level Progress</span>
            <span className="font-mono-nums text-slate-300">
              {rank.currentLevelXp} / {rank.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2 w-full bg-[#090D1A] border border-slate-800 rounded-sm overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${rank.progressPct}%` }}
            />
          </div>
        </div>

        {isBoostActive && (
          <div className="px-3 py-2 rounded-lg bg-amber-500/12 border border-amber-500/40 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              {multiplierFactor}x Score Multiplier Active
            </span>
            <span className="font-mono-nums text-xs font-bold text-amber-200">
              {formatRemainingTime(multiplierRemainingMs)}
            </span>
          </div>
        )}
      </div>

      {/* Daily Missions List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
            <Target className="w-3.5 h-3.5 text-amber-400" />
            Daily Missions
          </span>
          <span className="font-mono-nums text-[11px] text-slate-400">
            Resets in {resetText}
          </span>
        </div>

        {missions.map((mission) => {
          const pct = Math.min(
            100,
            Math.round((mission.progress / mission.target) * 100)
          );
          const canClaim = mission.completed && !mission.claimed;
          const Icon =
            mission.metric === 'burn_total'
              ? Flame
              : mission.metric === 'gems_total'
              ? Gem
              : Sparkles;
          const iconColor =
            mission.metric === 'burn_total'
              ? 'text-orange-400'
              : mission.metric === 'gems_total'
              ? 'text-sky-400'
              : 'text-amber-400';

          return (
            <div
              key={mission.id}
              className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                canClaim
                  ? 'bg-amber-500/10 border-amber-500/60'
                  : mission.claimed
                  ? 'bg-[#0E1320] border-slate-800/70 opacity-75'
                  : 'bg-[#111726] border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
                    <span className="truncate">{mission.description}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {mission.title}
                  </p>
                </div>
                <span className="font-mono-nums text-xs font-bold text-slate-200 shrink-0">
                  {mission.progress}/{mission.target}
                </span>
              </div>

              <div className="h-2 w-full bg-[#090D1A] border border-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: mission.claimed
                      ? '#10B981'
                      : canClaim
                      ? '#F59E0B'
                      : '#38BDF8',
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-mono-nums font-semibold text-emerald-400">
                    +{mission.reward.xp} XP
                  </span>
                  {mission.reward.multiplierFactor &&
                    mission.reward.multiplierDurationMs && (
                      <span className="font-mono-nums font-semibold text-amber-300">
                        · {mission.reward.multiplierFactor}x Score (
                        {Math.round(mission.reward.multiplierDurationMs / 60000)}m)
                      </span>
                    )}
                </div>

                {mission.claimed ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 whitespace-nowrap">
                    <Check className="w-3.5 h-3.5" />
                    Claimed
                  </span>
                ) : canClaim ? (
                  <button
                    type="button"
                    onClick={() => onClaimMission(mission.id)}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-md bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Claim
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                    In Progress
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {/* Persistent Dragon Trophies */}
        <div className="pt-2 space-y-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Dragon Trophies
            </span>
            <span className="font-mono-nums text-[11px] text-slate-400">
              {trophies.filter((t) => t.unlocked).length}/{trophies.length}
            </span>
          </div>

          <div className="space-y-1.5">
            {trophies.map((trophy) => (
              <div
                key={trophy.id}
                className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                  trophy.unlocked
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : 'bg-[#0E1320] border-slate-800/70 opacity-75'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    {trophy.title}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {trophy.description}
                  </p>
                </div>
                <span
                  className={`font-mono-nums text-[11px] font-semibold shrink-0 ${
                    trophy.unlocked ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {trophy.unlocked ? 'Earned' : `+${trophy.rewardXp} XP`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 border-t border-slate-800/80 bg-[#0E1320] text-center text-[11px] text-slate-500 shrink-0">
        Created by Nakul Pishari
      </div>
    </div>
  );
}
