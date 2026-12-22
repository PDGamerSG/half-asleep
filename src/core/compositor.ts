import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Each eye sees its own world. The open eye gets the classroom, the closed eye gets the dream.
 * Both scenes are rendered only where they can be seen, then joined along the bridge of the nose.
 */
export interface EyeUniforms {
  lidL: number; lidR: number;
  /** 0..1 how far the dream has bloomed behind each closed lid. */
  dreamL: number; dreamR: number;
  sleep: number; roll: number; time: number;
  /** 0..1 white flash (slaps, waking). */
  flash: number;
  /** 0..1 desaturated cold grade for the exam. */
  cold: number;
  /** 0..1 red suspicion edge. */
  danger: number;
  title: number;
}

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const EYES = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tClass, tDream;
uniform vec2 uRes;
uniform float lidL, lidR, dreamL, dreamR, sleep, time, title;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }

// Signed distance style cover of one eye: >0 means hidden by a lid. cx is the eye centre in uv.
float cover(vec2 uv, float cx, float open, out float edge){
  float x = (uv.x - cx) / 0.62;
  float arch = 1.0 - x * x * 0.55;
  float o = pow(clamp(open, 0.0, 1.0), 0.8);
  float top = mix(0.30, 1.42, o) * mix(0.9, 1.0, arch) + (arch - 1.0) * 0.42 * o;
  float bot = mix(0.31, -0.30, o) + (1.0 - arch) * 0.24 * o;
  float dTop = uv.y - top, dBot = bot - uv.y;
  edge = max(dTop, dBot);
  float soft = mix(0.035, 0.10, sleep);
  return smoothstep(-soft, soft * 0.55, edge);
}
float lashes(vec2 uv, float cx, float open, float edge){
  float x = (uv.x - cx) / 0.62;
  float n = noise(vec2(x * 34.0, 1.0)) * 0.6 + 0.4;
  float strand = pow(abs(sin((x + uv.y * x * 0.35) * 46.0)), 14.0);
  float reach = smoothstep(-0.16 * n, 0.0, edge) * step(edge, 0.03) * step(0.3, uv.y);
  return strand * reach * smoothstep(0.02, 0.25, open) * smoothstep(1.0, 0.72, open) * 0.75;
}
vec3 classroom(vec2 uv){
  // Tired eyes drift apart: double vision and soft focus.
  float d = sleep * sleep * 0.012 * (0.7 + 0.3 * sin(time * 0.7));
  vec2 o = vec2(d, d * 0.35);
  vec3 a = texture2D(tClass, uv + o).rgb, b = texture2D(tClass, uv - o).rgb;
  vec3 c = (a + b) * 0.5;
  if (sleep > 0.35) {
    // Golden-angle disc: reads as defocus, sharper where you are trying to look.
    vec2 q = uv - 0.5;
    float R = (sleep - 0.35) * 0.014 * (0.35 + 2.2 * dot(q, q));
    vec2 asp = vec2(uRes.y / uRes.x, 1.0);
    vec3 s = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 12.0) * R;
      s += texture2D(tClass, uv + vec2(cos(a), sin(a)) * r * asp).rgb;
    }
    c = mix(c, s / 12.0, 0.8);
  }
  return c;
}
vec3 eyeView(vec2 uv, float cx, float open, float dream, vec3 cls, vec3 drm){
  float edge; float c = cover(uv, cx, open, edge);
  // Inside of an eyelid with sun behind it: dark, warm, faintly veined.
  float v = noise(uv * vec2(9.0, 14.0) + time * 0.05) * 0.5 + noise(uv * 38.0) * 0.18;
  vec3 lid = mix(vec3(0.030, 0.008, 0.007), vec3(0.17, 0.040, 0.020), v) * (0.6 + 0.6 * uv.x);
  vec3 hidden = mix(lid, drm, dream);
  vec3 col = mix(cls, hidden, c);
  float rim = smoothstep(-0.07, 0.0, edge) * (1.0 - smoothstep(0.0, 0.05, edge));
  col = mix(col, col * vec3(0.55, 0.30, 0.22), rim * 0.8 * (1.0 - dream * 0.6) * step(0.01, 1.0 - open));
  col *= 1.0 - lashes(uv, cx, open, edge) * (1.0 - dream);
  return col;
}
void main(){
  vec2 uv = vUv;
  float needC = max(lidL, lidR), needD = max(dreamL, dreamR);
  vec3 cls = needC > 0.001 ? classroom(uv) : vec3(0.0);
  vec3 drm = needD > 0.001 ? texture2D(tDream, uv).rgb : vec3(0.0);
  vec3 L = eyeView(uv, 0.24, lidL, dreamL, cls, drm);
  vec3 R = eyeView(uv, 0.76, lidR, dreamR, cls, drm);
  // Soft shadow of the nose bridge, wandering a little like real binocular rivalry.
  float w = (noise(vec2(uv.y * 3.0, time * 0.35)) - 0.5) * 0.05 + (noise(vec2(uv.y * 11.0, time * 0.6)) - 0.5) * 0.016;
  float differ = clamp(abs(lidL - lidR) * 1.4 + abs(dreamL - dreamR), 0.0, 1.0);
  float seam = 0.5 + w * differ;
  float width = mix(0.09, 0.022, differ);
  float m = smoothstep(seam - width, seam + width, uv.x);
  vec3 col = mix(L, R, m);
  float line = exp(-pow((uv.x - seam) / 0.007, 2.0)) * abs(dreamL - dreamR);
  col += line * vec3(1.0, 0.80, 0.52) * (0.10 + 0.16 * noise(vec2(uv.y * 24.0, time * 1.4)));
  gl_FragColor = vec4(col, 1.0);
}`;

const GRADE = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float time, flash, cold, danger, sleep, exposure;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 v){
  v = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777) * v;
  vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602) * (a / b), 0.0, 1.0);
}
void main(){
  vec2 uv = vUv, c = uv - 0.5;
  float r2 = dot(c, c);
  vec2 ca = c * r2 * 0.006;
  vec3 col = vec3(texture2D(tDiffuse, uv + ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - ca).b);
  col *= exposure;
  col = aces(col * 1.0 / 0.6);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, mix(vec3(0.05, 0.13, 0.15), vec3(1.0, 0.95, 0.86), l), 0.07);      // teal shadow, cream highlight
  col = mix(col, vec3(l) * vec3(0.93, 1.0, 1.06), cold * 0.5);
  col *= 1.0 - r2 * (0.55 + 0.5 * sleep);
  col = mix(col, vec3(0.62, 0.05, 0.03), danger * smoothstep(0.16, 0.5, r2) * 0.55);
  col = mix(col, vec3(1.0, 0.985, 0.95), flash);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col += (hash(uv * uRes + fract(time) * 91.7) - 0.5) * 0.028;
  gl_FragColor = vec4(col, 1.0);
}`;

