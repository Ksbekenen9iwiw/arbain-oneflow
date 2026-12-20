// OneFlow service worker. PRECACHE and VERSION are prepended by the server.
// The router owns JSON snapshots and writes, even before the first activation.
const STATIC = `oneflow-static-${VERSION}`;
const PAGES = "oneflow-snapshots";
const SKIP = /^\/(login|logout|assistant|sync|team|account|sw\.js|manifest\.webmanifest)(\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key === "oneflow-pages" ||
              (key.startsWith("oneflow-static-") && key !== STATIC))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function navigate(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    if (self.navigator.onLine !== false)
      return await fetch(request, { signal: controller.signal });
  } catch (error) {
    if (request.signal.aborted) throw error;
  } finally {
    clearTimeout(timer);
  }
  // The router restores the requested URL after booting from this shell.
  const home = await caches.match("/", { cacheName: PAGES, ignoreVary: true });
  return home || new Response("Halaman belum tersimpan. Buka OneFlow saat terhubung.", {
    status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function fromStatic(request) {
  const cache = await caches.open(STATIC);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || SKIP.test(url.pathname)) return;
  if (url.pathname.startsWith("/static/")) event.respondWith(fromStatic(request));
  else if (request.mode === "navigate" &&
    /^\/($|customers\/|products\/|activities\/|orders\/|stock\/|samples\/|attention\/)/.test(url.pathname)
    && !url.searchParams.has("format"))
    event.respondWith(navigate(request));
});
