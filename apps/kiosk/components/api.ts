export const angles = ["front", "left", "right", "back"] as const;
export type Angle = (typeof angles)[number];
export type Style = {
  id: string;
  name: string;
  description: string;
  fade: string;
  minimum: number;
  instructions: string;
  thumbnail: string;
  textures: string[];
  family: string;
};
export type Catalog = {
  brand: string;
  styles: Style[];
  retention: number;
  provider: "openai" | "flux" | "local";
  configured: boolean;
  demo: boolean;
};
export type Session = {
  id: string;
  token: string;
  expires: number;
  demo: boolean;
  name: string;
};
export type Shot = { angle: Angle; url: string; quality: number };
const target = process.env.NEXT_PUBLIC_PAGES;
export const pages = target === "1" || target === "vercel";
export const base = target === "1" ? "/barber-mirror" : "";
export const root = pages ? base : process.env.NEXT_PUBLIC_API_URL || "";
export async function catalogue(): Promise<Catalog> {
  if (!pages) return api<Catalog>("styles");
  const response = await fetch(base + "/catalogue.json");
  if (!response.ok) throw Error("Demo unavailable");
  return response.json();
}
export function headers(s?: Session) {
  return {
    "X-Device": localStorage.getItem("device") || "",
    ...(s ? { Authorization: "Bearer " + s.token } : {}),
  };
}
export async function api<T>(
  path: string,
  s?: Session,
  body?: unknown,
  method?: string,
  extra?: Record<string, string>,
): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(
    root +
      "/v1/" +
      (s && !path.startsWith("jobs/") ? "sessions/" + s.id + "/" : "") +
      path,
    {
      method: method || (body ? "POST" : "GET"),
      cache: "no-store",
      headers: {
        ...headers(s),
        ...(!form && body ? { "Content-Type": "application/json" } : {}),
        ...extra,
      },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Connection failed. Try again.",
    );
  return data;
}
export function destroy(s: Session) {
  return fetch(root + "/v1/sessions/" + s.id, {
    headers: headers(s),
    method: "DELETE",
    keepalive: true,
  })
    .then((r) => r.ok || r.status === 401)
    .catch(() => false);
}
export const wrap = (n: number, total: number) => (n + total) % total;
