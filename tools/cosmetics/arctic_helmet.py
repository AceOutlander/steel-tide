# The Arctic Ops headgear (Rare): a combat helmet under a white fabric snow cover, worn over a knitted balaclava, with snow
# goggles over the eyes. The helmet: the shell (a little of its dark painted rim and a rubber edge trim showing below the
# cover), the cover sewn from a crown and four quarters (cloth weave, seams, light grey disruptive smudges, grime at the
# rim), gathered by a drawcord hem with a cord lock, an elastic band with sewn foliage loops, and a four-point chin strap
# with a buckle and a chin cup lying on the knit. The balaclava: a 2 x 2 rib knit (stitch-scale ribs and V stitches in the
# normal map) covering the head, the neck and the lower face, with one opening for the eyes edged by a thick rolled rim
# (the goggles sit in it), tucked into the collar and draping onto the shoulders with a rolled hem. The goggles: a wide
# moulded frame on a foam backing, a big mirrored lens (the glass part: amber at the top to blue at the bottom, drawn by
# the game from GEAR_ITEMS.arctic.glass.grad), vents along the top, side clips, and a wide woven elastic strap round the
# helmet with a slide buckle and a retaining clip at the back. Fictional design: no markings of any real maker.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\arctic_helmet.py [-- --preview <folder>] [--fast]
# Writes assets/cosmetics/arctic_helmet.glb (meshes arctic_helmet_lod0 / _lod1 / _lod2; material 0 = helmet, balaclava and
# strap, baked; material '<name>_opt' = the goggles' frame, foam, vents and clips (same textures: the game leaves them and
# the lens off while the figure holds binoculars to its eyes, GEAR_ITEMS.arctic.opt; a rigid swing up onto the helmet was
# tried and cannot clear it, the frame wraps round the face and is narrower than the helmet); material '<name>_glass' = the
# lens, with UVs v 0 at its bottom to 1 at its top for the game's colour gradient) and arctic_helmet_extro.webp (the Extro
# colourway: the cover stays white, the balaclava and the goggle strap take the nation's colour).
# Detail levels: the middle and far levels leave out the faces never seen (lining, buried undersides) and the thin strips
# on the cover (band, loops, drawcord hem, cord lock: decimating them tears them), the far level also the small parts.
# Skinning: the helmet and goggles 100 % to the head bone; every vertex of the knit takes the two bones of the nearest
# point of the skin or shirt under it (the game's own weights from assets/people), so the neck and the bib bend exactly
# as the neck and shoulders do (head -> neck -> chest).
#
# Modelled round the six real heads (assets/people head0..5) and the shirt: the knit is a shrink-wrap of their union,
# 10.5 mm out, bridged like stretched fabric under the chin and nose; a last pass (enforce) moves out any vertex closer
# than 9.8 mm to a head along the clearance check's own rays.
import sys, os, math, tempfile, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import kit
from kit import TM, log

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
FAST = '--fast' in ARGS
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'arctic_helmet')
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', 'arctic_helmet.glb')
NAME = 'arctic_helmet'
TEX = 1024
PI = math.pi
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
lerp = lambda a, b, t: a + (b - a) * t
wrapa = lambda a: math.atan2(math.sin(a), math.cos(a))

# ================================================================== the helmet (game space)
CEQ = (0.0, 1.702, -0.013)                     # centre of the shell's widest ring
RX, RZF, RZB, RY = 0.1170, 0.1360, 0.1345, 0.1300
NXZ, NY = 2.15, 2.3
FLARE = 0.035
SHELL_T = 0.0095                               # shell + cover
NCS, KC, NR1, NR2 = 40, 6, 13, 3             # columns, crown-seam row, rows down to the hem, rows from the hem to the rim
RIM = [(0.0, 1.736), (0.42, 1.735), (0.86, 1.724), (1.14, 1.718), (1.40, 1.714), (1.80, 1.706), (2.10, 1.670), (2.55, 1.651), (PI, 1.647)]
HEM = 0.0088                                   # the cover's hem: this far above the shell's rim

def rim_y(th):
    a = abs(wrapa(th))
    for (a0, y0), (a1, y1) in zip(RIM, RIM[1:]):
        if a <= a1: return lerp(y0, y1, sm((a - a0) / (a1 - a0)))
    return RIM[-1][1]

def hem_y(th): return rim_y(th) + HEM

def sel(rx, rzf, rzb, th, n):
    s, c = abs(math.sin(th)), abs(math.cos(th)); rz = rzf if math.cos(th) > 0 else rzb
    return ((s / rx) ** n + (c / rz) ** n) ** (-1 / n) if s + c > 0 else rx

def merid(th, m):
    R = sel(RX, RZF, RZB, th, NXZ)
    if m <= PI / 2:
        r = R * math.sin(m) ** (2 / NY) if m > 0 else 0.0; y = CEQ[1] + RY * math.cos(m) ** (2 / NY)
    else:
        d = m - PI / 2; y = CEQ[1] - d * RY * 0.9; r = R * (1 + FLARE * sm(d / 0.45))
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

def shell_r(th, y):
    p = merid(th, m_at(y)); return math.hypot(p[0], p[2] - ZA)

# ================================================================== people data
def load_part(name, lod=0):
    d = os.path.join(kit.REPO, 'assets', 'people'); meta = json.load(open(os.path.join(d, 'people.json'))); raw = open(os.path.join(d, 'people.bin'), 'rb').read()
    p = meta['parts'][name][str(lod)]; n = p['nv']
    co = np.frombuffer(raw, np.float32, n * 3, p['pos']).reshape(-1, 3).astype(np.float64)
    nr = np.frombuffer(raw, np.int8, n * 4, p['nrm']).reshape(-1, 4)[:, :3].astype(np.float64) / 127.0
    bw = np.frombuffer(raw, np.uint8, n * 4, p['bw']).reshape(-1, 4).astype(np.int64)
    return co, nr, bw

CLR = 0.0105                                   # the knit's outer face this far out from every head
SRC = {}
def sources():
    """Points the knit must clear (pushed out by their own offsets) and, for skinning, the surface points with their bones."""
    if SRC: return SRC
    # Below the jaw the knit tucks into the collar: from y 1.548 down it closes in on the neck, and below 1.525 it hugs the
    # neck and the shirt 2 mm out, clearly under every uniform's cloth (which human.js puts 8 to 21 mm off the shirt) and
    # under the stand collar, so only the part above the collar shows and the two never cross in patches.
    P, O, Q, W = [], [], [], []
    for t in range(6):
        co, nr, bw = load_part('head%d' % t); k = co[:, 1] > 1.43; y = co[k][:, 1]
        P.append(co[k]); O.append(np.where(y > 1.548, CLR, np.where(y > 1.525, 0.002 + (CLR - 0.002) * (y - 1.525) / 0.023, 0.002))); Q.append(co[k]); W.append(bw[k])
    co, nr, bw = load_part('shirt'); k = (co[:, 1] > 1.40) & (np.abs(co[:, 0]) < 0.24)
    P.append(co[k] + nr[k] * 0.002); O.append(np.full(k.sum(), 0.0)); Q.append(co[k]); W.append(bw[k])
    SRC.update(P=np.concatenate(P), O=np.concatenate(O), Q=np.concatenate(Q), W=np.concatenate(W))
    kd = KDTree(len(SRC['Q']))
    for i, q in enumerate(SRC['Q']): kd.insert(Vector(q), i)
    kd.balance(); SRC['kd'] = kd
    return SRC

# ================================================================== the knit: a shrink-wrap of the heads, neck and shoulders
ZA = -0.012                                    # the head's vertical axis (x = 0, z = ZA)
Y0 = 1.733                                     # dome above (rays from CD), horizontal rows below
CD = np.array((0.0, Y0, ZA))
NCB, ND, NB = 56, 8, 6
TH = -PI + 2 * PI * np.arange(NCB) / NCB
CYL = [Y0] + [float(y) for y in np.arange(Y0 - 0.007, 1.5600, -0.007)]
KIND = [('d', PI / 2 * i / ND) for i in range(ND)] + [('c', y) for y in CYL] + [('b', (k + 1) / NB) for k in range(NB)]
NRW = len(KIND)

def y_bot(th):
    a = abs(wrapa(th))
    if a < 1.25: return 1.497 + 0.035 * sm(a / 1.25)
    return lerp(1.532, 1.506, sm((a - 1.25) / (PI - 1.25)))

YG = np.zeros((NRW, NCB))
for i, (k, v) in enumerate(KIND):
    if k == 'c': YG[i] = v
    elif k == 'b': YG[i] = [lerp(CYL[-1], y_bot(t), v) for t in TH]

