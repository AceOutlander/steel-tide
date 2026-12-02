# The Sidearm Holster accessory (belt slot, worn on the outside of the right thigh): a drop-leg holster. A moulded
# polymer holster with a rotating retention hood over the back of the slide and a thumb release, bolted to a thigh
# platform; two elastic webbing straps with buckles round the thigh; a webbing drop strap with a quick-release buckle up
# to the belt. A service pistol sits in it: the back of the slide with its rear sight, the frame, a stippled grip with
# a magazine base plate. (The pistol is part of the model: it is not swapped for the pistol chosen in the loadout.)
# Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_sidearm.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_sidearm.glb: meshes _lod0 / _lod1 / _lod2 with two materials on one set of baked textures:
# 'acc_sidearm' (holster, pistol, platform, drop strap) and 'acc_sidearm_opt' (the two thigh straps: the game scales
# them about the thigh's axis per uniform, gear.js 'acc.sidearm' `wrap`, and moves the rest sideways, `out`), and
# acc_sidearm_extro.webp (the webbing in Extro's colour). Skinned to the right thigh; the drop strap blends to the hips.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_sidearm'
PI = math.pi
OX, OY, OZ, CANT = 0.194, 0.795, 0.004, -0.10         # the platform's back, middle height; the muzzle canted a little forward
HM = TM((OX, OY, OZ), (CANT, 0, 0))                   # local: x out from the thigh, y up, z to the rear
HT = lambda pos, rot=(0, 0, 0): HM @ TM(pos, rot)
P = lambda x, y, z=0.0: HM @ Vector((x, y, z))
XC = 0.027                                            # the pistol's middle plane out from the platform's back
THIGH = (0.100, -0.030)                               # the thigh's axis (x, z) the straps go round: gear.js wrap.c
STRAPS = [(0.812, 0.0835, 0.1035), (0.722, 0.0850, 0.1010)]   # height, half width, half depth over the fatigues, plus 3 mm
OUT = {'fatigues': 0.0, 'drysuit': 0.004, 'heavy_suit': 0.005}  # how far out the game moves it per uniform file (gear.js `out`)

def mats():
    M = {}
    M['shell'] = ak.m_plastic('shell', 0x1c1e20, (0.38, 0.55), 1700, 0.3)
    M['plate'] = ak.m_plastic('plate', 0x191b1d, (0.5, 0.66), 1200, 0.2)
    M['slide'] = ak.m_metal('slide', (0.035, 0.036, 0.038), (0.075, 0.077, 0.08), (0.34, 0.5))
    M['frame'] = ak.m_plastic('frame', 0x141516, (0.5, 0.64), 2000, 0.15)
    def grip(n):  # a stippled grip
        v = n.noise(70, 3, 0.5); col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), kit.srgb(0x111213), kit.srgb(0x1b1c1d))
        st = n.voronoi(1100); col = n.mix(n.ramp(st, 0.25, 0.0, 0.0, 0.35), col, (0.0, 0.0, 0.0))
        wear = n.ramp(n.noise(200, 2, 0.6), 0.0, 1.0, 0.66, 0.82); col = n.mix(n.math('MULTIPLY', wear, 0.2), col, (0.16, 0.16, 0.15))
        return dict(color=col, rough=n.ramp(v, 0.6, 0.76, 0.3, 0.7), metal=0.0, normal=n.bump(n.math('MULTIPLY', st, -1.0), 0.7, 0.0006))
    M['grip'] = kit.material('grip', grip)
    M['metal'] = ak.m_metal('metal', (0.10, 0.105, 0.11), (0.22, 0.225, 0.23))
    M['web'] = ak.m_cloth('web', 0x2c333a, 0x23291f, 0.0026)
    M['elastic'] = ak.m_cloth('elastic', 0x242a30, 0x1b2019, 0.0018)
    return M

