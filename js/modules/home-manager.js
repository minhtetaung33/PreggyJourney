// ============================================================================
// LumaLife — Household & Home Management Module
// Chores, Cleaning Schedules, Maintenance, Appliances, Inventory & Home Docs
// Exports: renderHomeManager(container, navigate)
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
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

// --- Local Module UI State ---
let activeHomeTab = "chores"; // 'chores' | 'maintenance' | 'appliances' | 'docs'
let choreAssigneeFilter = "all";
let choreRoomFilter = "all";
let inventoryRoomFilter = "all";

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

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderHomeManager(container, navigate) {
    if (!container) return;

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
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        Chores, Cleaning, Maintenance, Appliances &amp; Home Records
                    </p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">🏡 Home &amp; Household</h1>
                    <p class="text-sm muted-text mt-1">Assign family chores, track cleaning schedules, repairs, warranties, home inventory, utilities, and projects.</p>
                </div>

                <div class="flex flex-wrap gap-2">
                    <button type="button" id="home-add-maint-btn" class="btn-secondary px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold">
                        + Maintenance / Repair
                    </button>
                    <button type="button" id="home-add-chore-btn" class="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm">
                        + Chore / Cleaning
                    </button>
                </div>
            </section>

            <!-- 4 KPI SNAPSHOT CARDS -->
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

            <!-- SUBTABS -->
            <div class="subtab-bar">
                <button type="button" data-home-tab="chores" class="subtab-btn ${activeHomeTab === "chores" ? "active" : ""}">🧹 Chores &amp; Cleaning (${openChoresCount})</button>
                <button type="button" data-home-tab="maintenance" class="subtab-btn ${activeHomeTab === "maintenance" ? "active" : ""}">🔧 Maintenance &amp; Projects (${maintenance.length + projects.length})</button>
                <button type="button" data-home-tab="appliances" class="subtab-btn ${activeHomeTab === "appliances" ? "active" : ""}">📦 Appliances &amp; Inventory (${appliances.length + inventory.length})</button>
                <button type="button" data-home-tab="docs" class="subtab-btn ${activeHomeTab === "docs" ? "active" : ""}">📄 Utilities, Supplies &amp; Docs</button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeHomeTab === "chores"
                    ? renderChoresTab(chores, canDelete)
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
}

// ============================================================================
// TAB 1: CHORES, CLEANING SCHEDULES & FAMILY ASSIGNMENTS
// ============================================================================

