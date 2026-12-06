# Nova Lux, the game's original pop star, built with Blender + MPFB (MakeHuman), rigged with the "game_engine" rig.
# Run:  blender -b --factory-startup --python tools/build_nova.py -- [GLB_PATH] [RENDER_DIR]
#   defaults: models/nova.glb and tools/renders/. NORENDER=1 skips the renders; SAMPLES=n sets Cycles samples.
# MakeHuman assets are CC0 (MakeHuman system assets) or CC-BY (community assets); the script writes their credits next to
# the GLB (nova_credits.md). The jacket, hair, hoops and chain are modelled here and bound to the same armature.
import bpy, bmesh, sys, os, math, json, random, addon_utils
import numpy as np
from mathutils import Vector, Matrix, Quaternion, noise
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = os.path.abspath(argv[0]) if len(argv) > 0 else os.path.join(REPO, 'models', 'nova.glb')
RENDERS = os.path.abspath(argv[1]) if len(argv) > 1 else os.path.join(REPO, 'tools', 'renders')
NORENDER = os.environ.get('NORENDER') == '1'
SAMPLES = int(os.environ.get('SAMPLES', '128'))
random.seed(11); np.random.seed(11)
D = '/root/.config/blender/4.0/mpfb/data'
addon_utils.enable('mpfb', default_set=True, persistent=True)
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
D2R = math.radians

# ---------------------------------------------------------------- the body: mid-20s Latina pop star (an original character), ~1.68 m, curvy athletic dancer's build
# MPFB macros: gender 0 = female, 1 = male; age 0.5 = 25 years
macro = {"gender": 0.0, "age": 0.5, "muscle": 0.62, "weight": 0.42, "proportions": 1.0, "height": float(os.environ.get('NOVA_H', '0.553')),
         "cupsize": 0.6, "firmness": 0.7, "race": {"asian": 0.12, "caucasian": 0.6, "african": 0.28}}   # mixed heritage: MakeHuman has only these three
# feet_on_ground is done by hand below: MPFB's version lifts the mesh but builds the rig from the unlifted joints, so the bones sat ~0.87 m low
body = HumanService.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=False, scale=0.1, macro_detail_dict=macro)
body.name = 'Nova'
SHAPE = {'head-oval': .4, 'l-eye-scale-incr': .2, 'r-eye-scale-incr': .2, 'l-cheek-bones-incr': .35, 'r-cheek-bones-incr': .35,
         'chin-prominent-decr': .15, 'mouth-cupidsbow-incr': .3, 'mouth-lowerlip-volume-decr': .35, 'mouth-upperlip-volume-decr': .2, 'mouth-scale-horiz-decr': .12, 'eyebrows-angle-up': .2, 'nose-scale-horiz-decr': .15,
         # curvy, athletic figure: defined waist, fuller hips and seat
         'measure-waist-circ-decr': .5, 'hip-scale-horiz-incr': .3, 'buttocks-volume-incr': .3, 'measure-hips-circ-incr': .2,
         'stomach-tone-incr': .6, 'measure-neck-height-incr': .2}
for tname, val in SHAPE.items():
    path = TargetService.target_full_path(tname)
    if path: TargetService.load_target(body, path, weight=val, name=tname)
    else: print('MISSING TARGET', tname)
TargetService.bake_targets(body)
rig = HumanService.add_builtin_rig(body, 'game_engine')   # rig first, so every asset added below is rigged and weighted by MPFB
rig.name = 'Nova.rig'
skin_g = body.vertex_groups['body'].index
LIFT = -min(v.co.z for v in body.data.vertices if any(g.group == skin_g for g in v.groups))   # stand her on the ground: mesh and bones together
body.data.transform(Matrix.Translation((0, 0, LIFT)), shape_keys=True); body.data.update()
bpy.context.view_layer.objects.active = rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for eb in rig.data.edit_bones: eb.head.z += LIFT; eb.tail.z += LIFT
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
print('NOVA lifted %.3f' % LIFT)
HumanService.set_character_skin(f'{D}/skins/young_caucasian_female/young_caucasian_female.mhmat', body, skin_type='GAMEENGINE')
ASSETS = {
    'eyes': ('eyes/high-poly/high-poly.mhclo', 'Eyes'),
    'brows': ('eyebrows/eyebrow006/eyebrow006.mhclo', 'Eyebrows'),
    'lashes': ('eyelashes/eyelashes04/eyelashes04.mhclo', 'Eyelashes'),
    'hair': ('hair/long01/long01.mhclo', 'Hair'),
    'top': ('clothes/punkduck_high_neck_crop_top/punkduck_high_neck_crop_top.mhclo', 'Clothes'),
    'shorts': ('clothes/punkduck_female_short_jeans/punkduck_female_short_jeans.mhclo', 'Clothes'),
    'shoes': ('clothes/punkduck_comfortable_sneakers/punkduck_comfortable_sneakers.mhclo', 'Clothes'),
}
parts = {k: HumanService.add_mhclo_asset(f'{D}/{rel}', body, asset_type=t, subdiv_levels=0, material_type='GAMEENGINE') for k, (rel, t) in ASSETS.items()}

