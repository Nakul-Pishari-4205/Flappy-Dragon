export interface TrophyDefinition {
  id: string;
  title: string;
  description: string;
  rewardXp: number;
}

export interface TrophyProgress extends TrophyDefinition {
  unlocked: boolean;
}

export interface TrophySnapshotInput {
  bestScore: number;
  totalBurned: number;
  totalGems: number;
  shieldSaves: number;
  turboScore: number;
  maxBurnStreak: number;
}

const TROPHY_STORAGE_KEY = 'flappy_dragon_trophies_v1';

export const TROPHY_DEFINITIONS: TrophyDefinition[] = [
  {
    id: 'first_flight',
    title: 'Skyborne',
    description: 'Complete your first flight',
    rewardXp: 50,
  },
  {
    id: 'barrier_breaker',
    title: 'Pyromancer',
    description: 'Burn 25 obstacles total',
    rewardXp: 120,
  },
  {
    id: 'gem_hunter',
    title: 'Vault Seeker',
    description: 'Collect 25 gems total',
    rewardXp: 120,
  },
  {
    id: 'shield_savior',
    title: 'Arcane Survivor',
    description: 'Survive a crash with an Arcane Shield',
    rewardXp: 150,
  },
  {
    id: 'turbo_ace',
    title: 'Turbo Ace',
    description: 'Score 15+ in Turbo speed mode',
    rewardXp: 180,
  },
  {
    id: 'legendary_sovereign',
    title: 'Celestial Sovereign',
    description: 'Reach Score 75 to unlock the Legendary Skin',
    rewardXp: 300,
  },
];

export function loadUnlockedTrophyIds(): string[] {
  try {
    const raw = localStorage.getItem(TROPHY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveUnlockedTrophyIds(ids: string[]): void {
  try {
    localStorage.setItem(TROPHY_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

export function evaluateTrophies(
  existingUnlockedIds: string[],
  stats: TrophySnapshotInput
): {
  unlockedIds: string[];
  newlyUnlocked: TrophyDefinition[];
  bonusXp: number;
} {
  const set = new Set<string>(existingUnlockedIds);
  const newlyUnlocked: TrophyDefinition[] = [];
  let bonusXp = 0;

  const checks: Record<string, boolean> = {
    first_flight: stats.bestScore >= 0,
    barrier_breaker: stats.totalBurned >= 25,
    gem_hunter: stats.totalGems >= 25,
    shield_savior: stats.shieldSaves >= 1,
    turbo_ace: stats.turboScore >= 15,
    legendary_sovereign: stats.bestScore >= 75,
  };

  for (const def of TROPHY_DEFINITIONS) {
    if (!set.has(def.id) && checks[def.id]) {
      set.add(def.id);
      newlyUnlocked.push(def);
      bonusXp += def.rewardXp;
    }
  }

  const unlockedIds = Array.from(set);
  if (newlyUnlocked.length > 0) {
    saveUnlockedTrophyIds(unlockedIds);
  }
  return { unlockedIds, newlyUnlocked, bonusXp };
}

export function getTrophiesList(unlockedIds: string[]): TrophyProgress[] {
  const set = new Set(unlockedIds);
  return TROPHY_DEFINITIONS.map((def) => ({
    ...def,
    unlocked: set.has(def.id),
  }));
}
