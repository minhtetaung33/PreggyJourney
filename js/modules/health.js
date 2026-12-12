// ============================================================================
// NestKnot — Health Hub (Garmin Connect Web × Cronometer Inspired • Zero-AI)
// Exports: renderHealth(container, navigate), cleanupHealthTimers()
// 1. Live Health Snapshot (Body Readiness • Energy Balance • Active Min • Weight)
// 2. Tab 1: Overview & Daily Vitals (Hydration, Mood, Energy, Sleep, Trends)
// 3. Tab 2: Nutrition, Diary & Meds (2-Way Meal Planner Sync + Energy Burn)
// 4. Tab 3: Activity, Weight & Records (Workout Timer, Weekly Intensity,
//           Weight Trend Chart, Biometrics/Vitals, Medical Visits & Goals)
// ============================================================================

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

// --- Module UI State ---
let activeHealthTab = "daily"; // 'daily' | 'nutrition' | 'activity'
let healthWeekDate = new Date();
let selectedDayOverride = null; // null = auto (today in current week, monday otherwise)
let nutritionCountMode = "planned"; // 'planned' | 'eaten'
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
// FIRESTORE HEALTH LOG, ACTIVITY METRICS & READINESS CALCULATORS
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

/**
 * Aggregates Garmin-style Active Minutes, Intensity Minutes, Calories Burned & Steps
 * from both structured `activityLogs` and legacy `calmSummary[dk].movementMinutes`.
 */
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

    // Intensity minutes (Garmin formula: vigorous intensity >= 4 counts 2x)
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
        weeklyIntensityMins,
        todaySteps,
        todayVitals: vitalsMap[dayKey] || {}
    };
}

/**
 * Deterministic Garmin-inspired Body Readiness Score (0–100)
 * Weighted from Sleep (30), Hydration (25), Energy (20), Mood (15), Active Minutes (10).
 */
