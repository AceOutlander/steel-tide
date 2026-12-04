# Steel Tide: the Aethia bullpup rifle (arsenal id aug) -> assets/weapons/aug.glb
#   blender -b --python tools/weapons/aug.py [-- --probe --preview <folder>]
# A bullpup: olive polymer stock that houses the action behind the grip, the guard that takes the whole hand, an
# aluminium receiver with a long top rail and NO built-in scope, flip-up iron sights (the `irons`), a see-through style
# magazine behind the grip, a short rail under the barrel collar where the folding fore grip would be (the under-barrel
# slot takes a grip), gas cylinder and regulator on the right, cocking handle on the left, a bare threaded muzzle under
# a thread protector. 792 mm from butt pad to crown. No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the top of the pistol grip.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, kit, PI

NAME = 'aug'
BY = 0.05       # the bore line
RT = 0.105      # the top of the rail
LINE = 0.141    # the iron sight line

def materials():
    gk.surface('pad', (0.014, 0.014, 0.014), 0.86, 0.0, wearcol=(0.04, 0.04, 0.04), wear=0.4, wear_rough=0.7, wear_metal=0.0, grain=(500, 0.3), dust=0.45, pattern=gk.ribs(1, 0.0085, 0.9, 0.0009))
    gk.surface('oliveg', (0.035, 0.042, 0.023), 0.6, 0.0, wearcol=(0.12, 0.135, 0.085), wear=0.5, wear_rough=0.42, wear_metal=0.0, grain=(650, 0.2), pattern=gk.studs(560, 0.55, 0.0006))
    def magt(n):   # smoky see-through polymer with a waffle of ribs; the stacked rounds show faintly through it
        y = gk._axis(n, 1); z = gk._axis(n, 2)
        rounds = n.ramp(n.math('SINE', n.math('MULTIPLY', n.math('ADD', y, n.math('MULTIPLY', z, 0.14)), 2 * PI / 0.0057)), 0, 1, -0.2, 0.7)
        wy = n.ramp(n.math('SINE', n.math('MULTIPLY', y, 2 * PI / 0.0125)), 0, 1, 0.72, 0.94); wz = n.ramp(n.math('SINE', n.math('MULTIPLY', z, 2 * PI / 0.0125)), 0, 1, 0.72, 0.94)
        grid = n.math('MAXIMUM', wy, wz); cav = n.ao(0.008, samples=12)
        col = n.mix(n.math('MULTIPLY', rounds, 0.55), (0.028, 0.02, 0.012), (0.3, 0.19, 0.07)); col = n.mix(grid, col, (0.045, 0.034, 0.024))
        col = n.mix(n.ramp(cav, 0.5, 0, 0.3, 0.9), col, (0.01, 0.008, 0.006))
        return dict(color=col, rough=n.mix(grid, 0.2, 0.42, kind='FLOAT'), metal=n.math('MULTIPLY', n.math('MULTIPLY', rounds, 0.5), n.math('SUBTRACT', 1.0, grid)), normal=n.bump(grid, 0.8, 0.0009))
    gk.MATS['magt'] = kit.material('magt', magt)

