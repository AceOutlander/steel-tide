# The Standard Issue combat helmet (free; every marine and gun crew wears it): a modern combat helmet, its rounded shell
# cut higher at the ears, under a fabric cover in the nation's digital camouflage (sewn from five panels: a crown and
# four quarters, so the pattern breaks at the seams as on a real cover), an elastic band with two reflective tabs, a
# rubber rim edging, a bolted night-vision shroud, side rails, a loop patch at the back, and a four-point chin strap
# with an adjuster on each side, a side-release buckle and a chin cup. Fictional design: no markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\combat_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/combat_helmet.glb (meshes combat_helmet_lod0 / _lod1 / _lod2, one baked material) and
# combat_helmet_extro.webp (the Extro colourway's base colour; the .glb carries Aethia's). Skinned 100% to the head bone.
#
# The camouflage is the game's own: kit.camo_tile() is digitalCamo() from js/units/v2/humankit.js ported cell for cell
# (same seeds, palette, layers and thresholds; the tile is 0.55 m of cloth, so the clusters are about 6 cm, 3 cm and
# 1 cm and a cell about 3 mm, as on the fatigues). Each cover panel is unrolled flat (arc lengths along the shell), the
# way printed cloth is cut and sewn, and gets its own offset into the pattern.
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
import kit
from kit import TM, log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'combat_helmet')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'combat_helmet.glb')
NAME = 'combat_helmet'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== shape (game space)
CEQ = (0.0, 1.700, -0.013)                     # centre of the shell's widest ring
RX, RZF, RZB, RY = 0.1125, 0.1335, 0.1335, 0.1275
NXZ, NY = 2.15, 2.3
FLARE = 0.035                                  # the rim flares out a little below the widest ring
SHELL_T = 0.0095                               # shell + cover
M_C = 0.74                                     # the crown panel's seam: this far (radians) down from the top
NC, KC, NR = 48, 6, 19                         # columns round (every 7.5 degrees: the quarter seams fall on columns), crown rows, all rows
RIM = [(0.0, 1.724), (0.42, 1.722), (0.86, 1.693), (1.14, 1.686), (1.36, 1.701), (1.80, 1.700), (2.10, 1.664), (2.55, 1.646), (PI, 1.642)]

def rim_y(th):
    a = abs(wrapa(th))
    for (a0, y0), (a1, y1) in zip(RIM, RIM[1:]):
        if a <= a1: return lerp(y0, y1, sm((a - a0) / (a1 - a0)))
    return RIM[-1][1]

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def merid(th, m):
    """The outer surface (the cover) at angle th round the head (0 = front, + = the wearer's right) and m down the
    meridian from the top (radians; past pi/2 the flared skirt)."""
    R = sel(RX, RZF, RZB, th, NXZ)
    if m <= PI / 2:
        r = R * math.sin(m) ** (2 / NY) if m > 0 else 0.0; y = CEQ[1] + RY * math.cos(m) ** (2 / NY)
    else:
        d = m - PI / 2; y = CEQ[1] - d * RY * 0.9; r = R * (1 + FLARE * sm(d / 0.45))
    return np.array([r * math.sin(th), y, CEQ[2] - r * math.cos(th)])

def m_rim(th):
    y = rim_y(th)
    if y >= CEQ[1]: return math.acos(min(1.0, ((y - CEQ[1]) / RY) ** (NY / 2)))
    return PI / 2 + (CEQ[1] - y) / (RY * 0.9)

def m_at(th, y):
    if y >= CEQ[1]: return math.acos(min(1.0, max(0.0, (y - CEQ[1]) / RY) ** (NY / 2)))
    return PI / 2 + (CEQ[1] - y) / (RY * 0.9)

def shell_at(th, y, out=0.0):
    m = m_at(th, y); e = 1e-4; p = merid(th, m)
    du = merid(th + e, m) - merid(th - e, m); dv = merid(th, m + e) - merid(th, max(0.0, m - e))
    n = Vector(np.cross(dv, du)).normalized()
    if n.dot(Vector(p) - Vector((0, 1.69, -0.013))) < 0: n = -n
    return tuple(Vector(p) + n * out), tuple(n)

