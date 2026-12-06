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

# ---------------------------------------------------------------- the body: mid-20s K-pop-style idol (an original character), ~1.68 m, athletic dancer's build
# MPFB macros: gender 0 = female, 1 = male; age 0.5 = 25 years
macro = {"gender": 0.0, "age": 0.5, "muscle": 0.62, "weight": 0.42, "proportions": 1.0, "height": float(os.environ.get('NOVA_H', '0.62')),
         "cupsize": 0.5, "firmness": 0.65, "race": {"asian": 0.9, "caucasian": 0.1, "african": 0.0}}
# feet_on_ground is done by hand below: MPFB's version lifts the mesh but builds the rig from the unlifted joints, so the bones sat ~0.87 m low
body = HumanService.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=False, scale=0.1, macro_detail_dict=macro)
body.name = 'Nova'
SHAPE = {'head-oval': .35, 'l-eye-scale-incr': .2, 'r-eye-scale-incr': .2, 'l-cheek-bones-incr': .3, 'r-cheek-bones-incr': .3,
         'chin-prominent-decr': .15, 'mouth-cupidsbow-incr': .3, 'eyebrows-angle-up': .15,
         'measure-waist-circ-decr': .35, 'hip-scale-horiz-incr': .12, 'stomach-tone-incr': .6, 'measure-neck-height-incr': .2}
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
HumanService.set_character_skin(f'{D}/skins/young_asian_female/young_asian_female.mhmat', body, skin_type='GAMEENGINE')
ASSETS = {
    'eyes': ('eyes/high-poly/high-poly.mhclo', 'Eyes'),
    'brows': ('eyebrows/eyebrow006/eyebrow006.mhclo', 'Eyebrows'),
    'lashes': ('eyelashes/eyelashes04/eyelashes04.mhclo', 'Eyelashes'),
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
CREDITS = [credit(f'{D}/skins/young_asian_female/young_asian_female.mhmat')] + [credit(f'{D}/{rel}') for rel, _ in ASSETS.values()]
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
for m, node in base_color_images(parts['eyes']): node.image = bpy.data.images.load(f'{D}/eyes/materials/brown_eye.png')
recolor(parts['top'], (0.03, 0.55, 0.52), lo=.55, hi=1.08, name='top_teal')
recolor(parts['shorts'], (0.10, 0.24, 0.85), lo=.45, hi=1.1, name='shorts_blue')
recolor(parts['shoes'], (0.97, 0.97, 0.97), lo=.78, hi=1.03, name='sneakers_white')
recolor(parts['brows'], (0.16, 0.10, 0.07), lo=.6, hi=1.0, name='brows_soft_brown', alpha=True)   # soft straight brows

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
        wing = E + np.array([side * .015, .006, .003]); dw = np.linalg.norm(co - wing, axis=1)
        liner = np.maximum(liner, np.clip(1 - dw / .0035, 0, 1))                                     # a fine, short wing
        aegyo = np.maximum(aegyo, np.clip(1 - np.abs(d - .0145) / .0035, 0, 1) * (co[:, 2] < E[2] - .004) * front)   # under-eye shimmer
    inner = lipw * np.clip(1.25 - np.linalg.norm(co - lips_c, axis=1) / .02, 0, 1)                    # gradient lip: deeper at the centre
    uvl = body.data.uv_layers.active.data
    effects = {'lips': lipw, 'inner': inner, 'blush': blush, 'shadow': shadow, 'liner': liner, 'aegyo': aegyo}
    for m, node in base_color_images(body):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        masks = {k: np.zeros((h, w), np.float32) for k in effects}
        sig = max(2.0, .0035 * w); rad = int(sig * 3)
        yy, xx = np.mgrid[-rad:rad + 1, -rad:rad + 1]; ker = np.exp(-(xx ** 2 + yy ** 2) / (2 * sig * sig)).astype(np.float32)
        for poly in body.data.polygons:
            for li_ in poly.loop_indices:
                vi = body.data.loops[li_].vertex_index
                for k, wv in effects.items():
                    if wv[vi] <= .02: continue
                    u, v = uvl[li_].uv; cx, cy = int(u * w), int(v * h)
                    x0, x1, y0, y1 = max(cx - rad, 0), min(cx + rad + 1, w), max(cy - rad, 0), min(cy + rad + 1, h)
                    if x0 >= x1 or y0 >= y1: continue
                    sub = ker[y0 - (cy - rad):y1 - (cy - rad), x0 - (cx - rad):x1 - (cx - rad)] * wv[vi]
                    masks[k][y0:y1, x0:x1] = np.maximum(masks[k][y0:y1, x0:x1], sub)
        rgb = px[:, :, :3]
        def mix(mask, color, strength):
            a = (np.clip(mask, 0, 1) * strength)[:, :, None]; return rgb * (1 - a) + np.array(color) * a
        rgb = mix(masks['blush'], (.86, .42, .42), .28)         # peachy-pink blush
        rgb = mix(masks['shadow'], (.78, .45, .40), .38)        # pink-gold shimmer shadow
        rgb = mix(masks['aegyo'], (.98, .82, .78), .3)          # aegyo-sal highlight under the eyes
        rgb = mix(masks['lips'], (.78, .32, .34), .45)          # soft coral on the whole lip...
        rgb = mix(masks['inner'], (.5, .03, .12), .78)          # ...blooming to berry-red at the centre
        rgb = mix(masks['liner'], (.06, .035, .03), .8)         # fine dark-brown liner
        px[:, :, :3] = np.clip(rgb, 0, 1)
        new = bpy.data.images.new('skin_makeup', w, h, alpha=False); new.pixels.foreach_set(px.ravel()); new.update()
        new.file_format = img.file_format; node.image = new
makeup(body, parts['eyes'])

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
OUT_OFF, IN_OFF = .019, .011
outer = [bmj.faces.new([jv(v, OUT_OFF) for v in f.verts]) for f in keep]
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
    pts = [body.data.vertices[i].co + body.data.vertices[i].normal * (OUT_OFF + IN_OFF) / 2 for i in loop]
    tube_into(bmt, pts, .0045, 6, closed=closed)
trim = new_mesh('nova_jacket_trim', bmt, [GOLD]); bind(trim)
bm_src.free()

# ---------------------------------------------------------------- hair: sleek pastel-lavender twin tails tipped in mint and pink, see-through bangs
HAIR = mat('hair_lavender', (.5, .37, .66), rough=.3)
MINT = mat('hair_mint', (.33, .8, .62), rough=.3)
PINK = mat('hair_pink', (.9, .4, .6), rough=.3)
SCR_MINT = mat('scrunchie_mint', (.55, .95, .8), rough=.7)
SCR_LILAC = mat('scrunchie_lilac', (.75, .6, 1.), rough=.7)
HEAD_W = lambda co: {'head': 1.}
ev = np.array([tuple(v.co) for v in parts['eyes'].data.vertices]); EYE_Z = ev[:, 2].mean(); EYE_Y = ev[:, 1].min()
BROW_Z = max(v.co.z for v in parts['brows'].data.vertices)
LIPS_Z = np.array([tuple(body.data.vertices[i].co) for i in range(len(body.data.vertices)) if any(g.group == body.vertex_groups['lips'].index for g in body.data.vertices[i].groups)])[:, 2].mean()
sc = body.vertex_groups['scalp'].index
bmc = bmesh.new(); cmap = {}
bm_src = bmesh.new(); bm_src.from_mesh(body.data)
for f in bm_src.faces:
    if all(any(g.group == sc for g in body.data.vertices[v.index].groups) for v in f.verts):
        vs = []
        for v in f.verts:
            if v.index not in cmap: cmap[v.index] = bmc.verts.new(v.co + v.normal * .006)
            vs.append(cmap[v.index])
        bmc.faces.new(vs)
bm_src.free()
bmesh.ops.subdivide_edges(bmc, edges=bmc.edges[:], cuts=1, use_grid_fill=True, smooth=.6)
bmc.normal_update()
TIE = [Vector((side * .074, head_c.y + .05, top_z - .03)) for side in (1, -1)]   # where the twin tails are tied, high on the head
for v in bmc.verts:  # fine strands combed toward the ties
    t = TIE[0] if v.co.x > 0 else TIE[1]; d = (v.co - t); ang = math.atan2(d.z, d.y) + .3 * math.atan2(d.x, d.y)
    v.co += v.normal * (.0007 * math.sin(ang * 70) + .0012)
cap = new_mesh('nova_hair_cap', bmc, [HAIR]); bind(cap, HEAD_W)
bmk = bmesh.new(); bms = bmesh.new()
for i, side in enumerate((1, -1)):
    c = TIE[i]; axis = (c - head_c).normalized()
    s_ = bmesh.new(); bmesh.ops.create_icosphere(s_, subdivisions=3, radius=.03); bmesh.ops.scale(s_, vec=(1, 1, .8), verts=s_.verts)
    bmesh.ops.translate(s_, vec=c + axis * .012, verts=s_.verts)
    me = bpy.data.meshes.new('_k'); s_.to_mesh(me); s_.free(); bmk.from_mesh(me); bpy.data.meshes.remove(me)
    s_ = bmesh.new()
    pts = [Vector((math.cos(a) * .026, math.sin(a) * .026, 0)) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)]
    tube_into(s_, pts, .009, 8, closed=True)
    for f in s_.faces: f.material_index = 0 if side > 0 else 1
    q = axis.to_track_quat('Z', 'Y'); bmesh.ops.transform(s_, matrix=Matrix.Translation(c + axis * .03) @ q.to_matrix().to_4x4(), verts=s_.verts)
    for v in s_.verts: v.co += Vector(np.random.uniform(-.001, .001, 3))
    me = bpy.data.meshes.new('_s'); s_.to_mesh(me); s_.free(); bms.from_mesh(me); bpy.data.meshes.remove(me)
