// ZIPZIP_TARGET_START: chooseMove
export function chooseMove(position, grid, history) {
  const directions = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 }
  ];
  const canEnter = ({ dx, dy }) => {
    const row = grid[position.y + dy];
    return Array.isArray(row) && row[position.x + dx] === 0;
  };
  const visited = new Set(history.map(({ x, y }) => `${x},${y}`));
  return directions.find((move) => canEnter(move) && !visited.has(`${position.x + move.dx},${position.y + move.dy}`))
    ?? directions.find(canEnter)
    ?? { dx: 0, dy: 0 };
}
// ZIPZIP_TARGET_END: chooseMove
