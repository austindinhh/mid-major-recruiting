import { useEffect, useState, type ReactNode } from "react";
import { InfoButton } from "../components/InfoButton";
import {
  BoardScatter, CompScatter, GapCurve, InputWeights, ModelErrors, MovingUp, PastExamples, PrpgSpread, RoleOutcomes,
  TransfersBySeason,
} from "../components/MethodCharts";
import { loadMethodology } from "../data/load";
import type { MethodologyFile } from "../data/types";
import { num, seasonLabel } from "../lib/format";
import styles from "./MethodologyPage.module.css";

// The model's inputs, grouped the way a scout would think about them. The page orders groups, and the stats in
// each, by how much they move projections (weights from the export).
const GROUPS: { title: string; keys: string[] }[] = [
  { title: "Production", keys: ["porpag", "dporpag", "obpm", "dbpm", "porpag_trend"] },
  { title: "Team and competition", keys: ["team_barthag", "team_adj_o", "team_adj_d", "origin_level", "destination_level"] },
  { title: "Role", keys: ["usg", "min", "mpg", "g_share"] },
  { title: "Scoring and shooting", keys: ["ts", "efg", "ortg", "three_pa_rate", "ftr", "ft_pct"] },
  { title: "Profile", keys: ["inches", "pos_num", "exp_num", "age", "rec"] },
  { title: "Playmaking", keys: ["ast", "to"] },
  { title: "Rebounding", keys: ["oreb_rate", "dreb_rate"] },
  { title: "Defense", keys: ["blk", "stl"] },
];

const LIMITS: [string, string][] = [
  ["Freshmen", "A player in his first season has no college stats to project from."],
  ["Redshirt years", "They aren't in the data, so he may have more eligibility left than his record shows."],
  ["The biggest jumps", "Few low-major players have moved straight to the Big Ten, so those projections are the least certain."],
  ["Fit", "Health, coaching, system and the role he'd have on your roster aren't in the numbers."],
];

// Counts read better rounded down to a clean figure: 8,449 is "8,000+", 1,217 is "1,200+".
function approx(n: number): string {
  const step = n >= 5000 ? 1000 : n >= 1000 ? 100 : 10;
  return `${(Math.floor(n / step) * step).toLocaleString()}+`;
}

// Shares as "6 in 10", the way a staff would say them out loud.
const inTen = (v: number) => `${Math.round(v * 10)} in 10`;

function Section({ id, title, children, visual, after, aside }: {
  id: string; title: string; children: ReactNode; visual?: ReactNode; after?: ReactNode; aside?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={styles.section}>
      <div className={styles.head}><h2 id={id}>{title}</h2>{aside}</div>
      <div className={visual ? styles.split : undefined}>
        <div className={styles.prose}>{children}</div>
        {visual && <div className={styles.visual}>{visual}</div>}
      </div>
      {after}
    </section>
  );
}

