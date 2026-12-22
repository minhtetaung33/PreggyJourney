// ============================================================================
// NestKnot — Baby & Little Care Detail Views
// Exports: renderDateTimePickerRow, renderCareStudioTab,
//          renderExpertCareTimeline, renderBabyChartsTab,
//          mountBabyCharts, destroyBabyCharts
// ============================================================================

import {
    state,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatDateShort,
    formatTime12h,
    escapeHtml
} from "../../state.js";

import {
    renderKawaiiIcon,
    renderProductIcon
} from "../../avatars.js";

import {
    BREAST_MILK_STORAGE_OPTIONS,
    DIAPER_TYPES,
    DIAPER_TEXTURES,
    DIAPER_COLORS,
    POTTY_OUTCOMES,
    TOP_9_ALLERGENS,
    ozToMl,
    mlToOz,
    formatMilkVolume,
    getDailyMilkTargetOz,
    computeBabyFeedsNutrition,
    computeNextNapEstimate
} from "../../life-stage.js";

import { render3DNutritionPreviewBanner } from "../../visual-charts.js";

import {
    DAYS_ORDER,
    DAY_LABELS,
    WEEK_DAYS,
    babyStore,
    fmtMMSS,
    getNowHHMM,
    hhmmToMinutes,
    isoToHHMM,
    calcSleepHours,
    getLatestWakeHHMM,
    formatAgoLabel,
    getBreastMilkStashItems
} from "./baby-care.js";

// Active Chart.js instances so they cleanly destroy on re-render / view switch
const activeChartInstances = [];

// Charts & Insights visual mode ("iso" = 3D Isometric Studio | "classic" = Chart.js)
let chartsVisualMode = "iso";

export function destroyBabyCharts() {
    while (activeChartInstances.length > 0) {
        const ch = activeChartInstances.pop();
        try {
            if (ch && typeof ch.destroy === "function") ch.destroy();
        } catch (_) {
            // Ignore cleanup errors
        }
    }
}

export function renderDateTimePickerRow({
    dateId,
    timeId,
    dateVal,
    timeVal,
    dateName = "date",
    timeName = "time",
    dateLabel = "Date",
    timeLabel = "Time"
}) {
    return `
        <div class="grid grid-cols-12 gap-2 items-end">
            <div class="col-span-6 sm:col-span-5">
                <label class="block text-[10px] font-bold uppercase tracking-wider muted-text mb-0.5 pl-1">📅 ${escapeHtml(dateLabel)}</label>
                <input type="date" id="${escapeHtml(dateId)}" name="${escapeHtml(dateName)}" value="${escapeHtml(dateVal)}" class="bc-dt-input app-input w-full px-2.5 py-1.5 rounded-full text-xs font-bold">
            </div>
            <div class="col-span-4 sm:col-span-5">
                <label class="block text-[10px] font-bold uppercase tracking-wider muted-text mb-0.5 pl-1">⏰ ${escapeHtml(timeLabel)}</label>
                <input type="time" id="${escapeHtml(timeId)}" name="${escapeHtml(timeName)}" value="${escapeHtml(timeVal)}" class="bc-dt-input app-input w-full px-2.5 py-1.5 rounded-full text-xs font-bold">
            </div>
            <div class="col-span-2">
                <button type="button" data-bc-reset-now="${escapeHtml(dateId)}|${escapeHtml(timeId)}" class="btn-secondary w-full py-1.5 rounded-full text-[10.5px] font-extrabold" title="Reset to right now">Now</button>
            </div>
        </div>
    `;
}

// ============================================================================
// 4 ANIMATED 3D / ISOMETRIC HERO CHART CARDS (CARE STUDIO)
// ============================================================================

function renderMilkBottle3DCard({ milkStats, dailyMilkGoalOz, milkPct, lastFeed, dayKey }) {
    const uid = ++babyStore.chartUidSeq;
    const unit = babyStore.volumeUnit;
    const fillHeight = Math.round((Math.min(100, Math.max(6, milkPct)) / 100) * 56);
    const fillY = 88 - fillHeight;

    return `
        <article class="bc-3d-card bento-metric-orb p-4 flex items-center gap-3.5 h-full" style="--bc-i: 0; background: linear-gradient(145deg, rgba(244,114,182,0.16), rgba(251,191,36,0.12), transparent 82%);">
            <div class="w-16 h-20 flex-shrink-0 flex items-center justify-center relative">
                <svg viewBox="0 0 80 100" class="w-full h-full overflow-visible bc-bottle-float">
                    <defs>
                        <clipPath id="bcBtlClip_${uid}">
                            <rect x="18" y="30" width="44" height="60" rx="15"/>
                        </clipPath>
                        <linearGradient id="bcMilkGrad_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#fffbeb"/>
                            <stop offset="55%" stop-color="#fde68a"/>
                            <stop offset="100%" stop-color="#f59e0b"/>
                        </linearGradient>
                        <linearGradient id="bcCapGrad_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#f9a8d4"/>
                            <stop offset="100%" stop-color="#ec4899"/>
                        </linearGradient>
                    </defs>
                    <ellipse cx="40" cy="95" rx="22" ry="4.5" fill="rgba(15,23,42,0.14)"/>
                    <ellipse cx="40" cy="14" rx="7.5" ry="9" fill="#fde047" stroke="#ffffff" stroke-width="2"/>
                    <rect x="23" y="21" width="34" height="10" rx="5" fill="url(#bcCapGrad_${uid})" stroke="#ffffff" stroke-width="2"/>
                    <rect x="17" y="29" width="46" height="62" rx="16" fill="rgba(255,255,255,0.48)" stroke="rgba(255,255,255,0.92)" stroke-width="2.4"/>
                    <g clip-path="url(#bcBtlClip_${uid})">
                        <g class="bc-milk-wave-group">
                            <path d="M-20 ${fillY} Q-5 ${fillY - 4} 10 ${fillY} T40 ${fillY} T70 ${fillY} T100 ${fillY} L100 94 L-20 94 Z" fill="url(#bcMilkGrad_${uid})"/>
                            <path d="M-20 ${fillY + 2} Q-2 ${fillY + 5} 16 ${fillY + 2} T52 ${fillY + 2} T88 ${fillY + 2} T120 ${fillY + 2} L120 94 L-20 94 Z" fill="rgba(254,243,199,0.55)"/>
                        </g>
                        <circle class="bc-milk-bubble" cx="30" cy="82" r="2.2" fill="#ffffff" opacity="0.8"/>
                        <circle class="bc-milk-bubble" style="animation-delay:-1.1s;" cx="49" cy="85" r="1.8" fill="#ffffff" opacity="0.75"/>
                    </g>
                    <line x1="51" y1="44" x2="58" y2="44" stroke="rgba(236,72,153,0.55)" stroke-width="2" stroke-linecap="round"/>
                    <line x1="53" y1="56" x2="58" y2="56" stroke="rgba(236,72,153,0.55)" stroke-width="2" stroke-linecap="round"/>
                    <line x1="51" y1="68" x2="58" y2="68" stroke="rgba(236,72,153,0.55)" stroke-width="2" stroke-linecap="round"/>
                    <rect x="22" y="34" width="6" height="46" rx="3" fill="rgba(255,255,255,0.52)"/>
                    <g class="kw-eyes">
                        <circle cx="33" cy="61" r="2.6" fill="#1e1b4b"/>
                        <circle cx="47" cy="61" r="2.6" fill="#1e1b4b"/>
                        <circle cx="33.9" cy="60.1" r="0.9" fill="#ffffff"/>
                        <circle cx="47.9" cy="60.1" r="0.9" fill="#ffffff"/>
                    </g>
                    <path d="M37 65 Q40 68.5 43 65" fill="none" stroke="#1e1b4b" stroke-width="1.9" stroke-linecap="round"/>
                </svg>
            </div>
            <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🍼 Milk (${DAY_LABELS[dayKey]})</span>
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-600 dark:text-pink-300">${milkPct}%</span>
                </div>
                <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate">
                    ${escapeHtml(formatMilkVolume(milkStats.totalOz, unit))}
                    <span class="text-[11px] font-semibold muted-text">/ ${escapeHtml(formatMilkVolume(dailyMilkGoalOz, unit))}</span>
                </p>
                <p class="text-[10.5px] muted-text truncate">
                    ${lastFeed ? `Last: ${escapeHtml(lastFeed.timeLabel || formatAgoLabel(lastFeed.loggedAt))} • ${milkStats.feedCount} feed${milkStats.feedCount === 1 ? "" : "s"}` : "Ready for first feed"}
                </p>
            </div>
        </article>
    `;
}

function renderIsometricStash3DCard({ fridgeOz, freezerOz, stashCount }) {
    const uid = ++babyStore.chartUidSeq;
    const unit = babyStore.volumeUnit;
    const totalOz = Math.round((fridgeOz + freezerOz) * 10) / 10;
    const maxVal = Math.max(12, fridgeOz, freezerOz);
    const hFridge = fridgeOz > 0 ? Math.max(14, Math.round((fridgeOz / maxVal) * 44)) : 6;
    const hFreezer = freezerOz > 0 ? Math.max(14, Math.round((freezerOz / maxVal) * 44)) : 6;

    const makeIsoTower = (cx, baseY, h, topCol, leftCol, rightCol) => {
        const w = 13;
        const d = 7;
        const topY = baseY - h;
        return `
            <g class="bc-iso-bar">
                <polygon points="${cx},${topY - d} ${cx + w},${topY} ${cx},${topY + d} ${cx - w},${topY}" fill="${topCol}" stroke="rgba(255,255,255,0.8)" stroke-width="1"/>
                <polygon points="${cx - w},${topY} ${cx},${topY + d} ${cx},${baseY + d} ${cx - w},${baseY}" fill="${leftCol}"/>
                <polygon points="${cx + w},${topY} ${cx},${topY + d} ${cx},${baseY + d} ${cx + w},${baseY}" fill="${rightCol}"/>
            </g>
        `;
    };

    return `
        <article class="bc-3d-card bento-metric-orb p-4 flex items-center gap-3.5 h-full" style="--bc-i: 1; background: linear-gradient(145deg, rgba(251,191,36,0.18), rgba(99,102,241,0.10), transparent 82%);">
            <div class="w-16 h-20 flex-shrink-0 flex items-center justify-center relative">
                <svg viewBox="0 0 84 94" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="bcIsoBase_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="rgba(255,255,255,0.68)"/>
                            <stop offset="100%" stop-color="rgba(251,191,36,0.28)"/>
                        </linearGradient>
                    </defs>
                    <polygon points="42,56 78,73 42,88 6,73" fill="url(#bcIsoBase_${uid})" stroke="rgba(255,255,255,0.75)" stroke-width="1.4"/>
                    ${makeIsoTower(28, 70, hFridge, "#fef08a", "#fbbf24", "#d97706")}
                    ${makeIsoTower(56, 70, hFreezer, "#bae6fd", "#60a5fa", "#4f46e5")}
                    <path class="kw-star" d="M42 12 L44 6 L46 12 L52 14 L46 16 L44 22 L42 16 L36 14 Z" fill="#fef08a"/>
                    <circle class="kw-star" style="animation-delay:-1s;" cx="14" cy="30" r="2.2" fill="#f472b6"/>
                </svg>
            </div>
            <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">✨ Liquid Gold</span>
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">${stashCount} bag${stashCount === 1 ? "" : "s"}</span>
                </div>
                <p class="font-display text-lg sm:text-xl font-extrabold leading-tight text-amber-600 dark:text-amber-300 truncate">
                    ${escapeHtml(formatMilkVolume(totalOz, unit))}
                </p>
                <div class="flex flex-wrap gap-1 text-[10px] font-bold">
                    <span class="px-1.5 py-0.2 rounded-full subtle-card">❄️ ${escapeHtml(formatMilkVolume(fridgeOz, unit))}</span>
                    <span class="px-1.5 py-0.2 rounded-full subtle-card">🧊 ${escapeHtml(formatMilkVolume(freezerOz, unit))}</span>
                </div>
            </div>
        </article>
    `;
}

function renderDiaper3DCard({ wetCount, dirtyCount, dryCount, lastDiaper, dayKey }) {
    const uid = ++babyStore.chartUidSeq;
    const wetGoal = 6;
    const wetPct = Math.min(100, Math.round((wetCount / wetGoal) * 100));
    const fillH = Math.round((Math.max(10, wetPct) / 100) * 68);
    const fillY = 86 - fillH;
    const total = Math.max(1, wetCount + dirtyCount + dryCount);
    const wBar = Math.round((wetCount / total) * 100);
    const dBar = Math.round((dirtyCount / total) * 100);

    return `
        <article class="bc-3d-card bento-metric-orb p-4 flex items-center gap-3.5 h-full" style="--bc-i: 2; background: linear-gradient(145deg, rgba(56,189,248,0.16), rgba(16,185,129,0.10), transparent 82%);">
            <div class="w-16 h-20 flex-shrink-0 flex items-center justify-center relative">
                <svg viewBox="0 0 80 96" class="w-full h-full overflow-visible bc-bottle-float" style="animation-delay:-0.9s;">
                    <defs>
                        <clipPath id="bcDropClip_${uid}">
                            <path d="M40 10 C40 10 14 44 14 62 C14 78 25 87 40 87 C55 87 66 78 66 62 C66 44 40 10 40 10 Z"/>
                        </clipPath>
                        <linearGradient id="bcDropFill_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#7dd3fc"/>
                            <stop offset="60%" stop-color="#38bdf8"/>
                            <stop offset="100%" stop-color="#0284c7"/>
                        </linearGradient>
                    </defs>
                    <ellipse cx="40" cy="92" rx="20" ry="4" fill="rgba(15,23,42,0.14)"/>
                    <path d="M40 10 C40 10 14 44 14 62 C14 78 25 87 40 87 C55 87 66 78 66 62 C66 44 40 10 40 10 Z" fill="rgba(224,242,254,0.55)" stroke="#ffffff" stroke-width="2.5"/>
                    <g clip-path="url(#bcDropClip_${uid})">
                        <g class="bc-milk-wave-group">
                            <path d="M-20 ${fillY} Q-4 ${fillY - 4} 12 ${fillY} T44 ${fillY} T76 ${fillY} T108 ${fillY} L108 92 L-20 92 Z" fill="url(#bcDropFill_${uid})"/>
                        </g>
                    </g>
                    <ellipse cx="27" cy="52" rx="4" ry="9" fill="rgba(255,255,255,0.55)" transform="rotate(16 27 52)"/>
                    <g class="kw-eyes">
                        <circle cx="33" cy="61" r="2.7" fill="#0f172a"/>
                        <circle cx="47" cy="61" r="2.7" fill="#0f172a"/>
                        <circle cx="34" cy="60" r="0.9" fill="#ffffff"/>
                        <circle cx="48" cy="60" r="0.9" fill="#ffffff"/>
                    </g>
                    <path d="M37 66 Q40 69.5 43 66" fill="none" stroke="#0f172a" stroke-width="1.9" stroke-linecap="round"/>
                </svg>
            </div>
            <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🧷 Diapers (${DAY_LABELS[dayKey]})</span>
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${wetCount >= 6 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-sky-500/18 text-sky-600 dark:text-sky-300"}">${wetCount >= 6 ? "Hydrated ✓" : `${wetCount}/6 wet`}</span>
                </div>
                <p class="font-display text-lg sm:text-xl font-extrabold leading-tight">
                    <span class="text-sky-500">💧 ${wetCount}</span>
                    <span class="text-amber-500 ml-1.5">💩 ${dirtyCount}</span>
                </p>
                <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden flex">
                    <div class="h-full bg-sky-400 transition-all duration-500" style="width:${wBar}%;"></div>
                    <div class="h-full bg-amber-400 transition-all duration-500" style="width:${dBar}%;"></div>
                </div>
                <p class="text-[10px] muted-text truncate">${lastDiaper ? `Last: ${escapeHtml(lastDiaper.timeLabel || formatAgoLabel(lastDiaper.loggedAt))}` : "Tap below to log"}</p>
            </div>
        </article>
    `;
}

