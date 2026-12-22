import * as THREE from 'three';
import type { CreateStudent, Student } from '../contracts';
import { damp, emptySkin, fallback, joint, loadModel, skinGeometry, type Binding, type Parts } from './model';

const { PI, sin, cos, abs } = Math;
const { smoothstep } = THREE.MathUtils;
type Mood = Parameters<Student['setMood']>[0];
const enum Link { Seat, Back, Head, Eyes, Elbow, Drop, Pool, Sleeve0, Sleeve1, Rest, Hair }

const wardrobe = [
  [0xb66842, 0x346977, 0x000000, 'Hood Strings Cans Cap Fringe MateFace Band0 Band1 Drool Puddle'],
  [0x995332, 0xd78e38, 0x000000, 'Kurta BraidTrim Cap Tidy Plait Specs'],
  [0xd08a5c, 0x853e4b, 0x000000, 'Knit Stripes Cap Tidy Bun'],
  [0xbc7448, 0x456287, 0xe58b35, 'Knit Turban Specs'],
  [0x84472f, 0xd0784e, 0x000000, 'Hood Strings Cap Curls'],
  [0xc88458, 0x455e50, 0xba6372, 'Kurta BraidTrim Scarf Drape'],
  [0xaa5b39, 0x7c678c, 0x000000, 'Knit Cap Tidy Pony Specs'],
  [0x9d583a, 0xa23e35, 0x000000, 'Hood Strings Cap Fringe'],
] as const;
const common = 'Jeans Torso Neck Skin Features Blink Upper0 Upper1 Arm0 Arm1 Hand0 Hand1 ';
const headParts = new Set(['Skin', 'Features', 'MateFace', 'Cap', 'Fringe', 'Specs', 'Bun', 'Tidy', 'Curls', 'Turban', 'Scarf']);
const fabric = new Set(['Torso', 'Upper0', 'Upper1', 'Arm0', 'Arm1', 'Hood', 'Knit', 'Kurta']);
const tintSkin = new Set(['Neck', 'Skin', 'Hand0', 'Hand1']);
const variants = new Map<number, THREE.BufferGeometry>();

// One indexed, skinned draw per seat. Build each outfit once, then all copies
// share vertex buffers and material, retaining independent bone transforms.
function outfit(parts: Parts, variant: number, standing: boolean) {
  const key = standing ? variant + 100 : variant, cached = variants.get(key);
  if (cached) return cached;
  const [skin, cloth, accent, accessories] = wardrobe[variant];
  // Standing students bring their own legs.
  const names = (common + accessories).split(' ').filter((n) => !standing || n !== 'Jeans');
  const bindings = names.map<Binding>(name => {
    const hair = name === 'Plait' || name === 'Pony';
    let bone = headParts.has(name) || hair ? Link.Head : Link.Back;
    if (name === 'Jeans') bone = Link.Seat;
    if (name === 'Arm1' || name === 'Hand1') bone = Link.Elbow;
    if (name === 'Arm0' || name === 'Hand0') bone = Link.Rest;
    if (name === 'Upper0' || name === 'Band0') bone = Link.Sleeve0;
    if (name === 'Upper1' || name === 'Band1') bone = Link.Sleeve1;
    if (name === 'Blink') bone = Link.Eyes;
    if (name === 'Drool') bone = Link.Drop;
    if (name === 'Puddle') bone = Link.Pool;
    const tint = tintSkin.has(name) ? skin : fabric.has(name) ? cloth :
      name === 'Scarf' || name === 'Drape' || name === 'Turban' ? accent : 0xffffff;
    return hair ? [name, bone, tint, Link.Hair, 0.92, 1.15] : [name, bone, tint];
  });
  const geometry = skinGeometry(parts, bindings);
  variants.set(key, geometry);
  return geometry;
}

