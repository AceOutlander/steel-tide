# The Bridge Officer's peaked cap (Epic): a naval officer's combination cap. A white cloth crown stretched over a
# stiffener (a taut top with a slight saddle, higher at the front, piping round its edge, a fine twill weave, soft gathers
# where the side cloth meets the band, two stitched eyelets each side), a black mohair band with a ribbed braid texture,
# a glossy black patent peak with a bound edge and a row of gold embroidered oak leaves along it, a gold braided chin
# strap across the front of the band held by two small gold buttons, and a gold embroidered cap badge on the front of the
# band rising onto the crown: an anchor inside a laurel wreath under a five-pointed star on an oval of the nation's cloth.
# The badge is a FICTIONAL emblem (no real navy's insignia). A leather sweatband and a satin lining inside.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\officer_cap.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/officer_cap.glb (meshes officer_cap_lod0 / _lod1 / _lod2, one baked material; the badge, the gold
# relief, buttons and eyelets are left off the far level) and officer_cap_extro.webp (the Extro colourway: only the badge's
# backing changes, to the nation's cloth; the crown stays white for both). Skinned 100 % to the head bone.
#
# Sits level, low on the brow: the band's lower edge at y 1.742 all round (about 33 mm above the eyebrows), so the hair
# shows below it at the sides and back. Its inside is fitted to the six real heads (assets/people head0..5) at the band's
# height, 10.5 mm out; a last pass (enforce) moves out anything closer than 9.8 mm along the clearance check's own rays.
import sys, os, math, tempfile, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import kit
from kit import TM, log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'officer_cap')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'officer_cap.glb')
NAME = 'officer_cap'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== shape (game space)
ZA = -0.012                                    # the head's vertical axis (x = 0, z = ZA)
CLR = 0.0105
BAND_BOT, BAND_TOP = 1.742, 1.787              # the band: 45 mm of black braid
BAND_T = 0.0036                                # band + stiffener + sweatband
NC = 56                                        # columns round the cap
TH = -PI + 2 * PI * np.arange(NC) / NC

def heads(lods=(0,)):
    return np.concatenate([kit.game_part('head%d' % t, l)[0] for t in range(6) for l in lods])

