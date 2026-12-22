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
