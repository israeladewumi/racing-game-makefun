// Championship: four rounds — Sunset Coast, Harbour Loop, Ember Dunes,
// Velvet Cliffs — with Formula-style points for every finisher. Points
// bank after each round, the table re-sorts, and the driver on top
// after round four is champion. The results and garage screens print
// the round-by-round arithmetic.

export const POINTS_TABLE = [25, 18, 15, 12, 10, 8];
export const CHAMPIONSHIP_ROUNDS = 4;
export const ROUND_CIRCUITS = [0, 1, 2, 3];

export function pointsFor(position) {
  return POINTS_TABLE[position - 1] || 0;
}

export function makeChampionship() {
  return {
    active: false,
    round: 0, // rounds completed
    points: {}, // driver name -> total points
    wins: {}, // driver name -> round wins
    roundResults: [], // per round: [{driver, position, points, finishTime}]
    champion: null,
  };
}

export function startChampionship(champ) {
  champ.active = true;
  champ.round = 0;
  champ.points = {};
  champ.wins = {};
  champ.roundResults = [];
  champ.champion = null;
  return champ;
}

/**
 * Bank one round from the final standings (cars sorted by position).
 * Returns the rows awarded so screens can show "+25 PTS" per driver.
 */
export function recordRound(champ, standings) {
  const rows = standings.map((car, i) => ({
    driver: car.livery.driver,
    name: car.livery.name,
    position: i + 1,
    points: pointsFor(i + 1),
    finishTime: car.finished ? car.finishTime : null,
    isPlayer: car.isPlayer,
  }));
  for (const row of rows) {
    champ.points[row.driver] = (champ.points[row.driver] || 0) + row.points;
    if (row.position === 1) champ.wins[row.driver] = (champ.wins[row.driver] || 0) + 1;
  }
  champ.roundResults.push(rows);
  champ.round += 1;
  if (champ.round >= CHAMPIONSHIP_ROUNDS) {
    champ.champion = championshipStandings(champ)[0].driver;
  }
  return rows;
}

/** Sorted championship table: points, then wins, then best round result. */
export function championshipStandings(champ) {
  const drivers = Object.keys(champ.points);
  const bestRound = (driver) => Math.min(
    ...champ.roundResults.map((rows) => {
      const row = rows.find((r) => r.driver === driver);
      return row ? row.position : 99;
    }),
  );
  return drivers
    .map((driver) => ({
      driver,
      points: champ.points[driver],
      wins: champ.wins[driver] || 0,
      best: bestRound(driver),
      rounds: champ.roundResults.map((rows) => {
        const row = rows.find((r) => r.driver === driver);
        return row ? row.points : 0;
      }),
    }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.best - b.best);
}

export function championshipComplete(champ) {
  return champ.active && champ.round >= CHAMPIONSHIP_ROUNDS;
}

/** Circuit index of the next round to run, or -1 when the season is done. */
export function nextRoundCircuit(champ) {
  return championshipComplete(champ) ? -1 : ROUND_CIRCUITS[champ.round];
}

/** The player's banked championship points so far. */
export function playerPoints(champ) {
  return champ.points.You || 0;
}
