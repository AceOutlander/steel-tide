# Standard Issue fleet fatigues (free; worn by every marine): a modern naval working uniform.
#   Blouse: stand-and-fall collar, concealed-button front placket, two slanted chest pockets with flaps and buttons, name and
#   service tapes (blank), upper-sleeve pockets with flaps and a nation patch, adjustable cuffs with a tab and button,
#   flat-felled side, underarm, shoulder, armhole and back-yoke seams. Worn tucked in, blousing a little over the belt.
#   Trousers: waistband with belt loops and a rigger belt (webbing and a metal buckle), fly, slash front pockets, flapped
#   back pockets, bellows cargo pockets with flaps and two buttons, knee reinforcement panels (stitched, no pads),
#   bloused into the boots. Laced combat boots (leather lower, nylon shaft, rubber lug sole, eyelets, laces, tongue, pull
#   loop) and gloves (fabric back, suede palm and fingertips, a knuckle pad, a wrist strap).
# Cloth faces carry only shading (folds, seams, stitching, grime) in the baked colour; the game multiplies them by the
# nation's digital camouflage (the scale accepted in Beta 0.6.11) through the 'camo' UV map. Fictional: no real marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\fatigues.py [-- --preview <folder>] [--probe]
# Writes assets/cosmetics/fatigues.glb (meshes fatigues_lod0 / _lod1 / _lod2; materials 'fatigues' (boots, gloves, belt,
# tapes, buttons) and 'fatigues_camo' (the cloth), one baked texture set) and fatigues_extro.webp (the Extro colourway:
# gloves, belt and patch in the nation's colours).
import sys, os, math, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
import kit, garment as gm
from kit import log
from garment import Mesh, BI, NB, TILE, sm, unit

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', 'preview')
PROBE = '--probe' in ARGS
NAME = 'fatigues'
WORK = os.path.join(tempfile.gettempdir(), 'steel-tide-cosmetics', NAME)
OUT = os.path.join(kit.REPO, 'assets', 'cosmetics', NAME + '.glb')
TEX = 2048
PI = math.pi
Y_HEM, Y_CUFF, Y_WAIST, Y_ANKLE = 0.985, 0.884, 1.072, 0.255
SX = {'R': 1.0, 'L': -1.0}

def g(v, s): return np.exp(-(np.asarray(v) / s) ** 2)

# ================================================================== base cloth
def cut_blouse(B):
    def keep(i, c, f):
        P = B.co[f]
        if ((P - gm.NECK_P) @ gm.NECK_N > -0.002).any(): return False
        arm = (B.anyarm[f] > 0.5).all()
        return (P[:, 1] > Y_CUFF).all() if arm else (P[:, 1] > Y_HEM).all() and not (B.anyleg[f] > 0.6).all()
    M = gm.region(B, keep); return M

def cut_trousers(B):
    def keep(i, c, f):
        P = B.co[f]
        if (B.anyarm[f] > 0.5).any(): return False
        return (P[:, 1] < Y_WAIST).all() and (P[:, 1] > Y_ANKLE).all()
    return gm.region(B, keep)

def loops_of(M, kind):
    out = {}
    for L in gm.boundary_loops(M.faces):
        c = M.co[L].mean(0)
        if kind == 'blouse':
            if c[1] > 1.35: out['neck'] = L
            elif c[1] < 0.95 and abs(c[0]) > 0.12: out['cuff' + ('R' if c[0] > 0 else 'L')] = L
            else: out['hem'] = L
        else:
            if c[1] > 0.9: out['waist'] = L
            else: out['ankle' + ('R' if c[0] > 0 else 'L')] = L
    return out

def blouse_ease(M, B):
    P = M.co; y = P[:, 1]; x = P[:, 0]; z = P[:, 2]; src = M.src; arm = B.anyarm[src] > 0.5
    e = np.full(M.n, 0.0105)
    e += 0.002 * (z > 0.02) + 0.003 * sm((1.3 - y) / 0.12) * (z > 0.02)              # the back hangs a little fuller
    e += 0.004 * sm((np.abs(x) - 0.1) / 0.05) * sm((1.37 - y) / 0.06) * ~arm            # under the arms
    e -= 0.0015 * sm((y - 1.40) / 0.05) * ~arm                                          # over the shoulders: lies close
    e = np.where(~arm & (y < 1.075), 0.0058 + (e - 0.0058) * sm((y - 1.062) / 0.012), e)  # tucked into the trousers
    e += np.where(~arm, 0.0095 * g(y - 1.093, 0.016) * sm((y - 1.07) / 0.01), 0.0)          # blousing over the waistband
    # sleeves: loose at the elbow, closer at the wrist; the inner side (toward the body) lies closer
    ax = np.where(x > 0, 0.198, -0.198); inner = ((x - ax) * np.sign(ax) < -0.01)
    es = 0.0125 + 0.0045 * g(y - 1.12, 0.09) + 0.0015 * g(y - 1.35, 0.08) - 0.003 * sm((0.98 - y) / 0.08)
    es = es - 0.0035 * inner
    e = np.where(arm, es, e)
    e = hang(M, B, e, 'arm', lambda y: np.interp(y, [0.89, 0.95, 1.0, 1.08, 1.15, 1.25, 1.33], [0.035, 0.044, 0.05, 0.054, 0.056, 0.058, 0.060]), (0.884, 1.33))
    return e

def limb_axis(B, w, y):
    """Centre (x, z) of a limb's cross-section at heights y: the mean of the body vertices weighted to it."""
    pts = B.co[w > 0.5]; out = np.zeros((len(y), 2))
    for i, yy in enumerate(y):
        k = np.abs(pts[:, 1] - yy) < 0.012
        if k.sum() < 4: k = np.argsort(np.abs(pts[:, 1] - yy))[:12]
        out[i] = pts[k][:, [0, 2]].mean(0)
    return out

def hang(M, B, e, which, Rh, ys):
    """Lets the cloth hang straight instead of following the limb: no vertex nearer the limb's axis than Rh(y)."""
    for s in 'LR':
        w = (B.armw if which == 'arm' else B.legw)[s][M.src]; k = (w > 0.5) & (M.co[:, 1] > ys[0]) & (M.co[:, 1] < ys[1])
        if not k.any(): continue
        c = limb_axis(B, (B.armw if which == 'arm' else B.legw)[s], M.co[k, 1]); r = np.hypot(M.co[k, 0] - c[:, 0], M.co[k, 2] - c[:, 1])
        e[k] = np.maximum(e[k], Rh(M.co[k, 1]) - r)
    return e

def trouser_ease(M, B):
    P = M.co; y = P[:, 1]; x = P[:, 0]; z = P[:, 2]; lx = np.where(x > 0, 0.092, -0.092)
    inner = ((x - lx) * np.sign(lx) < -0.02) & (y < 0.86)
    e = 0.0145 + 0.003 * g(y - 0.52, 0.07) + 0.002 * g(y - 0.72, 0.1) * ~inner
    e = np.where(inner, 0.0085 + 0.003 * g(y - 0.52, 0.07), e)
    e = hang(M, B, e, 'leg', lambda y: np.interp(y, [0.29, 0.32, 0.40, 0.48, 0.58, 0.70, 0.80], [0.062, 0.071, 0.069, 0.070, 0.073, 0.082, 0.088]), (0.286, 0.80))
    e = np.where(y > 0.86, 0.011 + (e - 0.011) * sm((0.95 - y) / 0.09), e)               # seat and hips: closer
    e = np.where(y > 1.0, 0.0095, e)                                                     # waist: holds the tucked blouse
    # bloused over the boot: tucked in below 0.30, a full roll of cloth just above it, back to the leg by 0.42
    puff = 0.0125 * sm((y - 0.286) / 0.02) * (1 - sm((y - 0.35) / 0.07))
    e = np.where(y < 0.42, np.where(y < 0.286, 0.0042, e * sm((y - 0.32) / 0.1) + 0.0042 * (1 - sm((y - 0.32) / 0.1)) + puff), e)
    return e

def cloth_cuv(M, B, kind):
    """The camouflage coordinates: one cylinder unwrap per sleeve, leg and the trunk, in tiles (build.py cloth_uv)."""
    src = M.src; arm = {s: B.armw[s][src] for s in 'LR'}
    for fi, f in enumerate(M.faces):
        p = M.co[f]; aL, aR = arm['L'][f].sum(), arm['R'][f].sum(); c = p.mean(0)
        if kind == 'blouse' and max(aL, aR) > 0.5 * len(f):
            sx = -1.0 if aL > aR else 1.0; ang = np.arctan2(p[:, 2], (p[:, 0] - sx * 0.198) * sx); R = 0.06; uo = 3.1 * sx
        elif kind == 'blouse':
            ang = np.arctan2(p[:, 0], p[:, 2]); R = 0.17; uo = 0.0
        else:
            sx = -1.0 if c[0] < 0 else 1.0; ang = np.arctan2(p[:, 2], (p[:, 0] - sx * 0.092) * sx); R = 0.085; uo = 1.7 * sx + 5.0
        d = ang - ang[0]; ang = np.where(d > PI, ang - 2 * PI, np.where(d < -PI, ang + 2 * PI, ang))
        M.cuv[fi] = [(uo + a * R / TILE, q / TILE) for a, q in zip(ang, p[:, 1])]

def plane_seam(P, p0, n): return (P - np.asarray(p0)) @ unit(n)

