"""Build the eight natural and protective hairstyles as one coloured mesh per cut."""

import bpy, random
from mathutils import Vector
from math import acos, atan2, pi, sin, cos, sqrt
from pathlib import Path

dest = Path(__file__).resolve().parents[1] / "apps/kiosk/public/styles"
tau = pi * 2
up = Vector((0, 1, 0))


def vert(p, light, alpha=1):
    x, y, z = p
    vertices.append((x, -1.12 * z, y))
    colors.append((light, light * 0.8, light * 0.69, alpha))


def stitch(start, count):
    for i in range(count):
        j = (i + 1) % count
        faces.append((start + i, start + j, start + count + j, start + count + i))


def tube(path, radius, twists=0, grooves=2, fuzz=0.009):
    # A transported frame keeps the braided ridges continuous around bends.
    n = 6 if lite else (12 if twists else 9)
    tangent = path[1] - path[0]
    normal = tangent.orthogonal().normalized()
    for i, p in enumerate(path):
        t = i / (len(path) - 1)
        tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = tangent.cross(normal).normalized()
        normal = side.cross(tangent)
        r = radius(t) if callable(radius) else radius
        if i in (0, len(path) - 1):
            r *= 0.14
        for k in range(n):
            a = tau * k / n
            wave = cos(grooves * a + tau * t * twists) if twists else 0
            distance = r * (1 + 0.16 * wave) + rng.uniform(-fuzz, fuzz)
            pos = p + max(0.001, distance) * (cos(a) * normal + sin(a) * side)
            vert(pos, rng.uniform(0.009, 0.028) + wave * 0.007)
        if i:
            stitch(len(vertices) - 2 * n, n)


def point(a, theta, d=0):
    return Vector(
        (
            (1 + d) * sin(theta) * sin(a),
            (1.26 + d) * cos(theta),
            (1 + d) * sin(theta) * cos(a),
        )
    )


def edge(a):
    return acos(
        (0.06 + 0.48 * min(1, max(0, cos(a)) * 1.42) - 0.49 * max(0, -cos(a)) ** 2)
        / 1.26
    )


def base():
    n, m = (90, 32) if lite else (156, 58)
    if style in ["full-afro", "frohawk"] and not lite:
        n, m = 208, 90
    for j in range(m + 1):
        v = j / m
        for i in range(n):
            a = tau * i / n
            front = max(0, cos(a))
            depth = 0.034
            limit = edge(a)
            alpha = min(1, 0.03 + v * 6 + front**6)
            tint = rng.uniform(0.005, 0.025)
            if style == "full-afro":
                limit += 0.47 * max(0, min(1, (0.8 - front) / 0.62))
                puff = min(1, (v * 4) ** 0.62)
                depth += puff * (
                    0.55 + 0.06 * sin(a * 8 + v * 8) ** 2 + rng.uniform(-0.04, 0.052)
                )
                alpha = 1
            elif style == "frohawk":
                ridge = max(0, 1 - (abs(sin(limit * (1 - v)) * sin(a)) / 0.75) ** 2)
                depth += ridge * min(1, v * 6) * (0.31 + rng.uniform(-0.055, 0.065))
                alpha *= min(1, ridge * 4 + 0.07)
            elif style == "high-top-locs":
                limit = min(limit, 1.36)
                depth += min(1, v * 4) * rng.uniform(0.08, 0.18)
            elif style == "two-strand-twists":
                depth += min(1, v * 4) * 0.09
            elif style == "bantu-knots":
                # Partings across the crown.
                t = (1 - v) * limit
                if min(abs(sin(4 * a + 3 * t)), abs(sin(4 * a - 3 * t))) < 0.082:
                    alpha *= 0.28
            elif style == "cornrows":
                depth = 0.018
                alpha *= 0.88
            p = point(a, (1 - v) * limit, depth)
            vert(p, tint, alpha)
        if j:
            stitch(len(vertices) - 2 * n, n)


def cornrows():
    # Rows arc across the head from the hairline down to the nape.
    for index in range(-4, 5):
        lane = index * 0.208
        steps = 48 if lite else 116
        pts = []
        for i in range(steps + 1):
            t = i / steps
            b = 0.5 + t * (pi + 0.42 - 0.5)
            x = lane * (0.77 + 0.21 * sin(t * pi) - 0.39 * t**3)
            rad = sqrt(1 - x * x)
            pts.append(Vector((x, 1.26 * rad * sin(b), rad * cos(b))) * 1.061)
        tube(pts, lambda t: 0.09 * (0.45 + 0.55 * sin(pi * t) ** 0.42), 19, 3, 0.003)


