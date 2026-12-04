# Steel Tide: the Extro machine pistol (arsenal id tec9) -> assets/weapons/tec9.glb
#   blender -b --python tools/weapons/tec9.py [-- --probe --preview <folder>]
# A blowback 9 mm machine pistol of the tube-receiver pattern: a long round steel receiver tube with a knurled end cap,
# the ventilated barrel shroud screwed on its front (staggered rows of round holes, the barrel showing through them, a
# knurled thread protector on the muzzle), a one-piece polymer lower that cradles the tube: a small raked pistol grip
# at the very back, the trigger guard, and the magazine well IN FRONT of the guard with a long straight steel magazine
# (the `mag`). The round cocking knob stands out of a slot on the LEFT of the tube (the `cock`: a part of its own), the
# bolt shows in the ejection port on the right (the `bolt`), and the sights are a tiny notch and blade on top of the
# tube (the `irons`: they come off under an optic, which sits on the flat saddle on top). A short rail under the shroud
# takes the laser or the flashlight. 336 mm from the end cap to the muzzle. No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the gun's origin, which lies over the front strap
# of the grip, level with the underside of the lower above the trigger (a pistol's origin: it is held as one).
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, PI

NAME = 'tec9'
BY = 0.034       # the axis of the receiver tube: the bore line
RR = 0.0195      # the tube's radius
RS = 0.0165      # the shroud's radius
TOP = BY + RR    # the top of the tube
LINE = TOP + 0.0068   # the sight line
MUZ = 0.2465     # the muzzle

def spin(ob, deg):
    """turns a part about the bore line"""
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    for v in ob.data.vertices:
        x, y = v.co.x, v.co.z - BY
        v.co.x = x * c - y * s; v.co.z = BY + x * s + y * c
    return ob

