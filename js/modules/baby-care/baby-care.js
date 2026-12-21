// ============================================================================
// NestKnot — Baby & Little Care Core Module
// Exports: renderBabyCare, cleanupBabyCareTimers, openCombineBreastMilkModal,
//          getBreastMilkStashItems + internal store & helpers for detail/creator
// ============================================================================

import {
    householdDocRef,
    privateDocRef,
    setDoc,
    updateDoc,
    serverTimestamp
} from "../../firebase.js";

import {
    estimateMealNutrition,
    resolveMealNutrition,
    getNutritionTargetsForProfile
} from "../../data-catalog.js";

import {
    state,
    getProfileById,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatWeekRange,
    formatTime12h,
    escapeHtml,
    canEditModule
} from "../../state.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../../avatars.js";

import {
    BREAST_MILK_CATEGORY,
    DIAPER_TYPES,
    POTTY_OUTCOMES,
    LITTLE_MENU_CATALOG,
    EXTRA_FOOD_DIARY_TYPES,
    resolveProfileTrackers,
    resolveMealPlanSlot,
    hasBabyCareEnabled,
    formatMilkVolume,
    computeBabyFeedsNutrition,
    computeBreastMilkExpiry
} from "../../life-stage.js";

import {
    renderCareStudioTab,
    renderExpertCareTimeline,
    renderBabyChartsTab,
    mountBabyCharts,
    destroyBabyCharts
} from "./baby-care-detail.js";

import {
    bindBabyCareEvents,
    openCombineBreastMilkModal
} from "./baby-care-creator.js";

export { openCombineBreastMilkModal };

export const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
export const DAY_LABELS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
export const WEEK_DAYS = [
    { key: "monday",    short: "Mon", full: "Monday" },
    { key: "tuesday",   short: "Tue", full: "Tuesday" },
    { key: "wednesday", short: "Wed", full: "Wednesday" },
    { key: "thursday",  short: "Thu", full: "Thursday" },
    { key: "friday",    short: "Fri", full: "Friday" },
    { key: "saturday",  short: "Sat", full: "Saturday" },
    { key: "sunday",    short: "Sun", full: "Sunday" }
];
export const NUTRIENT_KEYS = ["iron", "calcium", "folate", "fiber", "protein", "carbs"];
export const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];

export const MEAL_SLOTS_INFO = [
    { key: "breakfast", label: "Breakfast", catalogCat: "breakfast" },
    { key: "snackAM",   label: "AM Snack",  catalogCat: "snack" },
    { key: "lunch",     label: "Lunch",     catalogCat: "lunch" },
    { key: "snackPM",   label: "PM Snack",  catalogCat: "snack" },
    { key: "dinner",    label: "Dinner",    catalogCat: "dinner" }
];

const NAP_STORAGE_PREFIX = "nk_active_nap_v1_";

// Shared Mutable UI Store for Baby Care Sub-Modules
export const babyStore = {
    babyWeekDate: new Date(),
    selectedDayOverride: null,
    activeBabyTab: "studio",       // "studio" | "timeline" | "charts"
    chartPeriod: "week",           // "week" (7d) | "month" (30d) | "quarter" (12 wks)
    chartOffset: 0,
    activeFeedTab: "bottle",
    volumeUnit: "oz",
    bottleMilkKind: "Breast Milk",
    bottleOzDraft: 4,
    pumpSideMode: "Double",
    pumpStorageDest: "Fridge",
    pumpAutoInventory: true,
    pumpOzDraft: 4,
    diaperTextureDraft: "",
    diaperColorDraft: "",
    diaperCreamDraft: false,
    timelineFilter: "all",
    timelineSortOrder: "desc",
    chartUidSeq: 0,

    // Live Nursing Timer
    nursingInterval: null,
    nursingRunning: false,
    nursingActiveSide: "Left",
    nursingLeftSec: 0,
    nursingRightSec: 0,

    // Live Pump Timer
    pumpInterval: null,
    pumpRunning: false,
    pumpElapsedSec: 0,

    // Exit-Proof Live Nap Timer Handle
    napInterval: null,
    napVisibilityBound: false
};

