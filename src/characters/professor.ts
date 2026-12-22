import * as THREE from 'three';
import type { CreateProfessor, ProfState } from '../contracts';
import { damp, emptySkin, fallback, joint, loadModel, matte, skinGeometry, type Binding } from './model';

const { sin, cos, PI } = Math;
const { clamp, smoothstep } = THREE.MathUtils;
const down = new THREE.Vector3(0, -1, 0);
const frames = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.23, metalness: 0.18 });
const sparkle = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6, 6), side: THREE.DoubleSide });

function glint() {
  const points: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    const r = i % 2 ? 0.007 : 0.06;
    points.push(r * cos(a), r * sin(a), 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex([0, 1, 7, 1, 2, 3, 3, 4, 5, 5, 6, 7, 1, 3, 5, 1, 5, 7]);
  return new THREE.Mesh(g, sparkle);
}

// A narrow moving reflection painted across both curved lens silhouettes.
// It costs one transparent draw and needs no environment map or scene copy.
function lenses() {
  const rgba = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const u = (i - 128) / 256;
    const broad = Math.exp(-900 * u * u);
    const fine = Math.exp(-13000 * (u - 0.052) ** 2);
    rgba.set([203, 241, 249, 14 + Math.round(220 * broad + 125 * fine)], i * 4);
  }
  const map = new THREE.DataTexture(rgba, 256, 1);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  const curve = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), 0.48);
  for (const side of [-1, 1]) {
    const first = positions.length / 3;
    for (let i = 0; i < 40; i++) {
      const a = (i * PI) / 20;
      const y = 0.051 * curve(sin(a));
      const x = 0.06 * curve(cos(a)) + side * y * 0.04;
      positions.push(side * 0.0694 + x, 0.125 + y, 0.1615 - side * x * 0.12);
      uv.push(0.5 + (x - y * 0.53) * 3.24 + side * 0.018, 0.5);
      if (i > 1) indices.push(first, first + i - 1, first + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  return { mesh: new THREE.Mesh(g, material), map, material };
}

function arm(parent: THREE.Bone, side: number) {
  const shoulder = joint(parent, 'Shoulder', side * 0.19, 0.30);
  const elbow = joint(shoulder, 'Elbow', 0, -0.27);
  const wrist = joint(elbow, 'Wrist', 0, -0.265);
  const axis = new THREE.Vector3();
  const fore = new THREE.Quaternion();
  const handAngle = new THREE.Euler(0, 0, 0, 'YXZ');
  const handRotation = new THREE.Quaternion();

  // Forearm and palm directions are specified in chest space so that a bent
  // elbow never changes the target of the chalk, palm or pointing finger.
  function pose(x: number, y: number, z: number, fx: number, fy: number, fz: number,
                pitch: number, yaw: number, roll: number) {
    shoulder.quaternion.setFromUnitVectors(down, axis.set(x, y, z).normalize());
    fore.setFromUnitVectors(down, axis.set(fx, fy, fz).normalize());
    elbow.quaternion.copy(shoulder.quaternion).invert().multiply(fore);
    handRotation.setFromEuler(handAngle.set(pitch, yaw, roll));
    wrist.quaternion.copy(fore).invert().multiply(handRotation);
  }
  return { shoulder, elbow, wrist, pose };
}

export const createProfessor: CreateProfessor = () => {
  const group = new THREE.Group();
  group.name = 'Professor';
  const model = emptySkin();
  group.add(model);
  const feet = joint(model, 'Pivot');
  const body = joint(feet, 'Waist', 0, 0.98);
  const head = joint(body, 'Head', 0, 0.465, 0.061);
  const eyes = joint(head, 'Gaze', 0, 0.1275, 0.119);
  const top = joint(head, 'Upper', 0, 0.1275, 0.1088);
  const bottom = joint(head, 'Lower', 0, 0.1275, 0.1088);
  const lips = joint(head, 'Jaw', 0, 0.0105, 0.119);
  const whiskers = joint(head, 'Moustache', 0, 0.052, 0.135);
  const brows = [-1, 1].map(s => joint(head, 'Brow', s * 0.065, 0.2, 0.135));
  const left = arm(body, 1);
  const right = arm(body, -1);
  const hand = left.wrist;
  // A single forgiving target stays centred on the palm, independent of
  // finger mesh swaps. Material visibility keeps it out of all passes.
  const hit = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.name = 'HandTarget';
  hit.position.set(0, 0.096, 0.008);
  hit.scale.set(0.119, 0.124, 0.056);
  hand.add(hit);
  const open = joint(hand, 'Palm');
  const point = joint(hand, 'Index');
  const six = joint(hand, 'SixDigits');
  const star = glint();
  const glass = lenses();
  head.add(star);
  star.visible = point.visible = six.visible = false;
  const aim = new THREE.Vector3(0, 1.22, 5);
  const relative = aim.clone();
  let state: ProfState = 'lecturing';
  let anomaly = false, weight = 1, voice = 0;
  let gazeX = 0, gazeY = 0, speech = 0, age = 0;
  let write = 0, stare = 0, ask = 0, rage = 0, raise = 0, turn = 0;
  let startYaw = 0, startZ = 0;

  // Bind before the asynchronous load, while all joints are at rest.
  // Preserve separate meshes for specular frames and raycastable hands.
  const bones: THREE.Bone[] = [];
  const skin: Binding[] = [];
  function bind(name: string, bone: THREE.Bone, secondary?: THREE.Bone, lo?: number, hi?: number) {
    skin.push([name, bones.push(bone) - 1, undefined, secondary ? bones.indexOf(secondary) : undefined, lo, hi]);
  }
  bind('Legs', feet);
  bind('Shirt', body, feet, 0.986, 1.115);
  bind('Face', head);
  bind('Eyes', eyes);
  bind('UpperLid', top);
  bind('LowerLid', bottom);
  bind('Mouth', lips);
  bind('Whiskers', whiskers);
  for (let i = 0; i < 2; i++) {
    const a = i ? left : right;
    bind('Brow' + i, brows[i]);
    const elbow = bones.push(a.elbow) - 1;
    bind('Sleeve' + i, a.shoulder);
    skin.push(['Forearm' + i, bones.indexOf(a.shoulder), undefined, elbow, 0.95, 1.07]);
  }
  model.bind(new THREE.Skeleton(bones));
  model.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.91, -0.22), 1.39);
  model.castShadow = true;
  const ready = loadModel('professor').then(parts => {
    model.boundingBox = null;
    model.geometry = skinGeometry(parts, skin);
    function mount(parent: THREE.Bone, name: string, x = 0, y = 0, z = 0) {
      const mesh = new THREE.Mesh(parts.get(name)!, name === 'Frames' ? frames : matte);
      mesh.position.set(-x, -y, -z);
      mesh.name = name;
      mesh.castShadow = true;
      parent.add(mesh);
    }
    mount(head, 'Frames', 0, 1.445, 0.061);
    head.add(glass.mesh);
    mount(right.wrist, 'Chalk');
    mount(open, 'Open');
    mount(point, 'Point');
    mount(six, 'Six');
  }).catch(() => {
    fallback(body, 0xd8e6cd, 0, 0.17, 0, 0.2, 0.24, 0.12);
    fallback(head, 0xc8794d, 0, 0.12, 0, 0.15, 0.17, 0.14);
    fallback(whiskers, 0x322429, 0, 0, 0, 0.14, 0.032, 0.04);
    for (const s of [-1, 1]) {
      fallback(feet, 0x73503b, s * 0.09, 0.49, 0, 0.085, 0.49, 0.09);
      fallback(eyes, 0x1a1511, s * 0.06, 0, 0.018, 0.022, 0.025, 0.02);
    }
    for (const a of [left, right]) {
      fallback(a.shoulder, 0xd8e6cd, 0, -0.125, 0, 0.07, 0.17, 0.07);
      fallback(a.elbow, 0xc8794d, 0, -0.13, 0, 0.04, 0.17, 0.04);
      fallback(a.wrist, 0xc8794d, 0, 0.04, 0, 0.06, 0.06, 0.04);
    }
    for (let i = 0; i < 6; i++) {
      const angle = (i - 2.5) * 0.32;
      fallback(six, 0xc8794d, 0.12 * sin(angle), 0.05 + 0.1 * cos(angle), 0, 0.012, 0.06, 0.012).rotation.z = -angle;
    }
  });

  const character: ReturnType<CreateProfessor> = {
    group, hand: hit, ready,
    setState(next) {
      if (next === state) return;
      state = next;
      age = 0;
      startYaw = feet.rotation.y;
      startZ = feet.position.z;
    },
    setSixFingers(on) { anomaly = on; },
    speak(level) { voice = clamp(level, 0, 1); },
    lookAt(target, strength) {
      aim.copy(target);
      weight = clamp(strength, 0, 1);
    },
    update(dt, time) {
      age += dt;
      const t = time;
      const writing = state === 'writing' && !anomaly;
      write = damp(write, +writing, 11, dt);
      stare = damp(stare, +(state === 'staring'), 11, dt);
      ask = damp(ask, +(state === 'asking'), 11, dt);
      rage = damp(rage, +(state === 'angry'), 11, dt);
      raise = damp(raise, +anomaly, 13, dt);
      speech = damp(speech, voice, 26, dt);
      const urgent = Math.max(stare, ask, rage, raise);
      const still = 1 - Math.max(write, urgent);
      // Take one step toward the board. When challenged, plant the feet
      // before bringing the shoulders round, with the eyes leading.
      const turning = state === 'turning' && !anomaly;
      if (turning) {
        turn = 1 - smoothstep(age, 0.06, 1.05);
        feet.rotation.y = startYaw * turn;
        feet.position.z = startZ * turn;
      } else {
        turn = 0;
        feet.rotation.y = damp(feet.rotation.y, writing ? PI : 0.65 * gazeX * raise, 7.2, dt);
        feet.position.z = damp(feet.position.z, writing ? -0.713 : 0, 8.1, dt);
      }
      const pivot = turn * (1 - turn) * 4;
      group.worldToLocal(relative.copy(aim));
      relative.y -= 1.57;
      const yaw = clamp(Math.atan2(relative.x, relative.z), -1.16, 1.16);
      const pitch = clamp(-Math.atan2(relative.y, Math.hypot(relative.x, relative.z)), -0.5, 0.5);
      const track = weight * (1 - write) * (1 - turn);
      gazeX = damp(gazeX, yaw * track, 12, dt);
      gazeY = damp(gazeY, pitch * track, 12, dt);
      const shake = rage * sin(t * 56);
      const sway = sin(t * 1.34) * still;
      const gesture = sin(t * 3.9) * 0.5 + 0.5;
      const recoil = state === 'staring' ? 0.078 * Math.exp(-5.4 * age) * sin(age * 18) : 0;
      const lean = 0.055 + 0.29 * stare - recoil + 0.14 * ask + 0.18 * rage + 0.008 * cos(t * 2);
      body.rotation.set(lean, gazeX * 0.32 + 0.1 * sway - 0.48 * pivot + 0.09 * write,
        sway * 0.052 + shake * 0.018, 'YXZ');
      body.position.x = -0.012 * sway + 0.004 * shake;
      head.rotation.set(-lean * 0.76 + gazeY * 0.81 + 0.11 * stare - 0.15 * write
        + 0.05 * sin(t * 4.3) * still - 0.03 * shake,
        gazeX * 0.57 * (1 - raise) - 0.61 * pivot - 0.28 * write + 0.14 * sin(t * 1.71) * still + 0.032 * shake,
        -0.056 * still + 0.07 * ask - 0.085 * stare + 0.024 * shake, 'YXZ');
      eyes.position.x = 0.0054 * gazeX * (1 - raise) + 0.003 * sin(2 * t) * still;
      eyes.position.y = 0.1275 - 0.006 * gazeY + 0.004 * stare;
      const blink = Math.pow(Math.max(0, cos(1.95 * t + 0.48 * sin(t * 2.4))), 240) * (1 - stare);
      eyes.position.z = 0.119 - blink * 0.012;
      top.rotation.x = -(0.62 + 0.2 * ask - 0.26 * stare - 0.32 * rage) * (1 - blink);
      bottom.rotation.x = (1.04 - 0.25 * rage) * (1 - blink);
      lips.scale.y = 0.16 + 0.84 * speech;
      lips.position.y = 0.011 - 0.007 * speech;
      whiskers.position.y = 0.052 + 0.008 * speech + 0.004 * rage * sin(68 * t);
      whiskers.rotation.z = 0.026 * speech * sin(18 * t) + 0.064 * shake;
      for (let i = 0; i < 2; i++) {
        const s = i * 2 - 1;
        brows[i].rotation.z = s * (0.28 * stare + 0.36 * rage - 0.07 * still + 0.04 * shake);
        brows[i].position.y = 0.2 + speech * 0.004 - 0.017 * stare - 0.021 * rage +
          (i ? 0.018 : -0.009) * ask + 0.004 * sway * s;
      }
      const flash = state !== 'staring' ? 0 : stare * Math.max(0, sin(Math.min(PI, Math.max(0, age - 0.16) * 10)));
      glass.material.opacity = 0.24 + 0.73 * flash;
      glass.map.offset.x = flash > 0.005 ? 0.31 - (age - 0.16) * 1.98 : 0.187 + 0.048 * sin(t * 1.62) + 0.048 * gazeX;
      star.visible = flash > 0.005;
      if (star.visible) {
        star.scale.setScalar(flash);
        star.position.set(0.08 + 0.018 * flash, 0.158, 0.174);
        star.rotation.z = age * 2.4;
      }

      const chalkBeat = gesture * still;
      const lift = write + rage * 0.72;
      right.pose(-0.32 - 0.15 * write * sin(t * 2), -0.93 + 1.14 * lift + 0.32 * chalkBeat,
        0.27 + 0.61 * lift + 0.26 * chalkBeat, 0.2 - 0.54 * lift + 0.16 * write * sin(t * 8.8),
        -0.09 + 0.88 * chalkBeat + 0.55 * write + 0.17 * write * sin(t * 14) + 0.84 * rage,
        0.79 - 0.51 * rage, 1.36 - 0.84 * write - 0.86 * rage, -0.77 - 0.8 * write, -0.22 * chalkBeat);

      const other = 1 - raise;
      const pointing = ask * other;
      const wave = still * (1 - gesture);
      left.pose(0.29 + 0.2 * raise + 0.13 * pointing, -0.92 + 0.59 * raise + 1.04 * pointing + 0.25 * wave,
        0.13 + 0.66 * raise + 0.9 * pointing + 0.28 * wave, 0.12 + 0.13 * raise - (0.22 - 0.54 * gazeX) * pointing,
        -0.79 + 1.7 * raise + 0.86 * pointing + 0.91 * wave, 0.34 + 0.67 * pointing + 0.55 * wave,
        other * (2.77 - 1.57 * ask - 1.41 * wave) - 0.55 * lean * raise, -0.15 - 1.06 * wave - (0.14 - 0.68 * gazeX) * pointing, -0.17 * other + 0.07 * pointing);
      const abnormal = raise > 0.5;
      six.visible = abnormal;
      point.visible = !abnormal && ask > 0.45;
      open.visible = !abnormal && !point.visible;
      hand.scale.setScalar(1 + 0.57 * raise);
    },
  };
  character.update(0, 1);
  return character;
};
