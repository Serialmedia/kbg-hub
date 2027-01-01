"""Cuts Mona Sans down to what the site uses: Latin letters, regular to bold, normal to wide.

    python3 tools/make_font.py path/to/mona-sans-latin-standard-normal.woff2      (from npm: @fontsource-variable/mona-sans)

Its licence (SIL Open Font License, fonts/Mona-Sans-OFL.txt) allows that, and asks that a changed copy does not carry the name "Mona".
So the copy is called RTUL Sans, inside the file and in the styles.
"""
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fonts', 'rtul-sans.woff2')
LETTERS = [*range(0x20, 0x7F), *range(0xA0, 0x100), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x20AC]
font = instancer.instantiateVariableFont(TTFont(sys.argv[1]), {'wght': (400, 700), 'wdth': (100, 125)})
for glyph in font.getGlyphOrder(): font['gvar'].variations.setdefault(glyph, [])      # glyphs that don't change have no entry left
options = subset.Options(); options.flavor = 'woff2'; options.layout_features = ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'tnum']; options.name_IDs = ['*']; options.notdef_outline = True
cut = subset.Subsetter(options); cut.populate(unicodes=LETTERS); cut.subset(font)
for record in font['name'].names:
    if record.nameID in (1, 3, 4, 6, 16, 25): record.string = {6: 'RTULSans-Regular', 25: 'RTULSans', 3: 'RTULSans'}.get(record.nameID, 'RTUL Sans')
font.flavor = 'woff2'; font.save(OUT)
print('fonts/rtul-sans.woff2', os.path.getsize(OUT), 'bytes,', [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in font['fvar'].axes])
