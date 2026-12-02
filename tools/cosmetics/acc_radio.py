# The Radio accessory (chest slot, worn on the left of the chest): a hand-held tactical radio in an open-top nylon
# pouch with a retention strap and buckle over its top; a volume knob, an antenna socket and a flexible whip antenna
# that leans forward and outward, clear of the helmet; an accessory plug on its inner side and a ribbed cable to a
# push-to-talk box with a large rubber button clipped to the chest beside it. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_radio.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_radio.glb (meshes _lod0 / _lod1 / _lod2, one baked material) and acc_radio_extro.webp
# (the pouch in Extro's colour). Skinned to the chest. Modelled in game space on the Fleet fatigues' plate carrier (its
# front 0.172 m in front of the body's axis there); the game moves it back or forward for the other uniforms
# (js/units/v2/gear.js 'acc.radio' `chest`, human.js addAcc).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_radio'
PI = math.pi
REF = 0.172
CHEST = {'drysuit': 0.143, 'heavy_suit': 0.167}      # (the same numbers as gear.js `chest`)
RX, RY, YAW = -0.100, 1.350, 0.22
RM = TM((RX, RY, -REF), (0, PI + YAW, 0))            # local: x outward (the wearer's left), y up, z out from the chest
RT = lambda pos, rot=(0, 0, 0): RM @ TM(pos, rot)
P = lambda x, y, z=0.0: RM @ Vector((x, y, z))
D = lambda x, y, z=0.0: (RM.to_3x3() @ Vector((x, y, z))).normalized()
ZR = 0.0215                                           # the radio's middle plane out from the pouch's back
PTT = Vector((-0.047, 1.408, -0.1700))                # the push-to-talk box (game space)

