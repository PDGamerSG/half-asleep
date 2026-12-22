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
    def folds(p,c,v):
        x,y,z=p
        waist=max(0,1-((y-104)/9)**2)
        fold=sin(x*1.03+y*.41)*sin(x*.36)*waist
        p.z+=fold*.48
        p.y+=.33*waist*sin(x*.53)
        return c,v+.08*fold
    loft(shirt,[(97.6,13.55,11.4),(99.9,14.48,12.8),(101.3,16.31,14.11,.7),(103.4,16.35,14.48,.84),
                (105.4,15.86,14.14,.64),(111,15.87,13.72,.44),(122,16.9,11.69,.22),
                (128.6,18.55,10.64,0),(132.7,17.8,9.69,-.43),(135.35,12.64,8.78,0),(136.8,7,6,1)],44,3,.9,folds)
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
    for y in (115.07,116.45,117.83,119.21,120.59,121.97):
        path('CAD1BD',[(13.65,y,10.13,.068),(13.65,y+.83,10.13,.068)],5,1)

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
        loft(shirt,[(111,6,6.36,0,x),(111.4,6.7,7.05,0,x),(118.5,6.7,7.41,0,x),
                    (127.4,7.37,8.33,0,s*18.68),(131.54,6.6,7,0,s*17.88),(134.3,3.11,3.92,0,s*16)],18,2)
        loft('D2DDC9',[(111.54,6.99,7.27,0,x),(112.1,7.11,7.41,0,x),(114.67,6.94,7.43,0,x),(114.96,6.54,7.21,0,x)],18,1)
        joint('Forearm'+str(int(s>0)))
        loft(skin,[(73.24,2.88,3.2,0,x),(75,3.16,3.47,0,x),(80,3.18,3.68,0,x),(94,4.8,5.06,0,x),(98,4.78,4.85,0,x),
                  (101,4.94,5.18,0,x),(104,4.66,4.8,0,x),(110,4.92,5.07,0,x),(119,5.19,5.49,0,x)],16)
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
                    (x,9.9,5.07,1.22),(x,8,4.47,1.05),(x,7.66,4.1,.34)],10,3,X)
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

# The student kit uses white cloth and complexion parts. Per-variant tints
# multiply the baked lighting in linear space when assembling a shared mesh.
white='FFFFFF'
dark='29202A'
blackhair='261C24'
locks='3C2B2B'


