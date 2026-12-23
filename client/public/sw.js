/* F93 Quiz service worker: offline play once the app has been opened one time. */
const VERSION = "f93-v2";
const SHELL = `${VERSION}-shell`;
const RUNTIME = `${VERSION}-runtime`;
const SHELL_URLS = ["/", "/theme-init.js", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];

async function precacheShell() {
  const cache = await caches.open(SHELL);
  await cache.addAll(SHELL_URLS);
  // Also cache the hashed JS/CSS that index.html points to, so the quiz (and its bundled questions) works offline.
  try {
    const response = await fetch("/", { cache: "no-store" });
    const html = await response.clone().text();
    await cache.put("/", response);
    const found = new Set(html.match(/\/assets\/[^"'\s)]+/g) || []);
    // The entry script names the lazy chunks (carousel, dialogs…): cache those too, except the 3D library.
    for (const url of [...found].filter((item) => item.endsWith(".js"))) {
      try {
        const code = await (await fetch(url)).text();
        for (const match of code.match(/assets\/[\w.-]+\.(?:js|css)/g) || []) found.add(`/${match}`);
      } catch {
        // ignore: cached on first use instead
      }
    }
    const runtime = await caches.open(RUNTIME);
    const assets = [...found].filter((url) => !/\/(three|supabase|HeroScene)-/.test(url));
    await Promise.all(assets.map((url) => runtime.add(url).catch(() => undefined)));
  } catch {
    // Offline during install: the shell above is enough to retry later.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Pages: network first, cached app shell when offline (every route is the same single-page app).
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          if (response.ok) caches.open(SHELL).then((cache) => cache.put("/", copy));
          return response;
        })
        .catch(() => caches.match("/", { ignoreSearch: true })),
    );
    return;
  }

  // Hashed build files and icons: cache first.
  if (url.origin === self.location.origin && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/"))) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(RUNTIME).then((cache) => cache.put(request, copy));
        }
        return response;
      })),
    );
    return;
  }

  // Google Fonts: serve from cache, refresh in the background.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      caches.open(RUNTIME).then((cache) => cache.match(request).then((cached) => {
        const network = fetch(request).then((response) => {
          cache.put(request, response.clone());
          return response;
        }).catch(() => cached);
        return cached || network;
      })),
    );
  }
  // Everything else (Supabase, analytics) goes straight to the network.
});
