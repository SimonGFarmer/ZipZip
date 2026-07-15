export const fixtures = [
  {
    name: "open cross",
    position: { x: 2, y: 2 },
    grid: [[1,1,1,1,1],[1,1,0,1,1],[1,0,0,0,1],[1,1,0,1,1],[1,1,1,1,1]],
    history: [{ x: 2, y: 1 }]
  },
  {
    name: "single exit",
    position: { x: 1, y: 1 },
    grid: [[1,1,1,1],[1,0,0,1],[1,1,1,1]],
    history: [{ x: 1, y: 1 }]
  },
  {
    name: "sealed cell",
    position: { x: 1, y: 1 },
    grid: [[1,1,1],[1,0,1],[1,1,1]],
    history: []
  }
];
