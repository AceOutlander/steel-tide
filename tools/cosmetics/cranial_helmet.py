# The Deck Crew cranial (Standard; worn by every flight-deck crew member): a flight-deck "cranial" helmet. A padded,
# quilted cloth skull cap with two hard half-shells (a front plate over the forehead and a back plate over the occiput,
# the cloth showing between and round them), large built-in ear defenders on the sides held in cloth straps, goggles
# with a wide elastic strap pushed up on the front plate, reflective tape on both plates, snaps, and a chin strap with a
# padded chin pad. Fictional design: no markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\cranial_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/cranial_helmet.glb (meshes cranial_helmet_lod0 / _lod1 / _lod2; material 0 = the parts in fixed
# colours (ear defenders, goggles, straps, reflective tape, snaps), baked; material '<name>_tint' = the cloth cap, the two
# plates and the ear-defender straps, same textures but baked pale: the game dyes them the wearer's flight-deck jersey
# colour (GEAR_ITEMS.cranial, gear.material(key, 'tint', nation, colour)); material '<name>_glass' = the goggle lens).
# Skinned 100% to the head bone. The colour is per job, not per nation, so there is no nation colourway.
#
# Modelled in game space round the real heads (all six, from assets/people): crown 1.802, forehead r 0.111 at y 1.70-1.72
# (r from the axis x = 0, z = -0.012), ears out to x 0.093 at y 1.66-1.68, back of the head r 0.107 at y 1.70.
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
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'cranial_helmet')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'cranial_helmet.glb')
NAME = 'cranial_helmet'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== shape (game space)
CEQ = (0.0, 1.700, -0.011)                     # centre of the cap's widest ring
RX, RZF, RZB, RY = 0.1095, 0.1310, 0.1280, 0.1225
NXZ, NY = 2.2, 2.3
CLOTH_T = 0.0058                               # the padded cloth
NC, NR = 56, 14                                # 28 quilted channels round the cap
RIM = [(0.0, 1.738), (0.55, 1.734), (0.85, 1.713), (1.05, 1.676), (1.25, 1.642), (1.9, 1.634), (2.5, 1.637), (PI, 1.641)]
PLATE_OFF, PLATE_T = 0.0010, 0.0042
CUP_C, CUP_Y, CUP_Z = None, 1.666, 0.002       # ear defenders: centre height and depth (x from the cap)

def rim_y(th):
    a = abs(wrapa(th))
    for (a0, y0), (a1, y1) in zip(RIM, RIM[1:]):
        if a <= a1: return lerp(y0, y1, sm((a - a0) / (a1 - a0)))
    return RIM[-1][1]

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def merid(th, m):
    R = sel(RX, RZF, RZB, th, NXZ)
    if m <= PI / 2:
        r = R * math.sin(m) ** (2 / NY) if m > 0 else 0.0; y = CEQ[1] + RY * math.cos(m) ** (2 / NY)
    else:
        d = m - PI / 2; y = CEQ[1] - d * RY * 0.9; r = R * (1 - 0.045 * sm(d / 0.9) ** 2)
    return np.array([r * math.sin(th), y, CEQ[2] - r * math.cos(th)])

def m_at(y):
    if y >= CEQ[1]: return math.acos(min(1.0, max(0.0, (y - CEQ[1]) / RY) ** (NY / 2)))
    return PI / 2 + (CEQ[1] - y) / (RY * 0.9)

def shell_at(th, y, out=0.0):
    m = m_at(y); e = 1e-4; p = merid(th, m)
    du = merid(th + e, m) - merid(th - e, m); dv = merid(th, m + e) - merid(th, max(0.0, m - e))
    n = Vector(np.cross(dv, du)).normalized()
    if n.dot(Vector(p) - Vector((0, 1.69, CEQ[2]))) < 0: n = -n
    return tuple(Vector(p) + n * out), tuple(n)

def shell_frame(th, y, out=0.0, up=(0, 1, 0)):
    p, n = shell_at(th, y, out); return kit.frame_to(p, n, up)

# the plates, in (th, y): the front plate over the forehead, the back plate over the occiput
def fp_lo(u): return rim_y(u) + 0.007
def fp_hi(u): return 1.8195 - 0.052 * (u / 1.02) ** 2
def bp_lo(u): return rim_y(PI + u) + 0.008
def bp_hi(u): return 1.8180 - 0.075 * (u / 1.12) ** 2
FP_T, BP_T = 1.02, 1.12

