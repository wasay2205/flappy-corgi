import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Home,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FlappyCorgiCanvas } from './game/FlappyCorgiCanvas';
import {
  CORGI_IMAGE_PATH,
  DIFFICULTY_CONFIGS,
  Difficulty,
  GameState,
  LeaderboardEntry,
  MEDAL_META,
  RunSummary,
  SkyThemeId,
  getMedalTier,
} from './game/types';
import {
  addLeaderboardScore,
  getBestScore,
  getLastPlayerName,
  getOverallBestScore,
  loadLeaderboard,
  resetPlayerScores,
  updateBestScore,
} from './game/leaderboard';
import { soundEngine } from './game/sound';
import { LeaderboardModal } from './components/LeaderboardModal';

const DIFFICULTY_LIST: Difficulty[] = ['chill', 'classic', 'turbo'];

const SKY_OPTIONS: { id: SkyThemeId; label: string }[] = [
  { id: 'auto', label: 'Cycle' },
  { id: 'morning', label: 'Day' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'starlight', label: 'Night' },
];

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<Difficulty>('classic');
  const [skyTheme, setSkyTheme] = useState<SkyThemeId>('auto');
  const [restartToken, setRestartToken] = useState<number>(0);

  const [score, setScore] = useState<number>(0);
  const [treats, setTreats] = useState<number>(0);
  const [bestForMode, setBestForMode] = useState<number>(() => getBestScore('classic'));
  const [overallBest, setOverallBest] = useState<number>(() => getOverallBestScore());
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(false);
  const [highlightEntryId, setHighlightEntryId] = useState<string | null>(null);

  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [playerName, setPlayerName] = useState<string>(() => getLastPlayerName());
  const [savedRank, setSavedRank] = useState<number | null>(null);
  const [avatarError, setAvatarError] = useState<boolean>(false);

  useEffect(() => {
    setBestForMode(getBestScore(difficulty));
  }, [difficulty]);

  // Play looping background music on the main menu and stop when starting gameplay
  useEffect(() => {
    soundEngine.setMenuMusicActive(gameState === 'TITLE_MENU');
    return () => {
      soundEngine.setMenuMusicActive(false);
    };
  }, [gameState]);

  // Unlock browser audio / start main menu music on first interaction across all browsers (incl. older iOS Safari)
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('mousedown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('mousedown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Auto-pause active flight & pause menu music when switching tabs or backgrounding the app
  useEffect(() => {
    const handleVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      soundEngine.setPageHidden(hidden);
      if (hidden) {
        setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev));
      }
    };
    const handlePageHide = () => {
      soundEngine.setPageHidden(true);
      setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev));
    };
    const handlePageShow = () => {
      soundEngine.setPageHidden(false);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleStartNewRun = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playBark();
    setRunSummary(null);
    setSavedRank(null);
    setHighlightEntryId(null);
    setScore(0);
    setTreats(0);
    setRestartToken((t) => t + 1);
    setGameState('READY');
  }, []);

  const handleStartPlaying = useCallback(() => {
    setGameState('PLAYING');
  }, []);

  const handleScoreChange = useCallback((nextScore: number, nextTreats: number) => {
    setScore(nextScore);
    setTreats(nextTreats);
  }, []);

  const handleGameOver = useCallback(
    (finalScore: number, finalTreats: number) => {
      const { bestScore, isNewBest } = updateBestScore(difficulty, finalScore);
      setBestForMode(bestScore);
      setOverallBest(getOverallBestScore());
      setSavedRank(null);
      setRunSummary({
        score: finalScore,
        treats: finalTreats,
        bestScore,
        isNewBest: isNewBest && finalScore > 0,
        difficulty,
        medal: getMedalTier(finalScore),
      });
      setGameState('GAME_OVER');

      if (isNewBest && finalScore > 0) {
        window.setTimeout(() => {
          soundEngine.playNewBest();
        }, 720);
      }
    },
    [difficulty]
  );

  const handleSaveScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!runSummary || runSummary.score <= 0 || savedRank !== null) return;
    soundEngine.playBark();
    const { entries, newEntry, rank } = addLeaderboardScore(
      playerName,
      runSummary.score,
      runSummary.treats,
      runSummary.difficulty
    );
    setLeaderboard(entries);
    setHighlightEntryId(newEntry.id);
    setSavedRank(rank);
  };

  const handleResetScores = () => {
    const fresh = resetPlayerScores();
    setLeaderboard(fresh);
    setBestForMode(0);
    setOverallBest(0);
    setHighlightEntryId(null);
  };

  const handleReturnToMenu = useCallback(() => {
    soundEngine.playClick();
    setRunSummary(null);
    setSavedRank(null);
    setRestartToken((t) => t + 1);
    setGameState('TITLE_MENU');
  }, []);

  const handleTogglePause = useCallback(() => {
    if (gameState === 'PLAYING') {
      soundEngine.playClick();
      setGameState('PAUSED');
    } else if (gameState === 'PAUSED') {
      soundEngine.playClick();
      setGameState('PLAYING');
    }
  }, [gameState]);

  // Global keyboard shortcuts for Pause (P / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Escape') {
        if (showLeaderboard) {
          setShowLeaderboard(false);
        } else if (gameState === 'PLAYING' || gameState === 'PAUSED') {
          handleTogglePause();
        }
      } else if (e.code === 'KeyP' && (gameState === 'PLAYING' || gameState === 'PAUSED')) {
        e.preventDefault();
        handleTogglePause();
      } else if (e.code === 'KeyM') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, showLeaderboard, handleTogglePause, handleToggleMute]);

  const activeBestDisplay = Math.max(bestForMode, score);

  return (
    <main className="relative w-full app-viewport overflow-hidden select-none">
      {/* Live full-viewport animated 2D parallax canvas */}
      <FlappyCorgiCanvas
        gameState={gameState}
        difficulty={difficulty}
        skyTheme={skyTheme}
        restartToken={restartToken}
        onStartPlaying={handleStartPlaying}
        onScoreChange={handleScoreChange}
        onGameOver={handleGameOver}
      />

      {/* Minimal top-right utility controls (Sound + Pause during active play) */}
      <div className="fixed safe-top-hud safe-right-hud z-30 flex items-center gap-2">
        {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
          <button
            type="button"
            onClick={handleTogglePause}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-900/75 text-white backdrop-blur-xs hover:bg-slate-900/90 active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-amber-400"
            aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
            title={gameState === 'PAUSED' ? 'Resume (P)' : 'Pause (P)'}
          >
            {gameState === 'PAUSED' ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
          </button>
        )}

        <button
          type="button"
          onClick={handleToggleMute}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-900/75 text-white backdrop-blur-xs hover:bg-slate-900/90 active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-amber-400"
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Active gameplay score HUD (unobtrusive, centered at top) */}
      {(gameState === 'READY' || gameState === 'PLAYING' || gameState === 'PAUSED') && (
        <div className="pointer-events-none fixed safe-top-hud inset-x-0 z-20 flex flex-col items-center">
          <div
            className="font-display text-6xl sm:text-7xl font-bold text-white leading-none tabular-nums score-stroke"
            aria-live="polite"
          >
            {score}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm font-semibold text-white/95 drop-shadow-[0_2px_3px_rgba(15,23,42,0.85)] tabular-nums">
            <span>Best {activeBestDisplay}</span>
            {treats > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {treats} {treats === 1 ? 'treat' : 'treats'}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Ready prompt (floating gently below center before first tap) */}
      {gameState === 'READY' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 sm:bottom-32 z-20 flex flex-col items-center px-4 text-center">
          <div className="font-display text-2xl sm:text-3xl font-bold text-white score-stroke">
            Tap or press Space to fly
          </div>
          <p className="mt-1.5 text-sm font-semibold text-white/95 drop-shadow-[0_2px_4px_rgba(15,23,42,0.85)]">
            Dodge the park pillars · Grab golden bones for +2
          </p>
        </div>
      )}

      {/* START MENU */}
      {gameState === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-20 flex overflow-y-auto safe-inset-pad">
          <div className="w-full max-w-md m-auto flex flex-col items-center py-2">
            {/* Hero Title & Corgi Portrait */}
            <div className="flex flex-col items-center text-center mb-5">
              <div className="relative mb-3">
                {!avatarError ? (
                  <img
                    src={CORGI_IMAGE_PATH}
                    alt="Smug smiling corgi game character"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover object-[54%_22%] border-4 border-amber-400 shadow-[0_12px_28px_rgba(28,25,23,0.35)] ring-2 ring-amber-950/70"
                  />
                ) : (
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-amber-400 border-4 border-amber-200 flex items-center justify-center font-display text-3xl font-bold text-amber-950 shadow-xl">
                    FD
                  </div>
                )}
              </div>

              <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white title-stroke leading-none text-balance">
                Flappy Dgesh
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-white drop-shadow-[0_2px_5px_rgba(15,23,42,0.75)] max-w-xs text-balance">
                Flap between park pillars, snack on golden bones, and keep that smug grin aloft.
              </p>
            </div>

            {/* Clean Single-Elevation Menu Panel */}
            <section className="w-full rounded-2xl bg-[#FFFDF9]/95 backdrop-blur-md p-5 sm:p-6 shadow-[0_20px_50px_rgba(15,23,42,0.32)] text-slate-900">
              {/* Difficulty Selector */}
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-800">Difficulty</span>
                  <span className="text-xs text-slate-500">
                    {DIFFICULTY_CONFIGS[difficulty].subtitle}
                  </span>
                </div>
                <div
                  className="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-xl"
                  role="radiogroup"
                  aria-label="Game difficulty"
                >
                  {DIFFICULTY_LIST.map((id) => {
                    const active = difficulty === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          soundEngine.playClick();
                          setDifficulty(id);
                        }}
                        className={`h-10 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-600 ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {DIFFICULTY_CONFIGS[id].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sky Backdrop Selector */}
              <div className="mt-4">
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-800">Sky</span>
                  <span className="text-xs text-slate-500">
                    {skyTheme === 'auto' ? 'Shifts every 12 points' : 'Fixed backdrop'}
                  </span>
                </div>
                <div
                  className="grid grid-cols-4 gap-1 p-1 bg-stone-100 rounded-xl"
                  role="radiogroup"
                  aria-label="Sky backdrop"
                >
                  {SKY_OPTIONS.map((opt) => {
                    const active = skyTheme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          soundEngine.playClick();
                          setSkyTheme(opt.id);
                        }}
                        className={`h-9 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-600 ${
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

              {/* Primary & Secondary Actions */}
              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleStartNewRun}
                  className="w-full h-13 inline-flex items-center justify-center gap-2 rounded-xl bg-[#D9483B] hover:bg-[#C23B2F] active:translate-y-0.5 text-white font-display text-xl font-bold shadow-[0_4px_0_#7F1D1D] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
                >
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span>Start Game</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setHighlightEntryId(null);
                    setShowLeaderboard(true);
                  }}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-600"
                >
                  <Trophy className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>Leaderboard</span>
                </button>
              </div>

              {/* Clean Unboxed Metadata Footer */}
              <div className="mt-4 pt-3.5 border-t border-stone-200/80 flex items-center justify-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>Tap, click, or Space to flap</span>
                {overallBest > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">
                      Best {overallBest}
                    </span>
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* PAUSED OVERLAY */}
      {gameState === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex overflow-y-auto safe-inset-pad bg-slate-950/45 backdrop-blur-xs">
          <div className="w-full max-w-xs m-auto rounded-2xl bg-[#FFFDF9] p-6 text-center shadow-2xl text-slate-900">
            <h2 className="font-display text-3xl font-bold text-slate-900">Paused</h2>
            <p className="mt-1 text-sm text-slate-500 tabular-nums">
              Score {score} · {DIFFICULTY_CONFIGS[difficulty].label}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-[#D9483B] hover:bg-[#C23B2F] text-white font-display text-lg font-bold shadow-[0_4px_0_#7F1D1D] transition-all whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleStartNewRun}
                className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={handleReturnToMenu}
                className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-stone-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER SUMMARY */}
      {gameState === 'GAME_OVER' && runSummary && (
        <div className="fixed inset-0 z-30 flex overflow-y-auto safe-inset-pad bg-slate-950/50 backdrop-blur-xs">
          <section
            className="w-full max-w-sm m-auto rounded-2xl bg-[#FFFDF9] p-6 shadow-2xl text-slate-900"
            aria-labelledby="gameover-title"
          >
            <div className="text-center">
              <h2
                id="gameover-title"
                className="font-display text-4xl font-bold text-slate-900 leading-tight"
              >
                {runSummary.isNewBest ? 'New High Score!' : 'Game Over'}
              </h2>
              <div className="mt-1 flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
                <span className="capitalize">{runSummary.difficulty} mode</span>
                {runSummary.medal !== 'none' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className="inline-flex items-center gap-1 font-semibold"
                      style={{ color: MEDAL_META[runSummary.medal].color }}
                    >
                      <Award className="w-3.5 h-3.5" aria-hidden="true" />
                      {MEDAL_META[runSummary.medal].label} medal
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Clean horizontal score readout (whitespace + hairline divider, no nested boxes) */}
            <div className="mt-5 py-4 border-y border-stone-200/80 grid grid-cols-3 divide-x divide-stone-200/80 text-center">
              <div>
                <div className="text-xs font-medium text-slate-500">Score</div>
                <div className="mt-0.5 font-display text-3xl font-bold text-slate-900 tabular-nums">
                  {runSummary.score}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Best</div>
                <div className="mt-0.5 font-display text-3xl font-bold text-amber-600 tabular-nums">
                  {runSummary.bestScore}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Treats</div>
                <div className="mt-0.5 font-display text-3xl font-bold text-slate-900 tabular-nums">
                  {runSummary.treats}
                </div>
              </div>
            </div>

            {/* Save Score to Leaderboard */}
            {runSummary.score > 0 && (
              <div className="mt-5">
                {savedRank === null ? (
                  <form onSubmit={handleSaveScore} className="flex flex-col gap-2">
                    <label
                      htmlFor="player-name-input"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Add your score to the leaderboard
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="player-name-input"
                        type="text"
                        maxLength={18}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder="Your name"
                        autoComplete="nickname"
                        className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-stone-100 text-slate-900 placeholder:text-slate-400 text-base sm:text-sm font-medium focus:bg-white focus:outline-2 focus:outline-amber-500 transition-colors"
                      />
                      <button
                        type="submit"
                        className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-600"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2 py-2.5 px-3.5 rounded-xl bg-amber-50 text-amber-900 text-sm font-semibold">
                    <span>Saved · Ranked #{savedRank} overall</span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setShowLeaderboard(true);
                      }}
                      className="text-amber-700 hover:text-amber-950 underline underline-offset-2 whitespace-nowrap shrink-0"
                    >
                      View
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleStartNewRun}
                className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-[#D9483B] hover:bg-[#C23B2F] active:translate-y-0.5 text-white font-display text-xl font-bold shadow-[0_4px_0_#7F1D1D] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              >
                <RotateCcw className="w-5 h-5" aria-hidden="true" />
                <span>Play Again</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowLeaderboard(true);
                  }}
                  className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Trophy className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>Leaderboard</span>
                </button>
                <button
                  type="button"
                  onClick={handleReturnToMenu}
                  className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Home className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  <span>Menu</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Leaderboard Modal */}
      <LeaderboardModal
        isOpen={showLeaderboard}
        entries={leaderboard}
        highlightId={highlightEntryId}
        initialFilter="all"
        onClose={() => setShowLeaderboard(false)}
        onReset={handleResetScores}
      />
    </main>
  );
}