# ---------------------------------------------------------------- credits for every MakeHuman asset used
PACK = {}
for pf in os.listdir(f'{D}/packs'):
    try: PACK.update(json.load(open(f'{D}/packs/{pf}')))
    except Exception: pass
def credit(path):
    name = os.path.splitext(os.path.basename(path))[0]; author = lic = ''
    for line in open(path, errors='ignore'):
        l = line.strip().lstrip('#').strip()
        if l.lower().startswith('author') and not author: author = l[6:].strip(' :')
        if l.lower().startswith(('license', 'licence')) and not lic: lic = l[7:].strip(' :')
        if 'released as CC0' in l: lic = lic or 'CC0'
    p = PACK.get(name) or PACK.get(os.path.basename(os.path.dirname(path)))
    if p and not author: author = p.get('author', '')
    if p and not lic: lic = p.get('license', '')
    return name, author or 'makehuman_system', lic
CREDITS = [credit(f'{D}/skins/young_caucasian_female/young_caucasian_female.mhmat')] + [credit(f'{D}/{rel}') for rel, _ in ASSETS.values()]
CREDITS.append(('brown (eye texture)', 'makehuman_system', PACK.get('brown', {}).get('license', 'CC0')))
CREDITS.append(('MakeHuman base mesh, targets and game_engine rig', 'MakeHuman team', 'CC0'))

# ---------------------------------------------------------------- texture helpers (from build_daisy.py)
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
def recolor(obj, tint, lo=.35, hi=1.15, name=None, alpha=False):
    """Keep the texture's light and shade, replace its colour with the tint."""
    for m, node in base_color_images(obj):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        lum = px[:, 0] * .299 + px[:, 1] * .587 + px[:, 2] * .114
        a, b = np.percentile(lum, 5), np.percentile(lum, 95); n = np.clip((lum - a) / max(b - a, 1e-3), 0, 1)
        f = lo + (hi - lo) * n
        new = bpy.data.images.new((name or obj.name) + '_tinted', w, h, alpha=alpha)   # opaque images export as JPEG
        px[:, :3] = np.clip(np.outer(f, tint), 0, 1); new.pixels.foreach_set(px.ravel()); new.update()
        new.file_format = img.file_format; node.image = new
for m, node in base_color_images(parts['eyes']):
    img = bpy.data.images.load(f'{D}/eyes/materials/brown_eye.png'); w, h = img.size
    px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
    lum = px[:, :3] @ np.array([.299, .587, .114]); sat = px[:, :3].max(1) - px[:, :3].min(1)
    iris = np.maximum(np.clip((sat - .035) / .03, 0, 1), np.clip((.3 - lum) / .1, 0, 1))[:, None]   # the whites are almost colourless
    dark = np.clip(lum[:, None] * 2.2, 0, 1) ** .8 * np.array([.42, .25, .13])   # iris: rich dark brown, keeps the texture's detail
    white = px[:, :3] * .55 + np.array([.9, .88, .86]) * .45                      # whites: less red
    px[:, :3] = np.clip(iris * dark + (1 - iris) * white, 0, 1)
    img.pixels.foreach_set(px.ravel()); img.update(); img.pack(); img.name = 'eye_dark_brown'; node.image = img   # edit in place: keeps the image's alpha settings
recolor(parts['top'], (0.03, 0.55, 0.52), lo=.55, hi=1.08, name='top_teal')
recolor(parts['shorts'], (0.10, 0.24, 0.85), lo=.45, hi=1.1, name='shorts_blue')
recolor(parts['shoes'], (0.97, 0.97, 0.97), lo=.78, hi=1.03, name='sneakers_white')
recolor(parts['brows'], (0.07, 0.045, 0.035), lo=.6, hi=1.0, name='brows_dark_brown', alpha=True)   # full dark brows
def warm_skin(obj, mul=(.86, .64, .47), gain=.9):
    """Warm the light skin texture to a medium golden-olive tan, keeping its detail."""
    for m, node in base_color_images(obj):
        img = node.image; w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        px[:, :3] = np.clip(px[:, :3] * np.array(mul) * gain, 0, 1); new = bpy.data.images.new('skin_tan', w, h, alpha=False)
        new.pixels.foreach_set(px.ravel()); new.update(); new.file_format = img.file_format; node.image = new
warm_skin(body)

