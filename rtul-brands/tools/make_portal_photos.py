"""Cuts the small square portraits the client portal shows beside an advisor's name, from the team photos."""
from PIL import Image
for name, (cx, cy, side) in {'stavros': (.525, .405, .86), 'georgia': (.525, .44, .92)}.items():
    im = Image.open(f'tools/pictures/originals/team-{name}.jpg'); s = round(side * im.width)
    x, y = round(cx * im.width - s / 2), round(cy * im.height - s / 2)
    x, y = min(max(x, 0), im.width - s), min(max(y, 0), im.height - s)
    im.crop((x, y, x + s, y + s)).resize((256, 256), Image.LANCZOS).save(f'assets/portal-{name}.jpg', quality=82, progressive=True, subsampling=0)
    print(name, s)
