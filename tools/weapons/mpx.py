# Steel Tide: the Aethia submachine gun (arsenal id mpx) -> assets/weapons/mpx.glb
#   blender -b --python tools/weapons/mpx.py [-- --probe --preview <folder>]
# A modern 9 mm submachine gun laid out like a small carbine: a tall flat-sided aluminium upper whose rail runs unbroken
# over a slim slotted handguard, a carbine's lower with its grip, selector and a flared well for a straight smoky
# see-through 30-round magazine, the charging handle at the back of the upper, flip-up iron sights (the `irons`), a short
# rail under the handguard, a bare threaded muzzle under a thread protector, and NO buffer tube: the telescoping stock is
# two rods that slide along the receiver's sides and a slim butt plate with a pad (the `stock`: its own node, drawn out
# here; pushed in it moves forward by ap_stockin). 650 mm drawn out, 500 mm pushed in. No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the top of the pistol grip.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, kit, PI

NAME = 'mpx'
BY = 0.04       # the bore line
RT = 0.083      # the top of the rail
LINE = 0.119    # the iron sight line
UT = 0.0745     # the top of the upper, under the rail: a tall upper, as the real thing's
SLIDE = 0.15    # how far the stock pushes in

def materials():
    gk.surface('pad', (0.014, 0.014, 0.014), 0.86, 0.0, wearcol=(0.04, 0.04, 0.04), wear=0.4, wear_rough=0.7, wear_metal=0.0, grain=(500, 0.3), dust=0.45, pattern=gk.ribs(1, 0.0075, 0.9, 0.0009))
    gk.surface('oliveg', (0.035, 0.042, 0.023), 0.6, 0.0, wearcol=(0.12, 0.135, 0.085), wear=0.5, wear_rough=0.42, wear_metal=0.0, grain=(650, 0.2), pattern=gk.studs(560, 0.55, 0.0006))
    def magt(n):   # smoky see-through polymer with a waffle of ribs; the stacked rounds show faintly through it
        y = gk._axis(n, 1); z = gk._axis(n, 2)
        rounds = n.ramp(n.math('SINE', n.math('MULTIPLY', n.math('ADD', y, n.math('MULTIPLY', z, 0.1)), 2 * PI / 0.0049)), 0, 1, -0.2, 0.7)
        wy = n.ramp(n.math('SINE', n.math('MULTIPLY', y, 2 * PI / 0.0125)), 0, 1, 0.72, 0.94); wz = n.ramp(n.math('SINE', n.math('MULTIPLY', z, 2 * PI / 0.0125)), 0, 1, 0.72, 0.94)
        grid = n.math('MAXIMUM', wy, wz); cav = n.ao(0.008, samples=12)
        col = n.mix(n.math('MULTIPLY', rounds, 0.55), (0.024, 0.021, 0.018), (0.3, 0.2, 0.08)); col = n.mix(grid, col, (0.04, 0.036, 0.03))
        col = n.mix(n.ramp(cav, 0.5, 0, 0.3, 0.9), col, (0.01, 0.008, 0.006))
        return dict(color=col, rough=n.mix(grid, 0.2, 0.42, kind='FLOAT'), metal=n.math('MULTIPLY', n.math('MULTIPLY', rounds, 0.5), n.math('SUBTRACT', 1.0, grid)), normal=n.bump(grid, 0.8, 0.0009))
    gk.MATS['magt'] = kit.material('magt', magt)

