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
        <div key={light} className={styles.pod} data-lit={light <= lit}>
          <div className={styles.lens} />
          <div className={styles.lens} />
        </div>
      ))}
    </div>
  );
}
