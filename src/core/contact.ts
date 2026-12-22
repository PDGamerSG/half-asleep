import * as THREE from 'three';

/** Soft blobs under feet and benches. The room light is baked, so the cast needs its own grounding. */
export class ContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  constructor(count: number) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: '#0d1a18', alphaMap: null, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.renderOrder = 1; this.mesh.frustumCulled = false;
  }
  set(i: number, x: number, y: number, z: number, w: number, d: number) {
    this.m.makeScale(w, 1, d).setPosition(x, y + 0.006, z); this.mesh.setMatrixAt(i, this.m); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
