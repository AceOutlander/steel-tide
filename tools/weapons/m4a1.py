# Steel Tide: the Extro service carbine (arsenal id m4a1) -> assets/weapons/m4a1.glb
#   blender -b --python tools/weapons/m4a1.py [-- --probe --preview <folder>]
# A 14.5 in carbine: flat-top receiver, free-float four-rail handguard with vents (the gas block and tube show through
# them), six-position stock drawn out, 30-round magazine, flip-up iron sights (the `irons`), a bare threaded muzzle under
# a thread protector. 802 mm from butt pad to crown (840 mm with the flash hider on). No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the top of the pistol grip.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, PI

NAME = 'm4a1'
BY = 0.042      # the bore line
RT = 0.0725     # the top of the rail
LINE = 0.1085   # the iron sight line

def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

def build():
    gk.surface('pad', (0.014, 0.014, 0.014), 0.86, 0.0, wearcol=(0.04, 0.04, 0.04), wear=0.4, wear_rough=0.7, wear_metal=0.0, grain=(500, 0.3), dust=0.45, pattern=gk.ribs(1, 0.0075, 0.9, 0.0009))
    # ---- upper receiver: flat top, ejection port with the bolt carrier inside, open dust cover, deflector, forward assist
    up = side('upper', [(-0.055, 0.023), (-0.055, 0.05), (-0.049, 0.0595), (-0.04, 0.064), (0.142, 0.064), (0.142, 0.023)], 0.026, mat='anod', bevel=0.0028, seg=2)
    cut(up, box('port', (0.012, 0.017, 0.068), (0.0135, 0.044, -0.072), mat='steel', bevel=0))
    add(up)
    add(box('carrier', (0.004, 0.0145, 0.066), (0.0068, 0.044, -0.072), mat='bolt', bevel=0.0005), small=True)
    add(box('carrier_slot', (0.003, 0.004, 0.02), (0.0078, 0.046, -0.058), mat='steel', bevel=0), small=True)
    add(box('cover', (0.0022, 0.02, 0.072), (0.0146, 0.0215, -0.072), mat='steel', bevel=0.0006), small=True)
    add(cyl('cover_rod', 0.0017, -0.112, -0.03, (0.0138, 0.0325), 'z', 6, 'steel', bevel=0), small=True)
    add(box('cover_latch', (0.003, 0.0045, 0.009), (0.0158, 0.0145, -0.072), mat='steel', bevel=0.0005), small=True)
    add(extrude('deflector', [(0.012, -0.006), (0.012, -0.034), (0.0188, -0.033), (0.0188, -0.027)], 0.036, 0.056, 'xz', mat='anod', bevel=0.0012))
    add(cyl('assist', 0.0078, 0.012, 0.05, (0.0165, 0.047), 'z', 10, 'anod', bevel=0.001))
    add(cyl('assist_rod', 0.0058, 0.05, 0.061, (0.0165, 0.047), 'z', 10, 'steel', bevel=0.0005), small=True)
    add(cyl('assist_cap', 0.0074, 0.061, 0.0655, (0.0165, 0.047), 'z', 10, 'knurl', bevel=0.0008), small=True)
    add(box('charge_shaft', (0.012, 0.0055, 0.032), (0, 0.0612, 0.044), mat='anod', bevel=0.0008), small=True)
    add(box('charge', (0.05, 0.0075, 0.012), (0, 0.0585, 0.0605), mat='anod', bevel=0.002))
    add(box('charge_latch', (0.009, 0.006, 0.017), (-0.0215, 0.0585, 0.057), mat='steel', bevel=0.001), small=True)
    add(rail('rail_receiver', -0.052, 0.141, RT, base=0.0055))
    # ---- lower receiver, magazine well, controls
    low = side('lower', [(-0.072, 0.023), (-0.072, 0.012), (-0.064, 0.002), (-0.05, -0.004), (-0.012, -0.01), (0.062, -0.01), (0.064, -0.029), (0.134, -0.039), (0.138, -0.03), (0.141, 0.004), (0.147, 0.01), (0.147, 0.023)], 0.0225, mat='anod', bevel=0.0018, seg=2)
    cut(low, box('well', (0.0229, 0.09, 0.0606), (0, -0.02, -0.0985), mat='steel', bevel=0))
    add(low)
    mw = side('magwell', [(0.066, 0.019), (0.066, -0.0295), (0.134, -0.0395), (0.1375, -0.03), (0.1395, 0.019)], 0.0268, mat='anod', bevel=0.0016)
    cut(mw, box('well', (0.0229, 0.09, 0.0606), (0, -0.02, -0.0985), mat='steel', bevel=0))
    add(mw)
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
    add(side('grip', [(-0.012, -0.01), (-0.019, -0.028), (-0.0165, -0.036), (-0.022, -0.046), (-0.036, -0.103), (-0.076, -0.111), (-0.066, -0.06), (-0.056, -0.022), (-0.054, -0.002), (-0.03, -0.004)], 0.03, mat='grip', bevel=0.006, seg=3))
    # ---- receiver extension and the six-position stock, drawn out
    add(cyl('tube', 0.0147, 0.072, 0.244, (0, BY), 'z', 24, 'anod', bevel=0.001))
    add(box('tube_keel', (0.008, 0.007, 0.16), (0, BY - 0.0172, 0.165), mat='anod', bevel=0.0008))
    add(cyl('castle', 0.0186, 0.072, 0.0815, (0, BY), 'z', 12, 'steel', bevel=0.0008), small=True)
    add(extrude('endplate', gk.rrect(-0.0165, BY - 0.031, 0.0165, BY + 0.0195, 0.012), 0.0695, 0.0722, 'xy', mat='steel', bevel=0.0005), small=True)
    st = side('stock', [(-0.132, 0.062), (-0.296, 0.062), (-0.309, 0.056), (-0.312, 0.04), (-0.312, -0.05), (-0.305, -0.06), (-0.288, -0.06), (-0.176, 0.008), (-0.15, 0.014), (-0.132, 0.019)], 0.035, mat='poly', bevel=0.005, seg=3)
    pocket = [(0.2, 0.012), (0.292, -0.043), (0.292, 0.012)]   # (z, y): the thin web in the stock's lower triangle
    cut(st, [extrude('pk', pocket, 0.004, 0.03, 'zy', mat='poly', bevel=0), extrude('pk', pocket, -0.03, -0.004, 'zy', mat='poly', bevel=0), box('slot', (0.06, 0.016, 0.005), (0, 0.036, 0.3), mat='poly', bevel=0)])
    add(st)
    for f, lo in ((0.25, -0.018), (0.272, -0.031)):   # two webs across the stock's lower triangle
        add(box('stock_web', (0.029, 0.012 - lo + 0.004, 0.003), (0, (0.012 + lo) / 2, f), mat='poly', bevel=0.0008), small=True)
    add(cyl('stock_cup', 0.006, -0.0182, 0.0182, (0.04, 0.295), 'x', 10, 'steel', bevel=0.0008), small=True)
    add(box('fence', (0.0022, 0.012, 0.03), (0.0122, 0.0035, -0.082), mat='anod', bevel=0.001), small=True)
    for f in (0.158, 0.176): add(cyl('hg_bolt', 0.0032, -0.0125, 0.0125, (BY - 0.0235, -f), 'x', 8, 'steel', bevel=0.0005), small=True)
    add(side('sling_loop', band([(-0.0715, 0.012), (-0.078, 0.006), (-0.078, -0.004), (-0.0715, -0.01)], 0.0026), 0.012, -0.019, mat='steel', bevel=0.0008), small=True)
    add(side('latch', [(-0.136, 0.02), (-0.176, 0.01), (-0.177, 0.004), (-0.15, 0.006), (-0.136, 0.012)], 0.016, mat='poly', bevel=0.001), small=True)
    pin('latch_pin', -0.146, 0.027, 0.003, 0.018)
    add(side('pad', [(-0.311, 0.061), (-0.317, 0.057), (-0.318, -0.052), (-0.311, -0.058)], 0.037, mat='pad', bevel=0.002, seg=2))
    # ---- barrel, gas system, handguard with four rails
    add(lathe('barrel', [(-0.135, 0.0092), (-0.398, 0.0092), (-0.4, 0.008), (-0.436, 0.008), (-0.438, 0.009), (-0.474, 0.009), (-0.4745, 0.0062), (-0.478, 0.0062)], 20, (0, BY), 'z', 'barrel'))
    gk.muzzle_cap(0.4745, 0.49, BY)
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
    add(rail('rail_top', 0.15, 0.3855, RT - BY, 0, (0, BY)))
    add(rail('rail_right', 0.166, 0.376, 0.0275, -PI / 2, (0, BY), base=0.0045), small=True)
    add(rail('rail_left', 0.166, 0.376, 0.0275, PI / 2, (0, BY), base=0.0045), small=True)
    add(rail('rail_under', 0.156, 0.3855, 0.0275, PI, (0, BY), base=0.0045), small=True)
    # ---- the magazine: thirty rounds, curved, grey aluminium with two pressed ribs and a floor plate
    rear = [(0.0685, 0.014), (0.0685, -0.045), (0.0685, -0.06), (0.07, -0.085), (0.0735, -0.11), (0.0785, -0.138), (0.085, -0.166)]
    front = [(0.1285, 0.014), (0.1285, -0.045), (0.1285, -0.055), (0.1305, -0.078), (0.134, -0.103), (0.1385, -0.126), (0.145, -0.152)]
    add(side('mag', rear + front[::-1], 0.0222, mat='mag', bevel=0.0016), 'mag')
    for t in (0.3, 0.72):
        add(side('mag_rib', band([lerp(a, b, t) for a, b in zip(rear[1:], front[1:])][:-1] + [lerp((0.0845, -0.16), (0.1435, -0.1465), t)], 0.0075), 0.023, mat='mag', bevel=0.0004), 'mag', True)
    add(side('mag_floor', [(0.0825, -0.1625), (0.0842, -0.1705), (0.1478, -0.1555), (0.146, -0.1475)], 0.0246, mat='mag', bevel=0.001), 'mag')
    # ---- flip-up iron sights (hidden when an optic is fitted)
    gk.rear_sight(-0.036, RT, LINE); gk.front_sight(0.368, RT, LINE)

NODES = {
    'ap_sight': (0, RT, -0.06), 'ap_under': (0, BY - 0.0275, -0.29), 'ap_muzzle': (0, BY, -0.49), 'ap_mag': (0, -0.005, -0.0985),
    'ap_grip_r': ((0.031, -0.085, 0.108), {'grip': 1}), 'ap_grip_l': (0, 0.038, -0.27), 'ap_eject': (0.017, 0.044, -0.075), 'ap_eye': (0, LINE, 0.125),
}

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 2048, NODES, ratio1=0.4, tris2=1500, size=1.25, at=(0, 0.0, -0.09))
