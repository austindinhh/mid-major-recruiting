import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { SortingState, Updater } from "@tanstack/react-table";
import { useApp } from "../appContext";
import { BoardList, BoardListSkeleton } from "../components/BoardList";
import { ADVANCED_COLUMNS, BASIC_COLUMNS, BoardTable, BoardTableSkeleton, COLUMN_HELP, columnHeader } from "../components/BoardTable";
import { ActiveFilters, FilterBar, SavedMenu, ShadingSwitch } from "../components/FilterBar";
import { HeatKey } from "../components/HeatKey";
import { InfoButton } from "../components/InfoButton";
import { loadBoard } from "../data/load";
import type { BoardRow } from "../data/types";
import {
  DEFAULT_SORT, EMPTY_FILTERS, applyFilters, loosenSuggestion, parseFilters, parseSort, writeFilters,
  type Filters, type SortState,
} from "../lib/filters";
import { boardState, playerPath } from "../lib/links";
import { useMediaQuery } from "../lib/useMediaQuery";
import { MIN_FGA, MIN_MPG } from "../lib/volume";
import styles from "./BoardPage.module.css";

export function BoardPage() {
  const { seasons, season, error: seasonsError, setSeason } = useApp();
  const [board, setBoard] = useState<{ season: number; rows: BoardRow[] } | null>(null);
  const [loadError, setLoadError] = useState<{ season: number; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [params, setParams] = useSearchParams();
  const compact = useMediaQuery("(max-width: 767px)");

  useEffect(() => {
    if (season == null) return;
    let live = true;
    loadBoard(season).then(
      (rows) => { if (live) setBoard({ season, rows }); },
      (e: Error) => { if (live) setLoadError({ season, message: e.message }); },
    );
    return () => { live = false; };
  }, [season, attempt]);

  const rows = board && board.season === season ? board.rows : null;
  const filters = useMemo(() => parseFilters(params), [params]);
  const sort = useMemo(() => parseSort(params), [params]);
  const midMajors = seasons?.mid_major_conferences ?? [];
  const conferences = useMemo(() => (rows ? [...new Set(rows.map((r) => r.conf))] : []), [rows]);

  const shown = useMemo(() => (rows ? applyFilters(rows, filters) : null), [rows, filters]);

  const entry = seasons?.seasons.find((s) => s.season === season);

  // Filter changes start from the browser's current URL. React Router's functional update only sees
  // the last render, so two quick clicks would otherwise drop one of them.
  const update = (change: (f: Filters) => Filters, s?: SortState, replace = false) =>
    setParams(() => {
      const p = new URLSearchParams(window.location.search);
      return writeFilters(p, change(parseFilters(p)), s);
    }, { replace });
  const onSortingChange = (u: Updater<SortingState>) => {
    const next = typeof u === "function" ? u([{ id: sort.id, desc: sort.desc }]) : u;
    update((f) => f, next[0] ? { id: next[0].id, desc: next[0].desc } : parseSort(new URLSearchParams()));
  };
  const applyView = (query: string) => setParams(() => {
    const p = new URLSearchParams(window.location.search);
    return writeFilters(p, parseFilters(new URLSearchParams(query)), parseSort(new URLSearchParams(query)));
  });
  const clearAll = () => update(() => EMPTY_FILTERS);
  const advanced = params.get("cols") === "advanced";
  // Old links can sort by a column that's hidden or gone; those fall back to the default sort.
  const sortShown = BASIC_COLUMNS.has(sort.id) || (advanced && ADVANCED_COLUMNS.has(sort.id));
  // Leaving Advanced while sorted by one of its columns falls back to the default sort. Range filters stay
  // applied and keep their buttons, so nothing filters the board out of sight.
  const setAdvanced = (next: boolean) => setParams((p) => {
    if (next) p.set("cols", "advanced");
    else {
      p.delete("cols");
      if (ADVANCED_COLUMNS.has(p.get("sort") ?? "")) { p.delete("sort"); p.delete("dir"); }
    }
    return p;
  }, { replace: true });
  // The player page's back link returns to these exact filters.
  const navigate = useNavigate();
  const openPlayer = (r: BoardRow) => { if (season != null) navigate(playerPath(r.id, season), { state: boardState() }); };

  const error = loadError && loadError.season === season && !rows ? loadError.message : null;
  const failure = seasonsError ?? error;
  const suggestion = rows && shown && shown.length === 0 ? loosenSuggestion(rows, filters) : null;

  return (
    <>
      <div className={`${styles.header} board-wide`}>
        <h1>{entry ? `${entry.label} Board` : "Board"}</h1>
        <InfoButton label="the board" popClassName="def-long">
          <p className="def-p">Every D1 player outside the high-majors with at least {seasons?.min_games ?? 10} games, ranked by projected PRPG at a Big Ten school. Select a player to open his page, or a team to see its roster.</p>
          {entry?.in_progress && <p className="def-p">This season is still being played. Players join the board once they reach {seasons?.min_games ?? 10} games, and their stats update as games are played.</p>}
          {rows?.length !== 0 && <>
          {compact
            ? <p className="def-p">Open a player to see his percentile among players at his position for each stat.</p>
            : <p className="def-p">Stat shading shows his percentile among players at his position, using the key above the table. Hover a stat for its exact percentile, or open a player to see all of them. TO% is flipped: blue means few turnovers. Players under {MIN_FGA} shot attempts sort last on TS% and FTR, and players under {MIN_MPG} minutes a game sort last on the other rate stats.</p>}
          <dl className={styles.glossary}>
            {(Object.keys(COLUMN_HELP) as (keyof typeof COLUMN_HELP)[]).filter((k) => advanced || !ADVANCED_COLUMNS.has(k)).map((k) => (
              <div key={k}><dt>{season != null ? columnHeader(k, season) : k}</dt><dd>{COLUMN_HELP[k]}</dd></div>
            ))}
          </dl>
          </>}
        </InfoButton>
      </div>

      {seasons && season != null && (
        <div className={`${styles.filters} board-wide`}>
          <FilterBar
            seasons={seasons.seasons} season={season} onSeason={setSeason}
            filters={filters} onFilters={(change, opts) => update(change, undefined, opts?.replace)}
            resultLabel={`${(shown?.length ?? 0).toLocaleString()} ${shown?.length === 1 ? "player" : "players"}`}
            onApplyView={applyView} currentQuery={writeFilters(new URLSearchParams(), filters, sort).toString()}
            conferences={conferences} midMajors={midMajors} compact={compact}
            advanced={advanced} onAdvanced={setAdvanced}
          />
        </div>
      )}

      {/* Sits on the table's top rule: result count and active filters on the left, the shading key on the right. */}
      <div className={styles.board}>
      <div className={styles.tableBar}>
        {rows && shown && (
          <p className={styles.count} aria-live="polite">
            {shown.length === rows.length ? `${rows.length.toLocaleString()} players` : `${shown.length.toLocaleString()} of ${rows.length.toLocaleString()} players`}
          </p>
        )}
        {!compact && <SavedMenu filters={filters} currentQuery={writeFilters(new URLSearchParams(), filters, sort).toString()} onApplyView={applyView} />}
        <ActiveFilters filters={filters} onFilters={(change) => update(change)} onClear={clearAll} />
        {!compact && !failure && shown?.length !== 0 && <div className={styles.key}><HeatKey /><ShadingSwitch /></div>}
      </div>

      {failure && (
        <div className={styles.error} role="alert">
          <p>{failure}</p>
          <button type="button" onClick={() => { setLoadError(null); setAttempt((a) => a + 1); }}>Try again</button>
        </div>
      )}

      {!failure && !shown && (compact ? <BoardListSkeleton /> : <BoardTableSkeleton />)}
      {rows && rows.length === 0 && entry?.in_progress && (
        <div className={styles.empty} role="status">
          <p><b>No one has played {seasons?.min_games ?? 10} games yet this season.</b></p>
          <p>Players join the board once they reach {seasons?.min_games ?? 10} games.</p>
        </div>
      )}
      {shown && shown.length === 0 && !(rows?.length === 0 && entry?.in_progress) && (
        <div className={styles.empty} role="status">
          <p><b>No players match these filters.</b></p>
          {suggestion && (
            <p>
              Removing <button type="button" className={styles.inlineButton} onClick={() => update(suggestion.chip.remove)}>{suggestion.chip.label}</button>{" "}
              would show {suggestion.count.toLocaleString()} {suggestion.count === 1 ? "player" : "players"}.
            </p>
          )}
          <button type="button" className={styles.clear} onClick={clearAll}>Clear all filters</button>
        </div>
      )}
      {shown && shown.length > 0 && season != null && (compact
        ? <BoardList rows={shown} season={season} />
        : <BoardTable rows={shown} season={season} advanced={advanced} onOpen={openPlayer} sorting={[sortShown ? { id: sort.id, desc: sort.desc } : { id: DEFAULT_SORT.id, desc: DEFAULT_SORT.desc }]} onSortingChange={onSortingChange} />)}
      </div>
    </>
  );
}
