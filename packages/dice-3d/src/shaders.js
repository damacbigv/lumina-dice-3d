/**
 * Studio PBR-inspired GLSL shaders for luxury dice rendering:
 * - Dual-lobe clearcoat specular + analytical studio softbox reflection map
 * - Seamless 3D procedural marble veining, stone matte grain, metallic anodizing,
 *   iridescent pearl sheen, and translucent crystal depth glow
 * - Dynamic grounded contact shadow + subtle landing ripple ring
 */

export const DICE_VERT = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUv;
attribute float aFaceFlag;
attribute vec3 aLocalPos;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying float vFaceFlag;
varying vec3 vLocalPos;

void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPos = world.xyz;
  // uModel has uniform scale, so mat3 transform preserves normal direction
  vWorldNormal = normalize(mat3(uModel) * aNormal);
  vUv = aUv;
  vFaceFlag = aFaceFlag;
  vLocalPos = aLocalPos;
  gl_Position = uProj * uView * world;
}
`;

export const DICE_FRAG = `
precision highp float;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying float vFaceFlag;
varying vec3 vLocalPos;

uniform sampler2D uAtlas;
uniform vec3 uColor;
uniform vec3 uTextColor;
uniform vec3 uCameraPos;
uniform int uFinish; // 0 glossy, 1 matte, 2 metallic, 3 marble, 4 pearl, 5 crystal
uniform float uTime;

// Compact 3D value noise for seamless marble & matte micro-grain
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