function renderSweetSpotOrbitCard({ totalSleepHrs, napCount, napTotalMins, napEstimate, sleepGoal }) {
    const uid = ++babyStore.chartUidSeq;
    const prog = napEstimate.awakeMins !== null && napEstimate.windowMins > 0
        ? Math.min(1, Math.max(0.05, napEstimate.awakeMins / napEstimate.windowMins))
        : 0.35;
    const angleRad = Math.PI * (1 - prog);
    const orbX = (45 + 31 * Math.cos(angleRad)).toFixed(1);
    const orbY = (60 - 31 * Math.sin(angleRad)).toFixed(1);
    const isSweetSpot = napEstimate.minsUntil !== undefined && napEstimate.minsUntil <= 20;

    return `
        <article class="bc-3d-card bento-metric-orb p-4 flex items-center gap-3.5 h-full" style="--bc-i: 3; background: linear-gradient(145deg, rgba(139,92,246,0.16), rgba(56,189,248,0.10), transparent 82%);">
            <div class="w-20 h-20 flex-shrink-0 flex items-center justify-center relative">
                <svg viewBox="0 0 90 76" class="w-full h-full overflow-visible">
                    <defs>
                        <linearGradient id="bcArcGrad_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stop-color="#38bdf8"/>
                            <stop offset="65%" stop-color="#a855f7"/>
                            <stop offset="100%" stop-color="#f472b6"/>
                        </linearGradient>
                    </defs>
                    <path d="M14 60 A31 31 0 0 1 76 60" fill="none" stroke="var(--border-color)" stroke-width="7" stroke-linecap="round"/>
                    <path d="M14 60 A31 31 0 0 1 76 60" fill="none" stroke="url(#bcArcGrad_${uid})" stroke-width="7" stroke-linecap="round" stroke-dasharray="98" stroke-dashoffset="${Math.round(98 * (1 - prog))}" class="transition-all duration-700"/>
                    <circle cx="75" cy="57" r="5" fill="#fde047" opacity="0.45" class="${isSweetSpot ? "bc-sweetspot-pulse" : ""}"/>
                    <path class="kw-star" d="M74 44 L75.8 39 L77.6 44 L82.5 45.8 L77.6 47.6 L75.8 52.5 L74 47.6 L69 45.8 Z" fill="#fef08a"/>
                    <g transform="translate(${orbX}, ${orbY})">
                        <circle r="8.5" fill="${isSweetSpot ? "#f472b6" : "#fde047"}" stroke="#ffffff" stroke-width="2.2" class="bc-orbit-orb"/>
                        <circle cx="-2.4" cy="-0.5" r="1.2" fill="#1e1b4b"/>
                        <circle cx="2.4" cy="-0.5" r="1.2" fill="#1e1b4b"/>
                        <path d="M-2 2.4 Q0 4.2 2 2.4" fill="none" stroke="#1e1b4b" stroke-width="1.2" stroke-linecap="round"/>
                    </g>
                    <text x="45" y="59" text-anchor="middle" font-size="13" font-weight="900" fill="currentColor" font-family="Plus Jakarta Sans, sans-serif">${totalSleepHrs > 0 ? `${totalSleepHrs}h` : `${napTotalMins}m`}</text>
                    <text x="45" y="70" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" opacity="0.65">of ${sleepGoal.min}–${sleepGoal.max}h</text>
                </svg>
            </div>
            <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-1">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🌙 SweetSpot</span>
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${isSweetSpot ? "bg-pink-500/22 text-pink-600 dark:text-pink-300" : "bg-violet-500/18 text-violet-600 dark:text-violet-300"}">${napCount} nap${napCount === 1 ? "" : "s"}</span>
                </div>
                <p class="font-display text-sm sm:text-base font-extrabold leading-snug truncate">${escapeHtml(napEstimate.statusLabel)}</p>
                <p class="text-[10.5px] muted-text truncate">
                    ${napEstimate.nextNapHHMM ? `Target ~${escapeHtml(formatTime12h(napEstimate.nextNapHHMM))}` : "Log wake time for target"}
                </p>
            </div>
        </article>
    `;
}

// ============================================================================
// TAB 1: CARE STUDIO (HERO CARDS + NUTRITION + FEED/DIAPER/SLEEP/ALLERGENS)
// ============================================================================

