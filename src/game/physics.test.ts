import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBrickScore,
  computePaddleBounce,
  enforceVerticalComponent,
  getExplosiveChainTargets,
  isBossStage,
  resolveCircleRectCollision,
  spawnMultiballSplit,
} from './physics';
import { buildStage } from './stages';
import { Ball, Brick } from './types';

test('paddle bounce steers straight up on center hit and angles outward on edges', () => {
  const center = computePaddleBounce(400, 450, 400, 120, 0, 0);
  assert.ok(Math.abs(center.vx) < 1e-6);
  assert.ok(center.vy < -449);

  const rightEdge = computePaddleBounce(460, 450, 400, 120, 0, 0);
  assert.ok(rightEdge.vx > 300);
  assert.ok(rightEdge.vy < -150);

  const leftEdge = computePaddleBounce(340, 450, 400, 120, 0, 0);
  assert.ok(leftEdge.vx < -300);
  assert.ok(leftEdge.vy < -150);
});

test('paddle velocity transfers horizontal english spin to ball trajectory', () => {
  const still = computePaddleBounce(400, 450, 400, 120, 0, 0);
  const movingRight = computePaddleBounce(400, 450, 400, 120, 700, 0);
  assert.ok(movingRight.vx > still.vx + 30);
});

test('enforceVerticalComponent prevents near-horizontal infinite loops', () => {
  const fixed = enforceVerticalComponent(500, 5, 500, 0.25);
  assert.ok(Math.abs(fixed.vy) >= 124.9);
  const mag = Math.hypot(fixed.vx, fixed.vy);
  assert.ok(Math.abs(mag - 500) < 0.5);
});

test('circle-vs-rect collision detects top hit normal and misses outside radius', () => {
  const hit = resolveCircleRectCollision(120, 94, 8, 100, 100, 60, 20);
  assert.equal(hit.hit, true);
  assert.equal(hit.nx, 0);
  assert.equal(hit.ny, -1);
  assert.ok(Math.abs(hit.overlap - 2) < 0.01);

  const miss = resolveCircleRectCollision(120, 80, 8, 100, 100, 60, 20);
  assert.equal(miss.hit, false);
});

test('explosive nova brick chain targets adjacent destructible bricks only', () => {
  const makeBrick = (id: number, x: number, y: number, kind: Brick['kind']): Brick => ({
    id,
    x,
    y,
    w: 50,
    h: 20,
    kind,
    hp: 1,
    maxHp: 1,
    color: '#fff',
    accent: '#fff',
    points: 100,
    hitFlash: 0,
    vx: 0,
    minX: x,
    maxX: x,
    alive: true,
    koTimer: 0,
  });

  const origin = makeBrick(1, 200, 200, 'nova');
  const nearStd = makeBrick(2, 260, 200, 'standard');
  const nearBumper = makeBrick(3, 140, 200, 'bumper');
  const farStd = makeBrick(4, 500, 200, 'standard');

  const targets = getExplosiveChainTargets(origin, [origin, nearStd, nearBumper, farStd], 110);
  assert.deepEqual(
    targets.map((b) => b.id),
    [2],
  );
});

test('multiball split triples active balls and respects max ball cap', () => {
  const baseBall: Ball = {
    id: 1,
    x: 420,
    y: 400,
    vx: 0,
    vy: -450,
    radius: 7.5,
    speed: 450,
    docked: false,
    dockOffset: 0,
    pierce: false,
    hitFlash: 0,
    squashX: 1,
    squashY: 1,
    trail: [],
    trailHead: 0,
    trailCount: 0,
  };

  const nextId = { current: 2 };
  const added = spawnMultiballSplit([baseBall], 12, nextId);
  assert.equal(added.length, 2);
  assert.notEqual(added[0].vx, added[1].vx);

  const capped = spawnMultiballSplit([baseBall, ...added], 4, nextId);
  assert.equal(capped.length, 1);
});

test('boss stages trigger strictly every five stages with distinct archetypes', () => {
  assert.equal(isBossStage(1), false);
  assert.equal(isBossStage(4), false);
  assert.equal(isBossStage(5), true);
  assert.equal(isBossStage(10), true);
  assert.equal(isBossStage(15), true);

  const s1 = buildStage(1);
  assert.equal(s1.isBoss, false);
  assert.equal(s1.boss, null);
  assert.ok(s1.bricks.length >= 30);

  const s5 = buildStage(5);
  assert.equal(s5.isBoss, true);
  assert.equal(s5.boss?.archetype, 'aegis_warden');
  assert.ok((s5.boss?.hp ?? 0) > 20);

  const s10 = buildStage(10);
  assert.equal(s10.isBoss, true);
  assert.equal(s10.boss?.archetype, 'prism_hydra');

  const s15 = buildStage(15);
  assert.equal(s15.isBoss, true);
  assert.equal(s15.boss?.archetype, 'overlord_nexus');
});

test('combo and stage progression scale brick score upward as integers', () => {
  const s1c1 = calculateBrickScore(100, 1, 1);
  const s1c5 = calculateBrickScore(100, 5, 1);
  const s6c5 = calculateBrickScore(100, 5, 6);
  assert.equal(s1c1, 100);
  assert.ok(s1c5 > s1c1);
  assert.ok(s6c5 > s1c5);
  assert.equal(Number.isInteger(s6c5), true);
});
