# Elite Diver drysuit (Elite; the set worn with diver_helmet.glb): a navy diver's trilaminate drysuit.
#   Suit: one piece from the neck to the ankles, cut from the body's surface and loose as a real drysuit is (a telescopic
#   torso that rolls over the weight belt, a full seat and knees, sleeves close at the wrists), taped seams (25 mm glossy
#   tape over each: a groove, stitch rows and the tape's edges), a heavy diagonal front entry zip (brass chain on a ribbed
#   rubber tape, a big slider with a T-handle pull, end stops, a studded flap over its lower part), an inflation valve on the chest,
#   a cuff dump valve on the left upper arm, rubberised abrasion pads on the knees, a flapped thigh pocket, nation-coloured
#   arm bands with a reflective strip. Seals: a latex neck seal up the neck under a neoprene collar ring, latex wrist
#   seals between neoprene wrist cuffs and the gloves. Neoprene five-finger gloves with a rubber grip palm. Neoprene dive
#   boots with a rubber toe and heel, a lug sole and a side zip.
#   Kit: a 50 mm weight belt (pulled tight round the suit) carrying six cast lead blocks threaded on it and a stainless
#   quick-release buckle (frame, hinge pin, a cam lever standing off it); a dive knife in a hard sheath strapped to the
#   right calf (guard, ribbed grip, butt cap, a buckle on each strap); a pair of swim fins carried on the back, heel ends
#   up, blades crossed: open-heel rubber foot pockets, a rail down each side, two ribs along each blade with the nation's
#   colour between them, vents, scalloped tips, heel straps on side buckles; held by two webbing straps with buckles.
#   Salt and wear in the creases. Fictional: no real marks.
# The fins and their strap are the optional part (material 'drysuit_opt'): the game leaves them off while a back
# accessory (pack, parachute, tanks) is worn (gear.js GEAR_ITEMS['uniform.drysuit'].opt.drop).
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\drysuit.py [-- --preview <folder>] [--probe]
# Writes assets/cosmetics/drysuit.glb (meshes drysuit_lod0 / _lod1 / _lod2; materials 'drysuit' and 'drysuit_opt', one
# baked texture set) and drysuit_extro.webp (the Extro colourway: arm bands and fin blades). With --preview it also
# renders the exported file (imported back) on the game's head with the dive helmet, in both colourways and some poses.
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
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else None
PROBE = '--probe' in ARGS
NAME = 'drysuit'
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', NAME)
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '.glb')
HELMET = os.path.join(kit.REPO, 'assets', 'cosmetics', 'diver_helmet.glb')
TEX = 2048
PI = math.pi
SX = {'R': 1.0, 'L': -1.0}
DET, MID, HID = gm.TAG_DETAIL, gm.TAG_MID, gm.TAG_HIDDEN
Y_WR, Y_ANK = 0.912, 0.255           # the sleeves' and legs' cut lines
ZC = F.ZC
OPT = ('fin', 'finpocket', 'finhole', 'finstrap', 'fweb', 'fbuckle')   # materials of the optional part (the fins and their strap)
STRIPE = (0x3a6ea8, 0x1f7a66)        # nation colours (humankit UNIFORMS.drysuit stripe)

def g(v, s): return np.exp(-(np.asarray(v) / s) ** 2)
def row(**kw):
    r = np.zeros(NB)
    for k, v in kw.items(): r[BI[k]] = v
    return r

# ================================================================== the suit
def cut_suit(B):
    def keep(i, c, f):
        P = B.co[f]
        if ((P - gm.NECK_P) @ gm.NECK_N > -0.002).any(): return False
        if (B.anyarm[f] > 0.5).all(): return (P[:, 1] > Y_WR).all()
        return (P[:, 1] > Y_ANK).all()
    return gm.region(B, keep)

def suit_loops(M):
    out = {}; L = gm.boundary_loops(M.faces)
    for lp in L:
        c = M.co[lp].mean(0)
        k = 'neck' if c[1] > 1.35 else ('cuff' if c[1] > 0.6 else 'ankle') + ('R' if c[0] > 0 else 'L')
        if k in out and len(out[k]) > len(lp): continue
        out[k] = lp
    log('suit loops', len(L), {k: len(v) for k, v in out.items()})
    return out

def suit_ease(M, B):
    P = M.co; x, y, z = P[:, 0], P[:, 1], P[:, 2]; src = M.src; arm = B.anyarm[src] > 0.5
    # torso: loose, fuller at the back and under the arms, close over the shoulders; held in by the weight belt with the
    # telescopic torso rolled over it
    et = np.full(M.n, 0.019) + 0.004 * (z > 0.02) + 0.005 * sm((np.abs(x) - 0.1) / 0.05) * sm((1.37 - y) / 0.06)
    et -= 0.002 * sm((y - 1.40) / 0.05)
    k = sm((1.05 - y) / 0.015) * sm((y - 0.985) / 0.015); et = et * (1 - k) + 0.0062 * k
    et += 0.0125 * g(y - 1.083, 0.02) * sm((y - 1.05) / 0.01)
    # legs: as the fatigues' trousers (a full seat, room at the knee, gathered into the boots)
    el = F.trouser_ease(M, B) + 0.004 * sm((y - 0.34) / 0.06)
    wt = sm((y - 0.93) / 0.07); e = el * (1 - wt) + et * wt
    # sleeves: room at the elbow, closing to the wrist (the seal), the inner side closer
    ax = np.where(x > 0, 0.198, -0.198); inner = ((x - ax) * np.sign(ax) < -0.01)
    es = 0.0165 + 0.006 * g(y - 1.12, 0.09) + 0.0015 * g(y - 1.35, 0.08) - 0.0035 * inner
    es = 0.0045 + (es - 0.0045) * sm((y - 0.915) / 0.07)
    e = np.where(arm, es, e)
    e = F.hang(M, B, e, 'arm', lambda y: np.interp(y, [0.95, 1.0, 1.08, 1.15, 1.25, 1.33], [0.036, 0.046, 0.052, 0.055, 0.057, 0.059]), (0.95, 1.33))
    return e

def suit_seams(M):
    P = M.co; x, y, z = P[:, 0], P[:, 1], P[:, 2]; arm = M.A['arm'] > 0.5; sx = np.sign(x + 1e-9); lx = sx * 0.092
    S = np.full(M.n, 1.0); A = np.zeros(M.n)
    def take(mask, s, a):
        m = mask & (np.abs(s) < np.abs(S)); S[m] = s[m]; A[m] = a[m]
    take(~arm & (np.abs(x) > 0.07) & (y < 1.33) & (y > 0.93), z - 0.012, y)                       # torso side seams
    take(arm & ((x - sx * 0.198) * sx < 0), z - 0.010, y)                                         # underarm seams
    nA = np.stack([sx * 0.989, np.full(M.n, -0.146), np.zeros(M.n)], 1)
    sa = ((P - np.stack([sx * 0.171, np.full(M.n, 1.45), np.zeros(M.n)], 1)) * nA).sum(1)
    take(y > 1.27, sa, np.arctan2(z, y - 1.38) * 0.06)                                           # armholes
    take(~arm & (y > 1.40) & (np.abs(x) > 0.05) & (np.abs(x) < 0.168), z + 0.004, np.abs(x))      # shoulder seams
    leg = ~arm & (y < 0.95)
    take(leg & ((x - lx) * sx > 0.01), z + 0.004, y)                                               # outseams
    take(leg & ((x - lx) * sx < -0.01) & (y < 0.82), z - 0.002, y)                                 # inseams (no rise seam: the
    # tape down the middle of the front read as a stray strap, and where it met the inseams inside one face it baked as a squiggle)
    take(~arm & (y > 0.9) & (y < 1.12), y - 1.0, x + z)                                           # waist seam (top to bottom)
    M.A['seam'] = S; M.A['along'] = A

def suit_folds(M):
    P = M.co; x, y, z = P[:, 0], P[:, 1], P[:, 2]; arm = (M.A['arm'] > 0.5).astype(float); na = 1 - arm
    fh = 0.35 + 0.85 * g(y - 1.11, 0.075) * arm + 0.8 * g(y - 0.935, 0.03) * arm + 0.9 * g(y - 0.50, 0.065) * na * (y < 0.9) + 0.6 * g(y - 0.33, 0.05) * na
    fv = 1.0 * g(y - 1.082, 0.03) * na + 0.8 * g(y - 0.32, 0.04) * na + 0.4 * g(y - 0.93, 0.02) * arm
    fd = 0.8 * g(y - 1.33, 0.06) * sm((np.abs(x) - 0.11) / 0.04) * na + 0.9 * g(y - 0.86, 0.06) * (np.abs(x) < 0.11) * na + 0.5 * g(y - 1.36, 0.06) * arm
    M.A['fh'] = np.clip(fh, 0, 1); M.A['fv'] = np.clip(fv, 0, 1); M.A['fd'] = np.clip(fd, 0, 1)
    M.A['wear'] = np.clip(g(y - 0.515, 0.05) * (z < -0.02) * na + 0.6 * g(y - 1.12, 0.05) * arm * (z > 0) + 0.5 * g(y - 0.86, 0.04) * (z > 0.03) * na, 0, 1)

def base_suit(B):
    M = cut_suit(B); lp = suit_loops(M)
    planes = [(lp['neck'], gm.NECK_P, gm.NECK_N)] + [(lp['cuff' + s], np.array([0, Y_WR, 0]), np.array([0, 1.0, 0])) for s in 'LR'] + [(lp['ankle' + s], np.array([0, Y_ANK, 0]), np.array([0, 1.0, 0])) for s in 'LR']
    for L, p0, n in planes: gm.snap(M, L, p0, n)
    gm.dress(M, B, suit_ease(M, B), iters=24, planes=planes, kmin=0.55)  # (kmin: the suit bridges the body's hollows: navel, groin)
    M.A['arm'] = B.anyarm[M.src]
    M = gm.refine(M, B, 'suit', 9200)
    lp = suit_loops(M); suit_seams(M); suit_folds(M)
    M.mat = ['suit'] * len(M.faces)
    for i, f in enumerate(M.faces):
        if (M.co[f][:, 1] < 0.292).all(): M.tag[i] |= HID   # inside the boots
    log('suit %d verts %d faces' % (M.n, len(M.faces)))
    return M, lp

def torso_only(M):
    return gm.subset(M, lambda i: (M.A['arm'][M.faces[i]] < 0.5).all())

