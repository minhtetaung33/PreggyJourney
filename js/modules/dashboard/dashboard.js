// ============================================================================
// NestKnot — Home Dashboard Core, Shared Store & Per-Preset Layout Engine
// Exports: renderDashboard, dashStore, shared dashboard helpers & constants
// ============================================================================

import {
    DASHBOARD_WIDGETS,
    DASHBOARD_PRESETS,
    getDailyHeroTheme,
    getNutritionTargetsForProfile
} from "../../data-catalog.js";

import {
    state,
    saveUserPrefs,
    filterByActiveProfile,
    getPrimaryProfile,
    getProfileById,
    getTodayISO,
    getWeekId,
    getDayKey,
    getDaysFromToday,
    escapeHtml,
    canViewModule,
    canEditModule
} from "../../state.js";

import {
    getOverdueTasks,
    getHomeworkDueSoon
} from "../../rules-engine.js";

import {
    renderKawaiiIcon
} from "../../avatars.js";

import {
    LITTLE_MENU_CATALOG,
    resolveLifeStage,
    hasBabyCareEnabled,
    computeBabyFeedsNutrition,
    formatMilkVolume,
    getDailyMilkTargetOz
} from "../../life-stage.js";

import {
    getActiveNapState
} from "../baby-care/baby-care.js";

import {
    renderHeroSection,
    renderTopMetricsSection,
    renderWidgetShell
} from "./dashboard-detail.js";

import {
    stopDashTimersAndDrag,
    maybeFetchWeather,
    bindHeroImageLoader,
    bindDashboardEvents
} from "./dashboard-creator.js";

// ============================================================================
// SHARED MUTABLE STORE (Persists smoothly across re-renders)
// ============================================================================

export const dashStore = {
    isFetchingWeather: false,
    lastWeatherFetchKey: "",
    isForecastExpanded: false,
    weatherSvgCounter: 0,
    activeWalletPassIdx: 0,       // 0: Safe-to-Spend | 1: Bills & Subs | 2: Savings & Runway
    activeBabyWheelIdx: 0,        // 0: Milk | 1: Sleep & SweetSpot | 2: Diapers | 3: Liquid Gold
    activeWorkSlideIdx: 0,        // 0: Weekly Hours & Breaks | 1: Active Projects | 2: Schedule & Deadlines
    activeVacaTripId: "",         // Selected trip ID on the NestVaca Trips Bento card
    workSlidePaused: false,
    schoolStageMode: "auto",      // "auto" | "preschool" | "elementary" | "secondary" | "college"
    schoolAutoStageIdx: 0,        // cycles 0..3 across stages when schoolStageMode === "auto"
    schoolSpotlightPaused: false,
    memoryRotateOffset: 0,
    noteRotateOffset: 0,
    scrapbookPaused: false,
    kitchenMarqueePaused: false
};

// ============================================================================
// SHARED CONSTANTS
// ============================================================================

export const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];
export const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
export const DAY_SHORT_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const MOOD_TO_SCORE = { "😣": 1, "😐": 2, "🙂": 3, "😊": 4, "🥰": 5 };

export const SCHOOL_STAGE_CYCLE = ["preschool", "elementary", "secondary", "college"];
export const VALID_SCHOOL_STAGE_MODES = new Set(["auto", ...SCHOOL_STAGE_CYCLE]);

export const WIDGET_SIZE_OPTIONS = [
    { id: "compact",  label: "Compact (1/3)",  short: "1/3",  cols: 4,  desc: "3 per row on desktop" },
    { id: "standard", label: "Balanced (1/2)", short: "1/2",  cols: 6,  desc: "2 per row on desktop" },
    { id: "featured", label: "Featured (2/3)", short: "2/3",  cols: 8,  desc: "Pairs nicely with a 1/3 card" },
    { id: "wide",     label: "Full Width",     short: "Full", cols: 12, desc: "Full 12-column spotlight row" }
];

export const WIDGET_TINT_OPTIONS = [
    { id: "default",  label: "Glass",    swatch: "linear-gradient(135deg, rgba(255,255,255,0.85), rgba(226,232,240,0.65))" },
    { id: "lavender", label: "Lavender", swatch: "linear-gradient(135deg, #a78bfa, #f472b6)" },
    { id: "sky",      label: "Sky",      swatch: "linear-gradient(135deg, #38bdf8, #6366f1)" },
    { id: "emerald",  label: "Mint",     swatch: "linear-gradient(135deg, #34d399, #14b8a6)" },
    { id: "rose",     label: "Blush",    swatch: "linear-gradient(135deg, #fb7185, #f472b6)" },
    { id: "amber",    label: "Sunbeam",  swatch: "linear-gradient(135deg, #fbbf24, #fb923c)" }
];

export const VALID_SIZE_IDS = new Set(WIDGET_SIZE_OPTIONS.map((s) => s.id));
export const VALID_TINT_IDS = new Set(WIDGET_TINT_OPTIONS.map((t) => t.id));
export const COLS_BY_SIZE = Object.fromEntries(WIDGET_SIZE_OPTIONS.map((s) => [s.id, s.cols]));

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

export const WIDGET_KW_ICON = {
    budget:         "money",
    vacations:      "calendar",
    baby_studio:    "baby-care",
    schedule:       "my-day",
    tasks:          "my-day",
    health_pulse:   "health",
    kitchen_pulse:  "meals",
    meals:          "meals",
    time_projects:  "work",
    school_pulse:   "school",
    home_vehicle:   "household",
    pet_studio:     "people",
    memories_notes: "notes",
    reminders:      "bell",
    goals:          "goals",
    family:         "family",
    events:         "calendar",
    inbox:          "inbox"
};

