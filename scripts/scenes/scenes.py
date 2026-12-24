"""The eight scenes behind the ticket themes, built and rendered with Blender 5.1. No models, photos or textures from outside.

  blender -b --factory-startup -P scenes.py -- stage stage.png 1 220     name, output, scale, samples
  python post.py stage.png stage.jpg                                     glow and colour (numpy, Pillow)

The results are saved in server/backdrops. ChainPass does not need Blender to run.
"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import numpy as np

A = sys.argv[sys.argv.index("--") + 1:]
NAME, OUT, SCALE, SAMPLES = A[0], A[1], float(A[2]), int(A[3])
start = lambda **k: reset(int(1600 * SCALE), int(1084 * SCALE), SAMPLES, **k)
U = rnd.uniform

def crowd(y0, y1, xs, m, n, people=None, base=0., phones=None, seed=3):
    import random as R
    r = R.Random(seed)
    people = people or [(p, person(p, m, r)) for p in ("up", "one", "phone", "clap", "down", "up", "one")]
    for _, o in people: o.location = (0, 0, -50)
    for i in range(n):
        p, o = r.choice(people); y = y0 + (y1 - y0) * (i / n); x = r.uniform(*xs) * (1 + (y - y0) * .03); z = r.uniform(-.09, .07); tilt = r.uniform(-.25, .25)
        inst(o, (x, y, base + z), (0, r.uniform(-.05, .05), tilt), r.uniform(.94, 1.06))
        if p == "phone" and phones:
            c = V((.16, .28, 1.86)); c.rotate(Matrix.Rotation(tilt, 3, "Z")); inst(phones, V((x, y, base + z)) + c, (math.pi / 2 - .15, 0, tilt))
    return people

def microphone(steel, black, grey, at, turn):
    # Microphone, pointing up and to the left
    parent = bpy.data.objects.new("mic", None); bpy.context.collection.objects.link(parent)
    R = .27
    core = sphere((0, 0, 0), R * .93, mat((.02, .02, .025), .9), 48, (1, 1, 1.02)); parts = [core]
    wire = 1.0
    for k in range(-13, 14):
        for fam in (0, 1):
            pts = []
            for i in range(97):
                t = 2 * math.pi * i / 96; a = k / 14 * math.pi / 2; z = math.sin(a); q = math.cos(a); p = V((q * math.cos(t), q * math.sin(t), z))
                p.rotate(Matrix.Rotation(math.pi / 2, 3, "X" if fam else "Y")); p.z *= 1.02; pts.append(p * R)
            parts.append(tube(pts, .0062, steel, True, 3))
    parts.append(lathe([(R * 1.0, -.03), (R * 1.055, -.025), (R * 1.07, 0), (R * 1.055, .025), (R * 1.0, .03)], steel, (0, 0, 0)))
    parts.append(lathe([(.21, -.17), (.235, -.2), (.232, -.27), (.2, -.33), (.175, -.45), (.15, -.8), (.118, -1.55), (.112, -1.62), (.0, -1.62)], black))
    parts.append(lathe([(.2335, -.205), (.238, -.215), (.238, -.255), (.2325, -.265)], steel))
    parts.append(box((0, -.163, -.62), (.055, .03, .14), steel, .012)); parts.append(lathe([(.122, -1.45), (.128, -1.46), (.128, -1.5), (.121, -1.51)], steel))
    for o in parts: o.parent = parent
    parent.location = at; parent.rotation_euler = turn
    # Clip and stand
    d = V((0, 0, -1)); d.rotate(parent.rotation_euler); grip = parent.location + d * .98
    cl = lathe([(.17, -.13), (.18, -.12), (.18, .12), (.17, .13), (.145, .13), (.145, -.13)], grey); cl.parent = parent; cl.location = (0, 0, -.98)
    sphere(grip + V((.0, .04, -.2)), .075, steel); cyl(grip + V((0, .04, -.2)), grip + V((0, .05, -3)), .035, steel); cyl(grip + V((0, .04, -.45)), grip + V((0, .04, -.62)), .055, grey)
    # Cable
    e = parent.location + d * 1.62; tube([e + d * t * .35 + V((.55 * t * t, .1 * t, -1.1 * t * t)) for t in [i / 24 * 1.6 for i in range(25)]], .024, black)
    return parent

def stage():
    """A microphone in a spotlight, with the hall out of focus behind it"""
    start(exposure=.1)
    world((.004, .002, .012), (.02, .004, .03), 1)
    steel = mat((.75, .77, .82), .16, 1); black = mat((.012, .012, .016), .32, .2, coat=.6); grey = mat((.05, .05, .06), .35, .9)
    parent = microphone(steel, black, grey, (.12, 0, 1.78), (math.radians(24), math.radians(-30), 0))
    # Hall: rows of lamps, the crowd's phone lights, coloured haze
    warm, pink, blue, teal = (1, .52, .16), (1, .07, .38), (.13, .2, 1), (.05, .75, .85)
    for i in range(15):
        x = -10.5 + i * 1.5; c = [pink, blue, warm, teal][i % 4]
        sphere((x, 15, 7.1 + .4 * math.sin(i)), .13, glow(c, 130)); beam((x, 15, 7), (x * .45 + U(-2, 2), 11, -2), .1, 1.25, c, 1.0, 1.1)
    for i in range(9): sphere((-7.2 + i * 1.8, 17, 5.1), .1, glow(warm, 110))
    for i in range(190):
        y = U(8, 20); sphere((U(-12, 12), y, U(-1.1, .9) + (y - 8) * .06), U(.025, .055), glow([(.75, .85, 1), (1, .8, .55), (1, .35, .6)][i % 3], U(30, 85)), 12)
    haze((0, 16, 2.4), (30, 13), (.55, .06, .6), .75); haze((-5, 13, 3), (16, 11), (.09, .13, .95), .7); haze((5.6, 12.4, 2), (14, 10), (1, .22, .16), .55)
    haze((-.4, 1.9, 1.8), (4.8, 3.6), (.6, .22, .75), .16, scale=3.4); beam((-4.6, 5, 7.5), (.4, .5, .4), .06, 1.0, (1, .85, .68), .55, 1.1); beam((5.2, 6, 7.5), (.6, 1, -.4), .06, 1.1, (1, .25, .55), .55, 1.1)
    light("AREA", (-2.6, -1.2, 3.3), 95, (1, .83, .64), .8, parent.location); light("AREA", (2.7, 1.9, 2.9), 330, (1, .16, .5), .9, parent.location); light("AREA", (-2.4, 2.2, 1.5), 230, (.2, .34, 1), .9, parent.location)
    light("AREA", (.6, -3.2, .9), 14, (.65, .75, 1), 1.6, parent.location)
    camera((0, -3.35, 1.36), (.03, 0, 1.4), 50, (.1, -.18, 1.75), .85, 0)

def campus():
    """An open-air concert between university buildings at dusk"""
    s = start(exposure=.15)
    world((.012, .02, .1), (.62, .2, .22), .75, 0)
    ground = mat((.03, .035, .045), .6); box((0, 20, -.55), (90, 90, 1), ground)
    dark = mat((.02, .02, .028), .5, .6); alu = mat((.5, .52, .58), .35, 1); skin = mat((.012, .012, .02), .75)
    # LED wall
    def led(x, y):
        a = np.arctan2(y - .42, (x - .5) * 2.1); d = np.hypot((x - .5) * 2.1, y - .42)
        rays = .5 + .5 * np.sin(a * 18 + d * 6); ring = np.exp(-((d - .3) / .02) ** 2) + np.exp(-((d - .47) / .012) ** 2) * .8 + np.exp(-((d - .64) / .009) ** 2) * .6
        core = np.exp(-(d / .17) ** 2); r = .2 + rays * .75 * np.exp(-d * .9) + ring + core; g = .06 + rays * .2 * np.exp(-d * 1.2) + ring * .75 + core * .8; b = .5 + .4 * d + ring + core * .7
        px = (np.sin(x * 420 * math.pi) * .5 + .5) * .25 + .75; return r * px, g * px, b * px
    wall = imgmat(image("led", 1024, 512, led), 1.9)
    box((0, 26, .8), (24, 9, 1.6), dark, .05); plane((0, 29.4, 6.1), 14.5, 6.8, wall, (math.pi / 2, 0, 0))
    for x in (-10.2, 10.2):
        plane((x, 28.2, 5.4), 3.6, 5.6, imgmat(image("s", 256, 384, lambda a, b: (.9 * (1 - b) + .1, .12 + .35 * np.exp(-((b - .5) / .2) ** 2), .55 + .45 * b)), 1.2), (math.pi / 2, 0, -.18 if x > 0 else .18))
    for i in range(24): box((-11.5 + i, 21.48, 1.35), (.55, .05, .08), glow([(1, .1, .45), (.1, .6, 1)][i % 2], 14))
    # Roof and towers
    for x in (-12.6, 12.6): truss((x, 22, 0), (x, 22, 11.6), .75, alu); truss((x, 29.6, 0), (x, 29.6, 11.6), .75, alu); truss((x, 22, 11.4), (x, 29.6, 11.4), .7, alu)
    for y in (22, 25.6, 29.4): truss((-12.6, y, 11.4), (12.6, y, 11.4), .7, alu)
    # Speaker stacks
    for x in (-13.9, 13.9):
        for i in range(8): box((x, 21.4 - .035 * i * i, 10.2 - i * .62), (1.5, .9, .58), dark, .05, (-.07 * i, 0, 0))
    cols = [(1, .05, .42), (.12, .3, 1), (.1, .85, .95), (1, .5, .1), (.55, .12, 1)]
    for i in range(13):
        x = -11.4 + i * 1.9; c = cols[i % 5]; sphere((x, 21.9, 10.75), .2, glow(c, 90), 16)
        beam((x, 21.9, 10.75), (x * .5 + U(-4, 4), 8 + U(-3, 3), -.3), .12, 1.5, c, 1.15, 1.2)
    for i in range(10):
        x = -10.8 + i * 2.4; c = cols[(i + 2) % 5]; beam((x, 28.9, 10.6), (x * 1.9, 14, 25), .12, 2.4, c, .8, 1.1); sphere((x, 28.9, 10.6), .17, glow(c, 90), 16)
    for x, c in ((-6, cols[0]), (6, cols[1]), (0, (1, .85, .7)), (-2.5, cols[2]), (2.5, cols[3])): light("SPOT", (x, 21, 11), 9000, c, .3, (x * .4, 25.5, 2), 32); light("SPOT", (x, 26, 11), 5200, c, .3, (x * 1.4, 12, 0), 60)
    # Band, seen against the wall
    for x, p in ((-4.4, "one"), (-1.6, "down"), (1.3, "up"), (4.6, "down")): o = person(p, skin); o.location = (x, 24.2, 1.62); o.rotation_euler = (0, 0, math.pi); o.scale = (1.12,) * 3
    for x in (-1.6, 4.6): box((x + .05, 23.95, 2.75), (.95, .1, .16), skin, .03, (0, .5, 0)); lathe([(.24, -.05), (.26, 0), (.24, .05)], skin, (x - .25, 23.95, 2.62), (math.pi / 2, 0, 0))
    for dx, r_, z in ((-.7, .3, 2.2), (.7, .3, 2.2), (0, .5, 2.15), (-.35, .22, 2.75), (.35, .22, 2.75)): lathe([(r_, -.2), (r_, .2)], mat((.35, .02, .08), .3, .3, coat=1), (0 + dx + 3, 26.6, z), (math.pi / 2, 0, 0))
    # University buildings
    brick = mat((.16, .09, .085), .8, bump=(6, .3)); stone = mat((.33, .29, .27), .75); lit, off = glow((1, .5, .16), 1.15), mat((.03, .04, .07), .12, .2)
    def block(x0, y, w, floors, turn):
        root = bpy.data.objects.new("b", None); bpy.context.collection.objects.link(root); parts = [box((0, 0, floors * 1.75), (w, 8, floors * 3.5), brick), box((0, 0, floors * 3.5 + .25), (w + .7, 8.7, .5), stone)]
        for f_ in range(floors):
            parts.append(box((0, -4.05, f_ * 3.5 + 3.35), (w + .2, .25, .22), stone))
            for i in range(int(w / 2.1)): parts.append(box((-w / 2 + 1.3 + i * 2.1, -4.0, f_ * 3.5 + 1.8), (1.1, .16, 2.0), lit if rnd.random() < .66 else off, .03))
        for i in range(int(w / 4.2) + 1): parts.append(cyl((-w / 2 + .3 + i * 4.2, -4.3, 0), (-w / 2 + .3 + i * 4.2, -4.3, floors * 3.5), .24, stone))
        for p in parts: p.parent = root
        root.location = (x0, y, 0); root.rotation_euler = (0, 0, turn)
    block(-27, 38, 25, 4, .32); block(27, 38, 25, 4, -.32); block(0, 52, 30, 5, 0)
    box((0, 50, 21), (5, 5, 12), brick); lathe([(3.9, 0), (3.4, 1.2), (.1, 6)], stone, (0, 50, 27), (0, 0, math.pi / 4), 4); lathe([(1.7, -.1), (1.7, .1)], glow((1, .72, .36), 2.2), (0, 47.4, 23.6), (math.pi / 2, 0, 0))
    # Trees, string lights
    leaf = mat((.02, .055, .035), .8, bump=(3, 1, .3))
    for x, y, r_ in ((-18, 24, 2.6), (-21.5, 19, 3.0), (18, 24, 2.6), (21.5, 19, 3.0)):
        cyl((x, y, 0), (x, y, 3.6), .28, brick)
        for k in range(7): sphere((x + U(-1.3, 1.3), y + U(-1, 1), 4.4 + U(-.6, 2)), r_ * U(.45, .7), leaf, 20)
    bulb = glow((1, .7, .32), 38)
    for x0, x1, y in ((-20, -12.6, 17), (12.6, 20, 17), (-19, -12.6, 11), (12.6, 19, 11)):
        for i in range(15): t = i / 14; sphere((x0 + (x1 - x0) * t, y, 6.8 - 1.5 * 4 * t * (1 - t)), .07, bulb, 10)
    screen = plane((0, 0, -60), .075, .15, glow((.62, .78, 1), 5))
    ppl = crowd(1.2, 20, (-11, 11), skin, 760, phones=screen)
    crowd(-1.5, 1.2, (-3.6, 3.6), skin, 26, ppl, phones=screen, seed=12)
    haze((0, 21, 4), (34, 12), (.75, .16, .7), .34); haze((0, 12, 2.4), (30, 8), (.3, .26, 1), .16)
    for i in range(230): box((U(-9, 9), U(6, 19), U(2.5, 10)), (.09, .006, .05), glow([(1, .75, .2), (1, .15, .45), (.2, .8, 1), (1, 1, 1)][i % 4], 2.2), rot=(U(0, 6), U(0, 6), U(0, 6)))
    camera((0, -4.3, 2.5), (0, 20, 5.0), 28, (0, 16, 3), 4)

def mehfil():
    """Musicians' instruments in a courtyard lit by lanterns"""
    start(exposure=.05)
    world((.008, .012, .05), (.07, .03, .06), .8, 5)
    plaster = mat((.4, .2, .14), .8, bump=(9, .35, .03)); trim = mat((.75, .5, .22), .4, .5, bump=(20, .2)); inner = mat((.42, .17, .1), .85, bump=(9, .3)); brass = mat((.86, .56, .2), .2, 1); wood = mat((.17, .055, .022), .3, 0, coat=.7, bump=(5, .12))
    def arch_pts(half, spring, top, n=18):
        L_ = [(-half, 0), (-half, spring)]
        for i in range(1, n + 1):
            t = i / n; a = t * math.pi / 2; L_.append((-half * math.cos(a) ** .82, spring + (top - spring) * math.sin(a) ** 1.25))
        return L_ + [(-x, z) for x, z in L_[-2::-1]]
    def wall(y, bays, half, spring, top, h, pitch, m, depth=.7):
        bm = bmesh.new(); X = bays * pitch / 2
        for b in range(bays):
            cx = -X + pitch * (b + .5); ap = arch_pts(half, spring, top)
            pts = [(cx - pitch / 2, 0)] + [(cx + x, z) for x, z in ap] + [(cx + pitch / 2, 0), (cx + pitch / 2, h), (cx - pitch / 2, h)]
            f_ = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
        bm.normal_update(); bmesh.ops.triangulate(bm, faces=bm.faces); e = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:]); bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[v for v in e["geom"] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); obj(bm, m, (0, y, 0), smooth=False)
        for b in range(bays):
            cx = -X + pitch * (b + .5)
            for k, rr in ((1.06, .05), (1.17, .03)): tube([(cx + x * k, y - .02, z * (1 + (k - 1) * .8)) for x, z in arch_pts(half, spring, top)], rr, trim)
            tube([(cx - pitch / 2 + .16, y - .02, .1), (cx - pitch / 2 + .16, y - .02, h - .35), (cx + pitch / 2 - .16, y - .02, h - .35), (cx + pitch / 2 - .16, y - .02, .1)], .028, trim)
    wall(7, 5, 1.15, 2.05, 3.75, 4.9, 3.1, plaster); wall(11.5, 7, .95, 1.8, 3.2, 4.6, 2.6, inner)
    box((0, 7.35, 5.05), (15.8, 1.1, .3), trim, .04)
    for i in range(27): lathe([(.0, .5), (.13, .32), (.2, .1), (.2, 0)][::-1], plaster, (-7.8 + i * .6, 7.3, 5.2), seg=4)
    for x in (-5.6, 5.6): lathe([(1.0, 0), (1.05, .15), (1.25, .5), (1.2, 1.0), (.8, 1.6), (.3, 2.0), (.06, 2.3), (.0, 2.9)], plaster, (x, 8.6, 5.2))
    def rug(x, y):
        u, v = np.abs(x - .5) * 2, np.abs(y - .5) * 2; e = np.maximum(u, v); star = np.cos(x * 62 * math.pi) * np.cos(y * 62 * math.pi); d = np.hypot(u, v); a = np.arctan2(v, u)
        med = (np.cos(a * 8) * .07 + .42 > d); band = (e > .8) & (e < .93); th = (np.abs(e - .8) < .012) | (np.abs(e - .93) < .012) | (np.abs(d - .42 - np.cos(a * 8) * .07) < .012)
        r = np.where(band, .05, .42); g = np.where(band, .035, .025); b = np.where(band, .13, .035)
        gold = th | (band & (star > .35)) | (~med & ~band & (star > .86)) | (med & (np.cos(d * 60) * np.cos(a * 8) > .55)); r = np.where(med, .1, r); g = np.where(med, .03, g); b = np.where(med, .16, b)
        return np.where(gold, .78, r), np.where(gold, .47, g), np.where(gold, .14, b)
    plane((0, 1.8, .012), 7.4, 6.2, imgmat(image("rug", 1024, 1024, rug), rough=.95, bumps=.25)); box((0, 5, -.5), (40, 40, 1), mat((.2, .1, .07), .35, bump=(3, .2)))
    # Harmonium
    hx, hy = -.75, .55
    box((hx, hy, .21), (1.25, .62, .4), wood, .03); box((hx, hy + .12, .47), (1.2, .34, .14), wood, .025); box((hx, hy - .1, .425), (1.16, .02, .04), brass, .005)
    for i in range(24): box((hx - .53 + i * .046, hy - .2, .425), (.041, .2, .035), mat((.88, .84, .74), .25, coat=.5), .006)
    for i in range(24):
        if i % 7 in (0, 1, 3, 4, 5): box((hx - .507 + i * .046, hy - .15, .45), (.024, .12, .035), mat((.01, .01, .01), .2, coat=.6), .004)
    for i in range(8): cyl((hx - .5 + i * .143, hy - .33, .29), (hx - .5 + i * .143, hy - .37, .29), .024, mat((.9, .86, .76), .3), seg=16)
    for i in range(9): box((hx, hy + .3 + i * .026, .27 + i * .012), (1.12, .009, .4 + i * .014), mat((.35, .02, .03), .6), .003)
    box((hx, hy + .56, .32), (1.2, .035, .52), wood, .015)
    tube([(hx - .57 + 1.14 * t, hy - .315, .37 + .035 * math.sin(t * math.pi * 9)) for t in [i / 90 for i in range(91)]], .006, brass)
    # Tabla pair on rings
    skin_ = mat((.86, .74, .55), .55, bump=(30, .1)); inkm = mat((.012, .01, .01), .4); strap = mat((.42, .2, .09), .6)
    for x, y, r_, m_, tl in ((.55, .42, .25, mat((.24, .07, .02), .3, coat=.8), -.12), (1.12, .5, .32, brass, .14)):
        prof = [(.62 * r_, 0), (.92 * r_, .06), (1.1 * r_, .2), (1.02 * r_, .4), (.98 * r_, .5)] if m_ is not brass else [(.5 * r_, 0), (.95 * r_, .06), (1.12 * r_, .22), (1.06 * r_, .38), (.98 * r_, .46)]
        top = prof[-1][1]; root = bpy.data.objects.new("t", None); bpy.context.collection.objects.link(root); ps = [lathe(prof, m_), lathe([(0, top + .012), (.96 * r_, top + .008), (1.0 * r_, top - .01)][::-1], skin_), lathe([(0, top + .017), (.4 * r_, top + .016), (.42 * r_, top + .008)][::-1], inkm)]
        ps.append(tube([(math.cos(i / 40 * 6.2832) * r_ * 1.0, math.sin(i / 40 * 6.2832) * r_ * 1.0, top - .02) for i in range(40)], .024, strap, True))
        for i in range(16):
            a, b = i / 16 * 6.2832, (i + .5) / 16 * 6.2832; ps.append(tube([(math.cos(a) * r_ * 1.03, math.sin(a) * r_ * 1.03, top - .03), (math.cos(b) * r_ * 1.13, math.sin(b) * r_ * 1.13, .22), (math.cos(b) * r_ * .95, math.sin(b) * r_ * .95, .06)], .008, strap));
            if m_ is not brass and i % 2: ps.append(cyl((math.cos(a) * r_ * 1.13, math.sin(a) * r_ * 1.13, .17), (math.cos(a) * r_ * 1.12, math.sin(a) * r_ * 1.12, .3), .024, wood, seg=12))
        for p in ps: p.parent = root
        root.location = (x, y, .07); root.rotation_euler = (tl, tl * .6, 0)
        tube([(x + math.cos(i / 40 * 6.2832) * r_ * .82, y + math.sin(i / 40 * 6.2832) * r_ * .82, .055) for i in range(40)], .06, mat((.45, .03, .06), .8), True)
    # Cushions
    for x, y, c in ((-2.5, 2.5, (.5, .02, .05)), (-1.5, 3.1, (.03, .2, .22)), (0, 3.3, (.55, .24, .03)), (1.6, 3.1, (.5, .02, .05)), (2.6, 2.4, (.03, .2, .22))):
        o = box((x, y, .2), (.95, .36, .36), mat(c, .85, bump=(40, .15)), .17); tube([(x - .48, y, .2), (x - .55, y, .2)], .03, trim); tube([(x + .48, y, .2), (x + .55, y, .2)], .03, trim)
    # Lanterns
    def lantern(x, y, z, k, c):
        g = glow(c, 3.2); cyl((x, y, z + .45 * k), (x, y, 7), .008, brass, seg=6)
        lathe([(.0, -.3), (.05, -.27), (.12, -.2), (.2, 0), (.17, .16), (.09, .26), (.05, .3), (.0, .38)], g, (x, y, z), seg=12, scale=(k,) * 3)
        for i in range(12): a = i / 12 * 6.2832; tube([(x + math.cos(a) * r_ * k * 1.05, y + math.sin(a) * r_ * k * 1.05, z + h_ * k) for r_, h_ in ((.05, -.27), (.12, -.2), (.2, 0), (.17, .16), (.09, .26), (.05, .3))], .007 * k, brass)
        for r_, h_ in ((.2, 0), (.12, -.2), (.09, .26)): tube([(x + math.cos(i / 24 * 6.2832) * r_ * k * 1.07, y + math.sin(i / 24 * 6.2832) * r_ * k * 1.07, z + h_ * k) for i in range(24)], .009 * k, brass, True)
        light("POINT", (x, y, z), 46 * k, c, .15 * k)
    amb, ros, tq = (1, .42, .1), (1, .15, .12), (.08, .7, .62)
    for x, y, z, k, c in ((-2.2, 2.6, 2.6, 1.15, amb), (2.25, 2.7, 2.55, 1.15, amb), (-1.05, 4.6, 3.1, .95, ros), (1.1, 4.5, 3.15, .95, tq), (0.02, 3.4, 2.75, 1.3, amb), (-3.3, 4.8, 2.7, 1, tq), (3.3, 4.8, 2.7, 1, ros), (-3.1, 9, 2.5, 1, amb), (0, 9, 2.6, 1, amb), (3.1, 9, 2.5, 1, amb)): lantern(x, y, z, k, c)
    for i in range(46):
        x = U(-3.3, 3.3); y = U(-.2, 3.4)
        if abs(x) < 1.75 and y < 1.5: continue
        h = U(.05, .13); cyl((x, y, 0), (x, y, h), .038, mat((.9, .78, .6), .5, emit=(1, .4, .1), strength=.35), seg=14); sphere((x, y, h + .035), .013, glow((1, .55, .15), 150), 10, (1, 1, 2.1))
    light("AREA", (-3.4, -1.6, 2.8), 120, (1, .62, .3), 1.5, (-.2, .6, .3)); light("AREA", (3, .8, 2.2), 34, (.4, .45, 1), 1.2, (.6, .5, .3)); light("AREA", (0, 9.6, 4.2), 300, (1, .4, .14), 3, (0, 11.5, 1)); light("AREA", (0, 3.5, 4.6), 130, (1, .5, .26), 4, (0, 7, 1.6))
    haze((0, 6.2, 2), (13, 6), (1, .4, .13), .14)
    camera((.12, -2.95, 1.62), (.1, 3.2, 1.02), 30, (.1, .45, .45), 2.4)

