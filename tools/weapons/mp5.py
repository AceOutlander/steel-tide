# Steel Tide: the Extro submachine gun (arsenal id mp5) -> assets/weapons/mp5.glb
#   blender -b --python tools/weapons/mp5.py [-- --probe --preview <folder>]
# A 9 mm roller-delayed submachine gun of the classic pattern: a pressed-steel receiver with the round bolt housing along
# its top, the cocking tube running forward over the barrel to a hooded front sight, the cocking handle on the left, a
# drum rear sight (the `irons`), a polymer trigger housing with its grip, a slim handguard with a rail underneath, a
# curved 30-round steel magazine just ahead of the trigger guard, a short rail on the receiver for the sights, and the
# retractable stock: two rods that slide along the receiver's sides and a curved butt plate (the `stock`: its own node,
# drawn out here; pushed in it moves forward by ap_stockin). 693 mm drawn out, 543 mm pushed in. No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the top of the pistol grip.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, PI

NAME = 'mp5'
BY = 0.034      # the bore line
TY = 0.059      # the axis of the bolt housing and the cocking tube above it
RT = 0.0805     # the top of the rail
LINE = 0.0905   # the iron sight line
SLIDE = 0.15    # how far the stock pushes in

def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

def build():
    gk.surface('hguard', (0.013, 0.013, 0.014), 0.58, 0.0, wearcol=(0.07, 0.07, 0.07), wear=0.6, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.3), pattern=gk.ribs(2, 0.0085, 0.8, 0.0008))
    gk.surface('blued', (0.021, 0.024, 0.031), 0.36, 0.8, wearcol=(0.4, 0.41, 0.43), wear=0.55, grain=(1400, 0.07))                 # a blued steel magazine
    gk.surface('paint', (0.022, 0.022, 0.024), 0.5, 0.5, wearcol=(0.38, 0.38, 0.39), wear=0.75, grain=(1000, 0.14))                 # black-painted pressed steel
    # ---- the receiver: flat pressed sides under the round bolt housing, ejection port on the right, the end cap
    rc = side('receiver', [(-0.125, 0.034), (-0.125, 0.06), (0.155, 0.06), (0.155, 0.016), (0.124, 0.012), (-0.088, 0.012)], 0.035, mat='paint', bevel=0.003, seg=2)
    cut(rc, box('port', (0.012, 0.017, 0.056), (0.0165, 0.046, -0.098), mat='steel', bevel=0))
    add(rc)
    hs = cyl('housing', 0.0178, 0.125, -0.155, (0, TY), 'z', 24, 'paint', bevel=0.0012)
    cut(hs, box('port', (0.012, 0.017, 0.056), (0.0165, 0.046, -0.098), mat='steel', bevel=0))
    add(hs)
    add(box('bolt', (0.004, 0.0145, 0.054), (0.0128, 0.046, -0.098), mat='bolt', bevel=0.0005), small=True)
    add(box('bolt_slot', (0.003, 0.004, 0.018), (0.0138, 0.048, -0.086), mat='steel', bevel=0), small=True)
    for s in (-1, 1):   # the pressed ribs along each side, the weld line of the housing
        add(box('rib', (0.0016, 0.006, 0.105), (s * 0.0178, 0.026, 0.045), mat='paint', bevel=0.0007), small=True)
        add(box('rib_f', (0.0016, 0.006, 0.05), (s * 0.0178, 0.026, -0.036), mat='paint', bevel=0.0007), small=True)
    add(extrude('endcap', gk.rrect(-0.0195, 0.029, 0.0195, 0.0785, 0.013), 0.125, 0.137, 'xy', mat='paint', bevel=0.0015))
    add(box('cap_ears', (0.056, 0.016, 0.012), (0, 0.045, 0.131), mat='paint', bevel=0.002))
    add(box('stock_lever', (0.012, 0.007, 0.016), (0, 0.0265, 0.129), mat='steel', bevel=0.0015), small=True)
    add(cyl('sling_stud', 0.0038, -0.0245, -0.0175, (0.068, 0.11), 'x', 8, 'steel', bevel=0.0006), small=True)
    add(cyl('trunnion', 0.0192, -0.118, -0.155, (0, TY), 'z', 24, 'paint', bevel=0.001))
    add(rail('rail_receiver', -0.045, 0.125, RT, base=0.0045))
    for f in (-0.03, 0.045, 0.11):   # the rail's claw clamps
        for s in (-1, 1): add(box('rail_claw', (0.004, 0.009, 0.012), (s * 0.0128, RT - 0.0085, -f), mat='steel', bevel=0.001), small=True)
    # ---- the trigger housing (polymer) with its grip, guard, trigger, selector
    add(side('lower', [(-0.086, 0.015), (0.066, 0.015), (0.066, -0.008), (-0.004, -0.012), (-0.06, -0.012), (-0.086, -0.002)], 0.031, mat='poly', bevel=0.003, seg=2))
    add(side('grip', [(-0.004, -0.01), (-0.014, -0.03), (-0.012, -0.04), (-0.02, -0.052), (-0.037, -0.103), (-0.04, -0.112), (-0.082, -0.1165), (-0.079, -0.1), (-0.07, -0.06), (-0.062, -0.03), (-0.064, -0.01)], 0.031, mat='grip', bevel=0.006, seg=3))
    add(side('grip_cap', [(-0.0385, -0.109), (-0.04, -0.1165), (-0.083, -0.121), (-0.0825, -0.1135)], 0.0325, mat='poly', bevel=0.0015), small=True)
    add(side('guard', band([(-0.002, -0.013), (0.003, -0.04), (0.014, -0.0465), (0.05, -0.0465), (0.06, -0.038), (0.064, -0.012)], 0.003), 0.014, mat='poly', bevel=0.0009))
    add(side('trigger', band([(0.022, -0.01), (0.023, -0.02), (0.0265, -0.029), (0.032, -0.036)], 0.0052, 0.003), 0.0062, mat='steel', bevel=0.0012), small=True)
    add(cyl('selector_hub', 0.0052, -0.0188, -0.0155, (0.004, 0.006), 'x', 10, 'steel', bevel=0.0005), small=True)
    add(box('selector', (0.0028, 0.0055, 0.022), (-0.0195, 0.002, -0.004), (0.25, 0, 0), mat='steel', bevel=0.001), small=True)
    add(cyl('selector_end', 0.004, 0.0155, 0.0168, (0.004, 0.006), 'x', 8, 'steel', bevel=0.0003), small=True)
    for f, m in ((-0.022, 'white'), (-0.012, 'redp'), (-0.002, 'redp')):   # the pictogram marks: safe, single, automatic
        add(cyl('mark', 0.0014, -0.01585, -0.0155, (0.0105, -f), 'x', 6, m, bevel=0), small=True)
    pin('pin_front', 0.06, 0.022, 0.0034, 0.0175); pin('pin_rear', -0.112, 0.044, 0.0034, 0.0175); pin('axle', 0.012, 0.004, 0.002, 0.0155, out=0.0003)
    # ---- the magazine well, the paddle release behind it
    mw = side('magwell', [(0.064, 0.016), (0.064, -0.02), (0.118, -0.0245), (0.1225, -0.014), (0.124, 0.016)], 0.031, mat='paint', bevel=0.0016)
    cut(mw, box('well', (0.0216, 0.09, 0.0372), (0, -0.02, -0.089), mat='steel', bevel=0))
    add(mw)
    add(side('paddle', [(0.052, -0.0125), (0.0635, -0.014), (0.0635, -0.031), (0.056, -0.033)], 0.012, mat='steel', bevel=0.0012), small=True)
    add(cyl('mag_button', 0.004, 0.0155, 0.0185, (-0.006, -0.059), 'x', 10, 'knurl', bevel=0.0006), small=True)
    # ---- the cocking tube over the barrel, its handle on the left, the front sight holder with its hood
    add(cyl('cock_tube', 0.0108, -0.155, -0.318, (0, TY), 'z', 20, 'paint', bevel=0.001))
    add(cyl('cock_cap', 0.0114, -0.318, -0.324, (0, TY), 'z', 12, 'knurl', bevel=0.0008), small=True)
    add(box('cock_slot', (0.003, 0.0055, 0.1), (-0.0098, TY + 0.004, -0.235), (0, 0, -0.5), mat='steel', bevel=0), small=True)
    add(box('cock_notch', (0.003, 0.012, 0.007), (-0.0085, TY + 0.0075, -0.19), (0, 0, -0.5), mat='steel', bevel=0), small=True)
    add(cyl('cock_stem', 0.004, -0.024, -0.008, (TY + 0.006, -0.272), 'x', 8, 'steel', bevel=0.0005), small=True)
    add(cyl('cock_knob', 0.0068, -0.04, -0.023, (TY + 0.006, -0.272), 'x', 12, 'poly', bevel=0.0018, r1=0.0058))
    add(side('sight_holder', [(0.291, BY - 0.0125), (0.291, TY + 0.0125), (0.298, TY + 0.0185), (0.318, TY + 0.0185), (0.322, TY + 0.012), (0.322, BY - 0.0125)], 0.0235, mat='paint', bevel=0.0028, seg=2))
    z = -0.308
    add(lathe('hood', [(z - 0.0065, 0.0122), (z + 0.0065, 0.0122), (z + 0.0065, 0.0098), (z - 0.0065, 0.0098), (z - 0.0065, 0.0122)], 24, (0, LINE), 'z', 'paint', False, False), )
    add(cyl('fs_post', 0.0012, LINE - 0.0105, LINE, (0, z), 'y', 6, 'steel', bevel=0.0))
    for s in (-1, 1): add(cyl('holder_pin', 0.0028, s * 0.0118, s * 0.0128, (BY + 0.013, -0.306), 'x', 8, 'steel', bevel=0), small=True)
    add(cyl('sling_bar', 0.002, -0.0125, -0.0215, (TY - 0.002, -0.2985), 'x', 6, 'steel', bevel=0), small=True)
    add(box('sling_eye', (0.003, 0.014, 0.012), (-0.0215, TY - 0.004, -0.3), mat='steel', bevel=0.001), small=True)
    # ---- barrel with its three lugs, the handguard with the rail under it
    add(lathe('barrel', [(-0.14, 0.0082), (-0.336, 0.0082), (-0.3365, 0.0098), (-0.3445, 0.0098), (-0.345, 0.0075), (-0.3515, 0.0075), (-0.352, 0.0058), (-0.356, 0.0058)], 20, (0, BY), 'z', 'barrel'))
    gk.muzzle_cap(0.352, 0.366, BY)
    add(gk.loft('handguard', [(0.156, 0.006, 0.052, 0.019), (0.164, 0.0045, 0.0525, 0.0218), (0.28, 0.0045, 0.0525, 0.0218), (0.2905, 0.008, 0.052, 0.0185)], 24, 3.4, 'hguard'))
    add(cyl('hg_pin', 0.0032, -0.0228, 0.0228, (0.016, -0.279), 'x', 8, 'steel', bevel=0.0005), small=True)
    add(rail('rail_under', 0.172, 0.284, BY, PI, (0, BY), base=0.0045))
    # ---- the magazine: thirty rounds, curved, blued steel with two pressed ribs and a floor plate
    rear = [(0.0715, 0.012), (0.0715, -0.04), (0.0735, -0.075), (0.0795, -0.11), (0.0885, -0.145), (0.0995, -0.178)]
    front = [(0.1065, 0.012), (0.1065, -0.04), (0.1085, -0.072), (0.1145, -0.105), (0.1235, -0.138), (0.134, -0.168)]
    add(side('mag', rear + front[::-1], 0.0208, mat='blued', bevel=0.0015), 'mag')
    for t in (0.3, 0.7):
        add(side('mag_rib', band([lerp(a, b, t) for a, b in zip(rear[1:], front[1:])], 0.0055), 0.0218, mat='blued', bevel=0.0004), 'mag', True)
    add(side('mag_floor', [(0.0955, -0.1755), (0.0975, -0.184), (0.139, -0.1715), (0.137, -0.163)], 0.0236, mat='blued', bevel=0.001), 'mag')
    # ---- the drum rear sight (hidden when an optic is fitted)
    add(box('rs_base', (0.022, 0.006, 0.026), (0, 0.0775, 0.072), mat='paint', bevel=0.0012), 'irons')
    dr = cyl('rs_drum', 0.0108, 0.0795, 0.0995, (0, 0.072), 'y', 20, 'steel', bevel=0.001)
    cut(dr, [cyl('hole', 0.0031, 0.05, 0.095, (0, LINE), 'z', 12, 'steel', bevel=0), box('vee', (0.005, 0.006, 0.05), (0, 0.1, 0.072), (0, 0, PI / 4), mat='steel', bevel=0)])
    add(dr, 'irons')
    add(cyl('rs_screw', 0.0032, 0.0995, 0.1005, (0, 0.072), 'y', 8, 'knurl', bevel=0), 'irons', True)
    # ---- the retractable stock, drawn out: two rods along the receiver's sides, the fork and the curved butt plate
    for s in (-1, 1):
        add(cyl('stock_rod', 0.004, 0.085, 0.297, (s * 0.0222, 0.045), 'z', 10, 'steel', bevel=0.0006), 'stock')
        add(box('stock_fork', (0.011, 0.02, 0.016), (s * 0.02, 0.045, 0.293), mat='paint', bevel=0.003), 'stock')
    add(side('butt', [(-0.288, 0.083), (-0.3, 0.0875), (-0.3085, 0.07), (-0.3125, 0.04), (-0.312, 0.012), (-0.3065, -0.012), (-0.2975, -0.0285), (-0.287, -0.0265), (-0.2945, -0.01), (-0.2985, 0.014), (-0.2985, 0.045), (-0.2945, 0.07)], 0.033, mat='paint', bevel=0.0035, seg=2), 'stock')
    add(side('butt_web', [(-0.287, 0.062), (-0.2985, 0.062), (-0.2985, 0.028), (-0.287, 0.028)], 0.05, mat='paint', bevel=0.003), 'stock')

