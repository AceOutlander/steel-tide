# The Chemlights and IR Strobe accessory (detail slot): three light sticks (green, orange, blue), each a translucent
# tube with a moulded cap and a hanging ring, held on the top of the chest by an elastic webbing keeper on a backing
# panel; and a small marker strobe (a base with a hook-and-loop pad, a body with a switch, a clear dome) for the back
# of the helmet. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_chemlights.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_chemlights.glb (meshes _lod0 / _lod1 / _lod2; the light sticks and their keeper in the
# material 'acc_chemlights', the strobe in 'acc_chemlights_opt': the same baked maps). The sticks are skinned to the
# chest, modelled in game space on the top of the Fleet fatigues' plate carrier (as the Dog Tags are); the strobe is
# modelled standing on the origin (up = +y) and skinned to the head: the game puts it on the helmet's `crownBack`
# anchor (gear.js 'acc.chemlights' `optAnchor`, human.js addAcc) and lights the whole item by its own colours (`glow`).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_chemlights'
PI = math.pi
SL = 0.39; KS = 1 / math.sqrt(1 + SL * SL); TILT = math.atan(SL)
zs = lambda y: -0.1625 + (y - 1.38) * SL          # the carrier's front at height y
XV, YV, NV = Vector((1, 0, 0)), Vector((0, KS, SL * KS)), Vector((0, SL * KS, -KS))   # across, up the surface, out of it
YC = 1.405; XS = (-0.066, -0.050, -0.034); R = 0.0060; LEN = 0.078
at = lambda x, ly, lz: Vector((x, YC, zs(YC))) + YV * ly + NV * lz

def m_glow(name, hexv):
    """A lit light stick: its colour, brighter in the middle of the tube, a smooth plastic surface."""
    def b(n):
        c = kit.srgb(hexv); v = n.noise(60, 2, 0.5)
        col = n.mix(n.ramp(v, 0.0, 1.0, 0.25, 0.75), tuple(x * 0.82 for x in c[:3]) + (1,), tuple(min(1.0, x * 1.12 + 0.06) for x in c[:3]) + (1,))
        return dict(color=col, rough=0.28, metal=0.0, normal=n.bump(n.noise(500, 1, 0.3), 0.05, 0.0003))
    return kit.material(name, b)

def mats():
    M = {}
    for k, h in (('g', 0x55ff7a), ('o', 0xff9a2e), ('b', 0x4aa8ff)): M[k] = m_glow('glow_' + k, h)
    M['cap'] = ak.m_plastic('cap', 0x0c0d0e, (0.45, 0.6), 1500, 0.2)
    M['web'] = ak.m_cloth('web', 0x0d0e10, 0x0d0e10, 0.0020, 0.06)
    M['body'] = ak.m_plastic('body', 0x0e0f10, (0.4, 0.55), 1500, 0.3)
    M['lens'] = ak.m_plastic('lens', 0x3a4046, (0.12, 0.22), 4000, 0.1)
    M['hook'] = ak.m_cloth('hook', 0x0a0a0b, 0x0a0a0b, 0.0012, 0.05)
    return M

def build(M):
    parts = []
    def add(o, small=False, strobe=False):
        if small: kit.tag(o, 'detail', 1)
        kit.tag(o, 'strobe', 1 if strobe else 0)
        parts.append(o); return o
    # ---- the backing panel and the three light sticks
    add(kit.rbox('panel', (0.058, 0.050, 0.0024), TM(at(-0.050, -0.004, 0.0012), (TILT, 0, 0)), 0.0010, 1, M['web']))
    for x, k in zip(XS, 'gob'):
        c = at(x, 0.0, 0.0024 + R)
        add(kit.cylinder('stick', R, LEN, 12, kit.frame_y(c, YV), 0.0022, 2, M[k]))
        add(kit.cylinder('tip', R * 0.62, 0.0070, 10, kit.frame_y(c - YV * (LEN / 2 + 0.0020), YV), 0.0018, 2, M[k]), True)
        add(kit.cylinder('cap', R * 1.16, 0.0130, 12, kit.frame_y(c + YV * (LEN / 2 - 0.0030), YV), 0.0016, 2, M['cap']))
        ring = [c + YV * (LEN / 2 + 0.0075 + 0.0050 * math.cos(a)) + XV * (0.0050 * math.sin(a)) for a in np.linspace(0, 2 * PI, 13)]
        add(kit.sweep('hang', ring, 0.0011, 5, M['cap'], caps=False), True)
    # ---- the elastic keeper over them: down to the panel between the sticks
    def h(x): return 0.0030 + max([math.sqrt(max(0.0, (R + 0.0012) ** 2 - (x - xs) ** 2)) + R - 0.0012 if abs(x - xs) < R + 0.0012 else 0.0 for xs in XS])
    xs = np.linspace(XS[0] - 0.0120, XS[-1] + 0.0120, 41)
    for ly in (-0.014, 0.014):
        add(kit.strip('keeper', [at(x, ly, h(x)) for x in xs], [NV] * len(xs), kit.band_profile(0.0160, 0.0014, 0.35, 0.0), M['web']))
    # ---- the strobe, standing on the origin: a hook-and-loop pad, a base, the body, a switch, the dome
    add(kit.rbox('pad', (0.034, 0.0020, 0.046), TM((0, 0.0010, 0)), 0.0008, 1, M['hook']), False, True)
    add(kit.rbox('strobe', (0.030, 0.0150, 0.041), TM((0, 0.0095, 0)), 0.0035, 3, M['body']), False, True)
    add(kit.cylinder('dome', 0.0098, 0.0085, 14, TM((0, 0.0200, -0.0060)), 0.0040, 3, M['lens']), False, True)
    add(kit.rbox('switch', (0.0080, 0.0040, 0.0100), TM((0, 0.0186, 0.0120)), 0.0014, 1, M['cap']), True, True)
    for s in (-1, 1): add(kit.rbox('rib', (0.0016, 0.0100, 0.0340), TM((s * 0.0153, 0.0090, 0)), 0.0006, 1, M['cap']), True, True)
    return parts

def weights(p): return {'head': 1.0} if p[1] < 0.5 else {'chest': 1.0}

AT = (-0.05, 1.405, -0.15)
V = [('front', (-0.05, 1.46, -0.70), AT, 85), ('threequarter', (0.32, 1.52, -0.60), AT, 85), ('strobe', (0.22, 0.20, -0.30), (0, 0.012, 0), 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-chemlights', V, AT, None, nations=()); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-chemlights-fast', V, (800, 800), 24); return
    ak.finish(NAME, lo, weights, tex=256, density={}, lod1=600, lod2=160, nations=(), opt='strobe')
    ak.preview(NAME, 'acc-chemlights', V, AT, None, nations=())

main()
