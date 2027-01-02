// ============================================================================
// NestKnot — Home Dashboard Visuals, Hero, Weather & Category Bento Cards
// Live NestVaca Hero Pill & Bento Card • Home & Vehicle Watch • 3D Polaroids
// Exports: renderHeroSection, renderTopMetricsSection, renderWidgetShell,
//          renderWeatherCardContent, renderSevenDayForecastStrip,
//          renderKawaiiLocationPinIcon, renderScrapbookInnerMarkup,
//          renderWorkLiveInnerMarkup, renderSchoolSpotlightInnerMarkup,
//          renderVacationsInnerMarkup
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
    getOverdueTasks
} from "../../rules-engine.js";

import {
    getActiveVacationForDate,
    getUpcomingTrips
} from "../../nestvaca-bridge.js";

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
    SCHOOL_LEVEL_OPTIONS,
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
    getAllCelebrations,
    getTodayCelebrations,
    getCelebrationCategoryMeta,
    getCelebrationLabelsCatalog,
    resolveCelebrationCoverVisual
} from "../celebrations.js";

import {
    dashStore,
    ALL_LITTLE_CATALOG,
    DAYS_ORDER,
    DAY_SHORT_LABELS,
    MOOD_TO_SCORE,
    SCHOOL_STAGE_CYCLE,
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
    todayISO = getTodayISO(),
    now
}) {
    const todayCels = getTodayCelebrations();
    const soonCel = todayCels.length === 0
        ? getAllCelebrations({ respectProfileFilter: true }).find((c) => c.daysLeft !== null && c.daysLeft > 0 && c.daysLeft <= 7) || null
        : null;

    const activeVaca = getActiveVacationForDate(state.trips || [], todayISO);
    const soonVaca = !activeVaca
        ? getUpcomingTrips(state.trips || [], todayISO).find((t) => !t.isPast && t.daysUntilStart !== null && t.daysUntilStart > 0 && t.daysUntilStart <= 14) || null
        : null;

    const hasTopControls = Boolean(
        activeVaca || soonVaca || todayCels.length > 0 || soonCel || activeNap.running || heroCelebrations.length > 0 || overdueCount > 0 || alertCount > 0
    );

    return `
        <style id="dash-futuristic-motion-styles">
            @keyframes nkKitchenGlide {
                0%   { transform: translate3d(0, 0, 0); }
                100% { transform: translate3d(-50%, 0, 0); }
            }
            @keyframes nkLiveCardSwap {
                0%   { opacity: 0; transform: translateY(7px) scale(0.985); }
                100% { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes nkPrismBreath {
                0%, 100% { transform: translateY(0px) rotate(-1deg); }
                50%      { transform: translateY(-3px) rotate(1.5deg); }
            }
            .nk-glide-viewport {
                overflow: hidden;
                position: relative;
                width: 100%;
                mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent);
                -webkit-mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent);
            }
            .nk-glide-track {
                display: flex;
                align-items: stretch;
                width: max-content;
                gap: 0;
                will-change: transform;
                transform: translate3d(0, 0, 0);
            }
            .nk-glide-track.is-animating {
                animation: nkKitchenGlide var(--glide-dur, 24s) linear infinite;
            }
            .nk-glide-viewport:hover .nk-glide-track.is-animating,
            .is-glide-paused .nk-glide-track.is-animating {
                animation-play-state: paused;
            }
            .nk-glide-set {
                display: flex;
                align-items: stretch;
                flex-shrink: 0;
                gap: 10px;
                padding-right: 10px;
            }
            .nk-glide-set-chips {
                display: flex;
                align-items: center;
                flex-shrink: 0;
                gap: 8px;
                padding-right: 8px;
            }
            .nk-live-swap-in {
                animation: nkLiveCardSwap 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            .nk-prism-float {
                animation: nkPrismBreath 3.8s ease-in-out infinite;
            }
            @media (prefers-reduced-motion: reduce) {
                .nk-glide-track.is-animating { animation: none; }
                .nk-glide-viewport { overflow-x: auto; mask-image: none; -webkit-mask-image: none; }
            }
        </style>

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

                ${hasTopControls ? `
                    <div class="hero-top-controls flex-wrap justify-end">
                        ${activeVaca ? `
                            <button
                                type="button"
                                data-dash-vaca-open="1"
                                data-vaca-trip-id="${escapeHtml(activeVaca.trip.id)}"
                                data-vaca-tab="schedule"
                                data-vaca-day-id="${escapeHtml(activeVaca.day?.id || "")}"
                                data-vaca-date="${escapeHtml(todayISO)}"
                                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-white text-[11px] font-extrabold shadow-lg hover:scale-105 transition-transform cursor-pointer whitespace-nowrap border border-white/55"
                                style="background: linear-gradient(135deg, #f97316, #0ea5e9);"
                                title="Open today's itinerary in NestVaca"
                            >
                                <span>✈️</span>
                                <span>On Vacation: Day ${activeVaca.dayNumber}/${activeVaca.totalDays}${activeVaca.day?.location ? ` • ${escapeHtml(activeVaca.day.location.split(",")[0])}` : ""}</span>
                            </button>
                        ` : soonVaca ? `
                            <button
                                type="button"
                                data-dash-vaca-open="1"
                                data-vaca-trip-id="${escapeHtml(soonVaca.id)}"
                                data-vaca-tab="dashboard"
                                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-white text-[11px] font-extrabold shadow-sm hover:scale-105 transition-transform cursor-pointer whitespace-nowrap border border-white/40"
                                style="background: linear-gradient(135deg, rgba(249,115,22,0.92), rgba(14,165,233,0.92));"
                                title="Open ${escapeHtml(soonVaca.title)} in NestVaca"
                            >
                                <span>🌴</span>
                                <span>${soonVaca.daysUntilStart === 1 ? "Tomorrow" : `${soonVaca.daysUntilStart}d`} • ${escapeHtml(soonVaca.title)}</span>
                            </button>
                        ` : ""}
                        ${todayCels.slice(0, 1).map((cel) => {
                            const celCover = cel.cover || resolveCelebrationCoverVisual(cel);
                            return `
                                <button
                                    type="button"
                                    data-dash-cel-celebrate="${escapeHtml(cel.celebrationKey)}"
                                    class="relative overflow-hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-white text-[11px] font-extrabold shadow-lg hover:scale-105 transition-transform cursor-pointer whitespace-nowrap border border-white/55 ${celCover.patternCls}"
                                    style="background:${escapeHtml(celCover.css)};"
                                    title="Tap to launch celebration!"
                                >
                                    <span class="relative z-10 animate-bounce">🎉</span>
                                    <span class="relative z-10">Today: ${escapeHtml(cel.title)} • Celebrate!</span>
                                </button>
                            `;
                        }).join("")}
                        ${soonCel ? (() => {
                            const soonCover = soonCel.cover || resolveCelebrationCoverVisual(soonCel);
                            return `
                                <button
                                    type="button"
                                    data-dash-cel-open="${escapeHtml(soonCel.celebrationKey)}"
                                    class="relative overflow-hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-white text-[11px] font-extrabold shadow-sm hover:scale-105 transition-transform cursor-pointer whitespace-nowrap border border-white/40 ${soonCover.patternCls}"
                                    style="background:${escapeHtml(soonCover.css)};"
                                    title="Open Celebration Studio"
                                >
                                    <span class="relative z-10">${getCelebrationCategoryMeta(soonCel.type).icon}</span>
                                    <span class="relative z-10">${soonCel.daysLeft === 1 ? "Tomorrow" : `${soonCel.daysLeft}d`} • ${escapeHtml(soonCel.title)}</span>
                                </button>
                            `;
                        })() : ""}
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
                        title: "School Due",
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

export function renderWeatherCardContent() {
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
                    <button type="button" id="weather-7day-toggle-btn" class="weather-7day-btn whitespace-nowrap flex-shrink-0" aria-expanded="${dashStore.isForecastExpanded ? "true" : "false"}">
                        <span>7 Days</span>
                        <span id="weather-7day-chevron">${dashStore.isForecastExpanded ? "▴" : "▾"}</span>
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

function formatIsoClock(isoStr) {
    if (!isoStr || !isoStr.includes("T")) return "";
    const timePart = isoStr.split("T")[1].slice(0, 5);
    return formatTime12h(timePart);
}

export function renderSevenDayForecastStrip() {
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

// ============================================================================
// WIDGET ROUTER & SHELL (4 WIDTHS + GLASS TINT + LOCK-AWARE DRAG HEADER)
// ============================================================================

export function renderWidgetShell(widgetCfg, ctx) {
    const def = DASHBOARD_WIDGETS.find((d) => d.id === widgetCfg.id);
    if (!def) return "";
    const sizeClass = widgetCfg.size === "wide"
        ? "widget-wide"
        : widgetCfg.size === "featured"
            ? "widget-featured"
            : widgetCfg.size === "compact"
                ? "widget-compact"
                : "widget-standard";
    const tintClass = widgetCfg.tint && widgetCfg.tint !== "default"
        ? `widget-tint-${widgetCfg.tint}`
        : "";
    const kwIcon = WIDGET_KW_ICON[widgetCfg.id] || "sparkles";

    let contentHtml = "";
    let actionLink = { label: "Open →", view: "home", subtab: "", vacaOpen: false };
    let customTitle = def.title;
    let customIconHtml = `
        <span class="w-8 h-8 rounded-full subtle-card inline-flex items-center justify-center flex-shrink-0">
            ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
        </span>
    `;

    switch (widgetCfg.id) {
        case "budget":
            contentHtml = renderMoneyWalletDeckWidget(ctx);
            actionLink = { label: "Money →", view: "money" };
            break;
        case "vacations":
            contentHtml = renderVacationsBentoWidget(ctx.todayISO);
            actionLink = { label: "NestVaca ✈️ →", vacaOpen: true };
            customTitle = "NestVaca Trips";
            customIconHtml = `
                <span class="w-8 h-8 rounded-full overflow-hidden subtle-card inline-flex items-center justify-center flex-shrink-0 border border-orange-400/35">
                    <img src="./assets/nestvaca-logo.png" alt="NestVaca" class="w-full h-full object-cover" onerror="this.replaceWith(document.createTextNode('✈️'))">
                </span>
            `;
            break;
        case "baby_studio": {
            if (!ctx.babyProfile) return "";
            contentHtml = renderBaby3DCarouselWidget(ctx);
            actionLink = { label: "Baby Studio →", view: "baby-care" };
            customTitle = `${ctx.babyProfile.name}'s Live Care`;
            customIconHtml = renderAnimatedAvatar(ctx.babyProfile.avatar, {
                size: "sm",
                photoUrl: ctx.babyProfile.photoUrl || "",
                name: ctx.babyProfile.name,
                interactive: false
            });
            break;
        }
        case "health_pulse":
            contentHtml = renderHealthPulseCockpitWidget(ctx);
            actionLink = { label: "Health Hub →", view: "health" };
            break;
        case "kitchen_pulse":
            contentHtml = renderKitchenPulseShelfWidget();
            actionLink = { label: "Pantry & Shop →", view: "meals" };
            break;
        case "time_projects":
            contentHtml = renderWorkLiveDeckWidget(ctx);
            actionLink = { label: "Work Studio →", view: "work" };
            break;
        case "school_pulse":
            contentHtml = renderSchoolSpotlightWidget(ctx);
            actionLink = { label: "School →", view: "school" };
            break;
        case "home_vehicle":
            contentHtml = renderHomeVehicleWatchWidget(ctx.todayISO);
            actionLink = { label: "Home & Chores →", view: "household" };
            break;
        case "pet_studio": {
            const petHtml = renderPetCarePassWidget(ctx.todayISO);
            if (!petHtml) return "";
            contentHtml = petHtml;
            actionLink = { label: "Pet Care →", view: "pet-care" };
            break;
        }
        case "memories_notes":
            contentHtml = renderMemoriesPolaroidWidget();
            actionLink = { label: "Notes & Story →", view: "notes" };
            break;
        case "schedule":
            contentHtml = renderScheduleWidget(ctx.todayISO);
            actionLink = { label: "My Day →", view: "my-day" };
            break;
        case "tasks":
            contentHtml = renderTasksWidget(ctx.todayISO);
            actionLink = { label: "All Tasks →", view: "my-day" };
            break;
        case "reminders":
            contentHtml = renderRemindersWidget();
            actionLink = { label: "Calendar →", view: "calendar" };
            break;
        case "goals":
            contentHtml = renderGoalsHabitsWidget(ctx.todayISO);
            actionLink = { label: "Goals →", view: "goals" };
            break;
        case "meals":
            contentHtml = renderMealsWidget();
            actionLink = { label: "Meals →", view: "meals" };
            break;
        case "family":
            contentHtml = renderFamilyWidget(ctx.todayISO);
            actionLink = { label: "People →", view: "people" };
            break;
        case "events":
            contentHtml = renderEventsWidget();
            customTitle = "Celebrations & Special Moments";
            actionLink = { label: "🎉 Studio →", view: "calendar", subtab: "celebrations" };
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
            data-widget-id="${escapeHtml(widgetCfg.id)}"
            class="dash-widget-card surface-card gaze-target ${ctx.animClass} rounded-[28px] p-5 flex flex-col justify-between ${sizeClass} ${tintClass}"
            style="--stagger-i: ${ctx.staggerIdx};"
        >
            <div class="h-full flex flex-col">
                <div class="dash-widget-header flex items-center justify-between gap-2 mb-4">
                    <h2 class="font-display font-bold text-base flex items-center gap-2 min-w-0">
                        ${customIconHtml}
                        <span class="truncate">${escapeHtml(customTitle)}</span>
                    </h2>
                    <div class="flex items-center gap-2 flex-shrink-0">
                        ${ctx.isLayoutLocked ? "" : `<span class="dash-drag-grip text-[11px] muted-text opacity-50 select-none" title="Press &amp; hold to drag card">⋮⋮</span>`}
                        ${actionLink.vacaOpen
                            ? `<button type="button" data-dash-vaca-open="1" data-vaca-tab="dashboard" class="text-xs font-bold accent-gradient-text hover:underline cursor-pointer">${actionLink.label}</button>`
                            : actionLink.drawer
                                ? `<button type="button" data-dash-drawer="${actionLink.drawer}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                                : `<button type="button" data-dash-nav="${actionLink.view}" ${actionLink.subtab ? `data-dash-subtab="${escapeHtml(actionLink.subtab)}"` : ""} class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                        }
                    </div>
                </div>
                <div class="flex-1">
                    ${contentHtml}
                </div>
            </div>
        </article>
    `;
}

// ============================================================================
// SIGNATURE CARD 0: NESTVACA TRIPS — LIVE VACATION COUNTDOWN & QUICK LAUNCH
// ============================================================================

export function renderVacationsInnerMarkup(todayISO = getTodayISO(), { animateSwap = false } = {}) {
    const upcoming = getUpcomingTrips(state.trips || [], todayISO);
    const wishlistTrips = (state.trips || [])
        .filter((t) => t && t.stage === "wishlist")
        .map((t) => ({ ...t, daysUntilStart: null, daysUntilEnd: null, isHappeningNow: false, isPast: false }));
    const pool = upcoming.length > 0 ? upcoming : wishlistTrips;
    const swapCls = animateSwap ? "nk-live-swap-in" : "";

    if (pool.length === 0) {
        return `
            <div class="subtle-card p-5 text-center space-y-2.5 ${swapCls}">
                <div class="w-12 h-12 rounded-2xl overflow-hidden mx-auto border border-orange-400/35 shadow-sm">
                    <img src="./assets/nestvaca-logo.png" alt="NestVaca" class="w-full h-full object-cover" onerror="this.replaceWith(document.createTextNode('✈️'))">
                </div>
                <p class="font-display font-bold text-sm">Plan your next family adventure</p>
                <p class="text-xs muted-text">Trips you plan in NestVaca sync automatically here, on Calendar, My Day &amp; Alerts.</p>
                <button type="button" data-dash-vaca-open="1" data-vaca-tab="dashboard" class="btn-primary px-4 py-1.5 rounded-full text-xs font-extrabold cursor-pointer">
                    Open NestVaca ✈️
                </button>
            </div>
        `;
    }

    const featured = (dashStore.activeVacaTripId && pool.find((t) => t.id === dashStore.activeVacaTripId))
        || pool[0];
    dashStore.activeVacaTripId = featured.id;

    const activeDayObj = featured.isHappeningNow
        ? (featured.days || []).find((d) => d.isoDate === todayISO) || featured.days?.[0]
        : featured.days?.[0];

    const countdownText = featured.isHappeningNow
        ? `✈️ Day ${activeDayObj?.dayNumber || 1}/${featured.totalDays}`
        : featured.daysUntilStart === 1
            ? "🌴 Tomorrow!"
            : featured.daysUntilStart !== null && featured.daysUntilStart > 1
                ? `In ${featured.daysUntilStart}d`
                : featured.isPast
                    ? "Completed"
                    : featured.tripLength;

    const dateSpan = featured.startDate
        ? (featured.endDate && featured.endDate !== featured.startDate
            ? `${formatDateShort(featured.startDate).split(",")[0]} – ${formatDateShort(featured.endDate)}`
            : formatDateShort(featured.startDate))
        : featured.tripLength;

    const readyPct = featured.readiness?.percent || 0;
    const stopsDone = featured.stopsSummary?.completed || 0;
    const stopsTotal = featured.stopsSummary?.total || 0;
    const bookiOk = featured.bookingsSummary?.confirmed || 0;
    const bookiTotal = featured.bookingsSummary?.total || 0;
    const budgetEst = featured.budgetSummary?.estimatedTotal || 0;
    const budgetFin = featured.budgetSummary?.finalTotal || 0;
    const hasFin = Boolean(featured.budgetSummary?.hasAnyFinal);
    const lockPrefix = featured.locked ? "🔒 " : "";

    return `
        <div class="space-y-3 ${swapCls}">
            ${pool.length > 1 ? `
                <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    ${pool.slice(0, 5).map((t) => {
                        const isSel = t.id === featured.id;
                        return `
                            <button
                                type="button"
                                data-dash-vaca-pick="${escapeHtml(t.id)}"
                                class="px-2.5 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap transition-all cursor-pointer ${isSel ? "btn-primary" : "subtle-card muted-text hover:text-current"}"
                            >
                                ${t.isHappeningNow ? "✈️ " : ""}${escapeHtml(t.title.length > 22 ? `${t.title.slice(0, 20)}…` : t.title)}
                            </button>
                        `;
                    }).join("")}
                </div>
            ` : ""}

            <!-- Destination Spotlight Banner -->
            <div
                role="button"
                tabindex="0"
                data-dash-vaca-open="1"
                data-vaca-trip-id="${escapeHtml(featured.id)}"
                data-vaca-tab="${featured.isHappeningNow ? "schedule" : "dashboard"}"
                data-vaca-day-id="${escapeHtml(activeDayObj?.id || "")}"
                class="relative rounded-2xl overflow-hidden text-white min-h-[124px] p-3.5 flex flex-col justify-between shadow-md cursor-pointer group border border-white/25"
                style="background: #0f172a;"
            >
                <img
                    src="${escapeHtml(featured.coverPhoto)}"
                    alt="${escapeHtml(featured.location || featured.title)}"
                    class="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                    loading="lazy"
                >
                <div class="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-slate-950/30 pointer-events-none"></div>

                <div class="relative z-10 flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-black/45 border border-white/25 backdrop-blur-md">
                        <span>${escapeHtml(featured.stageMeta?.icon || "✈️")}</span>
                        <span>${escapeHtml(featured.stageMeta?.label || "Trip")}</span>
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${featured.isHappeningNow ? "bg-white text-slate-900" : "bg-black/45 border border-white/25 backdrop-blur-md"}">
                        ${escapeHtml(countdownText)}
                    </span>
                </div>

                <div class="relative z-10 pt-4 space-y-0.5">
                    <p class="font-display font-extrabold text-sm sm:text-base leading-tight truncate drop-shadow-sm">${escapeHtml(featured.title)}</p>
                    <p class="text-[11px] text-white/85 font-semibold truncate">
                        ${featured.location ? `📍 ${escapeHtml(featured.location)} • ` : ""}📅 ${escapeHtml(dateSpan)}
                    </p>
                </div>
            </div>

            <!-- 3 Readiness Stats Strip -->
            <div class="grid grid-cols-3 gap-2">
                <button
                    type="button"
                    data-dash-vaca-open="1"
                    data-vaca-trip-id="${escapeHtml(featured.id)}"
                    data-vaca-tab="checklist"
                    class="subtle-card p-2.5 rounded-xl text-left hover:brightness-105 transition-all cursor-pointer"
                >
                    <p class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text">🧳 Packing</p>
                    <p class="font-display text-sm font-extrabold mt-0.5">${readyPct}%</p>
                    <p class="text-[10px] muted-text truncate">${featured.readiness?.done || 0}/${featured.readiness?.total || 0} ready</p>
                </button>

                <button
                    type="button"
                    data-dash-vaca-open="1"
                    data-vaca-trip-id="${escapeHtml(featured.id)}"
                    data-vaca-tab="schedule"
                    class="subtle-card p-2.5 rounded-xl text-left hover:brightness-105 transition-all cursor-pointer"
                >
                    <p class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text">📍 Stops</p>
                    <p class="font-display text-sm font-extrabold mt-0.5">${stopsDone}/${stopsTotal}</p>
                    <p class="text-[10px] muted-text truncate">${featured.totalDays} day${featured.totalDays === 1 ? "" : "s"}</p>
                </button>

                <button
                    type="button"
                    data-dash-vaca-open="1"
                    data-vaca-trip-id="${escapeHtml(featured.id)}"
                    data-vaca-tab="${featured.locked ? "dashboard" : "booki"}"
                    class="subtle-card p-2.5 rounded-xl text-left hover:brightness-105 transition-all cursor-pointer"
                >
                    <p class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text">${featured.locked ? "🔒 Private" : "🎟️ Booki"}</p>
                    <p class="font-display text-sm font-extrabold mt-0.5 truncate">${featured.locked ? "Locked" : `${bookiOk}/${bookiTotal} ok`}</p>
                    <p class="text-[10px] muted-text truncate">${featured.locked ? "PIN protected" : (hasFin ? `${formatCurrency(budgetFin)} spent` : `${formatCurrency(budgetEst)} est.`)}</p>
                </button>
            </div>

            <!-- 1-Tap Deep-Link Pills Straight into NestVaca Tabs -->
            <div class="flex flex-wrap items-center gap-1.5">
                ${[
                    { tab: "schedule",  icon: "📅", label: "Schedule" },
                    { tab: "mapify",    icon: "🗺️", label: "Mapify" },
                    { tab: "booki",     icon: "🎟️", label: "Booki" },
                    { tab: "budget",    icon: "💰", label: "Budget" },
                    { tab: "checklist", icon: "🧳", label: "Pack" }
                ].map((item) => `
                    <button
                        type="button"
                        data-dash-vaca-open="1"
                        data-vaca-trip-id="${escapeHtml(featured.id)}"
                        data-vaca-tab="${item.tab}"
                        class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                        <span>${item.icon}</span>
                        <span>${lockPrefix}${item.label}</span>
                    </button>
                `).join("")}
            </div>
        </div>
    `;
}

function renderVacationsBentoWidget(todayISO) {
    return `
        <div id="dash-vacations-stage">
            ${renderVacationsInnerMarkup(todayISO, { animateSwap: false })}
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 1: MONEY — FROSTED SPATIAL GLASS WALLET DECK
// ============================================================================

function renderMoneyWalletDeckWidget({ canSeeFinance, moneySummary }) {
    if (!canSeeFinance || !moneySummary) {
        return `<div class="subtle-card p-6 text-center text-xs muted-text">🔒 Household finance overview is restricted for your role.</div>`;
    }

    const m = moneySummary;
    const totalSplit = Math.max(1, m.needsPct + m.wantsPct + m.savPct);
    const barN = Math.round((m.needsPct / totalSplit) * 100);
    const barW = Math.round((m.wantsPct / totalSplit) * 100);
    const barS = Math.max(0, 100 - barN - barW);

    const upcomingBills = m.unpaidBillsList.slice(0, 3);
    const topSavings = m.savingsGoals.slice(0, 2);

    const passes = [
        {
            idx: 0,
            tabLabel: "Safe-to-Spend",
            themeClass: "wallet-pass-teal",
            kicker: "NESTKNOT WALLET • CASHFLOW",
            kickerIcon: "money",
            badge: m.safeToSpend >= 0 ? `${formatCurrency(m.dailySafe)}/day` : "Over Pace",
            badgeTone: m.safeToSpend < 0 ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-teal-500/20 text-teal-700 dark:text-teal-300",
            bodyHtml: `
                <div class="flex items-center gap-3 mt-1.5">
                    <div class="wallet-pass-art flex-shrink-0">
                        ${render3DSafeSpendVaultSVG(m.safeToSpendPct, m.safeToSpend < 0)}
                    </div>
                    <div class="min-w-0 flex-1 flex items-end justify-between gap-2">
                        <div class="min-w-0">
                            <p class="text-[10.5px] font-bold muted-text">Safe to Spend (${m.daysLeft}d left)</p>
                            <p class="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight leading-none mt-0.5 truncate ${m.safeToSpend < 0 ? "text-rose-500" : "text-teal-600 dark:text-teal-300"}">${formatCurrency(m.safeToSpend)}</p>
                        </div>
                        <div class="text-right text-[11px] font-bold flex-shrink-0">
                            <p>Spent: ${formatCurrency(m.monthSpent)}</p>
                            <p class="muted-text">Today: ${formatCurrency(m.todaySpent)}</p>
                        </div>
                    </div>
                </div>
                <div class="mt-3 space-y-1.5">
                    <div class="flex justify-between text-[10px] font-extrabold secondary-text">
                        <span>50/30/20 Health</span>
                        <span>${m.needsPct}% Needs • ${m.wantsPct}% Wants • ${m.savPct}% Save</span>
                    </div>
                    <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden flex">
                        <div class="h-full bg-sky-400" style="width:${barN}%;"></div>
                        <div class="h-full bg-amber-400" style="width:${barW}%;"></div>
                        <div class="h-full bg-emerald-400" style="width:${barS}%;"></div>
                    </div>
                </div>
            `
        },
        {
            idx: 1,
            tabLabel: "Bills & Subs",
            themeClass: "wallet-pass-violet",
            kicker: "RECURRING RADAR • BILLS",
            kickerIcon: "calendar",
            badge: `${formatCurrency(m.monthlyRecurringLoad)}/mo`,
            badgeTone: "bg-violet-500/20 text-violet-700 dark:text-violet-300",
            bodyHtml: `
                <div class="flex items-start gap-3 mt-1.5">
                    <div class="wallet-pass-art flex-shrink-0">
                        ${render3DRecurringRadarSVG(m.recurringLoadPct, m.totalDebtBalance > 0)}
                    </div>
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex items-center justify-between text-[11px] font-bold">
                            <span class="muted-text">Upcoming Due (${m.unpaidBillsList.length})</span>
                            <span>${m.totalDebtBalance > 0 ? `Debt ${formatCurrency(m.totalDebtBalance)}` : "Zero debt ✨"}</span>
                        </div>
                        ${upcomingBills.length === 0 ? `
                            <p class="text-xs muted-text py-2">All caught up on bills &amp; subscriptions!</p>
                        ` : `
                            <div class="space-y-1">
                                ${upcomingBills.map((b) => `
                                    <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-white/55 dark:bg-white/10 border app-border text-[11px]">
                                        <span class="font-bold truncate">${escapeHtml(b.title)}</span>
                                        <span class="font-extrabold flex-shrink-0">${formatCurrency(b.amount)} <span class="text-[9.5px] muted-text">${b.dueDate ? `• ${escapeHtml(formatDateShort(b.dueDate).split(",")[0])}` : ""}</span></span>
                                    </div>
                                `).join("")}
                            </div>
                        `}
                    </div>
                </div>
            `
        },
        {
            idx: 2,
            tabLabel: "Savings Jars",
            themeClass: "wallet-pass-gold",
            kicker: "RESERVE VAULT • SAVINGS",
            kickerIcon: "sparkles",
            badge: m.runwayMonths > 0 ? `🛡️ ${m.runwayMonths} mo runway` : `${m.savingsGoals.length} jar${m.savingsGoals.length === 1 ? "" : "s"}`,
            badgeTone: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
            bodyHtml: `
                <div class="flex items-start gap-3 mt-1.5">
                    <div class="wallet-pass-art flex-shrink-0">
                        ${render3DSavingsRunwaySVG(m.savingsRatePct, m.runwayMonths)}
                    </div>
                    <div class="min-w-0 flex-1 space-y-2">
                        <div class="flex items-end justify-between gap-2">
                            <div>
                                <p class="text-[10.5px] font-bold muted-text">Total Saved</p>
                                <p class="font-display text-2xl font-extrabold leading-none mt-0.5 text-emerald-600 dark:text-emerald-300">${formatCurrency(m.totalSaved)}</p>
                            </div>
                            <span class="text-[10.5px] font-bold muted-text">${m.savingsGoals.length} active jar${m.savingsGoals.length === 1 ? "" : "s"}</span>
                        </div>
                        ${topSavings.length === 0 ? `
                            <p class="text-xs muted-text">Create a Savings Jar or Emergency Fund in Money.</p>
                        ` : `
                            <div class="space-y-1.5">
                                ${topSavings.map((g) => {
                                    const pct = Math.min(100, Math.round(((Number(g.currentAmount) || 0) / Math.max(1, Number(g.targetAmount) || 100)) * 100));
                                    return `
                                        <div class="space-y-0.5">
                                            <div class="flex justify-between text-[10.5px] font-bold">
                                                <span class="truncate pr-2">${g.isEmergency ? "🛡️ " : "✨ "}${escapeHtml(g.title)}</span>
                                                <span class="text-emerald-600 dark:text-emerald-300">${pct}%</span>
                                            </div>
                                            <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                                                <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400" style="width:${pct}%;"></div>
                                            </div>
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        `}
                    </div>
                </div>
            `
        }
    ];

    const slotPosClass = (passIdx) => {
        const rel = (passIdx - dashStore.activeWalletPassIdx + 3) % 3;
        if (rel === 0) return "is-front";
        if (rel === 1) return "is-mid";
        return "is-back";
    };

    return `
        <div class="space-y-3" id="dash-money-wallet-root">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="wallet-deck-tabs inline-flex items-center gap-1 p-1 rounded-full subtle-card">
                    ${passes.map((p) => `
                        <button
                            type="button"
                            data-wallet-pass="${p.idx}"
                            class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${p.idx === dashStore.activeWalletPassIdx ? "btn-primary" : "muted-text hover:text-current"}"
                        >${escapeHtml(p.tabLabel)}</button>
                    `).join("")}
                </div>
                <button type="button" id="dash-quick-expense-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">+ Expense</button>
            </div>

            <div class="wallet-deck-stage">
                ${passes.map((p) => `
                    <div
                        role="button"
                        tabindex="0"
                        data-wallet-pass="${p.idx}"
                        class="wallet-pass-card ${p.themeClass} ${slotPosClass(p.idx)}"
                        title="Tap to bring ${escapeHtml(p.tabLabel)} to front"
                    >
                        <div class="flex items-center justify-between gap-2">
                            <span class="inline-flex items-center gap-1.5 text-[9.5px] font-extrabold tracking-widest muted-text truncate">
                                ${renderKawaiiIcon(p.kickerIcon, { size: "xs", animate: false })}
                                <span class="truncate">${escapeHtml(p.kicker)}</span>
                            </span>
                            <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full flex-shrink-0 ${p.badgeTone}">${escapeHtml(p.badge)}</span>
                        </div>
                        ${p.bodyHtml}
                    </div>
                `).join("")}
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 2: BABY & LITTLE LIVE CARE — 3D CAROUSEL
// ============================================================================

function renderBaby3DCarouselWidget({ babyProfile, weekId, dayKey, activeNap }) {
    const logData = state.healthLogs[`${babyProfile.id}_${weekId}`] || {};
    const dayFeeds = (logData.babyFeeds || {})[dayKey] || [];
    const dayDiapers = (logData.diaperLogs || {})[dayKey] || [];
    const dayNaps = (logData.naps || {})[dayKey] || [];
    const milkStats = computeBabyFeedsNutrition(dayFeeds);
    const milkGoalOz = getDailyMilkTargetOz(babyProfile);
    const milkPct = Math.min(100, Math.round((milkStats.totalOz / Math.max(1, milkGoalOz)) * 100));

    const dayIdx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[dayIdx === 0 ? 6 : dayIdx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);
    const napMins = dayNaps.reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const totalSleepHrs = Math.round((nightHrs + napMins / 60) * 10) / 10;
    const latestNapEnd = dayNaps.slice().reverse().find((n) => n.endTime)?.endTime || "";
    const lastWake = (logData.lastWakeTime || {})[dayKey] || latestNapEnd || sleepPair.wake || "";
    const napEst = computeNextNapEstimate(lastWake, babyProfile);

    const wetCount = dayDiapers.filter((d) => d.type === "wet" || d.type === "both").length;
    const dirtyCount = dayDiapers.filter((d) => d.type === "dirty" || d.type === "both").length;

    const stash = getBreastMilkStashItems().filter((x) => !x._exp.isExpired);
    const fridgeOz = Math.round(stash.filter((x) => x.storage !== "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const freezerOz = Math.round(stash.filter((x) => x.storage === "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const totalStashOz = Math.round((fridgeOz + freezerOz) * 10) / 10;

    const slides = [
        {
            idx: 0,
            title: "Milk & Feeds",
            toneClass: "baby-wheel-tone-pink",
            badgeHtml: renderProductIcon("baby", { size: "xs" }),
            bigVal: formatMilkVolume(milkStats.totalOz, "oz"),
            sub: `${milkStats.feedCount} feed${milkStats.feedCount === 1 ? "" : "s"} • Goal ${formatMilkVolume(milkGoalOz, "oz")}`,
            pill: `${milkPct}% of goal`,
            pillTone: "bg-pink-500/20 text-pink-600 dark:text-pink-300",
            extraHtml: `
                <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden mt-2">
                    <div class="h-full rounded-full" style="width:${milkPct}%; background: linear-gradient(90deg, #f472b6, #fbbf24);"></div>
                </div>
            `
        },
        {
            idx: 1,
            title: "Sleep & SweetSpot",
            toneClass: "baby-wheel-tone-violet",
            badgeHtml: renderKawaiiIcon("clock", { size: "xs", animate: false }),
            bigVal: activeNap.running ? fmtMMSS(activeNap.elapsedSec) : (totalSleepHrs > 0 ? `${totalSleepHrs} hrs` : `${napMins} min`),
            sub: activeNap.running ? "Live Nap Timer Running" : `${dayNaps.length} nap${dayNaps.length === 1 ? "" : "s"} • ${napEst.statusLabel}`,
            pill: activeNap.running ? "☁️ Live Nap" : (napEst.nextNapHHMM ? `Next ~${formatTime12h(napEst.nextNapHHMM)}` : "SweetSpot"),
            pillTone: "bg-violet-500/20 text-violet-700 dark:text-violet-300",
            extraHtml: ""
        },
        {
            idx: 2,
            title: "Diaper Output",
            toneClass: "baby-wheel-tone-sky",
            badgeHtml: renderProductIcon("babycare", { size: "xs" }),
            bigVal: `💧 ${wetCount}  •  💩 ${dirtyCount}`,
            sub: `${dayDiapers.length} change${dayDiapers.length === 1 ? "" : "s"} logged today`,
            pill: wetCount >= 6 ? "Hydrated ✓" : `${wetCount}/6 wet`,
            pillTone: wetCount >= 6 ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "bg-sky-500/20 text-sky-700 dark:text-sky-300",
            extraHtml: ""
        },
        {
            idx: 3,
            title: "Liquid Gold Stash",
            toneClass: "baby-wheel-tone-gold",
            badgeHtml: renderKawaiiIcon("sparkles", { size: "xs", animate: false }),
            bigVal: formatMilkVolume(totalStashOz, "oz"),
            sub: `❄️ Fridge ${fridgeOz} oz • 🧊 Freezer ${freezerOz} oz`,
            pill: `${stash.length} bag${stash.length === 1 ? "" : "s"}`,
            pillTone: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
            extraHtml: ""
        }
    ];

    const posClass = (idx) => {
        const diff = (idx - dashStore.activeBabyWheelIdx + 4) % 4;
        if (diff === 0) return "is-center";
        if (diff === 1) return "is-right";
        if (diff === 3) return "is-left";
        return "is-back";
    };

    return `
        <div class="space-y-3" id="dash-baby-wheel-root">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold muted-text truncate">
                    ${activeNap.running
                        ? `🌙 Nap running (${fmtMMSS(activeNap.elapsedSec)})`
                        : "Swipe or tap side cards to switch"}
                </span>
                <div class="flex items-center gap-1 flex-shrink-0">
                    <button type="button" id="dash-baby-wheel-prev" class="icon-btn w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center" title="Previous card">‹</button>
                    <button type="button" id="dash-baby-wheel-next" class="icon-btn w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center" title="Next card">›</button>
                </div>
            </div>

            <div class="baby-wheel-stage" id="dash-baby-wheel-stage">
                <div class="baby-wheel-track">
                    ${slides.map((s) => `
                        <div
                            role="button"
                            tabindex="0"
                            data-baby-wheel-idx="${s.idx}"
                            class="baby-wheel-card ${s.toneClass} ${posClass(s.idx)}"
                        >
                            <div class="flex items-center justify-between gap-1.5 w-full">
                                <span class="text-xs font-extrabold flex items-center gap-1.5 min-w-0">
                                    ${s.badgeHtml}
                                    <span class="truncate">${escapeHtml(s.title)}</span>
                                </span>
                                <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${s.pillTone}">${escapeHtml(s.pill)}</span>
                            </div>
                            <div class="my-auto py-2">
                                <p class="font-display text-2xl font-extrabold leading-tight">${escapeHtml(s.bigVal)}</p>
                                <p class="text-[11px] font-semibold secondary-text mt-0.5 truncate">${escapeHtml(s.sub)}</p>
                                ${s.extraHtml}
                            </div>
                        </div>
                    `).join("")}
                </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-0.5">
                <div class="flex items-center gap-1.5">
                    ${slides.map((s) => `
                        <button
                            type="button"
                            data-baby-wheel-dot="${s.idx}"
                            aria-label="${escapeHtml(s.title)}"
                            class="h-1.5 rounded-full transition-all cursor-pointer ${s.idx === dashStore.activeBabyWheelIdx ? "w-5 bg-pink-500" : "w-1.5 bg-black/20 dark:bg-white/25"}"
                        ></button>
                    `).join("")}
                </div>
                <button type="button" data-dash-nav="baby-care" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">
                    + Log Care →
                </button>
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 3: HEALTH & MEDS PULSE — SPLIT COCKPIT
// ============================================================================

function renderHealthPulseCockpitWidget({ primaryProfile, primaryStage, weekId, dayKey, canEditHealth }) {
    const logData = state.healthLogs[`${primaryProfile?.id || "default"}_${weekId}`] || {};
    const dayLog = (logData.weeklyLog || {})[dayKey] || {};
    const targets = getNutritionTargetsForProfile(primaryProfile);
    const water = Number(dayLog.waterIntake) || 0;
    const waterGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
    const energy = Number(dayLog.energy) || 3;
    const moodScore = MOOD_TO_SCORE[dayLog.mood || "🙂"] || 3;

    const idx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[idx === 0 ? 6 : idx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);
    const napHrs = Math.round((((logData.naps || {})[dayKey] || []).reduce((s, n) => s + (Number(n.mins) || 0), 0) / 60) * 10) / 10;
    const totalSleepHrs = Math.round((nightHrs + napHrs) * 10) / 10;

    const todayActMins = (logData.activityLogs || [])
        .filter((l) => l.dayKey === dayKey)
        .reduce((s, l) => s + (Number(l.durationMins) || 0), 0);

    const sleepPart = totalSleepHrs > 0 ? Math.min(30, Math.round((Math.min(totalSleepHrs, primaryStage.sleepGoal.min) / Math.max(1, primaryStage.sleepGoal.min)) * 30)) : 16;
    const waterPart = Math.min(25, Math.round((Math.min(water, waterGoal) / Math.max(1, waterGoal)) * 25));
    const energyPart = Math.round(((Math.min(5, Math.max(1, energy)) - 1) / 4) * 20);
    const moodPart = Math.round(((Math.min(5, Math.max(1, moodScore)) - 1) / 4) * 15);
    const actPart = Math.min(10, Math.round((Math.min(todayActMins, 30) / 30) * 10));
    const score = Math.min(100, Math.max(15, sleepPart + waterPart + energyPart + moodPart + actPart));
    const color = score >= 80 ? "#10b981" : score >= 55 ? "#38bdf8" : "#f59e0b";
    const statusWord = score >= 80 ? "Glowing" : score >= 55 ? "Balanced" : "Cozy Rest";

    const meds = primaryProfile?.medications || [];
    const pillboxDay = (logData.pillbox || {})[dayKey] || {};

    return `
        <div class="health-cockpit-grid">
            <div class="subtle-card p-3.5 flex flex-col justify-between gap-2" style="background: linear-gradient(150deg, rgba(16,185,129,0.12), rgba(56,189,248,0.08));">
                <div class="flex items-center gap-2.5">
                    ${render3DReadinessCrystalSVG(score, color)}
                    <div class="min-w-0">
                        <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Readiness</p>
                        <p class="font-display text-base font-extrabold leading-tight">${escapeHtml(statusWord)}</p>
                        <p class="text-[11px] font-bold" style="color:${color};">${score}/100</p>
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                    <div class="px-2 py-1.5 rounded-xl bg-white/45 dark:bg-black/20">
                        <span class="block text-[9.5px] muted-text">😴 Sleep</span>
                        <span>${totalSleepHrs > 0 ? `${totalSleepHrs}h` : "--"}</span>
                    </div>
                    <div class="px-2 py-1.5 rounded-xl bg-white/45 dark:bg-black/20">
                        <span class="block text-[9.5px] muted-text">🏃 Active</span>
                        <span>${todayActMins}m</span>
                    </div>
                </div>
            </div>

            <div class="subtle-card p-3.5 flex flex-col justify-between gap-2">
                ${meds.length > 0 ? `
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">💊 Quick Meds (${meds.length})</p>
                    <div class="space-y-1.5 max-h-36 overflow-y-auto custom-scroll pr-0.5">
                        ${meds.slice(0, 3).map((m, idx) => `
                            <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/45 dark:bg-black/20">
                                <div class="min-w-0">
                                    <p class="text-xs font-bold truncate">${escapeHtml(m.name)}</p>
                                    <p class="text-[10px] muted-text truncate">${escapeHtml(m.dosage || m.schedule || "Daily")}</p>
                                </div>
                                ${canEditHealth ? `
                                    <button type="button" data-dash-take-med="${idx}" class="btn-primary px-2.5 py-1 rounded-full text-[10px] font-extrabold flex-shrink-0">✓</button>
                                ` : ""}
                            </div>
                        `).join("")}
                    </div>
                ` : `
                    <div class="flex items-center justify-between gap-1">
                        <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">💊 Daily Pillbox</p>
                        <span class="text-[10px] font-extrabold text-emerald-500">${PILLBOX_SLOTS.filter((s) => Boolean(pillboxDay[s.id])).length}/4</span>
                    </div>
                    <div class="grid grid-cols-2 gap-1.5">
                        ${PILLBOX_SLOTS.map((slot) => {
                            const done = Boolean(pillboxDay[slot.id]);
                            return `
                                <button
                                    type="button"
                                    data-dash-pillbox="${slot.id}"
                                    class="px-2 py-2 rounded-xl text-left text-[10.5px] font-bold transition-all border ${done ? "bg-emerald-500/20 border-emerald-400/55 text-emerald-700 dark:text-emerald-200" : "bg-white/40 dark:bg-black/20 app-border hover:bg-white/60"}"
                                    ${canEditHealth ? "" : "disabled"}
                                >
                                    <span class="flex items-center justify-between">
                                        <span>${slot.icon}</span>
                                        <span>${done ? "✓" : "○"}</span>
                                    </span>
                                    <span class="block truncate mt-0.5">${escapeHtml(slot.label)}</span>
                                </button>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 4: KITCHEN PULSE — SILKY GPU CSS LIVE GLIDE (ZERO HITCH)
// ============================================================================

function renderKitchenPulseShelfWidget() {
    const unboughtGroceries = (state.groceries || []).filter((g) => !g.checked);
    const pantry = state.pantry || [];

    const scoredPantry = pantry.map((item) => {
        if (item.category === BREAST_MILK_CATEGORY || item.isBreastMilk) {
            const exp = computeBreastMilkExpiry(item.pumpedAt || item.boughtDate, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
            return {
                item,
                sortDays: exp.isExpired ? -1 : exp.isUrgent ? 1 : 10,
                badge: exp.countdownLabel,
                badgeCls: exp.isExpired ? "freshness-pill freshness-expired" : exp.isUrgent ? "freshness-pill freshness-soon" : "freshness-pill freshness-fresh",
                urgent: exp.isExpired || exp.isUrgent
            };
        }
        if (item.noExpiry || !item.expiryDate) {
            return {
                item,
                sortDays: 999,
                badge: item.noExpiry ? "∞ No expiry" : (item.storage || "Pantry"),
                badgeCls: "bought-pill",
                urgent: false
            };
        }
        const d = getDaysFromToday(item.expiryDate);
        if (d !== null && d < 0) {
            return { item, sortDays: d, badge: `Expired ${Math.abs(d)}d`, badgeCls: "freshness-pill freshness-expired", urgent: true };
        }
        if (d === 0) {
            return { item, sortDays: 0, badge: "Expires Today", badgeCls: "freshness-pill freshness-expired", urgent: true };
        }
        if (d !== null && d <= 5) {
            return { item, sortDays: d, badge: `${d}d left`, badgeCls: "freshness-pill freshness-soon", urgent: true };
        }
        return { item, sortDays: d ?? 999, badge: d !== null ? `${d}d left` : "Fresh", badgeCls: "freshness-pill freshness-fresh", urgent: false };
    }).sort((a, b) => a.sortDays - b.sortDays);

    const expiringCount = scoredPantry.filter((x) => x.urgent).length;
    const isPaused = dashStore.kitchenMarqueePaused;

    const pantryAnim = scoredPantry.length >= 2;
    const pantryDurSec = Math.max(14, scoredPantry.length * 3.6);
    const groceryAnim = unboughtGroceries.length >= 2;
    const groceryDurSec = Math.max(12, unboughtGroceries.length * 3.2);

    const renderPantryCards = (list) => list.map(({ item, badge, badgeCls }) => `
        <button type="button" data-dash-nav="meals" class="kitchen-shelf-item subtle-card p-2.5 text-center flex flex-col items-center gap-1.5 cursor-pointer flex-shrink-0">
            ${renderProductIcon(item.productIcon || item.name, { category: item.category, size: "md" })}
            <p class="text-[11px] font-extrabold truncate w-full">${escapeHtml(item.name)}</p>
            <span class="${badgeCls} !text-[9.5px] !py-0.2 !px-2">${escapeHtml(badge)}</span>
        </button>
    `).join("");

    const renderGroceryChips = (list) => list.map((g) => `
        <button type="button" data-dash-nav="meals" class="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full subtle-card text-[11px] font-bold flex-shrink-0 whitespace-nowrap cursor-pointer hover:brightness-105 transition-all">
            ${renderProductIcon(g.productIcon || g.name, { category: g.category, size: "xs" })}
            <span>${escapeHtml(g.name)}</span>
            ${g.quantity && String(g.quantity) !== "1" ? `<span class="text-[9.5px] muted-text">×${escapeHtml(g.quantity)}</span>` : ""}
        </button>
    `).join("");

    return `
        <div class="space-y-3 ${isPaused ? "is-glide-paused" : ""}" id="dash-kitchen-pulse-root">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-2.5 py-0.5 rounded-full font-extrabold ${expiringCount > 0 ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300"}">
                        ${expiringCount > 0 ? `⏳ ${expiringCount} Expiring Soon` : `✨ ${pantry.length} Fresh Items`}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full subtle-card font-bold">
                        🛒 ${unboughtGroceries.length} To Buy
                    </span>
                </div>

                ${(pantryAnim || groceryAnim) ? `
                    <button
                        type="button"
                        id="dash-kitchen-marquee-toggle"
                        class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full subtle-card text-[10px] font-extrabold cursor-pointer"
                        title="${isPaused ? "Resume smooth right-to-left glide" : "Pause glide (hovering also pauses automatically)"}"
                    >
                        <span class="w-1.5 h-1.5 rounded-full ${isPaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
                        <span>${isPaused ? "Paused" : "Live Glide"}</span>
                    </button>
                ` : ""}
            </div>

            ${scoredPantry.length === 0 ? `
                <div class="subtle-card p-5 text-center text-xs muted-text">
                    Add food items in Meals → Food Inventory to see your Kawaii Pantry Shelf here.
                </div>
            ` : `
                <div class="nk-glide-viewport">
                    <div class="nk-glide-track ${pantryAnim ? "is-animating" : ""}" style="--glide-dur: ${pantryDurSec.toFixed(1)}s;">
                        <div class="nk-glide-set">
                            ${renderPantryCards(scoredPantry)}
                        </div>
                        ${pantryAnim ? `
                            <div class="nk-glide-set" aria-hidden="true">
                                ${renderPantryCards(scoredPantry)}
                            </div>
                        ` : ""}
                    </div>
                </div>
            `}

            ${unboughtGroceries.length > 0 ? `
                <div class="flex items-center gap-2 pt-2 border-t app-border min-w-0">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text whitespace-nowrap flex-shrink-0">Next Up:</span>
                    <div class="nk-glide-viewport flex-1 min-w-0">
                        <div class="nk-glide-track ${groceryAnim ? "is-animating" : ""}" style="--glide-dur: ${groceryDurSec.toFixed(1)}s;">
                            <div class="nk-glide-set-chips">
                                ${renderGroceryChips(unboughtGroceries)}
                            </div>
                            ${groceryAnim ? `
                                <div class="nk-glide-set-chips" aria-hidden="true">
                                    ${renderGroceryChips(unboughtGroceries)}
                                </div>
                            ` : ""}
                        </div>
                    </div>
                </div>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 5: WORK TIME & PROJECTS — PRIVATE & TEAM-BOARD LIVE COCKPIT
// ============================================================================

const STAGE_PROGRESS_MAP = {
    intake: 15,
    drafting: 35,
    engineering: 50,
    submittal: 65,
    plan_check: 78,
    permit_rti: 90,
    construction: 100,
    backlog: 15,
    in_progress: 55,
    waiting: 80,
    done: 100
};

const COVER_PRESET_ACCENT = {
    aurora_mint:     "#2dd4bf",
    sakura_sunset:   "#f472b6",
    cosmic_lavender: "#8b5cf6",
    ocean_prism:     "#0ea5e9",
    golden_honey:    "#f59e0b",
    emerald_glow:    "#10b981",
    rose_quartz:     "#ec4899",
    peach_sorbet:    "#fb923c",
    cotton_candy:    "#f472b6",
    matcha_latte:    "#34d399",
    sunset_blvd:     "#f97316",
    midnight_galaxy: "#6d28d9",
    berry_fizz:      "#d946ef",
    glacier_ice:     "#38bdf8",
    champagne_gold:  "#f59e0b",
    neon_cyber:      "#22d3ee"
};

const WORK_SLIDE_META = [
    { idx: 0, label: "Weekly Hours", icon: "⏱️" },
    { idx: 1, label: "Projects",     icon: "🗂️" },
    { idx: 2, label: "Schedule",     icon: "📅" }
];

function resolveWorkCardChecklistCounts(card) {
    if (Array.isArray(card?.checklists) && card.checklists.length > 0) {
        let total = 0;
        let done = 0;
        card.checklists.forEach((cl) => {
            (Array.isArray(cl.items) ? cl.items : []).forEach((it) => {
                total++;
                if (it.done) done++;
            });
        });
        return { total, done };
    }
    if (Array.isArray(card?.checklist) && card.checklist.length > 0) {
        return {
            total: card.checklist.length,
            done: card.checklist.filter((c) => c.done).length
        };
    }
    return { total: 0, done: 0 };
}

function resolveWorkCardAccentColor(rawCover) {
    const val = String(rawCover || "").trim();
    if (!val) return "#6366f1";
    if (COVER_PRESET_ACCENT[val]) return COVER_PRESET_ACCENT[val];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val)) return val;
    return "#6366f1";
}

function renderDashWorkScopePill(item) {
    const isTeam = item?._storage === "workItems" && Array.isArray(item.memberUids) && item.memberUids.length > 1;
    if (isTeam) {
        const bId = item.sharedBoardId || item.boardId || "";
        const board = (state.workBoards || []).find((b) => b.id === bId);
        const label = board?.name || item.sharedBoardName || "Team";
        return `<span class="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-indigo-500/18 text-indigo-600 dark:text-indigo-300 flex-shrink-0 truncate max-w-[95px]">👥 ${escapeHtml(label)}</span>`;
    }
    return `<span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full subtle-card muted-text flex-shrink-0">🔒</span>`;
}

export function renderWorkLiveInnerMarkup({ weekId, todayISO }, { animateSwap = false } = {}) {
    const extras = filterByActiveProfile(state.extras || []);
    const schoolWork = filterByActiveProfile(state.schoolWork || []);
    const swapCls = animateSwap ? "nk-live-swap-in" : "";
    const slideIdx = ((dashStore.activeWorkSlideIdx || 0) % 3 + 3) % 3;

    if (slideIdx === 0) {
        const monday = new Date(weekId + "T00:00:00");
        const weekDates = [];
        for (let i = 0; i < 7; i++) {
            const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
            weekDates.push(getTodayISO(dt));
        }

        const timeEntries = extras.filter((e) =>
            e.moduleType === "time_tracker"
            || e.recordType === "time"
            || e.moduleType === "time"
            || e.kind === "time"
            || e.type === "time"
        );

        let weekBillableMins = 0;
        let weekBreakMins = 0;
        let weekTotalMins = 0;

        const hoursByDay = weekDates.map((iso) => {
            const dayEntries = timeEntries.filter((t) => ((t.dueDate || t.date || "").slice(0, 10) === iso));
            const mins = dayEntries.reduce((sum, t) => {
                const m = Number(t.durationMins) > 0
                    ? Number(t.durationMins)
                    : Number(t.hours) > 0
                        ? Number(t.hours) * 60
                        : Number(t.minutes) || 0;
                if (t.billable !== false) weekBillableMins += m;
                weekBreakMins += Number(t.breakMins) || 0;
                return sum + m;
            }, 0);
            weekTotalMins += mins;
            return Math.round((mins / 60) * 10) / 10;
        });

        const totalWeekHrs = (weekTotalMins / 60).toFixed(1);
        const billPct = weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0;
        const maxDayHrs = Math.max(4, ...hoursByDay);

        return `
            <div class="space-y-3 ${swapCls}">
                <div class="subtle-card p-3.5 space-y-2.5" style="background: linear-gradient(145deg, rgba(13,148,136,0.13), rgba(99,102,241,0.09));">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">⏱️ Net Hours (Mon–Sun) 🔒</span>
                        <div class="flex items-center gap-1.5">
                            ${weekBreakMins > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">☕ ${weekBreakMins}m</span>` : ""}
                            <span class="font-display text-sm font-extrabold text-teal-600 dark:text-teal-300">${totalWeekHrs}h • ${billPct}% billable</span>
                        </div>
                    </div>
                    <div class="mono-bars-wrap">
                        ${weekDates.map((iso, i) => {
                            const h = hoursByDay[i];
                            const pct = h > 0 ? Math.max(14, Math.min(100, Math.round((h / maxDayHrs) * 100))) : 8;
                            const isToday = iso === todayISO;
                            return `
                                <div class="mono-bar-col">
                                    <span class="text-[9px] font-extrabold ${isToday ? "text-teal-500" : "muted-text"}">${h > 0 ? `${h}h` : ""}</span>
                                    <div class="mono-bar-track">
                                        <div class="mono-bar-fill ${isToday ? "is-today" : ""}" style="height:${pct}%;"></div>
                                    </div>
                                    <span class="text-[9.5px] font-extrabold ${isToday ? "text-teal-500" : "muted-text"}">${DAY_SHORT_LABELS[i]}</span>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </div>
            </div>
        `;
    }

    if (slideIdx === 1) {
        const workBoards = Array.isArray(state.workBoards) ? state.workBoards : [];
        const legacyLists = Array.isArray(state.userPrefs?.workBoardLists) ? state.userPrefs.workBoardLists : [];

        const resolveListLabel = (card) => {
            const targetListId = card.listId || card.stage || "";
            const board = workBoards.find((b) => b.id === card.boardId) || workBoards[0];
            const foundList = board?.lists?.find((l) => l.id === targetListId);
            if (foundList) return foundList.label;
            const legacy = legacyLists.find((l) => l.id === targetListId);
            if (legacy) return legacy.label;
            return String(targetListId || "Active").replace(/^list_/, "").replace(/_/g, " ");
        };

        const activeCards = schoolWork
            .filter((s) => s.kind === "work_project" && !s.archived && !s.completed)
            .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || ((Number(a.order) || 0) - (Number(b.order) || 0)))
            .slice(0, 3);

        if (activeCards.length === 0) {
            return `
                <div class="subtle-card p-5 text-center space-y-1.5 ${swapCls}">
                    <p class="text-sm font-bold">🗂️ Ready for your next project</p>
                    <p class="text-xs muted-text">Add cards in Work → Board View to watch live list &amp; checklist progress here.</p>
                </div>
            `;
        }

        return `
            <div class="space-y-2.5 ${swapCls}">
                ${activeCards.map((p) => {
                    const cl = resolveWorkCardChecklistCounts(p);
                    const pct = cl.total > 0
                        ? Math.round((cl.done / cl.total) * 100)
                        : (Number(p.progress) > 0 ? Number(p.progress) : (STAGE_PROGRESS_MAP[p.stage] || 20));
                    const accentHex = resolveWorkCardAccentColor(p.coverColor);
                    const listName = resolveListLabel(p);
                    return `
                        <button type="button" data-dash-nav="work" class="subtle-card w-full text-left p-3 space-y-1.5 hover:brightness-105 transition-all cursor-pointer" style="border-left: 3.5px solid ${escapeHtml(accentHex)};">
                            <div class="flex items-center justify-between gap-2">
                                <p class="font-display font-bold text-xs sm:text-sm truncate">${escapeHtml(p.title)}</p>
                                <div class="flex items-center gap-1 flex-shrink-0">
                                    ${renderDashWorkScopePill(p)}
                                    <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full app-pill truncate max-w-[115px]">${escapeHtml(listName)}</span>
                                </div>
                            </div>
                            <div class="flex items-center justify-between text-[10.5px] muted-text">
                                <span class="truncate">${p.permitNumber ? `#${escapeHtml(p.permitNumber)} • ` : ""}${escapeHtml(p.client || p.sharedBoardName || "Studio Project")}</span>
                                <span class="font-bold flex-shrink-0">${cl.total > 0 ? `☑️ ${cl.done}/${cl.total}` : `${pct}%`}</span>
                            </div>
                            <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                <div class="h-full rounded-full" style="width:${pct}%; background: linear-gradient(90deg, #14b8a6, #6366f1, #ec4899);"></div>
                            </div>
                        </button>
                    `;
                }).join("")}
            </div>
        `;
    }

    const upcomingSched = schoolWork
        .filter((s) => s.kind === "schedule" && (s.scheduleType === "work" || s.meetingScope === "work") && s.dueDate && String(s.dueDate).slice(0, 10) >= todayISO)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || (a.startTime || "").localeCompare(b.startTime || ""))
        .slice(0, 2);

    const openDeadlines = schoolWork
        .filter((s) => s.kind === "work_deadline" && !s.completed)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
        .slice(0, 2);

    if (upcomingSched.length === 0 && openDeadlines.length === 0) {
        return `
            <div class="subtle-card p-5 text-center space-y-1.5 ${swapCls}">
                <p class="text-sm font-bold">📅 Schedule &amp; deadlines are wide open!</p>
                <p class="text-xs muted-text">Add independent schedule blocks or deadlines in Work Studio to see them live here.</p>
            </div>
        `;
    }

    return `
        <div class="space-y-2 ${swapCls}">
            ${upcomingSched.map((s) => `
                <button type="button" data-dash-nav="work" class="subtle-card w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs hover:brightness-105 cursor-pointer" style="border-left: 3.5px solid #0d9488;">
                    <div class="min-w-0">
                        <p class="font-bold truncate">📅 ${escapeHtml(s.title)}</p>
                        <p class="text-[10px] font-mono muted-text truncate">${escapeHtml(formatDateShort(s.dueDate))}${s.startTime ? ` • ${escapeHtml(formatTime12h(s.startTime))}` : ""}</p>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        ${renderDashWorkScopePill(s)}
                        <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(String(s.status || "scheduled").replace(/_/g, " "))}</span>
                    </div>
                </button>
            `).join("")}

            ${openDeadlines.map((d) => {
                const daysLeft = getDaysFromToday(d.dueDate);
                const urgent = daysLeft !== null && daysLeft <= 1;
                return `
                    <div class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs" style="border-left: 3.5px solid ${urgent ? "#f43f5e" : "#6366f1"};">
                        <label class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input type="checkbox" class="app-checkbox dash-sw-toggle !w-4 !h-4 flex-shrink-0" data-sw-id="${escapeHtml(d.id)}">
                            <span class="font-bold truncate">${escapeHtml(d.title)}</span>
                        </label>
                        <div class="flex items-center gap-1 flex-shrink-0">
                            ${renderDashWorkScopePill(d)}
                            ${d.dueDate ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${urgent ? "bg-rose-500/20 text-rose-500" : "app-pill"}">${daysLeft === 0 ? "Today" : daysLeft < 0 ? `Late ${Math.abs(daysLeft)}d` : formatDateShort(d.dueDate).split(",")[0]}</span>` : ""}
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;
}

function renderWorkLiveDeckWidget({ weekId, todayISO }) {
    const activeIdx = ((dashStore.activeWorkSlideIdx || 0) % 3 + 3) % 3;

    return `
        <div class="space-y-3" id="dash-work-live-root">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="inline-flex items-center gap-1 p-1 rounded-full subtle-card">
                    ${WORK_SLIDE_META.map((sl) => `
                        <button
                            type="button"
                            data-work-slide="${sl.idx}"
                            class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${sl.idx === activeIdx ? "btn-primary" : "muted-text hover:text-current"}"
                        >${sl.icon} ${escapeHtml(sl.label)}</button>
                    `).join("")}
                </div>

                <div class="flex items-center gap-1">
                    <button
                        type="button"
                        id="dash-work-toggle-live"
                        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card text-[10px] font-extrabold cursor-pointer"
                        title="${dashStore.workSlidePaused ? "Resume live rotation" : "Pause live rotation"}"
                    >
                        <span class="w-1.5 h-1.5 rounded-full ${dashStore.workSlidePaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
                        <span>${dashStore.workSlidePaused ? "Paused" : "Live"}</span>
                    </button>
                    <button type="button" id="dash-work-prev" class="icon-btn w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center" title="Previous view">‹</button>
                    <button type="button" id="dash-work-next" class="icon-btn w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center" title="Next view">›</button>
                </div>
            </div>

            <div id="dash-work-live-stage">
                ${renderWorkLiveInnerMarkup({ weekId, todayISO }, { animateSwap: false })}
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 5B: SCHOOL SPOTLIGHT — AUTO-ROTATING + STAGE-SELECTABLE 3D CARD
// ============================================================================

const SCHOOL_STAGE_THEMES = {
    preschool:  { bg: "linear-gradient(140deg, rgba(251,191,36,0.18), rgba(244,114,182,0.14), rgba(56,189,248,0.08))", pill: "text-amber-700 dark:text-amber-300", bar: "linear-gradient(90deg, #fbbf24, #fb7185, #a855f7)", focusTag: "Stars & Early Quests" },
    elementary: { bg: "linear-gradient(140deg, rgba(56,189,248,0.18), rgba(129,140,248,0.14), rgba(52,211,153,0.08))", pill: "text-sky-600 dark:text-sky-300",   bar: "linear-gradient(90deg, #38bdf8, #6366f1, #34d399)", focusTag: "Homework & Rubric Badges" },
    secondary:  { bg: "linear-gradient(140deg, rgba(129,140,248,0.18), rgba(236,72,153,0.14), rgba(244,63,94,0.08))", pill: "text-indigo-600 dark:text-indigo-300", bar: "linear-gradient(90deg, #818cf8, #ec4899, #f43f5e)", focusTag: "Weighted GPA & Exams" },
    college:    { bg: "linear-gradient(140deg, rgba(20,184,166,0.18), rgba(99,102,241,0.14), rgba(56,189,248,0.08))", pill: "text-teal-600 dark:text-teal-300",  bar: "linear-gradient(90deg, #14b8a6, #6366f1, #38bdf8)", focusTag: "Semester GPA & Courses" }
};

function computeDashSchoolGpa(grades) {
    if (!grades || grades.length === 0) return { gpa: null, weightedGpa: null, avgPct: null };
    let pts = 0;
    let wPts = 0;
    let crSum = 0;
    let pctSum = 0;
    grades.forEach((g) => {
        const s = Number(g.score);
        if (Number.isNaN(s)) return;
        const cr = Math.max(0.5, Number(g.credits) || 1);
        let p = 0;
        if (s >= 93) p = 4.0;
        else if (s >= 90) p = 3.7;
        else if (s >= 87) p = 3.3;
        else if (s >= 83) p = 3.0;
        else if (s >= 80) p = 2.7;
        else if (s >= 77) p = 2.3;
        else if (s >= 73) p = 2.0;
        else if (s >= 70) p = 1.7;
        else if (s >= 67) p = 1.3;
        else if (s >= 63) p = 1.0;
        const boost = g.courseLevel === "ap_ib" ? 1.0 : g.courseLevel === "honors" ? 0.5 : 0;
        pts += p * cr;
        wPts += (p > 0 ? Math.min(5.0, p + boost) : 0) * cr;
        crSum += cr;
        pctSum += s;
    });
    return {
        gpa: crSum > 0 ? (pts / crSum).toFixed(2) : null,
        weightedGpa: crSum > 0 ? (wPts / crSum).toFixed(2) : null,
        avgPct: grades.length > 0 ? Math.round(pctSum / grades.length) : null
    };
}

export function renderSchoolSpotlightInnerMarkup({ todayISO }, { animateSwap = false } = {}) {
    const mode = dashStore.schoolStageMode || "auto";
    const resolvedStageId = mode === "auto"
        ? SCHOOL_STAGE_CYCLE[(dashStore.schoolAutoStageIdx || 0) % SCHOOL_STAGE_CYCLE.length]
        : mode;

    const stageOpt = SCHOOL_LEVEL_OPTIONS.find((o) => o.id === resolvedStageId) || SCHOOL_LEVEL_OPTIONS[1];
    const theme = SCHOOL_STAGE_THEMES[resolvedStageId] || SCHOOL_STAGE_THEMES.elementary;
    const isYoung = resolvedStageId === "preschool" || resolvedStageId === "elementary";
    const isSecondary = resolvedStageId === "secondary";
    const isCollege = resolvedStageId === "college";
    const swapCls = animateSwap ? "nk-live-swap-in" : "";

    const scoped = filterByActiveProfile(state.schoolWork || []);
    const assignments = scoped.filter((i) => ["homework", "exam", "project", "skill"].includes(i.kind));
    const openAssign = assignments
        .filter((a) => !a.completed)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const doneCount = assignments.length - openAssign.length;
    const completionPct = assignments.length > 0 ? Math.round((doneCount / assignments.length) * 100) : 100;

    const grades = scoped.filter((i) => i.kind === "grade");
    const courses = scoped.filter((i) => i.kind === "course");
    const gpaInfo = computeDashSchoolGpa(grades);
    const totalStars = (doneCount * 2) + grades.reduce((s, g) => s + (Number(g.stars) || 0), 0);

    const nextExam = openAssign.find((a) =>
        a.dueDate && (a.kind === "exam" || a.kind === "project") && (getDaysFromToday(a.dueDate) ?? -1) >= 0
    ) || null;
    const nextExamDays = nextExam?.dueDate ? getDaysFromToday(nextExam.dueDate) : null;

    const todayWeekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${todayISO}T00:00:00`).getDay()];
    const todayClasses = scoped
        .filter((s) => {
            if (s.kind !== "schedule") return false;
            if (!["class", "extracurricular"].includes(s.scheduleType)) {
                if (s.scheduleType !== "meeting" || s.meetingScope !== "school") return false;
            }
            if (s.dueDate && String(s.dueDate).length >= 10) {
                return String(s.dueDate).slice(0, 10) === todayISO;
            }
            const days = Array.isArray(s.daysOfWeek) && s.daysOfWeek.length > 0
                ? s.daysOfWeek
                : (s.dayOfWeek ? [s.dayOfWeek] : []);
            if (!days.includes(todayWeekday)) return false;
            if (s.startDate && todayISO < String(s.startDate).slice(0, 10)) return false;
            if (s.endDate && todayISO > String(s.endDate).slice(0, 10)) return false;
            return true;
        })
        .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));

    let headlineMetric = `${completionPct}% Ready`;
    if (isYoung) headlineMetric = `⭐ ${totalStars} Stars`;
    else if (isSecondary) headlineMetric = gpaInfo.weightedGpa ? `${gpaInfo.weightedGpa} W-GPA` : `${completionPct}% Ready`;
    else if (isCollege) headlineMetric = gpaInfo.gpa ? `${gpaInfo.gpa} GPA` : `${courses.length} Courses`;

    return `
        <div class="space-y-3 ${swapCls}">
            <div class="bc-3d-card subtle-card p-3.5 flex items-center gap-3.5" style="background: ${theme.bg};">
                <div class="flex-shrink-0 nk-prism-float">
                    ${render3DSchoolPrismSVG(completionPct)}
                </div>
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider ${theme.pill}">
                            ${stageOpt.icon} ${escapeHtml(stageOpt.shortLabel)} • ${escapeHtml(theme.focusTag)}
                        </span>
                        ${nextExam ? `
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${nextExamDays <= 2 ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "app-pill"}">
                                ⏳ ${nextExamDays === 0 ? "Today!" : `${nextExamDays}d`} • ${escapeHtml(nextExam.title.slice(0, 12))}
                            </span>
                        ` : `
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">
                                ${completionPct}% Done
                            </span>
                        `}
                    </div>
                    <div class="flex items-baseline justify-between gap-2">
                        <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate">${escapeHtml(headlineMetric)}</p>
                        <span class="text-[11px] font-bold muted-text flex-shrink-0">
                            ${openAssign.length} open • ${todayClasses.length} class${todayClasses.length === 1 ? "" : "es"}
                        </span>
                    </div>
                    <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                        <div class="h-full rounded-full transition-all" style="width:${completionPct}%; background: ${theme.bar};"></div>
                    </div>
                </div>
            </div>

            ${todayClasses.length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">📅 Today's Classes</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${todayClasses.slice(0, 4).map((cls) => `
                            <button type="button" data-dash-nav="school" class="subtle-card px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer">
                                <span class="text-blue-500">●</span>
                                <span class="truncate max-w-[130px]">${escapeHtml(cls.title)}</span>
                                ${cls.startTime ? `<span class="font-mono text-[10px] muted-text">${escapeHtml(formatTime12h(cls.startTime))}</span>` : ""}
                            </button>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            ${openAssign.length === 0 ? `
                <div class="subtle-card p-3.5 text-center text-xs muted-text flex items-center justify-center gap-2">
                    <span>🎉</span>
                    <span>All homework &amp; exams caught up!</span>
                </div>
            ` : `
                <div class="space-y-1.5">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">📝 Up Next (${openAssign.length})</p>
                    ${openAssign.slice(0, 3).map((item) => {
                        const prof = getProfileById(item.profileId);
                        const dLeft = getDaysFromToday(item.dueDate);
                        const isLate = dLeft !== null && dLeft < 0;
                        const dueChip = !item.dueDate
                            ? ""
                            : isLate
                                ? `Late ${Math.abs(dLeft)}d`
                                : dLeft === 0
                                    ? "Today"
                                    : dLeft === 1
                                        ? "Tomorrow"
                                        : formatDateShort(item.dueDate).split(",")[0];
                        return `
                            <div class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                <label class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                                    <input type="checkbox" class="app-checkbox dash-sw-toggle !w-4 !h-4 flex-shrink-0" data-sw-id="${escapeHtml(item.id)}">
                                    <span class="font-bold truncate">${escapeHtml(item.title)}</span>
                                </label>
                                <div class="flex items-center gap-1.5 flex-shrink-0">
                                    ${prof ? renderAnimatedAvatar(prof.avatar, { size: "xs", photoUrl: prof.photoUrl || "", name: prof.name, interactive: false }) : ""}
                                    ${dueChip ? `<span class="text-[10px] font-extrabold px-2 py-0.2 rounded-full ${isLate || dLeft === 0 ? "bg-rose-500/20 text-rose-500" : "app-pill"}">${escapeHtml(dueChip)}</span>` : ""}
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

function renderSchoolSpotlightWidget({ todayISO }) {
    const mode = dashStore.schoolStageMode || "auto";
    const stagePills = [
        { id: "auto",       label: "✨ Auto" },
        { id: "preschool",  label: "Pre-K" },
        { id: "elementary", label: "Elem" },
        { id: "secondary",  label: "Mid/High" },
        { id: "college",    label: "College" }
    ];

    return `
        <div class="space-y-2.5" id="dash-school-spotlight-root">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
                <div class="inline-flex flex-wrap items-center gap-1 p-1 rounded-full subtle-card">
                    ${stagePills.map((sp) => `
                        <button
                            type="button"
                            data-school-stage-pick="${sp.id}"
                            class="px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${mode === sp.id ? "btn-primary" : "muted-text hover:text-current"}"
                        >${sp.label}</button>
                    `).join("")}
                </div>
                ${mode === "auto" ? `
                    <div class="flex items-center gap-1">
                        <button
                            type="button"
                            id="dash-school-toggle-live"
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card text-[10px] font-extrabold cursor-pointer"
                            title="${dashStore.schoolSpotlightPaused ? "Resume auto-rotation" : "Pause auto-rotation"}"
                        >
                            <span class="w-1.5 h-1.5 rounded-full ${dashStore.schoolSpotlightPaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
                            <span>${dashStore.schoolSpotlightPaused ? "Paused" : "Live"}</span>
                        </button>
                        <button type="button" id="dash-school-prev" class="icon-btn w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center" title="Previous stage">‹</button>
                        <button type="button" id="dash-school-next" class="icon-btn w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center" title="Next stage">›</button>
                    </div>
                ` : ""}
            </div>

            <div id="dash-school-spotlight-stage">
                ${renderSchoolSpotlightInnerMarkup({ todayISO }, { animateSwap: false })}
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 6: HOME & VEHICLE WATCH — DUAL-COLUMN STATUS BOARD
// ============================================================================

function renderHomeVehicleWatchWidget(todayISO) {
    const homeItems = state.homeItems || [];
    const migratedExtrasIds = new Set(homeItems.map((h) => h.migratedFromExtrasId).filter(Boolean));

    const chores = homeItems
        .filter((h) => h.recordType === "chore" && !h.completed)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
        .slice(0, 4);

    const vehicleReminders = (state.reminders || [])
        .filter((r) => !r.completed && (r.type === "vehicle" || r.type === "home_maint"))
        .map((r) => ({
            title: r.title || "Maintenance",
            date: r.date || "",
            daysLeft: getDaysFromToday(r.date),
            icon: r.type === "vehicle" ? "🚗" : "🔧",
            view: "calendar",
            subtab: "reminders"
        }));

    const homeVehicles = homeItems
        .filter((h) => h.recordType === "vehicle" && !h.completed)
        .map((v) => ({
            title: v.vehicleName ? `${v.vehicleName}: ${v.title || "Service"}` : (v.title || "Vehicle Service"),
            date: v.dueDate || "",
            daysLeft: getDaysFromToday(v.dueDate),
            icon: "🚗",
            view: "household",
            subtab: "vehicle"
        }));

    const homeMaint = homeItems
        .filter((h) => h.recordType === "maintenance" && !h.completed)
        .map((h) => ({
            title: h.title || h.name || "Home Maintenance",
            date: h.nextDue || h.dueDate || "",
            daysLeft: getDaysFromToday(h.nextDue || h.dueDate),
            icon: "🔧",
            view: "household",
            subtab: "maintenance"
        }));

    const homeProjectsDue = homeItems
        .filter((h) => h.recordType === "project" && !h.completed && h.dueDate)
        .map((p) => ({
            title: p.title || "Home Project",
            date: p.dueDate,
            daysLeft: getDaysFromToday(p.dueDate),
            icon: "🏡",
            view: "household",
            subtab: "project"
        }));

    const legacyVehicleExtras = (state.extras || [])
        .filter((e) => !e.completed && (e.recordType === "vehicle" || e.moduleType === "vehicle") && !migratedExtrasIds.has(e.id))
        .map((v) => ({
            title: v.vehicleName ? `${v.vehicleName}: ${v.title || "Service"}` : (v.nextService || v.service || v.title || v.name || "Vehicle Check"),
            date: v.nextServiceDate || v.dueDate || v.registrationDue || "",
            daysLeft: getDaysFromToday(v.nextServiceDate || v.dueDate || v.registrationDue),
            icon: "🚗",
            view: "household",
            subtab: "vehicle"
        }));

    const maintList = [...homeVehicles, ...legacyVehicleExtras, ...homeMaint, ...homeProjectsDue, ...vehicleReminders]
        .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999))
        .slice(0, 4);

    return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="subtle-card p-3.5 space-y-2">
                <div class="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider muted-text">
                    <span>🪴 Chores</span>
                    <span>${chores.length} open</span>
                </div>
                ${chores.length === 0 ? `
                    <p class="text-xs muted-text py-3 text-center">All chores spotless! ✨</p>
                ` : `
                    <div class="space-y-1.5">
                        ${chores.map((c) => {
                            const isLate = c.dueDate && c.dueDate < todayISO;
                            return `
                                <label class="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-white/45 dark:bg-black/20 cursor-pointer text-xs">
                                    <input type="checkbox" class="app-checkbox dash-chore-toggle !w-4 !h-4 flex-shrink-0" data-chore-id="${escapeHtml(c.id)}">
                                    <span class="font-bold truncate flex-1">${escapeHtml(c.title || c.name)}</span>
                                    ${isLate ? `<span class="text-[9.5px] font-extrabold text-rose-500">Due</span>` : ""}
                                </label>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>

            <div class="subtle-card p-3.5 space-y-2">
                <div class="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider muted-text">
                    <span>🚗 Vehicles &amp; Upkeep</span>
                    <span>${maintList.length}</span>
                </div>
                ${maintList.length === 0 ? `
                    <p class="text-xs muted-text py-3 text-center">No vehicle or home service due soon.</p>
                ` : `
                    <div class="space-y-1.5">
                        ${maintList.map((m) => {
                            const urgent = m.daysLeft !== null && m.daysLeft <= 14;
                            const tag = m.daysLeft === null
                                ? "Tracked"
                                : m.daysLeft < 0
                                    ? `${Math.abs(m.daysLeft)}d late`
                                    : m.daysLeft === 0
                                        ? "Today"
                                        : `${m.daysLeft}d`;
                            return `
                                <button
                                    type="button"
                                    data-dash-nav="${escapeHtml(m.view)}"
                                    data-dash-subtab="${escapeHtml(m.subtab)}"
                                    class="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/45 dark:bg-black/20 hover:brightness-105 transition-all text-xs cursor-pointer"
                                >
                                    <span class="font-bold truncate">${m.icon} ${escapeHtml(m.title)}</span>
                                    <span class="text-[10px] font-extrabold px-2 py-0.2 rounded-full flex-shrink-0 ${urgent ? "bg-rose-500/20 text-rose-500" : "app-pill"}">${escapeHtml(tag)}</span>
                                </button>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 7: PET CARE PASS — SHOWS ALL PETS WITH SUMMARIES
// ============================================================================

function renderPetCarePassWidget(todayISO) {
    const petProfiles = getPetProfilesForDash();
    const petExtras = (state.extras || []).filter((e) =>
        e.moduleType === "pet_care"
        || e.recordType === "pet"
        || e.moduleType === "pet"
        || e.kind === "pet"
        || e.category === "pet"
    );

    const profileIds = new Set(petProfiles.map((p) => p.id));
    const standaloneExtras = petExtras.filter((e) => {
        if (e.moduleType === "pet_care") return petProfiles.length === 0 && !e.completed;
        return !e.profileId || !profileIds.has(e.profileId);
    });

    const formatPetType = (raw) => {
        const clean = String(raw || "").trim();
        return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
    };

    const allPets = [
        ...petProfiles.map((p) => {
            const age = p.dob ? calculateAgeInfo(p.dob)?.label : "";
            const linkedExtras = petExtras.filter((e) =>
                e.profileId === p.id || (e.moduleType === "pet_care" && e.profileId === "all")
            );
            const petTasks = (state.tasks || []).filter((t) => !t.completed && t.profileId === p.id);
            const petReminders = (state.reminders || []).filter((r) => !r.completed && r.profileId === p.id);
            const extraMedCount = linkedExtras.filter((e) => !e.completed && e.category === "Medication").length;
            const medsCount = (p.medications || []).length + extraMedCount;

            const extraWeightLogs = linkedExtras
                .filter((e) => e.category === "Vitals & Weight" && Number(e.weightVal) > 0)
                .sort((a, b) => (a.startDate || a.dueDate || "").localeCompare(b.startDate || b.dueDate || ""));
            const latestExtraWeight = extraWeightLogs.length > 0 ? extraWeightLogs[extraWeightLogs.length - 1] : null;
            const latestWeight = Array.isArray(p.weightHistory) && p.weightHistory.length > 0
                ? p.weightHistory[p.weightHistory.length - 1]
                : (latestExtraWeight ? { value: latestExtraWeight.weightVal, unit: latestExtraWeight.weightUnit || "lbs" } : null);

            const nextDated = [
                ...petTasks.filter((t) => t.date).map((t) => ({ title: t.title || t.text, date: t.date })),
                ...petReminders.filter((r) => r.date).map((r) => ({ title: r.title, date: r.date })),
                ...linkedExtras
                    .filter((e) => !e.completed && e.category !== "Daily Wellness" && e.category !== "Vitals & Weight" && (e.nextVetDate || e.dueDate || e.date))
                    .map((e) => ({
                        title: e.title || e.service || "Vet / Care",
                        date: e.nextVetDate || e.dueDate || e.date
                    }))
            ].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))[0] || null;

            const speciesLabel = formatPetType(p.petType || p.petSpecies || p.species);
            const subtitleParts = [speciesLabel, p.petBreed || p.breed, age].filter(Boolean);
            return {
                id: p.id,
                name: p.name || "Pet",
                avatar: p.avatar || "chibi-puppy",
                photoUrl: p.photoUrl || "",
                subtitle: subtitleParts.join(" • ") || p.notes || "Happy & cared for",
                openTasks: petTasks.length,
                medsCount,
                weightStr: latestWeight ? `${latestWeight.value} ${latestWeight.unit || "lbs"}` : "",
                nextEvent: nextDated
            };
        }),
        ...standaloneExtras.map((e) => {
            const nextDate = e.nextVetDate || e.nextGroomingDate || e.dueDate || e.date || "";
            return {
                id: e.id,
                name: e.name || e.petName || e.title || "Pet",
                avatar: e.avatar || "chibi-puppy",
                photoUrl: e.photoUrl || "",
                subtitle: [e.species, e.breed, e.category, e.notes].filter(Boolean).slice(0, 2).join(" • ") || "Pet care record",
                openTasks: 0,
                medsCount: e.meds || e.category === "Medication" ? 1 : 0,
                weightStr: e.weight ? String(e.weight) : (Number(e.weightVal) > 0 ? `${e.weightVal} ${e.weightUnit || "lbs"}` : ""),
                nextEvent: nextDate ? { title: e.nextVet || e.service || (e.moduleType === "pet_care" ? e.title : "Next Care"), date: nextDate } : null
            };
        })
    ];

    if (allPets.length === 0) return "";

    const pendingPetTasks = (state.tasks || [])
        .filter((t) => !t.completed && (t.category === "Pet" || (t.profileId && profileIds.has(t.profileId))))
        .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))
        .slice(0, 3);

    const toneGradients = [
        "linear-gradient(145deg, rgba(251,146,60,0.16), rgba(244,114,182,0.10))",
        "linear-gradient(145deg, rgba(56,189,248,0.16), rgba(16,185,129,0.10))",
        "linear-gradient(145deg, rgba(168,85,247,0.16), rgba(251,191,36,0.10))"
    ];

    return `
        <div class="space-y-3">
            <div class="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider muted-text px-0.5">
                <span>🐾 All Household Pets (${allPets.length})</span>
                <span>${pendingPetTasks.length} care task${pendingPetTasks.length === 1 ? "" : "s"}</span>
            </div>

            <div class="pet-pass-list space-y-2 max-h-60 overflow-y-auto custom-scroll pr-0.5">
                ${allPets.map((pet, idx) => {
                    const daysLeft = pet.nextEvent?.date ? getDaysFromToday(pet.nextEvent.date) : null;
                    const nextBadge = pet.nextEvent
                        ? (daysLeft !== null && daysLeft <= 0
                            ? `🩺 ${pet.nextEvent.title} (Due)`
                            : daysLeft !== null && daysLeft <= 14
                                ? `🩺 ${pet.nextEvent.title} (${daysLeft}d)`
                                : `📅 ${formatDateShort(pet.nextEvent.date)}`)
                        : "";
                    return `
                        <button
                            type="button"
                            data-dash-nav="pet-care"
                            class="pet-pass-row subtle-card w-full text-left p-3 flex items-center gap-3 cursor-pointer"
                            style="background: ${toneGradients[idx % toneGradients.length]};"
                        >
                            ${renderAnimatedAvatar(pet.avatar, { size: "sm", photoUrl: pet.photoUrl, name: pet.name, interactive: false })}
                            <div class="min-w-0 flex-1 space-y-1">
                                <div class="flex items-center justify-between gap-2">
                                    <p class="font-display text-sm font-extrabold truncate">${escapeHtml(pet.name)}</p>
                                    ${pet.weightStr ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full bg-white/55 dark:bg-black/25 flex-shrink-0">${escapeHtml(pet.weightStr)}</span>` : ""}
                                </div>
                                <p class="text-[10.5px] muted-text truncate">${escapeHtml(pet.subtitle)}</p>
                                <div class="flex flex-wrap items-center gap-1 text-[9.5px] font-extrabold">
                                    ${pet.openTasks > 0 ? `<span class="px-2 py-0.2 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">✓ ${pet.openTasks} task${pet.openTasks === 1 ? "" : "s"}</span>` : ""}
                                    ${pet.medsCount > 0 ? `<span class="px-2 py-0.2 rounded-full bg-teal-500/18 text-teal-700 dark:text-teal-300">💊 ${pet.medsCount} med${pet.medsCount === 1 ? "" : "s"}</span>` : ""}
                                    ${nextBadge ? `<span class="px-2 py-0.2 rounded-full app-pill truncate max-w-[165px]">${escapeHtml(nextBadge)}</span>` : ""}
                                    ${pet.openTasks === 0 && pet.medsCount === 0 && !nextBadge ? `<span class="px-2 py-0.2 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">✨ All set today</span>` : ""}
                                </div>
                            </div>
                        </button>
                    `;
                }).join("")}
            </div>

            ${pendingPetTasks.length > 0 ? `
                <div class="space-y-1.5 pt-1 border-t app-border">
                    ${pendingPetTasks.map((t) => {
                        const isDueToday = t.date === todayISO;
                        return `
                            <div class="subtle-card px-3 py-2 flex items-center gap-2 text-xs">
                                <input type="checkbox" class="app-checkbox dash-task-toggle !w-4 !h-4 flex-shrink-0" data-task-id="${escapeHtml(t.id)}">
                                <span class="font-bold truncate flex-1">${escapeHtml(t.title || t.text)}</span>
                                ${t.time ? `<span class="text-[10px] muted-text flex-shrink-0">${escapeHtml(formatTime12h(t.time))}</span>` : (isDueToday ? `<span class="text-[10px] font-bold text-amber-500">Today</span>` : "")}
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 8: LIVE ROTATING 2 MEMORIES + 2 PINNED NOTES SCRAPBOOK
// ============================================================================

const VALID_DASH_NOTE_COLORS = new Set(["pink", "teal", "yellow", "lavender", "sky"]);

function resolveDashTimelineArtPath(mem) {
    const raw = String(mem?.artKind || mem?.category || "cozy").toLowerCase().trim();
    if (["wedding", "engagement", "dating", "anniversary"].includes(raw)) return "./assets/timeline/wedding.png";
    if (["home", "garden"].includes(raw)) return "./assets/timeline/garden.png";
    if (["pet", "pet_gotcha"].includes(raw)) return "./assets/timeline/pet.png";
    if (["goal", "work", "school", "graduation", "milestone", "achievement"].includes(raw)) return "./assets/timeline/milestone.png";
    if (["cozy", "beach", "birthday", "travel", "picnic"].includes(raw)) return `./assets/timeline/${raw}.png`;
    return "./assets/timeline/cozy.png";
}

export function renderScrapbookInnerMarkup({ animateSwap = false } = {}) {
    const { memories, notes } = getScrapbookPools();
    const shownMemories = pickRotatingPair(memories, dashStore.memoryRotateOffset);
    const shownNotes = pickRotatingPair(notes, dashStore.noteRotateOffset);
    const swapCls = animateSwap ? "scrapbook-swap-in" : "";

    if (shownMemories.length === 0 && shownNotes.length === 0) {
        return `<div class="subtle-card p-6 text-center text-xs muted-text">Capture family memories in Life Timeline or pin notes to see your Live Polaroid Scrapbook here.</div>`;
    }

    return `
        <div class="space-y-3 ${swapCls}">
            ${shownMemories.length > 0 ? `
                <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider muted-text px-0.5">
                        <span>📸 Life Memories (${memories.length})</span>
                        ${memories.length > 2 ? `<span>${(dashStore.memoryRotateOffset % memories.length) + 1}–${((dashStore.memoryRotateOffset + 1) % memories.length) + 1} / ${memories.length}</span>` : ""}
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${shownMemories.map((mem, idx) => {
                            const thumbUrl = mem.imageUrl || mem.photoUrl || "";
                            const dioramaSrc = thumbUrl ? "" : resolveDashTimelineArtPath(mem);
                            return `
                                <button type="button" data-dash-nav="notes" class="polaroid-memory-card ${idx === 0 ? "is-tilt-left" : "is-tilt-right"} text-left cursor-pointer">
                                    <div class="polaroid-photo-frame relative overflow-hidden">
                                        ${thumbUrl
                                            ? `<img src="${escapeHtml(thumbUrl)}" alt="" class="w-full h-full object-cover">`
                                            : `<div class="w-full h-full flex flex-col items-center justify-center gap-1" style="background: ${idx === 0
                                                ? "linear-gradient(135deg, rgba(244,114,182,0.28), rgba(139,92,246,0.26), rgba(56,189,248,0.22))"
                                                : "linear-gradient(135deg, rgba(251,191,36,0.28), rgba(244,114,182,0.24), rgba(16,185,129,0.20))"};">
                                                <span class="text-xl">${escapeHtml(mem.icon || (idx === 0 ? "✨" : "💛"))}</span>
                                                <span class="text-[9px] font-extrabold uppercase tracking-wider opacity-85">${escapeHtml(mem.category || "Memory")}</span>
                                               </div>
                                               <img src="${escapeHtml(dioramaSrc)}" alt="" class="absolute inset-0 w-full h-full object-cover" loading="lazy" onerror="this.remove()">`
                                        }
                                    </div>
                                    <p class="font-display text-[11.5px] font-extrabold truncate mt-1.5">${escapeHtml(mem.title || "Cozy Memory")}</p>
                                    <p class="text-[9.5px] muted-text truncate">${mem.date ? escapeHtml(formatDateShort(mem.date)) : "Life Timeline"}</p>
                                </button>
                            `;
                        }).join("")}
                        ${shownMemories.length === 1 ? `
                            <button type="button" data-dash-nav="notes" class="polaroid-memory-card is-tilt-right border-dashed text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer opacity-80 hover:opacity-100">
                                <span class="text-xl">➕</span>
                                <span class="text-[11px] font-extrabold">Add Memory</span>
                                <span class="text-[9.5px] muted-text">Capture a moment</span>
                            </button>
                        ` : ""}
                    </div>
                </div>
            ` : ""}

            ${shownNotes.length > 0 ? `
                <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider muted-text px-0.5">
                        <span>📌 Pinned &amp; Recent Notes (${notes.length})</span>
                        ${notes.length > 2 ? `<span>${(dashStore.noteRotateOffset % notes.length) + 1}–${((dashStore.noteRotateOffset + 1) % notes.length) + 1} / ${notes.length}</span>` : ""}
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${shownNotes.map((note, idx) => {
                            const fallbackColor = idx === 0 ? "lavender" : "pink";
                            const rawCol = String(note.color || "").trim();
                            const isStd = VALID_DASH_NOTE_COLORS.has(rawCol);
                            const colorCls = isStd ? `note-color-${rawCol}` : `note-color-${fallbackColor}`;
                            const customBorder = !isStd && /^#[0-9a-f]{6}$/i.test(rawCol) ? `border-left-color:${rawCol};` : "";
                            const checklistPreview = Array.isArray(note.checklist) && note.checklist.length > 0
                                ? note.checklist.slice(0, 2).map((c) => `${c.done ? "✓" : "○"} ${c.title}`).join(" • ")
                                : "";
                            return `
                                <button type="button" data-dash-nav="notes" class="polaroid-note-card note-card ${colorCls} ${idx === 0 ? "is-tilt-right" : "is-tilt-left"} text-left cursor-pointer" style="${customBorder}">
                                    <span class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text">${note.pinned ? "📌 Pinned" : "💌 Note"}</span>
                                    <p class="font-display text-xs font-extrabold mt-0.5 line-clamp-1">${escapeHtml(note.title || "Quick Note")}</p>
                                    <p class="text-[10.5px] secondary-text mt-1 line-clamp-2 leading-snug">${escapeHtml(checklistPreview || note.content || note.body || "")}</p>
                                </button>
                            `;
                        }).join("")}
                        ${shownNotes.length === 1 ? `
                            <button type="button" data-dash-nav="notes" class="polaroid-note-card note-card note-color-sky is-tilt-left border-dashed text-center flex flex-col items-center justify-center gap-1 cursor-pointer opacity-80 hover:opacity-100">
                                <span class="text-lg">💌</span>
                                <span class="text-[11px] font-extrabold">Add Note</span>
                            </button>
                        ` : ""}
                    </div>
                </div>
            ` : ""}
        </div>
    `;
}

function renderMemoriesPolaroidWidget() {
    const { memories, notes } = getScrapbookPools();
    const canRotate = memories.length > 2 || notes.length > 2;

    return `
        <div class="space-y-2.5" id="dash-scrapbook-root">
            <div class="flex items-center justify-between gap-2">
                <button
                    type="button"
                    id="dash-scrapbook-toggle-live"
                    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full subtle-card text-[10px] font-extrabold cursor-pointer"
                    title="${dashStore.scrapbookPaused ? "Resume live rotation" : "Pause live rotation"}"
                >
                    <span class="w-1.5 h-1.5 rounded-full ${dashStore.scrapbookPaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
                    <span>${dashStore.scrapbookPaused ? "Paused" : "Live"}</span>
                </button>
                ${canRotate ? `
                    <div class="flex items-center gap-1">
                        <button type="button" id="dash-scrapbook-prev" class="icon-btn w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center" title="Previous">‹</button>
                        <button type="button" id="dash-scrapbook-next" class="icon-btn w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center" title="Next">›</button>
                    </div>
                ` : `<span class="text-[10px] font-bold muted-text">2 Memories • 2 Notes</span>`}
            </div>

            <div id="dash-scrapbook-stage">
                ${renderScrapbookInnerMarkup({ animateSwap: false })}
            </div>
        </div>
    `;
}

// ============================================================================
// CORE DAILY BENTO WIDGETS
// ============================================================================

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
            ${alerts.map((a) => {
                const isVaca = a.targetView === "nestvaca";
                return `
                    <button
                        type="button"
                        data-dash-nav="${escapeHtml(a.targetView || "calendar")}"
                        data-dash-alert-id="${escapeHtml(a.id)}"
                        class="subtle-card gaze-target w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition-all cursor-pointer"
                    >
                        <span class="flex-shrink-0">
                            ${isVaca
                                ? `<span class="w-6 h-6 inline-flex items-center justify-center text-base leading-none">${escapeHtml(a.icon || "✈️")}</span>`
                                : renderKawaiiIcon(a.targetView || "bell", { size: "sm", animate: false })}
                        </span>
                        <div class="flex-1 min-w-0">
                            <p class="text-xs font-bold truncate">${escapeHtml(a.title)}</p>
                            <p class="text-[11px] ${a.severity === "urgent" ? "text-rose-500 font-semibold" : "muted-text"} truncate">${escapeHtml(a.message)}</p>
                        </div>
                    </button>
                `;
            }).join("")}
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

// ============================================================================
// DEDICATED FAMILY ACTIVITY HUB (COZY, LIVE CHIBI ROSTER + MOMENTUM + CHORES)
// ============================================================================

function renderFamilyWidget(todayISO) {
    const members = (state.profiles || []).filter((p) => p.relationship !== "pet" && !(p.lifeStages || []).includes("pet"));
    const displayProfiles = members.length > 0 ? members : (state.profiles || []);

    const todayFamilyTasks = (state.tasks || []).filter((t) => t.date === todayISO);
    const allChores = (state.homeItems || []).filter((h) => h.recordType === "chore");
    const openChores = allChores
        .filter((h) => !h.completed && (!h.dueDate || h.dueDate <= todayISO))
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const doneChores = allChores.filter((h) => h.completed).length;

    const totalPulse = todayFamilyTasks.length + allChores.length;
    const donePulse = todayFamilyTasks.filter((t) => t.completed).length + doneChores;
    const pulsePct = totalPulse > 0 ? Math.round((donePulse / totalPulse) * 100) : 100;

    const sharedEventsToday = todayFamilyTasks
        .filter((t) => !t.completed && (t.category === "Family" || t.profileId === "all" || isAppointmentTask(t)))
        .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"))
        .slice(0, 2);

    return `
        <div class="space-y-3.5">
            <div class="subtle-card p-3 space-y-1.5" style="background: linear-gradient(135deg, rgba(244,114,182,0.14), rgba(251,146,60,0.10), rgba(168,85,247,0.08));">
                <div class="flex items-center justify-between text-[11px] font-extrabold">
                    <span class="inline-flex items-center gap-1.5">
                        <span>🏡</span>
                        <span>Household Momentum</span>
                    </span>
                    <span class="text-pink-600 dark:text-pink-300">${pulsePct}% • ${donePulse}/${totalPulse}</span>
                </div>
                <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                    <div class="h-full rounded-full transition-all" style="width:${pulsePct}%; background: linear-gradient(90deg, #f472b6, #fb923c, #a855f7);"></div>
                </div>
            </div>

            <div class="flex flex-wrap gap-2">
                ${displayProfiles.length === 0
                    ? `<p class="text-xs muted-text">Add family members in People to see live family activity here.</p>`
                    : displayProfiles.map((p) => {
                        const pStage = resolveLifeStage(p);
                        const stageEmoji = pStage.tier === "baby" ? "🍼" : pStage.tier === "toddler" ? "🧸" : pStage.tier === "senior" ? "🌿" : "";
                        const openForMember = (state.tasks || []).filter((t) => !t.completed && t.date === todayISO && t.profileId === p.id).length
                            + allChores.filter((c) => !c.completed && c.assignedTo === p.id).length;
                        const isSelected = state.activeProfileId === p.id;
                        return `
                            <button type="button" data-dash-profile="${escapeHtml(p.id)}" class="subtle-card gaze-target pl-1.5 pr-2.5 py-1 rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${isSelected ? "ring-2 ring-pink-400" : ""}">
                                ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                <span class="text-xs font-bold">${escapeHtml(p.name)}${stageEmoji ? ` ${stageEmoji}` : ""}</span>
                                ${openForMember > 0 ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.2 rounded-full app-pill">${openForMember}</span>` : `<span class="text-[9.5px] text-emerald-500 font-bold">✓</span>`}
                            </button>
                        `;
                    }).join("")
                }
            </div>

            ${sharedEventsToday.length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">✨ Together Today</p>
                    <div class="space-y-1.5">
                        ${sharedEventsToday.map((ev) => `
                            <button type="button" data-dash-nav="my-day" class="subtle-card w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs hover:brightness-105 cursor-pointer">
                                <span class="font-bold truncate">${isAppointmentTask(ev) ? "🩺 " : "💛 "}${escapeHtml(ev.title || ev.text)}</span>
                                <span class="text-[10px] font-mono muted-text flex-shrink-0">${ev.time ? escapeHtml(formatTime12h(ev.time)) : "Today"}</span>
                            </button>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            <div class="space-y-1.5">
                <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider muted-text">
                    <span class="inline-flex items-center gap-1">
                        ${renderKawaiiIcon("household", { size: "xs", animate: false })}
                        <span>Shared Chores</span>
                    </span>
                    <span>${openChores.length} open</span>
                </div>
                ${openChores.length === 0 ? `
                    <p class="text-xs muted-text subtle-card p-3 text-center">✨ Every family chore is done for today!</p>
                ` : `
                    <div class="space-y-1.5">
                        ${openChores.slice(0, 3).map((c) => {
                            const assignee = getProfileById(c.assignedTo);
                            return `
                                <label class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer">
                                    <span class="flex items-center gap-2 min-w-0 flex-1">
                                        <input type="checkbox" class="app-checkbox dash-chore-toggle !w-4 !h-4 flex-shrink-0" data-chore-id="${escapeHtml(c.id)}">
                                        <span class="font-semibold truncate">${escapeHtml(c.title || c.name)}</span>
                                    </span>
                                    ${assignee ? `
                                        <span class="flex items-center gap-1 muted-text flex-shrink-0">
                                            ${renderAnimatedAvatar(assignee.avatar, { size: "xs", photoUrl: assignee.photoUrl || "", name: assignee.name, interactive: false })}
                                            <span class="text-[10.5px]">${escapeHtml(assignee.name)}</span>
                                        </span>
                                    ` : `<span class="text-[10.5px] muted-text">Anyone</span>`}
                                </label>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>
        </div>
    `;
}

// ============================================================================
// COVER-SYNCED CELEBRATIONS & SPECIAL MOMENTS SPOTLIGHT BENTO CARD
// ============================================================================

function renderEventsWidget() {
    const allCels = getAllCelebrations({ respectProfileFilter: true });
    const upcoming = allCels.filter((c) => c.daysLeft === null || c.daysLeft >= 0);

    if (upcoming.length === 0) {
        return `
            <div class="subtle-card p-5 text-center space-y-2.5">
                <div class="text-3xl">🎉</div>
                <p class="text-xs muted-text">Add anniversaries, birthdays, or special family traditions to unlock live countdowns, Cover Studio, Secret Vaults &amp; PNG Keepsake Cards.</p>
                <button type="button" id="dash-add-celebration-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-extrabold">+ Add Celebration</button>
            </div>
        `;
    }

    const labelCatalog = getCelebrationLabelsCatalog();
    const spotlight = upcoming[0];
    const nextList = upcoming.slice(1, 4);
    const spotCat = getCelebrationCategoryMeta(spotlight.type);
    const spotCover = spotlight.cover || resolveCelebrationCoverVisual(spotlight);
    const spotLabels = (spotlight.labels || [])
        .map((lid) => labelCatalog.find((x) => x.id === lid))
        .filter(Boolean);
    const prepTotal = (spotlight.prepChecklist || []).length;
    const prepDone = (spotlight.prepChecklist || []).filter((x) => x.done).length;
    const prepPct = prepTotal > 0 ? Math.round((prepDone / prepTotal) * 100) : 0;

    return `
        <div class="space-y-2.5">
            <!-- Next Big Moment Cover-Synced Spotlight Banner -->
            <div class="rounded-2xl overflow-hidden text-white shadow-sm relative ${spotCover.patternCls}" style="background:${escapeHtml(spotCover.css)};">
                <div class="p-3.5 space-y-2.5 relative z-10">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                            ${spotlight.honorees.length > 0 ? `
                                <div class="flex -space-x-1.5 flex-shrink-0">
                                    ${spotlight.honorees.slice(0, 2).map((p) => renderAnimatedAvatar(p.avatar, { size: "sm", photoUrl: p.photoUrl || "", name: p.name, interactive: false })).join("")}
                                </div>
                            ` : `<span class="text-2xl flex-shrink-0">${spotCat.icon}</span>`}
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-1">
                                    <span class="text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.2 rounded-full bg-black/25 inline-block">${escapeHtml(spotlight.milestone.badge)}</span>
                                    ${spotLabels.slice(0, 1).map((lb) => `<span class="text-[9px] font-extrabold px-2 py-0.2 rounded-full" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                </div>
                                <p class="font-display font-extrabold text-sm truncate mt-0.5">${escapeHtml(spotlight.title)}</p>
                                <p class="text-[10.5px] opacity-90 truncate">📅 ${escapeHtml(formatDateShort(spotlight.effectiveDate))}${prepTotal > 0 ? ` • ☑️ ${prepDone}/${prepTotal}` : ""}</p>
                            </div>
                        </div>
                        <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full flex-shrink-0 ${spotlight.isToday ? "bg-white text-slate-900" : "bg-black/25"}">
                            ${spotlight.isToday ? "🎉 TODAY!" : spotlight.daysLeft === 1 ? "Tomorrow!" : `${spotlight.daysLeft}d`}
                        </span>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/25">
                        <div class="flex items-center gap-1.5">
                            <button type="button" data-dash-cel-celebrate="${escapeHtml(spotlight.celebrationKey)}" class="px-2.5 py-1 rounded-full bg-white text-slate-900 text-[10.5px] font-extrabold shadow-xs cursor-pointer">🎉 Celebrate</button>
                            <button type="button" data-dash-cel-open="${escapeHtml(spotlight.celebrationKey)}" class="px-2.5 py-1 rounded-full bg-black/25 hover:bg-black/35 text-white text-[10.5px] font-bold cursor-pointer">✨ Studio</button>
                        </div>
                        <button type="button" id="dash-add-celebration-btn" class="px-2.5 py-1 rounded-full bg-black/20 hover:bg-black/30 text-white text-[10.5px] font-bold cursor-pointer">+ New</button>
                    </div>
                </div>

                ${prepTotal > 0 ? `
                    <div class="wk-card-micro-bar relative z-10" title="Prep checklist: ${prepPct}%">
                        <div class="wk-card-micro-fill ${prepPct >= 100 ? "is-complete" : ""}" style="width:${prepPct}%;"></div>
                    </div>
                ` : ""}
            </div>

            ${nextList.length > 0 ? `
                <div class="space-y-1.5">
                    ${nextList.map((cel) => {
                        const cat = getCelebrationCategoryMeta(cel.type);
                        const cCover = cel.cover || resolveCelebrationCoverVisual(cel);
                        return `
                            <button
                                type="button"
                                data-dash-cel-open="${escapeHtml(cel.celebrationKey)}"
                                class="subtle-card w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:brightness-105 transition-all cursor-pointer"
                                style="border-left: 3.5px solid ${escapeHtml(cCover.accent)};"
                            >
                                <div class="flex items-center gap-2 min-w-0">
                                    ${cel.honorees.length > 0
                                        ? renderAnimatedAvatar(cel.honorees[0].avatar, { size: "xs", photoUrl: cel.honorees[0].photoUrl || "", name: cel.honorees[0].name, interactive: false })
                                        : `<span class="text-base">${cat.icon}</span>`}
                                    <div class="min-w-0">
                                        <p class="text-xs font-bold truncate">${escapeHtml(cel.title)}</p>
                                        <p class="text-[10.5px] muted-text truncate">${escapeHtml(cel.milestone.badge)} • ${escapeHtml(formatDateShort(cel.effectiveDate))}</p>
                                    </div>
                                </div>
                                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill flex-shrink-0">
                                    ${cel.isToday ? "Today!" : `${cel.daysLeft}d`}
                                </span>
                            </button>
                        `;
                    }).join("")}
                </div>
            ` : ""}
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
