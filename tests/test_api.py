import os, tempfile

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    PRIVATE_DIR=tmp.name,
    DATABASE_URL="sqlite:///" + tmp.name + "/test.db",
    ENVIRONMENT="local",
    REDIS_URL="",
    IMAGE_PROVIDER="local",
    S3_BUCKET="",
    STAFF_SECRET="mirror-local",
)
from fastapi.testclient import TestClient
from services.api.main import *

seed()
client = TestClient(app)


def create(**kw):
    r = client.post("/v1/sessions", json={"name": "Ada", "consent": True, **kw})
    assert r.status_code == 200, r.text
    s = r.json()
    return "/v1/sessions/" + s["id"], {"Authorization": "Bearer " + s["token"]}


def test_start():
    assert (
        client.post("/v1/sessions", json={"name": "A", "consent": False}).status_code
        == 422
    )
    assert len(client.get("/v1/styles").json()["styles"]) == 11
    path, h = create()
    with engine.connect() as c:
        assert get(c, sessions, path.split("/")[-1]).name != "Ada"


import atexit

atexit.register(engine.dispose)


def upload_set(path, h):
    return [
        client.post(path + "/captures", headers=h, data={"angle": a}).json()
        for a in angles
    ]


def test_captures():
    path, h = create(demo=True)
    other, wrong = create()
    assert (
        client.post(other + "/captures", headers=h, data={"angle": "front"}).status_code
        == 403
    )
    assert (
        client.post(
            other + "/captures",
            headers=wrong,
            data={"angle": "front"},
            files={"file": ("x.jpg", b"junk", "image/jpeg")},
        ).status_code
        == 422
    )
    shots = upload_set(path, h)
    assert [s["angle"] for s in shots] == angles
    assert client.get(shots[0]["url"]).status_code == 200
    client.post(path + "/captures", headers=h, data={"angle": "front"})
    assert client.get(shots[0]["url"]).status_code == 404
    assert client.get(shots[1]["url"]).status_code == 200
    assert len(client.get(path + "/captures", headers=h).json()) == 4
    assert client.delete(path, headers=h).status_code == 200
    assert client.get(shots[1]["url"]).status_code == 403
    with engine.begin() as c:
        c.execute(
            sessions.update()
            .where(sessions.c.id == other.split("/")[-1])
            .values(expires=now() - 1)
        )
    assert client.get(other + "/captures", headers=wrong).status_code == 401
    clean()


def wait_for(id, h):
    for _ in range(300):
        data = client.get("/v1/jobs/" + id, headers=h).json()
        if data["state"] not in ["queued", "running"]:
            return data
        time.sleep(0.1)
    raise TimeoutError()


def test_queue():
    path, h = create(demo=True)
    upload_set(path, h)

    def job():
        return client.post(
            path + "/previews", headers=h, json={"style": "flat-top"}
        ).json()["id"]

    id = job()
    assert job() == id
    other, h2 = create()
    assert client.get("/v1/jobs/" + id, headers=h2).status_code == 403
    data = wait_for(id, h)
    assert len(data["results"]) == 4, data
    assert job() == id
    client.post(path + "/captures", headers=h, data={"angle": "left"})
    assert client.get("/v1/jobs/" + id, headers=h).status_code == 403
    assert job() != id
    client.delete(path, headers=h)


def test_local():
    from services.worker.images import Local, reference, parse, read

    for angle in angles:
        src, m, _ = reference("original", angle)
        out = read(Local().edit(src, catalogue[0], angle, 1, lambda: False))
        assert (src[m == 3] == out[m == 3]).all()
        assert (src != out).any()


def test_head():
    from services.worker.fit import FittedHead, reference

    raw, quality = FittedHead().fit({a: reference("original", a)[0] for a in angles})
    mesh = json.loads(raw)
    assert len(mesh["positions"]) == mesh["n"] * mesh["m"] * 3
    assert quality["approximate"]


def test_cancel_retry(monkeypatch):
    import services.api.main as main
    from services.worker.run import process

    path, h = create(demo=True)
    upload_set(path, h)
    monkeypatch.setattr(main, "enqueue", lambda id: None)

    def job():
        return client.post(
            path + "/previews", headers=h, json={"style": "360-waves"}
        ).json()

    id = job()["id"]
    assert client.delete("/v1/jobs/" + id, headers=h).status_code == 200
    process(id)
    assert wait_for(id, h)["state"] == "cancelled"
    assert job()["id"] == id
    from services.worker.images import Demo

    old = Demo.edit
    calls = []

    def interrupted(self, *args):
        calls.append(1)
        if len(calls) <= 2:
            raise TimeoutError()
        return old(self, *args)

    monkeypatch.setattr(Demo, "edit", interrupted)
    process(id)
    assert wait_for(id, h)["state"] == "failed"
    assert len(calls) == 5
    assert job()["id"] == id
    process(id)
    assert wait_for(id, h)["state"] == "succeeded"
    assert len(calls) == 6
    assert (
        client.post(
            path + "/selection", headers=h, json={"style": "360-waves"}
        ).status_code
        == 200
    )
    client.delete(path, headers=h)


