# Gus Mulligan, the clubhouse bartender: an original fictional cartoon-realistic character (middle-aged, round-faced, big moustache, striped shirt, jeans, long apron).
# Blender + MPFB (MakeHuman), the same pipeline and rig as build_paul_glb.py. MakeHuman assets are CC0 / CC-BY (credited in README). Nothing here is based on a real person.
# Run:  blender -b --factory-startup --python tools/build_bartender_glb.py -- OUT_DIR      (then python3 tools/glb2js.py OUT_DIR/bartender.glb)
# Env: NOPREVIEW=0 renders three stills next to the GLB.
import bpy, sys, os, math, addon_utils, numpy as np, mathutils, bmesh
OUT = sys.argv[sys.argv.index('--') + 1]
addon_utils.enable('mpfb', default_set=True, persistent=True)
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
D = '/root/.config/blender/4.0/mpfb/data'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
macro = {"gender": 1.0, "age": 0.62, "muscle": 0.42, "weight": 0.72, "proportions": 0.8, "height": 0.52, "cupsize": 0.5, "firmness": 0.5, "race": {"asian": 0.05, "caucasian": 0.9, "african": 0.05}}
basemesh = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
basemesh.name = 'Gus'
FACE = {  # a friendly round face, strong nose, soft chin, rosy cheeks, a permanent half smile
    'head-oval': .0, 'head-fat-incr': .7, 'head-round': .4, 'chin-width-incr': .1, 'chin-prominent-decr': .1,
    'nose-hump-incr': .25, 'nose-point-width-incr': .25, 'nose-nostrils-width-incr': .15, 'nose-scale-horiz-incr': .1,
    'l-cheek-volume-incr': .3, 'r-cheek-volume-incr': .3, 'l-cheek-bones-decr': .1, 'r-cheek-bones-decr': .1,
    'mouth-angles-up': .55, 'mouth-lowerlip-volume-incr': .2, 'eyebrows-trans-up': .1,
    'torso-vshape-decr': .1, 'stomach-pregnant-incr': .25, 'measure-neck-circ-incr': .2,
    'l-upperarm-fat-incr': .2, 'r-upperarm-fat-incr': .2, 'measure-shoulder-dist-incr': .1,
}
for tname, val in FACE.items():
    if not val: continue
    path = TargetService.target_full_path(tname)
    if path: TargetService.load_target(basemesh, path, weight=val, name=tname)
    else: print('MISSING TARGET', tname)
HumanService.set_character_skin(f'{D}/skins/middleage_caucasian_male/middleage_caucasian_male.mhmat', basemesh, skin_type='GAMEENGINE')
TargetService.bake_targets(basemesh)
rig = HumanService.add_builtin_rig(basemesh, 'game_engine')
def add(rel, typ): return HumanService.add_mhclo_asset(f'{D}/{rel}', basemesh, asset_type=typ, subdiv_levels=0, material_type='GAMEENGINE')
HAIR = os.environ.get('HAIR', 'short04'); BROW = os.environ.get('BROW', 'eyebrow004')
parts = {
    'eyes': add('eyes/low-poly/low-poly.mhclo', 'Eyes'), 'brows': add(f'eyebrows/{BROW}/{BROW}.mhclo', 'Eyebrows'),
    'lashes': add('eyelashes/eyelashes02/eyelashes02.mhclo', 'Eyelashes'), 'hair': add(f'hair/{HAIR}/{HAIR}.mhclo', 'Hair'),
    'outfit': add('clothes/male_casualsuit01/male_casualsuit01.mhclo', 'Clothes'), 'shoes': add('clothes/mindfront_shoes_oxford_male/mindfront_shoes_oxford_male.mhclo', 'Clothes'),
}
def base_color_images(obj):
    out = []
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.use_nodes: continue
        bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf or not bsdf.inputs['Base Color'].links: continue
        stack, seen = [bsdf.inputs['Base Color'].links[0].from_node], set()
        while stack:
            n = stack.pop()
            if n in seen: continue
            seen.add(n)
            if n.type == 'TEX_IMAGE' and n.image: out.append((m, n)); continue
            for i in n.inputs:
                for l in i.links: stack.append(l.from_node)
    return out
