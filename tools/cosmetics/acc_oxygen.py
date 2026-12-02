# The Oxygen Tank and the Dual Oxygen Tank accessories (back slot), from one script:
#   Oxygen Tank: a single brushed-metal cylinder in a rubber boot on a backplate, held by two cam bands with buckles; a
#     valve with a rubber handwheel, a first-stage regulator on it, and a hose over the right shoulder to a second
#     stage (a round regulator with a mouthpiece) clipped on the chest.
#   Dual Oxygen Tank (-- --dual): twin yellow cylinders, a band round each pair with a centre bolt block, a manifold
#     bar between the two valves with an isolator knob, the first stage in the middle, the same hose and second stage.
# Both have a webbing harness: shoulder straps over the shoulders with adjusters and tails, and a chest strap with a
# buckle. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_oxygen.py [-- --dual] [--preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_oxygen.glb or acc_dualoxygen.glb (meshes _lod0 / _lod1 / _lod2, one baked material) and
# the Extro colourway (_extro.webp: the webbing). Skinned to the chest. Modelled in game space for a back 0.178 m behind
# the body's axis and a chest front 0.168 m in front of it; the game moves the set to each uniform's back and the
# straps' ends and the second stage to its chest (js/units/v2/gear.js 'acc.oxygen' / 'acc.dualoxygen' `chest`).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

DUAL = '--dual' in ak.ARGS
NAME = 'acc_dualoxygen' if DUAL else 'acc_oxygen'
PIC = 'acc-dualoxygen' if DUAL else 'acc-oxygen'
PI = math.pi
Z0, ZF = 0.180, 0.168
R = 0.056 if DUAL else 0.070
XS = (-0.062, 0.062) if DUAL else (0.0,)
ZT = Z0 + 0.014 + R            # the tanks' axis behind the backplate
YV = 1.512                     # the valves' height

