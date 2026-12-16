import {
    householdDocRef,
    privateDocRef,
    setDoc,
    updateDoc,
    serverTimestamp
} from "../firebase.js";

import {
    MOVEMENT_ACTIVITIES,
    INTENSITY_MULTIPLIERS,
    getNutritionTargetsForProfile,
    getPregnancyWeekInfo,
    estimateMealNutrition,
    resolveMealNutrition
} from "../data-catalog.js";

import {
    state,
    getPrimaryProfile,
    getProfileById,
    getTodayISO,
    getWeekId,
    getDayKey,
    getNextAnnualDate,
    formatWeekRange,
    formatDateShort,
    formatTime12h,
    escapeHtml,
    canEditModule
} from "../state.js";

import {
    getDeterministicWellnessSummary,
    getDeterministicNutritionFeedback,
    recordMedicationCompletion,
    evaluateCustomRules
} from "../rules-engine.js";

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
    isAppointmentTask,
    hasAppointmentWrapUp,
    getAppointmentTypeLabel,
    renderAppointmentDetailsSnippet,
    openAppointmentWrapUpModal
} from "../appointments.js";

import {
    renderClinicalDashboardSectionHtml,
    mountClinicalChart,
    destroyClinicalChart
} from "../medical-charts.js";

import {
    PILLBOX_SLOTS,
    LITTLE_MENU_CATALOG,
    EXTRA_FOOD_DIARY_TYPES,
    resolveProfileTrackers,
    resolveMealPlanSlot,
    computeBabyFeedsNutrition,
    computeNextNapEstimate,
    formatMilkVolume,
    getActivitiesForStage,
    getGoalTemplatesForStage
} from "../life-stage.js";

import {
    render3DReadinessCrystalSVG,
    render3DEnergyBowlSVG,
    render3DActiveTowersSVG,
    render3DVitalsHeartSVG,
    render3DHydrationTumblerSVG,
    render3DMoodWeatherSVG,
    render3DEnergyCoreSVG,
    render3DWeeklySkyline
} from "../visual-charts.js";

let activeHealthTab = "daily";
let healthWeekDate = new Date();
let selectedDayOverride = null;
let nutritionCountMode = "planned";
let careVisitFilter = "all";
let clinicalChartMetric = "auto";
let lastClinicalProfileId = null;
let showAllTrackerTabs = false;
let privateLogMode = false;
let weeklyTrendsView = "skyline";

let wellnessChartInstance = null;
let weightChartInstance = null;
let clinicalCanvasEl = null;

let moveInterval = null;
let moveElapsedSec = 0;
let moveRunning = false;
let selectedMoveActivity = "walking";
let selectedMoveIntensity = 3;

const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_LABELS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const NUTRIENT_KEYS = ["iron", "calcium", "folate", "fiber", "protein", "carbs"];
const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];

const MEAL_SLOTS_INFO = [
    { key: "breakfast", label: "Breakfast", catalogCat: "breakfast" },
    { key: "snackAM",   label: "AM Snack",  catalogCat: "snack" },
    { key: "lunch",     label: "Lunch",     catalogCat: "lunch" },
    { key: "snackPM",   label: "PM Snack",  catalogCat: "snack" },
    { key: "dinner",    label: "Dinner",    catalogCat: "dinner" }
];

const MOOD_TO_SCORE = { "😣": 1, "😐": 2, "🙂": 3, "😊": 4, "🥰": 5 };
const ENERGY_META = {
    1: { emoji: "😴", label: "Very Low", color: "text-rose-500" },
    2: { emoji: "🚶", label: "Low",      color: "text-amber-500" },
    3: { emoji: "🙂", label: "Moderate", color: "text-sky-500" },
    4: { emoji: "🤸", label: "Good",     color: "text-emerald-500" },
    5: { emoji: "⚡", label: "High",     color: "text-purple-500" }
};

const STRESS_LEVELS = [
    { level: 1, icon: "🧘", label: "Deep Calm", color: "text-emerald-500" },
    { level: 2, icon: "🌿", label: "Relaxed",   color: "text-teal-500" },
    { level: 3, icon: "☁️", label: "Steady",    color: "text-sky-500" },
    { level: 4, icon: "😮‍💨", label: "Busy",      color: "text-amber-500" },
    { level: 5, icon: "🔥", label: "Stressed",  color: "text-rose-500" }
];

const MOOD_CONTEXT_TAGS = [
    { id: "rested",     label: "✨ Rested" },
    { id: "focused",    label: "💪 Focused" },
    { id: "calm",       label: "🧘 Calm" },
    { id: "busy",       label: "😮‍💨 Busy" },
    { id: "caffeinated",label: "☕ Caffeinated" },
    { id: "poor_sleep", label: "🌧️ Poor Sleep" },
    { id: "tense",      label: "🤕 Tense" }
];

const HYDRATION_DRINK_ACTIONS = [
    { kind: "water",       icon: "💧", label: "+1 Water",  amount: 1 },
    { kind: "tea",         icon: "🫖", label: "+1 Tea",    amount: 1 },
    { kind: "electrolyte", icon: "⚡", label: "+1 Electro",amount: 1 },
    { kind: "bottle",      icon: "🥤", label: "+2 Bottle", amount: 2 }
];

const WELLNESS_GOAL_CATEGORIES = {
    movement:  { label: "Movement",        kwIcon: "goals",     color: "#10b981", bg: "rgba(16, 185, 129, 0.14)",  grad: "linear-gradient(90deg, #10b981, #34d399)" },
    hydration: { label: "Hydration",       kwIcon: "hydration", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)",  grad: "linear-gradient(90deg, #38bdf8, #818cf8)" },
    nutrition: { label: "Nourishment",     kwIcon: "meals",     color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)",  grad: "linear-gradient(90deg, #f59e0b, #fb7185)" },
    sleep:     { label: "Rest & Sleep",    kwIcon: "clock",     color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.14)",  grad: "linear-gradient(90deg, #8b5cf6, #ec4899)" },
    weight:    { label: "Body & Strength", kwIcon: "health",    color: "#ec4899", bg: "rgba(236, 72, 153, 0.14)",  grad: "linear-gradient(90deg, #ec4899, #f97316)" },
    mind:      { label: "Joy & Balance",   kwIcon: "sparkles",  color: "#14b8a6", bg: "rgba(20, 184, 166, 0.14)",  grad: "linear-gradient(90deg, #14b8a6, #38bdf8)" }
};

function fmtHHMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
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

function getCurrentTimePeriod() {
    const h = new Date().getHours();
    if (h < 12) return "morning";
    if (h < 17) return "afternoon";
    return "evening";
}

function formatNapSummary(napsList = []) {
    const totalMins = (napsList || []).reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const hrs = Math.round((totalMins / 60) * 10) / 10;
    return { count: (napsList || []).length, totalMins, hrs };
}

function isPillboxEnabledForProfile(profile, trackerFlags) {
    if (!profile) return false;
    const mods = Array.isArray(profile.enabledModules) ? profile.enabledModules : [];
    if (mods.length > 0) return Boolean(trackerFlags.pillbox);
    return Boolean(profile.showPillbox);
}

export function cleanupHealthTimers() {
    if (moveInterval) {
        clearInterval(moveInterval);
        moveInterval = null;
        moveRunning = false;
    }
    if (wellnessChartInstance) {
        wellnessChartInstance.destroy();
        wellnessChartInstance = null;
    }
    if (weightChartInstance) {
        weightChartInstance.destroy();
        weightChartInstance = null;
    }
    if (clinicalCanvasEl) {
        destroyClinicalChart(clinicalCanvasEl);
        clinicalCanvasEl = null;
    }
}

function getActiveHealthDocMeta(profile, dateObj = healthWeekDate) {
    const profileId = profile?.id || "default";
    const weekId = getWeekId(dateObj);
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    return { profileId, weekId, docId, data: existing };
}

async function saveHealthLogPatch(profile, patch, dateObj = healthWeekDate) {
    if (!state.householdId || !state.userId) return;
    const { profileId, weekId, docId, data: existing } = getActiveHealthDocMeta(profile, dateObj);

    const targetRef = privateLogMode
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    state.healthLogs[docId] = {
        ...existing,
        profileId,
        weekId,
        ownerUid: state.userId,
        sharedWithHousehold: !privateLogMode,
        isPrivate: privateLogMode,
        ...patch
    };

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: state.userId,
        sharedWithHousehold: !privateLogMode,
        isPrivate: privateLogMode,
        ...patch,
        updatedAt: serverTimestamp()
    }, { merge: true });
}

function getSelectedDayKeyForWeek() {
    if (selectedDayOverride && DAYS_ORDER.includes(selectedDayOverride)) {
        return selectedDayOverride;
    }
    const viewingWeekId = getWeekId(healthWeekDate);
    const currentWeekId = getWeekId(new Date());
    return viewingWeekId === currentWeekId ? getDayKey(new Date()) : "monday";
}

function getEffectiveTrackers(profile) {
    const base = resolveProfileTrackers(profile);
    if (!showAllTrackerTabs) return base;
    return {
        ...base,
        daily: true,
        nutrition: true,
        milestones: true,
        activity: true
    };
}

function computeActivityStats(logData, dayKey, stageActivities) {
    const logs = (logData.activityLogs || []).map((l, origIdx) => ({ ...l, _origIdx: origIdx }));
    const vitalsMap = logData.vitals || {};
    const byDayMins = {};
    const byDayBurn = {};

    DAYS_ORDER.forEach((dk) => {
        const dayEntries = logs.filter((l) => l.dayKey === dk);
        const loggedMins = dayEntries.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
        const loggedBurn = dayEntries.reduce((s, l) => s + (Number(l.caloriesBurned) || 0), 0);
        const legacyMins = Number((logData.calmSummary || {})[dk]?.movementMinutes) || 0;

        byDayMins[dk] = Math.max(loggedMins, legacyMins);
        byDayBurn[dk] = loggedBurn > 0 ? loggedBurn : Math.round(legacyMins * 4.5);
    });

    const todayLogs = logs.filter((l) => l.dayKey === dayKey);
    const todayMins = byDayMins[dayKey] || 0;
    const todayBurn = byDayBurn[dayKey] || 0;
    const weeklyMins = DAYS_ORDER.reduce((sum, dk) => sum + (byDayMins[dk] || 0), 0);
    const weeklyBurn = DAYS_ORDER.reduce((sum, dk) => sum + (byDayBurn[dk] || 0), 0);
    const activeDaysCount = DAYS_ORDER.filter((dk) => (byDayMins[dk] || 0) > 0).length;

    const balanceDays = new Set(
        logs
            .filter((l) => stageActivities?.[l.activityKey]?.isBalance || /tai chi|yoga|balance|mobility|stretch/i.test(l.label || ""))
            .map((l) => l.dayKey)
    ).size;

    const weeklyIntensityMins = logs.reduce((sum, l) => {
        const mult = (Number(l.intensity) || 3) >= 4 ? 2 : 1;
        return sum + (Number(l.durationMins) || 0) * mult;
    }, 0) || weeklyMins;

    const workoutSteps = todayLogs.reduce((s, l) => s + (Number(l.steps) || 0), 0);
    const vitalsSteps = Number(vitalsMap[dayKey]?.steps) || 0;
    const todaySteps = Math.max(vitalsSteps, workoutSteps);

    return {
        logs,
        todayLogs,
        byDayMins,
        byDayBurn,
        todayMins,
        todayBurn,
        weeklyMins,
        weeklyBurn,
        activeDaysCount,
        balanceDays,
        weeklyIntensityMins,
        todaySteps,
        todayVitals: vitalsMap[dayKey] || {}
    };
}

function computeBodyReadiness({ sleepHrs, sleepMinGoal = 7.5, water, waterGoal, energy, moodScore, activeMins, activeTarget = 30 }) {
    const sleepPart = sleepHrs > 0 ? Math.min(30, Math.round((Math.min(sleepHrs, sleepMinGoal) / Math.max(1, sleepMinGoal)) * 30)) : 16;
    const waterPart = Math.min(25, Math.round((Math.min(water, waterGoal) / Math.max(1, waterGoal)) * 25));
    const energyPart = Math.round(((Math.min(5, Math.max(1, energy)) - 1) / 4) * 20);
    const moodPart = Math.round(((Math.min(5, Math.max(1, moodScore)) - 1) / 4) * 15);
    const activePart = Math.min(10, Math.round((Math.min(activeMins, activeTarget) / Math.max(1, activeTarget)) * 10));

    const score = Math.min(100, Math.max(15, sleepPart + waterPart + energyPart + moodPart + activePart));
    if (score >= 80) return { score, label: "Glowing", color: "#10b981", tint: "rgba(16,185,129,0.14)", badgeClass: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" };
    if (score >= 55) return { score, label: "Balanced", color: "#38bdf8", tint: "rgba(56,189,248,0.14)", badgeClass: "bg-sky-500/20 text-sky-600 dark:text-sky-300" };
    return { score, label: "Cozy Rest", color: "#f59e0b", tint: "rgba(245,158,11,0.14)", badgeClass: "bg-amber-500/20 text-amber-700 dark:text-amber-300" };
}

function computeNutritionForDay(profile, weekId, dayKey, healthLogData, countMode = nutritionCountMode) {
    const targets = getNutritionTargetsForProfile(profile);
    const totals = { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0, calories: 0 };

    const plan = state.mealPlans[weekId] || {};
    const customNutrients = plan.customNutrients || {};
    const dayCheckins = (healthLogData.mealCheckins || {})[dayKey] || {};

    let plannedCalories = 0;
    const plannedMeals = MEAL_SLOTS_INFO.map((slot) => {
        const resolved = resolveMealPlanSlot(plan, slot.key, dayKey, profile);
        const mealName = resolved.mealName;
        const eaten = Boolean(dayCheckins[slot.key]);
        const info = mealName
            ? resolveMealNutrition(mealName, {
                customNutrients,
                recipes: state.recipes,
                slot: slot.catalogCat,
                extraCatalog: ALL_LITTLE_CATALOG
            })
            : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };

        const shouldCount = Boolean(mealName) && (countMode === "planned" || eaten);
        if (shouldCount) {
            const c = Number(info.calories) || 0;
            totals.calories += c;
            plannedCalories += c;
            NUTRIENT_KEYS.forEach((k) => {
                totals[k] += Number(info.nutrients?.[k]) || 0;
            });
        }

        return {
            ...slot,
            mealName,
            source: resolved.source,
            eaten,
            calories: Number(info.calories) || 0,
            nutrients: info.nutrients
        };
    });

    const diaryEntries = (healthLogData.foodDiary || [])
        .map((entry, origIdx) => ({ ...entry, _origIdx: origIdx }))
        .filter((f) => f.dayKey === dayKey);

    let diaryCalories = 0;
    diaryEntries.forEach((entry) => {
        const typeMeta = EXTRA_FOOD_DIARY_TYPES.find((t) => t.id.toLowerCase() === String(entry.mealType || "").toLowerCase());
        const fallbackEst = estimateMealNutrition(entry.food || "", typeMeta?.slotHint || "snack");
        const entryCal = Number(entry.calories) > 0 ? Number(entry.calories) : fallbackEst.calories;
        const entryNut = entry.nutrients && typeof entry.nutrients === "object"
            ? entry.nutrients
            : fallbackEst.nutrients;

        totals.calories += entryCal;
        diaryCalories += entryCal;
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(entryNut[k]) || 0;
        });
    });

    const supps = (healthLogData.dailySupplements || {})[dayKey] || [];
    supps.forEach((s) => {
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(s[k]) || 0;
        });
    });

    const dayBabyFeeds = (healthLogData.babyFeeds || {})[dayKey] || [];
    const milkStats = computeBabyFeedsNutrition(dayBabyFeeds);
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

    const plannedCount = plannedMeals.filter((m) => m.mealName).length;
    const eatenCount = plannedMeals.filter((m) => m.mealName && m.eaten).length;

    return {
        targets,
        totals,
        statusMap,
        plannedMeals,
        plannedCount,
        eatenCount,
        plannedCalories,
        diaryEntries,
        diaryCalories,
        supps,
        milkStats
    };
}

function computeWeightSummary(profile) {
    const sortedAsc = (profile?.weightHistory || [])
        .map((w, origIdx) => ({ ...w, _origIdx: origIdx, numVal: parseFloat(w.value) }))
        .filter((w) => !Number.isNaN(w.numVal))
        .sort((a, b) => (a.date || "").localeCompare(b.date || ""));

    const latest = sortedAsc.length > 0 ? sortedAsc[sortedAsc.length - 1] : null;
    const first = sortedAsc.length > 1 ? sortedAsc[0] : null;
    const delta = latest && first ? Math.round((latest.numVal - first.numVal) * 10) / 10 : null;
    const targetWeight = profile?.targetWeight || null;

    return {
        sortedAsc,
        sortedDesc: sortedAsc.slice().reverse(),
        latest,
        delta,
        targetWeight
    };
}

function getAutoSyncedCareVisits() {
    const activeScope = state.activeProfileId || "all";
    const matchesScope = (pid) => {
        if (activeScope === "all") return true;
        return !pid || pid === "all" || pid === activeScope;
    };

    const nonHealthTypes = [
        "car", "auto", "vehicle", "home", "repair", "salon", "hair",
        "school", "parent-teacher", "bank", "tax", "legal"
    ];
    const healthVisitKeywords = [
        "doctor", "dr.", "dr ", "dentist", "dental", "clinic", "checkup", "check-up",
        "visit", "appointment", "appt", "hospital", "pediatric", "obgyn", "ob-gyn",
        "prenatal", "ultrasound", "lab", "blood", "vaccine", "therapy", "physical",
        "eye", "optometrist", "vet", "dermatolog", "specialist", "medical"
    ];

    const unified = [];

    const taskAppts = (state.tasks || []).filter((t) => {
        if (!matchesScope(t.profileId)) return false;
        if (isAppointmentTask(t)) return true;
        if (t.category === "Health") {
            const txt = `${t.title || t.text || ""} ${t.notes || ""}`.toLowerCase();
            return healthVisitKeywords.some((kw) => txt.includes(kw));
        }
        return false;
    });

    const healthTasks = taskAppts.filter((t) => {
        const typeStr = `${t.appointment?.type || ""} ${getAppointmentTypeLabel(t.appointment) || ""}`.toLowerCase();
        if (!typeStr.trim()) return true;
        return !nonHealthTypes.some((nw) => typeStr.includes(nw));
    });
    const chosenTasks = healthTasks.length > 0 ? healthTasks : taskAppts;

    chosenTasks.forEach((t) => {
        const loggedWrapUp = hasAppointmentWrapUp(t);
        unified.push({
            id: `task_${t.id}`,
            rawId: t.id,
            source: "task",
            title: t.title || t.text || "Appointment",
            typeLabel: getAppointmentTypeLabel(t.appointment) || (t.category === "Health" ? "Health Visit" : "Care Visit"),
            date: t.date || "",
            time: t.time || "",
            profileId: t.profileId || "all",
            completed: Boolean(t.completed),
            hasWrapUp: loggedWrapUp,
            notes: t.notes || "",
            raw: t
        });
    });

    (state.reminders || []).forEach((r) => {
        if (!matchesScope(r.profileId)) return;
        const txt = `${r.title || ""} ${r.notes || ""}`.toLowerCase();
        const isMedicalRem = r.type === "medical"
            || (r.type !== "bill" && r.type !== "birthday" && r.type !== "anniversary" && healthVisitKeywords.some((kw) => txt.includes(kw)));
        if (!isMedicalRem) return;

        const effDate = r.recurring === "yearly" && r.date ? getNextAnnualDate(r.date) : (r.date || "");
        unified.push({
            id: `rem_${r.id}`,
            rawId: r.id,
            source: "reminder",
            title: r.title || "Medical Reminder",
            typeLabel: "Medical Reminder",
            date: effDate,
            time: r.time || "",
            profileId: r.profileId || "all",
            completed: Boolean(r.completed),
            hasWrapUp: false,
            notes: r.notes || "",
            raw: r
        });
    });

    const upcoming = unified
        .filter((item) => !item.completed)
        .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "").localeCompare(b.time || ""));

    const wrapUps = unified
        .filter((item) => item.hasWrapUp || item.completed)
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    const all = [...upcoming, ...wrapUps.filter((w) => !upcoming.some((u) => u.id === w.id))];
    return { all, upcoming, wrapUps };
}