# ---------------------------------------------------------------- stage makeup painted into the skin texture
def makeup(body, eyes_obj):
    co = np.array([tuple(body.matrix_world @ v.co) for v in body.data.vertices])
    ev = np.array([tuple(eyes_obj.matrix_world @ v.co) for v in eyes_obj.data.vertices])
    eyes_c = [ev[ev[:, 0] > 0].mean(0), ev[ev[:, 0] < 0].mean(0)]
    li = body.vertex_groups['lips'].index; lipw = np.zeros(len(co))
    for v in body.data.vertices:
        for g in v.groups:
            if g.group == li: lipw[v.index] = g.weight
    lips_c = co[lipw > .5].mean(0)
    blush = np.zeros(len(co)); shadow = np.zeros(len(co)); liner = np.zeros(len(co)); aegyo = np.zeros(len(co))
    for E in eyes_c:
        side = np.sign(E[0])
        cheek = np.array([E[0] + side * .01, E[1] + .004, E[2] * .55 + lips_c[2] * .45])          # blush on the apples of the cheeks
        d = np.linalg.norm(co - cheek, axis=1); blush = np.maximum(blush, np.clip(1 - d / .026, 0, 1) ** 1.3 * (co[:, 1] < E[1] + .03))
        d = np.linalg.norm(co - E, axis=1); up = co[:, 2] > E[2] - .001; front = co[:, 1] < E[1] + .008
        shadow = np.maximum(shadow, np.clip(1 - (d - .011) / .012, 0, 1) * (d > .0105) * up * front)
        liner = np.maximum(liner, np.clip(1 - np.abs(d - .0122) / .0018, 0, 1) * (co[:, 2] > E[2] - .006) * (co[:, 1] < E[1] + .004))
        wing = E + np.array([side * .017, .007, .004]); dw = np.linalg.norm(co - wing, axis=1)
        liner = np.maximum(liner, np.clip(1 - dw / .0032, 0, 1))                                     # a small wing
        aegyo = np.maximum(aegyo, np.clip(1 - np.abs(d - .0145) / .0035, 0, 1) * (co[:, 2] < E[2] - .004) * front)   # under-eye shimmer
    inner = lipw * np.clip(1.25 - np.linalg.norm(co - lips_c, axis=1) / .02, 0, 1)                    # gradient lip: deeper at the centre
    uvl = body.data.uv_layers.active.data
    lipw = np.clip((lipw - .45) * 4, 0, 1); inner = np.minimum(inner, lipw)        # colour stays inside the lip line
    scg = body.vertex_groups['scalp'].index; scalp = np.zeros(len(co))
    for v in body.data.vertices:
        for g in v.groups:
            if g.group == scg: scalp[v.index] = g.weight
    sc_pts = co[scalp > .5]; from mathutils.kdtree import KDTree as _KD
    skd = _KD(len(sc_pts))
    for i_, p_ in enumerate(sc_pts): skd.insert(p_, i_)
    skd.balance()
    for i_ in range(len(co)):  # extend the hair colour ~1.2 cm past the scalp edge for a natural hairline
        if scalp[i_] < .5 and co[i_][2] > eyes_c[0][2] + .02:
            d_ = skd.find(co[i_])[2]; scalp[i_] = max(scalp[i_], np.clip(1 - d_ / .012, 0, 1))
    effects = {'lips': lipw, 'inner': inner, 'scalp': scalp, 'blush': blush, 'shadow': shadow, 'liner': liner, 'aegyo': aegyo}
    for m, node in base_color_images(body):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        masks = {k: np.zeros((h, w), np.float32) for k in effects}
        sig = max(2.0, .0035 * w); rad = int(sig * 3)
        yy, xx = np.mgrid[-rad:rad + 1, -rad:rad + 1]; ker = np.exp(-(xx ** 2 + yy ** 2) / (2 * sig * sig)).astype(np.float32)
        lk = np.exp(-(xx ** 2 + yy ** 2) / (2 * 1.1 ** 2)).astype(np.float32)   # tight kernel for a crisp lip line
        for poly in body.data.polygons:
            for li_ in poly.loop_indices:
                vi = body.data.loops[li_].vertex_index
                for k, wv in effects.items():
                    if wv[vi] <= .02: continue
                    u, v = uvl[li_].uv; cx, cy = int(u * w), int(v * h)
                    x0, x1, y0, y1 = max(cx - rad, 0), min(cx + rad + 1, w), max(cy - rad, 0), min(cy + rad + 1, h)
                    if x0 >= x1 or y0 >= y1: continue
                    kk = lk if k in ('lips', 'inner') else ker
                    sub = kk[y0 - (cy - rad):y1 - (cy - rad), x0 - (cx - rad):x1 - (cx - rad)] * wv[vi]
                    masks[k][y0:y1, x0:x1] = np.maximum(masks[k][y0:y1, x0:x1], sub)
        rgb = px[:, :, :3]
        def mix(mask, color, strength):
            a = (np.clip(mask, 0, 1) * strength)[:, :, None]; return rgb * (1 - a) + np.array(color) * a
        rgb = mix(masks['scalp'], (.1, .065, .045), .92)        # dark roots on the scalp: no skin shows between the hair cards
        rgb = mix(masks['blush'], (.62, .3, .24), .3)           # warm rose-bronze blush
        rgb = mix(masks['shadow'], (.6, .4, .24), .32)         # soft bronze shimmer shadow
        rgb = mix(masks['aegyo'], (.75, .55, .4), .12)          # a soft warm highlight under the eyes
        rgb = mix(masks['lips'], (.5, .22, .2), .55)            # nude-rose lip...
        rgb = mix(masks['inner'], (.4, .06, .11), .5)           # ...with a berry centre
        rgb = mix(masks['liner'], (.05, .03, .025), .65)        # soft dark liner with a small wing
        px[:, :, :3] = np.clip(rgb, 0, 1)
        new = bpy.data.images.new('skin_makeup', w, h, alpha=False); new.pixels.foreach_set(px.ravel()); new.update()
        new.file_format = img.file_format; node.image = new