RIN = {}
def r_in(th):
    """The band's inside (radius from the axis) at angle th: the widest of the six heads at the band's height, 10.5 mm out,
    smoothed into a clean oval."""
    if not RIN:
        P = heads(); P = P[(P[:, 1] > BAND_BOT - 0.006) & (P[:, 1] < BAND_TOP + 0.004)]
        hr = np.hypot(P[:, 0], P[:, 2] - ZA); ang = np.arctan2(P[:, 0], -(P[:, 2] - ZA)); R = np.zeros(NC)
        for j, t in enumerate(TH):
            da = np.arctan2(np.sin(ang - t), np.cos(ang - t)); k = np.abs(da) < 0.09; R[j] = (hr[k] * np.cos(da[k])).max() + CLR
        J = [(NC - j) % NC for j in range(NC)]; R = np.maximum(R, R[J])
        for _ in range(2): R = np.array([max(R[(j + d) % NC] for d in (-2, -1, 0, 1, 2)) for j in range(NC)])
        for _ in range(3): R = np.array([sum(R[(j + d) % NC] for d in (-2, -1, 0, 1, 2)) / 5 for j in range(NC)])
        RIN['r'] = R; log('band inside: front %.4f, side %.4f, back %.4f' % (R[NC // 2], R[NC * 3 // 4], R[0]))
    f = (wrapa(th) + PI) / (2 * PI) * NC; j0 = int(math.floor(f)) % NC; t = f - math.floor(f)
    return RIN['r'][j0] * (1 - t) + RIN['r'][(j0 + 1) % NC] * t

def r_out(th): return r_in(th) + BAND_T

def cyl(th, y, r): return np.array([r * math.sin(th), y, ZA - r * math.cos(th)])

def band_pt(th, y, off=0.0):
    """On the band's outer face (with its outward normal)."""
    e = 0.003; p = cyl(th, y, r_out(th)); t = cyl(th + e, y, r_out(th + e)) - cyl(th - e, y, r_out(th - e))
    n = np.cross(np.array((0, 1.0, 0)), t); n /= np.linalg.norm(n)
    if np.dot(n, p - np.array((0, y, ZA))) < 0: n = -n
    return p + n * off, n

# the crown: its edge (the piping) and the side cloth between the band and the edge
def y_edge(th):
    c, s = math.cos(th), math.sin(th)
    return 1.8355 + 0.0205 * ((1 + c) / 2) ** 2 + 0.0045 * ((1 - c) / 2) ** 2 - 0.0040 * s * s

def r_edge(th):
    c = math.cos(th); return r_out(th) + 0.0305 + 0.0120 * max(0.0, c) ** 1.3 + 0.002 * max(0.0, -c)

def gus(th, t):
    """The side cloth at angle th, t = 0 at the band's top to 1 at the piping: a concave quadratic curve (it rises steeply
    from the band, then flares out to the edge)."""
    p0 = (r_out(th) - 0.0012, BAND_TOP - 0.0035); p2 = (r_edge(th) - 0.0012, y_edge(th) - 0.0028)
    p1 = (lerp(p0[0], p2[0], 0.30), lerp(p0[1], p2[1], 0.68))
    r = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]; y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
    return r, y

def gus_t(th, y):
    lo, hi = 0.0, 1.0
    for _ in range(30):
        m = (lo + hi) / 2
        if gus(th, m)[1] < y: lo = m
        else: hi = m
    return (lo + hi) / 2

def fold(th, t):  # soft gathers in the side cloth, mostly at the sides and back, none at the band or the edge
    return 0.0011 * math.sin(th * 9 + 0.6 * math.sin(th * 3)) * math.sin(PI * t) ** 1.5 * (0.35 + 0.65 * math.sin(th) ** 2 + 0.3 * max(0.0, -math.cos(th)))

def front_pt(a, b, h=0.0):
    """The front of the cap for the badge: a = metres along the band from its middle, b = height; on the band below its top
    edge, on the side cloth above it. Returns (point h out along the normal, normal)."""
    def s(a_, b_):
        th = a_ / r_out(0.0)
        if b_ <= BAND_TOP: return cyl(th, b_, r_out(th))
        r, _ = gus(th, gus_t(th, b_)); return cyl(th, b_, r)
    e = 0.0004; p = s(a, b); da = s(a + e, b) - s(a - e, b); db = s(a, b + e) - s(a, b - e)
    n = np.cross(db, da); n /= np.linalg.norm(n)
    if np.dot(n, p - np.array((0, b, ZA))) < 0: n = -n
    return p + n * h, n

# the peak (visor)
TP = 1.30                                      # half span round the band (radians)
ROOT_Y = BAND_BOT + 0.0012
def depth(th): return 0.0585 * max(0.0, 1 - (abs(th) / TP) ** 2.4) ** 0.55
def droop(th, s): return 0.50 - 0.16 * (th / TP) ** 2 + 4.2 * s       # angle below the horizontal; it curves down toward the edge

def peak_pt(th, t, out=0.0):
    """The peak's upper face at angle th, t = 0 at the root to 1 at the edge (out: metres along its upward normal)."""
    p, n = band_pt(th, ROOT_Y); p = p.copy(); D = depth(th); steps = 10; ds = D * t / steps; nrm = None
    for k in range(steps):
        a = droop(th, ds * (k + 0.5)); d = n * math.cos(a) - np.array((0, 1.0, 0)) * math.sin(a); p = p + d * ds
    a = droop(th, D * t); d = n * math.cos(a) - np.array((0, 1.0, 0)) * math.sin(a)
    side = np.cross(np.array((0, 1.0, 0)), n); up = np.cross(d, side); up /= np.linalg.norm(up)
    if up[1] < 0: up = -up
    return p + up * out, up

# ================================================================== materials (procedural; baked onto one texture set)
BACKING = {'aethia': 0x1d2738, 'extro': 0x1c251f}
def mats():
    M = {}
    def cloth(n):  # white gabardine: a fine twill, a little sheen, faint soiling where hands lift the cap
        o = n.coord(); p = n.sep(o)
        tw = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', p['X'], p['Y']), n.math('MULTIPLY', p['Z'], 0.8)), 7800.0))
        cr = n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', p['Y'], p['X']), 3200.0))
        slub = n.noise(500, 4, 0.7); dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 12))
        grime = n.math('MULTIPLY', n.ramp(n.noise(30, 4, 0.6), 0.3, 1.0, 0.35, 0.7), n.math('ADD', n.math('MULTIPLY', dirt, 0.9), 0.04))
        base = n.mix(n.math('MULTIPLY', slub, 0.5), (0.80, 0.80, 0.78), (0.86, 0.86, 0.84))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', grime, 0.35), 0.4), base, (0.55, 0.54, 0.50))
        h = n.math('ADD', n.math('MULTIPLY', tw, 0.35), n.math('ADD', n.math('MULTIPLY', cr, 0.1), n.math('MULTIPLY', slub, 0.25)))
        return dict(color=col, rough=n.math('ADD', 0.62, n.math('MULTIPLY', n.noise(30, 2), 0.1)), metal=0.0, normal=n.bump(h, 0.35, 0.0004))
    M['cloth'] = kit.material('cloth', cloth)
    def lining(n):  # ivory satin lining
        f = n.noise(180, 3, 0.5)
        return dict(color=n.mix(f, (0.62, 0.58, 0.48), (0.68, 0.64, 0.54)), rough=0.35, metal=0.0, normal=n.bump(n.noise(40, 2), 0.2, 0.001))
    M['lining'] = kit.material('lining', lining)
    def braid(n):  # the band: black mohair braid, fine horizontal ribs, a soft fuzzy sheen
        o = n.coord(); p = n.sep(o); rib = n.math('SINE', n.math('MULTIPLY', p['Z'], 2 * PI / 0.00115))  # Blender z = game y
        fuzz = n.noise(2200, 3, 0.7); g = n.noise(90, 3, 0.6); dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.35), n.mix(g, (0.010, 0.010, 0.011), (0.016, 0.016, 0.017)), (0.004, 0.004, 0.004))
        col = n.mix(n.math('MULTIPLY', n.ramp(fuzz, 0.0, 1.0, 0.6, 0.85), 0.5), col, (0.04, 0.04, 0.042))
        col = n.mix(n.math('MULTIPLY', dirt, 0.4), col, (0.003, 0.003, 0.003))
        return dict(color=col, rough=n.math('ADD', 0.64, n.math('MULTIPLY', n.noise(40, 2), 0.1)), metal=0.0, normal=n.bump(n.math('ADD', rib, n.math('MULTIPLY', fuzz, 0.3)), 0.55, 0.0004))
    M['braid'] = kit.material('braid', braid)
    def leather(n):  # the sweatband: tan leather with a fine grain and a stitched line
        grain = n.voronoi(2400); g2 = n.noise(500, 4, 0.6)
        col = n.mix(n.math('MULTIPLY', g2, 0.5), (0.20, 0.11, 0.05), (0.26, 0.15, 0.07))
        return dict(color=col, rough=n.math('ADD', 0.45, n.math('MULTIPLY', grain, 0.2)), metal=0.0, normal=n.bump(grain, 0.3, 0.0003))
    M['leather'] = kit.material('leather', leather)
    def patent(n):  # the peak: glossy black patent leather, a faint orange peel in the lacquer
        f = n.noise(1400, 2, 0.5); dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        col = n.mix(n.math('MULTIPLY', dirt, 0.4), (0.006, 0.006, 0.0065), (0.002, 0.002, 0.002))
        return dict(color=col, rough=n.math('ADD', 0.07, n.math('MULTIPLY', n.noise(60, 3), 0.05)), metal=0.0, normal=n.bump(f, 0.08, 0.0003))
    M['patent'] = kit.material('patent', patent)
    def binding(n):  # the peak's bound edge: the same leather folded over and stitched, a little less glossy
        o = n.coord(); st = n.ramp(n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.sep(o)['X'], n.sep(o)['Y']), 1500.0)), 0.0, 1.0, 0.3, 0.8)
        return dict(color=(0.005, 0.005, 0.0055), rough=n.math('ADD', 0.16, n.math('MULTIPLY', st, 0.12)), metal=0.0, normal=n.bump(st, 0.25, 0.0003))
    M['binding'] = kit.material('binding', binding)
    def gold(n):  # gold bullion embroidery: twisted metal thread, laid in satin stitch, darker in the gaps
        o = n.coord(); p = n.sep(o)
        tw = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', n.math('MULTIPLY', p['X'], 0.75), n.math('MULTIPLY', p['Z'], 0.65)), n.math('MULTIPLY', p['Y'], 0.4)), 2 * PI / 0.00062))
        twist = n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', n.math('MULTIPLY', p['Z'], 0.8), n.math('MULTIPLY', p['X'], 0.5)), 2 * PI / 0.00031))
        g = n.noise(300, 3, 0.6); gap = n.math('SUBTRACT', 1.0, n.ao(0.0015, False, 8))
        base = n.mix(g, (0.74, 0.50, 0.17), (0.92, 0.68, 0.28))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', tw, 1.0), 0.18), base, (0.45, 0.28, 0.08))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', gap, 1.4), 0.8), col, (0.10, 0.06, 0.02))
        h = n.math('ADD', n.math('MULTIPLY', tw, 0.7), n.math('MULTIPLY', twist, 0.25))
        return dict(color=col, rough=n.math('ADD', 0.27, n.math('MULTIPLY', g, 0.1)), metal=1.0, normal=n.bump(h, 0.6, 0.00025))
    M['gold'] = kit.material('gold', gold)
    def goldmetal(n):  # buttons: polished gilt metal
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.003, False, 8)); f = n.noise(80, 3)
        col = n.mix(n.math('MULTIPLY', dirt, 1.0), n.mix(f, (0.84, 0.60, 0.22), (0.95, 0.72, 0.32)), (0.25, 0.15, 0.05))
        return dict(color=col, rough=n.math('ADD', 0.16, n.math('MULTIPLY', f, 0.08)), metal=1.0, normal=None)
    M['goldmetal'] = kit.material('goldmetal', goldmetal)
    def strapgold(n):  # the chin strap: flat braided gold lace (a herringbone weave)
        o = n.coord(); p = n.sep(o); uv = n.sep(n.uvmap()); u = uv['X']
        across = n.math('ABSOLUTE', n.math('SUBTRACT', u, 0.5))
        hb = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', p['X'], 1.0), n.math('MULTIPLY', p['Y'], 1.0)), 2 * PI / 0.0016))
        hb2 = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', p['X'], -1.0), n.math('MULTIPLY', p['Z'], 1.0)), 2 * PI / 0.0016))
        side = n.math('GREATER_THAN', n.math('SUBTRACT', u, 0.5), 0.0)
        weave = n.mix(side, hb, hb2, 'FLOAT')
        edge = n.ramp(across, 0.0, 1.0, 0.36, 0.42)
        base = n.mix(n.noise(200, 3), (0.76, 0.52, 0.18), (0.90, 0.66, 0.27))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', weave, 1.0), 0.2), base, (0.40, 0.25, 0.07))
        col = n.mix(n.math('MULTIPLY', edge, 0.5), col, (0.55, 0.36, 0.11))
        return dict(color=col, rough=0.3, metal=1.0, normal=n.bump(n.math('ADD', weave, n.math('MULTIPLY', edge, 1.5)), 0.5, 0.0003))
    M['strapgold'] = kit.material('strapgold', strapgold)
    def backing(n):  # the badge's oval of the nation's cloth (a fine wool)
        nat = kit.nation_value(n); f = n.noise(1600, 3, 0.7)
        col = n.mix(nat, kit.srgb(BACKING['aethia']), kit.srgb(BACKING['extro'])); col = n.mix(n.math('MULTIPLY', f, 0.3), col, (0.0, 0.0, 0.0))
        return dict(color=col, rough=0.85, metal=0.0, normal=n.bump(f, 0.3, 0.0003))
    M['backing'] = kit.material('backing', backing)
    def eyelet(n):  # stitched eyelets: white thread wound round the hole, the hole dark
        o = n.coord(); p = n.sep(o); st = n.math('SINE', n.math('MULTIPLY', n.math('ADD', p['X'], p['Z']), 9000.0))
        return dict(color=n.mix(n.math('MULTIPLY', n.math('ADD', st, 1.0), 0.2), (0.80, 0.80, 0.78), (0.5, 0.5, 0.48)), rough=0.6, metal=0.0, normal=n.bump(st, 0.4, 0.0002))
    M['eyelet'] = kit.material('eyelet', eyelet)
    def hole(n): return dict(color=(0.01, 0.01, 0.01), rough=0.9, metal=0.0, normal=None)
    M['hole'] = kit.material('hole', hole)
    return M