def lengths():
    boxes = style == "box-braids"
    locs = style == "high-top-locs"
    # Distribute sections over multiple concentric rings.
    for ring, (theta, count) in enumerate(
        [(0.27, 7), (0.60, 13), (0.89, 18), (1.11, 22), (1.38, 22)]
    ):
        for i in range(count):
            a = tau * (i + 0.5 + 0.2 * (ring % 2)) / count
            if theta > edge(a) - 0.015 or locs and ring == 4:
                continue
            if boxes and cos(a) > 0.72 and theta > 0.7:
                continue
            if boxes and abs(sin(a)) < 0.1 and cos(a) > 0:
                a += 0.12
            fall = rng.uniform(-0.085, 0.085)
            drift = rng.uniform(-0.13, 0.13)
            path = []
            steps = 18 if lite else 36
            for j in range(steps + 1):
                t = j / steps
                if locs:
                    angle = a + drift * t + 0.025 * sin(7 * t + i)
                    d = 0.09 + 0.39 * t
                    p = point(angle, theta + (0.34 - 0.24 * theta) * t, d)
                    p.y += (
                        0.17 * sin(t * pi)
                        - 0.08 * t * t
                        + fall * t
                        + max(0, theta - 0.8) * t * 0.6
                    )
                else:
                    direction = 1 if sin(a) > 0 else -1
                    sweep = max(0, 0.80 - abs(atan2(sin(a), cos(a)))) if boxes else 0
                    angle = a + drift * t + direction * sweep * min(1, t * 1.6)
                    target = 1.55 if boxes else min(edge(a) + 0.14, theta + 0.60)
                    u = min(1, t * 1.6) if boxes else t
                    d = 0.028 + (0.042 * (4 - ring) + 0.04 * sin(t * pi)) * min(
                        1, t * 5
                    )
                    p = point(angle, theta + (target - theta) * u, d)
                    if boxes:
                        p.y -= max(0, t - 0.625) * 2.10
                    else:
                        p.y += 0.13 * sin(pi * t)
                    p.y += t * fall
                path.append(p)
            if locs:
                tube(path, lambda t: 0.105 - 0.037 * t, 0, 2, 0.013)
            elif boxes:
                tube(path, lambda t: 0.064 - 0.012 * t, 16, 3, 0.002)
            else:
                tube(path, lambda t: 0.089 - 0.027 * t, 9, 2, 0.005)


def knots():
    for theta, count, phase in [(0, 1, 0), (0.78, 6, pi / 6), (1.22, 5, pi / 2)]:
        for k in range(count):
            a = phase + k * (pi / 4)
            if count == 6:
                a = phase + k * tau / 6
            root = point(a, theta, 0.04)
            normal = root.normalized()
            x = normal.orthogonal().normalized()
            z = x.cross(normal)
            steps = 36 if lite else 75
            path = []
            for j in range(steps + 1):
                t = j / steps
                u = t * tau * 3.4
                path.append(
                    root
                    + normal * (0.32 * t)
                    + (0.178 * (1 - t**2)) * (x * cos(u) + z * sin(u))
                )
            tube(path, 0.069, 12, 2, 0.004)


def bun():
    for i in range(28):
        a = i * tau / 28
        steps = 16 if lite else 28
        tube(
            [
                point(a + 0.23 * j / steps, edge(a) * (1 - 0.78 * j / steps), 0.054)
                for j in range(steps + 1)
            ],
            0.062,
        )
    for j in range(12):
        path = []
        steps = 32 if lite else 58
        for i in range(steps + 1):
            t = i / steps
            a = j * tau / 12 + t * 3.9
            r = 0.61 * sin(pi * t) ** 0.69
            path.append(Vector((r * sin(a), 1.12 + 0.91 * t, -0.23 + r * cos(a))))
        tube(path, 0.127, 12, 2, 0.007)


for style in [
    "cornrows",
    "high-top-locs",
    "full-afro",
    "box-braids",
    "two-strand-twists",
    "bantu-knots",
    "frohawk",
    "loc-bun",
]:
    for lite in [False, True]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        vertices, faces, colors = [], [], []
        rng = random.Random(style)
        base()
        # Identical placement of braids on both levels of detail.
        rng = random.Random(style + "-strands")
        if style == "cornrows":
            cornrows()
        if style in ["high-top-locs", "two-strand-twists", "box-braids"]:
            lengths()
        if style == "bantu-knots":
            knots()
        if style == "loc-bun":
            bun()
        mesh = bpy.data.meshes.new(style)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        color = mesh.color_attributes.new(
            name="Color", type="FLOAT_COLOR", domain="POINT"
        )
        for item, value in zip(color.data, colors):
            item.color = value
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new("Hair", mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.ops.export_scene.gltf(
            filepath=str(dest / (style + ("-lite" if lite else "") + ".glb")),
            export_format="GLB",
            export_vertex_color="ACTIVE",
            export_normals=True,
        )