def sleeve_of(M, s):
    sx = SX[s]; return gm.subset(M, lambda i: (M.A['arm'][M.faces[i]] > 0.5).all() and (M.co[M.faces[i]][:, 0] * sx > 0.1).all())

def front_hit(surf, x, y, back=False):
    o = np.array([x, y, 0.6 if back else -0.6]); h = surf.hit(o, np.array([0, 0, -1.0 if back else 1.0]))
    return h if h is not None else surf.nearest(np.array([x, y, 0.12 if back else -0.12]))

# ================================================================== small turned parts (valves, knife fittings)
def knob(hit, prof, seg, mat, tag=DET, cap=True):
    """A turned part standing on the surface at hit = (point, normal, weights): profile [(radius, height)], the first
    row at the top. 'seam' = height, 'along' = metres round (the knurling)."""
    p, n, w = hit; n = unit(n)
    U = unit(np.cross(n, [0, 1.0, 0]) if abs(n[1]) < 0.9 else np.cross(n, [1.0, 0, 0])); V = np.cross(n, U)
    pts, se, al = [], [], []
    for (rad, h) in prof:
        for j in range(seg):
            a = 2 * PI * j / seg; pts.append(p + n * h + (U * math.cos(a) + V * math.sin(a)) * rad); se.append(h); al.append(a * max(rad, 1e-4))
    faces = [[i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg] for i in range(len(prof) - 1) for j in range(seg)]
    if cap and prof[0][0] > 0: c = len(pts); pts.append(p + n * prof[0][1]); se.append(prof[0][1]); al.append(0.0); faces += [[c, (j + 1) % seg, j] for j in range(seg)]
    M = Mesh(np.array(pts), faces, None, mat, tag); M.W[:] = gm.limit2(np.asarray(w)[None])
    gm.fix_out(M, p - n * 0.03); M.A['seam'] = np.array(se); M.A['along'] = np.array(al)
    return M

def capped_tube(pts, r, sides, mat, W, tag=DET):
    T = gm.tube(pts, r, sides, mat, tag); n0 = T.n; P = [np.asarray(q, float) for q in pts]
    for end, ring in ((P[0], 0), (P[-1], len(P) - 1)):
        c = T.add_vertex(end)
        for q in range(sides):
            a, b = ring * sides + q, ring * sides + (q + 1) % sides; T.faces.append([a, b, c]); T.mat.append(mat); T.tag.append(tag); T.cuv.append(None)
    T.W[:] = gm.limit2(np.asarray(W)[None]); gm.fix_out(T, np.mean(P, 0))
    return T

# ================================================================== straps pulled tight (bridging hollows)
def hull2(P):
    P = sorted(map(tuple, P))
    if len(P) < 3: return np.array(P)
    def cr(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in P:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(P):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return np.array(lo[:-1] + up[:-1])

def ray_hull(Hp, d):
    best = 0.0
    for i in range(len(Hp)):
        a, b = Hp[i], Hp[(i + 1) % len(Hp)]; e = b - a; den = d[0] * (-e[1]) - d[1] * (-e[0])
        if abs(den) < 1e-12: continue
        t = (a[0] * (-e[1]) - a[1] * (-e[0])) / den; s = (d[0] * a[1] - d[1] * a[0]) / den
        if t > 0 and -1e-6 <= s <= 1 + 1e-6: best = max(best, t)
    return best

def tight_band(surf, centre, ys, seg, off, th, mat, tag=0, roll=0.0012):
    """A strap or belt round the torso: at each height the surface is hit from outside at `seg` angles (0 = front), the
    hits' convex hull in the horizontal plane is the strap's path (a pulled strap bridges hollows and passes over what
    it holds), raised `off`. Thickness th with rolled edges (as gm.band). centre(y) -> (x, z)."""
    rows, Wr, Nr = [], [], []
    for y in ys:
        cx, cz = centre(y); hits = []
        for j in range(seg):
            a = 2 * PI * j / seg; d = np.array([math.sin(a), 0, -math.cos(a)]); o = np.array([cx, y, cz])
            h = surf.hit(o + d * 0.5, -d); hits.append(h if h is not None else surf.nearest(o + d * 0.15))
        P2 = np.array([[h[0][0] - cx, h[0][2] - cz] for h in hits]); Hp = hull2(P2); r_, w_, n_ = [], [], []
        for j, h in enumerate(hits):
            a = 2 * PI * j / seg; d2 = np.array([math.sin(a), -math.cos(a)]); r = max(ray_hull(Hp, d2), float(np.linalg.norm(P2[j]))) + off
            r_.append(np.array([cx + d2[0] * r, y, cz + d2[1] * r])); w_.append(h[2]); n_.append(np.array([d2[0], 0, d2[1]]))
        rows.append(r_); Wr.append(w_); Nr.append(n_)
    rows = np.array(rows); Wr = np.array(Wr); N = np.array(Nr); R, S = rows.shape[:2]
    up0 = unit(rows[-1].mean(0) - rows[0].mean(0))
    layers = [rows[0] - N[0] * th * 0.5 - up0 * roll] + [rows[i] for i in range(R)] + [rows[-1] - N[-1] * th * 0.5 + up0 * roll, rows[-1] - N[-1] * th] + [rows[i] - N[i] * th for i in range(R - 2, 0, -1)] + [rows[0] - N[0] * th]
    wl = [Wr[0]] + [Wr[i] for i in range(R)] + [Wr[-1], Wr[-1]] + [Wr[i] for i in range(R - 2, 0, -1)] + [Wr[0]]
    nl = len(layers); pts = np.concatenate(layers); W = gm.limit2(np.concatenate(wl))
    faces = []; sgn = []
    for r in range(nl):
        r2 = (r + 1) % nl
        for j in range(S): faces.append([r * S + j, r * S + (j + 1) % S, r2 * S + (j + 1) % S, r2 * S + j]); sgn.append(1 if (r <= R + 1 or r == nl - 1) else -1)
    M = Mesh(pts, faces, W, mat, tag); M._sgn = sgn
    ylen = [0.0] + list(np.cumsum([np.linalg.norm(rows[i + 1].mean(0) - rows[i].mean(0)) for i in range(R - 1)])); H = ylen[-1]
    lay_y = [-0.002] + ylen + [H + 0.002, H] + [ylen[i] for i in range(R - 2, 0, -1)] + [0.0]
    circ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows[0], axis=0), axis=1))])
    M.A['seam'] = np.maximum(np.concatenate([[min(yy, H - yy) if 0 < r <= R else 0.0] * S for r, yy in enumerate(lay_y)]), 0.0); M.A['along'] = np.tile(circ, nl)
    gm.fix_out_axis(M, lambda yy: (np.array([centre(yy)[0], yy, centre(yy)[1]]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0])))
    return M, rows

# ================================================================== the suit's parts
def zip_front(ts):
    """The diagonal entry zip, right shoulder to left hip: a heavy brass-toothed chain on a wide ribbed rubber tape, a
    big slider with its pull cord and T-handle near the top (closed), rubber end stops, and the protective flap closed
    over the lower part (stitched edge, press studs)."""
    a, b = np.array([0.112, 1.452]), np.array([-0.128, 1.07]); dv = unit(np.array([b[0] - a[0], b[1] - a[1], 0]))
    line = lambda t0, t1, n, surf=ts: [front_hit(surf, *(a + (b - a) * t))[0] for t in np.linspace(t0, t1, n)]
    tape = gm.strap_path(ts, line(-0.02, 1.02, 19), 0.038, 0.0032, 'ziptape', MID, step=0.011); out = [tape]
    chain = gm.strap_path(ts, line(0.0, 1.0, 18), 0.0135, 0.0068, 'zip', MID, step=0.009); out.append(chain)
    cs = gm.Surf(gm.merge([tape, chain])); at = lambda t: front_hit(cs, *(a + (b - a) * t))
    top = at(0.09); side = unit(np.cross(dv, top[1]))
    sl = gm.panel(cs, top[0], side, dv * -1, 0.026, 0.036, 0.0072, r=0.006, D=-top[1], mat='brass', tag=MID, rigid=True, step=0.008, near=(0.0015,), edge=0.7); out.append(sl)
    ss_ = gm.Surf(sl); br = front_hit(ss_, top[0][0], top[0][1])
    out.append(gm.panel(ss_, br[0], side, dv * -1, 0.012, 0.024, 0.0042, r=0.003, D=-top[1], mat='brass', tag=DET, rigid=True, step=0.008, near=(0.001,), edge=0.7))
    for t in (-0.012, 1.012):   # the end stops: moulded rubber blocks
        h = at(t); out.append(gm.panel(cs, h[0], side, dv * -1, 0.034, 0.022, 0.0058, r=0.006, D=-h[1], mat='valve', tag=MID, rigid=True, step=0.009, near=(0.0015,), edge=0.7))
    # the pull: a webbing tab from the slider's bridge hanging down, a T-handle across its end
    ps = gm.Surf(gm.merge([ts.M, tape, chain, sl])); p0 = br[0] + np.array([0, -0.004, 0])
    pull = gm.strap_path(ps, [p0, p0 + np.array([0.002, -0.022, 0]), p0 + np.array([0.004, -0.05, 0])], 0.011, 0.0026, 'web', DET); out.append(pull)
    e = ps.nearest(p0 + np.array([0.004, -0.056, 0])); c = e[0] + e[1] * 0.0062
    out.append(capped_tube([c - np.array([0.017, 0, 0]), c + np.array([0.017, 0, 0])], 0.0056, 8, 'valve', e[2], DET))
    # the flap over the lower part of the zip (from 56 % down): a strip of the suit's cloth lying over the chain
    fs = gm.Surf(gm.merge([ts.M, tape, chain]))
    flap = gm.strap_path(fs, line(0.56, 1.045, 10, fs), 0.056, 0.0036, 'flap', MID, step=0.011); out.append(flap)
    fl = gm.Surf(flap)
    for t in (0.60, 0.74, 0.88, 1.0):   # press studs along the flap's free edge
        q = a + (b - a) * t; q = q + np.array([-dv[1], dv[0]]) * 0.018; h = front_hit(fl, q[0], q[1])
        out.append(knob(h, [(0.0, 0.0022), (0.0042, 0.0022), (0.0056, 0.0012), (0.006, -0.0004)], 10, 'steel', DET))
    return out

