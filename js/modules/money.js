// ============================================================================
// NestKnot — Budget & Financial Management Module
// Exports: renderMoney(container, navigate), cleanupMoneyCharts()
// Kawaii Icons • Chibi Avatars • Edit Everything • Cute Yes/No Delete
// ============================================================================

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
    getProfileById,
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

// --- Local Module UI State ---
let activeMoneyTab = "overview"; // 'overview' | 'transactions' | 'budgets' | 'bills' | 'savings'
let periodMode = "monthly"; // 'monthly' | 'yearly'
let selectedYearMonth = getTodayISO().slice(0, 7); // YYYY-MM
let scopeFilter = "all"; // 'all' | 'household' | 'personal'
let txTypeFilter = "all"; // 'all' | 'expense' | 'income'
let txCategoryFilter = "all";

let categoryChartInstance = null;
let cashflowChartInstance = null;

const CHART_PALETTE = [
    "#7c3aed", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899",
    "#14b8a6", "#f97316", "#6366f1", "#ef4444", "#84cc16"
];

// ============================================================================
// CLEANUP, STORAGE & PERSON HELPERS
// ============================================================================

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

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderMoney(container, navigate) {
    if (!container) return;
    cleanupMoneyCharts();

    const canSeeHousehold = canViewModule("finance");
    const canEditHousehold = canEditModule("finance");
    if (!canSeeHousehold) {
        scopeFilter = "personal";
    }

    const items = getFilteredFinanceItems();

    const periodExpenses = items.filter((i) => i.recordType === "expense" && matchesPeriod(i.date));
    const periodIncomes = items.filter((i) => i.recordType === "income" && matchesPeriod(i.date));
    const budgets = items.filter((i) => i.recordType === "budget");
    const obligations = items.filter((i) => ["bill", "subscription", "debt"].includes(i.recordType));
    const savingsGoals = items.filter((i) => i.recordType === "savings");

    const totalIncome = periodIncomes.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    const totalSpent = periodExpenses.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    const totalSaved = savingsGoals.reduce((sum, s) => sum + (Number(s.currentAmount) || 0), 0);
    const totalBudgetCap = budgets.reduce((sum, b) => {
        const amt = Number(b.amount) || 0;
        if (periodMode === "yearly") {
            return sum + (b.period === "yearly" ? amt : amt * 12);
        }
        return sum + (b.period === "yearly" ? amt / 12 : amt);
    }, 0);

    const availableBase = totalIncome > 0 ? totalIncome : totalBudgetCap;
    const remaining = availableBase - totalSpent;

    const upcomingBillsCount = obligations.filter((o) => !o.paidForCurrentCycle && o.dueDate && (getDaysFromToday(o.dueDate) ?? 99) <= 7).length;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(20,184,166,0.14), rgba(16,185,129,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("money", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                            Personal, Member &amp; Household Financial Hub
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Money &amp; Budgets</h1>
                        <p class="text-sm muted-text mt-0.5">
                            ${canSeeHousehold
                                ? "Track household and private budgets, income, expenses, bills, debts, subscriptions, and emergency savings."
                                : "Personal & Allowance Space — Your household admin has restricted shared household finances for your role."
                            }
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <button type="button" id="money-add-income-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                        + Income
                    </button>
                    <button type="button" id="money-add-expense-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Expense
                    </button>
                </div>
            </section>

            <!-- PERIOD & SCOPE FILTER BAR -->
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

            <!-- 4 FINANCIAL SNAPSHOT KPI CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">${totalIncome > 0 ? "Income / Available" : "Planned Budget"}</p>
                    <p class="font-display text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">${formatCurrency(availableBase)}</p>
                    <p class="text-[11px] muted-text mt-0.5">${escapeHtml(formatPeriodLabel())}</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Total Spent</p>
                    <p class="font-display text-xl sm:text-2xl font-extrabold text-rose-500 mt-1">${formatCurrency(totalSpent)}</p>
                    <p class="text-[11px] muted-text mt-0.5">${periodExpenses.length} expense${periodExpenses.length === 1 ? "" : "s"}</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Total Saved</p>
                    <p class="font-display text-xl sm:text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">${formatCurrency(totalSaved)}</p>
                    <p class="text-[11px] muted-text mt-0.5">${savingsGoals.length} active goal${savingsGoals.length === 1 ? "" : "s"}</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Remaining</p>
                    <p class="font-display text-xl sm:text-2xl font-extrabold ${remaining < 0 ? "text-rose-500" : "text-teal-600 dark:text-teal-400"} mt-1">${formatCurrency(remaining)}</p>
                    <p class="text-[11px] muted-text mt-0.5">${remaining < 0 ? "Over target" : "Available balance"}</p>
                </div>
            </section>

            <!-- SUBTABS -->
            <div class="subtab-bar">
                <button type="button" data-money-tab="overview" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "overview" ? "active" : ""}">
                    ${renderKawaiiIcon("money", { size: "xs", animate: false })}
                    <span>Reports &amp; Charts</span>
                </button>
                <button type="button" data-money-tab="transactions" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "transactions" ? "active" : ""}">
                    ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                    <span>Income &amp; Expenses (${periodExpenses.length + periodIncomes.length})</span>
                </button>
                <button type="button" data-money-tab="budgets" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "budgets" ? "active" : ""}">
                    ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                    <span>Budgets (${budgets.length})</span>
                </button>
                <button type="button" data-money-tab="bills" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "bills" ? "active" : ""}">
                    ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                    <span>Bills, Debt &amp; Subs (${obligations.length})${upcomingBillsCount > 0 ? ` • ${upcomingBillsCount}!` : ""}</span>
                </button>
                <button type="button" data-money-tab="savings" class="subtab-btn inline-flex items-center gap-1.5 ${activeMoneyTab === "savings" ? "active" : ""}">
                    ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                    <span>Savings &amp; Emergency (${savingsGoals.length})</span>
                </button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeMoneyTab === "overview"
                    ? renderOverviewTab(periodExpenses, periodIncomes, budgets, totalSpent, totalBudgetCap)
                    : activeMoneyTab === "transactions"
                        ? renderTransactionsTab(periodExpenses, periodIncomes)
                        : activeMoneyTab === "budgets"
                            ? renderBudgetsTab(budgets, periodExpenses)
                            : activeMoneyTab === "bills"
                                ? renderBillsDebtTab(obligations)
                                : renderSavingsTab(savingsGoals)
                }
            </div>
        </div>
    `;

    bindMoneyEvents(container, navigate, items, canSeeHousehold, canEditHousehold);

    if (activeMoneyTab === "overview") {
        mountMoneyCharts(container, items, periodExpenses);
    }
}

// ============================================================================
// TAB 1: FINANCIAL REPORTS & CHARTS
// ============================================================================

function renderOverviewTab(periodExpenses, periodIncomes, budgets, totalSpent, totalBudgetCap) {
    const byCat = {};
    periodExpenses.forEach((e) => {
        const cat = e.category || "Other";
        byCat[cat] = (byCat[cat] || 0) + (Number(e.amount) || 0);
    });
    const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <!-- Spending by Category Doughnut -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <h2 class="font-display font-bold text-lg flex items-center gap-2">
                    ${renderKawaiiIcon("money", { size: "sm", animate: false })}
                    <span>Spending by Category</span>
                </h2>
                ${sortedCats.length === 0 ? `
                    <div class="subtle-card p-8 text-center text-xs muted-text">Log expenses for ${escapeHtml(formatPeriodLabel())} to see your category breakdown.</div>
                ` : `
                    <div class="h-56 relative">
                        <canvas id="money-category-chart"></canvas>
                    </div>
                    <div class="space-y-1.5 pt-2 border-t app-border">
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
                `}
            </section>

            <!-- 6-Month Cashflow Trend + Budget Health -->
            <section class="lg:col-span-7 space-y-5">
                <div class="surface-card rounded-3xl p-5 space-y-3">
                    <h2 class="font-display font-bold text-lg flex items-center gap-2">
                        ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                        <span>6-Month Income vs. Expenses</span>
                    </h2>
                    <div class="h-60 relative">
                        <canvas id="money-cashflow-chart"></canvas>
                    </div>
                </div>

                <div class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-base flex items-center gap-2">
                            ${renderKawaiiIcon("sparkles", { size: "sm", animate: false })}
                            <span>Overall Budget Progress</span>
                        </h2>
                        <span class="text-xs font-bold muted-text">${totalBudgetCap > 0 ? `${Math.round((totalSpent / totalBudgetCap) * 100)}% used` : "No budgets set"}</span>
                    </div>
                    ${totalBudgetCap > 0 ? `
                        <div class="w-full h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full ${totalSpent > totalBudgetCap ? "bg-rose-500" : "bg-teal-500"}" style="width:${Math.min(100, Math.round((totalSpent / totalBudgetCap) * 100))}%"></div>
                        </div>
                        <p class="text-xs muted-text">${formatCurrency(totalSpent)} spent of ${formatCurrency(totalBudgetCap)} total budgeted across ${budgets.length} categories.</p>
                    ` : `
                        <p class="text-xs muted-text">Create category budgets under the Budgets tab to track spending limits automatically.</p>
                    `}
                </div>
            </section>
        </div>
    `;
}

