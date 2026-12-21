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
// 4 ANIMATED 3D / ISOMETRIC HERO CHART CARDS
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
            <!-- Header + Day Switcher Strip -->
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

                <!-- Day-of-Week Selector Pills -->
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

            <!-- Compact Daily Story Summary Pills -->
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

            <!-- Sort & Filter Controls -->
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

            <!-- 24-Hour Visual Care Rhythm Bar -->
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
// TAB 3: CHARTS & INSIGHTS (WEEKLY / MONTHLY / 3-MONTH SPECIALIST ANALYTICS)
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

    // Build chart x-axis buckets (daily for week/month; 12 weekly averages for 3 months)
    const buckets = [];
    if (period === "quarter") {
        for (let w = 0; w < 12; w++) {
            const slice = dailyRecords.slice(w * 7, w * 7 + 7);
            const activeSlice = slice.filter((r) => r.hasAnyLog);
            const denom = Math.max(1, activeSlice.length);
            const firstDt = slice[0].dt;
            buckets.push({
                label: firstDt.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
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
            buckets.push({
                label,
                nightHrs: r.nightHrs,
                napHrs: r.napHrs,
                milkOz: r.milkOz,
                feedCount: r.feedCount,
                wet: r.wet,
                dirty: r.dirty
            });
        });
    }

    // Aggregate KPI metrics across days that actually have logs (so empty days don't skew pediatric averages)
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

            <!-- Period Switcher & Range Navigator -->
            <section class="surface-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5" style="background: linear-gradient(135deg, rgba(139,92,246,0.12), rgba(244,114,182,0.10), rgba(56,189,248,0.10));">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("sparkles", { size: "md" })}
                    </div>
                    <div>
                        <h2 class="font-display font-extrabold text-lg sm:text-xl tracking-tight">
                            ${escapeHtml(profile.name)}'s Growth &amp; Rhythm Charts
                        </h2>
                        <p class="text-xs muted-text">${escapeHtml(periodSubtitle)} • ${ds.loggedDaysCount} of ${ds.spanDays} days logged</p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <div class="subtab-bar">
                        <button type="button" data-bc-chart-period="week" class="subtab-btn !py-1.5 !px-3.5 !text-xs ${period === "week" ? "active font-bold" : ""}">Weekly (7d)</button>
                        <button type="button" data-bc-chart-period="month" class="subtab-btn !py-1.5 !px-3.5 !text-xs ${period === "month" ? "active font-bold" : ""}">Monthly (30d)</button>
                        <button type="button" data-bc-chart-period="quarter" class="subtab-btn !py-1.5 !px-3.5 !text-xs ${period === "quarter" ? "active font-bold" : ""}">3 Months</button>
                    </div>

                    <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                        <button type="button" id="bc-chart-prev" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Period">‹</button>
                        <button type="button" id="bc-chart-reset" class="text-xs font-extrabold px-2.5 py-1 rounded-full hover:bg-white/15 transition-colors" title="Jump to latest period">${escapeHtml(ds.rangeLabel)}</button>
                        <button type="button" id="bc-chart-next" class="icon-btn w-8 h-8 rounded-full font-bold disabled:opacity-35" title="Next Period" ${offset >= 0 ? "disabled" : ""}>›</button>
                    </div>
                </div>
            </section>

            <!-- 4 Pediatric Specialist KPI Summary Cards -->
            <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <article class="surface-card rounded-3xl p-4 space-y-1.5" style="background: linear-gradient(145deg, rgba(139,92,246,0.14), transparent 78%);">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">🌙 Avg Sleep / Day</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/18 text-violet-600 dark:text-violet-300">Goal ${sleepGoal.min}–${sleepGoal.max}h</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold">${ds.avgSleepHrs > 0 ? `${ds.avgSleepHrs} hrs` : "—"}</p>
                    <p class="text-[11px] muted-text">Includes ~${ds.avgNapHrs}h daytime naps/day</p>
                </article>

                <article class="surface-card rounded-3xl p-4 space-y-1.5" style="background: linear-gradient(145deg, rgba(244,114,182,0.14), transparent 78%);">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">🍼 Avg Milk / Day</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-pink-500/18 text-pink-600 dark:text-pink-300">${ds.avgFeedsPerDay} feeds/d</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold">${ds.avgMilkOz > 0 ? escapeHtml(formatMilkVolume(ds.avgMilkOz, unit)) : "—"}</p>
                    <p class="text-[11px] muted-text">Daily target: ${escapeHtml(formatMilkVolume(dailyMilkGoalOz, unit))}</p>
                </article>

                <article class="surface-card rounded-3xl p-4 space-y-1.5" style="background: linear-gradient(145deg, rgba(56,189,248,0.14), transparent 78%);">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">🧷 Avg Diapers / Day</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${ds.avgWetPerDay >= 6 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-sky-500/18 text-sky-600 dark:text-sky-300"}">${ds.avgWetPerDay >= 6 ? "Hydrated ✓" : "Wet / Dirty"}</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold">
                        <span class="text-sky-500">💧 ${ds.avgWetPerDay}</span>
                        <span class="text-amber-500 ml-2">💩 ${ds.avgDirtyPerDay}</span>
                    </p>
                    <p class="text-[11px] muted-text">Per logged day average</p>
                </article>

                <article class="surface-card rounded-3xl p-4 space-y-1.5" style="background: linear-gradient(145deg, rgba(251,191,36,0.14), transparent 78%);">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">☁️ Nap Quality</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">${ds.totalNaps} naps</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold">${ds.longestNapMins > 0 ? `${ds.longestNapMins}m` : "—"} <span class="text-xs font-bold muted-text">longest</span></p>
                    <p class="text-[11px] muted-text">${ds.avgNapMins > 0 ? `Avg nap length: ${ds.avgNapMins} min` : "Log naps to track stretches"}</p>
                </article>
            </section>

            <!-- Playful Specialist Summary Badges -->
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

            <!-- 3 Interactive Glassmorphic Charts -->
            ${ds.loggedDaysCount === 0 ? `
                <section class="surface-card rounded-3xl p-10 text-center space-y-3">
                    <div class="flex justify-center">${renderKawaiiIcon("baby-care", { size: "xl" })}</div>
                    <h3 class="font-display font-extrabold text-lg">No care logs in ${escapeHtml(ds.rangeLabel)} yet</h3>
                    <p class="text-xs muted-text max-w-md mx-auto">Log feeds, naps, night sleep, or diapers in <strong>Care Studio</strong> and your playful Sleep, Milk, and Diaper trend charts will populate automatically.</p>
                    <button type="button" data-bc-subtab="studio" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">🍼 Go to Care Studio</button>
                </section>
            ` : `
                <div class="space-y-5">
                    <!-- Chart 1: Sleep & Nap Hours (Full Width) -->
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

                    <!-- Chart 2 & Chart 3 Side-by-Side on Desktop -->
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
            `}
        </div>
    `;
}

export function mountBabyCharts(container, ctx) {
    destroyBabyCharts();
    if (!container || typeof window === "undefined" || !window.Chart) return;

    const { profile, stage } = ctx;
    const period = babyStore.chartPeriod || "week";
    const offset = Number(babyStore.chartOffset) || 0;
    const unit = babyStore.volumeUnit;
    const sleepGoal = stage.sleepGoal || { min: 11, max: 14 };
    const ds = buildBabyChartDataset(profile, period, offset);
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

    // 1. Sleep & Daytime Naps Chart
    const sleepCanvas = container.querySelector("#bc-chart-sleep");
    if (sleepCanvas) {
        const sleepChart = new window.Chart(sleepCanvas.getContext("2d"), {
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
        });
        activeChartInstances.push(sleepChart);
    }

    // 2. Feeding Volume & Feed Count Chart
    const feedCanvas = container.querySelector("#bc-chart-feeding");
    if (feedCanvas) {
        const milkSeries = ds.buckets.map((b) => (unit === "mL" ? ozToMl(b.milkOz) : b.milkOz));
        const feedChart = new window.Chart(feedCanvas.getContext("2d"), {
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
        });
        activeChartInstances.push(feedChart);
    }

    // 3. Diaper Output Chart (Wet vs. Dirty)
    const diaperCanvas = container.querySelector("#bc-chart-diapers");
    if (diaperCanvas) {
        const diaperChart = new window.Chart(diaperCanvas.getContext("2d"), {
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
        });
        activeChartInstances.push(diaperChart);
    }
}
