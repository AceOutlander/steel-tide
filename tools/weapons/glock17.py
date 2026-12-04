# Steel Tide: the Aethia service pistol (arsenal id glock17) -> assets/weapons/glock17.glb
#   blender -b --python tools/weapons/glock17.py [-- --probe --preview <folder>]
# A striker-fired polymer 9 mm: a low flat-sided slide with no hammer behind it, a polymer frame as wide as the slide
# with a one-slot rail under the dust cover, a squared trigger guard, a trigger with a safety blade, a steeply raked
# grip with a hump low on the back strap, a seventeen-round magazine (the `mag`: its base plate closes the grip), fixed
# sights with a white U round the rear notch (the `irons`: an optic takes its place), a threaded barrel under a thread
# protector. 186 mm of slide, 204 mm from the heel of the grip to the slide's nose. No marks, no text.
# Frame: docs/WEAPONS.md. Outlines are (f, y): f = metres forward of the gun's origin, which lies over the front strap
# of the grip, level with the underside of the slide (the back strap and the web of the hand are 5 cm behind it).
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gunkit as gk
from gunkit import side, box, lathe, cyl, band, rail, cut, add, pin, extrude, arc, PI

NAME = 'glock17'
TOP = 0.0218     # the top of the slide
BY = 0.0125      # the bore line
LINE = 0.0272    # the sight line
HW = 0.01275     # half the slide's width
HF = 0.0146      # half the frame's width
F0, F1 = -0.058, 0.128   # the slide's rear face and its nose
MUZ = 0.1415     # the face of the thread protector

