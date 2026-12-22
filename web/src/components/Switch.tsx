import styles from "./Switch.module.css";

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={styles.switch} onClick={() => onChange(!checked)}>
      <span className={styles.track} aria-hidden="true"><span className={styles.thumb} /></span>
      {label}
    </button>
  );
}
