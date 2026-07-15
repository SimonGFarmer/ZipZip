import { strict as assert } from "node:assert";
import { chooseMove } from "./policy.js";
import { fixtures } from "./fixtures.js";

for (const fixture of fixtures) {
  const before = JSON.stringify(fixture);
  const move = chooseMove(fixture.position, fixture.grid, fixture.history);
  assert.deepEqual(Object.keys(move).sort(), ["dx", "dy"]);
  assert(Number.isInteger(move.dx) && Number.isInteger(move.dy));
  assert(Math.abs(move.dx) + Math.abs(move.dy) <= 1);
  const row = fixture.grid[fixture.position.y + move.dy];
  const destination = row?.[fixture.position.x + move.dx];
  assert(destination === 0, `${fixture.name}: move must stay on an open cell`);
  assert.equal(JSON.stringify(fixture), before, `${fixture.name}: inputs must not be mutated`);
  console.log(`${fixture.name}: ${JSON.stringify(move)}`);
}
