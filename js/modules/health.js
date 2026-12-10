// ============================================================================
// LumaLife — Health, Wellness, Nutrition, Movement & Calm Space Module
// Replaces wellness.js & calm-space.js (Zero AI • Profile-Aware • Inclusive)
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
    updateDoc,
    serverTimestamp,
    arrayUnion
} from "../firebase.js";

import {
    BREATHING_EXERCISES,
    MINDFULNESS_SESSIONS,
    STRETCH_ROUTINES,
    MOVEMENT_ACTIVITIES,
    INTENSITY_MULTIPLIERS,
    CALM_AFFIRMATIONS,
    MEAL_CATALOG,
    getNutritionTargetsForProfile,
    getPregnancyWeekInfo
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
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

// --- Module UI State ---
let activeHealthTab = "daily"; // 'daily' | 'nutrition' | 'calm' | 'records'
let healthWeekDate = new Date();
let privateLogMode = false;
let wellnessChartInstance = null;

// --- Calm Space & Movement Active Timers ---
let selectedBreathKey = "4-7-8";
let breathInterval = null;
let breathStepTimeout = null;
let breathSecondsLeft = 0;
let breathStepIdx = 0;
let breathSilent = false;

let selectedMindKey = "grounding";
let mindInterval = null;
let mindStepTimeout = null;
let mindSecondsLeft = 0;
let mindStepIdx = 0;
let mindSilent = false;

let selectedStretchKey = "morning-flow";
let stretchInterval = null;
let stretchPoseTimeout = null;
let stretchSecondsLeft = 0;
let stretchPoseIdx = 0;
let stretchPaused = true;
let stretchSilent = false;

let moveInterval = null;
let moveElapsedSec = 0;
let moveRunning = false;
let selectedMoveActivity = "walking";
let selectedMoveIntensity = 3;

const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_LABELS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const MOOD_TO_SCORE = { "😣": 1, "😐": 2, "🙂": 3, "😊": 4, "🥰": 5 };
const ENERGY_META = {
    1: { emoji: "😴", label: "Very Low", color: "text-rose-500" },
    2: { emoji: "🚶", label: "Low",      color: "text-amber-500" },
    3: { emoji: "🙂", label: "Moderate", color: "text-sky-500" },
    4: { emoji: "🤸", label: "Good",     color: "text-emerald-500" },
    5: { emoji: "⚡", label: "High",     color: "text-purple-500" }
};

// ============================================================================
// SPEECH SYNTHESIS & FORMATTING HELPERS
// ============================================================================

function speakCalm(text, isSilent) {
    if (isSilent || !text || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 0.85;
        u.pitch = 1.05;
        window.speechSynthesis.speak(u);
    } catch (_) {
        // Ignore speech API issues on unsupported devices
    }
}

function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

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

/**
 * Stops all active intervals, speech synthesis, and chart instances when leaving Health.
 */
export function cleanupHealthTimers() {
    stopBreathing(false);
    stopMindfulness(false);
    stopStretch(false);
    if (moveInterval) {
        clearInterval(moveInterval);
        moveInterval = null;
        moveRunning = false;
    }
    if (wellnessChartInstance) {
        wellnessChartInstance.destroy();
        wellnessChartInstance = null;
    }
}

// ============================================================================
// FIRESTORE HEALTH LOG HELPERS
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
    const viewingWeekId = getWeekId(healthWeekDate);
    const currentWeekId = getWeekId(new Date());
    return viewingWeekId === currentWeekId ? getDayKey(new Date()) : "monday";
}

