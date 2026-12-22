import { Fragment, useId, useRef, type ReactNode } from "react";
import type { SeasonEntry } from "../data/types";
import {
  CLASSES, POSITION_GROUPS, RANGES, activeCount, filterChips,
  type Filters, type PositionGroup, type RangeKey,
} from "../lib/filters";
import { setLargeText, setShading, useLargeText, useShading } from "../lib/prefs";
import { ConferencePicker } from "./ConferencePicker";
import { RangeSlider } from "./RangeSlider";
import { SavedViews } from "./SavedViews";
import { Switch } from "./Switch";
import styles from "./FilterBar.module.css";

interface Props {
  seasons: SeasonEntry[];
  season: number;
  onSeason: (season: number) => void;
  filters: Filters;
  // Takes an updater so quick successive clicks each build on the latest URL state.
  // `replace` is for continuous controls (sliders), so Back skips over each step of a drag.
  onFilters: (change: (f: Filters) => Filters, opts?: { replace?: boolean }) => void;
  resultLabel: string;
  currentQuery: string;
  onApplyView: (query: string) => void;
  conferences: string[];
  midMajors: string[];
  compact: boolean;
}

// Minutes first: it's the range people change most.
const RANGE_ORDER: RangeKey[] = ["min", "ht", "usg"];
const RANGE_BUTTONS: Record<RangeKey, string> = { min: "MPG", ht: "Height", usg: "Usage" };

function rangeValue(key: RangeKey, value: [number, number] | undefined): string {
  if (!value) return "Any";
  const { min, max, format } = RANGES[key];
  const [lo, hi] = value;
  if (hi === max) return `${format(lo)}+`;
  if (lo === min) return `Up to ${format(hi)}`;
  return `${format(lo)} to ${format(hi)}`;
}

const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Controls({ seasons, season, onSeason, filters, onFilters, currentQuery, onApplyView, conferences, midMajors, stacked }: Props & { stacked: boolean }) {
  const confPop = useId();
  const rangePop = useId();
  const viewsPop = useId();
  const set = (patch: (f: Filters) => Partial<Filters>, opts?: { replace?: boolean }) => onFilters((f) => ({ ...f, ...patch(f) }), opts);
  const slider = (key: RangeKey) => {
    const def = RANGES[key];
    return (
      <RangeSlider
        key={key} label={def.label} help={def.help} min={def.min} max={def.max} step={def.step} value={filters.ranges[key] ?? [def.min, def.max]}
        format={def.format}
        onChange={(v) => set((f) => {
          const next = { ...f.ranges };
          if (v[0] === def.min && v[1] === def.max) delete next[key];
          else next[key] = v;
          return { ranges: next };
        }, { replace: true })}
      />
    );
  };
  const ranges = <div className={styles.ranges}>{RANGE_ORDER.map((k) => slider(k))}</div>;
  const conferencePicker = <ConferencePicker available={conferences} midMajors={midMajors} selected={filters.conf} onChange={(change) => set((f) => ({ conf: change(f.conf) }))} />;

  // Desktop puts each label inside its control so the filters sit on one line; the phone sheet stacks labels above.
  const field = (label: string, control: ReactNode) => stacked
    ? <div className={styles.field}><span className={styles.label}>{label}</span>{control}</div>
    : control;
  const inline = (label: string, className = "") => stacked ? null : <span className={`${styles.inlineLabel} ${className}`}>{label}</span>;
  const savedViews = (
    <SavedViews currentQuery={currentQuery} hasFilters={activeCount(filters) > 0} defaultName={filterChips(filters).map((c) => c.label).join("; ")} onApply={onApplyView} />
  );

  return (
    <div className={stacked ? styles.stacked : styles.row}>
      {field("Season", (
        <label className={styles.control}>
          {stacked ? <span className="visually-hidden">Season</span> : inline("Season")}
          <select value={season} onChange={(e) => onSeason(Number(e.target.value))}>
            {seasons.map((s) => <option key={s.season} value={s.season}>{s.in_progress ? `${s.label} (in progress)` : s.label}</option>)}
          </select>
          <Chevron />
        </label>
      ))}

      {field("Position", (
        <div className={styles.segmented} role="group" aria-label="Position">
          {inline("Position", styles.optionalLabel)}
          {(Object.keys(POSITION_GROUPS) as PositionGroup[]).map((p) => (
            <button
              key={p} type="button" className={styles.toggle} aria-pressed={filters.pos.includes(p)}
              title={`${POSITION_GROUPS[p].label}: ${POSITION_GROUPS[p].roles.join(", ")}`}
              onClick={() => set((f) => ({ pos: toggleIn(f.pos, p) }))}
            >{p}</button>
          ))}
        </div>
      ))}

      {field("Class", (
        <div className={styles.segmented} role="group" aria-label="Class">
          {inline("Class", styles.optionalLabel)}
          {CLASSES.map((c) => (
            <button key={c} type="button" className={styles.toggle} aria-pressed={filters.cls.includes(c)} onClick={() => set((f) => ({ cls: toggleIn(f.cls, c) }))}>{c}</button>
          ))}
        </div>
      ))}

      {stacked ? (
        <>
          {field("Conference", conferencePicker)}
          {field("Minutes, height and usage", ranges)}
          {field("Saved filters", savedViews)}
        </>
      ) : (
        <>
          <button type="button" className={styles.menuButton} popoverTarget={confPop}>
            {inline("Conference")}
            <span className={styles.value}>{filters.conf.length ? `${filters.conf.length} selected` : "All"}</span>
            <Chevron />
          </button>
          <div className={styles.pop} id={confPop} popover="auto">{conferencePicker}</div>
          {RANGE_ORDER.map((key) => (
            <Fragment key={key}>
              <button type="button" className={styles.menuButton} popoverTarget={`${rangePop}-${key}`}>
                {inline(RANGE_BUTTONS[key])}
                <span className={styles.value}>{rangeValue(key, filters.ranges[key])}</span>
                <Chevron />
              </button>
              <div className={`${styles.pop} ${styles.rangePop}`} id={`${rangePop}-${key}`} popover="auto">{slider(key)}</div>
            </Fragment>
          ))}
          <button type="button" className={styles.menuButton} popoverTarget={viewsPop}>
            <span className={styles.value}>Saved</span>
            <Chevron />
          </button>
          <div className={styles.pop} id={viewsPop} popover="auto">{savedViews}</div>
        </>
      )}
    </div>
  );
}

