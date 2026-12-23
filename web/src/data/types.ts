export type Tier = "Low-Major" | "Mid-Major" | "High-Major";

export interface SeasonEntry {
  season: number;
  label: string;
  players: number;
  tiers: Record<Tier, number>;
  in_progress?: boolean;
}

export interface SeasonsFile {
  generated: string;
  default_season: number;
  min_games: number;
  mid_major_conferences?: string[];
  seasons: SeasonEntry[];
}

export const PCT_STATS = [
  "porpag", "dporpag", "projected_porpag", "ppg", "usg", "ortg", "ts",
  "ast", "to", "ftr", "stl", "blk", "oreb_rate", "dreb_rate",
] as const;
export type PctStat = (typeof PCT_STATS)[number];

export interface BoardRow {
  rank: number;
  id: number;
  player: string;
  pos: string | null;
  team: string;
  conf: string;
  exp: string | null;
  inches: number | null;
  g: number;
  mpg: number | null;
  fga: number | null;
  porpag: number;
  dporpag: number | null;
  projected_porpag: number;
  usg: number | null;
  ortg: number | null;
  ts: number | null;
  ast: number | null;
  to: number | null;
  ftr: number | null;
  pct: Partial<Record<PctStat, number | null>>;
}

export interface Zone {
  share: number;
  pct: number | null;
  made: number;
  att: number;
}
export type ZoneKey = "rim" | "mid" | "three";

export interface ZoneAverage {
  pct: number | null;
  share: number | null;
}
export type ZoneAverages = Record<string, Record<ZoneKey, ZoneAverage>>;

export interface PlayerFile {
  id: number;
  season: number;
  rank: number;
  bio: {
    player: string;
    pos: string | null;
    team: string;
    conf: string;
    exp: string | null;
    inches: number | null;
    g: number;
    seasons_played: number | null;
  };
  projection: {
    projected_porpag: number;
    porpag: number;
    dporpag: number | null;
    bias: number;
    porpag_contribution: number | null;
  };
  stats: Record<string, number | null>;
  percentiles: Partial<Record<PctStat, number | null>>;
  box: Record<string, { current: number | null; projected: number | null }>;
  drivers: { feature: string; label: string; value: number }[];
  zones: Record<ZoneKey, Zone> | null;
  career: {
    year: number;
    team: string;
    conf: string;
    g: number;
    mpg: number | null;
    ppg: number | null;
    porpag: number | null;
    dporpag: number | null;
    usg: number | null;
    ts: number | null;
    ast: number | null;
    season_label: string;
    tier: "high" | "mid" | "low";
  }[];
  comps: {
    player: string;
    from_team: string;
    from_conf: string;
    to_team: string;
    to_conf: string;
    dest_season: number;
    projected_porpag: number | null;
    actual_porpag: number;
    before_porpag: number | null;
    season_label: string;
    link: { id: number; season: number } | null;
  }[];
  prediction_vs_reality: {
    from_team: string;
    from_conf: string;
    to_team: string;
    to_conf: string;
    season: number;
    dest_season: number;
    projected_porpag: number;
    actual_porpag: number;
    error: number;
  } | null;
}

export interface MethodologyFile {
  players: number;
  transfer_players: number;
  board_season: number;
  board_players: number;
  cv_folds: number;
  models: Record<"naive" | "ridge" | "lgbm", { mae: number; mae_std: number | null; rmse: number }>;
  box: Record<string, { naive_mae: number; lgbm_mae: number }>;
  player_seasons: number;
  first_season: number;
  transfers: number;
  min_games: number;
  moving_up: { role: number; n: number; before: number; after: number; after_p25: number; after_p75: number }[];
  high_major_prpg: { n: number; step: number; bins: { lo: number; n: number }[] };
  board_good_lower: number;
  board_leaders: { id: number; player: string; team: string; porpag: number; projected: number }[];
  roles: { role: number; n: number; shares: number[] }[];
  moves_up: { n: number; first_season: number; same_role: number; within_one: number };
  examples: {
    kind: "hit" | "miss" | "undersold"; id: number; player: string; from_team: string; to_team: string;
    season: number; dest_season: number; projected: number; actual: number; linked: boolean;
  }[];
  transfers_by_season: { season: number; n: number }[];
  comp_demo: {
    player: string; x: number; y: number;
    comps: { player: string; to_team: string; x: number; y: number }[];
    pool: [number, number][];
  } | null;
  features: { key: string; label: string; weight: number }[];
  comp_features: { label: string; weight: number }[];
}

export type TeamRatingKey = "barthag" | "adj_o" | "adj_d" | "adj_t" | "wab";

export interface RosterPlayer {
  id: number;
  player: string;
  pos: string | null;
  exp: string | null;
  inches: number | null;
  g: number;
  mpg: number | null;
  min: number | null;
  ppg: number | null;
  porpag: number | null;
  dporpag: number | null;
  usg: number | null;
  ortg: number | null;
  ts: number | null;
  rank: number | null;
  projected_porpag: number | null;
}

export interface TeamFile {
  team: string;
  conf: string;
  season: number;
  teams_ranked: number;
  ratings: Record<TeamRatingKey, { value: number | null; rank: number }>;
  roster: RosterPlayer[];
}
