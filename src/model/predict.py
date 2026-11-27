"""
Inference: project current-season non-high-major players to a target competition level.
"""

import pandas as pd

from ..config import DEFAULT_SEASON, HIGH_MAJOR_CONFERENCES
from ..features.build import FEATURE_COLS
from .train import load_fold_models, load_lgbm, load_stat_models


def model_folds(players: pd.DataFrame) -> pd.Series:
    """
    Which fold model projects each row: the fold that held the player out when the final model trained on a
    transfer of his landing after this season, else -1 for the final model.
    """
    folds = load_fold_models()
    if folds is None:
        return pd.Series(-1, index=players.index)
    fold = players["id"].map(folds["fold_of_id"])
    knows_future = players["id"].map(folds["last_dest_of_id"]) > players["year"]
    return fold.where(knows_future).fillna(-1).astype(int)


def _predict(players: pd.DataFrame, final, fold_model, feat_cols: list[str]) -> pd.Series:
    """`final` predicts every row except those with a model_fold, which `fold_model(k)` predicts."""
    out = pd.Series(final.predict(players[feat_cols]), index=players.index)
    for k, rows in players[players["model_fold"] >= 0].groupby("model_fold"):
        out.loc[rows.index] = fold_model(k).predict(rows[feat_cols])
    return out


def get_target_level(teams: pd.DataFrame, season: int) -> float:
    """Mean barthag of all high-major teams in `season`."""
    hm = teams[
        (teams["year"] == season) &
        (teams["conf"].isin(HIGH_MAJOR_CONFERENCES))
    ]
    return float(hm["barthag"].mean())


def project_players(
    players: pd.DataFrame,
    teams: pd.DataFrame,
    season: int = DEFAULT_SEASON,
    destination_level: float | None = None,
) -> pd.DataFrame:
    """
    For every non-high-major player in `season`, project their PORPAG at
    `destination_level`. Returns the filtered DataFrame with projected_porpag added.
    """
    lgbm = load_lgbm()
    if lgbm is None:
        raise FileNotFoundError("Run scripts/run_pipeline.py to train the model first.")

    if destination_level is None:
        destination_level = get_target_level(teams, season)

    players = players[
        (players["year"] == season) &
        (~players["conf"].isin(HIGH_MAJOR_CONFERENCES))
    ].copy()

    players["origin_level"] = players["conf_barthag"]
    players["destination_level"] = destination_level
    players["model_fold"] = model_folds(players)

    feat_cols = [c for c in FEATURE_COLS if c in players.columns]
    folds = load_fold_models()
    players["projected_porpag"] = _predict(players, lgbm, lambda k: folds["folds"][k]["prpg"], feat_cols)
    return players


def project_box_stats(players: pd.DataFrame, destination_level: float) -> pd.DataFrame:
    """
    Adds projected_ppg, projected_rpg, projected_apg, projected_spg, projected_bpg columns.
    Uses the LightGBM stat translation models trained alongside the main model.
    """
    stat_models = load_stat_models()
    if stat_models is None:
        return players
    players = players.copy()
    players["destination_level"] = destination_level
    folds = load_fold_models()
    for stat, model_info in stat_models.items():
        players[f"projected_{stat}"] = _predict(players, model_info["model"],
                                                lambda k: folds["folds"][k]["stats"][stat]["model"],
                                                model_info["feature_cols"])
    return players
