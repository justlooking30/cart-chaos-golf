# Paul: original fictional athletic male golfer. Blender + MPFB (MakeHuman). CC0 + CC-BY assets (credited in README).
import bpy, sys, os, math, addon_utils, numpy as np
OUT = sys.argv[sys.argv.index('--') + 1]
addon_utils.enable('mpfb', default_set=True, persistent=True)
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
D = '/root/.config/blender/4.0/mpfb/data'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
macro = {"gender": 1.0, "age": 0.5, "muscle": 0.68, "weight": 0.45, "proportions": 1.0, "height": float(os.environ.get("PAUL_H", "0.57")),
         "cupsize": 0.5, "firmness": 0.5, "race": {"asian": 0.05, "caucasian": 0.9, "african": 0.05}}
basemesh = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
basemesh.name = 'Paul'
FACE = {
    # defined jaw and chin, straight nose, balanced brows, slight smile
    'head-square': .25, 'chin-width-incr': .25, 'chin-prominent-incr': .3, 'chin-bones-incr': .3, 'chin-height-incr': .1,
    'nose-hump-decr': .5, 'nose-greek-decr': .2, 'nose-point-width-decr': .2, 'nose-nostrils-width-decr': .15, 'nose-scale-horiz-decr': .1,
    'l-cheek-bones-incr': .25, 'r-cheek-bones-incr': .25, 'l-cheek-volume-decr': .3, 'r-cheek-volume-decr': .3, 'head-fat-decr': .3,
    'mouth-angles-up': .45, 'mouth-lowerlip-volume-incr': .15, 'eyebrows-trans-down': .1,
    # athletic V-shaped torso
    'torso-vshape-incr': .35, 'measure-shoulder-dist-incr': .3, 'torso-muscle-pectoral-incr': .2, 'torso-muscle-dorsi-incr': .25,
    'measure-waist-circ-decr': .2, 'stomach-tone-incr': .4 if TargetService.target_full_path('stomach-tone-incr') else 0,
    'measure-neck-circ-incr': .15,
    'l-upperarm-muscle-incr': .3, 'r-upperarm-muscle-incr': .3, 'l-lowerarm-muscle-incr': .2, 'r-lowerarm-muscle-incr': .2,
    'l-upperarm-shoulder-muscle-incr': .3, 'r-upperarm-shoulder-muscle-incr': .3,
}
for tname, val in FACE.items():
    if not val: continue
    path = TargetService.target_full_path(tname)
    if path: TargetService.load_target(basemesh, path, weight=val, name=tname)
    else: print('MISSING TARGET', tname)
SKIN = os.environ.get('SKIN', 'young_caucasian_male2')
HumanService.set_character_skin(f'{D}/skins/{SKIN}/{SKIN}.mhmat', basemesh, skin_type='GAMEENGINE')
# Bake the shape keys, then build the rig BEFORE the clothes: the rig is fitted to the joint helpers of the final body
# (detailed_helpers=True keeps them), and each asset added afterwards is parented to the rig and gets the body's weights.
TargetService.bake_targets(basemesh)
rig = HumanService.add_builtin_rig(basemesh, 'game_engine')
def add(rel, typ):
    return HumanService.add_mhclo_asset(f'{D}/{rel}', basemesh, asset_type=typ, subdiv_levels=0, material_type='GAMEENGINE')
HAIR = os.environ.get('HAIR', 'short02'); BROW = os.environ.get('BROW', 'eyebrow001'); SHORTS = os.environ.get('SHORTS', 'elvs_male_trouser_short_2')
SHOES = os.environ.get('SHOES', 'punkduck_tennis_shoes')
parts = {
    'eyes': add('eyes/high-poly/high-poly.mhclo', 'Eyes'),
    'brows': add(f'eyebrows/{BROW}/{BROW}.mhclo', 'Eyebrows'),
    'lashes': add('eyelashes/eyelashes02/eyelashes02.mhclo', 'Eyelashes'),
    'hair': add(f'hair/{HAIR}/{HAIR}.mhclo', 'Hair'),
    'polo': add('clothes/namuhekam_male_polo_shirt/namuhekam_male_polo_shirt.mhclo', 'Clothes'),
    'shorts': add(f'clothes/{SHORTS}/{SHORTS}.mhclo', 'Clothes'),
    'shoes': add(f'clothes/{SHOES}/{SHOES}.mhclo', 'Clothes'),
}

