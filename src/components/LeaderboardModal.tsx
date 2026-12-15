import React, { useEffect } from 'react';
import { LeaderboardEntry } from '../game/types';
import { TrophyIcon } from './SvgIcons';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  highlightId?: string | null;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  entries,
  highlightId = null,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#04060D]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-title"
    >
      <div className="w-full max-w-[540px] rounded-md border border-slate-700/90 bg-[#0A0F1F] p-5 sm:p-6 shadow-2xl animate-modal-enter">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <TrophyIcon className="w-5 h-5 text-amber-400" />
            <h2
              id="leaderboard-title"
              className="font-display text-2xl font-extrabold tracking-[0.1em] text-slate-50 uppercase"
            >
              Local High Scores
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="px-3 py-1.5 rounded border border-slate-700 text-xs font-semibold tracking-wider text-slate-300 uppercase hover:border-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] font-mono-num uppercase tracking-[0.14em] text-slate-400 border-b border-slate-800/90">
                <th className="py-2 pr-2 font-medium w-12">Rank</th>
                <th className="py-2 px-2 font-medium">Pilot</th>
                <th className="py-2 px-2 font-medium text-right">Stage</th>
                <th className="py-2 px-2 font-medium text-right">Score</th>
                <th className="py-2 pl-2 font-medium text-right hidden sm:table-cell">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {entries.map((entry, idx) => {
                const isNew = highlightId === entry.id;
                return (
                  <tr
                    key={entry.id}
                    className={
                      isNew
                        ? 'bg-cyan-500/12 text-cyan-200'
                        : idx === 0
                          ? 'text-amber-200'
                          : 'text-slate-200'
                    }
                  >
                    <td className="py-2.5 pr-2 font-mono-num font-bold text-slate-400">
                      #{String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-2 font-mono-num font-bold tracking-wider">
                      {entry.name}
                      {isNew && (
                        <span className="ml-2 text-[10px] tracking-widest text-cyan-300 uppercase">
                          New
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-mono-num text-right text-slate-300">
                      STG {String(entry.stage).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-2 font-mono-num font-bold text-right">
                      {entry.score.toLocaleString()}
                    </td>
                    <td className="py-2.5 pl-2 font-mono-num text-xs text-right text-slate-500 hidden sm:table-cell">
                      {entry.date}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs text-slate-400">
          Top 10 arcade runs are stored locally on this device. Boss Trial runs are practice only.
        </p>
      </div>
    </div>
  );
};
