import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise

rnd = random.Random(7)
V = Vector

def reset(w=1600, h=1084, samples=160, exposure=0.0, look="AgX - Medium High Contrast"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"
    p.get_devices()
    for d in p.devices: d.use = d.type == "OPTIX"
    s.cycles.device = "GPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 8
    s.cycles.transparent_max_bounces = 64
    s.cycles.sample_clamp_indirect = 4
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.image_settings.file_format = "PNG"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = look
    s.view_settings.exposure = exposure
    wd = bpy.data.worlds.new("w"); s.world = wd; wd.use_nodes = True
    return s

def world(top, horizon, strength=1.0, stars=0):
    """Vertical gradient sky, with optional stars"""
    n = bpy.context.scene.world.node_tree; N, L = n.nodes, n.links
    N.clear()
    tc = N.new("ShaderNodeTexCoord"); sep = N.new("ShaderNodeSeparateXYZ"); ramp = N.new("ShaderNodeValToRGB")
    bg = N.new("ShaderNodeBackground"); out = N.new("ShaderNodeOutputWorld")
    L.new(tc.outputs["Generated"], sep.inputs[0]); L.new(sep.outputs["Z"], ramp.inputs[0])
    ramp.color_ramp.elements[0].color = (*horizon, 1); ramp.color_ramp.elements[1].color = (*top, 1); ramp.color_ramp.elements[1].position = 0.5
    col = ramp.outputs[0]
    if stars:
        vo = N.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 190
        L.new(tc.outputs["Generated"], vo.inputs["Vector"])
        mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.0; mr.inputs[2].default_value = 0.075; mr.inputs[3].default_value = stars; mr.inputs[4].default_value = 0
        L.new(vo.outputs["Distance"], mr.inputs[0])
        no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 40; L.new(tc.outputs["Generated"], no.inputs["Vector"])
        gt = N.new("ShaderNodeMapRange"); gt.inputs[1].default_value = .5; gt.inputs[2].default_value = .7; L.new(no.outputs[0], gt.inputs[0])
        mu = N.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; L.new(mr.outputs[0], mu.inputs[0]); L.new(gt.outputs[0], mu.inputs[1])
        ad = N.new("ShaderNodeVectorMath"); ad.operation = "ADD"; L.new(ramp.outputs[0], ad.inputs[0]); L.new(mu.outputs[0], ad.inputs[1])
        col = ad.outputs[0]
    L.new(col, bg.inputs[0]); bg.inputs[1].default_value = strength; L.new(bg.outputs[0], out.inputs[0])

def mat(color=(.5, .5, .5), rough=.5, metal=0., emit=None, strength=1., coat=0., bump=None, spec=.5, alpha=None):
    m = bpy.data.materials.new("m"); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat; b.inputs["Specular IOR Level"].default_value = spec
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = strength
    if bump:
        t = N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = bump[0]; t.inputs["Detail"].default_value = 8
        k = N.new("ShaderNodeBump"); k.inputs["Strength"].default_value = bump[1]; k.inputs["Distance"].default_value = bump[2] if len(bump) > 2 else .02
        c = N.new("ShaderNodeTexCoord"); L.new(c.outputs["Object"], t.inputs["Vector"]); L.new(t.outputs[0], k.inputs["Height"]); L.new(k.outputs[0], b.inputs["Normal"])
    return m

def glow(color, strength):
    m = bpy.data.materials.new("g"); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    e = N.new("ShaderNodeEmission"); e.inputs[0].default_value = (*color, 1); e.inputs[1].default_value = strength
    o = N.new("ShaderNodeOutputMaterial"); L.new(e.outputs[0], o.inputs[0]); return m

def imgmat(img, strength=0., rough=.8, metal=0., scale=None, bumps=0.):
    """Picture as colour, or as light when strength is set"""
    m = bpy.data.materials.new("i"); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
    t = N.new("ShaderNodeTexImage"); t.image = img
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if scale:
        c = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (*scale, 1)
        L.new(c.outputs["UV"], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0])
    if strength:
        b.inputs["Base Color"].default_value = (0, 0, 0, 1); L.new(t.outputs[0], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = strength
    else: L.new(t.outputs[0], b.inputs["Base Color"])
    if bumps:
        k = N.new("ShaderNodeBump"); k.inputs["Strength"].default_value = bumps; L.new(t.outputs[0], k.inputs["Height"]); L.new(k.outputs[0], b.inputs["Normal"])
    return m

def image(name, w, h, fn):
    """fn(x, y) with 0..1 numpy grids returns r, g, b"""
    import numpy as np
    y, x = np.mgrid[0:h, 0:w]; r, g, b = fn((x + .5) / w, (y + .5) / h)
    a = np.ones((h, w, 4), dtype=np.float32); a[..., 0] = r; a[..., 1] = g; a[..., 2] = b
    im = bpy.data.images.new(name, w, h); im.pixels.foreach_set(np.clip(a, 0, 1).ravel()); im.update(); im.pack(); return im

def obj(me, m=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    if isinstance(me, bmesh.types.BMesh):
        bm = me; me = bpy.data.meshes.new("x"); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new("o", me); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; o.scale = scale
    if m and not me.materials: me.materials.append(m)
    return o

def inst(o, loc, rot=(0, 0, 0), scale=1):
    c = bpy.data.objects.new("c", o.data); bpy.context.collection.objects.link(c)
    c.location = loc; c.rotation_euler = rot; c.scale = (scale,) * 3 if not hasattr(scale, "__len__") else scale
    return c

def sphere(loc, r, m, seg=32, scale=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r); return obj(bm, m, loc, scale=scale)

def cyl(a, b, r, m, r2=None, seg=24, caps=True, smooth=True):
    a, b = V(a), V(b); d = b - a
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    o = obj(bm, m, (a + b) / 2, smooth=False)
    if smooth:
        for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    o.rotation_mode = "QUATERNION"; o.rotation_quaternion = V((0, 0, 1)).rotation_difference(d); return o

def box(loc, size, m, bevel=0., rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    o = obj(bm, m, loc, rot, smooth=False)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 4
        for p in o.data.polygons: p.use_smooth = True
    return o

def plane(loc, w, h, m, rot=(0, 0, 0)):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0))]
    fc = bm.faces.new(vs); uv = bm.loops.layers.uv.new()
    for l, c in zip(fc.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = c
    return obj(bm, m, loc, rot, smooth=False)

def lathe(profile, m, loc=(0, 0, 0), rot=(0, 0, 0), seg=64, scale=(1, 1, 1)):
    """profile: list of (radius, z)"""
    bm = bmesh.new(); rings = []
    for r, z in profile:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if profile[0][0] > 1e-4: bm.faces.new(rings[0][::-1])
    if profile[-1][0] > 1e-4: bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(bm, m, loc, rot, scale)

def tube(points, r, m, closed=False, res=6):
    c = bpy.data.curves.new("t", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = res
    s = c.splines.new("POLY"); s.points.add(len(points) - 1); s.use_cyclic_u = closed
    for p, q in zip(s.points, points): p.co = (*q, 1)
    o = bpy.data.objects.new("t", c); bpy.context.collection.objects.link(o)
    if m: c.materials.append(m)
    return o

def beam(a, b, r1, r2, color, strength, power=1.5):
    """Light shaft in haze: a see-through cone that fades with distance and at its edges"""
    a, b = V(a), V(b); d = b - a; L_ = d.length
    m = bpy.data.materials.new("beam"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    tc = N.new("ShaderNodeTexCoord"); sp = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"], sp.inputs[0])
    mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -L_ / 2; mr.inputs[2].default_value = L_ / 2; mr.inputs[3].default_value = 1; mr.inputs[4].default_value = 0; L.new(sp.outputs[2], mr.inputs[0])
    pw = N.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = power; L.new(mr.outputs[0], pw.inputs[0])
    lw = N.new("ShaderNodeLayerWeight"); lw.inputs[0].default_value = .5; iv = N.new("ShaderNodeMath"); iv.operation = "SUBTRACT"; iv.inputs[0].default_value = 1; L.new(lw.outputs["Facing"], iv.inputs[1])
    p2 = N.new("ShaderNodeMath"); p2.operation = "POWER"; p2.inputs[1].default_value = 2.2; L.new(iv.outputs[0], p2.inputs[0])
    no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 2.2 / max(r2, .1); no.inputs["Detail"].default_value = 3; L.new(tc.outputs["Object"], no.inputs["Vector"])
    nm = N.new("ShaderNodeMapRange"); nm.inputs[1].default_value = .3; nm.inputs[2].default_value = .7; nm.inputs[3].default_value = .55; nm.inputs[4].default_value = 1.15; L.new(no.outputs[0], nm.inputs[0])
    x = pw.outputs[0]
    for o in (p2.outputs[0], nm.outputs[0]):
        k = N.new("ShaderNodeMath"); k.operation = "MULTIPLY"; L.new(x, k.inputs[0]); L.new(o, k.inputs[1]); x = k.outputs[0]
    k = N.new("ShaderNodeMath"); k.operation = "MULTIPLY"; k.inputs[1].default_value = strength; L.new(x, k.inputs[0])
    e = N.new("ShaderNodeEmission"); e.inputs[0].default_value = (*color, 1); L.new(k.outputs[0], e.inputs[1])
    t = N.new("ShaderNodeBsdfTransparent"); ad = N.new("ShaderNodeAddShader"); L.new(t.outputs[0], ad.inputs[0]); L.new(e.outputs[0], ad.inputs[1])
    out = N.new("ShaderNodeOutputMaterial"); L.new(ad.outputs[0], out.inputs[0])
    o = cyl(a, b, r1, m, r2, seg=48, caps=False); o.visible_shadow = False; o.visible_diffuse = False; return o

def haze(loc, size, color, strength, rot=(math.pi / 2, 0, 0), scale=2.5):
    """Soft glowing smoke on a card"""
    m = bpy.data.materials.new("haze"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    tc = N.new("ShaderNodeTexCoord"); gr = N.new("ShaderNodeTexGradient"); gr.gradient_type = "SPHERICAL"
    mp = N.new("ShaderNodeMapping"); mp.inputs["Location"].default_value = (-1, -1, 0); mp.inputs["Scale"].default_value = (2, 2, 1); L.new(tc.outputs["UV"], mp.inputs[0]); L.new(mp.outputs[0], gr.inputs[0])
    no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = scale; no.inputs["Detail"].default_value = 6; no.inputs["Distortion"].default_value = .6; L.new(tc.outputs["UV"], no.inputs["Vector"])
    nm = N.new("ShaderNodeMapRange"); nm.inputs[1].default_value = .35; nm.inputs[2].default_value = .75; L.new(no.outputs[0], nm.inputs[0])
    k = N.new("ShaderNodeMath"); k.operation = "MULTIPLY"; L.new(gr.outputs[1], k.inputs[0]); L.new(nm.outputs[0], k.inputs[1])
    k2 = N.new("ShaderNodeMath"); k2.operation = "MULTIPLY"; k2.inputs[1].default_value = strength; L.new(k.outputs[0], k2.inputs[0])
    e = N.new("ShaderNodeEmission"); e.inputs[0].default_value = (*color, 1); L.new(k2.outputs[0], e.inputs[1])
    t = N.new("ShaderNodeBsdfTransparent"); ad = N.new("ShaderNodeAddShader"); L.new(t.outputs[0], ad.inputs[0]); L.new(e.outputs[0], ad.inputs[1])
    out = N.new("ShaderNodeOutputMaterial"); L.new(ad.outputs[0], out.inputs[0])
    o = plane(loc, size[0], size[1], m, rot); o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False; return o

def light(kind, loc, energy, color=(1, 1, 1), size=1., target=None, angle=40, blend=.5):
    d = bpy.data.lights.new("l", kind); d.energy = energy; d.color = color
    if kind == "AREA": d.size = size
    elif kind == "SUN": d.angle = size
    else: d.shadow_soft_size = size
    if kind == "SPOT": d.spot_size = math.radians(angle); d.spot_blend = blend
    o = bpy.data.objects.new("l", d); bpy.context.collection.objects.link(o); o.location = loc
    if target: o.rotation_euler = (V(target) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    return o

def camera(loc, target, lens=35, focus=None, fstop=2.8, blades=0):
    c = bpy.data.cameras.new("c"); c.lens = lens; o = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (V(target) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    if focus: c.dof.use_dof = True; c.dof.focus_distance = (V(focus) - V(loc)).length; c.dof.aperture_fstop = fstop; c.dof.aperture_blades = blades
    bpy.context.scene.camera = o; return o

def person(pose, m, r=None):
    """A smooth standing figure seen from behind, facing +y. Feet at z = 0."""
    r = r or rnd; tmp = []
    c = lambda a, b, ra, rb=None: tmp.append(cyl(a, b, ra, None, rb, 12))
    s = lambda p, ra, sc=(1, 1, 1): tmp.append(sphere(p, ra, None, 16, sc))
    s((0, 0, 1.62), .105, (.88, 1, 1.18)); c((0, 0, 1.4), (0, 0, 1.56), .055)
    s((0, 0, 1.25), .19, (1.12, .62, 1.05)); s((0, 0, 1.02), .165, (1.0, .66, 1.2)); s((0, 0, .9), .17, (1.05, .72, .8))
    s((-.18, 0, 1.38), .075); s((.18, 0, 1.38), .075); s((0, 0, 1.38), .12, (1.6, .7, .7))
    for x in (-.09, .09): c((x, 0, .9), (x * 1.1, 0, .48), .085, .062); c((x * 1.1, 0, .48), (x * 1.1, 0, .05), .06, .045)
    def arm(side, elbow, hand):
        a = (side * .2, 0, 1.38); c(a, elbow, .052, .043); s(elbow, .044); c(elbow, hand, .042, .032); s(hand, .046)
    j = lambda k: r.uniform(-k, k)
    if pose == "up":
        for sd in (-1, 1): arm(sd, (sd * (.3 + j(.05)), .04, 1.62 + j(.05)), (sd * (.25 + j(.1)), .08, 1.93 + j(.08)))
    elif pose == "phone":
        arm(-1, (-.27, .02, 1.12), (-.22, .1, .88)); arm(1, (.3, .12, 1.5), (.16, .28, 1.78))
    elif pose == "one":
        arm(-1, (-.28, .05, 1.14), (-.16, .2, 1.05)); arm(1, (.3 + j(.05), .04, 1.63), (.3 + j(.12), .1, 1.95))
    elif pose == "clap":
        for sd in (-1, 1): arm(sd, (sd * .3, .12, 1.55), (sd * .05, .2, 1.85))
    else:
        for sd in (-1, 1): arm(sd, (sd * .27, 0, 1.12), (sd * .25, .06, .86))
    o = join(tmp); md = o.modifiers.new("r", "REMESH"); md.mode = "VOXEL"; md.voxel_size = .018; md.use_smooth_shade = True
    sm = o.modifiers.new("s", "SMOOTH"); sm.iterations = 6
    apply(o); o.data.materials.clear(); o.data.materials.append(m); return o

def join(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o

def apply(o):
    d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); o.modifiers.clear(); o.data = me
    for p in me.polygons: p.use_smooth = True

def truss(a, b, w, m, step=None):
    """Square lattice truss from a to b"""
    a, b = V(a), V(b); d = (b - a); n = d.normalized(); up = V((0, 0, 1)) if abs(n.z) < .9 else V((0, 1, 0))
    x = n.cross(up).normalized() * w / 2; y = n.cross(x).normalized() * w / 2; step = step or w
    cs = [x + y, x - y, -x - y, -x + y]; k = max(1, int(d.length / step)); parts = []
    for c in cs: parts.append(cyl(a + c, b + c, w * .06, m, seg=8))
    for i in range(k):
        p, q = a + d * i / k, a + d * (i + 1) / k
        for j in range(4): parts.append(cyl(p + cs[j], q + cs[(j + 1) % 4], w * .032, m, seg=6)); parts.append(cyl(p + cs[j], p + cs[(j + 1) % 4], w * .032, m, seg=6))
    return parts

def render(path):
    s = bpy.context.scene; s.render.filepath = path; bpy.ops.render.render(write_still=True)
