"""Photographs the things on the site and puts them in assets/.

    pip install bpy svgpathtools numpy opencv-python-headless        (Blender as a Python package; in its own environment)
    python tools/pictures/objects/render.py shears lens              one or more of: shears lipstick towels dropper kettlebell lens name
    python tools/pictures/objects/render.py                          all of them: about ten minutes

Each thing becomes object-….webp (720 px, for the lists) and big-….webp (1100 px, for its own page). To add one, model it in
studio.py the way the others are, add it to SET below, and name it as the "thing" of a service in src/services.mjs."""
import os, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, cv2
from studio import *
import lens, name as metal
from name import dark_floor, linked

OUT = os.environ.get('OUT') or os.path.join(HERE, '..', '..', '..', 'assets')
QUICK = bool(os.environ.get('QUICK'))                     # small and rough, to see whether it works
# what to model, how it is turned, the height the camera looks at, and how much room it needs
SET = {'shears': (shears, (0, 0, .22), 2.45, 5.9), 'towels': (towels, (0, 0, .62), .98, 3.7), 'dropper': (dropper, (0, 0, .35), 1.46, 4.1), 'kettlebell': (kettlebell, (0, 0, .42), 1.38, 4.0), 'lipstick': (lipstick, (0, 0, -.12), 1.42, 4.2)}
def photograph(name, px, spp, out):
    t = time.time(); make, rot, cz, span = SET[name]; reset(px, px, spp, False); world((0, 0, 0), 0)
    before = set(bpy.data.objects); o = make(); o.rotation_euler = rot; parts = [q for q in bpy.data.objects if q not in before and q.type in ('MESH', 'CURVE')]
    if name == 'lipstick': o.location.x = .45
    fl = dark_floor(.22); k = span / 4.0
    if name == 'towels':
        for q in parts: q.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.62, .62, .62, 1)
    L = [area((-4.6 * k, 1.2 * k, 3.6 * k), (0, 0, cz), .9 * k, 420 * k * k, size_y=6 * k),            # rim, left
         area((4.8 * k, 1.6 * k, 3.0 * k), (0, 0, cz), .7 * k, 330 * k * k, size_y=6 * k),              # rim, right
         area((-1.4 * k, -1.2 * k, 7.0 * k), (0, 0, cz), 3.4 * k, 260 * k * k, size_y=2.0 * k),         # soft top
         area((-3.6 * k, -7 * k, 3.4 * k), (0, 0, cz), 1.2 * k, 60 * k * k, size_y=4 * k)]              # a little shape in front
    if name == 'towels': L += [area((3.6 * k, -6.5 * k, 3.4 * k), (.3, 0, cz), 2.0 * k, 260 * k * k, size_y=3 * k)]
    if name == 'shears': L += [area((-2.6 * k, -8 * k, 5.2 * k), (0, 0, cz), 5 * k, 210 * k * k, size_y=2.2 * k), area((5 * k, -6 * k, 1.6 * k), (0, 0, cz), 1.2 * k, 90 * k * k, size_y=4 * k)]
    if name == 'kettlebell': L[0].data.energy *= 1.5; L[1].data.energy *= 1.5
    for l in L: linked(l, parts)
    d = 17 * k; h = cz + 1.9 * k
    camera((0, -d, h), (0, 0, cz - .12 * k), lens=36 * d / (span * 1.12))
    render(out); print(name, round(time.time() - t, 1), 's')

GAIN = {'shears': 1.4, 'towels': 1.0, 'dropper': 1.15, 'kettlebell': 1.2, 'lipstick': 1.08, 'lens': 1.15}
ease = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def finish(png, files, foot, side=0, gain=1.0):
    """Lets the floor fade to pure black before the picture's edge, and saves it in the sizes the site uses."""
    im = cv2.imread(png).astype(np.float32) * gain; h, w = im.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32); m = ease(1 - y / h, 0, foot)
    if side: m = m * ease(x / w, 0, side) * ease(1 - x / w, 0, side)
    im *= m[..., None]; im[im < 2.2] = 0
    for file, width in files:
        cv2.imwrite(os.path.join(OUT, file + '.webp'), np.clip(cv2.resize(im, (width, int(h * width / w)), interpolation=cv2.INTER_AREA), 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86]); print(file)

tmp = tempfile.mkdtemp()
for thing in sys.argv[1:] or [*SET, 'lens', 'name']:
    png = os.path.join(tmp, thing + '.png')
    if thing == 'name':
        for view, w, h in (('wide', 2200, 836), ('phone', 900, 1000)):
            for light in ('dim', 'lit'):
                metal.scene(png, w // 8 if QUICK else w, h // 8 if QUICK else h, 8 if QUICK else 64, view, light == 'lit'); finish(png, [(f'name-{view}-{light}', w)], .42 if view == 'wide' else .30)
        continue
    px, spp = (200, 8) if QUICK else (1200, 72)
    if thing == 'lens': lens.photograph(px, spp, png)
    else: photograph(thing, px, spp, png)
    finish(png, [(f'object-{thing}', 720), (f'big-{thing}', 1100)], .16, .05, GAIN[thing])
