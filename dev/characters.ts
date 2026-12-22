import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createProfessor, createStudent } from '../src/characters';
import type { ProfState, Student } from '../src/contracts';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x21463a);
const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 20);
const orbit = new OrbitControls(camera, renderer.domElement);
const key = new THREE.DirectionalLight(0xffd49e, 2.75);
key.position.set(-4, 4, 3);
const rim = new THREE.DirectionalLight(0xffebce, 2.5);
rim.position.set(3, 2, -4);
scene.add(key, rim, new THREE.HemisphereLight(0xf7fbff, 0x91ada5, 1.85));
const professor = createProfessor();
const students: Student[] = Array.from({ length: 8 }, (_, i) => createStudent(i));
const crowd = new THREE.Group();
scene.add(professor.group, crowd);
const box = (parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({color}));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};
box(scene, 0, -0.05, 0, 12, 0.1, 12, 0x92917a);
const board = box(scene, 0, 1.6, -1.42, 9, 3.2, 0.04, 0x21463a);
const desks = students.map((student, i) => {
  const desk = new THREE.Group();
  box(desk, 0, 0.427, 0, 0.694, 0.046, 0.32, 0x8a5632);
  box(desk, 0, 0.738, 0.4, 0.694, 0.044, 0.45, 0x8a5632);
  desk.add(student.group);
  desk.position.x = i * 0.7;
  crowd.add(desk);
  return desk;
});
const select = (key: string) => document.getElementById(key) as HTMLSelectElement;
const input = (key: string) => document.getElementById(key) as HTMLInputElement;
const view = select('view');
const state = select('state');
const mood = select('mood');
const stats = document.querySelector('output')!;
const pause = document.querySelector('button')!;
const six = input('six');
const talk = input('talk');
let t = 0, frozen = false;
const target = new THREE.Vector3(0, 1.22, 3);
function setup() {
  const mode = view.value;
  const row = mode.startsWith('class');
  crowd.visible = row || mode === 'mate';
  board.visible = professor.group.visible = !crowd.visible;
  for (let i = 0; i < desks.length; i++) {
    desks[i].visible = !i || row;
    desks[i].position.x = 0.7 * (i - (row ? 3.5 : 0));
  }
  state.hidden = crowd.visible;
  mood.hidden = !crowd.visible;
  talk.parentElement!.hidden = six.parentElement!.hidden = crowd.visible;
  camera.fov = 36;
  orbit.target.set(0, 1.48, 0.09);
  camera.position.set(0, 1.53, 1.08);
  if (mode === 'full') {
    camera.position.set(0, 1.22, 3.05);
    orbit.target.set(0, 0.9, 0);
  } else if (mode === 'back row' || mode === 'front bench') {
    camera.fov = 64;
    camera.position.set(0, 1.22, mode === 'back row' ? 5.4 : 1.5);
    orbit.target.set(0, 1.22, 0);
  } else if (row) {
    const distance = Math.max(3.5, (9.3 * innerHeight) / innerWidth);
    camera.position.set(0, 1.38, mode === 'class' ? distance : -distance);
    orbit.target.set(0, 0.95, 0);
  } else if (mode === 'mate') {
    camera.position.set(1.29, 1.22, 0.41);
    orbit.target.set(0, 1.03, 0.22);
  }
  orbit.update();
  resize();
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
function simulate(dt: number) {
  t += dt;
  professor.setState(state.value as ProfState);
  professor.setSixFingers(six.checked);
  professor.lookAt(target.copy(camera.position), 0.84);
  professor.speak(talk.checked ? 0.5 + 0.46 * Math.sin(t * 17) : 0);
  professor.update(dt, t);
  for (const student of students) {
    student.setMood(mood.value as Parameters<Student['setMood']>[0]);
    student.update(dt, t);
  }
}
function draw(dt: number) {
  simulate(dt);
  renderer.render(scene, camera);
  stats.textContent = renderer.info.render.calls + ' draws · ' + renderer.info.render.triangles + ' triangles';
}
pause.onclick = () => {
  frozen = !frozen;
  pause.textContent = frozen ? 'Play' : 'Pause';
};
view.onchange = setup;
window.addEventListener('resize', resize);
setup();
await Promise.all([professor.ready, ...students.map(student => student.ready)]);
let last = performance.now();
renderer.setAnimationLoop(now => {
  draw(frozen ? 0 : Math.min((now - last) * 0.001, 0.05));
  last = now;
});
Object.assign(window, {
  rehearse(mode: string, pose: string, time: number, anomaly = false, cameraAt?: number[], focus?: number[], voice = true, elapsed = 2) {
    document.querySelector('section')!.hidden = true;
    document.querySelector('section')!.style.display = 'none';
    frozen = true;
    view.value = mode;
    mood.value = 'awake';
    state.value = pose === 'turning' ? 'writing' : 'lecturing';
    six.checked = anomaly;
    talk.checked = voice;
    setup();
    if (cameraAt) camera.position.fromArray(cameraAt);
    if (focus) orbit.target.fromArray(focus);
    orbit.update();
    draw(0);
    t = time - elapsed - 1.5;
    for (let i = 0; i < 90; i++) simulate(1 / 60);
    if (crowd.visible) mood.value = pose;
    else state.value = pose;
    const steps = Math.ceil(elapsed * 60);
    for (let i = 0; i < steps; i++) simulate(elapsed / steps);
    draw(0);
    return stats.textContent;
  },
});