export function renderCareStudioTab(ctx) {
    const {
        profile,
        trackerFlags,
        stage,
        logData,
        dayKey,
        selectedDateISO,
        sleepPair,
        nightSleepHrs,
        dayFeeds,
        dayDiapers,
        dayNaps,
        dayPotty,
        nutritionStats,
        napLive,
        canEdit
    } = ctx;

    const unit = babyStore.volumeUnit;
    const nowHHMM = getNowHHMM();
    const activeDayMeta = WEEK_DAYS.find((d) => d.key === dayKey) || WEEK_DAYS[0];
    const { milkStats, statusMap, plannedCount, eatenCount, diaryEntries, supps } = nutritionStats;

    const napTotalMins = dayNaps.reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const totalSleepHrs = Math.round((nightSleepHrs + napTotalMins / 60) * 10) / 10;
    const latestNapEnd = getLatestWakeHHMM(dayNaps, "");
    const effectiveLastWake = (logData.lastWakeTime || {})[dayKey] || latestNapEnd || sleepPair.wake || "";
    const napEstimate = computeNextNapEstimate(effectiveLastWake, profile);

    const dailyMilkGoalOz = getDailyMilkTargetOz(profile);
    const milkPct = Math.min(100, Math.round((milkStats.totalOz / Math.max(1, dailyMilkGoalOz)) * 100));

    const pumpedToday = dayFeeds.filter((f) => f.feedType === "pumping");
    const pumpedTodayOz = Math.round(pumpedToday.reduce((s, f) => s + (Number(f.volumeOz) || 0), 0) * 10) / 10;

    const nonPumpFeeds = dayFeeds
        .filter((f) => f.feedType !== "pumping")
        .sort((a, b) => (hhmmToMinutes(a.timeHHMM || isoToHHMM(a.loggedAt)) ?? 0) - (hhmmToMinutes(b.timeHHMM || isoToHHMM(b.loggedAt)) ?? 0));
    const lastFeed = nonPumpFeeds.length > 0 ? nonPumpFeeds[nonPumpFeeds.length - 1] : null;
    const lastNursing = nonPumpFeeds.slice().reverse().find((f) => f.feedType === "nursing");
    const lastDiaper = dayDiapers.length > 0 ? dayDiapers[dayDiapers.length - 1] : null;
    const wetCount = dayDiapers.filter((d) => d.type === "wet" || d.type === "both").length;
    const dirtyCount = dayDiapers.filter((d) => d.type === "dirty" || d.type === "both").length;
    const dryCount = dayDiapers.filter((d) => d.type === "dry").length;

    const stashItems = getBreastMilkStashItems().filter((it) => !it._exp.isExpired);
    const fridgeOz = Math.round(stashItems.filter((x) => x.storage !== "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const freezerOz = Math.round(stashItems.filter((x) => x.storage === "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const eligibleCombineCount = stashItems.filter((x) => x.milkState !== "thawed" && x.storage !== "Freezer").length;

    const allergenWatch = profile.allergenWatch || {};
    const safeAllergens = TOP_9_ALLERGENS.filter((a) => allergenWatch[a.id] === "safe").length;
    const pottyWins = dayPotty.filter((p) => ["pee", "poop", "both"].includes(p.outcome)).length;

    const quickVols = unit === "mL" ? [60, 90, 120, 150, 180, 240] : [2, 3, 4, 5, 6, 8];
    const bottleAltText = unit === "mL" ? `${babyStore.bottleOzDraft} oz` : `${ozToMl(babyStore.bottleOzDraft)} mL`;
    const pumpAltText = unit === "mL" ? `${babyStore.pumpOzDraft} oz` : `${ozToMl(babyStore.pumpOzDraft)} mL`;
    const totalBitesCount = eatenCount + diaryEntries.length + milkStats.feedCount;
    const growthPct = Math.min(100, Math.round((totalBitesCount / 5) * 100));

    const nutritionExtraChips = `
        <span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card text-pink-600 dark:text-pink-300">🍼 ${escapeHtml(formatMilkVolume(milkStats.totalOz, unit))}</span>
        <span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">🍽️ ${eatenCount}/${plannedCount}</span>
        <span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">🥣 ${diaryEntries.length}</span>
        ${supps.length > 0 ? `<span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">💊 ${supps.length}</span>` : ""}
    `;

    const hasRow1Left = trackerFlags.babyFeeding;
    const hasRow1Right = trackerFlags.babyDiapers || trackerFlags.toddlerPotty;
    const hasRow2Left = trackerFlags.babySleep;
    const hasRow2Right = trackerFlags.allergenWatch;

    const napStartedFmt = napLive.startedAtIso ? formatTime12h(isoToHHMM(napLive.startedAtIso)) : "";

    return `
        <div class="space-y-6">
            <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">
                ${renderMilkBottle3DCard({ milkStats, dailyMilkGoalOz, milkPct, lastFeed, dayKey })}
                ${renderIsometricStash3DCard({ fridgeOz, freezerOz, stashCount: stashItems.length })}
                ${renderDiaper3DCard({ wetCount, dirtyCount, dryCount, lastDiaper, dayKey })}
                ${renderSweetSpotOrbitCard({ totalSleepHrs, napCount: dayNaps.length, napTotalMins, napEstimate, sleepGoal: stage.sleepGoal })}
            </section>

            ${render3DNutritionPreviewBanner({
                profile,
                title: "Little Menu & Milk Nutrition Preview",
                dayFull: activeDayMeta.full,
                stageBadge: stage.badge,
                stagePillClass: stage.pillClass,
                subtitle: `Previewing ${escapeHtml(profile.name)}'s milk, Little Menu &amp; solids for ${escapeHtml(activeDayMeta.full)} — tap <strong>Health →</strong> for full breakdown &amp; drops.`,
                weekDays: WEEK_DAYS,
                selectedDayKey: dayKey,
                dayBtnAttr: "data-bc-day",
                healthBtnId: "bc-open-health-nutr-btn",
                healthBtnLabel: "Health →",
                showCountToggle: false,
                isUnder18: true,
                primaryLabel: "🌈 Growth & Milk Fuel",
                primaryValueHtml: `${totalBitesCount} logged <span class="text-[11px] font-semibold muted-text">(${growthPct}%)</span>`,
                primaryPct: growthPct,
                statusMap,
                extraChipsHtml: nutritionExtraChips
            })}

            ${(hasRow1Left || hasRow1Right) ? `
                <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    ${hasRow1Left ? `
                        <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 h-full ${hasRow1Right ? "xl:col-span-7" : "xl:col-span-12"}">
                            <div class="space-y-4">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex items-center gap-2.5">
                                        ${renderProductIcon("baby", { size: "md" })}
                                        <div>
                                            <h2 class="font-display font-bold text-lg">Smart Feeding &amp; Pumping Studio</h2>
                                            <p class="text-[11px] muted-text">Live logging or manual Date &amp; Time — organizes cleanly into your Timeline &amp; Food Inventory</p>
                                        </div>
                                    </div>
                                    <div class="w-full sm:w-44 space-y-1">
                                        <div class="flex justify-between text-[10.5px] font-bold">
                                            <span class="muted-text">Daily Milk Goal</span>
                                            <span class="text-pink-500">${milkPct}%</span>
                                        </div>
                                        <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full transition-all duration-500" style="width:${milkPct}%; background: linear-gradient(90deg, #f472b6, #fbbf24);"></div>
                                        </div>
                                    </div>
                                </div>

                                <div class="subtab-bar w-full justify-between">
                                    <button type="button" data-feed-mode="bottle" class="subtab-btn flex-1 text-center ${babyStore.activeFeedTab === "bottle" ? "active font-bold" : ""}">🍼 Bottle</button>
                                    <button type="button" data-feed-mode="nursing" class="subtab-btn flex-1 text-center ${babyStore.activeFeedTab === "nursing" ? "active font-bold" : ""}">🤱 Nursing</button>
                                    <button type="button" data-feed-mode="pumping" class="subtab-btn flex-1 text-center ${babyStore.activeFeedTab === "pumping" ? "active font-bold" : ""}">✨ Pumping</button>
                                    <button type="button" data-feed-mode="solids" class="subtab-btn flex-1 text-center ${babyStore.activeFeedTab === "solids" ? "active font-bold" : ""}">🥣 Solids</button>
                                </div>

                                ${babyStore.activeFeedTab === "bottle" ? `
                                    <div class="space-y-3.5">
                                        <div class="flex flex-wrap items-center justify-between gap-2">
                                            <div class="flex flex-wrap gap-1.5">
                                                ${["Breast Milk", "Formula", "Whole Milk", "Mixed"].map((kind) => `
                                                    <button type="button" data-bottle-kind="${kind}" class="duration-chip-btn ${babyStore.bottleMilkKind === kind ? "active" : ""}">${kind}</button>
                                                `).join("")}
                                            </div>
                                            ${stashItems.length > 0 && canEdit ? `
                                                <button type="button" id="bc-use-stash-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-extrabold border-amber-400/60">
                                                    ✨ Use from Stash (${stashItems.length})
                                                </button>
                                            ` : ""}
                                        </div>

                                        <div class="subtle-card p-4 space-y-3">
                                            <div class="flex items-center justify-between gap-2">
                                                <span class="text-xs font-bold muted-text">Select or Type Manual Volume (${unit})</span>
                                                <div class="text-right">
                                                    <span id="bc-bottle-vol-label" class="font-display text-2xl font-extrabold text-pink-500">${escapeHtml(formatMilkVolume(babyStore.bottleOzDraft, unit))}</span>
                                                    <span id="bc-bottle-alt-label" class="block text-[10px] font-bold muted-text">≈ ${escapeHtml(bottleAltText)}</span>
                                                </div>
                                            </div>
                                            <div class="flex flex-wrap gap-1.5">
                                                ${quickVols.map((v) => {
                                                    const vOz = unit === "mL" ? mlToOz(v) : v;
                                                    const isAct = Math.abs(babyStore.bottleOzDraft - vOz) < 0.15;
                                                    return `<button type="button" data-bottle-quick="${v}" class="duration-chip-btn ${isAct ? "active" : ""}">${v} ${unit}</button>`;
                                                }).join("")}
                                            </div>
                                            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 items-center">
                                                <div class="sm:col-span-6 flex items-center gap-1.5">
                                                    <button type="button" id="bc-bottle-step-minus" class="btn-secondary w-9 h-9 rounded-full font-extrabold flex-shrink-0" title="Decrease">−</button>
                                                    <input type="number" step="${unit === "mL" ? "5" : "0.25"}" min="0.25" inputmode="decimal" id="bc-bottle-custom-inp" value="${unit === "mL" ? ozToMl(babyStore.bottleOzDraft) : babyStore.bottleOzDraft}" class="app-input flex-1 min-w-0 px-3 py-2 rounded-full text-sm font-extrabold text-center" placeholder="Manual ${unit}">
                                                    <button type="button" id="bc-bottle-step-plus" class="btn-secondary w-9 h-9 rounded-full font-extrabold flex-shrink-0" title="Increase">+</button>
                                                </div>
                                                <input type="text" id="bc-bottle-notes-inp" class="app-input sm:col-span-6 px-3.5 py-2 rounded-full text-xs" placeholder="Optional note (e.g., warmed, finished happy)">
                                            </div>
                                            ${renderDateTimePickerRow({
                                                dateId: "bc-bottle-date-inp",
                                                timeId: "bc-bottle-time-inp",
                                                dateVal: selectedDateISO,
                                                timeVal: nowHHMM
                                            })}
                                            ${canEdit ? `<button type="button" id="bc-log-bottle-btn" class="btn-primary w-full py-2.5 rounded-full text-sm font-bold">🍼 Log Bottle Feed</button>` : ""}
                                        </div>
                                    </div>
                                ` : babyStore.activeFeedTab === "nursing" ? `
                                    <div class="space-y-3.5">
                                        ${lastNursing ? `
                                            <div class="subtle-card px-3.5 py-2 text-xs font-bold flex items-center justify-between">
                                                <span>🤱 Last side: <strong>${escapeHtml(lastNursing.side || "Left")}</strong> (${lastNursing.durationMins}m • ${escapeHtml(lastNursing.timeLabel || formatAgoLabel(lastNursing.loggedAt))})</span>
                                                <span class="text-pink-500">Try ${lastNursing.side === "Left" ? "Right" : "Left"} next ✨</span>
                                            </div>
                                        ` : ""}

                                        <div class="grid grid-cols-2 gap-3">
                                            <button type="button" id="bc-nurse-left-btn" class="nursing-orb-btn ${babyStore.nursingRunning && babyStore.nursingActiveSide === "Left" ? "is-live" : ""}">
                                                <span class="text-xs font-extrabold uppercase tracking-wider">Left Side</span>
                                                <span id="bc-nurse-left-time" class="font-mono text-2xl font-extrabold mt-1">${fmtMMSS(babyStore.nursingLeftSec)}</span>
                                                <span class="text-[11px] font-bold mt-1">${babyStore.nursingRunning && babyStore.nursingActiveSide === "Left" ? "⏸ Pause Left" : "▶ Start Left"}</span>
                                            </button>
                                            <button type="button" id="bc-nurse-right-btn" class="nursing-orb-btn ${babyStore.nursingRunning && babyStore.nursingActiveSide === "Right" ? "is-live" : ""}">
                                                <span class="text-xs font-extrabold uppercase tracking-wider">Right Side</span>
                                                <span id="bc-nurse-right-time" class="font-mono text-2xl font-extrabold mt-1">${fmtMMSS(babyStore.nursingRightSec)}</span>
                                                <span class="text-[11px] font-bold mt-1">${babyStore.nursingRunning && babyStore.nursingActiveSide === "Right" ? "⏸ Pause Right" : "▶ Start Right"}</span>
                                            </button>
                                        </div>

                                        <div class="subtle-card p-3.5 space-y-2.5">
                                            ${renderDateTimePickerRow({
                                                dateId: "bc-nurse-date-inp",
                                                timeId: "bc-nurse-time-inp",
                                                dateVal: selectedDateISO,
                                                timeVal: nowHHMM
                                            })}

                                            <div class="flex flex-wrap gap-2">
                                                <button type="button" id="bc-nurse-save-btn" class="btn-primary flex-1 py-2.5 rounded-full text-xs font-bold" ${(babyStore.nursingLeftSec + babyStore.nursingRightSec) > 0 && canEdit ? "" : "disabled"}>
                                                    ✓ Save Live Nursing (${fmtMMSS(babyStore.nursingLeftSec + babyStore.nursingRightSec)})
                                                </button>
                                                <button type="button" id="bc-nurse-reset-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold" ${(babyStore.nursingLeftSec + babyStore.nursingRightSec) > 0 ? "" : "disabled"}>Reset</button>
                                            </div>

                                            ${canEdit ? `
                                                <form id="bc-nurse-manual-form" class="space-y-2 pt-2 border-t app-border">
                                                    <div class="grid grid-cols-12 gap-2">
                                                        <select name="side" class="app-input col-span-4 px-2.5 py-2 rounded-full text-xs font-bold">
                                                            <option value="Left">Left</option>
                                                            <option value="Right">Right</option>
                                                            <option value="Both">Both</option>
                                                        </select>
                                                        <input type="number" name="mins" min="1" max="120" required class="app-input col-span-5 px-3 py-2 rounded-full text-xs font-bold" placeholder="Manual mins (e.g. 15)">
                                                        <button type="submit" class="btn-secondary col-span-3 rounded-full text-xs font-bold">+ Log</button>
                                                    </div>
                                                    <input type="text" name="notes" class="app-input w-full px-3.5 py-1.5 rounded-full text-xs" placeholder="Optional note (e.g., sleepy feed, burped well)">
                                                </form>
                                            ` : ""}
                                        </div>
                                    </div>
                                ` : babyStore.activeFeedTab === "pumping" ? `
                                    <div class="space-y-3.5">
                                        <div class="liquid-gold-summary p-4 rounded-2xl space-y-3">
                                            <div class="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">✨ Pumping Timer &amp; Liquid Gold Logger</p>
                                                    <p class="text-xs muted-text">Pumped (${DAY_LABELS[dayKey]}): <strong>${escapeHtml(formatMilkVolume(pumpedTodayOz, unit))}</strong> (${pumpedToday.length} session${pumpedToday.length === 1 ? "" : "s"})</p>
                                                </div>
                                                <div class="flex items-center gap-1.5">
                                                    <span id="bc-pump-timer-disp" class="font-mono text-xl font-extrabold px-3 py-1 rounded-full subtle-card">${fmtMMSS(babyStore.pumpElapsedSec)}</span>
                                                    <button type="button" id="bc-pump-timer-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">${babyStore.pumpRunning ? "⏸ Pause" : "▶ Timer"}</button>
                                                </div>
                                            </div>

                                            <div class="flex flex-wrap gap-1.5">
                                                ${["Double", "Left", "Right"].map((s) => `
                                                    <button type="button" data-pump-side="${s}" class="duration-chip-btn ${babyStore.pumpSideMode === s ? "active" : ""}">${s} Pump</button>
                                                `).join("")}
                                            </div>

                                            <div class="space-y-2">
                                                <div class="flex items-center justify-between text-xs font-bold">
                                                    <span class="muted-text">Select or Type Manual Volume (${unit})</span>
                                                    <div class="text-right">
                                                        <span id="bc-pump-vol-label" class="font-display text-lg font-extrabold text-amber-600 dark:text-amber-300">${escapeHtml(formatMilkVolume(babyStore.pumpOzDraft, unit))}</span>
                                                        <span id="bc-pump-alt-label" class="block text-[10px] font-bold muted-text">≈ ${escapeHtml(pumpAltText)}</span>
                                                    </div>
                                                </div>
                                                <div class="flex flex-wrap gap-1.5">
                                                    ${quickVols.map((v) => {
                                                        const vOz = unit === "mL" ? mlToOz(v) : v;
                                                        const isAct = Math.abs(babyStore.pumpOzDraft - vOz) < 0.15;
                                                        return `<button type="button" data-pump-quick="${v}" class="duration-chip-btn ${isAct ? "active" : ""}">${v} ${unit}</button>`;
                                                    }).join("")}
                                                </div>
                                                <div class="flex items-center gap-1.5">
                                                    <button type="button" id="bc-pump-step-minus" class="btn-secondary w-9 h-9 rounded-full font-extrabold flex-shrink-0" title="Decrease">−</button>
                                                    <input type="number" step="${unit === "mL" ? "5" : "0.25"}" min="0.25" inputmode="decimal" id="bc-pump-custom-inp" value="${unit === "mL" ? ozToMl(babyStore.pumpOzDraft) : babyStore.pumpOzDraft}" class="app-input flex-1 px-3.5 py-2 rounded-full text-sm font-extrabold text-center" placeholder="Manual ${unit}">
                                                    <button type="button" id="bc-pump-step-plus" class="btn-secondary w-9 h-9 rounded-full font-extrabold flex-shrink-0" title="Increase">+</button>
                                                </div>
                                            </div>

                                            ${renderDateTimePickerRow({
                                                dateId: "bc-pump-date-inp",
                                                timeId: "bc-pump-time-inp",
                                                dateVal: selectedDateISO,
                                                timeVal: nowHHMM,
                                                dateLabel: "Pump Date",
                                                timeLabel: "Pump Time"
                                            })}

                                            <div class="space-y-1.5">
                                                <p class="text-[11px] font-bold muted-text">Storage Location (Auto-Sets CDC Safety Expiry from Pump Time)</p>
                                                <div class="grid grid-cols-3 gap-2">
                                                    ${BREAST_MILK_STORAGE_OPTIONS.map((opt) => `
                                                        <button type="button" data-pump-storage="${opt.id}" class="subtle-card p-2 text-center ${babyStore.pumpStorageDest === opt.id ? "ring-2 ring-amber-400 bg-amber-500/15" : ""}">
                                                            <p class="text-xs font-extrabold">${opt.icon} ${opt.id}</p>
                                                            <p class="text-[9.5px] muted-text">${opt.id === "Counter" ? "4 hrs" : opt.id === "Fridge" ? "4 days" : "6 mos"}</p>
                                                        </button>
                                                    `).join("")}
                                                </div>
                                            </div>

                                            <label class="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer pt-1">
                                                <span>📦 Auto-add labeled batch to Food Inventory</span>
                                                <input type="checkbox" id="bc-pump-auto-inv" class="app-checkbox" ${babyStore.pumpAutoInventory ? "checked" : ""}>
                                            </label>

                                            ${canEdit ? `
                                                <div class="flex flex-wrap gap-2 pt-1">
                                                    <button type="button" id="bc-log-pump-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">✨ Save Pumping Session</button>
                                                    <button type="button" id="bc-open-combine-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-extrabold" title="Combine 2+ chilled batches or split into freezer bags">
                                                        🧊 Combine / Split (${eligibleCombineCount})
                                                    </button>
                                                </div>
                                            ` : ""}
                                        </div>
                                    </div>
                                ` : `
                                    <form id="bc-solids-form" class="subtle-card p-4 space-y-3">
                                        <p class="text-xs font-bold">Log a puree, finger food, or solid bite — syncs to <strong>Nutrition Preview</strong>, <strong>Meal Planner Diary</strong> &amp; <strong>Health Hub</strong>.</p>
                                        <input name="food" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Mashed avocado &amp; soft egg, Sweet potato puree">
                                        ${renderDateTimePickerRow({
                                            dateId: "bc-solids-date-inp",
                                            timeId: "bc-solids-time-inp",
                                            dateVal: selectedDateISO,
                                            timeVal: nowHHMM
                                        })}
                                        <input name="notes" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Reaction or favorite note (e.g., loved it!, 3 tbsp)">
                                        <div class="flex gap-2">
                                            <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">🥣 Log Solid Meal</button>
                                            <button type="button" id="bc-open-meals-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Little Menu →</button>
                                        </div>
                                    </form>
                                `}
                            </div>
                        </section>
                    ` : ""}

                    ${hasRow1Right ? `
                        <div class="${hasRow1Left ? "xl:col-span-5" : "xl:col-span-12"} flex flex-col gap-5 h-full">
                            ${trackerFlags.babyDiapers ? `
                                <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3.5 flex-1">
                                    <div class="space-y-3.5">
                                        <div class="flex items-center justify-between gap-2">
                                            <div class="flex items-center gap-2.5">
                                                ${renderProductIcon("babycare", { size: "sm" })}
                                                <div>
                                                    <h2 class="font-display font-bold text-lg">Diaper Studio</h2>
                                                    <p class="text-[11px] muted-text">💧 ${wetCount} wet • 💩 ${dirtyCount} dirty ${wetCount >= 6 ? "• ✨ Well Hydrated!" : ""}</p>
                                                </div>
                                            </div>
                                            <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full app-pill">${dayDiapers.length} today</span>
                                        </div>

                                        <div class="grid grid-cols-4 gap-2">
                                            ${DIAPER_TYPES.map((dt) => `
                                                <button type="button" data-bc-diaper-log="${dt.id}" class="diaper-action-btn" ${canEdit ? "" : "disabled"}>
                                                    <span class="text-xl leading-none">${dt.icon}</span>
                                                    <span class="text-[11px] font-extrabold mt-1">${dt.label}</span>
                                                </button>
                                            `).join("")}
                                        </div>
                                    </div>

                                    <details class="subtle-card px-3.5 py-2.5">
                                        <summary class="text-[11px] font-bold muted-text cursor-pointer select-none">Optional Details (Date/Time, Texture, Color &amp; Cream) ▾</summary>
                                        <div class="space-y-2.5 pt-2.5">
                                            ${renderDateTimePickerRow({
                                                dateId: "bc-dp-date-inp",
                                                timeId: "bc-dp-time-inp",
                                                dateVal: selectedDateISO,
                                                timeVal: nowHHMM
                                            })}
                                            <div class="flex flex-wrap gap-1">
                                                ${DIAPER_TEXTURES.map((tx) => `
                                                    <button type="button" data-dp-texture="${tx}" class="duration-chip-btn !text-[10px] ${babyStore.diaperTextureDraft === tx ? "active" : ""}">${tx}</button>
                                                `).join("")}
                                            </div>
                                            <div class="flex flex-wrap gap-1">
                                                ${DIAPER_COLORS.map((cl) => `
                                                    <button type="button" data-dp-color="${cl}" class="duration-chip-btn !text-[10px] ${babyStore.diaperColorDraft === cl ? "active" : ""}">${cl}</button>
                                                `).join("")}
                                            </div>
                                            <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                                <input type="checkbox" id="bc-dp-cream" class="app-checkbox" ${babyStore.diaperCreamDraft ? "checked" : ""}>
                                                <span>🩹 Diaper cream / balm applied</span>
                                            </label>
                                        </div>
                                    </details>
                                </section>
                            ` : ""}

                            ${trackerFlags.toddlerPotty ? `
                                <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3.5 flex-1">
                                    <div class="flex items-center justify-between gap-2">
                                        <div>
                                            <h2 class="font-display font-bold text-base">⭐ Potty Wins (${DAY_LABELS[dayKey]})</h2>
                                            <p class="text-[11px] muted-text">Tap to celebrate every potty try &amp; success!</p>
                                        </div>
                                        <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">
                                            ⭐ ${pottyWins} Win${pottyWins === 1 ? "" : "s"}
                                        </span>
                                    </div>
                                    <div class="grid grid-cols-3 gap-2">
                                        ${POTTY_OUTCOMES.map((po) => `
                                            <button type="button" data-bc-potty-log="${po.id}" class="diaper-action-btn" ${canEdit ? "" : "disabled"}>
                                                <span class="text-lg leading-none">${po.icon}</span>
                                                <span class="text-[10px] font-extrabold mt-1">${escapeHtml(po.label)}</span>
                                            </button>
                                        `).join("")}
                                    </div>
                                </section>
                            ` : ""}
                        </div>
                    ` : ""}
                </div>
            ` : ""}

            ${(hasRow2Left || hasRow2Right) ? `
                <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    ${hasRow2Left ? `
                        <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 h-full ${hasRow2Right ? "xl:col-span-7" : "xl:col-span-12"}">
                            <div class="space-y-4">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex items-center gap-2.5">
                                        ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                                        <div>
                                            <h2 class="font-display font-bold text-lg">Sleep, Naps &amp; SweetSpot Wake Window</h2>
                                            <p class="text-[11px] muted-text">
                                                24h Sleep: <strong>${totalSleepHrs > 0 ? `${totalSleepHrs}h` : `${napTotalMins}m`}</strong>
                                                ${nightSleepHrs > 0 ? `(🌙 ${nightSleepHrs}h night + ${napTotalMins}m naps)` : ""} • ${escapeHtml(napEstimate.statusLabel)}
                                            </p>
                                        </div>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-1.5 text-xs">
                                        ${canEdit ? `<button type="button" id="bc-edit-night-sleep-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">🌙 Night Sleep${nightSleepHrs > 0 ? ` (${nightSleepHrs}h)` : ""}</button>` : ""}
                                        <div class="flex items-center gap-1 subtle-card px-2 py-0.5 rounded-full">
                                            <span class="muted-text text-[11px] font-semibold">Woke:</span>
                                            <input type="time" id="bc-last-wake-inp" value="${escapeHtml(effectiveLastWake)}" class="bg-transparent text-xs font-bold focus:outline-none">
                                        </div>
                                    </div>
                                </div>

                                <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                                    <div class="sm:col-span-5 subtle-card p-3.5 text-center flex flex-col justify-center space-y-2 ${napLive.running ? "ring-2 ring-violet-400/65" : ""}">
                                        <div class="flex items-center justify-center gap-1.5">
                                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Live Nap Timer</span>
                                            ${napLive.running
                                                ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">☁️ Synced</span>`
                                                : ""}
                                        </div>
                                        <p id="bc-nap-timer-disp" class="font-mono text-2xl font-extrabold">${fmtMMSS(napLive.elapsedSec)}</p>
                                        <p class="text-[10px] muted-text leading-tight">
                                            ${napLive.running
                                                ? `Started ${escapeHtml(napStartedFmt || "now")} • Safe if you exit app`
                                                : napLive.elapsedSec > 0
                                                    ? "Paused • Resume or Save nap"
                                                    : "Keeps counting even if you close the app"}
                                        </p>
                                        <div class="flex gap-1.5 justify-center flex-wrap">
                                            <button type="button" id="bc-nap-toggle-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold" ${canEdit ? "" : "disabled"}>
                                                ${napLive.running ? "⏸ Pause" : (napLive.elapsedSec > 0 ? "▶ Resume" : "🌙 Start Nap")}
                                            </button>
                                            <button type="button" id="bc-nap-save-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold" ${napLive.elapsedSec > 0 && canEdit ? "" : "disabled"}>✓ Save</button>
                                            ${napLive.elapsedSec > 0 && canEdit ? `<button type="button" id="bc-nap-reset-btn" class="icon-btn w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center" title="Discard live nap timer">↺</button>` : ""}
                                        </div>
                                    </div>

                                    <div class="sm:col-span-7 subtle-card p-3.5 space-y-2.5">
                                        <div class="flex items-center justify-between gap-2">
                                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Manual Nap (Date &amp; Time) or Quick Add</p>
                                            <button type="button" id="bc-mnap-now-btn" class="text-[10px] font-extrabold text-violet-500 hover:underline">Now</button>
                                        </div>
                                        ${canEdit ? `
                                            <div class="flex flex-wrap gap-1.5">
                                                ${[30, 45, 60, 90, 120].map((m) => `
                                                    <button type="button" data-bc-quick-nap="${m}" class="duration-chip-btn">+${m >= 60 ? `${m / 60}h` : `${m}m`}</button>
                                                `).join("")}
                                            </div>
                                            <form id="bc-nap-manual-form" class="space-y-2 pt-1.5 border-t app-border">
                                                <div class="grid grid-cols-12 gap-1.5 items-end">
                                                    <div class="col-span-12 sm:col-span-5">
                                                        <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5 pl-1">📅 Date</label>
                                                        <input type="date" name="date" id="bc-mnap-date" value="${escapeHtml(selectedDateISO)}" class="app-input w-full px-2 py-1.5 rounded-xl text-[11px] font-bold">
                                                    </div>
                                                    <div class="col-span-4 sm:col-span-3">
                                                        <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5 pl-1">Start</label>
                                                        <input type="time" name="startTime" id="bc-mnap-start" class="app-input w-full px-1.5 py-1.5 rounded-xl text-[11px] font-semibold" title="Nap Start Time">
                                                    </div>
                                                    <div class="col-span-4 sm:col-span-2">
                                                        <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5 pl-1">End</label>
                                                        <input type="time" name="endTime" id="bc-mnap-end" value="${escapeHtml(nowHHMM)}" class="app-input w-full px-1.5 py-1.5 rounded-xl text-[11px] font-semibold" title="Nap End Time">
                                                    </div>
                                                    <div class="col-span-4 sm:col-span-2">
                                                        <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5 pl-1">Mins</label>
                                                        <input type="number" name="mins" id="bc-mnap-mins" min="1" max="480" required class="app-input w-full px-1.5 py-1.5 rounded-xl text-xs font-bold text-center" placeholder="45">
                                                    </div>
                                                </div>
                                                <div class="flex gap-1.5">
                                                    <input name="label" class="app-input flex-1 px-3 py-1.5 rounded-full text-xs" placeholder="Label (e.g., Morning Nap, Crib Nap)">
                                                    <button type="submit" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold flex-shrink-0">+ Add Nap</button>
                                                </div>
                                            </form>
                                        ` : ""}
                                    </div>
                                </div>
                            </div>

                            ${dayNaps.length > 0 ? `
                                <div class="flex flex-wrap gap-1.5 pt-2 border-t app-border">
                                    ${dayNaps.map((n, idx) => `
                                        <span class="nap-pill">
                                            <span>🌙 ${escapeHtml(n.label || `Nap ${idx + 1}`)}: ${n.mins}m${n.startTime && n.endTime ? ` (${escapeHtml(formatTime12h(n.startTime))}–${escapeHtml(formatTime12h(n.endTime))})` : ""}</span>
                                            ${canEdit ? `
                                                <button type="button" data-bc-edit-kind="nap" data-bc-edit-idx="${idx}" class="opacity-80 hover:text-indigo-500 font-bold" title="Edit nap">✏️</button>
                                                <button type="button" data-bc-del-nap="${idx}" class="opacity-70 hover:text-rose-500 font-bold" title="Remove nap">✕</button>
                                            ` : ""}
                                        </span>
                                    `).join("")}
                                </div>
                            ` : `<p class="text-xs muted-text pt-2 border-t app-border">No daytime naps logged for ${DAY_LABELS[dayKey]} yet.</p>`}
                        </section>
                    ` : ""}

                    ${hasRow2Right ? `
                        <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3.5 h-full ${hasRow2Left ? "xl:col-span-5" : "xl:col-span-12"}" style="background: linear-gradient(145deg, rgba(245,158,11,0.10), rgba(236,72,153,0.08));">
                            <div class="flex items-center justify-between gap-2">
                                <div>
                                    <h2 class="font-display font-bold text-base">🥜 First Foods &amp; Top-9 Allergens</h2>
                                    <p class="text-[11px] muted-text">Tap to cycle: Not Yet → ✓ Safe → ⚠️ Watch</p>
                                </div>
                                <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/18 text-emerald-600 dark:text-emerald-300">${safeAllergens}/9 Safe</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2 flex-1 content-center">
                                ${TOP_9_ALLERGENS.map((a) => {
                                    const st = allergenWatch[a.id] || "none";
                                    const stCls = st === "safe" ? "is-safe" : st === "watch" ? "is-watch" : "";
                                    const stMark = st === "safe" ? "✓ Safe" : st === "watch" ? "⚠️ Watch" : "Not yet";
                                    return `
                                        <button type="button" data-bc-allergen="${a.id}" class="allergen-watch-tile ${stCls}" title="${escapeHtml(a.tip)}" ${canEdit ? "" : "disabled"}>
                                            <span class="text-lg leading-none">${a.icon}</span>
                                            <span class="text-[11px] font-extrabold mt-1">${escapeHtml(a.label)}</span>
                                            <span class="text-[9.5px] font-bold opacity-85">${stMark}</span>
                                        </button>
                                    `;
                                }).join("")}
                            </div>
                        </section>
                    ` : ""}
                </div>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// TAB 2: DEDICATED CARE STORY TIMELINE TAB
// ============================================================================

export function renderExpertCareTimeline(ctx) {
    const {
        profile,
        unifiedTimeline,
        dayKey,
        selectedDateISO,
        canEdit,
        dayNaps,
        nightSleepHrs,
        nutritionStats,
        dayDiapers
    } = ctx;

    const unit = babyStore.volumeUnit;
    const napTotalMins = dayNaps.reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const totalSleepHrs = Math.round((nightSleepHrs + napTotalMins / 60) * 10) / 10;
    const wetCount = dayDiapers.filter((d) => d.type === "wet" || d.type === "both").length;
    const dirtyCount = dayDiapers.filter((d) => d.type === "dirty" || d.type === "both").length;

    const counts = {
        all: unifiedTimeline.length,
        feed: unifiedTimeline.filter((e) => e.kind === "feed").length,
        pump: unifiedTimeline.filter((e) => e.kind === "pump").length,
        diaper: unifiedTimeline.filter((e) => e.kind === "diaper").length,
        nap: unifiedTimeline.filter((e) => e.kind === "nap" || e.kind === "nightsleep").length,
        solid: unifiedTimeline.filter((e) => e.kind === "solid").length,
        potty: unifiedTimeline.filter((e) => e.kind === "potty").length
    };

    const visible = babyStore.timelineFilter === "all"
        ? unifiedTimeline
        : babyStore.timelineFilter === "nap"
            ? unifiedTimeline.filter((e) => e.kind === "nap" || e.kind === "nightsleep")
            : unifiedTimeline.filter((e) => e.kind === babyStore.timelineFilter);

    const sortedVisible = [...visible].sort((a, b) => {
        const am = hhmmToMinutes(a.hhmm);
        const bm = hhmmToMinutes(b.hhmm);
        if (am !== null && bm !== null && am !== bm) {
            return babyStore.timelineSortOrder === "asc" ? am - bm : bm - am;
        }
        return babyStore.timelineSortOrder === "asc"
            ? (a.loggedAt || "").localeCompare(b.loggedAt || "")
            : (b.loggedAt || "").localeCompare(a.loggedAt || "");
    });

    const chaptersDesc = [
        { id: "evening",   label: "🌇 Evening",       range: "5 PM – 12 AM" },
        { id: "afternoon", label: "☀️ Afternoon",     range: "12 PM – 5 PM" },
        { id: "morning",   label: "🌅 Morning",       range: "6 AM – 12 PM" },
        { id: "night",     label: "🌙 Early / Night", range: "12 AM – 6 AM" }
    ];
    const chapters = babyStore.timelineSortOrder === "asc" ? [...chaptersDesc].reverse() : chaptersDesc;

    const isViewingToday = selectedDateISO === getTodayISO();
    const now = new Date();
    const nowPct = Math.min(99, Math.max(1, ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100));

    return `
        <section class="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("notes", { size: "md" })}
                    </div>
                    <div>
                        <h2 class="font-display font-extrabold text-xl tracking-tight">
                            ${escapeHtml(profile.name)}'s Care Story • ${DAY_LABELS[dayKey]}, ${escapeHtml(formatDateShort(selectedDateISO))}
                        </h2>
                        <p class="text-xs muted-text">Every feed, nap, diaper &amp; bite in chronological order — tap ✏️ to edit Date, Time, or details.</p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-1 p-1 rounded-full subtle-card">
                    ${WEEK_DAYS.map((d) => `
                        <button
                            type="button"
                            data-bc-day="${d.key}"
                            class="px-3 py-1 rounded-full text-xs font-extrabold transition-all ${d.key === dayKey ? "btn-primary shadow-sm" : "muted-text hover:text-current"}"
                        >${d.short}</button>
                    `).join("")}
                </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div class="subtle-card px-3.5 py-2.5 flex items-center gap-2.5">
                    <span class="text-lg">🍼</span>
                    <div class="min-w-0">
                        <p class="text-[10px] font-bold uppercase tracking-wider muted-text">Milk</p>
                        <p class="font-display text-sm font-extrabold truncate">${escapeHtml(formatMilkVolume(nutritionStats.milkStats.totalOz, unit))} <span class="text-[10.5px] font-semibold muted-text">(${nutritionStats.milkStats.feedCount})</span></p>
                    </div>
                </div>
                <div class="subtle-card px-3.5 py-2.5 flex items-center gap-2.5">
                    <span class="text-lg">🌙</span>
                    <div class="min-w-0">
                        <p class="text-[10px] font-bold uppercase tracking-wider muted-text">Sleep</p>
                        <p class="font-display text-sm font-extrabold truncate">${totalSleepHrs > 0 ? `${totalSleepHrs}h` : `${napTotalMins}m`} <span class="text-[10.5px] font-semibold muted-text">(${dayNaps.length} nap${dayNaps.length === 1 ? "" : "s"})</span></p>
                    </div>
                </div>
                <div class="subtle-card px-3.5 py-2.5 flex items-center gap-2.5">
                    <span class="text-lg">🧷</span>
                    <div class="min-w-0">
                        <p class="text-[10px] font-bold uppercase tracking-wider muted-text">Diapers</p>
                        <p class="font-display text-sm font-extrabold truncate">💧 ${wetCount} • 💩 ${dirtyCount}</p>
                    </div>
                </div>
                <div class="subtle-card px-3.5 py-2.5 flex items-center gap-2.5">
                    <span class="text-lg">✨</span>
                    <div class="min-w-0">
                        <p class="text-[10px] font-bold uppercase tracking-wider muted-text">Moments</p>
                        <p class="font-display text-sm font-extrabold truncate">${unifiedTimeline.length} logged</p>
                    </div>
                </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t app-border">
                <div class="flex flex-wrap items-center gap-1.5">
                    ${[
                        { id: "all",    label: `All (${counts.all})` },
                        { id: "feed",   label: `🍼 Feeds (${counts.feed})` },
                        { id: "pump",   label: `✨ Pump (${counts.pump})` },
                        { id: "diaper", label: `🧷 Diapers (${counts.diaper})` },
                        { id: "nap",    label: `🌙 Sleep (${counts.nap})` },
                        { id: "solid",  label: `🥣 Solids (${counts.solid})` },
                        ...(counts.potty > 0 ? [{ id: "potty", label: `⭐ Potty (${counts.potty})` }] : [])
                    ].map((f) => `
                        <button type="button" data-bc-tl-filter="${f.id}" class="diary-choice-pill !py-1 !px-2.5 !text-[10.5px] ${babyStore.timelineFilter === f.id ? "active" : ""}">
                            ${f.label}
                        </button>
                    `).join("")}
                </div>

                <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[10.5px] font-extrabold">
                    <button type="button" data-bc-tl-sort="desc" class="px-2.5 py-0.5 rounded-full ${babyStore.timelineSortOrder === "desc" ? "btn-primary" : ""}">⬇️ Latest</button>
                    <button type="button" data-bc-tl-sort="asc" class="px-2.5 py-0.5 rounded-full ${babyStore.timelineSortOrder === "asc" ? "btn-primary" : ""}">⬆️ AM → PM</button>
                </div>
            </div>

            <div class="bc-rhythm-stage space-y-1.5">
                <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider muted-text">
                    <span>✨ 24-Hour Care Rhythm Flow</span>
                    <span>${sortedVisible.length} event${sortedVisible.length === 1 ? "" : "s"} shown</span>
                </div>
                <div class="bc-rhythm-bar">
                    ${(babyStore.timelineFilter === "all" || babyStore.timelineFilter === "nap") ? dayNaps.map((n) => {
                        const sM = hhmmToMinutes(n.startTime);
                        const eM = hhmmToMinutes(n.endTime);
                        if (sM === null || eM === null || eM <= sM) return "";
                        const leftPct = Math.max(1, (sM / 1440) * 100);
                        const widthPct = Math.max(1.5, ((eM - sM) / 1440) * 100);
                        return `<span style="position:absolute;top:2px;bottom:2px;left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%;border-radius:9999px;background:rgba(139,92,246,0.48);border:1px solid rgba(255,255,255,0.65);z-index:2;" title="${escapeHtml(`${n.label || "Nap"}: ${formatTime12h(n.startTime)}–${formatTime12h(n.endTime)} (${n.mins}m)`)}"></span>`;
                    }).join("") : ""}
                    ${sortedVisible.map((ev, i) => {
                        const mins = hhmmToMinutes(ev.hhmm);
                        if (mins === null) return "";
                        const leftPct = Math.min(97, Math.max(2, (mins / 1440) * 100));
                        return `
                            <span
                                class="bc-rhythm-dot"
                                style="left:${leftPct.toFixed(1)}%; background:${ev.accent}; --dot-i:${i};"
                                title="${escapeHtml(`${ev.timeLabel} — ${ev.title}`)}"
                            ></span>
                        `;
                    }).join("")}
                    ${isViewingToday ? `<span class="bc-rhythm-now" style="left:${nowPct.toFixed(1)}%;" title="Current time"></span>` : ""}
                </div>
                <div class="flex justify-between text-[9.5px] font-bold muted-text px-0.5">
                    <span>🌙 12 AM</span>
                    <span>🌅 6 AM</span>
                    <span>☀️ 12 PM</span>
                    <span>🌇 6 PM</span>
                    <span>🌙 11 PM</span>
                </div>
            </div>

            ${sortedVisible.length === 0 ? `
                <div class="subtle-card p-9 text-center space-y-2.5">
                    <div class="flex justify-center">${renderKawaiiIcon("baby-care", { size: "lg" })}</div>
                    <p class="text-sm font-bold">${babyStore.timelineFilter === "all" ? `No care moments logged for ${DAY_LABELS[dayKey]}, ${escapeHtml(formatDateShort(selectedDateISO))} yet` : "No events in this filter"}</p>
                    <p class="text-xs muted-text">Log a bottle, nursing session, pumping batch, diaper, nap, or solid bite in Care Studio to see your visual story unfold here.</p>
                    <button type="button" data-bc-subtab="studio" class="btn-primary px-5 py-2 rounded-full text-xs font-bold mt-1">🍼 Open Care Studio</button>
                </div>
            ` : `
                <div class="space-y-5">
                    ${chapters.map((chap) => {
                        const items = sortedVisible.filter((e) => e.bucket === chap.id);
                        if (items.length === 0) return "";
                        return `
                            <div class="space-y-2.5">
                                <div class="flex items-center gap-2">
                                    <span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">${chap.label}</span>
                                    <span class="text-[10.5px] font-semibold muted-text">${chap.range} • ${items.length} event${items.length === 1 ? "" : "s"}</span>
                                    <div class="flex-1 h-px bg-black/10 dark:bg-white/10"></div>
                                </div>

                                <div class="bc-story-rail space-y-2.5">
                                    ${items.map((ev, i) => `
                                        <article
                                            class="bc-story-card subtle-card px-3.5 py-3 flex items-center justify-between gap-3"
                                            style="--card-i:${i}; border-left: 4px solid ${ev.accent};"
                                        >
                                            <span class="bc-story-node" style="background:${ev.accent};">${ev.icon}</span>
                                            <div class="min-w-0 flex-1 space-y-0.5">
                                                <div class="flex flex-wrap items-center gap-1.5">
                                                    <span class="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full subtle-card">⏰ ${escapeHtml(ev.timeLabel || "—")}</span>
                                                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${ev.badgeCls}">${escapeHtml(ev.badgeLabel)}</span>
                                                </div>
                                                <p class="text-xs sm:text-sm font-extrabold break-words">${escapeHtml(ev.title)}</p>
                                                ${ev.sub ? `<p class="text-[11px] muted-text break-words">${escapeHtml(ev.sub)}</p>` : ""}
                                            </div>
                                            ${canEdit ? `
                                                <div class="flex items-center gap-1 flex-shrink-0">
                                                    <button type="button" data-bc-edit-kind="${ev.kind}" data-bc-edit-idx="${ev.idx}" class="icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Edit date, time or details">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                    <button type="button" data-bc-del-kind="${ev.kind}" data-bc-del-idx="${ev.idx}" class="icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Delete entry">
                                                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                    </button>
                                                </div>
                                            ` : ""}
                                        </article>
                                    `).join("")}
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            `}
        </section>
    `;
}

// ============================================================================
// TAB 3: 3D ISOMETRIC CHARTS & INSIGHTS (WEEKLY / MONTHLY / 3-MONTH)
// ============================================================================

function getDailyMetricsForDate(profile, dt) {
    const wkId = getWeekId(dt);
    const dKey = getDayKey(dt);
    const logDoc = state.healthLogs[`${profile.id}_${wkId}`] || {};

    const dIdx = DAYS_ORDER.indexOf(dKey);
    const prevKey = DAYS_ORDER[dIdx === 0 ? 6 : dIdx - 1];
    const sleepPair = (logDoc.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);

    const naps = (logDoc.naps || {})[dKey] || [];
    const napMins = naps.reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const napHrs = Math.round((napMins / 60) * 100) / 100;
    const longestNapMins = naps.reduce((mx, n) => Math.max(mx, Number(n.mins) || 0), 0);

    const feeds = (logDoc.babyFeeds || {})[dKey] || [];
    const milkStats = computeBabyFeedsNutrition(feeds);

    const diapers = (logDoc.diaperLogs || {})[dKey] || [];
    const wet = diapers.filter((d) => d.type === "wet" || d.type === "both").length;
    const dirty = diapers.filter((d) => d.type === "dirty" || d.type === "both").length;

    const hasAnyLog = nightHrs > 0 || napMins > 0 || milkStats.feedCount > 0 || diapers.length > 0;

    return {
        dateISO: getTodayISO(dt),
        nightHrs,
        napHrs,
        totalSleepHrs: Math.round((nightHrs + napHrs) * 10) / 10,
        napCount: naps.length,
        napMins,
        longestNapMins,
        milkOz: milkStats.totalOz,
        feedCount: milkStats.feedCount,
        wet,
        dirty,
        totalDiapers: diapers.length,
        hasAnyLog
    };
}

function buildBabyChartDataset(profile, period = "week", offset = 0) {
    const today = new Date();
    today.setHours(12, 0, 0, 0);

    const spanDays = period === "quarter" ? 84 : period === "month" ? 30 : 7;
    const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (offset * spanDays));
    const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - (spanDays - 1));

    const dailyRecords = [];
    for (let i = 0; i < spanDays; i++) {
        const dt = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i, 12, 0, 0);
        dailyRecords.push({ dt, ...getDailyMetricsForDate(profile, dt) });
    }

    const fmtRangeOpts = { month: "short", day: "numeric" };
    const rangeLabel = `${startDate.toLocaleDateString(undefined, fmtRangeOpts)} – ${endDate.toLocaleDateString(undefined, fmtRangeOpts)}`;

    const buckets = [];
    if (period === "quarter") {
        for (let w = 0; w < 12; w++) {
            const slice = dailyRecords.slice(w * 7, w * 7 + 7);
            const activeSlice = slice.filter((r) => r.hasAnyLog);
            const denom = Math.max(1, activeSlice.length);
            const firstDt = slice[0].dt;
            buckets.push({
                label: firstDt.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
                shortLabel: `W${w + 1}`,
                nightHrs: activeSlice.length ? Math.round((slice.reduce((s, r) => s + r.nightHrs, 0) / denom) * 10) / 10 : 0,
                napHrs: activeSlice.length ? Math.round((slice.reduce((s, r) => s + r.napHrs, 0) / denom) * 10) / 10 : 0,
                milkOz: activeSlice.length ? Math.round((slice.reduce((s, r) => s + r.milkOz, 0) / denom) * 10) / 10 : 0,
                feedCount: activeSlice.length ? Math.round((slice.reduce((s, r) => s + r.feedCount, 0) / denom) * 10) / 10 : 0,
                wet: activeSlice.length ? Math.round((slice.reduce((s, r) => s + r.wet, 0) / denom) * 10) / 10 : 0,
                dirty: activeSlice.length ? Math.round((slice.reduce((s, r) => s + r.dirty, 0) / denom) * 10) / 10 : 0
            });
        }
    } else {
        dailyRecords.forEach((r) => {
            const label = period === "week"
                ? r.dt.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })
                : r.dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
            const shortLabel = period === "week"
                ? r.dt.toLocaleDateString(undefined, { weekday: "short" })
                : String(r.dt.getDate());
            buckets.push({
                label,
                shortLabel,
                nightHrs: r.nightHrs,
                napHrs: r.napHrs,
                milkOz: r.milkOz,
                feedCount: r.feedCount,
                wet: r.wet,
                dirty: r.dirty
            });
        });
    }

    const sleepDays = dailyRecords.filter((r) => r.totalSleepHrs > 0);
    const feedDays = dailyRecords.filter((r) => r.feedCount > 0 || r.milkOz > 0);
    const diaperDays = dailyRecords.filter((r) => r.totalDiapers > 0);

    const avgSleepHrs = sleepDays.length > 0
        ? Math.round((sleepDays.reduce((s, r) => s + r.totalSleepHrs, 0) / sleepDays.length) * 10) / 10
        : 0;
    const avgNapHrs = sleepDays.length > 0
        ? Math.round((sleepDays.reduce((s, r) => s + r.napHrs, 0) / sleepDays.length) * 10) / 10
        : 0;
    const avgMilkOz = feedDays.length > 0
        ? Math.round((feedDays.reduce((s, r) => s + r.milkOz, 0) / feedDays.length) * 10) / 10
        : 0;
    const avgFeedsPerDay = feedDays.length > 0
        ? Math.round((feedDays.reduce((s, r) => s + r.feedCount, 0) / feedDays.length) * 10) / 10
        : 0;
    const avgWetPerDay = diaperDays.length > 0
        ? Math.round((diaperDays.reduce((s, r) => s + r.wet, 0) / diaperDays.length) * 10) / 10
        : 0;
    const avgDirtyPerDay = diaperDays.length > 0
        ? Math.round((diaperDays.reduce((s, r) => s + r.dirty, 0) / diaperDays.length) * 10) / 10
        : 0;

    const totalNaps = dailyRecords.reduce((s, r) => s + r.napCount, 0);
    const totalNapMins = dailyRecords.reduce((s, r) => s + r.napMins, 0);
    const avgNapMins = totalNaps > 0 ? Math.round(totalNapMins / totalNaps) : 0;
    const longestNapMins = dailyRecords.reduce((mx, r) => Math.max(mx, r.longestNapMins), 0);
    const loggedDaysCount = dailyRecords.filter((r) => r.hasAnyLog).length;

    return {
        rangeLabel,
        buckets,
        avgSleepHrs,
        avgNapHrs,
        avgMilkOz,
        avgFeedsPerDay,
        avgWetPerDay,
        avgDirtyPerDay,
        totalNaps,
        avgNapMins,
        longestNapMins,
        loggedDaysCount,
        spanDays
    };
}

