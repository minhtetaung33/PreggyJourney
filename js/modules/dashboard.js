import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
    updateDoc,
    serverTimestamp
} from "../firebase.js";

import {
    DASHBOARD_WIDGETS,
    DASHBOARD_PRESETS,
    getDailyHeroTheme,
    getWeatherMeta,
    getNutritionTargetsForProfile,
    resolveMealNutrition
} from "../data-catalog.js";

import {
    state,
    saveUserPrefs,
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
    escapeHtml,
    canViewModule,
    canEditModule
} from "../state.js";

import {
    getOverdueTasks,
    getHomeworkDueSoon,
    getUpcomingBirthdaysAndEvents,
    recordMedicationCompletion,
    evaluateCustomRules
} from "../rules-engine.js";

import {
    openModal,
    closeModal,
    openQuickAddModal,
    openLifeInboxDrawer,
    openNotificationsDrawer,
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
    renderAppointmentDetailsSnippet,
    openAppointmentWrapUpModal
} from "../appointments.js";

import {
    LITTLE_MENU_CATALOG,
    BREAST_MILK_CATEGORY,
    PILLBOX_SLOTS,
    resolveLifeStage,
    resolveMealPlanSlot,
    hasBabyCareEnabled,
    computeBabyFeedsNutrition,
    computeNextNapEstimate,
    computeBreastMilkExpiry,
    formatMilkVolume,
    getDailyMilkTargetOz
} from "../life-stage.js";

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
} from "../visual-charts.js";

import {
    getActiveNapState,
    getBreastMilkStashItems,
    fmtMMSS
} from "./baby-care/baby-care.js";

let isFetchingWeather = false;
let lastWeatherFetchKey = "";
let isForecastExpanded = false;
let weatherSvgCounter = 0;

// Interactive Card States (persist smoothly across re-renders)
let activeWalletPassIdx = 0;      // 0: Safe-to-Spend | 1: Bills & Subs | 2: Savings & Runway
let activeBabyWheelIdx = 0;       // 0: Milk | 1: Sleep & SweetSpot | 2: Diapers | 3: Liquid Gold
let memoryRotateOffset = 0;
let noteRotateOffset = 0;
let scrapbookPaused = false;

let dashNapTickerInterval = null;
let dashScrapbookInterval = null;
let dashDragAbortController = null;

const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];
const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_SHORT_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MOOD_TO_SCORE = { "😣": 1, "😐": 2, "🙂": 3, "😊": 4, "🥰": 5 };

const WIDGET_SIZE_OPTIONS = [
    { id: "compact",  label: "Compact (1/3)",  short: "1/3",  cols: 4,  desc: "3 per row on desktop" },
    { id: "standard", label: "Balanced (1/2)", short: "1/2",  cols: 6,  desc: "2 per row on desktop" },
    { id: "featured", label: "Featured (2/3)", short: "2/3",  cols: 8,  desc: "Pairs nicely with a 1/3 card" },
    { id: "wide",     label: "Full Width",     short: "Full", cols: 12, desc: "Full 12-column spotlight row" }
];

const WIDGET_TINT_OPTIONS = [
    { id: "default",  label: "Glass",    swatch: "linear-gradient(135deg, rgba(255,255,255,0.85), rgba(226,232,240,0.65))" },
    { id: "lavender", label: "Lavender", swatch: "linear-gradient(135deg, #a78bfa, #f472b6)" },
    { id: "sky",      label: "Sky",      swatch: "linear-gradient(135deg, #38bdf8, #6366f1)" },
    { id: "emerald",  label: "Mint",     swatch: "linear-gradient(135deg, #34d399, #14b8a6)" },
    { id: "rose",     label: "Blush",    swatch: "linear-gradient(135deg, #fb7185, #f472b6)" },
    { id: "amber",    label: "Sunbeam",  swatch: "linear-gradient(135deg, #fbbf24, #fb923c)" }
];

const VALID_SIZE_IDS = new Set(WIDGET_SIZE_OPTIONS.map((s) => s.id));
const VALID_TINT_IDS = new Set(WIDGET_TINT_OPTIONS.map((t) => t.id));
const COLS_BY_SIZE = Object.fromEntries(WIDGET_SIZE_OPTIONS.map((s) => [s.id, s.cols]));

const NEEDS_CATEGORIES = new Set([
    "Housing & Rent",
    "Groceries",
    "Utilities & Internet",
    "Transportation & Fuel",
    "Healthcare & Meds",
    "Health / Medical",
    "Childcare & School",
    "Insurance",
    "Pet Care"
]);

const SAVINGS_DEBT_CATEGORIES = new Set([
    "Savings & Emergency",
    "Debt Payment"
]);

const WIDGET_KW_ICON = {
    budget:         "money",
    baby_studio:    "baby-care",
    schedule:       "my-day",
    tasks:          "my-day",
    health_pulse:   "health",
    kitchen_pulse:  "meals",
    meals:          "meals",
    time_projects:  "school-work",
    home_vehicle:   "household",
    pet_studio:     "people",
    memories_notes: "notes",
    reminders:      "bell",
    goals:          "goals",
    family:         "people",
    events:         "calendar",
    inbox:          "inbox"
};

const PRESET_KW_ICON = {
    personal:  "sparkles",
    family:    "family",
    student:   "school-work",
    work:      "school-work",
    household: "household",
    wellness:  "health"
};

function calcSleepHours(sleepStr, wakeStr) {
    if (!sleepStr || !wakeStr || !sleepStr.includes(":") || !wakeStr.includes(":")) return 0;
    const [sH, sM] = sleepStr.split(":").map(Number);
    const [wH, wM] = wakeStr.split(":").map(Number);
    const sDate = new Date(2026, 0, 1, sH, sM);
    const wDate = new Date(2026, 0, 1, wH, wM);
    if (wDate <= sDate) wDate.setDate(wDate.getDate() + 1);
    return Math.round(((wDate - sDate) / (1000 * 60 * 60)) * 10) / 10;
}

function normalizeToMonthly(amount, recurring = "monthly") {
    const amt = Number(amount) || 0;
    if (recurring === "yearly") return amt / 12;
    if (recurring === "weekly") return amt * 4.333;
    if (recurring === "once") return 0;
    return amt;
}

function getFocusedBabyProfileForDash() {
    const enabled = (state.profiles || []).filter((p) => hasBabyCareEnabled(p));
    if (enabled.length === 0) return null;
    if (state.activeProfileId && state.activeProfileId !== "all") {
        const active = getProfileById(state.activeProfileId);
        if (active && hasBabyCareEnabled(active)) return active;
    }
    return enabled[0];
}

function getPetProfilesForDash() {
    return (state.profiles || []).filter((p) =>
        p.relationship === "pet"
        || (Array.isArray(p.lifeStages) && p.lifeStages.includes("pet"))
        || (Array.isArray(p.enabledModules) && p.enabledModules.some((m) => m.startsWith("pet_")))
    );
}

function getCurrentTimePeriod() {
    const h = new Date().getHours();
    if (h < 12) return "morning";
    if (h < 17) return "afternoon";
    return "evening";
}

function getDashboardGridSettings() {
    const raw = state.userPrefs.dashboardGridSettings || {};
    const density = ["cozy", "balanced", "compact"].includes(raw.density) ? raw.density : "balanced";
    return {
        density,
        showTopMetrics: raw.showTopMetrics !== false
    };
}

function computeMoneySummaryForDash(todayISO) {
    const monthPrefix = todayISO.slice(0, 7);
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);

    const items = (state.finance || []).filter((item) => {
        if (state.activeProfileId !== "all" && item.profileId && item.profileId !== "all" && item.profileId !== state.activeProfileId) {
            return false;
        }
        return true;
    });

    const periodExpenses = items.filter((i) => i.recordType === "expense" && (i.date || "").startsWith(monthPrefix));
    const periodIncomes = items.filter((i) => i.recordType === "income" && (i.date || "").startsWith(monthPrefix));
    const budgets = items.filter((i) => i.recordType === "budget");
    const obligations = items.filter((i) => ["bill", "subscription", "debt"].includes(i.recordType));
    const savingsGoals = items.filter((i) => i.recordType === "savings");

    const monthIncome = periodIncomes.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const monthSpent = periodExpenses.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const todaySpent = periodExpenses.filter((i) => i.date === todayISO).reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const monthBudget = budgets.reduce((s, b) => {
        const amt = Number(b.amount) || 0;
        return s + (b.period === "yearly" ? amt / 12 : amt);
    }, 0);

    const unpaidBillsList = obligations
        .filter((o) => !o.paidForCurrentCycle)
        .map((o) => ({ ...o, daysLeft: getDaysFromToday(o.dueDate) }))
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    const unpaidThisMonth = unpaidBillsList
        .filter((o) => (o.dueDate || "").startsWith(monthPrefix))
        .reduce((s, o) => s + (Number(o.amount) || 0), 0);

    const availableBase = monthIncome > 0 ? monthIncome : monthBudget;
    const safeToSpend = availableBase - monthSpent - unpaidThisMonth;
    const safeToSpendPct = availableBase > 0 ? Math.min(100, Math.max(0, Math.round((safeToSpend / availableBase) * 100))) : 0;
    const dailySafe = safeToSpend > 0 ? safeToSpend / daysLeft : 0;
    const budgetPct = monthBudget > 0 ? Math.min(100, Math.round((monthSpent / monthBudget) * 100)) : 0;

    let needs = 0;
    let wants = 0;
    let savDebt = 0;
    periodExpenses.forEach((e) => {
        const amt = Number(e.amount) || 0;
        const cat = e.category || "Other";
        if (SAVINGS_DEBT_CATEGORIES.has(cat)) savDebt += amt;
        else if (NEEDS_CATEGORIES.has(cat)) needs += amt;
        else wants += amt;
    });
    const surplus = monthIncome > 0 ? Math.max(0, monthIncome - monthSpent) : 0;
    const denom = monthIncome > 0 ? monthIncome : Math.max(1, needs + wants + savDebt);
    const needsPct = Math.round((needs / denom) * 100);
    const wantsPct = Math.round((wants / denom) * 100);
    const savPct = Math.round(((savDebt + surplus) / denom) * 100);

    const monthlyRecurringLoad = obligations.reduce((s, o) => s + normalizeToMonthly(o.amount, o.recurring), 0);
    const totalDebtBalance = obligations.filter((o) => o.recordType === "debt").reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const recurringLoadPct = monthIncome > 0
        ? Math.min(100, Math.round((monthlyRecurringLoad / monthIncome) * 100))
        : (monthlyRecurringLoad > 0 ? 38 : 0);

    const totalSaved = savingsGoals.reduce((s, g) => s + (Number(g.currentAmount) || 0), 0);
    const emergencySaved = savingsGoals.filter((g) => g.isEmergency).reduce((s, g) => s + (Number(g.currentAmount) || 0), 0);
    const avgMonthlySpend = monthSpent > 0 ? monthSpent : monthBudget;
    const runwayMonths = avgMonthlySpend > 0 ? Math.round(((emergencySaved > 0 ? emergencySaved : totalSaved) / avgMonthlySpend) * 10) / 10 : 0;
    const savingsRatePct = monthIncome > 0 ? Math.max(0, Math.round(((monthIncome - monthSpent) / monthIncome) * 100)) : 0;

    return {
        monthIncome,
        monthSpent,
        todaySpent,
        monthBudget,
        budgetPct,
        isOverBudget: monthBudget > 0 && monthSpent > monthBudget,
        safeToSpend,
        safeToSpendPct,
        dailySafe,
        daysLeft,
        unpaidThisMonth,
        unpaidBillsList,
        obligations,
        monthlyRecurringLoad,
        recurringLoadPct,
        totalDebtBalance,
        savingsGoals,
        totalSaved,
        runwayMonths,
        savingsRatePct,
        needsPct,
        wantsPct,
        savPct
    };
}

