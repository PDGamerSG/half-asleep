"""Run from the worktree root with blender -b --factory-startup -P tools/classroom/bake.py."""
import bpy
import math
import os
import random
import numpy as np
from mathutils import Vector

random.seed(82)
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
out = os.path.abspath('public/models/classroom/')
size = 2048
groups = {}
charts = []

def linear(c):
    return tuple(((int(c[i:i+2], 16)/255 + .055)/1.055)**2.4 for i in (0,2,4)) + (1,)

# Author directly in game coordinates. Each planar chart gets its own gutter.
def box(x,y,z,w,h,d,color,group='Paint',density=1):
    verts, faces, islands = groups.setdefault(group, ([],[],[]))
    first = len(verts)
    for i in range(8):
        verts.append((x+w*((i&1)-.5), -z-d*(((i>>2)&1)-.5), y+h*(((i>>1)&1)-.5)))
    for side, ids in enumerate([(0,4,6,2),(5,1,3,7),(0,1,5,4),(6,7,3,2),(1,0,2,3),(4,5,7,6)]):
        faces.append(tuple(first+i for i in ids))
        a,b = [(d,h),(w,d),(w,h)][side//2]
        # Prioritise surfaces visible from the aisle.
        q = density
        if group == 'Shell':
            q *= 1 if (side==3 and y<0 or side==2 and y>3 or side==5 and z<-6 or side==0 and x>4 or side==1 and x<-4 or side==4 and z>3) else .13
        island = [a*q, b*q, linear(color), a,b]
        charts.append(island)
        islands.append(island)

def wood(x,y,z,w,h,d,col='a5643d',detail=1):
    box(x,y,z,w,h,d,col,'Teak',detail)

def pipe(x,y,z,w,h,d,col='455352'):
    box(x,y,z,w,h,d,col,'Metal',.52)

# Limewash and enamel dados. Thick reveals between three banks of windows.
box(0,-.05,-1.5,10.1,.1,11,'b4a58b','Shell',1.32)
box(0,3.46,-1.5,10.1,.12,11,'f6edce','Shell',.68)
for axis,coord,span,centre in [('z',-6.9,10,0),('z',4.1,10,0),('x',5.1,10.8,-1.4),
                              ('x',-5.1,.65,-6.475),('x',-5.1,.7,-3.5),
                              ('x',-5.1,.7,-.5),('x',-5.1,1.85,3.075)]:
    for lo,hi,col in [(0,1.16,'709889'),(1.16,1.225,'254340'),(1.225,3.4,'eadfbe')]:
        if axis=='z':
            box(centre,(lo+hi)/2,coord,span,hi-lo,.2,col,'Shell',1.38 if coord<0 else .58)
        else:
            box(coord,(lo+hi)/2,centre,.2,hi-lo,span,col,'Shell')
for side in [-1,1]:
    box(side*4.98,.069,-1.4,.045,.138,10.8,'394642')
    box(side*4.94,3.32,-1.4,.16,.16,10.8,'e4d6b9')
box(0,.065,-6.77,10,.13,.06,'343e3b')
box(0,3.29,-6.72,10,.22,.18,'e4d6b9')
for z in [-5,-2,1]:
    box(-5.1,.39,z,.2,.78,2.3,'709889','Shell')
    box(-5.1,3.16,z,.2,.48,2.3,'eadfbe','Shell')
    box(-4.98,.78,z,.44,.078,2.46,'d6c7a6')
    for i in [-1,0,1]:
        wood(-5.03,1.856,z+i*1.12,.16,2.11,.065,'74452d')
    for y in [.84,2.48,2.88]:
        wood(-5.03,y,z,.158,.056,2.3,'794f32')
    for i in range(-4,5):
        pipe(-4.956,1.87,z+i*.226,.022,2.04,.022,'293938')
    for y in [1.18,1.84,2.48]:
        pipe(-4.95,y,z,.03,.028,2.25)
    pipe(-4.78,3,z,.03,.03,2.82,'70432f')
for z in [-5.98,-3.45,-.45,2.55]:
    box(0,3.295,z,10,.21,.24,'e5d8bc','Paint',.62)
    for x in [-4.91,4.91]:
        box(x,2.26,z,.18,2.08,.29,'e6d8bb')
        box(x,.61,z,.18,1.22,.29,'6f9482')
# Blackboard surround, mouldings, chalk ledge, wipe block
wood(0,1.76,-6.718,5.68,1.72,.15,'694327',1.25)
box(0,1.76,-6.629,5.46,1.52,.034,'21463a','Paint',1.45)
for y in [.975,2.545]:
    wood(0,y,-6.607,5.55,.044,.071,'bf8044')
for x in [-2.752,2.752]:
    wood(x,1.76,-6.61,.044,1.6,.065,'bc7c42')
wood(0,.925,-6.567,5.74,.06,.29,'b87344')
wood(0,.963,-6.43,5.74,.04,.022,'875134')
box(1.32,.973,-6.51,.22,.035,.1,'314039')
wood(1.32,1.004,-6.51,.23,.028,.105,'ca9a59')
for i,c in enumerate(['f8f2e1','f6bd70','fef2d9','e39794']):
    pipe(-1.76+i*.123,.964,-6.5,.092,.018,.017,c)
# Dais, teacher table well behind walking line, sloped lip on lectern
wood(0,.073,-6.25,8.56,.146,1.1,'87543a')
wood(0,.144,-5.714,8.6,.037,.064,'b17c4d')
for x in [2.36,3.85]:
    for z in [-6.41,-5.89]:
        wood(x,.536,z,.077,.79,.077,'754529')
wood(3.1,.723,-5.935,1.5,.36,.046,'945836')
wood(3.1,.954,-6.15,1.75,.079,.75)
wood(3.1,.902,-6.15,1.66,.042,.69,'6c4029')
for y,h,c in [(1,.014,'822928'),(1.032,.05,'ead6af'),(1.064,.013,'b64131')]:
    box(2.79,y,-6.05,.412,h,.295,c)
box(2.79,1.073,-6.05,.186,.004,.115,'f1dfaf')
wood(-3.32,.207,-6,.85,.11,.61,'6b432c')
wood(-3.32,.72,-6,.65,.97,.45,'875032')
wood(-3.32,.72,-5.764,.46,.72,.024,'a36943')
for x in [-3.612,-3.028]:
    wood(x,.72,-5.74,.045,.99,.062,'b0764c')
wood(-3.32,1.22,-6,.832,.084,.608,'b57745')
wood(-3.32,1.27,-5.72,.83,.05,.035,'693921')
# Notice board, almirah, classroom door
wood(3.895,2.08,-6.735,1.58,1.18,.124,'704834')
box(3.895,2.08,-6.665,1.49,1.094,.03,'893f34')
box(4.59,1.014,-4.66,.707,2.01,1.34,'657f79')
for z in [-4.995,-4.325]:
    box(4.203,1.056,z,.075,1.91,.658,'80958a')
    for i in range(4):
        pipe(4.16,1.84-.048*i,z,.017,.021,.28,'394e4b')
    pipe(4.129,1,z+(.237 if z<-4.66 else -.237),.073,.18,.028,'d8c79c')
box(4.56,2.027,-4.66,.788,.074,1.415,'485f5a')
# Faculty files tied with cloth tape and a lidded records box.
for j,(col,h) in enumerate([('ab7543',.06),('56706a',.049),('a78550',.06)]):
    x=4.494-.014*j
    z=-4.929+.031*j
    y=2.065+.06*j
    box(x,y+h*.5,z,.4,h,.319,'dccda9')
    box(x,y+h,z,.415,.009,.33,col)
    box(x-.204,y+h*.5,z,.013,h,.33,col)
    pipe(x-.215,y+h*.5,z,.009,h,.018,'e8d6a6')
box(4.62,2.225,-4.337,.45,.32,.49,'ad805a')
box(4.62,2.368,-4.337,.471,.056,.51,'c49765')
box(4.39,2.22,-4.337,.014,.089,.182,'e2d3af')
pipe(4.381,2.233,-4.337,.008,.013,.112,'786555')
pipe(4.381,2.207,-4.337,.008,.009,.092,'786555')
wood(4.933,1.32,-1.98,.142,2.64,1.662,'65432d')
for z in [-2.34,-1.62]:
    wood(4.849,1.26,z,.06,2.52,.7,'99704a')
    for y in [.65,1.83]:
        wood(4.802,y,z,.036,1.005,.55,'71472f')
    pipe(4.734,1.17,z+(.257 if z<-2 else -.257),.092,.196,.04,'cdb170')
# Conduit runs and batten light ballasts
for x in [-3.94,3.94]:
    pipe(x,2.53,-6.766,.039,1.32,.046,'ac9879')
    pipe(x,3.14,-6.765,.122,.122,.073,'bdac90')
pipe(0,3.155,-6.773,9.86,.036,.036,'907e67')
for x in [-1.85,1.85]:
    box(x,2.955,-6.686,1.74,.108,.14,'978c75')
    for k in [-1,1]:
        pipe(x+k*.837,2.95,-6.585,.07,.1,.1,'6e7668')
for x in [-2.28,2.28]:
    for z in [-4.67,-1.7,1.55]:
        box(x,3.337,z,1.67,.126,.154,'adb0a2')
    pipe(x,3.385,-1.5,.024,.03,10.36,'a49783')
# Long teak desks, under-shelf, tubular frame and slats
for row,z in enumerate([-3.4,-2.28,-1.16,0,1.16,2.32]):
    for sign in [-1,1]:
        x = sign*2.44
        w = 3.43
        cap = random.choice(['a46038','a96842','985938','a8643d'])
        wood(x,.742,z-.475,w,.065,.488,cap,1.52)
        wood(x,.694,z-.475,w-.035,.035,.467,'713e28')
        wood(x,.606,z-.645,w-.1,.142,.049,'8a5234')
        wood(x,.555,z-.432,w-.1,.036,.392,'7e482d')
        for s in [-1,1]:
            wood(x,.436,z+s*.09,w,.049,.17,'a4643d')
        for i in range(2):
            wood(x,.76+.142*i,z+.205,w,.118,.045,cap,1.31)
        for end in [-1,1]:
            p=x+end*(w/2-.156)
            pipe(p,.368,z-.48,.06,.714,.066)
            pipe(p,.468,z+.16,.05,.932,.05)
            pipe(p,.16,z-.16,.045,.047,.674)
            pipe(p,.043,z-.16,.055,.052,.97)
            pipe(p,.393,z,.048,.048,.4)

# Shelf pack sorted rectangular islands; min 3 texels on skinny parts.
def pack(scale):
    x=y=row=0
    for island in sorted(charts,key=lambda a:-min(a[:2])):
        a,b=island[:2]
        w,h = max(3,round(max(a,b)*scale)),max(3,round(min(a,b)*scale))
        if x+w+8>size:
            x=0
            y+=row
            row=0
        island[5:] = [x+4,y+4,w,h]
        row=max(row,h+8)
        x+=w+8
    return y+row<=size
scale = next(i for i in range(84,10,-1) if pack(i))
print('texels/m',scale, 'charts', len(charts),flush=True)
atlas = bpy.data.images.new('Morning',width=size,height=size,float_buffer=True,alpha=False)
for name,(verts,faces,islands) in groups.items():
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    mesh.uv_layers.new(name='detail')
    mesh.uv_layers.new(name='irradiance')
    cols=mesh.color_attributes.new('Albedo','BYTE_COLOR','CORNER')
    for poly,(a,b,col,u,v,x,y,w,h) in zip(mesh.polygons,islands):
        du=random.random()
        dv=random.random()
        for loop,(i,j) in zip(poly.loop_indices,[(0,0),(1,0),(1,1),(0,1)]):
            s,t=(i,j) if a>=b else (j,i)
            mesh.uv_layers[0].data[loop].uv=(du+s*max(u,v)*.57,dv+t*min(u,v)*1.8)
            mesh.uv_layers[1].data[loop].uv=((x+.5+s*(w-1))/size,(y+.5+t*(h-1))/size)
            cols.data[loop].color=col
    mesh.uv_layers.active_index=1
    mesh.uv_layers[1].active_render=True
    material=bpy.data.materials.new(name)
    material.use_nodes=True
    tree=material.node_tree
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.88
    attr=tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Albedo'
    tree.links.new(attr.outputs[0],shader.inputs[0])
    target=tree.nodes.new('ShaderNodeTexImage')
    target.image=atlas
    tree.nodes.active=target
    mesh.materials.append(material)

def light(kind,position,direction,energy,color,spread):
    lamp=bpy.data.lights.new(kind,kind)
    o=bpy.data.objects.new(kind,lamp)
    scene.collection.objects.link(o)
    o.location=position
    o.rotation_euler=Vector(direction).to_track_quat('-Z','Y').to_euler()
    lamp.energy=energy
    lamp.color=color
    if kind=='SUN': lamp.angle=spread
    else: lamp.shape='DISK';lamp.size=spread

light('SUN',(-8,-4,4),(1,.58,-.305),21,(1,.57,.20),.019)
for z in [-5,-2,1]:
    light('AREA',(-4.82,-z,2.06),(1,.15,-.2),78,(.63,.89,1),2)
for z in [-4.62,-1.5,1.6]:
    light('AREA',(1,-z,3.1),(0,0,-1),48,(.42,.80,1),3)
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.46,.84,1,1)
scene.world.node_tree.nodes.get('Background').inputs[1].default_value=1.05
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='METAL'
prefs.refresh_devices()
for device in prefs.devices: device.use=device.type=='METAL'
scene.render.engine='CYCLES'
scene.cycles.device='GPU'
scene.cycles.samples=int(os.getenv('SAMPLES','128'))
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=3
scene.cycles.use_denoising=True
scene.render.bake.margin=4
scene.render.bake.margin_type='EXTEND'
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
# Edge-preserving spatial denoise in linear space, then encode with headroom.
pix=np.empty((size,size,4),dtype=np.float32)
atlas.pixels.foreach_get(pix.ravel())
rgb=pix[:,:,:3]
print('bake percentiles',np.percentile(rgb,[25,50,75,90,98,99,100]),flush=True)
for radius in (1,2,1):
    accum=rgb.copy()
    weights=np.ones_like(rgb[:,:,:1])
    for step in [-radius,radius]:
        for axis in (0,1):
            near=np.roll(rgb,step,axis)
            k=1/(1+np.square((near-rgb)/(.058+.32*rgb)).sum(axis=2,keepdims=True))
            weights+=k
            accum+=k*near
    rgb[:]=accum/weights
rgb/=6
pix[:,:,3]=1
atlas.pixels.foreach_set(pix.ravel())
scene.view_settings.view_transform='Standard'
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=97
scene.render.image_settings.color_mode='RGB'
atlas.save_render(out+'/morning.jpg',scene=scene)
for o in bpy.context.selected_objects:
    o.data.uv_layers.active_index=0
    o.data.uv_layers[0].active_render=True
    if o.name in ('Teak','Paint'):
        mod=o.modifiers.new('Worn edges','BEVEL')
        mod.width=.009 if o.name=='Teak' else .004
        mod.use_clamp_overlap=False
        mod.segments=2
bpy.ops.export_scene.gltf(filepath=out+'/lecture.glb',use_selection=True,export_apply=True,
    export_materials='NONE',export_active_vertex_color_when_no_material=True,export_vertex_color='ACTIVE',
    export_normals=False,export_yup=True)
