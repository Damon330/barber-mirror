"""Four separate photographic edits. All references are scoped to this consultation."""

import base64
import os

import cv2
import httpx
import numpy as np

from services.api.data import OPENAI_MODEL, OPENAI_QUALITY, PUBLIC, angles
from .images import composite
from .vision import b64, detect, encode, parse, read

VIEWS = {
    "front": "straight-on front portrait",
    "left": "profile turned to their left",
    "right": "profile turned to their right",
    "back": "back of head and nape, with no face visible",
}


def as_image(data, mime="image/png"):
    return {"image_url": f"data:{mime};base64,{b64(data)}"}


def size_for(h, w):
    # Match the photograph aspect ratio, using API-supported 16-pixel increments.
    if max(w / h, h / w) > 3:
        raise ValueError("framing")
    factor = max((1024 * 1024 / (w * h)) ** 0.5, min(1, 1536 / max(w, h)))
    x, y = [round(d * factor / 16) * 16 for d in (w, h)]
    return f"{min(x, 3 * y)}x{min(y, 3 * x)}"


def edit_region(src, style, angle):
    labels, (l, t, r, b) = parse(src)
    points = detect(src)
    if angle == "back" and points is not None:
        raise ValueError("need_back")
    if angle == "front" and points is None:
        raise ValueError("need_front")
    if points is not None:
        # Use the same orientation convention as the unmirrored camera guide.
        p, q = points[234, 0], points[454, 0]
        yaw = np.degrees(np.arctan2(points[1, 0] - (p + q) / 2, abs(q - p) * 0.45))
        if (
            (angle == "front" and abs(yaw) > 25)
            or (angle == "left" and yaw < 20)
            or (angle == "right" and yaw > -20)
        ):
            raise ValueError("check_angle")
    hair = labels == 1
    height = b - t
    if hair.sum() < 0.004 * (r - l) * height:
        raise ValueError("hair_not_visible")
    # Allow the silhouette to grow without prescribing a synthetic model's skull.
    reach = {
        "full-afro": 0.38,
        "loc-bun": 0.42,
        "high-top-locs": 0.25,
        "box-braids": 0.32,
        "two-strand-twists": 0.21,
        "bantu-knots": 0.20,
        "frohawk": 0.23,
        "flat-top": 0.22,
    }
    distance = cv2.distanceTransform((~hair).astype("uint8"), cv2.DIST_L2, 3)
    room = distance <= height * reach.get(style["id"], 0.105)
    edit = hair | ((labels == 0) & room)
    if points is not None:
        # Keep central facial landmarks locked even if segmentation mistakes beard
        # or eyebrows for scalp hair. Leave the temple and forehead edges free.
        h, w = src.shape[:2]
        core = points[[33, 263, 70, 300, 1, 61, 291, 152, 172, 397, 168], :2]
        hull = cv2.convexHull(np.rint(core * [w, h]).astype(np.int32))
        locked = np.zeros_like(labels, dtype=np.uint8)
        cv2.fillConvexPoly(locked, hull, 1)
        edit &= locked == 0
    # Mask transparency denotes the editable area on the first image.
    mask = np.zeros((*edit.shape, 4), np.uint8)
    mask[:, :, 3] = np.where(edit, 0, 255)
    return edit, mask, points, max(1, round(height / 160))


def context_image(data):
    rgb = read(data)
    h, w = rgb.shape[:2]
    factor = min(1, 768 / max(h, w))
    if factor < 1:
        rgb = cv2.resize(rgb, None, fx=factor, fy=factor, interpolation=cv2.INTER_AREA)
    return as_image(encode(rgb, "JPEG"), "image/jpeg")