async function toggleDashboardMealEaten(profileId, weekId, dayKey, slotKey, nextVal) {
    if (!profileId || !state.householdId || !state.userId) return;
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const prevCheckins = existing.mealCheckins || {};
    const dayMap = { ...(prevCheckins[dayKey] || {}), [slotKey]: Boolean(nextVal) };
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    state.healthLogs[docId] = {
        ...existing,
        profileId,
        weekId,
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap }
    };

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap },
        updatedAt: serverTimestamp()
    }, { merge: true });
}

async function quickIncrementDashboardWater(profile, weekId, dayKey, waterGoal) {
    if (!profile || !state.householdId || !state.userId) return 0;
    const docId = `${profile.id}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    const cur = Number((existing.weeklyLog || {})[dayKey]?.waterIntake) || 0;
    const cap = Math.max((waterGoal || 8) + 8, 24);
    const nextVal = Math.min(cap, cur + 1);

    const prevHyd = existing.hydrationLogs || {};
    const dayHyd = [...(prevHyd[dayKey] || [])];
    dayHyd.push({
        id: `hyd_${Date.now()}`,
        kind: "water",
        amount: 1,
        timeOfDay: getCurrentTimePeriod(),
        loggedAt: new Date().toISOString()
    });

    const nextWeekly = {
        ...(existing.weeklyLog || {}),
        [dayKey]: { ...((existing.weeklyLog || {})[dayKey] || {}), waterIntake: nextVal }
    };

    state.healthLogs[docId] = {
        ...existing,
        profileId: profile.id,
        weekId,
        weeklyLog: nextWeekly,
        hydrationLogs: { ...prevHyd, [dayKey]: dayHyd }
    };

    await setDoc(targetRef, {
        profileId: profile.id,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        weeklyLog: nextWeekly,
        hydrationLogs: { ...prevHyd, [dayKey]: dayHyd },
        updatedAt: serverTimestamp()
    }, { merge: true });

    return nextVal;
}

async function toggleDashboardPillboxSlot(profile, weekId, dayKey, slotId) {
    if (!profile || !state.householdId || !state.userId) return false;
    const docId = `${profile.id}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    const prevPb = existing.pillbox || {};
    const dayPb = { ...(prevPb[dayKey] || {}) };
    const nextVal = !Boolean(dayPb[slotId]);
    dayPb[slotId] = nextVal;

    const nextPillbox = { ...prevPb, [dayKey]: dayPb };
    state.healthLogs[docId] = {
        ...existing,
        profileId: profile.id,
        weekId,
        pillbox: nextPillbox
    };

    await setDoc(targetRef, {
        profileId: profile.id,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        pillbox: nextPillbox,
        updatedAt: serverTimestamp()
    }, { merge: true });

    return nextVal;
}

function stopDashTimersAndDrag() {
    if (dashNapTickerInterval) {
        clearInterval(dashNapTickerInterval);
        dashNapTickerInterval = null;
    }
    if (dashScrapbookInterval) {
        clearInterval(dashScrapbookInterval);
        dashScrapbookInterval = null;
    }
    if (dashDragAbortController) {
        dashDragAbortController.abort();
        dashDragAbortController = null;
    }
    document.querySelectorAll(".dash-drag-ghost").forEach((el) => el.remove());
}

// ============================================================================
// PER-PRESET BENTO LAYOUT STORAGE & NORMALIZATION
// ============================================================================

function normalizeWidgetsList(rawList, fallbackPresetKey = "personal") {
    const presetDefault = DASHBOARD_PRESETS[fallbackPresetKey]?.widgets || DASHBOARD_PRESETS.personal.widgets;
    const defaultById = new Map(presetDefault.map((w) => [w.id, w]));
    const source = Array.isArray(rawList) && rawList.length > 0 ? rawList : presetDefault;

    const result = [];
    const seen = new Set();

    source.forEach((w) => {
        const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
        if (!def || seen.has(w.id)) return;
        seen.add(w.id);
        result.push({
            id: w.id,
            visible: w.visible !== false,
            size: VALID_SIZE_IDS.has(w.size) ? w.size : (def.defaultSize || "standard"),
            tint: VALID_TINT_IDS.has(w.tint) ? w.tint : "default"
        });
    });

    DASHBOARD_WIDGETS.forEach((def) => {
        if (seen.has(def.id)) return;
        const pDef = defaultById.get(def.id);
        result.push({
            id: def.id,
            visible: pDef ? pDef.visible !== false : true,
            size: VALID_SIZE_IDS.has(pDef?.size) ? pDef.size : (def.defaultSize || "standard"),
            tint: "default"
        });
    });

    return result;
}

function getNormalizedWidgetsConfig(presetKeyOverride = null) {
    const activePreset = presetKeyOverride || state.userPrefs.dashboardPreset || "personal";
    const savedLayouts = state.userPrefs.dashboardPresetLayouts || {};

    if (Array.isArray(savedLayouts[activePreset]) && savedLayouts[activePreset].length > 0) {
        return normalizeWidgetsList(savedLayouts[activePreset], activePreset);
    }

    if (!presetKeyOverride && Array.isArray(state.userPrefs.dashboardWidgets) && state.userPrefs.dashboardWidgets.length > 0) {
        return normalizeWidgetsList(state.userPrefs.dashboardWidgets, activePreset);
    }

    const fallback = DASHBOARD_PRESETS[activePreset]?.widgets || DASHBOARD_PRESETS.personal.widgets;
    return normalizeWidgetsList(fallback, activePreset);
}

function hasCustomSavedLayoutForPreset(presetKey) {
    const savedLayouts = state.userPrefs.dashboardPresetLayouts || {};
    return Array.isArray(savedLayouts[presetKey]) && savedLayouts[presetKey].length > 0;
}

async function saveLayoutForActivePreset(nextWidgets, extraPrefs = {}) {
    const activePreset = state.userPrefs.dashboardPreset || "personal";
    const cleanList = normalizeWidgetsList(nextWidgets, activePreset);
    const nextMap = {
        ...(state.userPrefs.dashboardPresetLayouts || {}),
        [activePreset]: cleanList
    };

    await saveUserPrefs({
        dashboardWidgets: cleanList,
        dashboardPresetLayouts: nextMap,
        ...extraPrefs
    });
}

