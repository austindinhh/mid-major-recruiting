"""
Feature engineering and training pair construction.

  build_player_features()  — joins team ratings, computes derived columns
  build_transfer_pairs()   — creates one row per transfer: origin features + target
  get_feature_matrix()     — extracts X (features) and y (target) for the model
"""

import numpy as np
import pandas as pd

from ..config import COVID_SEASON, LAST_SEASON, SEASON_IN_PROGRESS, TARGET_METRIC, TRAINING_PAIRS_PATH

# Exact column names as they appear after feature engineering
FEATURE_COLS = [
    # Core value metrics at origin
    TARGET_METRIC,
    "dporpag",            # defensive production (two-way value signal)
    # Usage / role
    "usg", "min", "mpg",
    "g_share",            # games played / team games; a raw count reads every in-season player as a small role
    # Offensive efficiency
    "ortg", "ts", "efg", "three_pa_rate", "ft_pct", "ftr",
    # Distributional skills
    "ast", "to",
    # Defensive contributions
    "oreb_rate", "dreb_rate", "blk", "stl",
    # Player profile
    "exp_num",    # Fr=1, So=2, Jr=3, Sr=4, Gr=5
    "age",        # whole years on Nov 1 of the season
    "inches",
    "pos_num",    # guard=1, wing=2, forward=3, post=4
    # Recruit visibility proxy (higher = less hidden)
    "rec",
    # Team-level competition context
    "team_barthag", "team_adj_o", "team_adj_d",
    # Competition delta — the critical feature for the translation function
    "origin_level",       # mean barthag of origin conference that year
    "destination_level",  # mean barthag of destination conference in the origin season
    # Trajectory: year-over-year improvement/decline at origin
    "porpag_trend",       # porpag this season minus porpag prior season (NaN for first season)
    # Box plus/minus (pace/role-adjusted value; obpm adds signal beyond raw porpag)
    "obpm", "dbpm",
]

_EXP_MAP = {"Fr": 1, "So": 2, "Jr": 3, "Sr": 4, "Gr": 5}

# Position labels from BartTorvik → ordinal (center of gravity on floor)
_POS_MAP = {
    "Pure PG": 1, "Scoring PG": 1,
    "Combo G": 2, "Wing G": 2,
    "Wing F": 3,  "Stretch 4": 3,
    "PF/C": 4,    "C": 4,
}


def _conf_levels(teams: pd.DataFrame) -> pd.DataFrame:
    """
    Returns a (conf, year, conf_barthag) table: mean barthag of all teams
    in each conference per season. Used as a data-driven competition level.
    """
    return (
        teams.groupby(["conf", "year"])["barthag"]
        .mean()
        .reset_index()
        .rename(columns={"barthag": "conf_barthag"})
    )


def build_player_features(
    player_seasons: pd.DataFrame,
    teams: pd.DataFrame,
) -> pd.DataFrame:
    """
    Joins team ratings and computes derived columns (encoded experience/position,
    shooting rates, competition levels, YoY trajectory, eligibility counter).
    Returns one row per player-season ready for model training and inference.
    """
    ps = player_seasons.copy()

    # Normalize year to int for consistent joins
    ps["year"] = ps["year"].astype(int)
    teams = teams.copy()
    teams["year"] = teams["year"].astype(int)

    # Derived shooting feature
    ps["three_pa_rate"] = ps["three_a"] / ps["fga"].replace(0, np.nan)

    # Encode experience
    ps["exp_num"] = ps["exp"].map(_EXP_MAP)

    # Encode position
    ps["pos_num"] = ps["pos"].map(_POS_MAP)

    # BartTorvik fills unknown birthdates with Oct 15 and later backfills real ones, more often for players who went
    # on to do well. Whole years keep the model from spotting the placeholder (always X.05 years old on Nov 1),
    # which would leak that future.
    opening = pd.to_datetime((ps["year"] - 1).astype(str) + "-11-01")
    ps["age"] = np.floor((opening - pd.to_datetime(ps["birthdate"], errors="coerce")).dt.days / 365.25)

    # Join team-level ratings. SOS is left out: the 2024+ T-Rank scrape has no
    # SOS column, so every current player would fall down the missing-value branch.
    team_feats = teams[["team", "year", "barthag", "adj_o", "adj_d"]].rename(
        columns={
            "barthag": "team_barthag",
            "adj_o": "team_adj_o",
            "adj_d": "team_adj_d",
        }
    )
    ps = ps.merge(team_feats, on=["team", "year"], how="left")

    # Attach conference competition level
    conf_lvl = _conf_levels(teams)
    ps = ps.merge(conf_lvl, on=["conf", "year"], how="left")

    # The most games anyone on the roster played stands in for team games, which the team file doesn't have.
    ps["g_share"] = ps["g"] / ps.groupby(["team", "year"])["g"].transform("max")

    # Year-over-year PORPAG trajectory (requires player to have a prior season)
    ps = ps.sort_values(["id", "year"])
    ps["porpag_trend"] = ps.groupby("id")[TARGET_METRIC].diff()

    ps["seasons_played"] = ps.groupby("id").cumcount() + 1

    print(
        f"[features] Built features for {len(ps):,} player-seasons | "
        f"team join fill rate: {ps['team_barthag'].notna().mean():.1%} | "
        f"conf level fill rate: {ps['conf_barthag'].notna().mean():.1%}"
    )
    return ps


