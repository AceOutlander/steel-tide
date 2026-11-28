# Heavy Ballistic armoured suit (Elite; the riot-gear set worn with heavy_helmet.glb): hard composite plates over a soft
# armour vest, worn over the fleet fatigues (fatigues.py: the camouflage blouse and trousers are the layer under the armour).
#   Torso: a soft armour vest of cordura (bound edges, webbing rows on the side panels, shoulder straps with buckles)
#   carrying a moulded chest plate and three abdominal lames that overlap downwards, a back plate and three back lames; a
#   high armoured collar of two telescoping hard bands (high at the back and sides, open at the throat with a buckled
#   strap) lined with quilted padding. Arms: shoulder guards of three articulated lames (a cap with a painted nation
#   chevron, two lames, riveted), upper-arm plates, elbow cops over padding, two-piece forearm guards with buckled straps.
#   Legs: a heavy padded duty belt with a cast buckle, a two-piece groin flap, two-lame thigh guards, hard shin guards over
#   the boots with two buckled straps, metatarsal guards over the laces. Heavy boots (the fatigues' laced boots under the
#   guards) and armoured gloves (knuckle and finger plates, padded gauntlet cuffs). Plates have real thickness, rounded
#   bevels, a moulded panel line, rivets, chipped paint on the edges, scratches and grime. Fictional: no real marks.
# Cloth faces (the fatigues) carry only shading; the game multiplies them by the nation's camouflage (gear.js '_camo').
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\heavy_suit.py [-- --preview <folder>] [--probe]
# Writes assets/cosmetics/heavy_suit.glb (meshes heavy_suit_lod0 / _lod1 / _lod2; materials 'heavy_suit' (armour, vest,
# boots, gloves, belt) and 'heavy_suit_camo' (the fatigues' cloth)) and heavy_suit_extro.webp (the Extro colourway).
#
# Skinning: cloth and the vest keep the body's weights; each plate is rigid (one set of weights) so it never shears, and
# the lames of a segmented part take blends that hand the motion over from one bone to the next (shoulder: chest to upper
# arm; collar: chest to neck), with their overlaps hiding the joints. The collar is sized round all six necks and inside
# the riot helmet's neck protector at any head turn (measured from heavy_helmet.glb).
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
import kit, garment as gm
import fatigues as F
from kit import log
from garment import Mesh, BI, NB, TILE, sm, unit

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
PROBE = '--probe' in ARGS
NAME = 'heavy_suit'
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', NAME)
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '.glb')
TEX = 2048
PI = math.pi
SX = {'R': 1.0, 'L': -1.0}
ZC = -0.012                         # the neck's axis (x = 0, z = ZC), as in fatigues.py
Y_VH = 1.058                        # the vest's hem (just above the belt)
VEST_NP, VEST_NN = np.array([0, 1.466, 0.0]), unit([0, 1.0, -0.39])   # the vest's neckline plane (lower in front)
DET, MID, HID = gm.TAG_DETAIL, gm.TAG_MID, gm.TAG_HIDDEN
STEPK = 1.9                         # plate outlines: points this many times the step each plate asks for (the triangle budget)
_refine = gm.refine
def _refine_lean(M, body, name, target, *a, **k):  # the fatigues under the armour need fewer triangles (most is covered)
    return _refine(M, body, name, {'blouse': 3500, 'trousers': 2200}.get(name, target), *a, **k)
gm.refine = _refine_lean
_lod_from = gm.lod_from
def _lod_lean(src, name, target, *a, **k):  # the boots (under shin and metatarsal guards) and the gloves (under plates)
    return _lod_from(src, name, {'bootR_d': 1050, 'bootL_d': 1050, 'gloveR_d': 850, 'gloveL_d': 850}.get(name, target), *a, **k)
gm.lod_from = _lod_lean

def g(v, s): return np.exp(-(np.asarray(v) / s) ** 2)
def W1(**kw):
    r = np.zeros(NB)
    for k, v in kw.items(): r[BI[k]] = v
    return r

# ================================================================== outlines
def fillet(pts, radii, seg=4):
    """A closed outline through the corners `pts` (2D, any winding), each corner rounded by its radius (quadratic
    curves). Returns the points counter-clockwise."""
    P = [np.asarray(p, float) for p in pts]; n = len(P); out = []
    if not hasattr(radii, '__len__'): radii = [radii] * n
    for i in range(n):
        p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % n]; r = radii[i]
        if r <= 0: out.append(p1); continue
        d1 = unit(p0 - p1); d2 = unit(p2 - p1); ang = math.acos(float(np.clip(d1 @ d2, -1, 1)))
        t = min(r / max(1e-6, math.tan(ang / 2)), 0.45 * np.linalg.norm(p0 - p1), 0.45 * np.linalg.norm(p2 - p1))
        a = p1 + d1 * t; b = p1 + d2 * t
        for k in range(seg + 1): s = k / seg; out.append((1 - s) ** 2 * a + 2 * (1 - s) * s * p1 + s * s * b)
    O = np.array(out); area = 0.5 * np.sum(O[:, 0] * np.roll(O[:, 1], -1) - np.roll(O[:, 0], -1) * O[:, 1])
    return O if area > 0 else O[::-1]

def mirror_x(half):
    """Corners given for a >= 0 from the bottom centre to the top centre: the whole outline, mirrored about a = 0."""
    h = [np.asarray(p, float) for p in half]; return h + [np.array([-p[0], p[1]]) for p in h[::-1] if abs(p[0]) > 1e-9]

def seg_dist(Q, O):
    """Distance of each point of Q (m, 2) to the closed outline O (n, 2), and the arc length of its nearest point."""
    A = O; Bp = np.roll(O, -1, 0); d = Bp - A; L = np.linalg.norm(d, axis=1); cum = np.concatenate([[0], np.cumsum(L)[:-1]])
    q = Q[:, None, :] - A[None]; t = np.clip((q * d[None]).sum(2) / np.maximum(1e-12, (d * d).sum(1))[None], 0, 1)
    c = A[None] + d[None] * t[..., None]; D = np.linalg.norm(Q[:, None, :] - c, axis=2); k = D.argmin(1)
    return D[np.arange(len(Q)), k], cum[k] + t[np.arange(len(Q)), k] * L[k]

# ================================================================== surfaces to lay plates on
class RaySurf:
    """A smooth base for a hard plate: rays (origin o(a, b), inward direction d) are cast at the surfaces under the plate
    over a grid of the plate's own coordinates (a, b) in metres; the hit distances are min-filtered (the plate rests on the
    highest bumps: pockets, folds, the boots' blousing) and blurred, so a plate is a fair curve, not a copy of the cloth's
    wrinkles. at(a, b) -> (point, outward normal, weights)."""
    def __init__(self, surf, ray, a0, a1, b0, b1, step=0.006, win=0.02, blur=2):
        self.a = np.arange(a0 - 0.03, a1 + 0.03 + 1e-9, step); self.b = np.arange(b0 - 0.03, b1 + 0.03 + 1e-9, step)
        na, nb = len(self.a), len(self.b); O = np.zeros((nb, na, 3)); D = np.zeros((nb, na, 3)); T = np.full((nb, na), np.nan); Wg = np.zeros((nb, na, NB))
        for j, bb in enumerate(self.b):
            for i, aa in enumerate(self.a):
                o, d = ray(aa, bb); O[j, i] = o; D[j, i] = d; h = surf.hit(o, d)
                if h is not None: T[j, i] = (h[0] - o) @ d; Wg[j, i] = h[2]
        bad = np.isnan(T)
        if bad.all(): raise RuntimeError('RaySurf: no hits')
        if bad.any():  # fill misses from the nearest hit in the grid
            jj, ii = np.where(~bad); kd = KDTree(len(jj))
            for k, (y, x) in enumerate(zip(jj, ii)): kd.insert((float(x), float(y), 0.0), k)
            kd.balance()
            for y, x in zip(*np.where(bad)): _, k, _ = kd.find((float(x), float(y), 0.0)); T[y, x] = T[jj[k], ii[k]]; Wg[y, x] = Wg[jj[k], ii[k]]
        r = max(1, int(round(win / step))); Tm = T.copy()
        def sh(A, dj, di):  # shift with edge clamping
            out = np.roll(A, (dj, di), (0, 1))
            if dj > 0: out[:dj] = A[:dj]
            if dj < 0: out[dj:] = A[dj:]
            if di > 0: out[:, :di] = A[:, :di]
            if di < 0: out[:, di:] = A[:, di:]
            return out
        for _ in range(r): Tm = np.minimum.reduce([Tm, sh(Tm, 1, 0), sh(Tm, -1, 0), sh(Tm, 0, 1), sh(Tm, 0, -1)])
        for _ in range(r + blur): Tm = (sh(Tm, 1, 0) + 2 * Tm + sh(Tm, -1, 0)) / 4; Tm = (sh(Tm, 0, 1) + 2 * Tm + sh(Tm, 0, -1)) / 4
        Tm = np.minimum(Tm, T + 0.003)  # (never more than 3 mm under the raw surface)
        self.P = O + D * Tm[..., None]; self.W = Wg
        Pa = np.gradient(self.P, axis=1); Pb = np.gradient(self.P, axis=0); N = np.cross(Pa, Pb)
        N /= np.maximum(1e-12, np.linalg.norm(N, axis=2, keepdims=True)); N *= np.where((N * D).sum(2) > 0, -1.0, 1.0)[..., None]
        self.N = N; self.step = step
    def at(self, a, b):
        fa = (a - self.a[0]) / self.step; fb = (b - self.b[0]) / self.step
        i = int(np.clip(np.floor(fa), 0, len(self.a) - 2)); j = int(np.clip(np.floor(fb), 0, len(self.b) - 2)); u = float(np.clip(fa - i, 0, 1)); v = float(np.clip(fb - j, 0, 1))
        def bil(G): return (G[j, i] * (1 - u) + G[j, i + 1] * u) * (1 - v) + (G[j + 1, i] * (1 - u) + G[j + 1, i + 1] * u) * v
        return bil(self.P), unit(bil(self.N)), bil(self.W)

def ray_dir(C, U, V, D):
    C, U, V, D = (np.asarray(x, float) for x in (C, U, V, D)); D = unit(D)
    return lambda a, b: (C + U * a + V * b - D * 0.4, D)

def ray_cyl(c0, axis, s0, R0):
    """Around an axis: a = arc length at radius R0 from the direction s0, b = distance along the axis from c0."""
    c0 = np.asarray(c0, float); axis = unit(axis); s0 = np.asarray(s0, float); s0 = unit(s0 - axis * (s0 @ axis)); f0 = np.cross(axis, s0)
    def ray(a, b):
        t = a / R0; d = s0 * math.cos(t) + f0 * math.sin(t); return c0 + axis * b + d * 0.45, -d
    return ray