def build():
    materials()
    # ---- the upper: tall and flat-sided, ejection port with the bolt inside, the charging handle at the back
    up = side('upper', [(-0.078, 0.023), (-0.078, UT - 0.0085), (-0.07, UT), (0.134, UT), (0.134, 0.023)], 0.03, mat='anod', bevel=0.003, seg=2)
    cut(up, box('port', (0.012, 0.017, 0.058), (0.0155, 0.05, -0.058), mat='steel', bevel=0))
    add(up)
    add(box('bolt', (0.004, 0.0145, 0.056), (0.0088, 0.05, -0.058), mat='bolt', bevel=0.0005), 'bolt')   # the bolt in the ejection port: a part of its own
    add(box('bolt_slot', (0.003, 0.004, 0.018), (0.0098, 0.052, -0.046), mat='steel', bevel=0), 'bolt')
    add(extrude('deflector', [(0.014, -0.012), (0.014, -0.027), (0.0195, -0.0265), (0.0195, -0.02)], 0.04, 0.06, 'xz', mat='anod', bevel=0.0012))
    # the T-shaped charging handle at the back of the upper: a part of its own
    add(box('charge_shaft', (0.012, 0.006, 0.034), (0, UT - 0.0045, 0.07), mat='anod', bevel=0.0008), 'charge')
    add(box('charge', (0.05, 0.0085, 0.012), (0, UT - 0.0065, 0.0875), mat='anod', bevel=0.002), 'charge')
    add(box('charge_latch', (0.009, 0.007, 0.017), (-0.0215, UT - 0.0065, 0.0835), mat='steel', bevel=0.001), 'charge')
    add(rail('rail_top', -0.072, 0.303, RT, base=0.0055))
    for s in (-1, 1):   # the lightening flutes pressed into each side of the upper
        add(box('flute', (0.0014, 0.007, 0.075), (s * 0.0152, 0.0655, -0.01), mat='anod', bevel=0.0006), small=True)
    # ---- the lower: magazine well, guard, trigger, controls on both sides, the grip
    low = side('lower', [(-0.08, 0.023), (-0.08, 0.008), (-0.066, -0.002), (-0.05, -0.004), (-0.012, -0.01), (0.062, -0.01), (0.064, -0.034), (0.07, -0.04), (0.116, -0.046), (0.121, -0.036), (0.124, 0.004), (0.13, 0.01), (0.13, 0.023)], 0.0235, mat='anod', bevel=0.0018, seg=2)
    well = lambda: box('well', (0.0224, 0.11, 0.0376), (0, -0.02, -0.0925), mat='steel', bevel=0)
    cut(low, well()); add(low)
    mw = side('magwell', [(0.066, 0.018), (0.066, -0.0345), (0.071, -0.0405), (0.116, -0.0465), (0.1205, -0.036), (0.122, 0.018)], 0.0282, mat='anod', bevel=0.0018)
    cut(mw, well()); add(mw)
    lip = side('well_lip', [(0.0645, -0.031), (0.0645, -0.0385), (0.0705, -0.0445), (0.1175, -0.0505), (0.1225, -0.04), (0.1225, -0.033)], 0.0318, mat='anod', bevel=0.0016)   # the flared mouth of the well
    cut(lip, well()); add(lip)
    for s in (-1, 1):   # a pressed panel on each side of the well, the reinforcing rib along the bottom of the upper
        add(side('well_panel', [(0.074, 0.006), (0.074, -0.024), (0.112, -0.029), (0.114, 0.006)], 0.0012, s * 0.0142, mat='anod', bevel=0.0005), small=True)
        add(box('upper_rib', (0.0014, 0.0075, 0.19), (s * 0.0152, 0.0295, -0.03), mat='anod', bevel=0.0006), small=True)
    add(side('guard', band([(-0.014, -0.013), (0.0, -0.038), (0.012, -0.0412), (0.05, -0.0412), (0.06, -0.036), (0.064, -0.03)], 0.0028), 0.012, mat='anod', bevel=0.0008))
    add(side('trigger', band([(0.02, -0.008), (0.021, -0.018), (0.0245, -0.027), (0.03, -0.034)], 0.0052, 0.003), 0.0062, mat='steel', bevel=0.0012), small=True)
    for s in (-1, 1):   # selector and magazine button on both sides
        add(cyl('selector_hub', 0.0048, s * 0.0118, s * 0.015, (0.006, 0.008), 'x', 10, 'steel', bevel=0.0005), small=True)
        add(box('selector', (0.0026, 0.0052, 0.019), (s * 0.0158, 0.006, -0.0015), mat='steel', bevel=0.001), small=True)
        add(cyl('mag_button', 0.0046, s * 0.0118, s * 0.0158, (0.002, -0.056), 'x', 10, 'knurl', bevel=0.0006, sy=1.25), small=True)
        add(box('bolt_paddle', (0.0036, 0.011, 0.014), (s * 0.014, 0.014, -0.05 if s < 0 else -0.108), mat='steel', bevel=0.0012), small=True)
    add(cyl('mark_safe', 0.0013, -0.01215, -0.0119, (0.006, -0.0145), 'x', 6, 'white', bevel=0), small=True)
    add(cyl('mark_fire', 0.0013, -0.01215, -0.0119, (0.0165, 0.008), 'x', 6, 'redp', bevel=0), small=True)
    pin('takedown', -0.05, 0.016, 0.0037, 0.01225); pin('pivot', 0.122, 0.016, 0.0037, 0.0143)
    pin('trigger_pin', 0.012, 0.0, 0.002, 0.01225, out=0.0003); pin('hammer_pin', 0.03, 0.0075, 0.002, 0.01225, out=0.0003)
    add(side('grip', [(-0.012, -0.01), (-0.019, -0.028), (-0.0165, -0.036), (-0.0235, -0.048), (-0.0445, -0.105), (-0.0505, -0.1105), (-0.084, -0.1), (-0.0875, -0.092), (-0.069, -0.05), (-0.059, -0.022), (-0.057, -0.003), (-0.066, 0.004), (-0.05, 0.006), (-0.03, -0.004)], 0.03, mat='oliveg', bevel=0.006, seg=3))   # a carbine's raked grip: its foot square to its own axis, a beavertail under the receiver
    # ---- the back of the receiver: no buffer tube; an end plate with the guides the stock's rods run through, a sling loop
    add(extrude('endplate', gk.rrect(-0.0155, 0.006, 0.0155, UT - 0.0105, 0.006), 0.078, 0.086, 'xy', mat='anod', bevel=0.0012))
    add(box('rod_guide', (0.05, 0.015, 0.03), (0, 0.03, 0.071), mat='anod', bevel=0.003))
    add(side('sling_loop', band([(-0.0865, 0.05), (-0.094, 0.044), (-0.094, 0.032), (-0.0865, 0.026)], 0.0026), 0.012, 0.0, mat='steel', bevel=0.0008), small=True)
    # ---- barrel, the slim handguard with its slots, the short rail under it
    add(lathe('barrel', [(-0.12, 0.0085), (-0.3445, 0.0085), (-0.345, 0.0062), (-0.349, 0.0062)], 20, (0, BY), 'z', 'barrel'))
    gk.muzzle_cap(0.345, 0.36, BY)
    # the handguard: as tall as the upper and slimmer than it is tall, slotted on both sides and underneath
    hg = gk.loft('handguard', [(0.1345, 0.02, UT - 0.001, 0.0175), (0.139, 0.0178, UT + 0.0008, 0.0196), (0.299, 0.0178, UT + 0.0008, 0.0196), (0.3035, 0.02, UT - 0.001, 0.0172)], 28, 5.0, 'anod')
    slots = []
    for k in range(3):
        for y in (BY - 0.009, BY + 0.007, BY + 0.023): slots.append(box('slot', (0.05, 0.0062, 0.032), (0, y, -(0.168 + k * 0.047)), mat='steel', bevel=0))
    cut(hg, slots); add(hg)
    add(cyl('hg_liner', 0.0125, -0.145, -0.296, (0, BY + 0.007), 'z', 12, 'barrel', bevel=0), small=True)   # what shows through the slots
    for f in (0.15, 0.166): add(cyl('hg_bolt', 0.003, -0.0118, 0.0118, (BY - 0.022, -f), 'x', 8, 'steel', bevel=0.0005), small=True)
    add(rail('rail_under', 0.196, 0.298, 0.0262, PI, (0, BY), base=0.0045))
    add(cyl('gas_block', 0.0118, -0.29, -0.268, (0, BY), 'z', 12, 'steel', bevel=0.001), small=True)
    # ---- the magazine: thirty rounds, nearly straight, smoky see-through polymer with a floor plate
    rear = [(0.0745, 0.012), (0.0745, -0.05), (0.0765, -0.1), (0.081, -0.15), (0.086, -0.184)]; front = [(0.1105, 0.012), (0.1105, -0.05), (0.1125, -0.098), (0.117, -0.146), (0.122, -0.178)]
    add(side('mag', rear + front[::-1], 0.0214, mat='magt', bevel=0.0016), 'mag')
    add(side('mag_floor', [(0.0825, -0.1815), (0.084, -0.191), (0.127, -0.1835), (0.1255, -0.174)], 0.0246, mat='poly', bevel=0.0012), 'mag')
    # ---- flip-up iron sights (hidden when an optic is fitted)
    gk.rear_sight(-0.05, RT, LINE); gk.front_sight(0.288, RT, LINE)
    # ---- the telescoping stock, drawn out: two rods along the receiver's sides, a slim butt plate with its pad
    for s in (-1, 1):
        add(cyl('stock_rod', 0.0036, 0.062, 0.268, (s * 0.0205, 0.03), 'z', 10, 'steel', bevel=0.0006), 'stock')
    add(box('butt_yoke', (0.05, 0.016, 0.014), (0, 0.03, 0.265), mat='anod', bevel=0.003), 'stock')
    bp = side('butt', [(-0.26, 0.07), (-0.272, 0.07), (-0.276, 0.064), (-0.276, -0.036), (-0.272, -0.042), (-0.262, -0.042), (-0.258, -0.03), (-0.258, 0.058)], 0.03, mat='anod', bevel=0.003, seg=2)
    cut(bp, [box('window', (0.05, 0.03, 0.012), (0, -0.006, 0.267), mat='anod', bevel=0), box('window', (0.05, 0.014, 0.012), (0, 0.054, 0.267), mat='anod', bevel=0)])
    add(bp, 'stock')
    add(side('pad', [(-0.2755, 0.069), (-0.281, 0.065), (-0.282, -0.037), (-0.2755, -0.041)], 0.032, mat='pad', bevel=0.002, seg=2), 'stock')