export function MethodologyPage() {
  const [data, setData] = useState<MethodologyFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "How the Projections Work · Scouting Board";
    loadMethodology().then(setData, (e: Error) => setError(e.message));
    return () => { document.title = "Scouting Board"; };
  }, []);

  if (error) return <><h1 className={styles.title}>How the Projections Work</h1><p role="alert">{error}</p></>;
  if (!data) return <div aria-busy="true"><div className="skeleton" style={{ height: 600 }} /></div>;

  const byKey = new Map(data.features.map((f) => [f.key, f]));
  const groups = GROUPS.map((g) => {
    const stats = g.keys.flatMap((k) => byKey.get(k) ?? []).sort((a, b) => b.weight - a.weight);
    return { title: g.title, stats, weight: stats.reduce((t, f) => t + f.weight, 0) };
  }).sort((a, b) => b.weight - a.weight);
  const season = seasonLabel(data.board_season);
  const hmStars = data.high_major_prpg.bins.filter((b) => b.lo >= 3).reduce((t, b) => t + b.n, 0) / data.high_major_prpg.n;
  const good = data.board_points.filter(([now]) => now >= 2);
  const goodLower = good.filter(([now, proj]) => proj < now).length / good.length;
  const starterRow = data.roles.find((r) => r.role === 3);
  const starterUp = starterRow && starterRow.shares[3] + starterRow.shares[4];
  const starRow = data.roles.find((r) => r.role === 4);

  return (
    <>
      <h1 className={styles.title}>How the Projections Work</h1>
      <p className={styles.lede}>
        Every player on the board gets a Big Ten PRPG: the points a game he would add on offense, over a
        replacement-level player, in his first season at a Big Ten school.
      </p>

      <dl className={styles.strip}>
        <div><dt>Transfers studied</dt><dd>{approx(data.transfers)}</dd></div>
        <div><dt>Seasons of data</dt><dd>Since {seasonLabel(data.first_season)}</dd></div>
        <div><dt>Moves up within one role of the projection</dt><dd>{Math.round(data.moves_up.within_one * 100)}%</dd></div>
        {starRow && <div><dt>Projected stars who became starters or better</dt><dd>{inTen(starRow.shares[3] + starRow.shares[4])}</dd></div>}
      </dl>

      <nav className={styles.toc} aria-label="On this page">
        <a href="#prpg">The number</a>
        <a href="#accuracy">How far to trust it</a>
        <a href="#learn">How it works</a>
        <a href="#data">Data and model</a>
      </nav>

      <Section id="prpg" title="What the Number Means" visual={<PrpgSpread dist={data.high_major_prpg} season={data.board_season} />}>
        <p>
          PRPG is BartTorvik's <a href="https://barttorvik.com/porpagatu.html">points over replacement per game</a>: how
          many points a game a player adds on offense compared with a replacement-level player, the kind of player any
          team can find. Def PRPG is the same idea on defense.
        </p>
        <p>
          The site reads PRPG as five roles: below 0 is below replacement, 0 to 1 is end of bench, 1 to 2 is a rotation
          player, 2 to 3 is a starter, and 3 and up is a star. In {season}, about {Math.round(hmStars * 100)}% of
          high-major players were stars.
        </p>
      </Section>

      <Section id="board" title="Reading the Board" visual={<BoardScatter points={data.board_points} top={data.board_top} season={data.board_season} />}>
        <p>
          Two columns carry PRPG. <b>{season} PRPG</b> is what he produced this season at his own school. <b>Big Ten
          PRPG</b> is what the model expects in his first season at a Big Ten school, meaning a team in an average
          high-major conference. The board ranks by Big Ten PRPG.
        </p>
        <p>
          Expect the Big Ten number to be lower, because every night is a tougher opponent. Of the players at 2 or
          better this season, {Math.round(goodLower * 100)}% project lower at a Big Ten school. Compare players on the
          Big Ten column, not on how far each one drops.
        </p>
        <p>
          Shaded cells compare a player with others at his position: blue is better, orange is worse. The board lists
          every player outside the ACC, Big Ten, Big 12, Big East, Pac-12 and SEC with at least {data.min_games} games
          that season.
        </p>
      </Section>

      <Section id="accuracy" title="How Often It's Right" visual={<RoleOutcomes roles={data.roles} />}>
        <p>
          The check covers every player who moved up to a high-major since {seasonLabel(data.moves_up.first_season)},
          comparing the role the model projected for him with the role he played. Each projection comes from a version of the model
          that never saw that player.
        </p>
        <p>
          {Math.round(data.moves_up.same_role * 100)}% played exactly the projected role and{" "}
          {Math.round(data.moves_up.within_one * 100)}% landed within one role of it.
          {starterUp != null && <> When it projected a starter, about {inTen(starterUp)} were starters or better.</>}
        </p>
        <p>Read a projection as his most likely role, with a real chance he plays one role above or below it.</p>
      </Section>

      <Section id="examples" title="Hits and Misses" visual={<PastExamples examples={data.examples} />}>
        <p>
          These players were picked by a fixed rule, so none are hand-chosen: the three projected stars the model came
          closest on, the two it missed by the most, and the player it undersold the most.
        </p>
        {starRow && (
          <p>
            Of the {starRow.n} players it projected as stars who moved up, {Math.round((starRow.shares[3] + starRow.shares[4]) * 100)}%
            became starters or better and {Math.round(starRow.shares[4] * 100)}% became stars.
          </p>
        )}
        <p>
          Each projection here is for the school he went to, so it can differ a little from a Big Ten projection.
        </p>
      </Section>

      <section aria-labelledby="limits" className={styles.section}>
        <div className={styles.head}><h2 id="limits">Blind Spots</h2></div>
        <dl className={styles.limits}>
          {LIMITS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
          <div><dt>Early-season numbers</dt><dd>A player needs {data.min_games} games in a season to reach the board.</dd></div>
        </dl>
      </section>

      <Section id="learn" title="How It Learns" visual={<MovingUp rows={data.moving_up} />}>
        <p>
          A transfer is the same player seen at two levels. The model studied {approx(data.transfers)} of them since{" "}
          {seasonLabel(data.first_season)}, lining up each player's stats at his old school with what he produced at the
          new one.
        </p>
        <p>
          The chart shows the typical move up: a star at his old school played like a starter after it, and a starter
          like a rotation player. Players spread widely around those paths, and the model learned which kinds of
          players hold their level and which drop.
        </p>
        <p>
          It then applies that to players who haven't moved, as if each were going to a Big Ten school. Separate models
          project his points, rebounds, assists, steals and blocks the same way.
        </p>
      </Section>

      <Section id="inputs" title="What It Looks At" visual={<InputWeights groups={groups} />}>
        <p>
          {data.features.length} stats from his latest season: production, role, shooting, playmaking and rebounding,
          plus his height, age and class year, and how strong his team and conference were.
        </p>
        <p>
          Production and the level he played at do most of the work. On each player page, "Why the Model Projects This"
          shows which stats pushed his projection up or down, and by how much.
        </p>
      </Section>

      {data.comp_demo && (
        <Section id="comps" title="How Comps Are Picked" visual={<CompScatter demo={data.comp_demo} />}>
          <p>
            For every player, the site looks back at everyone who moved up to a high-major and finds the three who
            looked most like him the season before they moved. Then you can see what those three did after the move.
          </p>
          <p>
            "Most like him" counts production the most, then height and position, then usage, efficiency, conference
            strength and recent improvement. The chart shows the idea with the two stats that count most: the closer
            two dots are, the more alike the players.
          </p>
          <p>
            Some dots sit closer to {data.comp_demo.player.split(" ").slice(-1)[0]} than his comps do, because height,
            position and the other stats count too.
          </p>
        </Section>
      )}

      <Section id="zones" title="How Shot Zones Are Colored" visual={<GapCurve />}>
        <p>
          The court on each player page compares his FG% at the rim, from midrange and from three with the D1 average
          for players at his position that season.
        </p>
        <p>
          Even an exactly average shooter won't hit the average on a small number of shots. On 25 midrange shots, luck
          alone moves his FG% by about 10 points; on 200 shots, by about 3.5.
        </p>
        <p>
          So a zone turns blue or orange only when his gap is bigger than that luck range for his number of shots.
          Smaller gaps stay grey, and the court still prints the exact gap.
        </p>
      </Section>

      <Section id="data" title="The Data" visual={<TransfersBySeason rows={data.transfers_by_season} />}>
        <p>
          Every stat comes from <a href="https://barttorvik.com">BartTorvik</a>: player box score and advanced stats,
          shot zones and team ratings, downloaded from the CSV files on his site. The current season's numbers update
          as games are played.
        </p>
        <p>
          A transfer is the same player at a different D1 school one or two seasons later, with stats at both.
        </p>
        <dl className={styles.facts}>
          <div><dt>Seasons</dt><dd>{seasonLabel(data.first_season)} through {season}</dd></div>
          <div><dt>Player seasons</dt><dd>{approx(data.player_seasons)}, from {approx(data.players)} players</dd></div>
          <div><dt>Transfers</dt><dd>{approx(data.transfers)} moves by {approx(data.transfer_players)} players</dd></div>
          <div><dt>On the board</dt><dd>{approx(data.board_players)} players in {season}</dd></div>
        </dl>
      </Section>

      <Section id="model" title="The Model"
        aside={<a className={styles.headLink} href="https://github.com/austindinhh/mid-major-recruiting">View the code on GitHub</a>}
        visual={
          <>
            <ModelErrors models={data.models} folds={data.cv_folds} />
            <p className={styles.note}>
              Spread is the standard deviation across folds. LightGBM beats ridge by{" "}
              {num(data.models.ridge.mae - data.models.lgbm.mae, 3)}, less than that spread; it's used because TreeSHAP
              gives exact per-player explanations.
            </p>
          </>
        }
        after={
          <dl className={`${styles.facts} ${styles.factsGrid}`}>
            <div><dt>Explanations</dt><dd>TreeSHAP values from LightGBM; with the base value, they add up exactly to each projection</dd></div>
            <div><dt>Box stats</dt><dd>One LightGBM model per stat; points-per-game MAE {num(data.box.ppg.lgbm_mae, 1)} vs {num(data.box.ppg.naive_mae, 1)} for no change</dd></div>
            <div><dt>Comps</dt><dd>Weighted Euclidean distance on min-max scaled stats, over completed moves into a high-major</dd></div>
            <div><dt>Shot zones</dt><dd>One-sample test for a proportion against the position average, colored at |z| ≥ 1 (one standard error, a deliberately loose bar for a scouting cue)</dd></div>
          </dl>
        }>
        <dl className={styles.facts}>
          <div><dt>Target</dt><dd>PRPG in the first season after a transfer</dd></div>
          <div><dt>Features</dt><dd>{data.features.length} stats from his last season before the move, plus the strength of his old and new conferences</dd></div>
          <div><dt>Model</dt><dd>LightGBM gradient-boosted trees (1,000 trees, learning rate 0.02, 7 leaves, 80% of rows and 50% of stats per tree, Huber loss)</dd></div>
          <div><dt>Baselines</dt><dd>No change (PRPG carries over) and ridge regression on the same features</dd></div>
          <div><dt>Validation</dt><dd>{data.cv_folds}-fold cross-validation grouped by player, so no player appears in both training and testing</dd></div>
        </dl>
      </Section>

      <section aria-labelledby="formulas" className={styles.section}>
        <div className={styles.head}><h2 id="formulas">The Formulas</h2></div>
        <div className={styles.formulas}>
          <CompFormula comp={data.comp_features} />
          <ZoneRule />
        </div>
      </section>
    </>
  );
}

