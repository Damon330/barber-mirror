import asyncio, contextlib, mimetypes, secrets
from fastapi import FastAPI, Header, HTTPException, Request, Depends
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from typing import Literal
from .data import *


@contextlib.asynccontextmanager
async def lifespan(app):
    seed()
    task = asyncio.create_task(reaper())
    yield
    task.cancel()


async def reaper():
    while True:
        try:
            await asyncio.to_thread(clean)
        except Exception:
            print("Cleanup failed. Retrying in 60 seconds.")
        await asyncio.sleep(60)


app = FastAPI(
    title="Barber Mirror", lifespan=lifespan, docs_url=None if LIVE else "/docs"
)


def check(ok, code=403, msg="Access denied"):
    if not ok:
        raise HTTPException(code, msg)


@app.exception_handler(422)
async def bad_input(req, exc):
    return JSONResponse({"detail": "Invalid input"}, 422)


from fastapi.exceptions import RequestValidationError

app.add_exception_handler(RequestValidationError, bad_input)


@app.middleware("http")
async def secure(req: Request, call_next):
    if req.url.path.startswith("/v1/"):
        if req.method == "POST" and not allowed("post", 180):
            return JSONResponse({"detail": "Shop rate limit reached"}, 429)
        if (
            req.headers.get("content-length", "0").isdigit()
            and int(req.headers.get("content-length", "0")) > 12582912
        ):
            return JSONResponse({"detail": "File too large"}, 413)
    response = await call_next(req)
    if req.url.path.startswith("/v1/"):
        response.headers["Cache-Control"] = "private, no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


def shop():
    with engine.connect() as c:
        return get(c, shops, SHOP)


def active():
    disabled = shop().settings["disabled"]
    return [s for s in catalogue if s["active"] and s["id"] not in disabled]


def device(x_device: str = Header(default="")):
    with engine.connect() as c:
        d = (
            c.execute(
                sa.select(devices).where(
                    devices.c.shop == SHOP,
                    devices.c.enabled == True,
                    devices.c.token == sign(x_device or ("" if LIVE else "local")),
                )
            )
            .mappings()
            .first()
        )
        check(d, 403, "Register this device with staff first")
        return d


def owner(authorization: str = Header(default=""), d=Depends(device)):
    check(authorization.startswith("Bearer "))
    with engine.connect() as c:
        s = (
            c.execute(
                sa.select(sessions).where(
                    sessions.c.token == sign(authorization[7:] + "|" + PROVIDER),
                    sessions.c.shop == SHOP,
                    sessions.c.device == d.id,
                    sessions.c.expires > now(),
                    sessions.c.status != "deleting",
                )
            )
            .mappings()
            .first()
        )
        check(s, 401, "Session expired or unavailable")
        return s


def scoped(sid: str, s=Depends(owner)):
    check(s.id == sid)
    return s


@app.get("/v1/styles")
def listing():
    sh = shop()
    return dict(
        styles=[
            {k: v for k, v in style.items() if k not in ("glb", "refs", "prompt")}
            for style in active()
        ],
        brand=sh.name,
        retention=sh.settings["retention"],
        provider=PROVIDER,
        configured=configured(),
        demo=not LIVE,
    )


class Start(BaseModel):
    name: str = Field(min_length=1, max_length=36)
    consent: Literal[True]
    demo: bool = False


class SessionOut(BaseModel):
    id: str
    token: str
    expires: int


@app.post("/v1/sessions")
def start(body: Start, d=Depends(device)) -> SessionOut:
    check(body.name.strip() and not (body.demo and LIVE), 422, "Invalid session")
    settings = shop().settings
    token = secrets.token_urlsafe(32)
    id = uid()
    expires = now() + settings["retention"] * 3600
    with engine.begin() as c:
        c.execute(sa.select(shops).where(shops.c.id == SHOP).with_for_update())
        count = c.scalar(
            sa.select(sa.func.count())
            .select_from(sessions)
            .where(sessions.c.shop == SHOP, sessions.c.expires > now())
        )
        check(count < settings["limit"], 429, "Shop session limit reached")
        c.execute(
            sessions.insert().values(
                id=id,
                token=sign(token + "|" + PROVIDER),
                name=cipher.encrypt(body.name.strip().encode()).decode(),
                device=d.id,
                consent=now(),
                expires=expires,
                revision=0,
                demo=body.demo,
                status="active",
                shop=SHOP,
            )
        )
        event(c, "sessions")
    return SessionOut(id=id, token=token, expires=expires)


@app.get("/v1/health")
def health():
    return {"ok": True}