def ray_sph(c, fwd, up, R0):
    """From a centre: a = arc length round `up` from `fwd` (longitude x R0), b = latitude x R0."""
    c = np.asarray(c, float); up = unit(up); fwd = np.asarray(fwd, float); fwd = unit(fwd - up * (fwd @ up)); side = np.cross(up, fwd)
    def ray(a, b):
        lo, la = a / R0, b / R0; d = (fwd * math.cos(lo) + side * math.sin(lo)) * math.cos(la) + up * math.sin(la); return c + d * 0.45, -d
    return ray

def lay(surf, ray, outline, margin=0.0, **kw):
    """A RaySurf over the outline's bounding box."""
    O = np.asarray(outline); return RaySurf(surf, ray, O[:, 0].min() - margin, O[:, 0].max() + margin, O[:, 1].min() - margin, O[:, 1].max() + margin, **kw).at

def tilt(b_top, b_bot, base=0.0018, rise=0.0085, flare=None):
    """A lame's underside: `base` off its base at the top edge (tucked under the plate above), rising to base + rise at the
    bottom edge (riding over the plate below). flare: only over the last `flare` metres above the bottom edge."""
    if flare is None: return lambda a, b: base + rise * float(sm((b_top - b) / (b_top - b_bot)))
    return lambda a, b: base + rise * float(sm((b_bot + flare - b) / flare))

# ================================================================== a hard plate
def hplate(at, outline, th=0.007, bev=0.0032, crown=0.0, step=0.014, lift=None, mat='plate', tag=0, weights=None, rigid=True, inner=(0.55,), mark=0, origin=(0.0, 0.0), under=None):
    """A moulded plate: the outline (a, b) laid on at(a, b) -> (point, normal, weights); its underside lift(a, b) (default
    2 mm) off the base, its top face th above that with the edge rounded by a quarter-round bevel; crown: extra height in
    the middle (a domed plate). under: the underside's material (default the plate's). Vertex attributes: 'seam' (distance
    in from the edge: the material's panel line and edge wear), 'along' (metres round the edge), 'pa', 'pb' (plate
    coordinates from `origin`, for painted marks), 'mark'. weights: one row for the whole plate (else the average of the
    base's weights if rigid, or the base's per vertex)."""
    O, per = gm.resample2(outline, step * STEPK); n = len(O); cen = O.mean(0)
    inn = np.zeros((n, 2))
    for i in range(n):
        t = unit(O[(i + 1) % n] - O[i - 1]); inn[i] = (-t[1], t[0])
    dmin, _ = seg_dist(cen[None], O); inr = float(dmin[0])
    ins = [e for e in (0.0, bev * 0.45, bev) if e < inr * 0.6]
    rings = [O + inn * e for e in ins]; last = rings[-1]
    rings += [cen + (last - cen) * s for s in inner]
    lf = lift or (lambda a, b: 0.002)
    def hgt(e, a, b):
        ee = min(e, bev); top = th - bev + math.sqrt(max(0.0, bev * bev - (bev - ee) ** 2))
        return lf(a, b) + top + crown * float(sm(e / 0.05))
    allq = np.concatenate(rings + [cen[None]]); E, AL = seg_dist(allq, O); E[:n] = 0.0
    pts, nrm, Wv, seam, along, pab = [], [], [], [], [], []
    for k, q in enumerate(allq):
        p, nn, w = at(q[0], q[1]); pts.append(p + nn * hgt(float(E[k]), q[0], q[1])); nrm.append(nn); Wv.append(w); seam.append(float(E[k])); along.append(AL[k]); pab.append(q - np.asarray(origin))
    nr = len(rings); faces = []; fm = []
    for r in range(nr - 1):
        for i in range(n): faces.append([r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i]); fm.append(mat)
    c0 = nr * n
    for i in range(n): faces.append([(nr - 1) * n + i, (nr - 1) * n + (i + 1) % n, c0]); fm.append(mat)
    uvl = [tuple(q) for q in allq]  # the plate's own UVs (metres): top as laid out, side wall unfolded round it, underside beside it
    s0 = len(pts)  # the side wall down to the underside, then the underside (its own ring, one more ring and a centre)
    for i in range(n):
        p, nn, w = at(O[i][0], O[i][1]); pts.append(p + nn * lf(O[i][0], O[i][1])); nrm.append(nn); Wv.append(w); seam.append(0.0); along.append(AL[i]); pab.append(O[i] - np.asarray(origin)); uvl.append(tuple(O[i] - inn[i] * (th - bev + 0.0005)))
    for i in range(n): faces.append([(i + 1) % n, i, s0 + i, s0 + (i + 1) % n]); fm.append(mat)
    sh = np.array([np.ptp(O[:, 0]) + 0.014, 0.0])
    d0 = len(pts)
    for i in range(n): pts.append(pts[s0 + i]); nrm.append(nrm[s0 + i]); Wv.append(Wv[s0 + i]); seam.append(0.0); along.append(AL[i]); pab.append(pab[s0 + i]); uvl.append(tuple(O[i] + sh))
    u0 = len(pts); ur = cen + (O - cen) * 0.55
    for i in range(n):
        p, nn, w = at(ur[i][0], ur[i][1]); pts.append(p + nn * (lf(ur[i][0], ur[i][1]) + 0.0004)); nrm.append(nn); Wv.append(w); seam.append(0.02); along.append(AL[i]); pab.append(ur[i] - np.asarray(origin)); uvl.append(tuple(ur[i] + sh))
    for i in range(n): faces.append([d0 + (i + 1) % n, d0 + i, u0 + i, u0 + (i + 1) % n]); fm.append(under or mat)
    uc = len(pts); p, nn, w = at(cen[0], cen[1]); pts.append(p + nn * (lf(cen[0], cen[1]) + 0.0007)); nrm.append(nn); Wv.append(w); seam.append(0.05); along.append(0.0); pab.append(cen - np.asarray(origin)); uvl.append(tuple(cen + sh))
    for i in range(n): faces.append([u0 + (i + 1) % n, u0 + i, uc]); fm.append(under or mat)
    M = Mesh(np.array(pts), faces, np.array(Wv), mat, tag); M.mat = fm
    Tn = gm.mesh_normals(M); s = sum(Tn[n + i] @ nrm[n + i] for i in range(n))
    if s < 0: M.faces = [f[::-1] for f in M.faces]
    UVp = np.array(uvl); M.A['bu'] = UVp[:, 0]; M.A['bv'] = UVp[:, 1]; M.A['hasuv'] = np.ones(M.n); M.A['undr'] = (np.arange(M.n) >= d0).astype(float)
    M.A['seam'] = np.array(seam); M.A['along'] = np.array(along); P2 = np.array(pab); M.A['pa'] = P2[:, 0]; M.A['pb'] = P2[:, 1]; M.A['mark'] = np.full(M.n, float(mark))
    if weights is not None: M.W[:] = gm.limit2(np.asarray(weights, float)[None])[0]
    elif rigid: M.W[:] = gm.limit2(M.W.mean(0, keepdims=True))[0]
    else: M.W = gm.limit2(M.W)
    M.cuv = [[(0.0, 0.0)] * len(f) for f in M.faces]
    M.top = (at, hgt, O)
    return M

def on_plate(Mp, a, b, up=0.0):
    at, hgt, O = Mp.top; p, nn, _ = at(a, b); e = float(seg_dist(np.array([[a, b]]), O)[0][0]); return p + nn * (hgt(e, a, b) + up), nn

def rivet_at(p, nn, w, r=0.0043, h=0.0021, seg=6, mat='rivet', tag=DET):
    """A domed rivet head standing on a surface point p with normal nn (18 triangles)."""
    nn = unit(nn); U = unit(np.cross(nn, [0, 1.0, 0]) if abs(nn[1]) < 0.9 else np.cross(nn, [1.0, 0, 0])); V = np.cross(nn, U)
    pts = [p + nn * h]
    for rad, hh in ((r * 0.62, h * 0.82), (r, -0.0005)):
        for j in range(seg): a = 2 * PI * (j + 0.5 * (rad == r)) / seg; pts.append(p + nn * hh + (U * math.cos(a) + V * math.sin(a)) * rad)
    faces = [[0, 1 + j, 1 + (j + 1) % seg] for j in range(seg)] + [[1 + j, 1 + seg + j, 1 + seg + (j + 1) % seg, 1 + (j + 1) % seg] for j in range(seg)]
    M = Mesh(np.array(pts), faces, None, mat, tag); M.W[:] = w; gm.fix_out(M, p - nn * 0.01)
    M.A['seam'] = np.full(M.n, 0.01); M.cuv = [[(0.0, 0.0)] * len(f) for f in M.faces]
    return M

def rivets(Mp, pts_ab, r=0.0043, h=0.0021, mat='rivet', tag=DET):
    """Domed rivets on a plate at plate coordinates (a, b), weighted like the plate."""
    out = []
    for a, b in pts_ab:
        p, nn = on_plate(Mp, a, b); out.append(rivet_at(p - nn * 0.0003, nn, Mp.W[0], r, h, mat=mat, tag=tag))
    return out

def stamp(M, row):
    M.W[:] = gm.limit2(np.asarray(row, float)[None])[0]; return M

def ring_strap(surf, c, s0, y, w=0.02, th=0.0026, seg=24, off=0.0012, wrow=None, mat='web', tag=MID):
    """A strap round a limb (and the plates on it) at height y: the radius round the axis (c, vertical) is the highest
    hit across the strap's width, max-filtered and smoothed round the ring, so the strap runs taut over plate edges."""
    c = np.asarray(c, float); up = np.array([0, 1.0, 0]); s0 = unit(np.asarray(s0, float) - up * (np.asarray(s0, float) @ up)); f0 = np.cross(up, s0)
    R = np.full(seg, np.nan); D = []
    for j in range(seg):
        t = 2 * PI * j / seg; d = s0 * math.cos(t) + f0 * math.sin(t); D.append(d)
        for yy in (y - w * 0.5, y, y + w * 0.5):
            o = c + up * yy; h = surf.hit(o + d * 0.45, -d)
            if h is not None: R[j] = np.nanmax([R[j], (h[0] - o) @ d])
    if np.isnan(R).any(): R[np.isnan(R)] = np.nanmean(R)
    R0_ = R.copy()
    for _ in range(2): R = np.maximum((np.roll(R, 1) + 2 * R + np.roll(R, -1)) / 4, R0_)  # smoothed, never under the raw hits
    R += off
    prof = [(-0.5, 0.1), (-0.44, 1.0), (0.44, 1.0), (0.5, 0.1)]; m = len(prof); pts = []
    for j in range(seg):
        for a, o in prof: pts.append(c + up * (y + a * w) + D[j] * (R[j] + o * th))
    faces = [[j * m + k, j * m + (k + 1) % m, ((j + 1) % seg) * m + (k + 1) % m, ((j + 1) % seg) * m + k] for j in range(seg) for k in range(m)]
    M = Mesh(np.array(pts), faces, None, mat, tag)
    Tn = gm.mesh_normals(M); k0 = 1  # a vertex on the outer face of the first column
    if Tn[k0] @ D[0] < 0: M.faces = [f[::-1] for f in M.faces]
    if wrow is not None: stamp(M, wrow)
    M.A['seam'] = np.tile([0.0, 0.004, 0.004, 0.0], seg); M.A['along'] = np.repeat(np.arange(seg) * 2 * PI / seg * R.mean(), m)
    M.cuv = [[(0.0, 0.0)] * len(f) for f in M.faces]; M.ring = (c, D, R + th)
    return M