def positions(R):
    P = np.zeros((NRW, NCB, 3))
    for i, (k, v) in enumerate(KIND):
        if k == 'd':
            d = np.stack([np.sin(v) * np.sin(TH), np.full(NCB, np.cos(v)), -np.sin(v) * np.cos(TH)], -1); P[i] = CD + d * R[i][:, None]
        else: P[i] = np.stack([R[i] * np.sin(TH), YG[i], ZA - R[i] * np.cos(TH)], -1)
    return P

def raw_field():
    S = sources(); Pr, off = S['P'], S['O']; R = np.full((NRW, NCB), np.nan)
    rel = Pr - CD; L = np.linalg.norm(rel, axis=1); dirs = rel / L[:, None]
    hr = np.hypot(Pr[:, 0], Pr[:, 2] - ZA); ang = np.arctan2(Pr[:, 0], -(Pr[:, 2] - ZA))
    for i, (k, v) in enumerate(KIND):
        for j, th in enumerate(TH):
            if k == 'd':
                d = np.array([math.sin(v) * math.sin(th), math.cos(v), -math.sin(v) * math.cos(th)]); kk = dirs @ d > math.cos(0.075)
                if kk.any(): R[i, j] = (rel[kk] @ d + off[kk]).max()
            else:
                y = YG[i, j]; s = np.abs(Pr[:, 1] - y) < 0.0045
                if not s.any(): continue
                da = np.arctan2(np.sin(ang[s] - th), np.cos(ang[s] - th)); kk = np.abs(da) < 0.07
                if kk.any(): R[i, j] = (hr[s][kk] * np.cos(da[kk]) + off[s][kk]).max()
    return R

def fill_nan(R):
    R = R.copy()
    for _ in range(200):
        bad = np.isnan(R)
        if not bad.any(): break
        A = np.stack([np.roll(R, 1, 1), np.roll(R, -1, 1), np.vstack([R[:1], R[:-1]]), np.vstack([R[1:], R[-1:]])])
        m = np.nanmean(np.where(np.isnan(A), np.nan, A), axis=0); R[bad] = m[bad]
    return R

def relax(R, K, iters=90):
    """Stretched fabric: the radius may not fall faster than K per metre of surface, so the knit bridges the hollows under
    the chin and the nose instead of following them."""
    sh = None
    for it in range(iters):
        if it % 10 == 0:
            P = positions(R); sh = []
            for di in (-1, 0, 1):
                for dj in (-1, 0, 1):
                    if di == dj == 0: continue
                    Q = np.roll(P, -dj, axis=1)
                    if di: Q = np.roll(Q, -di, axis=0)
                    D = np.linalg.norm(P - Q, axis=2); ok = np.ones_like(D, bool)
                    if di == 1: ok[-1] = False
                    if di == -1: ok[0] = False
                    sh.append((di, dj, D, ok))
        for di, dj, D, ok in sh:
            Rn = np.roll(R, -dj, axis=1)
            if di: Rn = np.roll(Rn, -di, axis=0)
            R = np.maximum(R, np.where(ok, Rn - K * D, -1.0))
    return R

def smooth(R):
    S = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
    T = S.copy(); T[1:-1] = (S[:-2] + 2 * S[1:-1] + S[2:]) / 4
    return T

FIELD = {}
def field():
    if FIELD: return FIELD
    raw = raw_field(); log('knit field: %d of %d nodes had no surface under them' % (np.isnan(raw).sum(), raw.size))
    base = np.where(np.isnan(raw), -1.0, raw); R = fill_nan(raw)
    R = np.maximum(R, base); R = relax(R, 1.05)
    for _ in range(5): R = np.maximum(smooth(R), base)
    R = relax(R, 1.05, 30)
    # left-right symmetry: the six heads are not quite symmetric; take the larger side
    J = [(NCB - j) % NCB for j in range(NCB)]; R = np.maximum(R, R[:, J])
    FIELD.update(R=R, P=positions(R), base=base)
    ic = [i for i, (k, _) in enumerate(KIND) if k == 'c']; FIELD['RC'] = R[ic]; FIELD['YC'] = np.array(CYL)
    return FIELD

def r_env(th, y):
    """The knit's outer face (radius from the head's axis) at angle th and height y (1.565 <= y <= Y0)."""
    F = field(); RC, YC = F['RC'], F['YC']
    fy = (YC[0] - y) / (YC[0] - YC[1]) if y <= YC[0] else 0.0; i0 = int(min(len(YC) - 2, max(0, math.floor(fy)))); ty = min(1.0, max(0.0, fy - i0))
    fx = (wrapa(th) + PI) / (2 * PI) * NCB; j0 = int(math.floor(fx)) % NCB; tx = fx - math.floor(fx); j1 = (j0 + 1) % NCB
    a = RC[i0, j0] * (1 - tx) + RC[i0, j1] * tx; b = RC[i0 + 1, j0] * (1 - tx) + RC[i0 + 1, j1] * tx
    return a * (1 - ty) + b * ty

def cyl(th, y, r): return np.array([r * math.sin(th), y, ZA - r * math.cos(th)])

def surf_pt(th, y, off=0.0):
    """A point on the knit (with its outward normal), off metres out from it."""
    p = cyl(th, y, r_env(th, y)); e = 0.002
    dt = cyl(th + e, y, r_env(th + e, y)) - cyl(th - e, y, r_env(th - e, y)); dy = cyl(th, y + e, r_env(th, y + e)) - cyl(th, y - e, r_env(th, y - e))
    n = np.cross(dy, dt); n = n / max(1e-9, np.linalg.norm(n))
    if np.dot(n, p - np.array((0, 1.66, ZA))) < 0: n = -n
    return p + n * off, n

# ================================================================== the goggles' outline (u = angle round the head, y)
GW, GP, GYC = 1.00, 5.0, 1.6885                 # half width (radians), squareness, centre height
RM = 0.118                                     # metres per radian at the goggles (for offsets in the surface)
HM = 0.0035                                    # the knit's eye opening: this far outside the goggles
def g_top(u): return 1.7140 - 0.0080 * (u / GW) ** 2
def g_bot(u): return 1.6600 + 0.0042 * (u / GW) ** 2 + 0.0088 * math.exp(-(u / 0.165) ** 2)

def outline(n=72, grow=0.0):
    out = []
    for k in range(n):
        s = 2 * PI * k / n; c, si = math.cos(s), math.sin(s)
        u = (GW + grow / RM) * math.copysign(abs(c) ** (2 / GP), c)
        mid = (g_top(u) + g_bot(u)) / 2; half = (g_top(u) - g_bot(u)) / 2 + grow
        out.append((u, mid + half * math.copysign(abs(si) ** (2 / GP), si)))
    return out

def in_outline(u, y, grow=0.0):
    w = GW + grow / RM
    if abs(u) >= w: return False
    mid = (g_top(u) + g_bot(u)) / 2; half = (g_top(u) - g_bot(u)) / 2 + grow
    return abs(u / w) ** GP + abs((y - mid) / half) ** GP < 1.0

def gcyl(u, y, r): return np.array([r * math.sin(u), y, ZA - r * math.cos(u)])

FOAM, FRAME_H = 0.0040, 0.0098
RF = {}
def r_frame(u):
    """The radius of the frame's back (the foam's front): over the most prominent part of the face under it, smoothed."""
    if not RF:
        US = np.linspace(-GW - 0.2, GW + 0.2, 141)
        rf = np.array([max(r_env(u, y) for y in np.linspace(g_bot(u) - 0.005, g_top(u) + 0.004, 14)) for u in US])
        rf = np.maximum(rf, rf[::-1])
        for _ in range(2): rf = np.array([rf[max(0, i - 5):i + 6].max() for i in range(len(rf))])
        for _ in range(3): rf = np.array([rf[max(0, i - 5):i + 6].mean() for i in range(len(rf))])
        RF['u'] = US; RF['r'] = rf + FOAM
    return float(np.interp(u, RF['u'], RF['r']))

# ================================================================== materials (procedural; baked onto one texture set)
WALE, COURSE = 0.0042, 0.0031                  # knit stitch: 4.2 mm wide, 3.1 mm high
KNIT = {'aethia': (0x4b5562, 0x5a6472), 'extro': (0x30382f, 0x3b443a)}
STRAP = {'aethia': 0x46546a, 'extro': 0x2a332c}