def seams_blouse(M, B):
    P = M.co; x, y, z = P[:, 0], P[:, 1], P[:, 2]; arm = M.A['arm'] > 0.5
    S = np.full(M.n, 1.0); A = np.zeros(M.n)
    def take(mask, s, a):
        m = mask & (np.abs(s) < np.abs(S)); S[m] = s[m]; A[m] = a[m]
    sx = np.sign(x + 1e-9)
    take(~arm & (np.abs(x) > 0.07) & (y < 1.33), z - 0.012, y)                                   # side seams
    take(arm & ((x - sx * 0.198) * sx < 0), z - 0.010, y)                                        # underarm sleeve seams
    nA = np.stack([sx * 0.989, np.full(M.n, -0.146), np.zeros(M.n)], 1)
    sa = ((P - np.stack([sx * 0.171, np.full(M.n, 1.45), np.zeros(M.n)], 1)) * nA).sum(1)
    take((y > 1.27), sa, np.arctan2(z, y - 1.38) * 0.06)                                         # armholes (felled toward the sleeve)
    take(~arm & (y > 1.40) & (np.abs(x) > 0.05) & (np.abs(x) < 0.168), z + 0.004, np.abs(x))      # shoulder seams
    take(~arm & (z > 0.03) & (y > 1.25) & (np.abs(x) < 0.17), 1.385 - y, x)                       # back yoke
    M.A['seam'] = S; M.A['along'] = A

def seams_trousers(M, B):
    P = M.co; x, y, z = P[:, 0], P[:, 1], P[:, 2]; sx = np.sign(x + 1e-9); lx = sx * 0.092
    S = np.full(M.n, 1.0); A = np.zeros(M.n)
    def take(mask, s, a):
        m = mask & (np.abs(s) < np.abs(S)); S[m] = s[m]; A[m] = a[m]
    leg = y < 1.0
    take(leg & ((x - lx) * sx > 0.01), z + 0.004, y)                                             # outseams
    take(leg & ((x - lx) * sx < -0.01) & (y < 0.84), z - 0.002, y)                               # inseams
    take((np.abs(x) < 0.06) & (y > 0.78) & (z > 0.0), x * sx * -1 + 0.0, y)                      # back rise
    # knee reinforcement panels: a stitched rounded rectangle on the front of each knee (no padding)
    q = np.stack([np.abs(x - lx) - 0.046, np.abs(y - 0.515) - 0.072], 1); r = 0.022
    sd = np.linalg.norm(np.maximum(q + r, 0), axis=1) + np.minimum(np.maximum(q[:, 0] + r, q[:, 1] + r), 0) - r
    take((z < -0.035) & (y < 0.66) & (y > 0.36), -sd, np.where(np.abs(q[:, 0]) > np.abs(q[:, 1]), y, x))
    # slash front pockets: from the waistband down and out to the side seam
    a0 = np.stack([sx * 0.088, np.full(M.n, 1.03)], 1); a1 = np.stack([sx * 0.152, np.full(M.n, 0.885)], 1); q2 = np.stack([x, y], 1)
    d = a1 - a0; t = np.clip(((q2 - a0) * d).sum(1) / (d * d).sum(1), 0, 1); c = a0 + d * t[:, None]
    nrm = np.stack([-d[:, 1], d[:, 0]], 1) * sx[:, None]; sgn = np.sign(((q2 - c) * nrm).sum(1))
    take((z < -0.02) & (y > 0.87) & (y < 1.04), -sgn * np.linalg.norm(q2 - c, axis=1), t * 0.16)
    M.A['seam'] = S; M.A['along'] = A

def folds(M, kind):
    P = M.co; x, y, z = P[:, 0], P[:, 1], P[:, 2]
    if kind == 'blouse':
        sx = np.sign(x + 1e-9); arm = np.abs(x) > 0.16
        fh = 0.25 + 0.75 * g(y - 1.11, 0.075) * arm * (0.55 + 0.45 * (z < 0)) + 0.6 * g(y - 0.915, 0.035) * arm
        fv = 0.9 * g(y - 1.09, 0.025) * ~arm
        fd = 0.8 * g(y - 1.33, 0.06) * sm((np.abs(x) - 0.11) / 0.04) * ~arm + 0.5 * g(y - 1.36, 0.06) * arm * ((x - sx * 0.198) * sx < 0)
    else:
        lx = np.sign(x + 1e-9) * 0.092
        fh = 0.25 + 0.8 * g(y - 0.50, 0.06) * (0.5 + 0.5 * (z > 0)) + 0.4 * g(y - 0.95, 0.04) * (np.abs(x) < 0.12)
        fv = 1.0 * g(y - 0.33, 0.04) + 0.3 * g(y - 1.05, 0.02)
        fd = 0.8 * g(y - 0.86, 0.06) * (np.abs(x) < 0.11)
    M.A['fh'] = np.clip(fh, 0, 1); M.A['fv'] = np.clip(fv, 0, 1); M.A['fd'] = np.clip(fd, 0, 1)
    M.A['wear'] = np.clip(g(y - 0.515, 0.05) * (z < -0.02) * (kind != 'blouse') + g(y - 1.12, 0.05) * (np.abs(x) > 0.17) * (z > 0) * (kind == 'blouse') * 0.7, 0, 1)

def base_cloth(B):
    bl = cut_blouse(B); tr = cut_trousers(B)
    lb = loops_of(bl, 'blouse'); lt = loops_of(tr, 'trousers'); log('blouse loops', {k: len(v) for k, v in lb.items()}, 'trouser loops', {k: len(v) for k, v in lt.items()})
    planes_b = [(lb['neck'], gm.NECK_P, gm.NECK_N), (lb['hem'], np.array([0, Y_HEM, 0]), np.array([0, 1.0, 0]))] + [(lb['cuff' + s], np.array([0, Y_CUFF, 0]), np.array([0, 1.0, 0])) for s in 'LR']
    planes_t = [(lt['waist'], np.array([0, Y_WAIST, 0]), np.array([0, 1.0, 0]))] + [(lt['ankle' + s], np.array([0, Y_ANKLE, 0]), np.array([0, 1.0, 0])) for s in 'LR']
    for L, p0, n in planes_b: gm.snap(bl, L, p0, n)
    for L, p0, n in planes_t: gm.snap(tr, L, p0, n)
    gm.dress(bl, B, blouse_ease(bl, B), iters=12, planes=planes_b)
    gm.dress(tr, B, trouser_ease(tr, B), iters=12, planes=planes_t)
    cloth_cuv(bl, B, 'blouse'); cloth_cuv(tr, B, 'trousers'); bl.A['arm'] = B.anyarm[bl.src]; tr.A['arm'] = B.anyarm[tr.src]
    bl = gm.refine(bl, B, 'blouse', 5200); tr = gm.refine(tr, B, 'trousers', 2900)
    lb = loops_of(bl, 'blouse'); lt = loops_of(tr, 'trousers')
    seams_blouse(bl, B); seams_trousers(tr, B); folds(bl, 'blouse'); folds(tr, 'trousers')
    log('blouse %d verts %d faces; trousers %d verts %d faces' % (bl.n, len(bl.faces), tr.n, len(tr.faces)))
    return bl, tr, lb, lt

# ================================================================== quick look (Workbench)
def quick(objs, folder, prefix, views):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.display.shading.show_cavity = True; sc.display.shading.cavity_type = 'BOTH'
    sc.render.resolution_x, sc.render.resolution_y = 700, 900; os.makedirs(folder, exist_ok=True)
    cd = bpy.data.cameras.new('qcam'); cam = kit.link(bpy.data.objects.new('qcam', cd)); sc.camera = cam; cd.clip_start = 0.01
    for name, pos, at, f in views:
        cd.lens = f; kit._look(cam, pos, at); sc.render.filepath = os.path.join(folder, '%s_%s.png' % (prefix, name)); bpy.ops.render.render(write_still=True)
    log('quick views in', folder)

QV = [('front', (0.0, 1.0, -3.0), (0, 0.93, 0), 38), ('side', (3.0, 1.0, 0.0), (0, 0.93, 0), 38), ('back', (0, 1.0, 3.0), (0, 0.93, 0), 38), ('tq', (-1.8, 1.4, -2.2), (0, 0.95, 0), 38),
      ('chest', (-0.35, 1.45, -0.75), (0, 1.3, -0.05), 40), ('legs', (0.5, 0.55, -1.0), (0, 0.45, 0), 40)]

# ================================================================== the collar (stand and fall)
ZC = -0.012
def neck_env():
    """Largest radius of the six heads' necks round the axis (0, y, ZC), by angle (0 = front) and height."""
    P = np.concatenate([gm.load_part('head%d' % t)[0] for t in range(6)]); P = P[(P[:, 1] > 1.45) & (P[:, 1] < 1.64)]
    ang = np.arctan2(P[:, 0], -(P[:, 2] - ZC)); r = np.hypot(P[:, 0], P[:, 2] - ZC)
    A = np.linspace(-PI, PI, 48, endpoint=False); Y = np.linspace(1.46, 1.63, 18); R = np.zeros((len(Y), len(A)))
    for i, yy in enumerate(Y):
        for j, aa in enumerate(A):
            k = (np.abs(P[:, 1] - yy) < 0.011) & (np.abs(np.angle(np.exp(1j * (ang - aa)))) < 0.15)
            R[i, j] = r[k].max() if k.any() else 0.0
    for i in range(len(Y)):
        z = R[i] == 0
        if z.any() and (~z).any(): R[i, z] = np.interp(np.where(z)[0], np.where(~z)[0], R[i, ~z], period=len(A))
    def f(a, y):
        a = (a + PI) % (2 * PI) - PI; j = (a + PI) / (2 * PI) * len(A); j0 = int(np.floor(j)) % len(A); j1 = (j0 + 1) % len(A); fj = j - np.floor(j)
        col = R[:, j0] * (1 - fj) + R[:, j1] * fj; return float(np.interp(y, Y, col))
    return f

