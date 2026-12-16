import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
    updateDoc,
    serverTimestamp
} from "../firebase.js";

import {
    DASHBOARD_WIDGETS,
    DASHBOARD_PRESETS,
    getDailyHeroTheme,
    getWeatherMeta,
    getNutritionTargetsForProfile,
    resolveMealNutrition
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

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon
} from "../avatars.js";

import {
    isAppointmentTask,
    renderAppointmentDetailsSnippet,
    openAppointmentWrapUpModal
} from "../appointments.js";

import {
    LITTLE_MENU_CATALOG,
    resolveLifeStage,
    resolveMealPlanSlot
} from "../life-stage.js";

import {
    render3DHydrationTumblerSVG,
    render3DFocusPrismSVG,
    render3DHabitsCubesSVG,
    render3DSpendVaultSVG,
    render3DSchoolPrismSVG
} from "../visual-charts.js";

let isFetchingWeather = false;
let lastWeatherFetchKey = "";
let isForecastExpanded = false;
let weatherSvgCounter = 0;

const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];

const WIDGET_KW_ICON = {
    schedule:  "my-day",
    tasks:     "my-day",
    reminders: "bell",
    goals:     "goals",
    budget:    "money",
    meals:     "meals",
    family:    "people",
    events:    "calendar",
    inbox:     "inbox"
};

const PRESET_KW_ICON = {
    personal:  "sparkles",
    family:    "family",
    student:   "school-work",
    work:      "school-work",
    household: "household",
    wellness:  "health"
};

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

