// ============================================================================
// NestKnot — More Life Modules & Rule-Based Automations
// Exports: renderMoreModules, cleanupMoreTimers
// Kawaii Icons • Chibi Avatars • Vehicle Start/Due Dates • Upgraded Time Tracker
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
    confirmDeleteModal,
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon,
    renderProductIconPicker,
    bindProductIconPicker,
    guessProductIcon
} from "../avatars.js";

// --- Catalog of Optional "More" Modules (Pet Care now has its own Veterinary Studio) ---
const EXTRA_MODULES = [
    { id: "wishlist",     label: "Shopping Wishlist",     kwIcon: "more",      desc: "Track desired items, prices, store links & purchase progress." },
    { id: "travel",       label: "Travel Planner",        kwIcon: "env",       desc: "Destinations, trip dates, itineraries & packing notes." },
    { id: "event",        label: "Events & Activities",   kwIcon: "calendar",  desc: "Parties, family outings, playdates & community events." },
    { id: "gift",         label: "Gift & Birthday Plan",  kwIcon: "sparkles",  desc: "Gift ideas, recipients, budgets & wrapped status." },
    { id: "vehicle",      label: "Vehicle Maintenance",   kwIcon: "household", desc: "Oil changes, tire rotations, mileage, registration, start/due dates & service costs." },
    { id: "contact",      label: "Contact Directory",     kwIcon: "people",    desc: "Doctors, schools, contractors, emergency & family contacts." },
    { id: "bucket_list",  label: "Bucket List",           kwIcon: "goals",     desc: "Dream experiences, places to see & life adventures." },
    { id: "project",      label: "Personal Projects",     kwIcon: "customize", desc: "Side projects, creative builds & progress milestones." },
    { id: "time_tracker", label: "Time Tracker",          kwIcon: "clock",     desc: "Live stopwatch, date-based manual logs & visual insights for work, study, hobbies & caregiving." },
    { id: "volunteer",    label: "Volunteer & Community", kwIcon: "family",    desc: "Community service events, organizations & total hours." },
    { id: "automations",  label: "Rule Automations",      kwIcon: "sparkles",  desc: "Deterministic IF → THEN rules that keep life organized without AI." }
];

const TIME_CATEGORIES = ["Work", "Study", "Personal Project", "Household", "Caregiving", "Hobby", "Fitness", "Volunteer"];

const TIME_CATEGORY_META = {
    "Work":             { emoji: "💼", color: "#6366f1", bg: "rgba(99, 102, 241, 0.16)", border: "rgba(99, 102, 241, 0.42)" },
    "Study":            { emoji: "📚", color: "#0ea5e9", bg: "rgba(14, 165, 233, 0.16)", border: "rgba(14, 165, 233, 0.42)" },
    "Personal Project": { emoji: "🚀", color: "#a855f7", bg: "rgba(168, 85, 247, 0.16)", border: "rgba(168, 85, 247, 0.42)" },
    "Household":        { emoji: "🏡", color: "#f97316", bg: "rgba(249, 115, 22, 0.16)", border: "rgba(249, 115, 22, 0.42)" },
    "Caregiving":       { emoji: "💛", color: "#ec4899", bg: "rgba(236, 72, 153, 0.16)", border: "rgba(236, 72, 153, 0.42)" },
    "Hobby":            { emoji: "🎨", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.16)", border: "rgba(245, 158, 11, 0.42)" },
    "Fitness":          { emoji: "🏃", color: "#10b981", bg: "rgba(16, 185, 129, 0.16)", border: "rgba(16, 185, 129, 0.42)" },
    "Volunteer":        { emoji: "🤝", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.16)", border: "rgba(20, 184, 166, 0.42)" }
};

const TT_RING_RADIUS = 66;
const TT_RING_CIRCUMFERENCE = 2 * Math.PI * TT_RING_RADIUS;

// --- Local Module UI State ---
let activeExtraId = "wishlist";
let moduleSearchTerm = "";

// --- Live Time Tracker Stopwatch & Manual Entry State ---
let ttInterval = null;
let ttElapsedSec = 0;
let ttRunning = false;
let ttLabelInput = "";
let ttCategory = "Work";
let ttManualDate = "";
let ttManualMins = "";
let ttManualNotes = "";
let ttFilterRange = "all"; // 'all' | 'today' | 'week'
let ttFilterCat = "all";
let ttHistorySearch = "";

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