def strap_buckle(M, j, wrow, w=0.028, h=0.022):
    """A buckle on a ring strap at column j."""
    c, D, R = M.ring; d = D[j]; y = M.co[j * 4 + 1][1]; p = c + np.array([0, y, 0]) + d * R[j]
    up = np.array([0, 1.0, 0]); t = np.cross(up, d)
    return buckle_at(p, d, t, wrow, w, h)

def buckle_at(p, nn, t, wrow, w=0.03, h=0.024, tag=MID):
    """A side-release buckle lying on a strap at p (normal nn, the strap running along t): body and the tongue's bar."""
    nn = unit(nn); t = unit(t - nn * (t @ nn)); v = np.cross(nn, t); out = []
    for (cx, ww, hh, dd) in ((0.0, w, h, 0.0055),):
        O = fillet([(-ww / 2, -hh / 2), (ww / 2, -hh / 2), (ww / 2, hh / 2), (-ww / 2, hh / 2)], min(0.004, hh * 0.3))
        q = p + t * cx
        at = lambda a, b, q=q: (q + t * a + v * b, nn, wrow)
        out.append(hplate(at, O, th=dd, bev=0.0015, step=0.0065, lift=lambda a, b: -0.0006, mat='buckle', tag=tag, weights=wrow, inner=()))
    return out

def buckle(surf, C, D, U, w=0.034, h=0.026, rigid_w=None, tag=MID):
    """A buckle on a strap hit from C along D (U: along the strap)."""
    hp = surf.hit(np.asarray(C) - unit(D) * 0.2, D) or surf.nearest(C); p, n, wv = hp
    return buckle_at(p, n, np.asarray(U, float), rigid_w if rigid_w is not None else gm.limit2(wv[None])[0], w, h, tag)

# ================================================================== cutting a region out of a cloth mesh
def cut(M, sdf, ref, iters=6):
    """Keeps the faces of M whose corners are on average inside sdf (> 0), then moves the new open edges onto sdf = 0
    along the surface (ref: a Surf of the uncut cloth), so the cut is a clean line."""
    S = sdf(M.co); keep = [i for i, f in enumerate(M.faces) if S[f].mean() > 0]
    vs = sorted(set(v for i in keep for v in M.faces[i])); remap = {v: k for k, v in enumerate(vs)}
    R = Mesh(M.co[vs], [[remap[v] for v in M.faces[i]] for i in keep], M.W[vs]); R.mat = [M.mat[i] for i in keep]; R.tag = [M.tag[i] for i in keep]; R.cuv = [M.cuv[i] for i in keep]
    R.A = {k: v[vs] for k, v in M.A.items()}
    for L in gm.boundary_loops(R.faces):
        L = np.array(L)
        for _ in range(iters):
            P = R.co[L]; s = sdf(P); e = 1e-4; gr = np.zeros_like(P)
            for k in range(3): dp = np.zeros(3); dp[k] = e; gr[:, k] = (sdf(P + dp) - sdf(P - dp)) / (2 * e)
            for j, v in enumerate(L):
                _, nn, _ = ref.nearest(R.co[v]); gt = gr[j] - nn * (gr[j] @ nn); gg = gt @ gt
                if gg > 1e-9: R.co[v] = ref.nearest(R.co[v] - gt * s[j] / gg * 0.9)[0]
        for _ in range(2):  # a little smoothing along the cut
            P = R.co[L]; Q = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
            for j, v in enumerate(L): R.co[v] = ref.nearest(Q[j])[0]
    return R

def smax(a, b, k=0.012):
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0, 1); return a * h + b * (1 - h) + k * h * (1 - h)

def vest_sdf(P):
    """> 0 inside the vest: above the hem, below the neckline, outside the armholes (elliptic cylinders across the
    shoulders, only beyond x 0.15)."""
    P = np.atleast_2d(P); x, y, z = P[:, 0], P[:, 1], P[:, 2]
    s_hem = y - Y_VH; s_neck = smax(np.hypot(x, z - ZC) - 0.092, -((P - VEST_NP) @ VEST_NN), 0.01)  # off the neck, or below a tilted plane
    ell = (np.sqrt(((y - 1.405) / 0.108) ** 2 + ((z + 0.004) / 0.09) ** 2) - 1.0) * 0.09
    s_arm = smax(0.158 - np.abs(x), ell)
    return np.minimum(np.minimum(s_hem, s_neck), s_arm)

# ================================================================== the vest (soft armour)
def make_vest(bl, B):
    """The vest is cut from the body's own surface (the blouse's neckline is too wide: the fatigues' collar covers it), then
    dressed 22-26 mm off the body, over the blouse."""
    def keep(i, c, f):
        P = B.co[f]
        if (B.anyarm[f] > 0.5).all() and ((P[:, 1] < 1.40).any() or (np.abs(P[:, 0]) > 0.16).all()): return False  # (the MakeHuman shoulder tops carry arm weights: they stay)
        if (B.anyleg[f] > 0.5).all() or (P[:, 1] > 1.6).any() or (B.W[f, BI['head']] > 0.3).any(): return False
        return vest_sdf(P).mean() > -0.03
    R = gm.region(B, keep)
    V = cut(R, vest_sdf, gm.Surf(R))
    for _ in range(4):  # no pinched corners (a vertex where two open edges meet twice): drop the faces round them
        cnt = {}
        for f in V.faces:
            for k in range(len(f)): a, b = f[k], f[(k + 1) % len(f)]; key = (min(a, b), max(a, b)); cnt[key] = cnt.get(key, 0) + 1
        deg = np.zeros(V.n, int)
        for (a, b), c in cnt.items():
            if c == 1: deg[a] += 1; deg[b] += 1
        pin = set(np.where(deg > 2)[0].tolist())
        if not pin: break
        log('vest: %d pinched vertices at %s' % (len(pin), [tuple(np.round(V.co[v], 3)) for v in list(pin)[:4]]))
        V = gm.subset(V, lambda i, pin=pin: not (set(V.faces[i]) & pin))
    V.mat = ['vest'] * len(V.faces); ob = gm.to_object(V, 'vest', {'vest': bpy.data.materials['vest']}); lo = gm.lod_from(ob, 'vest_d', 1500); kit.remove(ob)
    V = gm.from_object(lo, 'vest'); kit.remove(lo)
    N = gm.mesh_normals(V); y = V.co[:, 1]; x = V.co[:, 0]; z = V.co[:, 2]
    off = 0.0235 + 0.0035 * sm((1.25 - y) / 0.1) * (z < 0)
    V.co = V.co + N * off[:, None]
    ease = off * 0.9
    nb = gm.adjacency(V.n, V.faces); bset = set(v for L in gm.boundary_loops(V.faces) for v in L); P = V.co.copy(); rg = gm.region_of(V.W)
    for _ in range(8):  # relaxed (Taubin) so it bridges the chest and the small of the back like a stiff panel
        for f in (0.5, -0.52):
            Q = P.copy()
            for i in range(V.n):
                if len(nb[i]): Q[i] = P[i] + f * (P[nb[i]].mean(0) - P[i]) * (0.4 if i in bset else 1.0)
            P = Q
        P = gm.clear(P, B, ease, {}, rg)
    V.co = P
    arm = np.array([gm.BI[n + sd] for sd in 'LR' for n in ('uarm', 'larm')]); wa = V.W[:, arm].sum(1, keepdims=True); k = np.minimum(1.0, 0.3 / np.maximum(wa, 1e-9))  # a stiff vest: at most 30% on an arm
    V.W[:, arm] *= k; V.W[:, gm.BI['chest']] += (wa * (1 - k))[:, 0]; V.W = gm.limit2(V.W)
    for k in ('fh', 'fv', 'fd'): V.A[k] = V.attr(k) * 0.3
    V.A['wear'] = np.zeros(V.n)
    V.mat = ['vest'] * len(V.faces); V.cuv = [[(0.0, 0.0)] * len(f) for f in V.faces]
    loops = gm.boundary_loops(V.faces); log('vest: %d verts %d faces, open edges %s' % (V.n, len(V.faces), [(len(L), np.round(V.co[L].mean(0), 3), np.round(V.co[L].min(0), 3), np.round(V.co[L].max(0), 3)) for L in loops]))
    bv = np.array(sorted(set(v for L in loops for v in L))); P = V.co[bv]
    neck = P[(np.hypot(P[:, 0], P[:, 2] - ZC) < 0.125) & (P[:, 1] > 1.42)]  # the neckline's points (the loops may be traced joined)
    for L in loops:
        if len(L) < 6: continue
        gm.hem(V, L, th=0.0064, depth=0.022, roll=0.0030, mat='binding')
    return V, neck

# ================================================================== torso plates
def torso_plates(V, surf):
    out = []
    F_ = ray_dir((0, 0, -0.6), (1, 0, 0), (0, 1, 0), (0, 0, 1)); B_ = ray_dir((0, 0, 0.6), (1, 0, 0), (0, 1, 0), (0, 0, -1))
    # chest plate: scooped under the collar, cut away at the armpits; its bottom flares over the first lame
    chest = fillet(mirror_x([(0, 1.206), (0.140, 1.214), (0.153, 1.29), (0.141, 1.36), (0.118, 1.425), (0.088, 1.455), (0.046, 1.442), (0, 1.434)]), [0.05, 0.022, 0.03, 0.05, 0.03, 0.02, 0.03, 0.05, 0.03, 0.02, 0.03, 0.05, 0.03, 0.022])
    at = lay(surf, F_, chest, win=0.05, blur=4)
    P = hplate(at, chest, th=0.0085, bev=0.004, crown=0.004, step=0.015, lift=tilt(1.25, 1.206, base=0.0022, rise=0.0095, flare=0.035), inner=(0.68, 0.36))
    out.append(P)
    out += rivets(P, [(0.118, 1.236), (-0.118, 1.236), (0.112, 1.40), (-0.112, 1.40)])
    # three abdominal lames, each tucked under the one above and riding over the one below
    for k, (bt, bb, w) in enumerate([(1.228, 1.146, 0.147), (1.164, 1.088, 0.143), (1.106, 1.030, 0.138)]):
        O = fillet(mirror_x([(0, bb - 0.004), (w, bb), (w + 0.004, bt), (0, bt)]), [0.05, 0.016, 0.016, 0.05, 0.016, 0.016])
        at = lay(surf, F_, O, win=0.045, blur=4)
        L = hplate(at, O, th=0.0075, bev=0.0034, crown=0.002, step=0.016, lift=tilt(bt, bb, base=0.0018, rise=0.0092))
        out.append(L); out += rivets(L, [(w - 0.014, (bt + bb) / 2), (-(w - 0.014), (bt + bb) / 2)], r=0.0038)
    # back plate and three back lames
    back = fillet(mirror_x([(0, 1.206), (0.142, 1.214), (0.152, 1.30), (0.140, 1.40), (0.112, 1.462), (0.070, 1.484), (0, 1.480)]), [0.05, 0.022, 0.03, 0.05, 0.03, 0.03, 0.05, 0.03, 0.03, 0.05, 0.03, 0.022])
    at = lay(surf, B_, back, win=0.05, blur=4)
    P = hplate(at, back, th=0.0085, bev=0.004, crown=0.003, step=0.015, lift=tilt(1.25, 1.206, base=0.0022, rise=0.0095, flare=0.035), inner=(0.68, 0.36))
    out.append(P); out += rivets(P, [(0.12, 1.236), (-0.12, 1.236), (0.10, 1.44), (-0.10, 1.44)])
    for k, (bt, bb, w) in enumerate([(1.228, 1.146, 0.146), (1.164, 1.088, 0.142), (1.106, 1.034, 0.136)]):
        O = fillet(mirror_x([(0, bb - 0.003), (w, bb), (w + 0.003, bt), (0, bt)]), [0.05, 0.016, 0.016, 0.05, 0.016, 0.016])
        at = lay(surf, B_, O, win=0.045, blur=4)
        L = hplate(at, O, th=0.0075, bev=0.0034, crown=0.002, step=0.016, lift=tilt(bt, bb, base=0.0018, rise=0.0092))
        out.append(L); out += rivets(L, [(w - 0.014, (bt + bb) / 2), (-(w - 0.014), (bt + bb) / 2)], r=0.0038)
    return out

