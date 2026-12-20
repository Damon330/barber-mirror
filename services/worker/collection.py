"""Anchor annotations for the fixed 305px studio references, never raw customer data."""

import cv2
import numpy as np

# Face width, chin, temple height, lower limit along the front, side and rear.
# Curves deliberately stop above brows, ears, jaw, jewellery and beard.
LAYOUT = {
    "cornrows": (134, 246, 84, 155, 197, 209),
    "high-top-locs": (134, 247, 91, 121, 170, 165),
    "full-afro": (132, 252, 95, 220, 233, 230),
    "box-braids": (130, 233, 72, 209, 214, 218),
    "two-strand-twists": (132, 233, 76, 133, 187, 188),
    "bantu-knots": (134, 231, 70, 124, 183, 182),
    "frohawk": (132, 231, 77, 118, 197, 198),
    "loc-bun": (126, 246, 100, 142, 188, 190),
}


def studio_mask(img, style, angle):
    width, chin, top, sideburn, nape, rear = LAYOUT[style]
    y, x = np.indices(img.shape[:2])
    right = angle == "right"
    # The synthetic studio background is neutral grey. The dark hair and
    # warmer skin occupy the middle, above the black shirt.
    rgb = img.astype("int16")
    dark = rgb[:, :, 0] < 96
    subject = dark | ((rgb[:, :, 0] - rgb[:, :, 2]) > 21)
    subject &= y < chin
    if angle == "front":
        dx = abs(x - 156)
        cutoff = np.interp(
            dx, [0, 42, 51, 58, 65], [top, top + 1, top + 7, top + 40, sideburn]
        )
        if style == "two-strand-twists":
            cutoff += 16 * (dx < 47)
        if style == "box-braids":
            cutoff = np.where(dx > 53, sideburn, cutoff)
    elif angle == "back":
        cutoff = rear
    else:
        u = 304 - x if right else x
        cutoff = np.interp(
            u,
            [105, 126, 149, 167, 183, 196, 214, 247],
            [nape, nape - 15, top + 45, top + 36, top + 25, top + 16, top, top - 5],
        )
        if style == "box-braids":
            cutoff = np.interp(
                u, [130, 144, 163, 182, 191, 204], [214, 168, 136, 182, 112, 71]
            )
    hair = subject & (y < cutoff) & dark
    # Include the narrow scalp partings inside the upper silhouette.
    hair |= subject & (y < top - 2)
    m = np.zeros(img.shape[:2], np.uint8)
    m[subject] = 3
    m[hair] = 1
    return m


def align(style, angle, m, bounds, rm):
    width, chin, top, _, _, _ = LAYOUT[style]
    x, y, r, b = bounds
    h, w = m.shape
    mid = (x + r) * 0.5
    reference_x = 155
    ratio = (b - y) / 245
    if angle == "front":
        fy, fx = np.where(m == 3)
        if not len(fx):
            raise ValueError("need_front")
        mid = (np.percentile(fx, 1) + np.percentile(fx, 99)) / 2
        ratio = (np.percentile(fx, 99) - np.percentile(fx, 1)) / 149
    elif angle in ("left", "right"):
        # Align the profile to the nose instead of the changing hair volume.
        mid = r if angle == "left" else x
        reference_x = 252 if angle == "left" else 54
    else:
        chin = 241
    sx = ratio * 155 / width
    sy = ratio * 185 / (chin - top)
    anchor = b - 185 * ratio
    if angle == "back":
        sy = (b - y) / max(190, chin - 28)
        anchor = b - (chin - top) * sy
    rows, cols = np.where(rm == 1)
    if not len(rows):
        raise ValueError("hair_not_visible")
    # Keep tips and crown in frame even in a closely cropped scan.
    sx = min(
        sx,
        (mid - 2) / max(1, reference_x - cols.min()),
        (w - mid - 2) / max(1, cols.max() - reference_x),
    )
    # Match scale up to the hairline. Compress only above it for limited headroom.
    sy_top = min(sy, max(1, anchor - 3) / max(1, top - rows.min()))
    if sx <= 0 or sy <= 0:
        raise ValueError("weak_scan")
    map_y, map_x = np.indices((h, w), dtype="float32")
    map_x = (map_x - mid) / sx + reference_x
    map_y = (map_y - anchor) / np.where(map_y < anchor, sy_top, sy) + top
    return lambda img: cv2.remap(
        img, map_x.astype("float32"), map_y.astype("float32"), cv2.INTER_LINEAR
    )