def valves(ts, sleeveL):
    out = []
    h = front_hit(ts, -0.072, 1.318)
    out.append(knob(h, [(0.0, 0.0115), (0.017, 0.0115), (0.021, 0.0098), (0.025, 0.0056), (0.029, 0.0022), (0.031, 0.0006), (0.0315, -0.001)], 20, 'valve', MID))
    out.append(knob(h, [(0.0, 0.0196), (0.0125, 0.0196), (0.0148, 0.0183), (0.0156, 0.0158), (0.016, 0.0118), (0.0164, 0.011)], 18, 'chrome', DET))
    p, n, w = h; side = unit(np.cross(n, [0, 1.0, 0])) * -1; down = unit(np.cross(side, n))
    c0 = p + n * 0.0075 + down * 0.012
    out.append(capped_tube([c0 + down * 0.006, c0 + down * 0.028 - side * 0.006], 0.0058, 10, 'chrome', w))
    out.append(capped_tube([c0 + down * 0.028 - side * 0.006, c0 + down * 0.036 - side * 0.0085], 0.0064, 10, 'valve', w))
    hs = sleeveL.hit(np.array([-0.6, 1.232, -0.004]), np.array([1.0, 0, 0])) or sleeveL.nearest(np.array([-0.27, 1.232, -0.004]))
    out.append(knob(hs, [(0.0, 0.0045), (0.027, 0.0045), (0.031, 0.0028), (0.0325, -0.001)], 20, 'valve', MID))
    out.append(knob(hs, [(0.0, 0.0158), (0.019, 0.0158), (0.0225, 0.0142), (0.0232, 0.0105), (0.0232, 0.0055), (0.0236, 0.004)], 22, 'valve', DET))
    out.append(knob(hs, [(0.0, 0.0166), (0.007, 0.0166), (0.0085, 0.0158), (0.009, 0.0150)], 10, 'chrome', DET))
    return out