def student_body():
    joint('Jeans')
    for s in (-1,1):
        path('435067',[(s*10,6,38,4.4),(s*10,24,37.8,5.55),(s*10,44,39,6.97),
            (s*10,51.53,37,7.3),(s*9.2,52.6,27,7.6),(s*8.2,53.3,3,8.54),(s*7.5,53.75,-4,7.4),
            (s*7.5,54.21,-9.4,3.66)],10,2,X)
        rect('EBDABD',(s*10,2,42),(5.21,1.65,11.33),1.63)
        oval('3E3945',(s*10,5.44,42),(5.12,3.4,11.07),10,6)
        oval('3E3945',(s*10,7.34,38.1),(5.23,5,6.5),10,6)
        for z in (43,45.4):
            path('FAF1D9',[(s*6,6.45,z,.36),(s*10,8.95,z,.41),(s*14,6.45,z,.36)],5,2,Y)
    joint('Torso')
    loft(white,[(53,14.65,11,0,0,.75),(56.2,16,12.81),(58.41,16.78,13.57),(61,17.1,13.47),
             (64.5,16.41,12.8),(78,15.81,11.17),(92,17.04,11.5),(98,18.55,10.58),
             (101.47,17.41,9.69),(104.2,12.2,8.03),(105.18,7.7,6.72)],18,2,.88)
    joint('Neck')
    loft(white,[(96,6.4,6.3),(103,5.29,5.45,1),(111,5.5,5.37,3),(116,6.6,6.34,4)],14)
    for s in (-1,1):
        side=str(int(s>0))
        joint('Upper'+side)
        x=s*18.45
        loft(white,[(71.42,1.62,1.71,0,x),(72.74,4.71,4.91,0,x),(76.23,6.38,6.62,0,x),
            (88,6.33,6.96,0,x),(96.54,6.81,7.38,0,x),(101.23,5.3,5.79,0,x),(103.21,1.68,2.1,0,x)],14,2)
        joint('Arm'+side)
        path(white,[(s*22.27,82.62,10.85,1.19),(s*22.14,82.51,12.7,4.6),
                    (s*21.95,82.4,16.92,6.61),(s*21.66,82.5,20.47,6.31),(s*20.13,82.2,25,6.3),
                    (s*18.56,81.97,30.22,6.22),(s*17.14,81.66,33.4,4.34)],14,2,X)
        path('D5D5D5',[(s*18.18,81.68,31.5,5.23),(s*16.88,81.59,34.61,4.89)],12,1,X)
        joint('Hand'+side)
        oval(white,(s*15.13,79.58,37.81),(4.26,2.86,6.07),12,6,yaw=-s*.42)
        for i in range(4):
            a=s*(i-1.5)*1.89
            length=(6.4,7.6,7.16,5.6)[i]
            path(white,[(s*14.91+a,79,39.34,.99),(s*13.41+a,78.61,42.75,1.04),
                        (s*11.61+a,77.45,39.24+length,.9),(s*11.41+a,77.23,39.62+length,.37)],7,2,X)
        path(white,[(s*13.69,79,37,1.41),(s*10.84,78,38.3,1.2),(s*8.91,77.55,40.66,.99),(s*8.62,77.48,41,.23)],8,2,X)
        # Rest fingertips on the 76 cm desk.
        verts[:]=[(x,y,z-.0052) for x,y,z in verts]
        joint('Band'+side)
        for y,c,h in ((89.7,'E9A347',1.46),(92.18,'F1EBD4',.76)):
            loft(c,[(y,6.78,7.26,0,x),(y+h,6.84,7.39,0,x)],14,1)
        if s>0:
            # Small embroidered planet patch on the benchmate's sleeve.
            oval('EAD3A1',(x+6.47,96.67,.47),(.59,2.81,2.79),14,8)
            oval('39536A',(x+6.82,96.67,.47),(.42,2.38,2.37),14,8)
            oval('E59141',(x+7.16,96.67,.47),(.31,1.48,1.44),12,7)
            path('F9E7CB',[(x+7.19,95.68,-1.26,.18),(x+7.51,96.74,.41,.21),(x+7.19,97.83,2.24,.18)],6,2,X)
    joint('Hood')
    loft('E3E3E3',[(82,2.5,1.7,-11.1),(84,7,3.36,-10.18),(92.9,13.71,5.09,-10.28),(99,14.8,6.39,-9.39),
           (102.42,12.42,6.77,-6.61),(105,8.45,5.95,-4.27)],16,2)
    for s in (-1,1):
        path(white,[(0,102,-13.29,3.16),(s*9,102.07,-11.88,3.87),(s*11.74,103.86,-3.8,4.05),
             (s*9.46,103.15,5.2,4.17),(s*1.88,100.09,10,2.87)],10,3,Y)
        path('C4C4C4',[(s*4,102,-16.02,.11),(s*2.68,95,-15.9,.42),(0,85,-14.26,.07)],6,2)
    joint('Strings')
    for s in (-1,1):
        oval(gold,(s*4.23,100.91,12.78),(.72,.76,.52),8,5)
        path('F1E8D2',[(s*4.3,101.21,13.28,.33),(s*5.51,94,12,.35),(s*5.29,87+1.55*s,11.43,.29)],6,3)
        rect('C38B55',(s*5.29,87+1.55*s,11.47),(.38,1.14,.38),.32)
    joint('Cans')
    path('24283A',[(-11.52,100,7.82,2.01),(-12.76,102,-1.32,1.46),(-7.53,105.85,-9.57,1.53),
                    (0,106.36,-11.93,1.9),(7.53,105.85,-9.57,1.53),(12.76,102,-1.32,1.46),(11.52,100,7.82,2.01)],10,4,Y)
    for s in (-1,1):
        oval('252734',(s*10.2,98.2,10),(3.2,5.54,5.16),18,12,yaw=s*.41)
        oval('EE9241',(s*12.7,98.28,9.01),(1.56,5.22,5.1),18,12,yaw=s*.41)
        oval('373B49',(s*13.55,98.23,8.67),(1.6,4.68,4.55),18,12,yaw=s*.41)
        oval('171F29',(s*14.59,98.31,8.2),(1,3.18,3.41),16,10,yaw=s*.41)
        for j in (-1,0,1):
            path('FFC262',[(s*(15.65+j*.33),98.3-(1.6-abs(j)*.82),7.85+j*.89,.22),
                 (s*(15.65+j*.33),98.3+(1.6-abs(j)*.82),7.85+j*.89,.22)],6,1,X)
    # Lift the ear cups out of the folds of the hoodie.
    verts[:]=[(x,y-.027,z+.012) for x,y,z in verts]
    joint('Knit')
    loft('E0E0E0',[(101.4,8.83,8.15,1),(104.69,9.02,8.24,1),(106.79,8.38,7.93,1)],18)
    loft('DFDFDF',[(53.51,15.48,11.82),(58.55,17.07,13.76)],18,1,.88)
    joint('Stripes')
    for y,d in ((88,11.79),(91,11.86)):
        loft('FFF2CA',[(y,17.29,d),(y+1.26,17.4,d)],20,1,.88)
    joint('Kurta')
    loft(white,[(51,17.27,13),(55,16.52,13.7),(63,16.7,13.46)],16,2)
    loft('E6E6E6',[(102,8.42,7.51,.7),(106,7.67,7.34,1.44)],16)
    joint('BraidTrim')
    path('F9BA58',[(0,82.64,11.53,.51),(0,93.8,11.9,.57),(0,99,10.74,.68),(0,104,8.26,.43)],6,2)
    for y in (85,90,95,100): oval('F5DDA6',(0,y,11.93-max(0,y-95)*.33),(.65,.71,.42),8,4)
    for s in (-1,1):
        path('E7B764',[(s*2,100.9,10.16,.27),(s*5.71,103.52,7.54,.27),(s*7.51,104.94,2.34,.32)],6,2)


