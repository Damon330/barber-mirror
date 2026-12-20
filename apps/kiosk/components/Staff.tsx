import { useState } from "react";
import { api } from "./api";
type Settings = {
  name: string;
  limit: number;
  retention: number;
  disabled: string[];
  plan: string;
};
type Panel = {
  provider: string;
  model: string | null;
  configured: boolean;
  billing: string;
  settings: Settings;
  stats: Record<string, number | null>;
  devices: { id: string; name: string; enabled: boolean }[];
  styles: { name: string; id: string }[];
};
export default function Staff({
  kiosk,
  lock,
  refresh,
}: {
  kiosk: boolean;
  lock: (b: boolean) => void;
  refresh: () => void;
}) {
  const [secret, key] = useState(""),
    [data, save] = useState<Panel>(),
    [error, report] = useState(""),
    [device, name] = useState("");
  async function run(path = "", body?: unknown, method?: string) {
    try {
      report("");
      const auth = { "X-Staff": secret };
      if (body || method) {
        const result = await api<{ token?: string; id: string }>(
          "admin" + path,
          undefined,
          body,
          method,
          auth,
        );
        if (result.token) {
          localStorage.setItem("device", result.token);
          localStorage.setItem("deviceId", result.id);
          name("");
        }
        if (
          method === "DELETE" &&
          path.endsWith("/" + localStorage.getItem("deviceId"))
        )
          localStorage.removeItem("device");
        report("Saved");
        refresh();
      }
      save(await api<Panel>("admin", undefined, undefined, undefined, auth));
    } catch (e) {
      report((e as Error).message);
    }
  }
  const s = data?.settings;
  function change(obj: Partial<Settings>) {
    if (data) save({ ...data, settings: { ...data.settings, ...obj } });
  }
  return (
    <div className="staffPanel flex flex-col gap-4">
      <h2>Staff settings</h2>
      {!data || !s ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <input
            aria-label="Staff passphrase"
            placeholder="Staff passphrase"
            type="password"
            autoComplete="off"
            value={secret}
            onChange={(e) => key(e.target.value)}
          />
          <button className="gold mt-3">Sign in</button>
        </form>
      ) : (
        <>
          <p>
            Photo service · {data.model || data.provider}
            <br />
            {data.configured
              ? "Configured"
              : "API key required on mirror server"}
          </p>
          <button
            className="outlined"
            onClick={() => {
              localStorage.setItem("kiosk", String(!kiosk));
              lock(!kiosk);
              if (!kiosk)
                document.documentElement.requestFullscreen?.().catch(() => {});
              else if (document.fullscreenElement) document.exitFullscreen();
            }}
          >
            {kiosk ? "Exit kiosk mode" : "Enable kiosk mode"}
          </button>
          <div className="eyebrow">Last 30 days</div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(data.stats).map(([k, v]) => (
              <div key={k}>
                {k.replaceAll("_", " ")}{" "}
                <b>
                  {v ?? "—"}
                  {k.startsWith("p") && !k.startsWith("photo") ? " s" : ""}
                </b>
              </div>
            ))}
          </div>
          <label>
            Shop name
            <input
              value={s.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <div className="row">
            <label>
              Expiry in hours
              <input
                type="number"
                value={s.retention}
                onChange={(e) => change({ retention: +e.target.value })}
              />
            </label>
            <label>
              Session limit
              <input
                type="number"
                value={s.limit}
                onChange={(e) => change({ limit: +e.target.value })}
              />
            </label>
          </div>
          {data.billing.startsWith("https://") && (
            <a href={data.billing} target="_blank" rel="noopener noreferrer">
              Open billing portal ↗
            </a>
          )}
          <label>
            Plan · tracking only
            <select
              value={s.plan}
              onChange={(e) => change({ plan: e.target.value })}
            >
              {["Pilot", "Basic", "Pro", "Multi-device"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {data.styles.map((x) => (
            <label key={x.id}>
              <input
                type="checkbox"
                checked={!s.disabled.includes(x.id)}
                onChange={(e) =>
                  change({
                    disabled: e.target.checked
                      ? s.disabled.filter((i) => i !== x.id)
                      : [...s.disabled, x.id],
                  })
                }
              />{" "}
              {x.name}
            </label>
          ))}
          <button className="gold" onClick={() => run("", s)}>
            Save changes
          </button>
          <div className="eyebrow">Devices</div>
          {data.devices.map((d) => (
            <div className="row justify-between" key={d.id}>
              {d.name}
              {d.enabled
                ? d.id !== "local" && (
                    <button
                      onClick={() =>
                        run("/devices/" + d.id, undefined, "DELETE")
                      }
                    >
                      Revoke
                    </button>
                  )
                : "Revoked"}
            </div>
          ))}
          <input
            placeholder="Device label"
            value={device}
            onChange={(e) => name(e.target.value)}
          />
          <button
            className="outlined"
            disabled={!device.trim()}
            onClick={() => run("/devices", { name: device })}
          >
            Register this browser
          </button>
        </>
      )}
      {error && <p role="status">{error}</p>}
    </div>
  );
}
