import * as THREE from 'three';

/**
 * One light model for all four worlds. The sky gradient lives in uniforms, so fog on every object
 * is the exact sky colour behind it and things melt into the distance instead of turning grey.
 */
export function makeUniforms(noise: THREE.Texture) {
  const c = () => ({ value: new THREE.Color() });
  return {
    uTime: { value: 0 },
    uNoise: { value: noise },
    uZen: c(), uMid: c(), uHor: c(), uNad: c(), uSunCol: c(),
    uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
    uSunK: { value: new THREE.Vector2(6, 0.6) },
    uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
    uKeyCol: c(), uAmbUp: c(), uAmbDn: c(), uRimCol: c(),
    /** wrap, rim power, rim strength, grain */
    uShade: { value: new THREE.Vector4(0.4, 3, 1, 0.25) },
    /** density, max, base height, height falloff */
    uFog: { value: new THREE.Vector4(0.01, 1, 0, 0.2) },
    uDoor: { value: new THREE.Vector3() },
    uDoorFwd: { value: new THREE.Vector3(0, 0, 1) },
    uDoorGlow: { value: 0.3 },
    uCurl: { value: 0 },
    /** 1: a mirror lake at y = 0 hides whatever is below it. */
    uWater: { value: 0 },
    uShadowMat: { value: new THREE.Matrix4() },
    uShadowMap: { value: null as THREE.Texture | null },
    uShadowOn: { value: 0 },
  };
}
export type Uniforms = ReturnType<typeof makeUniforms>;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uZen, uMid, uHor, uNad, uSunCol, uSunDir;
uniform vec2 uSunK;
uniform float uTime;
uniform sampler2D uNoise;
vec3 skyBase(vec3 d){
  float h = d.y;
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.26, h));
  c = mix(c, uZen, smoothstep(0.1, 0.75, h));
  c = mix(c, uNad, smoothstep(0.0, -0.35, h));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * uSunK.y * (pow(s, uSunK.x) + 0.8 * pow(s, uSunK.x * 9.0));
  return c;
}
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

const VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec3 aMat;
#ifdef USE_INSTANCING
attribute vec4 aAnim;
attribute vec3 aAxis;
attribute vec3 aTint;
#endif
uniform float uTime, uCurl, uSway;
varying vec3 vW, vN, vCol, vMat, vL;
vec3 turn(vec3 p, vec3 k, float a){ float c = cos(a), s = sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.0-c); }
void main(){
  vec3 p = position, n = normal;
  float phase = 0.0;
  vCol = aCol; vMat = aMat; vL = position;
  #ifdef SWIM
    float tail = smoothstep(3.0, -11.0, p.z);
    p.y += sin(uTime*1.25 + p.z*0.22) * (0.12 + 1.7*tail*tail);
    p.x += sin(uTime*0.4 + p.z*0.12) * 0.7 * tail;
  #endif
  #ifdef USE_INSTANCING
    phase = aAnim.x;
    vCol *= aTint;
    float sp = phase + uTime*aAnim.y;
    p = turn(p, aAxis, sp); n = turn(n, aAxis, sp);
    p = (instanceMatrix * vec4(p, 1.0)).xyz;
    n = mat3(instanceMatrix) * n;
    #ifdef SWAY
      float w = aMat.z;
      p.x += (sin(uTime*0.7 + phase + p.y*0.45) + 0.4*sin(uTime*1.7 + phase*2.0 + p.y*1.1)) * w * uSway;
      p.z += (cos(uTime*0.55 + phase*1.3 + p.y*0.4) + 0.3*sin(uTime*1.3 + p.y*0.9)) * w * uSway;
      n.x += cos(uTime*0.7 + phase + p.y*0.45) * w * 0.35;
    #endif
    p.y += sin(uTime*0.35 + phase*3.0) * aAnim.z;
    float oa = uTime*aAnim.w; float oc = cos(oa), os = sin(oa);
    p.xz = vec2(p.x*oc + p.z*os, -p.x*os + p.z*oc);
    n.xz = vec2(n.x*oc + n.z*os, -n.x*os + n.z*oc);
  #endif
  #ifdef CLOUD
    p.y += sin(uTime*0.16 + p.x*0.09)*cos(uTime*0.13 + p.z*0.07) * 0.35;
  #endif
  vec4 w4 = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * n);
  vec2 dh = w4.xz - cameraPosition.xz;
  w4.y += uCurl * min(dot(dh, dh), 14000.0);
  vW = w4.xyz;
  #ifdef MIRROR
    w4.y = -w4.y;
    float rip = min(length(dh), 60.0) * 0.004;
    w4.x += sin(w4.y*2.2 + uTime*0.9 + w4.z*0.5) * rip;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w4;
}`;

const FRAG = /* glsl */ `
${SKY_GLSL}
uniform vec3 uKeyDir, uKeyCol, uAmbUp, uAmbDn, uRimCol, uDoor, uDoorFwd;
uniform vec4 uShade, uFog;
uniform float uDoorGlow, uFogMul, uShadowOn, uWater;
uniform mat4 uShadowMat;
uniform sampler2D uShadowMap;
varying vec3 vW, vN, vCol, vMat, vL;

