export function chooseMove(position, grid, history) {
  const DIRECTIONS = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 }
  ];

  const key = (x, y) => `${x},${y}`;

  const visited = new Set(
    Array.isArray(history)
      ? history.map((cell) => key(cell.x, cell.y))
      : []
  );

  const canEnter = ({ dx, dy }) => {
    const x = position.x + dx;
    const y = position.y + dy;
    const row = grid[y];
    return Number.isInteger(x) && Number.isInteger(y) && Array.isArray(row) && row[x] === 0;
  };

  const unvisitedCount = (x, y) => {
    let count = 0;
    for (const move of DIRECTIONS) {
      const nx = x + move.dx;
      const ny = y + move.dy;
      const row = grid[ny];
      if (Array.isArray(row) && row[nx] === 0 && !visited.has(key(nx, ny))) {
        count += 1;
      }
    }
    return count;
  };

  const candidates = DIRECTIONS.filter(canEnter);
  if (candidates.length === 0) {
    return { dx: 0, dy: 0 };
  }

  let previousDirection = null;
  if (Array.isArray(history) && history.length >= 2) {
    const prior = history[history.length - 2];
    const now = history[history.length - 1];
    const pdx = now.x - prior.x;
    const pdy = now.y - prior.y;
    previousDirection = DIRECTIONS.findIndex((move) => move.dx === pdx && move.dy === pdy);
    if (previousDirection === -1) {
      previousDirection = null;
    }
  }

  const preferredOrder = previousDirection === null
    ? [0, 1, 2, 3]
    : [
      (previousDirection + 1) & 3,
      previousDirection,
      (previousDirection + 3) & 3,
      (previousDirection + 2) & 3
    ];

  const rankByOrder = new Map(preferredOrder.map((dirIndex, rank) => [dirIndex, rank]));

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const move of candidates) {
    const dirIndex = DIRECTIONS.indexOf(move);
    const nx = position.x + move.dx;
    const ny = position.y + move.dy;
    const destinationKey = key(nx, ny);

    const isUnvisited = !visited.has(destinationKey);
    const frontier = unvisitedCount(nx, ny);
    const orderRank = rankByOrder.get(dirIndex) ?? 99;
    const reversePenalty = previousDirection !== null && dirIndex === ((previousDirection + 2) & 3) ? 1 : 0;

    const score = (isUnvisited ? 100 : 0) + frontier * 9 - orderRank * 4 - reversePenalty * 15;

    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }

  return best;
}