// Basic shows the projection columns; Advanced adds the rate stats. Kept in the URL so shared links match.
export function ColumnMode({ advanced, onChange }: { advanced: boolean; onChange: (advanced: boolean) => void }) {
  return (
    <div className={styles.segmented} role="group" aria-label="Columns">
      <button type="button" className={styles.toggle} aria-pressed={!advanced} onClick={() => onChange(false)}>Basic</button>
      <button type="button" className={styles.toggle} aria-pressed={advanced} onClick={() => onChange(true)}>Advanced</button>
    </div>
  );
}

// Display options for the board table, kept per browser.
export function ViewMenu() {
  const id = useId();
  const shading = useShading();
  const large = useLargeText();
  return (
    <>
      <button type="button" className={styles.menuButton} popoverTarget={id}>
        <span className={styles.value}>View</span>
        <Chevron />
      </button>
      <div className={`${styles.pop} ${styles.popEnd}`} id={id} popover="auto">
        <div className={styles.viewOptions}>
          <Switch label="Percentile shading" checked={shading} onChange={setShading} />
          <Switch label="Larger text" checked={large} onChange={setLargeText} />
        </div>
      </div>
    </>
  );
}

function Chevron() {
  return (
    <svg aria-hidden="true" className={styles.chevron} width="10" height="10" viewBox="0 0 10 10"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
  );
}

export function FilterBar(props: Props) {
  const sheet = useRef<HTMLDialogElement>(null);
  const count = activeCount(props.filters);
  if (!props.compact) return <Controls {...props} stacked={false} />;
  return (
    <>
      <button type="button" className={styles.sheetButton} onClick={() => sheet.current?.showModal()}>
        Filters{count ? ` (${count})` : ""}
      </button>
      <dialog ref={sheet} className={styles.sheet} aria-label="Filters"
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div className={styles.sheetHead}>
          <h2>Filters</h2>
          <button type="button" className={styles.sheetDone} onClick={() => sheet.current?.close()}>Show {props.resultLabel}</button>
        </div>
        <Controls {...props} stacked onApplyView={(q) => { props.onApplyView(q); sheet.current?.close(); }} />
      </dialog>
    </>
  );
}

export function ActiveFilters({ filters, onFilters, onClear }: { filters: Filters; onFilters: (change: (f: Filters) => Filters) => void; onClear: () => void }) {
  const chips = filterChips(filters);
  if (!chips.length) return null;
  return (
    <ul className={styles.chips} aria-label="Active filters">
      {chips.map((c) => (
        <li key={c.key}>
          <button type="button" className={styles.chip} onClick={() => onFilters(c.remove)} aria-label={`Remove filter: ${c.label}`}>
            {c.label}
            <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10"><path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </button>
        </li>
      ))}
      <li><button type="button" className={styles.clearAll} onClick={onClear}>Clear all</button></li>
    </ul>
  );
}
