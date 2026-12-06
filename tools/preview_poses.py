"""Render posed previews of a rigged Daisy .glb in Blender (the poses are approximations of the game's, for checking skinning).
usage: blender -b --factory-startup --python tools/preview_poses.py -- model.glb OUTPREFIX [pose,pose,...]
poses: stand, seated, serve, walk, helpup. Bone axes follow verify_pose.py (rotation_euler on the MPFB game_engine rig)."""
import bpy, sys, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]; glb, outp = a[0], a[1]; WANT = a[2].split(',') if len(a) > 2 else ['stand', 'seated', 'serve', 'walk', 'helpup']
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=glb)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
zs = [(m.matrix_world @ mathutils.Vector(c)).z for m in meshes for c in m.bound_box]; H = max(zs)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 640, 760
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, .88, 1)
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (.9, 0, .6); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 45
# a seat block (the cart's bench) so clipping is visible: top at the buttocks' rest height in the seated pose
pb = arm.pose.bones; bpy.context.view_layer.objects.active = arm
def rot(n, ax, deg):
    b = pb[n]; b.rotation_mode = 'XYZ'; e = list(b.rotation_euler); e['XYZ'.index(ax)] += math.radians(deg); b.rotation_euler = e
def reset():
    for b in pb: b.rotation_mode = 'XYZ'; b.rotation_euler = (0, 0, 0); b.location = (0, 0, 0)
def shot(name, loc, tgt):
    cam.location = loc; d = [tgt[i] - loc[i] for i in range(3)]
    cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
    bpy.context.view_layer.update(); sc.render.filepath = f'{outp}_{name}.png'; bpy.ops.render.render(write_still=True)
POSES = {
  'stand': ([['upperarm_l', 'Y', 0], ['upperarm_l', 'Z', 0]], None),
  'seated': ([['thigh_l', 'X', -88], ['thigh_r', 'X', -88], ['calf_l', 'X', 88], ['calf_r', 'X', 88], ['upperarm_l', 'Z', -20], ['upperarm_r', 'Z', 20], ['upperarm_l', 'X', -40], ['upperarm_r', 'X', -40], ['lowerarm_l', 'X', -60], ['lowerarm_r', 'X', -60]], 'seat'),
  'serve': ([['upperarm_r', 'X', -75], ['lowerarm_r', 'X', -70], ['upperarm_l', 'Z', -25], ['spine_02', 'Y', 12]], None),
  'walk': ([['thigh_l', 'X', -28], ['calf_l', 'X', 20], ['thigh_r', 'X', 20], ['upperarm_l', 'X', 25], ['upperarm_r', 'X', -25], ['lowerarm_r', 'X', -25]], None),
  'helpup': ([['spine_01', 'X', -35], ['spine_02', 'X', -20], ['upperarm_r', 'X', -80], ['lowerarm_r', 'X', -15], ['thigh_l', 'X', -45], ['calf_l', 'X', 70], ['thigh_r', 'X', 15]], None),
}
for name in WANT:
    reset(); ops, extra = POSES[name]
    for n, ax, d in ops:
        if n in pb: rot(n, ax, d)
    seat = None
    if extra == 'seat':  # sit: lower the pelvis so the thighs rest on a seat slab and drop the figure
        pb['pelvis'].location = (0, 0, -.2)  # pelvis-local Y/Z are swapped on the rig; the shot decides if it reads correctly
    shot(name + '_front', (1.2, -2.6, H * .5), (0, 0, H * .5)); shot(name + '_side', (3.0, 0, H * .5), (0, 0, H * .5))
