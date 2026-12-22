import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createProfessor } from '../src/characters/professor';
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
const students: Student[] = [];
const crowd = new THREE.Group();
scene.add(professor.group, crowd);
const box = (parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({color}));
  m.position.set(x, y, z);
  parent.add(m);
};
box(scene, 0, -0.05, 0, 12, 0.1, 12, 0x92917a);
box(scene, 0, 1.6, -1.42, 9, 3.2, 0.04, 0x21463a);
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
  crowd.visible = mode === 'class' || mode === 'mate';
  professor.group.visible = !crowd.visible;
  camera.fov = 36;
  orbit.target.set(0, 1.48, 0.09);
  camera.position.set(0, 1.53, 0.78);
  if (mode === 'full') {
    camera.position.set(0, 1.22, 3.05);
    orbit.target.set(0, 0.9, 0);
  } else if (mode === 'back row' || mode === 'front bench') {
    camera.fov = 64;
    camera.position.set(0, 1.22, mode === 'back row' ? 5.4 : 1.5);
    orbit.target.set(0, 1.22, 0);
  } else if (mode === 'class') {
    camera.position.set(0, 1.38, 3.35);
    orbit.target.set(0, 0.95, 0);
  } else if (mode === 'mate') {
    camera.position.set(0.92, 1.22, 0.04);
    orbit.target.set(0, 1.04, 0.15);
  }
  orbit.update();
  resize();
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
function draw(dt: number) {
  t += dt;
  professor.setState(state.value as ProfState);
  professor.setSixFingers(six.checked);
  professor.lookAt(target, 0.84);
  professor.speak(talk.checked ? 0.5 + 0.46 * Math.sin(t * 17) : 0);
  professor.update(dt, t);
  for (const student of students) {
    student.setMood(mood.value as Parameters<Student['setMood']>[0]);
    student.update(dt, t);
  }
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
  rehearse(mode: string, pose: string, time: number, anomaly = false, cameraAt?: number[], focus?: number[], voice = true) {
    document.querySelector('section')!.hidden = true;
    document.querySelector('section')!.style.display = 'none';
    frozen = true;
    view.value = mode;
    if (mode === 'class' || mode === 'mate') mood.value = pose;
    else state.value = pose;
    six.checked = anomaly;
    talk.checked = voice;
    setup();
    if (cameraAt) camera.position.fromArray(cameraAt);
    if (focus) orbit.target.fromArray(focus);
    orbit.update();
    t = time - 2;
    for (let i = 0; i < 120; i++) {
      t += 1 / 60;
      professor.setState(state.value as ProfState);
      professor.setSixFingers(anomaly);
      professor.speak(voice ? 0.5 + 0.46 * Math.sin(t * 17) : 0);
      professor.update(1 / 60, t);
      for (const student of students) {
        student.setMood(mood.value as Parameters<Student['setMood']>[0]);
        student.update(1 / 60, t);
      }
    }
    draw(0);
    return stats.textContent;
  },
});
