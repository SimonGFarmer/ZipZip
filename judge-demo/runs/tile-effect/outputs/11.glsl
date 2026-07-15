vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  float m = tile.morph;
  float w = tile.wave;
  float ph = tile.phase;

  vec4 a = tile.stateA;
  vec4 b = tile.stateB;

  float pointerPull = exp(-length(tile.gridUv - tile.pointer) * 6.0);

  float flipAngle = m * 3.1415927;
  float fc = cos(flipAngle);
  float fs = sin(flipAngle);
  float collapse = 0.12 + 0.88 * abs(fc);

  vec2 q = p;
  q.x *= collapse;
  q.y += fs * 0.28 * p.x;
  q = rotate2d(fs * 0.22) * q;
  q.x *= mix(1.0, -1.0, step(fc, 0.0));

  float radius = mix(0.05, 0.08, a.w);
  float tileSdf = sdRoundBox(q, vec2(0.98), radius);
  float tileBody = fillMask(tileSdf);

  float panelSdf = sdRoundBox(
    q,
    vec2(0.72, 0.72) + 0.06 * (vec2(a.xy) - 0.5),
    max(0.012, 0.028 * (0.5 + a.w))
  );
  float panel = fillMask(panelSdf);

  vec2 seamPlane = rotate2d(mix(-0.55, 0.55, a.z) + ph * 0.75) * p;
  float seamPos = mix(-1.45, 1.45, m);
  float seamWidth = mix(0.014, 0.16, w) * (0.55 + 0.45 * b.y);
  float seamBlend = 1.0 - smoothstep(seamPos - seamWidth, seamPos + seamWidth, seamPlane.x);
  float transitionBand = saturate(1.0 - abs(seamPlane.x - seamPos) / (seamWidth + 0.0001));

  vec3 frontTint = mix(
    vec3(0.06, 0.08, 0.12),
    vec3(0.36, 0.62, 0.90),
    vec3(0.28 + 0.72 * a.x, 0.22 + 0.70 * a.y, 0.14 + 0.58 * a.z)
  );
  vec3 backTint = mix(
    vec3(0.09, 0.08, 0.05),
    vec3(0.92, 0.80, 0.26),
    vec3(0.34 + 0.52 * b.x, 0.30 + 0.56 * b.y, 0.20 + 0.62 * b.z)
  );
  vec3 base = mix(frontTint, backTint, seamBlend);
  base *= mix(0.80, 1.08, panel);

  vec3 surface = mix(base * (0.94 + 0.18 * a.w), base * 0.80, panel * (1.0 - w));

  float panelLinesAngle = mix(0.0, 1.57, a.w + a.z * 0.5);
  vec2 stripesP = rotate2d(panelLinesAngle) * p * (3.0 + 4.0 * a.y);
  float stripeField = abs(sin(stripesP.y + (a.x - a.y) * 6.2831853));
  float stripes = 1.0 - smoothstep(0.78, 0.94, stripeField);
  surface += stripes * 0.06 * vec3(1.0, 0.92, 0.70);

  float edge = strokeMask(tileSdf, 0.024) * 0.28;
  vec3 edgeTint = mix(vec3(1.0, 0.98, 0.82), vec3(0.06, 0.24, 0.52), fc * 0.5 + 0.5);
  surface = mix(surface, edgeTint, edge);

  vec2 terrain = vec2(dFdx(tileSdf), dFdy(tileSdf)) * u_tileSize * 0.4;
  vec3 n = normalize(vec3(-terrain, 1.0));
  vec3 flipN = normalize(vec3(fs * 0.62, 0.0, max(abs(fc), 0.08)));
  n = normalize(mix(n, flipN, 0.72));

  vec3 light = normalize(vec3(-0.28, 0.42, 0.86));
  float diffuse = 0.42 + 0.58 * saturate(dot(n, light));
  float spec = pow(max(dot(n, normalize(light + vec3(0.0, 0.0, 1.0)), 0.0), 20.0 + 24.0 * w);
  float wrap = 0.24 + 0.76 * saturate(0.30 - dot(p, p));

  float flipHighlight = smoothstep(0.0, 0.55, w) * saturate(abs(fc));
  surface *= mix(0.86, 1.14, w) * diffuse;
  surface += 0.30 * vec3(1.0, 0.96, 0.84) * spec * (0.12 + (0.5 + 0.5 * fc) * 0.18);
  surface += 0.18 * vec3(0.22, 0.35, 0.55) * edge;
  surface += 0.24 * vec3(1.0, 0.65, 0.10) * transitionBand * w * (1.0 - seamBlend);
  surface += 0.12 * vec3(0.95, 1.0, 1.0) * flipHighlight * transitionBand;
  surface *= 1.0 + pointerPull * 0.18 * wrap;

  float alpha = saturate(
    tileBody * (0.84 + 0.10 * seamBlend + 0.10 * panel + 0.06 * w)
  );
  alpha *= 1.0 - 0.12 * w * (1.0 - tileBody);
  alpha = saturate(alpha);

  return vec4(max(surface, vec3(0.0)), alpha);
}