NODES = {
    'ap_sight': (0, RT, -0.05), 'ap_under': (0, BY - 0.0262, -0.252), 'ap_muzzle': (0, BY, -0.36), 'ap_mag': (0, -0.005, -0.0925),
    'ap_grip_r': ((0.031, -0.085, 0.108), {'grip': 1}), 'ap_grip_l': (0, 0.036, -0.226), 'ap_eject': (0.017, 0.05, -0.058), 'ap_eye': (0, LINE, 0.139),
    'ap_stockin': (0, 0, -SLIDE),
}
AT = (0, 0.0, -0.04)
VIEWS = [(nm, tuple(gk.Vector(AT) + gk.Vector(off) * 1.0), AT, 60) for nm, off in (('right', (1.25, 0.2, -0.25)), ('left', (-1.25, 0.2, -0.25)), ('tq', (-0.85, 0.4, -0.95)))]

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 2048, NODES, ratio1=0.4, tris2=1500, views=VIEWS, size=1.0, at=AT)
if not gk.PROBE:   # the stock pushed in, for the pictures
    for o in gk.bpy.data.objects:
        if o.name.startswith('stock_lod0'): o.location.y += SLIDE
    gk.render(gk.PREVIEW, NAME + '_in', VIEWS[:1] + VIEWS[2:], (1280, 720), 96)
