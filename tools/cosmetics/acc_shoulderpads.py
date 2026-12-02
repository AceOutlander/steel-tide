# The Shoulder Pads accessory (arms and legs slot): a pair of articulated shoulder guards. Each is a hard moulded cap
# with a raised rib over a padded nylon backing on the point of the shoulder, its lower lip flared over a second,
# smaller plate on the outside of the upper arm (the two overlap like lames, so the arm can lift), an elastic strap with
# a buckle round the upper arm and a webbing strap from the cap toward the collar. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_shoulderpads.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_shoulderpads.glb (meshes _lod0 / _lod1 / _lod2, one baked material) and
# acc_shoulderpads_extro.webp (the padding and straps in Extro's colours). Each guard is skinned to its upper arm (as
# the code-built ones were); the collar strap blends to the chest. Shaped over the Fleet fatigues' shoulders, which the
# script measures from the uniform file (acckit.body_tree); the game moves each side out for the other uniforms
# (js/units/v2/gear.js 'acc.shoulderpads' `spread` and `out`, human.js addAcc).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_shoulderpads'
PI = math.pi; RAD = math.radians
C0 = (0.196, 1.445, 0.004)                           # the middle of the right shoulder (the cap's rays meet here)
US = np.linspace(RAD(-45), RAD(125), 35); VS = np.linspace(RAD(-80), RAD(80), 33)
YS = np.linspace(1.28, 1.46, 10); TS = np.linspace(RAD(-95), RAD(95), 39)
T = {}

def blur(R, n=2):
    P = np.pad(R, 1, mode='edge'); R = np.max([P[i:i + R.shape[0], k:k + R.shape[1]] for i in range(3) for k in range(3)], axis=0)
    for _ in range(n): P = np.pad(R, 1, mode='edge'); R = np.mean([P[i:i + R.shape[0], k:k + R.shape[1]] for i in range(3) for k in range(3)], axis=0)
    return R
def look(R, A, B, a, b):
    i = min(len(A) - 1.001, max(0.0, (a - A[0]) / (A[1] - A[0]))); k = min(len(B) - 1.001, max(0.0, (b - B[0]) / (B[1] - B[0]))); i0 = int(i); k0 = int(k); fi = i - i0; fk = k - k0
    return R[i0, k0] * (1 - fi) * (1 - fk) + R[i0 + 1, k0] * fi * (1 - fk) + R[i0, k0 + 1] * (1 - fi) * fk + R[i0 + 1, k0 + 1] * fi * fk
dcap = lambda u, v: (math.sin(u) * math.cos(v), math.cos(u) * math.cos(v), math.sin(v))
darm = lambda th: (math.cos(th), 0.0, math.sin(th))