def mats():
    M = {}
    def cover(n):  # white cotton-nylon snow cover: plain weave, quarter seams, light grey disruptive smudges, grime at the rim
        uv = n.sep(n.uvmap()); u, v = uv['X'], uv['Y']; o = n.coord(); p = n.sep(o)
        wx = n.math('SINE', n.math('MULTIPLY', n.math('ADD', p['X'], n.math('MULTIPLY', p['Z'], 0.7)), 5600.0))
        wy = n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', p['Y'], n.math('MULTIPLY', p['Z'], 0.3)), 5600.0))
        weave = n.math('MULTIPLY', wx, wy)
        fu = n.math('FRACT', n.math('MULTIPLY', n.math('SUBTRACT', u, 0.125), 4.0)); du = n.math('MINIMUM', fu, n.math('SUBTRACT', 1.0, fu))
        below = n.ramp(v, 0.0, 1.0, VC - 0.004, VC + 0.004)
        seam = n.math('MAXIMUM', n.math('MULTIPLY', n.ramp(du, 1.0, 0.0, 0.0, 0.014), below), n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', v, VC)), 1.0, 0.0, 0.0, 0.006))
        dash = n.ramp(n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', p['Y'], 1.0), n.math('MULTIPLY', p['X'], 0.4)), 1900.0)), 0.0, 1.0, 0.0, 0.5)
        stitch = n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', du, 0.032)), 1.0, 0.0, 0.0, 0.010), below), dash)
        smear = n.math('MULTIPLY', n.ramp(n.noise(7.0, 5, 0.62, distortion=1.1), 0.0, 1.0, 0.50, 0.555), n.ramp(n.noise(60, 3, 0.6), 0.55, 1.0, 0.3, 0.7))
        smear2 = n.math('MULTIPLY', n.ramp(n.noise(13.0, 5, 0.6, distortion=0.8), 0.0, 1.0, 0.55, 0.60), 0.7)
        sm_ = n.math('MAXIMUM', smear, smear2)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.02, False, 12)); rimd = n.ramp(v, 0.0, 1.0, 0.70, 1.0)
        grime = n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', dirt, 0.9), n.math('MULTIPLY', rimd, 0.5)), n.ramp(n.noise(26, 4, 0.6), 0.4, 1.1, 0.3, 0.7))
        slub = n.noise(380, 4, 0.7)
        base = n.mix(n.math('MULTIPLY', slub, 0.5), (0.70, 0.72, 0.73), (0.78, 0.79, 0.80))
        col = n.mix(n.math('MULTIPLY', sm_, 0.62), base, (0.38, 0.41, 0.43))
        col = n.mix(n.math('MULTIPLY', seam, 0.30), col, (0.46, 0.47, 0.48))
        col = n.mix(n.math('MULTIPLY', stitch, 0.6), col, (0.86, 0.86, 0.85))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', grime, 0.55), 0.6), col, (0.30, 0.28, 0.24))
        wr = n.noise(34, 3, 0.55)  # soft creases in the cloth
        h = n.math('ADD', n.math('ADD', n.math('MULTIPLY', weave, 0.22), n.math('MULTIPLY', slub, 0.2)), n.math('SUBTRACT', n.math('ADD', n.math('MULTIPLY', stitch, 0.45), n.math('MULTIPLY', wr, 0.9)), n.math('MULTIPLY', seam, 0.8)))
        return dict(color=col, rough=n.math('ADD', 0.84, n.math('MULTIPLY', n.noise(30, 2, 0.5), 0.1)), metal=0.0, normal=n.bump(h, 0.5, 0.0006))
    M['cover'] = kit.material('cover', cover)
    def shellpaint(n):  # the helmet's own paint at the rim: dark olive-grey, scuffed
        edge = n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.25, 0.8); chips = n.ramp(n.noise(110, 4, 0.65), 0.0, 1.0, 0.5, 0.64)
        col = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', edge, chips), 0.8), n.mix(n.noise(30, 3), (0.030, 0.033, 0.030), (0.040, 0.043, 0.039)), (0.12, 0.12, 0.11))
        return dict(color=col, rough=n.math('ADD', 0.58, n.math('MULTIPLY', n.noise(60, 3), 0.1)), metal=0.0, normal=n.bump(n.noise(900, 2, 0.6), 0.25, 0.0004))
    M['shellpaint'] = kit.material('shellpaint', shellpaint)
    def liner(n):
        f = n.noise(260, 6, 0.7)
        return dict(color=n.mix(f, (0.018, 0.019, 0.02), (0.03, 0.031, 0.032)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(320), 0.4, 0.001))
    M['liner'] = kit.material('liner', liner)
    def rubber(n):  # edge trim, goggle frame, clips: matte moulded black-grey
        f = n.noise(400, 5, 0.6); dust = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 10)); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85)
        col = n.mix(n.math('MULTIPLY', edge, 0.4), n.mix(f, (0.016, 0.016, 0.017), (0.024, 0.024, 0.025)), (0.075, 0.075, 0.078))
        col = n.mix(n.math('MULTIPLY', dust, 0.5), col, (0.10, 0.10, 0.10))
        return dict(color=col, rough=n.math('ADD', 0.52, n.math('MULTIPLY', f, 0.16)), metal=0.0, normal=n.bump(n.noise(1500, 2, 0.5), 0.3, 0.0004))
    M['rubber'] = kit.material('rubber', rubber)
    def frame(n):  # the goggle frame: satin TPU, near-black with a fine stipple, a soft sheen
        f = n.noise(1700, 2, 0.5); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85); dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        col = n.mix(n.math('MULTIPLY', edge, 0.35), n.mix(n.noise(40, 3), (0.014, 0.0145, 0.015), (0.020, 0.0205, 0.021)), (0.07, 0.072, 0.075))
        col = n.mix(n.math('MULTIPLY', dirt, 0.4), col, (0.006, 0.006, 0.006))
        return dict(color=col, rough=n.math('ADD', 0.36, n.math('MULTIPLY', f, 0.1)), metal=0.0, normal=n.bump(f, 0.2, 0.0003))
    M['frame'] = kit.material('frame', frame)
    def foam(n):
        f = n.noise(1800, 3, 0.7)
        return dict(color=n.mix(f, (0.016, 0.016, 0.017), (0.03, 0.03, 0.031)), rough=0.95, metal=0.0, normal=n.bump(n.voronoi(1700), 0.5, 0.0005))
    M['foam'] = kit.material('foam', foam)
    def knit(n):  # the balaclava: 2 x 2 rib knit in a heathered acrylic-wool yarn, the nation's colour
        uv = n.sep(n.uvmap()); u, v = uv['X'], uv['Y']; nat = kit.nation_value(n)
        U = n.math('DIVIDE', u, WALE); V = n.math('DIVIDE', v, COURSE)
        fu = n.math('SUBTRACT', n.math('FRACT', U), 0.5); a = n.math('ABSOLUTE', fu)
        column = n.math('POWER', n.math('MAXIMUM', n.math('COSINE', n.math('MULTIPLY', fu, PI)), 0.0), 0.6)
        groove = n.math('SUBTRACT', 1.0, n.math('MULTIPLY', 0.5, n.math('EXPONENT', n.math('MULTIPLY', n.math('MULTIPLY', fu, fu), -260.0))))
        chev = n.math('ADD', 0.5, n.math('MULTIPLY', 0.5, n.math('SINE', n.math('MULTIPLY', n.math('ADD', V, n.math('MULTIPLY', a, 1.15)), 2 * PI))))
        kh = n.math('MULTIPLY', n.math('MULTIPLY', column, groove), n.math('ADD', 0.35, n.math('MULTIPLY', chev, 0.65)))
        wi = n.math('FLOORED_MODULO', n.math('FLOOR', U), 4.0); isk = n.math('LESS_THAN', wi, 1.5)
        purl = n.math('SUBTRACT', n.math('MULTIPLY', n.math('ADD', 0.5, n.math('MULTIPLY', 0.5, n.math('COSINE', n.math('MULTIPLY', V, 2 * PI)))), 0.3), 0.32)
        H = n.math('ADD', n.math('MULTIPLY', isk, kh), n.math('MULTIPLY', n.math('SUBTRACT', 1.0, isk), purl))
        fuzz = n.noise(2600, 2, 0.6); heather = n.noise(900, 3, 0.7)
        A = KNIT['aethia']; E = KNIT['extro']
        cA = n.mix(heather, kit.srgb(A[0]), kit.srgb(A[1])); cE = n.mix(heather, kit.srgb(E[0]), kit.srgb(E[1]))
        base = n.mix(nat, cA, cE)
        shade = n.ramp(H, 0.55, 1.12, -0.32, 1.0)
        col = n.mix(1.0, base, shade, 'RGBA', 'MULTIPLY')
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.014, False, 10)); grime = n.math('MULTIPLY', dirt, n.ramp(n.noise(20, 4, 0.6), 0.4, 1.1, 0.3, 0.7))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', grime, 0.5), 0.5), col, (0.03, 0.03, 0.028))
        col = n.mix(n.math('MULTIPLY', n.ramp(fuzz, 0.0, 1.0, 0.62, 0.8), 0.25), col, n.mix(nat, kit.srgb(0x8a95a3), kit.srgb(0x5d685b)))
        h = n.math('ADD', H, n.math('MULTIPLY', fuzz, 0.12))
        return dict(color=col, rough=n.math('ADD', 0.88, n.math('MULTIPLY', n.math('SUBTRACT', 1.0, shade), 0.08)), metal=0.0, normal=n.bump(h, 0.9, 0.0011))
    M['knit'] = kit.material('knit', knit)
    def elastic(n):  # the goggle strap: woven elastic in the nation's colour with two pale edge stripes and a woven pattern
        uv = n.sep(n.uvmap()); u, v = uv['X'], uv['Y']; o = n.coord(); p = n.sep(o); nat = kit.nation_value(n)
        rib = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', p['X'], p['Z']), n.math('MULTIPLY', p['Y'], 0.5)), 1500.0))
        across = n.math('ABSOLUTE', n.math('SUBTRACT', u, 0.5))
        stripe = n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', across, 0.36)), 1.0, 0.0, 0.0, 0.035)
        zig = n.ramp(n.math('SINE', n.math('MULTIPLY', n.math('ADD', v, n.math('MULTIPLY', across, 0.06)), 380.0)), 0.0, 1.0, 0.55, 0.95)
        mid = n.math('MULTIPLY', n.ramp(across, 1.0, 0.0, 0.16, 0.2), zig)
        base = n.mix(nat, kit.srgb(STRAP['aethia']), kit.srgb(STRAP['extro']))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.12), base, (0.0, 0.0, 0.0))
        col = n.mix(stripe, col, (0.42, 0.43, 0.44)); col = n.mix(n.math('MULTIPLY', mid, 0.35), col, (0.30, 0.31, 0.32))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.4), col, (0.02, 0.02, 0.02))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.5), n.math('MULTIPLY', n.math('ADD', stripe, mid), 0.4)), 0.4, 0.0004))
    M['elastic'] = kit.material('elastic', elastic)
    def band(n):  # the cover's elastic band and its loops: off-white woven elastic, greyer and grubbier than the cover
        o = n.coord(); p = n.sep(o); rib = n.math('SINE', n.math('MULTIPLY', p['Y'], 3000.0)); g = n.noise(70, 3, 0.6)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.08), n.mix(g, (0.52, 0.53, 0.53), (0.60, 0.60, 0.60)), (0.30, 0.30, 0.30))
        col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.22, 0.21, 0.19))
        return dict(color=col, rough=0.9, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.5), n.math('MULTIPLY', n.noise(1400, 2), 0.3)), 0.4, 0.0004))
    M['band'] = kit.material('band', band)
    def webbing(n):  # chin strap: dark grey nylon webbing
        o = n.coord(); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2600.0))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.08), (0.032, 0.034, 0.034), (0.012, 0.012, 0.012))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', n.noise(1600, 1), 0.3)), 0.35, 0.0004))
    M['webbing'] = kit.material('webbing', webbing)
    def cord(n):  # the drawcord: braided white cord
        o = n.coord(); p = n.sep(o); br = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', p['X'], p['Y']), p['Z']), 2400.0))
        col = n.mix(n.math('MULTIPLY', n.math('ADD', br, 1.0), 0.15), (0.62, 0.63, 0.63), (0.40, 0.41, 0.41))
        return dict(color=col, rough=0.85, metal=0.0, normal=n.bump(br, 0.4, 0.0003))
    M['cord'] = kit.material('cord', cord)
    def metal(n):  # buckle, cord-lock spring, rivets: dull grey steel
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.005, False, 8)); f = n.noise(60, 3)
        col = n.mix(n.math('MULTIPLY', dirt, 1.2), n.mix(f, (0.30, 0.30, 0.31), (0.40, 0.40, 0.41)), (0.06, 0.055, 0.05))
        return dict(color=col, rough=n.math('ADD', 0.32, n.math('MULTIPLY', dirt, 0.4)), metal=0.92, normal=None)
    M['metal'] = kit.material('metal', metal)
    return M