def vest_straps(V, surf):
    """Webbing rows on the side panels, shoulder straps with buckles."""
    out = []
    for s in 'LR':
        sx = SX[s]
        for y in (1.14, 1.19, 1.24):
            pts = []
            for a in np.linspace(0.98, 2.12, 9):
                d = np.array([sx * math.sin(a), 0, -math.cos(a)]); h = surf.hit(np.array([0, y, 0.0]) + d * 0.5, -d)
                if h is not None: pts.append(h[0])
            if len(pts) > 3: out.append(gm.strap_path(surf, pts, 0.025, 0.0024, 'web', MID, step=0.016))
        # shoulder strap: from the chest plate's top over the shoulder to the back plate
        pts = []
        for z in np.linspace(-0.085, 0.09, 9):
            h = surf.hit(np.array([sx * 0.126, 1.75, z]), np.array([0, -1.0, 0]))
            if h is not None: pts.append(h[0])
        if len(pts) > 3:
            st = gm.strap_path(surf, pts, 0.036, 0.0032, 'web', MID); out.append(st)
            s2 = gm.Surf(st); p = pts[2]; _, nn, _ = s2.nearest(p)
            out += buckle(s2, p + nn * 0.02, -nn, np.array([0, 0, 1.0]), w=0.03, h=0.03)
    return out

# ================================================================== the collar
def collar(V, neck_loop, env):
    """Two telescoping hard bands round the neck (the upper inside the lower), each in two halves meeting at the back
    under a riveted cover, open at the throat; quilted lining inside (the bands' undersides) and a padded roll along the
    top edge."""
    Pn = neck_loop; an = np.arctan2(Pn[:, 0], -(Pn[:, 2] - ZC)); rn = np.hypot(Pn[:, 0], Pn[:, 2] - ZC); o = np.argsort(an)
    an, rn, yn = an[o], rn[o], Pn[o, 1]
    def per(f):
        a3 = np.concatenate([an - 2 * PI, an, an + 2 * PI]); f3 = np.concatenate([f, f, f]); return lambda a: float(np.interp(((a + PI) % (2 * PI)) - PI, a3, f3))
    RN = per(rn); YN = per(yn)
    LIM = lambda y: float(np.interp(y, [1.48, 1.50, 1.54, 1.58, 1.60], [0.135, 0.126, 0.110, 0.101, 0.100]))  # the riot helmet's neck protector, any turn, less 5 mm
    R0 = 0.1; out = []
    def band(y0f, y1f, rbot, rtop, w, tag):
        """at(a, b) for a band: a = angle x R0 (0 at the front, round through the back), b in 0..1 bottom to top."""
        def surf_pt(a, b):
            ph = a / R0; y = y0f(ph) + (y1f(ph) - y0f(ph)) * b; r = rbot(ph) + (rtop(ph) - rbot(ph)) * float(sm(b * 1.0))
            return np.array([r * math.sin(ph), y, ZC - r * math.cos(ph)])
        def at(a, b):
            p = surf_pt(a, b); e = 1e-3; da = surf_pt(a + e, b) - surf_pt(a - e, b); db = surf_pt(a, b + e) - surf_pt(a, b - e)
            nn = unit(np.cross(db, da)); radial = np.array([p[0], 0, p[2] - ZC])
            if nn @ radial < 0: nn = -nn
            return p, nn, w
        return at
    PH0 = 0.55  # half the opening at the throat (radians)
    Q = lambda ph: abs(((ph + PI) % (2 * PI)) - PI)  # 0 at the throat, pi at the back
    # lower band: from inside the vest's neck edge, 24 mm (sides, where the shoulders are high) to 40 mm (back) above it,
    # its top kept 23 mm off every neck (room for the upper band inside it) and inside the helmet's neck protector
    lo_y0 = lambda ph: YN(ph) - 0.016; lo_y1 = lambda ph: YN(ph) + float(np.interp(Q(ph), [PH0, PI / 2, PI], [0.03, 0.024, 0.04]))
    lo_rb = lambda ph: RN(ph) + 0.008
    lo_rt = lambda ph: min(max(RN(ph) + 0.002, env(ph, lo_y1(ph)) + 0.023), LIM(lo_y1(ph)) - 0.006)
    # upper band: from 16 mm inside the lower band's top up to 1.512 at the throat, 1.595 at the sides and the back
    up_y0 = lambda ph: lo_y1(ph) - 0.016
    up_top = lambda ph: max(float(np.interp(Q(ph), [PH0, 1.0, PI / 2, 2.3, PI], [1.512, 1.54, 1.595, 1.59, 1.592])), up_y0(ph) + 0.032)
    up_rb = lambda ph: lo_rt(ph) - 0.0115
    up_rt = lambda ph: max(min(up_rb(ph) - 0.003, env(ph, up_top(ph)) + 0.011, LIM(up_top(ph)) - 0.0085), env(ph, up_top(ph)) + 0.009)  # (narrowing to 11 mm off the neck)
    def fair(f, passes=6):  # sampled round the neck, made symmetric and smoothed: a hard band has no ripples
        A = np.linspace(-PI, PI, 97)[:-1]; v = np.array([f(a) for a in A]); v = (v + v[::-1][np.r_[len(v) - 1, 0:len(v) - 1]]) / 2
        for _ in range(passes): v = (np.roll(v, 1) + 2 * v + np.roll(v, -1)) / 4
        A3 = np.concatenate([A - 2 * PI, A, A + 2 * PI]); v3 = np.concatenate([v, v, v]); return lambda ph: float(np.interp(((ph + PI) % (2 * PI)) - PI, A3, v3))
    lo_y0, lo_y1, lo_rb, lo_rt, up_y0, up_top, up_rb, up_rt = (fair(f) for f in (lo_y0, lo_y1, lo_rb, lo_rt, up_y0, up_top, up_rb, up_rt))
    wl = W1(chest=1.0); wu = W1(chest=0.55, neck=0.45)
    halves = []
    for side in (1, -1):
        for (y0f, y1f, rb, rt, w, th, nm) in ((lo_y0, lo_y1, lo_rb, lo_rt, wl, 0.0075, 'lo'), (up_y0, up_top, up_rb, up_rt, wu, 0.0068, 'up')):
            at0 = band(y0f, y1f, rb, rt, w, 0)
            # outline in (a, b): a from the throat round to the back (this side), b = 0..1 scaled to metres (0.05)
            A0, A1 = PH0 * R0, (PI - 0.012) * R0
            hb = 0.05
            at = (lambda at0, side: (lambda a, b: at0(side * a, b / hb)))(at0, side)
            # three articulated segments a side (front, flank, back), 3 mm apart, riveted at their ends
            cuts = [A0 + (A1 - A0) * f for f in (0.0, 0.34, 0.67, 1.0)]
            for k in range(3):
                s0 = cuts[k] + (0.0015 if k else 0.0); s1 = cuts[k + 1] - (0.0015 if k < 2 else 0.0)
                O = fillet([(s0, 0.0), (s1, 0.0), (s1, hb), (s0 + (0.004 if k == 0 else 0.0), hb)], [0.008 if k == 0 else 0.004, 0.004 if k < 2 else 0.0, 0.004 if k < 2 else 0.0, 0.012 if k == 0 else 0.004])
                P = hplate(at, O, th=th, bev=0.003, crown=0.0, step=0.012, lift=lambda a, b: 0.0015, under='quilt', inner=(0.6,), weights=w, rigid=False)
                out.append(P); out += rivets(P, [(s0 + 0.009, hb * 0.5)] + ([(s1 - 0.009, hb * 0.5)] if k < 2 else []), r=0.0038)
            halves.append((nm, side, P, at, A0, A1, hb))
    # the cover over the back seam of each band
    for nm, side, P, at, A0, A1, hb in halves:
        if side != 1: continue
        def atc(a, b, at=at): return at(PI * R0 + a, b)  # (a round the back centre; the band's surface is periodic)
        Oc = fillet([(-0.02, 0.004), (0.02, 0.004), (0.02, hb - 0.004), (-0.02, hb - 0.004)], 0.006)
        C = hplate(atc, Oc, th=0.0045, bev=0.002, step=0.01, lift=lambda a, b: (0.0085 if nm == 'lo' else 0.0078), weights=(wl if nm == 'lo' else wu))
        out.append(C); out += rivets(C, [(0, 0.012), (0, hb - 0.012)], r=0.004)
    # padded roll along the upper band's top edge (inside), and the throat strap with a buckle
    for side in (1, -1):
        pts = []
        for ph in np.linspace(PH0 + 0.02, PI, 16):
            r = up_rt(ph) - 0.0005; y = up_top(ph) + 0.0025; pts.append(np.array([side * r * math.sin(ph), y, ZC - r * math.cos(ph)]))
        tb = gm.tube(pts, 0.0048, 6, 'quilt', MID); stamp(tb, wu); out.append(tb)
    return out, dict(PH0=PH0, lo_y0=lo_y0, lo_rb=lo_rb, RN=RN, YN=YN)

