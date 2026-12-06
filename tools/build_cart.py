# Daisy's golf cart: a generic, unbranded two-seat cart with a drinks station on the back, built from scratch in Blender.
# Run:  blender -b --factory-startup --python tools/build_cart.py -- [GLB_PATH] [RENDER_DIR]
#   defaults: models/cart.glb and tools/renders/ in this repo. NORENDER=1 skips the renders; SAMPLES=n sets Cycles samples.
# Units are metres. In Blender the cart faces -Y (Z up); the glTF export is +Y up, so in the GLB the cart faces +Z,
# its origin is on the ground midway between the axles, and +X is the driver's (Daisy's) side, as in js/cart.js.
import bpy, bmesh, math, os, sys, random, tempfile
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = os.path.abspath(argv[0]) if len(argv) > 0 else os.path.join(REPO, 'models', 'cart.glb')
RENDERS = os.path.abspath(argv[1]) if len(argv) > 1 else os.path.join(REPO, 'tools', 'renders')
NORENDER = os.environ.get('NORENDER') == '1'
SAMPLES = int(os.environ.get('SAMPLES', '160'))
random.seed(7); np.random.seed(7)
TMP = tempfile.mkdtemp(prefix='cart_')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COL = bpy.data.collections.new('Cart'); scene.collection.children.link(COL)
D2R = math.radians

# ---------------------------------------------------------------- materials (Principled BSDF only, so they export to glTF)
def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

def mat(name, col, rough=.5, metal=0., coat=0., coat_rough=.05, alpha=1., emit=None, emit_strength=1., image=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_rough
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'; m.shadow_method = 'HASHED'; m.use_backface_culling = False
    if emit is not None: b.inputs['Emission Color'].default_value = srgb(emit); b.inputs['Emission Strength'].default_value = emit_strength
    if image is not None:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image; t.interpolation = 'Cubic'
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m

PAINT = mat('paint_cream', 0xf2ece0, rough=.28, coat=1., coat_rough=.04)
RUBBER = mat('rubber', 0x161616, rough=.88)
CHROME = mat('chrome', 0xf4f4f4, rough=.08, metal=1.)
ALLOY = mat('alloy', 0xc9ccd0, rough=.22, metal=1.)
VINYL = mat('vinyl_tan', 0xc49a6c, rough=.42)
PIPING = mat('vinyl_cream', 0xeee3cf, rough=.4)
PLASTIC = mat('plastic_black', 0x1e1f21, rough=.5)
STRUT = mat('powder_black', 0x26282b, rough=.32, metal=.5)
GLASS = mat('glass_tint', 0x3b4a52, rough=.03, alpha=.32)
LENS = mat('headlight', 0xfffaf0, rough=.05, emit=0xfff1d6, emit_strength=2.)
TAIL = mat('taillight', 0xb3121c, rough=.15, emit=0x900a10, emit_strength=1.)
MAT_RUB = mat('floor_mat', 0x2a2a2a, rough=.95)
COOL_W = mat('cooler_white', 0xf7f7f4, rough=.35)
COOL_B = mat('cooler_blue', 0x1f5fb4, rough=.35)
ICE = mat('ice', 0xe2f3ff, rough=.04, alpha=.72)
CUP = mat('cup_clear', 0xffffff, rough=.04, alpha=.3)
BOT_CLEAR = mat('bottle_clear', 0xe8f2fa, rough=.04, alpha=.45)
BOT_PLUM = mat('bottle_plum', 0x5a2468, rough=.06, alpha=.85)
BOT_AMBER = mat('bottle_amber', 0x7a4a12, rough=.06, alpha=.8)
BOT_GREEN = mat('bottle_green', 0x2f6b3a, rough=.06, alpha=.8)
BOT_ROSE = mat('bottle_rose', 0xf2a7b5, rough=.06, alpha=.6)
WICKER = mat('wicker', 0xb48a52, rough=.8)
SNACK = [mat('snack_red', 0xd8312c, rough=.3, metal=.3), mat('snack_yellow', 0xf2c230, rough=.3, metal=.3), mat('snack_blue', 0x2f6fd0, rough=.3, metal=.3),
         mat('snack_green', 0x3aa457, rough=.3, metal=.3), mat('snack_purple', 0x7b3fb0, rough=.3, metal=.3)]
CANS = [mat('can_red', 0xc8202a, rough=.25, metal=.8), mat('can_silver', 0xd6d9de, rough=.2, metal=1.), mat('can_orange', 0xf08a24, rough=.25, metal=.8)]
SCREEN_FRAME = mat('gps_housing', 0x1a1b1d, rough=.4)
CAP = mat('bottle_cap', 0xb89b52, rough=.3, metal=1.)
CEDAR = mat('cedar', 0x9a6236, rough=.6)
TOBACCO = mat('cigar_leaf', 0x5b3418, rough=.75)
GOLD = mat('gold_label', 0xe1bd5a, rough=.35, metal=.6)
LIME = mat('lime', 0x6cc24a, rough=.45)
LEMON = mat('lemon', 0xf5d23a, rough=.45)
CAN_G = mat('can_green', 0x3c8a4a, rough=.25, metal=.8)
CAN_Y = mat('can_lime', 0xc6e37a, rough=.25, metal=.8)
LIGHTER = mat('lighter_red', 0xc4202a, rough=.3)
WOOD = mat('sign_board', 0xe8dcc4, rough=.6)

# ---------------------------------------------------------------- mesh helpers
def shade(me, angle=40, smooth=True):
    for p in me.polygons: p.use_smooth = smooth
    me.use_auto_smooth = True; me.auto_smooth_angle = D2R(angle)

def new_obj(name, me, parent=None):
    o = bpy.data.objects.new(name, me); COL.objects.link(o)
    if parent: o.parent = parent
    return o

def finish(name, bm, mats, angle=40, loc=(0, 0, 0)):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    shade(me, angle)
    o = new_obj(name, me); o.location = loc
    return o

def merge(bm, tmp, M=None, mi=0):
    if M is not None: bmesh.ops.transform(tmp, matrix=M, verts=tmp.verts)
    for f in tmp.faces: f.material_index = mi
    me = bpy.data.meshes.new('_t'); tmp.to_mesh(me); tmp.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)

def T(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    return Matrix.LocRotScale(Vector(loc), __import__('mathutils').Euler([D2R(a) for a in rot], 'XYZ'), Vector(scale))

def box(size, bevel=0., segs=2):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=Vector(size), verts=b.verts)
    if bevel > 0: bmesh.ops.bevel(b, geom=b.edges[:], offset=bevel, offset_type='OFFSET', segments=segs, profile=.5, affect='EDGES', clamp_overlap=True)
    return b

def cyl(r, h, n=24, r2=None, caps=True):  # axis Z, centred
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=caps, cap_tris=False, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    return b

def sphere(r, u=16, v=10):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r); return b