def build(M):
    parts = []
    def add(o, small=False, strap=False):
        if small: kit.tag(o, 'detail', 1)
        kit.tag(o, 'strap', 1 if strap else 0)
        parts.append(o); return o
    # ---- the thigh platform: a plate with rounded corners, a raised rib, four bolts
    add(kit.rbox('platform', (0.0062, 0.172, 0.108), HT((0.0031, -0.004, 0.004)), 0.0026, 2, M['plate']))
    add(kit.rbox('rib', (0.0040, 0.118, 0.066), HT((0.0074, -0.012, 0.0)), 0.0018, 1, M['plate']))
    for y, z in ((0.064, -0.040), (0.064, 0.048), (-0.076, -0.040), (-0.076, 0.048)):
        add(kit.cylinder('bolt', 0.0046, 0.0030, 8, kit.frame_y(P(0.0070, y, z), (HM.to_3x3() @ Vector((1, 0, 0)))), 0.0008, 1, M['metal']), True)
    # ---- the holster: a moulded shell round the slide and the trigger guard, open at the top
    rows = [(-0.104, 0.0128, 0.0168, 0.000), (-0.098, 0.0170, 0.0215, 0.000), (-0.088, 0.0186, 0.0236, 0.000), (-0.030, 0.0192, 0.0250, 0.001), (0.000, 0.0196, 0.0300, 0.006),
            (0.022, 0.0200, 0.0375, 0.014), (0.040, 0.0202, 0.0390, 0.0155), (0.050, 0.0204, 0.0395, 0.016)]
    NG = 24; G = np.zeros((len(rows), NG, 3))
    for i, (y, hx, hz, dz) in enumerate(rows):
        for k in range(NG):
            ph = 2 * PI * k / NG; G[i, k] = P(XC + hx * ak.se(math.cos(ph), 4.0), y, -0.010 + dz + hz * ak.se(math.sin(ph), 4.0))[:]
    add(kit.from_grid('holster', G, True, True, True, M['shell']))
    add(kit.rbox('mouth', (0.0440, 0.0075, 0.0830), HT((XC, 0.0495, 0.006)), 0.0026, 2, M['shell']))
    add(kit.rbox('spacer', (0.0090, 0.085, 0.040), HT((0.0098, -0.016, -0.004)), 0.0024, 1, M['shell']))
    for y in (-0.050, 0.018):  # the shell's two fixing screws
        add(kit.cylinder('screw', 0.0040, 0.0026, 8, kit.frame_y(P(XC + 0.0196, y, -0.008), (HM.to_3x3() @ Vector((1, 0, 0)))), 0.0007, 1, M['metal']), True)
    # ---- the pistol: the back of the slide, the frame's tang, the grip, the magazine's base plate
    add(kit.rbox('slide', (0.0262, 0.082, 0.0240), HT((XC, 0.084, -0.0200)), 0.0030, 2, M['slide']))
    add(kit.rbox('rearsight', (0.0170, 0.0075, 0.0050), HT((XC, 0.1150, -0.0335)), 0.0010, 1, M['slide']), True)
    add(kit.rbox('framebody', (0.0250, 0.074, 0.0200), HT((XC, 0.080, 0.0010)), 0.0030, 2, M['frame']))
    add(kit.rbox('tang', (0.0200, 0.0140, 0.0200), HT((XC, 0.1190, 0.0090), (0.5, 0, 0)), 0.0040, 2, M['frame']))
    A, Bt = Vector((0.086, 0.012)), Vector((0.112, 0.112))   # (y, z): the grip's axis from the frame to the butt
    d2 = (Bt - A).normalized(); e2 = Vector((-d2.y, d2.x))
    grow = [(-0.06, 0.0118, 0.0230), (0.0, 0.0146, 0.0250), (0.15, 0.0150, 0.0246), (0.4, 0.0150, 0.0250), (0.7, 0.0152, 0.0262), (0.92, 0.0156, 0.0272), (1.0, 0.0150, 0.0266)]
    NH = 20; H = np.zeros((len(grow), NH, 3))
    for i, (t, hx, hy) in enumerate(grow):
        c = A + (Bt - A) * t
        for k in range(NH):
            ph = 2 * PI * k / NH; q = c + e2 * (hy * ak.se(math.cos(ph), 3.0)); H[i, k] = P(XC + hx * ak.se(math.sin(ph), 3.0), q.x, q.y)[:]
    add(kit.from_grid('grip', H, True, True, True, M['grip']))
    bc = Bt + d2 * 0.0035; ang = math.atan2(d2.x, d2.y)
    add(kit.rbox('baseplate', (0.0320, 0.0580, 0.0075), HT((XC, bc.x, bc.y), (-ang, 0, 0)), 0.0026, 2, M['frame']))
    # ---- the retention hood: a bow over the back of the slide on two arms, pivots, and the thumb release
    add(kit.rbox('hood', (0.0400, 0.0120, 0.0340), HT((XC, 0.1310, -0.0180)), 0.0036, 2, M['shell']))
    for s in (-1, 1):
        add(kit.rbox('hoodarm', (0.0040, 0.0760, 0.0170), HT((XC + s * 0.0196, 0.0960, -0.0150)), 0.0016, 1, M['shell']))
        add(kit.cylinder('pivot', 0.0068, 0.0040, 12, kit.frame_y(P(XC + s * 0.0212, 0.0640, -0.0150), (HM.to_3x3() @ Vector((s, 0, 0)))), 0.0010, 1, M['metal']))
    add(kit.rbox('release', (0.0075, 0.0260, 0.0150), HT((0.0030, 0.0700, 0.0240), (0.2, 0, 0)), 0.0022, 2, M['shell']))
    # ---- the drop strap up to the belt: webbing, a quick-release buckle, folded over the belt
    dp = [(OX + 0.0045, 0.874, 0.003), (0.1900, 0.900, 0.002), (0.1800, 0.938, 0.000), (0.1775, 0.980, -0.002), (0.1800, 1.020, -0.004), (0.1815, 1.046, -0.005), (0.1790, 1.0545, -0.005), (0.1700, 1.0565, -0.005), (0.1450, 1.054, -0.005)]
    dn = [(1, 0.1, 0)] * 2 + [(1, -0.1, 0)] * 2 + [(1, 0, 0)] * 2 + [(0.7, 0.7, 0), (0, 1, 0), (0, 1, 0)]
    add(kit.strip('drop', [Vector(p) for p in dp], dn, kit.band_profile(0.042, 0.0024, 0.3, 0.0), M['web']))
    add(kit.rbox('qrbuckle', (0.0070, 0.0340, 0.0480), TM((0.1835, 0.957, -0.001), (0, 0, 0.12)), 0.0022, 2, M['plate']))
    add(kit.rbox('qrtab', (0.0050, 0.0150, 0.0300), TM((0.1870, 0.951, -0.001), (0, 0, 0.12)), 0.0016, 1, M['plate']), True)
    # ---- the two thigh straps: elastic webbing right round the thigh (behind the platform), a buckle at the front
    for y, rx, rz in STRAPS:
        N = 44; c = Vector((THIGH[0], y, THIGH[1])); pts = [Vector((c.x + rx * ak.se(math.cos(2 * PI * k / N), 2.4), y, c.z + rz * ak.se(math.sin(2 * PI * k / N), 2.4))) for k in range(N)]
        s = kit.ring_strip('thighstrap', pts, [(p - c) for p in pts], [(-0.019, -0.0003), (0.019, -0.0003), (0.019, 0.0026), (-0.019, 0.0026)], M['elastic'])
        kit.bevel_mod(s, 0.0007, 1, 40); add(s, False, True)
        f = kit.frame_to((c.x + 0.012, y, c.z - rz - 0.0036), (0.1, 0, -1), (0, 1, 0))
        add(kit.rbox('buckle', (0.036, 0.044, 0.0066), f, 0.0020, 2, M['plate']), False, True)
        add(kit.rbox('buckle_bar', (0.0070, 0.040, 0.0084), f @ TM((0.006, 0, 0.0004)), 0.0012, 1, M['plate']), True, True)
    return parts