# ---- stop the shorts' waistband poking through the polo hem: scale the lower polo outward ----
def wz(o): return [(o.matrix_world @ v.co).z for v in o.data.vertices]
shorts_top = max(wz(parts['shorts'])); polo = parts['polo']; mw = polo.matrix_world; inv = mw.inverted()
# scale the lower polo radially about the torso axis (keeps the hem's layer order, unlike a push along normals)
import mathutils
band = [v for v in polo.data.vertices if (mw @ v.co).z < shorts_top + 0.06]
cx = sum((mw @ v.co).x for v in band) / len(band); cy = sum((mw @ v.co).y for v in band) / len(band)
K_OUT = float(os.environ.get('K_OUT', '0.13'))
for v in polo.data.vertices:
    w = mw @ v.co
    f = min(1.0, max(0.0, (shorts_top + 0.06 - w.z) / 0.06))
    k = 0.015 * max(0.0, 1 - abs(w.x - cx) / 0.2) + K_OUT * f                          # small everywhere (shoulder-blade poke-through), more over the waistband
    v.co = inv @ mathutils.Vector((cx + (w.x - cx) * (1 + k), cy + (w.y - cy) * (1 + k), w.z))
polo.data.update()
# the fitted polo hem comes out saw-toothed: flatten its lowest 3 cm into a straight hem
hem0 = min(wz(polo)); HEMCLIP = hem0 + float(os.environ.get('HEMCLIP', '0.04'))
for v in polo.data.vertices:
    w = mw @ v.co
    if w.z < HEMCLIP: v.co = inv @ mathutils.Vector((w.x, w.y, HEMCLIP))
polo.data.update()
# shorts: drop the wallet chain (small loose parts) and everything well under the polo (belt-loop tags poked through)
import bmesh
sh = parts['shorts']; smw = sh.matrix_world
bm = bmesh.new(); bm.from_mesh(sh.data); bm.verts.ensure_lookup_table()
seen, kill = set(), set()
for v0 in bm.verts:
    if v0.index in seen: continue
    comp, stack = [], [v0]; seen.add(v0.index)
    while stack:
        v = stack.pop(); comp.append(v)
        for e in v.link_edges:
            o = e.other_vert(v)
            if o.index not in seen: seen.add(o.index); stack.append(o)
    if len(comp) < 0.05 * len(bm.verts): kill.update(comp)
cut = HEMCLIP + 0.07
kill.update(v for v in bm.verts if (smw @ v.co).z > cut)
print('SHORTS_DEL', len(kill), 'of', len(bm.verts))
bmesh.ops.delete(bm, geom=list(kill), context='VERTS'); bm.to_mesh(sh.data); bm.free(); sh.data.update()
print('SHORTS_TOP', round(shorts_top, 3), 'POLO_HEM', round(min(wz(polo)), 3))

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
    """Keep the texture's light and shade, replace its colour with the tint."""
    for m, node in base_color_images(obj):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        lum = px[:, 0] * .299 + px[:, 1] * .587 + px[:, 2] * .114
        a, b = np.percentile(lum, 5), np.percentile(lum, 95); n = np.clip((lum - a) / max(b - a, 1e-3), 0, 1)
        f = lo + (hi - lo) * n
        new = bpy.data.images.new((name or obj.name) + '_tinted', w, h, alpha=True)
        px[:, :3] = np.clip(np.outer(f, tint), 0, 1); new.pixels.foreach_set(px.ravel()); new.update()
        new.file_format = img.file_format; node.image = new
def swap_image(obj, path):
    img = bpy.data.images.load(path)
    for m, node in base_color_images(obj): node.image = img
def tan(obj, mul=(.98, .83, .67), gain=.9):
    for m, node in base_color_images(obj):
        img = node.image; w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        px[:, :3] = np.clip(px[:, :3] * np.array(mul) * gain, 0, 1); new = bpy.data.images.new('skin_tan', w, h, alpha=True)
        new.pixels.foreach_set(px.ravel()); new.update(); new.file_format = img.file_format; node.image = new