def collar(bl, surf, env, loop, hw):
    """The stand rises from the neckline 7 mm clear of every neck, folds over and falls onto the shoulders; the front
    ends finish in points either side of the placket. Cloth 2.4 mm thick."""
    Pn = bl.co[loop]; an = np.arctan2(Pn[:, 0], -(Pn[:, 2] - ZC)); o = np.argsort(an); an = an[o]; pn = Pn[o]
    an3 = np.concatenate([an - 2 * PI, an, an + 2 * PI]); pn3 = np.concatenate([pn, pn, pn])
    neck = lambda a: np.array([np.interp(a, an3, pn3[:, k]) for k in range(3)])
    PH0 = 0.2; NS = 30; up = np.array([0, 1.0, 0]); rows = []
    phis = np.linspace(PH0, 2 * PI - PH0, NS)
    for ph in phis:
        a = ph if ph <= PI else ph - 2 * PI; d = np.array([math.sin(a), 0, -math.cos(a)]); Bp = neck(a)
        t = (ph - PH0) / (2 * PI - 2 * PH0); bk = (1 - math.cos(ph)) / 2; ee = float(sm((0.12 - min(t, 1 - t)) / 0.12))
        h = 0.016 + 0.006 * bk; yt = Bp[1] + h; rt = max(env(a, yt) + 0.0065, math.hypot(Bp[0], Bp[2] - ZC) - 0.006)
        T = np.array([d[0] * rt, yt, ZC + d[2] * rt])
        S = [Bp + (T - Bp) * (k / 2) for k in range(3)]
        F1 = T + d * 0.0019 + up * 0.0012; F2 = T + d * 0.0036 - up * 0.0008
        w = 0.026 + 0.008 * (1 - bk) + 0.026 * ee
        p, nn, _ = surf.nearest(Bp + d * (w * 0.75) - up * (w * 0.55 + 0.02 * ee)); Lp = p + nn * 0.0032
        fall = kit.bezier(F2, F2 + d * 0.004 - up * 0.006, Lp + nn * 0.002 + (F2 - Lp) * 0.35, Lp, 5)[1:]
        rows.append(S + [F1, F2] + [np.array(q[:]) for q in fall])
    G = np.array(rows).transpose(1, 0, 2)  # (rows, columns, 3)
    nr, nc = G.shape[:2]; pts = G.reshape(-1, 3); faces = []
    for r in range(nr - 1):
        for c in range(nc - 1): faces.append([r * nc + c, r * nc + c + 1, (r + 1) * nc + c + 1, (r + 1) * nc + c])
    M = Mesh(pts, faces, None, 'cloth')
    N = gm.mesh_normals(M); d0 = np.array([math.sin(PI), 0, -math.cos(PI)])
    if (N[1 * nc + nc // 2] @ np.array([0, 0, 1.0])) < 0: M.faces = [f[::-1] for f in M.faces]
    # stitching: 4 mm and 9 mm in from the fall's edge and the front ends
    arc = np.zeros((nr, nc))
    for r in range(nr - 2, -1, -1): arc[r] = arc[r + 1] + np.linalg.norm(G[r + 1] - G[r], axis=1)
    endd = np.zeros((nr, nc))
    for c in range(nc): endd[:, c] = min(c, nc - 1 - c) * np.linalg.norm(G[:, 1] - G[:, 0], axis=1)
    seam = np.where(np.arange(nr)[:, None] >= 4, np.minimum(arc, endd), np.minimum(endd, 0.05)).ravel()
    M.A['seam'] = seam; M.A['along'] = np.tile(phis * 0.075, nr)
    M.cuv = [[(M.A['along'][v] / TILE + 0.37, arc.ravel()[v] / TILE) for v in f] for f in M.faces]
    # weights: the cloth under it, and toward the top of the stand partly the neck's own (so the neck moves inside it)
    for i, p in enumerate(M.co):
        _, _, w = surf.nearest(p); r = i // nc; k = 0.45 * (min(r, 3) / 3.0) if r <= 3 else 0.45 * max(0.0, 1 - (r - 3) / 3)
        hn = hw(p); M.W[i] = gm.limit2(((1 - k) * w + k * hn)[None])[0]
    return gm.solidify(M, 0.0024)

# ================================================================== boots
def boot(B, s):
    sx = SX[s]; lx = sx * 0.092
    keep = lambda i, c, f: (B.legw[s][f] > 0.5).all() and (B.co[f][:, 1] < 0.36).all()
    # the last: cross-sections measured from the body's foot (heel to toe) and shin, made into two closed tubes (the foot
    # and the shaft), joined by a voxel remesh and smoothed: one clean leather surface with a real toe box and heel
    foot = B.co[(B.legw[s] > 0.5) & (B.co[:, 1] < 0.2)]; Fz = []
    for zz in np.arange(0.07, -0.215, -0.02):
        k = (np.abs(foot[:, 2] - zz) < 0.012) & (foot[:, 1] < 0.115 + 0.4 * max(0.0, zz))
        q = foot[k] if k.sum() > 3 else foot[np.argsort(np.abs(foot[:, 2] - zz))[:6]]
        Fz.append((zz, (q[:, 0].min() + q[:, 0].max()) / 2, (q[:, 0].max() - q[:, 0].min()) / 2, q[:, 1].max()))
    Fz = np.array(Fz); rows = []
    zs = np.concatenate([[0.082, 0.074], np.linspace(0.06, -0.20, 12), [-0.215, -0.228]])
    for zz in zs:
        cx = np.interp(-zz, -Fz[:, 0], Fz[:, 1]); hw = np.interp(-zz, -Fz[:, 0], Fz[:, 2]); top = np.interp(-zz, -Fz[:, 0], Fz[:, 3])
        hw = hw + 0.0052 + 0.002 * float(sm((-zz - 0.12) / 0.05)); top = max(top + 0.0085, 0.064 + 0.01 * float(sm((zz + 0.17) / 0.05)))
        if zz > 0.055: k = (zz - 0.055) / 0.03; hw *= 1 - 0.55 * k * k; top -= 0.03 * k
        if zz < -0.20: k = (-zz - 0.20) / 0.03; hw *= 1 - 0.45 * k * k; top -= 0.012 * k
        rows.append((zz, cx, hw, top))
    def foot_ring(zz, cx, hw, top, seg=20):
        out = []; yc = (0.027 + top) / 2; hh = (top - 0.027) / 2
        for j in range(seg):
            a = 2 * PI * j / seg; c, s_ = math.cos(a), math.sin(a); nn = 2.3 if s_ > 0 else 7.0
            out.append((cx + hw * np.sign(c) * abs(c) ** (2 / nn), yc + hh * np.sign(s_) * abs(s_) ** (2 / nn), zz))
        return out
    shin = B.co[(B.legw[s] > 0.5) & (B.co[:, 1] > 0.06) & (B.co[:, 1] < 0.36)]; shaft = []
    for yy in np.linspace(0.08, 0.31, 10):
        q = shin[np.abs(shin[:, 1] - yy) < 0.012]
        if len(q) < 8: q = shin[np.argsort(np.abs(shin[:, 1] - yy))[:16]]
        cx =(q[:, 0].min() + q[:, 0].max()) / 2; cz = (q[:, 2].min() + q[:, 2].max()) / 2; rx = (q[:, 0].max() - q[:, 0].min()) / 2; rz = (q[:, 2].max() - q[:, 2].min()) / 2
        shaft.append((yy, cx, cz, rx, rz))
    shaft = np.array(shaft)
    for i in range(1, len(shaft) - 1): shaft[i, 3:] = (shaft[i - 1, 3:] + 2 * shaft[i, 3:] + shaft[i + 1, 3:]) / 4  # iron out the ankle bones
    def shaft_ring(yy, cx, cz, rx, rz, seg=20):
        e = 0.0075 + 0.003 * float(sm((yy - 0.2) / 0.08)); out = []
        for j in range(seg):
            a = 2 * PI * j / seg; c, s_ = math.cos(a), math.sin(a)
            out.append((cx + max(rx + e, 0.041) * np.sign(c) * abs(c) ** (2 / 2.4), yy, cz + max(rz + e + 0.003 * (s_ > 0), 0.047) * np.sign(s_) * abs(s_) ** (2 / 2.4)))
        return out
    def closed_tube(rings):
        R = np.array(rings); nr, seg = R.shape[:2]; pts = list(R.reshape(-1, 3)); faces = []
        for r in range(nr - 1):
            for j in range(seg): faces.append([r * seg + j, r * seg + (j + 1) % seg, (r + 1) * seg + (j + 1) % seg, (r + 1) * seg + j])
        a = len(pts); pts.append(R[0].mean(0)); b = len(pts); pts.append(R[-1].mean(0))
        for j in range(seg): faces.append([a, (j + 1) % seg, j]); faces.append([b, (nr - 1) * seg + j, (nr - 1) * seg + (j + 1) % seg])
        return Mesh(np.array(pts), faces, None, 'leather')
    T1 = closed_tube([foot_ring(*r) for r in rows]); T2 = closed_tube([shaft_ring(*r) for r in shaft])
    ob = gm.to_object(gm.merge([T1, T2]), 'boot' + s, {'leather': mats_stub('leather')})
    rm = ob.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.003; kit.apply(ob)
    smm = ob.modifiers.new('sm', 'SMOOTH'); smm.factor = 0.6; smm.iterations = 14; kit.apply(ob)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts:
        gq = kit.G(v.co)
        if gq[1] < 0.031: v.co = kit.B((gq[0], 0.031 + (gq[1] - 0.031) * 0.15, gq[2]))                 # flat where it meets the sole
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if kit.G(f.calc_center_median())[1] > 0.292], context='FACES')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(kit.G(v.co)[1] < 0.0325 for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(ob.data); bm.free()
    lo = gm.lod_from(ob, 'boot' + s + '_d', 1300, keep_boundary=False); kit.remove(ob)
    U = gm.from_object(lo, 'leather'); kit.remove(lo)
    L = max(gm.boundary_loops(U.faces), key=lambda l: U.co[l, 1].mean())
    gm.snap(U, L, np.array([0, 0.29, 0]), np.array([0, 1.0, 0]))
    # weights: the body's, from its nearest vertex of this leg
    idx = np.where(B.legw[s] > 0.5)[0]; kd = KDTree(len(idx))
    for k, i in enumerate(idx): kd.insert(Vector(B.co[i]), k)
    kd.balance()
    for i, p in enumerate(U.co): _, k, _ = kd.find(Vector(p)); U.W[i] = B.W[idx[k]]
    U.W[U.co[:, 1] > 0.2] = gm.limit2(np.eye(NB)[[BI['lleg' + s]]])[0]
    gm.hem(U, L, th=0.0045, depth=0.03, roll=0.0022, mat='padding')
    # leather below, nylon on the shaft; seams: toe cap, heel counter, the leather's top edge, the welt
    x, y, z = U.co[:, 0], U.co[:, 1], U.co[:, 2]
    yl = 0.112 + 0.05 * sm((z - 0.0) / 0.06)  # the leather line rises toward the heel
    for fi, f in enumerate(U.faces):
        if U.mat[fi] == 'padding': continue
        c = U.co[f].mean(0); U.mat[fi] = 'leather' if c[1] < 0.112 + 0.05 * float(sm((c[2]) / 0.06)) + 0.02 * float(sm((-c[2] - 0.09) / 0.02)) else 'nylon'
    S = np.full(U.n, 1.0); A = np.zeros(U.n)
    def take(mask, s_, a_):
        m = mask & (np.abs(s_) < np.abs(S)); S[m] = s_[m]; A[m] = a_[m]
    take(z < -0.12, -(z + 0.158) + 0.01 * ((x - lx) / 0.05) ** 2, x)                                   # toe cap
    take(z > 0.0, 0.088 - y + 0.02 * ((z - 0.07) / 0.05) ** 2, x * sx + z)                             # heel counter
    take(np.abs(y - yl) < 0.03, yl - y, z * 0.7 + x * 0.3)                                            # leather to nylon
    take(y < 0.06, y - 0.036, z + x * 0.3)                                                            # welt
    take((z < -0.02) & (y > 0.08), np.abs(x - lx) - 0.0165, y)                                        # the lacing edges
    U.A['seam'] = S; U.A['along'] = A; U.A['fh'] = np.clip(1.2 * g(z + 0.105, 0.018) * (y < 0.11) + 0.6 * g(y - 0.13, 0.02), 0, 1)
    U.cuv = [[(0.0, 0.0)] * len(f) for f in U.faces]
    sole = boot_sole(U, s)
    lace = lacing(U, s)
    return [U, sole] + lace

def mats_stub(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)

def boot_sole(U, s):
    """Outline from the boot's footprint, 3 mm proud of it: a rubber outsole with a heel block and toe spring, a
    midsole line, the arch lifted off the ground."""
    sx = SX[s]; foot = U.co[(U.co[:, 1] < 0.042)]; zs = np.linspace(foot[:, 2].max() - 0.004, foot[:, 2].min() + 0.004, 24)
    xl, xr = [], []
    for zz in zs:
        k = np.abs(foot[:, 2] - zz) < 0.008; q = foot[k][:, 0] if k.sum() > 1 else foot[np.argsort(np.abs(foot[:, 2] - zz))[:4]][:, 0]
        xl.append(q.min() - 0.0024); xr.append(q.max() + 0.0024)
    xl = np.convolve(np.pad(xl, 1, mode='edge'), [1 / 3] * 3, 'valid'); xr = np.convolve(np.pad(xr, 1, mode='edge'), [1 / 3] * 3, 'valid')
    cx0 = (xl[0] + xr[0]) / 2; r0 = (xr[0] - xl[0]) / 2; cx1 = (xl[-1] + xr[-1]) / 2; r1 = (xr[-1] - xl[-1]) / 2; N_ = len(zs)
    # right side heel -> toe, round the toe, left side toe -> heel, round the heel
    ring = [(xr[i], zs[i]) for i in range(N_)] + [(cx1 + r1 * math.cos(a), zs[-1] - r1 * 1.05 * math.sin(a)) for a in (PI / 4, PI / 2, 3 * PI / 4)]
    ring += [(xl[i], zs[i]) for i in range(N_ - 1, -1, -1)] + [(cx0 + r0 * math.cos(a), zs[0] + r0 * 0.9 * math.sin(a)) for a in (3 * PI / 4, PI / 2, PI / 4)]
    R = np.array(ring); m = len(R)
    def ybot(zz): return 0.0 + 0.016 * float(sm((-zz - 0.17) / 0.06)) + 0.0045 * float(g(zz - 0.005, 0.03))
    heights = [lambda zz: ybot(zz), lambda zz: ybot(zz) + 0.0035, lambda zz: 0.017 + 0.004 * float(sm((zz - 0.0) / 0.03)), lambda zz: 0.0205 + 0.004 * float(sm((zz - 0.0) / 0.03)), lambda zz: 0.0335 + 0.006 * float(sm((zz - 0.0) / 0.03))]
    insets = [0.0012, 0.0, 0.0, -0.0006, 0.0028]
    cen = R.mean(0); pts = []
    for hf, ins in zip(heights, insets):
        for (xx, zz) in R:
            d = unit(np.array([xx, zz]) - cen); pts.append((xx - d[0] * ins, hf(zz), zz - d[1] * ins))
    faces = []
    for r in range(len(heights) - 1):
        for i in range(m): faces.append([r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i])
    # the bottom and the top: strips between the two sides of the outline, fans round the toe and the heel
    li = [N_ + 3 + (N_ - 1 - i) for i in range(N_)]
    for base in (0, (len(heights) - 1) * m):
        for i in range(N_ - 1): faces.append([base + i, base + i + 1, base + li[i + 1], base + li[i]])
        faces.append([base + N_ - 1, base + N_, base + N_ + 1, base + N_ + 2, base + li[-1]])
        faces.append([base + li[0], base + m - 3, base + m - 2, base + m - 1, base + 0])
    M = Mesh(np.array(pts), faces, None, 'rubber'); M.set_weights({'foot' + s: 1.0})
    c = np.array([cen[0], 0.017, cen[1]]); gm.fix_out(M, c)
    M.A['seam'] = np.full(M.n, 1.0); M.A['along'] = np.zeros(M.n)
    M.cuv = [[(0.0, 0.0)] * len(f) for f in M.faces]
    return M

def lacing(U, s):
    """Eyelets either side of the lacing gap, criss-cross laces over the tongue, a bow at the top."""
    sx = SX[s]; lx = sx * 0.092; surf = gm.Surf(U); parts = []
    path = [(0.075, -0.112), (0.098, -0.082), (0.125, -0.058), (0.165, -0.046), (0.21, -0.043), (0.255, -0.043), (0.288, -0.044)]
    ys = np.linspace(0.082, 0.274, 8); pts = []
    for yy in ys:
        zz = float(np.interp(yy, [p[0] for p in path], [p[1] for p in path]))
        pts.append(surf.nearest(np.array([lx, yy, zz - 0.02])))
    E = []
    for k, (p, nn, w) in enumerate(pts):
        side = unit(np.cross(nn, [0, 1, 0]) if abs(nn[1]) < 0.9 else [1, 0, 0]);
        side = side * np.sign(side[0] * sx + 1e-9)
        pair = []
        for q in (-1, 1):
            c = surf.nearest(p + side * q * 0.0125)
            ring = gm.ring_part(c[0], c[1], 0.0034, 0.0011, 5, 'eyelet', gm.TAG_DETAIL, k=3); ring.W[:] = gm.limit2(c[2][None]); parts.append(ring); pair.append(c[0] + c[1] * 0.0018)
        E.append(pair)
    for k in range(len(E) - 1):
        for a, b in ((E[k][0], E[k + 1][1]), (E[k][1], E[k + 1][0])):
            mid = (a + b) / 2; c = surf.nearest(mid); top = c[0] + c[1] * 0.0042
            parts.append(gm.tube([a, (a + top) / 2 + c[1] * 0.0008, top, (b + top) / 2 + c[1] * 0.0008, b], 0.0017, 4, 'lace', gm.TAG_DETAIL, surf))
    a, b = E[0]; c = surf.nearest((a + b) / 2); parts.append(gm.tube([a, c[0] + c[1] * 0.0035, b], 0.0017, 4, 'lace', gm.TAG_DETAIL, surf))
    # the bow: two loops and two ends over the top pair
    a, b = E[-1]; c = surf.nearest((a + b) / 2); kn = c[0] + c[1] * 0.006; nn = c[1]; side = unit(b - a)
    for q in (-1, 1):
        lp = [kn, kn + side * q * 0.018 + nn * 0.006 + np.array([0, 0.008, 0]), kn + side * q * 0.03 + nn * 0.004 - np.array([0, 0.004, 0]), kn + side * q * 0.012 + nn * 0.004 - np.array([0, 0.008, 0]), kn]
        parts.append(gm.tube(kit_curve(lp), 0.0017, 4, 'lace', gm.TAG_DETAIL, surf))
        parts.append(gm.tube(kit_curve([kn, kn + side * q * 0.008 + nn * 0.003 - np.array([0, 0.02, 0]), kn + side * q * 0.012 + nn * 0.002 - np.array([0, 0.05, 0])]), 0.0017, 4, 'lace', gm.TAG_DETAIL, surf))
    # pull loop at the back of the shaft
    p, nn, w = surf.nearest(np.array([lx, 0.29, 0.08]))
    parts.append(gm.strap_path(surf, [p - np.array([0, 0.03, 0]), p, p + np.array([0, 0.022, 0.006])], 0.016, 0.0028, 'padding', gm.TAG_MID))
    return parts

def kit_curve(pts, n=2): return [np.array(q[:]) for q in kit.bezier_path([Vector(p) for p in pts], n)]

# ================================================================== gloves
def glove(s):
    sx = SX[s]; co, tris, W = gm.load_part('hand' + s)
    M = Mesh(co, tris, W, 'glove'); hb = gm.Body({'fit': co, 'faces': tris, 'W': W})
    M.src = np.arange(M.n); e = np.full(M.n, 0.0021) + 0.0009 * sm((co[:, 1] - 0.82) / 0.05)
    gm.dress(M, hb, e, iters=3, kmin=0.9)
    ob = gm.to_object(M, 'glove' + s, {'glove': mats_stub('glove')}); lo = gm.lod_from(ob, 'glove' + s + '_d', 1000); kit.remove(ob)
    G = gm.from_object(lo, 'glove'); kit.remove(lo)
    N = gm.mesh_normals(G)
    for fi, f in enumerate(G.faces):
        c = G.co[f].mean(0); nn = N[f].mean(0)
        G.mat[fi] = 'palm' if (nn @ np.array([-sx, 0, 0]) > 0.25 or c[1] < 0.705) else 'glove'
    G.A['seam'] = np.full(G.n, 1.0); G.A['along'] = np.zeros(G.n); G.cuv = [[(0.0, 0.0)] * len(f) for f in G.faces]
    surf = gm.Surf(G); ax = lambda y: (np.array([sx * 0.198, y, -0.002]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
    cuff = gm.band(surf, ax, [0.862, 0.881, 0.9], 16, 0.0018, 0.0022, 'elastic')
    s2 = gm.Surf(gm.merge([G, cuff]))
    tab = gm.strap_path(s2, [np.array([sx * 0.24, 0.881, 0.03]), np.array([sx * 0.245, 0.881, -0.005]), np.array([sx * 0.235, 0.881, -0.035])], 0.019, 0.0024, 'elastic', gm.TAG_MID)
    pad = gm.panel(surf, np.array([sx * 0.25, 0.766, -0.004]), np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), 0.07, 0.027, 0.0034, r=0.01, D=np.array([-sx, 0, 0]), mat='pad', tag=gm.TAG_MID, rigid=True, step=0.012, near=(0.002,))
    pad.set_weights({'hand' + s: 1.0})
    return [G, cuff, tab, pad]

# ================================================================== the blouse's parts
def blouse_parts(bl, lb, B):
    surf = gm.Surf(bl); out = []
    env = neck_env(); hco, htr, hW = gm.load_part('head0'); hk = (hco[:, 1] > 1.44) & (hco[:, 1] < 1.62); hp = hco[hk]; hw_ = hW[hk]
    kd = KDTree(len(hp))
    for i, p in enumerate(hp): kd.insert(Vector(p), i)
    kd.balance()
    hw = lambda p: hw_[kd.find(Vector(p))[1]]
    out.append(collar(bl, surf, env, lb['neck'], hw))
    # placket: concealed buttons under a strip 36 mm wide, edge-stitched, from the waist to the collar
    pk = gm.panel(surf, np.array([-0.003, 1.27, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.036, 0.418, 0.0017, r=0.004, D=np.array([0, 0, 1.0]), mat='cloth', tag=0, cuv_off=(0.21, 0.4), step=0.03, near=(0.0022, 0.0075))
    out.append(pk)
    # chest pockets (slanted), flaps with a button, tapes above
    pockets = []
    for s in 'LR':
        sx = SX[s]; a = -sx * 0.16; U = np.array([math.cos(a), math.sin(a), 0]); V = np.array([-math.sin(a), math.cos(a), 0])
        C = np.array([sx * 0.088, 1.295, -0.3])
        pockets.append(gm.panel(surf, C, U, V, 0.112, 0.138, 0.0021, r=0.004, rb=0.013, bulge=0.003, D=np.array([0, 0, 1.0]), mat='cloth', tag=gm.TAG_MID, cuv_off=(0.3 * sx, 0.1), step=0.022))
    # upper-sleeve pockets
    for s in 'LR':
        sx = SX[s]; C = np.array([sx * 0.27, 1.287, -0.006])
        pockets.append(gm.panel(surf, C, np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), 0.084, 0.118, 0.0021, r=0.004, rb=0.01, bulge=0.0025, D=np.array([-sx, 0, 0]), mat='cloth', tag=gm.TAG_MID, cuv_off=(0.5, 0.2 * sx), step=0.022))
    out += pockets
    s2 = gm.Surf(gm.merge([bl] + pockets)); flaps = []
    over = lambda L, b0, w: (lambda a, b: L * (1 - float(sm((b - b0) / w))))  # a flap lies on its pocket, then down to the cloth above it
    for s in 'LR':
        sx = SX[s]; a = -sx * 0.16; U = np.array([math.cos(a), math.sin(a), 0]); V = np.array([-math.sin(a), math.cos(a), 0]); C = np.array([sx * 0.088, 1.295, -0.3]) + V * 0.058
        fl = [(-0.059, 0.022), (0.059, 0.022), (0.059, -0.012), (0.047, -0.025), (-0.047, -0.025), (-0.059, -0.012)]
        flaps.append(gm.panel(surf, C, U, V, 0.118, 0.047, 0.0026, r=0.003, rb=0.013, D=np.array([0, 0, 1.0]), mat='cloth', tag=gm.TAG_MID, cuv_off=(0.11 * sx, 0.7), step=0.022, lift=over(0.0048, 0.004, 0.014), th=0.0026))
        tape = gm.panel(surf, np.array([sx * 0.088, 1.405, -0.3]), U, V, 0.108, 0.024, 0.0012, r=0.002, D=np.array([0, 0, 1.0]), mat='tape', tag=gm.TAG_MID, step=0.016, near=(0.0015, 0.0045))
        out.append(tape)
        C2 = np.array([sx * 0.27, 1.287 + 0.045, -0.006])
        flaps.append(gm.panel(surf, C2, np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), 0.088, 0.036, 0.0026, r=0.003, rb=0.009, D=np.array([-sx, 0, 0]), mat='cloth', tag=gm.TAG_MID, cuv_off=(0.6, 0.3 * sx), step=0.022, lift=over(0.0044, 0.006, 0.012), th=0.0026))
        out.append(gm.panel(s2, np.array([sx * 0.27, 1.268, -0.006]), np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), 0.05, 0.058, 0.0012, r=0.006, D=np.array([-sx, 0, 0]), mat='patch', tag=gm.TAG_MID, step=0.008, near=(0.0015, 0.005), cuv_off=(0.0, 0.0)))
    out += flaps
    s3 = gm.Surf(gm.merge([bl] + pockets + flaps))
    for s in 'LR':
        sx = SX[s]; a = -sx * 0.16; V = np.array([-math.sin(a), math.cos(a), 0]); p = np.array([sx * 0.088, 1.295, -0.3]) + V * 0.039
        out.append(gm.button(s3, p, np.array([0, 0, 1.0])))
    # cuffs: a band at each wrist with an adjusting tab and button at the back
    for s in 'LR':
        sx = SX[s]; ax = lambda y, sx=sx: (np.array([sx * 0.198, y, 0.0]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
        sleeve = gm.Surf(gm.subset(bl, lambda i, sx=sx: (bl.A['arm'][bl.faces[i]] > 0.5).all() and (bl.co[bl.faces[i]][:, 0] * sx > 0.1).all()))  # (not the hip beside it)
        cf = gm.band(sleeve, ax, [0.887, 0.917, 0.946], 18, 0.0026, 0.0024, 'cloth', a0=0.3)
        cf.cuv = [[(u + 0.7, v + 0.1) for u, v in c] for c in cf.cuv]; out.append(cf)
        s4 = gm.Surf(cf); tp = [np.array([sx * 0.198 + sx * 0.045 * math.cos(t), 0.915, 0.045 * math.sin(t)]) for t in np.linspace(0.6, 1.55, 6)]
        tb = gm.strap_path(s4, tp, 0.022, 0.0024, 'cloth', gm.TAG_MID); tb.cuv = [[(u + 0.9, 0.2) for u, v in c] for c in tb.cuv]; out.append(tb)
        out.append(gm.button(gm.Surf(gm.merge([cf, tb])), tp[-1] + np.array([0, 0, 0.0]) - np.array([sx * 0.002, 0, 0.004]), -unit(tp[-1] - np.array([sx * 0.198, 0.915, 0.0]))))
    return out

# ================================================================== the trousers' parts
def trouser_parts(tr, lt, B):
    surf = gm.Surf(tr); out = []
    wax = lambda y: (np.array([0, y, -0.03]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]))
    wb = gm.band(surf, wax, [1.026, 1.048, 1.071], 44, 0.0021, 0.0026, 'cloth', a0=0.0); wb.cuv = [[(u + 0.15, v + 0.6) for u, v in c] for c in wb.cuv]; out.append(wb)
    s2 = gm.Surf(gm.merge([tr, wb]))
    for a in (0.62, 1.52, 2.62, -0.62, -1.52, -2.62):
        d = np.array([math.sin(a), 0, -math.cos(a)]); pts = []
        for yy in (1.018, 1.047, 1.076):
            h = s2.hit(np.array([0, yy, -0.03]) + d * 0.4, -d); pts.append(h[0] if h else np.array([0, yy, -0.03]) + d * 0.15)
        lp = gm.strap_path(s2, pts, 0.0115, 0.0024, 'cloth', gm.TAG_MID); lp.cuv = [[(u + a, 0.3) for u, v in c] for c in lp.cuv]; out.append(lp)
    belt = gm.band(surf, wax, [1.0305, 1.0485, 1.0665], 48, 0.0074, 0.0034, 'web', a0=0.0); out.append(belt)
    s3 = gm.Surf(belt)
    bk = gm.panel(s3, np.array([0.004, 1.0485, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.054, 0.05, 0.0048, r=0.007, D=np.array([0, 0, 1.0]), mat='metal', tag=0, rigid=True, step=0.012, near=(0.0012, 0.004), edge=0.7)
    bk.set_weights({'hips': 1.0}); out.append(bk)
    s4 = gm.Surf(bk)
    bar = gm.panel(s4, np.array([0.004, 1.0485, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.04, 0.012, 0.0022, r=0.004, D=np.array([0, 0, 1.0]), mat='metal', tag=gm.TAG_MID, rigid=True, step=0.01, near=(0.001,))
    bar.set_weights({'hips': 1.0}); out.append(bar)
    tail = []
    for a in np.linspace(-0.2, -0.62, 6):
        d = np.array([math.sin(a), 0, -math.cos(a)]); h = s3.hit(np.array([0, 1.0485, -0.03]) + d * 0.4, -d); tail.append(h[0])
    out.append(gm.strap_path(s3, tail, 0.037, 0.0032, 'web', gm.TAG_MID))
    # fly and the back and cargo pockets
    out.append(gm.panel(surf, np.array([0.012, 0.95, -0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.036, 0.15, 0.0013, r=0.003, rb=0.016, D=np.array([0, 0, 1.0]), mat='cloth', tag=0, cuv_off=(0.33, 0.05), step=0.02))
    pk = []
    for s in 'LR':
        sx = SX[s]
        pk.append(gm.panel(surf, np.array([sx * 0.082, 0.925, 0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.122, 0.13, 0.0021, r=0.004, rb=0.012, bulge=0.002, D=np.array([0, 0, -1.0]), mat='cloth', tag=gm.TAG_MID, cuv_off=(0.2, 0.3 * sx), step=0.022))
        D = np.array([-sx * math.cos(0.32), 0, math.sin(0.32)]); U = unit(np.cross([0, 1.0, 0], D)); C = np.array([sx * 0.092, 0.70, -0.005]) - D * 0.15
        pk.append(gm.panel(surf, C, U, np.array([0, 1.0, 0]), 0.16, 0.19, 0.0024, r=0.004, rb=0.016, bulge=0.0105, D=D, mat='cloth', tag=gm.TAG_MID, cuv_off=(0.45, 0.6 * sx), step=0.024))
    out += pk; fl = []; btn = []
    over = lambda L, b0, w: (lambda a, b: L * (1 - float(sm((b - b0) / w))))
    cargo = lambda a, b: 0.001 + 0.0024 * (1 - float(sm((b - 0.004) / 0.01))) + 0.0095 * float(sm((0.003 - b) / 0.03))
    for s in 'LR':
        sx = SX[s]
        fl.append(gm.panel(surf, np.array([sx * 0.082, 0.979, 0.3]), np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), 0.13, 0.042, 0.0026, r=0.003, rb=0.013, D=np.array([0, 0, -1.0]), mat='cloth', tag=gm.TAG_MID, cuv_off=(0.7, 0.2 * sx), step=0.022, lift=over(0.0044, 0.004, 0.012), th=0.0026))
        D = np.array([-sx * math.cos(0.32), 0, math.sin(0.32)]); U = unit(np.cross([0, 1.0, 0], D)); C = np.array([sx * 0.092, 0.70, -0.005]) - D * 0.15 + np.array([0, 0.092, 0])
        fl.append(gm.panel(surf, C, U, np.array([0, 1.0, 0]), 0.168, 0.056, 0.0028, r=0.003, rb=0.015, D=D, mat='cloth', tag=gm.TAG_MID, cuv_off=(0.9, 0.4 * sx), step=0.026, lift=cargo, th=0.0028))
        btn.append((np.array([sx * 0.082, 0.965, 0.3]), np.array([0, 0, -1.0])))
        for q in (-1, 1): btn.append((C + U * 0.045 * q - np.array([0, 0.018, 0]), D))
    out += fl; s6 = gm.Surf(gm.merge([tr] + pk + fl))
    for p, d in btn: out.append(gm.button(s6, p, d))
    return out

# ================================================================== materials
def cloth_mat(n):
    """The camouflage cloth's shading (neutral 0.8: the game multiplies the camouflage by colour / 0.8): folds, seams with
    flat-felled overlaps, double stitch rows, puckering, occlusion, wear and grime."""
    o = n.coord('Object'); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along')
    fh = gm.attr_node(n, 'fh'); fv = gm.attr_node(n, 'fv'); fd = gm.attr_node(n, 'fd'); wear = gm.attr_node(n, 'wear')
    rid = lambda x: n.math('POWER', n.math('SUBTRACT', 1.0, n.math('ABSOLUTE', n.math('SUBTRACT', n.math('MULTIPLY', x, 2.0), 1.0))), 2.2)
    warp = n.noise(14, 2, 0.5)
    hz = rid(n.noise(1.0, 3, 0.55, n.vmath('ADD', n.vmath('MULTIPLY', o, (11.0, 11.0, 58.0)), n.vmath('MULTIPLY', (warp, warp, warp) if False else o, (0.0, 0.0, 0.0)))))
    vt = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (55.0, 55.0, 9.0))))
    dg = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (30.0, 30.0, 30.0)), distortion=0.6))
    gen = rid(n.noise(1.0, 3, 0.55, n.vmath('MULTIPLY', o, (18.0, 18.0, 30.0)), distortion=0.4))
    fold = n.math('ADD', n.math('ADD', n.math('MULTIPLY', fh, hz), n.math('MULTIPLY', fv, vt)), n.math('ADD', n.math('MULTIPLY', fd, dg), n.math('MULTIPLY', gen, 0.35)))
    ab = n.math('ABSOLUTE', seam)
    groove = gm.smoothstep(n, ab, 0.0022, 0.0)
    felled = n.math('MULTIPLY', gm.smoothstep(n, seam, 0.0, 0.0016), gm.smoothstep(n, seam, 0.0125, 0.0105))
    d1 = n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0032)); d2 = n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0094))
    line = gm.smoothstep(n, n.math('MINIMUM', d1, d2), 0.0009, 0.0003)
    dash = gm.smoothstep(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0034)), -0.35, 0.45)
    stitch = n.math('MULTIPLY', line, dash)
    puck = n.math('MULTIPLY', n.math('SINE', n.math('ADD', n.math('MULTIPLY', al, 2 * PI / 0.017), n.math('MULTIPLY', n.noise(60, 2, 0.5), 5.0))), gm.smoothstep(n, ab, 0.009, 0.0))
    h = n.math('ADD', n.math('MULTIPLY', fold, 1.0), n.math('ADD', n.math('SUBTRACT', n.math('MULTIPLY', felled, 0.3), n.math('MULTIPLY', groove, 0.6)), n.math('ADD', n.math('MULTIPLY', stitch, 0.35), n.math('MULTIPLY', puck, 0.16))))
    ao = n.ao(0.03, False, 16)
    c = n.math('MULTIPLY', 0.8, n.math('ADD', 0.45, n.math('MULTIPLY', ao, 0.55)))
    c = n.math('MULTIPLY', c, n.math('SUBTRACT', 1.0, n.math('ADD', n.math('MULTIPLY', groove, 0.3), n.math('MULTIPLY', stitch, 0.32))))
    c = n.math('MULTIPLY', c, n.math('ADD', 0.84, n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', fold, 0.3), n.math('MULTIPLY', felled, 0.08)), 1.0)))
    c = n.math('MULTIPLY', c, n.math('ADD', 1.0, n.math('MULTIPLY', n.math('MULTIPLY', wear, n.noise(40, 4, 0.6)), 0.25)))
    zz = n.sep(o)['Z']; dirt = n.math('MULTIPLY', gm.smoothstep(n, zz, 0.45, 0.30), n.ramp(n.noise(18, 4, 0.6), 0.0, 1.0, 0.3, 0.75))
    c = n.math('MULTIPLY', c, n.math('SUBTRACT', 1.0, n.math('MULTIPLY', dirt, 0.2)))
    c = n.math('MINIMUM', c, 1.0)
    rough = n.math('ADD', 0.88, n.math('SUBTRACT', n.math('MULTIPLY', n.noise(30, 3), 0.06), n.math('MULTIPLY', wear, 0.06)))
    return dict(color=n.mix(c, (0, 0, 0), (1, 1, 1)), rough=rough, metal=0.0, normal=n.bump(h, 1.0, 0.003))

def nat_col(n, a, e): return n.mix(kit.nation_value(n), kit.srgb(a), kit.srgb(e))

def mats():
    M = {}
    M['cloth'] = kit.material('cloth', cloth_mat)
    def tape(n):
        seam = gm.attr_node(n, 'seam'); f = n.noise(900, 2, 0.5)
        edge = gm.smoothstep(n, seam, 0.0022, 0.0006); rib = n.math('SINE', n.math('MULTIPLY', n.sep(n.coord('Object'))['Z'], 3400.0))
        col = n.mix(edge, nat_col(n, 0x283548, 0x232c25), (0.012, 0.012, 0.012)); col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8)), 0.5), col, (0, 0, 0))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', edge, 0.8)), 0.6, 0.0006))
    M['tape'] = kit.material('tape', tape)
    def patch(n):  # a fictional unit patch: field in the nation's colour, a pale bar and a gold ring, a merrowed border
        uv = n.sep(n.uvmap('camo')); a = n.math('MULTIPLY', uv['X'], TILE); b = n.math('MULTIPLY', uv['Y'], TILE); seam = gm.attr_node(n, 'seam')
        edge = gm.smoothstep(n, seam, 0.0024, 0.0008); r = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', a, a), n.math('MULTIPLY', b, b)))
        ring = gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', r, 0.012)), 0.0026, 0.0014); bar = gm.smoothstep(n, n.math('ABSOLUTE', b), 0.0045, 0.0035)
        col = nat_col(n, 0x2f4f86, 0x7a2a1c); col = n.mix(bar, col, (0.62, 0.62, 0.58)); col = n.mix(ring, col, (0.55, 0.42, 0.14)); col = n.mix(edge, col, (0.02, 0.02, 0.022))
        thread = n.math('SINE', n.math('MULTIPLY', n.math('ADD', a, b), 5200.0))
        return dict(color=col, rough=0.8, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', thread, 0.2), n.math('ADD', n.math('MULTIPLY', edge, 0.9), n.math('MULTIPLY', ring, 0.4))), 0.6, 0.0005))
    M['patch'] = kit.material('patch', patch)
    def web(n):  # nylon webbing: ribs across the width, edge stitching
        o = n.coord('Object'); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2900.0)); seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along')
        st = n.math('MULTIPLY', gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0028)), 0.0006, 0.0002), gm.smoothstep(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.004)), -0.3, 0.4))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 8)); base = nat_col(n, 0x3a4148, 0x252a27)
        col = n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.05), base, (0, 0, 0)); col = n.mix(st, col, (0.05, 0.05, 0.05)); col = n.mix(n.math('MULTIPLY', dirt, 0.5), col, (0.004, 0.004, 0.004))
        return dict(color=col, rough=0.82, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', st, 0.5)), 0.5, 0.0005))
    M['web'] = kit.material('web', web)
    def metal(n):  # the buckle: dark anodised alloy, bright where rubbed
        edge = n.ramp(n.ao(0.002, True, 8), 1.0, 0.0, 0.3, 0.85); f = n.noise(300, 3)
        col = n.mix(edge, n.mix(f, (0.05, 0.05, 0.052), (0.075, 0.075, 0.078)), (0.45, 0.45, 0.46))
        return dict(color=col, rough=n.math('ADD', 0.34, n.math('MULTIPLY', f, 0.15)), metal=0.9, normal=n.bump(n.noise(1500, 1, 0.3), 0.1, 0.0002))
    M['metal'] = kit.material('metal', metal)
    def button(n):
        f = n.noise(400, 2); dirt = n.math('SUBTRACT', 1.0, n.ao(0.004, False, 8))
        col = n.mix(n.math('MULTIPLY', dirt, 0.6), n.mix(f, (0.03, 0.031, 0.028), (0.045, 0.046, 0.042)), (0.01, 0.01, 0.01))
        return dict(color=col, rough=0.48, metal=0.0, normal=None)
    M['button'] = kit.material('button', button)
    def leather(n):  # boot leather: black, fine grain, creases at the flex, scuffed toe, stitch rows
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); fh = gm.attr_node(n, 'fh'); o = n.coord('Object')
        grain = n.voronoi(1900); crease = n.math('MULTIPLY', fh, n.math('POWER', n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', n.sep(o)['Y'], 520.0))), 6.0))
        st = n.math('MULTIPLY', gm.smoothstep(n, n.math('MINIMUM', n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0025)), n.math('ABSOLUTE', n.math('SUBTRACT', seam, 0.0055))), 0.0006, 0.0002), gm.smoothstep(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0038)), -0.3, 0.45))
        groove = gm.smoothstep(n, n.math('ABSOLUTE', seam), 0.0012, 0.0)
        scuff = n.math('MULTIPLY', n.ramp(n.noise(30, 4, 0.6), 0.0, 1.0, 0.55, 0.7), n.ramp(n.ao(0.004, True, 8), 1.0, 0.0, 0.4, 0.9))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 8))
        col = n.mix(n.math('MULTIPLY', n.noise(80, 3), 0.5), (0.014, 0.013, 0.012), (0.022, 0.02, 0.018)); col = n.mix(scuff, col, (0.07, 0.065, 0.06))
        col = n.mix(st, col, (0.035, 0.033, 0.03)); col = n.mix(n.math('MULTIPLY', dirt, 0.7), col, (0.03, 0.026, 0.02))
        rough = n.math('ADD', 0.42, n.math('ADD', n.math('MULTIPLY', grain, 0.12), n.math('MULTIPLY', scuff, 0.25)))
        h = n.math('ADD', n.math('MULTIPLY', grain, 0.25), n.math('SUBTRACT', n.math('ADD', n.math('MULTIPLY', st, 0.4), n.math('MULTIPLY', crease, 0.6)), n.math('MULTIPLY', groove, 0.5)))
        return dict(color=col, rough=rough, metal=0.0, normal=n.bump(h, 0.6, 0.0007))
    M['leather'] = kit.material('leather', leather)
    def nylon(n):  # the boot's shaft: cordura weave, stitched panels
        seam = gm.attr_node(n, 'seam'); al = gm.attr_node(n, 'along'); o = n.coord('Object')
        w = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2600.0)), n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.sep(o)['X'], n.sep(o)['Y']), 2600.0))), 0.25)
        st = n.math('MULTIPLY', gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', n.math('ABSOLUTE', seam), 0.003)), 0.0006, 0.0002), gm.smoothstep(n, n.math('SINE', n.math('MULTIPLY', al, 2 * PI / 0.0038)), -0.3, 0.45))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.015, False, 8))
        col = n.mix(n.math('MULTIPLY', n.noise(60, 3), 0.6), (0.017, 0.017, 0.016), (0.026, 0.025, 0.023)); col = n.mix(st, col, (0.04, 0.04, 0.038)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.03, 0.027, 0.022))
        return dict(color=col, rough=0.8, metal=0.0, normal=n.bump(n.math('ADD', w, n.math('MULTIPLY', st, 0.5)), 0.5, 0.0005))
    M['nylon'] = kit.material('nylon', nylon)
    def padding(n):
        f = n.noise(500, 3); return dict(color=n.mix(f, (0.016, 0.016, 0.017), (0.024, 0.024, 0.025)), rough=0.75, metal=0.0, normal=n.bump(n.voronoi(700), 0.3, 0.0005))
    M['padding'] = kit.material('padding', padding)
    def rubber(n):  # lug sole: blocks on the bottom, grooves round the side, a midsole line
        o = n.coord('Object'); zz = n.sep(o)['Z']; bot = gm.smoothstep(n, zz, 0.006, 0.002)
        lug = n.ramp(n.voronoi(70, None, 'F1', 'Distance'), 0.0, 1.0, 0.18, 0.28)
        side = n.ramp(n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.sep(o)['X'], n.sep(o)['Y']), 160.0))), 0.0, 1.0, 0.75, 0.95)
        sidez = n.math('MULTIPLY', side, gm.smoothstep(n, zz, 0.016, 0.012))
        mid = gm.smoothstep(n, n.math('ABSOLUTE', n.math('SUBTRACT', zz, 0.0185)), 0.0011, 0.0004)
        dust = n.math('SUBTRACT', 1.0, n.ao(0.01, False, 8))
        col = n.mix(n.math('MULTIPLY', n.noise(200, 3), 0.5), (0.012, 0.012, 0.012), (0.02, 0.02, 0.019)); col = n.mix(n.math('MULTIPLY', dust, 0.7), col, (0.06, 0.055, 0.05)); col = n.mix(mid, col, (0.03, 0.03, 0.03))
        h = n.math('ADD', n.math('MULTIPLY', n.math('MULTIPLY', lug, bot), -1.0), n.math('SUBTRACT', n.math('MULTIPLY', sidez, -0.6), n.math('MULTIPLY', mid, 0.4)))
        return dict(color=col, rough=0.86, metal=0.0, normal=n.bump(h, 1.0, 0.0015))
    M['rubber'] = kit.material('rubber', rubber)
    def lace(n):
        o = n.coord('Object'); t = n.math('SINE', n.math('MULTIPLY', n.math('ADD', n.math('ADD', n.sep(o)['X'], n.sep(o)['Y']), n.sep(o)['Z']), 1900.0))
        return dict(color=n.mix(n.math('MULTIPLY', n.math('ADD', t, 1.0), 0.5), (0.016, 0.016, 0.015), (0.03, 0.03, 0.028)), rough=0.8, metal=0.0, normal=n.bump(t, 0.4, 0.0004))
    M['lace'] = kit.material('lace', lace)
    def eyelet(n):
        edge = n.ramp(n.ao(0.0015, True, 6), 1.0, 0.0, 0.3, 0.8)
        return dict(color=n.mix(edge, (0.03, 0.03, 0.031), (0.2, 0.2, 0.2)), rough=0.35, metal=0.85, normal=None)
    M['eyelet'] = kit.material('eyelet', eyelet)
    def glove_m(n):  # the back of the glove: stretch knit in the nation's colour
        o = n.coord('Object'); k = n.math('MULTIPLY', n.math('ADD', n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 3800.0)), n.math('SINE', n.math('MULTIPLY', n.sep(o)['Y'], 3800.0))), 0.25)
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 8)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), nat_col(n, 0x4f5761, 0x434839), (0.02, 0.02, 0.02))
        return dict(color=col, rough=0.82, metal=0.0, normal=n.bump(n.math('ADD', k, n.math('MULTIPLY', n.noise(300, 3), 0.4)), 0.5, 0.0005))
    M['glove'] = kit.material('glove', glove_m)
    def palm(n):  # synthetic suede palm and fingertips
        f = n.noise(1200, 4, 0.7); dirt = n.math('SUBTRACT', 1.0, n.ao(0.006, False, 8))
        col = n.mix(n.math('MULTIPLY', f, 0.4), (0.05, 0.047, 0.042), (0.07, 0.066, 0.058)); col = n.mix(n.math('MULTIPLY', dirt, 0.7), col, (0.02, 0.019, 0.017))
        return dict(color=col, rough=0.9, metal=0.0, normal=n.bump(f, 0.4, 0.0004))
    M['palm'] = kit.material('palm', palm)
    def pad(n):
        f = n.noise(600, 3); rib = n.math('SINE', n.math('MULTIPLY', n.sep(n.coord('Object'))['Y'], 1400.0))
        return dict(color=n.mix(f, (0.02, 0.021, 0.022), (0.03, 0.031, 0.032)), rough=0.6, metal=0.0, normal=n.bump(n.math('ADD', n.math('MULTIPLY', rib, 0.3), n.math('MULTIPLY', f, 0.3)), 0.5, 0.0006))
    M['pad'] = kit.material('pad', pad)
    def elastic(n):
        o = n.coord('Object'); rib = n.math('SINE', n.math('MULTIPLY', n.sep(o)['Z'], 2400.0))
        return dict(color=n.mix(n.math('MULTIPLY', n.math('ADD', rib, 1.0), 0.5), (0.015, 0.015, 0.016), (0.024, 0.024, 0.025)), rough=0.78, metal=0.0, normal=n.bump(rib, 0.4, 0.0005))
    M['elastic'] = kit.material('elastic', elastic)
    return M

