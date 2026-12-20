import hashlib, hmac, json, os, secrets, time
from pathlib import Path
from dotenv import load_dotenv
import sqlalchemy as sa
from cryptography.fernet import Fernet

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
PUBLIC = ROOT / "apps/kiosk/public"
PRIVATE = Path(os.getenv("PRIVATE_DIR") or ROOT / ".private")
PRIVATE.mkdir(exist_ok=True, parents=True)
LIVE = os.getenv("ENVIRONMENT", "local") == "production"
REDIS = os.getenv("REDIS_URL")
DB = os.getenv("DATABASE_URL") or (f"sqlite:///{PRIVATE}/mirror.db")
PROVIDER = os.getenv("IMAGE_PROVIDER", "openai")
OPENAI_MODEL = os.getenv("OPENAI_IMAGE_MODEL", "gpt-image-2.6-sunburst")
OPENAI_QUALITY = os.getenv("OPENAI_IMAGE_QUALITY", "high")
if OPENAI_QUALITY not in {"high", "xhigh", "max", "medium", "low", "auto"}:
    raise RuntimeError("Invalid OPENAI_IMAGE_QUALITY")


def configured():
    if PROVIDER == "local":
        return True
    return bool(
        os.getenv(
            "OPENAI_API_KEY" if PROVIDER == "openai" else "BFL_API_KEY", ""
        ).strip()
    )


def daily_budget():
    setting = "DAILY_OPENAI_REQUESTS" if PROVIDER == "openai" else "DAILY_FLUX_REQUESTS"
    return int(os.getenv(setting, "40"))


def photo_job_id(s, style):
    version = os.getenv("MODEL_VERSION", "photo-1")
    model = [OPENAI_MODEL, OPENAI_QUALITY] if PROVIDER == "openai" else []
    return sign(
        json.dumps(
            [
                s.id,
                s.revision,
                "photo",
                style["id"],
                style["version"],
                PROVIDER,
                model,
                version,
                s.demo,
            ]
        )
    )[:32]


STAFF = os.getenv("STAFF_SECRET", "" if LIVE else "mirror-local")
SHOP = os.getenv("SHOP_ID", "studio")
BUCKET = os.getenv("S3_BUCKET")
if LIVE and not (
    REDIS
    and DB.startswith("postgresql")
    and len(STAFF) >= 16
    and os.getenv("DATA_KEY")
    and PROVIDER in ("openai", "flux")
    and configured()
    and os.getenv("ASSETS_APPROVED") == "yes"
):
    raise RuntimeError("Missing production configuration or asset approval")
if PROVIDER not in ("local", "flux", "openai"):
    raise RuntimeError("Unknown provider")
key = PRIVATE / "key"
if not os.getenv("DATA_KEY") and not key.exists():
    key.write_bytes(Fernet.generate_key())
SECRET = os.getenv("DATA_KEY", "").encode() or key.read_bytes()
cipher = Fernet(SECRET)
engine = sa.create_engine(DB, pool_pre_ping=True)
if DB.startswith("sqlite"):

    @sa.event.listens_for(engine, "connect")
    def configure(c, _):
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("PRAGMA busy_timeout=10000")
        c.execute("PRAGMA journal_mode=WAL")


meta = sa.MetaData()


def col(name, t=sa.String, **kw):
    return sa.Column(name, t, **kw)


def fk(name, to):
    return sa.Column(
        name,
        sa.String,
        sa.ForeignKey(to + ".id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


def table(name, *cols):
    return sa.Table(name, meta, col("id", primary_key=True), *cols)


shops = table("shops", col("name"), col("settings", sa.JSON))
devices = table(
    "devices",
    fk("shop", "shops"),
    col("token"),
    col("name"),
    col("enabled", sa.Boolean),
)
sessions = table(
    "sessions",
    fk("shop", "shops"),
    fk("device", "devices"),
    col("name"),
    col("token"),
    col("consent", sa.BigInteger),
    col("expires", sa.BigInteger),
    col("revision", sa.Integer),
    col("demo", sa.Boolean),
    col("status"),
)


def personal(name, *cols):
    return table(name, fk("sid", "sessions"), *cols)


captures = personal(
    "captures",
    col("angle"),
    col("revision", sa.Integer),
    col("key"),
    col("info", sa.JSON),
    sa.UniqueConstraint("sid", "angle"),
)
styles = table("styles", col("data", sa.JSON))
jobs = personal(
    "jobs",
    col("kind"),
    col("style"),
    col("revision", sa.Integer),
    col("state"),
    col("progress", sa.Integer),
    col("errors", sa.JSON),
    col("started", sa.Float),
    col("finished", sa.Float),
)
previews = personal(
    "previews", fk("job", "jobs"), col("angle"), col("key"), col("version")
)
heads = personal("head_models", fk("job", "jobs"), col("key"), col("quality", sa.JSON))
selections = personal(
    "selections",
    fk("style", "styles"),
    col("confirmed", sa.BigInteger),
    col("override", sa.Boolean),
    sa.UniqueConstraint("sid"),
)
events = table(
    "events",
    fk("shop", "shops"),
    col("kind"),
    col("duration", sa.Float),
    col("cost", sa.Float),
    col("at", sa.BigInteger),
)
catalogue = json.loads((ROOT / "assets/styles/catalogue.json").read_text())
if LIVE and os.getenv("COLLECTION_APPROVED") != "yes":
    catalogue = [style for style in catalogue if not style.get("pilot_only")]
angles = ["front", "left", "right", "back"]


def now():
    return int(time.time())


def uid():
    return secrets.token_hex(16)


def sign(value):
    return hmac.new(SECRET, value.encode(), hashlib.sha256).hexdigest()


def get(c, t, id):
    return c.execute(sa.select(t).where(t.c.id == id)).mappings().first()


def event(c, kind, duration=0, cost=0):
    c.execute(
        events.insert().values(
            id=uid(), shop=SHOP, kind=kind, duration=duration, cost=cost, at=now()
        )
    )


def seed():
    meta.create_all(engine)
    with engine.begin() as c:
        if not get(c, shops, SHOP):
            c.execute(
                shops.insert().values(
                    id=SHOP,
                    name="The Barber Mirror",
                    settings=dict(retention=24, limit=20, disabled=[], plan="Pilot"),
                )
            )
        if not LIVE and not get(c, devices, "local"):
            c.execute(
                devices.insert().values(
                    id="local",
                    shop=SHOP,
                    name="Local browser",
                    enabled=True,
                    token=sign("local"),
                )
            )
        for s in catalogue:
            if not get(c, styles, s["id"]):
                c.execute(styles.insert().values(id=s["id"], data=s))


if __name__ == "__main__":
    seed()