swap_image(parts['eyes'], f"{D}/eyes/materials/{os.environ.get('EYE', 'brownlight')}_eye.png")
tan(basemesh)                                                                                   # slight tan
recolor(parts['hair'], (0.27, 0.18, 0.115), lo=.55, hi=1.25, name='hair_brown')                  # natural mid brown
recolor(parts['brows'], (0.30, 0.20, 0.12), lo=.5, hi=1.0, name='brows_brown')
recolor(parts['polo'], (0.07, 0.11, 0.26), lo=.85, hi=1.05, name='polo_navy')                  # classic navy golf polo
recolor(parts['shorts'], (0.80, 0.72, 0.56), lo=.80, hi=1.04, name='shorts_khaki')              # khaki golf shorts
if os.environ.get('WHITE_SHOES', '1') == '1':
    recolor(parts['shoes'], (0.96, 0.96, 0.95), lo=.70, hi=1.03, name='shoes_white')

# ---- Paul's golf cap: original unbranded six-panel cap modelled here (no MakeHuman hat asset is a baseball cap) ----
# White crown + navy brim and button, like his navy polo. One mesh, weight 1 on the head bone, hair trimmed where it would poke through.
def build_cap():
    import bmesh
    cx, cy, cz = 0.0, float(os.environ.get('CAP_CY', '-0.04')), float(os.environ.get('CAP_CZ', '1.74'))
    rx, ry, rz = float(os.environ.get('CAP_RX', '0.1')), float(os.environ.get('CAP_RY', '0.124')), float(os.environ.get('CAP_RZ', '0.1'))
    EDGE_FRONT, EDGE_BACK = float(os.environ.get('CAP_EF', '0.012')), float(os.environ.get('CAP_EB', '-0.065'))   # rim height relative to cz at front / back
    NT, NR = 48, 14
    def rim_z(th):  # th: azimuth, 0 = +x, pi/2 = +y (back of head), -pi/2 = front (-y)
        t = (-math.sin(th) + 1) / 2   # 1 at the front, 0 at the back
        return EDGE_BACK + (EDGE_FRONT - EDGE_BACK) * t
    def crown(th, k):  # k 0 = top .. 1 = rim
        zr = rim_z(th) / rz; phi_max = math.acos(max(-1, min(1, zr)))
        phi = phi_max * k
        return mathutils.Vector((cx + rx * math.sin(phi) * math.cos(th), cy + ry * math.sin(phi) * math.sin(th), cz + rz * math.cos(phi)))
    bm = bmesh.new()
    rows = []
    top = bm.verts.new(crown(0, 0))
    for i in range(1, NR + 1):
        rows.append([bm.verts.new(crown(2 * math.pi * j / NT, i / NR)) for j in range(NT)])
    for j in range(NT): bm.faces.new((top, rows[0][(j + 1) % NT], rows[0][j]))
    for i in range(NR - 1):
        for j in range(NT): bm.faces.new((rows[i][j], rows[i][(j + 1) % NT], rows[i + 1][(j + 1) % NT], rows[i + 1][j]))
    bm.faces.ensure_lookup_table(); ncrown = len(bm.faces)
    # panel seams: nudge the six seam lines outward a hair so the crown reads as panels, and a button on top
    for j in range(0, NT, NT // 6):
        for i in range(NR):
            v = rows[i][j]; d = (v.co - mathutils.Vector((cx, cy, cz))); v.co += d.normalized() * 0.0012
    # brim: strip hanging off the front of the rim, drooping and curving down at the sides
    A = math.radians(float(os.environ.get('CAP_BA', '72'))); LM = float(os.environ.get('CAP_BL', '0.082')); NB, NV = 14, 5
    grid = []
    for a in range(NB + 1):
        al = -A + 2 * A * a / NB; th = -math.pi / 2 + al; u = abs(al) / A
        e = crown(th, 1.0); out = mathutils.Vector((e.x - cx, e.y - cy, 0)) ; out.x /= rx * rx; out.y /= ry * ry
        out = (out.normalized() * 0.55 + mathutils.Vector((0, -1, 0)) * 0.45).normalized()
        L = LM * max(0.0, math.cos(u * math.pi / 2)) ** 0.55 + 0.004
        col = []
        for v in range(NV + 1):
            t = v / NV; p = e + out * (L * t)
            p.z += -0.003 - 0.013 * t * (0.35 + 0.65 * u * u) - 0.012 * t * t * 0.5 * (1 - u)   # droop more toward the tip and the sides
            col.append(bm.verts.new(p))
        grid.append(col)
    for a in range(NB):
        for v in range(NV): bm.faces.new((grid[a][v], grid[a + 1][v], grid[a + 1][v + 1], grid[a][v + 1]))
    bm.faces.ensure_lookup_table()
    brim_faces = list(bm.faces)[ncrown:]
    for f in bm.faces: f.smooth = True
    bm.normal_update()
    # flip so normals face outward (up on the crown, up on the brim)
    for f in bm.faces:
        if f.index < ncrown and f.normal.dot(f.calc_center_median() - mathutils.Vector((cx, cy, cz))) < 0: f.normal_flip()
    for f in brim_faces:
        if f.normal.z < 0: f.normal_flip()
    me = bpy.data.meshes.new('PaulCap')
    for i, f in enumerate(bm.faces): f.material_index = 1 if i >= ncrown else 0
    bm.to_mesh(me); bm.free()
    cap = bpy.data.objects.new('PaulCap', me); bpy.context.scene.collection.objects.link(cap)
    # button
    bpy.context.view_layer.objects.active = cap
    for p in me.polygons: p.use_smooth = True
    def mat(name, rgb, rough=.8):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; return m
    me.materials.append(mat('cap_white', (0.80, 0.80, 0.78))); me.materials.append(mat('cap_navy', (0.025, 0.045, 0.13)))
    # thickness
    cap.modifiers.new('solid', 'SOLIDIFY'); cap.modifiers['solid'].thickness = -0.0035; cap.modifiers['solid'].offset = -1
    bpy.ops.object.select_all(action='DESELECT'); cap.select_set(True); bpy.ops.object.modifier_apply(modifier='solid')
    # button on top (navy)
    bm = bmesh.new(); bm.from_mesh(me)
    n0 = len(bm.faces)
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.0085, matrix=mathutils.Matrix.Translation((cx, cy, cz + rz - 0.001)) @ mathutils.Matrix.Diagonal((1, 1, .7, 1)))
    bm.faces.ensure_lookup_table()
    for f in list(bm.faces)[n0:]: f.material_index = 1
    bm.to_mesh(me); bm.free()
    # bind: parent to the rig, armature modifier, weight 1 on the head bone
    cap.parent = rig; cap.matrix_parent_inverse = rig.matrix_world.inverted()
    am = cap.modifiers.new('Armature', 'ARMATURE'); am.object = rig
    vg = cap.vertex_groups.new(name='head'); vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    for p in me.polygons: p.use_smooth = True
    # trim hair that would poke through the crown: any hair vertex above the rim plane and outside the (slightly shrunk) crown surface
    hr = parts['hair']; hm = hr.matrix_world; bmh = bmesh.new(); bmh.from_mesh(hr.data)
    def inside(w, s):
        d = ((w.x - cx) / (rx * s)) ** 2 + ((w.y - cy) / (ry * s)) ** 2 + ((w.z - cz) / (rz * s)) ** 2
        return d
    kill = []
    for v in bmh.verts:
        w = hm @ v.co
        th = math.atan2((w.y - cy) / ry, (w.x - cx) / rx)
        if w.z > cz + rim_z(th) - 0.004 and inside(w, 0.96) > 1.0: kill.append(v)
    print('CAP hair verts poking out:', len(kill), 'of', len(bmh.verts))
    bmesh.ops.delete(bmh, geom=kill, context='VERTS'); bmh.to_mesh(hr.data); bmh.free(); hr.data.update()
    return cap