from .storage import *
from .capture import validate
from fastapi import Form, File, UploadFile, Response
from datetime import datetime

Angle = Literal["front", "left", "right", "back"]


class Shot(BaseModel):
    id: str
    angle: str
    revision: int
    url: str
    quality: float


@app.post("/v1/sessions/{sid}/captures")
def upload(
    angle: Angle = Form(),
    file: UploadFile | None = File(None),
    yaw: float | None = Form(None, ge=-180, le=180),
    confidence: float | None = Form(None, ge=0, le=1),
    s=Depends(scoped),
) -> Shot:
    if s.demo:
        check(angle in angles, 422)
        raw = (PUBLIC / f"styles/original-{angle}.webp").read_bytes()
    else:
        check(
            file and file.content_type in ("image/jpeg", "image/webp", "image/png"),
            415,
            "Upload a JPEG, PNG or WebP",
        )
        raw = file.file.read(10 * 1024 * 1024 + 1)
        check(len(raw) <= 10 * 1024 * 1024, 413, "Maximum upload is 10 MB")
    try:
        data, info = validate(raw)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    info.update(timestamp=now(), yaw=yaw, confidence=confidence)
    id, key = uid(), uid()
    with engine.begin() as c:
        rev = c.scalar(
            sessions.update()
            .where(sessions.c.id == s.id, sessions.c.status == "active")
            .values(revision=sessions.c.revision + 1)
            .returning(sessions.c.revision)
        )
        check(rev, 409, "Start a new session")
        old = c.scalar(
            captures.delete()
            .where(captures.c.sid == s.id, captures.c.angle == angle)
            .returning(captures.c.key)
        )
        invalidate(c, s.id)
        c.execute(
            captures.insert().values(
                id=id, key=key, angle=angle, revision=rev, sid=s.id, info=info
            )
        )
        storage.put(key, data)
    if old:
        storage.remove(old)
    return Shot(
        id=id, angle=angle, url=signed(s.id, key), quality=info["quality"], revision=rev
    )


@app.get("/v1/media/{sid}/{key}")
def media(sid: str, key: str, expires: int, sig: str):
    check(
        expires >= now() and secrets.compare_digest(sign(f"{sid}:{key}:{expires}"), sig)
    )
    with engine.connect() as c:
        s = get(c, sessions, sid)
        check(
            s
            and s.shop == SHOP
            and s.expires > now()
            and s.status != "deleting"
            and get(c, devices, s.device).enabled
        )
        for table_, mime in [
            (captures, "image/jpeg"),
            (previews, "image/png"),
        ]:
            if c.scalar(
                sa.select(table_.c.id).where(table_.c.sid == sid, table_.c.key == key)
            ):
                return Response(storage.read(key), media_type=mime)
    raise HTTPException(404, "Media unavailable")


@app.get("/v1/sessions/{sid}/captures")
def list_shots(s=Depends(scoped)) -> list[Shot]:
    with engine.connect() as c:
        return [
            Shot(
                id=r.id,
                angle=r.angle,
                revision=r.revision,
                quality=r.info["quality"],
                url=signed(s.id, r.key),
            )
            for r in c.execute(
                sa.select(captures).where(
                    captures.c.sid == s.id, captures.c.angle.in_(angles)
                )
            )
        ]


@app.delete("/v1/sessions/{sid}")
def end(s=Depends(scoped)):
    purge(s.id)
    return {"deleted": True}


from services.worker.run import enqueue


class JobRequest(BaseModel):
    style: str
    provider: Literal["openai", "flux", "local"] | None = None


class JobStatus(BaseModel):
    id: str
    state: Literal["queued", "running", "succeeded", "failed", "cancelled"]
    progress: int
    errors: dict[str, str]
    results: dict[str, str]


def represent(c, j):
    urls = {
        r.angle: signed(j.sid, r.key)
        for r in c.execute(sa.select(previews).where(previews.c.job == j.id))
    }
    return JobStatus(
        id=j.id, state=j.state, progress=j.progress, errors=j.errors, results=urls
    )