function CompFormula({ comp }: { comp: MethodologyFile["comp_features"] }) {
  const sorted = [...comp].sort((a, b) => b.weight - a.weight);
  const w = (v: number) => num(v, v % 1 ? 1 : 0);
  return (
    <figure className={styles.formula} aria-label={`Comps are the past transfers with the lowest Difference Score. Difference Score equals the square root of the sum of each weight times the squared gap: ${sorted.map((f) => `${w(f.weight)} times ${f.label}`).join(", ")}.`}>
      <figcaption className={styles.formulaHead}>
        Comp difference score
        <InfoButton label="the comp difference score">
          <p className="def-p">
            Squaring each gap and taking the square root is the ordinary straight-line distance between two dots on the
            comp chart, extended from 2 stats to {comp.length}. It also makes one big gap count for more than a few small ones.
          </p>
          <p className="def-p">Each stat is scaled from 0 to 1 first, so no stat counts more just because its numbers are bigger.</p>
        </InfoButton>
      </figcaption>
      <div className={styles.eqs} aria-hidden="true">
        <div className={styles.math}>
          <span className={styles.lhs}>Comps</span><span className={styles.eq}>=</span>
          <span>past transfers with the lowest <i>Difference Score</i></span>
        </div>
        <div className={styles.math}>
          <span className={styles.lhs}><i>Difference Score</i></span><span className={styles.eq}>=</span>
          <Root>
            <ol>
              {sorted.map((f, i) => (
                <li key={f.label}>
                  <span className={styles.op}>{i ? "+" : ""}</span>
                  <span className={styles.w}>{w(f.weight)} ×</span>
                  <span className={styles.nowrap}>({f.label} gap)²</span>
                </li>
              ))}
            </ol>
          </Root>
        </div>
      </div>
    </figure>
  );
}

