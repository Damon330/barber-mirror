"use client";
import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Volume2,
  VolumeX,
  Settings2,
  ArrowRight,
  Keyboard,
  UserRound,
  ShieldCheck,
  X,
  PlayCircle,
  Delete,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize,
} from "lucide-react";
import {
  api,
  pages,
  base,
  angles,
  catalogue,
  Session,
  Catalog,
  Shot,
  Angle,
  wrap,
  destroy,
} from "../../components/api";
import Capture from "../../components/Capture";
import Gallery from "../../components/Gallery";
import Staff from "../../components/Staff";
const fallbackHero = [
  ["Low Taper Fade", "/cover.webp"],
  ["360 Waves", "/styles/360-waves-right.webp"],
  ["Flat Top", "/styles/flat-top-right.webp"],
];
export default function Page() {
  return pages ? <PublicDemo /> : <Consultation />;
}
function PublicDemo() {
  const [config, setConfig] = useState<Catalog>();
  const [style, pick] = useState("");
  const [error, fail] = useState(false);
  useEffect(() => {
    pick(new URL(location.href).searchParams.get("style") || "");
    catalogue()
      .then(setConfig)
      .catch(() => fail(true));
  }, []);
  const home = base + "/";
  const end = () => location.assign(home);
  const [demo] = useState<Session>({
    id: "sample",
    token: "",
    demo: true,
    name: "Sample",
    expires: 0,
  });
  const shots = angles.map((angle) => ({
    angle,
    quality: 1,
    url: "/styles/original-" + angle + ".webp",
  }));
  return (
    <main className="studio publicMirror">
      <header>
        <a className="brand" href={home}>
          The Barber Mirror
        </a>
        <button className="outlined" onClick={end}>
          Exit demo <X />
        </button>
      </header>
      <p className="demo">AI-generated sample photos</p>
      {config ? (
        <Gallery
          session={demo}
          shots={shots}
          config={config}
          initialStyle={style}
          edit={() => {}}
          end={end}
        />
      ) : (
        <p role="status">
          {error
            ? "Could not load styles. Please refresh the page."
            : "Loading sample photos…"}
        </p>
      )}
    </main>
  );
}
function Consultation() {
  const [config, setConfig] = useState<Catalog>();
  const [name, setName] = useState(""),
    [consent, agree] = useState(false),
    [sound, toggle] = useState(true);
  const [modal, open] = useState(""),
    [error, report] = useState(""),
    [busy, loading] = useState(false);
  const [session, save] = useState<Session>(),
    [stage, go] = useState("welcome"),
    [shots, update] = useState<Shot[]>([]);
  const [kiosk, lock] = useState(false),
    [feature, show] = useState(0),
    [retake, redo] = useState<Angle>();
  const [idleSoon, alertIdle] = useState(false);
  const [online, connect] = useState(true);
  const cloud =
    config?.provider === "openai"
      ? "OpenAI"
      : config?.provider === "flux"
        ? "Black Forest Labs"
        : "";
  const hero = config?.styles.length
    ? config.styles.map((s) => [
        s.name,
        s.id === "low-taper-fade" ? "/cover.webp" : s.thumbnail,
      ])
    : fallbackHero;
  const dialog = useRef<HTMLDialogElement>(null);
  const refresh = () =>
    api<Catalog>("styles")
      .then((c) => {
        if (
          !config ||
          config.provider !== c.provider ||
          config.configured !== c.configured
        )
          agree(false);
        setConfig(c);
      })
      .catch(() =>
        report("Mirror service unavailable. Check your connection."),
      );
  useEffect(() => {
    lock(localStorage.getItem("kiosk") === "true");
    if (!session) refresh();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    const sync = () => {
      connect(navigator.onLine);
      if (navigator.onLine && !session) refresh();
    };
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, [session]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  function end() {
    if (session)
      destroy(session).then((ok) => {
        if (!ok)
          report(
            "Screen cleared. Server deletion could not be verified. Automatic expiry still applies.",
          );
      });
    alertIdle(false);
    save(undefined);
    update([]);
    redo(undefined);
    setName("");
    agree(false);
    go("welcome");
    open("");
    report("");
    show(0);
    setInitial("");
  }
  useEffect(() => {
    if (!session && !kiosk) return;
    let last = Date.now();
    const activity = () => {
      last = Date.now();
      alertIdle(false);
    };
    const hide = () => {
      if (session) end();
    };
    const timer = setInterval(() => {
      if (session && kiosk && Date.now() - last > 90000) alertIdle(true);
      if (
        (kiosk && Date.now() - last > 120000) ||
        (session && session.expires * 1000 <= Date.now())
      ) {
        end();
        activity();
      }
    }, 1000);
    document.addEventListener("pointerdown", activity);
    document.addEventListener("keydown", activity);
    window.addEventListener("pagehide", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointerdown", activity);
      document.removeEventListener("keydown", activity);
      window.removeEventListener("pagehide", hide);
    };
  }, [kiosk, session]);
  async function start(demo = false) {
    if (!demo && (!name.trim() || !consent)) {
      report("Enter your name and tick the consent box to start.");
      return;
    }
    loading(true);
    report("");
    try {
      const display = demo ? "Demo" : name.trim();
      const c = config || (await api<Catalog>("styles"));
      setConfig(c);
      const data = await api<Session>("sessions", undefined, {
        name: display,
        consent: true,
        demo,
      });
      save({ ...data, name: display, demo });
      setName("");
      agree(false);
      open("");
      go("capture");
    } catch (e) {
      report((e as Error).message);
    } finally {
      loading(false);
    }
  }
  const [initialStyle, setInitial] = useState("");
  useEffect(() => {
    const url = new URL(location.href);
    setInitial(url.searchParams.get("style") || "");
    if (url.searchParams.get("demo") === "1") open("demo");
    if (url.searchParams.get("staff") === "1") open("staff");
    if (url.search) history.replaceState(null, "", url.pathname);
  }, []);
  useEffect(() => {
    if (config && initialStyle)
      show(
        Math.max(
          0,
          config.styles.findIndex((style) => style.id === initialStyle),
        ),
      );
  }, [config, initialStyle]);
  const keyboard = (
    <>
      <h2>{name || "Your name"}</h2>
      <div className="keys">
        {["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row) => (
          <div key={row}>
            {row.split("").map((k) => (
              <button
                key={k}
                onClick={() =>
                  setName(
                    (
                      name + (!name || name.endsWith(" ") ? k : k.toLowerCase())
                    ).slice(0, 36),
                  )
                }
              >
                {k}
              </button>
            ))}
          </div>
        ))}
        <div>
          <button onClick={() => setName((name + " ").slice(0, 36))}>
            Space
          </button>
          <button
            aria-label="Delete letter"
            onClick={() => setName(name.slice(0, -1))}
          >
            <Delete />
          </button>
          <button className="gold" onClick={() => open("")}>
            Done
          </button>
        </div>
      </div>
    </>
  );
  return (
    <main
      className={(session ? "studio" : "welcome") + (kiosk ? " kiosk" : "")}
    >
      {!session && (
        <div className="portrait">
          <AnimatePresence>
            <motion.img
              key={feature}
              src={hero[feature % hero.length][1]}
              alt={hero[feature % hero.length][0]}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
            />
          </AnimatePresence>
        </div>
      )}
      <header>
        <a className="brand" href={session || kiosk ? undefined : "/"}>
          <svg
            viewBox="0 0 44 52"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M4 46V21a18 18 0 0 1 36 0v25M0 49h44M11 43V21a11 11 0 0 1 22 0v22M11 30l22-14M11 40l22-14M22 43l11-7" />
          </svg>
          {config?.brand || "The Barber Mirror"}
        </a>
        <div className="row">
          {kiosk && (
            <button
              aria-label="Fullscreen"
              onClick={() => document.documentElement.requestFullscreen?.()}
            >
              <Maximize />
            </button>
          )}
          <button
            className="round"
            aria-label={sound ? "Mute guidance" : "Enable guidance"}
            onClick={() => {
              toggle(!sound);
              speechSynthesisSafe();
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          {session ? (
            <button
              aria-label="End session"
              className="outlined"
              onClick={() => open("end")}
            >
              <X /> <span>End session</span>
            </button>
          ) : (
            <button
              className="round"
              aria-label="Staff settings"
              onClick={() => open("staff")}
            >
              <Settings2 />
            </button>
          )}
        </div>
      </header>
      {!online && (
        <p role="alert">Offline. Reconnect to upload and generate previews.</p>
      )}
      {error && (
        <button
          className="alert"
          role="alert"
          onClick={() => {
            report("");
            refresh();
          }}
        >
          {error} ×
        </button>
      )}
      {!session ? (
        <section className="entry">
          <div className="eyebrow">
            <i /> Virtual try-on
          </div>
          <h1>
            Find your
            <br />
            <em>next cut.</em>
          </h1>
          <p className="intro">Try a haircut on four photos of yourself.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <label htmlFor="name">First name</label>
            <div className="field">
              <UserRound />
              <input
                id="name"
                value={name}
                onFocus={() => {
                  if (kiosk) open("keyboard");
                }}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                maxLength={36}
                autoComplete="off"
              />
              <button
                type="button"
                aria-label="On-screen keyboard"
                onClick={() => open("keyboard")}
              >
                <Keyboard />
              </button>
            </div>
            <div className="consent">
              <label>
                <input
                  type="checkbox"
                  disabled={!config}
                  checked={consent}
                  onChange={(e) => agree(e.target.checked)}
                />
                <span>
                  <Check size={16} />
                </span>
                {cloud && config?.configured
                  ? "I agree to camera capture and sending my four photos to " +
                    cloud +
                    " when I request a preview."
                  : "I agree to capture and process my photos on this mirror’s server."}
              </label>
            </div>
            {config && !config.configured && (
              <p className="setupNote">
                AI editing needs staff setup. You can take photos, browse cuts
                or try the demo.
              </p>
            )}
            <button
              className="gold primary"
              disabled={busy || !online || !config}
            >
              Take photos <ArrowRight />
            </button>
          </form>
          <div className="extras">
            <button onClick={() => open("privacy")}>
              <ShieldCheck />
              Privacy notice
            </button>
            {config?.demo !== false && (
              <button disabled={busy} onClick={() => open("demo")}>
                <PlayCircle />
                Try demo
              </button>
            )}
          </div>
        </section>
      ) : (
        config && (
          <>
            {idleSoon && (
              <button
                className="gold idleWarning"
                onClick={() => alertIdle(false)}
              >
                Session ending soon · Tap to stay
              </button>
            )}
            {session.demo && <div className="demo">Demo · Synthetic model</div>}
            {stage === "capture" ? (
              <Capture
                {...{ session, shots, update, sound, retake }}
                done={() => go("gallery")}
              />
            ) : (
              <Gallery
                {...{ session, shots, config, end, initialStyle }}
                edit={(a: Angle) => {
                  redo(a);
                  go("capture");
                }}
              />
            )}
          </>
        )
      )}
      {!session && (
        <div className="featured">
          <div>
            <div className="eyebrow">Featured cut</div>
            <strong>{hero[feature % hero.length][0]}</strong>
          </div>
          <div className="row">
            <button
              aria-label="Previous featured cut"
              className="round"
              onClick={() => show(wrap(feature - 1, hero.length))}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next featured cut"
              className="round"
              onClick={() => show(wrap(feature + 1, hero.length))}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
      <dialog ref={dialog} onCancel={() => open("")} className={modal}>
        <button
          className="close round"
          aria-label="Close"
          onClick={() => open("")}
        >
          <X />
        </button>
        {modal === "keyboard" && keyboard}
        {modal === "privacy" && (
          <>
            <h2>Your privacy</h2>
            <p>
              We use your first name and four head photos to help you and your
              barber compare cuts.{" "}
              {cloud && config?.configured
                ? "Generating a style sends all four photos and reference images to " +
                  cloud +
                  ". Cancelling or deleting here cannot recall photos already sent. Ask staff about provider retention."
                : "Photo processing stays on this mirror’s server."}{" "}
              No identity matching, advertising or training by this app.
            </p>
            <p>
              End your session to request immediate deletion. Temporary app data
              expires within {config?.retention || 24} hours. Keep bystanders
              outside the frame. You can always ask your barber for a
              consultation without photos.
            </p>
            <button className="gold" onClick={() => open("")}>
              Got it
            </button>
          </>
        )}
        {modal === "demo" && (
          <>
            <h2>Try a sample</h2>
            <p>
              Explore the styles on a synthetic model. The demo uses sample
              photos and leaves your camera off.
            </p>
            <button
              className="gold"
              disabled={busy}
              onClick={() => start(true)}
            >
              Start demo <ArrowRight />
            </button>
          </>
        )}
        {modal === "end" && (
          <>
            <h2>End session?</h2>
            <p>This clears your photos, previews and selection.</p>
            <button className="gold" onClick={end}>
              Delete and finish
            </button>
          </>
        )}
        {modal === "staff" && <Staff {...{ kiosk, lock, refresh }} />}
        {modal && error && <p role="alert">{error}</p>}
      </dialog>
    </main>
  );
}
function speechSynthesisSafe() {
  window.speechSynthesis?.cancel();
}
