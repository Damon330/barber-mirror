import json
from pathlib import Path

rows = [
    (
        "Low Taper Fade",
        "low",
        20,
        "Curl definition with a subtle taper",
        "Keep the curls full. Blend the temples and nape down low, following the natural line.",
    ),
    (
        "360 Waves",
        "low",
        6,
        "Close, brushed waves",
        "Cut with the grain around the crown. Taper edges lightly and keep the wave pattern intact. Waves need training.",
    ),
    (
        "Flat Top",
        "high",
        50,
        "A sharp, level silhouette",
        "Pick out the top, cut a level plane and square the corners. Blend high on both sides.",
    ),
    (
        "Mid Taper Fade",
        "mid",
        15,
        "Balanced temples",
        "Blend at mid temple and taper the nape.",
    ),
    (
        "High Taper Fade",
        "high",
        20,
        "Defined upper taper",
        "Start the taper at the upper temples and preserve crown weight.",
    ),
    (
        "Low Skin Fade",
        "low",
        10,
        "Bare lower edge",
        "Take the baseline to skin beneath the occipital bone and blend softly.",
    ),
    (
        "Mid Skin Fade",
        "mid",
        10,
        "Clean sides",
        "Set a mid-height skin guideline and graduate into the top.",
    ),
    (
        "High Skin Fade",
        "high",
        10,
        "High contrast",
        "Take the sides to skin and blend just below the ridge.",
    ),
    (
        "Buzz Cut",
        "none",
        3,
        "Uniform close crop",
        "Confirm a guard and clip evenly in multiple directions.",
    ),
    (
        "Burst Fade",
        "mid",
        25,
        "Curved ear contour",
        "Blend a semicircle around each ear with length at the back.",
    ),
    (
        "Short Afro",
        "none",
        35,
        "Rounded volume",
        "Pick out evenly and shear a rounded shape with a natural edge.",
    ),
    (
        "Sponge Twists",
        "low",
        35,
        "Defined coils",
        "Keep length on top, taper the edges and finish with a twist sponge.",
    ),
    (
        "Temple Fade",
        "low",
        15,
        "Subtle corners",
        "Taper only at the temples and follow the natural hairline.",
    ),
    (
        "Drop Fade",
        "mid",
        15,
        "Lower at the back",
        "Drop the blend behind each ear under the crown.",
    ),
    (
        "Crew Cut",
        "mid",
        20,
        "Textured front",
        "Graduate into a slightly longer front and taper the sides.",
    ),
]
# These are consultation guides, not measured or guaranteed lengths.
collection = [
    (
        "Cornrows",
        "low",
        80,
        "Straight-back braids with clean parts",
        "Agree the number of rows. Part from hairline to nape and braid straight back with light, even tension. Leave the edges relaxed.",
    ),
    (
        "High Top Locs",
        "high",
        100,
        "Short, upright locs with tapered sides",
        "Check the existing loc pattern. Preserve the crown and tips, separate the roots gently and blend high around the ears. New locs need time to mature.",
    ),
    (
        "Full Afro",
        "none",
        120,
        "A full, rounded natural silhouette",
        "Detangle and lift in sections. Shape the dry hair into an even round silhouette, retaining volume around the sides and back. Allow for shrinkage.",
    ),
    (
        "Box Braids",
        "none",
        180,
        "Individual braids with a centre part",
        "Agree length and whether to use added hair. Make balanced box sections, braid to the jawline and keep the hairline comfortable.",
    ),
    (
        "Two-Strand Twists",
        "low",
        70,
        "Defined rope twists and a soft taper",
        "Section the crown evenly. Twist pairs of strands from root to tip, coil the ends and softly taper the nape. Check the dry length.",
    ),
    (
        "Bantu Knots",
        "none",
        100,
        "Sculpted knots with geometric parts",
        "Lay out even triangular sections. Twist each section and wrap it around its base. Secure the ends without pulling at the roots.",
    ),
    (
        "Frohawk",
        "burst",
        60,
        "A ridge of coils with a burst fade",
        "Keep a continuous ridge of curls from forehead to nape. Blend a curved burst above each ear and define the tips.",
    ),
    (
        "Loc Bun",
        "low",
        250,
        "Mature locs gathered at the crown",
        "Check that the locs reach the crown comfortably. Gather loosely, wrap into a high bun and secure without tension. Lightly taper only the loose edges.",
    ),
]
rows[3:3] = collection
styles = []
for i, (name, fade, mm, desc, guide) in enumerate(rows):
    id = name.lower().replace(" ", "-")
    refs = (
        {a: f"/styles/{id}-{a}.webp" for a in ("front", "left", "right", "back")}
        if i < 3 + len(collection)
        else {}
    )
    styles.append(
        dict(
            id=id,
            name=name,
            description=desc,
            fade=fade,
            minimum=mm,
            instructions=guide,
            textures=["coily", "curly"]
            if refs or name in ["Short Afro", "Sponge Twists"]
            else ["all"],
            tags=[fade, name.split()[-1]],
            family={
                "cornrows": "Braids",
                "box-braids": "Braids",
                "high-top-locs": "Locs",
                "loc-bun": "Locs",
                "full-afro": "Afros",
                "frohawk": "Afros",
                "bantu-knots": "Twists & knots",
                "two-strand-twists": "Twists & knots",
            }.get(id, "Cuts"),
            pilot_only=3 <= i < 3 + len(collection),
            refs=refs,
            thumbnail=refs.get("right"),
            glb=f"/styles/{id}.glb" if refs else None,
            material="strand-v1" if refs else None,
            license="synthetic-review" if refs else "missing",
            version="1",
            active=bool(refs),
        )
    )
Path("assets/styles/catalogue.json").write_text(json.dumps(styles, indent=2))
