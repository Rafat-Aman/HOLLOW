# Hollow art pipeline

Run these commands from the repository root with Python 3 and Pillow. The scripts resolve paths from their own directory and need no network access.

```sh
python3 tools/art/build.py
python3 tools/art/check.py
```

The default build processes A1, A2 and A3. It overwrites the corresponding outputs under `public/assets/images/` and scans that directory to rebuild `manifest.json`. It leaves other images alone. The original PNGs must be available in the git-ignored `art/raw/` directory. See [the art log](../../docs/ART_LOG.md) for the exact generation prompts, references, attempts and selected versions.

Pass one or more group names to rebuild a subset. The manifest is refreshed after each invocation. Use the manifest command alone to index files on disk without any source artwork.

```sh
python3 tools/art/build.py friends cave_props
python3 tools/art/build.py townspeople town town_tile town_props clues
python3 tools/art/build.py temple temple_tile temple_props ascent ascent_tile ascent_props ending
python3 tools/art/build.py faces icons3d cave_tiles deep_tiles town_tile temple_tile ascent_tile materials sprites decals sky
python3 tools/art/build.py manifest
python3 tools/art/build.py --help
```

## Adding artwork

1. Save unmodified imagegen output to `art/raw/name.png`. Keep each subsequent attempt as `name-v2.png`, `name-v3.png`, and so on. Use the style and dimensions in [ASSETS.md](../../docs/ASSETS.md).
2. For sprites and props, use a flat #FF00FF background with clear margins and gutters. Call `sheet(name, columns, rows)` in `build.py` with the raw stem. It returns trimmed cells in row order. The cutter seeks the closest clear scan line to each nominal division, separately for the columns in each row. A missing gutter or empty cell raises an error. Keep detached details and all parts of one object inside its cell.
3. For a character, register the destination in `FRAMES` and pass the cells in animation order to `strip(path, cells)`, then `write(path, image)`. The scale is shared across the whole strip and fits the tallest pose within the cell height minus four. Each frame is centered and bottom aligned. Overwide frames fail the build. Icons use independent scaling inside a centered 104 px square.
4. Use `props(source, columns, rows, names)` for one PNG per object. Provide output stems in row order. The cap is 512 px, with 96 px for the three collectibles and 400 px for the carved wall.
5. Use `textures(*names)` for square terrain. It resamples the source to 512 px and blends mirrored samples over five pixels. It generates a tangent-space normal map from smoothed luminance with wrapped Sobel kernels. Both pairs of opposing edges match exactly on colour and normal maps.
6. Use `paintings(*names)` for backgrounds and story panels. Register story stems in `STORY` and portrait stems in `PORTRAIT`. The images are center-cropped to 1536×1024 (1024×1536 for both shafts) and saved as RGB JPEG at quality 85.
7. Register new groups in `GROUPS`. The manifest indexes every PNG and JPEG on disk, recording actual dimensions or strip cell size and actual frame count from the strip width.

## A3 processing

The five original tile groups cover all seven existing paintings. The `materials` group builds the ten additional texture pairs. The `faces` group uses source coordinates in `EYES` to map each pair of eye centres to (72, 120) and (184, 120) in a 256 px cell. For a replacement sheet, measure the eye centres again, including the line for closed lids. The manifest records nine cells and the full atlas dimensions. The `icons3d` and `decals` groups use the same centred strip layout as the original icons.

The `sprites` group uses the existing key for solid objects and estimates continuous alpha for the soft cloud edges. The `sky` group crops the transparent paintings, cleans up faint alpha noise and blends the wrap in premultiplied colour. The cloud crops, horizon bands and temple mortar crop depend on their original paintings.

## Matte and checks

The key uses the larger of the red and blue deficits from 255 plus the green channel as a distance from magenta. A ramp between distances 38 and 236 gives partial edge coverage. A second test catches pale key reflections in gaps. Despill subtracts excess shared red and blue. The trim threshold ignores faint background flecks. Pillow resizes RGBA in premultiplied form.

`check.py` checks A1, A2 and A3 coverage, manifest entries, file modes, dimensions, frame centers and baselines, residual magenta, prop and sprite bounds, eye placement, tile seams, normal strength and horizon wraps. It also prints the mean brightness of the bottom fifth of each background for review. Run it without Python's optimization flag so assertions are enabled. It can run without the raw files. For visual review, inspect each strip over dark and light backgrounds, compare the friends at 96 px tall, repeat each tile in both axes and check the paintings for clear foreground space, stray lettering and unwanted objects.
