vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;

  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;
  vec4 state = mix(stateA, stateB, tile.morph);

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerGlow = exp(-pointerDistance * 5.5);

  float flipAngle = tile.morph * PI;
  float facing = cos(flipAngle);
  float side = abs(facing);
  float facingBlend = smoothstep(-0.24, 0.24, facing);
  float widthScale = mix(0.14, 1.0, side);
  float foldGlow = exp(-((1.0 - side) * 5.1));

  float turn = (stateB.x - 0.5) * 1.35 + tile.seed * 0.9 + 0.25 * tile.wave;
  vec2 q = rotate2d(turn) * p;
  float sideSign = sign(q.x + 0.0001);
  q.x *= widthScale;
  q.x += (1.0 - widthScale) * 0.12 * sideSign;

  float tileSdf = sdRoundBox(q, vec2(0.985), 0.045);
  float body = fillMask(tileSdf);

  float panelSdf = sdRoundBox(q, vec2(0.80 - 0.19 * (1.0 - side), 0.80), 0.032);
  float panel = fillMask(panelSdf);

  float rim = strokeMask(tileSdf, mix(0.008, 0.028, tile.wave));
  float flipRidge = strokeMask(sdRoundBox(q, vec2(0.95), 0.045), mix(0.003, 0.010, tile.wave));

  vec2 weaveUv = rotate2d(state.z * TAU + tile.seed) * q;
  float weaveA = sin(weaveUv.x * 26.0 + tile.time * 1.45 + state.x * TAU);
  float weaveB = sin(weaveUv.y * 19.0 - tile.time * 1.10 + state.y * TAU);
  float weave = 0.5 + 0.5 * weaveA * weaveB;
  float weaveMask = panel * (1.0 - smoothstep(0.18, 0.82, abs(weave - 0.5)));

  vec2 diamondUv = rotate2d(state.y * TAU + 0.3) * q;
  float diamondSdf = sdDiamond(diamondUv * vec2(1.2, 1.0), mix(0.20, 0.53, state.w));
  float diamond = fillMask(diamondSdf);

  vec3 front = vec3(
    0.15 + 0.78 * stateA.x,
    0.13 + 0.64 * stateA.y,
    0.28 + 0.55 * stateA.z
  );
  vec3 back = vec3(
    0.22 + 0.55 * stateB.x,
    0.10 + 0.70 * stateB.y,
    0.34 + 0.52 * stateB.z
  );

  vec3 base = mix(back, front, facingBlend);
  vec3 stateShift = mix(vec3(0.19, 0.37, 0.52), vec3(0.66, 0.55, 0.28), tile.seed);
  base = mix(base, base * stateShift, 0.35);

  vec2 sdfGrad = vec2(dFdx(panelSdf), dFdy(panelSdf));
  vec3 normal = normalize(vec3(-sdfGrad * u_tileSize * 0.8, 1.0));
  vec3 lightDir = normalize(vec3(0.18, 0.54, 0.82));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);

  float diffuse = 0.32 + 0.68 * max(dot(normal, lightDir), 0.0);
  float spec = pow(max(dot(reflect(-lightDir, normal), viewDir), 0.0), 32.0);

  vec3 color = base * diffuse;
  color = mix(color, color * vec3(0.18, 0.24, 0.30), 0.18 + 0.25 * tile.wave);

  color += vec3(0.62, 0.84, 1.00) * spec * (0.14 + 0.26 * tile.wave);
  color += vec3(0.24, 0.18, 0.12) * rim;
  color += vec3(0.08, 0.12, 0.16) * flipRidge * (1.0 + tile.wave * 2.2);
  color += vec3(0.20, 0.30, 0.45) * weaveMask * tile.wave * (0.35 + 0.65 * weave);
  color = mix(color, color + vec3(0.08, 0.14, 0.22) * diamond * side, 0.42);

  float transitionWash = (1.0 - side) * tile.wave;
  color = mix(color, color + vec3(0.12, 0.20, 0.18) * (1.0 - smoothstep(0.0, 0.6, transitionWash)), transitionWash);

  color += panel * (0.16 + 0.20 * tile.wave + 0.14 * pointerGlow) * stateShift * (0.18 + 0.18 * state.z);
  color += vec3(0.40, 0.62, 0.58) * foldGlow * 0.22 * tile.wave * (0.5 + 0.5 * weave);
  color += vec3(0.90, 0.98, 0.99) * pointerGlow * smoothstep(0.42, 0.0, pointerDistance);

  float edgeDark = 1.0 - rim * 0.2;
  color *= edgeDark;

  color = max(color, 0.0);
  float alpha = body;
  alpha *= (0.90 + 0.08 * side + 0.03 * tile.wave + 0.02 * pointerGlow);
  alpha += panel * 0.06;
  alpha += flipRidge * 0.10;
  alpha = saturate(alpha);

  return vec4(max(color, vec3(0.0)), alpha);
}
