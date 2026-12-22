import * as T from 'three'
import { Batch, canvas, clockY, clockZ, quad, TAU, texture } from './model'

function dial() {
  const c = canvas(384,384)
  c.translate(192,192)
  c.fillStyle='#fff4d6'
  c.beginPath()
  c.arc(0,0,191,0,TAU)
  c.fill()
  c.fillStyle='#292123'
  c.font='bold 41px sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  for(let i=0;i<60;i++) {
    c.save()
    c.rotate(i*TAU/60)
    c.fillRect(-2,-183,4,i%5?8:19)
    c.restore()
    if(i%5===0)c.fillText(String(i/5||12),Math.sin(i*TAU/60)*136,-Math.cos(i*TAU/60)*136)
  }
  return texture(c)
}

export function fixtures(root:T.Group) {
  const trim = new Batch()
  trim.tube(0,clockY,-6.635,.275,.275,.19,'#39332e',Math.PI/2)
  trim.tube(0,clockY,-6.528,.25,.25,.032,'#bb864f',Math.PI/2)
  trim.tube(0,clockY,clockZ+.027,.017,.017,.024,'#9a2920',Math.PI/2)
  const face=quad(root,new T.MeshBasicMaterial({map:dial(),alphaTest:.5}),.469,.469,0,clockY,clockZ)
  function hand(w:number,h:number,z:number,color:string) {
    const b = new Batch()
    b.box(0,h*.35,0,w,h,.006,color)
    const m = b.build(root)
    m.position.set(0,clockY,clockZ+z)
    return m
  }
  const hour = hand(.022,.147,.007,'#221b1c'), minute=hand(.014,.207,.015,'#16181c')
  const second = hand(.006,.226,.022,'#c2160e')
  hour.rotation.z=-8*TAU/12
  const fans = [-1,1].map(s=>{
    const b = new Batch()
    b.tube(0,.26,0,.019,.019,.49,'#4d3c31')
    b.tube(0,.474,0,.095,.045,.097,'#62432d')
    b.tube(0,.106,0,.052,.12,.12,'#75503a')
    b.tube(0,.018,0,.158,.158,.093,'#543930')
    b.tube(0,-.028,0,.16,.136,.023,'#b8894a')
    b.tube(0,-.057,0,.125,.076,.047,'#573730')
    for (let i=0;i<3;i++) {
      const a=i*TAU/3
      b.box(.17*Math.cos(a),0,-.17*Math.sin(a),.177,.019,.079,'#cc9c58',.007,a)
      b.box(.536*Math.cos(a),.005,-.536*Math.sin(a),.673,.021,.165,'#6a4936',.01,a,.128)
      b.box(.265*Math.cos(a),-.012,-.265*Math.sin(a),.128,.013,.088,'#b18954',.006,a,.128)
    }
    const fan = b.build(root)
    fan.position.set(s*1.74,2.85,-3.19)
    return fan
  })
  const lights = [new Batch(),new Batch()]
  for(const sign of [-1,1]) {
    lights[sign===1?1:0].tube(sign*1.85,2.955,-6.55,.032,.032,1.62,'#fffbdf',0,Math.PI/2)
    for(const z of [-4.67,-1.7,1.55]) lights[0].tube(sign*2.28,3.235,z,.035,.035,1.6,'#f2faff',0,Math.PI/2)
  }
  const lamps=lights.map(b=>{ const m=new T.MeshBasicMaterial(); b.build(root,m); return m })
  trim.build(root)
  let backwards=0
  return (dt:number,time:number,progress:number,reverse:boolean,floor:boolean,warm:number,dark:number,front:boolean)=>{
    face.material.color.setRGB(1-dark*.92,1-dark*.84,1-dark*.62)
    backwards = reverse ? backwards+dt*26 : 0
    const minutes = progress*50-backwards
    hour.rotation.z=-(8+minutes/60)*TAU/12
    minute.rotation.z=-minutes*TAU/60
    second.rotation.z=-(reverse ? -time*.86 : progress*50)*TAU
    // The foreground desk obscures a floor fan from the front row.
    const stage=floor && front
    if(stage) fans[0].position.set(-1.41,.67,-6.08)
    else if(floor) fans[0].position.set(-.46,.525,-4.71)
    else fans[0].position.set(-1.74,2.85,-3.19)
    fans[0].scale.set(stage ? .75 : 1,1,stage ? .75 : 1)
    fans[0].rotation.x=floor?Math.PI:0
    fans[0].rotation.y+=dt*(1.53+warm*6)
    fans[1].rotation.y+=dt*(1.24+warm*6.5)
    const f=time%8.3
    const flicker=(f<.05 || (f>.164 && f<.22) || (f>.34 && f<.38)) ? .18 : 1
    lamps[0].color.setRGB(3.1,3.25,2.86).multiplyScalar(1-dark*.993)
    lamps[1].color.copy(lamps[0].color).multiplyScalar(flicker)
  }
}
