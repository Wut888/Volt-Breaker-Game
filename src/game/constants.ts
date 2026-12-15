import { PowerUpKind } from './types';

export const ARENA_W = 840;
export const ARENA_H = 640;
export const WALL_PAD = 18;
export const TOP_WALL = 54;

export const PADDLE_Y = ARENA_H - 42;
export const PADDLE_BASE_W = 114;
export const PADDLE_WIDE_MULT = 1.42;
export const PADDLE_H = 15;
export const PADDLE_KEY_SPEED = 690;
export const PADDLE_KEY_ACCEL = 5200;

export const BALL_RADIUS = 7.5;
export const BALL_BASE_SPEED = 455;
export const BALL_MAX_SPEED = 740;
export const MAX_ACTIVE_BALLS = 12;
export const BALL_TRAIL_LEN = 12;

export const STARTING_LIVES = 3;
export const MAX_LIVES = 5;

export const POWERUP_FALL_SPEED = 148;
export const POWERUP_W = 46;
export const POWERUP_H = 20;
export const POWERUP_DROP_CHANCE = 0.24;

export const LASER_DURATION = 12;
export const WIDE_DURATION = 15;
export const PIERCE_DURATION = 8.5;
export const LASER_FIRE_COOLDOWN = 0.23;
export const LASER_SPEED = 780;

export const PARTICLE_POOL_SIZE = 320;
export const SHOCKWAVE_POOL_SIZE = 18;
export const FLOATING_TEXT_POOL_SIZE = 48;

export const PALETTE = {
  bgDeep: '#060811',
  arenaFloor: '#0A0F1E',
  arenaGrid: 'rgba(56, 189, 248, 0.055)',
  railOuter: '#182238',
  railInner: '#2B3B5E',
  cyan: '#22D3EE',
  cyanGlow: '#67E8F9',
  amber: '#F59E0B',
  amberGlow: '#FCD34D',
  coral: '#FB7185',
  crimson: '#F43F5E',
  lime: '#34D399',
  magenta: '#E879F9',
  violet: '#A78BFA',
  steel: '#94A3B8',
  steelDark: '#334155',
  white: '#F8FAFC',
};

export const POWERUP_META: Record<
  PowerUpKind,
  { code: string; label: string; color: string; glow: string }
> = {
  multiball: {
    code: 'M',
    label: 'Multi-Ball',
    color: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.55)',
  },
  laser: {
    code: 'L',
    label: 'Twin Lasers',
    color: '#34D399',
    glow: 'rgba(52, 211, 153, 0.55)',
  },
  wide: {
    code: 'W',
    label: 'Wide Rail',
    color: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.55)',
  },
  pierce: {
    code: 'P',
    label: 'Overdrive',
    color: '#E879F9',
    glow: 'rgba(232, 121, 249, 0.55)',
  },
  life: {
    code: '+1',
    label: 'Core Shield',
    color: '#FB7185',
    glow: 'rgba(251, 113, 133, 0.55)',
  },
};