# ================================================================== build
def downsample(a):
    h, w = a.shape[:2]; return a.reshape(h // 2, 2, w // 2, 2, *a.shape[2:]).mean((1, 3))

def main():
    log('fitting the body (MPFB)')
    H = kit.fitted_body(0); B = gm.Body(H)
    kit.reset()
    M = mats()
    bl, tr, lb, lt = base_cloth(B)
    tuck = [i for i, f in enumerate(bl.faces) if (bl.co[f][:, 1] < 1.058).all() and (bl.A['arm'][f] < 0.5).all()]  # the torso only, not the forearms
    for i in tuck: bl.tag[i] |= gm.TAG_HIDDEN
    for i, f in enumerate(tr.faces):
        if (tr.co[f][:, 1] < 0.292).all(): tr.tag[i] |= gm.TAG_HIDDEN
    parts = [bl, tr] + blouse_parts(bl, lb, B) + trouser_parts(tr, lt, B)
    for s in 'LR': parts += boot(B, s) + glove(s)
    cnt = {}
    for p in parts:
        for f, m in zip(p.faces, p.mat): cnt[m] = cnt.get(m, 0) + len(f) - 2
    log('triangles by material:', sorted(cnt.items(), key=lambda kv: -kv[1]))
    for p in parts:  # faces never seen (the blouse tucked under the waistband, the trousers inside the boots) are left out
        keep = [i for i, t in enumerate(p.tag) if not (t & gm.TAG_HIDDEN)]
        p.faces = [p.faces[i] for i in keep]; p.mat = [p.mat[i] for i in keep]; p.tag = [p.tag[i] for i in keep]; p.cuv = [p.cuv[i] for i in keep]
    U = gm.merge(parts)
    for i in range(len(U.faces)):
        if U.cuv[i] is None: U.cuv[i] = [(0.0, 0.0)] * len(U.faces[i])
    lo = gm.to_object(U, NAME + '_lod0', M)
    log('lod0: %d triangles, %d vertices' % (kit.tris(lo), len(lo.data.vertices)))
    if PROBE:
        skin = bpy.data.materials.new('skin'); skin.diffuse_color = (0.8, 0.6, 0.5, 1)
        bo = kit.body_object(H, 'body', skin); bo.hide_render = True
        quick([lo], PREVIEW, 'probe', QV + [('boot', (0.35, 0.25, -0.45), (0.092, 0.12, -0.05), 45), ('glove', (0.62, 0.8, -0.12), (0.198, 0.79, 0), 45), ('cargo', (0.7, 0.75, -0.5), (0.1, 0.72, 0), 40), ('sleeve', (0.75, 1.3, -0.3), (0.2, 1.28, 0), 40), ('backp', (0.4, 1.0, 0.9), (0.0, 0.95, 0.1), 40), ('collar', (-0.25, 1.6, -0.45), (0, 1.5, -0.02), 45), ('belt', (0.3, 1.1, -0.5), (0.05, 0.98, -0.05), 40)])
        return
    kit.unwrap(lo, angle=55, margin=0.0025, density={'cloth': 1.0, 'leather': 1.5, 'nylon': 1.3, 'rubber': 1.0, 'glove': 1.4, 'palm': 1.4, 'tape': 1.5, 'patch': 2.2, 'web': 1.4, 'metal': 1.6, 'button': 1.0, 'lace': 0.8, 'eyelet': 0.6, 'padding': 1.0, 'pad': 1.2, 'elastic': 1.2})
    os.makedirs(WORK, exist_ok=True)
    brig = kit.armature('rig_bake'); bp = gm.bake_pose(lo, brig)  # baked with the arms out and the legs apart
    maps = kit.bake(lo, TEX, samples_ao=64, colorways={'extro': lambda: kit.set_nation('extro')})
    lo.modifiers.remove(bp); kit.remove(brig)
    for k in list(maps):
        maps[k] = downsample(maps[k])  # baked at 2048 for clean edges, shipped at 1024
    n_ = maps['normal'] * 2 - 1; n_ /= np.maximum(1e-6, np.linalg.norm(n_, axis=-1, keepdims=True)); maps['normal'] = n_ * 0.5 + 0.5
    gm.denoise(maps)
    files = kit.write_maps(maps, WORK, NAME)
    kit.write_colorways(maps, NAME, ('extro',), quality=78)
    mat = kit.gltf_material(NAME, files); cm = mat.copy(); cm.name = NAME + '_camo'
    names = [s.material.name for s in lo.material_slots]; idx = [0] * len(lo.data.polygons); lo.data.polygons.foreach_get('material_index', idx)
    lo.data.materials.clear(); lo.data.materials.append(mat); lo.data.materials.append(cm)
    lo.data.polygons.foreach_set('material_index', [1 if names[i] == 'cloth' else 0 for i in idx])
    l1 = gm.lod_from(lo, NAME + '_lod1', 6000, drop=gm.TAG_DETAIL | gm.TAG_HIDDEN)
    l2 = gm.lod_from(lo, NAME + '_lod2', 1500, drop=gm.TAG_DETAIL | gm.TAG_MID | gm.TAG_HIDDEN)
    lods = [lo, l1, l2]
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in lods: kit.remove(o)
    rig = kit.armature('rig')
    for o in lods:
        gm.camo_first(o)
        for a in [a.name for a in o.data.attributes if a.name in ('seam', 'along', 'fh', 'fv', 'fd', 'wear', 'ease', 'arm', 'detail', 'mid', 'hidden')]: o.data.attributes.remove(o.data.attributes[a])
        o.parent = rig; o.matrix_parent_inverse = Matrix.Identity(4); m = o.modifiers.new('rig', 'ARMATURE'); m.object = rig
        log('%s: %d triangles' % (o.name, kit.tris(o)))
    kit.export_glb(OUT, lods, rig, webp_quality=76, keep_uv=('UVMap', 'camo'), texcoord_q=13)
    J = kit.read_glb_json(OUT); log('glb meshes:', [m['name'] for m in J['meshes']], 'materials:', [m['name'] for m in J.get('materials', [])], 'attributes:', list(J['meshes'][0]['primitives'][0]['attributes']))

if __name__ == '__main__': main()  # (heavy_suit.py imports the pieces it shares)