class OpenAIPhotos:
    def __init__(self, photos, front_preview, reserve):
        self.photos = photos
        self.front_preview = front_preview
        self.reserve = reserve

    def validate_references(self, style, cancelled):
        # Every request includes every angle. Reject unusable inputs before sending any.
        for a in angles:
            if cancelled():
                raise InterruptedError()
            try:
                src = read(self.photos[a])
                size_for(*src.shape[:2])
                edit_region(src, style, a)
            except ValueError as exc:
                raise ValueError(f"retake_{a}_{exc}") from None

    def edit(self, src, style, angle, seed, cancelled):
        key = os.getenv("OPENAI_API_KEY", "").strip()
        if not key:
            raise ValueError("missing_key")
        h, w = src.shape[:2]
        edit, mask, points, k = edit_region(src, style, angle)
        other = [a for a in angles if a != angle]
        refs = [angle, *other]
        images = [as_image(encode(src))]
        images.extend(context_image(self.photos[a]) for a in other)
        images.extend(
            as_image((PUBLIC / style["refs"][a].lstrip("/")).read_bytes(), "image/webp")
            for a in refs
        )
        continuity = ""
        if self.front_preview is not None:
            images.append(context_image(self.front_preview))
            continuity = "Image 9 is this customer's edited front view. Continue its exact hairstyle, parting pattern, volume, fade level and hairline around this head."
        prompt = f"""Retouch only the hair in image 1, the customer's {VIEWS[angle]}. Deliver one realistic photographic edit of that exact shot.
Images 2–4 show the same customer from {", ".join(other)} for head shape, identity and natural hair texture only.
Images 5–8 are hairstyle examples in order {", ".join(refs)}. Use only their hair design. Never transfer the model's face, skin, proportions, jewellery, clothes or background.
{continuity}
Style: {style["name"]}. {style["description"]}. Barber guide: {style["instructions"]}
Follow this person's natural growth pattern, hair colour and temple contours. Render believable strand detail, soft edge hairs, scalp through partings and graduated fades. Reconstruct exposed scalp or background where hair was removed. Match the original light, sharpness and shadows.
Preserve the camera angle, crop, pose, face, expression, beard, eyebrows, ears, complexion, clothing and surroundings. Do not mirror, beautify, add text, make a collage, or change the shot. Return a single photograph."""
        payload = dict(
            model=OPENAI_MODEL,
            quality=OPENAI_QUALITY,
            output_format="png",
            size=size_for(h, w),
            images=images,
            mask=as_image(encode(mask)),
            prompt=prompt,
            n=1,
            store=False,
        )
        if cancelled():
            raise InterruptedError()
        self.reserve()
        try:
            with httpx.Client(timeout=httpx.Timeout(300, connect=15)) as client:
                response = client.post(
                    "https://api.openai.com/v1/images/edits",
                    headers={"Authorization": "Bearer " + key},
                    json=payload,
                )
        except httpx.TimeoutException:
            raise ValueError("provider_timeout") from None
        except httpx.HTTPError:
            raise ValueError("provider_connection") from None
        if cancelled():
            raise InterruptedError()
        if not response.is_success:
            raise ValueError(
                {
                    401: "invalid_key",
                    403: "model_access",
                    404: "model_access",
                    429: "quota_or_rate_limit",
                    400: "provider_rejected",
                }.get(response.status_code, "provider_unavailable")
            )
        try:
            decoded = base64.b64decode(
                response.json()["data"][0]["b64_json"], validate=True
            )
            pred = read(decoded)
        except (KeyError, IndexError, TypeError, ValueError, OSError):
            raise ValueError("invalid_output") from None
        ph, pw = pred.shape[:2]
        if abs((pw / ph) / (w / h) - 1) > 0.04:
            raise ValueError("pose_shift")
        pred = cv2.resize(pred, (w, h), interpolation=cv2.INTER_LANCZOS4)
        if points is not None:
            after = detect(pred)
            if (
                after is None
                or np.linalg.norm((points - after)[:, :2], axis=1).mean() > 0.025
            ):
                raise ValueError("pose_shift")
        # The model mask is guidance. Restore the exact original pixels outside
        # the editable area, including every pixel classified as facial skin.
        return composite(src, pred, edit, k)