// --- 3D Isometric KPI Mascot Illustrations ---

function renderIsoSleepMoonArt(pct = 65) {
    const uid = ++babyStore.chartUidSeq;
    const towerH = Math.max(12, Math.min(34, Math.round((pct / 100) * 34)));
    const topY = 66 - towerH;
    return `
        <svg viewBox="0 0 80 86" class="w-16 h-16 flex-shrink-0 overflow-visible bc-iso-float">
            <defs>
                <linearGradient id="bcIsoSlpTop_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#e9d5ff"/>
                    <stop offset="100%" stop-color="#c084fc"/>
                </linearGradient>
                <radialGradient id="bcIsoMoon_${uid}" cx="30%" cy="30%" r="72%">
                    <stop offset="0%" stop-color="#fef9c3"/>
                    <stop offset="60%" stop-color="#fde047"/>
                    <stop offset="100%" stop-color="#f59e0b"/>
                </radialGradient>
            </defs>
            <polygon points="40,56 72,69 40,82 8,69" fill="rgba(139,92,246,0.20)" stroke="rgba(255,255,255,0.75)" stroke-width="1.3"/>
            <g class="bc-iso-prism-rise">
                <polygon points="40,${topY - 7} 56,${topY} 40,${topY + 7} 24,${topY}" fill="url(#bcIsoSlpTop_${uid})" stroke="#ffffff" stroke-width="1.2"/>
                <polygon points="24,${topY} 40,${topY + 7} 40,73 24,66" fill="#818cf8"/>
                <polygon points="56,${topY} 40,${topY + 7} 40,73 56,66" fill="#4f46e5"/>
            </g>
            <g class="kw-moon-rock" transform="translate(8, -6) scale(0.54)">
                <path d="M58 22 C41 21 26 35 26 52 C26 68 40 80 57 77 C66 75 73 70 77 63 C66 67 54 62 50 51 C46 40 50 29 58 22 Z" fill="url(#bcIsoMoon_${uid})" stroke="#ffffff" stroke-width="2"/>
            </g>
            <path class="kw-star" d="M64 16 L65.8 11 L67.6 16 L72.5 17.8 L67.6 19.6 L65.8 24.5 L64 19.6 L59 17.8 Z" fill="#fef08a"/>
            <circle class="kw-star" style="animation-delay:-1s;" cx="14" cy="24" r="2.2" fill="#f9a8d4"/>
        </svg>
    `;
}

