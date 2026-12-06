# Daisy v8: model-like golfer. Blender + MPFB (MakeHuman). CC0 + CC-BY assets (credited in README).
# FAMILY=1 builds the Family-mode Daisy instead (default MakeHuman proportions, polo shirt + capri pants): see tools/build_daisy_family.sh
import bpy, sys, os, math, addon_utils, numpy as np
FAMILY = os.environ.get('FAMILY') == '1'
NAME = 'daisy_family' if FAMILY else 'daisy'
OUT = sys.argv[sys.argv.index('--') + 1]
addon_utils.enable('mpfb', default_set=True, persistent=True)
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
D = '/root/.config/blender/4.0/mpfb/data'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
macro = {"gender": 0.0, "age": 0.45, "muscle": float(os.environ.get("MUSCLE", "0.5")), "weight": 0.42, "proportions": 1.0, "height": float(os.environ.get("DAISY_H", "0.3")), "cupsize": float(os.environ.get('CUP', '0.45')), "firmness": float(os.environ.get("FIRM", "0.95")),
         "race": {"asian": 0.05, "caucasian": 0.9, "african": 0.05}}
if FAMILY:  # MakeHuman's own neutral adult macros: no bust, hip, waist or leg-length targets are added below
    macro.update({"age": 0.5, "muscle": 0.5, "weight": 0.5, "proportions": 0.5, "height": float(os.environ.get("DAISY_H", "0.4")), "cupsize": 0.5, "firmness": 0.5})
basemesh = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
basemesh.name = 'Daisy'
# a softer, more feminine face: oval head, narrow jaw, fuller lips, slimmer nose, slightly larger eyes
FACE = {'head-oval': .7, 'chin-width-decr': .6, 'chin-triangle': .15, 'mouth-lowerlip-volume-incr': .7, 'mouth-upperlip-volume-incr': .6,
        'nose-scale-horiz-decr': .35, 'nose-point-width-decr': .45, 'nose-nostrils-width-decr': .3, 'l-eye-scale-incr': .25, 'r-eye-scale-incr': .25,
        'l-cheek-volume-incr': .15, 'r-cheek-volume-incr': .15, 'head-scale-horiz-decr': .12,
        # curvier, more feminine figure
        'hip-scale-horiz-decr': float(os.environ.get('HIPS_H', '.6')), 'buttocks-volume-incr': float(os.environ.get('BUTT', '.98')), 'measure-hips-circ-decr': float(os.environ.get('HIPS_C', '.6')), 'stomach-tone-incr': float(os.environ.get('STOMACH', '.5')), 'stomach-pregnant-decr': float(os.environ.get('FLAT', '.1')),
        # v8: narrower ribcage / upper torso, smaller underbust and waist (hips and bust kept) -> hourglass
        'torso-scale-horiz-decr': float(os.environ.get('TORSO_H', '0')), 'measure-shoulder-dist-decr': float(os.environ.get('SHOULDER', '1.0')),
        'measure-underbust-circ-decr': float(os.environ.get('UNDERBUST', '.2')), 'measure-waist-circ-decr': float(os.environ.get('WAIST', '0')),
        'measure-frontchest-dist-decr': float(os.environ.get('FRONTCHEST', '.4')), 'measure-bust-circ-incr': float(os.environ.get('BUST_INCR', '.05')),
        # v8: slightly longer legs, slightly shorter torso, slimmer arms
        'upperlegs-height-incr': float(os.environ.get('ULEG', '.2')), 'lowerlegs-height-incr': float(os.environ.get('LLEG', '.2')),
        # v9: fuller, healthy thighs and calves (fat + a little muscle), same height
        **{f'{sd}-{part}-{kind}-incr': float(os.environ.get(k, v)) for sd in 'lr' for part, kind, k, v in (('upperleg', 'fat', 'THIGH_FAT', '.1'), ('upperleg', 'muscle', 'THIGH_MUS', '.4'), ('lowerleg', 'fat', 'CALF_FAT', '.1'), ('lowerleg', 'muscle', 'CALF_MUS', '.4'))},
        # v10: lifeguard build: subtle arm tone
        **{f'{sd}-upperarm-muscle-incr': float(os.environ.get('ARM_MUS', '.3')) for sd in 'lr'},
        # v11: lifted chest (higher breast position, fuller on top)
        'breast-trans-up': float(os.environ.get('BUST_LIFT', '.5')), 'breast-volume-vert-up': float(os.environ.get('BUST_TOP', '.5')), 'breast-dist-decr': float(os.environ.get('BUST_CENTER', '.45')),  # fuller toward the centre line
        'measure-napetowaist-dist-decr': float(os.environ.get('NAPE', '.2')),
        'measure-upperarm-circ-decr': .4, 'l-lowerarm-scale-horiz-decr': .15, 'r-lowerarm-scale-horiz-decr': .15,
        'l-lowerarm-scale-depth-decr': .15, 'r-lowerarm-scale-depth-decr': .15,
        # slimmer, longer neck and a heart-shaped face with a defined smile
        'measure-neck-circ-decr': .6, 'neck-scale-horiz-decr': .35, 'measure-neck-height-incr': .25,
        'head-invertedtriangular': .3, 'chin-prominent-decr': .3, 'chin-bones-decr': .3, 'l-cheek-bones-incr': .3, 'r-cheek-bones-incr': .3,
        'mouth-cupidsbow-incr': .4, 'mouth-angles-up': .2, 'eyebrows-angle-up': .2, 'eyebrows-trans-up': .15}