def on_plate(th, y, margin=0.004):
    """Is (th, y) under one of the plates (so the cloth is not puffed there)?"""
    a = wrapa(th)
    if abs(a) < FP_T + margin * 8 and fp_lo(a) - margin < y < fp_hi(max(-FP_T, min(FP_T, a))) + margin: return True
    b = wrapa(th - PI)
    if abs(b) < BP_T + margin * 8 and bp_lo(b) - margin < y < bp_hi(max(-BP_T, min(BP_T, b))) + margin: return True
    return False

def plate_pt(front, u, v, out=0.0):
    if front: return np.array(shell_at(u, lerp(fp_lo(u), fp_hi(u), v), out)[0])
    return np.array(shell_at(PI + u, lerp(bp_lo(u), bp_hi(u), v), out)[0])

def at(M, x, y, z=0.0): return M @ Vector((x, y, z))

# ================================================================== the six heads
HEADS = None
def heads():
    global HEADS
    if HEADS is None:
        HEADS = np.concatenate([kit.game_part('head%d' % t, 0)[0] for t in range(6)]); HEADS = HEADS[HEADS[:, 1] > 1.542]
    return HEADS

def on_head(c, d, off, cone=0.10):
    c = np.asarray(c, float); d = np.asarray(d, float); d = d / np.linalg.norm(d); P = heads() - c
    L = np.linalg.norm(P, axis=1); cosang = (P @ d) / np.maximum(L, 1e-9)
    k = cosang > math.cos(cone)
    far = (P[k] @ d).max() if k.any() else 0.08
    return c + d * (far + off)

