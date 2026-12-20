"""Build and verify the local distribution from source and static assets."""

import subprocess
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from tempfile import TemporaryDirectory
import sys

ROOT = Path(__file__).resolve().parents[1]
WEB = Path("apps/kiosk/out")
required = {
    "apps/kiosk/out/index.html",
    "apps/kiosk/out/mirror/index.html",
    "apps/kiosk/out/lookbook/taper-before.webp",
    "apps/kiosk/public/models/face.task",
    "apps/kiosk/out/wasm/vision_wasm_internal.wasm",
    "services/api/main.py",
    "scripts/openai_server.py",
    "README.md",
    "start.ps1",
    "services/worker/openai_photos.py",
}
private = {
    ".private",
    ".env",
    "node_modules",
    ".checks",
    ".venv",
    ".git",
    "test-results",
    "playwright-report",
    ".next",
    "__pycache__",
    "release",
}
smoke = """
import runpy
context=runpy.run_path("tests/test_api.py")
globals().update(context)
assert "AI try-on for African hair" in client.get("/").text
assert client.get("/mirror/").status_code==200
for style in ["taper","cornrows","locs"]:
    for state in ["before","after"]:
        assert client.get(f"/lookbook/{style}-{state}.webp").headers["content-type"]=="image/webp"
catalog=client.get("/v1/styles").json()
assert len(catalog["styles"])==11
assert not any("glb" in s for s in catalog["styles"])
assert not any(key.endswith("/head") for key in app.openapi()["paths"])
path,auth=create(demo=True)
upload_set(path,auth)
job=client.post(path+"/previews",headers=auth,json={"style":"full-afro"}).json()
result=wait_for(job["id"],auth)
assert len(result["results"])==4
assert all(client.get(url).status_code==200 for url in result["results"].values())
assert client.delete(path,headers=auth).is_success
print("Packaged four-view Full Afro demo and cleanup passed")
"""


def main():
    files = [
        Path(p)
        for p in subprocess.check_output(
            ["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=ROOT
        )
        .decode()
        .split(chr(0))
        if p
    ]
    files.extend(p.relative_to(ROOT) for p in (ROOT / WEB).rglob("*") if p.is_file())
    allow = {
        "apps",
        "assets",
        "infra",
        "packages",
        "services",
        "scripts",
        "tests",
        "README.md",
        "BUILD_STATUS.md",
        "AGENTS.md",
        "start.ps1",
        ".env.example",
        ".dockerignore",
        ".gitignore",
        "requirements.txt",
        "compose.yaml",
    }
    files = [p for p in files if p.parts[0] in allow]
    for p in files:
        if (
            private.intersection(p.parts)
            or (p.name.startswith(".env") and p.name != ".env.example")
            or p.suffix in (".log", ".db", ".pem", ".key", ".sqlite")
            or (ROOT / p).is_symlink()
        ):
            raise ValueError("Unexpected private file " + str(p))
        if p.is_relative_to(WEB) and p.suffix == ".glb":
            raise ValueError("Rebuild the photo export first")
    target = ROOT / "release/Barber-Mirror.zip"
    target.parent.mkdir(exist_ok=True)
    z = target.with_suffix(".pending.zip")
    with ZipFile(z, "w", ZIP_DEFLATED, compresslevel=5) as out:
        for path in files:
            out.write(ROOT / path, path.as_posix())
    with ZipFile(z) as archive:
        assert not archive.testzip()
        assert required <= set(archive.namelist())
        with TemporaryDirectory() as folder:
            archive.extractall(folder)
            subprocess.run([sys.executable, "-c", smoke], cwd=folder, check=True)
    z.replace(target)
    print(len(files), "files", round(target.stat().st_size / 1048576, 2), "MB")


if __name__ == "__main__":
    main()