def measure():
    """The fatigues' shoulders and upper arms (the larger of the two sides): the cap's radius about C0, the arm's axis
    and its radius round that axis, the height of the shoulder's top between the cap and the collar."""
    tree = ak.body_tree('fatigues')
    def inward(c, d, far=0.4):
        best = None
        for s in (-1, 1):
            h = ak.ray(tree, (s * (c[0] + d[0] * far), c[1] + d[1] * far, c[2] + d[2] * far), (-s * d[0], -d[1], -d[2]), far)
            if h is not None: best = max(best or 0.0, far - h)
        return best
    R = np.array([[inward(C0, dcap(u, v)) or 0.0 for v in VS] for u in US]); R[R <= 0] = np.median(R[R > 0]); T['cap'] = blur(np.clip(R, 0.03, 0.12))
    ax = []
    for y in (1.30, 1.34):          # the arm's axis below the armpit: the middle of the sleeve along x and z
        c = [0.235, y, 0.0]
        for _ in range(3):
            xo = ak.ray(tree, c, (1, 0, 0), 0.2); xi = ak.ray(tree, c, (-1, 0, 0), 0.2)
            if xo and xi: c[0] += (xo - xi) / 2
            zb = ak.ray(tree, c, (0, 0, 1), 0.2); zf = ak.ray(tree, c, (0, 0, -1), 0.2)
            if zb and zf: c[2] += (zb - zf) / 2
        ax.append(c); log('arm axis at y %.2f: x %.4f z %.4f, half widths %s' % (y, c[0], c[2], [round(v, 4) if v else None for v in (xo, xi, zb, zf)]))
    T['ax'] = lambda y: (ax[0][0] + (ax[1][0] - ax[0][0]) * (y - 1.30) / 0.04, ax[0][2] + (ax[1][2] - ax[0][2]) * (y - 1.30) / 0.04)
    A = []
    for y in YS:
        x, z = T['ax'](y); A.append([inward((x, y, z), darm(th), 0.3) or 0.0 for th in TS])
    A = np.array(A); A[A <= 0] = np.median(A[A > 0]); T['arm'] = blur(np.clip(A, 0.03, 0.11), 1)
    x, z = T['ax'](1.335); ring = []
    for k in range(40):
        th = 2 * PI * k / 40; r = [ak.ray(tree, (s * x, 1.335, z), (s * math.cos(th), 0, math.sin(th)), 0.15) for s in (-1, 1)]; ring.append(max([v for v in r if v] or [0.055]))
    ring = np.array(ring); ring = np.minimum(ring, np.median(ring) * 1.25); T['ring'] = (np.roll(ring, 1) + ring * 2 + np.roll(ring, -1)) / 4
    top = []
    for xx in np.linspace(0.11, 0.21, 11):
        h = [ak.ray(tree, (s * xx, 1.75, zz), (0, -1, 0), 0.6) for s in (-1, 1) for zz in (-0.012, 0.0, 0.012)]; top.append([xx, 1.75 - min([v for v in h if v] or [0.25])])
    for i in range(len(top) - 2, -1, -1):   # (a ray that fell through a seam: carry on the slope from further out)
        if abs(top[i][1] - top[i + 1][1]) > 0.02: top[i][1] = top[i + 1][1] + (0.012 if i + 2 >= len(top) else top[i + 1][1] - top[i + 2][1])
    T['top'] = top
    log('cap radius: top %.4f, outer %.4f, front %.4f, back %.4f' % (look(T['cap'], US, VS, 0, 0), look(T['cap'], US, VS, PI / 2, 0), look(T['cap'], US, VS, 0.8, -1.0), look(T['cap'], US, VS, 0.8, 1.0)))
    log('arm radius at y 1.36: outer %.4f front %.4f back %.4f; ring %s; shoulder top %s' % (look(T['arm'], YS, TS, 1.36, 0), look(T['arm'], YS, TS, 1.36, -1.3), look(T['arm'], YS, TS, 1.36, 1.3), ring.round(3)[::5], [(round(a, 2), round(b, 3)) for a, b in top[::2]]))

def mats():
    M = {}
    M['cap'] = ak.m_plastic('cap', 0x191b1d, (0.4, 0.56), 1500, 0.4)
    M['pad'] = ak.m_cloth('pad', 0x39424a, 0x242b24, 0.0040, 0.1)
    M['elastic'] = ak.m_cloth('elastic', 0x242a30, 0x1b2019, 0.0020)
    M['web'] = ak.m_cloth('web', 0x343b42, 0x1c211f, 0.0020)
    M['plate'] = ak.m_plastic('plate', 0x1a1c1e)
    M['steel'] = ak.m_metal('steel')
    return M

U0, U1, VH = RAD(-18), RAD(104), RAD(60)
def cap_pt(s, a, b, off, k=1.0, flare=0.012):   # a: -1 the collar side .. 1 the lower lip, b: -1 front .. 1 back
    u = (U0 + U1) / 2 + a * k * (U1 - U0) / 2; v = b * k * VH * math.sqrt(max(0.0, 1 - 0.45 * a * a))
    r = look(T['cap'], US, VS, u, v) + off + flare * ak.sm((a * k - 0.55) / 0.45); d = dcap(u, v)
    return (s * (C0[0] + d[0] * r), C0[1] + d[1] * r, C0[2] + d[2] * r)
