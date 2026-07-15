export function chooseMove(position, grid, history = []) {
  const moves = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 },
  ];

  const px = position?.x;
  const py = position?.y;

  const isOpen = (x, y) => {
    const row = grid?.[y];
    return Number.isInteger(x) && Number.isInteger(y)
      && y >= 0
      && Number.isInteger(y)
      && Array.isArray(row)
      && x >= 0
      && x < row.length
      && row[x] === 0;
  };

  const keyOf = (x, y) => `${x},${y}`;
  const latestVisit = new Map();
  const visits = new Map();

  for (let i = 0; i < history.length; i++) {
    const p = history[i];
    if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y)) continue;
    const key = keyOf(p.x, p.y);
    latestVisit.set(key, i);
    visits.set(key, (visits.get(key) || 0) + 1);
  }

  let driftDx = 0;
  let driftDy = 0;
  for (let i = history.length - 1; i > 0; i--) {
    const prev = history[i - 1];
    const curr = history[i];
    if (!prev || !curr) continue;
    if (prev.x !== curr.x || prev.y !== curr.y) {
      driftDx = curr.x - prev.x;
      driftDy = curr.y - prev.y;
      break;
    }
  }

  const openness = (x, y) => {
    let count = 0;
    for (const m of moves) {
      if (isOpen(x + m.dx, y + m.dy)) count++;
    }
    return count;
  };

  const phase = ((history.length * 17 + px + py) % 4);
  const orderedMoves = moves.slice(phase).concat(moves.slice(0, phase));

  let best = null;
  let bestScore = -Infinity;

  for (let i = 0; i < orderedMoves.length; i++) {
    const move = orderedMoves[i];
    const nx = px + move.dx;
    const ny = py + move.dy;

    if (!isOpen(nx, ny)) continue;

    let score = 0;
    const key = keyOf(nx, ny);

    const seenAt = latestVisit.get(key);
    if (seenAt === undefined) {
      score += 3;
    } else {
      const age = history.length - seenAt;
      score -= 1 + 5 / Math.max(1, age);
    }

    const revisitCount = visits.get(key) || 0;
    if (revisitCount > 0) score -= 0.8 * revisitCount;

    const branch = openness(nx, ny);
    score += branch * 0.3;
    if (branch <= 1) score -= 1.2;

    if (driftDx === move.dx && driftDy === move.dy) score += 0.9;
    if (driftDx === -move.dx && driftDy === -move.dy) score -= 0.8;

    score += (orderedMoves.length - i) * 0.02;

    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }

  return best ?? { dx: 0, dy: 0 };
}
