import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  getUnlockedSkinsForScore,
  SkinId,
  STARTER_SKINS,
  VALID_SKIN_IDS,
} from '../game/skins';

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  bestScore: number;
  obstaclesBurned: number;
  skinId: SkinId;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  selectedSkin: SkinId;
  unlockedSkins: SkinId[];
  bestScore: number;
  gamesPlayed: number;
  totalObstaclesBurned: number;
}

export function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw ?? 'DragonRider').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'DragonRider';
  return cleaned.slice(0, 24);
}

export function sanitizeSkinId(skinId: string | undefined): SkinId {
  if (skinId && (VALID_SKIN_IDS as readonly string[]).includes(skinId)) {
    return skinId as SkinId;
  }
  return 'crimson';
}

export function sanitizeScore(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(999999, Math.floor(value));
}

export function subscribeToLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'leaderboard';
  const q = query(
    collection(db, path),
    where('bestScore', '>=', 0),
    orderBy('bestScore', 'desc'),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const entries: LeaderboardEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: sanitizeDisplayName(String(data.displayName ?? 'DragonRider')),
          bestScore: sanitizeScore(Number(data.bestScore ?? 0)),
          obstaclesBurned: sanitizeScore(Number(data.obstaclesBurned ?? 0)),
          skinId: sanitizeSkinId(String(data.skinId ?? 'crimson')),
        };
      });
      onData(entries);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function loadOrCreatePlayerProfile(
  user: User,
  localBestScore: number,
  localSelectedSkin: SkinId,
  localBurned: number
): Promise<PlayerProfile> {
  const path = `players/${user.uid}`;
  const playerRef = doc(db, 'players', user.uid);

  let snap;
  try {
    snap = await getDoc(playerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data();
    const serverBest = sanitizeScore(Number(data.bestScore ?? 0));
    const mergedBest = Math.max(serverBest, sanitizeScore(localBestScore));
    const serverSkins = Array.isArray(data.unlockedSkins)
      ? (data.unlockedSkins.filter((s) =>
          (VALID_SKIN_IDS as readonly string[]).includes(String(s))
        ) as SkinId[])
      : [...STARTER_SKINS];
    const unlockedSkins = getUnlockedSkinsForScore(mergedBest, serverSkins);
    const serverSelected = sanitizeSkinId(String(data.selectedSkin ?? localSelectedSkin));
    const selectedSkin = unlockedSkins.includes(serverSelected)
      ? serverSelected
      : unlockedSkins[0];

    const profile: PlayerProfile = {
      uid: user.uid,
      displayName: sanitizeDisplayName(String(data.displayName ?? user.displayName)),
      selectedSkin,
      unlockedSkins,
      bestScore: mergedBest,
      gamesPlayed: sanitizeScore(Number(data.gamesPlayed ?? 0)),
      totalObstaclesBurned: Math.max(
        sanitizeScore(Number(data.totalObstaclesBurned ?? 0)),
        sanitizeScore(localBurned)
      ),
    };

    // Sync local improvements to cloud if local score beat server score
    if (mergedBest > serverBest) {
      try {
        await updateDoc(playerRef, {
          bestScore: profile.bestScore,
          unlockedSkins: profile.unlockedSkins,
          totalObstaclesBurned: profile.totalObstaclesBurned,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      await syncLeaderboardRecord(user.uid, {
        displayName: profile.displayName,
        bestScore: profile.bestScore,
        obstaclesBurned: profile.totalObstaclesBurned,
        skinId: profile.selectedSkin,
      });
    }

    return profile;
  }

  const initialBest = sanitizeScore(localBestScore);
  const initialSkins = getUnlockedSkinsForScore(initialBest);
  const safeSelected = initialSkins.includes(localSelectedSkin)
    ? localSelectedSkin
    : 'crimson';

  const newProfile: PlayerProfile = {
    uid: user.uid,
    displayName: sanitizeDisplayName(user.displayName),
    selectedSkin: safeSelected,
    unlockedSkins: initialSkins,
    bestScore: initialBest,
    gamesPlayed: initialBest > 0 ? 1 : 0,
    totalObstaclesBurned: sanitizeScore(localBurned),
  };

  try {
    await setDoc(playerRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  if (initialBest > 0) {
    await syncLeaderboardRecord(user.uid, {
      displayName: newProfile.displayName,
      bestScore: newProfile.bestScore,
      obstaclesBurned: newProfile.totalObstaclesBurned,
      skinId: newProfile.selectedSkin,
    });
  }

  return newProfile;
}

export async function recordCompletedRun(
  user: User,
  currentProfile: PlayerProfile,
  runScore: number,
  runBurned: number
): Promise<PlayerProfile> {
  const safeScore = sanitizeScore(runScore);
  const safeBurned = sanitizeScore(runBurned);
  const nextBest = Math.max(currentProfile.bestScore, safeScore);
  const nextGames = sanitizeScore(currentProfile.gamesPlayed + 1);
  const nextTotalBurned = sanitizeScore(
    currentProfile.totalObstaclesBurned + safeBurned
  );
  const nextUnlocked = getUnlockedSkinsForScore(
    nextBest,
    currentProfile.unlockedSkins
  );

  const playerPath = `players/${user.uid}`;
  try {
    await updateDoc(doc(db, 'players', user.uid), {
      bestScore: nextBest,
      gamesPlayed: nextGames,
      totalObstaclesBurned: nextTotalBurned,
      unlockedSkins: nextUnlocked,
      selectedSkin: currentProfile.selectedSkin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, playerPath);
  }

  if (nextBest > 0) {
    await syncLeaderboardRecord(user.uid, {
      displayName: currentProfile.displayName,
      bestScore: nextBest,
      obstaclesBurned: nextTotalBurned,
      skinId: currentProfile.selectedSkin,
    });
  }

  return {
    ...currentProfile,
    bestScore: nextBest,
    gamesPlayed: nextGames,
    totalObstaclesBurned: nextTotalBurned,
    unlockedSkins: nextUnlocked,
  };
}

export async function updatePlayerSkinAndName(
  user: User,
  currentProfile: PlayerProfile,
  updates: { selectedSkin?: SkinId; displayName?: string }
): Promise<PlayerProfile> {
  const nextSkin = updates.selectedSkin
    ? sanitizeSkinId(updates.selectedSkin)
    : currentProfile.selectedSkin;
  const nextName = updates.displayName
    ? sanitizeDisplayName(updates.displayName)
    : currentProfile.displayName;

  if (!currentProfile.unlockedSkins.includes(nextSkin)) {
    return currentProfile;
  }

  const playerPath = `players/${user.uid}`;
  try {
    await updateDoc(doc(db, 'players', user.uid), {
      selectedSkin: nextSkin,
      displayName: nextName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, playerPath);
  }

  // Also update existing leaderboard entry if one exists
  const lbPath = `leaderboard/${user.uid}`;
  const lbRef = doc(db, 'leaderboard', user.uid);
  let lbSnap;
  try {
    lbSnap = await getDoc(lbRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, lbPath);
  }

  if (lbSnap.exists()) {
    try {
      await updateDoc(lbRef, {
        displayName: nextName,
        skinId: nextSkin,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, lbPath);
    }
  }

  return {
    ...currentProfile,
    selectedSkin: nextSkin,
    displayName: nextName,
  };
}

async function syncLeaderboardRecord(
  uid: string,
  payload: {
    displayName: string;
    bestScore: number;
    obstaclesBurned: number;
    skinId: SkinId;
  }
): Promise<void> {
  const path = `leaderboard/${uid}`;
  const ref = doc(db, 'leaderboard', uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        uid,
        displayName: sanitizeDisplayName(payload.displayName),
        bestScore: sanitizeScore(payload.bestScore),
        obstaclesBurned: sanitizeScore(payload.obstaclesBurned),
        skinId: sanitizeSkinId(payload.skinId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    const existingBest = sanitizeScore(Number(snap.data().bestScore ?? 0));
    const safeBest = Math.max(existingBest, sanitizeScore(payload.bestScore));
    try {
      await updateDoc(ref, {
        displayName: sanitizeDisplayName(payload.displayName),
        bestScore: safeBest,
        obstaclesBurned: sanitizeScore(payload.obstaclesBurned),
        skinId: sanitizeSkinId(payload.skinId),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}
