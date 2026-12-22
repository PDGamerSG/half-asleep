import * as T from 'three'
import { Batch, canvas, grain, quad, randomStream, rows, TAU, texture } from './model'

function sketchbook() {
  const c=canvas(1024,704)
  for(let i=0;i<2;i++) {
    const x=i*512
    const bg=c.createLinearGradient(x,0,x+512,0)
    bg.addColorStop(0,i?'#baa889':'#e5d0a8')
    bg.addColorStop(.12,'#fff5d6')
    bg.addColorStop(.87,'#fff8df')
    bg.addColorStop(1,i?'#e8dcbc':'#ad997e')
    c.fillStyle=bg
    c.fillRect(x,0,512,704)
    c.fillStyle='#8fadc1'
    for(let y=95;y<684;y+=32) c.fillRect(x+10,y,490,1.9)
    c.fillStyle='#d48180'
    c.fillRect(x+53,10,1.8,679)
    c.fillRect(x+10,79,490,2)
    c.fillRect(x+10,84,490,1)
    c.fillStyle='#968774'
    c.font='14px sans-serif'
    c.fillText('DATE   ____ / ____ / ____',x+310,46)
  }
  c.fillStyle='#264793'
  c.font='bold 32px Kalam, cursive'
  c.fillText('Lecture notes',61,64)
  c.font='28px Kalam, cursive'
  c.fillText('8 am.   I can do this.',62,153)
  c.fillText('8:01.   I cannot.',63,219)
  c.fillText('Plan B',605,339)
  c.fillText('Copy from benchmate.',607,378)
  c.fillText('z',795,171)
  c.fillText('Z',818,161)
  c.fillText('Z',847,145)
  c.strokeStyle='#264793'
  c.lineWidth=3
  c.beginPath()
  c.ellipse(744,196,43,39,.12,0,TAU)
  c.moveTo(707,190); c.lineTo(730,194)
  c.moveTo(750,194); c.lineTo(774,191)
  c.moveTo(748,216); c.arc(742,216,6,0,TAU)
  c.stroke()
  const light=c.createLinearGradient(0,330,895,64)
  light.addColorStop(0,'#ffbf5b4a')
  light.addColorStop(.17,'#ffdf7b3e')
  light.addColorStop(.26,'#3a434f51')
  light.addColorStop(.91,'#55596947')
  light.addColorStop(.97,'#ffda8109')
  c.fillStyle=light
  c.fillRect(0,0,1024,704)
  return texture(c)
}