function getProfileWellnessGoals(profile) {
    if (!profile) return [];
    const primaryGoals = (profile.wellnessGoals || []).map((g, idx) => ({
        ...g,
        _source: "wellnessGoals",
        _idx: idx,
        id: g.id || `wg_${idx}`
    }));

    const legacyGoals = (profile.healthRecords || [])
        .map((r, idx) => ({ ...r, _origIdx: idx }))
        .filter((r) => r.recordKind === "goal")
        .map((r) => ({
            id: `legacy_hr_${r._origIdx}`,
            title: r.title || "Wellness Goal",
            category: "mind",
            currentValue: Number(r.progress) || 0,
            targetValue: 100,
            unit: "%",
            progress: Math.min(100, Math.max(0, Number(r.progress) || 0)),
            targetDate: r.date || "",
            details: r.details || "",
            _source: "healthRecords",
            _idx: r._origIdx
        }));

    return [...primaryGoals, ...legacyGoals].sort((a, b) => Number((a.progress || 0) >= 100) - Number((b.progress || 0) >= 100));
}

export function renderHealth(container, navigate) {
    if (!container) return;

    if (wellnessChartInstance) {
        wellnessChartInstance.destroy();
        wellnessChartInstance = null;
    }
    if (weightChartInstance) {
        weightChartInstance.destroy();
        weightChartInstance = null;
    }
    if (clinicalCanvasEl) {
        destroyClinicalChart(clinicalCanvasEl);
        clinicalCanvasEl = null;
    }

    const profile = getPrimaryProfile();
    const activeProfileKey = profile?.id || "all";
    if (lastClinicalProfileId !== activeProfileKey) {
        lastClinicalProfileId = activeProfileKey;
        clinicalChartMetric = "auto";
    }

    const canEdit = canEditModule("health");
    const { weekId, data: logData } = getActiveHealthDocMeta(profile, healthWeekDate);
    const dayKey = getSelectedDayKeyForWeek();
    const targets = getNutritionTargetsForProfile(profile);
    const trackerFlags = getEffectiveTrackers(profile);
    const stage = trackerFlags.stage;

    const stageActivities = getActivitiesForStage(stage.tier, MOVEMENT_ACTIVITIES);
    if (!stageActivities[selectedMoveActivity]) {
        selectedMoveActivity = Object.keys(stageActivities)[0] || "walking";
    }

    if (activeHealthTab === "calm" || activeHealthTab === "records") {
        activeHealthTab = "activity";
    }
    const tabOrder = ["daily", "nutrition", "milestones", "activity"];
    if (!trackerFlags[activeHealthTab]) {
        activeHealthTab = tabOrder.find((t) => trackerFlags[t]) || "daily";
    }

    const dayLog = (logData.weeklyLog || {})[dayKey] || {};
    const mood = dayLog.mood || "🙂";
    const energy = Number(dayLog.energy) || 3;
    const water = Number(dayLog.waterIntake) || 0;
    const waterGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
    const idx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[idx === 0 ? 6 : idx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightSleepHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);
    const dayNaps = (logData.naps || {})[dayKey] || [];
    const napSummary = formatNapSummary(dayNaps);
    const totalSleepHrs = Math.round((nightSleepHrs + napSummary.hrs) * 10) / 10;

    const activityStats = computeActivityStats(logData, dayKey, stageActivities);
    const nutritionStats = computeNutritionForDay(profile, weekId, dayKey, logData, nutritionCountMode);
    const weightSummary = computeWeightSummary(profile);
    const readiness = computeBodyReadiness({
        sleepHrs: totalSleepHrs,
        sleepMinGoal: stage.sleepGoal.min,
        water,
        waterGoal,
        energy,
        moodScore: MOOD_TO_SCORE[mood] || 3,
        activeMins: activityStats.todayMins,
        activeTarget: stage.activityGoalType === "daily" ? stage.activityGoalMins : 30
    });

    const pregInfo = trackerFlags.pregnancy ? getPregnancyWeekInfo(profile?.pregnancyStartDate) : null;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(16,185,129,0.14), rgba(56,189,248,0.11), rgba(244,114,182,0.08));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("health", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Daily Snapshot • Nourishment • Milestones &amp; Goals
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>Health Hub</span>
                            ${profile ? `
                                <span class="text-xs font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1.5">
                                    ${renderAnimatedAvatar(profile.avatar, { size: "xs", photoUrl: profile.photoUrl || "", name: profile.name, interactive: false })}
                                    <span>${escapeHtml(profile.name)}</span>
                                    ${stage.friendlyAge ? `<span class="opacity-75">• ${escapeHtml(stage.friendlyAge)}</span>` : ""}
                                </span>
                            ` : ""}
                            <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${stage.pillClass}">${escapeHtml(stage.badge)}</span>
                        </h1>
                        <p class="text-xs sm:text-sm muted-text mt-1">
                            Age-tailored vitals, ${stage.isUnder18 ? "growth-focused nourishment & play" : "balanced nutrition & wellness"}, clinical milestones, and synced care.
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <label class="subtle-card px-3 py-2 rounded-full flex items-center gap-2 text-xs font-semibold cursor-pointer" title="Save new logs to your strictly private vault">
                        <input type="checkbox" id="health-private-toggle" class="app-checkbox" ${privateLogMode ? "checked" : ""}>
                        <span>🔒 Private Logs</span>
                    </label>
                    <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                        <button type="button" id="health-prev-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Week">‹</button>
                        <span class="text-xs font-bold px-2">${escapeHtml(formatWeekRange(healthWeekDate))}</span>
                        <button type="button" id="health-next-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Next Week">›</button>
                    </div>
                </div>
            </section>

            ${renderHealthSnapshotStrip({
                dayKey,
                stage,
                readiness,
                nutritionStats,
                activityStats,
                weightSummary,
                water,
                waterGoal,
                totalSleepHrs,
                napSummary
            })}

            ${trackerFlags.pregnancy ? `
                <section class="surface-card rounded-2xl p-4 border-l-4 border-pink-400 flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        ${renderProductIcon("baby", { size: "md" })}
                        <div class="min-w-0">
                            <p class="text-[11px] font-extrabold uppercase tracking-wider text-pink-500">Prenatal Milestone (Enabled Tracker)</p>
                            <p class="font-display font-bold text-base mt-0.5">
                                ${pregInfo
                                    ? `Week ${pregInfo.week} (Trimester ${pregInfo.trimester}) — size of a ${escapeHtml(pregInfo.size.fruit)}`
                                    : "Set pregnancy start date in People → Edit Profile to view weekly milestones."
                                }
                            </p>
                            ${pregInfo ? `<p class="text-xs muted-text mt-0.5">${escapeHtml(pregInfo.tip)}</p>` : ""}
                        </div>
                    </div>
                    <button type="button" id="health-goto-people-preg" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">Manage in People →</button>
                </section>
            ` : ""}

            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="subtab-bar">
                    ${trackerFlags.daily ? `
                        <button type="button" data-health-tab="daily" class="subtab-btn inline-flex items-center gap-1.5 ${activeHealthTab === "daily" ? "active" : ""}">
                            ${renderKawaiiIcon("hydration", { size: "xs", animate: false })}
                            <span>Overview &amp; Daily Vitals</span>
                        </button>
                    ` : ""}
                    ${trackerFlags.nutrition ? `
                        <button type="button" data-health-tab="nutrition" class="subtab-btn inline-flex items-center gap-1.5 ${activeHealthTab === "nutrition" ? "active" : ""}">
                            ${renderKawaiiIcon("meals", { size: "xs", animate: false })}
                            <span>Nutrition &amp; Meds</span>
                        </button>
                    ` : ""}
                    ${trackerFlags.milestones ? `
                        <button type="button" data-health-tab="milestones" class="subtab-btn inline-flex items-center gap-1.5 ${activeHealthTab === "milestones" ? "active" : ""}">
                            ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                            <span>Milestones</span>
                        </button>
                    ` : ""}
                    ${trackerFlags.activity ? `
                        <button type="button" data-health-tab="activity" class="subtab-btn inline-flex items-center gap-1.5 ${activeHealthTab === "activity" ? "active" : ""}">
                            ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                            <span>Activity &amp; Wellness Goals</span>
                        </button>
                    ` : ""}
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    ${DAYS_ORDER.map((dk) => `
                        <button
                            type="button"
                            data-health-day="${dk}"
                            class="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${dk === dayKey ? "btn-primary" : "btn-secondary"}"
                            title="Inspect ${DAY_LABELS[dk]}'s health data"
                        >
                            ${DAY_LABELS[dk]}
                        </button>
                    `).join("")}
                    ${(trackerFlags.hiddenTabCount > 0 || showAllTrackerTabs) ? `
                        <button type="button" id="health-toggle-all-tabs-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold ml-1">
                            ${showAllTrackerTabs ? "Profile Trackers" : `All Tabs (+${trackerFlags.hiddenTabCount})`}
                        </button>
                    ` : ""}
                </div>
            </div>

            <div id="health-tab-mount">
                ${activeHealthTab === "daily"
                    ? renderDailyWellnessTab(profile, logData, dayKey, targets, activityStats, nutritionStats, trackerFlags, canEdit)
                    : activeHealthTab === "nutrition"
                        ? renderNutritionAndMedsTab(profile, weekId, dayKey, logData, nutritionStats, activityStats, trackerFlags, canEdit)
                        : activeHealthTab === "milestones"
                            ? renderMilestonesTab(profile)
                            : renderActivityWeightGoalsTab(profile, logData, dayKey, activityStats, weightSummary, stageActivities, trackerFlags, canEdit)
                }
            </div>
        </div>
    `;

    bindHealthEvents(container, navigate, profile, weekId, dayKey, logData, targets, stageActivities, trackerFlags, canEdit);

    if (activeHealthTab === "daily" && weeklyTrendsView === "chart") {
        mountWeeklyWellnessChart(container, profile, logData, activityStats, canEdit);
    } else if (activeHealthTab === "milestones") {
        clinicalCanvasEl = container.querySelector("#health-clinical-chart");
        if (clinicalCanvasEl) {
            const activeMetricBtn = container.querySelector("[data-clinical-metric].btn-primary");
            const resolvedMetric = activeMetricBtn?.dataset.clinicalMetric || clinicalChartMetric;
            mountClinicalChart(clinicalCanvasEl, {
                profile,
                tasks: state.tasks || [],
                healthLogs: state.healthLogs || {},
                metric: resolvedMetric
            });
        }
    } else if (activeHealthTab === "activity") {
        mountWeightTrendChart(container, weightSummary);
    }
}

function renderHealthSnapshotStrip({
    dayKey,
    stage,
    readiness,
    nutritionStats,
    activityStats,
    weightSummary,
    water,
    waterGoal,
    totalSleepHrs,
    napSummary
}) {
    const consumed = nutritionStats.totals.calories;
    const burned = activityStats.todayBurn;
    const netKcal = Math.max(0, consumed - burned);
    const calGoal = nutritionStats.targets.calories || 2000;
    const milkOz = nutritionStats.milkStats?.totalOz || 0;
    const totalBitesCount = nutritionStats.plannedCount + nutritionStats.diaryEntries.length + (nutritionStats.milkStats?.feedCount || 0);
    const energyPct = stage.isUnder18
        ? Math.min(100, Math.round((totalBitesCount / 5) * 100))
        : Math.min(100, Math.round((consumed / Math.max(1, calGoal)) * 100));

    const isDailyActGoal = stage.activityGoalType === "daily";
    const actGoalTarget = stage.activityGoalMins || 150;
    const actProgressVal = isDailyActGoal ? activityStats.todayMins : activityStats.weeklyIntensityMins;
    const actPct = Math.min(100, Math.round((actProgressVal / Math.max(1, actGoalTarget)) * 100));

    const latestW = weightSummary.latest;
    const deltaStr = weightSummary.delta !== null
        ? `${weightSummary.delta > 0 ? "+" : ""}${weightSummary.delta} ${latestW?.unit || "lbs"}`
        : "Log 2+ for trend";

    const v = activityStats.todayVitals || {};
    const vitalsPill = v.bpSys && v.bpDia
        ? `🩺 ${v.bpSys}/${v.bpDia}`
        : (v.restingHr ? `❤️ ${v.restingHr} bpm` : `✨ ${deltaStr}`);

    return `
        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">

            <button
                type="button"
                data-snapshot-jump="daily"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2.5 w-full h-full"
                style="--snap-i: 0; background: linear-gradient(145deg, ${readiness.tint}, transparent 78%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full health-pulse-dot" style="background:${readiness.color}; color:${readiness.color};"></span>
                        <span>${escapeHtml(stage.snapshotLabels.card1)}</span>
                    </span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${readiness.badgeClass}">${escapeHtml(readiness.label)}</span>
                </div>

                <div class="flex items-center gap-3">
                    ${render3DReadinessCrystalSVG(readiness.score, readiness.color)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-base font-extrabold leading-tight">Feeling ${escapeHtml(readiness.label)}</p>
                        <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                            <span class="px-2 py-0.5 rounded-full subtle-card">${stage.hydrationIcon} ${water}/${waterGoal}</span>
                            <span class="px-2 py-0.5 rounded-full subtle-card">😴 ${totalSleepHrs > 0 ? `${totalSleepHrs}h` : "--"}${napSummary.count > 0 ? ` (${napSummary.count}n)` : ""}</span>
                        </div>
                    </div>
                </div>
            </button>

            <button
                type="button"
                data-snapshot-jump="nutrition"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2.5 w-full h-full"
                style="--snap-i: 1; background: linear-gradient(145deg, rgba(245,158,11,0.16), transparent 78%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(stage.snapshotLabels.card2)}</span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">${DAY_LABELS[dayKey]} • ${stage.isUnder18 ? `${totalBitesCount} logged` : `${energyPct}%`}</span>
                </div>

                <div class="flex items-center gap-3">
                    ${render3DEnergyBowlSVG(energyPct, stage.isUnder18)}
                    <div class="min-w-0 flex-1 space-y-1">
                        ${stage.isUnder18 ? `
                            <p class="font-display text-lg font-extrabold leading-tight">${milkOz > 0 ? `${escapeHtml(formatMilkVolume(milkOz, "oz"))}` : `${nutritionStats.eatenCount}/${Math.max(1, nutritionStats.plannedCount)}`} <span class="text-[11px] font-semibold muted-text">${milkOz > 0 ? "milk" : "eaten"}</span></p>
                            <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                                <span class="px-2 py-0.5 rounded-full subtle-card">🍽️ ${nutritionStats.plannedCount + nutritionStats.diaryEntries.length} food</span>
                                <span class="px-2 py-0.5 rounded-full subtle-card">✨ Growth</span>
                            </div>
                        ` : `
                            <p class="font-display text-lg font-extrabold leading-tight">${consumed} <span class="text-[11px] font-semibold muted-text">/ ${calGoal}</span></p>
                            <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                                ${stage.showCalorieBurn
                                    ? `<span class="px-2 py-0.5 rounded-full subtle-card">🔥 -${burned}</span><span class="px-2 py-0.5 rounded-full subtle-card">Net ${netKcal}</span>`
                                    : `<span class="px-2 py-0.5 rounded-full subtle-card">✓ ${nutritionStats.eatenCount}/${nutritionStats.plannedCount} eaten</span>`
                                }
                            </div>
                        `}
                    </div>
                </div>
            </button>

            <button
                type="button"
                data-snapshot-jump="activity"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2.5 w-full h-full"
                style="--snap-i: 2; background: linear-gradient(145deg, rgba(16,185,129,0.16), transparent 78%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(stage.snapshotLabels.card3)}</span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">${activityStats.activeDaysCount}/7 days</span>
                </div>

                <div class="flex items-center gap-3">
                    ${render3DActiveTowersSVG(actPct, activityStats.activeDaysCount)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-lg font-extrabold leading-tight">${activityStats.todayMins}m <span class="text-[11px] font-semibold muted-text">today</span></p>
                        <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                            <span class="px-2 py-0.5 rounded-full subtle-card">
                                ${isDailyActGoal
                                    ? `🎯 ${activityStats.todayMins}/${actGoalTarget}m`
                                    : stage.tier === "senior"
                                        ? `🌿 ${activityStats.balanceDays}/3 bal`
                                        : `⚡ ${activityStats.weeklyIntensityMins}/${actGoalTarget}m`
                                }
                            </span>
                            ${activityStats.todaySteps > 0 ? `<span class="px-2 py-0.5 rounded-full subtle-card">👟 ${activityStats.todaySteps.toLocaleString()}</span>` : ""}
                        </div>
                    </div>
                </div>
            </button>

            <button
                type="button"
                data-snapshot-jump="milestones"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2.5 w-full h-full"
                style="--snap-i: 3; background: linear-gradient(145deg, rgba(139,92,246,0.16), rgba(236,72,153,0.08), transparent 80%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(stage.snapshotLabels.card4)}</span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full app-pill">${weightSummary.targetWeight?.value ? `Goal ${escapeHtml(weightSummary.targetWeight.value)}` : "Milestones"}</span>
                </div>

                <div class="flex items-center gap-3">
                    ${render3DVitalsHeartSVG(Boolean(latestW || v.restingHr || v.bpSys))}
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-lg font-extrabold leading-tight truncate">
                            ${latestW ? `${escapeHtml(latestW.value)} <span class="text-xs font-semibold muted-text">${escapeHtml(latestW.unit || "lbs")}</span>` : "Growth & Curves"}
                        </p>
                        <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                            <span class="px-2 py-0.5 rounded-full subtle-card truncate max-w-full">${escapeHtml(vitalsPill)}</span>
                        </div>
                    </div>
                </div>
            </button>
        </section>
    `;
}

function renderDailyWellnessTab(profile, logData, dayKey, targets, activityStats, nutritionStats, trackerFlags, canEdit) {
    const stage = trackerFlags.stage;
    const dayLog = (logData.weeklyLog || {})[dayKey] || {};
    const mood = dayLog.mood || "🙂";
    const energy = Number(dayLog.energy) || 3;
    const stress = Number(dayLog.stress) || 2;
    const moodTags = Array.isArray(dayLog.moodTags) ? dayLog.moodTags : [];
    const moodNote = String(dayLog.moodNote || "");

    const water = Number(dayLog.waterIntake) || 0;
    const waterGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
    const waterPct = Math.min(100, Math.round((water / Math.max(1, waterGoal)) * 100));

    const hydrationLogsDay = (logData.hydrationLogs || {})[dayKey] || [];
    const periodCounts = { morning: 0, afternoon: 0, evening: 0 };
    const drinkCounts = { water: 0, tea: 0, electrolyte: 0, bottle: 0 };
    hydrationLogsDay.forEach((h) => {
        const amt = Number(h.amount) || 1;
        if (periodCounts[h.timeOfDay] !== undefined) periodCounts[h.timeOfDay] += amt;
        if (drinkCounts[h.kind] !== undefined) drinkCounts[h.kind] += amt;
    });

    const idx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[idx === 0 ? 6 : idx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const nightSleepHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);
    const dayNaps = (logData.naps || {})[dayKey] || [];
    const napSummary = formatNapSummary(dayNaps);
    const totalSleepHrs = Math.round((nightSleepHrs + napSummary.hrs) * 10) / 10;

    const usesBabySleepSync = Boolean(trackerFlags.babySleep && trackerFlags.hasBabyCare);
    const lastNapEnd = dayNaps.slice().reverse().find((n) => n.endTime)?.endTime || "";
    const effectiveLastWake = (logData.lastWakeTime || {})[dayKey] || lastNapEnd || sleepPair.wake || "";
    const napEstimate = usesBabySleepSync ? computeNextNapEstimate(effectiveLastWake, profile) : null;

    const energyInfo = ENERGY_META[energy] || ENERGY_META[3];
    const stressInfo = STRESS_LEVELS.find((s) => s.level === stress) || STRESS_LEVELS[1];
    const summaryText = getDeterministicWellnessSummary({
        moodScore: MOOD_TO_SCORE[mood] || 3,
        energy,
        waterIntake: water,
        waterGoal,
        sleepHours: totalSleepHrs
    });

    const dayDiapers = (logData.diaperLogs || {})[dayKey] || [];
    const wetCount = dayDiapers.filter((d) => d.type === "wet" || d.type === "both").length;
    const dirtyCount = dayDiapers.filter((d) => d.type === "dirty" || d.type === "both").length;
    const milkStats = nutritionStats.milkStats;
    const medCompletions = logData.medicationCompletions || [];
    const lastDose = medCompletions.length > 0 ? medCompletions[medCompletions.length - 1] : null;
    const lastEatenMeal = nutritionStats.plannedMeals.slice().reverse().find((m) => m.mealName && m.eaten);
    const v = activityStats.todayVitals || {};

    const sleepArrWeek = DAYS_ORDER.map((d, i) => {
        const prev = DAYS_ORDER[i === 0 ? 6 : i - 1];
        const night = calcSleepHours((logData.sleep || {})[prev]?.sleep, (logData.sleep || {})[prev]?.wake);
        const naps = formatNapSummary((logData.naps || {})[d] || []).hrs;
        return Math.round((night + naps) * 10) / 10;
    });
    const activeMinsWeek = DAYS_ORDER.map((d) => activityStats.byDayMins[d] || 0);

    return `
        <div class="space-y-5">

            ${trackerFlags.hasBabyCare ? `
                <section class="surface-card rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3" style="background: linear-gradient(135deg, rgba(244,114,182,0.14), rgba(251,191,36,0.12));">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                            ${renderKawaiiIcon("baby-care", { size: "md", animate: false })}
                        </div>
                        <div class="min-w-0">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider text-pink-600 dark:text-pink-300">Baby &amp; Little Care Studio Active (${DAY_LABELS[dayKey]})</p>
                            <div class="flex flex-wrap items-center gap-1.5 text-xs font-bold mt-0.5">
                                <span class="px-2.5 py-0.5 rounded-full subtle-card">🍼 ${escapeHtml(formatMilkVolume(milkStats.totalOz, "oz"))} (${milkStats.feedCount} feed${milkStats.feedCount === 1 ? "" : "s"})</span>
                                <span class="px-2.5 py-0.5 rounded-full subtle-card">🧷 💧${wetCount} • 💩${dirtyCount}</span>
                                <span class="px-2.5 py-0.5 rounded-full subtle-card">🌙 ${napSummary.count} nap${napSummary.count === 1 ? "" : "s"} (${napSummary.totalMins}m)</span>
                            </div>
                        </div>
                    </div>
                    <button type="button" id="health-open-babycare-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold flex-shrink-0">
                        🍼 Open Baby &amp; Little Care →
                    </button>
                </section>
            ` : ""}

            ${stage.showCaregiverCard && !trackerFlags.hasBabyCare ? `
                <section class="surface-card rounded-3xl p-4 border-l-4 border-sky-400 flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5">
                        <span class="w-9 h-9 rounded-2xl subtle-card flex items-center justify-center text-base">🫶</span>
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-300">Caregiver Quick Handoff • ${escapeHtml(profile?.name || "")} (${DAY_LABELS[dayKey]})</p>
                            <div class="flex flex-wrap items-center gap-2 text-xs font-bold mt-0.5">
                                <span class="px-2.5 py-0.5 rounded-full subtle-card">🍽️ ${lastEatenMeal ? escapeHtml(lastEatenMeal.label) : `${nutritionStats.eatenCount}/${nutritionStats.plannedCount} meals`}</span>
                                <span class="px-2.5 py-0.5 rounded-full subtle-card">😴 ${totalSleepHrs > 0 ? `${totalSleepHrs}h` : "--"}${napSummary.count > 0 ? ` (${napSummary.count} nap${napSummary.count > 1 ? "s" : ""})` : ""}</span>
                                <span class="px-2.5 py-0.5 rounded-full subtle-card">💊 ${lastDose ? `${escapeHtml(lastDose.name)} (${escapeHtml(new Date(lastDose.completedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))})` : "No dose logged"}</span>
                            </div>
                        </div>
                    </div>
                </section>
            ` : ""}

            ${stage.showVitalsFirst ? `
                <section class="surface-card rounded-3xl p-4 space-y-3 border-l-4 border-teal-400">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-base flex items-center gap-2">
                            <span>🩺</span>
                            <span>Senior Daily Vitals Snapshot (${DAY_LABELS[dayKey]})</span>
                        </h2>
                        ${canEdit ? `<button type="button" id="edit-vitals-btn-daily" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">Log Vitals</button>` : ""}
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div class="subtle-card p-3"><p class="text-[10px] font-bold uppercase muted-text">Blood Pressure</p><p class="font-display text-xl font-extrabold text-indigo-500 mt-0.5">${v.bpSys && v.bpDia ? `${escapeHtml(v.bpSys)}/${escapeHtml(v.bpDia)}` : "--/--"}</p></div>
                        <div class="subtle-card p-3"><p class="text-[10px] font-bold uppercase muted-text">Heart Rate</p><p class="font-display text-xl font-extrabold text-rose-500 mt-0.5">${v.restingHr ? `${escapeHtml(v.restingHr)} bpm` : "--"}</p></div>
                        <div class="subtle-card p-3"><p class="text-[10px] font-bold uppercase muted-text">Temperature</p><p class="font-display text-xl font-extrabold text-amber-500 mt-0.5">${v.tempF ? `${escapeHtml(v.tempF)}°F` : "--"}</p></div>
                        <div class="subtle-card p-3"><p class="text-[10px] font-bold uppercase muted-text">Daily Steps</p><p class="font-display text-xl font-extrabold text-emerald-500 mt-0.5">${activityStats.todaySteps > 0 ? activityStats.todaySteps.toLocaleString() : "--"}</p></div>
                    </div>
                </section>
            ` : ""}

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">

                <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 h-full" style="background: linear-gradient(150deg, rgba(56,189,248,0.12), rgba(14,165,233,0.04), transparent 80%);">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            ${renderKawaiiIcon("hydration", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">${stage.tier === "toddler" ? "Sippy Cup Hydration Pro" : stage.tier === "baby" ? "Feeds & Hydration" : "Hydration Tracker Pro"}</h2>
                                <p class="text-[11px] muted-text">Track drink types, daily pacing &amp; custom goal</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5">
                            <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300">${waterPct}%</span>
                            ${canEdit ? `<button type="button" id="water-edit-goal-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold" title="Change daily hydration goal">🎯 Goal: ${waterGoal}</button>` : ""}
                        </div>
                    </div>

                    <div class="flex flex-col sm:flex-row items-center gap-4">
                        <div class="flex flex-col items-center gap-1">
                            ${render3DHydrationTumblerSVG(waterPct, { sizeClass: "w-24 h-28", showFace: true })}
                            <p class="font-display text-xl font-extrabold leading-none">
                                ${water} <span class="text-xs font-semibold muted-text">/ ${waterGoal} ${escapeHtml(stage.hydrationUnit)}</span>
                            </p>
                        </div>

                        <div class="flex-1 w-full space-y-3">
                            <div class="grid grid-cols-2 gap-2">
                                ${HYDRATION_DRINK_ACTIONS.map((d) => `
                                    <button
                                        type="button"
                                        data-water-add="${d.amount}"
                                        data-water-kind="${d.kind}"
                                        data-water-label="${d.label}"
                                        class="vc-drink-btn subtle-card px-3 py-2 flex items-center justify-center gap-1.5 text-xs font-extrabold cursor-pointer"
                                        ${canEdit ? "" : "disabled"}
                                    >
                                        <span class="text-base leading-none">${d.icon}</span>
                                        <span>${d.label}</span>
                                    </button>
                                `).join("")}
                            </div>

                            <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                                    <span class="px-2 py-0.5 rounded-full ${periodCounts.morning > 0 ? "bg-amber-400/22 text-amber-700 dark:text-amber-300" : "subtle-card muted-text"}">🌅 AM ${periodCounts.morning}</span>
                                    <span class="px-2 py-0.5 rounded-full ${periodCounts.afternoon > 0 ? "bg-sky-400/22 text-sky-700 dark:text-sky-300" : "subtle-card muted-text"}">☀️ PM ${periodCounts.afternoon}</span>
                                    <span class="px-2 py-0.5 rounded-full ${periodCounts.evening > 0 ? "bg-violet-400/22 text-violet-700 dark:text-violet-300" : "subtle-card muted-text"}">🌙 Eve ${periodCounts.evening}</span>
                                </div>
                                ${canEdit ? `<button type="button" id="water-minus-btn" class="btn-secondary px-3 py-1 rounded-full text-xs font-extrabold" ${water <= 0 ? "disabled" : ""} title="Undo last drink">−1 Undo</button>` : ""}
                            </div>
                        </div>
                    </div>

                    <div class="pt-2 border-t app-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span class="muted-text font-semibold">
                            ${water >= waterGoal
                                ? "🏆 Hydration target reached — glowing steady!"
                                : `${Math.max(0, waterGoal - water)} more ${escapeHtml(stage.hydrationUnit)} to reach your daily target`
                            }
                        </span>
                        ${hydrationLogsDay.length > 0 ? `
                            <div class="flex flex-wrap gap-1">
                                ${drinkCounts.water > 0 ? `<span class="subtle-card px-2 py-0.2 rounded-full text-[10px] font-bold">💧 ${drinkCounts.water}</span>` : ""}
                                ${drinkCounts.tea > 0 ? `<span class="subtle-card px-2 py-0.2 rounded-full text-[10px] font-bold">🫖 ${drinkCounts.tea}</span>` : ""}
                                ${drinkCounts.electrolyte > 0 ? `<span class="subtle-card px-2 py-0.2 rounded-full text-[10px] font-bold">⚡ ${drinkCounts.electrolyte}</span>` : ""}
                                ${drinkCounts.bottle > 0 ? `<span class="subtle-card px-2 py-0.2 rounded-full text-[10px] font-bold">🥤 ${drinkCounts.bottle}</span>` : ""}
                            </div>
                        ` : ""}
                    </div>
                </section>

                <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3.5 h-full" style="background: linear-gradient(150deg, rgba(168,85,247,0.12), rgba(244,114,182,0.08), transparent 80%);">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            ${renderKawaiiIcon("sparkles", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">${stage.isLittle ? "Mood Weather &amp; Comfort Pro" : "Mood, Energy &amp; Calmness Pro"}</h2>
                                <p class="text-[11px] muted-text">Track emotional weather, energy core, stress &amp; context</p>
                            </div>
                        </div>
                        <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full app-pill ${stressInfo.color}">${stressInfo.icon} ${stressInfo.label}</span>
                    </div>

                    <div class="subtle-card p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                        <div class="flex items-center gap-2.5">
                            ${render3DMoodWeatherSVG(mood)}
                            <div>
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Mood Weather</p>
                                <p class="font-display text-sm font-extrabold">${mood === "🥰" ? "Radiant Joy" : mood === "😊" ? "Bright & Happy" : mood === "🙂" ? "Steady & Okay" : mood === "😐" ? "Low-Key Fog" : "Gentle Care Day"}</p>
                                <p class="text-[11px] font-bold ${energyInfo.color}">${energyInfo.emoji} ${energyInfo.label} Energy</p>
                            </div>
                        </div>
                        <div class="flex flex-col items-end">
                            <span class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text">3D Energy Core (${energy}/5)</span>
                            ${render3DEnergyCoreSVG(energy)}
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Mood</p>
                            <div class="flex justify-between subtle-card px-2 py-1 rounded-full">
                                ${Object.keys(MOOD_TO_SCORE).map((em) => `
                                    <button type="button" class="mood-btn text-xl ${mood === em ? "selected" : ""}" data-set-mood="${em}" ${canEdit ? "" : "disabled"}>${em}</button>
                                `).join("")}
                            </div>
                        </div>
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Energy (1–5)</p>
                            <div class="flex justify-between subtle-card px-2 py-1 rounded-full">
                                ${Object.entries(ENERGY_META).map(([lvl, meta]) => `
                                    <button type="button" class="energy-btn text-lg ${energy === Number(lvl) ? "selected" : ""}" data-set-energy="${lvl}" title="${meta.label}" ${canEdit ? "" : "disabled"}>${meta.emoji}</button>
                                `).join("")}
                            </div>
                        </div>
                    </div>

                    <div class="space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Calmness / Stress</span>
                            <div class="flex items-center gap-1">
                                ${STRESS_LEVELS.map((st) => `
                                    <button type="button" data-set-stress="${st.level}" class="duration-chip-btn !px-2 !py-0.5 !text-[10.5px] ${stress === st.level ? "active" : ""}" title="${st.label}" ${canEdit ? "" : "disabled"}>${st.icon}</button>
                                `).join("")}
                            </div>
                        </div>

                        <div class="flex flex-wrap gap-1">
                            ${MOOD_CONTEXT_TAGS.map((tag) => {
                                const isOn = moodTags.includes(tag.id);
                                return `<button type="button" data-toggle-mood-tag="${tag.id}" class="diary-choice-pill !py-0.5 !px-2 !text-[10px] ${isOn ? "active" : ""}" ${canEdit ? "" : "disabled"}>${tag.label}</button>`;
                            }).join("")}
                        </div>

                        ${canEdit ? `
                            <form id="mood-note-form" class="flex gap-1.5 pt-0.5">
                                <input id="mood-note-input" value="${escapeHtml(moodNote)}" class="app-input flex-1 px-3 py-1.5 rounded-full text-xs" placeholder="Quick journal note for ${DAY_LABELS[dayKey]} (e.g., great morning walk)...">
                                <button type="submit" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold flex-shrink-0">Save</button>
                            </form>
                        ` : (moodNote ? `<p class="text-xs italic muted-text">"${escapeHtml(moodNote)}"</p>` : "")}
                    </div>
                </section>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">

                <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3 h-full">
                    <div class="space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <h2 class="font-display font-bold text-base flex items-center gap-2">
                                ${renderKawaiiIcon("health", { size: "sm", animate: false })}
                                <span>Daily Summary (${DAY_LABELS[dayKey]})</span>
                            </h2>
                            ${canEdit ? `
                                <button type="button" id="edit-today-wellness-btn" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit Day Log">
                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                </button>
                            ` : ""}
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                            <div class="subtle-card p-2.5"><span class="block text-[10px] muted-text font-bold">Mood</span><span class="font-extrabold text-sm">${mood} ${stressInfo.icon}</span></div>
                            <div class="subtle-card p-2.5"><span class="block text-[10px] muted-text font-bold">Energy</span><span class="font-extrabold text-sm ${energyInfo.color}">${energyInfo.emoji} ${energyInfo.label}</span></div>
                            <div class="subtle-card p-2.5"><span class="block text-[10px] muted-text font-bold">Hydration</span><span class="font-extrabold text-sm text-sky-500">${water}/${waterGoal}</span></div>
                            <div class="subtle-card p-2.5"><span class="block text-[10px] muted-text font-bold">Total Sleep</span><span class="font-extrabold text-sm">${totalSleepHrs > 0 ? `${totalSleepHrs} hrs` : "--"}</span></div>
                            <div class="subtle-card p-2.5"><span class="block text-[10px] muted-text font-bold">${stage.isLittle ? "Playtime" : "Active Time"}</span><span class="font-extrabold text-sm text-emerald-500">${activityStats.todayMins} min</span></div>
                            <div class="subtle-card p-2.5"><span class="block text-[10px] muted-text font-bold">Meals / Bites</span><span class="font-extrabold text-sm">${nutritionStats.eatenCount}/${nutritionStats.plannedCount}</span></div>
                        </div>
                    </div>
                    <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-emerald-500">
                        ${escapeHtml(summaryText)}
                    </div>
                </section>

                <section class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3 h-full">
                    <div>
                        <div class="flex items-center justify-between gap-2">
                            <h2 class="font-display font-bold text-base flex items-center gap-2">
                                ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                                <span>Sleep${trackerFlags.naps ? " &amp; Naps" : " Monitor"}</span>
                            </h2>
                            ${canEdit ? `<button type="button" id="open-sleep-modal-btn" class="text-xs font-bold accent-gradient-text hover:underline">Edit →</button>` : ""}
                        </div>
                        <div class="text-center py-2.5 cursor-pointer" id="open-sleep-modal-card">
                            <p class="font-display text-4xl font-extrabold">${totalSleepHrs > 0 ? totalSleepHrs : "--"} <span class="text-base font-semibold muted-text">hrs</span></p>
                            <p class="text-[11px] font-bold muted-text mt-0.5">Goal: ${escapeHtml(stage.sleepGoal.label)}</p>
                            <p class="text-[11px] muted-text mt-0.5">
                                ${sleepPair.sleep && sleepPair.wake
                                    ? `Night: ${escapeHtml(formatTime12h(sleepPair.sleep))} → ${escapeHtml(formatTime12h(sleepPair.wake))} (${nightSleepHrs}h)`
                                    : "Tap to log bedtime & wake time"
                                }
                            </p>
                        </div>

                        ${usesBabySleepSync ? `
                            <div class="pt-2.5 border-t app-border space-y-2">
                                <div class="flex items-center justify-between text-[11px]">
                                    <span class="font-extrabold muted-text">🌙 Synced Naps: ${napSummary.count} (${napSummary.totalMins}m)</span>
                                    <span class="text-[10px] font-bold text-violet-500">SweetSpot</span>
                                </div>
                                ${napEstimate ? `
                                    <p class="text-[11px] font-semibold text-center px-2.5 py-1 rounded-full subtle-card truncate">
                                        ✨ ${escapeHtml(napEstimate.statusLabel)}
                                    </p>
                                ` : ""}
                                <button type="button" id="health-sleep-babycare-btn" class="btn-secondary w-full py-1.5 rounded-full text-[11px] font-bold">
                                    🍼 Manage Naps &amp; SweetSpot →
                                </button>
                            </div>
                        ` : trackerFlags.naps ? `
                            <div class="pt-2 border-t app-border space-y-2">
                                <div class="flex items-center justify-between text-[11px]">
                                    <span class="font-extrabold muted-text">🌙 Rest / Naps (${napSummary.count} • ${napSummary.totalMins}m)</span>
                                    ${canEdit ? `<button type="button" id="quick-add-nap-btn" class="btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-bold">+ Nap</button>` : ""}
                                </div>
                                ${dayNaps.length > 0 ? `
                                    <div class="flex flex-wrap gap-1.5">
                                        ${dayNaps.map((n, nIdx) => `
                                            <span class="nap-pill">
                                                <span>🌙 ${escapeHtml(n.label || `Nap ${nIdx + 1}`)}: ${n.mins}m</span>
                                                ${canEdit ? `<button type="button" data-del-nap-idx="${nIdx}" class="opacity-70 hover:text-rose-500 font-bold" title="Remove nap">✕</button>` : ""}
                                            </span>
                                        `).join("")}
                                    </div>
                                ` : ""}
                            </div>
                        ` : ""}
                    </div>
                    <p class="text-xs muted-text text-center">
                        ${totalSleepHrs === 0
                            ? `Aim for ${stage.sleepGoal.min}–${stage.sleepGoal.max} hrs for optimal daily readiness.`
                            : totalSleepHrs < stage.sleepGoal.min
                                ? `Under ${stage.sleepGoal.min}h goal — consider an earlier cozy wind-down.`
                                : "Right inside the healthy age-based sleep range! ✨"
                        }
                    </p>
                </section>
            </div>

            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                        <div>
                            <h2 class="font-display font-bold text-lg">Weekly Wellness &amp; Activity Trends</h2>
                            <p class="text-xs muted-text">
                                ${weeklyTrendsView === "skyline"
                                    ? "Interactive 3D isometric skyline — tap any day pedestal to edit mood, energy &amp; hydration."
                                    : "Classic combined chart — click any day bar to edit mood, energy, or hydration."
                                }
                            </p>
                        </div>
                    </div>

                    <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                        <button type="button" data-trends-view="skyline" class="px-3 py-1 rounded-full ${weeklyTrendsView === "skyline" ? "btn-primary" : ""}">🏙️ 3D Skyline</button>
                        <button type="button" data-trends-view="chart" class="px-3 py-1 rounded-full ${weeklyTrendsView === "chart" ? "btn-primary" : ""}">📊 Classic Chart</button>
                    </div>
                </div>

                ${weeklyTrendsView === "skyline"
                    ? render3DWeeklySkyline({
                        daysOrder: DAYS_ORDER,
                        dayLabels: DAY_LABELS,
                        weeklyLog: logData.weeklyLog || {},
                        sleepArr: sleepArrWeek,
                        activeMinsArr: activeMinsWeek,
                        selectedDayKey: dayKey,
                        canEdit
                    })
                    : `
                        <div class="h-64 sm:h-72 relative">
                            <canvas id="health-wellness-chart"></canvas>
                        </div>
                    `
                }
            </section>
        </div>
    `;
}

function mountWeeklyWellnessChart(container, profile, logData, activityStats, canEdit) {
    const canvas = container.querySelector("#health-wellness-chart");
    if (!canvas || typeof Chart === "undefined") return;

    const weeklyLog = logData.weeklyLog || {};
    const sleepMap = logData.sleep || {};
    const napsMap = logData.naps || {};
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const tickColor = isDark ? "#94a3b8" : "#64748b";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";

    const energyArr = DAYS_ORDER.map((d) => Number(weeklyLog[d]?.energy) || 0);
    const moodArr = DAYS_ORDER.map((d) => MOOD_TO_SCORE[weeklyLog[d]?.mood] || 0);
    const sleepArr = DAYS_ORDER.map((d, i) => {
        const prev = DAYS_ORDER[i === 0 ? 6 : i - 1];
        const night = calcSleepHours(sleepMap[prev]?.sleep, sleepMap[prev]?.wake);
        const naps = formatNapSummary(napsMap[d] || []).hrs;
        return Math.round((night + naps) * 10) / 10;
    });
    const activeScaledArr = DAYS_ORDER.map((d) => Math.round(((activityStats.byDayMins[d] || 0) / 10) * 10) / 10);

    wellnessChartInstance = new Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
            labels: DAYS_ORDER.map((d) => DAY_LABELS[d]),
            datasets: [
                {
                    label: "Energy (1-5)",
                    data: energyArr,
                    type: "line",
                    borderColor: "#f59e0b",
                    backgroundColor: "rgba(245, 158, 11, 0.15)",
                    tension: 0.35,
                    borderWidth: 2.5,
                    yAxisID: "y"
                },
                {
                    label: "Mood (1-5)",
                    data: moodArr,
                    type: "line",
                    borderColor: "#8b5cf6",
                    backgroundColor: "rgba(139, 92, 246, 0.15)",
                    tension: 0.35,
                    borderWidth: 2.5,
                    yAxisID: "y"
                },
                {
                    label: "Sleep (hrs)",
                    data: sleepArr,
                    type: "bar",
                    backgroundColor: "rgba(56, 189, 248, 0.62)",
                    borderRadius: 8,
                    yAxisID: "y1"
                },
                {
                    label: "Active (×10 min)",
                    data: activeScaledArr,
                    type: "bar",
                    backgroundColor: "rgba(16, 185, 129, 0.62)",
                    borderRadius: 8,
                    yAxisID: "y1"
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            onClick: (evt) => {
                if (!canEdit || !wellnessChartInstance) return;
                const pts = wellnessChartInstance.getElementsAtEventForMode(evt, "index", { intersect: false }, true);
                if (pts.length > 0) {
                    const clickedDayKey = DAYS_ORDER[pts[0].index];
                    openEditDayLogModal(profile, logData, clickedDayKey);
                }
            },
            scales: {
                x: { ticks: { color: tickColor }, grid: { display: false } },
                y: { position: "left", min: 0, max: 5, ticks: { stepSize: 1, color: tickColor }, grid: { color: gridColor } },
                y1: { position: "right", min: 0, max: 16, ticks: { color: "#38bdf8" }, grid: { drawOnChartArea: false } }
            },
            plugins: {
                legend: { labels: { color: tickColor, usePointStyle: true } }
            }
        }
    });
}

function renderNutritionAndMedsTab(profile, weekId, dayKey, logData, nutritionStats, activityStats, trackerFlags, canEdit) {
    const stage = trackerFlags.stage;
    const {
        targets,
        totals,
        statusMap,
        plannedCount,
        eatenCount,
        plannedCalories,
        diaryEntries,
        diaryCalories,
        supps,
        milkStats
    } = nutritionStats;

    const feedback = getDeterministicNutritionFeedback(statusMap);
    const burned = stage.showCalorieBurn ? activityStats.todayBurn : 0;
    const netTarget = targets.calories + burned;
    const remainingKcal = netTarget - totals.calories;
    const calPct = netTarget > 0 ? Math.min(100, Math.round((totals.calories / netTarget) * 100)) : 0;
    const totalBitesLogged = eatenCount + diaryEntries.length + (milkStats?.feedCount || 0);
    const platePct = Math.min(100, Math.round((totalBitesLogged / 5) * 100));

    const meds = profile?.medications || [];
    const medCompletions = (logData.medicationCompletions || [])
        .map((c, origIdx) => ({ ...c, _origIdx: origIdx }))
        .reverse();

    const showPillbox = isPillboxEnabledForProfile(profile, trackerFlags);
    const pillboxDay = (logData.pillbox || {})[dayKey] || {};
    const pillboxDoneCount = PILLBOX_SLOTS.filter((s) => Boolean(pillboxDay[s.id])).length;

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">

            <div class="xl:col-span-7 flex flex-col">
                <div class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2.5">
                                ${renderKawaiiIcon("meals", { size: "sm", animate: false })}
                                <div>
                                    <h2 class="font-display font-bold text-lg">${escapeHtml(stage.mealSectionTitle)} (${DAY_LABELS[dayKey]})</h2>
                                    <p class="text-xs muted-text">Auto-synced from Meal Planner, Extra Food Diary, Supplements${milkStats.feedCount > 0 || trackerFlags.babyFeeding ? " &amp; Baby Milk/Formula" : ""}</p>
                                </div>
                            </div>
                            <div class="flex flex-wrap gap-1.5">
                                <button type="button" id="health-open-meal-planner-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                                    🍽️ Meal Planner &amp; Diary →
                                </button>
                                ${trackerFlags.hasBabyCare ? `
                                    <button type="button" id="health-open-babycare-nutr-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                                        🍼 Baby Feeds →
                                    </button>
                                ` : ""}
                                <button type="button" id="open-nutrition-history-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1">
                                    ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                                    <span>Week</span>
                                </button>
                                ${canEdit ? `<button type="button" id="log-supplement-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Supplement</button>` : ""}
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2">
                            ${profile && ((profile.allergies || []).length > 0 || (profile.dietaryRestrictions || []).length > 0) ? `
                                <div class="flex flex-wrap gap-1.5">
                                    ${(profile.allergies || []).map((a) => `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300">Allergy: ${escapeHtml(a)}</span>`).join("")}
                                    ${(profile.dietaryRestrictions || []).map((d) => `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">Diet: ${escapeHtml(d)}</span>`).join("")}
                                </div>
                            ` : `<span></span>`}

                            <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-bold">
                                <button type="button" data-nutr-mode="planned" class="px-2.5 py-1 rounded-full ${nutritionCountMode === "planned" ? "btn-primary" : ""}">
                                    All Planned
                                </button>
                                <button type="button" data-nutr-mode="eaten" class="px-2.5 py-1 rounded-full ${nutritionCountMode === "eaten" ? "btn-primary" : ""}">
                                    Only Eaten (${eatenCount}/${plannedCount})
                                </button>
                            </div>
                        </div>

                        <div class="flex flex-wrap gap-2 text-[11px] font-bold">
                            <span class="subtle-card px-3 py-1 rounded-full">🍽️ Meal Plan: ${plannedCount} (${eatenCount} eaten${!stage.isUnder18 ? ` • ${plannedCalories} kcal` : ""})</span>
                            <span class="subtle-card px-3 py-1 rounded-full">✨ Extra Diary: ${diaryEntries.length}${!stage.isUnder18 && diaryCalories > 0 ? ` (${diaryCalories} kcal)` : ""}</span>
                            ${(milkStats.feedCount > 0 || trackerFlags.babyFeeding) ? `
                                <span class="subtle-card px-3 py-1 rounded-full text-pink-600 dark:text-pink-300">🍼 Milk / Formula: ${escapeHtml(formatMilkVolume(milkStats.totalOz, "oz"))} (${milkStats.feedCount} feed${milkStats.feedCount === 1 ? "" : "s"})</span>
                            ` : ""}
                            ${supps.length > 0 ? `<span class="subtle-card px-3 py-1 rounded-full">💊 Supplements: ${supps.length}</span>` : ""}
                        </div>

                        ${stage.isUnder18 ? `
                            <div class="subtle-card p-4 space-y-2.5" style="background: linear-gradient(135deg, rgba(16,185,129,0.10), rgba(251,191,36,0.10));">
                                <div class="flex items-center justify-between text-xs font-bold">
                                    <span>🌈 Growth &amp; Nourishment (Milk + Meals + Extra Bites • Zero Diet Pressure)</span>
                                    <span class="text-emerald-600 dark:text-emerald-300 font-extrabold">${totalBitesLogged} logged (${platePct}%)</span>
                                </div>
                                <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div class="h-full rounded-full transition-all duration-500" style="width:${platePct}%; background: linear-gradient(90deg, #34d399, #fbbf24, #f472b6);"></div>
                                </div>
                            </div>
                        ` : `
                            <div class="subtle-card p-4 space-y-3">
                                <div class="grid grid-cols-3 gap-2 text-center">
                                    <div>
                                        <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Consumed</p>
                                        <p class="font-display text-lg sm:text-xl font-extrabold text-amber-500">${totals.calories}</p>
                                        <p class="text-[10px] muted-text">kcal</p>
                                    </div>
                                    <div class="border-x app-border">
                                        <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">${stage.showCalorieBurn ? "Active Burn" : "Meals Eaten"}</p>
                                        <p class="font-display text-lg sm:text-xl font-extrabold text-emerald-500">${stage.showCalorieBurn ? `-${burned}` : `${eatenCount}/${plannedCount}`}</p>
                                        <p class="text-[10px] muted-text">${stage.showCalorieBurn ? `kcal (${activityStats.todayMins}m)` : "today"}</p>
                                    </div>
                                    <div>
                                        <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">${remainingKcal >= 0 ? "Remaining" : "Over Goal"}</p>
                                        <p class="font-display text-lg sm:text-xl font-extrabold ${remainingKcal >= 0 ? "text-sky-500" : "text-rose-500"}">${Math.abs(remainingKcal)}</p>
                                        <p class="text-[10px] muted-text">of ${netTarget} goal</p>
                                    </div>
                                </div>
                                <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div class="h-full rounded-full transition-all duration-500" style="width:${calPct}%; background: var(--accent-gradient);"></div>
                                </div>
                            </div>
                        `}

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            ${NUTRIENT_KEYS.map((key) => {
                                const info = statusMap[key];
                                return `
                                    <div>
                                        <div class="flex justify-between text-xs font-bold mb-1 capitalize">
                                            <span>${escapeHtml(key)}</span>
                                            <span class="${info.textClass}">${info.status} (${info.pct}%)</span>
                                        </div>
                                        <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full transition-all duration-500 ${info.barClass}" style="width:${info.pct}%"></div>
                                        </div>
                                    </div>
                                `;
                            }).join("")}
                        </div>

                        ${supps.length > 0 ? `
                            <div class="flex flex-wrap gap-2 pt-2 border-t app-border">
                                ${supps.map((s, idx) => `
                                    <span class="text-xs font-semibold pl-1.5 pr-2 py-1 rounded-full app-pill inline-flex items-center gap-1.5">
                                        ${renderProductIcon("medicine", { size: "xs" })}
                                        <span>${escapeHtml(s.name)}</span>
                                        ${canEdit ? `
                                            <button type="button" data-edit-supp-idx="${idx}" class="icon-btn w-5 h-5 rounded-full flex items-center justify-center" title="Edit supplement">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" data-rm-supp-idx="${idx}" class="icon-btn w-5 h-5 rounded-full flex items-center justify-center" title="Remove supplement">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        ` : ""}
                                    </span>
                                `).join("")}
                            </div>
                        ` : ""}
                    </div>

                    <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-teal-500">
                        ${escapeHtml(feedback)}
                    </div>
                </div>
            </div>

            <aside class="xl:col-span-5 flex flex-col gap-5">

                ${showPillbox ? `
                    <div class="surface-card rounded-3xl p-5 space-y-3.5 border-l-4 border-teal-400">
                        <div class="flex items-center justify-between gap-2">
                            <div>
                                <h2 class="font-display font-bold text-base flex items-center gap-1.5">
                                    <span>💊</span>
                                    <span>4-Time Daily Pillbox (${DAY_LABELS[dayKey]})</span>
                                </h2>
                                <p class="text-[11px] muted-text">Tap each dose window as taken today.</p>
                            </div>
                            <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/18 text-emerald-600 dark:text-emerald-300">
                                ${pillboxDoneCount}/4 Taken
                            </span>
                        </div>
                        <div class="grid grid-cols-2 gap-2.5">
                            ${PILLBOX_SLOTS.map((slot) => {
                                const done = Boolean(pillboxDay[slot.id]);
                                return `
                                    <button
                                        type="button"
                                        data-pillbox-slot="${slot.id}"
                                        class="pillbox-slot-card ${done ? "is-taken" : ""}"
                                        ${canEdit ? "" : "disabled"}
                                    >
                                        <div class="flex items-center justify-between w-full">
                                            <span class="text-lg">${slot.icon}</span>
                                            <span class="text-xs font-extrabold">${done ? "✓ Taken" : "○ Due"}</span>
                                        </div>
                                        <p class="font-display font-extrabold text-sm mt-1.5 text-left">${escapeHtml(slot.label)}</p>
                                        <p class="text-[10px] muted-text text-left">${escapeHtml(slot.timeHint)}</p>
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    </div>
                ` : ""}

                <div class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 flex-1">
                    <div class="space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h2 class="font-display font-bold text-lg flex items-center gap-2">
                                ${renderProductIcon("medicine", { size: "sm" })}
                                <span>${stage.isLittle ? "Drops, Vitamins &amp; Meds" : "Medications &amp; Doses"}</span>
                            </h2>
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${canEdit && profile ? `
                                    <label class="subtle-card px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer" title="Toggle the optional 4-Time Daily Pillbox card">
                                        <input type="checkbox" id="health-toggle-pillbox-cb" class="app-checkbox !w-3.5 !h-3.5" ${showPillbox ? "checked" : ""}>
                                        <span>💊 4-Time Pillbox</span>
                                    </label>
                                ` : ""}
                                <button type="button" id="health-manage-meds-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Manage in People</button>
                            </div>
                        </div>
                        ${!trackerFlags.meds && meds.length === 0 ? `
                            <p class="text-xs muted-text">Medication tracking is unchecked in ${escapeHtml(profile?.name || "this profile")}'s Enabled Trackers. Enable it anytime in People → Edit Profile.</p>
                        ` : meds.length === 0 ? `
                            <p class="text-xs muted-text">No scheduled medications on ${escapeHtml(profile?.name || "this profile")}. Add drops, vitamins, or prescriptions in People → Edit Profile.</p>
                        ` : `
                            <div class="space-y-2">
                                ${meds.map((m, idx) => `
                                    <div class="subtle-card p-3 flex items-center justify-between gap-2">
                                        <div class="flex items-center gap-2.5 min-w-0">
                                            ${renderProductIcon("medicine", { size: "sm" })}
                                            <div class="min-w-0">
                                                <p class="text-sm font-bold truncate">${escapeHtml(m.name)}</p>
                                                <p class="text-[11px] muted-text">${escapeHtml(m.dosage || "")} ${m.schedule ? `• ${escapeHtml(m.schedule)}` : ""}</p>
                                            </div>
                                        </div>
                                        ${canEdit ? `<button type="button" data-health-take-med="${idx}" class="btn-primary px-3 py-1.5 rounded-full text-xs flex-shrink-0">✓ Taken</button>` : ""}
                                    </div>
                                `).join("")}
                            </div>
                        `}
                    </div>

                    <div class="pt-3 border-t app-border space-y-2">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Recent Dose Timestamps (${medCompletions.length})</p>
                        ${medCompletions.length === 0 ? `
                            <p class="text-xs muted-text">Completed medication timestamps appear here automatically.</p>
                        ` : `
                            <div class="space-y-1.5 max-h-60 overflow-y-auto custom-scroll pr-1">
                                ${medCompletions.slice(0, 12).map((c) => `
                                    <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/20 border app-border text-xs flex items-center justify-between gap-2">
                                        <span class="font-semibold truncate">✓ ${escapeHtml(c.name)}</span>
                                        <div class="flex items-center gap-1.5 flex-shrink-0">
                                            <span class="muted-text">${escapeHtml(new Date(c.completedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</span>
                                            ${canEdit ? `
                                                <button type="button" data-del-medlog-idx="${c._origIdx}" class="icon-btn w-6 h-6 rounded-full flex items-center justify-center" title="Delete log">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            ` : ""}
                                        </div>
                                    </div>
                                `).join("")}
                            </div>
                        `}
                    </div>
                </div>
            </aside>
        </div>
    `;
}

function renderMilestonesTab(profile) {
    return `
        <div class="space-y-6">
            ${renderClinicalDashboardSectionHtml({
                profile,
                tasks: state.tasks || [],
                healthLogs: state.healthLogs || {},
                activeMetric: clinicalChartMetric,
                chartCanvasId: "health-clinical-chart"
            })}
        </div>
    `;
}

function renderActivityWeightGoalsTab(profile, logData, dayKey, activityStats, weightSummary, stageActivities, trackerFlags, canEdit) {
    const stage = trackerFlags.stage;
    const actInfo = stageActivities[selectedMoveActivity] || Object.values(stageActivities)[0] || MOVEMENT_ACTIVITIES.walking;
    const estCals = stage.showCalorieBurn
        ? Math.round((actInfo.calPerMin || 0) * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60))
        : 0;

    const isDailyActGoal = stage.activityGoalType === "daily";
    const ringGoal = stage.activityGoalMins || 150;
    const ringVal = isDailyActGoal ? activityStats.todayMins : activityStats.weeklyIntensityMins;
    const ringPct = Math.min(100, Math.round((ringVal / Math.max(1, ringGoal)) * 100));
    const ringR = 46;
    const ringCirc = 2 * Math.PI * ringR;
    const ringOffset = ringCirc - (ringPct / 100) * ringCirc;

    const recentActivities = activityStats.logs.slice().reverse();
    const v = activityStats.todayVitals || {};

    const careVisits = getAutoSyncedCareVisits();
    const visibleVisits = careVisitFilter === "upcoming"
        ? careVisits.upcoming
        : careVisitFilter === "wrapups"
            ? careVisits.wrapUps
            : careVisits.all;

    const wellnessGoals = getProfileWellnessGoals(profile);
    const goalsDoneCount = wellnessGoals.filter((g) => (Number(g.progress) || 0) >= 100).length;
    const goalTemplates = getGoalTemplatesForStage(stage.tier);
    const maxDayMins = Math.max(isDailyActGoal ? ringGoal : 45, ...DAYS_ORDER.map((dk) => activityStats.byDayMins[dk] || 0));

    return `
        <div class="space-y-5">

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">

                <section class="surface-card rounded-3xl p-5 lg:col-span-5 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex items-center justify-between gap-2">
                            <h2 class="font-display font-bold text-lg flex items-center gap-2">
                                ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                                <span>${escapeHtml(stage.activityTitle)}</span>
                            </h2>
                            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">${DAY_LABELS[dayKey]}</span>
                        </div>

                        <div class="subtle-card p-5 text-center" style="background: linear-gradient(135deg, rgba(16,185,129,0.10), rgba(56,189,248,0.10));">
                            <p id="move-timer-display" class="font-mono text-4xl font-extrabold tracking-tight">${fmtHHMMSS(moveElapsedSec)}</p>
                            <p id="move-cal-display" class="text-sm font-bold text-amber-500 mt-1">
                                ${stage.showCalorieBurn ? `~${estCals} kcal estimated burn` : `${actInfo.icon} ${escapeHtml(actInfo.label)} • ${escapeHtml(stage.activityGoalLabel)}`}
                            </p>
                        </div>

                        <div class="grid grid-cols-1 ${stage.isLittle ? "" : "sm:grid-cols-2"} gap-3">
                            <div>
                                <label class="block text-xs font-semibold muted-text mb-1">${stage.isLittle ? "Play / Activity Type" : "Activity Type"}</label>
                                <select id="move-activity-select" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                                    ${Object.entries(stageActivities).map(([k, a]) => `
                                        <option value="${k}" ${selectedMoveActivity === k ? "selected" : ""}>${a.icon} ${escapeHtml(a.label)}</option>
                                    `).join("")}
                                </select>
                            </div>
                            ${!stage.isLittle ? `
                                <div>
                                    <label class="block text-xs font-semibold muted-text mb-1">Intensity (<span id="move-int-val">${selectedMoveIntensity}</span>/5${!isDailyActGoal && selectedMoveIntensity >= 4 ? " • 2×" : ""})</label>
                                    <input type="range" id="move-intensity-slider" min="1" max="5" value="${selectedMoveIntensity}" class="w-full accent-emerald-500 mt-2">
                                </div>
                            ` : ""}
                        </div>

                        <div class="flex flex-wrap gap-2">
                            <button type="button" id="move-start-btn" class="btn-primary flex-1 py-2.5 rounded-full text-xs">${moveRunning ? "⏸ Pause" : (moveElapsedSec > 0 ? "▶ Resume" : "▶ Start Timer")}</button>
                            <button type="button" id="move-stop-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold" ${moveElapsedSec > 0 ? "" : "disabled"}>✓ Stop &amp; Log</button>
                        </div>
                    </div>

                    ${canEdit ? `
                        <form id="move-manual-form" class="grid grid-cols-12 gap-2 pt-3 border-t app-border">
                            <input type="number" name="mins" min="1" max="360" required class="app-input ${stage.isLittle ? "col-span-8" : "col-span-5"} px-3 py-2 rounded-full text-xs" placeholder="${stage.tier === "baby" ? "Mins (e.g. 10)" : "Mins (e.g. 30)"}">
                            ${!stage.isLittle ? `<input type="number" name="steps" min="0" max="100000" class="app-input col-span-4 px-3 py-2 rounded-full text-xs" placeholder="Steps (opt)">` : ""}
                            <button type="submit" class="btn-secondary ${stage.isLittle ? "col-span-4" : "col-span-3"} rounded-full text-xs font-bold">Log</button>
                        </form>
                    ` : ""}
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2.5">
                                ${renderKawaiiIcon("goals", { size: "md" })}
                                <div>
                                    <h2 class="font-display font-bold text-lg">${stage.isLittle ? "Playtime &amp; Movement Log" : stage.tier === "senior" ? "Mobility &amp; Balance Log" : "Weekly Intensity &amp; Activity Log"}</h2>
                                    <p class="text-xs muted-text">${escapeHtml(stage.activityGoalLabel)}</p>
                                </div>
                            </div>
                            <div class="flex items-center gap-1.5">
                                <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                                    ✨ ${activityStats.activeDaysCount}/7 Active Days
                                </span>
                                ${stage.showCalorieBurn ? `
                                    <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full app-pill">
                                        🔥 ${activityStats.weeklyBurn} kcal
                                    </span>
                                ` : stage.tier === "senior" ? `
                                    <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full app-pill">
                                        🌿 ${activityStats.balanceDays}/3 Balance Days
                                    </span>
                                ` : ""}
                            </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                            <div class="sm:col-span-5 subtle-card p-4 flex flex-col items-center justify-center text-center gap-2" style="background: linear-gradient(145deg, rgba(16,185,129,0.12), rgba(56,189,248,0.08));">
                                <div class="relative w-32 h-32 flex items-center justify-center">
                                    <svg class="w-32 h-32" viewBox="0 0 112 112">
                                        <defs>
                                            <linearGradient id="weeklyIntensityGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                                <stop offset="0%" stop-color="#34d399"/>
                                                <stop offset="55%" stop-color="#38bdf8"/>
                                                <stop offset="100%" stop-color="#a855f7"/>
                                            </linearGradient>
                                        </defs>
                                        <circle cx="56" cy="56" r="${ringR}" fill="none" stroke="var(--border-color)" stroke-width="10"></circle>
                                        <circle cx="56" cy="56" r="${ringR}" fill="none" stroke="url(#weeklyIntensityGrad)" stroke-width="10" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:#10b981;" stroke-dasharray="${ringCirc}" stroke-dashoffset="${ringOffset}"></circle>
                                    </svg>
                                    <div class="absolute inset-0 flex flex-col items-center justify-center">
                                        <span class="font-display text-2xl font-extrabold leading-none">${ringVal}m</span>
                                        <span class="text-[10px] font-bold muted-text mt-1">of ${ringGoal}m (${ringPct}%)</span>
                                    </div>
                                </div>
                                <div class="flex items-center justify-center gap-2 text-[10px] font-extrabold">
                                    ${[
                                        { m: Math.round(ringGoal * 0.33), label: `${Math.round(ringGoal * 0.33)}m` },
                                        { m: Math.round(ringGoal * 0.67), label: `${Math.round(ringGoal * 0.67)}m` },
                                        { m: ringGoal,                    label: `${ringGoal}m 🏆` }
                                    ].map((ms) => {
                                        const hit = ringVal >= ms.m;
                                        return `<span class="px-2 py-0.5 rounded-full ${hit ? "bg-amber-400/25 text-amber-600 dark:text-amber-300" : "subtle-card muted-text opacity-65"}">${hit ? "★ " : ""}${ms.label}</span>`;
                                    }).join("")}
                                </div>
                            </div>

                            <div class="sm:col-span-7 subtle-card p-4 flex flex-col justify-between space-y-2.5">
                                <div class="flex items-center justify-between text-[11px] font-bold">
                                    <span class="muted-text">Daily ${stage.isLittle ? "Play" : "Movement"} Minutes</span>
                                    <span class="text-emerald-500 font-extrabold">${activityStats.weeklyMins} min total</span>
                                </div>
                                <div class="flex items-end justify-between gap-2 h-28 pt-2">
                                    ${DAYS_ORDER.map((dk, barIdx) => {
                                        const mins = activityStats.byDayMins[dk] || 0;
                                        const barH = mins > 0 ? Math.max(16, Math.min(100, Math.round((mins / maxDayMins) * 100))) : 8;
                                        const isCur = dk === dayKey;
                                        const barBg = isCur
                                            ? "linear-gradient(180deg, #34d399 0%, #0ea5e9 100%)"
                                            : mins > 0
                                                ? "linear-gradient(180deg, #a78bfa 0%, #38bdf8 100%)"
                                                : "var(--border-color)";

                                        return `
                                            <button
                                                type="button"
                                                data-health-day="${dk}"
                                                class="flex-1 flex flex-col items-center gap-1 h-full justify-end group cursor-pointer"
                                                title="${DAY_LABELS[dk]}: ${mins} min"
                                            >
                                                <span class="text-[9.5px] font-extrabold ${isCur ? "text-emerald-500" : "muted-text"}">${mins > 0 ? `${mins}m` : ""}</span>
                                                <div
                                                    class="activity-bar-fill w-full max-w-[30px] rounded-full transition-all group-hover:brightness-110 ${isCur ? "ring-2 ring-emerald-400/70" : ""}"
                                                    style="--bar-i: ${barIdx}; height:${barH}%; background:${barBg};"
                                                ></div>
                                                <span class="text-[10px] font-extrabold ${isCur ? "text-emerald-500" : "muted-text"}">${DAY_LABELS[dk]}</span>
                                            </button>
                                        `;
                                    }).join("")}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="space-y-2 pt-2 border-t app-border">
                        <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">${stage.isLittle ? "Play Sessions" : "Sessions"} This Week (${recentActivities.length})</p>
                        ${recentActivities.length === 0 ? `
                            <div class="subtle-card p-4 text-center space-y-1">
                                <p class="text-xs font-bold">Ready for your first joyful session this week!</p>
                                <p class="text-[11px] muted-text">Tap Start Timer or log quick minutes on the left.</p>
                            </div>
                        ` : `
                            <div class="space-y-1.5 max-h-44 overflow-y-auto custom-scroll pr-1">
                                ${recentActivities.map((act) => {
                                    const meta = stageActivities[act.activityKey] || MOVEMENT_ACTIVITIES[act.activityKey] || { icon: "🏃", label: act.label || "Activity" };
                                    const lvl = Math.min(5, Math.max(1, Number(act.intensity) || 3));
                                    return `
                                        <div class="subtle-card px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                                            <div class="min-w-0">
                                                <p class="font-bold text-sm truncate">
                                                    ${meta.icon} ${escapeHtml(act.label || meta.label)}
                                                    <span class="text-[10.5px] font-bold px-2 py-0.2 rounded-full app-pill ml-1">${DAY_LABELS[act.dayKey] || act.dayKey}</span>
                                                </p>
                                                <div class="flex flex-wrap items-center gap-2 text-[11px] muted-text mt-0.5">
                                                    <span class="font-semibold">${act.durationMins} min</span>
                                                    ${stage.showCalorieBurn && act.caloriesBurned ? `<span>• 🔥 ${act.caloriesBurned} kcal</span>` : ""}
                                                    ${!stage.isLittle ? `<span>• ${"⚡".repeat(lvl)}</span>` : ""}
                                                    ${act.steps ? `<span>• 👟 ${Number(act.steps).toLocaleString()}</span>` : ""}
                                                </div>
                                            </div>
                                            ${canEdit ? `
                                                <div class="flex items-center gap-1 flex-shrink-0">
                                                    <button type="button" data-edit-act-idx="${act._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit session">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                    <button type="button" data-del-act-idx="${act._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete session">
                                                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                    </button>
                                                </div>
                                            ` : ""}
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        `}
                    </div>
                </section>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                                ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                                <div>
                                    <h2 class="font-display font-bold text-lg">${stage.isUnder18 ? "Growth Weight Log" : "Weight Tracking &amp; Trend"}</h2>
                                    <p class="text-xs muted-text">
                                        ${weightSummary.latest
                                            ? `Current: <strong>${escapeHtml(weightSummary.latest.value)} ${escapeHtml(weightSummary.latest.unit || "lbs")}</strong>${!stage.isUnder18 && weightSummary.targetWeight?.value ? ` • Target: <strong>${escapeHtml(weightSummary.targetWeight.value)} ${escapeHtml(weightSummary.targetWeight.unit || "lbs")}</strong>` : ""}`
                                            : "Track growth or wellness weight trends over time."
                                        }
                                    </p>
                                </div>
                            </div>
                            <div class="flex gap-1.5">
                                ${canEdit && profile && !stage.isUnder18 ? `<button type="button" id="set-target-weight-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Goal Weight</button>` : ""}
                                ${canEdit && profile ? `<button type="button" id="add-weight-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Log Weight</button>` : ""}
                            </div>
                        </div>

                        ${weightSummary.sortedAsc.length >= 2 ? `
                            <div class="h-48 relative subtle-card p-3">
                                <canvas id="health-weight-chart"></canvas>
                            </div>
                        ` : ""}
                    </div>

                    ${weightSummary.sortedDesc.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">No weight entries logged yet. Log 2+ entries to unlock the live trend line chart!</div>
                    ` : `
                        <div class="space-y-2 max-h-48 overflow-y-auto custom-scroll pr-1">
                            ${weightSummary.sortedDesc.slice(0, 20).map((w) => `
                                <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm">${escapeHtml(w.value)} ${escapeHtml(w.unit || "lbs")}</p>
                                        <p class="muted-text text-[11px]">${escapeHtml(formatDateShort(w.date))}${w.note ? ` • ${escapeHtml(w.note)}` : ""}</p>
                                    </div>
                                    ${canEdit && profile ? `
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" data-edit-weight-idx="${w._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit weight">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" data-del-weight-idx="${w._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete weight">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    ` : ""}
                                </div>
                            `).join("")}
                        </div>
                    `}
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-5 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex items-center justify-between gap-2">
                            <h2 class="font-display font-bold text-lg flex items-center gap-2">
                                ${renderKawaiiIcon("health", { size: "sm", animate: false })}
                                <span>Vitals &amp; Biometrics (${DAY_LABELS[dayKey]})</span>
                            </h2>
                            ${canEdit ? `<button type="button" id="edit-vitals-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">Log Vitals</button>` : ""}
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div class="subtle-card p-3.5 space-y-1">
                                <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text">Resting HR</p>
                                <p class="font-display text-2xl font-extrabold text-rose-500">${v.restingHr ? `${escapeHtml(v.restingHr)}` : "--"} <span class="text-xs font-semibold muted-text">bpm</span></p>
                            </div>
                            <div class="subtle-card p-3.5 space-y-1">
                                <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text">Blood Pressure</p>
                                <p class="font-display text-2xl font-extrabold text-indigo-500">${v.bpSys && v.bpDia ? `${escapeHtml(v.bpSys)}/${escapeHtml(v.bpDia)}` : "--/--"}</p>
                            </div>
                            <div class="subtle-card p-3.5 space-y-1">
                                <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text">Daily Steps</p>
                                <p class="font-display text-2xl font-extrabold text-emerald-500">${activityStats.todaySteps > 0 ? activityStats.todaySteps.toLocaleString() : "--"}</p>
                            </div>
                            <div class="subtle-card p-3.5 space-y-1">
                                <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text">Body Temp</p>
                                <p class="font-display text-2xl font-extrabold text-amber-500">${v.tempF ? `${escapeHtml(v.tempF)}°F` : "--"}</p>
                            </div>
                        </div>
                    </div>

                    <div class="subtle-card p-3 text-[11px] muted-text border-l-4 border-violet-400">
                        Keep daily heart rate, blood pressure, temperature, and step counts synced directly into the Milestones clinical charts.
                    </div>
                </section>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2.5">
                                ${renderKawaiiIcon("sparkles", { size: "md" })}
                                <div>
                                    <div class="flex items-center gap-2 flex-wrap">
                                        <h2 class="font-display font-bold text-lg">${stage.isLittle ? "Playful Star Goals" : "Wellness Goals"}</h2>
                                        ${wellnessGoals.length > 0 ? `<span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">🏆 ${goalsDoneCount}/${wellnessGoals.length} Achieved</span>` : ""}
                                    </div>
                                    <p class="text-xs muted-text">Celebrate small daily wins with age-tailored progress rings and one-tap milestones.</p>
                                </div>
                            </div>
                            ${canEdit && profile ? `<button type="button" id="add-wellness-goal-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ New Goal</button>` : ""}
                        </div>

                        ${wellnessGoals.length === 0 ? `
                            <div class="subtle-card p-5 space-y-3.5">
                                <div class="text-center space-y-1">
                                    <div class="flex justify-center">${renderKawaiiIcon("goals", { size: "lg" })}</div>
                                    <p class="font-display font-bold text-sm">Pick a Cute ${escapeHtml(stage.label)} Starter Goal</p>
                                    <p class="text-xs muted-text">Tap any inspiration chip below to add it instantly:</p>
                                </div>
                                ${canEdit && profile ? `
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        ${goalTemplates.map((tpl, tIdx) => {
                                            const cat = WELLNESS_GOAL_CATEGORIES[tpl.category] || WELLNESS_GOAL_CATEGORIES.mind;
                                            return `
                                                <button type="button" data-quick-goal-preset="${tIdx}" class="subtle-card p-3 text-left flex items-center gap-2.5 hover:bg-white/25 transition-all cursor-pointer">
                                                    <span class="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0" style="background:${cat.bg};">
                                                        ${renderKawaiiIcon(cat.kwIcon, { size: "sm", animate: false })}
                                                    </span>
                                                    <div class="min-w-0 flex-1">
                                                        <p class="text-xs font-bold truncate">${escapeHtml(tpl.title)}</p>
                                                        <p class="text-[10px] muted-text truncate">Target: ${tpl.targetValue} ${escapeHtml(tpl.unit)} • + Add</p>
                                                    </div>
                                                </button>
                                            `;
                                        }).join("")}
                                    </div>
                                ` : ""}
                            </div>
                        ` : `
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                                ${wellnessGoals.map((g) => {
                                    const cat = WELLNESS_GOAL_CATEGORIES[g.category] || WELLNESS_GOAL_CATEGORIES.mind;
                                    const targetVal = Math.max(1, Number(g.targetValue) || 100);
                                    const curVal = Math.max(0, Number(g.currentValue) || 0);
                                    const prog = g.unit === "%" || !g.targetValue
                                        ? Math.min(100, Math.max(0, Number(g.progress) || 0))
                                        : Math.min(100, Math.round((curVal / targetVal) * 100));
                                    const isDone = prog >= 100;
                                    const gR = 17;
                                    const gCirc = 2 * Math.PI * gR;
                                    const gOff = gCirc - (prog / 100) * gCirc;
                                    const valueLabel = g.unit && g.unit !== "%"
                                        ? `${curVal} / ${targetVal} ${g.unit}`
                                        : `${prog}%`;

                                    return `
                                        <article class="wellness-goal-card subtle-card p-4 flex flex-col justify-between gap-3 ${isDone ? "ring-1 ring-emerald-400/60" : ""}" style="background: linear-gradient(150deg, ${cat.bg}, transparent 75%);">
                                            <div class="space-y-2.5">
                                                <div class="flex items-start justify-between gap-2">
                                                    <div class="flex items-center gap-2.5 min-w-0">
                                                        <div class="relative w-11 h-11 flex-shrink-0 flex items-center justify-center">
                                                            <svg class="w-11 h-11" viewBox="0 0 44 44">
                                                                <circle cx="22" cy="22" r="${gR}" fill="none" stroke="var(--border-color)" stroke-width="4.5"></circle>
                                                                <circle cx="22" cy="22" r="${gR}" fill="none" stroke="${cat.color}" stroke-width="4.5" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${gCirc}" stroke-dashoffset="${gOff}"></circle>
                                                            </svg>
                                                            <span class="absolute flex items-center justify-center">${renderKawaiiIcon(cat.kwIcon, { size: "xs", animate: false })}</span>
                                                        </div>
                                                        <div class="min-w-0">
                                                            <span class="text-[9.5px] font-extrabold uppercase tracking-wider px-2 py-0.2 rounded-full ${isDone ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                                                                ${isDone ? "🏆 Achieved!" : escapeHtml(cat.label)}
                                                            </span>
                                                            <h3 class="font-display font-bold text-sm leading-snug mt-1 break-words">${escapeHtml(g.title)}</h3>
                                                        </div>
                                                    </div>

                                                    ${canEdit && profile ? `
                                                        <div class="flex items-center gap-0.5 flex-shrink-0">
                                                            <button type="button" data-edit-wg-id="${escapeHtml(g.id)}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit goal">
                                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                            </button>
                                                            <button type="button" data-del-wg-id="${escapeHtml(g.id)}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete goal">
                                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                            </button>
                                                        </div>
                                                    ` : ""}
                                                </div>

                                                ${g.details ? `<p class="text-[11px] secondary-text line-clamp-2">${escapeHtml(g.details)}</p>` : ""}

                                                <div class="space-y-1.5">
                                                    <div class="flex justify-between text-[11px] font-bold">
                                                        <span>${escapeHtml(valueLabel)}</span>
                                                        <span style="color:${cat.color};">${prog}%</span>
                                                    </div>
                                                    <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                                        <div class="h-full rounded-full transition-all duration-500" style="width:${prog}%; background:${cat.grad};"></div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div class="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t app-border">
                                                <span class="text-[10px] muted-text font-semibold">
                                                    ${g.targetDate ? `Target ${escapeHtml(formatDateShort(g.targetDate))}` : "Ongoing"}
                                                </span>
                                                ${canEdit && profile ? `
                                                    <div class="flex items-center gap-1">
                                                        ${!isDone ? `
                                                            <button type="button" data-goal-bump="${escapeHtml(g.id)}" data-bump-mode="step" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">
                                                                ${g.unit && g.unit !== "%" ? `+1 ${escapeHtml(g.unit.replace(/s$/, ""))}` : "+10%"}
                                                            </button>
                                                            <button type="button" data-goal-bump="${escapeHtml(g.id)}" data-bump-mode="complete" class="btn-primary px-2.5 py-1 rounded-full text-[10.5px] font-bold">
                                                                ✓ Done
                                                            </button>
                                                        ` : `
                                                            <button type="button" data-goal-bump="${escapeHtml(g.id)}" data-bump-mode="reset" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">
                                                                ↺ Restart
                                                            </button>
                                                        `}
                                                    </div>
                                                ` : ""}
                                            </div>
                                        </article>
                                    `;
                                }).join("")}
                            </div>
                        `}
                    </div>
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-5 flex flex-col justify-between gap-3.5 h-full">
                    <div class="space-y-3.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                                ${renderKawaiiIcon("appointment", { size: "sm", animate: false })}
                                <div>
                                    <h2 class="font-display font-bold text-base">Care Visits &amp; Wrap-Up Log</h2>
                                    <p class="text-[11px] muted-text">
                                        Auto-synced from Appointments &amp; Medical Reminders (${state.activeProfileId === "all" ? "All Household" : escapeHtml(profile?.name || "Focused")}).
                                    </p>
                                </div>
                            </div>
                            <button type="button" id="health-open-calendar-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">
                                Calendar →
                            </button>
                        </div>

                        <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1 text-[11px] font-bold">
                            <button type="button" data-care-filter="all" class="px-2.5 py-1 rounded-full ${careVisitFilter === "all" ? "btn-primary" : ""}">All (${careVisits.all.length})</button>
                            <button type="button" data-care-filter="upcoming" class="px-2.5 py-1 rounded-full ${careVisitFilter === "upcoming" ? "btn-primary" : ""}">Upcoming (${careVisits.upcoming.length})</button>
                            <button type="button" data-care-filter="wrapups" class="px-2.5 py-1 rounded-full ${careVisitFilter === "wrapups" ? "btn-primary" : ""}">Wrap-Ups (${careVisits.wrapUps.length})</button>
                        </div>

                        ${visibleVisits.length === 0 ? `
                            <div class="subtle-card p-6 text-center space-y-1.5">
                                <div class="flex justify-center">${renderKawaiiIcon("appointment", { size: "md", animate: false })}</div>
                                <p class="text-xs font-bold">No synced care visits here yet</p>
                                <p class="text-[11px] muted-text">Schedule any medical, dental, pediatric, or checkup appointment in Calendar or + Quick Add—it will appear here automatically along with its Post-Visit Wrap-Up!</p>
                            </div>
                        ` : `
                            <div class="space-y-2.5 max-h-[460px] overflow-y-auto custom-scroll pr-1">
                                ${visibleVisits.slice(0, 12).map((visit) => {
                                    const assignedPerson = getProfileById(visit.profileId);
                                    const statusLabel = visit.hasWrapUp
                                        ? "✨ Wrap-Up Logged"
                                        : visit.completed
                                            ? "✓ Completed"
                                            : "Upcoming";
                                    const statusBadgeCls = visit.hasWrapUp || visit.completed
                                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                                        : "bg-sky-500/15 text-sky-600 dark:text-sky-300";

                                    return `
                                        <div class="subtle-card p-3.5 space-y-2.5">
                                            <div class="flex items-start justify-between gap-2">
                                                <div class="min-w-0 flex-1">
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(visit.typeLabel)}</span>
                                                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${statusBadgeCls}">${statusLabel}</span>
                                                        ${assignedPerson ? `
                                                            <span class="inline-flex items-center gap-1 pl-0.5 pr-2 py-0.2 rounded-full bg-white/50 dark:bg-white/10 text-[10px] font-bold">
                                                                ${renderAnimatedAvatar(assignedPerson.avatar, { size: "xs", photoUrl: assignedPerson.photoUrl || "", name: assignedPerson.name, interactive: false })}
                                                                <span>${escapeHtml(assignedPerson.name)}</span>
                                                            </span>
                                                        ` : ""}
                                                    </div>
                                                    <p class="font-bold text-sm mt-1.5 break-words">${escapeHtml(visit.title)}</p>
                                                    <p class="text-[11px] muted-text">${visit.date ? escapeHtml(formatDateShort(visit.date)) : "No date"}${visit.time ? ` • ${escapeHtml(formatTime12h(visit.time))}` : ""}</p>
                                                </div>
                                            </div>

                                            ${visit.source === "task"
                                                ? `
                                                    ${renderAppointmentDetailsSnippet(visit.raw, { compact: false, showWrapUpBtn: true })}
                                                    ${visit.notes ? `
                                                        <div class="rounded-xl px-3 py-2 bg-white/45 dark:bg-black/20 border app-border">
                                                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text mb-0.5">📝 Notes</p>
                                                            <p class="text-xs secondary-text whitespace-pre-wrap break-words">${escapeHtml(visit.notes)}</p>
                                                        </div>
                                                    ` : ""}
                                                `
                                                : `
                                                    <div class="appt-detail-box space-y-1">
                                                        ${visit.notes ? `<p class="text-xs secondary-text whitespace-pre-wrap">${escapeHtml(visit.notes)}</p>` : ""}
                                                        <p class="text-[10.5px] muted-text">Synced from Calendar → Reminders</p>
                                                    </div>
                                                `
                                            }
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        `}
                    </div>
                </section>
            </div>
        </div>
    `;
}

function mountWeightTrendChart(container, weightSummary) {
    const canvas = container.querySelector("#health-weight-chart");
    if (!canvas || typeof Chart === "undefined" || weightSummary.sortedAsc.length < 2) return;

    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const tickColor = isDark ? "#94a3b8" : "#64748b";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";

    const labels = weightSummary.sortedAsc.map((w) => formatDateShort(w.date));
    const values = weightSummary.sortedAsc.map((w) => w.numVal);
    const datasets = [{
        label: `Weight (${weightSummary.latest?.unit || "lbs"})`,
        data: values,
        borderColor: "#10b981",
        backgroundColor: "rgba(16, 185, 129, 0.16)",
        fill: true,
        tension: 0.35,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: "#10b981"
    }];

    const goalNum = parseFloat(weightSummary.targetWeight?.value);
    if (!Number.isNaN(goalNum) && goalNum > 0) {
        datasets.push({
            label: `Goal (${goalNum})`,
            data: labels.map(() => goalNum),
            borderColor: "#8b5cf6",
            borderDash: [6, 5],
            borderWidth: 2,
            pointRadius: 0,
            fill: false
        });
    }

    weightChartInstance = new Chart(canvas.getContext("2d"), {
        type: "line",
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { ticks: { color: tickColor }, grid: { display: false } },
                y: { ticks: { color: tickColor }, grid: { color: gridColor } }
            },
            plugins: {
                legend: { labels: { color: tickColor, usePointStyle: true } }
            }
        }
    });
}

async function logActivitySession(profile, logData, dayKey, stageActivities, { activityKey, durationMins, intensity = 3, steps = 0, notes = "" }) {
    const mins = Math.max(1, Number(durationMins) || 0);
    const act = stageActivities[activityKey] || MOVEMENT_ACTIVITIES[activityKey] || MOVEMENT_ACTIVITIES.walking;
    const caloriesBurned = Math.round((act.calPerMin || 0) * (INTENSITY_MULTIPLIERS[intensity] || 1) * mins);

    const nextLogs = [
        ...(logData.activityLogs || []),
        {
            id: `act_${Date.now()}`,
            dayKey,
            activityKey,
            label: act.label,
            durationMins: mins,
            intensity: Number(intensity) || 3,
            caloriesBurned,
            steps: Math.max(0, Number(steps) || 0),
            notes: String(notes || "").trim(),
            loggedAt: new Date().toISOString()
        }
    ];

    const dayTotalMins = nextLogs
        .filter((l) => l.dayKey === dayKey)
        .reduce((s, l) => s + (Number(l.durationMins) || 0), 0);

    const existingCalmDay = (logData.calmSummary || {})[dayKey] || {};
    await saveHealthLogPatch(profile, {
        activityLogs: nextLogs,
        calmSummary: {
            ...(logData.calmSummary || {}),
            [dayKey]: { ...existingCalmDay, movementMinutes: dayTotalMins }
        }
    });

    return { label: act.label, mins, caloriesBurned };
}

async function saveWellnessGoalList(profile, nextGoals) {
    if (!profile || !state.householdId) return;
    await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
        wellnessGoals: nextGoals,
        updatedAt: serverTimestamp()
    });
}

function openWaterGoalModal(profile, currentGoal, onSaved = null) {
    openModal("🎯 Daily Hydration Target", `
        <form id="water-goal-form" class="space-y-4">
            <p class="text-xs muted-text">Customize your daily hydration goal (glasses, cups, or feeds) for this week.</p>
            <input type="number" name="waterGoal" id="wg-goal-inp" min="1" max="24" required value="${currentGoal}" class="app-input w-full px-4 py-2.5 rounded-2xl text-lg font-extrabold text-center">
            <div class="flex flex-wrap justify-center gap-1.5">
                ${[6, 8, 10, 12, 16].map((n) => `<button type="button" data-wg-preset="${n}" class="duration-chip-btn ${currentGoal === n ? "active" : ""}">${n}</button>`).join("")}
            </div>
            <div class="flex gap-2.5">
                <button type="button" id="wg-goal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Goal</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xs",
        onMount: (bodyEl) => {
            const inp = bodyEl.querySelector("#wg-goal-inp");
            bodyEl.querySelectorAll("[data-wg-preset]").forEach((b) => {
                b.addEventListener("click", () => { if (inp) inp.value = b.dataset.wgPreset; });
            });
            bodyEl.querySelector("#wg-goal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#water-goal-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const val = Math.max(1, Math.min(24, parseInt(inp?.value, 10) || 8));
                await saveHealthLogPatch(profile, { waterGoal: val });
                closeModal();
                showToast(`Hydration goal updated to ${val}!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openQuickNapModal(profile, dayKey, logData) {
    const existingNaps = (logData.naps || {})[dayKey] || [];
    const defaultLabel = existingNaps.length === 0 ? "Afternoon Rest" : `Rest ${existingNaps.length + 1}`;

    openModal(`Log Nap / Rest (${DAY_LABELS[dayKey]})`, `
        <form id="quick-nap-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Rest Label</label>
                <input name="label" value="${escapeHtml(defaultLabel)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Afternoon Rest">
            </div>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Duration (Minutes)</label>
                <input type="number" name="mins" id="nap-mins-input" min="5" max="360" value="45" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold">
                <div class="flex flex-wrap gap-1.5 mt-2">
                    ${[20, 30, 45, 60, 90].map((m) => `
                        <button type="button" data-nap-preset="${m}" class="duration-chip-btn">${m >= 60 ? `${m / 60}h` : `${m}m`}</button>
                    `).join("")}
                </div>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="nap-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Rest 🌙</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-sm",
        onMount: (bodyEl) => {
            const inp = bodyEl.querySelector("#nap-mins-input");
            bodyEl.querySelectorAll("[data-nap-preset]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    if (inp) inp.value = btn.dataset.napPreset;
                });
            });
            bodyEl.querySelector("#nap-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#quick-nap-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const mins = Math.max(5, Number(fd.get("mins")) || 45);
                const label = String(fd.get("label") || defaultLabel).trim();
                const nextDayNaps = [...existingNaps, { id: `nap_${Date.now()}`, label, mins }];
                await saveHealthLogPatch(profile, {
                    naps: { ...(logData.naps || {}), [dayKey]: nextDayNaps }
                });
                closeModal();
                showToast(`Logged ${label} (${mins}m)!`, "success");
            });
        }
    });
}

function openWellnessGoalModal(profile, existingGoal = null) {
    if (!profile || !state.householdId) return;
    const isEdit = Boolean(existingGoal);
    const cur = existingGoal || {
        title: "",
        category: "movement",
        currentValue: 0,
        targetValue: 7,
        unit: "days",
        targetDate: "",
        details: ""
    };

    openModal(isEdit ? "Edit Wellness Goal" : "Create Wellness Goal", `
        <form id="wg-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Goal Title *</label>
                <input name="title" required value="${escapeHtml(cur.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Walk 8,000 Steps Daily, Sleep 8 Hours, Drink 8 Glasses">
            </div>

            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Category</label>
                    <select name="category" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${Object.entries(WELLNESS_GOAL_CATEGORIES).map(([k, meta]) => `
                            <option value="${k}" ${(cur.category || "movement") === k ? "selected" : ""}>${escapeHtml(meta.label)}</option>
                        `).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Target Date (Optional)</label>
                    <input type="date" name="targetDate" value="${escapeHtml(cur.targetDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>

            <div class="grid grid-cols-3 gap-2">
                <div>
                    <label class="block text-[11px] muted-text mb-1">Current</label>
                    <input type="number" step="0.5" min="0" name="currentValue" value="${escapeHtml(String(cur.currentValue ?? 0))}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-bold">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Target</label>
                    <input type="number" step="0.5" min="1" name="targetValue" required value="${escapeHtml(String(cur.targetValue || 7))}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-bold">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Unit</label>
                    <input name="unit" value="${escapeHtml(cur.unit || "days")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs" placeholder="days, mins, %">
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Motivation / Notes (Optional)</label>
                <textarea name="details" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Why this goal feels good for you...">${escapeHtml(cur.details || "")}</textarea>
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wg-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Goal"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wg-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wg-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const targetValue = Math.max(1, parseFloat(fd.get("targetValue")) || 100);
                const currentValue = Math.max(0, parseFloat(fd.get("currentValue")) || 0);
                const progress = Math.min(100, Math.round((currentValue / targetValue) * 100));

                const nextItem = {
                    id: isEdit && cur._source === "wellnessGoals" ? cur.id : `wg_${Date.now()}`,
                    title: String(fd.get("title") || "").trim(),
                    category: String(fd.get("category") || "movement"),
                    currentValue,
                    targetValue,
                    unit: String(fd.get("unit") || "days").trim() || "%",
                    progress,
                    targetDate: String(fd.get("targetDate") || ""),
                    details: String(fd.get("details") || "").trim()
                };

                const existingList = [...(profile.wellnessGoals || [])];
                if (isEdit && cur._source === "wellnessGoals") {
                    existingList[cur._idx] = nextItem;
                    await saveWellnessGoalList(profile, existingList);
                } else if (isEdit && cur._source === "healthRecords") {
                    existingList.push(nextItem);
                    const nextRecords = [...(profile.healthRecords || [])];
                    nextRecords.splice(cur._idx, 1);
                    await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                        wellnessGoals: existingList,
                        healthRecords: nextRecords,
                        updatedAt: serverTimestamp()
                    });
                } else {
                    existingList.push(nextItem);
                    await saveWellnessGoalList(profile, existingList);
                }

                closeModal();
                showToast(isEdit ? "Wellness goal updated!" : `Added goal "${nextItem.title}"!`, "success");
            });
        }
    });
}

function openEditActivityModal(profile, logData, editIdx, stageActivities) {
    const logs = [...(logData.activityLogs || [])];
    const cur = logs[editIdx];
    if (!cur) return;

    const mergedActs = { ...MOVEMENT_ACTIVITIES, ...stageActivities };

    openModal("Edit Activity Session", `
        <form id="edit-act-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-3">
                <select name="activityKey" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${Object.entries(mergedActs).map(([k, a]) => `<option value="${k}" ${cur.activityKey === k ? "selected" : ""}>${a.icon} ${escapeHtml(a.label)}</option>`).join("")}
                </select>
                <select name="dayKey" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${DAYS_ORDER.map((dk) => `<option value="${dk}" ${cur.dayKey === dk ? "selected" : ""}>${DAY_LABELS[dk]}</option>`).join("")}
                </select>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <div>
                    <label class="block text-[10px] font-bold muted-text mb-1">Minutes</label>
                    <input type="number" name="durationMins" min="1" max="600" required value="${Number(cur.durationMins) || 15}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[10px] font-bold muted-text mb-1">Intensity (1-5)</label>
                    <input type="number" name="intensity" min="1" max="5" value="${Number(cur.intensity) || 3}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[10px] font-bold muted-text mb-1">Steps</label>
                    <input type="number" name="steps" min="0" value="${Number(cur.steps) || 0}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="edit-act-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#edit-act-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#edit-act-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const activityKey = fd.get("activityKey") || "walking";
                const dayKey = fd.get("dayKey") || cur.dayKey;
                const durationMins = Math.max(1, Number(fd.get("durationMins")) || 1);
                const intensity = Math.min(5, Math.max(1, Number(fd.get("intensity")) || 3));
                const act = mergedActs[activityKey] || MOVEMENT_ACTIVITIES.walking;

                logs[editIdx] = {
                    ...cur,
                    activityKey,
                    dayKey,
                    label: act.label,
                    durationMins,
                    intensity,
                    caloriesBurned: Math.round((act.calPerMin || 0) * (INTENSITY_MULTIPLIERS[intensity] || 1) * durationMins),
                    steps: Math.max(0, Number(fd.get("steps")) || 0)
                };

                const nextCalm = { ...(logData.calmSummary || {}) };
                DAYS_ORDER.forEach((dk) => {
                    const tot = logs.filter((l) => l.dayKey === dk).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
                    nextCalm[dk] = { ...(nextCalm[dk] || {}), movementMinutes: tot };
                });

                await saveHealthLogPatch(profile, { activityLogs: logs, calmSummary: nextCalm });
                closeModal();
                showToast("Session updated!", "success");
            });
        }
    });
}

function openVitalsModal(profile, dayKey, logData) {
    const cur = (logData.vitals || {})[dayKey] || {};
    openModal(`Log Vitals & Biometrics (${DAY_LABELS[dayKey]})`, `
        <form id="vitals-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Resting Heart Rate (bpm)</label>
                    <input type="number" name="restingHr" min="30" max="220" value="${escapeHtml(String(cur.restingHr || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., 64">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Daily Steps</label>
                    <input type="number" name="steps" min="0" max="100000" value="${escapeHtml(String(cur.steps || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., 8500">
                </div>
            </div>
            <div class="grid grid-cols-3 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">BP Systolic</label>
                    <input type="number" name="bpSys" min="60" max="240" value="${escapeHtml(String(cur.bpSys || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="118">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">BP Diastolic</label>
                    <input type="number" name="bpDia" min="40" max="150" value="${escapeHtml(String(cur.bpDia || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="76">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Temp (°F)</label>
                    <input type="number" step="0.1" name="tempF" min="90" max="110" value="${escapeHtml(String(cur.tempF || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="98.6">
                </div>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="vitals-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Vitals</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#vitals-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#vitals-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const nextVitals = {
                    ...(logData.vitals || {}),
                    [dayKey]: {
                        restingHr: String(fd.get("restingHr") || "").trim(),
                        steps: Number(fd.get("steps")) || 0,
                        bpSys: String(fd.get("bpSys") || "").trim(),
                        bpDia: String(fd.get("bpDia") || "").trim(),
                        tempF: String(fd.get("tempF") || "").trim()
                    }
                };
                await saveHealthLogPatch(profile, { vitals: nextVitals });
                closeModal();
                showToast("Vitals & biometrics saved!", "success");
            });
        }
    });
}