function computeBodyReadiness({ sleepHrs, water, waterGoal, energy, moodScore, activeMins }) {
    const sleepPart = sleepHrs > 0 ? Math.min(30, Math.round((Math.min(sleepHrs, 8) / 8) * 30)) : 16;
    const waterPart = Math.min(25, Math.round((Math.min(water, waterGoal) / Math.max(1, waterGoal)) * 25));
    const energyPart = Math.round(((Math.min(5, Math.max(1, energy)) - 1) / 4) * 20);
    const moodPart = Math.round(((Math.min(5, Math.max(1, moodScore)) - 1) / 4) * 15);
    const activePart = Math.min(10, Math.round((Math.min(activeMins, 30) / 30) * 10));

    const score = Math.min(100, Math.max(15, sleepPart + waterPart + energyPart + moodPart + activePart));
    if (score >= 80) return { score, label: "Primed", color: "#10b981", badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" };
    if (score >= 55) return { score, label: "Balanced", color: "#38bdf8", badgeClass: "bg-sky-500/15 text-sky-600 dark:text-sky-300" };
    return { score, label: "Recharge", color: "#f59e0b", badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-300" };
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

    // Ensure activeHealthTab points to a valid enabled tab
    if (activeHealthTab === "calm" || activeHealthTab === "records") {
        activeHealthTab = "activity";
    }
    const tabOrder = ["daily", "nutrition", "activity"];
    if (!trackerFlags[activeHealthTab]) {
        activeHealthTab = tabOrder.find((t) => trackerFlags[t]) || "daily";
    }

    // Compute Snapshot Data (Garmin Connect × Cronometer)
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
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(16,185,129,0.14), rgba(56,189,248,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("health", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            Health Snapshot • Nutrition • Activity &amp; Biometrics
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
                        <p class="text-xs muted-text mt-1">
                            Garmin-style readiness &amp; activity combined with Cronometer-style nutrition &amp; biometrics. Informational only—not medical advice.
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

            <!-- 2. ALWAYS-VISIBLE GARMIN × CRONOMETER DAILY HEALTH SNAPSHOT -->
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
                            <span>Activity, Weight &amp; Records</span>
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
                        : renderActivityWeightRecordsTab(profile, logData, dayKey, activityStats, weightSummary, canEdit)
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
// ALWAYS-VISIBLE GARMIN × CRONOMETER SNAPSHOT STRIP (4 INTERACTIVE ORBS)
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
    const r = 21;
    const circ = 2 * Math.PI * r;
    const readyOffset = circ - (readiness.score / 100) * circ;

    const consumed = nutritionStats.totals.calories;
    const burned = activityStats.todayBurn;
    const netKcal = Math.max(0, consumed - burned);
    const calGoal = nutritionStats.targets.calories || 2000;
    const energyPct = Math.min(100, Math.round((consumed / Math.max(1, calGoal)) * 100));
    const energyOffset = circ - (energyPct / 100) * circ;

    const activeGoal = 30;
    const activePct = Math.min(100, Math.round((activityStats.todayMins / activeGoal) * 100));
    const activeOffset = circ - (activePct / 100) * circ;

    const latestW = weightSummary.latest;
    const deltaStr = weightSummary.delta !== null
        ? `${weightSummary.delta > 0 ? "+" : ""}${weightSummary.delta} ${latestW?.unit || "lbs"}`
        : "Log 2+ for trend";

    const v = activityStats.todayVitals || {};
    const vitalsMini = v.restingHr
        ? `RHR ${v.restingHr} bpm`
        : (v.bpSys && v.bpDia ? `BP ${v.bpSys}/${v.bpDia}` : deltaStr);

    return `
        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <!-- 1. Body Readiness (Garmin) -->
            <button type="button" data-snapshot-jump="daily" class="bento-metric-orb gaze-target p-4 text-left flex items-center gap-3.5 w-full">
                <div class="relative w-14 h-14 flex-shrink-0 flex items-center justify-center">
                    <svg class="w-14 h-14" viewBox="0 0 52 52">
                        <circle cx="26" cy="26" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"></circle>
                        <circle cx="26" cy="26" r="${r}" fill="none" stroke="${readiness.color}" stroke-width="5" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${circ}" stroke-dashoffset="${readyOffset}"></circle>
                    </svg>
                    <span class="absolute font-display text-xs font-extrabold">${readiness.score}</span>
                </div>
                <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-1">
                        <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text truncate">Body Readiness</p>
                        <span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full ${readiness.badgeClass}">${escapeHtml(readiness.label)}</span>
                    </div>
                    <p class="font-display text-lg font-extrabold leading-tight mt-0.5">${readiness.score} <span class="text-xs font-semibold muted-text">/ 100</span></p>
                    <p class="text-[11px] muted-text truncate mt-0.5">💧 ${water}/${waterGoal} • 😴 ${sleepHrs > 0 ? `${sleepHrs}h` : "--"}</p>
                </div>
            </button>

            <!-- 2. Energy Balance (Cronometer) -->
            <button type="button" data-snapshot-jump="nutrition" class="bento-metric-orb gaze-target p-4 text-left flex items-center gap-3.5 w-full">
                <div class="relative w-14 h-14 flex-shrink-0 flex items-center justify-center">
                    <svg class="w-14 h-14" viewBox="0 0 52 52">
                        <circle cx="26" cy="26" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"></circle>
                        <circle cx="26" cy="26" r="${r}" fill="none" stroke="#f59e0b" stroke-width="5" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${circ}" stroke-dashoffset="${energyOffset}"></circle>
                    </svg>
                    <span class="absolute flex items-center justify-center">${renderKawaiiIcon("meals", { size: "sm", animate: false })}</span>
                </div>
                <div class="min-w-0 flex-1">
                    <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text truncate">Energy Balance (${DAY_LABELS[dayKey]})</p>
                    <p class="font-display text-lg font-extrabold leading-tight mt-0.5">${consumed} <span class="text-xs font-semibold muted-text">/ ${calGoal}</span></p>
                    <p class="text-[11px] muted-text truncate mt-0.5">🔥 Burn ${burned} • Net ${netKcal} kcal</p>
                </div>
            </button>

            <!-- 3. Active & Intensity Minutes (Garmin) -->
            <button type="button" data-snapshot-jump="activity" class="bento-metric-orb gaze-target p-4 text-left flex items-center gap-3.5 w-full">
                <div class="relative w-14 h-14 flex-shrink-0 flex items-center justify-center">
                    <svg class="w-14 h-14" viewBox="0 0 52 52">
                        <circle cx="26" cy="26" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="5"></circle>
                        <circle cx="26" cy="26" r="${r}" fill="none" stroke="#10b981" stroke-width="5" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${circ}" stroke-dashoffset="${activeOffset}"></circle>
                    </svg>
                    <span class="absolute flex items-center justify-center">${renderKawaiiIcon("goals", { size: "sm", animate: false })}</span>
                </div>
                <div class="min-w-0 flex-1">
                    <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text truncate">Active Minutes</p>
                    <p class="font-display text-lg font-extrabold leading-tight mt-0.5">${activityStats.todayMins}m <span class="text-xs font-semibold muted-text">today</span></p>
                    <p class="text-[11px] muted-text truncate mt-0.5">Week: ${activityStats.weeklyIntensityMins}/150m${activityStats.todaySteps > 0 ? ` • ${activityStats.todaySteps.toLocaleString()} steps` : ""}</p>
                </div>
            </button>

            <!-- 4. Biometrics & Weight (Garmin × Cronometer) -->
            <button type="button" data-snapshot-jump="activity" class="bento-metric-orb gaze-target p-4 text-left flex items-center gap-3.5 w-full">
                <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                    ${renderKawaiiIcon("appointment", { size: "md", animate: false })}
                </div>
                <div class="min-w-0 flex-1">
                    <p class="text-[10.5px] font-bold uppercase tracking-wider muted-text truncate">Weight &amp; Vitals</p>
                    <p class="font-display text-lg font-extrabold leading-tight mt-0.5 truncate">
                        ${latestW ? `${escapeHtml(latestW.value)} ${escapeHtml(latestW.unit || "lbs")}` : "Log Weight"}
                    </p>
                    <p class="text-[11px] muted-text truncate mt-0.5">${escapeHtml(vitalsMini)}</p>
                </div>
            </button>
        </section>
    `;
}

// ============================================================================
// TAB 1: OVERVIEW & DAILY VITALS (HYDRATION, MOOD, SLEEP & WEEKLY TRENDS)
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
                            <circle cx="50" cy="50" r="${radius}" fill="none" stroke="#38bdf8" stroke-width="9" stroke-linecap="round" class="progress-ring-circle" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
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
    // Scale active minutes (e.g., 30 min = 3.0 on 0–12 right axis) so sleep & movement compare cleanly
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
// TAB 2: CRONOMETER-STYLE NUTRITION, PLANNED MEALS, FOOD DIARY & MEDS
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

            <!-- LEFT: CRONOMETER ENERGY & NUTRIENTS, PLANNED MEALS & FOOD DIARY -->
            <div class="xl:col-span-7 space-y-5">

                <!-- 1. CRONOMETER ENERGY SUMMARY & 6 NUTRIENT TARGETS -->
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

                    <!-- Count Mode Switch -->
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

                    <!-- Cronometer 3-Way Energy Summary (Consumed / Burned / Remaining) -->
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
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">${remainingKcal >= 0 ? "Remaining" : "Over Budget"}</p>
                                <p class="font-display text-lg sm:text-xl font-extrabold ${remainingKcal >= 0 ? "text-sky-500" : "text-rose-500"}">${Math.abs(remainingKcal)}</p>
                                <p class="text-[10px] muted-text">of ${netTarget} goal</p>
                            </div>
                        </div>
                        <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full transition-all duration-500" style="width:${calPct}%; background: var(--accent-gradient);"></div>
                        </div>
                    </div>

                    <!-- 6 Micronutrient & Macro Target Bars -->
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

                <!-- 2. PLANNED MEALS FOR THIS DAY (DIRECT 2-WAY LINK TO MEAL PLANNER) -->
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

                <!-- 3. EXTRA FOOD DIARY -->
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
// TAB 3: COMBINED ACTIVITY, WEIGHT, BIOMETRICS, VISITS & RECORDS (GARMIN × CRONOMETER)
// ============================================================================

function renderActivityWeightRecordsTab(profile, logData, dayKey, activityStats, weightSummary, canEdit) {
    const actInfo = MOVEMENT_ACTIVITIES[selectedMoveActivity] || MOVEMENT_ACTIVITIES.walking;
    const estCals = Math.round(actInfo.calPerMin * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60));

    // Weekly Garmin Intensity Ring (Target: 150 intensity mins/week)
    const weeklyGoal = 150;
    const weeklyPct = Math.min(100, Math.round((activityStats.weeklyIntensityMins / weeklyGoal) * 100));
    const deg = Math.round((weeklyPct / 100) * 360);

    const recentActivities = activityStats.logs.slice().reverse();
    const v = activityStats.todayVitals || {};

    const records = (profile?.healthRecords || [])
        .map((r, origIdx) => ({ ...r, _origIdx: origIdx }))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    const upcomingAppts = state.tasks
        .filter((t) => !t.completed && t.category === "Appointment" && (!profile || t.profileId === "all" || t.profileId === profile.id))
        .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

    return `
        <div class="space-y-6">

            <!-- ROW 1: GARMIN ACTIVITY & MOVEMENT STUDIO + WEEKLY INTENSITY & WORKOUT LOG -->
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

                    <div class="subtle-card p-5 text-center">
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

                <!-- Garmin Weekly Intensity Gauge + Workout Activity Feed -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">Weekly Intensity &amp; Activity Log</h2>
                                <p class="text-xs muted-text">Vigorous workouts (4–5 intensity) count 2× toward your 150-min weekly goal.</p>
                            </div>
                        </div>
                        <span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">🔥 ${activityStats.weeklyBurn} kcal / wk</span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                        <!-- Intensity Ring -->
                        <div class="sm:col-span-4 flex flex-col items-center">
                            <div class="w-28 h-28 rounded-full p-2 shadow-inner" style="background: conic-gradient(#10b981 ${deg}deg, var(--border-color) ${deg}deg);">
                                <div class="w-full h-full rounded-full flex flex-col items-center justify-center" style="background: var(--bg-surface-solid);">
                                    <span class="font-display text-xl font-extrabold">${activityStats.weeklyIntensityMins}m</span>
                                    <span class="text-[10px] muted-text">of 150m</span>
                                </div>
                            </div>
                        </div>

                        <!-- Mon-Sun Mini Active Bars -->
                        <div class="sm:col-span-8 subtle-card p-3.5 space-y-2">
                            <div class="flex items-end justify-between gap-2 h-20 pt-2">
                                ${DAYS_ORDER.map((dk) => {
                                    const mins = activityStats.byDayMins[dk] || 0;
                                    const barH = Math.max(8, Math.min(100, Math.round((mins / 60) * 100)));
                                    const isCur = dk === dayKey;
                                    return `
                                        <div class="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                                            <span class="text-[9px] font-bold muted-text">${mins > 0 ? `${mins}m` : ""}</span>
                                            <div class="w-full max-w-[26px] rounded-t-lg transition-all ${isCur ? "bg-emerald-500" : "bg-sky-400/70"}" style="height:${barH}%;"></div>
                                            <span class="text-[10px] font-bold ${isCur ? "text-emerald-500" : "muted-text"}">${DAY_LABELS[dk]}</span>
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        </div>
                    </div>

                    <!-- Logged Activities Feed -->
                    <div class="space-y-2">
                        <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Workouts This Week (${recentActivities.length})</p>
                        ${recentActivities.length === 0 ? `
                            <div class="subtle-card p-4 text-center text-xs muted-text">Start the timer or enter minutes on the left — burned calories automatically update your Cronometer Energy Balance!</div>
                        ` : `
                            <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-1">
                                ${recentActivities.map((act) => {
                                    const meta = MOVEMENT_ACTIVITIES[act.activityKey] || { icon: "🏃", label: act.label || "Activity" };
                                    return `
                                        <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                            <div class="min-w-0">
                                                <p class="font-bold text-sm truncate">${meta.icon} ${escapeHtml(act.label || meta.label)} <span class="text-[11px] font-semibold muted-text">(${DAY_LABELS[act.dayKey] || act.dayKey})</span></p>
                                                <p class="text-[11px] muted-text">
                                                    ${act.durationMins} min • 🔥 ${act.caloriesBurned} kcal • Intensity ${act.intensity || 3}/5${act.steps ? ` • 👟 ${Number(act.steps).toLocaleString()} steps` : ""}
                                                </p>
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

            <!-- ROW 2: CRONOMETER WEIGHT TREND CHART + BIOMETRICS / VITALS -->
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

                <!-- Daily Biometrics & Vitals (Garmin × Cronometer) -->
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

                    <p class="text-[11px] muted-text">Keep daily heart rate, blood pressure, temperature (great for kids &amp; checkups), and step counts right alongside your weight &amp; workouts.</p>
                </section>
            </div>

            <!-- ROW 3: MEDICAL VISITS + HEALTH RECORDS & WELLNESS GOALS -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                <!-- Upcoming Medical Appointments -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderKawaiiIcon("appointment", { size: "sm", animate: false })}
                            <span>Medical Visits</span>
                        </h2>
                        <button type="button" id="health-add-appt-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Schedule</button>
                    </div>
                    ${upcomingAppts.length === 0 ? `
                        <p class="text-xs muted-text py-4 text-center">No upcoming medical appointments scheduled.</p>
                    ` : `
                        <div class="space-y-2">
                            ${upcomingAppts.slice(0, 8).map((a) => `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2 text-xs">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm truncate">${escapeHtml(a.title || a.text)}</p>
                                        <p class="muted-text">${escapeHtml(formatDateShort(a.date))}${a.time ? ` at ${escapeHtml(formatTime12h(a.time))}` : ""}${a.location ? ` • ${escapeHtml(a.location)}` : ""}</p>
                                    </div>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        <button type="button" data-edit-happt-id="${escapeHtml(a.id)}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit appointment">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" data-del-happt-id="${escapeHtml(a.id)}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete appointment">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </div>
                            `).join("")}
                        </div>
                    `}
                </section>

                <!-- Health Records & Wellness Goals -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderKawaiiIcon("notes", { size: "sm", animate: false })}
                            <span>Health Records &amp; Wellness Goals</span>
                        </h2>
                        ${canEdit && profile ? `<button type="button" id="add-health-record-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Add Record / Goal</button>` : ""}
                    </div>
                    ${records.length === 0 ? `
                        <p class="text-xs muted-text py-4 text-center">Store checkup summaries, immunization dates, vision prescriptions, or interactive wellness goals with progress bars.</p>
                    ` : `
                        <div class="space-y-2.5">
                            ${records.map((r) => {
                                const isGoal = r.recordKind === "goal";
                                const prog = Math.min(100, Math.max(0, Number(r.progress) || 0));
                                return `
                                    <div class="subtle-card p-3.5 space-y-2">
                                        <div class="flex items-start justify-between gap-2 text-xs">
                                            <div class="min-w-0">
                                                <div class="flex items-center gap-2 flex-wrap">
                                                    <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${isGoal ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                                                        ${isGoal ? "Wellness Goal" : "Health Record"}
                                                    </span>
                                                    <span class="muted-text text-[11px]">${escapeHtml(formatDateShort(r.date))}</span>
                                                </div>
                                                <span class="font-bold text-sm block mt-1">${escapeHtml(r.title)}</span>
                                            </div>
                                            ${canEdit && profile ? `
                                                <div class="flex items-center gap-1 flex-shrink-0">
                                                    <button type="button" data-edit-hrec-idx="${r._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                    <button type="button" data-del-hrec-idx="${r._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete">
                                                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                    </button>
                                                </div>
                                            ` : ""}
                                        </div>
                                        ${r.details ? `<p class="text-xs secondary-text whitespace-pre-wrap">${escapeHtml(r.details)}</p>` : ""}
                                        ${isGoal ? `
                                            <div class="pt-1">
                                                <div class="flex justify-between text-[11px] font-bold mb-1">
                                                    <span class="muted-text">Progress</span>
                                                    <span class="text-emerald-500">${prog}%</span>
                                                </div>
                                                <input type="range" min="0" max="100" step="5" value="${prog}" class="hrec-goal-slider w-full accent-emerald-500" data-hrec-idx="${r._origIdx}" ${canEdit ? "" : "disabled"}>
                                            </div>
                                        ` : ""}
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
// ACTIVITY LOGGING HELPER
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

// ============================================================================
// MODALS (ACTIVITY EDIT, VITALS, TARGET WEIGHT, QUICK MEAL, DIARY, SUPPS, ETC.)
// ============================================================================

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

function openHealthAppointmentModal(profile, existingAppt = null) {
    const isEdit = Boolean(existingAppt);
    const cur = existingAppt || { title: "", date: getTodayISO(), time: "", location: "", notes: "" };

    openModal(isEdit ? "Edit Medical Appointment" : "Schedule Medical Appointment", `
        <form id="health-appt-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(cur.title || cur.text || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Annual Physical, Dentist, Pediatrician">
            <div class="grid grid-cols-2 gap-2">
                <input type="date" name="date" value="${escapeHtml(cur.date || getTodayISO())}" required class="app-input px-3 py-2 rounded-2xl text-sm">
                <input type="time" name="time" value="${escapeHtml(cur.time || "")}" class="app-input px-3 py-2 rounded-2xl text-sm">
            </div>
            <input name="location" value="${escapeHtml(cur.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Doctor / Clinic / Address">
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Questions to ask or prep notes...">${escapeHtml(cur.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="happt-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add to Calendar"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#happt-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#health-appt-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = {
                    title: fd.get("title").trim(),
                    date: fd.get("date"),
                    time: fd.get("time") || "",
                    location: (fd.get("location") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    category: "Appointment",
                    priority: cur.priority || "high",
                    profileId: cur.profileId || profile?.id || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "tasks", cur.id), payload);
                    showToast("Appointment updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "tasks"), {
                        ...payload,
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Appointment added to your Calendar!", "success");
                }
                closeModal();
            });
        }
    });
}

function openHealthRecordModal(profile, editOrigIdx = null) {
    if (!profile || !state.householdId) return;
    const list = [...(profile.healthRecords || [])];
    const isEdit = editOrigIdx !== null && list[editOrigIdx];
    const cur = isEdit ? list[editOrigIdx] : { title: "", date: getTodayISO(), details: "", recordKind: "record", progress: 0 };

    openModal(isEdit ? `Edit Record / Goal — ${profile.name}` : `Add Health Record or Wellness Goal`, `
        <form id="health-rec-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-3">
                <select name="recordKind" id="hrec-kind-sel" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    <option value="record" ${(cur.recordKind || "record") === "record" ? "selected" : ""}>Health Record</option>
                    <option value="goal" ${cur.recordKind === "goal" ? "selected" : ""}>Wellness Goal (With Progress)</option>
                </select>
                <input type="date" name="date" value="${escapeHtml(cur.date || getTodayISO())}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <input name="title" required value="${escapeHtml(cur.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Vision Prescription, Blood Test Note, Walk 10k Steps Daily">
            <div id="hrec-prog-wrap" class="${cur.recordKind === "goal" ? "" : "hidden"}">
                <label class="block text-xs font-semibold muted-text mb-1">Goal Progress (%)</label>
                <input type="number" name="progress" min="0" max="100" value="${Number(cur.progress) || 0}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
            </div>
            <textarea name="details" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Record details or goal milestones...">${escapeHtml(cur.details || "")}</textarea>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="hrec-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const kindSel = bodyEl.querySelector("#hrec-kind-sel");
            const progWrap = bodyEl.querySelector("#hrec-prog-wrap");
            kindSel?.addEventListener("change", () => {
                progWrap?.classList.toggle("hidden", kindSel.value !== "goal");
            });

            bodyEl.querySelector("#hrec-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#health-rec-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const recordKind = fd.get("recordKind") || "record";
                const item = {
                    title: fd.get("title").trim(),
                    date: fd.get("date") || getTodayISO(),
                    details: (fd.get("details") || "").trim(),
                    recordKind,
                    progress: recordKind === "goal" ? Math.min(100, Math.max(0, Number(fd.get("progress")) || 0)) : 0
                };
                if (isEdit) list[editOrigIdx] = item;
                else list.push(item);

                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    healthRecords: list,
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast(isEdit ? "Saved changes!" : (recordKind === "goal" ? "Wellness goal added!" : "Health record saved!"), "success");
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

    container.querySelector("#health-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllTrackerTabs = !showAllTrackerTabs;
        renderHealth(container, navigate);
    });

    // Snapshot cards quick jump to their matching tab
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

    // --- Tab 3 Events (Combined Activity Timer, Workouts, Weight, Vitals, Visits & Records) ---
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
    container.querySelector("#health-add-appt-btn")?.addEventListener("click", () => openHealthAppointmentModal(profile, null));
    container.querySelector("#add-health-record-btn")?.addEventListener("click", () => openHealthRecordModal(profile, null));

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

    container.querySelectorAll("[data-edit-happt-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const appt = state.tasks.find((t) => t.id === btn.dataset.editHapptId);
            if (appt) openHealthAppointmentModal(profile, appt);
        });
    });
    container.querySelectorAll("[data-del-happt-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const appt = state.tasks.find((t) => t.id === btn.dataset.delHapptId);
            const ok = await confirmDeleteModal({
                title: "Delete appointment?",
                itemName: appt?.title || appt?.text || "Medical appointment"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "tasks", btn.dataset.delHapptId));
            showToast("Appointment deleted.", "info");
        });
    });

    container.querySelectorAll("[data-edit-hrec-idx]").forEach((btn) => {
        btn.addEventListener("click", () => openHealthRecordModal(profile, Number(btn.dataset.editHrecIdx)));
    });
    container.querySelectorAll("[data-del-hrec-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!profile || !state.householdId) return;
            const idx = Number(btn.dataset.delHrecIdx);
            const list = [...(profile.healthRecords || [])];
            const target = list[idx];
            const ok = await confirmDeleteModal({
                title: "Delete health record?",
                itemName: target?.title || "Health record"
            });
            if (!ok) return;
            list.splice(idx, 1);
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                healthRecords: list,
                updatedAt: serverTimestamp()
            });
            showToast("Health record deleted.", "info");
        });
    });

    container.querySelectorAll(".hrec-goal-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            if (!profile || !state.householdId) return;
            const idx = Number(sl.dataset.hrecIdx);
            const list = [...(profile.healthRecords || [])];
            if (!list[idx]) return;
            const val = Math.min(100, Math.max(0, Number(sl.value) || 0));
            list[idx] = { ...list[idx], progress: val };
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                healthRecords: list,
                updatedAt: serverTimestamp()
            });
            if (val >= 100) showToast(`Wellness goal "${list[idx].title}" reached 100%!`, "success");
        });
    });
}