export function renderDashboard(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const now = new Date();
    const todayISO = getTodayISO(now);
    const hr = now.getHours();
    const greetingPrefix = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : hr < 21 ? "Good evening" : "Good night";
    const activeProfile = getProfileById(state.activeProfileId);
    const primaryProfile = getPrimaryProfile();
    const primaryStage = resolveLifeStage(primaryProfile);
    const displayName = activeProfile
        ? activeProfile.name
        : (state.user?.isAnonymous ? "Friend" : (state.user?.displayName?.split(" ")[0] || "Friend"));

    const shortDateStr = now.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

    const { theme: heroTheme } = getDailyHeroTheme(null, now);

    maybeFetchWeather(container, navigate);

    const activePreset = state.userPrefs.dashboardPreset || "personal";
    const widgetsConfig = getNormalizedWidgetsConfig();
    const visibleWidgets = widgetsConfig.filter((w) => w.visible);

    const todayTasksAll = filterByActiveProfile(state.tasks).filter((t) => t.date === todayISO);
    const todayTasksDone = todayTasksAll.filter((t) => t.completed).length;
    const tasksPct = todayTasksAll.length > 0 ? Math.round((todayTasksDone / todayTasksAll.length) * 100) : 0;

    const overdueCount = getOverdueTasks(state.activeProfileId).length;
    const alertCount = state.notifications.length;

    const habits = filterByActiveProfile(state.habits);
    const habitsDone = habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;
    const habitsPct = habits.length > 0 ? Math.round((habitsDone / habits.length) * 100) : 0;

    const weekId = getWeekId(now);
    const dayKey = getDayKey(now);
    const healthDoc = state.healthLogs[`${primaryProfile?.id || "default"}_${weekId}`] || {};
    const targets = getNutritionTargetsForProfile(primaryProfile);
    const waterGoal = Number(healthDoc.waterGoal) || targets.waterGoal || 8;
    const waterToday = Number((healthDoc.weeklyLog || {})[dayKey]?.waterIntake) || 0;
    const waterPct = Math.min(100, Math.round((waterToday / waterGoal) * 100));
    const moodToday = (healthDoc.weeklyLog || {})[dayKey]?.mood || "🙂";
    const hydrationTitle = primaryStage.tier === "baby"
        ? "Feeds / Oz"
        : primaryStage.tier === "toddler"
            ? "Sippy Cups"
            : "Hydration";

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
    const isOverBudget = monthBudget > 0 && monthSpent > monthBudget;
    const schoolDueCount = getHomeworkDueSoon(7).length;

    const boxAnimClass = animate ? "stagger-box" : "";

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <div class="hero-stage-perspective">
                <section
                    id="dash-daily-hero"
                    data-hero-tone="${escapeHtml(heroTheme.tone)}"
                    class="daily-hero gaze-target hero-theme-${escapeHtml(heroTheme.id)} ${animate ? "hero-animate-in" : ""}"
                >
                    <img
                        id="hero-bg-img"
                        src="${escapeHtml(heroTheme.customArtPath)}"
                        data-base-src="${escapeHtml(heroTheme.customArtPath.replace(/\.(png|jpe?g|webp)$/i, ""))}"
                        alt=""
                        aria-hidden="true"
                        class="hero-custom-art"
                        decoding="async"
                    >

                    <div class="hero-scene-art" aria-hidden="true">
                        ${renderHeroSceneSVG(heroTheme.id)}
                    </div>

                    <div class="hero-particles" aria-hidden="true">
                        ${renderHeroParticles(heroTheme.particleType)}
                    </div>

                    <div class="hero-sheen-sweep" aria-hidden="true"></div>

                    ${(overdueCount > 0 || alertCount > 0) ? `
                        <div class="hero-top-controls">
                            ${overdueCount > 0 ? `
                                <button type="button" data-dash-nav="my-day" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/90 hover:bg-rose-500 text-white text-[11px] font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap">
                                    ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                                    <span>${overdueCount} Overdue</span>
                                </button>
                            ` : ""}
                            ${alertCount > 0 ? `
                                <button type="button" id="hero-alerts-btn" class="hero-switcher-pill px-2.5 inline-flex items-center gap-1 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap" title="View Alerts">
                                    ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                                    <span>${alertCount}</span>
                                </button>
                            ` : ""}
                        </div>
                    ` : ""}

                    <div class="hero-foreground">
                        <div class="my-auto w-full flex flex-col lg:flex-row lg:items-center justify-between gap-6 pt-5 sm:pt-4 lg:pt-2">

                            <div class="flex-1 min-w-0 lg:pl-[31%] xl:pl-[33%] flex flex-col justify-center">
                                <h1 class="hero-script-title">
                                    <span id="hero-greeting-text" data-user-name="${escapeHtml(displayName)}">${escapeHtml(greetingPrefix)}, ${escapeHtml(displayName)}</span>
                                    <span class="inline-block ml-1.5 align-middle">${renderKawaiiIcon("sparkles", { size: "md" })}</span>
                                </h1>

                                <p class="hero-tagline mt-2 max-w-md">
                                    ${escapeHtml(heroTheme.taglineLine1)} ${escapeHtml(heroTheme.taglineLine2)}
                                </p>

                                <div class="flex flex-wrap items-center gap-2.5 mt-4">
                                    ${heroTheme.tiles.map((tile, idx) => `
                                        <button
                                            type="button"
                                            data-dash-nav="${escapeHtml(tile.view)}"
                                            class="hero-dock-tile ${animate ? "hero-tile-pop" : ""}"
                                            style="--tile-i: ${idx};"
                                            title="Open ${escapeHtml(tile.label)}"
                                        >
                                            <span class="pointer-events-none">${renderKawaiiIcon(tile.view || "sparkles", { size: "md" })}</span>
                                            <span class="text-[11px] font-bold tracking-tight leading-none pointer-events-none">${escapeHtml(tile.label)}</span>
                                        </button>
                                    `).join("")}
                                </div>
                            </div>

                            <div class="weather-float-panel ${animate ? "hero-capsule-pop" : ""} flex-shrink-0 self-center">
                                <div class="space-y-1.5">
                                    <div id="hero-live-clock" class="clock-playful-time whitespace-nowrap">
                                        ${escapeHtml(timeStr)}
                                    </div>
                                    <button
                                        type="button"
                                        data-dash-nav="calendar"
                                        class="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full bg-white/25 hover:bg-white/38 backdrop-blur-md text-[11px] font-bold shadow-sm whitespace-nowrap transition-all cursor-pointer"
                                        title="Open Calendar"
                                    >
                                        ${renderKawaiiCalendarIcon(now.getDate())}
                                        <span>${escapeHtml(shortDateStr)}</span>
                                    </button>
                                </div>

                                <div id="dash-weather-card" class="w-full pt-1">
                                    ${renderWeatherCardContent()}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <div id="weather-forecast-drawer" class="weather-forecast-drawer ${isForecastExpanded ? "is-open" : ""}">
                    <div class="weather-forecast-inner">
                        <div id="dash-weather-forecast-body">
                            ${renderSevenDayForecastStrip()}
                        </div>
                    </div>
                </div>
            </div>

            <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">
                ${render3DHomeMetricCard({
                    nav: "health",
                    title: hydrationTitle,
                    value: `${waterToday}/${waterGoal}`,
                    subtitle: `${primaryStage.hydrationUnit} • Mood ${moodToday}`,
                    badge: `${waterPct}%`,
                    badgeClass: waterPct >= 80 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-sky-500/20 text-sky-600 dark:text-sky-300",
                    tint: "linear-gradient(145deg, rgba(56,189,248,0.16), rgba(14,165,233,0.06), transparent 82%)",
                    artHtml: render3DHydrationTumblerSVG(waterPct, { sizeClass: "w-14 h-16", showFace: true }),
                    staggerIdx: 0,
                    animClass: boxAnimClass
                })}
                ${render3DHomeMetricCard({
                    nav: "my-day",
                    title: "Today's Focus",
                    value: `${todayTasksDone}/${todayTasksAll.length}`,
                    subtitle: todayTasksAll.length > 0 ? `${tasksPct}% tasks done` : "Open day ahead",
                    badge: todayTasksAll.length > 0 ? `${tasksPct}%` : "Clear",
                    badgeClass: tasksPct >= 80 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-amber-500/20 text-amber-700 dark:text-amber-300",
                    tint: "linear-gradient(145deg, rgba(251,146,60,0.16), rgba(244,63,94,0.06), transparent 82%)",
                    artHtml: render3DFocusPrismSVG(tasksPct),
                    staggerIdx: 1,
                    animClass: boxAnimClass
                })}
                ${render3DHomeMetricCard({
                    nav: "goals",
                    title: "Daily Habits",
                    value: `${habitsDone}/${habits.length}`,
                    subtitle: habits.length > 0 ? `${habitsPct}% streak progress` : "Add daily habits",
                    badge: habits.length > 0 ? `${habitsPct}%` : "Start",
                    badgeClass: habitsPct >= 80 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-violet-500/20 text-violet-600 dark:text-violet-300",
                    tint: "linear-gradient(145deg, rgba(168,85,247,0.16), rgba(236,72,153,0.06), transparent 82%)",
                    artHtml: render3DHabitsCubesSVG(habitsPct),
                    staggerIdx: 2,
                    animClass: boxAnimClass
                })}
                ${canSeeFinance
                    ? render3DHomeMetricCard({
                        nav: "money",
                        title: "Month Spend",
                        value: formatCurrency(monthSpent),
                        subtitle: monthBudget > 0 ? `${budgetPct}% of ${formatCurrency(monthBudget)}` : "Tap to view budgets",
                        badge: monthBudget > 0 ? (isOverBudget ? "Over" : `${budgetPct}%`) : "Vault",
                        badgeClass: isOverBudget || budgetPct > 90
                            ? "bg-rose-500/20 text-rose-600 dark:text-rose-300"
                            : "bg-teal-500/20 text-teal-700 dark:text-teal-300",
                        tint: isOverBudget
                            ? "linear-gradient(145deg, rgba(244,63,94,0.16), rgba(245,158,11,0.08), transparent 82%)"
                            : "linear-gradient(145deg, rgba(20,184,166,0.16), rgba(251,191,36,0.08), transparent 82%)",
                        artHtml: render3DSpendVaultSVG(budgetPct, isOverBudget || budgetPct > 90),
                        staggerIdx: 3,
                        animClass: boxAnimClass
                    })
                    : render3DHomeMetricCard({
                        nav: "school-work",
                        title: "School & Tasks",
                        value: String(schoolDueCount),
                        subtitle: "Due this week",
                        badge: schoolDueCount > 0 ? `${schoolDueCount} due` : "All set",
                        badgeClass: "bg-blue-500/20 text-blue-600 dark:text-blue-300",
                        tint: "linear-gradient(145deg, rgba(59,130,246,0.16), rgba(99,102,241,0.08), transparent 82%)",
                        artHtml: render3DSchoolPrismSVG(Math.min(100, schoolDueCount * 20)),
                        staggerIdx: 3,
                        animClass: boxAnimClass
                    })
                }
            </section>

            <section class="flex flex-wrap items-center justify-between gap-3 ${boxAnimClass}" style="--stagger-i: 4;">
                <div class="subtab-bar">
                    ${Object.entries(DASHBOARD_PRESETS).map(([presetKey, preset]) => `
                        <button
                            type="button"
                            data-preset-key="${presetKey}"
                            class="subtab-btn inline-flex items-center gap-1.5 ${activePreset === presetKey ? "active font-bold" : ""}"
                        >
                            ${renderKawaiiIcon(PRESET_KW_ICON[presetKey] || "sparkles", { size: "xs", animate: false })}
                            <span>${escapeHtml(preset.label)}</span>
                        </button>
                    `).join("")}
                </div>

                <button type="button" id="customize-dashboard-btn" class="btn-secondary gaze-target px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5">
                    ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                    <span>Customize Bento</span>
                </button>
            </section>

            ${visibleWidgets.length === 0 ? `
                <div class="surface-card rounded-[30px] p-10 text-center ${boxAnimClass}" style="--stagger-i: 5;">
                    <div class="mb-2 flex justify-center">${renderKawaiiIcon("customize", { size: "xl" })}</div>
                    <h2 class="font-display text-lg font-bold">All dashboard cards are hidden</h2>
                    <p class="text-sm muted-text mt-1 mb-4">Turn cards back on or pick a preset layout above.</p>
                    <button type="button" id="empty-customize-btn" class="btn-primary px-5 py-2.5 rounded-full text-sm">Customize Bento</button>
                </div>
            ` : `
                <section class="dashboard-widget-grid">
                    ${visibleWidgets.map((w, idx) => renderWidgetShell(w, todayISO, 5 + idx, boxAnimClass)).join("")}
                </section>
            `}
        </div>
    `;

    bindHeroImageLoader(container);
    bindDashboardEvents(container, navigate, todayISO);
}

function render3DHomeMetricCard({ nav, title, value, subtitle, badge, badgeClass, tint, artHtml, staggerIdx = 0, animClass = "" }) {
    return `
        <button
            type="button"
            data-dash-nav="${escapeHtml(nav)}"
            class="bc-3d-card bento-metric-orb gaze-target ${animClass} p-4 text-left flex items-center gap-3.5 w-full h-full"
            style="--stagger-i: ${staggerIdx}; --bc-i: ${staggerIdx}; background: ${tint};"
        >
            ${artHtml}
            <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text truncate">${escapeHtml(title)}</p>
                    <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${badgeClass}">${escapeHtml(badge)}</span>
                </div>
                <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate">${escapeHtml(value)}</p>
                <p class="text-[11px] muted-text truncate">${escapeHtml(subtitle)}</p>
            </div>
        </button>
    `;
}

function renderKawaiiCalendarIcon(dayNumber = new Date().getDate()) {
    const uid = ++weatherSvgCounter;
    return `
        <span class="kw-mini-cal" aria-hidden="true">
            <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="kwCalTop_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#fb7185"/>
                        <stop offset="100%" stop-color="#ec4899"/>
                    </linearGradient>
                    <linearGradient id="kwCalBody_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="100%" stop-color="#fce7f3"/>
                    </linearGradient>
                </defs>
                <rect x="11" y="18" width="78" height="72" rx="22" fill="url(#kwCalBody_${uid})" stroke="#ffffff" stroke-width="4"/>
                <path d="M11 38 C11 25 20 18 33 18 L67 18 C80 18 89 25 89 38 L89 45 L11 45 Z" fill="url(#kwCalTop_${uid})"/>
                <rect x="27" y="8" width="11" height="20" rx="5.5" fill="#fde047" stroke="#ffffff" stroke-width="2.5"/>
                <rect x="62" y="8" width="11" height="20" rx="5.5" fill="#fde047" stroke="#ffffff" stroke-width="2.5"/>
                <circle cx="43" cy="33" r="3" fill="#ffffff"/>
                <circle cx="57" cy="33" r="3" fill="#ffffff"/>
                <path d="M46.5 37.5 Q50 41 53.5 37.5" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
                <ellipse cx="26" cy="74" rx="6" ry="3.5" fill="#f9a8d4" opacity="0.72"/>
                <ellipse cx="74" cy="74" rx="6" ry="3.5" fill="#f9a8d4" opacity="0.72"/>
                <text x="50" y="77" text-anchor="middle" font-size="34" font-weight="900" fill="#1e1b4b" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(String(dayNumber))}</text>
                <path class="kw-star" d="M88 12 L90 6 L92 12 L98 14 L92 16 L90 22 L88 16 L82 14 Z" fill="#fef08a"/>
            </svg>
        </span>
    `;
}

function renderKawaiiLocationPinIcon(extraClass = "") {
    const uid = ++weatherSvgCounter;
    return `
        <span class="kw-mini-pin ${extraClass}" aria-hidden="true">
            <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="kwPinGrad_${uid}" x1="20%" y1="10%" x2="85%" y2="90%">
                        <stop offset="0%" stop-color="#ff7eb3"/>
                        <stop offset="55%" stop-color="#f43f5e"/>
                        <stop offset="100%" stop-color="#be123c"/>
                    </linearGradient>
                </defs>
                <ellipse class="kw-pin-ripple" cx="50" cy="88" rx="22" ry="7.5" fill="none" stroke="#fda4af" stroke-width="4.5"/>
                <ellipse cx="50" cy="88" rx="13" ry="4.5" fill="rgba(15, 23, 42, 0.20)"/>
                <g class="kw-pin-body">
                    <path d="M50 8 C29 8 15 23 15 43 C15 64 41 81 47 86 C48.8 87.5 51.2 87.5 53 86 C59 81 85 64 85 43 C85 23 71 8 50 8 Z" fill="url(#kwPinGrad_${uid})" stroke="#ffffff" stroke-width="4.5"/>
                    <ellipse cx="34" cy="24" rx="9" ry="4.5" fill="rgba(255,255,255,0.52)" transform="rotate(-32 34 24)"/>
                    <path d="M50 56 C50 56 34 46.5 34 36.8 C34 31.4 38.2 27.5 43 27.5 C46.2 27.5 48.7 29.3 50 31.8 C51.3 29.3 53.8 27.5 57 27.5 C61.8 27.5 66 31.4 66 36.8 C66 46.5 50 56 50 56 Z" fill="#ffffff"/>
                    <path class="kw-star" d="M84 14 L86 8 L88 14 L94 16 L88 18 L86 24 L84 18 L78 16 Z" fill="#fef08a"/>
                </g>
            </svg>
        </span>
    `;
}

function bindHeroImageLoader(container) {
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

function getWeatherSceneKind(code = 0, isDay = 1) {
    if (code >= 95) return "storm";
    if (code >= 71 && code <= 86) return "snow";
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
    if (code === 3 || (code >= 45 && code <= 48)) return "cloudy";
    if (!isDay) return code >= 1 ? "night-cloudy" : "night-clear";
    if (code === 1 || code === 2) return "partly-sunny";
    return "sunny";
}

function renderKawaiiWeatherSVG(code = 0, isDay = 1) {
    const kind = getWeatherSceneKind(code, isDay);
    const uid = ++weatherSvgCounter;

    const cuteCloud = (gradId, yShift = 0, sleepy = false) => `
        <g class="kw-cloud-bob" transform="translate(0, ${yShift})">
            <path d="M25 74 C16 74 11 67 13 59 C14 52 21 48 27 49 C30 39 40 34 50 36 C59 37 66 43 68 50 C75 49 83 54 84 62 C85 69 79 74 71 74 Z" fill="url(#${gradId})" stroke="rgba(255,255,255,0.88)" stroke-width="1.8"/>
            <ellipse cx="42" cy="44" rx="11" ry="4.5" fill="rgba(255,255,255,0.68)" transform="rotate(-14 42 44)"/>
            ${sleepy ? `
                <path d="M35 60 Q39 63.5 43 60 M55 60 Q59 63.5 63 60" fill="none" stroke="#312e81" stroke-width="2.2" stroke-linecap="round"/>
                <ellipse cx="32" cy="64" rx="4" ry="2.3" fill="#f472b6" opacity="0.58"/>
                <ellipse cx="66" cy="64" rx="4" ry="2.3" fill="#f472b6" opacity="0.58"/>
                <path d="M46 64 Q49 67 52 64" fill="none" stroke="#312e81" stroke-width="2" stroke-linecap="round"/>
            ` : `
                <g class="kw-eyes">
                    <circle cx="39" cy="59" r="3.4" fill="#1e1b4b"/>
                    <circle cx="59" cy="59" r="3.4" fill="#1e1b4b"/>
                    <circle cx="40.2" cy="57.8" r="1.2" fill="#ffffff"/>
                    <circle cx="60.2" cy="57.8" r="1.2" fill="#ffffff"/>
                </g>
                <ellipse cx="32" cy="63.5" rx="4.2" ry="2.4" fill="#fb7185" opacity="0.58"/>
                <ellipse cx="66" cy="63.5" rx="4.2" ry="2.4" fill="#fb7185" opacity="0.58"/>
                <path d="M45.5 62.5 Q49 66.5 52.5 62.5" fill="none" stroke="#1e1b4b" stroke-width="2.1" stroke-linecap="round"/>
            `}
        </g>
    `;

    if (kind === "night-clear") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <radialGradient id="kwNightSky_${uid}" cx="45%" cy="42%" r="54%">
                            <stop offset="0%" stop-color="#4338ca"/>
                            <stop offset="62%" stop-color="#1e1b4b"/>
                            <stop offset="100%" stop-color="#0f172a" stop-opacity="0.92"/>
                        </radialGradient>
                        <radialGradient id="kwMoonBody_${uid}" cx="30%" cy="28%" r="74%">
                            <stop offset="0%" stop-color="#fef9c3"/>
                            <stop offset="52%" stop-color="#fde047"/>
                            <stop offset="100%" stop-color="#f59e0b"/>
                        </radialGradient>
                    </defs>
                    <circle cx="50" cy="50" r="41" fill="url(#kwNightSky_${uid})" stroke="rgba(199,210,254,0.68)" stroke-width="2.2"/>
                    <circle cx="50" cy="50" r="35" fill="none" stroke="rgba(254,240,138,0.22)" stroke-width="1" stroke-dasharray="3 4"/>
                    <path class="kw-star" style="animation-delay:0s;" d="M72 24 L74 18 L76 24 L82 26 L76 28 L74 34 L72 28 L66 26 Z" fill="#fef08a"/>
                    <path class="kw-star" style="animation-delay:-1.2s;" d="M23 28 L24.5 24 L26 28 L30 29.5 L26 31 L24.5 35 L23 31 L19 29.5 Z" fill="#e0e7ff"/>
                    <circle class="kw-star" style="animation-delay:-0.6s;" cx="77" cy="64" r="2.4" fill="#fde047"/>
                    <circle class="kw-star" style="animation-delay:-1.8s;" cx="26" cy="72" r="2" fill="#c4b5fd"/>
                    <g class="kw-moon-rock">
                        <path d="M59 23 C41 22 25 36 25 54 C25 71 40 83 58 80 C68 78 75 72 79 65 C68 69 55 64 51 52 C47 41 51 30 59 23 Z" fill="url(#kwMoonBody_${uid})" stroke="#fef9c3" stroke-width="1.4"/>
                        <path d="M35 52 Q39 56 43 52" fill="none" stroke="#78350f" stroke-width="2.2" stroke-linecap="round"/>
                        <ellipse cx="37" cy="59" rx="4.2" ry="2.4" fill="#fb7185" opacity="0.65"/>
                        <path d="M44 61 Q47.5 64.5 51 61" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
                    </g>
                    <text x="61" y="47" font-size="10" font-weight="800" fill="#e0e7ff" class="kw-zzz" font-family="Plus Jakarta Sans, sans-serif">z</text>
                    <text x="70" y="40" font-size="8" font-weight="800" fill="#c4b5fd" class="kw-zzz" style="animation-delay:-1.1s;" font-family="Plus Jakarta Sans, sans-serif">z</text>
                </svg>
            </div>
        `;
    }

    if (kind === "night-cloudy") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <radialGradient id="kwNightSky_${uid}" cx="45%" cy="42%" r="54%">
                            <stop offset="0%" stop-color="#4338ca"/>
                            <stop offset="68%" stop-color="#1e1b4b"/>
                            <stop offset="100%" stop-color="#0f172a" stop-opacity="0.9"/>
                        </radialGradient>
                        <radialGradient id="kwMoonBody_${uid}" cx="30%" cy="28%" r="74%">
                            <stop offset="0%" stop-color="#fef9c3"/>
                            <stop offset="60%" stop-color="#fde047"/>
                            <stop offset="100%" stop-color="#f59e0b"/>
                        </radialGradient>
                        <linearGradient id="kwNCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#f5f3ff"/>
                            <stop offset="100%" stop-color="#c4b5fd"/>
                        </linearGradient>
                    </defs>
                    <circle cx="50" cy="48" r="39" fill="url(#kwNightSky_${uid})" stroke="rgba(199,210,254,0.65)" stroke-width="2"/>
                    <path class="kw-star" d="M23 26 L24.5 21 L26 26 L31 27.5 L26 29 L24.5 34 L23 29 L18 27.5 Z" fill="#fef08a"/>
                    <circle class="kw-star" style="animation-delay:-1s;" cx="78" cy="24" r="2.2" fill="#e0e7ff"/>
                    <g class="kw-moon-rock" transform="translate(10, -8) scale(0.74)">
                        <path d="M62 20 C44 19 29 33 29 50 C29 66 43 78 60 75 C69 73 76 68 80 61 C69 65 57 60 53 49 C50 38 54 27 62 20 Z" fill="url(#kwMoonBody_${uid})"/>
                    </g>
                    ${cuteCloud(`kwNCloud_${uid}`, 9, true)}
                </svg>
            </div>
        `;
    }

    if (kind === "sunny") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <radialGradient id="kwSun_${uid}" cx="34%" cy="30%" r="70%">
                            <stop offset="0%" stop-color="#fef9c3"/>
                            <stop offset="45%" stop-color="#fde047"/>
                            <stop offset="85%" stop-color="#f59e0b"/>
                            <stop offset="100%" stop-color="#ea580c"/>
                        </radialGradient>
                    </defs>
                    <circle cx="50" cy="50" r="42" fill="rgba(254,240,138,0.28)"/>
                    <g class="kw-sun-rays" stroke="#fde047" stroke-width="5.2" stroke-linecap="round">
                        <line x1="50" y1="8" x2="50" y2="17"/>
                        <line x1="50" y1="83" x2="50" y2="92"/>
                        <line x1="8" y1="50" x2="17" y2="50"/>
                        <line x1="83" y1="50" x2="92" y2="50"/>
                        <line x1="20" y1="20" x2="26.5" y2="26.5"/>
                        <line x1="73.5" y1="73.5" x2="80" y2="80"/>
                        <line x1="80" y1="20" x2="73.5" y2="26.5"/>
                        <line x1="26.5" y1="73.5" x2="20" y2="80"/>
                    </g>
                    <circle cx="50" cy="50" r="27" fill="url(#kwSun_${uid})" stroke="#fef9c3" stroke-width="2"/>
                    <ellipse cx="41" cy="36" rx="9" ry="4" fill="rgba(255,255,255,0.58)" transform="rotate(-22 41 36)"/>
                    <g class="kw-eyes">
                        <circle cx="40.5" cy="49" r="3.8" fill="#431407"/>
                        <circle cx="59.5" cy="49" r="3.8" fill="#431407"/>
                        <circle cx="42" cy="47.5" r="1.4" fill="#ffffff"/>
                        <circle cx="61" cy="47.5" r="1.4" fill="#ffffff"/>
                    </g>
                    <ellipse cx="33" cy="55" rx="4.6" ry="2.6" fill="#fb7185" opacity="0.65"/>
                    <ellipse cx="67" cy="55" rx="4.6" ry="2.6" fill="#fb7185" opacity="0.65"/>
                    <path d="M45 55.5 Q50 61.5 55 55.5" fill="none" stroke="#431407" stroke-width="2.4" stroke-linecap="round"/>
                </svg>
            </div>
        `;
    }

    if (kind === "partly-sunny") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <radialGradient id="kwSun_${uid}" cx="35%" cy="30%" r="70%">
                            <stop offset="0%" stop-color="#fef9c3"/>
                            <stop offset="55%" stop-color="#fde047"/>
                            <stop offset="100%" stop-color="#f59e0b"/>
                        </radialGradient>
                        <linearGradient id="kwCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#ffffff"/>
                            <stop offset="100%" stop-color="#dbeafe"/>
                        </linearGradient>
                    </defs>
                    <g transform="translate(17, -12) scale(0.72)">
                        <g class="kw-sun-rays" stroke="#fde047" stroke-width="5.5" stroke-linecap="round">
                            <line x1="50" y1="8" x2="50" y2="18"/>
                            <line x1="82" y1="50" x2="92" y2="50"/>
                            <line x1="80" y1="20" x2="73" y2="27"/>
                            <line x1="20" y1="20" x2="27" y2="27"/>
                            <line x1="80" y1="80" x2="73" y2="73"/>
                        </g>
                        <circle cx="50" cy="50" r="26" fill="url(#kwSun_${uid})" stroke="#fef9c3" stroke-width="2"/>
                    </g>
                    ${cuteCloud(`kwCloud_${uid}`, 9, false)}
                </svg>
            </div>
        `;
    }

    if (kind === "rain") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="kwRCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#e0f2fe"/>
                            <stop offset="100%" stop-color="#93c5fd"/>
                        </linearGradient>
                    </defs>
                    ${cuteCloud(`kwRCloud_${uid}`, -6, false)}
                    <g fill="#38bdf8" stroke="#bae6fd" stroke-width="1">
                        <path class="kw-rain-drop" style="animation-delay:0s;" d="M32 72 C32 72 27 79 27 82 C27 84.8 29.2 87 32 87 C34.8 87 37 84.8 37 82 C37 79 32 72 32 72 Z"/>
                        <path class="kw-rain-drop" style="animation-delay:-0.38s;" d="M50 74 C50 74 45 81 45 84 C45 86.8 47.2 89 50 89 C52.8 89 55 86.8 55 84 C55 81 50 74 50 74 Z"/>
                        <path class="kw-rain-drop" style="animation-delay:-0.75s;" d="M68 72 C68 72 63 79 63 82 C63 84.8 65.2 87 68 87 C70.8 87 73 84.8 73 82 C73 79 68 72 68 72 Z"/>
                    </g>
                </svg>
            </div>
        `;
    }

    if (kind === "snow") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="kwSCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#ffffff"/>
                            <stop offset="100%" stop-color="#bae6fd"/>
                        </linearGradient>
                    </defs>
                    ${cuteCloud(`kwSCloud_${uid}`, -6, false)}
                    <g fill="#ffffff" stroke="#7dd3fc" stroke-width="1.2">
                        <circle class="kw-snow-flake" style="animation-delay:0s;" cx="31" cy="77" r="4"/>
                        <circle class="kw-snow-flake" style="animation-delay:-0.7s;" cx="50" cy="80" r="4.5"/>
                        <circle class="kw-snow-flake" style="animation-delay:-1.4s;" cx="68" cy="77" r="4"/>
                    </g>
                </svg>
            </div>
        `;
    }

    if (kind === "storm") {
        return `
            <div class="kw-weather-stage" aria-hidden="true">
                <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="kwTCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#cbd5e1"/>
                            <stop offset="100%" stop-color="#64748b"/>
                        </linearGradient>
                    </defs>
                    ${cuteCloud(`kwTCloud_${uid}`, -8, false)}
                    <polygon class="kw-lightning" points="53,63 40,80 49,80 45,95 62,75 52,75" fill="#fde047" stroke="#f59e0b" stroke-width="1.5" stroke-linejoin="round"/>
                </svg>
            </div>
        `;
    }

    return `
        <div class="kw-weather-stage" aria-hidden="true">
            <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="kwCCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="100%" stop-color="#e0f2fe"/>
                    </linearGradient>
                </defs>
                <path d="M40 46 C36 37 46 28 56 31 C64 26 77 32 76 42 C82 43 86 49 84 54 L36 54 Z" fill="rgba(226,232,240,0.78)"/>
                ${cuteCloud(`kwCCloud_${uid}`, 5, false)}
            </svg>
        </div>
    `;
}

function renderWeatherCardContent() {
    if (state.weather) {
        const w = state.weather;
        const highLow = w.forecast?.[0]
            ? `H ${Math.round(w.forecast[0].max)}° • L ${Math.round(w.forecast[0].min)}°`
            : "";

        return `
            <div class="flex flex-col items-center gap-1.5">
                <div class="flex items-center justify-center gap-2">
                    ${renderKawaiiWeatherSVG(w.code ?? 0, w.isDay ?? 1)}
                    <div class="text-left min-w-0">
                        <div class="font-display text-3xl font-extrabold leading-none drop-shadow-sm">${Math.round(w.temp)}°F</div>
                        <p class="text-xs font-bold opacity-95 truncate mt-1">${escapeHtml(w.label)}</p>
                        ${highLow ? `<p class="text-[11px] font-semibold opacity-80 mt-0.5 whitespace-nowrap">${escapeHtml(highLow)}</p>` : ""}
                    </div>
                </div>

                <div class="flex items-center justify-center flex-nowrap gap-2 pt-0.5">
                    <button type="button" id="weather-change-loc-btn" class="inline-flex items-center gap-1 text-[11px] font-bold opacity-95 hover:opacity-100 hover:underline max-w-[165px] whitespace-nowrap cursor-pointer" title="Change weather city">
                        ${renderKawaiiLocationPinIcon()}
                        <span class="truncate">${escapeHtml(w.city || "Local Area")}</span>
                    </button>
                    <button type="button" id="weather-7day-toggle-btn" class="weather-7day-btn whitespace-nowrap flex-shrink-0" aria-expanded="${isForecastExpanded ? "true" : "false"}">
                        <span>7 Days</span>
                        <span id="weather-7day-chevron">${isForecastExpanded ? "▴" : "▾"}</span>
                    </button>
                </div>
            </div>
        `;
    }

    const hr = new Date().getHours();
    const fallbackDay = hr >= 6 && hr < 19 ? 1 : 0;

    return `
        <div class="flex flex-col items-center gap-2">
            ${renderKawaiiWeatherSVG(fallbackDay ? 1 : 0, fallbackDay)}
            <div class="flex justify-center flex-nowrap gap-1.5">
                <button type="button" id="weather-detect-btn" class="inline-flex items-center gap-1 pl-2 pr-3 py-1 rounded-full bg-white text-slate-900 text-[11px] font-bold hover:bg-white/90 shadow-sm whitespace-nowrap cursor-pointer">
                    ${renderKawaiiLocationPinIcon("!w-4 !h-4")}
                    <span>Detect City</span>
                </button>
                <button type="button" id="weather-change-loc-btn" class="weather-7day-btn whitespace-nowrap">
                    Set City
                </button>
            </div>
        </div>
    `;
}

function renderLiveWeatherBackdropFX(themeClass) {
    if (themeClass === "weather-rainy") {
        const drops = [8, 17, 26, 35, 44, 53, 62, 71, 80, 89, 95];
        return drops.map((left, idx) => `
            <span class="weather-fx-streak" style="left:${left}%; --dur:${1.0 + (idx % 4) * 0.22}s; --delay:${-(idx * 0.35)}s;"></span>
        `).join("");
    }
    if (themeClass === "weather-snowy") {
        const flakes = [6, 16, 28, 39, 51, 63, 74, 85, 93];
        return flakes.map((left, idx) => `
            <span class="hero-particle particle-fall" style="left:${left}%; top:-12px; font-size:${11 + (idx % 4) * 2}px; color:rgba(255,255,255,0.92); --dur:${6 + (idx % 3) * 1.4}s; --delay:${-(idx * 0.7)}s; --drift:${idx % 2 === 0 ? "22px" : "-18px"};">❄️</span>
        `).join("");
    }
    if (themeClass === "weather-night") {
        const stars = [
            { l: "8%", t: "18%" }, { l: "22%", t: "62%" }, { l: "37%", t: "24%" },
            { l: "54%", t: "16%" }, { l: "68%", t: "58%" }, { l: "82%", t: "22%" }, { l: "92%", t: "64%" }
        ];
        return stars.map((s, idx) => `
            <span class="hero-particle particle-twinkle" style="left:${s.l}; top:${s.t}; font-size:${10 + (idx % 3) * 3}px; color:#fef08a; --dur:${2.6 + (idx % 3)}s; --delay:${-(idx * 0.5)}s;">✦</span>
        `).join("");
    }
    return `
        <span class="weather-fx-orb" style="width:180px;height:180px;top:-60px;left:8%;"></span>
        <span class="weather-fx-orb" style="width:220px;height:220px;bottom:-90px;right:12%;animation-delay:-3s;"></span>
    `;
}

function renderSevenDayForecastStrip() {
    const w = state.weather;
    if (!w) {
        return `
            <div class="weather-forecast-live-strip weather-live-bg-sunny text-center py-6">
                <p class="text-sm font-bold">Detect or choose your city above to unlock your live 7-Day Forecast &amp; detailed weather metrics.</p>
            </div>
        `;
    }

    const bgVariant = (w.themeClass || "weather-sunny").replace("weather-", "weather-live-bg-");
    const days = Array.isArray(w.forecast) ? w.forecast.slice(0, 7) : [];
    const feelsLike = w.feelsLike !== undefined ? `${Math.round(w.feelsLike)}°F` : `${Math.round(w.temp)}°F`;
    const humidity = w.humidity !== undefined ? `${Math.round(w.humidity)}%` : "--";
    const wind = w.windSpeed !== undefined ? `${Math.round(w.windSpeed)} mph` : "--";
    const rainNow = w.rainChance !== undefined ? `${Math.round(w.rainChance)}%` : (days[0]?.rainChance !== undefined ? `${Math.round(days[0].rainChance)}%` : "0%");
    const uvMax = days[0]?.uvMax !== undefined ? days[0].uvMax.toFixed(1) : "--";
    const sunrise = days[0]?.sunrise ? formatIsoClock(days[0].sunrise) : "";
    const sunset = days[0]?.sunset ? formatIsoClock(days[0].sunset) : "";

    return `
        <div class="weather-forecast-live-strip ${bgVariant}">
            <div class="weather-live-fx" aria-hidden="true">
                ${renderLiveWeatherBackdropFX(w.themeClass || "weather-sunny")}
            </div>

            <div class="relative z-10 space-y-4">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 flex-wrap min-w-0">
                        <span class="text-sm font-extrabold tracking-tight flex items-center gap-1.5 whitespace-nowrap">
                            ${renderKawaiiIcon("my-day", { size: "xs", animate: false })}
                            <span>7-Day Live Forecast • ${escapeHtml(w.city || "Local Area")}</span>
                        </span>
                        <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">🌡️ Feels ${escapeHtml(feelsLike)}</span>
                            <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">💧 Humidity ${escapeHtml(humidity)}</span>
                            <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">💨 Wind ${escapeHtml(wind)}</span>
                            <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">☔ Rain ${escapeHtml(rainNow)}</span>
                            <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">☀️ UV ${escapeHtml(uvMax)}</span>
                            ${sunrise ? `<span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">🌅 ${escapeHtml(sunrise)}</span>` : ""}
                            ${sunset ? `<span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md whitespace-nowrap">🌇 ${escapeHtml(sunset)}</span>` : ""}
                        </div>
                    </div>

                    <div class="flex items-center flex-nowrap gap-2 flex-shrink-0 self-end lg:self-center">
                        <button type="button" id="forecast-change-loc-btn" class="inline-flex items-center gap-1 whitespace-nowrap pl-2 pr-3 py-1 rounded-full bg-white/18 hover:bg-white/28 text-[11px] font-bold transition-all cursor-pointer">
                            ${renderKawaiiLocationPinIcon("!w-4 !h-4")}
                            <span>Change City</span>
                        </button>
                        <button type="button" id="forecast-close-btn" class="inline-flex items-center gap-1 whitespace-nowrap px-3 py-1 rounded-full bg-white/18 hover:bg-white/28 text-[11px] font-bold transition-all cursor-pointer">
                            <span>Hide</span><span>▴</span>
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    ${days.map((d, idx) => `
                        <div class="weather-day-pill">
                            <p class="text-xs font-extrabold tracking-wide">${idx === 0 ? "Today" : escapeHtml(d.dayName)}</p>
                            <p class="text-[10px] opacity-80">${escapeHtml(d.dateLabel || "")}</p>
                            <div class="my-1.5 flex justify-center scale-[0.72] -my-2">
                                ${renderKawaiiWeatherSVG(d.code ?? 0, idx === 0 ? (w.isDay ?? 1) : 1)}
                            </div>
                            <p class="text-[11px] font-semibold opacity-90 truncate">${escapeHtml(d.label || "")}</p>
                            <div class="mt-2 flex items-center justify-center gap-1.5 text-xs font-extrabold">
                                <span>${Math.round(d.max)}°</span>
                                <span class="opacity-65 font-semibold">${Math.round(d.min)}°</span>
                            </div>
                            <div class="mt-1.5 flex items-center justify-center gap-2 text-[10px] font-bold opacity-85">
                                <span>☔ ${Math.round(d.rainChance ?? 0)}%</span>
                                <span>💨 ${Math.round(d.windMax ?? 0)}</span>
                            </div>
                        </div>
                    `).join("")}
                </div>
            </div>
        </div>
    `;
}

function formatIsoClock(isoStr) {
    if (!isoStr || !isoStr.includes("T")) return "";
    const timePart = isoStr.split("T")[1].slice(0, 5);
    return formatTime12h(timePart);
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
            const localName = addr.city
                || addr.town
                || addr.village
                || addr.suburb
                || addr.hamlet
                || addr.municipality
                || addr.neighbourhood
                || addr.county
                || "";
            const isoRegion = (addr["ISO3166-2-lvl4"] || "").split("-")[1] || "";
            const region = isoRegion || addr.state || "";
            if (localName && region && localName !== region) {
                return `${localName}, ${region}`;
            }
            if (localName) return localName;
        }
    } catch (_) {
    }

    try {
        const res2 = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`
        );
        if (res2.ok) {
            const data2 = await res2.json();
            const localName = data2.locality || data2.city || data2.principalSubdivision || "";
            const regionCode = (data2.principalSubdivisionCode || "").split("-")[1] || "";
            if (localName && regionCode && localName !== data2.principalSubdivision) {
                return `${localName}, ${regionCode}`;
            }
            if (localName) return localName;
        }
    } catch (_) {
    }

    return "Local Area";
}

