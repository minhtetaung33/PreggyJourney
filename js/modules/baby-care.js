import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import {
    estimateMealNutrition,
    resolveMealNutrition,
    getNutritionTargetsForProfile
} from "../data-catalog.js";

import {
    state,
    getProfileById,
    setActiveProfile,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatWeekRange,
    formatDateShort,
    formatTime12h,
    escapeHtml,
    canEditModule
} from "../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon
} from "../avatars.js";

import {
    BREAST_MILK_CATEGORY,
    BREAST_MILK_STORAGE_OPTIONS,
    DIAPER_TYPES,
    DIAPER_TEXTURES,
    DIAPER_COLORS,
    POTTY_OUTCOMES,
    TOP_9_ALLERGENS,
    LITTLE_MENU_CATALOG,
    EXTRA_FOOD_DIARY_TYPES,
    resolveProfileTrackers,
    resolveMealPlanSlot,
    hasBabyCareEnabled,
    ozToMl,
    mlToOz,
    formatMilkVolume,
    getDailyMilkTargetOz,
    computeBabyFeedsNutrition,
    computeNextNapEstimate,
    computeBreastMilkExpiry,
    formatBreastMilkTitle,
    evaluateMilkCombineBatch,
    splitMilkIntoBags
} from "../life-stage.js";

import { render3DNutritionPreviewBanner } from "../visual-charts.js";

const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_LABELS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const WEEK_DAYS = [
    { key: "monday",    short: "Mon", full: "Monday" },
    { key: "tuesday",   short: "Tue", full: "Tuesday" },
    { key: "wednesday", short: "Wed", full: "Wednesday" },
    { key: "thursday",  short: "Thu", full: "Thursday" },
    { key: "friday",    short: "Fri", full: "Friday" },
    { key: "saturday",  short: "Sat", full: "Saturday" },
    { key: "sunday",    short: "Sun", full: "Sunday" }
];
const NUTRIENT_KEYS = ["iron", "calcium", "folate", "fiber", "protein", "carbs"];
const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];

const MEAL_SLOTS_INFO = [
    { key: "breakfast", label: "Breakfast", catalogCat: "breakfast" },
    { key: "snackAM",   label: "AM Snack",  catalogCat: "snack" },
    { key: "lunch",     label: "Lunch",     catalogCat: "lunch" },
    { key: "snackPM",   label: "PM Snack",  catalogCat: "snack" },
    { key: "dinner",    label: "Dinner",    catalogCat: "dinner" }
];

let babyWeekDate = new Date();
let selectedDayOverride = null;
let activeFeedTab = "bottle";
let volumeUnit = "oz";
let bottleMilkKind = "Breast Milk";
let bottleOzDraft = 4;
let pumpSideMode = "Double";
let pumpStorageDest = "Fridge";
let pumpAutoInventory = true;
let pumpOzDraft = 4;
let diaperTextureDraft = "";
let diaperColorDraft = "";
let diaperCreamDraft = false;
let timelineFilter = "all";
let timelineSortOrder = "desc"; // "desc" (Latest first) | "asc" (Morning -> Night)
let chartUidSeq = 0;

let nursingInterval = null;
let nursingRunning = false;
let nursingActiveSide = "Left";
let nursingLeftSec = 0;
let nursingRightSec = 0;

let pumpInterval = null;
let pumpRunning = false;
let pumpElapsedSec = 0;

let napInterval = null;
let napRunning = false;
let napElapsedSec = 0;
let napStartedAtIso = "";

function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function getNowHHMM() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function getSelectedDateISO(dateObj = babyWeekDate, dayKey = getSelectedDayKey()) {
    const mondayIso = getWeekId(dateObj);
    const [y, m, d] = mondayIso.split("-").map(Number);
    const offset = Math.max(0, DAYS_ORDER.indexOf(dayKey));
    return getTodayISO(new Date(y, (m || 1) - 1, (d || 1) + offset));
}

function parseLocalDateISO(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return new Date();
    const [y, m, d] = String(isoDate).slice(0, 10).split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function resolveManualTimestamp(dateISO, hhmm) {
    const fallbackDate = getSelectedDateISO();
    const cleanDate = dateISO && /^\d{4}-\d{2}-\d{2}$/.test(dateISO) ? dateISO : fallbackDate;
    const cleanTime = hhmm && /^\d{2}:\d{2}/.test(hhmm) ? hhmm.slice(0, 5) : getNowHHMM();
    const [y, m, d] = cleanDate.split("-").map(Number);
    const [h, min] = cleanTime.split(":").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, h || 0, min || 0, 0, 0);
    return {
        dt,
        iso: dt.toISOString(),
        dateISO: cleanDate,
        hhmm: cleanTime,
        timeLabel: formatTime12h(cleanTime),
        weekId: getWeekId(dt),
        dayKey: getDayKey(dt)
    };
}

function shiftHHMM(hhmm, deltaMins) {
    const mins = hhmmToMinutes(hhmm);
    if (mins === null) return "";
    const wrapped = ((mins + deltaMins) % 1440 + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function focusViewOnTimestamp(ts) {
    if (!ts) return;
    const currentWeekId = getWeekId(babyWeekDate);
    const currentDayKey = getSelectedDayKey();
    if (ts.weekId !== currentWeekId || ts.dayKey !== currentDayKey) {
        babyWeekDate = new Date(ts.dt.getFullYear(), ts.dt.getMonth(), ts.dt.getDate(), 12, 0, 0);
        selectedDayOverride = ts.dayKey;
    }
}

function renderDateTimePickerRow({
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

function calcSleepHours(sleepStr, wakeStr) {
    if (!sleepStr || !wakeStr || !sleepStr.includes(":") || !wakeStr.includes(":")) return 0;
    const [sH, sM] = sleepStr.split(":").map(Number);
    const [wH, wM] = wakeStr.split(":").map(Number);
    const sDate = new Date(2026, 0, 1, sH, sM);
    const wDate = new Date(2026, 0, 1, wH, wM);
    if (wDate <= sDate) wDate.setDate(wDate.getDate() + 1);
    return Math.round(((wDate - sDate) / (1000 * 60 * 60)) * 10) / 10;
}

function calcDurationMinsBetween(startHHMM, endHHMM) {
    if (!startHHMM || !endHHMM || !startHHMM.includes(":") || !endHHMM.includes(":")) return 0;
    const [sH, sM] = startHHMM.split(":").map(Number);
    const [eH, eM] = endHHMM.split(":").map(Number);
    let diff = (eH * 60 + eM) - (sH * 60 + sM);
    if (diff <= 0) diff += 1440;
    return Math.min(720, Math.max(1, diff));
}

function isoToHHMM(isoStr) {
    if (!isoStr) return "";
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return "";
    return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

function isoToDateISO(isoStr) {
    if (!isoStr) return "";
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return "";
    return getTodayISO(dt);
}

function hhmmToMinutes(hhmm) {
    if (!hhmm || !String(hhmm).includes(":")) return null;
    const [h, m] = String(hhmm).split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
}

function getLatestWakeHHMM(napsList = [], existingWake = "") {
    let best = existingWake || "";
    let bestMins = hhmmToMinutes(best);
    (napsList || []).forEach((n) => {
        const end = n?.endTime || "";
        const m = hhmmToMinutes(end);
        if (m !== null && (bestMins === null || m >= bestMins)) {
            best = end;
            bestMins = m;
        }
    });
    return best;
}

function formatAgoLabel(isoStr) {
    if (!isoStr) return "";
    const ms = Date.now() - Date.parse(isoStr);
    if (Number.isNaN(ms) || ms < 0) return "just now";
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs < 24) return rem > 0 ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

export function cleanupBabyCareTimers() {
    if (nursingInterval) {
        clearInterval(nursingInterval);
        nursingInterval = null;
        nursingRunning = false;
    }
    if (pumpInterval) {
        clearInterval(pumpInterval);
        pumpInterval = null;
        pumpRunning = false;
    }
    if (napInterval) {
        clearInterval(napInterval);
        napInterval = null;
        napRunning = false;
    }
}

function getSelectedDayKey() {
    if (selectedDayOverride && DAYS_ORDER.includes(selectedDayOverride)) {
        return selectedDayOverride;
    }
    const viewingWeekId = getWeekId(babyWeekDate);
    const currentWeekId = getWeekId(new Date());
    return viewingWeekId === currentWeekId ? getDayKey(new Date()) : "monday";
}

function getBabyCareProfiles() {
    return (state.profiles || []).filter((p) => hasBabyCareEnabled(p));
}

function resolveFocusedBabyProfile() {
    const enabledProfiles = getBabyCareProfiles();
    if (state.activeProfileId && state.activeProfileId !== "all") {
        const active = getProfileById(state.activeProfileId);
        if (active && hasBabyCareEnabled(active)) return active;
    }
    return enabledProfiles[0] || null;
}

function getHealthDocMeta(profile, dateObj = babyWeekDate) {
    const profileId = profile?.id || "default";
    const weekId = getWeekId(dateObj);
    const docId = `${profileId}_${weekId}`;
    const data = state.healthLogs[docId] || {};
    return { profileId, weekId, docId, data };
}

async function saveBabyHealthPatch(profile, patch, dateObj = babyWeekDate) {
    if (!profile || !state.householdId || !state.userId) return;
    const { profileId, weekId, docId, data: existing } = getHealthDocMeta(profile, dateObj);
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    state.healthLogs[docId] = {
        ...existing,
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        ...patch
    };

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        ...patch,
        updatedAt: serverTimestamp()
    }, { merge: true });
}

export function getBreastMilkStashItems() {
    return (state.pantry || [])
        .filter((item) => item.category === BREAST_MILK_CATEGORY || item.isBreastMilk)
        .map((item) => {
            const pIso = item.pumpedAt || (item.boughtDate ? `${item.boughtDate}T12:00:00` : new Date().toISOString());
            const exp = computeBreastMilkExpiry(pIso, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
            const volOz = Number(item.volumeOz) || Number(item.quantity) || 0;
            return { ...item, _pumpedAt: pIso, _volOz: Math.round(volOz * 10) / 10, _exp: exp };
        })
        .sort((a, b) => {
            if (a._exp.isExpired !== b._exp.isExpired) return Number(a._exp.isExpired) - Number(b._exp.isExpired);
            if ((a.milkState === "thawed") !== (b.milkState === "thawed")) return a.milkState === "thawed" ? -1 : 1;
            return (a._pumpedAt || "").localeCompare(b._pumpedAt || "");
        });
}

function computeBabyNutritionSummary(profile, weekId, dayKey, logData) {
    const targets = getNutritionTargetsForProfile(profile);
    const totals = { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0, calories: 0 };

    const plan = state.mealPlans[weekId] || {};
    const customNutrients = plan.customNutrients || {};
    const dayCheckins = (logData.mealCheckins || {})[dayKey] || {};

    let plannedCount = 0;
    let eatenCount = 0;

    MEAL_SLOTS_INFO.forEach((slot) => {
        const resolved = resolveMealPlanSlot(plan, slot.key, dayKey, profile);
        const mealName = resolved.mealName;
        if (!mealName) return;
        plannedCount += 1;
        if (dayCheckins[slot.key]) eatenCount += 1;
        const info = resolveMealNutrition(mealName, {
            customNutrients,
            recipes: state.recipes,
            slot: slot.catalogCat,
            extraCatalog: ALL_LITTLE_CATALOG
        });
        totals.calories += Number(info.calories) || 0;
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(info.nutrients?.[k]) || 0;
        });
    });

    const diaryEntries = (logData.foodDiary || [])
        .map((entry, origIdx) => ({ ...entry, _origIdx: origIdx }))
        .filter((f) => f.dayKey === dayKey);

    diaryEntries.forEach((entry) => {
        const typeMeta = EXTRA_FOOD_DIARY_TYPES.find((t) => t.id.toLowerCase() === String(entry.mealType || "").toLowerCase());
        const est = estimateMealNutrition(entry.food || "", typeMeta?.slotHint || "snack");
        const cals = Number(entry.calories) > 0 ? Number(entry.calories) : est.calories;
        const nuts = entry.nutrients && typeof entry.nutrients === "object" ? entry.nutrients : est.nutrients;
        totals.calories += cals;
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(nuts[k]) || 0;
        });
    });

    const supps = (logData.dailySupplements || {})[dayKey] || [];
    supps.forEach((s) => {
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(s[k]) || 0;
        });
    });

    const dayFeeds = (logData.babyFeeds || {})[dayKey] || [];
    const milkStats = computeBabyFeedsNutrition(dayFeeds);
    if (milkStats.feedCount > 0) {
        totals.calories += milkStats.calories;
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(milkStats.nutrients?.[k]) || 0;
        });
    }

    const evalStatus = (val, goal) => {
        const pct = goal > 0 ? Math.min(100, Math.round((val / goal) * 100)) : 0;
        if (pct >= 80) return { status: "Good", pct, textClass: "text-emerald-500", barClass: "bg-emerald-500" };
        if (pct >= 40) return { status: "Okay", pct, textClass: "text-amber-500", barClass: "bg-amber-500" };
        return { status: "Low", pct, textClass: "text-rose-500", barClass: "bg-rose-500" };
    };

    const statusMap = {};
    NUTRIENT_KEYS.forEach((k) => {
        statusMap[k] = evalStatus(totals[k], targets[k]);
    });

    return {
        targets,
        totals,
        statusMap,
        plannedCount,
        eatenCount,
        diaryEntries,
        supps,
        milkStats
    };
}

// ============================================================================
// 4 ANIMATED 3D / ISOMETRIC HERO CHART CARDS
// ============================================================================

