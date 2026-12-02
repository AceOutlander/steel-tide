# The Parachute accessory (back slot): the worn pack only. A two-part container on the back (the reserve above, the
# main below, a seam between them), each closed by a pin-cover flap with bound edges, a pilot-chute handle at the
# bottom corner; a webbing harness over the shoulders with a ring on each side, adjusters and tails on the chest, a
# chest strap with a friction buckle, a red ripcord handle on the wearer's left strap; and a leg strap with an adjuster
# round each thigh. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_parachute.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_parachute.glb: meshes _lod0 / _lod1 / _lod2 with two materials on one set of baked maps:
# 'acc_parachute' (container and harness, skinned to the chest) and 'acc_parachute_opt' (the two leg straps, each
# skinned to its thigh: the game scales them about the thigh's axis per uniform, gear.js 'acc.parachute' `wrap`), and
# acc_parachute_extro.webp. Modelled in game space on the Fleet fatigues' plate carrier exactly as the Tac-Pack is (its
# back 0.178 m behind the body's axis, its front 0.168 m in front); the game moves it the same way (`chest`).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_parachute'
PI = math.pi
Z0 = 0.180                     # the container's body side (the carrier's back plus 2 mm)
ZF = 0.168                     # the chest front under the straps' ends
ROWS = [(1.040, 0.104, 0.052), (1.058, 0.132, 0.084), (1.150, 0.140, 0.100), (1.285, 0.140, 0.098), (1.304, 0.133, 0.088), (1.323, 0.137, 0.094), (1.420, 0.131, 0.090), (1.462, 0.118, 0.074), (1.482, 0.096, 0.050)]   # height, half width, depth
YL = 0.725                     # the leg straps' height (below the jacket's hem, and below a drop-leg holster's straps)
T = {}
def bag(y):
    for a, b in zip(ROWS, ROWS[1:]):
        if y <= b[0]: t = (y - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t
    return ROWS[-1][1], ROWS[-1][2]
def rim(y, ph, off=0.0):       # a point on the container's outline at height y (ph = 0: the right side, pi / 2: the outer face)
    hx, d = bag(y); return Vector(((hx + off) * ak.se(math.cos(ph), 4.5), y, Z0 + d / 2 + (d / 2 + off) * ak.se(math.sin(ph), 4.5)))

def measure():
    """The fatigues' thigh at the leg straps' height: its axis and its radius all round (the larger of the two sides)."""
    tree = ak.body_tree('fatigues'); c = [0.100, YL, -0.030]
    for _ in range(3):
        xo = ak.ray(tree, c, (1, 0, 0), 0.25); xi = ak.ray(tree, c, (-1, 0, 0), 0.25)
        if xo and xi: c[0] += (xo - xi) / 2
        zb = ak.ray(tree, c, (0, 0, 1), 0.25); zf = ak.ray(tree, c, (0, 0, -1), 0.25)
        if zb and zf: c[2] += (zb - zf) / 2
    ring = []
    for k in range(40):
        th = 2 * PI * k / 40; r = [ak.ray(tree, (s * c[0], YL, c[2]), (s * math.cos(th), 0, math.sin(th)), 0.2) for s in (-1, 1)]; ring.append(max([v for v in r if v] or [0.085]))
    ring = np.array(ring); ring = np.minimum(ring, np.median(ring) * 1.3); T['ring'] = (np.roll(ring, 1) + ring * 2 + np.roll(ring, -1)) / 4; T['c'] = c
    log('thigh axis at y %.3f: x %.4f z %.4f; radius %s' % (YL, c[0], c[2], T['ring'].round(3)[::5]))

def mats():
    M = {}
    M['nylon'] = ak.m_cloth('nylon', 0x4a5560, 0x3a4233, 0.0030)
    M['flap'] = ak.m_cloth('flap', 0x414b55, 0x30382b, 0.0030)
    M['web'] = ak.m_cloth('web', 0x2c3238, 0x23281f, 0.0020)
    M['bind'] = ak.m_cloth('bind', 0x23282d, 0x1a1e17, 0.0016)
    M['plate'] = ak.m_plastic('plate', 0x1a1c1e)
    M['steel'] = ak.m_metal('steel', (0.30, 0.31, 0.32), (0.55, 0.56, 0.57), (0.28, 0.45))
    M['red'] = ak.m_plastic('red', 0xb32d24, (0.4, 0.55), 1500, 0.35)
    M['tan'] = ak.m_plastic('tan', 0xa58a5c, (0.5, 0.65), 1500, 0.3)
    return M

def build(M):
    parts = []
    def add(o, small=False, leg=False):
        if small: kit.tag(o, 'detail', 1)
        kit.tag(o, 'strap', 1 if leg else 0)
        parts.append(o); return o
    # ---- the container: the main below, the reserve above, a seam between
    NG = 32; G = np.zeros((len(ROWS), NG, 3))
    for i, (y, hx, d) in enumerate(ROWS): G[i] = [rim(y, 2 * PI * k / NG)[:] for k in range(NG)]
    b = kit.from_grid('container', G, True, True, True, M['nylon']); kit.subsurf(b, 1); add(b)
    zo = lambda y: Z0 + bag(y)[1]
    # the pin-cover flaps, bound round their edges; a bound seam down each side of the main
    for y, w, h in ((1.392, 0.118, 0.118), (1.180, 0.128, 0.176)):
        add(kit.rbox('flap', (w, h, 0.0090), TM((0, y, zo(y) + 0.0010)), 0.0040, 3, M['flap']))
        o = [(w / 2 - 0.004, h / 2 - 0.004), (-w / 2 + 0.004, h / 2 - 0.004), (-w / 2 + 0.004, -h / 2 + 0.004), (w / 2 - 0.004, -h / 2 + 0.004)]; pts = []
        for (ax, ay), (bx, by) in zip(o, o[1:] + o[:1]): pts += [Vector((ax + (bx - ax) * t, y + ay + (by - ay) * t, zo(y) + 0.0050)) for t in (0.0, 0.25, 0.5, 0.75)]
        add(kit.ring_strip('binding', pts, [Vector((p.x, p.y - y, 0)) for p in pts], [(-0.0012, -0.0040), (0.0018, -0.0040), (0.0018, 0.0030), (-0.0012, 0.0030)], M['bind']))
        add(kit.rbox('tuck', (0.034, 0.012, 0.0050), TM((0, y - h / 2 + 0.004, zo(y) + 0.0050)), 0.0016, 1, M['bind']), True)
        add(kit.cylinder('grommet', 0.0065, 0.0024, 10, TM((0, y + h * 0.18, zo(y) + 0.0060), (PI / 2, 0, 0)), 0.0006, 1, M['steel']), True)   # the closing loop's grommet and its pin
        add(kit.rbox('pin', (0.0030, 0.0340, 0.0030), TM((0.004, y + h * 0.18 + 0.008, zo(y) + 0.0078), (0, 0, 0.5)), 0.0012, 1, M['steel']), True)
    for s in (-1, 1):
        ys = np.linspace(1.075, 1.280, 9)
        add(kit.strip('seam', [Vector((s * 0.100, y, zo(y) + 0.0002)) for y in ys], [(0, 0, 1)] * len(ys), kit.band_profile(0.0120, 0.0018, 0.35, 0.0006), M['bind']))
    add(kit.rbox('yoke', (0.2300, 0.0460, 0.0300), TM((0, 1.4600, Z0 + 0.0170)), 0.0120, 3, M['flap']))   # the yoke the shoulder straps come out of
    # the pilot-chute handle at the bottom corner, the grab loop on top
    add(kit.cylinder('pilot', 0.0130, 0.0300, 12, TM((0.098, 1.046, Z0 + 0.052), (0, 0, PI / 2)), 0.0050, 3, M['tan']))
    hp = [Vector(p) for p in ((-0.040, 1.4810, Z0 + 0.020), (-0.032, 1.4980, Z0 + 0.021), (-0.013, 1.5060, Z0 + 0.022), (0.013, 1.5060, Z0 + 0.022), (0.032, 1.4980, Z0 + 0.021), (0.040, 1.4810, Z0 + 0.020))]
    add(kit.strip('handle', kit.bezier_path(hp, 3), [(-0.6, 0.8, 0)] * 4 + [(0, 1, 0)] * 8 + [(0.6, 0.8, 0)] * 4, kit.band_profile(0.0240, 0.0032, 0.4, 0.0), M['web']))
    # ---- the harness: webbing over the shoulders, a ring, an adjuster and a tail on the chest
    side = [((0.086, 1.425, Z0 - 0.001), (0, 0.3, 1)), ((0.092, 1.462, 0.1740), (0, 0.5, 1)), ((0.099, 1.493, 0.1320), (0, 0.75, 0.7)), ((0.104, 1.519, 0.0880), (0, 0.9, 0.5)), ((0.106, 1.551, 0.0400), (0, 1, 0.2)),
            ((0.105, 1.558, 0.0), (0, 1, 0)), ((0.101, 1.542, -0.0400), (0, 1, -0.35)), ((0.097, 1.507, -0.0790), (0, 0.8, -0.7)), ((0.099, 1.480, -0.1040), (0, 0.6, -0.85)), ((0.103, 1.440, -0.1250), (0, 0.4, -1)),
            ((0.107, 1.400, -0.1560), (0, 0.4, -1)), ((0.109, 1.360, -ZF - 0.003), (0, 0.15, -1)), ((0.110, 1.305, -ZF - 0.005), (0, 0, -1))]
    for s in (-1, 1):
        pts = [Vector((s * p[0], p[1], p[2])) for p, _ in side]; nr = [Vector(n) for _, n in side]; k = len(pts)
        bz = kit.bezier_path(pts, 3); idx = np.linspace(0, k - 1, len(bz)); bn = [nr[int(math.floor(i))].lerp(nr[min(k - 1, int(math.floor(i)) + 1)], i - math.floor(i)) for i in idx]
        add(kit.strip('harness', bz, bn, kit.band_profile(0.0440, 0.0042, 0.35, 0.0006), M['web']))
        c = Vector((s * 0.1045, 1.428, -0.1390)); n = Vector((0, 0.4, -1)).normalized(); u = Vector((1, 0, 0)); v = n.cross(u)
        add(kit.sweep('ring', [c + n * 0.0050 + (u * math.cos(a) + v * math.sin(a)) * 0.0150 for a in np.linspace(0, 2 * PI, 17)], 0.0026, 6, M['steel'], caps=False))
        add(kit.rbox('adjuster', (0.0500, 0.0260, 0.0080), TM((s * 0.109, 1.352, -ZF - 0.0085), (0.12, 0, 0)), 0.0022, 2, M['steel']))
        add(kit.rbox('tail', (0.0400, 0.0460, 0.0022), TM((s * 0.111, 1.283, -ZF - 0.0050), (0, 0, s * 0.06)), 0.0008, 1, M['web']), True)
    xs = np.linspace(-0.106, 0.106, 9)
    add(kit.strip('cheststrap', [Vector((x, 1.392, -0.1640 + 0.006 * (x / 0.106) ** 2)) for x in xs], [(0, 0, -1)] * 9, kit.band_profile(0.0380, 0.0026, 0.35, 0.0), M['web']))
    add(kit.rbox('chestbuckle', (0.0300, 0.0460, 0.0070), TM((-0.020, 1.392, -0.1690)), 0.0022, 2, M['steel']))
    # the red ripcord handle on the wearer's left strap: a D of tube in a pocket
    hc = Vector((0.109, 1.325, -ZF - 0.0100)); D = [(-0.026, 0.016), (-0.026, -0.010), (-0.016, -0.022), (0.016, -0.022), (0.026, -0.010), (0.026, 0.016)]
    add(kit.sweep('ripcord', kit.bezier_path([hc + Vector((x, y, 0)) for x, y in D + D[:1]], 3), 0.0042, 8, M['red'], caps=False))
    add(kit.rbox('ripcordpocket', (0.0460, 0.0200, 0.0060), TM(hc + Vector((0, 0.016, 0.002))), 0.0018, 1, M['bind']), True)
    # ---- the leg straps: right round each thigh, an adjuster on the front
    for s in (-1, 1):
        x, z = T['c'][0], T['c'][2]; c = Vector((s * x, YL, z)); N = 40
        pts = [Vector((s * (x + math.cos(2 * PI * k / N) * (T['ring'][k] + 0.0030)), YL + 0.012 * math.cos(2 * PI * k / N), z + math.sin(2 * PI * k / N) * (T['ring'][k] + 0.0030))) for k in range(N)]
        add(kit.ring_strip('legstrap', pts, [Vector((p.x - c.x, 0, p.z - c.z)) for p in pts], [(-0.0200, -0.0004), (0.0200, -0.0004), (0.0200, 0.0034), (-0.0200, 0.0034)], M['web']), False, True)
        q = pts[int(N * (0.72 if s > 0 else 0.78))]; q = q + Vector((q.x - c.x, 0, q.z - c.z)).normalized() * 0.0045
        add(kit.rbox('legadjuster', (0.0300, 0.0460, 0.0070), kit.frame_to(q, Vector((q.x - c.x, 0, q.z - c.z)), (0, 1, 0)), 0.0022, 2, M['steel']), False, True)
    return parts

def weights(p):
    if p[1] > 0.98: return {'chest': 1.0}
    return {'ulegR': 1.0} if p[0] > 0 else {'ulegL': 1.0}

AT = (0, 1.27, 0.16)
V = [('front', (0.0, 1.38, 1.9), AT, 85), ('threequarter', (-1.05, 1.68, 1.45), AT, 85), ('side', (-1.8, 1.4, 0.1), AT, 85), ('chest', (0.5, 1.5, -1.7), (0, 1.2, 0), 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-parachute', V, AT, None); return
    kit.reset(); measure()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, 'fatigues'); ak.shots('acc-parachute-fast', [V[1], V[3]], (800, 800), 24); return
    ak.finish(NAME, lo, weights, tex=512, density={'nylon': 1.0, 'flap': 1.0, 'web': 0.8}, lod1=1500, lod2=380, opt='strap')
    ak.preview(NAME, 'acc-parachute', V, AT, None)

main()
