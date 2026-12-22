import * as T from 'three'
import { createClassroom } from '../src/classroom'
import type { AnomalyId, ClassroomFrame, Twist } from '../src/contracts'
import { LECTURES } from '../src/content/lectures'

const renderer = new T.WebGLRenderer({antialias:true})
renderer.toneMapping = T.ACESFilmicToneMapping
document.body.append(renderer.domElement)
const camera = new T.PerspectiveCamera(63,1,.025,50)
function resize() {
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize',resize)
const view = createClassroom(renderer)
const {scene} = view
const frame:ClassroomFrame = {day:1,twist:'none',headRoll:0,sleepiness:0,profX:0,profState:'writing',profSpeaking:0,progress:0,mateAsleep:false}
const cast = new T.Group()
scene.add(cast)
function standIn(p:T.Vector3,standing=false) {
  const h = standing ? 1.75 : 1.34
  const m = new T.Mesh(new T.CapsuleGeometry(.205,standing ? 1.065 : .34),new T.MeshLambertMaterial({color:standing?0xe9cd9d:0x51657b}))
  m.position.copy(p)
  m.position.y = h-(standing ? 1.013 : .605)
  const head = new T.Mesh(new T.SphereGeometry(.151),new T.MeshLambertMaterial({color:standing?0xb87546:0x302425}))
  head.position.copy(p)
  head.position.y = h-.145
  cast.add(m,head)
  return [m,head]
}
for (const s of [...view.seats,view.mateSeat]) standIn(s.position)
const teacher=standIn(new T.Vector3(frame.profX,0,-5.4),true)
const modes:Twist[]=['none','warmFan','frontBench','projector','exam']
const anomalies:AnomalyId[]=['boardMirrored','clockBackwards','fishOutside','fanUpsideDown','sixFingers','studentsFacingYou']
const mode = document.querySelector<HTMLSelectElement>('#mode')!
const wrong = document.querySelector<HTMLSelectElement>('#wrong')!
const info = document.querySelector('span')!
for (const v of modes) mode.add(new Option(v))
for (const v of ['normal',...anomalies]) wrong.add(new Option(v))
function reset() {
  camera.position.set(0,1.22,frame.twist==='frontBench'?-3.4:0)
  camera.rotation.set(frame.twist==='frontBench' ? .033 : -.045,0,0,'YXZ')
}
function change(){
  frame.twist=modes[mode.selectedIndex]
  const l=LECTURES[mode.selectedIndex]
  frame.day=l?.day??5
  view.writeBoard(l?.title??'Friday · Final exam',l?.facts.slice(0,4).map(f=>f.note)??['No talking','Time allowed: 50 minutes'])
  reset()
}
mode.onchange=change
wrong.onchange=()=>view.setAnomaly(anomalies[wrong.selectedIndex-1]??null)
document.querySelector('#eye')!.addEventListener('click',reset)
document.querySelector('#cast')!.addEventListener('click',()=>cast.visible=!cast.visible)
renderer.domElement.onpointermove=e=>{
  if(e.buttons) {
    camera.rotation.y-=e.movementX*.004
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-e.movementY*.004,-1.4,1.4)
  }
}
window.onkeydown=e=>{
  if(e.key==='h') document.querySelector('nav')!.hidden=!document.querySelector('nav')!.hidden
}
change()
await view.ready
let last=performance.now(), n=0, mark=last
renderer.setAnimationLoop(ms=>{
  const dt=Math.min(.1,(ms-last)*.001)
  last=ms
  frame.progress=(ms%95000)/95000
  frame.profX=2.34*Math.sin(ms*.00051)
  teacher[0].position.x=teacher[1].position.x=frame.profX
  view.update(dt,ms/1000,frame)
  renderer.render(scene,camera)
  n++
  if(ms-mark>1000){
    info.textContent=Math.round(1000*n/(ms-mark))+' fps · '+renderer.info.render.calls+' draws · '+renderer.info.render.triangles+' triangles'
    n=0
    mark=ms
  }
})
Object.assign(window,{lab:{view,camera,renderer,frame,cast,mode,wrong,change}})
