import * as T from 'three'
import '@fontsource/kalam/latin-400.css'
import '@fontsource/kalam/latin-700.css'
import { canvas, quad, randomStream, TAU, texture } from './model'

function diagram(c: CanvasRenderingContext2D, title: string) {
  c.save()
  c.translate(865,140)
  c.rotate(-.05)
  c.strokeStyle = '#eaeacc'
  c.fillStyle = '#ffdc7d'
  c.lineWidth = 2.3
  c.lineJoin = c.lineCap = 'round'
  c.font = '24px Kalam, cursive'
  const path = (pts: number[])=>{
    c.beginPath()
    for(let i=0;i<pts.length;i+=2) c.lineTo(pts[i],pts[i+1])
    c.stroke()
  }
  const ring = (x:number,y:number,r:number)=>{
    c.beginPath()
    c.arc(x,y,r,0,TAU)
    c.stroke()
  }
  if (/history|king/i.test(title)) {
    path([-74,-47,-53,23,50,23,72,-48,37,-21,0,-69,-34,-22,-74,-47])
    path([-54,8,54,8])
    for(const x of [-74,0,72]) ring(x,x ? -52 : -77,6)
    c.fillText('1325   →   ?',-59,78)
  } else if (/sleep|biology/i.test(title)) {
    for (const s of [-1,1]) {
      c.save()
      c.scale(s,1)
      c.beginPath()
      c.moveTo(3,-50)
      c.bezierCurveTo(4,-93,50,-87,52,-60)
      c.bezierCurveTo(85,-61,78,-32,78,-32)
      c.bezierCurveTo(111,-18,89,15,80,15)
      c.bezierCurveTo(84,62,28,46,30,59)
      c.bezierCurveTo(9,69,-2,55,3,-50)
      c.stroke()
      path([50,-58,37,-41,59,-32])
      path([13,-7,34,-15,51,8,71,2])
      path([45,44,32,36,34,21])
      c.restore()
    }
    c.fillText('z   Z   Z',48,-66)
    c.fillText('R.E.M.',-34,100)
  } else if (/astro|dark/i.test(title)) {
    ring(0,0,55)
    c.beginPath()
    c.ellipse(0,0,108,14,-.43,0,TAU)
    c.stroke()
    ring(75,-66,8)
    c.fillText('c = 3 × 10⁸',-61,101)
  } else {
    c.setLineDash([5,7])
    c.beginPath()
    c.moveTo(-99,49)
    c.quadraticCurveTo(-18,-172,93,48)
    c.stroke()
    c.setLineDash([])
    path([-108,53,112,53])
    for (let i=-96;i<=100;i+=14) path([i,54,i-7,60])
    ring(-14,-62,13)
    path([-13,-44,-13,21,-19,8,-13,21,-6,10])
    c.fillText('g',-3,1)
    c.fillText('s = ½ gt²',-51,103)
  }
  c.restore()
}

function starMap() {
  const c = canvas(1024,288)
  const rand = randomStream(87)
  c.fillStyle = '#091737'
  c.fillRect(0,0,1024,288)
  for(let i=0;i<180;i++) {
    const x=rand()*1024,y=140+90*Math.cos(x*TAU/1024)+120*(rand()-.5)
    const r=25+rand()*98, color=rand()<.5 ? '#389bff24' : '#b255ee24'
    // Bleed the nebula past both horizontal edges for continuous panning.
    for (const u of [x,x-1024,x+1024]) {
      if (u+r<0 || u-r>1024) continue
      const rad=c.createRadialGradient(u,y,0,u,y,r)
      rad.addColorStop(0,color)
      rad.addColorStop(1,'#7949ff00')
      c.fillStyle=rad
      c.fillRect(u-r,y-r,2*r,2*r)
    }
  }
  for(let i=0;i<2300;i++) {
    const x=rand()*1024,y=rand()*288,r=rand()**6*1.5+.3
    c.fillStyle=rand()<.77?'#fff4de':'#80ecff'
    c.beginPath()
    c.arc(x,y,r,0,TAU)
    c.fill()
    if (r>1.72) {
      c.fillRect(x-5,y-.4,10,.8)
      c.fillRect(x-.4,y-5,.8,10)
    }
  }
  const m = texture(c)
  m.wrapS = T.RepeatWrapping
  return m
}