function openTargetWeightModal(profile) {
    if (!profile || !state.householdId) return;
    const cur = profile.targetWeight || { value: "", unit: "lbs" };
    openModal(`Target Weight Goal — ${profile.name}`, `
        <form id="target-weight-form" class="space-y-3.5">
            <p class="text-xs muted-text">Adds a dashed goal line to your Weight Trend chart (leave blank to clear).</p>
            <div class="grid grid-cols-3 gap-2">
                <input type="number" step="0.1" name="value" value="${escapeHtml(String(cur.value || ""))}" class="app-input col-span-2 px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., 140">
                <select name="unit" class="app-input px-2.5 py-2.5 rounded-2xl text-sm">
                    <option value="lbs" ${(cur.unit || "lbs") === "lbs" ? "selected" : ""}>lbs</option>
                    <option value="kg" ${cur.unit === "kg" ? "selected" : ""}>kg</option>
                </select>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="tw-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Target</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#tw-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#target-weight-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const val = String(fd.get("value") || "").trim();
                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    targetWeight: val ? { value: val, unit: fd.get("unit") || "lbs" } : null,
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast(val ? `Target weight set to ${val} ${fd.get("unit")}!` : "Target weight cleared.", "success");
            });
        }
    });
}

function openSleepScheduleModal(profile, logData) {
    const sleepMap = logData.sleep || {};
    const pairs = [
        { key: "sunday",    wakeDay: "monday",    label: "Sun → Mon" },
        { key: "monday",    wakeDay: "tuesday",   label: "Mon → Tue" },
        { key: "tuesday",   wakeDay: "wednesday", label: "Tue → Wed" },
        { key: "wednesday", wakeDay: "thursday",  label: "Wed → Thu" },
        { key: "thursday",  wakeDay: "friday",    label: "Thu → Fri" },
        { key: "friday",    wakeDay: "saturday",  label: "Fri → Sat" },
        { key: "saturday",  wakeDay: "sunday",    label: "Sat → Sun" }
    ];

    openModal(`Weekly Sleep Schedule (${formatWeekRange(healthWeekDate)})`, `
        <form id="sleep-sched-form" class="space-y-3">
            <p class="text-xs muted-text">Enter bedtime and wake-up time for each night.</p>
            <div class="space-y-2">
                ${pairs.map((p) => {
                    const cur = sleepMap[p.key] || { sleep: "", wake: "" };
                    return `
                        <div class="grid grid-cols-3 items-center gap-2">
                            <span class="text-xs font-bold">${p.label}</span>
                            <input type="time" name="sleep_${p.key}" value="${escapeHtml(cur.sleep || "")}" class="app-input px-2.5 py-1.5 rounded-2xl text-xs">
                            <input type="time" name="wake_${p.key}" value="${escapeHtml(cur.wake || "")}" class="app-input px-2.5 py-1.5 rounded-2xl text-xs">
                        </div>
                    `;
                }).join("")}
            </div>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="sleep-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Sleep Log</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sleep-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sleep-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const nextSleep = {};
                const nextWakeTimes = { ...(logData.lastWakeTime || {}) };
                pairs.forEach((p) => {
                    const wakeVal = fd.get(`wake_${p.key}`) || "";
                    nextSleep[p.key] = {
                        sleep: fd.get(`sleep_${p.key}`) || "",
                        wake: wakeVal
                    };
                    if (wakeVal && !nextWakeTimes[p.wakeDay]) {
                        nextWakeTimes[p.wakeDay] = wakeVal;
                    }
                });
                await saveHealthLogPatch(profile, { sleep: nextSleep, lastWakeTime: nextWakeTimes });
                closeModal();
                showToast("Sleep schedule saved!", "success");
            });
        }
    });
}

