vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 fromState = tile.stateA;
  vec4 toState = tile.stateB;

  float morph = saturate(tile.morph);
  float wave = saturate(tile.wave);

  float jitter = (tile.seed - 0.5) * 0.34;
  float settled = (fromState.x - 0.5) * 0.55;
  p = rotate2d(settled + jitter * 0.10) * p;

  float flipDir = step(0.5, fromState.w) * 2.0 - 1.0;
  float flipAngle = morph * PI;
  float frontWeight = 0.5 + 0.5 * cos(flipAngle);
  float backWeight = 1.0 - frontWeight;

  float squeeze = mix(0.04, 1.0, pow(abs(cos(flipAngle)), 0.86));
  float hinge = sin(flipAngle) * flipDir;
  vec2 fp = p;
  fp.x = fp.x * squeeze + hinge * 0.24 * (1.0 - p.y * p.y);
  fp.y += hinge * 0.08 * (1.0 - 0.55 * p.x * p.x);

  float corner = mix(0.10, 0.21, fromState.z);
  vec2 half = mix(vec2(0.90, 0.92), vec2(0.78, 0.84), wave);
  float plateSdf = sdRoundBox(fp, half, corner);
  float plateMask = fillMask(plateSdf);

  vec2 markUv = rotate2d((fromState.y - 0.5) * 1.3 + jitter * 0.18) * fp;
  float frontMark = fillMask(sdCircle(markUv - vec2(0.0, 0.10), 0.20 + 0.06 * fromState.x));
  float backMark = fillMask(sdDiamond(markUv * vec2(1.0, 1.15), 0.25 + 0.10 * toState.x));
  float glyph = mix(frontMark, backMark, backWeight);

  vec2 stripeUv = rotate2d((0.9 * flipDir + 0.6 * fromState.y) + morph) * fp;
  float stripeSignal = 0.5 + 0.5 * sin(stripeUv.x * 12.0 + stripeUv.y * 5.4 + wave * 10.0 + tile.seed * TAU);
  float stripe = 1.0 - smoothstep(0.52, 0.58, abs(stripeSignal - 0.5 + 0.24 * (toState.y - 0.5)));

  float seam = sdRoundBox(fp + vec2(hinge * 0.55, 0.0), vec2(0.015, 0.62), 0.01);
  float seamGlow = strokeMask(seam, 0.018);

  vec3 frontPalette = 0.16 + 0.80 * vec3(
    0.5 + 0.5 * sin(fromState.x * TAU + 0.1),
    0.5 + 0.5 * sin(fromState.y * TAU + 2.1),
    0.5 + 0.5 * sin(fromState.z * TAU + 4.2)
  );
  vec3 backPalette = 0.16 + 0.80 * vec3(
    0.5 + 0.5 * sin(toState.x * TAU + 1.4),
    0.5 + 0.5 * sin(toState.y * TAU + 3.3),
    0.5 + 0.5 * sin(toState.z * TAU + 5.0)
  );

  vec3 panelColor = mix(frontPalette, backPalette, backWeight);
  vec3 markColor = mix(vec3(0.98, 0.93, 0.24), vec3(0.16, 0.98, 1.00), toState.w);
  markColor = mix(markColor, vec3(1.00, 0.24, 0.20), backWeight);

  float surface = 0.14 + 0.32 * glyph + 0.22 * stripe + 0.20 * seamGlow;
  vec2 grad = vec2(dFdx(surface), dFdy(surface));
  vec3 normal = normalize(vec3(-grad * 2.6, 1.0));

  vec3 lightDir = normalize(vec3(-0.28 * flipDir, 0.62, 1.07));
  float luminance = saturate(dot(normal, lightDir));
  vec3 view = vec3(0.0, 0.0, 1.0);
  float spec = pow(max(dot(normal, normalize(lightDir + view)), 0.0), 54.0);

  vec3 color = panelColor * (0.45 + 1.15 * luminance);
  color = mix(color * 0.82, markColor, glyph);
  color += vec3(0.88, 0.98, 1.00) * spec * (0.18 + 0.82 * frontWeight);
  color += vec3(1.00, 0.55, 0.20) * seamGlow * 0.38;
  color += vec3(0.12, 0.18, 0.24) * stripe * 0.45 * (1.0 - wave);

  float pointer = exp(-length(tile.gridUv - tile.pointer) * 7.0);
  color += vec3(0.20, 0.70, 1.00) * pointer * 0.14;

  float edge = strokeMask(plateSdf, mix(0.022, 0.038, wave));
  float transitionFresnel = 1.0 + wave * 0.2;
  color = mix(color, vec3(1.0), edge * 0.10);

  float alpha = plateMask;
  alpha += edge * 0.20;
  alpha += seamGlow * (0.45 + wave * 0.3);
  alpha = saturate(alpha * transitionFresnel);

  return vec4(max(color, vec3(0.0)), alpha);
}
