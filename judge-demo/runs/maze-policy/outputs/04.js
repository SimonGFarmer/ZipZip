export function chooseMove(position, grid, history) {
  const directions = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 },
  ];

  const canEnter = (dx, dy) => {
    const row = grid[position.y + dy];
    return Array.isArray(row) && row[position.x + dx] === 0;
  };

  const visitCount = new Map();
  for (const step of history) {
    const key = `${step.x},${step.y}`;
    visitCount.set(key, (visitCount.get(key) || 0) + 1);
  }

  const candidates = directions
    .map((move) => ({
      ...move,
      nextX: position.x + move.dx,
      nextY: position.y + move.dy,
    }))
    .filter((move) => canEnter(move.dx, move.dy))
    .map((move) => ({
      ...move,
      key: `${move.nextX},${move.nextY}`,
      visits: visitCount.get(`${move.nextX},${move.nextY}`) || 0,
    }));

  if (candidates.length === 0) return { dx: 0, dy: 0 };

  const last = history.length > 1
    ? {
        dx: history[history.length - 1].x - history[history.length - 2].x,
        dy: history[history.length - 1].y - history[history.length - 2].y,
      }
    : null;

  const seed =
    ((position.x * 73856093) ^
      (position.y * 19349663) ^
      (history.length * 83492791)) >>>
    0;

  const scoreMove = (candidate) => {
    const isUnvisited = candidate.visits === 0;
    const momentum = last
      ? candidate.dx === last.dx && candidate.dy === last.dy
        ? 3
        : candidate.dx === -last.dx && candidate.dy === -last.dy
          ? 0
          : 1
      : 1;
    const hash =
      ((seed ^
        (candidate.dx * 374761393) ^
        (candidate.dy * 668265263) ^
        (candidate.nextX * 2654435761) ^
        (candidate.nextY * 1597334677)) >>> 0) % 17;
    const novelty = isUnvisited ? 6 : 0;
    return momentum * 4 + hash + novelty - candidate.visits;
  };

  let choice = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (scoreMove(candidates[i]) > scoreMove(choice)) {
      choice = candidates[i];
    }
  }

  return { dx: choice.dx, dy: choice.dy };
}
