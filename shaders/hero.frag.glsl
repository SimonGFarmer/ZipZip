#version 300 es

precision highp float;
precision highp int;

out vec4 fragColor;

uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_time;
uniform float u_tileSize;
uniform float u_speed;
uniform float u_direction;
uniform float u_waveWidth;
uniform float u_intensity;
uniform int u_debug;

const float PI = 3.141592653589793;
const float TAU = 6.283185307179586;

// Everything in TileContext is constructed by the stable harness. tileEffect
// may consume these values but must not redefine their meaning.
struct TileContext {
  vec2 uv;       // square-local coordinates, -1.0 to 1.0
  vec2 id;       // integer tile coordinate
  vec2 gridUv;   // tile center in normalized screen coordinates, 0.0 to 1.0
  vec2 pointer;  // normalized pointer position, 0.0 to 1.0
  float time;    // global seconds with a stable per-tile offset
  float seed;    // deterministic per-tile random value, 0.0 to 1.0
  vec4 stateA;   // stable procedural state before the traversal front
  vec4 stateB;   // stable procedural state after the traversal front
  float phase;   // repeating local traversal phase, 0.0 to 1.0
  float wave;    // transition-band envelope, 0.0 to 1.0
  float morph;   // eased interpolation from stateA to stateB, 0.0 to 1.0
};

// Stable utility library. Variants may compose these helpers from tileEffect,
// but ZipZip should not edit the helpers themselves.
float saturate(float value) {
  return clamp(value, 0.0, 1.0);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 tileState(vec2 tileId, float epoch) {
  vec2 key = tileId + vec2(epoch * 19.19, epoch * -7.73);
  return vec4(
    hash21(key + vec2(11.7, 3.1)),
    hash21(key + vec2(-5.3, 17.9)),
    hash21(key + vec2(29.1, -13.7)),
    hash21(key + vec2(-23.4, -9.2))
  );
}

float smootherStep(float value) {
  value = saturate(value);
  return value * value * value * (value * (value * 6.0 - 15.0) + 10.0);
}

mat2 rotate2d(float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, -s, s, c);
}

float sdCircle(vec2 p, float radius) {
  return length(p) - radius;
}

float sdRoundBox(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - radius;
}

float sdDiamond(vec2 p, float radius) {
  return (abs(p.x) + abs(p.y) - radius) * 0.70710678;
}

float softMin(float a, float b, float amount) {
  float h = saturate(0.5 + 0.5 * (b - a) / amount);
  return mix(b, a, h) - amount * h * (1.0 - h);
}

float fillMask(float sdf) {
  float aa = max(fwidth(sdf), 0.0008);
  return 1.0 - smoothstep(-aa, aa, sdf);
}

float strokeMask(float sdf, float width) {
  float aa = max(fwidth(sdf), 0.0008);
  return 1.0 - smoothstep(width - aa, width + aa, abs(sdf));
}