function fmtDurationHuman(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function getOffsetDateISO(daysAgo = 0) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function getTimeCatMeta(cat) {
    return TIME_CATEGORY_META[cat] || {
        emoji: "⏱️",
        color: "#8b5cf6",
        bg: "rgba(139, 92, 246, 0.16)",
        border: "rgba(139, 92, 246, 0.40)"
    };
}

function computeRingOffset(elapsedSec) {
    if (elapsedSec <= 0) return TT_RING_CIRCUMFERENCE;
    const secInMin = elapsedSec % 60;
    const progress = secInMin === 0 ? 1 : secInMin / 60;
    return TT_RING_CIRCUMFERENCE * (1 - progress);
}

function computeTimeStreak(logs) {
    const dateSet = new Set(logs.map((l) => l.dueDate).filter(Boolean));
    if (dateSet.size === 0) return 0;
    let streak = 0;
    let offset = dateSet.has(getOffsetDateISO(0)) ? 0 : (dateSet.has(getOffsetDateISO(1)) ? 1 : -1);
    if (offset < 0) return 0;
    while (dateSet.has(getOffsetDateISO(offset))) {
        streak++;
        offset++;
    }
    return streak;
}

function formatDateGroupHeading(iso) {
    const today = getTodayISO();
    const yesterday = getOffsetDateISO(1);
    if (iso === today) return "Today";
    if (iso === yesterday) return "Yesterday";
    return formatDateShort(iso);
}

function syncLiveStopwatchDom() {
    const clk = document.getElementById("tt-clock-display");
    if (clk) clk.textContent = fmtHHMMSS(ttElapsedSec);

    const ring = document.getElementById("tt-ring-progress");
    if (ring) ring.style.strokeDashoffset = computeRingOffset(ttElapsedSec).toFixed(2);

    const sub = document.getElementById("tt-clock-sub");
    if (sub) {
        if (ttRunning) {
            const minsNow = Math.max(1, Math.round(ttElapsedSec / 60));
            sub.textContent = ttElapsedSec >= 60 ? `~${fmtDurationHuman(minsNow)} recorded` : "Ticking live...";
        } else if (ttElapsedSec > 0) {
            sub.textContent = "Paused • Ready to resume or save";
        } else {
            sub.textContent = "Tap Start to begin a focus session";
        }
    }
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

function renderModuleIcon(mod, size = "xs") {
    if (mod?.prodIcon) {
        return renderProductIcon(mod.prodIcon, { size });
    }
    return renderKawaiiIcon(mod?.kwIcon || "more", { size, animate: false });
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

function getVisibleExtraModules() {
    const hidden = new Set(state.userPrefs.hiddenExtraModules || []);
    return EXTRA_MODULES.filter((m) => !hidden.has(m.id));
}

function getItemsForModule(moduleId) {
    const filtered = filterByActiveProfile(state.extras).filter((e) => e.moduleType === moduleId);
    const q = moduleSearchTerm.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter((i) =>
        `${i.title || ""} ${i.category || ""} ${i.location || ""} ${i.recipient || ""} ${i.notes || ""} ${i.phone || ""} ${i.email || ""} ${i.vehicleName || ""}`
            .toLowerCase()
            .includes(q)
    );
}

// ============================================================================
// MAIN RENDER ENTRYPOINT (MORE LIFE MODULES)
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
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("more", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">
                            Optional Life Organizers &amp; Rule-Based Automations
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">More Life Modules</h1>
                        <p class="text-sm muted-text mt-0.5">Turn optional modules on or off to tailor your hub—from travel, vehicles, and wishlists to custom automations.</p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    <button type="button" id="more-customize-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                        <span>Choose Modules</span>
                    </button>
                    ${activeMod.id === "automations" ? (
                        canEditModule("rules")
                            ? `<button type="button" id="more-primary-add-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">+ Create Rule</button>`
                            : ""
                    ) : activeMod.id !== "time_tracker" ? `
                        <button type="button" id="more-primary-add-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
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
                            class="px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all ${isActive ? "btn-primary shadow-sm" : "surface-card hover:border-indigo-400"}"
                        >
                            ${renderModuleIcon(m, "xs")}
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
                        <div class="flex justify-center">${renderKawaiiIcon("more", { size: "xl" })}</div>
                        <h2 class="font-display font-bold text-lg">All optional modules are currently hidden</h2>
                        <button type="button" id="more-empty-customize-btn" class="btn-primary px-5 py-2.5 rounded-full text-sm">Enable Modules</button>
                    </div>
                ` : renderActiveExtraWorkspace(activeMod)}
            </section>
        </div>
    `;

    bindMoreEvents(container, navigate, activeMod);
}

// ============================================================================
// WORKSPACE ROUTER FOR THE 11 MODULES
// ============================================================================

function renderActiveExtraWorkspace(mod) {
    if (mod.id === "wishlist") return renderWishlistModule(mod);
    if (mod.id === "time_tracker") return renderTimeTrackerModule(mod);
    if (mod.id === "automations") return renderAutomationsModule(mod);
    return renderStructuredCardsModule(mod);
}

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
                <div class="flex items-center gap-2.5">
                    ${renderModuleIcon(mod, "sm")}
                    <div>
                        <h2 class="font-display font-bold text-lg">${escapeHtml(mod.label)}</h2>
                        <p class="text-xs muted-text">${escapeHtml(mod.desc)}</p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <input id="more-search-input" type="search" value="${escapeHtml(moduleSearchTerm)}" class="app-input px-3.5 py-1.5 rounded-full text-xs" placeholder="Filter wishlist...">
                    <button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Wish</button>
                </div>
            </div>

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
                <div class="subtle-card p-8 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("more", { size: "lg" })}</div>
                    <p class="text-xs muted-text">No wishlist items yet. Add tech gear, baby items, home decor, books, or holiday wishes.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${allWishes.map((w) => {
                        const qty = Math.max(1, Number(w.quantity) || 1);
                        const bought = Math.min(qty, Number(w.purchasedCount) || 0);
                        const done = bought >= qty;
                        const person = getProfileById(w.profileId);
                        const prodIcon = w.productIcon || guessProductIcon(w.title, w.category);

                        return `
                            <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${done ? "opacity-60" : ""}">
                                <div class="flex items-start gap-3">
                                    ${renderProductIcon(prodIcon, { category: w.category, size: "md" })}
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-start justify-between gap-2">
                                            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full app-pill">${escapeHtml(w.category || "General")}</span>
                                            ${w.price ? `<span class="text-xs font-extrabold text-teal-600 dark:text-teal-400">${formatCurrency(w.price)}</span>` : ""}
                                        </div>
                                        <h3 class="font-display font-bold text-base mt-1.5 break-words ${done ? "line-through" : ""}">${escapeHtml(w.title)}</h3>
                                        <div class="text-[11px] muted-text mt-1">
                                            ${person ? renderMiniPerson(person) : "Shared Household"}
                                        </div>
                                        ${w.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(w.notes)}</p>` : ""}
                                        ${w.link ? `<a href="${escapeHtml(safeHref(w.link))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline mt-1.5 inline-block">Open Store Link ↗</a>` : ""}
                                    </div>
                                </div>

                                <div class="flex items-center justify-between pt-2.5 border-t app-border">
                                    <div class="flex items-center gap-2">
                                        <button type="button" class="wish-qty-btn btn-secondary w-7 h-7 rounded-full font-bold text-xs" data-ex-id="${escapeHtml(w.id)}" data-delta="-1" ${bought <= 0 ? "disabled" : ""}>−</button>
                                        <span class="text-xs font-extrabold">${bought} / ${qty}</span>
                                        <button type="button" class="wish-qty-btn btn-secondary w-7 h-7 rounded-full font-bold text-xs" data-ex-id="${escapeHtml(w.id)}" data-delta="1" ${done ? "disabled" : ""}>+</button>
                                    </div>
                                    <div class="flex items-center gap-1">
                                        <button type="button" class="extra-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(w.id)}" title="Edit wish">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        ${canDeleteExtra(w) ? `
                                            <button type="button" class="extra-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(w.id)}" title="Delete wish">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        ` : ""}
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
// UPGRADED LIVE TIME TRACKER STUDIO (CUTE • EXCITING • PROFESSIONAL)
// ============================================================================

function renderKawaiiClockBuddy(running) {
    return `
        <svg viewBox="0 0 64 64" class="w-11 h-11 overflow-visible flex-shrink-0 ${running ? "tt-buddy-ticking" : "tt-buddy-idle"}" aria-hidden="true">
            <defs>
                <linearGradient id="ttBuddyFace" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#c4b5fd"/>
                    <stop offset="52%" stop-color="#8b5cf6"/>
                    <stop offset="100%" stop-color="#ec4899"/>
                </linearGradient>
                <linearGradient id="ttBuddyBell" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fde047"/>
                    <stop offset="100%" stop-color="#fb923c"/>
                </linearGradient>
            </defs>
            <!-- Cute twin alarm bells & top crown -->
            <circle cx="15" cy="14" r="7" fill="url(#ttBuddyBell)" stroke="#ffffff" stroke-width="2"/>
            <circle cx="49" cy="14" r="7" fill="url(#ttBuddyBell)" stroke="#ffffff" stroke-width="2"/>
            <rect x="28" y="5" width="8" height="6" rx="3" fill="url(#ttBuddyBell)" stroke="#ffffff" stroke-width="1.6"/>
            <!-- Main clock shell -->
            <circle cx="32" cy="34" r="22" fill="url(#ttBuddyFace)" stroke="#ffffff" stroke-width="2.4"/>
            <circle cx="32" cy="34" r="17" fill="rgba(255,255,255,0.92)"/>
            <!-- Cute kawaii eyes & rosy cheeks -->
            ${running ? `
                <path d="M22.5 32 Q25 29 27.5 32" fill="none" stroke="#1e293b" stroke-width="2.3" stroke-linecap="round"/>
                <path d="M36.5 32 Q39 29 41.5 32" fill="none" stroke="#1e293b" stroke-width="2.3" stroke-linecap="round"/>
            ` : `
                <circle cx="25" cy="31.5" r="2.5" fill="#1e293b"/>
                <circle cx="39" cy="31.5" r="2.5" fill="#1e293b"/>
                <circle cx="25.8" cy="30.6" r="0.9" fill="#ffffff"/>
                <circle cx="39.8" cy="30.6" r="0.9" fill="#ffffff"/>
            `}
            <ellipse cx="21.5" cy="36" rx="2.8" ry="1.6" fill="#fb7185" opacity="0.6"/>
            <ellipse cx="42.5" cy="36" rx="2.8" ry="1.6" fill="#fb7185" opacity="0.6"/>
            <path d="M29 36.5 Q32 40 35 36.5" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
            <!-- Animated clock hand accent at top of dial -->
            <line x1="32" y1="22" x2="32" y2="26" stroke="#8b5cf6" stroke-width="2.2" stroke-linecap="round"/>
            <!-- Sparkle star -->
            <path class="tt-buddy-sparkle" d="M56 24 L57.5 20 L59 24 L63 25.5 L59 27 L57.5 31 L56 27 L52 25.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

function renderTimeTrackerModule(mod) {
    const allLogs = filterByActiveProfile(state.extras)
        .filter((e) => e.moduleType === "time_tracker")
        .sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));

    const todayISO = getTodayISO();
    const yesterdayISO = getOffsetDateISO(1);
    const weekCutoffISO = getOffsetDateISO(6);
    const activeManualDate = ttManualDate || todayISO;
    const activeCatMeta = getTimeCatMeta(ttCategory);

    // KPI metrics
    const todayLogs = allLogs.filter((l) => (l.dueDate || todayISO) === todayISO);
    const weekLogs = allLogs.filter((l) => (l.dueDate || todayISO) >= weekCutoffISO && (l.dueDate || todayISO) <= todayISO);
    const todayMins = todayLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekMins = weekLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const totalMins = allLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const streakDays = computeTimeStreak(allLogs);

    // Filtered session list
    const q = ttHistorySearch.trim().toLowerCase();
    const visibleLogs = allLogs.filter((l) => {
        const d = l.dueDate || todayISO;
        if (ttFilterRange === "today" && d !== todayISO) return false;
        if (ttFilterRange === "week" && (d < weekCutoffISO || d > todayISO)) return false;
        if (ttFilterCat !== "all" && (l.category || "Work") !== ttFilterCat) return false;
        if (q) {
            const hay = `${l.title || ""} ${l.category || ""} ${l.notes || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    // Category breakdown for visible logs (or all logs if filter yields none)
    const breakdownSource = visibleLogs.length > 0 ? visibleLogs : allLogs;
    const breakdownTotal = breakdownSource.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const catTotalsMap = new Map();
    breakdownSource.forEach((l) => {
        const c = l.category || "Work";
        catTotalsMap.set(c, (catTotalsMap.get(c) || 0) + (Number(l.durationMins) || 0));
    });
    const catBreakdown = Array.from(catTotalsMap.entries())
        .map(([cat, mins]) => ({
            cat,
            mins,
            pct: breakdownTotal > 0 ? Math.round((mins / breakdownTotal) * 100) : 0,
            meta: getTimeCatMeta(cat)
        }))
        .sort((a, b) => b.mins - a.mins);

    // Group visible logs by Date
    const groupedByDate = [];
    const groupIndex = new Map();
    visibleLogs.forEach((l) => {
        const key = l.dueDate || todayISO;
        if (!groupIndex.has(key)) {
            groupIndex.set(key, groupedByDate.length);
            groupedByDate.push({ dateISO: key, totalMins: 0, items: [] });
        }
        const grp = groupedByDate[groupIndex.get(key)];
        grp.items.push(l);
        grp.totalMins += Number(l.durationMins) || 0;
    });

    const ringOffset = computeRingOffset(ttElapsedSec).toFixed(2);
    const statusBadge = ttRunning
        ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/40"><span class="w-2 h-2 rounded-full bg-emerald-400 tt-live-dot"></span>Live Recording</span>`
        : ttElapsedSec > 0
            ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-400/40">⏸ Paused</span>`
            : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold app-pill">✨ Ready</span>`;

    return `
        <style>
            @keyframes ttBuddyTick {
                0%, 100% { transform: translateY(0) rotate(-3deg) scale(1); }
                50%      { transform: translateY(-3px) rotate(3deg) scale(1.04); }
            }
            @keyframes ttBuddyFloat {
                0%, 100% { transform: translateY(0px); }
                50%      { transform: translateY(-2.5px); }
            }
            @keyframes ttLivePulse {
                0%, 100% { transform: scale(1); opacity: 1; box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.7); }
                60%      { transform: scale(1.15); opacity: 0.85; box-shadow: 0 0 0 6px rgba(52, 211, 153, 0); }
            }
            @keyframes ttDialGlow {
                0%, 100% { opacity: 0.45; transform: scale(0.96); }
                50%      { opacity: 0.85; transform: scale(1.04); }
            }
            .tt-buddy-ticking { animation: ttBuddyTick 1.3s ease-in-out infinite; }
            .tt-buddy-idle    { animation: ttBuddyFloat 3.6s ease-in-out infinite; }
            .tt-live-dot      { animation: ttLivePulse 1.5s ease-in-out infinite; }
            .tt-dial-glow-on  { animation: ttDialGlow 2.4s ease-in-out infinite; }
            .tt-cat-chip {
                transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
            }
            .tt-cat-chip:hover  { transform: translateY(-1.5px) scale(1.02); }
            .tt-cat-chip:active { transform: scale(0.95); }
            .tt-session-row {
                transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, background-color 0.2s ease;
            }
            .tt-session-row:hover { transform: translateY(-1px); }
        </style>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            <!-- LEFT COLUMN: LIVE STOPWATCH STUDIO + DATE-ENABLED MANUAL LOGGER -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-5 relative overflow-hidden">
                <div class="pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full blur-3xl opacity-30" style="background: ${activeCatMeta.color};"></div>

                <!-- Header -->
                <div class="relative z-10 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        ${renderKawaiiClockBuddy(ttRunning)}
                        <div class="min-w-0">
                            <h2 class="font-display font-extrabold text-lg leading-tight truncate">Live Time Tracker</h2>
                            <p class="text-xs muted-text truncate">Focus stopwatch &amp; manual session logger</p>
                        </div>
                    </div>
                    <div class="flex-shrink-0">${statusBadge}</div>
                </div>

                <!-- Circular Animated Stopwatch Dial -->
                <div class="relative z-10 subtle-card rounded-3xl p-5 flex flex-col items-center justify-center text-center overflow-hidden">
                    <div class="relative w-44 h-44 flex items-center justify-center">
                        <div class="pointer-events-none absolute inset-4 rounded-full blur-2xl ${ttRunning ? "tt-dial-glow-on" : "opacity-25"}" style="background: radial-gradient(circle, ${activeCatMeta.color} 0%, transparent 72%);"></div>
                        <svg viewBox="0 0 160 160" class="w-44 h-44 -rotate-90 relative z-10">
                            <defs>
                                <linearGradient id="ttRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stop-color="${activeCatMeta.color}"/>
                                    <stop offset="55%" stop-color="#ec4899"/>
                                    <stop offset="100%" stop-color="#38bdf8"/>
                                </linearGradient>
                            </defs>
                            <circle cx="80" cy="80" r="${TT_RING_RADIUS}" fill="none" stroke="currentColor" class="opacity-10" stroke-width="9"/>
                            <circle
                                id="tt-ring-progress"
                                cx="80" cy="80" r="${TT_RING_RADIUS}"
                                fill="none"
                                stroke="url(#ttRingGrad)"
                                stroke-width="9"
                                stroke-linecap="round"
                                stroke-dasharray="${TT_RING_CIRCUMFERENCE.toFixed(2)}"
                                stroke-dashoffset="${ringOffset}"
                                style="transition: stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1);"
                            />
                        </svg>
                        <div class="absolute inset-0 flex flex-col items-center justify-center z-20 px-3">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1.5 border" style="background:${activeCatMeta.bg}; border-color:${activeCatMeta.border}; color:${activeCatMeta.color};">
                                ${activeCatMeta.emoji} ${escapeHtml(ttCategory)}
                            </span>
                            <p id="tt-clock-display" class="font-mono text-3xl sm:text-[32px] font-extrabold tracking-tight leading-none tabular-nums">${fmtHHMMSS(ttElapsedSec)}</p>
                            <p id="tt-clock-sub" class="text-[10.5px] muted-text mt-1.5 font-medium">
                                ${ttRunning ? "Ticking live..." : (ttElapsedSec > 0 ? "Paused • Ready to save" : "Tap Start to focus")}
                            </p>
                        </div>
                    </div>

                    <!-- Primary Stopwatch Controls -->
                    <div class="flex items-center gap-2 w-full mt-3">
                        <button type="button" id="tt-start-btn" class="btn-primary flex-1 py-2.5 px-4 rounded-full text-sm font-bold flex items-center justify-center gap-1.5">
                            ${ttRunning ? "⏸ Pause" : (ttElapsedSec > 0 ? "▶ Resume" : "▶ Start Timer")}
                        </button>
                        <button type="button" id="tt-stop-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-extrabold border-emerald-400/40 text-emerald-600 dark:text-emerald-300 disabled:opacity-40" ${ttElapsedSec > 0 ? "" : "disabled"}>
                            ✓ Save
                        </button>
                        <button type="button" id="tt-reset-btn" class="icon-btn w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold disabled:opacity-35" title="Reset stopwatch" ${ttElapsedSec > 0 || ttRunning ? "" : "disabled"}>
                            ↺
                        </button>
                    </div>
                </div>

                <!-- Session Name & Interactive Category Chips -->
                <div class="relative z-10 space-y-3">
                    <div>
                        <label for="tt-label-input" class="block text-[11px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Session Activity</label>
                        <input
                            id="tt-label-input"
                            value="${escapeHtml(ttLabelInput)}"
                            class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-medium"
                            placeholder="What are you working on? (e.g., Design Sprint, Math Study)"
                        >
                    </div>

                    <div>
                        <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Category</p>
                        <div class="flex flex-wrap gap-1.5">
                            ${TIME_CATEGORIES.map((c) => {
                                const m = getTimeCatMeta(c);
                                const active = ttCategory === c;
                                return `
                                    <button
                                        type="button"
                                        data-tt-cat="${escapeHtml(c)}"
                                        class="tt-cat-chip px-2.5 py-1.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer"
                                        style="${active
                                            ? `background:${m.color}; border-color:rgba(255,255,255,0.65); color:#ffffff; box-shadow:0 4px 12px ${m.border};`
                                            : `background:${m.bg}; border-color:${m.border};`}"
                                    >
                                        <span>${m.emoji}</span>
                                        <span>${escapeHtml(c)}</span>
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    </div>
                </div>

                <!-- Add Manual Entry Panel (With Date Picker, Quick Dates & Duration Chips) -->
                <form id="tt-manual-form" class="relative z-10 subtle-card rounded-2xl p-4 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5">
                            <span class="text-sm">📝</span>
                            <h3 class="font-display font-bold text-xs uppercase tracking-wider">Add Manual Session</h3>
                        </div>
                        <div class="flex items-center gap-1">
                            <button type="button" data-tt-quick-date="${todayISO}" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${activeManualDate === todayISO ? "btn-primary" : "btn-secondary"}">Today</button>
                            <button type="button" data-tt-quick-date="${yesterdayISO}" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${activeManualDate === yesterdayISO ? "btn-primary" : "btn-secondary"}">Yesterday</button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label for="tt-manual-date" class="block text-[10.5px] font-bold muted-text mb-1">Session Date</label>
                            <input
                                type="date"
                                id="tt-manual-date"
                                name="date"
                                value="${escapeHtml(activeManualDate)}"
                                required
                                class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                            >
                        </div>
                        <div>
                            <label for="tt-manual-mins" class="block text-[10.5px] font-bold muted-text mb-1">Duration (Minutes)</label>
                            <input
                                type="number"
                                id="tt-manual-mins"
                                name="mins"
                                min="1"
                                max="1440"
                                value="${escapeHtml(String(ttManualMins || ""))}"
                                required
                                class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                                placeholder="e.g., 45"
                            >
                        </div>
                    </div>

                    <!-- Quick Duration Presets -->
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10px] font-bold muted-text mr-0.5">Quick:</span>
                        ${[15, 30, 45, 60, 90, 120].map((m) => `
                            <button type="button" data-tt-quick-mins="${m}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold btn-secondary">
                                ${fmtDurationHuman(m)}
                            </button>
                        `).join("")}
                    </div>

                    <div class="flex gap-2 pt-0.5">
                        <input
                            type="text"
                            id="tt-manual-notes"
                            name="notes"
                            value="${escapeHtml(ttManualNotes)}"
                            class="app-input flex-1 px-3 py-2 rounded-full text-xs"
                            placeholder="Optional note (e.g., finished chapter 3)"
                        >
                        <button type="submit" class="btn-primary px-4 py-2 rounded-full text-xs font-bold flex-shrink-0">
                            + Add Manual
                        </button>
                    </div>
                </form>
            </section>

            <!-- RIGHT COLUMN: EXECUTIVE INSIGHTS, CATEGORY BAR & GROUPED SESSION LOGS -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-5">

                <!-- 3 KPI Metric Cards -->
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="subtle-card p-3.5 space-y-1">
                        <div class="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider muted-text">
                            <span>Today</span>
                            <span>☀️</span>
                        </div>
                        <p class="font-display text-2xl font-extrabold tracking-tight">${fmtDurationHuman(todayMins)}</p>
                        <p class="text-[11px] muted-text">${todayLogs.length} session${todayLogs.length === 1 ? "" : "s"} logged</p>
                    </div>

                    <div class="subtle-card p-3.5 space-y-1">
                        <div class="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider muted-text">
                            <span>Last 7 Days</span>
                            <span>📅</span>
                        </div>
                        <p class="font-display text-2xl font-extrabold tracking-tight">${(weekMins / 60).toFixed(1)} <span class="text-xs font-bold muted-text">hrs</span></p>
                        <p class="text-[11px] muted-text">${weekLogs.length} session${weekLogs.length === 1 ? "" : "s"} this week</p>
                    </div>

                    <div class="subtle-card p-3.5 space-y-1">
                        <div class="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider muted-text">
                            <span>All-Time &amp; Streak</span>
                            <span>🔥</span>
                        </div>
                        <p class="font-display text-2xl font-extrabold tracking-tight">${(totalMins / 60).toFixed(1)} <span class="text-xs font-bold muted-text">hrs</span></p>
                        <p class="text-[11px] muted-text">${streakDays > 0 ? `${streakDays}-day active streak` : `${allLogs.length} total sessions`}</p>
                    </div>
                </div>

                <!-- Visual Category Distribution Bar -->
                ${catBreakdown.length > 0 ? `
                    <div class="subtle-card p-4 space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Time Distribution</span>
                            <span class="text-xs font-bold muted-text">${fmtDurationHuman(breakdownTotal)} shown</span>
                        </div>
                        <div class="w-full h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden flex gap-0.5 p-0.5">
                            ${catBreakdown.map((item) => `
                                <div
                                    class="h-full rounded-full transition-all"
                                    style="width:${Math.max(4, item.pct)}%; background:${item.meta.color};"
                                    title="${escapeHtml(item.cat)}: ${fmtDurationHuman(item.mins)} (${item.pct}%)"
                                ></div>
                            `).join("")}
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                            ${catBreakdown.slice(0, 5).map((item) => `
                                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border" style="background:${item.meta.bg}; border-color:${item.meta.border};">
                                    <span>${item.meta.emoji}</span>
                                    <span>${escapeHtml(item.cat)}</span>
                                    <span class="opacity-80">${fmtDurationHuman(item.mins)} (${item.pct}%)</span>
                                </span>
                            `).join("")}
                        </div>
                    </div>
                ` : ""}

                <!-- Filter & Search Controls -->
                <div class="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t app-border">
                    <div class="flex items-center gap-1 p-1 rounded-full subtle-card">
                        ${[
                            { id: "all", label: "All" },
                            { id: "today", label: "Today" },
                            { id: "week", label: "7 Days" }
                        ].map((tab) => `
                            <button
                                type="button"
                                data-tt-range="${tab.id}"
                                class="px-3 py-1 rounded-full text-[11px] font-bold transition-all ${ttFilterRange === tab.id ? "btn-primary" : "muted-text hover:text-current"}"
                            >${tab.label}</button>
                        `).join("")}
                    </div>

                    <div class="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
                        <select id="tt-filter-cat" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                            <option value="all" ${ttFilterCat === "all" ? "selected" : ""}>All Categories</option>
                            ${TIME_CATEGORIES.map((c) => {
                                const m = getTimeCatMeta(c);
                                return `<option value="${escapeHtml(c)}" ${ttFilterCat === c ? "selected" : ""}>${m.emoji} ${escapeHtml(c)}</option>`;
                            }).join("")}
                        </select>
                        <input
                            type="search"
                            id="tt-history-search"
                            value="${escapeHtml(ttHistorySearch)}"
                            class="app-input px-3.5 py-1.5 rounded-full text-xs w-full sm:w-40"
                            placeholder="Search logs..."
                        >
                    </div>
                </div>

                <!-- Date-Grouped Session List -->
                <div class="space-y-4 max-h-[500px] overflow-y-auto custom-scroll pr-1">
                    ${groupedByDate.length === 0 ? `
                        <div class="subtle-card p-10 text-center space-y-2">
                            <div class="flex justify-center">${renderKawaiiClockBuddy(false)}</div>
                            <p class="font-display font-bold text-sm">${allLogs.length === 0 ? "No time sessions logged yet" : "No sessions match this filter"}</p>
                            <p class="text-xs muted-text">${allLogs.length === 0 ? "Start the live stopwatch or pick a date in Add Manual to log your first session." : "Try switching to All dates or clearing your search filter."}</p>
                        </div>
                    ` : groupedByDate.map((grp) => `
                        <div class="space-y-2">
                            <div class="flex items-center justify-between px-1">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(formatDateGroupHeading(grp.dateISO))}</span>
                                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">${fmtDurationHuman(grp.totalMins)}</span>
                            </div>

                            <div class="space-y-2">
                                ${grp.items.map((l) => {
                                    const person = getProfileById(l.profileId);
                                    const meta = getTimeCatMeta(l.category || "Work");
                                    return `
                                        <div class="tt-session-row subtle-card px-3.5 py-3 flex items-center justify-between gap-3">
                                            <div class="flex items-center gap-3 min-w-0 flex-1">
                                                <span class="w-9 h-9 rounded-2xl flex items-center justify-center text-base flex-shrink-0 border" style="background:${meta.bg}; border-color:${meta.border};">
                                                    ${meta.emoji}
                                                </span>
                                                <div class="min-w-0 flex-1">
                                                    <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                                    <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                                        <span class="font-semibold" style="color:${meta.color};">${escapeHtml(l.category || "Work")}</span>
                                                        <span>•</span>
                                                        <span>${escapeHtml(formatDateShort(l.dueDate || todayISO))}</span>
                                                        ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                                    </div>
                                                    ${l.notes ? `<p class="text-[11px] secondary-text mt-1 truncate">${escapeHtml(l.notes)}</p>` : ""}
                                                </div>
                                            </div>

                                            <div class="flex items-center gap-1.5 flex-shrink-0">
                                                <span class="font-display font-extrabold text-xs px-2.5 py-1 rounded-full border mr-0.5 tabular-nums" style="background:${meta.bg}; border-color:${meta.border};">
                                                    ${fmtDurationHuman(l.durationMins)}
                                                </span>
                                                <button
                                                    type="button"
                                                    class="tt-resume-log-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center text-[11px]"
                                                    data-ex-id="${escapeHtml(l.id)}"
                                                    title="Continue this activity in live timer"
                                                >▶</button>
                                                <button
                                                    type="button"
                                                    class="extra-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center"
                                                    data-ex-id="${escapeHtml(l.id)}"
                                                    title="Edit session"
                                                >
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                ${canDeleteExtra(l) ? `
                                                    <button
                                                        type="button"
                                                        class="extra-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center"
                                                        data-ex-id="${escapeHtml(l.id)}"
                                                        title="Delete session"
                                                    >
                                                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                    </button>
                                                ` : ""}
                                            </div>
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

function renderAutomationsModule(mod) {
    const canManage = canEditModule("rules");

    return `
        <div class="space-y-6">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderModuleIcon(mod, "sm")}
                        <div>
                            <h2 class="font-display font-bold text-lg">Your Custom IF → THEN Rules (${state.rules.length})</h2>
                            <p class="text-xs muted-text">Create predictable, zero-AI automations that connect tasks, chores, expenses, groceries, and your Life Timeline.</p>
                        </div>
                    </div>
                    ${canManage ? `<button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Create Custom Rule</button>` : ""}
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
                                        <div class="min-w-0">
                                            <span class="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${isOn ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "subtle-card"}">${isOn ? "Active" : "Paused"}</span>
                                            <h3 class="font-display font-bold text-base mt-1.5 break-words">${escapeHtml(r.name)}</h3>
                                        </div>
                                        ${canManage ? `
                                            <div class="flex items-center gap-1.5 flex-shrink-0">
                                                <input type="checkbox" class="app-checkbox rule-toggle-cb" data-rule-id="${escapeHtml(r.id)}" ${isOn ? "checked" : ""} title="Enable / Disable Rule">
                                                <button type="button" class="rule-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-rule-id="${escapeHtml(r.id)}" title="Edit rule">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                <button type="button" class="rule-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-rule-id="${escapeHtml(r.id)}" title="Delete rule">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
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

            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("family", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Built-In Smart Rules (Always Active • 100% Non-AI)</h2>
                        <p class="text-xs muted-text">These deterministic programming rules run automatically across NestKnot.</p>
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${BUILTIN_RULES_INFO.map((br) => `
                        <div class="subtle-card p-3.5 space-y-1">
                            <p class="font-bold text-sm flex items-center gap-1.5">
                                ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                                <span>${escapeHtml(br.name)}</span>
                            </p>
                            <p class="text-xs muted-text">${escapeHtml(br.trigger)}</p>
                            <p class="text-xs secondary-text font-medium">${escapeHtml(br.action)}</p>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

function renderStructuredCardsModule(mod) {
    const items = getItemsForModule(mod.id).sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    let kpiHtml = "";
    if (mod.id === "volunteer") {
        const hrs = items.reduce((s, i) => s + (Number(i.hours) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Total Hours: ${hrs.toFixed(1)} hrs</span>`;
    } else if (mod.id === "gift") {
        const budget = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Total Gift Budget: ${formatCurrency(budget)}</span>`;
    } else if (mod.id === "bucket_list") {
        const done = items.filter((i) => i.completed).length;
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Achieved: ${done} / ${items.length}</span>`;
    } else if (mod.id === "vehicle") {
        const cost = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        const dueSoon = items.filter((i) => !i.completed && i.dueDate && getDaysFromToday(i.dueDate) !== null && getDaysFromToday(i.dueDate) <= 14).length;
        kpiHtml = `
            <span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Logged Service Costs: ${formatCurrency(cost)}</span>
            ${dueSoon > 0 ? `<span class="med-status-badge med-badge-warn">${dueSoon} due soon / overdue</span>` : ""}
        `;
    }

    return `
        <div class="surface-card rounded-3xl p-5 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                    ${renderModuleIcon(mod, "sm")}
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="font-display font-bold text-lg">${escapeHtml(mod.label)}</h2>
                            ${kpiHtml}
                        </div>
                        <p class="text-xs muted-text mt-0.5">${escapeHtml(mod.desc)}</p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <input id="more-search-input" type="search" value="${escapeHtml(moduleSearchTerm)}" class="app-input px-3.5 py-1.5 rounded-full text-xs" placeholder="Search ${escapeHtml(mod.label.toLowerCase())}...">
                    <button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add New</button>
                </div>
            </div>

            ${items.length === 0 ? `
                <div class="subtle-card p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderModuleIcon(mod, "lg")}</div>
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

function renderVehicleDuePill(item) {
    if (item.completed) {
        return `<span class="med-status-badge med-badge-healthy">✓ Completed</span>`;
    }
    if (!item.dueDate) return "";
    const days = getDaysFromToday(item.dueDate);
    if (days === null) return "";
    if (days < 0) return `<span class="med-status-badge med-badge-alert">Overdue ${Math.abs(days)}d</span>`;
    if (days === 0) return `<span class="med-status-badge med-badge-warn">Due Today</span>`;
    if (days <= 14) return `<span class="med-status-badge med-badge-warn">Due in ${days}d</span>`;
    return `<span class="med-status-badge med-badge-healthy">In ${days}d</span>`;
}

function renderExtraCard(modId, item) {
    const person = getProfileById(item.profileId);
    const daysLeft = getDaysFromToday(item.dueDate);
    const hasCheck = ["bucket_list", "gift", "event", "vehicle", "travel"].includes(modId);

    return `
        <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-60" : ""}">
            <div class="space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2 min-w-0 flex-1">
                        ${hasCheck ? `<input type="checkbox" class="app-checkbox mt-0.5 extra-toggle-cb flex-shrink-0" data-ex-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>` : ""}
                        <div class="min-w-0">
                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                            <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                                ${item.category ? `<span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full app-pill inline-block">${escapeHtml(item.category)}</span>` : ""}
                                ${modId === "vehicle" ? renderVehicleDuePill(item) : ""}
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" class="extra-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(item.id)}" title="Edit entry">
                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                        </button>
                        ${canDeleteExtra(item) ? `
                            <button type="button" class="extra-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(item.id)}" title="Delete entry">
                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                            </button>
                        ` : ""}
                    </div>
                </div>

                <div class="text-xs muted-text space-y-1 pt-1">
                    ${item.location ? `<p>Location: <span class="secondary-text font-medium">${escapeHtml(item.location)}</span></p>` : ""}
                    ${item.recipient ? `<p>For: <strong class="secondary-text">${escapeHtml(item.recipient)}</strong></p>` : ""}
                    ${item.vehicleName ? `<p>Vehicle: <strong class="secondary-text">${escapeHtml(item.vehicleName)}</strong>${item.mileage ? ` • ${escapeHtml(item.mileage)} mi` : ""}</p>` : ""}
                    ${item.phone ? `<p>Phone: <a href="tel:${escapeHtml(item.phone)}" class="hover:underline font-semibold">${escapeHtml(item.phone)}</a></p>` : ""}
                    ${item.email ? `<p>Email: <a href="mailto:${escapeHtml(item.email)}" class="hover:underline font-semibold">${escapeHtml(item.email)}</a></p>` : ""}

                    ${modId === "vehicle" && (item.startDate || item.dueDate) ? `
                        <div class="rounded-2xl px-3 py-2 bg-white/35 dark:bg-white/5 border app-border text-[11px] space-y-1 my-1">
                            ${item.startDate ? `
                                <p class="flex justify-between gap-2">
                                    <span class="muted-text font-semibold">Start Date:</span>
                                    <span class="font-bold secondary-text">${escapeHtml(formatDateShort(item.startDate))}</span>
                                </p>
                            ` : ""}
                            ${item.dueDate ? `
                                <p class="flex justify-between gap-2">
                                    <span class="muted-text font-semibold">Due Date:</span>
                                    <span class="font-extrabold ${!item.completed && daysLeft !== null && daysLeft < 0 ? "text-rose-500" : !item.completed && daysLeft !== null && daysLeft <= 14 ? "text-amber-600 dark:text-amber-400" : "secondary-text"}">
                                        ${escapeHtml(formatDateShort(item.dueDate))}
                                    </span>
                                </p>
                            ` : ""}
                        </div>
                    ` : item.dueDate ? `
                        <p class="${!item.completed && daysLeft !== null && daysLeft <= 7 ? "text-amber-600 dark:text-amber-400 font-bold" : ""}">
                            Date: ${escapeHtml(formatDateShort(item.dueDate))}${item.endDate ? ` → ${escapeHtml(formatDateShort(item.endDate))}` : ""}
                        </p>
                    ` : ""}

                    ${item.price ? `<p class="font-semibold text-teal-600 dark:text-teal-400">Budget / Cost: ${formatCurrency(item.price)}</p>` : ""}
                    ${item.hours ? `<p class="font-semibold text-indigo-500">${escapeHtml(item.hours)} volunteer hr(s)</p>` : ""}
                    ${person ? `<div class="pt-0.5">${renderMiniPerson(person)}</div>` : ""}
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
// MODALS: CUSTOMIZE MODULES, ADD/EDIT EXTRA ENTRY, CREATE/EDIT AUTOMATION RULE
// ============================================================================

function openCustomizeExtrasModal(container, navigate) {
    const hiddenSet = new Set(state.userPrefs.hiddenExtraModules || []);

    openModal("Choose Optional Life Modules", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Enable only the modules you want to use. Hidden modules keep their saved data safe.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto custom-scroll pr-1">
                ${EXTRA_MODULES.map((m) => `
                    <label class="subtle-card px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs font-semibold">
                        <span class="flex items-center gap-2 truncate">
                            ${renderModuleIcon(m, "xs")}
                            <span class="truncate">${escapeHtml(m.label)}</span>
                        </span>
                        <input type="checkbox" class="app-checkbox extra-vis-cb" data-ex-mod="${m.id}" ${!hiddenSet.has(m.id) ? "checked" : ""}>
                    </label>
                `).join("")}
            </div>
            <button type="button" id="save-extra-mods-btn" class="btn-primary w-full py-2.5 rounded-full text-sm">Save Module Preferences</button>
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

function openRuleModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || {
        name: "",
        trigger: CUSTOM_RULE_TRIGGERS[0]?.id || "task_completed",
        conditionType: "always",
        conditionValue: "",
        action: CUSTOM_RULE_ACTIONS[0]?.id || "notify",
        actionValue: ""
    };

    openModal(isEdit ? "Edit Automation Rule" : "Create Rule-Based Automation (No AI)", `
        <form id="custom-rule-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Rule Name *</label>
                <input name="name" required value="${escapeHtml(r.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Log big expenses to Inbox / Celebrate completed chores">
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">WHEN (Trigger Event)</label>
                <select name="trigger" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${CUSTOM_RULE_TRIGGERS.map((t) => `<option value="${t.id}" ${r.trigger === t.id ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
                </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">IF Condition</label>
                    <select name="conditionType" id="rule-cond-type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="always" ${(r.conditionType || "always") === "always" ? "selected" : ""}>Always run</option>
                        <option value="category_equals" ${r.conditionType === "category_equals" ? "selected" : ""}>Category equals...</option>
                        <option value="amount_gt" ${r.conditionType === "amount_gt" ? "selected" : ""}>Amount is greater than ($)...</option>
                        <option value="title_contains" ${r.conditionType === "title_contains" ? "selected" : ""}>Title contains text...</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Condition Value</label>
                    <input name="conditionValue" value="${escapeHtml(r.conditionValue || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 200 or Cleaning">
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">THEN (Action)</label>
                <select name="action" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${CUSTOM_RULE_ACTIONS.map((a) => `<option value="${a.id}" ${r.action === a.id ? "selected" : ""}>${escapeHtml(a.label)}</option>`).join("")}
                </select>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Custom Message / Item Text (Optional — use {title} or {amount})</label>
                <input name="actionValue" value="${escapeHtml(r.actionValue || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., Review high expense: {title} ({amount})">
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="rule-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Automation Rule"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#rule-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#custom-rule-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    name: fd.get("name").trim(),
                    trigger: fd.get("trigger"),
                    conditionType: fd.get("conditionType") || "always",
                    conditionValue: (fd.get("conditionValue") || "").trim(),
                    action: fd.get("action"),
                    actionValue: (fd.get("actionValue") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "rules", r.id), payload);
                    showToast("Automation rule updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "rules"), {
                        ...payload,
                        enabled: true,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Custom automation rule activated!", "success");
                }
                closeModal();
            });
        }
    });
}

function openExtraEntryModal(mod, existing = null) {
    const isEdit = Boolean(existing);
    const today = getTodayISO();
    const ex = existing || {
        title: "",
        category: "",
        location: "",
        recipient: "",
        vehicleName: "",
        mileage: "",
        phone: "",
        email: "",
        startDate: today,
        dueDate: mod.id === "vehicle" ? "" : today,
        endDate: "",
        price: "",
        hours: "",
        durationMins: 30,
        quantity: 1,
        purchasedCount: 0,
        progress: 0,
        productIcon: "pantry",
        link: "",
        notes: "",
        profileId: state.activeProfileId || "all"
    };

    let fieldsHtml = "";

    if (mod.id === "wishlist") {
        const initIcon = ex.productIcon || guessProductIcon(ex.title, ex.category);
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Item Name (e.g., Noise-Canceling Headphones, Stroller)">
            <div class="grid grid-cols-3 gap-2">
                <input name="category" value="${escapeHtml(ex.category || "General")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Price ($)">
                <input type="number" min="1" name="quantity" value="${escapeHtml(String(ex.quantity || 1))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Qty">
            </div>
            <input type="url" name="link" value="${escapeHtml(ex.link || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Store Link (https://...)">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Kawaii Product Icon</label>
                ${renderProductIconPicker(initIcon, { inputName: "productIcon" })}
            </div>
            <input name="notes" value="${escapeHtml(ex.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Size, color, or preference notes">
        `;
    } else if (mod.id === "time_tracker") {
        fieldsHtml = `
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Session Title *</label>
                <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Session Title">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Category</label>
                    <select name="category" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${TIME_CATEGORIES.map((c) => {
                            const m = getTimeCatMeta(c);
                            return `<option value="${c}" ${(ex.category || "Work") === c ? "selected" : ""}>${m.emoji} ${c}</option>`;
                        }).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Duration (Minutes)</label>
                    <input type="number" name="durationMins" min="1" max="1440" required value="${escapeHtml(String(ex.durationMins || 30))}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Minutes">
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Date</label>
                    <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Person</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
                </div>
            </div>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Notes (Optional)</label>
                <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="What did you accomplish?">${escapeHtml(ex.notes || "")}</textarea>
            </div>
        `;
    } else if (mod.id === "travel") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Trip Name (e.g., Summer Japan Trip, Weekend Beach Getaway)">
            <input name="location" required value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Destination City / Country">
            <div class="grid grid-cols-2 gap-2.5">
                <div><label class="block text-[11px] muted-text mb-1">Start Date</label><input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs"></div>
                <div><label class="block text-[11px] muted-text mb-1">Return Date</label><input type="date" name="endDate" value="${escapeHtml(ex.endDate || "")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs"></div>
            </div>
            <input type="number" step="1" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Estimated Budget ($)">
            <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Flights, hotel confirmations, packing reminders...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "event") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Event / Activity (e.g., Zoo Day, Birthday Party, Game Night)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="${escapeHtml(ex.category || "Family Activity")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Type (Party, Outing)">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Location / Venue">
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Guest list, tickets, or items to bring...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "gift") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Gift Idea (e.g., Espresso Machine, LEGO Set)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="recipient" required value="${escapeHtml(ex.recipient || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Recipient Name">
                <input name="category" value="${escapeHtml(ex.category || "Birthday")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Occasion (Birthday, Anniversary)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Budget / Price ($)">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="Occasion Date">
            </div>
            <input type="url" name="link" value="${escapeHtml(ex.link || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Store Link (optional)">
            <input name="notes" value="${escapeHtml(ex.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Gift wrap or delivery notes (optional)">
        `;
    } else if (mod.id === "vehicle") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Service (e.g., Oil Change, Brake Inspection, Tire Rotation, Registration)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="vehicleName" required value="${escapeHtml(ex.vehicleName || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Vehicle (e.g., 2024 Honda CR-V)">
                <input name="mileage" value="${escapeHtml(ex.mileage || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Mileage (e.g., 32,500)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Start Date (Service / Policy Start)</label>
                    <input type="date" name="startDate" value="${escapeHtml(ex.startDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Due Date (Next Service / Renewal)</label>
                    <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Cost ($)">
                <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Mechanic / Dealership">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Parts replaced, oil grade, warranty info...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "contact") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Contact Name (e.g., Dr. Sarah Chen, Mike's Plumbing)">
            <input name="category" value="${escapeHtml(ex.category || "Medical")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Role / Group (Doctor, School, Family, Emergency, Contractor)">
            <div class="grid grid-cols-2 gap-2.5">
                <input type="tel" name="phone" value="${escapeHtml(ex.phone || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Phone Number">
                <input type="email" name="email" value="${escapeHtml(ex.email || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Email Address">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Address / Office">
            <input name="notes" value="${escapeHtml(ex.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Notes / Hours">
        `;
    } else if (mod.id === "bucket_list") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Dream Experience (e.g., See the Northern Lights, Learn to Surf)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="${escapeHtml(ex.category || "Travel")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category (Travel, Adventure, Skill)">
                <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Where? (optional)">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Why it matters or steps to make it happen...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "project") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Project Title (e.g., Build Family Photo Album, Launch Website)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="${escapeHtml(ex.category || "Personal")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category (Creative, Tech, DIY)">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="Target Date">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            ${isEdit ? `
                <div>
                    <label class="block text-[11px] muted-text mb-1">Progress (%)</label>
                    <input type="number" name="progress" min="0" max="100" value="${Number(ex.progress) || 0}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            ` : ""}
            <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Key milestones, tools, or next actions...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "volunteer") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Organization / Activity (e.g., Local Food Bank, School PTA)">
            <div class="grid grid-cols-2 gap-2.5">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs">
                <input type="number" step="0.5" min="0.5" name="hours" required value="${escapeHtml(String(ex.hours || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Hours Logged (e.g., 3.5)">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Location">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Impact notes or supervisor contact...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    }

    openModal(isEdit ? `Edit ${mod.label} Entry` : `Add to ${mod.label}`, `
        <form id="extra-entry-form" class="space-y-3">
            ${fieldsHtml}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="extra-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Entry"}</button>
            </div>
        </form>
    `, {
        maxWidth: mod.id === "wishlist" ? "max-w-xl" : "max-w-lg",
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#extra-entry-form");
            if (form?.querySelector(".product-icon-picker-wrap")) {
                bindProductIconPicker(form, {
                    nameInputSelector: 'input[name="title"]',
                    categorySelectSelector: 'input[name="category"]'
                });
            }
            bodyEl.querySelector("#extra-modal-cancel")?.addEventListener("click", closeModal);
            form?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const title = (fd.get("title") || "").trim();
                const category = (fd.get("category") || "").trim();
                const qty = Math.max(1, parseInt(fd.get("quantity"), 10) || Number(ex.quantity) || 1);
                const prog = fd.has("progress")
                    ? Math.min(100, Math.max(0, Number(fd.get("progress")) || 0))
                    : (Number(ex.progress) || 0);

                const payload = {
                    moduleType: mod.id,
                    title,
                    category,
                    location: (fd.get("location") || "").trim(),
                    recipient: (fd.get("recipient") || "").trim(),
                    vehicleName: (fd.get("vehicleName") || "").trim(),
                    mileage: (fd.get("mileage") || "").trim(),
                    phone: (fd.get("phone") || "").trim(),
                    email: (fd.get("email") || "").trim(),
                    startDate: fd.get("startDate") || "",
                    dueDate: fd.get("dueDate") || "",
                    endDate: fd.get("endDate") || "",
                    price: parseFloat(fd.get("price")) || 0,
                    hours: parseFloat(fd.get("hours")) || 0,
                    durationMins: fd.has("durationMins") ? Math.max(1, parseInt(fd.get("durationMins"), 10) || 1) : (Number(ex.durationMins) || 0),
                    quantity: qty,
                    purchasedCount: Math.min(qty, Number(ex.purchasedCount) || 0),
                    progress: prog,
                    productIcon: mod.id === "wishlist"
                        ? String(fd.get("productIcon") || guessProductIcon(title, category))
                        : (ex.productIcon || ""),
                    link: (fd.get("link") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    profileId: fd.get("profileId") || ex.profileId || state.activeProfileId || "all",
                    updatedAt: serverTimestamp()
                };

                if (mod.id === "project") {
                    payload.completed = prog >= 100;
                } else if (mod.id === "wishlist") {
                    payload.completed = payload.purchasedCount >= qty;
                }

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "extras", ex.id), payload);
                    showToast(`Updated "${title}"!`, "success");
                } else {
                    await addDoc(householdCol(state.householdId, "extras"), {
                        ...payload,
                        completed: false,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Added to ${mod.label}!`, "success");
                }
                closeModal();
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
        if (activeMod.id === "automations") openRuleModal(null);
        else openExtraEntryModal(activeMod, null);
    };
    container.querySelector("#more-primary-add-btn")?.addEventListener("click", openPrimaryAction);
    container.querySelector("#more-inner-add-btn")?.addEventListener("click", openPrimaryAction);

    container.querySelectorAll("[data-extra-mod]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeExtraId = btn.dataset.extraMod;
            moduleSearchTerm = "";
            renderMoreModules(container, navigate);
        });
    });

    container.querySelector("#more-search-input")?.addEventListener("input", (e) => {
        moduleSearchTerm = e.target.value;
        renderMoreModules(container, navigate);
    });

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

    container.querySelectorAll(".extra-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            await updateDoc(householdDocRef(state.householdId, "extras", cb.dataset.exId), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    container.querySelectorAll(".extra-proj-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "extras", sl.dataset.exId), {
                progress: val,
                completed: val >= 100
            });
        });
    });

    container.querySelectorAll(".extra-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (!item) return;
            const modMeta = EXTRA_MODULES.find((m) => m.id === item.moduleType) || activeMod;
            openExtraEntryModal(modMeta, item);
        });
    });

    container.querySelectorAll(".extra-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            const ok = await confirmDeleteModal({
                title: "Delete entry?",
                itemName: item?.title || "Entry"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.exId));
            showToast("Removed entry.", "info");
        });
    });

    container.querySelectorAll(".rule-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            await updateDoc(householdDocRef(state.householdId, "rules", cb.dataset.ruleId), { enabled: cb.checked });
            showToast(cb.checked ? "Rule enabled." : "Rule paused.", "info");
        });
    });
    container.querySelectorAll(".rule-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const rule = state.rules.find((r) => r.id === btn.dataset.ruleId);
            if (rule) openRuleModal(rule);
        });
    });
    container.querySelectorAll(".rule-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const rule = state.rules.find((r) => r.id === btn.dataset.ruleId);
            const ok = await confirmDeleteModal({
                title: "Delete automation rule?",
                itemName: rule?.name || "Rule"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "rules", btn.dataset.ruleId));
            showToast("Rule deleted.", "info");
        });
    });

    // --- Live Time Tracker Studio Bindings ---
    const labelInp = container.querySelector("#tt-label-input");
    labelInp?.addEventListener("input", (e) => { ttLabelInput = e.target.value; });

    container.querySelectorAll("[data-tt-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ttCategory = btn.dataset.ttCat || "Work";
            renderMoreModules(container, navigate);
        });
    });

    const manualDateInp = container.querySelector("#tt-manual-date");
    const manualMinsInp = container.querySelector("#tt-manual-mins");
    const manualNotesInp = container.querySelector("#tt-manual-notes");

    manualDateInp?.addEventListener("change", (e) => {
        ttManualDate = e.target.value || getTodayISO();
        renderMoreModules(container, navigate);
    });
    manualMinsInp?.addEventListener("input", (e) => {
        ttManualMins = e.target.value;
    });
    manualNotesInp?.addEventListener("input", (e) => {
        ttManualNotes = e.target.value;
    });

    container.querySelectorAll("[data-tt-quick-date]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ttManualDate = btn.dataset.ttQuickDate || getTodayISO();
            renderMoreModules(container, navigate);
        });
    });

    container.querySelectorAll("[data-tt-quick-mins]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const picked = btn.dataset.ttQuickMins || "";
            ttManualMins = picked;
            if (manualMinsInp) {
                manualMinsInp.value = picked;
                manualMinsInp.focus();
            }
        });
    });

    container.querySelectorAll("[data-tt-range]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ttFilterRange = btn.dataset.ttRange || "all";
            renderMoreModules(container, navigate);
        });
    });

    container.querySelector("#tt-filter-cat")?.addEventListener("change", (e) => {
        ttFilterCat = e.target.value || "all";
        renderMoreModules(container, navigate);
    });

    container.querySelector("#tt-history-search")?.addEventListener("input", (e) => {
        ttHistorySearch = e.target.value;
        const pos = e.target.selectionStart;
        renderMoreModules(container, navigate);
        const nextInp = container.querySelector("#tt-history-search");
        if (nextInp) {
            nextInp.focus();
            if (typeof pos === "number") nextInp.setSelectionRange(pos, pos);
        }
    });

    const saveTimeSession = async (mins, { dateISO = getTodayISO(), notes = "", anchorEl = null } = {}) => {
        if (!mins || mins <= 0 || !state.householdId) return;
        const title = (ttLabelInput || "").trim() || `${ttCategory} Session`;
        const cleanDate = dateISO || getTodayISO();

        await addDoc(householdCol(state.householdId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: ttCategory,
            durationMins: mins,
            dueDate: cleanDate,
            notes: (notes || "").trim(),
            profileId: state.activeProfileId || "all",
            isPrivate: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });

        if (anchorEl) {
            const rect = anchorEl.getBoundingClientRect();
            if (rect.width > 0) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        }

        showToast(`Logged ${fmtDurationHuman(mins)} for "${title}" (${formatDateShort(cleanDate)})!`, "success");
    };

    const startStopwatchLoop = () => {
        if (ttInterval) clearInterval(ttInterval);
        ttRunning = true;
        ttInterval = setInterval(() => {
            ttElapsedSec++;
            syncLiveStopwatchDom();
        }, 1000);
    };

    container.querySelector("#tt-start-btn")?.addEventListener("click", () => {
        if (ttRunning) {
            clearInterval(ttInterval);
            ttInterval = null;
            ttRunning = false;
        } else {
            startStopwatchLoop();
        }
        renderMoreModules(container, navigate);
    });

    container.querySelector("#tt-stop-btn")?.addEventListener("click", async (e) => {
        if (ttElapsedSec <= 0) return;
        const btnEl = e.currentTarget;
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
        const mins = Math.max(1, Math.round(ttElapsedSec / 60));
        ttElapsedSec = 0;
        await saveTimeSession(mins, { dateISO: getTodayISO(), anchorEl: btnEl });
        ttLabelInput = "";
        renderMoreModules(container, navigate);
    });

    container.querySelector("#tt-reset-btn")?.addEventListener("click", () => {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
        ttElapsedSec = 0;
        renderMoreModules(container, navigate);
        showToast("Stopwatch reset.", "info");
    });

    container.querySelector("#tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const mins = parseInt(fd.get("mins"), 10);
        const chosenDate = String(fd.get("date") || "").trim() || getTodayISO();
        const notes = String(fd.get("notes") || "").trim();
        if (!mins || mins <= 0) return;

        const submitBtn = e.target.querySelector('button[type="submit"]');
        await saveTimeSession(mins, { dateISO: chosenDate, notes, anchorEl: submitBtn });
        ttManualMins = "";
        ttManualNotes = "";
        ttManualDate = chosenDate;
        renderMoreModules(container, navigate);
    });

    container.querySelectorAll(".tt-resume-log-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (!item) return;
            ttLabelInput = item.title || "";
            if (TIME_CATEGORIES.includes(item.category)) {
                ttCategory = item.category;
            }
            if (!ttRunning) {
                startStopwatchLoop();
            }
            renderMoreModules(container, navigate);
            showToast(`Timer running for "${item.title}"!`, "info");
        });
    });
}
