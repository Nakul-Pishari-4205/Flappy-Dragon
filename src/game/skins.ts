export type SkinId =
  | 'crimson'
  | 'emerald'
  | 'azure'
  | 'solar'
  | 'obsidian'
  | 'amethyst'
  | 'legendary';

export type CrestStyle =
  | 'classic'
  | 'royal'
  | 'frost'
  | 'spikes'
  | 'arcane'
  | 'legendary';

export type SkinRarity = 'Starter' | 'Rare' | 'Epic' | 'Legendary';

export interface DragonSkin {
  id: SkinId;
  name: string;
  subtitle: string;
  rarity: SkinRarity;
  unlockScore: number;
  crestStyle: CrestStyle;
  isCustom?: boolean;
  palette: {
    outline: string;
    body: string;
    bodyDark: string;
    belly: string;
    horn: string;
    wing: string;
    wingHighlight: string;
    eye: string;
    fireCore: string;
    fireMid: string;
    fireOuter: string;
    glow: string;
  };
}

export interface CustomDragonConfig {
  enabled: boolean;
  name: string;
  bodyColor: string;
  bellyColor: string;
  hornColor: string;
  wingColor: string;
  eyeColor: string;
  fireMidColor: string;
  fireOuterColor: string;
  crestStyle: CrestStyle;
}

export interface FirePreset {
  id: string;
  label: string;
  core: string;
  mid: string;
  outer: string;
}

export const FIRE_PRESETS: FirePreset[] = [
  { id: 'volcanic', label: 'Volcanic', core: '#FFFBEB', mid: '#FB923C', outer: '#EF4444' },
  { id: 'wildfire', label: 'Wildfire', core: '#F7FEE7', mid: '#4ADE80', outer: '#059669' },
  { id: 'plasma', label: 'Plasma', core: '#F0F9FF', mid: '#38BDF8', outer: '#2563EB' },
  { id: 'solar', label: 'Solar', core: '#FFFFFF', mid: '#FDE047', outer: '#EA580C' },
  { id: 'arcane', label: 'Arcane', core: '#FAF5FF', mid: '#E879F9', outer: '#7C3AED' },
  { id: 'celestial', label: 'Astral', core: '#FFFFFF', mid: '#38BDF8', outer: '#F59E0B' },
];

export const CREST_OPTIONS: Array<{ id: CrestStyle; label: string }> = [
  { id: 'classic', label: 'Classic Horns' },
  { id: 'royal', label: 'Royal Crown' },
  { id: 'frost', label: 'Frost Spire' },
  { id: 'spikes', label: 'Ash Spikes' },
  { id: 'arcane', label: 'Void Crest' },
  { id: 'legendary', label: 'Astral Halo' },
];

export const CUSTOM_DRAGON_STORAGE_KEY = 'flappy_dragon_custom_skin_v1';

export const DEFAULT_CUSTOM_DRAGON: CustomDragonConfig = {
  enabled: false,
  name: 'My Custom Drake',
  bodyColor: '#E11D48',
  bellyColor: '#FDE68A',
  hornColor: '#FEF9C3',
  wingColor: '#FB7185',
  eyeColor: '#38BDF8',
  fireMidColor: '#FB923C',
  fireOuterColor: '#EF4444',
  crestStyle: 'royal',
};

export const VALID_SKIN_IDS: readonly SkinId[] = [
  'crimson',
  'emerald',
  'azure',
  'solar',
  'obsidian',
  'amethyst',
  'legendary',
];

export const STARTER_SKINS: SkinId[] = ['crimson', 'emerald', 'azure'];

