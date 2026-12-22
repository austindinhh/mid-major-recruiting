# Mid-Major Recruiting

A scouting board that projects how every D1 player outside the high-majors would produce at Illinois, a Big Ten program, and ranks them by that projection.

**Live site:** https://austindinhh.github.io/mid-major-recruiting/

![The 2025-26 board, ranked by Projected PRPG, with stat cells shaded by position percentile](docs/board.png)

## The Idea

Raw numbers don't carry over between levels. Scoring 18 points a game in the Sun Belt is worth less than 18 in the Big Ten, and a staff working the transfer portal has hundreds of players to sort through each spring.

Transfers make the translation learnable. A player who moves from a mid-major to a high-major is the same person playing at two levels, and that has happened thousands of times. The model learns from 8,952 of those moves, 2012 to 2026, how production changes with the size of the jump, then applies it to every current player.

## The Site

| Page | What it shows |
| --- | --- |
| Board | Every D1 player with at least 10 games this season, ranked by Projected PRPG. Filter by season, conference, position and class, sort any column, and save filter sets in the browser. Stat cells are shaded by percentile at the player's position. |
| Player | Projected box stats, the three most similar past transfers and how they did, what drives the projection, shot zones against the D1 average at his position, and a season-by-season career log. Players who already moved up also get the model's prediction next to what happened. |
| Methodology | How the model works and how often it is right, written for coaches. |

![Marcus Domask's 2022-23 page at Southern Illinois: projection, box stats, similar transfers, what drives the projection, shot zones, career log, and the prediction next to what he did at Illinois](docs/player.png)

## Key Metric: PRPG

PRPG is BartTorvik's [points over replacement per game](https://barttorvik.com/porpagatu.html): how many points a game a player adds on offense over a replacement-level player. Def PRPG is the same idea on defense.

| PRPG | Role |
| --- | --- |
| Below 0 | Below replacement |
| 0 to 1 | End of the bench |
| 1 to 2 | Rotation player |
| 2 to 3 | Starter |
| 3 and up | Star |

Projected PRPG is the model's estimate for a player's first season at a team in an average high-major conference. Separate models project points, rebounds, assists, steals and blocks the same way.

## Model

The projection is a LightGBM model with 31 inputs in eight groups: production (including improvement from last season), team and level of competition (including the size of the jump), role, scoring and shooting, profile (height, position, class, age, recruiting rank), playmaking, rebounding and defense. The player page explains each projection with SHAP values.

Age is counted in whole years on November 1 of the season. When BartTorvik has no birthdate for a player, it lists October 15 and fills in the real date later, more often for players who went on to do well. Exact ages would let the model spot those placeholders and learn from what happened afterward, so it only sees whole years.

Every model is scored with 5-fold cross-validation grouped by player, so no player appears in both training and test:

| Model | MAE (PRPG) | RMSE |
| --- | --- | --- |
| No change (PRPG stays flat) | 1.006 | 1.317 |
| Ridge regression | 0.839 ± 0.018 | 1.069 |
| LightGBM | **0.825 ± 0.020** | 1.058 |

LightGBM's typical miss is 18% smaller than assuming production stays flat. Ridge comes close, so most of the signal is close to linear; the site uses LightGBM for its small edge and its per-player SHAP explanations.

On past-season boards, a player who later transferred gets his projection from the cross-validation model that never saw him, so the board shows what the model would have said before knowing how he did.

Similar transfers are the nearest past movers by weighted distance on scaled stats. A shot zone is marked better or worse only when his gap from the position average is bigger than one standard error of luck on his number of shots there.

## Data

- Player and team stats from [BartTorvik](https://barttorvik.com)
- 15 seasons, 2011-12 through 2025-26
- 72,316 player-seasons from 28,551 players
- 8,952 transfers for training, counted when a player's school changes between seasons (renamed schools count as one school)
- Board players need at least 10 games that season and must have used fewer than five seasons (2020-21 doesn't count)

## Project Structure

The pipeline runs locally and its outputs are committed. On every push to `main`, GitHub Actions turns them into the site's JSON, builds the site and deploys it.

```mermaid
flowchart TD
    A["BartTorvik"] --> B["run_pipeline.py, generate_board.py<br/>(local)"]
    B --> C["data/ and models/<br/>(committed)"]
    C -->|"push to main"| D["export_site_data.py<br/>(GitHub Actions)"]
    D --> E["npm run build"]
    E --> F["GitHub Pages"]
```

```
src/                Python pipeline: fetch, features, model, scouting helpers
scripts/            run_pipeline.py, generate_board.py, export_site_data.py
data/, models/      parquet cache and trained models (committed)
web/                the site: Vite, React, TypeScript
.github/workflows/  deploy-site.yml builds and deploys the site on every push to main
```

## Getting Started

### Prerequisites

- Python 3.14
- Node 24

### Run the Site Locally

The data and models are committed, so the site only needs the export step:

```bash
pip install -r requirements.txt
python scripts/export_site_data.py   # writes web/public/data, about 145 MB, takes about 2.5 minutes

cd web
npm ci
npm run dev                          # http://localhost:5173/mid-major-recruiting/
```

### Refresh the Data

The `refresh-data` workflow runs every Monday from November through April, and you can also start it from the Actions tab. It downloads the current season again, reprojects its board, commits the changed files and redeploys the site. If the training data has changed, it stops without retraining the models, so retrain locally.

To refresh or retrain by hand:

```bash
python scripts/run_pipeline.py --refresh   # download the current season again; retrains only if the training pairs changed
python scripts/generate_board.py           # boards and saved predictions for past transfers
```

Commit `data/` and `models/` and push to `main`. The deploy workflow runs the export, builds the site and publishes it to GitHub Pages. `requirements.txt` pins the package versions that trained the saved models, since the models may not load under other versions. If you upgrade a package, retrain and commit the new models in the same push.

## Limitations

- True freshmen aren't on the board, because the model needs a college season to project from.
- Projections for big jumps are less certain. Few past players moved from the bottom of D1 to the top.
- Fit isn't modeled. The projection covers production, not scheme, role or personality.
- Redshirt years aren't tracked, so remaining eligibility can be off.
