import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Flame, Gem, Home, Pause, Play, RotateCcw, Shield, Target, Trophy, Volume2, VolumeX, Zap } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  FlappyDragonEngine,
  GAME_HEIGHT,
  GAME_WIDTH,
  HudSnapshot,
  RunResult,
  SpeedMode,
} from './game/engine';
import { FlappyDragon3DEngine } from './game/engine3d';
import {
  buildCustomDragonSkin,
  CustomDragonConfig,
  DRAGON_SKINS,
  getSkinById,
  getUnlockedSkinsForScore,
  loadCustomDragonConfig,
  saveCustomDragonConfig,
  SkinId,
  STARTER_SKINS,
} from './game/skins';
import { soundEngine } from './game/sound';
import {
  LeaderboardEntry,
  loadOrCreatePlayerProfile,
  PlayerProfile,
  recordCompletedRun,
  sanitizeSkinId,
  subscribeToLeaderboard,
  updatePlayerSkinAndName,
} from './services/leaderboardService';
import {
  applyRunToMissions,
  claimMissionReward,
  ensureCurrentDayMissions,
  formatRemainingTime,
  getDragonRankInfo,
  loadMissionState,
  MissionSystemState,
  saveMissionState,
} from './game/missions';
import {
  evaluateTrophies,
  getTrophiesList,
  loadUnlockedTrophyIds,
  TrophyDefinition,
} from './game/trophies';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { MissionsPanel } from './components/MissionsPanel';
import { SkinsPanel } from './components/SkinsPanel';
import { DragonPreview } from './components/DragonPreview';

const LOCAL_BEST_KEY = 'flappy_dragon_local_best';
const LOCAL_SKIN_KEY = 'flappy_dragon_local_skin';
const LOCAL_BURNED_KEY = 'flappy_dragon_local_burned';
const LOCAL_GEMS_KEY = 'flappy_dragon_local_gems';
const LOCAL_SHIELD_SAVES_KEY = 'flappy_dragon_local_shield_saves';
const LOCAL_TURBO_BEST_KEY = 'flappy_dragon_local_turbo_best';
const LOCAL_SPEED_MODE_KEY = 'flappy_dragon_speed_mode';