export function blackboard(parent:T.Group) {
  const c = canvas(1024,288)
  const map = texture(c)
  const chalk = new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  const reveal = {value:0}, mirrored = {value:0}
  chalk.onBeforeCompile = shader=>{
    shader.uniforms.reveal = reveal
    shader.uniforms.mirrored = mirrored
    shader.fragmentShader = 'uniform float reveal, mirrored;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `
      vec2 st = vec2(mix(vMapUv.x,1.-vMapUv.x,mirrored),vMapUv.y);
      float line = clamp(floor(((1.-st.y)*288.-22.)/36.),0.,6.);
      float t = st.x>.708 ? st.x-.67 : line+st.x;
      diffuseColor *= texture2D(map,st);
      diffuseColor.a *= smoothstep(t-.017,t+.017,reveal);
      `)
  }
  const ink = quad(parent,chalk,5.43,1.501,0,1.76,-6.599)
  ink.renderOrder = 2
  const star = new T.MeshBasicMaterial({map:starMap(),transparent:true,depthWrite:false})
  star.onBeforeCompile = shader=>{
    shader.uniforms.mirrored=mirrored
    shader.fragmentShader='uniform float mirrored; varying vec2 starUv;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight*=mix(.044,1.,smoothstep(.52,.79,mix(starUv.x,1.-starUv.x,mirrored)));\n#include <opaque_fragment>')
    shader.vertexShader='varying vec2 starUv;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      'starUv=uv;\n#include <begin_vertex>')
  }
  const sky = quad(parent,star,5.44,1.51,0,1.76,-6.605)
  sky.renderOrder = 1
  sky.visible=false
  let heading = 'Physics: Falling', notes:string[] = []
  // Reuse both masks for the whole lecture. A new line needs one texture
  // upload, and the subsequent handwriting reveal runs entirely on the GPU.
  const smears=canvas(1024,288), flecks=canvas(1024,288)
  const rand=randomStream(32)
  for(let i=0;i<1200;i++) {
    smears.fillStyle=rand()>.5 ? '#dae9d406' : '#bbd8dd05'
    smears.beginPath()
    smears.ellipse(rand()*1024,rand()*288,rand()*90,rand()*7,rand()*.32-.16,0,TAU)
    smears.fill()
  }
  for(let i=0;i<55000;i++) {
    flecks.fillStyle=i%2 ? '#0003' : '#0007'
    flecks.fillRect(rand()*1024,rand()*288,rand()*2.3,rand()*1.55)
  }
  function paint() {
    c.clearRect(0,0,1024,288)
    c.drawImage(smears.canvas,0,0)
    c.save()
    c.translate(39,48)
    c.rotate(-.007)
    c.fillStyle='#ffdf83'
    c.font='700 43px Kalam, cursive'
    const width=Math.min(635,c.measureText(heading).width)
    c.fillText(heading,0,0,635)
    c.strokeStyle=heading?'#f9dd8b':'transparent'
    c.lineWidth=2.5
    c.beginPath()
    c.moveTo(-4,6)
    c.quadraticCurveTo(width*.47,10,width+14,4)
    c.stroke()
    c.font = '400 32px Kalam, cursive'
    for(let i=0;i<notes.length;i++) {
      const y=39+36*i
      c.fillStyle='#f4ce87'
      c.fillText('•',1,y)
      c.fillStyle='#faf7dd'
      c.fillText(notes[i],28,y,638)
    }
    c.restore()
    if (heading && !/exam/i.test(heading)) diagram(c,heading)
    c.globalCompositeOperation='destination-out'
    c.drawImage(flecks.canvas,0,0)
    c.globalCompositeOperation='source-over'
    map.needsUpdate=true
  }
  function write(title:string,lines:string[]) {
    const next=lines.length>6 ? lines.slice(-6) : lines
    let keep=0
    if(title===heading) {
      while(keep<notes.length && keep<next.length && next[keep]===notes[keep]) keep++
      if (keep===next.length && keep===notes.length) return
      reveal.value = Math.min(reveal.value,keep+1)
    } else reveal.value=0
    heading=title
    notes=next.slice()
    paint()
  }
  const ready = Promise.all([document.fonts.load('400 32px Kalam'),document.fonts.load('700 43px Kalam')])
    .then(paint).catch(()=>{})
  return {write,ready,update(dt:number,time:number,mirror:boolean,projector:number) {
    reveal.value = Math.min(8,reveal.value+dt*1.67)
    mirrored.value = mirror?1:0
    sky.visible = projector>.001
    star.opacity=projector
    star.color.setScalar(1.53)
    star.map!.offset.x=time*.006
    chalk.opacity=1-projector*.04
    chalk.color.setScalar(1+projector*.7)
  }}
}