def revolve(prof, n, closed=False, cap_bottom=False, cap_top=False):  # prof: [(radius, z)], around Z
    b = bmesh.new(); rings = []
    for k in range(n):
        a = 2 * math.pi * k / n; ca, sa = math.cos(a), math.sin(a)
        rings.append([b.verts.new((r * ca, r * sa, z)) for r, z in prof])
    m = len(prof)
    for k in range(n):
        A, B = rings[k], rings[(k + 1) % n]
        for i in range(m if closed else m - 1):
            j = (i + 1) % m
            b.faces.new((A[i], B[i], B[j], A[j]))
    if cap_bottom: b.faces.new([rings[k][0] for k in range(n)][::-1])
    if cap_top: b.faces.new([rings[k][-1] for k in range(n)])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return b

def torus(R, r, n=32, m=8):
    return revolve([(R + r * math.cos(2 * math.pi * i / m), r * math.sin(2 * math.pi * i / m)) for i in range(m)], n, closed=True)

def catmull(pts, k=6):
    P = [Vector(p) for p in pts]; out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for s in range(k):
            t = s / k
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-1]); return out

def tube(pts, r, n=10, smooth=6, caps=True):  # a round tube swept along a path (parallel-transported frames)
    P = catmull(pts, smooth) if smooth > 1 else [Vector(p) for p in pts]
    b = bmesh.new(); rings = []
    t0 = (P[1] - P[0]).normalized(); ref = Vector((0, 0, 1)) if abs(t0.z) < .9 else Vector((1, 0, 0))
    u = t0.cross(ref).normalized()
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        u = (u - t * u.dot(t)).normalized(); v = t.cross(u)
        rings.append([b.verts.new(p + (u * math.cos(2 * math.pi * k / n) + v * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    for i in range(len(rings) - 1):
        for k in range(n):
            b.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))
    if caps: b.faces.new(rings[0][::-1]); b.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    return b

def chaikin(pts, it=2):
    for _ in range(it):
        q = []
        for i in range(len(pts)):
            a, c = Vector(pts[i]), Vector(pts[(i + 1) % len(pts)])
            q += [a * .75 + c * .25, a * .25 + c * .75]
        pts = q
    return pts

# ---------------------------------------------------------------- key dimensions (Blender space: -Y forward, Z up)
WHEEL_R, WHEEL_W, TRACK = .27, .20, .50                    # tyre radius/width, hub x
AXLE_F, AXLE_R = -.78, 1.0                                 # axle y: front, rear
EXT = .30                                                  # extra rear length for the bigger drinks and snack station
HUB_Z = WHEEL_R

# ---------------------------------------------------------------- body shell: side profile extruded across the width, rounded edges
# (y, z) outline in Blender space; the rounded edges are bevelled inward, so these are the finished surfaces
prof = [(1.18 + EXT, .32), (1.19 + EXT, .50), (1.19 + EXT, .76), (1.15 + EXT, .82), (.56, .82), (.53, .79), (.52, .66), (.49, .64), (-.10, .64), (-.16, .62),
        (-.18, .56), (-.19, .48), (-.22, .44), (-.52, .44), (-.55, .48), (-.57, .72), (-.58, .89), (-.62, .96), (-.70, .98), (-.82, .95),
        (-.97, .89), (-1.09, .79), (-1.16, .68), (-1.185, .56), (-1.18, .40), (-1.15, .32)]
prof = [Vector((p[0], p[1])) for p in prof]
dense = []  # extra points along the straight runs keep them flat when the corners are rounded
for i in range(len(prof)):
    a, c = prof[i], prof[(i + 1) % len(prof)]; n = max(1, int((c - a).length / .08))
    dense += [a.lerp(c, k / n) for k in range(n)]
dense = chaikin(dense, 2)
bm = bmesh.new()
cap = bm.faces.new([bm.verts.new((-.56, p.x, p.y)) for p in dense])
if cap.normal.x > 0: cap.normal_flip()
ext = bmesh.ops.extrude_face_region(bm, geom=[cap])
bmesh.ops.translate(bm, vec=(1.12, 0, 0), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
rim = [e for e in bm.edges if any(len(f.verts) > 4 for f in e.link_faces)]
bmesh.ops.bevel(bm, geom=rim, offset=.04, offset_type='OFFSET', segments=3, profile=.5, affect='EDGES', clamp_overlap=True)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
me = bpy.data.meshes.new('body'); bm.to_mesh(me); bm.free(); me.materials.append(PAINT)
body = new_obj('body', me)
# wheel wells: cut only at the sides, so the footwell floor runs on between the front wheels (the cut faces turn black)
cb = bmesh.new()
for sx in (1, -1):
    for ay in (AXLE_F, AXLE_R):
        merge(cb, cyl(.335, .42, 40), T((sx * .57, ay, HUB_Z), (0, 90, 0)), 0)
cme = bpy.data.meshes.new('cutter'); cb.to_mesh(cme); cb.free(); cme.materials.append(PLASTIC)
cutter = new_obj('cutter', cme)
mod = body.modifiers.new('wells', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'; mod.object = cutter; mod.material_mode = 'TRANSFER'
dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(body.evaluated_get(dg))
body.modifiers.clear(); old = body.data; body.data = me2; me2.name = 'body'; bpy.data.meshes.remove(old)
bpy.data.objects.remove(cutter); bpy.data.meshes.remove(cme)
shade(body.data, 35)

bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
def hit(o, d):
    r = bvh.ray_cast(Vector(o), Vector(d).normalized())
    return r[0], r[1]
def zat(x, y): return hit((x, y, 5), (0, 0, -1))[0].z
FLOOR = zat(0, -.36); POD = zat(0, .12); DECK = zat(0, .85); COWL = zat(0, -.68)
SEAT_TOP = .80
print('surfaces: floor %.3f pod %.3f deck %.3f cowl %.3f' % (FLOOR, POD, DECK, COWL))

# ---------------------------------------------------------------- chassis, bumpers, floor mat, lights
bm = bmesh.new()
merge(bm, box((.86, 2.1, .1), .02), T((0, .1, .25)), 0)                               # frame rails / skid plate
for y in (AXLE_F, AXLE_R): merge(bm, cyl(.035, 2 * TRACK - .12, 12), T((0, y, HUB_Z), (0, 90, 0)), 0)   # axles
for sx in (1, -1):  # black rocker trim along the sides, between the wheels
    merge(bm, box((.03, .96, .06), .012, 2), T((sx * .555, .11, .37)), 0)
finish('chassis', bm, [PLASTIC])

for name, y0, sgn in (('bumper_front', -1.17, -1), ('bumper_rear', 1.18 + EXT, 1)):
    bm = bmesh.new()
    pts = [(-.56, y0 - sgn * .1, .42), (-.52, y0, .42), (-.3, y0 + sgn * .02, .42), (.3, y0 + sgn * .02, .42), (.52, y0, .42), (.56, y0 - sgn * .1, .42)]
    merge(bm, tube([(x, y, 0) for x, y, _ in pts], .045, 12), T((0, 0, .42), scale=(1, 1, 1.3)), 0)
    merge(bm, tube([(-.4, y0, 0), (.4, y0, 0)], .012, 8, smooth=1), T((0, sgn * .055, .43)), 1)  # chrome strip
    finish(name, bm, [RUBBER, CHROME])

bm = bmesh.new()
merge(bm, box((.92, .3, .012), .004, 1), T((0, -.345, FLOOR + .006)), 0)
for k in range(7): merge(bm, box((.86, .014, .008)), T((0, -.47 + k * .041, FLOOR + .014)), 0)
finish('floor_mat', bm, [MAT_RUB])

bm = bmesh.new()
for x in (.33, -.33):  # wide oval lamps, angled with the nose
    p, n = hit((x, -3, .70), (0, 1, 0)); q = n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    M = Matrix.Translation(p) @ q @ T(rot=(0, 0, 8 if x > 0 else -8), scale=(1.7, 1, 1))
    merge(bm, torus(.06, .012, 32, 8), M @ T((0, 0, .004)), 0)                  # chrome bezel
    merge(bm, sphere(.055, 28, 8), M @ T((0, 0, -.002), scale=(1, 1, .35)), 1)    # domed lens
finish('headlights', bm, [CHROME, LENS])
bm = bmesh.new()
for x in (.42, -.42):
    p, n = hit((x, 3, .62), (0, -1, 0))
    merge(bm, box((.12, .02, .06), .008, 1), T((p.x, p.y + .006, p.z)), 0)
finish('taillights', bm, [TAIL])

# ---------------------------------------------------------------- seat (tan vinyl bench, split padded backrest), hip rails
bm = bmesh.new()
cush = box((1.06, .50, SEAT_TOP - POD), .045, 3)
for v in cush.verts:  # a little padding crown on the top
    if v.co.z > 0: v.co.z += .012 * max(0, 1 - (v.co.x / .53) ** 2) * max(0, 1 - (v.co.y / .25) ** 2)
merge(bm, cush, T((0, .12, (POD + SEAT_TOP) / 2)), 0)
merge(bm, tube([(-.5, -.13, SEAT_TOP - .045), (.5, -.13, SEAT_TOP - .045)], .009, 8, smooth=1), None, 1)   # front welt
finish('seat_cushion', bm, [VINYL, PIPING])
bm = bmesh.new()
for x in (.27, -.27):
    pad = box((.50, .11, .46), .045, 3)
    for v in pad.verts:
        if v.co.y < 0: v.co.y -= .015 * max(0, 1 - (v.co.x / .25) ** 2) * max(0, 1 - (v.co.z / .23) ** 2)
    merge(bm, pad, T((x, .46, SEAT_TOP + .29), (-12, 0, 0)), 0)
merge(bm, box((1.08, .06, .5), .02), T((0, .53, SEAT_TOP + .27), (-12, 0, 0)), 1)   # back panel
finish('seat_back', bm, [VINYL, PAINT])
bm = bmesh.new()
for sx in (1, -1):
    merge(bm, tube([(sx * .55, .34, POD + .02), (sx * .58, .26, SEAT_TOP + .17), (sx * .58, .02, SEAT_TOP + .19), (sx * .56, -.08, SEAT_TOP + .05)], .016, 10), None, 0)
finish('hip_rails', bm, [CHROME])

# ---------------------------------------------------------------- roof on struts, tinted windscreen
ROOF_Z = 2.0                                    # roof top; underside about 1.95 so Daisy's head clears it
bm = bmesh.new(); rf = box((1.26, 2.23, .05), .025, 2)
bmesh.ops.subdivide_edges(rf, edges=[e for e in rf.edges if abs((e.verts[0].co - e.verts[1].co).x) > .5], cuts=6, use_grid_fill=True)
for v in rf.verts: v.co.z += .03 * (1 - (v.co.x / .63) ** 2)   # crowned
merge(bm, rf, T((0, .055, ROOF_Z - .055)), 0)
merge(bm, box((1.2, 2.17, .02), .01, 1), T((0, .055, ROOF_Z - .085)), 1)        # dark underside liner
finish('roof', bm, [PAINT, PLASTIC], angle=50)
FS0, FS1 = Vector((0, -.62, COWL - .02)), Vector((0, -.99, ROOF_Z - .07))    # front strut line (x set per side)
RS0, RS1 = Vector((0, .53, DECK - .01)), Vector((0, 1.05, ROOF_Z - .07))
bm = bmesh.new()
for sx in (1, -1):
    merge(bm, tube([FS0 + Vector((sx * .55, 0, 0)), FS1 + Vector((sx * .57, 0, 0))], .022, 12, smooth=1), None, 0)
    merge(bm, tube([RS0 + Vector((sx * .55, 0, 0)), RS1 + Vector((sx * .57, 0, 0))], .022, 12, smooth=1), None, 0)
    for p in (FS1 + Vector((sx * .57, 0, .01)), RS1 + Vector((sx * .57, 0, .01))): merge(bm, box((.07, .1, .025), .006, 1), T(p), 0)
merge(bm, tube([RS0.lerp(RS1, .55) + Vector((-.56, 0, 0)), RS0.lerp(RS1, .55) + Vector((.56, 0, 0))], .016, 10, smooth=1), None, 0)  # rear crossbar
finish('roof_struts', bm, [STRUT])
bm = bmesh.new(); gl = []
for i in range(9):  # gently curved glass between the front struts
    x = -.52 + 1.04 * i / 8; bow = -.035 * (1 - (x / .52) ** 2)
    gl.append([bm.verts.new(FS0.lerp(FS1, t) + Vector((x, bow, 0))) for t in (.07, .97)])
for i in range(8): bm.faces.new((gl[i][0], gl[i + 1][0], gl[i + 1][1], gl[i][1]))
finish('windscreen', bm, [GLASS], angle=60)
bm = bmesh.new()
edge = [FS0.lerp(FS1, .07) + Vector((-.52, 0, 0))] + [FS0.lerp(FS1, .07) + Vector((x, -.035 * (1 - (x / .52) ** 2), 0)) for x in np.linspace(-.52, .52, 9)]
merge(bm, tube([p for p in edge[1:]], .011, 8, smooth=3, caps=True), None, 0)
merge(bm, tube([FS0.lerp(FS1, .97) + Vector((x, -.035 * (1 - (x / .52) ** 2), 0)) for x in np.linspace(-.52, .52, 9)], .011, 8, smooth=3), None, 0)
finish('windscreen_seal', bm, [RUBBER])

# ---------------------------------------------------------------- dash, steering, pedals
bm = bmesh.new()
merge(bm, box((1.06, .16, .14), .03, 2), T((0, -.6, COWL - .06), (-20, 0, 0)), 0)
for x in (-.1, -.22): merge(bm, cyl(.038, .02, 20), T((x, -.6, COWL + .015), (-20, 0, 0)), 1)   # cup holders
merge(bm, cyl(.045, .012, 24), T((.3, -.535, COWL - .07), (70, 0, 0)), 2)                      # gauge bezel
merge(bm, cyl(.036, .014, 24), T((.3, -.532, COWL - .07), (70, 0, 0)), 3)                      # gauge face
finish('dash', bm, [PLASTIC, RUBBER, CHROME, PIPING])
AX = Vector((0, .57, .82)).normalized()                     # steering column axis, toward the driver
HUB = Vector((.30, -.40, 1.15))
bm = bmesh.new(); merge(bm, tube([HUB - AX * .55, HUB - AX * .04], .022, 12, smooth=1), None, 0)
finish('steering_column', bm, [PLASTIC])
bm = bmesh.new()
merge(bm, torus(.17, .017, 40, 10), None, 0)
for a in (90, 210, 330):
    merge(bm, box((.15, .03, .014), .006, 1), T((math.cos(D2R(a)) * .1, math.sin(D2R(a)) * .1, -.01), (0, 0, a)), 0)
merge(bm, cyl(.055, .04, 24, r2=.048), T((0, 0, -.01)), 0)
merge(bm, cyl(.03, .006, 20), T((0, 0, .013)), 1)
sw = finish('steering_wheel', bm, [PLASTIC, CHROME], loc=HUB)
sw.rotation_euler = AX.to_track_quat('Z', 'Y').to_euler()     # local Z = column axis (spin about it to steer)
bm = bmesh.new()
for x, w in ((.38, .07), (.22, .11)):
    merge(bm, box((w, .03, .1), .008, 1), T((x, -.52, FLOOR + .1), (-35, 0, 0)), 0)
    merge(bm, tube([(x, -.5, FLOOR + .02), (x, -.53, FLOOR + .07)], .008, 6, smooth=1), None, 1)
finish('pedals', bm, [RUBBER, CHROME])

# ---------------------------------------------------------------- wheels: rubber tyre with tread blocks, alloy rim, origin at the hub
def wheel_mesh(name):
    bm = bmesh.new()
    half = WHEEL_W / 2
    tp = [(.16, -half + .012), (.19, -half), (.235, -half - .004), (.258, -half + .012), (.27, -half + .035)]
    tp += [(.27 if i % 2 == 0 else .262, -half + .035 + i * (WHEEL_W - .07) / 6) for i in range(1, 6)]
    tp += [(.27, half - .035), (.258, half - .012), (.235, half + .004), (.19, half), (.16, half - .012)]
    tyre = revolve([(r, z) for r, z in tp], 54, closed=True)
    for v in tyre.verts:  # tread lugs: every third step around the tyre is cut in a little
        r = math.hypot(v.co.x, v.co.y)
        if r > .265 and (round(math.atan2(v.co.y, v.co.x) / (2 * math.pi / 54)) % 3 == 0): s = (r - .009) / r; v.co.x *= s; v.co.y *= s
    merge(bm, tyre, T(rot=(0, 90, 0)), 0)
    rim = revolve([(.162, -.08), (.168, -.084), (.168, -.07), (.158, -.06), (.158, .05), (.168, .06), (.168, .074), (.15, .08), (.06, .066), (.06, .04)], 48)
    merge(bm, rim, T(rot=(0, 90, 0)), 1)
    for k in range(6):  # spokes on the outer face
        a = k * 60
        merge(bm, box((.095, .032, .018), .007, 1), T((.07, 0, 0), (a, 0, 0)) @ T((0, .105, 0), (0, 0, 90)) @ T(rot=(0, 90, 0)), 1)
    merge(bm, cyl(.05, .03, 24, r2=.04), T((.075, 0, 0), (0, 90, 0)), 2)    # centre cap
    for k in range(4): a = D2R(45 + k * 90); merge(bm, cyl(.009, .02, 8), T((.088, math.cos(a) * .033, math.sin(a) * .033), (0, 90, 0)), 2)
    return bm
WHEELS = {}
for name, x, y in (('wheel_fl', TRACK, AXLE_F), ('wheel_fr', -TRACK, AXLE_F), ('wheel_rl', TRACK, AXLE_R), ('wheel_rr', -TRACK, AXLE_R)):
    bm = wheel_mesh(name)
    if x < 0: bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, 'Z'))  # outer face outward
    WHEELS[name] = finish(name, bm, [RUBBER, ALLOY, CHROME], angle=50, loc=(x, y, HUB_Z))

# ---------------------------------------------------------------- the drinks station on the rear deck (replaces the bag rack)
TOP = DECK + .20                       # top of the cooler lid
bm = bmesh.new()
merge(bm, box((.98, .58 + EXT, .15), .03, 2), T((0, .88 + EXT / 2, DECK + .075)), 0)
merge(bm, box((1.0, .6 + EXT, .05), .02, 2), T((0, .88 + EXT / 2, TOP - .025)), 1)                         # blue lid
for sx in (1, -1): merge(bm, tube([(sx * .49, .88, DECK + .1), (sx * .53, .9, DECK + .1), (sx * .53, 1.16, DECK + .1), (sx * .49, 1.18, DECK + .1)], .012, 8, smooth=3), None, 2)
merge(bm, box((.08, .02, .05), .005, 1), T((0, 1.18 + EXT, TOP - .04)), 2)                        # latch
finish('cooler', bm, [COOL_W, COOL_B, CHROME])
bm = bmesh.new()
BIN = dict(x=0., y=.95, w=.56, d=.34, h=.20)
for w, d, x, y in ((BIN['w'], .025, 0, BIN['y'] - BIN['d'] / 2), (BIN['w'], .025, 0, BIN['y'] + BIN['d'] / 2), (.025, BIN['d'], -BIN['w'] / 2, BIN['y']), (.025, BIN['d'], BIN['w'] / 2, BIN['y'])):
    merge(bm, box((w, d, BIN['h']), .008, 1), T((x, y, TOP + BIN['h'] / 2)), 0)
merge(bm, box((BIN['w'], BIN['d'], .02)), T((0, BIN['y'], TOP + .01)), 0)
for x, y, rz, mi in ((.17, .84, 14, 1), (.2, .98, -10, 2)):  # cans leaning in the ice
    merge(bm, cyl(.033, .12, 20), T((x, y, TOP + .14), (rz, 0, 0)), mi)
finish('ice_bin', bm, [COOL_B, CAN_G, CAN_Y])
bm = bmesh.new()
for i in range(66):
    x = -.24 + (i % 11) * .048 + random.uniform(-.006, .006); y = BIN['y'] - .14 + (i // 11) * .056 + random.uniform(-.006, .006)
    if x > .12 and y < 1.02: continue  # room for the cans
    merge(bm, box((.042, .042, .042), .008, 1), T((x, y, TOP + .14 + random.uniform(0, .04)), (random.uniform(0, 90), random.uniform(0, 90), random.uniform(0, 90))), 0)
finish('ice', bm, [ICE], angle=30)
bm = bmesh.new()   # ice scoop: an open half-cylinder with a handle
sc = cyl(.04, .12, 16, caps=False); bmesh.ops.delete(sc, geom=[v for v in sc.verts if v.co.y > .001], context='VERTS')
merge(bm, sc, T((0, 0, 0), (90, 0, 90)), 0); merge(bm, cyl(.012, .08, 10), T((-.1, 0, 0), (0, 90, 0)), 0)
scoop = finish('ice_scoop', bm, [ALLOY]); scoop.location = (-.13, .86, TOP + .2); scoop.rotation_euler = (D2R(-20), 0, D2R(-25))
bm = bmesh.new()   # a nested stack of clear cups
merge(bm, cyl(.05, .22, 28, r2=.037, caps=False), T((0, .69, TOP + .11), (180, 0, 0)), 0)
for k in range(5): merge(bm, torus(.049 - k * .0006, .0035, 28, 6), T((0, .69, TOP + .22 - k * .045)), 0)
merge(bm, cyl(.037, .002, 28), T((0, .69, TOP + .001)), 0)
finish('cup_stack', bm, [CUP])
bm = bmesh.new()   # bottle slots: a cedar rack with three round holes
rack = box((.2, .27, .1), .01, 1); merge(bm, rack, T((.395, 1.0, TOP + .05)), 0)
rme = bpy.data.meshes.new('rack'); bm.to_mesh(rme); bm.free(); rme.materials.append(CEDAR)
rack_o = new_obj('bottle_slots', rme)
hb = bmesh.new()
for x in (.345, .445):
    for y in (.92, 1.0, 1.08): merge(hb, cyl(.039, .3, 24), T((x, y, TOP + .1)), 0)
hme = bpy.data.meshes.new('holes'); hb.to_mesh(hme); hb.free(); holes = new_obj('holes', hme)
mod = rack_o.modifiers.new('holes', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'; mod.object = holes
dg = bpy.context.evaluated_depsgraph_get(); rme2 = bpy.data.meshes.new_from_object(rack_o.evaluated_get(dg))
rack_o.modifiers.clear(); rack_o.data = rme2; rme2.name = 'bottle_slots'; bpy.data.meshes.remove(rme)
bpy.data.objects.remove(holes); bpy.data.meshes.remove(hme); shade(rack_o.data, 30)
BOTTLE = [(0, 0), (.034, 0), (.036, .012), (.036, .17), (.03, .2), (.012, .245), (.012, .29), (.015, .3)]
for i, (x, y, m) in enumerate(((.345, .92, BOT_CLEAR), (.345, 1.0, BOT_PLUM), (.345, 1.08, BOT_AMBER),
                               (.445, .92, BOT_GREEN), (.445, 1.0, BOT_CLEAR), (.445, 1.08, BOT_ROSE))):
    bm = bmesh.new()
    merge(bm, revolve(BOTTLE, 20, cap_bottom=True), None, 0)
    merge(bm, cyl(.0155, .02, 16), T((0, 0, .3)), 1)
    finish('bottle_%d' % (i + 1), bm, [m, CAP], loc=(x, y, TOP + .012))
bm = bmesh.new()   # garnish tray: lime wedges and a lemon wheel
merge(bm, box((.18, .13, .03), .006, 1), T((0, 0, .015)), 0)
for k in range(3):
    w = sphere(.032, 12, 8); bmesh.ops.delete(w, geom=[v for v in w.verts if v.co.z < -.001], context='VERTS')
    merge(bm, w, T((-.05 + k * .05, .02, .03), (90, 0, k * 30), (1, .45, .5)), 1)
merge(bm, cyl(.03, .008, 20), T((.04, -.035, .036), (8, 0, 0)), 2)
finish('garnish_tray', bm, [PLASTIC, LIME, LEMON], loc=(.37, .75, TOP))
bm = bmesh.new()   # cedar cigar box (lid is its own object, hinged at the back edge)
merge(bm, box((.2, .14, .05), .004, 1), T((0, 0, .025)), 0)
merge(bm, box((.18, .12, .005)), T((0, 0, .046)), 1)
finish('cigar_box', bm, [CEDAR, TOBACCO], loc=(-.38, .86, TOP))
bm = bmesh.new()
merge(bm, box((.2, .14, .012), .003, 1), T((0, -.07, .006)), 0)
merge(bm, box((.1, .05, .002)), T((0, -.07, -.001)), 1)
lid = finish('cigar_box_lid', bm, [CEDAR, GOLD], loc=(-.38, .93, TOP + .05)); lid.rotation_euler = (D2R(-110), 0, 0)
for k in range(3):
    bm = bmesh.new()
    merge(bm, cyl(.011, .14, 14), T(rot=(90, 0, 0)), 0)
    merge(bm, cyl(.0115, .015, 14), T((0, .04, 0), (90, 0, 0)), 1)
    finish('cigar_%d' % (k + 1), bm, [TOBACCO, GOLD], loc=(-.38 + (k - 1) * .03, .86, TOP + .06))
bm = bmesh.new()
merge(bm, box((.06, .028, .014), .004, 1), None, 0); merge(bm, box((.014, .028, .015), .002, 1), T((.035, 0, 0)), 1)
finish('lighter', bm, [LIGHTER, CHROME], loc=(-.38, 1.0, TOP + .008))

# ---------------------------------------------------------------- snacks and more drinks on the rear extension
bm = bmesh.new()   # a wicker snack basket
BX, BY, BW, BD, BH = -.22, 1.31, .46, .24, .1
for w, d, x, y in ((BW, .016, 0, -BD / 2), (BW, .016, 0, BD / 2), (.016, BD, -BW / 2, 0), (.016, BD, BW / 2, 0)):
    merge(bm, box((w, d, BH), .005, 1), T((x, y, BH / 2)), 0)
merge(bm, box((BW, BD, .015)), T((0, 0, .008)), 0)
merge(bm, tube([(-BW / 2 + .02, 0, BH), (-.1, 0, BH + .12), (.1, 0, BH + .12), (BW / 2 - .02, 0, BH)], .008, 8), None, 0)   # handle
finish('snack_basket', bm, [WICKER], loc=(BX, BY, TOP))
bm = bmesh.new()   # chip bags: puffy pillows with crimped seams, leaning in the basket
for k in range(5):
    bag = box((.11, .045, .15), .01, 1)
    bmesh.ops.subdivide_edges(bag, edges=bag.edges[:], cuts=3, use_grid_fill=True)
    for v in bag.verts:  # puff the middle, flatten the crimped top and bottom
        f = max(0, 1 - (v.co.z / .075) ** 2) * max(0, 1 - (v.co.x / .055) ** 2)
        v.co.y *= .35 + .9 * f
    merge(bm, bag, T((-.17 + k * .085, .02 * (k % 2), .085), (random.uniform(-14, 6), random.uniform(-8, 8), random.uniform(-6, 6))), k)
    merge(bm, box((.112, .006, .014)), T((-.17 + k * .085, .02 * (k % 2), .158)), k)
finish('chip_bags', bm, SNACK, angle=60, loc=(BX, BY, TOP + .01))
bm = bmesh.new()   # candy bars lying across the front of the basket
for k in range(6):
    merge(bm, box((.13, .035, .014), .003, 1), T((-.15 + (k % 3) * .14, -.085 + (k // 3) * .038, .02 + (k // 3) * .004), (0, 0, random.uniform(-6, 6))), k % 5)
finish('candy_bars', bm, SNACK, loc=(BX, BY, TOP))
bm = bmesh.new()   # a six-pack of cans in a cardboard carrier
for k in range(6):
    merge(bm, cyl(.033, .122, 18), T((-.035 + (k % 2) * .07, -.07 + (k // 2) * .07, .061)), k % 3)
merge(bm, box((.15, .22, .05), .004, 1), T((0, 0, .025)), 3)
merge(bm, box((.008, .22, .17), .003, 1), T((0, 0, .085)), 3)
finish('six_pack', bm, CANS + [CEDAR], loc=(.28, 1.31, TOP))

# ---------------------------------------------------------------- GPS: a dash-mounted screen showing the hole and the yardage
def gps_image():
    W, H = 512, 352
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.zeros((H, W, 3), np.float32); img[:] = (.16, .33, .14)                     # rough
    def blend(cov, col):
        cov = np.clip(cov, 0, 1)[..., None]; img[:] = img * (1 - cov) + np.array(col, np.float32) * cov
    def seg_d(ax, ay, bx, by):  # distance to a segment
        dx, dy = bx - ax, by - ay; t = np.clip(((xx - ax) * dx + (yy - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        return np.hypot(xx - ax - t * dx, yy - ay - t * dy)
    # a dogleg fairway from the tee (bottom) to the green (top right)
    fw = np.minimum(seg_d(200, 330, 190, 170), seg_d(190, 170, 330, 95))
    blend(np.clip(36 - fw, 0, 1), (.33, .6, .22))
    for k in range(9): blend(np.clip(36 - fw, 0, 1) * ((((xx + yy * .3) // 18) % 2) == 0) * .25, (.45, .72, .3))   # mowing stripes
    blend(np.clip(26 - np.hypot(xx - 345, yy - 88), 0, 1), (.5, .82, .38))                                       # green
    blend(np.clip(16 - np.hypot((xx - 300) / 1.4, yy - 130), 0, 1), (.93, .86, .62))                               # bunker
    blend(np.clip(40 - np.hypot((xx - 110) / 1.3, yy - 150), 0, 1), (.2, .45, .75))                                # pond
    blend(np.clip(10 - np.hypot(xx - 200, yy - 318), 0, 1), (.4, .7, .3))                                         # tee box
    for k in range(14):  # dotted shot line from the cart to the pin
        t = k / 13; px, py = 200 + (345 - 200) * t, 300 + (88 - 300) * t; blend(np.clip(4 - np.hypot(xx - px, yy - py), 0, 1), (1, 1, 1))
    blend((np.abs(xx - 347) < 2) * (yy > 60) * (yy < 90), (1, 1, 1)); blend((xx > 347) * (xx < 365) * (yy > 60) * (yy < 70), (.95, .2, .25))   # flag
    tri = (yy > 288) * (yy < 312) * (np.abs(xx - 200) < (yy - 288) * .5); blend(tri, (.98, .8, .1))                 # the cart
    blend((yy < 44), (.05, .07, .09)); blend((yy > 44) * (yy < 47), (.98, .8, .1))                                  # header bar
    FONT = {'H': '10001100011111110001100011000110001', 'O': '01110100011000110001100011000101110', 'L': '10000100001000010000100001000011111',
            'E': '11111100001111010000100001000011111', 'P': '11110100011111010000100001000010000', 'A': '01110100011000111111100011000110001',
            'R': '11110100011111010100100101000110001', 'Y': '10001100010101000100001000010000100', 'D': '11110100011000110001100011000111110',
            '1': '00100011000010000100001000010001110', '2': '01110100010000100110010001000011111', '4': '00010001100101011111000100001000010',
            '5': '11111100001111000001000011000101110', ' ': '0' * 35}
    def text(s, x, y, px, col):
        for ch in s:
            bits = FONT[ch]
            for i, b in enumerate(bits):
                if b == '1':
                    cx, cy = x + (i % 5) * px, y + (i // 5) * px; blend((xx >= cx) * (xx < cx + px - 1) * (yy >= cy) * (yy < cy + px - 1), col)
            x += 6 * px
    text('HOLE 4', 14, 9, 4, (1, 1, 1)); text('PAR 4', 300, 9, 4, (.98, .8, .1))
    blend((xx > 395) * (xx < 505) * (yy > 280) * (yy < 342), (.05, .07, .09)); text('152', 405, 290, 5, (1, 1, 1)); text('YD', 465, 322, 2, (.98, .8, .1))
    rgba = np.concatenate([np.clip(img, 0, 1)[::-1], np.ones((H, W, 1), np.float32)], 2)
    im = bpy.data.images.new('gps_screen', W, H, alpha=False)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = os.path.join(TMP, 'gps_screen.png'); im.file_format = 'PNG'; im.save()
    return im
GPS_IMG = gps_image()
GPS_SCREEN = mat('gps_screen', 0xffffff, rough=.15, image=GPS_IMG)
gnodes = GPS_SCREEN.node_tree
gnodes.links.new(gnodes.nodes['Image Texture'].outputs['Color'], gnodes.nodes['Principled BSDF'].inputs['Emission Color'])
gnodes.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .8
GW, GH = .25, .172
bm = bmesh.new()
merge(bm, box((GW + .03, .03, GH + .03), .01, 2), T((0, .0, 0)), 1)                     # housing
uv = bm.loops.layers.uv.new('UVMap')
merge(bm, tube([(0, .03, -GH / 2 - .01), (0, .07, -GH / 2 - .09)], .012, 8, smooth=1), None, 1)   # mounting stalk
merge(bm, box((.07, .05, .02), .006, 1), T((0, .075, -GH / 2 - .1)), 1)
gps = finish('gps_unit', bm, [GPS_SCREEN, SCREEN_FRAME], angle=40)
me = gps.data; uvl = me.uv_layers.active
for poly in me.polygons:  # the face pointing at the seats shows the map
    if poly.normal.y > .9 and poly.center.y > .01 and abs(poly.center.z) < GH / 2:
        poly.material_index = 0
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; uvl.data[li].uv = (.5 + v.x / (GW + .03), .5 + v.z / (GH + .03))
gps.location = (0, -.56, COWL + .18); gps.rotation_euler = (D2R(-22), 0, 0)

# ---------------------------------------------------------------- "Daisy's Drinks": hand-lettered sign, painted procedurally (brush strokes)
SW, SH = 1024, 224
def sign_image():
    H, W = SH, SW
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rnd = np.random.RandomState(3)
    # painted board: warm cream with faint brush streaks
    streak = (np.sin(yy * .35 + np.sin(xx * .013) * 3) * .5 + .5) * .03 + rnd.rand(H, W) * .015
    img = np.zeros((H, W, 3), np.float32); img[:] = (.97, .93, .82); img -= streak[..., None]
    def blend(cov, col):
        cov = np.clip(cov, 0, 1)[..., None]; img[:] = img * (1 - cov) + np.array(col, np.float32) * cov
    def rr_mask(inset, rad):  # rounded rectangle, anti-aliased
        dx = np.maximum(np.abs(xx - W / 2) - (W / 2 - inset - rad), 0); dy = np.maximum(np.abs(yy - H / 2) - (H / 2 - inset - rad), 0)
        return np.hypot(dx, dy) - rad
    d = rr_mask(12, 26); blend(np.clip(1.5 - np.abs(d + 3), 0, 1), (.86, .25, .45))   # pink painted border
    d2 = rr_mask(22, 18); blend(np.clip(1 - np.abs(d2) * .9, 0, 1) * .6, (.98, .7, .78))
    def brush(cov, pts, w0, w1, ang=40):  # flat brush: width follows the stroke direction; tapered ends
        P = catmull([(x, y, 0) for x, y in pts], 10)
        P = [(p.x, p.y) for p in P]
        seg = []
        for i in range(len(P) - 1):
            (x0, y0), (x1, y1) = P[i], P[i + 1]; n = max(1, int(math.hypot(x1 - x0, y1 - y0) / .7))
            th = math.atan2(y1 - y0, x1 - x0)
            for k in range(n): seg.append((x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, th))
        L = len(seg)
        for i, (x, y, th) in enumerate(seg):
            u = i / max(1, L - 1); taper = min(1, u / .12, (1 - u) / .16) ** .6
            r = (w0 + (w1 - w0) * abs(math.sin(th - math.radians(ang)))) * (.35 + .65 * taper)
            x0, x1, y0, y1 = int(max(0, x - r - 2)), int(min(W, x + r + 3)), int(max(0, y - r - 2)), int(min(H, y + r + 3))
            if x0 >= x1 or y0 >= y1: continue
            dd = np.hypot(xx[y0:y1, x0:x1] - x, yy[y0:y1, x0:x1] - y)
            np.maximum(cov[y0:y1, x0:x1], np.clip(r - dd + .5, 0, 1), out=cov[y0:y1, x0:x1])
    # glyphs as brush strokes in em units (baseline 0, x-height .5, cap 1); each: (advance, [strokes])
    G = {
        'D': (.78, [[(.12, .96), (.1, .5), (.06, .02)], [(-.06, .82), (.2, .98), (.55, .95), (.74, .62), (.62, .2), (.3, .02), (.02, .04)]]),
        'a': (.56, [[(.42, .4), (.24, .5), (.06, .32), (.1, .06), (.3, .1), (.43, .42)], [(.43, .46), (.4, .1), (.45, .0), (.56, .06)]]),
        'i': (.27, [[(.1, .46), (.07, .1), (.13, .0), (.24, .06)], [(.13, .7), (.135, .68)]]),
        's': (.44, [[(.4, .42), (.24, .5), (.1, .4), (.3, .24), (.37, .1), (.2, .0), (.02, .06)]]),
        'y': (.52, [[(.04, .46), (.06, .2), (.2, .05), (.37, .18), (.41, .48)], [(.41, .48), (.39, -.2), (.26, -.42), (.08, -.36), (.18, -.12), (.5, .02)]]),
        "'": (.2, [[(.12, 1.0), (.09, .76)]]),
        'r': (.42, [[(.05, .47), (.05, .0)], [(.06, .3), (.16, .45), (.31, .5), (.4, .44)]]),
        'n': (.56, [[(.05, .47), (.04, .0)], [(.06, .3), (.2, .48), (.36, .45), (.41, .25), (.41, .05), (.54, .02)]]),
        'k': (.5, [[(.1, 1.0), (.05, .0)], [(.38, .5), (.08, .22)], [(.17, .3), (.33, .06), (.48, .02)]]),
        ' ': (.32, []),
    }
    text = "Daisy's Drinks"; EM = 112; base = 150; x = 70; slant = .22
    shadow = np.zeros((H, W), np.float32); fill = np.zeros((H, W), np.float32); shine = np.zeros((H, W), np.float32)
    for ch in text:
        adv, strokes = G[ch]; rot = rnd.uniform(-.05, .05); sc = 1 + rnd.uniform(-.04, .04); bj = rnd.uniform(-3, 3)
        for s in strokes:
            pts = []
            for gx, gy in s:
                gx, gy = gx * sc, gy * sc
                gx, gy = gx * math.cos(rot) - gy * math.sin(rot), gx * math.sin(rot) + gy * math.cos(rot)
                pts.append((x + (gx + gy * slant) * EM, base + bj - gy * EM))
            if len(pts) == 2 and math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) < 4: pts = [pts[0], (pts[0][0] + 1.5, pts[0][1] + 1.5)]
            brush(shadow, [(px + 5, py + 5) for px, py in pts], 6.5, 12.5)
            brush(fill, pts, 6, 12)
            brush(shine, [(px - 3, py - 3) for px, py in pts], .8, 2.2)
        x += adv * EM * sc
    brush(fill, [(410, 196), (560, 186), (760, 190), (830, 182)], 2, 4.5)        # swash under "Drinks"
    brush(shadow, [(415, 201), (565, 191), (765, 195), (835, 187)], 2.2, 5)
    blend(shadow * .85, (.12, .34, .36)); blend(fill, (.84, .1, .36)); blend(shine * fill * .55, (1, .8, .88))
    # a hand-painted daisy at the end
    cx, cy = 910, 104
    for k in range(13):
        a = k / 13 * 2 * math.pi + rnd.uniform(-.08, .08); L = 46 + rnd.uniform(-4, 4)
        px, py = cx + math.cos(a) * L * .55, cy + math.sin(a) * L * .55
        u = (xx - px) * math.cos(a) + (yy - py) * math.sin(a); v = -(xx - px) * math.sin(a) + (yy - py) * math.cos(a)
        e = np.sqrt((u / (L * .5)) ** 2 + (v / 9.5) ** 2)
        blend(np.clip((1 - e) * 14, 0, 1), (.99, .99, .97)); blend(np.clip(1 - np.abs(1 - e) * 16, 0, 1) * .5, (.55, .55, .6))
    dc = np.hypot(xx - cx, yy - cy); blend(np.clip(19 - dc, 0, 1), (.98, .76, .12)); blend(np.clip(1 - np.abs(dc - 18.5) * .8, 0, 1) * .6, (.8, .45, .05))
    for k in range(16):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0, 13); blend(np.clip(2.2 - np.hypot(xx - cx - math.cos(a) * r, yy - cy - math.sin(a) * r), 0, 1) * .7, (.75, .4, .05))
    stem = np.zeros((H, W), np.float32); brush(stem, [(905, 150), (898, 175), (888, 200)], 2, 3.5); blend(stem, (.25, .55, .22))
    leaf = np.zeros((H, W), np.float32); brush(leaf, [(898, 178), (872, 170), (858, 176)], 1.5, 6); blend(leaf, (.3, .62, .25))
    img = np.clip(img, 0, 1)
    rgba = np.concatenate([img[::-1], np.ones((H, W, 1), np.float32)], 2)   # Blender images start at the bottom row
    im = bpy.data.images.new('daisys_drinks_sign', W, H, alpha=False)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = os.path.join(TMP, 'daisys_drinks_sign.png'); im.file_format = 'PNG'; im.save()
    return im
SIGN_IMG = sign_image()
SIGN = mat('sign_lettering', 0xffffff, rough=.45, image=SIGN_IMG)
bm = bmesh.new()
SGW, SGH, SGY = .92, .20, 1.165 + EXT
merge(bm, box((SGW, .022, SGH), .004, 1), T((0, SGY, TOP + SGH / 2 + .005)), 1)
uv = bm.loops.layers.uv.new('UVMap')
for f in bm.faces:
    if f.normal.y > .9 and f.calc_center_median().y > SGY + .009:  # the rear-facing face carries the lettering
        f.material_index = 0
        for l in f.loops: l[uv].uv = ((SGW / 2 - l.vert.co.x) / SGW, (l.vert.co.z - TOP - .005) / SGH)
    else:
        for l in f.loops: l[uv].uv = (.02, .02)
finish('sign_daisys_drinks', bm, [SIGN, WOOD], angle=30)

# ---------------------------------------------------------------- hierarchy, stats, export
root = bpy.data.objects.new('golf_cart', None); COL.objects.link(root)
parts = [o for o in COL.objects if o is not root]
for o in parts: o.parent = root   # root sits at the origin, so world positions are unchanged
bpy.context.view_layer.update()
tris = 0
for o in parts:
    o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
lo = Vector((1e9,) * 3); hi = -lo
for o in parts:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c); lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
print('CART objects:', len(parts), 'triangles:', tris)
print('CART size (Blender x,y,z): %.3f x %.3f x %.3f   min %s max %s' % (*(hi - lo), tuple(round(v, 3) for v in lo), tuple(round(v, 3) for v in hi)))
print('CART names:', ' '.join(sorted(o.name for o in parts)))
os.makedirs(os.path.dirname(GLB), exist_ok=True)
for o in scene.objects: o.select_set(o is root or o in parts)
bpy.context.view_layer.objects.active = root
bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_image_format='AUTO', export_cameras=False, export_lights=False, export_extras=False)
print('CART exported', GLB, os.path.getsize(GLB), 'bytes')
if NORENDER: sys.exit(0)

# ---------------------------------------------------------------- renders: the cart on a mown fairway under soft sun
os.makedirs(RENDERS, exist_ok=True)
scene.render.engine = 'CYCLES'; cy = scene.cycles
cy.device = 'CPU'; cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015
cy.max_bounces = 6; cy.transparent_max_bounces = 16; cy.use_denoising = False
scene.render.threads_mode = 'AUTO'
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 1400, 934, int(os.environ.get('RES_PCT', '100'))
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = -.2
world = bpy.data.worlds.new('sky'); scene.world = world; world.use_nodes = True
wn = world.node_tree.nodes; sky = wn.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA'; sky.sun_disc = False
sky.sun_elevation = D2R(40); sky.altitude = 50; sky.air_density = 1.2; sky.dust_density = 1.5
world.node_tree.links.new(sky.outputs['Color'], wn['Background'].inputs['Color']); wn['Background'].inputs['Strength'].default_value = .22
sun_d = bpy.data.lights.new('sun', 'SUN'); sun_d.energy = 3.6; sun_d.angle = D2R(9); sun_d.color = (1, .95, .87)
sun = bpy.data.objects.new('sun', sun_d); scene.collection.objects.link(sun)
# ground: fine procedural turf, plus real grass blades around the cart
gm = bpy.data.materials.new('turf'); gm.use_nodes = True; nt = gm.node_tree; gb = nt.nodes['Principled BSDF']
tc = nt.nodes.new('ShaderNodeTexCoord'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 6; nz.inputs['Detail'].default_value = 8
nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = srgb(0x3d6b22); ramp.color_ramp.elements[1].color = srgb(0x5e8f2e)
nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], gb.inputs['Base Color']); gb.inputs['Roughness'].default_value = .9
bmp = nt.nodes.new('ShaderNodeBump'); nz2 = nt.nodes.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 400; bmp.inputs['Strength'].default_value = .4
nt.links.new(tc.outputs['Object'], nz2.inputs['Vector']); nt.links.new(nz2.outputs['Fac'], bmp.inputs['Height']); nt.links.new(bmp.outputs['Normal'], gb.inputs['Normal'])
hm = bpy.data.materials.new('grass_blades'); hm.use_nodes = True; ht = hm.node_tree; hb2 = ht.nodes['Principled BSDF']
hi_ = ht.nodes.new('ShaderNodeHairInfo'); hr = ht.nodes.new('ShaderNodeValToRGB')
hr.color_ramp.elements[0].color = srgb(0x35621c); hr.color_ramp.elements[1].color = srgb(0x77a83a)
ht.links.new(hi_.outputs['Random'], hr.inputs['Fac']); ht.links.new(hr.outputs['Color'], hb2.inputs['Base Color']); hb2.inputs['Roughness'].default_value = .6
bpy.ops.mesh.primitive_plane_add(size=200); ground = bpy.context.object; ground.data.materials.append(gm)
bpy.ops.mesh.primitive_circle_add(radius=9, vertices=64, fill_type='NGON', location=(0, 0, .001)); patch = bpy.context.object
patch.data.materials.append(gm); patch.data.materials.append(hm)
ps = patch.modifiers.new('grass', 'PARTICLE_SYSTEM').particle_system.settings
ps.type = 'HAIR'; ps.count = 60000; ps.hair_length = .055; ps.use_advanced_hair = True; ps.normal_factor = .055
ps.factor_random = .02; ps.child_type = 'INTERPOLATED'; ps.rendered_child_count = 9; ps.child_length = 1; ps.child_length_threshold = .35
ps.material = 2; ps.root_radius = 1; ps.tip_radius = 0; ps.radius_scale = .0016; ps.display_step = 2; ps.render_step = 2
cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); scene.collection.objects.link(cam); scene.camera = cam
cam_d.lens = 50; cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 5.6
def shot(name, pos, target, sun_az, sun_el=42, lens=50):
    cam.location = pos; d = Vector(target) - Vector(pos); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam_d.lens = lens; cam_d.dof.focus_distance = d.length
    sun.rotation_euler = (0, D2R(90 - sun_el), D2R(sun_az)); sky.sun_rotation = D2R(sun_az + 90); sky.sun_elevation = D2R(sun_el)
    scene.render.filepath = os.path.join(RENDERS, name); bpy.ops.render.render(write_still=True)
    print('CART render', scene.render.filepath)
shot('cart_34.png', (3.5, -4.4, 1.6), (0, 0, .85), -35)
shot('cart_back.png', (-2.0, 4.3, 3.0), (0, .8, .95), 140, 48)
shot('cart_side.png', (6.6, .05, 1.05), (0, .1, .9), -75, 40, 45)
