import { Fragment, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useApp } from "../appContext";
import { InfoButton, SectionHead } from "../components/InfoButton";
import { loadTeam } from "../data/load";
import type { TeamFile, TeamRatingKey } from "../data/types";
import { confName } from "../lib/conferences";
import { height, num, ordinal, seasonLabel } from "../lib/format";
import { heatStyle } from "../lib/heat";
import { playerPath } from "../lib/links";
import { useDarkMode } from "../lib/theme";
import playerStyles from "./PlayerPage.module.css";
import styles from "./TeamPage.module.css";

const RATINGS: { key: TeamRatingKey; label: string; digits: number; help: string }[] = [
  { key: "barthag", label: "Rating", digits: 3, help: "BartTorvik's power rating: the chance this team beats an average D1 team on a neutral floor." },
  { key: "adj_o", label: "Adj. offense", digits: 1, help: "Points scored per 100 possessions, adjusted for opponent and venue." },
  { key: "adj_d", label: "Adj. defense", digits: 1, help: "Points allowed per 100 possessions, adjusted for opponent and venue. Lower is better." },
  { key: "adj_t", label: "Tempo", digits: 1, help: "Possessions per 40 minutes, adjusted for opponent. Ranked fastest first; neither end is better." },
  { key: "wab", label: "WAB", digits: 1, help: "Wins above bubble: wins compared with what a bubble team would expect against the same schedule." },
];

interface Loaded { key: string; team?: TeamFile; error?: string }