def throat_strap(cinfo):
    """A webbing strap across the opening at the throat, a buckle in the middle (low enough for the chin)."""
    PH0, lo_rb, YN = cinfo['PH0'], cinfo['lo_rb'], cinfo['YN']; pts = []
    for ph in np.linspace(-PH0 - 0.12, PH0 + 0.12, 9):
        r = lo_rb(ph) + 0.0105 + 0.002 * math.cos(ph * 2); y = YN(ph) + 0.004
        pts.append(np.array([r * math.sin(ph), y, ZC - r * math.cos(ph)]))
    st = strap_free(pts, 0.022, 0.003, 'web', W1(chest=1.0)); out = [st]
    s2 = gm.Surf(st); p = pts[4]; _, nn, _ = s2.nearest(p)
    out += buckle(s2, p + nn * 0.02, -nn, np.array([1.0, 0, 0]), w=0.032, h=0.024, rigid_w=W1(chest=1.0))
    return out

def strap_free(pts, w, th, mat, wrow, tag=MID):
    """A flat strap along a polyline in the air (its face toward +normal = away from the neck axis)."""
    P = [np.asarray(p, float) for p in pts]; n = len(P); out = []; prof = [(-0.5, 0.0), (-0.5, 0.8), (-0.42, 1.0), (0.42, 1.0), (0.5, 0.8), (0.5, 0.0)]
    for k in range(n):
        t = unit(P[min(n - 1, k + 1)] - P[max(0, k - 1)]); radial = unit(np.array([P[k][0], 0, P[k][2] - ZC])); s = unit(np.cross(t, radial)); nn = unit(np.cross(s, t))
        if nn @ radial < 0: nn = -nn
        for a, o in prof: out.append(P[k] + s * a * w + nn * o * th)
    m = len(prof); faces = [[k * m + j, k * m + j + 1, (k + 1) * m + j + 1, (k + 1) * m + j] for k in range(n - 1) for j in range(m - 1)]
    faces.append(list(range(m))[::-1]); faces.append([(n - 1) * m + j for j in range(m)])
    M = Mesh(np.array(out), faces, None, mat, tag); stamp(M, wrow)
    c = np.array([0, np.mean([p[1] for p in P]), ZC]); gm.fix_out(M, c)
    M.A['seam'] = np.full(M.n, 0.004); M.A['along'] = np.repeat(np.linspace(0, 0.2, n), m); M.cuv = [[(0.0, 0.0)] * len(f) for f in M.faces]
    return M

# ================================================================== arms
def arm_plates(bl, V, s):
    sx = SX[s]; out = []
    sleeve = gm.subset(bl, lambda i, sx=sx: (bl.A['arm'][bl.faces[i]] > 0.5).all() and (bl.co[bl.faces[i]][:, 0] * sx > 0.08).all())
    up = gm.Surf(gm.merge([sleeve, gm.subset(V, lambda i: (V.co[V.faces[i]][:, 0] * sx > 0.05).all())]))
    arm = gm.Surf(sleeve)
    # shoulder guard: a cap and two lames (spherical layout round the shoulder)
    ray = ray_sph((sx * 0.172, 1.392, 0.0), (sx, 0, 0), (0, 1, 0), 0.1)
    cw = W1(chest=0.5, **{'uarm' + s: 0.5}); l2w = W1(chest=0.2, **{'uarm' + s: 0.8}); l3w = W1(**{'uarm' + s: 1.0})
    cap = fillet([(-0.118, -0.006), (0.118, -0.006), (0.098, 0.066), (0.052, 0.112), (-0.052, 0.112), (-0.098, 0.066)], [0.02, 0.02, 0.04, 0.03, 0.03, 0.04])
    at = lay(up, ray, cap, win=0.024)
    C = hplate(at, cap, th=0.0078, bev=0.0036, crown=0.006, step=0.015, lift=tilt(0.11, -0.006, base=0.0045, rise=0.0095, flare=0.03), inner=(0.66, 0.33), weights=cw, mark=1, origin=(0.0, 0.03))
    out.append(C)
    l2 = fillet([(-0.112, -0.046), (0.112, -0.046), (0.116, 0.004), (-0.116, 0.004)], [0.016, 0.016, 0.016, 0.016])
    at2 = lay(up, ray, l2, win=0.024)
    L2 = hplate(at2, l2, th=0.0072, bev=0.0033, crown=0.002, step=0.016, lift=tilt(0.004, -0.046, base=0.004, rise=0.0092), weights=l2w)
    out.append(L2)
    l3 = fillet([(-0.104, -0.085), (0.104, -0.085), (0.108, -0.036), (-0.108, -0.036)], [0.016, 0.016, 0.016, 0.016])
    at3 = lay(up, ray, l3, win=0.024)
    L3 = hplate(at3, l3, th=0.007, bev=0.0032, crown=0.002, step=0.016, lift=tilt(-0.036, -0.085, base=0.0038, rise=0.009), weights=l3w)
    out.append(L3)
    for P, pts in ((C, [(-0.1, 0.006), (0.1, 0.006)]), (L2, [(-0.098, -0.02), (0.098, -0.02)]), (L3, [(-0.09, -0.06), (0.09, -0.06)])): out += rivets(P, pts, r=0.0042)
    # upper-arm plate (cylindrical round the arm)
    cy = ray_cyl((sx * 0.198, 0, 0.0), (0, 1, 0), (sx, 0, 0.0), 0.06)
    ua = fillet([(-0.078, 1.168), (0.078, 1.168), (0.082, 1.292), (-0.082, 1.292)], [0.02, 0.02, 0.016, 0.016])
    at = lay(arm, cy, ua, win=0.02)
    U = hplate(at, ua, th=0.0068, bev=0.0032, crown=0.002, step=0.016, lift=tilt(1.292, 1.168, base=0.0038, rise=0.004), weights=l3w)
    out.append(U); out += rivets(U, [(-0.064, 1.272), (0.064, 1.272)], r=0.0038)
    # elbow: a padded cup and a domed cop (half upper arm, half forearm)
    ew = W1(**{'uarm' + s: 0.5, 'larm' + s: 0.5})
    ey = ray_cyl((sx * 0.198, 0, 0.0), (0, 1, 0), (sx * 0.25, 0, 1.0), 0.045)  # round the arm, centred on the elbow's point
    pad = fillet([(-0.05, 1.072), (0.05, 1.072), (0.05, 1.172), (-0.05, 1.172)], 0.035)
    at = lay(arm, ey, pad, win=0.016)
    out.append(hplate(at, pad, th=0.0085, bev=0.0042, crown=0.002, step=0.014, mat='pad', weights=ew, lift=lambda a, b: 0.0015))
    cop = fillet([(-0.038, 1.082), (0.038, 1.082), (0.04, 1.16), (-0.04, 1.16)], 0.028)
    E = hplate(at, cop, th=0.0068, bev=0.0032, crown=0.007, step=0.013, weights=ew, lift=lambda a, b: 0.0105)
    out.append(E); out += rivets(E, [(0, 1.121)], r=0.0055, h=0.003)
    # forearm guard: two plates over the outside of the forearm, straps round it with buckles
    fy = ray_cyl((sx * 0.198, 0, 0.004), (0, 1, 0), (sx, 0, 0.12), 0.048)
    lw = W1(**{'larm' + s: 1.0}); fpl = []
    for (bt, bb, ww, base) in ((1.098, 1.026, 0.072, 0.0032), (1.036, 0.944, 0.066, 0.0024)):
        O = fillet([(-ww, bb), (ww, bb), (ww + 0.004, bt), (-ww - 0.004, bt)], [0.014, 0.014, 0.018, 0.018])
        at = lay(arm, fy, O, win=0.02)
        P = hplate(at, O, th=0.0068, bev=0.0032, crown=0.002, step=0.016, lift=tilt(bt, bb, base=base, rise=0.0085 if bb > 1.0 else 0.003), weights=lw)
        out.append(P); fpl.append(P)
    fs = gm.Surf(gm.merge([sleeve] + fpl))
    for y in (1.064, 0.968):
        b = ring_strap(fs, (sx * 0.198, 0, 0.004), (0, 0, -1.0), y, w=0.019, seg=16, wrow=lw); out.append(b)
        if y > 1.0: out += strap_buckle(b, 0, lw, w=0.026, h=0.02)
    return out

# ================================================================== legs
def leg_plates(tr, s):
    sx = SX[s]; lx = sx * 0.092; out = []
    leg = gm.subset(tr, lambda i: (tr.co[tr.faces[i]][:, 0] * sx > -0.005).all())
    ls = gm.Surf(leg); uw = W1(**{'uleg' + s: 1.0})
    cy = ray_cyl((sx * 0.095, 0, 0.0), (0, 1, 0), (sx * 0.38, 0, -1.0), 0.085)
    for (bt, bb, w0, w1, base, rise) in ((0.878, 0.772, 0.064, 0.068, 0.0032, 0.0095), (0.786, 0.640, 0.066, 0.058, 0.003, 0.004)):
        O = fillet([(-w1, bb), (w1, bb), (w0, bt), (-w0, bt)], [0.03, 0.03, 0.02, 0.02])
        at = lay(ls, cy, O, win=0.026)
        P = hplate(at, O, th=0.0072, bev=0.0034, crown=0.003, step=0.016, lift=tilt(bt, bb, base=base, rise=rise), weights=uw)
        out.append(P); out += rivets(P, [(-w0 + 0.014, bt - 0.016), (w0 - 0.014, bt - 0.016)], r=0.0038)
    # a strap round the thigh holding the lower plate
    tp = gm.Surf(gm.merge([leg] + [p for p in out if p.mat[0] == 'plate']))
    b = ring_strap(tp, (sx * 0.095, 0, 0.0), (sx * 0.6, 0, -1.0), 0.707, w=0.024, seg=24, wrow=uw); out.append(b); out += strap_buckle(b, 0, uw)
    return out

def groin(surf):
    F_ = ray_dir((0, 0, -0.6), (1, 0, 0), (0, 1, 0), (0, 0, 1)); out = []
    up = fillet(mirror_x([(0, 0.902), (0.058, 0.906), (0.074, 1.0), (0, 1.0)]), [0.03, 0.02, 0.01, 0.01, 0.01, 0.01, 0.02][:6])
    at = lay(surf, F_, up, win=0.03)
    U = hplate(at, up, th=0.0075, bev=0.0035, crown=0.003, step=0.015, lift=tilt(1.0, 0.902, base=0.012, rise=0.006), weights=W1(hips=1.0))
    out.append(U); out += rivets(U, [(0.05, 0.985), (-0.05, 0.985)], r=0.004)
    lo = fillet(mirror_x([(0, 0.818), (0.04, 0.83), (0.056, 0.918), (0, 0.918)]), [0.03, 0.03, 0.01, 0.01, 0.01, 0.03][:6])
    at = lay(surf, F_, lo, win=0.03)
    L = hplate(at, lo, th=0.0072, bev=0.0034, crown=0.002, step=0.015, lift=tilt(0.918, 0.818, base=0.0115, rise=0.006), weights=W1(ulegR=0.5, ulegL=0.5))
    out.append(L); out += rivets(L, [(0.04, 0.905), (-0.04, 0.905)], r=0.0038)
    return out