# ================================================================== materials (procedural; baked onto one texture set)
# The dyed parts (cloth, plates, cup straps) are baked pale: the game multiplies them by the jersey colour.
def mats():
    M = {}
    def cloth(n):  # padded cotton-nylon twill, quilted in channels, sewn; pale so the dye shows true
        uv = n.sep(n.uvmap()); u, v = uv['X'], uv['Y']; o = n.coord()
        # quilting: a seam every channel (u runs 0..1 round the cap over 28 channels)
        fu = n.math('FRACT', n.math('MULTIPLY', u, 28.0)); du = n.math('MINIMUM', fu, n.math('SUBTRACT', 1.0, fu))
        seam = n.ramp(du, 1.0, 0.0, 0.0, 0.07)
        dash = n.ramp(n.math('SINE', n.math('MULTIPLY', v, 900.0)), 0.0, 1.0, 0.0, 0.6)
        stitch = n.math('MULTIPLY', n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', du, 0.05)), 1.0, 0.0, 0.0, 0.018), dash)
        # twill weave: fine diagonal ribs in object space (about 1 mm), plus slub noise
        p = n.sep(o); diag = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', p['X'], p['Y']), n.math('MULTIPLY', p['Z'], 0.6)), 7400.0))
        cross = n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', p['Y'], p['X']), 3100.0))
        weave = n.math('ADD', n.math('MULTIPLY', diag, 0.35), n.math('MULTIPLY', cross, 0.15))
        slub = n.noise(420, 4, 0.7); dirt = n.math('SUBTRACT', 1.0, n.ao(0.016, False, 12))
        grime = n.math('MULTIPLY', n.ramp(n.noise(18, 4, 0.6), 0.6, 1.2, 0.3, 0.7), n.math('ADD', dirt, 0.08))
        base = n.mix(n.math('MULTIPLY', slub, 0.6), (0.70, 0.70, 0.69), (0.80, 0.80, 0.79))
        col = n.mix(n.math('MULTIPLY', seam, 0.35), base, (0.45, 0.45, 0.44))
        col = n.mix(n.math('MULTIPLY', stitch, 0.85), col, (0.88, 0.88, 0.86))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', grime, 0.55), 0.6), col, (0.22, 0.2, 0.17))
        h = n.math('ADD', n.math('ADD', n.math('MULTIPLY', weave, 0.35), n.math('MULTIPLY', slub, 0.3)), n.math('SUBTRACT', n.math('MULTIPLY', stitch, 0.5), n.math('MULTIPLY', seam, 0.8)))
        return dict(color=col, rough=n.math('ADD', 0.86, n.math('MULTIPLY', slub, 0.08)), metal=0.0, normal=n.bump(h, 0.55, 0.0006))
    M['cloth'] = kit.material('cloth', cloth)
    def plate(n):  # the hard shells: painted moulding, semi-gloss, scuffed and grubby (pale: dyed by the game)
        o = n.coord(); dirt = n.math('SUBTRACT', 1.0, n.ao(0.02, False, 12))
        edge = n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.25, 0.8); chips = n.ramp(n.noise(110, 4, 0.65), 0.0, 1.0, 0.5, 0.64)
        wear = n.math('MULTIPLY', edge, chips)
        scr = n.ramp(n.noise(80, 2, 0.4, n.vmath('MULTIPLY', o, (1.0, 6.0, 1.0)), distortion=1.8), 0.0, 1.0, 0.72, 0.755)
        base = n.mix(n.noise(9, 3, 0.5), (0.80, 0.80, 0.79), (0.86, 0.86, 0.85))
        col = n.mix(n.math('MULTIPLY', wear, 0.9), base, (0.30, 0.30, 0.30))  # chipped through to the dark moulding
        col = n.mix(n.math('MULTIPLY', scr, 0.5), col, (0.55, 0.55, 0.54))
        grime = n.math('MULTIPLY', n.ramp(n.noise(22, 4, 0.6), 0.5, 1.2, 0.3, 0.7), n.math('ADD', dirt, 0.1))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', grime, 0.5), 0.55), col, (0.26, 0.24, 0.2))
        rough = n.math('ADD', n.math('ADD', 0.38, n.math('MULTIPLY', n.noise(40, 3), 0.08)), n.math('ADD', n.math('MULTIPLY', scr, 0.2), n.math('MULTIPLY', grime, 0.25)))
        h = n.math('SUBTRACT', n.math('MULTIPLY', n.noise(900, 2, 0.6), 0.12), n.math('MULTIPLY', scr, 0.25))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.35, 0.0005))
    M['plate'] = kit.material('plate', plate)
    def reflect(n):  # retro-reflective tape: glass beads, silver-white, grubby at the edges
        f = n.voronoi(1900); dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8)); g = n.noise(60, 3, 0.6)
        col = n.mix(f, (0.46, 0.47, 0.46), (0.58, 0.59, 0.58)); col = n.mix(n.math('MULTIPLY', n.math('ADD', dirt, n.math('MULTIPLY', g, 0.25)), 0.6), col, (0.2, 0.19, 0.17))
        return dict(color=col, rough=0.32, metal=0.0, normal=n.bump(f, 0.25, 0.0002))
    M['reflect'] = kit.material('reflect', reflect)
    def cup(n):  # ear defender shells: dark grey ABS with a fine stipple
        f = n.noise(1500, 2, 0.5); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        col = n.mix(n.math('MULTIPLY', edge, 0.35), n.mix(n.noise(30, 3), (0.034, 0.035, 0.037), (0.044, 0.045, 0.047)), (0.11, 0.11, 0.11))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.012, 0.012, 0.012))
        return dict(color=col, rough=n.math('ADD', 0.5, n.math('MULTIPLY', f, 0.1)), metal=0.0, normal=n.bump(f, 0.25, 0.0003))
    M['cup'] = kit.material('cup', cup)
    def cushion(n):  # leatherette seals, chin pad
        grain = n.voronoi(2600); g2 = n.noise(500, 4, 0.6); dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', g2, 0.4), (0.012, 0.012, 0.013), (0.02, 0.02, 0.021)); col = n.mix(n.math('MULTIPLY', dirt, 0.5), col, (0.005, 0.005, 0.005))
        return dict(color=col, rough=n.math('ADD', 0.45, n.math('MULTIPLY', grain, 0.2)), metal=0.0, normal=n.bump(grain, 0.3, 0.0003))
    M['cushion'] = kit.material('cushion', cushion)
    def rubber(n):  # goggle frame
        f = n.noise(400, 5, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 10))
        col = n.mix(n.math('MULTIPLY', dust, 0.6), n.mix(f, (0.014, 0.014, 0.015), (0.022, 0.022, 0.023)), (0.09, 0.088, 0.082))
        return dict(color=col, rough=n.math('ADD', 0.55, n.math('MULTIPLY', f, 0.2)), metal=0.0, normal=n.bump(n.noise(1500, 2, 0.5), 0.3, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def foam(n):
        f = n.noise(1800, 3, 0.7)
        return dict(color=n.mix(f, (0.012, 0.012, 0.012), (0.024, 0.024, 0.024)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(1600), 0.5, 0.0005))
    M['foam'] = kit.material('foam', foam)
    def elastic(n):  # the goggle strap: woven elastic, black with two grey edge stripes and a ribbed weave
        o = n.coord(); p = n.sep(o); uv = n.sep(n.uvmap()); v = uv['Y']
        rib = n.math('SINE', n.math('MULTIPLY', n.math('ADD', p['X'], p['Z']), 2400.0))
        stripe = n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', n.math('SUBTRACT', v, 0.5)), 0.38)), 1.0, 0.0, 0.0, 0.05)
        col = n.mix(stripe, n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.5), (0.014, 0.014, 0.015), (0.024, 0.024, 0.025)), (0.11, 0.11, 0.11))
        return dict(color=col, rough=0.88, metal=0.0, normal=n.bump(n.math('MULTIPLY', rib, 0.5), 0.35, 0.0004))
    M['elastic'] = kit.material('elastic', elastic)
    def strap(n):
        o = n.coord(); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2600.0))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.06), (0.016, 0.016, 0.017), (0.0, 0.0, 0.0))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', n.noise(1600, 1), 0.3)), 0.35, 0.0004))
    M['strap'] = kit.material('strap', strap)
    def metal(n):  # snaps, buckles
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.005, False, 8)); f = n.noise(60, 3)
        col = n.mix(n.math('MULTIPLY', dirt, 1.2), n.mix(f, (0.34, 0.34, 0.35), (0.44, 0.44, 0.45)), (0.06, 0.055, 0.05))
        return dict(color=col, rough=n.math('ADD', 0.3, n.math('MULTIPLY', dirt, 0.4)), metal=0.95, normal=None)
    M['metal'] = kit.material('metal', metal)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.02, 0.021, 0.022), (0.034, 0.035, 0.036)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(320), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    return M

