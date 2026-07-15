# Procedural Maze Policy

This deliberately nonvisual scenario targets only the pure `chooseMove(position, grid, history)` function in `policy.js`. `fixtures.js` and `harness.mjs` are a fixed, non-mutated contract harness. Cells use `0` for open and `1` for blocked. The function must return exactly `{ dx, dy }`, move at most one orthogonal cell, remain on an open cell, and never mutate its inputs; `{ dx: 0, dy: 0 }` is valid when sealed.

Exact command:

```text
/zipzip scenario-lab/procedural-maze-policy/policy.js#chooseMove — Explore meaningfully different procedural maze movement strategies. Preserve the pure chooseMove(position, grid, history) signature, return exactly an integer { dx, dy } orthogonal step or { dx: 0, dy: 0 } when sealed, stay on open cells, and never mutate inputs. Return one complete function replacement. --count 4
```

Run the fixed base harness with `node scenario-lab/procedural-maze-policy/harness.mjs`.
