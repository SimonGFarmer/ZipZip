vec4 tileEffect(TileContext tile) {
  vec2 uv = tile.uv * 2.0 - 1.0;
  vec4 A = tile.stateA;
  vec4 B = tile.stateB;
  float m = tile.morph;
  float t = tile.time + 0.17 * tile.phase;
  float focus = exp(-length(tile.gridUv - tile.pointer) * 8.5);

  float seedA = tile.seed * 6.283185307179586 + 2.0 * A.z;
  float spin = sin(t * 0.45 + seedA) * 0.95 + m * 1.55;
  float cs = cos(spin);
  float sn = sin(spin);
  mat2 rot = mat2(cs, -sn, sn, cs);

  vec2 p = rot * uv;
  p += 0.08 * vec2(
    sin(p.y * 3.4 + t * 0.9 + B.x * 6.2831853),
    cos(p.x * 3.8 - t * 0.7 + B.y * 6.2831853)
  ) * (0.35 + 0.55 * A.w);

  float a = atan(p.y, p.x);
  float r = length(p);
  float ringWave = sin(a * 6.0 + t * 1.2 + B.z * 6.2831853);
  float ringRadius = 0.44 + 0.06 * ringWave + 0.05 * focus + 0.03 * sin(seedA + t * 0.2);
  float shell = abs(r - ringRadius);
  float shellMask = 1.0 - smoothstep(0.0, 0.028 + 0.008 * tile.wave, shell);

  vec2 seedOrbit = vec2(cos(t * 0.6 + seedA), sin(t * 0.57 - seedA * 0.7)) * (0.16 + 0.04 * A.x);
  float coreDist = length(p - seedOrbit);
  float core = 1.0 - smoothstep(0.0, 0.16 + 0.05 * B.x, coreDist);

  float petals = 0.0;
  float petalCount = 5.0 + floor(B.w * 5.0);
  for (int i = 0; i < 7; i++) {
    float k = (float(i) + 0.5) / 7.0 * 6.2831853 + A.w * 6.2831853;
    vec2 dir = vec2(cos(k + t * 0.55), sin(k + t * 0.55));
    float s = dot(p, dir);
    float n = abs(dot(p, vec2(-dir.y, dir.x)));
    float braid = abs(0.24 * sin((s + 0.2 * i) * 8.5 + t * 1.8 + m * 3.0) + 0.06 * focus) + 0.012;
    float thread = exp(-abs(n - braid) * 140.0) * exp(-abs(s - 0.2 * i) * 0.9);
    float slot = 1.0 - smoothstep(0.0, (0.014 + 0.004 * tile.wave), abs(s - 0.2));
    petals += thread * slot * mix(0.4, 1.0, fract(k));
  }
  float petalMask = clamp(petals, 0.0, 1.0);

  float seam = mod((a + t * 0.35 + seedA * 0.18) * petalCount, 6.2831853) - 3.14159265 / petalCount;
  seam = abs(seam);
  float seamMask = 1.0 - smoothstep(0.0, 0.11, abs(seam - 0.11));

  float occupancy = max(core, max(shellMask, max(petalMask, seamMask * 0.75)));
  occupancy *= 1.0 + 0.25 * sin(t * 1.4 + A.x * 6.2831853);
  occupancy = clamp(occupancy, 0.0, 1.0);

  float height = occupancy * (0.35 + 0.45 * core) + 0.2 * shellMask + 0.12 * petalMask;
  vec2 g = vec2(dFdx(height), dFdy(height)) * u_tileSize;
  vec3 normal = normalize(vec3(-g, 1.0));

  vec3 lightDir = normalize(vec3(0.32 + 0.2 * sin(t * 0.19 + A.y * 6.2831853), 0.64 + 0.16 * cos(t * 0.17 + B.y * 6.2831853), 0.98));
  float diffuse = 0.38 + 0.62 * clamp(dot(normal, lightDir), 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(clamp(dot(normal, halfVec), 0.0, 1.0), 24.0);

  vec3 ground = mix(vec3(0.07, 0.04, 0.09), vec3(0.13, 0.19, 0.24), m);
  vec3 coral = mix(vec3(1.00, 0.38, 0.28), vec3(1.00, 0.72, 0.28), 0.5 + 0.5 * sin(t * 0.9 + B.x * 6.2831853));
  vec3 mint = mix(vec3(0.22, 0.84, 0.87), vec3(0.36, 1.00, 0.78), 0.5 + 0.5 * cos(t * 0.8 + A.w * 2.0));

  vec3 color = mix(ground, coral, shellMask * 0.75);
  color = mix(color, mint, core * 0.85);
  color += 0.18 * coral * smoothstep(0.0, 1.0, petalMask);
  color += 0.22 * vec3(0.99, 0.95, 1.00) * clamp(petalMask, 0.0, 1.0);
  color *= diffuse;
  color += spec * vec3(1.0, 0.95, 0.74) * (0.16 + 0.24 * focus);

  float contour = shellMask * 0.9 + seamMask * 0.35 + petalMask * 0.55 + core * 0.5;
  float alpha = clamp(contour, 0.0, 1.0);
  alpha += 0.1 * exp(-shell * 12.0);
  alpha += 0.05 * focus;

  return vec4(clamp(color, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
}