def add_eligibility_seasons(players: pd.DataFrame, early_seasons: pd.DataFrame) -> pd.DataFrame:
    """Seasons of eligibility used through each season: every season since ELIGIBILITY_FIRST_SEASON but 2020-21."""
    seasons = pd.concat([early_seasons[["id", "year"]], players[["id", "year"]]]).drop_duplicates()
    seasons = seasons.sort_values(["id", "year"])
    seasons["eligibility_seasons"] = (seasons["year"] != COVID_SEASON).groupby(seasons["id"]).cumsum()
    return players.merge(seasons, on=["id", "year"], how="left")


def build_transfer_pairs(
    players: pd.DataFrame,
    transfers: pd.DataFrame,
) -> pd.DataFrame:
    """
    Produces one row per transfer event:
      - All FEATURE_COLS drawn from the player's origin season
      - origin_level  = conf_barthag at origin (already in players)
      - destination_level = conf_barthag of the destination conference in the origin season
      - target = TARGET_METRIC value in the destination season

    Includes lateral and downward transfers so the model learns the full
    competition-delta range, not just upward jumps.
    """
    transfers = transfers.copy()
    transfers["season"] = transfers["season"].astype(int)
    transfers["dest_season"] = transfers["dest_season"].astype(int)

    # Origin stats: model features + raw box stats needed for per-stat translation models
    _origin_box_stats = ["ppg", "rpg", "apg", "spg", "bpg"]
    origin_cols = (
        ["id", "year"]
        + [c for c in FEATURE_COLS if c not in ("origin_level", "destination_level")]
        + ["conf_barthag"]
        + _origin_box_stats
    )
    origin = players[[c for c in origin_cols if c in players.columns]].copy()
    origin = origin.rename(columns={"year": "season", "conf_barthag": "origin_level"})

    pairs = transfers.merge(origin, on=["id", "season"], how="inner")

    # Destination: target value + destination conference level + box stats
    _dest_box_stats = [s for s in ["ppg", "rpg", "apg", "spg", "bpg"] if s in players.columns]
    dest_cols = ["id", "year", TARGET_METRIC, "conf_barthag"] + _dest_box_stats
    dest = players[[c for c in dest_cols if c in players.columns]].copy()
    dest = dest.rename(columns={
        "year": "dest_season",
        TARGET_METRIC: "target",
        "conf_barthag": "destination_level",
        **{s: f"dest_{s}" for s in _dest_box_stats},
    })
    pairs = pairs.merge(dest, on=["id", "dest_season"], how="inner")

    # The destination season's conference rating includes the transfer's own play there, so use the destination
    # conference's rating from the origin season, as the board does. A conference that didn't exist yet keeps its
    # destination-season rating.
    known = players[["conf", "year", "conf_barthag"]].drop_duplicates(["conf", "year"]).rename(
        columns={"conf": "to_conf", "year": "season", "conf_barthag": "known_level"})
    pairs = pairs.merge(known, on=["to_conf", "season"], how="left")
    pairs["destination_level"] = pairs.pop("known_level").fillna(pairs["destination_level"])
    if SEASON_IN_PROGRESS:
        partial = pairs["dest_season"] == LAST_SEASON
        print(f"[features] leaving out {partial.sum():,} transfers into {LAST_SEASON}, still in progress")
        pairs = pairs[~partial].reset_index(drop=True)

    n_up = (pairs["destination_level"] > pairs["origin_level"]).sum()
    n_lat = (pairs["destination_level"] == pairs["origin_level"]).sum()
    n_down = (pairs["destination_level"] < pairs["origin_level"]).sum()

    print(
        f"[features] {len(pairs):,} transfer pairs | "
        f"up: {n_up} | lateral: {n_lat} | down: {n_down}"
    )
    return pairs


def get_feature_matrix(
    pairs: pd.DataFrame,
) -> tuple[pd.DataFrame, pd.Series, pd.Series]:
    """
    Returns (X, y, groups) where groups is player ID for grouped cross-validation.
    """
    available = [c for c in FEATURE_COLS if c in pairs.columns]
    missing = set(FEATURE_COLS) - set(available)
    if missing:
        print(f"[features] Missing columns (will be absent from X): {sorted(missing)}")

    X = pairs[available].copy()
    y = pairs["target"]
    groups = pairs["id"]

    nan_report = X.isna().mean().sort_values(ascending=False)
    high_nan = nan_report[nan_report > 0.2]
    if not high_nan.empty:
        print("[features] Columns with >20% NaN:")
        for col, rate in high_nan.items():
            print(f"  {col}: {rate:.1%}")

    print(
        f"[features] Feature matrix: {X.shape[0]:,} rows x {X.shape[1]} cols | "
        f"target mean={y.mean():.3f} std={y.std():.3f}"
    )
    return X, y, groups


def save_pairs(pairs: pd.DataFrame) -> None:
    pairs.to_parquet(TRAINING_PAIRS_PATH, index=False)
    print(f"[features] Saved {len(pairs):,} training pairs to {TRAINING_PAIRS_PATH.name}")


def load_pairs() -> pd.DataFrame | None:
    if TRAINING_PAIRS_PATH.exists():
        print(f"[features] Loading training pairs from cache")
        return pd.read_parquet(TRAINING_PAIRS_PATH)
    return None
