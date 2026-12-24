#!/usr/bin/env python3
"""Removes leftovers of the painted ground from the cut fighter atlases:
detached specks and lines at floor level, and magenta shadow under the feet.
Run after tools/cut_sprites.py.  python3 tools/clean_floor.py
"""
import json

import numpy as np
from PIL import Image
from scipy import ndimage

from cut_sprites import ROOT, FIGHTERS

LAYERS = ['', '_accent', '_cloth', '_skin']


def mask_of(frame, lying):
    """Pixels of one frame that belong to the floor."""
    h = frame.shape[0]
    alpha = frame[..., 3] > 25
    drop = np.zeros(alpha.shape, bool)
    r, g, b = (frame[..., i].astype(int) for i in range(3))
    band = np.zeros_like(drop)
    band[int(h * 0.62):] = True
    drop |= band & alpha & (np.minimum(r, b) - g > 22) & (r > b * 0.75)
    labels, n = ndimage.label(alpha & ~drop, structure=np.ones((3, 3)))
    if n:
        areas = ndimage.sum(alpha, labels, range(1, n + 1))
        for i, box in enumerate(ndimage.find_objects(labels)):
            top, tall = box[0].start, box[0].stop - box[0].start
            if areas[i] < areas.max() * 0.04 and top > h * 0.82 and (tall <= 12 or areas[i] < 250):
                drop |= labels == i + 1
    # thin lines lying on the ground: nothing of the body is this flat down there
    solid = (frame[..., 3] > 60) & ~drop
    thick = ndimage.binary_opening(solid, structure=np.ones((7, 3)))
    thick = ndimage.binary_dilation(thick, iterations=2)
    low = np.zeros_like(drop)
    low[int(h * (0.6 if lying else 0.88)):] = True
    drop |= low & alpha & ~thick
    # soft rim left around what was removed
    return ndimage.binary_dilation(drop, iterations=2) & (drop | (frame[..., 3] < 160))


def main():
    s = (ROOT / 'js' / 'atlas.js').read_text()
    atlas = json.loads(s[s.index('ATLAS = ') + 8:s.rindex(';')])
    for name in FIGHTERS:
        paths = [ROOT / 'assets' / 'fighters' / f'{name}{l}.webp' for l in LAYERS]
        images = [np.array(Image.open(p).convert('RGBA')) for p in paths]
        total = 0
        for pose, (x, y, w, h, *_) in atlas[name]['frames'].items():
            drop = mask_of(images[0][y:y + h, x:x + w], pose in ('sweep', 'ko'))
            total += int((drop & (images[0][y:y + h, x:x + w, 3] > 25)).sum())
            for img in images:
                img[y:y + h, x:x + w, 3][drop] = 0
        for i, (p, img) in enumerate(zip(paths, images)):
            Image.fromarray(img).save(p, quality=92 if i == 0 else 87, method=6)
        print(name, total, 'pixels removed')


if __name__ == '__main__':
    main()
