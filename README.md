# Mid-Major Recruiting

A transfer portal scouting board for Illinois. It takes every D1 player outside the high-major conferences, projects what he would produce in his first season at a Big Ten school, and ranks them all.

Live site: https://austindinhh.github.io/mid-major-recruiting/

![The 2025-26 board in the Advanced view, ranked by Big Ten PRPG, with stat cells shaded by percentile at the player's position](docs/board.png)

## Why Transfers

A player averaging 18 points in the Sun Belt probably won't average 18 in the Big Ten. How far he'd drop is hard to judge by eye, and the portal has hundreds of players to get through every spring.

Transfers give a way to measure it, since each one is the same player at two schools, often at two levels. The model trains on 8,952 D1 transfers through 2025-26. They go in every direction, and 1,267 of them are moves from outside the high-majors into one. It learns how production changes with the gap between the two conferences, then projects current players as if they were making the move.

## What's on the Site

The board ranks everyone by Big Ten PRPG, the projection. You can filter by season, position, class and conference, sort any column, and save a set of filters in your browser. The Advanced view adds more stats and filters for minutes, height and usage. Shading shows a player's percentile at his position.

Each player has a page with his projected box stats, the three past transfers most like him and how they did, the stats that pushed his projection up or down, his shooting by zone, and his career so far. If he has already moved up, the page also shows what the model predicted next to what happened.

Team pages have BartTorvik's ratings with D1 ranks, plus the full roster with each player's board rank and projection. The Methodology page explains the projections for a coaching staff and shows how often they've been right.

![Marcus Domask's 2022-23 page at Southern Illinois: projection, box stats, similar transfers, what drives the projection, shot zones, career log, and the prediction next to what he did at Illinois](docs/player.png)

## PRPG

PRPG is BartTorvik's [points over replacement per game](https://barttorvik.com/porpagatu.html): how many points a game a player adds on offense over a replacement-level player. Def PRPG is the same idea on defense. The site reads PRPG as five roles:

| PRPG | Role |
| --- | --- |
| Below 0 | Below replacement |
| 0 to 1 | End of the bench |
| 1 to 2 | Rotation player |
| 2 to 3 | Starter |
| 3 and up | Star |

"At a Big Ten school" means a team in an average high-major conference. Points, rebounds, assists, steals and blocks each have their own model, trained the same way.

## The Model

The projection comes from a LightGBM model with 31 inputs. They cover a player's production and how much it improved from last season, his role, shooting, playmaking, rebounding and defense, his height, position, class, age and recruiting rank, and the strength of his team, his conference and the one he's moving to. The player page uses SHAP values to show what moved each projection.

Age is in whole years on November 1 because of a quirk in the data. When BartTorvik doesn't have a birthdate, it lists October 15 and fills in the real one later, and that happens more often for players who went on to do well. With exact ages the model could spot the placeholders and learn from something nobody knew at the time.

Scores are from 5-fold cross-validation grouped by player, so nobody is in both training and test:

| Model | MAE (PRPG) | RMSE |
| --- | --- | --- |
| No change (PRPG stays flat) | 1.006 | 1.317 |
| Ridge regression | 0.839 ± 0.018 | 1.069 |
| LightGBM | 0.825 ± 0.020 | 1.058 |

LightGBM's average miss is 18% smaller than assuming a player's PRPG stays the same. It only just beats ridge, by less than the spread between folds, so most of the signal is close to linear. The site uses LightGBM for that small edge and for the SHAP explanations.

On past boards, a player who later transferred is projected by the cross-validation model that never saw him. Otherwise the model would already know how he turned out.

Similar transfers are the closest past moves into a high-major by weighted distance on scaled stats. A shot zone is colored only if the player's gap from the average at his position is bigger than one standard error for the number of shots he took there.

## Data

- All player and team stats come from [BartTorvik](https://barttorvik.com).
- There are 16 seasons, 2011-12 through 2026-27, with 77,507 player-seasons from 30,597 players. 2026-27 is still being played, so it isn't used for training and the site opens on 2025-26.
- A transfer is a player with stats at a different D1 school one or two seasons later. A school that changed its name still counts as the same school.
- To be on a season's board, a player needs at least 10 games and fewer than five seasons used. 2020-21 doesn't count as a season used.

## How It's Built

The models are trained locally and committed along with the data. Every push to `main` starts a GitHub Actions run that exports the site's JSON, builds the site and deploys it.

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
.github/workflows/  deploy-site.yml deploys on every push to main; refresh-data.yml updates the data weekly
```

## Running It Locally

You'll need Python 3.14 and Node 24. The data and models are in the repo, so you can go straight to the export:

```bash
pip install -r requirements.txt
python scripts/export_site_data.py   # writes web/public/data, about 180 MB, takes about 2.5 minutes

cd web
npm ci
npm run dev                          # http://localhost:5173/mid-major-recruiting/
```

### Refreshing the Data

The `refresh-data` workflow runs every Monday from November through April, and you can start it yourself from the Actions tab. It downloads the current season again, updates the boards, commits the new data and redeploys the site. If the training data changed, it stops without committing, and you'll need to retrain locally.

To refresh or retrain by hand:

```bash
python scripts/run_pipeline.py --refresh   # download the current season again; retrains only if the training pairs changed
python scripts/generate_board.py           # boards and saved predictions for past transfers
```

Then commit `data/` and `models/` and push to `main`, which deploys the site.

`requirements.txt` pins the package versions the saved models were trained with, and they may not load under others. If you upgrade a package, retrain and commit the new models in the same push.

## Limitations

- Freshmen who haven't played a college season aren't on the board, since the model has nothing to project from.
- The biggest jumps are the least certain. Few players have gone from the bottom of D1 to the top.
- The model doesn't know about fit: scheme, personality, or the role he'd have on a new team.
- Redshirt years aren't in the data, so a player's remaining eligibility can be off.
