"""Build Hollow image assets from unmodified imagegen PNGs. See README.md."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'art/raw'
DEST = ROOT / 'public/assets/images'
LANCZOS = Image.Resampling.LANCZOS

# Frame size is fixed by the loader. Counts are always inferred from the PNG.
FRAMES = {
    **{f'chars/friend_{color}.png': (128, 160)
       for color in ('red', 'blue', 'yellow', 'green')},
    'chars/lizard_guard.png': (144, 192),
    'chars/lizard_villager_a.png': (128, 176),
    'chars/lizard_villager_b.png': (128, 176),
    'chars/sketch.png': (112, 128),
    'chars/grazer.png': (192, 144),
    'chars/glowmoth.png': (64, 64),
    'ui/icons.png': (128, 128),
    'ui/icons3d.png': (128, 128),
    'decals/glyphs.png': (128, 128),
}


def key(image):
    """Soft matte from max-channel distance to magenta plus green spill rejection."""
    r, g, b = image.convert('RGB').split()
    # max(255-r,255-b) + g. Neutral white must remain opaque.
    spill = ImageChops.subtract(ImageChops.darker(r, b), g)
    distance = ImageOps.invert(spill)
    alpha = distance.point(lambda d: (d - 38) * 255 / (236 - 38))
    # Light bouncing into narrow gaps can brighten the green channel of the key.
    bright = ImageChops.darker(r, b).point(lambda v: (v - 140) * 5)
    tint = spill.point(lambda s: (s - 25) * 6)
    alpha = ImageChops.subtract(alpha, ImageChops.darker(bright, tint))
    # Pull both key channels back toward green, retaining warm reds and cool blues.
    remove = spill.point(lambda s: max(0, s - 5))
    return Image.merge('RGBA', (ImageChops.subtract(r, remove), g,
                                ImageChops.subtract(b, remove), alpha))


def trim(image):
    box = image.getchannel('A').point(lambda a: 255 if a >= 48 else 0).getbbox()
    if not box:
        raise ValueError('Empty sprite cell')
    return image.crop(box)


def gutters(mask, count):
    """Split a declared grid on clear scan lines nearest its nominal divisions."""
    w = mask.width
    occupied = mask.getprojection()[0]
    cuts = [0]
    for i in range(1, count):
        mid = round(i * w / count)
        free = [x for x in range(mid - w // (2 * count), mid + w // (2 * count))
                if not occupied[x]]
        if not free:
            raise ValueError(f'No clear gutter near {mid} of {w}')
        cuts.append(min(free, key=lambda x: abs(x - mid)))
    return cuts + [w]


def slice_grid(image, cols, rows):
    mask = image.getchannel('A').point(lambda a: 255 if a >= 48 else 0)
    ys = gutters(mask.transpose(Image.Transpose.TRANSPOSE), rows)
    for top, bottom in zip(ys, ys[1:]):
        xs = gutters(mask.crop((0, top, image.width, bottom)), cols)
        for left, right in zip(xs, xs[1:]):
            yield trim(image.crop((left, top, right, bottom)))


def resize(sprite, scale):
    size = tuple(round(side * scale) for side in sprite.size)
    return sprite.resize(size, LANCZOS)


def strip(path, sprites):
    w, h = FRAMES[path]
    output = Image.new('RGBA', (w * len(sprites), h))
    scale = (h - 4) / max(s.height for s in sprites)
    for i, sprite in enumerate(sprites):
        if not path.startswith('chars/'):
            frame = resize(sprite, 104 / max(sprite.size))
            y = (h - frame.height) // 2
        else:
            frame = resize(sprite, scale)
            y = h - frame.height
        if frame.width > w:
            raise ValueError(f'{path} frame {i} too wide at {frame.size}')
        output.paste(frame, (w * i + (w - frame.width) // 2, y))
    return output


def manifest():
    entries = {}
    for file in sorted(DEST.rglob('*')):
        if file.suffix.lower() not in {'.jpg', '.png', '.jpeg'}:
            continue
        path = file.relative_to(DEST).as_posix()
        with Image.open(file) as image:
            w, h = image.size
            if path in FRAMES:
                fw, fh = FRAMES[path]
                if w % fw or h != fh:
                    raise ValueError(f'Bad strip dimensions for {path}')
                entries[path] = dict(frameWidth=fw, frameHeight=fh, frames=w // fw)
            else:
                entries[path] = dict(width=w, height=h)
                if path.startswith('faces/'):
                    if (w, h) != (768, 768):
                        raise ValueError(f'Bad atlas dimensions for {path}')
                    entries[path]['cells'] = 9
    DEST.mkdir(parents=True, exist_ok=True)
    (DEST / 'manifest.json').write_text(json.dumps(entries, indent=2) + '\n')


def write(path, image):
    file = DEST / path
    file.parent.mkdir(parents=True, exist_ok=True)
    if file.suffix == '.jpg':
        image.convert('RGB').save(file, quality=85, optimize=True)
    else:
        image.save(file, optimize=True)
    print(path, image.size)


def sheet(name, cols, rows):
    with Image.open(RAW / f'{name}.png') as raw:
        cells = list(slice_grid(key(raw), cols, rows))
    print(name, [c.size for c in cells])
    return cells


def blend_edges(image, band):
    """Ease the left and right edges together in premultiplied space."""
    w = image.width
    weights = []
    for x in range(w):
        t = min(1.0, min(x, w - 1 - x) / band)
        weights.append(round(127.5 * (1 - t * t * (3 - 2 * t))))
    mask = Image.new('L', (w, 1))
    mask.putdata(weights)
    mixed = Image.composite(ImageOps.mirror(image), image, mask.resize(image.size))
    # Eliminate the possible one-level rounding difference at half strength.
    mixed.paste(mixed.crop((0, 0, 1, image.height)), (w - 1, 0))
    return mixed


def tile(image, name):
    """Blend mirrored samples near the edges, preserving painted joints."""
    rgb = image.convert('RGB')
    if name == 'temple_stone':
        # The sheet begins and ends mid-block. Align to the dark mortar.
        rgb = rgb.crop((0, 33, rgb.width, 1224))
    square = rgb.resize((512, 512), LANCZOS)
    for _ in range(2):
        mixed = blend_edges(square, 5)
        square = mixed.transpose(Image.Transpose.TRANSPOSE)
    return square


def friends():
    for color in ('red', 'blue', 'yellow', 'green'):
        name = f'friend_{color}'
        path = f'chars/{name}.png'
        suffix = {'red': '', 'blue': '-v2'}.get(color, '-v3')
        cells = sheet(name + suffix, 4, 2)
        write(path, strip(path, cells))


STORY = {'collapse', 'mural', 'sketch_drawings', 'temple_lift', 'friends_sunrise',
         'photo_town', 'carving_four'}
PORTRAIT = {'ch6_shaft', 'ch7_shaft'}


def paintings(*names):
    for name in names:
        folder = 'story' if name in STORY else 'bg'
        size = (1024, 1536) if name in PORTRAIT else (1536, 1024)
        source = 'title-v2' if name == 'title' else name
        with Image.open(RAW / f'{source}.png') as image:
            write(f'{folder}/{name}.jpg', ImageOps.fit(
                image.convert('RGB'), size, method=LANCZOS))


def textures(*names):
    for name in names:
        with Image.open(RAW / f'{name}.png') as image:
            surface = tile(image, name)
            if name == 'caustics':
                surface = surface.convert('L').convert('RGB')
            write(f'tiles/{name}.png', surface)
            write(f'tiles/{name}_n.png', normal_map(surface))


def props(source, cols, rows, names):
    cells = sheet(source, cols, rows)
    if len(cells) != len(names):
        raise ValueError('Missing prop names')
    for sprite, name in zip(cells, names):
        limit = 96 if name.startswith('rock_') else 400 if name == 'carved_wall' else 512
        sprite.thumbnail((limit, limit), LANCZOS)
        write(f'props/{name}.png', trim(sprite))


def cave_props():
    props('cave_finds', 3, 2, ['rock_a', 'rock_b', 'rock_c', 'tools',
                               'footprints', 'crystal_cluster'])
    props('cave_structures', 2, 2, ['carved_wall', 'stalactite', 'torch_out',
                                    'bridge_plank'])


def ui():
    path = 'ui/icons.png'
    write(path, strip(path, sheet('icons', 4, 2)))
    with Image.open(RAW / 'app_icon.png') as raw:
        write('ui/app_icon.png', ImageOps.fit(raw.convert('RGB'), (1024, 1024), method=LANCZOS))


def forest_props():
    props('mushrooms', 2, 1, ['mushroom_giant_a', 'mushroom_giant_b'])
    props('forest_props', 3, 1, ['glow_plant', 'monument', 'raft'])


def wildlife():
    for name, count in [('grazer', 3), ('glowmoth', 2)]:
        path = f'chars/{name}.png'
        source = 'glowmoth-v2' if name == 'glowmoth' else name
        write(path, strip(path, sheet(source, count, 1)))


def townspeople():
    for name, cols, rows in [('lizard_guard', 3, 2), ('lizard_villager_a', 3, 1),
                             ('lizard_villager_b', 3, 1), ('sketch', 4, 1)]:
        path = f'chars/{name}.png'
        write(path, strip(path, sheet(name, cols, rows)))


def temple_props():
    props('temple_controls', 3, 1, ['lever_off', 'lever_on', 'pressure_plate'])
    props('temple_props', 2, 2, ['dial', 'crystal_core', 'lift_platform', 'temple_door'])


# Left and right eye x coordinates, eye line, and (for closed or drooping
# lids) the vertical interval to shift and its centre in the source sheet.
EYES = {
    'friend_faces': [
        (134, 315, 241), (535, 717, 241, 234, 288, 264), (936, 1118, 240),
        (131, 316, 620, 590, 668, 629), (535, 715, 619), (936, 1118, 619),
        (133, 313, 1016), (535, 712, 1014), (936, 1119, 1016, 985, 1080, 1039),
    ],
    'lizard_faces': [
        (112, 316, 252), (531, 724, 252, 241, 306, 280), (935, 1140, 252),
        (116, 312, 626), (523, 727, 625), (935, 1140, 626),
        (113, 318, 1011), (529, 726, 1008), (935, 1142, 1011, 982, 1075, 1032),
    ],
}


def faces():
    for name, anchors in EYES.items():
        with Image.open(RAW / f'{name}.png') as raw:
            source = key(raw)
        atlas = Image.new('RGBA', (768, 768))
        for i, (left, right, line, *lid) in enumerate(anchors):
            # Keep the mouth and cheeks stationary when moving closed lids.
            mid = (left + right) / 2
            radius = (right - left) * 128 / 112
            if lid:
                top, bottom, center = lid
                box = (round(mid) - 175, top, round(mid) + 175, bottom)
                eyes = source.crop(box)
                source.paste((0, 0, 0, 0), box)
                source.paste(eyes, (box[0], top + line - center))
            # Restrict to this source cell so large crops can't pick up
            # features from the next row or column.
            x, y = i % 3 * 418, i // 3 * 418
            cell = source.crop((x, y, x + 418, y + 418))
            u, v = mid - x - radius, line - y - radius * 120 / 128
            frame = cell.transform((256, 256), Image.Transform.EXTENT,
                                   (u, v, u + 2 * radius, v + 2 * radius),
                                   Image.Resampling.BICUBIC)
            atlas.paste(frame, (i % 3 * 256, i // 3 * 256))
        write(f'faces/{name}.png', atlas)


def icons3d():
    path = 'ui/icons3d.png'
    cells = sheet('icons3d_a', 4, 2) + sheet('icons3d_b-v2', 4, 2)
    write(path, strip(path, cells))


MATERIALS = ('moss', 'sand_wet', 'mushroom_cap', 'mushroom_stem', 'bark_root',
             'fabric', 'bronze', 'plaster', 'crystal', 'caustics')


def normal_map(surface):
    """Wrapped, gently smoothed Sobel slopes. Green points up in tangent space."""
    # The last row/column repeat the first. Wrap the distinct samples only.
    n = surface.width - 1
    lum = surface.convert('L').crop((0, 0, n, n))
    padded = Image.new('L', (n + 16, n + 16))
    for x in (8 - n, 8, 8 + n):
        for y in (8 - n, 8, 8 + n):
            padded.paste(lum, (x, y))
    smooth = padded.filter(ImageFilter.GaussianBlur(1.6))
    slopes = []
    for sign in (-1, 1):
        kernel = [sign * v for v in (-1, 0, 1, -2, 0, 2, -1, 0, 1)]
        slope = smooth.filter(ImageFilter.Kernel((3, 3), kernel, scale=4, offset=128))
        slopes.append(slope.crop((8, 8, n + 9, n + 9)))
        smooth = smooth.transpose(Image.Transpose.TRANSPOSE)
    dx, dy = slopes[0], slopes[1].transpose(Image.Transpose.TRANSPOSE)
    # Reuse the unit vector for each pair of quantized slopes.
    vectors = {}
    pixels = bytearray()
    for x, y in zip(dx.tobytes(), dy.tobytes()):
        if (x, y) not in vectors:
            a, b = (x - 128) / 105, (y - 128) / 105
            scale = 127 / (1 + a * a + b * b) ** 0.5
            vectors[x, y] = bytes(round(128 + s * scale) for s in (a, b, 1))
        pixels.extend(vectors[x, y])
    return Image.frombytes('RGB', surface.size, bytes(pixels))


def puffs():
    # Estimate coverage continuously through the wisps. Remove the uncovered
    # fraction of the magenta plate before unpremultiplying the painted RGB.
    with Image.open(RAW / 'puffs.png') as raw:
        r, g, b = raw.convert('RGB').split()
    distance = ImageChops.add(g, ImageOps.invert(ImageChops.darker(r, b)))
    alpha = distance.point(lambda d: (d - 26) * 255 / 229)
    plate = ImageOps.invert(alpha)
    r, b = ImageChops.subtract(r, plate), ImageChops.subtract(b, plate)
    clean = Image.merge('RGBa', (r, g, b, alpha)).convert('RGBA')
    # Exclude key noise at the perimeter. In faint wisps, transition to
    # the local cloud colour rather than amplifying background noise.
    for box, tint in [((110, 130, 800, 730), (169, 183, 205)),
                      ((1020, 330, 1620, 660), (221, 184, 135))]:
        cell = clean.crop(box)
        matte = cell.getchannel('A')
        color = Image.composite(cell.convert('RGB'), Image.new('RGB', cell.size, tint),
                                matte.point(lambda v: (v - 28) * 2))
        # Preserve the warm dust and cool smoke at partially keyed edges.
        r, g, b = color.split()
        if tint[0] > tint[2]:
            b = ImageChops.darker(b, g.point(lambda v: v * 0.85))
        else:
            r = ImageChops.darker(r, g.point(lambda v: v * 0.97))
        color = Image.merge('RGB', (r, g, b))
        color.putalpha(matte)
        yield color.crop(matte.point(lambda v: 255 if v > 9 else 0).getbbox())


def sprites():
    for source, names in [
        ('foliage', ('fern', 'glow_grass', 'glow_flower', 'hanging_moss')),
        ('scatter', ('pebbles', 'leaf', 'spark', 'drip')),
        ('puffs', ('smoke', 'dust')),
    ]:
        cells = puffs() if source == 'puffs' else sheet(source, 2, 2)
        for name, cell in zip(names, cells):
            cell.thumbnail((512, 512), LANCZOS)
            # Resampling can mix complementary edge colours back into violet.
            r, g, b, a = cell.split()
            spill = ImageChops.subtract(ImageChops.darker(r, b), g)
            cell = Image.merge('RGBA', (ImageChops.subtract(r, spill), g,
                                        ImageChops.subtract(b, spill), a))
            write(f'sprites/{name}.png', cell.crop(cell.getbbox()))


def decals():
    path = 'decals/glyphs.png'
    write(path, strip(path, sheet('glyphs', 4, 2)))
    hand, = sheet('handprint', 1, 1)
    hand.thumbnail((512, 512), LANCZOS)
    write('decals/handprint.png', trim(hand))


def sky():
    for name, top, bottom in [('forest_horizon', 148, 692),
                              ('mountains_sunrise', 76, 638)]:
        with Image.open(RAW / f'{name}.png') as raw:
            band = raw.crop((0, top, raw.width, bottom))
        alpha = band.getchannel('A').point(lambda v: (v - 8) * 255 / 241)
        band.putalpha(alpha)
        ring = band.convert('RGBa').resize((2048, 512), LANCZOS)
        ring = blend_edges(ring, 12).convert('RGBA')
        write(f'sky/{name}.png', ring)


GROUPS = {
    'friends': friends,
    'chapter1': lambda: paintings('title', 'ch1_entrance', 'ch1_cave'),
    'cave_tiles': lambda: textures('rock_cave', 'wood'),
    'cave_props': cave_props,
    'ui': ui,
    'collapse': lambda: paintings('collapse'),
    'chapters23': lambda: paintings('ch2_cavern', 'ch2_crystals', 'ch3_forest', 'ch3_lake'),
    'deep_tiles': lambda: textures('rock_crystal', 'forest_floor'),
    'forest_props': forest_props,
    'wildlife': wildlife,
    'townspeople': townspeople,
    'town': lambda: paintings('ch4_town', 'ch5_streets'),
    'town_tile': lambda: textures('town_stone'),
    'town_props': lambda: props('town_props', 3, 2, [
        'crate', 'barrel', 'market_stall', 'hanging_cloth', 'lantern_post', 'lore_tablet']),
    'clues': lambda: paintings('mural', 'sketch_drawings'),
    'temple': lambda: paintings('ch6_temple', 'ch6_shaft'),
    'temple_lift': lambda: paintings('temple_lift'),
    'temple_tile': lambda: textures('temple_stone'),
    'temple_props': temple_props,
    'ascent': lambda: paintings('ch7_shaft', 'ch7_geothermal'),
    'ascent_tile': lambda: textures('ascent_rock'),
    'ascent_props': lambda: props('ascent_props', 2, 1, ['steam_vent', 'roots']),
    'ending': lambda: paintings('surface_sunrise', 'friends_sunrise', 'photo_town', 'carving_four'),
    'faces': faces,
    'icons3d': icons3d,
    'materials': lambda: textures(*MATERIALS),
    'sprites': sprites,
    'decals': decals,
    'sky': sky,
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('groups', nargs='*', metavar='GROUP',
                        help='Default is all. Choose manifest alone or any of ' +
                             ', '.join(GROUPS))
    groups = parser.parse_args().groups
    if groups != ['manifest']:
        unknown = set(groups).difference(GROUPS)
        if unknown:
            parser.error('Unknown group(s): ' + ', '.join(sorted(unknown)))
        for name in groups or GROUPS:
            GROUPS[name]()
    manifest()


if __name__ == '__main__':
    main()
