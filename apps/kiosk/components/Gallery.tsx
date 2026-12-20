import { useEffect, useState, useRef } from "react";
import {
  Heart,
  LayoutGrid,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Flag,
  Check,
  Sparkles,
} from "lucide-react";
import {
  api,
  Session,
  Catalog,
  Shot,
  angles,
  Angle,
  root,
  wrap,
  pages,
  base,
} from "./api";
type Job = {
  id: string;
  state: string;
  progress: number;
  results: Record<string, string>;
  errors: Record<string, string>;
};
function problem(reason?: string) {
  if (!reason) return "";
  const messages: Record<string, string> = {
    invalid_key: "Ask staff to check the API key.",
    quota_or_rate_limit:
      "The service limit was reached. Ask staff or try later.",
    model_access: "Ask staff to check the image model settings.",
    provider_timeout: "The image service timed out.",
    provider_connection: "Check the mirror’s internet connection.",
    daily_limit: "The shop’s daily preview limit has been reached.",
    check_angle:
      "Follow the turn direction and check that the photo is unmirrored.",
    framing: "Use an uncropped portrait or landscape photo.",
    need_front: "Face the camera for the front photo.",
    need_back: "Face away from the camera for the back photo.",
    hair_not_visible: "Keep the entire hairline and crown visible.",
    multiple_subjects: "Keep only one person in the frame.",
    weak_scan: "Centre the whole head and leave space above it.",
    pose_shift: "The generated angle changed too much to show safely.",
    unchanged: "The hairstyle did not change enough.",
    provider_rejected: "The image service declined this request.",
  };
  const retake = reason.match(/^retake_(front|left|right|back)_(.*)$/);
  if (retake)
    return (
      "Retake the " +
      retake[1] +
      " photo. " +
      (messages[retake[2]] || "Check the framing.")
    );
  return messages[reason] || "The edit could not be completed.";
}
const pending = (j?: Job) => !!j && ["queued", "running"].includes(j.state);
function useJob(s: Session, style: string, config: Catalog) {
  const [jobs, save] = useState<Record<string, Job>>({});
  const [errors, report] = useState<Record<string, string>>({});
  const inFlight = useRef(new Set<string>());
  const automatic = s.demo || config.provider === "local";
  const job: Job | undefined = pages
    ? {
        id: "",
        state: "succeeded",
        progress: 100,
        errors: {},
        results: Object.fromEntries(
          angles.map((a) => [a, "/styles/" + style + "-" + a + ".webp"]),
        ),
      }
    : jobs[style];
  const update = (id: string, data: Job) =>
    save((prev) => ({ ...prev, [id]: data }));
  const warn = (id: string, message = "") =>
    report((prev) => ({ ...prev, [id]: message }));
  async function generate() {
    if (inFlight.current.has(style) || pending(job)) return;
    inFlight.current.add(style);
    warn(style);
    update(style, {
      id: "",
      state: "queued",
      results: job?.results || {},
      errors: {},
      progress: 0,
    });
    try {
      update(
        style,
        await api<Job>("previews", s, { style, provider: config.provider }),
      );
    } catch (e) {
      warn(style, (e as Error).message);
      update(style, {
        id: "",
        state: "failed",
        results: job?.results || {},
        errors: {},
        progress: 0,
      });
    } finally {
      inFlight.current.delete(style);
    }
  }
  useEffect(() => {
    if (automatic && !job) void generate();
  }, [automatic, style, job]);
  useEffect(() => {
    if (!job?.id) return;
    let active = true,
      timer = 0;
    async function poll(id: string) {
      try {
        const data = await api<Job>("jobs/" + id, s);
        if (active) {
          warn(style);
          update(style, data);
        }
      } catch {
        if (active) {
          warn(style, "Connection interrupted. Checking again…");
          timer = window.setTimeout(() => poll(id), 4000);
        }
      }
    }
    const expires = Math.min(
      ...Object.values(job.results).map(
        (url) =>
          Number(new URL(url, location.origin).searchParams.get("expires")) ||
          Infinity,
      ),
    );
    const delay = Math.max(
      0,
      Math.min(150000, expires * 1000 - Date.now() - 30000),
    );
    timer = window.setTimeout(() => poll(job.id), pending(job) ? 900 : delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [s, job, style]);
  async function cancel() {
    if (!job?.id) return;
    await api("jobs/" + job.id, s, undefined, "DELETE").catch(() =>
      warn(style, "Could not cancel. Check connection."),
    );
    const latest = await api<Job>("jobs/" + job.id, s).catch(() => null);
    if (latest) update(style, latest);
  }
  return { job, cancel, generate, error: errors[style], automatic };
}
type Props = {
  initialStyle?: string;
  session: Session;
  shots: Shot[];
  config: Catalog;
  end: () => void;
  edit: (a: Angle) => void;
};
export default function Gallery({
  session,
  shots,
  config,
  end,
  edit,
  initialStyle,
}: Props) {
  const [styles] = useState(config.styles);
  const [index, select] = useState(() =>
      Math.max(
        0,
        styles.findIndex((st) => st.id === initialStyle),
      ),
    ),
    [angle, set] = useState<Angle>("front"),
    [before, compare] = useState(false);
  const [allViews, grid] = useState(false),
    [favs, like] = useState<string[]>([]);
  const [review, show] = useState(false),
    [confirmed, done] = useState(false),
    [notice, tell] = useState("");
  const [originals, refresh] = useState(shots),
    [length, mm] = useState(""),
    [texture, kind] = useState(""),
    [override, allow] = useState(false);
  const [sending, wait] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const touchToggle = useRef(-Infinity);
  function photoToggle(action: () => void) {
    return {
      onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === "touch") {
          touchToggle.current = performance.now();
          action();
        }
      },
      onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
        if (event.detail === 0 || performance.now() - touchToggle.current > 500)
          action();
      },
    };
  }
  const browser = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [family, filter] = useState("All");
  useEffect(() => {
    if (pages && review) window.scrollTo({ top: 0, behavior: "instant" });
    const tray = strip.current;
    const item = tray?.children[index] as HTMLElement | undefined;
    if (tray && item)
      tray.scrollTo({
        left: item.offsetLeft - (tray.clientWidth - item.clientWidth) / 2,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }, [index, review]);
  const style = styles[index],
    favorite = favs.includes(style.id);
  const photos = useJob(session, style.id, config),
    j = photos.job;
  const count = Object.keys(j?.results || {}).length;
  const result = j?.results[angle];
  const ready = allViews ? count === 4 : !!result;
  const showingBefore = before || !ready;
  const imageFor = (a: Angle) =>
    root +
    (showingBefore ? originals.find((s) => s.angle === a)?.url : j?.results[a]);
  const label = session.demo
    ? "Demo preview"
    : config.provider === "local"
      ? "Local overlay"
      : "AI preview";
  const failure = j?.errors.job || Object.values(j?.errors || {})[0];
  const issue =
    !session.demo &&
    ((length !== "" && +length < style.minimum) ||
      (texture &&
        !style.textures.includes(texture) &&
        !style.textures.includes("all")));
  useEffect(() => {
    if (pages) return;
    const load = () =>
      api<Shot[]>("captures", session)
        .then(refresh)
        .catch(() => {});
    load();
    const timer = setInterval(load, 180000);
    return () => clearInterval(timer);
  }, [session]);
  function pick(i: number) {
    select(wrap(i, styles.length));
    compare(false);
    tell("");
    allow(false);
  }
  async function confirm() {
    wait(true);
    try {
      await api("selection", session, { style: style.id, override });
      done(true);
      tell("");
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const instructions = (
    <>
      <p>{style.instructions}</p>
      <p>
        Suggested length · {style.minimum} mm or more
        <br />
        Best for {style.textures.join(" or ")} hair
      </p>
    </>
  );
  if (review)
    return (
      <section className="work">
        <div className="grid4">
          {angles.map((a) => (
            <figure key={a}>
              <img src={root + photos.job?.results[a]} alt={a} />
              <span>{a}</span>
            </figure>
          ))}
        </div>
        <div className="side">
          <div className="eyebrow">
            {confirmed ? "Cut confirmed" : "Barber reference"} · {session.name}
          </div>
          <h2 aria-live="polite">{style.name}</h2>
          {instructions}
          <p>Preview only. Confirm the finish and length with your barber.</p>
          {notice && <p role="alert">{notice}</p>}
          {pages ? (
            <>
              <button className="gold primary" onClick={end}>
                Finish demo
              </button>
              <button onClick={() => show(false)}>
                <ArrowLeft /> Back to styles
              </button>
            </>
          ) : confirmed ? (
            <button className="gold" onClick={end}>
              Finish and delete
            </button>
          ) : (
            <>
              <button
                className="gold primary"
                disabled={sending}
                onClick={confirm}
              >
                Confirm cut <Check />
              </button>
              <button onClick={() => show(false)}>
                <ArrowLeft />
                Back to styles
              </button>
            </>
          )}
        </div>
      </section>
    );
  return (
    <section className="work gallery">
      <div className="preview">
        <div className="photoToolbar">
          <span>
            {showingBefore
              ? allViews
                ? "Original photos"
                : "Original photo"
              : label}
          </span>
          <button className="outlined" {...photoToggle(() => grid(!allViews))}>
            <LayoutGrid />
            {allViews ? "Single view" : "All four"}
          </button>
        </div>
        <div
          className="stage"
          onTouchStart={(e) => {
            const touch = e.touches[0];
            start.current =
              e.touches.length === 1
                ? { x: touch.clientX, y: touch.clientY }
                : null;
          }}
          onTouchCancel={() => {
            start.current = null;
          }}
          onTouchEnd={(e) => {
            const origin = start.current;
            start.current = null;
            if (!origin || allViews) return;
            const dx = e.changedTouches[0].clientX - origin.x;
            const dy = e.changedTouches[0].clientY - origin.y;
            if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.25)
              pick(index - Math.sign(dx));
          }}
        >
          {allViews ? (
            <div className="grid4">
              {angles.map((a) => (
                <button
                  className="photoTile"
                  key={a}
                  aria-label={"Enlarge " + a}
                  onPointerUp={(e) => {
                    if (e.pointerType === "touch") {
                      set(a);
                      grid(false);
                    }
                  }}
                  onClick={() => {
                    set(a);
                    grid(false);
                  }}
                >
                  <img src={imageFor(a)} alt="" />
                  <span>{a}</span>
                </button>
              ))}
            </div>
          ) : (
            <img
              src={imageFor(angle)}
              alt={showingBefore ? "Before" : style.name + " " + angle}
            />
          )}
        </div>
        <div className="tabs photoTabs">
          {angles.map((a) => (
            <button
              key={a}
              aria-label={a}
              onPointerUp={(e) => {
                if (e.pointerType === "touch") {
                  set(a);
                  grid(false);
                }
              }}
              aria-pressed={!allViews && a === angle}
              className={!allViews && a === angle ? "selected" : ""}
              onClick={() => {
                set(a);
                grid(false);
              }}
            >
              <img
                src={
                  root +
                  ((!before && j?.results[a]) ||
                    originals.find((s) => s.angle === a)?.url)
                }
                alt=""
              />
              {a}
              {j?.errors[a]
                ? " !"
                : count > 0 && count < 4 && j?.results[a]
                  ? " ✓"
                  : ""}
            </button>
          ))}
        </div>
        <div className="photoToolbar">
          <p className="note">
            {session.demo
              ? "Synthetic demo photos"
              : photos.automatic
                ? "Experimental local hair overlay"
                : allViews && count > 0 && count < 4
                  ? "Tap an angle to see a finished preview."
                  : count > 0
                    ? "AI illustration · Results may vary"
                    : "Front, both sides and back"}
          </p>
          {ready && (
            <button
              className="outlined"
              aria-pressed={before}
              {...photoToggle(() => compare(!before))}
            >
              {before ? "Show after" : "Show before"}
            </button>
          )}
        </div>
      </div>
      <div className="side">
        <div className="row justify-between">
          <button
            className="outlined browse"
            aria-label={"Browse all (" + styles.length + ")"}
            onClick={() => {
              filter("All");
              browser.current?.showModal();
            }}
          >
            <LayoutGrid /> <span>Browse all ({styles.length})</span>
          </button>
          <small>
            {index + 1} / {styles.length}
          </small>
          <dialog
            ref={browser}
            className="styleLibrary"
            aria-label="Browse styles"
          >
            <button
              className="close round"
              aria-label="Close styles"
              onClick={() => browser.current?.close()}
            >
              <X />
            </button>
            <h2>Browse styles</h2>
            <div className="families">
              {[
                "All",
                ...new Set(styles.map((s) => s.family)),
                "Favourites",
              ].map((f) => (
                <button
                  key={f}
                  aria-pressed={family === f}
                  onClick={() => filter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            {family === "Favourites" && !favs.length && (
              <p>Tap the heart on a style to save it here.</p>
            )}
            <div className="styleGrid">
              {styles.map(
                (s, i) =>
                  (family === "All" ||
                    s.family === family ||
                    (family === "Favourites" && favs.includes(s.id))) && (
                    <button
                      key={s.id}
                      aria-pressed={i === index}
                      onClick={() => {
                        pick(i);
                        browser.current?.close();
                      }}
                    >
                      <img src={base + s.thumbnail} alt="" />
                      <span>{s.name}</span>
                    </button>
                  ),
              )}
            </div>
          </dialog>
          <button
            className="round"
            aria-label="Favourite"
            aria-pressed={favorite}
            onClick={() =>
              like(
                favorite
                  ? favs.filter((f) => f !== style.id)
                  : [...favs, style.id],
              )
            }
          >
            <Heart fill={favorite ? "#d4af37" : "none"} />
          </button>
        </div>
        <div className="row title">
          <button
            className="round"
            aria-label="Previous style"
            onClick={() => pick(index - 1)}
          >
            <ChevronLeft />
          </button>
          <h2 aria-live="polite">{style.name}</h2>
          <button
            className="round"
            aria-label="Next style"
            onClick={() => pick(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="strip" ref={strip}>
          {styles.map((s, i) => (
            <button
              key={s.id}
              aria-label={s.name}
              aria-pressed={i === index}
              onClick={() => pick(i)}
            >
              <img src={base + s.thumbnail} alt="" />
              {favs.includes(s.id) && <Heart fill="#d4af37" />}
            </button>
          ))}
        </div>
        <p>
          {style.description} · {style.minimum} mm+ ·{" "}
          {style.textures.join(" / ")}
        </p>
        {!session.demo && (
          <details>
            <summary>Check length and texture</summary>
            <div className="row">
              <input
                aria-label="Current length mm"
                type="number"
                min="0"
                value={length}
                onChange={(e) => {
                  mm(e.target.value);
                  allow(false);
                }}
                placeholder="Length in mm"
              />
              <select
                aria-label="Texture"
                value={texture}
                onChange={(e) => {
                  kind(e.target.value);
                  allow(false);
                }}
              >
                <option value="">Texture</option>
                {["straight", "wavy", "curly", "coily"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            {issue && (
              <label>
                <input
                  type="checkbox"
                  checked={override}
                  onChange={(e) => allow(e.target.checked)}
                />{" "}
                Growth or a different texture may be needed. Barber approves
                this variation.
              </label>
            )}
          </details>
        )}
        {!pages && (
          <div className="row justify-between">
            <button disabled={pending(j)} onClick={() => edit(angle)}>
              <RotateCcw />
              Retake {angle}
            </button>
            <button
              disabled={!result || allViews || before}
              onClick={() =>
                api("flag", session, { style: style.id, angle })
                  .then(() => tell("Thanks. Preview flagged."))
                  .catch(() => tell("Flag could not be saved."))
              }
            >
              <Flag />
              Flag preview
            </button>
          </div>
        )}{" "}
        {notice && <p role="status">{notice}</p>}
        {photos.error && <p role="alert">{photos.error}</p>}
        {j?.state === "succeeded" ? (
          <button
            disabled={Boolean(issue && !override)}
            className="primary gold"
            onClick={() => {
              tell("");
              compare(false);
              show(true);
            }}
          >
            Choose this cut <ArrowRight />
          </button>
        ) : pending(j) || (!j && photos.automatic) ? (
          <div className="photoToolbar">
            <div role="status">
              <p>
                {photos.automatic ? "Preparing photos" : "Editing your photos"}{" "}
                · {count} / 4
              </p>
              <progress max={4} value={count} />
            </div>
            <button
              className="outlined"
              disabled={!j?.id}
              onClick={photos.cancel}
            >
              Cancel
            </button>
          </div>
        ) : !photos.automatic && !config.configured ? (
          <p className="setupNote">
            AI previews need staff setup. Only your originals are shown.
          </p>
        ) : (
          <>
            {j && (
              <p role="status">
                {j.state === "cancelled"
                  ? "Generation cancelled."
                  : "Preview incomplete."}{" "}
                {problem(failure)} {count} of 4 ready.
              </p>
            )}
            {!photos.automatic && (
              <p className="note">
                Send all four photos to{" "}
                {config.provider === "openai" ? "OpenAI" : "Black Forest Labs"}{" "}
                for this style. API charges apply.
              </p>
            )}
            <button className="gold primary generate" onClick={photos.generate}>
              <Sparkles />
              {j ? "Retry missing views" : "Generate four views"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