function openEditDayLogModal(profile, logData, dayKey, onSaved = null) {
    const cur = (logData.weeklyLog || {})[dayKey] || { mood: "🙂", energy: 3, stress: 2, waterIntake: 0, moodNote: "" };
    let mood = cur.mood || "🙂";
    let energy = Number(cur.energy) || 3;
    let stress = Number(cur.stress) || 2;
    let water = Number(cur.waterIntake) || 0;

    openModal(`Edit ${DAY_LABELS[dayKey]} Wellness Log`, `
        <div class="space-y-4">
            <div>
                <p class="text-xs font-bold muted-text mb-2">Mood</p>
                <div class="flex justify-around" id="ed-mood-row">
                    ${Object.keys(MOOD_TO_SCORE).map((em) => `<button type="button" data-em="${em}" class="mood-btn text-3xl ${mood === em ? "selected" : ""}">${em}</button>`).join("")}
                </div>
            </div>
            <div>
                <p class="text-xs font-bold muted-text mb-2">Energy Level</p>
                <div class="flex justify-around" id="ed-energy-row">
                    ${Object.entries(ENERGY_META).map(([k, m]) => `<button type="button" data-en="${k}" class="energy-btn text-2xl ${energy === Number(k) ? "selected" : ""}">${m.emoji}</button>`).join("")}
                </div>
            </div>
            <div>
                <p class="text-xs font-bold muted-text mb-2">Calmness / Stress</p>
                <div class="flex justify-around" id="ed-stress-row">
                    ${STRESS_LEVELS.map((st) => `<button type="button" data-st="${st.level}" class="duration-chip-btn ${stress === st.level ? "active" : ""}" title="${st.label}">${st.icon}</button>`).join("")}
                </div>
            </div>
            <div>
                <p class="text-xs font-bold muted-text mb-2">Hydration Count</p>
                <input type="number" id="ed-water-inp" min="0" max="24" value="${water}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm font-bold text-center">
            </div>
            <div>
                <p class="text-xs font-bold muted-text mb-1">Daily Note (Optional)</p>
                <input type="text" id="ed-note-inp" value="${escapeHtml(cur.moodNote || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="How did today feel?">
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="ed-cancel-day-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="ed-save-day-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Day Log</button>
            </div>
        </div>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("#ed-mood-row button").forEach((b) => {
                b.addEventListener("click", () => {
                    mood = b.dataset.em;
                    bodyEl.querySelectorAll("#ed-mood-row button").forEach((x) => x.classList.toggle("selected", x === b));
                });
            });
            bodyEl.querySelectorAll("#ed-energy-row button").forEach((b) => {
                b.addEventListener("click", () => {
                    energy = Number(b.dataset.en);
                    bodyEl.querySelectorAll("#ed-energy-row button").forEach((x) => x.classList.toggle("selected", x === b));
                });
            });
            bodyEl.querySelectorAll("#ed-stress-row button").forEach((b) => {
                b.addEventListener("click", () => {
                    stress = Number(b.dataset.st);
                    bodyEl.querySelectorAll("#ed-stress-row button").forEach((x) => x.classList.toggle("active", x === b));
                });
            });
            bodyEl.querySelector("#ed-cancel-day-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#ed-save-day-btn")?.addEventListener("click", async () => {
                water = Math.max(0, parseInt(bodyEl.querySelector("#ed-water-inp")?.value, 10) || 0);
                const moodNote = String(bodyEl.querySelector("#ed-note-inp")?.value || "").trim();
                const nextWeekly = {
                    ...(logData.weeklyLog || {}),
                    [dayKey]: { ...cur, mood, energy, stress, waterIntake: water, moodNote }
                };
                await saveHealthLogPatch(profile, { weeklyLog: nextWeekly });
                closeModal();
                showToast(`Updated ${DAY_LABELS[dayKey]} wellness log!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openNutritionHistoryModal(profile, weekId, logData) {
    const rowsHtml = DAYS_ORDER.map((dk) => {
        const { totals, statusMap, eatenCount, plannedCount, diaryEntries, milkStats } = computeNutritionForDay(profile, weekId, dk, logData, nutritionCountMode);
        return `
            <div class="subtle-card p-3 space-y-1.5">
                <div class="flex justify-between text-xs font-bold">
                    <span>${DAY_LABELS[dk]} (${eatenCount}/${plannedCount} eaten • ${diaryEntries.length} extra${milkStats.feedCount > 0 ? ` • ${milkStats.totalOz}oz milk` : ""})</span>
                    <span class="muted-text">${totals.calories} kcal</span>
                </div>
                <div class="grid grid-cols-3 gap-1.5 text-[11px]">
                    ${NUTRIENT_KEYS.map((k) => `<span class="capitalize">${k}: <strong class="${statusMap[k].textClass}">${statusMap[k].status}</strong></span>`).join("")}
                </div>
            </div>
        `;
    }).join("");

    openModal(`Weekly Nutrition Summary (${formatWeekRange(healthWeekDate)})`, `
        <div class="space-y-2.5">${rowsHtml}</div>
    `, { maxWidth: "max-w-xl" });
}

function openSupplementModal(profile, dayKey, logData, editIdx = null) {
    const existingSupps = logData.dailySupplements || {};
    const dayList = [...(existingSupps[dayKey] || [])];
    const isEdit = editIdx !== null && dayList[editIdx];
    const cur = isEdit ? dayList[editIdx] : { name: "", iron: 2, calcium: 2, folate: 2, fiber: 0, protein: 0, carbs: 0 };

    openModal(isEdit ? "Edit Supplement" : "Log Supplement", `
        <form id="supp-add-form" class="space-y-3">
            <input name="name" required value="${escapeHtml(cur.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Multivitamin, Iron, Vitamin D Drops, Calcium, Omega-3">
            <p class="text-xs muted-text">Select nutrient boost points (0 = None, 3 = High):</p>
            <div class="grid grid-cols-3 gap-2 text-xs">
                ${NUTRIENT_KEYS.map((k) => `
                    <div>
                        <label class="block capitalize font-semibold mb-1">${k}</label>
                        <input type="number" name="${k}" min="0" max="5" value="${Number(cur[k]) || 0}" class="app-input w-full px-2.5 py-1.5 rounded-xl">
                    </div>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="supp-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : `Log for ${DAY_LABELS[dayKey]}`}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#supp-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#supp-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const entry = {
                    name: fd.get("name").trim(),
                    iron: Number(fd.get("iron")) || 0,
                    calcium: Number(fd.get("calcium")) || 0,
                    folate: Number(fd.get("folate")) || 0,
                    fiber: Number(fd.get("fiber")) || 0,
                    protein: Number(fd.get("protein")) || 0,
                    carbs: Number(fd.get("carbs")) || 0
                };
                if (isEdit) dayList[editIdx] = entry;
                else dayList.push(entry);

                await saveHealthLogPatch(profile, {
                    dailySupplements: { ...existingSupps, [dayKey]: dayList }
                });
                closeModal();
                showToast(isEdit ? `Updated ${entry.name}!` : `Logged ${entry.name}!`, "success");
            });
        }
    });
}

