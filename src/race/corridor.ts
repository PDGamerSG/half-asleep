import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** The veranda between the washroom and Room 8. Runs toward -Z, open to the courtyard on the left. */
export const HALF = 3.3, CEIL = 3.5, BAY = 6;

export const mat = (color: THREE.ColorRepresentation, roughness = 0.82, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
export const box = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function sign(text: string[], w: number, h: number, bg: string, ink: string, font = "'Bagel Fat One'") {
  const px = 220, map = canvasTexture(Math.round(w * px), Math.round(h * px), (g) => {
    const W = g.canvas.width, H = g.canvas.height;
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.lineWidth = H * 0.03; g.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H * 0.9);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const row = (H * 0.8) / text.length;
    text.forEach((t, i) => { let s = row * 0.8; g.font = `${s}px ${font}`; const m = g.measureText(t).width; if (m > W * 0.86) { s *= (W * 0.86) / m; g.font = `${s}px ${font}`; } g.fillText(t, W / 2, H * 0.1 + row * (i + 0.54)); });
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
}

/** Many copies of one part, placed along the corridor. */
function copies(root: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, at: [number, number, number, number?, number?][]) {
  const mesh = new THREE.InstancedMesh(geo, material, at.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  at.forEach(([x, y, z, ry = 0, s = 1], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(s, s, s))));
  mesh.frustumCulled = false; root.add(mesh);
  return mesh;
}

export function corridor(scene: THREE.Scene, length: number) {
  const root = new THREE.Group(); scene.add(root);
  const total = length + 34, mid = -length / 2 + 3, bays = Math.ceil(total / BAY), z0 = 18;
  const each = (f: (z: number, i: number) => void) => { for (let i = 0; i < bays; i++) f(z0 - (i + 0.5) * BAY, i); };
  scene.background = canvasTexture(8, 256, (g) => { const s = g.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#79b9cf'); s.addColorStop(0.55, '#f3d9a4'); s.addColorStop(1, '#f2b878'); g.fillStyle = s; g.fillRect(0, 0, 8, 256); });
  scene.fog = new THREE.Fog('#f0cf9c', 30, 120);
  const sun = new THREE.DirectionalLight('#ffd49a', 2.7); sun.position.set(-6, 5, 3);
  scene.add(sun, new THREE.HemisphereLight('#d6ecf2', '#c99768', 1.75));

  const tiles = canvasTexture(256, 256, (g) => {
    for (const [x, y, c] of [[0, 0, '#cfa875'], [128, 0, '#b98658'], [0, 128, '#b98658'], [128, 128, '#cfa875']] as const) { g.fillStyle = c; g.fillRect(x, y, 128, 128); }
    g.strokeStyle = 'rgba(70,40,25,.35)'; g.lineWidth = 3; for (const p of [0, 128]) { g.strokeRect(p, 0, 128, 256); g.strokeRect(0, p, 256, 128); }
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(HALF * 2 / 1.65, total / 1.65);
  const flat = (w: number, d: number, m: THREE.Material, x: number, y: number) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); p.position.set(x, y, mid); root.add(p); return p; };
  flat(HALF * 2, total, new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.55 }), 0, 0);
  flat(60, total + 80, mat('#93a75b'), -HALF - 30.2, -0.5);
  const slab = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z = mid) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); root.add(b); return b; };
  // Classrooms on the right, painted the way every college is painted.
  slab(0.2, CEIL, total, mat('#efe2bd'), HALF + 0.1, CEIL / 2);
  slab(0.06, 1.15, total, mat('#3f7f74', 0.5), HALF - 0.02, 0.575);
  slab(0.08, 0.07, total, mat('#8a5632'), HALF - 0.03, 1.18);
  slab(HALF * 2 + 0.6, 0.18, total, mat('#f3e8cb'), 0, CEIL + 0.09);
  // Courtyard side: low wall, columns, sun between them.
  slab(0.24, 0.85, total, mat('#e6cf98'), -HALF - 0.05, 0.42); slab(0.4, 0.09, total, mat('#a24a32'), -HALF - 0.05, 0.88);
  const cols: [number, number, number][] = [], beams: [number, number, number][] = [], lamps: [number, number, number][] = [], doors: [number, number, number][] = [], frames: [number, number, number][] = [], panes: [number, number, number][] = [], sills: [number, number, number][] = [], shafts: [number, number, number][] = [], bench: [number, number, number][] = [];
  each((z, i) => {
    cols.push([-HALF - 0.05, CEIL / 2, z + BAY / 2]); beams.push([0, CEIL - 0.12, z + BAY / 2]); shafts.push([-0.7, 0.012, z - 0.4]);
    if (i % 2) lamps.push([0, CEIL - 0.1, z]);
    if (i % 3 === 0) { doors.push([HALF - 0.04, 1.08, z]); frames.push([HALF - 0.01, 1.13, z]); } else { panes.push([HALF - 0.04, 2, z]); sills.push([HALF - 0.01, 2, z]); }
    if (i % 4 === 1) bench.push([HALF - 0.32, 0.42, z]);
  });
  copies(root, box(0.42, CEIL, 0.42, 0.05), mat('#f4e9ca'), cols); copies(root, box(HALF * 2, 0.24, 0.3), mat('#e3d2a4'), beams);
  copies(root, box(1.5, 0.05, 0.1), new THREE.MeshBasicMaterial({ color: '#fffbe8' }), lamps);
  copies(root, box(0.08, 2.16, 1.05), mat('#2b6a63', 0.5), doors); copies(root, box(0.1, 2.34, 1.28), mat('#8a5632'), frames);
  copies(root, box(0.06, 0.95, 1.7), mat('#a9d3d6', 0.15, { emissive: '#5d8f94', emissiveIntensity: 0.25 }), panes); copies(root, box(0.1, 1.12, 1.9), mat('#8a5632'), sills);
  copies(root, box(0.42, 0.08, 2.1), mat('#9b5c34'), bench); copies(root, box(0.3, 0.4, 0.09), mat('#5e3a22'), bench.flatMap(([x, , z]) => [[x, 0.2, z - 0.8], [x, 0.2, z + 0.8]] as [number, number, number][]));
  const patch = canvasTexture(128, 128, (g) => { g.filter = 'blur(5px)'; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(10, 14); g.lineTo(92, 14); g.lineTo(118, 114); g.lineTo(36, 114); g.fill(); });
  copies(root, new THREE.PlaneGeometry(4.8, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: patch, color: '#ffce86', transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), shafts);
  // Trees and the building nobody has ever had a class in.
  const trunks: [number, number, number, number, number][] = [], crowns: [number, number, number, number, number][] = [];
  for (let i = 0; i < bays * 1.4; i++) {
    const z = z0 - i * 4.4, x = -8 - ((i * 7.3) % 9), s = 0.85 + ((i * 3.7) % 1) * 0.7;
    trunks.push([x, 0.9 * s, z, 0, s]);
    for (const [dx, dy, dz, k] of [[0, 3, 0, 1], [0.9, 2.5, 0.4, 0.7], [-0.8, 2.6, -0.5, 0.75]] as const) crowns.push([x + dx * s, dy * s, z + dz * s, i, s * k]);
  }
  copies(root, new THREE.CylinderGeometry(0.16, 0.24, 2.8, 8), mat('#7b4c2e'), trunks); copies(root, new THREE.IcosahedronGeometry(1.35, 2), mat('#5c8f49'), crowns);
  slab(3, 9, total + 60, mat('#e9b88a'), -30, 4);
  const far: [number, number, number][] = []; for (let i = 0; i < bays * 2; i++) for (const y of [2, 5.4]) far.push([-28.45, y, z0 - i * 3.6]);
  copies(root, box(0.1, 1.7, 1.5), mat('#8d5b4b'), far);

  const put = (m: THREE.Object3D, x: number, y: number, z: number, ry = -Math.PI / 2) => { m.position.set(x, y, z); m.rotation.y = ry; root.add(m); };
  const posters: [string[], string, string][] = [[['NO', 'RUNNING'], '#c2211c', '#fff4d8'], [['LATE', 'IS', 'ABSENT'], '#f6f0dc', '#1f3fd1'], [['SILENCE'], '#21463a', '#f6f0dc'], [['FEES', 'DUE', 'YESTERDAY'], '#ffd08a', '#17302f'], [['LOST:', 'MOTIVATION'], '#f6f0dc', '#c2211c'], [['THIS IS', 'NOT A', 'RACE TRACK'], '#c2211c', '#fff4d8']];
  let n = 0; each((z, i) => { if (i % 3 === 0 && z < 4 && z > -length + 6) { const [t, bg, ink] = posters[n++ % posters.length]!; put(sign(t, 1.05, 0.86, bg, ink), HALF - 0.05, 1.86, z + 1.7); } });
  put(sign(['WASHROOM'], 2.2, 0.55, '#1f3fd1', '#fff'), HALF - 0.06, 2.75, 1.2);
  // Finish: his door, at the end of everything.
  const end = new THREE.Group(); end.position.z = -length; root.add(end);
  const chequer = canvasTexture(256, 64, (g) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#f6f0dc' : '#17302f'; g.fillRect(x * 32, y * 32, 32, 32); } });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: chequer })); line.position.y = 0.014; end.add(line);
  const banner = sign(['ATTENDANCE'], 4.6, 0.8, '#c2211c', '#fff4d8'); banner.position.set(0, 2.88, 0); end.add(banner);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.6, CEIL, 0.2), mat('#efe2bd')); wall.position.set(0, CEIL / 2, -9); end.add(wall);
  const hole = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.1), new THREE.MeshBasicMaterial({ color: '#ffe4ad', fog: false })); hole.position.set(0, 1.35, -8.92); end.add(hole);
  for (const x of [-1.42, 1.42]) { const p = new THREE.Mesh(box(0.24, 2.9, 0.3), mat('#8a5632')); p.position.set(x, 1.4, -8.86); end.add(p); }
  const room = sign(['ROOM 8'], 1.7, 0.46, '#21463a', '#f6f0dc'); room.position.set(0, 3.1, -8.86); end.add(room);
  return { end };
}