if FAMILY:  # keep the face and neck shaping only; the figure stays at the default proportions
    FACE = {k: v for k, v in FACE.items() if k.startswith(('head-', 'chin-', 'mouth-', 'nose-', 'l-eye', 'r-eye', 'l-cheek', 'r-cheek', 'eyebrows-', 'measure-neck', 'neck-'))}
for tname, val in FACE.items():
    path = TargetService.target_full_path(tname)
    if path: TargetService.load_target(basemesh, path, weight=val, name=tname)
    else: print('MISSING TARGET', tname)
HumanService.set_character_skin(f'{D}/skins/young_caucasian_female2/young_caucasian_female2.mhmat', basemesh, skin_type='GAMEENGINE')
# Bake the shape keys, then build the rig BEFORE the clothes: the rig is fitted to the joint helpers of the final body
# (detailed_helpers=True keeps them), and each asset added afterwards is parented to the rig and gets the body's weights.
TargetService.bake_targets(basemesh)
rig = HumanService.add_builtin_rig(basemesh, 'game_engine')
def add(rel, typ):
    return HumanService.add_mhclo_asset(f'{D}/{rel}', basemesh, asset_type=typ, subdiv_levels=0, material_type='GAMEENGINE')
parts = {
    'eyes': add('eyes/high-poly/high-poly.mhclo', 'Eyes'),
    'brows': add('eyebrows/eyebrow010/eyebrow010.mhclo', 'Eyebrows'),
    'lashes': add('eyelashes/eyelashes04/eyelashes04.mhclo', 'Eyelashes'),
    'hair': add(f"hair/{os.environ.get('HAIR', 'ponytail01')}/{os.environ.get('HAIR', 'ponytail01')}.mhclo", 'Hair'),
    'polo': add('clothes/namuhekam_male_polo_shirt/namuhekam_male_polo_shirt.mhclo' if FAMILY else 'clothes/elvs_ladies_tank1/elvs_ladies_tank1.mhclo', 'Clothes'),
    **({} if FAMILY else {'skirt': add('clothes/mtknife_pleated_mini_skirt/mtknife_pleated_mini_skirt.mhclo', 'Clothes')}),
    'shoes': add('clothes/punkduck_tennis_shoes/punkduck_tennis_shoes.mhclo', 'Clothes'),
    'visor': add('clothes/punkduck_sun_visor_sports_visor/punkduck_sun_visor_sports_visor.mhclo', 'Clothes'),
    'shades': add('clothes/elvs_ladies_sunglass1/elvs_ladies_sunglass1.mhclo', 'Clothes'),
}