knots = new_mesh('nova_hair_knots', bmk, [HAIR]); bind(knots, HEAD_W)
scr = new_mesh('nova_scrunchies', bms, [SCR_MINT, SCR_LILAC]); bind(scr, HEAD_W)
def back_y(z):  # back-surface profile, so the tails hang clear of the shoulders and back
    sel = V[(np.abs(V[:, 2] - z) < .02) & (np.abs(V[:, 0]) < .16)]
    return sel[:, 1].max() if len(sel) else head_c.y
def spline(path, k=10):
    P = []
    for j in range(len(path) - 1):
        p0, p1, p2, p3 = path[max(j - 1, 0)], path[j], path[j + 1], path[min(j + 2, len(path) - 1)]
        for t in np.linspace(0, 1, k, endpoint=False):
            P.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return P + [path[-1]]
sh_z = bpos['clavicle_l'][0].z
bmp = bmesh.new()
for i, side in enumerate((1, -1)):
    c = TIE[i] + (TIE[i] - head_c).normalized() * .04
    tips = (1, 2) if side > 0 else (2, 1)     # left: mint then pink tips, right: pink then mint
    for j in range(7):  # each tail is a bundle of sleek strands that fan out a little toward the ends
        a = 2 * math.pi * j / 7 + i; spread = lambda u: (.008 + .03 * u) * Vector((math.cos(a), math.sin(a) * .6, 0))
        guide = [c, Vector((side * .14, head_c.y + .08, top_z - .14)), Vector((side * .155, back_y(sh_z + .06) + .05, sh_z + .03)),
                 Vector((side * .145, back_y(sh_z - .1) + .055, sh_z - .12)), Vector((side * .13, back_y(sh_z - .24) + .05, sh_z - .27)),
                 Vector((side * (.12 + .02 * math.sin(a)), back_y(sh_z - .34) + .05, sh_z - .4))]
        P = spline(guide, 9)
        P = [p + spread(k / (len(P) - 1)) * (1 if k else 0) + Vector((0, 0, .006 * math.sin(k * .5 + a))) * (k / len(P)) for k, p in enumerate(P)]
        rf = lambda u, a_: .0115 * (1 - .75 * u ** 1.5) + .0015
        tube_into(bmp, P, .01, 8, mi=lambda u, tips=tips: 0 if u < .66 else tips[0] if u < .86 else tips[1], rfun=rf)