float shadowAt(vec3 w, vec3 n){
  if (uShadowOn < 0.5) return 1.0;
  vec3 s = (uShadowMat * vec4(w + n*0.12, 1.0)).xyz;
  if (s.x < 0.01 || s.y < 0.01 || s.x > 0.99 || s.y > 0.99 || s.z > 1.0) return 1.0;
  // 3x3 with bilinear weights: soft edge, no dither.
  float z = s.z - 0.0018, k = 0.0;
  vec2 t = s.xy * 1024.0 - 0.5, f = fract(t);
  ivec2 b = ivec2(floor(t));
  vec3 wx = vec3(1.0 - f.x, 1.0, f.x), wy = vec3(1.0 - f.y, 1.0, f.y);
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++)
    k += wx[i] * wy[j] * step(z, texelFetch(uShadowMap, b + ivec2(i, j) - ivec2(1, 1) + ivec2(0, 0), 0).r);
  return k * 0.25;
}

void main(){
  vec3 N = normalize(vN);
  vec3 cam = cameraPosition;
  #ifdef MIRROR
    cam.y = -cam.y;
  #endif
  if (uWater > 0.5 && vW.y < 0.0) discard;
  vec3 toC = cam - vW;
  float dist = length(toC);
  vec3 V = toC / dist;
  vec3 alb = vCol, glow = vec3(0.0);
  float emi = vMat.x, gloss = vMat.y, wrap = uShade.x, trans = 0.0;

  #ifdef CLOUD
    float near = 1.0 - smoothstep(14.0, 120.0, dist);
    vec2 q = vW.xz * 0.03 + uTime*vec2(0.0016, 0.0009);
    float b0 = textureLod(uNoise, q, 2.0).b, bx = textureLod(uNoise, q + vec2(0.012, 0.0), 2.0).b, bz = textureLod(uNoise, q + vec2(0.0, 0.012), 2.0).b;
    float wisp = texture2D(uNoise, vW.xz*0.05 - uTime*0.003).r;
    N = normalize(N + vec3(b0 - bx, 0.0, b0 - bz) * (1.2 + 4.6*near));
    // Creases hold violet shade, crowns catch the sun.
    float crown = smoothstep(-1.5, 2.7, vW.y*mix(0.16, 1.0, near) + (b0 - 0.5)*4.0 + (wisp - 0.5)*2.4);
    crown = mix(crown, smoothstep(0.35, 1.0, N.y), 0.4);
    crown *= mix(1.0, smoothstep(0.12, 0.72, b0), 0.62*near);
    alb = mix(vec3(0.17, 0.09, 0.66), vec3(1.0, 0.82, 0.78), crown);
    trans = 0.35 + 0.65*crown;
  #elif defined(DUNE)
    vec2 q = vW.xz;
    float warp = texture2D(uNoise, q*0.012).r;
    float ph = q.x*1.4 + q.y*3.1 + warp*46.0;
    float near = 1.0 - smoothstep(6.0, 42.0, dist);
    float rp = texture2D(uNoise, q*0.09).g;
    N = normalize(N + vec3(0.42, 0.0, 0.9) * cos(ph) * 0.26 * near * (0.4 + rp));
    float drift = texture2D(uNoise, q*vec2(0.016, 0.03) + vec2(uTime*0.012, 0.0)).g;
    alb *= mix(vec3(0.72, 0.55, 0.6), vec3(1.14, 1.06, 0.95), warp*0.6 + drift*0.5);
    float sp = hash13(floor(vec3(q*90.0, 1.0)));
    glow += uKeyCol * step(0.9975, sp) * near * near * 0.5 * step(0.2, dot(N, uKeyDir));
  #elif defined(QUILT)
    vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vW.xz * 0.42;
    vec2 id = floor(g), f = fract(g) - 0.5;
    vec2 e = 0.5 - abs(f);
    float edge = min(e.x, e.y);
    N = normalize(N + vec3(0.7071*(f.x + f.y), 0.0, 0.7071*(f.y - f.x)) * 1.5 * smoothstep(0.42, 0.0, edge));
    float pick = hash13(vec3(id, 3.0));
    vec3 cloth = mix(vec3(0.10, 0.13, 0.52), vec3(0.06, 0.36, 0.56), step(0.5, pick));
    cloth = mix(cloth, vec3(0.42, 0.10, 0.52), step(0.8, pick));
    alb *= cloth * (0.08 + 0.44*smoothstep(0.0, 0.26, edge));
    float along = e.x < e.y ? g.y : g.x;
    float st = smoothstep(0.03, 0.012, abs(edge - 0.045)) * step(0.42, fract(along*7.0));
    float near = 1.0 - smoothstep(12.0, 46.0, dist);
    float run = texture2D(uNoise, vW.xz*0.011 + uTime*0.012).r;
    glow += vec3(0.1, 0.95, 0.9) * st * near * (0.16 + 1.3*smoothstep(0.50, 0.74, run));
    float ca = texture2D(uNoise, vW.xz*0.06 + uTime*0.012).b * texture2D(uNoise, vW.zx*0.047 - uTime*0.01).b;
    glow += vec3(0.1, 0.55, 0.75) * alb * pow(ca*1.45, 3.0) * 5.0;
  #else
    vec3 an = abs(vN);
    vec2 uvg = an.y > 0.6 ? vL.xz : (an.x > an.z ? vL.zy : vL.xy);
    float gr = texture2D(uNoise, uvg*vec2(0.42, 0.13)).g*0.6 + texture2D(uNoise, uvg*0.7).a*0.4;
    alb *= 1.0 + (gr - 0.5) * uShade.w * 2.2 * (1.0 - smoothstep(0.35, 0.7, gloss));
  #endif

  #ifdef SWAY
    if (dot(N, V) < 0.0) N = -N;
    trans = 0.5;
  #endif
  #ifdef FLOW
    float run = fract(vMat.z*0.085 - uTime*0.22);
    float pulse = pow(run, 14.0) + 0.6*pow(fract(vMat.z*0.21 - uTime*0.41 + 0.4), 22.0);
    glow += mix(vec3(0.15, 0.9, 1.0), vec3(1.0, 0.5, 0.95), 0.5 + 0.5*sin(vMat.z*0.35)) * pulse * 1.4;
  #endif
  #ifdef SWIM
    float spots = texture2D(uNoise, vL.zy*vec2(0.11, 0.16)).a;
    float side = smoothstep(0.55, 0.1, abs(N.y - 0.15));
    float wave = 0.4 + 0.6*sin(vL.z*0.7 + uTime*1.1);
    glow += vec3(0.1, 0.8, 1.0) * smoothstep(0.66, 0.8, spots) * side * wave * 2.4 * (1.0 - step(0.5, emi)) * step(vMat.z, 0.5);
  #endif

  float sh = shadowAt(vW, N);
  float dif = smoothstep(-wrap, 1.0, dot(N, uKeyDir)) * sh;
  vec3 col = alb * (mix(uAmbDn, uAmbUp, N.y*0.5 + 0.5) + uKeyCol * dif);
  float into = max(dot(-V, uKeyDir), 0.0);
  col += alb * uKeyCol * trans * pow(into, 3.0) * 0.55 * (0.4 + 0.6*sh);
  float fr = pow(1.0 - max(dot(N, V), 0.0), uShade.y) * (1.0 - 0.8*max(N.y, 0.0));
  col += uRimCol * fr * uShade.z * (0.35 + 0.65*into) * (0.35 + 0.65*alb) * (0.35 + 0.65*sh);
  vec3 H = normalize(V + uKeyDir);
  col += uKeyCol * gloss * sh * pow(max(dot(N, H), 0.0), mix(10.0, 110.0, gloss)) * 1.4;
  col += skyBase(reflect(-V, N)) * gloss * (0.12 + 0.6*fr);

  #ifdef CLOUD
    alb *= 0.4;
  #endif
  vec3 dl = uDoor + vec3(0.0, 1.1, 0.0) - vW;
  float d2 = dot(dl, dl); vec3 dn = dl / sqrt(d2 + 0.01);
  float cone = smoothstep(0.05, 0.75, dot(-dn, uDoorFwd));
  col += (alb*0.8 + 0.12) * vec3(1.0, 0.86, 0.62) * uDoorGlow * (0.18 + 2.6*cone) * (0.45 + 0.55*max(dot(N, dn), 0.0)) * 2.6 / (1.0 + d2*0.32) * smoothstep(0.9, 3.0, d2);

  col += vCol * emi * 3.0 + glow;

  #ifdef CLOUD
    col = mix(col, skyBase(normalize(vec3(-V.x, 0.05, -V.z))), 0.55*pow(1.0 - max(dot(N, V), 0.0), 3.0));   // no hard edge on vapour
  #endif
  float low = exp(-max(vW.y - uFog.z, 0.0) * uFog.w);
  float fogK = 1.0 - exp(-pow(dist * uFog.x * uFogMul * (1.0 + 1.6*low), 1.35));
  fogK = min(fogK, uFog.y) * (1.0 - 0.55*clamp(emi, 0.0, 1.0));
  vec3 fd = -V;
  #if defined(CLOUD) || defined(DUNE) || defined(QUILT)
    fd = normalize(vec3(fd.x, max(fd.y, 0.012), fd.z));
  #endif
  col = mix(col, skyBase(fd), fogK);
  #ifdef MIRROR
    col *= vec3(0.42, 0.46, 0.6) * (0.5 + 0.5*exp(-vW.y*0.05));
  #endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export type Look = 'solid' | 'sway' | 'flow' | 'swim' | 'cloud' | 'dune' | 'quilt';

/** Materials are cached by look, so the four worlds share programs. */
export function makeMaterials(u: Uniforms) {
  const cache = new Map<string, THREE.ShaderMaterial>();
  const get = (look: Look, opt: { mirror?: boolean; fog?: number; sway?: number } = {}): THREE.ShaderMaterial => {
    const key = `${look}|${opt.mirror ? 1 : 0}|${opt.fog ?? 1}|${opt.sway ?? 0.3}`;
    let m = cache.get(key);
    if (!m) {
      const defines: Record<string, string> = {};
      if (look !== 'solid') defines[look.toUpperCase()] = '';
      if (opt.mirror) defines.MIRROR = '';
      m = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, defines,
        uniforms: { ...u, uFogMul: { value: opt.fog ?? 1 }, uSway: { value: opt.sway ?? 0.3 } } as Record<string, THREE.IUniform>,
        side: look === 'sway' ? THREE.DoubleSide : opt.mirror ? THREE.BackSide : THREE.FrontSide,
      });
      cache.set(key, m);
    }
    return m;
  };
  return { get, dispose: () => cache.forEach((m) => m.dispose()) };
}
export type Materials = ReturnType<typeof makeMaterials>;

