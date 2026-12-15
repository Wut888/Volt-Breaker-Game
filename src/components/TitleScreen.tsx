import React, { useEffect } from 'react';
import { TrophyIcon, VoltBreakerLogo } from './SvgIcons';

interface TitleScreenProps {
  bestScore: number;
  modalOpen: boolean;
  onStartArcade: () => void;
  onStartBossTrial: () => void;
  onOpenLeaderboard: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  bestScore,
  modalOpen,
  onStartArcade,
  onStartBossTrial,
  onOpenLeaderboard,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartArcade();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, onStartArcade]);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between py-4 sm:py-5 px-4 sm:px-6 pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse at 50% 48%, rgba(6, 8, 17, 0.94) 0%, rgba(6, 8, 17, 0.78) 42%, rgba(6, 8, 17, 0.28) 100%)',
      }}
    >
      {/* Top quiet best-score marker aligned with arena width */}
      <div className="w-full max-w-[1160px] flex items-center justify-end">
        <div className="font-mono-num text-xs tracking-[0.16em] text-slate-300 uppercase hud-text-shadow">
          High Score · <span className="text-cyan-300 font-bold">{bestScore.toLocaleString()}</span>
        </div>
      </div>

      {/* Centered Lockup over calm dark negative space */}
      <div className="flex flex-col items-center text-center max-w-[540px] w-full px-3 py-5 rounded-md pointer-events-auto">
        <VoltBreakerLogo className="w-full max-w-[440px] h-auto mb-3" />

        <p className="text-sm sm:text-base text-slate-200 tracking-wide mb-7 max-w-[420px] hud-text-shadow">
          Chain multi-ball &amp; twin lasers. Defeat sector bosses every five stages.
        </p>

        {/* Primary CTA + 2 secondary actions (total 3 menu actions) */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full">
          <button
            type="button"
            data-start="true"
            onClick={onStartArcade}
            className="w-full sm:w-auto min-w-[196px] px-7 py-3.5 rounded bg-cyan-400 text-[#060811] font-display text-xl font-extrabold tracking-[0.12em] uppercase hover:bg-cyan-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            Start Game
          </button>

          <button
            type="button"
            onClick={onStartBossTrial}
            className="w-full sm:w-auto px-5 py-3.5 rounded border border-rose-400/60 bg-[#0B1020]/95 text-rose-300 font-display text-lg font-bold tracking-[0.1em] uppercase hover:border-rose-400 hover:bg-rose-500/15 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Boss Trial · Stg 5
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded border border-slate-600/80 bg-[#0B1020]/95 text-slate-200 font-display text-lg font-bold tracking-[0.1em] uppercase hover:border-amber-400/80 hover:text-amber-300 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <TrophyIcon className="w-4 h-4 text-amber-400" />
            Leaderboard
          </button>
        </div>
      </div>

      {/* Single flat borderless bottom control-hint line */}
      <div className="text-xs sm:text-[13px] font-mono-num tracking-[0.06em] text-slate-400 text-center hud-text-shadow whitespace-nowrap">
        <span className="hidden sm:inline">
          Mouse / A·D Move · Space Launch &amp; Laser · P Pause · M Mute
        </span>
        <span className="sm:hidden">Drag Paddle · Tap Launch &amp; Laser</span>
      </div>
    </div>
  );
};
