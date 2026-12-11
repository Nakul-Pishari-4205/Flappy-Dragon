import { DragonSkin, drawDragonSprite } from './skins';
import { soundEngine } from './sound';

export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 320;
export const GROUND_HEIGHT = 36;
export const PLAYABLE_HEIGHT = GAME_HEIGHT - GROUND_HEIGHT;

export type GameStatus = 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type SpeedMode = 'classic' | 'turbo';

export interface HudSnapshot {
  status: GameStatus;
  score: number;
  gems: number;
  obstaclesBurned: number;
  fireEnergy: number; // 0..100
  burnStreak: number;
  hasShield: boolean;
}

export interface RunResult {
  score: number;
  gems: number;
  obstaclesBurned: number;
  shieldSaves: number;
  maxBurnStreak: number;
  speedMode: SpeedMode;
}

interface Pillar {
  x: number;
  width: number;
  gapY: number; // center of gap
  gapHeight: number;
  passed: boolean;
  hasBarrier: boolean;
  barrierIntact: boolean;
  barrierKind: 'ice' | 'timber';
}

interface ImpEnemy {
  x: number;
  baseY: number;
  y: number;
  phase: number;
  alive: boolean;
  wingTimer: number;
}

interface EmberOrb {
  x: number;
  baseY: number;
  y: number;
  phase: number;
  collected: boolean;
}

type GemKind = 'ruby' | 'sapphire' | 'diamond';

interface CollectibleGem {
  x: number;
  baseY: number;
  y: number;
  phase: number;
  kind: GemKind;
  collected: boolean;
}

interface ShieldPickup {
  x: number;
  baseY: number;
  y: number;
  phase: number;
  collected: boolean;
}

interface FireProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

type ParticleKind = 'spark' | 'smoke' | 'debris' | 'ember';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  height?: number;
  color: string;
  gravity: number;
  drag: number;
  kind: ParticleKind;
  rot?: number;
  vRot?: number;
  bounce?: boolean;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  speed: number;
}

export class FlappyDragonEngine {
  public status: GameStatus = 'READY';
  public score = 0;
  public gems = 0;
  public obstaclesBurned = 0;
  public fireEnergy = 100;
  public burnStreak = 0;
  public hasShield = false;

  private skin: DragonSkin;
  private attractMode = false;
  private scoreMultiplier = 1;
  private speedMode: SpeedMode = 'classic';
  private invulnerableTimer = 0;
  private shieldSaves = 0;
  private maxBurnStreak = 0;
  private dragonX = 112;
  private dragonY = PLAYABLE_HEIGHT * 0.46;
  private dragonVy = 0;
  private dragonAngle = 0;
  private wingTimer = 0;
  private wingFrame = 1;
  private tailPhase = 0;
  private breatheTimer = 0;
  private fireCooldown = 0;
  private isChannelingFire = false;
  private streakTimer = 0;
  private trailTimer = 0;

  private scrollOffset = 0;
  private bgOffsetFar = 0;
  private bgOffsetMid = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private flashAlpha = 0;

  private pillars: Pillar[] = [];
  private imps: ImpEnemy[] = [];
  private orbs: EmberOrb[] = [];
  private gemList: CollectibleGem[] = [];
  private shieldPickups: ShieldPickup[] = [];
  private fireballs: FireProjectile[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private popups: FloatingText[] = [];
  private stars: Star[] = [];
  private clouds: Cloud[] = [];

  private spawnDistanceAccum = 0;
  private pillarCount = 0;

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onGameOver: (result: RunResult) => void;
  private onImpact?: (kind: 'barrier' | 'crash') => void;

  constructor(
    initialSkin: DragonSkin,
    onHudUpdate: (hud: HudSnapshot) => void,
    onGameOver: (result: RunResult) => void,
    onImpact?: (kind: 'barrier' | 'crash') => void
  ) {
    this.skin = initialSkin;
    this.onHudUpdate = onHudUpdate;
    this.onGameOver = onGameOver;
    this.onImpact = onImpact;
    this.initAtmosphere();
    this.resetWorld('READY');
  }

  private initAtmosphere(): void {
    this.stars = Array.from({ length: 34 }, (_, i) => ({
      x: (i * 47 + 13) % GAME_WIDTH,
      y: (i * 29 + 11) % (PLAYABLE_HEIGHT * 0.62),
      size: i % 5 === 0 ? 2 : 1,
      phase: i * 0.7,
      speed: 0.04 + (i % 3) * 0.02,
    }));

    this.clouds = [
      { x: 40, y: 42, w: 54, speed: 0.18 },
      { x: 185, y: 26, w: 72, speed: 0.14 },
      { x: 340, y: 58, w: 60, speed: 0.22 },
      { x: 450, y: 34, w: 46, speed: 0.16 },
    ];
  }

  public setSkin(skin: DragonSkin): void {
    this.skin = skin;
  }

  public setAttractMode(enabled: boolean): void {
    this.attractMode = enabled;
    if (enabled) {
      this.resetWorld('PLAYING');
      this.dragonVy = -2.2;
    }
  }

  public setScoreMultiplier(multiplier: number): void {
    this.scoreMultiplier = Math.max(1, multiplier);
  }

  public setSpeedMode(mode: SpeedMode): void {
    this.speedMode = mode;
  }

  private scalePoints(base: number): number {
    return Math.max(1, Math.round(base * this.scoreMultiplier));
  }

  public resetWorld(nextStatus: GameStatus = 'READY'): void {
    this.status = nextStatus;
    this.score = 0;
    this.gems = 0;
    this.obstaclesBurned = 0;
    this.fireEnergy = 100;
    this.burnStreak = 0;
    this.hasShield = false;
    this.invulnerableTimer = 0;
    this.shieldSaves = 0;
    this.maxBurnStreak = 0;
    this.streakTimer = 0;
    this.dragonX = 112;
    this.dragonY = PLAYABLE_HEIGHT * 0.46;
    this.dragonVy = 0;
    this.dragonAngle = 0;
    this.wingTimer = 0;
    this.wingFrame = 1;
    this.tailPhase = 0;
    this.breatheTimer = 0;
    this.fireCooldown = 0;
    this.isChannelingFire = false;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.pillars = [];
    this.imps = [];
    this.orbs = [];
    this.gemList = [];
    this.shieldPickups = [];
    this.fireballs = [];
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.spawnDistanceAccum = 135;
    this.pillarCount = 0;
    this.emitHud();
  }

  public startOrFlap(): void {
    if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      soundEngine.playResume();
      this.emitHud();
      return;
    }
    if (this.status === 'GAME_OVER') {
      return;
    }
    if (this.status === 'READY') {
      this.status = 'PLAYING';
    }
    this.flap();
  }

