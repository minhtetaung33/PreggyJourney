// ============================================================================
// NestKnot — Household & Home Management Module
// Chores, Cleaning Schedules, Maintenance, Appliances, Inventory & Home Docs
// Tracker-Wired Subtabs • Chores-Only Mode • Exact Deep-Links • Full CRUD
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import {
    state,
    getProfileById,
    consumePendingDeepLink,
    highlightTargetElement,
    getTodayISO,
    formatDateShort,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    isAdultOrCaregiver
} from "../state.js";

import {
    evaluateCustomRules,
    syncLowStockToGrocery
} from "../rules-engine.js";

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
    renderKawaiiIcon,
    renderProductIcon,
    guessProductIcon
} from "../avatars.js";

import { resolveHomeManagerTrackers } from "../life-stage.js";

// --- Local Module UI State ---
let activeHomeTab = "chores"; // 'chores' | 'maintenance' | 'appliances' | 'docs'
let choreAssigneeFilter = "all";
let choreRoomFilter = "all";
let inventoryRoomFilter = "all";
let showAllHomeTabs = false;

const HOME_ROOMS = [
    "Kitchen", "Living Room", "Master Bedroom", "Kids Room", "Bathroom",
    "Laundry Room", "Garage", "Yard / Patio", "Home Office", "Whole House"
];

const FREQUENCIES = [
    { id: "once",     label: "One-Time" },
    { id: "daily",    label: "Daily" },
    { id: "weekly",   label: "Weekly" },
    { id: "biweekly", label: "Every 2 Weeks" },
    { id: "monthly",  label: "Monthly" },
    { id: "seasonal", label: "Quarterly / Seasonal" },
    { id: "yearly",   label: "Yearly" }
];

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function advanceByFrequency(isoStr, freq) {
    const d = new Date((isoStr || getTodayISO()) + "T00:00:00");
    if (freq === "daily") d.setDate(d.getDate() + 1);
    else if (freq === "weekly") d.setDate(d.getDate() + 7);
    else if (freq === "biweekly") d.setDate(d.getDate() + 14);
    else if (freq === "monthly") d.setMonth(d.getMonth() + 1);
    else if (freq === "seasonal") d.setMonth(d.getMonth() + 3);
    else if (freq === "yearly") d.setFullYear(d.getFullYear() + 1);
    else return null;
    return getTodayISO(d);
}