function updateWeatherDOMInPlace(container, navigate) {
    if (state.activeView !== "home") return;
    const card = container.querySelector("#dash-weather-card");
    if (card) {
        card.innerHTML = renderWeatherCardContent();
    }
    const forecastBody = container.querySelector("#dash-weather-forecast-body");
    if (forecastBody) {
        forecastBody.innerHTML = renderSevenDayForecastStrip();
    }
    bindWeatherCardButtons(container, navigate);
}

async function maybeFetchWeather(container, navigate) {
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
        && lastWeatherFetchKey === key;

    if (isFresh || isFetchingWeather) return;

    isFetchingWeather = true;
    lastWeatherFetchKey = key;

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
        isFetchingWeather = false;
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
    showToast("Detecting your exact city...", "info");
    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(5));
            const lon = Number(pos.coords.longitude.toFixed(5));
            const accuracyMeters = Number(pos.coords.accuracy) || 0;
            const realCityName = await resolveCityNameFromCoords(lat, lon);
            state.weather = null;
            lastWeatherFetchKey = "";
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

function renderHeroSceneSVG(themeId) {
    switch (themeId) {
        case "pastel-family-cozy":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full opacity-90">
                    <defs>
                        <radialGradient id="cozySun" cx="18%" cy="40%" r="42%">
                            <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.95"/>
                            <stop offset="100%" stop-color="#fed7aa" stop-opacity="0"/>
                        </radialGradient>
                    </defs>
                    <circle cx="155" cy="115" r="145" fill="url(#cozySun)"/>
                    <path d="M-20 280 Q80 215 190 245 Q285 270 370 280 Z" fill="rgba(255,255,255,0.45)"/>
                    <g transform="translate(36, 98)">
                        <path d="M55 24 L105 64 L105 142 L5 142 L5 64 Z" fill="#fff7ed" stroke="rgba(251,146,60,0.45)" stroke-width="3"/>
                        <path d="M-4 68 L55 18 L114 68" fill="none" stroke="#fb7185" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
                        <rect x="40" y="92" width="30" height="50" rx="14" fill="#fdba74"/>
                        <circle cx="55" cy="64" r="11" fill="#fde047" opacity="0.85"/>
                    </g>
                </svg>
            `;
        case "nature-productivity":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full opacity-95">
                    <circle cx="240" cy="96" r="46" fill="rgba(254,240,138,0.55)"/>
                    <path d="M-10 280 L110 115 L220 220 L315 130 L440 280 Z" fill="rgba(15,23,42,0.34)"/>
                    <g transform="translate(38, 152)">
                        <polygon points="58,6 116,96 0,96" fill="#1e293b" opacity="0.88"/>
                        <polygon points="58,28 84,96 32,96" fill="#fbbf24" opacity="0.92"/>
                    </g>
                </svg>
            `;
        case "galaxy-dream":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <path d="M138 64 A68 68 0 1 0 138 206 A52 52 0 1 1 138 64 Z" fill="#fef08a"/>
                    <ellipse cx="148" cy="212" rx="76" ry="20" fill="rgba(233,213,255,0.28)"/>
                </svg>
            `;
        case "cherry-blossom":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <path d="M-10 38 Q95 56 175 112 Q225 144 280 132" fill="none" stroke="#9d174d" stroke-width="7" stroke-linecap="round" opacity="0.45"/>
                    <g fill="#f9a8d4" opacity="0.88">
                        <circle cx="52" cy="50" r="16"/><circle cx="118" cy="76" r="18"/><circle cx="182" cy="108" r="16"/>
                    </g>
                </svg>
            `;
        case "ocean-breeze":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <circle cx="230" cy="70" r="38" fill="rgba(254,249,195,0.82)"/>
                    <path d="M-10 190 Q120 170 250 192 T520 186 T910 194 L910 285 L-10 285 Z" fill="rgba(14,165,233,0.34)"/>
                </svg>
            `;
        case "urban-modern":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <g fill="rgba(15,23,42,0.45)">
                        <rect x="20" y="135" width="38" height="145" rx="3"/>
                        <rect x="66" y="96" width="46" height="184" rx="3"/>
                        <rect x="168" y="84" width="52" height="196" rx="3"/>
                    </g>
                </svg>
            `;
        case "autumn-cozy":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <g transform="translate(56, 86)">
                        <rect x="16" y="28" width="40" height="68" rx="8" fill="#fef3c7" stroke="#431407" stroke-width="5"/>
                        <ellipse cx="36" cy="64" rx="9" ry="15" fill="#f59e0b"/>
                    </g>
                </svg>
            `;
        case "winter-wonderland":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <path d="M-10 280 Q110 205 245 242 Q370 272 520 280 Z" fill="rgba(241,245,249,0.78)"/>
                    <g transform="translate(36, 128)">
                        <polygon points="56,6 112,54 0,54" fill="#e2e8f0"/>
                        <rect x="12" y="54" width="88" height="66" rx="4" fill="#7c2d12" opacity="0.86"/>
                        <rect x="24" y="70" width="22" height="22" rx="3" fill="#fde047"/>
                    </g>
                </svg>
            `;
        case "minimal-glass":
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <circle cx="96" cy="145" r="88" fill="rgba(255,255,255,0.42)" stroke="rgba(255,255,255,0.85)" stroke-width="2"/>
                    <circle cx="198" cy="204" r="56" fill="rgba(255,255,255,0.34)" stroke="rgba(255,255,255,0.82)" stroke-width="1.8"/>
                </svg>
            `;
        case "kawaii-fantasy":
        default:
            return `
                <svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full">
                    <path d="M120 260 A160 160 0 0 1 420 260" fill="none" stroke="rgba(253,224,71,0.34)" stroke-width="16"/>
                    <path d="M136 260 A144 144 0 0 1 404 260" fill="none" stroke="rgba(244,114,182,0.34)" stroke-width="14"/>
                </svg>
            `;
    }
}

function renderHeroParticles(particleType) {
    const specs = [
        { left: "6%",  top: "14%", size: 12, dur: "8.5s",  delay: "0s",   drift: "28px" },
        { left: "18%", top: "62%", size: 9,  dur: "10.2s", delay: "-2s",  drift: "-22px" },
        { left: "29%", top: "22%", size: 14, dur: "9.4s",  delay: "-4s",  drift: "34px" },
        { left: "44%", top: "74%", size: 10, dur: "11s",   delay: "-1s",  drift: "20px" },
        { left: "58%", top: "18%", size: 13, dur: "8.8s",  delay: "-5s",  drift: "-26px" },
        { left: "71%", top: "56%", size: 9,  dur: "9.8s",  delay: "-3s",  drift: "24px" },
        { left: "84%", top: "24%", size: 12, dur: "10.6s", delay: "-6s",  drift: "-18px" },
        { left: "92%", top: "68%", size: 10, dur: "8.2s",  delay: "-2.5s",drift: "16px" }
    ];

    return specs.map((p, idx) => {
        if (particleType === "petals") {
            return `<span class="hero-particle particle-fall" style="left:${p.left}; top:-16px; font-size:${p.size + 4}px; --dur:${p.dur}; --delay:${p.delay}; --drift:${p.drift};">🌸</span>`;
        }
        if (particleType === "snow") {
            return `<span class="hero-particle particle-fall" style="left:${p.left}; top:-16px; font-size:${p.size + 2}px; color:rgba(255,255,255,0.92); --dur:${p.dur}; --delay:${p.delay}; --drift:${p.drift};">❄️</span>`;
        }
        if (particleType === "leaves") {
            const leaf = idx % 2 === 0 ? "🍁" : "🍂";
            return `<span class="hero-particle particle-fall" style="left:${p.left}; top:-16px; font-size:${p.size + 4}px; --dur:${p.dur}; --delay:${p.delay}; --drift:${p.drift};">${leaf}</span>`;
        }
        if (particleType === "stars" || particleType === "sparkles") {
            const sym = particleType === "sparkles" ? (idx % 2 === 0 ? "✨" : "⭐") : "✦";
            return `<span class="hero-particle particle-twinkle" style="left:${p.left}; top:${p.top}; font-size:${p.size + 2}px; color:#fef08a; --dur:${3 + (idx % 4)}s; --delay:${p.delay};">${sym}</span>`;
        }
        if (particleType === "bubbles") {
            return `<span class="hero-particle particle-float" style="left:${p.left}; top:${p.top}; width:${p.size + 10}px; height:${p.size + 10}px; border-radius:9999px; background:rgba(255,255,255,0.34); border:1px solid rgba(255,255,255,0.75); --dur:${p.dur}; --delay:${p.delay}; --drift:${p.drift};"></span>`;
        }
        const glowColor = particleType === "fireflies" || particleType === "bokeh"
            ? "rgba(254,240,138,0.85)"
            : "rgba(255,255,255,0.78)";
        return `<span class="hero-particle particle-float" style="left:${p.left}; top:${p.top}; width:${p.size}px; height:${p.size}px; border-radius:9999px; background:${glowColor}; box-shadow:0 0 12px ${glowColor}; --dur:${p.dur}; --delay:${p.delay}; --drift:${p.drift};"></span>`;
    }).join("");
}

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

function renderWidgetShell(widgetCfg, todayISO, staggerIdx = 5, animClass = "") {
    const def = DASHBOARD_WIDGETS.find((d) => d.id === widgetCfg.id);
    if (!def) return "";
    const sizeClass = widgetCfg.size === "wide" ? "widget-wide" : widgetCfg.size === "compact" ? "widget-compact" : "widget-standard";
    const kwIcon = WIDGET_KW_ICON[widgetCfg.id] || "sparkles";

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
        <article
            class="surface-card gaze-target ${animClass} rounded-[28px] p-5 flex flex-col justify-between ${sizeClass}"
            style="--stagger-i: ${staggerIdx};"
        >
            <div>
                <div class="flex items-center justify-between gap-2 mb-4">
                    <h2 class="font-display font-bold text-base flex items-center gap-2">
                        <span class="w-8 h-8 rounded-full subtle-card inline-flex items-center justify-center">
                            ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                        </span>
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
        <div class="space-y-2.5 max-h-80 overflow-y-auto custom-scroll pr-1">
            ${items.slice(0, 6).map((t) => {
                const person = getProfileById(t.profileId);
                const isAppt = isAppointmentTask(t);
                return `
                    <div class="subtle-card px-3.5 py-2.5 ${t.completed ? "opacity-65" : ""}">
                        <div class="flex items-start gap-3">
                            <input type="checkbox" class="app-checkbox dash-task-toggle mt-0.5 flex-shrink-0" data-task-id="${escapeHtml(t.id)}" ${t.completed ? "checked" : ""}>
                            <div class="w-16 text-xs font-mono font-bold muted-text flex-shrink-0 pt-0.5">
                                ${t.time ? escapeHtml(formatTime12h(t.time)) : "Anytime"}
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-sm font-semibold break-words ${t.completed ? "line-through" : ""}">${escapeHtml(t.title || t.text)}</p>
                                <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                    <span>${escapeHtml(t.category || "Personal")}</span>
                                    ${person ? `
                                        <span>•</span>
                                        ${renderAnimatedAvatar(person.avatar, { size: "xs", photoUrl: person.photoUrl || "", name: person.name, interactive: false })}
                                        <span class="truncate">${escapeHtml(person.name)}</span>
                                    ` : ""}
                                </div>
                                ${isAppt ? renderAppointmentDetailsSnippet(t, { compact: true, showWrapUpBtn: true }) : ""}
                            </div>
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;
}

function renderTasksWidget(todayISO) {
    const overdue = getOverdueTasks(state.activeProfileId);
    const upcoming = filterByActiveProfile(state.tasks)
        .filter((t) => !t.completed && (!t.date || t.date >= todayISO))
        .sort((a, b) => {
            const pOrder = { high: 0, medium: 1, low: 2 };
            return (pOrder[a.priority] ?? 1) - (pOrder[b.priority] ?? 1) || (a.date || "9999").localeCompare(b.date || "9999");
        });

    if (overdue.length === 0 && upcoming.length === 0) {
        return `
            <div class="subtle-card p-5 text-center text-sm muted-text flex flex-col items-center gap-1.5">
                ${renderKawaiiIcon("sparkles", { size: "md", animate: false })}
                <span>All tasks completed! Enjoy the calm space.</span>
            </div>
        `;
    }

    return `
        <div class="space-y-3 max-h-80 overflow-y-auto custom-scroll pr-1">
            ${overdue.length > 0 ? `
                <div class="space-y-2">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-rose-500">Overdue (${overdue.length})</p>
                    ${overdue.slice(0, 3).map((t) => `
                        <div class="px-3.5 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-start gap-2.5">
                            <input type="checkbox" class="app-checkbox dash-task-toggle mt-0.5 flex-shrink-0" data-task-id="${escapeHtml(t.id)}">
                            <div class="flex-1 min-w-0">
                                <p class="text-sm font-bold break-words">${escapeHtml(t.title || t.text)}</p>
                                <p class="text-[11px] text-rose-500 font-semibold">Was due ${escapeHtml(formatDateShort(t.date))}${t.time ? ` • ${escapeHtml(formatTime12h(t.time))}` : ""}</p>
                                ${isAppointmentTask(t) ? renderAppointmentDetailsSnippet(t, { compact: true, showWrapUpBtn: true }) : ""}
                            </div>
                        </div>
                    `).join("")}
                </div>
            ` : ""}

            ${upcoming.length > 0 ? `
                <div class="space-y-2">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Up Next (${upcoming.length})</p>
                    ${upcoming.slice(0, 4).map((t) => `
                        <div class="subtle-card px-3.5 py-2.5 flex items-start gap-2.5">
                            <input type="checkbox" class="app-checkbox dash-task-toggle mt-0.5 flex-shrink-0" data-task-id="${escapeHtml(t.id)}">
                            <div class="flex-1 min-w-0">
                                <div class="flex items-start justify-between gap-2">
                                    <p class="text-sm font-semibold break-words">${escapeHtml(t.title || t.text)}</p>
                                    ${t.priority === "high" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500 flex-shrink-0">High</span>` : ""}
                                </div>
                                <p class="text-[11px] muted-text">${t.date ? escapeHtml(formatDateShort(t.date)) : "No date"}${t.time ? ` • ${escapeHtml(formatTime12h(t.time))}` : ""} • ${escapeHtml(t.category || "Personal")}</p>
                                ${isAppointmentTask(t) ? renderAppointmentDetailsSnippet(t, { compact: true, showWrapUpBtn: true }) : ""}
                            </div>
                        </div>
                    `).join("")}
                </div>
            ` : ""}
        </div>
    `;
}

function renderRemindersWidget() {
    const alerts = state.notifications.slice(0, 5);
    if (alerts.length === 0) {
        return `<div class="subtle-card p-5 text-center text-xs muted-text">No urgent deadlines or expiring documents soon.</div>`;
    }
    return `
        <div class="space-y-2">
            ${alerts.map((a) => `
                <button type="button" data-dash-nav="${escapeHtml(a.targetView || "calendar")}" class="subtle-card gaze-target w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition-all">
                    <span class="flex-shrink-0">${renderKawaiiIcon(a.targetView || "bell", { size: "sm", animate: false })}</span>
                    <div class="flex-1 min-w-0">
                        <p class="text-xs font-bold truncate">${escapeHtml(a.title)}</p>
                        <p class="text-[11px] ${a.severity === "urgent" ? "text-rose-500 font-semibold" : "muted-text"} truncate">${escapeHtml(a.message)}</p>
                    </div>
                </button>
            `).join("")}
        </div>
    `;
}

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

function renderMealsWidget() {
    const weekId = getWeekId(new Date());
    const dayKey = getDayKey(new Date());
    const plan = state.mealPlans[weekId] || {};
    const customNutrients = plan.customNutrients || {};
    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;
    const targetProfile = focusedProfile || getPrimaryProfile();
    const stage = resolveLifeStage(targetProfile);
    const healthDoc = focusedProfile ? (state.healthLogs[`${focusedProfile.id}_${weekId}`] || {}) : {};
    const dayCheckins = (healthDoc.mealCheckins || {})[dayKey] || {};

    const snackAMRes = resolveMealPlanSlot(plan, "snackAM", dayKey, focusedProfile);
    const snackPMRes = resolveMealPlanSlot(plan, "snackPM", dayKey, focusedProfile);
    const usePmSnack = !snackAMRes.mealName && Boolean(snackPMRes.mealName);

    const slots = [
        { key: "breakfast", label: "Breakfast", catalogCat: "breakfast", fallbackIcon: "eggs" },
        { key: "lunch",     label: "Lunch",     catalogCat: "lunch",     fallbackIcon: "rice" },
        { key: usePmSnack ? "snackPM" : "snackAM", label: usePmSnack ? "PM Snack" : "Snack", catalogCat: "snack", fallbackIcon: "strawberry" },
        { key: "dinner",    label: "Dinner",    catalogCat: "dinner",    fallbackIcon: "soup" }
    ];

    let estCalories = 0;
    let plannedCount = 0;
    let eatenCount = 0;

    const rows = slots.map((s) => {
        const res = resolveMealPlanSlot(plan, s.key, dayKey, focusedProfile);
        const eaten = Boolean(focusedProfile && res.mealName && dayCheckins[s.key]);
        if (res.mealName) {
            plannedCount += 1;
            if (eaten) eatenCount += 1;
            const info = resolveMealNutrition(res.mealName, {
                customNutrients,
                recipes: state.recipes,
                slot: s.catalogCat,
                extraCatalog: ALL_LITTLE_CATALOG
            });
            estCalories += Number(info.calories) || 0;
        }
        return { ...s, meal: res.mealName, source: res.source, isSkipped: res.isSkipped, eaten };
    });

    const target = getNutritionTargetsForProfile(targetProfile);

    return `
        <div class="space-y-2.5">
            <div class="grid grid-cols-2 gap-2">
                ${rows.map((r) => `
                    <div class="subtle-card p-2.5 flex items-center gap-2 ${r.eaten ? "ring-1 ring-emerald-400/55" : ""}">
                        ${renderProductIcon(r.meal || r.fallbackIcon, { size: "sm" })}
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center justify-between gap-1">
                                <p class="text-[10px] font-bold uppercase muted-text truncate">
                                    ${r.label}${focusedProfile && r.source === "personal" ? " ✨" : focusedProfile && r.source === "family" ? " 🏡" : ""}
                                </p>
                                ${focusedProfile && r.meal ? `
                                    <button
                                        type="button"
                                        data-dash-meal-eaten="${r.key}"
                                        class="meal-eaten-chip ${r.eaten ? "checked" : ""}"
                                        title="${r.eaten ? "Eaten (tap to undo)" : "Mark as Eaten"}"
                                    >
                                        ${r.eaten ? "✓" : "○"}
                                    </button>
                                ` : ""}
                            </div>
                            <p class="text-xs font-semibold mt-0.5 truncate ${r.eaten ? "text-emerald-600 dark:text-emerald-300" : ""}">
                                ${r.meal
                                    ? escapeHtml(r.meal)
                                    : `<span class="italic muted-text">${r.isSkipped ? "Eating out" : "Not planned"}</span>`
                                }
                            </p>
                        </div>
                    </div>
                `).join("")}
            </div>
            <div class="flex items-center justify-between text-xs pt-1 gap-2">
                ${stage.isUnder18 ? `
                    <span class="muted-text truncate">🌈 ${escapeHtml(stage.mealSectionTitle)} (${escapeHtml(targetProfile?.name || "Child")}):</span>
                    <span class="font-bold flex-shrink-0">${focusedProfile ? `${eatenCount}/${plannedCount} eaten` : `${plannedCount}/4 planned`}</span>
                ` : `
                    <span class="muted-text truncate">${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s Plate` : "Family Table"} (${focusedProfile ? `${eatenCount}/${plannedCount} eaten` : `${plannedCount}/4`}):</span>
                    <span class="font-bold flex-shrink-0">${estCalories} / ${target.calories} kcal</span>
                `}
            </div>
        </div>
    `;
}

function renderFamilyWidget(todayISO) {
    const hwSoon = getHomeworkDueSoon(2);
    const choresToday = state.homeItems.filter((h) => h.recordType === "chore" && !h.completed && (!h.dueDate || h.dueDate <= todayISO));

    return `
        <div class="space-y-3.5">
            <div class="flex flex-wrap gap-2">
                ${state.profiles.length === 0
                    ? `<p class="text-xs muted-text">Add family members in People.</p>`
                    : state.profiles.map((p) => {
                        const pStage = resolveLifeStage(p);
                        const stageEmoji = pStage.tier === "baby" ? "🍼" : pStage.tier === "toddler" ? "🧸" : pStage.tier === "senior" ? "🌿" : pStage.tier === "pet" ? "🐾" : "";
                        return `
                            <button type="button" data-dash-profile="${escapeHtml(p.id)}" class="subtle-card gaze-target pl-1.5 pr-3 py-1 rounded-full flex items-center gap-2 transition-all">
                                ${renderAnimatedAvatar(p.avatar, { size: "sm", photoUrl: p.photoUrl || "", name: p.name })}
                                <span class="text-xs font-bold">${escapeHtml(p.name)}${stageEmoji ? ` ${stageEmoji}` : ""}</span>
                            </button>
                        `;
                    }).join("")
                }
            </div>

            ${hwSoon.length > 0 ? `
                <div class="p-3.5 rounded-2xl bg-blue-500/15 border border-blue-400/30 space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-300 flex items-center gap-1.5">
                        ${renderKawaiiIcon("school-work", { size: "xs", animate: false })}
                        <span>Homework &amp; Exams Due Soon</span>
                    </p>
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
                    <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        ${renderKawaiiIcon("household", { size: "xs", animate: false })}
                        <span>Household Chores (${choresToday.length})</span>
                    </p>
                    ${choresToday.slice(0, 3).map((c) => {
                        const assignee = getProfileById(c.assignedTo);
                        return `
                            <div class="subtle-card px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                                <span class="font-semibold truncate">${escapeHtml(c.title || c.name)}</span>
                                ${assignee ? `
                                    <span class="flex items-center gap-1.5 muted-text flex-shrink-0">
                                        ${renderAnimatedAvatar(assignee.avatar, { size: "xs", photoUrl: assignee.photoUrl || "", name: assignee.name, interactive: false })}
                                        <span>${escapeHtml(assignee.name)}</span>
                                    </span>
                                ` : `<span class="muted-text">Anyone</span>`}
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : `<p class="text-xs muted-text">No overdue school items or pending household chores right now.</p>`}
        </div>
    `;
}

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
                        ${renderKawaiiIcon("calendar", { size: "sm", animate: false })}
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
                            <div class="subtle-card px-3.5 py-2 text-xs font-semibold truncate flex items-center gap-2">
                                ${renderKawaiiIcon("inbox", { size: "xs", animate: false })}
                                <span class="truncate">${escapeHtml(item.title)}</span>
                            </div>
                        `).join("")}
                        ${state.inbox.length > 3 ? `<p class="text-[11px] muted-text text-right">+${state.inbox.length - 3} more in Life Inbox</p>` : ""}
                    </div>
                `
            }
        </div>
    `;
}

function openCustomizeDashboardModal(container, navigate) {
    let working = JSON.parse(JSON.stringify(getNormalizedWidgetsConfig()));

    const renderList = (bodyEl) => {
        const listEl = bodyEl.querySelector("#custom-widgets-list");
        if (!listEl) return;
        listEl.innerHTML = working.map((w, idx) => {
            const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
            const kwIcon = WIDGET_KW_ICON[w.id] || "sparkles";
            return `
                <div class="subtle-card p-3 flex items-center justify-between gap-2" data-w-idx="${idx}">
                    <label class="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input type="checkbox" class="app-checkbox w-vis-cb" ${w.visible ? "checked" : ""}>
                        ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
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

    openModal("Customize Spatial Bento Grid", `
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

function toggleSevenDayForecast(container, forceState = null) {
    isForecastExpanded = forceState !== null ? forceState : !isForecastExpanded;
    const drawer = container.querySelector("#weather-forecast-drawer");
    const chevron = container.querySelector("#weather-7day-chevron");
    const btn = container.querySelector("#weather-7day-toggle-btn");
    drawer?.classList.toggle("is-open", isForecastExpanded);
    if (chevron) chevron.textContent = isForecastExpanded ? "▴" : "▾";
    if (btn) btn.setAttribute("aria-expanded", isForecastExpanded ? "true" : "false");
}

function bindWeatherCardButtons(container, navigate) {
    container.querySelector("#weather-detect-btn")?.addEventListener("click", () => detectBrowserWeather(container, navigate));
    container.querySelector("#weather-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
    container.querySelector("#forecast-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
    container.querySelector("#weather-7day-toggle-btn")?.addEventListener("click", () => toggleSevenDayForecast(container));
    container.querySelector("#forecast-close-btn")?.addEventListener("click", () => toggleSevenDayForecast(container, false));
}

function bindDashboardEvents(container, navigate, todayISO) {
    container.querySelectorAll("[data-dash-nav]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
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
            const weekId = getWeekId(new Date());
            const dayKey = getDayKey(new Date());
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
        btn.addEventListener("click", () => navigate("people"));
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