export const DRAGON_SKINS: DragonSkin[] = [
  {
    id: 'crimson',
    name: 'Crimson Drake',
    subtitle: 'Volcanic Ember Breath',
    rarity: 'Starter',
    unlockScore: 0,
    crestStyle: 'classic',
    palette: {
      outline: '#1A070A',
      body: '#DC2626',
      bodyDark: '#991B1B',
      belly: '#FCD34D',
      horn: '#FEF08A',
      wing: '#991B1B',
      wingHighlight: '#FB923C',
      eye: '#FEF08A',
      fireCore: '#FFFBEB',
      fireMid: '#FB923C',
      fireOuter: '#EF4444',
      glow: 'rgba(249, 115, 22, 0.5)',
    },
  },
  {
    id: 'emerald',
    name: 'Emerald Wyvern',
    subtitle: 'Jade Wildfire Jet',
    rarity: 'Starter',
    unlockScore: 0,
    crestStyle: 'classic',
    palette: {
      outline: '#042211',
      body: '#16A34A',
      bodyDark: '#166534',
      belly: '#D9F99D',
      horn: '#F7FEE7',
      wing: '#14532D',
      wingHighlight: '#4ADE80',
      eye: '#FDE047',
      fireCore: '#F7FEE7',
      fireMid: '#4ADE80',
      fireOuter: '#059669',
      glow: 'rgba(74, 222, 128, 0.5)',
    },
  },
  {
    id: 'azure',
    name: 'Azure Frostfang',
    subtitle: 'Blue Plasma Flame',
    rarity: 'Starter',
    unlockScore: 0,
    crestStyle: 'frost',
    palette: {
      outline: '#062033',
      body: '#0284C7',
      bodyDark: '#075985',
      belly: '#E0F2FE',
      horn: '#F0F9FF',
      wing: '#0369A1',
      wingHighlight: '#38BDF8',
      eye: '#FEF08A',
      fireCore: '#F0F9FF',
      fireMid: '#38BDF8',
      fireOuter: '#2563EB',
      glow: 'rgba(56, 189, 248, 0.5)',
    },
  },
  {
    id: 'solar',
    name: 'Solaris Aureate',
    subtitle: 'Sunburst Inferno',
    rarity: 'Rare',
    unlockScore: 10,
    crestStyle: 'royal',
    palette: {
      outline: '#3B1502',
      body: '#F59E0B',
      bodyDark: '#B45309',
      belly: '#FEF3C7',
      horn: '#FFFFFF',
      wing: '#D97706',
      wingHighlight: '#FDE047',
      eye: '#EF4444',
      fireCore: '#FFFFFF',
      fireMid: '#FDE047',
      fireOuter: '#EA580C',
      glow: 'rgba(253, 224, 71, 0.55)',
    },
  },
  {
    id: 'obsidian',
    name: 'Obsidian Ashwing',
    subtitle: 'Hellfire Cinder Stream',
    rarity: 'Rare',
    unlockScore: 25,
    crestStyle: 'spikes',
    palette: {
      outline: '#020617',
      body: '#334155',
      bodyDark: '#1E293B',
      belly: '#94A3B8',
      horn: '#F97316',
      wing: '#0F172A',
      wingHighlight: '#EF4444',
      eye: '#FB923C',
      fireCore: '#FFEDD5',
      fireMid: '#EF4444',
      fireOuter: '#991B1B',
      glow: 'rgba(239, 68, 68, 0.52)',
    },
  },
  {
    id: 'amethyst',
    name: 'Void Amethyst',
    subtitle: 'Arcane Starfire',
    rarity: 'Epic',
    unlockScore: 50,
    crestStyle: 'arcane',
    palette: {
      outline: '#17123B',
      body: '#9333EA',
      bodyDark: '#6B21A8',
      belly: '#F3E8FF',
      horn: '#FAE8FF',
      wing: '#581C87',
      wingHighlight: '#D946EF',
      eye: '#38BDF8',
      fireCore: '#FAF5FF',
      fireMid: '#E879F9',
      fireOuter: '#7C3AED',
      glow: 'rgba(217, 70, 239, 0.55)',
    },
  },
  {
    id: 'legendary',
    name: 'Celestial Sovereign',
    subtitle: 'Astral Crown & Starflare Breath',
    rarity: 'Legendary',
    unlockScore: 75,
    crestStyle: 'legendary',
    palette: {
      outline: '#140C2E',
      body: '#F59E0B',
      bodyDark: '#0EA5E9',
      belly: '#FEF9C3',
      horn: '#FFFBEB',
      wing: '#1D4ED8',
      wingHighlight: '#38BDF8',
      eye: '#67E8F9',
      fireCore: '#FFFFFF',
      fireMid: '#38BDF8',
      fireOuter: '#F59E0B',
      glow: 'rgba(56, 189, 248, 0.58)',
    },
  },
];

export function getSkinById(id: string): DragonSkin {
  return DRAGON_SKINS.find((s) => s.id === id) ?? DRAGON_SKINS[0];
}

export function getUnlockedSkinsForScore(
  bestScore: number,
  existing: SkinId[] = []
): SkinId[] {
  const set = new Set<SkinId>([...STARTER_SKINS, ...existing]);
  for (const skin of DRAGON_SKINS) {
    if (bestScore >= skin.unlockScore) {
      set.add(skin.id);
    }
  }
  return Array.from(set);
}

function normalizeHex(hex: string, fallback: string): string {
  const cleaned = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned.toUpperCase() : fallback;
}