Y0, Y1, TH = 1.300, 1.438, RAD(72)
def arm_pt(s, a, b, off, k=1.0):                # a: -1 the bottom .. 1 the top, b: -1 front .. 1 back
    y = (Y0 + Y1) / 2 + a * k * (Y1 - Y0) / 2; th = b * k * TH * math.sqrt(max(0.0, 1 - 0.5 * min(0.0, a) ** 2)); x, z = T['ax'](y)
    r = look(T['arm'], YS, TS, y, th) + off; return (s * (x + math.cos(th) * r), y, z + math.sin(th) * r)

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    def shell(name, s, fn, na, nb, th, mat, center, a0=-1.0, a1=1.0, b0=-1.0, b1=1.0):
        G = np.zeros((na, nb, 3))
        for i in range(na):
            for k in range(nb): G[i, k] = fn(a0 + (a1 - a0) * i / (na - 1), b0 + (b1 - b0) * k / (nb - 1))
        o = kit.from_grid(name, G, False, False, False, mat, center=center); kit.solidify(o, th, 1.0); kit.bevel_mod(o, min(0.002, th * 0.35), 2, 40); return o
    for s in (-1, 1):
        cc = (s * C0[0], C0[1], C0[2]); ac = (s * T['ax'](1.37)[0], 1.37, T['ax'](1.37)[1])
        add(shell('lowpad', s, lambda a, b: arm_pt(s, a, b, 0.0040), 9, 13, 0.0060, M['pad'], ac))
        add(shell('lowplate', s, lambda a, b: arm_pt(s, a, b, 0.0108 + 0.004 * math.cos(b * PI / 2), 0.88), 9, 13, 0.0040, M['cap'], ac))
        add(shell('pad', s, lambda a, b: cap_pt(s, a, b, 0.0040), 15, 15, 0.0070, M['pad'], cc))
        add(shell('cap', s, lambda a, b: cap_pt(s, a, b, 0.0118 + 0.006 * math.cos(a * PI / 2) * math.cos(b * PI / 2), 0.9), 15, 15, 0.0045, M['cap'], cc))
        add(shell('caprib', s, lambda a, b: cap_pt(s, a, b, 0.0165 + 0.006 * math.cos(a * PI / 2), 0.9), 11, 3, 0.0030, M['cap'], cc, -0.72, 0.72, -0.13, 0.13), True)
        for b in (-0.62, 0.62):     # the rivets that hold the lower plate's hangers under the cap's lip
            p = Vector(cap_pt(s, 0.62, b, 0.0165, 0.9)); add(kit.cylinder('rivet', 0.0042, 0.0030, 8, kit.frame_y(p, p - Vector(cc)), 0.0008, 1, M['steel']), True)
        # the elastic strap round the upper arm, a buckle on the back of it
        y = 1.335; x, z = T['ax'](y); c = Vector((s * x, y, z)); N = 40
        pts = [Vector((s * (x + math.cos(2 * PI * k / N) * (T['ring'][k] + 0.0030)), y, z + math.sin(2 * PI * k / N) * (T['ring'][k] + 0.0030))) for k in range(N)]
        b = kit.ring_strip('strap', pts, [(p - c) for p in pts], [(-0.0140, -0.0004), (0.0140, -0.0004), (0.0140, 0.0030), (-0.0140, 0.0030)], M['elastic']); kit.bevel_mod(b, 0.0008, 1, 40); add(b)
        q = pts[int(N * 0.27)]; q = q + (q - c).normalized() * 0.0040
        add(kit.rbox('buckle', (0.0240, 0.0320, 0.0052), kit.frame_to(q, (q - c), (0, 1, 0)), 0.0018, 2, M['plate']))
        # the webbing strap over the top of the shoulder toward the collar, a keeper at its end
        tp = [Vector((s * xx, yy + 0.0034, 0.0)) for xx, yy in T['top'] if 0.128 <= xx <= 0.186]; tp.append(Vector(cap_pt(s, -0.8, 0.0, 0.0050)))
        add(kit.strip('collarstrap', tp, [(0, 1, 0)] * len(tp), kit.band_profile(0.0240, 0.0022, 0.35, 0.0006), M['web']))
        add(kit.rbox('keeper', (0.0100, 0.0050, 0.0300), TM(tp[1] + Vector((0, 0.0020, 0))), 0.0016, 1, M['plate']), True)
    return parts

def weights(p):
    b = 'uarmR' if p[0] > 0 else 'uarmL'; ax = abs(p[0])
    if p[1] > 1.47 and ax < 0.172: t = min(1.0, max(0.0, (ax - 0.125) / 0.047)); return {'chest': 1 - t, b: t}
    return {b: 1.0}

AT = (0.21, 1.42, 0.0)
V = [('front', (0.35, 1.52, -1.0), AT, 85), ('threequarter', (0.95, 1.62, -0.6), AT, 85), ('side', (1.15, 1.45, 0.05), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-shoulderpads', V, AT, 'fatigues'); return
    kit.reset(); measure()
    lo = ak.join(NAME, build(mats()))
    B = ('uarmR', 'uarmL', 'chest', 'neck')
    outer = lambda co: (np.abs(co[:, 0]) > 0.215) & (co[:, 1] > 1.30)   # (the plates; the straps lie between the arm and the body)
    ak.fitcheck(lo, B, {'fatigues': None, 'drysuit': None}, outer)
    for d in (0.004, 0.008): log('each side out by %.3f:' % d); ak.fitcheck(lo, B, {'drysuit': ak.spread_move(d)}, outer)
    if ak.FAST:
        ak.stage(AT, 'fatigues'); ak.shots('acc-shoulderpads-fast', V[:2], (800, 800), 24); return
    ak.finish(NAME, lo, weights, tex=512, density={'cap': 1.1, 'pad': 1.0, 'elastic': 0.8, 'web': 0.8}, lod1=900, lod2=240)
    ak.preview(NAME, 'acc-shoulderpads', V, AT, 'fatigues')

main()
