import { SoundEngine } from './audio';
import {
  ARENA_H,
  ARENA_W,
  BALL_BASE_SPEED,
  BALL_MAX_SPEED,
  BALL_RADIUS,
  BALL_TRAIL_LEN,
  FLOATING_TEXT_POOL_SIZE,
  LASER_DURATION,
  LASER_FIRE_COOLDOWN,
  LASER_SPEED,
  MAX_ACTIVE_BALLS,
  MAX_LIVES,
  PADDLE_BASE_W,
  PADDLE_H,
  PADDLE_KEY_ACCEL,
  PADDLE_KEY_SPEED,
  PADDLE_WIDE_MULT,
  PADDLE_Y,
  PALETTE,
  PARTICLE_POOL_SIZE,
  PIERCE_DURATION,
  POWERUP_DROP_CHANCE,
  POWERUP_FALL_SPEED,
  POWERUP_H,
  POWERUP_META,
  POWERUP_W,
  SHOCKWAVE_POOL_SIZE,
  STARTING_LIVES,
  TOP_WALL,
  WALL_PAD,
  WIDE_DURATION,
} from './constants';
import { getBestScore, loadLeaderboard, qualifiesForLeaderboard } from './leaderboard';
import {
  calculateBrickScore,
  computePaddleBounce,
  enforceVerticalComponent,
  getExplosiveChainTargets,
  isBossStage,
  resolveCircleRectCollision,
  spawnMultiballSplit,
} from './physics';
import { buildAttractFormation, buildStage } from './stages';
import {
  ActivePowerUpTimers,
  Ball,
  BossBeam,
  BossEntity,
  BossProjectile,
  Brick,
  EndOutcome,
  EndRunSnapshot,
  FloatingText,
  GameMode,
  GameStatus,
  HudSnapshot,
  LaserBolt,
  Paddle,
  Particle,
  PowerUpCapsule,
  PowerUpKind,
  Shockwave,
} from './types';

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
  onGameEnd: (endSnapshot: EndRunSnapshot) => void;
}

