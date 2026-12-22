import * as T from 'three'
import { Batch, canvas, randomStream, rows, TAU, texture } from './model'
import { steel } from './desk'

/** Pins, poster printing, water marks and incised lettering on one transparent sheet. */
function transfers(root:T.Group) {
  const c=canvas(1024,1024), rnd=randomStream(7453)
  c.fillStyle='#ffefc3'
  c.fillRect(150,4,237,44)
  c.textAlign='center'
  c.fillStyle='#672619'
  c.font='bold 28px sans-serif'
  c.fillText('N O T I C E S',268,37)
  const print=['TIME TABLE','SPORTS DAY','NOTICE','EXAM','YOUTH FEST','WANTED','LIBRARY']
  const pin=['#e84e35','#3a7973','#e6b04f']
  for(const [i,x,y,a,w,h] of [
    [0,73,137,-.055,112,154],[1,204,152,.122,134,174],[2,429,134,-.13,123,143],
    [3,315,133,.037,89,135],[4,117,289,.082,140,125],[5,375,266,.083,115,130],[6,247,297,-.115,112,121]
  ]) {
    c.save()
    c.translate(x,y)
    c.rotate(a)
    c.fillStyle='#29150f8c'
    c.fillRect(-w/2+6,-h/2+6,w,h)
    c.fillStyle=['#fff1cf','#efaa48','#a9d9c7','#fef2ca','#79bec0','#f0ca9a','#faf1cd'][i]
    c.fillRect(-w/2,-h/2,w,h)
    c.fillStyle='#6c3020'
    c.font='bold 13px sans-serif'
    c.fillText(print[i],0,-h/2+28,w-11)
    c.fillRect(-w/2+10,-h/2+36,w-20,2)
    if(i===1 || i===4) {
      c.fillStyle='#9e3029'
      c.font='bold 36px serif'
      c.fillText(i===1?'08':'★',0,16)
    }
    c.fillStyle='#523b36'
    for(let j=(i===1||i===4)?30:46-h/2;j<h/2-10;j+=7) c.fillRect(-w/2+10,j,w*(.47+.38*rnd()),2.3)
    c.fillStyle=pin[i%3]
    c.beginPath()
    c.arc(0,-h/2+7,5,0,TAU)
    c.fill()
    c.restore()
  }
  // Crest and room plaque.
  c.fillStyle='#f5cb81'
  c.beginPath()
  c.arc(660,124,108,0,TAU)
  c.fill()
  c.fillStyle='#21463a'
  c.beginPath()
  c.arc(660,124,99,0,TAU)
  c.fill()
  c.fillStyle='#efc98d'
  c.font='bold 23px serif'
  c.fillText('COLLEGE',660,82)
  c.font='bold 27px serif'
  c.fillText('1962',660,184)
  c.strokeStyle='#f6d48f'
  c.lineJoin='round'
  c.lineWidth=6
  c.beginPath()
  for(const [x,y] of [[660,149],[611,137],[611,100],[660,111],[709,100],[709,137],[660,149],[660,111]]) c.lineTo(x,y)
  c.stroke()
  c.fillStyle='#174948'
  c.fillRect(546,260,300,87)
  c.fillStyle='#ffe9b2'
  c.font='bold 46px sans-serif'
  c.fillText('LH  204',696,320)
  // Several concentric tide marks and irregular drips under the ceiling.
  for(let i=0;i<3;i++){
    c.save()
    c.translate(i*333,399)
    for(let s=0;s<7;s++) {
      c.fillStyle=s===0?'#88542b2e':'#7761380a'
      c.beginPath()
      c.moveTo(0,0)
      for(let x=0;x<=320;x+=3) {
        const y=Math.sin(Math.PI*x/320)*(85+23*Math.sin(x*.044)+7*Math.sin(x*.16)+8*rnd()-s*10)
        c.lineTo(x,y)
      }
      c.lineTo(320,0)
      c.fill()
    }
    for(let j=0;j<24;j++) {
      c.fillStyle='#88734d12'
      c.fillRect(36+rnd()*233,0,1+rnd()*4,56+rnd()*123)
    }
    c.restore()
  }
  // Scratched-in lettering lit on one side of each cut.
  c.font='bold 49px Kalam, cursive'
  for(const [i,label] of ['A + S   ♡','wake me when over','RAVI   2025','3 hrs of sleep','LAST BENCH','x o x   /   o x o'].entries()) {
    const x=256+(i%2)*512,y=690+115*Math.floor(i/2)
    c.fillStyle='#ffde9e8c'
    c.fillText(label,x+2,y+3,455)
    c.fillStyle='#321608ba'
    c.fillText(label,x,y,455)
  }
  const stickers=new Batch()
  function stick(u:number,v:number,w:number,h:number,x:number,y:number,z:number,width:number,height:number,ry=0,rx=0,rz=0) {
    const g=new T.PlaneGeometry(width,height)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,(u+uv.getX(i)*w)/1024,1-(v+(1-uv.getY(i))*h)/1024)
    stickers.add(g,'#ffffff',x,y,z,ry,rx,rz,false)
  }
  stick(0,0,512,367,3.895,2.08,-6.641,1.45,1.044)
  stick(540,5,240,231,-3.32,.768,-5.747,.358,.358)
  stick(545,259,302,89,4.778,1.898,-1.98,.77,.214,-Math.PI/2)
  for (const [i,x] of [-4.24,-3.51,.82,4.63].entries()) {
    stick(333*(i%3),399,325,190,x,2.91,-6.794,1.17,.55)
  }
  for(const [i,z] of rows.entries()) for(const s of [-1,1]) {
    const k=i*2+(s===1?1:0)
    stick(k%2*512,607+115*i,500,110,1.38*s,.9,z+.229,.404,.092,0,0,s*.04)
    stick(k%2*512,607+115*i,500,110,2.21*s,.775,z-.46,.51,.12,s*.18,-Math.PI/2)
  }
  stickers.build(root,new T.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,vertexColors:true}))
}