function safeHref(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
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

export function renderHomeManager(container, navigate) {
    if (!container) return;

    const rawTrackers = resolveHomeManagerTrackers(state.profiles, state.activeProfileId);

    // Handle exact deep-link jumps from Notifications & Universal Search
    const deepLink = consumePendingDeepLink("household");
    if (deepLink) {
        const sub = deepLink.subtab || "";
        if (sub === "chore" || sub === "chores") {
            activeHomeTab = "chores";
            choreAssigneeFilter = "all";
            choreRoomFilter = "all";
        } else if (sub === "maintenance" || sub === "project") {
            activeHomeTab = "maintenance";
        } else if (sub === "appliance" || sub === "appliances" || sub === "inventory") {
            activeHomeTab = "appliances";
            inventoryRoomFilter = "all";
        } else if (sub === "utility" || sub === "document" || sub === "docs") {
            activeHomeTab = "docs";
        }
        if (!rawTrackers[activeHomeTab]) {
            showAllHomeTabs = true;
        }
    }

    const homeTrackers = showAllHomeTabs
        ? { ...rawTrackers, chores: true, maintenance: true, appliances: true, docs: true }
        : rawTrackers;

    const tabOrder = ["chores", "maintenance", "appliances", "docs"];
    if (!homeTrackers[activeHomeTab]) {
        activeHomeTab = tabOrder.find((t) => homeTrackers[t]) || "chores";
    }
    const isChoresOnly = Boolean(rawTrackers.isChoresOnly && !showAllHomeTabs);

    const allHome = state.homeItems || [];
    const chores = allHome.filter((i) => i.recordType === "chore");
    const maintenance = allHome.filter((i) => i.recordType === "maintenance");
    const projects = allHome.filter((i) => i.recordType === "project");
    const appliances = allHome.filter((i) => i.recordType === "appliance");
    const inventory = allHome.filter((i) => i.recordType === "inventory");
    const utilities = allHome.filter((i) => i.recordType === "utility");
    const homeDocs = allHome.filter((i) => i.recordType === "document");

    const openChoresCount = chores.filter((c) => !c.completed).length;
    const dueMaintCount = maintenance.filter((m) => !m.completed && m.dueDate && (getDaysFromToday(m.dueDate) ?? 99) <= 14).length;
    const expiringWarranties = appliances.filter((a) => a.warrantyExpiry && (getDaysFromToday(a.warrantyExpiry) ?? 999) <= 45).length;
    const totalInventoryVal = inventory.reduce((sum, item) => sum + ((Number(item.value) || 0) * (Number(item.quantity) || 1)), 0);

    const canDelete = isAdultOrCaregiver();

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(234,88,12,0.14), rgba(245,158,11,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("household", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                            ${isChoresOnly ? "Family Chores, Cleaning &amp; Helper Streaks" : "Chores, Cleaning, Maintenance, Appliances &amp; Home Records"}
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">
                            ${isChoresOnly ? "Chores &amp; Helpers" : "Home &amp; Household"}
                        </h1>
                        <p class="text-sm muted-text mt-0.5">
                            ${isChoresOnly
                                ? "Check off daily and weekly chores to build your household helper streak."
                                : "Assign family chores, track cleaning schedules, repairs, warranties, home inventory, utilities, and projects."
                            }
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    ${!isChoresOnly ? `
                        <button type="button" id="home-add-maint-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                            ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                            <span>+ Maintenance / Repair</span>
                        </button>
                    ` : ""}
                    <button type="button" id="home-add-chore-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Chore / Cleaning
                    </button>
                </div>
            </section>

            <!-- 4 KPI SNAPSHOT CARDS -->
            ${!isChoresOnly ? `
                <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Pending Chores</p>
                        <p class="font-display text-2xl font-extrabold mt-1">${openChoresCount}</p>
                        <p class="text-[11px] muted-text mt-0.5">${chores.length} total scheduled</p>
                    </div>
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Upcoming Maintenance</p>
                        <p class="font-display text-2xl font-extrabold ${dueMaintCount > 0 ? "text-amber-600 dark:text-amber-400" : ""} mt-1">${dueMaintCount}</p>
                        <p class="text-[11px] muted-text mt-0.5">${projects.filter((p) => !p.completed).length} active project(s)</p>
                    </div>
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Appliances &amp; Warranties</p>
                        <p class="font-display text-2xl font-extrabold mt-1">${appliances.length}</p>
                        <p class="text-[11px] ${expiringWarranties > 0 ? "text-rose-500 font-bold" : "muted-text"} mt-0.5">${expiringWarranties > 0 ? `${expiringWarranties} expiring soon` : "All warranties current"}</p>
                    </div>
                    <div class="surface-card rounded-2xl p-4">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Home Inventory Value</p>
                        <p class="font-display text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">${formatCurrency(totalInventoryVal)}</p>
                        <p class="text-[11px] muted-text mt-0.5">${inventory.length} cataloged item(s)</p>
                    </div>
                </section>
            ` : ""}

            <!-- TRACKER-WIRED SUBTABS -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${homeTrackers.chores ? `
                        <button type="button" data-home-tab="chores" class="subtab-btn inline-flex items-center gap-1.5 ${activeHomeTab === "chores" ? "active" : ""}">
                            ${renderKawaiiIcon("household", { size: "xs", animate: false })}
                            <span>Chores &amp; Cleaning (${openChoresCount})</span>
                        </button>
                    ` : ""}
                    ${homeTrackers.maintenance ? `
                        <button type="button" data-home-tab="maintenance" class="subtab-btn inline-flex items-center gap-1.5 ${activeHomeTab === "maintenance" ? "active" : ""}">
                            ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                            <span>Maintenance &amp; Projects (${maintenance.length + projects.length})</span>
                        </button>
                    ` : ""}
                    ${homeTrackers.appliances ? `
                        <button type="button" data-home-tab="appliances" class="subtab-btn inline-flex items-center gap-1.5 ${activeHomeTab === "appliances" ? "active" : ""}">
                            ${renderKawaiiIcon("home", { size: "xs", animate: false })}
                            <span>Appliances &amp; Inventory (${appliances.length + inventory.length})</span>
                        </button>
                    ` : ""}
                    ${homeTrackers.docs ? `
                        <button type="button" data-home-tab="docs" class="subtab-btn inline-flex items-center gap-1.5 ${activeHomeTab === "docs" ? "active" : ""}">
                            ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                            <span>Utilities, Supplies &amp; Docs</span>
                        </button>
                    ` : ""}
                </div>

                ${(rawTrackers.hiddenTabCount > 0 || showAllHomeTabs) ? `
                    <button type="button" id="home-toggle-all-tabs-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                        ${showAllHomeTabs ? "Profile Trackers" : `All Tabs (+${rawTrackers.hiddenTabCount})`}
                    </button>
                ` : ""}
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeHomeTab === "chores"
                    ? renderChoresTab(chores, canDelete, deepLink?.itemId || "")
                    : activeHomeTab === "maintenance"
                        ? renderMaintenanceProjectsTab(maintenance, projects, canDelete)
                        : activeHomeTab === "appliances"
                            ? renderAppliancesInventoryTab(appliances, inventory, canDelete)
                            : renderUtilitiesDocsTab(utilities, homeDocs, canDelete)
                }
            </div>
        </div>
    `;

    bindHomeEvents(container, navigate, allHome, canDelete);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-home-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// TAB 1: CHORES, CLEANING SCHEDULES & FAMILY ASSIGNMENTS
// ============================================================================

function renderChoresTab(chores, canDelete, highlightId = "") {
    const effectivePerson = state.activeProfileId !== "all" && choreAssigneeFilter === "all"
        ? state.activeProfileId
        : choreAssigneeFilter;

    const filtered = chores
        .filter((c) => {
            if (highlightId && c.id === highlightId) return true;
            if (effectivePerson !== "all" && c.assignedTo !== effectivePerson && c.assignedTo !== "all") return false;
            if (choreRoomFilter !== "all" && (c.room || "Whole House") !== choreRoomFilter) return false;
            return true;
        })
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    const scoreboard = state.profiles
        .filter((p) => p.relationship !== "pet")
        .map((p) => {
            const assigned = chores.filter((c) => c.assignedTo === p.id);
            const completions = assigned.reduce((sum, c) => sum + (Number(c.completionCount) || (c.completed ? 1 : 0)), 0);
            const pending = assigned.filter((c) => !c.completed).length;
            return { profile: p, completions, pending };
        });

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

            <!-- LEFT: CHORE & CLEANING LIST -->
            <section class="surface-card rounded-3xl p-5 xl:col-span-8 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-lg flex items-center gap-2">
                        ${renderKawaiiIcon("household", { size: "sm", animate: false })}
                        <span>Cleaning Schedule &amp; Family Chores</span>
                    </h2>
                    <div class="flex flex-wrap gap-2">
                        <select id="chore-person-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                            ${renderProfileSelectOptions(effectivePerson, true)}
                        </select>
                        <select id="chore-room-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                            <option value="all" ${choreRoomFilter === "all" ? "selected" : ""}>All Rooms</option>
                            ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${choreRoomFilter === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                        </select>
                    </div>
                </div>

                ${filtered.length === 0 ? `
                    <div class="subtle-card p-8 text-center space-y-2">
                        <div class="flex justify-center">${renderKawaiiIcon("sparkles", { size: "lg" })}</div>
                        <p class="font-bold text-sm">No chores match this filter</p>
                        <p class="text-xs muted-text">Add daily, weekly, or rotating household chores and assign them to family members.</p>
                    </div>
                ` : `
                    <div class="space-y-2.5">
                        ${filtered.map((c) => {
                            const assignee = getProfileById(c.assignedTo);
                            const daysLeft = getDaysFromToday(c.dueDate);
                            const overdue = !c.completed && daysLeft !== null && daysLeft < 0;
                            return `
                                <div data-home-card="${escapeHtml(c.id)}" class="subtle-card p-3.5 flex items-center justify-between gap-3 ${c.completed ? "opacity-55" : ""} ${overdue ? "border-rose-400" : ""}">
                                    <div class="flex items-start gap-3 min-w-0 flex-1">
                                        <input type="checkbox" class="app-checkbox mt-0.5 home-chore-cb flex-shrink-0" data-home-id="${escapeHtml(c.id)}" ${c.completed ? "checked" : ""}>
                                        <div class="min-w-0">
                                            <p class="font-bold text-sm break-words ${c.completed ? "line-through" : ""}">${escapeHtml(c.title)}</p>
                                            <div class="flex flex-wrap items-center gap-2 text-[11px] muted-text mt-1">
                                                <span class="px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/20 font-semibold">${escapeHtml(c.room || "Whole House")}</span>
                                                ${assignee ? renderMiniPerson(assignee) : `<span>Anyone</span>`}
                                                ${c.frequency && c.frequency !== "once" ? `<span>• 🔁 ${escapeHtml(c.frequency)}</span>` : ""}
                                                ${c.dueDate ? `<span class="${overdue ? "text-rose-500 font-bold" : ""}">• ${escapeHtml(formatDateShort(c.dueDate))}</span>` : ""}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        ${c.completionCount ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full app-pill mr-1" title="Times completed">✓${c.completionCount}</span>` : ""}
                                        <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(c.id)}" title="Edit chore">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        ${canDelete ? `
                                            <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(c.id)}" title="Delete chore">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        ` : ""}
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- RIGHT: FAMILY CHORE SCOREBOARD (CHIBI AVATARS) -->
            <aside class="surface-card rounded-3xl p-5 xl:col-span-4 space-y-4">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Household Helpers</h2>
                        <p class="text-xs muted-text">Track chore assignments and completed streaks across the family.</p>
                    </div>
                </div>
                ${scoreboard.length === 0 ? `
                    <p class="text-xs muted-text">Add family members in People to assign responsibilities.</p>
                ` : `
                    <div class="space-y-2.5">
                        ${scoreboard.map((row) => `
                            <div class="subtle-card p-3 flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2.5 min-w-0">
                                    ${renderAnimatedAvatar(row.profile.avatar, {
                                        size: "sm",
                                        photoUrl: row.profile.photoUrl || "",
                                        name: row.profile.name,
                                        interactive: false
                                    })}
                                    <div class="min-w-0">
                                        <p class="text-sm font-bold truncate">${escapeHtml(row.profile.name)}</p>
                                        <p class="text-[11px] muted-text">${row.pending} open chore${row.pending === 1 ? "" : "s"}</p>
                                    </div>
                                </div>
                                <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill inline-flex items-center gap-1">
                                    ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                                    <span>${row.completions} done</span>
                                </span>
                            </div>
                        `).join("")}
                    </div>
                `}
            </aside>
        </div>
    `;
}

// ============================================================================
// TAB 2: HOME MAINTENANCE, REPAIR RECORDS & IMPROVEMENT PROJECTS
// ============================================================================

function renderMaintenanceProjectsTab(maintenance, projects, canDelete) {
    const sortedMaint = [...maintenance].sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

            <!-- Maintenance & Repairs -->
            <section class="surface-card rounded-3xl p-5 xl:col-span-7 space-y-4">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiIcon("customize", { size: "sm", animate: false })}
                        <div>
                            <h2 class="font-display font-bold text-lg">Maintenance &amp; Repair Records</h2>
                            <p class="text-xs muted-text">HVAC filters, gutter cleaning, plumbing repairs, roof inspections &amp; vendors.</p>
                        </div>
                    </div>
                    <button type="button" id="tab-add-maint-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Record</button>
                </div>

                ${sortedMaint.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No maintenance schedules or repair logs yet.</div>
                ` : `
                    <div class="space-y-2.5">
                        ${sortedMaint.map((m) => `
                            <div data-home-card="${escapeHtml(m.id)}" class="subtle-card p-3.5 flex items-start justify-between gap-3 ${m.completed ? "opacity-60" : ""}">
                                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                                    <input type="checkbox" class="app-checkbox mt-0.5 home-maint-cb flex-shrink-0" data-home-id="${escapeHtml(m.id)}" ${m.completed ? "checked" : ""}>
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm ${m.completed ? "line-through" : ""}">${escapeHtml(m.title)}</p>
                                        <p class="text-[11px] muted-text mt-0.5">
                                            ${m.dueDate ? `${escapeHtml(formatDateShort(m.dueDate))}` : ""}
                                            ${m.frequency && m.frequency !== "once" ? ` • 🔁 ${escapeHtml(m.frequency)}` : ""}
                                            ${m.vendor ? ` • ${escapeHtml(m.vendor)}` : ""}
                                            ${m.cost ? ` • ${formatCurrency(m.cost)}` : ""}
                                        </p>
                                        ${m.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(m.notes)}</p>` : ""}
                                    </div>
                                </div>
                                <div class="flex items-center gap-1 flex-shrink-0">
                                    <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(m.id)}" title="Edit record">
                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                    </button>
                                    ${canDelete ? `
                                        <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(m.id)}" title="Delete record">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    ` : ""}
                                </div>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>

            <!-- Home Improvement Projects -->
            <section class="surface-card rounded-3xl p-5 xl:col-span-5 space-y-4">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-lg flex items-center gap-2">
                        ${renderKawaiiIcon("home", { size: "sm", animate: false })}
                        <span>Home Improvement Projects</span>
                    </h2>
                    <button type="button" id="tab-add-project-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Project</button>
                </div>

                ${projects.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">Plan patio upgrades, painting rooms, garden beds, or remodeling tasks.</div>
                ` : `
                    <div class="space-y-3">
                        ${projects.map((p) => {
                            const prog = Number(p.progress) || 0;
                            return `
                                <div data-home-card="${escapeHtml(p.id)}" class="subtle-card p-4 space-y-2.5">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0">
                                            <p class="font-display font-bold text-base break-words">${escapeHtml(p.title)}</p>
                                            <p class="text-[11px] muted-text">
                                                ${escapeHtml(p.room || "Home")}
                                                ${p.budget ? ` • Budget: ${formatCurrency(p.budget)}` : ""}
                                                ${p.dueDate ? ` • Target: ${escapeHtml(formatDateShort(p.dueDate))}` : ""}
                                            </p>
                                        </div>
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(p.id)}" title="Edit project">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            ${canDelete ? `
                                                <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(p.id)}" title="Delete project">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            ` : ""}
                                        </div>
                                    </div>
                                    <div>
                                        <div class="flex justify-between text-xs font-bold mb-1">
                                            <span>Progress</span>
                                            <span>${prog}%</span>
                                        </div>
                                        <input type="range" min="0" max="100" step="5" value="${prog}" class="home-proj-slider w-full accent-orange-500" data-home-id="${escapeHtml(p.id)}">
                                    </div>
                                    ${p.notes ? `<p class="text-xs secondary-text">${escapeHtml(p.notes)}</p>` : ""}
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 3: APPLIANCES, WARRANTIES & HOME INVENTORY
// ============================================================================

function renderAppliancesInventoryTab(appliances, inventory, canDelete) {
    const filteredInv = inventory.filter((i) => inventoryRoomFilter === "all" || (i.room || "Whole House") === inventoryRoomFilter);

    return `
        <div class="space-y-6">
            <!-- Appliances & Warranties -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiIcon("home", { size: "sm", animate: false })}
                        <div>
                            <h2 class="font-display font-bold text-lg">Appliances &amp; Warranty Registry</h2>
                            <p class="text-xs muted-text">Store model numbers, serials, purchase dates, and warranty expirations (auto-alerts 30 days ahead).</p>
                        </div>
                    </div>
                    <button type="button" id="tab-add-appliance-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Appliance</button>
                </div>

                ${appliances.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No appliances recorded yet (e.g., Fridge, Washer, AC Unit, Water Heater).</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${appliances.map((a) => {
                            const wDays = getDaysFromToday(a.warrantyExpiry);
                            const wStatus = !a.warrantyExpiry
                                ? "No warranty date"
                                : wDays < 0
                                    ? `Warranty expired (${formatDateShort(a.warrantyExpiry)})`
                                    : wDays <= 30
                                        ? `Expires in ${wDays}d (${formatDateShort(a.warrantyExpiry)})`
                                        : `Covered until ${formatDateShort(a.warrantyExpiry)}`;
                            return `
                                <div data-home-card="${escapeHtml(a.id)}" class="subtle-card p-4 space-y-1.5">
                                    <div class="flex items-start justify-between gap-2">
                                        <p class="font-display font-bold text-base break-words">${escapeHtml(a.title || a.name)}</p>
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(a.id)}" title="Edit appliance">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            ${canDelete ? `
                                                <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(a.id)}" title="Delete appliance">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            ` : ""}
                                        </div>
                                    </div>
                                    <p class="text-xs secondary-text font-semibold">${escapeHtml(a.brand || "")} ${a.model ? `• Model: ${escapeHtml(a.model)}` : ""}</p>
                                    ${a.serial ? `<p class="text-[11px] font-mono muted-text">S/N: ${escapeHtml(a.serial)}</p>` : ""}
                                    ${a.purchaseDate ? `<p class="text-[11px] muted-text">Purchased: ${escapeHtml(formatDateShort(a.purchaseDate))}</p>` : ""}
                                    <p class="text-xs pt-1 ${wDays !== null && wDays <= 30 ? "text-rose-500 font-bold" : "muted-text"}">${escapeHtml(wStatus)}</p>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- Home Inventory -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiIcon("household", { size: "sm", animate: false })}
                        <div>
                            <h2 class="font-display font-bold text-lg">Home Inventory</h2>
                            <p class="text-xs muted-text">Catalog furniture, electronics, tools, and valuables by room for insurance and moving.</p>
                        </div>
                    </div>
                    <div class="flex gap-2">
                        <select id="inv-room-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                            <option value="all" ${inventoryRoomFilter === "all" ? "selected" : ""}>All Rooms</option>
                            ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${inventoryRoomFilter === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                        </select>
                        <button type="button" id="tab-add-inv-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Item</button>
                    </div>
                </div>

                ${filteredInv.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No inventory items cataloged in this room yet.</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        ${filteredInv.map((item) => `
                            <div data-home-card="${escapeHtml(item.id)}" class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(item.title || item.name)} <span class="text-xs font-normal muted-text">×${item.quantity || 1}</span></p>
                                    <p class="text-[11px] muted-text">${escapeHtml(item.room || "Whole House")}${item.value ? ` • Est. ${formatCurrency(item.value)} ea.` : ""}</p>
                                    ${item.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(item.notes)}</p>` : ""}
                                </div>
                                <div class="flex items-center gap-1 flex-shrink-0">
                                    <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(item.id)}" title="Edit item">
                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                    </button>
                                    ${canDelete ? `
                                        <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(item.id)}" title="Delete item">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    ` : ""}
                                </div>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 4: UTILITY BILLS, HOME SUPPLIES SHOPPING & IMPORTANT HOUSEHOLD DOCS
// ============================================================================

function renderUtilitiesDocsTab(utilities, homeDocs, canDelete) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            <!-- Utility Providers & Quick Home Shopping -->
            <div class="lg:col-span-6 space-y-5">
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-base flex items-center gap-2">
                            ${renderKawaiiIcon("money", { size: "sm", animate: false })}
                            <span>Utility Bills &amp; Service Providers</span>
                        </h2>
                        <button type="button" id="tab-add-utility-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Utility</button>
                    </div>
                    ${utilities.length === 0 ? `
                        <p class="text-xs muted-text">Store electricity, water, gas, trash, and internet account numbers, due days, and monthly estimates.</p>
                    ` : `
                        <div class="space-y-2">
                            ${utilities.map((u) => `
                                <div data-home-card="${escapeHtml(u.id)}" class="subtle-card p-3 flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm">${escapeHtml(u.title)} ${u.cost ? `<span class="text-teal-600 dark:text-teal-400">(${formatCurrency(u.cost)}/mo)</span>` : ""}</p>
                                        <p class="text-[11px] muted-text">${escapeHtml(u.vendor || "Provider")}${u.accountNo ? ` • Acct: ${escapeHtml(u.accountNo)}` : ""}${u.dueDate ? ` • Due: ${escapeHtml(formatDateShort(u.dueDate))}` : ""}</p>
                                    </div>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(u.id)}" title="Edit utility">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        ${canDelete ? `
                                            <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(u.id)}" title="Delete utility">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        ` : ""}
                                    </div>
                                </div>
                            `).join("")}
                        </div>
                    `}
                </section>

                <!-- Quick Household Supplies -> Shared Shopping List -->
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h2 class="font-display font-bold text-base flex items-center gap-2">
                        ${renderProductIcon("cleaning", { size: "sm" })}
                        <span>Add Household Supplies to Shopping List</span>
                    </h2>
                    <p class="text-xs muted-text">Need paper towels, detergent, light bulbs, or air filters? Add them straight to your shared shopping list.</p>
                    <form id="home-quick-supply-form" class="flex gap-2">
                        <input name="supplyName" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="e.g., Dish soap, AA batteries, trash bags...">
                        <button type="submit" class="btn-primary px-4 rounded-full text-xs">Add to List</button>
                    </form>
                </section>
            </div>

            <!-- Important Household Documents -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-6 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-base flex items-center gap-2">
                        ${renderKawaiiIcon("notes", { size: "sm", animate: false })}
                        <span>Important Household Documents</span>
                    </h2>
                    <button type="button" id="tab-add-doc-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Add Document</button>
                </div>
                <p class="text-xs muted-text">Keep lease agreements, home insurance policies, HOA rules, Wi-Fi info, and appliance manual links easy to find.</p>
                ${homeDocs.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No household documents saved yet.</div>
                ` : `
                    <div class="space-y-2.5">
                        ${homeDocs.map((d) => `
                            <div data-home-card="${escapeHtml(d.id)}" class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm flex items-center gap-1.5">
                                        ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                                        <span class="truncate">${escapeHtml(d.title)}</span>
                                    </p>
                                    ${d.notes ? `<p class="text-xs secondary-text mt-1 whitespace-pre-wrap">${escapeHtml(d.notes)}</p>` : ""}
                                    ${d.url ? `<a href="${escapeHtml(safeHref(d.url))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline mt-1 inline-block">Open Document Link ↗</a>` : ""}
                                </div>
                                <div class="flex items-center gap-1 flex-shrink-0">
                                    <button type="button" class="home-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(d.id)}" title="Edit document">
                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                    </button>
                                    ${canDelete ? `
                                        <button type="button" class="home-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-home-id="${escapeHtml(d.id)}" title="Delete document">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    ` : ""}
                                </div>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// ADD & EDIT MODALS FOR ALL 7 HOME RECORD TYPES
// ============================================================================

function openChoreModal(existing = null) {
    const isEdit = Boolean(existing);
    const c = existing || {
        title: "",
        room: HOME_ROOMS[0],
        assignedTo: state.activeProfileId || "all",
        frequency: "weekly",
        dueDate: getTodayISO()
    };

    openModal(isEdit ? "Edit Household Chore" : "Add Household Chore / Cleaning Task", `
        <form id="home-chore-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(c.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Vacuum living room, Take out trash, Wash bed sheets">
            <div class="grid grid-cols-2 gap-3">
                <select name="room" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${(c.room || "Whole House") === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                </select>
                <select name="assignedTo" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(c.assignedTo || "all", true)}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="frequency" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${FREQUENCIES.map((f) => `<option value="${f.id}" ${(c.frequency || "weekly") === f.id ? "selected" : ""}>${f.label}</option>`).join("")}
                </select>
                <input type="date" name="dueDate" value="${escapeHtml(c.dueDate || getTodayISO())}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Chore"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-chore-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "chore",
                    title: fd.get("title").trim(),
                    room: fd.get("room"),
                    assignedTo: fd.get("assignedTo") || "all",
                    frequency: fd.get("frequency") || "weekly",
                    dueDate: fd.get("dueDate") || getTodayISO(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", c.id), payload);
                    showToast("Chore updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        completed: false,
                        completionCount: 0,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Chore added to household schedule!", "success");
                }
                closeModal();
            });
        }
    });
}

function openMaintenanceModal(existing = null) {
    const isEdit = Boolean(existing);
    const m = existing || {
        title: "",
        dueDate: getTodayISO(),
        frequency: "once",
        vendor: "",
        cost: "",
        notes: ""
    };

    openModal(isEdit ? "Edit Maintenance / Repair Record" : "Add Home Maintenance / Repair Record", `
        <form id="home-maint-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(m.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Replace HVAC air filter, Fix kitchen faucet">
            <div class="grid grid-cols-2 gap-3">
                <input type="date" name="dueDate" value="${escapeHtml(m.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs">
                <select name="frequency" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${FREQUENCIES.map((f) => `<option value="${f.id}" ${(m.frequency || "once") === f.id ? "selected" : ""}>${f.label}</option>`).join("")}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <input name="vendor" value="${escapeHtml(m.vendor || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Contractor / Vendor / DIY">
                <input type="number" step="0.01" min="0" name="cost" value="${escapeHtml(String(m.cost || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Est. or Actual Cost ($)">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Filter size, warranty notes, receipt info...">${escapeHtml(m.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Record"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-maint-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "maintenance",
                    title: fd.get("title").trim(),
                    dueDate: fd.get("dueDate") || "",
                    frequency: fd.get("frequency") || "once",
                    vendor: (fd.get("vendor") || "").trim(),
                    cost: parseFloat(fd.get("cost")) || 0,
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", m.id), payload);
                    showToast("Maintenance record updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Maintenance record saved!", "success");
                }
                closeModal();
            });
        }
    });
}

function openProjectModal(existing = null) {
    const isEdit = Boolean(existing);
    const p = existing || {
        title: "",
        room: HOME_ROOMS[0],
        budget: "",
        dueDate: "",
        notes: "",
        progress: 0
    };

    openModal(isEdit ? "Edit Home Improvement Project" : "New Home Improvement Project", `
        <form id="home-proj-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(p.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Repaint Nursery, Build Backyard Pergola">
            <div class="grid grid-cols-3 gap-2">
                <select name="room" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                    ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${(p.room || "Home") === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                </select>
                <input type="number" step="1" min="0" name="budget" value="${escapeHtml(String(p.budget || ""))}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Budget ($)">
                <input type="date" name="dueDate" value="${escapeHtml(p.dueDate || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs" title="Target Date">
            </div>
            ${isEdit ? `
                <div>
                    <label class="block text-[11px] muted-text mb-1">Progress (%)</label>
                    <input type="number" min="0" max="100" name="progress" value="${Number(p.progress) || 0}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            ` : ""}
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Materials, measurements, contractor quotes...">${escapeHtml(p.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Project"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-proj-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const prog = isEdit ? Math.min(100, Math.max(0, Number(fd.get("progress")) || 0)) : 0;
                const payload = {
                    recordType: "project",
                    title: fd.get("title").trim(),
                    room: fd.get("room"),
                    budget: parseFloat(fd.get("budget")) || 0,
                    dueDate: fd.get("dueDate") || "",
                    notes: (fd.get("notes") || "").trim(),
                    progress: prog,
                    completed: prog >= 100,
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", p.id), payload);
                    showToast("Home project updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Home project created!", "success");
                }
                closeModal();
            });
        }
    });
}