# the cover's crown seam in the shell grid's 'param' v (rows 0..NR1+NR2)
VC = KC / (NR1 + NR2)

# ================================================================== the parts
CROWN = [None]

def build(M):
    P = []
    def add(o, small=False, visor=False, knit=False, thin=False):
        """visor: a part of the goggles (the '_opt' material); thin: a thin closed strip lying on the cover (band, loops,
        hem, cord lock): small, and left off the middle level too (decimating it tears it into dark teeth)."""
        if small or thin: kit.tag(o, 'detail', 1)
        if thin: kit.tag(o, 'thin', 1)
        if visor: kit.tag(o, 'opt', 1)
        if knit: kit.tag(o, 'knit', 1)
        P.append(o); return o
    F = field()
    # ---- the balaclava: one knitted sheet with the eye opening
    add(balaclava(F, M['knit']), knit=True)
    # the thick rolled rim round the eye opening: it hugs the goggle frame and hides the opening's cut edge
    ring = outline(96, 0.0047)
    pts = [Vector(surf_pt(u, y, 0.0032)[0]) for u, y in ring]; pts = kit.resample(pts + [pts[0]], 0.0070)
    roll = kit.sweep('eyeroll', pts, 0.0048, 6, M['knit'], caps=False); remap_tube(roll, pts, 0.0048); add(roll, knit=True)
    # the rolled hem along the bib's bottom edge
    PB = F['P'][-1]; bp = []
    for j in range(NCB):
        q = PB[j]; up = F['P'][-2][j] - q; up /= np.linalg.norm(up); rad = np.array((q[0], 0, q[2] - ZA)); rad /= np.linalg.norm(rad)
        bp.append(Vector(q + rad * 0.0004 + up * 0.0008))
    bp = kit.resample(bp + [bp[0]], 0.0150)
    roll = kit.sweep('hemroll', bp, 0.0030, 5, M['knit'], caps=False); remap_tube(roll, bp, 0.0030); add(roll, knit=True)
    # ---- the helmet: shell under the cover; the cover's gathers just above the drawcord hem
    G = np.zeros((NR1 + NR2 + 1, NCS, 3))
    for j in range(NCS):
        th = -PI + 2 * PI * j / NCS; mh = m_at(hem_y(th)); mr = m_at(rim_y(th))
        for i in range(NR1 + NR2 + 1):
            if i <= KC: m = 0.74 * i / KC
            elif i <= NR1: m = 0.74 + (mh - 0.74) * (i - KC) / (NR1 - KC)
            else: m = mh + (mr - mh) * (i - NR1) / NR2
            p = merid(th, m)
            if KC < i <= NR1:  # gathers: the cover bunches into the drawcord
                k = sm((i - (NR1 - 3.5)) / 3.5) * (0.0 if i == NR1 else 1.0)
                if k > 0:
                    _, nn = shell_at(th, p[1]); p = p + np.array(nn) * (0.0016 * k * math.sin(th * 23 + 0.7 * math.sin(th * 5)))
            G[i, j] = p
    sh = kit.from_grid('shell', G, True, False, False, M['cover'], center=(0, 1.69, CEQ[2]))
    for m_ in (M['shellpaint'], M['liner'], M['liner']): sh.data.materials.append(m_)
    me = sh.data; ys = []
    for f in me.polygons:  # the faces between the hem and the rim are the bare shell
        c = kit.G(f.center); th = math.atan2(c[0], -(c[2] - CEQ[2])); f.material_index = 1 if c[1] < hem_y(th) - 0.0005 else 0
    s = kit.solidify(sh, SHELL_T, -1.0); s.material_offset = 2; s.material_offset_rim = 1
    kit.apply(sh); kit.bevel_mod(sh, 0.0028, 1, 55); kit.apply(sh); add(sh)
    # the lining above the rim is never seen from the far levels: marked, so they leave it out before decimating (otherwise
    # the collapse pulls it through the cover as dark specks)
    a = sh.data.attributes.new('inner', 'INT', 'FACE'); vals = []
    for f in sh.data.polygons:
        c = kit.G(f.center); th = math.atan2(c[0], -(c[2] - CEQ[2])); r = math.hypot(c[0], c[2] - CEQ[2])
        vals.append(1 if (f.material_index >= 2 and c[1] > rim_y(th) + 0.012 and r < shell_r(th, c[1]) - 0.004) else 0)
    a.data.foreach_set('value', vals)
    # rubber edge trim on the rim
    ep = []
    for th in np.linspace(-PI, PI, 84, endpoint=False):
        y = rim_y(th); p, nn = shell_at(th, y); q = merid(th, m_at(y) - 0.02); up = (Vector(q) - Vector(p)).normalized()
        ep.append(Vector(p) - Vector(nn) * (SHELL_T * 0.5) + up * 0.0008)
    ep = kit.resample(ep + [ep[0]], 0.014)
    add(kit.sweep('trim', ep, 0.0056, 6, M['rubber'], caps=False), thin=True)
    # the drawcord hem: a rolled channel of the cover's cloth, bunched
    hp, ths = [], []
    for th in np.linspace(-PI, PI, 80, endpoint=False): p, _ = shell_at(th, hem_y(th), 0.0012); hp.append(Vector(p)); ths.append(th)
    hp.append(hp[0]); ths.append(PI)
    add(kit.sweep('hem', hp, 0.0040, 6, M['cover'], caps=False, ribs=lambda k, s: 1.0 + 0.16 * abs(math.sin(ths[min(k, len(ths) - 1)] * 23 + 0.7 * math.sin(ths[min(k, len(ths) - 1)] * 5)))), thin=True)
    # the cord lock at the back left, lying along the hem, with the cord's two ends going into it
    th0 = -(PI - 0.36); y0 = hem_y(th0) + 0.0075; p, nn = shell_at(th0, y0, 0.0058); tg = (Vector(shell_at(th0 + 0.01, y0)[0]) - Vector(shell_at(th0 - 0.01, y0)[0])).normalized()
    lm = kit.frame_y(Vector(p), tg, nn)
    add(kit.cylinder('lock', 0.0058, 0.017, 14, lm, 0.0012, 1, M['rubber']), thin=True)
    add(kit.cylinder('lockbtn', 0.0034, 0.006, 10, lm @ TM((0, 0.0095, 0)), 0.0008, 1, M['rubber']), thin=True)
    for sgn in (-1, 1):
        a = Vector(shell_at(th0 + sgn * 0.075, hem_y(th0 + sgn * 0.075), 0.0030)[0]); b = Vector(p) + tg * (sgn * -0.0) - Vector(nn) * 0.001 + tg * (-0.0088 if sgn < 0 else 0.0088)
        mid = (a + b) / 2 + Vector(nn) * 0.0025 + Vector((0, 0.003, 0))
        add(kit.sweep('cord', kit.bezier_path([a, mid, b], 4), 0.0016, 6, M['cord'], caps=True), thin=True)
    tail = [Vector(p) + tg * 0.0095, Vector(p) + tg * 0.016 + Vector(nn) * 0.001 + Vector((0, -0.003, 0)), Vector(p) + tg * 0.021 + Vector((0, -0.002, 0))]
    add(kit.sweep('cordtail', kit.bezier_path(tail, 4), 0.0016, 6, M['cord'], caps=True), thin=True)
    add(kit.revolve('knot', [(0.0, -0.003), (0.0028, -0.0022), (0.0034, 0.0), (0.0028, 0.0022), (0.0, 0.003)], 10, kit.frame_y(tail[-1] + tg * 0.003, tg, nn), M['cord']), thin=True)
    # the cover's elastic band with sewn foliage loops
    yb = lambda th: 1.7705 + 0.0045 * (1 - math.cos(th)) / 2
    bpts, bn = [], []
    for th in np.linspace(-PI, PI, 48, endpoint=False): p, nn = shell_at(th, yb(th), 0.0003); bpts.append(p); bn.append(nn)
    bprof = [(-0.0105, -0.001), (0.0105, -0.001), (0.0105, 0.0016), (0.0085, 0.0024), (-0.0085, 0.0024), (-0.0105, 0.0016)]
    add(kit.ring_strip('band', bpts, bn, bprof, M['band']), thin=True)
    for k in range(10):  # sewn loops for foliage: a strip of the elastic bridging a short span, a little slack
        tc = -PI + 2 * PI * (k + 0.5) / 10; lp, ln = [], []
        for q in range(6):
            t = q / 5; th = tc - 0.10 + 0.20 * t; pp, nn = shell_at(th, yb(th), 0.0022 + 0.0024 * math.sin(PI * t) ** 0.7); lp.append(pp); ln.append(nn)
        add(kit.strip('loop', lp, ln, [(-0.0072, -0.0004), (0.0072, -0.0004), (0.0072, 0.0012), (-0.0072, 0.0012)], M['band'], caps=True), thin=True)
    # ---- the goggles
    gogg(M, add)
    # ---- the strap round the helmet, the slide buckle, the retaining clip
    gstrap(M, add)
    # ---- the chin strap over the knit
    chin(M, add)
    CROWN[0] = shell_at(PI - 0.45, 1.806)
    return P