def student_face():
    joint('Skin')
    loft(white,[(105.85,1.69,3.44,7),(107,5.41,6.73,6),(110.9,9.93,9,4.83),
              (115.21,12.07,10.44,3.89),(121,12.23,11.23,3.45),(126,11.67,10.6,3),
              (130.45,8.88,8.82,2.56),(132.75,4,4.35,2.7),(133,1.42,1.28,2.7)],24,2,.91)
    oval('FFDBCC',(0,115.78,14.31),(2,1.68,2.23),14,8)
    for s in (-1,1):
        oval('FFE4D0',(s*12.01,116.49,3.76),(2.37,3.45,2.04),12,8,-s*.27)
        oval('C08374',(s*12.48,116.79,5.17),(1.2,1.89,.57),10,6,-s*.21)
    joint('Features')
    for s in (-1,1):
        path(dark,[(s*2.11,122.59,14.68,.19),(s*5.41,123.72,13.99,.65),(s*8.12,123.21,12.53,.44),(s*9.26,122.4,11.57,.04)],7,3)
        path('522D2C',[(s*2.27,118.44,14.41,.07),(s*5.24,117.57,14.1,.24),(s*8.48,118.04,11.74,.12)],6,3)
    path('642C26',[(-2.51,111.47,13.91,.08),(-.48,111.64,14.36,.28),(2.29,111.42,14,.12)],7,3)
    joint('Blink')
    for s in (-1,1):
        oval('FFF9E6',(s*5.34,118.84,13.14),(3.37,3.26,1.9),16,10,yaw=s*.39)
        oval('2A1C25',(s*5.02,118.75,14.91),(1.28,1.71,.55),12,8,yaw=s*.28)
        oval('FFFBF0',(s*5.02-.44,119.42,15.36),(.37,.43,.14),8,4)
    joint('MateFace')
    for s in (-1,1):
        path('90422A',[(s*3.71,115.29,14.26,.025),(s*5.55,114.94,13.53,.155),(s*7.77,115.67,12.49,.025)],6)
        for x,y,z in ((7.93,115.52,12.14),(8.83,114.71,11.26),(7.72,114.41,12.03)):
            oval('94432A',(s*x,y,z),(.21,.2,.23),7,4)
        path('C17349',[(s*11.67,117.22,5.36,.12),(s*12.75,118.57,5.36,.33),
                      (s*13.57,117.46,5.34,.4),(s*12.81,115.49,5.39,.16)],7)
        for j in range(3):
            path(locks,[(s*11.27,124.8+j*.9,9.72,.11),(s*12.82,124.02+j*1.24,4.12,.49),
                    (s*12.78,122.12+j*1.2,-2.04,.49),(s*10.11,119+j,-7.83,.07)],7,4)
    joint('Specs')
    spectacles(5.93,118.91,16.05,5.23,4.33,True)
    for s in (-1,1):
        path('2A2024',[(s*11.16,121.03,15.52,.53),(s*12.96,120.91,13.71,.47),(s*13.31,119.96,4.39,.42)],7,2)
    joint('Drool')
    path('96DCE2',[(0,0,0,.51),(.11,-1.69,.13,.36),(-.1,-3.65,.14,.18),(0,-5.1,.19,.31)],8,3)
    oval('9FE5E3',(0,-5.61,.2),(.8,1.04,.78))
    oval('F6FFFE',(.51,-5.47,.62),(.23,.38,.23),8,4)
    joint('Puddle')
    oval('96C9CA',(0,0,0),(3.69,.19,2.26))
    oval('A9DADA',(2.61,0,-1.16),(2.18,.14,1.24))
    oval('D9FFFF',(2.94,.12,.5),(.65,.14,.46),8,4)


