import base64, io, threading
from functools import lru_cache
import numpy as np, cv2
from PIL import Image
import mediapipe as mp
from services.api.data import PUBLIC
from .collection import LAYOUT, studio_mask
from mediapipe.tasks.python import vision

lock = threading.Lock()


@lru_cache
def model(kind):
    face = kind == "face"
    opts = mp.tasks.BaseOptions(
        model_asset_path=str(
            PUBLIC / "models" / ("face.task" if face else "segment.tflite")
        )
    )
    if face:
        return vision.FaceLandmarker.create_from_options(
            vision.FaceLandmarkerOptions(base_options=opts, num_faces=2)
        )
    return vision.ImageSegmenter.create_from_options(
        vision.ImageSegmenterOptions(
            base_options=opts, output_category_mask=True, output_confidence_masks=False
        )
    )


def read(data):
    return np.asarray(Image.open(io.BytesIO(data)).convert("RGB"))


def encode(rgb, fmt="PNG"):
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, fmt, quality=95)
    return buf.getvalue()


def b64(data):
    return base64.b64encode(data).decode()


def detect(rgb):
    with lock:
        found = (
            model("face")
            .detect(
                mp.Image(
                    image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)
                )
            )
            .face_landmarks
        )
    if len(found) > 1:
        raise ValueError("multiple_subjects")
    return np.array([[p.x, p.y, p.z] for p in found[0]]) if found else None


def box(mask):
    y, x = np.where(mask)
    if not len(y):
        raise ValueError("weak_scan")
    return np.array([x.min(), y.min(), x.max() + 1, y.max() + 1], dtype=int)


def parse(rgb):
    with lock:
        result = model("segment").segment(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
        )
        m = result.category_mask.numpy_view().squeeze().copy()
    head = ((m == 1) | (m == 3)).astype("uint8")
    n, labels, stats, _ = cv2.connectedComponentsWithStats(head)
    if n < 2:
        raise ValueError("weak_scan")
    area = stats[1:, 4]
    if np.count_nonzero(area > head.size * 0.05) > 1:
        raise ValueError("multiple_subjects")
    subject = labels == (1 + np.argmax(area))
    x, y, r, b = box(subject)
    if (r - x) < rgb.shape[1] * 0.11 or b - y < rgb.shape[0] * 0.24 or y < 1:
        raise ValueError("weak_scan")
    m[(head > 0) & ~subject] = 0
    return m, np.array([x, y, r, b])


def scale(x):
    return max(1, round(x))


def feather(mask, r):
    return cv2.GaussianBlur(mask.astype("float32"), (0, 0), max(0.7, r))[:, :, None]


def mix(a, b, alpha):
    return np.clip(a * (1 - alpha) + b * alpha, 0, 255).astype("uint8")


@lru_cache(maxsize=16)
def reference(style, angle):
    img = read((PUBLIC / f"styles/{style}-{angle}.webp").read_bytes())
    if style in LAYOUT:
        mask = studio_mask(img, style, angle)
        return img, mask, box(mask > 0)
    return img, *parse(img)