// ============================================================================
// ZIPZIP_TARGET_START: tileEffect
//
// MUTATION CONTRACT
// - Replace this function only. Keep its name and signature unchanged.
// - Own the tile-local geometry, material, lighting, color, and opacity here.
// - Return straight-alpha vec4(linear RGB, opacity), with finite values.
// - Use antialiasing (fillMask/strokeMask/fwidth) for hard boundaries.
// - Treat tile.uv, tile.id, and every TileContext field as read-only.
// - Do not sample textures or depend on uniforms beyond the declared harness.
// ============================================================================
vec4 tileEffect(TileContext tile) {
  // A small dark lens unfolds into a beveled, luminous tile as the traversal
  // passes. Geometry, surface response, and lighting all live in this body.
  vec2 p = tile.uv;
  vec4 state = mix(tile.stateA, tile.stateB, tile.morph);

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerInfluence = exp(-pointerDistance * 7.5);
  float idleDrift = sin(tile.time * 0.32 + tile.seed * TAU) * 0.035;
  float turn = (state.x - 0.5) * 0.64 + idleDrift + tile.wave * 0.11;
  p = rotate2d(turn) * p;

  // Geometry: each persistent state selects a lens/plate topology and its
  // proportions. The traversal interpolates parameters rather than pixels.
  float breathing = sin(tile.time * 0.8 + tile.seed * 11.0) * 0.018;
  float orb = sdCircle(p, mix(0.16, 0.37, state.y) + breathing);
  float tileRadius = mix(0.10, 0.29, state.w);
  vec2 tileExtent = vec2(
    mix(0.27, 0.68, state.y),
    mix(0.24, 0.61, state.z)
  );
  float plate = sdRoundBox(p, tileExtent, tileRadius);
  float topology = smoothstep(0.28, 0.72, state.x);
  float geometry = mix(orb, plate, topology);

  float seamAngle = mix(-0.82, 0.72, state.z) + tile.seed * 0.18;
  vec2 seamP = rotate2d(seamAngle) * p;
  float seam = abs(seamP.x + 0.08 * sin(seamP.y * 7.0 + tile.time))
    - mix(0.012, 0.046, tile.wave * (0.45 + state.w * 0.55));
  float seamGate = fillMask(geometry + 0.055);
  float seamCut = fillMask(seam) * seamGate;

  float body = fillMask(geometry);
  float rim = strokeMask(geometry, mix(0.018, 0.04, tile.wave));
  float innerGeometry = geometry + mix(0.07, 0.12, tile.morph);
  float innerRim = strokeMask(innerGeometry, 0.018) * body;

  // Turn the 2D distance field into a shallow height field. Screen derivatives
  // produce a stable pseudo-normal without requiring any harness-side lighting.
  float interiorDepth = 1.0 - smoothstep(-0.58, 0.04, geometry);
  float bevelHeight = body * (0.22 + 0.78 * interiorDepth);
  bevelHeight *= 1.0 - seamCut * 0.72;
  vec2 heightGradient = vec2(dFdx(bevelHeight), dFdy(bevelHeight));
  heightGradient *= u_tileSize * 0.62;
  vec3 normal = normalize(vec3(-heightGradient, 1.0));

  // Material and lighting: a cool ceramic/metal surface with a traveling light.
  vec3 viewDirection = vec3(0.0, 0.0, 1.0);
  vec3 lightDirection = normalize(vec3(
    -0.46 + 0.16 * sin(tile.time * 0.23),
    0.62 + 0.10 * cos(tile.time * 0.19),
    0.82
  ));
  float diffuse = 0.24 + 0.76 * max(dot(normal, lightDirection), 0.0);
  vec3 halfVector = normalize(lightDirection + viewDirection);
  float specular = pow(max(dot(normal, halfVector), 0.0), mix(38.0, 92.0, state.w));

  vec3 ink = vec3(0.008, 0.018, 0.021);
  vec3 mineral = vec3(0.045, 0.19, 0.17);
  vec3 mint = vec3(0.28, 0.92, 0.73);
  vec3 material = mix(ink, mineral, 0.25 + state.z * 0.62 + topology * 0.13);
  material = mix(material, mint, tile.wave * (0.16 + pointerInfluence * 0.17));

  float edgeEnergy = exp(-abs(geometry) * 17.0);
  float seamLight = seamCut * (0.32 + tile.wave * 0.68);
  vec3 color = material * diffuse * (0.72 + bevelHeight * 0.42);
  color += mint * (rim * (0.10 + tile.wave * 0.46));
  color += mint * innerRim * 0.08;
  color += mint * seamLight * 0.42;
  color += vec3(0.72, 1.0, 0.91) * specular * body * (0.14 + tile.wave * 0.48);
  color += mineral * edgeEnergy * 0.055;
  color *= 0.88 + pointerInfluence * 0.22;

  float opacity = body * mix(0.38, 0.82, topology);
  opacity += rim * (0.18 + tile.wave * 0.28);
  opacity += seamLight * 0.12;
  opacity += edgeEnergy * tile.wave * 0.06;
  opacity = saturate(opacity);

  return vec4(max(color, vec3(0.0)), opacity);
}
// ZIPZIP_TARGET_END: tileEffect
// ============================================================================

