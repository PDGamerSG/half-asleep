import * as T from 'three'
import { Batch, canvas, quad, randomStream, TAU, texture, windows } from './model'

function campus() {
  const c=canvas(1024,512), rnd=randomStream(55)
  const sky=c.createLinearGradient(0,0,0,440)
  sky.addColorStop(0,'#9bc6d2')
  sky.addColorStop(.43,'#ffe5ac')
  sky.addColorStop(.72,'#ffefbb')
  sky.addColorStop(1,'#c6ba8a')
  c.fillStyle=sky
  c.fillRect(0,0,1024,512)
  for(const [x,y,w] of [[0,200,350],[326,236,348],[679,178,356]]) {
    c.fillStyle='#deb487'
    c.fillRect(x,y,w,318)
    for(let j=0;j<4;j++) {
      c.fillStyle='#ffdab2'
      c.fillRect(x-4,y+j*46,w+8,6)
      for(let i=0;i<11;i++) {
        c.fillStyle='#779294'
        c.fillRect(x+7+i*31,y+9+j*46,21,30)
        c.fillStyle='#d6b98e'
        c.fillRect(x+16+i*31,y+9+j*46,2,30)
      }
      c.fillStyle='#efc297'
      c.fillRect(x,y+j*46+33,w,12)
    }
    c.fillStyle='#ba9980'
    c.fillRect(x+56,y-20,45,20)
    c.fillRect(x+130,y-39,2,39)
    c.fillRect(x+119,y-33,23,2)
  }
  c.fillStyle='#ffe7b88a'
  c.fillRect(0,0,1024,512)
  c.lineCap='round'
  for(const [x,y,r] of [[86,232,68],[194,251,37],[357,191,81],[600,224,51],[768,173,69],[964,245,102]]) {
    c.strokeStyle='#716646'
    c.beginPath()
    c.moveTo(x,441)
    c.lineWidth=10
    c.lineTo(x-12,y)
    c.stroke()
    for(let i=0;i<20;i++) {
      const ex=x+r*(rnd()-.5)*2.4,ey=y+r*(rnd()-.5)*1.3
      c.lineWidth=rnd()*4+1
      c.beginPath()
      c.moveTo(x-6,y+r)
      c.quadraticCurveTo(ex,y+r*.67,ex,ey)
      c.stroke()
      for(let j=0;j<116;j++) {
        const ox=rnd()-.5,oy=rnd()-.5
        c.fillStyle=oy>.23 ? '#5574599c' : oy<-.36?'#e8d677be':rnd()>.4?'#a6ac53b0':'#71905ea0'
        c.beginPath()
        c.ellipse(ex+ox*r,ey+oy*r*.71,rnd()*7+1,rnd()*5+1,rnd()*4,0,TAU)
        c.fill()
      }
    }
  }
  c.fillStyle='#ffdc9e46'
  c.fillRect(0,0,1024,512)
  return texture(c)
}

function fish(root:T.Group,i:number) {
  const b=new Batch()
  const fin = i===1?'#cb623e':'#f7893a'
  const body = i===1?'#ffb77b':'#ffe5af'
  b.add(new T.SphereGeometry(1,24,16).scale(.145,.23,.47),body,0,0,0)
  b.add(new T.SphereGeometry(1,18,12).scale(.147,.23,.165),fin,0,.015,.059)
  b.add(new T.SphereGeometry(1,18,12).scale(.107,.166,.117),fin,0,.016,-.275)
  for(const s of [-1,1]) {
    b.add(new T.SphereGeometry(1,12,8).scale(.055,.055,.055),'#fff6d9',.107*s,.043,.303)
    b.add(new T.SphereGeometry(.032,12,8),'#111d20',.142*s,.045,.321)
    b.add(new T.SphereGeometry(.009,8,6),'#ffffff',.17*s,.055,.321)
    b.add(new T.SphereGeometry(1,12,8).scale(.082,.026,.15),fin,.142*s,-.088,.043,-.56*s,-.2)
    b.add(new T.SphereGeometry(1,12,8).scale(.039,.093,.192),fin,0,s*.09,-.529,0,.59*s)
  }
  b.add(new T.SphereGeometry(1,16,8).scale(.032,.115,.18),fin,0,.20,-.06,0,.42)
  const m=b.build(root)
  m.visible=false
  m.scale.setScalar([2.3,1.7,1.5][i])
  return m
}

