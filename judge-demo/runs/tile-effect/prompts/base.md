# ZipZip creative brief

## Request

Create a complete tileEffect replacement where the square tiles are fully colored solid surfaces, not sparse outlines or mostly transparent shapes, and each tile has a distinct, highly legible graphical transition or flipping effect as tile.morph and tile.wave move between states. Make the transition feel authored and visually consequential while preserving the exact function signature and host contract.

## Target

- Source: shaders/hero.frag.glsl
- Granularity: one complete replacement for the symbol or region named tileEffect
- Output extension: .glsl

## Host context

GLSL ES 3.00 fragment-shader function. Accessible host symbols are TileContext fields uv, id, gridUv, pointer, time, seed, stateA, stateB, phase, wave, and morph; helpers saturate, hash21, tileState, smootherStep, rotate2d, sdCircle, sdRoundBox, sdDiamond, softMin, fillMask, and strokeMask; uniforms u_resolution, u_pointer, u_time, u_tileSize, u_speed, u_direction, u_waveWidth, u_intensity, and u_debug. Return finite non-negative linear RGB and straight alpha. Keep vec4 tileEffect(TileContext tile) unchanged and output only that complete function.

## Shared contract

Create a distinctive, fully authored variation that answers the request. Preserve the target's apparent host-facing contract and use only context that is actually provided. Do not modify the project source. Do not describe your process. Do not add Markdown fences or commentary to the artifact.