// Stable traversal and render pipeline. It turns pixels into TileContext,
// calls the replaceable target exactly once, and composites the result.
void main() {
  vec2 pixel = gl_FragCoord.xy;
  vec2 screenUv = pixel / u_resolution;
  vec2 centered = (pixel - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);

  float tileSize = max(u_tileSize, 8.0);
  vec2 gridPosition = pixel / tileSize;
  vec2 tileId = floor(gridPosition);
  vec2 cell = fract(gridPosition);
  vec2 localUv = cell * 2.0 - 1.0;
  vec2 gridCount = u_resolution / tileSize;
  vec2 gridUv = (tileId + 0.5) / gridCount;

  float seed = hash21(tileId + 17.0);
  vec2 direction = vec2(cos(u_direction), sin(u_direction));
  vec2 acrossDirection = vec2(-direction.y, direction.x);
  vec2 fieldPosition = gridUv - 0.5;
  float along = dot(fieldPosition, direction);
  float across = dot(fieldPosition, acrossDirection);

  // A coherent directional phase with low-frequency curl and restrained tile
  // jitter. This belongs to the harness so every tileEffect variation traverses
  // the field in exactly the same comparable way.
  float curl = sin(across * 8.0 + sin(gridUv.y * 5.5) * 0.8) * 0.045;
  curl += sin(gridUv.x * 5.0 - gridUv.y * 3.0) * 0.018;
  float jitter = (seed - 0.5) * 0.052;
  float travelOffset = along * 0.86 + curl + jitter;
  float rawPhase = u_time * u_speed - travelOffset;
  float epoch = floor(rawPhase);
  float wrappedEpoch = epoch - floor(epoch / 64.0) * 64.0;
  float phase = fract(rawPhase);

  // Each tile holds stateB after the front passes. On the next epoch, the old
  // stateB becomes stateA, so the wrap is continuous and free of visual pops.
  vec4 stateA = tileState(tileId, wrappedEpoch);
  vec4 stateB = tileState(tileId, mod(wrappedEpoch + 1.0, 64.0));
  float transitionSpan = clamp(u_waveWidth * 2.8, 0.16, 0.64);
  float morph = smootherStep(phase / transitionSpan);
  float wave = 4.0 * morph * (1.0 - morph);

  TileContext tile = TileContext(
    localUv,
    tileId,
    gridUv,
    u_pointer,
    u_time + seed * 2.7,
    seed,
    stateA,
    stateB,
    phase,
    wave,
    morph
  );

  vec4 tileSample = tileEffect(tile);
  bool invalidSample = any(isnan(tileSample.rgb))
    || any(isinf(tileSample.rgb))
    || isnan(tileSample.a)
    || isinf(tileSample.a);
  if (invalidSample) {
    tileSample = vec4(1.0, 0.02, 0.0, 1.0);
  }
  tileSample = vec4(
    max(tileSample.rgb, vec3(0.0)),
    saturate(tileSample.a)
  );

  // A restrained neutral canvas keeps the target readable without prescribing
  // its palette. The stable harness contributes atmosphere, grid, and vignette.
  vec3 background = vec3(0.0028, 0.0062, 0.0074);
  float radial = saturate(1.0 - length(centered * vec2(0.82, 1.06)));
  background += vec3(0.004, 0.012, 0.013) * radial;

  float pointerHalo = exp(-length(screenUv - u_pointer) * 5.4);
  background += vec3(0.006, 0.025, 0.023) * pointerHalo;

  float edgeDistance = min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y));
  float gridLine = 1.0 - smoothstep(0.0, 0.022, edgeDistance);
  background += vec3(0.012, 0.025, 0.024) * gridLine * 0.22;
  background += vec3(0.003, 0.013, 0.012) * wave * 0.45;

  float effectiveAlpha = saturate(tileSample.a * u_intensity);
  vec3 color = mix(background, tileSample.rgb, effectiveAlpha);

  float vignette = 1.0 - smoothstep(0.34, 1.06, length(centered * vec2(0.76, 0.93)));
  color *= mix(0.48, 1.0, vignette);

  float grain = hash21(pixel + floor(u_time * 12.0)) - 0.5;
  color += grain * 0.006;

  if (u_debug == 1) {
    vec3 idColor = 0.22 + 0.32 * cos(vec3(0.0, 2.1, 4.2) + seed * TAU);
    color = mix(idColor, vec3(0.92), gridLine * 0.72);
  } else if (u_debug == 2) {
    color = vec3(morph, wave, phase);
  } else if (u_debug == 3) {
    color = vec3(tileSample.a);
  }

  // The target works in linear space; conversion stays in the stable harness.
  color = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(color, 1.0);
}
