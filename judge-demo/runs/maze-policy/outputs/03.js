export function chooseMove(position, grid, history) {
  const directions = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 }
  ];

  const canEnter = ({ dx, dy }) => {
    const row = Array.isArray(grid) ? grid[position.y + dy] : undefined;
    const cell = row?.[position.x + dx];
    return cell === 0;
  };

  const visited = new Set();
  const lastSeen = new Map();
  for (let i = 0; i < (Array.isArray(history) ? history.length : 0); i += 1) {
    const step = history[i];
    const key = `${step.x},${step.y}`;
    visited.add(key);
    lastSeen.set(key, i);
  }

  let previous = null;
  for (let i = (Array.isArray(history) ? history.length - 1 : -1); i >= 0; i -= 1) {
    const step = history[i];
    if (step.x !== position.x || step.y !== position.y) {
      previous = step;
      break;
    }
  }

  const candidates = directions
    .map((move) => {
      if (!canEnter(move)) {
        return null;
      }

      const nx = position.x + move.dx;
      const ny = position.y + move.dy;
      const key = `${nx},${ny}`;
      const seenAt = lastSeen.get(key);

      const openness = directions.reduce((count, branch) => {
        const bx = nx + branch.dx;
        const by = ny + branch.dy;
        const row = Array.isArray(grid) ? grid[by] : undefined;
        return count + (row?.[bx] === 0 ? 1 : 0);
      }, 0);

      const reversePenalty = previous
        ? (previous.x === nx && previous.y === ny ? 3 : 0)
        : 0;

      const novelty = visited.has(key) ? 0 : 3;
      const recentPenalty = seenAt === undefined
        ? 0
        : (100 - seenAt) / 100;

      const score = (novelty * 9) + openness - reversePenalty - recentPenalty;
      return { move, score, openness };
    })
    .filter(Boolean)
    .sort((a, b) => (b.score - a.score) || (b.openness - a.openness) || a.move.dy - b.move.dy || a.move.dx - b.move.dx);

  if (!candidates.length) {
    return { dx: 0, dy: 0 };
  }

  return candidates[0].move;
}