def stadium():
    """Stumps and a ball under floodlights"""
    start(exposure=.1)
    world((.003, .008, .035), (.012, .07, .14), 1, 0)
    grass = mat((.035, .16, .03), .85, bump=(14, .5, .05)); pitch = mat((.2, .125, .06), .9, bump=(12, .5, .02)); box((0, 40, -.5), (260, 260, 1), grass); box((0, 9.2, -.493), (3.05, 21, 1), pitch)
    white = mat((.9, .9, .88), .5, emit=(1, 1, 1), strength=.05);
    for y in (-.95, 18.9): box((0, y, .009), (2.64, .05, .003), white)
    box((0, .25, .009), (3.0, .05, .003), white)
    # Blades of grass near the camera
    bm = bmesh.new()
    for k in range(9):
        a = U(0, 6.28); x, y = U(-.02, .02), U(-.02, .02); h = U(.03, .06); w = .0022; dx, dy = math.cos(a) * w, math.sin(a) * w; lx, ly = U(-.02, .02), U(-.02, .02)
        bm.faces.new([bm.verts.new(p) for p in ((x - dx, y - dy, 0), (x + dx, y + dy, 0), (x + lx, y + ly, h))])
    tuft = obj(bm, mat((.06, .24, .035), .6), (0, 0, -9))
    for i in range(15000):
        s_ = 1 if i % 2 else -1; y = -2.4 + 9 * rnd.random() ** 1.6; x = s_ * (1.54 + 3.4 * rnd.random() ** 1.3); inst(tuft, (x, y, 0), (0, 0, U(0, 6)), U(.7, 1.25))
    ash = mat((.78, .55, .27), .32, coat=.7, bump=(18, .08)); band = mat((.03, .25, .32), .35, coat=.6)
    for x in (-.11, 0, .11):
        lathe([(.0, -.02), (.019, 0), (.0195, .66), (.0175, .7), (.012, .712)], ash, (x, 0, 0)); lathe([(.0198, .5), (.0202, .505), (.0202, .56), (.0198, .565)], band, (x, 0, 0)); lathe([(.0198, .1), (.0202, .105), (.0202, .16), (.0198, .165)], band, (x, 0, 0))
    bail = [(.0, -.055), (.005, -.054), (.006, -.035), (.011, -.028), (.011, .02), (.006, .028), (.005, .054), (.0, .055)]
    lathe(bail, ash, (-.085, -.02, .83), (.3, 1.05, .4), 24); lathe(bail, ash, (.1, .02, .79), (-.2, 2.2, .2), 24)
    # Ball
    b = V((.265, -.16, .59)); R = .068; ball = sphere(b, R, mat((.36, .008, .012), .22, coat=1, bump=(60, .06, .003)), 64); thr = mat((.93, .9, .82), .7); n = Matrix.Rotation(.6, 3, "X") @ Matrix.Rotation(.75, 3, "Y")
    for off in (-.1, -.045, .045, .1):
        q = math.sqrt(1 - off * off)
        for i in range(74):
            a, a2 = i / 74 * 6.2832, (i + .55) / 74 * 6.2832; tube([b + n @ V((math.cos(t) * q, math.sin(t) * q, off)) * R * 1.008 for t in (a, a2)], .0012, thr, res=2)
    tube([b + n @ V((math.cos(i / 90 * 6.2832), math.sin(i / 90 * 6.2832), 0)) * R * 1.004 for i in range(90)], .0014, thr, True, 2)
    for i in range(150): d_ = V((U(-1, .3), U(-.5, .5), U(-.3, 1))); sphere(V((.02, 0, .69)) + d_ * U(.04, .3), U(.0009, .003), ash, 6)
    # Bowl of stands with spectators
    stand = mat((.05, .07, .1), .7); roof = mat((.5, .56, .62), .4, .6); RX, RY, CY = 62, 66, 45; bm = bmesh.new(); seg = 96; prof = [(0, 0), (0, 2), (9, 7), (9, 9.5), (20, 18), (20.5, 23)]; rings = []
    for d_, z in prof: rings.append([bm.verts.new(((RX + d_) * math.cos(6.2832 * i / seg), CY + (RY + d_) * math.sin(6.2832 * i / seg), z)) for i in range(seg)])
    for p, q in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((p[i], p[(i + 1) % seg], q[(i + 1) % seg], q[i]))
    obj(bm, stand, smooth=False)
    seats = [mat(c, .8, emit=c, strength=.35) for c in ((.75, .78, .8), (.02, .35, .22), (.75, .5, .05), (.6, .06, .05), (.06, .22, .6), (.25, .27, .3))]; heads = [sphere((0, 0, -30), .42, m_, 8) for m_ in seats]
    for i in range(9000):
        a = U(.05, math.pi - .05); t = rnd.random(); d_, z = (t * 9, 2 + t * 5) if i % 2 else (9 + t * 11, 9.5 + t * 8.5); inst(rnd.choice(heads), ((RX + d_) * math.cos(a), CY + (RY + d_) * math.sin(a), z + .5), scale=U(.8, 1.15))
    flash = [sphere((0, 0, -30), .16, glow((.8, .9, 1), 60), 8)]
    for i in range(110): a = U(.1, math.pi - .1); t = rnd.random(); inst(flash[0], ((RX + 9 + t * 11) * math.cos(a), CY + (RY + 9 + t * 11) * math.sin(a), 10.6 + t * 8.5))
    for k in range(48):
        a = math.pi * (k + .5) / 48;
        o = box(((RX + 13) * math.cos(a), CY + (RY + 13) * math.sin(a), 25.5), (15, 5.2, .35), roof, rot=(0, -.16, a))
        box(((RX - .1) * math.cos(a), CY + (RY - .1) * math.sin(a), 1), (.15, 4.4, 1.3), glow([(.02, .5, .45), (.9, .5, .05), (.05, .2, .9)][k % 3], 1.6), rot=(0, 0, a))
    tower = mat((.25, .27, .3), .5, .8); lamp = glow((.8, .92, 1), 30)
    for x, y in ((-68, 92), (-34, 121), (34, 121), (68, 92)):
        z = 46; truss((x, y, 0), (x, y, z), 2.2, tower, 3); turn = math.atan2(x, y - 10)
        f = bpy.data.objects.new("f", None); bpy.context.collection.objects.link(f); f.location = (x, y, z + 4); f.rotation_euler = (.25, 0, -turn)
        for i in range(7):
            for j in range(5): o = lathe([(.0, -.05), (.62, -.05), (.62, .05), (0, .05)], lamp, ((i - 3) * 1.55, -.3, (j - 2) * 1.5), (math.pi / 2, 0, 0), 16); o.parent = f
        o = box((0, .2, 0), (11.6, .4, 8.2), tower); o.parent = f
        beam((x, y - 1, z + 4), (x * .1, 8, -3), 3.2, 17, (.6, .82, 1), 1.0, 1.1); light("SPOT", (x, y - 3, z + 4), 230000, (.8, .9, 1), 3, (0, 5, 0), 70)
    haze((0, 92, 33), (190, 62), (.12, .5, .8), .3);
    light("AREA", (-1.5, -1.3, 1.7), 13, (1, .95, .88), .5, (.05, 0, .5)); light("AREA", (1.6, 1.2, 1.2), 26, (.5, .8, 1), .5, (0, 0, .5)); light("AREA", (-1.6, 1.4, 1.1), 22, (.6, .85, 1), .5, (0, 0, .5))
    camera((.09, -1.48, .30), (.055, 0, .475), 31, (.04, -.06, .5), 2.6)