function renderChoresTab(chores, canDelete) {
    const effectivePerson = state.activeProfileId !== "all" && choreAssigneeFilter === "all"
        ? state.activeProfileId
        : choreAssigneeFilter;

    const filtered = chores
        .filter((c) => effectivePerson === "all" || c.assignedTo === effectivePerson || c.assignedTo === "all")
        .filter((c) => choreRoomFilter === "all" || (c.room || "Whole House") === choreRoomFilter)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    // Family completion scoreboard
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
                    <h2 class="font-display font-bold text-lg">🧹 Cleaning Schedule &amp; Family Chores</h2>
                    <div class="flex flex-wrap gap-2">
                        <select id="chore-person-filter" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                            ${renderProfileSelectOptions(effectivePerson, true)}
                        </select>
                        <select id="chore-room-filter" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                            <option value="all" ${choreRoomFilter === "all" ? "selected" : ""}>All Rooms</option>
                            ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${choreRoomFilter === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                        </select>
                    </div>
                </div>

                ${filtered.length === 0 ? `
                    <div class="subtle-card p-8 text-center space-y-2">
                        <div class="text-4xl">✨</div>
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
                                <div class="subtle-card p-3.5 flex items-center justify-between gap-3 ${c.completed ? "opacity-55" : ""} ${overdue ? "border-rose-400" : ""}">
                                    <div class="flex items-start gap-3 min-w-0 flex-1">
                                        <input type="checkbox" class="app-checkbox mt-0.5 home-chore-cb" data-home-id="${escapeHtml(c.id)}" ${c.completed ? "checked" : ""}>
                                        <div class="min-w-0">
                                            <p class="font-bold text-sm break-words ${c.completed ? "line-through" : ""}">${escapeHtml(c.title)}</p>
                                            <div class="flex flex-wrap items-center gap-2 text-[11px] muted-text mt-1">
                                                <span class="px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/20 font-semibold">🚪 ${escapeHtml(c.room || "Whole House")}</span>
                                                <span>${assignee ? `${escapeHtml(assignee.avatar || "👤")} ${escapeHtml(assignee.name)}` : "🏡 Anyone"}</span>
                                                ${c.frequency && c.frequency !== "once" ? `<span>🔁 ${escapeHtml(c.frequency)}</span>` : ""}
                                                ${c.dueDate ? `<span class="${overdue ? "text-rose-500 font-bold" : ""}">📅 ${escapeHtml(formatDateShort(c.dueDate))}</span>` : ""}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        ${c.completionCount ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full app-pill" title="Times completed">✓${c.completionCount}</span>` : ""}
                                        ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1.5 text-rose-500 text-xs" data-home-id="${escapeHtml(c.id)}">🗑️</button>` : ""}
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- RIGHT: FAMILY CHORE SCOREBOARD -->
            <aside class="surface-card rounded-3xl p-5 xl:col-span-4 space-y-4">
                <div>
                    <h2 class="font-display font-bold text-lg">🏆 Household Helpers</h2>
                    <p class="text-xs muted-text">Track chore assignments and completed streaks across the family.</p>
                </div>
                ${scoreboard.length === 0 ? `
                    <p class="text-xs muted-text">Add family members in People to assign responsibilities.</p>
                ` : `
                    <div class="space-y-2.5">
                        ${scoreboard.map((row) => `
                            <div class="subtle-card p-3 flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <span class="text-xl">${escapeHtml(row.profile.avatar || "👤")}</span>
                                    <div class="min-w-0">
                                        <p class="text-sm font-bold truncate">${escapeHtml(row.profile.name)}</p>
                                        <p class="text-[11px] muted-text">${row.pending} open chore${row.pending === 1 ? "" : "s"}</p>
                                    </div>
                                </div>
                                <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">⭐ ${row.completions} done</span>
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
                    <div>
                        <h2 class="font-display font-bold text-lg">🔧 Maintenance &amp; Repair Records</h2>
                        <p class="text-xs muted-text">HVAC filters, gutter cleaning, plumbing repairs, roof inspections &amp; vendors.</p>
                    </div>
                    <button type="button" id="tab-add-maint-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add Record</button>
                </div>

                ${sortedMaint.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No maintenance schedules or repair logs yet.</div>
                ` : `
                    <div class="space-y-2.5">
                        ${sortedMaint.map((m) => `
                            <div class="subtle-card p-3.5 flex items-start justify-between gap-3 ${m.completed ? "opacity-60" : ""}">
                                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                                    <input type="checkbox" class="app-checkbox mt-0.5 home-maint-cb" data-home-id="${escapeHtml(m.id)}" ${m.completed ? "checked" : ""}>
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm ${m.completed ? "line-through" : ""}">${escapeHtml(m.title)}</p>
                                        <p class="text-[11px] muted-text mt-0.5">
                                            ${m.dueDate ? `📅 ${escapeHtml(formatDateShort(m.dueDate))}` : ""}
                                            ${m.frequency && m.frequency !== "once" ? ` • 🔁 ${escapeHtml(m.frequency)}` : ""}
                                            ${m.vendor ? ` • 🛠️ ${escapeHtml(m.vendor)}` : ""}
                                            ${m.cost ? ` • 💵 ${formatCurrency(m.cost)}` : ""}
                                        </p>
                                        ${m.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(m.notes)}</p>` : ""}
                                    </div>
                                </div>
                                ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1 text-rose-500 text-xs" data-home-id="${escapeHtml(m.id)}">🗑️</button>` : ""}
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>

            <!-- Home Improvement Projects -->
            <section class="surface-card rounded-3xl p-5 xl:col-span-5 space-y-4">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-lg">🏗️ Home Improvement Projects</h2>
                    <button type="button" id="tab-add-project-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Project</button>
                </div>

                ${projects.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">Plan patio upgrades, painting rooms, garden beds, or remodeling tasks.</div>
                ` : `
                    <div class="space-y-3">
                        ${projects.map((p) => {
                            const prog = Number(p.progress) || 0;
                            return `
                                <div class="subtle-card p-4 space-y-2.5">
                                    <div class="flex items-start justify-between gap-2">
                                        <div>
                                            <p class="font-display font-bold text-base">${escapeHtml(p.title)}</p>
                                            <p class="text-[11px] muted-text">
                                                ${escapeHtml(p.room || "Home")}
                                                ${p.budget ? ` • Budget: ${formatCurrency(p.budget)}` : ""}
                                                ${p.dueDate ? ` • Target: ${escapeHtml(formatDateShort(p.dueDate))}` : ""}
                                            </p>
                                        </div>
                                        ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1 text-rose-500 text-xs" data-home-id="${escapeHtml(p.id)}">✕</button>` : ""}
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
                    <div>
                        <h2 class="font-display font-bold text-lg">📦 Appliances &amp; Warranty Registry</h2>
                        <p class="text-xs muted-text">Store model numbers, serials, purchase dates, and warranty expirations (auto-alerts 30 days ahead).</p>
                    </div>
                    <button type="button" id="tab-add-appliance-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add Appliance</button>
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
                                        ? `⚠️ Expires in ${wDays}d (${formatDateShort(a.warrantyExpiry)})`
                                        : `Covered until ${formatDateShort(a.warrantyExpiry)}`;
                            return `
                                <div class="subtle-card p-4 space-y-1.5">
                                    <div class="flex items-start justify-between gap-2">
                                        <p class="font-display font-bold text-base">${escapeHtml(a.title || a.name)}</p>
                                        ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1 text-rose-500 text-xs" data-home-id="${escapeHtml(a.id)}">✕</button>` : ""}
                                    </div>
                                    <p class="text-xs secondary-text font-semibold">${escapeHtml(a.brand || "")} ${a.model ? `• Model: ${escapeHtml(a.model)}` : ""}</p>
                                    ${a.serial ? `<p class="text-[11px] font-mono muted-text">S/N: ${escapeHtml(a.serial)}</p>` : ""}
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
                    <div>
                        <h2 class="font-display font-bold text-lg">🛋️ Home Inventory</h2>
                        <p class="text-xs muted-text">Catalog furniture, electronics, tools, and valuables by room for insurance and moving.</p>
                    </div>
                    <div class="flex gap-2">
                        <select id="inv-room-filter" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                            <option value="all" ${inventoryRoomFilter === "all" ? "selected" : ""}>All Rooms</option>
                            ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}" ${inventoryRoomFilter === r ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
                        </select>
                        <button type="button" id="tab-add-inv-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add Item</button>
                    </div>
                </div>

                ${filteredInv.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No inventory items cataloged in this room yet.</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        ${filteredInv.map((item) => `
                            <div class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(item.title || item.name)} <span class="text-xs font-normal muted-text">×${item.quantity || 1}</span></p>
                                    <p class="text-[11px] muted-text">🚪 ${escapeHtml(item.room || "Whole House")}${item.value ? ` • Est. ${formatCurrency(item.value)} ea.` : ""}</p>
                                    ${item.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(item.notes)}</p>` : ""}
                                </div>
                                ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1 text-rose-500 text-xs" data-home-id="${escapeHtml(item.id)}">✕</button>` : ""}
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
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-base">💡 Utility Bills &amp; Service Providers</h2>
                        <button type="button" id="tab-add-utility-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Utility</button>
                    </div>
                    ${utilities.length === 0 ? `
                        <p class="text-xs muted-text">Store electricity, water, gas, trash, and internet account numbers, due days, and monthly estimates.</p>
                    ` : `
                        <div class="space-y-2">
                            ${utilities.map((u) => `
                                <div class="subtle-card p-3 flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm">${escapeHtml(u.title)} ${u.cost ? `<span class="text-teal-600 dark:text-teal-400">(${formatCurrency(u.cost)}/mo)</span>` : ""}</p>
                                        <p class="text-[11px] muted-text">${escapeHtml(u.vendor || "Provider")}${u.accountNo ? ` • Acct: ${escapeHtml(u.accountNo)}` : ""}${u.dueDate ? ` • Due: ${escapeHtml(formatDateShort(u.dueDate))}` : ""}</p>
                                    </div>
                                    ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1 text-rose-500 text-xs" data-home-id="${escapeHtml(u.id)}">✕</button>` : ""}
                                </div>
                            `).join("")}
                        </div>
                    `}
                </section>

                <!-- Quick Household Supplies -> Shared Shopping List -->
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h2 class="font-display font-bold text-base">🧴 Add Household Supplies to Shopping List</h2>
                    <p class="text-xs muted-text">Need paper towels, detergent, light bulbs, or air filters? Add them straight to your shared shopping list.</p>
                    <form id="home-quick-supply-form" class="flex gap-2">
                        <input name="supplyName" required class="app-input flex-1 px-3.5 py-2 rounded-xl text-xs" placeholder="e.g., Dish soap, AA batteries, trash bags...">
                        <button type="submit" class="btn-primary px-4 rounded-xl text-xs">Add to List</button>
                    </form>
                </section>
            </div>

            <!-- Important Household Documents -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-6 space-y-3">
                <div class="flex items-center justify-between">
                    <h2 class="font-display font-bold text-base">📄 Important Household Documents</h2>
                    <button type="button" id="tab-add-doc-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Add Document</button>
                </div>
                <p class="text-xs muted-text">Keep lease agreements, home insurance policies, HOA rules, Wi-Fi info, and appliance manual links easy to find.</p>
                ${homeDocs.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No household documents saved yet.</div>
                ` : `
                    <div class="space-y-2.5">
                        ${homeDocs.map((d) => `
                            <div class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm">📄 ${escapeHtml(d.title)}</p>
                                    ${d.notes ? `<p class="text-xs secondary-text mt-1 whitespace-pre-wrap">${escapeHtml(d.notes)}</p>` : ""}
                                    ${d.url ? `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline mt-1 inline-block">Open Document Link ↗</a>` : ""}
                                </div>
                                ${canDelete ? `<button type="button" class="home-del-btn icon-btn p-1 text-rose-500 text-xs" data-home-id="${escapeHtml(d.id)}">🗑️</button>` : ""}
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// MODALS FOR CREATING HOME RECORDS
// ============================================================================

function openChoreModal() {
    openModal("🧹 Add Household Chore / Cleaning Task", `
        <form id="home-chore-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Vacuum living room, Take out trash, Wash bed sheets">
            <div class="grid grid-cols-2 gap-3">
                <select name="room" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join("")}
                </select>
                <select name="assignedTo" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="frequency" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${FREQUENCIES.map((f) => `<option value="${f.id}" ${f.id === "weekly" ? "selected" : ""}>${f.label}</option>`).join("")}
                </select>
                <input type="date" name="dueDate" value="${getTodayISO()}" class="app-input px-3 py-2 rounded-xl text-xs">
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Chore</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-chore-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "chore",
                    title: fd.get("title").trim(),
                    room: fd.get("room"),
                    assignedTo: fd.get("assignedTo") || "all",
                    frequency: fd.get("frequency") || "weekly",
                    dueDate: fd.get("dueDate") || getTodayISO(),
                    completed: false,
                    completionCount: 0,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Chore added to household schedule!", "success");
            });
        }
    });
}

function openMaintenanceModal() {
    openModal("🔧 Add Home Maintenance / Repair Record", `
        <form id="home-maint-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Replace HVAC air filter, Fix kitchen faucet">
            <div class="grid grid-cols-2 gap-3">
                <input type="date" name="dueDate" value="${getTodayISO()}" class="app-input px-3 py-2 rounded-xl text-xs">
                <select name="frequency" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${FREQUENCIES.map((f) => `<option value="${f.id}">${f.label}</option>`).join("")}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <input name="vendor" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Contractor / Vendor / DIY">
                <input type="number" step="0.01" min="0" name="cost" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Est. or Actual Cost ($)">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Filter size, warranty notes, receipt info..."></textarea>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Record</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-maint-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "maintenance",
                    title: fd.get("title").trim(),
                    dueDate: fd.get("dueDate") || "",
                    frequency: fd.get("frequency") || "once",
                    vendor: (fd.get("vendor") || "").trim(),
                    cost: parseFloat(fd.get("cost")) || 0,
                    notes: (fd.get("notes") || "").trim(),
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Maintenance record saved!", "success");
            });
        }
    });
}

function openProjectModal() {
    openModal("🏗️ New Home Improvement Project", `
        <form id="home-proj-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Repaint Nursery, Build Backyard Pergola">
            <div class="grid grid-cols-3 gap-2">
                <select name="room" class="app-input px-2 py-2 rounded-xl text-xs font-semibold">
                    ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join("")}
                </select>
                <input type="number" step="1" min="0" name="budget" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Budget ($)">
                <input type="date" name="dueDate" class="app-input px-2 py-2 rounded-xl text-xs" title="Target Date">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Materials, measurements, contractor quotes..."></textarea>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Create Project</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-proj-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "project",
                    title: fd.get("title").trim(),
                    room: fd.get("room"),
                    budget: parseFloat(fd.get("budget")) || 0,
                    dueDate: fd.get("dueDate") || "",
                    notes: (fd.get("notes") || "").trim(),
                    progress: 0,
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Home project created!", "success");
            });
        }
    });
}

function openApplianceModal() {
    openModal("📦 Register Appliance & Warranty", `
        <form id="home-app-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Refrigerator, Dishwasher, Central AC">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="brand" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Brand (e.g., LG, Bosch)">
                <input name="model" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Model Number">
            </div>
            <input name="serial" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Serial Number (optional)">
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] muted-text mb-1">Purchase Date</label>
                    <input type="date" name="purchaseDate" class="app-input w-full px-2.5 py-2 rounded-xl text-xs">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Warranty Expiry</label>
                    <input type="date" name="warrantyExpiry" class="app-input w-full px-2.5 py-2 rounded-xl text-xs">
                </div>
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Appliance</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-app-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "appliance",
                    title: fd.get("title").trim(),
                    brand: (fd.get("brand") || "").trim(),
                    model: (fd.get("model") || "").trim(),
                    serial: (fd.get("serial") || "").trim(),
                    purchaseDate: fd.get("purchaseDate") || "",
                    warrantyExpiry: fd.get("warrantyExpiry") || "",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Appliance & warranty registered!", "success");
            });
        }
    });
}

function openInventoryModal() {
    openModal("🛋️ Add Home Inventory Item", `
        <form id="home-inv-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Item name (e.g., 65-inch OLED TV, Dining Table, Cordless Drill)">
            <div class="grid grid-cols-3 gap-2">
                <select name="room" class="app-input px-2 py-2 rounded-xl text-xs font-semibold">
                    ${HOME_ROOMS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join("")}
                </select>
                <input type="number" name="quantity" min="1" value="1" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Qty">
                <input type="number" step="1" min="0" name="value" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Est. Value ($)">
            </div>
            <input name="notes" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Condition, receipt location, or serial note...">
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add to Inventory</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-inv-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "inventory",
                    title: fd.get("title").trim(),
                    room: fd.get("room"),
                    quantity: Number(fd.get("quantity")) || 1,
                    value: parseFloat(fd.get("value")) || 0,
                    notes: (fd.get("notes") || "").trim(),
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Added to Home Inventory!", "success");
            });
        }
    });
}

function openUtilityModal() {
    openModal("💡 Add Utility Bill / Provider", `
        <form id="home-util-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Electricity, Water, Fiber Internet, Trash">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="vendor" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Provider Name">
                <input name="accountNo" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Account # (optional)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.01" min="0" name="cost" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Avg Monthly ($)">
                <input type="date" name="dueDate" class="app-input px-3 py-2 rounded-xl text-xs" title="Next Due Date">
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Utility</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-util-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "utility",
                    title: fd.get("title").trim(),
                    vendor: (fd.get("vendor") || "").trim(),
                    accountNo: (fd.get("accountNo") || "").trim(),
                    cost: parseFloat(fd.get("cost")) || 0,
                    dueDate: fd.get("dueDate") || "",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Utility provider saved!", "success");
            });
        }
    });
}