def build():
    gk.surface('paint', (0.022, 0.022, 0.024), 0.5, 0.5, wearcol=(0.38, 0.38, 0.39), wear=0.75, grain=(1000, 0.14))                 # black-painted steel tube
    gk.surface('blued', (0.021, 0.024, 0.031), 0.36, 0.8, wearcol=(0.4, 0.41, 0.43), wear=0.55, grain=(1400, 0.07))                 # a blued steel magazine
    gk.surface('gripr', (0.012, 0.012, 0.013), 0.6, 0.0, wearcol=(0.06, 0.06, 0.06), wear=0.55, wear_rough=0.42, wear_metal=0.0, grain=(700, 0.25), pattern=gk.ribs(1, 0.0042, 0.55, 0.0005))
    # ---- the receiver tube: ejection port on the right, the cocking slot on the left, the end cap
    rc = cyl('receiver', RR, 0.088, -0.128, (0, BY), 'z', 32, 'paint', bevel=0.0012)
    cut(rc, [box('port', (0.02, 0.015, 0.04), (0.0165, BY + 0.005, -0.04), mat='steel', bevel=0), box('slot', (0.012, 0.0056, 0.088), (-0.0185, BY + 0.007, -0.012), mat='steel', bevel=0)])
    add(rc)
    add(box('bolt', (0.004, 0.013, 0.038), (0.0088, BY + 0.005, -0.04), mat='bolt', bevel=0.0005), 'bolt')            # the bolt in the ejection port
    add(box('bolt_claw', (0.003, 0.004, 0.014), (0.0098, BY + 0.007, -0.05), mat='steel', bevel=0), 'bolt')
    add(cyl('cock_stem', 0.0032, -0.028, -0.013, (BY + 0.007, -0.047), 'x', 10, 'steel', bevel=0.0004), 'cock')        # the cocking knob on the left
    add(lathe('cock_knob', [(-0.027, 0.0052), (-0.0285, 0.0078), (-0.0375, 0.0078), (-0.0395, 0.006)], 16, (BY + 0.007, -0.047), 'x', 'knurl', bevel=0.0006), 'cock')
    add(cyl('endcap', 0.0206, 0.099, 0.0865, (0, BY), 'z', 32, 'knurl', bevel=0.0018))
    add(cyl('cap_plug', 0.0075, 0.1025, 0.098, (0, BY), 'z', 14, 'steel', bevel=0.001), small=True)
    add(side('sling_eye', band([(-0.0995, BY + 0.006), (-0.109, BY + 0.003), (-0.109, BY - 0.008), (-0.0995, BY - 0.011)], 0.0028), 0.009, 0.0, mat='steel', bevel=0.0008), small=True)
    add(cyl('collar', 0.0207, -0.123, -0.136, (0, BY), 'z', 32, 'knurl', bevel=0.0012))                              # the nut the shroud screws into
    # ---- the ventilated shroud: eight rows of round holes, every other row set half a step along; the barrel inside it
    sh = lathe('shroud', [(-0.134, RS), (-0.238, RS), (-0.238, 0.0136), (-0.134, 0.0136), (-0.134, RS)], 32, (0, BY), 'z', 'paint', False, False)
    holes = []
    for k, deg in enumerate((0, 45, 90, 135)):
        n, f0 = (5, 0.148) if k % 2 == 0 else (4, 0.1575)
        for i in range(n): holes.append(spin(cyl('hole', 0.0046, -0.03, 0.03, (BY, -(f0 + i * 0.019)), 'x', 10, 'paint', bevel=0), deg))
    cut(sh, holes); add(sh)
    add(cyl('shroud_lip', RS + 0.0008, -0.2335, -0.2385, (0, BY), 'z', 32, 'paint', bevel=0.0006), small=True)
    add(lathe('barrel', [(-0.12, 0.0075), (-MUZ, 0.0075), (-MUZ, 0.0046), (-MUZ + 0.016, 0.0046)], 20, (0, BY), 'z', 'barrel'))
    add(cyl('muzzle_nut', 0.0096, -0.2372, -MUZ + 0.001, (0, BY), 'z', 16, 'knurl', bevel=0.0008))
    add(rail('rail_under', 0.15, 0.2, 0.021, PI, (0, BY), 'steel', base=0.0035))
    # ---- the polymer lower: it cradles the tube; magazine well ahead of the trigger guard, the small grip at the back
    fr = side('frame', [(-0.07, 0.027), (0.134, 0.027), (0.134, 0.016), (0.112, 0.004), (0.112, -0.046), (0.068, -0.052), (0.066, -0.012), (0.059, -0.003), (0.0, -0.003), (-0.05, -0.006), (-0.064, 0.002), (-0.07, 0.012)], 0.033, mat='poly', bevel=0.003, seg=2)
    cut(fr, box('well', (0.0222, 0.14, 0.035), (0, -0.03, -0.0885), mat='steel', bevel=0)); add(fr)
    for s in (-1, 1):   # the moulded ribs on the well's sides, a ledge along the lower's flank
        for k in range(3): add(box('well_rib', (0.0014, 0.034, 0.0045), (s * 0.0166, -0.024, -(0.078 + k * 0.011)), mat='poly', bevel=0.0006), small=True)
        add(box('ledge', (0.0014, 0.005, 0.17), (s * 0.0166, 0.019, -0.035), mat='poly', bevel=0.0006), small=True)
    add(side('sling_loop', band([(0.119, 0.012), (0.123, 0.004), (0.131, 0.004), (0.135, 0.012)], 0.0026), 0.0026, -0.0185, mat='steel', bevel=0.0008), small=True)   # the front sling loop, on the left
    add(side('well_lip', [(0.066, -0.043), (0.114, -0.037), (0.114, -0.047), (0.066, -0.053)], 0.036, mat='poly', bevel=0.0014))
    add(side('guard', band([(0.066, -0.016), (0.063, -0.034), (0.054, -0.0425), (0.012, -0.0425), (0.002, -0.036), (-0.004, -0.024)], 0.004), 0.013, mat='poly', bevel=0.0012))
    add(side('trigger', band([(0.03, -0.004), (0.031, -0.016), (0.034, -0.026), (0.039, -0.033)], 0.0052, 0.003), 0.0062, mat='steel', bevel=0.0012), small=True)
    add(box('mag_catch', (0.012, 0.013, 0.005), (0, -0.049, -0.0635), mat='steel', bevel=0.001), small=True)
    pin('takedown', 0.124, 0.021, 0.0032, 0.0166); pin('pin_rear', -0.058, 0.016, 0.0026, 0.0166, out=0.0004); pin('trigger_pin', 0.032, 0.004, 0.002, 0.0166, out=0.0003)
    grip = gk.shell('grip', [(0.004, 0.006, -0.06, 0.0148), (-0.012, 0.002, -0.052, 0.015), (-0.035, -0.004, -0.054, 0.0152), (-0.06, -0.011, -0.0605, 0.0152), (-0.085, -0.018, -0.067, 0.015),
                             (-0.098, -0.0215, -0.0705, 0.0146), (-0.101, -0.0225, -0.0705, 0.0138)], 32, 3.4, 2.6, mat='gripr')
    add(grip)
    # ---- the magazine: a long straight steel box
    add(side('mag', [(0.0715, 0.004), (0.1055, 0.004), (0.1055, -0.176), (0.0715, -0.176)], 0.0205, mat='blued', bevel=0.0018), 'mag')
    add(side('mag_floor', [(0.068, -0.1745), (0.109, -0.1745), (0.109, -0.181), (0.068, -0.181)], 0.0248, mat='blued', bevel=0.0012), 'mag')
    for s in (-1, 1): add(box('mag_rib', (0.0012, 0.112, 0.006), (s * 0.0103, -0.112, -0.0885), mat='blued', bevel=0.0005), 'mag', True)
    # ---- the sights: a notch at the back of the tube and a blade at its front; the flat saddle an optic sits on
    rs = box('rear_sight', (0.016, 0.011, 0.004), (0, TOP + 0.00225, 0.078), mat='steel', bevel=0.0006)
    cut(rs, box('notch', (0.003, 0.006, 0.01), (0, LINE, 0.078), mat='steel', bevel=0)); add(rs, 'irons')
    add(side('front_sight', [(0.113, TOP - 0.002), (0.113, LINE), (0.117, LINE), (0.124, TOP - 0.002)], 0.003, mat='steel', bevel=0.0005), 'irons')
    add(box('sight_base', (0.02, 0.0055, 0.056), (0, TOP - 0.00075, 0.01), mat='steel', bevel=0.001))

NODES = {
    'ap_sight': (0, TOP + 0.002, 0.01), 'ap_under': (0, BY - 0.021, -0.175), 'ap_muzzle': (0, BY, -MUZ), 'ap_mag': (0, -0.075, -0.0885),
    'ap_grip_r': ((0.031, -0.048, 0.118), {'grip': 1}), 'ap_grip_l': (0.004, -0.085, 0.045), 'ap_eject': (0.021, BY + 0.005, -0.04), 'ap_eye': (0, LINE, 0.4),
}
AT = (0, -0.06, -0.085)
VIEWS = [(nm, tuple(gk.Vector(AT) + gk.Vector(off) * 0.68), AT, 60) for nm, off in (('right', (1.25, 0.2, -0.25)), ('left', (-1.25, 0.2, -0.25)), ('tq', (-0.85, 0.4, -0.95)))]

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 1024, NODES, ratio1=0.35, tris2=600, views=VIEWS, size=0.56, at=AT)