def remap_tube(ob, pts, r):
    """The knit's 'param' UVs on a rolled edge: u along the edge (across the wales), v round the roll, in metres."""
    L = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)); C = 2 * PI * r
    lay = ob.data.uv_layers['param']
    for l in ob.data.loops: a, b = lay.data[l.index].uv; lay.data[l.index].uv = (b * L, a * C)

def balaclava(F, mat):
    P = F['P']; bm = bmesh.new(); lay = bm.loops.layers.uv.new('param')
    pole = bm.verts.new(kit.B(P[0, 0])); V = [[pole] * NCB] + [[bm.verts.new(kit.B(P[i, j])) for j in range(NCB)] for i in range(1, NRW)]
    VA = np.zeros((NRW, NCB))
    for i in range(1, NRW): VA[i] = VA[i - 1] + np.linalg.norm(P[i] - P[i - 1], axis=1)
    UR = 0.105; gone = set(); TI = {}
    for i in range(NRW - 1):
        for j in range(NCB):
            j2 = (j + 1) % NCB
            if KIND[i][0] == 'c' and KIND[i + 1][0] == 'c':
                if in_outline(TH[j] + PI / NCB, (YG[i, j] + YG[i + 1, j]) / 2, HM): gone.add((i, j)); continue
            if min(P[i, j, 1], P[i, j2, 1], P[i + 1, j, 1], P[i + 1, j2, 1]) > rim_y(TH[j] + PI / NCB) + 0.028: continue  # hidden under the helmet: left out
            uu = (TH[j] * UR, (TH[j] + 2 * PI / NCB) * UR)
            if i == 0: q = [(V[0][0], (0.5 * (uu[0] + uu[1]), 0.0)), (V[1][j2], (uu[1], VA[1, j2])), (V[1][j], (uu[0], VA[1, j]))]
            else: q = [(V[i][j], (uu[0], VA[i, j])), (V[i][j2], (uu[1], VA[i, j2])), (V[i + 1][j2], (uu[1], VA[i + 1, j2])), (V[i + 1][j], (uu[0], VA[i + 1, j]))]
            try: f = bm.faces.new([a for a, _ in q])
            except ValueError: continue
            for l, (_, t) in zip(f.loops, q): l[lay].uv = t
    # the eye opening: the vertices on its edge move onto the opening's outline
    edge = set()
    for (i, j) in gone:
        j2 = (j + 1) % NCB
        for v in (V[i][j], V[i][j2], V[i + 1][j2], V[i + 1][j]):
            if v.is_valid and v.link_faces: edge.add(v)
    hole = np.array([(u * RM, y) for u, y in outline(400, HM)])
    for v in edge:
        g = kit.G(v.co); th = math.atan2(g[0], -(g[2] - ZA)); d = np.linalg.norm(hole - np.array((th * RM, g[1])), axis=1); k = int(np.argmin(d))
        u2, y2 = hole[k, 0] / RM, hole[k, 1]; q = surf_pt(u2, y2)[0]; dy = g[1] - y2
        v.co = kit.B(q)
        for l in v.link_loops: a, b = l[lay].uv; l[lay].uv = (u2 * UR, b + dy)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    c = kit.B((0, 1.66, ZA))
    if sum((f.calc_center_median() - c).dot(f.normal) * f.calc_area() for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('balaclava'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new('balaclava', me)); ob.data.materials.append(mat); return ob

def gogg(M, add):
    OL = outline(64)
    X = np.array([(u * RM, y) for u, y in OL]); n = len(X)
    area = sum(X[i, 0] * X[(i + 1) % n, 1] - X[(i + 1) % n, 0] * X[i, 1] for i in range(n)); NI = []
    for i in range(n):
        t = X[(i + 1) % n] - X[i - 1]; t /= np.linalg.norm(t); NI.append(-np.array((t[1], -t[0])) * (1 if area > 0 else -1))  # inward
    def at(k, w, h, base=None):
        u = OL[k][0] + w * NI[k][0] / RM; y = OL[k][1] + w * NI[k][1]
        return gcyl(u, y, (r_frame(u) if base is None else base(u, y)) + h)
    # the frame: a moulded rim with a lip that holds the lens
    prof = [(0.0000, 0.0000), (0.0000, 0.0060), (0.0022, 0.0095), (0.0085, 0.0097), (0.0113, 0.0074), (0.0113, 0.0050), (0.0127, 0.0040), (0.0127, 0.0000)]
    Pf = np.array([[at(k, w, h) for k in range(n)] for (w, h) in prof + prof[:1]])
    fr = kit.from_grid('gframe', Pf, True, False, False, M['frame']); kit.sharp_by_angle(fr, 50); add(fr, visor=True)
    # the foam: from the knit's face up to the frame
    profF = [(-0.0012, 'b'), (0.0025, 'b'), (0.0060, 'b'), (0.0095, 'b'), (0.0122, 'b'), (0.0122, 0.0), (0.0004, 0.0), (-0.0012, -0.0016)]
    rows = []
    for (w, h) in profF + profF[:1]:
        rows.append([at(k, w, 0.0, (lambda u, y: r_env(u, y))) if h == 'b' else at(k, w, h) for k in range(n)])
    add(kit.from_grid('gfoam', np.array(rows), True, False, False, M['foam']), visor=True)
    # vents along the top of the frame
    for k in range(n):
        u, y = OL[k]
        if y > GYC and abs(u) < 0.62 and k % 3 == 0:
            p = at(k, 0.0055, 0.0098); nn = gcyl(u, y, 1.0) - gcyl(u, y, 0.0); nn[1] = 0; nn /= np.linalg.norm(nn)
            tg = at((k + 1) % n, 0.0055, 0.0098) - at(k - 1, 0.0055, 0.0098)
            add(kit.rbox('gvent', (0.0105, 0.0030, 0.0022), kit.frame_to(Vector(p), Vector(nn), Vector(np.cross(nn, tg))), 0.0007, 1, M['foam']), True, visor=True)
    # side clips where the strap is looped on
    for sx in (-1, 1):
        u = sx * (GW + 0.004 / RM); p = gcyl(u, GYC, r_frame(u) + 0.0050); nn = np.array((math.sin(u), 0, -math.cos(u)))
        cm = kit.frame_to(Vector(p), Vector(nn), (0, 1, 0))
        add(kit.rbox('gclip', (0.016, 0.034, 0.0090), cm, 0.0024, 2, M['frame']), visor=True)
        add(kit.rbox('gclipbar', (0.004, 0.026, 0.0030), cm @ TM((sx * 0.0052, 0, 0.0048)), 0.0010, 1, M['frame']), True, visor=True)

def lens(M_glass, lod):
    """The lens: two thin curved sheets inside the frame; UV v runs 0 at the bottom to 1 at the top (the game's gradient)."""
    nu, nv = (26, 7) if lod == 0 else (14, 4) if lod == 1 else (8, 2)
    W_IN = 0.0102
    P = np.zeros((2, nv + 1, nu + 1, 3)); UV = np.zeros((nv + 1, nu + 1, 2))
    for i in range(nv + 1):
        for j in range(nu + 1):
            a, b = -1 + 2 * j / nu, -1 + 2 * i / nv; m_ = max(abs(a), abs(b)); q = (abs(a) ** GP + abs(b) ** GP) ** (1 / GP)
            a2, b2 = (a * m_ / q, b * m_ / q) if q > 0 else (a, b)
            u = a2 * (GW - W_IN / RM); mid = (g_top(u) + g_bot(u)) / 2; half = (g_top(u) - g_bot(u)) / 2 - W_IN; y = mid + half * b2
            bulge = 0.0082 * max(0.0, 1 - a2 * a2) ** 0.8 * (1 - 0.3 * b2 * b2)
            r = r_frame(u) + 0.0052 + bulge
            P[0, i, j] = gcyl(u, y, r + 0.0016); P[1, i, j] = gcyl(u, y, r); UV[i, j] = ((a2 + 1) / 2, (b2 + 1) / 2)
    bm = bmesh.new(); lay = bm.loops.layers.uv.new('UVMap')
    V = [[[bm.verts.new(kit.B(P[k, i, j])) for j in range(nu + 1)] for i in range(nv + 1)] for k in range(2)]
    for i in range(nv):
        for j in range(nu):
            q = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            for k, qq in ((0, q), (1, tuple(reversed(q)))):
                f = bm.faces.new([V[k][a][b] for a, b in qq])
                for l, (a, b) in zip(f.loops, qq): l[lay].uv = tuple(UV[a, b])
    me = bpy.data.meshes.new(NAME + '_lens%d' % lod); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = kit.link(bpy.data.objects.new(NAME + '_lens%d' % lod, me)); ob.data.materials.append(M_glass); return ob

def gstrap(M, add):
    """The goggles' wide elastic strap: from the side clips back over the temples, over the helmet's rim and round its back."""
    u0 = GW + 0.004 / RM + 0.010 / RM
    def ys(a):
        K = [(u0, GYC), (1.45, 1.7030), (2.0, 1.7225), (2.6, 1.7370), (PI, 1.7410)]
        for (a0, y0_), (a1, y1) in zip(K, K[1:]):
            if a <= a1: return lerp(y0_, y1, sm((a - a0) / (a1 - a0)) * 0.6 + (a - a0) / (a1 - a0) * 0.4)
        return K[-1][1]
    ths = list(np.linspace(u0, 2 * PI - u0, 56)); R, Y = [], []
    for th in ths:
        a = abs(wrapa(th)); y = ys(a)
        r = r_env(wrapa(th), min(Y0, max(1.566, y))) + 0.0060
        if y > rim_y(th) - 0.012:  # on and just under the helmet: over the shell, its trim and the drawcord hem
            rs = shell_r(th, y); h = 1.0 - sm(abs(y - hem_y(th)) / 0.012)
            r = max(r, rs + 0.0016 + 0.0062 * h if y > rim_y(th) - 0.002 else rs + 0.0066 - 0.0050 * sm((rim_y(th) - y) / 0.012))
        R.append(r); Y.append(y)
    R = np.array(R)
    for _ in range(2): R = np.array([R[max(0, i - 2):i + 3].max() for i in range(len(R))])
    for _ in range(2): R = np.array([R[max(0, i - 2):i + 3].mean() for i in range(len(R))])
    for k, th in enumerate(ths):  # start on the clips
        a = abs(wrapa(th)); t = sm((a - u0) / 0.22)
        R[k] = lerp(r_frame(u0) + 0.0050, R[k], t)
    pts = [Vector(cyl(th, y, r)) for th, y, r in zip(ths, Y, R)]
    nrm = [Vector((math.sin(th), 0.0, -math.cos(th))) for th in ths]
    sprof = [(-0.019, -0.0003), (0.019, -0.0003), (0.019, 0.0012), (0.0175, 0.0021), (-0.0175, 0.0021), (-0.019, 0.0012)]
    st = kit.strip('gstrap', pts, nrm, sprof, M['elastic'], caps=True)
    lay = st.data.uv_layers['param']  # u across the strap (0..1), v along it in metres
    L = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))
    for l in st.data.loops:
        a, b = lay.data[l.index].uv; jj = int(round(a * len(sprof))) % len(sprof)
        lay.data[l.index].uv = ((sprof[jj][0] + 0.019) / 0.038, b * L)
    add(st)
    # the slide buckle (back right) and the retaining clip (back centre) on the strap
    for th, kind in ((PI - 0.52, 'slide'), (PI, 'clip')):
        k = int(np.argmin([abs(wrapa(t - th)) for t in ths])); p = pts[k]; nn = nrm[k]; tg = (pts[min(k + 1, len(pts) - 1)] - pts[max(0, k - 1)]).normalized()
        up = nn.cross(tg).normalized()
        if kind == 'slide':
            m = kit.frame_to(p + nn * 0.0034, nn, up)
            add(kit.rbox('slide', (0.026, 0.044, 0.0042), m, 0.0016, 2, M['frame']))
            for dx in (-0.0062, 0.0062): add(kit.rbox('slidebar', (0.0034, 0.038, 0.0024), m @ TM((dx, 0, 0.0028)), 0.0008, 1, M['frame']), True)
        else:
            m = kit.frame_to(p + nn * 0.0036, nn, up)
            add(kit.rbox('rclip', (0.022, 0.052, 0.0048), m, 0.0020, 2, M['rubber']))
            add(kit.rbox('rcliptab', (0.014, 0.010, 0.0030), m @ TM((0, 0.024, 0.0030)), 0.0010, 1, M['rubber']), True)