function scaleHex(hex: string, factor: number): string {
  const safe = normalizeHex(hex, '#DC2626');
  const r = Math.min(255, Math.max(0, Math.round(parseInt(safe.slice(1, 3), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(safe.slice(3, 5), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(safe.slice(5, 7), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHex(hex, '#FB923C');
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function loadCustomDragonConfig(): CustomDragonConfig {
  try {
    const raw = localStorage.getItem(CUSTOM_DRAGON_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_DRAGON;
    const parsed = JSON.parse(raw) as Partial<CustomDragonConfig>;
    const validCrests: CrestStyle[] = [
      'classic',
      'royal',
      'frost',
      'spikes',
      'arcane',
      'legendary',
    ];
    return {
      enabled: Boolean(parsed.enabled),
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim().slice(0, 22)
          : DEFAULT_CUSTOM_DRAGON.name,
      bodyColor: normalizeHex(parsed.bodyColor ?? '', DEFAULT_CUSTOM_DRAGON.bodyColor),
      bellyColor: normalizeHex(parsed.bellyColor ?? '', DEFAULT_CUSTOM_DRAGON.bellyColor),
      hornColor: normalizeHex(parsed.hornColor ?? '', DEFAULT_CUSTOM_DRAGON.hornColor),
      wingColor: normalizeHex(parsed.wingColor ?? '', DEFAULT_CUSTOM_DRAGON.wingColor),
      eyeColor: normalizeHex(parsed.eyeColor ?? '', DEFAULT_CUSTOM_DRAGON.eyeColor),
      fireMidColor: normalizeHex(parsed.fireMidColor ?? '', DEFAULT_CUSTOM_DRAGON.fireMidColor),
      fireOuterColor: normalizeHex(
        parsed.fireOuterColor ?? '',
        DEFAULT_CUSTOM_DRAGON.fireOuterColor
      ),
      crestStyle: validCrests.includes(parsed.crestStyle as CrestStyle)
        ? (parsed.crestStyle as CrestStyle)
        : DEFAULT_CUSTOM_DRAGON.crestStyle,
    };
  } catch {
    return DEFAULT_CUSTOM_DRAGON;
  }
}

export function saveCustomDragonConfig(config: CustomDragonConfig): void {
  try {
    localStorage.setItem(CUSTOM_DRAGON_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function buildCustomDragonSkin(
  config: CustomDragonConfig,
  backingSkinId: SkinId
): DragonSkin {
  return {
    id: backingSkinId,
    name: config.name.trim() || 'Custom Dragon',
    subtitle: 'Player-Forged Custom Dragon',
    rarity: 'Epic',
    unlockScore: 0,
    crestStyle: config.crestStyle,
    isCustom: true,
    palette: {
      outline: scaleHex(config.bodyColor, 0.22),
      body: config.bodyColor,
      bodyDark: scaleHex(config.bodyColor, 0.68),
      belly: config.bellyColor,
      horn: config.hornColor,
      wing: scaleHex(config.wingColor, 0.65),
      wingHighlight: config.wingColor,
      eye: config.eyeColor,
      fireCore: '#FFFFFF',
      fireMid: config.fireMidColor,
      fireOuter: config.fireOuterColor,
      glow: hexToRgba(config.fireMidColor, 0.54),
    },
  };
}

// 24x17 fierce pixel-art dragon body (facing right)
// . = transparent, O = outline, B = body, D = bodyDark, L = belly,
// H = horn/ridge, E = eye, P = pupil, F = fang, M = mouth interior
const BODY_CLOSED: string[] = [
  '.............OO.........',
  '............OHHO.OO.....',
  '...........OHBBBOHHO....',
  '..........OOBBBBBBBBO...',
  '.........OOBBBBBBBBEPO..',
  '........OOHBBBBBBBBBOOO.',
  '.......OOBBBBBBBBBBBBBBO',
  '......OOHBBBBBBLLLLBBBBF',
  '....OOOBBBBBLLLLLLLMMMMO',
  '..OODBBBBBBLLLLLLLLOOOO.',
  '.OOD.OOBBBBLLLLLLOO.....',
  'OOH...OODDBBBLBBLO......',
  'O.....OOOODDDDDOO.......',
  '.........OO...OO........',
  '.........HH...HH........',
];

const BODY_OPEN: string[] = [
  '.............OO.........',
  '............OHHO.OO.....',
  '...........OHBBBOHHO....',
  '..........OOBBBBBBBBO...',
  '.........OOBBBBBBBBEPO..',
  '........OOHBBBBBBBBBOOO.',
  '.......OOBBBBBBBBBBBBBBO',
  '......OOHBBBBBBLLLLMMMMF',
  '....OOOBBBBBLLLLLLMMMMO.',
  '..OODBBBBBBLLLLLLLOOOBBF',
  '.OOD.OOBBBBLLLLLLOO.OOOO',
  'OOH...OODDBBBLBBLO......',
  'O.....OOOODDDDDOO.......',
  '.........OO...OO........',
  '.........HH...HH........',
];

// 4-frame wing cycle (0: High Up, 1: Mid-High, 2: Level Spread, 3: Deep Down)
const WING_FRAMES: Array<Array<[number, number, string]>> = [
  // Frame 0: High Upstroke
  [
    [5, 0, 'O'], [6, 0, 'O'], [7, 0, 'O'], [8, 0, 'O'],
    [4, 1, 'O'], [5, 1, 'V'], [6, 1, 'V'], [7, 1, 'W'], [8, 1, 'W'], [9, 1, 'O'],
    [4, 2, 'O'], [5, 2, 'V'], [6, 2, 'W'], [7, 2, 'W'], [8, 2, 'V'], [9, 2, 'O'],
    [5, 3, 'O'], [6, 3, 'W'], [7, 3, 'W'], [8, 3, 'W'], [9, 3, 'V'], [10, 3, 'O'],
    [6, 4, 'O'], [7, 4, 'V'], [8, 4, 'W'], [9, 4, 'W'], [10, 4, 'O'],
    [7, 5, 'O'], [8, 5, 'V'], [9, 5, 'O'],
    [8, 6, 'O'],
  ],
  // Frame 1: Glide Spread
  [
    [5, 3, 'O'], [6, 3, 'O'], [7, 3, 'O'], [8, 3, 'O'],
    [4, 4, 'O'], [5, 4, 'V'], [6, 4, 'V'], [7, 4, 'W'], [8, 4, 'W'], [9, 4, 'O'],
    [3, 5, 'O'], [4, 5, 'V'], [5, 5, 'W'], [6, 5, 'W'], [7, 5, 'V'], [8, 5, 'W'], [9, 5, 'O'],
    [4, 6, 'O'], [5, 6, 'W'], [6, 6, 'W'], [7, 6, 'V'], [8, 6, 'O'],
    [5, 7, 'O'], [6, 7, 'O'], [7, 7, 'O'],
  ],
  // Frame 2: Deep Downstroke
  [
    [7, 6, 'O'], [8, 6, 'V'], [9, 6, 'O'],
    [6, 7, 'O'], [7, 7, 'V'], [8, 7, 'W'], [9, 7, 'W'], [10, 7, 'O'],
    [5, 8, 'O'], [6, 8, 'V'], [7, 8, 'W'], [8, 8, 'W'], [9, 8, 'V'], [10, 8, 'O'],
    [4, 9, 'O'], [5, 9, 'V'], [6, 9, 'W'], [7, 9, 'W'], [8, 9, 'W'], [9, 9, 'O'],
    [4, 10, 'O'], [5, 10, 'W'], [6, 10, 'V'], [7, 10, 'W'], [8, 10, 'O'],
    [5, 11, 'O'], [6, 11, 'O'], [7, 11, 'O'],
  ],
  // Frame 3: Recovery Tuck
  [
    [6, 4, 'O'], [7, 4, 'O'], [8, 4, 'O'],
    [5, 5, 'O'], [6, 5, 'V'], [7, 5, 'W'], [8, 5, 'V'], [9, 5, 'O'],
    [5, 6, 'O'], [6, 6, 'W'], [7, 6, 'W'], [8, 6, 'W'], [9, 6, 'O'],
    [6, 7, 'O'], [7, 7, 'V'], [8, 7, 'O'],
  ],
];

export function drawDragonSprite(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  pixelSize: number,
  skin: DragonSkin,
  wingFrame: number,
  isBreathing: boolean,
  angleRad: number = 0,
  isDead: boolean = false,
  tailPhase: number = 0
): void {
  const rows = isBreathing ? BODY_OPEN : BODY_CLOSED;
  const cols = rows[0].length;
  const rowCount = rows.length;
  const width = cols * pixelSize;
  const height = rowCount * pixelSize;

  const colorMap: Record<string, string> = {
    O: skin.palette.outline,
    B: skin.palette.body,
    D: skin.palette.bodyDark,
    L: skin.palette.belly,
    H: skin.palette.horn,
    W: skin.palette.wing,
    V: skin.palette.wingHighlight,
    E: isDead ? '#94A3B8' : skin.palette.eye,
    P: isDead ? '#1E293B' : '#0F172A',
    F: '#FFFFFF',
    M: isBreathing ? skin.palette.fireMid : '#450A0A',
  };

  ctx.save();
  ctx.translate(Math.round(centerX), Math.round(centerY));
  if (angleRad !== 0) {
    ctx.rotate(angleRad);
  }

  const startX = -Math.floor(width / 2);
  const startY = -Math.floor(height / 2);

  // Dynamic articulated tail barb that swishes slightly
  const tailYShift = Math.round(Math.sin(tailPhase) * 1.2) * pixelSize;
  ctx.fillStyle = skin.palette.outline;
  ctx.fillRect(startX - 2 * pixelSize, startY + (10 * pixelSize) + tailYShift, 2 * pixelSize, 2 * pixelSize);
  ctx.fillStyle = skin.palette.horn;
  ctx.fillRect(startX - 3 * pixelSize, startY + (9 * pixelSize) + tailYShift, 2 * pixelSize, 2 * pixelSize);

  // Skin-specific crest / horn silhouettes
  if (skin.crestStyle === 'royal') {
    // Solaris golden crown crest
    ctx.fillStyle = skin.palette.horn;
    ctx.fillRect(startX + 14 * pixelSize, startY - pixelSize, pixelSize, pixelSize);
    ctx.fillRect(startX + 16 * pixelSize, startY, pixelSize, pixelSize);
  } else if (skin.crestStyle === 'frost') {
    // Azure crystal ice horn extension
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(startX + 11 * pixelSize, startY, pixelSize, pixelSize);
    ctx.fillRect(startX + 10 * pixelSize, startY - pixelSize, pixelSize, pixelSize);
  } else if (skin.crestStyle === 'spikes') {
    // Obsidian jagged neck spikes
    ctx.fillStyle = skin.palette.horn;
    ctx.fillRect(startX + 8 * pixelSize, startY + 4 * pixelSize, pixelSize, pixelSize);
    ctx.fillRect(startX + 6 * pixelSize, startY + 5 * pixelSize, pixelSize, pixelSize);
  } else if (skin.crestStyle === 'arcane') {
    // Amethyst twin void-horns & rune tail glow
    ctx.fillStyle = skin.palette.fireMid;
    ctx.fillRect(startX + 12 * pixelSize, startY - pixelSize, pixelSize, pixelSize);
    ctx.fillRect(startX - 4 * pixelSize, startY + (9 * pixelSize) + tailYShift, pixelSize, pixelSize);
  } else if (skin.crestStyle === 'legendary') {
    // Celestial Sovereign: 3-point crown + astral halo & twin starfire tail glints
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(startX + 13 * pixelSize, startY - pixelSize, pixelSize, pixelSize);
    ctx.fillRect(startX + 15 * pixelSize, startY - 2 * pixelSize, pixelSize, 2 * pixelSize);
    ctx.fillRect(startX + 17 * pixelSize, startY - pixelSize, pixelSize, pixelSize);
    // Floating astral halo above crown
    const haloLift = Math.round(Math.sin(tailPhase * 1.2) * 0.5) * pixelSize;
    ctx.fillStyle = skin.palette.fireMid;
    ctx.fillRect(startX + 12 * pixelSize, startY - 4 * pixelSize + haloLift, 5 * pixelSize, pixelSize);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(startX + 14 * pixelSize, startY - 4 * pixelSize + haloLift, pixelSize, pixelSize);
    // Starfire tail tip
    ctx.fillStyle = skin.palette.fireMid;
    ctx.fillRect(startX - 4 * pixelSize, startY + (8 * pixelSize) + tailYShift, pixelSize, pixelSize);
    ctx.fillRect(startX - 4 * pixelSize, startY + (10 * pixelSize) + tailYShift, pixelSize, pixelSize);
  }

  // Draw base body
  for (let r = 0; r < rowCount; r++) {
    const line = rows[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      const color = colorMap[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(
        startX + c * pixelSize,
        startY + r * pixelSize,
        pixelSize,
        pixelSize
      );
    }
  }

  // Eye specular glint
  if (!isDead) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(startX + 19 * pixelSize, startY + 4 * pixelSize, pixelSize * 0.6, pixelSize * 0.6);
  } else {
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(startX + 19 * pixelSize, startY + 4 * pixelSize, pixelSize, pixelSize);
  }

  // Draw 4-frame articulated wing overlay
  const safeFrame = Math.abs(wingFrame) % WING_FRAMES.length;
  const wingPixels = WING_FRAMES[safeFrame];
  for (const [c, r, ch] of wingPixels) {
    const color = colorMap[ch];
    if (!color) continue;
    ctx.fillStyle = color;
    ctx.fillRect(
      startX + c * pixelSize,
      startY + r * pixelSize,
      pixelSize,
      pixelSize
    );
  }

  ctx.restore();
}
