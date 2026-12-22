export const playerPath = (id: number, season: number) => `/player/${id}?season=${season}`;
// Same rule as team_slug() in scripts/export_site_data.py, which names the team files.
export const teamSlug = (team: string) => team.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const teamPath = (team: string, season: number) => `/team/${teamSlug(team)}?season=${season}`;
// Links from the board carry its query, so the next page's back link returns to the same filters.
export const boardState = () => ({ back: `/${window.location.search}` });
