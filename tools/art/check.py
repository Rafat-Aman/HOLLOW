"""Check the Hollow image contract against actual images and the on-disk manifest."""
import json

from PIL import Image, ImageChops, ImageOps, ImageStat

from build import DEST, FRAMES

TILES = ('rock_cave wood rock_crystal forest_floor town_stone temple_stone ascent_rock '
         'moss sand_wet mushroom_cap mushroom_stem bark_root fabric bronze plaster '
         'crystal caustics')

BATCH = {
    'chars': ('friend_red friend_blue friend_yellow friend_green grazer glowmoth '
              'lizard_guard lizard_villager_a lizard_villager_b sketch'),
    'bg': ('title ch1_entrance ch1_cave ch2_cavern ch2_crystals ch3_forest ch3_lake '
           'ch4_town ch5_streets ch6_temple ch6_shaft ch7_shaft ch7_geothermal surface_sunrise'),
    'tiles': TILES + ' ' + ' '.join(name + '_n' for name in TILES.split()),
    'faces': 'friend_faces lizard_faces',
    'sprites': 'fern glow_grass glow_flower hanging_moss pebbles smoke dust spark drip leaf',
    'decals': 'glyphs handprint',
    'sky': 'forest_horizon mountains_sunrise',
    'props': ('rock_a rock_b rock_c carved_wall stalactite torch_out tools footprints '
              'crystal_cluster bridge_plank mushroom_giant_a mushroom_giant_b '
              'glow_plant monument raft crate barrel market_stall hanging_cloth '
              'lantern_post lore_tablet lever_off lever_on pressure_plate dial '
              'crystal_core lift_platform temple_door steam_vent roots'),
    'ui': 'icons app_icon icons3d',
    'story': 'collapse mural sketch_drawings temple_lift friends_sunrise photo_town carving_four',
}


def check_strip(path, image, entry):
    w, h = FRAMES[path]
    count = {'grazer.png': 3, 'glowmoth.png': 2, 'lizard_guard.png': 6,
             'lizard_villager_a.png': 3, 'lizard_villager_b.png': 3,
             'sketch.png': 4, 'icons3d.png': 16}.get(path.split('/')[-1], 8)
    assert image.size == (count * w, h), path
    assert entry == dict(frameWidth=w, frameHeight=h, frames=count), path
    heights = []
    for i in range(count):
        cell = image.crop((w * i, 0, w * (i + 1), h))
        alpha = cell.getchannel('A')
        box = alpha.point(lambda a: 255 if a >= 48 else 0).getbbox()
        assert box, (path, i)
        left, top, right, bottom = box
        assert abs(left + right - w) <= 2, (path, i, box)
        if path.startswith('chars/'):
            assert bottom == h, (path, i, box)
            heights.append(bottom - top)
        else:
            assert abs(top + bottom - h) <= 2, (path, i, box)
    if heights:
        assert max(heights) == h - 4, (path, heights)
        print(path, 'visible heights', heights)


def check_faces(path, image, entry):
    assert image.size == (768, 768), path
    assert entry == dict(width=768, height=768, cells=9), path
    alpha = image.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    for i in range(9):
        x, y = i % 3 * 256, i // 3 * 256
        cell = alpha.crop((x, y, x + 256, y + 256))
        l, t, r, b = cell.getbbox()
        assert min(l, t, 256 - r, 256 - b) >= 24, (path, i)
        assert not cell.crop((117, 85, 139, 135)).getbbox(), (path, i)
        # Follow occupied rows from the eye line. Stop before brows/blush.
        for center in (72, 184):
            eye = cell.crop((center - 40, 0, center + 40, 256))
            rows = eye.getprojection()[1]
            top = bottom = 120
            while top > 85 and rows[top - 1]:
                top -= 1
            while bottom < 155 and rows[bottom]:
                bottom += 1
            assert 16 <= bottom - top <= 70, (path, i, top, bottom)
            left, _, right, _ = eye.crop((0, top, 80, bottom)).getbbox()
            assert abs(left + right - 80) <= 6, (path, i, left, right)
            assert abs(top + bottom - 240) <= 6, (path, i, top, bottom)


def check_wrap(path, image):
    w, h = image.size
    assert image.crop((0, 0, 1, h)).tobytes() == image.crop((w - 1, 0, w, h)).tobytes(), path


def check(path, image, entry):
    folder = path.split('/')[0]
    alpha_required = folder in ('chars', 'props', 'sprites', 'decals', 'sky', 'faces') or path in FRAMES
    assert image.mode == ('RGBA' if alpha_required else 'RGB'), path
    if alpha_required:
        r, g, b, a = image.split()
        assert a.getextrema() == (0, 255), path
        tint = ImageChops.subtract(ImageChops.darker(r, b), g)
        assert ImageChops.multiply(tint, a).getextrema()[1] < 25, path
    if path in FRAMES:
        check_strip(path, image, entry)
        return
    if folder == 'faces':
        check_faces(path, image, entry)
        return
    assert entry == dict(width=image.width, height=image.height), path
    if folder == 'tiles':
        assert image.size == (512, 512), path
        check_wrap(path, image)
        check_wrap(path, image.transpose(Image.Transpose.TRANSPOSE))
        if path.endswith('_n.png'):
            stats = ImageStat.Stat(image)
            assert 0 < min(stats.stddev[:2]) <= max(stats.stddev[:2]) < 20, path
            assert stats.mean[2] > 250, path
        elif path == 'tiles/caustics.png':
            red, green, blue = image.split()
            assert red.tobytes() == green.tobytes() == blue.tobytes(), path
    elif folder == 'sky':
        assert image.size == (2048, 512), path
        check_wrap(path, image)
        assert not a.crop((0, 0, 2048, 32)).getbbox(), path
        assert a.crop((0, 480, 2048, 512)).getextrema() == (255, 255), path
    elif folder in ('props', 'sprites', 'decals'):
        assert max(image.size) <= 512, path
        assert image.getbbox() == (0, 0, *image.size), path
    elif folder == 'ui':
        assert image.size == (1024, 1024), path
    else:
        portrait = path in ('bg/ch6_shaft.jpg', 'bg/ch7_shaft.jpg')
        assert image.format == 'JPEG' and image.size == (
            (1024, 1536) if portrait else (1536, 1024)), path
        if folder == 'bg':
            band = ImageOps.grayscale(image.crop((0, image.height * 4 // 5, *image.size)))
            print(path, 'bottom fifth mean luminance', round(ImageStat.Stat(band).mean[0]))


def main():
    entries = json.loads((DEST / 'manifest.json').read_text())
    files = {f.relative_to(DEST).as_posix() for f in DEST.rglob('*')
             if f.suffix.lower() in ('.png', '.jpg', '.jpeg')}
    assert files == entries.keys(), files.symmetric_difference(entries)
    required = {f"{folder}/{name}." + ('jpg' if folder in ('bg', 'story') else 'png')
                for folder, names in BATCH.items() for name in names.split()}
    for path in sorted(required & files):
        with Image.open(DEST / path) as image:
            image.load()
            check(path, image, entries[path])
    if required - files:
        raise SystemExit('Missing images: ' + ', '.join(sorted(required - files)))
    print(f'Checked all {len(required)} images and manifest coverage.')


if __name__ == '__main__':
    main()