def weights(p):  # the drop strap goes over the hip joint: its upper part belongs to the hips
    w = ak.sm((p[1] - 0.885) / 0.085)
    return {'ulegR': 1.0 - w, 'hips': w}

AT = (OX + 0.02, 0.85, 0.01)
V = [('front', (1.15, 0.88, 0.01), AT, 85), ('threequarter', (0.92, 1.12, -0.62), AT, 85), ('rear', (0.86, 1.08, 0.68), AT, 85)]
ARM = ('uarmR', 'larmR', 'handR', 'finR', 'fin2R', 'thumbR')

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-sidearm', V, AT, 'fatigues', ARM); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    rest = lambda co: (co[:, 0] > OX - 0.004) & (co[:, 1] < 1.04)   # (the straps lie on the cloth and the drop strap's end is behind the belt on purpose)
    ak.fitcheck(lo, ('ulegR', 'hips', 'llegR'), {f: ak.side_move(d) for f, d in OUT.items()}, rest)
    if ak.FAST:
        ak.stage(AT, 'fatigues', ARM); ak.shots('acc-sidearm-fast', V, (800, 800), 24); return
    ak.finish(NAME, lo, weights, tex=512, density={'grip': 1.2, 'shell': 1.1, 'elastic': 0.7, 'web': 0.8}, lod1=1400, lod2=320, opt='strap')
    ak.preview(NAME, 'acc-sidearm', V, AT, 'fatigues', ARM)

main()