// ============================================================================
// TIME, DATE & FORMATTING HELPERS
// ============================================================================

export function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function getNowHHMM() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function getSelectedDayKey() {
    if (babyStore.selectedDayOverride && DAYS_ORDER.includes(babyStore.selectedDayOverride)) {
        return babyStore.selectedDayOverride;
    }
    const viewingWeekId = getWeekId(babyStore.babyWeekDate);
    const currentWeekId = getWeekId(new Date());
    return viewingWeekId === currentWeekId ? getDayKey(new Date()) : "monday";
}

export function getSelectedDateISO(dateObj = babyStore.babyWeekDate, dayKey = getSelectedDayKey()) {
    const mondayIso = getWeekId(dateObj);
    const [y, m, d] = mondayIso.split("-").map(Number);
    const offset = Math.max(0, DAYS_ORDER.indexOf(dayKey));
    return getTodayISO(new Date(y, (m || 1) - 1, (d || 1) + offset));
}

export function parseLocalDateISO(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return new Date();
    const [y, m, d] = String(isoDate).slice(0, 10).split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function hhmmToMinutes(hhmm) {
    if (!hhmm || !String(hhmm).includes(":")) return null;
    const [h, m] = String(hhmm).split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
}

export function shiftHHMM(hhmm, deltaMins) {
    const mins = hhmmToMinutes(hhmm);
    if (mins === null) return "";
    const wrapped = ((mins + deltaMins) % 1440 + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function resolveManualTimestamp(dateISO, hhmm) {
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

export function focusViewOnTimestamp(ts) {
    if (!ts) return;
    const currentWeekId = getWeekId(babyStore.babyWeekDate);
    const currentDayKey = getSelectedDayKey();
    if (ts.weekId !== currentWeekId || ts.dayKey !== currentDayKey) {
        babyStore.babyWeekDate = new Date(ts.dt.getFullYear(), ts.dt.getMonth(), ts.dt.getDate(), 12, 0, 0);
        babyStore.selectedDayOverride = ts.dayKey;
    }
}

export function calcSleepHours(sleepStr, wakeStr) {
    if (!sleepStr || !wakeStr || !sleepStr.includes(":") || !wakeStr.includes(":")) return 0;
    const [sH, sM] = sleepStr.split(":").map(Number);
    const [wH, wM] = wakeStr.split(":").map(Number);
    const sDate = new Date(2026, 0, 1, sH, sM);
    const wDate = new Date(2026, 0, 1, wH, wM);
    if (wDate <= sDate) wDate.setDate(wDate.getDate() + 1);
    return Math.round(((wDate - sDate) / (1000 * 60 * 60)) * 10) / 10;
}

export function calcDurationMinsBetween(startHHMM, endHHMM) {
    if (!startHHMM || !endHHMM || !startHHMM.includes(":") || !endHHMM.includes(":")) return 0;
    const [sH, sM] = startHHMM.split(":").map(Number);
    const [eH, eM] = endHHMM.split(":").map(Number);
    let diff = (eH * 60 + eM) - (sH * 60 + sM);
    if (diff <= 0) diff += 1440;
    return Math.min(720, Math.max(1, diff));
}

export function isoToHHMM(isoStr) {
    if (!isoStr) return "";
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return "";
    return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

export function isoToDateISO(isoStr) {
    if (!isoStr) return "";
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return "";
    return getTodayISO(dt);
}

export function getLatestWakeHHMM(napsList = [], existingWake = "") {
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

export function formatAgoLabel(isoStr) {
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

export function getTimelineBucket(hhmm) {
    const mins = hhmmToMinutes(hhmm);
    if (mins === null) return "morning";
    if (mins < 360) return "night";
    if (mins < 720) return "morning";
    if (mins < 1020) return "afternoon";
    return "evening";
}

// ============================================================================
// EXIT-PROOF LIVE NAP TIMER ENGINE (localStorage + Firestore Profile Sync)
// ============================================================================

function getNapStorageKey(profileId) {
    return `${NAP_STORAGE_PREFIX}${profileId || "default"}`;
}

function readLocalNapTimer(profileId) {
    if (!profileId) return null;
    try {
        const raw = localStorage.getItem(getNapStorageKey(profileId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
    } catch (_) {
        // Ignore storage restrictions
    }
    return null;
}

function writeLocalNapTimer(profileId, timerObj) {
    if (!profileId) return;
    try {
        if (!timerObj) {
            localStorage.removeItem(getNapStorageKey(profileId));
        } else {
            localStorage.setItem(getNapStorageKey(profileId), JSON.stringify(timerObj));
        }
    } catch (_) {
        // Ignore storage quota
    }
}

async function persistNapTimerToProfile(profile, timerObj) {
    if (!profile) return;
    writeLocalNapTimer(profile.id, timerObj);
    profile.activeNapTimer = timerObj || null;

    if (state.householdId && canEditModule("health")) {
        try {
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                activeNapTimer: timerObj || null,
                updatedAt: serverTimestamp()
            });
        } catch (err) {
            console.warn("Could not sync active nap timer to cloud (local backup still active):", err);
        }
    }
}

export function getActiveNapState(profile) {
    if (!profile) {
        return { running: false, elapsedSec: 0, startedAtMs: null, pausedElapsedSec: 0, startedAtIso: "", updatedAtMs: 0 };
    }

    const localObj = readLocalNapTimer(profile.id);
    const remoteObj = profile.activeNapTimer && typeof profile.activeNapTimer === "object"
        ? profile.activeNapTimer
        : null;

    let chosen = null;
    if (localObj && remoteObj) {
        chosen = (Number(localObj.updatedAtMs) || 0) >= (Number(remoteObj.updatedAtMs) || 0)
            ? localObj
            : remoteObj;
    } else {
        chosen = remoteObj || localObj;
    }

    if (!chosen || (!chosen.running && !(Number(chosen.pausedElapsedSec) > 0))) {
        return { running: false, elapsedSec: 0, startedAtMs: null, pausedElapsedSec: 0, startedAtIso: "", updatedAtMs: 0 };
    }

    const basePaused = Math.max(0, Number(chosen.pausedElapsedSec) || 0);
    const running = Boolean(chosen.running && Number(chosen.startedAtMs) > 0);
    const liveDelta = running ? Math.max(0, Math.floor((Date.now() - Number(chosen.startedAtMs)) / 1000)) : 0;
    const elapsedSec = Math.min(24 * 3600, basePaused + liveDelta);

    return {
        running,
        elapsedSec,
        startedAtMs: running ? Number(chosen.startedAtMs) : null,
        pausedElapsedSec: basePaused,
        startedAtIso: chosen.startedAtIso || (running ? new Date(Number(chosen.startedAtMs)).toISOString() : ""),
        updatedAtMs: Number(chosen.updatedAtMs) || Date.now()
    };
}

export async function togglePersistentNapTimer(profile) {
    if (!profile) return;
    const cur = getActiveNapState(profile);
    const nowMs = Date.now();

    if (cur.running) {
        await persistNapTimerToProfile(profile, {
            running: false,
            startedAtMs: null,
            pausedElapsedSec: cur.elapsedSec,
            startedAtIso: cur.startedAtIso,
            updatedAtMs: nowMs
        });
    } else {
        await persistNapTimerToProfile(profile, {
            running: true,
            startedAtMs: nowMs,
            pausedElapsedSec: cur.pausedElapsedSec,
            startedAtIso: cur.startedAtIso || new Date(nowMs).toISOString(),
            updatedAtMs: nowMs
        });
    }
}

export async function clearPersistentNapTimer(profile) {
    if (!profile) return;
    if (babyStore.napInterval) {
        clearInterval(babyStore.napInterval);
        babyStore.napInterval = null;
    }
    await persistNapTimerToProfile(profile, null);
}

// ============================================================================
// RESOURCE CLEANUP & DATA ACCESSORS
// ============================================================================

export function cleanupBabyCareTimers() {
    if (babyStore.nursingInterval) {
        clearInterval(babyStore.nursingInterval);
        babyStore.nursingInterval = null;
        babyStore.nursingRunning = false;
    }
    if (babyStore.pumpInterval) {
        clearInterval(babyStore.pumpInterval);
        babyStore.pumpInterval = null;
        babyStore.pumpRunning = false;
    }
    if (babyStore.napInterval) {
        clearInterval(babyStore.napInterval);
        babyStore.napInterval = null;
    }
    destroyBabyCharts();
}

export function getBabyCareProfiles() {
    return (state.profiles || []).filter((p) => hasBabyCareEnabled(p));
}

export function resolveFocusedBabyProfile() {
    const enabledProfiles = getBabyCareProfiles();
    if (state.activeProfileId && state.activeProfileId !== "all") {
        const active = getProfileById(state.activeProfileId);
        if (active && hasBabyCareEnabled(active)) return active;
    }
    return enabledProfiles[0] || null;
}

export function getHealthDocMeta(profile, dateObj = babyStore.babyWeekDate) {
    const profileId = profile?.id || "default";
    const weekId = getWeekId(dateObj);
    const docId = `${profileId}_${weekId}`;
    const data = state.healthLogs[docId] || {};
    return { profileId, weekId, docId, data };
}

export async function saveBabyHealthPatch(profile, patch, dateObj = babyStore.babyWeekDate) {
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

export function computeBabyNutritionSummary(profile, weekId, dayKey, logData) {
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

    return { targets, totals, statusMap, plannedCount, eatenCount, diaryEntries, supps, milkStats };
}

export function buildUnifiedTimeline({ dayKey, prevKey, selectedDateISO, sleepPair, nightSleepHrs, dayFeeds, dayDiapers, dayNaps, diaryEntries, dayPotty }) {
    const unit = babyStore.volumeUnit;
    return [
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
                    ? `Pumped ${formatMilkVolume(f.volumeOz, unit)} (${f.side || "Double"}) → ${f.storage || "Fridge"}`
                    : isNurse
                        ? `Nursing ${f.durationMins}m (${f.side || "Both"})`
                        : `Bottle: ${formatMilkVolume(f.volumeOz, unit)} ${f.milkKind || "Milk"}`,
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
}

// ============================================================================
// MAIN RENDER ENTRYPOINT (3-TAB SHELL)
// ============================================================================

export function renderBabyCare(container, navigate, { animate = true } = {}) {
    if (!container) return;

    destroyBabyCharts();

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
    const { weekId, data: logData } = getHealthDocMeta(profile, babyStore.babyWeekDate);
    const dayKey = getSelectedDayKey();
    const selectedDateISO = getSelectedDateISO(babyStore.babyWeekDate, dayKey);

    const dayFeeds = (logData.babyFeeds || {})[dayKey] || [];
    const dayDiapers = (logData.diaperLogs || {})[dayKey] || [];
    const dayNaps = (logData.naps || {})[dayKey] || [];
    const dayPotty = (logData.pottyLogs || {})[dayKey] || [];

    const dayIdx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[dayIdx === 0 ? 6 : dayIdx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightSleepHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);
    const nutritionStats = computeBabyNutritionSummary(profile, weekId, dayKey, logData);
    const napLive = getActiveNapState(profile);

    const unifiedTimeline = buildUnifiedTimeline({
        dayKey,
        prevKey,
        selectedDateISO,
        sleepPair,
        nightSleepHrs,
        dayFeeds,
        dayDiapers,
        dayNaps,
        diaryEntries: nutritionStats.diaryEntries,
        dayPotty
    });

    const ctx = {
        profile,
        trackerFlags,
        stage,
        weekId,
        logData,
        dayKey,
        prevKey,
        selectedDateISO,
        sleepPair,
        nightSleepHrs,
        dayFeeds,
        dayDiapers,
        dayNaps,
        dayPotty,
        nutritionStats,
        unifiedTimeline,
        napLive,
        canEdit
    };

    const tabContentHtml =
        babyStore.activeBabyTab === "timeline"
            ? renderExpertCareTimeline(ctx)
            : babyStore.activeBabyTab === "charts"
                ? renderBabyChartsTab(ctx)
                : renderCareStudioTab(ctx);

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <section class="module-banner surface-card ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(244,114,182,0.16), rgba(251,191,36,0.13), rgba(56,189,248,0.12));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("baby-care", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-pink-600 dark:text-pink-300">
                            Care Studio • Care Story Timeline • Growth Charts &amp; Insights
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>Baby &amp; Little Care</span>
                            <span class="text-xs font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1.5">
                                ${renderAnimatedAvatar(profile.avatar, { size: "xs", photoUrl: profile.photoUrl || "", name: profile.name, interactive: false })}
                                <span>${escapeHtml(profile.name)}</span>
                                ${stage.friendlyAge ? `<span class="opacity-75">• ${escapeHtml(stage.friendlyAge)}</span>` : ""}
                            </span>
                            ${napLive.running ? `
                                <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-700 dark:text-violet-200 border border-violet-400/45 inline-flex items-center gap-1">
                                    <span>🌙</span>
                                    <span id="bc-banner-nap-chip">Napping ${fmtMMSS(napLive.elapsedSec)}</span>
                                </span>
                            ` : ""}
                        </h1>
                        <p class="text-xs sm:text-sm muted-text mt-1">
                            Unified with <strong>Health Hub</strong> (Sleep &amp; Full Nutrition), <strong>Meal Planner</strong> (Little Menu), and <strong>Food Inventory</strong> (Liquid Gold Stash).
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                        <button type="button" data-bc-unit="oz" class="px-2.5 py-1 rounded-full ${babyStore.volumeUnit === "oz" ? "btn-primary" : ""}">oz</button>
                        <button type="button" data-bc-unit="mL" class="px-2.5 py-1 rounded-full ${babyStore.volumeUnit === "mL" ? "btn-primary" : ""}">mL</button>
                    </div>
                    ${babyStore.activeBabyTab !== "charts" ? `
                        <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                            <button type="button" id="bc-prev-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Week">‹</button>
                            <span class="text-xs font-bold px-2">${escapeHtml(formatWeekRange(babyStore.babyWeekDate))}</span>
                            <button type="button" id="bc-next-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Next Week">›</button>
                        </div>
                    ` : ""}
                </div>
            </section>

            <!-- PROFILE CHIPS + 3 CLEAN SUB-TABS -->
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div class="subtab-bar">
                    <button type="button" data-bc-subtab="studio" class="subtab-btn inline-flex items-center gap-1.5 ${babyStore.activeBabyTab === "studio" ? "active font-bold" : ""}">
                        ${renderKawaiiIcon("baby-care", { size: "xs", animate: false })}
                        <span>Care Studio</span>
                    </button>
                    <button type="button" data-bc-subtab="timeline" class="subtab-btn inline-flex items-center gap-1.5 ${babyStore.activeBabyTab === "timeline" ? "active font-bold" : ""}">
                        ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                        <span>Care Story Timeline (${unifiedTimeline.length})</span>
                    </button>
                    <button type="button" data-bc-subtab="charts" class="subtab-btn inline-flex items-center gap-1.5 ${babyStore.activeBabyTab === "charts" ? "active font-bold" : ""}">
                        ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                        <span>Charts &amp; Insights</span>
                    </button>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    ${enabledProfiles.map((p) => `
                        <button type="button" data-bc-profile="${escapeHtml(p.id)}" class="inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-xs font-bold ${p.id === profile.id ? "btn-primary" : "btn-secondary"}">
                            ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                            <span>${escapeHtml(p.name)}</span>
                        </button>
                    `).join("")}
                    <button type="button" id="bc-open-health-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">💖 Health</button>
                    <button type="button" id="bc-open-inventory-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">🍼 Stash</button>
                </div>
            </div>

            <div id="bc-tab-workspace">
                ${tabContentHtml}
            </div>
        </div>
    `;

    bindBabyCareEvents(container, navigate, ctx);

    if (babyStore.activeBabyTab === "charts") {
        mountBabyCharts(container, ctx);
    }
}
