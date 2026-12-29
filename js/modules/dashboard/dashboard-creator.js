// ============================================================================
// NestKnot — Home Dashboard Modals, Firestore Actions, Drag-Drop & Live Motion
// Exports: stopDashTimersAndDrag, maybeFetchWeather, bindHeroImageLoader,
//          bindDashboardEvents
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
    updateDoc,
    serverTimestamp
} from "../../firebase.js";

import {
    DASHBOARD_WIDGETS,
    DASHBOARD_PRESETS,
    getWeatherMeta
} from "../../data-catalog.js";

import {
    state,
    saveUserPrefs,
    setActiveProfile,
    getProfileById,
    setPendingDeepLink,
    escapeHtml
} from "../../state.js";

import {
    recordMedicationCompletion,
    evaluateCustomRules
} from "../../rules-engine.js";

import {
    openModal,
    closeModal,
    openQuickAddModal,
    openLifeInboxDrawer,
    openNotificationsDrawer,
    showToast,
    createSparkleAnimation
} from "../../ui-core.js";

import {
    renderKawaiiIcon
} from "../../avatars.js";

import {
    isAppointmentTask,
    openAppointmentWrapUpModal
} from "../../appointments.js";

import {
    getActiveNapState,
    fmtMMSS
} from "../baby-care/baby-care.js";

import {
    dashStore,
    WIDGET_SIZE_OPTIONS,
    WIDGET_TINT_OPTIONS,
    COLS_BY_SIZE,
    WIDGET_KW_ICON,
    getCurrentTimePeriod,
    getDashboardGridSettings,
    getScrapbookPools,
    normalizeWidgetsList,
    getNormalizedWidgetsConfig,
    saveLayoutForActivePreset,
    autoBalanceVisibleRows,
    renderDashboard
} from "./dashboard.js";

import {
    renderWeatherCardContent,
    renderSevenDayForecastStrip,
    renderKawaiiLocationPinIcon,
    renderScrapbookInnerMarkup
} from "./dashboard-detail.js";

let dashNapTickerInterval = null;
let dashScrapbookInterval = null;
let dashKitchenMarqueeRaf = null;
let dashKitchenVisibilityObserver = null;
let dashKitchenResizeObserver = null;
let dashDragAbortController = null;

// ============================================================================
// CLEANUP & TIMERS
// ============================================================================

export function stopDashTimersAndDrag() {
    if (dashNapTickerInterval) {
        clearInterval(dashNapTickerInterval);
        dashNapTickerInterval = null;
    }
    if (dashScrapbookInterval) {
        clearInterval(dashScrapbookInterval);
        dashScrapbookInterval = null;
    }
    if (dashKitchenMarqueeRaf !== null) {
        cancelAnimationFrame(dashKitchenMarqueeRaf);
        dashKitchenMarqueeRaf = null;
    }
    if (dashKitchenVisibilityObserver) {
        dashKitchenVisibilityObserver.disconnect();
        dashKitchenVisibilityObserver = null;
    }
    if (dashKitchenResizeObserver) {
        dashKitchenResizeObserver.disconnect();
        dashKitchenResizeObserver = null;
    }
    if (dashDragAbortController) {
        dashDragAbortController.abort();
        dashDragAbortController = null;
    }
    document.querySelectorAll(".dash-drag-ghost").forEach((el) => el.remove());
}

// ============================================================================
// FIRESTORE QUICK ACTIONS (WATER +1, MEAL EATEN, PILLBOX)
// ============================================================================

async function toggleDashboardMealEaten(profileId, weekId, dayKey, slotKey, nextVal) {
    if (!profileId || !state.householdId || !state.userId) return;
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const prevCheckins = existing.mealCheckins || {};
    const dayMap = { ...(prevCheckins[dayKey] || {}), [slotKey]: Boolean(nextVal) };
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    state.healthLogs[docId] = {
        ...existing,
        profileId,
        weekId,
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap }
    };

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap },
        updatedAt: serverTimestamp()
    }, { merge: true });
}

async function quickIncrementDashboardWater(profile, weekId, dayKey, waterGoal) {
    if (!profile || !state.householdId || !state.userId) return 0;
    const docId = `${profile.id}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    const cur = Number((existing.weeklyLog || {})[dayKey]?.waterIntake) || 0;
    const cap = Math.max((waterGoal || 8) + 8, 24);
    const nextVal = Math.min(cap, cur + 1);

    const prevHyd = existing.hydrationLogs || {};
    const dayHyd = [...(prevHyd[dayKey] || [])];
    dayHyd.push({
        id: `hyd_${Date.now()}`,
        kind: "water",
        amount: 1,
        timeOfDay: getCurrentTimePeriod(),
        loggedAt: new Date().toISOString()
    });

    const nextWeekly = {
        ...(existing.weeklyLog || {}),
        [dayKey]: { ...((existing.weeklyLog || {})[dayKey] || {}), waterIntake: nextVal }
    };

    state.healthLogs[docId] = {
        ...existing,
        profileId: profile.id,
        weekId,
        weeklyLog: nextWeekly,
        hydrationLogs: { ...prevHyd, [dayKey]: dayHyd }
    };

    await setDoc(targetRef, {
        profileId: profile.id,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        weeklyLog: nextWeekly,
        hydrationLogs: { ...prevHyd, [dayKey]: dayHyd },
        updatedAt: serverTimestamp()
    }, { merge: true });

    return nextVal;
}

async function toggleDashboardPillboxSlot(profile, weekId, dayKey, slotId) {
    if (!profile || !state.householdId || !state.userId) return false;
    const docId = `${profile.id}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    const prevPb = existing.pillbox || {};
    const dayPb = { ...(prevPb[dayKey] || {}) };
    const nextVal = !Boolean(dayPb[slotId]);
    dayPb[slotId] = nextVal;

    const nextPillbox = { ...prevPb, [dayKey]: dayPb };
    state.healthLogs[docId] = {
        ...existing,
        profileId: profile.id,
        weekId,
        pillbox: nextPillbox
    };

    await setDoc(targetRef, {
        profileId: profile.id,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        pillbox: nextPillbox,
        updatedAt: serverTimestamp()
    }, { merge: true });

    return nextVal;
}

// ============================================================================
// HERO ART LOADER & LIVE WEATHER (OPEN-METEO)
// ============================================================================

export function bindHeroImageLoader(container) {
    const heroEl = container.querySelector("#dash-daily-hero");
    const img = container.querySelector("#hero-bg-img");
    if (!heroEl || !img) return;

    const baseSrc = img.dataset.baseSrc || "";
    const fallbacks = baseSrc ? [`${baseSrc}.jpg`, `${baseSrc}.jpeg`] : [];
    let attemptIdx = 0;

    const markReady = () => {
        heroEl.classList.remove("hero-art-fallback");
        heroEl.classList.add("hero-art-ready");
    };

    const handleError = () => {
        if (attemptIdx < fallbacks.length) {
            img.src = fallbacks[attemptIdx++];
            return;
        }
        img.style.display = "none";
        heroEl.classList.remove("hero-art-ready");
        heroEl.classList.add("hero-art-fallback");
    };

    img.addEventListener("load", markReady);
    img.addEventListener("error", handleError);

    if (img.complete) {
        if (img.naturalWidth > 0) markReady();
        else handleError();
    }
}

