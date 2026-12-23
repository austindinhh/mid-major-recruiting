// The PRPG role bands used on the Methodology page: the spread chart, outcome bars, examples and slope chart.
export const ROLES = [
  { name: "Below replacement", short: "Below", from: -1, to: 0 },
  { name: "End of bench", short: "Bench", from: 0, to: 1 },
  { name: "Rotation", short: "Rotation", tiny: "Rot.", from: 1, to: 2 },
  { name: "Starter", short: "Starter", from: 2, to: 3 },
  { name: "Star", short: "Star", from: 3, to: 7 },
];

// Bands are whole points from 0 up, so a PRPG's band is its floor plus one, held to the five bands.
export const roleOf = (prpg: number) => Math.min(ROLES.length - 1, Math.max(0, Math.floor(prpg) + 1));
