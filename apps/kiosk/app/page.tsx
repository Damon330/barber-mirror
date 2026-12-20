"use client";
import { useState, useEffect } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeftRight,
  Sparkles,
  Play,
  Camera,
  ScanFace,
  Scissors,
  Menu,
  X,
  Plus,
  ShieldCheck,
  Images,
  MoveHorizontal,
  Wifi,
  Signal,
  BatteryFull,
  Settings2,
} from "lucide-react";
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
const steps = pages
  ? [
      [
        "Open the demo",
        "Start with four sample photos of the same model. Your camera stays off.",
      ],
      [
        "Choose a style",
        "Explore cuts, braids, twists and locs. Tap the heart to compare your favourites.",
      ],
      [
        "Check the details",
        "Switch between before and after, then compare the hairline, sides and back.",
      ],
      [
        "View barber notes",
        "Choose a cut for the four-view reference and guidance on shape, length and texture.",
      ],
    ]
  : [
      [
        "Take four photos",
        "Face the camera, turn left, turn right, then show the back. You can also upload each view.",
      ],
      [
        "Pick a style",
        "Browse braids, fades, locs and natural styles. Check how each one fits your length and texture.",
      ],
      [
        "Compare each angle",
        "Request a preview and switch between your original and the new look. Check the hairline, sides and nape.",
      ],
      [
        "Show your barber",
        "Choose a favourite and open all four views with notes on length, shape and finish.",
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
function Pattern() {
  return (
    <svg
      aria-hidden="true"
      className="weave"
      viewBox="-350 -350 700 700"
      fill="none"
      stroke="currentColor"
    >
      <circle r="328" />
      <circle r="321" />
      <circle r="315" strokeDasharray="1 6" strokeWidth="4" />
      <circle r="271" />
      <circle r="265" />
      <circle r="247" strokeDasharray="2 6" strokeWidth="18" />
      <circle r="232" />
      <circle r="227" />
      {Array.from({ length: 48 }, (_, i) => (
        <g key={i} transform={"rotate(" + i * 7.5 + ")"}>
          <path
            d="M-19 -290L0 -310L19 -290L0 -272Z M-12 -290L0 -302L12 -290L0 -279Z"
            strokeWidth="1.5"
          />
          <path d="M-7 -290L0 -297L7 -290L0 -284Z" fill="currentColor" />
          <path
            d="M-14 -215L0 -195L14 -215M-14 -209L0 -189L14 -209M-14 -202L0 -182L14 -202"
            strokeWidth="2"
          />
        </g>
      ))}
    </svg>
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
        loading={hero ? "eager" : "lazy"}
        draggable={false}
      />
      <img
        alt={"Before · " + name}
        src={before}
        loading={hero ? "eager" : "lazy"}
        draggable={false}
        style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
      />
      <span className="originalTag">Before</span>
      <span className="newTag">After</span>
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
function Phone({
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
      <Pattern />
      <div className="deviceShell">
        <div className="deviceFace">
          <div className="deviceTop" aria-hidden="true">
            <b>9:41</b>
            <i />
            <div>
              <Signal />
              <Wifi />
              <BatteryFull />
            </div>
          </div>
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
              <div className="pager">
                {looks.map((l, i) => (
                  <i key={l.id} className={i === current ? "on" : ""} />
                ))}
              </div>
            </div>
            <button
              disabled={looks.length === 1}
              aria-label="Next example"
              onClick={() => onPick(wrap(current + 1, looks.length))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="homeBar" />
        </div>
      </div>
      <div className="dragHint" aria-hidden="true">
        <svg
          viewBox="0 0 87 49"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <path d="M81 44Q72 4 6 18m10 -12L5 18l15 5" />
        </svg>
        Drag to
        <br /> compare
      </div>
    </div>
  );
}
export default function Home() {
  const [config, configure] = useState<Catalog>();
  const [current, pick] = useState(0);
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
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, []);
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
          "This demo uses a sample model. Personalised previews need a separate mirror installation with a connected image service.",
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
      <header className="homeNav homeWidth">
        <Wordmark brand={config?.brand} />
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
        <a className="homeButton topLink" href={base + "/mirror/"}>
          Open mirror <ArrowUpRight />
        </a>
        <button
          className="menuButton"
          aria-label={menu ? "Close navigation" : "Open navigation"}
          aria-controls="mainLinks"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <section className="homeHero homeWidth">
        <div className="pitch">
          <div className="overline">AI try-on for African hair</div>
          <h1>
            See your next
            <br /> haircut before
            <br /> <em>you commit.</em>
          </h1>
          <p>
            {pages
              ? "Explore fades, braids, locs and full Afros from four angles on a sample model. No camera needed."
              : "Try a fresh fade, braids, locs or a full Afro on your own photos. See the front, both sides and the back."}
          </p>
          <div className="heroActions">
            <a className="homeButton solid" href={link}>
              <Sparkles /> {pages ? "Try the demo" : "Try a hairstyle"}
            </a>
            {!pages && config?.demo ? (
              <a
                className="homeButton"
                href={link + (example ? "&" : "?") + "demo=1"}
              >
                <Play fill="currentColor" />
                Try demo
              </a>
            ) : (
              <a className="homeButton" href="#styles">
                Explore styles <ArrowRight />
              </a>
            )}
          </div>
          <div className="benefits">
            {(
              [
                [
                  ScanFace,
                  pages ? "Sample model" : "Your photos",
                  pages ? "No upload" : "Camera or upload",
                ],
                [Images, "Four angles", "Before and after"],
                [Scissors, "Barber notes", "Length and finish"],
              ] as const
            ).map(([Icon, head, sub]) => (
              <div key={head}>
                <Icon />
                <span>
                  <b>{head}</b>
                  {sub}
                </span>
              </div>
            ))}
          </div>
        </div>
        <Phone looks={looks} current={current} onPick={pick} />
      </section>
      <div className="wovenLine" aria-hidden="true" />
      <section className="homeWidth lower" id="how">
        <div className="overline">How it works</div>
        <h2>
          From first photo to <em>barber’s chair.</em>
        </h2>
        <ol className="steps">
          {steps.map(([name, body], i) => (
            <li key={name}>
              <div>0{i + 1}</div>
              <h3>{name}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="homeWidth lower collection" id="styles">
        <div className="overline">The style gallery</div>
        <h2>
          Every angle <em>counts.</em>
        </h2>
        <p>Pick a style, then drag across each photo to compare the cut.</p>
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
                  onClick={() => select(st.id)}
                >
                  {st.name}
                </button>
              ))}
            </div>
            <div className="anglesGrid">
              {angles.map((angle) => (
                <figure key={chosen.id + angle}>
                  <Compare
                    before={base + "/styles/original-" + angle + ".webp"}
                    after={
                      base + "/styles/" + chosen.id + "-" + angle + ".webp"
                    }
                    name={chosen.name + " " + angle}
                  />
                  <figcaption>
                    {angle}
                    <MoveHorizontal />
                  </figcaption>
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
          All examples on this page are AI-generated. Your results may vary.
        </small>
      </section>
      <section id="faq" className="homeWidth lower faqArea">
        <div>
          <div className="overline">FAQ</div>
          <h2>
            Before you <em>start.</em>
          </h2>
        </div>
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
              "This public demo uses AI-generated examples. It never opens your camera or uploads photos. Style choices and favourites stay in this tab until you leave the demo."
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
      <section className="finish">
        <h2>
          Ready for <em>a new look?</em>
        </h2>
        <a href={base + "/mirror/"} className="homeButton solid">
          <Camera /> Open the mirror
        </a>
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
