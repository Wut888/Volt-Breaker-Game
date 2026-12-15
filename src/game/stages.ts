import { ARENA_W, PALETTE, TOP_WALL, WALL_PAD } from './constants';
import { isBossStage } from './physics';
import { BossArchetype, BossEntity, BossShield, Brick, BrickKind } from './types';

export interface StageDefinition {
  stage: number;
  name: string;
  isBoss: boolean;
  bricks: Brick[];
  boss: BossEntity | null;
}

const ROW_THEMES: Array<{ color: string; accent: string }> = [
  { color: '#FB7185', accent: '#FDA4AF' }, // Coral
  { color: '#F59E0B', accent: '#FCD34D' }, // Solar Amber
  { color: '#22D3EE', accent: '#A5F3FC' }, // Electric Cyan
  { color: '#34D399', accent: '#6EE7B7' }, // Acid Lime
  { color: '#A78BFA', accent: '#DDD6FE' }, // Soft Violet
  { color: '#38BDF8', accent: '#BAE6FD' }, // Sky Pulse
];

const STAGE_NAMES = [
  'Ignition Grid',
  'Prism Bastion',
  'Nova Conduit',
  'Sentinel Vault',
  'Aegis Warden',
  'Twin Citadels',
  'Hyper Lattice',
  'Reactor Core',
  'Obsidian Gate',
  'Prism Hydra',
  'Vortex Array',
  'Chrome Spire',
  'Pulse Matrix',
  'Helios Wall',
  'Overlord Nexus',
];

function createBrick(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: BrickKind,
  rowIdx: number,
  tier: number,
): Brick {
  const theme = ROW_THEMES[rowIdx % ROW_THEMES.length];
  if (kind === 'armored') {
    const maxHp = 2 + Math.min(2, tier);
    return {
      id,
      x,
      y,
      w,
      h,
      kind,
      hp: maxHp,
      maxHp,
      color: '#64748B',
      accent: '#E2E8F0',
      points: 220,
      hitFlash: 0,
      vx: 0,
      minX: x,
      maxX: x,
      alive: true,
      koTimer: 0,
    };
  }
  if (kind === 'nova') {
    return {
      id,
      x,
      y,
      w,
      h,
      kind,
      hp: 1,
      maxHp: 1,
      color: '#F59E0B',
      accent: '#FEF08A',
      points: 260,
      hitFlash: 0,
      vx: 0,
      minX: x,
      maxX: x,
      alive: true,
      koTimer: 0,
    };
  }
  if (kind === 'sentinel') {
    const speed = 78 + tier * 20;
    return {
      id,
      x,
      y,
      w,
      h,
      kind,
      hp: 2,
      maxHp: 2,
      color: '#E879F9',
      accent: '#F5D0FE',
      points: 300,
      hitFlash: 0,
      vx: rowIdx % 2 === 0 ? speed : -speed,
      minX: WALL_PAD + 20,
      maxX: ARENA_W - WALL_PAD - 20 - w,
      alive: true,
      koTimer: 0,
    };
  }
  if (kind === 'bumper') {
    return {
      id,
      x,
      y,
      w,
      h,
      kind,
      hp: 999,
      maxHp: 999,
      color: '#1E293B',
      accent: PALETTE.cyan,
      points: 0,
      hitFlash: 0,
      vx: 0,
      minX: x,
      maxX: x,
      alive: true,
      koTimer: 0,
    };
  }
  return {
    id,
    x,
    y,
    w,
    h,
    kind: 'standard',
    hp: 1,
    maxHp: 1,
    color: theme.color,
    accent: theme.accent,
    points: 100,
    hitFlash: 0,
    vx: 0,
    minX: x,
    maxX: x,
    alive: true,
    koTimer: 0,
  };
}

/**
 * Generates boss entity for every 5th stage (5, 10, 15, ...).
 */