function renderMilkBottle3DCard({ milkStats, dailyMilkGoalOz, milkPct, lastFeed, dayKey }) {
    const uid = ++chartUidSeq;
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
                    ${escapeHtml(formatMilkVolume(milkStats.totalOz, volumeUnit))}
                    <span class="text-[11px] font-semibold muted-text">/ ${escapeHtml(formatMilkVolume(dailyMilkGoalOz, volumeUnit))}</span>
                </p>
                <p class="text-[10.5px] muted-text truncate">
                    ${lastFeed ? `Last: ${escapeHtml(lastFeed.timeLabel || formatAgoLabel(lastFeed.loggedAt))} • ${milkStats.feedCount} feed${milkStats.feedCount === 1 ? "" : "s"}` : "Ready for first feed"}
                </p>
            </div>
        </article>
    `;
}

function renderIsometricStash3DCard({ fridgeOz, freezerOz, stashCount }) {
    const uid = ++chartUidSeq;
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
                    ${escapeHtml(formatMilkVolume(totalOz, volumeUnit))}
                </p>
                <div class="flex flex-wrap gap-1 text-[10px] font-bold">
                    <span class="px-1.5 py-0.2 rounded-full subtle-card">❄️ ${escapeHtml(formatMilkVolume(fridgeOz, volumeUnit))}</span>
                    <span class="px-1.5 py-0.2 rounded-full subtle-card">🧊 ${escapeHtml(formatMilkVolume(freezerOz, volumeUnit))}</span>
                </div>
            </div>
        </article>
    `;
}