NODES = {
    'ap_sight': (0, RT, -0.03), 'ap_under': (0, 0.0, -0.25), 'ap_muzzle': (0, BY, -0.366), 'ap_mag': (0, -0.005, -0.089),
    'ap_grip_r': (0.031, -0.0895, 0.123), 'ap_grip_l': (0, 0.028, -0.228), 'ap_eject': (0.019, 0.046, -0.098), 'ap_eye': (0, LINE, 0.162),
    'ap_stockin': (0, 0, -SLIDE),
}
AT = (0, 0.0, -0.03)
VIEWS = [(nm, tuple(gk.Vector(AT) + gk.Vector(off) * 1.05), AT, 60) for nm, off in (('right', (1.25, 0.2, -0.25)), ('left', (-1.25, 0.2, -0.25)), ('tq', (-0.85, 0.4, -0.95)))]

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 2048, NODES, ratio1=0.4, tris2=1500, views=VIEWS, size=1.05, at=AT)
if not gk.PROBE:   # the stock pushed in, for the pictures
    for o in gk.bpy.data.objects:
        if o.name.startswith('stock_lod0'): o.location.y += SLIDE
    gk.render(gk.PREVIEW, NAME + '_in', VIEWS[:1] + VIEWS[2:], (1280, 720), 96)