def student_hair():
    joint('Cap')
    oval(blackhair,(0,123.29,-.85),(12.98,11.58,11.85),20,12)
    oval(blackhair,(0,126.89,3.1),(12.79,8.25,11.47),18,10)
    for s in (-1,1):
        path(blackhair,[(s*11.19,118.11,7.21,.21),(s*11.69,123.79,6.28,1.48),(s*9.16,127.57,6.65,3.28)],8)
    joint('Fringe')
    for k in range(5):
        x=-10+k*4.01
        path(locks if k==2 else blackhair,[(x+3.48,132,4.75,2.17),(x+3,131.33,10,3.71),(x,128.33,13.62,2.72),
           (x-1.27,123.77+1.75*sin(k*4),14.73,.18)],10,3,flat=.83)
    path(blackhair,[(-1,133,-1,2.62),(-4.1,136,1.28,1.27),(-8.21,137.12,1.47,.11)])
    path(blackhair,[(-1,133,0,2.03),(1,136.53,1.24,1.04),(4.21,138,1.37,.1)])
    for s in (-1,1):
        for j in range(4):
            path(locks,[(s*(1.1+j*.92),133.68,2.95,.02),(s*(6.27+j*1.2),131.26,-3.44,.32),
                         (s*(8.66+j*.62),125.77,-8.62+j*.81,.54),(s*(7.21+j*.89),116.86,-7.63+j*.72,.06)],7,3)
    joint('Tidy')
    for s in (-1,1):
        path(blackhair,[(s*1.1,127.8,12.2,1.66),(s*6.21,127,10.87,3.49),(s*10.48,123.38,7.83,2.78),(s*12.04,118.08,2,1.12)],10,3)
        for j in range(3):
            path(locks,[(s*.25,128+j*2.09,14.04-j,.09),(s*7.42,126.59+j*2.13,12.69-j,.41),
                     (s*12.73,122.83+j*2.54,4.94-j,.34),(s*10.86,119.21+j*2.78,-6.7,.08)],6,3)
    joint('Bun')
    oval('B43A3B',(0,130.47,-9.84),(5.8,5,4.62))
    oval(blackhair,(0,133,-11.61),(8.04,7.1,7.19),18,10)
    for j in range(4):
        path(locks,[(-6,132,-15.62,.09),(-4.68+j*2,137.64,-15.33,1.12),
                    (1.45+j*1.03,137.52,-7.72,.93),(6,132,-7,.16)],8,3)
    joint('Plait')
    path(blackhair,[(0,123,-7,7),(0,114,-8.74,5.63),(0,108,-10.1,3.1)])
    for j in range(9):
        s=(-1)**j
        oval(locks if j%3==1 else blackhair,(s*(1.25-j*.07),108-j*3.51,-10.9-j*.7),(3.24-j*.144,5.52-j*.24,3.56-j*.13),10,6,-s*.66)
    oval('B42936',(0,78,-16.8),(3.01,1.71,2.7))
    path(blackhair,[(0,78,-16.7,1.03),(0,75.72,-16.44,2.34),(1.64,70,-15.7,.21)])
    joint('Pony')
    path('D69034',[(0,126,-8,4.34),(0,125.5,-15,4.46)],12,2,Y)
    for s in (-1,1):
        path(locks if s>0 else blackhair,[(s,125.75,-13,3.43),(s*2,122,-17,4.57),
                    (s*1.89,110,-19.5,4.32),(s*2.5,99,-19,3.38),(s*5,92,-21,.16)],10,3)
    joint('Curls')
    for row,(y,r,count) in enumerate(((123,11.56,13),(128.5,10.51,11),(133,6.25,7),(135,1.23,2))):
        for i in range(count):
            a=tau*(i+row*.51)/count
            radius=3.66+.67*sin(3.98*i+row)
            oval((blackhair,locks,'312328')[i%3],(r*cos(a),y+1.22*sin(i*2.78)+1.65*sin(a),2+r*sin(a)),(radius,4.12,radius*1.14),9,6)
    joint('Turban')
    oval(white,(0,126,2.31),(14.83,13,14.11),22,12)
    for j in range(6):
        s=(-1)**j
        path('EEEEEE' if s>0 else 'CACACA',[(s*12,133.42+j*.76,4,1.77),(s*7.62,130.58+j*1.22,13.4,2.39),
              (s*-1.6,125.04+j*1.48,15.79,2.09),(-s*12,120.3+j*1.57,11,2.17),(-s*13.98,119.72+j*1.72,1.88,1.83),
              (-s*8,119.76+j*1.96,-9.51,1.81),(0,120.5+j*2.1,-11.29,1.74),(s*10,124+j*1.41,-7.11,1.43)],8,3,Y)
    joint('Scarf')
    oval(white,(0,120.34,-2.41),(13.97,15.44,12.71),20,12)
    oval(white,(0,129.37,3.7),(12.41,6.31,11.61),18,10)
    for s in (-1,1):
        path('EAEAEA',[(0,126.46,13.89,1.33),(s*7.14,125.94,13.08,1.82),(s*11.07,121.42,9.01,2.14),
             (s*11.71,114.17,8.54,2.94),(s*6.41,107,10.3,3.17),(0,105.3,9.57,3.18)],10,3,flat=1.12)
        path(white,[(s*8,129,4,3.52),(s*12.81,121.6,2.4,3.24),(s*12.79,114.45,2.47,3.05),(s*10.7,107.79,2.49,4.48)],10,3,flat=2.1)
    joint('Drape')
    loft(white,[(86,1.21,1.81,11.7),(91,9,7.33,6.78),(98.2,16.71,15,.78),
                (102.7,15,14,1.4),(110,10.77,10.11,2.18),(113,9.52,9,2)],18,2)
    for i in range(3):
        path('DDDDDD',[(-13,102+i*2,4,1.25),(-7.6,95.8+i*3,13.48,1.46),(4.22,92.91+i*3,14,1.47),(13,101+i*2,6,1.68)],8,3)


student_body()
student_face()
student_hair()
base=['Jeans','Torso','Neck','Upper0','Upper1','Arm0','Arm1','Hand0','Hand1','Skin','Features','Blink']
export('students',[base,base+['Hood','Strings','Cans','Band0','Band1','MateFace'],base+['Knit','Stripes'],base+['Kurta','BraidTrim'],
                   base+['Specs'],['Drool','Puddle'],base+['Cap','Fringe'],base+['Cap','Tidy','Bun'],
                   base+['Cap','Tidy','Plait'],base+['Cap','Tidy','Pony'],base+['Cap','Curls'],
                   base+['Turban'],base+['Scarf','Drape']])