def pads_and_pocket(S):
    surf = gm.Surf(S); out = []
    for s in 'LR':
        sx = SX[s]
        out.append(gm.panel(surf, np.array([sx * 0.092, 0.512, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.108, 0.152, 0.0032, r=0.03, step=0.014, bulge=0.0035, D=np.array([0, 0, 1.0]), mat='kevlar', tag=MID, near=(0.0022, 0.0075)))
    sx = 1.0; D = np.array([-sx * math.cos(0.32), 0, math.sin(0.32)]); U = unit(np.cross([0, 1.0, 0], D)); C = np.array([sx * 0.092, 0.69, -0.005]) - D * 0.15
    pk = gm.panel(surf, C, U, np.array([0, 1.0, 0]), 0.118, 0.152, 0.0024, r=0.006, rb=0.018, bulge=0.009, D=D, mat='suit', tag=MID, step=0.022)
    out.append(pk); s2 = gm.Surf(gm.merge([S, pk]))
    cargo = lambda a, b: 0.001 + 0.0024 * (1 - float(sm((b - 0.004) / 0.01))) + 0.0085 * float(sm((0.003 - b) / 0.03))
    out.append(gm.panel(surf, C + np.array([0, 0.078, 0]), U, np.array([0, 1.0, 0]), 0.124, 0.05, 0.0028, r=0.004, rb=0.016, D=D, mat='suit', tag=MID, step=0.024, lift=cargo, th=0.0028))
    return out

def arm_bands(S):
    out = []
    for s in 'LR':
        sx = SX[s]; sl = gm.Surf(sleeve_of(S, s)); ax = lambda y, sx=sx: (np.array([sx * 0.206, y, 0.0]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
        out.append(gm.band(sl, ax, [1.258, 1.283, 1.308], 22, 0.0016, 0.0024, 'stripe', a0=0.2))
    return out

def wrists(S, B, s):
    """Neoprene wrist cuff over the sleeve's end, the latex seal from under it down the wrist, the glove (its gauntlet
    over the seal's lower edge)."""
    sx = SX[s]; ax = lambda y: (np.array([sx * 0.198, y, 0.0]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
    sl = gm.Surf(sleeve_of(S, s)); out = []
    out.append(gm.band(sl, ax, [0.905, 0.925, 0.946], 20, 0.0012, 0.0032, 'neoprene', a0=0.3))
    arm = gm.region(B, lambda i, c, f: (B.armw[s][f] > 0.5).all() and 0.82 < c[1] < 0.98)
    seal = gm.band(gm.Surf(arm), ax, [0.874, 0.888, 0.902, 0.916], 20, 0.0026, 0.0015, 'latex', a0=0.3); out.append(seal)
    Gl, _cuff, _tab, _pad = F.glove(s)
    Gl.mat = ['grip' if m == 'palm' else 'nglove' for m in Gl.mat]; out.append(Gl)
    Gl.co[:, 1] = np.minimum(Gl.co[:, 1], 0.871)   # the gauntlet's ragged top edge, flattened to a line under the cuff band below
    out.append(gm.band(gm.Surf(gm.merge([Gl, seal])), ax, [0.853, 0.866, 0.879], 20, 0.0016, 0.0028, 'neoprene', a0=0.3))
    return out

def boots(B, s):
    sx = SX[s]; lx = sx * 0.092; bt = F.boot(B, s); U, sole = bt[0], bt[1]
    U.mat = ['bootrub' if m == 'leather' else 'neoprene' for m in U.mat]
    us = gm.Surf(U); pts = []
    for y in np.linspace(0.085, 0.272, 9):
        h = us.hit(np.array([lx - sx * 0.3, y, -0.004]), np.array([sx, 0, 0])); pts.append(h[0] if h is not None else us.nearest(np.array([lx - sx * 0.05, y, 0.0]))[0])
    zp = gm.strap_path(us, pts, 0.0095, 0.0026, 'zip', MID)
    return [U, sole, zp]

def neck_parts(S, loop, B):
    """The neoprene collar ring round the neckline and the latex neck seal rising from inside it, tight on the neck
    (7 mm clear of no neck: 1.6 mm over the largest of the six necks); its top edge rolled."""
    env = F.neck_env(); hco, htr, hW = gm.load_part('head0'); hk = (hco[:, 1] > 1.44) & (hco[:, 1] < 1.66); hp = hco[hk]; hw_ = hW[hk]
    kd = KDTree(len(hp))
    for i, p in enumerate(hp): kd.insert(Vector(p), i)
    kd.balance()
    surf = gm.Surf(S); chest = row(chest=1.0)
    Pn = S.co[loop]; an = np.arctan2(Pn[:, 0], -(Pn[:, 2] - ZC)); o = np.argsort(an); an = an[o]; pn = Pn[o]
    an3 = np.concatenate([an - 2 * PI, an, an + 2 * PI]); pn3 = np.concatenate([pn, pn, pn])
    neck = lambda a: np.array([np.interp(a, an3, pn3[:, k]) for k in range(3)])
    NS = 36; angs = np.linspace(-PI, PI, NS, endpoint=False)
    def grid(rows, mat, W, th):
        G = np.array(rows).transpose(1, 0, 2); nr, nc = G.shape[:2]; pts = G.reshape(-1, 3)
        faces = [[r * nc + c, r * nc + (c + 1) % nc, (r + 1) * nc + (c + 1) % nc, (r + 1) * nc + c] for r in range(nr - 1) for c in range(nc)]
        M = Mesh(pts, faces, np.array(W).transpose(1, 0, 2).reshape(-1, NB), mat, MID)
        gm.fix_out_axis(M, lambda y: (np.array([0, y, ZC]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0])))
        M.A['seam'] = np.repeat(np.arange(nr) * 0.004, nc); M.A['along'] = np.tile(angs * 0.07, nr)
        return gm.solidify(M, th)
    crow, cw, srow, sw = [], [], [], []
    for a in angs:
        d = np.array([math.sin(a), 0, -math.cos(a)]); Bp = neck(a); r0 = math.hypot(Bp[0], Bp[2] - ZC)
        P = lambda y, r: np.array([d[0] * r, y, ZC + d[2] * r])
        col, wc = [], []
        for dy, dr in ((-0.016, 0.0025), (-0.009, 0.0065), (0.0, 0.0085), (0.009, 0.0072), (0.0145, 0.0035), (0.0165, -0.001)):
            q = P(Bp[1] + dy, r0 + dr); col.append(q); wc.append(surf.nearest(q)[2])
        crow.append(col); cw.append(wc)
        ytop = Bp[1] + 0.046; K = 7; col, ws = [], []
        for k in range(K + 1):
            t = k / K; y = Bp[1] + 0.004 + (ytop - Bp[1] - 0.004) * t; rt = env(a, y) + 0.0016
            r = max(rt, (r0 - 0.002) * (1 - sm(t * 2.5)) + rt * sm(t * 2.5)); q = P(y, r); col.append(q)
            wn = hw_[kd.find(Vector(q))[1]]; ws.append(gm.limit2(((1 - t * 0.85) * surf.nearest(q)[2] + t * 0.85 * wn)[None])[0])
        col += [P(ytop + 0.0016, rt + 0.0016), P(ytop + 0.0022, rt + 0.0001)]; ws += [ws[-1], ws[-1]]
        srow.append(col); sw.append(ws)
    return [grid(crow, 'neoprene', cw, 0.003), grid(srow, 'latex', sw, 0.0012)]

# ================================================================== weight belt, knife
def weight_belt(ts):
    centre = lambda y: (0.0, -0.022)
    belt, rows = tight_band(ts, centre, [0.998, 1.02, 1.042], 56, 0.0024, 0.0034, 'web', 0)
    bs = gm.Surf(belt); out = [belt]
    def at(a):
        d = np.array([math.sin(a), 0, -math.cos(a)]); h = bs.hit(np.array([0, 1.02, -0.022]) + d * 0.5, -d); return h, d
    for a in (0.95, 1.55, 2.15, -0.95, -1.55, -2.15):   # lead blocks threaded on the belt (clear of the buckle and the fins)
        (p, n, w), d = at(a); U = np.array([math.cos(a), 0, math.sin(a)])
        blk = gm.panel(bs, p, U, np.array([0, 1.0, 0]), 0.060, 0.068, 0.027, r=0.013, step=0.011, bulge=0.002, D=-d, mat='lead', tag=0, rigid=True, near=(0.004, 0.011), edge=0.5)
        out.append(blk); kb = gm.Surf(blk); c = kb.hit(p + d * 0.2, -d)[0]
        out.append(gm.strap_path(kb, [c - U * 0.016, c, c + U * 0.016], 0.046, 0.0028, 'web', MID))
    (p, n, w), d = at(0.0)
    bk = gm.panel(bs, p, np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.074, 0.058, 0.0062, r=0.006, D=np.array([0, 0, 1.0]), mat='steel', rigid=True, step=0.01, near=(0.0012, 0.004), edge=0.7)
    out.append(bk); ks = gm.Surf(bk)
    # the cam lever: hinged on a pin at the wearer's left, its free end standing off the frame
    lever = lambda a_, b_: 0.0085 * float(sm((a_ + 0.018) / 0.04))
    out.append(gm.panel(ks, p + np.array([-0.004, 0, 0]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.052, 0.044, 0.0036, r=0.007, D=np.array([0, 0, 1.0]), mat='steel', tag=MID, rigid=True, step=0.008, near=(0.001,), lift=lever, th=0.0036))
    hp = ks.nearest(p + np.array([-0.032, 0, -0.02])); pin = hp[0] + hp[1] * 0.0036
    out.append(capped_tube([pin - np.array([0, 0.027, 0]), pin + np.array([0, 0.027, 0])], 0.0042, 8, 'steel', bk.W[0], DET))
    tail = []
    for a in np.linspace(-0.2, -0.7, 7): (p2, _, _), _ = at(a); tail.append(p2)
    out.append(gm.strap_path(bs, tail, 0.044, 0.003, 'web', MID))
    return out

def knife(S, B):
    """A dive knife in a hard sheath on the outside of the right calf, two rubber straps round the leg."""
    sx = 1.0; ls = gm.Surf(gm.subset(S, lambda i: (S.co[S.faces[i]][:, 0] > 0.02).all() and (S.co[S.faces[i]][:, 1] < 0.62).all()))
    c = F.limb_axis(B, B.legw['R'], np.array([0.365]))[0]; C = np.array([c[0], 0.365, c[1] - 0.012])
    sh = gm.panel(ls, C, np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), 0.046, 0.132, 0.011, r=0.009, rb=0.021, step=0.011, bulge=0.004, D=np.array([-1.0, 0, 0]), mat='sheath', rigid=True, near=(0.0025,), edge=0.7)
    out = [sh]; ms = gm.Surf(gm.merge([gm.subset(S, lambda i: (S.co[S.faces[i]][:, 0] > 0.0).all() and (S.co[S.faces[i]][:, 1] < 0.6).all()), sh]))
    for y in (0.335, 0.405):
        cc = F.limb_axis(B, B.legw['R'], np.array([y]))[0]
        st, _ = tight_band(ms, lambda yy, cc=cc: (cc[0], cc[1]), [y - 0.0115, y, y + 0.0115], 26, 0.0012, 0.0032, 'rstrap', MID)
        out.append(st); sb = gm.Surf(st); hb = sb.hit(np.array([cc[0] + 0.4, y, cc[1] - 0.25]), np.array([-0.85, 0, 0.53]))
        if hb is not None: out.append(gm.panel(sb, hb[0], unit(np.cross([0, 1.0, 0], hb[1])), np.array([0, 1.0, 0]), 0.026, 0.028, 0.0042, r=0.004, D=-hb[1], mat='steel', tag=DET, rigid=True, step=0.008, near=(0.001,), edge=0.7))
    W = sh.W[0]; top = sh.co[np.argmax(sh.co[:, 1])]; hs = gm.Surf(sh); p, n, _ = hs.nearest(top + np.array([0.01, -0.006, 0]))
    base = p + n * 0.0005 + np.array([0, 0.004, 0]); up = np.array([0, 1.0, 0])
    out.append(capped_tube([base - up * 0.002, base + up * 0.006], 0.0195, 12, 'steel', W))          # guard
    out.append(capped_tube([base + up * 0.006, base + up * 0.025, base + up * 0.055, base + up * 0.078], 0.0122, 12, 'kgrip', W))
    out.append(capped_tube([base + up * 0.078, base + up * 0.089], 0.0138, 12, 'steel', W))          # butt cap
    return out

# ================================================================== fins carried on the back
FIN_L = 0.52                         # a fin's length
FIN_S = np.array([0.0, 0.1, 0.33, 0.365, 0.41, 0.45, 0.49, 0.535, 0.60, 0.67, 0.80, 0.835, 0.87, 0.96, 1.0])

def fin_halfwidth(v, L, wp=0.108, wt=0.226, r0=0.022, r1=0.036):
    hw = wp / 2 if v < 0.16 else wp / 2 + (wt / 2 - wp / 2) * ((v - 0.16) / (L - 0.16)) ** 0.85
    if v < r0: hw = hw - r0 + math.sqrt(max(0.0, r0 * r0 - (r0 - v) ** 2))
    if v > L - r1: dd = v - (L - r1); hw = hw - r1 + math.sqrt(max(0.0, r1 * r1 - dd * dd))
    return max(hw, 0.004)

def fin_thick(s, v, L):
    """Height of the fin's top over its flat back; s = across (-1..1), v = metres from the heel end. A rubber foot
    pocket open at the heel (highest over the instep, fading into the blade), a rail down each side, two stiffening
    ribs along the blade, the blade itself 5 mm thick and thinner toward the tip."""
    a = abs(s); bell = math.sqrt(max(0.0, 1 - a ** 3.2))
    pk = 0.040 * bell * (0.62 + 0.38 * float(sm(v / 0.05))) * (1 - float(sm((v - 0.15) / 0.07)))
    hole = float(sm((0.62 - a) / 0.06)) * float(sm((0.060 - v) / 0.012))
    pk = pk * (1 - hole) + 0.006 * hole
    taper = 1 - 0.45 * float(sm((v - (L - 0.12)) / 0.12))
    rail = 0.0165 * float(sm((a - 0.80) / 0.07)) * taper
    rib = 0.0088 * math.exp(-((a - 0.45) / 0.045) ** 4) * float(sm((v - 0.17) / 0.05)) * taper
    blade = 0.0048 * (1 - 0.3 * float(sm((v - (L - 0.06)) / 0.06)))
    return max(pk, blade + max(rail, rib))

def fin_mat(a, v):
    """What a face of the fin's top is made of, by where its middle is: the dark inside of the foot opening and of the
    two vents behind the pocket ('finhole'), black rubber for the pocket, rails and ribs ('finpocket'), the nation's
    colour for the blade's channels between them ('fin')."""
    if a < 0.60 and v < 0.058: return 'finhole'
    if v < 0.205 or a > 0.80 or abs(a - 0.45) < 0.085: return 'finpocket'
    if 0.215 < v < 0.262 and 0.1 < a < 0.33: return 'finhole'
    return 'fin'

def back_line(ts, y0, y1, n=40):
    """The fins' base line down the back: the highest of the back's surface across |x| < 0.11 at each height,
    run-maxed and smoothed (a fin rests on the shoulder blades, the belt and its blocks, and bridges between)."""
    ys = np.linspace(y0, y1, n); zb = []
    for y in ys:
        z = -1.0
        for x in np.linspace(-0.11, 0.11, 9):
            h = ts.hit(np.array([x, y, 0.6]), np.array([0, 0, -1.0]))
            if h is not None: z = max(z, h[0][2])
        zb.append(z)
    zb = np.array(zb); k = 4; zr = np.array([zb[max(0, i - k):i + k + 1].max() for i in range(n)])
    for _ in range(6): zr = np.maximum(zr, np.convolve(np.pad(zr, 2, mode='edge'), [0.1, 0.2, 0.4, 0.2, 0.1], 'valid'))
    for _ in range(3): zr = np.convolve(np.pad(zr, 2, mode='edge'), [0.1, 0.2, 0.4, 0.2, 0.1], 'valid')
    return ys, np.maximum(zr, zb) + 0.003

def fin(ts, ys, zl, x0, rot, lift, L):
    """One fin, a heightfield slab over its outline laid along the back line (its own (u across, v down) plane turned
    by rot about its middle): the top, the side walls and the flat back (two wide faces a row: it is flat). Weights: the chest, blending toward
    the back's own weights at the blade tip (rubber flexes). Returns the fin, its heel strap and the strap's buckles."""
    P3 = np.stack([np.zeros_like(ys), ys, zl], 1); seg = np.linalg.norm(np.diff(P3, axis=0), axis=1); arc = np.concatenate([[0], np.cumsum(seg)])
    def frame(v):
        v = float(np.clip(v, 0, arc[-1])); p = np.array([np.interp(v, arc, P3[:, k]) for k in range(3)])
        i = min(len(arc) - 2, max(0, int(np.searchsorted(arc, v) - 1))); T = unit(P3[i + 1] - P3[i]); N = unit(np.cross(T, [1.0, 0, 0]))
        return p, T, N
    S_ = np.concatenate([-FIN_S[:0:-1], FIN_S])
    V_ = np.concatenate([[0.0, 0.004, 0.012, 0.03, 0.046, 0.058, 0.07, 0.09, 0.12, 0.15, 0.17, 0.19, 0.205, 0.215, 0.24, 0.262, 0.28], np.linspace(0.31, L - 0.065, 5), [L - 0.035, L - 0.016, L - 0.006, L]])
    nu, nv = len(S_), len(V_); cr, srt = math.cos(rot), math.sin(rot)
    def vv_of(s, v):  # a scalloped tip: the last 10 cm is shorter in the middle
        return v if v < L - 0.1 else (L - 0.1) + (v - (L - 0.1)) * (1 - 0.3 * (1 - min(1.0, abs(s)) ** 2))
    def place(u, v, h):
        uu = u * cr - (v - L / 2) * srt; vv = L / 2 + u * srt + (v - L / 2) * cr
        p, T, N = frame(vv); return p + np.array([x0 + uu, 0, 0]) + N * (lift(vv) + h)
    top, bot, S2, V2 = [], [], [], []
    for v in V_:
        hw = fin_halfwidth(v, L)
        for s in S_:
            va = vv_of(s, v); top.append(place(s * hw, va, fin_thick(s, v, L))); bot.append(place(s * hw, va, 0.0)); S2.append(s); V2.append(v)
    pts = np.array(top + bot); n0 = nu * nv; faces, mats = [], []
    ix = lambda j, i: j * nu + i
    for j in range(nv - 1):
        for i in range(nu - 1):
            q = [ix(j, i), ix(j, i + 1), ix(j + 1, i + 1), ix(j + 1, i)]; m = fin_mat(abs((S_[i] + S_[i + 1]) / 2), (V_[j] + V_[j + 1]) / 2)
            faces.append(q); mats.append(m)
        for i0, i1 in ((0, nu // 2), (nu // 2, nu - 1)): faces.append([n0 + ix(j + 1, i0), n0 + ix(j + 1, i1), n0 + ix(j, i1), n0 + ix(j, i0)]); mats.append('finpocket')
    ring = [ix(0, i) for i in range(nu)] + [ix(j, nu - 1) for j in range(1, nv)] + [ix(nv - 1, i) for i in range(nu - 2, -1, -1)] + [ix(j, 0) for j in range(nv - 2, 0, -1)]
    for k in range(len(ring)):
        a, b = ring[k], ring[(k + 1) % len(ring)]; faces.append([a, b, b + n0, a + n0]); mats.append('finpocket')
    M = Mesh(pts, faces, None, 'fin', 0); M.mat = mats
    # winding: top faces out along N, bottom in, walls away from the fin's middle line
    for fi, f in enumerate(M.faces):
        Q = M.co[f]; nn = np.cross(Q[1] - Q[0], Q[2] - Q[0]); c = Q.mean(0); vv = float(np.mean([V2[x % n0] for x in f]))
        p, T, N = frame(vv)
        if all(x < n0 for x in f): want = N
        elif all(x >= n0 for x in f): want = -N
        else: want = c - (p + np.array([x0 - (vv - L / 2) * srt, 0, 0]) + N * (lift(vv) + 0.004))
        if nn @ want < 0: M.faces[fi] = f[::-1]
    # seam: distance in from the outline (the moulded edge line), along: down the fin, fh: across
    Sa = np.array(S2 + S2); Va = np.array(V2 + V2); HW = np.array([fin_halfwidth(v, L) for v in Va])
    M.A['seam'] = np.minimum((1 - np.abs(Sa)) * HW, np.minimum(Va, L - Va)); M.A['along'] = Va; M.A['fh'] = np.abs(Sa)
    W = np.zeros((M.n, NB)); ch = row(chest=1.0)
    for i, p in enumerate(M.co):
        k = 0.5 * float(sm((Va[i] - 0.15) / 0.3)); W[i] = gm.limit2(((1 - k) * ch + k * ts.nearest(p)[2])[None])[0]
    M.W = W
    # the heel strap: a rubber strap from a buckle on each side of the pocket, folded down over the foot opening
    def on(s, v, up=0.0): return place(s * fin_halfwidth(v, L), v, fin_thick(s, v, L) + up)
    sp = [on(-1.0, 0.03, 0.004), on(-0.93, 0.066, 0.006), on(-0.55, 0.098, 0.007), on(0, 0.108, 0.007), on(0.55, 0.098, 0.007), on(0.93, 0.066, 0.006), on(1.0, 0.03, 0.004)]
    st = gm.tube(F.kit_curve(sp, 3), 0.0068, 8, 'finstrap', MID); st.W[:] = gm.limit2(ch[None])
    out = [M, st]
    for sgn in (-1, 1):  # the strap's buckles: a block on each side of the pocket, with the strap's free end
        c = on(sgn * 1.0, 0.034, 0.002); p, T, N = frame(0.034); side = unit(np.array([sgn * cr, 0, 0]) + T * (sgn * srt))
        bk = capped_tube([c - T * 0.016 + N * 0.004, c + T * 0.016 + N * 0.004], 0.0105, 8, 'fbuckle', ch, MID); out.append(bk)
        out.append(capped_tube([c + T * 0.014 + N * 0.006, c + T * 0.04 + N * 0.003 + side * 0.004], 0.0058, 6, 'finstrap', ch, DET))
    return out

def fins_and_straps(ts, ytop):
    """Two fins on the back side by side, heel ends up under the shoulder blades and 6 cm apart (the dive helmet's hose
    comes down between them to its fitting on the spine), toed in so the blades overlap (the second
    lies over the first where they overlap), held by two webbing straps round the body with a buckle each."""
    L = FIN_L; y1 = ytop - L - 0.06; ys, zl = back_line(ts, ytop, y1); xp, xt = 0.085, -0.032
    x0 = (xt - xp) / 2; rot = -math.asin((xp + xt) / L)            # fin A: heel at x -xp, tip at +xt
    A = fin(ts, ys, zl, x0, rot, lambda v: 0.0, L)
    # fin B is A mirrored; it rides over A where they overlap: A's height under B at each station, run-maxed and smoothed
    vs = np.linspace(0, L, 47); lf = []
    for v in vs:
        ca = x0 - (v - L / 2) * math.sin(rot); hw = fin_halfwidth(v, L); lo, hi = abs(ca) - hw, hw - abs(ca); h = 0.0
        if hi > lo:
            for x in np.linspace(lo, hi, 9): h = max(h, fin_thick((x - ca) / hw, v, L) if abs(x - ca) <= hw else 0.0)
            h += 0.0015
        lf.append(h)
    lf = np.array(lf); lf = np.array([lf[max(0, i - 3):i + 4].max() for i in range(len(lf))])
    for _ in range(4): lf = np.maximum(lf, np.convolve(np.pad(lf, 2, mode='edge'), [0.1, 0.2, 0.4, 0.2, 0.1], 'valid'))
    B_ = fin(ts, ys, zl, -x0, -rot, lambda v: float(np.interp(v, vs, lf)), L)
    out = A + B_
    ss = gm.Surf(gm.merge([gm.subset(ts.M, lambda i: True), A[0], B_[0]]))
    for k, (y, a) in enumerate(((ytop - 0.14, -0.55), (ytop - 0.275, 0.5))):
        strap, rows = tight_band(ss, lambda yy: (0.0, 0.0), [y - 0.0135, y, y + 0.0135], 60, 0.0012, 0.0028, 'fweb', MID if k else 0)
        out.append(strap); st = gm.Surf(strap)
        for ang, w in ((a, 0.046), (PI, 0.04)):   # a side-release buckle at the front, a slide on the back over the fins
            d = np.array([math.sin(ang), 0, -math.cos(ang)]); h = st.hit(np.array([0, y, 0.0]) + d * 0.6, -d)
            if h is None: continue
            out.append(gm.panel(st, h[0], np.array([math.cos(ang), 0, math.sin(ang)]), np.array([0, 1.0, 0]), w, 0.034, 0.0062, r=0.006, D=-d, mat='fbuckle', tag=MID, rigid=True, step=0.009, near=(0.0015,), edge=0.75))
    return out


# ================================================================== materials
def mulc(n, col, s): return n.mix(1.0, col, s, blend='MULTIPLY')
def nat_col(n, a, e): return n.mix(kit.nation_value(n), kit.srgb(a), kit.srgb(e))
def ss(n, x, a, b): return gm.smoothstep(n, x, a, b)

def suit_mat(n):
    """Trilaminate: near-black, a fine crinkle, folds, taped seams (groove, stitch rows, the tape's edge), salt dried in
    the creases, abrasion where it rubs."""
    o = n.coord('Object'); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along')
    fh = gm.attr_node(n, 'fh'); fv = gm.attr_node(n, 'fv'); fd = gm.attr_node(n, 'fd'); wear = gm.attr_node(n, 'wear')
    rid = lambda x: n.math('POWER', n.math('SUBTRACT', 1.0, n.math('ABSOLUTE', n.math('SUBTRACT', n.math('MULTIPLY', x, 2.0), 1.0))), 2.2)
    hz = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (9.0, 9.0, 46.0))))
    vt = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (44.0, 44.0, 8.0))))
    dg = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (26.0, 26.0, 26.0)), distortion=0.6))
    gen = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (13.0, 13.0, 22.0)), distortion=0.5))
    fold = n.math('ADD', n.math('ADD', n.math('MULTIPLY', fh, hz), n.math('MULTIPLY', fv, vt)), n.math('ADD', n.math('MULTIPLY', fd, dg), n.math('MULTIPLY', gen, 0.45)))
    ab = n.math('ABSOLUTE', seam)
    tape = ss(n, ab, 0.0128, 0.0116); tedge = ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', ab, 0.0122)), 0.0009, 0.0002)
    groove = ss(n, ab, 0.0016, 0.0)
    dash = ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0036)), -0.35, 0.45)
    stitch = n.math('MULTIPLY', ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', ab, 0.0036)), 0.0008, 0.0003), dash)
    crinkle = n.noise(260, 3, 0.6)
    h = n.math('ADD', fold, n.math('ADD', n.math('SUBTRACT', n.math('ADD', n.math('MULTIPLY', tape, 0.42), n.math('MULTIPLY', tedge, 0.3)), n.math('MULTIPLY', groove, 0.55)), n.math('SUBTRACT', n.math('MULTIPLY', crinkle, 0.12), n.math('MULTIPLY', stitch, 0.3))))
    ao = n.ao(0.03, False, 16)
    shade = n.math('MULTIPLY', n.math('ADD', 0.5, n.math('MULTIPLY', ao, 0.5)), n.math('ADD', 0.86, n.math('MULTIPLY', fold, 0.22)))
    shade = n.math('MULTIPLY', shade, n.math('SUBTRACT', 1.0, n.math('ADD', n.math('MULTIPLY', groove, 0.35), n.math('MULTIPLY', stitch, 0.25))))
    col = n.mix(n.math('MULTIPLY', tape, 0.85), kit.srgb(0x1d1f22), kit.srgb(0x4c525a)); col = mulc(n, col, shade)
    worn = n.math('MULTIPLY', wear, n.ramp(n.noise(36, 4, 0.6), 0.0, 1.0, 0.4, 0.7)); col = n.mix(n.math('MULTIPLY', worn, 0.4), col, kit.srgb(0x3e4144))
    zz = n.sep(o)['Z']; crease = n.math('SUBTRACT', 1.0, ao)
    salt = n.math('MULTIPLY', n.ramp(n.noise(22, 5, 0.65), 0.0, 1.0, 0.6, 0.8), n.math('ADD', n.math('MULTIPLY', crease, 1.4), n.math('MULTIPLY', ss(n, zz, 0.55, 0.3), 0.5)))
    salt = n.math('MINIMUM', salt, 1.0); col = n.mix(n.math('MULTIPLY', salt, 0.2), col, kit.srgb(0x8d8b86))
    rough = n.math('ADD', n.math('SUBTRACT', 0.62, n.math('MULTIPLY', tape, 0.34)), n.math('ADD', n.math('MULTIPLY', salt, 0.25), n.math('MULTIPLY', n.noise(30, 3), 0.08)))
    return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 1.0, 0.003))

