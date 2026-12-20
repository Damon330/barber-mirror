import { useEffect, useState, useRef } from "react";
import { Camera, Upload, SwitchCamera, Check, ArrowRight } from "lucide-react";
import { api, Angle, angles, root, Shot, Session } from "./api";
import type { FaceLandmarker, ImageSegmenter } from "@mediapipe/tasks-vision";

const messages = {
  front: "Face the camera",
  left: "Turn to your left",
  right: "Turn to your right",
  back: "Show the back of your head",
};
const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
function photo(v: HTMLVideoElement) {
  const k = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight)),
    c = canvas(v.videoWidth * k, v.videoHeight * k);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Could not read the camera"))),
      "image/jpeg",
      0.96,
    ),
  );
}
function score(c: HTMLCanvasElement) {
  const d = c
    .getContext("2d", { willReadFrequently: true })!
    .getImageData(0, 0, c.width, c.height).data;
  let sum = 0,
    sharp = 0;
  for (let i = 5; i < d.length; i += 4) {
    sum += d[i];
    sharp += Math.abs(d[i] - d[i - 4]);
  }
  return { light: (sum * 4) / d.length, sharp: (sharp * 4) / d.length };
}
type Props = {
  session: Session;
  shots: Shot[];
  update: (x: Shot[]) => void;
  sound: boolean;
  done: () => void;
  retake?: Angle;
};
export default function Capture({
  session,
  shots,
  update,
  sound,
  done,
  retake,
}: Props) {
  const [angle, choose] = useState<Angle | undefined>(
    retake || angles.find((a) => !shots.some((s) => s.angle === a)),
  );
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [device, setDevice] = useState("");
  const [enabled, enable] = useState(!session.demo),
    [retry, again] = useState(0),
    [ready, setReady] = useState(false);
  const [error, report] = useState(""),
    [tip, hint] = useState(""),
    [busy, loading] = useState(false);
  const [count, tick] = useState(0),
    [auto, setAuto] = useState(true);
  const video = useRef<HTMLVideoElement>(null),
    file = useRef<HTMLInputElement>(null);
  const info = useRef<{ yaw?: number; confidence?: number }>({});
  const pending = useRef<Blob | undefined>(undefined);
  const running = useRef(false);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!running.current)
        api<Shot[]>("captures", session)
          .then((updated) => {
            if (!running.current) update(updated);
          })
          .catch(() => {});
    }, 150000);
    return () => clearInterval(timer);
  }, [session, update]);
  const active = enabled && !!angle;
  useEffect(() => {
    const pause = () => {
      if (document.hidden) {
        enable(false);
        window.speechSynthesis?.cancel();
      }
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  useEffect(() => {
    if (!active) return;
    let cancelled = false,
      stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    async function start() {
      try {
        report("");
        if (!navigator.mediaDevices) throw Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            ...(device
              ? { deviceId: { exact: device } }
              : { facingMode: "user" }),
          },
          audio: false,
        });
        if (cancelled) {
          stop();
          return;
        }
        video.current!.srcObject = stream;
        await video.current!.play();
        if (cancelled) return;
        setReady(true);
        setDevices(
          (await navigator.mediaDevices.enumerateDevices()).filter(
            (d) => d.kind === "videoinput",
          ),
        );
      } catch {
        if (!cancelled) {
          report(
            "Camera unavailable. Allow access on HTTPS or localhost, then retry or upload a photo.",
          );
          enable(false);
        }
      }
    }
    start();
    return () => {
      cancelled = true;
      stop();
      setReady(false);
    };
  }, [active, retry, device]);
  useEffect(() => {
    if (angle && sound && !session.demo && window.speechSynthesis && ready) {
      const phrase = new SpeechSynthesisUtterance(
        messages[angle] + ". Turn your chair slowly. Hold still.",
      );
      window.speechSynthesis.speak(phrase);
      return () => window.speechSynthesis.cancel();
    }
  }, [angle, sound, ready, session.demo]);
  async function send(blob?: Blob) {
    if (!angle || running.current) return;
    running.current = true;
    loading(true);
    report("");
    try {
      const body = new FormData();
      body.append("angle", angle);
      if (!session.demo) {
        const data = blob || (await photo(video.current!));
        pending.current = data;
        body.append("file", data);
        if (!blob)
          for (const [k, v] of Object.entries(info.current))
            body.append(k, String(v));
      }
      const shot = await api<Shot>("captures", session, body);
      const next = [...shots.filter((s) => s.angle !== angle), shot];
      update(next);
      choose(angles.find((a) => !next.some((s) => s.angle === a)));
      pending.current = undefined;
    } catch (e) {
      report((e as Error).message);
      setAuto(false);
    } finally {
      running.current = false;
      loading(false);
    }
  }
  useEffect(() => {
    tick(0);
    hint("");
    info.current = {};
    if (!angle || !ready || busy || !auto) return;
    let closed = false,
      face: FaceLandmarker | undefined,
      mask: ImageSegmenter | undefined,
      timer = 0;
    const v = video.current!,
      c = canvas(320, Math.round((320 * v.videoHeight) / v.videoWidth) || 240);
    let stable = 0,
      prior = 0;
    const reset = (msg: string) => {
      stable = 0;
      tick(0);
      hint(msg);
    };
    async function init() {
      try {
        hint("Preparing framing guide…");
        const mp = await import("@mediapipe/tasks-vision");
        const wasm = await mp.FilesetResolver.forVisionTasks("/wasm");
        if (closed) return;
        face = await mp.FaceLandmarker.createFromOptions(wasm, {
          baseOptions: { modelAssetPath: "/models/face.task" },
          numFaces: 2,
        });
        if (closed) {
          face.close();
          return;
        }
        if (angle !== "front")
          mask = await mp.ImageSegmenter.createFromOptions(wasm, {
            baseOptions: { modelAssetPath: "/models/segment.tflite" },
            outputCategoryMask: true,
            outputConfidenceMasks: false,
          });
        if (closed) {
          mask?.close();
          return;
        }
        const inspect = () => {
          if (closed || !v.videoWidth) return;
          c.getContext("2d", { willReadFrequently: true })!.drawImage(
            v,
            0,
            0,
            c.width,
            c.height,
          );
          const { light, sharp } = score(c);
          if (light < 30 || light > 235)
            return reset("Use soft, even lighting");
          if (sharp < 1.4) return reset("Hold still and check focus");
          const faces = face!.detect(c).faceLandmarks;
          if (faces.length > 1) return reset("Only one person in frame");
          const f = faces[0];
          let center = 0;
          if (f && angle !== "back") {
            const width = Math.abs(f[454].x - f[234].x);
            center = (f[454].x + f[234].x) / 2;
            const yaw =
              (Math.atan2(f[1].x - center, width * 0.45) * 180) / Math.PI;
            info.current = { yaw, confidence: Math.min(1, width * 3) };
            if (
              Math.abs(center - 0.5) > 0.17 ||
              f[10].y < 0.14 ||
              f[152].y > 0.94 ||
              f[152].y - f[10].y < 0.32
            )
              return reset("Centre your whole head inside the guide");
            if (
              angle === "front"
                ? Math.abs(yaw) > 16
                : angle === "left"
                  ? yaw < 28
                  : yaw > -28
            )
              return reset(messages[angle!]);
          } else if (mask) {
            if (f) return reset("Turn your chair away from the camera");
            const result = mask.segment(c),
              m = result.categoryMask!,
              d = m.getAsUint8Array();
            let n = 0,
              x = 0,
              edge = false;
            for (let i = 0; i < d.length; i++)
              if (d[i] === 1 || d[i] === 3) {
                n++;
                x += i % m.width;
                if (i < m.width * 3) edge = true;
              }
            center = x / n / m.width;
            const coverage = n / d.length;
            result.close();
            if (
              edge ||
              coverage < 0.06 ||
              coverage > 0.55 ||
              Math.abs(center - 0.5) > 0.17
            )
              return reset("Centre your head with space above");
            if (angle !== "back")
              return reset("Check the profile and use the shutter");
          } else return reset("Look straight into the camera");
          if (Math.abs(prior - center) > 0.025) stable = 0;
          prior = center;
          if (!stable) stable = performance.now();
          const remaining = Math.ceil(
            (stable + 3400 - performance.now()) / 1000,
          );
          if (remaining <= 0) {
            clearInterval(timer);
            void send();
            return;
          }
          hint("Hold still");
          tick(Math.min(remaining, 3));
        };
        timer = window.setInterval(() => {
          try {
            inspect();
          } catch {
            clearInterval(timer);
            reset("Use the manual shutter");
          }
        }, 260);
      } catch {
        if (!closed) hint("Automatic guide unavailable. Use the shutter.");
      }
    }
    init();
    return () => {
      closed = true;
      clearInterval(timer);
      face?.close();
      mask?.close();
    };
  }, [ready, angle, auto, busy]);
  return (
    <section className="work">
      <div className="stage">
        {angle ? (
          <>
            {session.demo ? (
              <img
                src={"/styles/original-" + angle + ".webp"}
                alt="Synthetic example"
              />
            ) : (
              <video
                ref={video}
                muted
                playsInline
                style={{ transform: "scaleX(-1)" }}
              />
            )}
            {!session.demo && <div className="guide" />}
            {!!count && <b className="timer">{count}</b>}
          </>
        ) : (
          <div className="grid4">
            {angles.map((a) => (
              <button key={a} onClick={() => choose(a)}>
                <img
                  src={root + shots.find((s) => s.angle === a)?.url}
                  alt={a}
                />
                <span>{a} · Retake</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="side">
        <div className="eyebrow">
          {angle
            ? "Capture 0" + (angles.indexOf(angle) + 1) + " / 04"
            : "04 / 04 complete"}
        </div>
        <h2>{angle ? messages[angle] : "Check your photos"}</h2>
        <p>
          {session.demo
            ? "Sample views let you explore the mirror without a camera."
            : angle
              ? "Turn your chair or body. Keep your crown and ears in frame, with nobody else behind you."
              : "Check each angle. Tap a photo to retake it. Leave space around your hair for the new style."}
        </p>

        <div className="tabs">
          {angles.map((a) => (
            <button
              disabled={busy}
              key={a}
              className={angle === a ? "selected" : ""}
              onClick={() => {
                choose(a);
                report("");
                pending.current = undefined;
              }}
            >
              {shots.some((s) => s.angle === a) && <Check />}
              {a}
            </button>
          ))}
        </div>

        {error && <p role="alert">{error}</p>}
        {pending.current && error && angle && (
          <button onClick={() => send(pending.current)}>Retry upload</button>
        )}
        {angle ? (
          <>
            {!session.demo && (
              <div className="row flex-wrap">
                {devices.length > 1 && (
                  <select
                    aria-label="Camera"
                    value={device}
                    onChange={(e) => setDevice(e.target.value)}
                  >
                    <option value="">Default camera</option>
                    {devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || "Camera " + (i + 1)}
                      </option>
                    ))}
                  </select>
                )}
                <button onClick={() => setAuto(!auto)}>
                  Auto capture {auto ? "on" : "off"}
                </button>
                <span aria-live="polite">{tip}</span>
              </div>
            )}
            <div className="actions">
              {!enabled && !session.demo ? (
                <button
                  className="primary gold"
                  onClick={() => {
                    enable(true);
                    again(retry + 1);
                  }}
                >
                  <SwitchCamera />
                  Retry camera
                </button>
              ) : (
                <button
                  className="primary gold"
                  disabled={busy || (!ready && !session.demo)}
                  onClick={() => send()}
                >
                  <Camera />
                  {busy
                    ? "Uploading…"
                    : session.demo
                      ? "Use sample " + angle
                      : "Take photo"}
                </button>
              )}
              {!session.demo && (
                <>
                  <button
                    className="outlined"
                    disabled={busy}
                    onClick={() => {
                      setAuto(false);
                      file.current?.click();
                    }}
                  >
                    <Upload />
                    Upload photo
                  </button>
                  <input
                    hidden
                    ref={file}
                    type="file"
                    accept="image/jpeg,image/webp,image/png"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) send(f);
                      e.target.value = "";
                    }}
                  />
                </>
              )}
            </div>
            {shots.length === 4 && (
              <button onClick={() => choose(undefined)} disabled={busy}>
                Keep existing photo
              </button>
            )}
          </>
        ) : (
          <button className="gold primary" onClick={done}>
            Browse haircuts <ArrowRight />
          </button>
        )}
      </div>
    </section>
  );
}
