import { BALL_MAX_SPEED, BALL_TRAIL_LEN } from './constants';
import { Ball, Brick } from './types';

export interface BounceResult {
  vx: number;
  vy: number;
  speed: number;
  offset: number;
}

export interface CircleRectHit {
  hit: boolean;
  nx: number;
  ny: number;
  overlap: number;
  hitX: number;
  hitY: number;
}

/**
 * Computes responsive paddle bounce velocity with hit-offset angle steering,
 * paddle momentum ("english") transfer, and vertical angle clamping to prevent horizontal loops.
 */
export function computePaddleBounce(
  ballX: number,
  ballSpeed: number,
  paddleX: number,
  paddleWidth: number,
  paddleVx: number,
  speedBoost = 6,
): BounceResult {
  const halfW = Math.max(1, paddleWidth / 2);
  const rawOffset = (ballX - paddleX) / halfW;
  const clampedOffset = Math.max(-1, Math.min(1, rawOffset));

  // Non-linear steering curve gives fine center control and crisp corner angles (up to ~64 deg)
  const shaped =
    Math.sign(clampedOffset) * Math.pow(Math.abs(clampedOffset), 1.12);
  const maxAngle = (64 * Math.PI) / 180;
  const englishAngle = Math.max(-0.24, Math.min(0.24, (paddleVx / 1400) * 0.24));
  const finalAngle = Math.max(
    -maxAngle,
    Math.min(maxAngle, shaped * maxAngle + englishAngle),
  );

  const nextSpeed = Math.min(BALL_MAX_SPEED, ballSpeed + speedBoost);
  let vx = Math.sin(finalAngle) * nextSpeed;
  let vy = -Math.cos(finalAngle) * nextSpeed;

  // Enforce a safe minimum upward velocity ratio so ball never skims horizontally forever
  const minVy = -nextSpeed * 0.36;
  if (vy > minVy) {
    vy = minVy;
    const signX = vx === 0 ? 1 : Math.sign(vx);
    vx = signX * Math.sqrt(Math.max(0, nextSpeed * nextSpeed - vy * vy));
  }

  return { vx, vy, speed: nextSpeed, offset: clampedOffset };
}

/**
 * Prevents near-horizontal infinite loops after wall/brick bounces by tilting shallow vectors.
 */
export function enforceVerticalComponent(
  vx: number,
  vy: number,
  speed: number,
  minRatio = 0.22,
): { vx: number; vy: number } {
  const minVy = speed * minRatio;
  if (Math.abs(vy) >= minVy) {
    return { vx, vy };
  }
  const signY = vy === 0 ? -1 : Math.sign(vy);
  const signX = vx === 0 ? 1 : Math.sign(vx);
  const clampedVy = signY * minVy;
  const clampedVx =
    signX * Math.sqrt(Math.max(0, speed * speed - clampedVy * clampedVy));
  return { vx: clampedVx, vy: clampedVy };
}

/**
 * Accurate circle-vs-AABB intersection returning surface normal and penetration overlap.
 */
export function resolveCircleRectCollision(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): CircleRectHit {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));

  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq > radius * radius) {
    return { hit: false, nx: 0, ny: 0, overlap: 0, hitX: closestX, hitY: closestY };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    return {
      hit: true,
      nx: dx / dist,
      ny: dy / dist,
      overlap: radius - dist,
      hitX: closestX,
      hitY: closestY,
    };
  }

  // Center is inside the rectangle — push out along shallowest penetration axis
  const leftPen = cx - rx;
  const rightPen = rx + rw - cx;
  const topPen = cy - ry;
  const bottomPen = ry + rh - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

  if (minPen === leftPen) {
    return { hit: true, nx: -1, ny: 0, overlap: radius + leftPen, hitX: rx, hitY: cy };
  }
  if (minPen === rightPen) {
    return { hit: true, nx: 1, ny: 0, overlap: radius + rightPen, hitX: rx + rw, hitY: cy };
  }
  if (minPen === topPen) {
    return { hit: true, nx: 0, ny: -1, overlap: radius + topPen, hitX: cx, hitY: ry };
  }
  return { hit: true, nx: 0, ny: 1, overlap: radius + bottomPen, hitX: cx, hitY: ry + rh };
}

/**
 * Returns living destructible bricks within blast radius of an exploded Nova brick.
 */
export function getExplosiveChainTargets(
  origin: Brick,
  bricks: Brick[],
  blastRadius = 115,
): Brick[] {
  const ox = origin.x + origin.w / 2;
  const oy = origin.y + origin.h / 2;
  const radiusSq = blastRadius * blastRadius;
  const targets: Brick[] = [];

  for (let i = 0; i < bricks.length; i++) {
    const b = bricks[i];
    if (!b.alive || b.id === origin.id || b.kind === 'bumper') continue;
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const dx = bx - ox;
    const dy = by - oy;
    if (dx * dx + dy * dy <= radiusSq) {
      targets.push(b);
    }
  }
  return targets;
}

/**
 * Splits active balls into angled tri-balls up to maxBalls.
 */
export function spawnMultiballSplit(
  balls: Ball[],
  maxBalls: number,
  nextIdRef: { current: number },
): Ball[] {
  if (balls.length >= maxBalls) return [];

  const spawned: Ball[] = [];
  const sourceSnapshot = balls.slice();
  const spreadAngles = [-0.34, 0.34];

  for (let i = 0; i < sourceSnapshot.length; i++) {
    const src = sourceSnapshot[i];
    const baseAngle = src.docked
      ? -Math.PI / 2
      : Math.atan2(src.vy, src.vx);

    for (let j = 0; j < spreadAngles.length; j++) {
      if (balls.length + spawned.length >= maxBalls) break;

      const angle = baseAngle + spreadAngles[j];
      const vx = Math.cos(angle) * src.speed;
      const vy = Math.sin(angle) * src.speed;
      const safe = enforceVerticalComponent(vx, vy, src.speed, 0.3);

      const trail = new Array(BALL_TRAIL_LEN);
      for (let t = 0; t < BALL_TRAIL_LEN; t++) {
        trail[t] = { x: src.x, y: src.y };
      }

      spawned.push({
        id: nextIdRef.current++,
        x: src.x,
        y: src.y,
        vx: safe.vx,
        vy: safe.vy,
        radius: src.radius,
        speed: src.speed,
        docked: false,
        dockOffset: 0,
        pierce: src.pierce,
        hitFlash: 0.14,
        squashX: 1.2,
        squashY: 0.85,
        trail,
        trailHead: 0,
        trailCount: 0,
      });
    }
  }

  return spawned;
}

export function calculateBrickScore(
  basePoints: number,
  comboCount: number,
  stage: number,
): number {
  const comboMult = 1 + Math.min(10, Math.max(0, comboCount - 1)) * 0.25;
  const stageBonus = 1 + Math.min(12, Math.max(0, stage - 1)) * 0.08;
  return Math.round(basePoints * comboMult * stageBonus);
}

export function isBossStage(stage: number): boolean {
  return stage > 0 && stage % 5 === 0;
}
