import * as T from 'three'
import { Batch, randomStream, windows } from './model'

export function air(root:T.Group) {
  const t = {value:0}, sun = {value:1}, film = {value:0}
  const layers = new Batch()
  for(const z of windows) for(const offset of [-.83,-.4,.12,.78]) {
    const g=new T.PlaneGeometry(1,1)
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i++) {
      const x=uv.getX(i)*7.6
      position.setXYZ(i,x-4.87,.91+uv.getY(i)*1.94-.305*x,z+offset-.58*x)
    }
    layers.add(g,'#ffffff',0,0,0,0,0,0,false)
  }
  const glow=new T.ShaderMaterial({
    uniforms:{sun},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.AdditiveBlending,
    vertexShader:`varying vec2 st;varying vec3 p;
    void main(){
      st=uv;p=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 st;varying vec3 p;uniform float sun;
    void main(){
      float shade=sin(st.y*9.425+.42);
      float edge=smoothstep(.0,.24,st.y)*(1.-smoothstep(.74,1.,st.y));
      float fades=smoothstep(.035,.56,p.y)*smoothstep(-6.79,-6.3,p.z);
      fades*=smoothstep(.01,1.05,distance(cameraPosition,p))*(1.-smoothstep(.12,1.,st.x));
      gl_FragColor=vec4(1.,.65,.275,sun*edge*fades*(.048+.031*shade));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  const shafts=layers.build(root,glow)
  shafts.renderOrder=3
  const b=new Batch()
  b.box(0,3.02,-.48,.49,.19,.36,'#485053',.032)
  b.box(0,3.22,-.48,.074,.35,.074,'#455256')
  b.tube(0,3,-.68,.085,.085,.105,'#292623',Math.PI/2)
  b.build(root)
  // Five soft, overlapping sections of the projected cone. Depth testing keeps
  // the beam behind foreground geometry with no second scene render or depth copy.
  const cone=new Batch()
  for(let i=-2;i<=2;i++) {
    const g=new T.PlaneGeometry(1,1)
    const {position,uv}=g.attributes
    for(let k=0;k<4;k++) {
      const f=uv.getY(k),x=uv.getX(k)-.5
      position.setXYZ(k,x*(.10+5.3*f),3-f*(1.24+i*.31),-.735-f*5.86)
    }
    cone.add(g,'#ffffff',0,0,0)
  }
  const beamMat=new T.ShaderMaterial({
    uniforms:{film},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:glow.vertexShader,
    fragmentShader:`varying vec2 st;varying vec3 p;uniform float film;
    void main(){
      float side=1.-smoothstep(.18,.5,abs(p.x)/(.10+5.3*st.y));
      float f=smoothstep(0.,.58,distance(cameraPosition,p))*smoothstep(0.,.14,st.y);
      gl_FragColor=vec4(.23,.55,1.,.029*film*f*side/(.15+st.y));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  const beam=cone.build(root,beamMat)
  beam.renderOrder=4
  const rnd=randomStream(668)
  const a=new Float32Array(3*1350)
  for(let i=0;i<a.length;i+=3) {
    a[i]=rnd()*9.6-4.8
    a[i+1]=rnd()*3.06+.12
    a[i+2]=rnd()*7.45-6.6
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(a,3))
  const dust=new T.Points(g,new T.ShaderMaterial({
    uniforms:{t,sun,film},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float t,sun,film; varying float brightness;
    void main(){
      float seed=position.x*38.+position.z*71.;
      vec3 p=position+.095*vec3(sin(seed+t*.42),sin(seed+t*.53),cos(seed*.73-t*.27));
      float h=p.y+.305*(p.x+5.);
      float band=abs(mod(p.z+.58*(p.x+5.)+6.5,3.)-1.5);
      float lit=smoothstep(.82,1.1,h)*(1.-smoothstep(2.53,2.9,h))*(1.-smoothstep(.85,1.18,band));
      float r=max(.0,-(p.z+.71)/5.89);
      float beam=1.-smoothstep(.66,1.,length(vec2(p.x,(p.y-3.+r*1.24)*3.3))/(.05+2.82*r));
      brightness=(lit*sun*.64+film*beam)*(.61+.37*sin(t*1.45+seed));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      brightness*=smoothstep(.26,.96,-mv.z);
      gl_PointSize=clamp(6./max(.1,-mv.z),1.55,5.);
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`uniform float film; varying float brightness;
    void main(){
      gl_FragColor=vec4(mix(vec3(1.,.79,.39),vec3(.64,.81,1.),film),
        brightness*(1.-smoothstep(.08,.49,length(gl_PointCoord-.5))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  dust.renderOrder=5
  root.add(dust)
  return (time:number,warm:number,dark:number,cold:number)=>{
    t.value=time
    sun.value=(1+warm*.9)*(1-dark)*(1-.82*cold)
    film.value=dark
    beam.visible=dark>.001
    shafts.visible=dark<.999
  }
}