function renderIsoMilkCubeArt(pct = 70) {
    const uid = ++babyStore.chartUidSeq;
    const fillH = Math.round((Math.min(100, Math.max(12, pct)) / 100) * 44);
    const fillY = 74 - fillH;
    return `
        <svg viewBox="0 0 80 86" class="w-16 h-16 flex-shrink-0 overflow-visible bc-bottle-float">
            <defs>
                <clipPath id="bcKpiMilk_${uid}">
                    <rect x="21" y="24" width="38" height="50" rx="13"/>
                </clipPath>
                <linearGradient id="bcKpiMilkG_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="#fffbeb"/>
                    <stop offset="55%" stop-color="#fde68a"/>
                    <stop offset="100%" stop-color="#f59e0b"/>
                </linearGradient>
            </defs>
            <polygon points="40,60 72,72 40,84 8,72" fill="rgba(244,114,182,0.18)" stroke="rgba(255,255,255,0.72)" stroke-width="1.2"/>
            <ellipse cx="40" cy="11" rx="6.5" ry="7.5" fill="#fde047" stroke="#ffffff" stroke-width="1.8"/>
            <rect x="25" y="17" width="30" height="8.5" rx="4" fill="#ec4899" stroke="#ffffff" stroke-width="1.8"/>
            <rect x="20" y="23" width="40" height="52" rx="14" fill="rgba(255,255,255,0.58)" stroke="#ffffff" stroke-width="2.2"/>
            <g clip-path="url(#bcKpiMilk_${uid})">
                <g class="bc-milk-wave-group">
                    <path d="M-16 ${fillY} Q0 ${fillY - 3.5} 16 ${fillY} T48 ${fillY} T80 ${fillY} T112 ${fillY} L112 78 L-16 78 Z" fill="url(#bcKpiMilkG_${uid})"/>
                </g>
            </g>
            <g class="kw-eyes">
                <circle cx="34" cy="49" r="2.4" fill="#1e1b4b"/>
                <circle cx="46" cy="49" r="2.4" fill="#1e1b4b"/>
                <circle cx="34.8" cy="48.2" r="0.8" fill="#ffffff"/>
                <circle cx="46.8" cy="48.2" r="0.8" fill="#ffffff"/>
            </g>
            <path d="M37 53 Q40 56 43 53" fill="none" stroke="#1e1b4b" stroke-width="1.8" stroke-linecap="round"/>
            <path class="kw-star" d="M67 16 L68.6 11.5 L70.2 16 L74.5 17.6 L70.2 19.2 L68.6 23.5 L67 19.2 L62.5 17.6 Z" fill="#fef08a"/>
        </svg>
    `;
}

