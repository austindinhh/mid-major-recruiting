import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import {
  createColumnHelper, flexRender, getCoreRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type OnChangeFn, type SortingState,
} from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { BoardRow, PctStat } from "../data/types";
import { height, num, ordinal, pctShown, seasonLabel } from "../lib/format";
import { heatStyle } from "../lib/heat";
import { boardState, playerPath, teamPath } from "../lib/links";
import { useShading } from "../lib/prefs";
import { useDarkMode } from "../lib/theme";
import { MIN_FGA, MIN_MPG } from "../lib/volume";
import styles from "./Board.module.css";

const ROW_HEIGHT = 40;
// Columns may widen a little to use spare room; past that the table (and the bar above it) ends where its columns end.
const MAX_STRETCH = 1.5;
const col = createColumnHelper<BoardRow>();

const QUALIFIES: Partial<Record<PctStat, (r: BoardRow) => boolean>> = {
  ts: (r) => r.fga == null || r.fga >= MIN_FGA,
  ftr: (r) => r.fga == null || r.fga >= MIN_FGA,
  usg: (r) => r.mpg == null || r.mpg >= MIN_MPG,
  ortg: (r) => r.mpg == null || r.mpg >= MIN_MPG,
  ast: (r) => r.mpg == null || r.mpg >= MIN_MPG,
  to: (r) => r.mpg == null || r.mpg >= MIN_MPG,
};

interface Meta {
  width: number;
  align?: "left" | "right" | "center";
  sticky?: number;
  help?: string;
}

// Column definitions: instant tooltips on the headers, and a list in the board's info popover for touch and keyboard.
export const COLUMN_HELP = {
  projected_porpag: "Projected points over replacement per game (PRPG) if he played at a Big Ten school. The board is ranked by this.",
  porpag: "His points over replacement per game (PRPG) that season, at the school he played for.",
  g: "Games played that season.",
  mpg: "Minutes per game.",
  dporpag: "Defensive points over replacement per game.",
  usg: "Usage rate: share of team possessions he uses.",
  ortg: "Offensive rating: points produced per 100 possessions.",
  ts: "True shooting percentage.",
  ast: "Assist rate.",
  to: "Turnover rate. Lower is better, so its shading is flipped: blue means few turnovers.",
  ftr: "Free throw rate: free throw attempts per 100 field goal attempts.",
};
export const COLUMN_HEADERS: Record<keyof typeof COLUMN_HELP, string> = {
  projected_porpag: "Big Ten PRPG",
  porpag: "PRPG",
  g: "G",
  mpg: "MPG",
  dporpag: "Def PRPG",
  usg: "USG%",
  ortg: "ORtg",
  ts: "TS%",
  ast: "AST%",
  to: "TO%",
  ftr: "FTR",
};

// Current production is labeled with its season, so a past board isn't read as the live season.
export const columnHeader = (key: keyof typeof COLUMN_HELP, season: number) =>
  key === "porpag" ? `${seasonLabel(season)} PRPG` : COLUMN_HEADERS[key];

function percentileLabel(r: BoardRow, key: PctStat): string | undefined {
  const p = pctShown(r.pct[key]);
  if (p == null) return undefined;
  const label = `${ordinal(p)} percentile among ${r.pos ? `${r.pos}s` : "his position"}`;
  return key === "to" ? `${label} (higher means fewer turnovers)` : label;
}

function statColumn(key: PctStat & keyof BoardRow, header: string, digits: number, help: string, width = 58) {
  const qualifies = QUALIFIES[key];
  return col.accessor((r) => (qualifies && !qualifies(r) ? undefined : (r[key] as number | null) ?? undefined), {
    id: key,
    header,
    sortUndefined: "last",
    sortDescFirst: true,
    meta: { width, align: "right", help } satisfies Meta,
    cell: (c) => {
      const pctLabel = percentileLabel(c.row.original, key);
      return (
        <>
          {num(c.row.original[key] as number | null, digits)}
          {pctLabel && <span className="visually-hidden">, {pctLabel}</span>}
        </>
      );
    },
  });
}

