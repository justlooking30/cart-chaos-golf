# Daisy v2: model-like golfer. Blender + MPFB (MakeHuman). CC0 + CC-BY assets (credited in README).
import bpy, sys, os, math, addon_utils, numpy as np
OUT = sys.argv[sys.argv.index('--') + 1]
addon_utils.enable('mpfb', default_set=True, persistent=True)
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
D = '/root/.config/blender/4.0/mpfb/data'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
macro = {"gender": 0.0, "age": 0.45, "muscle": 0.35, "weight": 0.42, "proportions": 1.0, "height": float(os.environ.get("DAISY_H", "0.3")), "cupsize": 0.74, "firmness": 0.82,
         "race": {"asian": 0.05, "caucasian": 0.9, "african": 0.05}}
basemesh = HumanService.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
basemesh.name = 'Daisy'
# a softer, more feminine face: oval head, narrow jaw, fuller lips, slimmer nose, slightly larger eyes
FACE = {'head-oval': .7, 'chin-width-decr': .6, 'chin-triangle': .15, 'mouth-lowerlip-volume-incr': .7, 'mouth-upperlip-volume-incr': .6,
        'nose-scale-horiz-decr': .35, 'nose-point-width-decr': .45, 'nose-nostrils-width-decr': .3, 'l-eye-scale-incr': .25, 'r-eye-scale-incr': .25,
        'l-cheek-volume-incr': .15, 'r-cheek-volume-incr': .15, 'head-scale-horiz-decr': .12,
        # curvier, more feminine figure
        'hip-scale-horiz-incr': .26, 'buttocks-volume-incr': .32, 'measure-waist-circ-decr': .52, 'measure-hips-circ-incr': .28,
        'measure-shoulder-dist-decr': .2, 'stomach-tone-incr': .5,
        # slimmer, longer neck and a heart-shaped face with a defined smile
        'measure-neck-circ-decr': .5, 'neck-scale-horiz-decr': .3, 'measure-neck-height-incr': .25,
        'head-invertedtriangular': .3, 'chin-prominent-decr': .3, 'chin-bones-decr': .3, 'l-cheek-bones-incr': .3, 'r-cheek-bones-incr': .3,
        'mouth-cupidsbow-incr': .4, 'mouth-angles-up': .2, 'eyebrows-angle-up': .2, 'eyebrows-trans-up': .15}
for tname, val in FACE.items():
    path = TargetService.target_full_path(tname)
    if path: TargetService.load_target(basemesh, path, weight=val, name=tname)
    else: print('MISSING TARGET', tname)
HumanService.set_character_skin(f'{D}/skins/young_caucasian_female2/young_caucasian_female2.mhmat', basemesh, skin_type='GAMEENGINE')
def add(rel, typ):
    return HumanService.add_mhclo_asset(f'{D}/{rel}', basemesh, asset_type=typ, subdiv_levels=0, material_type='GAMEENGINE')