makeup(body, parts['eyes'])
for sl in parts['eyes'].material_slots:   # wet, glossy eyes: MPFB's roughness 0.7 leaves a grey haze over the iris
    sl.material.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .12

# ---------------------------------------------------------------- binding helpers: everything we model is weighted like the nearest skin
BONES = [b.name for b in rig.data.bones]
bgi = {body.vertex_groups[n].index: n for n in BONES if n in body.vertex_groups}
skin_idx = body.vertex_groups['body'].index
BW = {}   # body vertex -> {bone: weight}
for v in body.data.vertices:
    gs = {g.group: g.weight for g in v.groups}
    if skin_idx not in gs: continue
    BW[v.index] = {bgi[g]: w for g, w in gs.items() if g in bgi and w > 0}
kd = KDTree(len(BW))
for vi in BW: kd.insert(body.data.vertices[vi].co, vi)
kd.balance()
def dominant(vi): return max(BW[vi].items(), key=lambda kv: kv[1])[0] if BW.get(vi) else None
def bind(obj, weights=None):
    """Parent to the rig with an armature modifier. weights: callable(co) -> {bone: w}; default copies the 3 nearest skin vertices."""
    obj.parent = rig; obj.matrix_parent_inverse = Matrix.Identity(4)
    for v in obj.data.vertices:
        if weights: ws = weights(v.co)
        else:
            ws = {}; near = kd.find_n(v.co, 3); tot = 0
            for co, vi, d in near:
                f = 1 / max(d, 1e-4); tot += f
                for b, w in BW[vi].items(): ws[b] = ws.get(b, 0) + w * f
            ws = {b: w / tot for b, w in ws.items()}
        s = sum(ws.values())
        for b, w in ws.items():
            if w / s < .01: continue
            g = obj.vertex_groups.get(b) or obj.vertex_groups.new(name=b); g.add([v.index], w / s, 'REPLACE')
    m = obj.modifiers.new('Armature', 'ARMATURE'); m.object = rig
def mat(name, col, rough=.5, metal=0., coat=0., alpha=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    return m
def new_mesh(name, bm, mats, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def tube_into(bm, pts, radius, n=8, closed=False, mi=0, rfun=None):
    P = [Vector(p) for p in pts]; rings = []
    if closed: P = P + [P[0]]
    t0 = (P[1] - P[0]).normalized(); ref = Vector((0, 0, 1)) if abs(t0.z) < .9 else Vector((1, 0, 0)); u = t0.cross(ref).normalized()
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = (u - t * u.dot(t)).normalized(); v = t.cross(u)
        ring = []
        for k in range(n):
            a = 2 * math.pi * k / n; r = rfun(i / (len(P) - 1), a) if rfun else radius
            ring.append(bm.verts.new(p + (u * math.cos(a) + v * math.sin(a)) * r))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(n):
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k])); f.material_index = mi if not callable(mi) else mi(i / (len(rings) - 1))
    if not closed:
        for r in (rings[0][::-1], rings[-1]): f = bm.faces.new(r); f.material_index = mi if not callable(mi) else 0
    return rings

GOLD = mat('gold', (1.0, .72, .25), rough=.22, metal=1.)
bpos = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
V = np.array([tuple(body.data.vertices[i].co) for i in BW]); VI = list(BW)
top_z = V[:, 2].max(); head_c = Vector(V[V[:, 2] > top_z - .2].mean(0))
print('NOVA height (skin) %.3f' % top_z)
for bn in ('pelvis', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'thigh_r', 'calf_r'):
    print('BONE %-11s head %s tail %s' % (bn, tuple(round(x, 3) for x in bpos[bn][0]), tuple(round(x, 3) for x in bpos[bn][1])))
print('RIG matrix', [tuple(round(x, 3) for x in r) for r in rig.matrix_world])

# ---------------------------------------------------------------- shiny magenta cropped jacket, made from the torso and upper-arm skin
JACKET_BONES = {'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r'}
crop_z = bpos['spine_03'][0].z - .015
elbow_l = bpos['lowerarm_l'][0]
bm_src = bmesh.new(); bm_src.from_mesh(body.data); bm_src.verts.ensure_lookup_table(); bm_src.faces.ensure_lookup_table()
keep = []
for f in bm_src.faces:
    vis = [v.index for v in f.verts]
    if not all(vi in BW for vi in vis): continue
    doms = {dominant(vi) for vi in vis}
    if not doms <= JACKET_BONES: continue
    c = f.calc_center_median()
    if c.z < crop_z and not doms & {'upperarm_l', 'upperarm_r'}: continue
    if abs(c.x) < .075 and c.y < -.02 and not doms & {'upperarm_l', 'upperarm_r'}: continue   # open front shows the top
    if abs(c.x) > abs(elbow_l.x) - .03: continue                                               # sleeves end above the elbow
    keep.append(f)
bmj = bmesh.new(); vmap = {}; src_of = {}
def jv(v, off):
    key = (v.index, off)
    if key not in vmap:
        nv = bmj.verts.new(v.co + v.normal * off); vmap[key] = nv; src_of[nv] = v.index
    return vmap[key]