# ================================================================== relief helpers (2D outlines laid on a surface)
def prism(name, outline, place, h0, h1, mat, inset=0.55, dome=0.15):
    """A padded embroidered shape: outline [(a, b)], place(a, b, h) -> game point. Sunk h0 below the surface it lies on, its
    edge rising to h1 * 0.8, a raised inner ring (the outline scaled by `inset` about its centre) at h1 and the centre a
    little higher still."""
    ca = sum(p[0] for p in outline) / len(outline); cb = sum(p[1] for p in outline) / len(outline); n = len(outline)
    bm = bmesh.new(); lay = bm.loops.layers.uv.new('param')
    R0 = [bm.verts.new(kit.B(place(a, b, h0))) for a, b in outline]
    R1 = [bm.verts.new(kit.B(place(a, b, h1 * 0.8))) for a, b in outline]
    R2 = [bm.verts.new(kit.B(place(ca + (a - ca) * inset, cb + (b - cb) * inset, h1))) for a, b in outline]
    C = bm.verts.new(kit.B(place(ca, cb, h1 * (1 + dome))))
    for i in range(n):
        j = (i + 1) % n
        for q in ((R0[i], R0[j], R1[j], R1[i]), (R1[i], R1[j], R2[j], R2[i]), (R2[i], R2[j], C)):
            try: bm.faces.new(q)
            except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new(name, me)); ob.data.materials.append(mat); return ob

