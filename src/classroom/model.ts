import { relight } from './lighting'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const TAU = Math.PI * 2
export const windows = [-5, -2, 1]
export const rows = [-3.4, -2.28, -1.16]
export const clockY = 2.9
export const clockZ = -6.50

export function randomStream(seed: number) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')!
}

export function texture(ctx: CanvasRenderingContext2D) {
  const tex = new T.CanvasTexture(ctx.canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function quad<M extends T.Material>(parent: T.Object3D, material: M, w: number, h: number,
                     x: number, y: number, z: number) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

// Static accessory meshes share a draw. Approximate diffuse fill at construction,
// leaving the scene lights free to light the moving cast.
export class Batch {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []

  add(g: T.BufferGeometry, color: string, x: number, y: number, z: number,
      ry = 0, rx = 0, rz = 0, shade = true) {
    g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z)
    const { position, normal, uv, color: pigment } = g.attributes
    const base = new T.Color(color)
    const n = new T.Vector3()
    for (let i = 0; i < (g.index?.count ?? position.count); i++) {
      const k = g.index ? g.index.getX(i) : i
      this.positions.push(position.getX(k),position.getY(k),position.getZ(k))
      n.fromBufferAttribute(normal, k)
      const key = shade ? Math.max(0, -.83*n.x+.48*n.y+.25*n.z) : 0
      const fill = shade ? .44+.22*n.y+.06*n.z : 1
      this.colors.push(
        base.r*(fill+key*1.46)*(pigment?.getX(k) ?? 1),
        base.g*(fill+key*1.01)*(pigment?.getY(k) ?? 1),
        base.b*(fill+key*.54)*(pigment?.getZ(k) ?? 1)
      )
      this.uvs.push(uv.getX(k),uv.getY(k))
    }
    g.dispose()
  }

  box(x:number,y:number,z:number,w:number,h:number,d:number,col:string,r=0,ry=0,rx=0,rz=0) {
    this.add(r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),col,x,y,z,ry,rx,rz)
  }

  tube(x:number,y:number,z:number,top:number,bottom:number,h:number,col:string,rx=0,rz=0) {
    this.add(new T.CylinderGeometry(top,bottom,h,24),col,x,y,z,0,rx,rz)
  }

  build(parent: T.Object3D, mat: T.Material = new T.MeshBasicMaterial({vertexColors:true})) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors,3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uvs,2))
    const mesh = new T.Mesh(g, mat)
    parent.add(mesh)
    return mesh
  }
}

export function grain(wood: boolean) {
  const ctx = canvas(512,512)
  const rnd = randomStream(2026)
  const img = ctx.createImageData(512,512)
  for (let y=0;y<512;y++) for (let x=0;x<512;x++) {
    const i = 4*(y*512+x)
    const t = x*TAU/512
    const v = y*TAU/512
    const a = 52*v + 1.6*Math.sin(3*t+4*v)+.9*Math.sin(2*t-6*v)+3*Math.sin(t+v)
    const f = wood ? 228 + 8*Math.sin(a) + 9*Math.cos(a*.5+v) + 6*Math.sin(13*v+Math.sin(t)) +
      7*Math.sin(a*2.6) + 26*(rnd()-.5) : 240 + 26*(rnd()-.5) + 4*Math.cos(v*2+Math.sin(t*4))
    img.data[i] = f
    img.data[i+1] = f
    img.data[i+2] = f
    img.data[i+3] = 255
  }
  ctx.putImageData(img,0,0)
  if (wood) for(let i=0;i<580;i++) {
    ctx.fillStyle = rnd() < .48 ? '#37170633' : '#fff2c834'
    ctx.fillRect(rnd()*512,rnd()*512,2+68*rnd(),.25+rnd())
  }
  const map = texture(ctx)
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export function release(parent: T.Object3D) {
  const resources = new Set<{dispose():void}>()
  parent.traverse(o=>{
    if (!(o instanceof T.Mesh || o instanceof T.Points)) return
    resources.add(o.geometry)
    for(const m of Array.isArray(o.material) ? o.material : [o.material]) {
      resources.add(m)
      for(const v of Object.values(m)) if (v instanceof T.Texture) resources.add(v)
    }
  })
  resources.forEach(r=>r.dispose())
  parent.clear()
}

function fallback(root: T.Group) {
  const b = new Batch()
  b.box(0,-.06,-1.5,10,.12,11,'#beb497')
  b.box(0,3.46,-1.5,10,.12,11,'#ece1bd')
  b.box(0,1.7,-6.9,10,3.4,.2,'#eadfbe')
  b.box(0,.6,-6.785,10,1.2,.03,'#6f9482')
  b.box(5.1,1.7,-1.4,.2,3.4,10.8,'#eadfbe')
  b.box(-5,.4,-1.4,.2,.8,10.8,'#6f9482')
  b.box(0,1.76,-6.71,5.68,1.72,.15,'#976038')
  b.box(0,1.76,-6.628,5.46,1.52,.034,'#21463a')
  b.box(3.1,.952,-6.15,1.75,.08,.75,'#9e6036')
  for (const z of rows) for(const x of [-2.44,2.44]) {
    b.box(x,.742,z-.475,3.43,.065,.488,'#a8643d',.014)
    b.box(x,.436,z,3.43,.05,.35,'#a8643d')
    b.box(x,.82,z+.205,3.43,.27,.05,'#985838')
    for(const s of [-1,1]) b.box(x+s*1.47,.36,z-.475,.06,.72,.06,'#324240')
  }
  b.build(root)
}

export function architecture(root:T.Group, lighting:T.Vector2) {
  let destroyed = false
  const base = import.meta.env.BASE_URL+'models/classroom/'
  const ready = Promise.allSettled([
    new GLTFLoader().loadAsync(base+'lecture.glb'),
    new T.TextureLoader().loadAsync(base+'morning.jpg')
  ]).then(([model, light])=>{
    if (destroyed || model.status==='rejected') {
      if (model.status==='fulfilled') release(model.value.scene)
      if (light.status==='fulfilled') light.value.dispose()
      if (!destroyed) fallback(root)
      return
    }
    const lightMap = light.status==='fulfilled' ? light.value : null
    if (lightMap) {
      lightMap.channel = 1
      lightMap.flipY = false
      lightMap.colorSpace = T.SRGBColorSpace
      // Keep neighbouring atlas charts out of thin trim at grazing angles.
      lightMap.generateMipmaps = false
      lightMap.minFilter = T.LinearFilter
    }
    const wood = grain(true), paint = grain(false)
    model.value.scene.traverse(o=>{
      if (!(o instanceof T.Mesh)) return
      o.material.dispose()
      o.material = new T.MeshBasicMaterial({
        map: o.name==='Teak' ? wood : paint, lightMap, lightMapIntensity: 6*Math.PI,
        vertexColors: true
      })
      relight(o.material,lighting,o.name==='Shell')
    })
    root.add(model.value.scene)
  }).catch(()=>{ if(!destroyed) fallback(root) })
  return { ready, stop(){destroyed=true} }
}