/** Sky dome: drawn at the far plane after opaque objects, so hidden pixels cost nothing. */
export function makeSky(u: Uniforms, body: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: u as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.999999; }`,
    fragmentShader: /* glsl */ `${SKY_GLSL}
      varying vec3 vD;
      ${body}
      void main(){
        vec3 col = sky(normalize(vD));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = 50;
  return m;
}

/** Additive glow shapes: beams, halos, dust. */
export function glowMaterial(u: Uniforms, vertexShader: string, fragmentShader: string, extra: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...(u as unknown as Record<string, THREE.IUniform>), ...extra },
    vertexShader,
    fragmentShader: `${fragmentShader.replace(/}\s*$/, '')}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export const BEAM_VERT = /* glsl */ `
varying vec3 vW, vN; varying float vH;
void main(){
  vec4 p = vec4(position, 1.0); vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  vH = uv.y;
  vec4 w = modelMatrix * p; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const BEAM_FRAG = /* glsl */ `
uniform vec3 uBeam; uniform float uTime, uBeamK, uBeamNear; uniform sampler2D uNoise;
varying vec3 vW, vN; varying float vH;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec2 a = normalize(V.xz + 1e-4), b = normalize(vN.xz + 1e-4);
  float core = pow(abs(dot(a, b)), 3.0);
  float n = texture2D(uNoise, vec2(vW.x*0.03 + vW.z*0.02, vW.y*0.015 - uTime*0.02)).r;
  float k = core * pow(1.0 - vH, 1.6) * smoothstep(0.02, 0.05, vH) * (0.6 + 0.8*n) * uBeamK;
  k *= smoothstep(0.5*uBeamNear, 5.0*uBeamNear, distance(cameraPosition.xz, vW.xz));
  gl_FragColor = vec4(uBeam * k, 1.0);
}`;