export function TeamPage() {
  const { seasons, season, error: seasonsError } = useApp();
  const slug = useParams().slug ?? "";
  const location = useLocation();
  const dark = useDarkMode();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${season}/${slug}/${attempt}`;
  const current = loaded?.key === key ? loaded : null;
  const team = current?.team ?? null;
  const entry = seasons?.seasons.find((s) => s.season === season);
  const back = (location.state as { back?: string } | null)?.back ?? `/?season=${season ?? ""}`;

  useEffect(() => {
    if (season == null || !slug) return;
    let live = true;
    loadTeam(season, slug).then(
      (t) => { if (live) setLoaded({ key, team: t }); },
      (e: Error) => { if (live) setLoaded({ key, error: e.message.includes("404") ? "missing" : e.message }); },
    );
    return () => { live = false; };
  }, [season, slug, key]);

  useEffect(() => {
    document.title = team ? `${team.team} · Scouting Board` : "Scouting Board";
    return () => { document.title = "Scouting Board"; };
  }, [team]);

  const backLink = <Link className={playerStyles.back} to={back}>Back to the board</Link>;

  if (seasonsError || current?.error) {
    return (
      <>
        {backLink}
        <div className={playerStyles.error} role="alert">
          <p>{seasonsError ?? (current?.error === "missing" ? `There's no team page at this link for ${entry?.label ?? "this season"}. The team name in the link may be wrong, or this season's team pages haven't been built.` : current?.error)}</p>
          {current?.error && current.error !== "missing" && <button type="button" onClick={() => setAttempt((a) => a + 1)}>Try again</button>}
        </div>
      </>
    );
  }
  if (!team || season == null) return <>{backLink}<div className={styles.skeleton} aria-busy="true" aria-label="Loading team"><span className="skeleton" /></div></>;

  const overall = team.ratings.barthag;
  const onBoard = team.roster.filter((p) => p.projected_porpag != null).length;
  // A rank's place among all D1 teams, on the same 1-99 scale the percentile chips use.
  const rankPct = (rank: number) => 99 - ((rank - 1) / Math.max(1, team.teams_ranked - 1)) * 98;

  return (
    <>
      {backLink}
      <section className={styles.plate} aria-label="Team summary">
        <div className={playerStyles.name}>
          <h1>{team.team}</h1>
          <dl className={playerStyles.facts}>
            <div><dt>Conference</dt><dd>{confName(team.conf)}</dd></div>
            <div><dt>Season</dt><dd>{entry?.label ?? season}</dd></div>
            <div><dt>On the board</dt><dd>{onBoard} {onBoard === 1 ? "player" : "players"}</dd></div>
          </dl>
        </div>
        <div className={playerStyles.team}>
          <span className={playerStyles.teamName}>{ordinal(overall.rank)} of {team.teams_ranked}</span>
          <span className={playerStyles.conf}>BartTorvik rating among D1 teams</span>
        </div>
      </section>

      <div className={playerStyles.stripWrap}>
        <dl className={`${playerStyles.strip} ${styles.strip}`}>
          {RATINGS.map((r) => {
            const rating = team.ratings[r.key];
            return (
              <div key={r.key}>
                <dt>{r.label}</dt>
                <dd className={playerStyles.value}>{num(rating.value, r.digits)}</dd>
                <dd className={playerStyles.chip} style={r.key === "adj_t" ? undefined : heatStyle(rankPct(rating.rank), dark, "strip")}>
                  {ordinal(rating.rank)}<span className="visually-hidden"> of {team.teams_ranked} D1 teams</span>
                </dd>
              </div>
            );
          })}
        </dl>
        <InfoButton label="the team ratings" className={playerStyles.stripInfo}>
          {RATINGS.map((r) => <p key={r.key} className="def-p"><b>{r.label}:</b> {r.help}</p>)}
          <p className="def-p">Each chip is the team's rank among {team.teams_ranked} D1 teams, shaded blue toward the top and orange toward the bottom. Tempo isn't shaded.</p>
        </InfoButton>
      </div>

      <section className={styles.roster} aria-labelledby="roster">
        <SectionHead id="roster" title="Roster">
          <p className="def-p">Everyone who played for {team.team} this season, board players first by projected PRPG at a Big Ten school, then players under {seasons?.min_games ?? 10} games, who aren't on the board, by minutes.</p>
          <p className="def-p">Min% is his share of the team's minutes. USG% is the share of possessions he uses while on the floor.</p>
        </SectionHead>
        {team.roster.length === 0 ? <p className={playerStyles.empty}>No player stats for this team this season.</p> : (
          <div className={styles.scroll}>
            <table className={`${playerStyles.table} ${styles.table}`}>
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Board rank</th>
                  <th scope="col">Big Ten PRPG</th>
                  <th scope="col">{seasonLabel(season)} PRPG</th>
                  <th scope="col">Def PRPG</th>
                  <th scope="col" className={styles.left}>Position</th>
                  <th scope="col" className={styles.left}>Class</th>
                  <th scope="col">Height</th>
                  <th scope="col">G</th>
                  <th scope="col">MPG</th>
                  <th scope="col">Min%</th>
                  <th scope="col">PPG</th>
                  <th scope="col">USG%</th>
                  <th scope="col">ORtg</th>
                </tr>
              </thead>
              <tbody>
                {team.roster.map((p, i) => {
                  const on = p.projected_porpag != null;
                  const firstOff = !on && (i === 0 || team.roster[i - 1].projected_porpag != null);
                  return (
                    <Fragment key={p.id}>
                      {firstOff && (
                        <tr className={styles.groupRow}>
                          <th scope="rowgroup" colSpan={14}><span className={styles.groupLabel}>Not on the board: under {seasons?.min_games ?? 10} games</span></th>
                        </tr>
                      )}
                      <tr className={on ? undefined : styles.offBoard}>
                        <th scope="row">
                          {on
                            ? <Link className={styles.link} to={playerPath(p.id, season)} state={{ back: `${location.pathname}${location.search}` }}>{p.player}</Link>
                            : p.player}
                        </th>
                        <td>{p.rank != null ? p.rank.toLocaleString() : "–"}</td>
                        <td className={on ? styles.proj : undefined}>{on ? num(p.projected_porpag, 2) : "–"}</td>
                        <td>{num(p.porpag, 2)}</td>
                        <td>{num(p.dporpag, 2)}</td>
                        <td className={styles.left}>{p.pos ?? "–"}</td>
                        <td className={styles.left}>{p.exp ?? "–"}</td>
                        <td>{height(p.inches ?? undefined)}</td>
                        <td>{p.g}</td>
                        <td>{num(p.mpg, 1)}</td>
                        <td>{num(p.min, 1)}</td>
                        <td>{num(p.ppg, 1)}</td>
                        <td>{num(p.usg, 1)}</td>
                        <td>{num(p.ortg, 1)}</td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