def nexus():
    """A drone over a night city of light"""
    start(exposure=.1)
    world((.002, .004, .022), (.05, .06, .3), 1, 3)
    shell = mat((.72, .75, .8), .22, .15, coat=1); dark = mat((.012, .014, .02), .3, .5, coat=.5); metal = mat((.6, .62, .68), .22, 1); cy, mg = (.04, .75, 1), (.8, .08, 1)
    root = bpy.data.objects.new("d", None); bpy.context.collection.objects.link(root); P = []
    body = lathe([(.0, -.17), (.24, -.16), (.42, -.1), (.52, 0), (.46, .1), (.27, .19), (.0, .22)], shell, seg=64, scale=(1.0, 1.5, 1)); P.append(body)
    P.append(lathe([(.3, .165), (.32, .175), (.3, .19), (.0, .235)], dark, seg=48, scale=(.95, 1.5, 1))); P.append(tube([(math.cos(i / 80 * 6.2832) * .525, math.sin(i / 80 * 6.2832) * .785, .0) for i in range(80)], .013, glow(cy, 26), True))
    for sx in (-1, 1):
        for sy in (-1, 1):
            tip = V((sx * 1.28, sy * 1.12, .1)); P.append(tube([(sx * .3, sy * .5, .02), (sx * .75, sy * .82, .08), tip], .062, shell)); P.append(lathe([(.1, -.17), (.135, -.13), (.135, .07), (.1, .11), (.045, .13), (.045, .17), (0, .17)], dark, tip)); P.append(lathe([(.137, -.02), (.143, -.015), (.143, .015), (.137, .02)], glow(cy if sy < 0 else mg, 30), tip))
            for k in range(2):
                a = U(0, 3.14) + k * math.pi
                bm = bmesh.new(); pr = []
                for i in range(13): t = i / 12; w = .075 * math.sin(math.pi * min(1, .18 + t * .8)) ** .7; tw = .35 * (1 - t); pr.append([bm.verts.new((t * .66, w * math.cos(tw), w * math.sin(tw))), bm.verts.new((t * .66, -w * .75 * math.cos(tw), -w * .75 * math.sin(tw)))])
                for p, q in zip(pr, pr[1:]): bm.faces.new((p[0], q[0], q[1], p[1]))
                P.append(obj(bm, dark, tip + V((0, 0, .15)), (0, 0, a)))
            m_ = bpy.data.materials.new("disc"); m_.use_nodes = True; N, L = m_.node_tree.nodes, m_.node_tree.links; N.clear(); tr = N.new("ShaderNodeBsdfTransparent"); em = N.new("ShaderNodeEmission"); em.inputs[0].default_value = (*(cy if sy < 0 else mg), 1); em.inputs[1].default_value = .05; ad = N.new("ShaderNodeAddShader"); o_ = N.new("ShaderNodeOutputMaterial"); L.new(tr.outputs[0], ad.inputs[0]); L.new(em.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], o_.inputs[0])
            P.append(lathe([(0, 0), (.68, 0)], m_, tip + V((0, 0, .155)))); P.append(tube([tip + V((math.cos(i / 60 * 6.2832) * .69, math.sin(i / 60 * 6.2832) * .69, .155)) for i in range(60)], .005, glow(cy if sy < 0 else mg, 10), True))
            P.append(tube([(sx * .22, sy * .42, -.1), (sx * .42, sy * .52, -.46), (sx * .44, sy * .3, -.47)], .018, dark))
    # Camera
    P += [box((0, -.66, -.17), (.32, .28, .26), dark, .06), lathe([(.105, 0), (.11, .02), (.11, .12), (.095, .14), (.09, .1), (.0, .09)], metal, (0, -.8, -.17), (math.pi / 2, 0, 0)), sphere((0, -.86, -.17), .088, mat((.01, .02, .05), .02, 0, coat=1, emit=cy, strength=.35), 32, (1, .5, 1))]
    for sx in (-1, 1): P.append(box((sx * .2, -.735, .035), (.15, .03, .035), glow((.9, .97, 1), 45), .012))
    for o in P: o.parent = root
    root.location = (.12, 0, 3.05); root.rotation_euler = (math.radians(13), math.radians(-9), math.radians(27))
    # City
    def win(x, y):
        gx, gy = np.floor(x * 14), np.floor(y * 40); h = np.modf(np.abs(np.sin(gx * 12.9898 + gy * 78.233) * 43758.5453))[0]; m_ = ((x * 14) % 1 > .22) & ((y * 40) % 1 > .35) & (h > .74); t = np.modf(h * 17)[0]
        return m_ * np.where(t > .55, 1, .1) * h, m_ * np.where(t > .55, .6, .55) * h, m_ * np.where(t > .55, .22, 1) * h
    tex = imgmat(image("win", 448, 960, win), 1.15, .25)
    for i in range(300):
        x, y = U(-46, 46), U(9, 85)
        if abs(x) < 2.6 or (y < 22 and abs(x) < 10): continue
        w = U(1.8, 4.2); h = U(2, 6) + 13 * math.exp(-((abs(x) - 11) / 9) ** 2) * U(.2, 1); bm = bmesh.new(); uv = bm.loops.layers.uv.new()
        for a in range(4):
            c = [(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)]; p, q = c[a], c[(a + 1) % 4]; fc = bm.faces.new([bm.verts.new((*p, 0)), bm.verts.new((*q, 0)), bm.verts.new((*q, h)), bm.verts.new((*p, h))]); u0 = U(0, 1)
            for l, u in zip(fc.loops, ((u0, 0), (u0 + w / 1.9, 0), (u0 + w / 1.9, h / 6), (u0, h / 6))): l[uv].uv = u
        bm.faces.new([bm.verts.new((*p, h)) for p in c]); obj(bm, tex, (x, y, -6), smooth=False)
        if h > 9: sphere((x, y, h - 5.7), .1, glow(rnd.choice([cy, mg, (1, .1, .1)]), 60), 8)
    box((0, 40, -6.5), (200, 160, 1), mat((.004, .006, .014), .1, .4))
    for i in range(33): x = (i - 16) * 2.9; box((x, 40, -5.98), (.05, 130, .02), glow(cy, 5))
    for i in range(24): box((0, 4 + i * 3.6, -5.98), (110, .05, .02), glow((.2, .25, 1), 5))
    for k in range(70): y = U(2, 80); box((U(-1.4, 1.4), y, -5.9), (.07, .5, .05), glow([(1, .75, .5), (1, .05, .05)][k % 2], 40))
    # Other drones as points of light in formation
    for k, (n_, r_, c) in enumerate(((56, 8.2, cy), (44, 6.4, mg), (32, 4.6, cy), (18, 2.6, (1, .8, .4)))):
        for i in range(n_): a = i / n_ * 6.2832; sphere((r_ * math.cos(a) * 1.5, 34 + r_ * math.sin(a) * .9, 11.5 + r_ * math.sin(a) * .5), .07, glow(c, 60), 8)
    haze((0, 60, 3), (170, 60), (.42, .1, 1), 1.5); haze((0, 28, -2), (110, 26), (.05, .4, 1), .75); haze((0, 44, 2), (130, 44), (.2, .16, 1), .55)
    beam((-.05, -.75, 2.85), (-1.9, -4.5, -3), .06, 1.2, (.7, .92, 1), .0, 1)
    light("AREA", (-2.6, -2.4, 5), 240, (.82, .9, 1), 1.6, root.location); light("AREA", (3, 1.6, 3.4), 520, (.75, .1, 1), 1.2, root.location); light("AREA", (-3, 1.8, 2.2), 420, (.05, .6, 1), 1.2, root.location); light("AREA", (0, -1, .6), 40, (.1, .5, 1), 2, root.location)
    camera((0, -4.7, 2.75), (.06, 4, 2.4), 36, (0, -.7, 3), 1.6)