parts = {
    'eyes': add('eyes/high-poly/high-poly.mhclo', 'Eyes'),
    'brows': add('eyebrows/eyebrow010/eyebrow010.mhclo', 'Eyebrows'),
    'lashes': add('eyelashes/eyelashes04/eyelashes04.mhclo', 'Eyelashes'),
    'hair': add(f"hair/{os.environ.get('HAIR', 'ponytail01')}/{os.environ.get('HAIR', 'ponytail01')}.mhclo", 'Hair'),
    'polo': add('clothes/elvs_ladies_tank1/elvs_ladies_tank1.mhclo', 'Clothes'),
    'skirt': add('clothes/mtknife_pleated_mini_skirt/mtknife_pleated_mini_skirt.mhclo', 'Clothes'),
    'shoes': add('clothes/punkduck_tennis_shoes/punkduck_tennis_shoes.mhclo', 'Clothes'),
    'visor': add('clothes/punkduck_sun_visor_sports_visor/punkduck_sun_visor_sports_visor.mhclo', 'Clothes'),
    'shades': add('clothes/elvs_ladies_sunglass1/elvs_ladies_sunglass1.mhclo', 'Clothes'),
}
rig = HumanService.add_builtin_rig(basemesh, 'game_engine')
TargetService.bake_targets(basemesh)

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
    """Paint lip colour, blush, eyeshadow and eyeliner into the skin texture.
    Regions come from the 'lips' vertex group and from the eyeball positions, mapped to UV space."""
    mw = body.matrix_world
    co = np.array([tuple(mw @ v.co) for v in body.data.vertices])
    ev = np.array([tuple(eyes_obj.matrix_world @ v.co) for v in eyes_obj.data.vertices])
    eyes_c = [ev[ev[:, 0] > 0].mean(0), ev[ev[:, 0] < 0].mean(0)]
    lip_idx = body.vertex_groups['lips'].index
    lipw = np.zeros(len(co))
    for v in body.data.vertices:
        for g in v.groups:
            if g.group == lip_idx: lipw[v.index] = g.weight
    lips_c = co[lipw > .5].mean(0)
    # per-vertex weights for each effect (soft falloff), using 3D distance on the face (z up, face looks toward -y)
    blush = np.zeros(len(co)); shadow = np.zeros(len(co)); liner = np.zeros(len(co))
    for E in eyes_c:
        side = np.sign(E[0])
        cheek = np.array([E[0] + side * .012, E[1] + .004, E[2] * .55 + lips_c[2] * .45])
        d = np.linalg.norm(co - cheek, axis=1); blush = np.maximum(blush, np.clip(1 - d / .024, 0, 1) ** 1.5 * (co[:, 1] < E[1] + .03))
        d = np.linalg.norm(co - E, axis=1); up = co[:, 2] > E[2] - .001
        shadow = np.maximum(shadow, np.clip(1 - (d - .011) / .012, 0, 1) * (d > .0105) * up * (co[:, 1] < E[1] + .008))
        liner = np.maximum(liner, np.clip(1 - np.abs(d - .0122) / .0022, 0, 1) * (co[:, 2] > E[2] - .007) * (co[:, 1] < E[1] + .004))
    uvl = body.data.uv_layers.active.data
    effects = {'lips': lipw, 'blush': blush, 'shadow': shadow, 'liner': liner}
    for m, node in base_color_images(body):
        img = node.image; w, h = img.size
        px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        masks = {k: np.zeros((h, w), np.float32) for k in effects}
        sig = max(2.0, .0035 * w); rad = int(sig * 3)
        yy, xx = np.mgrid[-rad:rad + 1, -rad:rad + 1]; ker = np.exp(-(xx ** 2 + yy ** 2) / (2 * sig * sig)).astype(np.float32)
        for poly in body.data.polygons:
            for li in poly.loop_indices:
                vi = body.data.loops[li].vertex_index
                for k, wv in effects.items():
                    if wv[vi] <= .02: continue
                    u, v = uvl[li].uv; cx, cy = int(u * w), int(v * h)
                    x0, x1, y0, y1 = max(cx - rad, 0), min(cx + rad + 1, w), max(cy - rad, 0), min(cy + rad + 1, h)
                    if x0 >= x1 or y0 >= y1: continue
                    sub = ker[y0 - (cy - rad):y1 - (cy - rad), x0 - (cx - rad):x1 - (cx - rad)] * wv[vi]
                    masks[k][y0:y1, x0:x1] = np.maximum(masks[k][y0:y1, x0:x1], sub)
        rgb = px[:, :, :3]
        def blend(mask, color, strength, mode='mul'):
            a = (np.clip(mask, 0, 1) * strength)[:, :, None]
            tgt = rgb * np.array(color) if mode == 'mul' else np.broadcast_to(np.array(color), rgb.shape)
            return rgb * (1 - a) + tgt * a
        rgb = blend(masks['blush'], (1.0, .80, .80), .55)          # soft pink blush
        rgb = blend(masks['shadow'], (.82, .64, .55), .75)          # warm bronze eyeshadow
        rgb = blend(masks['lips'], (1.0, .55, .58), .85)            # rosy lip colour
        rgb = blend(masks['liner'], (.10, .07, .07), .8, 'set')    # dark eyeliner at the lash line
        px[:, :, :3] = np.clip(rgb, 0, 1)
        new = bpy.data.images.new('skin_makeup', w, h, alpha=True); new.pixels.foreach_set(px.ravel()); new.update()
        new.file_format = img.file_format; node.image = new
        print('MAKEUP', img.name, w, h, {k: round(float(v.max()), 2) for k, v in masks.items()})
makeup(basemesh, parts['eyes'])
recolor(parts['hair'], (0.98, 0.85, 0.58), lo=.6, hi=1.16, name='hair_blonde')        # golden blonde, no olive in the shadows
recolor(parts['brows'], (0.50, 0.38, 0.25), lo=.45, hi=1.0, name='brows_honey')        # visible honey-brown brows
recolor(parts['polo'], (0.97, 0.50, 0.68), lo=.95, hi=1.0, name='tank_pink')          # pink tank top (flattens the original camo print)
recolor(parts['skirt'], (0.97, 0.97, 0.96), lo=.70, hi=1.04, name='skirt_white')       # white golf skirt
recolor(parts['visor'], (0.98, 0.98, 0.98), lo=.75, hi=1.02, name='visor_white')
print('OBJECTS', [(o.name, o.type, len(o.data.vertices) if o.type == 'MESH' else '') for o in bpy.data.objects])
print('BONES', [b.name for b in rig.data.bones][:60])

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
bpy.ops.export_scene.gltf(filepath=f'{OUT}/daisy.glb', export_format='GLB', export_apply=True, export_skins=True, export_morph=False,
                          export_animations=False, export_yup=True, export_image_format='AUTO', export_jpeg_quality=85)
print('GLB', os.path.getsize(f'{OUT}/daisy.glb'))

# ---- preview: relaxed standing pose and studio light ----
pb = {}  # keep the neutral pose for previews
for nm, ang in (('upperarm_l', -68), ('upperarm_r', 68)):
    if nm in pb: pb[nm].rotation_mode = 'XYZ'; pb[nm].rotation_euler = (0, math.radians(ang) * 0, math.radians(ang))
for nm, ang in (('lowerarm_l', -12), ('lowerarm_r', 12)):
    if nm in pb: pb[nm].rotation_mode = 'XYZ'; pb[nm].rotation_euler = (0, 0, math.radians(ang))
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
top = max((basemesh.matrix_world @ v.co).z for v in basemesh.data.vertices)
print('HEIGHT', round(top, 3))
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name == basemesh.name:
        for sl in o.material_slots:
            bs = next((n for n in sl.material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if sl.material and sl.material.use_nodes else None
            if bs and 'Subsurface Weight' in bs.inputs: bs.inputs['Subsurface Weight'].default_value = .08
TAG = os.environ.get('HAIR', 'ponytail01')
shot(f'v7_body', (0.9, -3.8, top * 0.55), (0, 0, top * 0.5), 52)
shot(f'v7_face', (0.18, -0.85, top * 0.93), (0, 0, top * 0.92), 62)
shot(f'v7_back', (-1.2, 3.2, top * 0.7), (0, 0, top * 0.75), 55)

parts['shades'].hide_render = True
shot(f'v7_eyes', (0.12, -0.7, top * 0.93), (0, 0, top * 0.92), 70)