export function createBossForStage(stage: number): BossEntity {
  const bossTier = Math.max(1, Math.floor(stage / 5));
  const archetypeIndex = (bossTier - 1) % 3;
  const archetype: BossArchetype =
    archetypeIndex === 0
      ? 'aegis_warden'
      : archetypeIndex === 1
        ? 'prism_hydra'
        : 'overlord_nexus';

  const baseHp = 26 + (bossTier - 1) * 12;

  if (archetype === 'aegis_warden') {
    const shields: BossShield[] = [
      {
        offsetX: -76,
        offsetY: 56,
        w: 64,
        h: 12,
        orbitAngle: 0,
        orbitSpeed: 1.55,
        orbitRadiusX: 88,
        orbitRadiusY: 16,
        hitFlash: 0,
      },
      {
        offsetX: 76,
        offsetY: 56,
        w: 64,
        h: 12,
        orbitAngle: Math.PI,
        orbitSpeed: 1.55,
        orbitRadiusX: 88,
        orbitRadiusY: 16,
        hitFlash: 0,
      },
    ];
    return {
      archetype,
      name: 'AEGIS WARDEN',
      subtitle: 'Shielded Core Sentinel',
      x: ARENA_W / 2,
      y: TOP_WALL + 116,
      w: 154,
      h: 58,
      vx: 118 + bossTier * 14,
      baseY: TOP_WALL + 116,
      hp: baseHp,
      maxHp: baseHp,
      ghostHp: baseHp,
      phase: 1,
      hitFlash: 0,
      moveTimer: 0,
      attackTimer: 2.3,
      telegraphTimer: 0,
      telegraphKind: 'none',
      telegraphTargets: [],
      shields,
      koTimer: 0,
      defeated: false,
    };
  }

  if (archetype === 'prism_hydra') {
    const shields: BossShield[] = [
      {
        offsetX: -94,
        offsetY: 10,
        w: 44,
        h: 14,
        orbitAngle: 0,
        orbitSpeed: 2.1,
        orbitRadiusX: 112,
        orbitRadiusY: 42,
        hitFlash: 0,
      },
      {
        offsetX: 94,
        offsetY: 10,
        w: 44,
        h: 14,
        orbitAngle: (Math.PI * 2) / 3,
        orbitSpeed: 2.1,
        orbitRadiusX: 112,
        orbitRadiusY: 42,
        hitFlash: 0,
      },
      {
        offsetX: 0,
        offsetY: 54,
        w: 44,
        h: 14,
        orbitAngle: (Math.PI * 4) / 3,
        orbitSpeed: 2.1,
        orbitRadiusX: 112,
        orbitRadiusY: 42,
        hitFlash: 0,
      },
    ];
    return {
      archetype,
      name: 'PRISM HYDRA',
      subtitle: 'Tri-Beam Sweeper',
      x: ARENA_W / 2,
      y: TOP_WALL + 124,
      w: 168,
      h: 62,
      vx: 146 + bossTier * 14,
      baseY: TOP_WALL + 124,
      hp: baseHp + 6,
      maxHp: baseHp + 6,
      ghostHp: baseHp + 6,
      phase: 1,
      hitFlash: 0,
      moveTimer: 0,
      attackTimer: 2.1,
      telegraphTimer: 0,
      telegraphKind: 'none',
      telegraphTargets: [],
      shields,
      koTimer: 0,
      defeated: false,
    };
  }

  const shields: BossShield[] = [
    {
      offsetX: -100,
      offsetY: 52,
      w: 56,
      h: 12,
      orbitAngle: 0,
      orbitSpeed: 2.2,
      orbitRadiusX: 118,
      orbitRadiusY: 44,
      hitFlash: 0,
    },
    {
      offsetX: 100,
      offsetY: 52,
      w: 56,
      h: 12,
      orbitAngle: Math.PI,
      orbitSpeed: 2.2,
      orbitRadiusX: 118,
      orbitRadiusY: 44,
      hitFlash: 0,
    },
  ];
  return {
    archetype,
    name: 'OVERLORD NEXUS',
    subtitle: 'Citadel Singularity',
    x: ARENA_W / 2,
    y: TOP_WALL + 120,
    w: 184,
    h: 66,
    vx: 158 + bossTier * 14,
    baseY: TOP_WALL + 120,
    hp: baseHp + 12,
    maxHp: baseHp + 12,
    ghostHp: baseHp + 12,
    phase: 1,
    hitFlash: 0,
    moveTimer: 0,
    attackTimer: 1.9,
    telegraphTimer: 0,
    telegraphKind: 'none',
    telegraphTargets: [],
    shields,
    koTimer: 0,
    defeated: false,
  };
}

/**
 * Generates stage layout. Every 5th stage is a Boss encounter with escort pylons;
 * intermediate stages feature distinctive handcrafted neon brick formations.
 */
