"""The things on the site, modelled in Blender: hair shears, a lipstick, rolled towels, a serum dropper and a kettlebell, and the
tools to light and photograph them (Cycles, on the processor). The camera lens is in lens.py, the name in metal in name.py."""
import bpy, math, sys, os, random
from mathutils import Vector

# ------------------------------------------------------------------ scene
def reset(w, h, spp=96, transparent=True, exposure=0.0, look='Khronos PBR Neutral'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.cycles.samples = spp; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = 0.02
    s.cycles.use_denoising = True
    try: s.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception as e: print('denoiser', e)
    s.cycles.max_bounces = 10; s.cycles.transparent_max_bounces = 12; s.cycles.transmission_bounces = 10; s.cycles.glossy_bounces = 5
    s.cycles.caustics_reflective = False; s.cycles.caustics_refractive = False; s.cycles.blur_glossy = 0.6
    s.cycles.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.render.image_settings.color_depth = '8'
    try: s.view_settings.view_transform = look
    except Exception as e: print('view', e); s.view_settings.view_transform = 'Standard'
    s.view_settings.exposure = exposure
    return s

def world(color=(1, 1, 1), strength=1.0, grad=None):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes['Background']; bg.inputs[0].default_value = (*color, 1); bg.inputs[1].default_value = strength
    if grad:  # stops along the height of the sky: [(0..1, value)]
        tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); mp = nt.nodes.new('ShaderNodeMapRange'); cr = nt.nodes.new('ShaderNodeValToRGB')
        mp.inputs[1].default_value = -1; mp.inputs[2].default_value = 1
        nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], mp.inputs[0]); nt.links.new(mp.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
        el = cr.color_ramp.elements
        while len(el) > 1: el.remove(el[-1])
        el[0].position, el[0].color = grad[0][0], (grad[0][1],) * 3 + (1,)
        for p, v in grad[1:]:
            e = el.new(p); e.color = (v, v, v, 1)

def area(loc, target, size, power, color=(1, 1, 1), shape='RECTANGLE', size_y=None, spread=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = color; l.shape = shape; l.size = size; l.size_y = size_y or size
    if spread: l.spread = math.radians(spread)
    o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def camera(loc, target, lens=85, ortho=None, shift=(0, 0), fstop=None):
    c = bpy.data.cameras.new('c'); c.lens = lens; c.shift_x, c.shift_y = shift
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o
    if fstop: c.dof.use_dof = True; c.dof.focus_distance = (Vector(target) - Vector(loc)).length; c.dof.aperture_fstop = fstop
    return o

def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)

# ------------------------------------------------------------------ materials
def mat(name, base=(.8, .8, .8), rough=.4, metal=0.0, coat=0.0, coat_rough=.05, trans=0.0, ior=1.5, sheen=0.0, spec=.5, sss=0.0, aniso=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; I = b.inputs
    I['Base Color'].default_value = (*base, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal
    I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = coat_rough; I['Transmission Weight'].default_value = trans; I['IOR'].default_value = ior
    I['Sheen Weight'].default_value = sheen; I['Specular IOR Level'].default_value = spec; I['Subsurface Weight'].default_value = sss; I['Anisotropic'].default_value = aniso
    return m
def bump(m, scale=80, strength=.15, dist=.01, kind='NOISE', stretch=None, detail=6, rough_var=None):
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    if stretch: mp.inputs['Scale'].default_value = stretch
    t = nt.nodes.new('ShaderNodeTexNoise' if kind == 'NOISE' else 'ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value = scale
    if kind == 'NOISE': t.inputs['Detail'].default_value = detail
    nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs['Vector'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist
    nt.links.new(t.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    if rough_var:
        r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value, r.inputs[4].default_value = rough_var
        nt.links.new(t.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Roughness'])
    return m

STEEL = lambda: mat('steel', (.78, .79, .80), .13, 1.0)
LACQUER = lambda: mat('lacquer', (.006, .006, .007), .18, 0, coat=1, coat_rough=.03)
LIP = lambda: mat('lip', (.62, .006, .022), .32, 0, coat=.25, coat_rough=.25, sss=.0, spec=.5)
IRON = lambda: bump(mat('iron', (.012, .012, .0135), .40, 0, spec=.55), scale=70, strength=.22, dist=.012, detail=3)
RUBBER = lambda: mat('rubber', (.012, .012, .013), .48)
TOWEL = lambda: bump(mat('towel', (.86, .855, .845), .95, sheen=.6), scale=60, strength=.55, dist=.02, detail=3)

# ------------------------------------------------------------------ mesh helpers
def new_mesh(name, verts, faces, m=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if m: o.data.materials.append(m)
    return o
def lathe(name, prof, m, seg=144, closed=False):
    """prof: [(r, z)] from the axis outwards and up."""
    v, f = [], []; n = len(prof)
    for i in range(seg):
        a = 2 * math.pi * i / seg; c, s = math.cos(a), math.sin(a)
        v += [(r * c, r * s, z) for r, z in prof]
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1 + (1 if closed else 0)):
            k2 = (k + 1) % n; f.append((i * n + k, j * n + k, j * n + k2, i * n + k2))
    o = new_mesh(name, v, f, m)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    return o
def rounded(points, radius, steps=8):
    """Round the corners of a poly-line [(r, z)]; radius may be a list."""
    out = []
    for i, p in enumerate(points):
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        if i in (0, len(points) - 1) or not r: out.append(p); continue
        a, b, c = Vector(points[i - 1]), Vector(p), Vector(points[i + 1]); u, w = (a - b), (c - b)
        d = min(r, u.length * .49, w.length * .49); s, e = b + u.normalized() * d, b + w.normalized() * d
        for k in range(steps + 1):
            t = k / steps; q = s * (1 - t) ** 2 + b * 2 * t * (1 - t) + e * t * t; out.append((q.x, q.y))
    return out
def parent(objs, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
    for o in objs: o.parent = e
    e.location = loc; e.rotation_euler = rot; e.scale = (scale,) * 3
    return e
def apply_mods(o):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    o.select_set(False)

# ------------------------------------------------------------------ the five objects (each stands on z = 0, centred on x)
def kettlebell():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=96, radius=1.0, location=(0, 0, .90)); body = bpy.context.object
    bpy.ops.object.transform_apply(location=True)
    for v in body.data.vertices:
        if v.co.z < 0: v.co.z = 0
    cu = bpy.data.curves.new('h', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .172; cu.bevel_resolution = 14; cu.resolution_u = 24; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); pts = [(-.40, 0, 1.45), (-.62, 0, 1.75), (-.76, 0, 2.12), (-.70, 0, 2.56), (-.36, 0, 2.69), (0, 0, 2.70), (.36, 0, 2.69), (.70, 0, 2.56), (.76, 0, 2.12), (.62, 0, 1.75), (.40, 0, 1.45)]
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (*c, 1)
    sp.order_u = 4; sp.use_endpoint_u = True
    h = bpy.data.objects.new('h', cu); bpy.context.collection.objects.link(h)
    bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); bpy.context.view_layer.objects.active = h; bpy.ops.object.convert(target='MESH')
    body.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
    r = body.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .022; r.use_smooth_shade = True
    s = body.modifiers.new('s', 'CORRECTIVE_SMOOTH') if False else body.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 14
    apply_mods(body)
    for v in body.data.vertices:
        if v.co.z < .012: v.co.z = 0
    body.data.materials.clear(); body.data.materials.append(IRON()); body.data.shade_smooth()
    return parent([body])

def lipstick(cap=True):
    lac, st = LACQUER(), STEEL(); objs = []
    objs.append(lathe('base', rounded([(0, 0), (.52, 0), (.52, 1.22), (0, 1.22)], [0, .035, .03, 0]), lac))
    objs.append(lathe('ring', rounded([(0, 1.2), (.455, 1.2), (.455, 1.36), (0, 1.36)], [0, .01, .02, 0]), st))
    objs.append(lathe('tube', rounded([(0, 1.3), (.405, 1.3), (.405, 1.98), (.34, 1.98), (.34, 1.86), (0, 1.86)], [0, 0, .018, .012, 0, 0]), st))
    # the bullet: a domed stick, cut on a slant, its edge softened
    prof = [(0, 1.7), (.328, 1.7), (.328, 2.62)] + [(.328 * math.cos(a), 2.62 + .50 * math.sin(a)) for a in [math.pi / 2 * k / 20 for k in range(1, 21)]]
    b = lathe('bullet', prof, LIP(), seg=192)
    bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active = b
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    ang = math.radians(50); n = Vector((math.sin(ang), -.28, math.cos(ang))).normalized()
    bpy.ops.mesh.bisect(plane_co=(0.02, 0, 2.70), plane_no=n, use_fill=True, clear_outer=True, clear_inner=False); bpy.ops.object.mode_set(mode='OBJECT')
    bv = b.modifiers.new('b', 'BEVEL'); bv.width = .035; bv.segments = 6; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(28); apply_mods(b); b.data.shade_auto_smooth(angle=math.radians(40)) if hasattr(b.data, 'shade_auto_smooth') else b.data.shade_smooth()
    objs.append(b)
    if cap:
        c = lathe('cap', rounded([(0, 0), (.525, 0), (.525, 1.78), (0, 1.78)], [0, .03, .045, 0]), lac); c.location = (-1.12, .62, 0); objs.append(c)
        band = lathe('band', rounded([(.30, .0), (.531, .0), (.531, .07), (.30, .07)], [0, .008, .008, 0]), st); band.location = (-1.12, .62, .055); objs.append(band)
    return parent(objs)

def dropper():
    glass = mat('glass', (.965, .98, .985), .015, trans=1, ior=1.46); liquid = mat('liquid', (.97, .93, .84), .0, trans=1, ior=1.34); st, rb = STEEL(), RUBBER(); objs = []
    outer = rounded([(0, 0), (.66, 0), (.66, 1.42), (.27, 1.66), (.27, 1.86)], [0, .09, .26, .10, 0], 12); inner = rounded([(.205, 1.86), (.205, 1.64), (.585, 1.37), (.585, .13), (0, .13)], [0, .10, .22, .08, 0], 12)
    objs.append(lathe('bottle', outer + inner, glass, seg=192))
    objs.append(lathe('liquid', rounded([(0, .131), (.584, .131), (.584, 1.13), (0, 1.13)], [0, .08, .015, 0], 10), liquid, seg=192))
    objs.append(lathe('collar', rounded([(0, 1.76), (.335, 1.76), (.335, 2.18), (.25, 2.20), (0, 2.20)], [0, .012, .03, 0, 0]), st))
    objs.append(lathe('bulb', rounded([(0, 2.18), (.215, 2.18), (.215, 2.30), (.19, 2.36), (.205, 2.52), (.195, 2.86), (.0, 2.95)], [0, .01, .03, .06, .10, .12, 0], 10), rb))
    objs.append(lathe('pipe', [(.0, .38), (.03, .36), (.055, .42), (.06, .62), (.06, 1.9), (.045, 1.9), (.045, .62), (.03, .42), (0, .42)], mat('pg', (.97, .985, .99), .01, trans=1, ior=1.46), seg=64))
    return parent(objs)

def towel_roll(seed=0, length=2.5):
    rnd = random.Random(seed); t = .118; turns = 3.55; r0 = .075; pitch = t * 1.10; N = 680
    pts = []
    for i in range(N + 1):
        th = turns * 2 * math.pi * i / N; r = r0 + pitch * th / (2 * math.pi); r += .010 * math.sin(2.1 * th + seed) * min(1, th / 9)
        a = th + 2.2; pts.append((r * math.cos(a), r * math.sin(a)))
    M = 60; v, f = [], []
    for j in range(M + 1):
        u = j / M; y = (u - .5) * length
        for i, (x, z) in enumerate(pts):
            edge = .018 * math.sin(i * .11 + seed) + .012 * math.sin(i * .037 * 3 + seed)
            v.append((x, y + edge * (1 if u > .5 else -1) * abs(2 * u - 1), z))
    n = N + 1
    for j in range(M):
        for i in range(N): f.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i))
    o = new_mesh('towel', v, f, TOWEL())
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = t * .92; so.offset = 0
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = t * .40; bv.segments = 5; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(50)
    ss = o.modifiers.new('ss', 'SUBSURF'); ss.levels = 2; ss.render_levels = 2
    tx = bpy.data.textures.new('c', 'CLOUDS'); tx.noise_scale = .16; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = .020; d.mid_level = .5
    t2 = bpy.data.textures.new('n', 'CLOUDS'); t2.noise_scale = .016; t2.noise_depth = 1; d2 = o.modifiers.new('d2', 'DISPLACE'); d2.texture = t2; d2.strength = .020; d2.mid_level = .5
    return o, r0 + pitch * turns + t / 2
def towels():
    objs = []; R = 0
    for k, (x, z, rot) in enumerate([(-1, 0, .5), (1, 0, 2.1), (0, 1, 4.0)]):
        o, R = towel_roll(k + 1); h = R * math.sqrt(3) * .97
        o.location = (x * R * 1.0, 0, R * .985 + z * h); o.rotation_euler = (0, rot, 0); objs.append(o)
    return parent(objs)

def shears():
    from shapely.geometry import Polygon, LineString, Point
    from shapely.ops import unary_union
    from shapely import affinity
    def half():
        blade = Polygon([(-.03, -.12), (-.045, 2.50), (-.01, 2.56), (.035, 2.52), (.20, .95), (.245, .30), (.235, .02), (.12, -.16), (-.03, -.12)])
        path = [(.10, .12), (.04, -.30), (-.06, -.72), (-.17, -1.12), (-.24, -1.32)]; widths = [.135, .115, .088, .080, .080]
        shank = unary_union([LineString([path[i], path[i + 1]]).buffer((widths[i] + widths[i + 1]) / 2) for i in range(4)])
        ring_o = affinity.rotate(affinity.scale(Point(-.43, -1.72).buffer(1, 64), .435, .54), 16); ring_i = affinity.rotate(affinity.scale(Point(-.43, -1.72).buffer(1, 64), .305, .41), 16)
        g = unary_union([blade, shank, ring_o]); keep = blade
        g = g.buffer(.09, 32).buffer(-.09, 32)          # fillet the inside corners
        return unary_union([g, keep]).difference(ring_i)
    def solid(poly, m, y, th=.05, bev=.030):
        cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = th; cu.bevel_depth = bev; cu.bevel_resolution = 5; cu.offset = -bev
        for ring in [poly.exterior, *poly.interiors]:
            c = list(ring.simplify(.0015).coords)[:-1]; sp = cu.splines.new('POLY'); sp.points.add(len(c) - 1); sp.use_cyclic_u = True
            for p, (x, z) in zip(sp.points, c): p.co = (x, z, 0, 1)
        o = bpy.data.objects.new('s', cu); bpy.context.collection.objects.link(o); o.data.materials.append(m); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, y, 0)
        return o
    st = bump(mat('blade', (.80, .81, .82), .14, 1.0), scale=3, strength=.03, dist=.004, stretch=(60, 1, 60), rough_var=(.10, .19)); g = half(); a = 11
    A = solid(affinity.rotate(g, -a, origin=(0, 0)), st, -.075); B = solid(affinity.rotate(affinity.scale(g, -1, 1, origin=(0, 0)), a, origin=(0, 0)), st, .075)
    sc = lathe('screw', rounded([(0, 0), (.115, 0), (.115, .07), (0, .085)], [0, 0, .03, 0]), STEEL(), seg=96); sc.rotation_euler = (math.pi / 2, 0, 0); sc.location = (0, -.15, .05)
    slot = new_mesh('slot', [(-.085, 0, -.012), (.085, 0, -.012), (.085, 0, .012), (-.085, 0, .012)], [(0, 1, 2, 3)], RUBBER(), False); slot.location = (0, -.237, .05); slot.rotation_euler = (0, .6, 0)
    e = parent([A, B, sc, slot]); e.location = (0, 0, 2.30)
    return parent([e])

def catcher(size=60):
    o = new_mesh('floor', [(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)], mat('f', (.9, .9, .9), .8), False); o.is_shadow_catcher = True
    return o
