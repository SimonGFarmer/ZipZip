vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  float t = saturate(tile.morph);
  float wave = saturate(tile.wave);

  vec4 state = mix(tile.stateA, tile.stateB, t);

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerTone = exp(-pointerDistance * 6.2);
  float ambientPulse = sin(tile.time * 0.28 + tile.seed * TAU) * 0.012;

  float hingeAngle = mix(-0.95, 0.95, state.x);
  vec2 hinge = vec2(cos(hingeAngle), sin(hingeAngle));
  vec2 hingePerp = vec2(-hinge.y, hinge.x);

  float flip = tile.morph * PI;
  float cosFlip = cos(flip);
  float sinFlip = sin(flip);

  float seam = mix(-0.22, 0.22, state.y);
  float along = dot(p, hinge);
  float across = dot(p, hingePerp);

  float foldedAlong = along - seam;
  float squeeze = mix(1.0, 0.16, wave);
  foldedAlong *= squeeze;
  foldedAlong += sinFlip * 0.26 * smoothstep(0.0, 0.58, wave) * (state.z - 0.5);

  vec2 warped = hinge * foldedAlong + hingePerp * across;

  float baseHalf = mix(0.91, 0.98, 0.32 + 0.18 * state.w);
  float roundCorner = mix(0.03, 0.10, state.y);
  float shape = sdRoundBox(warped + ambientPulse * hingePerp, vec2(baseHalf), roundCorner);

  float body = fillMask(shape);
  float inset = fillMask(sdRoundBox(warped + ambientPulse * hingePerp, vec2(baseHalf * 0.86), roundCorner * 0.65));
  float border = saturate(body - inset);

  float hingeBand = 1.0 - smoothstep(0.0, 0.018 + 0.05 * wave, abs(foldedAlong));
  float seamGlow = hingeBand * wave * 0.55 + hingeBand * 0.07;

  vec3 colorA = mix(
    vec3(0.28, 0.20, 0.15),
    vec3(0.62, 0.50, 0.38),
    vec3(state.x, state.y, state.z)
  );
  colorA = mix(colorA, vec3(0.46, 0.36, 0.29), tile.seed * 0.4);

  vec3 colorB = mix(
    vec3(0.30, 0.18, 0.12),
    vec3(0.64, 0.56, 0.46),
    vec3(state.y, state.z, state.x)
  );
  colorB = mix(colorB, vec3(0.56, 0.44, 0.34), (1.0 - tile.seed) * 0.35);

  float faceBlend = 0.5 - 0.5 * cosFlip;
  vec3 surfaceBase = mix(colorA, colorB, faceBlend);
  surfaceBase = mix(surfaceBase, mix(colorA, colorB, t), wave * 0.38);

  float weave = 0.5 + 0.5 * sin( (across * 18.0) + (tile.time * 0.6) + tile.seed * 5.1 );
  vec3 weaveTint = mix(vec3(0.96), vec3(0.82, 0.76, 0.68), smoothstep(0.08, 0.92, weave));
  surfaceBase *= mix(1.0, 0.94, wave);
  surfaceBase *= mix(1.0, 0.88, weaveTint.r);

  vec3 foldNormal = normalize(vec3(hinge * (sinFlip * 0.78), 1.0));
  vec3 n = normalize(vec3(-dFdx(shape), -dFdy(shape), 1.0) + vec3(0.0) + foldNormal * 0.26);

  vec3 lightDir = normalize(vec3(-0.36, 0.54, 0.76));
  float key = 0.25 + 0.75 * max(dot(n, lightDir), 0.0);
  float rim = pow(1.0 - max(dot(n, vec3(0.0, 0.0, 1.0)), 0.0), 3.0);
  vec3 specColor = vec3(0.84, 0.74, 0.66);
  vec3 halfVector = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, halfVector), 0.0), 40.0);

  vec3 color = surfaceBase * key;
  color += surfaceBase * 0.08 * (1.0 - abs(cosFlip));
  color += border * vec3(1.0, 0.92, 0.84) * 0.28;
  color += seamGlow * vec3(0.75, 0.63, 0.52);
  color += specColor * spec * 0.18 * (0.6 + 0.4 * wave);
  color += vec3(0.04, 0.03, 0.02) * rim * (0.5 + wave);
  color *= mix(0.95, 1.10, pointerTone);

  float alpha = saturate(body);
  alpha = saturate(alpha + border * 0.24 + seamGlow * 0.18);
  alpha *= mix(0.84, 1.0, t);

  return vec4(max(color, vec3(0.0)), alpha);
}
