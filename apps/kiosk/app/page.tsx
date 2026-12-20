"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeftRight,
  Menu,
  X,
  Plus,
  ShieldCheck,
  Settings2,
  ArrowDown,
} from "lucide-react";
import Particles from "../components/Particles";
import {
  base,
  pages,
  catalogue,
  Catalog,
  angles,
  wrap,
} from "../components/api";
import "./home.css";

const campaign = [
  { name: "Low Taper Fade", pic: "taper", id: "low-taper-fade" },
  { name: "Cornrows", pic: "cornrows", id: "cornrows" },
  { name: "High Top Locs", pic: "locs", id: "high-top-locs" },
];
const steps = [
  pages
    ? [
        "Pick a style",
        "Start with a sample cut. Tap the heart to keep your favourites together.",
      ]
    : [
        "Take four photos",
        "Use the camera or upload the front, each side and the back of your head.",
      ],
  [
    "Check the shape",
    pages
      ? "Switch between before and after. Check the hairline, temples and nape."
      : "Choose a style and preview it from each side. Check the hairline, temples and nape.",
  ],
  [
    "Show your barber",
    "Choose a cut to bring up all four views with notes on length, texture and finish.",
  ],
];
const links = [
  ["How it works", "how"],
  ["Hairstyles", "styles"],
  ["FAQ", "faq"],
  ["Privacy", "privacy"],
];
function Wordmark({ brand }: { brand?: string }) {
  return (
    <a className="homeBrand" href="#top">
      <svg
        aria-hidden="true"
        width="36"
        height="43"
        viewBox="0 0 44 52"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
      >
        <path d="M4 46V21a18 18 0 0 1 36 0v25M0 49h44M11 43V21a11 11 0 0 1 22 0v22M11 30l22-14M11 40l22-14M22 43l11-7" />
      </svg>
      {brand || "The Barber Mirror"}
    </a>
  );
}
function Compare({
  before,
  after,
  name,
  hero = false,
}: {
  before: string;
  after: string;
  name: string;
  hero?: boolean;
}) {
  const [split, move] = useState(50);
  return (
    <div className="wipe">
      <img
        alt={"After · " + name}
        src={after}
        fetchPriority={hero ? "high" : "auto"}
        loading={hero ? "eager" : "lazy"}
        draggable={false}
      />
      <img
        alt={"Before · " + name}
        src={before}
        fetchPriority={hero ? "high" : "auto"}
        loading={hero ? "eager" : "lazy"}
        draggable={false}
        style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
      />
      <span className="originalTag" hidden={split < 23}>
        Before
      </span>
      <span className="newTag" hidden={split > 77}>
        After
      </span>
      <div className="splitRule" style={{ left: split + "%" }}>
        <span>
          <ChevronsLeftRight />
        </span>
      </div>
      <input
        aria-label={"Compare before and after for " + name}
        type="range"
        min={0}
        max={100}
        value={split}
        aria-valuetext={split + "% before, " + (100 - split) + "% after"}
        onChange={(e) => move(+e.target.value)}
      />
    </div>
  );
}
function Lookbook({
  looks,
  current,
  onPick,
}: {
  looks: typeof campaign;
  current: number;
  onPick: (n: number) => void;
}) {
  const look = looks[current] || looks[0];
  return (
    <div className="deviceStage">
      <div className="deviceShell">
        <div className="deviceFace">
          <Compare
            key={look.id}
            hero
            before={base + "/lookbook/" + look.pic + "-before.webp"}
            after={base + "/lookbook/" + look.pic + "-after.webp"}
            name={look.name}
          />
          <div className="deviceChooser">
            <button
              disabled={looks.length === 1}
              aria-label="Previous example"
              onClick={() => onPick(wrap(current - 1, looks.length))}
            >
              <ChevronLeft />
            </button>
            <div>
              <strong aria-live="polite">{look.name}</strong>
              <span className="pager">
                0{current + 1} / 0{looks.length}
              </span>
            </div>
            <button
              disabled={looks.length === 1}
              aria-label="Next example"
              onClick={() => onPick(wrap(current + 1, looks.length))}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
export default function Home() {
  const [config, configure] = useState<Catalog>();
  const [current, pick] = useState(0);
  const [view, setView] = useState<(typeof angles)[number]>(angles[0]);
  const nav = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menu, toggle] = useState(false);
  const [selected, select] = useState("cornrows");
  const [unavailable, fail] = useState(false);
  useEffect(() => {
    if (!pages && localStorage.getItem("kiosk") === "true") {
      location.replace("/mirror/");
      return;
    }
    catalogue()
      .then((c) => {
        pick(0);
        configure(c);
      })
      .catch(() => fail(true));
  }, []);
  useEffect(() => {
    if (!menu) return;
    function outside(e: Event) {
      if (!nav.current?.contains(e.target as Node)) toggle(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggle(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", dismiss);
    return () => {
      window.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [menu]);
  const chosen =
    config?.styles.find((s) => s.id === selected) || config?.styles[0];
  const enabled = campaign.filter((look) =>
    config?.styles.some((style) => style.id === look.id),
  );
  const looks = enabled.length ? enabled : campaign;
  const example = enabled[current];
  const link = base + (example ? "/mirror/?style=" + example.id : "/mirror/");
  const provider = config?.provider === "flux" ? "Black Forest Labs" : "OpenAI";
  const questions = pages
    ? [
        [
          "Can I upload my own photos?",
          "The online demo uses a sample model. You can use personal photos at a shop with the mirror installed.",
        ],
        [
          "How do I compare styles?",
          "Pick a style in the gallery and drag each slider. In the mirror, choose All four or tap any angle for a larger view.",
        ],
        [
          "Does the demo cost anything?",
          "No. All sample views have already been generated.",
        ],
        [
          "Will a haircut look exactly like the preview?",
          "Your curl pattern, hairline and length affect the result. Use the examples to discuss the finish with your barber.",
        ],
      ]
    : [
        [
          "Can I try the mirror without a camera?",
          config?.demo
            ? "Yes. Try the demo with sample photos, or upload four pictures from your device when you open the mirror."
            : "Yes. Open the mirror and upload a photo from your device for each of the four angles.",
        ],
        [
          "Which hairstyles can I try?",
          "The gallery shows the styles available at this shop. Ask your barber about shrinkage, how long your hair needs to be and whether a style needs extensions.",
        ],
        [
          "How close will the real haircut be?",
          "The images are a guide. Your natural hairline, curl pattern, density and length affect the result. Check the details with your barber before cutting.",
        ],
        [
          "Does it cost anything?",
          config?.configured && config.provider !== "local"
            ? "Browsing is free. Personalised AI edits use a paid service. Ask the shop about any charges before generating a style."
            : config?.provider === "local"
              ? "This mirror uses an experimental local overlay. Ask the shop about consultation pricing."
              : "Browsing is free. Personalised AI previews need a connection to the shop’s image service. Ask staff about availability and pricing.",
        ],
        [
          "Can I keep the results?",
          "Review your chosen style with your barber while the session is open. Ending the session requests deletion of your photos and previews.",
        ],
      ];
  return (
    <main id="top" className="homePage">
      <div className="heroSurface">
        <Particles />
        <header ref={nav} className="homeNav homeWidth">
          <Wordmark brand={config?.brand} />
          <button
            className="menuButton"
            ref={menuButton}
            aria-label={menu ? "Close navigation" : "Open navigation"}
            aria-controls="mainLinks"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav
            aria-label="Homepage"
            id="mainLinks"
            className={menu ? "showMenu" : ""}
          >
            {links.map(([label, id]) => (
              <a key={id} href={"#" + id} onClick={() => toggle(false)}>
                {label}
              </a>
            ))}
          </nav>
        </header>
        <section className="homeHero homeWidth">
          <div className="pitch">
            <div className="heroLabel">African hairstyles</div>
            <h1>
              Find your <em>next cut.</em>
            </h1>
            <p>
              {pages
                ? "Compare fades, braids, locs and Afros from four angles on a sample model."
                : "Preview fades, braids, locs and Afros from four angles on your own photos."}
            </p>
          </div>
          <Lookbook looks={looks} current={current} onPick={pick} />
          <div className="heroActions">
            <a className="homeButton solid" href={link}>
              {pages ? "Open demo" : "Try a hairstyle"} <ArrowRight />
            </a>
            {!pages && config?.demo ? (
              <a
                className="homeButton"
                href={link + (example ? "&" : "?") + "demo=1"}
              >
                Try demo
              </a>
            ) : (
              <a className="homeButton" href="#styles">
                View styles <ArrowDown />
              </a>
            )}
          </div>
        </section>
      </div>
      <div className="wovenLine" aria-hidden="true" />
      <section className="homeWidth lower collection" id="styles">
        <h2>Hairstyles</h2>
        <p>Pick a style. Drag the line to compare.</p>
        {unavailable && (
          <p role="alert">
            The style gallery is offline.{" "}
            <a href={base + "/"}>Reload the page</a> to try again.
          </p>
        )}
        {chosen && (
          <>
            <div className="styleChoices">
              {config?.styles.map((st) => (
                <button
                  key={st.id}
                  aria-pressed={st.id === chosen.id}
                  onClick={(event) => {
                    select(st.id);
                    const item = event.currentTarget,
                      tray = item.parentElement!;
                    tray.scrollTo({
                      left:
                        item.offsetLeft -
                        (tray.clientWidth - item.clientWidth) / 2,
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "instant"
                        : "smooth",
                    });
                  }}
                >
                  <img
                    loading="lazy"
                    width="64"
                    height="64"
                    src={base + st.thumbnail}
                    alt=""
                  />
                  {st.name}
                </button>
              ))}
            </div>
            <div
              className="viewSwitch"
              style={
                { "--active": angles.indexOf(view) } as React.CSSProperties
              }
              role="group"
              aria-label="Viewing angle"
            >
              {angles.map((a) => (
                <button
                  key={a}
                  aria-pressed={view === a}
                  onClick={() => setView(a)}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="anglesGrid">
              {angles.map((angle) => (
                <figure key={chosen.id + angle} data-active={angle === view}>
                  <Compare
                    before={base + "/styles/original-" + angle + ".webp"}
                    after={
                      base + "/styles/" + chosen.id + "-" + angle + ".webp"
                    }
                    name={chosen.name + " " + angle}
                  />
                  <figcaption>{angle}</figcaption>
                </figure>
              ))}
            </div>
            <div className="styleCaption">
              <div>
                <h3>{chosen.name}</h3>
                <p>{chosen.instructions}</p>
              </div>
              <a
                className="homeButton solid"
                href={base + "/mirror/?style=" + chosen.id}
              >
                Try this style <ArrowRight />
              </a>
            </div>
          </>
        )}
        <small>
          AI-generated examples. Your hairline and texture will affect the
          result.
        </small>
      </section>
      <section className="homeWidth lower" id="how">
        <h2>How it works</h2>
        <ol className="steps">
          {steps.map(([name, body], i) => (
            <li key={name}>
              <span>0{i + 1}</span>
              <h3>{name}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="faq" className="homeWidth lower faqArea">
        <h2>Questions</h2>
        <div>
          {questions.map(([title, answer]) => (
            <details key={title}>
              <summary>
                {title}
                <Plus />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section id="privacy" className="homeWidth privacyRow">
        <ShieldCheck />
        <div>
          <h3>Your photos and privacy</h3>
          <p>
            {pages ? (
              "Your camera stays off. Favourites stay in this tab and clear when you exit the demo."
            ) : (
              <>
                You can browse these examples without sharing a photo. Your
                consultation uses your first name and four photos.
                {config?.configured && config.provider !== "local"
                  ? " When you request an edit, the mirror sends your photos to " +
                    provider +
                    ". Ask staff about provider retention."
                  : " Camera photos and uploads stay on the mirror server while cloud editing is unavailable."}{" "}
                End the session to request deletion. Session data expires within{" "}
                {config?.retention || 24} hours.
              </>
            )}
          </p>
        </div>
      </section>
      <footer className="homeWidth homeFooter">
        <Wordmark brand={config?.brand} />
        {!pages && (
          <a href="/mirror/?staff=1">
            <Settings2 />
            Staff settings
          </a>
        )}
        <a href="#top">
          Back to top <ArrowUp />
        </a>
      </footer>
    </main>
  );
}
