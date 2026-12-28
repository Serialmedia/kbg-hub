"""Draws the hand-wiped shapes the About page's photos show through: a few passes of a sleeve over fogged glass, with the
streaks it leaves and the drops that run down after. Each one is a soft-edged mask (white = clear glass).
Writes assets/wipe-*.webp and prints where each drop comes to rest, in percent, for the page's beads."""
import numpy as np, cv2, sys
from PIL import Image

def smooth(points, step=1.5):
    """A Catmull-Rom curve through the points, sampled every `step` pixels, with its direction."""
    p = np.array([2 * np.array(points[0]) - points[1], *points, 2 * np.array(points[-1]) - points[-2]], float)
    out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, 120, endpoint=False)[:, None]
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.vstack([*out, p[-2][None]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
    u = np.arange(0, s[-1], step)
    q = np.c_[np.interp(u, s, q[:, 0]), np.interp(u, s, q[:, 1])]
    d = np.gradient(q, axis=0); d /= np.hypot(*d.T)[:, None] + 1e-9
    return q, d

def noise(n, grain, rng):
    k = np.interp(np.linspace(0, n / grain, n), np.arange(int(n / grain) + 3), rng.random(int(n / grain) + 3))
    return k

def wipe(w, h, passes, radius, drips, seed, scale=2):
    rng = np.random.default_rng(seed)
    W, H = w * scale, h * scale
    clear = np.zeros((H, W), np.float32)
    for points, r in passes:
        R = radius * r * scale
        q, d = smooth([(x * W, y * H) for x, y in points])
        v = np.arange(-R, R, .7)
        e = np.abs(v) / R
        # the sleeve presses evenly in the middle and drags a little fog along near its edges
        edge = np.clip((1 - e) / .10, 0, 1); edge = edge * edge * (3 - 2 * edge)
        rake = np.clip(noise(len(v), 5 * scale, rng) * 1.5 - .62, 0, 1) * np.clip((e - .52) / .4, 0, 1) * .8
        profile = edge * (1 - rake)
        # width breathes a little along the way, and the ends are round
        along = np.arange(len(q)) * 1.5
        breathe = 1 + .05 * np.interp(along, np.linspace(0, along[-1], 9), rng.normal(size=9))
        cap = np.sqrt(np.clip(1 - np.clip((R * .8 - np.minimum(along, along[-1] - along)) / (R * .8), 0, 1) ** 2, 0, 1))
        size = breathe * (.12 + .88 * cap)
        for i in range(0, len(q)):
            x = q[i, 0] - d[i, 1] * v * size[i]; y = q[i, 1] + d[i, 0] * v * size[i]
            xi, yi = np.rint(x).astype(int), np.rint(y).astype(int)
            ok = (xi >= 0) & (xi < W) & (yi >= 0) & (yi < H)
            np.maximum.at(clear, (yi[ok], xi[ok]), profile[ok])
    clear = cv2.morphologyEx(clear, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    clear = cv2.GaussianBlur(clear, (0, 0), 1.6 * scale)
    # drops that ran down from the lower edge
    rests = []
    for x, length in drips:
        cx = int(x * W); column = np.flatnonzero(clear[:, cx] > .5)
        y0 = column[-1] - 6 * scale; y1 = min(H - 9 * scale, y0 + int(length * H)); n = y1 - y0
        wander = np.cumsum(rng.normal(0, .25, n)) * .5
        for k in range(n):
            t = k / n; half = scale * (3.1 - 1.3 * t); xx = np.arange(int(cx + wander[k] - half - 2), int(cx + wander[k] + half + 3))
            clear[y0 + k, xx] = np.maximum(clear[y0 + k, xx], np.clip(half + .5 - np.abs(xx - cx - wander[k]), 0, 1) * (.95 - .15 * t))
        rests.append((round(float(100 * (cx + wander[-1]) / W), 1), round(float(100 * y1 / H), 1)))
    out = cv2.resize(np.clip(clear * 255, 0, 255).astype(np.uint8), (w, h), interpolation=cv2.INTER_AREA)
    return out, rests

SHAPES = {
    # big ones, 760 x 800: back and forth across the glass, from the top down
    'a': (760, 800, [([(.170, .205), (.460, .128), (.800, .155), (.862, .235), (.600, .285), (.220, .345), (.128, .445), (.420, .455), (.800, .455), (.862, .56), (.600, .62), (.240, .665), (.160, .755), (.440, .785), (.760, .765)], 1)], 88, [(.330, .085), (.620, .13), (.740, .05)], 3),
    'b': (760, 800, [([(.830, .175), (.520, .125), (.210, .175), (.140, .285), (.420, .315), (.780, .315), (.862, .42), (.580, .485), (.230, .485), (.128, .595), (.400, .645), (.740, .625), (.850, .715), (.580, .795), (.300, .80)], 1)], 88, [(.400, .10), (.550, .05), (.710, .12)], 8),
    'c': (760, 800, [([(.250, .24), (.500, .125), (.760, .19), (.862, .38), (.840, .60), (.660, .765), (.400, .785), (.190, .65), (.128, .43), (.250, .24)], 1), ([(.320, .36), (.500, .285), (.680, .36), (.700, .54), (.520, .635), (.340, .56), (.340, .43), (.500, .43), (.600, .50)], 1.1)], 88, [(.360, .07), (.520, .12), (.660, .06)], 21),
    'd': (760, 800, [([(.180, .155), (.520, .13), (.840, .185), (.800, .30), (.440, .295), (.130, .375), (.200, .49), (.560, .455), (.846, .53), (.800, .655), (.460, .635), (.150, .70), (.270, .80), (.600, .795), (.800, .78)], 1)], 90, [(.380, .055), (.500, .115), (.690, .075)], 34),
    # portraits, 600 x 760: once round the outside, then the middle, the way anyone clears a mirror to see a face
    'p1': (600, 760, [([(.20, .79), (.18, .50), (.25, .235), (.49, .135), (.74, .225), (.82, .48), (.805, .81)], 1), ([(.38, .83), (.36, .52), (.42, .32), (.60, .33), (.64, .55), (.62, .80)], 1.05), ([(.50, .42), (.49, .82)], 1)], 92, [(.27, .055), (.61, .09)], 5),
    'p2': (600, 760, [([(.805, .80), (.82, .50), (.755, .23), (.52, .13), (.27, .22), (.18, .47), (.195, .80)], 1), ([(.62, .81), (.645, .50), (.58, .32), (.41, .32), (.355, .53), (.37, .83)], 1.05), ([(.51, .42), (.50, .81)], 1)], 92, [(.41, .085), (.74, .05)], 13),
}
if __name__ == '__main__':
    for name, (w, h, passes, radius, drips, seed) in SHAPES.items():
        mask, rests = wipe(w, h, passes, radius, drips, seed)
        rgba = np.dstack([np.full((h, w, 3), 255, np.uint8), mask])
        Image.fromarray(rgba, 'RGBA').save(f'assets/wipe-{name}.webp', lossless=False, quality=50, alpha_quality=82, method=6)
        print(name, (w, h), 'drops rest at', rests)
