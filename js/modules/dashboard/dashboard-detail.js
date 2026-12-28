// ============================================================================
// NestKnot — Home Dashboard Visuals, Hero, Weather & Category Bento Cards
// Exports: renderHeroSection, renderTopMetricsSection, renderWidgetShell,
//          renderWeatherCardContent, renderSevenDayForecastStrip,
//          renderKawaiiLocationPinIcon, renderScrapbookInnerMarkup
// ============================================================================

import {
    DASHBOARD_WIDGETS,
    getNutritionTargetsForProfile,
    resolveMealNutrition,
    calculateAgeInfo
} from "../../data-catalog.js";

import {
    state,
    filterByActiveProfile,
    getPrimaryProfile,
    getProfileById,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatDateShort,
    formatTime12h,
    formatCurrency,
    getDaysFromToday,
    escapeHtml
} from "../../state.js";

import {
    getOverdueTasks,
    getHomeworkDueSoon,
    getUpcomingBirthdaysAndEvents
} from "../../rules-engine.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon
} from "../../avatars.js";

import {
    isAppointmentTask,
    renderAppointmentDetailsSnippet
} from "../../appointments.js";

import {
    BREAST_MILK_CATEGORY,
    PILLBOX_SLOTS,
    resolveLifeStage,
    resolveMealPlanSlot,
    computeBabyFeedsNutrition,
    computeNextNapEstimate,
    computeBreastMilkExpiry,
    formatMilkVolume,
    getDailyMilkTargetOz
} from "../../life-stage.js";

import {
    render3DHydrationTumblerSVG,
    render3DFocusPrismSVG,
    render3DHabitsCubesSVG,
    render3DSpendVaultSVG,
    render3DSchoolPrismSVG,
    render3DReadinessCrystalSVG,
    render3DSafeSpendVaultSVG,
    render3DRecurringRadarSVG,
    render3DSavingsRunwaySVG
} from "../../visual-charts.js";

import {
    getBreastMilkStashItems,
    fmtMMSS
} from "../baby-care/baby-care.js";

import {
    dashStore,
    ALL_LITTLE_CATALOG,
    DAYS_ORDER,
    DAY_SHORT_LABELS,
    MOOD_TO_SCORE,
    WIDGET_KW_ICON,
    calcSleepHours,
    getPetProfilesForDash,
    getScrapbookPools,
    pickRotatingPair
} from "./dashboard.js";

// ============================================================================
// HERO SECTION & TOP 4 3D METRIC CARDS
// ============================================================================