def aurora():
    """A festival by a mountain lake under northern lights"""
    start(exposure=.2)
    world((.002, .008, .035), (.012, .09, .13), 1, 7)
    def terrain(w, d, n, h, fn, m, loc):
        bm = bmesh.new(); g = [[bm.verts.new(((i / n - .5) * w, (j / n - .5) * d, 0)) for i in range(n + 1)] for j in range(n + 1)]
        for j in range(n + 1):
            for i in range(n + 1): v = g[j][i]; v.co.z = fn(v.co.x, v.co.y) * h
        for j in range(n):
            for i in range(n): bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
        return obj(bm, m, loc, smooth=False)
    m_ = mat((.05, .07, .1), .85); N, L = m_.node_tree.nodes, m_.node_tree.links; geo = N.new("ShaderNodeNewGeometry"); sp = N.new("ShaderNodeSeparateXYZ"); mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = .48; mr.inputs[2].default_value = .72; mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"
    L.new(geo.outputs["Normal"], sp.inputs[0]); L.new(sp.outputs[2], mr.inputs[0]); L.new(mr.outputs[0], mx.inputs["Factor"]); mx.inputs[6].default_value = (.035, .05, .075, 1); mx.inputs[7].default_value = (.72, .82, .95, 1); L.new(mx.outputs[2], N["Principled BSDF"].inputs["Base Color"])
    ridge = lambda sx, off: lambda x, y: max(0, (noise.ridged_multi_fractal(V((x * sx + off, y * sx, 1.7)), .95, 2.1, 7, .95, 2.1) * .55) * math.exp(-(y / 26) ** 2) * (.45 + .55 * min(1, abs(x) / 55) + .12) - .06)
    terrain(330, 90, 260, 30, ridge(.026, 3.1), m_, (0, 150, -1)); terrain(240, 60, 220, 17, ridge(.036, 9.4), m_, (0, 104, -1))
    water = mat((.004, .014, .022), .05, 0, bump=(.7, .1, .12)); box((0, 40, -.55), (400, 125, 1), water)
    # Curtains of light
    def curtain(y, z, amp, h, c1, c2, st, ph):
        bm = bmesh.new(); uv = bm.loops.layers.uv.new(); n = 300; pr = []
        for i in range(n + 1): x = (i / n - .5) * 420; yy = y + amp * math.sin(x * .021 + ph) + amp * .45 * math.sin(x * .057 + ph * 2) + amp * .12 * math.sin(x * .21); zz = z + 9 * math.sin(x * .017 + ph * 1.7); pr.append((bm.verts.new((x, yy, zz)), bm.verts.new((x, yy + 6, zz + h))))
        for i, (p, q) in enumerate(zip(pr, pr[1:])):
            fc = bm.faces.new((p[0], q[0], q[1], p[1]))
            for l, u in zip(fc.loops, ((i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1))): l[uv].uv = u
        m = bpy.data.materials.new("a"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); tc = N.new("ShaderNodeTexCoord"); se = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["UV"], se.inputs[0])
        rp = N.new("ShaderNodeValToRGB"); L.new(se.outputs[1], rp.inputs[0]); e_ = rp.color_ramp.elements; e_[0].color = (0, 0, 0, 1); e_[1].color = (0, 0, 0, 1)
        for pos, c, k in ((.05, c1, .75), (.13, c1, 1), (.42, c1, .4), (.7, c2, .22)): q = e_.new(pos); q.color = (*[v * k for v in c], 1)
        mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (95, .35, 1); L.new(tc.outputs["UV"], mp.inputs[0]); no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 1; no.inputs["Detail"].default_value = 5; L.new(mp.outputs[0], no.inputs[0]); mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = .3; mr.inputs[2].default_value = .72; mr.inputs[3].default_value = .12; mr.inputs[4].default_value = 1.3; L.new(no.outputs[0], mr.inputs[0])
        k = N.new("ShaderNodeMath"); k.operation = "MULTIPLY"; k.inputs[1].default_value = st; L.new(mr.outputs[0], k.inputs[0]); em = N.new("ShaderNodeEmission"); L.new(rp.outputs[0], em.inputs[0]); L.new(k.outputs[0], em.inputs[1]); t = N.new("ShaderNodeBsdfTransparent"); ad = N.new("ShaderNodeAddShader"); L.new(t.outputs[0], ad.inputs[0]); L.new(em.outputs[0], ad.inputs[1]); o_ = N.new("ShaderNodeOutputMaterial"); L.new(ad.outputs[0], o_.inputs[0]); obj(bm, m)
    curtain(250, 58, 34, 105, (.03, 1, .45), (.35, .08, 1), .95, .4); curtain(290, 74, 42, 120, (.02, .85, .8), (.65, .08, .9), .8, 2.6); curtain(230, 50, 26, 72, (.12, 1, .3), (.05, .35, 1), .5, 4.4)
    # Shore, stage and tents
    shore = mat((.022, .035, .03), .9, bump=(1.2, .8, .3)); terrain(150, 26, 90, 1.6, lambda x, y: .75 * math.exp(-(y / 9) ** 4) + .16 * noise.noise(V((x * .2, y * .3, 0))) * math.exp(-(y / 9) ** 4) - .12, shore, (0, 62, 0))
    alu = mat((.5, .53, .6), .35, 1); dark = mat((.015, .018, .025), .5); g_ = 1.1
    box((0, 62, g_ + .5), (17, 8, 1), dark);
    for x in (-8.2, 8.2): truss((x, 58.6, g_), (x, 58.6, g_ + 8), .5, alu); truss((x, 65.4, g_), (x, 65.4, g_ + 8), .5, alu)
    truss((-8.2, 58.6, g_ + 8), (8.2, 58.6, g_ + 8), .5, alu); arc = [(math.cos(t) * 9, 0, math.sin(t) * 3.1) for t in [math.pi * i / 20 for i in range(21)]]
    for y in (58.4, 62, 65.6): tube([(x, y, g_ + 7.9 + z) for x, _, z in arc], .12, alu)
    bm = bmesh.new(); a_ = [bm.verts.new((x, 58.4, g_ + 7.95 + z)) for x, _, z in arc]; b_ = [bm.verts.new((x, 65.6, g_ + 7.95 + z)) for x, _, z in arc]
    for i in range(20): bm.faces.new((a_[i], a_[i + 1], b_[i + 1], b_[i]))
    obj(bm, mat((.05, .3, .3), .5, emit=(.03, .7, .55), strength=.35))
    plane((0, 65.3, g_ + 4.4), 14, 6, imgmat(image("l", 512, 256, lambda x, y: ((.1 + .9 * (np.sin((x * 6 + y * 2) * math.pi) > .3)) * (1 - y * .5), .85 * (.35 + .65 * (np.sin((x * 6 + y * 2) * math.pi) <= .3)), .8 + .2 * y)), 1.5), (math.pi / 2, 0, 0))
    cs = [(.05, 1, .7), (1, .12, .5), (.15, .35, 1), (1, .55, .12)]
    for i in range(9):
        x = -7.6 + i * 1.9; c = cs[i % 4]; beam((x, 58.4, g_ + 7.7), (x * 3.4 + U(-3, 3), 47, 44), .14, 2.8, c, 1.15, 1.05); sphere((x, 58.3, g_ + 7.7), .24, glow(c, 95), 12); beam((x, 58.4, g_ + 7.7), (x * 1.3, 50, .5), .12, 1.5, c, .9, 1.3)
    light("AREA", (0, 56, 7), 3000, (.4, .9, .9), 6, (0, 62, 2)); light("AREA", (0, 58, 5), 5000, (.9, .5, .5), 8, (0, 46, 0))
    skin = mat((.01, .012, .018), .8); ppl = [person(p, skin) for p in ("up", "one", "down")]
    for o in ppl: o.location = (0, 0, -40)
    for i in range(300): y = U(52.4, 57.5); inst(rnd.choice(ppl), (U(-17, 17), y, 1.02), (0, 0, U(-.3, .3)), U(.95, 1.1))
    for x, p in ((-3, "one"), (0, "up"), (3, "down")): o = inst(ppl[("up", "one", "down").index(p)], (x, 60, g_ + 1), (0, 0, math.pi), 1.15)
    for i in range(20):
        s_ = -1 if i % 2 else 1; x = s_ * (14 + (i // 2) * 4.6 + U(-1, 1)); y = 58 + U(-3.5, 5); c = rnd.choice([(1, .5, .16), (1, .32, .2), (.95, .7, .3), (.1, .7, .65)]); k = U(1.2, 1.8)
        lathe([(1.45, 0), (1.38, .5), (.75, 1.5), (.05, 2.2), (0, 2.3)], mat([v * .6 for v in c], .8, emit=c, strength=U(.9, 1.8)), (x, y, .95), (0, 0, U(0, 1)), 7, (k,) * 3)
    bulb = glow((1, .68, .28), 70)
    for x0, x1 in ((-46, -28), (-28, -10), (10, 28), (28, 46)):
        cyl((x0, 54.5, 1), (x0, 54.5, 6.2), .06, alu, seg=8); cyl((x1, 54.5, 1), (x1, 54.5, 6.2), .06, alu, seg=8)
        for i in range(27): t = i / 26; sphere((x0 + (x1 - x0) * t, 54.5, 6.1 - 1.9 * 4 * t * (1 - t)), .1, bulb, 8)
    fir = mat((.008, .022, .02), .9); bm = bmesh.new()
    for k in range(16):
        rr = 1.35 * (1 - k / 16) ** .9 + .05; z = .5 + k * .36; tip = bm.verts.new((0, 0, z + .75)); ring = []
        for q in range(26): a = q / 26 * 6.2832 + k; d_ = rr * (1 if q % 2 else .52) * U(.8, 1.12); ring.append(bm.verts.new((math.cos(a) * d_, math.sin(a) * d_, z - (.22 if q % 2 else .02) * rr)))
        for q in range(26): bm.faces.new((ring[q], ring[(q + 1) % 26], tip))
    t_ = obj(bm, fir, (0, 0, -40), smooth=False)
    for i in range(330): s_ = rnd.choice((-1, 1)); inst(t_, (s_ * (16 + 60 * rnd.random()), U(66, 73), .6), (0, 0, U(0, 6)), U(.8, 1.7))
    for x, y, k in ((-7.6, 6, 1.25), (-9.6, 7.5, 1.6), (-6.6, 9.5, .8), (7.4, 6.5, 1.15), (9.4, 7, 1.7), (11.4, 11, 1.5), (-11.8, 11, 1.5)): inst(t_, (x, y, -1.3), (0, 0, x), k)
    haze((0, 78, 3.5), (260, 14), (.06, .55, .55), .22, scale=5); light("SUN", (0, 0, 50), .28, (.3, 1, .75), .3, (10, 60, 0))
    camera((0, -6, 3.1), (0, 60, 14.6), 27, (0, 55, 4), 8)

def comedy():
    """A microphone and a stool in front of a brick wall"""
    start(exposure=.1)
    world((.01, .005, .004), (.02, .01, .006), 1)
    steel = mat((.75, .77, .82), .16, 1); black = mat((.012, .012, .016), .32, .2, coat=.6); grey = mat((.05, .05, .06), .35, .9)
    microphone(steel, black, grey, (-.35, 0, 1.86), (math.radians(20), math.radians(16), 0))
    m = mat((1, 1, 1), .8); N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]; t = N.new("ShaderNodeTexBrick"); c = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (12, 7, 1); L.new(c.outputs["UV"], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0])
    t.inputs["Color1"].default_value = (.34, .075, .035, 1); t.inputs["Color2"].default_value = (.17, .035, .02, 1); t.inputs["Mortar"].default_value = (.05, .035, .03, 1); t.inputs["Scale"].default_value = 1.9; t.inputs["Mortar Size"].default_value = .018; t.inputs["Mortar Smooth"].default_value = .4
    k = N.new("ShaderNodeBump"); k.inputs["Strength"].default_value = .9; k.inputs["Distance"].default_value = .06; k.invert = True; L.new(t.outputs["Fac"], k.inputs["Height"]); no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 55; k2 = N.new("ShaderNodeBump"); k2.inputs["Strength"].default_value = .35; k2.inputs["Distance"].default_value = .03; L.new(no.outputs[0], k2.inputs["Height"]); L.new(k.outputs[0], k2.inputs["Normal"]); L.new(k2.outputs[0], b.inputs["Normal"]); L.new(t.outputs["Color"], b.inputs["Base Color"])
    plane((0, 3.4, 2.5), 14, 8, m, (math.pi / 2, 0, 0)); box((0, 0, -1.35), (20, 12, .1), mat((.12, .05, .025), .28, coat=.5, bump=(4, .2)))
    # Neon: a smile and two eyes
    neon, pink = glow((1, .62, .08), 9), glow((1, .06, .32), 9); cx, cz = 1.55, 2.5
    tube([(cx + math.cos(i / 80 * 6.2832) * .82, 3.28, cz + math.sin(i / 80 * 6.2832) * .82) for i in range(80)], .03, neon, True)
    tube([(cx + math.cos(math.pi + i / 40 * math.pi) * .5, 3.28, cz - .02 + math.sin(math.pi + i / 40 * math.pi) * .48) for i in range(41)] + [(cx - .5, 3.28, cz - .02)], .026, pink)
    for sx in (-.3, .3): tube([(cx + sx + math.cos(i / 20 * math.pi) * .13, 3.28, cz + .26 + math.sin(i / 20 * math.pi) * .15) for i in range(21)], .026, pink)
    light("POINT", (cx, 3.0, cz), 60, (1, .45, .1), .5)
    # Bulbs on a wire
    for y, z, n_ in ((2.9, 4.05, 15), (1.7, 3.55, 11)):
        f_ = lambda q: z - .42 * 4 * ((q * 3) % 1) * (1 - (q * 3) % 1); X = 4.6 if y > 2 else 3
        tube([((q / 60 - .5) * 2 * X, y, f_(q / 60)) for q in range(61)], .012, black)
        for i in range(n_): q = (i + .5) / n_; p = V(((q - .5) * 2 * X, y, f_(q) - .12)); sphere(p, .075, glow((1, .6, .2), 22), 16); cyl(p + V((0, 0, .06)), p + V((0, 0, .15)), .035, black)
    light("AREA", (0, 1.8, 3.6), 45, (1, .62, .3), 3, (0, 3.4, 2))
    # Stool with a glass of water
    wood = mat((.3, .12, .04), .3, coat=.6, bump=(6, .15)); sx, sy, sz = 1.35, 1.15, .62
    lathe([(0, 0), (.34, 0), (.37, .03), (.37, .07), (.34, .09), (0, .09)], wood, (sx, sy, sz))
    for a in range(4): q = a * math.pi / 2 + .5; cyl((sx + math.cos(q) * .22, sy + math.sin(q) * .22, sz), (sx + math.cos(q) * .42, sy + math.sin(q) * .42, -1.3), .028, wood)
    glass = mat((.9, .97, 1), .02); glass.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 1; lathe([(.075, .09), (.095, .36), (.088, .36), (.07, .11), (0, .11)], glass, (sx + .03, sy - .05, sz))
    beam((-1.9, 1.4, 5.6), (-.2, .9, -1.2), .1, 1.5, (1, .8, .5), .26, .9); beam((3.2, 1.6, 5.6), (1.4, 1.3, -1.2), .1, 1.2, (1, .5, .25), .3, .9)
    light("SPOT", (-1.9, .6, 5.6), 900, (1, .86, .62), .2, (-.2, 1.2, 0), 50); light("AREA", (-2.4, -1.4, 3), 80, (1, .84, .62), .8, (-.35, 0, 1.7)); light("AREA", (2, 1.8, 2.8), 190, (1, .42, .14), .8, (-.35, 0, 1.7)); light("AREA", (-2.4, 1.8, 2), 130, (1, .12, .3), .8, (-.35, 0, 1.6))
    camera((0, -3.7, 1.5), (.1, 2, 1.62), 40, (-.35, -.2, 1.85), 1.5)