TINTED = ('cloth', 'plate')

# ================================================================== the parts
CROWN = [None]

def build(M):
    P = []
    def add(o, small=False, tint=False):
        if small: kit.tag(o, 'detail', 1)
        if tint: kit.tag(o, 'tint', 1)
        P.append(o); return o
    # ---- the cloth cap: quilted channels (puffed between seams, flat under the plates), padded, lined inside
    G = np.zeros((NR, NC, 3)); UVc = np.zeros((NR, NC, 2))
    for j in range(NC):
        th = -PI + 2 * PI * j / NC; mr = m_at(rim_y(th))
        for i in range(NR):
            t = i / (NR - 1); m = mr * (0.5 * t + 0.5 * (1 - (1 - t) ** 1.7)); p = merid(th, m)
            y = p[1]; puff = 0.0 if (j % 2 == 0 or on_plate(th, y) or i == NR - 1) else 0.0019 * sm(t / 0.25)
            if puff:
                _, nn = shell_at(th, y); p = p + np.array(nn) * puff
            G[i, j] = p
    cap = kit.from_grid('cap', G, True, False, False, M['cloth'], center=(0, 1.69, CEQ[2])); cap.data.materials.append(M['liner'])
    s = kit.solidify(cap, CLOTH_T, -1.0); s.material_offset = 1; s.material_offset_rim = 0
    kit.apply(cap); kit.bevel_mod(cap, 0.0022, 1, 55); kit.apply(cap); add(cap, tint=True)
    # a binding round the cap's edge (the same cloth, folded over and stitched)
    ep = []
    for th in np.linspace(-PI, PI, 72, endpoint=False):
        y = rim_y(th); p, nn = shell_at(th, y); ep.append(Vector(p) - Vector(nn) * (CLOTH_T * 0.5) + Vector((0, 0.0012, 0)))
    ep = kit.resample(ep + [ep[0]], 0.014)[:-1]; ep.append(ep[0])
    add(kit.sweep('binding', ep, 0.0038, 6, M['cloth'], caps=False), tint=True)
    # ---- the plates: rounded-corner shells with real thickness, laid on the cloth
    for front, T in ((True, FP_T), (False, BP_T)):
        pl = kit.sheet('fplate' if front else 'bplate', lambda u, v, f=front: plate_pt(f, u, v, PLATE_OFF), -T, T, 0.0, 1.0, 22, 6, M['plate'], p=5, center=(0, 1.69, CEQ[2]))
        kit.solidify(pl, PLATE_T, 1.0); kit.apply(pl); kit.bevel_mod(pl, 0.0016, 1, 40); kit.apply(pl); kit.sharp_by_angle(pl, 50); add(pl, tint=True)
    # reflective tape: two strips across the back plate, an upright strip each side of the front plate
    def tape(name, fn, u0, u1, v0, v1, nu, nv):
        tp = kit.sheet(name, fn, u0, u1, v0, v1, nu, nv, M['reflect'], p=8, center=(0, 1.69, CEQ[2])); kit.solidify(tp, 0.0006, 1.0); kit.apply(tp); kit.sharp_by_angle(tp, 30); add(tp)
    for vy in (0.34, 0.62):
        tape('btape', lambda u, v: plate_pt(False, u, v, PLATE_OFF + PLATE_T - 0.0002), -0.86, 0.86, vy - 0.075, vy + 0.075, 18, 2)
    for sx in (-1, 1):
        tape('ftape', lambda u, v: plate_pt(True, u, v, PLATE_OFF + PLATE_T - 0.0002), sx * 0.80 - 0.07, sx * 0.80 + 0.07, 0.10, 0.62, 2, 6)
    # snaps holding the plates to the cap
    for front, pts in ((True, [(-0.92, 0.25), (0.92, 0.25)]), (False, [(-1.0, 0.25), (1.0, 0.25), (-0.5, 0.88), (0.5, 0.88)])):
        for u, v in pts:
            p = plate_pt(front, u, v, PLATE_OFF + PLATE_T); q = plate_pt(front, u, v, 0.0); nn = Vector(p - q).normalized()
            add(kit.revolve('snap', [(0.0, -0.0006), (0.0058, -0.0006), (0.0062, 0.0006), (0.0050, 0.0018), (0.0, 0.0022)], 14, kit.frame_y(Vector(p), nn, (0, 1, 0)), M['metal']), True)
    # ---- the ear defenders: an oval cup with a leatherette seal, on the cloth over each ear, held by a cloth strap
    CUPS = {}
    for sx in (-1, 1):
        p, nn = shell_at(sx * PI / 2, CUP_Y); base = Vector(p) + Vector((0, 0, CUP_Z))
        ax = Vector((sx, 0, 0)); cm = kit.frame_y(base, ax, (0, 1, 0)); CUPS[sx] = cm
        add(kit.revolve('seal%d' % sx, [(0.0274, 0.0000), (0.0359, 0.0000), (0.0393, 0.0028), (0.0408, 0.0083), (0.0388, 0.0127), (0.0331, 0.0141), (0.0274, 0.0134)], 24, cm, M['cushion'], sx=0.80, sz=1.0))
        add(kit.revolve('cup%d' % sx, [(0.0000, 0.0127), (0.0393, 0.0127), (0.0424, 0.0165), (0.0431, 0.0237), (0.0410, 0.0330), (0.0342, 0.0396), (0.0205, 0.0431), (0.0000, 0.0440)], 28, cm, M['cup'], sx=0.80, sz=1.0))
        add(kit.revolve('cupring%d' % sx, [(0.0388, 0.0141), (0.0435, 0.0141), (0.0435, 0.0174), (0.0388, 0.0174)], 32, cm, M['cup'], sx=0.80, sz=1.0), True)
        # the cloth strap over the cup: from the cap above, over the cup's crown, down under it
        # (the cup frame: local y = out from the head, local z = up, local x = along the head; the strap runs up and over)
        pts, nrm = [], []
        for k in range(15):
            a = -1.30 + 2.6 * k / 14
            loc = Vector((0.0, 0.0086 + 0.0372 * math.cos(a), math.sin(a) * 0.0472)); pts.append(cm @ loc)
            nrm.append((cm.to_3x3() @ Vector((0.0, math.cos(a), math.sin(a)))).normalized())
        add(kit.strip('cupstrap%d' % sx, pts, nrm, kit.band_profile(0.019, 0.0022, 0.5, 0.0006), M['cloth']), tint=True)
        CUPS[sx] = (cm, pts[0], pts[-1])
    # ---- the goggles, pushed up on the front plate: a moulded frame, foam backing, a wide lens, vents, and the strap
    GOG = goggles_outline()
    def gsurf(u, y, out):  # on the front plate's outer face
        return shell_at(u, y, PLATE_OFF + PLATE_T + out)
    # foam backing: a slab between the plate and the frame
    ring = [gsurf(u, y, 0.0) for u, y in GOG]; nrm_ = [Vector(r[1]) for r in ring]; pts_ = [Vector(r[0]) for r in ring]
    add(kit.ring_strip('gfoam', [p + n * 0.0032 for p, n in zip(pts_, nrm_)], nrm_, [(-0.006, -0.0032), (0.006, -0.0032), (0.0065, 0.0032), (-0.0065, 0.0032)], M['foam']))
    # the frame: a rounded rubber rim round the lens
    prof = [(-0.0075, 0.0), (0.0062, 0.0), (0.0072, 0.0045), (0.0060, 0.0115), (0.0030, 0.0150), (-0.0035, 0.0150), (-0.0068, 0.0110), (-0.0080, 0.0045)]
    add(kit.ring_strip('gframe', [p + n * 0.0062 for p, n in zip(pts_, nrm_)], nrm_, prof, M['rubber']))
    # vents along the frame's top
    for u in np.linspace(-0.45, 0.45, 6):
        p, nn = gsurf(u, gog_y(u, 1.0) + 0.001, 0.0178)
        add(kit.rbox('gvent', (0.011, 0.0028, 0.0022), kit.frame_to(Vector(p), nn, (0, 1, 0)), 0.0007, 1, M['foam']), True)
    # strap: from the frame's sides round the head over the cap (and over the back plate), with a slide buckle at the back
    sp, sn = [], []
    U0 = GOG_W + 0.06
    for th in np.linspace(U0, 2 * PI - U0, 40):
        a = wrapa(th); y = lerp(1.790, 1.760, sm((abs(a) - 0.9) / 1.6)); out = PLATE_OFF + PLATE_T + 0.0009
        if not on_plate(th, y, 0.012): out = max(0.0026, out - 0.0028 * sm(min(abs(abs(a) - FP_T - 0.25), abs(abs(wrapa(a - PI)) - BP_T - 0.15)) / 0.15))
        p, nn = shell_at(th, y, out); sp.append(Vector(p)); sn.append(Vector(nn))
    add(kit.strip('gstrap', sp, sn, kit.band_profile(0.030, 0.0018, 0.4, 0.0004), M['elastic']))
    for sx in (-1, 1):  # the strap's ends looped through the frame's side clips
        p, nn = gsurf(sx * (GOG_W + 0.02), 1.790, 0.0045)
        add(kit.rbox('gclip', (0.012, 0.034, 0.008), kit.frame_to(Vector(p), nn, (0, 1, 0)), 0.002, 2, M['rubber']))
    p, nn = shell_at(PI, 1.760, PLATE_OFF + PLATE_T + 0.0026)
    bm_ = kit.frame_to(Vector(p), nn, (0, 1, 0))
    add(kit.rbox('slide', (0.036, 0.036, 0.0045), bm_, 0.0016, 2, M['rubber'])); add(kit.rbox('slidebar', (0.030, 0.006, 0.003), bm_ @ TM((0, 0, 0.0032)), 0.0009, 1, M['rubber']), True)
    # ---- the chin strap: from the cap in front of each cup, down the jaw to a padded chin pad; a buckle on the left
    C1 = np.array((0.0, 1.625, -0.015)); w_, h_ = 0.016, 0.0021
    prof = [(-w_ / 2, 0.0), (w_ / 2, 0.0), (w_ / 2, h_ * 0.6), (w_ * 0.42, h_), (-w_ * 0.42, h_), (-w_ / 2, h_ * 0.6)]
    CC = np.array((0.0, 1.600, -0.040))
    def cdir(u, v):
        b = lerp(-1.0, -0.38, (v + 1) / 2); a = u * 0.5; return np.array((math.sin(a) * math.cos(b), math.sin(b), -math.cos(a) * math.cos(b)))
    for sx in (-1, 1):
        A0, _ = shell_at(sx * 1.12, 1.668, -CLOTH_T - 0.001); A0 = Vector(A0)
        E_ = Vector(on_head(CC, cdir(sx * 1.0, 0.0), 0.0120))
        way = [A0] + [Vector(on_head(C1, np.array(A0.lerp(E_, t)) - C1, 0.0135 + 0.001 * t)) for t in (0.3, 0.6, 0.85)] + [E_]
        pts = kit.resample(kit.bezier_path(way, 5), 0.007)
        add(kit.strip('chin', pts, [(Vector(p) - Vector(C1)).normalized() for p in pts], prof, M['strap']), True)
        if sx < 0:
            bpos = Vector(on_head(C1, np.array(A0.lerp(E_, 0.55)) - C1, 0.0135)); bn = (bpos - Vector(C1)).normalized(); tg = (E_ - A0).normalized()
            add(kit.rbox('buckle', (0.022, 0.026, 0.0055), kit.frame_to(bpos + bn * 0.0015, bn, tg), 0.0016, 2, M['metal']), True)
    nu_, nv_ = 10, 5; OUTG = np.zeros((nv_ + 1, nu_ + 1, 3)); ING = np.zeros_like(OUTG)
    for i in range(nv_ + 1):
        for j in range(nu_ + 1):
            a, b = -1 + 2 * j / nu_, -1 + 2 * i / nv_; m_ = max(abs(a), abs(b)); q = (abs(a) ** 3 + abs(b) ** 3) ** (1 / 3)
            if q > 0: a, b = a * m_ / q, b * m_ / q
            d = cdir(a, b); hp = on_head(CC, d, 0.0102); ING[i, j] = hp; OUTG[i, j] = hp + d / np.linalg.norm(d) * (0.0065 * (1 - 0.4 * m_ ** 3))
    add(slab('chinpad', OUTG, ING, M['cushion']))
    CROWN[0] = shell_at(PI - 0.62, 1.790, PLATE_OFF + PLATE_T)
    return P

