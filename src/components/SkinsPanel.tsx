import { useState } from 'react';
import { Crown, Lock, Palette, RotateCcw, Shuffle, SlidersHorizontal } from 'lucide-react';
import {
  buildCustomDragonSkin,
  CREST_OPTIONS,
  CrestStyle,
  CustomDragonConfig,
  DEFAULT_CUSTOM_DRAGON,
  DRAGON_SKINS,
  FIRE_PRESETS,
  SkinId,
} from '../game/skins';
import { soundEngine } from '../game/sound';
import { DragonPreview } from './DragonPreview';

interface SkinsPanelProps {
  selectedSkin: SkinId;
  unlockedSkins: SkinId[];
  bestScore: number;
  customConfig: CustomDragonConfig;
  onSelectSkin: (skinId: SkinId) => void;
  onUpdateCustomConfig: (next: CustomDragonConfig) => void;
}

const BODY_SWATCHES = [
  '#E11D48',
  '#EA580C',
  '#16A34A',
  '#0284C7',
  '#7C3AED',
  '#F59E0B',
  '#334155',
  '#EC4899',
];

export function SkinsPanel({
  selectedSkin,
  unlockedSkins,
  bestScore,
  customConfig,
  onSelectSkin,
  onUpdateCustomConfig,
}: SkinsPanelProps) {
  const [forgeOpen, setForgeOpen] = useState<boolean>(customConfig.enabled);
  const customSkin = buildCustomDragonSkin(customConfig, selectedSkin);

  const handleEquipPreset = (skinId: SkinId) => {
    soundEngine.playEquipSkin();
    if (customConfig.enabled) {
      onUpdateCustomConfig({ ...customConfig, enabled: false });
    }
    onSelectSkin(skinId);
  };

  const handleToggleCustom = () => {
    soundEngine.playEquipSkin();
    onUpdateCustomConfig({
      ...customConfig,
      enabled: !customConfig.enabled,
    });
  };

  const handleRandomizeCustom = () => {
    soundEngine.playUiClick();
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const fire = pick(FIRE_PRESETS);
    const bodyColor = pick(BODY_SWATCHES);
    const bellyColors = ['#FEF9C3', '#E0F2FE', '#D9F99D', '#F3E8FF', '#CBD5E1'];
    const hornColors = ['#FFFFFF', '#FEF08A', '#38BDF8', '#F97316', '#F472B6'];
    const wingColors = ['#FB923C', '#4ADE80', '#38BDF8', '#FDE047', '#E879F9', '#F43F5E'];
    const eyeColors = ['#FEF08A', '#67E8F9', '#EF4444', '#4ADE80', '#F472B6'];
    const crest = pick(CREST_OPTIONS).id;

    onUpdateCustomConfig({
      ...customConfig,
      enabled: true,
      bodyColor,
      bellyColor: pick(bellyColors),
      hornColor: pick(hornColors),
      wingColor: pick(wingColors),
      eyeColor: pick(eyeColors),
      fireMidColor: fire.mid,
      fireOuterColor: fire.outer,
      crestStyle: crest,
    });
    setForgeOpen(true);
  };

  const handleResetCustom = () => {
    soundEngine.playUiClick();
    onUpdateCustomConfig({
      ...DEFAULT_CUSTOM_DRAGON,
      enabled: true,
    });
  };

  return (
    <div className="p-4 space-y-3 overflow-y-auto h-full">
      <div className="flex items-center justify-between text-xs text-slate-400 pb-1">
        <span>
          Unlocked{' '}
          <strong className="font-mono-nums text-slate-200">
            {unlockedSkins.length}/{DRAGON_SKINS.length}
          </strong>
        </span>
        <span>
          Best Score{' '}
          <strong className="font-mono-nums text-amber-400">{bestScore}</strong>
        </span>
      </div>

      {/* Custom Dragon Forge */}
      <div
        className={`rounded-xl border transition-colors ${
          customConfig.enabled
            ? 'bg-sky-500/10 border-sky-400/60'
            : 'bg-[#111726] border-slate-800'
        }`}
      >
        <div className="p-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-16 h-12 rounded-lg bg-[#090D1A] border border-slate-800/80 flex items-center justify-center shrink-0">
              <DragonPreview skin={customSkin} size="md" animated={true} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <p className="text-sm font-semibold text-slate-100 truncate">
                  {customConfig.name || 'Custom Dragon'}
                </p>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                Custom Dragon Forge · 2D &amp; 3D
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setForgeOpen((v) => !v);
              }}
              aria-label="Toggle custom dragon editor"
              className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-700 bg-[#0E1320] text-slate-300 hover:text-white hover:border-slate-500 transition-colors flex items-center justify-center"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleCustom}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                customConfig.enabled
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-[#0E1320] border border-slate-700 text-slate-200 hover:border-sky-400/60'
              }`}
            >
              {customConfig.enabled ? 'Equipped' : 'Equip'}
            </button>
          </div>
        </div>

        {forgeOpen && (
          <div className="px-3 pb-3 pt-2.5 border-t border-slate-800/80 space-y-3">
            {/* Name & Quick Actions */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={22}
                value={customConfig.name}
                onChange={(e) =>
                  onUpdateCustomConfig({
                    ...customConfig,
                    enabled: true,
                    name: e.target.value,
                  })
                }
                placeholder="Dragon Name"
                aria-label="Custom dragon name"
                className="flex-1 min-w-0 min-h-[40px] bg-[#090D1A] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              />
              <button
                type="button"
                onClick={handleRandomizeCustom}
                title="Randomize Dragon Colors"
                aria-label="Randomize Dragon Colors"
                className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-700 bg-[#090D1A] text-slate-300 hover:text-amber-300 hover:border-slate-500 transition-colors shrink-0 flex items-center justify-center"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetCustom}
                title="Reset Custom Dragon"
                aria-label="Reset Custom Dragon"
                className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-700 bg-[#090D1A] text-slate-300 hover:text-white hover:border-slate-500 transition-colors shrink-0 flex items-center justify-center"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Body Color Swatches */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Body Quick Swatches</span>
                <span className="font-mono-nums text-slate-500">
                  {customConfig.bodyColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {BODY_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set body color ${hex}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateCustomConfig({
                        ...customConfig,
                        enabled: true,
                        bodyColor: hex,
                      });
                    }}
                    className={`w-7 h-7 rounded-md border transition-transform ${
                      customConfig.bodyColor.toUpperCase() === hex.toUpperCase()
                        ? 'border-white scale-110'
                        : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Individual Color Pickers */}
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  ['Body', 'bodyColor'],
                  ['Belly', 'bellyColor'],
                  ['Wing', 'wingColor'],
                  ['Horn', 'hornColor'],
                  ['Eye', 'eyeColor'],
                ] as Array<[string, keyof CustomDragonConfig]>
              ).map(([label, field]) => (
                <label
                  key={field}
                  className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-[#090D1A] border border-slate-800 cursor-pointer hover:border-slate-600"
                >
                  <input
                    type="color"
                    value={String(customConfig[field])}
                    onChange={(e) =>
                      onUpdateCustomConfig({
                        ...customConfig,
                        enabled: true,
                        [field]: e.target.value.toUpperCase(),
                      })
                    }
                    aria-label={`${label} color`}
                    className="w-6 h-5 bg-transparent border-0 p-0 cursor-pointer"
                  />
                  <span className="text-[10px] text-slate-400">{label}</span>
                </label>
              ))}
            </div>

            {/* Crest & Crown Style */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-slate-400 block">
                Crest &amp; Silhouette
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {CREST_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateCustomConfig({
                        ...customConfig,
                        enabled: true,
                        crestStyle: opt.id as CrestStyle,
                      });
                    }}
                    className={`min-h-[36px] px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors truncate ${
                      customConfig.crestStyle === opt.id
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#090D1A] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Fire Breath Palette */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-slate-400 block">
                Fire Breath Element
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {FIRE_PRESETS.map((preset) => {
                  const active =
                    customConfig.fireMidColor.toUpperCase() === preset.mid.toUpperCase() &&
                    customConfig.fireOuterColor.toUpperCase() === preset.outer.toUpperCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateCustomConfig({
                          ...customConfig,
                          enabled: true,
                          fireMidColor: preset.mid,
                          fireOuterColor: preset.outer,
                        });
                      }}
                      className={`min-h-[36px] px-2 py-1.5 rounded-md text-[11px] font-medium border flex items-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-[#090D1A] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: preset.mid }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 7 Preset Dragon Skins (including 7th Legendary Skin) */}
      <div className="grid grid-cols-1 gap-2.5">
        {DRAGON_SKINS.map((skin) => {
          const isUnlocked =
            unlockedSkins.includes(skin.id) || bestScore >= skin.unlockScore;
          const isSelected = !customConfig.enabled && selectedSkin === skin.id;
          const isLegendary = skin.rarity === 'Legendary';

          return (
            <button
              key={skin.id}
              type="button"
              disabled={!isUnlocked}
              onClick={() => isUnlocked && handleEquipPreset(skin.id)}
              className={`w-full text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                isSelected
                  ? isLegendary
                    ? 'bg-amber-500/18 border-amber-400'
                    : 'bg-amber-500/12 border-amber-500/70'
                  : isLegendary
                  ? 'bg-[#171B2F] border-amber-500/45 hover:border-amber-400/80'
                  : isUnlocked
                  ? 'bg-[#111726] border-slate-800 hover:border-slate-700'
                  : 'bg-[#0E1320] border-slate-800/60 opacity-75 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-16 h-12 rounded-lg bg-[#090D1A] border flex items-center justify-center shrink-0 ${
                    isLegendary ? 'border-amber-400/50' : 'border-slate-800/80'
                  }`}
                >
                  <DragonPreview
                    skin={skin}
                    size="md"
                    animated={isUnlocked || isLegendary}
                    locked={!isUnlocked}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {isLegendary && (
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <p
                      className={`text-sm font-semibold truncate ${
                        isLegendary ? 'text-amber-300' : 'text-slate-100'
                      }`}
                    >
                      {skin.name}
                    </p>
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {skin.subtitle}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span
                      className="w-3 h-2 rounded-xs"
                      style={{ backgroundColor: skin.palette.fireOuter }}
                      aria-hidden="true"
                    />
                    <span
                      className="w-3 h-2 rounded-xs"
                      style={{ backgroundColor: skin.palette.fireMid }}
                      aria-hidden="true"
                    />
                    <span
                      className="w-3 h-2 rounded-xs"
                      style={{ backgroundColor: skin.palette.fireCore }}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-[11px] ml-1 ${
                        isLegendary ? 'text-amber-400 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {skin.rarity} ·{' '}
                      {skin.unlockScore === 0
                        ? 'Starter'
                        : isUnlocked
                        ? 'Unlocked'
                        : `Score ${skin.unlockScore}`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {isSelected ? (
                  <span className="text-xs font-bold text-amber-400 whitespace-nowrap">
                    Equipped
                  </span>
                ) : isUnlocked ? (
                  <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
                    Equip
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500 whitespace-nowrap">
                    <Lock className="w-3.5 h-3.5" />
                    <span className="font-mono-nums">{skin.unlockScore}</span>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <p className="pt-2 border-t border-slate-800/80 text-center text-[11px] text-slate-500">
        Created by Nakul Pishari
      </p>
    </div>
  );
}