def chin(M, add):
    w_, h_ = 0.016, 0.0022
    prof = [(-w_ / 2, 0.0), (w_ / 2, 0.0), (w_ / 2, h_ * 0.6), (w_ * 0.42, h_), (-w_ * 0.42, h_), (-w_ / 2, h_ * 0.6)]
    def on_knit(th, y, off): return surf_pt(th, y, off)
    for sx in (-1, 1):
        J, Jn = on_knit(sx * 1.30, 1.616, 0.0016)
        E, En = on_knit(sx * 0.20, 1.578, 0.0016)
        for key, tha in (('f', 1.33), ('r', 2.04)):
            th = sx * tha; A0 = np.array(shell_at(th, rim_y(th) + 0.006, -SHELL_T - 0.0015)[0])
            yb_ = rim_y(th) - 0.010; B_, _ = on_knit(th * 0.98 if key == 'f' else th * 0.96, min(Y0, yb_), 0.0016)
            way = [Vector(A0), Vector(B_)] + [Vector(on_knit(lerp(th * (0.98 if key == 'f' else 0.96), sx * 1.30, t), lerp(yb_, 1.616, t), 0.0016)[0]) for t in (0.45,)] + [Vector(J)]
            pts = kit.resample(kit.bezier_path(way, 5), 0.008); nr = []
            for p in pts:
                g = np.array(p); th_ = math.atan2(g[0], -(g[2] - ZA)); yy = min(Y0, max(1.566, g[1]))
                nr.append(Vector(on_knit(th_, yy, 0)[1]) if g[1] < rim_y(th_) - 0.002 else Vector(shell_at(th_, g[1])[1]))
            add(kit.strip('cstrap', pts, nr, prof, M['webbing']), True)
        way = [Vector(J)] + [Vector(on_knit(lerp(sx * 1.30, sx * 0.20, t), lerp(1.616, 1.578, t), 0.0016)[0]) for t in (0.33, 0.66)] + [Vector(E)]
        pts = kit.resample(kit.bezier_path(way, 5), 0.008)
        nr = [Vector(on_knit(math.atan2(p[0], -(p[2] - ZA)), min(Y0, max(1.566, p[1])), 0)[1]) for p in pts]
        add(kit.strip('cstrap', pts, nr, prof, M['webbing']), True)
        jm = kit.frame_to(Vector(J) + Vector(Jn) * 0.0024, Vector(Jn), (0, 1, 0))
        add(kit.rbox('jring', (0.020, 0.014, 0.0040), jm, 0.0014, 1, M['frame']), True)
        if sx < 0:
            q, qn = on_knit(sx * 0.86, 1.598, 0.0030); tg = Vector(E) - Vector(J)
            add(kit.rbox('buckle', (0.024, 0.030, 0.0060), kit.frame_to(Vector(q), Vector(qn), tg), 0.0018, 2, M['frame']))
            add(kit.rbox('buckletab', (0.012, 0.009, 0.0026), kit.frame_to(Vector(q) + Vector(qn) * 0.0038 + tg.normalized() * 0.004, Vector(qn), tg), 0.0008, 1, M['frame']), True)
    # the chin cup, lying on the knit under the chin
    nu_, nv_ = 10, 5; OUTG = np.zeros((nv_ + 1, nu_ + 1, 3)); ING = np.zeros_like(OUTG)
    for i in range(nv_ + 1):
        for j in range(nu_ + 1):
            a, b = -1 + 2 * j / nu_, -1 + 2 * i / nv_; m_ = max(abs(a), abs(b)); q = (abs(a) ** 3 + abs(b) ** 3) ** (1 / 3)
            if q > 0: a, b = a * m_ / q, b * m_ / q
            th = a * 0.21; y = lerp(1.5660, 1.5880, (b + 1) / 2)
            p, nn = on_knit(th, y, 0.0010); ING[i, j] = p; OUTG[i, j] = p + nn * (0.0036 * (1 - 0.5 * m_ ** 3))
    add(slab('chincup', OUTG, ING, M['webbing']))  # a soft padded cup of the strap's webbing under the chin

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

