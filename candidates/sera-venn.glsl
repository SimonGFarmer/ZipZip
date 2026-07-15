vec4 tileEffect(TileContext tile) {
  vec2 uv = tile.uv * 2.0 - 1.0;
  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;

  float t = tile.time * 0.68 + tile.seed * 7.11;
  float focus = exp(-length(tile.gridUv - tile.pointer) * 7.5);

  float mainAngle = mix(-1.25, 1.25, stateA.x) + 0.23 * sin(t + tile.phase * TAU) + 0.06 * focus;
  float cutAngle = mix(-0.45, 0.45, stateB.w) - 0.16 * sin(t * 0.9 + stateA.y * TAU);

  vec2 a = rotate2d(mainAngle) * uv;
  vec2 b = rotate2d(cutAngle) * uv;

  float towerW = 0.16 + 0.06 * stateA.z;
  float towerH = 0.61 + 0.10 * stateB.y;
  vec2 ta = abs(a - vec2(0.0, -0.05 + 0.04 * stateA.w)) - vec2(towerW, towerH);
  float tower = length(max(ta, vec2(0.0))) + min(max(ta.x, ta.y), 0.0);

  float notchW = 0.038 + 0.028 * stateB.x;
  float notchH = 0.31 + 0.10 * tile.wave + 0.08 * stateA.y;
  vec2 tb = abs(a) - vec2(notchW, notchH);
  float notch = length(max(tb, vec2(0.0))) + min(max(tb.x, tb.y), 0.0);
  float towerCarved = max(tower, -(notch - 0.015));

  float wingY = -0.08 + 0.07 * sin(t * 0.5 + stateA.w * TAU);
  float wingW = 0.032 + 0.012 * stateB.z;
  float wingH = 0.23 + 0.09 * mix(0.2, 1.0, tile.morph);
  float xSpan = 0.46 + 0.10 * abs(stateA.y - 0.5) * 1.6;

  vec2 wr = abs(vec2(b.x - xSpan, b.y - wingY)) - vec2(wingW, wingH);
  vec2 wl = abs(vec2(b.x + xSpan, b.y - wingY)) - vec2(wingW, wingH);
  float wingR = length(max(wr, vec2(0.0))) + min(max(wr.x, wr.y), 0.0);
  float wingL = length(max(wl, vec2(0.0))) + min(max(wl.x, wl.y), 0.0);
  float wings = min(wingR, wingL);

  float cap = 0.015 + 0.02 * stateB.x;
  float capW = 0.38 + 0.14 * stateA.z;
  vec2 tc = abs(a - vec2(0.0, 0.66)) - vec2(capW, cap);
  float capShape = length(max(tc, vec2(0.0))) + min(max(tc.x, tc.y), 0.0);

  float ribbonAngle = mainAngle + 0.35 + 0.22 * stateA.y;
  vec2 d = rotate2d(ribbonAngle) * (uv + vec2(0.0, 0.22));
  float ribbonCenter = 0.165 * sin(t * 0.95 + uv.x * 5.4 + stateB.z * TAU);
  float ribbon = abs(dot(d, vec2(0.94, -0.34)) - ribbonCenter) - (0.022 + 0.006 * stateA.x);

  float shell = min(towerCarved, min(wings, min(capShape, ribbon)));

  float body = fillMask(shell);
  float shellEdge = strokeMask(shell, 0.018 + 0.006 * tile.wave);
  float seam = strokeMask(wings, 0.013);
  float groove = 1.0 - smoothstep(0.0, 0.012, abs(ribbon));
  float seamGlow = groove * body;

  float depth = 1.0 - smoothstep(-0.05, 0.45, shell);
  vec2 grad = vec2(dFdx(depth), dFdy(depth)) * u_tileSize;
  vec3 n = normalize(vec3(-grad.x * 1.4, -grad.y * 1.4, 1.0));

  vec3 light = normalize(vec3(
    0.16 + 0.15 * sin(t * 0.28 + stateB.y * TAU),
    0.50 + 0.10 * cos(t * 0.21 + stateA.w * TAU),
    0.91
  ));
  float lambert = 0.18 + 0.82 * clamp(dot(n, light), 0.0, 1.0);
  float gloss = pow(clamp(dot(normalize(vec3(0.0, 0.0, 1.0) + n), light), 36.0) * body;

  vec3 ink = mix(vec3(0.03, 0.05, 0.08), vec3(0.12, 0.17, 0.25), stateA.x);
  vec3 steel = mix(vec3(0.15, 0.21, 0.28), vec3(0.33, 0.41, 0.53), stateA.z);
  vec3 gold = mix(vec3(0.86, 0.64, 0.20), vec3(0.96, 0.78, 0.38), stateB.z);
  vec3 ice = vec3(0.90, 0.93, 0.95);

  float cadence = 0.5 + 0.5 * sin(uv.x * 8.0 + uv.y * 12.0 + t * 1.6 + stateB.x * TAU);
  vec3 shellTone = mix(steel, ink, 0.66);
  vec3 accent = mix(gold, ice, focus * 0.6 + 0.2 * cadence);

  vec3 color = shellTone * lambert;
  color = mix(color, accent, seam * 0.45 + seamGlow * 0.35);
  color += vec3(0.04, 0.06, 0.10) * shellEdge;
  color += vec3(0.95, 0.80, 0.45) * seamGlow * (0.35 + 0.35 * focus);
  color += vec3(0.85, 0.94, 1.0) * gloss * (0.16 + 0.20 * tile.wave);

  float alpha = body * mix(0.42, 0.90, tile.morph) + shellEdge * 0.26 + seam * 0.12 + groove * 0.10 + focus * 0.05;
  alpha += 0.06 * clamp(tile.wave, 0.0, 1.0) * seamGlow;
  alpha = clamp(alpha, 0.0, 1.0);

  return vec4(clamp(color, vec3(0.0), vec3(1.0)), alpha);
}