tails = new_mesh('nova_twin_tails', bmp, [HAIR, MINT, PINK])
def tail_w(co):  # head at the top, spine toward the ends
    k = max(0., min(1., (top_z - .15 - co.z) / .3))
    return {'head': 1 - k, 'spine_03': k} if k < 1 else {'spine_03': .8, 'spine_02': .2}
bind(tails, tail_w)
# see-through bangs and face-framing strands, laid along the forehead and cheeks
skin_faces = [p_ for p_ in body.data.polygons if all(vi in BW for vi in p_.vertices)]
skin_bvh = BVHTree.FromPolygons([v.co for v in body.data.vertices], [tuple(p_.vertices) for p_ in skin_faces])
HC = head_c + Vector((0, .01, -.01))
def on_skin(p, gap):  # push a point out from the middle of the head onto the skin surface, plus a gap
    d = (p - HC).normalized(); o = HC.copy(); last = None
    for _ in range(12):  # keep going to the outermost surface (skip the mouth and eye sockets)
        hit = skin_bvh.ray_cast(o, d)
        if hit[0] is None: break
        last = hit[0]; o = hit[0] + d * 1e-4
    if last is None or (last - HC).length > .125: last = HC + d * .118   # past the jaw the ray would reach the shoulders
    return last + d * gap