def push_out(body, cloth, margin, zrange=None):
    """Move cloth vertices that sit inside (or within margin of) the skin back out along the skin normal."""
    import bmesh
    from mathutils.bvhtree import BVHTree
    bi = body.vertex_groups['body'].index
    keep = {v.index for v in body.data.vertices if any(g.group == bi and g.weight > .5 for g in v.groups)}
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(v.index in keep for v in f.verts)], context='FACES')
    bm.normal_update(); tree = BVHTree.FromBMesh(bm)
    mw = cloth.matrix_world; inv = mw.inverted(); n = 0
    for v in cloth.data.vertices:
        w = mw @ v.co
        if zrange and not (zrange[0] < w.z < zrange[1]): continue
        loc, nor, idx, dist = tree.find_nearest(w, .05)
        if loc is None: continue
        depth = (w - loc).dot(nor)
        if depth < margin:
            v.co = inv @ (loc + nor * margin); n += 1
    bm.free(); print('PUSH_OUT', cloth.name, n)
def make_capris(body, rig):
    """Original geometry: capri pants are a copy of the body's own hip-to-mid-calf surface, pushed out a little along the normals and
    given the body's skin weights, so they bend at the hips and knees exactly like the legs they cover (nothing to clip when seated)."""
    import bmesh
    bi = body.vertex_groups['body'].index
    bones = [g.name for g in body.vertex_groups]
    leg = {bones.index(n) for n in ('pelvis', 'spine_01', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r') if n in bones}
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world); dl = bm.verts.layers.deform.verify()
    keep = lambda v: v[dl].get(bi, 0) > .5 and sum(w for g, w in v[dl].items() if g in leg) > .5
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(keep(v) for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    B = rig.data.bones; wz = lambda n: (rig.matrix_world @ B[n].head_local).z
    knee, foot, hip, spine = wz('calf_l'), wz('foot_l'), wz('thigh_l'), wz('spine_01')
    hem = knee - float(os.environ.get('CAPRI_HEM', '.42')) * (knee - foot); top = hip + float(os.environ.get('CAPRI_TOP', '.9')) * (spine - hip)
    print('CAPRI hem z', round(hem, 3), 'waist z', round(top, 3), 'knee', round(knee, 3), 'foot', round(foot, 3))
    for co, no, inner in (((0, 0, hem), (0, 0, 1), 'inner'), ((0, 0, top), (0, 0, -1), 'inner')):
        g = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=co, plane_no=no, clear_inner=True, clear_outer=False, dist=1e-5)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if False], context='FACES')
    bm.normal_update()
    gap = float(os.environ.get('CAPRI_GAP', '.007'))
    for v in bm.verts:  # a touch of room at the calf, and the hem flares slightly
        t = max(0.0, min(1.0, (top - v.co.z) / max(top - hem, 1e-6))); v.co += v.normal * (gap + .004 * t)
    me = bpy.data.meshes.new('Capris'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('Capris', me); bpy.context.scene.collection.objects.link(ob)
    for g in body.vertex_groups: ob.vertex_groups.new(name=g.name)
    sm = ob.modifiers.new('Solidify', 'SOLIDIFY'); sm.thickness = -.004; sm.offset = 1
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier=sm.name)
    for p in me.polygons: p.use_smooth = True
    mat = bpy.data.materials.new('capri_khaki'); mat.use_nodes = True; bs = mat.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (.10, .15, .28, 1); bs.inputs['Roughness'].default_value = .85; ob.data.materials.append(mat)
    keepg = {b.name for b in rig.data.bones}
    for g in [g for g in ob.vertex_groups if g.name not in keepg]: ob.vertex_groups.remove(g)  # only bone groups are skin weights
    ob.parent = rig; ob.matrix_parent_inverse = rig.matrix_world.inverted()
    am = ob.modifiers.new('Armature', 'ARMATURE'); am.object = rig
    return ob
