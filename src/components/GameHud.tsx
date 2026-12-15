import React from 'react';
import { LASER_DURATION, PIERCE_DURATION, WIDE_DURATION } from '../game/constants';
import { HudSnapshot } from '../game/types';
import {
  PauseIcon,
  PowerUpIcon,
  RestartIcon,
  SoundIcon,
  VitalitySocketIcon,
} from './SvgIcons';

interface GameHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMute,
  onTogglePause,
  onRestart,
}) => {
  const showBossBar = hud.isBossStage && hud.bossName && hud.bossMaxHp > 0;
  const bossHpPct = showBossBar
    ? Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))
    : 0;
  const bossGhostPct = showBossBar
    ? Math.max(bossHpPct, Math.min(100, (hud.bossGhostHp / hud.bossMaxHp) * 100))
    : 0;

  const activePowerUps: Array<{
    key: 'laser' | 'wide' | 'pierce';
    label: string;
    secs: number;
    max: number;
    barColor: string;
    textColor: string;
  }> = [];

  if (hud.powerUps.laser > 0) {
    activePowerUps.push({
      key: 'laser',
      label: 'TWIN LASERS',
      secs: hud.powerUps.laser,
      max: LASER_DURATION,
      barColor: '#34D399',
      textColor: 'text-emerald-300',
    });
  }
  if (hud.powerUps.wide > 0) {
    activePowerUps.push({
      key: 'wide',
      label: 'WIDE RAIL',
      secs: hud.powerUps.wide,
      max: WIDE_DURATION,
      barColor: '#F59E0B',
      textColor: 'text-amber-300',
    });
  }
  if (hud.powerUps.pierce > 0) {
    activePowerUps.push({
      key: 'pierce',
      label: 'OVERDRIVE',
      secs: hud.powerUps.pierce,
      max: PIERCE_DURATION,
      barColor: '#E879F9',
      textColor: 'text-fuchsia-300',
    });
  }

  return (
    <div
      className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-3 sm:p-5"
      data-testid="game-hud"
    >
      {/* Top Perimeter Bar: Score/Stage (left), Boss Bar (center), Lives + Utilities (right) */}
      <div className="flex items-start justify-between gap-3 w-full max-w-[1380px] mx-auto">
        {/* Top-left Score & Stage cluster */}
        <div className="flex items-baseline gap-4 sm:gap-6">
          <div className="flex flex-col">
            <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase leading-none">
              Score
            </span>
            <span
              className="font-mono-num text-2xl sm:text-3xl font-bold text-slate-50 leading-tight hud-text-shadow"
              data-testid="hud-score"
            >
              {hud.score.toLocaleString()}
            </span>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase leading-none">
              {hud.isBossStage ? 'Boss Sector' : 'Stage'}
            </span>
            <div className="flex items-baseline gap-2">
              <span
                className={`font-mono-num text-xl sm:text-2xl font-bold leading-tight hud-text-shadow ${
                  hud.isBossStage ? 'text-rose-400' : 'text-cyan-300'
                }`}
                data-testid="hud-stage"
              >
                {String(hud.stage).padStart(2, '0')}
              </span>
              <span className="hidden md:inline text-xs font-medium text-slate-400 truncate max-w-[140px]">
                {hud.stageName}
              </span>
            </div>
          </div>

          {hud.combo >= 2 && (
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold tracking-[0.18em] text-amber-400/90 uppercase leading-none">
                Combo
              </span>
              <span className="font-mono-num text-xl sm:text-2xl font-bold text-amber-300 leading-tight hud-text-shadow">
                ×{hud.combo}
              </span>
            </div>
          )}
        </div>

        {/* Top-center Boss Health Bar (only on every 5th stage) */}
        {showBossBar && (
          <div
            className="hidden sm:flex flex-col items-center w-full max-w-[360px] pt-0.5"
            data-testid="boss-hp-bar"
          >
            <div className="flex items-baseline justify-between w-full mb-1">
              <span className="font-display text-sm font-bold tracking-[0.12em] text-rose-300 uppercase hud-text-shadow">
                {hud.bossName}
                {hud.bossPhase === 2 ? ' · PHASE II' : ''}
              </span>
              <span className="font-mono-num text-xs font-bold text-slate-200 hud-text-shadow">
                {hud.bossHp} / {hud.bossMaxHp}
              </span>
            </div>
            <div className="relative w-full h-3 bg-[#0A0F1E] border border-rose-500/50 rounded-sm overflow-hidden">
              {/* Trailing ghost damage bar */}
              <div
                className="absolute inset-y-0 left-0 bg-amber-400/80 transition-transform duration-150 origin-left"
                style={{ transform: `scaleX(${bossGhostPct / 100})`, width: '100%' }}
              />
              {/* Active HP bar */}
              <div
                className="absolute inset-y-0 left-0 bg-rose-500 origin-left"
                style={{ transform: `scaleX(${bossHpPct / 100})`, width: '100%' }}
              />
              {/* Phase 2 threshold notch at 50% */}
              <div className="absolute inset-y-0 left-1/2 w-[2px] bg-[#060811]" />
            </div>
          </div>
        )}

        {/* Top-right Vitality Sockets + Utility Buttons */}
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase leading-none mb-1">
              Shields
            </span>
            <div
              className="flex items-center gap-1"
              aria-label={`${hud.lives} of ${hud.maxLives} shields remaining`}
              data-testid="hud-lives"
            >
              {Array.from({ length: Math.max(3, hud.lives) }).map((_, i) => {
                const state =
                  i < hud.lives
                    ? hud.lives === 1
                      ? 'critical'
                      : 'full'
                    : 'empty';
                return <VitalitySocketIcon key={i} state={state} className="w-5 h-5" />;
              })}
            </div>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 flex items-center justify-center rounded border border-slate-700/80 bg-[#0B1122]/90 text-slate-200 hover:border-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <SoundIcon muted={hud.muted} />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart run"
              title="Restart (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 flex items-center justify-center rounded border border-slate-700/80 bg-[#0B1122]/90 text-slate-200 hover:border-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <RestartIcon />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              title="Pause (P / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-9 h-9 flex items-center justify-center rounded border border-slate-700/80 bg-[#0B1122]/90 text-slate-200 hover:border-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <PauseIcon />
            </button>
          </div>
        </div>
      </div>

      {/* Compact mobile Boss Bar below top HUD if narrow viewport */}
      {showBossBar && (
        <div className="sm:hidden w-full max-w-[320px] mx-auto mt-1">
          <div className="flex items-baseline justify-between text-[11px] mb-0.5">
            <span className="font-display font-bold tracking-wider text-rose-300 uppercase">
              {hud.bossName}
            </span>
            <span className="font-mono-num font-bold text-slate-200">
              {hud.bossHp}/{hud.bossMaxHp}
            </span>
          </div>
          <div className="relative w-full h-2.5 bg-[#0A0F1E] border border-rose-500/50 rounded-sm overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-rose-500 origin-left"
              style={{ transform: `scaleX(${bossHpPct / 100})`, width: '100%' }}
            />
          </div>
        </div>
      )}

      {/* Center Stage / Boss Entrance Banner positioned in open playfield below upper brick rows */}
      {hud.stageBanner && (
        <div className="self-center my-auto translate-y-10 sm:translate-y-14 text-center px-5 py-2.5 bg-[#060914]/92 border-y border-cyan-400/40">
          <div
            className={`font-display text-2xl sm:text-4xl font-extrabold italic tracking-[0.12em] uppercase ${
              hud.isBossStage ? 'text-rose-400' : 'text-cyan-300'
            }`}
          >
            {hud.stageBanner}
          </div>
          {hud.stageBannerSub && (
            <div className="text-[11px] sm:text-sm font-medium tracking-[0.14em] text-slate-300 uppercase mt-0.5">
              {hud.stageBannerSub}
            </div>
          )}
        </div>
      )}

      {/* Bottom Perimeter: Active Power-Up Timers (only visible when active) */}
      <div className="flex items-end justify-between w-full max-w-[1380px] mx-auto min-h-[28px]">
        <div className="flex flex-wrap items-center gap-3">
          {activePowerUps.map((pw) => {
            const ratio = Math.max(0, Math.min(1, pw.secs / pw.max));
            return (
              <div
                key={pw.key}
                className="flex items-center gap-2 px-2.5 py-1 bg-[#0A1022]/90 border border-slate-700/80 rounded"
              >
                <PowerUpIcon kind={pw.key} className="w-3.5 h-3.5" />
                <div className="flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wider leading-none">
                    <span className={pw.textColor}>{pw.label}</span>
                    <span className="font-mono-num text-slate-300">{pw.secs.toFixed(1)}s</span>
                  </div>
                  <div className="w-24 h-1 bg-slate-800 mt-1 overflow-hidden rounded-full">
                    <div
                      className="h-full origin-left"
                      style={{
                        backgroundColor: pw.barColor,
                        transform: `scaleX(${ratio})`,
                        width: '100%',
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono-num text-slate-400 hud-text-shadow">
          <span>BEST {hud.bestScore.toLocaleString()}</span>
          {hud.ballCount > 1 && (
            <span className="text-cyan-300">BALLS ×{hud.ballCount}</span>
          )}
        </div>
      </div>
    </div>
  );
};