def leaf_outline(c, L, W, ang, n=10, lobes=0):
    """A leaf: a pointed lens L long, W wide (lobes > 0: an oak leaf's wavy edge), turned by ang, centred at c."""
    pts = []
    for k in range(n):
        s = 2 * PI * k / n; u = math.cos(s); side = math.sin(s)
        w = W / 2 * max(0.0, 1 - u * u) ** 0.75 * (1 + 0.12 * (1 - u))
        if lobes: w *= 1 + 0.28 * math.sin(lobes * PI * (u + 1)) ** 2
        x, y = u * L / 2, side * w
        pts.append((c[0] + x * math.cos(ang) - y * math.sin(ang), c[1] + x * math.sin(ang) + y * math.cos(ang)))
    return pts

def star_outline(c, R, r, rot=PI / 2):
    return [(c[0] + (R if k % 2 == 0 else r) * math.cos(rot + PI * k / 5), c[1] + (R if k % 2 == 0 else r) * math.sin(rot + PI * k / 5)) for k in range(10)]

def rect(a0, a1, b0, b1): return [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]

def arc_band(c, R, w, t0, t1, n):
    """A curved bar (the anchor's arms): an arc of radius R, w wide, from angle t0 to t1."""
    out = [(c[0] + (R + w / 2) * math.cos(t0 + (t1 - t0) * k / (n - 1)), c[1] + (R + w / 2) * math.sin(t0 + (t1 - t0) * k / (n - 1))) for k in range(n)]
    out += [(c[0] + (R - w / 2) * math.cos(t1 - (t1 - t0) * k / (n - 1)), c[1] + (R - w / 2) * math.sin(t1 - (t1 - t0) * k / (n - 1))) for k in range(n)]
    return out

