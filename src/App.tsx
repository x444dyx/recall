import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Circle, Square, Triangle, X, Diamond, Play, RotateCcw } from 'lucide-react';
import { fetchTopScores, submitScore, type LeaderboardEntry } from './lib/leaderboard';

type GameState = 'START' | 'SHOWING' | 'INPUT' | 'GAMEOVER';

interface Shape {
  id: string;
  icon: React.ElementType;
}

const SHAPES: Shape[] = [
  { id: 'circle', icon: Circle },
  { id: 'square', icon: Square },
  { id: 'triangle', icon: Triangle },
  { id: 'cross', icon: X },
  { id: 'diamond', icon: Diamond },
];

const INITIAL_TIME = 10;
const DISPLAY_GAP = 150;

export default function App() {
  const [gameState, setGameState] = useState<GameState>('START');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(INITIAL_TIME);
  const [sequence, setSequence] = useState<string[]>([]);
  const [userInput, setUserInput] = useState<string[]>([]);
  const [activeShapeId, setActiveShapeId] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [highScore, setHighScore] = useState(() => {
    const saved = localStorage.getItem('recall_highscore');
    return saved ? parseInt(saved, 10) : 0;
  });

  // Leaderboard state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const timerRef = useRef<number | null>(null);
  const displayTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem('recall_highscore', score.toString());
    }
  }, [score, highScore]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const data = await fetchTopScores();
      setLeaderboard(data);
    } catch {
      // silently fail
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const showSequence = async (seq: string[], currentScore: number) => {
    const displayDuration = Math.max(250, 500 - (currentScore * 5));
    for (let i = 0; i < seq.length; i++) {
      await new Promise(resolve => setTimeout(resolve, DISPLAY_GAP));
      setActiveShapeId(seq[i]);
      await new Promise(resolve => setTimeout(resolve, displayDuration));
      setActiveShapeId(null);
    }
    setGameState('INPUT');
  };

  const startRound = useCallback((currentScore: number) => {
    const sequenceLength = Math.min(8, Math.floor(currentScore / 3) + 1);
    const newSequence: string[] = [];
    const availableShapes = SHAPES.slice(0, 4);
    for (let i = 0; i < sequenceLength; i++) {
      const randomShape = availableShapes[Math.floor(Math.random() * availableShapes.length)];
      newSequence.push(randomShape.id);
    }
    setSequence(newSequence);
    setUserInput([]);
    setGameState('SHOWING');
    showSequence(newSequence, currentScore);
  }, []);

  const handleInput = (shapeId: string) => {
    if (gameState !== 'INPUT') return;
    const nextIndex = userInput.length;
    if (shapeId === sequence[nextIndex]) {
      const newUserInput = [...userInput, shapeId];
      setUserInput(newUserInput);
      if (newUserInput.length === sequence.length) {
        const newScore = score + 1;
        setScore(newScore);
        setTimeLeft(prev => prev + 5);
        startRound(newScore);
      }
    } else {
      setIsError(true);
      setTimeLeft(prev => Math.max(0, prev - 2));
      setUserInput([]);
      setTimeout(() => setIsError(false), 400);
    }
  };

  const startGame = () => {
    setScore(0);
    setTimeLeft(INITIAL_TIME);
    setSubmitted(false);
    setPlayerName('');
    setSubmitError('');
    startRound(0);
  };

  const handleSubmitScore = async () => {
    if (!playerName.trim() || score === 0) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      await submitScore(playerName.trim(), score);
      setSubmitted(true);
      await loadLeaderboard();
    } catch {
      setSubmitError('Failed to submit. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Timer
  useEffect(() => {
    if (gameState === 'SHOWING' || gameState === 'INPUT') {
      timerRef.current = window.setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 0) {
            setGameState('GAMEOVER');
            return 0;
          }
          return prev - 0.1;
        });
      }, 100);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameState]);

  // Load leaderboard on game over
  useEffect(() => {
    if (gameState === 'GAMEOVER') {
      if (score > highScore) {
        setHighScore(score);
        localStorage.setItem('recall_highscore', score.toString());
      }
      loadLeaderboard();
    }
  }, [gameState]);

  useEffect(() => {
    return () => { if (displayTimeoutRef.current) clearTimeout(displayTimeoutRef.current); };
  }, []);

  const renderShape = (shapeId: string | null, size = 120, strokeWidth = 1) => {
    if (!shapeId) return null;
    const shape = SHAPES.find(s => s.id === shapeId);
    if (!shape) return null;
    const Icon = shape.icon;
    return <Icon size={size} strokeWidth={strokeWidth} className="text-white" />;
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-white/10 overflow-x-hidden">

      {/* Header - game only */}
      <AnimatePresence>
        {(gameState === 'SHOWING' || gameState === 'INPUT') && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed top-0 left-0 right-0 px-6 pt-8 flex justify-between items-start z-10 pointer-events-none"
          >
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-[0.2em] opacity-40 mb-1">Score</span>
              <span className="text-2xl font-light tabular-nums">{score}</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[10px] uppercase tracking-[0.2em] opacity-40 mb-1">Time</span>
              <span className={`text-2xl font-light tabular-nums ${timeLeft < 2 ? 'text-red-500' : ''}`}>
                {timeLeft.toFixed(1)}s
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">

        {/* START */}
        {gameState === 'START' && (
          <motion.div
            key="start"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            className="flex flex-col items-center justify-center min-h-screen gap-6 px-6 text-center"
          >
            <h1 className="text-5xl font-extralight tracking-[0.3em] uppercase mb-4">Recall</h1>
            <button
              onClick={startGame}
              className="group flex items-center gap-3 px-8 py-3 rounded-full border border-white/10 hover:bg-white/5 transition-all duration-300 active:scale-95"
            >
              <Play size={18} fill="white" className="opacity-80" />
              <span className="text-sm uppercase tracking-[0.2em] font-light">Start</span>
            </button>
            {highScore > 0 && (
              <div className="text-white/20 text-[10px] uppercase tracking-widest">Best: {highScore}</div>
            )}
          </motion.div>
        )}

        {/* SHOWING */}
        {gameState === 'SHOWING' && (
          <motion.div
            key="showing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center justify-center min-h-screen"
          >
            <AnimatePresence mode="wait">
              {activeShapeId && (
                <motion.div
                  key={activeShapeId}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.2 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                >
                  {renderShape(activeShapeId, 160)}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* INPUT */}
        {gameState === 'INPUT' && (
          <motion.div
            key="input"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex flex-col items-center justify-center min-h-screen gap-8 px-6"
          >
            <div className="grid grid-cols-2 gap-6">
              {SHAPES.slice(0, 4).map((shape) => (
                <button
                  key={shape.id}
                  onClick={() => handleInput(shape.id)}
                  className={`w-28 h-28 flex items-center justify-center rounded-2xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] active:bg-white/[0.1] transition-all duration-200 ${isError ? 'border-red-500/50' : ''}`}
                >
                  {renderShape(shape.id, 40, 1.5)}
                </button>
              ))}
            </div>
            {/* Progress dots */}
            <div className="flex gap-3">
              {sequence.map((_, i) => (
                <div
                  key={i}
                  className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                    i < userInput.length ? 'bg-white scale-125' : 'bg-white/20'
                  }`}
                />
              ))}
            </div>
          </motion.div>
        )}

        {/* GAME OVER */}
        {gameState === 'GAMEOVER' && (
          <motion.div
            key="gameover"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="min-h-screen px-6 py-16 flex flex-col items-center"
          >
            {/* Score */}
            <div className="flex flex-col items-center mb-2 mt-8">
              <span className="text-[10px] uppercase tracking-[0.5em] text-white/20 mb-2">Game Over</span>
              <span className="text-8xl font-extralight tracking-tighter leading-none">{score}</span>
              <span className="text-white/20 text-xs uppercase tracking-widest mt-3">Points</span>
            </div>

            {/* Best */}
            <div className="flex flex-col items-center mb-8">
              <span className="text-[10px] uppercase tracking-widest text-white/20">Best</span>
              <span className="text-2xl font-light">{highScore}</span>
              {score === highScore && score > 0 && (
                <span className="text-white/40 text-[10px] uppercase tracking-[0.3em] mt-1">New Personal Best</span>
              )}
            </div>

            {/* Submit */}
            {score > 0 && (
              <div className="w-full max-w-sm mb-8">
                {!submitted ? (
                  <div className="flex flex-col items-center gap-3">
                    <span className="text-[10px] uppercase tracking-widest text-white/20">Submit Your Score</span>
                    <div className="flex w-full gap-2">
                      <input
                        type="text"
                        placeholder="Your name"
                        maxLength={20}
                        value={playerName}
                        onChange={e => setPlayerName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleSubmitScore()}
                        className="flex-1 bg-white/5 border border-white/10 rounded-full px-5 py-3 text-sm text-white placeholder-white/20 outline-none focus:border-white/30 transition-colors"
                      />
                      <button
                        onClick={handleSubmitScore}
                        disabled={!playerName.trim() || submitting}
                        className="px-6 py-3 bg-white text-black rounded-full text-sm font-medium transition-all active:scale-95 hover:bg-white/90 disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {submitting ? '...' : 'Submit'}
                      </button>
                    </div>
                    {submitError && <p className="text-red-400 text-[10px]">{submitError}</p>}
                  </div>
                ) : (
                  <div className="text-center text-white/40 text-[10px] uppercase tracking-[0.3em]">
                    Score submitted ✓
                  </div>
                )}
              </div>
            )}

            {/* Leaderboard */}
            <div className="w-full max-w-sm mb-8">
              <div className="flex justify-between items-center mb-3">
                <span className="text-[10px] uppercase tracking-[0.3em] text-white/20">Global Top 100</span>
                <span className="text-[10px] uppercase tracking-[0.3em] text-white/20">Name / Score</span>
              </div>
              <div className="bg-white/[0.03] border border-white/5 rounded-2xl overflow-hidden">
                {leaderboardLoading ? (
                  <div className="flex items-center justify-center py-10">
                    <span className="text-white/20 text-[10px] uppercase tracking-widest">Loading...</span>
                  </div>
                ) : leaderboard.length === 0 ? (
                  <div className="flex items-center justify-center py-10">
                    <span className="text-white/20 text-[10px] uppercase tracking-widest">No scores yet</span>
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {leaderboard.map((entry, index) => (
                      <div key={entry.id} className="flex items-center justify-between px-5 py-3">
                        <div className="flex items-center gap-4">
                          <span className={`text-[11px] tabular-nums w-5 ${
                            index === 0 ? 'text-yellow-400/80' :
                            index === 1 ? 'text-white/50' :
                            index === 2 ? 'text-orange-400/60' :
                            'text-white/20'
                          }`}>#{index + 1}</span>
                          <span className="text-sm font-light truncate max-w-[160px]">{entry.name}</span>
                        </div>
                        <span className="text-sm tabular-nums font-light">{entry.score}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Retry */}
            <button
              onClick={startGame}
              className="flex items-center gap-3 px-10 py-4 bg-white text-black rounded-full transition-all active:scale-95 font-medium mb-8"
            >
              <RotateCcw size={16} />
              Retry
            </button>

          </motion.div>
        )}

      </AnimatePresence>

      {/* Footer */}
      <footer className="fixed bottom-6 left-0 right-0 text-center text-white/5 text-[9px] uppercase tracking-[0.6em] pointer-events-none">
        Arcade Series 05
      </footer>

      {/* Error overlay */}
      <AnimatePresence>
        {isError && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-red-500/10 pointer-events-none z-50"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