scalp_front = [body.data.vertices[k].co for k in cmap]
bmb = bmesh.new()
for x in np.linspace(-.06, .06, 21):  # see-through bangs: thin strands with the forehead showing between them
    near = [c_ for c_ in scalp_front if abs(c_.x - x) < .01 and c_.z > EYE_Z + .03]
    if not near: continue
    S = min(near, key=lambda c_: c_.y)
    E = Vector((x * 1.06, EYE_Y, BROW_Z + .004 + .006 * (abs(x) / .06) ** 2))
    P = [on_skin(S.lerp(E, t) + Vector((x * .15 * t, 0, 0)), .006 + .003 * t) for t in np.linspace(0, 1, 12)]
    tube_into(bmb, P, .003, 6, rfun=lambda u, a_: .0034 * (1 - .75 * u ** 2) + .0006)
for side in (1, -1):
    for j in range(4):  # face-framing strands from the temples to the jaw
        S = Vector((side * (.064 + .004 * j), EYE_Y + .02 + .006 * j, EYE_Z + .05))
        E = Vector((side * (.07 + .004 * j), EYE_Y + .03 + .008 * j, LIPS_Z + .004 - .007 * j))
        P = [on_skin(S.lerp(E, t), .008 + .002 * j + .004 * t) for t in np.linspace(0, 1, 14)]
        tube_into(bmb, P, .004, 6, rfun=lambda u, a_: .0042 * (1 - .6 * u ** 2) + .0008)
bangs = new_mesh('nova_hair_bangs', bmb, [HAIR]); bind(bangs, HEAD_W)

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
    nm = img.name.lower(); target = 256 if 'eye' in nm and 'lash' not in nm else 512 if ('norm' in nm or 'brow' in nm or 'lash' in nm) else 1024
    if max(img.size) > target: s = target / max(img.size); img.scale(max(1, int(img.size[0] * s)), max(1, int(img.size[1] * s)))
    img.file_format = 'PNG' if img.name in alpha_imgs else 'JPEG'
os.makedirs(os.path.dirname(GLB), exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', export_apply=True, export_skins=True, export_morph=False, export_animations=False,
                          export_yup=True, export_image_format='JPEG', export_jpeg_quality=82, export_cameras=False, export_lights=False)
print('NOVA GLB', GLB, os.path.getsize(GLB))
with open(os.path.join(os.path.dirname(GLB), 'nova_credits.md'), 'w') as f:
    f.write('# Nova Lux (models/nova.glb): asset credits\n\nBuilt with MPFB (MakeHuman for Blender) by tools/build_nova.py. The jacket, hair, '
            'scrunchies, hoops and chain are modelled in the script. Nova is an original character, not based on any real performer.\n\n| Asset | Author | Licence |\n| --- | --- | --- |\n')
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
light('key', 'AREA', 260, (-1.4, -2.4, 2.2), (55, 0, -30), (1, .96, .92), 2.)
light('fill', 'AREA', 90, (2.2, -1.8, 1.2), (70, 0, 50), (.9, .92, 1.), 2.5)
light('rim_magenta', 'SPOT', 900, (1.6, 1.8, 2.6), (-40, 0, 140), (1, .25, .7))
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