function renderIsoDiaperPrismArt(wetAvg = 5, dirtyAvg = 2) {
    const maxV = Math.max(6, wetAvg, dirtyAvg);
    const hW = Math.max(10, Math.round((wetAvg / maxV) * 38));
    const hD = Math.max(8, Math.round((dirtyAvg / maxV) * 38));
    const tower = (cx, baseY, h, t, l, r) => {
        const w = 11;
        const d = 6;
        const ty = baseY - h;
        return `
            <g class="bc-iso-prism-rise">
                <polygon points="${cx},${ty - d} ${cx + w},${ty} ${cx},${ty + d} ${cx - w},${ty}" fill="${t}" stroke="#ffffff" stroke-width="1"/>
                <polygon points="${cx - w},${ty} ${cx},${ty + d} ${cx},${baseY + d} ${cx - w},${baseY}" fill="${l}"/>
                <polygon points="${cx + w},${ty} ${cx},${ty + d} ${cx},${baseY + d} ${cx + w},${baseY}" fill="${r}"/>
            </g>
        `;
    };
    return `
        <svg viewBox="0 0 80 86" class="w-16 h-16 flex-shrink-0 overflow-visible bc-iso-float" style="animation-delay:-0.8s;">
            <polygon points="40,56 72,69 40,82 8,69" fill="rgba(56,189,248,0.20)" stroke="rgba(255,255,255,0.75)" stroke-width="1.3"/>
            ${tower(28, 68, hW, "#bae6fd", "#38bdf8", "#0284c7")}
            ${tower(52, 68, hD, "#fde68a", "#fbbf24", "#d97706")}
            <path d="M28 10 C28 10 21 19 21 23 C21 26.8 24.1 30 28 30 C31.9 30 35 26.8 35 23 C35 19 28 10 28 10 Z" fill="#38bdf8" stroke="#ffffff" stroke-width="1.8"/>
            <path class="kw-star" d="M62 15 L63.6 10.5 L65.2 15 L69.5 16.6 L65.2 18.2 L63.6 22.5 L62 18.2 L57.5 16.6 Z" fill="#fef08a"/>
        </svg>
    `;
}

function renderIsoNapCloudArt() {
    const uid = ++babyStore.chartUidSeq;
    return `
        <svg viewBox="0 0 84 86" class="w-16 h-16 flex-shrink-0 overflow-visible bc-iso-float" style="animation-delay:-1.4s;">
            <defs>
                <linearGradient id="bcNapCld_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="#ffffff"/>
                    <stop offset="100%" stop-color="#e0e7ff"/>
                </linearGradient>
            </defs>
            <polygon points="42,58 74,71 42,83 10,71" fill="rgba(251,191,36,0.20)" stroke="rgba(255,255,255,0.76)" stroke-width="1.3"/>
            <g class="kw-cloud-bob">
                <path d="M22 61 C14 61 10 55 12 48 C13 42 19 39 24 40 C27 31 36 27 45 29 C53 30 59 35 61 41 C68 40 74 45 74 52 C74 58 69 61 62 61 Z" fill="url(#bcNapCld_${uid})" stroke="#ffffff" stroke-width="2"/>
                <path d="M31 49 Q34.5 52 38 49 M47 49 Q50.5 52 54 49" fill="none" stroke="#312e81" stroke-width="2" stroke-linecap="round"/>
                <ellipse cx="28" cy="52.5" rx="3.4" ry="2" fill="#f9a8d4" opacity="0.72"/>
                <ellipse cx="57" cy="52.5" rx="3.4" ry="2" fill="#f9a8d4" opacity="0.72"/>
                <path d="M40 53 Q42.5 55.5 45 53" fill="none" stroke="#312e81" stroke-width="1.8" stroke-linecap="round"/>
            </g>
            <path class="kw-star" d="M62 15 L64.5 8 L67 15 L74 17.5 L67 20 L64.5 27 L62 20 L55 17.5 Z" fill="#fde047"/>
            <text x="16" y="24" font-size="10" font-weight="900" fill="#a855f7" class="kw-zzz" font-family="Plus Jakarta Sans, sans-serif">z</text>
            <text x="24" y="16" font-size="8" font-weight="900" fill="#818cf8" class="kw-zzz" style="animation-delay:-1s;" font-family="Plus Jakarta Sans, sans-serif">z</text>
        </svg>
    `;
}

// --- 3D Isometric Stacked Prism SVG Generator ---

function renderIsoStackedTowerSvg({ segments = [], maxPx = 94, badgeText = "", badgeColor = "#ec4899", showStar = false, delayIdx = 0 }) {
    const cx = 28;
    const baseY = 114;
    const halfW = 14;
    const depth = 7;

    let cursorY = baseY;
    const prismsHtml = segments
        .filter((s) => s.h > 0)
        .map((seg, sIdx) => {
            const topY = cursorY - seg.h;
            const bY = cursorY;
            cursorY = topY;
            return `
                <g class="bc-iso-prism-rise" style="animation-delay:${Math.min(480, delayIdx * 36 + sIdx * 65)}ms;">
                    <polygon points="${cx - halfW},${topY} ${cx},${topY + depth} ${cx},${bY + depth} ${cx - halfW},${bY}" fill="${seg.left}"/>
                    <polygon points="${cx + halfW},${topY} ${cx},${topY + depth} ${cx},${bY + depth} ${cx + halfW},${bY}" fill="${seg.right}"/>
                    <polygon points="${cx},${topY - depth} ${cx + halfW},${topY} ${cx},${topY + depth} ${cx - halfW},${topY}" fill="${seg.top}" stroke="rgba(255,255,255,0.82)" stroke-width="1"/>
                    <line x1="${cx - halfW + 2.5}" y1="${topY + 2}" x2="${cx - halfW + 2.5}" y2="${bY - 1}" stroke="rgba(255,255,255,0.34)" stroke-width="1.6" stroke-linecap="round"/>
                </g>
            `;
        })
        .join("");

    const hasAny = cursorY < baseY;
    const capY = hasAny ? cursorY - depth - 9 : baseY - 12;

    return `
        <svg viewBox="0 0 56 130" class="w-12 sm:w-14 h-32 overflow-visible block mx-auto">
            <polygon points="${cx},${baseY - 6} ${cx + 21},${baseY + 4} ${cx},${baseY + 14} ${cx - 21},${baseY + 4}" fill="rgba(255,255,255,0.34)" stroke="rgba(255,255,255,0.68)" stroke-width="1.1"/>
            ${hasAny
                ? prismsHtml
                : `<polygon points="${cx},${baseY - 2} ${cx + 12},${baseY + 3.5} ${cx},${baseY + 9} ${cx - 12},${baseY + 3.5}" fill="rgba(148,163,184,0.28)" stroke="rgba(255,255,255,0.45)" stroke-width="0.9"/>`
            }
            ${showStar ? `
                <path class="kw-star" d="M${cx} ${Math.max(7, capY - 7)} L${cx + 2} ${Math.max(2, capY - 12)} L${cx + 4} ${Math.max(7, capY - 7)} L${cx + 9} ${Math.max(9, capY - 5)} L${cx + 4} ${Math.max(11, capY - 3)} L${cx + 2} ${Math.max(16, capY + 2)} L${cx} ${Math.max(11, capY - 3)} L${cx - 5} ${Math.max(9, capY - 5)} Z" fill="#fde047"/>
            ` : ""}
            ${badgeText ? `
                <g class="bc-iso-badge-pop" transform="translate(${cx}, ${Math.max(11, capY)})">
                    <rect x="-15" y="-8.5" width="30" height="16" rx="8" fill="${badgeColor}" stroke="#ffffff" stroke-width="1.4"/>
                    <text x="0" y="3" text-anchor="middle" font-size="8.5" font-weight="900" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(badgeText)}</text>
                </g>
            ` : ""}
        </svg>
    `;
}

