"""Run from the project root with blender -b --python tools/characters/build.py.
Sculpt in centimetres, +Y vertical and +Z toward the class. Each named part
is a rigid joint in the bind pose. The runtime assembles the two skeletons.
"""
import bpy
from math import sin, cos, pi, sqrt, copysign
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
from functools import lru_cache

OUT = Path('public/models/characters').resolve()
OUT.mkdir(parents=True, exist_ok=True)
parts = {}
tau = 2*pi
X, Y, Z = [Vector(a) for a in ((1,0,0),(0,1,0),(0,0,1))]


@lru_cache(None)
def color(hexcode):
    return Vector(tuple(((int(hexcode[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)))


def joint(name):
    global verts, faces, colors
    verts, faces, colors = parts.setdefault(name, ([],[],[]))


def vertex(p, c, shade=1):
    x,y,z = p
    verts.append((x/100,-z/100,y/100))
    colors.append(color(c)*shade)
    return len(verts)-1


def stitch(a,b,reverse=False):
    for j in range(len(a)):
        f = (a[j-1],b[j-1],b[j],a[j])
        faces.append(f[::-1] if reverse else f)


def spline(rows, steps):
    if steps == 1:
        return rows
    result = []
    for i in range(len(rows)-1):
        a,b,c,d = [rows[max(0,min(len(rows)-1,k))] for k in range(i-1,i+3)]
        for j in range(steps):
            t=j/steps
            result.append(tuple(q+.5*t*((r-p)+t*((2*p-5*q+4*r-s)+t*(3*(q-r)+s-p))) for p,q,r,s in zip(a,b,c,d)))
    return result+[rows[-1]]


def power(v,e):
    return copysign(abs(v)**e,v)


def loft(c, rows, n=20, steps=2, e=1, warp=None):
    """Smooth superellipse sections: y, half-width, depth radius, z, x, shade."""
    prev=None
    for y,rx,rz,z,x,s in spline([tuple(r)+(0,0,1)[len(r)-3:] for r in rows],steps):
        ring=[]
        for i in range(n):
            a=i*tau/n
            p=Vector((x+max(.01,rx)*power(cos(a),e),y,z+max(.01,rz)*power(sin(a),e)))
            rgb, shade = (c,s) if not warp else warp(p,c,s)
            ring.append(vertex(p,rgb,shade))
        if prev is None:
            faces.append(tuple(ring))
        else:
            stitch(prev,ring)
        prev=ring
    faces.append(tuple(reversed(prev)))


def oval(c,p,r,n=12,m=8,tilt=0,yaw=0):
    x,y,z=p
    u=Vector((cos(yaw),0,-sin(yaw)))
    v=Vector((sin(yaw),0,cos(yaw)))
    h,w=(cos(tilt)*u+sin(tilt)*Y),(-sin(tilt)*u+cos(tilt)*Y)
    centre=Vector(p)
    for j in range(m+1):
        a=(j/m-.5)*pi
        ring=[vertex(centre+w*r[1]*sin(a)+max(.003,cos(a))*(h*r[0]*cos(i*tau/n)+v*r[2]*sin(i*tau/n)),c) for i in range(n)]
        if j:
            stitch(prev,ring)
        else:
            faces.append(tuple(ring))
        prev=ring
    faces.append(tuple(reversed(prev)))


def path(c,points,n=8,steps=3,axis=Z,flat=1,closed=False):
    """Tapered strokes with a stable cross-section along a Catmull-Rom curve."""
    rows=spline(points,steps)
    centres=[Vector(q[:3]) for q in rows]
    for i,(p,row) in enumerate(zip(centres,rows)):
        t=(centres[(i+1)%len(rows) if closed else min(len(rows)-1,i+1)]-centres[i-1 if i or closed else 0]).normalized()
        b=t.cross(axis)
        if b.length < .001:
            b=t.cross(Y if abs(t.y)<.9 else X)
        b.normalize()
        d=b.cross(t)
        ring=[vertex(p+max(.004,row[3])*(b*cos(tau*j/n)+d*(flat*sin(tau*j/n))),c) for j in range(n)]
        if i:
            stitch(prev,ring)
        else:
            first=ring
        prev=ring
    if closed:
        stitch(prev,first)
    else:
        faces.append(tuple(first))
        faces.append(tuple(reversed(prev)))


def rect(c,p,r,b=.1,yaw=0):
    """Bevelled cuboid, built as a rounded rectangle extrusion."""
    x,y,z=p
    b=min(b,*[a*.98 for a in r])
    for i,angle in enumerate((-90,-45,0,0,45,90)):
        a=angle*pi/180
        ring=[]
        for u,v,start in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
            for k in range(3):
                t=(start+45*k)*pi/180
                dx=(r[0]-b)*u+cos(t)*cos(a)*b
                dz=(r[2]-b)*v+sin(t)*cos(a)*b
                ring.append(vertex((x+dx*cos(yaw)+dz*sin(yaw),y+(-1 if i<3 else 1)*(r[1]-b)+sin(a)*b,z+dz*cos(yaw)-dx*sin(yaw)),c))
        if i: stitch(prev,ring)
        else: faces.append(tuple(ring))
        prev=ring
    faces.append(tuple(reversed(prev)))


def export(name, groups):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects={}
    for key,(points,polys,shades) in parts.items():
        mesh=bpy.data.meshes.new(key)
        mesh.from_pydata(points,[],polys)
        mesh.update()
        mesh.polygons.foreach_set("use_smooth",[True]*len(polys))
        ob=bpy.data.objects.new(key,mesh)
        bpy.context.collection.objects.link(ob)
        objects[key]=mesh
    # Local ambient occlusion. Trace a deterministic cosine-weighted hemisphere
    # against the assembled bind pose. Keep mutually exclusive haircuts apart.
    samples=[(sqrt((i+.5)/16)*cos(2.4*i),sqrt((i+.5)/16)*sin(2.4*i),sqrt(1-(i+.5)/16)) for i in range(16)]
    done=set()
    for keys in groups:
        v,f=[],[]
        for key in keys:
            points,polys,_=parts[key]
            offset=len(v)
            v.extend(points)
            f.extend(tuple(j+offset for j in face) for face in polys)
        tree=BVHTree.FromPolygons(v,f)
        for key in keys:
            if key in done: continue
            done.add(key)
            mesh=objects[key]
            attr=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
            data=[]
            for vert,base in zip(mesh.vertices,parts[key][2]):
                p,n=vert.co,vert.normal
                u=n.orthogonal().normalized()
                w=n.cross(u)
                org=p+n*.00045
                light=1
                for x,y,z in samples:
                    hit=tree.ray_cast(org,u*x+w*y+n*z,.055)[3]
                    if hit is not None:
                        light-=.72/16*(1-hit/.055)
                data.extend((*[min(1,h*light) for h in base],1))
            attr.data.foreach_set('color',data)
    assert done == set(parts)
    dest=OUT/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_materials='NONE',
        export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,
        export_animations=False,export_texcoords=False,export_normals=True)
    print(name,sum(len(a) for a,_,_ in parts.values()),'vertices',dest.stat().st_size,'bytes')
    parts.clear()

skin='C8794D'
rose='BF623D'
shadow='8C432B'
peach='E69262'
hair='332729'
grey='75625B'
silver='B3A294'
ink='231D24'
black='1F1820'
ivory='FFFAE7'
gold='ECAC4A'
leather='513027'


def spectacles(x,y,z,w,h,student=False):
    for s in (-1,1):
        frame=[]
        for i in range(40):
            a=tau*i/40
            dx=w*power(cos(a),.48)
            dy=h*power(sin(a),.48)
            frame.append((s*(x+dx+dy*.04),y+dy,z-dx*.12,.44 if student else .56+.21*sin(a)))
        path(ink,frame,8,1,closed=True)
        if not student:
            path('714737',[(s*(x+q*w),y-h*sqrt(sqrt(1-q**4)),z-q*w*.12+.35,.13) for q in (-.95,-.75,-.3,.3,.75,.95)],6,2)
        rect(ink,(s*(x+w),y+h*.49,z-.12*w),(1,.8,.62),.28)
        for j in (-1,1):
            oval(gold,(s*(x+w+j*.41),y+h*.49,z-.12*w+.62),(.145,.145,.09),8,4)
    path(ink,[(-2,y+1,z+.35,.58),(0,y+1.75,z+1.3,.61),(2,y+1,z+.35,.58)])


def professor_head():
    joint('Face')
    def sculpt(p,c,v):
        x,y,z=p
        if z>7:
            cheek=max(0,1-((abs(x)-9)/5)**2-((y-151)/4.5)**2)
            eye=max(0,1-((abs(x)-6)/6)**2-((y-157)/5)**2)
            p.z+=1.15*cheek-.72*eye
            if cheek>.45: c='CB7149'
            v*=1-.22*eye
        return c,v
    loft(skin,[(139,2,3,9),(139.7,6,6.7,9),(142,9,8.7,8.1),(147,12.6,11,6.9),
               (151.5,14.4,12.2,6),(156,14.1,12.9,5.7),(162,14,13.3,5.1),
               (167,13.2,12.4,5),(171,10.6,10.4,5),(173.4,6,6.3,5),(174,1,1,5)],40,3,.88,sculpt)
    # One long, ruddy, slightly crooked nose.
    loft(rose,[(149.5,.4,.6,22.6),(150.2,2.65,2.8,22.8),(152.2,3.85,4.2,22.5),
               (154.1,3.4,3.9,22.1),(156.4,2,2.6,20.5),(160,1.5,2,18),(162,.3,.6,17)],24,3)
    oval('DC8154',(-.7,153.3,26.08),(1.15,.48,.23),14,8,tilt=.12)
    for s in (-1,1):
        oval(rose,(s*3.1,151.4,21.2),(1.55,1.38,1.85))
        oval('723623',(s*2.65,150.42,22.65),(.87,.48,.58),tilt=.25*s)
        oval(rose,(s*14.45,154,5.8),(3.55,5.25,2.55),20,14,-s*.27)
        oval(shadow,(s*15.35,154.55,7.75),(1.76,3,.55),14,10,-s*.3)
        path(peach,[(s*14.2,156.5,8,.32),(s*16,157.3,7.8,.61),(s*16.7,155.3,7.84,.6),(s*15.55,153,8.23,.35)])
        oval(skin,(s*14.1,153.5,8),(1.25,1.45,.9))
        oval('A45135',(s*6.5,154,17.1),(5.5,2.5,1.6),18,10,-s*.05)
        oval(ivory,(s*6.42,157.25,16.98),(4.72,4.55,4.18),24,16)
        # Wrinkles following the lower lids and crows' feet.
        for k in range(2):
            path('9F5032',[(s*10.6,154.3-k*.8,17.3,.04),(s*11.8,154.35-k*.9,16.4,.15),(s*12.8,154.65-k*1.25,14,.03)],6)
        path('A35538',[(s*4,152.2,18.5,.04),(s*7,151.65,18.4,.14),(s*10,152.55,17.9,.04)],6)
    oval('663328',(10.1,146.7,14.9),(.48,.46,.34))
    for k in range(2):
        path('B36945',[(-7,166.1+k*1.65,16.44-k*.7,.02),(-3,165.7+k*1.65,17.66-k*.65,.11),
                         (2,165.8+k*1.65,17.83-k*.65,.13),(7,166.3+k*1.65,16.3-k*.7,.02)],6)
    # Receding hairline with temple tufts, and four tenacious strands.
    oval(hair,(0,159.9,-1.65),(13.1,10.3,7.38),24,14)
    for s in (-1,1):
        oval(hair,(s*12.3,161,3.7),(2.42,6.25,7.8),20,14,-s*.07)
        for i in range(6):
            z=10.4-i*1.7
            x=13.55+.95*sin(i*.55)
            path(silver if i in (1,3) else grey,[(s*(x-1),166.6-i*.32,z-2,.08),(s*x,163.3,z,.65),
                     (s*(x+.1),159.2,z+.4,.46),(s*(x-.38),155.8+i*.4,z+.35,.09)],7)
        path(hair,[(s*11,165,9,.3),(s*13,163.6,11,1.05),(s*13.6,157.5,10.5,.36)])
    for i in range(5):
        path(grey if i==3 else hair,[(-13,163,7+i*.69,.5),(-11,169,6.7+i*1.23,.76),
             (-5,173.75-i*.35,5.9+i*1.5,.62),(2,174.55-i*.47,5.4+i*1.68,.49),
             (8,172.5-i*.39,5+i*1.65,.48),(12,167-i*.52,6+i*1.52,.08)],8,5)
    joint('Frames')
    spectacles(6.94,157.0,22.25,6.16,5.22)
    for s in (-1,1):
        path(ink,[(s*13.36,159.5,21.5,.62),(s*14.63,159.56,20.5,.69),
                  (s*14.86,159.25,7,.55),(s*14.7,156,3,.45)])
        rect(gold,(s*14.99,159.48,18.4),(.13,.36,.92),.1)
        # Thin off-centre lens reflection.
        path('CCECE4',[(s*7.5-3.95,158.6,22.95,.03),(s*7.5-2.55,160.63,22.93,.19),(s*7.5-2,161.3,22.88,.04)],6)
    joint('Eyes')
    for s in (-1,1):
        x=s*5.98
        oval('502B21',(x,157.15,20.94),(1.96,2.26,.55),18,10)
        oval('171423',(x,157.3,21.36),(1.4,1.73,.36),16,10)
        oval('FFFFFF',(x-.66,158.32,21.69),(.52,.58,.16),10,6)
        oval(ivory,(x+.66,156.6,21.68),(.21,.21,.07),8,4)
    for side,s in enumerate((-1,1)):
        joint('Brow'+str(side))
        path(hair,[(s*1.38,163.12,20,.22),(s*3.28,164.32,20.18,1.25),(s*6.72,165.04,19.56,1.38),
                     (s*10,164.7,17.66,1.08),(s*12.9,162.87,14,.08)],12,4)
        path(grey,[(s*3,164.56,21.29,.05),(s*6.4,165.51,20.86,.18),(s*10,165.06,18.38,.04)],6)
    for top in (True,False):
        joint('UpperLid' if top else 'LowerLid')
        for s in (-1,1):
            for j in range(9):
                a=pi*.5*(j/8 if top else j/8-1)
                ring=[]
                for i in range(32):
                    t=tau*i/32
                    ring.append(vertex((s*6.42+5.06*cos(t)*max(.001,cos(a)),157.25+5.05*sin(a),16.98+5.05*sin(t)*max(.001,cos(a))),skin if j!=(0 if top else 8) else shadow))
                if j: stitch(prev,ring)
                prev=ring
    joint('Mouth')
    oval('763425',(0,145.55,17.89),(5.38,2.82,.85),24,12)
    oval('37171E',(0,145.72,18.26),(4.93,2.56,.76),24,12)
    oval('CD6357',(0,144.56,18.82),(3.44,1.15,.32),20,10)
    rect('FFF5D8',(0,147.02,18.9),(3.8,.71,.25),.23)
    joint('Whiskers')
    for s in (-1,1):
        path('30252A',[(s*.1,149.14,19.6,1.27),(s*3.25,149.25,20.15,3.06),
            (s*7.56,148.24,19.78,3.31),(s*11.72,147.58,18.1,2.38),(s*15.29,148.05,16,1.05),
            (s*16.7,149.94,14.91,.05)],14,5,flat=.84)
        for k in range(5):
            path(['65504A','473639','584644','46363A','856B5F'][k],[(s*1.7,150.9-k*.91,22.48,.02),
                (s*5.5,150.68-k,22.49+.33*sin(k*.75),.18),(s*9.8,149.36-k*.9,21.04,.24),
                (s*13.8,148.68-k*.45,17.96,.15),(s*16.23,149.05-k*.14,15.75,.02)],6,3)

shirt='E6EBD7'
seam='B9CABB'
pants='77503D'


def professor_body():
    joint('Legs')
    # Split the waistband into two half rings, then bridge the inseams.
    # A shared central row makes the transition from hip to thigh continuous.
    halves=[]
    for y,w,d in ((80,15.46,11.17),(84,15.55,12.5),(91,15.23,12.84),(98,14.5,12.8),(101,13.7,12)):
        ring=[vertex((w*power(sin(tau*i/32),.78),y,d*power(cos(tau*i/32),.78)),pants) for i in range(32)]
        if halves: stitch(ring,prev)
        else:
            halves=[ring[:17],ring[16:]+ring[:1]]
        prev=ring
    faces.append(tuple(ring))
    bridge=[vertex((0,77-1.5*sin(pi*i/8),-11.17*cos(pi*i/8)),pants) for i in range(1,8)]
    halves[0]+=bridge
    halves[1]+=bridge[::-1]
    for s in (-1,1):
        x=s*10.5
        rows=[(12,5.35,6.8,.8,x),(12.6,6.32,7.3,1,x),(16,6.14,7.15,.3,x),
              (18,5.77,6.91,-.68,x),(21,6.05,6.95,-.2,x),(43,5.58,6.66,1.3,x*.95),
              (47,6.14,7.43,1.15,x*.91),(53,6.11,7.69,.85,x*.89),
              (70,7.36,9.48,0,x*.811),(74,7.61,10.06,0,x*.77)]
        prev=None
        for y,w,d,z,cx in spline(rows,2):
            ring=[]
            for i in range(24):
                a=tau*(i-2)/24
                ring.append(vertex((cx+s*w*power(sin(a),.83),y,z+s*d*power(cos(a),.83)),pants))
            if prev: stitch(ring,prev)
            else: faces.append(tuple(reversed(ring)))
            prev=ring
        stitch(halves[0 if s>0 else 1],prev)
        loft('623F34',[(12.8,6.42,7.4,1,x),(13.23,6.52,7.6,1,x),(15.79,6.34,7.44,.5,x),(16.05,6.22,7.33,.5,x)],16,1,.76)
        path('865C43',[(s*10.5,16.1,7.81,.06),(s*9.3,45,8.56,.15),(s*8,69,9.44,.14),(s*7.5,80,10.41,.05)],6)
        # White ribbed socks inside broad, cross-strapped leather sandals.
        loft('EEE7CB',[(2.5,4.3,4.7,0,x),(6.2,4.5,5.25,0,x),(12.3,4.68,5.36,0,x),(15,4.8,5.62,0,x)],14)
        oval('EEE7CB',(s*11,5.12,5.45),(5.13,3.54,11.5),18,10,yaw=s*.08)
        rect('38282A',(s*11,1.37,4.91),(5.95,1.37,13.17),1.33,s*.08)
        rect('A1683C',(s*11,2.67,4.91),(5.8,.48,13),.46,s*.08)
        for z,h in ((4,9.5),(12,8.58)):
            path(leather,[(s*5.85,2.85,z-1,.91),(s*6.47,6.9,z-.6,1.04),(s*10.6,h,z,1.15),
                       (s*15.76,7,z+.1,1.09),(s*16.64,3,z+.3,.84)],8,4,flat=2.09)
        rect(gold,(s*15.6,7.8,4.28),(.95,.7,1.86),.38)
        path(leather,[(s*6,4.6,4,.6),(s*6.7,6,-4,1),(s*10.8,6.4,-6,1.09),(s*15,6,-4,1),(s*16.2,5,3,.74)],8,3,Y,1.28)
    loft(leather,[(95,14.7,12.96),(95.4,15,13.13),(99.4,14.92,13.18),(99.74,14.6,12.96)],28,1,.78)
    rect('D9A852',(0,97.5,13.24),(3.46,2.2,.46),.34)
    rect(leather,(0,97.5,13.64),(2.8,1.58,.25),.21)
    rect(gold,(1.28,97.48,13.9),(1.97,.25,.12),.1)
    for s in (-1,1):
        for x,z,a in ((7.4,12.42,.26),(14.88,2,1.44),(7.4,-12.42,2.8)):
            rect(pants,(s*x,97.31,z),(1.16,2.9,.34),.26,s*a)
    joint('Shirt')
    loft(shirt,[(97.6,13.55,11.4),(99.9,14.48,12.8),(101.3,16.31,14.11,.7),(103.4,16.35,14.48,.84),
                (105.4,15.86,14.14,.64),(111,15.87,13.72,.44),(122,16.9,11.69,.22),
                (128.6,18.55,10.64,0),(132.7,17.8,9.69,-.43),(135.35,12.64,8.78,0),(136.8,7,6,1)],28,2,.9)
    loft(skin,[(126,5,5,1),(133,6.4,6.31,1.1),(138,5.64,5.78,2.9),(146,7,6.28,5.2),(149,7,6.8,5.4)],20)
    # Placket and buttons follow the curve of the belly.
    def front(y):
        return 15.36-.115*(y-103)-.00255*(y-103)**2
    path(seam,[(1.31,y,front(y),.13) for y in (100,103,108,114,121,128,132)],6)
    for y in (102.6,109.75,116.85,124,130.85):
        oval('ABB5A4',(0,y,front(y)),(.65,.65,.28))
        oval('FFFEF0',(0,y+.11,front(y)+.18),(.53,.52,.25))
    loft('CAD7C5',[(132,8.87,8.59,1.29),(134.8,9.16,8.45,1.61),(138.26,8.62,7.69,1.74),(138.55,7.38,6.56,1.74)],22)
    for s in (-1,1):
        path('FFFBE3',[(s*6.77,127.23,10,.12),(s*5.96,130.67,10.53,2.63),(s*5.23,134.6,9.21,4.07),(s*6.55,137.4,7.73,2.45),(s*7.94,138,4.28,1.11)],8,3,flat=.27)
    # Breast pocket, contrast stitching, two click pens.
    rect(seam,(9.09,119,10.68),(5.03,4.94,.6),.56,.32)
    rect(shirt,(9.18,119.03,10.96),(4.8,4.8,.62),.57,.32)
    rect('FBF9DD',(9.4,123.16,11.63),(5.12,.7,.35),.26,.32)
    for x,c,dy in ((7.52,'2E448B',.69),(9.58,'C63226',-.52)):
        z=11.37-(x-9)*.31
        rect(c,(x,125.22+dy,z),(.62,3.01,.52),.46)
        rect(gold,(x,127.2+dy,z),(.67,.24,.63),.2)
        rect(c,(x+.18,122.71,z+1.05),(.26,1.55,.18),.16)
        path(c,[(x+.18,124,z+1.05,.25),(x+.18,124.85,z+.97,.27),(x,125,z,.24)],6,2,X)
    for s in (-1,1):
        joint('Sleeve'+str(int(s>0)))
        x=s*19
        loft(skin,[(98.58,1.52,1.56,0,x),(99.6,4.03,4.13,0,x),(104,4.66,4.8,0,x),(119,5.19,5.49,0,x)],14)
        loft(shirt,[(111,6,6.36,0,x),(111.4,6.7,7.05,0,x),(118.5,6.7,7.41,0,x),
                    (127.4,7.37,8.33,0,s*18.68),(131.54,6.6,7,0,s*17.88),(134.3,3.11,3.92,0,s*16)],18,2)
        loft('D2DDC9',[(111.54,6.99,7.27,0,x),(112.1,7.11,7.41,0,x),(114.67,6.94,7.43,0,x),(114.96,6.54,7.21,0,x)],18,1)
        joint('Forearm'+str(int(s>0)))
        loft(skin,[(73.24,2.88,3.2,0,x),(75,3.16,3.47,0,x),(80,3.18,3.68,0,x),(94,4.8,5.06,0,x),(100,4.69,4.77,0,x),(103.5,3.48,3.61,0,x),(104.6,1.6,2.1,0,x)],16)
        if s>0:
            loft(leather,[(78,3.65,4.12,0,x),(80.9,3.89,4.46,0,x)],16)
            oval(gold,(x,79.34,-4.08),(2.2,2.2,.66))
            oval(ivory,(x,79.34,-4.55),(1.92,1.92,.43))
            path(ink,[(x-1.1,80,-4.95,.13),(x,79.42,-5.02,.14),(x,78.01,-4.88,.1)],6,1)


def hand(name):
    joint(name)
    # Wrist at origin. Fingers point up in the hand's own space.
    chalk=name=='Chalk'
    anomaly=name=='Six'
    point=name=='Point'
    s=-1 if chalk else 1
    loft(skin,[(-1.7,2.55,2.67),(1.3,3.14,2.86),(5.6,4.99,2.84),
               (8.9,5.24,2.23),(10.76,4.04,1.35),(11.07,3,.85)],16,2,.77)
    path(skin,[(s*-2.3,3.57,.08,2.36),(s*-4.5,6,1.06,1.85),(s*(-6.42 if anomaly else -4.54),7.43,2,1.55),
               (s*(-9.19 if anomaly else -2.68),9.15,3,1.36),(s*(-10 if anomaly else -2.02),9.54,3.24,.18)],10,3)
    fingers=5 if anomaly else 4
    for i in range(fingers):
        k=i-(fingers-1)*.5
        x=s*k*(2.06 if anomaly else 2.47)
        length=(8.3,10,9.26,8.53,6.82)[i if anomaly or i<3 else 4]
        r=1.09 if anomaly else 1.29
        if chalk or (point and i):
            path(skin,[(x,8.52,0,1.38),(x,11,.7,1.37),(x,11.88,3.6,1.31),
                    (x,9.9,5.07,1.22),(x,8,4.47,1.05),(x,7.66,4.1,.34)],10,3)
        else:
            dx=s*k*(2.68 if anomaly else .54)
            if point: dx=-1.2
            z=.06 if anomaly or point else 2.82
            path(skin,[(x,8.69,0,r*1.07),(x+.38*dx,10.17+.29*length,z*.19,r),
                 (x+.94*dx,9.6+length-.86,z*.78,r*.94),(x+dx,9.6+length,z,r*.67),
                 (x+dx,9.92+length,z+.11,.09)],10,3)
    if chalk:
        path('FFFDEE',[(-5.16,9.5,2.07,.69),(5.35,9.5,2.07,.74),(10.7,9.5,2.07,.66),(11.1,9.5,2.07,.59)],12,1)


def professor():
    professor_body()
    professor_head()
    names=['Chalk','Open','Point','Six']
    for name in names: hand(name)
    export('professor',[[key for key in parts if key not in names]]+[[key] for key in names])


professor()