def schedule(s, style):
    chosen = next((x for x in active() if x["id"] == style), None)
    check(chosen, 422, "Style unavailable")
    kind = "photo"
    with engine.begin() as c:
        check(
            c.scalar(
                sa.select(sessions.c.revision)
                .where(sessions.c.id == s.id, sessions.c.status == "active")
                .with_for_update()
            )
            == s.revision,
            409,
            "Photos changed. Retry.",
        )
        check(
            set(angles)
            <= set(
                c.scalars(sa.select(captures.c.angle).where(captures.c.sid == s.id))
            ),
            409,
            "Complete all four angles",
        )
        id = photo_job_id(s, chosen)
        old = get(c, jobs, id)
        if old and old.state not in ["failed", "cancelled"]:
            return represent(c, old)
        check(
            allowed("jobs", int(os.getenv("JOBS_PER_MINUTE", "30"))),
            429,
            "Preview limit reached",
        )
        if old:
            c.execute(
                jobs.update()
                .where(jobs.c.id == id)
                .values(state="queued", errors={}, progress=0, started=time.time())
            )
        else:
            c.execute(
                jobs.insert().values(
                    id=id,
                    sid=s.id,
                    style=style,
                    kind=kind,
                    revision=s.revision,
                    state="queued",
                    progress=0,
                    errors={},
                    started=time.time(),
                )
            )
        out = represent(c, get(c, jobs, id))
    try:
        enqueue(id)
    except Exception:
        with engine.begin() as c:
            c.execute(jobs.update().where(jobs.c.id == id).values(state="failed"))
        raise HTTPException(503, "Queue unavailable")
    return out


@app.post("/v1/sessions/{sid}/previews")
def preview(body: JobRequest, s=Depends(scoped)) -> JobStatus:
    if not s.demo and PROVIDER != "local":
        check(
            body.provider == PROVIDER,
            409,
            "Photo provider changed. Restart the consultation and review consent.",
        )
        check(
            configured(),
            503,
            "Photo editing is not configured. Ask staff to connect the image service.",
        )
    return schedule(s, body.style)


@app.get("/v1/jobs/{id}")
def status(id: str, s=Depends(owner)) -> JobStatus:
    with engine.connect() as c:
        j = get(c, jobs, id)
        check(j and j.sid == s.id and j.kind == "photo")
        return represent(c, j)


@app.delete("/v1/jobs/{id}")
def cancel(id: str, s=Depends(owner)):
    with engine.begin() as c:
        check(
            c.execute(
                jobs.update()
                .where(
                    jobs.c.id == id,
                    jobs.c.sid == s.id,
                    jobs.c.state.in_(["queued", "running"]),
                )
                .values(state="cancelled")
            ).rowcount,
            409,
            "Job already stopped",
        )
    return {"cancelled": True}


from collections import Counter
import numpy as np
from fastapi.middleware.cors import CORSMiddleware
from threading import Lock
from services.worker.run import queue

if os.getenv("WEB_ORIGIN"):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[os.environ["WEB_ORIGIN"]],
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Authorization", "X-Device", "X-Staff", "Content-Type"],
    )
limits = Counter()
mutex = Lock()


def allowed(kind, limit):
    minute = now() // 60
    key = f"{SHOP}:{kind}:{minute}"
    if REDIS:
        r = queue().connection
        n = r.incr(key)
        if n == 1:
            r.expire(key, 62)
    else:
        with mutex:
            for old in list(limits):
                if not old.endswith(":" + str(minute)):
                    del limits[old]
            limits[key] += 1
            n = limits[key]
    return n <= limit


class Choice(JobRequest):
    override: bool = False


class Flag(JobRequest):
    angle: Angle


@app.post("/v1/sessions/{sid}/selection")
def selection(body: Choice, s=Depends(scoped)):
    style = next((st for st in active() if st["id"] == body.style), None)
    check(style, 409, "Style unavailable")
    with engine.begin() as c:
        check(
            c.scalar(
                sa.select(jobs.c.id).where(
                    jobs.c.sid == s.id,
                    jobs.c.style == body.style,
                    jobs.c.state == "succeeded",
                    jobs.c.revision == s.revision,
                )
            ),
            409,
            "Generate all four previews first",
        )
        if c.execute(
            sessions.update()
            .where(
                sessions.c.id == s.id,
                sessions.c.status == "active",
                sessions.c.revision == s.revision,
            )
            .values(status="confirmed")
        ).rowcount:
            c.execute(
                selections.insert().values(
                    id=uid(),
                    sid=s.id,
                    style=body.style,
                    confirmed=now(),
                    override=body.override,
                )
            )
            event(c, "confirmed")
        else:
            check(
                c.scalar(sa.select(selections.c.style).where(selections.c.sid == s.id))
                == body.style,
                409,
            )
    return style


@app.post("/v1/sessions/{sid}/flag")
def flag(body: Flag, s=Depends(scoped)):
    check(body.style in [st["id"] for st in catalogue], 422)
    with engine.begin() as c:
        event(c, "flag_" + body.style + "_" + body.angle)
    return {"flagged": True}


