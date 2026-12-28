import {
    householdCol,
    householdDocRef,
    privateCol,
    privateDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import { FINANCE_CATEGORIES } from "../data-catalog.js";

import {
    state,
    saveUserPrefs,
    getProfileById,
    consumePendingDeepLink,
    highlightTargetElement,
    getTodayISO,
    formatDateShort,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    canViewModule,
    canEditModule
} from "../state.js";

import { evaluateCustomRules } from "../rules-engine.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../avatars.js";

import { resolveLifeStage } from "../life-stage.js";

import {
    render3DSafeSpendVaultSVG,
    render3DSpendPaceSVG,
    render3DSavingsRunwaySVG,
    render3DRecurringRadarSVG,
    render3DCashflowSkyline
} from "../visual-charts.js";

let activeMoneyTab = "overview";
let periodMode = "monthly";
let selectedYearMonth = getTodayISO().slice(0, 7);
let scopeFilter = "all";
let txTypeFilter = "all";
let txCategoryFilter = "all";
let txSearchQuery = "";
let cashflowViewMode = "skyline";
let debtExtraMonthly = 150;

let categoryChartInstance = null;
let cashflowChartInstance = null;

const CHART_PALETTE = [
    "#7c3aed", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899",
    "#14b8a6", "#f97316", "#6366f1", "#ef4444", "#84cc16"
];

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

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

export function cleanupMoneyCharts() {
    if (categoryChartInstance) {
        categoryChartInstance.destroy();
        categoryChartInstance = null;
    }
    if (cashflowChartInstance) {
        cashflowChartInstance.destroy();
        cashflowChartInstance = null;
    }
}

// ============================================================================
// MOBILE SLIDE-LEFT FULL-TITLE GLIDER (MATCHES GROCERIES)
// ============================================================================

function bindMoneySlideGliders(rootEl) {
    if (!rootEl) return;

    const measureAll = () => {
        rootEl.querySelectorAll(".grocery-swipe-row").forEach((row) => {
            const viewport = row.querySelector(".grocery-name-viewport");
            const track = row.querySelector(".grocery-name-track");
            if (!viewport || !track) return;

            const overflow = Math.ceil(track.scrollWidth - viewport.clientWidth);
            const hasOverflow = overflow > 4;
            viewport.classList.toggle("is-overflowing", hasOverflow);

            if (hasOverflow) {
                const shiftPx = overflow + 14;
                const durSec = Math.min(7.5, Math.max(1.8, shiftPx / 34));
                track.style.setProperty("--glide-x", `-${shiftPx}px`);
                track.style.setProperty("--glide-dur", `${durSec.toFixed(2)}s`);
            } else {
                viewport.classList.remove("is-gliding");
                track.style.removeProperty("--glide-x");
                track.style.removeProperty("--glide-dur");
            }
        });
    };

    requestAnimationFrame(measureAll);
    setTimeout(measureAll, 180);

    rootEl.querySelectorAll(".grocery-swipe-row").forEach((row) => {
        if (row.dataset.gliderBound === "1") return;
        row.dataset.gliderBound = "1";

        const viewport = row.querySelector(".grocery-name-viewport");
        const track = row.querySelector(".grocery-name-track");
        if (!viewport || !track) return;

        let startX = 0;
        let startY = 0;
        let tracking = false;
        let autoResetTimer = null;

        const startSlowGlideLeft = () => {
            const overflow = Math.ceil(track.scrollWidth - viewport.clientWidth);
            if (overflow <= 4) return;
            const shiftPx = overflow + 14;
            const durSec = Math.min(7.5, Math.max(1.8, shiftPx / 34));
            track.style.setProperty("--glide-x", `-${shiftPx}px`);
            track.style.setProperty("--glide-dur", `${durSec.toFixed(2)}s`);
            viewport.classList.add("is-overflowing", "is-gliding");

            clearTimeout(autoResetTimer);
            autoResetTimer = setTimeout(() => {
                viewport.classList.remove("is-gliding");
            }, Math.round(durSec * 1000) + 2800);
        };

        const resetGlide = () => {
            clearTimeout(autoResetTimer);
            viewport.classList.remove("is-gliding");
        };

        row.addEventListener("touchstart", (e) => {
            if (e.target.closest("button, input, label, select")) return;
            const pt = e.touches?.[0];
            if (!pt) return;
            startX = pt.clientX;
            startY = pt.clientY;
            tracking = true;
        }, { passive: true });

        row.addEventListener("touchmove", (e) => {
            if (!tracking) return;
            const pt = e.touches?.[0];
            if (!pt) return;
            const dx = pt.clientX - startX;
            const dy = pt.clientY - startY;

            if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.15) {
                if (dx < -16) startSlowGlideLeft();
                else if (dx > 16) resetGlide();
                tracking = false;
            }
        }, { passive: true });

        row.addEventListener("touchend", () => {
            tracking = false;
        }, { passive: true });

        viewport.addEventListener("click", (e) => {
            const overflow = Math.ceil(track.scrollWidth - viewport.clientWidth);
            if (overflow <= 4) return;
            e.stopPropagation();
            if (viewport.classList.contains("is-gliding")) resetGlide();
            else startSlowGlideLeft();
        });
    });
}

// ============================================================================
// CUSTOM FINANCE CATEGORY HELPERS (AUTO-SAVE & SYNC)
// ============================================================================

