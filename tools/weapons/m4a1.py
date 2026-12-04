# Steel Tide: the Extro service carbine (arsenal id m4a1) -> assets/weapons/m4a1.glb
#   blender -b --python tools/weapons/m4a1.py [-- --probe --preview <folder>]
# A 14.5 in carbine: flat-top receiver, free-float four-rail handguard with vents (the gas block and tube show through
# them), the standard six-position M4 stock drawn out, 30-round magazine, flip-up iron sights (the `irons`), threads under
# a thread protector and over them the A2 flash hider (the `hider`: the game leaves it off when a muzzle device is fitted).
# 802 mm from butt pad to crown, 838 mm with the A2, as the real carbine (item 7: the figures in docs/MODELS.md).
# No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the top of the pistol grip.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, PI

NAME = 'm4a1'
BY = 0.042      # the bore line
RT = 0.0725     # the top of the rail
LINE = 0.1085   # the iron sight line

RAKE = 7.0      # degrees the A2 grip is turned back from the old outline (14 deg): about 21 deg off the vertical
PIV = (-0.035, -0.01)   # (f, y) the top of the grip, where it is turned about

def brail(*a, **k):
    r = rail(*a, **k); r['bev'] = [0.0003, 1, 30.0]; return r   # (item 7: every tooth's edges broken)

def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def rake(pts, deg=RAKE, p=PIV):
    """(f, y) points turned about p so that what is below p moves back (toward the butt)"""
    out = []
    for f, y in pts:
        a = gk.math.radians(deg * min(1.0, max(0.0, (p[1] - y) / 0.03))); c, s = gk.math.cos(a), gk.math.sin(a)
        out.append((p[0] + (f - p[0]) * c + (y - p[1]) * s, p[1] - (f - p[0]) * s + (y - p[1]) * c))
    return out

def finishes():
    """Item 7: each finish its own colour, roughness and metalness (linear), light edge wear. Black hard-anodised
    aluminium (satin), matte black polymer (no shine), parkerised steel (a dry grey-green phosphate), a rubber butt pad,
    a USGI-style magazine in its grey dry-film coat. Grey edges only where a hand or a holster rubs."""
    S = gk.surface
    S('anod', (0.016, 0.016, 0.018), 0.36, 0.6, wearcol=(0.42, 0.43, 0.45), wear=0.45, grain=(1400, 0.05), scuff=0.6)
    S('poly', (0.0085, 0.0085, 0.009), 0.74, 0.0, wearcol=(0.04, 0.04, 0.04), wear=0.5, wear_rough=0.55, wear_metal=0.0, grain=(800, 0.35), scuff=0.25)
    S('grip', (0.008, 0.008, 0.0085), 0.78, 0.0, wearcol=(0.035, 0.035, 0.035), wear=0.4, wear_rough=0.5, wear_metal=0.0, grain=(700, 0.2), pattern=gk.studs(620, 0.55, 0.0006))
    S('steel', (0.031, 0.033, 0.03), 0.66, 0.45, wearcol=(0.33, 0.33, 0.33), wear=0.55, grain=(1700, 0.22), scuff=0.4)
    S('barrel', (0.026, 0.027, 0.026), 0.58, 0.5, wearcol=(0.28, 0.28, 0.28), wear=0.35, grain=(1800, 0.12))
    S('mag', (0.03, 0.031, 0.033), 0.62, 0.35, wearcol=(0.4, 0.41, 0.42), wear=0.35, grain=(1200, 0.1), scuff=0.5)
    S('knurl', (0.03, 0.031, 0.031), 0.6, 0.5, wearcol=(0.34, 0.34, 0.35), wear=0.5, grain=(1300, 0.12), pattern=gk.studs(900, 0.6, 0.0004))