OUT_OFF, IN_OFF = .03, .022            # a looser fit than the skin-tight first pass
outer = [bmj.faces.new([jv(v, OUT_OFF) for v in f.verts]) for f in keep]
OUTER = {v for f in outer for v in f.verts}
inner = [bmj.faces.new([jv(v, IN_OFF) for v in f.verts][::-1]) for f in keep]
bmj.edges.ensure_lookup_table()
rims = []; keep_set = set(keep)
for f in keep:  # close the shell along the open edges and remember them for the gold trim
    for e in f.edges:
        if sum(1 for lf in e.link_faces if lf in keep_set) != 1: continue
        a, b = e.verts
        try: bmj.faces.new((vmap[(a.index, OUT_OFF)], vmap[(b.index, OUT_OFF)], vmap[(b.index, IN_OFF)], vmap[(a.index, IN_OFF)]))
        except ValueError: pass
        rims.append((a.index, b.index))
bmesh.ops.recalc_face_normals(bmj, faces=bmj.faces)
jacket_mat = mat('jacket_magenta', (.48, .01, .2), rough=.2, metal=.25, coat=1.)
for it in range(10):  # relax the shell so it hangs like fabric instead of following every curve of the body
    bmesh.ops.smooth_vert(bmj, verts=bmj.verts[:], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for v in bmj.verts:  # but keep it clear of the skin
        co, vi, d = kd.find(v.co); bv = body.data.vertices[vi]; gap = (v.co - bv.co).dot(bv.normal)
        want = .014 if v in OUTER else .008
        if gap < want: v.co += bv.normal * (want - gap)
bmesh.ops.recalc_face_normals(bmj, faces=bmj.faces)
JPOS = {k: v.co.copy() for k, v in vmap.items()}
jacket = new_mesh('nova_jacket', bmj, [jacket_mat])
bind(jacket)
# gold piping along every open edge (hem, front, collar, cuffs)
adj = {}
for a, b in rims: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
bmt = bmesh.new(); used = set()
for start in list(adj):
    if start in used: continue
    loop = [start]; used.add(start); cur = start
    while True:
        nxt = [n for n in adj[cur] if n not in used]
        if not nxt: break
        cur = nxt[0]; loop.append(cur); used.add(cur)
    if len(loop) < 4: continue
    closed = start in adj[cur]
    pts = [(JPOS[(i, OUT_OFF)] + JPOS[(i, IN_OFF)]) / 2 for i in loop]   # follow the relaxed jacket edge
    tube_into(bmt, pts, .0045, 6, closed=closed)
trim = new_mesh('nova_jacket_trim', bmt, [GOLD]); bind(trim)
bm_src.free()

# ---------------------------------------------------------------- hair: long, voluminous honey-caramel waves (MakeHuman long01 strand cards, CC0)
HEAD_W = lambda co: {'head': 1.}
ev = np.array([tuple(v.co) for v in parts['eyes'].data.vertices]); EYE_Z = ev[:, 2].mean(); EYE_Y = ev[:, 1].min()
HC = head_c + Vector((0, .01, -.01))
# hair bones: two-bone chains on the left, right and back, parented to the head (game: rotate hair_*_01/02 for sway)
HAIR_BONES = {'l': Vector((.085, HC.y + .02, EYE_Z - .02)), 'r': Vector((-.085, HC.y + .02, EYE_Z - .02)), 'back': Vector((0, HC.y + .1, EYE_Z - .03))}
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for k, h in HAIR_BONES.items():
    b1 = rig.data.edit_bones.new(f'hair_{k}_01'); b1.head = h; b1.tail = h + Vector((0, .015, -.15)); b1.parent = rig.data.edit_bones['head']; b1.use_deform = True
    b2 = rig.data.edit_bones.new(f'hair_{k}_02'); b2.head = b1.tail; b2.tail = b1.tail + Vector((0, .02, -.24)); b2.parent = b1; b2.use_connect = True; b2.use_deform = True
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
BONES = [b.name for b in rig.data.bones]
def hair_w(co):
    """Head above the ears; below that the nearest hair chain takes over, the lower bone toward the ends."""
    d = EYE_Z - .02 - co.z
    if d <= 0: return {'head': 1.}
    k = 'back' if (co.y > HC.y + .04 and abs(co.x) < .07) else ('l' if co.x > 0 else 'r')
    if d < .15: a = min(1., d / .06); return {'head': 1 - a, f'hair_{k}_01': a}
    b_ = min(1., (d - .15) / .1)
    return {f'hair_{k}_01': 1 - b_, f'hair_{k}_02': b_}
hair = parts['hair']; hair.name = 'nova_hair'
hme = hair.data
# shape: loose layered waves and more volume toward the ends, kept clear of the face and body
LEN = EYE_Z - min(v.co.z for v in hme.vertices)
for v in hme.vertices:
    c = v.co; t = max(0., min(1., (EYE_Z + .02 - c.z) / LEN))
    r = Vector((c.x - HC.x, c.y - HC.y, 0)); rl = max(r.length, 1e-4); rd = r / rl; tg = Vector((-rd.y, rd.x, 0))
    ang = math.atan2(r.y, r.x)
    top = max(0., min(1., (c.z - EYE_Z) / .12))                                       # crown: lift it off the head for body
    wave = math.sin(c.z * 17 + ang * 3) * .04 * t ** .7                               # loose, beachy waves
    c += rd * (.014 * top + .01 + rl * 1.1 * t ** 1.1 + wave) + tg * math.cos(c.z * 15 + ang * 2) * .022 * t
    c.z -= .2 * t ** 1.6                                                              # longer: to the middle of the back
    if c.z < EYE_Z - .04 and (c - HC).y < -.03 and abs(c.x - HC.x) < .1: c.x += math.copysign(.02 * t, c.x)   # keep the face open
    co_, vi, d = kd.find(c); bv = body.data.vertices[vi]; gap = (c - bv.co).dot(bv.normal)
    if gap < .012: c += bv.normal * (.012 - gap)
hme.update()
for g in list(hair.vertex_groups): hair.vertex_groups.remove(g)
for m in list(hair.modifiers):
    if m.type == 'ARMATURE': hair.modifiers.remove(m)
bind(hair, hair_w)
recolor(hair, (1., 1., 1.), lo=.5, hi=1.1, name='hair_strands', alpha=True)            # grey strand detail; the colour comes from the vertex gradient
hme.name = 'nova_hair'
# root-to-tip colour: dark brown roots, caramel lengths, golden-honey balayage on the ends (COLOR_0, multiplied with the texture)
col = hme.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
ROOT, MID, END = Vector((.16, .095, .06)), Vector((.56, .34, .17)), Vector((.9, .66, .36))   # dark-brown roots, caramel lengths, golden-honey ends
for v in hme.vertices:
    t = max(0., min(1., (top_z - .04 - v.co.z) / (LEN + .06)))
    c = ROOT.lerp(MID, min(1, t / .35)) if t < .35 else MID.lerp(END, (t - .35) / .65)
    streak = max(0., noise.noise(Vector((math.atan2(v.co.y - HC.y, v.co.x - HC.x) * 2.2, 0, .5)))) * min(1, t * 2)   # lighter balayage ribbons
    c = c.lerp(Vector((.98, .78, .46)), streak * .7)
    col.data[v.index].color = (min(1, c.x), min(1, c.y), min(1, c.z), 1)
hme.color_attributes.active_color = col
# a second, slightly larger layer of the same cards, turned a few degrees so the strands interleave: more volume
vol = hair.copy(); vol.data = hme.copy(); vol.name = 'nova_hair_volume'; vol.data.name = 'nova_hair_volume'; bpy.context.scene.collection.objects.link(vol)
rot = Matrix.Rotation(D2R(7), 3, 'Z')
for v in vol.data.vertices:
    c = v.co; t = max(0., min(1., (EYE_Z + .02 - c.z) / (LEN + .2)))
    r = Vector((c.x - HC.x, c.y - HC.y, 0)); rd = r.normalized() if r.length > 1e-4 else Vector((0, 1, 0))
    c.xy = (HC.xy + (rot @ Vector((r.x, r.y, 0))).xy); c += rd * (.006 + .035 * t) + Vector((0, 0, -.02 * t))
vol.data.update()
for sl in hair.material_slots:   # cut-out strand cards: glTF alphaMode MASK, which three r128 draws without sorting artefacts
    if sl.material: sl.material.blend_method = 'CLIP'; sl.material.alpha_threshold = .45; sl.material.use_backface_culling = False

# ---------------------------------------------------------------- gold hoops and a chain with a star pendant
ears = body.vertex_groups['ears'].index
bmg = bmesh.new()
for side in (1, -1):
    ev = [body.data.vertices[i].co for i in range(len(body.data.vertices)) if side * body.data.vertices[i].co.x > .02 and any(g.group == ears for g in body.data.vertices[i].groups)]
    lobe = min(ev, key=lambda c: c.z)
    ring = [lobe + Vector((side * .006, math.sin(a) * .019, -.019 + math.cos(a) * .019)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
    tube_into(bmg, ring, .0022, 6, closed=True)
hoops = new_mesh('nova_hoops', bmg, [GOLD]); bind(hoops, HEAD_W)
nz = bpos['neck_01'][0].z - .015
band = V[np.abs(V[:, 2] - nz) < .012]
cc = Vector((band[:, 0].mean(), band[:, 1].mean(), nz)); chain = []
for a in np.linspace(0, 2 * math.pi, 48, endpoint=False):
    d = np.array([math.sin(a), -math.cos(a)]); proj = (band[:, :2] - np.array(cc[:2])) @ d
    r = np.percentile(proj, 98) + .014; front = max(0., math.cos(a))           # a = 0 is the front (-y)
    chain.append(Vector((cc.x + d[0] * r, cc.y + d[1] * r - .012 * front, nz - .055 * front ** 2)))
bmn = bmesh.new(); tube_into(bmn, chain, .0028, 6, closed=True)
st = bmesh.new(); bmesh.ops.create_icosphere(st, subdivisions=1, radius=.014)
for v in st.verts:
    if abs(v.co.y) > .005: v.co.y *= .3
bmesh.ops.translate(st, vec=chain[0] + Vector((0, -.004, -.017)), verts=st.verts)
me = bpy.data.meshes.new('_st'); st.to_mesh(me); st.free(); bmn.from_mesh(me); bpy.data.meshes.remove(me)
necklace = new_mesh('nova_chain', bmn, [GOLD]); bind(necklace)

# ---------------------------------------------------------------- checks: every mesh is bound, weighted and at rest with identity transforms
bpy.context.view_layer.update()
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
ok = True
for o in meshes:
    arm = [m for m in o.modifiers if m.type == 'ARMATURE' and m.object == rig]
    bone_groups = {g.index for g in o.vertex_groups if g.name in BONES}
    unweighted = sum(1 for v in o.data.vertices if not any(g.group in bone_groups and g.weight > 0 for g in v.groups))
    ident = o.matrix_world == Matrix.Identity(4)
    if o is body:  # helper geometry is masked away and has no weights by design
        hidden = {body.vertex_groups[n].index for n in ('HelperGeometry', 'JointCubes') if n in body.vertex_groups}
        unweighted = sum(1 for v in o.data.vertices if not any(g.group in hidden for g in v.groups) and not any(g.group in bone_groups and g.weight > 0 for g in v.groups))
    good = bool(arm) and o.parent in (rig, body) and unweighted == 0 and ident
    ok &= good
    print('BIND %-34s armature=%s parent=%s unweighted=%d identity=%s %s' % (o.name, bool(arm), o.parent.name if o.parent else None, unweighted, ident, 'OK' if good else 'PROBLEM'))
print('BIND ALL OK' if ok else 'BIND PROBLEMS')

# ---------------------------------------------------------------- textures to 1024 px or less, JPEG where there is no transparency, then export
for o in [body] + [parts[k] for k in ('top', 'shorts', 'shoes')]:   # opaque materials: drop the alpha link so textures export as JPEG
    for sl in o.material_slots:
        m = sl.material
        if not m or not m.use_nodes: continue
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                for l in list(n.inputs['Alpha'].links): m.node_tree.links.remove(l)
                n.inputs['Alpha'].default_value = 1.
        m.blend_method = 'OPAQUE'
alpha_imgs = set()
for k in ('brows', 'lashes'):
    for m, n in base_color_images(parts[k]): alpha_imgs.add(n.image.name)
for img in bpy.data.images:
    if img.size[0] == 0: continue
    nm = img.name.lower(); target = 256 if 'eye' in nm and 'lash' not in nm else 512 if ('norm' in nm or 'brow' in nm or 'lash' in nm or 'hair' in nm) else 1024
    if max(img.size) > target: s = target / max(img.size); img.scale(max(1, int(img.size[0] * s)), max(1, int(img.size[1] * s)))
    if 'hair' in nm:   # binary alpha (the cards are cut out) and 24 colour levels: a far smaller PNG
        px_ = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px_); px_ = px_.reshape(-1, 4)
        px_[:, 3] = (px_[:, 3] > .45).astype(np.float32); px_[:, :3] = np.round(px_[:, :3] @ np.array([.299, .587, .114]) * 12)[:, None] / 12
        img.pixels.foreach_set(px_.ravel()); img.update()
    img.file_format = 'PNG' if img.name in alpha_imgs else 'JPEG'
os.makedirs(os.path.dirname(GLB), exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', export_apply=True, export_skins=True, export_morph=False, export_animations=False,
                          export_yup=True, export_image_format='JPEG', export_jpeg_quality=76, export_cameras=False, export_lights=False)
print('NOVA GLB', GLB, os.path.getsize(GLB))
with open(os.path.join(os.path.dirname(GLB), 'nova_credits.md'), 'w') as f:
    f.write('# Nova Lux (models/nova.glb): asset credits\n\nBuilt with MPFB (MakeHuman for Blender) by tools/build_nova.py. The jacket, hair, '
            'hoops and chain are modelled in the script. Nova is an original character, not based on any real performer.\n\n| Asset | Author | Licence |\n| --- | --- | --- |\n')
    for n, a, l in CREDITS: f.write(f'| {n} | {a} | {l} |\n')
for n, a, l in CREDITS: print('CREDIT', n, '|', a, '|', l)
if NORENDER: sys.exit(0)

# ---------------------------------------------------------------- renders: A-pose, face close-up and a dance pose, on a little stage
sc_ = bpy.context.scene; sc_.render.resolution_percentage = int(os.environ.get('RES_PCT', '100')); sc_.render.engine = 'CYCLES'; cy = sc_.cycles; cy.device = 'CPU'; cy.samples = SAMPLES; cy.use_denoising = False
cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.max_bounces = 6
sc_.view_settings.view_transform = 'AgX'; sc_.view_settings.look = 'AgX - Medium High Contrast'
for o in meshes:  # a touch of subsurface on the skin
    if o is body:
        for sl in o.material_slots:
            bs = next((n for n in sl.material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if sl.material and sl.material.use_nodes else None
            if bs and 'Subsurface Weight' in bs.inputs: bs.inputs['Subsurface Weight'].default_value = .1
for m in {s_.material for o_ in (hair, vol) for s_ in o_.material_slots if s_.material}:   # (the two layers share one material)
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']; tex = bsdf.inputs['Base Color'].links[0].from_node
    ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1; nt.links.new(tex.outputs['Color'], mx.inputs[6]); nt.links.new(ca.outputs['Color'], mx.inputs[7]); nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])
world = bpy.data.worlds.new('w'); sc_.world = world; world.use_nodes = True
wn = world.node_tree.nodes; grad = wn.new('ShaderNodeTexGradient'); tc = wn.new('ShaderNodeTexCoord'); ramp = wn.new('ShaderNodeValToRGB')
mp = wn.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, D2R(90), 0)
world.node_tree.links.new(tc.outputs['Generated'], mp.inputs['Vector']); world.node_tree.links.new(mp.outputs['Vector'], grad.inputs['Vector'])
world.node_tree.links.new(grad.outputs['Fac'], ramp.inputs['Fac']); world.node_tree.links.new(ramp.outputs['Color'], wn['Background'].inputs['Color'])
ramp.color_ramp.elements[0].color = (.02, .015, .06, 1); ramp.color_ramp.elements[1].color = (.16, .06, .22, 1); wn['Background'].inputs['Strength'].default_value = .6
floor = bpy.data.objects.new('floor', bpy.data.meshes.new('floor')); sc_.collection.objects.link(floor)
fb = bmesh.new(); bmesh.ops.create_circle(fb, cap_ends=True, segments=64, radius=3.5); fb.to_mesh(floor.data); fb.free()
floor.data.materials.append(mat('stage', (.05, .04, .07), rough=.25))
def light(name, kind, energy, loc, rot, col=(1, 1, 1), size=1.):
    l = bpy.data.lights.new(name, kind); l.energy = energy; l.color = col
    if kind == 'AREA': l.size = size
    if kind == 'SPOT': l.spot_size = D2R(40); l.spot_blend = .6
    o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = [D2R(a) for a in rot]; sc_.collection.objects.link(o); return o
light('key', 'AREA', 260, (-1.4, -2.4, 2.2), (55, 0, -30), (1, .96, .92), .9)   # smaller key: a small catchlight in the eyes
light('fill', 'AREA', 90, (2.2, -1.8, 1.2), (70, 0, 50), (.9, .92, 1.), 2.5)
light('rim_magenta', 'SPOT', 550, (1.6, 1.8, 2.6), (-40, 0, 140), (1, .25, .7))
light('rim_teal', 'SPOT', 800, (-1.7, 1.7, 2.4), (-40, 0, -140), (.2, .95, .9))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc_.collection.objects.link(cam); sc_.camera = cam
def shot(name, loc, target, lens, res=(900, 1200)):
    sc_.render.resolution_x, sc_.render.resolution_y = res
    cam.location = loc; cam.data.lens = lens; cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc_.render.filepath = os.path.join(RENDERS, name); bpy.ops.render.render(write_still=True); print('NOVA render', sc_.render.filepath)
def pose_world(bone, axis, deg):
    """Rotate a pose bone by deg about an axis given in armature space (parents unposed)."""
    pb = rig.pose.bones[bone]; R = rig.data.bones[bone].matrix_local.to_3x3()
    W = Matrix.Rotation(D2R(deg), 3, Vector(axis)); pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = (R.inverted() @ W @ R).to_quaternion() @ pb.rotation_quaternion
def reset_pose():
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0)
def a_pose():  # arms about 45 degrees down from the rest pose
    for side, s in (('l', 1), ('r', -1)):
        h, t = bpos['upperarm_' + side]; d = (t - h).normalized(); drop = math.degrees(math.asin(max(-1, min(1, -d.z))))
        pose_world('upperarm_' + side, (0, 1, 0), s * (45 - drop))
