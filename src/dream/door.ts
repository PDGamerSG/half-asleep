import * as THREE from 'three';
import { ball, box, merge, paint, place } from './kit';
import { BEAM_FRAG, BEAM_VERT, glowMaterial, type Materials, type Uniforms } from './shaders';

export interface Door {
  group: THREE.Group;
  /** open 0..1 */
  set(open: number, time: number): void;
  setMirror(on: boolean): void;
}

/** A plain green classroom door that should not be here. Faces +Z. */
export function makeDoor(u: Uniforms, mats: Materials): Door {
  const group = new THREE.Group();
  const G = 0x3c9a6e, G2 = 0x277052, F = 0x8a5632, WORN = 0xb9c9a4, BR = 0xe0b050;
  const frame = merge([
    box(0.13, 2.36, 0.2, F, -0.585, 1.18, 0, { ao: 0.25, r: 0.02 }), box(0.13, 2.36, 0.2, F, 0.585, 1.18, 0, { ao: 0.25, r: 0.02 }), box(1.36, 0.14, 0.22, F, 0, 2.36, 0, { r: 0.02 }),
    box(1.3, 0.05, 0.3, 0x6d4a30, 0, 0.02, 0, { r: 0.015 }), box(1.04, 2.2, 0.03, G2, 0, 1.15, -0.085, { r: 0.01, ao: 0.3 }),
    box(0.44, 0.13, 0.02, 0xf6f0dc, 0, 2.36, 0.115, { r: 0.004 }), box(0.3, 0.02, 0.01, 0x21463a, 0, 2.375, 0.128, { r: 0.002 }), box(0.2, 0.014, 0.01, 0x21463a, 0, 2.34, 0.128, { r: 0.002 }),
  ]);
  const L = [box(0.985, 2.17, 0.05, G, 0.4925, 1.125, 0, { ao: 0.22, r: 0.012, emi: 0.05 })];
  for (const [y, h] of [[0.5, 0.62], [1.22, 0.56], [1.83, 0.42]]) {
    L.push(box(0.72, h, 0.02, G2, 0.4925, y, 0.026, { r: 0.008 }), box(0.64, h - 0.08, 0.026, G, 0.4925, y, 0.03, { r: 0.01, ao: 0.15, emi: 0.05 }));
  }
  L.push(box(0.8, 0.2, 0.008, 0x9aa49a, 0.4925, 0.15, 0.03, { r: 0.003, gloss: 0.6 }));                                    // kick plate
  for (const [x, y, w, h] of [[0.9, 1.0, 0.1, 0.24], [0.06, 0.3, 0.05, 0.3], [0.94, 1.75, 0.04, 0.18], [0.3, 0.27, 0.22, 0.03], [0.62, 0.8, 0.12, 0.02]]) L.push(box(w, h, 0.006, WORN, x, y, 0.029, { r: 0.003 }));
  L.push(box(0.055, 0.22, 0.015, BR, 0.9, 1.06, 0.034, { gloss: 0.8, r: 0.004 }), paint(ball(0.9, 1.09, 0.085, 0.036, 0.036, 0.036, 14), BR, { gloss: 0.9 }), box(0.02, 0.02, 0.05, BR, 0.9, 1.09, 0.05, { gloss: 0.8 }));
  L.push(box(0.16, 0.22, 0.004, 0xf6f0dc, 0.47, 1.52, 0.046, { rz: 0.06, r: 0.001 }), box(0.03, 0.03, 0.006, 0xe0312b, 0.476, 1.61, 0.05, { r: 0.002 })); // old notice
  const leafG = merge(L);
  const light = paint(new THREE.PlaneGeometry(1.03, 2.24), 0xffe9bf, { emi: 1 });
  place(light, 0, 1.13, -0.06);
  const lightM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.9, 1.9), side: THREE.DoubleSide, fog: false });

  const build = (mir: boolean) => {
    const g = new THREE.Group(), m = mats.get('solid', { fog: 0.4, mirror: mir });
    const leaf = new THREE.Mesh(leafG, m), glow = new THREE.Mesh(light, lightM);
    leaf.position.set(-0.4925, 0, 0.045);
    if (mir) glow.scale.y = -1;
    g.add(new THREE.Mesh(frame, m), leaf, glow);
    g.traverse((o) => { o.frustumCulled = false; });
    group.add(g);
    return { g, leaf };
  };
  const main = build(false), mir = build(true);
  mir.g.visible = false;

  const beamMat = glowMaterial(u, BEAM_VERT, BEAM_FRAG, { uBeam: { value: new THREE.Color(1, 0.72, 0.36) }, uBeamNear: { value: 1 }, uBeamK: { value: 0.42 } });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.62, 95, 28, 1, true).translate(0, 47.5, 0), beamMat);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.2, 95, 16, 1, true).translate(0, 47.5, 0), beamMat);
  const beamDn = new THREE.Mesh(beam.geometry, glowMaterial(u, BEAM_VERT, BEAM_FRAG, { uBeam: { value: new THREE.Color(0.4, 0.33, 0.25) }, uBeamNear: { value: 1 }, uBeamK: { value: 0.4 } }));
  beamDn.scale.y = -1; beamDn.visible = false;

  const haloK = { value: 1 };
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMaterial(u,
    `varying vec2 vUv; void main(){ vUv = uv*2.0 - 1.0; vec4 v = viewMatrix*modelMatrix*vec4(0.0, 1.2, 0.0, 1.0); v.xy += position.xy*vec2(3.4, 3.8); v.z -= 0.3; gl_Position = projectionMatrix*v; }`,
    `uniform float uK; varying vec2 vUv; void main(){ float d = dot(vUv, vUv); float a = pow(max(0.0, 1.0 - d), 3.0); gl_FragColor = vec4(vec3(1.0, 0.78, 0.48)*a*uK, 1.0); }`, { uK: haloK }));
  // Light falling out of the gap: a soft wedge of dusty air.
  const fanK = { value: 0 };
  const wedgeG = new THREE.BufferGeometry();
  wedgeG.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 0.05, 0.05, 0.5, 2.2, 0.05, 1.5, 0.05, 5, 1.5, 3.1, 5, -0.4, 0.05, 0.05, -0.4, 2.2, 0.05, -1.4, 0.05, 5, -1.4, 3.1, 5], 3));
  wedgeG.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1], 2));
  wedgeG.setIndex([0, 1, 2, 1, 3, 2, 4, 6, 5, 5, 6, 7, 1, 5, 3, 5, 7, 3]);
  const wedge = new THREE.Mesh(wedgeG, glowMaterial(u, `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position, 1.0); }`,
    `uniform float uK; varying vec2 vUv; void main(){ gl_FragColor = vec4(vec3(1.0, 0.84, 0.6)*pow(1.0 - vUv.x, 2.0)*uK, 1.0); }`, { uK: fanK }));
  for (const m of [beam, inner, beamDn, halo, wedge]) { m.frustumCulled = false; m.renderOrder = 70; group.add(m); }

  return {
    group,
    set(open, time) {
      const a = -(0.13 + open * 1.0 + Math.sin(time * 0.9) * 0.012);
      main.leaf.rotation.y = mir.leaf.rotation.y = a;
      haloK.value = 0.12 + open * 0.16; fanK.value = open * 0.12;
      u.uDoorGlow.value = 0.4 + open * 0.9;
    },
    setMirror(on) { mir.g.visible = on; beamDn.visible = on; },
  };
}
