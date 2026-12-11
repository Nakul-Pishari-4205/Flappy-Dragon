import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DragonSkin } from './skins';
import { GameStatus, HudSnapshot, RunResult, SpeedMode } from './engine';
import { soundEngine } from './sound';

const WORLD_TOP = 5.4;
const WORLD_BOTTOM = -4.2; // Ground surface Y
const DRAGON_X = -3.4;

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _vec3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const MAX_SPARKS = 240;
const MAX_DEBRIS = 140;
const MAX_SMOKE = 80;

interface Pillar3D {
  group: THREE.Group;
  x: number;
  gapY: number;
  gapHeight: number;
  width: number;
  passed: boolean;
  hasBarrier: boolean;
  barrierIntact: boolean;
  barrierKind: 'ice' | 'timber';
  barrierMesh: THREE.Mesh | null;
}

interface Imp3D {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  x: number;
  baseY: number;
  y: number;
  phase: number;
  alive: boolean;
}

interface Orb3D {
  mesh: THREE.Mesh;
  x: number;
  baseY: number;
  y: number;
  phase: number;
  collected: boolean;
}

type GemKind3D = 'ruby' | 'sapphire' | 'diamond';

interface Gem3D {
  mesh: THREE.Mesh;
  x: number;
  baseY: number;
  y: number;
  phase: number;
  kind: GemKind3D;
  collected: boolean;
}

interface Shield3D {
  mesh: THREE.Mesh;
  x: number;
  baseY: number;
  y: number;
  phase: number;
  collected: boolean;
}

interface Fireball3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface Spark3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  drag: number;
  r: number;
  g: number;
  b: number;
}

interface Debris3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  life: number;
  maxLife: number;
  bounce: boolean;
  r: number;
  g: number;
  b: number;
}

interface Smoke3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  r: number;
  g: number;
  b: number;
}

function isRendererSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class FlappyDragon3DEngine {
  public status: GameStatus = 'READY';
  public score = 0;
  public gems = 0;
  public obstaclesBurned = 0;
  public fireEnergy = 100;
  public burnStreak = 0;
  public hasShield = false;

  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private disposed = false;
  private frameId = 0;
  private lastTime = performance.now();

  private skin: DragonSkin;
  private scoreMultiplier = 1;
  private speedMode: SpeedMode = 'classic';
  private invulnerableTimer = 0;
  private shieldSaves = 0;
  private maxBurnStreak = 0;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onGameOver: (result: RunResult) => void;
  private onImpact?: (kind: 'barrier' | 'crash') => void;

  // Dragon composite rig
  private dragonGroup = new THREE.Group();
  private jawGroup = new THREE.Group();
  private leftWingPivot = new THREE.Group();
  private rightWingPivot = new THREE.Group();
  private tailGroup = new THREE.Group();
  private legendaryCrownGroup = new THREE.Group();
  private dragonShieldBubble!: THREE.Mesh;
  private fireLight = new THREE.PointLight(0xfb923c, 0, 9, 1.5);

  // Skin-reactive materials
  private matBody!: THREE.MeshStandardMaterial;
  private matBodyDark!: THREE.MeshStandardMaterial;
  private matBelly!: THREE.MeshStandardMaterial;
  private matHorn!: THREE.MeshStandardMaterial;
  private matWing!: THREE.MeshStandardMaterial;
  private matEye!: THREE.MeshStandardMaterial;
  private matFireCore!: THREE.MeshBasicMaterial;
  private matFireOuter!: THREE.MeshBasicMaterial;

  // Shared obstacle materials & geometries
  private geoUnitBox = new THREE.BoxGeometry(1, 1, 1);
  private geoOrb = new THREE.OctahedronGeometry(0.38, 0);
  private geoGem = new THREE.OctahedronGeometry(0.36, 0);
  private geoShield = new THREE.TorusGeometry(0.34, 0.1, 8, 18);
  private geoFireball = new THREE.IcosahedronGeometry(0.24, 1);

  private matStone!: THREE.MeshStandardMaterial;
  private matStoneCap!: THREE.MeshStandardMaterial;
  private matRune!: THREE.MeshStandardMaterial;
  private matIceBarrier!: THREE.MeshStandardMaterial;
  private matTimberBarrier!: THREE.MeshStandardMaterial;
  private matImpBody!: THREE.MeshStandardMaterial;
  private matOrb!: THREE.MeshStandardMaterial;
  private matRubyGem!: THREE.MeshStandardMaterial;
  private matSapphireGem!: THREE.MeshStandardMaterial;
  private matDiamondGem!: THREE.MeshStandardMaterial;
  private matShield!: THREE.MeshStandardMaterial;

  // GPU-instanced particle pools (sparks, tumbling debris, smoke puffs)
  private sparkMesh!: THREE.InstancedMesh;
  private debrisMesh!: THREE.InstancedMesh;
  private smokeMesh!: THREE.InstancedMesh;
  private sparks: Spark3D[] = [];
  private debris: Debris3D[] = [];
  private smoke: Smoke3D[] = [];
  private sparkChannelAccum = 0;

  // Parallax backdrop meshes
  private groundStripes: THREE.Mesh[] = [];
  private mountains: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];

  // Gameplay entities
  private pillars: Pillar3D[] = [];
  private imps: Imp3D[] = [];
  private orbs: Orb3D[] = [];
  private gemList: Gem3D[] = [];
  private shieldPickups: Shield3D[] = [];
  private fireballs: Fireball3D[] = [];

  // Physics state
  private dragonY = 0.6;
  private dragonVy = 0;
  private dragonPitch = 0;
  private wingPhase = 0;
  private tailPhase = 0;
  private breatheTimer = 0;
  private fireCooldown = 0;
  private isChannelingFire = false;
  private streakTimer = 0;
  private spawnAccum = 0;
  private pillarCount = 0;
  private shakeTime = 0;
  private shakeDuration = 0.25;
  private shakeIntensity = 0;

  private resizeObserver: ResizeObserver;
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(
    container: HTMLElement,
    initialSkin: DragonSkin,
    onHudUpdate: (hud: HudSnapshot) => void,
    onGameOver: (result: RunResult) => void,
    onImpact?: (kind: 'barrier' | 'crash') => void
  ) {
    this.container = container;
    this.skin = initialSkin;
    this.onHudUpdate = onHudUpdate;
    this.onGameOver = onGameOver;
    this.onImpact = onImpact;

    // Renderer setup (throws if WebGL is unavailable so caller can fall back to 2D)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = isRendererSoftwareGl(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.FogExp2(0x0b1020, 0.022);

    const width = Math.max(container.clientWidth, 480);
    const height = Math.max(container.clientHeight, 320);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    this.camera.position.set(0.4, 0.6, 15.2);
    this.camera.lookAt(1.6, 0.3, 0);
    this.renderer.setSize(width, height, false);

    // Studio Environment Reflection (optional; degrades safely on constrained WebGL)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }

    this.initMaterials();
    this.initParticlePools();
    this.initLighting();
    this.initBackdrop();
    this.buildDragonModel();
    this.applySkinPalette(this.skin);

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore shader pre-compile failures; shaders compile lazily on first draw
      }
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.resetWorld('READY');
    this.startLoop();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 300);
    const height = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private initMaterials(): void {
    this.matBody = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.55,
      metalness: 0.15,
    });
    this.matBodyDark = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.65,
      metalness: 0.1,
    });
    this.matBelly = new THREE.MeshStandardMaterial({
      color: 0xfcd34d,
      roughness: 0.35,
      metalness: 0.35,
    });
    this.matHorn = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.28,
      metalness: 0.4,
    });
    this.matWing = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      roughness: 0.48,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    this.matEye = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    this.matFireCore = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    this.matFireOuter = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    this.matStone = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.82,
      metalness: 0.12,
    });
    this.matStoneCap = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.65,
      metalness: 0.25,
    });
    this.matRune = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    this.matIceBarrier = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.2,
      transparent: true,
      opacity: 0.88,
    });
    this.matTimberBarrier = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0x78350f,
      emissiveIntensity: 0.3,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.matImpBody = new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      emissive: 0x581c87,
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.2,
    });
    this.matOrb = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.7,
    });
    this.matRubyGem = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xbe123c,
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.6,
    });
    this.matSapphireGem = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.6,
    });
    this.matDiamondGem = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.5,
      roughness: 0.1,
      metalness: 0.85,
    });
    this.matShield = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.25,
      roughness: 0.15,
      metalness: 0.7,
    });
  }

  private initParticlePools(): void {
    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;
    this.sparkMesh.setColorAt(0, _color.setHex(0xffffff));
    this.scene.add(this.sparkMesh);

    const debrisGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.16,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;
    this.debrisMesh.setColorAt(0, _color.setHex(0xffffff));
    this.scene.add(this.debrisMesh);

    const smokeGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.count = 0;
    this.smokeMesh.setColorAt(0, _color.setHex(0x475569));
    this.scene.add(this.smokeMesh);
  }

  private initLighting(): void {
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x451a03, 0.75);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe4b5, 1.85);
    keyLight.position.set(6, 12, 10);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -14;
      keyLight.shadow.camera.right = 14;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-8, 6, -9);
    this.scene.add(rimLight);

    this.scene.add(this.fireLight);
  }

  private initBackdrop(): void {
    // Ground obsidian deck extending deep into Z
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.85,
      metalness: 0.15,
    });
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(64, 4, 24),
      groundMat
    );
    ground.position.set(0, WORLD_BOTTOM - 2, -2);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Glowing magma rim & scrolling ground bricks
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0xea580c,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(64, 0.14, 2.4), magmaMat);
    rim.position.set(0, WORLD_BOTTOM + 0.02, 0);
    this.scene.add(rim);

    const stripeGeo = new THREE.BoxGeometry(1.1, 0.12, 2.6);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.7,
    });
    for (let i = 0; i < 18; i++) {
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(-20 + i * 2.4, WORLD_BOTTOM + 0.03, 0);
      this.groundStripes.push(stripe);
      this.scene.add(stripe);
    }

    // Instanced twinkling background stars
    const starCount = 70;
    const starGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const starsMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
    for (let i = 0; i < starCount; i++) {
      _vec3.set(
        ((i * 19.3) % 44) - 22,
        ((i * 7.7) % 14) - 1,
        -16 - (i % 12)
      );
      const s = i % 4 === 0 ? 1.5 : 0.85;
      _mat4.compose(_vec3, _quat, new THREE.Vector3(s, s, s));
      starsMesh.setMatrixAt(i, _mat4);
    }
    starsMesh.computeBoundingSphere();
    this.scene.add(starsMesh);

    // Distant volcanic mountain silhouettes
    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0x161d31,
      roughness: 0.9,
      flatShading: true,
    });
    const lavaTipMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    for (let i = 0; i < 8; i++) {
      const mGroup = new THREE.Group();
      const h = 5 + (i % 3) * 2.4;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, h, 5), mtnMat);
      cone.position.y = h / 2;
      mGroup.add(cone);

      if (i % 2 === 0) {
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(0.65, 0.6, 5),
          lavaTipMat
        );
        cap.position.y = h - 0.15;
        mGroup.add(cap);
      }

      mGroup.position.set(-22 + i * 6.8, WORLD_BOTTOM, -13 - (i % 2) * 3);
      this.mountains.push(mGroup);
      this.scene.add(mGroup);
    }

    // Floating 3D voxel clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.9,
      transparent: true,
      opacity: 0.55,
    });
    for (let i = 0; i < 6; i++) {
      const cGroup = new THREE.Group();
      const main = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.1), cloudMat);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.9), cloudMat);
      top.position.y = 0.4;
      cGroup.add(main, top);
      cGroup.position.set(-18 + i * 7.2, 3.2 + (i % 3) * 1.1, -8 - (i % 3) * 2);
      this.clouds.push(cGroup);
      this.scene.add(cGroup);
    }
  }

  private buildDragonModel(): void {
    // 1. Primary Body Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.66), this.matBody);
    torso.castShadow = true;
    this.dragonGroup.add(torso);

    // 2. Armored Belly Plates
    const belly = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.22, 0.68),
      this.matBelly
    );
    belly.position.set(0.05, -0.24, 0);
    this.dragonGroup.add(belly);

    // 3. Neck & Head Block
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.48, 0.58), this.matBody);
    head.position.set(0.68, 0.24, 0);
    head.castShadow = true;
    this.dragonGroup.add(head);

    // 4. Upper Snout + Fangs
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.48), this.matBody);
    snout.position.set(1.08, 0.22, 0);
    this.dragonGroup.add(snout);

    // 5. Articulated Lower Jaw
    this.jawGroup.position.set(0.75, 0.04, 0);
    const lowerJaw = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.14, 0.44),
      this.matBodyDark
    );
    lowerJaw.position.set(0.22, -0.04, 0);
    this.jawGroup.add(lowerJaw);
    this.dragonGroup.add(this.jawGroup);

    // 6. Swept Horns (Left & Right)
    for (const zSign of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.46, 4), this.matHorn);
      horn.position.set(0.45, 0.6, zSign * 0.18);
      horn.rotation.z = 0.68;
      this.dragonGroup.add(horn);

      // Glowing Eyes
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), this.matEye);
      eye.position.set(0.86, 0.3, zSign * 0.28);
      this.dragonGroup.add(eye);
    }

    // 7. Dorsal Spines
    for (let i = 0; i < 3; i++) {
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.1), this.matHorn);
      spine.position.set(0.15 - i * 0.28, 0.38, 0);
      this.dragonGroup.add(spine);
    }

    // 8. Left & Right Articulated Wings (multi-segment bone + membrane)
    const buildWing = (zSign: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(-0.08, 0.24, zSign * 0.32);

      const bone = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.09, 0.92),
        this.matBodyDark
      );
      bone.position.set(0.02, 0, zSign * 0.46);
      pivot.add(bone);

      const membrane = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.06, 0.88),
        this.matWing
      );
      membrane.position.set(-0.18, -0.02, zSign * 0.46);
      membrane.castShadow = true;
      pivot.add(membrane);

      return pivot;
    };

    this.leftWingPivot = buildWing(-1);
    this.rightWingPivot = buildWing(1);
    this.dragonGroup.add(this.leftWingPivot, this.rightWingPivot);

    // 9. Articulated Tail & Barbed Tip
    this.tailGroup.position.set(-0.52, -0.04, 0);
    const tailSeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.22, 0.26),
      this.matBodyDark
    );
    tailSeg.position.set(-0.24, 0, 0);
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 4), this.matHorn);
    tailTip.position.set(-0.58, 0.04, 0);
    tailTip.rotation.z = Math.PI / 2;
    this.tailGroup.add(tailSeg, tailTip);
    this.dragonGroup.add(this.tailGroup);

    // 10. Legendary Crown & Orbiting Astral Halo (shown for Legendary / Astral Halo crest)
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.85,
    });
    const spikeOffsets = [-0.14, 0, 0.14];
    spikeOffsets.forEach((ox, idx) => {
      const h = idx === 1 ? 0.34 : 0.24;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.065, h, 4), crownMat);
      spire.position.set(0.68 + ox, 0.56 + (idx === 1 ? 0.04 : 0), 0);
      this.legendaryCrownGroup.add(spire);
    });
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.045, 8, 20),
      this.matEye
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0.68, 0.84, 0);
    this.legendaryCrownGroup.add(halo);
    this.dragonGroup.add(this.legendaryCrownGroup);

    // 11. Arcane Shield Protective Sphere
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.1,
      metalness: 0.3,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.dragonShieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 18, 14),
      bubbleMat
    );
    this.dragonShieldBubble.position.set(0.22, 0.05, 0);
    this.dragonShieldBubble.visible = false;
    this.dragonGroup.add(this.dragonShieldBubble);

    this.dragonGroup.position.set(DRAGON_X, this.dragonY, 0);
    this.scene.add(this.dragonGroup);
  }

  public setSkin(skin: DragonSkin): void {
    this.skin = skin;
    this.applySkinPalette(skin);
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

  private applySkinPalette(skin: DragonSkin): void {
    this.matBody.color.set(skin.palette.body);
    this.matBodyDark.color.set(skin.palette.bodyDark);
    this.matBelly.color.set(skin.palette.belly);
    this.matHorn.color.set(skin.palette.horn);
    this.matWing.color.set(skin.palette.wingHighlight);
    this.matEye.color.set(skin.palette.eye);
    this.matEye.emissive.set(skin.palette.eye);
    this.matFireCore.color.set(skin.palette.fireCore);
    this.matFireOuter.color.set(skin.palette.fireMid);
    this.fireLight.color.set(skin.palette.fireMid);
    this.legendaryCrownGroup.visible = skin.crestStyle === 'legendary';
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
    this.dragonY = 0.6;
    this.dragonVy = 0;
    this.dragonPitch = 0;
    this.wingPhase = 0;
    this.tailPhase = 0;
    this.breatheTimer = 0;
    this.fireCooldown = 0;
    this.isChannelingFire = false;
    this.spawnAccum = 4.4;
    this.pillarCount = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;

    for (const p of this.pillars) this.scene.remove(p.group);
    for (const imp of this.imps) this.scene.remove(imp.group);
    for (const orb of this.orbs) this.scene.remove(orb.mesh);
    for (const gem of this.gemList) this.scene.remove(gem.mesh);
    for (const sh of this.shieldPickups) this.scene.remove(sh.mesh);
    for (const fb of this.fireballs) this.scene.remove(fb.mesh);

    this.pillars = [];
    this.imps = [];
    this.orbs = [];
    this.gemList = [];
    this.shieldPickups = [];
    this.fireballs = [];
    this.sparks = [];
    this.debris = [];
    this.smoke = [];
    this.sparkChannelAccum = 0;
    this.sparkMesh.count = 0;
    this.debrisMesh.count = 0;
    this.smokeMesh.count = 0;

    this.dragonShieldBubble.visible = false;
    this.dragonGroup.visible = true;
    this.dragonGroup.position.set(DRAGON_X, this.dragonY, 0);
    this.dragonGroup.rotation.set(0, 0, 0);
    this.emitHud();
  }

  public startOrFlap(): void {
    if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      soundEngine.playResume();
      this.emitHud();
      return;
    }
    if (this.status === 'GAME_OVER') return;
    if (this.status === 'READY') {
      this.status = 'PLAYING';
    }
    this.dragonVy = 7.4;
    this.wingPhase = 0;
    soundEngine.playFlap();
    this.spawnSparks(DRAGON_X - 0.3, this.dragonY - 0.2, 4, this.skin.palette.wingHighlight);
    this.emitHud();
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

  public breatheFire(): void {
    if (this.status === 'READY') {
      if (this.fireCooldown <= 0) {
        this.fireCooldown = 0.16;
        this.spawnFireWave();
        soundEngine.playFireBreath();
      }
      return;
    }
    if (this.status !== 'PLAYING') return;
    if (this.fireCooldown > 0) return;
    if (this.fireEnergy < 18) {
      soundEngine.playEmptyFire();
      return;
    }

    this.fireEnergy = Math.max(0, this.fireEnergy - 22);
    this.fireCooldown = 0.15;
    this.spawnFireWave();
    soundEngine.playFireBreath();
    this.triggerShake(0.14, 0.12);
    this.emitHud();
  }

  private spawnFireWave(): void {
    this.breatheTimer = 0.26;
    const mouthX = DRAGON_X + Math.cos(this.dragonPitch) * 1.25;
    const mouthY = this.dragonY + Math.sin(this.dragonPitch) * 1.25 + 0.08;

    for (let i = 0; i < 6; i++) {
      const mat = i % 2 === 0 ? this.matFireCore : this.matFireOuter;
      const mesh = new THREE.Mesh(this.geoFireball, mat);
      const scale = i % 2 === 0 ? 0.8 : 1.15;
      mesh.scale.setScalar(scale);
      mesh.position.set(mouthX + i * 0.16, mouthY + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.25);
      this.scene.add(mesh);

      const angle = this.dragonPitch * 0.4 + (i - 2.5) * 0.065;
      const speed = 15 + (i % 3) * 1.8;
      this.fireballs.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + (Math.random() - 0.5) * 0.8,
        vz: (Math.random() - 0.5) * 1.1,
        life: 0.6,
      });
    }

    // Muzzle blast: layered glowing fire sparks & rising smoke
    const fireColors = [
      this.skin.palette.fireCore,
      this.skin.palette.fireMid,
      this.skin.palette.fireOuter,
      '#FEF08A',
    ];
    for (let i = 0; i < 18; i++) {
      if (this.sparks.length >= MAX_SPARKS) break;
      const cone = this.dragonPitch * 0.4 + (Math.random() - 0.5) * 0.9;
      const spd = 7.5 + Math.random() * 11.5;
      _color.set(fireColors[i % fireColors.length]);
      this.sparks.push({
        x: mouthX + (Math.random() - 0.5) * 0.25,
        y: mouthY + (Math.random() - 0.5) * 0.25,
        z: (Math.random() - 0.5) * 0.4,
        vx: Math.cos(cone) * spd,
        vy: Math.sin(cone) * spd + (Math.random() - 0.5) * 1.6,
        vz: (Math.random() - 0.5) * 3.8,
        life: 0.26 + Math.random() * 0.28,
        maxLife: 0.54,
        scale: 0.8 + Math.random() * 0.75,
        gravity: -1.8,
        drag: 2.2,
        r: _color.r,
        g: _color.g,
        b: _color.b,
      });
    }
    this.spawnSmokeBurst(mouthX + 0.25, mouthY, 4, '#475569', 0.65);
  }

  private spawnSparks(
    x: number,
    y: number,
    count: number,
    hexColor: string,
    speedScale = 1
  ): void {
    _color.set(hexColor);
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= MAX_SPARKS) break;
      const theta = Math.random() * Math.PI * 2;
      const spd = (2.8 + Math.random() * 6.5) * speedScale;
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 0.35,
        y: y + (Math.random() - 0.5) * 0.35,
        z: (Math.random() - 0.5) * 0.45,
        vx: Math.cos(theta) * spd,
        vy: Math.sin(theta) * spd,
        vz: (Math.random() - 0.5) * 5.2 * speedScale,
        life: 0.28 + Math.random() * 0.32,
        maxLife: 0.6,
        scale: 0.75 + Math.random() * 0.7,
        gravity: 4.5,
        drag: 2.4,
        r: _color.r,
        g: _color.g,
        b: _color.b,
      });
    }
  }

  private spawnSmokeBurst(
    x: number,
    y: number,
    count: number,
    hexColor: string,
    scale = 1
  ): void {
    _color.set(hexColor);
    for (let i = 0; i < count; i++) {
      if (this.smoke.length >= MAX_SMOKE) break;
      this.smoke.push({
        x: x + (Math.random() - 0.5) * 0.4,
        y: y + (Math.random() - 0.5) * 0.4,
        z: (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 0.8 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 2.0,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        baseScale: (0.7 + Math.random() * 0.55) * scale,
        r: _color.r,
        g: _color.g,
        b: _color.b,
      });
    }
  }

  private spawnDebrisBurst(
    x: number,
    y: number,
    spanY: number,
    palette: string[],
    shape: 'shard' | 'plank' | 'chunk'
  ): void {
    const count = shape === 'chunk' ? 18 : 24;
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= MAX_DEBRIS) break;
      const offsetY = (Math.random() - 0.5) * spanY;
      _color.set(palette[i % palette.length]);

      let sx = 0.7 + Math.random() * 0.7;
      let sy = 0.7 + Math.random() * 0.7;
      let sz = 0.7 + Math.random() * 0.7;
      if (shape === 'plank') {
        sx = 0.45 + Math.random() * 0.45;
        sy = 1.2 + Math.random() * 0.9;
        sz = 0.45 + Math.random() * 0.45;
      } else if (shape === 'shard') {
        sx = 0.5 + Math.random() * 0.55;
        sy = 0.9 + Math.random() * 0.95;
        sz = 0.25 + Math.random() * 0.35;
      }

      this.debris.push({
        x: x + (Math.random() - 0.5) * 0.35,
        y: y + offsetY,
        z: (Math.random() - 0.5) * 0.55,
        vx: (Math.random() - 0.25) * 7.5,
        vy: 1.5 + Math.random() * 5.2 + offsetY * 1.4,
        vz: (Math.random() - 0.5) * 6.5,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        vrz: (Math.random() - 0.5) * 14,
        sx,
        sy,
        sz,
        life: 0.65 + Math.random() * 0.55,
        maxLife: 1.2,
        bounce: true,
        r: _color.r,
        g: _color.g,
        b: _color.b,
      });
    }
  }

  private triggerShake(intensity: number, durationSec: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, durationSec);
    this.shakeDuration = Math.max(this.shakeDuration, durationSec);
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

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const delta = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.05);
      this.lastTime = now;

      try {
        this.update(delta);
        this.renderer.render(this.scene, this.camera);
      } catch {
        // Keep animation loop alive even if a transient WebGL frame throws
      }

      if (!this.disposed) {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    if (this.status === 'PAUSED') return;

    this.tailPhase += dt * 7;
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.breatheTimer > 0) {
      this.breatheTimer = Math.max(0, this.breatheTimer - dt);
      // Continuous sizzling jaw sparks while breathing fire
      this.sparkChannelAccum += dt * 45;
      while (this.sparkChannelAccum >= 1) {
        this.sparkChannelAccum -= 1;
        if (this.sparks.length < MAX_SPARKS) {
          const mouthX = DRAGON_X + Math.cos(this.dragonPitch) * 1.22;
          const mouthY = this.dragonY + Math.sin(this.dragonPitch) * 1.22 + 0.08;
          _color.set(
            Math.random() > 0.45
              ? this.skin.palette.fireCore
              : this.skin.palette.fireMid
          );
          this.sparks.push({
            x: mouthX,
            y: mouthY + (Math.random() - 0.5) * 0.22,
            z: (Math.random() - 0.5) * 0.28,
            vx: 7.5 + Math.random() * 8.5,
            vy: (Math.random() - 0.5) * 4.2,
            vz: (Math.random() - 0.5) * 3.0,
            life: 0.2 + Math.random() * 0.18,
            maxLife: 0.38,
            scale: 0.65 + Math.random() * 0.55,
            gravity: -1.4,
            drag: 2.5,
            r: _color.r,
            g: _color.g,
            b: _color.b,
          });
        }
      }
    }

    // Jaw & Fire Light animation
    const targetJaw = this.breatheTimer > 0 ? -0.58 : 0;
    this.jawGroup.rotation.z = THREE.MathUtils.damp(
      this.jawGroup.rotation.z,
      targetJaw,
      18,
      dt
    );
    this.fireLight.intensity = this.breatheTimer > 0 ? 4.5 : 0;
    this.fireLight.position.set(DRAGON_X + 1.5, this.dragonY + 0.1, 0.8);

    // Tail swish & Legendary halo animation
    this.tailGroup.rotation.z = Math.sin(this.tailPhase) * 0.18;
    if (this.legendaryCrownGroup.visible) {
      this.legendaryCrownGroup.position.y = Math.sin(this.tailPhase * 0.8) * 0.04;
    }
    this.dragonShieldBubble.visible = this.hasShield;
    if (this.hasShield) {
      this.dragonShieldBubble.rotation.y += dt * 1.8;
    }

    // Camera shake decay
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const taper = this.shakeTime / Math.max(0.01, this.shakeDuration);
      const mag = this.shakeIntensity * taper;
      const sx = (Math.random() - 0.5) * mag;
      const sy = (Math.random() - 0.5) * mag;
      this.camera.position.x = 0.4 + sx;
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 0.6 + this.dragonY * 0.16, 6, dt) + sy;
      if (this.shakeTime === 0) {
        this.shakeIntensity = 0;
      }
    } else {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 0.4, 10, dt);
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        0.6 + this.dragonY * 0.16,
        6,
        dt
      );
    }

    // Update particles & fireballs
    this.updateParticles(dt);

    if (this.status === 'READY') {
      this.scrollBackdrop(dt, 2.4);
      this.wingPhase += dt * 9;
      const flapAngle = Math.sin(this.wingPhase) * 0.75;
      this.leftWingPivot.rotation.x = flapAngle;
      this.rightWingPivot.rotation.x = -flapAngle;
      this.dragonY = 0.6 + Math.sin(performance.now() * 0.004) * 0.35;
      this.dragonGroup.position.y = this.dragonY;
      this.dragonGroup.rotation.z = 0;
      this.updateFireballs(dt, false);
      return;
    }

    if (this.status === 'GAME_OVER') {
      if (this.dragonY > WORLD_BOTTOM + 0.45) {
        this.dragonVy -= 22 * dt;
        this.dragonY = Math.max(WORLD_BOTTOM + 0.45, this.dragonY + this.dragonVy * dt);
        this.dragonPitch = Math.max(-1.2, this.dragonPitch - 3.5 * dt);
        this.dragonGroup.position.y = this.dragonY;
        this.dragonGroup.rotation.z = this.dragonPitch;
      }
      this.updateFireballs(dt, false);
      return;
    }

    // --- ACTIVE PLAYING ---
    if (
      this.isChannelingFire &&
      this.fireCooldown <= 0 &&
      this.fireEnergy >= 18
    ) {
      this.breatheFire();
    }

    const baseSpeed = Math.min(4.6 + this.score * 0.05, 7.6);
    const speed = this.speedMode === 'turbo' ? baseSpeed * 1.28 : baseSpeed;
    this.scrollBackdrop(dt, speed);

    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
      this.dragonGroup.visible = Math.floor(this.invulnerableTimer * 15) % 2 === 0;
    } else {
      this.dragonGroup.visible = true;
    }

    // Passive fire recharge
    const prevE = Math.round(this.fireEnergy);
    this.fireEnergy = Math.min(100, this.fireEnergy + 24 * dt);
    if (Math.round(this.fireEnergy) !== prevE) {
      this.emitHud();
    }

    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0 && this.burnStreak > 0) {
        this.burnStreak = 0;
        this.emitHud();
      }
    }

    // Dragon gravity & pitch
    this.dragonVy = Math.max(-12, this.dragonVy - 20.5 * dt);
    this.dragonY += this.dragonVy * dt;

    if (this.dragonY > WORLD_TOP) {
      this.dragonY = WORLD_TOP;
      if (this.dragonVy > 0) this.dragonVy = 0;
    }
    if (this.dragonY <= WORLD_BOTTOM + 0.42) {
      this.dragonY = WORLD_BOTTOM + 0.42;
      this.handleCrash();
      return;
    }

    const targetPitch = THREE.MathUtils.clamp(this.dragonVy * 0.065, -0.85, 0.48);
    this.dragonPitch = THREE.MathUtils.damp(this.dragonPitch, targetPitch, 14, dt);

    this.dragonGroup.position.set(DRAGON_X, this.dragonY, 0);
    this.dragonGroup.rotation.z = this.dragonPitch;

    this.wingPhase += dt * (this.dragonVy > 0 ? 18 : 9.5);
    const flapAngle = Math.sin(this.wingPhase) * 0.85;
    this.leftWingPivot.rotation.x = flapAngle;
    this.rightWingPivot.rotation.x = -flapAngle;

    // Spawn pillars
    this.spawnAccum += speed * dt;
    const spacing = Math.max(5.5, 6.7 - this.score * 0.015);
    if (this.spawnAccum >= spacing) {
      this.spawnAccum = 0;
      this.spawnPillar();
    }

    // Pillars & collision
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      p.x -= speed * dt;
      p.group.position.x = p.x;

      if (!p.passed && p.x + p.width / 2 < DRAGON_X) {
        p.passed = true;
        this.score += this.scalePoints(1);
        this.fireEnergy = Math.min(100, this.fireEnergy + 16);
        soundEngine.playScore();
        this.emitHud();
      }

      const halfW = p.width / 2;
      if (this.invulnerableTimer <= 0 && DRAGON_X + 0.52 > p.x - halfW && DRAGON_X - 0.52 < p.x + halfW) {
        const gapTop = p.gapY + p.gapHeight / 2;
        const gapBot = p.gapY - p.gapHeight / 2;
        if (this.dragonY + 0.34 > gapTop || this.dragonY - 0.34 < gapBot) {
          if (this.tryShieldSave(p.gapY)) {
            continue;
          }
          this.handleCrash();
          return;
        }
        if (p.hasBarrier && p.barrierIntact) {
          if (DRAGON_X + 0.5 > p.x - 0.28 && DRAGON_X - 0.5 < p.x + 0.28) {
            if (this.tryShieldSave(p.gapY)) {
              p.barrierIntact = false;
              if (p.barrierMesh) {
                p.group.remove(p.barrierMesh);
                p.barrierMesh = null;
              }
              this.spawnSparks(p.x, p.gapY, 14, '#38BDF8', 1.2);
              continue;
            }
            this.handleCrash();
            return;
          }
        }
      }

      if (p.x < -14) {
        this.scene.remove(p.group);
        this.pillars.splice(i, 1);
      }
    }

    // Orbs
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      if (orb.collected) {
        this.scene.remove(orb.mesh);
        this.orbs.splice(i, 1);
        continue;
      }
      orb.x -= speed * dt;
      orb.phase += dt * 4;
      orb.y = orb.baseY + Math.sin(orb.phase) * 0.35;
      orb.mesh.position.set(orb.x, orb.y, 0);
      orb.mesh.rotation.y += dt * 3;

      if (
        Math.abs(orb.x - DRAGON_X) < 0.9 &&
        Math.abs(orb.y - this.dragonY) < 0.75
      ) {
        orb.collected = true;
        this.score += this.scalePoints(2);
        this.fireEnergy = Math.min(100, this.fireEnergy + 35);
        soundEngine.playOrbCollect();
        this.spawnSparks(orb.x, orb.y, 12, '#FACC15');
        this.emitHud();
      }

      if (orb.x < -14) {
        this.scene.remove(orb.mesh);
        this.orbs.splice(i, 1);
      }
    }

    // Collectible 3D Crystal Gems
    for (let i = this.gemList.length - 1; i >= 0; i--) {
      const gem = this.gemList[i];
      if (gem.collected) {
        this.scene.remove(gem.mesh);
        this.gemList.splice(i, 1);
        continue;
      }
      gem.x -= speed * dt;
      gem.phase += dt * 4.5;
      gem.y = gem.baseY + Math.sin(gem.phase) * 0.25;
      gem.mesh.position.set(gem.x, gem.y, 0);
      gem.mesh.rotation.y += dt * 3.4;

      if (
        Math.abs(gem.x - DRAGON_X) < 0.92 &&
        Math.abs(gem.y - this.dragonY) < 0.78
      ) {
        gem.collected = true;
        const gemCount = gem.kind === 'diamond' ? 2 : 1;
        const basePts = gem.kind === 'diamond' ? 5 : gem.kind === 'sapphire' ? 3 : 2;
        this.gems += gemCount;
        this.score += this.scalePoints(basePts);
        this.fireEnergy = Math.min(100, this.fireEnergy + 15);
        soundEngine.playGemCollect(gem.kind);
        const sparkHex =
          gem.kind === 'diamond'
            ? '#E0F2FE'
            : gem.kind === 'sapphire'
            ? '#38BDF8'
            : '#F43F5E';
        this.spawnSparks(gem.x, gem.y, 14, sparkHex);
        this.emitHud();
      }

      if (gem.x < -14) {
        this.scene.remove(gem.mesh);
        this.gemList.splice(i, 1);
      }
    }

    // Collectible 3D Arcane Shields
    for (let i = this.shieldPickups.length - 1; i >= 0; i--) {
      const sh = this.shieldPickups[i];
      if (sh.collected) {
        this.scene.remove(sh.mesh);
        this.shieldPickups.splice(i, 1);
        continue;
      }
      sh.x -= speed * dt;
      sh.phase += dt * 3.8;
      sh.y = sh.baseY + Math.sin(sh.phase) * 0.28;
      sh.mesh.position.set(sh.x, sh.y, 0);
      sh.mesh.rotation.y += dt * 2.6;
      sh.mesh.rotation.x += dt * 1.4;

      if (
        Math.abs(sh.x - DRAGON_X) < 0.95 &&
        Math.abs(sh.y - this.dragonY) < 0.8
      ) {
        sh.collected = true;
        this.hasShield = true;
        soundEngine.playShield();
        this.spawnSparks(sh.x, sh.y, 16, '#38BDF8');
        this.emitHud();
      }

      if (sh.x < -14) {
        this.scene.remove(sh.mesh);
        this.shieldPickups.splice(i, 1);
      }
    }

    // Imps
    for (let i = this.imps.length - 1; i >= 0; i--) {
      const imp = this.imps[i];
      if (!imp.alive) {
        this.scene.remove(imp.group);
        this.imps.splice(i, 1);
        continue;
      }
      imp.x -= (speed + 1.1) * dt;
      imp.phase += dt * 3.8;
      imp.y = imp.baseY + Math.sin(imp.phase) * 0.75;
      imp.group.position.set(imp.x, imp.y, 0);

      const wingA = Math.sin(imp.phase * 3) * 0.65;
      imp.leftWing.rotation.x = wingA;
      imp.rightWing.rotation.x = -wingA;

      if (
        this.invulnerableTimer <= 0 &&
        Math.abs(imp.x - DRAGON_X) < 0.85 &&
        Math.abs(imp.y - this.dragonY) < 0.7
      ) {
        if (this.tryShieldSave()) {
          imp.alive = false;
          this.spawnSparks(imp.x, imp.y, 16, '#38BDF8');
          continue;
        }
        this.handleCrash();
        return;
      }

      if (imp.x < -14) {
        this.scene.remove(imp.group);
        this.imps.splice(i, 1);
      }
    }

    this.updateFireballs(dt, true);
  }

  private scrollBackdrop(dt: number, speed: number): void {
    for (const s of this.groundStripes) {
      s.position.x -= speed * dt;
      if (s.position.x < -21.6) {
        s.position.x += 18 * 2.4;
      }
    }
    for (const m of this.mountains) {
      m.position.x -= speed * 0.16 * dt;
      if (m.position.x < -26) {
        m.position.x += 8 * 6.8;
      }
    }
    for (const c of this.clouds) {
      c.position.x -= speed * 0.3 * dt;
      if (c.position.x < -22) {
        c.position.x += 6 * 7.2;
      }
    }
  }

  private spawnPillar(): void {
    this.pillarCount += 1;
    const gapHeight = Math.max(2.9, 3.55 - this.score * 0.008);
    const minY = WORLD_BOTTOM + 1.4 + gapHeight / 2;
    const maxY = WORLD_TOP - 1.1 - gapHeight / 2;
    const gapY = minY + Math.random() * (maxY - minY);

    const width = 1.45;
    const group = new THREE.Group();
    group.position.set(14, 0, 0);

    const topBottomY = gapY + gapHeight / 2;
    const topH = Math.max(0.6, WORLD_TOP + 3 - topBottomY);
    const topShaft = new THREE.Mesh(this.geoUnitBox, this.matStone);
    topShaft.scale.set(width, topH, 1.45);
    topShaft.position.y = topBottomY + topH / 2;
    topShaft.castShadow = true;
    topShaft.receiveShadow = true;
    group.add(topShaft);

    const topCap = new THREE.Mesh(this.geoUnitBox, this.matStoneCap);
    topCap.scale.set(width + 0.28, 0.48, 1.68);
    topCap.position.y = topBottomY + 0.24;
    group.add(topCap);

    const topRune = new THREE.Mesh(this.geoUnitBox, this.matRune);
    topRune.scale.set(0.24, 0.2, 1.72);
    topRune.position.y = topBottomY + 0.24;
    group.add(topRune);

    const botTopY = gapY - gapHeight / 2;
    const botH = Math.max(0.6, botTopY - WORLD_BOTTOM);
    const botShaft = new THREE.Mesh(this.geoUnitBox, this.matStone);
    botShaft.scale.set(width, botH, 1.45);
    botShaft.position.y = WORLD_BOTTOM + botH / 2;
    botShaft.castShadow = true;
    botShaft.receiveShadow = true;
    group.add(botShaft);

    const botCap = new THREE.Mesh(this.geoUnitBox, this.matStoneCap);
    botCap.scale.set(width + 0.28, 0.48, 1.68);
    botCap.position.y = botTopY - 0.24;
    group.add(botCap);

    const botRune = new THREE.Mesh(this.geoUnitBox, this.matRune);
    botRune.scale.set(0.24, 0.2, 1.72);
    botRune.position.y = botTopY - 0.24;
    group.add(botRune);

    const hasBarrier =
      this.pillarCount >= 2 && (this.pillarCount % 2 === 0 || Math.random() < 0.35);
    const barrierKind: 'ice' | 'timber' = this.pillarCount % 4 === 0 ? 'ice' : 'timber';
    let barrierMesh: THREE.Mesh | null = null;

    if (hasBarrier) {
      barrierMesh = new THREE.Mesh(
        this.geoUnitBox,
        barrierKind === 'ice' ? this.matIceBarrier : this.matTimberBarrier
      );
      barrierMesh.scale.set(0.42, gapHeight - 0.1, 1.15);
      barrierMesh.position.y = gapY;
      group.add(barrierMesh);
    }

    this.scene.add(group);
    this.pillars.push({
      group,
      x: 14,
      gapY,
      gapHeight,
      width,
      passed: false,
      hasBarrier,
      barrierIntact: hasBarrier,
      barrierKind,
      barrierMesh,
    });

    // Spawn faceted 3D Gem inside open pillar gap
    if (!hasBarrier && Math.random() < 0.75) {
      const roll = Math.random();
      const kind: GemKind3D = roll > 0.85 ? 'diamond' : roll > 0.45 ? 'sapphire' : 'ruby';
      const mat =
        kind === 'diamond'
          ? this.matDiamondGem
          : kind === 'sapphire'
          ? this.matSapphireGem
          : this.matRubyGem;
      const gemMesh = new THREE.Mesh(this.geoGem, mat);
      gemMesh.scale.set(0.85, 1.35, 0.85);
      const baseY = gapY + (Math.random() - 0.5) * (gapHeight * 0.35);
      gemMesh.position.set(14.0, baseY, 0);
      this.scene.add(gemMesh);
      this.gemList.push({
        mesh: gemMesh,
        x: 14.0,
        baseY,
        y: baseY,
        phase: Math.random() * Math.PI * 2,
        kind,
        collected: false,
      });
    }

    // Spawn Imp, Arcane Shield (when unshielded), or Golden Orb between pillars
    if (this.pillarCount >= 3 && Math.random() < 0.45) {
      const impGroup = new THREE.Group();
      const body = new THREE.Mesh(this.geoUnitBox, this.matImpBody);
      body.scale.set(0.6, 0.6, 0.6);
      const lWing = new THREE.Mesh(this.geoUnitBox, this.matImpBody);
      lWing.scale.set(0.3, 0.08, 0.6);
      lWing.position.set(-0.08, 0.15, -0.45);
      const rWing = new THREE.Mesh(this.geoUnitBox, this.matImpBody);
      rWing.scale.set(0.3, 0.08, 0.6);
      rWing.position.set(-0.08, 0.15, 0.45);
      const eye = new THREE.Mesh(this.geoUnitBox, this.matRune);
      eye.scale.set(0.14, 0.12, 0.64);
      eye.position.set(-0.22, 0.08, 0);
      impGroup.add(body, lWing, rWing, eye);

      const baseY = -1.6 + Math.random() * 4.8;
      impGroup.position.set(17.4, baseY, 0);
      this.scene.add(impGroup);
      this.imps.push({
        group: impGroup,
        leftWing: lWing,
        rightWing: rWing,
        x: 17.4,
        baseY,
        y: baseY,
        phase: Math.random() * Math.PI * 2,
        alive: true,
      });
    } else if (!this.hasShield && this.shieldPickups.length === 0 && this.pillarCount >= 3 && Math.random() < 0.24) {
      const shMesh = new THREE.Mesh(this.geoShield, this.matShield);
      const baseY = -1.2 + Math.random() * 4.2;
      shMesh.position.set(17.2, baseY, 0);
      this.scene.add(shMesh);
      this.shieldPickups.push({
        mesh: shMesh,
        x: 17.2,
        baseY,
        y: baseY,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    } else if (this.pillarCount >= 2 && Math.random() < 0.42) {
      const orbMesh = new THREE.Mesh(this.geoOrb, this.matOrb);
      const baseY = -1.4 + Math.random() * 4.5;
      orbMesh.position.set(17.2, baseY, 0);
      this.scene.add(orbMesh);
      this.orbs.push({
        mesh: orbMesh,
        x: 17.2,
        baseY,
        y: baseY,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    }
  }

  private updateFireballs(dt: number, checkHits: boolean): void {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.mesh.position.x += fb.vx * dt;
      fb.mesh.position.y += fb.vy * dt;
      fb.mesh.position.z += fb.vz * dt;
      fb.life -= dt;

      // Shed trailing fire sparks & smoke wisps from flying fireballs
      if (Math.random() < Math.min(0.85, dt * 36) && this.sparks.length < MAX_SPARKS) {
        _color.set(
          Math.random() > 0.35
            ? this.skin.palette.fireOuter
            : this.skin.palette.fireCore
        );
        this.sparks.push({
          x: fb.mesh.position.x - 0.12,
          y: fb.mesh.position.y + (Math.random() - 0.5) * 0.22,
          z: fb.mesh.position.z + (Math.random() - 0.5) * 0.22,
          vx: -1.8 + Math.random() * 2.2,
          vy: (Math.random() - 0.5) * 2.4,
          vz: (Math.random() - 0.5) * 2.0,
          life: 0.2 + Math.random() * 0.16,
          maxLife: 0.36,
          scale: 0.55 + Math.random() * 0.45,
          gravity: -1.5,
          drag: 2.0,
          r: _color.r,
          g: _color.g,
          b: _color.b,
        });
      }

      let hit = false;
      if (checkHits) {
        const fx = fb.mesh.position.x;
        const fy = fb.mesh.position.y;

        for (const p of this.pillars) {
          if (!p.hasBarrier || !p.barrierIntact || !p.barrierMesh) continue;
          if (
            Math.abs(fx - p.x) < 0.45 &&
            fy >= p.gapY - p.gapHeight / 2 &&
            fy <= p.gapY + p.gapHeight / 2
          ) {
            p.barrierIntact = false;
            p.group.remove(p.barrierMesh);
            p.barrierMesh = null;
            const isIce = p.barrierKind === 'ice';
            this.spawnSparks(fx, fy, 10, this.skin.palette.fireCore, 1.1);
            this.registerBurnKill(
              2,
              p.x,
              p.gapY,
              isIce ? '#38BDF8' : '#F59E0B',
              isIce
                ? ['#38BDF8', '#7DD3FC', '#E0F2FE', '#0284C7']
                : ['#78350F', '#B45309', '#F59E0B', '#292524'],
              isIce ? 'shard' : 'plank',
              p.gapHeight * 0.85
            );
            hit = true;
            break;
          }
        }

        if (!hit) {
          for (const imp of this.imps) {
            if (!imp.alive) continue;
            if (Math.abs(fx - imp.x) < 0.68 && Math.abs(fy - imp.y) < 0.68) {
              imp.alive = false;
              this.spawnSparks(fx, fy, 10, this.skin.palette.fireCore, 1.1);
              this.registerBurnKill(
                3,
                imp.x,
                imp.y,
                '#C084FC',
                ['#9333EA', '#C084FC', '#3B0764', '#FDE047'],
                'chunk',
                0.85
              );
              hit = true;
              break;
            }
          }
        }
      }

      if (hit || fb.life <= 0 || fb.mesh.position.x > 16) {
        this.scene.remove(fb.mesh);
        this.fireballs.splice(i, 1);
      }
    }
  }

  private registerBurnKill(
    basePoints: number,
    x: number,
    y: number,
    sparkColor: string,
    debrisPalette: string[],
    debrisShape: 'shard' | 'plank' | 'chunk',
    spanY: number
  ): void {
    this.burnStreak = Math.min(4, this.burnStreak + 1);
    this.maxBurnStreak = Math.max(this.maxBurnStreak, this.burnStreak);
    this.streakTimer = 4.2;
    const points = this.scalePoints(
      basePoints + (this.burnStreak > 1 ? this.burnStreak : 0)
    );

    this.score += points;
    this.obstaclesBurned += 1;
    this.fireEnergy = Math.min(100, this.fireEnergy + 24);
    soundEngine.playBurnTarget(this.burnStreak);
    this.triggerShake(0.32, 0.2);
    this.onImpact?.('barrier');

    // Rich impact: glowing sparks, fire core sparks, smoke, and tumbling debris
    this.spawnSparks(x, y, 16, sparkColor, 1.2);
    this.spawnSparks(x, y, 12, this.skin.palette.fireMid, 1.35);
    this.spawnSmokeBurst(
      x,
      y,
      debrisShape === 'chunk' ? 6 : 8,
      debrisShape === 'chunk' ? '#4C1D95' : '#475569',
      1.15
    );
    this.spawnDebrisBurst(x, y, spanY, debrisPalette, debrisShape);
    this.emitHud();
  }

  private updateParticles(dt: number): void {
    // 1. Update Glowing Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const pt = this.sparks[i];
      const damp = Math.exp(-pt.drag * dt);
      pt.vx *= damp;
      pt.vy *= damp;
      pt.vz *= damp;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vy -= pt.gravity * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.sparks[i] = this.sparks[this.sparks.length - 1];
        this.sparks.pop();
      }
    }
    this.sparkMesh.count = this.sparks.length;
    for (let i = 0; i < this.sparks.length; i++) {
      const pt = this.sparks[i];
      const ratio = Math.max(0.05, pt.life / pt.maxLife);
      _dummy.position.set(pt.x, pt.y, pt.z);
      _dummy.rotation.set(0, 0, Math.atan2(pt.vy, pt.vx));
      _dummy.scale.set(
        pt.scale * (0.4 + 1.15 * ratio),
        pt.scale * (0.28 + 0.65 * ratio),
        pt.scale * (0.28 + 0.65 * ratio)
      );
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(pt.r, pt.g, pt.b);
      this.sparkMesh.setColorAt(i, _color);
    }
    if (this.sparks.length > 0) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) {
        this.sparkMesh.instanceColor.needsUpdate = true;
      }
    }

    // 2. Update Tumbling & Ground-Bouncing Debris
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const pt = this.debris[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vy -= 19.5 * dt;
      pt.rx += pt.vrx * dt;
      pt.ry += pt.vry * dt;
      pt.rz += pt.vrz * dt;
      if (pt.bounce && pt.y <= WORLD_BOTTOM + 0.14) {
        pt.y = WORLD_BOTTOM + 0.14;
        pt.vy = Math.abs(pt.vy) * 0.42;
        pt.vx *= 0.72;
        pt.vz *= 0.72;
        pt.bounce = false;
      }
      pt.life -= dt;
      if (pt.life <= 0) {
        this.debris[i] = this.debris[this.debris.length - 1];
        this.debris.pop();
      }
    }
    this.debrisMesh.count = this.debris.length;
    for (let i = 0; i < this.debris.length; i++) {
      const pt = this.debris[i];
      const fade = Math.min(1, (pt.life / pt.maxLife) * 2.4);
      _dummy.position.set(pt.x, pt.y, pt.z);
      _dummy.rotation.set(pt.rx, pt.ry, pt.rz);
      _dummy.scale.set(pt.sx * fade, pt.sy * fade, pt.sz * fade);
      _dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(pt.r, pt.g, pt.b);
      this.debrisMesh.setColorAt(i, _color);
    }
    if (this.debris.length > 0) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) {
        this.debrisMesh.instanceColor.needsUpdate = true;
      }
    }

    // 3. Update Rising Smoke Puffs
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const pt = this.smoke[i];
      const damp = Math.exp(-2.6 * dt);
      pt.vx *= damp;
      pt.vz *= damp;
      pt.vy += 2.2 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.smoke[i] = this.smoke[this.smoke.length - 1];
        this.smoke.pop();
      }
    }
    this.smokeMesh.count = this.smoke.length;
    for (let i = 0; i < this.smoke.length; i++) {
      const pt = this.smoke[i];
      const progress = 1 - pt.life / pt.maxLife;
      const s =
        pt.baseScale *
        (progress < 0.35
          ? 0.55 + progress * 2.1
          : Math.max(0.05, 1.28 * (1 - (progress - 0.35) / 0.65)));
      _dummy.position.set(pt.x, pt.y, pt.z);
      _dummy.rotation.set(progress * 1.4, progress * 1.1, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(pt.r, pt.g, pt.b);
      this.smokeMesh.setColorAt(i, _color);
    }
    if (this.smoke.length > 0) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      if (this.smokeMesh.instanceColor) {
        this.smokeMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private tryShieldSave(targetY?: number): boolean {
    if (!this.hasShield) return false;
    this.hasShield = false;
    this.shieldSaves += 1;
    this.invulnerableTimer = 1.35;
    this.dragonVy = 5.4;
    if (typeof targetY === 'number') {
      this.dragonY = targetY;
    }
    this.dragonShieldBubble.visible = false;
    this.triggerShake(0.34, 0.22);
    this.onImpact?.('barrier');
    soundEngine.playShieldBreak();
    this.spawnSparks(DRAGON_X, this.dragonY, 26, '#38BDF8', 1.3);
    this.spawnDebrisBurst(
      DRAGON_X,
      this.dragonY,
      0.8,
      ['#38BDF8', '#E0F2FE', '#0284C7'],
      'shard'
    );
    this.emitHud();
    return true;
  }

  private handleCrash(): void {
    if (this.status === 'GAME_OVER') return;
    if (this.hasShield && this.tryShieldSave(WORLD_BOTTOM + 1.4)) {
      return;
    }
    this.dragonGroup.visible = true;
    this.status = 'GAME_OVER';
    this.isChannelingFire = false;
    this.dragonVy = 4.2;
    this.triggerShake(0.46, 0.3);
    this.onImpact?.('crash');
    soundEngine.playCrash();
    this.spawnSparks(DRAGON_X, this.dragonY, 22, this.skin.palette.fireMid, 1.25);
    this.spawnDebrisBurst(
      DRAGON_X,
      this.dragonY,
      0.8,
      [
        this.skin.palette.body,
        this.skin.palette.bodyDark,
        this.skin.palette.horn,
        this.skin.palette.fireMid,
      ],
      'chunk'
    );
    this.spawnSmokeBurst(DRAGON_X, this.dragonY, 8, '#334155', 1.2);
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

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.envRT?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