function carvedTop() {
  const map=grain(true)
  const c=canvas(1024,512)
  c.drawImage(map.image,0,0,1024,512)
  map.dispose()
  const rnd=randomStream(83)
  for (let i=0;i<48;i++){
    c.beginPath()
    const x=rnd()*1024,y=rnd()*512
    c.moveTo(x,y)
    c.lineTo(x+40*rnd(),y+rnd()*21-13)
    c.strokeStyle='#58220e60'
    c.lineWidth=rnd()*2
    c.stroke()
  }
  for(const y of [159,355]) {
    c.fillStyle='#4d230f8c'; c.fillRect(0,y,1024,2)
    c.fillStyle='#ffecbbd0'; c.fillRect(0,y+2,1024,1.2)
  }
  function carve(ink:string) {
    c.strokeStyle=c.fillStyle=ink
    c.lineWidth=2.5
    c.save()
    c.translate(419,50)
    c.rotate(-.038)
    c.font='bold 25px Kalam, cursive'
    c.fillText('wake me when over',0,0)
    c.restore()
    c.save()
    c.translate(901,103)
    c.rotate(.18)
    c.beginPath()
    for(const i of [-12,12]) {
      c.moveTo(i,-39); c.lineTo(i,38)
      c.moveTo(-40,i); c.lineTo(38,i-2)
    }
    for(const [x,y] of [[0,0],[-25,-26],[26,25]]) {
      c.moveTo(x-8,y-7); c.lineTo(x+7,y+8)
      c.moveTo(x+7,y-8); c.lineTo(x-7,y+6)
    }
    for(const [x,y] of [[0,25],[25,-25],[-25,0]]) {
      c.moveTo(x+8,y); c.ellipse(x,y,8,7,.3,0,TAU)
    }
    c.stroke()
    c.restore()
    c.save()
    c.translate(117,102)
    c.rotate(-.22)
    c.beginPath()
    c.moveTo(0,48)
    c.bezierCurveTo(-113,-18,-23,-67,0,-24)
    c.bezierCurveTo(41,-82,83,-8,0,48)
    c.stroke()
    c.font='bold 20px Kalam, cursive'
    c.fillText('A + S',-25,9)
    c.restore()
  }
  c.translate(1,1.6)
  carve('#fff1bfde')
  c.translate(-1,-1.6)
  carve('#411d11ed')
  // Painted contact shadows stay attached to the movable desk.
  for(const [x,y,rx,ry] of [[520,195,219,153],[255,132,83,42],[789,151,98,57],[710,190,23,98]]) {
    c.save()
    c.translate(x,y)
    c.scale(rx,ry)
    const grad=c.createRadialGradient(0,0,0,0,0,1)
    grad.addColorStop(0,'#231208ef');grad.addColorStop(.52,'#241207ad');grad.addColorStop(1,'#25150800')
    c.fillStyle=grad
    c.fillRect(-1,-1,2,2)
    c.restore()
  }
  for(const [x,y,w,h,a] of [[514,197,357,230,0],[811,140,65,106,.22],[719,180,13,119,0]]) {
    c.save()
    c.translate(x,y)
    c.rotate(a)
    c.shadowBlur=11
    c.shadowOffsetX=5
    c.shadowOffsetY=1
    c.shadowColor='#1c0e08'
    c.fillStyle='#2c120caa'
    c.fillRect(-w/2,-h/2,w,h)
    c.restore()
  }
  c.save()
  c.translate(286,108)
  c.rotate(-.38)
  c.scale(98,33)
  const cast=c.createRadialGradient(0,0,0,0,0,1)
  cast.addColorStop(0,'#321b10c6');cast.addColorStop(.65,'#48250daf');cast.addColorStop(1,'#48250d00')
  c.fillStyle=cast
  c.fillRect(-1,-1,2,2)
  c.restore()
  const sun=c.createLinearGradient(50,400,786,-30)
  sun.addColorStop(0,'#ffda942e')
  sun.addColorStop(.37,'#fff2c020')
  sun.addColorStop(.41,'#162f39a1')
  sun.addColorStop(.76,'#2d283396')
  sun.addColorStop(.80,'#ffedbd30')
  sun.addColorStop(.96,'#ffe0a021')
  sun.addColorStop(1,'#24192066')
  c.fillStyle=sun
  c.fillRect(0,0,1024,512)
  return texture(c)
}

