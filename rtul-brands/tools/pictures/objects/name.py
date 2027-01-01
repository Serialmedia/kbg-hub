"""The name in metal, twice: with the light on it (lit) and almost without (dim). site.js lets one cross over the other."""
from studio import *
from svgpathtools import parse_path
import time

# the wordmark redrawn with exact straight edges and smooth curves, in the same 651 x 98 box as the traced one
R = ("M0.25 0.2H138C163.6 0.2 178.4 10.2 178.4 27.5C178.4 44.8 163.6 54.9 138 54.9H109.6L174 96.15H144L81.5 54.9H17.1V96.15H0.25V44H138"
     "C151.6 44 160.4 38.2 160.4 27.4C160.4 16.4 151 10.65 134 10.65H0.25Z")
T = "M194.2 0.2H337.5V10.65H274.4V96.15H257.3V10.65H194.2Z"
U = ("M353.65 0.2H370.4V60.5C370.4 77.6 394.6 88.15 431 88.15C467.4 88.15 492.1 77.6 492.1 60.5V0.2H508.3V63.5C508.3 85.2 478.6 98.15 431 98.15"
     "C383.3 98.15 353.65 85.2 353.65 63.5Z")
L = "M529.5 0.2H546.4V85.7H650.8V96.15H529.5Z"

def wordmark(m, width=13.0, depth=.42, bev=.035):
    k = width / 651; objs = []
    for d in (R, T, U, L):
        path = parse_path(d); pts = []
        for seg in path:
            n = 1 if seg.__class__.__name__ == 'Line' else 40
            for i in range(n):
                z = seg.point(i / n); pts.append((z.real, z.imag))
        clean = [p for i, p in enumerate(pts) if i == 0 or (abs(p[0] - pts[i - 1][0]) + abs(p[1] - pts[i - 1][1])) > 1e-4]
        cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = depth / 2 - bev; cu.bevel_depth = bev; cu.bevel_resolution = 5; cu.offset = -bev
        sp = cu.splines.new('POLY'); sp.points.add(len(clean) - 1); sp.use_cyclic_u = True
        for p, (x, y) in zip(sp.points, clean): p.co = ((x - 325.5) * k, (98.15 - y) * k, 0, 1)
        o = bpy.data.objects.new('w', cu); bpy.context.collection.objects.link(o); o.data.materials.append(m); o.rotation_euler = (math.pi / 2, 0, 0); objs.append(o)
    return parent(objs)

def titanium():
    m = mat('ti', (.56, .545, .525), .30, 1.0, aniso=.0)
    return bump(m, scale=2.2, strength=.10, dist=.012, stretch=(1.2, 60, 60), detail=8, rough_var=(.24, .40))

def dark_floor(rough=.16):
    m = mat('fl', (.0015, .0015, .0016), rough, 0, spec=.5)
    return new_mesh('floor', [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], m, False)

def linked(light, objs):
    c = bpy.data.collections.new('lit'); [c.objects.link(o) for o in objs]; light.light_linking.receiver_collection = c
def scene(out, w, h, spp, view, lit):
    t = time.time(); reset(w, h, spp, False, look='Khronos PBR Neutral'); world((0, 0, 0), 0)
    before = set(bpy.data.objects); m = titanium(); wordmark(m, depth=.62, bev=.04); parts = [q for q in bpy.data.objects if q not in before and q.type == 'CURVE']; fl = dark_floor(.20)
    L = [area((0, 3.4, 5.0), (0, .2, 1.4), 16, 620, size_y=1.3)]                                       # from behind and above: the bright top edges
    L += [area((-10, 1.5, 2.0), (-3, 0, 1), .7, 160, size_y=4), area((10.5, 1.5, 2.0), (3, 0, 1), .7, 160, size_y=4)]
    if lit:
        a = area((-4.5, -9, 4.9), (-2.0, 0, 1.1), 11, 1050, size_y=2.2); b = area((8.0, -9, 2.6), (4, 0, .9), 5, 170, size_y=1.0); c = area((-13, -8, 1.6), (-4, 0, 1), 2.4, 430, size_y=3)
        L += [a, b, c]
    else:
        L += [area((0, -9, 5.5), (0, 0, 1), 14, 60, size_y=1.5)]
    for l in L: linked(l, parts)
    if view == 'wide': camera((0, -24, 1.35), (0, 0, .80), lens=36 * 24 / 15.2)
    else: camera((-9.4, -9.2, 1.12), (-2.32, 0, .92), lens=36.5)
    render(out); print(view, lit, round(time.time() - t, 1), 's')