def lens_glass_fix(ob):
    """Outer sheet faces out, inner sheet faces in (toward the eyes)."""
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); c = kit.B((0, GYC, ZA))
    for k, f in enumerate(bm.faces):
        out = (f.calc_center_median() - c).dot(f.normal) > 0
        if (k % 2 == 0) != out: f.normal_flip()
    bm.to_mesh(me); bm.free(); return ob

def face_attr(ob, key):
    a = ob.data.attributes.get(key); vals = [0] * len(ob.data.polygons)
    if a: a.data.foreach_get('value', vals)
    return vals

# ================================================================== skinning
BONES = [b[0] for b in kit.SK]
def skin_all(ob, rig):
    """Knit faces: each vertex takes the two bones of the nearest skin / shirt point; everything else the head."""
    S = sources(); me = ob.data; kv = set(); vals = face_attr(ob, 'knit')
    for p in me.polygons:
        if vals[p.index]: kv.update(p.vertices)
    groups = {}; cnt = {}
    def g(name):
        if name not in groups: groups[name] = ob.vertex_groups.new(name=name)
        return groups[name]
    for v in me.vertices:
        if v.index in kv:
            co, i, d = S['kd'].find(Vector(kit.G(v.co))); w = S['W'][i]; t = w[2] / 255.0
            ws = {}
            ws[BONES[w[0]]] = ws.get(BONES[w[0]], 0.0) + (1 - t); ws[BONES[w[1]]] = ws.get(BONES[w[1]], 0.0) + t
        else: ws = {'head': 1.0}
        for b, x in ws.items():
            if x > 0.001: g(b).add([v.index], x, 'REPLACE'); cnt[b] = cnt.get(b, 0) + 1
    ob.parent = rig; ob.matrix_parent_inverse = Matrix.Identity(4)
    m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig
    log('%s weights:' % ob.name, ', '.join('%s %d' % kv_ for kv_ in sorted(cnt.items(), key=lambda x: -x[1])))