# the goggles' outline on the front plate, in (u, y): a wide lens, deeper at the sides, notched over the nose bridge
GOG_W, GOG_Y = 0.62, 1.789
def gog_y(u, side):  # side 0: bottom edge, 1: top edge
    a = abs(u) / GOG_W
    if side: return GOG_Y + 0.0205 - 0.004 * a * a
    return GOG_Y - 0.0185 + 0.0035 * a * a + 0.0055 * math.exp(-(u / 0.09) ** 2)

def goggles_outline(n=40):
    out = []; m = n // 2
    for k in range(m): u = -GOG_W + 2 * GOG_W * (k + 0.5) / m; out.append((u, gog_y(u, 0)))
    for k in range(4): out.append((GOG_W + 0.012 * math.sin(PI * (k + 1) / 5), lerp(gog_y(GOG_W, 0), gog_y(GOG_W, 1), (k + 1) / 5)))
    for k in range(m): u = GOG_W - 2 * GOG_W * (k + 0.5) / m; out.append((u, gog_y(u, 1)))
    for k in range(4): out.append((-GOG_W - 0.012 * math.sin(PI * (k + 1) / 5), lerp(gog_y(-GOG_W, 1), gog_y(-GOG_W, 0), (k + 1) / 5)))
    return out

def slab(name, OUTG, ING, mat, UV=None):
    nr, nc = OUTG.shape[:2]; bm = bmesh.new(); lay = bm.loops.layers.uv.new('param')
    V = [[[bm.verts.new(kit.B(G_[i, j])) for j in range(nc)] for i in range(nr)] for G_ in (OUTG, ING)]
    uv = (lambda i, j: tuple(UV[i, j])) if UV is not None else (lambda i, j: (j / max(1, nc - 1), i / max(1, nr - 1)))
    def face(vs, ij):
        try: f = bm.faces.new(vs)
        except ValueError: return
        for l, (i, j) in zip(f.loops, ij): l[lay].uv = uv(i, j)
    for i in range(nr - 1):
        for j in range(nc - 1):
            q = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            face([V[0][a][b] for a, b in q], q); face([V[1][a][b] for a, b in reversed(q)], list(reversed(q)))
    ring = [(i, 0) for i in range(nr)] + [(nr - 1, j) for j in range(1, nc)] + [(i, nc - 1) for i in range(nr - 2, -1, -1)] + [(0, j) for j in range(nc - 2, 0, -1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        face([V[0][a[0]][a[1]], V[0][b[0]][b[1]], V[1][b[0]][b[1]], V[1][a[0]][a[1]]], [a, b, b, a])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new(name, me)); ob.data.materials.append(mat); return ob

def lens(M_glass, lod):
    """The goggle lens: a thin curved sheet inside the frame (the glass material)."""
    nu, nv = (20, 4) if lod == 0 else (10, 2) if lod == 1 else (6, 1)
    P = np.zeros((2, nv + 1, nu + 1, 3))
    for i in range(nv + 1):
        for j in range(nu + 1):
            u = -GOG_W - 0.004 + 2 * (GOG_W + 0.004) * j / nu; y = lerp(gog_y(u, 0) - 0.002, gog_y(u, 1) + 0.002, i / nv)
            for k, off in enumerate((0.0126, 0.0141)): P[k, i, j] = shell_at(u, y, PLATE_OFF + PLATE_T + off)[0]
    bm = bmesh.new(); lay = bm.loops.layers.uv.new('UVMap')
    V = [[[bm.verts.new(kit.B(P[k, i, j])) for j in range(nu + 1)] for i in range(nv + 1)] for k in range(2)]
    for i in range(nv):
        for j in range(nu):
            q = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            for k, qq in ((1, q), (0, tuple(reversed(q)))):
                f = bm.faces.new([V[k][a][b] for a, b in qq])
                for l, (a, b) in zip(f.loops, qq): l[lay].uv = (b / nu, a / nv)
    me = bpy.data.meshes.new(NAME + '_lens%d' % lod); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new(NAME + '_lens%d' % lod, me)); ob.data.materials.append(M_glass); return ob

