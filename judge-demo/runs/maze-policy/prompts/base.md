# ZipZip creative brief

## Request

Explore meaningfully different procedural maze movement strategies. Preserve the pure chooseMove(position, grid, history) signature, return exactly an integer { dx, dy } orthogonal step or { dx: 0, dy: 0 } when sealed, stay on open cells, and never mutate inputs. Return one complete function replacement.

## Target

- Source: scenario-lab/procedural-maze-policy/policy.js
- Granularity: one complete replacement for the symbol or region named chooseMove
- Output extension: .js

## Host context

Only the exported chooseMove function is the mutation target. Cells use 0 for open and 1 for blocked. The fixed non-mutated harness checks the exact { dx, dy } return shape, integer orthogonal steps, passable destinations, and input immutability.

## Shared contract

Create a distinctive, fully authored variation that answers the request. Preserve the target's apparent host-facing contract and use only context that is actually provided. Do not modify the project source. Do not describe your process. Do not add Markdown fences or commentary to the artifact.

