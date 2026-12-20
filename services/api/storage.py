from .data import *
from typing import Protocol


class ObjectStorage(Protocol):
    def put(self, key: str, data: bytes): ...
    def read(self, key: str) -> bytes: ...
    def remove(self, key: str): ...


class PrivateFiles:
    def put(self, key, data):
        (PRIVATE / "objects").mkdir(exist_ok=True)
        (PRIVATE / "objects" / key).write_bytes(cipher.encrypt(data))

    def read(self, key):
        return cipher.decrypt((PRIVATE / "objects" / key).read_bytes())

    def remove(self, key):
        (PRIVATE / "objects" / key).unlink(missing_ok=True)


class S3:
    def __init__(self):
        import boto3

        self.client = boto3.client("s3", endpoint_url=os.getenv("S3_ENDPOINT") or None)

    def put(self, key, data):
        self.client.put_object(Bucket=BUCKET, Key=key, Body=cipher.encrypt(data))

    def read(self, key):
        return cipher.decrypt(
            self.client.get_object(Bucket=BUCKET, Key=key)["Body"].read()
        )

    def remove(self, key):
        self.client.delete_object(Bucket=BUCKET, Key=key)


storage: ObjectStorage = S3() if BUCKET else PrivateFiles()


def signed(sid, key):
    expiry = now() + 300
    return f"/v1/media/{sid}/{key}?expires={expiry}&sig=" + sign(
        f"{sid}:{key}:{expiry}"
    )


def invalidate(c, sid):
    if REDIS:
        from services.worker.run import queue

        q = queue()
        for job_id in c.scalars(
            sa.select(jobs.c.id).where(jobs.c.sid == sid, jobs.c.state == "queued")
        ):
            try:
                q.remove(job_id)
                obj = q.fetch_job(job_id)
                if obj and obj.get_status() == "queued":
                    obj.delete()
            except Exception:
                # A queue outage must never prevent deletion. Payloads have
                # opaque job IDs only and expire, with no media or credentials.
                pass
    for t in [previews, heads]:
        for key in c.scalars(sa.select(t.c.key).where(t.c.sid == sid)):
            storage.remove(key)
    c.execute(jobs.delete().where(jobs.c.sid == sid))
    c.execute(selections.delete().where(selections.c.sid == sid))


def purge(sid):
    with engine.begin() as c:
        c.execute(
            sessions.update().where(sessions.c.id == sid).values(status="deleting")
        )
    with engine.begin() as c:
        c.execute(sa.select(sessions).where(sessions.c.id == sid).with_for_update())
        invalidate(c, sid)
        for key in c.scalars(sa.select(captures.c.key).where(captures.c.sid == sid)):
            storage.remove(key)
        c.execute(sessions.delete().where(sessions.c.id == sid))


def clean():
    with engine.connect() as c:
        expired = c.scalars(
            sa.select(sessions.c.id).where(
                sa.or_(sessions.c.expires <= now(), sessions.c.status == "deleting")
            )
        ).all()
    for sid in expired:
        purge(sid)
    with engine.begin() as c:
        c.execute(
            jobs.update()
            .where(
                jobs.c.state.in_(["queued", "running"]),
                jobs.c.started < time.time() - 1800,
            )
            .values(state="failed", errors={"job": "timeout"})
        )