// Names link to the player and team pages. Rows are the keyboard path (arrow keys, then Enter), so the
// links stay out of the tab order; mouse and screen-reader users can follow them directly.
function useColumns(season: number) {
  return useMemo(() => {
    return [
      col.accessor("rank", { header: "Rank", sortDescFirst: false, meta: { width: 60, align: "right", sticky: 0 } satisfies Meta,
        cell: (c) => <span className={styles.rank}>{c.getValue()}</span> }),
      col.accessor("player", { header: "Player", sortDescFirst: false, meta: { width: 184, align: "left", sticky: 60 } satisfies Meta,
        cell: (c) => <Link className={`${styles.link} ${styles.name}`} to={playerPath(c.row.original.id, season)} state={boardState()} tabIndex={-1} title={c.getValue()}>{c.getValue()}</Link> }),
      col.accessor("team", { header: "Team", sortDescFirst: false, meta: { width: 160, align: "left" } satisfies Meta,
        cell: (c) => <Link className={styles.link} to={teamPath(c.getValue(), season)} state={boardState()} tabIndex={-1} title={c.getValue()}>{c.getValue()}</Link> }),
      col.accessor("conf", { header: "Conf", sortDescFirst: false, meta: { width: 48, align: "left" } satisfies Meta }),
      col.accessor((r) => r.exp ?? undefined, { id: "exp", header: "Class", sortUndefined: "last", meta: { width: 48, align: "left" } satisfies Meta,
        sortingFn: (a, b) => CLASS_ORDER.indexOf(a.original.exp ?? "") - CLASS_ORDER.indexOf(b.original.exp ?? ""),
        cell: (c) => c.getValue() ?? "–" }),
      col.accessor((r) => r.pos ?? undefined, { id: "pos", header: "Position", sortUndefined: "last", meta: { width: 80, align: "left" } satisfies Meta,
        cell: (c) => c.getValue() ?? "–" }),
      col.accessor((r) => r.inches ?? undefined, { id: "inches", header: "Height", sortUndefined: "last", sortDescFirst: true, meta: { width: 64, align: "right" } satisfies Meta,
        cell: (c) => height(c.getValue() as number | undefined) }),
      col.accessor("g", { header: COLUMN_HEADERS.g, sortDescFirst: true, meta: { width: 44, align: "right", help: COLUMN_HELP.g } satisfies Meta }),
      col.accessor((r) => r.mpg ?? undefined, { id: "mpg", header: COLUMN_HEADERS.mpg, sortUndefined: "last", sortDescFirst: true, meta: { width: 52, align: "right", help: COLUMN_HELP.mpg } satisfies Meta,
        cell: (c) => num(c.getValue() as number | undefined, 1) }),
      col.accessor("projected_porpag", {
        header: COLUMN_HEADERS.projected_porpag, sortDescFirst: true,
        meta: { width: 96, align: "right", help: COLUMN_HELP.projected_porpag } satisfies Meta,
        cell: (c) => <b className={styles.proj}>{num(c.getValue() as number, 2)}</b>,
      }),
      statColumn("porpag", columnHeader("porpag", season), 2, COLUMN_HELP.porpag, 84),
      statColumn("dporpag", COLUMN_HEADERS.dporpag, 2, COLUMN_HELP.dporpag, 76),
      statColumn("usg", COLUMN_HEADERS.usg, 1, COLUMN_HELP.usg),
      statColumn("ortg", COLUMN_HEADERS.ortg, 1, COLUMN_HELP.ortg),
      statColumn("ts", COLUMN_HEADERS.ts, 1, COLUMN_HELP.ts),
      statColumn("ast", COLUMN_HEADERS.ast, 1, COLUMN_HELP.ast),
      statColumn("to", COLUMN_HEADERS.to, 1, COLUMN_HELP.to),
      statColumn("ftr", COLUMN_HEADERS.ftr, 1, COLUMN_HELP.ftr),
    ] as ColumnDef<BoardRow, unknown>[];
  }, [season]);
}

const columnId = (c: ColumnDef<BoardRow, unknown>) => c.id ?? (c as { accessorKey?: string }).accessorKey ?? "";
const CLASS_ORDER = ["Fr", "So", "Jr", "Sr", "Gr"];
export const BASIC_COLUMNS = new Set<string>(["rank", "player", "team", "conf", "exp", "pos", "inches", "g", "mpg", "projected_porpag", "porpag"]);
export const ADVANCED_COLUMNS = new Set<string>(["dporpag", "usg", "ortg", "ts", "ast", "to", "ftr"]);
const SHADED = new Set<string>(["porpag", "dporpag", "usg", "ortg", "ts", "ast", "to", "ftr"]);

function SortIcon({ dir }: { dir: false | "asc" | "desc" }) {
  if (!dir) return null;
  return (
    <svg className={styles.arrow} aria-hidden="true" width="8" height="8" viewBox="0 0 8 8">
      <path d={dir === "asc" ? "M4 1 L7.5 6.5 H0.5 Z" : "M4 7 L7.5 1.5 H0.5 Z"} fill="currentColor" />
    </svg>
  );
}

