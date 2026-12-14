"""Build Hollow image assets from unmodified imagegen PNGs. See README.md."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageOps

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
        if path == 'ui/icons.png':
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


def tile(image):
    """Blend mirrored samples in narrow edge bands, in both axes."""
    square = ImageOps.fit(image.convert('RGB'), (256, 256), method=LANCZOS)
    weights = []
    for x in range(256):
        t = min(1.0, min(x, 255 - x) / 32)
        weights.append(round(255 * 0.5 * (1 - t * t * (3 - 2 * t))))
    mask = Image.new('L', (256, 1))
    mask.putdata(weights)
    mask = mask.resize(square.size)
    for _ in range(2):
        mixed = Image.composite(ImageOps.mirror(square), square, mask)
        # Eliminate the possible one-level rounding difference at half strength.
        mixed.paste(mixed.crop((0, 0, 1, 256)), (255, 0))
        square = mixed.transpose(Image.Transpose.TRANSPOSE)
    return square


def friends():
    for color in ('red', 'blue', 'yellow', 'green'):
        name = f'friend_{color}'
        path = f'chars/{name}.png'
        suffix = {'red': '', 'blue': '-v2'}.get(color, '-v3')
        cells = sheet(name + suffix, 4, 2)
        write(path, strip(path, cells))


STORY = {'collapse', 'mural', 'sketch_drawings', 'friends_sunrise',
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
            write(f'tiles/{name}.png', tile(image))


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
    'temple_tile': lambda: textures('temple_stone'),
    'temple_props': temple_props,
    'ascent': lambda: paintings('ch7_shaft', 'ch7_geothermal'),
    'ascent_tile': lambda: textures('ascent_rock'),
    'ascent_props': lambda: props('ascent_props', 2, 1, ['steam_vent', 'roots']),
    'ending': lambda: paintings('surface_sunrise', 'friends_sunrise', 'photo_town', 'carving_four'),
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
