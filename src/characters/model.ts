import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
export type Parts = Map<string, THREE.BufferGeometry>;
const models = new Map<string, Promise<Parts>>();

export function loadModel(name: string): Promise<Parts> {
  let result = models.get(name);
  if (!result) {
    result = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/characters/${name}.glb`).then(({ scene }) => {
      const parts: Parts = new Map();
      scene.traverse(node => {
        if (node instanceof THREE.Mesh) parts.set(node.name, node.geometry);
      });
      return parts;
    });
    models.set(name, result);
  }
  return result;
}

// A zero-length position buffer keeps bounds queries safe while loading
// or if a scene manager traverses the fallback instead of the GLB.
export function emptySkin() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  geometry.setIndex([]);
  return new THREE.SkinnedMesh(geometry, matte);
}

export function joint(parent: THREE.Object3D, name: string, x = 0, y = 0, z = 0) {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}

export function fallback(parent: THREE.Object3D, color: number, x: number, y: number, z: number,
                         rx: number, ry: number, rz: number) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

export const damp = (a: number, b: number, speed: number, dt: number) => b + (a - b) * Math.exp(-dt * speed);

// A part is rigid unless it specifies a second joint and the Y interval
// over which the weight transfers from the second joint to the first.
export type Binding = [name: string, bone: number, tint?: number, blendWith?: number, lo?: number, hi?: number];

export function skinGeometry(parts: Parts, bindings: Binding[]) {
  let count = 0, indexCount = 0;
  for (const [name] of bindings) {
    const part = parts.get(name)!;
    count += part.attributes.position.count;
    indexCount += part.index!.count;
  }
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const colors = new Uint16Array(count * 3);
  const joints = new Uint8Array(count * 4);
  const weights = new Uint8Array(count * 4);
  const indices = new Uint16Array(indexCount);
  const tint = new THREE.Color();
  let offset = 0, cursor = 0;
  for (const [name, bone, hex = 0xffffff, blendWith, lo = 0, hi = 1] of bindings) {
    const part = parts.get(name)!;
    const { position: pos, normal: norm, color } = part.attributes;
    const index = part.index!;
    tint.setHex(hex);
    for (let i = 0; i < index.count; i++) indices[cursor++] = offset + index.getX(i);
    for (let i = 0; i < pos.count; i++, offset++) {
      const p = offset * 3, j = offset * 4;
      const y = pos.getY(i);
      position[p] = pos.getX(i);
      position[p + 1] = y;
      position[p + 2] = pos.getZ(i);
      normal[p] = norm.getX(i);
      normal[p + 1] = norm.getY(i);
      normal[p + 2] = norm.getZ(i);
      colors[p] = 65535 * tint.r * color.getX(i);
      colors[p + 1] = 65535 * tint.g * color.getY(i);
      colors[p + 2] = 65535 * tint.b * color.getZ(i);
      joints[j] = bone;
      joints[j + 1] = blendWith ?? 0;
      const blend = blendWith === undefined ? 1 : THREE.MathUtils.smoothstep(y, lo, hi);
      weights[j] = Math.round(255 * blend);
      weights[j + 1] = 255 - weights[j];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  return geometry;
}
