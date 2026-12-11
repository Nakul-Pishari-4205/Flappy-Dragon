export type MissionMetric =
  | 'burn_total'
  | 'gems_total'
  | 'score_total'
  | 'score_single'
  | 'runs_total';

export interface MissionReward {
  xp: number;
  multiplierFactor?: number;
  multiplierDurationMs?: number;
}

export interface DailyMissionDefinition {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  reward: MissionReward;
}

export interface DailyMissionProgress extends DailyMissionDefinition {
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export interface ActiveMultiplier {
  factor: number;
  expiresAt: number;
}

export interface MissionSystemState {
  dateKey: string;
  xp: number;
  missions: DailyMissionProgress[];
  activeMultiplier: ActiveMultiplier | null;
}

const STORAGE_KEY = 'flappy_dragon_missions_v1';

const COMBAT_MISSIONS: DailyMissionDefinition[] = [
  {
    id: 'burn_50',
    title: 'Inferno Trailblazer',
    description: 'Burn 50 obstacles',
    metric: 'burn_total',
    target: 50,
    reward: { xp: 350, multiplierFactor: 2, multiplierDurationMs: 10 * 60 * 1000 },
  },
  {
    id: 'burn_25',
    title: 'Cinder Sweeper',
    description: 'Burn 25 obstacles',
    metric: 'burn_total',
    target: 25,
    reward: { xp: 220, multiplierFactor: 2, multiplierDurationMs: 5 * 60 * 1000 },
  },
  {
    id: 'burn_15',
    title: 'Flame Ignition',
    description: 'Burn 15 obstacles',
    metric: 'burn_total',
    target: 15,
    reward: { xp: 150, multiplierFactor: 1.5, multiplierDurationMs: 5 * 60 * 1000 },
  },
];

const GEM_MISSIONS: DailyMissionDefinition[] = [
  {
    id: 'gems_10',
    title: 'Gem Seeker',
    description: 'Collect 10 gems',
    metric: 'gems_total',
    target: 10,
    reward: { xp: 160, multiplierFactor: 1.5, multiplierDurationMs: 5 * 60 * 1000 },
  },
  {
    id: 'gems_25',
    title: 'Crystal Hoarder',
    description: 'Collect 25 gems',
    metric: 'gems_total',
    target: 25,
    reward: { xp: 260, multiplierFactor: 2, multiplierDurationMs: 6 * 60 * 1000 },
  },
  {
    id: 'gems_40',
    title: 'Vault Keeper',
    description: 'Collect 40 gems',
    metric: 'gems_total',
    target: 40,
    reward: { xp: 340, multiplierFactor: 2, multiplierDurationMs: 10 * 60 * 1000 },
  },
];

const FLIGHT_MISSIONS: DailyMissionDefinition[] = [
  {
    id: 'score_single_20',
    title: 'Sky Ace',
    description: 'Reach 20 score in a single flight',
    metric: 'score_single',
    target: 20,
    reward: { xp: 200, multiplierFactor: 1.5, multiplierDurationMs: 5 * 60 * 1000 },
  },
  {
    id: 'score_total_80',
    title: 'Obsidian Marathon',
    description: 'Score 80 total points today',
    metric: 'score_total',
    target: 80,
    reward: { xp: 240, multiplierFactor: 2, multiplierDurationMs: 5 * 60 * 1000 },
  },
  {
    id: 'runs_5',
    title: 'Wing Endurance',
    description: 'Complete 5 flights today',
    metric: 'runs_total',
    target: 5,
    reward: { xp: 150 },
  },
];

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateDailyMissions(dateKey: string): DailyMissionProgress[] {
  const seed = hashDateKey(dateKey);
  const combat = COMBAT_MISSIONS[seed % COMBAT_MISSIONS.length];
  const gem = GEM_MISSIONS[(seed >> 2) % GEM_MISSIONS.length];
  const flight = FLIGHT_MISSIONS[(seed >> 4) % FLIGHT_MISSIONS.length];

  return [combat, gem, flight].map((def) => ({
    ...def,
    progress: 0,
    completed: false,
    claimed: false,
  }));
}

export function loadMissionState(): MissionSystemState {
  const today = getTodayDateKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        dateKey: today,
        xp: 0,
        missions: generateDailyMissions(today),
        activeMultiplier: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<MissionSystemState>;
    const xp = typeof parsed.xp === 'number' && parsed.xp > 0 ? Math.floor(parsed.xp) : 0;
    const now = Date.now();
    const activeMultiplier =
      parsed.activeMultiplier &&
      typeof parsed.activeMultiplier.factor === 'number' &&
      typeof parsed.activeMultiplier.expiresAt === 'number' &&
      parsed.activeMultiplier.expiresAt > now
        ? parsed.activeMultiplier
        : null;

    if (parsed.dateKey === today && Array.isArray(parsed.missions) && parsed.missions.length === 3) {
      return {
        dateKey: today,
        xp,
        missions: parsed.missions,
        activeMultiplier,
      };
    }

    return {
      dateKey: today,
      xp,
      missions: generateDailyMissions(today),
      activeMultiplier,
    };
  } catch {
    return {
      dateKey: today,
      xp: 0,
      missions: generateDailyMissions(today),
      activeMultiplier: null,
    };
  }
}