# ================================================================== checks
HP = []
def enforce(ob, need=0.0098):
    """The same measure as kit.clearance (rays from the head's centre): any vertex closer than `need` beyond a head point on
    its ray (six heads, near and far detail) moves out along the ray. Fixes what the coarse field and the decimation lose."""
    if not HP:
        A = np.concatenate([kit.game_part('head%d' % t, l)[0] for t in range(6) for l in (0, 2)]); HP.append(A[A[:, 1] > 1.545])
    C = np.array((0, 1.69, -0.02)); hp = HP[0] - C; hl = np.linalg.norm(hp, axis=1); hd = hp / hl[:, None]; rmax = hl.max() + need + 0.002
    me = ob.data; n = len(me.vertices); co = np.zeros(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    g = kit.G_np(co) - C; gl = np.linalg.norm(g, axis=1); gd = g / np.maximum(gl, 1e-9)[:, None]; moved = 0; most = 0.0
    for i in np.where(gl < rmax)[0]:
        cs = hd @ gd[i]; k = cs > math.cos(0.03)
        if not k.any(): continue
        want = hl[k].max() + need
        if gl[i] < want:
            most = max(most, want - gl[i]); co[i] = kit.B_np(C + gd[i] * want); moved += 1
    me.vertices.foreach_set('co', co.ravel()); me.update()
    # then exactly the check's rays, one per head point: a face hit too close has its corners moved out along their rays
    Cb = kit.B(C); HPB = [kit.B(p) for p in HP[0]]; fixed_f = 0
    left = 0
    for it in range(10):
        bm = bmesh.new(); bm.from_mesh(me); tree = BVHTree.FromBMesh(bm); bm.free(); push = {}  # (the check's own triangulation)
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
    log('%s: %d vertices moved out for clearance (at most %.1f mm), then %d more for faces (%d still to move after the last pass)' % (ob.name, moved, most * 1000, fixed_f, left))

def check(lods):
    for k, hl in ((0, 0), (2, 2)):
        hd = [('head%d' % t, kit.game_part('head%d' % t, hl)[0]) for t in range(6)]
        for nm, d, p, hp in kit.clearance([lods[k]], hd, below=1.545, with_hit=True):
            log('clearance lod%d / %s: %.1f mm at %s (hit %s)' % (k, nm, d * 1000, p, hp))

def helmet_gap(parts):
    """How close the inside of the helmet comes to the knit (rays from the head's centre out through the knit)."""
    sh = [o for o in parts if o.name.startswith('shell')][0]; bal = [o for o in parts if o.name.startswith('balaclava')][0]
    bm = bmesh.new(); bm.from_mesh(sh.data); tree = BVHTree.FromBMesh(bm); c = kit.B((0, 1.69, ZA)); best = (1e9, None)
    for v in bal.data.vertices:
        g = kit.G(v.co); d = v.co - c; L = d.length
        if g[1] < rim_y(math.atan2(g[0], -(g[2] - ZA))) + 0.004: continue
        hit = tree.ray_cast(c, d / L, 1.0)
        if hit[0] is None: continue
        s = (hit[0] - c).length - L
        if s < best[0]: best = (s, tuple(round(x, 4) for x in g))
    bm.free(); log('helmet inside to knit: nearest %.1f mm at %s' % (best[0] * 1000, best[1]))

def goggle_gap(parts):
    sh = [o for o in parts if o.name.startswith('shell') or o.name.startswith('trim')]
    bm = bmesh.new()
    for o in sh: bm.from_mesh(o.data)
    tree = BVHTree.FromBMesh(bm); best = (1e9, None)
    for o in parts:
        if not o.name.startswith(('gframe', 'gclip')): continue
        for v in o.data.vertices:
            loc, nrm, idx, dist = tree.find_nearest(v.co)
            if dist < best[0]: best = (dist, tuple(round(x, 4) for x in kit.G(v.co)))
    bm.free(); log('goggles to helmet: nearest %.1f mm at %s' % (best[0] * 1000, best[1]))

def decimate_keep_rim(src, target, name):
    """kit.decimate, except the shell's painted rim band (between the cover's hem line and the rim) is left as it is:
    collapsing it into the white cover above tears dark teeth into the cover's edge. A vertex group weights everything
    else 1 and the band 0, so the collapse works only on the rest."""
    o = kit.copy(src, name); vg = o.vertex_groups.new(name='dec'); keep = []
    for v in o.data.vertices:
        g = kit.G(v.co); th = math.atan2(g[0], -(g[2] - CEQ[2])); r = math.hypot(g[0], g[2] - ZA)
        band = g[1] < hem_y(th) + 0.006 and g[1] > rim_y(th) - 0.008 and abs(r - shell_r(th, max(g[1], rim_y(th)))) < 0.012
        vg.add([v.index], 0.0 if band else 1.0, 'REPLACE'); keep.append(band)
    n0 = kit.tris(o)
    for _ in range(3):
        n = kit.tris(o)
        if n <= target * 1.04: break
        m = o.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = max(0.02, target / n); m.use_collapse_triangulate = True
        m.vertex_group = 'dec'; m.vertex_group_factor = 1.0; kit.apply(o)
    o.vertex_groups.remove(o.vertex_groups['dec'])
    log('%s: %d -> %d triangles (%d rim-band vertices kept)' % (name, n0, kit.tris(o), sum(keep)))
    return o

def tag_hidden(ob):
    """Faces on the helmet that are never seen: the lining above the rim, and the buried or inward-facing undersides of the
    parts lying on the cover (band, loops, hem, strap). Their baked colour is black occlusion; the far levels leave them
    out before decimating, or the collapse drags them through the cover as dark specks."""
    me = ob.data; knit = face_attr(ob, 'knit'); opt = face_attr(ob, 'opt'); inner = face_attr(ob, 'inner'); vals = []
    names = [s.material.name if s.material else '' for s in ob.material_slots]
    for f in me.polygons:
        c = kit.G(f.center); th = math.atan2(c[0], -(c[2] - CEQ[2])); h = 0
        outer = names[f.material_index] in ('cover', 'shellpaint') if f.material_index < len(names) else False
        if inner[f.index]: h = 1
        elif not knit[f.index] and not opt[f.index] and c[1] > rim_y(th) + 0.004:
            r = math.hypot(c[0], c[2] - ZA); n = Vector(kit.G(f.normal)); sn = Vector(shell_at(th, c[1])[1]); low = r < shell_r(th, c[1]) - 0.0006
            if outer: h = 1 if (low and n.dot(sn) < 0.3) else 0  # (the cover's own gathers dip in too, but face out)
            elif low or n.dot(sn) < -0.5: h = 1
        vals.append(h)
    a = me.attributes.get('hidden') or me.attributes.new('hidden', 'INT', 'FACE'); a.data.foreach_set('value', vals)
    log('%s: %d hidden faces left out of the far levels' % (ob.name, sum(vals)))

def denoise(maps):
    """The Cycles AO bake and the AO-driven grime are grainy; the grain is invisible on screen but costs the WebP files a
    lot. A soft blur (the occlusion, roughness and metalness 2 px, the colour a light 1 px) takes it out."""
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
    field(); log('knit field ready; frame radius at the middle %.4f, at the sides %.4f' % (r_frame(0.0), r_frame(GW)))
    M = mats()
    parts = build(M)
    for o in parts: kit.apply(o)
    helmet_gap(parts); goggle_gap(parts)
    counts = sorted(((kit.tris(o), o.name) for o in parts), reverse=True); log('parts:', ', '.join('%s %d' % (n, t) for t, n in counts[:30]), '... total', sum(t for t, _ in counts))
    p, nn = CROWN[0]; log('ANCHOR crownBack p=[%.4f, %.4f, %.4f] n=[%.3f, %.3f, %.3f]' % (*p, *nn))
    lo = kit.join(parts, NAME + '_lod0'); kit.clean(lo); enforce(lo); tag_hidden(lo)
    log('lod0 opaque tris', kit.tris(lo))
    if FAST:
        gm = kit.gltf_material('fastglass', color=(0.75, 0.42, 0.12), rough=0.04, metal=0.8, alpha=0.9); g = lens_glass_fix(lens(gm, 0))
        check([lo, lo, lo])
        fast_preview(H); return
    kit.unwrap(lo, angle=52, margin=0.003, density={'cover': 1.0, 'shellpaint': 0.8, 'liner': 0.25, 'rubber': 0.7, 'frame': 1.0, 'foam': 0.5, 'knit': 1.5, 'elastic': 1.0, 'band': 0.9, 'webbing': 0.7, 'cord': 0.8, 'metal': 1.0})
    os.makedirs(WORK, exist_ok=True)
    maps = kit.bake(lo, TEX, samples_ao=96, colorways={'extro': lambda: kit.set_nation('extro')}, clean_tagged=True)
    denoise(maps)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',))
    mat = kit.gltf_material(NAME, files); optm = mat.copy(); optm.name = NAME + '_opt'
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(optm)
    vis = face_attr(lo, 'opt'); lo.data.polygons.foreach_set('material_index', [1 if v else 0 for v in vis])
    l1c = kit.copy(lo, NAME + '_lod1c'); kit.drop_tagged(l1c, 'hidden'); kit.drop_tagged(l1c, 'thin'); l1 = decimate_keep_rim(l1c, 4450, NAME + '_lod1'); kit.remove(l1c)
    l2c = kit.copy(lo, NAME + '_lod2c'); kit.drop_tagged(l2c); kit.drop_tagged(l2c, 'hidden'); l2 = kit.decimate(l2c, target_tris=1050, name=NAME + '_lod2x'); kit.remove(l2c)  # (keeping the rim here costs the goggles their shape)
    c = kit.B((0, 1.69, CEQ[2]))
    for v in l2.data.vertices:  # the far head is coarse: 2 % more room round the head's centre, 4 % round the neck (unseen at that distance)
        g = kit.G(v.co)
        if g[1] > 1.56: v.co = c + (v.co - c) * 1.02
        elif g[1] > 1.47: k = 1.0 + 0.04 * min(1.0, (g[1] - 1.47) / 0.03); v.co = kit.B((g[0] * k, g[1], ZA + (g[2] - ZA) * k))
    for o in (l1, l2): enforce(o); kit.sharp_by_angle(o, 55)
    glassm = kit.gltf_material(NAME + '_glass', color=(0.75, 0.42, 0.12), rough=0.04, metal=0.6, alpha=0.9)
    lods = []
    for k, o in enumerate((lo, l1, l2)):
        g = lens_glass_fix(lens(glassm, k)); o2 = kit.join([o, g], NAME + '_lod%d' % k); lods.append(o2)
        log('lod%d: %d triangles' % (k, kit.tris(o2)))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods: skin_all(o, rig)
    for o in lods:
        for key in ('opt', 'knit', 'inner', 'hidden', 'thin'):
            a = o.data.attributes.get(key)
            if a: o.data.attributes.remove(a)
    check(lods)
    kit.export_glb(OUT, lods, rig, webp_quality=76)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'images:', [i.get('mimeType') for i in J.get('images', [])])
    preview(H)

V = [('front', (0, 1.66, -0.85), (0, 1.66, -0.02), 50), ('side', (0.85, 1.66, -0.01), (0, 1.65, -0.01), 50), ('back', (0, 1.70, 0.85), (0, 1.64, 0), 50),
     ('threequarter', (-0.55, 1.80, -0.66), (0, 1.66, -0.02), 50), ('close', (-0.22, 1.70, -0.38), (0, 1.67, -0.06), 50), ('below', (0.35, 1.32, -0.75), (0, 1.60, -0.02), 50)]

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
