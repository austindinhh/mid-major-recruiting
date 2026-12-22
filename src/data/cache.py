import pandas as pd
from pathlib import Path


def load(path: Path) -> pd.DataFrame | None:
    if path.exists():
        print(f"[cache] Loading {path.name}")
        return pd.read_parquet(path)
    return None


def save(df: pd.DataFrame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(path, index=False)
    print(f"[cache] Saved {len(df):,} rows to {path.name}")


def load_seasons(directory: Path) -> pd.DataFrame | None:
    files = sorted(directory.glob("*.parquet"), key=lambda p: int(p.stem))
    if not files:
        return None
    print(f"[cache] Loading {directory.name}/ ({files[0].stem}-{files[-1].stem})")
    return pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)


def save_seasons(df: pd.DataFrame, directory: Path, years: list[int]) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    for year in years:
        df[df["year"] == year].to_parquet(directory / f"{year}.parquet", index=False)
    print(f"[cache] Saved {directory.name}/ for {len(years)} season(s)")