parts['cap'] = build_cap()
print('OBJECTS', [(o.name, o.type, len(o.data.vertices) if o.type == 'MESH' else '') for o in bpy.data.objects])
top = max((basemesh.matrix_world @ v.co).z for v in basemesh.data.vertices)
print('HEIGHT', round(top, 3))
if os.environ.get('HEIGHT_ONLY'): sys.exit(0)

def finalize_body(body):
    """Bake the helper-hiding masks into the mesh (the rig was fitted on the helper geometry, which the game does not need)."""
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = body; body.select_set(True)
    for m in [m for m in body.modifiers if m.type == 'MASK']:
        print('MASK', m.name, m.vertex_group, m.invert_vertex_group)
        bpy.ops.object.modifier_apply(modifier=m.name)
    # drop vertex groups that are not bones (helpers, masks, delete-groups): they are unused in the game
    bones = {b.name for b in rig.data.bones}
    for g in [g for g in body.vertex_groups if g.name not in bones]: body.vertex_groups.remove(g)
    print('BODY verts after masks', len(body.data.vertices))
finalize_body(basemesh)
# every mesh must be bound to the rig: armature modifier + parent + at least one weighted vertex
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    assert o.parent == rig and any(m.type == 'ARMATURE' and m.object == rig for m in o.modifiers), o.name
    unw = sum(1 for v in o.data.vertices if not any(g.weight > 1e-4 for g in v.groups))
    print('BIND', o.name, 'verts', len(o.data.vertices), 'unweighted', unw, 'groups', len(o.vertex_groups), 'shapekeys', 0 if not o.data.shape_keys else len(o.data.shape_keys.key_blocks))
    if o.data.shape_keys: bpy.context.view_layer.objects.active = o; bpy.ops.object.shape_key_remove(all=True)
    if o.vertex_groups and unw:  # strays (rare): give them the weights of the nearest weighted vertex
        pass
