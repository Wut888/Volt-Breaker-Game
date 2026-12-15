import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LeaderboardModal } from './components/LeaderboardModal';
import { GameOverModal, PauseModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { MAX_LIVES, STARTING_LIVES } from './game/constants';
import { VoltBreakerEngine } from './game/engine';
import {
  addLeaderboardEntry,
  getBestScore,
  loadLeaderboard,
  saveLeaderboard,
} from './game/leaderboard';
import { EndRunSnapshot, HudSnapshot, LeaderboardEntry } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  status: 'title',
  mode: 'arcade',
  score: 0,
  bestScore: 0,
  stage: 1,
  stageName: 'Ignition Grid',
  isBossStage: false,
  lives: STARTING_LIVES,
  maxLives: MAX_LIVES,
  combo: 0,
  ballCount: 1,
  hasDockedBall: true,
  muted: false,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 0,
  bossGhostHp: 0,
  bossPhase: 1,
  powerUps: { laser: 0, wide: 0, pierce: 0 },
  stageBanner: null,
  stageBannerSub: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VoltBreakerEngine | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard(),
  );
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    bestScore: getBestScore(loadLeaderboard()),
  }));
  const [endSnapshot, setEndSnapshot] = useState<EndRunSnapshot | null>(null);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [highlightEntryId, setHighlightEntryId] = useState<string | null>(null);

  const onHudChangeRef = useRef((snap: HudSnapshot) => {
    setHud(snap);
  });
  const onGameEndRef = useRef((endSnap: EndRunSnapshot) => {
    setEndSnapshot(endSnap);
    setScoreSaved(false);
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new VoltBreakerEngine(mount, {
      onHudChange: (snap) => onHudChangeRef.current(snap),
      onGameEnd: (endSnap) => onGameEndRef.current(endSnap),
    });
    engineRef.current = engine;

    // Support ?autostart=1 and optional ?stage=N for direct jump & verification
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const stageParam = Number(params.get('stage'));
      const validStage =
        Number.isFinite(stageParam) && stageParam >= 1 ? Math.floor(stageParam) : 1;
      engine.startRun(validStage === 5 ? 'boss_trial' : 'arcade', validStage, false);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStartArcade = useCallback(() => {
    setShowLeaderboard(false);
    setEndSnapshot(null);
    setScoreSaved(false);
    engineRef.current?.startRun('arcade', 1);
  }, []);

  const handleStartBossTrial = useCallback(() => {
    setShowLeaderboard(false);
    setEndSnapshot(null);
    setScoreSaved(false);
    engineRef.current?.startRun('boss_trial', 5);
  }, []);

  const handlePlayAgain = useCallback(() => {
    setShowLeaderboard(false);
    setEndSnapshot(null);
    setScoreSaved(false);
    const mode = hud.mode;
    engineRef.current?.startRun(mode, mode === 'boss_trial' ? 5 : 1);
  }, [hud.mode]);

  const handleResume = useCallback(() => {
    setShowLeaderboard(false);
    engineRef.current?.resumeGame();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setShowLeaderboard(false);
    setEndSnapshot(null);
    setScoreSaved(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleSaveScore = useCallback(
    (name: string): { ok: boolean; error: string | null } => {
      if (!endSnapshot) return { ok: false, error: 'No run to save.' };
      const result = addLeaderboardEntry(
        leaderboard,
        name,
        endSnapshot.score,
        endSnapshot.stageReached,
      );
      if (result.error || !result.added) {
        return { ok: false, error: result.error ?? 'Could not save score.' };
      }
      const saved = saveLeaderboard(result.entries);
      setLeaderboard(saved);
      setHighlightEntryId(result.added.id);
      setScoreSaved(true);
      engineRef.current?.refreshBestScore();
      return { ok: true, error: null };
    },
    [endSnapshot, leaderboard],
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#060811]">
      {/* Isolated Canvas Mount — never re-rendered by HUD state changes */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {hud.status === 'title' && (
        <TitleScreen
          bestScore={hud.bestScore}
          modalOpen={showLeaderboard}
          onStartArcade={handleStartArcade}
          onStartBossTrial={handleStartBossTrial}
          onOpenLeaderboard={() => {
            setHighlightEntryId(null);
            setShowLeaderboard(true);
          }}
        />
      )}

      {(hud.status === 'playing' || hud.status === 'paused') && (
        <GameHud
          hud={hud}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handlePlayAgain}
        />
      )}

      {hud.status === 'paused' && !showLeaderboard && (
        <PauseModal
          hud={hud}
          onResume={handleResume}
          onRestart={handlePlayAgain}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onTitle={handleReturnToTitle}
        />
      )}

      {hud.status === 'gameover' && endSnapshot && !showLeaderboard && (
        <GameOverModal
          snapshot={endSnapshot}
          scoreSaved={scoreSaved}
          onSaveScore={handleSaveScore}
          onPlayAgain={handlePlayAgain}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onTitle={handleReturnToTitle}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          entries={leaderboard}
          highlightId={highlightEntryId}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </main>
  );
}
