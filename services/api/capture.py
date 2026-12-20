import io, cv2, numpy as np
from PIL import Image, ImageOps
from .data import *


def validate(raw):
    try:
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as src:
            if (
                min(src.size) < 256
                or max(src.size) > 8192
                or src.width * src.height > 24000000
                or getattr(src, "is_animated", False)
            ):
                raise ValueError()
            im = ImageOps.exif_transpose(src).convert("RGB")
    except Exception:
        raise ValueError("Use a JPEG, PNG or WebP from 256 px to 24 MP")
    im.thumbnail((1920, 1920))
    grey = cv2.resize(
        np.asarray(im.convert("L")), (320, 320), interpolation=cv2.INTER_AREA
    )
    light = float(grey.mean())
    focus = float(cv2.Laplacian(grey, cv2.CV_32F).var())
    if light < float(os.getenv("MIN_LIGHT", 25)) or light > 238:
        raise ValueError("Adjust the lighting and retake")
    if focus < float(os.getenv("MIN_FOCUS", 15)):
        raise ValueError("Image is blurry. Hold still and retake")
    buff = io.BytesIO()
    im.save(buff, "JPEG", quality=96, subsampling=0)
    return buff.getvalue(), dict(
        width=im.width,
        height=im.height,
        quality=round(min(focus / 180, 1) * 0.6 + min(light / 80, 1) * 0.4, 3),
        light=light,
        focus=focus,
    )