function getSavedCustomFinanceCategories() {
    const standardLower = new Set(FINANCE_CATEGORIES.map((c) => c.toLowerCase()));
    const map = new Map();

    const addCat = (raw) => {
        const clean = String(raw || "").trim();
        if (!clean) return;
        const lower = clean.toLowerCase();
        if (!standardLower.has(lower) && !map.has(lower)) {
            map.set(lower, clean);
        }
    };

    const prefCats = Array.isArray(state.userPrefs?.customFinanceCategories)
        ? state.userPrefs.customFinanceCategories
        : [];
    prefCats.forEach(addCat);

    (state.finance || []).forEach((item) => {
        addCat(item.category);
    });

    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

async function persistCustomFinanceCategory(catName) {
    const clean = String(catName || "").trim();
    if (!clean) return false;
    const lower = clean.toLowerCase();

    const isStandard = FINANCE_CATEGORIES.some((c) => c.toLowerCase() === lower);
    if (isStandard) return false;

    const existing = Array.isArray(state.userPrefs?.customFinanceCategories)
        ? state.userPrefs.customFinanceCategories
        : [];
    const alreadySaved = existing.some((c) => String(c || "").trim().toLowerCase() === lower);
    if (alreadySaved) return false;

    const next = [...existing, clean].sort((a, b) => a.localeCompare(b));
    await saveUserPrefs({ customFinanceCategories: next });
    return true;
}

function resolveFinanceCategoryInput(selectedVal, customVal) {
    const sel = String(selectedVal || "").trim();
    if (sel !== "Other") return sel || "Other";

    const typed = String(customVal || "").trim();
    if (!typed) return "Other";

    const lower = typed.toLowerCase();
    const stdMatch = FINANCE_CATEGORIES.find((c) => c.toLowerCase() === lower);
    if (stdMatch) return stdMatch;

    const customMatch = getSavedCustomFinanceCategories().find((c) => c.toLowerCase() === lower);
    if (customMatch) return customMatch;

    return typed;
}

function renderFinanceCategoryOptions(selectedCat = "", { excludeIncome = false, includeAll = false, allowCustomOther = true } = {}) {
    const baseStandard = FINANCE_CATEGORIES.filter((c) => {
        if (excludeIncome && c === "Income / Salary") return false;
        if (c === "Other") return false;
        return true;
    });

    const customCats = getSavedCustomFinanceCategories();
    const sel = String(selectedCat || "").trim();
    const selLower = sel.toLowerCase();

    const allKnownLower = new Set([
        ...baseStandard.map((c) => c.toLowerCase()),
        ...customCats.map((c) => c.toLowerCase()),
        "other",
        "all"
    ]);
    if (sel && !allKnownLower.has(selLower)) {
        customCats.push(sel);
        customCats.sort((a, b) => a.localeCompare(b));
    }

    let html = "";
    if (includeAll) {
        html += `<option value="all" ${sel === "all" ? "selected" : ""}>All Categories</option>`;
    }

    html += baseStandard
        .map((c) => `<option value="${escapeHtml(c)}" ${sel === c ? "selected" : ""}>${escapeHtml(c)}</option>`)
        .join("");

    if (customCats.length > 0) {
        html += `<optgroup label="Saved Custom Categories">
            ${customCats.map((c) => `<option value="${escapeHtml(c)}" ${sel === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
        </optgroup>`;
    }

    const otherLabel = allowCustomOther ? "Other (Type Custom...)" : "Other";
    html += `<option value="Other" ${sel === "Other" ? "selected" : ""}>${otherLabel}</option>`;
    return html;
}

function bindOtherCategoryInput(bodyEl, selectSelector, wrapSelector, inputSelector) {
    const sel = bodyEl.querySelector(selectSelector);
    const wrap = bodyEl.querySelector(wrapSelector);
    const inp = bodyEl.querySelector(inputSelector);
    if (!sel || !wrap || !inp) return;

    const sync = (shouldFocus = false) => {
        const isOther = sel.value === "Other";
        wrap.classList.toggle("hidden", !isOther);
        if (isOther && shouldFocus) {
            setTimeout(() => inp.focus(), 20);
        } else if (!isOther) {
            inp.value = "";
        }
    };

    sel.addEventListener("change", () => sync(true));
    sync(false);
}

// ============================================================================
// STORAGE & DATE HELPERS
// ============================================================================

function getFinanceColRef(scope) {
    if (scope === "personal") {
        return privateCol(state.userId, "finance");
    }
    return householdCol(state.householdId, "finance");
}

function getFinanceDocRefForItem(item) {
    if (item._storage === "private" || item.scope === "personal") {
        return privateDocRef(state.userId, "finance", item.id);
    }
    return householdDocRef(state.householdId, "finance", item.id);
}

function canModifyItem(item) {
    if (item._storage === "private" || item.scope === "personal") {
        return true;
    }
    return canEditModule("finance");
}

function shiftYearMonth(ym, deltaMonths) {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(y, (m - 1) + deltaMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatPeriodLabel() {
    const [y, m] = selectedYearMonth.split("-").map(Number);
    if (periodMode === "yearly") return `Year ${y}`;
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function matchesPeriod(dateStr) {
    if (!dateStr) return false;
    if (periodMode === "yearly") {
        return dateStr.startsWith(selectedYearMonth.slice(0, 4));
    }
    return dateStr.startsWith(selectedYearMonth);
}

function getPeriodElapsedInfo() {
    const now = new Date();
    const curYM = getTodayISO(now).slice(0, 7);
    const [selY, selM] = selectedYearMonth.split("-").map(Number);

    if (periodMode === "yearly") {
        const curY = now.getFullYear();
        if (selY < curY) return { elapsedPct: 100, daysLeft: 1, isCurrentPeriod: false };
        if (selY > curY) return { elapsedPct: 0, daysLeft: 365, isCurrentPeriod: false };
        const start = new Date(curY, 0, 1);
        const dayOfYear = Math.floor((now - start) / 86400000) + 1;
        return {
            elapsedPct: Math.min(100, Math.max(1, Math.round((dayOfYear / 365) * 100))),
            daysLeft: Math.max(1, 365 - dayOfYear + 1),
            isCurrentPeriod: true
        };
    }

    const daysInMonth = new Date(selY, selM, 0).getDate();
    if (selectedYearMonth < curYM) return { elapsedPct: 100, daysLeft: 1, isCurrentPeriod: false };
    if (selectedYearMonth > curYM) return { elapsedPct: 0, daysLeft: daysInMonth, isCurrentPeriod: false };
    const dayNum = now.getDate();
    return {
        elapsedPct: Math.min(100, Math.max(3, Math.round((dayNum / daysInMonth) * 100))),
        daysLeft: Math.max(1, daysInMonth - dayNum + 1),
        isCurrentPeriod: true
    };
}

function getFilteredFinanceItems() {
    const canSeeHousehold = canViewModule("finance");
    const effectiveScope = !canSeeHousehold ? "personal" : scopeFilter;

    return state.finance.filter((item) => {
        const isPersonal = item._storage === "private" || item.scope === "personal";
        if (effectiveScope === "personal" && !isPersonal) return false;
        if (effectiveScope === "household" && isPersonal) return false;

        if (state.activeProfileId !== "all" && item.profileId && item.profileId !== "all" && item.profileId !== state.activeProfileId) {
            return false;
        }
        return true;
    });
}

function advanceDueDate(isoStr, recurring) {
    const d = new Date((isoStr || getTodayISO()) + "T00:00:00");
    if (recurring === "monthly") d.setMonth(d.getMonth() + 1);
    else if (recurring === "yearly") d.setFullYear(d.getFullYear() + 1);
    else if (recurring === "weekly") d.setDate(d.getDate() + 7);
    else return isoStr;
    return getTodayISO(d);
}

function normalizeToMonthly(amount, recurring = "monthly") {
    const amt = Number(amount) || 0;
    if (recurring === "yearly") return amt / 12;
    if (recurring === "weekly") return amt * 4.333;
    if (recurring === "once") return 0;
    return amt;
}

function compute503020Breakdown(periodExpenses, totalIncome, totalSpent) {
    let needs = 0;
    let wants = 0;
    let savingsDebt = 0;

    periodExpenses.forEach((e) => {
        const amt = Number(e.amount) || 0;
        const cat = e.category || "Other";
        if (SAVINGS_DEBT_CATEGORIES.has(cat)) savingsDebt += amt;
        else if (NEEDS_CATEGORIES.has(cat)) needs += amt;
        else wants += amt;
    });

    const netSurplus = totalIncome > 0 ? Math.max(0, totalIncome - totalSpent) : 0;
    const totalSavingsPower = savingsDebt + netSurplus;
    const denom = totalIncome > 0 ? totalIncome : Math.max(1, needs + wants + savingsDebt);

    const needsPct = Math.round((needs / denom) * 100);
    const wantsPct = Math.round((wants / denom) * 100);
    const savPct = Math.round((totalSavingsPower / denom) * 100);

    let insight = "Log income and expenses to see your live 50 / 30 / 20 balance.";
    if (totalSpent > 0 || totalIncome > 0) {
        if (needsPct <= 55 && wantsPct <= 32 && savPct >= 18) {
            insight = "Balanced wealth rhythm — Needs, Wants, and Savings are right inside the 50/30/20 sweet spot.";
        } else if (wantsPct > 35) {
            insight = `Wants are at ${wantsPct}% (target ≤30%) — trimming dining, shopping, or unused subscriptions unlocks faster savings.`;
        } else if (needsPct > 60) {
            insight = `Essentials take ${needsPct}% (target ~50%) — review recurring utilities, insurance, or grocery budgets for breathing room.`;
        } else if (totalIncome > 0 && savPct < 15) {
            insight = `Savings & Debt allocation is at ${savPct}% (target ≥20%) — even small automated transfers build strong runway.`;
        } else {
            insight = `Tracking ${needsPct}% Needs • ${wantsPct}% Wants • ${savPct}% Savings & Debt for ${formatPeriodLabel()}.`;
        }
    }

    return { needs, wants, totalSavingsPower, needsPct, wantsPct, savPct, insight };
}

function simulateDebtPayoff(debts, extraMonthly = 0, strategy = "avalanche") {
    const active = (debts || [])
        .map((d) => ({
            id: d.id,
            title: d.title || "Debt",
            balance: Math.max(0, Number(d.balance) || 0),
            minPay: Math.max(10, Number(d.amount) || 25),
            apr: Math.max(0, Number(d.apr) || 0)
        }))
        .filter((d) => d.balance > 0);

    if (active.length === 0) {
        return { months: 0, totalInterest: 0, debtFreeLabel: "Debt Free!", capped: false, firstTarget: "" };
    }

    const sortFn = (a, b) => {
        if (strategy === "snowball") return a.balance - b.balance || b.apr - a.apr;
        return b.apr - a.apr || a.balance - b.balance;
    };

    const initialOrder = [...active].sort(sortFn);
    const firstTarget = initialOrder[0]?.title || "";
    const list = active.map((d) => ({ ...d }));

    let months = 0;
    let totalInterest = 0;
    const MAX_MONTHS = 360;

    while (months < MAX_MONTHS && list.some((d) => d.balance > 0.01)) {
        months += 1;
        let freedMinPool = Math.max(0, Number(extraMonthly) || 0);

        list.forEach((d) => {
            if (d.balance <= 0.01) {
                freedMinPool += d.minPay;
                return;
            }
            const monthlyInt = d.balance * (d.apr / 100 / 12);
            totalInterest += monthlyInt;
            d.balance += monthlyInt;

            const pay = Math.min(d.balance, d.minPay);
            d.balance -= pay;
            if (pay < d.minPay) {
                freedMinPool += (d.minPay - pay);
            }
        });

        const remaining = list.filter((d) => d.balance > 0.01).sort(sortFn);
        for (const target of remaining) {
            if (freedMinPool <= 0.01) break;
            const extraPay = Math.min(target.balance, freedMinPool);
            target.balance -= extraPay;
            freedMinPool -= extraPay;
        }
    }

    const freeDate = new Date();
    freeDate.setMonth(freeDate.getMonth() + months);
    const debtFreeLabel = months >= MAX_MONTHS
        ? "30+ yrs (raise payment)"
        : freeDate.toLocaleDateString(undefined, { month: "short", year: "numeric" });

    return {
        months,
        totalInterest: Math.round(totalInterest * 100) / 100,
        debtFreeLabel,
        capped: months >= MAX_MONTHS,
        firstTarget
    };
}

function buildSixMonthCashflowSeries(allScopedItems) {
    const months = [];
    for (let i = -5; i <= 0; i++) {
        const ym = shiftYearMonth(selectedYearMonth, i);
        const [y, m] = ym.split("-").map(Number);
        const label = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
        const income = allScopedItems
            .filter((item) => item.recordType === "income" && (item.date || "").startsWith(ym))
            .reduce((s, item) => s + (Number(item.amount) || 0), 0);
        const expense = allScopedItems
            .filter((item) => item.recordType === "expense" && (item.date || "").startsWith(ym))
            .reduce((s, item) => s + (Number(item.amount) || 0), 0);
        months.push({ ym, label, income, expense });
    }
    return months;
}

function renderMiniPerson(person) {
    if (!person) return "";
    return `
        <span class="inline-flex items-center gap-1 align-middle">
            ${renderAnimatedAvatar(person.avatar, {
                size: "xs",
                photoUrl: person.photoUrl || "",
                name: person.name,
                interactive: false
            })}
            <span class="truncate">${escapeHtml(person.name)}</span>
        </span>
    `;
}

export function renderMoney(container, navigate) {
    if (!container) return;
    cleanupMoneyCharts();

    const canSeeHousehold = canViewModule("finance");
    const canEditHousehold = canEditModule("finance");
    if (!canSeeHousehold) {
        scopeFilter = "personal";
    }

    // Handle exact deep-link jumps from Notifications & Universal Search
    const deepLink = consumePendingDeepLink("money");
    if (deepLink) {
        const sub = deepLink.subtab || "";
        if (["bill", "subscription", "debt", "bills"].includes(sub)) {
            activeMoneyTab = "bills";
        } else if (["expense", "income", "transactions"].includes(sub)) {
            activeMoneyTab = "transactions";
            txTypeFilter = "all";
            txCategoryFilter = "all";
            txSearchQuery = "";
            if (deepLink.date && /^\d{4}-\d{2}/.test(deepLink.date)) {
                selectedYearMonth = deepLink.date.slice(0, 7);
            }
        } else if (sub === "budget" || sub === "budgets") {
            activeMoneyTab = "budgets";
        } else if (sub === "savings") {
            activeMoneyTab = "savings";
        }
        if (canSeeHousehold) {
            scopeFilter = "all";
        }
    }

    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;
    const focusedStage = focusedProfile ? resolveLifeStage(focusedProfile) : null;
    const isAllowanceMode = Boolean(
        focusedProfile
        && (
            (focusedProfile.enabledModules || []).includes("allowance_budget")
            || focusedStage?.tier === "kid"
            || focusedStage?.tier === "teen"
        )
        && !(focusedProfile.enabledModules || []).includes("finance_budget")
    );

    const items = getFilteredFinanceItems();
    const periodExpenses = items.filter((i) => i.recordType === "expense" && matchesPeriod(i.date));
    const periodIncomes = items.filter((i) => i.recordType === "income" && matchesPeriod(i.date));
    const budgets = items.filter((i) => i.recordType === "budget");
    const obligations = items.filter((i) => ["bill", "subscription", "debt"].includes(i.recordType));
    const savingsGoals = items.filter((i) => i.recordType === "savings");

    const totalIncome = periodIncomes.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    const totalSpent = periodExpenses.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    const totalSaved = savingsGoals.reduce((sum, s) => sum + (Number(s.currentAmount) || 0), 0);
    const emergencySaved = savingsGoals.filter((s) => s.isEmergency).reduce((sum, s) => sum + (Number(s.currentAmount) || 0), 0);

    const totalBudgetCap = budgets.reduce((sum, b) => {
        const amt = Number(b.amount) || 0;
        if (periodMode === "yearly") {
            return sum + (b.period === "yearly" ? amt : amt * 12);
        }
        return sum + (b.period === "yearly" ? amt / 12 : amt);
    }, 0);

    const elapsedInfo = getPeriodElapsedInfo();
    const unpaidPeriodBills = obligations
        .filter((o) => !o.paidForCurrentCycle && matchesPeriod(o.dueDate))
        .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

    const availableBase = totalIncome > 0 ? totalIncome : totalBudgetCap;
    const safeToSpend = availableBase - totalSpent - unpaidPeriodBills;
    const safeToSpendPct = availableBase > 0 ? Math.min(100, Math.max(0, Math.round((safeToSpend / availableBase) * 100))) : 0;
    const dailySafe = safeToSpend > 0 ? safeToSpend / elapsedInfo.daysLeft : 0;

    const spendPaceDenom = totalBudgetCap > 0 ? totalBudgetCap : totalIncome;
    const spendPacePct = spendPaceDenom > 0 ? Math.min(140, Math.round((totalSpent / spendPaceDenom) * 100)) : 0;
    const paceStatus = spendPaceDenom === 0
        ? { label: "Set Budget", cls: "app-pill" }
        : spendPacePct <= elapsedInfo.elapsedPct + 5
            ? { label: "✨ On Pace", cls: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" }
            : spendPacePct <= elapsedInfo.elapsedPct + 18
                ? { label: "⚡ Watch Pace", cls: "bg-amber-500/20 text-amber-700 dark:text-amber-300" }
                : { label: "🔥 Over Pace", cls: "bg-rose-500/20 text-rose-600 dark:text-rose-300" };

    const sixMonthSeries = buildSixMonthCashflowSeries(items);
    const activeExpMonths = sixMonthSeries.filter((m) => m.expense > 0);
    const avgMonthlySpend = activeExpMonths.length > 0
        ? activeExpMonths.reduce((s, m) => s + m.expense, 0) / activeExpMonths.length
        : (totalSpent > 0 ? totalSpent : totalBudgetCap);

    const runwayBase = emergencySaved > 0 ? emergencySaved : totalSaved;
    const runwayMonths = avgMonthlySpend > 0 ? Math.round((runwayBase / avgMonthlySpend) * 10) / 10 : 0;
    const savingsRatePct = totalIncome > 0 ? Math.round(((totalIncome - totalSpent) / totalIncome) * 100) : 0;

    const monthlyRecurringLoad = obligations.reduce((s, o) => s + normalizeToMonthly(o.amount, o.recurring), 0);
    const totalDebtBalance = obligations.filter((o) => o.recordType === "debt").reduce((s, d) => s + (Number(d.balance) || 0), 0);
    const recurringLoadPct = totalIncome > 0
        ? Math.min(100, Math.round((monthlyRecurringLoad / (periodMode === "yearly" ? totalIncome / 12 : totalIncome)) * 100))
        : (monthlyRecurringLoad > 0 ? 35 : 0);

    const upcomingBillsCount = obligations.filter((o) => !o.paidForCurrentCycle && o.dueDate && (getDaysFromToday(o.dueDate) ?? 99) <= 7).length;
    const rule503020 = compute503020Breakdown(periodExpenses, totalIncome, totalSpent);

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(20,184,166,0.16), rgba(16,185,129,0.11), rgba(251,191,36,0.08));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("money", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                            ${isAllowanceMode ? "🪙 Allowance, Spending &amp; Savings Jars" : "Safe-to-Spend • 50/30/20 Health • Debt Payoff Simulator"}
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>${isAllowanceMode ? `${escapeHtml(focusedProfile.name)}'s Allowance &amp; Jars` : "Money &amp; Budgets"}</span>
                            ${focusedProfile ? `
                                <span class="text-xs font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1.5">
                                    ${renderAnimatedAvatar(focusedProfile.avatar, { size: "xs", photoUrl: focusedProfile.photoUrl || "", name: focusedProfile.name, interactive: false })}
                                    <span>${escapeHtml(focusedProfile.name)}</span>
                                </span>
                            ` : ""}
                        </h1>
                        <p class="text-sm muted-text mt-0.5">
                            ${!canSeeHousehold
                                ? "Personal & Allowance Space — Shared household finances are restricted for your role."
                                : isAllowanceMode
                                    ? "Track allowance earned, fun spending, and savings jars toward big wishes."
                                    : "Track safe-to-spend balance, live budget pace, 50/30/20 wellness, bills, subscriptions, and Snowball vs. Avalanche debt payoff."
                            }
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <button type="button" id="money-add-income-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                        ${isAllowanceMode ? "+ Allowance" : "+ Income"}
                    </button>
                    <button type="button" id="money-add-expense-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Expense
                    </button>
                </div>
            </section>

            <section class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2">
                    <div class="subtle-card p-1 rounded-full flex items-center gap-1">
                        <button type="button" data-period-mode="monthly" class="px-3.5 py-1 rounded-full text-xs font-bold ${periodMode === "monthly" ? "btn-primary" : ""}">Monthly</button>
                        <button type="button" data-period-mode="yearly" class="px-3.5 py-1 rounded-full text-xs font-bold ${periodMode === "yearly" ? "btn-primary" : ""}">Yearly</button>
                    </div>
                    <div class="subtle-card p-1 rounded-full flex items-center gap-1">
                        <button type="button" id="money-prev-period" class="icon-btn w-7 h-7 rounded-full font-bold">‹</button>
                        <span class="text-xs font-extrabold px-2.5">${escapeHtml(formatPeriodLabel())}</span>
                        <button type="button" id="money-next-period" class="icon-btn w-7 h-7 rounded-full font-bold">›</button>
                    </div>
                </div>

                <div class="flex items-center gap-1.5">
                    ${canSeeHousehold ? `
                        <button type="button" data-money-scope="all" class="px-3.5 py-1.5 rounded-full text-xs font-bold ${scopeFilter === "all" ? "app-pill" : "btn-secondary"}">All</button>
                        <button type="button" data-money-scope="household" class="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${scopeFilter === "household" ? "app-pill" : "btn-secondary"}">
                            ${renderKawaiiIcon("home", { size: "xs", animate: false })}
                            <span>Household</span>
                        </button>
                    ` : ""}
                    <button type="button" data-money-scope="personal" class="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${scopeFilter === "personal" ? "app-pill" : "btn-secondary"}">
                        <span>🔒</span>
                        <span>Personal Private</span>
                    </button>
                </div>
            </section>

            <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">

                <button
                    type="button"
                    data-money-tab="transactions"
                    class="bc-3d-card bento-metric-orb gaze-target p-4 text-left flex items-center gap-3 w-full h-full"
                    style="--bc-i: 0; background: linear-gradient(145deg, ${safeToSpend < 0 ? "rgba(244,63,94,0.16)" : "rgba(20,184,166,0.16)"}, transparent 80%);"
                >
                    ${render3DSafeSpendVaultSVG(safeToSpendPct, safeToSpend < 0)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">Safe to Spend</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${safeToSpend < 0 ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : "bg-teal-500/20 text-teal-700 dark:text-teal-300"}">
                                ${safeToSpend >= 0 ? `${formatCurrency(dailySafe)}/d` : "Over"}
                            </span>
                        </div>
                        <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate ${safeToSpend < 0 ? "text-rose-500" : "text-teal-600 dark:text-teal-300"}">${formatCurrency(safeToSpend)}</p>
                        <p class="text-[10.5px] muted-text truncate">
                            ${unpaidPeriodBills > 0 ? `After ${formatCurrency(unpaidPeriodBills)} bills due` : `${elapsedInfo.daysLeft}d left in period`}
                        </p>
                    </div>
                </button>

                <button
                    type="button"
                    data-money-tab="budgets"
                    class="bc-3d-card bento-metric-orb gaze-target p-4 text-left flex items-center gap-3 w-full h-full"
                    style="--bc-i: 1; background: linear-gradient(145deg, rgba(245,158,11,0.16), rgba(244,63,94,0.06), transparent 80%);"
                >
                    ${render3DSpendPaceSVG(spendPacePct, elapsedInfo.elapsedPct)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">Spend Pace</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${paceStatus.cls}">${paceStatus.label}</span>
                        </div>
                        <p class="font-display text-lg sm:text-xl font-extrabold leading-tight text-rose-500 truncate">${formatCurrency(totalSpent)}</p>
                        <p class="text-[10.5px] muted-text truncate">
                            ${spendPaceDenom > 0 ? `${spendPacePct}% used • ${elapsedInfo.elapsedPct}% of time` : `${periodExpenses.length} expense${periodExpenses.length === 1 ? "" : "s"}`}
                        </p>
                    </div>
                </button>

                <button
                    type="button"
                    data-money-tab="savings"
                    class="bc-3d-card bento-metric-orb gaze-target p-4 text-left flex items-center gap-3 w-full h-full"
                    style="--bc-i: 2; background: linear-gradient(145deg, rgba(16,185,129,0.16), rgba(56,189,248,0.08), transparent 80%);"
                >
                    ${render3DSavingsRunwaySVG(savingsRatePct, runwayMonths)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">Savings &amp; Runway</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${savingsRatePct >= 20 ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-sky-500/20 text-sky-600 dark:text-sky-300"}">
                                ${totalIncome > 0 ? `${savingsRatePct}% rate` : `${savingsGoals.length} jar${savingsGoals.length === 1 ? "" : "s"}`}
                            </span>
                        </div>
                        <p class="font-display text-lg sm:text-xl font-extrabold leading-tight text-sky-600 dark:text-sky-400 truncate">${formatCurrency(totalSaved)}</p>
                        <p class="text-[10.5px] muted-text truncate">
                            ${runwayMonths > 0 ? `🛡️ ${runwayMonths} mo ${emergencySaved > 0 ? "emergency" : "savings"} runway` : "Add emergency fund goal"}
                        </p>
                    </div>
                </button>

                <button
                    type="button"
                    data-money-tab="bills"
                    class="bc-3d-card bento-metric-orb gaze-target p-4 text-left flex items-center gap-3 w-full h-full"
                    style="--bc-i: 3; background: linear-gradient(145deg, rgba(139,92,246,0.16), rgba(236,72,153,0.06), transparent 80%);"
                >
                    ${render3DRecurringRadarSVG(recurringLoadPct, totalDebtBalance > 0)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text truncate">Bills &amp; Debt</span>
                            <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${upcomingBillsCount > 0 ? "bg-rose-500/20 text-rose-500" : "app-pill"}">
                                ${upcomingBillsCount > 0 ? `${upcomingBillsCount} due soon` : `${obligations.length} tracked`}
                            </span>
                        </div>
                        <p class="font-display text-lg sm:text-xl font-extrabold leading-tight truncate">${formatCurrency(monthlyRecurringLoad)}<span class="text-[11px] font-semibold muted-text">/mo</span></p>
                        <p class="text-[10.5px] muted-text truncate">
                            ${totalDebtBalance > 0 ? `Debt: ${formatCurrency(totalDebtBalance)}` : "Zero tracked debt ✨"}
                        </p>
                    </div>
                </button>
            </section>

            <div class="subtab-bar">
                <button type="button" data-money-tab="overview" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "overview" ? "active" : ""}">
                    ${renderKawaiiIcon("money", { size: "xs", animate: false })}
                    <span>PFM Dashboard &amp; 50/30/20</span>
                </button>
                <button type="button" data-money-tab="transactions" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "transactions" ? "active" : ""}">
                    ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                    <span>Ledger (${periodExpenses.length + periodIncomes.length})</span>
                </button>
                <button type="button" data-money-tab="budgets" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "budgets" ? "active" : ""}">
                    ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                    <span>Envelopes (${budgets.length})</span>
                </button>
                <button type="button" data-money-tab="bills" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "bills" ? "active" : ""}">
                    ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                    <span>Bills, Subs &amp; Debt (${obligations.length})${upcomingBillsCount > 0 ? ` • ${upcomingBillsCount}!` : ""}</span>
                </button>
                <button type="button" data-money-tab="savings" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "savings" ? "active" : ""}">
                    ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                    <span>Savings Jars (${savingsGoals.length})</span>
                </button>
            </div>

            <div>
                ${activeMoneyTab === "overview"
                    ? renderOverviewTab(periodExpenses, budgets, totalSpent, totalBudgetCap, rule503020, sixMonthSeries)
                    : activeMoneyTab === "transactions"
                        ? renderTransactionsTab(periodExpenses, periodIncomes)
                        : activeMoneyTab === "budgets"
                            ? renderBudgetsTab(budgets, periodExpenses, elapsedInfo)
                            : activeMoneyTab === "bills"
                                ? renderBillsDebtTab(obligations)
                                : renderSavingsTab(savingsGoals, avgMonthlySpend)
                }
            </div>
        </div>
    `;

    bindMoneyEvents(container, navigate, items, periodExpenses, periodIncomes, canSeeHousehold, canEditHousehold);

    if (activeMoneyTab === "overview") {
        mountMoneyCharts(container, sixMonthSeries, periodExpenses);
    }

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-fin-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// TAB 1: PFM OVERVIEW • 50/30/20 RULE • 3D CASHFLOW SKYLINE • CATEGORY RING
// ============================================================================

function renderOverviewTab(periodExpenses, budgets, totalSpent, totalBudgetCap, rule503020, sixMonthSeries) {
    const byCat = {};
    periodExpenses.forEach((e) => {
        const cat = e.category || "Other";
        byCat[cat] = (byCat[cat] || 0) + (Number(e.amount) || 0);
    });
    const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

    const curMonthSpend = sixMonthSeries[sixMonthSeries.length - 1]?.expense || 0;
    const prevMonthSpend = sixMonthSeries[sixMonthSeries.length - 2]?.expense || 0;
    let momChipHtml = "";
    if (prevMonthSpend > 0 && curMonthSpend > 0) {
        const diffPct = Math.round(((curMonthSpend - prevMonthSpend) / prevMonthSpend) * 100);
        const isLower = diffPct <= 0;
        momChipHtml = `
            <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full ${isLower ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300" : "bg-rose-500/18 text-rose-500"}">
                ${isLower ? "↓" : "↑"} ${Math.abs(diffPct)}% vs last mo
            </span>
        `;
    }

    const totalSplitPct = Math.max(1, rule503020.needsPct + rule503020.wantsPct + rule503020.savPct);
    const barN = Math.round((rule503020.needsPct / totalSplitPct) * 100);
    const barW = Math.round((rule503020.wantsPct / totalSplitPct) * 100);
    const barS = Math.max(0, 100 - barN - barW);

    return `
        <div class="space-y-5">

            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiIcon("sparkles", { size: "sm", animate: false })}
                        <div>
                            <h2 class="font-display font-bold text-lg">50 / 30 / 20 Financial Health Meter</h2>
                            <p class="text-xs muted-text">Benchmarking Needs (50%), Wants (30%), and Savings &amp; Debt (20%) for ${escapeHtml(formatPeriodLabel())}.</p>
                        </div>
                    </div>
                    ${momChipHtml}
                </div>

                <div class="fin-503020-bar w-full h-4 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden flex shadow-inner">
                    <div class="h-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all duration-500" style="width:${barN}%;" title="Needs ${rule503020.needsPct}%"></div>
                    <div class="h-full bg-gradient-to-r from-amber-400 to-pink-500 transition-all duration-500" style="width:${barW}%;" title="Wants ${rule503020.wantsPct}%"></div>
                    <div class="h-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-500" style="width:${barS}%;" title="Savings & Debt ${rule503020.savPct}%"></div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="subtle-card p-3.5 border-l-4 border-sky-400">
                        <div class="flex items-center justify-between text-xs font-extrabold">
                            <span>🏡 Needs (Target 50%)</span>
                            <span class="${rule503020.needsPct > 60 ? "text-rose-500" : "text-sky-500"}">${rule503020.needsPct}%</span>
                        </div>
                        <p class="font-display text-lg font-extrabold mt-1">${formatCurrency(rule503020.needs)}</p>
                        <p class="text-[10.5px] muted-text">Housing, groceries, utilities, health, insurance</p>
                    </div>
                    <div class="subtle-card p-3.5 border-l-4 border-amber-400">
                        <div class="flex items-center justify-between text-xs font-extrabold">
                            <span>✨ Wants (Target 30%)</span>
                            <span class="${rule503020.wantsPct > 35 ? "text-rose-500" : "text-amber-500"}">${rule503020.wantsPct}%</span>
                        </div>
                        <p class="font-display text-lg font-extrabold mt-1">${formatCurrency(rule503020.wants)}</p>
                        <p class="text-[10.5px] muted-text">Dining, shopping, travel, subscriptions</p>
                    </div>
                    <div class="subtle-card p-3.5 border-l-4 border-emerald-400">
                        <div class="flex items-center justify-between text-xs font-extrabold">
                            <span>🏦 Savings &amp; Debt (20%)</span>
                            <span class="${rule503020.savPct >= 18 ? "text-emerald-500" : "text-amber-500"}">${rule503020.savPct}%</span>
                        </div>
                        <p class="font-display text-lg font-extrabold mt-1">${formatCurrency(rule503020.totalSavingsPower)}</p>
                        <p class="text-[10.5px] muted-text">Emergency fund, debt payoff &amp; surplus</p>
                    </div>
                </div>

                <div class="subtle-card p-3 text-xs secondary-text border-l-4 border-teal-500">
                    💡 ${escapeHtml(rule503020.insight)}
                </div>
            </section>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">

                <section class="surface-card rounded-3xl p-5 lg:col-span-5 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderKawaiiIcon("money", { size: "sm", animate: false })}
                            <span>Spending by Category</span>
                        </h2>
                        ${sortedCats.length === 0 ? `
                            <div class="subtle-card p-8 text-center text-xs muted-text">Log expenses for ${escapeHtml(formatPeriodLabel())} to see your category breakdown.</div>
                        ` : `
                            <div class="h-52 relative">
                                <canvas id="money-category-chart"></canvas>
                            </div>
                        `}
                    </div>

                    ${sortedCats.length > 0 ? `
                        <div class="space-y-1.5 pt-3 border-t app-border">
                            ${sortedCats.slice(0, 6).map(([cat, amt], idx) => {
                                const pct = totalSpent > 0 ? Math.round((amt / totalSpent) * 100) : 0;
                                return `
                                    <div class="flex items-center justify-between text-xs">
                                        <span class="flex items-center gap-2 font-semibold truncate">
                                            <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background:${CHART_PALETTE[idx % CHART_PALETTE.length]};"></span>
                                            <span class="truncate">${escapeHtml(cat)}</span>
                                        </span>
                                        <span class="font-bold flex-shrink-0">${formatCurrency(amt)} <span class="muted-text font-normal">(${pct}%)</span></span>
                                    </div>
                                `;
                            }).join("")}
                        </div>
                    ` : ""}
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 flex flex-col justify-between gap-4 h-full">
                    <div class="space-y-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2">
                                ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                                <div>
                                    <h2 class="font-display font-bold text-lg">6-Month Income vs. Expenses</h2>
                                    <p class="text-[11px] muted-text">Compare monthly cashflow surplus across the last 6 months.</p>
                                </div>
                            </div>
                            <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                                <button type="button" data-cf-view="skyline" class="px-2.5 py-1 rounded-full ${cashflowViewMode === "skyline" ? "btn-primary" : ""}">🏙️ 3D Skyline</button>
                                <button type="button" data-cf-view="chart" class="px-2.5 py-1 rounded-full ${cashflowViewMode === "chart" ? "btn-primary" : ""}">📊 Classic</button>
                            </div>
                        </div>

                        ${cashflowViewMode === "skyline"
                            ? render3DCashflowSkyline({
                                months: sixMonthSeries,
                                formatCurrencyFn: formatCurrency
                            })
                            : `
                                <div class="h-60 relative">
                                    <canvas id="money-cashflow-chart"></canvas>
                                </div>
                            `
                        }
                    </div>

                    <div class="subtle-card p-3.5 space-y-2">
                        <div class="flex items-center justify-between text-xs font-bold">
                            <span>Overall Envelope Budget Usage</span>
                            <span class="${totalBudgetCap > 0 && totalSpent > totalBudgetCap ? "text-rose-500" : "text-teal-600 dark:text-teal-400"}">
                                ${totalBudgetCap > 0 ? `${Math.round((totalSpent / totalBudgetCap) * 100)}% of ${formatCurrency(totalBudgetCap)}` : "No envelopes set"}
                            </span>
                        </div>
                        <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full ${totalBudgetCap > 0 && totalSpent > totalBudgetCap ? "bg-rose-500" : "bg-teal-500"}" style="width:${totalBudgetCap > 0 ? Math.min(100, Math.round((totalSpent / totalBudgetCap) * 100)) : 0}%"></div>
                        </div>
                        <p class="text-[11px] muted-text">
                            ${totalBudgetCap > 0
                                ? `${formatCurrency(totalSpent)} spent across ${budgets.length} budgeted categor${budgets.length === 1 ? "y" : "ies"}.`
                                : "Create category envelopes under the Envelopes tab to activate live pace markers."
                            }
                        </p>
                    </div>
                </section>
            </div>
        </div>
    `;
}

function mountMoneyCharts(container, sixMonthSeries, periodExpenses) {
    if (typeof Chart === "undefined") return;
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const tickColor = isDark ? "#94a3b8" : "#64748b";
    const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)";

    const catCanvas = container.querySelector("#money-category-chart");
    if (catCanvas && periodExpenses.length > 0) {
        const byCat = {};
        periodExpenses.forEach((e) => {
            const cat = e.category || "Other";
            byCat[cat] = (byCat[cat] || 0) + (Number(e.amount) || 0);
        });
        const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

        categoryChartInstance = new Chart(catCanvas.getContext("2d"), {
            type: "doughnut",
            data: {
                labels: entries.map(([k]) => k),
                datasets: [{
                    data: entries.map(([, v]) => v),
                    backgroundColor: entries.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]),
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "66%",
                plugins: { legend: { display: false } }
            }
        });
    }

    const cfCanvas = container.querySelector("#money-cashflow-chart");
    if (cfCanvas && cashflowViewMode === "chart") {
        cashflowChartInstance = new Chart(cfCanvas.getContext("2d"), {
            type: "bar",
            data: {
                labels: sixMonthSeries.map((mo) => mo.label),
                datasets: [
                    { label: "Income", data: sixMonthSeries.map((mo) => mo.income), backgroundColor: "rgba(16, 185, 129, 0.72)", borderRadius: 6 },
                    { label: "Expenses", data: sixMonthSeries.map((mo) => mo.expense), backgroundColor: "rgba(244, 63, 94, 0.72)", borderRadius: 6 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { ticks: { color: tickColor }, grid: { display: false } },
                    y: { ticks: { color: tickColor }, grid: { color: gridColor } }
                },
                plugins: { legend: { labels: { color: tickColor, usePointStyle: true } } }
            }
        });
    }
}

// ============================================================================
// TAB 2: INCOME & EXPENSE LEDGER (LIVE SEARCH + SLIDE-LEFT GLIDER + CRUD)
// ============================================================================

function renderTransactionsListMarkup(periodExpenses, periodIncomes) {
    const q = txSearchQuery.trim().toLowerCase();
    const combined = [...periodIncomes, ...periodExpenses]
        .filter((t) => txTypeFilter === "all" || t.recordType === txTypeFilter)
        .filter((t) => txCategoryFilter === "all" || (t.category || "Other") === txCategoryFilter)
        .filter((t) => {
            if (!q) return true;
            return `${t.title || ""} ${t.category || ""} ${t.date || ""}`.toLowerCase().includes(q);
        })
        .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));

    if (combined.length === 0) {
        return `<div class="subtle-card p-8 text-center text-xs muted-text">No transactions recorded for ${escapeHtml(formatPeriodLabel())} with these filters.</div>`;
    }

    return `
        <div class="space-y-2">
            <div class="sm:hidden flex items-center justify-between text-[10.5px] font-semibold muted-text px-1 pb-0.5">
                <span>${combined.length} transaction${combined.length === 1 ? "" : "s"}</span>
                <span>← Slide left or tap long titles</span>
            </div>
            ${combined.map((t) => {
                const isInc = t.recordType === "income";
                const isPriv = t._storage === "private" || t.scope === "personal";
                const person = getProfileById(t.profileId);
                const displayTitle = t.title || t.category || (isInc ? "Income" : "Expense");
                return `
                    <div data-fin-card="${escapeHtml(t.id)}" class="grocery-swipe-row subtle-card px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 sm:gap-3">
                        <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                            <span class="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0 ${isInc ? "bg-emerald-500/15" : "bg-rose-500/15"}">
                                ${renderKawaiiIcon(isInc ? "sparkles" : "money", { size: "sm", animate: false })}
                            </span>
                            <div class="min-w-0 flex-1">
                                <div class="grocery-name-viewport" title="${escapeHtml(displayTitle)}">
                                    <span class="grocery-name-track text-sm font-bold">${escapeHtml(displayTitle)}</span>
                                </div>
                                <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                    <span>${escapeHtml(formatDateShort(t.date))} • ${escapeHtml(t.category || "Other")}</span>
                                    <span>• ${isPriv ? "🔒 Private" : "Shared"}</span>
                                    ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                </div>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                            <span class="font-display font-extrabold text-sm pr-0.5 sm:pr-1 ${isInc ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}">
                                ${isInc ? "+" : "-"}${formatCurrency(t.amount)}
                            </span>
                            ${canModifyItem(t) ? `
                                <button type="button" class="fin-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(t.id)}" title="Edit">
                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                </button>
                                <button type="button" class="fin-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(t.id)}" title="Delete">
                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                </button>
                            ` : ""}
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;
}

function renderTransactionsTab(periodExpenses, periodIncomes) {
    return `
        <div class="surface-card rounded-3xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-2 flex-1">
                    <input type="search" id="tx-search-input" value="${escapeHtml(txSearchQuery)}" class="app-input px-3.5 py-1.5 rounded-full text-xs w-full sm:w-48" placeholder="Search merchant or note...">
                    <select id="tx-type-filter" class="app-input px-3.5 py-1.5 rounded-full text-xs font-semibold">
                        <option value="all" ${txTypeFilter === "all" ? "selected" : ""}>All Types</option>
                        <option value="expense" ${txTypeFilter === "expense" ? "selected" : ""}>Expenses</option>
                        <option value="income" ${txTypeFilter === "income" ? "selected" : ""}>Income</option>
                    </select>
                    <select id="tx-cat-filter" class="app-input px-3.5 py-1.5 rounded-full text-xs font-semibold">
                        ${renderFinanceCategoryOptions(txCategoryFilter, { includeAll: true, allowCustomOther: false })}
                    </select>
                </div>
                <div class="flex gap-2">
                    <button type="button" id="tx-add-inc-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Income</button>
                    <button type="button" id="tx-add-exp-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs">+ Expense</button>
                </div>
            </div>

            <div id="tx-list-mount">
                ${renderTransactionsListMarkup(periodExpenses, periodIncomes)}
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 3: SMART BUDGET ENVELOPES WITH LIVE "TODAY" PACE MARKER
// ============================================================================

function renderBudgetsTab(budgets, periodExpenses, elapsedInfo) {
    const computed = budgets.map((b) => {
        const rawLimit = Number(b.amount) || 0;
        const effectiveLimit = periodMode === "yearly"
            ? (b.period === "yearly" ? rawLimit : rawLimit * 12)
            : (b.period === "yearly" ? rawLimit / 12 : rawLimit);

        const spentInCat = periodExpenses
            .filter((e) => (e.category || "Other") === (b.category || b.title))
            .filter((e) => !b.profileId || b.profileId === "all" || e.profileId === b.profileId)
            .reduce((s, e) => s + (Number(e.amount) || 0), 0);

        const pct = effectiveLimit > 0 ? Math.min(100, Math.round((spentInCat / effectiveLimit) * 100)) : 0;
        const over = spentInCat > effectiveLimit;
        return { b, effectiveLimit, spentInCat, pct, over };
    });

    const watchlist = computed.filter((x) => x.pct >= 85 || x.over);

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Smart Budget Envelopes</h2>
                        <p class="text-xs muted-text">The vertical marker shows today's pace (${elapsedInfo.elapsedPct}% of ${periodMode === "yearly" ? "year" : "month"} elapsed).</p>
                    </div>
                </div>
                <button type="button" id="money-add-budget-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Set Envelope</button>
            </div>

            ${watchlist.length > 0 ? `
                <div class="surface-card rounded-2xl p-3.5 border-l-4 border-amber-400 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span class="font-extrabold">⚡ Category Watchlist (${watchlist.length} near or over limit):</span>
                    <div class="flex flex-wrap gap-1.5">
                        ${watchlist.map((w) => `
                            <span class="px-2.5 py-0.5 rounded-full font-bold ${w.over ? "bg-rose-500/20 text-rose-500" : "bg-amber-500/20 text-amber-700 dark:text-amber-300"}">
                                ${escapeHtml(w.b.category || w.b.title)} (${w.over ? "Over" : `${w.pct}%`})
                            </span>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            ${computed.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("goals", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No budget envelopes configured yet</h3>
                    <p class="text-xs muted-text">Add category envelopes like Groceries ($600/mo), Dining ($200/mo), or Teen Allowance ($60/mo).</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                    ${computed.map(({ b, effectiveLimit, spentInCat, pct, over }) => {
                        const person = getProfileById(b.profileId);
                        const isPriv = b._storage === "private" || b.scope === "personal";
                        const aheadOfPace = elapsedInfo.isCurrentPeriod && !over && pct > elapsedInfo.elapsedPct + 12;

                        return `
                            <article data-fin-card="${escapeHtml(b.id)}" class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 h-full">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            <p class="font-display font-bold text-base truncate">${escapeHtml(b.category || b.title)}</p>
                                            ${aheadOfPace ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">Fast pace</span>` : ""}
                                        </div>
                                        <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                            <span>${isPriv ? "🔒 Private" : "Shared"} • ${escapeHtml(b.period || "monthly")}</span>
                                            ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                        </div>
                                    </div>
                                    ${canModifyItem(b) ? `
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="fin-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(b.id)}" title="Edit budget">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="fin-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(b.id)}" title="Delete budget">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    ` : ""}
                                </div>

                                <div class="space-y-1.5">
                                    <div class="flex justify-between text-xs font-bold">
                                        <span>${formatCurrency(spentInCat)} spent</span>
                                        <span class="${over ? "text-rose-500" : "muted-text"}">of ${formatCurrency(effectiveLimit)}</span>
                                    </div>
                                    <div class="relative w-full h-3 rounded-full bg-black/10 dark:bg-white/10">
                                        <div class="h-full rounded-full transition-all duration-500 ${over ? "bg-rose-500" : pct > 80 ? "bg-amber-500" : "bg-teal-500"}" style="width:${pct}%"></div>
                                        ${elapsedInfo.isCurrentPeriod ? `
                                            <span
                                                class="fin-pace-needle"
                                                style="left:${Math.min(97, Math.max(3, elapsedInfo.elapsedPct))}%;"
                                                title="Today's Pace (${elapsedInfo.elapsedPct}% of period elapsed)"
                                            ></span>
                                        ` : ""}
                                    </div>
                                    <div class="flex items-center justify-between gap-2 pt-0.5">
                                        <p class="text-[11px] font-semibold ${over ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}">
                                            ${over ? `${formatCurrency(spentInCat - effectiveLimit)} over budget` : `${formatCurrency(effectiveLimit - spentInCat)} left`}
                                        </p>
                                        <button type="button" data-quick-cat-expense="${escapeHtml(b.category || b.title)}" class="btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-bold">
                                            + Expense
                                        </button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// TAB 4: BILLS, SUBSCRIPTION AUDIT & SNOWBALL vs. AVALANCHE DEBT SIMULATOR
// ============================================================================

function renderBillsDebtTab(obligations) {
    const bills = obligations.filter((o) => o.recordType === "bill").sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const subs = obligations.filter((o) => o.recordType === "subscription").sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
    const debts = obligations.filter((o) => o.recordType === "debt").sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0));

    const monthlySubCost = subs.reduce((sum, s) => sum + normalizeToMonthly(s.amount, s.recurring), 0);
    const yearlySubCost = monthlySubCost * 12;
    const totalDebtBalance = debts.reduce((sum, d) => sum + (Number(d.balance) || 0), 0);

    const upcoming30 = obligations
        .filter((o) => !o.paidForCurrentCycle && o.dueDate)
        .map((o) => ({ ...o, daysLeft: getDaysFromToday(o.dueDate) }))
        .filter((o) => o.daysLeft !== null && o.daysLeft <= 30)
        .sort((a, b) => a.daysLeft - b.daysLeft);

    const snowball = simulateDebtPayoff(debts, debtExtraMonthly, "snowball");
    const avalanche = simulateDebtPayoff(debts, debtExtraMonthly, "avalanche");
    const interestSaved = Math.max(0, Math.round((snowball.totalInterest - avalanche.totalInterest) * 100) / 100);

    const renderRow = (item) => {
        const daysLeft = getDaysFromToday(item.dueDate);
        const urgent = !item.paidForCurrentCycle && daysLeft !== null && daysLeft <= 5;
        const kwIcon = item.recordType === "debt" ? "money" : item.recordType === "subscription" ? "clock" : "calendar";
        const annualSub = item.recordType === "subscription" ? normalizeToMonthly(item.amount, item.recurring) * 12 : 0;

        return `
            <div data-fin-card="${escapeHtml(item.id)}" class="grocery-swipe-row subtle-card p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                    <div class="min-w-0 flex-1">
                        <div class="grocery-name-viewport" title="${escapeHtml(item.title)}">
                            <span class="grocery-name-track font-bold text-sm">${escapeHtml(item.title)}</span>
                        </div>
                        <p class="text-xs muted-text mt-0.5">
                            ${formatCurrency(item.amount)}/${escapeHtml(item.recurring || "monthly")}
                            ${annualSub > 0 ? ` • <strong class="text-amber-600 dark:text-amber-300">${formatCurrency(annualSub)}/yr</strong>` : ""}
                            ${item.balance ? ` • Bal: <strong>${formatCurrency(item.balance)}</strong>` : ""}
                            ${Number(item.apr) > 0 ? ` • <strong>${Number(item.apr)}% APR</strong>` : ""}
                            ${item.dueDate ? ` • Due: <strong class="${urgent ? "text-rose-500" : ""}">${escapeHtml(formatDateShort(item.dueDate))}</strong>` : ""}
                        </p>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 flex-shrink-0">
                    ${canModifyItem(item) ? `
                        <button type="button" class="fin-pay-bill-btn btn-primary px-3 py-1.5 rounded-full text-xs" data-fin-id="${escapeHtml(item.id)}">
                            ✓ Paid
                        </button>
                        <button type="button" class="fin-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(item.id)}" title="Edit">
                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                        </button>
                        <button type="button" class="fin-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(item.id)}" title="Delete">
                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                        </button>
                    ` : ""}
                </div>
            </div>
        `;
    };

    return `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap gap-2 text-xs font-bold">
                    <span class="subtle-card px-3.5 py-1.5 rounded-full">🔁 Subs: ${formatCurrency(monthlySubCost)}/mo (${formatCurrency(yearlySubCost)}/yr)</span>
                    <span class="subtle-card px-3.5 py-1.5 rounded-full">💳 Debt Balance: ${formatCurrency(totalDebtBalance)}</span>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" data-add-obligation="bill" class="btn-primary px-3.5 py-2 rounded-full text-xs">+ Bill / Card</button>
                    <button type="button" data-add-obligation="subscription" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">+ Subscription</button>
                    <button type="button" data-add-obligation="debt" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">+ Debt / Loan</button>
                </div>
            </div>

            ${upcoming30.length > 0 ? `
                <section class="surface-card rounded-3xl p-4 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <h3 class="font-display font-bold text-sm flex items-center gap-1.5">
                            <span>📅</span>
                            <span>Upcoming 30-Day Bill &amp; Renewal Timeline (${upcoming30.length})</span>
                        </h3>
                        <span class="text-xs font-extrabold text-rose-500">
                            ${formatCurrency(upcoming30.reduce((s, o) => s + (Number(o.amount) || 0), 0))} upcoming
                        </span>
                    </div>
                    <div class="flex gap-2 overflow-x-auto custom-scroll pb-1">
                        ${upcoming30.map((o) => `
                            <div class="subtle-card px-3 py-2 flex-shrink-0 min-w-[165px] space-y-0.5 ${o.daysLeft <= 3 ? "border-rose-400/60" : ""}">
                                <div class="flex items-center justify-between gap-2 text-[10px] font-extrabold">
                                    <span class="${o.daysLeft <= 3 ? "text-rose-500" : "muted-text"}">
                                        ${o.daysLeft < 0 ? `${Math.abs(o.daysLeft)}d overdue` : o.daysLeft === 0 ? "Due Today!" : `In ${o.daysLeft}d`}
                                    </span>
                                    <span>${escapeHtml(formatDateShort(o.dueDate))}</span>
                                </div>
                                <p class="text-xs font-bold truncate">${escapeHtml(o.title)}</p>
                                <p class="font-display text-sm font-extrabold text-teal-600 dark:text-teal-400">${formatCurrency(o.amount)}</p>
                            </div>
                        `).join("")}
                    </div>
                </section>
            ` : ""}

            ${debts.length > 0 ? `
                <section class="surface-card rounded-3xl p-5 space-y-4" style="background: linear-gradient(145deg, rgba(139,92,246,0.10), rgba(16,185,129,0.08));">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-display font-bold text-lg flex items-center gap-2">
                                <span>🧮</span>
                                <span>Debt Snowball vs. Avalanche Simulator</span>
                            </h3>
                            <p class="text-xs muted-text">Slide extra monthly payoff money to compare exact Debt-Free Dates &amp; interest saved.</p>
                        </div>
                        <span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">
                            Extra Payoff: +${formatCurrency(debtExtraMonthly)}/mo
                        </span>
                    </div>

                    <div class="flex flex-wrap items-center gap-3">
                        <input type="range" id="debt-extra-slider" min="0" max="1500" step="25" value="${debtExtraMonthly}" class="flex-1 min-w-[180px] accent-violet-500">
                        <div class="flex flex-wrap gap-1">
                            ${[0, 100, 250, 500].map((v) => `
                                <button type="button" data-debt-extra-preset="${v}" class="duration-chip-btn ${debtExtraMonthly === v ? "active" : ""}">+$${v}</button>
                            `).join("")}
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <div class="fin-sim-card subtle-card p-4 space-y-1.5 border-l-4 border-sky-400">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-xs font-extrabold">❄️ Snowball (Smallest Balance First)</span>
                                <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300">Quick Wins</span>
                            </div>
                            <p class="font-display text-xl font-extrabold">${escapeHtml(snowball.debtFreeLabel)} <span class="text-xs font-semibold muted-text">(${snowball.months} mos)</span></p>
                            <p class="text-xs muted-text">Est. Interest: <strong>${formatCurrency(snowball.totalInterest)}</strong> • First focus: <strong>${escapeHtml(snowball.firstTarget)}</strong></p>
                        </div>

                        <div class="fin-sim-card subtle-card p-4 space-y-1.5 border-l-4 border-emerald-400">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-xs font-extrabold">🏔️ Avalanche (Highest APR First)</span>
                                <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">
                                    ${interestSaved > 1 ? `Saves ${formatCurrency(interestSaved)}` : "Lowest Interest"}
                                </span>
                            </div>
                            <p class="font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-300">${escapeHtml(avalanche.debtFreeLabel)} <span class="text-xs font-semibold muted-text">(${avalanche.months} mos)</span></p>
                            <p class="text-xs muted-text">Est. Interest: <strong>${formatCurrency(avalanche.totalInterest)}</strong> • First focus: <strong>${escapeHtml(avalanche.firstTarget)}</strong></p>
                        </div>
                    </div>
                </section>
            ` : ""}

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                <section class="surface-card rounded-3xl p-5 flex flex-col gap-3 h-full">
                    <h3 class="font-display font-bold text-base flex items-center gap-2">
                        ${renderKawaiiIcon("calendar", { size: "sm", animate: false })}
                        <span>Bills &amp; Credit Cards (${bills.length})</span>
                    </h3>
                    ${bills.length === 0 ? `<p class="text-xs muted-text">No bills or credit cards added yet.</p>` : `<div class="space-y-2.5">${bills.map(renderRow).join("")}</div>`}
                </section>

                <div class="flex flex-col gap-5">
                    <section class="surface-card rounded-3xl p-5 space-y-3 flex-1">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="font-display font-bold text-base flex items-center gap-2">
                                ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                                <span>Subscription Audit (${subs.length})</span>
                            </h3>
                            <span class="text-[11px] font-extrabold text-amber-600 dark:text-amber-300">${formatCurrency(yearlySubCost)}/yr</span>
                        </div>
                        ${subs.length === 0 ? `<p class="text-xs muted-text">Track streaming, software, gym, and memberships with automatic annual cost totals.</p>` : `<div class="space-y-2.5">${subs.map(renderRow).join("")}</div>`}
                    </section>

                    <section class="surface-card rounded-3xl p-5 space-y-3 flex-1">
                        <h3 class="font-display font-bold text-base flex items-center gap-2">
                            ${renderKawaiiIcon("money", { size: "sm", animate: false })}
                            <span>Debt Payoff Tracker (${debts.length})</span>
                        </h3>
                        ${debts.length === 0 ? `<p class="text-xs muted-text">Add student loans, auto loans, or credit card balances (with APR %) to unlock the Payoff Simulator.</p>` : `<div class="space-y-2.5">${debts.map(renderRow).join("")}</div>`}
                    </section>
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 5: SAVINGS JARS & EMERGENCY RUNWAY
// ============================================================================

function renderSavingsTab(savingsGoals, avgMonthlySpend) {
    const emergencyFunds = savingsGoals.filter((s) => s.isEmergency);
    const otherGoals = savingsGoals.filter((s) => !s.isEmergency);

    const renderGoalCard = (g) => {
        const cur = Number(g.currentAmount) || 0;
        const target = Math.max(1, Number(g.targetAmount) || 100);
        const pct = Math.min(100, Math.round((cur / target) * 100));
        const isPriv = g._storage === "private" || g.scope === "personal";
        const monthsCovered = g.isEmergency && avgMonthlySpend > 0 ? Math.round((cur / avgMonthlySpend) * 10) / 10 : null;

        return `
            <article data-fin-card="${escapeHtml(g.id)}" class="surface-card rounded-2xl p-5 flex flex-col justify-between gap-3 h-full ${g.isEmergency ? "border-l-4 border-emerald-500" : ""}">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${g.isEmergency ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                            ${renderKawaiiIcon(g.isEmergency ? "family" : "sparkles", { size: "xs", animate: false })}
                            <span>${g.isEmergency ? "Emergency Fund" : "Savings Jar"}</span>
                        </span>
                        <h3 class="font-display font-bold text-lg mt-1.5 break-words">${escapeHtml(g.title)}</h3>
                        <p class="text-[11px] muted-text">
                            ${isPriv ? "🔒 Private" : "Shared"}
                            ${g.targetDate ? ` • Target: ${escapeHtml(formatDateShort(g.targetDate))}` : ""}
                            ${monthsCovered !== null ? ` • 🛡️ ${monthsCovered} mos covered` : ""}
                        </p>
                    </div>
                    ${canModifyItem(g) ? `
                        <div class="flex items-center gap-1 flex-shrink-0">
                            <button type="button" class="fin-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(g.id)}" title="Edit goal">
                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                            </button>
                            <button type="button" class="fin-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-fin-id="${escapeHtml(g.id)}" title="Delete goal">
                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                            </button>
                        </div>
                    ` : ""}
                </div>

                <div>
                    <div class="flex justify-between text-xs font-bold mb-1">
                        <span>${formatCurrency(cur)} saved</span>
                        <span>${pct}% of ${formatCurrency(target)}</span>
                    </div>
                    <div class="w-full h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500" style="width:${pct}%"></div>
                    </div>
                </div>

                ${canModifyItem(g) ? `
                    <div class="flex flex-wrap gap-1.5 pt-1">
                        <button type="button" class="fin-deposit-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-fin-id="${escapeHtml(g.id)}" data-delta="50">+$50</button>
                        <button type="button" class="fin-deposit-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-fin-id="${escapeHtml(g.id)}" data-delta="100">+$100</button>
                        <button type="button" class="fin-deposit-custom-btn btn-primary px-3.5 py-1 rounded-full text-xs ml-auto" data-fin-id="${escapeHtml(g.id)}">+ Add / Update</button>
                    </div>
                ` : ""}
            </article>
        `;
    };

    return `
        <div class="space-y-5">
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("sparkles", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Savings Jars &amp; Emergency Runway</h2>
                        <p class="text-xs muted-text">Build 3–6 month safety nets, vacation jars, college funds, or big-purchase milestones.</p>
                    </div>
                </div>
                <button type="button" id="money-add-savings-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Savings Jar</button>
            </div>

            ${savingsGoals.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("money", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No savings jars yet</h3>
                    <p class="text-xs muted-text">Start with a 3–6 month Emergency Fund or a specific family savings milestone.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                    ${[...emergencyFunds, ...otherGoals].map(renderGoalCard).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// ADD & EDIT MODALS
// ============================================================================

function renderScopeField(canEditHousehold, existing = null) {
    if (existing) {
        const isPriv = existing._storage === "private" || existing.scope === "personal";
        return `<p class="text-[11px] muted-text">${isPriv ? "🔒 Stored in your Private Personal finance vault." : "Stored in Shared Household finances."}</p>`;
    }
    if (!canEditHousehold) {
        return `<input type="hidden" name="scope" value="personal"><p class="text-[11px] muted-text">🔒 Saved to your Private Personal finance vault.</p>`;
    }
    return `
        <div>
            <label class="block text-xs font-semibold muted-text mb-1">Privacy &amp; Budget Scope</label>
            <select name="scope" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                <option value="household" ${scopeFilter !== "personal" ? "selected" : ""}>Shared Household</option>
                <option value="personal" ${scopeFilter === "personal" ? "selected" : ""}>Strictly Private (Only Me)</option>
            </select>
        </div>
    `;
}

function openTransactionModal(recordType, canEditHousehold, existing = null, prefillCategory = null) {
    const isEdit = Boolean(existing);
    const activeType = existing?.recordType || recordType;
    const isInc = activeType === "income";
    const t = existing || {
        title: "",
        amount: "",
        date: getTodayISO(),
        category: prefillCategory || (isInc ? "Income / Salary" : FINANCE_CATEGORIES[0]),
        profileId: state.activeProfileId || "all"
    };

    openModal(
        isEdit ? (isInc ? "Edit Income" : "Edit Expense") : (isInc ? "Log Income" : "Log Expense"),
        `
        <form id="money-tx-form" class="space-y-3.5">
            ${isEdit ? `
                <select name="recordType" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                    <option value="expense" ${activeType === "expense" ? "selected" : ""}>Expense</option>
                    <option value="income" ${activeType === "income" ? "selected" : ""}>Income</option>
                </select>
            ` : ""}
            <input name="title" required value="${escapeHtml(t.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isInc ? "e.g., Paycheck, Freelance Project, Allowance" : "e.g., Trader Joe's Groceries, Gas, Kids Shoes"}">
            <div class="grid grid-cols-2 gap-3">
                <input type="number" step="0.01" min="0.01" name="amount" required value="${escapeHtml(String(t.amount ?? ""))}" class="app-input px-3 py-2 rounded-2xl text-sm" placeholder="Amount ($)">
                <input type="date" name="date" value="${escapeHtml(t.date || getTodayISO())}" required class="app-input px-3 py-2 rounded-2xl text-sm">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="category" id="money-tx-cat-select" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderFinanceCategoryOptions(t.category || "Other", { allowCustomOther: true })}
                </select>
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(t.profileId || "all", true)}
                </select>
            </div>
            <div id="money-tx-custom-cat-wrap" class="hidden">
                <label class="block text-xs font-semibold muted-text mb-1">Custom Category Name (Auto-Saves to Expense &amp; Income)</label>
                <input name="customCategory" id="money-tx-custom-cat-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="${isInc ? 'e.g., Side Hustle, Bonus, Gift (leave blank for Other)' : 'e.g., Baby Gear, Coffee, Home Decor (leave blank for Other)'}">
            </div>
            ${renderScopeField(canEditHousehold, existing)}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="money-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : `Save ${isInc ? "Income" : "Expense"}`}</button>
            </div>
        </form>
        `,
        {
            onMount: (bodyEl) => {
                bindOtherCategoryInput(
                    bodyEl,
                    "#money-tx-cat-select",
                    "#money-tx-custom-cat-wrap",
                    "#money-tx-custom-cat-input"
                );
                bodyEl.querySelector("#money-modal-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#money-tx-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const finalType = isEdit ? (fd.get("recordType") || activeType) : activeType;
                    const amount = parseFloat(fd.get("amount")) || 0;
                    const category = resolveFinanceCategoryInput(fd.get("category"), fd.get("customCategory"));
                    const savedNewCategory = await persistCustomFinanceCategory(category);

                    const payload = {
                        recordType: finalType,
                        title: fd.get("title").trim(),
                        amount,
                        date: fd.get("date") || getTodayISO(),
                        category,
                        profileId: fd.get("profileId") || "all",
                        updatedAt: serverTimestamp()
                    };

                    if (isEdit) {
                        await updateDoc(getFinanceDocRefForItem(existing), payload);
                        showToast(
                            savedNewCategory
                                ? `Updated & saved "${category}" to categories!`
                                : "Transaction updated!",
                            "success"
                        );
                    } else {
                        const scope = fd.get("scope") || "personal";
                        await addDoc(getFinanceColRef(scope), {
                            ...payload,
                            scope,
                            ownerUid: state.userId,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        if (finalType === "expense") {
                            await evaluateCustomRules("expense_added", {
                                title: payload.title,
                                amount,
                                category: payload.category,
                                profileId: payload.profileId
                            }, showToast);
                        }
                        showToast(
                            savedNewCategory
                                ? `${finalType === "income" ? "Income" : "Expense"} recorded & saved "${category}" category!`
                                : `${finalType === "income" ? "Income" : "Expense"} recorded!`,
                            "success"
                        );
                    }
                    closeModal();
                });
            }
        }
    );
}

function openBudgetModal(canEditHousehold, existing = null) {
    const isEdit = Boolean(existing);
    const b = existing || {
        category: FINANCE_CATEGORIES.find((c) => c !== "Income / Salary") || "Groceries",
        amount: "",
        period: "monthly",
        profileId: state.activeProfileId || "all"
    };

    openModal(isEdit ? "Edit Budget Envelope" : "Create Budget Envelope", `
        <form id="money-budget-form" class="space-y-3.5">
            <select name="category" id="money-budget-cat-select" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold">
                ${renderFinanceCategoryOptions(b.category || b.title || "Groceries", { excludeIncome: true, allowCustomOther: true })}
            </select>
            <div id="money-budget-custom-cat-wrap" class="hidden">
                <label class="block text-xs font-semibold muted-text mb-1">Custom Category Name (Auto-Saves)</label>
                <input name="customCategory" id="money-budget-custom-cat-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., Baby Gear, Coffee, Date Night (leave blank for Other)">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <input type="number" step="1" min="1" name="amount" required value="${escapeHtml(String(b.amount ?? ""))}" class="app-input px-3 py-2 rounded-2xl text-sm" placeholder="Limit ($)">
                <select name="period" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    <option value="monthly" ${(b.period || "monthly") === "monthly" ? "selected" : ""}>Per Month</option>
                    <option value="yearly" ${b.period === "yearly" ? "selected" : ""}>Per Year</option>
                </select>
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                ${renderProfileSelectOptions(b.profileId || "all", true)}
            </select>
            ${renderScopeField(canEditHousehold, existing)}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="budget-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Envelope"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bindOtherCategoryInput(
                bodyEl,
                "#money-budget-cat-select",
                "#money-budget-custom-cat-wrap",
                "#money-budget-custom-cat-input"
            );
            bodyEl.querySelector("#budget-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#money-budget-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const category = resolveFinanceCategoryInput(fd.get("category"), fd.get("customCategory"));
                await persistCustomFinanceCategory(category);

                const payload = {
                    recordType: "budget",
                    title: category,
                    category,
                    amount: parseFloat(fd.get("amount")) || 0,
                    period: fd.get("period") || "monthly",
                    profileId: fd.get("profileId") || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(getFinanceDocRefForItem(existing), payload);
                    showToast(`Updated budget for ${category}!`, "success");
                } else {
                    const scope = fd.get("scope") || "personal";
                    await addDoc(getFinanceColRef(scope), {
                        ...payload,
                        scope,
                        ownerUid: state.userId,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Budget envelope set for ${category}!`, "success");
                }
                closeModal();
            });
        }
    });
}

function openObligationModal(recordType, canEditHousehold, existing = null) {
    const isEdit = Boolean(existing);
    const activeType = existing?.recordType || recordType;
    const titleMap = {
        bill: isEdit ? "Edit Bill / Credit Card" : "Add Bill / Credit Card",
        subscription: isEdit ? "Edit Subscription" : "Add Subscription",
        debt: isEdit ? "Edit Debt / Loan" : "Add Debt / Loan"
    };
    const o = existing || {
        title: "",
        amount: "",
        balance: "",
        apr: "",
        dueDate: getTodayISO(),
        recurring: "monthly",
        category: activeType === "subscription" ? "Subscriptions" : activeType === "debt" ? "Debt Payment" : "Utilities & Internet"
    };

    openModal(titleMap[activeType] || "Payment", `
        <form id="money-ob-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(o.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${activeType === "subscription" ? "e.g., Spotify Family, Cloud Storage" : activeType === "debt" ? "e.g., Auto Loan, Student Loan, Credit Card" : "e.g., Rent, Electric Bill, Chase Sapphire Card"}">
            <div class="grid grid-cols-2 gap-3">
                <input type="number" step="0.01" min="0.01" name="amount" required value="${escapeHtml(String(o.amount ?? ""))}" class="app-input px-3 py-2 rounded-2xl text-sm" placeholder="${activeType === "debt" ? "Min Monthly Pay ($)" : "Amount ($)"}">
                <input type="date" name="dueDate" value="${escapeHtml(o.dueDate || getTodayISO())}" required class="app-input px-3 py-2 rounded-2xl text-sm">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="recurring" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    <option value="monthly" ${(o.recurring || "monthly") === "monthly" ? "selected" : ""}>Monthly</option>
                    <option value="yearly" ${o.recurring === "yearly" ? "selected" : ""}>Yearly</option>
                    <option value="weekly" ${o.recurring === "weekly" ? "selected" : ""}>Weekly</option>
                    <option value="once" ${o.recurring === "once" ? "selected" : ""}>One-Time</option>
                </select>
                ${activeType === "debt"
                    ? `<input type="number" step="0.01" min="0" name="balance" required value="${escapeHtml(String(o.balance ?? ""))}" class="app-input px-3 py-2 rounded-2xl text-sm" placeholder="Total Balance ($)">`
                    : `<select name="category" id="money-ob-cat-select" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${renderFinanceCategoryOptions(o.category || "Utilities & Internet", { allowCustomOther: true })}</select>`
                }
            </div>
            ${activeType !== "debt" ? `
                <div id="money-ob-custom-cat-wrap" class="hidden">
                    <label class="block text-xs font-semibold muted-text mb-1">Custom Category Name (Auto-Saves)</label>
                    <input name="customCategory" id="money-ob-custom-cat-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., HOA, Cloud Apps, Gym (leave blank for Other)">
                </div>
            ` : `
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Interest Rate / APR % (Used in Snowball vs. Avalanche Simulator)</label>
                    <input type="number" step="0.01" min="0" max="99" name="apr" value="${escapeHtml(String(o.apr ?? ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., 6.5 or 19.99">
                </div>
            `}
            ${renderScopeField(canEditHousehold, existing)}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="ob-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            if (activeType !== "debt") {
                bindOtherCategoryInput(
                    bodyEl,
                    "#money-ob-cat-select",
                    "#money-ob-custom-cat-wrap",
                    "#money-ob-custom-cat-input"
                );
            }
            bodyEl.querySelector("#ob-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#money-ob-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const category = activeType === "debt"
                    ? "Debt Payment"
                    : resolveFinanceCategoryInput(
                        fd.get("category") || (activeType === "subscription" ? "Subscriptions" : "Utilities & Internet"),
                        fd.get("customCategory")
                    );
                await persistCustomFinanceCategory(category);

                const payload = {
                    recordType: activeType,
                    title: fd.get("title").trim(),
                    amount: parseFloat(fd.get("amount")) || 0,
                    balance: activeType === "debt" ? (parseFloat(fd.get("balance")) || 0) : 0,
                    apr: activeType === "debt" ? Math.max(0, parseFloat(fd.get("apr")) || 0) : 0,
                    dueDate: fd.get("dueDate"),
                    recurring: fd.get("recurring") || "monthly",
                    category,
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(getFinanceDocRefForItem(existing), payload);
                    showToast("Payment details updated!", "success");
                } else {
                    const scope = fd.get("scope") || "personal";
                    await addDoc(getFinanceColRef(scope), {
                        ...payload,
                        paidForCurrentCycle: false,
                        scope,
                        ownerUid: state.userId,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Saved & synced with payment reminders!", "success");
                }
                closeModal();
            });
        }
    });
}

function openSavingsModal(canEditHousehold, existing = null) {
    const isEdit = Boolean(existing);
    const s = existing || {
        title: "",
        currentAmount: 0,
        targetAmount: "",
        targetDate: "",
        isEmergency: false
    };

    openModal(isEdit ? "Edit Savings Jar" : "Create Savings / Emergency Jar", `
        <form id="money-sav-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., 6-Month Emergency Fund, Summer Vacation">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-[11px] muted-text mb-1">Current Saved ($)</label>
                    <input type="number" step="0.01" min="0" name="currentAmount" value="${escapeHtml(String(s.currentAmount ?? 0))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Target Goal ($)</label>
                    <input type="number" step="0.01" min="1" name="targetAmount" required value="${escapeHtml(String(s.targetAmount ?? ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="5000">
                </div>
            </div>
            <div>
                <label class="block text-[11px] muted-text mb-1">Target Date (Optional)</label>
                <input type="date" name="targetDate" value="${escapeHtml(s.targetDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
            </div>
            <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input type="checkbox" name="isEmergency" class="app-checkbox" ${s.isEmergency ? "checked" : ""}>
                <span>Mark as Emergency Savings Fund (calculates monthly runway)</span>
            </label>
            ${renderScopeField(canEditHousehold, existing)}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sav-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Jar"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sav-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#money-sav-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "savings",
                    title: fd.get("title").trim(),
                    currentAmount: parseFloat(fd.get("currentAmount")) || 0,
                    targetAmount: parseFloat(fd.get("targetAmount")) || 100,
                    targetDate: fd.get("targetDate") || "",
                    isEmergency: fd.get("isEmergency") === "on",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(getFinanceDocRefForItem(existing), payload);
                    showToast("Savings jar updated!", "success");
                } else {
                    const scope = fd.get("scope") || "personal";
                    await addDoc(getFinanceColRef(scope), {
                        ...payload,
                        scope,
                        ownerUid: state.userId,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Savings jar created!", "success");
                }
                closeModal();
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindTransactionRowButtons(rootEl, items, canEditHousehold) {
    if (!rootEl) return;

    rootEl.querySelectorAll(".fin-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = items.find((i) => i.id === btn.dataset.finId);
            if (!item || !canModifyItem(item)) return;
            if (item.recordType === "income" || item.recordType === "expense") {
                openTransactionModal(item.recordType, canEditHousehold, item);
            } else if (item.recordType === "budget") {
                openBudgetModal(canEditHousehold, item);
            } else if (["bill", "subscription", "debt"].includes(item.recordType)) {
                openObligationModal(item.recordType, canEditHousehold, item);
            } else if (item.recordType === "savings") {
                openSavingsModal(canEditHousehold, item);
            }
        });
    });

    rootEl.querySelectorAll(".fin-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = items.find((i) => i.id === btn.dataset.finId);
            if (!item || !canModifyItem(item)) return;
            const ok = await confirmDeleteModal({
                title: "Delete financial record?",
                itemName: item.title || item.category || "Record"
            });
            if (!ok) return;
            await deleteDoc(getFinanceDocRefForItem(item));
            showToast("Record deleted.", "info");
        });
    });
}

function bindMoneyEvents(container, navigate, items, periodExpenses, periodIncomes, canSeeHousehold, canEditHousehold) {
    container.querySelector("#money-add-income-btn")?.addEventListener("click", () => openTransactionModal("income", canEditHousehold, null));
    container.querySelector("#money-add-expense-btn")?.addEventListener("click", () => openTransactionModal("expense", canEditHousehold, null));
    container.querySelector("#tx-add-inc-btn")?.addEventListener("click", () => openTransactionModal("income", canEditHousehold, null));
    container.querySelector("#tx-add-exp-btn")?.addEventListener("click", () => openTransactionModal("expense", canEditHousehold, null));
    container.querySelector("#money-add-budget-btn")?.addEventListener("click", () => openBudgetModal(canEditHousehold, null));
    container.querySelector("#money-add-savings-btn")?.addEventListener("click", () => openSavingsModal(canEditHousehold, null));

    container.querySelectorAll("[data-quick-cat-expense]").forEach((btn) => {
        btn.addEventListener("click", () => openTransactionModal("expense", canEditHousehold, null, btn.dataset.quickCatExpense));
    });

    container.querySelectorAll("[data-add-obligation]").forEach((btn) => {
        btn.addEventListener("click", () => openObligationModal(btn.dataset.addObligation, canEditHousehold, null));
    });

    container.querySelectorAll("[data-period-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            periodMode = btn.dataset.periodMode;
            renderMoney(container, navigate);
        });
    });

    container.querySelector("#money-prev-period")?.addEventListener("click", () => {
        selectedYearMonth = shiftYearMonth(selectedYearMonth, periodMode === "yearly" ? -12 : -1);
        renderMoney(container, navigate);
    });
    container.querySelector("#money-next-period")?.addEventListener("click", () => {
        selectedYearMonth = shiftYearMonth(selectedYearMonth, periodMode === "yearly" ? 12 : 1);
        renderMoney(container, navigate);
    });

    container.querySelectorAll("[data-money-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
            if (!canSeeHousehold && btn.dataset.moneyScope !== "personal") return;
            scopeFilter = btn.dataset.moneyScope;
            renderMoney(container, navigate);
        });
    });

    container.querySelectorAll("[data-money-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeMoneyTab = btn.dataset.moneyTab;
            renderMoney(container, navigate);
        });
    });

    container.querySelectorAll("[data-cf-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
            cashflowViewMode = btn.dataset.cfView === "chart" ? "chart" : "skyline";
            renderMoney(container, navigate);
        });
    });

    const txListMount = container.querySelector("#tx-list-mount");
    const refreshTxList = () => {
        if (!txListMount) return;
        txListMount.innerHTML = renderTransactionsListMarkup(periodExpenses, periodIncomes);
        bindTransactionRowButtons(txListMount, items, canEditHousehold);
        bindMoneySlideGliders(txListMount);
    };

    container.querySelector("#tx-search-input")?.addEventListener("input", (e) => {
        txSearchQuery = e.target.value;
        refreshTxList();
    });
    container.querySelector("#tx-type-filter")?.addEventListener("change", (e) => {
        txTypeFilter = e.target.value;
        refreshTxList();
    });
    container.querySelector("#tx-cat-filter")?.addEventListener("change", (e) => {
        txCategoryFilter = e.target.value;
        refreshTxList();
    });

    bindTransactionRowButtons(container, items, canEditHousehold);
    bindMoneySlideGliders(container);

    container.querySelector("#debt-extra-slider")?.addEventListener("change", (e) => {
        debtExtraMonthly = Math.max(0, Number(e.target.value) || 0);
        renderMoney(container, navigate);
    });

    container.querySelectorAll("[data-debt-extra-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
            debtExtraMonthly = Math.max(0, Number(btn.dataset.debtExtraPreset) || 0);
            renderMoney(container, navigate);
        });
    });

    container.querySelectorAll(".fin-pay-bill-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const item = items.find((i) => i.id === btn.dataset.finId);
            if (!item || !canModifyItem(item)) return;

            const payAmt = Number(item.amount) || 0;
            const scope = item._storage === "private" || item.scope === "personal" ? "personal" : "household";

            await addDoc(getFinanceColRef(scope), {
                recordType: "expense",
                title: `${item.title} (Payment)`,
                amount: payAmt,
                date: getTodayISO(),
                category: item.category || "Utilities & Internet",
                scope,
                ownerUid: state.userId,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });

            const updates = { lastPaidAt: getTodayISO(), updatedAt: serverTimestamp() };
            if (item.recordType === "debt") {
                updates.balance = Math.max(0, (Number(item.balance) || 0) - payAmt);
            }
            if (item.recurring && item.recurring !== "once") {
                updates.dueDate = advanceDueDate(item.dueDate, item.recurring);
                updates.paidForCurrentCycle = false;
            } else {
                updates.paidForCurrentCycle = true;
            }

            await updateDoc(getFinanceDocRefForItem(item), updates);

            const rect = e.target.getBoundingClientRect();
            createSparkleAnimation(rect.left + 20, rect.top + 10);
            showToast(`Recorded ${formatCurrency(payAmt)} payment for ${item.title}!`, "success");
        });
    });

    container.querySelectorAll(".fin-deposit-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const item = items.find((i) => i.id === btn.dataset.finId);
            if (!item || !canModifyItem(item)) return;
            const delta = Number(btn.dataset.delta) || 0;
            await updateDoc(getFinanceDocRefForItem(item), {
                currentAmount: (Number(item.currentAmount) || 0) + delta,
                updatedAt: serverTimestamp()
            });
            const rect = e.target.getBoundingClientRect();
            createSparkleAnimation(rect.left + 15, rect.top + 10);
            showToast(`Added ${formatCurrency(delta)} to ${item.title}!`, "success");
        });
    });

    container.querySelectorAll(".fin-deposit-custom-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = items.find((i) => i.id === btn.dataset.finId);
            if (!item || !canModifyItem(item)) return;
            openModal(`Update "${item.title}"`, `
                <form id="sav-upd-form" class="space-y-3">
                    <label class="block text-xs font-semibold muted-text">Add Deposit Amount ($)</label>
                    <input type="number" step="0.01" name="delta" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., 250 (use negative to withdraw)">
                    <div class="flex gap-2.5 pt-1">
                        <button type="button" id="sav-upd-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                        <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Update Balance</button>
                    </div>
                </form>
            `, {
                onMount: (bodyEl) => {
                    bodyEl.querySelector("#sav-upd-cancel")?.addEventListener("click", closeModal);
                    bodyEl.querySelector("#sav-upd-form")?.addEventListener("submit", async (e) => {
                        e.preventDefault();
                        const delta = parseFloat(new FormData(e.target).get("delta")) || 0;
                        const nextAmt = Math.max(0, (Number(item.currentAmount) || 0) + delta);
                        await updateDoc(getFinanceDocRefForItem(item), {
                            currentAmount: nextAmt,
                            updatedAt: serverTimestamp()
                        });
                        closeModal();
                        showToast(`Updated ${item.title} balance to ${formatCurrency(nextAmt)}!`, "success");
                    });
                }
            });
        });
    });
}
