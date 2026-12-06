import bpy, sys, math, mathutils
glb, outp = sys.argv[sys.argv.index('--')+1:][:2]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=glb)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name != 'Icosphere']
print('MESHES', [(m.name, any(x.type == 'ARMATURE' for x in m.modifiers)) for m in meshes])
zs = [(m.matrix_world @ mathutils.Vector(c)).z for m in meshes for c in m.bound_box]; print('HEIGHT', round(max(zs) - min(zs), 3), 'bone head z', round((arm.matrix_world @ arm.data.bones['head'].head_local).z, 3), 'foot', round((arm.matrix_world @ arm.data.bones['foot_l'].head_local).z, 3))
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 640, 720
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 1.2
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.9, 0, .6); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 40
H = max(zs)
def shot(name, loc, tgt):
    cam.location = loc; d = [tgt[i]-loc[i] for i in range(3)]
    cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi/2)
    sc.render.filepath = f'{outp}_{name}.png'; bpy.ops.render.render(write_still=True)
bpy.context.view_layer.objects.active = arm
pb = arm.pose.bones
def rot(n, axis, deg):
    b = pb[n]; b.rotation_mode = 'XYZ'; e = list(b.rotation_euler); e['XYZ'.index(axis)] += math.radians(deg); b.rotation_euler = e
POSE = [l.split(',') for l in sys.argv[sys.argv.index('--')+3].split(';')] if len(sys.argv) > sys.argv.index('--')+3 else [['upperarm_l','Z','-80'],['upperarm_r','Z','80'],['calf_l','X','70'],['thigh_l','X','-50'],['spine_02','Y','20']]
shot('rest', (0, -4.2, H*.5), (0, 0, H*.5))
for n, a, d in POSE: rot(n, a, float(d))
bpy.context.view_layer.update()
shot('pose_front', (0, -4.2, H*.5), (0, 0, H*.5))
shot('pose_side', (4.2, 0, H*.5), (0, 0, H*.5))
