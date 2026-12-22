import * as THREE from 'three';
import { box, mat, sign } from './corridor';

export type PropKind = 'wet' | 'bucket' | 'books' | 'dog' | 'bin' | 'trolley';
/** Low things can be hopped over. Tall things cannot. */
export const LOW: Record<PropKind, boolean> = { wet: true, bucket: true, books: true, dog: true, bin: false, trolley: false };

const M = { yellow: mat('#f2b632', 0.5), blue: mat('#2f5fd0', 0.45), red: mat('#c2392c', 0.5), steel: mat('#b7bfc0', 0.3, { metalness: 0.5 }), dark: mat('#23302f', 0.6), wood: mat('#9b5c34'), cream: mat('#f0e4c4'), tan: mat('#cf9355'), brown: mat('#7a4a2a'), green: mat('#3f7f74', 0.5), chai: mat('#a85a2c', 0.35), water: new THREE.MeshStandardMaterial({ color: '#7fb9cf', roughness: 0.08, transparent: true, opacity: 0.6 }) };
const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
const G = {
  wheel: new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10).rotateZ(Math.PI / 2), pail: new THREE.CylinderGeometry(0.3, 0.22, 0.46, 18), rim: new THREE.TorusGeometry(0.3, 0.025, 8, 20).rotateX(Math.PI / 2),
  stick: new THREE.CylinderGeometry(0.022, 0.022, 1.3, 8), ball: new THREE.SphereGeometry(1, 16, 12), bin: new THREE.CylinderGeometry(0.42, 0.34, 1.15, 20), lid: new THREE.SphereGeometry(0.43, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), pud: new THREE.CircleGeometry(0.72, 24).rotateX(-Math.PI / 2),
  cup: new THREE.CylinderGeometry(0.2, 0.14, 0.36, 18), tea: new THREE.CircleGeometry(0.185, 18).rotateX(-Math.PI / 2), halo: new THREE.TorusGeometry(0.46, 0.03, 8, 32), post: new THREE.CylinderGeometry(0.035, 0.035, 0.32, 10),
};

export function chair(color: THREE.ColorRepresentation) {
  const g = new THREE.Group(), seat = mat(color, 0.5);
  add(g, box(0.52, 0.08, 0.5, 0.04), seat, 0, 0.4, 0.02); add(g, box(0.48, 0.46, 0.06, 0.03), seat, 0, 0.8, -0.24, -0.1);
  add(g, box(0.5, 0.05, 0.3, 0.02), M.wood, 0, 0.72, 0.42); add(g, box(0.04, 0.34, 0.04), M.steel, 0.25, 0.56, 0.32);
  add(g, G.post, M.steel, 0, 0.24, 0);
  const wheels: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3; add(g, box(0.05, 0.04, 0.32, 0.015), M.dark, x / 2, 0.12, z / 2, 0, a); wheels.push(add(g, G.wheel, M.dark, x, 0.056, z)); }
  return { group: g, wheels };
}

export function prop(kind: PropKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'wet') {
    add(g, G.pud, M.water, 0, 0.018, 0);
    for (const s of [-1, 1]) add(g, box(0.5, 0.8, 0.03, 0.02), M.yellow, 0, 0.38, s * 0.14, s * -0.34);
    const t = sign(['WET', 'FLOOR'], 0.4, 0.4, '#f2b632', '#17302f'); t.position.set(0, 0.42, 0.155); t.rotation.x = -0.34; g.add(t);
  } else if (kind === 'bucket') {
    add(g, G.pail, M.blue, 0, 0.26, 0); add(g, G.rim, M.blue, 0, 0.49, 0); add(g, G.tea, M.water, 0, 0.44, 0).scale.setScalar(1.45);
    add(g, G.stick, M.wood, 0.12, 0.72, 0.04, 0.12, 0, -0.42); add(g, G.ball, M.cream, -0.12, 0.42, 0).scale.set(0.16, 0.12, 0.14);
  } else if (kind === 'books') {
    const c = [M.red, M.blue, M.green, M.yellow, M.cream];
    for (let i = 0; i < 5; i++) add(g, box(0.78 - i * 0.05, 0.12, 0.54, 0.02), c[i]!, (i % 2) * 0.05, 0.07 + i * 0.12, 0, 0, (i * 0.7) % 0.5 - 0.2);
  } else if (kind === 'dog') { // The campus dog. Has attended more lectures than anyone here.
    add(g, G.ball, M.tan, 0, 0.2, 0).scale.set(0.42, 0.2, 0.25); add(g, G.ball, M.cream, 0.02, 0.12, 0.1).scale.set(0.34, 0.12, 0.2);
    add(g, G.ball, M.tan, 0.46, 0.2, 0.1).scale.set(0.19, 0.17, 0.17); add(g, G.ball, M.cream, 0.6, 0.15, 0.17).scale.set(0.1, 0.08, 0.09); add(g, G.ball, M.dark, 0.67, 0.18, 0.21).scale.setScalar(0.032);
    for (const s of [-1, 1]) add(g, G.ball, M.brown, 0.42, 0.33, 0.1 + s * 0.13, 0.4 * s).scale.set(0.07, 0.11, 0.04);
    add(g, G.ball, M.tan, -0.44, 0.1, 0.16).scale.set(0.2, 0.05, 0.05);
  } else if (kind === 'bin') {
    add(g, G.bin, M.green, 0, 0.58, 0); add(g, G.lid, M.dark, 0, 1.14, 0).scale.y = 0.6;
    const t = sign(['USE ME'], 0.5, 0.2, '#f6f0dc', '#17302f'); t.position.set(0, 0.7, 0.42); g.add(t);
  } else { // Chai trolley.
    add(g, box(1.15, 0.8, 0.8, 0.05), M.red, 0, 0.62, 0); add(g, box(1.3, 0.07, 0.95, 0.03), M.steel, 0, 1.05, 0);
    add(g, G.pail, M.steel, -0.3, 1.3, 0); add(g, G.rim, M.steel, -0.3, 1.52, 0);
    for (let i = 0; i < 4; i++) add(g, G.cup, M.chai, 0.15 + (i % 2) * 0.26, 1.18, i < 2 ? -0.16 : 0.16).scale.setScalar(0.55);
    for (const x of [-0.4, 0.4]) for (const z of [-0.3, 0.3]) add(g, G.wheel, M.dark, x, 0.12, z).scale.setScalar(2.1);
    const t = sign(['CHAI'], 0.8, 0.42, '#ffd08a', '#c2211c'); t.position.set(0, 0.64, 0.41); g.add(t);
  }
  return g;
}

export function chaiCup() {
  const g = new THREE.Group();
  add(g, G.cup, mat('#e8d7b6', 0.25, { emissive: '#7a4a1a', emissiveIntensity: 0.3 }), 0, 0, 0); add(g, G.tea, M.chai, 0, 0.16, 0);
  add(g, G.halo, new THREE.MeshBasicMaterial({ color: '#ffc65c' }), 0, 0, 0);
  return g;
}
