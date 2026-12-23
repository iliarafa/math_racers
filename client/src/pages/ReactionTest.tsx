import { useState, useRef, useEffect } from "react";
import { useMenuBack } from "@/hooks/use-menu-back";
import { StartLights, startLightsStyle } from "@/components/race/StartLights";
import { SchoolLayout } from "@/components/SchoolLayout";
import { useGameState } from "@/lib/gameLogic";
import { REACTION_LICENCE_MS, loadReactionBestMs, saveReactionTimeMs } from "@/lib/drivingSchoolLicence";
import { cn } from "@/lib/utils";
import { RotateCcw, Zap } from "lucide-react";

type GameState = 'idle' | 'sequence' | 'waiting' | 'go' | 'jumpstart' | 'result';

let audioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  return audioContext;
};

const playBeep = (frequency: number = 800, duration: number = 150) => {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    oscillator.frequency.value = frequency;
    oscillator.type = 'square';
    
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration / 1000);
    
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration / 1000);
  } catch (e) {
    console.error('Audio playback failed:', e);
  }
};

export default function ReactionTest() {
  const { onBack } = useMenuBack("/hub?school=1", "Driving School");
  const { state } = useGameState();
  const [gameState, setGameState] = useState<GameState>('idle');
  const [lightsOn, setLightsOn] = useState(0);
  const [reactionTime, setReactionTime] = useState<number | null>(null);
  const [bestMs, setBestMs] = useState<number | null>(() => loadReactionBestMs());
  const startTimeRef = useRef<number | null>(null);
  const sequenceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const soundEnabledRef = useRef(state.soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = state.soundEnabled;
  }, [state.soundEnabled]);

  const clearAllTimeouts = () => {
    if (sequenceTimeoutRef.current) {
      clearTimeout(sequenceTimeoutRef.current);
      sequenceTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearAllTimeouts();
  }, []);

  // Spacebar support for desktop
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault(); // Prevent page scroll
        if (gameState === 'jumpstart' || gameState === 'result') {
          resetGame();
        } else {
          handleLaunch();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState]);

  const startSequence = () => {
    setGameState('sequence');
    setReactionTime(null);
    setLightsOn(0);
    startTimeRef.current = null;

    const turnOnLight = (index: number) => {
      if (index < 5) {
        setLightsOn(index + 1);
        if (soundEnabledRef.current) {
          playBeep(800, 150);
        }
        sequenceTimeoutRef.current = setTimeout(() => turnOnLight(index + 1), 1000);
      } else {
        setGameState('waiting');
        const randomDelay = 200 + Math.random() * 2800;
        sequenceTimeoutRef.current = setTimeout(() => {
          setLightsOn(0);
          if (soundEnabledRef.current) {
            playBeep(1200, 200);
          }
          startTimeRef.current = Date.now();
          setGameState('go');
        }, randomDelay);
      }
    };

    sequenceTimeoutRef.current = setTimeout(() => turnOnLight(0), 1000);
  };

  const handleLaunch = () => {
    if (gameState === 'idle') {
      startSequence();
    } else if (gameState === 'sequence' || gameState === 'waiting') {
      clearAllTimeouts();
      setGameState('jumpstart');
      setLightsOn(0);
    } else if (gameState === 'go') {
      const endTime = Date.now();
      const reactionMs = endTime - startTimeRef.current!;
      setReactionTime(reactionMs / 1000);
      setBestMs(saveReactionTimeMs(reactionMs));
      setGameState('result');
    }
  };

  const resetGame = () => {
    clearAllTimeouts();
    setGameState('idle');
    setLightsOn(0);
    setReactionTime(null);
    startTimeRef.current = null;
  };

  const getButtonText = () => {
    switch (gameState) {
      case 'idle': return 'Start Sequence';
      case 'sequence': return 'Hold...';
      case 'waiting': return 'Hold...';
      case 'go': return 'LAUNCH!';
      case 'jumpstart': return 'Try Again';
      case 'result': return 'Try Again';
      default: return 'Start';
    }
  };

  const finished = gameState === 'result' || gameState === 'jumpstart';
  const target = (REACTION_LICENCE_MS / 1000).toFixed(2);
  const passed = reactionTime !== null && reactionTime * 1000 < REACTION_LICENCE_MS;
  const rating = reactionTime === null ? '' : reactionTime < 0.2 ? 'Perfect!' : reactionTime < 0.3 ? 'Excellent!' : reactionTime < 0.4 ? 'Good' : reactionTime < 0.5 ? 'Average' : 'Slow';

  return (
    <SchoolLayout solidBackground>
      <main className="flex-1 overflow-y-auto px-4">
        <div className="reaction-grid max-w-lg mx-auto pt-4 pb-6">
          <div className="reaction-heading">
            <p className="school-label text-race-label mb-1">Driving School / Sector 02</p>
            <h1 className="school-title mb-3">Reaction Test</h1>
            <div className="school-label flex justify-between">
              <span>Licence target</span><span>Under {target} s</span>
            </div>
          </div>
          <div className="reaction-lights flex items-center justify-center overflow-hidden rounded-2xl py-7 my-6" style={startLightsStyle}>
            <StartLights lit={lightsOn} />
          </div>
          <div className="text-center">
            <div role="status" className="flex flex-col items-center justify-center h-28 mb-3">
              {reactionTime !== null ? (
                <>
                  <span className={cn("school-label", passed ? "text-flash-green" : "text-race-yellow")}>
                    {passed ? "✓ Sector passed" : "Target missed"}
                  </span>
                  <strong className="text-5xl tabular-nums my-1">{reactionTime.toFixed(3)} s</strong>
                  <span className="text-sm">{rating}</span>
                </>
              ) : (
                <>
                  <h2 className={cn("school-title mb-2", gameState === 'jumpstart' && "text-flash-red")}>
                    {gameState === 'idle' ? 'Ready?' : gameState === 'jumpstart' ? 'Jump start' : gameState === 'go' ? 'Lights out' : 'Hold…'}
                  </h2>
                  <p className="text-sm text-white/80">
                    {gameState === 'jumpstart' ? 'Disqualified. You launched too early.' : gameState === 'go' ? 'Tap now!' : 'Tap Launch when the lights go out.'}
                  </p>
                </>
              )}
            </div>
            <button
              onClick={finished ? resetGame : handleLaunch}
              className={cn(
                "w-full h-16 rounded-xl font-bold text-xl uppercase flex items-center justify-center gap-2 text-school-ink active:scale-[0.98]",
                gameState === 'go' ? "bg-race-go" : "bg-race-action"
              )}
              data-testid="button-launch"
            >
              {gameState === 'go' && <Zap />}
              {finished && <RotateCcw />}
              {getButtonText()}
            </button>
            <div className="reaction-best mt-4 text-sm text-white/80" data-testid="reaction-licence-line">
              {bestMs !== null && <>Personal best · {(bestMs / 1000).toFixed(3)} s
                {bestMs < REACTION_LICENCE_MS && <span className="text-flash-green"> · Licence passed</span>}
              </>}
            </div>
            {finished && <button type="button" onClick={onBack} className="inline-block py-3 text-sm font-bold">Back to Driving School</button>}
          </div>
        </div>
      </main>
    </SchoolLayout>
  );
}
