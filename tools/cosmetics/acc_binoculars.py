# The Binoculars accessory (chest slot): compact rubber-armoured roof-prism binoculars hanging on the chest from a
# webbing neck strap, lens caps on (two objective caps, a joined rain guard over the eyepieces): two armoured barrels
# with ribbed grip panels, a hinge with two bridges, a knurled focus wheel, strap lugs and sliders, and a strap that
# runs up over the collarbones and round the base of the neck. Fictional design: no maker's marks.
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python tools\cosmetics\acc_binoculars.py [-- --preview <folder>] [--fast | --pictures]
# Writes assets/cosmetics/acc_binoculars.glb (meshes _lod0 / _lod1 / _lod2, one baked material) and
# acc_binoculars_extro.webp (the strap in Extro's webbing colour). Skinned to the chest (the strap behind the neck a
# little to the neck). Modelled in game space where it hangs over the Fleet fatigues' plate carrier (the admin pouch's
# front, 0.202 m in front of the body's axis); the game moves the part below the collarbones back or forward for the
# other uniforms (js/units/v2/gear.js 'acc.binoculars' `chest`, human.js addAcc).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
import kit, acckit as ak
from kit import TM, log

NAME = 'acc_binoculars'
PI = math.pi
REF, Y0, Y1 = 0.202, 1.41, 1.52                      # the chest front it was modelled on; where the game's move fades out
CHEST = {'fatigues': REF, 'drysuit': 0.150, 'heavy_suit': 0.170}   # (the same numbers as gear.js `chest`)
CY, RB = 1.350, 0.0225                               # the middle of the barrels; the armour's radius
BM = TM((0, CY, -(REF + 0.001 + RB)), (0, PI, 0))    # local: x across, y up (eyepieces), z out from the chest
BT = lambda pos, rot=(0, 0, 0): BM @ TM(pos, rot)
P = lambda a, b, c=0.0: BM @ Vector((a, b, c))
AX = 0.033                                           # a barrel's axis from the hinge

def mats():
    M = {}
    def armour(n):  # rubber armour: dark green-black, a fine pebble, a ribbed grip panel on the outer side of each barrel
        s = n.sep(n.coord()); v = n.noise(80, 3, 0.5)
        col = n.mix(n.ramp(v, 0.0, 1.0, 0.3, 0.7), kit.srgb(0x1b211c), kit.srgb(0x2a322b))
        out = n.ramp(n.math('ABSOLUTE', s['X']), 0.0, 1.0, AX + 0.006, AX + 0.012)                 # the outer side
        band = n.math('MULTIPLY', out, n.math('MULTIPLY', n.ramp(s['Z'], 0.0, 1.0, CY - 0.034, CY - 0.030), n.ramp(s['Z'], 1.0, 0.0, CY + 0.012, CY + 0.016)))
        rib = n.math('MULTIPLY', band, n.math('SINE', n.math('MULTIPLY', s['Z'], 2 * PI / 0.0042)))
        col = n.mix(n.ramp(rib, 0.35, 0.0, -1.0, -0.1), col, (0.0, 0.0, 0.0))
        dust = n.ramp(n.noise(150, 2, 0.6), 0.0, 1.0, 0.6, 0.8); col = n.mix(n.math('MULTIPLY', dust, 0.22), col, (0.33, 0.32, 0.29))
        wear = n.ramp(n.noise(260, 2, 0.6, distortion=1.3), 0.0, 1.0, 0.68, 0.82); col = n.mix(n.math('MULTIPLY', wear, 0.25), col, (0.11, 0.13, 0.11))
        dirt = n.math('SUBTRACT', 1.0, n.ao(0.008, False, 12)); col = n.mix(n.math('MULTIPLY', dirt, 0.55), col, (0.02, 0.02, 0.016))
        h = n.math('ADD', n.math('MULTIPLY', n.voronoi(900), -0.45), n.math('MULTIPLY', rib, 0.9))
        return dict(color=col, rough=n.ramp(v, 0.6, 0.78, 0.3, 0.7), metal=0.0, normal=n.bump(h, 0.55, 0.0006))
    M['armour'] = kit.material('armour', armour)
    M['cap'] = ak.m_rubber('cap', 0x121314, None, 0.25, (0.5, 0.68))
    M['cup'] = ak.m_rubber('cup', 0x18191a, ('Z', 0.0028), 0.15)
    M['knurl'] = ak.m_rubber('knurl', 0x1a1b1c, ('X', 0.0021), 0.1, (0.45, 0.6))
    M['metal'] = ak.m_metal('metal', (0.10, 0.105, 0.11), (0.2, 0.205, 0.21), (0.32, 0.5))
    M['web'] = ak.m_cloth('web', 0x2c333a, 0x23291f, 0.0024)
    M['plastic'] = ak.m_plastic('plastic', 0x1a1c1e)
    return M