def test_staff():
    assert client.get("/v1/admin").status_code == 403
    auth = {"X-Staff": "mirror-local"}
    dash = client.get("/v1/admin", headers=auth).json()
    assert "devices" in dash and "token" not in str(dash)
    assert (
        client.post("/v1/admin", headers=auth, json=dash["settings"]).status_code == 200
    )
    device = client.post(
        "/v1/admin/devices", headers=auth, json={"name": "Sample"}
    ).json()
    headers = {"X-Device": device["token"]}
    body = {"name": "Sample", "consent": True}
    s = client.post("/v1/sessions", headers=headers, json=body).json()
    assert (
        client.get(
            "/v1/sessions/" + s["id"] + "/captures",
            headers={"Authorization": "Bearer " + s["token"]},
        ).status_code
        == 401
    )
    assert (
        client.delete("/v1/admin/devices/" + device["id"], headers=auth).status_code
        == 200
    )
    assert client.post("/v1/sessions", headers=headers, json=body).status_code == 403


def test_provider_contract(monkeypatch):
    from services.worker.images import Flux, reference, encode
    import httpx

    src, m, _ = reference("original", "front")
    edited = reference("low-taper-fade", "front")[0]
    monkeypatch.setenv("BFL_API_KEY", "test")

    def send(self, req, *args, **kwargs):
        if req.method == "POST":
            assert "input_image_6" in json.loads(req.content)
            return httpx.Response(
                200, json={"polling_url": "https://api.bfl.ai/status"}, request=req
            )
        if req.url.host == "api.bfl.ai":
            return httpx.Response(
                200,
                json={
                    "status": "Ready",
                    "result": {"sample": "https://example.test/image"},
                },
                request=req,
            )
        assert "x-key" not in req.headers
        return httpx.Response(200, content=encode(edited), request=req)

    monkeypatch.setattr(httpx.Client, "send", send)
    assert (
        Flux()
        .edit(src, catalogue[0], "front", 123, lambda: False)
        .startswith(b"\x89PNG")
    )


def test_bad_scans_and_incomplete_jobs():
    from services.worker.vision import encode

    path, h = create()
    assert client.post(path + "/head", headers=h).status_code in (404, 405)
    assert (
        client.post(
            path + "/previews", headers=h, json={"style": "flat-top"}
        ).status_code
        == 409
    )
    assert (
        client.post(path + "/captures", headers=h, data={"angle": "turn1"}).status_code
        == 422
    )
    assert (
        client.post(
            path + "/previews", headers=h, json={"style": "undefined"}
        ).status_code
        == 422
    )
    for size in [16, 512]:
        blank = encode(np.zeros((size, size, 3), dtype="uint8"))
        assert (
            client.post(
                path + "/captures",
                headers=h,
                data={"angle": "front"},
                files={"file": ("a.png", blank, "image/png")},
            ).status_code
            == 422
        )
    assert (
        client.post(
            path + "/captures",
            headers=h,
            data={"angle": "back"},
            files={"file": ("a.jpg", b"0" * (10485760 + 1), "image/jpeg")},
        ).status_code
        == 413
    )
    client.delete(path, headers=h)


def test_expired_or_changed_signature():
    path, h = create(demo=True)
    shot = upload_set(path, h)[0]
    assert client.get(shot["url"] + "bad").status_code == 403
    with engine.connect() as c:
        row = get(c, captures, shot["id"])
        expired = now() - 5
        signature = sign(f"{row.sid}:{row.key}:{expired}")
        assert (
            client.get(
                f"/v1/media/{row.sid}/{row.key}?expires={expired}&sig={signature}"
            ).status_code
            == 403
        )
    client.delete(path, headers=h)


def test_no_external_calls_in_demo():
    path, h = create(demo=True)
    upload_set(path, h)
    job = client.post(path + "/previews", headers=h, json={"style": "flat-top"}).json()
    res = wait_for(job["id"], h)
    assert res["state"] == "succeeded", res
    url = res["results"]["front"]
    assert client.get(url).headers["cache-control"] == "private, no-store"
    client.delete(path, headers=h)
    assert client.get(url).status_code == 403


def test_african_styles():
    from services.worker.images import Local, Demo, reference, read

    expected = {
        "cornrows",
        "high-top-locs",
        "full-afro",
        "box-braids",
        "two-strand-twists",
        "bantu-knots",
        "frohawk",
        "loc-bun",
    }
    new = [s for s in active() if s.get("pilot_only")]
    assert {s["id"] for s in new} == expected
    for style in new:
        for lod in ["", "-lite"]:
            assert (
                (PUBLIC / "styles" / (style["id"] + lod + ".glb"))
                .read_bytes()
                .startswith(b"glTF")
            )
        for angle in angles:
            src, m, _ = reference("original", angle)
            sample = read(Demo().edit(src, style, angle, 1, lambda: False))
            assert sample.shape == src.shape
            out = read(Local().edit(src, style, angle, 1, lambda: False))
            assert np.array_equal(out[m >= 2], src[m >= 2])
            assert (src != out).any()