export const PRESET_KW_ICON = {
    personal:  "sparkles",
    family:    "family",
    student:   "school",
    work:      "work",
    household: "household",
    wellness:  "health"
};

// ============================================================================
// SHARED DATA & SUMMARY HELPERS
// ============================================================================

export function calcSleepHours(sleepStr, wakeStr) {
    if (!sleepStr || !wakeStr || !sleepStr.includes(":") || !wakeStr.includes(":")) return 0;
    const [sH, sM] = sleepStr.split(":").map(Number);
    const [wH, wM] = wakeStr.split(":").map(Number);
    const sDate = new Date(2026, 0, 1, sH, sM);
    const wDate = new Date(2026, 0, 1, wH, wM);
    if (wDate <= sDate) wDate.setDate(wDate.getDate() + 1);
    return Math.round(((wDate - sDate) / (1000 * 60 * 60)) * 10) / 10;
}

export function normalizeToMonthly(amount, recurring = "monthly") {
    const amt = Number(amount) || 0;
    if (recurring === "yearly") return amt / 12;
    if (recurring === "weekly") return amt * 4.333;
    if (recurring === "once") return 0;
    return amt;
}

export function getFocusedBabyProfileForDash() {
    const enabled = (state.profiles || []).filter((p) => hasBabyCareEnabled(p));
    if (enabled.length === 0) return null;
    if (state.activeProfileId && state.activeProfileId !== "all") {
        const active = getProfileById(state.activeProfileId);
        if (active && hasBabyCareEnabled(active)) return active;
    }
    return enabled[0];
}

export function getPetProfilesForDash() {
    return (state.profiles || []).filter((p) =>
        p.relationship === "pet"
        || (Array.isArray(p.lifeStages) && p.lifeStages.includes("pet"))
        || (Array.isArray(p.enabledModules) && p.enabledModules.some((m) => m.startsWith("pet_")))
    );
}

export function getCurrentTimePeriod() {
    const h = new Date().getHours();
    if (h < 12) return "morning";
    if (h < 17) return "afternoon";
    return "evening";
}

export function getDashboardGridSettings() {
    const raw = state.userPrefs.dashboardGridSettings || {};
    const density = ["cozy", "balanced", "compact"].includes(raw.density) ? raw.density : "balanced";
    return {
        density,
        showTopMetrics: raw.showTopMetrics !== false
    };
}

export function getScrapbookPools() {
    const memories = Array.isArray(state.timeline) ? state.timeline : [];
    const visibleNotes = (state.notes || []).filter((n) => n.recordType !== "vault" && !n.isVault);
    const pinnedFirst = [
        ...visibleNotes.filter((n) => n.pinned),
        ...visibleNotes.filter((n) => !n.pinned)
    ];
    return { memories, notes: pinnedFirst };
}

export function pickRotatingPair(list, offset) {
    if (!Array.isArray(list) || list.length === 0) return [];
    if (list.length <= 2) return list.slice(0, 2);
    const first = list[offset % list.length];
    const second = list[(offset + 1) % list.length];
    return [first, second];
}

export function computeMoneySummaryForDash(todayISO) {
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

// ============================================================================
// PER-PRESET BENTO LAYOUT STORAGE & NORMALIZATION
// ============================================================================

export function normalizeWidgetsList(rawList, fallbackPresetKey = "personal") {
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

export function getNormalizedWidgetsConfig(presetKeyOverride = null) {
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

export function hasCustomSavedLayoutForPreset(presetKey) {
    const savedLayouts = state.userPrefs.dashboardPresetLayouts || {};
    return Array.isArray(savedLayouts[presetKey]) && savedLayouts[presetKey].length > 0;
}

export async function saveLayoutForActivePreset(nextWidgets, extraPrefs = {}) {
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

export function autoBalanceVisibleRows(workingList) {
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
        if (rowCols + cols > 12) flushRow();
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

    const savedSchoolStage = state.userPrefs?.dashSchoolStageMode;
    if (savedSchoolStage && VALID_SCHOOL_STAGE_MODES.has(savedSchoolStage)) {
        dashStore.schoolStageMode = savedSchoolStage;
    }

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
    const isLayoutLocked = Boolean(state.userPrefs.layoutLocked);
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
            isLayoutLocked,
            staggerIdx: 5 + idx,
            animClass: boxAnimClass
        }))
        .filter(Boolean)
        .join("");

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            ${renderHeroSection({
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
                todayISO,
                now
            })}

            ${gridSettings.showTopMetrics ? renderTopMetricsSection({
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
            }) : ""}

            <!-- PRESET SWITCHER, LOCK LAYOUT & CUSTOMIZE BENTO -->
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

                <div class="flex flex-wrap items-center gap-2">
                    <span class="hidden xl:inline text-[11px] font-semibold muted-text">
                        ${isLayoutLocked ? "🔒 Dashboard &amp; Left Bar locked" : "Hold any card to drag &amp; rearrange"}
                    </span>
                    <button
                        type="button"
                        id="toggle-layout-lock-btn"
                        class="layout-lock-btn gaze-target px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 ${isLayoutLocked ? "is-locked" : "btn-secondary"}"
                        aria-pressed="${isLayoutLocked ? "true" : "false"}"
                        title="${isLayoutLocked ? "Layout Locked — click to unlock Dashboard & Left Bar drag-and-drop" : "Lock Dashboard cards & Left Bar order"}"
                    >
                        <span aria-hidden="true">${isLayoutLocked ? "🔒" : "🔓"}</span>
                        <span>${isLayoutLocked ? "Locked" : "Lock"}</span>
                    </button>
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
