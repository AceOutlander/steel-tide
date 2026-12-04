# Steel Tide: the Aethia machine pistol (arsenal id mac11) -> assets/weapons/mac11.glb
#   blender -b --python tools/weapons/mac11.py [-- --probe --preview <folder>]
# A very small open-bolt machine pistol of the pressed-steel box pattern: a slab-sided upper receiver sitting in a
# slightly wider lower, the magazine going up THROUGH the pistol grip and standing well out below it (the `mag`), a
# stamped strip for a trigger guard, a short threaded barrel stub at the front (the muzzle parts screw on it), the round
# cocking knob on TOP of the receiver with a sighting notch through it (the `cock`: a part of its own), the bolt in the
# ejection port on the right (the `bolt`), a webbing strap under the muzzle to hold it down by, a pressed peep plate and
# a blade between two ears for sights (the `irons`), a short rail on top behind the knob for a sight and one under the
# front of the lower for the laser or the flashlight. The wire stock is a part of its own (the `stock`: two rods out of
# the back of the lower and a wire butt): it is drawn only when the stock is fitted (the gun's stock slot).
# 262 mm without the stock, 430 mm with it. No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the gun's origin, which lies over the front strap
# of the grip, level with the underside of the lower receiver (a pistol's origin: it is held as one).
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, PI

NAME = 'mac11'
BY = 0.04        # the bore line
TOP = 0.058      # the top of the upper
RT = 0.064       # the top of the rail
LINE = 0.0705    # the sight line
MUZ = 0.137      # the crown of the barrel stub
RAKE = 0.0893    # the grip's and the magazine's lean, metres back per metre down

