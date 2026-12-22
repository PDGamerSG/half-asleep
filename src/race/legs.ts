import * as THREE from 'three';

const THIGH = 0.4, UP = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), k = new THREE.Vector3(), d = new THREE.Vector3();
const limb = new THREE.CapsuleGeometry(0.082, THIGH - 0.08, 6, 14), hips = new THREE.SphereGeometry(1, 20, 14), sole = new THREE.CapsuleGeometry(0.068, 0.15, 6, 12).rotateX(Math.PI / 2);
const jeans = new THREE.MeshStandardMaterial({ color: '#3c5478', roughness: 0.85 });

function letterZ() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  g.font = "56px 'Bagel Fat One', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#17302f'; g.strokeText('z', 32, 32); g.fillStyle = '#fff4d8'; g.fillText('z', 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let z: THREE.Texture | null = null;

/** Two legs in jeans. One works. The other is still asleep and says so. Faces +z, like the students. */
export class Legs {
  readonly group = new THREE.Group();
  private parts: { t: THREE.Mesh; s: THREE.Mesh; f: THREE.Mesh }[];
  private zs = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (z ??= letterZ()), transparent: true, depthWrite: false })); this.group.add(s); return s; });
  private swing = 0; private swingV = 0; private phase = 0;
  constructor(shoe: THREE.Material) {
    this.parts = [0, 1].map(() => { const t = new THREE.Mesh(limb, jeans), s = new THREE.Mesh(limb, jeans), f = new THREE.Mesh(sole, shoe); this.group.add(t, s, f); return { t, s, f }; });
    const p = new THREE.Mesh(hips, jeans); p.scale.set(0.185, 0.13, 0.15); p.name = 'hips'; this.group.add(p);
  }

  /** `hip` is the height of the hips above the floor, `air` how far the working foot has left it. */
  update(dt: number, time: number, o: { hip: number; air: number; vy: number; awake: boolean; speed: number; flail: number }) {
    this.group.getObjectByName('hips')!.position.y = o.hip + 0.02;
    this.phase += dt * o.speed * 1.9;
    // The sleeping leg is a pendulum that nobody is driving.
    this.swingV += (-46 * this.swing - 3.2 * this.swingV - o.vy * 5) * dt; this.swing = THREE.MathUtils.clamp(this.swing + this.swingV * dt, -0.7, 0.7);
    const run = (p: number) => [Math.max(0, Math.cos(p)) * 0.26 + 0.05, Math.sin(p) * 0.36] as const;
    for (let i = 0; i < 2; i++) {
      const side = i ? 0.095 : -0.095, [ry, rz] = run(this.phase + i * Math.PI);
      a.set(side, o.hip, 0);
      if (o.awake) b.set(side, ry, rz);
      else if (i === 0) b.set(side * 0.35, 0.05 + o.air * 0.16 + o.flail * 0.2, o.air * -0.12 + o.flail * Math.sin(time * 21) * 0.3);
      else b.set(side * 1.25, o.hip - 0.36 + this.swing * 0.22, -0.42 - this.swing * 0.12);
      this.bend(i, o.awake ? 1 : i ? 0.72 : 1);
    }
    this.zs.forEach((s, i) => { const t = (time * 0.55 + i / 3) % 1; s.visible = !o.awake && o.flail < 0.1; s.position.set(0.16 + Math.sin(t * 5 + i) * 0.06, o.hip - 0.28 + t * 0.62, -0.5 - t * 0.12); s.scale.setScalar(0.1 + t * 0.13); (s.material as THREE.SpriteMaterial).opacity = Math.min(1, (1 - t) * 2.2); });
  }
  /** Two bones between hip `a` and foot `b`, knee forward. */
  private bend(i: number, forward: number) {
    const { t, s, f } = this.parts[i]!, len = Math.min(a.distanceTo(b), THIGH * 1.98), out = Math.sqrt(Math.max(0, THIGH * THIGH - (len / 2) ** 2));
    d.copy(b).sub(a).normalize(); k.set(0, -d.z, d.y).multiplyScalar(-out * forward).add(a).addScaledVector(d, len / 2);
    this.span(t, a, k); this.span(s, k, b); f.position.copy(b); f.position.z += 0.05; f.rotation.x = i && forward < 1 ? 1.15 : 0; if (i && forward < 1) f.position.set(b.x, b.y - 0.03, b.z - 0.02);
  }
  private span(m: THREE.Mesh, p: THREE.Vector3, q: THREE.Vector3) { d.copy(q).sub(p); m.scale.y = Math.max(0.3, d.length() / (THIGH + 0.02)); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.position.copy(p).add(q).multiplyScalar(0.5); d.copy(b).sub(a).normalize(); }
}
