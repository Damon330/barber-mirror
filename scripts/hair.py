"""Blender headless authoring. Local coordinates x, -z, y for glTF export."""

import bpy, math, random
from pathlib import Path
from math import sin, cos, pi, sqrt

ROOT = Path(__file__).resolve().parents[1]
for style in ["low-taper-fade", "flat-top", "360-waves"]:
    rng = random.Random(style)
    for lod, N, R in [("", 144, 56), ("-lite", 72, 26)]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        verts = []
        faces = []
        colors = []
        for j in range(R + 1):
            v = j / R
            for i in range(N):
                a = 2 * pi * i / N
                front = max(0, cos(a))
                edge = 0.055 + 0.46 * min(1, front * 1.39) - 0.51 * max(0, -cos(a)) ** 2
                if style == "flat-top":
                    edge += 0.07 * (1 - front)
                if style == "360-waves":
                    edge -= 0.025
                edge += 0.009 * rng.random()
                y = edge + (1.25 - edge) * v
                rad = sqrt(max(0, 1 - (y / 1.26) ** 2))
                fuzz = rng.uniform(-0.012, 0.026) * min(1, v * 6)
                if style == "flat-top":
                    rad = rad + (1 - rad) * min(0.99, v * 2.1)
                    rad *= 1 - 0.994 * max(0, v - 0.85) / 0.15
                    y = edge + (1.64 - edge) * min(1, v / 0.84) + fuzz
                elif style == "low-taper-fade":
                    rad += 0.134 * sin(v * pi) + fuzz
                    y += 0.23 * v + fuzz
                else:
                    wave = cos(82 * v + sin(6 * a) + a * 2) + rng.uniform(-0.3, 0.3)
                    rad += 0.007 * wave * min(1, v * 10)
                    y += 0.025 * v
                rad += 0.035
                if j == R:
                    rad = 0.001
                verts.append((rad * sin(a), -1.12 * rad * cos(a), y))
                tint = (
                    rng.uniform(0.006, 0.035)
                    if style != "360-waves"
                    else 0.017 + 0.008 * wave
                )
                alpha = min(1, 0.03 + v * 4 + front**5 * 0.96)
                colors.append((tint, tint * 0.77, tint * 0.61, alpha))
                if j > 0:
                    lo = (j - 1) * N
                    faces.append(
                        (lo + i, lo + (i + 1) % N, lo + N + (i + 1) % N, lo + N + i)
                    )
        mesh = bpy.data.meshes.new(style)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        color = mesh.color_attributes.new(
            name="Color", type="FLOAT_COLOR", domain="POINT"
        )
        for item, v in zip(color.data, colors):
            item.color = v
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new("Hair", mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.ops.export_scene.gltf(
            filepath=str(ROOT / "apps/kiosk/public/styles" / (style + lod + ".glb")),
            export_format="GLB",
            export_vertex_color="ACTIVE",
            export_normals=True,
        )
