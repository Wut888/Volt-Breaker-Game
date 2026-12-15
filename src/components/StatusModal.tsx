import React, { useState } from 'react';
import { validatePlayerName } from '../game/leaderboard';
import { EndRunSnapshot, HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenLeaderboard: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onRestart,
  onOpenLeaderboard,
  onTitle,
}) => (
  <div
    className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#04060D]/75"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pause-modal-title"
  >
    <div className="w-full max-w-[400px] rounded-md border border-slate-700/90 bg-[#0A0F1F] p-6 shadow-2xl animate-modal-enter">
      <div className="text-center pb-4 border-b border-slate-800">
        <h2
          id="pause-modal-title"
          className="font-display text-3xl font-extrabold italic tracking-[0.12em] text-slate-50 uppercase"
        >
          Paused
        </h2>
        <p className="text-xs font-mono-num tracking-wider text-slate-400 mt-1">
          STAGE {String(hud.stage).padStart(2, '0')} · {hud.stageName.toUpperCase()}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 my-5">
        <div className="rounded border border-slate-800 bg-[#070B16] p-3 text-center">
          <div className="text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
            Score
          </div>
          <div className="font-mono-num text-xl font-bold text-cyan-300 mt-0.5">
            {hud.score.toLocaleString()}
          </div>
        </div>
        <div className="rounded border border-slate-800 bg-[#070B16] p-3 text-center">
          <div className="text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
            Shields
          </div>
          <div className="font-mono-num text-xl font-bold text-slate-100 mt-0.5">
            {hud.lives} / {hud.maxLives}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="w-full py-3 rounded bg-cyan-400 text-[#060811] font-display text-lg font-extrabold tracking-[0.12em] uppercase hover:bg-cyan-300 transition-colors cursor-pointer"
        >
          Resume
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="py-2.5 rounded border border-slate-700 bg-[#0D1428] text-slate-200 font-display text-base font-bold tracking-[0.1em] uppercase hover:border-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
          >
            Restart
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="py-2.5 rounded border border-slate-700 bg-[#0D1428] text-slate-200 font-display text-base font-bold tracking-[0.1em] uppercase hover:border-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            Scores
          </button>
        </div>
        <button
          type="button"
          onClick={onTitle}
          className="w-full py-2.5 rounded border border-slate-800 text-slate-400 text-sm font-medium hover:text-slate-200 hover:border-slate-600 transition-colors cursor-pointer"
        >
          Return to Title
        </button>
      </div>
    </div>
  </div>
);

interface GameOverModalProps {
  snapshot: EndRunSnapshot;
  scoreSaved: boolean;
  onSaveScore: (name: string) => { ok: boolean; error: string | null };
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  snapshot,
  scoreSaved,
  onSaveScore,
  onPlayAgain,
  onOpenLeaderboard,
  onTitle,
}) => {
  const [pilotName, setPilotName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isVictory = snapshot.outcome === 'victory';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePlayerName(pilotName);
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }
    const res = onSaveScore(check.cleaned);
    if (!res.ok) {
      setErrorMsg(res.error);
    } else {
      setErrorMsg(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#04060D]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-modal-title"
    >
      <div className="w-full max-w-[450px] rounded-md border border-slate-700/90 bg-[#0A0F1F] p-6 shadow-2xl animate-modal-enter">
        <div className="text-center pb-4 border-b border-slate-800">
          <h2
            id="gameover-modal-title"
            className={`font-display text-4xl font-extrabold italic tracking-[0.12em] uppercase ${
              isVictory ? 'text-cyan-300' : 'text-rose-400'
            }`}
          >
            {isVictory ? 'Boss Shattered' : 'Game Over'}
          </h2>
          <p className="text-xs font-mono-num tracking-[0.14em] text-slate-400 uppercase mt-1">
            {snapshot.mode === 'boss_trial'
              ? 'Boss Trial · Stage 05'
              : `Reached Stage ${String(snapshot.stageReached).padStart(2, '0')} · ${snapshot.bricksDestroyed} Bricks Cleared`}
          </p>
        </div>

        {/* 3 Tabular-Nums Outcome Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 my-5">
          <div className="rounded border border-slate-800 bg-[#070B16] p-3 text-center">
            <div className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              Score
            </div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-slate-50 mt-0.5">
              {snapshot.score.toLocaleString()}
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#070B16] p-3 text-center">
            <div className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              {snapshot.bossHpRemainingPct !== null ? 'Boss Left' : 'Max Combo'}
            </div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-amber-300 mt-0.5">
              {snapshot.bossHpRemainingPct !== null
                ? `${snapshot.bossHpRemainingPct}%`
                : `×${Math.max(1, snapshot.maxCombo)}`}
            </div>
          </div>

          <div className="rounded border border-slate-800 bg-[#070B16] p-3 text-center">
            <div className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
              Best
            </div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-cyan-300 mt-0.5">
              {snapshot.bestScore.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Local High-Score Entry Form */}
        {snapshot.qualifiesForBoard && !scoreSaved && (
          <form onSubmit={handleSubmit} className="mb-5 p-3.5 rounded border border-cyan-500/40 bg-[#071120]">
            <label
              htmlFor="pilot-callsign"
              className="block text-xs font-semibold tracking-[0.12em] text-cyan-300 uppercase mb-2"
            >
              New High Score — Enter Callsign
            </label>
            <div className="flex gap-2">
              <input
                id="pilot-callsign"
                type="text"
                maxLength={12}
                value={pilotName}
                onChange={(e) => {
                  setPilotName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="PILOT NAME"
                className="flex-1 min-w-0 px-3 py-2 rounded border border-slate-700 bg-[#060913] font-mono-num text-sm font-bold uppercase tracking-wider text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded bg-amber-400 text-[#060811] font-display text-base font-extrabold tracking-wider uppercase hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Save Score
              </button>
            </div>
            {errorMsg && (
              <p className="mt-1.5 text-xs text-rose-400" role="alert">
                {errorMsg}
              </p>
            )}
          </form>
        )}

        {scoreSaved && (
          <div className="mb-5 py-2.5 px-3 rounded border border-emerald-500/40 bg-emerald-950/30 text-center text-xs font-medium text-emerald-300">
            Score recorded on the Local Leaderboard.
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full py-3 rounded bg-cyan-400 text-[#060811] font-display text-xl font-extrabold tracking-[0.12em] uppercase hover:bg-cyan-300 transition-colors cursor-pointer"
          >
            {isVictory ? 'Play Again' : 'Try Again'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="py-2.5 rounded border border-slate-700 bg-[#0D1428] text-slate-200 font-display text-base font-bold tracking-[0.1em] uppercase hover:border-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="py-2.5 rounded border border-slate-700 bg-[#0D1428] text-slate-300 font-display text-base font-bold tracking-[0.1em] uppercase hover:border-slate-500 hover:text-slate-100 transition-colors cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