function renderDiaper3DCard({ wetCount, dirtyCount, dryCount, lastDiaper, dayKey }) {
    const uid = ++chartUidSeq;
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
    const uid = ++chartUidSeq;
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
// COMBINE & SPLIT BREAST MILK MODAL (SHARED WITH FOOD INVENTORY)
// ============================================================================

export function openCombineBreastMilkModal({ preferredUnit = "oz" } = {}) {
    const stash = getBreastMilkStashItems();
    const eligible = stash.filter((item) => !item._exp.isExpired && item.milkState !== "thawed" && item.storage !== "Freezer");

    if (eligible.length < 2) {
        openModal("✨ Combine Breast Milk Batches", `
            <div class="text-center space-y-4 py-3">
                <div class="flex justify-center">${renderProductIcon("baby", { size: "lg" })}</div>
                <div class="space-y-1.5">
                    <h3 class="font-display font-extrabold text-base">Need 2+ Chilled Fresh Batches</h3>
                    <p class="text-xs muted-text leading-relaxed">
                        You currently have <strong>${eligible.length}</strong> eligible chilled batch${eligible.length === 1 ? "" : "es"} in Food Inventory.
                        Per CDC rules, only fresh, non-expired Fridge or Counter milk can be combined (thawed or frozen batches are kept separate).
                    </p>
                </div>
                <button type="button" id="combine-close-only" class="btn-primary px-6 py-2.5 rounded-full text-xs font-bold">Got It</button>
            </div>
        `, {
            maxWidth: "max-w-md",
            onMount: (bodyEl) => {
                bodyEl.querySelector("#combine-close-only")?.addEventListener("click", closeModal);
            }
        });
        return;
    }

    const selectedIds = new Set(eligible.slice(0, Math.min(3, eligible.length)).map((x) => x.id));
    let destMode = "fridge";
    let bagSizeOz = 4;

    const renderBody = (bodyEl) => {
        const pickedItems = eligible.filter((x) => selectedIds.has(x.id));
        const evalRes = evaluateMilkCombineBatch(pickedItems);
        const bagsPreview = evalRes.valid && destMode === "split-freezer"
            ? splitMilkIntoBags(evalRes.totalOz, bagSizeOz)
            : [];

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <div class="subtle-card p-3 text-xs space-y-1 border-l-4 border-sky-400">
                    <p class="font-extrabold">🛡️ CDC / ABM Safe Combining Rules</p>
                    <p class="muted-text">• Chill freshly pumped warm milk before pouring into older cold milk.<br>• Combined batch always inherits the <strong>oldest pump date &amp; time</strong> (4-day fridge / 6-mo freezer).</p>
                </div>

                <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-1">
                    ${eligible.map((item) => {
                        const checked = selectedIds.has(item.id);
                        const dtStr = new Date(item._pumpedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
                        return `
                            <label class="subtle-card px-3 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer ${checked ? "ring-1 ring-pink-400/65" : ""}">
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <input type="checkbox" class="app-checkbox combine-pick-cb" value="${escapeHtml(item.id)}" ${checked ? "checked" : ""}>
                                    ${renderProductIcon("baby", { size: "sm" })}
                                    <div class="min-w-0">
                                        <p class="text-xs font-bold truncate">${escapeHtml(item.name)}</p>
                                        <p class="text-[10.5px] muted-text">${escapeHtml(dtStr)} • ${escapeHtml(item.storage || "Fridge")} • ⏳ ${escapeHtml(item._exp.countdownLabel)}</p>
                                    </div>
                                </div>
                                <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(formatMilkVolume(item._volOz, preferredUnit))}</span>
                            </label>
                        `;
                    }).join("")}
                </div>

                ${evalRes.valid ? `
                    <div class="liquid-gold-summary p-3.5 rounded-2xl space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-xs font-extrabold">✨ Combined Total (${pickedItems.length} batches)</span>
                            <span class="font-display text-lg font-extrabold text-amber-600 dark:text-amber-300">${evalRes.totalOz} oz <span class="text-xs font-semibold muted-text">(${ozToMl(evalRes.totalOz)} mL)</span></span>
                        </div>
                        <p class="text-[11px] font-semibold">
                            🕒 Oldest Milk Date (Inherited): <strong>${escapeHtml(evalRes.oldestLabel)}</strong>
                        </p>
                        ${evalRes.needsCoolFirstWarning ? `
                            <div class="p-2 rounded-xl bg-amber-500/18 border border-amber-400/45 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                                ❄️ Cool-First Tip: At least one selected batch was pumped under 2 hours ago—make sure it is chilled in the fridge before mixing into colder milk!
                            </div>
                        ` : ""}
                    </div>

                    <div class="space-y-2">
                        <p class="text-xs font-extrabold muted-text">Choose Destination</p>
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button type="button" data-comb-dest="fridge" class="subtle-card p-2.5 text-left ${destMode === "fridge" ? "ring-2 ring-sky-400 bg-sky-500/15" : ""}">
                                <p class="text-xs font-extrabold">❄️ Fridge Pitcher</p>
                                <p class="text-[10px] muted-text mt-0.5">1 container • Exp ${escapeHtml(formatDateShort(evalRes.fridgeExpiry.expiryDate))}</p>
                            </button>
                            <button type="button" data-comb-dest="freezer" class="subtle-card p-2.5 text-left ${destMode === "freezer" ? "ring-2 ring-indigo-400 bg-indigo-500/15" : ""}">
                                <p class="text-xs font-extrabold">🧊 1 Freezer Bag</p>
                                <p class="text-[10px] muted-text mt-0.5">Best by ${escapeHtml(formatDateShort(evalRes.freezerExpiry.expiryDate))}</p>
                            </button>
                            <button type="button" data-comb-dest="split-freezer" class="subtle-card p-2.5 text-left ${destMode === "split-freezer" ? "ring-2 ring-pink-400 bg-pink-500/15" : ""}">
                                <p class="text-xs font-extrabold">🧊✨ Split Into Bags</p>
                                <p class="text-[10px] muted-text mt-0.5">Zero-waste portions!</p>
                            </button>
                        </div>

                        ${destMode === "split-freezer" ? `
                            <div class="subtle-card p-3 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <span class="text-[11px] font-bold muted-text">Bag Size (oz each):</span>
                                    <div class="flex flex-wrap gap-1.5">
                                        ${[2, 3, 4, 5, 6].map((sz) => `
                                            <button type="button" data-bag-size="${sz}" class="duration-chip-btn ${bagSizeOz === sz ? "active" : ""}">${sz} oz</button>
                                        `).join("")}
                                    </div>
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span class="text-[10.5px] font-bold muted-text">Will create ${bagsPreview.length} freezer bag${bagsPreview.length === 1 ? "" : "s"}:</span>
                                    ${bagsPreview.map((oz, i) => `
                                        <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-500/18 text-indigo-700 dark:text-indigo-200 border border-indigo-400/40">
                                            🧊 Bag ${i + 1}: ${oz} oz
                                        </span>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}
                    </div>
                ` : `
                    <div class="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/45 text-xs font-bold text-rose-600 dark:text-rose-300">
                        ⚠️ ${escapeHtml(evalRes.reason)}
                    </div>
                `}

                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="combine-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="button" id="combine-confirm-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm" ${evalRes.valid ? "" : "disabled"}>
                        ${destMode === "split-freezer" ? `Create ${bagsPreview.length} Freezer Bags` : "Combine Batches ✨"}
                    </button>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll(".combine-pick-cb").forEach((cb) => {
            cb.addEventListener("change", () => {
                if (cb.checked) selectedIds.add(cb.value);
                else selectedIds.delete(cb.value);
                renderBody(bodyEl);
            });
        });

        bodyEl.querySelectorAll("[data-comb-dest]").forEach((btn) => {
            btn.addEventListener("click", () => {
                destMode = btn.dataset.combDest;
                renderBody(bodyEl);
            });
        });

        bodyEl.querySelectorAll("[data-bag-size]").forEach((btn) => {
            btn.addEventListener("click", () => {
                bagSizeOz = Number(btn.dataset.bagSize) || 4;
                renderBody(bodyEl);
            });
        });

        bodyEl.querySelector("#combine-cancel-btn")?.addEventListener("click", closeModal);

        bodyEl.querySelector("#combine-confirm-btn")?.addEventListener("click", async (e) => {
            if (!evalRes.valid || !state.householdId) return;
            const sourceLogLines = pickedItems
                .map((it) => `• ${new Date(it._pumpedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} (${it._volOz} oz)`)
                .join("\n");
            const profileId = pickedItems[0]?.profileId || "";
            const boughtDate = evalRes.oldestPumpedAt.slice(0, 10);

            if (destMode === "split-freezer") {
                const exp = evalRes.freezerExpiry;
                await Promise.all(bagsPreview.map((bagOz, idx) => {
                    const title = formatBreastMilkTitle({
                        pumpedAtIso: evalRes.oldestPumpedAt,
                        volumeOz: bagOz,
                        unit: preferredUnit,
                        bagIndex: idx + 1,
                        bagTotal: bagsPreview.length
                    });
                    return addDoc(householdCol(state.householdId, "pantry"), {
                        name: title,
                        category: BREAST_MILK_CATEGORY,
                        isBreastMilk: true,
                        storage: "Freezer",
                        milkState: "frozen",
                        quantity: 1,
                        unit: "bag",
                        volumeOz: bagOz,
                        volumeUnit: preferredUnit,
                        pumpedAt: evalRes.oldestPumpedAt,
                        boughtDate,
                        expiryDate: exp.expiryDate,
                        expiryIso: exp.expiryIso,
                        profileId,
                        productIcon: "baby",
                        notes: `Split from ${pickedItems.length} combined batches (${evalRes.totalOz} oz total):\n${sourceLogLines}`,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }));
            } else {
                const isFreezer = destMode === "freezer";
                const exp = isFreezer ? evalRes.freezerExpiry : evalRes.fridgeExpiry;
                const title = formatBreastMilkTitle({
                    pumpedAtIso: evalRes.oldestPumpedAt,
                    volumeOz: evalRes.totalOz,
                    unit: preferredUnit,
                    batchCount: pickedItems.length
                });
                await addDoc(householdCol(state.householdId, "pantry"), {
                    name: title,
                    category: BREAST_MILK_CATEGORY,
                    isBreastMilk: true,
                    storage: isFreezer ? "Freezer" : "Fridge",
                    milkState: isFreezer ? "frozen" : "fresh",
                    quantity: 1,
                    unit: isFreezer ? "bag" : "pitcher",
                    volumeOz: evalRes.totalOz,
                    volumeUnit: preferredUnit,
                    pumpedAt: evalRes.oldestPumpedAt,
                    boughtDate,
                    expiryDate: exp.expiryDate,
                    expiryIso: exp.expiryIso,
                    profileId,
                    productIcon: "baby",
                    notes: `Combined ${pickedItems.length} sessions (oldest date inherited):\n${sourceLogLines}`,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            }

            await Promise.all(
                pickedItems.map((it) => deleteDoc(householdDocRef(state.householdId, "pantry", it.id)))
            );

            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            closeModal();
            showToast(
                destMode === "split-freezer"
                    ? `Split ${evalRes.totalOz} oz into ${bagsPreview.length} labeled freezer bags!`
                    : `Combined ${pickedItems.length} batches (${evalRes.totalOz} oz) safely!`,
                "success"
            );
        });
    };

    openModal("✨ Combine & Split Liquid Gold", `<div id="combine-milk-mount"></div>`, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => renderBody(bodyEl.querySelector("#combine-milk-mount") || bodyEl)
    });
}

function openUseFromStashModal(profile, onRefresh = null) {
    const stash = getBreastMilkStashItems().filter((it) => !it._exp.isExpired);
    if (stash.length === 0) {
        showToast("No fresh or frozen breast milk batches in Food Inventory yet.", "info");
        return;
    }

    let pickedId = stash[0].id;
    let useOz = Math.min(stash[0]._volOz, 4);
    let draftDate = getSelectedDateISO();
    let draftTime = getNowHHMM();

    const renderBody = (bodyEl) => {
        const picked = stash.find((x) => x.id === pickedId) || stash[0];
        bodyEl.innerHTML = `
            <div class="space-y-4">
                <p class="text-xs muted-text">Batches are sorted <strong>FIFO (Use First)</strong>—thawed &amp; oldest milk appear at the top.</p>
                <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-1">
                    ${stash.map((it, idx) => `
                        <button type="button" data-stash-pick="${escapeHtml(it.id)}" class="subtle-card w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 ${it.id === picked.id ? "ring-2 ring-pink-400" : ""}">
                            <div class="flex items-center gap-2.5 min-w-0">
                                ${renderProductIcon("baby", { size: "sm" })}
                                <div class="min-w-0">
                                    <p class="text-xs font-bold truncate">${idx === 0 ? "⭐ " : ""}${escapeHtml(it.name)}</p>
                                    <p class="text-[10.5px] muted-text">${escapeHtml(it.storage || "Fridge")}${it.milkState === "thawed" ? " • Thawed" : ""} • ⏳ ${escapeHtml(it._exp.countdownLabel)}</p>
                                </div>
                            </div>
                            <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(formatMilkVolume(it._volOz, volumeUnit))}</span>
                        </button>
                    `).join("")}
                </div>

                <div class="subtle-card p-3.5 space-y-3">
                    <div class="flex items-center justify-between text-xs font-bold">
                        <span>Amount to Feed ${escapeHtml(profile.name)} (oz)</span>
                        <span class="text-pink-500">Available: ${picked._volOz} oz</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <input type="number" step="0.25" min="0.25" max="${picked._volOz}" inputmode="decimal" id="stash-use-oz-inp" value="${useOz}" class="app-input flex-1 px-3 py-2 rounded-2xl text-sm font-bold">
                        <button type="button" id="stash-use-all-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">Use All (${picked._volOz} oz)</button>
                    </div>
                    ${renderDateTimePickerRow({
                        dateId: "stash-feed-date",
                        timeId: "stash-feed-time",
                        dateVal: draftDate,
                        timeVal: draftTime
                    })}
                </div>

                <div class="flex gap-2.5">
                    <button type="button" id="stash-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="button" id="stash-feed-confirm-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm">🍼 Feed &amp; Deduct</button>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-stash-pick]").forEach((btn) => {
            btn.addEventListener("click", () => {
                pickedId = btn.dataset.stashPick;
                const found = stash.find((x) => x.id === pickedId);
                if (found) useOz = found._volOz;
                renderBody(bodyEl);
            });
        });

        const ozInp = bodyEl.querySelector("#stash-use-oz-inp");
        ozInp?.addEventListener("input", () => {
            useOz = Math.max(0.25, Math.min(picked._volOz, parseFloat(ozInp.value) || 0.25));
        });

        bodyEl.querySelector("#stash-feed-date")?.addEventListener("change", (e) => { draftDate = e.target.value || draftDate; });
        bodyEl.querySelector("#stash-feed-time")?.addEventListener("change", (e) => { draftTime = e.target.value || draftTime; });
        bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
            draftDate = getTodayISO();
            draftTime = getNowHHMM();
            const dEl = bodyEl.querySelector("#stash-feed-date");
            const tEl = bodyEl.querySelector("#stash-feed-time");
            if (dEl) dEl.value = draftDate;
            if (tEl) tEl.value = draftTime;
        });

        bodyEl.querySelector("#stash-use-all-btn")?.addEventListener("click", () => {
            useOz = picked._volOz;
            if (ozInp) ozInp.value = String(picked._volOz);
        });

        bodyEl.querySelector("#stash-cancel-btn")?.addEventListener("click", closeModal);

        bodyEl.querySelector("#stash-feed-confirm-btn")?.addEventListener("click", async (e) => {
            const finalOz = Math.round(Math.max(0.25, Math.min(picked._volOz, parseFloat(ozInp?.value) || useOz)) * 100) / 100;
            const remaining = Math.round((picked._volOz - finalOz) * 10) / 10;
            const ts = resolveManualTimestamp(
                bodyEl.querySelector("#stash-feed-date")?.value || draftDate,
                bodyEl.querySelector("#stash-feed-time")?.value || draftTime
            );

            await logBabyFeedEntry(profile, {
                feedType: "bottle",
                milkKind: "Breast Milk (Stash)",
                volumeOz: finalOz,
                volumeMl: ozToMl(finalOz),
                notes: `From Liquid Gold Stash (${picked.storage || "Fridge"})`
            }, ts);

            if (remaining <= 0.1) {
                await deleteDoc(householdDocRef(state.householdId, "pantry", picked.id));
            } else {
                await updateDoc(householdDocRef(state.householdId, "pantry", picked.id), {
                    volumeOz: remaining,
                    name: formatBreastMilkTitle({ pumpedAtIso: picked._pumpedAt, volumeOz: remaining, unit: picked.volumeUnit || volumeUnit }),
                    updatedAt: serverTimestamp()
                });
            }

            focusViewOnTimestamp(ts);
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            closeModal();
            showToast(
                remaining <= 0.1
                    ? `Fed ${finalOz} oz at ${ts.timeLabel} & cleared empty batch!`
                    : `Fed ${finalOz} oz at ${ts.timeLabel} — ${remaining} oz left in stash!`,
                "success"
            );
            if (typeof onRefresh === "function") onRefresh();
        });
    };

    openModal("🍼 Feed from Liquid Gold Stash", `<div id="use-stash-mount"></div>`, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => renderBody(bodyEl.querySelector("#use-stash-mount") || bodyEl)
    });
}

// ============================================================================
// UNIFIED NIGHT SLEEP MODAL + FULL CROSS-DATE CARE ENTRY EDIT MODAL
// ============================================================================

function openNightSleepEditModal(profile, dayKey, logData, onRefresh = null) {
    const initWakeDate = getSelectedDateISO(babyWeekDate, dayKey);
    const getNightPairForWakeDate = (wakeDateISO) => {
        const dt = parseLocalDateISO(wakeDateISO);
        const wDayKey = getDayKey(dt);
        const wIdx = DAYS_ORDER.indexOf(wDayKey);
        const pKey = DAYS_ORDER[wIdx === 0 ? 6 : wIdx - 1];
        const { data: docData } = getHealthDocMeta(profile, dt);
        return { dt, wDayKey, pKey, docData, pair: (docData.sleep || {})[pKey] || { sleep: "", wake: "" } };
    };

    const initMeta = getNightPairForWakeDate(initWakeDate);

    openModal(`🌙 Night Sleep Log`, `
        <form id="bc-night-sleep-form" class="space-y-4">
            <p class="text-xs muted-text">Synced 1:1 with Health Hub's Sleep Monitor &amp; automatically feeds morning wake time into SweetSpot!</p>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">📅 Morning Wake Date</label>
                <input type="date" name="wakeDate" id="bc-ns-date" value="${escapeHtml(initWakeDate)}" required class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">🌙 Bedtime (Night Before)</label>
                    <input type="time" name="sleep" id="bc-ns-sleep" value="${escapeHtml(initMeta.pair.sleep || "")}" class="app-input w-full px-3 py-2.5 rounded-2xl text-sm font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">🌅 Morning Wake</label>
                    <input type="time" name="wake" id="bc-ns-wake" value="${escapeHtml(initMeta.pair.wake || "")}" class="app-input w-full px-3 py-2.5 rounded-2xl text-sm font-bold">
                </div>
            </div>
            <div class="flex gap-2.5">
                <button type="button" id="bc-ns-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Night Sleep</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-sm",
        onMount: (bodyEl) => {
            const dateInp = bodyEl.querySelector("#bc-ns-date");
            const sleepInp = bodyEl.querySelector("#bc-ns-sleep");
            const wakeInp = bodyEl.querySelector("#bc-ns-wake");

            dateInp?.addEventListener("change", () => {
                const next = getNightPairForWakeDate(dateInp.value || initWakeDate);
                if (sleepInp) sleepInp.value = next.pair.sleep || "";
                if (wakeInp) wakeInp.value = next.pair.wake || "";
            });

            bodyEl.querySelector("#bc-ns-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#bc-night-sleep-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const wakeDateISO = String(fd.get("wakeDate") || initWakeDate);
                const sleepVal = String(fd.get("sleep") || "");
                const wakeVal = String(fd.get("wake") || "");
                const target = getNightPairForWakeDate(wakeDateISO);
                const sleepMap = target.docData.sleep || {};
                const patch = {
                    sleep: { ...sleepMap, [target.pKey]: { sleep: sleepVal, wake: wakeVal } }
                };
                if (wakeVal && !((target.docData.lastWakeTime || {})[target.wDayKey])) {
                    patch.lastWakeTime = { ...(target.docData.lastWakeTime || {}), [target.wDayKey]: wakeVal };
                }
                await saveBabyHealthPatch(profile, patch, target.dt);
                focusViewOnTimestamp({ dt: target.dt, weekId: getWeekId(target.dt), dayKey: target.wDayKey });
                closeModal();
                showToast(`Night sleep saved for ${formatDateShort(wakeDateISO)} & synced!`, "success");
                if (typeof onRefresh === "function") onRefresh();
            });
        }
    });
}

async function moveOrUpdateDayArrayEntry({ profile, field, oldDateObj, oldDayKey, oldIdx, targetTs, updatedItem, extraSync }) {
    const { weekId: oldWeekId, data: oldDoc } = getHealthDocMeta(profile, oldDateObj);
    const sameBucket = oldWeekId === targetTs.weekId && oldDayKey === targetTs.dayKey;

    if (sameBucket) {
        const list = [...((oldDoc[field] || {})[oldDayKey] || [])];
        list[oldIdx] = updatedItem;
        const patch = { [field]: { ...(oldDoc[field] || {}), [oldDayKey]: list } };
        if (typeof extraSync === "function") Object.assign(patch, extraSync(oldDoc, oldDayKey, list));
        await saveBabyHealthPatch(profile, patch, oldDateObj);
        return;
    }

    const oldList = [...((oldDoc[field] || {})[oldDayKey] || [])];
    oldList.splice(oldIdx, 1);
    const oldPatch = { [field]: { ...(oldDoc[field] || {}), [oldDayKey]: oldList } };
    if (typeof extraSync === "function") Object.assign(oldPatch, extraSync(oldDoc, oldDayKey, oldList));
    await saveBabyHealthPatch(profile, oldPatch, oldDateObj);

    const { data: targetDoc } = getHealthDocMeta(profile, targetTs.dt);
    const targetList = [...((targetDoc[field] || {})[targetTs.dayKey] || [])];
    targetList.push(updatedItem);
    const targetPatch = { [field]: { ...(targetDoc[field] || {}), [targetTs.dayKey]: targetList } };
    if (typeof extraSync === "function") Object.assign(targetPatch, extraSync(targetDoc, targetTs.dayKey, targetList));
    await saveBabyHealthPatch(profile, targetPatch, targetTs.dt);

    focusViewOnTimestamp(targetTs);
}

function openEditCareEntryModal(profile, dayKey, logData, kind, entryIdx, onRefresh = null) {
    const selectedDateISO = getSelectedDateISO(babyWeekDate, dayKey);

    if (kind === "nightsleep") {
        openNightSleepEditModal(profile, dayKey, logData, onRefresh);
        return;
    }

    const feedHydrationSync = (docData, dk, feedList) => {
        const stats = computeBabyFeedsNutrition(feedList);
        const weekly = { ...(docData.weeklyLog || {}) };
        const curDay = weekly[dk] || {};
        return {
            weeklyLog: {
                ...weekly,
                [dk]: { ...curDay, waterIntake: Math.max(Number(curDay.waterIntake) || 0, stats.hydrationEquivalent) }
            }
        };
    };

    if (kind === "feed" || kind === "pump") {
        const list = [...((logData.babyFeeds || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        if (cur.feedType === "nursing") {
            openModal("✏️ Edit Nursing Session", `
                <form id="bc-edit-entry-form" class="space-y-3.5">
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Side</label>
                            <select name="side" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                                ${["Left", "Right", "Both"].map((s) => `<option value="${s}" ${(cur.side || "Both") === s ? "selected" : ""}>${s}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Duration (mins)</label>
                            <input type="number" name="durationMins" min="1" max="180" required value="${Number(cur.durationMins) || 10}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                        </div>
                    </div>
                    ${renderDateTimePickerRow({
                        dateId: "bc-ed-date",
                        timeId: "bc-ed-time",
                        dateVal: curDate,
                        timeVal: curHHMM
                    })}
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Notes</label>
                        <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional notes...">
                    </div>
                    <div class="flex gap-2.5 pt-1">
                        <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                        <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                    </div>
                </form>
            `, {
                maxWidth: "max-w-sm",
                onMount: (bodyEl) => {
                    bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                        bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                        bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                    });
                    bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                    bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                        e.preventDefault();
                        const fd = new FormData(e.target);
                        const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                        const updated = {
                            ...cur,
                            side: String(fd.get("side") || "Both"),
                            durationMins: Math.max(1, Number(fd.get("durationMins")) || 10),
                            notes: String(fd.get("notes") || "").trim(),
                            dateISO: ts.dateISO,
                            timeHHMM: ts.hhmm,
                            loggedAt: ts.iso,
                            timeLabel: ts.timeLabel
                        };
                        await moveOrUpdateDayArrayEntry({
                            profile,
                            field: "babyFeeds",
                            oldDateObj: babyWeekDate,
                            oldDayKey: dayKey,
                            oldIdx: entryIdx,
                            targetTs: ts,
                            updatedItem: updated,
                            extraSync: feedHydrationSync
                        });
                        closeModal();
                        showToast("Nursing session updated!", "success");
                        if (typeof onRefresh === "function") onRefresh();
                    });
                }
            });
            return;
        }

        const isPump = cur.feedType === "pumping";
        const initDisplayVol = volumeUnit === "mL" ? ozToMl(cur.volumeOz || 0) : (cur.volumeOz || 0);

        openModal(isPump ? "✏️ Edit Pumping Session" : "✏️ Edit Bottle Feed", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">${isPump ? "Pump Side" : "Milk Type"}</label>
                        ${isPump ? `
                            <select name="side" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                                ${["Double", "Left", "Right"].map((s) => `<option value="${s}" ${(cur.side || "Double") === s ? "selected" : ""}>${s}</option>`).join("")}
                            </select>
                        ` : `
                            <select name="milkKind" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                                ${["Breast Milk", "Breast Milk (Stash)", "Formula", "Whole Milk", "Mixed"].map((k) => `<option value="${k}" ${(cur.milkKind || "Breast Milk") === k ? "selected" : ""}>${k}</option>`).join("")}
                            </select>
                        `}
                    </div>
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Volume (${volumeUnit})</label>
                        <input type="number" step="${volumeUnit === "mL" ? "5" : "0.25"}" min="0.25" inputmode="decimal" name="vol" required value="${initDisplayVol}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                    </div>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                ${isPump ? `
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Storage</label>
                        <select name="storage" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                            ${["Counter", "Fridge", "Freezer"].map((st) => `<option value="${st}" ${(cur.storage || "Fridge") === st ? "selected" : ""}>${st}</option>`).join("")}
                        </select>
                    </div>
                ` : ""}
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Notes</label>
                    <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional notes">
                </div>
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const rawVol = parseFloat(fd.get("vol")) || 0;
                    const volOz = Math.round((volumeUnit === "mL" ? mlToOz(rawVol) : rawVol) * 100) / 100;
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                    const nextStorage = isPump ? String(fd.get("storage") || "Fridge") : "";

                    const updated = {
                        ...cur,
                        volumeOz: volOz,
                        volumeMl: ozToMl(volOz),
                        ...(isPump
                            ? { side: String(fd.get("side") || "Double"), storage: nextStorage }
                            : { milkKind: String(fd.get("milkKind") || "Breast Milk") }
                        ),
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        loggedAt: ts.iso,
                        timeLabel: ts.timeLabel
                    };

                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "babyFeeds",
                        oldDateObj: babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated,
                        extraSync: isPump ? null : feedHydrationSync
                    });

                    if (isPump && cur.pantryItemId && state.householdId && (state.pantry || []).some((p) => p.id === cur.pantryItemId)) {
                        const milkState = nextStorage === "Freezer" ? "frozen" : "fresh";
                        const exp = computeBreastMilkExpiry(ts.iso, nextStorage, milkState);
                        await updateDoc(householdDocRef(state.householdId, "pantry", cur.pantryItemId), {
                            name: formatBreastMilkTitle({ pumpedAtIso: ts.iso, volumeOz: volOz, unit: volumeUnit }),
                            storage: nextStorage,
                            milkState,
                            volumeOz: volOz,
                            pumpedAt: ts.iso,
                            boughtDate: ts.dateISO,
                            expiryDate: exp.expiryDate,
                            expiryIso: exp.expiryIso,
                            updatedAt: serverTimestamp()
                        });
                    }

                    closeModal();
                    showToast(isPump ? "Pumping session & stash updated!" : "Bottle feed updated!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "diaper") {
        const list = [...((logData.diaperLogs || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        openModal("✏️ Edit Diaper Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Type</label>
                    <select name="type" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                        ${DIAPER_TYPES.map((d) => `<option value="${d.id}" ${cur.type === d.id ? "selected" : ""}>${d.icon} ${d.label}</option>`).join("")}
                    </select>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Texture</label>
                        <select name="texture" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="">None</option>
                            ${DIAPER_TEXTURES.map((tx) => `<option value="${tx}" ${cur.texture === tx ? "selected" : ""}>${tx}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Color</label>
                        <select name="color" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="">None</option>
                            ${DIAPER_COLORS.map((cl) => `<option value="${cl}" ${cur.color === cl ? "selected" : ""}>${cl}</option>`).join("")}
                        </select>
                    </div>
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="creamApplied" class="app-checkbox" ${cur.creamApplied ? "checked" : ""}>
                    <span>🩹 Diaper cream / balm applied</span>
                </label>
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional notes...">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                    const updated = {
                        ...cur,
                        type: String(fd.get("type") || "wet"),
                        texture: String(fd.get("texture") || ""),
                        color: String(fd.get("color") || ""),
                        creamApplied: Boolean(fd.get("creamApplied")),
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        loggedAt: ts.iso,
                        timeLabel: ts.timeLabel
                    };
                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "diaperLogs",
                        oldDateObj: babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated
                    });
                    closeModal();
                    showToast("Diaper log updated!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "nap") {
        const list = [...((logData.naps || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;

        openModal("✏️ Edit Nap Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">📅 Date</label>
                        <input type="date" name="date" id="bc-ed-nap-date" value="${escapeHtml(curDate)}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Nap Label</label>
                        <input name="label" value="${escapeHtml(cur.label || `Nap ${entryIdx + 1}`)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-2">
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Start</label>
                        <input type="time" name="startTime" id="bc-ed-nap-start" value="${escapeHtml(cur.startTime || "")}" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">End</label>
                        <input type="time" name="endTime" id="bc-ed-nap-end" value="${escapeHtml(cur.endTime || "")}" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Mins</label>
                        <input type="number" name="mins" id="bc-ed-nap-mins" min="1" max="480" required value="${Number(cur.mins) || 45}" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-bold text-center">
                    </div>
                </div>
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional note (e.g., crib nap, contact nap)">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                const sInp = bodyEl.querySelector("#bc-ed-nap-start");
                const eInp = bodyEl.querySelector("#bc-ed-nap-end");
                const mInp = bodyEl.querySelector("#bc-ed-nap-mins");
                const syncDur = () => {
                    const d = calcDurationMinsBetween(sInp?.value, eInp?.value);
                    if (d > 0 && mInp) mInp.value = String(d);
                };
                sInp?.addEventListener("change", syncDur);
                eInp?.addEventListener("change", syncDur);
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const dateVal = String(fd.get("date") || curDate);
                    let startTime = String(fd.get("startTime") || "");
                    let endTime = String(fd.get("endTime") || "");
                    const mins = Math.max(1, Number(fd.get("mins")) || calcDurationMinsBetween(startTime, endTime) || 30);

                    if (startTime && !endTime) endTime = shiftHHMM(startTime, mins);
                    else if (!startTime && endTime) startTime = shiftHHMM(endTime, -mins);

                    const anchorTime = endTime || startTime || getNowHHMM();
                    const ts = resolveManualTimestamp(dateVal, anchorTime);

                    const updated = {
                        ...cur,
                        label: String(fd.get("label") || `Nap ${entryIdx + 1}`).trim(),
                        startTime,
                        endTime: endTime || ts.hhmm,
                        mins,
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: startTime || ts.hhmm,
                        timeLabel: formatTime12h(endTime || ts.hhmm),
                        loggedAt: ts.iso
                    };

                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "naps",
                        oldDateObj: babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated,
                        extraSync: (docData, dk, napList) => {
                            const latestWake = getLatestWakeHHMM(napList, (docData.lastWakeTime || {})[dk]);
                            return latestWake ? { lastWakeTime: { ...(docData.lastWakeTime || {}), [dk]: latestWake } } : {};
                        }
                    });
                    closeModal();
                    showToast("Nap updated & synced with Health Hub!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "potty") {
        const list = [...((logData.pottyLogs || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        openModal("✏️ Edit Potty Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Outcome</label>
                    <select name="outcome" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                        ${POTTY_OUTCOMES.map((po) => `<option value="${po.id}" ${cur.outcome === po.id ? "selected" : ""}>${po.icon} ${escapeHtml(po.label)}</option>`).join("")}
                    </select>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional note...">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                    const updated = {
                        ...cur,
                        outcome: String(fd.get("outcome") || "pee"),
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        loggedAt: ts.iso,
                        timeLabel: ts.timeLabel
                    };
                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "pottyLogs",
                        oldDateObj: babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated
                    });
                    closeModal();
                    showToast("Potty entry updated!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "solid") {
        const list = [...(logData.foodDiary || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        openModal("✏️ Edit Solid / Bite Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Food / Puree Name</label>
                    <input name="food" required value="${escapeHtml(cur.food || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Type</label>
                    <select name="mealType" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${EXTRA_FOOD_DIARY_TYPES.map((t) => `<option value="${escapeHtml(t.id)}" ${cur.mealType === t.id ? "selected" : ""}>${t.icon} ${escapeHtml(t.label)}</option>`).join("")}
                    </select>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Reaction or amount...">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const food = String(fd.get("food") || "").trim();
                    if (!food) return;
                    const mealType = String(fd.get("mealType") || "Milk / Bottle / Puree");
                    const est = estimateMealNutrition(food, "snack");
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));

                    const updated = {
                        ...cur,
                        dayKey: ts.dayKey,
                        food,
                        mealType,
                        calories: est.calories,
                        nutrients: est.nutrients,
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        timeLabel: ts.timeLabel,
                        loggedAt: ts.iso
                    };

                    const oldWeekId = getWeekId(babyWeekDate);
                    if (ts.weekId === oldWeekId) {
                        list[entryIdx] = updated;
                        await saveBabyHealthPatch(profile, { foodDiary: list }, babyWeekDate);
                    } else {
                        list.splice(entryIdx, 1);
                        await saveBabyHealthPatch(profile, { foodDiary: list }, babyWeekDate);
                        const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
                        const targetDiary = [...(targetDoc.foodDiary || []), updated];
                        await saveBabyHealthPatch(profile, { foodDiary: targetDiary }, ts.dt);
                    }

                    focusViewOnTimestamp(ts);
                    closeModal();
                    showToast("Food entry updated & nutrition synced!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
    }
}

async function logBabyFeedEntry(profile, entry, customTs = null) {
    const ts = customTs || resolveManualTimestamp(getSelectedDateISO(), getNowHHMM());
    const { data: targetLog } = getHealthDocMeta(profile, ts.dt);
    const prevFeeds = targetLog.babyFeeds || {};
    const dayFeeds = [...(prevFeeds[ts.dayKey] || [])];

    const newItem = {
        id: `bf_${Date.now()}`,
        dateISO: ts.dateISO,
        timeHHMM: ts.hhmm,
        timeLabel: ts.timeLabel,
        loggedAt: ts.iso,
        ...entry
    };
    dayFeeds.push(newItem);

    const milkStats = computeBabyFeedsNutrition(dayFeeds);
    const weekly = { ...(targetLog.weeklyLog || {}) };
    const existingDay = weekly[ts.dayKey] || {};

    const patch = {
        babyFeeds: { ...prevFeeds, [ts.dayKey]: dayFeeds }
    };

    if (entry.feedType !== "pumping") {
        patch.weeklyLog = {
            ...weekly,
            [ts.dayKey]: {
                ...existingDay,
                waterIntake: Math.max(Number(existingDay.waterIntake) || 0, milkStats.hydrationEquivalent)
            }
        };
    }

    await saveBabyHealthPatch(profile, patch, ts.dt);
    return { item: newItem, ts };
}

// ============================================================================
// EXPERT VISUAL CARE STORY TIMELINE
// ============================================================================

function getTimelineBucket(hhmm) {
    const mins = hhmmToMinutes(hhmm);
    if (mins === null) return "morning";
    if (mins < 360) return "night";
    if (mins < 720) return "morning";
    if (mins < 1020) return "afternoon";
    return "evening";
}

function renderExpertCareTimeline(unifiedTimeline, dayKey, selectedDateISO, canEdit, dayNaps = []) {
    const counts = {
        all: unifiedTimeline.length,
        feed: unifiedTimeline.filter((e) => e.kind === "feed").length,
        pump: unifiedTimeline.filter((e) => e.kind === "pump").length,
        diaper: unifiedTimeline.filter((e) => e.kind === "diaper").length,
        nap: unifiedTimeline.filter((e) => e.kind === "nap" || e.kind === "nightsleep").length,
        solid: unifiedTimeline.filter((e) => e.kind === "solid").length,
        potty: unifiedTimeline.filter((e) => e.kind === "potty").length
    };

    const visible = timelineFilter === "all"
        ? unifiedTimeline
        : timelineFilter === "nap"
            ? unifiedTimeline.filter((e) => e.kind === "nap" || e.kind === "nightsleep")
            : unifiedTimeline.filter((e) => e.kind === timelineFilter);

    const sortedVisible = [...visible].sort((a, b) => {
        const am = hhmmToMinutes(a.hhmm);
        const bm = hhmmToMinutes(b.hhmm);
        if (am !== null && bm !== null && am !== bm) {
            return timelineSortOrder === "asc" ? am - bm : bm - am;
        }
        return timelineSortOrder === "asc"
            ? (a.loggedAt || "").localeCompare(b.loggedAt || "")
            : (b.loggedAt || "").localeCompare(a.loggedAt || "");
    });

    const chaptersDesc = [
        { id: "evening",   label: "🌇 Evening",       range: "5 PM – 12 AM" },
        { id: "afternoon", label: "☀️ Afternoon",     range: "12 PM – 5 PM" },
        { id: "morning",   label: "🌅 Morning",       range: "6 AM – 12 PM" },
        { id: "night",     label: "🌙 Early / Night", range: "12 AM – 6 AM" }
    ];
    const chapters = timelineSortOrder === "asc" ? [...chaptersDesc].reverse() : chaptersDesc;

    const isViewingToday = selectedDateISO === getTodayISO();
    const now = new Date();
    const nowPct = Math.min(99, Math.max(1, ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100));

    return `
        <section class="surface-card rounded-3xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                    <div class="w-10 h-10 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("notes", { size: "md", animate: false })}
                    </div>
                    <div>
                        <h2 class="font-display font-extrabold text-lg">
                            Care Story Timeline • ${DAY_LABELS[dayKey]}, ${escapeHtml(formatDateShort(selectedDateISO))}
                        </h2>
                        <p class="text-[11px] muted-text">Organized chronologically by actual Date &amp; Time — tap ✏️ on any card to adjust Date, Time, or details.</p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[10.5px] font-extrabold mr-1">
                        <button type="button" data-bc-tl-sort="desc" class="px-2.5 py-0.5 rounded-full ${timelineSortOrder === "desc" ? "btn-primary" : ""}">⬇️ Latest</button>
                        <button type="button" data-bc-tl-sort="asc" class="px-2.5 py-0.5 rounded-full ${timelineSortOrder === "asc" ? "btn-primary" : ""}">⬆️ AM → PM</button>
                    </div>

                    ${[
                        { id: "all",    label: `All (${counts.all})` },
                        { id: "feed",   label: `🍼 Feeds (${counts.feed})` },
                        { id: "pump",   label: `✨ Pump (${counts.pump})` },
                        { id: "diaper", label: `🧷 Diapers (${counts.diaper})` },
                        { id: "nap",    label: `🌙 Sleep (${counts.nap})` },
                        { id: "solid",  label: `🥣 Solids (${counts.solid})` },
                        ...(counts.potty > 0 ? [{ id: "potty", label: `⭐ Potty (${counts.potty})` }] : [])
                    ].map((f) => `
                        <button type="button" data-bc-tl-filter="${f.id}" class="diary-choice-pill !py-1 !px-2.5 !text-[10.5px] ${timelineFilter === f.id ? "active" : ""}">
                            ${f.label}
                        </button>
                    `).join("")}
                </div>
            </div>

            <div class="bc-rhythm-stage space-y-1.5">
                <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider muted-text">
                    <span>✨ 24-Hour Care Rhythm Flow</span>
                    <span>${sortedVisible.length} event${sortedVisible.length === 1 ? "" : "s"} shown</span>
                </div>
                <div class="bc-rhythm-bar">
                    ${(timelineFilter === "all" || timelineFilter === "nap") ? dayNaps.map((n) => {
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
                <div class="subtle-card p-7 text-center space-y-1.5">
                    <div class="flex justify-center">${renderKawaiiIcon("baby-care", { size: "lg" })}</div>
                    <p class="text-sm font-bold">${timelineFilter === "all" ? `No care moments logged for ${DAY_LABELS[dayKey]}, ${escapeHtml(formatDateShort(selectedDateISO))} yet` : "No events in this filter"}</p>
                    <p class="text-xs muted-text">Log a bottle, nursing session, pumping batch, diaper, nap, or solid bite above with any Date &amp; Time to build your visual story.</p>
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
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderBabyCare(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const enabledProfiles = getBabyCareProfiles();
    const profile = resolveFocusedBabyProfile();
    const canEdit = canEditModule("health");
    const boxAnim = animate ? "stagger-box" : "";

    if (!profile) {
        container.innerHTML = `
            <div class="space-y-6 ${animate ? "view-enter" : ""}">
                <section class="surface-card rounded-[30px] p-10 text-center space-y-4">
                    <div class="flex justify-center">${renderKawaiiIcon("baby-care", { size: "xl" })}</div>
                    <h1 class="font-display text-2xl font-extrabold">Baby &amp; Little Care Studio</h1>
                    <p class="text-sm muted-text max-w-md mx-auto">
                        Enable any Early Childhood tracker (<strong>Baby Feeding &amp; Milk Log</strong>, <strong>Diaper Tracking</strong>, <strong>Nap &amp; Sleep</strong>, <strong>Potty Training</strong>, or <strong>Top-9 Allergens</strong>) in <strong>People → Edit Profile</strong> to unlock this studio.
                    </p>
                    <button type="button" id="bc-goto-people-empty" class="btn-primary px-6 py-2.5 rounded-full text-sm font-bold">Open People &amp; Trackers →</button>
                </section>
            </div>
        `;
        container.querySelector("#bc-goto-people-empty")?.addEventListener("click", () => navigate("people"));
        return;
    }

    const trackerFlags = resolveProfileTrackers(profile);
    const stage = trackerFlags.stage;
    const { weekId, data: logData } = getHealthDocMeta(profile, babyWeekDate);
    const dayKey = getSelectedDayKey();
    const selectedDateISO = getSelectedDateISO(babyWeekDate, dayKey);
    const nowHHMM = getNowHHMM();
    const activeDayMeta = WEEK_DAYS.find((d) => d.key === dayKey) || WEEK_DAYS[0];

    const dayFeeds = (logData.babyFeeds || {})[dayKey] || [];
    const dayDiapers = (logData.diaperLogs || {})[dayKey] || [];
    const dayNaps = (logData.naps || {})[dayKey] || [];
    const dayPotty = (logData.pottyLogs || {})[dayKey] || [];

    const dayIdx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[dayIdx === 0 ? 6 : dayIdx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightSleepHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);
    const napTotalMins = dayNaps.reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const totalSleepHrs = Math.round((nightSleepHrs + napTotalMins / 60) * 10) / 10;

    const latestNapEnd = getLatestWakeHHMM(dayNaps, "");
    const effectiveLastWake = (logData.lastWakeTime || {})[dayKey] || latestNapEnd || sleepPair.wake || "";
    const napEstimate = computeNextNapEstimate(effectiveLastWake, profile);

    const nutritionStats = computeBabyNutritionSummary(profile, weekId, dayKey, logData);
    const { milkStats, statusMap, plannedCount, eatenCount, diaryEntries, supps } = nutritionStats;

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

    const unifiedTimeline = [
        ...(nightSleepHrs > 0 ? [{
            kind: "nightsleep",
            idx: 0,
            icon: "🌌",
            accent: "#6366f1",
            badgeLabel: "Night Sleep",
            badgeCls: "bg-indigo-500/18 text-indigo-600 dark:text-indigo-300",
            title: `Night Sleep • ${nightSleepHrs} hrs`,
            sub: `${formatTime12h(sleepPair.sleep)} (${DAY_LABELS[prevKey]}) → ${formatTime12h(sleepPair.wake)} (${DAY_LABELS[dayKey]})`,
            hhmm: sleepPair.wake,
            bucket: getTimelineBucket(sleepPair.wake),
            timeLabel: formatTime12h(sleepPair.wake),
            loggedAt: resolveManualTimestamp(selectedDateISO, sleepPair.wake).iso
        }] : []),
        ...dayFeeds.map((f, idx) => {
            const isPump = f.feedType === "pumping";
            const isNurse = f.feedType === "nursing";
            const hhmm = f.timeHHMM || isoToHHMM(f.loggedAt);
            return {
                kind: isPump ? "pump" : "feed",
                idx,
                icon: isPump ? "✨" : isNurse ? "🤱" : "🍼",
                accent: isPump ? "#f59e0b" : "#ec4899",
                badgeLabel: isPump ? "Pumping" : isNurse ? "Nursing" : "Bottle",
                badgeCls: isPump ? "bg-amber-500/18 text-amber-700 dark:text-amber-300" : "bg-pink-500/18 text-pink-600 dark:text-pink-300",
                title: isPump
                    ? `Pumped ${formatMilkVolume(f.volumeOz, volumeUnit)} (${f.side || "Double"}) → ${f.storage || "Fridge"}`
                    : isNurse
                        ? `Nursing ${f.durationMins}m (${f.side || "Both"})`
                        : `Bottle: ${formatMilkVolume(f.volumeOz, volumeUnit)} ${f.milkKind || "Milk"}`,
                sub: f.notes || "",
                hhmm,
                bucket: getTimelineBucket(hhmm),
                timeLabel: hhmm ? formatTime12h(hhmm) : (f.timeLabel || ""),
                loggedAt: f.loggedAt || ""
            };
        }),
        ...dayDiapers.map((d, idx) => {
            const meta = DIAPER_TYPES.find((x) => x.id === d.type) || DIAPER_TYPES[0];
            const extras = [d.texture, d.color, d.creamApplied ? "🩹 Cream" : "", d.notes].filter(Boolean).join(" • ");
            const hhmm = d.timeHHMM || isoToHHMM(d.loggedAt);
            return {
                kind: "diaper",
                idx,
                icon: meta.icon,
                accent: "#38bdf8",
                badgeLabel: `Diaper • ${meta.label}`,
                badgeCls: "bg-sky-500/18 text-sky-600 dark:text-sky-300",
                title: `${meta.label} Diaper`,
                sub: extras,
                hhmm,
                bucket: getTimelineBucket(hhmm),
                timeLabel: hhmm ? formatTime12h(hhmm) : (d.timeLabel || ""),
                loggedAt: d.loggedAt || ""
            };
        }),
        ...dayNaps.map((n, idx) => {
            const hhmm = n.startTime || n.endTime || n.timeHHMM || isoToHHMM(n.loggedAt);
            const rangeText = n.startTime && n.endTime ? `${formatTime12h(n.startTime)} → ${formatTime12h(n.endTime)}` : "";
            return {
                kind: "nap",
                idx,
                icon: "🌙",
                accent: "#8b5cf6",
                badgeLabel: "Nap",
                badgeCls: "bg-violet-500/18 text-violet-600 dark:text-violet-300",
                title: `${n.label || "Nap"} • ${n.mins} min`,
                sub: [rangeText, n.notes].filter(Boolean).join(" • "),
                hhmm,
                bucket: getTimelineBucket(hhmm),
                timeLabel: rangeText || (hhmm ? formatTime12h(hhmm) : (n.timeLabel || "")),
                loggedAt: n.loggedAt || ""
            };
        }),
        ...diaryEntries.map((entry) => {
            const hhmm = entry.timeHHMM || isoToHHMM(entry.loggedAt);
            return {
                kind: "solid",
                idx: entry._origIdx,
                icon: "🥣",
                accent: "#10b981",
                badgeLabel: entry.mealType || "Solids",
                badgeCls: "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300",
                title: entry.food || "Solid Bite",
                sub: entry.notes || "",
                hhmm,
                bucket: getTimelineBucket(hhmm),
                timeLabel: hhmm ? formatTime12h(hhmm) : (entry.timeLabel || ""),
                loggedAt: entry.loggedAt || ""
            };
        }),
        ...dayPotty.map((p, idx) => {
            const meta = POTTY_OUTCOMES.find((x) => x.id === p.outcome) || POTTY_OUTCOMES[0];
            const hhmm = p.timeHHMM || isoToHHMM(p.loggedAt);
            return {
                kind: "potty",
                idx,
                icon: meta.icon,
                accent: "#f59e0b",
                badgeLabel: "Potty",
                badgeCls: "bg-amber-500/18 text-amber-700 dark:text-amber-300",
                title: `Potty: ${meta.label}`,
                sub: p.notes || "",
                hhmm,
                bucket: getTimelineBucket(hhmm),
                timeLabel: hhmm ? formatTime12h(hhmm) : (p.timeLabel || ""),
                loggedAt: p.loggedAt || ""
            };
        })
    ];

    const quickVols = volumeUnit === "mL" ? [60, 90, 120, 150, 180, 240] : [2, 3, 4, 5, 6, 8];
    const bottleAltText = volumeUnit === "mL" ? `${bottleOzDraft} oz` : `${ozToMl(bottleOzDraft)} mL`;
    const pumpAltText = volumeUnit === "mL" ? `${pumpOzDraft} oz` : `${ozToMl(pumpOzDraft)} mL`;
    const totalBitesCount = eatenCount + diaryEntries.length + milkStats.feedCount;
    const growthPct = Math.min(100, Math.round((totalBitesCount / 5) * 100));

    const nutritionExtraChips = `
        <span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card text-pink-600 dark:text-pink-300">🍼 ${escapeHtml(formatMilkVolume(milkStats.totalOz, volumeUnit))}</span>
        <span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">🍽️ ${eatenCount}/${plannedCount}</span>
        <span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">🥣 ${diaryEntries.length}</span>
        ${supps.length > 0 ? `<span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">💊 ${supps.length}</span>` : ""}
    `;

    const hasRow1Left = trackerFlags.babyFeeding;
    const hasRow1Right = trackerFlags.babyDiapers || trackerFlags.toddlerPotty;
    const hasRow2Left = trackerFlags.babySleep;
    const hasRow2Right = trackerFlags.allergenWatch;

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <section class="module-banner surface-card ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(244,114,182,0.16), rgba(251,191,36,0.13), rgba(56,189,248,0.12));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("baby-care", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-pink-600 dark:text-pink-300">
                            Feeding Studio • Liquid Gold Stash • Sleep &amp; SweetSpot • Nutrition Preview
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>Baby &amp; Little Care</span>
                            <span class="text-xs font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1.5">
                                ${renderAnimatedAvatar(profile.avatar, { size: "xs", photoUrl: profile.photoUrl || "", name: profile.name, interactive: false })}
                                <span>${escapeHtml(profile.name)}</span>
                                ${stage.friendlyAge ? `<span class="opacity-75">• ${escapeHtml(stage.friendlyAge)}</span>` : ""}
                            </span>
                        </h1>
                        <p class="text-xs sm:text-sm muted-text mt-1">
                            Unified with <strong>Health Hub</strong> (Sleep &amp; Full Nutrition), <strong>Meal Planner</strong> (Little Menu), and <strong>Food Inventory</strong> (Liquid Gold Stash).
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                        <button type="button" data-bc-unit="oz" class="px-2.5 py-1 rounded-full ${volumeUnit === "oz" ? "btn-primary" : ""}">oz</button>
                        <button type="button" data-bc-unit="mL" class="px-2.5 py-1 rounded-full ${volumeUnit === "mL" ? "btn-primary" : ""}">mL</button>
                    </div>
                    <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                        <button type="button" id="bc-prev-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Week">‹</button>
                        <span class="text-xs font-bold px-2">${escapeHtml(formatWeekRange(babyWeekDate))}</span>
                        <button type="button" id="bc-next-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Next Week">›</button>
                    </div>
                </div>
            </section>

            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-1.5">
                    ${enabledProfiles.map((p) => `
                        <button type="button" data-bc-profile="${escapeHtml(p.id)}" class="inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-xs font-bold ${p.id === profile.id ? "btn-primary" : "btn-secondary"}">
                            ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                            <span>${escapeHtml(p.name)}</span>
                        </button>
                    `).join("")}
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <button type="button" id="bc-open-health-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">💖 Full Health Hub →</button>
                    <button type="button" id="bc-open-inventory-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">🍼 Liquid Gold Inventory →</button>
                </div>
            </div>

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
                                    <button type="button" data-feed-mode="bottle" class="subtab-btn flex-1 text-center ${activeFeedTab === "bottle" ? "active font-bold" : ""}">🍼 Bottle</button>
                                    <button type="button" data-feed-mode="nursing" class="subtab-btn flex-1 text-center ${activeFeedTab === "nursing" ? "active font-bold" : ""}">🤱 Nursing</button>
                                    <button type="button" data-feed-mode="pumping" class="subtab-btn flex-1 text-center ${activeFeedTab === "pumping" ? "active font-bold" : ""}">✨ Pumping</button>
                                    <button type="button" data-feed-mode="solids" class="subtab-btn flex-1 text-center ${activeFeedTab === "solids" ? "active font-bold" : ""}">🥣 Solids</button>
                                </div>

                                ${activeFeedTab === "bottle" ? `
                                    <div class="space-y-3.5">
                                        <div class="flex flex-wrap items-center justify-between gap-2">
                                            <div class="flex flex-wrap gap-1.5">
                                                ${["Breast Milk", "Formula", "Whole Milk", "Mixed"].map((kind) => `
                                                    <button type="button" data-bottle-kind="${kind}" class="duration-chip-btn ${bottleMilkKind === kind ? "active" : ""}">${kind}</button>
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
                                                <span class="text-xs font-bold muted-text">Select or Type Manual Volume (${volumeUnit})</span>
                                                <div class="text-right">
                                                    <span id="bc-bottle-vol-label" class="font-display text-2xl font-extrabold text-pink-500">${escapeHtml(formatMilkVolume(bottleOzDraft, volumeUnit))}</span>
                                                    <span id="bc-bottle-alt-label" class="block text-[10px] font-bold muted-text">≈ ${escapeHtml(bottleAltText)}</span>
                                                </div>
                                            </div>
                                            <div class="flex flex-wrap gap-1.5">
                                                ${quickVols.map((v) => {
                                                    const vOz = volumeUnit === "mL" ? mlToOz(v) : v;
                                                    const isAct = Math.abs(bottleOzDraft - vOz) < 0.15;
                                                    return `<button type="button" data-bottle-quick="${v}" class="duration-chip-btn ${isAct ? "active" : ""}">${v} ${volumeUnit}</button>`;
                                                }).join("")}
                                            </div>
                                            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 items-center">
                                                <div class="sm:col-span-6 flex items-center gap-1.5">
                                                    <button type="button" id="bc-bottle-step-minus" class="btn-secondary w-9 h-9 rounded-full font-extrabold flex-shrink-0" title="Decrease">−</button>
                                                    <input type="number" step="${volumeUnit === "mL" ? "5" : "0.25"}" min="0.25" inputmode="decimal" id="bc-bottle-custom-inp" value="${volumeUnit === "mL" ? ozToMl(bottleOzDraft) : bottleOzDraft}" class="app-input flex-1 min-w-0 px-3 py-2 rounded-full text-sm font-extrabold text-center" placeholder="Manual ${volumeUnit}">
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
                                ` : activeFeedTab === "nursing" ? `
                                    <div class="space-y-3.5">
                                        ${lastNursing ? `
                                            <div class="subtle-card px-3.5 py-2 text-xs font-bold flex items-center justify-between">
                                                <span>🤱 Last side: <strong>${escapeHtml(lastNursing.side || "Left")}</strong> (${lastNursing.durationMins}m • ${escapeHtml(lastNursing.timeLabel || formatAgoLabel(lastNursing.loggedAt))})</span>
                                                <span class="text-pink-500">Try ${lastNursing.side === "Left" ? "Right" : "Left"} next ✨</span>
                                            </div>
                                        ` : ""}

                                        <div class="grid grid-cols-2 gap-3">
                                            <button type="button" id="bc-nurse-left-btn" class="nursing-orb-btn ${nursingRunning && nursingActiveSide === "Left" ? "is-live" : ""}">
                                                <span class="text-xs font-extrabold uppercase tracking-wider">Left Side</span>
                                                <span id="bc-nurse-left-time" class="font-mono text-2xl font-extrabold mt-1">${fmtMMSS(nursingLeftSec)}</span>
                                                <span class="text-[11px] font-bold mt-1">${nursingRunning && nursingActiveSide === "Left" ? "⏸ Pause Left" : "▶ Start Left"}</span>
                                            </button>
                                            <button type="button" id="bc-nurse-right-btn" class="nursing-orb-btn ${nursingRunning && nursingActiveSide === "Right" ? "is-live" : ""}">
                                                <span class="text-xs font-extrabold uppercase tracking-wider">Right Side</span>
                                                <span id="bc-nurse-right-time" class="font-mono text-2xl font-extrabold mt-1">${fmtMMSS(nursingRightSec)}</span>
                                                <span class="text-[11px] font-bold mt-1">${nursingRunning && nursingActiveSide === "Right" ? "⏸ Pause Right" : "▶ Start Right"}</span>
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
                                                <button type="button" id="bc-nurse-save-btn" class="btn-primary flex-1 py-2.5 rounded-full text-xs font-bold" ${(nursingLeftSec + nursingRightSec) > 0 && canEdit ? "" : "disabled"}>
                                                    ✓ Save Live Nursing (${fmtMMSS(nursingLeftSec + nursingRightSec)})
                                                </button>
                                                <button type="button" id="bc-nurse-reset-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold" ${(nursingLeftSec + nursingRightSec) > 0 ? "" : "disabled"}>Reset</button>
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
                                ` : activeFeedTab === "pumping" ? `
                                    <div class="space-y-3.5">
                                        <div class="liquid-gold-summary p-4 rounded-2xl space-y-3">
                                            <div class="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">✨ Pumping Timer &amp; Liquid Gold Logger</p>
                                                    <p class="text-xs muted-text">Pumped (${DAY_LABELS[dayKey]}): <strong>${escapeHtml(formatMilkVolume(pumpedTodayOz, volumeUnit))}</strong> (${pumpedToday.length} session${pumpedToday.length === 1 ? "" : "s"})</p>
                                                </div>
                                                <div class="flex items-center gap-1.5">
                                                    <span id="bc-pump-timer-disp" class="font-mono text-xl font-extrabold px-3 py-1 rounded-full subtle-card">${fmtMMSS(pumpElapsedSec)}</span>
                                                    <button type="button" id="bc-pump-timer-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">${pumpRunning ? "⏸ Pause" : "▶ Timer"}</button>
                                                </div>
                                            </div>

                                            <div class="flex flex-wrap gap-1.5">
                                                ${["Double", "Left", "Right"].map((s) => `
                                                    <button type="button" data-pump-side="${s}" class="duration-chip-btn ${pumpSideMode === s ? "active" : ""}">${s} Pump</button>
                                                `).join("")}
                                            </div>

                                            <div class="space-y-2">
                                                <div class="flex items-center justify-between text-xs font-bold">
                                                    <span class="muted-text">Select or Type Manual Volume (${volumeUnit})</span>
                                                    <div class="text-right">
                                                        <span id="bc-pump-vol-label" class="font-display text-lg font-extrabold text-amber-600 dark:text-amber-300">${escapeHtml(formatMilkVolume(pumpOzDraft, volumeUnit))}</span>
                                                        <span id="bc-pump-alt-label" class="block text-[10px] font-bold muted-text">≈ ${escapeHtml(pumpAltText)}</span>
                                                    </div>
                                                </div>
                                                <div class="flex flex-wrap gap-1.5">
                                                    ${quickVols.map((v) => {
                                                        const vOz = volumeUnit === "mL" ? mlToOz(v) : v;
                                                        const isAct = Math.abs(pumpOzDraft - vOz) < 0.15;
                                                        return `<button type="button" data-pump-quick="${v}" class="duration-chip-btn ${isAct ? "active" : ""}">${v} ${volumeUnit}</button>`;
                                                    }).join("")}
                                                </div>
                                                <div class="flex items-center gap-1.5">
                                                    <button type="button" id="bc-pump-step-minus" class="btn-secondary w-9 h-9 rounded-full font-extrabold flex-shrink-0" title="Decrease">−</button>
                                                    <input type="number" step="${volumeUnit === "mL" ? "5" : "0.25"}" min="0.25" inputmode="decimal" id="bc-pump-custom-inp" value="${volumeUnit === "mL" ? ozToMl(pumpOzDraft) : pumpOzDraft}" class="app-input flex-1 px-3.5 py-2 rounded-full text-sm font-extrabold text-center" placeholder="Manual ${volumeUnit}">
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
                                                        <button type="button" data-pump-storage="${opt.id}" class="subtle-card p-2 text-center ${pumpStorageDest === opt.id ? "ring-2 ring-amber-400 bg-amber-500/15" : ""}">
                                                            <p class="text-xs font-extrabold">${opt.icon} ${opt.id}</p>
                                                            <p class="text-[9.5px] muted-text">${opt.id === "Counter" ? "4 hrs" : opt.id === "Fridge" ? "4 days" : "6 mos"}</p>
                                                        </button>
                                                    `).join("")}
                                                </div>
                                            </div>

                                            <label class="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer pt-1">
                                                <span>📦 Auto-add labeled batch to Food Inventory</span>
                                                <input type="checkbox" id="bc-pump-auto-inv" class="app-checkbox" ${pumpAutoInventory ? "checked" : ""}>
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
                                                    <button type="button" data-dp-texture="${tx}" class="duration-chip-btn !text-[10px] ${diaperTextureDraft === tx ? "active" : ""}">${tx}</button>
                                                `).join("")}
                                            </div>
                                            <div class="flex flex-wrap gap-1">
                                                ${DIAPER_COLORS.map((cl) => `
                                                    <button type="button" data-dp-color="${cl}" class="duration-chip-btn !text-[10px] ${diaperColorDraft === cl ? "active" : ""}">${cl}</button>
                                                `).join("")}
                                            </div>
                                            <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                                <input type="checkbox" id="bc-dp-cream" class="app-checkbox" ${diaperCreamDraft ? "checked" : ""}>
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
                                    <div class="sm:col-span-5 subtle-card p-3.5 text-center flex flex-col justify-center space-y-2">
                                        <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Live Nap Timer</span>
                                        <p id="bc-nap-timer-disp" class="font-mono text-2xl font-extrabold">${fmtMMSS(napElapsedSec)}</p>
                                        <div class="flex gap-1.5 justify-center">
                                            <button type="button" id="bc-nap-toggle-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">${napRunning ? "⏸ Pause" : "🌙 Start Nap"}</button>
                                            <button type="button" id="bc-nap-save-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold" ${napElapsedSec > 0 && canEdit ? "" : "disabled"}>✓ Save</button>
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

            ${renderExpertCareTimeline(unifiedTimeline, dayKey, selectedDateISO, canEdit, dayNaps)}
        </div>
    `;

    bindBabyCareEvents(container, navigate, profile, weekId, dayKey, selectedDateISO, logData, canEdit);
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindBabyCareEvents(container, navigate, profile, weekId, dayKey, selectedDateISO, logData, canEdit) {
    const refresh = () => renderBabyCare(container, navigate, { animate: false });

    // Track manual edits on Date & Time pickers + wire universal "Now" reset buttons
    container.querySelectorAll(".bc-dt-input").forEach((inp) => {
        inp.addEventListener("change", () => {
            inp.dataset.userEdited = "1";
        });
    });

    container.querySelectorAll("[data-bc-reset-now]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const [dId, tId] = String(btn.dataset.bcResetNow || "").split("|");
            const dEl = dId ? container.querySelector(`#${dId}`) : null;
            const tEl = tId ? container.querySelector(`#${tId}`) : null;
            if (dEl) {
                dEl.value = getTodayISO();
                delete dEl.dataset.userEdited;
            }
            if (tEl) {
                tEl.value = getNowHHMM();
                delete tEl.dataset.userEdited;
            }
        });
    });

    container.querySelector("#bc-prev-week")?.addEventListener("click", () => {
        babyWeekDate = new Date(babyWeekDate.getTime() - 7 * 86400000);
        selectedDayOverride = null;
        refresh();
    });
    container.querySelector("#bc-next-week")?.addEventListener("click", () => {
        babyWeekDate = new Date(babyWeekDate.getTime() + 7 * 86400000);
        selectedDayOverride = null;
        refresh();
    });

    container.querySelectorAll("[data-bc-unit]").forEach((btn) => {
        btn.addEventListener("click", () => {
            volumeUnit = btn.dataset.bcUnit === "mL" ? "mL" : "oz";
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-profile]").forEach((btn) => {
        btn.addEventListener("click", () => setActiveProfile(btn.dataset.bcProfile));
    });

    container.querySelectorAll("[data-bc-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedDayOverride = btn.dataset.bcDay;
            refresh();
        });
    });

    container.querySelector("#bc-open-health-btn")?.addEventListener("click", () => navigate("health"));
    container.querySelector("#bc-open-health-nutr-btn")?.addEventListener("click", () => navigate("health"));
    container.querySelector("#bc-open-inventory-btn")?.addEventListener("click", () => navigate("meals"));
    container.querySelector("#bc-open-meals-btn")?.addEventListener("click", () => navigate("meals"));

    container.querySelectorAll("[data-feed-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeFeedTab = btn.dataset.feedMode || "bottle";
            refresh();
        });
    });

    container.querySelectorAll("[data-bottle-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
            bottleMilkKind = btn.dataset.bottleKind || "Breast Milk";
            refresh();
        });
    });

    const syncBottleVolumeUI = (newOz, updateInput = true) => {
        bottleOzDraft = Math.max(0.25, Math.round(newOz * 100) / 100);
        const inp = container.querySelector("#bc-bottle-custom-inp");
        const lbl = container.querySelector("#bc-bottle-vol-label");
        const alt = container.querySelector("#bc-bottle-alt-label");
        if (updateInput && inp) inp.value = String(volumeUnit === "mL" ? ozToMl(bottleOzDraft) : bottleOzDraft);
        if (lbl) lbl.textContent = formatMilkVolume(bottleOzDraft, volumeUnit);
        if (alt) alt.textContent = `≈ ${volumeUnit === "mL" ? `${bottleOzDraft} oz` : `${ozToMl(bottleOzDraft)} mL`}`;
        container.querySelectorAll("[data-bottle-quick]").forEach((b) => {
            const raw = parseFloat(b.dataset.bottleQuick) || 0;
            const bOz = volumeUnit === "mL" ? mlToOz(raw) : raw;
            b.classList.toggle("active", Math.abs(bottleOzDraft - bOz) < 0.15);
        });
    };

    container.querySelectorAll("[data-bottle-quick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const raw = parseFloat(btn.dataset.bottleQuick) || 4;
            syncBottleVolumeUI(volumeUnit === "mL" ? mlToOz(raw) : raw, true);
        });
    });

    container.querySelector("#bc-bottle-step-minus")?.addEventListener("click", () => {
        const delta = volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncBottleVolumeUI(bottleOzDraft - delta, true);
    });
    container.querySelector("#bc-bottle-step-plus")?.addEventListener("click", () => {
        const delta = volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncBottleVolumeUI(bottleOzDraft + delta, true);
    });

    container.querySelector("#bc-bottle-custom-inp")?.addEventListener("input", (e) => {
        const raw = parseFloat(e.target.value);
        if (Number.isNaN(raw) || raw <= 0) return;
        syncBottleVolumeUI(volumeUnit === "mL" ? mlToOz(raw) : raw, false);
    });

    container.querySelector("#bc-use-stash-btn")?.addEventListener("click", () => {
        openUseFromStashModal(profile, refresh);
    });

    container.querySelector("#bc-log-bottle-btn")?.addEventListener("click", async (e) => {
        const raw = parseFloat(container.querySelector("#bc-bottle-custom-inp")?.value) || 0;
        const oz = Math.round((volumeUnit === "mL" ? mlToOz(raw) : raw) * 100) / 100;
        if (oz <= 0) {
            showToast("Please enter a volume greater than 0.", "warning");
            return;
        }
        const notes = String(container.querySelector("#bc-bottle-notes-inp")?.value || "").trim();
        const ts = resolveManualTimestamp(
            container.querySelector("#bc-bottle-date-inp")?.value || selectedDateISO,
            container.querySelector("#bc-bottle-time-inp")?.value || getNowHHMM()
        );
        const rect = e.currentTarget.getBoundingClientRect();
        await logBabyFeedEntry(profile, {
            feedType: "bottle",
            milkKind: bottleMilkKind,
            volumeOz: oz,
            volumeMl: ozToMl(oz),
            notes
        }, ts);
        focusViewOnTimestamp(ts);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Logged ${formatMilkVolume(oz, volumeUnit)} ${bottleMilkKind} (${formatDateShort(ts.dateISO)}, ${ts.timeLabel})!`, "success");
        refresh();
    });

    const syncNursingDisplays = () => {
        const lEl = container.querySelector("#bc-nurse-left-time");
        const rEl = container.querySelector("#bc-nurse-right-time");
        const saveBtn = container.querySelector("#bc-nurse-save-btn");
        if (lEl) lEl.textContent = fmtMMSS(nursingLeftSec);
        if (rEl) rEl.textContent = fmtMMSS(nursingRightSec);
        if (saveBtn) {
            saveBtn.textContent = `✓ Save Live Nursing (${fmtMMSS(nursingLeftSec + nursingRightSec)})`;
            saveBtn.disabled = !canEdit || (nursingLeftSec + nursingRightSec) === 0;
        }
    };

    const toggleNursingSide = (side) => {
        if (nursingRunning && nursingActiveSide === side) {
            clearInterval(nursingInterval);
            nursingInterval = null;
            nursingRunning = false;
        } else {
            nursingActiveSide = side;
            nursingRunning = true;
            clearInterval(nursingInterval);
            nursingInterval = setInterval(() => {
                if (nursingActiveSide === "Left") nursingLeftSec += 1;
                else nursingRightSec += 1;
                syncNursingDisplays();
            }, 1000);
        }
        refresh();
    };

    if (nursingRunning && !nursingInterval) {
        nursingInterval = setInterval(() => {
            if (nursingActiveSide === "Left") nursingLeftSec += 1;
            else nursingRightSec += 1;
            syncNursingDisplays();
        }, 1000);
    }

    container.querySelector("#bc-nurse-left-btn")?.addEventListener("click", () => toggleNursingSide("Left"));
    container.querySelector("#bc-nurse-right-btn")?.addEventListener("click", () => toggleNursingSide("Right"));

    container.querySelector("#bc-nurse-reset-btn")?.addEventListener("click", () => {
        clearInterval(nursingInterval);
        nursingInterval = null;
        nursingRunning = false;
        nursingLeftSec = 0;
        nursingRightSec = 0;
        refresh();
    });

    container.querySelector("#bc-nurse-save-btn")?.addEventListener("click", async (e) => {
        clearInterval(nursingInterval);
        nursingInterval = null;
        nursingRunning = false;
        const leftMins = Math.round(nursingLeftSec / 60);
        const rightMins = Math.round(nursingRightSec / 60);
        const totalMins = Math.max(1, Math.round((nursingLeftSec + nursingRightSec) / 60));
        const side = nursingLeftSec > 0 && nursingRightSec > 0 ? "Both" : (nursingLeftSec > 0 ? "Left" : "Right");
        nursingLeftSec = 0;
        nursingRightSec = 0;

        const dEl = container.querySelector("#bc-nurse-date-inp");
        const tEl = container.querySelector("#bc-nurse-time-inp");
        const ts = resolveManualTimestamp(
            dEl?.value || selectedDateISO,
            tEl?.dataset.userEdited ? tEl.value : getNowHHMM()
        );
        const rect = e.currentTarget.getBoundingClientRect();

        await logBabyFeedEntry(profile, {
            feedType: "nursing",
            side,
            leftMins,
            rightMins,
            durationMins: totalMins,
            notes: side === "Both" ? `L ${leftMins}m • R ${rightMins}m` : ""
        }, ts);
        focusViewOnTimestamp(ts);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Logged ${totalMins}m nursing (${side}) at ${ts.timeLabel}!`, "success");
        refresh();
    });

    container.querySelector("#bc-nurse-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const mins = Math.max(1, parseInt(fd.get("mins"), 10) || 10);
        const side = String(fd.get("side") || "Both");
        const notes = String(fd.get("notes") || "").trim();
        const ts = resolveManualTimestamp(
            container.querySelector("#bc-nurse-date-inp")?.value || selectedDateISO,
            container.querySelector("#bc-nurse-time-inp")?.value || getNowHHMM()
        );
        await logBabyFeedEntry(profile, {
            feedType: "nursing",
            side,
            durationMins: mins,
            notes
        }, ts);
        focusViewOnTimestamp(ts);
        e.target.reset();
        showToast(`Logged ${mins}m nursing (${side}) on ${formatDateShort(ts.dateISO)} at ${ts.timeLabel}!`, "success");
        refresh();
    });

    container.querySelectorAll("[data-pump-side]").forEach((btn) => {
        btn.addEventListener("click", () => {
            pumpSideMode = btn.dataset.pumpSide || "Double";
            refresh();
        });
    });

    const syncPumpVolumeUI = (newOz, updateInput = true) => {
        pumpOzDraft = Math.max(0.25, Math.round(newOz * 100) / 100);
        const inp = container.querySelector("#bc-pump-custom-inp");
        const lbl = container.querySelector("#bc-pump-vol-label");
        const alt = container.querySelector("#bc-pump-alt-label");
        if (updateInput && inp) inp.value = String(volumeUnit === "mL" ? ozToMl(pumpOzDraft) : pumpOzDraft);
        if (lbl) lbl.textContent = formatMilkVolume(pumpOzDraft, volumeUnit);
        if (alt) alt.textContent = `≈ ${volumeUnit === "mL" ? `${pumpOzDraft} oz` : `${ozToMl(pumpOzDraft)} mL`}`;
        container.querySelectorAll("[data-pump-quick]").forEach((b) => {
            const raw = parseFloat(b.dataset.pumpQuick) || 0;
            const bOz = volumeUnit === "mL" ? mlToOz(raw) : raw;
            b.classList.toggle("active", Math.abs(pumpOzDraft - bOz) < 0.15);
        });
    };

    container.querySelectorAll("[data-pump-quick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const raw = parseFloat(btn.dataset.pumpQuick) || 4;
            syncPumpVolumeUI(volumeUnit === "mL" ? mlToOz(raw) : raw, true);
        });
    });

    container.querySelector("#bc-pump-step-minus")?.addEventListener("click", () => {
        const delta = volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncPumpVolumeUI(pumpOzDraft - delta, true);
    });
    container.querySelector("#bc-pump-step-plus")?.addEventListener("click", () => {
        const delta = volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncPumpVolumeUI(pumpOzDraft + delta, true);
    });

    container.querySelector("#bc-pump-custom-inp")?.addEventListener("input", (e) => {
        const raw = parseFloat(e.target.value);
        if (Number.isNaN(raw) || raw <= 0) return;
        syncPumpVolumeUI(volumeUnit === "mL" ? mlToOz(raw) : raw, false);
    });

    container.querySelectorAll("[data-pump-storage]").forEach((btn) => {
        btn.addEventListener("click", () => {
            pumpStorageDest = btn.dataset.pumpStorage || "Fridge";
            refresh();
        });
    });

    container.querySelector("#bc-pump-auto-inv")?.addEventListener("change", (e) => {
        pumpAutoInventory = e.target.checked;
    });

    const syncPumpTimer = () => {
        const el = container.querySelector("#bc-pump-timer-disp");
        if (el) el.textContent = fmtMMSS(pumpElapsedSec);
    };
    if (pumpRunning && !pumpInterval) {
        pumpInterval = setInterval(() => {
            pumpElapsedSec += 1;
            syncPumpTimer();
        }, 1000);
    }

    container.querySelector("#bc-pump-timer-btn")?.addEventListener("click", () => {
        if (pumpRunning) {
            clearInterval(pumpInterval);
            pumpInterval = null;
            pumpRunning = false;
        } else {
            pumpRunning = true;
            pumpInterval = setInterval(() => {
                pumpElapsedSec += 1;
                syncPumpTimer();
            }, 1000);
        }
        refresh();
    });

    container.querySelector("#bc-log-pump-btn")?.addEventListener("click", async (e) => {
        clearInterval(pumpInterval);
        pumpInterval = null;
        pumpRunning = false;
        const raw = parseFloat(container.querySelector("#bc-pump-custom-inp")?.value) || 0;
        const oz = Math.round((volumeUnit === "mL" ? mlToOz(raw) : raw) * 100) / 100;
        if (oz <= 0) {
            showToast("Please enter a pumped volume greater than 0.", "warning");
            return;
        }

        const durMins = pumpElapsedSec > 0 ? Math.max(1, Math.round(pumpElapsedSec / 60)) : 0;
        pumpElapsedSec = 0;

        const dEl = container.querySelector("#bc-pump-date-inp");
        const tEl = container.querySelector("#bc-pump-time-inp");
        const ts = resolveManualTimestamp(
            dEl?.value || selectedDateISO,
            tEl?.value || getNowHHMM()
        );
        const pumpedAtIso = ts.iso;
        const rect = e.currentTarget.getBoundingClientRect();
        let pantryItemId = "";

        if (pumpAutoInventory && state.householdId) {
            const milkState = pumpStorageDest === "Freezer" ? "frozen" : "fresh";
            const exp = computeBreastMilkExpiry(pumpedAtIso, pumpStorageDest, milkState);
            const title = formatBreastMilkTitle({ pumpedAtIso, volumeOz: oz, unit: volumeUnit });
            const ref = await addDoc(householdCol(state.householdId, "pantry"), {
                name: title,
                category: BREAST_MILK_CATEGORY,
                isBreastMilk: true,
                storage: pumpStorageDest,
                milkState,
                quantity: 1,
                unit: pumpStorageDest === "Freezer" ? "bag" : "bottle",
                volumeOz: oz,
                volumeUnit,
                pumpedAt: pumpedAtIso,
                boughtDate: ts.dateISO,
                expiryDate: exp.expiryDate,
                expiryIso: exp.expiryIso,
                profileId: profile.id,
                productIcon: "baby",
                notes: `Pumped (${pumpSideMode}${durMins ? ` • ${durMins}m` : ""}) • ${exp.ruleLabel}`,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            pantryItemId = ref.id;
        }

        await logBabyFeedEntry(profile, {
            feedType: "pumping",
            side: pumpSideMode,
            volumeOz: oz,
            volumeMl: ozToMl(oz),
            durationMins: durMins,
            storage: pumpStorageDest,
            pantryItemId,
            notes: pumpAutoInventory ? `Added to Food Inventory (${pumpStorageDest})` : ""
        }, ts);

        focusViewOnTimestamp(ts);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(
            pumpAutoInventory
                ? `Logged ${formatMilkVolume(oz, volumeUnit)} pumped (${formatDateShort(ts.dateISO)}, ${ts.timeLabel}) & stocked in ${pumpStorageDest}!`
                : `Logged ${formatMilkVolume(oz, volumeUnit)} pumping session (${ts.timeLabel})!`,
            "success"
        );
        refresh();
    });

    container.querySelector("#bc-open-combine-btn")?.addEventListener("click", () => {
        openCombineBreastMilkModal({ preferredUnit: volumeUnit });
    });

    container.querySelector("#bc-solids-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const food = String(fd.get("food") || "").trim();
        if (!food) return;
        const notes = String(fd.get("notes") || "").trim();
        const ts = resolveManualTimestamp(
            String(fd.get("date") || selectedDateISO),
            String(fd.get("time") || getNowHHMM())
        );
        const est = estimateMealNutrition(food, "snack");
        const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
        const allDiary = [...(targetDoc.foodDiary || [])];
        allDiary.push({
            id: `fd_${Date.now()}`,
            dayKey: ts.dayKey,
            mealType: "Milk / Bottle / Puree",
            food,
            calories: est.calories,
            nutrients: est.nutrients,
            notes,
            dateISO: ts.dateISO,
            timeHHMM: ts.hhmm,
            timeLabel: ts.timeLabel,
            loggedAt: ts.iso
        });
        await saveBabyHealthPatch(profile, { foodDiary: allDiary }, ts.dt);
        focusViewOnTimestamp(ts);
        e.target.reset();
        showToast(`Logged "${food}" (${formatDateShort(ts.dateISO)}, ${ts.timeLabel}) — synced!`, "success");
        refresh();
    });

    container.querySelector("#bc-edit-night-sleep-btn")?.addEventListener("click", () => {
        openNightSleepEditModal(profile, dayKey, logData, refresh);
    });

    container.querySelector("#bc-last-wake-inp")?.addEventListener("change", async (e) => {
        const val = e.target.value || "";
        await saveBabyHealthPatch(profile, {
            lastWakeTime: { ...(logData.lastWakeTime || {}), [dayKey]: val }
        });
        refresh();
    });

    const syncNapDisp = () => {
        const el = container.querySelector("#bc-nap-timer-disp");
        const saveBtn = container.querySelector("#bc-nap-save-btn");
        if (el) el.textContent = fmtMMSS(napElapsedSec);
        if (saveBtn) saveBtn.disabled = !canEdit || napElapsedSec === 0;
    };
    if (napRunning && !napInterval) {
        napInterval = setInterval(() => {
            napElapsedSec += 1;
            syncNapDisp();
        }, 1000);
    }

    container.querySelector("#bc-nap-toggle-btn")?.addEventListener("click", () => {
        if (napRunning) {
            clearInterval(napInterval);
            napInterval = null;
            napRunning = false;
        } else {
            napRunning = true;
            if (!napStartedAtIso) napStartedAtIso = new Date().toISOString();
            napInterval = setInterval(() => {
                napElapsedSec += 1;
                syncNapDisp();
            }, 1000);
        }
        refresh();
    });

    const saveNapEntry = async ({ mins, label = "", dateISO = selectedDateISO, startTime = "", endTime = "" }) => {
        const finalMins = Math.max(1, Number(mins) || 30);
        let finalStart = startTime;
        let finalEnd = endTime;

        if (!finalStart && !finalEnd) {
            finalEnd = getNowHHMM();
            finalStart = shiftHHMM(finalEnd, -finalMins);
        } else if (finalStart && !finalEnd) {
            finalEnd = shiftHHMM(finalStart, finalMins);
        } else if (!finalStart && finalEnd) {
            finalStart = shiftHHMM(finalEnd, -finalMins);
        }

        const ts = resolveManualTimestamp(dateISO, finalEnd);
        const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
        const existingNaps = [...((targetDoc.naps || {})[ts.dayKey] || [])];
        const finalLabel = label || (existingNaps.length === 0 ? "Morning Nap" : existingNaps.length === 1 ? "Afternoon Nap" : `Nap ${existingNaps.length + 1}`);

        existingNaps.push({
            id: `nap_${Date.now()}`,
            label: finalLabel,
            mins: finalMins,
            startTime: finalStart,
            endTime: finalEnd,
            dateISO: ts.dateISO,
            timeHHMM: finalStart || ts.hhmm,
            timeLabel: formatTime12h(finalEnd),
            loggedAt: ts.iso
        });

        const latestWake = getLatestWakeHHMM(existingNaps, (targetDoc.lastWakeTime || {})[ts.dayKey]);
        await saveBabyHealthPatch(profile, {
            naps: { ...(targetDoc.naps || {}), [ts.dayKey]: existingNaps },
            lastWakeTime: { ...(targetDoc.lastWakeTime || {}), [ts.dayKey]: latestWake || finalEnd }
        }, ts.dt);

        focusViewOnTimestamp(ts);
        showToast(`Logged ${finalLabel} (${finalMins}m • ${formatTime12h(finalStart)}–${formatTime12h(finalEnd)})!`, "success");
        refresh();
    };

    container.querySelector("#bc-nap-save-btn")?.addEventListener("click", async () => {
        clearInterval(napInterval);
        napInterval = null;
        napRunning = false;
        const mins = Math.max(1, Math.round(napElapsedSec / 60));
        const startHHMM = isoToHHMM(napStartedAtIso);
        const endHHMM = getNowHHMM();
        napElapsedSec = 0;
        napStartedAtIso = "";
        await saveNapEntry({ mins, dateISO: getTodayISO(), startTime: startHHMM, endTime: endHHMM });
    });

    container.querySelectorAll("[data-bc-quick-nap]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const dVal = container.querySelector("#bc-mnap-date")?.value || selectedDateISO;
            const eVal = container.querySelector("#bc-mnap-end")?.value || getNowHHMM();
            saveNapEntry({ mins: Number(btn.dataset.bcQuickNap) || 45, dateISO: dVal, endTime: eVal });
        });
    });

    const mnapDate = container.querySelector("#bc-mnap-date");
    const mnapStart = container.querySelector("#bc-mnap-start");
    const mnapEnd = container.querySelector("#bc-mnap-end");
    const mnapMins = container.querySelector("#bc-mnap-mins");

    const syncManualNapMins = () => {
        const d = calcDurationMinsBetween(mnapStart?.value, mnapEnd?.value);
        if (d > 0 && mnapMins) mnapMins.value = String(d);
    };
    mnapStart?.addEventListener("change", syncManualNapMins);
    mnapEnd?.addEventListener("change", syncManualNapMins);
    mnapMins?.addEventListener("change", () => {
        const m = parseInt(mnapMins.value, 10) || 0;
        if (m <= 0) return;
        if (mnapStart?.value && !mnapEnd?.value) {
            mnapEnd.value = shiftHHMM(mnapStart.value, m);
        } else if (!mnapStart?.value && mnapEnd?.value) {
            mnapStart.value = shiftHHMM(mnapEnd.value, -m);
        }
    });

    container.querySelector("#bc-mnap-now-btn")?.addEventListener("click", () => {
        if (mnapDate) mnapDate.value = getTodayISO();
        if (mnapEnd) mnapEnd.value = getNowHHMM();
        syncManualNapMins();
    });

    container.querySelector("#bc-nap-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const dateISO = String(fd.get("date") || selectedDateISO);
        const startTime = String(fd.get("startTime") || "");
        const endTime = String(fd.get("endTime") || "");
        const mins = Math.max(1, parseInt(fd.get("mins"), 10) || calcDurationMinsBetween(startTime, endTime) || 30);
        const label = String(fd.get("label") || "").trim();
        await saveNapEntry({ mins, label, dateISO, startTime, endTime });
    });

    container.querySelectorAll("[data-bc-del-nap]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.bcDelNap);
            const list = [...((logData.naps || {})[dayKey] || [])];
            list.splice(idx, 1);
            await saveBabyHealthPatch(profile, { naps: { ...(logData.naps || {}), [dayKey]: list } });
            showToast("Nap removed.", "info");
            refresh();
        });
    });

    container.querySelectorAll("[data-dp-texture]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const val = btn.dataset.dpTexture;
            diaperTextureDraft = diaperTextureDraft === val ? "" : val;
            container.querySelectorAll("[data-dp-texture]").forEach((b) => b.classList.toggle("active", b.dataset.dpTexture === diaperTextureDraft));
        });
    });

    container.querySelectorAll("[data-dp-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const val = btn.dataset.dpColor;
            diaperColorDraft = diaperColorDraft === val ? "" : val;
            container.querySelectorAll("[data-dp-color]").forEach((b) => b.classList.toggle("active", b.dataset.dpColor === diaperColorDraft));
        });
    });

    container.querySelector("#bc-dp-cream")?.addEventListener("change", (e) => {
        diaperCreamDraft = e.target.checked;
    });

    container.querySelectorAll("[data-bc-diaper-log]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const type = btn.dataset.bcDiaperLog;
            const dEl = container.querySelector("#bc-dp-date-inp");
            const tEl = container.querySelector("#bc-dp-time-inp");
            const ts = resolveManualTimestamp(
                dEl?.dataset.userEdited ? dEl.value : selectedDateISO,
                tEl?.dataset.userEdited ? tEl.value : getNowHHMM()
            );
            const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
            const prev = targetDoc.diaperLogs || {};
            const dayList = [...(prev[ts.dayKey] || [])];
            const rect = e.currentTarget.getBoundingClientRect();
            dayList.push({
                id: `dp_${Date.now()}`,
                type,
                texture: diaperTextureDraft,
                color: diaperColorDraft,
                creamApplied: diaperCreamDraft,
                dateISO: ts.dateISO,
                timeHHMM: ts.hhmm,
                timeLabel: ts.timeLabel,
                loggedAt: ts.iso
            });
            diaperTextureDraft = "";
            diaperColorDraft = "";
            diaperCreamDraft = false;

            await saveBabyHealthPatch(profile, { diaperLogs: { ...prev, [ts.dayKey]: dayList } }, ts.dt);
            focusViewOnTimestamp(ts);
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged ${type} diaper (${ts.timeLabel})!`, "success");
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-potty-log]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const outcome = btn.dataset.bcPottyLog;
            const ts = resolveManualTimestamp(selectedDateISO, getNowHHMM());
            const prev = logData.pottyLogs || {};
            const dayList = [...(prev[dayKey] || [])];
            const rect = e.currentTarget.getBoundingClientRect();
            dayList.push({
                id: `pt_${Date.now()}`,
                outcome,
                dateISO: ts.dateISO,
                timeHHMM: ts.hhmm,
                timeLabel: ts.timeLabel,
                loggedAt: ts.iso
            });
            await saveBabyHealthPatch(profile, { pottyLogs: { ...prev, [dayKey]: dayList } });
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast("Potty progress logged! ⭐", "success");
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-allergen]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const id = btn.dataset.bcAllergen;
            const curMap = { ...(profile.allergenWatch || {}) };
            const nextState = (curMap[id] || "none") === "none" ? "safe" : curMap[id] === "safe" ? "watch" : "none";
            curMap[id] = nextState;
            const rect = e.currentTarget.getBoundingClientRect();
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                allergenWatch: curMap,
                updatedAt: serverTimestamp()
            });
            if (nextState === "safe") {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    });

    container.querySelectorAll("[data-bc-tl-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            timelineFilter = btn.dataset.bcTlFilter || "all";
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-tl-sort]").forEach((btn) => {
        btn.addEventListener("click", () => {
            timelineSortOrder = btn.dataset.bcTlSort === "asc" ? "asc" : "desc";
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-edit-kind]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            openEditCareEntryModal(profile, dayKey, logData, btn.dataset.bcEditKind, Number(btn.dataset.bcEditIdx), refresh);
        });
    });

    container.querySelectorAll("[data-bc-del-kind]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const kind = btn.dataset.bcDelKind;
            const idx = Number(btn.dataset.bcDelIdx);
            const ok = await confirmDeleteModal({
                title: kind === "nightsleep" ? "Clear night sleep?" : "Delete care log?",
                itemName: kind === "nightsleep" ? "Night sleep log" : "Selected entry"
            });
            if (!ok) return;

            if (kind === "nightsleep") {
                const dIdx = DAYS_ORDER.indexOf(dayKey);
                const pKey = DAYS_ORDER[dIdx === 0 ? 6 : dIdx - 1];
                const sleepMap = { ...(logData.sleep || {}) };
                sleepMap[pKey] = { sleep: "", wake: "" };
                await saveBabyHealthPatch(profile, { sleep: sleepMap });
            } else if (kind === "feed" || kind === "pump") {
                const list = [...((logData.babyFeeds || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { babyFeeds: { ...(logData.babyFeeds || {}), [dayKey]: list } });
            } else if (kind === "diaper") {
                const list = [...((logData.diaperLogs || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { diaperLogs: { ...(logData.diaperLogs || {}), [dayKey]: list } });
            } else if (kind === "nap") {
                const list = [...((logData.naps || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { naps: { ...(logData.naps || {}), [dayKey]: list } });
            } else if (kind === "potty") {
                const list = [...((logData.pottyLogs || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { pottyLogs: { ...(logData.pottyLogs || {}), [dayKey]: list } });
            } else if (kind === "solid") {
                const list = [...(logData.foodDiary || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { foodDiary: list });
            }
            showToast("Care log removed.", "info");
            refresh();
        });
    });
}
