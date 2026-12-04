# Steel Tide: the first-person arm (sleeve, cuff, glove), one skinned mesh for the RIGHT arm; the game mirrors it for the left.
#
#   blender -b --python tools/people/fparms.py                 writes assets/people/fparms.glb (and the same file to assets/people/m/)
#   blender -b --python tools/people/fparms.py -- --render DIR also renders the pose pictures (JPEG) into DIR
#
# Everything is in the game's model space and bind pose (metres, right = +X, up = +Y, forward = -Z, the arm hanging straight
# down from the shoulder at x = 0.198, palm toward the body, thumb forward): the same space as the 23-bone body, so the
# shoulder, elbow and wrist bones of the file stand exactly on uarmR, larmR and handR of js/units/v2/human.js (SK).
#
# The mesh: two layers that overlap, in one object skinned to one skeleton.
#   sleeve  built ring by ring (clean loops, five extra at the elbow), ending in a folded cuff with thickness: the outer
#           face, the turned edge and an inner lip that runs 3 cm back up inside. Material `fparm_sleeve`.
#   glove   hand, gauntlet (it runs 5.5 cm up INSIDE the cuff), knuckle pads, back-of-hand pad and wrist strap modelled as
#           solids, joined into one continuous surface (voxel remesh) and thinned. Material `fparm_glove`.
# Bones (22): uarmR, larmR, handR (the body's own three); elbowR (a helper at the elbow that the game turns by half the bend,
# so the joint keeps its volume: three.js has no dual-quaternion skinning); tw1R, tw2R (forearm twist: the game gives them
# a third and two thirds of the wrist's roll); palmR (the little-finger side of the palm, so the palm can cup); idx, mid,
# rng, pnk 1..3 (three bones a finger); th1R (the thumb's base joint), th2R, th3R.
# Colour: vertex colours carry the shading and the darker parts (pads, strap, palm patch, cuff seam); the game multiplies
# them by the uniform's cloth and glove colours. UVs are in tiles of 0.55 m (the camouflage tile). A second UV set (the arm
# unwrapped: the angle round it, the length along it) carries the detail maps bake_maps() draws: fparms_n.webp (normal: folds,
# seams, stitching, pad edges, strap) and fparms_orm.webp (occlusion in R, roughness in G), 512 x 1024.
import bpy, bmesh, math, os, sys, shutil
from mathutils import Vector, Matrix

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, 'assets', 'people', 'fparms.glb')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RENDER = argv[argv.index('--render') + 1] if '--render' in argv else None
PREFIX = argv[argv.index('--prefix') + 1] if '--prefix' in argv else ''   # with --render: only the hand and wrist close-ups, named after it
def log(*a): print('[fparms]', *a); sys.stdout.flush()
def B(p): return Vector((p[0], -p[2], p[1]))          # game -> Blender
def G(v): return (v.x, v.z, -v.y)                       # Blender -> game
def ss(a, b, x):
    t = (x - a) / (b - a); t = 0.0 if t < 0 else 1.0 if t > 1 else t; return t * t * (3 - 2 * t)

AX, SH_Y, EL_Y, WR_Y = 0.198, 1.42, 1.125, 0.861
TW1_Y, TW2_Y = 1.03, 0.93
# fingers: name, z of the centre line, knuckle y, three lengths, radius
FINGERS = [('idx', -0.036, 0.756, (0.041, 0.025, 0.022), 0.0100), ('mid', -0.013, 0.751, (0.045, 0.028, 0.023), 0.0102),
           ('rng', 0.009, 0.756, (0.041, 0.026, 0.022), 0.0097), ('pnk', 0.029, 0.768, (0.033, 0.020, 0.020), 0.0088)]
THUMB = [(0.190, 0.838, -0.028), (0.178, 0.806, -0.058), (0.168, 0.778, -0.078), (0.161, 0.754, -0.092)]
TH_R = 0.0122
PADS = [((AX + 0.0128, k + 0.003, z), (0.0042, 0.0115, 0.0092)) for _, z, k, _, _ in FINGERS] + [((AX + 0.0150, 0.812, -0.004), (0.0038, 0.024, 0.031))]
STRAP = (0.8605, 0.8745)
SV, GV = (0.88, 1.47), (0.65, 0.955)      # the lengths of arm the baked maps cover: the sleeve (lower half of the image), the glove (upper half)
TEX = 512                                 # the baked maps are TEX wide and 2 * TEX high
GLOVE_TRIS = 9000                         # the glove's triangle budget after the remesh (hands run 3: 7,600 before the joints were shaped)

