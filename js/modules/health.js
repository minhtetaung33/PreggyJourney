// ============================================================================
// NestKnot — Health Hub (Animated Snapshots • Nutrition • Activity & Goals)
// Exports: renderHealth(container, navigate), cleanupHealthTimers()
// 1. Animated 4-Card Health Snapshot (Readiness • Energy • Activity • Vitals)
// 2. Tab 1: Overview & Daily Vitals (Hydration, Mood, Energy, Sleep, Trends)
// 3. Tab 2: Nutrition, Diary & Meds (2-Way Meal Planner Sync + Active Burn)
// 4. Tab 3: Activity, Weight & Goals (Workout Timer, Animated Weekly Intensity,
//           Weight Trend Chart, Biometrics, Auto-Synced Care Visits & Wrap-Ups
//           across Tasks + Medical Reminders + Household Scope, Wellness Goals)
// ============================================================================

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
    MEAL_CATALOG,
    getNutritionTargetsForProfile,
    getPregnancyWeekInfo,
    estimateMealNutrition,
    resolveMealNutrition,
    getNutrientHighlightTags,
    hasEnabledTracker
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

// --- Module UI State ---
let activeHealthTab = "daily"; // 'daily' | 'nutrition' | 'activity'
let healthWeekDate = new Date();
let selectedDayOverride = null; // null = auto (today in current week, monday otherwise)
let nutritionCountMode = "planned"; // 'planned' | 'eaten'
let careVisitFilter = "all"; // 'all' | 'upcoming' | 'wrapups'
let showAllTrackerTabs = false;
let privateLogMode = false;

let wellnessChartInstance = null;
let weightChartInstance = null;

// --- Live Activity & Movement Stopwatch State ---
let moveInterval = null;
let moveElapsedSec = 0;
let moveRunning = false;
let selectedMoveActivity = "walking";
let selectedMoveIntensity = 3;

const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_LABELS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const NUTRIENT_KEYS = ["iron", "calcium", "folate", "fiber", "protein", "carbs"];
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