# ================================================================== the parts
CROWN = [None]
def build(M):
    P = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        P.append(o); return o
    # ---- the crown: the top (from its middle out to the piping) and the side cloth (down to the band), one sheet, lined
    NT, NG = 6, 6
    rows = []
    zc = np.mean([cyl(t, 0, r_edge(t))[2] for t in TH]); yc = np.mean([y_edge(t) for t in TH]) + 0.0035
    for i in range(1, NT + 1):
        rho = i / NT; row = []
        for th in TH:
            e = cyl(th, y_edge(th), r_edge(th) - 0.0012); c = np.array((0.0, yc, zc)); q = c + (e - c) * rho
            q[1] = lerp(yc, y_edge(th) + 0.0012, rho ** 2) - 0.0012 * sm((rho - 0.8) / 0.2) * 0.0
            row.append(q)
        rows.append(row)
    for i in range(NG + 1):
        t = 1 - i / NG; row = []
        for th in TH:
            r, y = gus(th, t); row.append(cyl(th, y, r + fold(th, t)))
        rows.append(row)
    G = np.array([[np.array((0.0, yc + 0.0005, zc))] * NC] + rows)
    cr = kit.from_grid('crown', G, True, False, False, M['cloth'], center=(0, 1.74, ZA)); cr.data.materials.append(M['lining'])
    s = kit.solidify(cr, 0.0016, -1.0); s.material_offset = 1; s.material_offset_rim = 0
    kit.apply(cr); add(cr)
    # the piping round the top edge
    pp = [Vector(cyl(th, y_edge(th), r_edge(th) - 0.0004)) for th in np.linspace(-PI, PI, 52, endpoint=False)]; pp.append(pp[0])
    add(kit.sweep('piping', pp, 0.0026, 6, M['cloth'], caps=False))
    # stitched eyelets (vents) in the side cloth, two each side
    for sx in (-1, 1):
        for th in (1.52, 1.86):
            t = 0.46; r, y = gus(sx * th, t); e = 0.002; pa = cyl(sx * th, y, r)
            r2, y2 = gus(sx * th, t + 0.02); pb = cyl(sx * th, y2, r2); tg = Vector(np.array(pb) - pa).normalized()
            rad = Vector((math.sin(sx * th), 0, -math.cos(sx * th))); nn = rad - tg * rad.dot(tg); nn.normalize()
            m = kit.frame_y(Vector(pa), nn, tg)
            add(kit.revolve('eyelet', [(0.0011, 0.0), (0.0026, 0.0), (0.0028, 0.0007), (0.0021, 0.0011), (0.0012, 0.0008)], 12, m, M['eyelet']), True)
            add(kit.cylinder('eyehole', 0.0011, 0.0006, 8, m @ TM((0, 0.0002, 0)), 0.0, 1, M['hole']), True)
    # ---- the band: braid outside, leather sweatband inside, rounded edges
    prof = [(0.0, BAND_BOT + 0.0012), (0.0014, BAND_BOT), (BAND_T - 0.0010, BAND_BOT), (BAND_T, BAND_BOT + 0.0012), (BAND_T + 0.0002, BAND_TOP - 0.0012),
            (BAND_T - 0.0010, BAND_TOP), (0.0014, BAND_TOP), (0.0, BAND_TOP - 0.0012)]
    Bp = np.array([[cyl(th, y, r_in(th) + dr) for th in TH] for (dr, y) in prof + prof[:1]])
    bd = kit.from_grid('band', Bp, True, False, False, M['braid']); bd.data.materials.append(M['leather'])
    for f in bd.data.polygons:
        c = kit.G(f.center); th = math.atan2(c[0], -(c[2] - ZA)); r = math.hypot(c[0], c[2] - ZA)
        f.material_index = 1 if r < r_in(th) + BAND_T * 0.45 else 0
    kit.sharp_by_angle(bd, 50); add(bd)
    # ---- the peak: glossy patent leather with a bound edge; a row of gold oak leaves along it
    nu, nv = 26, 6; TOP = np.zeros((nv + 1, nu + 1, 3)); BOT = np.zeros_like(TOP)
    for i in range(nv + 1):
        for j in range(nu + 1):
            th = -TP + 2 * TP * j / nu; t = i / nv; p, up = peak_pt(th, t, 0.0); TOP[i, j] = p; BOT[i, j] = p - up * 0.0026
    pk = slab('peak', TOP, BOT, M['patent']); add(pk)
    ep = [Vector(peak_pt(th, 1.0, -0.0013)[0]) for th in np.linspace(-TP + 0.02, TP - 0.02, 44)]
    add(kit.sweep('binding', ep, 0.0019, 6, M['binding'], caps=True))
    # oak leaves: two rows meeting at the middle, each leaf a little embroidered pad of gold bullion
    def on_peak(th0):
        def place(a, b, h):  # a: along the edge (metres), b: in from the edge (metres)
            th = th0 + a / (r_out(th0) + depth(th0) * 0.85); D = depth(th); t = max(0.0, min(1.0, 1 - b / max(D, 1e-4)))
            p, up = peak_pt(th, t, h); return p
        return place
    # a garland each side, from a knot at the middle out toward the ends: a stem 10 mm in from the edge, oak leaves
    # alternately leaning toward the edge and toward the root, an acorn at every third leaf
    BG, TH1 = 0.0100, TP - 0.36
    for sx in (-1, 1):
        ths = [sx * (0.035 + (TH1 - 0.035) * k / 23) for k in range(24)]
        stem = [Vector(peak_pt(th, 1 - BG / depth(th), 0.0004)[0]) for th in ths]
        add(kit.sweep('stem', stem, 0.0008, 5, M['gold'], caps=True), True)
        nl = 15
        for k in range(nl):
            th = sx * (0.06 + (TH1 - 0.10) * k / (nl - 1)); toward = k % 2 == 0
            ang = (-sx * 0.55 if toward else sx * 0.62) + (PI if sx < 0 else 0.0)
            L = 0.0128 - 0.0030 * k / (nl - 1); W = 0.0066 - 0.0012 * k / (nl - 1)
            c = (math.cos(ang) * L * 0.45, BG + math.sin(ang) * L * 0.45)
            add(prism('oak', leaf_outline(c, L, W, ang, 12, lobes=3), on_peak(th), -0.0002, 0.0011, M['gold'], 0.5, 0.25), True)
            if k % 3 == 1:
                ang2 = ang + (sx * 1.25 if toward else -sx * 1.15)
                c2 = (math.cos(ang2) * 0.0042, BG + math.sin(ang2) * 0.0042)
                add(prism('acorn', leaf_outline(c2, 0.0048, 0.0036, ang2, 8), on_peak(th), -0.0002, 0.0012, M['gold'], 0.5, 0.35), True)
    add(prism('knot', star_outline((0.0, BG), 0.0034, 0.0034), on_peak(0.0), -0.0002, 0.0014, M['gold'], 0.55, 0.3), True)
    # ---- the gold chin strap above the peak, from button to button; two sliding keepers; the buttons
    SY = BAND_BOT + 0.0080; TS = 1.40
    sp = [band_pt(th, SY, 0.0009) for th in np.linspace(-TS, TS, 46)]
    st = kit.strip('chinstrap', [Vector(p) for p, _ in sp], [Vector(n) for _, n in sp], [(-0.0055, -0.0004), (0.0055, -0.0004), (0.0055, 0.0011), (0.0045, 0.0016), (-0.0045, 0.0016), (-0.0055, 0.0011)], M['strapgold'], caps=True)
    lay = st.data.uv_layers['param']; prof6 = [-0.0055, 0.0055, 0.0055, 0.0045, -0.0045, -0.0055]
    for l in st.data.loops:
        a, b = lay.data[l.index].uv; jj = int(round(a * 6)) % 6; lay.data[l.index].uv = ((prof6[jj] + 0.0055) / 0.011, b)
    add(st)
    for th in (-0.62, 0.62):
        p, n = band_pt(th, SY, 0.0026); m = kit.frame_to(Vector(p), Vector(n), (0, 1, 0))
        add(kit.rbox('keeper', (0.0055, 0.0135, 0.0022), m, 0.0008, 1, M['goldmetal']), True)
    for sx in (-1, 1):
        p, n = band_pt(sx * (TS + 0.035), SY, 0.0002); m = kit.frame_y(Vector(p), Vector(n), (0, 1, 0))
        add(kit.revolve('button', [(0.0, 0.0), (0.0047, 0.0), (0.0049, 0.0008), (0.0043, 0.0021), (0.0026, 0.0030), (0.0, 0.0033)], 16, m, M['goldmetal']), True)
        add(kit.revolve('buttonrim', [(0.0035, 0.0024), (0.0042, 0.0019), (0.0043, 0.0023), (0.0036, 0.0028)], 16, m, M['goldmetal']), True)
        add(prism('buttonstar', star_outline((0.0, 0.0), 0.0019, 0.0008), lambda a, b, h, m=m: tuple(m @ Vector((a, 0.0031 + h, b))), -0.0003, 0.0004, M['goldmetal'], 0.4, 0.0), True)
    # ---- the badge (fictional): an anchor in a laurel wreath, a star above, on an oval of the nation's cloth
    BC = 1.7835; place = lambda a, b, h: tuple(front_pt(a, b, h)[0])
    ov = [(0.0215 * math.cos(2 * PI * k / 28), BC + 0.0245 * math.sin(2 * PI * k / 28)) for k in range(28)]
    add(prism('backing', ov, place, -0.0004, 0.0009, M['backing'], 0.85, 0.05), True)  # (left off the far level with the gold: alone it reads as a dark blot)
    on = lambda a, b, h: place(a, b, h + 0.0009)
    for sx in (-1, 1):  # the wreath: a stem curving up each side with seven leaves
        st_pts = []
        for k in range(16):
            t = k / 15; ang = -PI / 2 - sx * (0.25 + 2.55 * t); st_pts.append((0.0170 * math.cos(ang) * (1.0 + 0.03 * t), BC - 0.0010 + 0.0182 * math.sin(ang)))
        stem = [(a + 0.0006 * math.cos(math.atan2(b - BC, a)), b + 0.0006 * math.sin(math.atan2(b - BC, a))) for a, b in st_pts] + [(a - 0.0006 * math.cos(math.atan2(b - BC, a)), b - 0.0006 * math.sin(math.atan2(b - BC, a))) for a, b in reversed(st_pts)]
        add(prism('stem', stem, on, -0.0002, 0.0006, M['gold'], 0.9, 0.0), True)
        for k in range(7):
            t = 0.06 + 0.86 * k / 6; ang = -PI / 2 - sx * (0.25 + 2.55 * t); base = (0.0170 * math.cos(ang), BC - 0.0010 + 0.0182 * math.sin(ang))
            tang = ang - sx * PI / 2; out = 1 if k % 2 == 0 else -1; la = tang + out * sx * 0.55
            c = (base[0] + 0.0032 * math.cos(la), base[1] + 0.0032 * math.sin(la))
            add(prism('laurel', leaf_outline(c, 0.0074 - 0.0008 * t, 0.0029, la, 10), on, -0.0002, 0.0011, M['gold'], 0.45, 0.25), True)
    # the anchor: shank, stock with ball ends, ring, arms with flukes
    add(prism('shank', rect(-0.0012, 0.0012, BC - 0.0150, BC + 0.0115), on, -0.0002, 0.0013, M['gold'], 0.6, 0.0), True)
    add(prism('stock', rect(-0.0078, 0.0078, BC + 0.0075, BC + 0.0100), on, -0.0002, 0.0012, M['gold'], 0.7, 0.0), True)
    for sx in (-1, 1): add(prism('stockball', star_outline((sx * 0.0085, BC + 0.00875), 0.0016, 0.0016), on, -0.0002, 0.0013, M['gold'], 0.5, 0.2), True)
    ring = [(0.0030 * math.cos(2 * PI * k / 14), BC + 0.0142 + 0.0030 * math.sin(2 * PI * k / 14)) for k in range(14)]
    add(prism('ringo', ring, on, -0.0002, 0.0011, M['gold'], 0.55, -0.6), True)
    add(prism('arms', arc_band((0.0, BC - 0.0020), 0.0108, 0.0022, PI + 0.42, 2 * PI - 0.42, 9), on, -0.0002, 0.0013, M['gold'], 0.85, 0.0), True)
    for sx in (-1, 1):
        ang = PI + 0.42 if sx < 0 else 2 * PI - 0.42; tip = (0.0108 * math.cos(ang), BC - 0.0020 + 0.0108 * math.sin(ang))
        fl = [(tip[0] + sx * 0.0030, tip[1] + 0.0040), (tip[0] - sx * 0.0024, tip[1] - 0.0004), (tip[0] + sx * 0.0016, tip[1] - 0.0016)]
        add(prism('fluke', fl, on, -0.0002, 0.0013, M['gold'], 0.5, 0.1), True)
    add(prism('crown_dot', star_outline((0.0, BC - 0.0158), 0.0016, 0.0016), on, -0.0002, 0.0012, M['gold'], 0.5, 0.2), True)
    # the star above the wreath, on the side cloth
    add(prism('star', star_outline((0.0, BC + 0.0315), 0.0068, 0.0028), place, -0.0003, 0.0016, M['gold'], 0.35, 0.3), True)
    CROWN[0] = (tuple(cyl(PI - 0.45, gus(PI - 0.45, 0.55)[1], gus(PI - 0.45, 0.55)[0])), tuple(np.array((math.sin(PI - 0.45), 0.55, -math.cos(PI - 0.45))) / np.linalg.norm((math.sin(PI - 0.45), 0.55, -math.cos(PI - 0.45)))))
    return P