function pack(b:Batch,x:number,z:number,cloth:string,piping:string,angle:number) {
  function panel(w:number,h:number,d:number,px:number,y:number,pz:number,c:string,r:number) {
    b.box(x+px*Math.cos(angle)+pz*Math.sin(angle),y,z-px*Math.sin(angle)+pz*Math.cos(angle),w,h,d,c,r,angle)
  }
  panel(.33,.411,.20,0,.208,0,cloth,.092)
  panel(.342,.319,.207,0,.177,0,piping,.065)
  panel(.349,.303,.211,0,.177,.009,cloth,.065)
  panel(.295,.194,.099,0,.125,.113,piping,.041)
  panel(.304,.167,.111,0,.11,.116,cloth,.043)
  panel(.104,.044,.012,0,.128,.173,'#c89558',.005)
  panel(.015,.068,.02,.094,.192,.154,'#e3c89c',.004)
  for(const s of [-1,1]) panel(.046,.308,.091,s*.084,.205,-.087,'#303239',.018)
  b.add(new T.TorusGeometry(.062,.012,6,18),'#252526',x,.406,z,angle)
}

export function details(root:T.Group) {
  transfers(root)
  const b=new Batch()
  // Small recessed brass fasteners on the slats.
  for(const z of rows) for(const x of [-3.999,-.881,.881,3.999]) {
    for (const y of [.76,.902]) {
      b.add(new T.CylinderGeometry(.015,.016,.004,10),'#503120',x,y,z+.229,0,Math.PI/2)
      b.add(new T.CylinderGeometry(.011,.012,.004,10),'#b98857',x,y,z+.232,0,Math.PI/2)
      b.box(x,y,z+.2346,.015,.002,.001,'#39241b',0,0,0,x*7+y)
    }
  }
  // Attendance register and a grooved, screw-top water flask.
  steel(b,3.59,.996,-6.13,.064,.062,.26)
  b.tube(3.59,1.267,-6.13,.037,.062,.024,'#e7d9bc')
  b.tube(3.59,1.305,-6.13,.043,.043,.054,'#393c3b')
  for (const y of [1.016,1.236,1.286,1.315]) b.tube(3.59,y,-6.13,y<1.26?.065:.046,y<1.26?.065:.046,.008,'#b5ac92')
  for(let i=0;i<6;i++) b.box(2.57,1.03,-6.16+i*.042,.022,.078,.007,'#66533c')
  b.box(2.79,1.076,-6.05,.126,.002,.009,'#7d3934')
  b.box(-3.34,1.274,-6,.294,.018,.186,'#eeead3',0,-.09)
  pack(b,-.734,-2.43,'#253d56','#ae5936',.54)
  pack(b, .772,-1.36,'#703335','#373342',-.42)
  pack(b,-1.87,-3.47,'#b06333','#dbaa59',.18)
  pack(b,2.06,-2.47,'#3c584b','#c9a349',-.36)
  pack(b,-3.36,-1.38,'#4e4149','#a67b58',-.21)
  for(const [x,z] of [[-.58,-2.215],[.745,-2.98],[2.12,-1.34],[-2.2,-1.89]]) {
    b.tube(x,.122,z,.047,.048,.235,'#328b8d')
    b.tube(x,.248,z,.029,.047,.028,'#87beb1')
    b.tube(x,.276,z,.034,.034,.033,'#edd295')
    b.tube(x,.127,z,.049,.049,.061,'#faebbd')
  }
  // Uneven piles of exercise books break up the repeated desks.
  const rand=randomStream(63)
  const covers=['#c75332','#445e76','#bc8a36','#426c62']
  for (const [i,z] of rows.entries()) for(const s of [-1,1]) {
    for(const px of [1.83,3.14]) {
      const x=px*s
      const n=1+Math.floor(rand()*3)
      for(let k=0;k<n;k++) {
        const a=rand()*.43-.22
        const y=.777+.031*k
        b.box(x,y+.014,z-.458,.23,.026,.289,'#ddd2ac',0,a)
        b.box(x,y+.028,z-.458,.24,.005,.295,covers[(i+k+(s+1))%4],0,a)
      }
    }
  }
  // A switch bank, clips, and little painted fuse box on the front left.
  b.box(-3.95,1.858,-6.721,.246,.39,.099,'#a59676',.012)
  b.box(-3.95,1.9,-6.66,.208,.145,.038,'#56554c',.008)
  for (let i=0;i<3;i++) b.box(-4.018+i*.068,1.889,-6.63,.042,.089,.022,'#e8d9ac',.006)
  for (const x of [-3.94,3.94]) for(const y of [2.24,2.79]) b.box(x,y,-6.732,.084,.024,.028,'#71563b')
  b.build(root)
}