def mats():
    M = {}
    M['suit'] = kit.material('suit', suit_mat)
    def kevlar(n):  # rubberised abrasion pad: a raised diamond tread, stitched round the edge
        o = n.coord('Object'); s = n.sep(o); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along')
        g1 = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', n.math('ADD', s['X'], s['Z']), 620.0))); g2 = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', n.math('SUBTRACT', s['X'], s['Z']), 620.0)))
        tread = n.math('MAXIMUM', ss(n, g1, 0.86, 0.96), ss(n, g2, 0.86, 0.96))
        st = n.math('MULTIPLY', ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.004)), 0.0008, 0.0003), ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0038)), -0.3, 0.45))
        ao = n.ao(0.012, False, 8); worn = n.ramp(n.noise(40, 4, 0.6), 0.0, 1.0, 0.45, 0.75)
        col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, tread), 0.7), kit.srgb(0x3b3e42), kit.srgb(0x1f2124)); col = n.mix(n.math('MULTIPLY', worn, 0.5), col, kit.srgb(0x55585b))
        col = n.mix(st, col, kit.srgb(0x15161a)); col = mulc(n, col, n.math('ADD', 0.55, n.math('MULTIPLY', ao, 0.45)))
        return dict(color=col, rough=n.math('ADD', 0.62, n.math('MULTIPLY', tread, -0.1)), metal=0.0, normal=n.bump(n.math('SUBTRACT', n.math('MULTIPLY', n.math('SUBTRACT', 1.0, tread), 0.6), n.math('MULTIPLY', st, 0.4)), 0.8, 0.0008))
    M['kevlar'] = kit.material('kevlar', kevlar)
    def neoprene(n):  # closed-cell neoprene: fine pebble, matte
        v = n.voronoi(2100); f = n.noise(120, 3); ao = n.ao(0.012, False, 8)
        col = mulc(n, n.mix(n.math('MULTIPLY', f, 0.6), kit.srgb(0x151618), kit.srgb(0x202124)), n.math('ADD', 0.55, n.math('MULTIPLY', ao, 0.45)))
        return dict(color=col, rough=0.78, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', v, 0.5), n.math('MULTIPLY', f, 0.2)), 0.5, 0.0005))
    M['neoprene'] = kit.material('neoprene', neoprene)
    def latex(n):  # amber latex seals: semi-gloss, slightly mottled, talc dulled
        f = n.noise(70, 3, 0.55); m = n.noise(900, 2); ao = n.ao(0.01, False, 8)
        col = mulc(n, n.mix(n.math('MULTIPLY', f, 0.8), kit.srgb(0x8a5a22), kit.srgb(0xa8722f)), n.math('ADD', 0.5, n.math('MULTIPLY', ao, 0.5)))
        return dict(color=col, rough=n.math('ADD', 0.32, n.math('MULTIPLY', f, 0.16)), metal=0.0, normal=n.bump(m, 0.15, 0.0003))
    M['latex'] = kit.material('latex', latex)
    def stripe(n):  # the nation's colour, a reflective strip in the middle, stitched edges
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); refl = ss(n, seam, 0.0168, 0.0182)
        st = n.math('MULTIPLY', ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0032)), 0.0008, 0.0003), ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0036)), -0.3, 0.45))
        prism = n.voronoi(1800, None, 'F1', 'Distance'); ao = n.ao(0.012, False, 8)
        col = n.mix(refl, nat_col(n, STRIPE[0], STRIPE[1]), kit.srgb(0xa9acad)); col = n.mix(st, col, kit.srgb(0x101113)); col = mulc(n, col, n.math('ADD', 0.6, n.math('MULTIPLY', ao, 0.4)))
        return dict(color=col, rough=n.math('SUBTRACT', 0.66, n.math('MULTIPLY', refl, 0.4)), metal=n.math('MULTIPLY', refl, 0.35), normal=n.bump(n.math('ADD', n.math('MULTIPLY', n.math('MULTIPLY', prism, refl), 0.4), n.math('MULTIPLY', st, 0.4)), 0.4, 0.0004))
    M['stripe'] = kit.material('stripe', stripe)
    def web_m(n):  # black nylon webbing: ribs, edge stitching
        o = n.coord('Object'); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2400.0)); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along')
        st = n.math('MULTIPLY', ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.003)), 0.0006, 0.0002), ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.004)), -0.3, 0.4))
        ao = n.ao(0.012, False, 8)
        col = mulc(n, n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.25), kit.srgb(0x1a1b1d), kit.srgb(0x2a2b2e)), n.math('ADD', 0.5, n.math('MULTIPLY', ao, 0.5)))
        col = n.mix(st, col, kit.srgb(0x3a3b3e))
        return dict(color=col, rough=0.8, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', st, 0.5)), 0.5, 0.0005))
    M['web'] = kit.material('web', web_m); M['fweb'] = kit.material('fweb', web_m)
    def rstrap(n):  # rubber knife straps
        f = n.noise(300, 3); ao = n.ao(0.01, False, 8)
        return dict(color=mulc(n, n.mix(f, kit.srgb(0x141516), kit.srgb(0x1d1e20)), n.math('ADD', 0.6, n.math('MULTIPLY', ao, 0.4))), rough=0.55, metal=0.0, normal=n.bump(f, 0.2, 0.0004))
    M['rstrap'] = kit.material('rstrap', rstrap); M['finstrap'] = kit.material('finstrap', rstrap)
    def lead(n):  # cast lead: dull blue-grey, dented, rubbed bright on the edges, white oxide in the low spots
        dent = n.voronoi(140, None, 'F1', 'Distance'); f = n.noise(60, 4, 0.6); edge = n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.3, 0.9); ao = n.ao(0.01, False, 8)
        oxide = n.math('MULTIPLY', n.ramp(n.noise(28, 4, 0.6), 0.0, 1.0, 0.55, 0.75), n.math('SUBTRACT', 1.3, ao))
        col = n.mix(edge, n.mix(f, kit.srgb(0x4b4f55), kit.srgb(0x5c6066)), kit.srgb(0x959aa0)); col = n.mix(n.math('MULTIPLY', n.math('MINIMUM', oxide, 1.0), 0.55), col, kit.srgb(0x9a9b97))
        return dict(color=col, rough=n.math('ADD', 0.56, n.math('MULTIPLY', oxide, 0.3)), metal=n.math('SUBTRACT', 0.6, n.math('MULTIPLY', n.math('MINIMUM', oxide, 1.0), 0.5)), normal=n.bump(n.math('ADD', n.math('MULTIPLY', dent, 0.5), n.math('MULTIPLY', f, 0.3)), 0.5, 0.001))
    M['lead'] = kit.material('lead', lead)
    def steel(n):  # stainless: brushed, scratched, a little tea staining in the corners
        f = n.noise(400, 3); sc = n.ramp(n.noise(2200, 2, 0.4, n.vmath('MULTIPLY', n.coord('Object'), (1.0, 1.0, 9.0))), 0.0, 1.0, 0.6, 0.75); ao = n.ao(0.006, False, 8)
        col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, ao), 0.6), n.mix(f, kit.srgb(0x9da1a5), kit.srgb(0xb4b8bb)), kit.srgb(0x6e5a40))
        return dict(color=col, rough=n.math('ADD', 0.24, n.math('MULTIPLY', sc, 0.18)), metal=1.0, normal=n.bump(sc, 0.12, 0.0002))
    M['steel'] = kit.material('steel', steel)
    def zip_m(n):  # brass teeth on a black rubber tape
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); mid = ss(n, seam, 0.0026, 0.0034)
        teeth = n.math('MULTIPLY', mid, ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0034)), -0.2, 0.3))
        col = n.mix(mid, kit.srgb(0x18191b), n.mix(teeth, kit.srgb(0x4a3a1e), kit.srgb(0x9a7a3a)))
        return dict(color=col, rough=n.math('SUBTRACT', 0.7, n.math('MULTIPLY', mid, 0.38)), metal=n.math('MULTIPLY', mid, 0.9), normal=n.bump(n.math('ADD', n.math('MULTIPLY', teeth, 0.6), n.math('MULTIPLY', mid, 0.4)), 0.7, 0.0008))
    M['zip'] = kit.material('zip', zip_m)
    def ziptape(n):  # the zip's rubber tape: black, ribbed across, a moulded edge bead
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); rib = ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0052)), -0.2, 0.5); bead = ss(n, seam, 0.0032, 0.0012)
        ao = n.ao(0.008, False, 8); col = mulc(n, n.mix(n.math('MULTIPLY', rib, 0.5), kit.srgb(0x26282b), kit.srgb(0x34373b)), n.math('ADD', 0.55, n.math('MULTIPLY', ao, 0.45)))
        return dict(color=col, rough=n.math('SUBTRACT', 0.5, n.math('MULTIPLY', rib, 0.1)), metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.5), n.math('MULTIPLY', bead, 0.6)), 0.7, 0.0008))
    M['ziptape'] = kit.material('ziptape', ziptape)
    def flap(n):  # the zip's flap: the suit's cloth doubled, two stitch rows along each edge
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); dash = ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0036)), -0.35, 0.45)
        st = n.math('MULTIPLY', n.math('MAXIMUM', ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0035)), 0.0008, 0.0003), ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0075)), 0.0008, 0.0003)), dash)
        ao = n.ao(0.012, False, 8); f = n.noise(260, 3, 0.6)
        col = mulc(n, n.mix(f, kit.srgb(0x24262a), kit.srgb(0x2d3034)), n.math('ADD', 0.55, n.math('MULTIPLY', ao, 0.45))); col = n.mix(st, col, kit.srgb(0x0e0f11))
        return dict(color=col, rough=0.58, metal=0.0, normal=n.bump(n.math('SUBTRACT', n.math('MULTIPLY', f, 0.15), n.math('MULTIPLY', st, 0.45)), 0.7, 0.0008))
    M['flap'] = kit.material('flap', flap)
    def brass(n):  # the zip's slider: cast brass, worn bright on the edges
        f = n.noise(300, 3); edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.3, 0.9); ao = n.ao(0.006, False, 8)
        col = n.mix(n.math('MULTIPLY', edge, 0.6), n.mix(f, kit.srgb(0x8a6a2c), kit.srgb(0xa9843a)), kit.srgb(0xe2c479)); col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, ao), 0.6), col, kit.srgb(0x3a2c14))
        return dict(color=col, rough=n.math('ADD', 0.3, n.math('MULTIPLY', f, 0.12)), metal=1.0, normal=n.bump(f, 0.15, 0.0003))
    M['brass'] = kit.material('brass', brass)
    def valve(n):  # black moulded plastic; knurled where the part is turned (along = metres round)
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); kn = n.math('MULTIPLY', ss(n, seam, 0.0055, 0.007), ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0024)), -0.3, 0.4))
        ao = n.ao(0.006, False, 8); col = mulc(n, n.mix(n.noise(200, 2), kit.srgb(0x141517), kit.srgb(0x1c1d20)), n.math('ADD', 0.55, n.math('MULTIPLY', ao, 0.45)))
        return dict(color=col, rough=0.45, metal=0.0, normal=n.bump(kn, 0.6, 0.0006))
    M['valve'] = kit.material('valve', valve); M['fbuckle'] = kit.material('fbuckle', valve)
    def chrome(n):
        f = n.noise(500, 2); ao = n.ao(0.004, False, 8)
        return dict(color=n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, ao), 0.5), n.mix(f, kit.srgb(0xc4c7ca), kit.srgb(0xd8dadc)), kit.srgb(0x7a7c7e)), rough=n.math('ADD', 0.1, n.math('MULTIPLY', f, 0.08)), metal=1.0, normal=None)
    M['chrome'] = kit.material('chrome', chrome)
    def bootrub(n):  # the boots' rubber toe and heel: black, semi-gloss, stitch rows, scuffs
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); f = n.noise(90, 3)
        st = n.math('MULTIPLY', ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0028)), 0.0006, 0.0002), ss(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0038)), -0.3, 0.45))
        scuff = n.math('MULTIPLY', n.ramp(n.noise(30, 4, 0.6), 0.0, 1.0, 0.55, 0.7), n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.4, 0.9))
        col = n.mix(scuff, n.mix(f, kit.srgb(0x141416), kit.srgb(0x1c1c1f)), kit.srgb(0x3a3a3c)); col = n.mix(st, col, kit.srgb(0x0c0c0d))
        return dict(color=col, rough=n.math('ADD', 0.42, n.math('MULTIPLY', scuff, 0.3)), metal=0.0, normal=n.bump(n.math('SUBTRACT', n.math('MULTIPLY', f, 0.2), n.math('MULTIPLY', st, 0.4)), 0.5, 0.0006))
    M['bootrub'] = kit.material('bootrub', bootrub)
    def rubber(n):  # lug sole (as the fatigues' boots)
        o = n.coord('Object'); zz = n.sep(o)['Z']; bot = ss(n, zz, 0.006, 0.002)
        lug = n.ramp(n.voronoi(70, None, 'F1', 'Distance'), 0.0, 1.0, 0.18, 0.28); mid = ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', zz, 0.0185)), 0.0011, 0.0004)
        dust = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8))
        col = n.mix(n.math('MULTIPLY', dust, 0.7), n.mix(n.noise(200, 3), kit.srgb(0x161617), kit.srgb(0x1f1f20)), kit.srgb(0x4a4744)); col = n.mix(mid, col, kit.srgb(0x2c2c2d))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('SUBTRACT', n.math('MULTIPLY', n.math('MULTIPLY', lug, bot), -1.0), n.math('MULTIPLY', mid, 0.4)), 1.0, 0.0015))
    M['rubber'] = kit.material('rubber', rubber)
    def nglove(n):  # neoprene gloves: black, nylon jersey face
        o = n.coord('Object'); k = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 3000.0)), n.math('SINE', n.math('MULTIPLY', n.sep(o)['Y'], 3000.0))), 0.25)
        ao = n.ao(0.008, False, 8); col = mulc(n, n.mix(n.noise(150, 3), kit.srgb(0x17181a), kit.srgb(0x212225)), n.math('ADD', 0.5, n.math('MULTIPLY', ao, 0.5)))
        return dict(color=col, rough=0.74, metal=0.0, normal=n.bump(n.math('ADD', k, n.math('MULTIPLY', n.noise(300, 3), 0.4)), 0.4, 0.0005))
    M['nglove'] = kit.material('nglove', nglove)
    def grip(n):  # rubber grip palm and fingers: raised dots
        dots = n.ramp(n.voronoi(900, None, 'F1', 'Distance'), 1.0, 0.0, 0.18, 0.32); ao = n.ao(0.006, False, 8)
        col = mulc(n, n.mix(dots, kit.srgb(0x1c1d1f), kit.srgb(0x2c2d30)), n.math('ADD', 0.55, n.math('MULTIPLY', ao, 0.45)))
        return dict(color=col, rough=n.math('ADD', 0.6, n.math('MULTIPLY', dots, -0.15)), metal=0.0, normal=n.bump(dots, 0.6, 0.0006))
    M['grip'] = kit.material('grip', grip)
    def sheath(n):  # hard black plastic, rubbed grey on the edges
        edge = n.ramp(n.ao(0.003, True, 8), 1.0, 0.0, 0.3, 0.9); f = n.noise(300, 3)
        col = n.mix(n.math('MULTIPLY', edge, 0.7), n.mix(f, kit.srgb(0x141517), kit.srgb(0x1b1c1e)), kit.srgb(0x4a4b4e))
        return dict(color=col, rough=n.math('ADD', 0.38, n.math('MULTIPLY', edge, 0.25)), metal=0.0, normal=n.bump(f, 0.15, 0.0003))
    M['sheath'] = kit.material('sheath', sheath)
    def kgrip(n):  # the knife's grip: rubber over a ribbed core, the nation's colour as a thin inlay
        o = n.coord('Object'); rib = ss(n, n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 420.0))), 0.7, 0.9)
        col = n.mix(n.math('MULTIPLY', rib, 0.5), kit.srgb(0x18191b), nat_col(n, 0x24466c, 0x1a5a4a))
        return dict(color=col, rough=0.6, metal=0.0, normal=n.bump(rib, 0.6, 0.0008))
    M['kgrip'] = kit.material('kgrip', kgrip)
    def fin_m(n):  # thermoplastic blade in the nation's colour: gloss, scuffed, a moulded edge line and flow lines
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); fh = gm.attr_node(n, 'fh')
        line = ss(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.006)), 0.0008, 0.0003)
        flow = n.math('SINE', n.math('MULTIPLY', n.math('ADD', al, n.math('MULTIPLY', fh, 0.04)), 260.0))
        sc = n.ramp(n.noise(55, 5, 0.65), 0.0, 1.0, 0.55, 0.72); ao = n.ao(0.012, False, 8)
        col = mulc(n, nat_col(n, STRIPE[0], STRIPE[1]), n.math('ADD', 0.62, n.math('MULTIPLY', ao, 0.38)))
        col = n.mix(n.math('MULTIPLY', sc, 0.45), col, kit.srgb(0x8c9296)); col = n.mix(n.math('MULTIPLY', line, 0.5), col, kit.srgb(0x101114))
        return dict(color=col, rough=n.math('ADD', 0.22, n.math('MULTIPLY', sc, 0.35)), metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', flow, 0.08), n.math('MULTIPLY', line, -0.5)), 0.4, 0.0006))
    M['fin'] = kit.material('fin', fin_m)
    def finpocket(n):  # black rubber foot pocket and rails: moulded texture, dust in the low spots
        f = n.noise(160, 4, 0.6); ao = n.ao(0.015, False, 8)
        col = mulc(n, n.mix(f, kit.srgb(0x131416), kit.srgb(0x1c1d1f)), n.math('ADD', 0.5, n.math('MULTIPLY', ao, 0.5)))
        col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, ao), 0.5), col, kit.srgb(0x5a5856))
        return dict(color=col, rough=0.58, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', f, 0.3), n.math('MULTIPLY', n.voronoi(700), 0.2)), 0.4, 0.0006))
    M['finpocket'] = kit.material('finpocket', finpocket)
    def finhole(n):  # the dark inside of the foot opening and of the blade's vents
        ao = n.ao(0.02, False, 8)
        return dict(color=mulc(n, kit.srgb(0x060607), n.math('ADD', 0.4, n.math('MULTIPLY', ao, 0.6))), rough=0.9, metal=0.0, normal=None)
    M['finhole'] = kit.material('finhole', finhole)
    return M

VIEW = {'finhole': (0.02, 0.02, 0.02), 'ziptape': (0.2, 0.2, 0.22), 'flap': (0.16, 0.17, 0.2), 'brass': (0.7, 0.55, 0.25), 'finpocket': (0.1, 0.1, 0.1), 'suit': (0.12, 0.12, 0.13), 'stripe': (0.2, 0.35, 0.7), 'latex': (0.6, 0.35, 0.1), 'lead': (0.4, 0.42, 0.45), 'steel': (0.7, 0.7, 0.72), 'chrome': (0.85, 0.85, 0.85),
        'fin': (0.2, 0.4, 0.75), 'zip': (0.55, 0.42, 0.2), 'kevlar': (0.25, 0.25, 0.26)}

# ================================================================== build
def downsample(a):
    h, w = a.shape[:2]; return a.reshape(h // 2, 2, w // 2, 2, *a.shape[2:]).mean((1, 3))

def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0); B = gm.Body(H)
    kit.reset()
    MT = mats()
    if PROBE:
        for k, m in MT.items(): m.diffuse_color = VIEW.get(k, (0.08, 0.08, 0.085)) + (1.0,)
    ytop = 1.385   # the fins' heel ends: below the dive helmet's hose, whose bulkhead fitting sits between them (diver_helmet.py PAD_C)
    S, lp = base_suit(B)
    T = torso_only(S); ts = gm.Surf(T)
    parts = [S]
    parts += neck_parts(S, lp['neck'], B)
    zp = zip_front(ts); parts += zp
    parts += valves(ts, gm.Surf(sleeve_of(S, 'L')))
    parts += pads_and_pocket(S)
    parts += arm_bands(S)
    belt = weight_belt(ts); parts += belt
    bsurf = gm.Surf(gm.merge([T] + belt + zp))   # (the fins' straps pass over the zip and its flap)
    parts += fins_and_straps(bsurf, ytop)
    parts += knife(S, B)
    for s in 'LR': parts += wrists(S, B, s) + boots(B, s)
    cnt = {}
    for p in parts:
        for f, m, t in zip(p.faces, p.mat, p.tag):
            if not (t & HID): cnt[m] = cnt.get(m, 0) + len(f) - 2
    log('triangles by material:', sorted(cnt.items(), key=lambda kv: -kv[1]), 'total', sum(cnt.values()))
    for p in parts:
        keep = [i for i, t in enumerate(p.tag) if not (t & HID)]
        p.faces = [p.faces[i] for i in keep]; p.mat = [p.mat[i] for i in keep]; p.tag = [p.tag[i] for i in keep]; p.cuv = [p.cuv[i] for i in keep]
    U = gm.merge(parts)
    for i in range(len(U.faces)):
        if U.cuv[i] is None: U.cuv[i] = [(0.0, 0.0)] * len(U.faces[i])
    lo = gm.to_object(U, NAME + '_lod0', MT)
    log('lod0: %d triangles, %d vertices' % (kit.tris(lo), len(lo.data.vertices)))
    sv = gm.Surf(U)
    for y in (1.30, 1.20, 1.02):
        f = sv.hit(np.array([0, y, -0.6]), np.array([0, 0, 1.0])); b = sv.hit(np.array([0, y, 0.6]), np.array([0, 0, -1.0]))
        log('front / back at y %.2f: %.4f / %.4f' % (y, f[0][2] if f else 0, b[0][2] if b else 0))
    if PROBE:
        skin = bpy.data.materials.new('skin'); skin.diffuse_color = (0.8, 0.6, 0.5, 1)
        bo = kit.body_object(H, 'body', skin); bo.hide_render = True
        F.quick([lo], PREVIEW or os.path.join(WORK, 'probe'), 'probe', F.QV + [('fins', (0.9, 1.3, 1.2), (0, 1.15, 0.1), 40), ('neck', (-0.3, 1.55, -0.5), (0, 1.5, 0), 45), ('wrist', (0.6, 0.95, -0.3), (0.2, 0.9, 0), 45),
                                                                              ('knife', (0.7, 0.45, -0.3), (0.13, 0.4, 0), 40), ('boot', (0.35, 0.25, -0.45), (0.092, 0.12, -0.05), 45)])
        return
    kit.unwrap(lo, angle=55, margin=0.0022, density={'suit': 0.85, 'kevlar': 1.2, 'neoprene': 1.0, 'latex': 1.2, 'stripe': 1.8, 'web': 1.2, 'fweb': 1.2, 'lead': 1.2, 'steel': 1.6, 'zip': 2.0, 'valve': 1.6,
                                                         'chrome': 1.4, 'bootrub': 1.2, 'rubber': 0.8, 'nglove': 1.2, 'grip': 1.2, 'sheath': 1.3, 'kgrip': 1.4, 'fin': 1.2, 'finpocket': 0.9, 'finhole': 0.5, 'finstrap': 0.8, 'rstrap': 1.0, 'fbuckle': 1.2, 'ziptape': 1.5, 'flap': 1.3, 'brass': 1.6})
    os.makedirs(WORK, exist_ok=True)
    brig = kit.armature('rig_bake'); bp = gm.bake_pose(lo, brig)
    maps = kit.bake(lo, TEX, samples_ao=64, colorways={'extro': lambda: kit.set_nation('extro')})
    lo.modifiers.remove(bp); kit.remove(brig)
    for k in list(maps): maps[k] = downsample(maps[k])
    n_ = maps['normal'] * 2 - 1; n_ /= np.maximum(1e-6, np.linalg.norm(n_, axis=-1, keepdims=True)); maps['normal'] = n_ * 0.5 + 0.5
    gm.denoise(maps)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',), quality=76)
    mat = kit.gltf_material(NAME, files); om = mat.copy(); om.name = NAME + '_opt'
    names = [s.material.name for s in lo.material_slots]; idx = [0] * len(lo.data.polygons); lo.data.polygons.foreach_get('material_index', idx)
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(om)
    lo.data.polygons.foreach_set('material_index', [1 if names[i] in OPT else 0 for i in idx])
    l1 = gm.lod_from(lo, NAME + '_lod1', 6000, drop=DET | HID)
    l2 = gm.lod_from(lo, NAME + '_lod2', 1500, drop=DET | MID | HID)
    lods = [lo, l1, l2]
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods:
        for uv in list(o.data.uv_layers):
            if uv.name != 'UVMap': o.data.uv_layers.remove(uv)
        for a in [a.name for a in o.data.attributes if a.name in ('seam', 'along', 'fh', 'fv', 'fd', 'wear', 'ease', 'arm', 'detail', 'mid', 'hidden')]: o.data.attributes.remove(o.data.attributes[a])
        o.parent = rig; o.matrix_parent_inverse = Matrix.Identity(4); m = o.modifiers.new('rig', 'ARMATURE'); m.object = rig
        log('%s: %d triangles' % (o.name, kit.tris(o)))
    kit.export_glb(OUT, lods, rig, webp_quality=74, keep_uv=('UVMap',), texcoord_q=13)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'attributes:', list(J['meshes'][0]['primitives'][0]['attributes']))
    if PREVIEW: preview()