let seatNumber = 0;
export const createStudent: CreateStudent = (variant, standing = false) => {
  // Keep the benchmate unique even when a caller passes raw seat numbers.
  variant = Math.abs(Math.trunc(variant));
  if (variant) variant = 1 + (variant - 1) % (wardrobe.length - 1);
  const mate = variant === 0;
  const group = new THREE.Group();
  group.name = mate ? 'Benchmate' : 'Student ' + variant;
  const model = emptySkin();
  const seat = joint(model, 'Seat');
  const back = joint(seat, 'Back', 0, 0.58, 0);
  const head = joint(back, 'Head', 0, 0.495, 0.035);
  const eyes = joint(head, 'Lids', 0, 0.106, 0.099);
  const elbow = joint(seat, 'Elbow', 0.15, 0.79, 0.38);
  const rest = joint(seat, 'Rest');
  const hair = joint(back, 'Hair', 0, 0.495, 0.035);
  const sleeves = [-1, 1].map(side => joint(seat, 'Sleeve', side * 0.1845, 0.98));
  const drop = joint(seat, 'Drop');
  const pool = joint(seat, 'Pool');
  model.bind(new THREE.Skeleton([seat, back, head, eyes, elbow, drop, pool, ...sleeves, rest, hair]));
  model.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.72, 0.17), 0.85);
  group.add(model);
  const phase = (++seatNumber * 2.39996) % (2 * PI);
  let mood: Mood = 'awake';
  let nap = 0, nod = 0, stare = 0, shove = 0, age = 0, facing = PI;
  const target = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const viewer = new THREE.Vector3(0, 1.22, 0);
  // Capture the active eye for the next tick, including front-bench day.
  model.onBeforeRender = (_renderer, _scene, camera) => {
    viewer.setFromMatrixPosition(camera.matrixWorld);
  };
  const ready = loadModel('students').then(parts => {
    model.boundingBox = null;
    model.geometry = outfit(parts, variant, standing);
  }).catch(() => {
    const [skin, cloth] = wardrobe[variant];
    fallback(back, cloth, 0, 0.2, 0, 0.19, 0.26, 0.13);
    fallback(head, skin, 0, 0.12, 0, 0.13, 0.14, 0.12);
    fallback(head, 0x251c24, 0, 0.19, -0.035, 0.14, 0.09, 0.12);
    for (const s of [-1, 1]) {
      fallback(eyes, 0x17111a, s * 0.054, 0, 0.016, 0.015, 0.018, 0.013);
      fallback(seat, cloth, s * 0.18, 0.82, 0.2, 0.068, 0.065, 0.16);
      if (!standing) fallback(seat, 0x3d4b62, s * 0.1, 0.52, 0.17, 0.09, 0.08, 0.25);
    }
  });

  const character: ReturnType<CreateStudent> = {
    group, ready,
    setMood(next) {
      if (mood === next) return;
      mood = next;
      age = 0;
    },
    update(dt, time) {
      age += dt;
      const t = time + phase;
      nap = damp(nap, +(mood === 'asleep'), 6.8, dt);
      nod = damp(nod, +(mood === 'nodding'), 9, dt);
      stare = damp(stare, +(mood === 'staring'), 8, dt);
      shove = damp(shove, +(mood === 'nudge'), 15, dt);
      const idle = 1 - Math.max(nap, stare, shove);
      const sag = nod * (0.54 - 0.46 * cos(t * 2.5));
      const jab = shove * (0.62 - 0.38 * cos(age * 14));
      const breath = sin(2.07 * t) * 0.009;
      back.rotation.x = (0.074 + breath) * idle + 0.837 * nap + 0.22 * sag;
      back.rotation.z = 0.016 * sin(t) * idle - 0.09 * jab;
      elbow.position.set(0.15 + 0.061 * jab + 0.042 * nap, 0.79 + 0.01 * jab, 0.38 + 0.049 * nap);
      elbow.rotation.y = -0.62 * jab;
      rest.position.set(-0.036 * nap, 0, 0.05 * nap);
      if (standing) {
        // Arms out, for balance. It does not help.
        const flap = sin(time * 9 + phase) * 0.05 + (character.flail ?? 0) * sin(time * 24) * 0.12;
        rest.position.set(-0.1, 0.13 + flap, -0.02); elbow.position.x += 0.1; elbow.position.y += 0.13 - flap; elbow.position.z -= 0.02;
      }
      for (let i = 0; i < 2; i++) {
        const sleeve = sleeves[i], side = i * 2 - 1;
        sleeve.position.set(side * 0.1845, 0.4, 0).applyQuaternion(back.quaternion).add(back.position);
        if (i) target.set(0.069, 0.034, -0.211).applyQuaternion(elbow.quaternion).add(elbow.position);
        else target.set(-0.219, 0.824, 0.169).add(rest.position);
        target.sub(sleeve.position);
        sleeve.scale.y = target.length() / 0.222;
        sleeve.quaternion.setFromUnitVectors(down, target.normalize());
      }
      if (stare > 0.001) {
        group.worldToLocal(target.copy(viewer));
        if (abs(target.x) + abs(target.z) > 0.05) {
          const angle = Math.atan2(target.x, target.z);
          facing = angle + 2 * PI * Math.round((facing - angle) / (2 * PI));
          if (facing > PI + 0.35) facing -= 2 * PI;
        }
      }
      // Carry long hair around with the stare, but let it hang down the
      // back during a nod. Otherwise the ends poke through the sweater.
      hair.rotation.y = facing * stare;
      head.position.y = 0.495 + 0.012 * stare;
      head.rotation.set((-0.105 + 0.044 * sin(1.35 * t)) * idle + 0.52 * sag + 0.623 * nap,
        0.11 * sin(t * 0.81) * idle + 0.98 * nap + 0.79 * shove + facing * stare,
        0.044 * cos(t * 1.6) * idle - 0.044 * jab, 'XYZ');
      const blink = Math.pow(Math.max(0, cos(1.81 * t)), 190);
      const closed = Math.max(nap, sag, blink * idle);
      eyes.position.z = 0.099 - 0.039 * closed;
      eyes.scale.set(1, 1 - closed * 0.998, 1 - 0.96 * closed);
      if (mate) {
        const flow = smoothstep(nap, 0.87, 0.999);
        drop.position.set(0.016, 0.041, 0.108).applyQuaternion(head.quaternion).add(head.position)
          .applyQuaternion(back.quaternion).add(back.position);
        const width = flow * (0.91 + 0.09 * cos(t * 3.1));
        drop.scale.set(width, flow * Math.max(0, drop.position.y - 0.76) / 0.057, width);
        pool.position.set(drop.position.x, 0.761, drop.position.z);
        pool.scale.setScalar(flow);
      }
    },
  };
  character.update(0, 1);
  return character;
};
