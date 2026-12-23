import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Difficulty } from '@/lib/gameLogic';
import type { TeamId } from '@/lib/carSvgs';
import {
  LaneRacerController3D,
  type LaneRacerEngineCallbacks,
  type LaneRacerEngineRef,
} from '@/lib/laneRacerController3d';
import { CHASE_HEIGHT, CHASE_PITCH, START_CAMERA, chaseFrame } from '@/lib/laneRacerCamera';
import type { CircuitSetting } from './atmosphere';
import { LaneRacerSceneKeyed } from './LaneRacerScene';

interface LaneRacerCanvas3DProps {
  callbacks: LaneRacerEngineCallbacks;
  totalQuestions: number;
  teamId: TeamId;
  setting: CircuitSetting;
  difficulty: Difficulty;
  /** Hold the scene under the starting lights or the pause menu. */
  paused?: boolean;
}

function SceneRoot({
  controller,
  teamId,
  setting,
  structureVersion,
}: {
  controller: LaneRacerController3D;
  teamId: TeamId;
  setting: CircuitSetting;
  structureVersion: number;
}) {
  const motion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const primedRef = useRef(false);
  const frame = useRef(START_CAMERA);

  // Update before the scene projects its answer boards, even on a resize.
  useFrame(({ camera, size }, delta) => {
    if (primedRef.current) controller.tick(delta);
    primedRef.current = true;
    const next = chaseFrame(frame.current, controller.renderState, size.width / Math.max(1, size.height), delta, motion.matches);
    frame.current = next;
    camera.position.set(next.x, CHASE_HEIGHT, next.z);
    if ('fov' in camera && Math.abs(camera.fov - next.fov) > 0.001) {
      camera.fov = next.fov;
      camera.updateProjectionMatrix();
    }
  }, -1);

  return <LaneRacerSceneKeyed controller={controller} teamId={teamId} setting={setting} structureVersion={structureVersion} />;
}

function HudOverlay({ controller }: { controller: LaneRacerController3D }) {
  const flashRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef<HTMLDivElement>(null);
  const streaksRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let frameId = 0;
    let lastSpeed = -1;
    const update = () => {
      const rs = controller.renderState;
      if (speedRef.current && streaksRef.current && lastSpeed !== rs.speedKmh) {
        lastSpeed = rs.speedKmh;
        speedRef.current.textContent = String(rs.speedKmh);
        streaksRef.current.style.opacity = String(Math.max(0, (rs.speedKmh - 240) / 100) * 0.32);
      }
      if (flashRef.current) {
        if (rs.flashColor && rs.flashAlpha > 0) {
          const a = rs.flashAlpha;
          // Match 2D: soft radial green near the car, not a solid full-screen wash
          flashRef.current.style.opacity = '1';
          flashRef.current.style.background =
            rs.flashColor === 'green'
              ? `radial-gradient(ellipse at 50% 80%, rgba(34,255,120,${a * 0.5}) 0%, rgba(34,255,120,0) 70%)`
              : `rgba(225,6,0,${a * 0.35})`;
          flashRef.current.style.display = 'block';
        } else {
          flashRef.current.style.display = 'none';
        }
      }
      if (popupRef.current) {
        if (rs.popupAlpha > 0 && rs.popupLabel) {
          const t = rs.popupAlpha;
          const rise = (1 - t) * 20;
          popupRef.current.textContent = rs.popupLabel;
          popupRef.current.style.opacity = String(Math.min(1, t * 2));
          popupRef.current.style.transform = `translate(-50%, calc(-50% - ${rise}px))`;
          popupRef.current.style.display = 'block';
        } else {
          popupRef.current.style.display = 'none';
        }
      }
      frameId = requestAnimationFrame(update);
    };
    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [controller]);

  return (
    <>
      {/* Tapered towards the vanishing point. Leave the answer row clear. */}
      <svg ref={streaksRef} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none motion-reduce:hidden"
        viewBox="0 0 1000 600" preserveAspectRatio="none" style={{ opacity: 0, transition: 'opacity 250ms' }}>
        {['', 'translate(1000 0) scale(-1 1)'].map(transform => (
          <path key={transform} transform={transform} fill="white"
            d="M0 340 L105 296 L0 343 Z M0 386 L62 354 L0 388 Z M0 473 L130 383 L0 478 Z M0 568 L87 492 L0 571 Z M77 600 L186 478 L81 600 Z" />
        ))}
      </svg>
      <div ref={flashRef} className="absolute inset-0 pointer-events-none" style={{ display: 'none' }} />
      <div
        ref={popupRef}
        className="absolute left-1/2 top-[11%] pointer-events-none whitespace-nowrap"
        style={{
          display: 'none',
          fontFamily: 'Oxanium, sans-serif',
          fontWeight: 900,
          fontSize: 'clamp(1.5rem, 9vw, 2.75rem)',
          color: '#ffffff',
          textShadow: '0 2px 12px rgba(0,0,0,0.55)',
          letterSpacing: '0.04em',
        }}
      />
      <div
        className="absolute right-3 text-right pointer-events-none rounded-lg bg-slate-950/80 px-3 py-1.5"
        style={{ bottom: 'max(12px, env(safe-area-inset-bottom))', fontFamily: 'Oxanium, sans-serif' }}
      >
        <div ref={speedRef} className="text-2xl font-bold text-white leading-none tabular-nums">120</div>
        <div className="text-[10px] font-bold text-cyan-300 uppercase tracking-widest">km/h</div>
      </div>
    </>
  );
}

