"""Only the hair region may change. No customer frames are cached here."""

from typing import Protocol
import os, time, httpx
from urllib.parse import urlparse
from .vision import *
from .collection import align
from services.api.data import angles


class ImageTryOnProvider(Protocol):
    def edit(self, src, style, angle, seed, cancelled) -> bytes: ...


class Demo:
    def edit(self, src, style, angle, seed, cancelled):
        return encode(reference(style["id"], angle)[0])


def prepare(src, style, angle):
    m, (x, y, r, b) = parse(src)
    if angle == "front" and detect(src) is None:
        raise ValueError("need_front")
    h, w = src.shape[:2]
    rw, rh = r - x, b - y
    ref, rm, (l, t, u, v) = reference(style["id"], angle)
    # Align above the jaw, preserving the natural hairline as an upper bound.
    sy = rh / 245
    sx = rw / (178 if angle in ["front", "back"] else 226)
    if angle == "front":
        fx, _, fr, _ = box(m == 3)
        sx = (fr - fx) / 157
        sy = rh / 252
    matrix = np.array([[sx, 0, (x + r - sx * (l + u)) / 2], [0, sy, b - sy * v]], float)
    warp = lambda img: cv2.warpAffine(img, matrix, (w, h))
    if style["id"] in LAYOUT:
        warp = align(style["id"], angle, m, (x, y, r, b), rm)
    target = warp((rm == 1).astype("float32")) > 0.55
    hair = m == 1
    if hair.sum() < 0.015 * rw * rh:
        raise ValueError("hair_not_visible")
    # Exclude face, ears, clothing, accessories and neck. Extend only into
    # background next to the desired silhouette.
    edge = (
        cv2.dilate(hair.astype("uint8"), np.ones((scale(rh * 0.048),) * 2, np.uint8))
        > 0
    )
    edit = hair | ((m == 0) & (target | edge))
    return (
        m,
        edit,
        target,
        warp(ref),
        scale(rh / 170),
        warp(((rm == 1) | (rm == 2) | (rm == 3)).astype("uint8")) > 0,
    )


def composite(src, pred, mask, radius):
    alpha = np.minimum(feather(mask, radius) * 1.6, 1) * mask[:, :, None]
    out = mix(src, pred, alpha)
    if not np.array_equal(src[~mask], out[~mask]):
        raise ValueError("mask_leak")
    if np.abs(out[mask].astype(float) - src[mask]).mean() < 1:
        raise ValueError("unchanged")
    return encode(out)