def build():
    gk.surface('slide', (0.03, 0.031, 0.033), 0.52, 0.65, wearcol=(0.36, 0.365, 0.375), wear=0.6, grain=(1300, 0.09))          # grey-black nitrided steel
    gk.surface('hood', (0.1, 0.1, 0.105), 0.36, 1.0, wearcol=(0.5, 0.5, 0.5), wear=0.4, grain=(1500, 0.05), dust=0.4)          # the barrel's chamber block, polished by the slide
    gk.surface('rtf', (0.012, 0.012, 0.013), 0.66, 0.0, wearcol=(0.05, 0.05, 0.05), wear=0.5, wear_rough=0.45, wear_metal=0.0, grain=(700, 0.2), pattern=gk.studs(760, 0.75, 0.0007))
    # ---- the slide: a plain bar with small top chamfers, an ejection port over the right shoulder, a slanted nose
    sec = [(-HW, 0.0006), (HW, 0.0006), (HW, 0.0193), (0.0103, TOP), (-0.0103, TOP), (-HW, 0.0193)]
    sl = extrude('slide', sec, -F1, -F0, 'xy', mat='slide', bevel=0.001, seg=3, angle=20)
    cut(sl, box('port', (0.02, 0.03, 0.038), (0.0118, 0.0265, -0.04), mat='slide', bevel=0))
    cut(sl, cyl('bore', 0.0076, -0.14, -0.11, (0, BY), 'z', 20, 'slide', bevel=0)); cut(sl, cyl('rod_hole', 0.0036, -0.14, -0.122, (0, 0.0042), 'z', 14, 'slide', bevel=0))
    cut(sl, box('nose', (0.04, 0.012, 0.012), (0, -0.0022, -0.1295), (0.6, 0, 0), mat='slide', bevel=0))        # the under-cut at the front of the slide
    gk.prebevel(sl)
    cut(sl, [box('serration', (0.0016, 0.0172, 0.0019), (s * HW, 0.0106, 0.05 - k * 0.0046), mat='slide', bevel=0) for s in (-1, 1) for k in range(8)])
    add(sl)
    add(extrude('hood', [(-0.0105, 0.006), (0.0119, 0.006), (0.0119, 0.0189), (0.0099, 0.021), (-0.0105, 0.021)], -0.06, -0.019, 'xy', mat='hood', bevel=0.0008), small=True)
    add(box('extractor', (0.001, 0.003, 0.02), (HW - 0.0001, 0.0125, -0.008), mat='steel', bevel=0.0004), small=True)
    add(box('back_plate', (0.0215, 0.0185, 0.0012), (0, 0.0105, -F0 + 0.0002), mat='poly', bevel=0.0005), small=True)      # the cover plate at the back of the slide
    gk.pistol_muzzle(F1, MUZ, BY, 0.0068, 0.0075, 0.0046, 0.012)
    add(cyl('guide_rod', 0.0029, -F1 - 0.0004, -F1 + 0.006, (0, 0.0042), 'z', 14, 'poly', bevel=0.0005), small=True)
    # ---- the frame: one moulding with a short beavertail and a long dust cover; the grip is a rounded shell under it
    fr = side('frame', [(-0.047, 0.0004), (0.1262, 0.0004), (0.1262, -0.006), (0.1225, -0.0138), (0.066, -0.0138), (0.0625, -0.0182), (0.004, -0.0182), (-0.004, -0.022), (-0.04, -0.022), (-0.05, -0.0165),
                        (-0.057, -0.0095), (-0.0588, -0.004), (-0.056, 0.0004)], HF * 2, mat='poly', bevel=0.0022, seg=3)
    gk.prebevel(fr)
    # the moulded thumb rests: a shallow scoop on each side above the grip
    cut(fr, [extrude('rest', gk.rrect(-0.03, -0.0148, 0.016, -0.0072, 0.0035), s * HF - 0.0009, s * HF + 0.0009, 'zy', mat='poly', bevel=0) for s in (-1, 1)])
    add(fr)
    add(rail('rail', 0.078, 0.118, 0.0168, PI, (0, 0), 'poly', base=0.0045, pitch=0.022, tooth=0.016), small=True)
    grip = gk.shell('grip', [(-0.01, 0.006, -0.05, 0.014), (-0.02, 0.004, -0.0445, 0.0145), (-0.031, 0.0002, -0.0465, 0.015), (-0.046, -0.0052, -0.0525, 0.0152), (-0.063, -0.0115, -0.0612, 0.0152),
                             (-0.079, -0.0172, -0.0708, 0.0151), (-0.092, -0.0218, -0.0768, 0.015), (-0.1005, -0.0248, -0.0788, 0.0153), (-0.104, -0.026, -0.0792, 0.0157)], 36, 3.4, 2.6)
    gk.paint(grip, 'rtf', lambda x, y, z: -0.096 < y < -0.03 and (abs(x) > 0.0118 or abs(x) < 0.0085))         # the textured sides and straps
    add(grip)
    guard = [(0.0655, -0.011), (0.0672, -0.026), (0.0665, -0.0385)] + arc((0.06, -0.0395), 0.0065, 0, -90, 6)[1:] + [(0.036, -0.046)] + arc((0.014, -0.0355), 0.0105, 270, 180, 8) + [(0.002, -0.029), (-0.0005, -0.022)]
    add(side('guard', band(guard, 0.0052), 0.0152, mat='poly', bevel=0.0018, seg=3))
    add(side('trigger', band([(0.0375, -0.0145), (0.034, -0.0225), (0.032, -0.029), (0.0318, -0.0345), (0.0338, -0.0395)], 0.0058, 0.0036), 0.0086, mat='poly', bevel=0.0013), small=True)
    add(side('trigger_tab', band([(0.0368, -0.02), (0.0348, -0.027), (0.0342, -0.034), (0.0356, -0.0385)], 0.003, 0.0022), 0.0026, mat='poly', bevel=0.0006), small=True)   # the safety blade in the trigger
    # ---- controls
    add(box('slide_stop', (0.0018, 0.0042, 0.026), (-HF - 0.0005, -0.0032, -0.016), mat='steel', bevel=0.0007), small=True)
    for s in (-1, 1): add(box('takedown', (0.002, 0.0042, 0.0085), (s * (HF + 0.0002), -0.0098, -0.043), mat='steel', bevel=0.0007), small=True)
    add(box('mag_release', (0.003, 0.0082, 0.0098), (-HF - 0.0006, -0.0275, 0.0035), mat='poly', bevel=0.001), small=True)
    pin('pin_trigger', 0.035, -0.0105, 0.002, HF, out=0.0003); pin('pin_block', 0.0385, -0.0038, 0.0016, HF, out=0.0003); pin('pin_rear', -0.03, -0.0135, 0.0019, HF, out=0.0003)
    # ---- the magazine: seventeen rounds in two rows, a polymer body; only its base plate shows until it is drawn
    add(side('mag', [(-0.032, -0.006), (0.0, -0.006), (-0.0368, -0.1045), (-0.0688, -0.1045)], 0.021, mat='poly', bevel=0.0015), 'mag')
    add(side('mag_base', [(-0.081, -0.1035), (-0.083, -0.107), (-0.0822, -0.1108), (-0.026, -0.1108), (-0.023, -0.108), (-0.0245, -0.1035)], 0.0318, mat='poly', bevel=0.0018, seg=2), 'mag')
    # ---- sights
    gk.pistol_sights(-0.0565, 0.113, TOP, LINE, 0.0098, u=True)

NODES = {
    'ap_sight': (0, TOP, 0.0385), 'ap_under': (0, -0.0168, -0.098), 'ap_muzzle': (0, BY, -MUZ), 'ap_mag': (0, -0.004, 0.052),
    'ap_grip_r': ((0.031, -0.042, 0.118), {'grip': 1}), 'ap_grip_l': (0.004, -0.085, 0.045), 'ap_eject': (0.0145, 0.018, -0.04), 'ap_eye': (0, LINE, 0.4),
}

gk.reset(); build()
gk.finish(NAME, os.path.join(gk.OUT, NAME + '.glb'), 1024, NODES, ratio1=0.3, tris2=400, size=0.36, at=(0, -0.035, -0.035))