function openWeightModal(profile, editOrigIdx = null) {
    if (!profile || !state.householdId) return;
    const list = [...(profile.weightHistory || [])];
    const isEdit = editOrigIdx !== null && list[editOrigIdx];
    const cur = isEdit ? list[editOrigIdx] : { value: "", unit: "lbs", date: getTodayISO(), note: "" };

    openModal(isEdit ? `Edit Weight — ${profile.name}` : `Log Weight — ${profile.name}`, `
        <form id="weight-form" class="space-y-3">
            <div class="grid grid-cols-3 gap-2">
                <input type="number" step="0.1" name="value" required value="${escapeHtml(String(cur.value || ""))}" class="app-input col-span-2 px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., 145.5">
                <select name="unit" class="app-input px-2.5 py-2 rounded-2xl text-sm">
                    <option value="lbs" ${(cur.unit || "lbs") === "lbs" ? "selected" : ""}>lbs</option>
                    <option value="kg" ${cur.unit === "kg" ? "selected" : ""}>kg</option>
                </select>
            </div>
            <input type="date" name="date" value="${escapeHtml(cur.date || getTodayISO())}" required class="app-input w-full px-3.5 py-2 rounded-2xl text-sm">
            <input name="note" value="${escapeHtml(cur.note || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Optional note (e.g., Morning weigh-in, Pediatric checkup)">
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="weight-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Entry"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#weight-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#weight-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const item = {
                    value: fd.get("value"),
                    unit: fd.get("unit"),
                    date: fd.get("date"),
                    note: (fd.get("note") || "").trim()
                };
                if (isEdit) list[editOrigIdx] = item;
                else list.push(item);

                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    weightHistory: list,
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast(isEdit ? "Weight entry updated!" : "Weight logged!", "success");
            });
        }
    });
}

function bindHealthEvents(container, navigate, profile, weekId, dayKey, logData, targets, stageActivities, trackerFlags, canEdit) {
    const stage = trackerFlags.stage;
    const refresh = () => renderHealth(container, navigate);

    container.querySelector("#health-private-toggle")?.addEventListener("change", (e) => {
        privateLogMode = e.target.checked;
        showToast(privateLogMode ? "New logs will save to your Private Vault" : "Logs shared with household care team", "info");
    });

    container.querySelector("#health-prev-week")?.addEventListener("click", () => {
        healthWeekDate = new Date(healthWeekDate.getTime() - 7 * 86400000);
        selectedDayOverride = null;
        refresh();
    });
    container.querySelector("#health-next-week")?.addEventListener("click", () => {
        healthWeekDate = new Date(healthWeekDate.getTime() + 7 * 86400000);
        selectedDayOverride = null;
        refresh();
    });

    container.querySelector("#health-goto-people-preg")?.addEventListener("click", () => navigate("people"));
    container.querySelector("#health-manage-meds-btn")?.addEventListener("click", () => navigate("people"));
    container.querySelector("#health-open-meal-planner-btn")?.addEventListener("click", () => navigate("meals"));
    container.querySelector("#health-open-calendar-btn")?.addEventListener("click", () => navigate("calendar"));
    container.querySelector("#health-open-babycare-btn")?.addEventListener("click", () => navigate("baby-care"));
    container.querySelector("#health-open-babycare-nutr-btn")?.addEventListener("click", () => navigate("baby-care"));
    container.querySelector("#health-sleep-babycare-btn")?.addEventListener("click", () => navigate("baby-care"));

    container.querySelector("#health-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllTrackerTabs = !showAllTrackerTabs;
        refresh();
    });

    container.querySelectorAll("[data-snapshot-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.snapshotJump;
            if (target && target !== activeHealthTab) {
                activeHealthTab = target;
                refresh();
            }
        });
    });

    container.querySelectorAll("[data-health-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeHealthTab = btn.dataset.healthTab;
            refresh();
        });
    });

    container.querySelectorAll("[data-health-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedDayOverride = btn.dataset.healthDay;
            refresh();
        });
    });

    container.querySelectorAll("[data-trends-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
            weeklyTrendsView = btn.dataset.trendsView === "chart" ? "chart" : "skyline";
            refresh();
        });
    });

    container.querySelectorAll("[data-skyline-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const dk = btn.dataset.skylineDay;
            if (!dk) return;
            if (canEdit) {
                openEditDayLogModal(profile, logData, dk, refresh);
            } else {
                selectedDayOverride = dk;
                refresh();
            }
        });
    });

    container.querySelectorAll("[data-clinical-metric]").forEach((btn) => {
        btn.addEventListener("click", () => {
            clinicalChartMetric = btn.dataset.clinicalMetric || "auto";
            refresh();
        });
    });

    const updateDayField = async (patch, shouldRefresh = true) => {
        const weekly = { ...(logData.weeklyLog || {}) };
        weekly[dayKey] = { ...(weekly[dayKey] || {}), ...patch };
        await saveHealthLogPatch(profile, { weeklyLog: weekly });
        if (shouldRefresh) refresh();
    };

    container.querySelector("#edit-today-wellness-btn")?.addEventListener("click", () => {
        if (canEdit) openEditDayLogModal(profile, logData, dayKey, refresh);
    });

    container.querySelector("#edit-vitals-btn-daily")?.addEventListener("click", () => {
        if (canEdit) openVitalsModal(profile, dayKey, logData);
    });

    container.querySelector("#water-edit-goal-btn")?.addEventListener("click", () => {
        const curGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
        openWaterGoalModal(profile, curGoal, refresh);
    });

    container.querySelectorAll("[data-water-add]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const amt = Math.max(1, Number(btn.dataset.waterAdd) || 1);
            const kind = btn.dataset.waterKind || "water";
            const label = btn.dataset.waterLabel || "+1 Water";
            const cur = Number((logData.weeklyLog || {})[dayKey]?.waterIntake) || 0;
            const cap = Math.max((Number(logData.waterGoal) || targets.waterGoal || 8) + 8, 24);
            const nextVal = Math.min(cap, cur + amt);

            const prevHyd = logData.hydrationLogs || {};
            const dayHyd = [...(prevHyd[dayKey] || [])];
            dayHyd.push({
                id: `hyd_${Date.now()}`,
                kind,
                amount: amt,
                timeOfDay: getCurrentTimePeriod(),
                loggedAt: new Date().toISOString()
            });

            const weekly = { ...(logData.weeklyLog || {}) };
            weekly[dayKey] = { ...(weekly[dayKey] || {}), waterIntake: nextVal };
            const rect = e.currentTarget.getBoundingClientRect();

            await saveHealthLogPatch(profile, {
                weeklyLog: weekly,
                hydrationLogs: { ...prevHyd, [dayKey]: dayHyd }
            });
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged ${label} (${nextVal}/${Number(logData.waterGoal) || targets.waterGoal || 8})!`, "success");
            refresh();
        });
    });

    container.querySelector("#water-minus-btn")?.addEventListener("click", async () => {
        const cur = Number((logData.weeklyLog || {})[dayKey]?.waterIntake) || 0;
        if (cur <= 0) return;

        const prevHyd = logData.hydrationLogs || {};
        const dayHyd = [...(prevHyd[dayKey] || [])];
        let dec = 1;
        if (dayHyd.length > 0) {
            const popped = dayHyd.pop();
            dec = Math.max(1, Number(popped?.amount) || 1);
        }
        const nextVal = Math.max(0, cur - dec);
        const weekly = { ...(logData.weeklyLog || {}) };
        weekly[dayKey] = { ...(weekly[dayKey] || {}), waterIntake: nextVal };

        await saveHealthLogPatch(profile, {
            weeklyLog: weekly,
            hydrationLogs: { ...prevHyd, [dayKey]: dayHyd }
        });
        refresh();
    });

    container.querySelectorAll("[data-set-mood]").forEach((btn) => {
        btn.addEventListener("click", () => updateDayField({ mood: btn.dataset.setMood }));
    });

    container.querySelectorAll("[data-set-energy]").forEach((btn) => {
        btn.addEventListener("click", () => updateDayField({ energy: Number(btn.dataset.setEnergy) }));
    });

    container.querySelectorAll("[data-set-stress]").forEach((btn) => {
        btn.addEventListener("click", () => updateDayField({ stress: Number(btn.dataset.setStress) }));
    });

    container.querySelectorAll("[data-toggle-mood-tag]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const tagId = btn.dataset.toggleMoodTag;
            const existing = Array.isArray((logData.weeklyLog || {})[dayKey]?.moodTags)
                ? [...(logData.weeklyLog || {})[dayKey].moodTags]
                : [];
            const idx = existing.indexOf(tagId);
            if (idx >= 0) existing.splice(idx, 1);
            else existing.push(tagId);
            updateDayField({ moodTags: existing });
        });
    });

    container.querySelector("#mood-note-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const noteVal = String(container.querySelector("#mood-note-input")?.value || "").trim();
        await updateDayField({ moodNote: noteVal }, false);
        showToast("Mood note saved!", "success");
    });

    container.querySelector("#open-sleep-modal-card")?.addEventListener("click", () => {
        if (canEdit) openSleepScheduleModal(profile, logData);
    });
    container.querySelector("#open-sleep-modal-btn")?.addEventListener("click", () => {
        if (canEdit) openSleepScheduleModal(profile, logData);
    });

    container.querySelector("#quick-add-nap-btn")?.addEventListener("click", () => {
        if (canEdit) openQuickNapModal(profile, dayKey, logData);
    });

    container.querySelectorAll("[data-del-nap-idx]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.delNapIdx);
            const curNaps = [...((logData.naps || {})[dayKey] || [])];
            curNaps.splice(idx, 1);
            await saveHealthLogPatch(profile, {
                naps: { ...(logData.naps || {}), [dayKey]: curNaps }
            });
            showToast("Nap removed.", "info");
            refresh();
        });
    });

    container.querySelector("#health-toggle-pillbox-cb")?.addEventListener("change", async (e) => {
        if (!profile || !state.householdId) return;
        const nextShow = e.target.checked;
        const mods = Array.isArray(profile.enabledModules) ? [...profile.enabledModules] : [];
        const updatePayload = {
            showPillbox: nextShow,
            updatedAt: serverTimestamp()
        };

        if (mods.length > 0) {
            const set = new Set(mods);
            if (nextShow) set.add("pillbox_4time");
            else set.delete("pillbox_4time");
            updatePayload.enabledModules = Array.from(set);
        }

        await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), updatePayload);
        showToast(nextShow ? "Enabled 4-Time Daily Pillbox!" : "Hidden 4-Time Daily Pillbox.", "info");
    });

    container.querySelectorAll("[data-pillbox-slot]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const slotId = btn.dataset.pillboxSlot;
            const prevPb = logData.pillbox || {};
            const dayPb = { ...(prevPb[dayKey] || {}) };
            const nextVal = !Boolean(dayPb[slotId]);
            dayPb[slotId] = nextVal;
            const rect = e.currentTarget.getBoundingClientRect();

            await saveHealthLogPatch(profile, {
                pillbox: { ...prevPb, [dayKey]: dayPb }
            });
            if (nextVal) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked ${slotId} pillbox taken!`, "success");
            }
            refresh();
        });
    });

    container.querySelectorAll("[data-nutr-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            nutritionCountMode = btn.dataset.nutrMode === "eaten" ? "eaten" : "planned";
            refresh();
        });
    });

    container.querySelector("#open-nutrition-history-btn")?.addEventListener("click", () => openNutritionHistoryModal(profile, weekId, logData));
    container.querySelector("#log-supplement-btn")?.addEventListener("click", () => openSupplementModal(profile, dayKey, logData, null));

    container.querySelectorAll("[data-edit-supp-idx]").forEach((btn) => {
        btn.addEventListener("click", () => openSupplementModal(profile, dayKey, logData, Number(btn.dataset.editSuppIdx)));
    });

    container.querySelectorAll("[data-rm-supp-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.rmSuppIdx);
            const existingSupps = logData.dailySupplements || {};
            const dayList = [...(existingSupps[dayKey] || [])];
            const target = dayList[idx];
            const ok = await confirmDeleteModal({
                title: "Remove supplement?",
                itemName: target?.name || "Supplement"
            });
            if (!ok) return;
            dayList.splice(idx, 1);
            await saveHealthLogPatch(profile, {
                dailySupplements: { ...existingSupps, [dayKey]: dayList }
            });
            showToast("Supplement removed.", "info");
            refresh();
        });
    });

    container.querySelectorAll("[data-health-take-med]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const idx = Number(btn.dataset.healthTakeMed);
            const med = profile?.medications?.[idx];
            if (!med) return;
            const rect = e.currentTarget.getBoundingClientRect();
            await recordMedicationCompletion(med.name, profile.id, med.dosage || "");
            await evaluateCustomRules("medication_taken", { title: med.name, profileId: profile.id }, showToast);
            createSparkleAnimation(rect.left + 15, rect.top + 10);
            showToast(`Logged ${med.name} dose!`, "success");
        });
    });

    container.querySelectorAll("[data-del-medlog-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.delMedlogIdx);
            const allLogs = [...(logData.medicationCompletions || [])];
            const target = allLogs[idx];
            const ok = await confirmDeleteModal({
                title: "Delete dose log?",
                itemName: target?.name || "Dose entry"
            });
            if (!ok) return;
            allLogs.splice(idx, 1);
            await saveHealthLogPatch(profile, { medicationCompletions: allLogs });
            showToast("Dose timestamp removed.", "info");
            refresh();
        });
    });

    const updateMoveDisplays = () => {
        const tEl = container.querySelector("#move-timer-display");
        const cEl = container.querySelector("#move-cal-display");
        const act = stageActivities[selectedMoveActivity] || Object.values(stageActivities)[0] || MOVEMENT_ACTIVITIES.walking;
        const cals = Math.round((act.calPerMin || 0) * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60));
        if (tEl) tEl.textContent = fmtHHMMSS(moveElapsedSec);
        if (cEl) {
            cEl.textContent = stage.showCalorieBurn
                ? `~${cals} kcal estimated burn`
                : `${act.icon} ${act.label} • ${stage.activityGoalLabel}`;
        }
    };

    container.querySelector("#move-activity-select")?.addEventListener("change", (e) => {
        selectedMoveActivity = e.target.value;
        updateMoveDisplays();
    });
    container.querySelector("#move-intensity-slider")?.addEventListener("input", (e) => {
        selectedMoveIntensity = Number(e.target.value);
        const vEl = container.querySelector("#move-int-val");
        if (vEl) vEl.textContent = String(selectedMoveIntensity);
        updateMoveDisplays();
    });

    container.querySelector("#move-start-btn")?.addEventListener("click", () => {
        const startBtn = container.querySelector("#move-start-btn");
        const stopBtn = container.querySelector("#move-stop-btn");
        if (moveRunning) {
            clearInterval(moveInterval);
            moveInterval = null;
            moveRunning = false;
            if (startBtn) startBtn.textContent = "▶ Resume";
        } else {
            moveRunning = true;
            if (startBtn) startBtn.textContent = "⏸ Pause";
            if (stopBtn) stopBtn.disabled = false;
            moveInterval = setInterval(() => {
                moveElapsedSec++;
                updateMoveDisplays();
            }, 1000);
        }
    });

    container.querySelector("#move-stop-btn")?.addEventListener("click", async (e) => {
        clearInterval(moveInterval);
        moveInterval = null;
        moveRunning = false;
        const mins = Math.max(1, Math.round(moveElapsedSec / 60));
        moveElapsedSec = 0;
        const rect = e.currentTarget.getBoundingClientRect();
        const res = await logActivitySession(profile, logData, dayKey, stageActivities, {
            activityKey: selectedMoveActivity,
            durationMins: mins,
            intensity: selectedMoveIntensity
        });
        createSparkleAnimation(rect.left + 15, rect.top + 10);
        showToast(
            stage.showCalorieBurn ? `Logged ${res.mins}m ${res.label} (−${res.caloriesBurned} kcal)!` : `Logged ${res.mins}m ${res.label}! ✨`,
            "success"
        );
        refresh();
    });

    container.querySelector("#move-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const mins = parseInt(fd.get("mins"), 10);
        const steps = parseInt(fd.get("steps"), 10) || 0;
        if (!mins || mins <= 0) return;
        const res = await logActivitySession(profile, logData, dayKey, stageActivities, {
            activityKey: selectedMoveActivity,
            durationMins: mins,
            intensity: selectedMoveIntensity,
            steps
        });
        e.target.reset();
        showToast(
            stage.showCalorieBurn ? `Logged ${res.mins}m ${res.label} (−${res.caloriesBurned} kcal)!` : `Logged ${res.mins}m ${res.label}! ✨`,
            "success"
        );
        refresh();
    });

    container.querySelectorAll("[data-edit-act-idx]").forEach((btn) => {
        btn.addEventListener("click", () => openEditActivityModal(profile, logData, Number(btn.dataset.editActIdx), stageActivities));
    });

    container.querySelectorAll("[data-del-act-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.delActIdx);
            const logs = [...(logData.activityLogs || [])];
            const target = logs[idx];
            const ok = await confirmDeleteModal({
                title: "Delete session?",
                itemName: target ? `${target.label} (${target.durationMins} min)` : "Session"
            });
            if (!ok) return;
            logs.splice(idx, 1);
            const nextCalm = { ...(logData.calmSummary || {}) };
            DAYS_ORDER.forEach((dk) => {
                const tot = logs.filter((l) => l.dayKey === dk).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
                nextCalm[dk] = { ...(nextCalm[dk] || {}), movementMinutes: tot };
            });
            await saveHealthLogPatch(profile, { activityLogs: logs, calmSummary: nextCalm });
            showToast("Session removed.", "info");
            refresh();
        });
    });

    container.querySelector("#edit-vitals-btn")?.addEventListener("click", () => openVitalsModal(profile, dayKey, logData));
    container.querySelector("#set-target-weight-btn")?.addEventListener("click", () => openTargetWeightModal(profile));
    container.querySelector("#add-weight-btn")?.addEventListener("click", () => openWeightModal(profile, null));

    container.querySelectorAll("[data-edit-weight-idx]").forEach((btn) => {
        btn.addEventListener("click", () => openWeightModal(profile, Number(btn.dataset.editWeightIdx)));
    });
    container.querySelectorAll("[data-del-weight-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!profile || !state.householdId) return;
            const idx = Number(btn.dataset.delWeightIdx);
            const list = [...(profile.weightHistory || [])];
            const target = list[idx];
            const ok = await confirmDeleteModal({
                title: "Delete weight entry?",
                itemName: target ? `${target.value} ${target.unit || "lbs"} (${formatDateShort(target.date)})` : "Weight entry"
            });
            if (!ok) return;
            list.splice(idx, 1);
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                weightHistory: list,
                updatedAt: serverTimestamp()
            });
            showToast("Weight entry deleted.", "info");
        });
    });

    container.querySelectorAll("[data-care-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            careVisitFilter = btn.dataset.careFilter || "all";
            refresh();
        });
    });

    container.querySelectorAll("[data-appt-wrapup-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const task = state.tasks.find((t) => t.id === btn.dataset.apptWrapupId);
            if (task) openAppointmentWrapUpModal(task);
        });
    });

    const allGoals = getProfileWellnessGoals(profile);
    const stageTemplates = getGoalTemplatesForStage(stage.tier);

    container.querySelector("#add-wellness-goal-btn")?.addEventListener("click", () => openWellnessGoalModal(profile, null));

    container.querySelectorAll("[data-quick-goal-preset]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!profile || !state.householdId) return;
            const tpl = stageTemplates[Number(btn.dataset.quickGoalPreset)];
            if (!tpl) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const nextList = [
                ...(profile.wellnessGoals || []),
                {
                    id: `wg_${Date.now()}`,
                    title: tpl.title,
                    category: tpl.category,
                    currentValue: 0,
                    targetValue: tpl.targetValue,
                    unit: tpl.unit,
                    progress: 0,
                    targetDate: "",
                    details: tpl.details
                }
            ];
            await saveWellnessGoalList(profile, nextList);
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Added "${tpl.title}"!`, "success");
        });
    });

    container.querySelectorAll("[data-edit-wg-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const g = allGoals.find((x) => x.id === btn.dataset.editWgId);
            if (g) openWellnessGoalModal(profile, g);
        });
    });

    container.querySelectorAll("[data-del-wg-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!profile || !state.householdId) return;
            const g = allGoals.find((x) => x.id === btn.dataset.delWgId);
            if (!g) return;
            const ok = await confirmDeleteModal({
                title: "Delete wellness goal?",
                itemName: g.title || "Wellness goal"
            });
            if (!ok) return;

            if (g._source === "wellnessGoals") {
                const nextList = [...(profile.wellnessGoals || [])];
                nextList.splice(g._idx, 1);
                await saveWellnessGoalList(profile, nextList);
            } else {
                const nextRecs = [...(profile.healthRecords || [])];
                nextRecs.splice(g._idx, 1);
                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    healthRecords: nextRecs,
                    updatedAt: serverTimestamp()
                });
            }
            showToast("Wellness goal deleted.", "info");
        });
    });

    container.querySelectorAll("[data-goal-bump]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!profile || !state.householdId) return;
            const g = allGoals.find((x) => x.id === btn.dataset.goalBump);
            if (!g) return;
            const mode = btn.dataset.bumpMode;
            const targetVal = Math.max(1, Number(g.targetValue) || 100);
            let nextCurrent = Number(g.currentValue) || 0;
            const rect = e.currentTarget.getBoundingClientRect();

            if (mode === "complete") {
                nextCurrent = targetVal;
            } else if (mode === "reset") {
                nextCurrent = 0;
            } else {
                const step = g.unit && g.unit !== "%" ? 1 : Math.max(1, Math.round(targetVal * 0.1));
                nextCurrent = Math.min(targetVal, nextCurrent + step);
            }
            const nextProg = Math.min(100, Math.round((nextCurrent / targetVal) * 100));

            if (g._source === "wellnessGoals") {
                const nextList = [...(profile.wellnessGoals || [])];
                nextList[g._idx] = { ...nextList[g._idx], currentValue: nextCurrent, progress: nextProg };
                await saveWellnessGoalList(profile, nextList);
            } else {
                const nextRecs = [...(profile.healthRecords || [])];
                nextRecs[g._idx] = { ...nextRecs[g._idx], progress: nextProg };
                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    healthRecords: nextRecs,
                    updatedAt: serverTimestamp()
                });
            }

            if (nextProg >= 100 && mode !== "reset") {
                createSparkleAnimation(rect.left + 12, rect.top + 8);
                showToast(`Goal achieved: "${g.title}"! 🏆`, "success");
            } else if (mode === "step") {
                createSparkleAnimation(rect.left + 12, rect.top + 8);
            }
        });
    });
}