def build(M):
    parts = []
    def add(o, small=False):
        if small: kit.tag(o, 'detail', 1)
        parts.append(o); return o
    for s in (-1, 1):
        MB = BT((s * AX, 0, 0))
        # the armoured barrel: objective housing, a waist under the fingers, the shoulder up to the eyepiece
        prof = [(0.0226, -0.0500), (0.0232, -0.0485), (0.0232, -0.0440), (0.0225, -0.0425), (RB, -0.0300), (0.0219, -0.0050), (0.0216, 0.0120), (0.0204, 0.0235), (0.0182, 0.0315), (0.0166, 0.0345), (0.0150, 0.0352)]
        o = kit.revolve('barrel', prof, 24, MB, M['armour'], cap0=True, cap1=True); add(o)
        # objective cap: a soft rubber cap pushed over the end, a lip and a pull tab
        cp = [(0.0180, -0.0612), (0.0236, -0.0606), (0.0248, -0.0590), (0.0250, -0.0520), (0.0256, -0.0508), (0.0256, -0.0490), (0.0236, -0.0484)]
        o = kit.revolve('objcap', cp, 24, MB, M['cap'], cap0=True, cap1=True); add(o)
        add(kit.rbox('captab', (0.009, 0.0045, 0.0085), MB @ TM((0, -0.0515, 0.0272)), 0.0014, 1, M['cap']), True)
        # the twist-up eyecup and the rain guard's cup over it
        ec = [(0.0170, 0.0345), (0.0186, 0.0356), (0.0186, 0.0470), (0.0176, 0.0478)]
        add(kit.revolve('eyecup', ec, 22, MB, M['cup'], cap0=True, cap1=True))
        rg = [(0.0196, 0.0452), (0.0210, 0.0462), (0.0212, 0.0590), (0.0200, 0.0606), (0.0150, 0.0612)]
        add(kit.revolve('rainguard', rg, 22, MB, M['cap'], cap0=True, cap1=True))
        # the strap lug on the outer side and the strap's end round it
        add(kit.rbox('lug', (0.0066, 0.0125, 0.0090), BT((s * (AX + RB + 0.0012), 0.0215, 0.0)), 0.0018, 2, M['metal']))
        add(kit.rbox('lugbar', (0.0030, 0.0180, 0.0036), BT((s * (AX + RB + 0.0052), 0.0215, 0.0)), 0.0010, 1, M['metal']), True)
    # the rain guard's flexible bridge between its two cups
    add(kit.rbox('guardbridge', (2 * AX - 0.036, 0.0080, 0.0150), BT((0, 0.0545, 0.0)), 0.0026, 2, M['cap']))
    # the hinge: a shaft between the barrels and two bridges
    add(kit.cylinder('hinge', 0.0078, 0.070, 16, BT((0, -0.004, 0.001)), 0.0016, 2, M['plastic']))
    for b, w in ((0.0165, 0.017), (-0.0270, 0.015)):
        add(kit.rbox('bridge', (2 * AX - 0.030, w, 0.0215), BT((0, b, 0.0012)), 0.0034, 2, M['armour']))
    add(kit.cylinder('hingecap', 0.0060, 0.0030, 14, BT((0, -0.0400, 0.001)), 0.0010, 1, M['metal']), True)
    # the focus wheel on the hinge, in front of the eyepieces
    add(kit.cylinder('focus', 0.0112, 0.0125, 22, BT((0, 0.0345, 0.0040)), 0.0016, 2, M['knurl']))
    # ---- the neck strap: from one lug up over the collarbone, round the base of the neck, down to the other lug
    side = [((0.0632, 1.3745, -0.2255), (0.25, 0.1, -1)), ((0.0640, 1.405, -0.2140), (0.3, 0.25, -1)), ((0.0650, 1.445, -0.1800), (0.3, 0.45, -1)), ((0.0655, 1.485, -0.1300), (0.3, 0.75, -1)),
            ((0.0660, 1.515, -0.0850), (0.3, 1, -0.9)), ((0.0690, 1.534, -0.0530), (0.45, 1, -0.6)), ((0.0880, 1.551, -0.0310), (0.4, 1, -0.3)), ((0.0975, 1.556, 0.0), (0.45, 1, 0)),
            ((0.0985, 1.564, 0.0350), (0.4, 1, 0.3)), ((0.0720, 1.552, 0.0605), (0.45, 0.8, 0.6)), ((0.0420, 1.538, 0.0710), (0.3, 0.6, 0.9))]
    pts = [Vector(p) for p, _ in side] + [Vector((0, 1.529, 0.0742))] + [Vector((-p[0], p[1], p[2])) for p, _ in reversed(side)]
    nrm = [Vector(n) for _, n in side] + [Vector((0, 0.5, 1))] + [Vector((-n[0], n[1], n[2])) for _, n in reversed(side)]
    k = len(pts); bz = kit.bezier_path(pts, 3); idx = np.linspace(0, k - 1, len(bz))
    bn = [nrm[int(math.floor(i))].lerp(nrm[min(k - 1, int(math.floor(i)) + 1)], i - math.floor(i)) for i in idx]
    add(kit.strip('strap', bz, bn, kit.band_profile(0.0125, 0.0021, 0.35, 0.0002), M['web']))
    for s in (-1, 1):
        add(kit.rbox('slider', (0.0185, 0.0125, 0.0050), kit.frame_to((s * 0.0646, 1.428, -0.1955), (s * 0.3, 0.4, -1), (0, 1, 0.4)), 0.0014, 1, M['plastic']))
    return parts

