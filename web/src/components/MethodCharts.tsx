import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { MethodologyFile } from "../data/types";
import { num, seasonLabel } from "../lib/format";
import { ROLES, roleOf } from "../lib/roles";
import { useWidth } from "../lib/useWidth";
import styles from "./MethodCharts.module.css";

type Data = MethodologyFile;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pct = (v: number) => `${Math.round(v * 100)}%`;

// One instant tooltip per chart, for any mark carrying data-tip. It hides on scroll, since it is pinned to the window.
function useTip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, { passive: true, once: true });
    return () => window.removeEventListener("scroll", hide);
  }, [tip]);
  const onMouseOver = (e: MouseEvent) => {
    const el = (e.target as Element).closest("[data-tip]");
    if (!el) return setTip(null);
    const box = el.getBoundingClientRect();
    setTip({ text: el.getAttribute("data-tip")!, x: clamp(box.left + box.width / 2, 90, window.innerWidth - 90), y: box.top });
  };
  const node: ReactNode = tip && <div className={styles.tip} style={{ left: tip.x, top: tip.y }} role="presentation">{tip.text}</div>;
  return { handlers: { onMouseOver, onMouseLeave: () => setTip(null) }, node };
}

// Every high-major player's PRPG, binned by half a point and colored by role, with each role's share on top.
export function PrpgSpread({ dist, season }: { dist: Data["high_major_prpg"]; season: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const { handlers, node } = useTip();
  const narrow = width < 480;
  const H = narrow ? 190 : 220, top = 44, bottom = 26;
  // The tails fold into the end bins; phones stop at 5.5 so each role band is wide enough for its name.
  const lo = -1, hi = narrow ? 5.5 : dist.bins[dist.bins.length - 1].lo + dist.step;
  const shown = dist.bins.filter((b) => b.lo >= lo && b.lo < hi).map((b, i, all) => ({
    lo: b.lo,
    n: i === 0 ? dist.bins.filter((c) => c.lo <= b.lo).reduce((t, c) => t + c.n, 0)
      : i === all.length - 1 ? dist.bins.filter((c) => c.lo >= b.lo).reduce((t, c) => t + c.n, 0) : b.n,
  }));
  const x = (v: number) => ((v - lo) / (hi - lo)) * width;
  const max = Math.max(...shown.map((b) => b.n));
  const y = (n: number) => H - bottom - (n / max) * (H - top - bottom);
  const share = ROLES.map((r) => dist.bins.filter((b) => roleOf(b.lo) === ROLES.indexOf(r)).reduce((t, b) => t + b.n, 0) / dist.n);
  const binText = (b: Data["high_major_prpg"]["bins"][number], i: number) =>
    i === 0 ? `Below ${num(b.lo + dist.step, 1)}` : i === shown.length - 1 ? `${num(b.lo, 1)} and up` : `${num(b.lo, 1)} to ${num(b.lo + dist.step, 1)}`;
  return (
    <figure className={styles.fig}>
      <div ref={ref} className={styles.wrap} {...handlers}>
        <svg width={width} height={H} role="img"
          aria-label={`PRPG of ${dist.n.toLocaleString()} high-major players in ${seasonLabel(season)}: ${ROLES.map((r, i) => `${pct(share[i])} ${r.name.toLowerCase()}`).join(", ")}.`}>
          {ROLES.map((r, i) => {
            const a = x(i === 0 ? lo : r.from), b = x(i === ROLES.length - 1 ? hi : r.to);
            return (
              <g key={r.name}>
                {i > 0 && <line className={styles.bandRule} x1={a} x2={a} y1={4} y2={H - bottom} />}
                <text className={styles.bandName} x={(a + b) / 2} y={14} textAnchor="middle">{narrow ? r.short : r.name}</text>
                <text className={styles.bandShare} x={(a + b) / 2} y={32} textAnchor="middle">{pct(share[i])}</text>
              </g>
            );
          })}
          {shown.map((b, i) => (
            <rect key={b.lo} className={styles[`seq${roleOf(b.lo)}`]} x={x(b.lo) + 1} width={Math.max(0, x(b.lo + dist.step) - x(b.lo) - 2)}
              y={y(b.n)} height={H - bottom - y(b.n)} data-tip={`${binText(b, i)} PRPG: ${b.n} players`} />
          ))}
          <line className={styles.axisLine} x1={0} x2={width} y1={H - bottom} y2={H - bottom} />
          {[-1, 0, 1, 2, 3, 4, 5, 6].filter((t) => t > lo && t < hi).map((t) => (
            <text key={t} className={styles.tick} x={x(t)} y={H - bottom + 17} textAnchor="middle">{t}</text>
          ))}
        </svg>
      </div>
      {node}
      <figcaption className={styles.caption}>Every high-major player with 10 or more games in {seasonLabel(season)}, by PRPG</figcaption>
    </figure>
  );
}

// Every board player: this season's PRPG against the Big Ten projection, with the line where the two are equal.
export function BoardScatter({ points, top, season }: { points: Data["board_points"]; top: Data["board_top"]; season: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const narrow = width < 480;
  const H = narrow ? 300 : 360, pad = { top: 12, right: 12, bottom: 44, left: 44 };
  const lo = -2, hi = 6;
  const x = (v: number) => pad.left + ((clamp(v, lo, hi) - lo) / (hi - lo)) * (width - pad.left - pad.right);
  const y = (v: number) => pad.top + (1 - (clamp(v, lo, hi) - lo) / (hi - lo)) * (H - pad.top - pad.bottom);
  const ticks = [-2, 0, 2, 4, 6];
  const label = narrow ? top.player.split(" ").slice(-1)[0] : top.player;
  return (
    <figure className={styles.fig}>
      <div ref={ref} className={styles.wrap}>
        <svg width={width} height={H} role="img"
          aria-label={`${points.length.toLocaleString()} board players by ${seasonLabel(season)} PRPG and Big Ten PRPG. Most good players sit below the line where the two are equal. ${top.player}, first on the board, goes from ${num(top.porpag, 2)} to ${num(top.projected, 2)}.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className={styles.grid} x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
              <text className={styles.tick} x={x(t)} y={H - pad.bottom + 16} textAnchor="middle">{t}</text>
              <text className={styles.tick} x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{t}</text>
            </g>
          ))}
          <line className={styles.axisLine} x1={pad.left} x2={width - pad.right} y1={H - pad.bottom} y2={H - pad.bottom} />
          {points.map(([a, b], i) => <circle key={i} className={styles.poolDot} cx={x(a)} cy={y(b)} r={2.25} />)}
          <line className={styles.sameLine} x1={x(lo)} y1={y(lo)} x2={x(hi)} y2={y(hi)} />
          {/* Labeled at the top right, where every player projects lower, so no dots sit above the line there. */}
          <text className={styles.onChart} x={x(5.8)} y={y(5.8)} dy={-10} textAnchor="end"
            transform={`rotate(${-Math.atan2(y(lo) - y(hi), x(hi) - x(lo)) * 180 / Math.PI} ${x(5.8)} ${y(5.8)})`}>
            {narrow ? "Same at both levels" : "Same number at both levels"}
          </text>
          <circle className={styles.youDot} cx={x(top.porpag)} cy={y(top.projected)} r={6} />
          <text className={styles.exLabel} x={x(top.porpag)} y={y(top.projected) + 22} textAnchor="middle">{label}</text>
          <text className={styles.axisSub} x={(pad.left + width - pad.right) / 2} y={H - 6} textAnchor="middle">{seasonLabel(season)} PRPG</text>
          <text className={styles.axisSub} transform={`translate(12 ${(pad.top + H - pad.bottom) / 2}) rotate(-90)`} textAnchor="middle">Big Ten PRPG</text>
        </svg>
      </div>
      <figcaption className={styles.caption}>All {points.length.toLocaleString()} players on the {seasonLabel(season)} board</figcaption>
    </figure>
  );
}

// For each projected role, how past moves up turned out: lower, the same or a higher role, centered on "same".
export function RoleOutcomes({ roles }: { roles: Data["roles"] }) {
  const { handlers, node } = useTip();
  const rows = roles.map((r) => {
    const lower = r.shares.slice(0, r.role).reduce((t, v) => t + v, 0);
    const higher = r.shares.slice(r.role + 1).reduce((t, v) => t + v, 0);
    const lower2 = r.shares.slice(0, Math.max(0, r.role - 1)).reduce((t, v) => t + v, 0);
    const higher2 = r.shares.slice(r.role + 2).reduce((t, v) => t + v, 0);
    return { ...r, lower, same: r.shares[r.role], higher, lower2, higher2 };
  });
  const left = Math.max(...rows.map((r) => r.lower + r.same / 2));
  const right = Math.max(...rows.map((r) => r.higher + r.same / 2));
  const at = (v: number) => `${(v / (left + right)) * 100}%`;
  const name = (k: number) => ROLES[k].name.toLowerCase();
  return (
    <figure className={styles.fig} aria-label={`How past moves up turned out, by projected role. ${rows.map((r) => `Projected ${name(r.role)}: ${pct(r.lower)} a lower role, ${pct(r.same)} the same role, ${pct(r.higher)} a higher role`).join(". ")}.`}>
      <div className={styles.outcomes} {...handlers} aria-hidden="true">
        <span />
        <span className={styles.outHead}>
          <span style={{ width: at(left) }}>Lower role</span>
          <span className={styles.outHeadMid} style={{ left: at(left) }}>Same</span>
          <span style={{ width: at(right) }}>Higher role</span>
        </span>
        {rows.map((r) => (
          <div key={r.role} className={styles.outRow}>
            <span className={styles.outLabel}><b>{ROLES[r.role].name}</b><small>{r.n} players</small></span>
            <span className={styles.outTrack}>
              <i className={styles.center} style={{ left: at(left) }} />
              <span className={styles.outBar}>
                <span style={{ width: at(left - r.lower - r.same / 2) }} />
                {r.lower > 0 && <span className={styles.lower} style={{ width: at(r.lower) }}
                  data-tip={`${pct(r.lower)} ended up in a lower role${r.lower2 >= 0.005 ? `, ${pct(r.lower2)} two or more lower` : ""}`}>{r.lower >= 0.09 && pct(r.lower)}</span>}
                <span className={styles.same} style={{ width: at(r.same) }} data-tip={`${pct(r.same)} ended up a ${name(r.role)}`}>{r.same >= 0.09 && pct(r.same)}</span>
                {r.higher > 0 && <span className={styles.higher} style={{ width: at(r.higher) }}
                  data-tip={`${pct(r.higher)} ended up in a higher role${r.higher2 >= 0.005 ? `, ${pct(r.higher2)} two or more higher` : ""}`}>{r.higher >= 0.09 && pct(r.higher)}</span>}
              </span>
            </span>
          </div>
        ))}
      </div>
      {node}
      <figcaption className={styles.caption}>Projected role, and the role each player actually played after moving up</figcaption>
    </figure>
  );
}

const KINDS: { kind: Data["examples"][number]["kind"]; title: string }[] = [
  { kind: "hit", title: "Called It" }, { kind: "miss", title: "Missed" }, { kind: "undersold", title: "Undersold" },
];

// Named past moves up: the projection as a ring, what he did as a dot, on the role track.
export function PastExamples({ examples }: { examples: Data["examples"] }) {
  // Every past example falls between 0 and 5.5, and that range leaves each role name room even on a phone.
  const lo = 0, hi = 5.5;
  const at = (v: number) => `${((clamp(v, lo, hi) - lo) / (hi - lo)) * 100}%`;
  const roles = ROLES.filter((r) => r.to > lo);
  return (
    <figure className={styles.fig} aria-label={`Past moves up. ${examples.map((e) => `${e.player}, ${e.from_team} to ${e.to_team}: projected ${num(e.projected, 1)}, produced ${num(e.actual, 1)}`).join(". ")}.`}>
      <div className={styles.examples}>
        <div className={styles.exHead} aria-hidden="true">
          <span />
          <span className={styles.roleTrack}>
            {roles.map((r) => (
              <span key={r.name} style={{ left: at(Math.max(r.from, lo)), width: `calc(${at(Math.min(r.to, hi))} - ${at(Math.max(r.from, lo))})` }}>
                {"tiny" in r ? <><span className={styles.full}>{r.short}</span><span className={styles.tiny}>{r.tiny}</span></> : r.short}
              </span>
            ))}
          </span>
          <span className={styles.exNums}><span>Projected</span><span>Produced</span></span>
        </div>
        {KINDS.map(({ kind, title }) => (
          <div key={kind} className={styles.exGroup}>
            <h3 className={styles.exTitle}>{title}</h3>
            {examples.filter((e) => e.kind === kind).map((e) => {
              const [a, b] = e.actual < e.projected ? [e.actual, e.projected] : [e.projected, e.actual];
              return (
                <div key={`${e.id}-${e.dest_season}`} className={styles.exRow}>
                  <span className={styles.exName}>
                    {e.linked ? <Link to={`/player/${e.id}?season=${e.season}`}>{e.player}</Link> : <b>{e.player}</b>}
                    <small>{e.from_team} to {e.to_team}, {seasonLabel(e.dest_season)}</small>
                  </span>
                  <span className={styles.exTrack} aria-hidden="true">
                    {roles.slice(1).map((r) => <i key={r.name} className={styles.divider} style={{ left: at(r.from) }} />)}
                    <i className={styles.exLine} style={{ left: at(a), width: `calc(${at(b)} - ${at(a)})` }} />
                    <i className={styles.dot} style={{ left: at(e.actual) }} />
                    <i className={styles.ring} style={{ left: at(e.projected) }} />
                  </span>
                  <span className={styles.exNums}><span>{num(e.projected, 1)}</span><b>{num(e.actual, 1)}</b></span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className={styles.key} aria-hidden="true">
        <span><i className={styles.keyRing} />Projected PRPG</span>
        <span><i className={styles.keyDot} />Produced PRPG</span>
      </p>
    </figure>
  );
}

// What moving up typically does: the typical player in each role before the move, joined to the typical player after.
export function MovingUp({ rows }: { rows: Data["moving_up"] }) {
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const narrow = width < 480;
  const H = 300, padY = 28, side = narrow ? 92 : 128;
  const lo = 0, hi = 4;
  const y = (v: number) => padY + (1 - (clamp(v, lo, hi) - lo) / (hi - lo)) * (H - 2 * padY);
  const x1 = side, x2 = width - (narrow ? 96 : 128);
  // Right-hand labels, top to bottom, pushed apart where two typical "after" values sit close together.
  const after = new Map<number, number>();
  [...rows].sort((a, b) => b.after - a.after).reduce((prev, r) => {
    const at = Math.max(y(r.after), prev + 18);
    after.set(r.role, at);
    return at;
  }, -Infinity);
  return (
    <figure className={styles.fig}>
      <div ref={ref} className={styles.wrap}>
        <svg width={width} height={H} role="img"
          aria-label={`The typical player before and after moving up. ${rows.map((r) => `${ROLES[r.role].name}: ${num(r.before, 1)} before, ${num(r.after, 1)} after`).join(". ")}.`}>
          <line className={styles.axisLine} x1={x1} x2={x1} y1={padY - 8} y2={H - padY + 8} />
          <line className={styles.axisLine} x1={x2} x2={x2} y1={padY - 8} y2={H - padY + 8} />
          <text className={styles.colLabel} x={x1} y={12} textAnchor="middle">Before</text>
          <text className={styles.colLabel} x={x2} y={12} textAnchor="middle">After</text>
          {rows.map((r) => (
            <g key={r.role}>
              <line className={styles.slope} x1={x1} y1={y(r.before)} x2={x2} y2={y(r.after)} />
              <circle className={styles.slopeDot} cx={x1} cy={y(r.before)} r={4.5} />
              <circle className={styles.slopeDot} cx={x2} cy={y(r.after)} r={4.5} />
              <text className={styles.slopeName} x={x1 - 12} y={y(r.before)} dy="0.32em" textAnchor="end">
                {narrow ? ROLES[r.role].short : ROLES[r.role].name} <tspan className={styles.slopeVal}>{num(r.before, 2)}</tspan>
              </text>
              <text className={styles.slopeName} x={x2 + 12} y={after.get(r.role)} dy="0.32em" textAnchor="start">
                <tspan className={styles.slopeVal}>{num(r.after, 2)}</tspan> {narrow ? ROLES[roleOf(r.after)].short : ROLES[roleOf(r.after)].name}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className={styles.caption}>Typical PRPG, last season at a lower level and first season at a high-major</figcaption>
    </figure>
  );
}

// The stat groups, longest bar first: how much each moves a projection, with its stats named underneath.
export function InputWeights({ groups }: { groups: { title: string; weight: number; stats: { label: string }[] }[] }) {
  const max = Math.max(...groups.map((g) => g.weight));
  return (
    <figure className={styles.fig} aria-label={`How much each group of stats moves a projection: ${groups.map((g) => `${g.title} ${pct(g.weight)}`).join(", ")}.`}>
      <ol className={styles.weights} aria-hidden="true">
        {groups.map((g) => (
          <li key={g.title}>
            <span className={styles.wName}>{g.title}</span>
            <span className={styles.wTrack}><i style={{ width: `${(g.weight / max) * 100}%` }} /></span>
            <span className={styles.wVal}>{g.weight < 0.01 ? "<1%" : pct(g.weight)}</span>
            <small className={styles.wStats}>{g.stats.map((s) => s.label).join(", ")}</small>
          </li>
        ))}
      </ol>
      <figcaption className={styles.caption}>How much each group moves a projection, on average</figcaption>
    </figure>
  );
}

// Transfers with stats at both schools, by the season after the move.
export function TransfersBySeason({ rows }: { rows: Data["transfers_by_season"] }) {
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const { handlers, node } = useTip();
  const H = 180, top = 22, bottom = 24;
  const max = Math.max(...rows.map((r) => r.n));
  const step = width / rows.length;
  const y = (n: number) => H - bottom - (n / max) * (H - top - bottom);
  const every = width < 480 ? 4 : 2;
  const last = rows[rows.length - 1];
  return (
    <figure className={styles.fig}>
      <div ref={ref} className={styles.wrap} {...handlers}>
        <svg width={width} height={H} role="img"
          aria-label={`Transfers by season, from ${rows[0].n} in ${seasonLabel(rows[0].season)} to ${last.n.toLocaleString()} in ${seasonLabel(last.season)}.`}>
          {rows.map((r, i) => (
            <g key={r.season}>
              <rect className={styles.col} x={i * step + 1} width={Math.max(0, step - 2)} y={y(r.n)} height={H - bottom - y(r.n)}
                data-tip={`${seasonLabel(r.season)}: ${r.n.toLocaleString()} transfers`} />
              {(rows.length - 1 - i) % every === 0 && (
                <text className={styles.tick} x={i === rows.length - 1 ? width : i * step + step / 2} y={H - bottom + 16}
                  textAnchor={i === rows.length - 1 ? "end" : "middle"}>{seasonLabel(r.season)}</text>
              )}
            </g>
          ))}
          <text className={styles.colValue} x={width} y={y(last.n) - 6} textAnchor="end">{last.n.toLocaleString()}</text>
          <line className={styles.axisLine} x1={0} x2={width} y1={H - bottom} y2={H - bottom} />
        </svg>
      </div>
      {node}
      <figcaption className={styles.caption}>Transfers with stats at both schools, by first season at the new school</figcaption>
    </figure>
  );
}

// Each model's typical miss on held-out transfers, drawn from zero so the gaps between models keep their true size.
export function ModelErrors({ models, folds }: { models: Data["models"]; folds: number }) {
  const rows: [string, keyof Data["models"]][] = [
    ["No change", "naive"], ["Ridge regression", "ridge"], ["LightGBM (on the board)", "lgbm"],
  ];
  const max = 1.2;
  const at = (v: number) => `${(v / max) * 100}%`;
  return (
    <figure className={styles.fig}>
      <table className={styles.errTable}>
        <caption className={styles.caption}>Mean absolute error on held-out transfers, in PRPG ({folds} folds, grouped by player)</caption>
        <thead><tr><th scope="col">Model</th><th scope="col" className={styles.errBarHead}><span className="visually-hidden">Chart</span></th><th scope="col">MAE</th><th scope="col">Spread</th><th scope="col">RMSE</th></tr></thead>
        <tbody>
          {rows.map(([name, k]) => {
            const m = models[k];
            return (
              <tr key={k} className={k === "lgbm" ? styles.usedRow : undefined}>
                <th scope="row">{name}</th>
                <td className={styles.errBarCell} aria-hidden="true">
                  <span className={styles.errTrack}>
                    <i className={styles.errBar} style={{ width: at(m.mae) }} />
                  </span>
                </td>
                <td>{num(m.mae, 3)}</td>
                <td className={styles.spread}>{m.mae_std != null ? `± ${num(m.mae_std, 3)}` : "–"}</td>
                <td>{num(m.rmse, 3)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}

// Past transfers on the two stats the match weighs most, with one player and his three comps.
export function CompScatter({ demo }: { demo: NonNullable<Data["comp_demo"]> }) {
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const H = width < 480 ? 300 : 360, pad = { top: 16, right: 16, bottom: 44, left: 48 };
  const xLo = -2, xHi = 7, yLo = -1, yHi = 5;
  const x = (v: number) => pad.left + ((clamp(v, xLo, xHi) - xLo) / (xHi - xLo)) * (width - pad.left - pad.right);
  const y = (v: number) => pad.top + (1 - (clamp(v, yLo, yHi) - yLo) / (yHi - yLo)) * (H - pad.top - pad.bottom);
  const last = (s: string) => s.split(" ").slice(-1)[0];
  const badgeR = width < 480 ? 8 : 9, youR = width < 480 ? 6 : 8;

  return (
    <div ref={ref} className={styles.wrap}>
      <svg width={width} height={H} role="img"
        aria-label={`Past transfers by PRPG and Def PRPG. ${demo.player} is at ${num(demo.x, 2)} and ${num(demo.y, 2)}; his comps are ${demo.comps.map((c) => c.player).join(", ")}.`}>
        {[-2, 0, 2, 4, 6].map((t) => (
          <g key={`x${t}`}>
            <text className={styles.tick} x={x(t)} y={H - pad.bottom + 16} textAnchor="middle">{t}</text>
          </g>
        ))}
        {[-1, 0, 1, 2, 3, 4, 5].map((t) => (
          <g key={`y${t}`}>
            <text className={styles.tick} x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{t}</text>
          </g>
        ))}
        <line className={styles.axisLine} x1={pad.left} x2={width - pad.right} y1={H - pad.bottom} y2={H - pad.bottom} />
        <line className={styles.axisLine} x1={pad.left} x2={pad.left} y1={pad.top} y2={H - pad.bottom} />
        <text className={styles.axisSub} x={(pad.left + width - pad.right) / 2} y={H - 6} textAnchor="middle">PRPG</text>
        <text className={styles.axisSub} transform={`translate(12 ${(pad.top + H - pad.bottom) / 2}) rotate(-90)`} textAnchor="middle">Def PRPG</text>
        {demo.pool.filter(([a, b]) => a >= xLo && a <= xHi && b >= yLo && b <= yHi)
          .map(([a, b], i) => <circle key={i} className={styles.poolDot} cx={x(a)} cy={y(b)} r={2.5} />)}
        {demo.comps.map((c) => {
          // Links run edge to edge between the circles; a pair too close to need one gets none, and so do phones,
          // where every comp sits right beside him.
          const [x1, y1, x2, y2] = [x(demo.x), y(demo.y), x(c.x), y(c.y)];
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (width < 480 || len < youR + badgeR + 24) return null;
          const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
          return <line key={c.player} className={styles.compLink} x1={x1 + ux * youR} y1={y1 + uy * youR} x2={x2 - ux * badgeR} y2={y2 - uy * badgeR} />;
        })}
        {demo.comps.map((c, i) => (
          <g key={c.player}>
            <circle className={styles.halo} cx={x(c.x)} cy={y(c.y)} r={badgeR + 2.5} />
            <circle className={styles.compDot} cx={x(c.x)} cy={y(c.y)} r={badgeR} />
            <text className={styles.compNum} x={x(c.x)} y={y(c.y)} dy="0.35em" textAnchor="middle" fontSize={width < 480 ? 10 : 12}>{i + 1}</text>
          </g>
        ))}
        <circle className={styles.youDot} cx={x(demo.x)} cy={y(demo.y)} r={youR} />
        <text className={styles.exLabel} x={x(demo.x) + 10} y={y(demo.y) - 14} textAnchor="start">{width < 480 ? last(demo.player) : demo.player}</text>
      </svg>
      <p className={styles.key}>
        <span><i className={styles.keyPool} />Past transfer to a high-major</span>
        <span><i className={styles.keyYou} />{demo.player}</span>
      </p>
      <ol className={styles.compList}>
        {demo.comps.map((c, i) => (
          <li key={c.player}><span className={styles.compBadge}>{i + 1}</span><span><b>{c.player}</b><small>Moved to {c.to_team}</small></span></li>
        ))}
      </ol>
    </div>
  );
}

// The luck range drawn as what it is: the spread of an average shooter's results from luck alone. Gaps inside one
// luck range of zero (the middle of the bell) are too close to call; the tails are worse and better.
export function GapCurve() {
  const [ref, width] = useWidth<HTMLDivElement>(560);
  const H = 154, base = 112, peak = 16, lo = -3, hi = 3;
  const x = (z: number) => ((z - lo) / (hi - lo)) * width;
  const y = (z: number) => base - (base - peak) * Math.exp(-(z * z) / 2);
  const area = (a: number, b: number) => {
    const pts: string[] = [];
    for (let z = a; z <= b + 1e-9; z += 0.05) pts.push(`${x(z).toFixed(1)},${y(z).toFixed(1)}`);
    return `M${x(a)},${base} L${pts.join(" L")} L${x(b)},${base} Z`;
  };
  const curve = area(lo, hi).replace(/^M[^L]*L/, "M").replace(/ L[^L]*Z$/, "");
  const narrow = width < 420;
  return (
    <div ref={ref} className={styles.wrap}>
      <svg width={width} height={H} role="img"
        aria-label="A bell curve of what luck alone does to an average shooter. Gaps within one luck range of zero are too close to call; more than one luck range below is worse, more than one above is better.">
        <path className={styles.tailWorse} d={area(lo, -1)} />
        <path className={styles.middle} d={area(-1, 1)} />
        <path className={styles.tailBetter} d={area(1, hi)} />
        <path className={styles.bell} d={curve} />
        <line className={styles.axisLine} x1={0} x2={width} y1={base} y2={base} />
        {[-1, 0, 1].map((t) => <line key={t} className={styles.axisLine} x1={x(t)} x2={x(t)} y1={base} y2={base + 5} />)}
        <text className={styles.bellLabel} x={x(0)} y={base - 30} textAnchor="middle">Too close to call</text>
        <text className={styles.bellLabel} x={x(-2.1)} y={base - 26} textAnchor="middle">Worse</text>
        <text className={styles.bellLabel} x={x(2.1)} y={base - 26} textAnchor="middle">Better</text>
        <text className={styles.tick} x={x(-1)} y={base + 19} textAnchor="middle">{narrow ? "−Luck" : "−Luck range"}</text>
        <text className={styles.tick} x={x(0)} y={base + 19} textAnchor="middle">0</text>
        <text className={styles.tick} x={x(1)} y={base + 19} textAnchor="middle">{narrow ? "+Luck" : "+Luck range"}</text>
        <text className={styles.axisSub} x={x(0)} y={base + 36} textAnchor="middle">His FG% gap from the D1 average</text>
      </svg>
    </div>
  );
}