function renderIsoChartsStageHtml(ds, { unit, sleepGoal, period }) {
    const buckets = ds.buckets || [];
    const lastActiveIdx = (() => {
        for (let i = buckets.length - 1; i >= 0; i--) {
            if (buckets[i].nightHrs > 0 || buckets[i].napHrs > 0 || buckets[i].milkOz > 0 || buckets[i].wet > 0 || buckets[i].dirty > 0) {
                return i;
            }
        }
        return Math.max(0, buckets.length - 1);
    })();

    const maxSleep = Math.max(sleepGoal.max || 14, ...buckets.map((b) => b.nightHrs + b.napHrs), 1);
    const maxMilkOz = Math.max(8, ...buckets.map((b) => b.milkOz), 1);
    const maxDiapers = Math.max(8, ...buckets.map((b) => b.wet + b.dirty), 1);

    const activeB = buckets[lastActiveIdx] || buckets[0] || { label: "—", nightHrs: 0, napHrs: 0, milkOz: 0, feedCount: 0, wet: 0, dirty: 0 };
    const totalSleepActive = Math.round((activeB.nightHrs + activeB.napHrs) * 10) / 10;

    return `
        <div class="space-y-5">

            <!-- 3D ISOMETRIC CHART 1: SLEEP & DAYTIME NAPS SKYLINE -->
            <section class="surface-card rounded-3xl p-5 space-y-3.5" style="background: linear-gradient(150deg, rgba(99,102,241,0.12), rgba(168,85,247,0.09), transparent 82%);">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-display font-extrabold text-base sm:text-lg flex items-center gap-2">
                            <span>🌙</span>
                            <span>3D Sleep &amp; Nap Skyline</span>
                        </h3>
                        <p class="text-[11px] muted-text">Stacked isometric Night + Nap towers${period === "quarter" ? " (daily avg/wk)" : ""} • ⭐ marks days hitting ${sleepGoal.min}h+ goal</p>
                    </div>
                    <div class="flex items-center gap-2 text-[10.5px] font-bold">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card"><span class="w-2.5 h-2.5 rounded-sm bg-indigo-500"></span>Night</span>
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card"><span class="w-2.5 h-2.5 rounded-sm bg-fuchsia-400"></span>Naps</span>
                    </div>
                </div>

                <div id="bc-iso-sleep-inspector" class="bc-iso-inspector subtle-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="font-extrabold">✨ ${escapeHtml(activeB.label)}</span>
                    <div class="flex flex-wrap items-center gap-2 font-bold">
                        <span class="text-indigo-600 dark:text-indigo-300">🌌 Night ${activeB.nightHrs}h</span>
                        <span class="text-fuchsia-600 dark:text-fuchsia-300">☁️ Naps ${activeB.napHrs}h</span>
                        <span class="px-2 py-0.5 rounded-full app-pill">Total ${totalSleepActive}h</span>
                    </div>
                </div>

                <div class="bc-iso-stage bc-iso-stage-sleep">
                    <div class="bc-iso-scroll">
                        ${buckets.map((b, i) => {
                            const total = Math.round((b.nightHrs + b.napHrs) * 10) / 10;
                            const hNight = b.nightHrs > 0 ? Math.max(10, Math.round((b.nightHrs / maxSleep) * 86)) : 0;
                            const hNap = b.napHrs > 0 ? Math.max(9, Math.round((b.napHrs / maxSleep) * 86)) : 0;
                            const hitGoal = total >= (sleepGoal.min || 11);
                            return `
                                <button
                                    type="button"
                                    data-iso-group="sleep"
                                    data-iso-idx="${i}"
                                    data-iso-label="${escapeHtml(b.label)}"
                                    data-iso-detail="${escapeHtml(`🌌 Night ${b.nightHrs}h|☁️ Naps ${b.napHrs}h|Total ${total}h`)}"
                                    class="bc-iso-col ${i === lastActiveIdx ? "is-selected" : ""}"
                                    title="${escapeHtml(`${b.label}: ${b.nightHrs}h night + ${b.napHrs}h naps = ${total}h`)}"
                                >
                                    <span class="text-[10px] font-extrabold ${total > 0 ? "text-indigo-600 dark:text-indigo-300" : "muted-text"}">${total > 0 ? `${total}h` : "—"}</span>
                                    ${renderIsoStackedTowerSvg({
                                        segments: [
                                            { h: hNight, top: "#a5b4fc", left: "#6366f1", right: "#4338ca" },
                                            { h: hNap,   top: "#f5d0fe", left: "#d946ef", right: "#a21caf" }
                                        ],
                                        showStar: hitGoal,
                                        delayIdx: i
                                    })}
                                    <span class="text-[10px] font-extrabold truncate max-w-[54px]">${escapeHtml(b.shortLabel)}</span>
                                </button>
                            `;
                        }).join("")}
                    </div>
                </div>
            </section>

            <!-- 3D ISOMETRIC CHARTS 2 & 3 SIDE-BY-SIDE ON DESKTOP -->
            <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">

                <!-- 3D ISOMETRIC CHART 2: MILK VOLUME & FEEDS PAVILION -->
                <section class="surface-card rounded-3xl p-5 space-y-3.5" style="background: linear-gradient(150deg, rgba(251,191,36,0.12), rgba(244,114,182,0.09), transparent 82%);">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-display font-extrabold text-base flex items-center gap-2">
                                <span>🍼</span>
                                <span>3D Milk &amp; Feeds Pavilion</span>
                            </h3>
                            <p class="text-[11px] muted-text">Golden milk towers (${unit}) with floating pink feed-count badges</p>
                        </div>
                        <div class="flex items-center gap-1.5 text-[10px] font-bold">
                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card"><span class="w-2 h-2 rounded-sm bg-amber-400"></span>${unit}</span>
                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card"><span class="w-2 h-2 rounded-full bg-pink-500"></span>Feeds</span>
                        </div>
                    </div>

                    <div id="bc-iso-feed-inspector" class="bc-iso-inspector subtle-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span class="font-extrabold">✨ ${escapeHtml(activeB.label)}</span>
                        <div class="flex items-center gap-2 font-bold">
                            <span class="text-amber-600 dark:text-amber-300">🍼 ${escapeHtml(formatMilkVolume(activeB.milkOz, unit))}</span>
                            <span class="px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-600 dark:text-pink-300">${activeB.feedCount} feed${activeB.feedCount === 1 ? "" : "s"}</span>
                        </div>
                    </div>

                    <div class="bc-iso-stage bc-iso-stage-milk">
                        <div class="bc-iso-scroll">
                            ${buckets.map((b, i) => {
                                const hMilk = b.milkOz > 0 ? Math.max(12, Math.round((b.milkOz / maxMilkOz) * 84)) : 0;
                                const dispVol = unit === "mL" ? `${ozToMl(b.milkOz)}` : `${b.milkOz}`;
                                return `
                                    <button
                                        type="button"
                                        data-iso-group="feed"
                                        data-iso-idx="${i}"
                                        data-iso-label="${escapeHtml(b.label)}"
                                        data-iso-detail="${escapeHtml(`🍼 ${formatMilkVolume(b.milkOz, unit)}|${b.feedCount} feed${b.feedCount === 1 ? "" : "s"}`)}"
                                        class="bc-iso-col ${i === lastActiveIdx ? "is-selected" : ""}"
                                        title="${escapeHtml(`${b.label}: ${formatMilkVolume(b.milkOz, unit)} across ${b.feedCount} feeds`)}"
                                    >
                                        <span class="text-[10px] font-extrabold ${b.milkOz > 0 ? "text-amber-600 dark:text-amber-300" : "muted-text"}">${b.milkOz > 0 ? dispVol : "—"}</span>
                                        ${renderIsoStackedTowerSvg({
                                            segments: [
                                                { h: hMilk, top: "#fef08a", left: "#fbbf24", right: "#d97706" }
                                            ],
                                            badgeText: b.feedCount > 0 ? `${b.feedCount}×` : "",
                                            badgeColor: "#ec4899",
                                            delayIdx: i
                                        })}
                                        <span class="text-[10px] font-extrabold truncate max-w-[54px]">${escapeHtml(b.shortLabel)}</span>
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    </div>
                </section>

                <!-- 3D ISOMETRIC CHART 3: DIAPER OUTPUT BLOCKS -->
                <section class="surface-card rounded-3xl p-5 space-y-3.5" style="background: linear-gradient(150deg, rgba(56,189,248,0.12), rgba(16,185,129,0.09), transparent 82%);">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-display font-extrabold text-base flex items-center gap-2">
                                <span>🧷</span>
                                <span>3D Diaper Balance Blocks</span>
                            </h3>
                            <p class="text-[11px] muted-text">Stacked Wet 💧 &amp; Dirty 💩 isometric cubes • ⭐ marks 6+ wet</p>
                        </div>
                        <div class="flex items-center gap-1.5 text-[10px] font-bold">
                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card"><span class="w-2 h-2 rounded-sm bg-sky-400"></span>Wet</span>
                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full subtle-card"><span class="w-2 h-2 rounded-sm bg-amber-500"></span>Dirty</span>
                        </div>
                    </div>

                    <div id="bc-iso-diaper-inspector" class="bc-iso-inspector subtle-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span class="font-extrabold">✨ ${escapeHtml(activeB.label)}</span>
                        <div class="flex items-center gap-2 font-bold">
                            <span class="text-sky-600 dark:text-sky-300">💧 ${activeB.wet} Wet</span>
                            <span class="text-amber-600 dark:text-amber-300">💩 ${activeB.dirty} Dirty</span>
                        </div>
                    </div>

                    <div class="bc-iso-stage bc-iso-stage-diaper">
                        <div class="bc-iso-scroll">
                            ${buckets.map((b, i) => {
                                const tot = Math.round((b.wet + b.dirty) * 10) / 10;
                                const hWet = b.wet > 0 ? Math.max(10, Math.round((b.wet / maxDiapers) * 84)) : 0;
                                const hDirty = b.dirty > 0 ? Math.max(9, Math.round((b.dirty / maxDiapers) * 84)) : 0;
                                return `
                                    <button
                                        type="button"
                                        data-iso-group="diaper"
                                        data-iso-idx="${i}"
                                        data-iso-label="${escapeHtml(b.label)}"
                                        data-iso-detail="${escapeHtml(`💧 ${b.wet} Wet|💩 ${b.dirty} Dirty`)}"
                                        class="bc-iso-col ${i === lastActiveIdx ? "is-selected" : ""}"
                                        title="${escapeHtml(`${b.label}: ${b.wet} wet, ${b.dirty} dirty`)}"
                                    >
                                        <span class="text-[10px] font-extrabold ${tot > 0 ? "text-sky-600 dark:text-sky-300" : "muted-text"}">${tot > 0 ? tot : "—"}</span>
                                        ${renderIsoStackedTowerSvg({
                                            segments: [
                                                { h: hWet,   top: "#bae6fd", left: "#38bdf8", right: "#0284c7" },
                                                { h: hDirty, top: "#fde68a", left: "#f59e0b", right: "#b45309" }
                                            ],
                                            showStar: b.wet >= 6,
                                            delayIdx: i
                                        })}
                                        <span class="text-[10px] font-extrabold truncate max-w-[54px]">${escapeHtml(b.shortLabel)}</span>
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    `;
}

function renderClassicChartsStageHtml({ unit, sleepGoal, period }) {
    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-display font-extrabold text-base flex items-center gap-2">
                            <span>🌙</span>
                            <span>Sleep &amp; Daytime Naps (Hours)</span>
                        </h3>
                        <p class="text-[11px] muted-text">Stacked night sleep + daytime naps${period === "quarter" ? " (daily avg per week)" : ""} with ${sleepGoal.min}h goal guide</p>
                    </div>
                    <div class="flex items-center gap-2 text-[10.5px] font-bold">
                        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>Night</span>
                        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-violet-400"></span>Naps</span>
                    </div>
                </div>
                <div class="relative h-64 w-full">
                    <canvas id="bc-chart-sleep"></canvas>
                </div>
            </section>

            <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-display font-extrabold text-base flex items-center gap-2">
                                <span>🍼</span>
                                <span>Milk Volume (${unit}) &amp; Feeds</span>
                            </h3>
                            <p class="text-[11px] muted-text">Daily milk intake bars with feed count trend line</p>
                        </div>
                        <div class="flex items-center gap-2 text-[10.5px] font-bold">
                            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-400"></span>${unit}</span>
                            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-pink-500"></span>Feeds</span>
                        </div>
                    </div>
                    <div class="relative h-60 w-full">
                        <canvas id="bc-chart-feeding"></canvas>
                    </div>
                </section>

                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-display font-extrabold text-base flex items-center gap-2">
                                <span>🧷</span>
                                <span>Diaper Output Balance</span>
                            </h3>
                            <p class="text-[11px] muted-text">Stacked Wet 💧 &amp; Dirty 💩 diapers to spot patterns</p>
                        </div>
                        <div class="flex items-center gap-2 text-[10.5px] font-bold">
                            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-sky-400"></span>Wet</span>
                            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span>Dirty</span>
                        </div>
                    </div>
                    <div class="relative h-60 w-full">
                        <canvas id="bc-chart-diapers"></canvas>
                    </div>
                </section>
            </div>
        </div>
    `;
}

export function renderBabyChartsTab(ctx) {
    const { profile, stage } = ctx;
    const period = babyStore.chartPeriod || "week";
    const offset = Number(babyStore.chartOffset) || 0;
    const unit = babyStore.volumeUnit;
    const dailyMilkGoalOz = getDailyMilkTargetOz(profile);
    const sleepGoal = stage.sleepGoal || { min: 11, max: 14 };

    const ds = buildBabyChartDataset(profile, period, offset);
    const periodSubtitle = period === "quarter"
        ? "Daily averages per week across 12 weeks"
        : period === "month"
            ? "30-day daily patterns & averages"
            : "7-day daily rhythm & averages";

    const sleepPct = sleepGoal.max > 0 ? Math.min(100, Math.round((ds.avgSleepHrs / sleepGoal.max) * 100)) : 50;
    const milkPct = dailyMilkGoalOz > 0 ? Math.min(100, Math.round((ds.avgMilkOz / dailyMilkGoalOz) * 100)) : 50;

    const insights = [];
    if (ds.avgSleepHrs > 0) {
        const inRange = ds.avgSleepHrs >= sleepGoal.min && ds.avgSleepHrs <= sleepGoal.max + 1;
        insights.push({
            icon: "🌙",
            tone: inRange ? "freshness-pill freshness-fresh" : "freshness-pill freshness-soon",
            text: inRange
                ? `Sleep rhythm is right in ${profile.name}'s ${sleepGoal.min}–${sleepGoal.max}h target (${ds.avgSleepHrs}h/day avg).`
                : `Averaging ${ds.avgSleepHrs}h/day vs. typical ${sleepGoal.min}–${sleepGoal.max}h goal for this stage.`
        });
    }
    if (ds.avgWetPerDay > 0) {
        insights.push({
            icon: "💧",
            tone: ds.avgWetPerDay >= 6 ? "freshness-pill freshness-fresh" : "bought-pill",
            text: ds.avgWetPerDay >= 6
                ? `Great hydration cue: averaging ${ds.avgWetPerDay} wet diapers per logged day.`
                : `Averaging ${ds.avgWetPerDay} wet & ${ds.avgDirtyPerDay} dirty diapers per logged day.`
        });
    }
    if (ds.avgMilkOz > 0) {
        const pct = Math.round((ds.avgMilkOz / Math.max(1, dailyMilkGoalOz)) * 100);
        insights.push({
            icon: "🍼",
            tone: pct >= 80 ? "freshness-pill freshness-fresh" : "bought-pill",
            text: `Feeding pace averages ${formatMilkVolume(ds.avgMilkOz, unit)}/day across ${ds.avgFeedsPerDay} feeds (${pct}% of daily goal).`
        });
    }

    return `
        <div class="space-y-5">

            <!-- Period Switcher, Visual Style Toggle & Range Navigator -->
            <section class="surface-card rounded-3xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5" style="background: linear-gradient(135deg, rgba(139,92,246,0.14), rgba(244,114,182,0.12), rgba(56,189,248,0.12));">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("sparkles", { size: "md" })}
                    </div>
                    <div>
                        <h2 class="font-display font-extrabold text-lg sm:text-xl tracking-tight">
                            ${escapeHtml(profile.name)}'s 3D Growth &amp; Rhythm Insights
                        </h2>
                        <p class="text-xs muted-text">${escapeHtml(periodSubtitle)} • ${ds.loggedDaysCount} of ${ds.spanDays} days logged</p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <div class="subtab-bar">
                        <button type="button" data-bc-chart-period="week" class="subtab-btn !py-1.5 !px-3 !text-xs ${period === "week" ? "active font-bold" : ""}">Weekly (7d)</button>
                        <button type="button" data-bc-chart-period="month" class="subtab-btn !py-1.5 !px-3 !text-xs ${period === "month" ? "active font-bold" : ""}">Monthly (30d)</button>
                        <button type="button" data-bc-chart-period="quarter" class="subtab-btn !py-1.5 !px-3 !text-xs ${period === "quarter" ? "active font-bold" : ""}">3 Months</button>
                    </div>

                    <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                        <button type="button" data-bc-chart-mode="iso" class="px-3 py-1 rounded-full transition-all cursor-pointer ${chartsVisualMode === "iso" ? "btn-primary" : "muted-text"}">🏙️ 3D Isometric</button>
                        <button type="button" data-bc-chart-mode="classic" class="px-3 py-1 rounded-full transition-all cursor-pointer ${chartsVisualMode === "classic" ? "btn-primary" : "muted-text"}">📊 Classic</button>
                    </div>

                    <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                        <button type="button" id="bc-chart-prev" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Period">‹</button>
                        <button type="button" id="bc-chart-reset" class="text-xs font-extrabold px-2.5 py-1 rounded-full hover:bg-white/15 transition-colors" title="Jump to latest period">${escapeHtml(ds.rangeLabel)}</button>
                        <button type="button" id="bc-chart-next" class="icon-btn w-8 h-8 rounded-full font-bold disabled:opacity-35" title="Next Period" ${offset >= 0 ? "disabled" : ""}>›</button>
                    </div>
                </div>
            </section>

            <!-- 4 Animated 3D Isometric KPI Cards -->
            <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">
                <article class="bc-iso-kpi-card bc-3d-card bento-metric-orb p-4 flex items-center gap-3 h-full" style="--bc-i: 0; background: linear-gradient(145deg, rgba(139,92,246,0.18), rgba(99,102,241,0.08), transparent 80%);">
                    ${renderIsoSleepMoonArt(sleepPct)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">🌙 Avg Sleep</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-600 dark:text-violet-300 flex-shrink-0">${sleepGoal.min}–${sleepGoal.max}h</span>
                        </div>
                        <p class="font-display text-xl font-extrabold leading-tight">${ds.avgSleepHrs > 0 ? `${ds.avgSleepHrs} hrs` : "—"}</p>
                        <p class="text-[10.5px] muted-text truncate">~${ds.avgNapHrs}h daytime naps/d</p>
                    </div>
                </article>

                <article class="bc-iso-kpi-card bc-3d-card bento-metric-orb p-4 flex items-center gap-3 h-full" style="--bc-i: 1; background: linear-gradient(145deg, rgba(244,114,182,0.18), rgba(251,191,36,0.10), transparent 80%);">
                    ${renderIsoMilkCubeArt(milkPct)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">🍼 Avg Milk</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-600 dark:text-pink-300 flex-shrink-0">${ds.avgFeedsPerDay}/d</span>
                        </div>
                        <p class="font-display text-xl font-extrabold leading-tight truncate">${ds.avgMilkOz > 0 ? escapeHtml(formatMilkVolume(ds.avgMilkOz, unit)) : "—"}</p>
                        <p class="text-[10.5px] muted-text truncate">Goal: ${escapeHtml(formatMilkVolume(dailyMilkGoalOz, unit))}</p>
                    </div>
                </article>

                <article class="bc-iso-kpi-card bc-3d-card bento-metric-orb p-4 flex items-center gap-3 h-full" style="--bc-i: 2; background: linear-gradient(145deg, rgba(56,189,248,0.18), rgba(16,185,129,0.10), transparent 80%);">
                    ${renderIsoDiaperPrismArt(ds.avgWetPerDay, ds.avgDirtyPerDay)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">🧷 Diapers</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${ds.avgWetPerDay >= 6 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-sky-500/20 text-sky-600 dark:text-sky-300"}">${ds.avgWetPerDay >= 6 ? "Hydrated ✓" : "Daily Avg"}</span>
                        </div>
                        <p class="font-display text-xl font-extrabold leading-tight">
                            <span class="text-sky-500">💧 ${ds.avgWetPerDay}</span>
                            <span class="text-amber-500 ml-1.5">💩 ${ds.avgDirtyPerDay}</span>
                        </p>
                        <p class="text-[10.5px] muted-text truncate">Per logged day</p>
                    </div>
                </article>

                <article class="bc-iso-kpi-card bc-3d-card bento-metric-orb p-4 flex items-center gap-3 h-full" style="--bc-i: 3; background: linear-gradient(145deg, rgba(251,191,36,0.18), rgba(168,85,247,0.08), transparent 80%);">
                    ${renderIsoNapCloudArt()}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">☁️ Nap Quality</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 flex-shrink-0">${ds.totalNaps} naps</span>
                        </div>
                        <p class="font-display text-xl font-extrabold leading-tight">${ds.longestNapMins > 0 ? `${ds.longestNapMins}m` : "—"} <span class="text-[11px] font-bold muted-text">best</span></p>
                        <p class="text-[10.5px] muted-text truncate">${ds.avgNapMins > 0 ? `Avg stretch: ${ds.avgNapMins} min` : "Log naps to track"}</p>
                    </div>
                </article>
            </section>

            <!-- Playful Specialist Highlights -->
            ${insights.length > 0 ? `
                <section class="surface-card rounded-3xl p-4 flex flex-wrap items-center gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider muted-text mr-1">✨ Care Highlights:</span>
                    ${insights.map((ins) => `
                        <span class="${ins.tone} !text-[11px] !py-1 !px-3 inline-flex items-center gap-1.5">
                            <span>${ins.icon}</span>
                            <span>${escapeHtml(ins.text)}</span>
                        </span>
                    `).join("")}
                </section>
            ` : ""}

            <!-- 3D Isometric OR Classic Chart.js Workspace -->
            ${ds.loggedDaysCount === 0 ? `
                <section class="surface-card rounded-3xl p-10 text-center space-y-3">
                    <div class="flex justify-center">${renderKawaiiIcon("baby-care", { size: "xl" })}</div>
                    <h3 class="font-display font-extrabold text-lg">No care logs in ${escapeHtml(ds.rangeLabel)} yet</h3>
                    <p class="text-xs muted-text max-w-md mx-auto">Log feeds, naps, night sleep, or diapers in <strong>Care Studio</strong> and your animated 3D Isometric Sleep, Milk, and Diaper skylines will rise automatically.</p>
                    <button type="button" data-bc-subtab="studio" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">🍼 Go to Care Studio</button>
                </section>
            ` : `
                <div id="bc-charts-visual-mount">
                    ${chartsVisualMode === "classic"
                        ? renderClassicChartsStageHtml({ unit, sleepGoal, period })
                        : renderIsoChartsStageHtml(ds, { unit, sleepGoal, period })
                    }
                </div>
            `}
        </div>
    `;
}