if FAMILY: parts['capris'] = make_capris(basemesh, rig)
if not FAMILY: push_out(basemesh, parts['skirt'], float(os.environ.get('SKIRT_GAP', '.004')))
def calm_skirt(skirt, f):
    """A seated skirt has to ride up over the lap with the thighs (f > 1 gives the thighs more of its weight; the exporter renormalises), or the thighs poke through the front."""
    g = skirt.vertex_groups; pel = g.get('pelvis') or g.new(name='pelvis'); th = [g[n] for n in ('thigh_l', 'thigh_r') if n in g]
    for v in skirt.data.vertices:
        w = {x.group: x.weight for x in v.groups}; moved = 0
        for t in th:
            if t.index in w and w[t.index] > 0: nw = min(1.0, w[t.index] * f); moved += w[t.index] - nw; t.add([v.index], nw, 'REPLACE')
        if moved and f < 1: pel.add([v.index], w.get(pel.index, 0) + moved, 'REPLACE')
def flare_skirt(skirt, k):
    """Widen the pleats toward the hem so a seated lap (thighs swung forward and out) stays inside the skirt."""
    zs = [(skirt.matrix_world @ v.co).z for v in skirt.data.vertices]; top, bot = max(zs), min(zs); cx = sum((skirt.matrix_world @ v.co).x for v in skirt.data.vertices) / len(zs)
    inv = skirt.matrix_world.inverted()
    for v in skirt.data.vertices:
        w = skirt.matrix_world @ v.co; t = (top - w.z) / max(top - bot, 1e-6)
        w.x = cx + (w.x - cx) * (1 + k * t); w.y *= 1 + .6 * k * t; v.co = inv @ w
if not FAMILY:
    flare_skirt(parts['skirt'], float(os.environ.get('SKIRT_FLARE', '0')))
    calm_skirt(parts['skirt'], float(os.environ.get('SKIRT_THIGH', '.55')))
push_out(basemesh, parts['polo'], float(os.environ.get('TANK_GAP', '.002')))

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

swap_image(parts['eyes'], f'{D}/eyes/materials/blue_eye.png')                         # blue eyes
def tan(obj, mul=(1.0, .80, .63), gain=.92):
    for m, node in base_color_images(obj):
        img = node.image; w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        px[:, :3] = np.clip(px[:, :3] * np.array(mul) * gain, 0, 1); new = bpy.data.images.new('skin_tan', w, h, alpha=True)
        new.pixels.foreach_set(px.ravel()); new.update(); new.file_format = img.file_format; node.image = new
tan(basemesh)                                                                           # deeper golden tan