class Local:
    """Approximate reference transfer. Uses only the reference hair pixels."""

    def edit(self, src, style, angle, seed, cancelled):
        m, edit, target, texture, k, silhouette = prepare(src, style, angle)

        area = (m == 1) | (m == 3)
        x, y, r, b = box(area)
        # Draw newly exposed regions from nearby skin/background, then fade.
        # Pull the clean backdrop horizontally from the closest outside edge.
        h, w = m.shape
        yy, xx = np.indices((h, w), dtype="int32")
        bg = (m == 0) & ~edit
        left = np.maximum.accumulate(xx * bg, axis=1)
        right = np.minimum.accumulate(np.where(bg, xx, w - 1)[:, ::-1], axis=1)[:, ::-1]
        nearest = np.where(xx - left < right - xx, left, right)
        backdrop = cv2.GaussianBlur(src[yy, nearest], (0, 0), k * 1.5)
        skin = src[m == 3]
        if len(skin) < 20:
            skin = src[m == 2]
        if not len(skin):
            raise ValueError("weak_scan")
        # Reconstruct the thin transition between the reference hair and real skin.
        reference_head = silhouette.copy()
        distance = cv2.distanceTransform((~target).astype("uint8"), cv2.DIST_L2, 3)
        band = np.clip(1 - distance / (max(1, b - y) * 0.075), 0, 1)
        scalp = np.percentile(skin, 52, axis=0) * (1 - band[:, :, None] * 0.75)
        scalp += np.random.default_rng(seed).normal(0, 4, (h, w, 1))
        inside = (m == 1) & reference_head
        # Fill only inward-facing margins beside skin.
        near = cv2.distanceTransform(
            ((m != 3) & (m != 2)).astype("uint8"), cv2.DIST_L2, 3
        )
        inside &= near < (b - y) * (0.20 if angle != "front" else 0.083)
        if style["id"] in LAYOUT:
            # Extend the customer's own colour into the exposed scalp. Samples
            # from the reference stop at the hairline.
            known = ((m == 2) | (m == 3)).astype("float32")

            # Estimate lighting at a bounded resolution.
            def smooth(values):
                small = cv2.resize(
                    values,
                    (max(1, w // k), max(1, h // k)),
                    interpolation=cv2.INTER_AREA,
                )
                return cv2.resize(cv2.GaussianBlur(small, (0, 0), 8), (w, h))

            mass = smooth(known)
            samples = smooth(src * known[:, :, None])
            local = samples / np.maximum(0.001, mass[:, :, None])
            weight = np.clip(mass * 6, 0, 1)[:, :, None]
            scalp = (1 - weight) * scalp + weight * local * (
                1 - 0.62 * band[:, :, None]
            )
            inside |= (m == 1) & (near < 4 * k)
        coverage = feather(inside, k * 1.5)
        if style["id"] in LAYOUT:
            coverage = np.maximum(
                coverage, (inside * np.clip(1 - near / (5 * k), 0, 1))[:, :, None]
            )
        base = mix(backdrop, scalp, coverage)
        if not target.any():
            raise ValueError("weak_scan")
        tint = np.median(src[m == 1], axis=0) - np.median(texture[target], axis=0)
        texture = np.clip(texture.astype(float) + 0.65 * tint, 0, 255)
        pred = mix(base, texture, feather(target, k * 0.85))
        if style["id"] in LAYOUT:
            # Blend on the hair side only. Never soften into facial pixels.
            transition = np.clip(near / (4 * k), 0, 1)[:, :, None]
            pred = mix(local, pred, transition)
        return composite(src, pred, edit, k)


class Flux:
    def edit(self, src, style, angle, seed, cancelled):
        key = os.getenv("BFL_API_KEY")
        if not key:
            raise ValueError("missing_key")
        m, edit, target, texture, k, silhouette = prepare(src, style, angle)
        refs = [angle] + [a for a in angles if a != angle]
        prompt = f"""Edit ONLY hair on image 1. Preserve its exact camera, {angle} view, facial identity, ears, beard, skin tone, hair colour, clothing and lighting. Photographic {style["name"]}. {style["instructions"]} Reconstruct exposed scalp and background naturally. Image 2 is the matching haircut reference, images 3-5 are alternate views of that cut. Never copy the reference person's identity. Image 6 shows the edit region in white. Return just the edited first photograph, same framing."""
        payload = {
            "prompt": prompt,
            "input_image": b64(encode(src, "JPEG")),
            "seed": seed,
            "output_format": "png",
            "input_image_6": b64(encode(edit.astype("uint8") * 255)),
        }
        for i, a in enumerate(refs):
            payload["input_image_" + str(i + 2)] = b64(
                (PUBLIC / style["refs"][a].lstrip("/")).read_bytes()
            )
        with httpx.Client(timeout=60) as client:
            auth = {"x-key": key}
            res = client.post(
                "https://api.bfl.ai/v1/flux-2-pro", headers=auth, json=payload
            )
            res.raise_for_status()
            url = res.json()["polling_url"]
            p = urlparse(url)
            if p.scheme != "https" or not (p.hostname or "").endswith(".bfl.ai"):
                raise ValueError("provider_url")
            for _ in range(90):
                if cancelled():
                    raise InterruptedError()
                time.sleep(1.5)
                result = client.get(url, headers=auth)
                result.raise_for_status()
                data = result.json()
                if data["status"] == "Ready":
                    sample = data["result"]["sample"]
                    if not sample.startswith("https://"):
                        raise ValueError("provider_url")
                    response = client.get(sample)
                    response.raise_for_status()
                    pred = cv2.resize(
                        read(response.content), (src.shape[1], src.shape[0])
                    )
                    seg, _ = parse(pred)
                    hit = seg == 1
                    if (hit & target).sum() / max(1, (hit | target).sum()) < 0.38:
                        raise ValueError("style_mismatch")
                    if angle == "front":
                        a, b = detect(src), detect(pred)
                        if (
                            b is None
                            or np.linalg.norm((a - b)[:, :2], axis=1).mean() > 0.022
                        ):
                            raise ValueError("pose_shift")
                    return composite(src, pred, edit, k)
                if data["status"] not in [
                    "Pending",
                    "Request Moderated Pending",
                    "Processing",
                ]:
                    raise ValueError("provider_rejected")
        raise TimeoutError()
