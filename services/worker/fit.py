"""Orthographic visual hull with landmark depth and four-view UV projection."""

from typing import Protocol
import json
from .vision import *
from services.api.data import angles, ROOT


class HeadReconstructionProvider(Protocol):
    def fit(self, photos: dict[str, np.ndarray]) -> tuple[bytes, dict]: ...


@lru_cache
def triangles():
    return np.array(
        [
            [int(x.split("/")[0]) - 1 for x in line.split()[1:]]
            for line in (ROOT / "assets/face.obj").read_text().splitlines()
            if line.startswith("f ")
        ]
    )


def depthmap(points):
    depth = np.zeros((512, 512), np.float32)
    # Rasterize the measured landmark depths, smoothing only within the face.
    for face in triangles():
        tri = points[face]
        cv2.fillConvexPoly(depth, np.int32(tri[:, :2] * 512), float(tri[:, 2].mean()))
    return cv2.GaussianBlur(depth, (0, 0), 5)


def uv_grid(n, m):
    a, v = np.meshgrid(np.linspace(-np.pi, np.pi, n), np.linspace(0, 1, m))
    y = 1.25 * np.cos(v * np.pi)
    rad = np.sqrt(np.clip(1 - (y / 1.26) ** 2, 0, 1))
    rad[[0, -1]] = 0
    return np.sin(a) * rad, y, np.cos(a) * rad, a


class FittedHead:
    def fit(self, photos):
        rgb = photos["front"]
        points = detect(rgb)
        if points is None:
            raise ValueError("need_front")
        h, w = rgb.shape[:2]
        x1, x2 = points[[234, 454], 0] * w
        center = (x1 + x2) / 2
        width = x2 - x1
        if width < w * 0.12 or abs(points[1, 0] * w - center) > width * 0.2:
            raise ValueError("need_front")
        chin = points[152, 1] * h
        height = (chin - points[10, 1] * h) * 1.32
        if not 0.9 < height / width < 2.35:
            raise ValueError("weak_scan")
        segments = {a: parse(photos[a]) for a in angles}

        def ratio(b):
            return (b[2] - b[0]) / (b[3] - b[1])

        sides = [ratio(segments[k][1]) for k in ("left", "right")]
        if max(sides) / min(sides) > 1.55:
            raise ValueError("profile_mismatch")
        for k, pic in photos.items():
            if k.startswith("turn"):
                try:
                    sides.append(ratio(parse(pic)[1]))
                except ValueError:
                    pass
        sx = float(np.clip(width * 1.31 / height, 0.77, 0.96))
        sz = float(np.clip(np.percentile(sides, 75) * 1.16, 0.88, 1.18))
        depth = depthmap(points)

        def project(x, y, z):
            tx = center + x * width * 0.51
            ty = chin - (y + 1.25) * height / 2.5
            return tx, ty

        n, m = 145, 97
        x, y, z, a = uv_grid(n, m)
        tx, ty = project(x, y, z)
        relief = cv2.remap(
            depth, np.float32(tx / w * 512), np.float32(ty / h * 512), cv2.INTER_LINEAR
        )
        # Blend the frontal face into the estimated skull and add lateral ear relief.
        face = (
            np.clip((z - 0.32) * 2, 0, 1)
            * np.clip((0.75 - y) * 3, 0, 1)
            * np.clip((y + 1.25) * 4, 0, 1)
        )
        z = z + face * (0.17 * x * x - relief * w / width * 1.16)
        ear = (
            np.exp(-(((z + 0.05) / 0.19) ** 2) - ((y + 0.12) / 0.25) ** 2)
            * np.abs(x) ** 5
        )
        x *= 1 + 0.105 * ear
        jaw = np.clip((-y - 0.3) * 1.1, 0, 1)
        x *= 1 - 0.12 * jaw
        z += 0.36 * jaw**2
        y += 0.28 * jaw**1.5 * (1 - z)
        z = cv2.GaussianBlur(z, (3, 3), 0.65)
        xyz = np.stack([x * sx, y, z * sz], axis=-1)
        X, Y, Z, A = uv_grid(1024, 512)
        atlas = np.zeros((*X.shape, 3))
        wt = np.zeros((*X.shape, 1))
        skin = rgb[segments["front"][0] == 3]
        if not len(skin):
            raise ValueError("weak_scan")
        color = np.percentile(skin, 64, axis=0)
        for k, view, normal in [
            ("front", X, np.cos(A)),
            ("left", Z, -np.sin(A)),
            ("right", -Z, np.sin(A)),
            ("back", -X, -np.cos(A)),
        ]:
            seg, (l, t, r, b) = segments[k]
            if k == "front":
                tx, ty = project(X, Y, Z)
            else:
                tx = (r + l) / 2 + view * (r - l) * (0.46 if k == "back" else 0.48)
                ty = (
                    b
                    - (Y + 1.25) * (b - t) * 0.38
                    - 0.20 * np.clip(-Y - 0.25, 0, 1) ** 1.5 * (1 - Z) * (b - t)
                )
            tx, ty = tx.astype("float32"), ty.astype("float32")

            def remap(img, interp):
                return cv2.remap(img, tx, ty, interp, borderMode=cv2.BORDER_REPLICATE)

            sample = remap(photos[k], cv2.INTER_LINEAR)
            classes = remap(seg, cv2.INTER_NEAREST)
            # Suppress the old haircut in the atlas and estimate the hidden scalp.
            valid = (classes == 3) | (classes == 2)
            weight = np.maximum(0, normal)[:, :, None] ** (4 if k == "front" else 6)
            # Smooth the undercut transition with a shaded scalp and local texture.
            shade = 0.95 + 0.10 * Y - 0.23 * np.abs(X) - 0.12 * (1 - Z)
            fade = np.clip(
                (Y + 0.28 - 0.72 * np.maximum(Z, 0) ** 2 + 0.14 * np.maximum(-Z, 0))
                * 2.6,
                0,
                0.86,
            )
            noise = np.random.default_rng(50).normal(0, 5, X.shape)
            scalp = (shade * (1 - fade))[:, :, None] * color + noise[:, :, None]
            atlas += mix(scalp, sample, feather(valid, 7)) * weight
            wt += weight
        texture = encode(np.uint8(atlas / np.maximum(wt, 0.001)), "JPEG")
        payload = dict(
            n=n,
            m=m,
            positions=xyz.round(5).flatten().tolist(),
            texture=b64(texture),
            scale=[sx * 1.01, 1, sz / 1.12],
        )
        return json.dumps(payload, separators=(",", ":")).encode(), dict(
            approximate=True, views=len(sides) + 2
        )
