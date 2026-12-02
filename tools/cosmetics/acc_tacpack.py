# The Tac-Pack accessory (back slot): a compact assault backpack. A rounded nylon main bag with a zip over its top and
# two zip pulls, a front pocket with its own zip, rows of MOLLE webbing on the pocket and the upper front, two
# compression straps with side-release buckles on each side, a webbing grab handle, padded shoulder straps over the
# shoulders with adjusters and tails on the chest, a sternum strap with a buckle, and a hydration tube out of the top
# over the right shoulder, clipped to the strap, ending in a bite valve. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_tacpack.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_tacpack.glb (meshes _lod0 / _lod1 / _lod2, one baked material) and acc_tacpack_extro.webp
# (the nylon and webbing in Extro's colours). Skinned to the chest. Modelled in game space on the Fleet fatigues' plate
# carrier (its back 0.178 m behind the body's axis, its front 0.168 m in front where the straps come down); the game
# moves the bag and the straps' ends for the other uniforms (js/units/v2/gear.js 'acc.tacpack' `chest`, human.js addAcc).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_tacpack'
PI = math.pi
Z0 = 0.180                     # the bag's body side (the carrier's back plus 2 mm)
ZF = 0.168                     # the chest front under the straps' ends
ROWS = [(1.095, 0.100, 0.080), (1.110, 0.124, 0.112), (1.200, 0.130, 0.130), (1.380, 0.128, 0.124), (1.450, 0.117, 0.104), (1.478, 0.098, 0.074)]   # height, half width, depth
def bag(y):
    for a, b in zip(ROWS, ROWS[1:]):
        if y <= b[0]: t = (y - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t
    return ROWS[-1][1], ROWS[-1][2]
def rim(y, ph, off=0.0):       # a point on the bag's outline at height y (ph = 0: the right side, pi / 2: the outer face)
    hx, d = bag(y); return Vector(((hx + off) * ak.se(math.cos(ph), 4.0), y, Z0 + d / 2 + (d / 2 + off) * ak.se(math.sin(ph), 4.0)))

def mats():
    M = {}
    M['nylon'] = ak.m_cloth('nylon', 0x46505a, 0x2c352d, 0.0030)
    M['pad'] = ak.m_cloth('pad', 0x39424a, 0x242b24, 0.0042, 0.1)
    M['web'] = ak.m_cloth('web', 0x343b42, 0x1c211f, 0.0020)
    M['plate'] = ak.m_plastic('plate', 0x1a1c1e)
    M['zip'] = ak.m_rubber('zip', 0x141618, ('X', 0.0030), 0.1, (0.45, 0.6))
    M['zipv'] = ak.m_rubber('zipv', 0x141618, ('Z', 0.0030), 0.1, (0.45, 0.6))
    M['tube'] = ak.m_rubber('tube', 0x27343c, None, 0.1, (0.4, 0.55))
    M['valve'] = ak.m_rubber('valve', 0x2f6f8a, None, 0.08, (0.4, 0.55))
    return M

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    # ---- the main bag and the front pocket
    NG = 32; G = np.zeros((len(ROWS), NG, 3))
    for i, (y, hx, d) in enumerate(ROWS): G[i] = [rim(y, 2 * PI * k / NG)[:] for k in range(NG)]
    b = kit.from_grid('bag', G, True, True, True, M['nylon']); kit.subsurf(b, 1); add(b)
    ZP = Z0 + 0.128
    add(kit.rbox('pocket', (0.196, 0.176, 0.056), TM((0, 1.212, ZP + 0.012)), 0.018, 3, M['nylon']))
    # ---- zips: over the top of the bag (down both sides), across the top of the pocket; pulls with cord loops
    zy = [1.24, 1.30, 1.36, 1.41, 1.445, 1.468]; zp = [rim(y, 0.0, 0.0012) for y in zy] + [Vector((x, 1.4815 - 0.012 * (abs(x) / 0.07) ** 2, Z0 + 0.037)) for x in (0.070, 0.035, 0.0, -0.035, -0.070)]
    zp += [Vector((-p.x, p.y, p.z)) for p in reversed(zp[:len(zy)])]
    zn = [(1, 0.1, 0)] * 4 + [(0.8, 0.6, 0), (0.6, 0.8, 0)] + [(0.3, 1, 0), (0.1, 1, 0), (0, 1, 0), (-0.1, 1, 0), (-0.3, 1, 0)] + [(-0.6, 0.8, 0), (-0.8, 0.6, 0)] + [(-1, 0.1, 0)] * 4
    add(kit.strip('zip', zp, zn, kit.band_profile(0.0110, 0.0022, 0.3, 0.0012), M['zipv']))
    add(kit.strip('pocketzip', [Vector((x, 1.283, ZP + 0.0405)) for x in np.linspace(-0.082, 0.082, 7)], [(0, 0, 1)] * 7, kit.band_profile(0.0100, 0.0020, 0.3, 0.0008), M['zip']))
    for p, r in ((Vector((0.012, 1.4835, Z0 + 0.040)), (0.5, 0, 0.3)), (Vector((-0.016, 1.4835, Z0 + 0.040)), (0.5, 0, -0.3)), (Vector((0.074, 1.2800, ZP + 0.0440)), (0, 0, 0.2))):
        add(kit.rbox('zippull', (0.0070, 0.0040, 0.0160), TM(p, r), 0.0012, 1, M['plate']), True)
        add(kit.rbox('pullcord', (0.0045, 0.0045, 0.0300), TM(p + Vector((0, -0.004, 0.020)), r), 0.0016, 1, M['web']), True)
    # ---- MOLLE: three rows on the pocket, two on the upper front, sewn down every 38 mm
    def molle(y, z, hw):
        xs = np.linspace(-hw, hw, int(round(2 * hw / 0.0095)) + 1)
        add(kit.strip('molle', [Vector((x, y, z + (0.0014 if k % 4 else 0.0))) for k, x in enumerate(xs)], [(0, 0, 1)] * len(xs), kit.band_profile(0.0250, 0.0017, 0.35, 0.0006), M['web']))
    for y in (1.150, 1.195, 1.240): molle(y, ZP + 0.0402, 0.076)
    for y in (1.335, 1.385): molle(y, Z0 + bag(y)[1] - 0.0012, 0.086)
    # ---- compression straps: two a side, from the outer face round the side to the body side, a buckle on the side
    for s in (-1, 1):
        for y in (1.185, 1.355):
            phs = np.linspace(1.12, -1.05, 12); pts = [rim(y, ph, 0.0008) for ph in phs]; c = Vector((0, y, Z0 + bag(y)[1] / 2))
            pts = [Vector((s * p.x, p.y, p.z)) for p in pts]
            add(kit.strip('compress', pts, [(p - c) for p in pts], kit.band_profile(0.0200, 0.0018, 0.35, 0.0004), M['web']))
            q = rim(y, 0.12, 0.004); add(kit.rbox('cbuckle', (0.0060, 0.0260, 0.0360), TM((s * q.x, y, q.z)), 0.0020, 2, M['plate']))
    # ---- the grab handle
    hp = [Vector(p) for p in ((-0.045, 1.4770, Z0 + 0.020), (-0.036, 1.4960, Z0 + 0.021), (-0.015, 1.5050, Z0 + 0.022), (0.015, 1.5050, Z0 + 0.022), (0.036, 1.4960, Z0 + 0.021), (0.045, 1.4770, Z0 + 0.020))]
    add(kit.strip('handle', kit.bezier_path(hp, 3), [(-0.6, 0.8, 0)] * 4 + [(0, 1, 0)] * 8 + [(0.6, 0.8, 0)] * 4, kit.band_profile(0.0260, 0.0036, 0.4, 0.0), M['web']))
    # ---- the shoulder straps: padded over the shoulder, webbing and an adjuster on the chest, a tail
    side = [((0.086, 1.425, Z0 - 0.001), (0, 0.3, 1)), ((0.092, 1.462, 0.1740), (0, 0.5, 1)), ((0.099, 1.493, 0.1320), (0, 0.75, 0.7)), ((0.104, 1.519, 0.0880), (0, 0.9, 0.5)), ((0.106, 1.551, 0.0400), (0, 1, 0.2)),
            ((0.105, 1.558, 0.0), (0, 1, 0)), ((0.101, 1.542, -0.0400), (0, 1, -0.35)), ((0.097, 1.507, -0.0790), (0, 0.8, -0.7)), ((0.099, 1.480, -0.1040), (0, 0.6, -0.85)), ((0.103, 1.440, -0.1250), (0, 0.4, -1)),
            ((0.107, 1.400, -0.1560), (0, 0.4, -1)), ((0.109, 1.360, -ZF - 0.003), (0, 0.15, -1)), ((0.110, 1.325, -ZF - 0.005), (0, 0, -1))]
    for s in (-1, 1):
        pts = [Vector((s * p[0], p[1], p[2])) for p, _ in side]; nr = [Vector(n) for _, n in side]; k = len(pts)
        bz = kit.bezier_path(pts, 3); idx = np.linspace(0, k - 1, len(bz)); bn = [nr[int(math.floor(i))].lerp(nr[min(k - 1, int(math.floor(i)) + 1)], i - math.floor(i)) for i in idx]
        sc = [(1.0 - 0.55 * ak.sm((i - 10.2) / 1.2), 1.0 - 0.6 * ak.sm((i - 10.2) / 1.2)) for i in idx]   # the pad ends above the adjuster: webbing below it
        add(kit.strip('shoulder', bz, bn, kit.band_profile(0.0560, 0.0085, 0.45, 0.0006), M['pad'], scale=sc))
        add(kit.rbox('adjuster', (0.0340, 0.0240, 0.0070), TM((s * 0.109, 1.372, -ZF - 0.0075), (0.15, 0, 0)), 0.0022, 2, M['plate']))
        add(kit.rbox('tail', (0.0240, 0.0500, 0.0020), TM((s * 0.111, 1.297, -ZF - 0.0050), (0, 0, s * 0.08)), 0.0008, 1, M['web']), True)
    # the sternum strap between them, with its buckle
    xs = np.linspace(-0.106, 0.106, 9)
    add(kit.strip('sternum', [Vector((x, 1.402, -0.1620 + 0.006 * (x / 0.106) ** 2)) for x in xs], [(0, 0, -1)] * 9, kit.band_profile(0.0200, 0.0018, 0.35, 0.0), M['web']))
    add(kit.rbox('sternumbuckle', (0.0380, 0.0240, 0.0065), TM((0.012, 1.402, -0.1660)), 0.0022, 2, M['plate']))
    # ---- the hydration tube: out of the top, over the right shoulder on the strap, clipped, a bite valve
    tp = [Vector((0.050, 1.470, Z0 + 0.030)), Vector((0.070, 1.500, Z0 + 0.010)), Vector((0.090, 1.515, 0.1380))] + [Vector((p[0] - 0.004, p[1], p[2])) + Vector(n).normalized() * 0.0125 for p, n in side[3:11]]
    tp += [Vector((0.100, 1.385, -0.1790)), Vector((0.094, 1.360, -0.1860))]
    tz = kit.bezier_path(tp, 3)
    add(kit.sweep('tube', tz, 0.0042, 8, M['tube'], caps=True))
    add(kit.cylinder('bitevalve', 0.0064, 0.0220, 10, kit.frame_y(tz[-1] + (tz[-1] - tz[-3]).normalized() * 0.008, (tz[-1] - tz[-3])), 0.0020, 2, M['valve']))
    add(kit.rbox('tubeclip', (0.0200, 0.0120, 0.0160), TM((0.100, 1.452, -0.1290), (0.5, 0, 0)), 0.0020, 1, M['plate']), True)
    return parts

AT = (0, 1.32, 0.16)
V = [('front', (0.0, 1.42, 1.75), AT, 85), ('threequarter', (-0.95, 1.72, 1.35), AT, 85), ('side', (-1.7, 1.45, 0.1), AT, 85), ('chest', (0.5, 1.6, -1.5), (0, 1.38, 0), 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-tacpack', V, AT, None); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-tacpack-fast', V[:2], (800, 800), 24); return
    ak.finish(NAME, lo, {'chest': 1.0}, tex=1024, density={'nylon': 1.0, 'pad': 0.8, 'web': 0.8}, lod1=1800, lod2=420)
    ak.preview(NAME, 'acc-tacpack', V, AT, None)

main()