// Analytical studio softbox environment reflection (infinite sharpness!)
vec3 studioEnv(vec3 r, float roughness) {
  float up = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 sky = mix(vec3(0.11, 0.12, 0.15), vec3(0.60, 0.64, 0.70), pow(up, 1.1));

  // Main overhead warm key softbox
  vec3 box1Dir = normalize(vec3(0.45, 0.78, 0.55));
  float box1 = smoothstep(0.76 - roughness * 0.4, 0.96, dot(r, box1Dir));

  // Side cool strip light
  vec3 box2Dir = normalize(vec3(-0.82, 0.25, 0.50));
  float box2 = smoothstep(0.70 - roughness * 0.38, 0.94, dot(r, box2Dir));

  // Subtle rim horizon glow
  float rimStrip = smoothstep(0.82 - roughness * 0.3, 0.98, 1.0 - abs(r.y - 0.08));

  return sky + box1 * vec3(1.15, 1.09, 0.98) * (1.05 - roughness * 0.55)
             + box2 * vec3(0.55, 0.68, 0.85) * (0.95 - roughness * 0.45)
             + rimStrip * vec3(0.22, 0.23, 0.25);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  float NdotV = max(dot(N, V), 0.001);
  vec3 R = reflect(-V, N);

  vec4 mask = texture2D(uAtlas, vUv);
  float ink = vFaceFlag > 0.5 ? mask.r : 0.0;
  float aoCrevice = vFaceFlag > 0.5 ? mask.g : 0.0;
  float innerRim = vFaceFlag > 0.5 ? mask.b : 0.0;

  // Determine base body albedo & material parameters per finish
  vec3 baseColor = uColor;
  float roughness = 0.14;
  float metalness = 0.04;
  float clearcoat = 0.90;
  float rimGlow = 0.0;
  vec3 iridescent = vec3(0.0);

  if (uFinish == 1) {
    // Matte ceramic / velvet resin
    float grain = (noise3(vLocalPos * 26.0) - 0.5) * 0.045;
    baseColor = clamp(baseColor + grain, 0.0, 1.0);
    roughness = 0.62;
    metalness = 0.0;
    clearcoat = 0.08;
  } else if (uFinish == 2) {
    // Brushed anodized metallic
    float brush = (noise3(vec3(vLocalPos.x * 18.0, vLocalPos.y * 5.0, vLocalPos.z * 18.0)) - 0.5) * 0.05;
    baseColor = clamp(baseColor * (1.02 + brush), 0.0, 1.0);
    roughness = 0.22;
    metalness = 0.88;
    clearcoat = 0.42;
  } else if (uFinish == 3) {
    // Soft organic 3D stone marble veining
    float warp = fbm(vLocalPos * 1.9 + vec3(1.7, 3.1, 2.4));
    float cloud = fbm(vLocalPos * 2.8 - vec3(warp * 0.8));
    float veinRaw = sin(vLocalPos.x * 2.1 + vLocalPos.y * 1.5 + vLocalPos.z * 1.8 + warp * 4.4);
    float broadVein = smoothstep(0.65, 1.0, 1.0 - abs(veinRaw));
    float fineRaw = sin(vLocalPos.x * 4.6 - vLocalPos.y * 3.1 + vLocalPos.z * 3.8 + warp * 6.0);
    float fineVein = smoothstep(0.86, 1.0, 1.0 - abs(fineRaw));
    float lum = dot(baseColor, vec3(0.299, 0.587, 0.114));
    vec3 veinColor = lum > 0.45 ? baseColor * 0.56 : mix(baseColor, vec3(0.92, 0.89, 0.82), 0.38);
    vec3 accentVein = lum > 0.45 ? baseColor * 0.38 : mix(baseColor, vec3(0.96, 0.92, 0.84), 0.52);
    baseColor = mix(baseColor * (0.86 + cloud * 0.24), veinColor, broadVein * 0.58);
    baseColor = mix(baseColor, accentVein, fineVein * 0.42);
    roughness = 0.18;
    metalness = 0.02;
    clearcoat = 0.78;
  } else if (uFinish == 4) {
    // Iridescent pearl sheen shifting gracefully with view angle
    float f = pow(1.0 - NdotV, 2.2);
    float swirl = fbm(vLocalPos * 3.2);
    vec3 shift = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + f * 3.4 + swirl * 2.6);
    iridescent = mix(baseColor, shift, 0.36) * f * 0.55;
    baseColor = mix(baseColor, baseColor * 1.15 + vec3(0.06), swirl * 0.28);
    roughness = 0.17;
    metalness = 0.18;
    clearcoat = 0.92;
  } else if (uFinish == 5) {
    // Gemstone crystal with deep core, internal facet caustics, and glassy Fresnel rim
    float facetDepth = fbm(vLocalPos * 4.2 - V * 0.85);
    float caustic = pow(max(0.0, sin(vLocalPos.x * 5.0 + vLocalPos.y * 4.0 + facetDepth * 4.5)), 4.0);
    float fresnelRim = pow(1.0 - NdotV, 2.1);
    vec3 deepCore = baseColor * 0.46;
    vec3 brightEdge = mix(baseColor * 1.55, vec3(0.92, 0.96, 1.0), 0.42);
    baseColor = mix(deepCore, brightEdge, clamp(fresnelRim * 0.82 + caustic * 0.32, 0.0, 1.0));
    roughness = 0.045;
    metalness = 0.16;
    clearcoat = 1.0;
    rimGlow = pow(1.0 - NdotV, 2.6) * 0.88;
  }

  // Slight AO crevice darkening right around engraved numerals/pips
  float creviceDark = 1.0 - max(0.0, aoCrevice - ink) * 0.30;
  // Blend crisp ink color over body
  vec3 albedo = mix(baseColor * creviceDark, uTextColor, ink);
  // Subtle lower-right inner edge bevel highlight around numerals/pips
  albedo += innerRim * 0.07 * (1.0 - ink);

  // Adjust roughness slightly on painted ink so numerals look crisp and readable
  roughness = mix(roughness, 0.30, ink * 0.85);
  metalness = mix(metalness, 0.08, ink);

  // Three-point studio lighting
  vec3 L1 = normalize(vec3(0.55, 0.72, 0.65));   // Warm key light
  vec3 L2 = normalize(vec3(-0.78, 0.32, 0.52));  // Cool fill light
  vec3 L3 = normalize(vec3(0.10, -0.58, -0.78)); // Rim / backlight

  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0);
  float diff3 = max(dot(N, L3), 0.0);

  // Wrap diffuse slightly for soft luxurious studio shading
  float wrap1 = clamp((dot(N, L1) + 0.35) / 1.35, 0.0, 1.0);
  float wrap2 = clamp((dot(N, L2) + 0.45) / 1.45, 0.0, 1.0);

  // Specular exponents mapped from roughness
  float specPow = exp2(10.0 * (1.0 - roughness) + 1.5);
  float spec1 = pow(max(dot(N, H1), 0.0), specPow) * (0.28 + 0.72 * (1.0 - roughness));
  float spec2 = pow(max(dot(N, H2), 0.0), specPow * 0.55) * 0.35;

  // Tight clearcoat highlight
  float ccSpec = pow(max(dot(N, H1), 0.0), 115.0) * clearcoat * (1.0 - ink * 0.55);

  // Fresnel term
  vec3 F0 = mix(vec3(0.045), albedo, metalness);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - NdotV, 5.0);

  vec3 envColor = studioEnv(R, roughness);
  vec3 envReflect = envColor * F * (uFinish == 2 ? 1.05 : 0.78) * (1.0 - ink * 0.55);

  // Diffuse & specular lighting assembly
  vec3 diffuse = albedo * (1.0 - metalness * 0.78) * (
    vec3(0.18, 0.19, 0.22) +
    vec3(0.86, 0.83, 0.78) * wrap1 * 0.72 +
    vec3(0.42, 0.50, 0.62) * wrap2 * 0.42
  );

  // Keep ink very crisp & readable even when base die is glossy/metallic
  vec3 specTint = mix(vec3(1.0), albedo, metalness * 0.9);
  vec3 specular = specTint * (spec1 * vec3(1.0, 0.97, 0.92) * 0.62 + spec2 * vec3(0.75, 0.84, 1.0) * 0.45);
  specular += vec3(1.0, 0.98, 0.94) * ccSpec * 0.72;

  // Crisp subtle silhouette rim lighting
  float rimFactor = pow(1.0 - NdotV, 3.2) * (0.28 + 0.5 * diff3);
  vec3 rimColor = mix(vec3(0.88, 0.90, 0.96), albedo * 1.4, metalness * 0.5) * rimFactor;

  vec3 finalColor = diffuse + specular + envReflect + rimColor + iridescent + (albedo * rimGlow);

  // Subtle ACES-inspired soft highlight rolloff so bright clearcoat never clips harshly
  finalColor = finalColor / (finalColor + vec3(0.92)) * 1.88;
  finalColor = pow(max(finalColor, vec3(0.0)), vec3(0.94));

  float alpha = uFinish == 5 ? mix(0.88, 0.99, clamp(ink + pow(1.0 - NdotV, 1.8) * 0.45, 0.0, 1.0)) : 1.0;
  gl_FragColor = vec4(finalColor, alpha);
}
`;

export const SHADOW_VERT = `
attribute vec2 aPos;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec2 uScale;
uniform vec3 uOffset;

varying vec2 vLocal;

void main() {
  vLocal = aPos;
  vec3 p = vec3(aPos.x * uScale.x, aPos.y * uScale.y, 0.0) + uOffset;
  gl_Position = uProj * uView * vec4(p, 1.0);
}
`;

export const SHADOW_FRAG = `
precision mediump float;
varying vec2 vLocal;

uniform float uOpacity;
uniform float uRippleProgress;
uniform vec3 uRippleColor;

void main() {
  float d = length(vLocal);
  float shadow = exp(-d * d * 4.4) * uOpacity;

  // Soft expanding landing ripple ring
  float ring = 0.0;
  if (uRippleProgress > 0.0 && uRippleProgress < 1.0) {
    float radius = mix(0.32, 0.98, uRippleProgress);
    float width = 0.065;
    float dist = abs(d - radius);
    ring = smoothstep(width, 0.0, dist) * (1.0 - uRippleProgress) * 0.36;
  }

  vec3 col = mix(vec3(0.0, 0.0, 0.0), uRippleColor, clamp(ring * 2.5, 0.0, 1.0));
  float alpha = clamp(shadow + ring, 0.0, 0.72);
  gl_FragColor = vec4(col, alpha);
}
`;
