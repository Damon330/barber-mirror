"""No external network or customer data. Exercise the actual local worker."""

import os, tempfile, time, json, statistics
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np

folder = tempfile.TemporaryDirectory()
os.environ.update(
    ENVIRONMENT="local",
    PRIVATE_DIR=folder.name,
    DATABASE_URL="sqlite:///" + folder.name + "/data.db",
    REDIS_URL="",
    IMAGE_PROVIDER="local",
    S3_BUCKET="",
    JOBS_PER_MINUTE="100",
)
from services.api.main import app, engine, angles, PUBLIC, seed, storage, catalogue
from fastapi.testclient import TestClient

seed()
client = TestClient(app)


def run():
    timer = time.perf_counter
    first = []
    full = []
    cached = []
    fail = 0
    for i in range(4):
        session = client.post(
            "/v1/sessions", json={"name": "Sample", "consent": True}
        ).json()
        h = {"Authorization": "Bearer " + session["token"]}
        path = "/v1/sessions/" + session["id"]
        try:
            for a in angles:
                data = (PUBLIC / f"styles/original-{a}.webp").read_bytes()
                client.post(
                    path + "/captures",
                    headers=h,
                    data={"angle": a},
                    files={"file": ("scan.webp", data, "image/webp")},
                ).raise_for_status()
            for s in catalogue[:3]:

                def generate():
                    return client.post(
                        path + "/previews", headers=h, json={"style": s["id"]}
                    ).json()

                t = timer()
                job = generate()
                seen = False
                while job["state"] in ["running", "queued"] and timer() - t < 60:
                    time.sleep(0.05)
                    job = client.get("/v1/jobs/" + job["id"], headers=h).json()
                    if job["results"] and not seen:
                        first.append(timer() - t)
                        seen = True
                if job["state"] != "succeeded":
                    fail += 1
                    print(job["errors"])
                    continue
                full.append(timer() - t)
                start = timer()
                assert generate()["id"] == job["id"]
                cached.append(timer() - start)
        finally:
            client.delete(path, headers=h)

    def metric(v):
        return dict(
            p50=round(float(np.percentile(v, 50)), 3),
            p95=round(float(np.percentile(v, 95)), 3),
        )

    result = {
        "unit": "seconds",
        "sample": "12 local jobs, one synthetic subject, 305px, CPU, in-process API",
        "failures": fail,
        "first": metric(first),
        "four": metric(full),
        "cache": metric(cached),
    }
    print(result)
    Path("tests/local-metrics.json").write_text(json.dumps(result, indent=2))


if __name__ == "__main__":
    try:
        run()
    finally:
        engine.dispose()
        folder.cleanup()