def shell_frame(th, y, out=0.0):
    p, n = shell_at(th, y, out); return kit.frame_to(p, n, (0, 1, 0))

def at(M, x, y, z=0.0): return M @ Vector((x, y, z))

# ================================================================== the cover's grid, its panels and their flat patterns
def cover_grid():
    """Vertices (NR x NC) of the cover; row KC is the crown seam, columns 6, 18, 30, 42 the quarter seams."""
    G = np.zeros((NR, NC, 3))
    for j in range(NC):
        th = -PI + 2 * PI * j / NC; mr = m_rim(th)
        for i in range(NR):
            m = M_C * i / KC if i <= KC else M_C + (mr - M_C) * (i - KC) / (NR - 1 - KC)
            G[i, j] = merid(th, m)
    return G

SEAMS = (6, 18, 30, 42)                 # columns of the four quarter seams (-135, -45, 45, 135 degrees)
PANEL_CENTRE = (0, 12, 24, 36)          # back, left, front, right (column of each quarter's middle)
OFFS = {'crown': (0.11, 0.37), 0: (0.53, 0.08), 12: (0.29, 0.71), 24: (0.77, 0.46), 36: (0.04, 0.93)}

def panel_of(jf):
    """The quarter a face column jf (face between columns jf and jf+1) belongs to."""
    for c in PANEL_CENTRE:
        d = (jf + 0.5 - c) % NC
        if d < 6 or d > NC - 6: return c
    return 0

def flat_maps(G):
    """Per vertex: meridian arc length below the crown seam (S, negative above it), arc length along each row from
    every column (H[i, j] cumulative from column 0, closing round)."""
    S = np.zeros((NR, NC))
    for i in range(KC + 1, NR): S[i] = S[i - 1] + np.linalg.norm(G[i] - G[i - 1], axis=1)
    for i in range(KC - 1, -1, -1): S[i] = S[i + 1] - np.linalg.norm(G[i] - G[i + 1], axis=1)
    H = np.zeros((NR, NC + 1))
    for j in range(1, NC + 1): H[:, j] = H[:, j - 1] + np.linalg.norm(G[:, j % NC] - G[:, j - 1], axis=1)
    return S, H

def hdist(H, i, j, c):
    """Signed arc length along row i from column c to column j (the short way round)."""
    d = (j - c) % NC
    if d <= NC / 2: return H[i, c + d] - H[i, c] if c + d <= NC else (H[i, NC] - H[i, c]) + H[i, (c + d) - NC]
    d = NC - d; return -(H[i, c] - H[i, c - d]) if c - d >= 0 else -(H[i, c] + (H[i, NC] - H[i, NC + c - d]))

def cover_mesh(G, mats):
    S, H = flat_maps(G); T = kit.CAMO_TILE_M
    bm = bmesh.new(); V = [[None] * NC for _ in range(NR)]
    top = bm.verts.new(kit.B(G[0, 0]))
    for i in range(NR):
        for j in range(NC): V[i][j] = top if i == 0 else bm.verts.new(kit.B(G[i, j]))
    lc = bm.loops.layers.uv.new('camo'); lv = bm.loops.layers.uv.new('sewv'); lr = bm.loops.layers.uv.new('sewr')
    rc = G[KC, :, :]; rr = np.mean(np.hypot(rc[:, 0], rc[:, 2] - CEQ[2]))
    def uvs(i, j, jf):
        p = G[i, j]
        if jf is None:  # crown: flat from the top
            u, v = p[0] / T + OFFS['crown'][0], (p[2] - CEQ[2]) / T + OFFS['crown'][1]; sv = 1.0
        else:
            c = panel_of(jf); u = hdist(H, i, j, c) / T + OFFS[c][0]; v = S[i, j] / T + OFFS[c][1]
            sv = min(abs(hdist(H, i, j, s)) for s in SEAMS)
        th = math.atan2(p[0], -(p[2] - CEQ[2]))
        return (u, v), (sv, S[i, j]), (abs(S[i, j]), (th % (2 * PI)) * rr)
    for i in range(NR - 1):
        for jf in range(NC):
            j1 = (jf + 1) % NC; crown = i < KC
            q = [V[i][jf], V[i][j1], V[i + 1][j1], V[i + 1][jf]]; ij = [(i, jf), (i, j1), (i + 1, j1), (i + 1, jf)]
            if q[0] is q[1]: q = q[1:]; ij = ij[1:]
            f = bm.faces.new(q)
            for l, (a, b) in zip(f.loops, ij):
                c_, s_v, s_r = uvs(a, b, None if crown else jf); l[lc].uv = c_; l[lv].uv = s_v; l[lr].uv = s_r
    bm.normal_update()
    c = kit.B((0, 1.69, -0.013)); s = sum((f.calc_center_median() - c).dot(f.normal) for f in bm.faces)
    if s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('cover'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new('cover', me)); ob.data.materials.append(mats['cover']); ob.data.materials.append(mats['liner'])
    return ob

