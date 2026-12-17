const CACHE_NAME = "nestknot-shell-v5";

const CORE_ASSETS = [
    "./",
    "./index.html",
    "./manifest.json",
    "./assets/logo-192.png",
    "./assets/logo-512.png",
    "./css/style.css",
    "./css/style-detail.css",
    "./css/style-creator.css",
    "./js/main.js",
    "./js/firebase.js",
    "./js/state.js",
    "./js/auth.js",
    "./js/ui-core.js"
];

const STATIC_CDN_HOSTS = [
    "cdn.tailwindcss.com",
    "cdn.jsdelivr.net",
    "www.gstatic.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com"
];

const BYPASS_HOSTS = [
    "firestore.googleapis.com",
    "identitytoolkit.googleapis.com",
    "securetoken.googleapis.com",
    "firebaseinstallations.googleapis.com",
    "api.open-meteo.com"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
        )
    );
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);

    // Let Firebase live data, auth, and weather handle their own network/IndexedDB sync
    if (BYPASS_HOSTS.some((host) => url.hostname.includes(host))) {
        return;
    }

    // Same-origin NestKnot files: Network-first so GitHub updates show up right away,
    // falling back to the saved offline copy when there is no internet.
    if (url.origin === self.location.origin) {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                    }
                    return response;
                })
                .catch(async () => {
                    const cached = await caches.match(event.request);
                    if (cached) return cached;
                    if (event.request.mode === "navigate") {
                        return caches.match("./index.html");
                    }
                    return Response.error();
                })
        );
        return;
    }

    // Static UI libraries & fonts: Cache-first for fast offline launch
    if (STATIC_CDN_HOSTS.some((host) => url.hostname === host)) {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                if (cached) return cached;
                return fetch(event.request).then((response) => {
                    if (response && (response.ok || response.type === "opaque")) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                    }
                    return response;
                });
            })
        );
    }
});