export function courtyard(root:T.Group) {
  const outside=new T.MeshBasicMaterial({map:campus()})
  quad(root,outside,24,12,-8.4,1.7,-3).rotation.y=Math.PI/2
  const shoal=[fish(root,0),fish(root,1),fish(root,2)]
  // One pleated mesh for both sides of all windows. UVs retain their position
  // within a panel so the hem sways more than the top hem on its brass rod.
  const cloth=new Batch()
  for(const z of windows) for(const s of [-1,1]) {
    const panel=new T.PlaneGeometry(1,2.24,40,8)
    const p=panel.attributes.position
    for(let j=0;j<p.count;j++){
      const u=panel.attributes.uv.getX(j),v=panel.attributes.uv.getY(j)
      const f=Math.cos(u*TAU*5)
      p.setXYZ(j,.054*f, p.getY(j)+.018*f*(1-v),s*(1.29-u*.395))
    }
    cloth.add(panel,s>0?'#ffbc61':'#f3a84e',-4.768,1.851,z,0,0,0,false)
  }
  const close={value:0}, t={value:0}
  const drape=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,forceSinglePass:true})
  drape.onBeforeCompile=shader=>{
    shader.uniforms.shadeClosed=close
    shader.uniforms.clockTime=t
    shader.vertexShader='uniform float shadeClosed, clockTime; varying vec2 hem;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      hem=uv;
      float dir=sign(position.z-(floor((position.z+6.5)/3.)*3.-5.));
      transformed.z-=dir*uv.x*(shadeClosed*.92-.08*sin(3.14*uv.y));
      transformed.x+=(1.-uv.y)*(.068+.046*sin(clockTime*1.18+position.z*2.+uv.y*5.));
    `)
    shader.fragmentShader='uniform float shadeClosed; varying vec2 hem;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float stripe=cos(hem.x*31.416);
      float pattern=.51+.24*stripe+.22*sin(hem.x*31.416);
      pattern*=1.-.55*step(0.,sin(hem.y*240.))*step(hem.y,.066);
      outgoingLight*=mix(vec3(1.55,.95,.73),vec3(.023,.135,.64),shadeClosed)*pattern;
      #include <opaque_fragment>
    `)
  }
  cloth.build(root,drape)
  let entered=-1
  return (time:number,dark:number,wrong:boolean,warm:number)=>{
    if(!wrong) entered=-1
    else if(entered<0) entered=time
    // A backlit silhouette can still be seen through the fabric on Thursday.
    drape.opacity=wrong ? 1-dark*.65 : 1
    t.value=time*(1+warm)
    close.value=dark
    // Morning glare hides everything out there, so the wrong window is deep water instead.
    if(wrong) outside.color.setRGB(.05,.34+.03*Math.sin(time*1.3),.5)
    else outside.color.setScalar(1.47*(1-dark*.995))
    for(let i=0;i<shoal.length;i++) {
      const m=shoal[i]
      m.visible=wrong
      if(!wrong) continue
      const z=-7.75+(2.13+(time-entered)*.58+i*3.66)%10.98
      const paint=m.material as T.MeshBasicMaterial
      paint.color.setRGB(1-dark*.34,1-dark*.22,1+dark*.55)
      m.position.set(-5.53-.21*i,1.87+.35*Math.sin(time*.71+i*2.2),z)
      m.rotation.y=.1*Math.sin(time*3+i)
      m.rotation.x=-.12*Math.cos(time*.71+i*2.2)
    }
  }
}
