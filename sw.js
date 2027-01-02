const CACHE_NAME = "nestknot-shell-v60";

const CORE_ASSETS = [
    "./",
    "./index.html",
    "./manifest.json",
    "./assets/logo-192.png",
    "./assets/logo-512.png",
    "./assets/nestvaca-logo.png",
    "./assets/timeline/cozy.png",
    "./assets/timeline/beach.png",
    "./assets/timeline/garden.png",
    "./assets/timeline/birthday.png",
    "./assets/timeline/travel.png",
    "./assets/timeline/picnic.png",
    "./assets/timeline/wedding.png",
    "./assets/timeline/pet.png",
    "./assets/timeline/milestone.png",
    "./css/style.css",
    "./css/style-detail.css",
    "./css/style-studios.css",
    "./css/style-creator.css",
    "./js/main.js",
    "./js/firebase.js",
    "./js/state.js",
    "./js/auth.js",
    "./js/ui-core.js",
    "./js/data-catalog.js",
    "./js/life-stage.js",
    "./js/rules-engine.js",
    "./js/appointments.js",
    "./js/visual-charts.js",
    "./js/avatars.js",
    "./js/modules/dashboard/dashboard.js",
    "./js/modules/dashboard/dashboard-detail.js",
    "./js/modules/dashboard/dashboard-creator.js",
    "./js/modules/planner.js",
    "./js/modules/celebrations.js",
    "./js/modules/people.js",
    "./js/modules/meals.js",
    "./js/modules/health.js",
    "./js/modules/school.js",
    "./js/modules/work/work.js",
    "./js/modules/work/work-detail.js",
    "./js/modules/work/work-creator.js",
    "./js/modules/work/work-studios.js",
    "./js/modules/money.js",
    "./js/modules/home-manager.js",
    "./js/modules/notes-goals/notes-goals.js",
    "./js/modules/notes-goals/notes-goals-detail.js",
    "./js/modules/notes-goals/notes-goals-creator.js",
    "./js/modules/pet-care.js",
    "./js/modules/baby-care/baby-care.js",
    "./js/modules/baby-care/baby-care-detail.js",
    "./js/modules/baby-care/baby-care-creator.js",
    "./js/nestvaca-bridge.js",
    "./nestvaca/index.html",
    "./nestvaca/style.css",
    "./nestvaca/main.js",
    "./nestvaca/trip-planner.js",
    "./nestvaca/trip-planner-creator.js",
    "./nestvaca/trip-planner-detail.js",
    "./nestvaca/trip-dashboard.js",
    "./nestvaca/trip-security.js",
    "./nestvaca/trip-weather.js",
    "./nestvaca/trip-spotlight.js",
    "./nestvaca/trip-booki.js",
    "./nestvaca/trip-checklist.js",
    "./nestvaca/trip-budget-estimator.js",
    "./nestvaca/trip-budget-estimator-creator.js",
    "./nestvaca/trip-budget-estimator-detail.js",
    "./nestvaca/trip-timeline-engine.js",
    "./nestvaca/trip-mapify.js"
];

const STATIC_CDN_HOSTS = [
    "cdn.tailwindcss.com",
    "cdn.jsdelivr.net",
    "cdnjs.cloudflare.com",
    "unpkg.com",
    "www.gstatic.com",
    "fonts.googleapis.com",
    "fonts.gstatic.com"
];

const BYPASS_HOSTS = [
    "firestore.googleapis.com",
    "identitytoolkit.googleapis.com",
    "securetoken.googleapis.com",
    "firebaseinstallations.googleapis.com",
    "api.open-meteo.com",
    "geocoding-api.open-meteo.com"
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

    // Let Firebase live data, auth, and live weather handle their own network/IndexedDB sync
    if (BYPASS_HOSTS.some((host) => url.hostname.includes(host))) {
        return;
    }

    // Same-origin NestKnot & NestVaca files: Network-first so GitHub updates show up right away,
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
                    const exact = await caches.match(event.request);
                    if (exact) return exact;

                    const noQuery = await caches.match(event.request, { ignoreSearch: true });
                    if (noQuery) return noQuery;

                    if (event.request.mode === "navigate") {
                        if (url.pathname.includes("/nestvaca/")) {
                            return caches.match("./nestvaca/index.html");
                        }
                        return caches.match("./index.html");
                    }
                    return Response.error();
                })
        );
        return;
    }

    // Static UI libraries, Leaflet, jsPDF & fonts: Cache-first for fast offline launch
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
