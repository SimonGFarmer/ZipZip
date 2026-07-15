vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 state = mix(tile.stateA, tile.stateB, tile.morph);

  float m = saturate(tile.morph);
  float w = saturate(tile.wave);
  float t = tile.time + tile.seed * TAU;

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerPull = exp(-pointerDistance * 8.0);

  float orientation = (state.x - 0.5) * 1.6 + 0.2 * sin(t * 0.7 + state.y * TAU);
  mat2 orientMat = rotate2d(orientation + tile.seed * 0.08);
  p = orientMat * p;

  float flip = sin(m * PI);
  float fold = mix(1.0, 0.08, flip);
  vec2 q = p;
  q.x *= fold;
  q.y += flip * 0.12 * sin(q.x * 8.5 + state.z * TAU + t * 0.6);

  float boxRound = sdRoundBox(
    q,
    vec2(
      mix(0.74, 0.88, state.z),
      mix(0.58, 0.86, state.w)
    ),
    mix(0.03, 0.19, state.y)
  );
  float moon = sdCircle(q, mix(0.34, 0.72, state.w));
  float diamond = sdDiamond(rotate2d(state.y * PI * 0.5) * q, mix(0.22, 0.82, state.x));

  float topology = smoothstep(0.24, 0.56, state.x);
  float geomA = mix(boxRound, diamond, topology);
  float geom = mix(geomA, moon, smoothstep(0.68, 0.98, state.z));

  float frontSplit = smoothstep(-mix(0.02, 0.16, flip), mix(0.02, 0.16, flip), q.x);
  float seam = 1.0 - smoothstep(0.0, mix(0.002, 0.09, flip), abs(q.x));

  float body = fillMask(geom);
  float rim = strokeMask(geom, mix(0.020, 0.050, state.y));
  float core = fillMask(geom + mix(0.058, 0.114, m));

  vec2 grad = vec2(dFdx(geom), dFdy(geom));
  vec3 normal = normalize(vec3(-grad * u_tileSize * 0.62, 1.0));
  vec3 light = normalize(vec3(-0.34 + 0.22 * sin(t * 0.4), 0.78, 0.95));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  float diffuse = 0.42 + 0.58 * max(dot(normal, light), 0.0);
  vec3 halfV = normalize(light + viewDir);
  float specular = pow(max(dot(normal, halfV), 0.0), mix(18.0, 58.0, state.x));

  vec3 stateAColor = mix(
    vec3(0.10, 0.18, 0.38),
    vec3(0.06, 0.82, 0.86),
    state.w
  );
  stateAColor = mix(stateAColor, vec3(0.96, 0.58, 0.29), state.y);

  vec3 stateBColor = mix(
    vec3(0.72, 0.20, 0.80),
    vec3(0.14, 0.88, 0.76),
    state.z
  );
  stateBColor = mix(stateBColor, vec3(0.98, 0.90, 0.28), state.x);

  vec3 fillBase = mix(stateAColor, stateBColor, m);
  vec3 splitBase = mix(stateAColor, stateBColor, frontSplit);
  vec3 fillColor = mix(fillBase, splitBase, flip * m);

  float microPattern = 0.5 + 0.5 * sin((q.x + q.y) * 9.0 + t * 1.6 + state.z * TAU);
  microPattern = pow(saturate(microPattern), 2.8);

  vec3 color = fillColor * diffuse;
  color += vec3(0.02, 0.06, 0.10) * rim * 0.8;
  color += vec3(1.0, 0.86, 0.55) * (0.12 + 0.42 * flip) * seam;
  color += vec3(0.98, 1.0, 0.95) * specular * (0.30 + 0.70 * w) * body;
  color += vec3(0.96, 0.76, 0.46) * microPattern * 0.05 * core;
  color += vec3(0.02, 0.12, 0.18) * (1.0 - core) * 0.22;
  color += mix(vec3(0.0), vec3(0.98, 1.0, 0.88), pointerPull) * 0.10 * body;

  float edgeGlow = exp(-abs(geom) * 16.0);
  color += vec3(0.9, 0.97, 1.0) * edgeGlow * 0.13 * (0.30 + 0.70 * m);

  float alpha = saturate(body * (0.74 + 0.14 * w) + rim * 0.24 + seam * 0.26 + flip * 0.06);
  alpha = saturate(alpha + core * 0.15);

  return vec4(max(color, vec3(0.0)), alpha);
}