function openApplianceModal(existing = null) {
    const isEdit = Boolean(existing);
    const a = existing || {
        title: "",
        brand: "",
        model: "",
        serial: "",
        purchaseDate: "",
        warrantyExpiry: ""
    };

    openModal(isEdit ? "Edit Appliance & Warranty" : "Register Appliance & Warranty", `
        <form id="home-app-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(a.title || a.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Refrigerator, Dishwasher, Central AC">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="brand" value="${escapeHtml(a.brand || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Brand (e.g., LG, Bosch)">
                <input name="model" value="${escapeHtml(a.model || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Model Number">
            </div>
            <input name="serial" value="${escapeHtml(a.serial || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Serial Number (optional)">
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] muted-text mb-1">Purchase Date</label>
                    <input type="date" name="purchaseDate" value="${escapeHtml(a.purchaseDate || "")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Warranty Expiry</label>
                    <input type="date" name="warrantyExpiry" value="${escapeHtml(a.warrantyExpiry || "")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Appliance"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-app-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "appliance",
                    title: fd.get("title").trim(),
                    brand: (fd.get("brand") || "").trim(),
                    model: (fd.get("model") || "").trim(),
                    serial: (fd.get("serial") || "").trim(),
                    purchaseDate: fd.get("purchaseDate") || "",
                    warrantyExpiry: fd.get("warrantyExpiry") || "",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", a.id), payload);
                    showToast("Appliance updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Appliance & warranty registered!", "success");
                }
                closeModal();
            });
        }
    });
}

function openInventoryModal(existing = null) {
    const isEdit = Boolean(existing);
    const item = existing || {
        title: "",
        room: HOME_ROOMS[0],
        quantity: 1,
        value: "",
        notes: ""
    };

    openModal(isEdit ? "Edit Home Inventory Item" : "Add Home Inventory Item", `
        <form id="home-inv-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(item.title || item.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Item name (e.g., 65-inch OLED TV, Dining Table, Cordless Drill)">
            <div class="grid grid-cols-3 gap-2">
                <select name="room" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                    ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${(item.room || "Whole House") === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                </select>
                <input type="number" name="quantity" min="1" value="${escapeHtml(String(item.quantity || 1))}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Qty">
                <input type="number" step="1" min="0" name="value" value="${escapeHtml(String(item.value || ""))}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Est. Value ($)">
            </div>
            <input name="notes" value="${escapeHtml(item.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Condition, receipt location, or serial note...">
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add to Inventory"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-inv-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "inventory",
                    title: fd.get("title").trim(),
                    room: fd.get("room"),
                    quantity: Number(fd.get("quantity")) || 1,
                    value: parseFloat(fd.get("value")) || 0,
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", item.id), payload);
                    showToast("Inventory item updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Added to Home Inventory!", "success");
                }
                closeModal();
            });
        }
    });
}

