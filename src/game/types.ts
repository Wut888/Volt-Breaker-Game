export type GameStatus = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'arcade' | 'boss_trial';

export type EndOutcome = 'victory' | 'defeat';

export type BrickKind = 'standard' | 'armored' | 'nova' | 'sentinel' | 'bumper';

export type PowerUpKind = 'multiball' | 'laser' | 'wide' | 'pierce' | 'life';

export type BossArchetype = 'aegis_warden' | 'prism_hydra' | 'overlord_nexus';

export interface TrailPoint {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  docked: boolean;
  dockOffset: number;
  pierce: boolean;
  hitFlash: number;
  squashX: number;
  squashY: number;
  trail: TrailPoint[];
  trailHead: number;
  trailCount: number;
}

export interface Paddle {
  x: number;
  y: number;
  width: number;
  baseWidth: number;
  height: number;
  vx: number;
  targetX: number | null;
  squashX: number;
  squashY: number;
  hitFlash: number;
  stunTimer: number;
  laserCooldown: number;
  muzzleFlash: number;
}

export interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BrickKind;
  hp: number;
  maxHp: number;
  color: string;
  accent: string;
  points: number;
  hitFlash: number;
  vx: number;
  minX: number;
  maxX: number;
  alive: boolean;
  koTimer: number;
}

export interface PowerUpCapsule {
  id: number;
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  kind: PowerUpKind;
  pulse: number;
  alive: boolean;
}

export interface LaserBolt {
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  alive: boolean;
}

export interface BossShield {
  offsetX: number;
  offsetY: number;
  w: number;
  h: number;
  orbitAngle: number;
  orbitSpeed: number;
  orbitRadiusX: number;
  orbitRadiusY: number;
  hitFlash: number;
}

export interface BossProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alive: boolean;
  color: string;
}

export interface BossBeam {
  x: number;
  width: number;
  phase: 'telegraph' | 'active' | 'fade';
  timer: number;
  duration: number;
}

export interface BossEntity {
  archetype: BossArchetype;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  baseY: number;
  hp: number;
  maxHp: number;
  ghostHp: number;
  phase: 1 | 2;
  hitFlash: number;
  moveTimer: number;
  attackTimer: number;
  telegraphTimer: number;
  telegraphKind: 'none' | 'volley' | 'beam' | 'barrage';
  telegraphTargets: number[];
  shields: BossShield[];
  koTimer: number;
  defeated: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
  kind: 'spark' | 'shard' | 'glow';
  angle: number;
  vAngle: number;
}

export interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface ActivePowerUpTimers {
  laser: number;
  wide: number;
  pierce: number;
}

export interface HudSnapshot {
  status: GameStatus;
  mode: GameMode;
  score: number;
  bestScore: number;
  stage: number;
  stageName: string;
  isBossStage: boolean;
  lives: number;
  maxLives: number;
  combo: number;
  ballCount: number;
  hasDockedBall: boolean;
  muted: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossGhostHp: number;
  bossPhase: 1 | 2;
  powerUps: ActivePowerUpTimers;
  stageBanner: string | null;
  stageBannerSub: string | null;
}

export interface EndRunSnapshot {
  outcome: EndOutcome;
  mode: GameMode;
  score: number;
  bestScore: number;
  stageReached: number;
  bricksDestroyed: number;
  bossesDefeated: number;
  maxCombo: number;
  durationSeconds: number;
  bossHpRemainingPct: number | null;
  qualifiesForBoard: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  stage: number;
  date: string;
  isSeed?: boolean;
}