def mats():
    M = {}
    M['radio'] = ak.m_rubber('radio', 0x1e211e, ('Z', 0.0034), 0.12, (0.45, 0.6))
    M['plastic'] = ak.m_plastic('plastic', 0x191b1c)
    M['knob'] = ak.m_rubber('knob', 0x141516, ('X', 0.0022), 0.1, (0.45, 0.6))
    M['rubber'] = ak.m_rubber('rubber', 0x101112, None, 0.15)
    M['cable'] = ak.m_rubber('cable', 0x111213, None, 0.1, (0.5, 0.65))
    M['metal'] = ak.m_metal('metal', (0.10, 0.105, 0.11), (0.22, 0.225, 0.23))
    M['nylon'] = ak.m_cloth('nylon', 0x46505a, 0x2c352d, 0.0026)
    M['web'] = ak.m_cloth('web', 0x343b42, 0x1c211f, 0.0018)
    M['bind'] = ak.m_cloth('bind', 0x262b31, 0x151918, 0.0015)
    M['button'] = ak.m_rubber('button', 0x7a2018, None, 0.1, (0.5, 0.65))
    return M

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    # ---- the radio: body, a raised top, the volume knob, the antenna socket and the whip
    add(kit.rbox('body', (0.0560, 0.1280, 0.0340), RT((0, 0.008, ZR)), 0.0050, 3, M['radio']))
    add(kit.rbox('top', (0.0500, 0.0060, 0.0290), RT((0, 0.0745, ZR)), 0.0020, 1, M['plastic']))
    add(kit.rbox('display', (0.0300, 0.0160, 0.0020), RT((-0.004, 0.0520, ZR + 0.0172)), 0.0006, 1, M['plastic']), True)
    add(kit.cylinder('volume', 0.0078, 0.0130, 16, RT((-0.0170, 0.0840, ZR)), 0.0014, 2, M['knob']))
    add(kit.cylinder('socket', 0.0068, 0.0150, 12, RT((0.0185, 0.0850, ZR)), 0.0012, 1, M['metal']))
    add(kit.cylinder('spring', 0.0052, 0.0260, 10, RT((0.0185, 0.1050, ZR)), 0.0010, 1, M['rubber']))
    wp = [P(0.0185, 0.116, ZR), P(0.0195, 0.160, ZR + 0.001), P(0.0225, 0.210, ZR + 0.006), P(0.0285, 0.260, ZR + 0.015), P(0.0360, 0.300, ZR + 0.027)]
    wz = kit.bezier_path(wp, 4); add(kit.sweep('whip', wz, [0.0031 - 0.0012 * k / (len(wz) - 1) for k in range(len(wz))], 8, M['rubber'], caps=True))
    add(kit.cylinder('whiptip', 0.0034, 0.0070, 8, kit.frame_y(wz[-1], (wz[-1] - wz[-2])), 0.0014, 1, M['rubber']), True)
    # ---- the pouch: an open-top nylon sleeve round the lower two thirds, a bound mouth, a row of webbing
    ring = lambda y, hx, hz, n: [P(hx * ak.se(math.cos(2 * PI * k / n), 5.0), y, ZR - 0.001 + hz * ak.se(math.sin(2 * PI * k / n), 5.0)) for k in range(n)]
    rows = [(-0.0620, 0.0280, 0.0170), (-0.0570, 0.0308, 0.0196), (0.0, 0.0312, 0.0202), (0.0300, 0.0314, 0.0204)]
    NG = 28; G = np.zeros((len(rows), NG, 3))
    for i, (y, hx, hz) in enumerate(rows): G[i] = [p[:] for p in ring(y, hx, hz, NG)]
    add(kit.from_grid('pouch', G, True, True, True, M['nylon']))
    mp = ring(0.0270, 0.0314, 0.0204, NG); c = P(0, 0.0270, ZR)
    b = kit.ring_strip('mouth', mp, [(p - c) for p in mp], [(-0.0042, -0.0004), (0.0042, -0.0004), (0.0042, 0.0013), (-0.0042, 0.0013)], M['bind']); kit.bevel_mod(b, 0.0006, 1, 40); add(b)
    xs = np.linspace(-0.0285, 0.0285, 9)
    add(kit.strip('webrow', [P(x, -0.0280, ZR + 0.0192 + (0.0012 if k % 4 else 0.0)) for k, x in enumerate(xs)], [D(0, 0, 1)] * 9, kit.band_profile(0.0245, 0.0016, 0.35, 0.0005), M['web']))
    # the retention strap over the radio's top, between the knob and the antenna, and its buckle on the front
    sp = [(0.0, -0.004, ZR + 0.0200), (0.0, 0.040, ZR + 0.0190), (0.0, 0.0700, ZR + 0.0178), (0.0, 0.0790, ZR), (0.0, 0.0700, ZR - 0.0178), (0.0, 0.0300, ZR - 0.0215)]
    sn = [(0, 0, 1), (0, 0, 1), (0, 0.7, 0.7), (0, 1, 0), (0, 0.7, -0.7), (0, 0, -1)]
    add(kit.strip('strap', kit.bezier_path([P(*p) for p in sp], 3), [D(*sn[min(5, k // 3)]) for k in range(16)], kit.band_profile(0.0190, 0.0018, 0.35, 0.0003), M['web']))
    add(kit.rbox('buckle', (0.0250, 0.0190, 0.0060), RT((0, 0.0100, ZR + 0.0232)), 0.0018, 2, M['plastic']))
    # ---- the plug on the inner side, the cable, the push-to-talk box
    add(kit.cylinder('plug', 0.0060, 0.0130, 10, kit.frame_y(P(-0.0320, 0.0560, ZR + 0.002), D(-1, 0, 0)), 0.0012, 1, M['plastic']))
    S = P(-0.0385, 0.0560, ZR + 0.002)
    cp = [S, S + Vector((0.008, -0.010, 0.0)), Vector((-0.060, 1.380, -0.1920)), Vector((-0.052, 1.376, -0.1800)), PTT + Vector((0, -0.0200, -0.0030))]
    cz = kit.bezier_path(cp, 5)
    add(kit.sweep('cable', cz, 0.0026, 8, M['cable'], caps=True, ribs=lambda k, s: 1.0 + 0.22 * math.sin(2 * PI * s / 0.0048)))
    add(kit.rbox('ptt', (0.0320, 0.0420, 0.0170), TM(PTT + Vector((0, 0, -0.0085)), (0, 0.12, 0)), 0.0036, 2, M['plastic']))
    add(kit.cylinder('pttbutton', 0.0105, 0.0040, 16, kit.frame_y(PTT + Vector((0.002, 0.002, -0.0180)), (0.12, 0, -1)), 0.0012, 2, M['button']))
    add(kit.rbox('pttclip', (0.0200, 0.0300, 0.0040), TM(PTT + Vector((0, 0.004, 0.0010))), 0.0010, 1, M['metal']), True)
    return parts

AT = (RX, 1.42, -0.19)
V = [('front', (RX, 1.46, -1.20), AT, 85), ('threequarter', (-0.72, 1.62, -0.92), AT, 85), ('side', (-1.25, 1.5, -0.25), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-radio', V, AT, None); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    ak.fitcheck(lo, ('chest', 'spine'), {'drysuit': ak.chest_move(REF, CHEST['drysuit'], 1.7, 1.8), 'heavy_suit': ak.chest_move(REF, CHEST['heavy_suit'], 1.7, 1.8)})
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-radio-fast', V, (800, 800), 24); return
    ak.finish(NAME, lo, {'chest': 1.0}, tex=512, density={'radio': 1.1, 'nylon': 1.1, 'cable': 0.7, 'rubber': 0.7}, lod1=1000, lod2=260)
    ak.preview(NAME, 'acc-radio', V, AT, None)

main()