function readLocalInt(key: string): number {
  try {
    const val = Number(localStorage.getItem(key) ?? '0');
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function readLocalSkin(): SkinId {
  try {
    return sanitizeSkinId(localStorage.getItem(LOCAL_SKIN_KEY) ?? undefined);
  } catch {
    return 'crimson';
  }
}

function readLocalSpeedMode(): SpeedMode {
  try {
    return localStorage.getItem(LOCAL_SPEED_MODE_KEY) === 'turbo' ? 'turbo' : 'classic';
  } catch {
    return 'classic';
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const homeAttractCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mount3dRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlappyDragonEngine | FlappyDragon3DEngine | null>(null);
  const homeAttractEngineRef = useRef<FlappyDragonEngine | null>(null);
  const viewportShakeRef = useRef<HTMLDivElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const activeFirePointerIdRef = useRef<number | null>(null);
  const gameOverAtRef = useRef<number>(0);

  const triggerCanvasShake = useCallback((kind: 'barrier' | 'crash') => {
    const el = viewportShakeRef.current;
    if (!el) return;
    el.classList.remove('canvas-shake-barrier', 'canvas-shake-crash');
    void el.offsetWidth;
    el.classList.add(kind === 'crash' ? 'canvas-shake-crash' : 'canvas-shake-barrier');
  }, []);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [localBestScore, setLocalBestScore] = useState<number>(() =>
    readLocalInt(LOCAL_BEST_KEY)
  );
  const [localTotalBurned, setLocalTotalBurned] = useState<number>(() =>
    readLocalInt(LOCAL_BURNED_KEY)
  );
  const [localTotalGems, setLocalTotalGems] = useState<number>(() =>
    readLocalInt(LOCAL_GEMS_KEY)
  );
  const [localShieldSaves, setLocalShieldSaves] = useState<number>(() =>
    readLocalInt(LOCAL_SHIELD_SAVES_KEY)
  );
  const [localTurboBest, setLocalTurboBest] = useState<number>(() =>
    readLocalInt(LOCAL_TURBO_BEST_KEY)
  );
  const [selectedSkinId, setSelectedSkinId] = useState<SkinId>(() => readLocalSkin());
  const [customDragonConfig, setCustomDragonConfig] = useState<CustomDragonConfig>(() =>
    loadCustomDragonConfig()
  );
  const [speedMode, setSpeedMode] = useState<SpeedMode>(() => readLocalSpeedMode());

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);

  const [activeView, setActiveView] = useState<'home' | 'play'>('home');
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'missions' | 'skins'>('leaderboard');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [sfxVolume, setSfxVolume] = useState<number>(() => soundEngine.getVolume());
  const [newlyUnlockedSkin, setNewlyUnlockedSkin] = useState<SkinId | null>(null);

  const [missionState, setMissionState] = useState<MissionSystemState>(() =>
    loadMissionState()
  );
  const [unlockedTrophyIds, setUnlockedTrophyIds] = useState<string[]>(() =>
    loadUnlockedTrophyIds()
  );
  const [newlyUnlockedTrophies, setNewlyUnlockedTrophies] = useState<TrophyDefinition[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastRunXp, setLastRunXp] = useState<number>(0);
  const [newlyCompletedMissions, setNewlyCompletedMissions] = useState<string[]>([]);

  const [hud, setHud] = useState<HudSnapshot>({
    status: 'READY',
    score: 0,
    gems: 0,
    obstaclesBurned: 0,
    fireEnergy: 100,
    burnStreak: 0,
    hasShield: false,
  });

  const bestScore = Math.max(localBestScore, profile?.bestScore ?? 0);
  const unlockedSkins = getUnlockedSkinsForScore(
    bestScore,
    profile?.unlockedSkins ?? STARTER_SKINS
  );
  const baseSkinId = unlockedSkins.includes(selectedSkinId) ? selectedSkinId : 'crimson';
  const activeSkin = customDragonConfig.enabled
    ? buildCustomDragonSkin(customDragonConfig, baseSkinId)
    : getSkinById(baseSkinId);

  const trophiesList = getTrophiesList(unlockedTrophyIds);
  const rankInfo = getDragonRankInfo(missionState.xp);
  const unclaimedMissionCount = missionState.missions.filter(
    (m) => m.completed && !m.claimed
  ).length;
  const multiplierRemainingMs = missionState.activeMultiplier
    ? Math.max(0, missionState.activeMultiplier.expiresAt - nowMs)
    : 0;
  const activeMultiplierFactor =
    multiplierRemainingMs > 0 && missionState.activeMultiplier
      ? missionState.activeMultiplier.factor
      : 1;

  // Keep refs fresh for engine callbacks
  const userRef = useRef<User | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  const localBestRef = useRef<number>(localBestScore);
  const localBurnedRef = useRef<number>(localTotalBurned);
  const localGemsRef = useRef<number>(localTotalGems);
  const localShieldSavesRef = useRef<number>(localShieldSaves);
  const localTurboBestRef = useRef<number>(localTurboBest);
  const unlockedTrophiesRef = useRef<string[]>(unlockedTrophyIds);
  const speedModeRef = useRef<SpeedMode>(speedMode);
  const missionStateRef = useRef<MissionSystemState>(missionState);
  const activeMultiplierRef = useRef<number>(activeMultiplierFactor);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    localBestRef.current = localBestScore;
  }, [localBestScore]);

  useEffect(() => {
    localBurnedRef.current = localTotalBurned;
  }, [localTotalBurned]);

  useEffect(() => {
    localGemsRef.current = localTotalGems;
  }, [localTotalGems]);

  useEffect(() => {
    localShieldSavesRef.current = localShieldSaves;
  }, [localShieldSaves]);

  useEffect(() => {
    localTurboBestRef.current = localTurboBest;
  }, [localTurboBest]);

  useEffect(() => {
    unlockedTrophiesRef.current = unlockedTrophyIds;
  }, [unlockedTrophyIds]);

  useEffect(() => {
    speedModeRef.current = speedMode;
    engineRef.current?.setSpeedMode(speedMode);
  }, [speedMode]);

  useEffect(() => {
    missionStateRef.current = missionState;
  }, [missionState]);

  useEffect(() => {
    activeMultiplierRef.current = activeMultiplierFactor;
    engineRef.current?.setScoreMultiplier(activeMultiplierFactor);
  }, [activeMultiplierFactor]);

  // Countdown timer for active temporary score multiplier & daily mission rollover
  useEffect(() => {
    const hasBoost = Boolean(
      missionState.activeMultiplier &&
        missionState.activeMultiplier.expiresAt > Date.now()
    );
    const intervalMs = hasBoost ? 1000 : 30000;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setMissionState((prev) => ensureCurrentDayMissions(prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [missionState.activeMultiplier]);

  // Subscribe to global leaderboard
  useEffect(() => {
    const unsubscribe = subscribeToLeaderboard(
      (entries) => {
        setLeaderboard(entries);
        setLeaderboardLoading(false);
      },
      () => {
        setLeaderboardLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const loaded = await loadOrCreatePlayerProfile(
            nextUser,
            localBestRef.current,
            readLocalSkin(),
            localBurnedRef.current
          );
          setProfile(loaded);
          setSelectedSkinId(loaded.selectedSkin);
          if (loaded.bestScore > localBestRef.current) {
            setLocalBestScore(loaded.bestScore);
            try {
              localStorage.setItem(LOCAL_BEST_KEY, String(loaded.bestScore));
            } catch {
              // ignore storage errors
            }
          }
        } catch (err) {
          console.error('Failed to load profile:', err);
        }
      } else {
        setProfile(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleRunComplete = useCallback(async (result: RunResult) => {
    gameOverAtRef.current = performance.now();

    const prevBest = Math.max(localBestRef.current, profileRef.current?.bestScore ?? 0);
    const prevUnlocked = getUnlockedSkinsForScore(
      prevBest,
      profileRef.current?.unlockedSkins ?? STARTER_SKINS
    );

    const nextBest = Math.max(prevBest, result.score);
    const nextBurned = localBurnedRef.current + result.obstaclesBurned;
    const nextGems = localGemsRef.current + result.gems;
    const nextShieldSaves = localShieldSavesRef.current + result.shieldSaves;
    const nextTurboBest =
      result.speedMode === 'turbo'
        ? Math.max(localTurboBestRef.current, result.score)
        : localTurboBestRef.current;

    if (result.score > localBestRef.current) {
      setLocalBestScore(result.score);
      try {
        localStorage.setItem(LOCAL_BEST_KEY, String(result.score));
      } catch {
        // ignore storage errors
      }
    }

    setLocalTotalBurned(nextBurned);
    try {
      localStorage.setItem(LOCAL_BURNED_KEY, String(nextBurned));
    } catch {
      // ignore storage errors
    }

    if (result.gems > 0) {
      setLocalTotalGems(nextGems);
      try {
        localStorage.setItem(LOCAL_GEMS_KEY, String(nextGems));
      } catch {
        // ignore storage errors
      }
    }

    if (result.shieldSaves > 0) {
      setLocalShieldSaves(nextShieldSaves);
      try {
        localStorage.setItem(LOCAL_SHIELD_SAVES_KEY, String(nextShieldSaves));
      } catch {
        // ignore storage errors
      }
    }

    if (nextTurboBest > localTurboBestRef.current) {
      setLocalTurboBest(nextTurboBest);
      try {
        localStorage.setItem(LOCAL_TURBO_BEST_KEY, String(nextTurboBest));
      } catch {
        // ignore storage errors
      }
    }

    // Update daily mission progress & evaluate trophies
    const missionUpdate = applyRunToMissions(missionStateRef.current, result);
    const trophyEval = evaluateTrophies(unlockedTrophiesRef.current, {
      bestScore: nextBest,
      totalBurned: Math.max(nextBurned, profileRef.current?.totalObstaclesBurned ?? 0),
      totalGems: nextGems,
      shieldSaves: nextShieldSaves,
      turboScore: nextTurboBest,
      maxBurnStreak: result.maxBurnStreak,
    });

    let finalMissionState = missionUpdate.nextState;
    if (trophyEval.bonusXp > 0) {
      finalMissionState = {
        ...finalMissionState,
        xp: finalMissionState.xp + trophyEval.bonusXp,
      };
      saveMissionState(finalMissionState);
    }

    missionStateRef.current = finalMissionState;
    unlockedTrophiesRef.current = trophyEval.unlockedIds;
    setUnlockedTrophyIds(trophyEval.unlockedIds);
    setNewlyUnlockedTrophies(trophyEval.newlyUnlocked);
    setMissionState(finalMissionState);
    setLastRunXp(missionUpdate.runXpEarned + trophyEval.bonusXp);
    setNewlyCompletedMissions(missionUpdate.newlyCompletedIds);

    // Check newly unlocked skin
    const nextUnlocked = getUnlockedSkinsForScore(nextBest, prevUnlocked);
    const unlockedNow = nextUnlocked.find((id) => !prevUnlocked.includes(id));
    if (unlockedNow) {
      setNewlyUnlockedSkin(unlockedNow);
      soundEngine.playUnlock();
    } else {
      setNewlyUnlockedSkin(null);
      if (missionUpdate.newlyCompletedIds.length > 0 || trophyEval.newlyUnlocked.length > 0) {
        soundEngine.playUnlock();
      }
    }

    const currentUser = userRef.current;
    const currentProfile = profileRef.current;
    if (currentUser && currentProfile) {
      try {
        const updated = await recordCompletedRun(
          currentUser,
          currentProfile,
          result.score,
          result.obstaclesBurned
        );
        setProfile(updated);
      } catch (err) {
        console.error('Failed to sync run to leaderboard:', err);
      }
    }
  }, []);

  // Live silent attract-mode flight preview on the Home Page
  useEffect(() => {
    if (activeView !== 'home') {
      homeAttractEngineRef.current = null;
      return;
    }

    const canvas = homeAttractCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const demoEngine = new FlappyDragonEngine(
      activeSkin,
      () => {},
      () => {}
    );
    demoEngine.setSpeedMode(speedModeRef.current);
    demoEngine.setAttractMode(true);
    homeAttractEngineRef.current = demoEngine;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const elapsedMs = now - lastTime;
      lastTime = now;
      const dtFrames = elapsedMs / 16.6667;

      demoEngine.update(dtFrames);
      demoEngine.render(ctx);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      homeAttractEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView]);

  // Initialize active 3D or 2D game engine only when in Play view
  useEffect(() => {
    if (activeView !== 'play') {
      engineRef.current = null;
      return;
    }

    if (renderMode === '3d') {
      const container = mount3dRef.current;
      if (!container) return;

      let engine3d: FlappyDragon3DEngine | null = null;
      try {
        engine3d = new FlappyDragon3DEngine(
          container,
          activeSkin,
          (snapshot) => setHud(snapshot),
          (result) => {
            void handleRunComplete(result);
          },
          triggerCanvasShake
        );
        engine3d.setScoreMultiplier(activeMultiplierRef.current);
        engine3d.setSpeedMode(speedModeRef.current);
        engineRef.current = engine3d;
      } catch (err) {
        console.warn('3D WebGL unavailable, falling back to 2D Pixel mode:', err);
        setRenderMode('2d');
        return;
      }

      return () => {
        engine3d?.dispose();
        engineRef.current = null;
      };
    }

    const engine2d = new FlappyDragonEngine(
      activeSkin,
      (snapshot) => setHud(snapshot),
      (result) => {
        void handleRunComplete(result);
      },
      triggerCanvasShake
    );
    engine2d.setScoreMultiplier(activeMultiplierRef.current);
    engine2d.setSpeedMode(speedModeRef.current);
    engineRef.current = engine2d;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const elapsedMs = now - lastTime;
      lastTime = now;
      const dtFrames = elapsedMs / 16.6667;

      engine2d.update(dtFrames);
      engine2d.render(ctx);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, renderMode, handleRunComplete]);

  // Sync skin and speed mode updates to live and attract-mode engines
  useEffect(() => {
    engineRef.current?.setSkin(activeSkin);
    homeAttractEngineRef.current?.setSkin(activeSkin);
  }, [activeSkin]);

  useEffect(() => {
    homeAttractEngineRef.current?.setSpeedMode(speedMode);
  }, [speedMode]);

  const handleFlapAction = useCallback(() => {
    soundEngine.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.status === 'GAME_OVER') {
      // Small 400ms grace period to prevent accidental instant restart on crash
      if (performance.now() - gameOverAtRef.current > 400) {
        setNewlyUnlockedSkin(null);
        engine.resetWorld('PLAYING');
        engine.startOrFlap();
      }
      return;
    }
    engine.startOrFlap();
  }, []);

  const handleFireStart = useCallback(() => {
    soundEngine.unlock();
    engineRef.current?.setFiring(true);
  }, []);

  const handleFireStop = useCallback(() => {
    activeFirePointerIdRef.current = null;
    engineRef.current?.setFiring(false);
  }, []);

  const handleRestart = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    const engine = engineRef.current;
    if (!engine) return;
    setNewlyUnlockedSkin(null);
    engine.resetWorld('PLAYING');
    engine.startOrFlap();
  }, []);

  const handleTogglePause = useCallback(() => {
    soundEngine.unlock();
    engineRef.current?.togglePause();
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
    if (!next) {
      soundEngine.unlock();
      soundEngine.playUiClick();
    }
  }, [muted]);

  const handleVolumeChange = useCallback((nextVol: number) => {
    soundEngine.setVolume(nextVol);
    setSfxVolume(soundEngine.getVolume());
    setMuted(soundEngine.isMuted());
    if (nextVol > 0) {
      soundEngine.unlock();
      soundEngine.playUiClick();
    }
  }, []);

  const navigateToTab = useCallback(
    (tab: 'leaderboard' | 'missions' | 'skins', scrollOnMobile = false) => {
      soundEngine.unlock();
      soundEngine.playTabSwitch();
      setActiveTab(tab);
      if (scrollOnMobile && typeof window !== 'undefined' && window.innerWidth < 1024) {
        window.requestAnimationFrame(() => {
          asideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    },
    []
  );

  const handleSelectRenderMode = useCallback((mode: '3d' | '2d') => {
    soundEngine.unlock();
    soundEngine.playTabSwitch();
    setRenderMode(mode);
  }, []);

  const handleGoHome = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playTabSwitch();
    activeFirePointerIdRef.current = null;
    engineRef.current?.setFiring(false);
    setNewlyUnlockedSkin(null);
    setNewlyUnlockedTrophies([]);
    setHud({
      status: 'READY',
      score: 0,
      gems: 0,
      obstaclesBurned: 0,
      fireEnergy: 100,
      burnStreak: 0,
      hasShield: false,
    });
    setActiveView('home');
  }, []);

  const handlePlayFromHome = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playTabSwitch();
    activeFirePointerIdRef.current = null;
    setNewlyUnlockedSkin(null);
    setNewlyUnlockedTrophies([]);
    setHud({
      status: 'READY',
      score: 0,
      gems: 0,
      obstaclesBurned: 0,
      fireEnergy: 100,
      burnStreak: 0,
      hasShield: false,
    });
    setActiveView('play');
  }, []);

  // Release fire on blur and pause active flight only when tab/screen is actually hidden
  useEffect(() => {
    if (activeView !== 'play') return;

    const handleWindowBlur = () => {
      activeFirePointerIdRef.current = null;
      engineRef.current?.setFiring(false);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        activeFirePointerIdRef.current = null;
        engineRef.current?.setFiring(false);
        engineRef.current?.pause();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [activeView]);

  // Global keyboard controls (active in Play view)
  useEffect(() => {
    if (activeView !== 'play') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (
        e.code === 'Space' ||
        e.code === 'KeyW' ||
        (e.code === 'ArrowUp' && engineRef.current?.status === 'PLAYING')
      ) {
        e.preventDefault();
        if (!e.repeat) {
          handleFlapAction();
        }
      } else if (
        e.code === 'KeyF' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'Enter'
      ) {
        e.preventDefault();
        if (!e.repeat) {
          handleFireStart();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) {
          handleTogglePause();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.code === 'KeyF' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'Enter'
      ) {
        handleFireStop();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeView, handleFlapAction, handleFireStart, handleFireStop, handleTogglePause]);

  const handleSignIn = async () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Could not sign in with Google. Please try again.');
      }
    }
  };

  const handleSignOut = async () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    await signOut(auth);
    setProfile(null);
  };

  const handleSelectSkin = async (skinId: SkinId) => {
    setSelectedSkinId(skinId);
    try {
      localStorage.setItem(LOCAL_SKIN_KEY, skinId);
    } catch {
      // ignore storage errors
    }
    if (user && profile) {
      try {
        const updated = await updatePlayerSkinAndName(user, profile, {
          selectedSkin: skinId,
        });
        setProfile(updated);
      } catch (err) {
        console.error('Failed to save skin choice:', err);
      }
    }
  };

  const handleUpdateName = async (newName: string) => {
    if (!user || !profile) return;
    const updated = await updatePlayerSkinAndName(user, profile, {
      displayName: newName,
    });
    setProfile(updated);
  };

  const handleUpdateCustomDragon = useCallback((nextConfig: CustomDragonConfig) => {
    setCustomDragonConfig(nextConfig);
    saveCustomDragonConfig(nextConfig);
  }, []);

  const handleSelectSpeedMode = useCallback((mode: SpeedMode) => {
    soundEngine.unlock();
    soundEngine.playTabSwitch();
    setSpeedMode(mode);
    try {
      localStorage.setItem(LOCAL_SPEED_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleClaimMission = useCallback((missionId: string) => {
    setMissionState((prev) => {
      const next = claimMissionReward(prev, missionId);
      missionStateRef.current = next;
      return next;
    });
    setNowMs(Date.now());
    setNewlyCompletedMissions((prev) => prev.filter((id) => id !== missionId));
    soundEngine.playUnlock();
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0B0F19] text-slate-100 flex flex-col">
      {/* Top Bar: 3-zone contract */}
      <header className="border-b border-slate-800/80 bg-[#0E1320]">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={handleGoHome}
            className="font-pixel text-sm sm:text-xl tracking-tight text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Flappy Dragon
          </button>

          {/* Zone 2: Clean single-line nav links */}
          <nav
            aria-label="Primary sections"
            className="flex items-center gap-3 sm:gap-5 lg:gap-6 text-xs sm:text-sm font-medium text-slate-400"
          >
            <button
              type="button"
              onClick={handleGoHome}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'home'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-100'
              }`}
            >
              <Home className="w-3.5 h-3.5 hidden sm:inline" />
              Home
            </button>
            <button
              type="button"
              onClick={handlePlayFromHome}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'play'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-100'
              }`}
            >
              Play Arena
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('leaderboard', true)}
              className={`hidden md:inline-block py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'leaderboard'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-100'
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('missions', true)}
              className={`hidden md:inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'missions'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-100'
              }`}
            >
              Missions
              {unclaimedMissionCount > 0 && (
                <span className="font-mono-nums text-xs font-bold text-emerald-400">
                  ({unclaimedMissionCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('skins', true)}
              className={`hidden md:inline-block py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'skins'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : 'hover:text-slate-100'
              }`}
            >
              Dragon Skins
            </button>
          </nav>

          {/* Zone 3: Sound Control & Primary Account Action */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="flex items-center gap-2 px-2 sm:px-2.5 py-1 rounded-lg border border-slate-800 bg-[#141C2E]">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                title={muted ? 'Unmute SFX' : 'Mute SFX'}
                className="min-w-[28px] min-h-[28px] flex items-center justify-center text-slate-300 hover:text-white transition-colors"
              >
                {muted || sfxVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-400" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={muted ? 0 : Math.round(sfxVolume * 100)}
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                aria-label="Sound effects volume"
                className="hidden sm:block w-16 accent-amber-500 cursor-pointer"
              />
            </div>

            {!authReady ? (
              <span className="text-xs text-slate-500 whitespace-nowrap">
                ...
              </span>
            ) : user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg border border-slate-700 bg-[#141C2E] text-xs font-semibold text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {authError && (
        <div className="max-w-[1320px] mx-auto w-full px-4 sm:px-6 pt-3">
          <div className="px-4 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200 flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-red-300 hover:text-white font-semibold whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Arcade Layout */}
      <main
        id="game-stage"
        className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-5 lg:py-7 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start"
      >
        {/* Left/Center Hero Column: Home Page OR Active Game Stage */}
        {activeView === 'home' ? (
          <section className="bg-[#141B2D] border border-slate-800 rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5 shadow-2xl min-w-0 lg:min-h-[580px]">
            {/* Live Interactive Attract-Mode Flight Viewport */}
            <div
              role="button"
              tabIndex={0}
              onClick={handlePlayFromHome}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handlePlayFromHome();
                }
              }}
              aria-label="Live Flappy Dragon preview — click to play"
              className="relative w-full aspect-[16/9] sm:aspect-[2/1] bg-[#090D1A] border border-slate-800 rounded-xl overflow-hidden cursor-pointer group"
            >
              <canvas
                ref={homeAttractCanvasRef}
                width={GAME_WIDTH}
                height={GAME_HEIGHT}
                className="w-full h-full object-cover block pixelated"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090D1A]/90 via-[#090D1A]/20 to-transparent flex flex-col justify-end p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h1 className="font-pixel text-xl sm:text-3xl text-amber-400 tracking-tight drop-shadow-[0_2px_0_#090D1A]">
                      FLAPPY DRAGON
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-200 max-w-md">
                      Soar past obsidian towers, incinerate cursed barriers, and
                      collect shimmering gems.
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Active Dragon:{' '}
                      <span className="font-semibold text-amber-300">
                        {activeSkin.name}
                      </span>
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-pixel text-xs sm:text-sm font-bold group-hover:bg-amber-400 transition-colors shadow-lg whitespace-nowrap self-start sm:self-end">
                    <Play className="w-4 h-4 fill-current" />
                    Tap to Play
                  </span>
                </div>
              </div>
            </div>

            {/* Primary Launch & Mode Controls */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePlayFromHome}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-amber-500 text-slate-950 font-pixel text-sm font-bold hover:bg-amber-400 active:translate-y-0.5 transition-all shadow-lg whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Now
              </button>

              <div className="flex items-center p-1 rounded-xl bg-[#0E1320] border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleSelectRenderMode('3d')}
                  className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    renderMode === '3d'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  3D Mode
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectRenderMode('2d')}
                  className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    renderMode === '2d'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  2D Pixel
                </button>
              </div>

              <div className="flex items-center p-1 rounded-xl bg-[#0E1320] border border-slate-800">
                <button
                  type="button"
                  onClick={() => handleSelectSpeedMode('classic')}
                  className={`min-h-[38px] px-3 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    speedMode === 'classic'
                      ? 'bg-slate-200 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Classic
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectSpeedMode('turbo')}
                  title="28% faster flight speed + 50% bonus XP"
                  className={`min-h-[38px] px-3 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    speedMode === 'turbo'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Turbo (+50% XP)
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigateToTab('missions', true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0E1320] text-xs font-semibold text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
              >
                <Target className="w-3.5 h-3.5 text-amber-400" />
                Daily Missions
                {unclaimedMissionCount > 0 && (
                  <span className="font-mono-nums text-emerald-400 font-bold">
                    ({unclaimedMissionCount} ready)
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigateToTab('skins', true)}
                className="min-h-[42px] px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0E1320] text-xs font-semibold text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
              >
                Customize Dragon
              </button>
            </div>

            {/* Dragon Rank & Active Score Multiplier Strip */}
            <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-200">
                    Rank Lv.<span className="font-mono-nums">{rankInfo.level}</span>{' '}
                    <span className="text-amber-400">{rankInfo.title}</span>
                  </span>
                  <span className="font-mono-nums text-[11px] text-emerald-400 font-semibold">
                    {rankInfo.currentLevelXp} / {rankInfo.nextLevelXp} XP
                  </span>
                </div>
                <div className="h-2 w-full bg-[#090D1A] border border-slate-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${rankInfo.progressPct}%` }}
                  />
                </div>
              </div>
              {activeMultiplierFactor > 1 && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-500/12 border border-amber-500/40 flex items-center gap-2 shrink-0">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-mono-nums text-xs font-bold text-amber-300">
                    {activeMultiplierFactor}x Score ·{' '}
                    {formatRemainingTime(multiplierRemainingMs)}
                  </span>
                </div>
              )}
            </div>

            {/* Lifetime Arcade Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-400">
                  Best Score
                </div>
                <div className="font-pixel text-xl text-amber-400 mt-1.5 tabular-nums">
                  {bestScore}
                </div>
              </div>
              <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                  <Gem className="w-3.5 h-3.5 text-sky-400" />
                  Total Gems
                </div>
                <div className="font-pixel text-xl text-sky-400 mt-1.5 tabular-nums">
                  {localTotalGems}
                </div>
              </div>
              <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  Burned
                </div>
                <div className="font-pixel text-xl text-orange-400 mt-1.5 tabular-nums">
                  {Math.max(localTotalBurned, profile?.totalObstaclesBurned ?? 0)}
                </div>
              </div>
              <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-400">
                  Skins Unlocked
                </div>
                <div className="font-pixel text-xl text-slate-100 mt-1.5 tabular-nums">
                  {unlockedSkins.length}/{DRAGON_SKINS.length}
                </div>
              </div>
            </div>

            {/* Flight & Collectible Gems Guide */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-4 space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Flight & Fire Controls
                </h2>
                <ul className="text-xs text-slate-400 space-y-1.5">
                  <li>
                    <span className="text-slate-200 font-semibold">Space / W / Tap / Click:</span>{' '}
                    Flap wings through tower gaps
                  </li>
                  <li>
                    <span className="text-slate-200 font-semibold">F / Shift / Hold Fire:</span>{' '}
                    Channel fire breath to destroy barriers &amp; imps
                  </li>
                  <li>
                    <span className="text-slate-200 font-semibold">P / Escape:</span>{' '}
                    Pause or resume mid-flight
                  </li>
                </ul>
              </div>

              <div className="bg-[#0E1320] border border-slate-800 rounded-xl p-4 space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Gem className="w-3.5 h-3.5 text-sky-400" />
                  Collectible Gems
                </h2>
                <ul className="text-xs text-slate-400 space-y-1.5">
                  <li className="flex items-center justify-between">
                    <span className="text-rose-400 font-semibold">Ruby Gem</span>
                    <span className="font-mono-nums text-slate-300">+2 Score · +1 Gem</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="text-sky-400 font-semibold">Sapphire Gem</span>
                    <span className="font-mono-nums text-slate-300">+3 Score · +1 Gem</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="text-cyan-200 font-semibold">Diamond Gem</span>
                    <span className="font-mono-nums text-slate-300">+5 Score · +2 Gems</span>
                  </li>
                </ul>
                <p className="text-[11px] text-slate-500 pt-0.5">
                  Gems restore +15% Fire Energy ·{' '}
                  <span className="text-sky-300 font-medium">
                    Arcane Shields absorb 1 fatal crash
                  </span>
                </p>
              </div>
            </div>

            <div className="bg-[#0E1320] border border-slate-800 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 text-slate-300">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                Trophies Unlocked:{' '}
                <strong className="font-mono-nums text-slate-100">
                  {unlockedTrophyIds.length}/{trophiesList.length}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => navigateToTab('missions', true)}
                className="min-h-[36px] px-2 text-amber-400 hover:text-amber-300 font-semibold whitespace-nowrap"
              >
                View Trophies
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <span>Created by Nakul Pishari</span>
              <span className="text-slate-500">
                Sign in with Google to post runs globally
              </span>
            </div>
          </section>
        ) : (
        <section className="flex flex-col gap-3.5 min-w-0">
          {/* Unobtrusive Arcade HUD Bar */}
          <div className="bg-[#141B2D] border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 sm:gap-5">
              <div>
                <div className="text-[11px] font-medium text-slate-400">
                  Score
                </div>
                <div className="font-pixel text-2xl text-amber-400 leading-none mt-1 tabular-nums">
                  {hud.score}
                </div>
              </div>

              <div className="h-8 w-px bg-slate-800" aria-hidden="true" />

              <div>
                <div className="text-[11px] font-medium text-slate-400">
                  Best
                </div>
                <div className="font-mono-nums text-lg font-bold text-slate-100 leading-none mt-1">
                  {bestScore}
                </div>
              </div>

              <div className="h-8 w-px bg-slate-800" aria-hidden="true" />

              <div>
                <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                  <Gem className="w-3 h-3 text-sky-400" />
                  Gems
                </div>
                <div className="font-mono-nums text-lg font-bold text-sky-400 leading-none mt-1">
                  {hud.gems}
                </div>
              </div>

              <div className="h-8 w-px bg-slate-800 hidden sm:block" aria-hidden="true" />

              <div className="hidden sm:block">
                <div className="text-[11px] font-medium text-slate-400">
                  Burned
                </div>
                <div className="font-mono-nums text-lg font-bold text-orange-400 leading-none mt-1">
                  {hud.obstaclesBurned}
                  {hud.burnStreak >= 2 && (
                    <span className="text-xs text-amber-300 ml-1.5">
                      {hud.burnStreak}x
                    </span>
                  )}
                </div>
              </div>

              {hud.hasShield && (
                <>
                  <div className="h-8 w-px bg-slate-800" aria-hidden="true" />
                  <div className="flex items-center gap-1.5 text-sky-300">
                    <Shield className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold whitespace-nowrap hidden sm:inline">
                      Shielded
                    </span>
                  </div>
                </>
              )}

              {activeMultiplierFactor > 1 && (
                <>
                  <div className="h-8 w-px bg-slate-800 hidden md:block" aria-hidden="true" />
                  <div className="hidden md:block">
                    <div className="text-[11px] font-medium text-amber-300 flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-400" />
                      Boost
                    </div>
                    <div className="font-mono-nums text-sm font-bold text-amber-400 leading-none mt-1.5">
                      {activeMultiplierFactor}x · {formatRemainingTime(multiplierRemainingMs)}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Fire Breath Meter & Audio/Pause/Home Controls */}
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="w-28 sm:w-40">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                    <Flame className="w-3.5 h-3.5 text-orange-400" />
                    Fire Breath
                  </span>
                  <span className="font-mono-nums text-slate-400">
                    {hud.fireEnergy}%
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#090D1A] border border-slate-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${hud.fireEnergy}%`,
                      backgroundColor:
                        hud.fireEnergy >= 18
                          ? activeSkin.palette.fireMid
                          : '#475569',
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center p-0.5 rounded-lg bg-[#0E1320] border border-slate-800 mr-0.5">
                  <button
                    type="button"
                    onClick={() => handleSelectRenderMode('3d')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                      renderMode === '3d'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectRenderMode('2d')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                      renderMode === '2d'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    2D
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleGoHome}
                  aria-label="Return to home page"
                  title="Home Page"
                  className="min-w-[38px] min-h-[38px] p-2 rounded-lg bg-[#0E1320] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors flex items-center justify-center"
                >
                  <Home className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  disabled={hud.status !== 'PLAYING' && hud.status !== 'PAUSED'}
                  aria-label={hud.status === 'PAUSED' ? 'Resume game' : 'Pause game'}
                  className="min-w-[38px] min-h-[38px] p-2 rounded-lg bg-[#0E1320] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-40 transition-colors flex items-center justify-center"
                >
                  {hud.status === 'PAUSED' ? (
                    <Play className="w-4 h-4" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                  className="min-w-[38px] min-h-[38px] p-2 rounded-lg bg-[#0E1320] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors flex items-center justify-center"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-slate-500" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-amber-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 3D WebGL / 2D Pixel Canvas Viewport */}
          <div
            ref={viewportShakeRef}
            onAnimationEnd={(e) => {
              if (e.currentTarget === e.target) {
                e.currentTarget.classList.remove('canvas-shake-barrier', 'canvas-shake-crash');
              }
            }}
            className={`relative bg-[#090D1A] border border-slate-800 rounded-xl overflow-hidden shadow-2xl w-full max-w-[780px] lg:max-w-none mx-auto ${
              hud.status === 'PLAYING' ? 'game-touch-surface' : 'touch-pan-y'
            }`}
          >
            {renderMode === '3d' ? (
              <div
                ref={mount3dRef}
                onPointerDown={(e) => {
                  if (e.button === 2) {
                    e.preventDefault();
                    handleFireStart();
                  } else {
                    handleFlapAction();
                  }
                }}
                onPointerUp={(e) => {
                  if (e.button === 2) {
                    handleFireStop();
                  }
                }}
                onPointerLeave={() => {
                  if (activeFirePointerIdRef.current === null) {
                    handleFireStop();
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                }}
                className={`w-full aspect-[3/2] cursor-pointer ${
                  hud.status === 'PLAYING' ? 'game-touch-surface' : 'touch-pan-y'
                }`}
              />
            ) : (
              <canvas
                ref={canvasRef}
                width={GAME_WIDTH}
                height={GAME_HEIGHT}
                onPointerDown={(e) => {
                  if (e.button === 2) {
                    e.preventDefault();
                    handleFireStart();
                  } else {
                    handleFlapAction();
                  }
                }}
                onPointerUp={(e) => {
                  if (e.button === 2) {
                    handleFireStop();
                  }
                }}
                onPointerLeave={() => {
                  if (activeFirePointerIdRef.current === null) {
                    handleFireStop();
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                }}
                className={`w-full h-auto aspect-[3/2] block pixelated cursor-pointer ${
                  hud.status === 'PLAYING' ? 'game-touch-surface' : 'touch-pan-y'
                }`}
              />
            )}

            {/* Ready / Title Overlay */}
            {hud.status === 'READY' && (
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-between p-4 sm:p-8 bg-gradient-to-b from-[#090D1A]/65 via-transparent to-[#090D1A]/80">
                <div className="text-center space-y-1.5 sm:space-y-2 mt-1">
                  <h1 className="font-pixel text-xl sm:text-4xl text-amber-400 drop-shadow-[0_3px_0_#090D1A]">
                    FLAPPY DRAGON
                  </h1>
                  <p className="text-[11px] sm:text-sm text-slate-200 max-w-md mx-auto">
                    Glide through obsidian towers, collect shimmering gems, and
                    incinerate cursed barriers with fire breath.
                  </p>
                </div>

                <div className="pointer-events-auto flex flex-col items-center gap-2.5 sm:gap-3 mb-1 sm:mb-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleFlapAction}
                      className="min-h-[44px] px-5 sm:px-6 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-pixel text-xs sm:text-sm font-bold hover:bg-amber-400 active:translate-y-0.5 transition-all shadow-lg whitespace-nowrap"
                    >
                      Start Flight
                    </button>
                    <button
                      type="button"
                      onClick={handleGoHome}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-700 bg-[#141B2D] text-slate-200 text-xs font-semibold hover:border-slate-500 transition-colors whitespace-nowrap"
                    >
                      <Home className="w-3.5 h-3.5" />
                      Home
                    </button>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 text-center">
                    Tap / Space to Flap · Hold Fire / F to Breathe Fire
                  </p>
                  <p className="text-[11px] text-slate-400 text-center">
                    Created by Nakul Pishari
                  </p>
                </div>
              </div>
            )}

            {/* Paused Overlay */}
            {hud.status === 'PAUSED' && (
              <div className="absolute inset-0 bg-[#090D1A]/75 flex flex-col items-center justify-center gap-4 p-6">
                <h2 className="font-pixel text-2xl sm:text-3xl text-slate-100">
                  PAUSED
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors whitespace-nowrap"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="px-5 py-2.5 rounded-lg border border-slate-700 bg-[#141B2D] text-slate-200 text-sm font-semibold hover:border-slate-500 transition-colors whitespace-nowrap"
                  >
                    Restart
                  </button>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg border border-slate-700 bg-[#141B2D] text-slate-200 text-sm font-semibold hover:border-slate-500 transition-colors whitespace-nowrap"
                  >
                    <Home className="w-4 h-4" />
                    Home
                  </button>
                </div>
                <p className="text-xs text-slate-400">
                  Created by Nakul Pishari
                </p>
              </div>
            )}

            {/* Game Over Overlay */}
            {hud.status === 'GAME_OVER' && (
              <div className="absolute inset-0 bg-[#090D1A]/85 overflow-y-auto flex items-start sm:items-center justify-center p-3 sm:p-4">
                <div className="w-full max-w-sm bg-[#141B2D] border border-slate-700 rounded-xl p-5 sm:p-6 space-y-4 shadow-2xl my-auto">
                  <div className="flex items-center justify-between">
                    <h2 className="font-pixel text-xl text-amber-400">
                      GAME OVER
                    </h2>
                    <span className="text-xs text-slate-400">
                      {activeSkin.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2 py-3 border-y border-slate-800 text-center">
                    <div>
                      <div className="text-[11px] text-slate-400">Score</div>
                      <div className="font-pixel text-lg text-slate-100 mt-1 tabular-nums">
                        {hud.score}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Best</div>
                      <div className="font-pixel text-lg text-amber-400 mt-1 tabular-nums">
                        {bestScore}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Gems</div>
                      <div className="font-pixel text-lg text-sky-400 mt-1 tabular-nums">
                        {hud.gems}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Burned</div>
                      <div className="font-pixel text-lg text-orange-400 mt-1 tabular-nums">
                        {hud.obstaclesBurned}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-[#0E1320] border border-slate-800">
                    <span className="text-slate-300">
                      Flight XP Earned:{' '}
                      <strong className="font-mono-nums text-emerald-400">
                        +{lastRunXp} XP
                      </strong>
                      {speedMode === 'turbo' && (
                        <span className="text-sky-400 font-semibold ml-1.5">
                          (Turbo)
                        </span>
                      )}
                    </span>
                    <span className="font-mono-nums text-slate-400">
                      Lv.{rankInfo.level} {rankInfo.title}
                    </span>
                  </div>

                  {newlyUnlockedTrophies.length > 0 && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/40 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300 truncate">
                        <Trophy className="w-3.5 h-3.5 shrink-0" />
                        Trophy: {newlyUnlockedTrophies[0].title}
                        {newlyUnlockedTrophies.length > 1
                          ? ` (+${newlyUnlockedTrophies.length - 1})`
                          : ''}
                      </span>
                      <span className="font-mono-nums text-emerald-400 font-bold shrink-0">
                        +{newlyUnlockedTrophies.reduce((acc, t) => acc + t.rewardXp, 0)} XP
                      </span>
                    </div>
                  )}

                  {unclaimedMissionCount > 0 && (
                    <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-emerald-300">
                          {newlyCompletedMissions.length > 0
                            ? 'Daily Mission Completed'
                            : 'Mission Reward Ready'}
                        </p>
                        <p className="text-[11px] text-slate-300">
                          Claim bonus XP &amp; score multipliers
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateToTab('missions', true)}
                        className="px-3 py-1.5 rounded-md bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        Missions ({unclaimedMissionCount})
                      </button>
                    </div>
                  )}

                  {newlyUnlockedSkin && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/40">
                      <DragonPreview
                        skin={getSkinById(newlyUnlockedSkin)}
                        size="sm"
                        animated={true}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-amber-300">
                          {newlyUnlockedSkin === 'legendary'
                            ? 'Legendary Dragon Unlocked!'
                            : 'New Dragon Unlocked'}
                        </p>
                        <p className="text-xs text-slate-300 truncate">
                          {getSkinById(newlyUnlockedSkin).name} is ready to equip
                        </p>
                      </div>
                    </div>
                  )}

                  {!user && hud.score > 0 && (
                    <p className="text-xs text-slate-400">
                      Sign in with Google to save your score of{' '}
                      <strong className="font-mono-nums text-slate-200">
                        {bestScore}
                      </strong>{' '}
                      to the global leaderboard.
                    </p>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={handleGoHome}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-700 bg-[#0E1320] text-slate-200 text-sm font-semibold hover:border-slate-500 transition-colors whitespace-nowrap"
                    >
                      <Home className="w-4 h-4" />
                      Home
                    </button>
                    {newlyUnlockedSkin && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playEquipSkin();
                          void handleSelectSkin(newlyUnlockedSkin);
                          navigateToTab('skins', true);
                        }}
                        className="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-amber-500/60 text-amber-300 text-sm font-semibold hover:bg-amber-500/10 transition-colors whitespace-nowrap"
                      >
                        Equip
                      </button>
                    )}
                  </div>

                  <p className="text-center text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                    Created by Nakul Pishari
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Arcade Action Controls (Multi-touch safe for mobile, tablet & desktop) */}
          <div className="grid grid-cols-2 gap-3 w-full max-w-[780px] lg:max-w-none mx-auto">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleFlapAction();
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="min-h-[54px] py-3.5 px-3 sm:px-4 rounded-xl bg-[#141B2D] border border-slate-700 hover:border-slate-500 active:bg-slate-800 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors game-touch-surface"
            >
              <span>Flap Wings</span>
              <span className="text-xs text-slate-400 font-mono-nums hidden sm:inline">
                [Space]
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                activeFirePointerIdRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore unsupported capture
                }
                handleFireStart();
              }}
              onPointerUp={(e) => {
                if (activeFirePointerIdRef.current === e.pointerId) {
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  handleFireStop();
                }
              }}
              onPointerCancel={(e) => {
                if (activeFirePointerIdRef.current === e.pointerId) {
                  handleFireStop();
                }
              }}
              onLostPointerCapture={(e) => {
                if (activeFirePointerIdRef.current === e.pointerId) {
                  handleFireStop();
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`min-h-[54px] py-3.5 px-3 sm:px-4 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 transition-colors game-touch-surface ${
                hud.status === 'PLAYING' && hud.fireEnergy < 18
                  ? 'bg-slate-800/40 border-slate-700 text-slate-400 opacity-65'
                  : 'bg-orange-600/20 border-orange-500/50 hover:bg-orange-600/30 active:bg-orange-600/40 text-orange-200'
              }`}
            >
              <Flame
                className={`w-4 h-4 shrink-0 ${
                  hud.status === 'PLAYING' && hud.fireEnergy < 18
                    ? 'text-slate-500'
                    : 'text-orange-400'
                }`}
              />
              <span className="truncate">Breathe Fire</span>
              <span className="text-xs text-orange-300/80 font-mono-nums hidden sm:inline">
                [Hold / F]
              </span>
            </button>
          </div>
        </section>
        )}

        {/* Right Column: Competitive Leaderboard, Daily Missions & Dragon Skins */}
        <aside
          ref={asideRef}
          className="bg-[#141B2D] border border-slate-800 rounded-xl overflow-hidden flex flex-col lg:h-[600px]"
        >
          <div className="p-2 border-b border-slate-800 bg-[#0E1320] grid grid-cols-3 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => navigateToTab('leaderboard')}
              className={`min-h-[40px] py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'leaderboard'
                  ? 'bg-[#1C253B] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('missions')}
              className={`min-h-[40px] py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'missions'
                  ? 'bg-[#1C253B] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Missions
              {unclaimedMissionCount > 0 && (
                <span className="font-mono-nums text-emerald-400 ml-1">
                  ({unclaimedMissionCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('skins')}
              className={`min-h-[40px] py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'skins'
                  ? 'bg-[#1C253B] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Skins ({unlockedSkins.length}/{DRAGON_SKINS.length})
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {activeTab === 'leaderboard' ? (
              <LeaderboardPanel
                entries={leaderboard}
                loading={leaderboardLoading}
                currentUid={user?.uid ?? null}
                profile={profile}
                localBestScore={bestScore}
                onSignIn={handleSignIn}
                onUpdateName={handleUpdateName}
              />
            ) : activeTab === 'missions' ? (
              <MissionsPanel
                missions={missionState.missions}
                trophies={trophiesList}
                rank={rankInfo}
                totalXp={missionState.xp}
                multiplierFactor={activeMultiplierFactor}
                multiplierRemainingMs={multiplierRemainingMs}
                onClaimMission={handleClaimMission}
              />
            ) : (
              <SkinsPanel
                selectedSkin={baseSkinId}
                unlockedSkins={unlockedSkins}
                bestScore={bestScore}
                customConfig={customDragonConfig}
                onSelectSkin={handleSelectSkin}
                onUpdateCustomConfig={handleUpdateCustomDragon}
              />
            )}
          </div>
        </aside>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#0E1320] py-3.5 px-4 text-center text-xs text-slate-400">
        Created by Nakul Pishari
      </footer>
    </div>
  );
}
