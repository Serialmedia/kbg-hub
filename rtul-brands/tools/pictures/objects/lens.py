"""One more studio object for the set: a camera lens lying on the dark floor, its front glass towards us."""
from studio import *
from name import dark_floor, linked
import time

def ribbed(name, r0, h, n, z0, z1, m, duty=.5, per=10, rows=14, end=.05):
    """A grip ring: n ribs running along the barrel, softened at both ends."""
    seg = n * per; v, f = [], []; S = lambda t: (lambda x: x * x * (3 - 2 * x))(max(0, min(1, t)))
    zs = [z0 + (z1 - z0) * k / (rows - 1) for k in range(rows)]; zs = sorted(set(zs + [z0 + end * .5, z0 + end, z1 - end * .5, z1 - end]))
    for z in zs:
        e = S((z - z0) / end) * S((z1 - z) / end)
        for i in range(seg):
            u = (i % per) / per; rib = S(u / .16) * S((duty + .16 - u) / .16); a = 2 * math.pi * i / seg; r = r0 + h * e * rib; v.append((r * math.cos(a), r * math.sin(a), z))
    for k in range(len(zs) - 1):
        for i in range(seg): j = (i + 1) % seg; f.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    o = new_mesh(name, v, f, m); o.data.shade_auto_smooth(angle=math.radians(35)) if hasattr(o.data, 'shade_auto_smooth') else None
    return o

def lens():
    shell = mat('shell', (.016, .016, .017), .34, 0, coat=.25, coat_rough=.25, spec=.6); grip = mat('grip', (.010, .010, .011), .46, spec=.5); inner = mat('inner', (.006, .006, .006), .55, spec=.35)
    st = STEEL(); glass = mat('g', (.98, .985, 1), .0, trans=1, ior=1.62); deep = mat('deep', (.004, .004, .006), .03, spec=.9, coat=1, coat_rough=.0); objs = []
    objs.append(lathe('mount', rounded([(0, 0), (.78, 0), (.78, .20), (0, .20)], [0, .02, .0, 0]), st))
    objs.append(lathe('rear', rounded([(.5, .18), (.885, .18), (.885, .74), (.5, .74)], [0, .02, .02, 0]), shell))
    objs.append(ribbed('aperture', .885, .034, 36, .28, .60, grip, duty=.62))
    objs.append(lathe('line', rounded([(.5, .735), (.915, .735), (.915, .79), (.5, .79)], [0, .008, .008, 0]), st))
    objs.append(lathe('body', rounded([(.5, .785), (.965, .785), (.965, 1.98), (.985, 2.00), (.985, 2.28), (.925, 2.28), (.915, 2.02)], [0, .02, .0, .0, .025, .02, 0], 8), shell))
    objs.append(ribbed('focus', .966, .030, 84, .86, 1.62, grip, duty=.56))
    # the stepped throat behind the front lip
    steps = [(.915, 2.03)]; r, z = .915, 2.03
    for k in range(5): z -= .028; steps.append((r, z)); r -= .034; steps.append((r, z))
    steps += [(r, z - .02), (.70, z - .05), (.70, 1.2), (.30, 1.16), (.30, .9), (0, .9)]; objs.append(lathe('throat', steps, inner))
    zc = z - .035; rg = r + .01; sag = .17; R = (rg * rg + sag * sag) / (2 * sag)
    front = [(rg * math.sin(t * math.pi / 2) if False else R * math.sin(t), zc + sag - R + R * math.cos(t)) for t in [math.asin(rg / R) * (1 - k / 40) for k in range(41)]]
    objs.append(lathe('front glass', [(0, zc - .10), (rg, zc - .10)] + front, glass, seg=192))
    R2 = 1.1; objs.append(lathe('inner glass', [(R2 * math.sin(t), 1.30 - R2 + R2 * math.cos(t)) for t in [math.asin(.66 / R2) * (1 - k / 30) for k in range(31)]], deep, seg=160))
    tick = mat('tick', (.82, .82, .82), .5); v, f = [], []
    for k in range(40):
        a = 2 * math.pi * k / 40; w = .0065 if k % 5 else .010; l = .05 if k % 5 else .095; rr = .9665
        b = len(v); v += [(rr * math.cos(a - w), rr * math.sin(a - w), 1.70), (rr * math.cos(a + w), rr * math.sin(a + w), 1.70), (rr * math.cos(a + w), rr * math.sin(a + w), 1.70 + l), (rr * math.cos(a - w), rr * math.sin(a - w), 1.70 + l)]; f.append((b, b + 1, b + 2, b + 3))
    objs.append(new_mesh('ticks', v, f, tick, False))
    inner_e = parent(objs, loc=(0, 1.14, 0), rot=(math.pi / 2, 0, 0)); return parent([inner_e], loc=(0, 0, 1.0))

def photograph(px, spp, out, turn=-.62):
    t = time.time(); reset(px, px, spp, False); world((0, 0, 0), 0); before = set(bpy.data.objects)
    o = lens(); o.rotation_euler = (0, 0, turn); parts = [q for q in bpy.data.objects if q not in before and q.type in ('MESH', 'CURVE')]
    dark_floor(.22); span = 3.9; k = span / 4.0; cz = 1.18
    L = [area((-4.8 * k, 1.4 * k, 3.4 * k), (0, 0, cz), .9 * k, 620 * k * k, size_y=6 * k), area((4.9 * k, 1.2 * k, 3.0 * k), (0, 0, cz), .8 * k, 560 * k * k, size_y=6 * k),
         area((.4 * k, .4 * k, 7.0 * k), (0, 0, cz), 4.2 * k, 520 * k * k, size_y=1.6 * k), area((-3.9 * k, -7 * k, 4.4 * k), (0, 0, cz), 2.2 * k, 150 * k * k, size_y=3.2 * k), area((5.2 * k, -6.4 * k, 2.2 * k), (0, 0, cz), .8 * k, 120 * k * k, size_y=4 * k),
         area((-7.2 * k, -2.0 * k, 3.1 * k), (0, 0, cz), 4.6 * k, 300 * k * k, size_y=3.0 * k), area((-5.6 * k, -4.9 * k, .9 * k), (0, 0, cz), .5 * k, 60 * k * k, size_y=2.6 * k)]
    for l in L: linked(l, parts)
    d = 17 * k; h = cz + 1.9 * k
    camera((0, -d, h), (0, 0, cz - .12 * k), lens=36 * d / (span * 1.12)); render(out); print('lens', round(time.time() - t, 1), 's')
