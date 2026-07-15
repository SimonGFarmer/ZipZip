vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  float morph = saturate(tile.morph);
  float wave = saturate(tile.wave);
  float t = tile.time;
  float seed = tile.seed;

  float pointerDistance = exp(-length(tile.gridUv - tile.pointer) * 7.5);
  float phasePulse = sin(tile.phase * TAU + seed * TAU);

  // Flip rig: tile.morph drives a theatrical fold and perspective squeeze.
  float flip = cos(morph * TAU);
  float facing = mix(0.5, 1.0, 0.5 + 0.5 * flip);
  float frontBlend = 0.5 + 0.5 * flip;
  float squeeze = mix(0.12, 1.0, abs(flip));
  float hinge = (seed > 0.5) ? 1.0 : -1.0;

  vec2 q = rotate2d((tile.stateA.z - 0.5) * 0.72 + 0.24 * phasePulse + 0.08 * sin(t * 0.8)) * p;
  q.x = q.x * squeeze + q.y * (1.0 - abs(flip)) * 0.34 * hinge;
  q.y += (1.0 - abs(flip)) * 0.07 * sin(t * 1.7 + seed * TAU);
  q.x += (1.0 - squeeze) * (0.32 * hinge + 0.22 * sin(phasePulse * 3.0)) * (0.6 + 0.8 * wave);

  vec2 tileHalf = vec2(0.985, mix(0.88, 0.99, abs(flip)));
  float roundR = mix(0.05, 0.11, tile.stateA.w);
  float sdf = sdRoundBox(q, tileHalf, roundR);

  float panel = fillMask(sdf);
  float edge = strokeMask(sdf, mix(0.007, 0.022, wave));

  // Mid-transition seam with dramatic stage line and sweeping reveal.
  vec2 seamUv = rotate2d(hinge * 0.88 + tile.stateB.y * 0.9 + 0.3 * phasePulse) * q;
  float seam = strokeMask(seamUv.x, mix(0.006, 0.024, 0.24 + 0.76 * (1.0 - abs(flip))));
  float sweepBase = mix(-0.72, 0.72, fract(seed + tile.stateB.z + 0.03 * t));
  float revealPos = sweepBase + (0.25 * (1.0 - 2.0 * morph)) * (0.8 + 0.6 * wave) + 0.14 * sin(t * 0.9 + seed * TAU);
  vec2 revealUv = rotate2d(0.6 + tile.stateA.x * 0.8) * q;
  float reveal = strokeMask(revealUv.x - revealPos, mix(0.004, 0.024, 0.3 + 0.7 * wave));

  // Strong, legible state-driven palette (stateA/stateB) with explicit flip event coloring.
  vec3 colorA = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 1.0, 2.0) + tile.stateA.xyz));
  vec3 colorB = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 1.0, 2.0) + tile.stateB.xyz + seed));
  vec3 stateColor = mix(colorA, colorB, morph);
  vec3 cardColor = mix(colorB, colorA, smoothstep(0.0, 1.0, frontBlend));
  vec3 coreColor = mix(stateColor, cardColor, 0.22 + 0.78 * wave);

  vec3 flashTone = vec3(1.0, 0.48, 0.96);
  float flipAccent = exp(-pow(morph - 0.5, 2.0) * 18.0);
  coreColor = mix(coreColor, flashTone, smoothstep(0.05, 0.62, wave) * flipAccent * 0.75);

  vec2 geom = vec2(dFdx(sdf), dFdy(sdf));
  vec3 normal = normalize(vec3(-geom * (1.1 + 1.4 * pointerDistance), 1.0));
  vec3 key = normalize(vec3(0.12 + 0.18 * sin(t * 0.63), 0.62, 1.0));
  float diffuse = max(dot(normal, key), 0.0);
  vec3 halfV = normalize(key + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(normal, halfV), 0.0), mix(24.0, 86.0, tile.stateA.x));

  vec3 color = coreColor * (0.24 + 0.78 * diffuse);
  color *= (0.58 + 0.42 * edge);
  color += flashTone * (seam * (0.30 + 0.70 * wave));
  color += vec3(0.80, 0.95, 1.0) * spec * (0.30 + 0.40 * wave + 0.25 * frontBlend);
  color += vec3(1.0, 0.55, 0.20) * reveal * (0.60 + 0.40 * wave);
  color += vec3(0.04, 0.03, 0.11) * edge * 1.0;
  color += vec3(0.10, 0.00, 0.35) * (flipAccent * wave);

  vec3 spotlight = vec3(0.90, 0.98, 1.0);
  color += spotlight * pow(1.0 - smoothstep(0.0, 0.95, abs(q.x - revealPos * 0.08)), 2.0) * 0.12 * wave * facing;
  color += vec3(0.85, 0.12, 0.92) * pointerDistance * 0.34;

  color = mix(vec3(0.006, 0.006, 0.018), color, facing + 0.35);
  color = max(color, vec3(0.0));
  color *= 0.78 + 0.22 * facing + 0.35 * pointerDistance;

  float alpha = panel;
  alpha += edge * 0.23;
  alpha += seam * 0.16;
  alpha += reveal * 0.10;
  alpha = saturate(alpha + 0.04 * wave);

  return vec4(color, alpha);
}