# ================================================================== preview: the exported file on the game's head
POSES = {
    'stand': {},
    'walk': {'ulegR': (-0.45, 0, 0), 'llegR': (0.35, 0, 0), 'ulegL': (0.35, 0, 0), 'llegL': (0.55, 0, 0), 'uarmR': (0.35, 0, 0), 'uarmL': (-0.35, 0, 0), 'larmR': (-0.3, 0, 0), 'larmL': (-0.3, 0, 0)},
    'crouch': {'hips': (0.0, 0, 0), 'spine': (-0.25, 0, 0), 'chest': (-0.15, 0, 0), 'ulegR': (-1.2, 0, 0), 'llegR': (1.7, 0, 0), 'ulegL': (-0.8, 0, 0.12), 'llegL': (1.6, 0, 0), 'footR': (-0.4, 0, 0), 'footL': (-0.7, 0, 0)},
    'aim': {'uarmR': (-1.25, 0, -0.25), 'larmR': (-0.9, 0, 0), 'uarmL': (-1.35, 0, 0.45), 'larmL': (-0.4, 0, 0), 'neck': (0.1, 0, 0)},
    'reach': {'uarmR': (-2.6, 0, 0), 'uarmL': (0, 0, 1.2), 'head': (-0.45, 0.6, 0), 'chest': (0.2, 0.3, 0)},
}

