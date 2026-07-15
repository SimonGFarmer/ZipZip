vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  float morph = tile.morph;
  float wave = tile.wave;
  float phase = tile.phase;

  float tileIdentity = hash21(tile.id + vec2(9.31, 2.17));
  float axisAngle = mix(0.0, TAU, tile.stateA.x) + (tileIdentity - 0.5) * 0.28;
  vec2 axis = vec2(cos(axisAngle), sin(axisAngle));
  vec2 axisPerp = vec2(-axis.y, axis.x);

  float localU = dot(p, axis);
  float localV = dot(p, axisPerp);

  float flip = mix(0.0, PI, morph);
  flip += (phase - 0.5) * 0.08 + (0.5 - wave) * 0.12 * sin(tile.time + tileIdentity * TAU);
  float cs = cos(flip);
  float sn = sin(flip);

  float depthScale = mix(0.10, 1.0, abs(cs));
  float hingeShift = sn * (1.0 - abs(cs)) * 0.22 * (0.55 + tileIdentity);
  vec2 folded = axis * (localU * depthScale + 0.08 * sn) + axisPerp * (localV + hingeShift + 0.03 * (0.5 - tileIdentity) * (1.0 - abs(cs)));

  float cornerRadius = mix(0.085, 0.015, morph);
  float plateSdf = sdRoundBox(folded, vec2(0.95), cornerRadius);
  float body = fillMask(plateSdf);
  float rim = strokeMask(plateSdf, mix(0.016, 0.030, wave));
  float seam = strokeMask(abs(localU), mix(0.008, 0.024, 1.0 - abs(cs))) * body;

  vec3 stateA = mix(vec3(0.16, 0.17, 0.19), vec3(0.90, 0.91, 0.94), tile.stateA.rgb);
  vec3 stateB = mix(vec3(0.15, 0.18, 0.24), vec3(0.92, 0.89, 0.84), tile.stateB.rgb);
  vec3 base = mix(stateB, stateA, smoothstep(-0.1, 0.1, cs));

  vec3 normal = normalize(vec3(-axisPerp * sn, cs));
  vec3 light = normalize(vec3(-0.34, 0.58, 0.74));
  vec3 view = vec3(0.0, 0.0, 1.0);
  float diffuse = 0.42 + 0.58 * max(dot(normal, light), 0.0);
  vec3 halfVector = normalize(light + view);
  float specular = pow(max(dot(normal, halfVector), 0.0), 52.0);

  float pointerAtten = exp(-length(tile.pointer - tile.gridUv) * 6.8);
  vec3 pointerInk = vec3(1.0, 0.98, 0.94) * pointerAtten * 0.18;

  vec3 color = base * diffuse;
  color += pointerInk * (0.75 + wave * 0.4);
  color += vec3(0.70, 0.74, 0.80) * rim * (0.20 + wave * 0.30);
  color += vec3(0.16, 0.14, 0.11) * seam * (0.70 + morph * 0.30);
  color += vec3(1.0) * specular * (0.12 + 0.30 * wave);
  color += vec3(0.08, 0.06, 0.05) * (1.0 - abs(cs)) * 0.22;

  float alpha = saturate(body + rim * 0.30 + seam * 0.20);
  return vec4(max(color, vec3(0.0)), alpha);
}
