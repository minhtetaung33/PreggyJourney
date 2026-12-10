// ============================================================================
// LumaLife — Spatial Home Dashboard Module (visionOS Hierarchical Bento)
// Clean Greeting Stage, Real City Weather, Vitals Rings, Presets & Widgets
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    serverTimestamp
} from "../firebase.js";

import {
    DASHBOARD_WIDGETS,
    DASHBOARD_PRESETS,
    MEAL_CATALOG,
    getWeatherMeta,
    getNutritionTargetsForProfile
} from "../data-catalog.js";

import {
    state,
    saveUserPrefs,
    filterByActiveProfile,
    getPrimaryProfile,
    getProfileById,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatDateShort,
    formatTime12h,
    formatCurrency,
    escapeHtml,
    canViewModule
} from "../state.js";

import {
    getOverdueTasks,
    getHomeworkDueSoon,
    getUpcomingBirthdaysAndEvents,
    evaluateCustomRules
} from "../rules-engine.js";

import {
    openModal,
    closeModal,
    openQuickAddModal,
    openLifeInboxDrawer,
    openNotificationsDrawer,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

let isFetchingWeather = false;
let lastWeatherFetchKey = "";

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderDashboard(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const now = new Date();
    const todayISO = getTodayISO(now);
    const hr = now.getHours();
    const greetingPrefix = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : hr < 21 ? "Good evening" : "Good night";
    const activeProfile = getProfileById(state.activeProfileId);
    const primaryProfile = getPrimaryProfile();
    const displayName = activeProfile
        ? activeProfile.name
        : (state.user?.isAnonymous ? "Friend" : (state.user?.displayName?.split(" ")[0] || "Friend"));

    const fullDateStr = now.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
    });
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

    // Refresh local weather silently in background (updates weather capsule in-place)
    maybeFetchWeather(container, navigate);

    const weatherThemeClass = state.weather
        ? state.weather.themeClass
        : (hr >= 20 || hr < 6 ? "weather-night" : "weather-sunny");

    const activePreset = state.userPrefs.dashboardPreset || "personal";
    const widgetsConfig = getNormalizedWidgetsConfig();
    const visibleWidgets = widgetsConfig.filter((w) => w.visible);

    // Compute Spatial Vitals Strip Metrics
    const todayTasksAll = filterByActiveProfile(state.tasks).filter((t) => t.date === todayISO);
    const todayTasksDone = todayTasksAll.filter((t) => t.completed).length;
    const todayTasksOpen = todayTasksAll.length - todayTasksDone;
    const tasksPct = todayTasksAll.length > 0 ? Math.round((todayTasksDone / todayTasksAll.length) * 100) : 0;

    const overdueCount = getOverdueTasks(state.activeProfileId).length;
    const alertCount = state.notifications.length;

    const habits = filterByActiveProfile(state.habits);
    const habitsDone = habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;
    const habitsPct = habits.length > 0 ? Math.round((habitsDone / habits.length) * 100) : 0;

    // Hydration metric from active/primary profile's weekly health log
    const weekId = getWeekId(now);
    const dayKey = getDayKey(now);
    const healthDoc = state.healthLogs[`${primaryProfile?.id || "default"}_${weekId}`] || {};
    const targets = getNutritionTargetsForProfile(primaryProfile);
    const waterGoal = Number(healthDoc.waterGoal) || targets.waterGoal || 8;
    const waterToday = Number((healthDoc.weeklyLog || {})[dayKey]?.waterIntake) || 0;
    const waterPct = Math.min(100, Math.round((waterToday / waterGoal) * 100));
    const moodToday = (healthDoc.weeklyLog || {})[dayKey]?.mood || "🙂";

    // Month spending for 4th vital orb (falls back to School count for Child role)
    const canSeeFinance = canViewModule("finance");
    const monthPrefix = todayISO.slice(0, 7);
    let monthSpent = 0;
    let monthBudget = 0;
    if (canSeeFinance) {
        state.finance.forEach((f) => {
            if (f.recordType === "expense" && (f.date || "").startsWith(monthPrefix)) monthSpent += Number(f.amount) || 0;
            if (f.recordType === "budget") monthBudget += f.period === "yearly" ? (Number(f.amount) || 0) / 12 : (Number(f.amount) || 0);
        });
    }
    const budgetPct = monthBudget > 0 ? Math.min(100, Math.round((monthSpent / monthBudget) * 100)) : 0;

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. CLEAN SPATIAL GREETING, LIVE CLOCK & WEATHER HERO STAGE -->
            <section id="dash-weather-hero" class="weather-hero gaze-target ${weatherThemeClass}">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
                    <!-- Left: Greeting, Date, Clock & Quick Status Pills -->
                    <div class="space-y-2.5">
                        <h1 id="hero-greeting-text" data-user-name="${escapeHtml(displayName)}" class="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight drop-shadow-sm">
                            ${escapeHtml(greetingPrefix)}, ${escapeHtml(displayName)}
                        </h1>

                        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-medium opacity-95">
                            <span>📅 ${escapeHtml(fullDateStr)}</span>
                            <span class="font-mono font-bold px-3 py-0.5 rounded-full bg-black/25 border border-white/20">
                                🕒 <span id="hero-live-clock">${escapeHtml(timeStr)}</span>
                            </span>
                        </div>

                        <div class="flex flex-wrap gap-2 pt-1.5">
                            <button type="button" data-dash-nav="my-day" class="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-xs font-bold transition-all">
                                🌤️ ${todayTasksOpen} Open Today
                            </button>
                            ${overdueCount > 0 ? `
                                <button type="button" data-dash-nav="my-day" class="px-3.5 py-1.5 rounded-full bg-rose-500/85 hover:bg-rose-500 border border-white/30 text-white text-xs font-bold transition-all">
                                    ⚠️ ${overdueCount} Overdue
                                </button>
                            ` : ""}
                            <button type="button" id="hero-alerts-btn" class="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-xs font-bold transition-all">
                                🔔 ${alertCount} Alerts
                            </button>
                            <button type="button" id="hero-quick-add-btn" class="px-4 py-1.5 rounded-full bg-white text-slate-900 hover:bg-white/90 text-xs font-extrabold shadow-sm transition-all">
                                + Quick Add
                            </button>
                        </div>
                    </div>

                    <!-- Right: Floating Frosted Weather & 3-Day Forecast Capsule -->
                    <div id="dash-weather-card" class="bg-black/20 backdrop-blur-xl rounded-[24px] p-4 min-w-[260px] lg:max-w-sm border border-white/25 shadow-lg">
                        ${renderWeatherCardContent()}
                    </div>
                </div>
            </section>

            <!-- 2. HIERARCHICAL SPATIAL BENTO VITALS STRIP (4 Z-AXIS ELEVATED METRIC ORBS) -->
            <section class="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
                ${renderVitalOrbCard({
                    nav: "health",
                    title: "Hydration",
                    value: `${waterToday}/${waterGoal}`,
                    subtitle: `glasses • Mood ${moodToday}`,
                    pct: waterPct,
                    ringColor: "#38bdf8",
                    icon: "💧"
                })}
                ${renderVitalOrbCard({
                    nav: "my-day",
                    title: "Today's Focus",
                    value: `${todayTasksDone}/${todayTasksAll.length}`,
                    subtitle: todayTasksAll.length > 0 ? `${tasksPct}% tasks done` : "Open day ahead",
                    pct: tasksPct,
                    ringColor: "#fb923c",
                    icon: "🌤️"
                })}
                ${renderVitalOrbCard({
                    nav: "goals",
                    title: "Daily Habits",
                    value: `${habitsDone}/${habits.length}`,
                    subtitle: habits.length > 0 ? `${habitsPct}% streak progress` : "Add daily habits",
                    pct: habitsPct,
                    ringColor: "#a855f7",
                    icon: "🌟"
                })}
                ${canSeeFinance
                    ? renderVitalOrbCard({
                        nav: "money",
                        title: "Month Spend",
                        value: formatCurrency(monthSpent),
                        subtitle: monthBudget > 0 ? `${budgetPct}% of ${formatCurrency(monthBudget)}` : "Tap to view budgets",
                        pct: budgetPct,
                        ringColor: budgetPct > 90 ? "#f43f5e" : "#14b8a6",
                        icon: "🐷"
                    })
                    : renderVitalOrbCard({
                        nav: "school-work",
                        title: "School & Tasks",
                        value: String(getHomeworkDueSoon(7).length),
                        subtitle: "Due this week",
                        pct: Math.min(100, getHomeworkDueSoon(7).length * 20),
                        ringColor: "#3b82f6",
                        icon: "🎒"
                    })
                }
            </section>

            <!-- 3. FLOATING PRESET PILLS & WIDGET CUSTOMIZER -->
            <section class="flex flex-wrap items-center justify-between gap-3">
                <div class="subtab-bar">
                    ${Object.entries(DASHBOARD_PRESETS).map(([presetKey, preset]) => `
                        <button
                            type="button"
                            data-preset-key="${presetKey}"
                            class="subtab-btn ${activePreset === presetKey ? "active font-bold" : ""}"
                        >
                            ${preset.icon} ${escapeHtml(preset.label)}
                        </button>
                    `).join("")}
                </div>

                <button type="button" id="customize-dashboard-btn" class="btn-secondary gaze-target px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5">
                    <span>🪄</span>
                    <span>Customize Bento</span>
                </button>
            </section>

            <!-- 4. CUSTOMIZABLE SPATIAL BENTO WIDGET GRID -->
            ${visibleWidgets.length === 0 ? `
                <div class="surface-card rounded-[30px] p-10 text-center">
                    <div class="text-4xl mb-2">🪄</div>
                    <h2 class="font-display text-lg font-bold">All dashboard cards are hidden</h2>
                    <p class="text-sm muted-text mt-1 mb-4">Turn cards back on or pick a preset layout above.</p>
                    <button type="button" id="empty-customize-btn" class="btn-primary px-5 py-2.5 rounded-full text-sm">Customize Bento</button>
                </div>
            ` : `
                <section class="dashboard-widget-grid">
                    ${visibleWidgets.map((w) => renderWidgetShell(w, todayISO)).join("")}
                </section>
            `}
        </div>
    `;

    bindDashboardEvents(container, navigate, todayISO);
}

// ============================================================================
// SPATIAL BENTO VITAL ORB CARD
// ============================================================================

function renderVitalOrbCard({ nav, title, value, subtitle, pct, ringColor, icon }) {
    const r = 21;
    const circ = 2 * Math.PI * r;
    const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;

    return `
        <button type="button" data-dash-nav="${escapeHtml(nav)}" class="bento-metric-orb gaze-target p-4 text-left flex items-center gap-3.5 w-full">
            <div class="relative w-14 h-14 flex-shrink-0 flex items-center justify-center">
                <svg class="w-14 h-14" viewBox="0 0 52 52">
                    <circle cx="26" cy="26" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"></circle>
                    <circle cx="26" cy="26" r="${r}" fill="none" stroke="${ringColor}" stroke-width="5" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
                </svg>
                <span class="absolute text-lg">${icon}</span>
            </div>
            <div class="min-w-0 flex-1">
                <p class="text-[11px] font-bold uppercase tracking-wider muted-text truncate">${escapeHtml(title)}</p>
                <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate mt-0.5">${escapeHtml(value)}</p>
                <p class="text-[11px] muted-text truncate mt-0.5">${escapeHtml(subtitle)}</p>
            </div>
        </button>
    `;
}

// ============================================================================
// WEATHER WIDGET, REVERSE-GEOCODING (REAL CITY NAME) & OPEN-METEO FETCH
// ============================================================================

function renderWeatherCardContent() {
    if (state.weather) {
        const w = state.weather;
        return `
            <div class="flex items-center justify-between gap-3">
                <div class="min-w-0">
                    <p class="text-xs font-semibold opacity-95 flex items-center gap-1 truncate">
                        <span>📍 ${escapeHtml(w.city || "Local Weather")}</span>
                    </p>
                    <div class="flex items-baseline gap-2 mt-0.5">
                        <span class="font-display text-3xl font-extrabold">${Math.round(w.temp)}°F</span>
                        <span class="text-xs font-semibold opacity-90 truncate">${escapeHtml(w.label)}</span>
                    </div>
                </div>
                <div class="text-4xl weather-float-icon flex-shrink-0">${escapeHtml(w.icon)}</div>
            </div>
            ${Array.isArray(w.forecast) && w.forecast.length > 0 ? `
                <div class="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-white/20 text-center">
                    ${w.forecast.map((f) => `
                        <div class="rounded-2xl bg-white/10 border border-white/15 px-2 py-1.5">
                            <p class="text-[10px] font-bold opacity-85">${escapeHtml(f.dayName)}</p>
                            <p class="text-base my-0.5">${escapeHtml(f.icon)}</p>
                            <p class="text-[11px] font-bold">${Math.round(f.max)}° / ${Math.round(f.min)}°</p>
                        </div>
                    `).join("")}
                </div>
            ` : ""}
            <div class="mt-2.5 flex justify-end">
                <button type="button" id="weather-change-loc-btn" class="text-[11px] font-semibold underline opacity-90 hover:opacity-100">Change Location</button>
            </div>
        `;
    }

    return `
        <div class="text-center py-2 space-y-2.5">
            <div class="text-3xl weather-float-icon">🌤️</div>
            <p class="text-xs font-semibold opacity-95">Live Local Weather &amp; 3-Day Forecast</p>
            <div class="flex justify-center gap-2">
                <button type="button" id="weather-detect-btn" class="px-3.5 py-1.5 rounded-full bg-white text-slate-900 text-xs font-bold hover:bg-white/90">
                    📍 Auto-Detect
                </button>
                <button type="button" id="weather-change-loc-btn" class="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-xs font-bold">
                    🔎 Set City
                </button>
            </div>
        </div>
    `;
}

/**
 * Resolves a human-readable city name (e.g., "Los Angeles, CA") from GPS coordinates
 * using free no-key reverse geocoding so it never displays generic "My Location".
 */
async function resolveCityNameFromCoords(lat, lon) {
    try {
        const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`
        );
        if (res.ok) {
            const data = await res.json();
            const city = data.city || data.locality || data.principalSubdivision || "";
            const regionCode = (data.principalSubdivisionCode || "").split("-")[1] || "";
            if (city && regionCode && city !== data.principalSubdivision) {
                return `${city}, ${regionCode}`;
            }
            if (city) return city;
        }
    } catch (_) {
        // Fall through to secondary reverse geocoder
    }

    try {
        const res2 = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
        );
        if (res2.ok) {
            const data2 = await res2.json();
            const addr = data2.address || {};
            const city = addr.city || addr.town || addr.village || addr.municipality || addr.county || "";
            if (city) return city;
        }
    } catch (_) {
        // Ignore fallback failure
    }

    return "Local Area";
}

