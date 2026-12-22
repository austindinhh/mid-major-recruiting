import { heatGradient } from "../lib/heat";
import { setLargeText, setShading, useLargeText, useShading } from "../lib/prefs";
import { useDarkMode } from "../lib/theme";
import { Switch } from "./Switch";
import styles from "./HeatKey.module.css";

const TICKS = [10, 25, 50, 75, 90];

// The board's shading scale, drawn from the same function that colors the cells, plus the board's display switches.
export function HeatKey() {
  const dark = useDarkMode();
  const shading = useShading();
  const large = useLargeText();
  return (
    <div className={styles.wrap}>
      {shading && (
        <figure className={styles.key} aria-label="Shading key: position percentile. Orange below the 50th, deeper toward the bottom; blue above the 50th, deeper toward the top.">
          <figcaption className={styles.title}>Position percentile</figcaption>
          <div className={styles.scale}>
            <span className={styles.end}>Worse</span>
            <div className={styles.track}>
              <div className={styles.bar} style={{ background: heatGradient(dark) }} />
              <div className={styles.ticks} aria-hidden="true">
                {TICKS.map((t) => <span key={t} style={{ left: `${t}%` }}>{t}</span>)}
              </div>
            </div>
            <span className={styles.end}>Better</span>
          </div>
        </figure>
      )}
      <div className={styles.switches}>
        <Switch label="Shading" checked={shading} onChange={setShading} />
        <Switch label="Larger text" checked={large} onChange={setLargeText} />
      </div>
    </div>
  );
}