export function buildStage(stage: number): StageDefinition {
  const safeStage = Math.max(1, Math.floor(stage));
  const stageName =
    STAGE_NAMES[(safeStage - 1) % STAGE_NAMES.length] +
    (safeStage > STAGE_NAMES.length
      ? ` MK-${Math.floor((safeStage - 1) / STAGE_NAMES.length) + 1}`
      : '');

  if (isBossStage(safeStage)) {
    const boss = createBossForStage(safeStage);
    const escortBricks: Brick[] = [];
    let id = 1;
    // Two flanking nova + armored pylons on the sides so player can score combos & drops during boss fight
    const pylonY = TOP_WALL + 216;
    const cols = [WALL_PAD + 34, WALL_PAD + 106, ARENA_W - WALL_PAD - 166, ARENA_W - WALL_PAD - 94];
    for (let i = 0; i < cols.length; i++) {
      const kind: BrickKind = i === 1 || i === 2 ? 'nova' : 'standard';
      escortBricks.push(createBrick(id++, cols[i], pylonY, 60, 20, kind, i, 0));
    }
    return {
      stage: safeStage,
      name: boss.name,
      isBoss: true,
      bricks: escortBricks,
      boss,
    };
  }

  const tier = Math.floor((safeStage - 1) / 5);
  const patternIndex = (safeStage - 1) % 5; // 0, 1, 2, 3 (4 is boss handled above)
  const bricks: Brick[] = [];
  let id = 1;

  const cols = 10;
  const gapX = 7;
  const gapY = 7;
  const usableW = ARENA_W - WALL_PAD * 2 - 44;
  const bw = (usableW - gapX * (cols - 1)) / cols;
  const bh = 22;
  const startX = WALL_PAD + 22;
  const startY = TOP_WALL + 52;

  // 4 distinct layout blueprints across each 5-stage sector
  const layouts: string[][] = [
    // Pattern 0 (Stage 1, 6, 11...): Neon Chevron Gateway
    [
      '..AAAAAA..',
      '.SSSNSSNS.',
      'SSSSSSSSSS',
      'SS.SSSS.SS',
      '.SSNNNNSS.',
      '..SSSSSS..',
    ],
    // Pattern 1 (Stage 2, 7, 12...): Twin Prism Bastions
    [
      'AAAA..AAAA',
      'SNSS..SSNS',
      'SSSS..SSSS',
      'SAAB..BAAS',
      'SSSS..SSSS',
      '.SSS..SSS.',
    ],
    // Pattern 2 (Stage 3, 8, 13...): Nova Conduit Diamond
    [
      '....AA....',
      '...ANNA...',
      '..ASSSSA..',
      '.SSNSNNSS.',
      'SS.AAAA.SS',
      '..SSSSSS..',
      '...M..M...',
    ],
    // Pattern 3 (Stage 4, 9, 14...): Sentinel Fortress
    [
      'AASSSSSSAA',
      'ANSSSSSSNA',
      'SS.B..B.SS',
      'SSSNSSNSSS',
      '.AA.SS.AA.',
      '..M....M..',
      '.SSSSSSSS.',
    ],
  ];

  const blueprint = layouts[patternIndex % layouts.length];

  for (let r = 0; r < blueprint.length; r++) {
    const row = blueprint[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      const x = startX + c * (bw + gapX);
      const y = startY + r * (bh + gapY);

      let kind: BrickKind = 'standard';
      if (ch === 'A') kind = 'armored';
      else if (ch === 'N') kind = 'nova';
      else if (ch === 'M') kind = 'sentinel';
      else if (ch === 'B') kind = 'bumper';

      // Promote extra bricks to armored on higher sectors (stages 6+)
      if (kind === 'standard' && tier > 0 && r === 0 && (c + tier) % 2 === 0) {
        kind = 'armored';
      }

      bricks.push(createBrick(id++, x, y, bw, bh, kind, r, tier));
    }
  }

  return {
    stage: safeStage,
    name: stageName,
    isBoss: false,
    bricks,
    boss: null,
  };
}

/**
 * Generates an attractive symmetric brick formation specifically for the live Title Screen attract mode.
 */
export function buildAttractFormation(): Brick[] {
  const bricks: Brick[] = [];
  let id = 1;
  const cols = 10;
  const gapX = 8;
  const gapY = 8;
  const usableW = ARENA_W - WALL_PAD * 2 - 64;
  const bw = (usableW - gapX * (cols - 1)) / cols;
  const bh = 20;
  const startX = WALL_PAD + 32;
  const startY = TOP_WALL + 44;

  // Leave center-middle slightly open for calm title negative space while framing the outer upper arena
  const grid = [
    'SSAA..AASS',
    'SNSS..SSNS',
    'SS......SS',
    'S........S',
  ];

  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const ch = grid[r][c];
      if (ch === '.') continue;
      const kind: BrickKind = ch === 'A' ? 'armored' : ch === 'N' ? 'nova' : 'standard';
      bricks.push(
        createBrick(id++, startX + c * (bw + gapX), startY + r * (bh + gapY), bw, bh, kind, r, 0),
      );
    }
  }
  return bricks;
}