@app.get("/v1/ready")
def ready():
    with engine.connect() as c:
        c.execute(sa.text("SELECT 1"))
    if REDIS:
        queue().connection.ping()
    return {"ok": True, "queue": "rq" if REDIS else "local"}


def staff(x_staff: str = Header(default="")):
    if not STAFF or not secrets.compare_digest(x_staff.encode(), STAFF.encode()):
        check(allowed("login", 8), 429, "Wait a minute before retrying")
        check(False, 403, "Invalid staff passphrase")


class Settings(BaseModel):
    name: str = Field(min_length=1, max_length=48)
    retention: int = Field(ge=1, le=24)
    limit: int = Field(ge=1, le=200)
    disabled: list[str]
    plan: Literal["Pilot", "Basic", "Pro", "Multi-device"]


@app.get("/v1/admin", dependencies=[Depends(staff)])
def dashboard():
    sh = shop()
    with engine.connect() as c:
        rows = c.execute(
            sa.select(events).where(
                events.c.shop == SHOP, events.c.at >= now() - 30 * 86400
            )
        ).all()
        counts = Counter(r.kind for r in rows)
        durations = [r.duration for r in rows if r.kind == "photo_succeeded"]
        stats = {
            k: counts[k]
            for k in [
                "sessions",
                "confirmed",
                "photo_succeeded",
                "photo_failed",
            ]
        }
        stats.update(
            flags=sum(v for k, v in counts.items() if k.startswith("flag_")),
            p50=round(float(np.percentile(durations, 50)), 2) if durations else None,
            p95=round(float(np.percentile(durations, 95)), 2) if durations else None,
            queued=c.scalar(
                sa.select(sa.func.count())
                .select_from(jobs.join(sessions))
                .where(jobs.c.state == "queued", sessions.c.shop == SHOP)
            ),
        )
        stats["image_requests"] = counts[PROVIDER + "_request"]
        stats["daily_remaining"] = max(
            0,
            daily_budget()
            - sum(
                1
                for r in rows
                if r.kind == PROVIDER + "_request" and r.at >= now() // 86400 * 86400
            ),
        )
        successful = counts["photo_succeeded"]
        stats["failure_percent"] = round(
            counts["photo_failed"] * 100 / max(1, successful + counts["photo_failed"]),
            1,
        )
        return dict(
            provider=PROVIDER,
            configured=configured(),
            model=OPENAI_MODEL if PROVIDER == "openai" else None,
            billing=os.getenv("BILLING_PORTAL_URL", ""),
            settings=dict(name=sh.name, **sh.settings),
            stats=stats,
            devices=[
                dict(id=r.id, name=r.name, enabled=r.enabled)
                for r in c.execute(sa.select(devices).where(devices.c.shop == SHOP))
            ],
            styles=[dict(id=x["id"], name=x["name"]) for x in catalogue if x["active"]],
        )


@app.post("/v1/admin", dependencies=[Depends(staff)])
def settings(body: Settings):
    check(
        body.name.strip()
        and any(x["active"] and x["id"] not in body.disabled for x in catalogue),
        422,
        "Keep a brand name and at least one style",
    )
    with engine.begin() as c:
        c.execute(
            shops.update()
            .where(shops.c.id == SHOP)
            .values(name=body.name.strip(), settings=body.model_dump(exclude={"name"}))
        )
    return {"updated": True}


class Register(BaseModel):
    name: str = Field(min_length=1, max_length=48)


@app.post("/v1/admin/devices", dependencies=[Depends(staff)])
def register(body: Register):
    token = secrets.token_urlsafe(32)
    id = uid()
    with engine.begin() as c:
        c.execute(
            devices.insert().values(
                id=id, shop=SHOP, token=sign(token), enabled=True, name=body.name
            )
        )
    return {"token": token, "id": id}


@app.delete("/v1/admin/devices/{id}", dependencies=[Depends(staff)])
def revoke(id: str):
    check(id != "local", 409, "Local browser is for development")
    with engine.begin() as c:
        check(
            c.execute(
                devices.update()
                .where(devices.c.id == id, devices.c.shop == SHOP)
                .values(enabled=False)
            ).rowcount
        )
        ids = c.scalars(sa.select(sessions.c.id).where(sessions.c.device == id)).all()
    for sid in ids:
        purge(sid)
    return {"revoked": True}


if (ROOT / "apps/kiosk/out").exists():
    # Windows can supply an empty .webp mapping in the system registry.
    mimetypes.add_type("image/webp", ".webp")
    app.mount("/", StaticFiles(directory=ROOT / "apps/kiosk/out", html=True))