BONES = [('uarmR', None, (AX, SH_Y, 0)), ('larmR', 'uarmR', (AX, EL_Y, 0)), ('handR', 'larmR', (AX, WR_Y, 0)), ('elbowR', 'uarmR', (AX, EL_Y, 0)),
         ('tw1R', 'larmR', (AX, TW1_Y, 0)), ('tw2R', 'larmR', (AX, TW2_Y, 0)), ('palmR', 'handR', (AX, 0.845, 0.012))]
for nm, z, k, L, r in FINGERS:
    par = 'handR' if nm in ('idx', 'mid') else 'palmR'
    BONES += [(nm + '1R', par, (AX, k, z)), (nm + '2R', nm + '1R', (AX, k - L[0], z)), (nm + '3R', nm + '2R', (AX, k - L[0] - L[1], z))]
BONES += [('th1R', 'handR', THUMB[0]), ('th2R', 'th1R', THUMB[1]), ('th3R', 'th2R', THUMB[2])]

# ---------------------------------------------------------------------------------------------------------------- weights
def chain(y):
    """the arm's own bones along its length (no hand): {bone: weight}"""
    w = {}
    t = ss(EL_Y + 0.05, EL_Y - 0.05, y); h = 0.55 * math.exp(-((y - EL_Y) / 0.032) ** 2)
    w['uarmR'] = (1 - t) * (1 - h); w['elbowR'] = h; low = t * (1 - h)
    a = ss(1.085, TW1_Y, y); b = ss(TW1_Y, TW2_Y, y)
    w['larmR'] = low * (1 - a); w['tw1R'] = low * a * (1 - b); w['tw2R'] = low * a * b
    return w
def thumb_at(p):
    best = (1e9, 0.0); acc = 0.0
    P = Vector(p)
    for i in range(3):
        a, b = Vector(THUMB[i]), Vector(THUMB[i + 1]); ab = b - a; L = ab.length
        t = max(0.0, min(1.0, (P - a).dot(ab) / (L * L))); d = (P - (a + ab * t)).length
        if d < best[0]: best = (d, acc + t * L)
        acc += L
    return best
TL = [(Vector(THUMB[i + 1]) - Vector(THUMB[i])).length for i in range(3)]
def glove_w(p):
    x, y, z = p; w = {}
    # wrist: the gauntlet goes with the forearm's twist, the hand below
    hk = ss(0.905, 0.842, y)
    for k, v in chain(max(y, 0.9)).items(): w[k] = v * (1 - hk)
    d, s = thumb_at(p); m = ss(TH_R * 1.7, TH_R * 1.05, d) * hk * (0.3 + 0.7 * ss(0.0, 0.022, s))
    if m > 0:
        t2 = ss(TL[0] - 0.007, TL[0] + 0.007, s); t3 = ss(TL[0] + TL[1] - 0.006, TL[0] + TL[1] + 0.006, s)
        w['th1R'] = m * (1 - t2); w['th2R'] = m * t2 * (1 - t3); w['th3R'] = m * t2 * t3
    rest = hk * (1 - m if m > 0 else 1)
    f = min(FINGERS, key=lambda F: abs(z - F[1])); nm, fz, k, L, r = f; dd = k - y
    f1 = ss(-0.012, 0.008, dd); t2 = ss(L[0] - 0.007, L[0] + 0.007, dd); t3 = ss(L[0] + L[1] - 0.006, L[0] + L[1] + 0.006, dd)
    cup = 0.85 * ss(-0.006, 0.02, z) * ss(0.858, 0.80, y)
    w['handR'] = w.get('handR', 0) + rest * (1 - f1) * (1 - cup); w['palmR'] = rest * (1 - f1) * cup
    w[nm + '1R'] = rest * f1 * (1 - t2); w[nm + '2R'] = rest * f1 * t2 * (1 - t3); w[nm + '3R'] = rest * f1 * t2 * t3
    return w
def top4(w):
    it = sorted(((v, k) for k, v in w.items() if v > 1e-4), reverse=True)[:4]; s = sum(v for v, _ in it)
    return {k: v / s for v, k in it}