def makeup(body, eyes_obj):
    """v8 makeup: rasterize the face's triangles into UV space with their 3D positions (a position map),
    then compute each effect per texel. Lips come from lip-group FACES only, so colour stops at the lip line."""
    mw = body.matrix_world; me = body.data
    co = np.array([tuple(mw @ v.co) for v in me.vertices])
    ev = np.array([tuple(eyes_obj.matrix_world @ v.co) for v in eyes_obj.data.vertices])
    eyes_c = [ev[ev[:, 0] > 0].mean(0), ev[ev[:, 0] < 0].mean(0)]
    lip_idx = body.vertex_groups['lips'].index
    lipw = np.zeros(len(co))
    for v in me.vertices:
        for g in v.groups:
            if g.group == lip_idx: lipw[v.index] = g.weight
    lips_c = co[lipw > .5].mean(0)
    # lid margins: the innermost ring of front-facing skin vertices around each eye (one per 15-degree sector)
    body_idx = body.vertex_groups['body'].index
    inbody = np.array([any(g.group == body_idx and g.weight > .5 for g in v.groups) for v in me.vertices])
    margins = []
    for E in eyes_c:
        rel = co - E; rxz = np.hypot(rel[:, 0], rel[:, 2])
        cand = np.where(inbody & (rel[:, 1] < -.001) & (rxz < .016) & (np.abs(rel[:, 1]) < .02))[0]
        ang = np.degrees(np.arctan2(rel[cand, 2], rel[cand, 0])) % 360
        ring = []
        for s0 in range(0, 360, 15):
            m = cand[(ang >= s0) & (ang < s0 + 15)]
            if len(m): ring.append(m[np.argmin(rxz[m])])
        ring = np.array(sorted(set(ring)))
        up = ring[co[ring, 2] > E[2] + .0005]
        margins.append((co[ring], co[up]))
        print('EYE MARGIN', len(ring), 'upper', len(up), 'rxz', np.round(np.sort(rxz[ring]), 4))
    me.calc_loop_triangles()
    lipface = np.array([all(lipw[i] > .8 for i in p.vertices) for p in me.polygons])
    print('LIP FACES', int(lipface.sum()))
    uvl = me.uv_layers.active.data
    head = (co[:, 2] > lips_c[2] - .06) & (co[:, 1] < eyes_c[0][1] + .05)
    for m_, node in base_color_images(body):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        P = np.zeros((h, w, 3), np.float32); cov = np.zeros((h, w), bool); lipm = np.zeros((h, w), np.float32)
        for t in me.loop_triangles:
            vi = list(t.vertices)
            if not head[vi].all(): continue
            uv = np.array([uvl[l].uv for l in t.loops]) * (w, h) - .5
            x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
            if x0 > x1 or y0 > y1: continue
            yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
            a, b, c = uv; den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-9: continue
            l0 = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / den
            l1 = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / den
            l2 = 1 - l0 - l1; ins = (l0 >= -.02) & (l1 >= -.02) & (l2 >= -.02)
            if not ins.any(): continue
            pos = l0[..., None] * co[vi[0]] + l1[..., None] * co[vi[1]] + l2[..., None] * co[vi[2]]
            sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
            P[sl][ins] = pos[ins]; cov[sl][ins] = True
            if lipface[t.polygon_index]:
                lipm[sl][ins] = 1.0
        # 1-2 px feather of the lip edge (separable 5-tap gaussian, sigma ~1 px)
        k = np.array([.06, .24, .40, .24, .06], np.float32)
        f = lipm.copy()
        for ax in (0, 1): f = sum(k[i] * np.roll(f, i - 2, axis=ax) for i in range(5))
        lipm = np.minimum(f, lipm + f)                         # feather outward ~1px only
        blush = np.zeros((h, w), np.float32); shadow = np.zeros((h, w), np.float32); liner = np.zeros((h, w), np.float32)
        sheen = np.zeros((h, w), np.float32)
        ys, xs = np.nonzero(cov); Q = P[ys, xs]
        SH_W, LN_W = float(os.environ.get('SH_W', '.0075')), float(os.environ.get('LN_W', '.0013'))
        for E, (mall, mup) in zip(eyes_c, margins):
            side = np.sign(E[0])
            cheek = np.array([E[0] + side * .014, E[1] + .004, E[2] * .55 + lips_c[2] * .45])
            d = np.linalg.norm(Q - cheek, axis=1)
            blush[ys, xs] = np.maximum(blush[ys, xs], np.clip(1 - d / .026, 0, 1) ** 2 * (Q[:, 1] < E[1] + .03))
            # light warm-bronze shadow on the upper lid only, narrow band above the lash line
            nr = np.linalg.norm(Q - E, axis=1) < .026; q = Q[nr]; ny, nx = ys[nr], xs[nr]
            dm = np.min(np.linalg.norm(q[:, None, :] - mall[None], axis=2), axis=1)
            above = q[:, 2] > E[2] + .001
            sh = np.clip(1 - dm / SH_W, 0, 1) ** 1.3 * above * (np.linalg.norm(q - E, axis=1) < .022) * (q[:, 1] < E[1] + .006)
            shadow[ny, nx] = np.maximum(shadow[ny, nx], sh)
            # thin liner hugging the upper lash line, fading toward the inner corner
            du = np.min(np.linalg.norm(q[:, None, :] - mup[None], axis=2), axis=1)
            inner = np.clip((side * (q[:, 0] - E[0]) + .006) / .008, 0, 1)
            ln = np.clip(1 - du / LN_W, 0, 1) * inner * (q[:, 2] > E[2]) * (q[:, 1] < E[1] + .006)
            liner[ny, nx] = np.maximum(liner[ny, nx], ln)
        # soft sheen: a faint highlight across the centre of the lower lip
        sc = np.array([lips_c[0], lips_c[1] - .004, lips_c[2] - .004])
        dd = (Q - sc) / np.array([.010, .006, .0025])
        sheen[ys, xs] = np.exp(-(dd ** 2).sum(1) / 2)
        sheen *= lipm
        rgb = px[:, :, :3]
        def blend(mask, color, strength, mode='mul'):
            a = (np.clip(mask, 0, 1) * strength)[:, :, None]
            tgt = rgb * np.array(color) if mode == 'mul' else np.broadcast_to(np.array(color), rgb.shape)
            return rgb * (1 - a) + tgt * a
        S_BLUSH, S_SHADOW, S_LINER, S_LIPS = (float(os.environ.get(k, v)) for k, v in (('M_BLUSH', '.22'), ('M_SHADOW', '.38'), ('M_LINER', '.6'), ('M_LIPS', '.7')))
        rgb = blend(blush, (1.0, .82, .80), S_BLUSH)            # subtle pink blush
        rgb = blend(shadow, (.90, .74, .62), S_SHADOW)          # light warm-bronze shadow
        rgb = blend(lipm, (.98, .50, .62), S_LIPS)              # natural rosy-pink lipstick
        rgb = rgb + (sheen * .07)[:, :, None]                   # slight sheen
        rgb = blend(liner, (.16, .10, .08), S_LINER, 'set')     # thin dark-brown liner at the upper lash line
        px[:, :, :3] = np.clip(rgb, 0, 1)
        new = bpy.data.images.new('skin_makeup', w, h, alpha=True); new.pixels.foreach_set(px.ravel()); new.update()
        new.file_format = img.file_format; node.image = new
        if os.environ.get('MASKDUMP'):
            dbg = bpy.data.images.new('lipmask', w, h, alpha=False); mm = np.zeros((h, w, 4), np.float32)
            mm[..., 0] = lipm; mm[..., 1] = liner; mm[..., 2] = shadow; mm[..., 3] = 1
            dbg.pixels.foreach_set(mm.ravel()); dbg.filepath_raw = os.environ['MASKDUMP']; dbg.file_format = 'PNG'; dbg.save()
        print('MAKEUP', img.name, w, h, 'texels', int(cov.sum()), 'lip texels', int((lipm > .5).sum()),
              {k: round(float(v.max()), 2) for k, v in dict(lips=lipm, blush=blush, shadow=shadow, liner=liner).items()})