function openUtilityModal(existing = null) {
    const isEdit = Boolean(existing);
    const u = existing || {
        title: "",
        vendor: "",
        accountNo: "",
        cost: "",
        dueDate: ""
    };

    openModal(isEdit ? "Edit Utility Provider" : "Add Utility Bill / Provider", `
        <form id="home-util-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(u.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Electricity, Water, Fiber Internet, Trash">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="vendor" value="${escapeHtml(u.vendor || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Provider Name">
                <input name="accountNo" value="${escapeHtml(u.accountNo || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Account # (optional)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.01" min="0" name="cost" value="${escapeHtml(String(u.cost || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Avg Monthly ($)">
                <input type="date" name="dueDate" value="${escapeHtml(u.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="Next Due Date">
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Utility"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-util-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "utility",
                    title: fd.get("title").trim(),
                    vendor: (fd.get("vendor") || "").trim(),
                    accountNo: (fd.get("accountNo") || "").trim(),
                    cost: parseFloat(fd.get("cost")) || 0,
                    dueDate: fd.get("dueDate") || "",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", u.id), payload);
                    showToast("Utility provider updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Utility provider saved!", "success");
                }
                closeModal();
            });
        }
    });
}

function openHomeDocModal(existing = null) {
    const isEdit = Boolean(existing);
    const d = existing || { title: "", url: "", notes: "" };

    openModal(isEdit ? "Edit Household Document" : "Save Household Document Reference", `
        <form id="home-doc-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(d.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Home Insurance Policy, Lease Agreement, Wi-Fi Details">
            <input type="url" name="url" value="${escapeHtml(d.url || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Link to Drive / Cloud PDF (optional)">
            <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Key policy numbers, contact info, or storage cabinet location...">${escapeHtml(d.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="home-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Document"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#home-doc-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    recordType: "document",
                    title: fd.get("title").trim(),
                    url: (fd.get("url") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "home", d.id), payload);
                    showToast("Household document updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "home"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Household document saved!", "success");
                }
                closeModal();
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindHomeEvents(container, navigate, allHome, canDelete) {
    container.querySelector("#home-add-chore-btn")?.addEventListener("click", () => openChoreModal(null));
    container.querySelector("#home-add-maint-btn")?.addEventListener("click", () => openMaintenanceModal(null));
    container.querySelector("#tab-add-maint-btn")?.addEventListener("click", () => openMaintenanceModal(null));
    container.querySelector("#tab-add-project-btn")?.addEventListener("click", () => openProjectModal(null));
    container.querySelector("#tab-add-appliance-btn")?.addEventListener("click", () => openApplianceModal(null));
    container.querySelector("#tab-add-inv-btn")?.addEventListener("click", () => openInventoryModal(null));
    container.querySelector("#tab-add-utility-btn")?.addEventListener("click", () => openUtilityModal(null));
    container.querySelector("#tab-add-doc-btn")?.addEventListener("click", () => openHomeDocModal(null));

    container.querySelector("#home-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllHomeTabs = !showAllHomeTabs;
        renderHomeManager(container, navigate);
    });

    container.querySelectorAll("[data-home-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeHomeTab = btn.dataset.homeTab;
            renderHomeManager(container, navigate);
        });
    });

    container.querySelector("#chore-person-filter")?.addEventListener("change", (e) => {
        choreAssigneeFilter = e.target.value;
        renderHomeManager(container, navigate);
    });
    container.querySelector("#chore-room-filter")?.addEventListener("change", (e) => {
        choreRoomFilter = e.target.value;
        renderHomeManager(container, navigate);
    });
    container.querySelector("#inv-room-filter")?.addEventListener("change", (e) => {
        inventoryRoomFilter = e.target.value;
        renderHomeManager(container, navigate);
    });

    container.querySelectorAll(".home-chore-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const item = allHome.find((h) => h.id === cb.dataset.homeId);
            if (!item || !state.householdId) return;

            const isDone = cb.checked;
            const nextCount = isDone ? (Number(item.completionCount) || 0) + 1 : Math.max(0, (Number(item.completionCount) || 1) - 1);

            if (isDone && item.frequency && item.frequency !== "once") {
                const nextDue = advanceByFrequency(item.dueDate, item.frequency);
                await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                    dueDate: nextDue,
                    completionCount: nextCount,
                    lastCompletedAt: new Date().toISOString(),
                    completed: false
                });
                showToast(`Nice work! "${item.title}" rescheduled for ${formatDateShort(nextDue)}.`, "success");
            } else {
                await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                    completed: isDone,
                    completionCount: nextCount,
                    lastCompletedAt: isDone ? new Date().toISOString() : null
                });
            }

            if (isDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
                await evaluateCustomRules("chore_completed", {
                    title: item.title,
                    category: item.room || "Cleaning",
                    profileId: item.assignedTo || "all"
                }, showToast);
            }
        });
    });

    container.querySelectorAll(".home-maint-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            const item = allHome.find((h) => h.id === cb.dataset.homeId);
            if (!item) return;
            if (cb.checked && item.frequency && item.frequency !== "once") {
                const nextDue = advanceByFrequency(item.dueDate, item.frequency);
                await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                    dueDate: nextDue,
                    lastCompletedAt: getTodayISO(),
                    completed: false
                });
                showToast(`Logged! Next ${item.frequency} maintenance due ${formatDateShort(nextDue)}.`, "success");
            } else {
                await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                    completed: cb.checked
                });
            }
        });
    });

    container.querySelectorAll(".home-proj-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "home", sl.dataset.homeId), {
                progress: val,
                completed: val >= 100
            });
            if (val >= 100) showToast("Home project completed!", "success");
        });
    });

    container.querySelector("#home-quick-supply-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = new FormData(e.target).get("supplyName").trim();
        if (!name) return;
        const added = await syncLowStockToGrocery({
            name,
            category: "Household",
            productIcon: guessProductIcon(name, "Household")
        });
        e.target.reset();
        showToast(added ? `Added "${name}" to Shared Shopping List!` : `"${name}" is already on your shopping list.`, "success");
    });

    container.querySelectorAll(".home-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = allHome.find((h) => h.id === btn.dataset.homeId);
            if (!item) return;
            if (item.recordType === "chore") openChoreModal(item);
            else if (item.recordType === "maintenance") openMaintenanceModal(item);
            else if (item.recordType === "project") openProjectModal(item);
            else if (item.recordType === "appliance") openApplianceModal(item);
            else if (item.recordType === "inventory") openInventoryModal(item);
            else if (item.recordType === "utility") openUtilityModal(item);
            else if (item.recordType === "document") openHomeDocModal(item);
        });
    });

    if (canDelete) {
        container.querySelectorAll(".home-del-btn").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const item = allHome.find((h) => h.id === btn.dataset.homeId);
                const ok = await confirmDeleteModal({
                    title: "Delete home record?",
                    itemName: item?.title || item?.name || "Home item"
                });
                if (!ok || !state.householdId) return;
                await deleteDoc(householdDocRef(state.householdId, "home", btn.dataset.homeId));
                showToast("Removed item.", "info");
            });
        });
    }
}