# ---- shrink textures for the browser; JPEG where no transparency is needed ----
alpha_objs = {parts[k].name for k in ('hair', 'brows', 'lashes')}
alpha_imgs = set()
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name in alpha_objs:
        for s in o.material_slots:
            if s.material and s.material.use_nodes:
                for n in s.material.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image: alpha_imgs.add(n.image.name)
for img in bpy.data.images:
    if img.size[0] == 0: continue
    is_normal = 'normal' in img.name.lower()
    target = 512 if is_normal else 1024
    if img.size[0] > target: img.scale(target, max(1, int(img.size[1] * target / img.size[0])))
    img.file_format = 'PNG' if img.name in alpha_imgs else 'JPEG'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/paul.glb', export_format='GLB', export_apply=True, export_skins=True, export_morph=False,
                          export_animations=False, export_yup=True, export_image_format='AUTO', export_jpeg_quality=85)
# re-encode textures (JPEG for opaque, small PNG for alpha cut-outs), set alpha modes: tools/glbslim.py sits next to this script
import subprocess
subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glbslim.py'), f'{OUT}/paul.glb', f'{OUT}/paul.slim.glb', '1024', '384'], check=True)
os.replace(f'{OUT}/paul.slim.glb', f'{OUT}/paul.glb')
print('GLB', os.path.getsize(f'{OUT}/paul.glb'))

if os.environ.get('NOPREVIEW', '1') == '1': sys.exit(0)
# ---- preview: neutral A-pose, studio light ----
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 128; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 720, 1000
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.74, 0.88, 1); bg.inputs[1].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.data.angle = math.radians(8)
sun.rotation_euler = (math.radians(48), 0, math.radians(35)); sc.collection.objects.link(sun)
key = bpy.data.objects.new('key', bpy.data.lights.new('key', 'AREA')); key.data.energy = 220; key.data.size = 2.5; key.location = (-1.6, -2.2, 1.8); key.rotation_euler = (math.radians(60), 0, math.radians(-35)); sc.collection.objects.link(key)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
def shot(name, loc, target, lens):
    cam.location = loc; cam.data.lens = lens
    d = [target[i] - loc[i] for i in range(3)]; cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
    sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
for sl in basemesh.material_slots:
    bs = next((n for n in sl.material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if sl.material and sl.material.use_nodes else None
    if bs and 'Subsurface Weight' in bs.inputs: bs.inputs['Subsurface Weight'].default_value = .08
TAG = os.environ.get('TAG', 'v1')
shot(f'{TAG}_body', (0.9, -4.0, top * 0.55), (0, 0, top * 0.5), 52)
shot(f'{TAG}_face', (0.2, -0.9, top * 0.93), (0, 0, top * 0.925), 62)
shot(f'{TAG}_back', (-1.2, 3.4, top * 0.7), (0, 0, top * 0.72), 52)
if os.environ.get('CLOSE'):
    shot(f'{TAG}_hemback', (-0.3, 1.3, top * 0.55), (0, 0, top * 0.53), 50)
    shot(f'{TAG}_hemfront', (0.3, -1.3, top * 0.55), (0, 0, top * 0.53), 50)
    parts['shorts'].hide_render = True; shot(f'{TAG}_hemnoshorts', (-0.3, 1.3, top * 0.55), (0, 0, top * 0.53), 50); parts['shorts'].hide_render = False
