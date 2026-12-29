"""Turn a folder of 1080px team logos into the game's logo files.

    python hard-count/tools/logos.py <folder of PNGs> <output folder>

Writes <id>.webp (whole logo) and <id>-mark.webp (emblem without the wordmark).
The output folder, hard-count/logos/, is git-ignored: the logos belong to their
owners and this repository is public.
"""
import re, sys
from pathlib import Path
from PIL import Image

# Emblem boxes for logos whose emblem isn't simply the part above the lettering.
BOXES = {'dc-defenders': (290, 170, 790, 722), 'michigan-panthers': None, 'pittsburgh-maulers': None,
         'tampa-bay-bandits': (170, 440, 810, 870)}

def fit(im, size):
    im = im.crop(im.getchannel('A').getbbox())
    im.thumbnail((size, size), Image.LANCZOS)
    return im

def emblem(im):
    a = im.getchannel('A').point(lambda v: 255 if v > 40 else 0)
    top = a.getbbox()[1]
    end = next(y for y in range(top + 100, im.height) if a.crop((0, y, im.width, y + 1)).getbbox() is None)
    return im.crop((0, top, im.width, end))

src, out = map(Path, sys.argv[1:3])
out.mkdir(parents=True, exist_ok=True)
for f in sorted(src.glob('*.png')):
    id = re.sub(r'[^a-z]+', '-', f.stem.lower())
    im = Image.open(f).convert('RGBA')
    mark = im.crop(BOXES[id]) if BOXES.get(id) else im if id in BOXES else emblem(im)
    if id == 'tampa-bay-bandits':  # clear the red lettering that overlaps the rider's hat
        px = mark.load()
        for y in range(90):
            for x in range(mark.width):
                r, g, b, a = px[x, y]
                if r > 110 and g < 90:
                    px[x, y] = (0, 0, 0, 0)
    fit(im, 360).save(out / f'{id}.webp', quality=88, method=6)
    m = fit(mark, 120)
    sq = Image.new('RGBA', (max(m.size),) * 2)
    sq.paste(m, ((sq.width - m.width) // 2, (sq.height - m.height) // 2))
    sq.save(out / f'{id}-mark.webp', quality=90, method=6)
    print(id)