export function renderHeroSection({
    heroTheme,
    animate,
    activeNap,
    babyProfile,
    heroCelebrations,
    overdueCount,
    alertCount,
    greetingPrefix,
    displayName,
    timeStr,
    shortDateStr,
    now
}) {
    return `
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

                ${(activeNap.running || heroCelebrations.length > 0 || overdueCount > 0 || alertCount > 0) ? `
                    <div class="hero-top-controls flex-wrap justify-end">
                        ${activeNap.running ? `
                            <button type="button" data-dash-nav="baby-care" class="hero-live-nap-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-600/90 hover:bg-violet-500 text-white text-[11px] font-extrabold shadow-md transition-all cursor-pointer whitespace-nowrap" title="Live Nap Timer running for ${escapeHtml(babyProfile.name)}">
                                <span>🌙</span>
                                <span id="dash-hero-nap-chip">${escapeHtml(babyProfile.name)} Napping ${fmtMMSS(activeNap.elapsedSec)}</span>
                            </button>
                        ` : ""}
                        ${heroCelebrations.slice(0, 1).map((pill) => `
                            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/88 text-white text-[11px] font-extrabold shadow-sm whitespace-nowrap">${escapeHtml(pill)}</span>
                        `).join("")}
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

            <div id="weather-forecast-drawer" class="weather-forecast-drawer ${dashStore.isForecastExpanded ? "is-open" : ""}">
                <div class="weather-forecast-inner">
                    <div id="dash-weather-forecast-body">
                        ${renderSevenDayForecastStrip()}
                    </div>
                </div>
            </div>
        </div>
    `;
}

export function renderTopMetricsSection({
    hydrationTitle,
    waterToday,
    waterGoal,
    waterPct,
    moodToday,
    primaryStage,
    canEditHealth,
    primaryProfile,
    todayTasksDone,
    todayTasksAll,
    tasksPct,
    habitsDone,
    habits,
    habitsPct,
    babyCardData,
    activeProfile,
    canSeeFinance,
    moneySummary,
    schoolDueCount,
    boxAnimClass
}) {
    return `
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
                extraActionHtml: canEditHealth && primaryProfile
                    ? `<button type="button" id="dash-quick-water-plus" class="dash-water-quick-btn" title="Quick +1 ${escapeHtml(primaryStage.hydrationUnit)}">+1</button>`
                    : "",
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
            ${babyCardData
                ? render3DHomeMetricCard({
                    nav: "baby-care",
                    title: `${activeProfile.name}'s Milk`,
                    value: babyCardData.ozLabel,
                    subtitle: babyCardData.sub,
                    badge: `${babyCardData.pct}%`,
                    badgeClass: "bg-pink-500/20 text-pink-600 dark:text-pink-300",
                    tint: "linear-gradient(145deg, rgba(244,114,182,0.16), rgba(251,191,36,0.08), transparent 82%)",
                    artHtml: render3DHydrationTumblerSVG(babyCardData.pct, { sizeClass: "w-14 h-16", showFace: true }),
                    staggerIdx: 3,
                    animClass: boxAnimClass
                })
                : canSeeFinance && moneySummary
                    ? render3DHomeMetricCard({
                        nav: "money",
                        title: "Month Spend",
                        value: formatCurrency(moneySummary.monthSpent),
                        subtitle: moneySummary.safeToSpend !== 0
                            ? `Safe: ${formatCurrency(moneySummary.safeToSpend)}`
                            : (moneySummary.monthBudget > 0 ? `${moneySummary.budgetPct}% of ${formatCurrency(moneySummary.monthBudget)}` : "Tap to open Money"),
                        badge: moneySummary.monthBudget > 0 ? (moneySummary.isOverBudget ? "Over" : `${moneySummary.budgetPct}%`) : "Vault",
                        badgeClass: moneySummary.isOverBudget || moneySummary.budgetPct > 90
                            ? "bg-rose-500/20 text-rose-600 dark:text-rose-300"
                            : "bg-teal-500/20 text-teal-700 dark:text-teal-300",
                        tint: moneySummary.isOverBudget
                            ? "linear-gradient(145deg, rgba(244,63,94,0.16), rgba(245,158,11,0.08), transparent 82%)"
                            : "linear-gradient(145deg, rgba(20,184,166,0.16), rgba(251,191,36,0.08), transparent 82%)",
                        artHtml: render3DSpendVaultSVG(moneySummary.budgetPct, moneySummary.isOverBudget || moneySummary.budgetPct > 90),
                        staggerIdx: 3,
                        animClass: boxAnimClass
                    })
                    : render3DHomeMetricCard({
                        nav: "school",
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
    `;
}

function render3DHomeMetricCard({ nav, title, value, subtitle, badge, badgeClass, tint, artHtml, extraActionHtml = "", staggerIdx = 0, animClass = "" }) {
    return `
        <div
            role="button"
            tabindex="0"
            data-dash-nav="${escapeHtml(nav)}"
            class="bc-3d-card bento-metric-orb gaze-target ${animClass} p-4 text-left flex items-center gap-3.5 w-full h-full cursor-pointer"
            style="--stagger-i: ${staggerIdx}; --bc-i: ${staggerIdx}; background: ${tint};"
        >
            ${artHtml}
            <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1.5">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text truncate">${escapeHtml(title)}</p>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        ${extraActionHtml}
                        <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full ${badgeClass}">${escapeHtml(badge)}</span>
                    </div>
                </div>
                <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate">${escapeHtml(value)}</p>
                <p class="text-[11px] muted-text truncate">${escapeHtml(subtitle)}</p>
            </div>
        </div>
    `;
}

// ============================================================================
// WEATHER, CALENDAR & HERO SVG HELPERS
// ============================================================================

function renderKawaiiCalendarIcon(dayNumber = new Date().getDate()) {
    const uid = ++dashStore.weatherSvgCounter;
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

export function renderKawaiiLocationPinIcon(extraClass = "") {
    const uid = ++dashStore.weatherSvgCounter;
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
    const uid = ++dashStore.weatherSvgCounter;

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
                    <path class="kw-star" style="animation-delay:0s;" d="M72 24 L74 18 L76 24 L82 26 L76 28 L74 34 L72 28 L66 26 Z" fill="#fef08a"/>
                    <g class="kw-moon-rock">
                        <path d="M59 23 C41 22 25 36 25 54 C25 71 40 83 58 80 C68 78 75 72 79 65 C68 69 55 64 51 52 C47 41 51 30 59 23 Z" fill="url(#kwMoonBody_${uid})" stroke="#fef9c3" stroke-width="1.4"/>
                        <path d="M35 52 Q39 56 43 52" fill="none" stroke="#78350f" stroke-width="2.2" stroke-linecap="round"/>
                        <ellipse cx="37" cy="59" rx="4.2" ry="2.4" fill="#fb7185" opacity="0.65"/>
                        <path d="M44 61 Q47.5 64.5 51 61" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
                    </g>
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
                    <g class="kw-sun-rays" stroke="#fde047" stroke-width="5.2" stroke-linecap="round">
                        <line x1="50" y1="8" x2="50" y2="17"/><line x1="50" y1="83" x2="50" y2="92"/>
                        <line x1="8" y1="50" x2="17" y2="50"/><line x1="83" y1="50" x2="92" y2="50"/>
                        <line x1="20" y1="20" x2="26.5" y2="26.5"/><line x1="73.5" y1="73.5" x2="80" y2="80"/>
                        <line x1="80" y1="20" x2="73.5" y2="26.5"/><line x1="26.5" y1="73.5" x2="20" y2="80"/>
                    </g>
                    <circle cx="50" cy="50" r="27" fill="url(#kwSun_${uid})" stroke="#fef9c3" stroke-width="2"/>
                    <g class="kw-eyes">
                        <circle cx="40.5" cy="49" r="3.8" fill="#431407"/><circle cx="59.5" cy="49" r="3.8" fill="#431407"/>
                    </g>
                    <ellipse cx="33" cy="55" rx="4.6" ry="2.6" fill="#fb7185" opacity="0.65"/>
                    <ellipse cx="67" cy="55" rx="4.6" ry="2.6" fill="#fb7185" opacity="0.65"/>
                    <path d="M45 55.5 Q50 61.5 55 55.5" fill="none" stroke="#431407" stroke-width="2.4" stroke-linecap="round"/>
                </svg>
            </div>
        `;
    }

    return `
        <div class="kw-weather-stage" aria-hidden="true">
            <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible">
                <defs>
                    <linearGradient id="kwCCloud_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#dbeafe"/>
                    </linearGradient>
                </defs>
                ${cuteCloud(`kwCCloud_${uid}`, 5, kind === "night-cloudy")}
            </svg>
        </div>
    `;
}

export function renderWeatherCardContent() {
    if (state.weather) {
        const w = state.weather;
        const highLow = w.forecast?.[0] ? `H ${Math.round(w.forecast[0].max)}° • L ${Math.round(w.forecast[0].min)}°` : "";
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
                    <button type="button" id="weather-change-loc-btn" class="inline-flex items-center gap-1 text-[11px] font-bold opacity-95 hover:underline max-w-[165px] whitespace-nowrap cursor-pointer">
                        ${renderKawaiiLocationPinIcon()}
                        <span class="truncate">${escapeHtml(w.city || "Local Area")}</span>
                    </button>
                    <button type="button" id="weather-7day-toggle-btn" class="weather-7day-btn whitespace-nowrap flex-shrink-0" aria-expanded="${dashStore.isForecastExpanded ? "true" : "false"}">
                        <span>7 Days</span><span id="weather-7day-chevron">${dashStore.isForecastExpanded ? "▴" : "▾"}</span>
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
                <button type="button" id="weather-detect-btn" class="inline-flex items-center gap-1 pl-2 pr-3 py-1 rounded-full bg-white text-slate-900 text-[11px] font-bold shadow-sm whitespace-nowrap cursor-pointer">
                    ${renderKawaiiLocationPinIcon("!w-4 !h-4")}<span>Detect City</span>
                </button>
                <button type="button" id="weather-change-loc-btn" class="weather-7day-btn whitespace-nowrap">Set City</button>
            </div>
        </div>
    `;
}

function renderLiveWeatherBackdropFX(themeClass) {
    if (themeClass === "weather-rainy") {
        return [8, 17, 26, 35, 44, 53, 62, 71, 80, 89, 95].map((left, idx) => `<span class="weather-fx-streak" style="left:${left}%; --dur:${1.0 + (idx % 4) * 0.22}s; --delay:${-(idx * 0.35)}s;"></span>`).join("");
    }
    return `<span class="weather-fx-orb" style="width:180px;height:180px;top:-60px;left:8%;"></span>`;
}

function formatIsoClock(isoStr) {
    if (!isoStr || !isoStr.includes("T")) return "";
    return formatTime12h(isoStr.split("T")[1].slice(0, 5));
}

export function renderSevenDayForecastStrip() {
    const w = state.weather;
    if (!w) return `<div class="weather-forecast-live-strip weather-live-bg-sunny text-center py-6"><p class="text-sm font-bold">Detect or choose your city above to unlock your live 7-Day Forecast.</p></div>`;
    const bgVariant = (w.themeClass || "weather-sunny").replace("weather-", "weather-live-bg-");
    const days = Array.isArray(w.forecast) ? w.forecast.slice(0, 7) : [];
    const sunrise = days[0]?.sunrise ? formatIsoClock(days[0].sunrise) : "";
    const sunset = days[0]?.sunset ? formatIsoClock(days[0].sunset) : "";

    return `
        <div class="weather-forecast-live-strip ${bgVariant}">
            <div class="weather-live-fx" aria-hidden="true">${renderLiveWeatherBackdropFX(w.themeClass || "weather-sunny")}</div>
            <div class="relative z-10 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-extrabold">7-Day Live Forecast • ${escapeHtml(w.city || "Local Area")}</span>
                    <div class="flex gap-2">
                        ${sunrise ? `<span class="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">🌅 ${escapeHtml(sunrise)}</span>` : ""}
                        ${sunset ? `<span class="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">🌇 ${escapeHtml(sunset)}</span>` : ""}
                        <button type="button" id="forecast-change-loc-btn" class="px-3 py-1 rounded-full bg-white/18 text-[11px] font-bold">Change City</button>
                        <button type="button" id="forecast-close-btn" class="px-3 py-1 rounded-full bg-white/18 text-[11px] font-bold">Hide ▴</button>
                    </div>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    ${days.map((d, idx) => `
                        <div class="weather-day-pill">
                            <p class="text-xs font-extrabold">${idx === 0 ? "Today" : escapeHtml(d.dayName)}</p>
                            <p class="text-xs font-extrabold mt-1">${Math.round(d.max)}° / ${Math.round(d.min)}°</p>
                        </div>
                    `).join("")}
                </div>
            </div>
        </div>
    `;
}

function renderHeroSceneSVG(themeId) {
    if (themeId === "galaxy-dream") {
        return `<svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full"><path d="M138 64 A68 68 0 1 0 138 206 A52 52 0 1 1 138 64 Z" fill="#fef08a"/></svg>`;
    }
    return `<svg viewBox="0 0 900 280" preserveAspectRatio="xMinYMid slice" class="w-full h-full opacity-80"><circle cx="155" cy="115" r="120" fill="rgba(255,255,255,0.28)"/></svg>`;
}

function renderHeroParticles(particleType) {
    const specs = [
        { left: "8%", top: "18%", size: 11, dur: "8.5s", delay: "0s", drift: "24px" },
        { left: "26%", top: "30%", size: 12, dur: "9.4s", delay: "-3s", drift: "28px" },
        { left: "58%", top: "22%", size: 12, dur: "8.8s", delay: "-5s", drift: "-20px" },
        { left: "84%", top: "26%", size: 11, dur: "10.2s", delay: "-2s", drift: "-18px" }
    ];
    return specs.map((p, idx) => {
        const sym = particleType === "petals" ? "🌸" : particleType === "snow" ? "❄️" : "✨";
        return `<span class="hero-particle particle-float" style="left:${p.left}; top:${p.top}; font-size:${p.size}px; --dur:${p.dur}; --delay:${p.delay}; --drift:${p.drift};">${sym}</span>`;
    }).join("");
}

// ============================================================================
// WIDGET ROUTER & SHELL
// ============================================================================

export function renderWidgetShell(widgetCfg, ctx) {
    const def = DASHBOARD_WIDGETS.find((d) => d.id === widgetCfg.id);
    if (!def) return "";
    const sizeClass = widgetCfg.size === "wide" ? "widget-wide" : widgetCfg.size === "featured" ? "widget-featured" : widgetCfg.size === "compact" ? "widget-compact" : "widget-standard";
    const tintClass = widgetCfg.tint && widgetCfg.tint !== "default" ? `widget-tint-${widgetCfg.tint}` : "";
    const kwIcon = WIDGET_KW_ICON[widgetCfg.id] || "sparkles";

    let contentHtml = "";
    let actionLink = { label: "Open →", view: "home" };
    let customTitle = def.title;
    let customIconHtml = `<span class="w-8 h-8 rounded-full subtle-card inline-flex items-center justify-center flex-shrink-0">${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}</span>`;

    switch (widgetCfg.id) {
        case "budget": contentHtml = renderMoneyWalletDeckWidget(ctx); actionLink = { label: "Money →", view: "money" }; break;
        case "baby_studio": {
            if (!ctx.babyProfile) return "";
            contentHtml = renderBaby3DCarouselWidget(ctx);
            actionLink = { label: "Baby Studio →", view: "baby-care" };
            customTitle = `${ctx.babyProfile.name}'s Live Care`;
            customIconHtml = renderAnimatedAvatar(ctx.babyProfile.avatar, { size: "sm", photoUrl: ctx.babyProfile.photoUrl || "", name: ctx.babyProfile.name, interactive: false });
            break;
        }
        case "health_pulse": contentHtml = renderHealthPulseCockpitWidget(ctx); actionLink = { label: "Health Hub →", view: "health" }; break;
        case "kitchen_pulse": contentHtml = renderKitchenPulseShelfWidget(); actionLink = { label: "Pantry & Shop →", view: "meals" }; break;
        case "time_projects": contentHtml = renderTimeProjectsMonographWidget(ctx); actionLink = { label: "Work Studio →", view: "work" }; break;
        case "home_vehicle": contentHtml = renderHomeVehicleWatchWidget(ctx.todayISO); actionLink = { label: "Home & Chores →", view: "household" }; break;
        case "pet_studio": {
            const petHtml = renderPetCarePassWidget(ctx.todayISO);
            if (!petHtml) return "";
            contentHtml = petHtml;
            actionLink = { label: "Pet Care →", view: "pet-care" };
            break;
        }
        case "memories_notes": contentHtml = renderMemoriesPolaroidWidget(); actionLink = { label: "Notes & Story →", view: "notes" }; break;
        case "schedule": contentHtml = renderScheduleWidget(ctx.todayISO); actionLink = { label: "My Day →", view: "my-day" }; break;
        case "tasks": contentHtml = renderTasksWidget(ctx.todayISO); actionLink = { label: "All Tasks →", view: "my-day" }; break;
        case "reminders": contentHtml = renderRemindersWidget(); actionLink = { label: "Calendar →", view: "calendar" }; break;
        case "goals": contentHtml = renderGoalsHabitsWidget(ctx.todayISO); actionLink = { label: "Goals →", view: "goals" }; break;
        case "meals": contentHtml = renderMealsWidget(); actionLink = { label: "Meals →", view: "meals" }; break;
        case "family": contentHtml = renderFamilyWidget(ctx.todayISO); actionLink = { label: "People →", view: "people" }; break;
        case "events": contentHtml = renderEventsWidget(); actionLink = { label: "Dates →", view: "calendar" }; break;
        case "inbox": contentHtml = renderInboxWidget(); actionLink = { label: "Open Inbox →", drawer: "inbox" }; break;
        default: return "";
    }

    return `
        <article data-widget-id="${escapeHtml(widgetCfg.id)}" class="dash-widget-card surface-card gaze-target ${ctx.animClass} rounded-[28px] p-5 flex flex-col justify-between ${sizeClass} ${tintClass}" style="--stagger-i: ${ctx.staggerIdx};">
            <div class="h-full flex flex-col">
                <div class="dash-widget-header flex items-center justify-between gap-2 mb-4">
                    <h2 class="font-display font-bold text-base flex items-center gap-2 min-w-0">
                        ${customIconHtml}
                        <span class="truncate">${escapeHtml(customTitle)}</span>
                    </h2>
                    <div class="flex items-center gap-2 flex-shrink-0">
                        ${ctx.isLayoutLocked ? "" : `<span class="dash-drag-grip text-[11px] muted-text opacity-50 select-none" title="Press &amp; hold to drag card">⋮⋮</span>`}
                        ${actionLink.drawer
                            ? `<button type="button" data-dash-drawer="${actionLink.drawer}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                            : `<button type="button" data-dash-nav="${actionLink.view}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                        }
                    </div>
                </div>
                <div class="flex-1">${contentHtml}</div>
            </div>
        </article>
    `;
}

// ============================================================================
// WIDGET RENDERERS
// ============================================================================

function renderMoneyWalletDeckWidget({ canSeeFinance, moneySummary }) {
    if (!canSeeFinance || !moneySummary) return `<div class="subtle-card p-6 text-center text-xs muted-text">🔒 Household finance overview is restricted for your role.</div>`;
    const m = moneySummary;
    const passes = [
        { idx: 0, tabLabel: "Safe-to-Spend", themeClass: "wallet-pass-teal", kicker: "NESTKNOT WALLET", kickerIcon: "money", badge: `${formatCurrency(m.dailySafe)}/day`, badgeTone: "bg-teal-500/20 text-teal-700 dark:text-teal-300", bodyHtml: `<div class="flex items-center gap-3 mt-2"><div class="wallet-pass-art">${render3DSafeSpendVaultSVG(m.safeToSpendPct, m.safeToSpend < 0)}</div><div><p class="text-[10.5px] font-bold muted-text">Safe to Spend (${m.daysLeft}d left)</p><p class="font-display text-2xl font-extrabold">${formatCurrency(m.safeToSpend)}</p></div></div>` },
        { idx: 1, tabLabel: "Bills & Subs", themeClass: "wallet-pass-violet", kicker: "RECURRING RADAR", kickerIcon: "calendar", badge: `${formatCurrency(m.monthlyRecurringLoad)}/mo`, badgeTone: "bg-violet-500/20 text-violet-700 dark:text-violet-300", bodyHtml: `<div class="flex items-center gap-3 mt-2"><div class="wallet-pass-art">${render3DRecurringRadarSVG(m.recurringLoadPct, m.totalDebtBalance > 0)}</div><div><p class="text-[10.5px] font-bold muted-text">Upcoming Due (${m.unpaidBillsList.length})</p><p class="font-display text-xl font-extrabold">${formatCurrency(m.unpaidThisMonth)}</p></div></div>` },
        { idx: 2, tabLabel: "Savings Jars", themeClass: "wallet-pass-gold", kicker: "RESERVE VAULT", kickerIcon: "sparkles", badge: `${m.savingsGoals.length} jar${m.savingsGoals.length === 1 ? "" : "s"}`, badgeTone: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300", bodyHtml: `<div class="flex items-center gap-3 mt-2"><div class="wallet-pass-art">${render3DSavingsRunwaySVG(m.savingsRatePct, m.runwayMonths)}</div><div><p class="text-[10.5px] font-bold muted-text">Total Saved</p><p class="font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-300">${formatCurrency(m.totalSaved)}</p></div></div>` }
    ];
    return `
        <div class="space-y-3" id="dash-money-wallet-root">
            <div class="flex items-center justify-between gap-2">
                <div class="wallet-deck-tabs inline-flex items-center gap-1 p-1 rounded-full subtle-card">
                    ${passes.map((p) => `<button type="button" data-wallet-pass="${p.idx}" class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold cursor-pointer ${p.idx === dashStore.activeWalletPassIdx ? "btn-primary" : "muted-text"}">${escapeHtml(p.tabLabel)}</button>`).join("")}
                </div>
                <button type="button" id="dash-quick-expense-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">+ Expense</button>
            </div>
            <div class="wallet-deck-stage">
                ${passes.map((p) => {
                    const rel = (p.idx - dashStore.activeWalletPassIdx + 3) % 3;
                    const cls = rel === 0 ? "is-front" : rel === 1 ? "is-mid" : "is-back";
                    return `<div role="button" tabindex="0" data-wallet-pass="${p.idx}" class="wallet-pass-card ${p.themeClass} ${cls}"><div class="flex items-center justify-between"><span class="text-[9.5px] font-extrabold">${escapeHtml(p.kicker)}</span><span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${p.badgeTone}">${escapeHtml(p.badge)}</span></div>${p.bodyHtml}</div>`;
                }).join("")}
            </div>
        </div>
    `;
}

function renderBaby3DCarouselWidget({ babyProfile, weekId, dayKey, activeNap }) {
    const logData = state.healthLogs[`${babyProfile.id}_${weekId}`] || {};
    const milkStats = computeBabyFeedsNutrition((logData.babyFeeds || {})[dayKey] || []);
    const stash = getBreastMilkStashItems().filter((x) => !x._exp.isExpired);
    const totalStashOz = Math.round(stash.reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const slides = [
        { idx: 0, title: "Milk & Feeds", toneClass: "baby-wheel-tone-pink", bigVal: formatMilkVolume(milkStats.totalOz, "oz"), sub: `${milkStats.feedCount} feeds today` },
        { idx: 1, title: "Sleep", toneClass: "baby-wheel-tone-violet", bigVal: activeNap.running ? fmtMMSS(activeNap.elapsedSec) : "Cozy", sub: "Tap for SweetSpot" },
        { idx: 2, title: "Diapers", toneClass: "baby-wheel-tone-sky", bigVal: `${((logData.diaperLogs || {})[dayKey] || []).length}`, sub: "Changes today" },
        { idx: 3, title: "Stash", toneClass: "baby-wheel-tone-gold", bigVal: formatMilkVolume(totalStashOz, "oz"), sub: `${stash.length} bags` }
    ];
    return `
        <div class="space-y-3" id="dash-baby-wheel-root">
            <div class="baby-wheel-stage" id="dash-baby-wheel-stage">
                <div class="baby-wheel-track">
                    ${slides.map((s) => {
                        const diff = (s.idx - dashStore.activeBabyWheelIdx + 4) % 4;
                        const cls = diff === 0 ? "is-center" : diff === 1 ? "is-right" : diff === 3 ? "is-left" : "is-back";
                        return `<div role="button" tabindex="0" data-baby-wheel-idx="${s.idx}" class="baby-wheel-card ${s.toneClass} ${cls}"><p class="text-xs font-extrabold">${escapeHtml(s.title)}</p><p class="font-display text-2xl font-extrabold my-auto">${escapeHtml(s.bigVal)}</p><p class="text-[11px] muted-text">${escapeHtml(s.sub)}</p></div>`;
                    }).join("")}
                </div>
            </div>
        </div>
    `;
}

function renderHealthPulseCockpitWidget({ primaryProfile, primaryStage, weekId, dayKey, canEditHealth }) {
    const logData = state.healthLogs[`${primaryProfile?.id || "default"}_${weekId}`] || {};
    const dayLog = (logData.weeklyLog || {})[dayKey] || {};
    const targets = getNutritionTargetsForProfile(primaryProfile);
    const water = Number(dayLog.waterIntake) || 0;
    const waterGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
    const score = Math.min(100, Math.max(25, 45 + Math.round((Math.min(water, waterGoal) / Math.max(1, waterGoal)) * 35)));
    const pillboxDay = (logData.pillbox || {})[dayKey] || {};

    return `
        <div class="health-cockpit-grid">
            <div class="subtle-card p-3.5 flex items-center gap-3">
                ${render3DReadinessCrystalSVG(score, "#10b981")}
                <div>
                    <p class="text-[10px] font-extrabold uppercase muted-text">Readiness</p>
                    <p class="font-display text-lg font-extrabold">${score}/100</p>
                </div>
            </div>
            <div class="subtle-card p-3.5 grid grid-cols-2 gap-1.5">
                ${PILLBOX_SLOTS.map((slot) => {
                    const done = Boolean(pillboxDay[slot.id]);
                    return `<button type="button" data-dash-pillbox="${slot.id}" class="px-2 py-2 rounded-xl text-[10.5px] font-bold border ${done ? "bg-emerald-500/20 border-emerald-400/55" : "bg-white/40 dark:bg-black/20 app-border"}" ${canEditHealth ? "" : "disabled"}>${slot.icon} ${escapeHtml(slot.label)}</button>`;
                }).join("")}
            </div>
        </div>
    `;
}

function renderKitchenPulseShelfWidget() {
    const pantry = state.pantry || [];
    const unbought = (state.groceries || []).filter((g) => !g.checked);
    return `
        <div class="space-y-3" id="dash-kitchen-pulse-root">
            <div class="flex items-center gap-2 text-xs font-bold">
                <span class="px-2.5 py-0.5 rounded-full app-pill">✨ ${pantry.length} Pantry</span>
                <span class="px-2.5 py-0.5 rounded-full subtle-card">🛒 ${unbought.length} To Buy</span>
            </div>
            ${pantry.length === 0 ? `<div class="subtle-card p-4 text-center text-xs muted-text">Add items in Meals → Food Inventory.</div>` : `
                <div class="kitchen-marquee-viewport" data-kitchen-marquee="pantry" data-marquee-speed="0.52">
                    <div class="kitchen-marquee-track">
                        <div class="kitchen-marquee-set" data-marquee-set="a">
                            ${pantry.map((item) => `<button type="button" data-dash-nav="meals" class="kitchen-shelf-item subtle-card p-2.5 flex flex-col items-center gap-1 flex-shrink-0">${renderProductIcon(item.productIcon || item.name, { category: item.category, size: "md" })}<span class="text-[11px] font-extrabold truncate w-full">${escapeHtml(item.name)}</span></button>`).join("")}
                        </div>
                    </div>
                </div>
            `}
        </div>
    `;
}

function renderTimeProjectsMonographWidget({ weekId }) {
    const extras = state.extras || [];
    const monday = new Date(weekId + "T00:00:00");
    const weekDates = Array.from({ length: 7 }, (_, i) => getTodayISO(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
    const timeEntries = extras.filter((e) => e.moduleType === "time_tracker");

    const hoursByDay = weekDates.map((iso) => {
        const mins = timeEntries
            .filter((t) => (t.dueDate || t.date || "").slice(0, 10) === iso)
            .reduce((s, t) => s + (Number(t.durationMins) || (Number(t.hours) || 0) * 60), 0);
        return Math.round((mins / 60) * 10) / 10;
    });
    const totalWeekHrs = Math.round(hoursByDay.reduce((s, h) => s + h, 0) * 10) / 10;
    const maxDayHrs = Math.max(4, ...hoursByDay);
    const todayISO = getTodayISO();

    const activeProjects = (state.schoolWork || [])
        .filter((s) => s.kind === "work_project" && !s.completed && (s.stage || "backlog") !== "done")
        .slice(0, 3);

    return `
        <div class="space-y-3.5">
            <div class="subtle-card p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">⏱️ Week Hours (Mon–Sun)</span>
                    <span class="font-display text-sm font-extrabold text-teal-600 dark:text-teal-300">${totalWeekHrs}h logged</span>
                </div>
                <div class="mono-bars-wrap">
                    ${weekDates.map((iso, i) => {
                        const h = hoursByDay[i];
                        const pct = h > 0 ? Math.max(14, Math.min(100, Math.round((h / maxDayHrs) * 100))) : 8;
                        const isToday = iso === todayISO;
                        return `
                            <div class="mono-bar-col">
                                <span class="text-[9px] font-extrabold ${isToday ? "text-teal-500" : "muted-text"}">${h > 0 ? `${h}h` : ""}</span>
                                <div class="mono-bar-track"><div class="mono-bar-fill ${isToday ? "is-today" : ""}" style="height:${pct}%;"></div></div>
                                <span class="text-[9.5px] font-extrabold ${isToday ? "text-teal-500" : "muted-text"}">${DAY_SHORT_LABELS[i]}</span>
                            </div>
                        `;
                    }).join("")}
                </div>
            </div>
            ${activeProjects.length > 0 ? `
                <div class="space-y-1.5">
                    ${activeProjects.map((p) => `<div class="subtle-card px-3 py-2 flex items-center justify-between text-xs font-bold"><span class="truncate">${escapeHtml(p.title)}</span><span class="text-[10px] app-pill px-2 py-0.5 rounded-full">${escapeHtml((p.stage || "backlog").replace("_", " "))}</span></div>`).join("")}
                </div>
            ` : `<p class="text-[11px] muted-text text-center">Track shifts, hours &amp; projects inside <strong>Work Studio</strong>.</p>`}
        </div>
    `;
}

function renderHomeVehicleWatchWidget(todayISO) {
    const chores = (state.homeItems || []).filter((h) => h.recordType === "chore" && !h.completed).slice(0, 4);
    return `
        <div class="space-y-2">
            ${chores.length === 0 ? `<p class="text-xs muted-text py-3 text-center">All chores spotless! ✨</p>` : chores.map((c) => `
                <label class="flex items-center gap-2 px-3 py-2 rounded-xl subtle-card cursor-pointer text-xs">
                    <input type="checkbox" class="app-checkbox dash-chore-toggle !w-4 !h-4" data-chore-id="${escapeHtml(c.id)}">
                    <span class="font-bold truncate flex-1">${escapeHtml(c.title || c.name)}</span>
                    ${c.dueDate && c.dueDate < todayISO ? `<span class="text-[9.5px] font-extrabold text-rose-500">Due</span>` : ""}
                </label>
            `).join("")}
        </div>
    `;
}

function renderPetCarePassWidget(todayISO) {
    const petProfiles = getPetProfilesForDash();
    if (petProfiles.length === 0) return "";
    return `
        <div class="space-y-2">
            ${petProfiles.map((pet) => `
                <button type="button" data-dash-nav="pet-care" class="pet-pass-row subtle-card w-full text-left p-3 flex items-center gap-3 cursor-pointer">
                    ${renderAnimatedAvatar(pet.avatar, { size: "sm", photoUrl: pet.photoUrl || "", name: pet.name, interactive: false })}
                    <div class="min-w-0 flex-1">
                        <p class="font-display text-sm font-extrabold truncate">${escapeHtml(pet.name)}</p>
                        <p class="text-[10.5px] muted-text truncate">${escapeHtml(pet.petBreed || pet.petType || "Pet")}</p>
                    </div>
                </button>
            `).join("")}
        </div>
    `;
}

export function renderScrapbookInnerMarkup({ animateSwap = false } = {}) {
    const { memories, notes } = getScrapbookPools();
    const shownMemories = pickRotatingPair(memories, dashStore.memoryRotateOffset);
    const shownNotes = pickRotatingPair(notes, dashStore.noteRotateOffset);
    const swapCls = animateSwap ? "scrapbook-swap-in" : "";
    if (shownMemories.length === 0 && shownNotes.length === 0) return `<div class="subtle-card p-6 text-center text-xs muted-text">Capture memories in Life Timeline or pin notes.</div>`;
    return `
        <div class="grid grid-cols-2 gap-2.5 ${swapCls}">
            ${shownMemories.map((mem) => `<button type="button" data-dash-nav="notes" class="polaroid-memory-card text-left cursor-pointer"><p class="font-display text-xs font-extrabold truncate">${escapeHtml(mem.title || "Memory")}</p><p class="text-[9.5px] muted-text">${mem.date ? escapeHtml(formatDateShort(mem.date)) : ""}</p></button>`).join("")}
            ${shownNotes.map((n) => `<button type="button" data-dash-nav="notes" class="polaroid-note-card note-card text-left cursor-pointer"><p class="font-display text-xs font-extrabold truncate">${escapeHtml(n.title || "Note")}</p><p class="text-[10.5px] secondary-text line-clamp-2">${escapeHtml(n.content || "")}</p></button>`).join("")}
        </div>
    `;
}

function renderMemoriesPolaroidWidget() {
    return `<div class="space-y-2.5" id="dash-scrapbook-root"><div id="dash-scrapbook-stage">${renderScrapbookInnerMarkup({ animateSwap: false })}</div></div>`;
}

function renderScheduleWidget(todayISO) {
    const items = filterByActiveProfile(state.tasks).filter((t) => t.date === todayISO).sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
    if (items.length === 0) return `<div class="subtle-card p-5 text-center text-xs muted-text">No scheduled activities for today yet.</div>`;
    return `<div class="space-y-2 max-h-80 overflow-y-auto custom-scroll pr-1">${items.slice(0, 6).map((t) => `<div class="subtle-card px-3.5 py-2.5 flex items-center gap-3"><input type="checkbox" class="app-checkbox dash-task-toggle" data-task-id="${escapeHtml(t.id)}" ${t.completed ? "checked" : ""}><span class="text-xs font-mono muted-text">${t.time ? escapeHtml(formatTime12h(t.time)) : "Anytime"}</span><span class="text-sm font-semibold truncate flex-1">${escapeHtml(t.title || t.text)}</span>${isAppointmentTask(t) ? `<button type="button" data-appt-wrapup-id="${escapeHtml(t.id)}" class="appt-wrapup-btn text-[10px]">Wrap-Up</button>` : ""}</div>`).join("")}</div>`;
}

function renderTasksWidget(todayISO) {
    const overdue = getOverdueTasks(state.activeProfileId);
    const upcoming = filterByActiveProfile(state.tasks).filter((t) => !t.completed && (!t.date || t.date >= todayISO));
    if (overdue.length === 0 && upcoming.length === 0) return `<div class="subtle-card p-5 text-center text-xs muted-text">All tasks completed!</div>`;
    return `<div class="space-y-2">${[...overdue, ...upcoming].slice(0, 5).map((t) => `<div class="subtle-card px-3.5 py-2.5 flex items-center gap-2.5"><input type="checkbox" class="app-checkbox dash-task-toggle" data-task-id="${escapeHtml(t.id)}"><span class="text-sm font-semibold truncate flex-1">${escapeHtml(t.title || t.text)}</span></div>`).join("")}</div>`;
}

function renderRemindersWidget() {
    const alerts = state.notifications.slice(0, 5);
    if (alerts.length === 0) return `<div class="subtle-card p-5 text-center text-xs muted-text">No urgent alerts right now.</div>`;
    return `<div class="space-y-2">${alerts.map((a) => `<button type="button" data-dash-nav="${escapeHtml(a.targetView || "calendar")}" data-dash-alert-id="${escapeHtml(a.id)}" class="subtle-card gaze-target w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer">${renderKawaiiIcon(a.targetView || "bell", { size: "sm", animate: false })}<div class="min-w-0 flex-1"><p class="text-xs font-bold truncate">${escapeHtml(a.title)}</p><p class="text-[11px] muted-text truncate">${escapeHtml(a.message)}</p></div></button>`).join("")}</div>`;
}

function renderGoalsHabitsWidget(todayISO) {
    const habits = filterByActiveProfile(state.habits);
    const doneHabits = habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;
    return `<div class="subtle-card p-3.5 flex items-center justify-between"><span class="text-sm font-bold">Daily Habits</span><span class="text-xs font-extrabold app-pill px-2.5 py-1 rounded-full">${doneHabits}/${habits.length}</span></div>`;
}

function renderMealsWidget() {
    const weekId = getWeekId(new Date());
    const dayKey = getDayKey(new Date());
    const plan = state.mealPlans[weekId] || {};
    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all" ? getProfileById(state.activeProfileId) : null;
    const slots = [
        { key: "breakfast", label: "Breakfast", icon: "eggs" },
        { key: "lunch", label: "Lunch", icon: "rice" },
        { key: "snackAM", label: "Snack", icon: "strawberry" },
        { key: "dinner", label: "Dinner", icon: "soup" }
    ];
    return `<div class="grid grid-cols-2 gap-2">${slots.map((s) => {
        const res = resolveMealPlanSlot(plan, s.key, dayKey, focusedProfile);
        return `<div class="subtle-card p-2.5 flex items-center gap-2">${renderProductIcon(res.mealName || s.icon, { size: "sm" })}<div class="min-w-0"><p class="text-[10px] font-bold muted-text">${s.label}</p><p class="text-xs font-semibold truncate">${escapeHtml(res.mealName || "Not planned")}</p></div></div>`;
    }).join("")}</div>`;
}

function renderFamilyWidget(todayISO) {
    const hwSoon = getHomeworkDueSoon(2);
    return `
        <div class="space-y-3">
            <div class="flex flex-wrap gap-2">
                ${state.profiles.map((p) => `<button type="button" data-dash-profile="${escapeHtml(p.id)}" class="subtle-card pl-1.5 pr-3 py-1 rounded-full flex items-center gap-2">${renderAnimatedAvatar(p.avatar, { size: "sm", photoUrl: p.photoUrl || "", name: p.name })}<span class="text-xs font-bold">${escapeHtml(p.name)}</span></button>`).join("")}
            </div>
            ${hwSoon.length > 0 ? `<div class="p-3 rounded-2xl bg-blue-500/15 border border-blue-400/30 text-xs font-bold flex items-center gap-2">${renderKawaiiIcon("school", { size: "xs", animate: false })}<span>${hwSoon.length} homework/exam item(s) due soon</span></div>` : ""}
        </div>
    `;
}

function renderEventsWidget() {
    const events = getUpcomingBirthdaysAndEvents(60);
    if (events.length === 0) return `<div class="subtle-card p-5 text-center text-xs muted-text">No upcoming birthdays in the next 60 days.</div>`;
    return `<div class="space-y-2">${events.slice(0, 4).map((ev) => `<div class="subtle-card px-3.5 py-2 flex items-center justify-between text-xs"><span class="font-bold truncate">${escapeHtml(ev.title)}</span><span class="app-pill px-2 py-0.5 rounded-full font-extrabold">${ev.daysLeft === 0 ? "Today!" : `${ev.daysLeft}d`}</span></div>`).join("")}</div>`;
}

function renderInboxWidget() {
    return `<form id="dash-inbox-form" class="flex gap-2"><input id="dash-inbox-input" required class="app-input flex-1 px-3.5 py-2 rounded-full text-xs" placeholder="Quick capture to Life Inbox..."><button type="submit" class="btn-primary px-4 rounded-full text-xs">Save</button></form>`;
}