/** Foot contact and soft occlusion for objects placed after baking. */
export function contacts(root:T.Group) {
  const ctx=canvas(64,64)
  const spot=ctx.createRadialGradient(32,32,0,32,32,32)
  spot.addColorStop(0,'#180f0af2')
  spot.addColorStop(.26,'#18110ed4')
  spot.addColorStop(.60,'#1d190f56')
  spot.addColorStop(1,'#15182200')
  ctx.fillStyle=spot
  ctx.fillRect(0,0,64,64)
  const m=new T.MeshBasicMaterial({transparent:true,map:texture(ctx),depthWrite:false})
  const b=new Batch()
  const patch=(x:number,z:number,w:number,d:number,y=.004)=>{
    b.add(new T.PlaneGeometry(w,d),'#ffffff',x,y,z,0,-Math.PI/2)
  }
  for(const [x,z] of [[-.734,-2.43],[.772,-1.36],[-1.87,-3.47],[2.06,-2.47],[-3.36,-1.38]]) patch(x,z,.79,.54)
  for(const [x,z] of [[-.58,-2.215],[.745,-2.98],[2.12,-1.34],[-2.2,-1.89]]) patch(x,z,.29,.26)
  patch(3.59,-6.13,.36,.28,.997)
  for(const z of rows) for(const x of [-3.14,-1.83,1.83,3.14]) patch(x,z-.46,.46,.46,.775)
  b.build(root,m)
  const feet=new T.Mesh(new T.PlaneGeometry(1.18,.56),m)
  feet.rotation.x=-Math.PI/2
  root.add(feet)
  const base=new T.Mesh(new T.PlaneGeometry(.49,.36),m)
  base.rotation.x=-Math.PI/2
  base.visible=false
  root.add(base)
  return (x:number,wrong:boolean,front:boolean)=>{
    if(front) base.position.set(-1.41,.149,-6.08)
    else base.position.set(-.46,.006,-4.71)
    feet.position.set(x,.005,-5.4)
    base.visible=wrong
  }
}