async function resolveCityNameFromCoords(lat, lon) {
    try {
        const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1`,
            { headers: { "Accept-Language": "en" } }
        );
        if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const localName = addr.city || addr.town || addr.village || addr.suburb || addr.hamlet || addr.municipality || addr.neighbourhood || addr.county || "";
            const isoRegion = (addr["ISO3166-2-lvl4"] || "").split("-")[1] || "";
            const region = isoRegion || addr.state || "";
            if (localName && region && localName !== region) return `${localName}, ${region}`;
            if (localName) return localName;
        }
    } catch (_) { /* ignore */ }

    try {
        const res2 = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`
        );
        if (res2.ok) {
            const data2 = await res2.json();
            const localName = data2.locality || data2.city || data2.principalSubdivision || "";
            const regionCode = (data2.principalSubdivisionCode || "").split("-")[1] || "";
            if (localName && regionCode && localName !== data2.principalSubdivision) return `${localName}, ${regionCode}`;
            if (localName) return localName;
        }
    } catch (_) { /* ignore */ }

    return "Local Area";
}

function updateWeatherDOMInPlace(container, navigate) {
    if (state.activeView !== "home") return;
    const card = container.querySelector("#dash-weather-card");
    if (card) card.innerHTML = renderWeatherCardContent();
    const forecastBody = container.querySelector("#dash-weather-forecast-body");
    if (forecastBody) forecastBody.innerHTML = renderSevenDayForecastStrip();
    bindWeatherCardButtons(container, navigate);
}

export async function maybeFetchWeather(container, navigate) {
    const lat = state.userPrefs.weatherLat;
    const lon = state.userPrefs.weatherLon;
    if (lat === null || lat === undefined || lon === null || lon === undefined) return;

    const key = `${lat}_${lon}`;
    const savedCity = (state.userPrefs.weatherCity || "").trim();
    const needsCityUpgrade = !savedCity || savedCity === "My Location" || savedCity === "Local Area";
    const hasSevenDayData = Array.isArray(state.weather?.forecast) && state.weather.forecast.length >= 7 && state.weather?.humidity !== undefined;

    const isFresh = !needsCityUpgrade
        && hasSevenDayData
        && state.weather?.fetchedAt
        && (Date.now() - state.weather.fetchedAt < 15 * 60 * 1000)
        && dashStore.lastWeatherFetchKey === key;

    if (isFresh || dashStore.isFetchingWeather) return;

    dashStore.isFetchingWeather = true;
    dashStore.lastWeatherFetchKey = key;

    try {
        let resolvedCity = savedCity;
        if (needsCityUpgrade) {
            resolvedCity = await resolveCityNameFromCoords(lat, lon);
            if (resolvedCity && resolvedCity !== savedCity) {
                state.userPrefs.weatherCity = resolvedCity;
                saveUserPrefs({ weatherCity: resolvedCity });
            }
        }

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,wind_speed_10m_max,sunrise,sunset&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("Weather service unavailable");
        const data = await res.json();

        const cur = data.current || {};
        const code = cur.weather_code ?? 0;
        const isDay = cur.is_day ?? 1;
        const meta = getWeatherMeta(code, isDay);
        const daily = data.daily || {};
        const forecast = [];

        if (Array.isArray(daily.time)) {
            for (let i = 0; i < Math.min(7, daily.time.length); i++) {
                const dObj = new Date(daily.time[i] + "T00:00:00");
                const dayCode = daily.weather_code?.[i] ?? 0;
                const dayMeta = getWeatherMeta(dayCode, 1);
                forecast.push({
                    dayName: dObj.toLocaleDateString(undefined, { weekday: "short" }),
                    dateLabel: dObj.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
                    icon: dayMeta.icon,
                    label: dayMeta.label,
                    code: dayCode,
                    max: daily.temperature_2m_max?.[i] ?? 70,
                    min: daily.temperature_2m_min?.[i] ?? 55,
                    rainChance: daily.precipitation_probability_max?.[i] ?? 0,
                    uvMax: daily.uv_index_max?.[i] ?? 0,
                    windMax: daily.wind_speed_10m_max?.[i] ?? 0,
                    sunrise: daily.sunrise?.[i] || "",
                    sunset: daily.sunset?.[i] || ""
                });
            }
        }

        state.weather = {
            city: resolvedCity || "Local Area",
            temp: cur.temperature_2m ?? 70,
            feelsLike: cur.apparent_temperature ?? cur.temperature_2m ?? 70,
            humidity: cur.relative_humidity_2m ?? 50,
            windSpeed: cur.wind_speed_10m ?? 0,
            rainChance: cur.precipitation_probability ?? forecast[0]?.rainChance ?? 0,
            code,
            isDay,
            label: meta.label,
            icon: meta.icon,
            themeClass: meta.themeClass,
            forecast,
            fetchedAt: Date.now()
        };

        updateWeatherDOMInPlace(container, navigate);
    } catch (err) {
        console.warn("Weather fetch skipped:", err.message);
    } finally {
        dashStore.isFetchingWeather = false;
    }
}

function openWeatherCityModal(container, navigate) {
    const currentCityInput = state.userPrefs.weatherCity && state.userPrefs.weatherCity !== "My Location"
        ? state.userPrefs.weatherCity
        : "";

    openModal("Set Weather Location", `
        <div class="space-y-4">
            <button type="button" id="modal-gps-btn" class="btn-secondary w-full py-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-2">
                ${renderKawaiiLocationPinIcon("!w-5 !h-5")}
                <span>Detect My City Automatically</span>
            </button>

            <div class="relative flex items-center py-1">
                <div class="flex-1 border-t app-border"></div>
                <span class="px-3 text-xs muted-text font-semibold">OR SEARCH CITY</span>
                <div class="flex-1 border-t app-border"></div>
            </div>

            <form id="city-search-form" class="flex gap-2">
                <input id="city-search-input" required class="app-input flex-1 px-4 py-2.5 rounded-full text-sm" placeholder="e.g., La Puente, Tokyo, London" value="${escapeHtml(currentCityInput)}">
                <button type="submit" class="btn-primary px-5 rounded-full text-sm">Find</button>
            </form>

            <div id="city-results" class="space-y-2"></div>
        </div>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#modal-gps-btn")?.addEventListener("click", () => {
                detectBrowserWeather(container, navigate);
                closeModal();
            });

            bodyEl.querySelector("#city-search-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const q = bodyEl.querySelector("#city-search-input")?.value.trim();
                const resEl = bodyEl.querySelector("#city-results");
                if (!q || !resEl) return;

                resEl.innerHTML = `<p class="text-xs muted-text text-center py-2">Searching cities...</p>`;
                try {
                    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`);
                    const json = await r.json();
                    const list = json.results || [];
                    if (list.length === 0) {
                        resEl.innerHTML = `<p class="text-xs muted-text text-center py-2">No cities found. Try another spelling.</p>`;
                        return;
                    }
                    resEl.innerHTML = list.map((c, i) => `
                        <button type="button" data-city-idx="${i}" class="subtle-card gaze-target w-full text-left px-4 py-2.5 transition-all">
                            <p class="text-sm font-bold">${escapeHtml(c.name)}</p>
                            <p class="text-xs muted-text">${escapeHtml([c.admin1, c.country].filter(Boolean).join(", "))}</p>
                        </button>
                    `).join("");

                    resEl.querySelectorAll("[data-city-idx]").forEach((btn) => {
                        btn.addEventListener("click", async () => {
                            const picked = list[Number(btn.dataset.cityIdx)];
                            if (!picked) return;
                            const label = picked.admin1 && picked.country_code === "US"
                                ? `${picked.name}, ${picked.admin1}`
                                : picked.name;
                            state.weather = null;
                            dashStore.lastWeatherFetchKey = "";
                            await saveUserPrefs({
                                weatherCity: label,
                                weatherLat: picked.latitude,
                                weatherLon: picked.longitude
                            });
                            closeModal();
                            showToast(`Weather set to ${label}`, "success");
                            maybeFetchWeather(container, navigate);
                        });
                    });
                } catch (_) {
                    resEl.innerHTML = `<p class="text-xs text-rose-400 text-center py-2">Could not search right now.</p>`;
                }
            });
        }
    });
}