# ---------------------------------------------------------------------------------------------------------------- solids
def add_sphere(bm, c, r, scale=(1, 1, 1), seg=20):
    M = Matrix.Translation(B(c)) @ Matrix.Diagonal((scale[0] * r, scale[2] * r, scale[1] * r, 1))
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=1.0, matrix=M)
def add_cone(bm, a, b, r1, r2, seg=20):
    a, b = B(a), B(b); d = b - a
    M = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=d.length, matrix=M)
def loft(bm, secs, seg=28, cap=True):
    """a closed tube along Y: secs = [(y, rx, rz, cz)], elliptical rings round the arm's axis"""
    rings = []
    for y, rx, rz, cz in secs:
        rings.append([bm.verts.new(B((AX + rx * math.cos(2 * math.pi * k / seg), y, cz + rz * math.sin(2 * math.pi * k / seg)))) for k in range(seg)])
    for i in range(len(rings) - 1):
        for k in range(seg): bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return rings

def build_glove():
    bm = bmesh.new()
    loft(bm, [(0.952, 0.0275, 0.0345, 0), (0.93, 0.0285, 0.0355, 0), (0.895, 0.0285, 0.0355, 0), (0.874, 0.0245, 0.0325, 0), (0.861, 0.0222, 0.0312, -0.001), (0.845, 0.0205, 0.035, -0.002),
              (0.82, 0.0175, 0.041, -0.003), (0.795, 0.0158, 0.0445, -0.0035), (0.772, 0.0148, 0.0445, -0.0035), (0.758, 0.0125, 0.042, -0.0035), (0.750, 0.008, 0.036, -0.0035)])
    loft(bm, [(STRAP[1], 0.0262, 0.0342, 0), (STRAP[1] - 0.002, 0.0272, 0.0352, 0), (STRAP[0] + 0.002, 0.0258, 0.0345, -0.001), (STRAP[0], 0.0248, 0.0335, -0.001)])   # the wrist strap
    add_sphere(bm, (AX + 0.0262, 0.8675, 0.004), 1.0, (0.0028, 0.0085, 0.012))                                                                                    # its tab, on the back of the wrist
    # (hands run 3) each finger: three phalanges a little narrower at their joints than in their middles, so each joint reads
    # as a crease; a pad on the palm side of each phalanx (the grooves between them are the creases a hand folds at); the
    # knuckle heads on the back (the big one at the root, smaller at the two outer joints), which stand out as the fist closes
    for nm, z, k, L, r in FINGERS:
        ys = [k, k - L[0], k - L[0] - L[1], k - sum(L) + r * 0.55]; rs = [r * 0.98, r * 0.9, r * 0.84, r * 0.8]
        add_sphere(bm, (AX, k + 0.004, z), r * 1.1)
        for i in range(3):
            add_cone(bm, (AX, ys[i], z), (AX, ys[i + 1], z), rs[i], rs[i + 1]); add_sphere(bm, (AX, ys[i + 1], z), rs[i + 1] * 0.97)
            ln = ys[i] - ys[i + 1]; add_sphere(bm, (AX - r * 0.36, (ys[i] + ys[i + 1]) / 2, z), 1.0, (r * 0.66, ln * 0.40, r * 0.80))          # the pad
        add_sphere(bm, (AX + r * 0.5, k + 0.0015, z), 1.0, (r * 0.62, r * 0.85, r * 0.9))                                                       # the root knuckle
        add_sphere(bm, (AX + r * 0.4, ys[1], z), 1.0, (r * 0.55, r * 0.62, r * 0.78)); add_sphere(bm, (AX + r * 0.34, ys[2], z), 1.0, (r * 0.48, r * 0.52, r * 0.7))
    rs = [TH_R * 1.25, TH_R * 1.0, TH_R * 0.92, TH_R * 0.8]
    for i in range(3): add_cone(bm, THUMB[i], THUMB[i + 1], rs[i], rs[i + 1]); add_sphere(bm, THUMB[i + 1], rs[i + 1] * 0.97)
    for i in (1, 2):   # the thumb's two outer pads, on the side that meets the fingers
        a, b = Vector(THUMB[i]), Vector(THUMB[i + 1]); m_ = (a + b) / 2; add_sphere(bm, (m_.x - 0.0035, m_.y, m_.z + 0.003), 1.0, (TH_R * 0.62, (b - a).length * 0.38, TH_R * 0.62))
    add_sphere(bm, (0.1915, 0.8165, -0.0135), 1.0, (0.010, 0.017, 0.012))          # the thumb's mound (the ball of the thumb, on the palm)
    add_sphere(bm, (0.190, 0.822, -0.026), 1.0, (0.0135, 0.024, 0.017))            # the thumb's base, where it joins the hand
    add_cone(bm, (0.186, 0.822, -0.040), (AX - 0.004, 0.786, -0.034), 0.0068, 0.0058)   # the web between the thumb's base and the index finger's root (short: it must not stretch as the thumb swings)
    add_sphere(bm, (0.1905, 0.80, 0.022), 1.0, (0.0115, 0.032, 0.0145))            # the little finger's mound (the heel of the hand)
    for c, s in PADS: add_sphere(bm, c, 1.0, s)
    me = bpy.data.meshes.new('glove'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('glove', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0010; m.adaptivity = 0; m.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier='r')
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = 2; bpy.ops.object.modifier_apply(modifier='s')
    # the cupped palm: the middle of the palm pressed in between the two mounds (up to 3.5 mm), the mounds and the finger roots left
    for v in ob.data.vertices:
        g = G(v.co)
        if g[0] < AX - 0.004 and 0.77 < g[1] < 0.85:
            w = math.exp(-((g[1] - 0.806) / 0.02) ** 2 - ((g[2] - 0.003) / 0.017) ** 2); v.co.x += 0.0035 * w   # Blender x is the game's x
    n0 = len(ob.data.polygons)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, GLOVE_TRIS / (n0 * 2.0)); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    log('glove: %d quads remeshed -> %d triangles' % (n0, len(ob.data.polygons)))
    # how many vertices stand across each finger joint (a slab 4 mm long, the width of the finger): the loops a joint bends on
    for nm, z, k, L, r in FINGERS:
        cnt = []
        for j in (k, k - L[0], k - L[0] - L[1]):
            cnt.append(sum(1 for v in ob.data.vertices if abs(G(v.co)[1] - j) < 0.002 and abs(G(v.co)[2] - z) < r * 1.1 and abs(G(v.co)[0] - AX) < r * 1.6))
        log('joint vertices %s (root, middle, end): %s' % (nm, cnt))
    return ob