def slab(name, OUTG, ING, mat):
    nr, nc = OUTG.shape[:2]; bm = bmesh.new(); lay = bm.loops.layers.uv.new('param')
    V = [[[bm.verts.new(kit.B(G_[i, j])) for j in range(nc)] for i in range(nr)] for G_ in (OUTG, ING)]
    def face(vs, ij):
        try: f = bm.faces.new(vs)
        except ValueError: return
        for l, (i, j) in zip(f.loops, ij): l[lay].uv = (j / max(1, nc - 1), i / max(1, nr - 1))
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

# ================================================================== checks
HP = []
def enforce(ob, need=0.0098):
    """Rays from the head's centre, exactly as kit.clearance: a face hit closer than `need` beyond a head point has its
    corners moved out along their rays."""
    if not HP:
        A = heads((0, 2)); HP.append(A[A[:, 1] > 1.545])
    me = ob.data; Cb = kit.B((0, 1.69, -0.02)); HPB = [kit.B(p) for p in HP[0]]; fixed_f = 0; left = 0
    for it in range(10):
        bm = bmesh.new(); bm.from_mesh(me); tree = BVHTree.FromBMesh(bm); bm.free(); push = {}
        for q in HPB:
            d = q - Cb; L = d.length; d /= L; hit = tree.ray_cast(Cb, d, 1.0)
            if hit[0] is None: continue
            gap = (hit[0] - Cb).length - L
            if gap < need:
                for vi in me.polygons[hit[2]].vertices: push[vi] = max(push.get(vi, 0.0), need - gap + 0.0004)
        left = len(push)
        if not push: break
        for vi, dd in push.items():
            v = me.vertices[vi]; r = v.co - Cb; v.co = Cb + r * ((r.length + dd) / r.length)
        fixed_f += len(push); me.update()
    log('%s: %d vertices moved out for clearance (%d still to move after the last pass)' % (ob.name, fixed_f, left))

