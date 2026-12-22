import { GameLayout } from "@/components/layout/GameLayout";
import styles from "./StartLights.module.css";

// The race clock owns the sequence. Each beat switches on a full column.
export function StartLights({ lit }: { lit: number }) {
  return (
    <div
      className={styles.gantry}
      data-testid="start-lights-gantry"
      role="img"
      aria-label={`Starting lights: ${lit} of 5 lit`}
    >
      {[1, 2, 3, 4, 5].map(light => (
        <div key={light} className={styles.pod} data-lit={light <= lit} data-testid={`light-${light - 1}`}>
          <div className={styles.lens} />
          <div className={styles.lens} />
        </div>
      ))}
    </div>
  );
}

export const startLightsStyle = {
  background: 'radial-gradient(ellipse at center, #20232c 0%, #101116 48%, #06070a 90%)',
};

export function StartLightsScreen({ lit }: { lit: number }) {
  return (
    <GameLayout lockViewport hideHeader shellStyle={startLightsStyle}>
      <div className="flex-1 flex items-center justify-center overflow-hidden">
        <StartLights lit={lit} />
      </div>
    </GameLayout>
  );
}
