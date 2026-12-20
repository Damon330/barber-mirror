from services.api.storage import *
from concurrent.futures import ThreadPoolExecutor

pool = ThreadPoolExecutor(max_workers=2)


def queue():
    from redis import Redis
    from rq import Queue

    return Queue("mirror", connection=Redis.from_url(REDIS))


def enqueue(id):
    if REDIS:
        queue().enqueue_call(
            "services.worker.run.process",
            args=(id,),
            job_id=id,
            timeout=1800,
            ttl=1800,
            result_ttl=0,
            failure_ttl=0,
        )
    else:
        pool.submit(process, id)


def valid(c, id, stamp):
    return c.scalar(
        sa.select(jobs.c.id)
        .select_from(jobs.join(sessions).join(devices))
        .where(
            jobs.c.id == id,
            jobs.c.state == "running",
            jobs.c.started == stamp,
            jobs.c.revision == sessions.c.revision,
            sessions.c.expires > now(),
            sessions.c.status == "active",
            devices.c.enabled == True,
        )
    )


def reserve():
    with engine.begin() as c:
        c.execute(shops.update().where(shops.c.id == SHOP).values(name=shops.c.name))
        used = c.scalar(
            sa.select(sa.func.count())
            .select_from(events)
            .where(
                events.c.shop == SHOP,
                events.c.kind == PROVIDER + "_request",
                events.c.at >= now() // 86400 * 86400,
            )
        )
        if used >= daily_budget():
            raise ValueError("daily_limit")
        event(c, PROVIDER + "_request")


def process(id):
    try:
        work_job(id)
    except Exception:
        with engine.begin() as c:
            c.execute(
                jobs.update()
                .where(jobs.c.id == id, jobs.c.state == "running")
                .values(state="failed", errors={"job": "worker_fault"})
            )


def work_job(id):
    with engine.begin() as c:
        if not c.execute(
            jobs.update()
            .where(
                jobs.c.id == id,
                jobs.c.state == "queued",
                jobs.c.sid.in_(sa.select(sessions.c.id).where(sessions.c.shop == SHOP)),
            )
            .values(state="running", started=time.time())
        ).rowcount:
            return
        j = get(c, jobs, id)
        s = get(c, sessions, j.sid)
        keys = {
            r.angle: r.key
            for r in c.execute(sa.select(captures).where(captures.c.sid == j.sid))
        }
        existing = dict(
            c.execute(
                sa.select(previews.c.angle, previews.c.key).where(previews.c.job == id)
            ).all()
        )
        style = next((x for x in catalogue if x["id"] == j.style), None)
        if j.kind != "photo" or not style or id != photo_job_id(s, style):
            c.execute(
                jobs.update()
                .where(jobs.c.id == id)
                .values(state="failed", errors={"job": "configuration_changed"})
            )
            return

    def cancelled():
        with engine.connect() as c:
            return not valid(c, id, j.started)

    errors = {}
    started = time.time()
    from .images import read, Demo, Local, Flux
    from .openai_photos import OpenAIPhotos

    work = angles
    use_openai = not s.demo and PROVIDER == "openai"
    originals = {a: storage.read(keys[a]) for a in angles} if use_openai else {}
    front = (
        storage.read(existing["front"]) if use_openai and "front" in existing else None
    )
    provider = (
        Demo()
        if s.demo
        else OpenAIPhotos(originals, front, reserve)
        if use_openai
        else Flux()
        if PROVIDER == "flux"
        else Local()
    )
    # Only user-requested retries can incur an additional paid edit.
    attempts = 2 if isinstance(provider, (Demo, Local)) else 1
    if use_openai:
        try:
            provider.validate_references(style, cancelled)
        except InterruptedError:
            return
        except ValueError as e:
            errors["job"] = str(e)
    for idx, angle in enumerate(work):
        if "job" in errors:
            break
        if angle in existing:
            continue
        for attempt in range(attempts):
            if cancelled():
                return
            try:
                if isinstance(provider, Flux):
                    reserve()
                src = read(
                    originals[angle] if use_openai else storage.read(keys[angle])
                )
                data = provider.edit(
                    src, style, angle, int(id[:7], 16) + attempt, cancelled
                )
                with engine.begin() as c:
                    if not c.execute(
                        jobs.update()
                        .where(
                            jobs.c.id == id,
                            jobs.c.state == "running",
                            jobs.c.started == j.started,
                        )
                        .values(progress=int((idx + 1) * 100 / len(work)))
                    ).rowcount:
                        return
                    if not valid(c, id, j.started):
                        return
                    key = uid()
                    c.execute(
                        previews.insert().values(
                            id=uid(),
                            sid=s.id,
                            job=id,
                            angle=angle,
                            key=key,
                            version=style["version"],
                        )
                    )
                    storage.put(key, data)
                    event(c, "angle", time.time() - started)
                if use_openai and angle == "front":
                    provider.front_preview = data
                break
            except InterruptedError:
                return
            except Exception as e:
                reason = (
                    str(e)
                    if isinstance(e, ValueError)
                    and str(e).isidentifier()
                    and len(str(e)) < 40
                    else "generation_failed"
                )
                if attempt + 1 < attempts and reason not in [
                    "daily_limit",
                    "weak_scan",
                    "need_front",
                    "multiple_subjects",
                    "missing_key",
                    "provider_rejected",
                    "hair_not_visible",
                ]:
                    time.sleep(0.3)
                    continue
                errors[angle] = reason
                if use_openai and (
                    angle == "front"
                    or reason
                    in {
                        "missing_key",
                        "invalid_key",
                        "model_access",
                        "quota_or_rate_limit",
                        "provider_rejected",
                        "daily_limit",
                        "provider_timeout",
                        "provider_connection",
                        "provider_unavailable",
                    }
                ):
                    errors["job"] = reason
                with engine.begin() as c:
                    c.execute(
                        jobs.update()
                        .where(jobs.c.id == id, jobs.c.started == j.started)
                        .values(errors=errors)
                    )
                break
        if "job" in errors:
            break
    with engine.begin() as c:
        if not valid(c, id, j.started):
            return
        state = "failed" if errors else "succeeded"
        c.execute(
            jobs.update()
            .where(
                jobs.c.id == id, jobs.c.state == "running", jobs.c.started == j.started
            )
            .values(state=state, finished=time.time(), progress=100, errors=errors)
        )
        event(c, j.kind + "_" + state, time.time() - started)