def check(lods):
    for k, hl in ((0, 0), (2, 2)):
        hd = [('head%d' % t, kit.game_part('head%d' % t, hl)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lods[k]], hd, below=1.545, with_hit=True):
            log('clearance lod%d / %s: %.1f mm at %s (hit %s)' % (k, nm, d * 1000, p, hp))

def hair_check():
    """The lowest the cap comes over the head, and where the hair shows below it (the head's highest points outside it)."""
    P = heads(); hr = np.hypot(P[:, 0], P[:, 2] - ZA); ang = np.arctan2(P[:, 0], -(P[:, 2] - ZA))
    rin = np.array([r_in(a) for a in ang]); inside = (P[:, 1] > BAND_BOT) & (hr > rin - CLR + 0.0)
    log('head points above the band bottom poking past the band inside: %d' % int(inside.sum()))

def denoise(maps):
    """The Cycles AO bake and the AO-driven grime are grainy; the grain is invisible on screen but costs the WebP files a
    lot. A soft blur (occlusion, roughness and metalness 2 px, colour 1 px) takes it out."""
    def blur(a, k):
        for _ in range(k):
            a = (np.roll(a, 1, 0) + 2 * a + np.roll(a, -1, 0)) / 4; a = (np.roll(a, 1, 1) + 2 * a + np.roll(a, -1, 1)) / 4
        return a
    for key in ('ao', 'rough', 'metal'): maps[key] = blur(maps[key], 2)
    for key in list(maps):
        if key.startswith('color'): maps[key] = blur(maps[key], 1)