def mats():
    M = {}
    if DUAL: M['tank'] = ak.m_plastic('tank', 0xc9a81a, (0.34, 0.5), 2200, 0.3)
    else:
        def alu(n):  # brushed aluminium: fine rings round the cylinder, scuffs
            s = n.sep(n.coord()); v = n.noise(200, 3, 0.6); br = n.noise(6, 2, 0.5, vec=None)
            col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), (0.30, 0.315, 0.33), (0.44, 0.455, 0.47))
            ring = n.math('SINE', n.math('MULTIPLY', s['Z'], 2 * PI / 0.0016))
            dirt = n.math('SUBTRACT', 1.0, n.ao(0.012, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.6), col, (0.06, 0.06, 0.055))
            return dict(color=col, rough=n.ramp(v, 0.4, 0.56, 0.3, 0.7), metal=1.0, normal=n.bump(ring, 0.12, 0.0003))
        M['tank'] = kit.material('tank', alu)
    M['boot'] = ak.m_rubber('boot', 0x141516, ('Z', 0.0080), 0.2)
    M['plate'] = ak.m_plastic('plate', 0x1b1d1f, (0.45, 0.62), 1300, 0.25)
    M['band'] = ak.m_cloth('band', 0x23282d, 0x1a1e1a, 0.0018, 0.1)
    M['chrome'] = ak.m_metal('chrome', (0.42, 0.43, 0.44), (0.62, 0.63, 0.64), (0.18, 0.34))
    M['knob'] = ak.m_rubber('knob', 0x141516, ('Y', 0.0045), 0.1, (0.5, 0.65))
    M['hose'] = ak.m_rubber('hose', 0x111213, None, 0.12, (0.45, 0.6))
    M['web'] = ak.m_cloth('web', 0x343b42, 0x1c211f, 0.0020)
    M['buckle'] = ak.m_metal('buckle', (0.16, 0.165, 0.17), (0.3, 0.305, 0.31), (0.34, 0.5))
    return M

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    # ---- the backplate
    add(kit.rbox('backplate', (0.215 if DUAL else 0.190, 0.340, 0.012), TM((0, 1.275, Z0 + 0.006)), 0.0050, 2, M['plate']))
    for y in (1.16, 1.39):
        add(kit.rbox('saddle', (0.150 if DUAL else 0.095, 0.050, 0.016), TM((0, y, Z0 + 0.018)), 0.0040, 1, M['plate']))
    # ---- the cylinders: a rubber boot, the body, the shoulder and neck, the valve and its handwheel
    for i, x in enumerate(XS):
        TMx = TM((x, 0, ZT))
        prof = [(R * 0.55, 1.118), (R, 1.120), (R, 1.405), (R * 0.97, 1.428), (R * 0.84, 1.452), (R * 0.6, 1.471), (0.0260, 1.482), (0.0200, 1.486), (0.0200, 1.497)]
        add(kit.revolve('tank', prof, 28, TMx, M['tank'], cap0=True, cap1=True))
        boot = [(R * 0.5, 1.060), (R * 0.9, 1.062), (R + 0.0035, 1.072), (R + 0.0035, 1.128), (R + 0.0010, 1.131)]
        add(kit.revolve('boot', boot, 28, TMx, M['boot'], cap0=True, cap1=True))
        add(kit.rbox('valve', (0.0360, 0.0340, 0.0360), TM((x, YV, ZT)), 0.0060, 2, M['chrome']))
        s = (-1 if x < 0 else 1) if DUAL else -1
        add(kit.cylinder('wheel', 0.0200, 0.0220, 18, kit.frame_y((x + s * 0.0300, YV, ZT), (s, 0, 0)), 0.0030, 2, M['knob']))
        add(kit.cylinder('stem', 0.0070, 0.0160, 10, kit.frame_y((x + s * 0.0200, YV, ZT), (s, 0, 0)), 0.0008, 1, M['chrome']), True)
    # ---- the bands: webbing round the cylinders and the plate, a cam buckle on the outer side
    for y in (1.160, 1.390):
        N = 40; pts = []
        if DUAL:  # a stadium round both cylinders
            for k in range(N):
                a = 2 * PI * k / N; cx = XS[1] if math.cos(a) >= 0 else XS[0]; pts.append(Vector((cx + (R + 0.0022) * math.cos(a), y, ZT + (R + 0.0022) * math.sin(a))))
        else: pts = [Vector(((R + 0.0022) * math.cos(2 * PI * k / N), y, ZT + (R + 0.0022) * math.sin(2 * PI * k / N))) for k in range(N)]
        c = Vector((0, y, ZT))
        nr = [Vector((p.x - (0 if not DUAL else (XS[1] if p.x >= 0 else XS[0])), 0, p.z - ZT)) for p in pts]
        b = kit.ring_strip('band', pts, nr, [(-0.022, -0.0005), (0.022, -0.0005), (0.022, 0.0022), (-0.022, 0.0022)], M['band']); kit.bevel_mod(b, 0.0006, 1, 40); add(b)
        add(kit.rbox('cam', (0.0500, 0.0400, 0.0090), TM((0.0, y, ZT + R + 0.0062)), 0.0026, 2, M['buckle']))
        if DUAL: add(kit.rbox('boltblock', (0.0260, 0.0440, 2 * R - 0.02), TM((0, y, ZT)), 0.0040, 1, M['plate']))
    # ---- the first stage (and, for two cylinders, the manifold bar with its isolator knob)
    if DUAL:
        add(kit.cylinder('manifold', 0.0110, XS[1] - XS[0], 14, kit.frame_y((0, YV, ZT), (1, 0, 0)), 0.0010, 1, M['chrome']))
        add(kit.cylinder('isolator', 0.0170, 0.0200, 16, kit.frame_y((0, YV, ZT + 0.0250), (0, 0, 1)), 0.0028, 2, M['knob']))
        FS = Vector((0, YV + 0.0050, ZT - 0.0270)); add(kit.cylinder('firststage', 0.0210, 0.0420, 18, kit.frame_y(FS, (0, 0.3, -1)), 0.0040, 2, M['chrome']))
    else:
        FS = Vector((0.0400, YV, ZT)); add(kit.cylinder('firststage', 0.0215, 0.0460, 18, kit.frame_y(FS, (1, 0, 0)), 0.0040, 2, M['chrome']))
        add(kit.cylinder('yoke', 0.0120, 0.0300, 12, kit.frame_y((0, YV + 0.0300, ZT), (0, 1, 0)), 0.0030, 2, M['knob']))
    # ---- the harness: shoulder straps with adjusters and tails, a chest strap with a buckle
    side = [((0.078, 1.425, Z0 + 0.001), (0, 0.3, 1)), ((0.090, 1.462, 0.1740), (0, 0.5, 1)), ((0.099, 1.493, 0.1320), (0, 0.75, 0.7)), ((0.104, 1.519, 0.0880), (0, 0.9, 0.5)), ((0.106, 1.551, 0.0400), (0, 1, 0.2)),
            ((0.105, 1.558, 0.0), (0, 1, 0)), ((0.101, 1.542, -0.0400), (0, 1, -0.35)), ((0.097, 1.507, -0.0790), (0, 0.8, -0.7)), ((0.099, 1.480, -0.1040), (0, 0.6, -0.85)), ((0.103, 1.440, -0.1250), (0, 0.4, -1)),
            ((0.107, 1.400, -0.1560), (0, 0.4, -1)), ((0.109, 1.360, -ZF - 0.003), (0, 0.15, -1)), ((0.110, 1.325, -ZF - 0.005), (0, 0, -1))]
    for s in (-1, 1):
        pts = [Vector((s * p[0], p[1], p[2])) for p, _ in side]; nr = [Vector(n) for _, n in side]; k = len(pts)
        bz = kit.bezier_path(pts, 3); idx = np.linspace(0, k - 1, len(bz)); bn = [nr[int(math.floor(i))].lerp(nr[min(k - 1, int(math.floor(i)) + 1)], i - math.floor(i)) for i in idx]
        add(kit.strip('shoulder', bz, bn, kit.band_profile(0.0440, 0.0040, 0.4, 0.0006), M['web']))
        add(kit.rbox('adjuster', (0.0520, 0.0260, 0.0075), TM((s * 0.109, 1.372, -ZF - 0.0075), (0.15, 0, 0)), 0.0022, 2, M['buckle']))
        add(kit.rbox('tail', (0.0300, 0.0460, 0.0020), TM((s * 0.111, 1.292, -ZF - 0.0050), (0, 0, s * 0.08)), 0.0008, 1, M['web']), True)
    xs = np.linspace(-0.106, 0.106, 9)
    add(kit.strip('cheststrap', [Vector((x, 1.402, -0.1620 + 0.006 * (x / 0.106) ** 2)) for x in xs], [(0, 0, -1)] * 9, kit.band_profile(0.0260, 0.0020, 0.35, 0.0), M['web']))
    add(kit.rbox('chestbuckle', (0.0420, 0.0300, 0.0070), TM((-0.014, 1.402, -0.1662)), 0.0022, 2, M['buckle']))
    # ---- the hose: from the first stage over the right shoulder along the strap to the second stage on the chest
    S2 = Vector((0.086, 1.335, -ZF - 0.026))
    hp = [FS + Vector((0.020, 0.004, -0.004)), Vector((0.070, YV + 0.020, Z0 + 0.020)), Vector((0.094, 1.535, 0.1300))] + [Vector((p[0] + 0.006, p[1], p[2])) + Vector(n).normalized() * 0.0120 for p, n in side[3:10]]
    hp += [Vector((0.110, 1.405, -0.1730)), Vector((0.104, 1.365, -ZF - 0.022)), S2 + Vector((0.012, 0.014, 0.004))]
    add(kit.sweep('hose', kit.bezier_path(hp, 3), 0.0068, 8, M['hose'], caps=True))
    f2 = kit.frame_y(S2, (0, 0.1, -1))
    add(kit.cylinder('secondstage', 0.0330, 0.0300, 20, f2, 0.0070, 3, M['plate']))
    add(kit.cylinder('purge', 0.0200, 0.0060, 16, f2 @ TM((0, 0.0170, 0)), 0.0020, 2, M['knob']))
    add(kit.rbox('mouthpiece', (0.0380, 0.0200, 0.0220), TM(S2 + Vector((-0.030, 0.002, 0.004)), (0, 0.3, 0)), 0.0060, 2, M['hose']))
    add(kit.rbox('stageclip', (0.0300, 0.0300, 0.0060), TM(S2 + Vector((0, 0, 0.0190))), 0.0016, 1, M['buckle']), True)
    return parts

AT = (0, 1.32, 0.16)
V = [('front', (0.0, 1.42, 1.75), AT, 85), ('threequarter', (-0.95, 1.72, 1.35), AT, 85), ('side', (-1.7, 1.45, 0.1), AT, 85), ('chest', (0.5, 1.6, -1.5), (0, 1.38, 0), 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, PIC, V, AT, None); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    if ak.FAST:
        ak.stage(AT, None); ak.shots(PIC + '-fast', V[:2], (800, 800), 24); return
    ak.finish(NAME, lo, {'chest': 1.0}, tex=512, density={'tank': 1.0, 'web': 0.8, 'hose': 0.7}, lod1=1500, lod2=360)
    ak.preview(NAME, PIC, V, AT, None)

main()