function ZoneRule() {
  return (
    <figure className={styles.formula} aria-label="Gap equals his FG% minus the D1 average FG% at his position. Luck range, in percentage points, equals 100 times the square root of the D1 average times one minus the D1 average, divided by his shots from the zone. A zone is colored when the gap is more than one luck range from zero.">
      <figcaption className={styles.formulaHead}>Shot zone luck range</figcaption>
      <div className={styles.eqs} aria-hidden="true">
        <div className={styles.math}>
          <span className={styles.lhs}>Gap</span><span className={styles.eq}>=</span>
          <span>his FG% − D1 avg at his position</span>
        </div>
        <div className={styles.math}>
          <span className={styles.lhs}>Luck range</span><span className={styles.eq}>=</span>
          <span className={styles.rootRow}>100 ×<Root>
            <span className={styles.fraction}>
              <span>D1 avg × (1 − D1 avg)</span>
              <span>his shots from the zone</span>
            </span>
          </Root></span>
        </div>
        <div className={styles.math}>
          <span className={styles.lhs}>Colored</span><span className={styles.eq}>if</span>
          <span>|Gap| &gt; Luck range</span>
        </div>
      </div>
    </figure>
  );
}

// A drawn square root: the check mark stretches to the height of what it covers, and the bar runs over it.
function Root({ children }: { children: ReactNode }) {
  return (
    <span className={styles.root}>
      <svg className={styles.radical} viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 80 L5 75 L11 100 L20 0" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={styles.radicand}>{children}</span>
    </span>
  );
}