def preview():
    kit.reset(); kit.studio()
    bpy.ops.import_scene.gltf(filepath=OUT)
    rig = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    suit = [o for o in bpy.data.objects if o.type == 'MESH']
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=HELMET); hel = [o for o in bpy.data.objects if o not in before]
    for o in hel:
        if o.type == 'MESH':
            for m in o.modifiers:
                if m.type == 'ARMATURE': m.object = rig
            o.parent = rig; o.matrix_parent_inverse = Matrix.Identity(4)
    hel_m = [o for o in hel if o.type == 'MESH']
    co, tris, W = gm.load_part('head0'); skm = kit.material('skin', lambda n: dict(color=kit.srgb(0xb98466), rough=0.5, metal=0.0))
    head = kit.mesh_object('head', co, tris, skm)
    for b in range(NB):
        idx = np.where(W[:, b] > 1e-4)[0]
        if len(idx):
            vg = head.vertex_groups.new(name=gm.BONES[b])
            for j in idx: vg.add([int(j)], float(W[j, b]), 'REPLACE')
    head.parent = rig; head.matrix_parent_inverse = Matrix.Identity(4); mm = head.modifiers.new('rig', 'ARMATURE'); mm.object = rig
    def show(k, helmet=True):
        for o in suit: o.hide_render = not o.name.endswith('lod%d' % k)
        for o in hel_m: o.hide_render = not (helmet and o.name.endswith('lod0'))
    def pose(name):
        for pb in rig.pose.bones: pb.rotation_mode = 'XYZ'; pb.rotation_euler = (0, 0, 0)
        for b, r in POSES[name].items(): rig.pose.bones[b].rotation_euler = r
        bpy.context.view_layer.update()
    ORIG = {}; path = os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '_extro.webp')
    def nation(nat):
        for o in suit:
            for sl in o.material_slots:
                for nd in sl.material.node_tree.nodes:
                    if nd.type != 'TEX_IMAGE' or not any(l.to_socket.name == 'Base Color' for l in nd.outputs[0].links): continue
                    ORIG.setdefault(nd.as_pointer(), nd.image)
                    nd.image = bpy.data.images.load(path, check_existing=True) if nat == 'extro' else ORIG[nd.as_pointer()]
    show(0); pose('stand')
    V = [('front', (0, 1.0, -3.2), (0, 0.92, 0), 42), ('back', (0, 1.05, 3.2), (0, 0.92, 0), 42), ('side', (3.2, 1.0, 0.0), (0, 0.92, 0), 42), ('tq', (-2.0, 1.4, -2.4), (0, 0.95, 0), 42), ('tqback', (2.0, 1.4, 2.4), (0, 0.95, 0), 42)]
    kit.render_views(PREVIEW, 'aethia', V, (700, 1000), 64)
    nation('extro'); kit.render_views(PREVIEW, 'extro', [V[0], V[1], V[3]], (700, 1000), 64); nation('aethia')
    C = [('chest', (-0.35, 1.4, -0.75), (0, 1.3, -0.05), 40), ('neck', (-0.35, 1.62, -0.6), (0, 1.5, 0), 45), ('wrist', (0.55, 0.95, -0.35), (0.2, 0.9, 0), 45), ('belt', (0.3, 1.1, -0.6), (0.03, 1.0, -0.05), 40),
         ('knife', (0.75, 0.45, -0.35), (0.13, 0.42, 0), 40), ('boot', (0.4, 0.28, -0.5), (0.092, 0.12, -0.05), 42), ('fins', (0.8, 1.35, 1.1), (0, 1.15, 0.12), 40), ('nohelmet', (-0.4, 1.62, -0.7), (0, 1.52, 0), 45)]
    for c in C:
        show(0, helmet=c[0] != 'nohelmet'); kit.render_views(PREVIEW, 'close', [c], (800, 800), 64)
    show(0)
    for p in ('walk', 'crouch', 'aim', 'reach'):
        pose(p); kit.render_views(PREVIEW, 'pose_' + p, [('tq', (-2.0, 1.3, -2.4), (0, 0.85, 0), 42), ('tqback', (2.2, 1.3, 2.2), (0, 0.85, 0), 42)], (600, 800), 48)
    pose('stand')
    for k in (1, 2): show(k); kit.render_views(PREVIEW, 'lod%d' % k, [V[3], V[4]], (500, 700), 48)
    log('preview done')

if __name__ == '__main__': main()