def build():
    finishes()
    gk.surface('pad', (0.009, 0.009, 0.009), 0.9, 0.0, wearcol=(0.03, 0.03, 0.03), wear=0.3, wear_rough=0.8, wear_metal=0.0, grain=(500, 0.3), dust=0.45, pattern=gk.ribs(1, 0.0075, 0.9, 0.0009))
    # ---- upper receiver: flat top, ejection port with the bolt carrier inside, open dust cover, deflector, forward assist
    up = side('upper', [(-0.055, 0.023), (-0.055, 0.05), (-0.049, 0.0595), (-0.04, 0.064), (0.142, 0.064), (0.142, 0.023)], 0.026, mat='anod', bevel=0.0028, seg=2)
    cut(up, box('port', (0.012, 0.017, 0.068), (0.0135, 0.044, -0.072), mat='steel', bevel=0))
    add(up)
    add(box('carrier', (0.004, 0.0145, 0.066), (0.0068, 0.044, -0.072), mat='bolt', bevel=0.0005), small=True)
    add(box('carrier_slot', (0.003, 0.004, 0.02), (0.0078, 0.046, -0.058), mat='steel', bevel=0.0004), small=True)
    add(box('cover', (0.0022, 0.02, 0.072), (0.0146, 0.0215, -0.072), mat='steel', bevel=0.0006), small=True)
    add(cyl('cover_rod', 0.0017, -0.112, -0.03, (0.0138, 0.0325), 'z', 8, 'steel', bevel=0.0003), small=True)
    add(box('cover_latch', (0.003, 0.0045, 0.009), (0.0158, 0.0145, -0.072), mat='steel', bevel=0.0005), small=True)
    add(extrude('deflector', [(0.012, -0.006), (0.012, -0.034), (0.0188, -0.033), (0.0188, -0.027)], 0.036, 0.056, 'xz', mat='anod', bevel=0.0012))
    add(cyl('assist', 0.0078, 0.012, 0.05, (0.0165, 0.047), 'z', 10, 'anod', bevel=0.001))
    add(cyl('assist_rod', 0.0058, 0.05, 0.061, (0.0165, 0.047), 'z', 10, 'steel', bevel=0.0005), small=True)
    add(cyl('assist_cap', 0.0074, 0.061, 0.0655, (0.0165, 0.047), 'z', 10, 'knurl', bevel=0.0008), small=True)
    add(box('charge_shaft', (0.012, 0.0055, 0.032), (0, 0.0612, 0.044), mat='anod', bevel=0.0008), small=True)
    add(box('charge', (0.05, 0.0075, 0.012), (0, 0.0585, 0.0605), mat='anod', bevel=0.002))
    add(box('charge_latch', (0.009, 0.006, 0.017), (-0.0215, 0.0585, 0.057), mat='steel', bevel=0.001), small=True)
    add(brail('rail_receiver', -0.052, 0.141, RT, base=0.0055))
    # ---- lower receiver, magazine well, controls
    low = side('lower', [(-0.072, 0.023), (-0.072, 0.012), (-0.064, 0.002), (-0.05, -0.004), (-0.012, -0.01), (0.062, -0.01), (0.064, -0.029), (0.134, -0.039), (0.138, -0.03), (0.141, 0.004), (0.147, 0.01), (0.147, 0.023)], 0.0225, mat='anod', bevel=0.0018, seg=2)
    cut(low, box('well', (0.0229, 0.09, 0.0606), (0, -0.02, -0.0985), mat='steel', bevel=0))
    add(low)
    mw = side('magwell', [(0.066, 0.019), (0.066, -0.0295), (0.134, -0.0395), (0.1375, -0.03), (0.1395, 0.019)], 0.0268, mat='anod', bevel=0.0016)
    cut(mw, box('well', (0.0229, 0.09, 0.0606), (0, -0.02, -0.0985), mat='steel', bevel=0))
    add(mw)
    fl = side('flare', [(0.0645, -0.0225), (0.064, -0.0305), (0.1355, -0.041), (0.1395, -0.0325)], 0.0296, mat='anod', bevel=0.0012)   # the flared mouth of the well
    cut(fl, box('well', (0.0229, 0.09, 0.0606), (0, -0.02, -0.0985), mat='steel', bevel=0))
    add(fl)
    add(cyl('ring', 0.0178, 0.055, 0.072, (0, BY), 'z', 24, 'anod', bevel=0.0012))
    add(side('guard', band([(-0.014, -0.013), (0.0, -0.038), (0.012, -0.0412), (0.05, -0.0412), (0.06, -0.034), (0.064, -0.018)], 0.0028), 0.012, mat='anod', bevel=0.0008))
    add(side('trigger', band([(0.02, -0.008), (0.021, -0.018), (0.0245, -0.027), (0.03, -0.034)], 0.0052, 0.003), 0.0062, mat='steel', bevel=0.0012), small=True)
    add(cyl('selector_hub', 0.0048, -0.0146, -0.0116, (0.006, 0.008), 'x', 10, 'steel', bevel=0.0005), small=True)
    add(box('selector', (0.0026, 0.0052, 0.019), (-0.0152, 0.006, -0.0015), mat='steel', bevel=0.001), small=True)
    add(cyl('selector_end', 0.0036, 0.0116, 0.0128, (0.006, 0.008), 'x', 8, 'steel', bevel=0.0003), small=True)
    add(cyl('mark_safe', 0.0013, -0.01195, -0.0117, (0.006, -0.0145), 'x', 6, 'white', bevel=0), small=True)
    add(cyl('mark_fire', 0.0013, -0.01195, -0.0117, (0.0165, 0.008), 'x', 6, 'redp', bevel=0), small=True)
    add(box('bolt_catch', (0.003, 0.02, 0.012), (-0.0132, 0.017, -0.079), mat='steel', bevel=0.001), small=True)
    add(box('bolt_paddle', (0.0042, 0.012, 0.015), (-0.0142, 0.0045, -0.079), mat='steel', bevel=0.0012), small=True)
    add(cyl('mag_button', 0.0046, 0.0116, 0.0156, (0.004, -0.0845), 'x', 10, 'knurl', bevel=0.0006, sy=1.25), small=True)
    add(box('mag_catch', (0.002, 0.0065, 0.021), (-0.0127, 0.004, -0.09), mat='steel', bevel=0.0006), small=True)
    pin('takedown', -0.046, 0.016, 0.0037, 0.01175); pin('pivot', 0.14, 0.016, 0.0037, 0.0135)
    pin('trigger_pin', 0.012, 0.0, 0.002, 0.01175, out=0.0003); pin('hammer_pin', 0.03, 0.0075, 0.002, 0.01175, out=0.0003)
    add(side('grip', rake([(-0.012, -0.01), (-0.019, -0.028), (-0.0165, -0.036), (-0.022, -0.046), (-0.0272, -0.066), (-0.0271, -0.075), (-0.031, -0.084), (-0.036, -0.103), (-0.076, -0.111), (-0.066, -0.06), (-0.056, -0.022), (-0.054, -0.002), (-0.03, -0.004)]), 0.03, mat='grip', bevel=0.006, seg=3))
    # ---- receiver extension and the six-position stock, drawn out
    add(cyl('tube', 0.0147, 0.072, 0.244, (0, BY), 'z', 24, 'anod', bevel=0.001))
    add(box('tube_keel', (0.008, 0.007, 0.16), (0, BY - 0.0172, 0.165), mat='anod', bevel=0.0008))
    add(cyl('castle', 0.0186, 0.072, 0.0815, (0, BY), 'z', 12, 'steel', bevel=0.0008), small=True)
    add(extrude('endplate', gk.rrect(-0.0165, BY - 0.031, 0.0165, BY + 0.0195, 0.012), 0.0695, 0.0722, 'xy', mat='steel', bevel=0.0005), small=True)
    st = side('stock', [(-0.130, 0.030), (-0.131, 0.056), (-0.136, 0.0625), (-0.146, 0.0645), (-0.293, 0.0645), (-0.304, 0.0625), (-0.3095, 0.057), (-0.311, 0.045), (-0.311, -0.050), (-0.3075, -0.0595), (-0.300, -0.0635), (-0.289, -0.0635), (-0.178, 0.012), (-0.160, 0.020), (-0.140, 0.024)], 0.035, mat='poly', bevel=0.005, seg=3)
    pocket = [(0.186, 0.020), (0.297, -0.052), (0.297, 0.020)]   # (z, y): the recessed panel in the stock's lower triangle, 3 mm deep a side
    cut(st, [extrude('pk', pocket, 0.0145, 0.03, 'zy', mat='poly', bevel=0), extrude('pk', pocket, -0.03, -0.0145, 'zy', mat='poly', bevel=0), box('slot', (0.06, 0.016, 0.005), (0, 0.036, 0.3), mat='poly', bevel=0)])
    add(st)
    for f, lo in ((0.235, -0.0118), (0.268, -0.0332)):   # two ribs standing across the recessed panel
        add(box('stock_web', (0.0336, 0.020 - lo + 0.002, 0.0028), (0, (0.020 + lo) / 2, f), mat='poly', bevel=0.0008), small=True)
    add(cyl('stock_cup', 0.006, -0.0182, 0.0182, (0.04, 0.295), 'x', 10, 'steel', bevel=0.0008), small=True)
    add(box('fence', (0.0022, 0.012, 0.03), (0.0122, 0.0035, -0.082), mat='anod', bevel=0.001), small=True)
    for f in (0.158, 0.176): add(cyl('hg_bolt', 0.0032, -0.0125, 0.0125, (BY - 0.0235, -f), 'x', 8, 'steel', bevel=0.0005), small=True)
    add(side('sling_loop', band([(-0.0715, 0.012), (-0.078, 0.006), (-0.078, -0.004), (-0.0715, -0.01)], 0.0026), 0.012, -0.019, mat='steel', bevel=0.0008), small=True)
    add(side('latch', [(-0.136, 0.02), (-0.176, 0.01), (-0.177, 0.004), (-0.15, 0.006), (-0.136, 0.012)], 0.016, mat='poly', bevel=0.001), small=True)
    pin('latch_pin', -0.146, 0.027, 0.003, 0.018)
    add(side('pad', [(-0.311, 0.0635), (-0.3175, 0.059), (-0.3185, -0.056), (-0.311, -0.0625)], 0.037, mat='pad', bevel=0.002, seg=2))
    # ---- barrel, gas system, handguard with four rails
    add(lathe('barrel', [(-0.135, 0.0092), (-0.398, 0.0092), (-0.4, 0.008), (-0.436, 0.008), (-0.438, 0.009), (-0.474, 0.009), (-0.4745, 0.0062), (-0.478, 0.0062)], 20, (0, BY), 'z', 'barrel'))
    gk.muzzle_cap(0.4745, 0.49, BY)
    z0, z1 = -0.4745, -0.5195   # the A2: 57 mm long in all, 45 mm of it ahead of the barrel's shoulder, 22.2 mm across, five slots, closed underneath
    a2 = lathe('a2', [(z0, 0.0066), (z0, 0.0108), (z0 - 0.0015, 0.0112), (z1 + 0.0015, 0.0112), (z1, 0.0099), (z1, 0.0066), (z0, 0.0066)], 28, (0, BY), 'z', 'steel', False, False, bevel=0.0004)
    cut(a2, [box('slot', (0.0032, 0.009, 0.026), (0.0095 * gk.math.cos(a), BY + 0.0095 * gk.math.sin(a), -0.4995), (0, 0, a - PI / 2), mat='steel', bevel=0) for a in (PI / 2, PI / 6, 5 * PI / 6, -PI / 6, 7 * PI / 6)])
    add(a2, 'hider')
    add(cyl('a2_washer', 0.0118, -0.4728, -0.4745, (0, BY), 'z', 24, 'steel', bevel=0.0003), 'hider')
    for k in (-1, 1): add(box('a2_flat', (0.0016, 0.012, 0.0075), (k * 0.0108, BY, -0.4795), mat='steel', bevel=0.0004), 'hider', True)   # the wrench flats
    add(cyl('gas_block', 0.0128, -0.352, -0.326, (0, BY), 'z', 12, 'steel', bevel=0.001), small=True)
    add(cyl('gas_tube', 0.0025, -0.335, -0.15, (0, BY + 0.0148), 'z', 6, 'bolt', bevel=0), small=True)
    add(cyl('barrel_nut', 0.0246, -0.151, -0.142, (0, BY), 'z', 24, 'steel', bevel=0.0012))
    hg = lathe('handguard', [(-0.149, 0.0225), (-0.386, 0.0225), (-0.386, 0.0186), (-0.149, 0.0186), (-0.149, 0.0225)], 8, (0, BY), 'z', 'anod', False, False, bevel=0.0009)
    vents = []
    for a in (PI / 4, 3 * PI / 4, -PI / 4, -3 * PI / 4):
        for k in range(5):
            vents.append(box('vent', (0.0075, 0.012, 0.027), (0.021 * gk.math.cos(a), BY + 0.021 * gk.math.sin(a), -(0.172 + k * 0.045)), (0, 0, a - PI / 2), mat='anod', bevel=0))
    cut(hg, vents); add(hg)
    add(lathe('hg_cap', [(-0.3835, 0.0232), (-0.3875, 0.0232), (-0.3875, 0.0178), (-0.3835, 0.0178), (-0.3835, 0.0232)], 8, (0, BY), 'z', 'steel', False, False, bevel=0.0005), small=True)
    for s in (-1, 1): add(cyl('hg_cup', 0.0055, s * 0.0195, s * 0.0226, (BY - 0.0115, -0.158), 'x', 10, 'steel', bevel=0.0006), small=True)   # sling cups at the back of the handguard
    add(brail('rail_top', 0.15, 0.3855, RT - BY, 0, (0, BY)))
    add(brail('rail_right', 0.166, 0.376, 0.0275, -PI / 2, (0, BY), base=0.0045), small=True)
    add(brail('rail_left', 0.166, 0.376, 0.0275, PI / 2, (0, BY), base=0.0045), small=True)
    add(brail('rail_under', 0.156, 0.3855, 0.0275, PI, (0, BY), base=0.0045), small=True)
    # ---- the magazine: thirty rounds, curved, grey aluminium with two pressed ribs and a floor plate
    rear = [(0.0685, 0.014), (0.0685, -0.045), (0.0685, -0.06), (0.07, -0.085), (0.0735, -0.11), (0.0785, -0.138), (0.085, -0.166)]
    front = [(0.1285, 0.014), (0.1285, -0.045), (0.1285, -0.055), (0.1305, -0.078), (0.134, -0.103), (0.1385, -0.126), (0.145, -0.152)]
    add(side('mag', rear + front[::-1], 0.0222, mat='mag', bevel=0.0016), 'mag')
    for t in (0.3, 0.72):
        add(side('mag_rib', band([lerp(a, b, t) for a, b in zip(rear[1:], front[1:])][:-1] + [lerp((0.0845, -0.16), (0.1435, -0.1465), t)], 0.0075), 0.023, mat='mag', bevel=0.0004), 'mag', True)
    add(side('mag_floor', [(0.0825, -0.1625), (0.0842, -0.1705), (0.1478, -0.1555), (0.146, -0.1475)], 0.0246, mat='mag', bevel=0.001), 'mag')
    # ---- flip-up iron sights (hidden when an optic is fitted)
    gk.rear_sight(-0.036, RT, LINE); gk.front_sight(0.368, RT, LINE)

_pc = rake([(-0.05, -0.06)])[0]   # the middle of the palm moves with the raked grip: the wrist moves the same way
GRIP_R = (0.031, -0.085 + _pc[1] + 0.06, 0.108 - (_pc[0] + 0.05) - 0.003)   # (3 mm forward: measured, the middle finger's pad on the raked front strap as before)
NODES = {
    'ap_sight': (0, RT, -0.06), 'ap_under': (0, BY - 0.0275, -0.29), 'ap_muzzle': (0, BY, -0.49), 'ap_mag': (0, -0.005, -0.0985),
    'ap_grip_r': (GRIP_R, {'grip': 1}), 'ap_grip_l': (0, 0.038, -0.27), 'ap_eject': (0.017, 0.044, -0.075), 'ap_eye': (0, LINE, 0.125),
}

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 2048, NODES, ratio1=0.4, tris2=1500, size=1.25, at=(0, 0.0, -0.09))