def face_attr(ob, key):
    a = ob.data.attributes.get(key); vals = [0] * len(ob.data.polygons)
    if a: a.data.foreach_get('value', vals)
    return vals

def check(lods):
    for k, hl in ((0, 0), (2, 2)):
        hd = [('head%d' % t, kit.game_part('head%d' % t, hl)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lods[k]], hd, below=1.545, with_hit=True):
            log('clearance lod%d / %s: %.1f mm at %s (hit %s)' % (k, nm, d * 1000, p, hp))

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    p, nn = CROWN[0]; log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo)
    log('lod0 opaque tris', kit.tris(lo))
    if FAST:
        gm = kit.gltf_material('fastglass', color=(0.2, 0.22, 0.22), rough=0.03, alpha=0.4); g = lens(gm, 0)
        check([lo, lo, lo]); fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'cloth': 1.0, 'plate': 1.0, 'reflect': 1.2, 'cup': 1.0, 'cushion': 0.8, 'rubber': 1.0, 'foam': 0.6, 'elastic': 0.9, 'strap': 0.7, 'metal': 1.0, 'liner': 0.3})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, clean_tagged=True)
    files = kit.write_maps(maps, WORK, NAME)
    # material 0: the parts in fixed colours; material 1 '<name>_tint': cloth and plates, dyed by the game (same textures)
    mat = kit.gltf_material(NAME, files); tm = mat.copy(); tm.name = NAME + '_tint'
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(tm)
    tv = face_attr(lo, 'tint'); lo.data.polygons.foreach_set('material_index', [1 if v else 0 for v in tv])
    l1 = kit.decimate(lo, ratio=0.33, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=880, name=NAME + '_lod2x'); kit.remove(l2c)
    c = kit.B((0, 1.69, CEQ[2]))
    for v in l2.data.vertices:  # the far head is coarse: 2 % more room round the head's centre (unseen at that distance)
        if kit.G(v.co)[1] > 1.56: v.co = c + (v.co - c) * 1.02
    for o in (l1, l2): kit.sharp_by_angle(o, 55)
    glassm = kit.gltf_material(NAME + '_glass', color=(0.2, 0.22, 0.22), rough=0.03, metal=0.0, alpha=0.4)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        g = lens(glassm, k); o2 = kit.join([o, g], NAME + '_lod%d' % k); lods.append(o2)
        a = o2.data.attributes.get('tint')
        if a: o2.data.attributes.remove(a)
        log('lod%d: %d triangles (%d dyed)' % (k, kit.tris(o2), sum(1 for t in o2.data.loop_triangles if o2.data.polygons[t.polygon_index].material_index == 1)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'head': 1.0})
    check(lods)
    kit.export_glb(OUT, lods, rig)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.70, -0.85), (0, 1.69, -0.02), 50), ('side', (0.85, 1.70, -0.01), (0, 1.69, -0.01), 50), ('back', (0, 1.74, 0.85), (0, 1.68, 0), 50),
     ('threequarter', (-0.55, 1.84, -0.66), (0, 1.69, -0.02), 50), ('top', (0.25, 2.35, -0.35), (0, 1.74, 0), 50)]