function detectBrowserWeather(container, navigate) {
    if (!navigator.geolocation) {
        showToast("Browser location not supported. Please set your city manually.", "warning");
        openWeatherCityModal(container, navigate);
        return;
    }
    showToast("Detecting your exact city...", "info");
    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(5));
            const lon = Number(pos.coords.longitude.toFixed(5));
            const accuracyMeters = Number(pos.coords.accuracy) || 0;
            const realCityName = await resolveCityNameFromCoords(lat, lon);
            state.weather = null;
            dashStore.lastWeatherFetchKey = "";
            await saveUserPrefs({
                weatherCity: realCityName,
                weatherLat: lat,
                weatherLon: lon
            });
            if (accuracyMeters > 5000) {
                showToast(`Set to ${realCityName} (approximate desktop IP location — use Search City to pin your exact town)`, "info");
            } else {
                showToast(`Weather updated for ${realCityName}`, "success");
            }
            maybeFetchWeather(container, navigate);
        },
        () => {
            showToast("Location permission denied. You can search for your city instead.", "warning");
            openWeatherCityModal(container, navigate);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
}

function toggleSevenDayForecast(container, forceState = null) {
    dashStore.isForecastExpanded = forceState !== null ? forceState : !dashStore.isForecastExpanded;
    const drawer = container.querySelector("#weather-forecast-drawer");
    const chevron = container.querySelector("#weather-7day-chevron");
    const btn = container.querySelector("#weather-7day-toggle-btn");
    drawer?.classList.toggle("is-open", dashStore.isForecastExpanded);
    if (chevron) chevron.textContent = dashStore.isForecastExpanded ? "▴" : "▾";
    if (btn) btn.setAttribute("aria-expanded", dashStore.isForecastExpanded ? "true" : "false");
}

function bindWeatherCardButtons(container, navigate) {
    container.querySelector("#weather-detect-btn")?.addEventListener("click", () => detectBrowserWeather(container, navigate));
    container.querySelector("#weather-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
    container.querySelector("#forecast-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
    container.querySelector("#weather-7day-toggle-btn")?.addEventListener("click", () => toggleSevenDayForecast(container));
    container.querySelector("#forecast-close-btn")?.addEventListener("click", () => toggleSevenDayForecast(container, false));
}

// ============================================================================
// KITCHEN PULSE RIGHT-TO-LEFT LIVE GLIDE (MOBILE GPU-SAFE & OFFSCREEN PAUSE)
// ============================================================================

function initKitchenPulseMarquee(container) {
    const root = container.querySelector("#dash-kitchen-pulse-root");
    if (!root) return;

    const viewports = Array.from(root.querySelectorAll("[data-kitchen-marquee]"));
    if (viewports.length === 0) return;

    let isKitchenInView = true;

    const tracks = viewports.map((vp) => {
        const setA = vp.querySelector('[data-marquee-set="a"]');
        const setB = vp.querySelector('[data-marquee-set="b"]');
        const speed = Math.max(0.2, parseFloat(vp.dataset.marqueeSpeed) || 0.48);
        const startScroll = vp.scrollLeft || 0;

        const meta = {
            vp,
            setA,
            hasLoop: Boolean(setB),
            speed,
            hovered: false,
            dragging: false,
            manualPauseUntil: 0,
            pos: startScroll,
            lastWrittenPx: Math.round(startScroll),
            loopWidth: 0,
            maxScroll: 0,
            dragStartX: 0,
            dragStartScroll: 0,
            movedDuringDrag: false
        };

        vp.addEventListener("mouseenter", () => { meta.hovered = true; });
        vp.addEventListener("mouseleave", () => { meta.hovered = false; });

        vp.addEventListener("touchstart", () => {
            meta.dragging = true;
            meta.manualPauseUntil = Date.now() + 2600;
        }, { passive: true });

        vp.addEventListener("touchend", () => {
            meta.dragging = false;
            meta.pos = vp.scrollLeft;
            meta.lastWrittenPx = Math.round(meta.pos);
            meta.manualPauseUntil = Date.now() + 2200;
        }, { passive: true });

        vp.addEventListener("wheel", () => {
            meta.pos = vp.scrollLeft;
            meta.lastWrittenPx = Math.round(meta.pos);
            meta.manualPauseUntil = Date.now() + 2000;
        }, { passive: true });

        vp.addEventListener("pointerdown", (e) => {
            if (e.pointerType !== "mouse" || e.button !== 0) return;
            meta.dragging = true;
            meta.movedDuringDrag = false;
            meta.dragStartX = e.clientX;
            meta.dragStartScroll = vp.scrollLeft;
            vp.classList.add("is-sliding");
        });

        vp.addEventListener("pointermove", (e) => {
            if (!meta.dragging || e.pointerType !== "mouse") return;
            const dx = e.clientX - meta.dragStartX;
            if (Math.abs(dx) > 5) {
                meta.movedDuringDrag = true;
            }
            const nextLeft = Math.round(meta.dragStartScroll - dx);
            vp.scrollLeft = nextLeft;
            meta.pos = nextLeft;
            meta.lastWrittenPx = nextLeft;
        });

        const endMouseDrag = () => {
            if (!meta.dragging) return;
            meta.dragging = false;
            vp.classList.remove("is-sliding");
            meta.pos = vp.scrollLeft;
            meta.lastWrittenPx = Math.round(meta.pos);
            meta.manualPauseUntil = Date.now() + 1800;
            if (meta.movedDuringDrag) {
                setTimeout(() => { meta.movedDuringDrag = false; }, 120);
            }
        };

        vp.addEventListener("pointerup", endMouseDrag);
        vp.addEventListener("pointercancel", endMouseDrag);
        vp.addEventListener("pointerleave", endMouseDrag);

        vp.addEventListener("click", (e) => {
            if (meta.movedDuringDrag) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        }, true);

        return meta;
    });

    const measureTracks = () => {
        for (const t of tracks) {
            t.loopWidth = t.setA ? t.setA.offsetWidth : 0;
            t.maxScroll = Math.max(0, t.vp.scrollWidth - t.vp.clientWidth);
        }
    };
    measureTracks();

    if (typeof ResizeObserver !== "undefined") {
        dashKitchenResizeObserver = new ResizeObserver(() => measureTracks());
        dashKitchenResizeObserver.observe(root);
        tracks.forEach((t) => dashKitchenResizeObserver.observe(t.vp));
    }

    if (typeof IntersectionObserver !== "undefined") {
        dashKitchenVisibilityObserver = new IntersectionObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            isKitchenInView = entry.isIntersecting;
            if (isKitchenInView) {
                measureTracks();
            }
        }, { threshold: 0.05 });
        dashKitchenVisibilityObserver.observe(root);
    }

    const toggleBtn = root.querySelector("#dash-kitchen-marquee-toggle");
    toggleBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        dashStore.kitchenMarqueePaused = !dashStore.kitchenMarqueePaused;
        toggleBtn.innerHTML = `
            <span class="w-1.5 h-1.5 rounded-full ${dashStore.kitchenMarqueePaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
            <span>${dashStore.kitchenMarqueePaused ? "Paused" : "Live Glide"}</span>
        `;
    });

    let lastStepTs = performance.now();
    const tick = (now) => {
        if (state.activeView !== "home" || !document.body.contains(root)) {
            dashKitchenMarqueeRaf = null;
            return;
        }

        const isMobile = window.innerWidth <= 768;
        const minFrameMs = isMobile ? 32 : 16;
        const elapsed = now - lastStepTs;

        if (elapsed >= minFrameMs) {
            const dt = Math.min(64, elapsed);
            lastStepTs = now;

            if (isKitchenInView && !document.hidden && !dashStore.kitchenMarqueePaused) {
                const nowMs = Date.now();
                for (const t of tracks) {
                    if (t.hovered || t.dragging || nowMs < t.manualPauseUntil) continue;
                    if (t.maxScroll <= 6) continue;

                    t.pos += t.speed * (dt / 16.67);
                    if (t.hasLoop && t.loopWidth > 0) {
                        const gapOffset = t.vp.classList.contains("kitchen-nextup-viewport") ? 8 : 10;
                        if (t.pos >= t.loopWidth + gapOffset) {
                            t.pos -= (t.loopWidth + gapOffset);
                        }
                    } else if (t.pos >= t.maxScroll) {
                        t.pos = 0;
                    }

                    const intPx = Math.floor(t.pos);
                    if (intPx !== t.lastWrittenPx) {
                        t.vp.scrollLeft = intPx;
                        t.lastWrittenPx = intPx;
                    }
                }
            }
        }

        dashKitchenMarqueeRaf = requestAnimationFrame(tick);
    };

    dashKitchenMarqueeRaf = requestAnimationFrame(tick);
}