def build():
    materials()
    # ---- the stock: one olive shell from the butt to the fore-end, ejection port on the right, magazine well behind the grip
    st = gk.loft('stock', [(-0.375, -0.06, 0.08, 0.025), (-0.33, -0.05, 0.081, 0.026), (-0.26, -0.034, 0.083, 0.026), (-0.212, -0.03, 0.084, 0.026), (-0.204, -0.037, 0.084, 0.026),
                           (-0.126, -0.033, 0.086, 0.026), (-0.118, -0.01, 0.086, 0.026), (-0.108, -0.008, 0.086, 0.026), (-0.096, -0.007, 0.062, 0.025), (-0.075, -0.004, 0.062, 0.025),
                           (0.03, 0.002, 0.061, 0.0245), (0.105, 0.007, 0.06, 0.023), (0.145, 0.015, 0.058, 0.022), (0.158, 0.03, 0.052, 0.02)], 28, 3.2, 'olive')
    cut(st, [box('port', (0.012, 0.02, 0.066), (0.0255, 0.068, 0.132), mat='steel', bevel=0), box('well', (0.0236, 0.07, 0.0616), (0, -0.02, 0.1645), mat='steel', bevel=0)])
    add(st)
    add(box('bolt', (0.004, 0.0175, 0.064), (0.018, 0.068, 0.132), mat='bolt', bevel=0.0005), small=True)
    add(box('bolt_slot', (0.003, 0.004, 0.02), (0.019, 0.071, 0.118), mat='steel', bevel=0), small=True)
    add(box('port_cover', (0.004, 0.025, 0.074), (-0.0222, 0.068, 0.132), mat='olive', bevel=0.0006), small=True)
    add(gk.loft('pad', [(-0.387, -0.056, 0.076, 0.0225), (-0.384, -0.06, 0.08, 0.0252), (-0.374, -0.0605, 0.0805, 0.0256)], 20, 3.2, 'pad'))
    add(side('grip', [(-0.004, 0.004), (-0.012, -0.03), (-0.02, -0.075), (-0.026, -0.106), (-0.072, -0.112), (-0.066, -0.07), (-0.058, -0.03), (-0.058, 0.004)], 0.032, mat='oliveg', bevel=0.007, seg=3))
    add(side('guard', band([(0.1, 0.012), (0.098, -0.03), (0.093, -0.07), (0.084, -0.094), (0.07, -0.107), (0.052, -0.1115), (-0.034, -0.1115)], 0.013), 0.032, mat='olive', bevel=0.005, seg=3))
    # moulded lines: the seam in front of the butt plate, a finger channel along each side of the fore-end, a rib along the butt
    add(gk.loft('butt_seam', [(-0.352, -0.0565, 0.0815, 0.0263), (-0.3475, -0.0555, 0.0815, 0.0264)], 28, 3.2, 'olive'), small=True)
    for s in (-1, 1):
        add(gk.loft('channel_lip', [(-0.02, 0.031, 0.0375, 0.0012), (0.0, 0.03, 0.0385, 0.0022), (0.12, 0.03, 0.0385, 0.0022), (0.14, 0.031, 0.0375, 0.0012)], 8, 2.0, 'olive'), small=True).location.x = s * 0.0238
        add(gk.loft('butt_rib', [(-0.34, 0.006, 0.014, 0.0012), (-0.325, 0.005, 0.015, 0.0024), (-0.24, 0.005, 0.015, 0.0024), (-0.225, 0.006, 0.014, 0.0012)], 8, 2.0, 'olive'), small=True).location.x = s * 0.0252
    add(side('swivel_front', band([(0.176, 0.07), (0.176, 0.078), (0.19, 0.078), (0.19, 0.07)], 0.0024), 0.004, -0.0165, mat='steel', bevel=0.0006), small=True)
    add(side('trigger', band([(0.024, 0.004), (0.024, -0.014), (0.027, -0.029), (0.033, -0.04)], 0.0065, 0.004), 0.0095, mat='poly', bevel=0.0015), small=True)
    add(side('mag_catch', [(-0.199, -0.03), (-0.214, -0.03), (-0.217, -0.05), (-0.201, -0.053)], 0.024, mat='poly', bevel=0.002), small=True)
    add(cyl('safety', 0.0058, -0.0272, 0.0262, (0.024, 0.03), 'x', 10, 'poly', bevel=0.0008), small=True)
    add(cyl('safety_dot', 0.0022, -0.0275, -0.027, (0.024, 0.03), 'x', 6, 'redp', bevel=0), small=True)
    add(box('barrel_lock', (0.004, 0.012, 0.017), (-0.0255, 0.04, -0.125), mat='steel', bevel=0.0018), small=True)
    pin('pin_rear', -0.3, 0.03, 0.0055, 0.025); pin('pin_mid', -0.225, 0.048, 0.0045, 0.025); pin('pin_butt', -0.352, 0.0, 0.005, 0.025)
    add(lathe('sling_ring', [(0.0605, 0.0085), (0.0635, 0.0085), (0.0635, 0.0058), (0.0605, 0.0058), (0.0605, 0.0085)], 10, (-0.031, 0.34), 'y', 'steel', False, False), small=True)
    # ---- the receiver housing with its top rail, cocking slide on the left, gas cylinder and regulator on the right
    add(gk.loft('receiver', [(-0.1, 0.05, 0.091, 0.019), (0.158, 0.05, 0.091, 0.019), (0.172, 0.052, 0.085, 0.0165)], 24, 4.5, 'anod'))
    add(side('well_lip', [(-0.1265, -0.024), (-0.1265, -0.0345), (-0.204, -0.0385), (-0.2075, -0.028)], 0.047, mat='olive', bevel=0.0025, seg=2), small=True)
    add(rail('rail_top', -0.098, 0.168, RT, base=0.012))
    for s in (-1, 1):
        for f in (-0.07, 0.03, 0.13): add(cyl('rail_bolt', 0.0026, s * 0.0102, s * 0.0118, (0.095, -f), 'x', 6, 'steel', bevel=0), small=True)
    add(side('guard_lip', [(0.094, -0.094), (0.106, -0.1), (0.108, -0.112), (0.094, -0.117), (0.078, -0.1165)], 0.032, mat='olive', bevel=0.004, seg=2), small=True)
    add(cyl('cock_tube', 0.0085, -0.17, 0.0, (-0.0165, 0.077), 'z', 16, 'anod', bevel=0.001))
    add(box('cock_slot', (0.003, 0.0045, 0.135), (-0.0245, 0.077, -0.085), mat='steel', bevel=0), small=True)
    add(box('cock_stem', (0.012, 0.006, 0.009), (-0.029, 0.077, -0.132), mat='steel', bevel=0.001), small=True)
    add(box('cock_handle', (0.008, 0.024, 0.013), (-0.0365, 0.084, -0.132), mat='poly', bevel=0.003, seg=2), small=True)
    add(cyl('gas_cyl', 0.0085, -0.242, -0.06, (0.0165, 0.067), 'z', 16, 'anod', bevel=0.001))
    add(cyl('gas_knob', 0.0098, -0.256, -0.242, (0.0165, 0.067), 'z', 12, 'knurl', bevel=0.001), small=True)
    add(box('gas_bridge', (0.014, 0.016, 0.03), (0.011, 0.061, -0.222), mat='steel', bevel=0.002))
    # ---- barrel, collar, gas block, the rail under the collar
    add(lathe('barrel', [(-0.165, 0.0105), (-0.25, 0.0098), (-0.3895, 0.0086), (-0.39, 0.0062), (-0.393, 0.0062)], 20, (0, BY), 'z', 'barrel'))
    gk.muzzle_cap(0.39, 0.405, BY)
    add(cyl('collar', 0.0148, -0.2, -0.172, (0, BY), 'z', 20, 'steel', bevel=0.0012))
    add(cyl('gas_block', 0.0135, -0.24, -0.203, (0, BY), 'z', 20, 'steel', bevel=0.0012))
    add(rail('rail_under', 0.172, 0.242, 0.032, PI, (0, BY), base=0.014))
    # ---- the magazine: thirty rounds behind the grip
    rear = [(-0.1945, 0.0), (-0.1945, -0.06), (-0.1925, -0.1), (-0.187, -0.148)]; front = [(-0.1345, 0.0), (-0.1345, -0.06), (-0.1325, -0.1), (-0.1275, -0.141)]
    add(side('mag', rear + front[::-1], 0.0228, mat='magt', bevel=0.0016), 'mag')
    add(side('mag_floor', [(-0.19, -0.1455), (-0.1885, -0.1535), (-0.1245, -0.146), (-0.126, -0.138)], 0.0256, mat='poly', bevel=0.0012), 'mag')
    # ---- flip-up iron sights (hidden when an optic is fitted)
    gk.rear_sight(-0.082, RT, LINE); gk.front_sight(0.15, RT, LINE)

NODES = {
    'ap_sight': (0, RT, -0.02), 'ap_under': (0, BY - 0.032, -0.207), 'ap_muzzle': (0, BY, -0.405), 'ap_mag': (0, -0.01, 0.1645),
    'ap_grip_r': ((0.031, -0.085, 0.103), {'grip': 1}), 'ap_grip_l': (0, 0.028, -0.207), 'ap_eject': (0.027, 0.068, 0.13), 'ap_eye': (0, LINE, 0.17),
}

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 2048, NODES, ratio1=0.4, tris2=1500, size=1.2, at=(0, 0.0, 0.0))