def recolor(obj, tint, lo=.35, hi=1.15, name=None):
    for m, node in base_color_images(obj):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        lum = px[:, 0] * .299 + px[:, 1] * .587 + px[:, 2] * .114
        a, b = np.percentile(lum, 5), np.percentile(lum, 95); n = np.clip((lum - a) / max(b - a, 1e-3), 0, 1)
        f = lo + (hi - lo) * n
        new = bpy.data.images.new((name or obj.name) + '_tinted', w, h, alpha=True)
        px[:, :3] = np.clip(np.outer(f, tint), 0, 1); new.pixels.foreach_set(px.ravel()); new.update(); new.file_format = img.file_format; node.image = new
def swap_image(obj, path):
    img = bpy.data.images.load(path)
    for m, node in base_color_images(obj): node.image = img
swap_image(parts['eyes'], f"{D}/eyes/materials/{os.environ.get('EYE', 'bluegreen')}_eye.png")
recolor(parts['hair'], (0.34, 0.16, 0.07), lo=.5, hi=1.3, name='hair_auburn')              # auburn, going grey is done with a few streaks below
recolor(parts['brows'], (0.30, 0.15, 0.07), lo=.5, hi=1.0, name='brows_auburn')
recolor(parts['shoes'], (0.10, 0.07, 0.05), lo=.5, hi=1.1, name='shoes_brown')

def bind(obj, groups):  # weight every vertex: groups = fn(world z) -> {bone: w}
    obj.parent = rig; obj.matrix_parent_inverse = rig.matrix_world.inverted()
    am = obj.modifiers.new('Armature', 'ARMATURE'); am.object = rig
    mw = obj.matrix_world
    for v in obj.data.vertices:
        for b, w in groups((mw @ v.co)).items():
            vg = obj.vertex_groups.get(b) or obj.vertex_groups.new(name=b); vg.add([v.index], w, 'REPLACE')
def mkmat(name, rgb, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; return m
top = max((basemesh.matrix_world @ v.co).z for v in basemesh.data.vertices)
hd = rig.data.bones['head'].head_local; HZ = (rig.matrix_world @ hd).z; HY = (rig.matrix_world @ hd).y
print('HEIGHT', round(top, 3), 'head bone', round(HZ, 3))
# body measurements for the apron: chest (z), waist, knee
def ring_extent(z0, z1):
    xs, ys = [], []
    for v in basemesh.data.vertices:
        w = basemesh.matrix_world @ v.co
        if z0 < w.z < z1 and abs(w.x) < .21: xs.append(abs(w.x)); ys.append(w.y)
    return max(xs), min(ys), max(ys)
# ---- the apron: a long bib apron (a skirt-and-bib tube open at the back), one mesh, weighted spine / pelvis / thighs ----
def build_apron():
    zt, zb = top * 0.76, top * 0.36
    bm = bmesh.new(); N = 20; rows = 9
    for i in range(rows + 1):
        t = i / rows; z = zt - (zt - zb) * t
        ex, ymin, ymax = ring_extent(z - .04, z + .04)
        rx = ex + .02 + (.015 if t > .15 else 0); ry = (ymax - ymin) / 2 + .02; cy = (ymax + ymin) / 2
        if t < .12: rx *= .62                                        # the bib is narrower than the body
        for j in range(N + 1):
            a = math.radians(-100 + 200 * j / N)                       # the front half only (open behind, tied with a strap)
            bm.verts.new((rx * math.sin(a), cy - ry * math.cos(a) * 1.0, z))
    bm.verts.ensure_lookup_table()
    for i in range(rows):
        for j in range(N): bm.faces.new((bm.verts[i * (N + 1) + j], bm.verts[i * (N + 1) + j + 1], bm.verts[(i + 1) * (N + 1) + j + 1], bm.verts[(i + 1) * (N + 1) + j]))
    me = bpy.data.meshes.new('Apron'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('Apron', me); bpy.context.scene.collection.objects.link(ob)
    ob.modifiers.new('solid', 'SOLIDIFY').thickness = .008
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='solid')
    for p in ob.data.polygons: p.use_smooth = True
    ob.data.materials.append(mkmat('apron_green', (0.035, 0.12, 0.07), .9))
    bind(ob, lambda w: {'spine_03': 1.0} if w.z > top * .66 else {'spine_02': 1.0} if w.z > top * .6 else {'spine_01': 1.0} if w.z > top * .54 else {'pelvis': 1.0})
    return ob
# ---- a handlebar moustache and a tuft of hair under the lip: one mesh weighted to the head ----
def build_moustache():
    cy = HY - .092 - float(os.environ.get('MY', '0')); cz = HZ - .033 + float(os.environ.get('MZ', '0'))
    bm = bmesh.new()
    for s in (-1, 1):                                                  # each side: a tapering curved lobe, tips curling up
        ctrl = [(0.0, 0, 0, .017), (.03, -.004, -.004, .019), (.055, .0, -.008, .016), (.078, .012, -.004, .012), (.092, .022, .008, .008), (.096, .026, .026, .0045)]
        for k in range(len(ctrl) - 1):
            for u in (0, .33, .66):
                a, b = ctrl[k], ctrl[k + 1]; x, y, z, r = [a[i] + (b[i] - a[i]) * u for i in range(4)]
                bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=r * .88, matrix=mathutils.Matrix.Translation((x * s * .74, cy + y, cz + z)) @ mathutils.Matrix.Diagonal((1.3, 1.0, .8, 1)))
    me = bpy.data.meshes.new('Moustache'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('Moustache', me); bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mkmat('moustache_auburn', (0.30, 0.13, 0.05), .7))
    bind(ob, lambda w: {'head': 1.0}); return ob