export function saveMissionState(state: MissionSystemState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function ensureCurrentDayMissions(state: MissionSystemState): MissionSystemState {
  const today = getTodayDateKey();
  const now = Date.now();
  const validMultiplier =
    state.activeMultiplier && state.activeMultiplier.expiresAt > now
      ? state.activeMultiplier
      : null;

  if (state.dateKey === today) {
    if (validMultiplier !== state.activeMultiplier) {
      return { ...state, activeMultiplier: validMultiplier };
    }
    return state;
  }

  return {
    dateKey: today,
    xp: state.xp,
    missions: generateDailyMissions(today),
    activeMultiplier: validMultiplier,
  };
}

export interface RunMissionUpdateResult {
  nextState: MissionSystemState;
  runXpEarned: number;
  newlyCompletedIds: string[];
}

export function applyRunToMissions(
  prevState: MissionSystemState,
  run: {
    score: number;
    gems: number;
    obstaclesBurned: number;
    speedMode?: 'classic' | 'turbo';
  }
): RunMissionUpdateResult {
  const base = ensureCurrentDayMissions(prevState);
  const baseXp = Math.max(
    5,
    run.score + run.obstaclesBurned * 3 + run.gems * 4
  );
  const runXpEarned =
    run.speedMode === 'turbo' ? Math.round(baseXp * 1.5) : baseXp;

  const newlyCompletedIds: string[] = [];

  const missions = base.missions.map((m) => {
    let nextProgress = m.progress;
    if (m.metric === 'burn_total') {
      nextProgress += run.obstaclesBurned;
    } else if (m.metric === 'gems_total') {
      nextProgress += run.gems;
    } else if (m.metric === 'score_total') {
      nextProgress += run.score;
    } else if (m.metric === 'score_single') {
      nextProgress = Math.max(m.progress, run.score);
    } else if (m.metric === 'runs_total') {
      nextProgress += 1;
    }

    const clamped = Math.min(m.target, nextProgress);
    const completed = clamped >= m.target;
    if (completed && !m.completed) {
      newlyCompletedIds.push(m.id);
    }

    return {
      ...m,
      progress: clamped,
      completed,
    };
  });

  const nextState: MissionSystemState = {
    ...base,
    xp: base.xp + runXpEarned,
    missions,
  };

  saveMissionState(nextState);
  return { nextState, runXpEarned, newlyCompletedIds };
}

export function claimMissionReward(
  prevState: MissionSystemState,
  missionId: string
): MissionSystemState {
  const base = ensureCurrentDayMissions(prevState);
  const targetMission = base.missions.find((m) => m.id === missionId);
  if (!targetMission || !targetMission.completed || targetMission.claimed) {
    return base;
  }

  const now = Date.now();
  let nextMultiplier = base.activeMultiplier;
  if (
    targetMission.reward.multiplierFactor &&
    targetMission.reward.multiplierDurationMs
  ) {
    const prevExpiry =
      nextMultiplier && nextMultiplier.expiresAt > now
        ? nextMultiplier.expiresAt
        : now;
    const prevFactor =
      nextMultiplier && nextMultiplier.expiresAt > now ? nextMultiplier.factor : 1;
    nextMultiplier = {
      factor: Math.max(prevFactor, targetMission.reward.multiplierFactor),
      expiresAt: prevExpiry + targetMission.reward.multiplierDurationMs,
    };
  }

  const nextState: MissionSystemState = {
    ...base,
    xp: base.xp + targetMission.reward.xp,
    activeMultiplier: nextMultiplier,
    missions: base.missions.map((m) =>
      m.id === missionId ? { ...m, claimed: true } : m
    ),
  };

  saveMissionState(nextState);
  return nextState;
}

export interface DragonRankInfo {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
}

const RANK_TITLES = [
  'Hatchling',
  'Sparkwing',
  'Emberclaw',
  'Flameborn',
  'Skyburner',
  'Cinderlord',
  'Inferno Drake',
  'Elder Wyrm',
  'Apex Dragon',
];

export function getDragonRankInfo(totalXp: number): DragonRankInfo {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  let req = 100;

  while (remaining >= req) {
    remaining -= req;
    level += 1;
    req = 100 + (level - 1) * 75;
  }

  const title = RANK_TITLES[Math.min(RANK_TITLES.length - 1, level - 1)];
  const progressPct = Math.min(100, Math.round((remaining / req) * 100));

  return {
    level,
    title,
    currentLevelXp: remaining,
    nextLevelXp: req,
    progressPct,
  };
}

export function formatRemainingTime(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getTimeUntilMidnightText(now = new Date()): string {
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const hours = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `${hours}h ${mins}m`;
}