class EyesPass extends Pass {
  classRT: THREE.WebGLRenderTarget; dreamRT: THREE.WebGLRenderTarget;
  quad: FullScreenQuad; mat: THREE.ShaderMaterial;
  classScene: THREE.Scene | null = null; classCam: THREE.Camera | null = null;
  dreamScene: THREE.Scene | null = null; dreamCam: THREE.Camera | null = null;
  constructor(w: number, h: number, samples: number) {
    super();
    const opt = { type: THREE.HalfFloatType, samples } as const;
    this.classRT = new THREE.WebGLRenderTarget(w, h, opt);
    this.dreamRT = new THREE.WebGLRenderTarget(w, h, opt);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: EYES, depthTest: false, depthWrite: false,
      uniforms: {
        tClass: { value: this.classRT.texture }, tDream: { value: this.dreamRT.texture }, uRes: { value: new THREE.Vector2(w, h) },
        lidL: { value: 1 }, lidR: { value: 1 }, dreamL: { value: 0 }, dreamR: { value: 0 }, sleep: { value: 0 }, time: { value: 0 }, title: { value: 0 },
      },
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  override setSize(w: number, h: number) { this.classRT.setSize(w, h); this.dreamRT.setSize(w, h); this.mat.uniforms.uRes.value.set(w, h); }
  private half(rt: THREE.WebGLRenderTarget, left: boolean, right: boolean) {
    const w = rt.width, m = Math.ceil(w * 0.1);
    if (left && right) rt.scissor.set(0, 0, w, rt.height);
    else if (left) rt.scissor.set(0, 0, w / 2 + m, rt.height);
    else rt.scissor.set(w / 2 - m, 0, w / 2 + m, rt.height);
    rt.scissorTest = true;
  }
  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    const cl = u.lidL.value > 0.004, cr = u.lidR.value > 0.004, dl = u.dreamL.value > 0.004, dr = u.dreamR.value > 0.004;
    if (this.classScene && this.classCam && (cl || cr)) {
      this.half(this.classRT, cl, cr); renderer.setRenderTarget(this.classRT); renderer.clear(); renderer.render(this.classScene, this.classCam);
    }
    if (this.dreamScene && this.dreamCam && (dl || dr)) {
      this.half(this.dreamRT, dl, dr); renderer.setRenderTarget(this.dreamRT); renderer.clear(); renderer.render(this.dreamScene, this.dreamCam);
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

export class Compositor {
  readonly composer: EffectComposer;
  private eyes: EyesPass; private bloom: UnrealBloomPass; private grade: ShaderPass;
  private scale = 1; private slow = 0; private fast = 0; private frames = 0;
  constructor(readonly renderer: THREE.WebGLRenderer) {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the grade pass encodes
    renderer.autoClear = false;
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    this.eyes = new EyesPass(4, 4, matchMedia('(pointer: coarse)').matches ? 2 : 4);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.7, 0.92);
    this.grade = new ShaderPass(new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: GRADE, depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2() }, time: { value: 0 }, flash: { value: 0 }, cold: { value: 0 }, danger: { value: 0 }, sleep: { value: 0 }, exposure: { value: 0.78 } },
    }));
    this.composer.addPass(this.eyes); this.composer.addPass(this.bloom); this.composer.addPass(this.grade);
    this.resize();
  }
  resize() {
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6) * this.scale;
    // Keep the pixel count near 1440p at most: two scenes share one frame.
    const cap = Math.min(1, Math.sqrt(3_000_000 / (w * h * dpr * dpr)));
    this.renderer.setPixelRatio(dpr * cap); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr * cap); this.composer.setSize(w, h);
    (this.grade.uniforms.uRes.value as THREE.Vector2).set(w * dpr * cap, h * dpr * cap);
  }
  render(cls: { scene: THREE.Scene; camera: THREE.Camera }, dream: { scene: THREE.Scene; camera: THREE.Camera }, e: EyeUniforms, dt: number) {
    const u = this.eyes.mat.uniforms, g = this.grade.uniforms;
    u.lidL.value = e.lidL; u.lidR.value = e.lidR; u.dreamL.value = e.dreamL; u.dreamR.value = e.dreamR;
    u.sleep.value = e.sleep; u.time.value = e.time; u.title.value = e.title;
    g.time.value = e.time; g.flash.value = e.flash; g.cold.value = e.cold; g.danger.value = e.danger; g.sleep.value = e.sleep;
    this.eyes.classScene = cls.scene; this.eyes.classCam = cls.camera; this.eyes.dreamScene = dream.scene; this.eyes.dreamCam = dream.camera;
    this.composer.render(dt);
    this.adapt(dt);
  }
  /** Drop resolution on slow machines, one careful step at a time. */
  private adapt(dt: number) {
    if (++this.frames < 40 || document.hidden) return;
    this.slow = dt > 1 / 42 ? this.slow + (dt > 0.08 ? 6 : 1) : Math.max(0, this.slow - 2);
    if (this.slow > 45 && this.scale > 0.5) { this.scale -= 0.15; this.slow = 0; this.frames = 0; this.resize(); }
  }
}