os.makedirs(RENDERS, exist_ok=True)
reset_pose(); a_pose(); bpy.context.view_layer.update()
H = top_z
shot('nova_body.png', (1.1, -3.6, H * .55), (0, 0, H * .5), 50)
shot('nova_face.png', (.22, -.75, H * .93), (0, 0, H * .92), 85, (1000, 1000))
reset_pose()   # dance pose: right arm up, left hand toward the hip, right knee bent, a little twist
pose_world('upperarm_r', (0, 1, 0), 118); pose_world('lowerarm_r', (0, 1, 0), 10)      # right arm up and a little out
pose_world('upperarm_l', (0, 1, 0), 12); pose_world('lowerarm_l', (0, 1, 0), 92)       # left hand to the hip
pose_world('thigh_r', (1, 0, 0), -60); pose_world('calf_r', (1, 0, 0), 90)             # right knee up, shin back
pose_world('spine_02', (0, 0, 1), 8); pose_world('head', (0, 1, 0), -8); pose_world('pelvis', (0, 1, 0), 4)
bpy.context.view_layer.update()
for bn in ('hand_r', 'hand_l', 'calf_r', 'foot_r'):
    print('POSED %-7s at %s' % (bn, tuple(round(x, 2) for x in (rig.matrix_world @ rig.pose.bones[bn].head))))
shot('nova_pose.png', (1.3, -3.5, H * .58), (0, 0, H * .55), 50)