# ================================================================== materials
def mats():
    M = {}
    imgs = {n: kit.camo_image(n) for n in kit.NATIONS}
    def cover(n):
        nat = kit.nation_value(n); uv = n.uvmap('camo')
        tex = {}
        for k in kit.NATIONS:
            t = n.new('ShaderNodeTexImage'); t.image = imgs[k]; t.interpolation = 'Closest'; t.extension = 'REPEAT'; n.link(uv, t.inputs['Vector']); tex[k] = t.outputs['Color']
        col = n.mix(nat, tex['aethia'], tex['extro'])
        sv = n.sep(n.uvmap('sewv')); sr = n.sep(n.uvmap('sewr'))
        # seams: a raised fold either side of the sewn line, two rows of stitches 3.5 mm out
        def seam(sp):
            d = sp['X']; along = sp['Y']
            fold = n.math('SUBTRACT', n.ramp(d, 1.0, 0.0, 0.0, 0.0065), n.ramp(d, 0.9, 0.0, 0.0, 0.0011))
            st = n.math('MULTIPLY', n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', d, 0.0036)), 1.0, 0.0, 0.0, 0.0006),
                        n.ramp(n.math('PINGPONG', along, 0.0018), 0.0, 1.0, 0.0004, 0.0009))
            return fold, st
        fv, stv = seam(sv); fr_, str_ = seam(sr)
        fold = n.math('MAXIMUM', fv, fr_); stitch = n.math('MAXIMUM', stv, str_)
        fade = n.ramp(n.noise(6, 3, 0.5), 0.9, 1.08, 0.3, 0.7)  # soft light and dark patches, as on the fatigues' cloth
        weave = n.ramp(n.noise(1100, 2, 0.5), 0.86, 1.1, 0.3, 0.7)
        col = n.mix(1.0, col, n.math('MULTIPLY', fade, weave), 'RGBA', 'MULTIPLY')
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.02, False, 12))
        col = n.mix(n.math('MULTIPLY', dirt, 0.7), col, (0.03, 0.028, 0.024))
        col = n.mix(n.math('MULTIPLY', stitch, 0.55), col, (0.09, 0.09, 0.08))
        col = n.mix(n.math('MULTIPLY', n.ramp(n.math('MINIMUM', sv['X'], sr['X']), 1.0, 0.0, 0.0, 0.0016), 0.35), col, (0.0, 0.0, 0.0))  # the sewn line sits in a crease
        wr = n.noise(28, 3, 0.55, distortion=0.4)  # the cloth is pulled tight but not perfectly smooth
        h = n.math('ADD', n.math('MULTIPLY', fold, 0.55), n.math('MULTIPLY', wr, 0.25))
        h = n.math('ADD', h, n.math('MULTIPLY', n.noise(1500, 1, 0.3), 0.06)); h = n.math('SUBTRACT', h, n.math('MULTIPLY', stitch, 0.15))
        return dict(color=col, rough=n.math('ADD', 0.88, n.math('MULTIPLY', stitch, -0.1)), metal=0.0, normal=n.bump(h, 0.9, 0.0012))
    M['cover'] = kit.material('cover', cover)
    def webbing(dark):
        def b(n):
            nat = kit.nation_value(n); o = n.coord()
            base = n.mix(nat, kit.srgb(0x394049 if not dark else 0x22272c), kit.srgb(0x2a312a if not dark else 0x191d1a))
            rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2600.0))
            col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.06), base, (0.0, 0.0, 0.0))
            dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.02, 0.02, 0.018))
            return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', n.noise(1600, 1), 0.3)), 0.35, 0.0004))
        return b
    M['band'] = kit.material('band', webbing(False))
    M['strap'] = kit.material('strap', webbing(True))
    def loop(n):  # the loop patch: a fuzzy pile
        nat = kit.nation_value(n); f = n.noise(900, 4, 0.8)
        base = n.mix(nat, kit.srgb(0x3c434c), kit.srgb(0x2d342d))
        return dict(color=n.mix(f, n.mix(0.5, base, (0, 0, 0)), base), rough=0.97, metal=0.0, normal=n.bump(f, 0.6, 0.0006))
    M['loop'] = kit.material('loop', loop)
    def polymer(n):  # rails, buckle, adjusters, shroud receiver: black glass-filled nylon
        f = n.noise(500, 3); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        col = n.mix(n.math('MULTIPLY', edge, 0.5), n.mix(f, (0.017, 0.017, 0.018), (0.026, 0.026, 0.027)), (0.07, 0.07, 0.07))
        return dict(color=col, rough=n.math('ADD', 0.5, n.math('MULTIPLY', f, 0.12)), metal=0.0, normal=n.bump(n.noise(1300, 1, 0.3), 0.15, 0.0003))
    M['polymer'] = kit.material('polymer', polymer)
    def anod(n):  # the shroud plate: black anodised aluminium, worn bright at the edges
        edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.3, 0.8); edge = n.math('MULTIPLY', edge, n.ramp(n.noise(70, 3), 0, 1, 0.45, 0.6))
        col = n.mix(edge, n.mix(n.noise(20, 3), (0.02, 0.021, 0.023), (0.03, 0.031, 0.034)), (0.5, 0.51, 0.52))
        return dict(color=col, rough=n.math('ADD', 0.36, n.math('MULTIPLY', edge, -0.12)), metal=n.math('ADD', 0.4, n.math('MULTIPLY', edge, 0.6)), normal=n.bump(n.noise(1100, 1, 0.3), 0.15, 0.0003))
    M['anod'] = kit.material('anod', anod)
    def steel(n):
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        return dict(color=n.mix(n.math('MULTIPLY', dirt, 1.2), (0.33, 0.33, 0.34), (0.06, 0.055, 0.05)), rough=n.math('ADD', 0.35, n.math('MULTIPLY', dirt, 0.4)), metal=0.95, normal=None)
    M['steel'] = kit.material('steel', steel)
    def rubber(n):
        f = n.noise(400, 5, 0.6)
        return dict(color=n.mix(f, (0.014, 0.014, 0.015), (0.024, 0.024, 0.025)), rough=n.math('ADD', 0.62, n.math('MULTIPLY', f, 0.2)), metal=0.0, normal=n.bump(n.noise(1500, 2, 0.5), 0.3, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.02, 0.021, 0.02), (0.035, 0.036, 0.033)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(320), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    def foam(n):  # the chin cup
        f = n.noise(700, 4, 0.7)
        return dict(color=n.mix(f, (0.015, 0.015, 0.016), (0.025, 0.025, 0.026)), rough=0.9, metal=0.0, normal=n.bump(f, 0.4, 0.0005))
    M['foam'] = kit.material('foam', foam)
    def reflect(n):  # the reflective tabs on the band
        f = n.voronoi(1500)
        return dict(color=n.mix(f, (0.42, 0.44, 0.4), (0.55, 0.57, 0.53)), rough=0.35, metal=0.0, normal=n.bump(f, 0.2, 0.0002))
    M['reflect'] = kit.material('reflect', reflect)
    return M

# ================================================================== the head (all six), for the chin strap
HEADS = None
def heads():
    global HEADS
    if HEADS is None:
        HEADS = np.concatenate([kit.game_part('head%d' % t, 0)[0] for t in range(6)]); HEADS = HEADS[HEADS[:, 1] > 1.542]  # the head part runs down to the shoulders: keep the head and the top of the neck
    return HEADS

def on_head(c, d, off, cone=0.10):
    """The point `off` metres outside the outermost of the six heads, seen from c along direction d."""
    c = np.asarray(c, float); d = np.asarray(d, float); d = d / np.linalg.norm(d); P = heads() - c
    L = np.linalg.norm(P, axis=1); cosang = (P @ d) / np.maximum(L, 1e-9)
    k = cosang > math.cos(cone)
    far = (P[k] @ d).max() if k.any() else 0.08
    return c + d * (far + off)

def head_path(c, a, b, n, off, bend=None):
    """n points from a to b (game points, used as directions from c) laid `off` outside the heads."""
    c = np.asarray(c, float); da = np.asarray(a, float) - c; db = np.asarray(b, float) - c; out = []
    for k in range(n):
        t = k / (n - 1); d = da * (1 - t) + db * t
        if bend is not None: d = d + np.asarray(bend, float) * math.sin(PI * t)
        out.append(on_head(c, d, off))
    return out

# ================================================================== the parts
def build(M):
    P = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        P.append(o); return o
    G = cover_grid()
    cv = cover_mesh(G, M)
    s = kit.solidify(cv, SHELL_T, -1.0); s.material_offset = 1; s.material_offset_rim = 1
    kit.apply(cv); kit.bevel_mod(cv, 0.0025, 2, 60); kit.apply(cv); add(cv)
    # rubber edging round the rim: a U-channel over the shell's edge
    ep = []
    for k in range(NC):
        th = -PI + 2 * PI * k / NC; p = Vector(G[NR - 1, k]); q = Vector(G[NR - 2, k]); up = (q - p).normalized()
        nn = Vector((math.sin(th), 0, -math.cos(th))); ep.append(p - nn * (SHELL_T * 0.5) + up * 0.0012)
    epn = [(math.sin(-PI + 2 * PI * k / NC), -1.0, -math.cos(-PI + 2 * PI * k / NC)) for k in range(NC)]
    prof = [(math.cos(a) * 0.0062, math.sin(a) * 0.0058) for a in np.linspace(0, 2 * PI, 9)[:-1]]
    add(kit.ring_strip('edging', ep, [(0, -1, 0)] * NC, prof, M['rubber']))
    # elastic band round the cover, lower at the back; two reflective tabs on it at the back
    yb = lambda th: 1.770 + 0.018 * math.cos(th)  # lower at the back, just over the shroud at the front
    bp, bn = [], []
    for k in range(NC):
        th = -PI + 2 * PI * k / NC; p, nn = shell_at(th, yb(th)); bp.append(p); bn.append(nn)
    add(kit.ring_strip('band', bp, bn, [(-0.012, -0.0008), (0.012, -0.0008), (0.012, 0.0016), (0.0105, 0.0026), (-0.0105, 0.0026), (-0.012, 0.0016)], M['band']))
    for sx in (-1, 1):
        th = PI + sx * 0.36; f = shell_frame(th, yb(th), 0.0024)
        add(kit.rbox('cateye', (0.027, 0.012, 0.0016), f, 0.0006, 1, M['reflect']), True)
    # loop patch at the back, under the band
    lp = kit.sheet('loop', lambda u, v: np.array(shell_at(u, v, 0.0004)[0]), PI - 0.30, PI + 0.30, 1.694, 1.731, 10, 3, M['loop'], p=6, center=(0, 1.69, -0.013))
    kit.solidify(lp, 0.0018, 1.0); kit.apply(lp); add(lp)
    # night-vision shroud: a bolted plate on the front with its receiver
    sh = kit.sheet('shroud', lambda u, v: np.array(shell_at(u * (1 - 0.22 * (v - 1.729) / 0.045), v, 0.0003)[0]), -0.27, 0.27, 1.729, 1.774, 10, 4, M['anod'], p=5, center=(0, 1.69, -0.013))
    kit.solidify(sh, 0.0034, 1.0); kit.apply(sh); kit.bevel_mod(sh, 0.0011, 1, 40); kit.apply(sh); add(sh)
    rf = shell_frame(0.0, 1.750, 0.0034)
    add(kit.rbox('receiver', (0.040, 0.030, 0.011), rf @ TM((0, 0, 0.0045)), 0.0025, 2, M['polymer']))
    add(kit.rbox('rec_slot', (0.024, 0.011, 0.004), rf @ TM((0, -0.003, 0.0105)), 0.0008, 1, M['anod']), True)
    add(kit.rbox('rec_lever', (0.008, 0.016, 0.005), rf @ TM((0.016, 0.004, 0.011)), 0.001, 1, M['anod']), True)
    for u, v in ((0.0, 1.769), (-0.205, 1.736), (0.205, 1.736)):
        f = shell_frame(u, v, 0.0034); add(kit.hexbolt('ssc', 0.0026, 0.0016, f @ TM((0, 0, -0.0003), (PI / 2, 0, 0)), M['steel'], washer=False), True)
    # side rails: follow the rim 2 cm above it, from the temple to behind the ear, slotted, two screws each
    rail_prof = [(-0.0105, -0.0008), (0.0105, -0.0008), (0.0105, 0.0022), (0.0078, 0.0034), (0.0078, 0.0050), (0.0098, 0.0062), (0.0092, 0.0072), (-0.0092, 0.0072), (-0.0098, 0.0062), (-0.0078, 0.0050), (-0.0078, 0.0034), (-0.0105, 0.0022)]
    for sx in (-1, 1):
        ths = np.linspace(sx * 1.02, sx * 2.18, 14); rp, rn = [], []
        for th in ths: p, nn = shell_at(th, rim_y(th) + 0.021); rp.append(p); rn.append(nn)
        add(kit.strip('rail%d' % sx, rp, rn, rail_prof, M['polymer']))
        for th in np.linspace(sx * 1.12, sx * 2.08, 9):
            f = shell_frame(th, rim_y(th) + 0.021, 0.0071)
            add(kit.rbox('rslot', (0.0042, 0.0125, 0.0016), f, 0.0004, 1, M['polymer']), True)
        for th in (sx * 1.30, sx * 1.92):
            f = shell_frame(th, rim_y(th) + 0.021, 0.0072); add(kit.hexbolt('rsc', 0.0028, 0.0012, f @ TM((0, 0, -0.0004), (PI / 2, 0, 0)), M['steel'], washer=False), True)
    # four-point chin strap: front and back straps from inside the shell to an adjuster under each ear, then one strap
    # under the chin with a chin cup, buckled on the wearer's left
    C0 = (0.0, 1.655, -0.018)
    w_, h_ = 0.0185, 0.0021; prof = [(-w_ / 2, 0.0), (w_ / 2, 0.0), (w_ / 2, h_ * 0.6), (w_ * 0.42, h_), (-w_ * 0.42, h_), (-w_ / 2, h_ * 0.6)]
    J = {}
    for sx in (-1, 1):
        J[sx] = on_head(C0, np.array((sx * 0.072, 1.606, -0.036)) - np.array(C0), 0.0145)
        for th_a in (sx * 0.80, sx * 2.22):
            yr = rim_y(th_a); pin, nin = shell_at(th_a, yr + 0.016, -SHELL_T - 0.0035)  # anchored inside the shell
            prim, _ = shell_at(th_a, yr - 0.001, -SHELL_T - 0.0035)
            path = [Vector(pin), Vector(prim)] + [Vector(p) for p in head_path(C0, prim + np.array((0, -0.012, 0)), J[sx], 7, 0.0105)[1:]]
            pts = kit.resample(path, 0.008); nr_ = [(Vector(p) - Vector(C0)).normalized() for p in pts]
            add(kit.strip('strap', pts, nr_, prof, M['strap']))
        # the adjuster where the two straps meet
        jn = (Vector(J[sx]) - Vector(C0)).normalized(); jm = kit.frame_to(Vector(J[sx]) + jn * 0.002, jn, (0, 1, 0))
        add(kit.rbox('adjuster', (0.026, 0.030, 0.0048), jm, 0.0016, 2, M['polymer']))
        add(kit.rbox('adj_bar', (0.022, 0.004, 0.0062), jm @ TM((0, 0.006, 0)), 0.0008, 1, M['polymer']), True)
    C1 = (0.0, 1.635, -0.045)
    way = [J[-1]] + [np.array(p) for p in ((-0.058, 1.584, -0.07), (-0.036, 1.562, -0.092), (0.0, 1.553, -0.103), (0.036, 1.562, -0.092), (0.058, 1.584, -0.07))] + [J[1]]
    chin = [Vector(J[-1])] + [Vector(on_head(C1, np.array(p) - np.array(C1), 0.0105)) for p in way[1:-1]] + [Vector(J[1])]
    chin = kit.resample(kit.bezier_path(chin, 5), 0.009)
    add(kit.strip('chinstrap', chin, [(Vector(p) - Vector(C1)).normalized() for p in chin], prof, M['strap']), True)  # (not on the far level: too thin to see there)
    # chin cup over the front of the chin
    cc = on_head(C1, np.array((0.0, 1.560, -0.110)) - np.array(C1), 0.0112); cn = (Vector(cc) - Vector(C1)).normalized()
    cm = kit.frame_y(Vector(cc) - cn * 0.002, cn, (0, 0, -1))
    add(kit.revolve('chincup', [(0.0, 0.0), (0.0205, 0.0), (0.0224, 0.002), (0.0222, 0.0048), (0.019, 0.0068), (0.0, 0.0073)], 20, cm, M['foam'], sx=1.3, sz=1.0), True)
    # side-release buckle on the left chin strap
    bi = len(chin) // 4; bpnt = chin[bi]; bt = (chin[bi + 1] - chin[bi - 1]).normalized(); bnn = (bpnt - Vector(C1)).normalized()
    bm_ = kit.frame_to(bpnt + bnn * 0.003, bnn, bt)
    add(kit.rbox('buckle', (0.024, 0.036, 0.0072), bm_, 0.0022, 2, M['polymer']))
    add(kit.rbox('buckle_tab', (0.018, 0.010, 0.0080), bm_ @ TM((0, 0.012, 0.0006)), 0.0012, 1, M['polymer']), True)
    for sx in (-1, 1): add(kit.rbox('buckle_side', (0.004, 0.012, 0.0084), bm_ @ TM((sx * 0.0115, -0.004, 0.0004)), 0.001, 1, M['polymer']), True)
    return P

def check(objs, tag='lod0'):
    hd = [('head%d' % t, kit.game_part('head%d' % t, 0 if tag == 'lod0' else 2)[0]) for t in range(6)]
    worst = 1e9
    for nm, d, p, hp in kit.clearance(objs, hd, below=1.545, with_hit=True):
        log('clearance %s / %s: %.1f mm at %s (hit %s)' % (tag, nm, d * 1000, p, hp)); worst = min(worst, d)
    return worst

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    p, nn = shell_at(PI, 1.806); log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    log('lod0 tris', kit.tris(lo))
    if FAST:
        check([lo]); fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'cover': 1.25, 'liner': 0.3, 'strap': 0.9, 'band': 1.0, 'polymer': 0.9, 'rubber': 0.6, 'foam': 0.6})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    l1 = kit.decimate(lo, ratio=0.33, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=1000, name=NAME + '_lod2'); kit.remove(l2c)
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    mat = kit.gltf_material(NAME, files)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        o.data.materials.clear(); o.data.materials.append(mat)
        for p in o.data.polygons: p.material_index = 0
        o.name = NAME + '_lod%d' % k; o.data.name = o.name; lods.append(o)
        log('lod%d: %d triangles' % (k, kit.tris(o)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'head': 1.0})
    check([lods[0]], 'lod0'); check([lods[2]], 'lod2')
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.70, -0.85), (0, 1.67, -0.02), 50), ('side', (0.85, 1.70, -0.01), (0, 1.67, -0.01), 50), ('back', (0, 1.72, 0.85), (0, 1.67, 0), 50),
     ('threequarter', (-0.55, 1.82, -0.66), (0, 1.66, -0.02), 50), ('below', (0.3, 1.36, -0.7), (0, 1.62, -0.02), 50)]

def fast_preview(H):
    kit.studio()
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME + '_fast', V, (700, 700), 32)
    kit.set_nation('extro'); kit.render_views(PREVIEW, NAME + '_fast_extro', [V[3]], (700, 700), 32)

def preview(H):
    kit.reset(); kit.studio()
    bpy.ops.import_scene.gltf(filepath=OUT)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(NAME + '_lod%d' % k)
    show(0)
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME, V, (900, 900), 96)
    for k in (1, 2):
        show(k); kit.render_views(PREVIEW, NAME + '_lod%d' % k, [V[3]], (600, 600), 64)

main()