export const LaneRacerCanvas3D = forwardRef<LaneRacerEngineRef, LaneRacerCanvas3DProps>(
  function LaneRacerCanvas3D({ callbacks, totalQuestions, teamId, setting, difficulty, paused = false }, ref) {
    // Do not remount when Adaptive pace steps mid-race — apply via setPaceDifficulty.
    const controller = useMemo(
      () => new LaneRacerController3D(callbacks, totalQuestions, difficulty),
      [callbacks, totalQuestions],
    );
    const controllerRef = useRef(controller);
    controllerRef.current = controller;
    const [structureVersion, setStructureVersion] = useState(0);

    useEffect(() => {
      controller.setStructureChangeListener(() => setStructureVersion(v => v + 1));
      controller.start();
      return () => {
        controller.destroy();
        controller.setStructureChangeListener(null);
      };
    }, [controller]);

    // Sync pace from parent for Locked start / rival HUD updates.
    // Adaptive already applies this at spawn; syncing the same level is a no-op.
    useEffect(() => {
      controller.setPaceDifficulty(difficulty);
    }, [difficulty, controller]);

    useEffect(() => {
      if (paused) controller.pause();
      else controller.resume();
    }, [paused, controller]);

    useImperativeHandle(ref, () => ({
      moveLeft: () => controllerRef.current.moveLeft(),
      moveRight: () => controllerRef.current.moveRight(),
      spawnTokens: (correct, wrong) => controllerRef.current.spawnTokens(correct, wrong),
      needsTokens: () => controllerRef.current.needsTokens(),
      isFinished: () => controllerRef.current.isFinished(),
      pause: () => controllerRef.current.pause(),
      resume: () => controllerRef.current.resume(),
      destroy: () => controllerRef.current.destroy(),
      setSafeBottomInset: (px) => controllerRef.current.setSafeBottomInset(px),
      setPaceDifficulty: (d) => controllerRef.current.setPaceDifficulty(d),
    }), []);

    return (
      <div className="relative w-full h-full" style={{ backgroundColor: setting.sky.fog }}>
        <Canvas
          className="w-full h-full block"
          frameloop={paused ? 'demand' : 'always'}
          /* Measure in layout px (offsetWidth), not getBoundingClientRect: on a small desktop
             window #root is zoomed (applyDesktopStage), and the rect would shrink it twice. */
          resize={{ offsetSize: true }}
          gl={{ antialias: true, alpha: false }}
          /* On iPad the page is viewport-scaled (see client/index.html), so the canvas needs
             devicePixelRatio × that scale to stay crisp; capped so phones keep their 2× budget. */
          dpr={[1, Math.min(
            typeof window !== 'undefined'
              ? window.devicePixelRatio * (window.visualViewport?.scale || 1)
              : 1,
            typeof window !== 'undefined' && window.visualViewport && window.visualViewport.scale > 1 ? 3.5 : 2,
          )]}
          camera={{ position: [0, CHASE_HEIGHT, START_CAMERA.z], rotation: [-CHASE_PITCH, 0, 0], fov: START_CAMERA.fov, near: 0.1, far: 600 }}
          onCreated={({ gl }) => gl.setClearColor(setting.sky.fog)}
        >
          <SceneRoot
            controller={controller}
            teamId={teamId}
            setting={setting}
            structureVersion={structureVersion}
          />
        </Canvas>
        <HudOverlay controller={controller} />
      </div>
    );
  },
);