// Bake stylised reflections of the three windows, grille bars and the desk
// into the cup's vertices. The same profile is used on the teacher's flask.
export function steel(batch:Batch,x:number,y:number,z:number,r1:number,r2:number,h:number) {
  const g=new T.CylinderGeometry(r2,r1,h,64,13,true)
  const {uv}=g.attributes
  const colors=new Float32Array(uv.count*3)
  for(let i=0;i<uv.count;i++){
    const v=uv.getY(i)
    const a=TAU*uv.getX(i)-.34+.034*Math.cos(v*3)
    const stripe=(centre:number,falloff:number)=>Math.exp(-falloff*(1-Math.cos(a-centre)))
    const windows=1.24*stripe(-.82,17)+.57*stripe(-.31,63)+.23*stripe(1.05,27)
    const bars=.43*stripe(-.65,376)+.47*stripe(-.95,682)
    const glint=1.53*stripe(-.39,340)+.88*stripe(1.26,262)
    const ambient=.018+.10*stripe(.65,8)+.21*stripe(-1.56,18)+.24*stripe(2,4)
    const f=(windows*(1-bars)+glint)*(.31+.69*v)+ambient
    const bounce=(1-v)**3
    const edge=v===0?.43:v>.98?.67:1
    colors.set([(f+.31*bounce)*edge,(f*.98+.15*bounce+.02)*edge,
      (f*.89+.06*bounce+.034)*edge],i*3)
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  batch.add(g,'#ffffff',x,y+h/2,z,0,0,0,false)
}

function chai(batch:Batch,x:number,z:number) {
  steel(batch,x,.776,z,.038,.054,.124)
  batch.add(new T.TorusGeometry(.039,.0017,5,32),'#bba68e',x,.778,z,0,Math.PI/2)
  batch.add(new T.TorusGeometry(.051,.0012,5,48),'#665248',x,.881,z,0,Math.PI/2)
  batch.add(new T.TorusGeometry(.0515,.0013,5,48),'#d4bfa1',x,.885,z,0,Math.PI/2)
  batch.tube(x,.895,z,.054,.052,.009,'#4e392d')
  batch.tube(x,.9,z,.05,.05,.001,'#9a481a')
  batch.add(new T.TorusGeometry(.054,.0027,8,56),'#e8e3d6',x,.902,z,0,Math.PI/2)
  batch.add(new T.TorusGeometry(.047,.0007,4,40,2.04),'#f1bb76',x,.901,z,0,Math.PI/2)
  batch.add(new T.TorusGeometry(.044,.001,4,20,.8),'#ffc78c',x,.901,z,2.9,Math.PI/2)
  const rand=randomStream(828)
  for(let i=0;i<31;i++){
    const a=rand()**2*4.8,r=.041+.005*rand(),w=.0007+rand()*.0017
    batch.add(new T.SphereGeometry(w,6,4).scale(1,.38,1),'#f8bf7b',x+r*Math.sin(a),.901,z+r*Math.cos(a))
  }
}

function examPage() {
  const c=canvas(384,512)
  c.fillStyle='#f1f2e8'
  c.fillRect(0,0,384,512)
  c.fillStyle='#293542'
  c.textAlign='center'
  c.font='bold 18px serif'
  c.fillText('END SEMESTER EXAMINATION',192,37)
  c.font='14px serif'
  c.fillText('Time  50 min.                 Maximum marks  100',192,61)
  c.fillRect(20,76,344,2)
  const rnd=randomStream(23)
  for(let y=96;y<475;y+=64) {
    c.fillText(String((y-96)/64+1)+'.',29,y+4)
    for(let line=0;line<3;line++) {
      for(let x=42;x<(line===2?178:334);) {
        const w=6+rnd()*22
        c.fillRect(x,y+line*11,w,3)
        x+=w+4
      }
    }
  }
  return texture(c)
}

export function desk(root:T.Group) {
  const rig=new T.Group()
  root.add(rig)
  const b = new Batch()
  b.box(0,.737,-.6,1.40,.074,.79,'#94522c',.014)
  b.box(0,.435,0,1.4,.05,.35,'#965433',.01)
  for(const x of [-.62,.62]) b.box(x,.354,-.52,.064,.708,.07,'#354041')
  const top=quad(rig,new T.MeshBasicMaterial({map:carvedTop(),color:0xbb7746}),1.38,.771,0,.775,-.6)
  top.rotation.x=-Math.PI/2
  // Book block, cover, bent leaves, and brass binding.
  b.box(-.007,.781,-.696,.484,.01,.345,'#15284b',.004)
  b.box(-.007,.792,-.696,.472,.018,.334,'#f5e5bb',.003)
  const leaves=new T.PlaneGeometry(.472,.333,32,1)
  const pos=leaves.attributes.position
  for(let i=0;i<pos.count;i++) {
    const x=Math.abs(pos.getX(i))
    pos.setZ(i,.012*Math.sin(x*12)+.006*(1-Math.exp(-60*x)))
  }
  const book=new T.Mesh(leaves,new T.MeshBasicMaterial({map:sketchbook()}))
  book.rotation.x=-Math.PI/2
  book.position.set(-.007,.802,-.696)
  rig.add(book)
  for(let i=0;i<17;i++) b.add(new T.TorusGeometry(.012,.0015,4,12),'#41352b',-.007,.799,-.847+i*.019)
  // Capped pen, clip and nib.
  b.tube(.273,.784,-.702,.007,.007,.122,'#1f3fd1',Math.PI/2)
  b.tube(.273,.784,-.779,.009,.009,.05,'#10277f',Math.PI/2)
  b.box(.273,.793,-.776,.004,.003,.05,'#eac58a')
  b.tube(.273,.784,-.636,.001,.006,.012,'#c3ac7b',Math.PI/2)
  // Rubber case, camera island, lenses and LED.
  b.box(.394,.783,-.777,.087,.015,.162,'#222930',.007,-.22)
  b.box(.394,.791,-.777,.079,.004,.153,'#374558',.002,-.22)
  b.box(.426,.795,-.828,.036,.005,.039,'#182127',.002,-.22)
  for(const [x,z] of [[.421,-.839],[.417,-.822],[.435,-.826]]) {
    b.tube(x,.798,z,.0078,.008,.003,'#737e82')
    b.tube(x,.800,z,.0058,.006,.002,'#101629')
  }
  b.box(.358,.783,-.805,.004,.004,.023,'#778496',.001,-.22)
  b.box(.435,.783,-.76,.004,.004,.032,'#778496',.001,-.22)
  b.add(new T.TorusGeometry(.016,.001,4,24),'#66727b',.394,.793,-.777,0,Math.PI/2)
  b.tube(.437,.799,-.84,.004,.004,.002,'#fff8ca')
  const x=-.37,z=-.795
  chai(b,x,z)
  b.build(rig)
  const steamMat=new T.ShaderMaterial({
    uniforms:{t:{value:0},fade:{value:1}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float t,fade;
    void main(){
      float w=.075+v.y*.1;
      float a=(v.x-.46-.13*sin(v.y*8.-t*1.6)-.11*cos(v.y*5.-t))/w;
      float b=(v.x-.58+.1*sin(v.y*11.-t*1.9))/w;
      float d=(exp(-a*a)+.7*exp(-b*b))*(1.-v.y)*smoothstep(0.,.12,v.y);
      gl_FragColor=vec4(1.,.93,.78,d*.23*fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  const steam=quad(rig,steamMat,.165,.237,x,1.024,z)
  steam.rotation.y=.39
  const paper = new Batch()
  for(const row of [...rows,0,1.16,2.32]) for(const s of [-1,1]) for(const px of [1.26,2.4,3.54]) {
    paper.add(new T.PlaneGeometry(.226,.304),'#ffffff',s*px,.777,row-.467,Math.sin(px*row)*.16,-Math.PI/2,0,false)
  }
  paper.add(new T.PlaneGeometry(.228,.304),'#ffffff',-.11,.827,-.703,.055,-Math.PI/2,0,false)
  const sheets=paper.build(root,new T.MeshBasicMaterial({map:examPage(),transparent:true,depthWrite:false}))
  sheets.visible=false
  return (time:number,front:boolean,cold:number,tint:T.Color)=>{
    rig.position.z=front?-3.4:0
    steamMat.uniforms.t.value=time
    steamMat.uniforms.fade.value=.4+.6*tint.g
    top.material.color.setHex(0xbb7746).multiply(tint)
    book.material.color.copy(tint).multiplyScalar(.77)
    sheets.visible=cold>.001
    sheets.material.opacity=cold
  }
}
