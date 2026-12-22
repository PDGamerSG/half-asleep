import { contacts, details } from './details'
import { air } from './air'
import { courtyard } from './windows'
import { desk } from './desk'
import * as T from 'three'
import type { AnomalyId, CreateClassroom } from '../contracts'
import { architecture, clockY, clockZ, release, rows } from './model'
import { blackboard } from './board'
import { fixtures } from './fixtures'

const seat = (x:number,z:number)=>({position:new T.Vector3(x,0,z), rotationY:Math.PI})

export const createClassroom:CreateClassroom = () => {
  const scene = new T.Scene(), root = new T.Group()
  scene.add(root)
  const sun = new T.DirectionalLight(0xffd08a,2.45)
  sun.position.set(-5,2.7,2.9)
  const sky = new T.HemisphereLight(0xc4e4ed,0xcb9a77,1.55)
  root.add(sun,sky)
  const lighting = new T.Vector2()
  const room = architecture(root,lighting)
  const updateContacts = contacts(root)
  const board = blackboard(root)
  const updateFixtures = fixtures(root)
  let updateDesk: ReturnType<typeof desk> | undefined
  const updateWindows=courtyard(root)
  const updateAir=air(root)
  const seats = rows.flatMap((z,i)=>[-1,1].flatMap(s=>
    (i===0 ? [1.23,2.4,3.56] : [1.36,2.66]).map(x=>seat(x*s,z))))
  let anomaly: AnomalyId|null = null
  const bounds = {
    clockBackwards: new T.Box3(new T.Vector3(-.85,clockY-.6,clockZ-.32), new T.Vector3(.85,clockY+.6,clockZ+.38)),
    fanUpsideDown: new T.Box3(new T.Vector3(-1.6,0,-5.76),new T.Vector3(.74,1.05,-3.6)),
    boardMirrored: new T.Box3(new T.Vector3(-3,.75,-6.8),new T.Vector3(3,2.72,-6.34)),
    fishOutside: new T.Box3(new T.Vector3(-7,.5,-6.6),new T.Vector3(-4.55,3.25,2.6))
  }
  let warm=0,dark=0,cold=0,front=false
  const stageFan = new T.Box3(new T.Vector3(-2.45,0,-6.8),new T.Vector3(-.38,1.16,-5.2))
  const tint = new T.Color()
  const materials: T.MeshBasicMaterial[]=[]
  const hit = new T.Vector3()
  let disposed=false
  // Wait for the handwriting face before rasterising the notebook and carvings.
  const stationery=board.ready.then(()=>{
    if(disposed) return
    updateDesk=desk(root)
    details(root)
  }).catch(()=>{})
  const ready=Promise.all([room.ready,stationery]).then(()=>{
    root.traverse(o=>{
      if(o instanceof T.Mesh && o.material.vertexColors) materials.push(o.material)
    })
  })
  return {
    scene,ready,seats,mateSeat:seat(1.03,0),
    writeBoard:board.write,
    setAnomaly(id) { anomaly=id },
    hitAnomaly(ray) {
      if(!anomaly || anomaly==='sixFingers' || anomaly==='studentsFacingYou')return false
      const target = front && anomaly==='fanUpsideDown' ? stageFan : bounds[anomaly]
      if(!ray.ray.intersectBox(target,hit)) return false
      const distance=hit.distanceTo(ray.ray.origin)
      return distance>=ray.near && distance<=ray.far
    },
    update(dt,time,frame) {
      front=frame.twist==='frontBench'
      const k=1-Math.exp(-dt*4)
      warm+=((frame.twist==='warmFan'?1:0)-warm)*k
      dark+=((frame.twist==='projector'?1:0)-dark)*k
      cold+=((frame.twist==='exam'?1:0)-cold)*k
      tint.setRGB(1+warm*.34-cold*.31-dark*.967,1-warm*.09-dark*.902,1-warm*.38+cold*.4-dark*.694)
      for(let i=0;i<materials.length;i++) materials[i].color.copy(tint)
      sun.intensity=(2.45+warm*.5-cold*1.6)*(1-dark*.92)
      sky.intensity=1.55+cold*.74-dark*.89
      sky.color.setRGB(.57-dark*.48,.78-dark*.54,.89)
      lighting.set(dark,cold)
      updateContacts(frame.profX,anomaly==='fanUpsideDown',front)
      updateDesk?.(time,front,cold,tint)
      updateAir(time,warm,dark,anomaly==='fishOutside' ? 1.12 : cold)
      updateWindows(time,dark,anomaly==='fishOutside',warm)
      board.update(dt,time,anomaly==='boardMirrored',dark)
      updateFixtures(dt,time,frame.progress,anomaly==='clockBackwards',anomaly==='fanUpsideDown',warm,dark,front)
    },
    dispose(){
      disposed=true
      room.stop()
      release(root)
      root.removeFromParent()
      materials.length=0
    }
  }
}