  public pause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
      this.isChannelingFire = false;
      soundEngine.playPause();
      this.emitHud();
    }
  }

  public togglePause(): void {
    if (this.status === 'PLAYING') {
      this.pause();
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      soundEngine.playResume();
      this.emitHud();
    }
  }

  public setFiring(active: boolean): void {
    this.isChannelingFire = active;
    if (active) {
      this.breatheFire();
    }
  }

  private flap(): void {
    this.dragonVy = -5.45;
    this.wingFrame = 0;
    this.wingTimer = 0;
    if (!this.attractMode) {
      soundEngine.playFlap();
    }

    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: this.dragonX - 12 + (Math.random() * 6 - 3),
        y: this.dragonY + 6 + (Math.random() * 4 - 2),
        vx: -1.5 - Math.random() * 1.4,
        vy: 0.7 + Math.random() * 1.2,
        life: 16,
        maxLife: 16,
        size: 2,
        color: this.skin.palette.wingHighlight,
        gravity: 0.05,
        drag: 0.96,
        kind: 'ember',
      });
    }
  }

  public breatheFire(): void {
    if (this.status === 'READY') {
      if (this.fireCooldown <= 0) {
        this.fireCooldown = 10;
        this.spawnFireStream(true);
        if (!this.attractMode) {
          soundEngine.playFireBreath();
        }
      }
      return;
    }
    if (this.status !== 'PLAYING') return;
    if (this.fireCooldown > 0) return;
    if (this.fireEnergy < 18) {
      if (!this.attractMode) {
        soundEngine.playEmptyFire();
      }
      return;
    }

    this.fireEnergy = Math.max(0, this.fireEnergy - 22);
    this.fireCooldown = 9;
    this.spawnFireStream(false);
    if (!this.attractMode) {
      soundEngine.playFireBreath();
      this.triggerShake(2.2, 5);
    }
    this.emitHud();
  }

  private spawnFireStream(isPreview: boolean): void {
    this.breatheTimer = 16;
    const cos = Math.cos(this.dragonAngle);
    const sin = Math.sin(this.dragonAngle);
    const mouthX = this.dragonX + Math.round(cos * 21);
    const mouthY = this.dragonY + Math.round(sin * 21) + 2;

    // Cone of layered pixel flame projectiles
    const count = isPreview ? 5 : 7;
    for (let i = 0; i < count; i++) {
      const spreadAngle = this.dragonAngle * 0.45 + (i - (count - 1) / 2) * 0.055;
      const speed = 7.6 + (i % 3) * 0.9 + Math.random() * 1.1;
      this.fireballs.push({
        x: mouthX + i * 2.4,
        y: mouthY + (Math.random() * 3 - 1.5),
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed + (Math.random() - 0.5) * 0.4,
        life: 28 + Math.floor(Math.random() * 7),
        maxLife: 35,
        size: i % 2 === 0 ? 6 : 4,
      });
    }

    // Muzzle flash fire sparks, glowing embers, and rising smoke puffs
    const sparkColors = [
      this.skin.palette.fireCore,
      this.skin.palette.fireMid,
      this.skin.palette.fireOuter,
      '#FEF08A',
    ];
    for (let i = 0; i < 16; i++) {
      const coneAngle =
        this.dragonAngle * 0.45 + (Math.random() - 0.5) * 0.85;
      const spd = 3.4 + Math.random() * 5.6;
      this.particles.push({
        x: mouthX + (Math.random() * 4 - 2),
        y: mouthY + (Math.random() * 4 - 2),
        vx: Math.cos(coneAngle) * spd,
        vy: Math.sin(coneAngle) * spd,
        life: 12 + Math.random() * 13,
        maxLife: 25,
        size: Math.random() > 0.35 ? 3 : 2,
        color: sparkColors[i % sparkColors.length],
        gravity: -0.015,
        drag: 0.94,
        kind: 'spark',
      });
    }

    // Swirl of hot drifting embers and dark muzzle smoke
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: mouthX + 2,
        y: mouthY + (Math.random() * 6 - 3),
        vx: 1.4 + Math.random() * 2.2,
        vy: -0.6 - Math.random() * 1.1,
        life: 18 + Math.random() * 10,
        maxLife: 28,
        size: 4,
        color: i % 2 === 0 ? '#475569' : '#334155',
        gravity: -0.05,
        drag: 0.96,
        kind: 'smoke',
      });
    }
  }

  private triggerShake(intensity: number, frames: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, frames);
  }

  private emitHud(): void {
    this.onHudUpdate({
      status: this.status,
      score: this.score,
      gems: this.gems,
      obstaclesBurned: this.obstaclesBurned,
      fireEnergy: Math.round(this.fireEnergy),
      burnStreak: this.burnStreak,
      hasShield: this.hasShield,
    });
  }

  public update(dtFrames: number): void {
    const dt = Math.min(Math.max(dtFrames, 0.1), 2.4);

    if (this.status === 'PAUSED') {
      return;
    }

    for (const star of this.stars) {
      star.phase += star.speed * dt;
    }
    for (const cloud of this.clouds) {
      cloud.x -= cloud.speed * dt;
      if (cloud.x + cloud.w < -10) {
        cloud.x = GAME_WIDTH + 16;
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      this.shakeIntensity *= Math.pow(0.84, dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - 0.06 * dt);
    }

    if (this.breatheTimer > 0) {
      this.breatheTimer = Math.max(0, this.breatheTimer - dt);
      if (Math.random() < 0.7 * dt) {
        const cos = Math.cos(this.dragonAngle);
        const sin = Math.sin(this.dragonAngle);
        const mx = this.dragonX + cos * 20;
        const my = this.dragonY + sin * 20 + 2;
        this.particles.push({
          x: mx,
          y: my + (Math.random() * 4 - 2),
          vx: 2.8 + Math.random() * 3.8,
          vy: (Math.random() - 0.5) * 2.4,
          life: 10 + Math.random() * 8,
          maxLife: 18,
          size: 2,
          color: Math.random() > 0.4 ? this.skin.palette.fireCore : this.skin.palette.fireMid,
          gravity: -0.02,
          drag: 0.93,
          kind: 'spark',
        });
      }
    }
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    // Channel continuous flame stream while holding Fire
    if (
      this.isChannelingFire &&
      this.status === 'PLAYING' &&
      this.fireCooldown <= 0 &&
      this.fireEnergy >= 18
    ) {
      this.breatheFire();
    }

    this.tailPhase += 0.16 * dt;
    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updatePopups(dt);

    if (this.status === 'READY') {
      this.scrollOffset = (this.scrollOffset + 1.4 * dt) % 24;
      this.bgOffsetFar = (this.bgOffsetFar + 0.25 * dt) % GAME_WIDTH;
      this.bgOffsetMid = (this.bgOffsetMid + 0.65 * dt) % GAME_WIDTH;
      this.wingTimer += dt;
      if (this.wingTimer >= 6) {
        this.wingTimer = 0;
        this.wingFrame = (this.wingFrame + 1) % 4;
      }
      this.dragonY = PLAYABLE_HEIGHT * 0.45 + Math.sin(performance.now() * 0.005) * 6;
      this.dragonAngle = 0;
      this.updateFireballs(dt, false);
      return;
    }

    if (this.status === 'GAME_OVER') {
      if (this.dragonY + 12 < PLAYABLE_HEIGHT) {
        this.dragonVy = Math.min(this.dragonVy + 0.45 * dt, 9.5);
        this.dragonY = Math.min(PLAYABLE_HEIGHT - 12, this.dragonY + this.dragonVy * dt);
        this.dragonAngle = Math.min(Math.PI * 0.45, this.dragonAngle + 0.08 * dt);
      }
      this.updateFireballs(dt, false);
      return;
    }

    // --- ACTIVE PLAYING LOOP ---
    const baseSpeed = Math.min(2.35 + this.score * 0.022, 3.65);
    const speed = this.speedMode === 'turbo' ? baseSpeed * 1.28 : baseSpeed;
    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    }

    this.scrollOffset = (this.scrollOffset + speed * dt) % 24;
    this.bgOffsetFar = (this.bgOffsetFar + speed * 0.16 * dt) % GAME_WIDTH;
    this.bgOffsetMid = (this.bgOffsetMid + speed * 0.42 * dt) % GAME_WIDTH;

    // Burn streak expiration (~4.2s)
    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0 && this.burnStreak > 0) {
        this.burnStreak = 0;
        this.emitHud();
      }
    }

    // Subtle tail ember sparks
    this.trailTimer += dt;
    if (this.trailTimer >= 4) {
      this.trailTimer = 0;
      this.particles.push({
        x: this.dragonX - 20,
        y: this.dragonY + 3 + (Math.random() * 4 - 2),
        vx: -1.6,
        vy: (Math.random() - 0.5) * 0.4,
        life: 11,
        maxLife: 11,
        size: 2,
        color: this.fireEnergy >= 80 ? this.skin.palette.fireMid : this.skin.palette.wingHighlight,
        gravity: -0.02,
        drag: 0.98,
        kind: 'ember',
      });
    }

    // Passive fire energy recharge
    const prevEnergy = Math.round(this.fireEnergy);
    this.fireEnergy = Math.min(100, this.fireEnergy + 0.44 * dt);
    if (Math.round(this.fireEnergy) !== prevEnergy) {
      this.emitHud();
    }

    // Autonomous attract autopilot (silent live demo flight)
    if (this.attractMode) {
      const upcomingPillar = this.pillars.find((p) => p.x + p.width > this.dragonX - 6);
      const targetY = upcomingPillar
        ? upcomingPillar.gapY
        : PLAYABLE_HEIGHT * 0.46 + Math.sin(performance.now() * 0.0022) * 26;

      if (this.dragonY > targetY + 8 && this.dragonVy > -0.6) {
        this.flap();
      } else if (this.dragonY > PLAYABLE_HEIGHT - 34 && this.dragonVy > 0) {
        this.flap();
      }

      const barrierAhead = this.pillars.some(
        (p) =>
          p.hasBarrier &&
          p.barrierIntact &&
          p.x > this.dragonX &&
          p.x < this.dragonX + 200 &&
          Math.abs(this.dragonY - p.gapY) < p.gapHeight * 0.45
      );
      const impAhead = this.imps.some(
        (imp) =>
          imp.alive &&
          imp.x > this.dragonX &&
          imp.x < this.dragonX + 190 &&
          Math.abs(this.dragonY - imp.y) < 34
      );
      if ((barrierAhead || impAhead) && this.fireCooldown <= 0 && this.fireEnergy >= 18) {
        this.breatheFire();
      }
    }

    // Dragon physics
    this.dragonVy = Math.min(this.dragonVy + 0.31 * dt, 7.6);
    this.dragonY += this.dragonVy * dt;

    const targetAngle =
      this.dragonVy < 0
        ? Math.max(-0.44, this.dragonVy * 0.08)
        : Math.min(0.95, this.dragonVy * 0.12);
    this.dragonAngle += (targetAngle - this.dragonAngle) * Math.min(1, 0.22 * dt);

    // 4-frame wing cycle speeds up on ascent
    this.wingTimer += dt * (this.dragonVy < 0 ? 1.85 : 0.95);
    if (this.wingTimer >= 5) {
      this.wingTimer = 0;
      this.wingFrame = (this.wingFrame + 1) % 4;
    }

    if (this.dragonY < 14) {
      this.dragonY = 14;
      if (this.dragonVy < 0) this.dragonVy = 0;
    }

    if (this.dragonY + 12 >= PLAYABLE_HEIGHT) {
      if (this.attractMode) {
        this.dragonY = PLAYABLE_HEIGHT - 14;
        this.dragonVy = -4.2;
      } else {
        this.dragonY = PLAYABLE_HEIGHT - 12;
        this.handleCrash();
        return;
      }
    }

    // Spawn pillars
    this.spawnDistanceAccum += speed * dt;
    const spacing = Math.max(158, 186 - this.score * 0.42);
    if (this.spawnDistanceAccum >= spacing) {
      this.spawnDistanceAccum = 0;
      this.spawnPillar();
    }

    const dragonLeft = this.dragonX - 14;
    const dragonRight = this.dragonX + 14;
    const dragonTop = this.dragonY - 9;
    const dragonBottom = this.dragonY + 9;

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      p.x -= speed * dt;

      if (!p.passed && p.x + p.width < this.dragonX) {
        p.passed = true;
        const pts = this.scalePoints(1);
        this.score += pts;
        this.fireEnergy = Math.min(100, this.fireEnergy + 16);
        if (!this.attractMode) {
          soundEngine.playScore();
        }
        this.popups.push({
          x: this.dragonX,
          y: this.dragonY - 22,
          vy: -0.9,
          text: `+${pts}`,
          color: this.scoreMultiplier > 1 ? '#FBBF24' : '#FDE047',
          life: 32,
          maxLife: 32,
        });
        this.emitHud();
      }

      const pLeft = p.x;
      const pRight = p.x + p.width;
      const gapTop = p.gapY - p.gapHeight / 2;
      const gapBottom = p.gapY + p.gapHeight / 2;

      if (
        !this.attractMode &&
        this.invulnerableTimer <= 0 &&
        dragonRight > pLeft + 2 &&
        dragonLeft < pRight - 2
      ) {
        if (dragonTop < gapTop || dragonBottom > gapBottom) {
          if (this.tryShieldSave(p.gapY)) {
            continue;
          }
          this.handleCrash();
          return;
        }
        if (p.hasBarrier && p.barrierIntact) {
          const bLeft = p.x + p.width / 2 - 6;
          const bRight = p.x + p.width / 2 + 6;
          if (dragonRight > bLeft && dragonLeft < bRight) {
            if (this.tryShieldSave(p.gapY)) {
              p.barrierIntact = false;
              this.spawnShatterParticles(p.x + p.width / 2, p.gapY, '#38BDF8', '#E0F2FE');
              continue;
            }
            this.handleCrash();
            return;
          }
        }
      }

      if (p.x + p.width < -24) {
        this.pillars.splice(i, 1);
      }
    }

    // Update collectible Ember Orbs
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      if (orb.collected) {
        this.orbs.splice(i, 1);
        continue;
      }
      orb.x -= speed * dt;
      orb.phase += 0.09 * dt;
      orb.y = orb.baseY + Math.sin(orb.phase) * 7;

      if (
        Math.abs(orb.x - this.dragonX) < 18 &&
        Math.abs(orb.y - this.dragonY) < 15
      ) {
        orb.collected = true;
        const pts = this.scalePoints(2);
        this.score += pts;
        this.fireEnergy = Math.min(100, this.fireEnergy + 35);
        if (!this.attractMode) {
          soundEngine.playOrbCollect();
        }
        this.spawnShatterParticles(orb.x, orb.y, '#FDE047', '#F97316');
        this.popups.push({
          x: orb.x,
          y: orb.y - 10,
          vy: -1.1,
          text: `+${pts} EMBER!`,
          color: '#FDE047',
          life: 36,
          maxLife: 36,
        });
        this.emitHud();
      }

      if (orb.x < -16) {
        this.orbs.splice(i, 1);
      }
    }

    // Update collectible Gems
    for (let i = this.gemList.length - 1; i >= 0; i--) {
      const gem = this.gemList[i];
      if (gem.collected) {
        this.gemList.splice(i, 1);
        continue;
      }
      gem.x -= speed * dt;
      gem.phase += 0.1 * dt;
      gem.y = gem.baseY + Math.sin(gem.phase) * 5;

      if (
        Math.abs(gem.x - this.dragonX) < 18 &&
        Math.abs(gem.y - this.dragonY) < 15
      ) {
        gem.collected = true;
        const gemCount = gem.kind === 'diamond' ? 2 : 1;
        const basePts = gem.kind === 'diamond' ? 5 : gem.kind === 'sapphire' ? 3 : 2;
        const pts = this.scalePoints(basePts);
        this.gems += gemCount;
        this.score += pts;
        this.fireEnergy = Math.min(100, this.fireEnergy + 15);
        if (!this.attractMode) {
          soundEngine.playGemCollect(gem.kind);
        }

        const c1 =
          gem.kind === 'diamond'
            ? '#E0F2FE'
            : gem.kind === 'sapphire'
            ? '#38BDF8'
            : '#F43F5E';
        const c2 =
          gem.kind === 'diamond'
            ? '#FFFFFF'
            : gem.kind === 'sapphire'
            ? '#BAE6FD'
            : '#FDA4AF';
        this.spawnShatterParticles(gem.x, gem.y, c1, c2);
        this.popups.push({
          x: gem.x,
          y: gem.y - 10,
          vy: -1.1,
          text: `+${pts} GEM!`,
          color: c1,
          life: 36,
          maxLife: 36,
        });
        this.emitHud();
      }

      if (gem.x < -16) {
        this.gemList.splice(i, 1);
      }
    }

    // Update collectible Arcane Shields
    for (let i = this.shieldPickups.length - 1; i >= 0; i--) {
      const sh = this.shieldPickups[i];
      if (sh.collected) {
        this.shieldPickups.splice(i, 1);
        continue;
      }
      sh.x -= speed * dt;
      sh.phase += 0.08 * dt;
      sh.y = sh.baseY + Math.sin(sh.phase) * 5;

      if (
        Math.abs(sh.x - this.dragonX) < 19 &&
        Math.abs(sh.y - this.dragonY) < 16
      ) {
        sh.collected = true;
        this.hasShield = true;
        if (!this.attractMode) {
          soundEngine.playShield();
        }
        this.spawnShatterParticles(sh.x, sh.y, '#38BDF8', '#FEF08A');
        this.popups.push({
          x: sh.x,
          y: sh.y - 12,
          vy: -1.0,
          text: 'SHIELD!',
          color: '#38BDF8',
          life: 40,
          maxLife: 40,
        });
        this.emitHud();
      }

      if (sh.x < -18) {
        this.shieldPickups.splice(i, 1);
      }
    }

    // Update imps
    for (let i = this.imps.length - 1; i >= 0; i--) {
      const imp = this.imps[i];
      if (!imp.alive) {
        this.imps.splice(i, 1);
        continue;
      }
      imp.x -= (speed + 0.55) * dt;
      imp.phase += 0.08 * dt;
      imp.wingTimer += dt;
      imp.y = imp.baseY + Math.sin(imp.phase) * 16;

      if (
        !this.attractMode &&
        this.invulnerableTimer <= 0 &&
        Math.abs(imp.x - this.dragonX) < 17 &&
        Math.abs(imp.y - this.dragonY) < 15
      ) {
        if (this.tryShieldSave()) {
          imp.alive = false;
          this.spawnShatterParticles(imp.x, imp.y, '#38BDF8', '#C084FC');
          continue;
        }
        this.handleCrash();
        return;
      }

      if (imp.x < -24) {
        this.imps.splice(i, 1);
      }
    }

    this.updateFireballs(dt, true);
  }

  private spawnPillar(): void {
    this.pillarCount += 1;
    const gapHeight = Math.max(82, 98 - this.score * 0.2);
    const margin = 46 + gapHeight / 2;
    const gapY = margin + Math.random() * (PLAYABLE_HEIGHT - margin * 2);

    const hasBarrier =
      this.pillarCount >= 2 && (this.pillarCount % 2 === 0 || Math.random() < 0.35);

    this.pillars.push({
      x: GAME_WIDTH + 18,
      width: 40,
      gapY,
      gapHeight,
      passed: false,
      hasBarrier,
      barrierIntact: hasBarrier,
      barrierKind: this.pillarCount % 4 === 0 ? 'ice' : 'timber',
    });

    // Spawn collectible Gem inside open pillar gap or between pillars
    if (!hasBarrier && Math.random() < 0.72) {
      const roll = Math.random();
      const kind: GemKind = roll > 0.85 ? 'diamond' : roll > 0.45 ? 'sapphire' : 'ruby';
      this.gemList.push({
        x: GAME_WIDTH + 38,
        baseY: gapY + (Math.random() - 0.5) * (gapHeight * 0.35),
        y: gapY,
        phase: Math.random() * Math.PI * 2,
        kind,
        collected: false,
      });
    }

    // Spawn either a Shadow Imp, Arcane Shield (when unshielded), or Golden Ember Orb
    if (this.pillarCount >= 3 && Math.random() < 0.45) {
      this.imps.push({
        x: GAME_WIDTH + 108,
        baseY: 56 + Math.random() * (PLAYABLE_HEIGHT - 116),
        y: 0,
        phase: Math.random() * Math.PI * 2,
        alive: true,
        wingTimer: 0,
      });
    } else if (!this.hasShield && this.shieldPickups.length === 0 && this.pillarCount >= 3 && Math.random() < 0.24) {
      this.shieldPickups.push({
        x: GAME_WIDTH + 105,
        baseY: 66 + Math.random() * (PLAYABLE_HEIGHT - 132),
        y: 0,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    } else if (this.pillarCount >= 2 && Math.random() < 0.4) {
      this.orbs.push({
        x: GAME_WIDTH + 105,
        baseY: 64 + Math.random() * (PLAYABLE_HEIGHT - 128),
        y: 0,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    }
  }

  private registerBurnKill(
    basePoints: number,
    x: number,
    y: number,
    label: string,
    c1: string,
    c2: string,
    debrisPalette?: string[],
    spanY = 14
  ): void {
    this.burnStreak = Math.min(4, this.burnStreak + 1);
    this.maxBurnStreak = Math.max(this.maxBurnStreak, this.burnStreak);
    this.streakTimer = 250; // ~4.2 seconds at 60fps
    const points = this.scalePoints(
      basePoints + (this.burnStreak > 1 ? this.burnStreak : 0)
    );

    this.score += points;
    this.obstaclesBurned += 1;
    this.fireEnergy = Math.min(100, this.fireEnergy + 24);
    if (!this.attractMode) {
      soundEngine.playBurnTarget(this.burnStreak);
      this.triggerShake(4.2, 10);
      this.onImpact?.('barrier');
    }
    this.spawnShatterParticles(x, y, c1, c2);
    if (debrisPalette && debrisPalette.length > 0) {
      this.spawnDestructionBurst(x, y, spanY, debrisPalette);
    }
    this.shockwaves.push({
      x,
      y,
      radius: 4,
      maxRadius: 28,
      color: this.skin.palette.fireMid,
      life: 15,
      maxLife: 15,
    });

    const popupText =
      this.burnStreak >= 2 ? `+${points} ${this.burnStreak}x!` : `+${points} ${label}`;
    this.popups.push({
      x,
      y: y - 10,
      vy: -1.15,
      text: popupText,
      color: this.burnStreak >= 2 ? '#FDE047' : this.skin.palette.fireMid,
      life: 40,
      maxLife: 40,
    });
    this.emitHud();
  }

  private spawnDestructionBurst(
    x: number,
    y: number,
    spanY: number,
    debrisPalette: string[]
  ): void {
    // 1. Tumbling physical debris chunks across the object's span
    for (let i = 0; i < 18; i++) {
      const offsetY = (Math.random() - 0.5) * spanY;
      const isLong = i % 3 === 0;
      this.particles.push({
        x: x + (Math.random() * 8 - 4),
        y: y + offsetY,
        vx: (Math.random() - 0.3) * 5.2,
        vy: -1.2 - Math.random() * 3.4 + (offsetY / Math.max(12, spanY)) * 2.2,
        life: 28 + Math.random() * 20,
        maxLife: 48,
        size: isLong ? 5 : 3 + Math.floor(Math.random() * 2),
        height: isLong ? 2 : undefined,
        color: debrisPalette[i % debrisPalette.length],
        gravity: 0.22,
        drag: 0.985,
        kind: 'debris',
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.35,
        bounce: true,
      });
    }

    // 2. Blazing fire sparks from the explosion
    const firePalette = [
      this.skin.palette.fireCore,
      this.skin.palette.fireMid,
      this.skin.palette.fireOuter,
      '#FEF08A',
    ];
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.4;
      this.particles.push({
        x: x + (Math.random() * 8 - 4),
        y: y + (Math.random() - 0.5) * (spanY * 0.65),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 14 + Math.random() * 12,
        maxLife: 26,
        size: Math.random() > 0.45 ? 3 : 2,
        color: firePalette[i % firePalette.length],
        gravity: 0.04,
        drag: 0.93,
        kind: 'spark',
      });
    }

    // 3. Lingering smoke puffs
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x + (Math.random() * 10 - 5),
        y: y + (Math.random() - 0.5) * (spanY * 0.5),
        vx: (Math.random() - 0.5) * 1.4,
        vy: -0.7 - Math.random() * 1.2,
        life: 20 + Math.random() * 14,
        maxLife: 34,
        size: 5,
        color: i % 2 === 0 ? '#475569' : '#334155',
        gravity: -0.04,
        drag: 0.96,
        kind: 'smoke',
      });
    }
  }

  private updateFireballs(dt: number, checkHits: boolean): void {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;
      fb.life -= dt;

      if (Math.random() < 0.75 * dt) {
        const isSmoke = Math.random() < 0.22;
        this.particles.push({
          x: fb.x - 2,
          y: fb.y + (Math.random() * 4 - 2),
          vx: -1.1 + Math.random() * 0.8,
          vy: (Math.random() - 0.5) * 1.2,
          life: isSmoke ? 14 : 11,
          maxLife: isSmoke ? 14 : 11,
          size: isSmoke ? 3 : 2,
          color: isSmoke
            ? '#475569'
            : Math.random() > 0.4
            ? this.skin.palette.fireOuter
            : this.skin.palette.fireCore,
          gravity: isSmoke ? -0.05 : -0.02,
          drag: 0.94,
          kind: isSmoke ? 'smoke' : 'spark',
        });
      }

      let hit = false;
      if (checkHits) {
        for (const p of this.pillars) {
          if (!p.hasBarrier || !p.barrierIntact) continue;
          const bLeft = p.x + p.width / 2 - 7;
          const bRight = p.x + p.width / 2 + 7;
          const bTop = p.gapY - p.gapHeight / 2;
          const bBottom = p.gapY + p.gapHeight / 2;

          if (fb.x >= bLeft && fb.x <= bRight && fb.y >= bTop && fb.y <= bBottom) {
            p.barrierIntact = false;
            const isIce = p.barrierKind === 'ice';
            this.registerBurnKill(
              2,
              p.x + p.width / 2,
              p.gapY,
              'BURN!',
              isIce ? '#38BDF8' : '#F59E0B',
              isIce ? '#E0F2FE' : '#B45309',
              isIce
                ? ['#38BDF8', '#7DD3FC', '#E0F2FE', '#0284C7']
                : ['#78350F', '#B45309', '#F59E0B', '#292524'],
              p.gapHeight * 0.78
            );
            hit = true;
            break;
          }
        }

        if (!hit) {
          for (const imp of this.imps) {
            if (!imp.alive) continue;
            if (Math.abs(fb.x - imp.x) < 14 && Math.abs(fb.y - imp.y) < 14) {
              imp.alive = false;
              this.registerBurnKill(
                3,
                imp.x,
                imp.y,
                'IMP!',
                '#C084FC',
                this.skin.palette.fireMid,
                ['#9333EA', '#C084FC', '#1E1B4B', '#FDE047'],
                16
              );
              hit = true;
              break;
            }
          }
        }
      }

      if (hit || fb.life <= 0 || fb.x > GAME_WIDTH + 20) {
        this.fireballs.splice(i, 1);
      }
    }
  }

  private spawnShatterParticles(x: number, y: number, c1: string, c2: string): void {
    for (let i = 0; i < 20; i++) {
      this.particles.push({
        x: x + (Math.random() * 10 - 5),
        y: y + (Math.random() * 14 - 7),
        vx: (Math.random() - 0.35) * 4.8,
        vy: (Math.random() - 0.5) * 5.0,
        life: 18 + Math.random() * 14,
        maxLife: 32,
        size: Math.random() > 0.45 ? 3 : 2,
        color: i % 2 === 0 ? c1 : c2,
        gravity: 0.14,
        drag: 0.96,
        kind: 'ember',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      const damp = Math.pow(pt.drag, dt);
      pt.vx *= damp;
      pt.vy *= damp;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      if (pt.rot !== undefined && pt.vRot !== undefined) {
        pt.rot += pt.vRot * dt;
      }
      if (pt.bounce && pt.y >= PLAYABLE_HEIGHT - 2) {
        pt.y = PLAYABLE_HEIGHT - 2;
        pt.vy = -Math.abs(pt.vy) * 0.45;
        pt.vx *= 0.72;
        pt.bounce = false;
      }
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - sw.life / sw.maxLife;
      sw.radius = 4 + progress * (sw.maxRadius - 4);
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
      }
    }
  }

  private tryShieldSave(targetY?: number): boolean {
    if (!this.hasShield) return false;
    this.hasShield = false;
    this.shieldSaves += 1;
    this.invulnerableTimer = 78; // ~1.3s grace frames
    this.dragonVy = -3.8;
    if (typeof targetY === 'number') {
      this.dragonY = targetY;
    }
    this.flashAlpha = 0.35;
    this.triggerShake(4.4, 10);
    this.onImpact?.('barrier');
    soundEngine.playShieldBreak();
    this.spawnShatterParticles(this.dragonX, this.dragonY, '#38BDF8', '#E0F2FE');
    this.shockwaves.push({
      x: this.dragonX,
      y: this.dragonY,
      radius: 6,
      maxRadius: 36,
      color: '#38BDF8',
      life: 18,
      maxLife: 18,
    });
    this.popups.push({
      x: this.dragonX,
      y: this.dragonY - 24,
      vy: -1.1,
      text: 'SHIELD SAVED!',
      color: '#38BDF8',
      life: 44,
      maxLife: 44,
    });
    this.emitHud();
    return true;
  }

  private handleCrash(): void {
    if (this.status === 'GAME_OVER') return;
    if (this.hasShield && this.tryShieldSave(PLAYABLE_HEIGHT - 36)) {
      return;
    }
    this.status = 'GAME_OVER';
    this.isChannelingFire = false;
    this.dragonVy = -3.2;
    this.flashAlpha = 0.65;
    this.triggerShake(6.2, 15);
    this.onImpact?.('crash');
    soundEngine.playCrash();
    this.spawnShatterParticles(
      this.dragonX,
      this.dragonY,
      this.skin.palette.fireMid,
      this.skin.palette.body
    );
    this.emitHud();
    this.onGameOver({
      score: this.score,
      gems: this.gems,
      obstaclesBurned: this.obstaclesBurned,
      shieldSaves: this.shieldSaves,
      maxBurnStreak: this.maxBurnStreak,
      speedMode: this.speedMode,
    });
  }

  // --- PIXEL ART CANVAS RENDERER ---
  public render(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    ctx.save();

    if (this.shakeTime > 0) {
      const sx = Math.round((Math.random() * 2 - 1) * this.shakeIntensity);
      const sy = Math.round((Math.random() * 2 - 1) * this.shakeIntensity);
      ctx.translate(GAME_WIDTH / 2 + sx, GAME_HEIGHT / 2 + sy);
      ctx.scale(1.02, 1.02);
      ctx.translate(-GAME_WIDTH / 2, -GAME_HEIGHT / 2);
    }

    // 1. Stepped Pixel Sky Gradient
    const skyBands = [
      { y: 0, h: 64, color: '#090D1A' },
      { y: 64, h: 64, color: '#11172D' },
      { y: 128, h: 64, color: '#1B203D' },
      { y: 192, h: 52, color: '#2E1F38' },
      { y: 244, h: 40, color: '#4B2129' },
    ];
    for (const band of skyBands) {
      ctx.fillStyle = band.color;
      ctx.fillRect(0, band.y, GAME_WIDTH, band.h);
    }

    // 2. Twinkling Pixel Stars & Crescent Moon
    for (const star of this.stars) {
      const alpha = 0.35 + 0.65 * Math.abs(Math.sin(star.phase));
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(2)})`;
      ctx.fillRect(Math.round(star.x), Math.round(star.y), star.size, star.size);
    }
    this.drawPixelMoon(ctx, 398, 46);

    // 3. Pixel Clouds
    for (const cloud of this.clouds) {
      this.drawPixelCloud(ctx, Math.round(cloud.x), Math.round(cloud.y), cloud.w);
    }

    // 4. Far Volcanic Mountains
    this.drawMountainLayer(ctx, this.bgOffsetFar, '#171C30', '#F97316');

    // 5. Midground Fortress Battlements
    this.drawBattlementsLayer(ctx, this.bgOffsetMid);

    // 6. Pillars & Destructible Barriers
    for (const p of this.pillars) {
      this.drawPillar(ctx, p);
    }

    // 7. Collectible Golden Ember Orbs & Crystal Gems
    for (const orb of this.orbs) {
      if (!orb.collected) {
        this.drawEmberOrb(ctx, orb);
      }
    }
    for (const gem of this.gemList) {
      if (!gem.collected) {
        this.drawGem(ctx, gem);
      }
    }
    for (const sh of this.shieldPickups) {
      if (!sh.collected) {
        this.drawShieldPickup(ctx, sh);
      }
    }

    // 8. Flying Shadow Imps
    for (const imp of this.imps) {
      if (imp.alive) {
        this.drawImp(ctx, imp);
      }
    }

    // 9. Dynamic Dragon Fire Glow when breathing fire
    if (this.breatheTimer > 0) {
      ctx.save();
      ctx.fillStyle = this.skin.palette.glow;
      ctx.fillRect(
        Math.round(this.dragonX + 12),
        Math.round(this.dragonY - 14),
        46,
        32
      );
      ctx.restore();
    }

    // 10. Fireball Projectiles
    for (const fb of this.fireballs) {
      this.drawFireball(ctx, fb);
    }

    // 11. Upgraded Dragon Sprite (with invulnerability blink & shield aura)
    const blinkHidden =
      this.invulnerableTimer > 0 && Math.floor(this.invulnerableTimer / 4) % 2 === 1;
    if (!blinkHidden) {
      drawDragonSprite(
        ctx,
        this.dragonX,
        this.dragonY,
        2,
        this.skin,
        this.wingFrame,
        this.breatheTimer > 0,
        this.dragonAngle,
        this.status === 'GAME_OVER',
        this.tailPhase
      );
    }
    if (this.hasShield) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.65 + Math.sin(this.tailPhase * 1.6) * 0.2;
      ctx.beginPath();
      ctx.arc(Math.round(this.dragonX), Math.round(this.dragonY), 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 12. Shockwaves & Particles
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.round(sw.x - sw.radius),
        Math.round(sw.y - sw.radius),
        Math.round(sw.radius * 2),
        Math.round(sw.radius * 2)
      );
      ctx.restore();
    }

    for (const pt of this.particles) {
      const ratio = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pt.kind === 'smoke' ? ratio * 0.55 : ratio;
      ctx.fillStyle = pt.color;

      if (pt.kind === 'debris' && pt.rot !== undefined) {
        ctx.save();
        ctx.translate(Math.round(pt.x), Math.round(pt.y));
        ctx.rotate(pt.rot);
        const h = pt.height ?? pt.size;
        ctx.fillRect(-Math.floor(pt.size / 2), -Math.floor(h / 2), pt.size, h);
        ctx.restore();
      } else if (pt.kind === 'spark') {
        // Draw crisp pixel spark with small directional trail
        const px = Math.round(pt.x);
        const py = Math.round(pt.y);
        ctx.fillRect(px, py, pt.size, pt.size);
        ctx.globalAlpha = ratio * 0.45;
        ctx.fillRect(
          Math.round(pt.x - pt.vx * 0.6),
          Math.round(pt.y - pt.vy * 0.6),
          Math.max(1, pt.size - 1),
          Math.max(1, pt.size - 1)
        );
      } else {
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }
    }
    ctx.globalAlpha = 1;

    // 13. Foreground Obsidian Ground
    this.drawGround(ctx);

    // 14. Floating Score Popups
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, pop.life / 14);
      ctx.font = 'bold 12px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090D1A';
      ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
      ctx.restore();
    }

    // 15. Impact Flash Overlay
    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(254, 215, 170, ${this.flashAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    }

    ctx.restore();
  }

  private drawEmberOrb(ctx: CanvasRenderingContext2D, orb: EmberOrb): void {
    const ox = Math.round(orb.x);
    const oy = Math.round(orb.y);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.fillRect(ox - 8, oy - 8, 16, 16);
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(ox - 5, oy - 5, 10, 10);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(ox - 3, oy - 3, 6, 6);
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(ox - 1, oy - 1, 2, 2);
  }

  private drawGem(ctx: CanvasRenderingContext2D, gem: CollectibleGem): void {
    const gx = Math.round(gem.x);
    const gy = Math.round(gem.y);
    const colors =
      gem.kind === 'diamond'
        ? { outer: '#38BDF8', mid: '#E0F2FE', core: '#FFFFFF' }
        : gem.kind === 'sapphire'
        ? { outer: '#1D4ED8', mid: '#38BDF8', core: '#BAE6FD' }
        : { outer: '#9F1239', mid: '#F43F5E', core: '#FFE4E6' };

    // Faceted pixel diamond silhouette
    ctx.fillStyle = '#090D1A';
    ctx.fillRect(gx - 3, gy - 7, 6, 14);
    ctx.fillRect(gx - 6, gy - 4, 12, 8);

    ctx.fillStyle = colors.outer;
    ctx.fillRect(gx - 2, gy - 6, 4, 12);
    ctx.fillRect(gx - 5, gy - 3, 10, 6);

    ctx.fillStyle = colors.mid;
    ctx.fillRect(gx - 2, gy - 4, 4, 8);
    ctx.fillRect(gx - 3, gy - 2, 6, 4);

    ctx.fillStyle = colors.core;
    ctx.fillRect(gx - 2, gy - 3, 2, 3);
  }

  private drawShieldPickup(ctx: CanvasRenderingContext2D, sh: ShieldPickup): void {
    const sx = Math.round(sh.x);
    const sy = Math.round(sh.y);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.fillRect(sx - 9, sy - 9, 18, 18);
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(sx - 6, sy - 7, 12, 11);
    ctx.fillRect(sx - 4, sy + 4, 8, 3);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(sx - 4, sy - 5, 8, 8);
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(sx - 2, sy - 3, 4, 4);
  }

  private drawPixelMoon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(x, y, 16, 16);
    ctx.fillRect(x + 2, y - 2, 12, 20);
    ctx.fillRect(x - 2, y + 2, 20, 12);
    ctx.fillStyle = '#090D1A';
    ctx.fillRect(x + 6, y, 12, 12);
    ctx.fillRect(x + 8, y - 2, 10, 14);
  }

  private drawPixelCloud(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fillRect(x, y + 6, w, 8);
    ctx.fillRect(x + 8, y + 2, w - 16, 4);
    ctx.fillRect(x + 16, y - 2, w - 32, 4);
  }

  private drawMountainLayer(
    ctx: CanvasRenderingContext2D,
    offset: number,
    color: string,
    lavaColor: string
  ): void {
    const peaks = [0, 80, 150, 230, 310, 400];
    const heights = [78, 106, 68, 118, 86, 98];

    for (let repeat = 0; repeat < 2; repeat++) {
      const baseOffset = repeat * GAME_WIDTH - Math.floor(offset);
      for (let i = 0; i < peaks.length; i++) {
        const px = baseOffset + peaks[i];
        const h = heights[i];
        const w = 96;
        ctx.fillStyle = color;
        for (let step = 0; step < h; step += 4) {
          const inset = Math.floor((step / h) * (w / 2));
          ctx.fillRect(px + inset, PLAYABLE_HEIGHT - h + step, w - inset * 2, 4);
        }
        if (h > 100) {
          ctx.fillStyle = lavaColor;
          ctx.fillRect(px + w / 2 - 4, PLAYABLE_HEIGHT - h, 8, 2);
        }
      }
    }
  }

  private drawBattlementsLayer(ctx: CanvasRenderingContext2D, offset: number): void {
    for (let repeat = 0; repeat < 2; repeat++) {
      const base = repeat * GAME_WIDTH - Math.floor(offset);
      ctx.fillStyle = '#1E253B';
      ctx.fillRect(base, PLAYABLE_HEIGHT - 34, GAME_WIDTH, 34);
      for (let cx = 0; cx < GAME_WIDTH; cx += 24) {
        ctx.fillRect(base + cx, PLAYABLE_HEIGHT - 44, 14, 10);
        if (cx % 72 === 0) {
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(base + cx + 5, PLAYABLE_HEIGHT - 26, 4, 8);
          ctx.fillStyle = '#1E253B';
        }
      }
    }
  }

  private drawPillar(ctx: CanvasRenderingContext2D, p: Pillar): void {
    const px = Math.round(p.x);
    const gapTop = Math.round(p.gapY - p.gapHeight / 2);
    const gapBottom = Math.round(p.gapY + p.gapHeight / 2);

    this.drawStoneColumn(ctx, px, 0, p.width, gapTop, 'top');
    this.drawStoneColumn(
      ctx,
      px,
      gapBottom,
      p.width,
      PLAYABLE_HEIGHT - gapBottom,
      'bottom'
    );

    if (p.hasBarrier && p.barrierIntact) {
      const bx = px + Math.floor(p.width / 2) - 6;
      const bh = gapBottom - gapTop;

      if (p.barrierKind === 'ice') {
        ctx.fillStyle = '#0EA5E9';
        ctx.fillRect(bx, gapTop, 12, bh);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillRect(bx + 2, gapTop, 4, bh);
        ctx.fillStyle = '#E0F2FE';
        for (let cy = gapTop + 6; cy < gapBottom - 6; cy += 14) {
          ctx.fillRect(bx + 2, cy, 8, 2);
          ctx.fillRect(bx + 4, cy + 2, 4, 2);
        }
      } else {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(bx, gapTop, 12, bh);
        ctx.fillStyle = '#B45309';
        ctx.fillRect(bx + 2, gapTop + 2, 8, bh - 4);
        ctx.fillStyle = '#F59E0B';
        for (let cy = gapTop + 8; cy < gapBottom - 6; cy += 16) {
          ctx.fillRect(bx + 4, cy, 4, 4);
        }
      }
      ctx.strokeStyle = '#090D1A';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, gapTop, 12, bh);
    }
  }

  private drawStoneColumn(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    side: 'top' | 'bottom'
  ): void {
    if (h <= 0) return;

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 2, y, 6, h);
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 4, y, 2, h);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x + w - 8, y, 8, h);

    ctx.fillStyle = '#0F172A';
    for (let by = y + 12; by < y + h - 8; by += 16) {
      ctx.fillRect(x + 2, by, w - 4, 2);
    }

    const capH = 14;
    const capY = side === 'top' ? y + h - capH : y;
    if (h >= capH) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 3, capY, w + 6, capH);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(x - 1, capY + 2, w + 2, 2);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x - 3, capY + capH - 2, w + 6, 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(x + Math.floor(w / 2) - 2, capY + 5, 4, 4);
    }

    ctx.fillStyle = '#020617';
    ctx.fillRect(x, y, 2, h);
    ctx.fillRect(x + w - 2, y, 2, h);
  }

  private drawImp(ctx: CanvasRenderingContext2D, imp: ImpEnemy): void {
    const ix = Math.round(imp.x);
    const iy = Math.round(imp.y);
    const wingUp = Math.floor(imp.wingTimer / 6) % 2 === 0;

    ctx.fillStyle = '#7E22CE';
    if (wingUp) {
      ctx.fillRect(ix - 4, iy - 10, 6, 6);
      ctx.fillRect(ix + 2, iy - 10, 6, 6);
    } else {
      ctx.fillRect(ix - 6, iy - 2, 6, 6);
      ctx.fillRect(ix + 4, iy - 2, 6, 6);
    }

    ctx.fillStyle = '#1E1B4B';
    ctx.fillRect(ix - 7, iy - 7, 14, 14);
    ctx.fillStyle = '#9333EA';
    ctx.fillRect(ix - 5, iy - 5, 10, 10);

    ctx.fillStyle = '#FDE047';
    ctx.fillRect(ix - 5, iy - 9, 2, 3);
    ctx.fillRect(ix + 3, iy - 9, 2, 3);

    ctx.fillStyle = '#EF4444';
    ctx.fillRect(ix - 4, iy - 2, 3, 2);
    ctx.fillRect(ix + 1, iy - 2, 3, 2);
  }

  private drawFireball(ctx: CanvasRenderingContext2D, fb: FireProjectile): void {
    const fx = Math.round(fb.x);
    const fy = Math.round(fb.y);
    const s = fb.size;

    ctx.fillStyle = this.skin.palette.fireOuter;
    ctx.fillRect(fx - s, fy - s, s * 2, s * 2);

    ctx.fillStyle = this.skin.palette.fireMid;
    ctx.fillRect(fx - s + 2, fy - s + 2, s * 2 - 4, s * 2 - 4);

    ctx.fillStyle = this.skin.palette.fireCore;
    ctx.fillRect(fx - 1, fy - 1, 3, 3);
  }

  private drawGround(ctx: CanvasRenderingContext2D): void {
    const gy = PLAYABLE_HEIGHT;

    ctx.fillStyle = '#EA580C';
    ctx.fillRect(0, gy, GAME_WIDTH, 3);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, gy, GAME_WIDTH, 1);

    ctx.fillStyle = '#111827';
    ctx.fillRect(0, gy + 3, GAME_WIDTH, GROUND_HEIGHT - 3);

    const tileW = 24;
    const shift = Math.floor(this.scrollOffset);
    for (let gx = -tileW; gx < GAME_WIDTH + tileW; gx += tileW) {
      const tx = gx - shift;
      ctx.fillStyle = '#1F2937';
      ctx.fillRect(tx + 2, gy + 6, 18, 10);
      ctx.fillStyle = '#374151';
      ctx.fillRect(tx + 2, gy + 6, 18, 2);
      ctx.fillStyle = '#090D1A';
      ctx.fillRect(tx + 12, gy + 20, 10, 10);
      ctx.fillStyle = '#C2410C';
      ctx.fillRect(tx + 6, gy + 22, 4, 2);
    }
  }
}