function autoBalanceVisibleRows(workingList) {
    const next = workingList.map((w) => ({ ...w }));
    const visible = next.filter((w) => w.visible);
    if (visible.length === 0) return next;

    let row = [];
    let rowCols = 0;

    const flushRow = () => {
        if (row.length === 0) return;
        if (rowCols < 12) {
            if (row.length === 1) {
                row[0].size = "wide";
            } else if (row.length === 2 && rowCols === 8) {
                row[0].size = "standard";
                row[1].size = "standard";
            } else if (row.length === 2 && rowCols === 10) {
                const last = row[1];
                if (last.size === "compact") last.size = "standard";
                else row[0].size = "featured";
            }
        }
        row = [];
        rowCols = 0;
    };

    visible.forEach((item) => {
        const cols = COLS_BY_SIZE[item.size] || 6;
        if (rowCols + cols > 12) {
            flushRow();
        }
        row.push(item);
        rowCols += COLS_BY_SIZE[item.size] || 6;
        if (rowCols === 12) {
            row = [];
            rowCols = 0;
        }
    });
    flushRow();

    return next;
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderDashboard(container, navigate, { animate = true } = {}) {
    if (!container) return;
    stopDashTimersAndDrag();

    const now = new Date();
    const todayISO = getTodayISO(now);
    const hr = now.getHours();
    const greetingPrefix = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : hr < 21 ? "Good evening" : "Good night";
    const activeProfile = getProfileById(state.activeProfileId);
    const primaryProfile = getPrimaryProfile();
    const primaryStage = resolveLifeStage(primaryProfile);
    const displayName = activeProfile
        ? activeProfile.name
        : (state.user?.isAnonymous ? "Friend" : (state.user?.displayName?.split(" ")[0] || "Friend"));

    const shortDateStr = now.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

    const { theme: heroTheme } = getDailyHeroTheme(null, now);

    maybeFetchWeather(container, navigate);

    const activePreset = state.userPrefs.dashboardPreset || "personal";
    const gridSettings = getDashboardGridSettings();
    const widgetsConfig = getNormalizedWidgetsConfig(activePreset);
    const visibleWidgets = widgetsConfig.filter((w) => w.visible);

    const todayTasksAll = filterByActiveProfile(state.tasks).filter((t) => t.date === todayISO);
    const todayTasksDone = todayTasksAll.filter((t) => t.completed).length;
    const tasksPct = todayTasksAll.length > 0 ? Math.round((todayTasksDone / todayTasksAll.length) * 100) : 0;

    const overdueCount = getOverdueTasks(state.activeProfileId).length;
    const alertCount = state.notifications.length;

    const habits = filterByActiveProfile(state.habits);
    const habitsDone = habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;
    const habitsPct = habits.length > 0 ? Math.round((habitsDone / habits.length) * 100) : 0;

    const weekId = getWeekId(now);
    const dayKey = getDayKey(now);
    const healthDoc = state.healthLogs[`${primaryProfile?.id || "default"}_${weekId}`] || {};
    const targets = getNutritionTargetsForProfile(primaryProfile);
    const waterGoal = Number(healthDoc.waterGoal) || targets.waterGoal || 8;
    const waterToday = Number((healthDoc.weeklyLog || {})[dayKey]?.waterIntake) || 0;
    const waterPct = Math.min(100, Math.round((waterToday / waterGoal) * 100));
    const moodToday = (healthDoc.weeklyLog || {})[dayKey]?.mood || "🙂";
    const hydrationTitle = primaryStage.tier === "baby"
        ? "Feeds / Oz"
        : primaryStage.tier === "toddler"
            ? "Sippy Cups"
            : "Hydration";

    const canSeeFinance = canViewModule("finance");
    const canEditHealth = canEditModule("health");
    const moneySummary = canSeeFinance ? computeMoneySummaryForDash(todayISO) : null;
    const schoolDueCount = getHomeworkDueSoon(7).length;

    const babyProfile = getFocusedBabyProfileForDash();
    const activeNap = babyProfile ? getActiveNapState(babyProfile) : { running: false, elapsedSec: 0 };
    const heroCelebrations = [];
    if (waterToday >= waterGoal && waterGoal > 0) heroCelebrations.push("💧 Hydration Met");
    if (habits.length > 0 && habitsDone === habits.length) heroCelebrations.push("🌟 All Habits Done");

    const isFocusedBaby = Boolean(activeProfile && hasBabyCareEnabled(activeProfile));
    let babyCardData = null;
    if (isFocusedBaby) {
        const bLog = state.healthLogs[`${activeProfile.id}_${weekId}`] || {};
        const bFeeds = (bLog.babyFeeds || {})[dayKey] || [];
        const bNaps = (bLog.naps || {})[dayKey] || [];
        const bMilk = computeBabyFeedsNutrition(bFeeds);
        const bGoal = getDailyMilkTargetOz(activeProfile);
        const bPct = Math.min(100, Math.round((bMilk.totalOz / Math.max(1, bGoal)) * 100));
        babyCardData = {
            ozLabel: formatMilkVolume(bMilk.totalOz, "oz"),
            sub: `${bMilk.feedCount} feed${bMilk.feedCount === 1 ? "" : "s"} • ${bNaps.length} nap${bNaps.length === 1 ? "" : "s"}`,
            pct: bPct
        };
    }

    const boxAnimClass = animate ? "stagger-box" : "";

    const renderedWidgetsHtml = visibleWidgets
        .map((w, idx) => renderWidgetShell(w, {
            todayISO,
            weekId,
            dayKey,
            primaryProfile,
            primaryStage,
            moneySummary,
            canSeeFinance,
            canEditHealth,
            babyProfile,
            activeNap,
            staggerIdx: 5 + idx,
            animClass: boxAnimClass
        }))
        .filter(Boolean)
        .join("");

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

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

                <div id="weather-forecast-drawer" class="weather-forecast-drawer ${isForecastExpanded ? "is-open" : ""}">
                    <div class="weather-forecast-inner">
                        <div id="dash-weather-forecast-body">
                            ${renderSevenDayForecastStrip()}
                        </div>
                    </div>
                </div>
            </div>

            ${gridSettings.showTopMetrics ? `
                <!-- TOP 4 INTERACTIVE 3D METRIC CARDS -->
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
                                nav: "school-work",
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
            ` : ""}

            <!-- PRESET SWITCHER & EXPERT CUSTOMIZE BENTO -->
            <section class="flex flex-wrap items-center justify-between gap-3 ${boxAnimClass}" style="--stagger-i: 4;">
                <div class="subtab-bar">
                    ${Object.entries(DASHBOARD_PRESETS).map(([presetKey, preset]) => {
                        const isSavedCustom = hasCustomSavedLayoutForPreset(presetKey);
                        return `
                            <button
                                type="button"
                                data-preset-key="${presetKey}"
                                class="subtab-btn inline-flex items-center gap-1.5 ${activePreset === presetKey ? "active font-bold" : ""}"
                                title="${isSavedCustom ? `${preset.label} (Custom saved layout)` : `${preset.label} preset`}"
                            >
                                ${renderKawaiiIcon(PRESET_KW_ICON[presetKey] || "sparkles", { size: "xs", animate: false })}
                                <span>${escapeHtml(preset.label)}</span>
                                ${isSavedCustom ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0" aria-hidden="true"></span>` : ""}
                            </button>
                        `;
                    }).join("")}
                </div>

                <div class="flex items-center gap-2">
                    <span class="hidden md:inline text-[11px] font-semibold muted-text">Hold any card to drag &amp; rearrange</span>
                    <button type="button" id="customize-dashboard-btn" class="btn-secondary gaze-target px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5">
                        ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                        <span>Customize Bento</span>
                    </button>
                </div>
            </section>

            <!-- FLOATING DRAG REORDER BANNER (HIDDEN UNTIL LONG-PRESS DRAG) -->
            <div id="dash-bento-reorder-banner" class="dash-reorder-banner hidden" aria-live="polite">
                <span>↕</span>
                <span>Drag card to rearrange • Release to save</span>
            </div>

            <!-- CATEGORY-MATCHED BENTO WIDGET GRID -->
            ${!renderedWidgetsHtml ? `
                <div class="surface-card rounded-[30px] p-10 text-center ${boxAnimClass}" style="--stagger-i: 5;">
                    <div class="mb-2 flex justify-center">${renderKawaiiIcon("customize", { size: "xl" })}</div>
                    <h2 class="font-display text-lg font-bold">All dashboard cards are hidden</h2>
                    <p class="text-sm muted-text mt-1 mb-4">Turn cards back on or pick a preset layout above.</p>
                    <button type="button" id="empty-customize-btn" class="btn-primary px-5 py-2.5 rounded-full text-sm">Customize Bento</button>
                </div>
            ` : `
                <section id="dash-bento-grid" class="dashboard-widget-grid bento-density-${escapeHtml(gridSettings.density)}">
                    ${renderedWidgetsHtml}
                </section>
            `}
        </div>
    `;

    bindHeroImageLoader(container);
    bindDashboardEvents(container, navigate, {
        todayISO,
        weekId,
        dayKey,
        primaryProfile,
        waterGoal,
        babyProfile,
        activeNap
    });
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
// HERO CALENDAR, PIN, WEATHER & SCENE HELPERS
// ============================================================================

function renderKawaiiCalendarIcon(dayNumber = new Date().getDate()) {
    const uid = ++weatherSvgCounter;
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

function renderKawaiiLocationPinIcon(extraClass = "") {
    const uid = ++weatherSvgCounter;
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

function bindHeroImageLoader(container) {
    const heroEl = container.querySelector("#dash-daily-hero");
    const img = container.querySelector("#hero-bg-img");
    if (!heroEl || !img) return;

    const baseSrc = img.dataset.baseSrc || "";
    const fallbacks = baseSrc ? [`${baseSrc}.jpg`, `${baseSrc}.jpeg`] : [];
    let attemptIdx = 0;

    const markReady = () => {
        heroEl.classList.remove("hero-art-fallback");
        heroEl.classList.add("hero-art-ready");
    };

    const handleError = () => {
        if (attemptIdx < fallbacks.length) {
            img.src = fallbacks[attemptIdx++];
            return;
        }
        img.style.display = "none";
        heroEl.classList.remove("hero-art-ready");
        heroEl.classList.add("hero-art-fallback");
    };

    img.addEventListener("load", markReady);
    img.addEventListener("error", handleError);

    if (img.complete) {
        if (img.naturalWidth > 0) markReady();
        else handleError();
    }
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
    const uid = ++weatherSvgCounter;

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

function renderWeatherCardContent() {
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
                    <button type="button" id="weather-7day-toggle-btn" class="weather-7day-btn whitespace-nowrap flex-shrink-0" aria-expanded="${isForecastExpanded ? "true" : "false"}">
                        <span>7 Days</span>
                        <span id="weather-7day-chevron">${isForecastExpanded ? "▴" : "▾"}</span>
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

function renderSevenDayForecastStrip() {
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

function formatIsoClock(isoStr) {
    if (!isoStr || !isoStr.includes("T")) return "";
    const timePart = isoStr.split("T")[1].slice(0, 5);
    return formatTime12h(timePart);
}

async function resolveCityNameFromCoords(lat, lon) {
    try {
        const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1`,
            { headers: { "Accept-Language": "en" } }
        );
        if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const localName = addr.city || addr.town || addr.village || addr.suburb || addr.hamlet || addr.municipality || addr.neighbourhood || addr.county || "";
            const isoRegion = (addr["ISO3166-2-lvl4"] || "").split("-")[1] || "";
            const region = isoRegion || addr.state || "";
            if (localName && region && localName !== region) return `${localName}, ${region}`;
            if (localName) return localName;
        }
    } catch (_) { /* ignore */ }

    try {
        const res2 = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`
        );
        if (res2.ok) {
            const data2 = await res2.json();
            const localName = data2.locality || data2.city || data2.principalSubdivision || "";
            const regionCode = (data2.principalSubdivisionCode || "").split("-")[1] || "";
            if (localName && regionCode && localName !== data2.principalSubdivision) return `${localName}, ${regionCode}`;
            if (localName) return localName;
        }
    } catch (_) { /* ignore */ }

    return "Local Area";
}

function updateWeatherDOMInPlace(container, navigate) {
    if (state.activeView !== "home") return;
    const card = container.querySelector("#dash-weather-card");
    if (card) card.innerHTML = renderWeatherCardContent();
    const forecastBody = container.querySelector("#dash-weather-forecast-body");
    if (forecastBody) forecastBody.innerHTML = renderSevenDayForecastStrip();
    bindWeatherCardButtons(container, navigate);
}

async function maybeFetchWeather(container, navigate) {
    const lat = state.userPrefs.weatherLat;
    const lon = state.userPrefs.weatherLon;
    if (lat === null || lat === undefined || lon === null || lon === undefined) return;

    const key = `${lat}_${lon}`;
    const savedCity = (state.userPrefs.weatherCity || "").trim();
    const needsCityUpgrade = !savedCity || savedCity === "My Location" || savedCity === "Local Area";
    const hasSevenDayData = Array.isArray(state.weather?.forecast) && state.weather.forecast.length >= 7 && state.weather?.humidity !== undefined;

    const isFresh = !needsCityUpgrade
        && hasSevenDayData
        && state.weather?.fetchedAt
        && (Date.now() - state.weather.fetchedAt < 15 * 60 * 1000)
        && lastWeatherFetchKey === key;

    if (isFresh || isFetchingWeather) return;

    isFetchingWeather = true;
    lastWeatherFetchKey = key;

    try {
        let resolvedCity = savedCity;
        if (needsCityUpgrade) {
            resolvedCity = await resolveCityNameFromCoords(lat, lon);
            if (resolvedCity && resolvedCity !== savedCity) {
                state.userPrefs.weatherCity = resolvedCity;
                saveUserPrefs({ weatherCity: resolvedCity });
            }
        }

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,wind_speed_10m_max,sunrise,sunset&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("Weather service unavailable");
        const data = await res.json();

        const cur = data.current || {};
        const code = cur.weather_code ?? 0;
        const isDay = cur.is_day ?? 1;
        const meta = getWeatherMeta(code, isDay);
        const daily = data.daily || {};
        const forecast = [];

        if (Array.isArray(daily.time)) {
            for (let i = 0; i < Math.min(7, daily.time.length); i++) {
                const dObj = new Date(daily.time[i] + "T00:00:00");
                const dayCode = daily.weather_code?.[i] ?? 0;
                const dayMeta = getWeatherMeta(dayCode, 1);
                forecast.push({
                    dayName: dObj.toLocaleDateString(undefined, { weekday: "short" }),
                    dateLabel: dObj.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
                    icon: dayMeta.icon,
                    label: dayMeta.label,
                    code: dayCode,
                    max: daily.temperature_2m_max?.[i] ?? 70,
                    min: daily.temperature_2m_min?.[i] ?? 55,
                    rainChance: daily.precipitation_probability_max?.[i] ?? 0,
                    uvMax: daily.uv_index_max?.[i] ?? 0,
                    windMax: daily.wind_speed_10m_max?.[i] ?? 0,
                    sunrise: daily.sunrise?.[i] || "",
                    sunset: daily.sunset?.[i] || ""
                });
            }
        }

        state.weather = {
            city: resolvedCity || "Local Area",
            temp: cur.temperature_2m ?? 70,
            feelsLike: cur.apparent_temperature ?? cur.temperature_2m ?? 70,
            humidity: cur.relative_humidity_2m ?? 50,
            windSpeed: cur.wind_speed_10m ?? 0,
            rainChance: cur.precipitation_probability ?? forecast[0]?.rainChance ?? 0,
            code,
            isDay,
            label: meta.label,
            icon: meta.icon,
            themeClass: meta.themeClass,
            forecast,
            fetchedAt: Date.now()
        };

        updateWeatherDOMInPlace(container, navigate);
    } catch (err) {
        console.warn("Weather fetch skipped:", err.message);
    } finally {
        isFetchingWeather = false;
    }
}

function openWeatherCityModal(container, navigate) {
    const currentCityInput = state.userPrefs.weatherCity && state.userPrefs.weatherCity !== "My Location"
        ? state.userPrefs.weatherCity
        : "";

    openModal("Set Weather Location", `
        <div class="space-y-4">
            <button type="button" id="modal-gps-btn" class="btn-secondary w-full py-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-2">
                ${renderKawaiiLocationPinIcon("!w-5 !h-5")}
                <span>Detect My City Automatically</span>
            </button>

            <div class="relative flex items-center py-1">
                <div class="flex-1 border-t app-border"></div>
                <span class="px-3 text-xs muted-text font-semibold">OR SEARCH CITY</span>
                <div class="flex-1 border-t app-border"></div>
            </div>

            <form id="city-search-form" class="flex gap-2">
                <input id="city-search-input" required class="app-input flex-1 px-4 py-2.5 rounded-full text-sm" placeholder="e.g., La Puente, Tokyo, London" value="${escapeHtml(currentCityInput)}">
                <button type="submit" class="btn-primary px-5 rounded-full text-sm">Find</button>
            </form>

            <div id="city-results" class="space-y-2"></div>
        </div>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#modal-gps-btn")?.addEventListener("click", () => {
                detectBrowserWeather(container, navigate);
                closeModal();
            });

            bodyEl.querySelector("#city-search-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const q = bodyEl.querySelector("#city-search-input")?.value.trim();
                const resEl = bodyEl.querySelector("#city-results");
                if (!q || !resEl) return;

                resEl.innerHTML = `<p class="text-xs muted-text text-center py-2">Searching cities...</p>`;
                try {
                    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`);
                    const json = await r.json();
                    const list = json.results || [];
                    if (list.length === 0) {
                        resEl.innerHTML = `<p class="text-xs muted-text text-center py-2">No cities found. Try another spelling.</p>`;
                        return;
                    }
                    resEl.innerHTML = list.map((c, i) => `
                        <button type="button" data-city-idx="${i}" class="subtle-card gaze-target w-full text-left px-4 py-2.5 transition-all">
                            <p class="text-sm font-bold">${escapeHtml(c.name)}</p>
                            <p class="text-xs muted-text">${escapeHtml([c.admin1, c.country].filter(Boolean).join(", "))}</p>
                        </button>
                    `).join("");

                    resEl.querySelectorAll("[data-city-idx]").forEach((btn) => {
                        btn.addEventListener("click", async () => {
                            const picked = list[Number(btn.dataset.cityIdx)];
                            if (!picked) return;
                            const label = picked.admin1 && picked.country_code === "US"
                                ? `${picked.name}, ${picked.admin1}`
                                : picked.name;
                            state.weather = null;
                            lastWeatherFetchKey = "";
                            await saveUserPrefs({
                                weatherCity: label,
                                weatherLat: picked.latitude,
                                weatherLon: picked.longitude
                            });
                            closeModal();
                            showToast(`Weather set to ${label}`, "success");
                            maybeFetchWeather(container, navigate);
                        });
                    });
                } catch (_) {
                    resEl.innerHTML = `<p class="text-xs text-rose-400 text-center py-2">Could not search right now.</p>`;
                }
            });
        }
    });
}

function detectBrowserWeather(container, navigate) {
    if (!navigator.geolocation) {
        showToast("Browser location not supported. Please set your city manually.", "warning");
        openWeatherCityModal(container, navigate);
        return;
    }
    showToast("Detecting your exact city...", "info");
    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(5));
            const lon = Number(pos.coords.longitude.toFixed(5));
            const accuracyMeters = Number(pos.coords.accuracy) || 0;
            const realCityName = await resolveCityNameFromCoords(lat, lon);
            state.weather = null;
            lastWeatherFetchKey = "";
            await saveUserPrefs({
                weatherCity: realCityName,
                weatherLat: lat,
                weatherLon: lon
            });
            if (accuracyMeters > 5000) {
                showToast(`Set to ${realCityName} (approximate desktop IP location — use Search City to pin your exact town)`, "info");
            } else {
                showToast(`Weather updated for ${realCityName}`, "success");
            }
            maybeFetchWeather(container, navigate);
        },
        () => {
            showToast("Location permission denied. You can search for your city instead.", "warning");
            openWeatherCityModal(container, navigate);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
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
// WIDGET ROUTER & SHELL (4 WIDTHS + GLASS TINT + LONG-PRESS DRAG)
// ============================================================================

function renderWidgetShell(widgetCfg, ctx) {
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
    let actionLink = { label: "Open →", view: "home" };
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
            contentHtml = renderTimeProjectsMonographWidget(ctx);
            actionLink = { label: "More Studio →", view: "more" };
            break;
        case "home_vehicle":
            contentHtml = renderHomeVehicleWatchWidget(ctx.todayISO);
            actionLink = { label: "Home & Chores →", view: "household" };
            break;
        case "pet_studio": {
            const petHtml = renderPetCarePassWidget();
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
            actionLink = { label: "Dates →", view: "calendar" };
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
                        <span class="dash-drag-grip text-[11px] muted-text opacity-50 select-none" title="Press &amp; hold to drag card">⋮⋮</span>
                        ${actionLink.drawer
                            ? `<button type="button" data-dash-drawer="${actionLink.drawer}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
                            : `<button type="button" data-dash-nav="${actionLink.view}" class="text-xs font-bold accent-gradient-text hover:underline">${actionLink.label}</button>`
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
// SIGNATURE CARD 1: MONEY — FROSTED SPATIAL GLASS APPLE WALLET DECK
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
        const rel = (passIdx - activeWalletPassIdx + 3) % 3;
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
                            class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${p.idx === activeWalletPassIdx ? "btn-primary" : "muted-text hover:text-current"}"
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
// SIGNATURE CARD 2: BABY & LITTLE LIVE CARE — SINGLE HEADER + 3D CAROUSEL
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
        const diff = (idx - activeBabyWheelIdx + 4) % 4;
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
                            class="h-1.5 rounded-full transition-all cursor-pointer ${s.idx === activeBabyWheelIdx ? "w-5 bg-pink-500" : "w-1.5 bg-black/20 dark:bg-white/25"}"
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
// SIGNATURE CARD 4: KITCHEN PULSE — KAWAII PANTRY SHELF STRIP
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
    const shelfItems = scoredPantry.slice(0, 8);

    return `
        <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-2.5 py-0.5 rounded-full font-extrabold ${expiringCount > 0 ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300"}">
                        ${expiringCount > 0 ? `⏳ ${expiringCount} Expiring Soon` : `✨ ${pantry.length} Fresh Items`}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full subtle-card font-bold">
                        🛒 ${unboughtGroceries.length} To Buy
                    </span>
                </div>
            </div>

            ${shelfItems.length === 0 ? `
                <div class="subtle-card p-5 text-center text-xs muted-text">
                    Add food items in Meals → Food Inventory to see your Kawaii Pantry Shelf here.
                </div>
            ` : `
                <div class="kitchen-shelf-strip">
                    ${shelfItems.map(({ item, badge, badgeCls }) => `
                        <button type="button" data-dash-nav="meals" class="kitchen-shelf-item subtle-card p-2.5 text-center flex flex-col items-center gap-1.5 cursor-pointer">
                            ${renderProductIcon(item.productIcon || item.name, { category: item.category, size: "md" })}
                            <p class="text-[11px] font-extrabold truncate w-full">${escapeHtml(item.name)}</p>
                            <span class="${badgeCls} !text-[9.5px] !py-0.2 !px-2">${escapeHtml(badge)}</span>
                        </button>
                    `).join("")}
                </div>
            `}

            ${unboughtGroceries.length > 0 ? `
                <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t app-border">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Next Up:</span>
                    ${unboughtGroceries.slice(0, 4).map((g) => `
                        <span class="inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full subtle-card text-[10.5px] font-bold">
                            ${renderProductIcon(g.productIcon || g.name, { category: g.category, size: "xs" })}
                            <span class="truncate max-w-[95px]">${escapeHtml(g.name)}</span>
                        </span>
                    `).join("")}
                </div>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 5: TIME & PROJECTS STUDIO — MONOGRAPH MINI-GRID
// ============================================================================

function renderTimeProjectsMonographWidget({ weekId }) {
    const extras = state.extras || [];

    const monday = new Date(weekId + "T00:00:00");
    const weekDates = [];
    for (let i = 0; i < 7; i++) {
        const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
        weekDates.push(getTodayISO(dt));
    }

    const timeEntries = extras.filter((e) =>
        e.recordType === "time" || e.moduleType === "time" || e.kind === "time" || e.type === "time"
    );

    const hoursByDay = weekDates.map((iso) => {
        const hrs = timeEntries
            .filter((t) => (t.date || "").slice(0, 10) === iso)
            .reduce((sum, t) => {
                if (Number(t.hours) > 0) return sum + Number(t.hours);
                if (Number(t.durationMins) > 0) return sum + Number(t.durationMins) / 60;
                if (Number(t.minutes) > 0) return sum + Number(t.minutes) / 60;
                return sum;
            }, 0);
        return Math.round(hrs * 10) / 10;
    });

    const totalWeekHrs = Math.round(hoursByDay.reduce((s, h) => s + h, 0) * 10) / 10;
    const maxDayHrs = Math.max(4, ...hoursByDay);
    const todayISO = getTodayISO();

    const activeProjects = [
        ...extras.filter((e) => e.recordType === "project" || e.moduleType === "project"),
        ...(state.homeItems || []).filter((h) => h.recordType === "project")
    ]
        .filter((p) => !p.completed && (Number(p.progress) || 0) < 100)
        .slice(0, 3);

    return `
        <div class="space-y-3.5">
            <div class="subtle-card p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">⏱️ Week Hours (Mon–Sun)</span>
                    <span class="font-display text-sm font-extrabold text-indigo-600 dark:text-indigo-300">${totalWeekHrs}h logged</span>
                </div>
                <div class="mono-bars-wrap">
                    ${weekDates.map((iso, i) => {
                        const h = hoursByDay[i];
                        const pct = h > 0 ? Math.max(14, Math.min(100, Math.round((h / maxDayHrs) * 100))) : 8;
                        const isToday = iso === todayISO;
                        return `
                            <div class="mono-bar-col">
                                <span class="text-[9px] font-extrabold ${isToday ? "text-indigo-500" : "muted-text"}">${h > 0 ? `${h}h` : ""}</span>
                                <div class="mono-bar-track">
                                    <div class="mono-bar-fill ${isToday ? "is-today" : ""}" style="height:${pct}%;"></div>
                                </div>
                                <span class="text-[9.5px] font-extrabold ${isToday ? "text-indigo-500" : "muted-text"}">${DAY_SHORT_LABELS[i]}</span>
                            </div>
                        `;
                    }).join("")}
                </div>
            </div>

            ${activeProjects.length > 0 ? `
                <div class="space-y-2">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🛠️ Active Projects (${activeProjects.length})</p>
                    ${activeProjects.map((p) => {
                        const prog = Math.min(100, Math.max(0, Number(p.progress) || 0));
                        return `
                            <div class="space-y-1">
                                <div class="flex justify-between text-xs font-bold">
                                    <span class="truncate pr-2">${escapeHtml(p.title || p.name || "Project")}</span>
                                    <span class="muted-text">${prog}%</span>
                                </div>
                                <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div class="h-full rounded-full" style="width:${prog}%; background: linear-gradient(90deg, #6366f1, #38bdf8);"></div>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : `
                <p class="text-[11px] muted-text text-center">Track work hours &amp; personal projects inside <strong>More Modules</strong>.</p>
            `}
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 6: HOME & VEHICLE WATCH — DUAL-COLUMN STATUS BOARD
// ============================================================================

function renderHomeVehicleWatchWidget(todayISO) {
    const chores = (state.homeItems || [])
        .filter((h) => h.recordType === "chore" && !h.completed)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
        .slice(0, 4);

    const vehicleReminders = (state.reminders || [])
        .filter((r) => !r.completed && (r.type === "vehicle" || r.type === "home_maint"))
        .map((r) => ({
            title: r.title || "Maintenance",
            date: r.date || "",
            daysLeft: getDaysFromToday(r.date),
            icon: r.type === "vehicle" ? "🚗" : "🔧"
        }));

    const homeMaint = (state.homeItems || [])
        .filter((h) => h.recordType === "maintenance" && !h.completed)
        .map((h) => ({
            title: h.title || h.name || "Home Maintenance",
            date: h.nextDue || h.dueDate || "",
            daysLeft: getDaysFromToday(h.nextDue || h.dueDate),
            icon: "🔧"
        }));

    const vehicleExtras = (state.extras || [])
        .filter((e) => e.recordType === "vehicle" || e.moduleType === "vehicle")
        .map((v) => ({
            title: v.nextService || v.service || v.title || v.name || "Vehicle Check",
            date: v.nextServiceDate || v.dueDate || v.registrationDue || "",
            daysLeft: getDaysFromToday(v.nextServiceDate || v.dueDate || v.registrationDue),
            icon: "🚗"
        }));

    const maintList = [...vehicleExtras, ...vehicleReminders, ...homeMaint]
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
                                <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/45 dark:bg-black/20 text-xs">
                                    <span class="font-bold truncate">${m.icon} ${escapeHtml(m.title)}</span>
                                    <span class="text-[10px] font-extrabold px-2 py-0.2 rounded-full flex-shrink-0 ${urgent ? "bg-rose-500/20 text-rose-500" : "app-pill"}">${escapeHtml(tag)}</span>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 7: PET CARE PASS — PLAYFUL PAW PASS
// ============================================================================

function renderPetCarePassWidget() {
    const petProfiles = getPetProfilesForDash();
    const petExtras = (state.extras || []).filter((e) => e.recordType === "pet" || e.moduleType === "pet");
    if (petProfiles.length === 0 && petExtras.length === 0) return "";

    const pet = petProfiles[0] || null;
    const petTasks = (state.tasks || [])
        .filter((t) => !t.completed && (t.category === "Pet" || (pet && t.profileId === pet.id)))
        .slice(0, 3);

    return `
        <div class="space-y-3">
            <div class="subtle-card p-3.5 flex items-center gap-3" style="background: linear-gradient(145deg, rgba(251,146,60,0.16), rgba(244,114,182,0.10));">
                ${pet
                    ? renderAnimatedAvatar(pet.avatar || "chibi-puppy", { size: "md", photoUrl: pet.photoUrl || "", name: pet.name })
                    : renderProductIcon("pet", { size: "md" })
                }
                <div class="min-w-0 flex-1">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-300">🐾 Paw Pass</p>
                    <p class="font-display text-base font-extrabold truncate">${escapeHtml(pet ? pet.name : `${petExtras.length} Pet Record${petExtras.length === 1 ? "" : "s"}`)}</p>
                    <p class="text-[11px] muted-text truncate">
                        ${petProfiles.length > 1 ? `+${petProfiles.length - 1} more pet${petProfiles.length > 2 ? "s" : ""}` : (pet?.notes || "Happy & cared for today")}
                    </p>
                </div>
            </div>

            ${petTasks.length > 0 ? `
                <div class="space-y-1.5">
                    ${petTasks.map((t) => `
                        <div class="subtle-card px-3 py-2 flex items-center gap-2 text-xs">
                            <input type="checkbox" class="app-checkbox dash-task-toggle !w-4 !h-4" data-task-id="${escapeHtml(t.id)}">
                            <span class="font-bold truncate flex-1">${escapeHtml(t.title || t.text)}</span>
                            ${t.time ? `<span class="text-[10px] muted-text">${escapeHtml(formatTime12h(t.time))}</span>` : ""}
                        </div>
                    `).join("")}
                </div>
            ` : `
                <p class="text-xs muted-text text-center py-1">No pending pet tasks right now — tap <strong>Pet Care →</strong> to log walks, meals, or vet visits.</p>
            `}
        </div>
    `;
}

// ============================================================================
// SIGNATURE CARD 8: LIVE ROTATING 2 MEMORIES + 2 PINNED NOTES SCRAPBOOK
// ============================================================================

function getScrapbookPools() {
    const memories = Array.isArray(state.timeline) ? state.timeline : [];
    const visibleNotes = (state.notes || []).filter((n) => n.recordType !== "vault" && !n.isVault);
    const pinnedFirst = [
        ...visibleNotes.filter((n) => n.pinned),
        ...visibleNotes.filter((n) => !n.pinned)
    ];
    return { memories, notes: pinnedFirst };
}

function pickRotatingPair(list, offset) {
    if (!Array.isArray(list) || list.length === 0) return [];
    if (list.length <= 2) return list.slice(0, 2);
    const first = list[offset % list.length];
    const second = list[(offset + 1) % list.length];
    return [first, second];
}

function renderScrapbookInnerMarkup({ animateSwap = false } = {}) {
    const { memories, notes } = getScrapbookPools();
    const shownMemories = pickRotatingPair(memories, memoryRotateOffset);
    const shownNotes = pickRotatingPair(notes, noteRotateOffset);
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
                        ${memories.length > 2 ? `<span>${(memoryRotateOffset % memories.length) + 1}–${((memoryRotateOffset + 1) % memories.length) + 1} / ${memories.length}</span>` : ""}
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${shownMemories.map((mem, idx) => `
                            <button type="button" data-dash-nav="notes" class="polaroid-memory-card ${idx === 0 ? "is-tilt-left" : "is-tilt-right"} text-left cursor-pointer">
                                <div class="polaroid-photo-frame">
                                    ${mem.photoUrl
                                        ? `<img src="${escapeHtml(mem.photoUrl)}" alt="" class="w-full h-full object-cover">`
                                        : `<div class="w-full h-full flex flex-col items-center justify-center gap-1" style="background: ${idx === 0
                                            ? "linear-gradient(135deg, rgba(244,114,182,0.28), rgba(139,92,246,0.26), rgba(56,189,248,0.22))"
                                            : "linear-gradient(135deg, rgba(251,191,36,0.28), rgba(244,114,182,0.24), rgba(16,185,129,0.20))"};">
                                            <span class="text-xl">${escapeHtml(mem.icon || (idx === 0 ? "✨" : "💛"))}</span>
                                            <span class="text-[9px] font-extrabold uppercase tracking-wider opacity-85">${escapeHtml(mem.category || "Memory")}</span>
                                           </div>`
                                    }
                                </div>
                                <p class="font-display text-[11.5px] font-extrabold truncate mt-1.5">${escapeHtml(mem.title || "Cozy Memory")}</p>
                                <p class="text-[9.5px] muted-text truncate">${mem.date ? escapeHtml(formatDateShort(mem.date)) : "Life Timeline"}</p>
                            </button>
                        `).join("")}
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
                        ${notes.length > 2 ? `<span>${(noteRotateOffset % notes.length) + 1}–${((noteRotateOffset + 1) % notes.length) + 1} / ${notes.length}</span>` : ""}
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${shownNotes.map((note, idx) => {
                            const fallbackColor = idx === 0 ? "lavender" : "pink";
                            const colorCls = note.color ? `note-color-${note.color}` : `note-color-${fallbackColor}`;
                            return `
                                <button type="button" data-dash-nav="notes" class="polaroid-note-card note-card ${colorCls} ${idx === 0 ? "is-tilt-right" : "is-tilt-left"} text-left cursor-pointer">
                                    <span class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text">${note.pinned ? "📌 Pinned" : "💌 Note"}</span>
                                    <p class="font-display text-xs font-extrabold mt-0.5 line-clamp-1">${escapeHtml(note.title || "Quick Note")}</p>
                                    <p class="text-[10.5px] secondary-text mt-1 line-clamp-2 leading-snug">${escapeHtml(note.content || note.body || "")}</p>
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
                    title="${scrapbookPaused ? "Resume live rotation" : "Pause live rotation"}"
                >
                    <span class="w-1.5 h-1.5 rounded-full ${scrapbookPaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
                    <span>${scrapbookPaused ? "Paused" : "Live"}</span>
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
            ${alerts.map((a) => `
                <button type="button" data-dash-nav="${escapeHtml(a.targetView || "calendar")}" class="subtle-card gaze-target w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition-all">
                    <span class="flex-shrink-0">${renderKawaiiIcon(a.targetView || "bell", { size: "sm", animate: false })}</span>
                    <div class="flex-1 min-w-0">
                        <p class="text-xs font-bold truncate">${escapeHtml(a.title)}</p>
                        <p class="text-[11px] ${a.severity === "urgent" ? "text-rose-500 font-semibold" : "muted-text"} truncate">${escapeHtml(a.message)}</p>
                    </div>
                </button>
            `).join("")}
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

function renderFamilyWidget(todayISO) {
    const hwSoon = getHomeworkDueSoon(2);
    const choresToday = state.homeItems.filter((h) => h.recordType === "chore" && !h.completed && (!h.dueDate || h.dueDate <= todayISO));

    return `
        <div class="space-y-3.5">
            <div class="flex flex-wrap gap-2">
                ${state.profiles.length === 0
                    ? `<p class="text-xs muted-text">Add family members in People.</p>`
                    : state.profiles.map((p) => {
                        const pStage = resolveLifeStage(p);
                        const stageEmoji = pStage.tier === "baby" ? "🍼" : pStage.tier === "toddler" ? "🧸" : pStage.tier === "senior" ? "🌿" : pStage.tier === "pet" ? "🐾" : "";
                        return `
                            <button type="button" data-dash-profile="${escapeHtml(p.id)}" class="subtle-card gaze-target pl-1.5 pr-3 py-1 rounded-full flex items-center gap-2 transition-all">
                                ${renderAnimatedAvatar(p.avatar, { size: "sm", photoUrl: p.photoUrl || "", name: p.name })}
                                <span class="text-xs font-bold">${escapeHtml(p.name)}${stageEmoji ? ` ${stageEmoji}` : ""}</span>
                            </button>
                        `;
                    }).join("")
                }
            </div>

            ${hwSoon.length > 0 ? `
                <div class="p-3.5 rounded-2xl bg-blue-500/15 border border-blue-400/30 space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-300 flex items-center gap-1.5">
                        ${renderKawaiiIcon("school-work", { size: "xs", animate: false })}
                        <span>Homework &amp; Exams Due Soon</span>
                    </p>
                    ${hwSoon.slice(0, 3).map((item) => {
                        const prof = getProfileById(item.profileId);
                        return `
                            <div class="flex items-center justify-between text-xs">
                                <span class="font-semibold truncate pr-2">${prof ? `${escapeHtml(prof.name)}: ` : ""}${escapeHtml(item.title)}</span>
                                <span class="muted-text flex-shrink-0">${escapeHtml(formatDateShort(item.dueDate))}</span>
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : ""}

            ${choresToday.length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        ${renderKawaiiIcon("household", { size: "xs", animate: false })}
                        <span>Household Chores (${choresToday.length})</span>
                    </p>
                    ${choresToday.slice(0, 3).map((c) => {
                        const assignee = getProfileById(c.assignedTo);
                        return `
                            <div class="subtle-card px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                                <span class="font-semibold truncate">${escapeHtml(c.title || c.name)}</span>
                                ${assignee ? `
                                    <span class="flex items-center gap-1.5 muted-text flex-shrink-0">
                                        ${renderAnimatedAvatar(assignee.avatar, { size: "xs", photoUrl: assignee.photoUrl || "", name: assignee.name, interactive: false })}
                                        <span>${escapeHtml(assignee.name)}</span>
                                    </span>
                                ` : `<span class="muted-text">Anyone</span>`}
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : `<p class="text-xs muted-text">No overdue school items or pending household chores right now.</p>`}
        </div>
    `;
}

function renderEventsWidget() {
    const events = getUpcomingBirthdaysAndEvents(60);
    if (events.length === 0) {
        return `<div class="subtle-card p-5 text-center text-xs muted-text">Add dates of birth in People or anniversaries in Calendar to see countdowns here.</div>`;
    }
    return `
        <div class="space-y-2">
            ${events.slice(0, 5).map((ev) => `
                <div class="subtle-card px-3.5 py-2 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        ${renderKawaiiIcon("calendar", { size: "sm", animate: false })}
                        <div class="min-w-0">
                            <p class="text-xs font-bold truncate">${escapeHtml(ev.title)}</p>
                            <p class="text-[11px] muted-text">${escapeHtml(formatDateShort(ev.date))}</p>
                        </div>
                    </div>
                    <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">
                        ${ev.daysLeft === 0 ? "Today!" : `${ev.daysLeft}d`}
                    </span>
                </div>
            `).join("")}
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

// ============================================================================
// LONG-PRESS DRAG & DROP REORDERING FOR BENTO DASHBOARD CARDS
// ============================================================================

function initDashboardBentoDrag(container) {
    const grid = container.querySelector("#dash-bento-grid");
    const banner = container.querySelector("#dash-bento-reorder-banner");
    if (!grid) return;

    dashDragAbortController = new AbortController();
    const { signal } = dashDragAbortController;

    const HOLD_MS = 380;
    const CANCEL_MOVE_PX = 10;

    let holdTimer = null;
    let pressCard = null;
    let pressPointerId = null;
    let startX = 0;
    let startY = 0;

    let isDragging = false;
    let dragCard = null;
    let dragGhost = null;
    let offsetX = 0;
    let offsetY = 0;
    let dragStartOrder = [];
    let latestClientX = 0;
    let latestClientY = 0;
    let autoScrollRaf = null;
    let suppressClickUntil = 0;

    const getDomWidgetOrder = () =>
        Array.from(grid.querySelectorAll(":scope > .dash-widget-card[data-widget-id]"))
            .map((el) => el.dataset.widgetId)
            .filter(Boolean);

    const clearHold = () => {
        if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
        }
        if (pressCard) pressCard.classList.remove("is-hold-pressing");
    };

    const stopAutoScroll = () => {
        if (autoScrollRaf !== null) {
            cancelAnimationFrame(autoScrollRaf);
            autoScrollRaf = null;
        }
    };

    const updateGhostAndReorder = (clientX, clientY) => {
        if (!isDragging || !dragCard || !dragGhost) return;
        latestClientX = clientX;
        latestClientY = clientY;

        dragGhost.style.left = `${clientX - offsetX}px`;
        dragGhost.style.top = `${clientY - offsetY}px`;

        const under = document.elementFromPoint(clientX, clientY);
        const targetCard = under?.closest?.(".dash-widget-card[data-widget-id]");
        if (!targetCard || targetCard === dragCard || targetCard.parentElement !== grid) return;

        const cards = Array.from(grid.querySelectorAll(":scope > .dash-widget-card[data-widget-id]"));
        const dragIdx = cards.indexOf(dragCard);
        const targetIdx = cards.indexOf(targetCard);
        if (dragIdx < 0 || targetIdx < 0 || dragIdx === targetIdx) return;

        if (dragIdx < targetIdx) {
            grid.insertBefore(dragCard, targetCard.nextElementSibling);
        } else {
            grid.insertBefore(dragCard, targetCard);
        }
    };

    const autoScrollLoop = () => {
        if (!isDragging) {
            autoScrollRaf = null;
            return;
        }
        const edge = 76;
        const vh = window.innerHeight;
        let dy = 0;
        if (latestClientY < edge) {
            dy = -Math.ceil((edge - latestClientY) / 5);
        } else if (latestClientY > vh - edge) {
            dy = Math.ceil((latestClientY - (vh - edge)) / 5);
        }
        if (dy !== 0) {
            window.scrollBy(0, dy);
            updateGhostAndReorder(latestClientX, latestClientY);
        }
        autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };

    const beginDrag = (card, clientX, clientY) => {
        clearHold();
        isDragging = true;
        dragCard = card;
        dragStartOrder = getDomWidgetOrder();
        latestClientX = clientX;
        latestClientY = clientY;

        if (navigator.vibrate) {
            try { navigator.vibrate(20); } catch (_) { /* ignore */ }
        }

        const rect = card.getBoundingClientRect();
        offsetX = Math.max(16, Math.min(rect.width - 16, clientX - rect.left));
        offsetY = Math.max(16, Math.min(rect.height - 16, clientY - rect.top));

        dragGhost = card.cloneNode(true);
        dragGhost.removeAttribute("id");
        dragGhost.classList.remove("is-hold-pressing", "stagger-box", "gaze-target");
        dragGhost.classList.add("dash-drag-ghost");
        dragGhost.style.left = `${rect.left}px`;
        dragGhost.style.top = `${rect.top}px`;
        dragGhost.style.width = `${rect.width}px`;
        dragGhost.style.height = `${rect.height}px`;
        document.body.appendChild(dragGhost);

        card.classList.add("is-drag-placeholder");
        grid.classList.add("is-reordering-bento");
        banner?.classList.remove("hidden");

        stopAutoScroll();
        autoScrollRaf = requestAnimationFrame(autoScrollLoop);
    };

    const finishDrag = async ({ cancel = false } = {}) => {
        clearHold();
        stopAutoScroll();
        pressCard = null;
        pressPointerId = null;

        if (!isDragging) return;
        const droppedCard = dragCard;
        isDragging = false;
        dragCard = null;
        suppressClickUntil = Date.now() + 450;

        if (dragGhost) {
            dragGhost.remove();
            dragGhost = null;
        }

        grid.classList.remove("is-reordering-bento");
        banner?.classList.add("hidden");
        droppedCard?.classList.remove("is-drag-placeholder");

        if (cancel) {
            const byId = new Map(
                Array.from(grid.querySelectorAll(":scope > .dash-widget-card[data-widget-id]")).map((el) => [el.dataset.widgetId, el])
            );
            dragStartOrder.forEach((id) => {
                const el = byId.get(id);
                if (el) grid.appendChild(el);
            });
            return;
        }

        const nextDomOrder = getDomWidgetOrder();
        const changed = nextDomOrder.some((id, idx) => id !== dragStartOrder[idx]);

        if (droppedCard) {
            droppedCard.classList.remove("just-reordered");
            void droppedCard.offsetWidth;
            droppedCard.classList.add("just-reordered");
            setTimeout(() => droppedCard.classList.remove("just-reordered"), 450);
        }

        if (changed) {
            const fullConfig = getNormalizedWidgetsConfig();
            const byId = new Map(fullConfig.map((w) => [w.id, w]));
            const nextConfig = [];
            const seen = new Set();

            nextDomOrder.forEach((id) => {
                if (byId.has(id) && !seen.has(id)) {
                    nextConfig.push(byId.get(id));
                    seen.add(id);
                }
            });
            fullConfig.forEach((w) => {
                if (!seen.has(w.id)) {
                    nextConfig.push(w);
                    seen.add(w.id);
                }
            });

            await saveLayoutForActivePreset(nextConfig);
            const activeLabel = DASHBOARD_PRESETS[state.userPrefs.dashboardPreset || "personal"]?.label || "Preset";
            showToast(`Saved ${activeLabel} order!`, "success");
        }
    };

    grid.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil || isDragging) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, { capture: true, signal });

    grid.addEventListener("contextmenu", (e) => {
        if (e.target.closest(".dash-widget-header, .dash-drag-grip")) {
            e.preventDefault();
        }
    }, { signal });

    grid.addEventListener("pointerdown", (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
        if (e.target.closest("input, textarea, select, option, a")) return;
        const card = e.target.closest(".dash-widget-card[data-widget-id]");
        if (!card || card.parentElement !== grid) return;

        clearHold();
        pressCard = card;
        pressPointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        card.classList.add("is-hold-pressing");

        holdTimer = setTimeout(() => {
            if (pressCard === card) {
                beginDrag(card, startX, startY);
            }
        }, HOLD_MS);
    }, { signal });

    window.addEventListener("pointermove", (e) => {
        if (isDragging) {
            updateGhostAndReorder(e.clientX, e.clientY);
            return;
        }
        if (holdTimer && pressCard && e.pointerId === pressPointerId) {
            if (Math.hypot(e.clientX - startX, e.clientY - startY) > CANCEL_MOVE_PX) {
                clearHold();
                pressCard = null;
                pressPointerId = null;
            }
        }
    }, { passive: true, signal });

    window.addEventListener("touchmove", (e) => {
        if (!isDragging || !e.touches?.length) return;
        e.preventDefault();
        updateGhostAndReorder(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false, signal });

    window.addEventListener("pointerup", () => {
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("pointercancel", (e) => {
        if (isDragging && e.pointerType === "touch") return;
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("touchend", () => {
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("touchcancel", () => {
        if (isDragging) finishDrag({ cancel: false });
        else { clearHold(); pressCard = null; pressPointerId = null; }
    }, { signal });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isDragging) finishDrag({ cancel: true });
    }, { signal });
}

// ============================================================================
// EXPERT CUSTOMIZE SPATIAL BENTO GRID MODAL
// ============================================================================

function openCustomizeDashboardModal(container, navigate) {
    const activePreset = state.userPrefs.dashboardPreset || "personal";
    const presetMeta = DASHBOARD_PRESETS[activePreset] || DASHBOARD_PRESETS.personal;

    let working = JSON.parse(JSON.stringify(getNormalizedWidgetsConfig(activePreset)));
    let workingGrid = { ...getDashboardGridSettings() };
    let filterMode = "all"; // "all" | "visible" | "hidden"

    const renderLiveBlueprint = (bodyEl) => {
        const bpEl = bodyEl.querySelector("#bento-live-blueprint");
        const countEl = bodyEl.querySelector("#bento-visible-count");
        if (!bpEl) return;

        const vis = working.filter((w) => w.visible);
        if (countEl) countEl.textContent = `${vis.length} / ${working.length} active`;

        if (vis.length === 0) {
            bpEl.innerHTML = `<p class="text-[11px] muted-text text-center py-2 w-full">No visible cards — toggle cards on below.</p>`;
            return;
        }

        bpEl.innerHTML = vis.map((w) => {
            const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
            const cols = COLS_BY_SIZE[w.size] || 6;
            const sizeMeta = WIDGET_SIZE_OPTIONS.find((s) => s.id === w.size) || WIDGET_SIZE_OPTIONS[1];
            const tintCls = w.tint && w.tint !== "default" ? `bento-bp-tint-${w.tint}` : "";
            return `
                <div class="bento-bp-chip ${tintCls}" style="grid-column: span ${cols} / span ${cols};" title="${escapeHtml(def?.title || w.id)} (${sizeMeta.label})">
                    <span class="truncate font-extrabold">${escapeHtml(def?.icon || "✨")} ${escapeHtml((def?.title || w.id).split(" ")[0])}</span>
                    <span class="opacity-75 font-bold flex-shrink-0">${sizeMeta.short}</span>
                </div>
            `;
        }).join("");
    };

    const renderList = (bodyEl) => {
        const listEl = bodyEl.querySelector("#custom-widgets-list");
        if (!listEl) return;

        renderLiveBlueprint(bodyEl);

        const indexed = working
            .map((w, idx) => ({ w, idx }))
            .filter(({ w }) => filterMode === "all" || (filterMode === "visible" ? w.visible : !w.visible));

        if (indexed.length === 0) {
            listEl.innerHTML = `<p class="text-xs muted-text text-center py-6">No cards match this filter.</p>`;
            return;
        }

        listEl.innerHTML = indexed.map(({ w, idx }) => {
            const def = DASHBOARD_WIDGETS.find((d) => d.id === w.id);
            const kwIcon = WIDGET_KW_ICON[w.id] || "sparkles";
            const sizeMeta = WIDGET_SIZE_OPTIONS.find((s) => s.id === w.size) || WIDGET_SIZE_OPTIONS[1];

            return `
                <div class="bento-custom-row subtle-card p-3 space-y-2.5 ${w.visible ? "" : "opacity-65"}" data-w-idx="${idx}">
                    <div class="flex items-start justify-between gap-2.5">
                        <label class="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                            <input type="checkbox" class="app-checkbox w-vis-cb mt-0.5 flex-shrink-0" ${w.visible ? "checked" : ""}>
                            <span class="w-8 h-8 rounded-full subtle-card inline-flex items-center justify-center flex-shrink-0">
                                ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                            </span>
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-xs sm:text-sm font-extrabold truncate">${escapeHtml(def?.title || w.id)}</span>
                                    ${def?.styleTag ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full app-pill">${escapeHtml(def.styleTag)}</span>` : ""}
                                </div>
                                ${def?.desc ? `<p class="text-[11px] muted-text mt-0.5 leading-snug">${escapeHtml(def.desc)}</p>` : ""}
                            </div>
                        </label>

                        <div class="flex items-center gap-1 flex-shrink-0">
                            <button type="button" class="w-up-btn icon-btn w-7 h-7 rounded-full text-xs font-bold" ${idx === 0 ? "disabled" : ""} title="Move Up">↑</button>
                            <button type="button" class="w-down-btn icon-btn w-7 h-7 rounded-full text-xs font-bold" ${idx === working.length - 1 ? "disabled" : ""} title="Move Down">↓</button>
                        </div>
                    </div>

                    <!-- Expert Width & Glass Tint Controls -->
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                        <div class="flex items-center gap-1 flex-wrap">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text mr-0.5">Width:</span>
                            ${WIDGET_SIZE_OPTIONS.map((opt) => `
                                <button
                                    type="button"
                                    data-set-size="${opt.id}"
                                    title="${escapeHtml(opt.label)} — ${escapeHtml(opt.desc)}"
                                    class="bento-size-pill ${w.size === opt.id ? "active" : ""}"
                                >${escapeHtml(opt.short)}</button>
                            `).join("")}
                            <span class="text-[10px] muted-text ml-1 hidden sm:inline">${escapeHtml(sizeMeta.desc)}</span>
                        </div>

                        <div class="flex items-center gap-1.5">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Tint:</span>
                            ${WIDGET_TINT_OPTIONS.map((t) => `
                                <button
                                    type="button"
                                    data-set-tint="${t.id}"
                                    title="${escapeHtml(t.label)} glass tint"
                                    class="bento-tint-dot ${(w.tint || "default") === t.id ? "active" : ""}"
                                    style="background:${t.swatch};"
                                ></button>
                            `).join("")}
                        </div>
                    </div>
                </div>
            `;
        }).join("");

        listEl.querySelectorAll("[data-w-idx]").forEach((row) => {
            const idx = Number(row.dataset.wIdx);
            row.querySelector(".w-vis-cb")?.addEventListener("change", (e) => {
                working[idx].visible = e.target.checked;
                renderList(bodyEl);
            });
            row.querySelectorAll("[data-set-size]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    working[idx].size = btn.dataset.setSize;
                    renderList(bodyEl);
                });
            });
            row.querySelectorAll("[data-set-tint]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    working[idx].tint = btn.dataset.setTint;
                    renderList(bodyEl);
                });
            });
            row.querySelector(".w-up-btn")?.addEventListener("click", () => {
                if (idx === 0) return;
                [working[idx - 1], working[idx]] = [working[idx], working[idx - 1]];
                renderList(bodyEl);
            });
            row.querySelector(".w-down-btn")?.addEventListener("click", () => {
                if (idx >= working.length - 1) return;
                [working[idx + 1], working[idx]] = [working[idx], working[idx + 1]];
                renderList(bodyEl);
            });
        });
    };

    openModal(`Customize Spatial Bento — ${presetMeta.label}`, `
        <div class="space-y-4">
            <!-- Saved Per-Preset Info + Grid Density & Top Cards Controls -->
            <div class="subtle-card p-3.5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p class="text-xs font-extrabold">Editing "${escapeHtml(presetMeta.label)}" Preset Layout</p>
                        <p class="text-[11px] muted-text">Changes save specifically to <strong>${escapeHtml(presetMeta.label)}</strong> so switching presets never resets your custom layout.</p>
                    </div>
                    <span id="bento-visible-count" class="text-[10.5px] font-extrabold px-2.5 py-1 rounded-full app-pill flex-shrink-0"></span>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t app-border">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Grid Density:</span>
                        ${[
                            { id: "cozy",     label: "Cozy" },
                            { id: "balanced", label: "Balanced" },
                            { id: "compact",  label: "Compact" }
                        ].map((d) => `
                            <button type="button" data-grid-density="${d.id}" class="bento-size-pill ${workingGrid.density === d.id ? "active" : ""}">${d.label}</button>
                        `).join("")}
                    </div>

                    <label class="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input type="checkbox" id="bento-show-top-metrics" class="app-checkbox !w-4 !h-4" ${workingGrid.showTopMetrics ? "checked" : ""}>
                        <span>Show Top 4 3D Cards</span>
                    </label>
                </div>
            </div>

            <!-- Live 12-Column Desktop Row Blueprint -->
            <div class="subtle-card p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Live 12-Column Desktop Blueprint</span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" id="bento-auto-balance-btn" class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full app-pill hover:brightness-110 cursor-pointer" title="Automatically balance card widths so every row fills 12 columns cleanly">✨ Auto-Balance Rows</button>
                        <button type="button" id="bento-show-all-btn" class="text-[10.5px] font-bold px-2 py-0.5 rounded-full subtle-card hover:bg-white/25 cursor-pointer">Show All</button>
                    </div>
                </div>
                <div id="bento-live-blueprint" class="bento-blueprint-grid"></div>
            </div>

            <!-- Filter Pills -->
            <div class="flex items-center justify-between gap-2">
                <div class="inline-flex items-center gap-1 p-1 rounded-full subtle-card text-[11px] font-bold">
                    <button type="button" data-bento-filter="all" class="px-3 py-1 rounded-full btn-primary">All (${working.length})</button>
                    <button type="button" data-bento-filter="visible" class="px-3 py-1 rounded-full muted-text">Visible</button>
                    <button type="button" data-bento-filter="hidden" class="px-3 py-1 rounded-full muted-text">Hidden</button>
                </div>
                <span class="text-[10.5px] muted-text hidden sm:inline">Tip: You can also press &amp; drag cards directly on Home</span>
            </div>

            <!-- Card Rows -->
            <div id="custom-widgets-list" class="space-y-2.5 max-h-[42vh] overflow-y-auto custom-scroll pr-1"></div>

            <!-- Footer Actions -->
            <div class="flex flex-wrap gap-2.5 pt-2 border-t app-border">
                <button type="button" id="reset-widgets-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Reset ${escapeHtml(presetMeta.label)} Default</button>
                <button type="button" id="save-widgets-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save ${escapeHtml(presetMeta.label)} Layout</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-2xl",
        onMount: (bodyEl) => {
            renderList(bodyEl);

            bodyEl.querySelectorAll("[data-grid-density]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    workingGrid.density = btn.dataset.gridDensity || "balanced";
                    bodyEl.querySelectorAll("[data-grid-density]").forEach((b) =>
                        b.classList.toggle("active", b.dataset.gridDensity === workingGrid.density)
                    );
                });
            });

            bodyEl.querySelector("#bento-show-top-metrics")?.addEventListener("change", (e) => {
                workingGrid.showTopMetrics = e.target.checked;
            });

            bodyEl.querySelectorAll("[data-bento-filter]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    filterMode = btn.dataset.bentoFilter || "all";
                    bodyEl.querySelectorAll("[data-bento-filter]").forEach((b) => {
                        const act = b.dataset.bentoFilter === filterMode;
                        b.className = `px-3 py-1 rounded-full ${act ? "btn-primary" : "muted-text"}`;
                    });
                    renderList(bodyEl);
                });
            });

            bodyEl.querySelector("#bento-auto-balance-btn")?.addEventListener("click", () => {
                working = autoBalanceVisibleRows(working);
                renderList(bodyEl);
                showToast("Rows auto-balanced to clean 12-column spans!", "info");
            });

            bodyEl.querySelector("#bento-show-all-btn")?.addEventListener("click", () => {
                working = working.map((w) => ({ ...w, visible: true }));
                renderList(bodyEl);
            });

            bodyEl.querySelector("#reset-widgets-btn")?.addEventListener("click", () => {
                const defaultPreset = DASHBOARD_PRESETS[activePreset] || DASHBOARD_PRESETS.personal;
                working = normalizeWidgetsList(defaultPreset.widgets, activePreset);
                workingGrid = { density: "balanced", showTopMetrics: true };
                bodyEl.querySelectorAll("[data-grid-density]").forEach((b) =>
                    b.classList.toggle("active", b.dataset.gridDensity === "balanced")
                );
                const topCb = bodyEl.querySelector("#bento-show-top-metrics");
                if (topCb) topCb.checked = true;
                renderList(bodyEl);
                showToast(`Restored default ${presetMeta.label} layout (tap Save to apply)`, "info");
            });

            bodyEl.querySelector("#save-widgets-btn")?.addEventListener("click", async () => {
                await saveLayoutForActivePreset(working, {
                    dashboardGridSettings: { ...workingGrid }
                });
                closeModal();
                showToast(`Saved custom "${presetMeta.label}" Bento layout!`, "success");
                renderDashboard(container, navigate, { animate: false });
            });
        }
    });
}

function toggleSevenDayForecast(container, forceState = null) {
    isForecastExpanded = forceState !== null ? forceState : !isForecastExpanded;
    const drawer = container.querySelector("#weather-forecast-drawer");
    const chevron = container.querySelector("#weather-7day-chevron");
    const btn = container.querySelector("#weather-7day-toggle-btn");
    drawer?.classList.toggle("is-open", isForecastExpanded);
    if (chevron) chevron.textContent = isForecastExpanded ? "▴" : "▾";
    if (btn) btn.setAttribute("aria-expanded", isForecastExpanded ? "true" : "false");
}

function bindWeatherCardButtons(container, navigate) {
    container.querySelector("#weather-detect-btn")?.addEventListener("click", () => detectBrowserWeather(container, navigate));
    container.querySelector("#weather-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
    container.querySelector("#forecast-change-loc-btn")?.addEventListener("click", () => openWeatherCityModal(container, navigate));
    container.querySelector("#weather-7day-toggle-btn")?.addEventListener("click", () => toggleSevenDayForecast(container));
    container.querySelector("#forecast-close-btn")?.addEventListener("click", () => toggleSevenDayForecast(container, false));
}

function syncWalletDeckDOM(root) {
    if (!root) return;
    root.querySelectorAll(".wallet-pass-card[data-wallet-pass]").forEach((card) => {
        const idx = Number(card.dataset.walletPass);
        const rel = (idx - activeWalletPassIdx + 3) % 3;
        card.classList.toggle("is-front", rel === 0);
        card.classList.toggle("is-mid", rel === 1);
        card.classList.toggle("is-back", rel === 2);
    });
    root.querySelectorAll(".wallet-deck-tabs [data-wallet-pass]").forEach((btn) => {
        const active = Number(btn.dataset.walletPass) === activeWalletPassIdx;
        btn.className = `px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${active ? "btn-primary" : "muted-text hover:text-current"}`;
    });
}

function syncBabyWheelDOM(root) {
    if (!root) return;
    root.querySelectorAll(".baby-wheel-card[data-baby-wheel-idx]").forEach((card) => {
        const idx = Number(card.dataset.babyWheelIdx);
        const diff = (idx - activeBabyWheelIdx + 4) % 4;
        card.classList.toggle("is-center", diff === 0);
        card.classList.toggle("is-right", diff === 1);
        card.classList.toggle("is-left", diff === 3);
        card.classList.toggle("is-back", diff === 2);
    });
    root.querySelectorAll("[data-baby-wheel-dot]").forEach((dot) => {
        const active = Number(dot.dataset.babyWheelDot) === activeBabyWheelIdx;
        dot.className = `h-1.5 rounded-full transition-all cursor-pointer ${active ? "w-5 bg-pink-500" : "w-1.5 bg-black/20 dark:bg-white/25"}`;
    });
}

function bindDashboardEvents(container, navigate, { todayISO, weekId, dayKey, primaryProfile, waterGoal, babyProfile, activeNap }) {
    // 1. Long-Press Drag & Drop Reorder for All Dashboard Bento Cards
    initDashboardBentoDrag(container);

    // 2. Live Nap Timer Ticker on Hero Banner while on Home
    if (babyProfile && activeNap?.running) {
        dashNapTickerInterval = setInterval(() => {
            if (state.activeView !== "home") {
                stopDashTimersAndDrag();
                return;
            }
            const live = getActiveNapState(babyProfile);
            const chip = document.getElementById("dash-hero-nap-chip");
            if (chip && live.running) {
                chip.textContent = `${babyProfile.name} Napping ${fmtMMSS(live.elapsedSec)}`;
            }
        }, 1000);
    }

    // 3. Live Rotating 2+2 Memories & Pinned Notes Scrapbook
    const scrapbookRoot = container.querySelector("#dash-scrapbook-root");
    const scrapbookStage = container.querySelector("#dash-scrapbook-stage");
    const refreshScrapbookStage = (animateSwap = true) => {
        if (!scrapbookStage) return;
        scrapbookStage.innerHTML = renderScrapbookInnerMarkup({ animateSwap });
        scrapbookStage.querySelectorAll("[data-dash-nav]").forEach((btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                navigate(btn.dataset.dashNav);
            });
        });
    };

    const stepScrapbook = (delta) => {
        const { memories, notes } = getScrapbookPools();
        if (memories.length > 2) {
            memoryRotateOffset = (memoryRotateOffset + delta + memories.length) % memories.length;
        }
        if (notes.length > 2) {
            noteRotateOffset = (noteRotateOffset + delta + notes.length) % notes.length;
        }
        refreshScrapbookStage(true);
    };

    scrapbookRoot?.querySelector("#dash-scrapbook-prev")?.addEventListener("click", () => stepScrapbook(-1));
    scrapbookRoot?.querySelector("#dash-scrapbook-next")?.addEventListener("click", () => stepScrapbook(1));
    scrapbookRoot?.querySelector("#dash-scrapbook-toggle-live")?.addEventListener("click", (e) => {
        scrapbookPaused = !scrapbookPaused;
        e.currentTarget.innerHTML = `
            <span class="w-1.5 h-1.5 rounded-full ${scrapbookPaused ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}"></span>
            <span>${scrapbookPaused ? "Paused" : "Live"}</span>
        `;
    });

    if (scrapbookStage) {
        const { memories, notes } = getScrapbookPools();
        if (memories.length > 2 || notes.length > 2) {
            dashScrapbookInterval = setInterval(() => {
                if (state.activeView !== "home") {
                    stopDashTimersAndDrag();
                    return;
                }
                if (document.hidden || scrapbookPaused) return;
                stepScrapbook(1);
            }, 5800);
        }
    }

    // 4. Quick +1 Water Button on 3D Hydration Card
    container.querySelector("#dash-quick-water-plus")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!primaryProfile) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nextVal = await quickIncrementDashboardWater(primaryProfile, weekId, dayKey, waterGoal);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Hydration +1 (${nextVal}/${waterGoal}) 💧`, "success");
        renderDashboard(container, navigate, { animate: false });
    });

    // 5. Apple Wallet Stacked Money Deck Interactions
    const walletRoot = container.querySelector("#dash-money-wallet-root");
    walletRoot?.querySelectorAll("[data-wallet-pass]").forEach((el) => {
        el.addEventListener("click", (e) => {
            e.stopPropagation();
            const nextIdx = Number(el.dataset.walletPass);
            if (!Number.isNaN(nextIdx) && nextIdx !== activeWalletPassIdx) {
                activeWalletPassIdx = nextIdx;
                syncWalletDeckDOM(walletRoot);
            }
        });
    });

    // 6. Baby & Little Live Care 3D Carousel Interactions
    const wheelRoot = container.querySelector("#dash-baby-wheel-root");
    const stepWheel = (delta) => {
        activeBabyWheelIdx = (activeBabyWheelIdx + delta + 4) % 4;
        syncBabyWheelDOM(wheelRoot);
    };
    wheelRoot?.querySelector("#dash-baby-wheel-prev")?.addEventListener("click", () => stepWheel(-1));
    wheelRoot?.querySelector("#dash-baby-wheel-next")?.addEventListener("click", () => stepWheel(1));
    wheelRoot?.querySelectorAll("[data-baby-wheel-idx]").forEach((card) => {
        card.addEventListener("click", () => {
            const idx = Number(card.dataset.babyWheelIdx);
            if (idx === activeBabyWheelIdx) {
                navigate("baby-care");
            } else {
                activeBabyWheelIdx = idx;
                syncBabyWheelDOM(wheelRoot);
            }
        });
    });
    wheelRoot?.querySelectorAll("[data-baby-wheel-dot]").forEach((dot) => {
        dot.addEventListener("click", () => {
            activeBabyWheelIdx = Number(dot.dataset.babyWheelDot) || 0;
            syncBabyWheelDOM(wheelRoot);
        });
    });
    const wheelStage = wheelRoot?.querySelector("#dash-baby-wheel-stage");
    if (wheelStage) {
        let sx = 0;
        let sy = 0;
        wheelStage.addEventListener("touchstart", (e) => {
            if (e.touches.length !== 1) return;
            sx = e.touches[0].clientX;
            sy = e.touches[0].clientY;
        }, { passive: true });
        wheelStage.addEventListener("touchend", (e) => {
            const pt = e.changedTouches?.[0];
            if (!pt) return;
            const dx = pt.clientX - sx;
            const dy = pt.clientY - sy;
            if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                stepWheel(dx < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    // 7. Health Pulse Meds & Pillbox Quick Check-offs
    container.querySelectorAll("[data-dash-take-med]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const med = primaryProfile?.medications?.[Number(btn.dataset.dashTakeMed)];
            if (!med || !primaryProfile) return;
            const rect = btn.getBoundingClientRect();
            await recordMedicationCompletion(med.name, primaryProfile.id, med.dosage || "");
            await evaluateCustomRules("medication_taken", { title: med.name, profileId: primaryProfile.id }, showToast);
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged ${med.name} dose! 💊`, "success");
        });
    });

    container.querySelectorAll("[data-dash-pillbox]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!primaryProfile) return;
            const slotId = btn.dataset.dashPillbox;
            const rect = btn.getBoundingClientRect();
            const nextVal = await toggleDashboardPillboxSlot(primaryProfile, weekId, dayKey, slotId);
            if (nextVal) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked ${slotId} pillbox taken! 💊`, "success");
            }
            renderDashboard(container, navigate, { animate: false });
        });
    });

    // 8. Home & Vehicle Watch Chore Quick Check-off
    container.querySelectorAll(".dash-chore-toggle").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const id = cb.dataset.choreId;
            if (!id || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "home", id), {
                completed: cb.checked,
                completedAt: cb.checked ? new Date().toISOString() : null
            });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
                showToast("Chore completed! ✨", "success");
            }
        });
    });

    // 9. Preset Switcher (Preserves Each Preset's Saved Custom Layout!)
    container.querySelectorAll("[data-preset-key]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const nextKey = btn.dataset.presetKey;
            const preset = DASHBOARD_PRESETS[nextKey];
            if (!preset) return;

            const prevKey = state.userPrefs.dashboardPreset || "personal";
            if (prevKey === nextKey) return;

            const nextPresetLayouts = { ...(state.userPrefs.dashboardPresetLayouts || {}) };

            // Preserve any unsaved custom edits on the preset we are leaving
            if (!Array.isArray(nextPresetLayouts[prevKey]) || nextPresetLayouts[prevKey].length === 0) {
                const currentWidgets = getNormalizedWidgetsConfig(prevKey);
                nextPresetLayouts[prevKey] = currentWidgets;
            }

            const hasSavedTarget = Array.isArray(nextPresetLayouts[nextKey]) && nextPresetLayouts[nextKey].length > 0;
            const targetWidgets = hasSavedTarget
                ? normalizeWidgetsList(nextPresetLayouts[nextKey], nextKey)
                : normalizeWidgetsList(preset.widgets, nextKey);

            await saveUserPrefs({
                dashboardPreset: nextKey,
                dashboardWidgets: targetWidgets,
                dashboardPresetLayouts: nextPresetLayouts
            });

            showToast(
                hasSavedTarget
                    ? `Switched to your saved ${preset.label} Bento`
                    : `Switched to ${preset.label} Bento`,
                "info"
            );
        });
    });

    // 10. Core Navigation & Controls
    container.querySelectorAll("[data-dash-nav]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            if (e.target.closest("#dash-quick-water-plus")) return;
            e.stopPropagation();
            navigate(btn.dataset.dashNav);
        });
    });

    container.querySelectorAll("[data-dash-drawer]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (btn.dataset.dashDrawer === "inbox") openLifeInboxDrawer();
        });
    });

    container.querySelector("#hero-alerts-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        openNotificationsDrawer();
    });
    container.querySelector("#dash-quick-expense-btn")?.addEventListener("click", () => openQuickAddModal("expense"));

    bindWeatherCardButtons(container, navigate);

    container.querySelector("#customize-dashboard-btn")?.addEventListener("click", () => openCustomizeDashboardModal(container, navigate));
    container.querySelector("#empty-customize-btn")?.addEventListener("click", () => openCustomizeDashboardModal(container, navigate));

    container.querySelectorAll("[data-appt-wrapup-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const taskId = btn.dataset.apptWrapupId;
            const task = state.tasks.find((t) => t.id === taskId);
            if (task) openAppointmentWrapUpModal(task);
        });
    });

    container.querySelectorAll("[data-dash-meal-eaten]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
                ? getProfileById(state.activeProfileId)
                : null;
            if (!focusedProfile) return;
            const slotKey = btn.dataset.dashMealEaten;
            const cur = Boolean(state.healthLogs[`${focusedProfile.id}_${weekId}`]?.mealCheckins?.[dayKey]?.[slotKey]);
            const rect = btn.getBoundingClientRect();
            await toggleDashboardMealEaten(focusedProfile.id, weekId, dayKey, slotKey, !cur);
            renderDashboard(container, navigate, { animate: false });
            if (!cur) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked eaten for ${focusedProfile.name}!`, "success");
            }
        });
    });

    container.querySelectorAll(".dash-task-toggle").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const taskId = cb.dataset.taskId;
            const task = state.tasks.find((t) => t.id === taskId);
            if (!task || !state.householdId) return;
            const nextDone = cb.checked;
            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), {
                completed: nextDone,
                completedAt: nextDone ? new Date().toISOString() : null
            });
            if (nextDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
                await evaluateCustomRules("task_completed", {
                    title: task.title || task.text,
                    category: task.category,
                    profileId: task.profileId
                }, showToast);

                if (isAppointmentTask(task)) {
                    openAppointmentWrapUpModal({ ...task, completed: true });
                }
            }
        });
    });

    container.querySelectorAll("[data-habit-toggle]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const habitId = btn.dataset.habitToggle;
            const habit = state.habits.find((h) => h.id === habitId);
            if (!habit || !state.householdId) return;
            const dates = new Set(habit.completedDates || []);
            const wasDone = dates.has(todayISO);
            if (wasDone) dates.delete(todayISO);
            else dates.add(todayISO);

            await updateDoc(householdDocRef(state.householdId, "habits", habitId), {
                completedDates: Array.from(dates).sort()
            });

            if (!wasDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    });

    container.querySelectorAll("[data-dash-profile]").forEach((btn) => {
        btn.addEventListener("click", () => navigate("people"));
    });

    container.querySelector("#dash-inbox-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const inp = container.querySelector("#dash-inbox-input");
        const val = inp?.value.trim();
        if (!val || !state.householdId) return;
        await addDoc(householdCol(state.householdId, "inbox"), {
            title: val,
            notes: "",
            kind: "general",
            isPrivate: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        inp.value = "";
        showToast("Captured to Life Inbox!", "success");
    });
}