def weights(p):  # the strap behind the neck turns a little with the neck, like the collar under it
    w = 0.35 * ak.sm((p[1] - 1.515) / 0.03) * ak.sm((p[2] + 0.02) / 0.05)
    return {'chest': 1.0 - w, 'neck': w}

AT = (0, 1.40, -0.16)
V = [('front', (0, 1.46, -1.25), AT, 85), ('threequarter', (-0.62, 1.62, -0.98), AT, 85), ('side', (-1.2, 1.5, -0.25), AT, 85)]

def main():
    if ak.PICTURES: ak.preview(NAME, 'acc-binoculars', V, AT, None); return
    kit.reset()
    lo = ak.join(NAME, build(mats()))
    below = lambda co: co[:, 1] < 1.40
    ak.fitcheck(lo, ('chest', 'spine'), {'drysuit': ak.chest_move(REF, CHEST['drysuit'], Y0, Y1), 'heavy_suit': ak.chest_move(REF, CHEST['heavy_suit'], Y0, Y1)}, below)
    ak.fitcheck(lo, ('chest', 'neck', 'spine', 'head'), {'fatigues': None, 'drysuit': ak.chest_move(REF, CHEST['drysuit'], Y0, Y1)}, lambda co: co[:, 1] >= 1.40)
    if ak.FAST:
        ak.stage(AT, None); ak.shots('acc-binoculars-fast', V, (800, 800), 24); return
    ak.finish(NAME, lo, weights, tex=512, density={'armour': 1.15, 'web': 0.8, 'cap': 0.9}, lod1=1300, lod2=300)
    ak.preview(NAME, 'acc-binoculars', V, AT, None)

main()