function mountMoneyCharts(container, allScopedItems, periodExpenses) {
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
    if (cfCanvas) {
        const months = [];
        for (let i = -5; i <= 0; i++) {
            const ym = shiftYearMonth(selectedYearMonth, i);
            const [y, m] = ym.split("-").map(Number);
            const lbl = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
            months.push({ ym, lbl });
        }

        const incomeSeries = months.map((mo) =>
            allScopedItems
                .filter((i) => i.recordType === "income" && (i.date || "").startsWith(mo.ym))
                .reduce((s, i) => s + (Number(i.amount) || 0), 0)
        );
        const expenseSeries = months.map((mo) =>
            allScopedItems
                .filter((i) => i.recordType === "expense" && (i.date || "").startsWith(mo.ym))
                .reduce((s, i) => s + (Number(i.amount) || 0), 0)
        );

        cashflowChartInstance = new Chart(cfCanvas.getContext("2d"), {
            type: "bar",
            data: {
                labels: months.map((mo) => mo.lbl),
                datasets: [
                    { label: "Income", data: incomeSeries, backgroundColor: "rgba(16, 185, 129, 0.72)", borderRadius: 6 },
                    { label: "Expenses", data: expenseSeries, backgroundColor: "rgba(244, 63, 94, 0.72)", borderRadius: 6 }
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
// TAB 2: INCOME & EXPENSE TRANSACTIONS LEDGER (EDIT + CUTE DELETE)
// ============================================================================

function renderTransactionsTab(periodExpenses, periodIncomes) {
    const combined = [...periodIncomes, ...periodExpenses]
        .filter((t) => txTypeFilter === "all" || t.recordType === txTypeFilter)
        .filter((t) => txCategoryFilter === "all" || (t.category || "Other") === txCategoryFilter)
        .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));

    return `
        <div class="surface-card rounded-3xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-2">
                    <select id="tx-type-filter" class="app-input px-3.5 py-1.5 rounded-full text-xs font-semibold">
                        <option value="all" ${txTypeFilter === "all" ? "selected" : ""}>All Transactions</option>
                        <option value="expense" ${txTypeFilter === "expense" ? "selected" : ""}>Expenses Only</option>
                        <option value="income" ${txTypeFilter === "income" ? "selected" : ""}>Income Only</option>
                    </select>
                    <select id="tx-cat-filter" class="app-input px-3.5 py-1.5 rounded-full text-xs font-semibold">
                        <option value="all" ${txCategoryFilter === "all" ? "selected" : ""}>All Categories</option>
                        ${FINANCE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${txCategoryFilter === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
                    </select>
                </div>
                <div class="flex gap-2">
                    <button type="button" id="tx-add-inc-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Income</button>
                    <button type="button" id="tx-add-exp-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs">+ Expense</button>
                </div>
            </div>

            ${combined.length === 0 ? `
                <div class="subtle-card p-8 text-center text-xs muted-text">No transactions recorded for ${escapeHtml(formatPeriodLabel())} with these filters.</div>
            ` : `
                <div class="space-y-2">
                    ${combined.map((t) => {
                        const isInc = t.recordType === "income";
                        const isPriv = t._storage === "private" || t.scope === "personal";
                        const person = getProfileById(t.profileId);
                        return `
                            <div class="subtle-card px-4 py-3 flex items-center justify-between gap-3">
                                <div class="flex items-center gap-3 min-w-0">
                                    <span class="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0 ${isInc ? "bg-emerald-500/15" : "bg-rose-500/15"}">
                                        ${renderKawaiiIcon(isInc ? "sparkles" : "money", { size: "sm", animate: false })}
                                    </span>
                                    <div class="min-w-0">
                                        <p class="text-sm font-bold truncate">${escapeHtml(t.title || t.category)}</p>
                                        <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                            <span>${escapeHtml(formatDateShort(t.date))} • ${escapeHtml(t.category || "Other")}</span>
                                            <span>• ${isPriv ? "🔒 Private" : "Shared"}</span>
                                            ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-2 flex-shrink-0">
                                    <span class="font-display font-extrabold text-sm pr-1 ${isInc ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}">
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
            `}
        </div>
    `;
}

// ============================================================================
// TAB 3: MONTHLY & YEARLY BUDGETS (EDIT + CUTE DELETE)
// ============================================================================

function renderBudgetsTab(budgets, periodExpenses) {
    return `
        <div class="space-y-4">
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Category &amp; Member Budgets</h2>
                        <p class="text-xs muted-text">Compare actual ${periodMode} spending against your planned limits.</p>
                    </div>
                </div>
                <button type="button" id="money-add-budget-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Set Budget</button>
            </div>

            ${budgets.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("goals", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No budgets configured yet</h3>
                    <p class="text-xs muted-text">Add category budgets like Groceries ($600/mo), Dining ($200/mo), or Teen Allowance ($60/mo).</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${budgets.map((b) => {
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
                        const person = getProfileById(b.profileId);
                        const isPriv = b._storage === "private" || b.scope === "personal";

                        return `
                            <article class="surface-card rounded-2xl p-4 space-y-3">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="font-display font-bold text-base truncate">${escapeHtml(b.category || b.title)}</p>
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
                                <div>
                                    <div class="flex justify-between text-xs font-bold mb-1">
                                        <span>${formatCurrency(spentInCat)} spent</span>
                                        <span class="${over ? "text-rose-500" : "muted-text"}">of ${formatCurrency(effectiveLimit)}</span>
                                    </div>
                                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full ${over ? "bg-rose-500" : pct > 80 ? "bg-amber-500" : "bg-teal-500"}" style="width:${pct}%"></div>
                                    </div>
                                    <p class="text-[11px] mt-1 font-semibold ${over ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"}">
                                        ${over ? `${formatCurrency(spentInCat - effectiveLimit)} over budget` : `${formatCurrency(effectiveLimit - spentInCat)} remaining`}
                                    </p>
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
// TAB 4: BILLS, RECURRING PAYMENTS, SUBSCRIPTIONS & DEBT (EDIT + CUTE DELETE)
// ============================================================================

function renderBillsDebtTab(obligations) {
    const bills = obligations.filter((o) => o.recordType === "bill").sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const subs = obligations.filter((o) => o.recordType === "subscription").sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const debts = obligations.filter((o) => o.recordType === "debt").sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0));

    const monthlySubCost = subs.reduce((sum, s) => {
        const amt = Number(s.amount) || 0;
        return sum + (s.recurring === "yearly" ? amt / 12 : amt);
    }, 0);
    const totalDebtBalance = debts.reduce((sum, d) => sum + (Number(d.balance) || 0), 0);

    const renderRow = (item) => {
        const daysLeft = getDaysFromToday(item.dueDate);
        const urgent = !item.paidForCurrentCycle && daysLeft !== null && daysLeft <= 5;
        const kwIcon = item.recordType === "debt" ? "money" : item.recordType === "subscription" ? "clock" : "calendar";
        return `
            <div class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                    <div class="min-w-0">
                        <p class="font-bold text-sm truncate">${escapeHtml(item.title)}</p>
                        <p class="text-xs muted-text mt-0.5">
                            ${formatCurrency(item.amount)}/${escapeHtml(item.recurring || "monthly")}
                            ${item.balance ? ` • Balance: <strong>${formatCurrency(item.balance)}</strong>` : ""}
                            ${item.dueDate ? ` • Due: <strong class="${urgent ? "text-rose-500" : ""}">${escapeHtml(formatDateShort(item.dueDate))}</strong>` : ""}
                        </p>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 flex-shrink-0">
                    ${canModifyItem(item) ? `
                        <button type="button" class="fin-pay-bill-btn btn-primary px-3 py-1.5 rounded-full text-xs" data-fin-id="${escapeHtml(item.id)}">
                            ✓ Record Payment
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
        <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap gap-2.5 text-xs font-bold">
                    <span class="subtle-card px-3.5 py-1.5 rounded-full">Subscriptions: ${formatCurrency(monthlySubCost)}/mo</span>
                    <span class="subtle-card px-3.5 py-1.5 rounded-full">Total Debt Balance: ${formatCurrency(totalDebtBalance)}</span>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" data-add-obligation="bill" class="btn-primary px-3.5 py-2 rounded-full text-xs">+ Bill / Credit Card</button>
                    <button type="button" data-add-obligation="subscription" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">+ Subscription</button>
                    <button type="button" data-add-obligation="debt" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">+ Debt / Loan</button>
                </div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h3 class="font-display font-bold text-base flex items-center gap-2">
                        ${renderKawaiiIcon("calendar", { size: "sm", animate: false })}
                        <span>Bills &amp; Credit Card Payments (${bills.length})</span>
                    </h3>
                    ${bills.length === 0 ? `<p class="text-xs muted-text">No bills or credit cards added yet.</p>` : `<div class="space-y-2.5">${bills.map(renderRow).join("")}</div>`}
                </section>

                <div class="space-y-5">
                    <section class="surface-card rounded-3xl p-5 space-y-3">
                        <h3 class="font-display font-bold text-base flex items-center gap-2">
                            ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                            <span>Subscriptions (${subs.length})</span>
                        </h3>
                        ${subs.length === 0 ? `<p class="text-xs muted-text">Track streaming, software, gym, and memberships.</p>` : `<div class="space-y-2.5">${subs.map(renderRow).join("")}</div>`}
                    </section>

                    <section class="surface-card rounded-3xl p-5 space-y-3">
                        <h3 class="font-display font-bold text-base flex items-center gap-2">
                            ${renderKawaiiIcon("money", { size: "sm", animate: false })}
                            <span>Debt Payoff Tracker (${debts.length})</span>
                        </h3>
                        ${debts.length === 0 ? `<p class="text-xs muted-text">Track student loans, auto loans, or credit card balances.</p>` : `<div class="space-y-2.5">${debts.map(renderRow).join("")}</div>`}
                    </section>
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 5: SAVINGS GOALS & EMERGENCY FUND (EDIT + CUTE DELETE)
// ============================================================================

function renderSavingsTab(savingsGoals) {
    const emergencyFunds = savingsGoals.filter((s) => s.isEmergency);
    const otherGoals = savingsGoals.filter((s) => !s.isEmergency);

    const renderGoalCard = (g) => {
        const cur = Number(g.currentAmount) || 0;
        const target = Math.max(1, Number(g.targetAmount) || 100);
        const pct = Math.min(100, Math.round((cur / target) * 100));
        const isPriv = g._storage === "private" || g.scope === "personal";

        return `
            <article class="surface-card rounded-2xl p-5 space-y-3 ${g.isEmergency ? "border-l-4 border-emerald-500" : ""}">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${g.isEmergency ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                            ${renderKawaiiIcon(g.isEmergency ? "family" : "sparkles", { size: "xs", animate: false })}
                            <span>${g.isEmergency ? "Emergency Fund" : "Savings Goal"}</span>
                        </span>
                        <h3 class="font-display font-bold text-lg mt-1.5 break-words">${escapeHtml(g.title)}</h3>
                        <p class="text-[11px] muted-text">${isPriv ? "🔒 Private" : "Shared"}${g.targetDate ? ` • Target: ${escapeHtml(formatDateShort(g.targetDate))}` : ""}</p>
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
                        <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style="width:${pct}%"></div>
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
                        <h2 class="font-display font-bold text-lg">Savings &amp; Emergency Fund</h2>
                        <p class="text-xs muted-text">Build safety nets, vacation funds, college savings, or home down payments.</p>
                    </div>
                </div>
                <button type="button" id="money-add-savings-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Savings Goal</button>
            </div>

            ${savingsGoals.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("money", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No savings goals yet</h3>
                    <p class="text-xs muted-text">Start with a 3–6 month Emergency Fund or a specific family savings milestone.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${[...emergencyFunds, ...otherGoals].map(renderGoalCard).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// ADD & EDIT MODALS (TRANSACTION, BUDGET, BILL/SUB/DEBT, SAVINGS)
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

function openTransactionModal(recordType, canEditHousehold, existing = null) {
    const isEdit = Boolean(existing);
    const activeType = existing?.recordType || recordType;
    const isInc = activeType === "income";
    const t = existing || {
        title: "",
        amount: "",
        date: getTodayISO(),
        category: isInc ? "Income / Salary" : FINANCE_CATEGORIES[0],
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
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${FINANCE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${t.category === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
                </select>
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(t.profileId || "all", true)}
                </select>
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
                bodyEl.querySelector("#money-modal-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#money-tx-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const finalType = isEdit ? (fd.get("recordType") || activeType) : activeType;
                    const amount = parseFloat(fd.get("amount")) || 0;
                    const payload = {
                        recordType: finalType,
                        title: fd.get("title").trim(),
                        amount,
                        date: fd.get("date") || getTodayISO(),
                        category: fd.get("category") || "Other",
                        profileId: fd.get("profileId") || "all",
                        updatedAt: serverTimestamp()
                    };

                    if (isEdit) {
                        await updateDoc(getFinanceDocRefForItem(existing), payload);
                        showToast("Transaction updated!", "success");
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
                        showToast(`${finalType === "income" ? "Income" : "Expense"} recorded!`, "success");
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

    openModal(isEdit ? "Edit Budget" : "Create Category / Member Budget", `
        <form id="money-budget-form" class="space-y-3.5">
            <select name="category" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold">
                ${FINANCE_CATEGORIES.filter((c) => c !== "Income / Salary").map((c) => `<option value="${escapeHtml(c)}" ${(b.category || b.title) === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
            </select>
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
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Budget"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#budget-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#money-budget-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const category = fd.get("category");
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
                    showToast(`Budget set for ${category}!`, "success");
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
        dueDate: getTodayISO(),
        recurring: "monthly",
        category: activeType === "subscription" ? "Subscriptions" : activeType === "debt" ? "Debt Payment" : "Utilities & Internet"
    };

    openModal(titleMap[activeType] || "Payment", `
        <form id="money-ob-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(o.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${activeType === "subscription" ? "e.g., Spotify Family, Cloud Storage" : activeType === "debt" ? "e.g., Auto Loan, Student Loan" : "e.g., Rent, Electric Bill, Chase Sapphire Card"}">
            <div class="grid grid-cols-2 gap-3">
                <input type="number" step="0.01" min="0.01" name="amount" required value="${escapeHtml(String(o.amount ?? ""))}" class="app-input px-3 py-2 rounded-2xl text-sm" placeholder="${activeType === "debt" ? "Monthly Payment ($)" : "Amount ($)"}">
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
                    : `<select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${FINANCE_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${o.category === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}</select>`
                }
            </div>
            ${renderScopeField(canEditHousehold, existing)}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="ob-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#ob-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#money-ob-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: activeType,
                    title: fd.get("title").trim(),
                    amount: parseFloat(fd.get("amount")) || 0,
                    balance: activeType === "debt" ? (parseFloat(fd.get("balance")) || 0) : 0,
                    dueDate: fd.get("dueDate"),
                    recurring: fd.get("recurring") || "monthly",
                    category: fd.get("category") || (activeType === "debt" ? "Debt Payment" : activeType === "subscription" ? "Subscriptions" : "Utilities & Internet"),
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

    openModal(isEdit ? "Edit Savings Goal" : "Create Savings / Emergency Goal", `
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
                <span>Mark as Emergency Savings Fund</span>
            </label>
            ${renderScopeField(canEditHousehold, existing)}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sav-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Goal"}</button>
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
                    showToast("Savings goal updated!", "success");
                } else {
                    const scope = fd.get("scope") || "personal";
                    await addDoc(getFinanceColRef(scope), {
                        ...payload,
                        scope,
                        ownerUid: state.userId,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Savings goal created!", "success");
                }
                closeModal();
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindMoneyEvents(container, navigate, items, canSeeHousehold, canEditHousehold) {
    container.querySelector("#money-add-income-btn")?.addEventListener("click", () => openTransactionModal("income", canEditHousehold, null));
    container.querySelector("#money-add-expense-btn")?.addEventListener("click", () => openTransactionModal("expense", canEditHousehold, null));
    container.querySelector("#tx-add-inc-btn")?.addEventListener("click", () => openTransactionModal("income", canEditHousehold, null));
    container.querySelector("#tx-add-exp-btn")?.addEventListener("click", () => openTransactionModal("expense", canEditHousehold, null));
    container.querySelector("#money-add-budget-btn")?.addEventListener("click", () => openBudgetModal(canEditHousehold, null));
    container.querySelector("#money-add-savings-btn")?.addEventListener("click", () => openSavingsModal(canEditHousehold, null));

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

    container.querySelector("#tx-type-filter")?.addEventListener("change", (e) => {
        txTypeFilter = e.target.value;
        renderMoney(container, navigate);
    });
    container.querySelector("#tx-cat-filter")?.addEventListener("change", (e) => {
        txCategoryFilter = e.target.value;
        renderMoney(container, navigate);
    });

    // Edit any finance record
    container.querySelectorAll(".fin-edit-btn").forEach((btn) => {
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

    // Cute Yes/No Delete for any finance record
    container.querySelectorAll(".fin-del-btn").forEach((btn) => {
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

    // Record Bill / Debt / Subscription Payment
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

    // Quick Savings Deposit (+50 / +100)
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

    // Custom Savings Deposit Modal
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