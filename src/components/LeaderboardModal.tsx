import React, { useMemo, useState } from 'react';
import { Award, RotateCcw, Trophy, X } from 'lucide-react';
import { Difficulty, LeaderboardEntry, MEDAL_META, getMedalTier } from '../game/types';
import { soundEngine } from '../game/sound';

interface LeaderboardModalProps {
  isOpen: boolean;
  entries: LeaderboardEntry[];
  highlightId?: string | null;
  initialFilter?: Difficulty | 'all';
  onClose: () => void;
  onReset: () => void;
}

const FILTER_OPTIONS: { id: Difficulty | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'chill', label: 'Chill' },
  { id: 'classic', label: 'Classic' },
  { id: 'turbo', label: 'Turbo' },
];

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  entries,
  highlightId,
  initialFilter = 'all',
  onClose,
  onReset,
}) => {
  const [filter, setFilter] = useState<Difficulty | 'all'>(initialFilter);
  const [confirmReset, setConfirmReset] = useState(false);

  const filtered = useMemo(() => {
    const list =
      filter === 'all'
        ? entries
        : entries.filter((entry) => entry.difficulty === filter);
    return list.slice(0, 12);
  }, [entries, filter]);

  if (!isOpen) return null;

  const hasPlayerScores = entries.some((e) => !e.isRival);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center safe-inset-pad bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-title"
      onClick={() => {
        soundEngine.playClick();
        setConfirmReset(false);
        onClose();
      }}
    >
      <div
        className="w-full max-w-md max-h-[86vh] max-h-[86dvh] flex flex-col rounded-2xl bg-[#FFFDF9] text-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-4 border-b border-stone-200/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
            <h2
              id="leaderboard-title"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 truncate"
            >
              Leaderboard
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setConfirmReset(false);
              onClose();
            }}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-amber-600 shrink-0"
            aria-label="Close leaderboard"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Difficulty filter bar */}
        <div className="px-5 pt-4 pb-2">
          <div
            className="grid grid-cols-4 gap-1 p-1 bg-stone-100 rounded-xl"
            role="tablist"
            aria-label="Filter scores by difficulty"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    soundEngine.playClick();
                    setFilter(opt.id);
                  }}
                  className={`h-10 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-600 ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Score rows */}
        <div className="flex-1 overflow-y-auto px-5 py-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              No scores recorded for this difficulty yet. Play a round to claim the top spot.
            </div>
          ) : (
            <ol className="divide-y divide-stone-200/75">
              {filtered.map((entry, idx) => {
                const rank = idx + 1;
                const medal = getMedalTier(entry.score);
                const isHighlighted = highlightId === entry.id;
                const rankColor =
                  rank === 1
                    ? 'text-amber-600'
                    : rank === 2
                      ? 'text-slate-500'
                      : rank === 3
                        ? 'text-orange-700'
                        : 'text-slate-400';

                return (
                  <li
                    key={entry.id}
                    className={`flex items-center justify-between gap-3 py-3 transition-colors ${
                      isHighlighted ? 'bg-amber-50/90 -mx-3 px-3 rounded-xl' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-7 text-center font-display text-lg font-bold tabular-nums shrink-0 ${rankColor}`}
                      >
                        {rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[15px] text-slate-900 truncate">
                            {entry.name}
                          </span>
                          {medal !== 'none' && (
                            <Award
                              className="w-4 h-4 shrink-0"
                              style={{ color: MEDAL_META[medal].ring }}
                              aria-label={`${MEDAL_META[medal].label} medal`}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                          <span className="capitalize">{entry.difficulty}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {entry.treats} {entry.treats === 1 ? 'treat' : 'treats'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.date}</span>
                        </div>
                      </div>
                    </div>

                    <div className="font-display text-2xl font-bold text-slate-900 tabular-nums shrink-0">
                      {entry.score}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-stone-200/80 bg-stone-50/60">
          {hasPlayerScores ? (
            confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onReset();
                    setConfirmReset(false);
                  }}
                  className="px-3.5 h-10 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setConfirmReset(false);
                  }}
                  className="px-3 h-10 rounded-lg text-slate-600 hover:text-slate-900 text-sm font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setConfirmReset(true);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-lg text-sm font-medium text-slate-500 hover:text-red-600 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reset Scores</span>
              </button>
            )
          ) : (
            <span className="text-xs text-slate-500">Top scores saved on this device</span>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setConfirmReset(false);
              onClose();
            }}
            className="h-11 px-6 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-600"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