function bindIsoTowerInspectors(mount) {
    if (!mount) return;
    mount.querySelectorAll("[data-iso-group]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const group = btn.dataset.isoGroup;
            const label = btn.dataset.isoLabel || "";
            const parts = String(btn.dataset.isoDetail || "").split("|").filter(Boolean);

            mount.querySelectorAll(`[data-iso-group="${group}"]`).forEach((b) => {
                b.classList.toggle("is-selected", b === btn);
            });

            const inspector = mount.querySelector(`#bc-iso-${group}-inspector`);
            if (inspector) {
                inspector.innerHTML = `
                    <span class="font-extrabold">✨ ${escapeHtml(label)}</span>
                    <div class="flex flex-wrap items-center gap-2 font-bold">
                        ${parts.map((p, i) => `
                            <span class="${i === parts.length - 1 ? "px-2 py-0.5 rounded-full app-pill" : ""}">${escapeHtml(p)}</span>
                        `).join("")}
                    </div>
                `;
            }
        });
    });

    // Smoothly scroll 30-day monthly skylines to the right (most recent days) on load
    mount.querySelectorAll(".bc-iso-stage").forEach((st) => {
        if (st.scrollWidth > st.clientWidth + 16) {
            st.scrollLeft = st.scrollWidth;
        }
    });
}

function mountClassicChartJs(mount, ds, { unit, sleepGoal, period }) {
    destroyBabyCharts();
    if (!mount || typeof window === "undefined" || !window.Chart) return;
    if (ds.loggedDaysCount === 0) return;

    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const tickColor = isDark ? "rgba(226, 232, 240, 0.78)" : "rgba(51, 65, 85, 0.78)";
    const gridColor = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.07)";
    const tooltipBg = isDark ? "rgba(15, 23, 42, 0.94)" : "rgba(255, 255, 255, 0.96)";
    const tooltipText = isDark ? "#f8fafc" : "#0f172a";

    const labels = ds.buckets.map((b) => b.label);
    const maxTicks = period === "month" ? 10 : 12;

    const baseOptions = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: tooltipBg,
                titleColor: tooltipText,
                bodyColor: tooltipText,
                borderColor: isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.12)",
                borderWidth: 1,
                padding: 10,
                cornerRadius: 14
            }
        }
    };

    const sleepCanvas = mount.querySelector("#bc-chart-sleep");
    if (sleepCanvas) {
        activeChartInstances.push(new window.Chart(sleepCanvas.getContext("2d"), {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Night Sleep (h)",
                        data: ds.buckets.map((b) => b.nightHrs),
                        backgroundColor: "rgba(99, 102, 241, 0.85)",
                        borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 6, bottomRight: 6 },
                        stack: "sleep",
                        maxBarThickness: 32
                    },
                    {
                        label: "Daytime Naps (h)",
                        data: ds.buckets.map((b) => b.napHrs),
                        backgroundColor: "rgba(192, 132, 252, 0.88)",
                        borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
                        stack: "sleep",
                        maxBarThickness: 32
                    },
                    {
                        type: "line",
                        label: `Target (${sleepGoal.min}h)`,
                        data: labels.map(() => sleepGoal.min),
                        borderColor: "rgba(251, 191, 36, 0.85)",
                        borderWidth: 2,
                        borderDash: [6, 5],
                        pointRadius: 0,
                        fill: false,
                        tension: 0
                    }
                ]
            },
            options: {
                ...baseOptions,
                scales: {
                    x: {
                        stacked: true,
                        grid: { display: false },
                        ticks: { color: tickColor, maxTicksLimit: maxTicks, font: { size: 11, weight: "600" } }
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        suggestedMax: Math.max(sleepGoal.max, 14),
                        grid: { color: gridColor },
                        ticks: { color: tickColor, font: { size: 11 }, callback: (v) => `${v}h` }
                    }
                }
            }
        }));
    }

    const feedCanvas = mount.querySelector("#bc-chart-feeding");
    if (feedCanvas) {
        const milkSeries = ds.buckets.map((b) => (unit === "mL" ? ozToMl(b.milkOz) : b.milkOz));
        activeChartInstances.push(new window.Chart(feedCanvas.getContext("2d"), {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: `Milk (${unit})`,
                        data: milkSeries,
                        backgroundColor: "rgba(251, 191, 36, 0.84)",
                        hoverBackgroundColor: "rgba(245, 158, 11, 0.95)",
                        borderRadius: 8,
                        yAxisID: "y",
                        maxBarThickness: 28
                    },
                    {
                        type: "line",
                        label: "Feeds",
                        data: ds.buckets.map((b) => b.feedCount),
                        borderColor: "#ec4899",
                        backgroundColor: "rgba(236, 72, 153, 0.16)",
                        borderWidth: 2.5,
                        pointRadius: period === "month" ? 2.5 : 4,
                        pointBackgroundColor: "#ec4899",
                        pointBorderColor: "#ffffff",
                        pointBorderWidth: 1.5,
                        tension: 0.35,
                        yAxisID: "y1"
                    }
                ]
            },
            options: {
                ...baseOptions,
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: tickColor, maxTicksLimit: maxTicks, font: { size: 10.5, weight: "600" } }
                    },
                    y: {
                        beginAtZero: true,
                        position: "left",
                        grid: { color: gridColor },
                        ticks: { color: tickColor, font: { size: 10.5 }, callback: (v) => `${v}${unit === "mL" ? "" : "oz"}` }
                    },
                    y1: {
                        beginAtZero: true,
                        position: "right",
                        grid: { drawOnChartArea: false },
                        ticks: { color: "#ec4899", font: { size: 10.5 }, precision: 0 }
                    }
                }
            }
        }));
    }

    const diaperCanvas = mount.querySelector("#bc-chart-diapers");
    if (diaperCanvas) {
        activeChartInstances.push(new window.Chart(diaperCanvas.getContext("2d"), {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Wet 💧",
                        data: ds.buckets.map((b) => b.wet),
                        backgroundColor: "rgba(56, 189, 248, 0.86)",
                        borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 6, bottomRight: 6 },
                        stack: "diapers",
                        maxBarThickness: 28
                    },
                    {
                        label: "Dirty 💩",
                        data: ds.buckets.map((b) => b.dirty),
                        backgroundColor: "rgba(245, 158, 11, 0.86)",
                        borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
                        stack: "diapers",
                        maxBarThickness: 28
                    }
                ]
            },
            options: {
                ...baseOptions,
                scales: {
                    x: {
                        stacked: true,
                        grid: { display: false },
                        ticks: { color: tickColor, maxTicksLimit: maxTicks, font: { size: 10.5, weight: "600" } }
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        suggestedMax: 8,
                        grid: { color: gridColor },
                        ticks: { color: tickColor, font: { size: 10.5 }, precision: 0 }
                    }
                }
            }
        }));
    }
}

export function mountBabyCharts(container, ctx) {
    destroyBabyCharts();
    if (!container) return;

    const { profile, stage } = ctx;
    const period = babyStore.chartPeriod || "week";
    const offset = Number(babyStore.chartOffset) || 0;
    const unit = babyStore.volumeUnit;
    const sleepGoal = stage.sleepGoal || { min: 11, max: 14 };
    const ds = buildBabyChartDataset(profile, period, offset);
    const mount = container.querySelector("#bc-charts-visual-mount");

    const syncModeStage = () => {
        if (!mount || ds.loggedDaysCount === 0) return;
        destroyBabyCharts();
        if (chartsVisualMode === "classic") {
            mount.innerHTML = renderClassicChartsStageHtml({ unit, sleepGoal, period });
            mountClassicChartJs(mount, ds, { unit, sleepGoal, period });
        } else {
            mount.innerHTML = renderIsoChartsStageHtml(ds, { unit, sleepGoal, period });
            bindIsoTowerInspectors(mount);
        }
    };

    // Bind 3D Isometric / Classic Charts mode switcher
    container.querySelectorAll("[data-bc-chart-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const nextMode = btn.dataset.bcChartMode === "classic" ? "classic" : "iso";
            if (chartsVisualMode === nextMode) return;
            chartsVisualMode = nextMode;
            container.querySelectorAll("[data-bc-chart-mode]").forEach((b) => {
                const isAct = b.dataset.bcChartMode === chartsVisualMode;
                b.className = `px-3 py-1 rounded-full transition-all cursor-pointer ${isAct ? "btn-primary" : "muted-text"}`;
            });
            syncModeStage();
        });
    });

    if (mount && ds.loggedDaysCount > 0) {
        if (chartsVisualMode === "classic") {
            mountClassicChartJs(mount, ds, { unit, sleepGoal, period });
        } else {
            bindIsoTowerInspectors(mount);
        }
    }
}
