import { heatGradient } from "../lib/heat";
import { useShading } from "../lib/prefs";
import { useDarkMode } from "../lib/theme";
import styles from "./HeatKey.module.css";

// The board's shading scale, drawn from the same function that colors the cells. Hidden when shading is off.
export function HeatKey() {
  const dark = useDarkMode();
  const shading = useShading();
  if (!shading) return null;
  return (
    <figure className={styles.key} aria-label="Shading key: percentile among players at the same position. Orange below the 50th, deeper toward the bottom; blue above the 50th, deeper toward the top.">
      <figcaption className={styles.title}>Percentile at position</figcaption>
      <span className={styles.end}>Worse</span>
      <span className={styles.bar} style={{ background: heatGradient(dark) }} />
      <span className={styles.end}>Better</span>
    </figure>
  );
}
