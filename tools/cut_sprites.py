#!/usr/bin/env python3
"""Cuts the painted sprite sheets in art-src/ into game atlases.

For each fighter: keys out the (magenta-ish) background using the colour
measured at the sheet's border, finds the 12 figures, packs them into
assets/fighters/<name>.webp plus <name>_accent.webp (only the blue accent
pieces, as grey, which the game tints with each hero's colour), and writes
the frame table to js/atlas.js.  Needs Pillow, NumPy and SciPy.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
FIGHTERS = ['ninja', 'monge', 'brigao', 'samurai', 'cavaleiro', 'mistico']
POSES = ['guard', 'walk', 'punch', 'kick', 'crouch', 'jump', 'block', 'hurt', 'sweep', 'palm', 'win', 'ko']


# second sheet: idle breath, walk cycle and the wind-up / recovery of each strike
EXTRA = ['idle2', 'walk2', 'walk3', 'walk4', 'punchW', 'punchR', 'kickW', 'kickR', 'sweepW', 'palmW', 'jump2', 'hurt2']


def key(img):
    rgb = np.asarray(img.convert('RGB')).astype(np.float32)
    border = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    alpha = np.clip((dist - 38) / 45, 0, 1)
    # keep only blobs that touch solid figure pixels, then un-mix the background from soft edges
    core = ndimage.binary_opening(alpha > 0.95)
    alpha *= ndimage.binary_dilation(core, iterations=3)
    a = alpha[..., None]
    clean = np.where(a > 0.02, (rgb - (1 - a) * bg) / np.maximum(a, 0.02), rgb)
    clean = np.clip(clean, 0, 255)
    # edge de-spill: a magenta cast (red and blue both above green) is background light
    edge = ndimage.binary_dilation(alpha < 0.5, iterations=3) & (alpha > 0)
    spill = np.clip(np.minimum(clean[..., 0], clean[..., 2]) - clean[..., 1], 0, None) * edge
    clean[..., 0] -= spill
    clean[..., 2] -= spill
    return np.dstack([np.clip(clean, 0, 255), alpha * 255]).astype(np.uint8)


def figures(rgba):
    solid = rgba[..., 3] > 60
    labels, n = ndimage.label(ndimage.binary_dilation(solid, iterations=2))
    areas = ndimage.sum(solid, labels, range(1, n + 1))
    # two figures touching: split the widest large blob at its thinnest middle column
    while (areas > 8000).sum() < 12:
        boxes = ndimage.find_objects(labels)
        i = max(np.nonzero(areas > 8000)[0], key=lambda k: boxes[k][1].stop - boxes[k][1].start)
        ys, xs = boxes[i]
        blob = (labels[ys, xs] == i + 1) & solid[ys, xs]
        width = xs.stop - xs.start
        lo, hi = int(width * 0.3), int(width * 0.7)
        cut = xs.start + lo + int(np.argmin(blob[:, lo:hi].sum(axis=0)))
        part = labels[ys, xs]
        part[:, cut - xs.start:][part[:, cut - xs.start:] == i + 1] = n + 1
        n += 1
        areas = ndimage.sum(solid, labels, range(1, n + 1))
    big = sorted(range(n), key=lambda i: -areas[i])[:12]
    if len(big) < 12 or areas[big[-1]] < 1500:
        raise SystemExit('expected 12 separate figures')
    centres = {i: ndimage.center_of_mass(labels == i + 1) for i in big}
    owner = {i: i for i in big}
    for j in range(n):              # loose braids, sashes: give them to the nearest figure
        if j in big or areas[j] < 25:
            continue
        cy, cx = ndimage.center_of_mass(labels == j + 1)
        best = min(big, key=lambda i: (centres[i][0] - cy) ** 2 + (centres[i][1] - cx) ** 2)
        if (centres[best][0] - cy) ** 2 + (centres[best][1] - cx) ** 2 < 170 ** 2:
            owner[j] = best
    by_y = sorted(big, key=lambda i: centres[i][0])
    order = []
    for r in range(3):
        order += sorted(by_y[r * 4:r * 4 + 4], key=lambda i: centres[i][1])
    out = []
    for i in order:
        mask = np.isin(labels, [j + 1 for j, o in owner.items() if o == i])
        ys, xs = np.nonzero(mask & solid)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        crop = rgba[box[1]:box[3], box[0]:box[2]].copy()
        crop[..., 3] *= mask[box[1]:box[3], box[0]:box[2]]
        # ground shadows painted onto the magenta: drop them from the foot band
        start = 0.45 if len(out) == POSES.index('ko') else 0.86   # a lying figure is mostly floor
        band = crop[int(crop.shape[0] * start):]
        cast = np.minimum(band[..., 0].astype(int), band[..., 2].astype(int)) - band[..., 1].astype(int)
        reddish = band[..., 0].astype(int) > band[..., 2].astype(int) * 0.6   # keeps blue cloth and boots
        band[..., 3][(cast > 9) & reddish] = 0
        line = crop[int(crop.shape[0] * 0.972):]     # drawn ground line: dark navy under the soles
        navy = (line[..., 2].astype(int) > line[..., 0].astype(int) + 18) & (line[..., 2] < 150)
        line[..., 3][navy] = 0
        foot = crop[int(crop.shape[0] * 0.9):]       # leftover hairline rims of the removed shadow
        thick = ndimage.binary_opening(foot[..., 3] > 110, structure=np.ones((4, 4)))
        foot[..., 3][~ndimage.binary_dilation(thick, iterations=2)] = 0
        rows, cols = np.nonzero(crop[..., 3] > 40)
        out.append(crop[rows.min():rows.max() + 1, cols.min():cols.max() + 1])
    return out


def accent_layer(rgba):
    """Grey copy of the azure pieces only (alpha = how azure the pixel is)."""
    hsv = np.asarray(Image.fromarray(rgba[..., :3]).convert('HSV')).astype(np.float32)
    hue, sat, val = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
    weight = np.clip(1 - (np.abs(hue - 217) - 22) / 14, 0, 1) * np.clip((sat - 0.45) / 0.15, 0, 1) * np.clip((val - 0.14) / 0.1, 0, 1)
    grey = np.clip(val * 265, 0, 255)
    return np.dstack([grey, grey, grey, weight * rgba[..., 3]]).astype(np.uint8)


def cloth_layer(name, rgba):
    """Grey copy of the neutral cloth (black gi, dark trousers, steel) so the game can dye it."""
    hsv = np.asarray(Image.fromarray(rgba[..., :3]).convert('HSV')).astype(np.float32)
    sat, val = hsv[..., 1] / 255, hsv[..., 2] / 255
    top = 0.82 if name == 'cavaleiro' else 0.48           # the knight's armour is bright steel
    weight = np.clip((0.34 - sat) / 0.1, 0, 1) * np.clip((val - 0.09) / 0.06, 0, 1) * np.clip((top - val) / 0.08, 0, 1)
    grey = np.clip(val * (330 if name == 'cavaleiro' else 620) + 30, 0, 255)
    return np.dstack([grey, grey, grey, weight * rgba[..., 3]]).astype(np.uint8)


def skin_layer(rgba):
    """Grey copy of bare skin, so the game can give each race its own tone."""
    hsv = np.asarray(Image.fromarray(rgba[..., :3]).convert('HSV')).astype(np.float32)
    hue, sat, val = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
    weight = (np.clip((hue - 6) / 6, 0, 1) * np.clip((35 - hue) / 5, 0, 1)
              * np.clip((sat - 0.28) / 0.1, 0, 1) * np.clip((0.93 - sat) / 0.08, 0, 1)
              * np.clip((val - 0.2) / 0.12, 0, 1))
    # the painted shadows are redder and darker: grow from the lit skin into them
    shadow = ((hue < 35) | (hue > 340)) & (sat > 0.3) & (val > 0.13) & (val < 0.75) & (rgba[..., 3] > 40)
    core = weight > 0.5
    grown = ndimage.binary_dilation(core, iterations=9, mask=core | shadow)
    weight = np.maximum(weight, (grown & shadow).astype(np.float32))
    grey = np.clip(val * 250 + 20, 0, 255)
    return np.dstack([grey, grey, grey, weight * rgba[..., 3]]).astype(np.uint8)


def main():
    table = {}
    for name in FIGHTERS:
        frames = figures(key(Image.open(ROOT / 'art-src' / f'{name}.png')))
        poses = list(POSES)
        extra = ROOT / 'art-src' / f'{name}2.png'          # optional in-between frames
        if extra.exists():
            more = figures(key(Image.open(extra)))
            # the two sheets are drawn at different zooms: match them on the first (guard) figure
            ratio = frames[0].shape[0] / more[0].shape[0]
            frames += [np.asarray(Image.fromarray(f).resize((max(1, round(f.shape[1] * ratio)), max(1, round(f.shape[0] * ratio))), Image.LANCZOS)) for f in more]
            poses += EXTRA
        width = sum(f.shape[1] + 2 for f in frames)
        height = max(f.shape[0] for f in frames)
        atlas = np.zeros((height, width, 4), np.uint8)
        accent = np.zeros_like(atlas)
        cloth = np.zeros_like(atlas)
        skin = np.zeros_like(atlas)
        entry, x = {}, 0
        for pose, f in zip(poses, frames):
            h, w = f.shape[:2]
            atlas[:h, x:x + w] = f
            accent[:h, x:x + w] = accent_layer(f)
            cloth[:h, x:x + w] = cloth_layer(name, f)
            skin[:h, x:x + w] = skin_layer(f)
            columns = np.nonzero(f[..., 3] > 60)[1]
            solid = f[..., 3] > 60
            right = np.nonzero(solid.any(axis=0))[0].max()
            tip_y = int(np.median(np.nonzero(solid[:, max(0, right - 14):right + 1])[0]))
            # x, y, w, h, anchor x, then the far-right point (fist or foot) for strike effects
            entry[pose] = [x, 0, w, h, int(np.median(columns)), int(right), tip_y]
            if pose == 'guard':
                head = int(np.median(np.nonzero(solid[:int(h * 0.14)])[1]))
            x += w + 2
        Image.fromarray(atlas).save(ROOT / 'assets' / 'fighters' / f'{name}.webp', quality=90, method=6)
        Image.fromarray(accent).save(ROOT / 'assets' / 'fighters' / f'{name}_accent.webp', quality=85, method=6)
        Image.fromarray(cloth).save(ROOT / 'assets' / 'fighters' / f'{name}_cloth.webp', quality=85, method=6)
        Image.fromarray(skin).save(ROOT / 'assets' / 'fighters' / f'{name}_skin.webp', quality=85, method=6)
        table[name] = {'height': entry['guard'][3], 'head': head, 'frames': entry}
        print(name, width, 'x', height, 'guard', entry['guard'][3])
    (ROOT / 'js' / 'atlas.js').write_text(
        "'use strict';\n/* Generated by tools/cut_sprites.py: [x, y, w, h, anchorX, tipX, tipY] per pose. */\n"
        f"const ATLAS = {json.dumps(table, separators=(',', ':'))};\n")


if __name__ == '__main__':
    main()