export class VoltBreakerEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  public readonly sound: SoundEngine;

  private rafId: number | null = null;
  private lastTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Viewport transform (virtual ARENA_W x ARENA_H fitted inside canvas)
  private viewW = ARENA_W;
  private viewH = ARENA_H;
  private arenaScale = 1;
  private arenaOffsetX = 0;
  private arenaOffsetY = 0;
  private dpr = 1;

  // Game state
  private status: GameStatus = 'title';
  private mode: GameMode = 'arcade';
  private score = 0;
  private bestScore = 0;
  private stage = 1;
  private stageName = 'Ignition Grid';
  private lives = STARTING_LIVES;
  private combo = 0;
  private maxCombo = 0;
  private bricksDestroyed = 0;
  private bossesDefeated = 0;
  private runElapsed = 0;

  // Juice & pacing
  private hitstop = 0;
  private shakeTrauma = 0;
  private stageBannerTimer = 0;
  private stageBanner: string | null = null;
  private stageBannerSub: string | null = null;
  private stageTransitionTimer = 0;
  private defeatDelayTimer = 0;
  private pendingDefeat = false;
  private gridScroll = 0;
  private damageVignette = 0;

  // Entities
  private nextId = { current: 1 };
  private paddle: Paddle;
  private balls: Ball[] = [];
  private bricks: Brick[] = [];
  private boss: BossEntity | null = null;
  private powerUps: PowerUpCapsule[] = [];
  private lasers: LaserBolt[] = [];
  private bossProjectiles: BossProjectile[] = [];
  private bossBeams: BossBeam[] = [];
  private activeTimers: ActivePowerUpTimers = { laser: 0, wide: 0, pierce: 0 };

  // Pre-allocated zero-GC pools
  private particles: Particle[] = [];
  private particleCursor = 0;
  private shockwaves: Shockwave[] = [];
  private shockwaveCursor = 0;
  private floatingTexts: FloatingText[] = [];
  private floatingTextCursor = 0;

  // Input state (continuous held vs edge-triggered + buffer)
  private keysHeld = new Set<string>();
  private fireBufferedTimer = 0;
  private pointerActive = false;
  private pointerDown = false;
  private lastHudPush = 0;
  private lastHudKey = '';

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.sound = new SoundEngine();
    this.bestScore = getBestScore(loadLeaderboard());

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block w-full h-full';
    this.canvas.setAttribute('data-testid', 'game-canvas');
    this.canvas.setAttribute('aria-label', 'Volt Breaker Arcade Playfield');
    this.canvas.tabIndex = 0;
    this.container.appendChild(this.canvas);

    const context = this.canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;

    // Pre-allocate pools
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        color: PALETTE.cyan,
        life: 0,
        maxLife: 0.4,
        drag: 0.94,
        kind: 'spark',
        angle: 0,
        vAngle: 0,
      });
    }
    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        radius: 10,
        maxRadius: 90,
        color: PALETTE.cyan,
        life: 0,
        maxLife: 0.35,
      });
    }
    for (let i = 0; i < FLOATING_TEXT_POOL_SIZE; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -50,
        text: '',
        color: PALETTE.white,
        life: 0,
        maxLife: 0.75,
        scale: 1,
      });
    }

    this.paddle = this.createPaddle();
    this.initAttractMode();
    this.bindEvents();
    this.handleResize();
    this.setBodyState('title');
    this.pushHud(true);
    this.startLoop();
  }

  private createPaddle(): Paddle {
    return {
      x: ARENA_W / 2,
      y: PADDLE_Y,
      width: PADDLE_BASE_W,
      baseWidth: PADDLE_BASE_W,
      height: PADDLE_H,
      vx: 0,
      targetX: null,
      squashX: 1,
      squashY: 1,
      hitFlash: 0,
      stunTimer: 0,
      laserCooldown: 0,
      muzzleFlash: 0,
    };
  }

  private createBall(x: number, y: number, docked: boolean, speed: number): Ball {
    const trail = new Array(BALL_TRAIL_LEN);
    for (let i = 0; i < BALL_TRAIL_LEN; i++) {
      trail[i] = { x, y };
    }
    const angle = -Math.PI / 2 + (Math.random() * 0.44 - 0.22);
    return {
      id: this.nextId.current++,
      x,
      y,
      vx: docked ? 0 : Math.cos(angle) * speed,
      vy: docked ? 0 : Math.sin(angle) * speed,
      radius: BALL_RADIUS,
      speed,
      docked,
      dockOffset: 0,
      pierce: this.activeTimers.pierce > 0,
      hitFlash: 0,
      squashX: 1,
      squashY: 1,
      trail,
      trailHead: 0,
      trailCount: 0,
    };
  }

  private setBodyState(state: GameStatus): void {
    this.status = state;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = state;
    }
  }

  public refreshBestScore(): void {
    this.bestScore = Math.max(this.bestScore, getBestScore(loadLeaderboard()));
    this.pushHud(true);
  }

  public startRun(
    mode: GameMode = 'arcade',
    startStage?: number,
    fromUserGesture = true,
  ): void {
    if (fromUserGesture) {
      this.sound.unlock();
    }
    this.mode = mode;
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.combo = 0;
    this.maxCombo = 0;
    this.bricksDestroyed = 0;
    this.bossesDefeated = 0;
    this.runElapsed = 0;
    this.pendingDefeat = false;
    this.defeatDelayTimer = 0;
    this.stageTransitionTimer = 0;
    this.hitstop = 0;
    this.shakeTrauma = 0;
    this.damageVignette = 0;
    this.activeTimers = { laser: 0, wide: 0, pierce: 0 };
    this.clearTransientEntities();
    this.keysHeld.clear();
    this.pointerDown = false;
    this.fireBufferedTimer = 0;

    const initialStage = startStage ?? (mode === 'boss_trial' ? 5 : 1);
    this.loadStage(initialStage, false);

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.canvas.focus();
    this.setBodyState('playing');
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.status === 'playing') {
      this.keysHeld.clear();
      this.pointerDown = false;
      this.setBodyState('paused');
      this.pushHud(true);
    } else if (this.status === 'paused') {
      this.keysHeld.clear();
      this.pointerDown = false;
      this.canvas.focus();
      this.setBodyState('playing');
      this.pushHud(true);
    }
  }

  public resumeGame(): void {
    if (this.status !== 'paused') return;
    this.keysHeld.clear();
    this.pointerDown = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.canvas.focus();
    this.setBodyState('playing');
    this.pushHud(true);
  }

  public returnToTitle(): void {
    this.keysHeld.clear();
    this.pointerDown = false;
    this.pendingDefeat = false;
    this.initAttractMode();
    this.setBodyState('title');
    this.pushHud(true);
  }

  public toggleMute(): boolean {
    const next = this.sound.toggleMute();
    this.pushHud(true);
    return next;
  }

  public launchOrFire(): void {
    if (this.status !== 'playing' || this.pendingDefeat) return;
    this.sound.unlock();
    this.fireBufferedTimer = 0.12;
  }

  private clearTransientEntities(): void {
    this.powerUps = [];
    this.lasers = [];
    this.bossProjectiles = [];
    this.bossBeams = [];
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.shockwaves.length; i++) this.shockwaves[i].active = false;
    for (let i = 0; i < this.floatingTexts.length; i++) this.floatingTexts[i].active = false;
  }

  private initAttractMode(): void {
    this.clearTransientEntities();
    this.paddle = this.createPaddle();
    this.bricks = buildAttractFormation();
    this.boss = null;
    this.activeTimers = { laser: 0, wide: 0, pierce: 0 };
    this.balls = [
      this.createBall(ARENA_W * 0.36, ARENA_H * 0.56, false, 410),
      this.createBall(ARENA_W * 0.64, ARENA_H * 0.62, false, 420),
    ];
    this.stageBanner = null;
    this.stageBannerSub = null;
    this.stageBannerTimer = 0;
  }

  private loadStage(stageNum: number, preserveWide = true): void {
    const def = buildStage(stageNum);
    this.stage = def.stage;
    this.stageName = def.name;
    this.bricks = def.bricks;
    this.boss = def.boss;
    this.powerUps = [];
    this.lasers = [];
    this.bossProjectiles = [];
    this.bossBeams = [];
    this.combo = 0;

    if (!preserveWide) {
      this.activeTimers = { laser: 0, wide: 0, pierce: 0 };
    }

    this.paddle = this.createPaddle();
    if (this.activeTimers.wide > 0) {
      this.paddle.width = PADDLE_BASE_W * PADDLE_WIDE_MULT;
    }

    const baseSpeed = Math.min(
      BALL_MAX_SPEED - 140,
      BALL_BASE_SPEED + (this.stage - 1) * 14,
    );
    this.balls = [
      this.createBall(this.paddle.x, this.paddle.y - PADDLE_H / 2 - BALL_RADIUS - 2, true, baseSpeed),
    ];

    this.stageBanner = def.isBoss ? `BOSS · STAGE ${String(def.stage).padStart(2, '0')}` : `STAGE ${String(def.stage).padStart(2, '0')}`;
    this.stageBannerSub = def.isBoss
      ? `${def.boss?.name} — ${def.boss?.subtitle}`
      : def.name;
    this.stageBannerTimer = def.isBoss ? 2.6 : 1.7;

    if (def.isBoss) {
      this.addTrauma(0.45);
      this.sound.playBossTelegraph();
    }
    this.pushHud(true);
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      x: (localX - this.arenaOffsetX) / Math.max(0.0001, this.arenaScale),
      y: (localY - this.arenaOffsetY) / Math.max(0.0001, this.arenaScale),
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.resizeObserver?.disconnect();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const cssW = Math.max(320, rect.width);
    const cssH = Math.max(320, rect.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewW = cssW;
    this.viewH = cssH;

    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);

    // Reserve clean perimeter margins so HUD and control hints never overlap arena rails
    const isNarrow = cssW < 560;
    const padX = isNarrow ? 8 : 28;
    const padTop = isNarrow ? 72 : 44;
    const padBottom = isNarrow ? 26 : 44;
    const availW = Math.max(240, cssW - padX * 2);
    const availH = Math.max(240, cssH - padTop - padBottom);

    this.arenaScale = Math.min(availW / ARENA_W, availH / ARENA_H);
    this.arenaOffsetX = (cssW - ARENA_W * this.arenaScale) / 2;
    const verticalSlack = availH - ARENA_H * this.arenaScale;
    // On tall portrait viewports, bias arena slightly upward so thumb control below paddle stays clear
    this.arenaOffsetY = padTop + (cssH > cssW * 1.3 ? verticalSlack * 0.34 : verticalSlack * 0.5);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.status === 'playing' || this.status === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyR' && !e.repeat) {
      if (this.status === 'playing' || this.status === 'paused') {
        e.preventDefault();
        this.startRun(this.mode);
      }
      return;
    }

    if (this.status !== 'playing') return;

    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'KeyA' ||
      e.code === 'KeyD' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.pointerActive = false;
      this.paddle.targetX = null;
    }

    if (e.code === 'Space' && !e.repeat) {
      this.launchOrFire();
    }

    this.keysHeld.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.pointerDown = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.pointerDown = false;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.status !== 'playing') return;
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.pointerActive = true;
    this.paddle.targetX = world.x;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.status !== 'playing') return;
    this.sound.unlock();
    const world = this.screenToWorld(e.clientX, e.clientY);
    this.pointerActive = true;
    this.pointerDown = true;
    this.paddle.targetX = world.x;
    this.launchOrFire();
  };

  private onPointerUp = (): void => {
    this.pointerDown = false;
  };

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt, now);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private addTrauma(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speedMin = 70,
    speedMax = 280,
    kind: 'spark' | 'shard' | 'glow' = 'spark',
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = kind === 'shard' ? 3.5 + Math.random() * 4 : 2 + Math.random() * 2.5;
      p.color = color;
      p.maxLife = kind === 'shard' ? 0.42 + Math.random() * 0.25 : 0.22 + Math.random() * 0.22;
      p.life = p.maxLife;
      p.drag = kind === 'shard' ? 0.95 : 0.91;
      p.kind = kind;
      p.angle = Math.random() * Math.PI * 2;
      p.vAngle = (Math.random() - 0.5) * 14;
    }
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string): void {
    const s = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % SHOCKWAVE_POOL_SIZE;
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = 8;
    s.maxRadius = maxRadius;
    s.color = color;
    s.maxLife = 0.34;
    s.life = s.maxLife;
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts[this.floatingTextCursor];
    this.floatingTextCursor = (this.floatingTextCursor + 1) % FLOATING_TEXT_POOL_SIZE;
    ft.active = true;
    ft.x = Math.max(WALL_PAD + 32, Math.min(ARENA_W - WALL_PAD - 32, x));
    ft.y = y;
    ft.vy = -52;
    ft.text = text;
    ft.color = color;
    ft.maxLife = 0.72;
    ft.life = ft.maxLife;
    ft.scale = scale;
  }

  private update(dt: number, nowMs: number): void {
    this.gridScroll = (this.gridScroll + dt * 22) % 40;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.95);
    this.damageVignette = Math.max(0, this.damageVignette - dt * 1.8);

    // Visual pools tick smoothly even during hitstop
    this.updateEffects(dt);

    if (this.status === 'title') {
      this.updateAttractMode(dt);
      return;
    }

    if (this.status !== 'playing') {
      return;
    }

    if (this.stageBannerTimer > 0) {
      this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      if (this.stageBannerTimer === 0) {
        this.stageBanner = null;
        this.stageBannerSub = null;
        this.pushHud(true);
      }
    }

    // Handle defeat beat delay before showing Game Over modal
    if (this.pendingDefeat) {
      this.defeatDelayTimer -= dt;
      if (this.defeatDelayTimer <= 0) {
        this.pendingDefeat = false;
        this.finishRun('defeat');
      }
      return;
    }

    // Stage clear transition pause
    if (this.stageTransitionTimer > 0) {
      this.stageTransitionTimer -= dt;
      if (this.stageTransitionTimer <= 0) {
        if (this.mode === 'boss_trial') {
          this.finishRun('victory');
        } else {
          this.loadStage(this.stage + 1, true);
        }
      }
      return;
    }

    // Sim-level hitstop freezes physics while keeping shake & flashes alive
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.runElapsed += dt;
    this.updateTimers(dt);
    this.updatePaddle(dt);
    this.updateBricks(dt);
    this.updateLasers(dt);
    this.updateBalls(dt);
    this.updatePowerUps(dt);
    if (this.boss) {
      this.updateBoss(dt);
    }

    this.checkStageClear();

    // Throttled HUD sync (~15Hz max for timers, instant on discrete changes)
    if (nowMs - this.lastHudPush > 65) {
      this.pushHud(false, nowMs);
    }
  }

  private updateEffects(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const dragPow = Math.pow(p.drag, dt * 60);
      p.vx *= dragPow;
      p.vy *= dragPow;
      if (p.kind === 'shard') {
        p.vy += 240 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.vAngle * dt;
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      s.radius = 8 + (s.maxRadius - 8) * (1 - Math.pow(1 - progress, 3));
    }

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.92, dt * 60);
    }
  }

  private updateAttractMode(dt: number): void {
    // AI paddle tracks lowest approaching ball
    let targetX = ARENA_W / 2;
    let lowestY = -1;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.y > lowestY) {
        lowestY = b.y;
        targetX = b.x + Math.sin(this.gridScroll * 0.1 + b.id) * 18;
      }
    }
    const minX = WALL_PAD + this.paddle.width / 2;
    const maxX = ARENA_W - WALL_PAD - this.paddle.width / 2;
    const clampedTarget = Math.max(minX, Math.min(maxX, targetX));
    const prevX = this.paddle.x;
    this.paddle.x += (clampedTarget - this.paddle.x) * Math.min(1, dt * 11);
    this.paddle.vx = (this.paddle.x - prevX) / Math.max(0.001, dt);
    this.paddle.squashX += (1 - this.paddle.squashX) * Math.min(1, dt * 14);
    this.paddle.squashY += (1 - this.paddle.squashY) * Math.min(1, dt * 14);

    // Update balls silently in attract mode
    for (let i = 0; i < this.balls.length; i++) {
      const ball = this.balls[i];
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      this.pushBallTrail(ball);

      if (ball.x - ball.radius < WALL_PAD) {
        ball.x = WALL_PAD + ball.radius;
        ball.vx = Math.abs(ball.vx);
      } else if (ball.x + ball.radius > ARENA_W - WALL_PAD) {
        ball.x = ARENA_W - WALL_PAD - ball.radius;
        ball.vx = -Math.abs(ball.vx);
      }
      if (ball.y - ball.radius < TOP_WALL) {
        ball.y = TOP_WALL + ball.radius;
        ball.vy = Math.abs(ball.vy);
      }
      if (ball.y > ARENA_H + 16) {
        ball.x = this.paddle.x;
        ball.y = this.paddle.y - 24;
        ball.vy = -Math.abs(ball.vy);
      }

      // Paddle bounce
      const pHit = resolveCircleRectCollision(
        ball.x,
        ball.y,
        ball.radius,
        this.paddle.x - this.paddle.width / 2,
        this.paddle.y - this.paddle.height / 2,
        this.paddle.width,
        this.paddle.height,
      );
      if (pHit.hit && ball.vy > 0) {
        const bounce = computePaddleBounce(
          ball.x,
          420,
          this.paddle.x,
          this.paddle.width,
          this.paddle.vx,
          0,
        );
        ball.vx = bounce.vx;
        ball.vy = bounce.vy;
        ball.y = this.paddle.y - this.paddle.height / 2 - ball.radius - 0.5;
        this.paddle.squashX = 1.12;
        this.paddle.squashY = 0.84;
        this.spawnParticles(ball.x, this.paddle.y - 8, PALETTE.cyan, 5, 40, 140);
      }

      // Brick bounce in attract mode
      for (let j = 0; j < this.bricks.length; j++) {
        const brick = this.bricks[j];
        if (!brick.alive) continue;
        const hit = resolveCircleRectCollision(
          ball.x,
          ball.y,
          ball.radius,
          brick.x,
          brick.y,
          brick.w,
          brick.h,
        );
        if (hit.hit) {
          ball.x += hit.nx * hit.overlap;
          ball.y += hit.ny * hit.overlap;
          if (Math.abs(hit.nx) > Math.abs(hit.ny)) ball.vx = -ball.vx;
          else ball.vy = -ball.vy;
          brick.hitFlash = 0.14;
          brick.hp -= 1;
          if (brick.hp <= 0) {
            brick.alive = false;
            this.spawnParticles(
              brick.x + brick.w / 2,
              brick.y + brick.h / 2,
              brick.color,
              7,
              60,
              190,
              'shard',
            );
          }
          break;
        }
      }
    }

    let aliveCount = 0;
    for (let i = 0; i < this.bricks.length; i++) {
      if (this.bricks[i].hitFlash > 0) {
        this.bricks[i].hitFlash = Math.max(0, this.bricks[i].hitFlash - dt);
      }
      if (this.bricks[i].alive) aliveCount++;
    }
    if (aliveCount < 4) {
      this.bricks = buildAttractFormation();
    }
  }

  private updateTimers(dt: number): void {
    const prevLaser = this.activeTimers.laser > 0;
    const prevWide = this.activeTimers.wide > 0;
    const prevPierce = this.activeTimers.pierce > 0;

    this.activeTimers.laser = Math.max(0, this.activeTimers.laser - dt);
    this.activeTimers.wide = Math.max(0, this.activeTimers.wide - dt);
    this.activeTimers.pierce = Math.max(0, this.activeTimers.pierce - dt);

    const targetWidth =
      this.activeTimers.wide > 0
        ? PADDLE_BASE_W * PADDLE_WIDE_MULT
        : PADDLE_BASE_W;
    this.paddle.width += (targetWidth - this.paddle.width) * Math.min(1, dt * 11);

    if (prevPierce && this.activeTimers.pierce === 0) {
      for (let i = 0; i < this.balls.length; i++) {
        this.balls[i].pierce = false;
      }
    }

    if (
      prevLaser !== (this.activeTimers.laser > 0) ||
      prevWide !== (this.activeTimers.wide > 0) ||
      prevPierce !== (this.activeTimers.pierce > 0)
    ) {
      this.pushHud(true);
    }
  }

  private updatePaddle(dt: number): void {
    const p = this.paddle;
    const prevX = p.x;

    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.laserCooldown = Math.max(0, p.laserCooldown - dt);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 15);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 15);

    const moveLeft = this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA');
    const moveRight = this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD');
    const axis = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

    if (axis !== 0) {
      this.pointerActive = false;
      const desiredVx = axis * PADDLE_KEY_SPEED;
      const diff = desiredVx - p.vx;
      const maxStep = PADDLE_KEY_ACCEL * dt;
      p.vx += Math.max(-maxStep, Math.min(maxStep, diff));
      p.x += p.vx * dt;
    } else if (this.pointerActive && p.targetX !== null) {
      // Snappy pointer follow with velocity estimation for spin transfer
      const followRate = Math.min(1, dt * 30);
      p.x += (p.targetX - p.x) * followRate;
      p.vx = (p.x - prevX) / Math.max(0.001, dt);
    } else {
      // Crisp keyboard stop
      p.vx *= Math.pow(0.001, dt);
      if (Math.abs(p.vx) < 4) p.vx = 0;
      p.x += p.vx * dt;
    }

    const halfW = p.width / 2;
    const minX = WALL_PAD + halfW;
    const maxX = ARENA_W - WALL_PAD - halfW;
    if (p.x < minX) {
      p.x = minX;
      p.vx = 0;
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = 0;
    }

    // Input buffer for launching docked ball or firing lasers
    if (this.fireBufferedTimer > 0) {
      this.fireBufferedTimer = Math.max(0, this.fireBufferedTimer - dt);
      if (this.tryLaunchDockedBalls()) {
        this.fireBufferedTimer = 0;
      } else if (this.activeTimers.laser > 0 && p.laserCooldown <= 0) {
        this.fireTwinLasers();
        this.fireBufferedTimer = 0;
      }
    }

    // Continuous laser cadence while holding Space or mouse button
    if (
      this.activeTimers.laser > 0 &&
      p.laserCooldown <= 0 &&
      (this.keysHeld.has('Space') || this.pointerDown)
    ) {
      const hasDocked = this.balls.some((b) => b.docked);
      if (!hasDocked) {
        this.fireTwinLasers();
      }
    }
  }

  private tryLaunchDockedBalls(): boolean {
    let launched = false;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (!b.docked) continue;
      b.docked = false;
      const steer = Math.max(-0.45, Math.min(0.45, (this.paddle.vx / 900) * 0.45));
      const angle = -Math.PI / 2 + steer + (steer === 0 ? 0.14 : 0);
      b.vx = Math.cos(angle) * b.speed;
      b.vy = Math.sin(angle) * b.speed;
      b.squashX = 0.82;
      b.squashY = 1.24;
      launched = true;
    }
    if (launched) {
      this.paddle.squashX = 1.16;
      this.paddle.squashY = 0.8;
      this.sound.playPaddleHit(0.2);
      this.spawnParticles(this.paddle.x, this.paddle.y - 10, PALETTE.cyan, 8, 70, 200);
      this.pushHud(true);
    }
    return launched;
  }

  private fireTwinLasers(): void {
    const p = this.paddle;
    const offset = p.width * 0.42;
    this.lasers.push(
      { x: p.x - offset, y: p.y - p.height / 2 - 8, vy: -LASER_SPEED, w: 4, h: 18, alive: true },
      { x: p.x + offset, y: p.y - p.height / 2 - 8, vy: -LASER_SPEED, w: 4, h: 18, alive: true },
    );
    p.laserCooldown = LASER_FIRE_COOLDOWN;
    p.muzzleFlash = 0.08;
    p.squashY = 0.86;
    p.squashX = 1.06;
    this.sound.playLaser();
    this.spawnParticles(p.x - offset, p.y - 12, PALETTE.lime, 3, 40, 120);
    this.spawnParticles(p.x + offset, p.y - 12, PALETTE.lime, 3, 40, 120);
  }

  private updateBricks(dt: number): void {
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
      if (!b.alive) {
        if (b.koTimer > 0) b.koTimer = Math.max(0, b.koTimer - dt);
        continue;
      }
      if (b.vx !== 0) {
        b.x += b.vx * dt;
        if (b.x < b.minX) {
          b.x = b.minX;
          b.vx = Math.abs(b.vx);
        } else if (b.x > b.maxX) {
          b.x = b.maxX;
          b.vx = -Math.abs(b.vx);
        }
      }
    }
  }

  private updateLasers(dt: number): void {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      if (!l.alive) {
        this.lasers.splice(i, 1);
        continue;
      }
      l.y += l.vy * dt;
      if (l.y + l.h < TOP_WALL) {
        l.alive = false;
        this.lasers.splice(i, 1);
        continue;
      }

      // Check bricks
      let hit = false;
      for (let j = 0; j < this.bricks.length; j++) {
        const b = this.bricks[j];
        if (!b.alive) continue;
        if (
          l.x + l.w / 2 >= b.x &&
          l.x - l.w / 2 <= b.x + b.w &&
          l.y <= b.y + b.h &&
          l.y + l.h >= b.y
        ) {
          l.alive = false;
          hit = true;
          this.damageBrick(b, 1, l.x, l.y, true);
          break;
        }
      }
      if (hit) {
        this.lasers.splice(i, 1);
        continue;
      }

      // Check boss shields & chassis
      if (this.boss && !this.boss.defeated) {
        let blocked = false;
        for (let s = 0; s < this.boss.shields.length; s++) {
          const sh = this.boss.shields[s];
          const sx = this.boss.x + sh.offsetX - sh.w / 2;
          const sy = this.boss.y + sh.offsetY - sh.h / 2;
          if (
            l.x + l.w / 2 >= sx &&
            l.x - l.w / 2 <= sx + sh.w &&
            l.y <= sy + sh.h &&
            l.y + l.h >= sy
          ) {
            sh.hitFlash = 0.12;
            l.alive = false;
            blocked = true;
            this.spawnParticles(l.x, sy + sh.h, PALETTE.cyan, 5, 60, 180);
            this.sound.playWallHit();
            break;
          }
        }
        if (blocked) {
          this.lasers.splice(i, 1);
          continue;
        }

        const bx = this.boss.x - this.boss.w / 2;
        const by = this.boss.y - this.boss.h / 2;
        if (
          l.x + l.w / 2 >= bx &&
          l.x - l.w / 2 <= bx + this.boss.w &&
          l.y <= by + this.boss.h &&
          l.y + l.h >= by
        ) {
          l.alive = false;
          this.damageBoss(1, l.x, l.y);
          this.lasers.splice(i, 1);
        }
      }
    }
  }

  private pushBallTrail(ball: Ball): void {
    ball.trail[ball.trailHead].x = ball.x;
    ball.trail[ball.trailHead].y = ball.y;
    ball.trailHead = (ball.trailHead + 1) % BALL_TRAIL_LEN;
    if (ball.trailCount < BALL_TRAIL_LEN) ball.trailCount++;
  }

  private updateBalls(dt: number): void {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      ball.hitFlash = Math.max(0, ball.hitFlash - dt);
      ball.squashX += (1 - ball.squashX) * Math.min(1, dt * 16);
      ball.squashY += (1 - ball.squashY) * Math.min(1, dt * 16);

      if (ball.docked) {
        ball.x = this.paddle.x + ball.dockOffset;
        ball.y = this.paddle.y - this.paddle.height / 2 - ball.radius - 2;
        this.pushBallTrail(ball);
        continue;
      }

      // Sub-step fast balls so they never tunnel through thin bricks or paddle
      const stepDist = Math.hypot(ball.vx * dt, ball.vy * dt);
      const subSteps = Math.max(1, Math.ceil(stepDist / (ball.radius * 0.75)));
      const subDt = dt / subSteps;

      for (let step = 0; step < subSteps; step++) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Walls
        if (ball.x - ball.radius < WALL_PAD) {
          ball.x = WALL_PAD + ball.radius;
          ball.vx = Math.abs(ball.vx);
          ball.squashX = 0.78;
          ball.squashY = 1.22;
          this.sound.playWallHit();
          this.spawnParticles(WALL_PAD, ball.y, PALETTE.cyan, 4, 40, 140);
        } else if (ball.x + ball.radius > ARENA_W - WALL_PAD) {
          ball.x = ARENA_W - WALL_PAD - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          ball.squashX = 0.78;
          ball.squashY = 1.22;
          this.sound.playWallHit();
          this.spawnParticles(ARENA_W - WALL_PAD, ball.y, PALETTE.cyan, 4, 40, 140);
        }

        if (ball.y - ball.radius < TOP_WALL) {
          ball.y = TOP_WALL + ball.radius;
          ball.vy = Math.abs(ball.vy);
          ball.squashX = 1.22;
          ball.squashY = 0.78;
          this.sound.playWallHit();
          this.spawnParticles(ball.x, TOP_WALL, PALETTE.cyan, 4, 40, 140);
        }

        // Paddle collision
        if (ball.vy > 0) {
          const pHit = resolveCircleRectCollision(
            ball.x,
            ball.y,
            ball.radius,
            this.paddle.x - this.paddle.width / 2,
            this.paddle.y - this.paddle.height / 2,
            this.paddle.width,
            this.paddle.height,
          );
          if (pHit.hit) {
            const bounce = computePaddleBounce(
              ball.x,
              ball.speed,
              this.paddle.x,
              this.paddle.width,
              this.paddle.vx,
              4,
            );
            ball.vx = bounce.vx;
            ball.vy = bounce.vy;
            ball.speed = bounce.speed;
            ball.y = this.paddle.y - this.paddle.height / 2 - ball.radius - 0.5;
            ball.squashX = 1.24;
            ball.squashY = 0.76;
            ball.hitFlash = 0.08;

            this.paddle.squashX = 1.18;
            this.paddle.squashY = 0.78;
            this.paddle.hitFlash = 0.1;
            this.combo = 0;

            this.addTrauma(0.12);
            this.sound.playPaddleHit(bounce.offset);
            this.spawnParticles(ball.x, this.paddle.y - 8, PALETTE.cyan, 7, 60, 210);
          }
        }

        // Brick collisions
        for (let j = 0; j < this.bricks.length; j++) {
          const brick = this.bricks[j];
          if (!brick.alive) continue;
          const hit = resolveCircleRectCollision(
            ball.x,
            ball.y,
            ball.radius,
            brick.x,
            brick.y,
            brick.w,
            brick.h,
          );
          if (!hit.hit) continue;

          const shouldPierce =
            ball.pierce && brick.kind !== 'bumper' && brick.kind !== 'armored';

          if (!shouldPierce) {
            ball.x += hit.nx * hit.overlap;
            ball.y += hit.ny * hit.overlap;
            if (Math.abs(hit.nx) > Math.abs(hit.ny)) {
              ball.vx = Math.sign(hit.nx) * Math.abs(ball.vx);
            } else {
              ball.vy = Math.sign(hit.ny) * Math.abs(ball.vy);
            }
            const safe = enforceVerticalComponent(ball.vx, ball.vy, ball.speed, 0.22);
            ball.vx = safe.vx;
            ball.vy = safe.vy;
            ball.squashX = Math.abs(hit.nx) > 0.5 ? 0.78 : 1.2;
            ball.squashY = Math.abs(hit.nx) > 0.5 ? 1.2 : 0.78;
          }

          const dmg = ball.pierce ? 2 : 1;
          this.damageBrick(brick, dmg, hit.hitX, hit.hitY, false);
          break;
        }

        // Boss shields & boss core collisions
        if (this.boss && !this.boss.defeated) {
          let hitShield = false;
          for (let s = 0; s < this.boss.shields.length; s++) {
            const sh = this.boss.shields[s];
            const sx = this.boss.x + sh.offsetX - sh.w / 2;
            const sy = this.boss.y + sh.offsetY - sh.h / 2;
            const hit = resolveCircleRectCollision(
              ball.x,
              ball.y,
              ball.radius,
              sx,
              sy,
              sh.w,
              sh.h,
            );
            if (hit.hit) {
              ball.x += hit.nx * hit.overlap;
              ball.y += hit.ny * hit.overlap;
              if (Math.abs(hit.nx) > Math.abs(hit.ny)) {
                ball.vx = Math.sign(hit.nx) * Math.abs(ball.vx);
              } else {
                ball.vy = Math.sign(hit.ny) * Math.abs(ball.vy);
              }
              const safe = enforceVerticalComponent(ball.vx, ball.vy, ball.speed, 0.24);
              ball.vx = safe.vx;
              ball.vy = safe.vy;
              sh.hitFlash = 0.14;
              hitShield = true;
              this.sound.playBrickHit(1, true, false);
              this.spawnParticles(hit.hitX, hit.hitY, PALETTE.cyan, 8, 80, 220);
              this.addTrauma(0.14);
              break;
            }
          }

          if (!hitShield) {
            const bHit = resolveCircleRectCollision(
              ball.x,
              ball.y,
              ball.radius,
              this.boss.x - this.boss.w / 2,
              this.boss.y - this.boss.h / 2,
              this.boss.w,
              this.boss.h,
            );
            if (bHit.hit) {
              ball.x += bHit.nx * bHit.overlap;
              ball.y += bHit.ny * bHit.overlap;
              if (Math.abs(bHit.nx) > Math.abs(bHit.ny)) {
                ball.vx = Math.sign(bHit.nx) * Math.abs(ball.vx);
              } else {
                ball.vy = Math.sign(bHit.ny) * Math.abs(ball.vy);
              }
              const safe = enforceVerticalComponent(ball.vx, ball.vy, ball.speed, 0.25);
              ball.vx = safe.vx;
              ball.vy = safe.vy;
              this.damageBoss(ball.pierce ? 2 : 1, bHit.hitX, bHit.hitY);
            }
          }
        }
      }

      this.pushBallTrail(ball);

      // Ball lost below playfield
      if (ball.y - ball.radius > ARENA_H + 14) {
        this.balls.splice(i, 1);
      }
    }

    if (this.balls.length === 0 && !this.pendingDefeat) {
      this.handleLifeLost();
    }
  }

  private damageBrick(
    brick: Brick,
    damage: number,
    hitX: number,
    hitY: number,
    fromLaser: boolean,
  ): void {
    if (!brick.alive) return;

    if (brick.kind === 'bumper') {
      brick.hitFlash = 0.14;
      this.sound.playWallHit();
      this.spawnParticles(hitX, hitY, PALETTE.cyan, 6, 70, 200);
      this.addTrauma(0.1);
      return;
    }

    brick.hp -= damage;
    brick.hitFlash = 0.12;

    if (brick.hp > 0) {
      this.sound.playBrickHit(this.combo + 1, true, false);
      this.spawnParticles(hitX, hitY, brick.accent, 6, 60, 180);
      this.addTrauma(0.12);
      return;
    }

    // Brick destroyed
    brick.alive = false;
    brick.koTimer = 0.22;
    this.bricksDestroyed++;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const pts = calculateBrickScore(brick.points, this.combo, this.stage);
    this.score += pts;
    if (this.score > this.bestScore) this.bestScore = this.score;

    const cx = brick.x + brick.w / 2;
    const cy = brick.y + brick.h / 2;

    if (brick.kind === 'nova') {
      this.hitstop = 0.042;
      this.addTrauma(0.46);
      this.sound.playExplosion(false);
      this.spawnShockwave(cx, cy, 118, PALETTE.amber);
      this.spawnParticles(cx, cy, PALETTE.amber, 22, 110, 340, 'shard');
      this.spawnFloatingText(cx, cy - 8, `NOVA +${pts}`, PALETTE.amberGlow, 1.15);

      const neighbors = getExplosiveChainTargets(brick, this.bricks, 118);
      for (let i = 0; i < neighbors.length; i++) {
        this.damageBrick(neighbors[i], 2, neighbors[i].x + neighbors[i].w / 2, neighbors[i].y + neighbors[i].h / 2, true);
      }
    } else {
      const heavy = brick.kind === 'armored' || brick.kind === 'sentinel';
      if (heavy) {
        this.hitstop = Math.max(this.hitstop, 0.032);
        this.addTrauma(0.28);
        this.spawnShockwave(cx, cy, 56, brick.accent);
      } else {
        this.addTrauma(fromLaser ? 0.11 : 0.17);
      }
      this.sound.playBrickHit(this.combo, heavy, true);
      this.spawnParticles(cx, cy, brick.color, heavy ? 16 : 10, 80, 260, 'shard');
      const label = this.combo >= 4 ? `+${pts} ×${this.combo}` : `+${pts}`;
      this.spawnFloatingText(cx, cy, label, this.combo >= 4 ? PALETTE.amberGlow : brick.accent, this.combo >= 4 ? 1.08 : 0.94);
    }

    this.maybeSpawnPowerUp(cx, cy, brick.kind === 'armored' || brick.kind === 'nova');
    this.pushHud(true);
  }

  private maybeSpawnPowerUp(x: number, y: number, boosted: boolean): void {
    const chance = boosted ? POWERUP_DROP_CHANCE * 1.45 : POWERUP_DROP_CHANCE;
    if (Math.random() > chance) return;

    const roll = Math.random();
    let kind: PowerUpKind = 'multiball';
    if (roll < 0.32) kind = 'multiball';
    else if (roll < 0.62) kind = 'laser';
    else if (roll < 0.80) kind = 'wide';
    else if (roll < 0.94) kind = 'pierce';
    else kind = 'life';

    this.powerUps.push({
      id: this.nextId.current++,
      x,
      y,
      vy: POWERUP_FALL_SPEED,
      w: POWERUP_W,
      h: POWERUP_H,
      kind,
      pulse: 0,
      alive: true,
    });
  }

  private updatePowerUps(dt: number): void {
    const px = this.paddle.x - this.paddle.width / 2;
    const py = this.paddle.y - this.paddle.height / 2;

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const cap = this.powerUps[i];
      cap.y += cap.vy * dt;
      cap.pulse += dt * 6;

      if (cap.y - cap.h > ARENA_H + 16) {
        this.powerUps.splice(i, 1);
        continue;
      }

      if (
        cap.x + cap.w / 2 >= px &&
        cap.x - cap.w / 2 <= px + this.paddle.width &&
        cap.y + cap.h / 2 >= py &&
        cap.y - cap.h / 2 <= py + this.paddle.height
      ) {
        this.applyPowerUp(cap);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private applyPowerUp(cap: PowerUpCapsule): void {
    const meta = POWERUP_META[cap.kind];
    this.sound.playPowerUp();
    this.spawnShockwave(cap.x, this.paddle.y, 64, meta.color);
    this.spawnParticles(cap.x, this.paddle.y, meta.color, 14, 70, 240);
    this.spawnFloatingText(cap.x, this.paddle.y - 24, meta.label.toUpperCase(), meta.color, 1.15);
    this.score += 250;
    if (this.score > this.bestScore) this.bestScore = this.score;

    if (cap.kind === 'multiball') {
      // Launch docked ball first if any
      this.tryLaunchDockedBalls();
      const extra = spawnMultiballSplit(this.balls, MAX_ACTIVE_BALLS, this.nextId);
      for (let i = 0; i < extra.length; i++) {
        this.balls.push(extra[i]);
      }
    } else if (cap.kind === 'laser') {
      this.activeTimers.laser = Math.min(20, this.activeTimers.laser + LASER_DURATION);
    } else if (cap.kind === 'wide') {
      this.activeTimers.wide = Math.min(22, this.activeTimers.wide + WIDE_DURATION);
    } else if (cap.kind === 'pierce') {
      this.activeTimers.pierce = Math.min(14, this.activeTimers.pierce + PIERCE_DURATION);
      for (let i = 0; i < this.balls.length; i++) {
        this.balls[i].pierce = true;
      }
    } else if (cap.kind === 'life') {
      if (this.lives < MAX_LIVES) {
        this.lives++;
      } else {
        this.score += 1500;
        this.spawnFloatingText(cap.x, this.paddle.y - 44, '+1500 MAX SHIELD', PALETTE.coral, 1.1);
      }
    }

    this.paddle.squashX = 1.22;
    this.paddle.squashY = 0.8;
    this.pushHud(true);
  }

  private damageBoss(dmg: number, hitX: number, hitY: number): void {
    const boss = this.boss;
    if (!boss || boss.defeated) return;

    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hitFlash = 0.1;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const pts = calculateBrickScore(160, this.combo, this.stage);
    this.score += pts;
    if (this.score > this.bestScore) this.bestScore = this.score;

    this.spawnParticles(hitX, hitY, PALETTE.coral, 10, 80, 260, 'spark');
    this.addTrauma(0.24);

    // Phase 2 trigger at 50% HP
    if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
      boss.phase = 2;
      this.hitstop = 0.065;
      this.addTrauma(0.65);
      this.sound.playBossHit(true);
      this.spawnShockwave(boss.x, boss.y, 180, PALETTE.coral);
      this.spawnParticles(boss.x, boss.y, PALETTE.amber, 28, 120, 380, 'shard');
      this.spawnFloatingText(boss.x, boss.y - 36, 'PHASE 2 OVERDRIVE', PALETTE.coral, 1.28);

      // Speed up shields and drop a power-up reward on phase break
      for (let i = 0; i < boss.shields.length; i++) {
        boss.shields[i].orbitSpeed *= 1.45;
      }
      this.powerUps.push({
        id: this.nextId.current++,
        x: boss.x,
        y: boss.y + 40,
        vy: POWERUP_FALL_SPEED,
        w: POWERUP_W,
        h: POWERUP_H,
        kind: Math.random() < 0.5 ? 'multiball' : 'laser',
        pulse: 0,
        alive: true,
      });
    } else if (boss.hp <= 0) {
      boss.defeated = true;
      boss.koTimer = 0.7;
      this.bossesDefeated++;
      this.bossProjectiles = [];
      this.bossBeams = [];
      this.hitstop = 0.08;
      this.addTrauma(0.95);
      this.sound.playExplosion(true);
      this.sound.playStageClear();
      const bonus = 3000 + this.stage * 350;
      this.score += bonus;
      if (this.score > this.bestScore) this.bestScore = this.score;
      this.spawnShockwave(boss.x, boss.y, 260, PALETTE.coral);
      this.spawnShockwave(boss.x, boss.y, 190, PALETTE.amber);
      this.spawnParticles(boss.x, boss.y, PALETTE.coral, 46, 120, 440, 'shard');
      this.spawnParticles(boss.x, boss.y, PALETTE.cyan, 28, 80, 320, 'spark');
      this.spawnFloatingText(boss.x, boss.y, `BOSS DEFEATED +${bonus}`, PALETTE.amberGlow, 1.35);
      this.stageTransitionTimer = 1.5;
    } else {
      this.sound.playBossHit(false);
    }

    this.pushHud(true);
  }

  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss) return;

    // Delayed ghost health bar interpolation
    if (boss.ghostHp > boss.hp) {
      boss.ghostHp = Math.max(boss.hp, boss.ghostHp - boss.maxHp * 0.35 * dt);
    }

    boss.hitFlash = Math.max(0, boss.hitFlash - dt);

    if (boss.defeated) {
      boss.koTimer = Math.max(0, boss.koTimer - dt);
      if (Math.random() < dt * 16) {
        this.spawnParticles(
          boss.x + (Math.random() - 0.5) * boss.w,
          boss.y + (Math.random() - 0.5) * boss.h,
          PALETTE.amber,
          6,
          60,
          200,
        );
      }
      return;
    }

    boss.moveTimer += dt;
    const speedMult = boss.phase === 2 ? 1.35 : 1;

    // Archetype-specific movement patterns
    if (boss.archetype === 'aegis_warden') {
      boss.x += boss.vx * speedMult * dt;
      boss.y = boss.baseY + Math.sin(boss.moveTimer * 1.9) * 14;
    } else if (boss.archetype === 'prism_hydra') {
      // Agile figure-8 weave
      const spanX = (ARENA_W - WALL_PAD * 2 - boss.w - 40) / 2;
      boss.x = ARENA_W / 2 + Math.sin(boss.moveTimer * 1.15 * speedMult) * spanX;
      boss.y = boss.baseY + Math.sin(boss.moveTimer * 2.3 * speedMult) * 28;
    } else {
      // Overlord Nexus: deliberate sweeping patrol + surge bob
      boss.x += boss.vx * speedMult * dt;
      boss.y = boss.baseY + Math.cos(boss.moveTimer * 1.6) * 20;
    }

    const minX = WALL_PAD + boss.w / 2 + 24;
    const maxX = ARENA_W - WALL_PAD - boss.w / 2 - 24;
    if (boss.x < minX) {
      boss.x = minX;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x > maxX) {
      boss.x = maxX;
      boss.vx = -Math.abs(boss.vx);
    }

    // Orbiting shields
    for (let i = 0; i < boss.shields.length; i++) {
      const sh = boss.shields[i];
      sh.hitFlash = Math.max(0, sh.hitFlash - dt);
      sh.orbitAngle += sh.orbitSpeed * dt;
      sh.offsetX = Math.cos(sh.orbitAngle) * sh.orbitRadiusX;
      sh.offsetY = 38 + Math.sin(sh.orbitAngle) * sh.orbitRadiusY;
    }

    // Attack telegraph & execution cadence
    if (boss.telegraphTimer > 0) {
      boss.telegraphTimer -= dt;
      if (boss.telegraphTimer <= 0) {
        this.executeBossAttack(boss);
        boss.telegraphKind = 'none';
        boss.telegraphTargets = [];
        boss.attackTimer = boss.phase === 2 ? 2.1 : 2.8;
      }
    } else {
      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0) {
        this.beginBossTelegraph(boss);
      }
    }

    // Update boss plasma projectiles
    for (let i = this.bossProjectiles.length - 1; i >= 0; i--) {
      const proj = this.bossProjectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (proj.y > ARENA_H + 20 || proj.x < WALL_PAD || proj.x > ARENA_W - WALL_PAD) {
        this.bossProjectiles.splice(i, 1);
        continue;
      }

      if (this.paddle.stunTimer <= 0) {
        const hit = resolveCircleRectCollision(
          proj.x,
          proj.y,
          proj.radius,
          this.paddle.x - this.paddle.width / 2,
          this.paddle.y - this.paddle.height / 2,
          this.paddle.width,
          this.paddle.height,
        );
        if (hit.hit) {
          this.bossProjectiles.splice(i, 1);
          this.handlePaddleHazardHit(proj.x, proj.y);
        }
      }
    }

    // Update boss vertical sweep beams
    for (let i = this.bossBeams.length - 1; i >= 0; i--) {
      const beam = this.bossBeams[i];
      beam.timer -= dt;
      if (beam.phase === 'telegraph' && beam.timer <= 0) {
        beam.phase = 'active';
        beam.duration = 0.42;
        beam.timer = beam.duration;
        this.addTrauma(0.32);
        this.sound.playExplosion(false);
      } else if (beam.phase === 'active') {
        // Check paddle overlap with beam lane
        if (this.paddle.stunTimer <= 0) {
          const halfPaddle = this.paddle.width / 2;
          const halfBeam = beam.width / 2;
          if (Math.abs(this.paddle.x - beam.x) < halfPaddle + halfBeam - 6) {
            this.handlePaddleHazardHit(beam.x, this.paddle.y);
          }
        }
        if (beam.timer <= 0) {
          beam.phase = 'fade';
          beam.duration = 0.2;
          beam.timer = beam.duration;
        }
      } else if (beam.phase === 'fade' && beam.timer <= 0) {
        this.bossBeams.splice(i, 1);
      }
    }
  }

  private beginBossTelegraph(boss: BossEntity): void {
    this.sound.playBossTelegraph();
    if (boss.archetype === 'aegis_warden') {
      boss.telegraphKind = 'volley';
      boss.telegraphTimer = 0.62;
      boss.telegraphTargets =
        boss.phase === 2
          ? [boss.x - 56, boss.x, boss.x + 56]
          : [boss.x - 52, boss.x + 52];
    } else if (boss.archetype === 'prism_hydra') {
      boss.telegraphKind = 'beam';
      boss.telegraphTimer = 0.25; // Beam itself carries a 0.72s lane telegraph
      const lanes = boss.phase === 2 ? 3 : 2;
      boss.telegraphTargets = [];
      for (let i = 0; i < lanes; i++) {
        const laneX =
          i === 0
            ? Math.max(WALL_PAD + 64, Math.min(ARENA_W - WALL_PAD - 64, this.paddle.x))
            : WALL_PAD + 90 + Math.random() * (ARENA_W - WALL_PAD * 2 - 180);
        boss.telegraphTargets.push(laneX);
      }
    } else {
      // Overlord Nexus alternates barrage and dual beams
      const useBeam = Math.random() < 0.45;
      if (useBeam) {
        boss.telegraphKind = 'beam';
        boss.telegraphTimer = 0.25;
        boss.telegraphTargets = [
          Math.max(WALL_PAD + 70, Math.min(ARENA_W - WALL_PAD - 70, this.paddle.x - 80)),
          Math.max(WALL_PAD + 70, Math.min(ARENA_W - WALL_PAD - 70, this.paddle.x + 80)),
        ];
      } else {
        boss.telegraphKind = 'barrage';
        boss.telegraphTimer = 0.65;
        boss.telegraphTargets = [boss.x];
      }
    }
  }

  private executeBossAttack(boss: BossEntity): void {
    if (boss.telegraphKind === 'volley') {
      const speed = boss.phase === 2 ? 310 : 260;
      const offsets = boss.phase === 2 ? [-56, 0, 56] : [-52, 52];
      for (let i = 0; i < offsets.length; i++) {
        const sx = boss.x + offsets[i];
        const sy = boss.y + boss.h / 2 + 4;
        const dx = this.paddle.x - sx;
        const dy = this.paddle.y - sy;
        const len = Math.max(1, Math.hypot(dx, dy));
        // Slight aim assist toward paddle with readable vertical fall
        const vx = (dx / len) * speed * 0.48;
        const vy = Math.sqrt(Math.max(100, speed * speed - vx * vx));
        this.bossProjectiles.push({
          x: sx,
          y: sy,
          vx,
          vy,
          radius: 7,
          alive: true,
          color: PALETTE.coral,
        });
      }
      this.spawnParticles(boss.x, boss.y + boss.h / 2, PALETTE.coral, 10, 60, 180);
    } else if (boss.telegraphKind === 'beam') {
      for (let i = 0; i < boss.telegraphTargets.length; i++) {
        this.bossBeams.push({
          x: boss.telegraphTargets[i],
          width: 44,
          phase: 'telegraph',
          duration: 0.72,
          timer: 0.72,
        });
      }
    } else if (boss.telegraphKind === 'barrage') {
      const count = boss.phase === 2 ? 5 : 3;
      const spread = 0.75;
      const speed = 285;
      for (let i = 0; i < count; i++) {
        const t = (i / (count - 1)) * 2 - 1;
        const angle = Math.PI / 2 + t * spread;
        this.bossProjectiles.push({
          x: boss.x,
          y: boss.y + boss.h / 2 + 4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 7,
          alive: true,
          color: PALETTE.magenta,
        });
      }
    }
  }

  private handlePaddleHazardHit(hitX: number, hitY: number): void {
    this.paddle.stunTimer = 1.35; // Invulnerability grace window after taking a hit
    this.paddle.hitFlash = 0.25;
    this.hitstop = 0.05;
    this.addTrauma(0.6);
    this.damageVignette = 0.9;
    this.spawnShockwave(hitX, hitY, 76, PALETTE.coral);
    this.spawnParticles(hitX, hitY, PALETTE.coral, 18, 90, 290, 'shard');

    // If wide or laser active, shatter active upgrade shield instead of losing a life; otherwise lose a life!
    if (this.activeTimers.wide > 0 || this.activeTimers.laser > 0) {
      this.activeTimers.wide = 0;
      this.activeTimers.laser = 0;
      this.sound.playExplosion(false);
      this.spawnFloatingText(this.paddle.x, this.paddle.y - 28, 'UPGRADE SHATTERED', PALETTE.coral, 1.05);
      this.pushHud(true);
      return;
    }

    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    this.sound.playLifeLost();
    this.spawnFloatingText(this.paddle.x, this.paddle.y - 28, 'CORE DAMAGED -1', PALETTE.coral, 1.15);
    this.pushHud(true);

    if (this.lives <= 0) {
      this.pendingDefeat = true;
      this.defeatDelayTimer = 0.55;
    }
  }

  private handleLifeLost(): void {
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    this.activeTimers.laser = 0;
    this.activeTimers.pierce = 0;
    this.hitstop = 0.055;
    this.addTrauma(0.62);
    this.damageVignette = 0.95;
    this.sound.playLifeLost();
    this.spawnShockwave(this.paddle.x, ARENA_H - 18, 96, PALETTE.coral);

    if (this.lives <= 0) {
      this.pendingDefeat = true;
      this.defeatDelayTimer = 0.55;
      this.pushHud(true);
      return;
    }

    const baseSpeed = Math.min(
      BALL_MAX_SPEED - 140,
      BALL_BASE_SPEED + (this.stage - 1) * 14,
    );
    this.balls = [
      this.createBall(
        this.paddle.x,
        this.paddle.y - this.paddle.height / 2 - BALL_RADIUS - 2,
        true,
        baseSpeed,
      ),
    ];
    this.pushHud(true);
  }

  private checkStageClear(): void {
    if (this.stageTransitionTimer > 0) return;

    if (this.boss) {
      // Boss stage clears when boss is defeated (handled in damageBoss)
      return;
    }

    let remaining = 0;
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      if (b.alive && b.kind !== 'bumper') {
        remaining++;
      }
    }

    if (remaining === 0) {
      const clearBonus = 1000 + this.stage * 250;
      this.score += clearBonus;
      if (this.score > this.bestScore) this.bestScore = this.score;
      this.sound.playStageClear();
      this.spawnFloatingText(ARENA_W / 2, ARENA_H / 2 - 20, `STAGE CLEAR +${clearBonus}`, PALETTE.cyanGlow, 1.3);
      this.stageBanner = 'SECTOR CLEARED';
      this.stageBannerSub = isBossStage(this.stage + 1)
        ? 'WARNING: BOSS SIGNATURE DETECTED AHEAD'
        : `ADVANCING TO STAGE ${String(this.stage + 1).padStart(2, '0')}`;
      this.stageBannerTimer = 1.45;
      this.stageTransitionTimer = 1.4;
      this.pushHud(true);
    }
  }

  private finishRun(outcome: EndOutcome): void {
    this.keysHeld.clear();
    this.pointerDown = false;
    this.setBodyState('gameover');

    const board = loadLeaderboard();
    const qualifies =
      this.mode === 'arcade' && qualifiesForLeaderboard(this.score, board);
    const bossHpRemainingPct =
      this.boss && !this.boss.defeated
        ? Math.round((this.boss.hp / Math.max(1, this.boss.maxHp)) * 100)
        : null;

    const endSnapshot: EndRunSnapshot = {
      outcome,
      mode: this.mode,
      score: Math.round(this.score),
      bestScore: Math.round(Math.max(this.bestScore, this.score)),
      stageReached: this.stage,
      bricksDestroyed: this.bricksDestroyed,
      bossesDefeated: this.bossesDefeated,
      maxCombo: this.maxCombo,
      durationSeconds: Math.round(this.runElapsed),
      bossHpRemainingPct,
      qualifiesForBoard: qualifies,
    };

    this.pushHud(true);
    this.callbacks.onGameEnd(endSnapshot);
  }

  private pushHud(force = false, nowMs = performance.now()): void {
    const snap: HudSnapshot = {
      status: this.status,
      mode: this.mode,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      stage: this.stage,
      stageName: this.stageName,
      isBossStage: isBossStage(this.stage),
      lives: this.lives,
      maxLives: MAX_LIVES,
      combo: this.combo,
      ballCount: this.balls.length,
      hasDockedBall: this.balls.some((b) => b.docked),
      muted: this.sound.isMuted(),
      bossName: this.boss ? this.boss.name : null,
      bossHp: this.boss ? Math.round(this.boss.hp) : 0,
      bossMaxHp: this.boss ? Math.round(this.boss.maxHp) : 0,
      bossGhostHp: this.boss ? Math.round(this.boss.ghostHp) : 0,
      bossPhase: this.boss ? this.boss.phase : 1,
      powerUps: {
        laser: Number(this.activeTimers.laser.toFixed(1)),
        wide: Number(this.activeTimers.wide.toFixed(1)),
        pierce: Number(this.activeTimers.pierce.toFixed(1)),
      },
      stageBanner: this.stageBanner,
      stageBannerSub: this.stageBannerSub,
    };

    const key = `${snap.status}|${snap.score}|${snap.stage}|${snap.lives}|${snap.combo}|${snap.ballCount}|${snap.hasDockedBall}|${snap.muted}|${snap.bossHp}|${snap.bossGhostHp}|${snap.bossPhase}|${snap.powerUps.laser}|${snap.powerUps.wide}|${snap.powerUps.pierce}|${snap.stageBanner}`;
    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.lastHudPush = nowMs;
    this.callbacks.onHudChange(snap);
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Outer deep obsidian backdrop
    ctx.fillStyle = PALETTE.bgDeep;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Camera shake offset (trauma^2)
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 13;
    const shakeX = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.translate(this.arenaOffsetX + shakeX, this.arenaOffsetY + shakeY);
    ctx.scale(this.arenaScale, this.arenaScale);

    this.drawArenaFrame(ctx);
    this.drawBossBeams(ctx);
    this.drawBricks(ctx);
    if (this.boss) {
      this.drawBoss(ctx, this.boss);
    }
    this.drawPowerUps(ctx);
    this.drawLasers(ctx);
    this.drawBossProjectiles(ctx);
    this.drawPaddle(ctx);
    this.drawBalls(ctx);
    this.drawShockwaves(ctx);
    this.drawParticles(ctx);
    this.drawFloatingTexts(ctx);

    // Launch vector cue when ball is docked during active play
    if (this.status === 'playing' && !this.pendingDefeat) {
      const dockedBall = this.balls.find((b) => b.docked);
      if (dockedBall) {
        this.drawLaunchCue(ctx, dockedBall);
      }
    }

    // Critical damage / low-HP peripheral border pulse (zero gradient allocs)
    if (this.damageVignette > 0.02 || (this.status === 'playing' && this.lives === 1)) {
      const alpha = Math.max(
        this.damageVignette * 0.45,
        this.status === 'playing' && this.lives === 1
          ? 0.14 + Math.sin(performance.now() * 0.006) * 0.06
          : 0,
      );
      ctx.strokeStyle = `rgba(244, 63, 94, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(WALL_PAD + 5, TOP_WALL + 5, ARENA_W - WALL_PAD * 2 - 10, ARENA_H - TOP_WALL - 18);
    }

    ctx.restore();
  }

  private drawArenaFrame(ctx: CanvasRenderingContext2D): void {
    const innerX = WALL_PAD;
    const innerY = TOP_WALL;
    const innerW = ARENA_W - WALL_PAD * 2;
    const innerH = ARENA_H - TOP_WALL - 8;

    // Playfield floor
    ctx.fillStyle = PALETTE.arenaFloor;
    ctx.fillRect(innerX, innerY, innerW, innerH);

    // Crisp architectural grid with gentle vertical drift
    ctx.strokeStyle = PALETTE.arenaGrid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = innerX + 40; x < innerX + innerW; x += 40) {
      ctx.moveTo(x, innerY);
      ctx.lineTo(x, innerY + innerH);
    }
    for (let y = innerY + (this.gridScroll % 40); y < innerY + innerH; y += 40) {
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerX + innerW, y);
    }
    ctx.stroke();

    // Subtle hazard drain line at bottom
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerX + 24, ARENA_H - 12);
    ctx.lineTo(innerX + innerW - 24, ARENA_H - 12);
    ctx.stroke();

    // Architectural outer rails (left, top, right)
    ctx.strokeStyle = PALETTE.railInner;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerX, innerY + innerH);
    ctx.lineTo(innerX, innerY);
    ctx.lineTo(innerX + innerW, innerY);
    ctx.lineTo(innerX + innerW, innerY + innerH);
    ctx.stroke();

    // Neon corner bracket accents
    const accent = this.boss ? PALETTE.coral : PALETTE.cyan;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    const corner = 24;
    // Top-left corner
    ctx.beginPath();
    ctx.moveTo(innerX, innerY + corner);
    ctx.lineTo(innerX, innerY);
    ctx.lineTo(innerX + corner, innerY);
    ctx.stroke();
    // Top-right corner
    ctx.beginPath();
    ctx.moveTo(innerX + innerW - corner, innerY);
    ctx.lineTo(innerX + innerW, innerY);
    ctx.lineTo(innerX + innerW, innerY + corner);
    ctx.stroke();
  }

  private drawBricks(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      if (!b.alive) continue;

      const flash = b.hitFlash > 0;
      const r = 4;

      ctx.save();
      this.roundRectPath(ctx, b.x, b.y, b.w, b.h, r);

      if (flash) {
        ctx.fillStyle = PALETTE.white;
        ctx.fill();
      } else if (b.kind === 'bumper') {
        ctx.fillStyle = '#141E33';
        ctx.fill();
        ctx.strokeStyle = PALETTE.cyan;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Inner diagonal hatch
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(b.x + 8, b.y + b.h - 4);
        ctx.lineTo(b.x + b.w - 8, b.y + 4);
        ctx.stroke();
      } else {
        // Vivid backlit neon acrylic brick with crisp top specular and dark lower bevel
        ctx.fillStyle = b.kind === 'armored' ? '#3B4A62' : b.color;
        ctx.globalAlpha = b.kind === 'armored' ? 0.96 : 0.9;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Subtle bottom inner depth shade
        ctx.fillStyle = 'rgba(6, 8, 17, 0.32)';
        ctx.fillRect(b.x + 2, b.y + b.h - 5, b.w - 4, 3.5);

        // Specular top edge highlight
        ctx.fillStyle = b.accent;
        ctx.fillRect(b.x + 3, b.y + 1.5, b.w - 6, 2.5);

        // Crisp border
        ctx.strokeStyle = b.accent;
        ctx.lineWidth = b.kind === 'armored' ? 1.8 : 1.25;
        ctx.stroke();

        // Kind-specific silhouette cue (non-hue-only!)
        if (b.kind === 'nova') {
          const cx = b.x + b.w / 2;
          const cy = b.y + b.h / 2;
          ctx.fillStyle = '#0A0F1E';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 5.5);
          ctx.lineTo(cx + 5.5, cy);
          ctx.lineTo(cx, cy + 5.5);
          ctx.lineTo(cx - 5.5, cy);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.1, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 'armored') {
          // Armor rivets + cracks when damaged
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(b.x + 5, b.y + b.h / 2 - 1.5, 3, 3);
          ctx.fillRect(b.x + b.w - 8, b.y + b.h / 2 - 1.5, 3, 3);
          if (b.hp < b.maxHp) {
            ctx.strokeStyle = '#060811';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(b.x + b.w * 0.35, b.y + 2);
            ctx.lineTo(b.x + b.w * 0.48, b.y + b.h * 0.55);
            ctx.lineTo(b.x + b.w * 0.42, b.y + b.h - 2);
            if (b.hp === 1) {
              ctx.moveTo(b.x + b.w * 0.68, b.y + 3);
              ctx.lineTo(b.x + b.w * 0.54, b.y + b.h * 0.6);
            }
            ctx.stroke();
          }
        } else if (b.kind === 'sentinel') {
          const cx = b.x + b.w / 2;
          const cy = b.y + b.h / 2;
          ctx.strokeStyle = '#0A0F1E';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 9, cy);
          ctx.lineTo(cx + 9, cy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private drawBossBeams(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.bossBeams.length; i++) {
      const beam = this.bossBeams[i];
      const top = this.boss ? this.boss.y + this.boss.h / 2 : TOP_WALL;
      const h = ARENA_H - top - 8;

      if (beam.phase === 'telegraph') {
        const progress = 1 - beam.timer / beam.duration;
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.032);
        ctx.fillStyle = `rgba(244, 63, 94, ${(0.08 + progress * 0.16 + pulse * 0.06).toFixed(3)})`;
        ctx.fillRect(beam.x - beam.width / 2, top, beam.width, h);

        ctx.strokeStyle = `rgba(251, 113, 133, ${(0.55 + pulse * 0.4).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(beam.x - beam.width / 2, top);
        ctx.lineTo(beam.x - beam.width / 2, top + h);
        ctx.moveTo(beam.x + beam.width / 2, top);
        ctx.lineTo(beam.x + beam.width / 2, top + h);
        ctx.stroke();
        ctx.setLineDash([]);

        // Center converging charge line
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 1 + progress * 3;
        ctx.beginPath();
        ctx.moveTo(beam.x, top);
        ctx.lineTo(beam.x, top + h);
        ctx.stroke();
      } else {
        const alpha = beam.phase === 'fade' ? beam.timer / beam.duration : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.fillRect(beam.x - beam.width / 2, top, beam.width, h);
        ctx.fillStyle = PALETTE.coral;
        ctx.fillRect(beam.x - beam.width * 0.26, top, beam.width * 0.52, h);
        ctx.fillStyle = PALETTE.white;
        ctx.fillRect(beam.x - beam.width * 0.1, top, beam.width * 0.2, h);
        ctx.restore();
      }
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, boss: BossEntity): void {
    if (boss.defeated && boss.koTimer <= 0) return;

    ctx.save();
    if (boss.defeated) {
      ctx.globalAlpha = Math.max(0, boss.koTimer / 0.7);
    }

    // Telegraph sightlines before volley/barrage
    if (boss.telegraphTimer > 0 && (boss.telegraphKind === 'volley' || boss.telegraphKind === 'barrage')) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.04);
      ctx.strokeStyle = `rgba(251, 113, 133, ${(0.45 + pulse * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      for (let i = 0; i < boss.telegraphTargets.length; i++) {
        const sx = boss.telegraphTargets[i];
        ctx.beginPath();
        ctx.moveTo(sx, boss.y + boss.h / 2);
        ctx.lineTo(this.paddle.x + (sx - boss.x) * 0.4, this.paddle.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    const bx = boss.x - boss.w / 2;
    const by = boss.y - boss.h / 2;
    const primary = boss.phase === 2 ? PALETTE.crimson : PALETTE.coral;

    // Outer hexagonal/chamfered dreadnought silhouette
    ctx.beginPath();
    ctx.moveTo(bx + 20, by);
    ctx.lineTo(bx + boss.w - 20, by);
    ctx.lineTo(bx + boss.w, by + 18);
    ctx.lineTo(bx + boss.w - 12, by + boss.h);
    ctx.lineTo(bx + 12, by + boss.h);
    ctx.lineTo(bx, by + 18);
    ctx.closePath();

    ctx.fillStyle = boss.hitFlash > 0 ? PALETTE.white : '#131B2F';
    ctx.fill();
    ctx.strokeStyle = boss.hitFlash > 0 ? PALETTE.white : primary;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Symmetric architectural wing armor struts
    ctx.strokeStyle = boss.phase === 2 ? 'rgba(251, 113, 133, 0.55)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx + 16, by + 16);
    ctx.lineTo(boss.x - 28, boss.y);
    ctx.lineTo(bx + 24, by + boss.h - 10);
    ctx.moveTo(bx + boss.w - 16, by + 16);
    ctx.lineTo(boss.x + 28, boss.y);
    ctx.lineTo(bx + boss.w - 24, by + boss.h - 10);
    ctx.stroke();

    // Inner glowing energy core
    const corePulse = 1 + Math.sin(performance.now() * (boss.phase === 2 ? 0.016 : 0.008)) * 0.14;
    const coreR = (boss.phase === 2 ? 17 : 14) * corePulse;
    ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, coreR * 1.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, coreR * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Symmetric twin turret emitters cleanly anchored to lower wing hull
    const emitterColor = boss.telegraphTimer > 0 ? PALETTE.amberGlow : primary;
    ctx.fillStyle = '#0A1020';
    ctx.strokeStyle = emitterColor;
    ctx.lineWidth = 1.8;
    ctx.fillRect(boss.x - 56, boss.y + boss.h / 2 - 4, 14, 10);
    ctx.strokeRect(boss.x - 56, boss.y + boss.h / 2 - 4, 14, 10);
    ctx.fillRect(boss.x + 42, boss.y + boss.h / 2 - 4, 14, 10);
    ctx.strokeRect(boss.x + 42, boss.y + boss.h / 2 - 4, 14, 10);
    ctx.fillStyle = emitterColor;
    ctx.fillRect(boss.x - 52, boss.y + boss.h / 2 + 2, 6, 4);
    ctx.fillRect(boss.x + 46, boss.y + boss.h / 2 + 2, 6, 4);

    // Orbiting energy shields
    for (let i = 0; i < boss.shields.length; i++) {
      const sh = boss.shields[i];
      const sx = boss.x + sh.offsetX - sh.w / 2;
      const sy = boss.y + sh.offsetY - sh.h / 2;
      this.roundRectPath(ctx, sx, sy, sh.w, sh.h, 4);
      ctx.fillStyle = sh.hitFlash > 0 ? PALETTE.white : '#0E2438';
      ctx.fill();
      ctx.strokeStyle = sh.hitFlash > 0 ? PALETTE.white : PALETTE.cyan;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPowerUps(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.powerUps.length; i++) {
      const cap = this.powerUps[i];
      const meta = POWERUP_META[cap.kind];
      const x = cap.x - cap.w / 2;
      const y = cap.y - cap.h / 2;

      ctx.save();
      this.roundRectPath(ctx, x, y, cap.w, cap.h, 5);
      ctx.fillStyle = '#0B1222';
      ctx.fill();
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Side energy caps
      ctx.fillStyle = meta.color;
      ctx.fillRect(x + 2, y + 3, 5, cap.h - 6);
      ctx.fillRect(x + cap.w - 7, y + 3, 5, cap.h - 6);

      // High-contrast letter glyph
      ctx.fillStyle = PALETTE.white;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.code, cap.x, cap.y + 0.5);
      ctx.restore();
    }
  }

  private drawLasers(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (let i = 0; i < this.lasers.length; i++) {
      const l = this.lasers[i];
      ctx.fillStyle = 'rgba(52, 211, 153, 0.32)';
      ctx.fillRect(l.x - 4, l.y - 2, 8, l.h + 4);
      ctx.fillStyle = PALETTE.lime;
      ctx.fillRect(l.x - 2, l.y, 4, l.h);
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(l.x - 0.9, l.y + 2, 1.8, l.h - 4);
    }
    ctx.restore();
  }

  private drawBossProjectiles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.bossProjectiles.length; i++) {
      const p = this.bossProjectiles[i];
      ctx.fillStyle = 'rgba(244, 63, 94, 0.26)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.white;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPaddle(ctx: CanvasRenderingContext2D): void {
    const p = this.paddle;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.squashX, p.squashY);

    if (p.stunTimer > 0 && Math.floor(performance.now() / 65) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const hw = p.width / 2;
    const hh = p.height / 2;

    // Subtle underglow beneath paddle
    const glowColor =
      this.activeTimers.laser > 0
        ? 'rgba(52, 211, 153, 0.25)'
        : this.activeTimers.wide > 0
          ? 'rgba(245, 158, 11, 0.25)'
          : 'rgba(34, 211, 238, 0.24)';
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.ellipse(0, hh + 3, hw * 0.92, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main chamfered paddle chassis
    const accent =
      this.activeTimers.laser > 0
        ? PALETTE.lime
        : this.activeTimers.wide > 0
          ? PALETTE.amber
          : PALETTE.cyan;

    this.roundRectPath(ctx, -hw, -hh, p.width, p.height, 6);
    ctx.fillStyle = p.hitFlash > 0 ? PALETTE.white : '#121E36';
    ctx.fill();
    ctx.strokeStyle = p.hitFlash > 0 ? PALETTE.white : accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Glowing top energy rail
    ctx.fillStyle = accent;
    ctx.fillRect(-hw + 12, -hh + 1.5, p.width - 24, 3);

    // Center alignment notch
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(-6, -2, 12, 4);

    // Twin laser pods when Laser power-up is active
    if (this.activeTimers.laser > 0) {
      const podOffset = p.width * 0.42;
      ctx.fillStyle = PALETTE.lime;
      ctx.fillRect(-podOffset - 3.5, -hh - 6, 7, 7);
      ctx.fillRect(podOffset - 3.5, -hh - 6, 7, 7);
      if (p.muzzleFlash > 0) {
        ctx.fillStyle = PALETTE.white;
        ctx.beginPath();
        ctx.arc(-podOffset, -hh - 8, 5, 0, Math.PI * 2);
        ctx.arc(podOffset, -hh - 8, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawBalls(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      const trailColor = b.pierce ? PALETTE.magenta : PALETTE.cyan;

      // Smooth fading neon trail
      if (b.trailCount > 1 && !b.docked) {
        for (let t = 0; t < b.trailCount; t++) {
          const idx = (b.trailHead - 1 - t + BALL_TRAIL_LEN) % BALL_TRAIL_LEN;
          const pt = b.trail[idx];
          const ratio = 1 - t / b.trailCount;
          ctx.fillStyle = trailColor;
          ctx.globalAlpha = ratio * 0.28;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, b.radius * ratio * 0.92, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.squashX, b.squashY);

      // Outer halo (zero gradient allocs)
      ctx.fillStyle = b.pierce
        ? 'rgba(232, 121, 249, 0.28)'
        : 'rgba(34, 211, 238, 0.26)';
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * 1.95, 0, Math.PI * 2);
      ctx.fill();

      // Core orb
      ctx.fillStyle = b.pierce ? '#F5D0FE' : PALETTE.white;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = b.pierce ? PALETTE.magenta : PALETTE.cyan;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawLaunchCue(ctx: CanvasRenderingContext2D, ball: Ball): void {
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.008);
    ctx.save();
    ctx.strokeStyle = `rgba(103, 232, 249, ${(0.45 + pulse * 0.4).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y - 10);
    ctx.lineTo(ball.x + 12, ball.y - 78);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = `rgba(226, 232, 240, ${(0.72 + pulse * 0.28).toFixed(3)})`;
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LAUNCH · SPACE / TAP', ARENA_W / 2, PADDLE_Y - 58);
    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (!s.active) continue;
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha * 0.78;
      ctx.lineWidth = 1.5 + alpha * 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.kind === 'shard') {
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#060811';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