function computeNutritionForDay(profile, weekId, dayKey, healthLogData) {
    const targets = getNutritionTargetsForProfile(profile);
    const totals = { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0, calories: 0 };

    // 1. Pull from weekly meal plan
    const plan = state.mealPlans[weekId] || {};
    const customNutrients = plan.customNutrients || {};
    const mealSlots = ["breakfast", "lunch", "snackAM", "snackPM", "dinner"];

    mealSlots.forEach((slot) => {
        const mealName = plan[slot]?.[dayKey];
        if (!mealName) return;
        const catalogItem = MEAL_CATALOG.find((m) => m.name === mealName);
        const recipeItem = state.recipes.find((r) => r.title === mealName);
        const n = catalogItem?.nutrients || customNutrients[mealName] || null;
        if (n) {
            totals.iron += Number(n.iron) || 0;
            totals.calcium += Number(n.calcium) || 0;
            totals.folate += Number(n.folate) || 0;
            totals.fiber += Number(n.fiber) || 0;
            totals.protein += Number(n.protein) || 0;
            totals.carbs += Number(n.carbs) || 0;
        }
        totals.calories += Number(catalogItem?.calories || recipeItem?.calories || 0);
    });

    // 2. Add logged food diary entries for that day
    const diaryEntries = (healthLogData.foodDiary || []).filter((f) => f.dayKey === dayKey);
    diaryEntries.forEach((entry) => {
        totals.calories += Number(entry.calories) || 0;
        if (entry.nutrients) {
            totals.iron += Number(entry.nutrients.iron) || 0;
            totals.calcium += Number(entry.nutrients.calcium) || 0;
            totals.folate += Number(entry.nutrients.folate) || 0;
            totals.fiber += Number(entry.nutrients.fiber) || 0;
            totals.protein += Number(entry.nutrients.protein) || 0;
            totals.carbs += Number(entry.nutrients.carbs) || 0;
        }
    });

    // 3. Add logged supplements for that day
    const supps = (healthLogData.dailySupplements || {})[dayKey] || [];
    supps.forEach((s) => {
        totals.iron += Number(s.iron) || 0;
        totals.calcium += Number(s.calcium) || 0;
        totals.folate += Number(s.folate) || 0;
        totals.fiber += Number(s.fiber) || 0;
        totals.protein += Number(s.protein) || 0;
        totals.carbs += Number(s.carbs) || 0;
    });

    const evalStatus = (val, goal) => {
        const pct = goal > 0 ? Math.min(100, Math.round((val / goal) * 100)) : 0;
        if (pct >= 80) return { status: "Good", pct, textClass: "text-emerald-500", barClass: "bg-emerald-500" };
        if (pct >= 40) return { status: "Okay", pct, textClass: "text-amber-500", barClass: "bg-amber-500" };
        return { status: "Low", pct, textClass: "text-rose-500", barClass: "bg-rose-500" };
    };

    const statusMap = {
        iron:    evalStatus(totals.iron, targets.iron),
        calcium: evalStatus(totals.calcium, targets.calcium),
        folate:  evalStatus(totals.folate, targets.folate),
        fiber:   evalStatus(totals.fiber, targets.fiber),
        protein: evalStatus(totals.protein, targets.protein),
        carbs:   evalStatus(totals.carbs, targets.carbs)
    };

    return { targets, totals, statusMap, diaryEntries, supps };
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderHealth(container, navigate) {
    if (!container) return;

    // Destroy old chart before replacing DOM
    if (wellnessChartInstance) {
        wellnessChartInstance.destroy();
        wellnessChartInstance = null;
    }

    const profile = getPrimaryProfile();
    const canEdit = canEditModule("health");
    const { weekId, data: logData } = getActiveHealthDocMeta(profile, healthWeekDate);
    const dayKey = getSelectedDayKeyForWeek();
    const targets = getNutritionTargetsForProfile(profile);

    const showPregnancyCard = Boolean(
        profile && (
            (profile.lifeStages || []).includes("pregnant") ||
            (profile.enabledModules || []).includes("pregnancy_tracker")
        )
    );
    const pregInfo = showPregnancyCard ? getPregnancyWeekInfo(profile.pregnancyStartDate) : null;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- MODULE HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(16,185,129,0.13), rgba(20,184,166,0.10));">
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Health, Wellness, Nutrition &amp; Mindfulness
                    </p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex items-center gap-2">
                        <span>💚 Health Hub</span>
                        ${profile ? `<span class="text-xs font-bold px-2.5 py-1 rounded-full app-pill">${escapeHtml(profile.avatar || "👤")} ${escapeHtml(profile.name)}</span>` : ""}
                    </h1>
                    <p class="text-xs muted-text mt-1">
                        Tracking is optional, customizable, and informational only—never a replacement for professional medical advice.
                    </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <label class="subtle-card px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold cursor-pointer" title="Save new logs to your strictly private vault">
                        <input type="checkbox" id="health-private-toggle" class="app-checkbox" ${privateLogMode ? "checked" : ""}>
                        <span>🔒 Private Logs</span>
                    </label>
                    <div class="flex items-center gap-1 subtle-card p-1 rounded-xl">
                        <button type="button" id="health-prev-week" class="icon-btn w-8 h-8 rounded-lg font-bold" title="Previous Week">‹</button>
                        <span class="text-xs font-bold px-2">${escapeHtml(formatWeekRange(healthWeekDate))}</span>
                        <button type="button" id="health-next-week" class="icon-btn w-8 h-8 rounded-lg font-bold" title="Next Week">›</button>
                    </div>
                </div>
            </section>

            <!-- OPTIONAL PREGNANCY CONTEXT BANNER (ONLY IF ENABLED ON PROFILE) -->
            ${showPregnancyCard ? `
                <section class="surface-card rounded-2xl p-4 border-l-4 border-pink-400 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p class="text-[11px] font-extrabold uppercase tracking-wider text-pink-500">🤰 Prenatal Milestone (Optional Module)</p>
                        <p class="font-display font-bold text-base mt-0.5">
                            ${pregInfo
                                ? `Week ${pregInfo.week} (Trimester ${pregInfo.trimester}) — size of a ${pregInfo.size.fruit} ${pregInfo.size.emoji}`
                                : "Set pregnancy start date in People → Trackers to view weekly milestones."
                            }
                        </p>
                        ${pregInfo ? `<p class="text-xs muted-text mt-0.5">${escapeHtml(pregInfo.tip)}</p>` : ""}
                    </div>
                    <button type="button" id="health-goto-people-preg" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Manage in People →</button>
                </section>
            ` : ""}

            <!-- SUBTAB NAVIGATION -->
            <div class="subtab-bar">
                <button type="button" data-health-tab="daily" class="subtab-btn ${activeHealthTab === "daily" ? "active" : ""}">💧 Daily Wellness &amp; Trends</button>
                <button type="button" data-health-tab="nutrition" class="subtab-btn ${activeHealthTab === "nutrition" ? "active" : ""}">🥗 Nutrition, Diary &amp; Meds</button>
                <button type="button" data-health-tab="calm" class="subtab-btn ${activeHealthTab === "calm" ? "active" : ""}">🧘 Movement &amp; Calm Space</button>
                <button type="button" data-health-tab="records" class="subtab-btn ${activeHealthTab === "records" ? "active" : ""}">📋 Weight, Visits &amp; Records</button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div id="health-tab-mount">
                ${activeHealthTab === "daily"
                    ? renderDailyWellnessTab(profile, logData, dayKey, targets, canEdit)
                    : activeHealthTab === "nutrition"
                        ? renderNutritionAndMedsTab(profile, weekId, dayKey, logData, canEdit)
                        : activeHealthTab === "calm"
                            ? renderCalmAndMovementTab(profile, logData, dayKey, canEdit)
                            : renderRecordsAndGoalsTab(profile, logData, canEdit)
                }
            </div>
        </div>
    `;

    bindHealthEvents(container, navigate, profile, weekId, dayKey, logData, targets, canEdit);

    if (activeHealthTab === "daily") {
        mountWeeklyWellnessChart(container, profile, logData, canEdit);
    }
}

// ============================================================================
// TAB 1: DAILY WELLNESS, HYDRATION, MOOD, SLEEP & CHART.JS TRENDS
// ============================================================================

function renderDailyWellnessTab(profile, logData, dayKey, targets, canEdit) {
    const dayLog = (logData.weeklyLog || {})[dayKey] || {};
    const mood = dayLog.mood || "🙂";
    const energy = Number(dayLog.energy) || 3;
    const water = Number(dayLog.waterIntake) || 0;
    const waterGoal = Number(logData.waterGoal) || targets.waterGoal || 8;
    const waterPct = Math.min(100, Math.round((water / waterGoal) * 100));
    const radius = 44;
    const circ = 2 * Math.PI * radius;
    const offset = circ - (waterPct / 100) * circ;

    // Last night's sleep (previous day key)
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
                        <h2 class="font-display font-bold text-base">🩺 Daily Summary (${DAY_LABELS[dayKey]})</h2>
                        <div class="flex justify-between text-sm"><span class="muted-text">Mood</span><span class="text-xl">${mood}</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Energy</span><span class="font-bold ${energyInfo.color}">${energyInfo.emoji} ${energyInfo.label}</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Water</span><span class="font-bold">${water} / ${waterGoal} glasses</span></div>
                        <div class="flex justify-between text-sm"><span class="muted-text">Sleep</span><span class="font-bold">${sleepHrs > 0 ? `${sleepHrs} hrs` : "Not logged"}</span></div>
                    </div>
                    <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-emerald-500">
                        ${escapeHtml(summaryText)}
                    </div>
                </div>

                <!-- 2. Hydration Progress Ring -->
                <div class="surface-card rounded-3xl p-5 flex flex-col items-center justify-between text-center gap-3">
                    <h2 class="font-display font-bold text-base">💧 Hydration Tracker</h2>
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
                    <h2 class="font-display font-bold text-base">💬 Mood &amp; Energy</h2>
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
                            <h2 class="font-display font-bold text-base">😴 Sleep Monitor</h2>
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
                        ${sleepHrs === 0 ? "Consistent sleep supports focus and recovery." : sleepHrs < 7 ? "Under 7 hours—aim for a calmer wind-down tonight." : "Solid rest logged for recovery!"}
                    </p>
                </div>
            </div>

            <!-- WEEKLY WELLNESS CHART (CHART.JS) -->
            <div class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">📊 Weekly Wellness Trends</h2>
                        <p class="text-xs muted-text">Click any day bar/point on the chart to update that day's mood, energy, or hydration.</p>
                    </div>
                </div>
                <div class="h-64 sm:h-72 relative">
                    <canvas id="health-wellness-chart"></canvas>
                </div>
            </div>
        </div>
    `;
}