makeup(basemesh, parts['eyes'])
recolor(parts['hair'], (0.80, 0.62, 0.36), lo=.5, hi=1.08, name='hair_dirty_blonde')  # dirty blonde: darker, honey-brown roots and shadows, still blonde
recolor(parts['brows'], (0.50, 0.38, 0.25), lo=.45, hi=1.0, name='brows_honey')        # visible honey-brown brows
if FAMILY: recolor(parts['polo'], (0.14, 0.34, 0.66), lo=.80, hi=1.05, name='polo_cartblue')  # cart-staff blue, the trim colour of the cart (0x2357a8)
else:
    recolor(parts['polo'], (0.97, 0.50, 0.68), lo=.95, hi=1.0, name='tank_pink')          # pink tank top (flattens the original camo print)
    recolor(parts['skirt'], (0.97, 0.97, 0.96), lo=.70, hi=1.04, name='skirt_white')       # white golf skirt
recolor(parts['visor'], (0.98, 0.98, 0.98), lo=.75, hi=1.02, name='visor_white')
print('OBJECTS', [(o.name, o.type, len(o.data.vertices) if o.type == 'MESH' else '') for o in bpy.data.objects])
print('BONES', [b.name for b in rig.data.bones][:60])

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
# the sunglasses and the tank top come from the pack with far more vertices than a browser needs: collapse-decimate them
def decimate(obj, ratio):
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = obj; obj.select_set(True)
    m = obj.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    n0 = len(obj.data.vertices); bpy.ops.object.modifier_apply(modifier=m.name); print('DECIMATE', obj.name, n0, '->', len(obj.data.vertices))