interface Props {
  rows: BoardRow[];
  season: number;
  advanced: boolean;
  onOpen: (row: BoardRow) => void;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
}

export function BoardTable({ rows, season, advanced, onOpen, sorting, onSortingChange }: Props) {
  const allColumns = useColumns(season);
  const columns = useMemo(() => (advanced ? allColumns : allColumns.filter((c) => !ADVANCED_COLUMNS.has(columnId(c)))), [allColumns, advanced]);
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (r) => String(r.id),
  });
  const tableRows = table.getRowModel().rows;
  const dark = useDarkMode();
  const shading = useShading();
  const [frameWidth, setFrameWidth] = useState(0);
  const baseWidth = columns.reduce((sum, c) => sum + ((c.meta as Meta).width ?? 80), 0);
  const stretch = frameWidth ? Math.min(MAX_STRETCH, Math.max(1, frameWidth / baseWidth)) : 1;
  const px = (w: number) => Math.floor(w * stretch);
  const colWidth = (c: ColumnDef<BoardRow, unknown>) => px((c.meta as Meta).width ?? 80);

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });


  // Roving focus: one row is tabbable; arrow keys move between rows.
  const [active, setActive] = useState(0);
  const focusPending = useRef(false);
  useEffect(() => {
    if (!focusPending.current) return;
    // A far jump (End, PageDown) renders the target row only after the scroll lands; keep trying until it exists.
    const target = scrollRef.current?.querySelector<HTMLTableRowElement>(`tr[data-index="${active}"]`);
    if (target) {
      focusPending.current = false;
      target.focus({ preventScroll: true });
    }
  });
  const moveTo = (i: number) => {
    const next = Math.max(0, Math.min(tableRows.length - 1, i));
    setActive(next);
    focusPending.current = true;
    virtualizer.scrollToIndex(next, { align: "auto" });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const page = Math.max(1, Math.floor((scrollRef.current?.clientHeight ?? 400) / ROW_HEIGHT) - 2);
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveTo(active + 1),
      ArrowUp: () => moveTo(active - 1),
      PageDown: () => moveTo(active + page),
      PageUp: () => moveTo(active - page),
      Home: () => moveTo(0),
      End: () => moveTo(tableRows.length - 1),
      Enter: () => onOpen(tableRows[active].original),
      " ": () => onOpen(tableRows[active].original),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  // One tooltip for the whole table, shown instantly for the stat cell under the pointer.
  const [tip, setTip] = useState<{ text: string; x: number; y: number; wide?: boolean } | null>(null);
  const showTip = (e: MouseEvent<HTMLTableSectionElement>) => {
    const td = (e.target as Element).closest<HTMLTableCellElement>("td[data-tip]");
    if (!td) return setTip(null);
    const box = td.getBoundingClientRect();
    setTip((t) => (t && t.text === td.dataset.tip && t.x === box.left + box.width / 2 ? t : { text: td.dataset.tip!, x: box.left + box.width / 2, y: box.top }));
  };

  const showHeadTip = (el: HTMLElement, text: string) => {
    const box = el.getBoundingClientRect();
    setTip({ text, x: box.left + box.width / 2, y: box.top, wide: true });
  };
  // Keep the tooltip inside the window: shift it sideways when it would run off either edge.
  const tipRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    el.style.left = `${tip.x}px`;
    const box = el.getBoundingClientRect();
    const shift = Math.min(0, window.innerWidth - 8 - box.right) || Math.max(0, 8 - box.left);
    if (shift) el.style.left = `${tip.x + shift}px`;
  }, [tip]);

  // A fade on the right edge says more columns are off screen (Advanced widens the table past narrow windows).
  const [moreRight, setMoreRight] = useState(false);
  const checkOverflow = () => {
    const el = scrollRef.current;
    if (!el) return;
    setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    const scrollbar = el.offsetWidth - el.clientWidth;
    // Room comes from the board wrapper, not the frame, since the frame itself shrinks to the table.
    const room = el.parentElement?.parentElement?.clientWidth;
    if (room) setFrameWidth(room - scrollbar);
    el.parentElement?.style.setProperty("--scrollbar", `${scrollbar}px`);
  };
  // Focusing an off-screen header scrolls the table; keep that header's tooltip and move it along.
  const onScroll = () => {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.dataset.help && scrollRef.current?.contains(focused)) showHeadTip(focused, focused.dataset.help);
    else setTip(null);
    checkOverflow();
  };
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    if (el.parentElement?.parentElement) observer.observe(el.parentElement.parentElement);
    return () => observer.disconnect();
  }, [advanced]);

  const items = virtualizer.getVirtualItems();
  const padTop = items.length ? items[0].start : 0;
  const padBottom = items.length ? virtualizer.getTotalSize() - items[items.length - 1].end : 0;
  const totalWidth = columns.reduce((sum, c) => sum + colWidth(c), 0);
  // The board wrapper caps the table bar and frame at the table's width (plus its scrollbar).
  useLayoutEffect(() => {
    const el = scrollRef.current;
    el?.parentElement?.parentElement?.style.setProperty("--table-width", `${totalWidth + (el.offsetWidth - el.clientWidth)}px`);
  }, [totalWidth]);

  return (
    <div className={styles.frame} data-more-right={moreRight || undefined}>
    <div className={styles.scroll} ref={scrollRef} onScroll={onScroll}>
      <table className={styles.table} style={{ width: totalWidth }} aria-rowcount={tableRows.length + 1}>
        <colgroup>
          {columns.map((c, i) => <col key={i} style={{ width: colWidth(c) }} />)}
        </colgroup>
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} aria-rowindex={1}>
              {hg.headers.map((h) => {
                const meta = h.column.columnDef.meta as Meta;
                const sorted = h.column.getIsSorted();
                return (
                  <th
                    key={h.id}
                    scope="col"
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                    className={`${styles[meta.align ?? "right"]} ${meta.sticky != null ? styles.sticky : ""}`}
                    style={meta.sticky != null ? { left: px(meta.sticky) } : undefined}
                    onMouseEnter={meta.help ? (e) => showHeadTip(e.currentTarget, meta.help!) : undefined}
                    onMouseLeave={() => setTip(null)}
                  >
                    <button
                      type="button" className={styles.sort} onClick={h.column.getToggleSortingHandler()}
                      data-help={meta.help}
                      onFocus={meta.help ? (e) => showHeadTip(e.currentTarget, meta.help!) : undefined}
                      onBlur={() => setTip(null)}
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      <SortIcon dir={sorted} />
                    </button>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody onKeyDown={onKeyDown} onMouseOver={showTip} onMouseLeave={() => setTip(null)}>
          {padTop > 0 && <tr aria-hidden="true"><td colSpan={columns.length} style={{ height: padTop, padding: 0, border: 0 }} /></tr>}
          {items.map((v) => {
            const row = tableRows[v.index];
            return (
              <tr
                key={row.id}
                data-index={v.index}
                aria-rowindex={v.index + 2}
                tabIndex={v.index === active ? 0 : -1}
                className={`${styles.row} ${v.index % 2 ? styles.alt : ""}`}
                onClick={(e) => { setActive(v.index); if (!(e.target as Element).closest("a")) onOpen(row.original); }}
                onFocus={() => setActive(v.index)}
              >
                {row.getVisibleCells().map((cell) => {
                  const meta = cell.column.columnDef.meta as Meta;
                  const heat = shading && SHADED.has(cell.column.id) ? heatStyle(row.original.pct[cell.column.id as PctStat], dark, v.index % 2 ? "alt" : "page") : undefined;
                  return (
                    <td
                      key={cell.id}
                      className={`${styles[meta.align ?? "right"]} ${meta.sticky != null ? styles.sticky : ""} ${heat ? styles.heat : ""}`}
                      style={meta.sticky != null ? { left: px(meta.sticky) } : heat}
                      data-tip={SHADED.has(cell.column.id) ? percentileLabel(row.original, cell.column.id as PctStat) : undefined}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {padBottom > 0 && <tr aria-hidden="true"><td colSpan={columns.length} style={{ height: padBottom, padding: 0, border: 0 }} /></tr>}
        </tbody>
      </table>
      {tip && (
        <div ref={tipRef} className={`${styles.tip} ${tip.wide ? styles.tipWide : ""}`} role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>
      )}
    </div>
    </div>
  );
}

export function BoardTableSkeleton() {
  return (
    <div className={styles.scroll} aria-busy="true" aria-label="Loading the board">
      <div className={styles.skelHead} />
      {Array.from({ length: 14 }, (_, i) => (
        <div key={i} className={styles.skelRow}>
          <span className="skeleton" style={{ width: 28 }} />
          <span className="skeleton" style={{ width: 150 }} />
          <span className="skeleton" style={{ width: 120 }} />
          <span className="skeleton" style={{ flex: 1 }} />
        </div>
      ))}
    </div>
  );
}