function updateWeatherDOMInPlace(container, navigate) {
    if (state.activeView !== "home") return;
    const card = container.querySelector("#dash-weather-card");
    const hero = container.querySelector("#dash-weather-hero");
    if (card) {
        card.innerHTML = renderWeatherCardContent();
        bindWeatherCardButtons(container, navigate);
    }
    if (hero && state.weather?.themeClass) {
        hero.classList.remove("weather-sunny", "weather-cloudy", "weather-rainy", "weather-snowy", "weather-night");
        hero.classList.add(state.weather.themeClass);
    }
}

async function maybeFetchWeather(container, navigate) {
    const lat = state.userPrefs.weatherLat;
    const lon = state.userPrefs.weatherLon;
    if (lat === null || lat === undefined || lon === null || lon === undefined) return;

    const key = `${lat}_${lon}`;
    const savedCity = (state.userPrefs.weatherCity || "").trim();
    const needsCityUpgrade = !savedCity || savedCity === "My Location" || savedCity === "Local Area";

    const isFresh = !needsCityUpgrade
        && state.weather
        && state.weather.fetchedAt
        && (Date.now() - state.weather.fetchedAt < 15 * 60 * 1000)
        && lastWeatherFetchKey === key;

    if (isFresh || isFetchingWeather) return;

    isFetchingWeather = true;
    lastWeatherFetchKey = key;

    try {
        // Automatically upgrade legacy "My Location" to the real city name
        let resolvedCity = savedCity;
        if (needsCityUpgrade) {
            resolvedCity = await resolveCityNameFromCoords(lat, lon);
            if (resolvedCity && resolvedCity !== savedCity) {
                state.userPrefs.weatherCity = resolvedCity;
                saveUserPrefs({ weatherCity: resolvedCity });
            }
        }

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=auto&forecast_days=4`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("Weather service unavailable");
        const data = await res.json();

        const cur = data.current || {};
        const meta = getWeatherMeta(cur.weather_code ?? 0, cur.is_day ?? 1);
        const daily = data.daily || {};
        const forecast = [];

        if (Array.isArray(daily.time)) {
            for (let i = 1; i < Math.min(4, daily.time.length); i++) {
                const dObj = new Date(daily.time[i] + "T00:00:00");
                const dayMeta = getWeatherMeta(daily.weather_code?.[i] ?? 0, 1);
                forecast.push({
                    dayName: dObj.toLocaleDateString(undefined, { weekday: "short" }),
                    icon: dayMeta.icon,
                    max: daily.temperature_2m_max?.[i] ?? 70,
                    min: daily.temperature_2m_min?.[i] ?? 55
                });
            }
        }

        state.weather = {
            city: resolvedCity || "Local Area",
            temp: cur.temperature_2m ?? 70,
            label: meta.label,
            icon: meta.icon,
            themeClass: meta.themeClass,
            forecast,
            fetchedAt: Date.now()
        };

        // Update only the weather capsule in-place so the rest of the dashboard never flickers
        updateWeatherDOMInPlace(container, navigate);
    } catch (err) {
        console.warn("Weather fetch skipped:", err.message);
    } finally {
        isFetchingWeather = false;
    }
}

function openWeatherCityModal(container, navigate) {
    const currentCityInput = state.userPrefs.weatherCity && state.userPrefs.weatherCity !== "My Location"
        ? state.userPrefs.weatherCity
        : "";

    openModal("📍 Set Weather Location", `
        <div class="space-y-4">
            <button type="button" id="modal-gps-btn" class="btn-secondary w-full py-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-2">
                <span>📡</span><span>Detect My City Automatically</span>
            </button>

            <div class="relative flex items-center py-1">
                <div class="flex-1 border-t app-border"></div>
                <span class="px-3 text-xs muted-text font-semibold">OR SEARCH CITY</span>
                <div class="flex-1 border-t app-border"></div>
            </div>

            <form id="city-search-form" class="flex gap-2">
                <input id="city-search-input" required class="app-input flex-1 px-4 py-2.5 rounded-full text-sm" placeholder="e.g., Los Angeles, Tokyo, London" value="${escapeHtml(currentCityInput)}">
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
                            lastWeatherFetchKey = "";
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
    showToast("Detecting your city...", "info");
    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(4));
            const lon = Number(pos.coords.longitude.toFixed(4));
            const realCityName = await resolveCityNameFromCoords(lat, lon);
            state.weather = null;
            lastWeatherFetchKey = "";
            await saveUserPrefs({
                weatherCity: realCityName,
                weatherLat: lat,
                weatherLon: lon
            });
            showToast(`Weather updated for ${realCityName}`, "success");
            maybeFetchWeather(container, navigate);
        },
        () => {
            showToast("Location permission denied. You can search for your city instead.", "warning");
            openWeatherCityModal(container, navigate);
        },
        { timeout: 8000 }
    );
}