def build():
    gk.surface('phos', (0.046, 0.048, 0.047), 0.62, 0.6, wearcol=(0.4, 0.4, 0.41), wear=0.7, grain=(1000, 0.2))                    # grey phosphated pressed steel
    gk.surface('blued', (0.021, 0.024, 0.031), 0.36, 0.8, wearcol=(0.4, 0.41, 0.43), wear=0.55, grain=(1400, 0.07))                 # a blued steel magazine
    gk.surface('web', (0.014, 0.015, 0.013), 0.88, 0.0, wearcol=(0.08, 0.085, 0.065), wear=0.4, wear_rough=0.8, wear_metal=0.0, grain=(400, 0.4), dust=0.4, pattern=gk.ribs(2, 0.0017, 0.7, 0.0004))
    gk.surface('thread', (0.034, 0.035, 0.038), 0.45, 0.75, wearcol=(0.4, 0.4, 0.41), wear=0.5, grain=(1200, 0.1), pattern=gk.ribs(2, 0.0018, 0.9, 0.0006, sharp=True))
    gk.surface('gripr', (0.012, 0.012, 0.013), 0.6, 0.0, wearcol=(0.06, 0.06, 0.06), wear=0.55, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.25), pattern=gk.ribs(1, 0.0055, 0.8, 0.0008))
    # ---- the upper: a plain pressed box; ejection port on the right, the cocking slot along its top
    up = side('upper', [(-0.123, 0.024), (-0.123, TOP), (0.103, TOP), (0.103, 0.024)], 0.031, mat='phos', bevel=0.0022, seg=2)
    cut(up, [box('port', (0.012, 0.017, 0.042), (0.0155, 0.043, -0.012), mat='steel', bevel=0), box('slot', (0.0065, 0.012, 0.05), (0, TOP, -0.05), mat='steel', bevel=0)])
    add(up)
    add(box('bolt', (0.004, 0.015, 0.04), (0.0112, 0.043, -0.012), mat='bolt', bevel=0.0005), 'bolt')
    add(box('bolt_claw', (0.003, 0.004, 0.014), (0.0122, 0.046, -0.024), mat='steel', bevel=0), 'bolt')
    add(cyl('cock_stem', 0.0036, TOP - 0.004, TOP + 0.004, (0, -0.06), 'y', 10, 'steel', bevel=0.0004), 'cock')
    kb = cyl('cock_knob', 0.0085, TOP + 0.003, TOP + 0.0105, (0, -0.06), 'y', 18, 'knurl', bevel=0.0012)
    cut(kb, box('notch', (0.004, 0.007, 0.03), (0, TOP + 0.0105, -0.06), mat='steel', bevel=0)); add(kb, 'cock')
    add(rail('rail_top', -0.1, 0.02, RT, 0.0, (0, 0), 'steel', base=0.003))
    add(box('backplate', (0.027, 0.028, 0.003), (0, 0.041, 0.1235), mat='steel', bevel=0.0008), small=True)
    add(side('sling_eye', band([(-0.1245, 0.052), (-0.133, 0.049), (-0.133, 0.04), (-0.1245, 0.037)], 0.0026), 0.008, 0.0, mat='steel', bevel=0.0008), small=True)
    # ---- the lower: a channel a little wider than the upper, the grip the magazine goes through, the strip guard
    add(side('lower', [(-0.125, 0.0), (-0.125, 0.027), (0.105, 0.027), (0.105, 0.0)], 0.0345, mat='phos', bevel=0.0018, seg=2))
    for s in (-1, 1):
        add(box('seam', (0.0012, 0.003, 0.2), (s * 0.0173, 0.0235, 0.01), mat='phos', bevel=0.0005), small=True)       # the rolled lip the upper sits behind
        add(cyl('rod_boss', 0.0048, 0.1295, 0.124, (s * 0.0125, 0.011), 'z', 10, 'steel', bevel=0.0006), small=True)   # where the stock's rods go in
    gp = side('grip', [(0.003, 0.004), (-0.007, -0.108), (-0.056, -0.108), (-0.046, 0.004)], 0.0305, mat='phos', bevel=0.004, seg=2)
    cut(gp, side('well', [(-0.001, 0.01), (-0.0126, -0.12), (-0.0466, -0.12), (-0.035, 0.01)], 0.0212, mat='steel', bevel=0)); add(gp)
    for s in (-1, 1): add(side('grip_panel', [(-0.003, -0.014), (-0.0105, -0.098), (-0.051, -0.098), (-0.0435, -0.014)], 0.0016, s * 0.0155, mat='gripr', bevel=0.0006))
    add(side('guard', band([(0.066, 0.001), (0.066, -0.028), (0.058, -0.04), (0.01, -0.04), (-0.006, -0.036)], 0.003), 0.017, mat='phos', bevel=0.0008))
    add(side('trigger', band([(0.03, -0.001), (0.031, -0.014), (0.034, -0.024), (0.039, -0.031)], 0.0052, 0.003), 0.0062, mat='steel', bevel=0.0012), small=True)
    add(cyl('selector', 0.0055, -0.0198, -0.0172, (0.013, -0.088), 'x', 12, 'knurl', bevel=0.0006), small=True)
    add(box('selector_tab', (0.002, 0.003, 0.009), (-0.0202, 0.013, -0.088), mat='steel', bevel=0.0005), small=True)
    add(box('safety', (0.008, 0.004, 0.012), (0.009, -0.0015, -0.062), mat='steel', bevel=0.001), small=True)
    add(box('mag_catch', (0.014, 0.015, 0.006), (0, -0.1, 0.0585), mat='steel', bevel=0.0012), small=True)
    pin('pin_front', 0.093, 0.013, 0.003, 0.01725); pin('pin_rear', -0.112, 0.013, 0.003, 0.01725); pin('trigger_pin', 0.03, 0.008, 0.002, 0.01725, out=0.0003); pin('sear_pin', 0.0, 0.012, 0.002, 0.01725, out=0.0003)
    add(rail('rail_under', 0.071, 0.105, 0.0045, PI, (0, 0), 'steel', base=0.003))
    # ---- the barrel: a trunnion plate and a short threaded stub
    add(cyl('trunnion', 0.0132, -0.1025, -0.1105, (0, BY), 'z', 20, 'steel', bevel=0.001))
    add(lathe('barrel', [(-0.105, 0.0079), (-MUZ, 0.0079), (-MUZ, 0.0043), (-MUZ + 0.018, 0.0043)], 20, (0, BY), 'z', 'thread'))
    # ---- the strap under the muzzle: stiff webbing from a bar on the front of the lower, a buckle on it
    add(box('strap_bar', (0.026, 0.006, 0.006), (0, 0.011, -0.1065), mat='steel', bevel=0.0012), small=True)
    add(side('strap', band([(0.105, 0.011), (0.122, 0.0065), (0.14, -0.004), (0.156, -0.022), (0.164, -0.044), (0.1655, -0.064)], 0.0062), 0.02, mat='web', bevel=0.0012))
    add(cyl('strap_buckle', 0.0036, -0.0135, 0.0135, (0.002, -0.131), 'x', 8, 'steel', bevel=0.0006), small=True)
    # ---- the magazine: a straight steel box through the grip, leaning with it
    add(side('mag', [(-0.0029, 0.0), (-0.0029 - RAKE * 0.2, -0.2), (-0.0349 - RAKE * 0.2, -0.2), (-0.0349, 0.0)], 0.0196, mat='blued', bevel=0.0016), 'mag')
    add(side('mag_floor', [(-0.0175, -0.199), (-0.018, -0.2055), (-0.0565, -0.2055), (-0.056, -0.199)], 0.0236, mat='blued', bevel=0.0012), 'mag')
    for s in (-1, 1): add(side('mag_rib', [(-0.021, -0.118), (-0.0275, -0.19), (-0.0335, -0.19), (-0.027, -0.118)], 0.0012, s * 0.0099, mat='blued', bevel=0.0005), 'mag', True)
    # ---- the sights: a peep plate at the back, a blade between two ears at the front
    rs = extrude('rear_sight', [(-0.0105, TOP - 0.002), (0.0105, TOP - 0.002), (0.0105, TOP + 0.009), (0.0065, LINE + 0.0062), (-0.0065, LINE + 0.0062), (-0.0105, TOP + 0.009)], 0.119, 0.122, 'xy', mat='steel', bevel=0.0008)
    cut(rs, cyl('peep', 0.0034, 0.13, 0.11, (0, LINE), 'z', 14, 'steel', bevel=0)); add(rs, 'irons')
    add(side('front_sight', [(0.0935, TOP - 0.001), (0.0935, LINE), (0.0965, LINE), (0.101, TOP - 0.001)], 0.0028, mat='steel', bevel=0.0005), 'irons')
    for s in (-1, 1): add(side('fs_ear', [(0.092, TOP - 0.001), (0.0935, TOP + 0.0145), (0.0995, TOP + 0.0145), (0.103, TOP - 0.001)], 0.002, s * 0.0078, mat='steel', bevel=0.0006), 'irons')
    # ---- the wire stock, drawn out (only shown when it is fitted): two rods, a hinge block, a wire butt
    for s in (-1, 1):
        add(cyl('stock_rod', 0.003, 0.3, 0.11, (s * 0.0125, 0.011), 'z', 8, 'steel', bevel=0.0005), 'stock')
        add(cyl('butt_side', 0.003, 0.016, -0.09, (s * 0.0135, 0.3035), 'y', 8, 'steel', bevel=0.0005), 'stock')
    add(box('stock_hinge', (0.034, 0.011, 0.012), (0, 0.011, 0.2985), mat='steel', bevel=0.002), 'stock')
    for y in (-0.09, 0.016): add(cyl('butt_bar', 0.003, -0.0165, 0.0165, (y, 0.3035), 'x', 8, 'steel', bevel=0.0005), 'stock')

NODES = {
    'ap_sight': (0, RT, 0.05), 'ap_under': (0, -0.0045, -0.09), 'ap_muzzle': (0, BY, -MUZ), 'ap_mag': (0, -0.1, 0.037),
    'ap_grip_r': ((0.031, -0.042, 0.122), {'grip': 1}), 'ap_grip_l': (0.004, -0.085, 0.045), 'ap_eject': (0.018, 0.043, -0.012), 'ap_eye': (0, LINE, 0.4),
}
AT = (0, -0.07, 0.04)
VIEWS = [(nm, tuple(gk.Vector(AT) + gk.Vector(off) * 0.8), AT, 60) for nm, off in (('right', (1.25, 0.2, -0.25)), ('left', (-1.25, 0.2, -0.25)), ('tq', (-0.85, 0.4, -0.95)))]

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 1024, NODES, ratio1=0.35, tris2=600, views=VIEWS, size=0.62, at=AT)
if not gk.PROBE:   # without the stock, for the pictures
    for o in gk.bpy.data.objects:
        if o.name.startswith('stock_lod'): o.hide_render = True
    gk.render(gk.PREVIEW, NAME + '_nostock', VIEWS, (1280, 720), 96)