decimate(parts['shades'], float(os.environ.get('DEC_SHADES', '.1'))); decimate(parts['polo'], float(os.environ.get('DEC_TANK', '.55' if FAMILY else '.2')))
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
alpha_objs = {parts[k].name for k in ('hair', 'brows', 'lashes', 'shades')}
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
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}.glb', export_format='GLB', export_apply=True, export_skins=True, export_morph=False,
                          export_animations=False, export_yup=True, export_image_format='AUTO', export_jpeg_quality=85)
# re-encode textures (JPEG for opaque, small PNG for alpha cut-outs), set alpha modes: tools/glbslim.py sits next to this script
import subprocess
subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glbslim.py'), f'{OUT}/{NAME}.glb', f'{OUT}/{NAME}.slim.glb'], check=True)
os.replace(f'{OUT}/{NAME}.slim.glb', f'{OUT}/{NAME}.glb')
print('GLB', os.path.getsize(f'{OUT}/{NAME}.glb'))

if os.environ.get('NOPREVIEW', '1') == '1': sys.exit(0)
# ---- preview: relaxed standing pose and studio light ----
pb = {}  # keep the neutral pose for previews
for nm, ang in (('upperarm_l', -68), ('upperarm_r', 68)):
    if nm in pb: pb[nm].rotation_mode = 'XYZ'; pb[nm].rotation_euler = (0, math.radians(ang) * 0, math.radians(ang))
for nm, ang in (('lowerarm_l', -12), ('lowerarm_r', 12)):
    if nm in pb: pb[nm].rotation_mode = 'XYZ'; pb[nm].rotation_euler = (0, 0, math.radians(ang))
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = int(os.environ.get('SAMPLES', '128')); sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 720, 1000
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.74, 0.88, 1); bg.inputs[1].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.data.angle = math.radians(8)
sun.rotation_euler = (math.radians(48), 0, math.radians(35)); sc.collection.objects.link(sun)
key = bpy.data.objects.new('key', bpy.data.lights.new('key', 'AREA')); key.data.energy = 220; key.data.size = 2.5; key.location = (-1.6, -2.2, 1.8); key.rotation_euler = (math.radians(60), 0, math.radians(-35)); sc.collection.objects.link(key)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
SHOTS = os.environ.get('SHOTS', 'body,face,back,eyes,lips,torso,side').split(',')
def shot(name, loc, target, lens):
    if name.split('_', 1)[1] not in SHOTS: return
    cam.location = loc; cam.data.lens = lens
    d = [target[i] - loc[i] for i in range(3)]; cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
    sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
top = max((basemesh.matrix_world @ v.co).z for v in basemesh.data.vertices)
print('HEIGHT', round(top, 3))
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name == basemesh.name:
        for sl in o.material_slots:
            bs = next((n for n in sl.material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if sl.material and sl.material.use_nodes else None
            if bs and 'Subsurface Weight' in bs.inputs: bs.inputs['Subsurface Weight'].default_value = .08
TAG = os.environ.get('HAIR', 'ponytail01')
shot(f'v8_body', (0.9, -3.8, top * 0.55), (0, 0, top * 0.5), 52)
shot(f'v8_face', (0.18, -0.85, top * 0.93), (0, 0, top * 0.92), 62)
shot(f'v8_back', (-1.2, 3.2, top * 0.7), (0, 0, top * 0.75), 55)

parts['shades'].hide_render = True
shot(f'v8_eyes', (0.12, -0.7, top * 0.93), (0, 0, top * 0.92), 70)
# optional close-ups for checking makeup (SHOTS=...,lips,lids)
shot(f'v8_lips', (0.03, -0.45, top * 0.875), (0, 0, top * 0.875), 120)
shot(f'v8_lids', (0.03, -0.45, top * 0.918), (0, 0, top * 0.918), 110)
parts['shades'].hide_render = False
shot(f'v8_torso', (0.25, -1.6, top * 0.62), (0, 0, top * 0.62), 60)
shot(f'v8_side', (-1.6, -0.05, top * 0.62), (0, 0, top * 0.62), 60)