// ============================================================================
// SPATIAL BENTO WIDGET SHELL & INDIVIDUAL WIDGET RENDERERS
// ============================================================================

function getNormalizedWidgetsConfig() {
    const saved = Array.isArray(state.userPrefs.dashboardWidgets) ? state.userPrefs.dashboardWidgets : [];
    const savedMap = new Map(saved.map((w) => [w.id, w]));
    const result = [];

    saved.forEach((w) => {
        if (DASHBOARD_WIDGETS.some((def) => def.id === w.id)) {
            result.push({ id: w.id, visible: w.visible !== false, size: w.size || "standard" });
        }
    });
    DASHBOARD_WIDGETS.forEach((def) => {
        if (!savedMap.has(def.id)) {
            result.push({ id: def.id, visible: true, size: def.defaultSize || "standard" });
        }
    });
    return result;
}

function renderWidgetShell(widgetCfg, todayISO) {
    const def = DASHBOARD_WIDGETS.find((d) => d.id === widgetCfg.id);
    if (!def) return "";
    const sizeClass = widgetCfg.size === "wide" ? "widget-wide" : widgetCfg.size === "compact" ? "widget-compact" : "widget-standard";

    let contentHtml = "";
    let actionLink = { label: "Open →", view: "home" };

    switch (widgetCfg.id) {
        case "schedule":
            contentHtml = renderScheduleWidget(todayISO);
            actionLink = { label: "My Day →", view: "my-day" };
            break;
        case "tasks":
            contentHtml = renderTasksWidget(todayISO);
            actionLink = { label: "All Tasks →", view: "my-day" };
            break;
        case "reminders":
            contentHtml = renderRemindersWidget();
            actionLink = { label: "Calendar →", view: "calendar" };
            break;
        case "goals":
            contentHtml = renderGoalsHabitsWidget(todayISO);
            actionLink = { label: "Goals →", view: "goals" };
            break;
        case "budget":
            contentHtml = renderBudgetWidget(todayISO);
            actionLink = { label: "Money →", view: "money" };
            break;
        case "meals":
            contentHtml = renderMealsWidget();
            actionLink = { label: "Meals →", view: "meals" };
            break;
        case "family":
            contentHtml = renderFamilyWidget(todayISO);
            actionLink = { label: "People →", view: "people" };
            break;
        case "events":
            contentHtml = renderEventsWidget();
            actionLink = { label: "Dates →", view: "calendar" };
            break;
        case "inbox":
            contentHtml = renderInboxWidget();
            actionLink = { label: "Open Inbox →", drawer: "inbox" };
            break;
        default:
            return "";
    }

    return `
        <article class="surface-card gaze-target rounded-[28px] p-5 flex flex-col justify-between ${sizeClass}">
            <div>
                <div class="flex items-center justify-between gap-2 mb-4">
                    <h2 class="font-display font-bold text-base flex items-center gap-2">
                        <span class="w-8 h-8 rounded-full subtle-card inline-flex items-center justify-center text-sm">${def.icon}</span>
                        <span>${escapeHtml(def.title)}</span>
                    </h2>
                    ${actionLink.drawer
                        ? `<button type="button" data-dash-drawer="${actionLink.drawer}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                        : `<button type="button" data-dash-nav="${actionLink.view}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                    }
                </div>
                ${contentHtml}
            </div>
        </article>
    `;
}

// 1. Today's Schedule & Timeline
function renderScheduleWidget(todayISO) {
    const items = filterByActiveProfile(state.tasks)
        .filter((t) => t.date === todayISO)
        .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));

    if (items.length === 0) {
        return `
            <div class="subtle-card p-5 text-center">
                <p class="text-sm font-semibold">No scheduled activities for today yet</p>
                <p class="text-xs muted-text mt-1">Plan your timeline in My Day or tap + Quick Add.</p>
            </div>
        `;
    }

    return `
        <div class="space-y-2 max-h-64 overflow-y-auto custom-scroll pr-1">
            ${items.slice(0, 6).map((t) => {
                const person = getProfileById(t.profileId);
                return `
                    <div class="subtle-card px-3.5 py-2.5 flex items-center gap-3 ${t.completed ? "opacity-55" : ""}">
                        <input type="checkbox" class="app-checkbox dash-task-toggle" data-task-id="${escapeHtml(t.id)}" ${t.completed ? "checked" : ""}>
                        <div class="w-16 text-xs font-mono font-bold muted-text flex-shrink-0">
                            ${t.time ? escapeHtml(formatTime12h(t.time)) : "Anytime"}
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-sm font-semibold truncate ${t.completed ? "line-through" : ""}">${escapeHtml(t.title || t.text)}</p>
                            <p class="text-[11px] muted-text truncate">
                                ${escapeHtml(t.category || "Personal")} ${person ? `• ${escapeHtml(person.avatar || "🐻")} ${escapeHtml(person.name)}` : ""}
                            </p>
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;
}

// 2. Priority & Overdue Tasks
function renderTasksWidget(todayISO) {
    const overdue = getOverdueTasks(state.activeProfileId);
    const upcoming = filterByActiveProfile(state.tasks)
        .filter((t) => !t.completed && (!t.date || t.date >= todayISO))
        .sort((a, b) => {
            const pOrder = { high: 0, medium: 1, low: 2 };
            return (pOrder[a.priority] ?? 1) - (pOrder[b.priority] ?? 1) || (a.date || "9999").localeCompare(b.date || "9999");
        });

    if (overdue.length === 0 && upcoming.length === 0) {
        return `<div class="subtle-card p-5 text-center text-sm muted-text">🌸 All tasks completed! Enjoy the calm space.</div>`;
    }

    return `
        <div class="space-y-3 max-h-64 overflow-y-auto custom-scroll pr-1">
            ${overdue.length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-rose-500">Overdue (${overdue.length})</p>
                    ${overdue.slice(0, 3).map((t) => `
                        <div class="px-3.5 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-2.5">
                            <input type="checkbox" class="app-checkbox dash-task-toggle" data-task-id="${escapeHtml(t.id)}">
                            <div class="flex-1 min-w-0">
                                <p class="text-sm font-bold truncate">${escapeHtml(t.title || t.text)}</p>
                                <p class="text-[11px] text-rose-500 font-semibold">Was due ${escapeHtml(formatDateShort(t.date))}</p>
                            </div>
                        </div>
                    `).join("")}
                </div>
            ` : ""}

            ${upcoming.length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Up Next (${upcoming.length})</p>
                    ${upcoming.slice(0, 4).map((t) => `
                        <div class="subtle-card px-3.5 py-2 flex items-center gap-2.5">
                            <input type="checkbox" class="app-checkbox dash-task-toggle" data-task-id="${escapeHtml(t.id)}">
                            <div class="flex-1 min-w-0">
                                <p class="text-sm font-semibold truncate">${escapeHtml(t.title || t.text)}</p>
                                <p class="text-[11px] muted-text">${t.date ? escapeHtml(formatDateShort(t.date)) : "No date"} • ${escapeHtml(t.category || "Personal")}</p>
                            </div>
                            ${t.priority === "high" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500">High</span>` : ""}
                        </div>
                    `).join("")}
                </div>
            ` : ""}
        </div>
    `;
}

// 3. Reminders & Expirations
function renderRemindersWidget() {
    const alerts = state.notifications.slice(0, 5);
    if (alerts.length === 0) {
        return `<div class="subtle-card p-5 text-center text-xs muted-text">No urgent deadlines or expiring documents soon.</div>`;
    }
    return `
        <div class="space-y-2">
            ${alerts.map((a) => `
                <button type="button" data-dash-nav="${escapeHtml(a.targetView || "calendar")}" class="subtle-card gaze-target w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition-all">
                    <span class="text-lg flex-shrink-0">${escapeHtml(a.icon)}</span>
                    <div class="flex-1 min-w-0">
                        <p class="text-xs font-bold truncate">${escapeHtml(a.title)}</p>
                        <p class="text-[11px] ${a.severity === "urgent" ? "text-rose-500 font-semibold" : "muted-text"} truncate">${escapeHtml(a.message)}</p>
                    </div>
                </button>
            `).join("")}
        </div>
    `;
}

// 4. Daily Goals & Habit Progress Rings
function renderGoalsHabitsWidget(todayISO) {
    const habits = filterByActiveProfile(state.habits);
    const doneHabits = habits.filter((h) => Array.isArray(h.completedDates) && h.completedDates.includes(todayISO)).length;
    const habitPct = habits.length > 0 ? Math.round((doneHabits / habits.length) * 100) : 0;
    const circumference = 2 * Math.PI * 30;
    const offset = circumference - (habitPct / 100) * circumference;

    const topGoals = filterByActiveProfile(state.goals).filter((g) => !g.completed).slice(0, 3);

    return `
        <div class="space-y-3.5">
            <div class="subtle-card p-3.5 flex items-center gap-4">
                <div class="relative w-16 h-16 flex-shrink-0">
                    <svg class="w-16 h-16" viewBox="0 0 72 72">
                        <circle cx="36" cy="36" r="30" fill="none" stroke="var(--border-strong)" stroke-width="6"></circle>
                        <circle cx="36" cy="36" r="30" fill="none" stroke="var(--accent)" stroke-width="6" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"></circle>
                    </svg>
                    <div class="absolute inset-0 flex items-center justify-center text-xs font-extrabold">${habitPct}%</div>
                </div>
                <div class="min-w-0 flex-1">
                    <p class="text-sm font-bold">Daily Habits</p>
                    <p class="text-xs muted-text">${doneHabits} of ${habits.length} completed today</p>
                    ${habits.length > 0 ? `
                        <div class="flex flex-wrap gap-1.5 mt-2">
                            ${habits.slice(0, 4).map((h) => {
                                const done = (h.completedDates || []).includes(todayISO);
                                return `
                                    <button type="button" data-habit-toggle="${escapeHtml(h.id)}" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full transition-all ${done ? "btn-primary" : "btn-secondary"}">
                                        ${done ? "✓" : "+"} ${escapeHtml(h.title)}
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    ` : ""}
                </div>
            </div>

            ${topGoals.length > 0 ? `
                <div class="space-y-2">
                    ${topGoals.map((g) => `
                        <div>
                            <div class="flex justify-between text-xs font-semibold mb-1">
                                <span class="truncate pr-2">${escapeHtml(g.title)}</span>
                                <span class="muted-text">${Number(g.progress) || 0}%</span>
                            </div>
                            <div class="w-full h-2 rounded-full bg-black/15 dark:bg-white/15 overflow-hidden">
                                <div class="h-full rounded-full" style="width:${Math.min(100, Number(g.progress) || 0)}%; background: var(--accent-gradient);"></div>
                            </div>
                        </div>
                    `).join("")}
                </div>
            ` : `<p class="text-xs muted-text text-center">Add personal or family goals in Goals &amp; Habits.</p>`}
        </div>
    `;
}

// 5. Budget & Spending Overview
function renderBudgetWidget(todayISO) {
    if (!canViewModule("finance")) {
        return `<div class="subtle-card p-5 text-center text-xs muted-text">🔒 Household finance overview is restricted for your role.</div>`;
    }

    const monthPrefix = todayISO.slice(0, 7);
    let todaySpent = 0;
    let monthSpent = 0;
    let monthIncome = 0;
    let monthlyBudgetCap = 0;

    state.finance.forEach((f) => {
        const amt = Number(f.amount) || 0;
        if (f.recordType === "expense") {
            if (f.date === todayISO) todaySpent += amt;
            if ((f.date || "").startsWith(monthPrefix)) monthSpent += amt;
        } else if (f.recordType === "income" && (f.date || "").startsWith(monthPrefix)) {
            monthIncome += amt;
        } else if (f.recordType === "budget") {
            monthlyBudgetCap += amt;
        }
    });

    const denominator = monthlyBudgetCap > 0 ? monthlyBudgetCap : (monthIncome > 0 ? monthIncome : 0);
    const pct = denominator > 0 ? Math.min(100, Math.round((monthSpent / denominator) * 100)) : 0;
    const remaining = denominator > 0 ? denominator - monthSpent : monthIncome - monthSpent;

    return `
        <div class="space-y-3">
            <div class="grid grid-cols-2 gap-2.5">
                <div class="subtle-card p-3">
                    <p class="text-[11px] muted-text font-semibold">Spent Today</p>
                    <p class="font-display text-lg font-extrabold mt-0.5">${formatCurrency(todaySpent)}</p>
                </div>
                <div class="subtle-card p-3">
                    <p class="text-[11px] muted-text font-semibold">Month Spent</p>
                    <p class="font-display text-lg font-extrabold mt-0.5">${formatCurrency(monthSpent)}</p>
                </div>
            </div>
            <div>
                <div class="flex justify-between text-xs font-semibold mb-1">
                    <span class="muted-text">${monthlyBudgetCap > 0 ? "Monthly Budget Used" : "Monthly Cashflow"}</span>
                    <span class="${remaining < 0 ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}">${remaining >= 0 ? `${formatCurrency(remaining)} left` : `${formatCurrency(Math.abs(remaining))} over`}</span>
                </div>
                <div class="w-full h-2.5 rounded-full bg-black/15 dark:bg-white/15 overflow-hidden">
                    <div class="h-full rounded-full ${pct > 90 ? "bg-rose-500" : "bg-teal-500"}" style="width:${pct}%"></div>
                </div>
            </div>
            <button type="button" id="dash-quick-expense-btn" class="btn-secondary w-full py-2 rounded-full text-xs font-bold">+ Log Expense</button>
        </div>
    `;
}

// 6. Today's Meals & Nutrition Overview
function renderMealsWidget() {
    const weekId = getWeekId(new Date());
    const dayKey = getDayKey(new Date());
    const plan = state.mealPlans[weekId] || {};
    const slots = [
        { key: "breakfast", label: "Breakfast", icon: "🌅" },
        { key: "lunch",     label: "Lunch",     icon: "☀️" },
        { key: "snackAM",   label: "Snack",     icon: "🍓" },
        { key: "dinner",    label: "Dinner",    icon: "🌙" }
    ];

    let estCalories = 0;
    const rows = slots.map((s) => {
        const val = plan[s.key]?.[dayKey] || "";
        const found = MEAL_CATALOG.find((m) => m.name === val);
        if (found) estCalories += found.calories || 0;
        return { ...s, meal: val };
    });

    const primary = getPrimaryProfile();
    const target = getNutritionTargetsForProfile(primary);

    return `
        <div class="space-y-2.5">
            <div class="grid grid-cols-2 gap-2">
                ${rows.map((r) => `
                    <div class="subtle-card p-3">
                        <p class="text-[10px] font-bold uppercase muted-text">${r.icon} ${r.label}</p>
                        <p class="text-xs font-semibold mt-0.5 truncate">${r.meal ? escapeHtml(r.meal) : `<span class="italic muted-text">Not planned</span>`}</p>
                    </div>
                `).join("")}
            </div>
            <div class="flex items-center justify-between text-xs pt-1">
                <span class="muted-text">Est. Planned Calories (${escapeHtml(primary?.name || "Default")}):</span>
                <span class="font-bold">${estCalories} / ${target.calories} kcal</span>
            </div>
        </div>
    `;
}

// 7. Family Activity, Profiles & School Spotlight
function renderFamilyWidget(todayISO) {
    const hwSoon = getHomeworkDueSoon(2);
    const choresToday = state.homeItems.filter((h) => h.recordType === "chore" && !h.completed && (!h.dueDate || h.dueDate <= todayISO));

    return `
        <div class="space-y-3.5">
            <div class="flex flex-wrap gap-2">
                ${state.profiles.length === 0
                    ? `<p class="text-xs muted-text">Add family members in People.</p>`
                    : state.profiles.map((p) => `
                        <button type="button" data-dash-profile="${escapeHtml(p.id)}" class="subtle-card gaze-target px-3 py-1.5 rounded-full flex items-center gap-2 transition-all">
                            <span>${escapeHtml(p.avatar || "🐻")}</span>
                            <span class="text-xs font-bold">${escapeHtml(p.name)}</span>
                        </button>
                    `).join("")
                }
            </div>

            ${hwSoon.length > 0 ? `
                <div class="p-3.5 rounded-2xl bg-blue-500/15 border border-blue-400/30 space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-300">🎒 Homework &amp; Exams Due Soon</p>
                    ${hwSoon.slice(0, 3).map((item) => {
                        const prof = getProfileById(item.profileId);
                        return `
                            <div class="flex items-center justify-between text-xs">
                                <span class="font-semibold truncate pr-2">${prof ? `${escapeHtml(prof.name)}: ` : ""}${escapeHtml(item.title)}</span>
                                <span class="muted-text flex-shrink-0">${escapeHtml(formatDateShort(item.dueDate))}</span>
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : ""}

            ${choresToday.length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">🪴 Household Chores (${choresToday.length})</p>
                    ${choresToday.slice(0, 3).map((c) => {
                        const assignee = getProfileById(c.assignedTo);
                        return `
                            <div class="subtle-card px-3.5 py-2 flex items-center justify-between text-xs">
                                <span class="font-semibold truncate">${escapeHtml(c.title || c.name)}</span>
                                <span class="muted-text">${assignee ? `${escapeHtml(assignee.avatar || "🐻")} ${escapeHtml(assignee.name)}` : "Anyone"}</span>
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : `<p class="text-xs muted-text">No overdue school items or pending household chores right now.</p>`}
        </div>
    `;
}

// 8. Birthdays, Anniversaries & Special Events
function renderEventsWidget() {
    const events = getUpcomingBirthdaysAndEvents(60);
    if (events.length === 0) {
        return `<div class="subtle-card p-5 text-center text-xs muted-text">Add dates of birth in People or anniversaries in Calendar to see countdowns here.</div>`;
    }
    return `
        <div class="space-y-2">
            ${events.slice(0, 5).map((ev) => `
                <div class="subtle-card px-3.5 py-2 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="text-lg">${escapeHtml(ev.icon)}</span>
                        <div class="min-w-0">
                            <p class="text-xs font-bold truncate">${escapeHtml(ev.title)}</p>
                            <p class="text-[11px] muted-text">${escapeHtml(formatDateShort(ev.date))}</p>
                        </div>
                    </div>
                    <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">
                        ${ev.daysLeft === 0 ? "Today!" : `${ev.daysLeft}d`}
                    </span>
                </div>
            `).join("")}
        </div>
    `;
}

// 9. Life Inbox Quick Triage
function renderInboxWidget() {
    return `
        <div class="space-y-3">
            <form id="dash-inbox-form" class="flex gap-2">
                <input id="dash-inbox-input" required class="app-input flex-1 px-3.5 py-2 rounded-full text-xs" placeholder="Quick capture to Life Inbox...">
                <button type="submit" class="btn-primary px-4 rounded-full text-xs">Save</button>
            </form>
            ${state.inbox.length === 0
                ? `<p class="text-xs muted-text text-center py-2">Inbox is clear! Capture ideas anytime.</p>`
                : `
                    <div class="space-y-1.5">
                        ${state.inbox.slice(0, 3).map((item) => `
                            <div class="subtle-card px-3.5 py-2 text-xs font-semibold truncate">💌 ${escapeHtml(item.title)}</div>
                        `).join("")}
                        ${state.inbox.length > 3 ? `<p class="text-[11px] muted-text text-right">+${state.inbox.length - 3} more in Life Inbox</p>` : ""}
                    </div>
                `
            }
        </div>
    `;
}

// ============================================================================
// WIDGET CUSTOMIZATION MODAL (SHOW/HIDE, REORDER, RESIZE)
// ============================================================================

function openCustomizeDashboardModal(container, navigate) {
    let working = JSON.parse(JSON.stringify(getNormalizedWidgetsConfig()));

    const renderList = (bodyEl) => {
        const listEl = bodyEl.querySelector("#custom-widgets-list");
        if (!listEl) return;
        listEl.innerHTML = working.map((w, idx) => {
            const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
            return `
                <div class="subtle-card p-3 flex items-center justify-between gap-2" data-w-idx="${idx}">
                    <label class="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input type="checkbox" class="app-checkbox w-vis-cb" ${w.visible ? "checked" : ""}>
                        <span class="text-base">${def?.icon || "🧁"}</span>
                        <span class="text-xs sm:text-sm font-bold truncate">${escapeHtml(def?.title || w.id)}</span>
                    </label>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        <select class="w-size-sel app-input px-2.5 py-1 rounded-full text-[11px] font-semibold">
                            <option value="compact" ${w.size === "compact" ? "selected" : ""}>Compact</option>
                            <option value="standard" ${w.size === "standard" ? "selected" : ""}>Standard</option>
                            <option value="wide" ${w.size === "wide" ? "selected" : ""}>Wide</option>
                        </select>
                        <button type="button" class="w-up-btn icon-btn w-7 h-7 rounded-full text-xs" ${idx === 0 ? "disabled" : ""} title="Move Up">↑</button>
                        <button type="button" class="w-down-btn icon-btn w-7 h-7 rounded-full text-xs" ${idx === working.length - 1 ? "disabled" : ""} title="Move Down">↓</button>
                    </div>
                </div>
            `;
        }).join("");

        listEl.querySelectorAll("[data-w-idx]").forEach((row) => {
            const idx = Number(row.dataset.wIdx);
            row.querySelector(".w-vis-cb")?.addEventListener("change", (e) => {
                working[idx].visible = e.target.checked;
            });
            row.querySelector(".w-size-sel")?.addEventListener("change", (e) => {
                working[idx].size = e.target.value;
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

    openModal("🪄 Customize Spatial Bento Grid", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Show or hide bento cards, adjust card spans, or reorder your layout.</p>
            <div id="custom-widgets-list" class="space-y-2 max-h-[55vh] overflow-y-auto custom-scroll pr-1"></div>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="reset-widgets-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Reset Preset</button>
                <button type="button" id="save-widgets-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Layout</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            renderList(bodyEl);

            bodyEl.querySelector("#reset-widgets-btn")?.addEventListener("click", () => {
                const preset = DASHBOARD_PRESETS[state.userPrefs.dashboardPreset] || DASHBOARD_PRESETS.personal;
                working = JSON.parse(JSON.stringify(preset.widgets));
                renderList(bodyEl);
            });

            bodyEl.querySelector("#save-widgets-btn")?.addEventListener("click", async () => {
                await saveUserPrefs({ dashboardWidgets: working });
                closeModal();
                showToast("Spatial Bento layout saved!", "success");
                renderDashboard(container, navigate, { animate: false });
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindWeatherCardButtons(container, navigate) {
    container.querySelector("#weather-detect-btn")?.addEventListener("click", () => detectBrowserWeather(container, navigate));
    container.querySelector("#weather-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
}

function bindDashboardEvents(container, navigate, todayISO) {
    container.querySelectorAll("[data-dash-nav]").forEach((btn) => {
        btn.addEventListener("click", () => navigate(btn.dataset.dashNav));
    });

    container.querySelectorAll("[data-dash-drawer]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (btn.dataset.dashDrawer === "inbox") openLifeInboxDrawer();
        });
    });

    container.querySelector("#hero-alerts-btn")?.addEventListener("click", openNotificationsDrawer);
    container.querySelector("#hero-quick-add-btn")?.addEventListener("click", () => openQuickAddModal("task"));
    container.querySelector("#dash-quick-expense-btn")?.addEventListener("click", () => openQuickAddModal("expense"));

    bindWeatherCardButtons(container, navigate);

    container.querySelectorAll("[data-preset-key]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const key = btn.dataset.presetKey;
            const preset = DASHBOARD_PRESETS[key];
            if (!preset) return;
            await saveUserPrefs({
                dashboardPreset: key,
                dashboardWidgets: JSON.parse(JSON.stringify(preset.widgets))
            });
            showToast(`Switched to ${preset.label} Bento`, "info");
        });
    });

    container.querySelector("#customize-dashboard-btn")?.addEventListener("click", () => openCustomizeDashboardModal(container, navigate));
    container.querySelector("#empty-customize-btn")?.addEventListener("click", () => openCustomizeDashboardModal(container, navigate));

    // Inline Task Toggle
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
            }
        });
    });

    // Inline Habit Toggle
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
        btn.addEventListener("click", () => navigate("people"));
    });

    // Inline Inbox Capture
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