const WELLNESS_GOAL_CATEGORIES = {
    movement:  { label: "Movement",        kwIcon: "goals",     color: "#10b981", bg: "rgba(16, 185, 129, 0.14)",  grad: "linear-gradient(90deg, #10b981, #34d399)" },
    hydration: { label: "Hydration",       kwIcon: "hydration", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)",  grad: "linear-gradient(90deg, #38bdf8, #818cf8)" },
    nutrition: { label: "Nourishment",     kwIcon: "meals",     color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)",  grad: "linear-gradient(90deg, #f59e0b, #fb7185)" },
    sleep:     { label: "Rest & Sleep",    kwIcon: "clock",     color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.14)",  grad: "linear-gradient(90deg, #8b5cf6, #ec4899)" },
    weight:    { label: "Body & Strength", kwIcon: "health",    color: "#ec4899", bg: "rgba(236, 72, 153, 0.14)",  grad: "linear-gradient(90deg, #ec4899, #f97316)" },
    mind:      { label: "Joy & Balance",   kwIcon: "sparkles",  color: "#14b8a6", bg: "rgba(20, 184, 166, 0.14)",  grad: "linear-gradient(90deg, #14b8a6, #38bdf8)" }
};

const WELLNESS_GOAL_TEMPLATES = [
    { title: "Walk 8,000 Steps Daily",    category: "movement",  unit: "days",     targetValue: 7,  details: "Keep a joyful daily walking rhythm all week." },
    { title: "Hydration Hero (8 Glasses)",category: "hydration", unit: "days",     targetValue: 7,  details: "Hit daily hydration goal every day this week." },
    { title: "Restful 8-Hour Sleep",      category: "sleep",     unit: "nights",   targetValue: 7,  details: "Unwind gently and get 7.5–8+ hours of sleep." },
    { title: "3 Active Workouts / Week",  category: "movement",  unit: "sessions", targetValue: 3,  details: "Complete 3 energizing movement sessions." },
    { title: "Colorful Veggie Plate",     category: "nutrition", unit: "meals",    targetValue: 10, details: "Include greens or colorful produce in 10 meals." },
    { title: "Strength & Tone Milestone", category: "weight",    unit: "workouts", targetValue: 12, details: "Build steady energy and core strength." }
];

// ============================================================================
// FORMATTING & CLEANUP HELPERS
// ============================================================================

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
}

// ============================================================================
// FIRESTORE HEALTH LOG, ACTIVITY, WELLNESS GOALS & SYNCED VISITS HELPERS
// ============================================================================

function getActiveHealthDocMeta(profile, dateObj = healthWeekDate) {
    const profileId = profile?.id || "default";
    const weekId = getWeekId(dateObj);
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    return { profileId, weekId, docId, data: existing };
}

async function saveHealthLogPatch(profile, patch, dateObj = healthWeekDate) {
    if (!state.householdId || !state.userId) return;
    const { profileId, weekId, docId } = getActiveHealthDocMeta(profile, dateObj);

    const targetRef = privateLogMode
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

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

function getProfileHealthTrackerFlags(profile) {
    const hasCustomList = Boolean(profile && Array.isArray(profile.enabledModules) && profile.enabledModules.length > 0);
    if (!hasCustomList || showAllTrackerTabs) {
        return {
            hasCustomList,
            daily: true,
            nutrition: true,
            meds: true,
            activity: true,
            hiddenCount: 0
        };
    }

    const daily = hasEnabledTracker(profile, ["health_wellness", "baby_sleep", "care_routines", "pregnancy_tracker"], { fallbackWhenEmpty: true });
    const nutrition = hasEnabledTracker(profile, ["meal_planning", "toddler_meals", "baby_feeding", "medications", "health_wellness", "pregnancy_tracker", "pet_feeding"], { fallbackWhenEmpty: true });
    const meds = hasEnabledTracker(profile, ["medications", "pet_meds", "pregnancy_tracker"], { fallbackWhenEmpty: true })
        || (Array.isArray(profile.medications) && profile.medications.length > 0);
    const activity = hasEnabledTracker(profile, [
        "health_fitness", "elder_mobility", "health_appointments", "health_records",
        "baby_milestones", "baby_vaccines", "pet_vet", "health_wellness", "pregnancy_tracker"
    ], { fallbackWhenEmpty: true });

    const enabledCount = [daily, nutrition, activity].filter(Boolean).length;
    if (enabledCount === 0) {
        return { hasCustomList, daily: true, nutrition: true, meds: true, activity: true, hiddenCount: 0 };
    }
    return {
        hasCustomList,
        daily,
        nutrition,
        meds,
        activity,
        hiddenCount: 3 - enabledCount
    };
}

function computeActivityStats(logData, dayKey) {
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
        weeklyIntensityMins,
        todaySteps,
        todayVitals: vitalsMap[dayKey] || {}
    };
}

function computeBodyReadiness({ sleepHrs, water, waterGoal, energy, moodScore, activeMins }) {
    const sleepPart = sleepHrs > 0 ? Math.min(30, Math.round((Math.min(sleepHrs, 8) / 8) * 30)) : 16;
    const waterPart = Math.min(25, Math.round((Math.min(water, waterGoal) / Math.max(1, waterGoal)) * 25));
    const energyPart = Math.round(((Math.min(5, Math.max(1, energy)) - 1) / 4) * 20);
    const moodPart = Math.round(((Math.min(5, Math.max(1, moodScore)) - 1) / 4) * 15);
    const activePart = Math.min(10, Math.round((Math.min(activeMins, 30) / 30) * 10));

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

    const plannedMeals = MEAL_SLOTS_INFO.map((slot) => {
        const mealName = plan[slot.key]?.[dayKey] || "";
        const eaten = Boolean(dayCheckins[slot.key]);
        const info = mealName
            ? resolveMealNutrition(mealName, {
                customNutrients,
                recipes: state.recipes,
                slot: slot.catalogCat
            })
            : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };

        const shouldCount = Boolean(mealName) && (countMode === "planned" || eaten);
        if (shouldCount) {
            totals.calories += Number(info.calories) || 0;
            NUTRIENT_KEYS.forEach((k) => {
                totals[k] += Number(info.nutrients?.[k]) || 0;
            });
        }

        return {
            ...slot,
            mealName,
            eaten,
            calories: Number(info.calories) || 0,
            nutrients: info.nutrients
        };
    });

    const diaryEntries = (healthLogData.foodDiary || [])
        .map((entry, origIdx) => ({ ...entry, _origIdx: origIdx }))
        .filter((f) => f.dayKey === dayKey);

    diaryEntries.forEach((entry) => {
        const fallbackEst = estimateMealNutrition(entry.food || "", entry.mealType || "lunch");
        const entryCal = Number(entry.calories) > 0 ? Number(entry.calories) : fallbackEst.calories;
        const entryNut = entry.nutrients && typeof entry.nutrients === "object"
            ? entry.nutrients
            : fallbackEst.nutrients;

        totals.calories += entryCal;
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

    return { targets, totals, statusMap, plannedMeals, plannedCount, eatenCount, diaryEntries, supps };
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

/**
 * Automatically pulls health/care appointments & Post-Visit Wrap-Ups from BOTH:
 * 1) `state.tasks` (Appointments + Health visit tasks, reading top-level `t.wrapUp` via `hasAppointmentWrapUp`)
 * 2) `state.reminders` (Medical Appointment reminders)
 * Respects `state.activeProfileId`: shows ALL family visits when set to "all".
 */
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

    // 1. Appointments & Health Visits from Tasks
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

    // 2. Medical Appointment Reminders from Calendar Reminders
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

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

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

    const profile = getPrimaryProfile();
    const canEdit = canEditModule("health");
    const { weekId, data: logData } = getActiveHealthDocMeta(profile, healthWeekDate);
    const dayKey = getSelectedDayKeyForWeek();
    const targets = getNutritionTargetsForProfile(profile);
    const trackerFlags = getProfileHealthTrackerFlags(profile);

    if (activeHealthTab === "calm" || activeHealthTab === "records") {
        activeHealthTab = "activity";
    }
    const tabOrder = ["daily", "nutrition", "activity"];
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
    const sleepHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);

    const activityStats = computeActivityStats(logData, dayKey);
    const nutritionStats = computeNutritionForDay(profile, weekId, dayKey, logData, nutritionCountMode);
    const weightSummary = computeWeightSummary(profile);
    const readiness = computeBodyReadiness({
        sleepHrs,
        water,
        waterGoal,
        energy,
        moodScore: MOOD_TO_SCORE[mood] || 3,
        activeMins: activityStats.todayMins
    });

    const showPregnancyCard = Boolean(
        profile && (
            (profile.lifeStages || []).includes("pregnant") ||
            (profile.enabledModules || []).includes("pregnancy_tracker")
        )
    );
    const pregInfo = showPregnancyCard ? getPregnancyWeekInfo(profile.pregnancyStartDate) : null;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- 1. MODULE HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(16,185,129,0.14), rgba(56,189,248,0.11), rgba(244,114,182,0.08));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("health", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Daily Snapshot • Nourishment • Movement &amp; Goals
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>Health Hub</span>
                            ${profile ? `
                                <span class="text-xs font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1.5">
                                    ${renderAnimatedAvatar(profile.avatar, { size: "xs", photoUrl: profile.photoUrl || "", name: profile.name, interactive: false })}
                                    <span>${escapeHtml(profile.name)}</span>
                                </span>
                            ` : ""}
                        </h1>
                        <p class="text-xs sm:text-sm muted-text mt-1">
                            Your daily harmony of readiness, nourishment, movement, and family care — all in one cozy space.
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

            <!-- 2. ANIMATED 4-CARD HEALTH SNAPSHOT DASHBOARD -->
            ${renderHealthSnapshotStrip({
                dayKey,
                readiness,
                nutritionStats,
                activityStats,
                weightSummary,
                water,
                waterGoal,
                sleepHrs
            })}

            <!-- OPTIONAL PREGNANCY CONTEXT BANNER -->
            ${showPregnancyCard ? `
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

            <!-- 3. 3 CLEAN TABS + DAY SWITCHER -->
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
                            <span>Nutrition, Diary &amp; Meds</span>
                        </button>
                    ` : ""}
                    ${trackerFlags.activity ? `
                        <button type="button" data-health-tab="activity" class="subtab-btn inline-flex items-center gap-1.5 ${activeHealthTab === "activity" ? "active" : ""}">
                            ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                            <span>Activity, Weight &amp; Goals</span>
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
                    ${(trackerFlags.hiddenCount > 0 || showAllTrackerTabs) ? `
                        <button type="button" id="health-toggle-all-tabs-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold ml-1">
                            ${showAllTrackerTabs ? "Profile Trackers" : `All Tabs (+${trackerFlags.hiddenCount})`}
                        </button>
                    ` : ""}
                </div>
            </div>

            <!-- 4. ACTIVE TAB CONTENT -->
            <div id="health-tab-mount">
                ${activeHealthTab === "daily"
                    ? renderDailyWellnessTab(profile, logData, dayKey, targets, activityStats, canEdit)
                    : activeHealthTab === "nutrition"
                        ? renderNutritionAndMedsTab(profile, weekId, dayKey, logData, nutritionStats, activityStats, trackerFlags, canEdit)
                        : renderActivityWeightGoalsTab(profile, logData, dayKey, activityStats, weightSummary, canEdit)
                }
            </div>
        </div>
    `;

    bindHealthEvents(container, navigate, profile, weekId, dayKey, logData, targets, canEdit);

    if (activeHealthTab === "daily") {
        mountWeeklyWellnessChart(container, profile, logData, activityStats, canEdit);
    } else if (activeHealthTab === "activity") {
        mountWeightTrendChart(container, weightSummary);
    }
}

// ============================================================================
// ANIMATED 4-CARD HEALTH SNAPSHOT DASHBOARD
// ============================================================================

function renderHealthSnapshotStrip({
    dayKey,
    readiness,
    nutritionStats,
    activityStats,
    weightSummary,
    water,
    waterGoal,
    sleepHrs
}) {
    const r = 22;
    const circ = 2 * Math.PI * r;
    const readyOffset = circ - (readiness.score / 100) * circ;

    const consumed = nutritionStats.totals.calories;
    const burned = activityStats.todayBurn;
    const netKcal = Math.max(0, consumed - burned);
    const calGoal = nutritionStats.targets.calories || 2000;
    const energyPct = Math.min(100, Math.round((consumed / Math.max(1, calGoal)) * 100));
    const energyOffset = circ - (energyPct / 100) * circ;

    const weeklyGoal = 150;
    const weeklyPct = Math.min(100, Math.round((activityStats.weeklyIntensityMins / weeklyGoal) * 100));
    const activeOffset = circ - (weeklyPct / 100) * circ;

    const latestW = weightSummary.latest;
    const deltaStr = weightSummary.delta !== null
        ? `${weightSummary.delta > 0 ? "+" : ""}${weightSummary.delta} ${latestW?.unit || "lbs"}`
        : "Log 2+ for trend";

    const v = activityStats.todayVitals || {};
    const vitalsPill = v.restingHr
        ? `❤️ ${v.restingHr} bpm`
        : (v.bpSys && v.bpDia ? `🩺 ${v.bpSys}/${v.bpDia}` : `✨ ${deltaStr}`);

    return `
        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">

            <!-- 1. Body Readiness Card -->
            <button
                type="button"
                data-snapshot-jump="daily"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-3 w-full"
                style="--snap-i: 0; background: linear-gradient(145deg, ${readiness.tint}, transparent 75%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full health-pulse-dot" style="background:${readiness.color}; color:${readiness.color};"></span>
                        <span>Body Readiness</span>
                    </span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${readiness.badgeClass}">${escapeHtml(readiness.label)}</span>
                </div>

                <div class="flex items-center gap-3.5">
                    <div class="relative w-16 h-16 flex-shrink-0 flex items-center justify-center">
                        <svg class="w-16 h-16" viewBox="0 0 56 56">
                            <circle cx="28" cy="28" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5.5"></circle>
                            <circle cx="28" cy="28" r="${r}" fill="none" stroke="${readiness.color}" stroke-width="5.5" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:${readiness.color};" stroke-dasharray="${circ}" stroke-dashoffset="${readyOffset}"></circle>
                        </svg>
                        <div class="absolute flex flex-col items-center leading-none">
                            <span class="font-display text-sm font-extrabold">${readiness.score}</span>
                            <span class="text-[8.5px] font-bold muted-text">/100</span>
                        </div>
                    </div>
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-base font-extrabold leading-tight">Feeling ${escapeHtml(readiness.label)}</p>
                        <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                            <span class="px-2 py-0.5 rounded-full subtle-card">💧 ${water}/${waterGoal}</span>
                            <span class="px-2 py-0.5 rounded-full subtle-card">😴 ${sleepHrs > 0 ? `${sleepHrs}h` : "--"}</span>
                        </div>
                    </div>
                </div>
            </button>

            <!-- 2. Daily Energy Balance Card -->
            <button
                type="button"
                data-snapshot-jump="nutrition"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-3 w-full"
                style="--snap-i: 1; background: linear-gradient(145deg, rgba(245,158,11,0.14), transparent 75%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Energy Balance</span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">${DAY_LABELS[dayKey]} • ${energyPct}%</span>
                </div>

                <div class="flex items-center gap-3.5">
                    <div class="relative w-16 h-16 flex-shrink-0 flex items-center justify-center">
                        <svg class="w-16 h-16" viewBox="0 0 56 56">
                            <circle cx="28" cy="28" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5.5"></circle>
                            <circle cx="28" cy="28" r="${r}" fill="none" stroke="#f59e0b" stroke-width="5.5" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:#f59e0b;" stroke-dasharray="${circ}" stroke-dashoffset="${energyOffset}"></circle>
                        </svg>
                        <span class="absolute flex items-center justify-center">${renderKawaiiIcon("meals", { size: "sm" })}</span>
                    </div>
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-lg font-extrabold leading-tight">${consumed} <span class="text-[11px] font-semibold muted-text">/ ${calGoal}</span></p>
                        <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                            <span class="px-2 py-0.5 rounded-full subtle-card">🔥 -${burned}</span>
                            <span class="px-2 py-0.5 rounded-full subtle-card">Net ${netKcal}</span>
                        </div>
                    </div>
                </div>
            </button>

            <!-- 3. Weekly Intensity & Active Momentum Card -->
            <button
                type="button"
                data-snapshot-jump="activity"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-3 w-full"
                style="--snap-i: 2; background: linear-gradient(145deg, rgba(16,185,129,0.14), transparent 75%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Active Momentum</span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">${activityStats.activeDaysCount}/7 days</span>
                </div>

                <div class="flex items-center gap-3.5">
                    <div class="relative w-16 h-16 flex-shrink-0 flex items-center justify-center">
                        <svg class="w-16 h-16" viewBox="0 0 56 56">
                            <circle cx="28" cy="28" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5.5"></circle>
                            <circle cx="28" cy="28" r="${r}" fill="none" stroke="#10b981" stroke-width="5.5" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:#10b981;" stroke-dasharray="${circ}" stroke-dashoffset="${activeOffset}"></circle>
                        </svg>
                        <span class="absolute flex items-center justify-center">${renderKawaiiIcon("goals", { size: "sm" })}</span>
                    </div>
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-lg font-extrabold leading-tight">${activityStats.todayMins}m <span class="text-[11px] font-semibold muted-text">today</span></p>
                        <div class="flex flex-wrap gap-1 text-[10.5px] font-semibold">
                            <span class="px-2 py-0.5 rounded-full subtle-card">⚡ ${activityStats.weeklyIntensityMins}/150m</span>
                            ${activityStats.todaySteps > 0 ? `<span class="px-2 py-0.5 rounded-full subtle-card">👟 ${activityStats.todaySteps.toLocaleString()}</span>` : ""}
                        </div>
                    </div>
                </div>
            </button>

            <!-- 4. Weight & Biometrics Snapshot Card -->
            <button
                type="button"
                data-snapshot-jump="activity"
                class="health-snap-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-3 w-full"
                style="--snap-i: 3; background: linear-gradient(145deg, rgba(139,92,246,0.14), transparent 75%);"
            >
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Body &amp; Vitals</span>
                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full app-pill">${weightSummary.targetWeight?.value ? `Goal ${escapeHtml(weightSummary.targetWeight.value)}` : "Biometrics"}</span>
                </div>

                <div class="flex items-center gap-3.5">
                    <div class="w-16 h-16 rounded-full subtle-card flex items-center justify-center flex-shrink-0 border border-white/40">
                        ${renderKawaiiIcon("health", { size: "lg" })}
                    </div>
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="font-display text-lg font-extrabold leading-tight truncate">
                            ${latestW ? `${escapeHtml(latestW.value)} <span class="text-xs font-semibold muted-text">${escapeHtml(latestW.unit || "lbs")}</span>` : "Log Weight"}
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

// ============================================================================
// TAB 1: OVERVIEW & DAILY VITALS
// ============================================================================

function renderDailyWellnessTab(profile, logData, dayKey, targets, activityStats, canEdit) {
    const dayLog = (logData.weeklyLog || {})[dayKey] || {};
    const mood = dayLog.mood || "🙂";
    const energy = Number(dayLog.energy) || 3;
    const water = Number(dayLog.waterIntake) || 0;
    const waterGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
    const waterPct = Math.min(100, Math.round((water / waterGoal) * 100));
    const radius = 44;
    const circ = 2 * Math.PI * radius;
    const offset = circ - (waterPct / 100) * circ;

    const idx = DAYS_ORDER.indexOf(dayKey);
    const prevKey = DAYS_ORDER[idx === 0 ? 6 : idx - 1];
    const sleepPair = (logData.sleep || {})[prevKey] || { sleep: "", wake: "" };
    const sleepHrs = calcSleepHours(sleepPair.sleep, sleepPair.wake);

    const energyInfo = ENERGY_META[energy] || ENERGY_META[3];
    const summaryText = getDeterministicWellnessSummary({
        moodScore: MOOD_TO_SCORE[mood] || 3,
        energy,
        waterIntake: water,
        waterGoal,
        sleepHours: sleepHrs
    });

    return `
        <div class="space-y-6">
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">

                <!-- 1. Daily Summary Card -->
                <div class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3">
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
                        <div class="flex justify-between text-sm"><span class="muted-text">Mood</span><span class="text-xl">${mood}</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Energy</span><span class="font-bold ${energyInfo.color}">${energyInfo.emoji} ${energyInfo.label}</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Water</span><span class="font-bold">${water} / ${waterGoal} glasses</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Sleep</span><span class="font-bold">${sleepHrs > 0 ? `${sleepHrs} hrs` : "Not logged"}</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Active Time</span><span class="font-bold text-emerald-500">${activityStats.todayMins} min</span></div>
                    </div>
                    <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-emerald-500">
                        ${escapeHtml(summaryText)}
                    </div>
                </div>

                <!-- 2. Hydration Progress Ring -->
                <div class="surface-card rounded-3xl p-5 flex flex-col items-center justify-between text-center gap-3">
                    <h2 class="font-display font-bold text-base flex items-center gap-2">
                        ${renderKawaiiIcon("hydration", { size: "sm", animate: false })}
                        <span>Hydration Tracker</span>
                    </h2>
                    <div class="relative w-28 h-28">
                        <svg class="w-full h-full" viewBox="0 0 100 100">
                            <circle cx="50" cy="50" r="${radius}" fill="none" stroke="var(--border-strong)" stroke-width="9"></circle>
                            <circle cx="50" cy="50" r="${radius}" fill="none" stroke="#38bdf8" stroke-width="9" stroke-linecap="round" class="progress-ring-circle health-ring-glow" style="color:#38bdf8;" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
                        </svg>
                        <div class="absolute inset-0 flex flex-col items-center justify-center">
                            <span class="font-display text-2xl font-extrabold">${water}</span>
                            <span class="text-[11px] muted-text">of ${waterGoal}</span>
                        </div>
                    </div>
                    <div class="flex items-center gap-3">
                        <button type="button" id="water-minus-btn" class="btn-secondary w-9 h-9 rounded-full font-bold text-lg" ${canEdit ? "" : "disabled"}>−</button>
                        <button type="button" id="water-plus-btn" class="btn-primary w-9 h-9 rounded-full font-bold text-lg" ${canEdit ? "" : "disabled"}>+</button>
                    </div>
                </div>

                <!-- 3. Mood & Energy Selector -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <h2 class="font-display font-bold text-base flex items-center gap-2">
                        ${renderKawaiiIcon("sparkles", { size: "sm", animate: false })}
                        <span>Mood &amp; Energy</span>
                    </h2>
                    <div>
                        <p class="text-xs muted-text mb-2">How are you feeling?</p>
                        <div class="flex justify-between">
                            ${Object.keys(MOOD_TO_SCORE).map((em) => `
                                <button type="button" class="mood-btn text-2xl ${mood === em ? "selected" : ""}" data-set-mood="${em}" ${canEdit ? "" : "disabled"}>${em}</button>
                            `).join("")}
                        </div>
                    </div>
                    <div>
                        <p class="text-xs muted-text mb-2">Energy level</p>
                        <div class="flex justify-between">
                            ${Object.entries(ENERGY_META).map(([lvl, meta]) => `
                                <button type="button" class="energy-btn text-xl ${energy === Number(lvl) ? "selected" : ""}" data-set-energy="${lvl}" title="${meta.label}" ${canEdit ? "" : "disabled"}>${meta.emoji}</button>
                            `).join("")}
                        </div>
                    </div>
                </div>

                <!-- 4. Sleep Monitor -->
                <div class="surface-card interactive-card rounded-3xl p-5 flex flex-col justify-between gap-3 cursor-pointer" id="open-sleep-modal-card">
                    <div>
                        <div class="flex items-center justify-between">
                            <h2 class="font-display font-bold text-base flex items-center gap-2">
                                ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                                <span>Sleep Monitor</span>
                            </h2>
                            <span class="text-xs font-bold accent-gradient-text">Edit →</span>
                        </div>
                        <div class="text-center py-4">
                            <p class="font-display text-4xl font-extrabold">${sleepHrs > 0 ? sleepHrs : "--"} <span class="text-base font-semibold muted-text">hrs</span></p>
                            <p class="text-xs muted-text mt-1">
                                ${sleepPair.sleep && sleepPair.wake
                                    ? `${escapeHtml(formatTime12h(sleepPair.sleep))} → ${escapeHtml(formatTime12h(sleepPair.wake))}`
                                    : "Tap to log bedtime & wake time"
                                }
                            </p>
                        </div>
                    </div>
                    <p class="text-xs muted-text text-center">
                        ${sleepHrs === 0 ? "Consistent sleep boosts your Body Readiness score." : sleepHrs < 7 ? "Under 7 hours—aim for an earlier wind-down tonight." : "Solid rest logged for recovery!"}
                    </p>
                </div>
            </div>

            <!-- WEEKLY WELLNESS & ACTIVITY TRENDS CHART -->
            <div class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                        <div>
                            <h2 class="font-display font-bold text-lg">Weekly Wellness &amp; Activity Trends</h2>
                            <p class="text-xs muted-text">Click any day on the chart to edit mood, energy, or hydration.</p>
                        </div>
                    </div>
                </div>
                <div class="h-64 sm:h-72 relative">
                    <canvas id="health-wellness-chart"></canvas>
                </div>
            </div>
        </div>
    `;
}

function mountWeeklyWellnessChart(container, profile, logData, activityStats, canEdit) {
    const canvas = container.querySelector("#health-wellness-chart");
    if (!canvas || typeof Chart === "undefined") return;

    const weeklyLog = logData.weeklyLog || {};
    const sleepMap = logData.sleep || {};
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const tickColor = isDark ? "#94a3b8" : "#64748b";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";

    const energyArr = DAYS_ORDER.map((d) => Number(weeklyLog[d]?.energy) || 0);
    const moodArr = DAYS_ORDER.map((d) => MOOD_TO_SCORE[weeklyLog[d]?.mood] || 0);
    const sleepArr = DAYS_ORDER.map((d, i) => {
        const prev = DAYS_ORDER[i === 0 ? 6 : i - 1];
        return calcSleepHours(sleepMap[prev]?.sleep, sleepMap[prev]?.wake);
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
                y1: { position: "right", min: 0, max: 12, ticks: { color: "#38bdf8" }, grid: { drawOnChartArea: false } }
            },
            plugins: {
                legend: { labels: { color: tickColor, usePointStyle: true } }
            }
        }
    });
}

// ============================================================================
// TAB 2: NUTRITION, PLANNED MEALS, FOOD DIARY & MEDS
// ============================================================================

function renderNutritionAndMedsTab(profile, weekId, dayKey, logData, nutritionStats, activityStats, trackerFlags, canEdit) {
    const {
        targets,
        totals,
        statusMap,
        plannedMeals,
        plannedCount,
        eatenCount,
        diaryEntries,
        supps
    } = nutritionStats;

    const feedback = getDeterministicNutritionFeedback(statusMap);
    const burned = activityStats.todayBurn;
    const netTarget = targets.calories + burned;
    const remainingKcal = netTarget - totals.calories;
    const calPct = netTarget > 0 ? Math.min(100, Math.round((totals.calories / netTarget) * 100)) : 0;

    const meds = profile?.medications || [];
    const medCompletions = (logData.medicationCompletions || [])
        .map((c, origIdx) => ({ ...c, _origIdx: origIdx }))
        .reverse();

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

            <!-- LEFT: ENERGY & 6 NUTRIENTS, PLANNED MEALS & FOOD DIARY -->
            <div class="xl:col-span-7 space-y-5">

                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            ${renderKawaiiIcon("meals", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">Daily Nutrition (${DAY_LABELS[dayKey]})</h2>
                                <p class="text-xs muted-text">Synced with Meal Planner, Food Diary, Supplements &amp; Active Burn</p>
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                            <button type="button" id="open-nutrition-history-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1">
                                ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                                <span>Week History</span>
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

                    <!-- 3-Way Energy Summary (Consumed / Burned / Remaining) -->
                    <div class="subtle-card p-4 space-y-3">
                        <div class="grid grid-cols-3 gap-2 text-center">
                            <div>
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Consumed</p>
                                <p class="font-display text-lg sm:text-xl font-extrabold text-amber-500">${totals.calories}</p>
                                <p class="text-[10px] muted-text">kcal</p>
                            </div>
                            <div class="border-x app-border">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Active Burn</p>
                                <p class="font-display text-lg sm:text-xl font-extrabold text-emerald-500">-${burned}</p>
                                <p class="text-[10px] muted-text">kcal (${activityStats.todayMins}m)</p>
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

                    <!-- 6 Nutrient Target Bars -->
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

                    <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-teal-500">
                        ${escapeHtml(feedback)}
                    </div>
                </div>

                <!-- Planned Meals for This Day -->
                <div class="surface-card rounded-3xl p-5 space-y-3.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            ${renderProductIcon("rice", { size: "sm" })}
                            <div>
                                <h2 class="font-display font-bold text-base">Planned Meals • ${DAY_LABELS[dayKey]} (${eatenCount}/${plannedCount} eaten)</h2>
                                <p class="text-[11px] muted-text">Check off meals as you eat, or tap Change to update your Meal Planner directly.</p>
                            </div>
                        </div>
                        <button type="button" id="health-open-meal-planner-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">
                            Meal Planner →
                        </button>
                    </div>

                    <div class="space-y-2">
                        ${plannedMeals.map((pm) => {
                            const tags = pm.mealName ? getNutrientHighlightTags(pm.nutrients) : [];
                            return `
                                <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-3 ${pm.mealName && pm.eaten ? "ring-1 ring-emerald-400/50" : ""}">
                                    <div class="flex items-center gap-2.5 min-w-0 flex-1">
                                        ${pm.mealName ? `
                                            <input type="checkbox" class="app-checkbox health-meal-eaten-cb flex-shrink-0" data-slot-key="${pm.key}" ${pm.eaten ? "checked" : ""} ${canEdit ? "" : "disabled"} title="Mark as eaten">
                                            ${renderProductIcon(pm.mealName, { size: "sm" })}
                                        ` : `
                                            <span class="w-8 h-8 rounded-2xl bg-white/30 dark:bg-white/5 inline-flex items-center justify-center text-xs muted-text flex-shrink-0">+</span>
                                        `}
                                        <div class="min-w-0 flex-1">
                                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(pm.label)}</p>
                                            ${pm.mealName ? `
                                                <p class="text-xs sm:text-sm font-bold truncate ${pm.eaten ? "text-emerald-600 dark:text-emerald-300" : ""}">${escapeHtml(pm.mealName)}</p>
                                                <div class="flex flex-wrap items-center gap-1 mt-0.5">
                                                    <span class="text-[10px] font-bold muted-text">${pm.calories} kcal</span>
                                                    ${tags.map((t) => `<span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full ${t.cls}">${escapeHtml(t.label)}</span>`).join("")}
                                                </div>
                                            ` : `
                                                <p class="text-xs italic muted-text">Not planned yet</p>
                                            `}
                                        </div>
                                    </div>
                                    ${canEdit ? `
                                        <button type="button" data-quick-edit-slot="${pm.key}" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold flex-shrink-0">
                                            ${pm.mealName ? "Change" : "+ Pick"}
                                        </button>
                                    ` : ""}
                                </div>
                            `;
                        }).join("")}
                    </div>
                </div>

                <!-- Extra Food Diary -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderProductIcon("broccoli", { size: "sm" })}
                            <span>Extra Food Diary (${DAY_LABELS[dayKey]})</span>
                        </h2>
                        ${canEdit ? `<button type="button" id="add-food-diary-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Log Food / Snack</button>` : ""}
                    </div>
                    ${diaryEntries.length === 0 ? `
                        <p class="text-xs muted-text text-center py-4">Log extra snacks, drinks, or restaurant meals — calories &amp; all 6 nutrients auto-calculate as you type.</p>
                    ` : `
                        <div class="space-y-2">
                            ${diaryEntries.map((entry) => {
                                const est = estimateMealNutrition(entry.food || "", entry.mealType || "snack");
                                const cals = Number(entry.calories) > 0 ? Number(entry.calories) : est.calories;
                                const nuts = entry.nutrients || est.nutrients;
                                const tags = getNutrientHighlightTags(nuts);
                                return `
                                    <div class="subtle-card p-3 flex items-center justify-between gap-2.5">
                                        <div class="flex items-center gap-2.5 min-w-0">
                                            ${renderProductIcon(entry.food, { size: "sm" })}
                                            <div class="min-w-0">
                                                <p class="text-sm font-bold truncate">${escapeHtml(entry.mealType || "Meal")}: ${escapeHtml(entry.food)}</p>
                                                <div class="flex flex-wrap items-center gap-1.5 text-[11px] muted-text mt-0.5">
                                                    <span class="font-semibold">${cals} kcal</span>
                                                    ${tags.map((t) => `<span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full ${t.cls}">${escapeHtml(t.label)}</span>`).join("")}
                                                    ${entry.notes ? `<span>• ${escapeHtml(entry.notes)}</span>` : ""}
                                                </div>
                                            </div>
                                        </div>
                                        ${canEdit ? `
                                            <div class="flex items-center gap-1 flex-shrink-0">
                                                <button type="button" data-edit-diary-idx="${entry._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit food entry">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                <button type="button" data-del-diary-idx="${entry._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete food entry">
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
            </div>

            <!-- RIGHT: MEDICATIONS & DOSES -->
            <aside class="xl:col-span-5 space-y-5">
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderProductIcon("medicine", { size: "sm" })}
                            <span>Medications &amp; Doses</span>
                        </h2>
                        <button type="button" id="health-manage-meds-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Manage in People</button>
                    </div>
                    ${!trackerFlags.meds && meds.length === 0 ? `
                        <p class="text-xs muted-text">Medication tracking is unchecked in ${escapeHtml(profile?.name || "this profile")}'s Enabled Trackers. Enable it anytime in People → Edit Profile.</p>
                    ` : meds.length === 0 ? `
                        <p class="text-xs muted-text">No scheduled medications on ${escapeHtml(profile?.name || "this profile")}. Add vitamins or prescriptions in People → Edit Profile.</p>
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

                    <div class="pt-3 border-t app-border space-y-2">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Recent Dose Timestamps (${medCompletions.length})</p>
                        ${medCompletions.length === 0 ? `
                            <p class="text-xs muted-text">Completed medication timestamps appear here automatically.</p>
                        ` : `
                            <div class="space-y-1.5 max-h-64 overflow-y-auto custom-scroll pr-1">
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

// ============================================================================
// TAB 3: COMBINED ACTIVITY, WEIGHT, BIOMETRICS, SYNCED CARE VISITS & WELLNESS GOALS
// ============================================================================

function renderActivityWeightGoalsTab(profile, logData, dayKey, activityStats, weightSummary, canEdit) {
    const actInfo = MOVEMENT_ACTIVITIES[selectedMoveActivity] || MOVEMENT_ACTIVITIES.walking;
    const estCals = Math.round(actInfo.calPerMin * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60));

    const weeklyGoal = 150;
    const weeklyPct = Math.min(100, Math.round((activityStats.weeklyIntensityMins / weeklyGoal) * 100));
    const ringR = 46;
    const ringCirc = 2 * Math.PI * ringR;
    const ringOffset = ringCirc - (weeklyPct / 100) * ringCirc;

    const recentActivities = activityStats.logs.slice().reverse();
    const v = activityStats.todayVitals || {};

    // Auto-synced Appointments & Medical Reminders (Respects All Household vs Focused Person)
    const careVisits = getAutoSyncedCareVisits();
    const visibleVisits = careVisitFilter === "upcoming"
        ? careVisits.upcoming
        : careVisitFilter === "wrapups"
            ? careVisits.wrapUps
            : careVisits.all;

    const wellnessGoals = getProfileWellnessGoals(profile);
    const goalsDoneCount = wellnessGoals.filter((g) => (Number(g.progress) || 0) >= 100).length;
    const maxDayMins = Math.max(45, ...DAYS_ORDER.map((dk) => activityStats.byDayMins[dk] || 0));

    return `
        <div class="space-y-6">

            <!-- ROW 1: LIVE ACTIVITY TIMER + PLAYFUL ANIMATED WEEKLY INTENSITY DASHBOARD -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                <!-- Live Activity & Movement Timer -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                            <span>Activity &amp; Movement Timer</span>
                        </h2>
                        <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">${DAY_LABELS[dayKey]}</span>
                    </div>

                    <div class="subtle-card p-5 text-center" style="background: linear-gradient(135deg, rgba(16,185,129,0.10), rgba(56,189,248,0.10));">
                        <p id="move-timer-display" class="font-mono text-4xl font-extrabold tracking-tight">${fmtHHMMSS(moveElapsedSec)}</p>
                        <p id="move-cal-display" class="text-sm font-bold text-amber-500 mt-1">~${estCals} kcal estimated burn</p>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Activity Type</label>
                            <select id="move-activity-select" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                                ${Object.entries(MOVEMENT_ACTIVITIES).map(([k, a]) => `
                                    <option value="${k}" ${selectedMoveActivity === k ? "selected" : ""}>${a.icon} ${escapeHtml(a.label)}</option>
                                `).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Intensity (<span id="move-int-val">${selectedMoveIntensity}</span>/5${selectedMoveIntensity >= 4 ? " • 2×" : ""})</label>
                            <input type="range" id="move-intensity-slider" min="1" max="5" value="${selectedMoveIntensity}" class="w-full accent-emerald-500 mt-2">
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2">
                        <button type="button" id="move-start-btn" class="btn-primary flex-1 py-2.5 rounded-full text-xs">${moveRunning ? "⏸ Pause" : (moveElapsedSec > 0 ? "▶ Resume" : "▶ Start Timer")}</button>
                        <button type="button" id="move-stop-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold" ${moveElapsedSec > 0 ? "" : "disabled"}>✓ Stop &amp; Log</button>
                    </div>

                    ${canEdit ? `
                        <form id="move-manual-form" class="grid grid-cols-12 gap-2 pt-2 border-t app-border">
                            <input type="number" name="mins" min="1" max="360" required class="app-input col-span-5 px-3 py-2 rounded-full text-xs" placeholder="Mins (e.g. 30)">
                            <input type="number" name="steps" min="0" max="100000" class="app-input col-span-4 px-3 py-2 rounded-full text-xs" placeholder="Steps (opt)">
                            <button type="submit" class="btn-secondary col-span-3 rounded-full text-xs font-bold">Log</button>
                        </form>
                    ` : ""}
                </section>

                <!-- PLAYFUL, ANIMATED WEEKLY INTENSITY & ACTIVITY DASHBOARD -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            ${renderKawaiiIcon("goals", { size: "md" })}
                            <div>
                                <h2 class="font-display font-bold text-lg">Weekly Intensity &amp; Activity Log</h2>
                                <p class="text-xs muted-text">Vigorous sessions (4–5 intensity) count 2× toward your weekly 150-min spark goal.</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5">
                            <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                                ✨ ${activityStats.activeDaysCount}/7 Active Days
                            </span>
                            <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full app-pill">
                                🔥 ${activityStats.weeklyBurn} kcal
                            </span>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                        <!-- Animated SVG Dual-Glow Intensity Ring -->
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
                                    <span class="font-display text-2xl font-extrabold leading-none">${activityStats.weeklyIntensityMins}m</span>
                                    <span class="text-[10px] font-bold muted-text mt-1">of 150m (${weeklyPct}%)</span>
                                </div>
                            </div>
                            <div class="flex items-center justify-center gap-2 text-[10px] font-extrabold">
                                ${[
                                    { m: 50,  label: "50m" },
                                    { m: 100, label: "100m" },
                                    { m: 150, label: "150m 🏆" }
                                ].map((ms) => {
                                    const hit = activityStats.weeklyIntensityMins >= ms.m;
                                    return `<span class="px-2 py-0.5 rounded-full ${hit ? "bg-amber-400/25 text-amber-600 dark:text-amber-300" : "subtle-card muted-text opacity-65"}">${hit ? "★ " : ""}${ms.label}</span>`;
                                }).join("")}
                            </div>
                        </div>

                        <!-- Glossy Animated Mon-Sun Activity Bars -->
                        <div class="sm:col-span-7 subtle-card p-4 space-y-2.5">
                            <div class="flex items-center justify-between text-[11px] font-bold">
                                <span class="muted-text">Daily Movement Minutes</span>
                                <span class="text-emerald-500 font-extrabold">${activityStats.weeklyMins} min total</span>
                            </div>
                            <div class="flex items-end justify-between gap-2 h-28 pt-2">
                                ${DAYS_ORDER.map((dk, barIdx) => {
                                    const mins = activityStats.byDayMins[dk] || 0;
                                    const burn = activityStats.byDayBurn[dk] || 0;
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
                                            title="${DAY_LABELS[dk]}: ${mins} min (${burn} kcal)"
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

                    <!-- Logged Workouts Feed -->
                    <div class="space-y-2">
                        <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Workouts This Week (${recentActivities.length})</p>
                        ${recentActivities.length === 0 ? `
                            <div class="subtle-card p-5 text-center space-y-1.5">
                                <div class="flex justify-center">${renderKawaiiIcon("sparkles", { size: "md" })}</div>
                                <p class="text-xs font-bold">Ready for your first movement spark this week!</p>
                                <p class="text-[11px] muted-text">Tap Start Timer or log a quick walk, stretch, or workout on the left.</p>
                            </div>
                        ` : `
                            <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-1">
                                ${recentActivities.map((act) => {
                                    const meta = MOVEMENT_ACTIVITIES[act.activityKey] || { icon: "🏃", label: act.label || "Activity" };
                                    const lvl = Math.min(5, Math.max(1, Number(act.intensity) || 3));
                                    return `
                                        <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                            <div class="min-w-0">
                                                <p class="font-bold text-sm truncate">
                                                    ${meta.icon} ${escapeHtml(act.label || meta.label)}
                                                    <span class="text-[10.5px] font-bold px-2 py-0.2 rounded-full app-pill ml-1">${DAY_LABELS[act.dayKey] || act.dayKey}</span>
                                                </p>
                                                <div class="flex flex-wrap items-center gap-2 text-[11px] muted-text mt-0.5">
                                                    <span class="font-semibold">${act.durationMins} min</span>
                                                    <span>• 🔥 ${act.caloriesBurned} kcal</span>
                                                    <span>• ${"⚡".repeat(lvl)}</span>
                                                    ${act.steps ? `<span>• 👟 ${Number(act.steps).toLocaleString()}</span>` : ""}
                                                </div>
                                            </div>
                                            ${canEdit ? `
                                                <div class="flex items-center gap-1 flex-shrink-0">
                                                    <button type="button" data-edit-act-idx="${act._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit workout">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                    <button type="button" data-del-act-idx="${act._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete workout">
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

            <!-- ROW 2: WEIGHT TREND CHART + VITALS & BIOMETRICS -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                <!-- Weight Tracking + Smooth Chart.js Trend Line -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">Weight Tracking &amp; Trend</h2>
                                <p class="text-xs muted-text">
                                    ${weightSummary.latest
                                        ? `Current: <strong>${escapeHtml(weightSummary.latest.value)} ${escapeHtml(weightSummary.latest.unit || "lbs")}</strong>${weightSummary.targetWeight?.value ? ` • Target: <strong>${escapeHtml(weightSummary.targetWeight.value)} ${escapeHtml(weightSummary.targetWeight.unit || "lbs")}</strong>` : ""}`
                                        : "Track growth or wellness weight trends over time."
                                    }
                                </p>
                            </div>
                        </div>
                        <div class="flex gap-1.5">
                            ${canEdit && profile ? `<button type="button" id="set-target-weight-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Goal Weight</button>` : ""}
                            ${canEdit && profile ? `<button type="button" id="add-weight-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Log Weight</button>` : ""}
                        </div>
                    </div>

                    ${weightSummary.sortedAsc.length >= 2 ? `
                        <div class="h-48 relative subtle-card p-3">
                            <canvas id="health-weight-chart"></canvas>
                        </div>
                    ` : ""}

                    ${weightSummary.sortedDesc.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">No weight entries logged yet. Log 2+ entries to unlock the live trend line chart!</div>
                    ` : `
                        <div class="space-y-2 max-h-52 overflow-y-auto custom-scroll pr-1">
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

                <!-- Daily Biometrics & Vitals -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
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

                    <p class="text-[11px] muted-text">Keep daily heart rate, blood pressure, temperature, and step counts neatly tracked alongside your workouts and weight trend.</p>
                </section>
            </div>

            <!-- ROW 3: WELLNESS GOALS STUDIO + AUTO-SYNCED CARE VISITS & WRAP-UPS -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                <!-- 1. WELLNESS GOALS STUDIO -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            ${renderKawaiiIcon("sparkles", { size: "md" })}
                            <div>
                                <div class="flex items-center gap-2 flex-wrap">
                                    <h2 class="font-display font-bold text-lg">Wellness Goals</h2>
                                    ${wellnessGoals.length > 0 ? `<span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">🏆 ${goalsDoneCount}/${wellnessGoals.length} Achieved</span>` : ""}
                                </div>
                                <p class="text-xs muted-text">Celebrate small daily wins with interactive progress rings and one-tap milestones.</p>
                            </div>
                        </div>
                        ${canEdit && profile ? `<button type="button" id="add-wellness-goal-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ New Goal</button>` : ""}
                    </div>

                    ${wellnessGoals.length === 0 ? `
                        <div class="subtle-card p-5 space-y-3.5">
                            <div class="text-center space-y-1">
                                <div class="flex justify-center">${renderKawaiiIcon("goals", { size: "lg" })}</div>
                                <p class="font-display font-bold text-sm">Pick a Cute Starter Goal or Create Your Own</p>
                                <p class="text-xs muted-text">Tap any inspiration chip below to add it instantly:</p>
                            </div>
                            ${canEdit && profile ? `
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    ${WELLNESS_GOAL_TEMPLATES.map((tpl, tIdx) => {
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
                </section>

                <!-- 2. AUTO-SYNCED CARE VISITS & POST-VISIT WRAP-UPS (ALL HOUSEHOLD + REMINDERS) -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-3.5">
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
                        <div class="space-y-2.5 max-h-[520px] overflow-y-auto custom-scroll pr-1">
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

// ============================================================================
// ACTIVITY LOGGING & WELLNESS GOALS PERSISTENCE HELPERS
// ============================================================================

async function logActivitySession(profile, logData, dayKey, { activityKey, durationMins, intensity = 3, steps = 0, notes = "" }) {
    const mins = Math.max(1, Number(durationMins) || 0);
    const act = MOVEMENT_ACTIVITIES[activityKey] || MOVEMENT_ACTIVITIES.walking;
    const caloriesBurned = Math.round(act.calPerMin * (INTENSITY_MULTIPLIERS[intensity] || 1) * mins);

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

// ============================================================================
// MODALS (WELLNESS GOALS, ACTIVITY EDIT, VITALS, TARGET WEIGHT, MEALS, DIARY)
// ============================================================================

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

function openEditActivityModal(profile, logData, editIdx) {
    const logs = [...(logData.activityLogs || [])];
    const cur = logs[editIdx];
    if (!cur) return;

    openModal("Edit Activity Session", `
        <form id="edit-act-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-3">
                <select name="activityKey" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${Object.entries(MOVEMENT_ACTIVITIES).map(([k, a]) => `<option value="${k}" ${cur.activityKey === k ? "selected" : ""}>${a.icon} ${escapeHtml(a.label)}</option>`).join("")}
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
                const act = MOVEMENT_ACTIVITIES[activityKey] || MOVEMENT_ACTIVITIES.walking;

                logs[editIdx] = {
                    ...cur,
                    activityKey,
                    dayKey,
                    label: act.label,
                    durationMins,
                    intensity,
                    caloriesBurned: Math.round(act.calPerMin * (INTENSITY_MULTIPLIERS[intensity] || 1) * durationMins),
                    steps: Math.max(0, Number(fd.get("steps")) || 0)
                };

                const nextCalm = { ...(logData.calmSummary || {}) };
                DAYS_ORDER.forEach((dk) => {
                    const tot = logs.filter((l) => l.dayKey === dk).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
                    nextCalm[dk] = { ...(nextCalm[dk] || {}), movementMinutes: tot };
                });

                await saveHealthLogPatch(profile, { activityLogs: logs, calmSummary: nextCalm });
                closeModal();
                showToast("Workout updated!", "success");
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

function openQuickPlannedMealModal(weekId, dayKey, slotKey) {
    const plan = state.mealPlans[weekId] || {};
    const customNutrients = plan.customNutrients || {};
    const slotMeta = MEAL_SLOTS_INFO.find((s) => s.key === slotKey) || MEAL_SLOTS_INFO[0];
    const currentVal = plan[slotKey]?.[dayKey] || "";
    const curInfo = currentVal
        ? resolveMealNutrition(currentVal, { customNutrients, recipes: state.recipes, slot: slotMeta.catalogCat })
        : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };

    const slotIdeas = MEAL_CATALOG.filter((m) => m.category === slotMeta.catalogCat);

    openModal(`${slotMeta.label} (${DAY_LABELS[dayKey]}) — Synced with Meal Planner`, `
        <form id="health-quick-meal-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Meal Name</label>
                <input name="mealName" id="hqm-input" value="${escapeHtml(currentVal)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Type any meal or tap a suggestion below...">
            </div>
            <div class="subtle-card p-3 flex items-center justify-between text-xs">
                <span class="muted-text font-semibold">Auto-Calculated Energy:</span>
                <span id="hqm-kcal" class="font-display font-extrabold">${curInfo.calories || 0} kcal</span>
            </div>
            <div class="max-h-48 overflow-y-auto custom-scroll space-y-1.5 pr-1">
                ${slotIdeas.map((m) => `
                    <button type="button" data-hqm-pick="${escapeHtml(m.name)}" class="subtle-card w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold hover:bg-white/25">
                        <span class="flex items-center gap-2 min-w-0">
                            ${renderProductIcon(m.name, { size: "xs" })}
                            <span class="truncate">${escapeHtml(m.name)}</span>
                        </span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${m.calories} kcal</span>
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2 pt-1">
                ${currentVal ? `<button type="button" id="hqm-clear" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Clear</button>` : ""}
                <button type="button" id="hqm-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Meal</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const inp = bodyEl.querySelector("#hqm-input");
            const kcalEl = bodyEl.querySelector("#hqm-kcal");

            const syncCal = () => {
                const v = (inp?.value || "").trim();
                const info = v
                    ? resolveMealNutrition(v, { customNutrients, recipes: state.recipes, slot: slotMeta.catalogCat })
                    : { calories: 0 };
                if (kcalEl) kcalEl.textContent = `${info.calories || 0} kcal`;
            };

            inp?.addEventListener("input", syncCal);
            bodyEl.querySelectorAll("[data-hqm-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    if (inp) inp.value = btn.dataset.hqmPick || "";
                    syncCal();
                });
            });

            bodyEl.querySelector("#hqm-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#hqm-clear")?.addEventListener("click", async () => {
                if (!state.householdId) return;
                const nextSlotMap = { ...(plan[slotKey] || {}), [dayKey]: "" };
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                    weekId,
                    [slotKey]: nextSlotMap,
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                closeModal();
                showToast("Meal cleared from plan", "info");
            });

            bodyEl.querySelector("#health-quick-meal-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const val = (inp?.value || "").trim();
                const nextSlotMap = { ...(plan[slotKey] || {}), [dayKey]: val };
                const payload = {
                    weekId,
                    [slotKey]: nextSlotMap,
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                };
                if (val) {
                    const info = resolveMealNutrition(val, { customNutrients, recipes: state.recipes, slot: slotMeta.catalogCat });
                    payload.customNutrients = {
                        ...customNutrients,
                        [val]: { calories: info.calories, ...info.nutrients }
                    };
                }
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), payload, { merge: true });
                closeModal();
                showToast(val ? `Saved "${val}" to Meal Planner & Nutrition!` : "Meal cleared", "success");
            });
        }
    });
}

function openSleepScheduleModal(profile, logData) {
    const sleepMap = logData.sleep || {};
    const pairs = [
        { key: "sunday", label: "Sun → Mon" },
        { key: "monday", label: "Mon → Tue" },
        { key: "tuesday", label: "Tue → Wed" },
        { key: "wednesday", label: "Wed → Thu" },
        { key: "thursday", label: "Thu → Fri" },
        { key: "friday", label: "Fri → Sat" },
        { key: "saturday", label: "Sat → Sun" }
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
                pairs.forEach((p) => {
                    nextSleep[p.key] = {
                        sleep: fd.get(`sleep_${p.key}`) || "",
                        wake: fd.get(`wake_${p.key}`) || ""
                    };
                });
                await saveHealthLogPatch(profile, { sleep: nextSleep });
                closeModal();
                showToast("Sleep schedule saved!", "success");
            });
        }
    });
}

function openEditDayLogModal(profile, logData, dayKey) {
    const cur = (logData.weeklyLog || {})[dayKey] || { mood: "🙂", energy: 3, waterIntake: 0 };
    let mood = cur.mood || "🙂";
    let energy = Number(cur.energy) || 3;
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
                <p class="text-xs font-bold muted-text mb-2">Water Intake (glasses)</p>
                <input type="number" id="ed-water-inp" min="0" max="24" value="${water}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm font-bold text-center">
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
            bodyEl.querySelector("#ed-cancel-day-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#ed-save-day-btn")?.addEventListener("click", async () => {
                water = Math.max(0, parseInt(bodyEl.querySelector("#ed-water-inp")?.value, 10) || 0);
                const nextWeekly = { ...(logData.weeklyLog || {}), [dayKey]: { mood, energy, waterIntake: water } };
                await saveHealthLogPatch(profile, { weeklyLog: nextWeekly });
                closeModal();
                showToast(`Updated ${DAY_LABELS[dayKey]} wellness log!`, "success");
            });
        }
    });
}

function openNutritionHistoryModal(profile, weekId, logData) {
    const rowsHtml = DAYS_ORDER.map((dk) => {
        const { totals, statusMap } = computeNutritionForDay(profile, weekId, dk, logData, nutritionCountMode);
        return `
            <div class="subtle-card p-3 space-y-1.5">
                <div class="flex justify-between text-xs font-bold">
                    <span>${DAY_LABELS[dk]}</span>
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
            <input name="name" required value="${escapeHtml(cur.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Multivitamin, Iron, Vitamin D, Calcium, Omega-3">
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

function openFoodDiaryModal(profile, dayKey, logData, editOrigIdx = null) {
    const allDiary = [...(logData.foodDiary || [])];
    const isEdit = editOrigIdx !== null && allDiary[editOrigIdx];
    const cur = isEdit ? allDiary[editOrigIdx] : { mealType: "Snack", food: "", calories: "", notes: "", nutrients: null };
    const initEst = cur.food
        ? {
            calories: Number(cur.calories) || estimateMealNutrition(cur.food, cur.mealType).calories,
            nutrients: cur.nutrients || estimateMealNutrition(cur.food, cur.mealType).nutrients
        }
        : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };

    let manualTouched = Boolean(isEdit && cur.nutrients);

    openModal(isEdit ? "Edit Food Diary Entry" : `Log Food / Snack (${DAY_LABELS[dayKey]})`, `
        <form id="diary-add-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
                <select name="mealType" id="diary-mealtype-sel" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${["Breakfast", "Lunch", "Dinner", "Snack"].map((mt) => `<option value="${mt}" ${cur.mealType === mt ? "selected" : ""}>${mt}</option>`).join("")}
                </select>
                <input type="number" name="calories" id="diary-cal-inp" min="0" value="${escapeHtml(String(initEst.calories || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs font-bold" placeholder="Auto kcal">
            </div>
            <input name="food" id="diary-food-inp" required value="${escapeHtml(cur.food || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="What did you eat? (e.g., Grilled chicken wrap & apple)">

            <div class="subtle-card p-3 space-y-2">
                <div class="flex items-center justify-between text-[11px] font-bold">
                    <span class="muted-text uppercase tracking-wider">Auto-Estimated Nutrients</span>
                    <span id="diary-kcal-pill" class="px-2 py-0.5 rounded-full app-pill">${initEst.calories || 0} kcal</span>
                </div>
                <div id="diary-nut-pills" class="flex flex-wrap gap-1.5 text-[10.5px]"></div>
                <details class="pt-1 border-t app-border">
                    <summary class="text-[11px] font-semibold muted-text cursor-pointer">Fine-Tune 6 Nutrients (Optional) ▾</summary>
                    <div class="grid grid-cols-3 gap-2 pt-2 text-xs">
                        ${NUTRIENT_KEYS.map((k) => `
                            <div>
                                <label class="block text-[10px] font-bold capitalize muted-text mb-0.5">${k} (0–5)</label>
                                <input type="number" name="nut_${k}" id="diary-nut-${k}" min="0" max="5" value="${Number(initEst.nutrients?.[k]) || 0}" class="app-input w-full px-2 py-1 rounded-xl text-xs text-center font-bold">
                            </div>
                        `).join("")}
                    </div>
                </details>
            </div>

            <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Notes (e.g., felt energized, homemade)">
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="diary-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Entry"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const foodInp = bodyEl.querySelector("#diary-food-inp");
            const typeSel = bodyEl.querySelector("#diary-mealtype-sel");
            const calInp = bodyEl.querySelector("#diary-cal-inp");
            const kcalPill = bodyEl.querySelector("#diary-kcal-pill");
            const pillsEl = bodyEl.querySelector("#diary-nut-pills");

            const syncPills = () => {
                if (kcalPill) kcalPill.textContent = `${Number(calInp?.value) || 0} kcal`;
                if (!pillsEl) return;
                pillsEl.innerHTML = NUTRIENT_KEYS.map((k) => {
                    const v = Number(bodyEl.querySelector(`#diary-nut-${k}`)?.value) || 0;
                    const cls = v >= 3 ? "freshness-pill freshness-fresh" : v >= 1 ? "bought-pill" : "bought-pill opacity-55";
                    return `<span class="${cls} capitalize">${k}: ${v}</span>`;
                }).join("");
            };

            const autoEstimate = () => {
                if (manualTouched) return;
                const est = estimateMealNutrition(foodInp?.value || "", typeSel?.value || "snack");
                if (calInp) calInp.value = est.calories ? String(est.calories) : "";
                NUTRIENT_KEYS.forEach((k) => {
                    const el = bodyEl.querySelector(`#diary-nut-${k}`);
                    if (el) el.value = String(Number(est.nutrients?.[k]) || 0);
                });
                syncPills();
            };

            syncPills();
            foodInp?.addEventListener("input", autoEstimate);
            typeSel?.addEventListener("change", autoEstimate);
            calInp?.addEventListener("input", () => { manualTouched = true; syncPills(); });
            NUTRIENT_KEYS.forEach((k) => {
                bodyEl.querySelector(`#diary-nut-${k}`)?.addEventListener("input", () => {
                    manualTouched = true;
                    syncPills();
                });
            });

            bodyEl.querySelector("#diary-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#diary-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const food = String(fd.get("food") || "").trim();
                const mealType = String(fd.get("mealType") || "Snack");
                const fallback = estimateMealNutrition(food, mealType);
                const nutrients = {};
                NUTRIENT_KEYS.forEach((k) => {
                    nutrients[k] = Math.max(0, Math.min(5, Number(fd.get(`nut_${k}`)) || 0));
                });

                const payload = {
                    id: isEdit ? (cur.id || `fd_${Date.now()}`) : `fd_${Date.now()}`,
                    dayKey: isEdit ? (cur.dayKey || dayKey) : dayKey,
                    mealType,
                    food,
                    calories: Number(fd.get("calories")) || fallback.calories,
                    nutrients,
                    notes: String(fd.get("notes") || "").trim(),
                    loggedAt: isEdit ? (cur.loggedAt || new Date().toISOString()) : new Date().toISOString()
                };
                if (isEdit) allDiary[editOrigIdx] = payload;
                else allDiary.push(payload);

                await saveHealthLogPatch(profile, { foodDiary: allDiary });
                closeModal();
                showToast(isEdit ? "Food Diary updated!" : "Added to Food Diary & updated nutrition!", "success");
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

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindHealthEvents(container, navigate, profile, weekId, dayKey, logData, targets, canEdit) {
    container.querySelector("#health-private-toggle")?.addEventListener("change", (e) => {
        privateLogMode = e.target.checked;
        showToast(privateLogMode ? "New logs will save to your Private Vault" : "Logs shared with household care team", "info");
    });

    container.querySelector("#health-prev-week")?.addEventListener("click", () => {
        healthWeekDate = new Date(healthWeekDate.getTime() - 7 * 86400000);
        selectedDayOverride = null;
        renderHealth(container, navigate);
    });
    container.querySelector("#health-next-week")?.addEventListener("click", () => {
        healthWeekDate = new Date(healthWeekDate.getTime() + 7 * 86400000);
        selectedDayOverride = null;
        renderHealth(container, navigate);
    });

    container.querySelector("#health-goto-people-preg")?.addEventListener("click", () => navigate("people"));
    container.querySelector("#health-manage-meds-btn")?.addEventListener("click", () => navigate("people"));
    container.querySelector("#health-open-meal-planner-btn")?.addEventListener("click", () => navigate("meals"));
    container.querySelector("#health-open-calendar-btn")?.addEventListener("click", () => navigate("calendar"));

    container.querySelector("#health-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllTrackerTabs = !showAllTrackerTabs;
        renderHealth(container, navigate);
    });

    container.querySelectorAll("[data-snapshot-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.snapshotJump;
            if (target && target !== activeHealthTab) {
                activeHealthTab = target;
                renderHealth(container, navigate);
            }
        });
    });

    container.querySelectorAll("[data-health-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeHealthTab = btn.dataset.healthTab;
            renderHealth(container, navigate);
        });
    });

    container.querySelectorAll("[data-health-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedDayOverride = btn.dataset.healthDay;
            renderHealth(container, navigate);
        });
    });

    // --- Tab 1 Events (Daily Vitals) ---
    const updateDayField = async (patch) => {
        const weekly = { ...(logData.weeklyLog || {}) };
        weekly[dayKey] = { ...(weekly[dayKey] || {}), ...patch };
        await saveHealthLogPatch(profile, { weeklyLog: weekly });
    };

    container.querySelector("#edit-today-wellness-btn")?.addEventListener("click", () => {
        if (canEdit) openEditDayLogModal(profile, logData, dayKey);
    });

    container.querySelector("#water-plus-btn")?.addEventListener("click", async () => {
        const cur = Number((logData.weeklyLog || {})[dayKey]?.waterIntake) || 0;
        const cap = Math.max(targets.waterGoal || 8, 16);
        if (cur < cap) await updateDayField({ waterIntake: cur + 1 });
    });

    container.querySelector("#water-minus-btn")?.addEventListener("click", async () => {
        const cur = Number((logData.weeklyLog || {})[dayKey]?.waterIntake) || 0;
        if (cur > 0) await updateDayField({ waterIntake: cur - 1 });
    });

    container.querySelectorAll("[data-set-mood]").forEach((btn) => {
        btn.addEventListener("click", () => updateDayField({ mood: btn.dataset.setMood }));
    });

    container.querySelectorAll("[data-set-energy]").forEach((btn) => {
        btn.addEventListener("click", () => updateDayField({ energy: Number(btn.dataset.setEnergy) }));
    });

    container.querySelector("#open-sleep-modal-card")?.addEventListener("click", () => {
        if (canEdit) openSleepScheduleModal(profile, logData);
    });

    // --- Tab 2 Events (Nutrition, Planned Meals, Diary & Meds) ---
    container.querySelectorAll("[data-nutr-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            nutritionCountMode = btn.dataset.nutrMode === "eaten" ? "eaten" : "planned";
            renderHealth(container, navigate);
        });
    });

    container.querySelectorAll(".health-meal-eaten-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const slotKey = cb.dataset.slotKey;
            const prevCheckins = logData.mealCheckins || {};
            const dayMap = { ...(prevCheckins[dayKey] || {}), [slotKey]: cb.checked };
            await saveHealthLogPatch(profile, {
                mealCheckins: { ...prevCheckins, [dayKey]: dayMap }
            });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    container.querySelectorAll("[data-quick-edit-slot]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openQuickPlannedMealModal(weekId, dayKey, btn.dataset.quickEditSlot);
        });
    });

    container.querySelector("#open-nutrition-history-btn")?.addEventListener("click", () => openNutritionHistoryModal(profile, weekId, logData));
    container.querySelector("#log-supplement-btn")?.addEventListener("click", () => openSupplementModal(profile, dayKey, logData, null));
    container.querySelector("#add-food-diary-btn")?.addEventListener("click", () => openFoodDiaryModal(profile, dayKey, logData, null));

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
        });
    });

    container.querySelectorAll("[data-edit-diary-idx]").forEach((btn) => {
        btn.addEventListener("click", () => openFoodDiaryModal(profile, dayKey, logData, Number(btn.dataset.editDiaryIdx)));
    });

    container.querySelectorAll("[data-del-diary-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.delDiaryIdx);
            const allDiary = [...(logData.foodDiary || [])];
            const target = allDiary[idx];
            const ok = await confirmDeleteModal({
                title: "Delete food entry?",
                itemName: target?.food || "Food entry"
            });
            if (!ok) return;
            allDiary.splice(idx, 1);
            await saveHealthLogPatch(profile, { foodDiary: allDiary });
            showToast("Food entry deleted.", "info");
        });
    });

    container.querySelectorAll("[data-health-take-med]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const idx = Number(btn.dataset.healthTakeMed);
            const med = profile?.medications?.[idx];
            if (!med) return;
            await recordMedicationCompletion(med.name, profile.id, med.dosage || "");
            await evaluateCustomRules("medication_taken", { title: med.name, profileId: profile.id }, showToast);
            const rect = e.target.getBoundingClientRect();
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
        });
    });

    // --- Tab 3 Events (Activity, Weight, Biometrics, Synced Visits & Wellness Goals) ---
    const updateMoveDisplays = () => {
        const tEl = container.querySelector("#move-timer-display");
        const cEl = container.querySelector("#move-cal-display");
        const act = MOVEMENT_ACTIVITIES[selectedMoveActivity] || MOVEMENT_ACTIVITIES.walking;
        const cals = Math.round(act.calPerMin * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60));
        if (tEl) tEl.textContent = fmtHHMMSS(moveElapsedSec);
        if (cEl) cEl.textContent = `~${cals} kcal estimated burn`;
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
        const res = await logActivitySession(profile, logData, dayKey, {
            activityKey: selectedMoveActivity,
            durationMins: mins,
            intensity: selectedMoveIntensity
        });
        const rect = e.target.getBoundingClientRect();
        createSparkleAnimation(rect.left + 15, rect.top + 10);
        showToast(`Logged ${res.mins}m ${res.label} (−${res.caloriesBurned} kcal)!`, "success");
    });

    container.querySelector("#move-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const mins = parseInt(fd.get("mins"), 10);
        const steps = parseInt(fd.get("steps"), 10) || 0;
        if (!mins || mins <= 0) return;
        const res = await logActivitySession(profile, logData, dayKey, {
            activityKey: selectedMoveActivity,
            durationMins: mins,
            intensity: selectedMoveIntensity,
            steps
        });
        e.target.reset();
        showToast(`Logged ${res.mins}m ${res.label} (−${res.caloriesBurned} kcal)!`, "success");
    });

    container.querySelectorAll("[data-edit-act-idx]").forEach((btn) => {
        btn.addEventListener("click", () => openEditActivityModal(profile, logData, Number(btn.dataset.editActIdx)));
    });

    container.querySelectorAll("[data-del-act-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.delActIdx);
            const logs = [...(logData.activityLogs || [])];
            const target = logs[idx];
            const ok = await confirmDeleteModal({
                title: "Delete workout?",
                itemName: target ? `${target.label} (${target.durationMins} min)` : "Workout"
            });
            if (!ok) return;
            logs.splice(idx, 1);
            const nextCalm = { ...(logData.calmSummary || {}) };
            DAYS_ORDER.forEach((dk) => {
                const tot = logs.filter((l) => l.dayKey === dk).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
                nextCalm[dk] = { ...(nextCalm[dk] || {}), movementMinutes: tot };
            });
            await saveHealthLogPatch(profile, { activityLogs: logs, calmSummary: nextCalm });
            showToast("Workout removed.", "info");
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

    // Auto-Synced Care Visits & Post-Visit Wrap-Up Triggers
    container.querySelectorAll("[data-care-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            careVisitFilter = btn.dataset.careFilter || "all";
            renderHealth(container, navigate);
        });
    });

    container.querySelectorAll("[data-appt-wrapup-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const task = state.tasks.find((t) => t.id === btn.dataset.apptWrapupId);
            if (task) openAppointmentWrapUpModal(task);
        });
    });

    // Wellness Goals Events
    const allGoals = getProfileWellnessGoals(profile);

    container.querySelector("#add-wellness-goal-btn")?.addEventListener("click", () => openWellnessGoalModal(profile, null));

    container.querySelectorAll("[data-quick-goal-preset]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!profile || !state.householdId) return;
            const tpl = WELLNESS_GOAL_TEMPLATES[Number(btn.dataset.quickGoalPreset)];
            if (!tpl) return;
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
            const rect = e.currentTarget.getBoundingClientRect();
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
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 12, rect.top + 8);
                showToast(`Goal achieved: "${g.title}"! 🏆`, "success");
            } else if (mode === "step") {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 12, rect.top + 8);
            }
        });
    });
}