# ================================================================== build
def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0)
    kit.reset()
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    hair_check()
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:24]), '... total', sum(t for t, _ in counts))
    p, nn = CROWN[0]; log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo); enforce(lo)
    log('lod0 tris', kit.tris(lo))
    if FAST:
        check([lo, lo, lo]); fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'cloth': 1.0, 'lining': 0.25, 'braid': 1.1, 'leather': 0.4, 'patent': 0.9, 'binding': 0.8, 'gold': 3.4, 'goldmetal': 2.0, 'strapgold': 2.2, 'backing': 2.0, 'eyelet': 2.0, 'hole': 0.5})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    denoise(maps)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',), quality=80)
    mat = kit.gltf_material(NAME, files); lo.data.materials.clear(); lo.data.materials.append(mat)
    l1 = kit.decimate(lo, ratio=0.36, name=NAME + '_lod1')
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); l2 = kit.decimate(l2c, target_tris=880, name=NAME + '_lod2'); kit.remove(l2c)
    c = kit.B((0, 1.69, ZA))
    for v in l2.data.vertices:  # the far head is coarse: 2 % more room round the head's centre (unseen at that distance)
        if kit.G(v.co)[1] > 1.56: v.co = c + (v.co - c) * 1.02
    for o in (l1, l2): enforce(o); kit.sharp_by_angle(o, 55)
    lods = [lo, l1, l2]
    for k, o in enumerate(lods): o.name = NAME + '_lod%d' % k; o.data.name = o.name; log('lod%d: %d triangles' % (k, kit.tris(o)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: kit.skin(o, rig, {'head': 1.0})
    check(lods)
    kit.export_glb(OUT, lods, rig, webp_quality=76)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.74, -0.80), (0, 1.76, -0.02), 50), ('side', (0.85, 1.74, -0.01), (0, 1.74, -0.01), 50), ('back', (0, 1.76, 0.85), (0, 1.74, 0), 50),
     ('threequarter', (-0.55, 1.86, -0.62), (0, 1.75, -0.03), 50), ('badge', (-0.06, 1.80, -0.36), (0, 1.775, -0.12), 50), ('below', (0.3, 1.45, -0.70), (0, 1.70, -0.03), 50)]

def fast_preview(H):
    kit.studio()
    skinm = kit.material('skin', lambda n: dict(color=kit.srgb(0xc08c6c), rough=0.55, metal=0.0))
    kit.body_object(H, 'body', skinm)
    kit.render_views(PREVIEW, NAME + '_fast', V, (700, 700), 32)
    kit.set_nation('extro'); kit.render_views(PREVIEW, NAME + '_fast_extro', [V[4]], (700, 700), 32)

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