// ============================================================================
// LONG-PRESS DRAG & DROP REORDERING FOR BENTO DASHBOARD CARDS (LOCK-AWARE)
// ============================================================================

function initDashboardBentoDrag(container) {
    const grid = container.querySelector("#dash-bento-grid");
    const banner = container.querySelector("#dash-bento-reorder-banner");
    if (!grid) return;

    dashDragAbortController = new AbortController();
    const { signal } = dashDragAbortController;

    const HOLD_MS = 380;
    const CANCEL_MOVE_PX = 10;

    let holdTimer = null;
    let pressCard = null;
    let pressPointerId = null;
    let startX = 0;
    let startY = 0;

    let isDragging = false;
    let dragCard = null;
    let dragGhost = null;
    let offsetX = 0;
    let offsetY = 0;
    let dragStartOrder = [];
    let latestClientX = 0;
    let latestClientY = 0;
    let autoScrollRaf = null;
    let suppressClickUntil = 0;

    const getDomWidgetOrder = () =>
        Array.from(grid.querySelectorAll(":scope > .dash-widget-card[data-widget-id]"))
            .map((el) => el.dataset.widgetId)
            .filter(Boolean);

    const clearHold = () => {
        if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
        }
        if (pressCard) pressCard.classList.remove("is-hold-pressing");
    };

    const stopAutoScroll = () => {
        if (autoScrollRaf !== null) {
            cancelAnimationFrame(autoScrollRaf);
            autoScrollRaf = null;
        }
    };

    const updateGhostAndReorder = (clientX, clientY) => {
        if (!isDragging || !dragCard || !dragGhost) return;
        latestClientX = clientX;
        latestClientY = clientY;

        dragGhost.style.left = `${clientX - offsetX}px`;
        dragGhost.style.top = `${clientY - offsetY}px`;

        const under = document.elementFromPoint(clientX, clientY);
        const targetCard = under?.closest?.(".dash-widget-card[data-widget-id]");
        if (!targetCard || targetCard === dragCard || targetCard.parentElement !== grid) return;

        const cards = Array.from(grid.querySelectorAll(":scope > .dash-widget-card[data-widget-id]"));
        const dragIdx = cards.indexOf(dragCard);
        const targetIdx = cards.indexOf(targetCard);
        if (dragIdx < 0 || targetIdx < 0 || dragIdx === targetIdx) return;

        if (dragIdx < targetIdx) {
            grid.insertBefore(dragCard, targetCard.nextElementSibling);
        } else {
            grid.insertBefore(dragCard, targetCard);
        }
    };

    const autoScrollLoop = () => {
        if (!isDragging) {
            autoScrollRaf = null;
            return;
        }
        const edge = 76;
        const vh = window.innerHeight;
        let dy = 0;
        if (latestClientY < edge) {
            dy = -Math.ceil((edge - latestClientY) / 5);
        } else if (latestClientY > vh - edge) {
            dy = Math.ceil((latestClientY - (vh - edge)) / 5);
        }
        if (dy !== 0) {
            window.scrollBy(0, dy);
            updateGhostAndReorder(latestClientX, latestClientY);
        }
        autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };

    const beginDrag = (card, clientX, clientY) => {
        if (state.userPrefs.layoutLocked) {
            clearHold();
            return;
        }
        clearHold();
        isDragging = true;
        dragCard = card;
        dragStartOrder = getDomWidgetOrder();
        latestClientX = clientX;
        latestClientY = clientY;

        if (navigator.vibrate) {
            try { navigator.vibrate(20); } catch (_) { /* ignore */ }
        }

        const rect = card.getBoundingClientRect();
        offsetX = Math.max(16, Math.min(rect.width - 16, clientX - rect.left));
        offsetY = Math.max(16, Math.min(rect.height - 16, clientY - rect.top));

        dragGhost = card.cloneNode(true);
        dragGhost.removeAttribute("id");
        dragGhost.classList.remove("is-hold-pressing", "stagger-box", "gaze-target");
        dragGhost.classList.add("dash-drag-ghost");
        dragGhost.style.left = `${rect.left}px`;
        dragGhost.style.top = `${rect.top}px`;
        dragGhost.style.width = `${rect.width}px`;
        dragGhost.style.height = `${rect.height}px`;
        document.body.appendChild(dragGhost);

        card.classList.add("is-drag-placeholder");
        grid.classList.add("is-reordering-bento");
        banner?.classList.remove("hidden");

        stopAutoScroll();
        autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };

    const finishDrag = async ({ cancel = false } = {}) => {
        clearHold();
        stopAutoScroll();
        pressCard = null;
        pressPointerId = null;

        if (!isDragging) return;
        const droppedCard = dragCard;
        isDragging = false;
        dragCard = null;
        suppressClickUntil = Date.now() + 450;

        if (dragGhost) {
            dragGhost.remove();
            dragGhost = null;
        }

        grid.classList.remove("is-reordering-bento");
        banner?.classList.add("hidden");
        droppedCard?.classList.remove("is-drag-placeholder");

        if (cancel) {
            const byId = new Map(
                Array.from(grid.querySelectorAll(":scope > .dash-widget-card[data-widget-id]")).map((el) => [el.dataset.widgetId, el])
            );
            dragStartOrder.forEach((id) => {
                const el = byId.get(id);
                if (el) grid.appendChild(el);
            });
            return;
        }

        const nextDomOrder = getDomWidgetOrder();
        const changed = nextDomOrder.some((id, idx) => id !== dragStartOrder[idx]);

        if (droppedCard) {
            droppedCard.classList.remove("just-reordered");
            void droppedCard.offsetWidth;
            droppedCard.classList.add("just-reordered");
            setTimeout(() => droppedCard.classList.remove("just-reordered"), 450);
        }

        if (changed) {
            const fullConfig = getNormalizedWidgetsConfig();
            const byId = new Map(fullConfig.map((w) => [w.id, w]));
            const nextConfig = [];
            const seen = new Set();

            nextDomOrder.forEach((id) => {
                if (byId.has(id) && !seen.has(id)) {
                    nextConfig.push(byId.get(id));
                    seen.add(id);
                }
            });
            fullConfig.forEach((w) => {
                if (!seen.has(w.id)) {
                    nextConfig.push(w);
                    seen.add(w.id);
                }
            });

            await saveLayoutForActivePreset(nextConfig);
            const activeLabel = DASHBOARD_PRESETS[state.userPrefs.dashboardPreset || "personal"]?.label || "Preset";
            showToast(`Saved ${activeLabel} order!`, "success");
        }
    };

    grid.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil || isDragging) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, { capture: true, signal });

    grid.addEventListener("contextmenu", (e) => {
        if (!state.userPrefs.layoutLocked && e.target.closest(".dash-widget-header, .dash-drag-grip")) {
            e.preventDefault();
        }
    }, { signal });

    grid.addEventListener("pointerdown", (e) => {
        if (state.userPrefs.layoutLocked) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
        if (e.target.closest("input, textarea, select, option, a, [data-kitchen-marquee]")) return;
        const card = e.target.closest(".dash-widget-card[data-widget-id]");
        if (!card || card.parentElement !== grid) return;

        clearHold();
        pressCard = card;
        pressPointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        card.classList.add("is-hold-pressing");

        holdTimer = setTimeout(() => {
            if (pressCard === card && !state.userPrefs.layoutLocked) {
                beginDrag(card, startX, startY);
            }
        }, HOLD_MS);
    }, { signal });

    window.addEventListener("pointermove", (e) => {
        if (isDragging) {
            updateGhostAndReorder(e.clientX, e.clientY);
            return;
        }
        if (holdTimer && pressCard && e.pointerId === pressPointerId) {
            if (Math.hypot(e.clientX - startX, e.clientY - startY) > CANCEL_MOVE_PX) {
                clearHold();
                pressCard = null;
                pressPointerId = null;
            }
        }
    }, { passive: true, signal });

    window.addEventListener("touchmove", (e) => {
        if (!isDragging || !e.touches?.length) return;
        e.preventDefault();
        updateGhostAndReorder(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false, signal });

    window.addEventListener("pointerup", () => {
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("pointercancel", (e) => {
        if (isDragging && e.pointerType === "touch") return;
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("touchend", () => {
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("touchcancel", () => {
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isDragging) finishDrag({ cancel: true });
    }, { signal });
}

// ============================================================================
// EXPERT CUSTOMIZE SPATIAL BENTO GRID MODAL
// ============================================================================

function openCustomizeDashboardModal(container, navigate) {
    const activePreset = state.userPrefs.dashboardPreset || "personal";
    const presetMeta = DASHBOARD_PRESETS[activePreset] || DASHBOARD_PRESETS.personal;

    let working = JSON.parse(JSON.stringify(getNormalizedWidgetsConfig(activePreset)));
    let workingGrid = { ...getDashboardGridSettings() };
    let filterMode = "all";

    const renderLiveBlueprint = (bodyEl) => {
        const bpEl = bodyEl.querySelector("#bento-live-blueprint");
        const countEl = bodyEl.querySelector("#bento-visible-count");
        if (!bpEl) return;

        const vis = working.filter((w) => w.visible);
        if (countEl) countEl.textContent = `${vis.length} / ${working.length} active`;

        if (vis.length === 0) {
            bpEl.innerHTML = `<p class="text-[11px] muted-text text-center py-2 w-full">No visible cards — toggle cards on below.</p>`;
            return;
        }

        bpEl.innerHTML = vis.map((w) => {
            const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
            const cols = COLS_BY_SIZE[w.size] || 6;
            const sizeMeta = WIDGET_SIZE_OPTIONS.find((s) => s.id === w.size) || WIDGET_SIZE_OPTIONS[1];
            const tintCls = w.tint && w.tint !== "default" ? `bento-bp-tint-${w.tint}` : "";
            return `
                <div class="bento-bp-chip ${tintCls}" style="grid-column: span ${cols} / span ${cols};" title="${escapeHtml(def?.title || w.id)} (${sizeMeta.label})">
                    <span class="truncate font-extrabold">${escapeHtml(def?.icon || "✨")} ${escapeHtml((def?.title || w.id).split(" ")[0])}</span>
                    <span class="opacity-75 font-bold flex-shrink-0">${sizeMeta.short}</span>
                </div>
            `;
        }).join("");
    };

    const renderList = (bodyEl) => {
        const listEl = bodyEl.querySelector("#custom-widgets-list");
        if (!listEl) return;

        renderLiveBlueprint(bodyEl);

        const indexed = working
            .map((w, idx) => ({ w, idx }))
            .filter(({ w }) => filterMode === "all" || (filterMode === "visible" ? w.visible : !w.visible));

        if (indexed.length === 0) {
            listEl.innerHTML = `<p class="text-xs muted-text text-center py-6">No cards match this filter.</p>`;
            return;
        }

        listEl.innerHTML = indexed.map(({ w, idx }) => {
            const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
            const kwIcon = WIDGET_KW_ICON[w.id] || "sparkles";
            const sizeMeta = WIDGET_SIZE_OPTIONS.find((s) => s.id === w.size) || WIDGET_SIZE_OPTIONS[1];

            return `
                <div class="bento-custom-row subtle-card p-3 space-y-2.5 ${w.visible ? "" : "opacity-65"}" data-w-idx="${idx}">
                    <div class="flex items-start justify-between gap-2.5">
                        <label class="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                            <input type="checkbox" class="app-checkbox w-vis-cb mt-0.5 flex-shrink-0" ${w.visible ? "checked" : ""}>
                            <span class="w-8 h-8 rounded-full subtle-card inline-flex items-center justify-center flex-shrink-0">
                                ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                            </span>
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-xs sm:text-sm font-extrabold truncate">${escapeHtml(def?.title || w.id)}</span>
                                    ${def?.styleTag ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full app-pill">${escapeHtml(def.styleTag)}</span>` : ""}
                                </div>
                                ${def?.desc ? `<p class="text-[11px] muted-text mt-0.5 leading-snug">${escapeHtml(def.desc)}</p>` : ""}
                            </div>
                        </label>

                        <div class="flex items-center gap-1 flex-shrink-0">
                            <button type="button" class="w-up-btn icon-btn w-7 h-7 rounded-full text-xs font-bold" ${idx === 0 ? "disabled" : ""} title="Move Up">↑</button>
                            <button type="button" class="w-down-btn icon-btn w-7 h-7 rounded-full text-xs font-bold" ${idx === working.length - 1 ? "disabled" : ""} title="Move Down">↓</button>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                        <div class="flex items-center gap-1 flex-wrap">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text mr-0.5">Width:</span>
                            ${WIDGET_SIZE_OPTIONS.map((opt) => `
                                <button
                                    type="button"
                                    data-set-size="${opt.id}"
                                    title="${escapeHtml(opt.label)} — ${escapeHtml(opt.desc)}"
                                    class="bento-size-pill ${w.size === opt.id ? "active" : ""}"
                                >${escapeHtml(opt.short)}</button>
                            `).join("")}
                            <span class="text-[10px] muted-text ml-1 hidden sm:inline">${escapeHtml(sizeMeta.desc)}</span>
                        </div>

                        <div class="flex items-center gap-1.5">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Tint:</span>
                            ${WIDGET_TINT_OPTIONS.map((t) => `
                                <button
                                    type="button"
                                    data-set-tint="${t.id}"
                                    title="${escapeHtml(t.label)} glass tint"
                                    class="bento-tint-dot ${(w.tint || "default") === t.id ? "active" : ""}"
                                    style="background:${t.swatch};"
                                ></button>
                            `).join("")}
                        </div>
                    </div>
                </div>
            `;
        }).join("");

        listEl.querySelectorAll("[data-w-idx]").forEach((row) => {
            const idx = Number(row.dataset.wIdx);
            row.querySelector(".w-vis-cb")?.addEventListener("change", (e) => {
                working[idx].visible = e.target.checked;
                renderList(bodyEl);
            });
            row.querySelectorAll("[data-set-size]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    working[idx].size = btn.dataset.setSize;
                    renderList(bodyEl);
                });
            });
            row.querySelectorAll("[data-set-tint]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    working[idx].tint = btn.dataset.setTint;
                    renderList(bodyEl);
                });
            });
            row.querySelector(".w-up-btn")?.addEventListener("click", () => {
                if (idx === 0) return;
                [working[idx - 1], working[idx]] = [working[idx], working[idx - 1]];
                renderList(bodyEl);
            });
            row.querySelector(".w-down-btn")?.addEventListener("click", () => {
                if (idx >= working.length - 1) return;
                [working[idx + 1], working[idx]] = [working[idx], working[idx + 1]];
                renderList(bodyEl);
            });
        });
    };

    openModal(`Customize Spatial Bento — ${presetMeta.label}`, `
        <div class="space-y-4">
            <div class="subtle-card p-3.5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p class="text-xs font-extrabold">Editing "${escapeHtml(presetMeta.label)}" Preset Layout</p>
                        <p class="text-[11px] muted-text">Changes save specifically to <strong>${escapeHtml(presetMeta.label)}</strong> so switching presets never resets your custom layout.</p>
                    </div>
                    <span id="bento-visible-count" class="text-[10.5px] font-extrabold px-2.5 py-1 rounded-full app-pill flex-shrink-0"></span>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t app-border">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Grid Density:</span>
                        ${[
                            { id: "cozy",     label: "Cozy" },
                            { id: "balanced", label: "Balanced" },
                            { id: "compact",  label: "Compact" }
                        ].map((d) => `
                            <button type="button" data-grid-density="${d.id}" class="bento-size-pill ${workingGrid.density === d.id ? "active" : ""}">${d.label}</button>
                        `).join("")}
                    </div>

                    <label class="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input type="checkbox" id="bento-show-top-metrics" class="app-checkbox !w-4 !h-4" ${workingGrid.showTopMetrics ? "checked" : ""}>
                        <span>Show Top 4 3D Cards</span>
                    </label>
                </div>
            </div>

            <div class="subtle-card p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Live 12-Column Desktop Blueprint</span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" id="bento-auto-balance-btn" class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full app-pill hover:brightness-110 cursor-pointer" title="Automatically balance card widths so every row fills 12 columns cleanly">✨ Auto-Balance Rows</button>
                        <button type="button" id="bento-show-all-btn" class="text-[10.5px] font-bold px-2 py-0.5 rounded-full subtle-card hover:bg-white/25 cursor-pointer">Show All</button>
                    </div>
                </div>
                <div id="bento-live-blueprint" class="bento-blueprint-grid"></div>
            </div>

            <div class="flex items-center justify-between gap-2">
                <div class="inline-flex items-center gap-1 p-1 rounded-full subtle-card text-[11px] font-bold">
                    <button type="button" data-bento-filter="all" class="px-3 py-1 rounded-full btn-primary">All (${working.length})</button>
                    <button type="button" data-bento-filter="visible" class="px-3 py-1 rounded-full muted-text">Visible</button>
                    <button type="button" data-bento-filter="hidden" class="px-3 py-1 rounded-full muted-text">Hidden</button>
                </div>
                <span class="text-[10.5px] muted-text hidden sm:inline">Tip: You can also press &amp; drag cards directly on Home</span>
            </div>

            <div id="custom-widgets-list" class="space-y-2.5 max-h-[42vh] overflow-y-auto custom-scroll pr-1"></div>

            <div class="flex flex-wrap gap-2.5 pt-2 border-t app-border">
                <button type="button" id="reset-widgets-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Reset ${escapeHtml(presetMeta.label)} Default</button>
                <button type="button" id="save-widgets-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save ${escapeHtml(presetMeta.label)} Layout</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-2xl",
        onMount: (bodyEl) => {
            renderList(bodyEl);

            bodyEl.querySelectorAll("[data-grid-density]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    workingGrid.density = btn.dataset.gridDensity || "balanced";
                    bodyEl.querySelectorAll("[data-grid-density]").forEach((b) =>
                        b.classList.toggle("active", b.dataset.gridDensity === workingGrid.density)
                    );
                });
            });

            bodyEl.querySelector("#bento-show-top-metrics")?.addEventListener("change", (e) => {
                workingGrid.showTopMetrics = e.target.checked;
            });

            bodyEl.querySelectorAll("[data-bento-filter]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    filterMode = btn.dataset.bentoFilter || "all";
                    bodyEl.querySelectorAll("[data-bento-filter]").forEach((b) => {
                        const act = b.dataset.bentoFilter === filterMode;
                        b.className = `px-3 py-1 rounded-full ${act ? "btn-primary" : "muted-text"}`;
                    });
                    renderList(bodyEl);
                });
            });

            bodyEl.querySelector("#bento-auto-balance-btn")?.addEventListener("click", () => {
                working = autoBalanceVisibleRows(working);
                renderList(bodyEl);
                showToast("Rows auto-balanced to clean 12-column spans!", "info");
            });

            bodyEl.querySelector("#bento-show-all-btn")?.addEventListener("click", () => {
                working = working.map((w) => ({ ...w, visible: true }));
                renderList(bodyEl);
            });

            bodyEl.querySelector("#reset-widgets-btn")?.addEventListener("click", () => {
                const defaultPreset = DASHBOARD_PRESETS[activePreset] || DASHBOARD_PRESETS.personal;
                working = normalizeWidgetsList(defaultPreset.widgets, activePreset);
                workingGrid = { density: "balanced", showTopMetrics: true };
                bodyEl.querySelectorAll("[data-grid-density]").forEach((b) =>
                    b.classList.toggle("active", b.dataset.gridDensity === "balanced")
                );
                const topCb = bodyEl.querySelector("#bento-show-top-metrics");
                if (topCb) topCb.checked = true;
                renderList(bodyEl);
                showToast(`Restored default ${presetMeta.label} layout (tap Save to apply)`, "info");
            });

            bodyEl.querySelector("#save-widgets-btn")?.addEventListener("click", async () => {
                await saveLayoutForActivePreset(working, {
                    dashboardGridSettings: { ...workingGrid }
                });
                closeModal();
                showToast(`Saved custom "${presetMeta.label}" Bento layout!`, "success");
                renderDashboard(container, navigate, { animate: false });
            });
        }
    });
}

