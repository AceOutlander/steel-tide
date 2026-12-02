# The Knee Pads accessory (arms and legs slot): a pair of knee pads. Each is a hard moulded cap with a raised rim over
# a thick padded nylon backing that wraps the front of the knee, held by two elastic straps round the leg (both
# below the knee joint) with a buckle on the outer side. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_kneepads.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_kneepads.glb (meshes _lod0 / _lod1 / _lod2, one baked material) and
# acc_kneepads_extro.webp (the padding and straps in Extro's colours). Each pad is skinned to its lower leg (as the
# code-built ones were), so it follows the shin when the knee bends. Modelled in game space over the Fleet fatigues'
# knees (measured in the game with tools/tests/accshots.js probe()); the game does not move it per uniform.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_kneepads'
PI = math.pi
YK = 0.520                                            # the middle of the knee
cz = lambda y: 0.007 + (YK - y) * 0.25                # the leg's axis leans back going down
cx = lambda y: 0.096 + (YK - y) * 0.09
rx = lambda y: 0.071 + (y - YK) * 0.11                # the leg's half width over the fatigues
RF, RB = 0.078, 0.080                                 # its half depth in front of and behind the axis

def surf(s, y, th, off):   # a point `off` outside the leg's surface at height y, th radians round from the front
    return Vector((s * (cx(y) + (rx(y) + off) * math.sin(th)), y, cz(y) - ((RF if abs(th) < PI / 2 else RB) + off) * math.cos(th)))

def mats():
    M = {}
    M['cap'] = ak.m_plastic('cap', 0x191b1d, (0.4, 0.56), 1500, 0.4)
    M['pad'] = ak.m_cloth('pad', 0x39424a, 0x242b24, 0.0040, 0.1)
    M['elastic'] = ak.m_cloth('elastic', 0x242a30, 0x1b2019, 0.0020)
    M['plate'] = ak.m_plastic('plate', 0x1a1c1e)
    return M

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    def shell(name, s, rows, off, bulge, th, mat, nt=15):
        G = np.zeros((len(rows), nt, 3))
        for i, (y, tm) in enumerate(rows):
            for k in range(nt):
                t = -1 + 2 * k / (nt - 1); a = math.radians(tm) * (t if t > 0 else 0.7 * t)   # (less wrap on the inner side: the knees are close)
                G[i, k] = surf(s, y, a, off + bulge * math.cos(t * PI / 2) * math.cos(PI * (y - YK) / 0.2))[:]
        o = kit.from_grid(name, G, False, False, False, mat, center=(s * 0.096, YK, 0.01)); kit.solidify(o, th, 1.0); kit.bevel_mod(o, min(0.002, th * 0.35), 2, 40); return o
    for s in (-1, 1):
        add(shell('pad', s, [(0.446, 50), (0.458, 78), (0.488, 96), (0.520, 100), (0.552, 96), (0.582, 78), (0.594, 50)], 0.0050, 0.0, 0.0085, M['pad']))
        add(shell('cap', s, [(0.470, 30), (0.482, 50), (0.502, 60), (0.520, 62), (0.538, 60), (0.558, 50), (0.570, 30)], 0.0145, 0.0100, 0.0048, M['cap'], 13))
        add(shell('caprib', s, [(0.510, 40), (0.520, 44), (0.530, 40)], 0.0200, 0.0100, 0.0030, M['cap'], 9), True)
        for y in (0.456, 0.498):  # the straps: right round the leg under the padding, both below the knee joint (a strap above it would stand off the thigh when the knee bends), a buckle on the outer side
            N = 36; c = Vector((s * cx(y), y, cz(y))); pts = [surf(s, y, 2 * PI * k / N, 0.0045) for k in range(N)]
            b = kit.ring_strip('strap', pts, [(p - c) for p in pts], [(-0.0150, -0.0004), (0.0150, -0.0004), (0.0150, 0.0034), (-0.0150, 0.0034)], M['elastic']); kit.bevel_mod(b, 0.0008, 1, 40); add(b)
            q = surf(s, y, 2.0, 0.0085)
            add(kit.rbox('buckle', (0.0260, 0.0340, 0.0056), kit.frame_to(q, (q - c), (0, 1, 0)), 0.0018, 2, M['plate']))
    return parts

def weights(p): return {'llegL': 1.0} if p[0] < 0 else {'llegR': 1.0}

AT = (0, YK, -0.03)
V = [('front', (0.0, 0.62, -1.15), AT, 85), ('threequarter', (0.75, 0.78, -0.85), AT, 85), ('side', (1.2, 0.56, 0.0), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-kneepads', V, AT, 'fatigues'); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    ak.fitcheck(lo, ('llegR', 'ulegR', 'llegL', 'ulegL'), {'fatigues': None, 'drysuit': None, 'heavy_suit': None})
    if ak.FAST:
        ak.stage(AT, 'fatigues'); ak.shots('acc-kneepads-fast', V[:2], (800, 800), 24); return
    ak.finish(NAME, lo, weights, tex=512, density={'cap': 1.1, 'pad': 1.0, 'elastic': 0.8}, lod1=900, lod2=240)
    ak.preview(NAME, 'acc-kneepads', V, AT, 'fatigues')

main()