function mountWeeklyWellnessChart(container, profile, logData, canEdit) {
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
                    backgroundColor: "rgba(56, 189, 248, 0.65)",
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
// TAB 2: NUTRITION TRACKER, FOOD DIARY & MEDICATIONS / SUPPLEMENTS
// ============================================================================

function renderNutritionAndMedsTab(profile, weekId, dayKey, logData, canEdit) {
    const { targets, totals, statusMap, diaryEntries, supps } = computeNutritionForDay(profile, weekId, dayKey, logData);
    const feedback = getDeterministicNutritionFeedback(statusMap);
    const meds = profile?.medications || [];
    const medCompletions = (logData.medicationCompletions || []).slice().reverse();

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

            <!-- LEFT: NUTRITION BARS & FOOD DIARY -->
            <div class="xl:col-span-7 space-y-5">
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-bold text-lg">🍽️ Daily Nutrition (${DAY_LABELS[dayKey]})</h2>
                            <p class="text-xs muted-text">Auto-synced from Meal Plan, Food Diary &amp; Supplements • Target scaled to ${escapeHtml(profile?.name || "profile")}</p>
                        </div>
                        <div class="flex gap-2">
                            <button type="button" id="open-nutrition-history-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">📆 Week History</button>
                            ${canEdit ? `<button type="button" id="log-supplement-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Supplement</button>` : ""}
                        </div>
                    </div>

                    <!-- Allergies & Diet Context -->
                    ${profile && ((profile.allergies || []).length > 0 || (profile.dietaryRestrictions || []).length > 0) ? `
                        <div class="flex flex-wrap gap-1.5">
                            ${(profile.allergies || []).map((a) => `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300">⚠️ Allergy: ${escapeHtml(a)}</span>`).join("")}
                            ${(profile.dietaryRestrictions || []).map((d) => `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">🥗 ${escapeHtml(d)}</span>`).join("")}
                        </div>
                    ` : ""}

                    <!-- Calories Banner -->
                    <div class="subtle-card p-3 flex items-center justify-between">
                        <span class="text-xs font-bold muted-text">Estimated Energy Intake</span>
                        <span class="font-display font-extrabold text-base">${totals.calories} <span class="text-xs font-semibold muted-text">/ ${targets.calories} kcal</span></span>
                    </div>

                    <!-- 6 Nutrient Progress Bars -->
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        ${Object.entries(statusMap).map(([key, info]) => `
                            <div>
                                <div class="flex justify-between text-xs font-bold mb-1 capitalize">
                                    <span>${escapeHtml(key)}</span>
                                    <span class="${info.textClass}">${info.status} (${info.pct}%)</span>
                                </div>
                                <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div class="h-full rounded-full ${info.barClass}" style="width:${info.pct}%"></div>
                                </div>
                            </div>
                        `).join("")}
                    </div>

                    <!-- Logged Supplements Pills -->
                    ${supps.length > 0 ? `
                        <div class="flex flex-wrap gap-1.5 pt-2 border-t app-border">
                            ${supps.map((s, idx) => `
                                <span class="text-xs font-semibold px-2.5 py-1 rounded-full app-pill inline-flex items-center gap-1.5">
                                    <span>💊 ${escapeHtml(s.name)}</span>
                                    ${canEdit ? `<button type="button" data-rm-supp-idx="${idx}" class="hover:text-rose-500 font-bold">×</button>` : ""}
                                </span>
                            `).join("")}
                        </div>
                    ` : ""}

                    <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-teal-500">
                        ${escapeHtml(feedback)}
                    </div>
                </div>

                <!-- Food Diary -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">🥗 Food Diary (${DAY_LABELS[dayKey]})</h2>
                        ${canEdit ? `<button type="button" id="add-food-diary-btn" class="btn-primary px-3.5 py-1.5 rounded-xl text-xs">+ Log Food / Meal</button>` : ""}
                    </div>
                    ${diaryEntries.length === 0 ? `
                        <p class="text-xs muted-text text-center py-4">No manual food diary entries for ${DAY_LABELS[dayKey]} yet.</p>
                    ` : `
                        <div class="space-y-2">
                            ${diaryEntries.map((entry) => `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="text-sm font-bold truncate">${escapeHtml(entry.mealType || "Meal")}: ${escapeHtml(entry.food)}</p>
                                        <p class="text-[11px] muted-text">${entry.calories ? `${entry.calories} kcal` : ""}${entry.notes ? ` • ${escapeHtml(entry.notes)}` : ""}</p>
                                    </div>
                                    ${canEdit ? `<button type="button" data-del-diary-id="${escapeHtml(entry.id)}" class="icon-btn p-1 text-rose-500 text-xs">✕</button>` : ""}
                                </div>
                            `).join("")}
                        </div>
                    `}
                </div>
            </div>

            <!-- RIGHT: MEDICATION SCHEDULE & COMPLETION LOG -->
            <aside class="xl:col-span-5 space-y-5">
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">💊 Medications &amp; Doses</h2>
                        <button type="button" id="health-manage-meds-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Manage in People</button>
                    </div>
                    ${meds.length === 0 ? `
                        <p class="text-xs muted-text">No scheduled medications on ${escapeHtml(profile?.name || "this profile")}. Add medications in People to track dose timestamps here.</p>
                    ` : `
                        <div class="space-y-2">
                            ${meds.map((m, idx) => `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="text-sm font-bold truncate">${escapeHtml(m.name)}</p>
                                        <p class="text-[11px] muted-text">${escapeHtml(m.dosage || "")} ${m.schedule ? `• ${escapeHtml(m.schedule)}` : ""}</p>
                                    </div>
                                    ${canEdit ? `<button type="button" data-health-take-med="${idx}" class="btn-primary px-3 py-1.5 rounded-xl text-xs flex-shrink-0">✓ Taken</button>` : ""}
                                </div>
                            `).join("")}
                        </div>
                    `}

                    <!-- Timestamped Completion Log -->
                    <div class="pt-3 border-t app-border space-y-2">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Recent Dose Timestamps (${medCompletions.length})</p>
                        ${medCompletions.length === 0 ? `
                            <p class="text-xs muted-text">Completed medication timestamps appear here automatically.</p>
                        ` : `
                            <div class="space-y-1.5 max-h-64 overflow-y-auto custom-scroll pr-1">
                                ${medCompletions.slice(0, 12).map((c) => `
                                    <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/20 border app-border text-xs flex items-center justify-between gap-2">
                                        <span class="font-semibold truncate">✓ ${escapeHtml(c.name)}</span>
                                        <span class="muted-text flex-shrink-0">${escapeHtml(new Date(c.completedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</span>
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
// TAB 3: MOVEMENT TIMER & CALM SPACE (BREATHING, MINDFULNESS, STRETCHES)
// ============================================================================

function renderCalmAndMovementTab(profile, logData, dayKey, canEdit) {
    const calmSummary = (logData.calmSummary || {})[dayKey] || { breathingMinutes: 0, stretchMinutes: 0, meditationMinutes: 0, movementMinutes: 0 };
    const totalCalmMins = (calmSummary.breathingMinutes || 0) + (calmSummary.stretchMinutes || 0) + (calmSummary.meditationMinutes || 0) + (calmSummary.movementMinutes || 0);
    const gaugePct = Math.min(100, Math.round((totalCalmMins / 45) * 100));
    const deg = Math.round((gaugePct / 100) * 360);
    const affirmation = CALM_AFFIRMATIONS[new Date().getDate() % CALM_AFFIRMATIONS.length];

    const breathEx = BREATHING_EXERCISES[selectedBreathKey] || BREATHING_EXERCISES["4-7-8"];
    const mindEx = MINDFULNESS_SESSIONS[selectedMindKey] || MINDFULNESS_SESSIONS.grounding;
    const stretchEx = STRETCH_ROUTINES[selectedStretchKey] || STRETCH_ROUTINES["morning-flow"];
    const curPose = stretchEx.poses[stretchPoseIdx] || stretchEx.poses[0];

    const actInfo = MOVEMENT_ACTIVITIES[selectedMoveActivity] || MOVEMENT_ACTIVITIES.walking;
    const estCals = Math.round(actInfo.calPerMin * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60));

    return `
        <div class="space-y-6">
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">

                <!-- 1. GENTLE BREATHING VISUALIZER -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">🌬️ Guided Breathing</h2>
                        <span id="breath-timer-text" class="font-mono font-extrabold text-lg accent-gradient-text">${fmtMMSS(breathSecondsLeft)}</span>
                    </div>

                    <div id="breath-stage" class="relative w-full h-52 rounded-2xl flex items-center justify-center overflow-hidden" style="background: linear-gradient(135deg, #1e293b, #334155);">
                        <div id="breathing-orb" class="w-28 h-28 rounded-full opacity-80" style="background:${breathEx.color};"></div>
                        <span class="absolute text-4xl pointer-events-none">🧘</span>
                    </div>

                    <div class="flex flex-wrap gap-1.5">
                        ${Object.entries(BREATHING_EXERCISES).map(([k, ex]) => `
                            <button type="button" data-breath-key="${k}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold ${k === selectedBreathKey ? "app-pill" : "btn-secondary"}">${escapeHtml(ex.name)}</button>
                        `).join("")}
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <input type="number" id="breath-mins-input" min="1" max="30" value="3" class="app-input w-20 px-3 py-2 rounded-xl text-xs font-bold" title="Duration in minutes">
                        <span class="text-xs muted-text">min</span>
                        <button type="button" id="breath-start-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">▶ Start</button>
                        <button type="button" id="breath-stop-btn" class="btn-danger px-4 py-2 rounded-xl text-xs font-bold ${breathInterval ? "" : "hidden"}">■ Stop</button>
                        <button type="button" id="breath-mute-btn" class="btn-secondary px-3 py-2 rounded-xl text-xs font-bold ml-auto">${breathSilent ? "🔇 Muted" : "🔊 Voice On"}</button>
                    </div>

                    <div id="breath-guidance-box" class="subtle-card p-3 text-xs secondary-text">
                        ${escapeHtml(breathEx.tips)}
                    </div>
                </div>

                <!-- 2. GUIDED MINDFULNESS -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">✨ Guided Mindfulness</h2>
                        <span id="mind-timer-text" class="font-mono font-extrabold text-lg accent-gradient-text">${fmtMMSS(mindSecondsLeft)}</span>
                    </div>

                    <div class="w-full h-40 rounded-2xl flex flex-col items-center justify-center relative overflow-hidden" style="background: ${mindEx.color}22; border: 1px solid ${mindEx.color}55;">
                        <span class="text-5xl mb-1">${mindEx.emoji}</span>
                        <p class="font-display font-bold text-sm">${escapeHtml(mindEx.name)}</p>
                    </div>

                    <div class="flex flex-wrap gap-1.5">
                        ${Object.entries(MINDFULNESS_SESSIONS).map(([k, s]) => `
                            <button type="button" data-mind-key="${k}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold ${k === selectedMindKey ? "app-pill" : "btn-secondary"}">${s.emoji} ${escapeHtml(s.name)}</button>
                        `).join("")}
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <input type="number" id="mind-mins-input" min="1" max="30" value="3" class="app-input w-20 px-3 py-2 rounded-xl text-xs font-bold">
                        <span class="text-xs muted-text">min</span>
                        <button type="button" id="mind-start-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">▶ Begin</button>
                        <button type="button" id="mind-stop-btn" class="btn-danger px-4 py-2 rounded-xl text-xs font-bold ${mindInterval ? "" : "hidden"}">■ Stop</button>
                        <button type="button" id="mind-mute-btn" class="btn-secondary px-3 py-2 rounded-xl text-xs font-bold ml-auto">${mindSilent ? "🔇 Muted" : "🔊 Voice On"}</button>
                    </div>

                    <div id="mind-guidance-box" class="subtle-card p-3 text-xs secondary-text min-h-[52px]">
                        ${escapeHtml(mindEx.instructions[0])}
                    </div>
                </div>

                <!-- 3. GUIDED STRETCH ROUTINES -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">🤸 Guided Stretch Routines</h2>
                        <span id="stretch-timer-text" class="font-mono font-extrabold text-lg accent-gradient-text">${fmtMMSS(stretchSecondsLeft)}</span>
                    </div>

                    <div class="subtle-card p-5 text-center space-y-2">
                        <div id="stretch-pose-emoji" class="text-5xl">${curPose.emoji}</div>
                        <p id="stretch-pose-name" class="font-display font-bold text-base">${escapeHtml(curPose.name)} (${stretchPoseIdx + 1}/${stretchEx.poses.length})</p>
                        <p id="stretch-pose-inst" class="text-xs secondary-text">${escapeHtml(curPose.instruction)}</p>
                    </div>

                    <div class="flex flex-wrap gap-1.5">
                        ${Object.entries(STRETCH_ROUTINES).map(([k, r]) => `
                            <button type="button" data-stretch-key="${k}" class="px-2.5 py-1.5 rounded-xl text-xs font-bold ${k === selectedStretchKey ? "app-pill" : "btn-secondary"}">${escapeHtml(r.name)}</button>
                        `).join("")}
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <input type="number" id="stretch-mins-input" min="1" max="30" value="5" class="app-input w-20 px-3 py-2 rounded-xl text-xs font-bold">
                        <button type="button" id="stretch-prev-btn" class="btn-secondary px-3 py-2 rounded-xl text-xs font-bold">‹ Prev</button>
                        <button type="button" id="stretch-play-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">${stretchPaused ? "▶ Play" : "⏸ Pause"}</button>
                        <button type="button" id="stretch-next-btn" class="btn-secondary px-3 py-2 rounded-xl text-xs font-bold">Next ›</button>
                        <button type="button" id="stretch-mute-btn" class="btn-secondary px-3 py-2 rounded-xl text-xs font-bold ml-auto">${stretchSilent ? "🔇" : "🔊"}</button>
                    </div>
                </div>

                <!-- 4. INCLUSIVE ACTIVITY & MOVEMENT TIMER -->
                <div class="surface-card rounded-3xl p-5 space-y-4">
                    <h2 class="font-display font-bold text-lg">🏃 Activity &amp; Movement Timer</h2>

                    <div class="subtle-card p-5 text-center">
                        <p id="move-timer-display" class="font-mono text-4xl font-extrabold tracking-tight">${fmtHHMMSS(moveElapsedSec)}</p>
                        <p id="move-cal-display" class="text-sm font-bold text-amber-500 mt-1">~${estCals} kcal estimated</p>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Activity Type</label>
                            <select id="move-activity-select" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                                ${Object.entries(MOVEMENT_ACTIVITIES).map(([k, a]) => `
                                    <option value="${k}" ${selectedMoveActivity === k ? "selected" : ""}>${a.icon} ${escapeHtml(a.label)}</option>
                                `).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Intensity (<span id="move-int-val">${selectedMoveIntensity}</span>/5)</label>
                            <input type="range" id="move-intensity-slider" min="1" max="5" value="${selectedMoveIntensity}" class="w-full accent-emerald-500 mt-2">
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2">
                        <button type="button" id="move-start-btn" class="btn-primary flex-1 py-2.5 rounded-xl text-xs">${moveRunning ? "⏸ Pause" : (moveElapsedSec > 0 ? "▶ Resume" : "▶ Start Timer")}</button>
                        <button type="button" id="move-stop-btn" class="btn-danger px-4 py-2.5 rounded-xl text-xs font-bold" ${moveElapsedSec > 0 ? "" : "disabled"}>✓ Stop &amp; Log</button>
                    </div>

                    ${canEdit ? `
                        <form id="move-manual-form" class="flex gap-2 pt-2 border-t app-border">
                            <input type="number" name="mins" min="1" max="360" required class="app-input flex-1 px-3 py-2 rounded-xl text-xs" placeholder="Or log minutes manually (e.g. 30)">
                            <button type="submit" class="btn-secondary px-4 rounded-xl text-xs font-bold">Save Log</button>
                        </form>
                    ` : ""}
                </div>
            </div>

            <!-- 5. DAILY CALM & ACTIVITY SUMMARY -->
            <div class="surface-card rounded-3xl p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div class="md:col-span-4 flex flex-col items-center">
                    <div class="w-36 h-36 rounded-full p-2.5 shadow-inner" style="background: conic-gradient(var(--accent) ${deg}deg, var(--border-color) ${deg}deg);">
                        <div class="w-full h-full rounded-full flex flex-col items-center justify-center" style="background: var(--bg-surface-solid);">
                            <span class="font-display text-2xl font-extrabold">${totalCalmMins}m</span>
                            <span class="text-[11px] muted-text">of 45m goal</span>
                        </div>
                    </div>
                </div>
                <div class="md:col-span-8 space-y-3">
                    <h3 class="font-display font-bold text-lg">📅 Today's Movement &amp; Recovery Summary</h3>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                        <div class="subtle-card p-3"><p class="text-[11px] muted-text">🌬️ Breathing</p><p class="font-bold text-base mt-0.5">${calmSummary.breathingMinutes || 0} min</p></div>
                        <div class="subtle-card p-3"><p class="text-[11px] muted-text">🧘 Mindful</p><p class="font-bold text-base mt-0.5">${calmSummary.meditationMinutes || 0} min</p></div>
                        <div class="subtle-card p-3"><p class="text-[11px] muted-text">🤸 Stretch</p><p class="font-bold text-base mt-0.5">${calmSummary.stretchMinutes || 0} min</p></div>
                        <div class="subtle-card p-3"><p class="text-[11px] muted-text">🏃 Movement</p><p class="font-bold text-base mt-0.5">${calmSummary.movementMinutes || 0} min</p></div>
                    </div>
                    <p class="text-xs secondary-text italic">✨ ${escapeHtml(affirmation)}</p>
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 4: WEIGHT TRACKING, MEDICAL APPOINTMENTS & HEALTH RECORDS
// ============================================================================

function renderRecordsAndGoalsTab(profile, logData, canEdit) {
    const weights = (profile?.weightHistory || []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const records = (profile?.healthRecords || []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    const upcomingAppts = state.tasks
        .filter((t) => !t.completed && t.category === "Appointment" && (!profile || t.profileId === "all" || t.profileId === profile.id))
        .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <!-- Weight Log -->
            <div class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div class="flex items-center justify-between">
                    <h2 class="font-display font-bold text-lg">⚖️ Weight Tracking</h2>
                    ${canEdit && profile ? `<button type="button" id="add-weight-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Log Weight</button>` : ""}
                </div>
                ${weights.length === 0 ? `
                    <p class="text-xs muted-text text-center py-6">No weight entries logged yet. Optional tracking for growth or wellness goals.</p>
                ` : `
                    <div class="space-y-2 max-h-72 overflow-y-auto custom-scroll pr-1">
                        ${weights.slice(0, 15).map((w) => `
                            <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between text-xs">
                                <div>
                                    <p class="font-bold text-sm">${escapeHtml(w.value)} ${escapeHtml(w.unit || "lbs")}</p>
                                    ${w.note ? `<p class="muted-text">${escapeHtml(w.note)}</p>` : ""}
                                </div>
                                <span class="muted-text font-semibold">${escapeHtml(formatDateShort(w.date))}</span>
                            </div>
                        `).join("")}
                    </div>
                `}
            </div>

            <!-- Appointments & Health Records -->
            <div class="lg:col-span-7 space-y-5">
                <div class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">🩺 Upcoming Medical Appointments</h2>
                        <button type="button" id="health-add-appt-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">+ Schedule</button>
                    </div>
                    ${upcomingAppts.length === 0 ? `
                        <p class="text-xs muted-text">No upcoming medical appointments scheduled.</p>
                    ` : `
                        <div class="space-y-2">
                            ${upcomingAppts.slice(0, 5).map((a) => `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2 text-xs">
                                    <div>
                                        <p class="font-bold text-sm">${escapeHtml(a.title || a.text)}</p>
                                        <p class="muted-text">${escapeHtml(formatDateShort(a.date))}${a.time ? ` at ${escapeHtml(formatTime12h(a.time))}` : ""}${a.location ? ` • ${escapeHtml(a.location)}` : ""}</p>
                                    </div>
                                </div>
                            `).join("")}
                        </div>
                    `}
                </div>

                <div class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-lg">📋 Health Records &amp; Wellness Goals</h2>
                        ${canEdit && profile ? `<button type="button" id="add-health-record-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Add Record</button>` : ""}
                    </div>
                    ${records.length === 0 ? `
                        <p class="text-xs muted-text">Store checkup summaries, immunization dates, vision prescriptions, or personal wellness goals.</p>
                    ` : `
                        <div class="space-y-2">
                            ${records.map((r) => `
                                <div class="subtle-card p-3 space-y-1">
                                    <div class="flex justify-between text-xs">
                                        <span class="font-bold text-sm">${escapeHtml(r.title)}</span>
                                        <span class="muted-text">${escapeHtml(formatDateShort(r.date))}</span>
                                    </div>
                                    <p class="text-xs secondary-text whitespace-pre-wrap">${escapeHtml(r.details || "")}</p>
                                </div>
                            `).join("")}
                        </div>
                    `}
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// CALM SPACE & MOVEMENT TIMER CONTROLLERS
// ============================================================================

async function recordCalmMinutes(profile, dayKey, field, mins) {
    if (!mins || mins <= 0) return;
    const { data } = getActiveHealthDocMeta(profile);
    const existingDay = (data.calmSummary || {})[dayKey] || {
        breathingMinutes: 0,
        stretchMinutes: 0,
        meditationMinutes: 0,
        movementMinutes: 0
    };
    const nextDay = { ...existingDay, [field]: (Number(existingDay[field]) || 0) + mins };
    await saveHealthLogPatch(profile, {
        calmSummary: { ...(data.calmSummary || {}), [dayKey]: nextDay }
    });
}

function startBreathing(container, profile, dayKey) {
    stopBreathing(false);
    const mins = Math.max(1, parseInt(container.querySelector("#breath-mins-input")?.value, 10) || 3);
    const ex = BREATHING_EXERCISES[selectedBreathKey];
    breathSecondsLeft = mins * 60;
    breathStepIdx = 0;

    container.querySelector("#breath-stop-btn")?.classList.remove("hidden");

    const runStep = () => {
        if (!breathInterval) return;
        const step = ex.steps[breathStepIdx % ex.steps.length];
        const orb = container.querySelector("#breathing-orb");
        const box = container.querySelector("#breath-guidance-box");
        if (box) box.textContent = step.instruction;
        speakCalm(step.instruction, breathSilent);

        if (orb) {
            orb.style.transitionDuration = `${step.duration}ms`;
            orb.classList.toggle("heartbeat-active", ex.visual === "heartbeat");
            orb.classList.toggle("wave-active", ex.visual === "wave");
            if (step.type === "inhale") orb.style.transform = "scale(1.45)";
            else if (step.type === "exhale") orb.style.transform = "scale(0.88)";
        }

        breathStepTimeout = setTimeout(() => {
            breathStepIdx++;
            runStep();
        }, step.duration);
    };

    breathInterval = setInterval(async () => {
        breathSecondsLeft--;
        const tEl = container.querySelector("#breath-timer-text");
        if (tEl) tEl.textContent = fmtMMSS(breathSecondsLeft);
        if (breathSecondsLeft <= 0) {
            stopBreathing(false);
            await recordCalmMinutes(profile, dayKey, "breathingMinutes", mins);
            showToast(`Completed ${mins} min of ${ex.name}! ✨`, "success");
        }
    }, 1000);

    runStep();
}

function stopBreathing(resetUI = true) {
    clearInterval(breathInterval);
    clearTimeout(breathStepTimeout);
    breathInterval = null;
    breathStepTimeout = null;
    breathSecondsLeft = 0;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    if (resetUI) {
        const tEl = document.getElementById("breath-timer-text");
        if (tEl) tEl.textContent = "0:00";
        document.getElementById("breath-stop-btn")?.classList.add("hidden");
        const orb = document.getElementById("breathing-orb");
        if (orb) {
            orb.style.transform = "scale(1)";
            orb.classList.remove("heartbeat-active", "wave-active");
        }
    }
}

function startMindfulness(container, profile, dayKey) {
    stopMindfulness(false);
    const mins = Math.max(1, parseInt(container.querySelector("#mind-mins-input")?.value, 10) || 3);
    const session = MINDFULNESS_SESSIONS[selectedMindKey];
    mindSecondsLeft = mins * 60;
    mindStepIdx = 0;

    container.querySelector("#mind-stop-btn")?.classList.remove("hidden");

    const runCue = () => {
        if (!mindInterval) return;
        const cue = session.instructions[mindStepIdx % session.instructions.length];
        const box = container.querySelector("#mind-guidance-box");
        if (box) box.textContent = cue;
        speakCalm(cue, mindSilent);
        mindStepTimeout = setTimeout(() => {
            mindStepIdx++;
            runCue();
        }, 12000);
    };

    mindInterval = setInterval(async () => {
        mindSecondsLeft--;
        const tEl = container.querySelector("#mind-timer-text");
        if (tEl) tEl.textContent = fmtMMSS(mindSecondsLeft);
        if (mindSecondsLeft <= 0) {
            stopMindfulness(false);
            await recordCalmMinutes(profile, dayKey, "meditationMinutes", mins);
            showToast(`Completed ${mins} min mindfulness session! ✨`, "success");
        }
    }, 1000);

    runCue();
}

function stopMindfulness(resetUI = true) {
    clearInterval(mindInterval);
    clearTimeout(mindStepTimeout);
    mindInterval = null;
    mindStepTimeout = null;
    mindSecondsLeft = 0;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    if (resetUI) {
        const tEl = document.getElementById("mind-timer-text");
        if (tEl) tEl.textContent = "0:00";
        document.getElementById("mind-stop-btn")?.classList.add("hidden");
    }
}

function toggleStretch(container, profile, dayKey) {
    const routine = STRETCH_ROUTINES[selectedStretchKey];
    if (!routine) return;

    stretchPaused = !stretchPaused;
    const playBtn = container.querySelector("#stretch-play-btn");

    if (stretchPaused) {
        clearInterval(stretchInterval);
        clearTimeout(stretchPoseTimeout);
        stretchInterval = null;
        if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
        if (playBtn) playBtn.textContent = "▶ Play";
        return;
    }

    const mins = Math.max(1, parseInt(container.querySelector("#stretch-mins-input")?.value, 10) || 5);
    if (stretchSecondsLeft <= 0) stretchSecondsLeft = mins * 60;
    if (playBtn) playBtn.textContent = "⏸ Pause";

    const runPose = () => {
        if (stretchPaused || !stretchInterval) return;
        const pose = routine.poses[stretchPoseIdx % routine.poses.length];
        const emEl = container.querySelector("#stretch-pose-emoji");
        const nmEl = container.querySelector("#stretch-pose-name");
        const inEl = container.querySelector("#stretch-pose-inst");
        if (emEl) emEl.textContent = pose.emoji;
        if (nmEl) nmEl.textContent = `${pose.name} (${(stretchPoseIdx % routine.poses.length) + 1}/${routine.poses.length})`;
        if (inEl) inEl.textContent = pose.instruction;
        speakCalm(pose.instruction, stretchSilent);

        stretchPoseTimeout = setTimeout(() => {
            stretchPoseIdx = (stretchPoseIdx + 1) % routine.poses.length;
            runPose();
        }, pose.duration || 20000);
    };

    stretchInterval = setInterval(async () => {
        stretchSecondsLeft--;
        const tEl = container.querySelector("#stretch-timer-text");
        if (tEl) tEl.textContent = fmtMMSS(stretchSecondsLeft);
        if (stretchSecondsLeft <= 0) {
            stopStretch(true);
            await recordCalmMinutes(profile, dayKey, "stretchMinutes", mins);
            showToast(`Completed ${mins} min stretch routine! 🤸`, "success");
        }
    }, 1000);

    runPose();
}

function stopStretch(resetUI = true) {
    clearInterval(stretchInterval);
    clearTimeout(stretchPoseTimeout);
    stretchInterval = null;
    stretchPoseTimeout = null;
    stretchSecondsLeft = 0;
    stretchPaused = true;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    if (resetUI) {
        const tEl = document.getElementById("stretch-timer-text");
        if (tEl) tEl.textContent = "0:00";
        const playBtn = document.getElementById("stretch-play-btn");
        if (playBtn) playBtn.textContent = "▶ Play";
    }
}

// ============================================================================
// MODALS (SLEEP SCHEDULE, EDIT PAST DAY, NUTRITION HISTORY, FOOD DIARY, SUPP, WEIGHT)
// ============================================================================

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

    openModal(`😴 Weekly Sleep Schedule (${formatWeekRange(healthWeekDate)})`, `
        <form id="sleep-sched-form" class="space-y-3">
            <p class="text-xs muted-text">Enter bedtime and wake-up time for each night.</p>
            <div class="space-y-2">
                ${pairs.map((p) => {
                    const cur = sleepMap[p.key] || { sleep: "", wake: "" };
                    return `
                        <div class="grid grid-cols-3 items-center gap-2">
                            <span class="text-xs font-bold">${p.label}</span>
                            <input type="time" name="sleep_${p.key}" value="${escapeHtml(cur.sleep || "")}" class="app-input px-2 py-1.5 rounded-xl text-xs">
                            <input type="time" name="wake_${p.key}" value="${escapeHtml(cur.wake || "")}" class="app-input px-2 py-1.5 rounded-xl text-xs">
                        </div>
                    `;
                }).join("")}
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm mt-2">Save Sleep Log</button>
        </form>
    `, {
        onMount: (bodyEl) => {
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

    openModal(`✏️ Edit ${DAY_LABELS[dayKey]} Wellness Log`, `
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
                <input type="number" id="ed-water-inp" min="0" max="24" value="${water}" class="app-input w-full px-3.5 py-2 rounded-xl text-sm font-bold text-center">
            </div>
            <button type="button" id="ed-save-day-btn" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Day Log</button>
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
        const { totals, statusMap } = computeNutritionForDay(profile, weekId, dk, logData);
        return `
            <div class="subtle-card p-3 space-y-1.5">
                <div class="flex justify-between text-xs font-bold">
                    <span>${DAY_LABELS[dk]}</span>
                    <span class="muted-text">${totals.calories} kcal</span>
                </div>
                <div class="grid grid-cols-3 gap-1.5 text-[11px]">
                    ${Object.entries(statusMap).map(([k, s]) => `<span class="capitalize">${k}: <strong class="${s.textClass}">${s.status}</strong></span>`).join("")}
                </div>
            </div>
        `;
    }).join("");

    openModal(`📆 Weekly Nutrition Summary (${formatWeekRange(healthWeekDate)})`, `
        <div class="space-y-2.5">${rowsHtml}</div>
    `, { maxWidth: "max-w-xl" });
}

function openAddSupplementModal(profile, dayKey, logData) {
    openModal("💊 Log Supplement (Zero AI — Choose Nutrients)", `
        <form id="supp-add-form" class="space-y-3">
            <input name="name" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Multivitamin, Iron, Vitamin D, Calcium, Omega-3">
            <p class="text-xs muted-text">Select nutrient boost points (0 = None, 3 = High):</p>
            <div class="grid grid-cols-3 gap-2 text-xs">
                ${["iron", "calcium", "folate", "fiber", "protein", "carbs"].map((k) => `
                    <div>
                        <label class="block capitalize font-semibold mb-1">${k}</label>
                        <input type="number" name="${k}" min="0" max="5" value="${["iron", "calcium", "folate"].includes(k) ? 2 : 0}" class="app-input w-full px-2.5 py-1.5 rounded-lg">
                    </div>
                `).join("")}
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Log for ${DAY_LABELS[dayKey]}</button>
        </form>
    `, {
        onMount: (bodyEl) => {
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
                const existingSupps = logData.dailySupplements || {};
                const dayList = [...(existingSupps[dayKey] || []), entry];
                await saveHealthLogPatch(profile, {
                    dailySupplements: { ...existingSupps, [dayKey]: dayList }
                });
                closeModal();
                showToast(`Logged ${entry.name}!`, "success");
            });
        }
    });
}

function openAddFoodDiaryModal(profile, dayKey, logData) {
    openModal(`🥗 Add to Food Diary (${DAY_LABELS[dayKey]})`, `
        <form id="diary-add-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-3">
                <select name="mealType" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    <option value="Breakfast">🌅 Breakfast</option>
                    <option value="Lunch">☀️ Lunch</option>
                    <option value="Dinner">🌙 Dinner</option>
                    <option value="Snack">🍎 Snack</option>
                </select>
                <input type="number" name="calories" min="0" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Est. kcal (optional)">
            </div>
            <input name="food" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="What did you eat? (e.g., Grilled chicken wrap & apple)">
            <input name="notes" class="app-input w-full px-3.5 py-2 rounded-xl text-xs" placeholder="Notes (e.g., felt energized, homemade)">
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Entry</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#diary-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const nextDiary = [
                    ...(logData.foodDiary || []),
                    {
                        id: `fd_${Date.now()}`,
                        dayKey,
                        mealType: fd.get("mealType"),
                        food: fd.get("food").trim(),
                        calories: Number(fd.get("calories")) || 0,
                        notes: (fd.get("notes") || "").trim(),
                        loggedAt: new Date().toISOString()
                    }
                ];
                await saveHealthLogPatch(profile, { foodDiary: nextDiary });
                closeModal();
                showToast("Added to Food Diary!", "success");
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
        renderHealth(container, navigate);
    });
    container.querySelector("#health-next-week")?.addEventListener("click", () => {
        healthWeekDate = new Date(healthWeekDate.getTime() + 7 * 86400000);
        renderHealth(container, navigate);
    });

    container.querySelector("#health-goto-people-preg")?.addEventListener("click", () => navigate("people"));
    container.querySelector("#health-manage-meds-btn")?.addEventListener("click", () => navigate("people"));

    container.querySelectorAll("[data-health-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            cleanupHealthTimers();
            activeHealthTab = btn.dataset.healthTab;
            renderHealth(container, navigate);
        });
    });

    // --- Tab 1 Events ---
    const updateDayField = async (patch) => {
        const weekly = { ...(logData.weeklyLog || {}) };
        weekly[dayKey] = { ...(weekly[dayKey] || {}), ...patch };
        await saveHealthLogPatch(profile, { weeklyLog: weekly });
    };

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

    // --- Tab 2 Events ---
    container.querySelector("#open-nutrition-history-btn")?.addEventListener("click", () => openNutritionHistoryModal(profile, weekId, logData));
    container.querySelector("#log-supplement-btn")?.addEventListener("click", () => openAddSupplementModal(profile, dayKey, logData));
    container.querySelector("#add-food-diary-btn")?.addEventListener("click", () => openAddFoodDiaryModal(profile, dayKey, logData));

    container.querySelectorAll("[data-rm-supp-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.rmSuppIdx);
            const existingSupps = logData.dailySupplements || {};
            const dayList = [...(existingSupps[dayKey] || [])];
            dayList.splice(idx, 1);
            await saveHealthLogPatch(profile, {
                dailySupplements: { ...existingSupps, [dayKey]: dayList }
            });
        });
    });

    container.querySelectorAll("[data-del-diary-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const nextDiary = (logData.foodDiary || []).filter((e) => e.id !== btn.dataset.delDiaryId);
            await saveHealthLogPatch(profile, { foodDiary: nextDiary });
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

    // --- Tab 3 Events (Calm Space & Movement) ---
    container.querySelectorAll("[data-breath-key]").forEach((btn) => {
        btn.addEventListener("click", () => {
            stopBreathing(false);
            selectedBreathKey = btn.dataset.breathKey;
            renderHealth(container, navigate);
        });
    });
    container.querySelector("#breath-start-btn")?.addEventListener("click", () => startBreathing(container, profile, dayKey));
    container.querySelector("#breath-stop-btn")?.addEventListener("click", () => stopBreathing(true));
    container.querySelector("#breath-mute-btn")?.addEventListener("click", () => {
        breathSilent = !breathSilent;
        if (breathSilent && "speechSynthesis" in window) window.speechSynthesis.cancel();
        const b = container.querySelector("#breath-mute-btn");
        if (b) b.textContent = breathSilent ? "🔇 Muted" : "🔊 Voice On";
    });

    container.querySelectorAll("[data-mind-key]").forEach((btn) => {
        btn.addEventListener("click", () => {
            stopMindfulness(false);
            selectedMindKey = btn.dataset.mindKey;
            renderHealth(container, navigate);
        });
    });
    container.querySelector("#mind-start-btn")?.addEventListener("click", () => startMindfulness(container, profile, dayKey));
    container.querySelector("#mind-stop-btn")?.addEventListener("click", () => stopMindfulness(true));
    container.querySelector("#mind-mute-btn")?.addEventListener("click", () => {
        mindSilent = !mindSilent;
        if (mindSilent && "speechSynthesis" in window) window.speechSynthesis.cancel();
        const b = container.querySelector("#mind-mute-btn");
        if (b) b.textContent = mindSilent ? "🔇 Muted" : "🔊 Voice On";
    });

    container.querySelectorAll("[data-stretch-key]").forEach((btn) => {
        btn.addEventListener("click", () => {
            stopStretch(false);
            selectedStretchKey = btn.dataset.stretchKey;
            stretchPoseIdx = 0;
            renderHealth(container, navigate);
        });
    });
    container.querySelector("#stretch-play-btn")?.addEventListener("click", () => toggleStretch(container, profile, dayKey));
    container.querySelector("#stretch-next-btn")?.addEventListener("click", () => {
        const len = STRETCH_ROUTINES[selectedStretchKey].poses.length;
        stretchPoseIdx = (stretchPoseIdx + 1) % len;
        if (stretchPaused) renderHealth(container, navigate);
    });
    container.querySelector("#stretch-prev-btn")?.addEventListener("click", () => {
        const len = STRETCH_ROUTINES[selectedStretchKey].poses.length;
        stretchPoseIdx = (stretchPoseIdx - 1 + len) % len;
        if (stretchPaused) renderHealth(container, navigate);
    });
    container.querySelector("#stretch-mute-btn")?.addEventListener("click", () => {
        stretchSilent = !stretchSilent;
        if (stretchSilent && "speechSynthesis" in window) window.speechSynthesis.cancel();
        const b = container.querySelector("#stretch-mute-btn");
        if (b) b.textContent = stretchSilent ? "🔇" : "🔊";
    });

    // Movement Timer
    const updateMoveDisplays = () => {
        const tEl = container.querySelector("#move-timer-display");
        const cEl = container.querySelector("#move-cal-display");
        const act = MOVEMENT_ACTIVITIES[selectedMoveActivity] || MOVEMENT_ACTIVITIES.walking;
        const cals = Math.round(act.calPerMin * (INTENSITY_MULTIPLIERS[selectedMoveIntensity] || 1) * (moveElapsedSec / 60));
        if (tEl) tEl.textContent = fmtHHMMSS(moveElapsedSec);
        if (cEl) cEl.textContent = `~${cals} kcal estimated`;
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

    container.querySelector("#move-stop-btn")?.addEventListener("click", async () => {
        clearInterval(moveInterval);
        moveInterval = null;
        moveRunning = false;
        const mins = Math.max(1, Math.round(moveElapsedSec / 60));
        moveElapsedSec = 0;
        await recordCalmMinutes(profile, dayKey, "movementMinutes", mins);
        showToast(`Logged ${mins} min of ${MOVEMENT_ACTIVITIES[selectedMoveActivity]?.label || "activity"}! 🏃`, "success");
    });

    container.querySelector("#move-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const mins = parseInt(new FormData(e.target).get("mins"), 10);
        if (!mins || mins <= 0) return;
        await recordCalmMinutes(profile, dayKey, "movementMinutes", mins);
        e.target.reset();
        showToast(`Logged ${mins} min of movement!`, "success");
    });

    // --- Tab 4 Events (Weight, Visits & Records) ---
    container.querySelector("#add-weight-btn")?.addEventListener("click", () => {
        if (!profile) return;
        openModal(`⚖️ Log Weight — ${profile.name}`, `
            <form id="weight-form" class="space-y-3">
                <div class="grid grid-cols-3 gap-2">
                    <input type="number" step="0.1" name="value" required class="app-input col-span-2 px-3 py-2 rounded-xl text-sm" placeholder="e.g., 145.5">
                    <select name="unit" class="app-input px-2 py-2 rounded-xl text-sm">
                        <option value="lbs">lbs</option>
                        <option value="kg">kg</option>
                    </select>
                </div>
                <input type="date" name="date" value="${getTodayISO()}" required class="app-input w-full px-3 py-2 rounded-xl text-sm">
                <input name="note" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Optional note (e.g., Pediatric checkup)">
                <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Entry</button>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#weight-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                        weightHistory: arrayUnion({
                            value: fd.get("value"),
                            unit: fd.get("unit"),
                            date: fd.get("date"),
                            note: (fd.get("note") || "").trim()
                        }),
                        updatedAt: serverTimestamp()
                    });
                    closeModal();
                    showToast("Weight logged!", "success");
                });
            }
        });
    });

    container.querySelector("#health-add-appt-btn")?.addEventListener("click", () => {
        openModal("🩺 Schedule Medical Appointment", `
            <form id="health-appt-form" class="space-y-3">
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Annual Physical, Dentist, Pediatrician">
                <div class="grid grid-cols-2 gap-2">
                    <input type="date" name="date" value="${getTodayISO()}" required class="app-input px-3 py-2 rounded-xl text-sm">
                    <input type="time" name="time" class="app-input px-3 py-2 rounded-xl text-sm">
                </div>
                <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Doctor / Clinic / Address">
                <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add to Calendar</button>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#health-appt-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    await addDoc(householdCol(state.householdId, "tasks"), {
                        title: fd.get("title").trim(),
                        date: fd.get("date"),
                        time: fd.get("time") || "",
                        location: (fd.get("location") || "").trim(),
                        category: "Appointment",
                        priority: "high",
                        profileId: profile?.id || "all",
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    closeModal();
                    showToast("Appointment added to your Calendar!", "success");
                });
            }
        });
    });

    container.querySelector("#add-health-record-btn")?.addEventListener("click", () => {
        if (!profile) return;
        openModal(`📋 Add Health Record — ${profile.name}`, `
            <form id="health-rec-form" class="space-y-3">
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Vision Prescription, Blood Test Note, Wellness Goal">
                <input type="date" name="date" value="${getTodayISO()}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                <textarea name="details" rows="3" required class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Record details..."></textarea>
                <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Record</button>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#health-rec-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                        healthRecords: arrayUnion({
                            title: fd.get("title").trim(),
                            date: fd.get("date"),
                            details: fd.get("details").trim()
                        }),
                        updatedAt: serverTimestamp()
                    });
                    closeModal();
                    showToast("Health record saved!", "success");
                });
            }
        });
    });
}