def belt(tr):
    """A padded duty belt over the trousers' waist, a webbing belt on it with a cast buckle."""
    surf = gm.Surf(tr); out = []
    wax = lambda y: (np.array([0, y, -0.03]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
    pad = gm.band(surf, wax, [0.992, 1.008, 1.034, 1.052], 52, 0.006, 0.009, 'beltpad'); stamp(pad, W1(hips=1.0)); out.append(pad)
    s2 = gm.Surf(pad)
    web = gm.band(s2, wax, [1.004, 1.022, 1.040], 52, 0.0008, 0.0035, 'web', 0, open_gap=(-0.26, 0.26)); stamp(web, W1(hips=1.0)); out.append(web)
    bk = gm.panel(s2, np.array([0.0, 1.022, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.07, 0.05, 0.0068, r=0.009, step=0.01, mat='metal', tag=0, rigid=True, D=np.array([0, 0, 1.0]), edge=0.6, near=(0.0016, 0.005))
    stamp(bk, W1(hips=1.0)); out.append(bk)
    s3 = gm.Surf(bk)
    for x in (-0.018, 0.018):
        b = gm.panel(s3, np.array([x, 1.022, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.012, 0.03, 0.0025, r=0.004, step=0.008, mat='metal', tag=MID, rigid=True, D=np.array([0, 0, 1.0]), near=(0.001,))
        stamp(b, W1(hips=1.0)); out.append(b)
    return out, gm.merge(out)

# ================================================================== boots and gloves
def boot_guards(U, tr, s):
    """Shin guard over the boot and the bloused trousers, a metatarsal guard over the laces, two straps with buckles."""
    sx = SX[s]; lx = sx * 0.092; out = []
    low = gm.subset(tr, lambda i: (tr.co[tr.faces[i]][:, 1] < 0.5).all() and (tr.co[tr.faces[i]][:, 0] * sx > 0).all())
    surf = gm.Surf(gm.merge([U, low])); lw = W1(**{'lleg' + s: 1.0}); fw = W1(**{'foot' + s: 1.0})
    cy = ray_cyl((lx, 0, 0.006), (0, 1, 0), (sx * 0.12, 0, -1.0), 0.06)
    O = fillet([(-0.032, 0.150), (0.032, 0.150), (0.05, 0.25), (0.054, 0.38), (0.03, 0.418), (-0.03, 0.418), (-0.054, 0.38), (-0.05, 0.25)], [0.012, 0.012, 0.04, 0.03, 0.02, 0.02, 0.03, 0.04])
    at = lay(surf, cy, O, win=0.03)
    G = hplate(at, O, th=0.0078, bev=0.0036, crown=0.004, step=0.016, lift=lambda a, b: 0.0035 + 0.004 * float(sm((b - 0.32) / 0.08)), weights=lw)
    out.append(G); out += rivets(G, [(0, 0.395), (0, 0.172)], r=0.0042)
    # metatarsal guard over the laces (on the foot)
    D = unit([0, -0.72, 0.69]); Vv = unit(np.cross(D, [1.0, 0, 0])) * -1
    if Vv[1] < 0: Vv = -Vv
    md = ray_dir((lx, 0.105, -0.1), (1.0, 0, 0), Vv, D)
    O2 = fillet([(-0.036, -0.052), (0.036, -0.052), (0.04, 0.03), (0.028, 0.05), (-0.028, 0.05), (-0.04, 0.03)], [0.02, 0.02, 0.012, 0.01, 0.01, 0.012])
    at2 = lay(gm.Surf(U), md, O2, win=0.012)
    M = hplate(at2, O2, th=0.0062, bev=0.003, crown=0.004, step=0.014, lift=lambda a, b: 0.0012, weights=fw)
    out.append(M); out += rivets(M, [(-0.026, 0.03), (0.026, 0.03)], r=0.0036)
    # straps round the shaft and the guard
    s2 = gm.Surf(gm.merge([U, low, G]))
    for y in (0.205, 0.33):
        b = ring_strap(s2, (lx, 0, 0.006), (sx, 0, 0.0), y, w=0.022, seg=18, wrow=lw); out.append(b)
        if y > 0.3: out += strap_buckle(b, 0, lw)
    return out

def glove_plates(Gl, s):
    """Knuckle plate across the back of the hand, a plate on each finger's first joint, a padded gauntlet cuff."""
    sx = SX[s]; out = []; gs = gm.Surf(Gl)
    rd = ray_dir((sx * 0.3, 0, 0.0), (0, 0, 1.0), (0, 1.0, 0), (-sx, 0, 0))
    O = fillet([(-0.041, 0.749), (0.037, 0.749), (0.035, 0.792), (-0.037, 0.796)], [0.008, 0.008, 0.012, 0.012])
    at = lay(gs, rd, O, win=0.012, step=0.004)
    K = hplate(at, O, th=0.0048, bev=0.0022, crown=0.003, step=0.009, lift=lambda a, b: 0.0016, weights=W1(**{'hand' + s: 1.0}), mat='plate2')
    out.append(K)
    for zc in (-0.031, -0.0105, 0.0105, 0.030):
        O = fillet([(zc - 0.0085, 0.724), (zc + 0.0085, 0.724), (zc + 0.0085, 0.746), (zc - 0.0085, 0.746)], 0.004)
        at = lay(gs, rd, O, win=0.004, step=0.003)
        out.append(hplate(at, O, th=0.0036, bev=0.0016, crown=0.0015, step=0.007, lift=lambda a, b: 0.0012, weights=W1(**{'fin' + s: 1.0}), mat='plate2', inner=(0.4,), tag=MID))
    return out

def gauntlet(Gl, cuff, sleeve, s):
    sx = SX[s]; surf = gm.Surf(gm.merge([Gl, cuff, sleeve]))
    ax = lambda y: (np.array([sx * 0.198, y, -0.002]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
    b = gm.band(surf, ax, [0.866, 0.903, 0.94], 16, 0.0028, 0.0055, 'pad', 0)
    for i, p in enumerate(b.co):  # flared toward the elbow
        c = np.array([sx * 0.198, p[1], -0.002]); d = p - c; d[1] = 0; b.co[i] = p + unit(d) * 0.007 * float(sm((p[1] - 0.876) / 0.06))
    stamp(b, W1(**{'larm' + s: 0.8, 'hand' + s: 0.2}))
    return [b]

# ================================================================== the fatigues under it (trousers' parts kept)
def trouser_parts(tr):
    surf = gm.Surf(tr); out = []
    pk = []
    for s in 'LR':
        sx = SX[s]
        pk.append(gm.panel(surf, np.array([sx * 0.082, 0.925, 0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.122, 0.13, 0.0021, r=0.004, rb=0.012, bulge=0.002, D=np.array([0, 0, -1.0]), mat='cloth', tag=MID, cuv_off=(0.2, 0.3 * sx), step=0.022))
        D = np.array([-sx * math.cos(0.32), 0, math.sin(0.32)]); U = unit(np.cross([0, 1.0, 0], D)); C = np.array([sx * 0.092, 0.70, -0.005]) - D * 0.15
        pk.append(gm.panel(surf, C + np.array([0, 0.0, 0]), U, np.array([0, 1.0, 0]), 0.15, 0.17, 0.0024, r=0.004, rb=0.016, bulge=0.0085, D=D, mat='cloth', tag=MID, cuv_off=(0.45, 0.6 * sx), step=0.024))
    out += pk; fl = []; btn = []
    over = lambda L, b0, w: (lambda a, b: L * (1 - float(sm((b - b0) / w))))
    cargo = lambda a, b: 0.001 + 0.0024 * (1 - float(sm((b - 0.004) / 0.01))) + 0.008 * float(sm((0.003 - b) / 0.03))
    for s in 'LR':
        sx = SX[s]
        fl.append(gm.panel(surf, np.array([sx * 0.082, 0.979, 0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.13, 0.042, 0.0026, r=0.003, rb=0.013, D=np.array([0, 0, -1.0]), mat='cloth', tag=MID, cuv_off=(0.7, 0.2 * sx), step=0.022, lift=over(0.0044, 0.004, 0.012), th=0.0026))
        D = np.array([-sx * math.cos(0.32), 0, math.sin(0.32)]); U = unit(np.cross([0, 1.0, 0], D)); C = np.array([sx * 0.092, 0.70, -0.005]) - D * 0.15 + np.array([0, 0.083, 0])
        fl.append(gm.panel(surf, C, U, np.array([0, 1.0, 0]), 0.158, 0.05, 0.0028, r=0.003, rb=0.015, D=D, mat='cloth', tag=MID, cuv_off=(0.9, 0.4 * sx), step=0.026, lift=cargo, th=0.0028))
        btn.append((np.array([sx * 0.082, 0.965, 0.3]), np.array([0, 0, -1.0])))
        btn.append((C - np.array([0, 0.018, 0]), D))
    out += fl; s6 = gm.Surf(gm.merge([tr] + pk + fl))
    for p, d in btn: out.append(gm.button(s6, p, d))
    return out

# ================================================================== materials
def nat_col(n, a, e): return n.mix(kit.nation_value(n), kit.srgb(a), kit.srgb(e))

PAINT = (0x37404a, 0x2b322c)      # plate paint: Aethia blue-grey, Extro charcoal-green (the riot helmet's shell, a shade lighter)
ACCENT = (0x2f4f86, 0x7a2a1c)     # the nation accents (the fatigues' patch colours)

def mats():
    M = F.mats()
    def plate(n, dark=False):
        """Moulded composite armour with a sprayed, slightly textured paint: a panel line 10 mm in from the edge, chipped
        to the dark composite at edges and corners, scratches, rubbed patches and grime in the crevices."""
        o = n.coord('Object'); seam = gm.attr_node(n, 'seam'); pa = gm.attr_node(n, 'pa'); pb = gm.attr_node(n, 'pb'); mark = gm.attr_node(n, 'mark')
        base = nat_col(n, *PAINT) if not dark else n.mix(n.noise(30, 3), (0.018, 0.018, 0.019), (0.026, 0.026, 0.027))
        base = n.mix(1.0, base, n.ramp(n.noise(9, 3, 0.5), 0.92, 1.07, 0.3, 0.7), 'RGBA', 'MULTIPLY')
        # painted nation chevron (mark 1): two bars meeting at the plate's centre line
        if not dark:
            chev = n.math('ADD', pb, n.math('MULTIPLY', n.math('ABSOLUTE', pa), 0.55))   # 0 along a chevron pointing up
            bar = n.math('MULTIPLY', gm.smoothstep(n, n.math('MINIMUM', n.math('ABSOLUTE', chev), n.math('ABSOLUTE', n.math('SUBTRACT', chev, 0.026))), 0.0085, 0.0068), gm.smoothstep(n, n.math('ABSOLUTE', pa), 0.06, 0.052))
            bar = n.math('MULTIPLY', bar, gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', mark, 1.0)), 0.3, 0.1))
            bar = n.math('MULTIPLY', bar, n.ramp(n.noise(140, 4, 0.7), 0.55, 1.0, 0.45, 0.52))  # worn paint (lightly)
            base = n.mix(bar, base, nat_col(n, *ACCENT))
        line = gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0125)), 0.0024, 0.0011)  # a moulded groove, wide enough to survive a 1024 texture
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.02, False, 16)); dirt = n.math('MULTIPLY', dirt, n.ramp(n.noise(26, 4, 0.6), 0.5, 1.15, 0.3, 0.7))
        col = n.mix(n.math('MINIMUM', n.math('MULTIPLY', dirt, 1.1), 0.8), base, (0.016, 0.015, 0.013))
        col = n.mix(n.math('MULTIPLY', line, 0.55), col, (0.012, 0.012, 0.012))
        # edge wear: chips near the edge (seam small) and on convex corners (AO inside), broken by noise
        near = gm.smoothstep(n, seam, 0.0075, 0.0012); conv = n.ramp(n.ao(0.005, True, 8), 1.0, 0.0, 0.3, 0.85)
        chips = n.ramp(n.noise(48, 5, 0.7), 0.0, 1.0, 0.46, 0.54); chips2 = n.ramp(n.voronoi(160, None, 'F1', 'Distance'), 1.0, 0.0, 0.08, 0.16)
        wear = n.math('MULTIPLY', n.math('MAXIMUM', near, n.math('MULTIPLY', conv, 0.8)), chips)
        wear = n.math('MAXIMUM', wear, n.math('MULTIPLY', n.math('MULTIPLY', chips2, gm.smoothstep(n, seam, 0.03, 0.004)), n.ramp(n.noise(18, 3, 0.6), 0.0, 1.0, 0.55, 0.7)))
        scr = n.ramp(n.noise(80, 2, 0.4, n.vmath('MULTIPLY', o, (1.0, 7.0, 1.0)), distortion=1.9), 0.0, 1.0, 0.712, 0.75)
        scr2 = n.ramp(n.noise(55, 2, 0.4, n.vmath('MULTIPLY', o, (7.0, 1.0, 2.5)), distortion=2.3), 0.0, 1.0, 0.738, 0.762)
        scuff = n.math('MULTIPLY', n.ramp(n.noise(12, 5, 0.7), 0.0, 1.0, 0.62, 0.75), n.ramp(n.noise(150, 3, 0.6), 0.0, 1.0, 0.35, 0.7))
        col = n.mix(n.math('MULTIPLY', scuff, 0.4), col, (0.075, 0.078, 0.08) if not dark else (0.05, 0.05, 0.05))
        col = n.mix(n.math('MAXIMUM', n.math('MULTIPLY', scr, 0.45), n.math('MULTIPLY', scr2, 0.35)), col, (0.2, 0.205, 0.21))
        chipc = n.mix(gm.smoothstep(n, n.ramp(n.noise(48, 5, 0.7), 0.0, 1.0, 0.46, 0.54), 0.6, 0.98), (0.17, 0.175, 0.18), (0.028, 0.028, 0.03))  # pale rim round dark composite
        col = n.mix(wear, col, chipc)
        zz = n.sep(o)['Z']; dust = n.math('MULTIPLY', gm.smoothstep(n, zz, 0.55, 0.15), n.ramp(n.noise(20, 4, 0.6), 0.0, 1.0, 0.35, 0.75))
        col = n.mix(n.math('MULTIPLY', dust, 0.3), col, (0.09, 0.083, 0.07))
        rough = n.math('ADD', n.math('ADD', 0.6, n.math('MULTIPLY', n.noise(40, 3), 0.08)), n.math('MULTIPLY', dirt, 0.12))
        rough = n.math('SUBTRACT', rough, n.math('ADD', n.math('MULTIPLY', wear, 0.12), n.math('MULTIPLY', scuff, 0.1)))
        grain = n.noise(900, 2, 0.6)
        h = n.math('ADD', n.math('MULTIPLY', grain, 0.22), n.math('MULTIPLY', n.noise(200, 3, 0.6), 0.06))
        h = n.math('SUBTRACT', h, n.math('ADD', n.math('MULTIPLY', line, 0.9), n.math('ADD', n.math('MULTIPLY', wear, 0.45), n.math('MULTIPLY', n.math('ADD', scr, scr2), 0.25))))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.55, 0.0008))
    M['plate'] = kit.material('plate', plate)
    M['plate2'] = kit.material('plate2', lambda n: plate(n, True))
    def vest(n):  # cordura shell of the soft armour: weave, stitched seams, folds, grime
        o = n.coord('Object'); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); fh = gm.attr_node(n, 'fh')
        w = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2300.0)), n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.sep(o)['X'], n.sep(o)['Y']), 2300.0))), 0.25)
        ab = n.math('ABSOLUTE', seam); groove = gm.smoothstep(n, ab, 0.002, 0.0)
        st = n.math('MULTIPLY', gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', ab, 0.0035)), 0.0007, 0.0002), gm.smoothstep(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0036)), -0.3, 0.45))
        fold = n.math('MULTIPLY', n.noise(18, 3, 0.55), n.math('ADD', 0.3, fh))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.02, False, 12))
        base = nat_col(n, 0x262d35, 0x20251f); base = n.mix(1.0, base, n.ramp(n.noise(11, 3, 0.5), 0.9, 1.08, 0.3, 0.7), 'RGBA', 'MULTIPLY')
        col = n.mix(st, base, (0.05, 0.052, 0.055)); col = n.mix(n.math('MULTIPLY', dirt, 0.75), col, (0.008, 0.008, 0.008))
        col = n.mix(n.math('MULTIPLY', groove, 0.5), col, (0.006, 0.006, 0.006))
        h = n.math('ADD', n.math('ADD', w, n.math('MULTIPLY', fold, 0.8)), n.math('SUBTRACT', n.math('MULTIPLY', st, 0.4), n.math('MULTIPLY', groove, 0.6)))
        return dict(color=col, rough=n.math('ADD', 0.8, n.math('MULTIPLY', n.noise(30, 3), 0.06)), metal=0.0, normal=n.bump(h, 0.6, 0.001))
    M['vest'] = kit.material('vest', vest)
    def binding(n):
        o = n.coord('Object'); rib = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.sep(o)['X'], n.sep(o)['Z']), 2600.0))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8))
        col = n.mix(n.math('MULTIPLY', dirt, 0.6), nat_col(n, 0x1b1f24, 0x191c18), (0.006, 0.006, 0.006))
        return dict(color=col, rough=0.72, metal=0.0, normal=n.bump(rib, 0.3, 0.0004))
    M['binding'] = kit.material('binding', binding)
    def quilt(n):  # black ballistic nylon, quilted in padded rows (the riot helmet's neck protector)
        o = n.coord('Object'); y = n.sep(o)['Z']; f = n.noise(1200, 4, 0.7)
        rows = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', y, 2 * PI / 0.026)))
        seamq = gm.smoothstep(n, rows, 0.18, 0.0)
        weave = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', n.sep(o)['X'], 3600.0)), n.math('SINE', n.math('MULTIPLY', y, 3400.0))), 0.25)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 10))
        col = n.mix(n.math('MULTIPLY', seamq, 0.6), n.mix(n.noise(90, 3, 0.6), (0.016, 0.017, 0.018), (0.024, 0.025, 0.027)), (0.006, 0.006, 0.006))
        col = n.mix(n.math('MULTIPLY', dirt, 0.5), col, (0.01, 0.01, 0.01))
        h = n.math('ADD', n.math('ADD', weave, n.math('MULTIPLY', f, 0.25)), n.math('MULTIPLY', n.math('SUBTRACT', 1.0, seamq), 0.6))
        return dict(color=col, rough=n.math('ADD', 0.78, n.math('MULTIPLY', f, 0.1)), metal=0.0, normal=n.bump(h, 0.45, 0.0012))
    M['quilt'] = kit.material('quilt', quilt)
    def buckle_m(n):  # black glass-filled nylon, satin, paler on the worn edges
        f = n.noise(500, 3); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.35, 0.85); dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8))
        col = n.mix(n.math('MULTIPLY', edge, 0.5), n.mix(f, (0.013, 0.013, 0.014), (0.021, 0.021, 0.022)), (0.075, 0.075, 0.076))
        col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.006, 0.006, 0.006))
        return dict(color=col, rough=n.math('ADD', 0.42, n.math('MULTIPLY', f, 0.12)), metal=0.0, normal=n.bump(n.noise(1300, 1, 0.3), 0.15, 0.0003))
    M['buckle'] = kit.material('buckle', buckle_m)
    def rivet(n):  # black-oxide steel, bright where worn
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.005, False, 8)); edge = n.ramp(n.ao(0.002, True, 6), 1.0, 0.0, 0.3, 0.8)
        col = n.mix(edge, n.mix(n.noise(60, 3), (0.06, 0.06, 0.062), (0.09, 0.09, 0.092)), (0.42, 0.42, 0.43))
        col = n.mix(n.math('MULTIPLY', dirt, 1.2), col, (0.03, 0.028, 0.026))
        return dict(color=col, rough=n.math('ADD', 0.32, n.math('MULTIPLY', dirt, 0.35)), metal=0.9, normal=None)
    M['rivet'] = kit.material('rivet', rivet)
    def beltpad(n):  # the duty belt's padded sleeve: ballistic nylon over foam, a stitched edge, a mesh-like texture
        o = n.coord('Object'); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along')
        st = n.math('MULTIPLY', gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.004)), 0.0007, 0.0002), gm.smoothstep(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.004)), -0.3, 0.45))
        w = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', n.sep(o)['X'], 1800.0)), n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 1800.0))), 0.25)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 8)); base = nat_col(n, 0x2a3038, 0x22271f)
        col = n.mix(st, base, (0.06, 0.062, 0.065)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.008, 0.008, 0.008))
        return dict(color=col, rough=0.8, metal=0.0, normal=n.bump(n.math('ADD', w, n.math('MULTIPLY', st, 0.5)), 0.5, 0.0006))
    M['beltpad'] = kit.material('beltpad', beltpad)
    return M