def test_openai_four_photos(monkeypatch):
    import services.api.main as main
    import services.api.data as db
    import services.worker.run as worker
    import httpx, base64, io
    from PIL import Image
    from services.worker.vision import encode, read, b64

    for module in (db, main, worker):
        monkeypatch.setattr(module, "PROVIDER", "openai")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    path, h = create()

    def post(style="full-afro", provider="openai"):
        return client.post(
            path + "/previews", headers=h, json={"style": style, "provider": provider}
        )

    assert not client.get("/v1/styles").json()["configured"]
    assert post().status_code == 503
    assert post(provider="flux").status_code == 409
    monkeypatch.setenv("OPENAI_API_KEY", "fixture")
    monkeypatch.setenv("DAILY_OPENAI_REQUESTS", "10")
    originals = []
    for a in angles:
        raw = (PUBLIC / f"styles/original-{a}.webp").read_bytes()
        shot = client.post(
            path + "/captures",
            headers=h,
            data={"angle": a},
            files={"file": ("sample.webp", raw, "image/webp")},
        ).json()
        originals.append(read(client.get(shot["url"]).content))

    def decode(x):
        return base64.b64decode(x["image_url"].split(",")[1])

    calls = []
    masks = []

    def send(self, req):
        assert str(req.url) == "https://api.openai.com/v1/images/edits"
        assert req.headers["Authorization"] == "Bearer fixture"
        data = json.loads(req.content)
        assert not data["store"] and "Ada" not in data["prompt"]
        images = data["images"]
        calls.append(len(images))
        if len(calls) == 5:
            return httpx.Response(401)
        if len(calls) == 7:
            return httpx.Response(429)
        src = read(decode(images[0]))
        mask = np.array(Image.open(io.BytesIO(decode(data["mask"]))))[:, :, 3]
        masks.append(mask)
        assert src.shape[:2] == mask.shape and mask.min() == 0 and mask.max() == 255
        if len(calls) <= 4:
            assert np.array_equal(src, originals[len(calls) - 1])
        changed = np.clip(src.astype(int) + 11, 0, 255).astype("uint8")
        return httpx.Response(200, json={"data": [{"b64_json": b64(encode(changed))}]})

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", send)
    job = post().json()
    result = wait_for(job["id"], h)
    assert result["state"] == "succeeded", result
    assert calls == [8, 9, 9, 9]
    assert post().json()["id"] == job["id"] and len(calls) == 4
    for a, src, mask in zip(angles, originals, masks):
        image = read(client.get(result["results"][a]).content)
        assert np.array_equal(image[mask == 255], src[mask == 255])
        assert not np.array_equal(image, src)
    failure = wait_for(post("flat-top").json()["id"], h)
    assert failure["errors"]["job"] == "invalid_key"
    assert not failure["results"] and len(calls) == 5
    partial = wait_for(post("box-braids").json()["id"], h)
    assert list(partial["results"]) == ["front"] and len(calls) == 7
    retry = wait_for(post("box-braids").json()["id"], h)
    assert retry["state"] == "succeeded" and calls[5:] == [8, 9, 9, 9, 9]
    front = (PUBLIC / "styles/original-front.webp").read_bytes()
    client.post(
        path + "/captures",
        headers=h,
        data={"angle": "back"},
        files={"file": ("bad.webp", front, "image/webp")},
    )
    invalid = wait_for(post().json()["id"], h)
    assert invalid["errors"]["job"] == "retake_back_need_back" and len(calls) == 10
    wrong = (PUBLIC / "styles/original-right.webp").read_bytes()
    client.post(
        path + "/captures",
        headers=h,
        data={"angle": "left"},
        files={"file": ("wrong.webp", wrong, "image/webp")},
    )
    invalid = wait_for(post().json()["id"], h)
    assert invalid["errors"]["job"] == "retake_left_check_angle" and len(calls) == 10
    client.delete(path, headers=h)


def test_face_protected_even_if_hair_mask_is_wrong(monkeypatch):
    from services.worker import openai_photos as editor
    from services.worker.vision import reference

    src, labels, bounds = reference("original", "front")
    incorrect = labels.copy()
    incorrect[incorrect == 3] = 1
    monkeypatch.setattr(editor, "parse", lambda src: (incorrect, bounds))
    editable, mask, points, _ = editor.edit_region(src, {"id": "full-afro"}, "front")
    h, w = src.shape[:2]
    for n in (1, 33, 263, 61, 291, 152):
        x, y = np.rint(points[n, :2] * [w, h]).astype(int)
        assert mask[y, x, 3] == 255 and not editable[y, x]
    assert editable.any()
