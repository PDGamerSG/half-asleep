import * as THREE from 'three';
import type { Materials, Uniforms } from './shaders';
import type { NoiseSet } from './noise';

export interface Ctx { u: Uniforms; mats: Materials; noise: NoiseSet }
export interface Collider { x: number; z: number; r: number }
export interface Mood {
  zen: number; mid: number; hor: number; nad: number; sun: number;
  sunDir: [number, number, number]; sunK: [number, number];
  key: number; keyK: number; keyDir?: [number, number, number];
  ambUp: number; ambDn: number; ambK: number; rim: number;
  shade: [number, number, number, number]; fog: [number, number, number, number];
  dust: { col: number; k: number; size: number; vel: [number, number, number] };
}
export interface World {
  group: THREE.Group;
  mood: Mood;
  height(x: number, z: number): number;
  colliders: Collider[];
  /** Moving or static meshes left out of the baked shadow map. */
  shadow?: { half: number; skip: THREE.Object3D[]; map?: THREE.Texture; matrix?: THREE.Matrix4 };
  enter?(rand: () => number, door: THREE.Vector3): void;
  update?(dt: number, time: number, depth: number): void;
}

/** Soft camera-facing haze. Sits between props so distance reads in layers. */
export function mist(ctx: Ctx, items: { x: number; y: number; z: number; s: number; h?: number }[], hex: number, alpha: number): THREE.InstancedMesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...(ctx.u as unknown as Record<string, THREE.IUniform>), uCol: { value: new THREE.Color(hex) }, uA: { value: alpha } },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv; varying float vK; varying vec3 vD; varying float vP;
      void main(){
        vUv = uv; vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sx = instanceMatrix[0].x, sy = instanceMatrix[1].y; vP = instanceMatrix[2].z;
        c.x += sin(uTime*0.03 + vP*9.0)*4.0;
        vec4 v = viewMatrix * c; vK = smoothstep(4.0, 22.0, -v.z);
        vec3 up = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
        v.xyz += vec3(position.x*sx, 0.0, 0.0) + up*position.y*sy;
        vD = c.xyz - cameraPosition;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uCol; uniform float uA, uTime; varying vec2 vUv; varying float vK, vP; varying vec3 vD;
      void main(){
        vec2 q = vUv*2.0 - 1.0; float d = dot(q, q);
        float n = texture2D(uNoise, vUv*vec2(0.55, 0.3) + vP*7.0 + uTime*0.003).r;
        float a = smoothstep(1.0, 0.0, d) * smoothstep(0.25, 0.85, n + 0.35*(1.0 - d)) * vK * uA;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uCol * (0.8 + 0.5*n), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, items.length);
  const M = new THREE.Matrix4();
  items.forEach((it, i) => { M.makeScale(it.s, it.h ?? it.s * 0.35, (i * 0.618) % 1 + 0.01).setPosition(it.x, it.y, it.z); m.setMatrixAt(i, M); });
  m.frustumCulled = false;
  m.renderOrder = 60;
  return m;
}