VIEW = {'plate': (0.22, 0.27, 0.32), 'plate2': (0.05, 0.05, 0.05), 'vest': (0.12, 0.14, 0.16), 'binding': (0.05, 0.05, 0.06), 'quilt': (0.03, 0.03, 0.03), 'web': (0.18, 0.2, 0.22), 'buckle': (0.04, 0.04, 0.04),
        'rivet': (0.5, 0.5, 0.5), 'beltpad': (0.13, 0.15, 0.17), 'cloth': (0.5, 0.55, 0.6), 'metal': (0.4, 0.4, 0.42), 'leather': (0.06, 0.05, 0.04), 'nylon': (0.07, 0.07, 0.07), 'pad': (0.1, 0.1, 0.1),
        'glove': (0.3, 0.33, 0.36), 'palm': (0.25, 0.23, 0.2), 'rubber': (0.03, 0.03, 0.03), 'elastic': (0.05, 0.05, 0.05), 'patch': (0.2, 0.3, 0.6), 'button': (0.05, 0.05, 0.05)}

# ================================================================== build
def unwrap(ob, angle=55, margin=0.0022, density=None):
    """kit.unwrap, except that the hard plates keep the UVs hplate laid out (one island for the top, bevel and side wall,
    one for the underside), so a plate's texture is one clean piece: smart projection for the rest, then every island is
    scaled to an even density (times the material's factor) and packed."""
    me = ob.data
    if 'UVMap' not in me.uv_layers: me.uv_layers.new(name='UVMap')
    me.uv_layers.active = me.uv_layers['UVMap']; me.uv_layers['UVMap'].active_render = True
    kit.activate(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.vertices); A = {}
    for k in ('hasuv', 'bu', 'bv', 'undr'):
        A[k] = np.zeros(n); me.attributes[k].data.foreach_get('value', A[k])
    uv = me.uv_layers['UVMap'].data; names = [sl.material.name if sl.material else '' for sl in ob.material_slots]; cnt = 0
    for p in me.polygons:
        vs = list(p.vertices)
        if all(A['hasuv'][v] > 0.5 for v in vs):
            cnt += 1
            for li, v in zip(p.loop_indices, vs): uv[li].uv = (A['bu'][v], A['bv'][v])
    log('unwrap: %d faces keep the plates own UVs' % cnt)
    kit.activate(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
    if density:
        bpy.ops.object.mode_set(mode='OBJECT'); uv = me.uv_layers['UVMap'].data
        for p in me.polygons:
            nm = names[p.material_index] if p.material_index < len(names) else ''; k = density.get(nm, 1.0)
            if nm != 'quilt' and all(A['undr'][v] > 0.5 for v in p.vertices): k *= 0.3  # (plate undersides are hardly seen)
            if k != 1.0:
                for li in p.loop_indices: uv[li].uv = uv[li].uv * k
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    try: bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method='CONCAVE', scale=True)
    except TypeError: bpy.ops.uv.pack_islands(rotate=True, margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')

def downsample(a):
    h, w = a.shape[:2]; return a.reshape(h // 2, 2, w // 2, 2, *a.shape[2:]).mean((1, 3))

QV = [('front', (0.0, 1.0, -3.0), (0, 0.93, 0), 38), ('side', (3.0, 1.0, 0.0), (0, 0.93, 0), 38), ('back', (0, 1.0, 3.0), (0, 0.93, 0), 38), ('tq', (-1.8, 1.4, -2.2), (0, 0.95, 0), 38),
      ('chest', (-0.45, 1.5, -0.95), (0, 1.3, -0.05), 40), ('shoulder', (0.95, 1.5, -0.5), (0.2, 1.33, 0), 40), ('collar', (-0.3, 1.75, -0.55), (0, 1.5, 0), 45), ('collarb', (0.35, 1.8, 0.6), (0, 1.5, 0.03), 45),
      ('legs', (0.55, 0.6, -1.1), (0, 0.6, 0), 40), ('boot', (0.4, 0.3, -0.55), (0.092, 0.2, -0.05), 40), ('glove', (0.62, 0.85, -0.25), (0.2, 0.84, 0), 45), ('arm', (0.9, 1.15, 0.3), (0.2, 1.12, 0), 40)]

def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0); B = gm.Body(H)
    kit.reset()
    MT = mats()
    if PROBE:
        for k, m in MT.items(): m.diffuse_color = VIEW.get(k, (0.5, 0.5, 0.5)) + (1.0,)
    bl, tr, lb, lt = F.base_cloth(B)
    V, neck = make_vest(bl, B)
    for i, f in enumerate(bl.faces):  # the blouse under the vest (well inside its edges) and tucked under the belt is never seen
        P = bl.co[f]
        sl = (bl.A['arm'][f] > 0.5).all() and (P[:, 1] < 1.40).any()  # (a sleeve: never hidden)
        if not sl and ((vest_sdf(P) > 0.026).all() or ((P[:, 1] < 1.04).all() and (bl.A['arm'][f] < 0.5).all())): bl.tag[i] |= HID
    for i, f in enumerate(tr.faces):
        if (tr.co[f][:, 1] < 0.292).all() or ((tr.co[f][:, 1] > 1.0).all() and (tr.co[f][:, 1] < 1.05).all()): tr.tag[i] |= HID
    bparts, bm = belt(tr)
    tsurf = gm.Surf(gm.merge([V, tr, bm]))
    parts = [bl, tr, V] + bparts + trouser_parts(tr)
    parts += torso_plates(V, tsurf) + vest_straps(V, gm.Surf(V))
    env = F.neck_env()
    cp, cinfo = collar(V, neck, env); parts += cp + throat_strap(cinfo)
    parts += groin(gm.Surf(gm.merge([tr, bm])))
    for s in 'LR':
        sx = SX[s]
        parts += arm_plates(bl, V, s) + leg_plates(tr, s)
        bt = F.boot(B, s)
        bt = [p for p in bt if p.mat[0] not in ('lace', 'eyelet')]  # (the lacing is under the shin and metatarsal guards)
        parts += bt + boot_guards(bt[0], tr, s)
        Gl, cuff, tab, _pad = F.glove(s); parts += [Gl, cuff, tab] + glove_plates(Gl, s)
        sleeve = gm.subset(bl, lambda i, sx=sx: (bl.A['arm'][bl.faces[i]] > 0.5).all() and (bl.co[bl.faces[i]][:, 0] * sx > 0.1).all() and (bl.co[bl.faces[i]][:, 1] < 1.0).all())
        parts += gauntlet(Gl, cuff, sleeve, s)
    cnt = {}
    for p in parts:
        for f, m, t in zip(p.faces, p.mat, p.tag):
            if not (t & HID): cnt[m] = cnt.get(m, 0) + len(f) - 2
    log('triangles by material:', sorted(cnt.items(), key=lambda kv: -kv[1]), 'total', sum(cnt.values()))
    for p in parts:  # faces never seen are left out of every level
        keep = [i for i, t in enumerate(p.tag) if not (t & HID)]
        p.faces = [p.faces[i] for i in keep]; p.mat = [p.mat[i] for i in keep]; p.tag = [p.tag[i] for i in keep]; p.cuv = [p.cuv[i] for i in keep]
    U = gm.merge(parts)
    for i in range(len(U.faces)):
        if U.cuv[i] is None: U.cuv[i] = [(0.0, 0.0)] * len(U.faces[i])
    lo = gm.to_object(U, NAME + '_lod0', MT)
    log('lod0: %d triangles, %d vertices' % (kit.tris(lo), len(lo.data.vertices)))
    # measurements for the game (accessory depths): the armour's front and back at the chest
    sv = gm.Surf(U)
    for y in (1.30, 1.37, 1.20):
        f = sv.hit(np.array([0, y, -0.6]), np.array([0, 0, 1.0])); b = sv.hit(np.array([0, y, 0.6]), np.array([0, 0, -1.0]))
        log('armour at y %.2f: front z %.4f, back z %.4f' % (y, f[0][2] if f else 0, b[0][2] if b else 0))
    if PROBE:
        skin = bpy.data.materials.new('skin'); skin.diffuse_color = (0.8, 0.6, 0.5, 1)
        bo = kit.body_object(H, 'body', skin); bo.hide_render = True
        F.quick([lo], PREVIEW, 'probe', QV)
        return
    unwrap(lo, angle=55, margin=0.0022, density={'cloth': 0.45, 'plate': 1.8, 'plate2': 1.4, 'vest': 0.85, 'binding': 1.0, 'quilt': 0.8, 'web': 1.2, 'buckle': 1.3, 'rivet': 0.7, 'beltpad': 1.0, 'leather': 1.1, 'nylon': 0.9,
                                                                    'rubber': 0.8, 'glove': 1.2, 'palm': 1.1, 'patch': 2.0, 'metal': 1.5, 'button': 0.8, 'lace': 0.6, 'eyelet': 0.5, 'padding': 0.8, 'pad': 1.0, 'elastic': 1.0})
    os.makedirs(WORK, exist_ok=True)
    brig = kit.armature('rig_bake'); bp = gm.bake_pose(lo, brig)
    maps = kit.bake(lo, TEX, samples_ao=64, colorways={'extro': lambda: kit.set_nation('extro')})
    lo.modifiers.remove(bp); kit.remove(brig)
    for k in list(maps): maps[k] = downsample(maps[k])
    n_ = maps['normal'] * 2 - 1; n_ /= np.maximum(1e-6, np.linalg.norm(n_, axis=-1, keepdims=True)); maps['normal'] = n_ * 0.5 + 0.5
    gm.denoise(maps)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',), quality=76)
    mat = kit.gltf_material(NAME, files); cm = mat.copy(); cm.name = NAME + '_camo'
    names = [s.material.name for s in lo.material_slots]; idx = [0] * len(lo.data.polygons); lo.data.polygons.foreach_get('material_index', idx)
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(cm)
    lo.data.polygons.foreach_set('material_index', [1 if names[i] == 'cloth' else 0 for i in idx])
    # the plates' undersides were split from their side walls only for the UV layout: weld them back (UVs stay per corner),
    # so the plates are closed and the far levels can decimate them
    hu = np.zeros(len(lo.data.vertices)); lo.data.attributes['hasuv'].data.foreach_get('value', hu)
    bm = bmesh.new(); bm.from_mesh(lo.data); bm.verts.ensure_lookup_table()
    n0 = len(bm.verts); bmesh.ops.remove_doubles(bm, verts=[bm.verts[i] for i in np.where(hu > 0.5)[0]], dist=1e-6); bm.to_mesh(lo.data); bm.free(); lo.data.update()
    log('welded %d plate vertices' % (n0 - len(lo.data.vertices)))
    l1 = gm.lod_from(lo, NAME + '_lod1', 6000, drop=DET | HID)
    l2 = gm.lod_from(lo, NAME + '_lod2', 1500, drop=DET | MID | HID)
    lods = [lo, l1, l2]
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods:
        gm.camo_first(o)
        for a in [a.name for a in o.data.attributes if a.name in ('seam', 'along', 'fh', 'fv', 'fd', 'wear', 'ease', 'arm', 'detail', 'mid', 'hidden', 'pa', 'pb', 'mark', 'bu', 'bv', 'hasuv', 'undr')]: o.data.attributes.remove(o.data.attributes[a])
        o.parent = rig; o.matrix_parent_inverse = Matrix.Identity(4); m = o.modifiers.new('rig', 'ARMATURE'); m.object = rig
        log('%s: %d triangles' % (o.name, kit.tris(o)))
    kit.export_glb(OUT, lods, rig, webp_quality=74, keep_uv=('UVMap', 'camo'), texcoord_q=13)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'attributes:', list(J['meshes'][0]['primitives'][0]['attributes']))

if __name__ == '__main__': main()