SLEEVE = [(1.46, 0.052, 0.058), (1.30, 0.050, 0.056), (1.20, 0.046, 0.051), (1.125, 0.044, 0.048), (1.06, 0.045, 0.049), (0.98, 0.040, 0.045), (0.93, 0.0345, 0.0415), (0.89, 0.0335, 0.0405)]
def sleeve_r(y):
    for i in range(len(SLEEVE) - 1):
        a, b = SLEEVE[i], SLEEVE[i + 1]
        if y <= a[0] and y >= b[0]: t = ss(a[0], b[0], y); return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t
    return SLEEVE[-1][1:] if y < 1 else SLEEVE[0][1:]
def build_sleeve():
    seg = 28; bm = bmesh.new(); col = {}
    ys = [1.452, 1.44, 1.40, 1.36, 1.32, 1.28, 1.24, 1.21, 1.185, 1.165, 1.15, 1.138, 1.125, 1.112, 1.10, 1.085, 1.065, 1.04, 1.01, 0.98, 0.955, 0.938, 0.9295]
    prof = [(y, 0.0, 1.0) for y in ys] + [(0.928, 0.0, 0.62), (0.9272, 0.0022, 0.72), (0.912, 0.0024, 0.9), (0.8975, 0.0022, 0.9), (0.8945, 0.0008, 0.8), (0.8942, -0.0022, 0.55), (0.905, -0.0028, 0.4), (0.925, -0.0028, 0.3)]
    rings = []
    for j, (y, dr, c) in enumerate(prof):
        rx, rz = sleeve_r(y); cap = 0.55 if j == 0 else 1.0
        fold = math.exp(-((y - EL_Y) / 0.07) ** 2) * 0.0022 + math.exp(-((y - 0.96) / 0.03) ** 2) * 0.0012
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg; wr = fold * math.sin(a * 3 + y * 55) * math.sin(y * 140 + a)
            v = bm.verts.new(B((AX + (rx * cap + dr + wr) * math.cos(a), y + (0.01 if j == 0 else 0), (rz * cap + dr + wr) * math.sin(a)))); col[v] = c * (1 + wr * 60); ring.append(v)
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(seg): bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    uv = bm.loops.layers.uv.new('UVMap'); uv2 = bm.loops.layers.uv.new('Bake'); cl = bm.loops.layers.color.new('Color')
    for f in bm.faces:
        ks = []
        for l in f.loops:
            g = G(l.vert.co); a = math.atan2(g[2], g[0] - AX) % (2 * math.pi); ks.append(a)
        wrap = max(ks) - min(ks) > math.pi
        for l, a in zip(f.loops, ks):
            if wrap and a < math.pi: a += 2 * math.pi
            g = G(l.vert.co); l[uv].uv = ((a + math.pi * 0.5) * 0.046 / 0.55, g[1] / 0.55); l[uv2].uv = (a / (2 * math.pi), 0.5 * (g[1] - SV[0]) / (SV[1] - SV[0])); c = max(0.0, min(1.0, col.get(l.vert, 1.0))); l[cl] = (c, c, c, 1)
    me = bpy.data.meshes.new('sleeve'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new('sleeve', me); bpy.context.collection.objects.link(ob); return ob

def paint_glove(ob):
    me = ob.data; uv = me.uv_layers.new(name='UVMap'); uv2 = me.uv_layers.new(name='Bake'); ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    def shade(g):
        x, y, z = g; c = 1.0
        for cc, s in PADS:
            q = ((x - cc[0]) / (s[0] * 1.5)) ** 2 + ((y - cc[1]) / (s[1] * 1.08)) ** 2 + ((z - cc[2]) / (s[2] * 1.08)) ** 2
            if q < 1 and x > AX + 0.006: c = 0.5
        if STRAP[0] - 0.0005 < y < STRAP[1] + 0.0005: c = 0.42
        if x < AX - 0.006 and 0.765 < y < 0.853 and c == 1.0: c = 0.72              # the palm patch
        if y > 0.905: c *= 0.8                                                       # the gauntlet, in the cuff's shadow
        return c
    for p in me.polygons:
        p.use_smooth = True; ks = []
        for li in p.loop_indices:
            g = G(me.vertices[me.loops[li].vertex_index].co); ks.append(math.atan2(g[2], g[0] - AX) % (2 * math.pi))
        wrap = max(ks) - min(ks) > math.pi
        for li, a in zip(p.loop_indices, ks):
            if wrap and a < math.pi: a += 2 * math.pi
            g = G(me.vertices[me.loops[li].vertex_index].co); uv.data[li].uv = (a * 0.03 / 0.12, g[1] / 0.12); uv2.data[li].uv = (a / (2 * math.pi), 0.5 + 0.5 * (g[1] - GV[0]) / (GV[1] - GV[0])); c = shade(g); ca.data[li].color = (c, c, c, 1)

def bake_maps():
    """The detail maps, drawn in the arm's own unwrapped space (u = the angle round the arm, v = along it): a height field of
    the sleeve's folds, seam and cuff stitching and of the glove's finger seams, pad edges, strap and ribbed wrist, turned
    into a tangent-space normal map; and an occlusion (R) + roughness (G) map. Written as WebP beside the model."""
    import numpy as np
    W = TEX; ang = (np.arange(W) + 0.5) / W * 2 * np.pi; A = ang[None, :]; ca, sa = np.cos(A), np.sin(A)
    def band(y, y0, w): return np.exp(-((y - y0) / w) ** 2)
    # ---- sleeve
    ys = SV[0] + (np.arange(W) + 0.5) / W * (SV[1] - SV[0]); Y = ys[:, None]
    Hs = 0.9 * band(Y, EL_Y, 0.07) * np.sin(A * 3 + (Y - EL_Y) * 85) * np.sin(A * 1 + (Y - EL_Y) * 30 + 1.0) + 0.45 * band(Y, 0.965, 0.035) * np.sin(A * 5 + Y * 160) + 0.25 * np.sin(A * 2 + Y * 38) * np.sin(Y * 21)
    seam = np.exp(-((np.abs(A - np.pi)) / 0.035) ** 2); Hs = Hs + 0.8 * seam - 0.5 * np.exp(-((np.abs(A - np.pi) - 0.06) / 0.015) ** 2) * (np.sin(Y * 1500) > -0.3)
    for y0 in (0.9265, 0.900): Hs = Hs - 0.7 * band(Y, y0, 0.0012) * (np.sin(A * 70) > -0.45)            # two rows of cuff stitching
    Hs = Hs + 0.5 * ((Y < 0.9272) & (Y > 0.8945))                                                         # the folded cuff stands proud
    Rs = np.full_like(Hs, 0.95); AOs = np.clip(0.86 + 0.16 * Hs, 0.55, 1.0) * (1 - 0.35 * band(Y, 0.9285, 0.0025))
    # ---- glove: the back of the hand is the plane x = +c, the palm x = -c (c: half the hand's thickness)
    yg = GV[0] + (np.arange(W) + 0.5) / W * (GV[1] - GV[0]); Y = yg[:, None]; c = 0.0128
    back = ca > 0.15; palm = ca < -0.15; Z = np.where(np.abs(ca) > 0.15, c * sa / np.where(np.abs(ca) > 0.15, np.abs(ca), 1), 9.0) * np.where(ca > 0, 1, -1) * np.where(ca > 0, 1, -1)
    Z = np.where(np.abs(ca) > 0.15, c * np.tan(A) * np.where(ca > 0, 1.0, -1.0), 9.0)
    Hg = 0.12 * np.sin(A * 9 + Y * 300) * np.sin(Y * 170) + np.zeros_like(Y * A); Rg = np.full_like(Hg, 0.82)
    for (cc, sz) in PADS:                                                                                 # the pads: raised, with a stitched edge
        q = np.sqrt(((Z - cc[2]) / (sz[2] * 1.08)) ** 2 + ((Y - cc[1]) / (sz[1] * 1.08)) ** 2)
        Hg = Hg + back * (0.9 * (q < 0.95) - 0.9 * np.exp(-((q - 1.0) / 0.07) ** 2)); Rg = np.where(back & (q < 0.97), 0.55, Rg)
    for nm, fz, k, L, r in FINGERS:                                                                       # the seams down each finger's sides, back and palm, and across each joint on the palm side
        for side in (-1, 1):
            Hg = Hg - 0.75 * np.exp(-((Z - (fz + side * r * 0.8)) / 0.0011) ** 2) * (Y < k - 0.004) * (back | palm)
        for j in (L[0], L[0] + L[1]): Hg = Hg - 0.5 * band(Y, k - j, 0.0013) * palm * (np.abs(Z - fz) < r * 0.8)
        Hg = Hg - 0.6 * band(Y, k - sum(L) + 0.007, 0.0011) * (back | palm) * (np.abs(Z - fz) < r * 0.9)   # the seam round the glove's fingertip (no nail)
    Hg = Hg - 0.8 * band(Y, 0.772, 0.0013) * palm * (np.abs(Z) < 0.045) * (np.sin(A * 90) > -0.5)           # the seam across the palm at the fingers' roots
    pq = np.sqrt(((Z + 0.004) / 0.036) ** 2 + ((Y - 0.81) / 0.036) ** 2); Hg = Hg + palm * (0.5 * (pq < 0.97) - 0.8 * np.exp(-((pq - 1.0) / 0.05) ** 2)); Rg = np.where(palm & (pq < 0.97), 0.62, Rg)   # the palm patch
    strap = (Y > STRAP[0]) & (Y < STRAP[1]); Hg = Hg + 0.8 * strap - 0.6 * (band(Y, STRAP[0] + 0.002, 0.0009) + band(Y, STRAP[1] - 0.002, 0.0009)) * (np.sin(A * 80) > -0.4); Rg = np.where(strap, 0.5, Rg)
    Hg = Hg + 0.35 * (Y > STRAP[1] + 0.003) * np.sin(A * 44)                                                # the ribbed wrist
    AOg = np.clip(0.9 + 0.12 * Hg, 0.5, 1.0) * (1 - 0.3 * band(Y, 0.9, 0.012))
    H = np.concatenate([Hs, Hg], 0); AO = np.concatenate([AOs, AOg], 0); R = np.concatenate([Rs, Rg], 0)
    for _ in range(2): H = (H + np.roll(H, 1, 1) + np.roll(H, -1, 1) + np.roll(H, 1, 0) + np.roll(H, -1, 0)) / 5
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; dy = np.gradient(H, axis=0)
    n = np.stack([-dx * 1.6, -dy * 1.6, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    def save(arr, name):
        h, w = arr.shape[:2]; px = np.ones((h, w, 4), np.float32); px[..., :3] = arr
        im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
        im.pixels.foreach_set(np.clip(px, 0, 1).ravel()); dst = os.path.join(os.path.dirname(OUT), name + '.webp'); im.filepath_raw = dst; im.file_format = 'WEBP'; im.save(filepath=dst, quality=88); bpy.data.images.remove(im)
        log('wrote %s (%d bytes, %d x %d)' % (dst, os.path.getsize(dst), w, h))
    save(n * 0.5 + 0.5, 'fparms_n'); save(np.stack([AO, R, np.zeros_like(AO)], -1), 'fparms_orm')

def material(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True; bs = m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Roughness'].default_value = 0.85
    at = m.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Color'; mx = m.node_tree.nodes.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[2].default_value = (*rgb, 1)
    m.node_tree.links.new(at.outputs['Color'], mx.inputs[1]); m.node_tree.links.new(mx.outputs[0], bs.inputs['Base Color']); return m

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    glove = build_glove(); paint_glove(glove); sleeve = build_sleeve(); bake_maps()
    glove.data.materials.append(material('fparm_glove', (0.07, 0.07, 0.065))); sleeve.data.materials.append(material('fparm_sleeve', (0.33, 0.36, 0.25)))
    for ob, fn in ((glove, glove_w), (sleeve, lambda p: chain(p[1]))):
        vg = {b[0]: ob.vertex_groups.new(name=b[0]) for b in BONES}
        for v in ob.data.vertices:
            for k, w in top4(fn(G(v.co))).items(): vg[k].add([v.index], w, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT'); glove.select_set(True); sleeve.select_set(True); bpy.context.view_layer.objects.active = sleeve; bpy.ops.object.join()
    arm = sleeve; arm.name = 'fparmR'; arm.data.name = 'fparmR'
    ca = arm.data.color_attributes; ca.active_color = ca['Color']; ca.render_color_index = list(ca.keys()).index('Color')
    ad = bpy.data.armatures.new('fparm_rig'); rig = bpy.data.objects.new('fparm_rig', ad); bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
    for nm, par, p in BONES:
        eb = ad.edit_bones.new(nm); eb.head = B(p); eb.tail = B(p) + Vector((0, 0, -0.02))
        if par: eb.parent = ad.edit_bones[par]; eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.parent = rig; md = arm.modifiers.new('Armature', 'ARMATURE'); md.object = rig
    log('arm: %d vertices, %d triangles-or-quads' % (len(arm.data.vertices), len(arm.data.polygons)))
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = arm
    kw = dict(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False, export_skins=True, export_animations=False, export_morph=False, export_yup=True,
              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_extras=False, export_cameras=False, export_lights=False,
              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14, export_draco_normal_quantization=10,
              export_draco_texcoord_quantization=12, export_draco_color_quantization=8, export_draco_generic_quantization=12)
    try: bpy.ops.export_scene.gltf(export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, **kw); log('vertex colours: the active attribute')
    except TypeError as e: log('vertex colour options refused:', e); bpy.ops.export_scene.gltf(**kw)
    log('wrote %s (%d bytes); the phone copies are made by tools/mobile/build.py -- --arms' % (OUT, os.path.getsize(OUT)))
    if RENDER: render(rig, arm)

# ---------------------------------------------------------------------------------------------------------------- pictures
def pose(rig, rot):
    """rot: {bone: (rx, ry, rz) in the GAME's axes, degrees, about the bone's own joint}; the helper and twist bones follow as in the game"""
    rot = dict(rot); el = rot.get('larmR', (0, 0, 0)); hd = rot.get('handR', (0, 0, 0))
    rot.setdefault('elbowR', tuple(v * 0.5 for v in el)); rot.setdefault('tw1R', (0, hd[1] / 3, 0)); rot.setdefault('tw2R', (0, hd[1] * 2 / 3, 0))
    W = {}
    for nm, par, p in BONES:
        r = rot.get(nm, (0, 0, 0)); gx, gy, gz = (math.radians(v) for v in r)
        # game axes -> Blender axes: X = X, Y(game) = Z, Z(game) = -Y
        R = (Matrix.Rotation(gy, 4, 'Z') @ Matrix.Rotation(gx, 4, 'X') @ Matrix.Rotation(-gz, 4, 'Y')) if nm.startswith(('larm', 'elbow', 'tw')) else (Matrix.Rotation(gx, 4, 'X') @ Matrix.Rotation(gy, 4, 'Z') @ Matrix.Rotation(-gz, 4, 'Y'))
        h = B(p); L = Matrix.Translation(h) @ R @ Matrix.Translation(-h)
        if nm in ('tw1R', 'tw2R'):   # a twist bone carries only its own share: the hand keeps the whole roll
            pass
        W[nm] = (W[par] if par else Matrix.Identity(4)) @ L
    for nm, par, p in BONES:
        pb = rig.pose.bones[nm]; M = W[nm]
        if nm == 'handR': M = W['larmR'] @ (Matrix.Translation(B(p)) @ (Matrix.Rotation(math.radians(hd[1]), 4, 'Z') @ Matrix.Rotation(math.radians(hd[0]), 4, 'X') @ Matrix.Rotation(-math.radians(hd[2]), 4, 'Y')) @ Matrix.Translation(-B(p)))
        pb.matrix = M @ rig.data.bones[nm].matrix_local; bpy.context.view_layer.update()
def render(rig, arm):
    os.makedirs(RENDER, exist_ok=True); sc = bpy.context.scene
    try: sc.render.engine = 'BLENDER_EEVEE'
    except Exception: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 800; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 86
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.45, 0.5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2; sun.rotation_euler = (0.9, 0.2, 0.7); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 38; cam.data.clip_start = 0.01
    def shot(name, eye, at):
        e, a = B(eye), B(at); cam.location = e; cam.rotation_euler = (a - e).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(RENDER, name + '.jpg'); bpy.ops.render.render(write_still=True); log('rendered', name)
    def curl(a, b=None, c=None, th=(0, 0, 0)):
        b = a if b is None else b; c = b if c is None else c; d = {}
        for nm in ('idx', 'mid', 'rng', 'pnk'): d[nm + '1R'] = (0, 0, -a); d[nm + '2R'] = (0, 0, -b); d[nm + '3R'] = (0, 0, -c)
        d['th1R'] = th; d['th2R'] = (th[0] * 0.6, 0, th[2] * 0.8); d['th3R'] = (th[0] * 0.5, 0, th[2] * 0.6); return d
    relaxed = curl(18, 24, 16, (6, 0, -8))
    if PREFIX:   # hands run 3: the hand close up (open, fist, the thumb side) and the wrist bent 60 degrees four ways and twisted 90
        fist = {**curl(85, 100, 70, (20, 0, -45)), 'palmR': (0, 0, -8)}
        pose(rig, curl(0, 0, 0, (-10, 0, 10))); shot(PREFIX + 'mesh-open-back', (0.40, 0.80, -0.03), (AX, 0.80, -0.005)); shot(PREFIX + 'mesh-open-palm', (0.0, 0.80, -0.03), (AX, 0.80, -0.005))
        pose(rig, fist); shot(PREFIX + 'mesh-fist', (0.42, 0.83, -0.14), (AX, 0.80, -0.01)); shot(PREFIX + 'mesh-fist-thumbside', (0.24, 0.80, -0.30), (AX, 0.79, -0.02)); shot(PREFIX + 'mesh-fist-palm', (-0.02, 0.76, -0.22), (AX, 0.79, -0.01))
        for nm, r in (('up', (0, 0, 60)), ('down', (0, 0, -60)), ('in', (60, 0, 0)), ('out', (-60, 0, 0)), ('twist', (0, 90, 0))):
            pose(rig, {**relaxed, 'handR': r}); shot(PREFIX + 'wrist-' + nm, (0.48, 0.90, -0.26), (AX, 0.88, 0))
        return
    pose(rig, relaxed); shot('7-blender-elbow-straight', (0.95, 1.12, -0.55), (AX, 1.06, 0))
    pose(rig, {**relaxed, 'larmR': (140, 0, 0)}); shot('7-blender-elbow-bent-140', (0.95, 1.22, -0.35), (AX, 1.17, -0.08))
    pose(rig, {**relaxed, 'handR': (0, 90, 0)}); shot('7-blender-wrist-twist-90', (0.75, 0.98, -0.5), (AX, 0.93, 0))
    pose(rig, relaxed); shot('7-blender-cuff-glove', (0.50, 0.90, -0.22), (AX, 0.87, 0))
    pose(rig, curl(0, 0, 0, (-10, 0, 10))); shot('7-blender-hand-open', (0.56, 0.80, 0.02), (AX, 0.79, -0.01))
    pose(rig, {**curl(85, 100, 70, (20, 0, -45)), 'palmR': (0, 0, -8)}); shot('7-blender-hand-fist', (0.52, 0.84, -0.2), (AX, 0.80, -0.01))

main()