def bazaar():
    """A food street at night"""
    start(exposure=.1)
    world((.012, .008, .05), (.32, .09, .16), .7, 0)
    box((0, 20, -.5), (60, 80, 1), mat((.05, .04, .05), .12, bump=(5, .3, .03))); skin = mat((.014, .01, .016), .8); wood = mat((.2, .085, .035), .5, bump=(5, .3)); steel = mat((.6, .6, .62), .25, 1)
    def stripe(c): return imgmat(image("aw", 256, 32, lambda x, y: tuple(np.where((x * 7) % 1 < .5, v, w) for v, w in zip(c, (.92, .86, .76)))), rough=.8)
    bulb = glow((1, .62, .22), 24); warm = glow((1, .68, .34), 5)
    food = [mat((.75, .3, .05), .4, coat=.5), mat((.6, .04, .02), .3, coat=.6), mat((.15, .4, .04), .5), mat((.85, .65, .25), .5), mat((.4, .13, .03), .4, coat=.4)]
    names = [(.75, .03, .04), (.01, .33, .32), (.85, .38, .01), (.36, .03, .4)]
    for side in (-1, 1):
        for k in range(7):
            root = bpy.data.objects.new("s", None); bpy.context.collection.objects.link(root); c = names[(k + (side > 0) * 2) % 4]; P = []
            P += [box((0, 0, .5), (2.7, .9, 1), wood, .02), box((0, -.05, 1.03), (2.85, 1.1, .07), mat((.4, .22, .1), .35, coat=.5), .02), box((0, 1.3, 1.4), (2.8, .1, 2.8), mat([v * .35 for v in c], .8)), box((0, 1.2, 2.12), (2.5, .05, .1), warm)]
            for x in (-1.38, 1.38): P += [cyl((x, -.5, 0), (x, -.5, 2.55), .035, steel, seg=10), cyl((x, 1.25, 0), (x, 1.25, 3.1), .035, steel, seg=10)]
            aw = plane((0, .22, 2.86), 3.05, 2.35, stripe(c), (math.radians(17), 0, 0)); P.append(aw); P.append(plane((0, -.9, 2.42), 3.05, .3, stripe(c), (math.pi / 2, 0, 0)))
            for i in range(6): P.append(sphere((-1.25 + i * .5, -.92, 2.2), .05, bulb, 10))
            for i in range(7):
                x = -1.15 + i * .38; q = rnd.choice(food); P.append(lathe([(0, 0), (.15, 0), (.17, .035), (.16, .035), (.0, .012)], steel, (x, U(-.3, 0), 1.07), seg=20))
                for j in range(9): P.append(sphere((x + U(-.09, .09), P[0].location.y + U(-.25, .02), 1.12 + U(0, .1)), U(.035, .06), q, 10, (1, 1, U(.6, 1))))
            P.append(lathe([(0, 0), (.24, .02), (.3, .13), (.29, .13), (.2, .03)], steel, (.75, .25, 1.08))); v = person(rnd.choice(("one", "clap", "down")), mat(rnd.choice(((.02, .03, .06), (.05, .015, .02), (.02, .04, .03))), .8)); v.location = (U(-.6, .6), .8, 0); v.rotation_euler = (0, 0, math.pi); P.append(v)
            for o in P: o.parent = root
            root.location = (side * 3.75, 2.6 + k * 3.35, 0); root.rotation_euler = (0, 0, side * -math.radians(74)); q = root.location; light("AREA", (q.x - side * .1, q.y - .2, 2.3), 34, (1, .58, .26), 1.4, (q.x - side * .3, q.y, .8)); haze((q.x - side * .5, q.y - .5, 2.1), (1.3, 2.2), (1, .75, .55), .16, scale=4)
    for r_ in range(11):
        y = 1.6 + r_ * 2.3; f_ = lambda q: 4.5 - .85 * 4 * q * (1 - q)
        tube([((q / 30 - .5) * 8.6, y, f_(q / 30)) for q in range(31)], .012, skin, res=2)
        for i in range(13): q = (i + .5) / 13; sphere(((q - .5) * 8.6, y, f_(q) - .08), .065, [bulb, bulb, glow((1, .3, .1), 18), glow((.1, .75, .7), 14)][i % 4], 12)
    ppl = [person(p, skin) for p in ("down", "down", "one", "phone")]
    for o in ppl: o.location = (0, 0, -40)
    for i in range(85): y = 6.5 + 22 * rnd.random() ** .8; inst(rnd.choice(ppl), (U(-2.0, 2.0), y, 0), (0, 0, rnd.choice((0, 0, math.pi)) + U(-.6, .6)), U(.9, 1.05))
    box((0, 30, 3.6), (9, .5, 1.2), mat((.1, .01, .06), .6)); arc = [(math.cos(t) * 4.6, 29.6, 3 + math.sin(t) * 4) for t in [math.pi * i / 40 for i in range(41)]]; tube(arc, .09, glow((1, .3, .1), 9)); tube([(x * .93, y, 3 + (z - 3) * .93) for x, y, z in arc], .05, glow((1, .75, .2), 9))
    haze((0, 27, 3), (22, 11), (1, .3, .25), .5); haze((0, 14, 2.2), (14, 6), (1, .45, .2), .16)
    camera((0, -1.7, 2.0), (0, 12, 2.05), 26, (0, 5, 1.6), 2.6)

t = time.time(); globals()[NAME](); print("built", round(time.time() - t, 1)); render(OUT); print("DONE", NAME, round(time.time() - t, 1))