function openHomeDocModal() {
    openModal("📄 Save Household Document Reference", `
        <form id="home-doc-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Home Insurance Policy, Lease Agreement, Wi-Fi Details">
            <input type="url" name="url" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Link to Drive / Cloud PDF (optional)">
            <textarea name="notes" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Key policy numbers, contact info, or storage cabinet location..."></textarea>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Document</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#home-doc-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "home"), {
                    recordType: "document",
                    title: fd.get("title").trim(),
                    url: (fd.get("url") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Household document saved!", "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindHomeEvents(container, navigate, allHome, canDelete) {
    container.querySelector("#home-add-chore-btn")?.addEventListener("click", openChoreModal);
    container.querySelector("#home-add-maint-btn")?.addEventListener("click", openMaintenanceModal);
    container.querySelector("#tab-add-maint-btn")?.addEventListener("click", openMaintenanceModal);
    container.querySelector("#tab-add-project-btn")?.addEventListener("click", openProjectModal);
    container.querySelector("#tab-add-appliance-btn")?.addEventListener("click", openApplianceModal);
    container.querySelector("#tab-add-inv-btn")?.addEventListener("click", openInventoryModal);
    container.querySelector("#tab-add-utility-btn")?.addEventListener("click", openUtilityModal);
    container.querySelector("#tab-add-doc-btn")?.addEventListener("click", openHomeDocModal);

    // Subtabs
    container.querySelectorAll("[data-home-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeHomeTab = btn.dataset.homeTab;
            renderHomeManager(container, navigate);
        });
    });

    // Filters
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

    // Complete Chore (advances recurring chores + increments family completion count + runs rules)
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

    // Complete Maintenance (auto-advances recurring maintenance)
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

    // Project progress slider
    container.querySelectorAll(".home-proj-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "home", sl.dataset.homeId), {
                progress: val,
                completed: val >= 100
            });
            if (val >= 100) showToast("Home project completed! 🎉", "success");
        });
    });

    // Quick household supply -> shared shopping list
    container.querySelector("#home-quick-supply-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = new FormData(e.target).get("supplyName").trim();
        if (!name) return;
        const added = await syncLowStockToGrocery({ name, category: "Household" });
        e.target.reset();
        showToast(added ? `Added "${name}" to Shared Shopping List!` : `"${name}" is already on your shopping list.`, "success");
    });

    // Delete item
    if (canDelete) {
        container.querySelectorAll(".home-del-btn").forEach((btn) => {
            btn.addEventListener("click", async () => {
                await deleteDoc(householdDocRef(state.householdId, "home", btn.dataset.homeId));
                showToast("Removed item.", "info");
            });
        });
    }
}