// ============================================================================
// INTERACTIVE WIDGET STATE SYNCERS & MASTER EVENT BINDINGS
// ============================================================================

function syncWalletDeckDOM(root) {
    if (!root) return;
    root.querySelectorAll(".wallet-pass-card[data-wallet-pass]").forEach((card) => {
        const idx = Number(card.dataset.walletPass);
        const rel = (idx - dashStore.activeWalletPassIdx + 3) % 3;
        card.classList.toggle("is-front", rel === 0);
        card.classList.toggle("is-mid", rel === 1);
        card.classList.toggle("is-back", rel === 2);
    });
    root.querySelectorAll(".wallet-deck-tabs [data-wallet-pass]").forEach((btn) => {
        const active = Number(btn.dataset.walletPass) === dashStore.activeWalletPassIdx;
        btn.className = `px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${active ? "btn-primary" : "muted-text hover:text-current"}`;
    });
}

function syncBabyWheelDOM(root) {
    if (!root) return;
    root.querySelectorAll(".baby-wheel-card[data-baby-wheel-idx]").forEach((card) => {
        const idx = Number(card.dataset.babyWheelIdx);
        const diff = (idx - dashStore.activeBabyWheelIdx + 4) % 4;
        card.classList.toggle("is-center", diff === 0);
        card.classList.toggle("is-right", diff === 1);
        card.classList.toggle("is-left", diff === 3);
        card.classList.toggle("is-back", diff === 2);
    });
    root.querySelectorAll("[data-baby-wheel-dot]").forEach((dot) => {
        const active = Number(dot.dataset.babyWheelDot) === dashStore.activeBabyWheelIdx;
        dot.className = `h-1.5 rounded-full transition-all cursor-pointer ${active ? "w-5 bg-pink-500" : "w-1.5 bg-black/20 dark:bg-white/25"}`;
    });
}

