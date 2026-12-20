self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    event.request.method !== "GET" ||
    !url.pathname.startsWith("/styles/")
  )
    return;
  event.respondWith(
    caches.open("catalogue-v1").then(async (cache) => {
      try {
        const res = await fetch(event.request);
        if (res.ok) await cache.put(event.request, res.clone());
        return res;
      } catch {
        return (await cache.match(event.request)) || Response.error();
      }
    }),
  );
});