def set_tint(color):
    """Previews: multiply the dyed materials by a jersey colour, as the game does."""
    for nm in TINTED:
        m = bpy.data.materials.get(nm)
        if not m: continue
        P = kit.PBR[m.name]; nt = m.node_tree; b = P['bsdf']
        mul = nt.nodes.get('__tint') or nt.nodes.new('ShaderNodeMix')
        if mul.name != '__tint':
            mul.name = '__tint'; mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
            nt.links.new(P['color'], [s for s in mul.inputs if s.name == 'A' and s.enabled][0]); nt.links.new([s for s in mul.outputs if s.enabled][0], kit.sock(b.inputs, 'Base Color'))
        [s for s in mul.inputs if s.name == 'B' and s.enabled][0].default_value = tuple(color) + (1.0,)

def fast_preview(H):
    kit.studio()
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    set_tint(kit.srgb(0xd9ad18)); kit.render_views(PREVIEW, NAME + '_fast', V, (700, 700), 32)
    set_tint(kit.srgb(0xb32d24)); kit.render_views(PREVIEW, NAME + '_fast_red', [V[3]], (700, 700), 32)

def preview(H):
    kit.reset(); kit.studio()
    bpy.ops.import_scene.gltf(filepath=OUT)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    def show(k):
        for o in meshes: o.hide_render = not o.name.startswith(NAME + '_lod%d' % k)
    show(0)
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME, V[:4], (900, 900), 96)
    for k in (1, 2):
        show(k); kit.render_views(PREVIEW, NAME + '_lod%d' % k, [V[3]], (600, 600), 64)

main()
