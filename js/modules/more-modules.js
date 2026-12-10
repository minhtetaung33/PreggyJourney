// ============================================================================
// LumaLife — More Life Modules & Rule-Based Automations Builder
// Travel, Events, Gifts, Pets, Vehicles, Contacts, Wishlist, Bucket List,
// Personal Projects, Time Tracker, Volunteering & Custom IF->THEN Rules
// Exports: renderMoreModules(container, navigate), cleanupMoreTimers()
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
    saveUserPrefs,
    filterByActiveProfile,
    getProfileById,
    getTodayISO,
    formatDateShort,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    canEditModule,
    isAdultOrCaregiver
} from "../state.js";

import {
    BUILTIN_RULES_INFO,
    CUSTOM_RULE_TRIGGERS,
    CUSTOM_RULE_ACTIONS
} from "../rules-engine.js";

import {
    openModal,
    closeModal,
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

// --- Catalog of Optional "More" Modules ---
const EXTRA_MODULES = [
    { id: "wishlist",     label: "Shopping Wishlist",    icon: "🎁", desc: "Track desired items, prices, store links & purchase progress." },
    { id: "travel",       label: "Travel Planner",       icon: "✈️", desc: "Destinations, trip dates, itineraries & packing notes." },
    { id: "event",        label: "Events & Activities",  icon: "🎉", desc: "Parties, family outings, playdates & community events." },
    { id: "gift",         label: "Gift & Birthday Plan", icon: "🎀", desc: "Gift ideas, recipients, budgets & wrapped status." },
    { id: "pet_care",     label: "Pet Care Tracker",     icon: "🐾", desc: "Vet visits, vaccines, medications, feeding & grooming." },
    { id: "vehicle",      label: "Vehicle Maintenance",  icon: "🚗", desc: "Oil changes, tire rotations, mileage, registration & service costs." },
    { id: "contact",      label: "Contact Directory",    icon: "📇", desc: "Doctors, schools, contractors, emergency & family contacts." },
    { id: "bucket_list",  label: "Bucket List",          icon: "🌟", desc: "Dream experiences, places to see & life adventures." },
    { id: "project",      label: "Personal Projects",    icon: "🛠️", desc: "Side projects, creative builds & progress milestones." },
    { id: "time_tracker", label: "Time Tracker",         icon: "⏱️", desc: "Live stopwatch & logs for work, study, hobbies & caregiving." },
    { id: "volunteer",    label: "Volunteer & Community",icon: "🤝", desc: "Community service events, organizations & total hours." },
    { id: "automations",  label: "Rule Automations",     icon: "⚡", desc: "Deterministic IF → THEN rules that keep life organized without AI." }
];

// --- Local Module UI State ---
let activeExtraId = "wishlist";
let moduleSearchTerm = "";

// --- Live Time Tracker Stopwatch State ---
let ttInterval = null;
let ttElapsedSec = 0;
let ttRunning = false;
let ttLabelInput = "";
let ttCategory = "Work";

// ============================================================================
// HELPERS & CLEANUP
// ============================================================================

export function cleanupMoreTimers() {
    if (ttInterval) {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
    }
}

function fmtHHMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function safeHref(url) {
    const raw = (url || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
}

function canDeleteExtra(item) {
    return isAdultOrCaregiver() || item.createdBy === state.userId;
}

function getVisibleExtraModules() {
    const hidden = new Set(state.userPrefs.hiddenExtraModules || []);
    return EXTRA_MODULES.filter((m) => !hidden.has(m.id));
}

function getItemsForModule(moduleId) {
    const filtered = filterByActiveProfile(state.extras).filter((e) => e.moduleType === moduleId);
    const q = moduleSearchTerm.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter((i) =>
        `${i.title || ""} ${i.category || ""} ${i.location || ""} ${i.recipient || ""} ${i.notes || ""} ${i.phone || ""} ${i.email || ""}`
            .toLowerCase()
            .includes(q)
    );
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderMoreModules(container, navigate) {
    if (!container) return;

    const visibleModules = getVisibleExtraModules();
    if (visibleModules.length > 0 && !visibleModules.some((m) => m.id === activeExtraId)) {
        activeExtraId = visibleModules[0].id;
    }

    const activeMod = EXTRA_MODULES.find((m) => m.id === activeExtraId) || EXTRA_MODULES[0];

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(100,116,139,0.16), rgba(139,92,246,0.10));">
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">
                        Optional Life Organizers &amp; Rule-Based Automations
                    </p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">🧩 More Life Modules</h1>
                    <p class="text-sm muted-text mt-1">Turn optional modules on or off to tailor your hub—from travel, pets, vehicles, and wishlists to custom automations.</p>
                </div>

                <div class="flex flex-wrap gap-2">
                    <button type="button" id="more-customize-btn" class="btn-secondary px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold">
                        ⚙️ Choose Modules
                    </button>
                    ${activeMod.id === "automations" ? (
                        canEditModule("rules")
                            ? `<button type="button" id="more-primary-add-btn" class="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm">+ Create Rule</button>`
                            : ""
                    ) : activeMod.id !== "time_tracker" ? `
                        <button type="button" id="more-primary-add-btn" class="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm">
                            + Add ${escapeHtml(activeMod.label.split(" ")[0])}
                        </button>
                    ` : ""}
                </div>
            </section>

            <!-- MODULE LAUNCHER PILLS -->
            <section class="flex flex-wrap gap-2">
                ${visibleModules.map((m) => {
                    const count = m.id === "automations"
                        ? state.rules.length
                        : state.extras.filter((e) => e.moduleType === m.id).length;
                    const isActive = m.id === activeExtraId;
                    return `
                        <button
                            type="button"
                            data-extra-mod="${m.id}"
                            class="px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition-all ${isActive ? "btn-primary shadow-sm" : "surface-card hover:border-indigo-400"}"
                        >
                            <span>${m.icon}</span>
                            <span>${escapeHtml(m.label)}</span>
                            ${count > 0 ? `<span class="text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? "bg-white/25" : "subtle-card"}">${count}</span>` : ""}
                        </button>
                    `;
                }).join("")}
            </section>

            <!-- ACTIVE MODULE WORKSPACE -->
            <section id="more-active-workspace">
                ${visibleModules.length === 0 ? `
                    <div class="surface-card rounded-3xl p-10 text-center space-y-3">
                        <div class="text-4xl">🧩</div>
                        <h2 class="font-display font-bold text-lg">All optional modules are currently hidden</h2>
                        <button type="button" id="more-empty-customize-btn" class="btn-primary px-5 py-2.5 rounded-xl text-sm">Enable Modules</button>
                    </div>
                ` : renderActiveExtraWorkspace(activeMod)}
            </section>
        </div>
    `;

    bindMoreEvents(container, navigate, activeMod);
}

// ============================================================================
// WORKSPACE ROUTER FOR THE 12 MODULES
// ============================================================================

function renderActiveExtraWorkspace(mod) {
    if (mod.id === "wishlist") return renderWishlistModule(mod);
    if (mod.id === "time_tracker") return renderTimeTrackerModule(mod);
    if (mod.id === "automations") return renderAutomationsModule(mod);
    return renderStructuredCardsModule(mod);
}

// --- A. SHOPPING WISHLIST (Upgraded from original Little Wishes) ---

function renderWishlistModule(mod) {
    const allWishes = getItemsForModule("wishlist").sort((a, b) => {
        const aDone = (a.purchasedCount || 0) >= (a.quantity || 1);
        const bDone = (b.purchasedCount || 0) >= (b.quantity || 1);
        return Number(aDone) - Number(bDone) || (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });

    const totalQty = allWishes.reduce((s, w) => s + (Number(w.quantity) || 1), 0);
    const boughtQty = allWishes.reduce((s, w) => s + Math.min(Number(w.purchasedCount) || 0, Number(w.quantity) || 1), 0);
    const totalEstCost = allWishes.reduce((s, w) => s + ((Number(w.price) || 0) * Math.max(0, (Number(w.quantity) || 1) - (Number(w.purchasedCount) || 0))), 0);
    const pct = totalQty > 0 ? Math.round((boughtQty / totalQty) * 100) : 0;

    return `
        <div class="surface-card rounded-3xl p-5 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="font-display font-bold text-lg">${mod.icon} ${escapeHtml(mod.label)}</h2>
                    <p class="text-xs muted-text">${escapeHtml(mod.desc)}</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <input id="more-search-input" type="search" value="${escapeHtml(moduleSearchTerm)}" class="app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Filter wishlist...">
                    <button type="button" id="more-inner-add-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add Wish</button>
                </div>
            </div>

            <!-- Purchase Progress Bar -->
            <div class="subtle-card p-3.5 space-y-1.5">
                <div class="flex flex-wrap justify-between text-xs font-bold gap-2">
                    <span>Purchased Progress: ${boughtQty} / ${totalQty} items (${pct}%)</span>
                    <span class="text-teal-600 dark:text-teal-400">Est. Remaining: ${formatCurrency(totalEstCost)}</span>
                </div>
                <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-teal-400 to-indigo-500 transition-all" style="width:${pct}%"></div>
                </div>
            </div>

            ${allWishes.length === 0 ? `
                <div class="subtle-card p-8 text-center text-xs muted-text">No wishlist items yet. Add tech gear, baby items, home decor, books, or holiday wishes.</div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${allWishes.map((w) => {
                        const qty = Math.max(1, Number(w.quantity) || 1);
                        const bought = Math.min(qty, Number(w.purchasedCount) || 0);
                        const done = bought >= qty;
                        const person = getProfileById(w.profileId);
                        return `
                            <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${done ? "opacity-60" : ""}">
                                <div>
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full app-pill">${escapeHtml(w.category || "General")}</span>
                                        ${w.price ? `<span class="text-xs font-extrabold text-teal-600 dark:text-teal-400">${formatCurrency(w.price)}</span>` : ""}
                                    </div>
                                    <h3 class="font-display font-bold text-base mt-2 break-words ${done ? "line-through" : ""}">${escapeHtml(w.title)}</h3>
                                    <p class="text-[11px] muted-text mt-0.5">${person ? `${escapeHtml(person.avatar || "")} For ${escapeHtml(person.name)}` : "Shared Household"}</p>
                                    ${w.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(w.notes)}</p>` : ""}
                                    ${w.link ? `<a href="${escapeHtml(safeHref(w.link))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline mt-1.5 inline-block">Open Store Link ↗</a>` : ""}
                                </div>

                                <div class="flex items-center justify-between pt-2.5 border-t app-border">
                                    <div class="flex items-center gap-2">
                                        <button type="button" class="wish-qty-btn btn-secondary w-7 h-7 rounded-lg font-bold text-xs" data-ex-id="${escapeHtml(w.id)}" data-delta="-1" ${bought <= 0 ? "disabled" : ""}>−</button>
                                        <span class="text-xs font-extrabold">${bought} / ${qty}</span>
                                        <button type="button" class="wish-qty-btn btn-secondary w-7 h-7 rounded-lg font-bold text-xs" data-ex-id="${escapeHtml(w.id)}" data-delta="1" ${done ? "disabled" : ""}>+</button>
                                    </div>
                                    ${canDeleteExtra(w) ? `<button type="button" class="extra-del-btn icon-btn p-1 text-rose-500 text-xs" data-ex-id="${escapeHtml(w.id)}">🗑️</button>` : ""}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// --- B. LIVE TIME TRACKER ---

function renderTimeTrackerModule(mod) {
    const logs = getItemsForModule("time_tracker").sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));
    const todayISO = getTodayISO();
    const todayMins = logs.filter((l) => l.dueDate === todayISO).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const totalMins = logs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);

    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <!-- Live Stopwatch -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div>
                    <h2 class="font-display font-bold text-lg">${mod.icon} Live Time Tracker</h2>
                    <p class="text-xs muted-text">Track billable work, study blocks, hobbies, chores, or caregiving hours.</p>
                </div>

                <div class="subtle-card p-6 text-center">
                    <p id="tt-clock-display" class="font-mono text-4xl font-extrabold tracking-tight">${fmtHHMMSS(ttElapsedSec)}</p>
                    <p class="text-xs muted-text mt-1">Today Logged: <strong>${(todayMins / 60).toFixed(1)} hrs</strong> • All-Time: <strong>${(totalMins / 60).toFixed(1)} hrs</strong></p>
                </div>

                <div class="space-y-2.5">
                    <input id="tt-label-input" value="${escapeHtml(ttLabelInput)}" class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="What are you working on?">
                    <select id="tt-cat-select" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        ${["Work", "Study", "Personal Project", "Household", "Caregiving", "Hobby", "Fitness", "Volunteer"].map((c) => `
                            <option value="${c}" ${ttCategory === c ? "selected" : ""}>${c}</option>
                        `).join("")}
                    </select>
                </div>

                <div class="flex gap-2">
                    <button type="button" id="tt-start-btn" class="btn-primary flex-1 py-2.5 rounded-xl text-sm">${ttRunning ? "⏸ Pause" : (ttElapsedSec > 0 ? "▶ Resume" : "▶ Start Timer")}</button>
                    <button type="button" id="tt-stop-btn" class="btn-danger px-4 py-2.5 rounded-xl text-xs font-bold" ${ttElapsedSec > 0 ? "" : "disabled"}>✓ Stop &amp; Save</button>
                </div>

                <form id="tt-manual-form" class="pt-3 border-t app-border flex gap-2">
                    <input type="number" name="mins" min="1" max="1440" required class="app-input flex-1 px-3 py-2 rounded-xl text-xs" placeholder="Or log minutes manually (e.g., 45)">
                    <button type="submit" class="btn-secondary px-4 rounded-xl text-xs font-bold">Add Manual</button>
                </form>
            </section>

            <!-- Logged Time Entries -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                <h3 class="font-display font-bold text-base">📋 Logged Time Sessions (${logs.length})</h3>
                ${logs.length === 0 ? `
                    <div class="subtle-card p-8 text-center text-xs muted-text">No time logs recorded yet. Start the timer or enter minutes manually.</div>
                ` : `
                    <div class="space-y-2 max-h-[420px] overflow-y-auto custom-scroll pr-1">
                        ${logs.map((l) => `
                            <div class="subtle-card px-4 py-3 flex items-center justify-between gap-3">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                    <p class="text-[11px] muted-text">${escapeHtml(l.category || "General")} • ${escapeHtml(formatDateShort(l.dueDate || getTodayISO()))}</p>
                                </div>
                                <div class="flex items-center gap-3 flex-shrink-0">
                                    <span class="font-display font-extrabold text-sm app-pill px-2.5 py-0.5 rounded-full">${Number(l.durationMins) || 0} min</span>
                                    ${canDeleteExtra(l) ? `<button type="button" class="extra-del-btn icon-btn p-1 text-rose-500 text-xs" data-ex-id="${escapeHtml(l.id)}">✕</button>` : ""}
                                </div>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// --- C. RULE-BASED AUTOMATIONS BUILDER (ZERO AI) ---

function renderAutomationsModule(mod) {
    const canManage = canEditModule("rules");

    return `
        <div class="space-y-6">
            <!-- Custom User Rules -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">⚡ Your Custom IF → THEN Rules (${state.rules.length})</h2>
                        <p class="text-xs muted-text">Create predictable, zero-AI automations that connect tasks, chores, expenses, groceries, and your Life Timeline.</p>
                    </div>
                    ${canManage ? `<button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ Create Custom Rule</button>` : ""}
                </div>

                ${state.rules.length === 0 ? `
                    <div class="subtle-card p-6 text-center space-y-1">
                        <p class="font-bold text-sm">No custom rules yet</p>
                        <p class="text-xs muted-text">Example: "IF an expense is logged &gt; $200 THEN add a review reminder to Life Inbox" or "IF a goal reaches 100% THEN log to Life Timeline".</p>
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        ${state.rules.map((r) => {
                            const trig = CUSTOM_RULE_TRIGGERS.find((t) => t.id === r.trigger);
                            const act = CUSTOM_RULE_ACTIONS.find((a) => a.id === r.action);
                            const isOn = r.enabled !== false;
                            return `
                                <article class="subtle-card p-4 space-y-2.5 ${isOn ? "" : "opacity-55"}">
                                    <div class="flex items-start justify-between gap-2">
                                        <div>
                                            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${isOn ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "subtle-card"}">${isOn ? "Active" : "Paused"}</span>
                                            <h3 class="font-display font-bold text-base mt-1.5">${escapeHtml(r.name)}</h3>
                                        </div>
                                        ${canManage ? `
                                            <div class="flex items-center gap-1.5">
                                                <input type="checkbox" class="app-checkbox rule-toggle-cb" data-rule-id="${escapeHtml(r.id)}" ${isOn ? "checked" : ""} title="Enable / Disable Rule">
                                                <button type="button" class="rule-del-btn icon-btn p-1 text-rose-500 text-xs" data-rule-id="${escapeHtml(r.id)}">🗑️</button>
                                            </div>
                                        ` : ""}
                                    </div>
                                    <div class="text-xs space-y-1 secondary-text">
                                        <p><strong>IF:</strong> ${escapeHtml(trig?.label || r.trigger)}${r.conditionType && r.conditionType !== "always" ? ` (${escapeHtml(r.conditionType.replace("_", " "))}: "${escapeHtml(r.conditionValue || "")}")` : ""}</p>
                                        <p><strong>THEN:</strong> ${escapeHtml(act?.label || r.action)}${r.actionValue ? ` → "${escapeHtml(r.actionValue)}"` : ""}</p>
                                    </div>
                                </article>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- Built-In Deterministic System Rules -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div>
                    <h2 class="font-display font-bold text-lg">🛡️ Built-In Smart Rules (Always Active • 100% Non-AI)</h2>
                    <p class="text-xs muted-text">These deterministic programming rules run automatically across LumaLife.</p>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${BUILTIN_RULES_INFO.map((br) => `
                        <div class="subtle-card p-3.5 space-y-1">
                            <p class="font-bold text-sm flex items-center gap-1.5"><span>✅</span><span>${escapeHtml(br.name)}</span></p>
                            <p class="text-xs muted-text">${escapeHtml(br.trigger)}</p>
                            <p class="text-xs secondary-text font-medium">${escapeHtml(br.action)}</p>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

// --- D. STRUCTURED CARDS VIEW (Travel, Events, Gifts, Pets, Vehicles, Contacts, Bucket List, Projects, Volunteer) ---

function renderStructuredCardsModule(mod) {
    const items = getItemsForModule(mod.id).sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    // Contextual KPI summary pill per module
    let kpiHtml = "";
    if (mod.id === "volunteer") {
        const hrs = items.reduce((s, i) => s + (Number(i.hours) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">🤝 Total Hours: ${hrs.toFixed(1)} hrs</span>`;
    } else if (mod.id === "gift") {
        const budget = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">🎀 Total Gift Budget: ${formatCurrency(budget)}</span>`;
    } else if (mod.id === "bucket_list") {
        const done = items.filter((i) => i.completed).length;
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">🌟 Achieved: ${done} / ${items.length}</span>`;
    } else if (mod.id === "vehicle") {
        const cost = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">🚗 Logged Service Costs: ${formatCurrency(cost)}</span>`;
    }

    return `
        <div class="surface-card rounded-3xl p-5 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-display font-bold text-lg">${mod.icon} ${escapeHtml(mod.label)}</h2>
                        ${kpiHtml}
                    </div>
                    <p class="text-xs muted-text mt-0.5">${escapeHtml(mod.desc)}</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <input id="more-search-input" type="search" value="${escapeHtml(moduleSearchTerm)}" class="app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Search ${escapeHtml(mod.label.toLowerCase())}...">
                    <button type="button" id="more-inner-add-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add New</button>
                </div>
            </div>

            ${items.length === 0 ? `
                <div class="subtle-card p-10 text-center space-y-2">
                    <div class="text-4xl">${mod.icon}</div>
                    <p class="font-bold text-sm">No entries in ${escapeHtml(mod.label)} yet</p>
                    <p class="text-xs muted-text">${escapeHtml(mod.desc)}</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${items.map((item) => renderExtraCard(mod.id, item)).join("")}
                </div>
            `}
        </div>
    `;
}

function renderExtraCard(modId, item) {
    const person = getProfileById(item.profileId);
    const daysLeft = getDaysFromToday(item.dueDate);
    const hasCheck = ["bucket_list", "gift", "event", "pet_care", "vehicle", "travel"].includes(modId);

    return `
        <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-60" : ""}">
            <div class="space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2 min-w-0">
                        ${hasCheck ? `<input type="checkbox" class="app-checkbox mt-0.5 extra-toggle-cb" data-ex-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>` : ""}
                        <div class="min-w-0">
                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                            ${item.category ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill inline-block mt-0.5">${escapeHtml(item.category)}</span>` : ""}
                        </div>
                    </div>
                    ${canDeleteExtra(item) ? `<button type="button" class="extra-del-btn icon-btn p-1 text-rose-500 text-xs flex-shrink-0" data-ex-id="${escapeHtml(item.id)}">🗑️</button>` : ""}
                </div>

                <!-- Module-specific metadata lines -->
                <div class="text-xs muted-text space-y-0.5 pt-1">
                    ${item.location ? `<p>📍 ${escapeHtml(item.location)}</p>` : ""}
                    ${item.recipient ? `<p>🎁 For: <strong>${escapeHtml(item.recipient)}</strong></p>` : ""}
                    ${item.vehicleName ? `<p>🚗 ${escapeHtml(item.vehicleName)}${item.mileage ? ` • ${escapeHtml(item.mileage)} mi` : ""}</p>` : ""}
                    ${item.phone ? `<p>📞 <a href="tel:${escapeHtml(item.phone)}" class="hover:underline">${escapeHtml(item.phone)}</a></p>` : ""}
                    ${item.email ? `<p>✉️ <a href="mailto:${escapeHtml(item.email)}" class="hover:underline">${escapeHtml(item.email)}</a></p>` : ""}
                    ${item.dueDate ? `
                        <p class="${!item.completed && daysLeft !== null && daysLeft <= 7 ? "text-amber-600 dark:text-amber-400 font-bold" : ""}">
                            📅 ${escapeHtml(formatDateShort(item.dueDate))}${item.endDate ? ` → ${escapeHtml(formatDateShort(item.endDate))}` : ""}
                        </p>
                    ` : ""}
                    ${item.price ? `<p class="font-semibold text-teal-600 dark:text-teal-400">💵 ${formatCurrency(item.price)}</p>` : ""}
                    ${item.hours ? `<p class="font-semibold text-indigo-500">⏱️ ${escapeHtml(item.hours)} volunteer hr(s)</p>` : ""}
                    ${person ? `<p>${escapeHtml(person.avatar || "👤")} ${escapeHtml(person.name)}</p>` : ""}
                </div>

                ${modId === "project" ? `
                    <div class="pt-2">
                        <div class="flex justify-between text-[11px] font-bold mb-1">
                            <span>Progress</span>
                            <span>${Number(item.progress) || 0}%</span>
                        </div>
                        <input type="range" min="0" max="100" step="5" value="${Number(item.progress) || 0}" class="extra-proj-slider w-full accent-indigo-500" data-ex-id="${escapeHtml(item.id)}">
                    </div>
                ` : ""}

                ${item.notes ? `<p class="text-xs secondary-text pt-1 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                ${item.link ? `<a href="${escapeHtml(safeHref(item.link))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline inline-block pt-1">Open Link ↗</a>` : ""}
            </div>
        </article>
    `;
}

// ============================================================================
// MODALS: CUSTOMIZE MODULES, ADD EXTRA ENTRY, CREATE CUSTOM AUTOMATION RULE
// ============================================================================

function openCustomizeExtrasModal(container, navigate) {
    const hiddenSet = new Set(state.userPrefs.hiddenExtraModules || []);

    openModal("⚙️ Choose Optional Life Modules", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Enable only the modules you want to use. Hidden modules keep their saved data safe.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto custom-scroll pr-1">
                ${EXTRA_MODULES.map((m) => `
                    <label class="subtle-card px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs font-semibold">
                        <span class="flex items-center gap-2 truncate">
                            <span>${m.icon}</span>
                            <span class="truncate">${escapeHtml(m.label)}</span>
                        </span>
                        <input type="checkbox" class="app-checkbox extra-vis-cb" data-ex-mod="${m.id}" ${!hiddenSet.has(m.id) ? "checked" : ""}>
                    </label>
                `).join("")}
            </div>
            <button type="button" id="save-extra-mods-btn" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Module Preferences</button>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#save-extra-mods-btn")?.addEventListener("click", async () => {
                const nextHidden = [];
                bodyEl.querySelectorAll(".extra-vis-cb").forEach((cb) => {
                    if (!cb.checked) nextHidden.push(cb.dataset.exMod);
                });
                await saveUserPrefs({ hiddenExtraModules: nextHidden });
                closeModal();
                showToast("Updated optional modules!", "success");
                renderMoreModules(container, navigate);
            });
        }
    });
}

function openCreateRuleModal() {
    openModal("⚡ Create Rule-Based Automation (No AI)", `
        <form id="custom-rule-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Rule Name *</label>
                <input name="name" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Log big expenses to Inbox / Celebrate completed chores">
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">WHEN (Trigger Event)</label>
                <select name="trigger" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                    ${CUSTOM_RULE_TRIGGERS.map((t) => `<option value="${t.id}">${escapeHtml(t.label)}</option>`).join("")}
                </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">IF Condition</label>
                    <select name="conditionType" id="rule-cond-type" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        <option value="always">Always run</option>
                        <option value="category_equals">Category equals...</option>
                        <option value="amount_gt">Amount is greater than ($)...</option>
                        <option value="title_contains">Title contains text...</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Condition Value</label>
                    <input name="conditionValue" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="e.g., 200 or Cleaning">
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">THEN (Action)</label>
                <select name="action" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                    ${CUSTOM_RULE_ACTIONS.map((a) => `<option value="${a.id}">${escapeHtml(a.label)}</option>`).join("")}
                </select>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Custom Message / Item Text (Optional — use {title} or {amount})</label>
                <input name="actionValue" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="e.g., Review high expense: {title} ({amount})">
            </div>

            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Automation Rule</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#custom-rule-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "rules"), {
                    name: fd.get("name").trim(),
                    trigger: fd.get("trigger"),
                    conditionType: fd.get("conditionType") || "always",
                    conditionValue: (fd.get("conditionValue") || "").trim(),
                    action: fd.get("action"),
                    actionValue: (fd.get("actionValue") || "").trim(),
                    enabled: true,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Custom automation rule activated! ⚡", "success");
            });
        }
    });
}

function openAddExtraEntryModal(mod) {
    const today = getTodayISO();
    let fieldsHtml = "";

    if (mod.id === "wishlist") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Item Name (e.g., Noise-Canceling Headphones, Stroller)">
            <div class="grid grid-cols-3 gap-2">
                <input name="category" value="General" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Category">
                <input type="number" step="0.01" min="0" name="price" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Price ($)">
                <input type="number" min="1" name="quantity" value="1" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Qty">
            </div>
            <input type="url" name="link" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Store Link (https://...)">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">${renderProfileSelectOptions(state.activeProfileId || "all", true)}</select>
            <input name="notes" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Size, color, or preference notes">
        `;
    } else if (mod.id === "travel") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Trip Name (e.g., Summer Japan Trip, Weekend Beach Getaway)">
            <input name="location" required class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Destination City / Country">
            <div class="grid grid-cols-2 gap-2.5">
                <div><label class="block text-[11px] muted-text mb-1">Start Date</label><input type="date" name="dueDate" value="${today}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                <div><label class="block text-[11px] muted-text mb-1">Return Date</label><input type="date" name="endDate" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
            </div>
            <input type="number" step="1" min="0" name="price" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Estimated Budget ($)">
            <textarea name="notes" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Flights, hotel confirmations, packing reminders..."></textarea>
        `;
    } else if (mod.id === "event") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Event / Activity (e.g., Zoo Day, Birthday Party, Game Night)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="Family Activity" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Type (Party, Outing)">
                <input type="date" name="dueDate" value="${today}" class="app-input px-3 py-2 rounded-xl text-xs">
            </div>
            <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Location / Venue">
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Guest list, tickets, or items to bring..."></textarea>
        `;
    } else if (mod.id === "gift") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Gift Idea (e.g., Espresso Machine, LEGO Set)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="recipient" required class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Recipient Name">
                <input name="category" value="Birthday" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Occasion (Birthday, Anniversary)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.01" min="0" name="price" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Budget / Price ($)">
                <input type="date" name="dueDate" class="app-input px-3 py-2 rounded-xl text-xs" title="Occasion Date">
            </div>
            <input type="url" name="link" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Store Link (optional)">
        `;
    } else if (mod.id === "pet_care") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Care Task (e.g., Annual Rabies Vaccine, Flea Meds, Grooming)">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="category" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    <option value="Vet & Vaccine">🩺 Vet &amp; Vaccine</option>
                    <option value="Medication">💊 Medication</option>
                    <option value="Grooming">✂️ Grooming</option>
                    <option value="Feeding & Supplies">🥣 Feeding &amp; Supplies</option>
                </select>
                <input type="date" name="dueDate" value="${today}" class="app-input px-3 py-2 rounded-xl text-xs">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">${renderProfileSelectOptions(state.activeProfileId || "all", true)}</select>
            <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Vet Clinic / Groomer">
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Dosage, weight, or notes..."></textarea>
        `;
    } else if (mod.id === "vehicle") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Service (e.g., Oil Change, Brake Inspection, Tire Rotation, Smog)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="vehicleName" required class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Vehicle (e.g., 2024 Honda CR-V)">
                <input name="mileage" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Mileage (e.g., 32,500)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="date" name="dueDate" value="${today}" class="app-input px-3 py-2 rounded-xl text-xs" title="Service / Next Due Date">
                <input type="number" step="0.01" min="0" name="price" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Cost ($)">
            </div>
            <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Mechanic / Dealership">
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Parts replaced, warranty info..."></textarea>
        `;
    } else if (mod.id === "contact") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Contact Name (e.g., Dr. Sarah Chen, Mike's Plumbing)">
            <input name="category" value="Medical" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Role / Group (Doctor, School, Family, Emergency, Contractor)">
            <div class="grid grid-cols-2 gap-2.5">
                <input type="tel" name="phone" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Phone Number">
                <input type="email" name="email" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Email Address">
            </div>
            <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Address / Office">
            <input name="notes" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Notes / Hours">
        `;
    } else if (mod.id === "bucket_list") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Dream Experience (e.g., See the Northern Lights, Learn to Surf)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="Travel" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Category (Travel, Adventure, Skill)">
                <input name="location" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Where? (optional)">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Why it matters or steps to make it happen..."></textarea>
        `;
    } else if (mod.id === "project") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Project Title (e.g., Build Family Photo Album, Launch Website)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="Personal" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Category (Creative, Tech, DIY)">
                <input type="date" name="dueDate" class="app-input px-3 py-2 rounded-xl text-xs" title="Target Date">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">${renderProfileSelectOptions(state.activeProfileId || "all", true)}</select>
            <textarea name="notes" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Key milestones, tools, or next actions..."></textarea>
        `;
    } else if (mod.id === "volunteer") {
        fieldsHtml = `
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Organization / Activity (e.g., Local Food Bank, School PTA)">
            <div class="grid grid-cols-2 gap-2.5">
                <input type="date" name="dueDate" value="${today}" class="app-input px-3 py-2 rounded-xl text-xs">
                <input type="number" step="0.5" min="0.5" name="hours" required class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Hours Logged (e.g., 3.5)">
            </div>
            <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Location">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">${renderProfileSelectOptions(state.activeProfileId || "all", true)}</select>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Impact notes or supervisor contact..."></textarea>
        `;
    }

    openModal(`${mod.icon} Add to ${mod.label}`, `
        <form id="extra-entry-form" class="space-y-3">
            ${fieldsHtml}
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Entry</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#extra-entry-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    moduleType: mod.id,
                    title: (fd.get("title") || "").trim(),
                    category: (fd.get("category") || "").trim(),
                    location: (fd.get("location") || "").trim(),
                    recipient: (fd.get("recipient") || "").trim(),
                    vehicleName: (fd.get("vehicleName") || "").trim(),
                    mileage: (fd.get("mileage") || "").trim(),
                    phone: (fd.get("phone") || "").trim(),
                    email: (fd.get("email") || "").trim(),
                    dueDate: fd.get("dueDate") || "",
                    endDate: fd.get("endDate") || "",
                    price: parseFloat(fd.get("price")) || 0,
                    hours: parseFloat(fd.get("hours")) || 0,
                    quantity: Math.max(1, parseInt(fd.get("quantity"), 10) || 1),
                    purchasedCount: 0,
                    progress: 0,
                    link: (fd.get("link") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    profileId: fd.get("profileId") || state.activeProfileId || "all",
                    completed: false,
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                };
                await addDoc(householdCol(state.householdId, "extras"), payload);
                closeModal();
                showToast(`Added to ${mod.label}!`, "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindMoreEvents(container, navigate, activeMod) {
    container.querySelector("#more-customize-btn")?.addEventListener("click", () => openCustomizeExtrasModal(container, navigate));
    container.querySelector("#more-empty-customize-btn")?.addEventListener("click", () => openCustomizeExtrasModal(container, navigate));

    const openPrimaryAction = () => {
        if (activeMod.id === "automations") openCreateRuleModal();
        else openAddExtraEntryModal(activeMod);
    };
    container.querySelector("#more-primary-add-btn")?.addEventListener("click", openPrimaryAction);
    container.querySelector("#more-inner-add-btn")?.addEventListener("click", openPrimaryAction);

    // Module Switcher Pills
    container.querySelectorAll("[data-extra-mod]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeExtraId = btn.dataset.extraMod;
            moduleSearchTerm = "";
            renderMoreModules(container, navigate);
        });
    });

    // Search input
    container.querySelector("#more-search-input")?.addEventListener("input", (e) => {
        moduleSearchTerm = e.target.value;
        renderMoreModules(container, navigate);
    });

    // Wishlist quantity +/-
    container.querySelectorAll(".wish-qty-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (!item) return;
            const qty = Math.max(1, Number(item.quantity) || 1);
            const cur = Number(item.purchasedCount) || 0;
            const next = Math.max(0, Math.min(qty, cur + Number(btn.dataset.delta)));
            await updateDoc(householdDocRef(state.householdId, "extras", item.id), {
                purchasedCount: next,
                completed: next >= qty
            });
        });
    });

    // Toggle completed checkbox
    container.querySelectorAll(".extra-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            await updateDoc(householdDocRef(state.householdId, "extras", cb.dataset.exId), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    // Personal project progress slider
    container.querySelectorAll(".extra-proj-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "extras", sl.dataset.exId), {
                progress: val,
                completed: val >= 100
            });
        });
    });

    // Delete extra item
    container.querySelectorAll(".extra-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.exId));
            showToast("Removed entry.", "info");
        });
    });

    // Automations toggle & delete
    container.querySelectorAll(".rule-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            await updateDoc(householdDocRef(state.householdId, "rules", cb.dataset.ruleId), { enabled: cb.checked });
            showToast(cb.checked ? "Rule enabled." : "Rule paused.", "info");
        });
    });
    container.querySelectorAll(".rule-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "rules", btn.dataset.ruleId));
            showToast("Rule deleted.", "info");
        });
    });

    // Time Tracker Stopwatch Controls
    const labelInp = container.querySelector("#tt-label-input");
    const catSel = container.querySelector("#tt-cat-select");
    labelInp?.addEventListener("input", (e) => { ttLabelInput = e.target.value; });
    catSel?.addEventListener("change", (e) => { ttCategory = e.target.value; });

    const saveTimeSession = async (mins) => {
        if (!mins || mins <= 0 || !state.householdId) return;
        const title = (ttLabelInput || "").trim() || `${ttCategory} Session`;
        await addDoc(householdCol(state.householdId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: ttCategory,
            durationMins: mins,
            dueDate: getTodayISO(),
            profileId: state.activeProfileId || "all",
            isPrivate: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        showToast(`Logged ${mins} min for "${title}"! ⏱️`, "success");
    };

    container.querySelector("#tt-start-btn")?.addEventListener("click", () => {
        const startBtn = container.querySelector("#tt-start-btn");
        const stopBtn = container.querySelector("#tt-stop-btn");
        if (ttRunning) {
            clearInterval(ttInterval);
            ttInterval = null;
            ttRunning = false;
            if (startBtn) startBtn.textContent = "▶ Resume";
        } else {
            ttRunning = true;
            if (startBtn) startBtn.textContent = "⏸ Pause";
            if (stopBtn) stopBtn.disabled = false;
            ttInterval = setInterval(() => {
                ttElapsedSec++;
                const clk = container.querySelector("#tt-clock-display");
                if (clk) clk.textContent = fmtHHMMSS(ttElapsedSec);
            }, 1000);
        }
    });

    container.querySelector("#tt-stop-btn")?.addEventListener("click", async () => {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
        const mins = Math.max(1, Math.round(ttElapsedSec / 60));
        ttElapsedSec = 0;
        await saveTimeSession(mins);
        ttLabelInput = "";
        renderMoreModules(container, navigate);
    });

    container.querySelector("#tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const mins = parseInt(new FormData(e.target).get("mins"), 10);
        if (!mins || mins <= 0) return;
        await saveTimeSession(mins);
        e.target.reset();
    });
}