export function bindDashboardEvents(container, navigate, { todayISO, weekId, dayKey, primaryProfile, waterGoal, babyProfile, activeNap }) {
    // 1. Lock / Unlock Toggle (Locks BOTH Dashboard cards & Left Sidebar order)
    container.querySelector("#toggle-layout-lock-btn")?.addEventListener("click", async () => {
        const nextLocked = !Boolean(state.userPrefs.layoutLocked);
        await saveUserPrefs({ layoutLocked: nextLocked });
        showToast(
            nextLocked
                ? "🔒 Dashboard & Left Bar locked"
                : "🔓 Layout unlocked — hold any card or menu item to rearrange",
            "info"
        );
        renderDashboard(container, navigate, { animate: false });
    });

    // 2. Long-Press Drag & Drop Reorder for Dashboard Bento Cards (blocked when locked)
    initDashboardBentoDrag(container);

    // 3. Kitchen Pulse Right-to-Left Auto-Glide + Manual Slide (GPU-safe)
    initKitchenPulseMarquee(container);

    // 4. Live Nap Timer Ticker on Hero Banner while on Home
    if (babyProfile && activeNap?.running) {
        dashNapTickerInterval = setInterval(() => {
            if (state.activeView !== "home") {
                stopDashTimersAndDrag();
                return;
            }
            const live = getActiveNapState(babyProfile);
            const chip = document.getElementById("dash-hero-nap-chip");
            if (chip && live.running) {
                chip.textContent = `${babyProfile.name} Napping ${fmtMMSS(live.elapsedSec)}`;
            }
        }, 1000);
    }

    // 5. Live Rotating 2+2 Memories & Pinned Notes Scrapbook
    const scrapbookRoot = container.querySelector("#dash-scrapbook-root");
    const scrapbookStage = container.querySelector("#dash-scrapbook-stage");
    const refreshScrapbookStage = (animateSwap = true) => {
        if (!scrapbookStage) return;
        scrapbookStage.innerHTML = renderScrapbookInnerMarkup({ animateSwap });
        scrapbookStage.querySelectorAll("[data-dash-nav]").forEach((btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                navigate(btn.dataset.dashNav);
            });
        });
    };

    const stepScrapbook = (delta) => {
        const { memories, notes } = getScrapbookPools();
        if (memories.length > 2) {
            dashStore.memoryRotateOffset = (dashStore.memoryRotateOffset + delta + memories.length) % memories.length;
        }
        if (notes.length > 2) {
            dashStore.noteRotateOffset = (dashStore.noteRotateOffset + delta + notes.length) % notes.length;
        }
        refreshScrapbookStage(true);
    };

    scrapbookRoot?.querySelector("#dash-scrapbook-prev")?.addEventListener("click", () => stepScrapbook(-1));
    scrapbookRoot?.querySelector("#dash-scrapbook-next")?.addEventListener("click", () => stepScrapbook(1));
    scrapbookRoot?.querySelector("#dash-scrapbook-toggle-live")?.addEventListener("click", (e) => {
        dashStore.scrapbookPaused = !dashStore.scrapbookPaused;
        e.currentTarget.innerHTML = `
            <span class="w-1.5 h-1.5 rounded-full ${dashStore.scrapbookPaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
            <span>${dashStore.scrapbookPaused ? "Paused" : "Live"}</span>
        `;
    });

    if (scrapbookStage) {
        const { memories, notes } = getScrapbookPools();
        if (memories.length > 2 || notes.length > 2) {
            dashScrapbookInterval = setInterval(() => {
                if (state.activeView !== "home") {
                    stopDashTimersAndDrag();
                    return;
                }
                if (document.hidden || dashStore.scrapbookPaused) return;
                stepScrapbook(1);
            }, 5800);
        }
    }

    // 6. Quick +1 Water Button on 3D Hydration Card
    container.querySelector("#dash-quick-water-plus")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!primaryProfile) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nextVal = await quickIncrementDashboardWater(primaryProfile, weekId, dayKey, waterGoal);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Hydration +1 (${nextVal}/${waterGoal}) 💧`, "success");
        renderDashboard(container, navigate, { animate: false });
    });

    // 7. Apple Wallet Stacked Money Deck Interactions
    const walletRoot = container.querySelector("#dash-money-wallet-root");
    walletRoot?.querySelectorAll("[data-wallet-pass]").forEach((el) => {
        el.addEventListener("click", (e) => {
            e.stopPropagation();
            const nextIdx = Number(el.dataset.walletPass);
            if (!Number.isNaN(nextIdx) && nextIdx !== dashStore.activeWalletPassIdx) {
                dashStore.activeWalletPassIdx = nextIdx;
                syncWalletDeckDOM(walletRoot);
            }
        });
    });

    // 8. Baby & Little Live Care 3D Carousel Interactions
    const wheelRoot = container.querySelector("#dash-baby-wheel-root");
    const stepWheel = (delta) => {
        dashStore.activeBabyWheelIdx = (dashStore.activeBabyWheelIdx + delta + 4) % 4;
        syncBabyWheelDOM(wheelRoot);
    };
    wheelRoot?.querySelector("#dash-baby-wheel-prev")?.addEventListener("click", () => stepWheel(-1));
    wheelRoot?.querySelector("#dash-baby-wheel-next")?.addEventListener("click", () => stepWheel(1));
    wheelRoot?.querySelectorAll("[data-baby-wheel-idx]").forEach((card) => {
        card.addEventListener("click", () => {
            const idx = Number(card.dataset.babyWheelIdx);
            if (idx === dashStore.activeBabyWheelIdx) {
                navigate("baby-care");
            } else {
                dashStore.activeBabyWheelIdx = idx;
                syncBabyWheelDOM(wheelRoot);
            }
        });
    });
    wheelRoot?.querySelectorAll("[data-baby-wheel-dot]").forEach((dot) => {
        dot.addEventListener("click", () => {
            dashStore.activeBabyWheelIdx = Number(dot.dataset.babyWheelDot) || 0;
            syncBabyWheelDOM(wheelRoot);
        });
    });
    const wheelStage = wheelRoot?.querySelector("#dash-baby-wheel-stage");
    if (wheelStage) {
        let sx = 0;
        let sy = 0;
        wheelStage.addEventListener("touchstart", (e) => {
            if (e.touches.length !== 1) return;
            sx = e.touches[0].clientX;
            sy = e.touches[0].clientY;
        }, { passive: true });
        wheelStage.addEventListener("touchend", (e) => {
            const pt = e.changedTouches?.[0];
            if (!pt) return;
            const dx = pt.clientX - sx;
            const dy = pt.clientY - sy;
            if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                stepWheel(dx < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    // 9. Health Pulse Meds & Pillbox Quick Check-offs
    container.querySelectorAll("[data-dash-take-med]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const med = primaryProfile?.medications?.[Number(btn.dataset.dashTakeMed)];
            if (!med || !primaryProfile) return;
            const rect = btn.getBoundingClientRect();
            await recordMedicationCompletion(med.name, primaryProfile.id, med.dosage || "");
            await evaluateCustomRules("medication_taken", { title: med.name, profileId: primaryProfile.id }, showToast);
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged ${med.name} dose! 💊`, "success");
        });
    });

    container.querySelectorAll("[data-dash-pillbox]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!primaryProfile) return;
            const slotId = btn.dataset.dashPillbox;
            const rect = btn.getBoundingClientRect();
            const nextVal = await toggleDashboardPillboxSlot(primaryProfile, weekId, dayKey, slotId);
            if (nextVal) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked ${slotId} pillbox taken! 💊`, "success");
            }
            renderDashboard(container, navigate, { animate: false });
        });
    });

    // 10. Home & Vehicle Watch + Family Activity Hub Chore Quick Check-off
    container.querySelectorAll(".dash-chore-toggle").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const id = cb.dataset.choreId;
            if (!id || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "home", id), {
                completed: cb.checked,
                completedAt: cb.checked ? new Date().toISOString() : null
            });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
                showToast("Chore completed! ✨", "success");
            }
        });
    });

    // 10B. School Spotlight Inline Homework / Exam Quick Check-off
    container.querySelectorAll(".dash-sw-toggle").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const id = cb.dataset.swId;
            if (!id || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", id), {
                completed: cb.checked,
                updatedAt: serverTimestamp()
            });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
                showToast("School item completed! ⭐", "success");
            }
        });
    });

    // 11. Preset Switcher (Preserves Each Preset's Saved Custom Layout!)
    container.querySelectorAll("[data-preset-key]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const nextKey = btn.dataset.presetKey;
            const preset = DASHBOARD_PRESETS[nextKey];
            if (!preset) return;

            const prevKey = state.userPrefs.dashboardPreset || "personal";
            if (prevKey === nextKey) return;

            const nextPresetLayouts = { ...(state.userPrefs.dashboardPresetLayouts || {}) };

            if (!Array.isArray(nextPresetLayouts[prevKey]) || nextPresetLayouts[prevKey].length === 0) {
                nextPresetLayouts[prevKey] = getNormalizedWidgetsConfig(prevKey);
            }

            const hasSavedTarget = Array.isArray(nextPresetLayouts[nextKey]) && nextPresetLayouts[nextKey].length > 0;
            const targetWidgets = hasSavedTarget
                ? normalizeWidgetsList(nextPresetLayouts[nextKey], nextKey)
                : normalizeWidgetsList(preset.widgets, nextKey);

            await saveUserPrefs({
                dashboardPreset: nextKey,
                dashboardWidgets: targetWidgets,
                dashboardPresetLayouts: nextPresetLayouts
            });

            showToast(
                hasSavedTarget
                    ? `Switched to your saved ${preset.label} Bento`
                    : `Switched to ${preset.label} Bento`,
                "info"
            );
        });
    });

    // 12. Core Navigation & Controls (with exact alert deep-linking)
    container.querySelectorAll("[data-dash-nav]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            if (e.target.closest("#dash-quick-water-plus")) return;
            e.stopPropagation();
            const alertId = btn.dataset.dashAlertId;
            if (alertId) {
                const alertObj = (state.notifications || []).find((n) => n.id === alertId);
                const targetView = alertObj?.targetView || btn.dataset.dashNav || "home";
                if (alertObj) {
                    setPendingDeepLink({
                        view: targetView,
                        subtab: alertObj.targetSubtab || "",
                        itemId: alertObj.targetItemId || "",
                        date: alertObj.targetDate || "",
                        kind: alertObj.targetKind || ""
                    });
                }
                navigate(targetView);
                return;
            }
            navigate(btn.dataset.dashNav);
        });
    });

    container.querySelectorAll("[data-dash-drawer]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (btn.dataset.dashDrawer === "inbox") openLifeInboxDrawer();
        });
    });

    container.querySelector("#hero-alerts-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        openNotificationsDrawer();
    });
    container.querySelector("#dash-quick-expense-btn")?.addEventListener("click", () => openQuickAddModal("expense"));

    bindWeatherCardButtons(container, navigate);

    container.querySelector("#customize-dashboard-btn")?.addEventListener("click", () => openCustomizeDashboardModal(container, navigate));
    container.querySelector("#empty-customize-btn")?.addEventListener("click", () => openCustomizeDashboardModal(container, navigate));

    container.querySelectorAll("[data-appt-wrapup-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const taskId = btn.dataset.apptWrapupId;
            const task = state.tasks.find((t) => t.id === taskId);
            if (task) openAppointmentWrapUpModal(task);
        });
    });

    container.querySelectorAll("[data-dash-meal-eaten]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
                ? getProfileById(state.activeProfileId)
                : null;
            if (!focusedProfile) return;
            const slotKey = btn.dataset.dashMealEaten;
            const cur = Boolean(state.healthLogs[`${focusedProfile.id}_${weekId}`]?.mealCheckins?.[dayKey]?.[slotKey]);
            const rect = btn.getBoundingClientRect();
            await toggleDashboardMealEaten(focusedProfile.id, weekId, dayKey, slotKey, !cur);
            renderDashboard(container, navigate, { animate: false });
            if (!cur) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked eaten for ${focusedProfile.name}!`, "success");
            }
        });
    });

    container.querySelectorAll(".dash-task-toggle").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const taskId = cb.dataset.taskId;
            const task = state.tasks.find((t) => t.id === taskId);
            if (!task || !state.householdId) return;
            const nextDone = cb.checked;
            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), {
                completed: nextDone,
                completedAt: nextDone ? new Date().toISOString() : null
            });
            if (nextDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
                await evaluateCustomRules("task_completed", {
                    title: task.title || task.text,
                    category: task.category,
                    profileId: task.profileId
                }, showToast);

                if (isAppointmentTask(task)) {
                    openAppointmentWrapUpModal({ ...task, completed: true });
                }
            }
        });
    });

    container.querySelectorAll("[data-habit-toggle]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const habitId = btn.dataset.habitToggle;
            const habit = state.habits.find((h) => h.id === habitId);
            if (!habit || !state.householdId) return;
            const dates = new Set(habit.completedDates || []);
            const wasDone = dates.has(todayISO);
            if (wasDone) dates.delete(todayISO);
            else dates.add(todayISO);

            await updateDoc(householdDocRef(state.householdId, "habits", habitId), {
                completedDates: Array.from(dates).sort()
            });

            if (!wasDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    });

    container.querySelectorAll("[data-dash-profile]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const profId = btn.dataset.dashProfile;
            if (!profId) {
                navigate("people");
                return;
            }
            const nextId = state.activeProfileId === profId ? "all" : profId;
            setActiveProfile(nextId);
            if (nextId !== "all") {
                const prof = getProfileById(profId);
                const rect = btn.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Focused on ${prof?.name || "profile"}`, "success");
            } else {
                showToast("Showing All Household", "info");
            }
        });
    });

    container.querySelector("#dash-inbox-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const inp = container.querySelector("#dash-inbox-input");
        const val = inp?.value.trim();
        if (!val || !state.householdId) return;
        await addDoc(householdCol(state.householdId, "inbox"), {
            title: val,
            notes: "",
            kind: "general",
            isPrivate: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        inp.value = "";
        showToast("Captured to Life Inbox!", "success");
    });
}