parts['apron'] = build_apron(); parts['mous'] = build_moustache()
if os.environ.get('HEIGHT_ONLY'): sys.exit(0)

def finalize_body(body):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = body; body.select_set(True)
    for m in [m for m in body.modifiers if m.type == 'MASK']: bpy.ops.object.modifier_apply(modifier=m.name)
    bones = {b.name for b in rig.data.bones}
    for g in [g for g in body.vertex_groups if g.name not in bones]: body.vertex_groups.remove(g)
finalize_body(basemesh)
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    assert o.parent == rig and any(m.type == 'ARMATURE' and m.object == rig for m in o.modifiers), o.name
    if o.data.shape_keys: bpy.context.view_layer.objects.active = o; bpy.ops.object.shape_key_remove(all=True)
alpha_objs = {parts[k].name for k in ('hair', 'brows', 'lashes')}; alpha_imgs = set()
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name in alpha_objs:
        for s in o.material_slots:
            if s.material and s.material.use_nodes:
                for n in s.material.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image: alpha_imgs.add(n.image.name)
for img in bpy.data.images:
    if img.size[0] == 0: continue
    target = 256 if 'normal' in img.name.lower() else 512
    if img.size[0] > target: img.scale(target, max(1, int(img.size[1] * target / img.size[0])))
    img.file_format = 'PNG' if img.name in alpha_imgs else 'JPEG'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/bartender.glb', export_format='GLB', export_apply=True, export_skins=True, export_morph=False, export_animations=False, export_yup=True, export_image_format='AUTO', export_jpeg_quality=80)
import subprocess
subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glbslim.py'), f'{OUT}/bartender.glb', f'{OUT}/bartender.slim.glb', '512', '256'], check=True)
os.replace(f'{OUT}/bartender.slim.glb', f'{OUT}/bartender.glb'); print('GLB', os.path.getsize(f'{OUT}/bartender.glb'))
if os.environ.get('NOPREVIEW', '1') == '1': sys.exit(0)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 720, 1000
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.74, 0.88, 1); bg.inputs[1].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (math.radians(48), 0, math.radians(35)); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
def shot(name, loc, target, lens):
    cam.location = loc; cam.data.lens = lens; d = [target[i] - loc[i] for i in range(3)]
    cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
    sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
shot('gus_body', (0.9, -4.0, top * 0.55), (0, 0, top * 0.5), 52); shot('gus_face', (0.2, -0.9, top * 0.93), (0, 0, top * 0.925), 62)
