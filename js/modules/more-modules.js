// ============================================================================
// NestKnot — More Life Modules & Rule-Based Automations
// Exports: renderMoreModules, cleanupMoreTimers
// Kawaii Icons • Chibi Avatars • Clickable Map Locations • Exact Deep-Links
// Vehicle Start/Due Dates • Monograph-Style Time Tracker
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
    consumePendingDeepLink,
    highlightTargetElement,
    renderLocationLinkHtml,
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
    { id: "time_tracker", label: "Time Tracker",          kwIcon: "clock",     desc: "Monograph-style weekly timesheet, exact start/end time logging & live stopwatch." },
    { id: "volunteer",    label: "Volunteer & Community", kwIcon: "family",    desc: "Community service events, organizations & total hours." },
    { id: "automations",  label: "Rule Automations",      kwIcon: "sparkles",  desc: "Deterministic IF → THEN rules that keep life organized without AI." }
];

const TIME_CATEGORIES = ["Work", "Study", "Personal Project", "Household", "Caregiving", "Hobby", "Fitness", "Volunteer"];

const TIME_CATEGORY_META = {
    "Work":             { emoji: "💼", color: "#6366f1", bg: "rgba(99, 102, 241, 0.14)", border: "rgba(99, 102, 241, 0.38)" },
    "Study":            { emoji: "📚", color: "#0ea5e9", bg: "rgba(14, 165, 233, 0.14)", border: "rgba(14, 165, 233, 0.38)" },
    "Personal Project": { emoji: "🚀", color: "#a855f7", bg: "rgba(168, 85, 247, 0.14)", border: "rgba(168, 85, 247, 0.38)" },
    "Household":        { emoji: "🏡", color: "#f97316", bg: "rgba(249, 115, 22, 0.14)", border: "rgba(249, 115, 22, 0.38)" },
    "Caregiving":       { emoji: "💛", color: "#ec4899", bg: "rgba(236, 72, 153, 0.14)", border: "rgba(236, 72, 153, 0.38)" },
    "Hobby":            { emoji: "🎨", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)", border: "rgba(245, 158, 11, 0.38)" },
    "Fitness":          { emoji: "🏃", color: "#10b981", bg: "rgba(16, 185, 129, 0.14)", border: "rgba(16, 185, 129, 0.38)" },
    "Volunteer":        { emoji: "🤝", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.14)", border: "rgba(20, 184, 166, 0.38)" }
};

const TT_RING_RADIUS = 54;
const TT_RING_CIRCUMFERENCE = 2 * Math.PI * TT_RING_RADIUS;

// --- Local Module UI State ---
let activeExtraId = "wishlist";
let moduleSearchTerm = "";

// --- Live Time Tracker & Monograph Timesheet State ---
let ttInterval = null;
let ttElapsedSec = 0;
let ttRunning = false;
let ttLiveStartTime = "";
let ttLabelInput = "";
let ttCategory = "Work";
let ttBillable = true;
let ttManualDate = "";
let ttManualStartTime = "";
let ttManualEndTime = "";
let ttManualNotes = "";
let ttWeekOffset = 0;       // 0 = current week, -1 = last week, +1 = next week
let ttSelectedDayISO = "";  // Optional single-day filter from weekly bar chart
let ttFilterRange = "week"; // 'week' | 'today' | 'all'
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

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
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

function fmtDecimalHours(mins) {
    const h = (Math.max(0, Number(mins) || 0)) / 60;
    return `${h.toFixed(2)}h`;
}

function pad2(n) {
    return String(n).padStart(2, "0");
}

function dateObjToISO(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function isoToLocalDate(iso) {
    const parts = String(iso || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getOffsetDateISO(daysAgo = 0) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return dateObjToISO(d);
}

function getNowHHMM() {
    const now = new Date();
    return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function parseTimeToMins(hhmm) {
    if (!hhmm || typeof hhmm !== "string" || !hhmm.includes(":")) return null;
    const [hStr, mStr] = hhmm.split(":");
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
}

function minsToHHMM(totalMins) {
    const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${pad2(h)}:${pad2(m)}`;
}

function formatTime12h(hhmm) {
    const total = parseTimeToMins(hhmm);
    if (total === null) return "";
    const h24 = Math.floor(total / 60);
    const m = total % 60;
    const suffix = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${pad2(m)} ${suffix}`;
}

function calcTimeRangeDuration(startHHMM, endHHMM) {
    const s = parseTimeToMins(startHHMM);
    const e = parseTimeToMins(endHHMM);
    if (s === null || e === null) return { mins: 0, overnight: false, valid: false };
    if (e === s) return { mins: 0, overnight: false, valid: false };
    if (e > s) return { mins: e - s, overnight: false, valid: true };
    return { mins: (1440 - s) + e, overnight: true, valid: true };
}

function ensureDefaultManualTimes() {
    if (!ttManualStartTime || !ttManualEndTime) {
        const now = new Date();
        const roundedNowMins = Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
        const endMins = roundedNowMins >= 60 ? roundedNowMins : 600;
        const startMins = Math.max(0, endMins - 60);
        ttManualStartTime = minsToHHMM(startMins);
        ttManualEndTime = minsToHHMM(endMins);
    }
}

function getWeekDaysForOffset(weekOffset = 0) {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMonday + (weekOffset * 7));
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return labels.map((shortLabel, idx) => {
        const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
        return {
            shortLabel,
            dayNum: d.getDate(),
            iso: dateObjToISO(d),
            isToday: dateObjToISO(d) === getTodayISO()
        };
    });
}

function formatWeekSpanLabel(weekDays) {
    if (!weekDays || weekDays.length < 7) return "";
    const first = isoToLocalDate(weekDays[0].iso);
    const last = isoToLocalDate(weekDays[6].iso);
    const opts = { month: "short", day: "numeric" };
    return `${first.toLocaleDateString(undefined, opts)} – ${last.toLocaleDateString(undefined, opts)}`;
}

function getTimeCatMeta(cat) {
    return TIME_CATEGORY_META[cat] || {
        emoji: "⏱️",
        color: "#8b5cf6",
        bg: "rgba(139, 92, 246, 0.14)",
        border: "rgba(139, 92, 246, 0.38)"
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
    const d = isoToLocalDate(iso);
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function syncLiveStopwatchDom() {
    const clk = document.getElementById("tt-clock-display");
    if (clk) clk.textContent = fmtHHMMSS(ttElapsedSec);

    const ring = document.getElementById("tt-ring-progress");
    if (ring) ring.style.strokeDashoffset = computeRingOffset(ttElapsedSec).toFixed(2);

    const sub = document.getElementById("tt-clock-sub");
    if (sub) {
        if (ttRunning) {
            const startedLabel = ttLiveStartTime ? `Started ${formatTime12h(ttLiveStartTime)}` : "Live session";
            sub.textContent = startedLabel;
        } else if (ttElapsedSec > 0) {
            sub.textContent = "Paused • Ready to save";
        } else {
            sub.textContent = "Press Start to track live";
        }
    }
}

function syncManualDurationPreview(container) {
    const previewEl = container.querySelector("#tt-calc-duration-badge");
    const submitBtn = container.querySelector("#tt-manual-submit-btn");
    const calc = calcTimeRangeDuration(ttManualStartTime, ttManualEndTime);

    if (previewEl) {
        if (calc.valid) {
            previewEl.innerHTML = `
                <span class="font-mono font-extrabold text-sm">${fmtDurationHuman(calc.mins)}</span>
                <span class="text-[11px] opacity-75 font-semibold">(${fmtDecimalHours(calc.mins)})</span>
                ${calc.overnight ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300">+1d</span>` : ""}
            `;
            previewEl.classList.remove("text-rose-500");
        } else {
            previewEl.innerHTML = `<span class="text-xs font-bold">End time must differ from start time</span>`;
            previewEl.classList.add("text-rose-500");
        }
    }
    if (submitBtn) {
        submitBtn.disabled = !calc.valid;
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

    // Handle exact deep-link jumps from Notifications & Universal Search
    const deepLink = consumePendingDeepLink("more");
    let forcedSubtab = "";
    if (deepLink) {
        const matchedMod = EXTRA_MODULES.find((m) => m.id === deepLink.subtab);
        if (matchedMod) {
            activeExtraId = matchedMod.id;
            forcedSubtab = matchedMod.id;
        }
        moduleSearchTerm = "";
        if (activeExtraId === "time_tracker") {
            ttSelectedDayISO = "";
            ttFilterRange = "all";
            ttFilterCat = "all";
            ttHistorySearch = "";
        }
    }

    const visibleModules = getVisibleExtraModules();
    if (!forcedSubtab && visibleModules.length > 0 && !visibleModules.some((m) => m.id === activeExtraId)) {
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
                ${visibleModules.length === 0 && !forcedSubtab ? `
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

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-extra-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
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
                            <article data-extra-card="${escapeHtml(w.id)}" class="subtle-card p-4 flex flex-col justify-between gap-3 ${done ? "opacity-60" : ""}">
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
// MONOGRAPH-INSPIRED TIME TRACKER & WEEKLY TIMESHEET STUDIO
// ============================================================================

function renderKawaiiClockBuddy(running) {
    return `
        <svg viewBox="0 0 64 64" class="w-10 h-10 overflow-visible flex-shrink-0 ${running ? "tt-buddy-ticking" : "tt-buddy-idle"}" aria-hidden="true">
            <defs>
                <linearGradient id="ttBuddyFace" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#c4b5fd"/>
                    <stop offset="52%" stop-color="#6366f1"/>
                    <stop offset="100%" stop-color="#0ea5e9"/>
                </linearGradient>
                <linearGradient id="ttBuddyBell" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fde047"/>
                    <stop offset="100%" stop-color="#fb923c"/>
                </linearGradient>
            </defs>
            <circle cx="15" cy="14" r="6.5" fill="url(#ttBuddyBell)" stroke="#ffffff" stroke-width="2"/>
            <circle cx="49" cy="14" r="6.5" fill="url(#ttBuddyBell)" stroke="#ffffff" stroke-width="2"/>
            <rect x="28" y="5.5" width="8" height="5.5" rx="2.75" fill="url(#ttBuddyBell)" stroke="#ffffff" stroke-width="1.5"/>
            <circle cx="32" cy="34" r="21.5" fill="url(#ttBuddyFace)" stroke="#ffffff" stroke-width="2.3"/>
            <circle cx="32" cy="34" r="16.5" fill="rgba(255,255,255,0.94)"/>
            ${running ? `
                <path d="M22.5 32 Q25 29 27.5 32" fill="none" stroke="#1e293b" stroke-width="2.3" stroke-linecap="round"/>
                <path d="M36.5 32 Q39 29 41.5 32" fill="none" stroke="#1e293b" stroke-width="2.3" stroke-linecap="round"/>
            ` : `
                <circle cx="25" cy="31.5" r="2.4" fill="#1e293b"/>
                <circle cx="39" cy="31.5" r="2.4" fill="#1e293b"/>
                <circle cx="25.8" cy="30.6" r="0.9" fill="#ffffff"/>
                <circle cx="39.8" cy="30.6" r="0.9" fill="#ffffff"/>
            `}
            <ellipse cx="21.5" cy="36" rx="2.7" ry="1.5" fill="#fb7185" opacity="0.58"/>
            <ellipse cx="42.5" cy="36" rx="2.7" ry="1.5" fill="#fb7185" opacity="0.58"/>
            <path d="M29 36.5 Q32 40 35 36.5" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
            <line x1="32" y1="22.5" x2="32" y2="26.5" stroke="#6366f1" stroke-width="2.1" stroke-linecap="round"/>
            <path d="M56 24 L57.5 20 L59 24 L63 25.5 L59 27 L57.5 31 L56 27 L52 25.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

function renderTimeTrackerModule(mod) {
    ensureDefaultManualTimes();

    const allLogs = filterByActiveProfile(state.extras)
        .filter((e) => e.moduleType === "time_tracker")
        .sort((a, b) =>
            (b.dueDate || "").localeCompare(a.dueDate || "") ||
            (b.startTime || "").localeCompare(a.startTime || "") ||
            (b.createdAtMs || 0) - (a.createdAtMs || 0)
        );

    const todayISO = getTodayISO();
    const yesterdayISO = getOffsetDateISO(1);
    const activeManualDate = ttManualDate || todayISO;
    const activeCatMeta = getTimeCatMeta(ttCategory);
    const calcManual = calcTimeRangeDuration(ttManualStartTime, ttManualEndTime);

    const weekDays = getWeekDaysForOffset(ttWeekOffset);
    const weekStartISO = weekDays[0].iso;
    const weekEndISO = weekDays[6].iso;
    const weekLogs = allLogs.filter((l) => {
        const d = l.dueDate || todayISO;
        return d >= weekStartISO && d <= weekEndISO;
    });

    const dayBuckets = weekDays.map((wd) => {
        const dayItems = weekLogs.filter((l) => (l.dueDate || todayISO) === wd.iso);
        const mins = dayItems.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
        const byCat = new Map();
        dayItems.forEach((l) => {
            const c = l.category || "Work";
            byCat.set(c, (byCat.get(c) || 0) + (Number(l.durationMins) || 0));
        });
        return {
            ...wd,
            mins,
            count: dayItems.length,
            segments: Array.from(byCat.entries()).map(([cat, m]) => ({ cat, mins: m, meta: getTimeCatMeta(cat) }))
        };
    });

    const maxDayMins = Math.max(120, ...dayBuckets.map((b) => b.mins));
    const weekTotalMins = weekLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBillableMins = weekLogs.filter((l) => l.billable !== false).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBillablePct = weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0;

    const todayMins = allLogs.filter((l) => (l.dueDate || todayISO) === todayISO).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const totalAllMins = allLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const streakDays = computeTimeStreak(allLogs);

    const q = ttHistorySearch.trim().toLowerCase();
    const visibleLogs = allLogs.filter((l) => {
        const d = l.dueDate || todayISO;
        if (ttSelectedDayISO) {
            if (d !== ttSelectedDayISO) return false;
        } else if (ttFilterRange === "today") {
            if (d !== todayISO) return false;
        } else if (ttFilterRange === "week") {
            if (d < weekStartISO || d > weekEndISO) return false;
        }
        if (ttFilterCat !== "all" && (l.category || "Work") !== ttFilterCat) return false;
        if (q) {
            const hay = `${l.title || ""} ${l.category || ""} ${l.notes || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const breakdownSource = visibleLogs.length > 0 ? visibleLogs : weekLogs;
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
    const statusPill = ttRunning
        ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 border border-emerald-400/40"><span class="w-2 h-2 rounded-full bg-emerald-400 tt-live-dot"></span>LIVE</span>`
        : ttElapsedSec > 0
            ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-amber-500/18 text-amber-700 dark:text-amber-300 border border-amber-400/40">PAUSED</span>`
            : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold app-pill">READY</span>`;

    return `
        <style>
            @keyframes ttBuddyTick {
                0%, 100% { transform: translateY(0) rotate(-3deg) scale(1); }
                50%      { transform: translateY(-2.5px) rotate(3deg) scale(1.04); }
            }
            @keyframes ttBuddyFloat {
                0%, 100% { transform: translateY(0px); }
                50%      { transform: translateY(-2px); }
            }
            @keyframes ttLivePulse {
                0%, 100% { transform: scale(1); opacity: 1; box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.7); }
                60%      { transform: scale(1.15); opacity: 0.85; box-shadow: 0 0 0 6px rgba(52, 211, 153, 0); }
            }
            .tt-buddy-ticking { animation: ttBuddyTick 1.3s ease-in-out infinite; }
            .tt-buddy-idle    { animation: ttBuddyFloat 3.6s ease-in-out infinite; }
            .tt-live-dot      { animation: ttLivePulse 1.5s ease-in-out infinite; }
            .tt-cat-chip {
                transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
            }
            .tt-cat-chip:hover  { transform: translateY(-1px) scale(1.02); }
            .tt-cat-chip:active { transform: scale(0.95); }
            .tt-day-col {
                transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
            }
            .tt-day-col:hover { transform: translateY(-2px); }
            .tt-ledger-row {
                transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, background-color 0.2s ease;
            }
            .tt-ledger-row:hover { transform: translateX(2px); }
        </style>

        <div class="space-y-5">

            <!-- TOP MONOGRAPH WEEKLY TIMESHEET BAR (MON–SUN CAPACITY & ALLOCATION) -->
            <section class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        ${renderKawaiiClockBuddy(ttRunning)}
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <h2 class="font-display font-extrabold text-lg sm:text-xl tracking-tight">Timesheet Studio</h2>
                                ${statusPill}
                                ${streakDays > 0 ? `<span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300 border border-orange-400/30">🔥 ${streakDays}d streak</span>` : ""}
                            </div>
                            <p class="text-xs muted-text mt-0.5">Exact start &amp; end time logging • Click any day column to filter or log for that day</p>
                        </div>
                    </div>

                    <!-- Week Switcher Controls (Monograph Header Style) -->
                    <div class="flex items-center gap-1.5 p-1 rounded-full subtle-card">
                        <button type="button" id="tt-week-prev" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" title="Previous Week">◀</button>
                        <button type="button" id="tt-week-today" class="px-3 py-1 rounded-full text-xs font-extrabold hover:bg-white/15 transition-colors tabular-nums" title="Jump to current week">
                            ${escapeHtml(formatWeekSpanLabel(weekDays))}
                        </button>
                        <button type="button" id="tt-week-next" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" title="Next Week">▶</button>
                    </div>
                </div>

                <!-- 7-Day Monograph Bar Chart + Weekly Summary Strip -->
                <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                    <!-- 7 Day Columns -->
                    <div class="xl:col-span-8 grid grid-cols-7 gap-1.5 sm:gap-2.5">
                        ${dayBuckets.map((day) => {
                            const isSelected = ttSelectedDayISO === day.iso;
                            const isManualTarget = activeManualDate === day.iso;
                            const heightPct = day.mins > 0 ? Math.max(14, Math.min(100, Math.round((day.mins / maxDayMins) * 100))) : 0;
                            return `
                                <button
                                    type="button"
                                    data-tt-day-col="${day.iso}"
                                    class="tt-day-col rounded-2xl p-2 sm:p-2.5 flex flex-col items-center justify-between gap-2 text-center border cursor-pointer ${isSelected
                                        ? "bg-indigo-500/18 border-indigo-400 ring-1 ring-indigo-400/60 shadow-sm"
                                        : day.isToday
                                            ? "subtle-card border-indigo-400/45"
                                            : "subtle-card hover:border-white/40"}"
                                    title="${escapeHtml(day.shortLabel)} ${day.dayNum}: ${fmtDurationHuman(day.mins)} (${fmtDecimalHours(day.mins)}) — click to filter & log"
                                >
                                    <div class="leading-tight">
                                        <span class="block text-[10px] font-extrabold uppercase tracking-wider ${day.isToday ? "text-indigo-500 dark:text-indigo-300" : "muted-text"}">${day.shortLabel}</span>
                                        <span class="block text-xs font-extrabold mt-0.5 tabular-nums">${day.dayNum}</span>
                                    </div>

                                    <!-- Stacked Proportional Bar -->
                                    <div class="w-full max-w-[26px] h-16 rounded-full bg-black/10 dark:bg-white/10 p-0.5 flex flex-col justify-end overflow-hidden">
                                        ${day.mins > 0 ? `
                                            <div class="w-full rounded-full overflow-hidden flex flex-col-reverse gap-[1px]" style="height:${heightPct}%;">
                                                ${day.segments.map((seg) => {
                                                    const segPct = Math.max(12, Math.round((seg.mins / day.mins) * 100));
                                                    return `<span class="block w-full" style="height:${segPct}%; background:${seg.meta.color};"></span>`;
                                                }).join("")}
                                            </div>
                                        ` : `<span class="block w-full h-1 rounded-full bg-current opacity-15"></span>`}
                                    </div>

                                    <div class="leading-none">
                                        <span class="font-mono text-[10.5px] sm:text-[11px] font-extrabold tabular-nums ${day.mins > 0 ? "" : "muted-text opacity-50"}">${day.mins > 0 ? fmtDecimalHours(day.mins) : "0.0h"}</span>
                                        ${isManualTarget ? `<span class="block w-1.5 h-1.5 rounded-full bg-indigo-400 mx-auto mt-1" title="Manual log date"></span>` : `<span class="block h-1.5 mt-1"></span>`}
                                    </div>
                                </button>
                            `;
                        }).join("")}
                    </div>

                    <!-- Executive KPI Summary Box (Monograph Right Metrics Panel) -->
                    <div class="xl:col-span-4 subtle-card rounded-2xl p-4 flex flex-col justify-between gap-3">
                        <div class="grid grid-cols-3 xl:grid-cols-2 gap-3">
                            <div>
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text block">Week Total</span>
                                <span class="font-display text-2xl font-extrabold tabular-nums">${fmtDecimalHours(weekTotalMins)}</span>
                                <span class="block text-[10.5px] muted-text">${fmtDurationHuman(weekTotalMins)} logged</span>
                            </div>
                            <div>
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text block">Today</span>
                                <span class="font-display text-2xl font-extrabold tabular-nums">${fmtDecimalHours(todayMins)}</span>
                                <span class="block text-[10.5px] muted-text">${fmtDurationHuman(todayMins)} today</span>
                            </div>
                            <div class="xl:col-span-2 pt-0 xl:pt-2 xl:border-t app-border flex flex-col xl:flex-row xl:items-center justify-between gap-1">
                                <div>
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text block">Billable / Tracked</span>
                                    <span class="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">${fmtDecimalHours(weekBillableMins)} (${weekBillablePct}%)</span>
                                </div>
                                <div class="text-left xl:text-right">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text block">All-Time</span>
                                    <span class="text-xs font-extrabold tabular-nums">${fmtDecimalHours(totalAllMins)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <!-- MAIN 2-COLUMN WORKSPACE: LEFT TIME ENTRY STUDIO • RIGHT MONOGRAPH LEDGER -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

                <!-- LEFT COLUMN (5 cols): ACTIVITY + LIVE STOPWATCH + EXACT START/END MANUAL LOG -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4 relative overflow-hidden">
                    <div class="pointer-events-none absolute -top-20 -right-20 w-48 h-48 rounded-full blur-3xl opacity-20" style="background: ${activeCatMeta.color};"></div>

                    <!-- Shared Task & Phase / Category Selector -->
                    <div class="relative z-10 space-y-3">
                        <div class="flex items-center justify-between gap-2">
                            <label for="tt-label-input" class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Project / Task Name</label>
                            <button
                                type="button"
                                id="tt-billable-toggle"
                                class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold border transition-all cursor-pointer ${ttBillable
                                    ? "bg-emerald-500/18 border-emerald-400/45 text-emerald-600 dark:text-emerald-300"
                                    : "subtle-card muted-text"}"
                                title="Toggle Billable / Tracked status"
                            >${ttBillable ? "● Billable" : "○ Non-Billable"}</button>
                        </div>

                        <input
                            id="tt-label-input"
                            value="${escapeHtml(ttLabelInput)}"
                            class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold"
                            placeholder="e.g., Floor Plan Review, Client Call, Math Study..."
                        >

                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Phase / Category</p>
                            <div class="flex flex-wrap gap-1.5">
                                ${TIME_CATEGORIES.map((c) => {
                                    const m = getTimeCatMeta(c);
                                    const active = ttCategory === c;
                                    return `
                                        <button
                                            type="button"
                                            data-tt-cat="${escapeHtml(c)}"
                                            class="tt-cat-chip px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer"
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

                    <!-- EXACT START TIME & END TIME MANUAL ENTRY (MONOGRAPH ACCURACY) -->
                    <form id="tt-manual-form" class="relative z-10 subtle-card rounded-2xl p-4 space-y-3 border-indigo-400/25">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5">
                                <span class="w-2 h-2 rounded-full" style="background:${activeCatMeta.color};"></span>
                                <h3 class="font-display font-extrabold text-xs uppercase tracking-wider">Log Exact Time Entry</h3>
                            </div>
                            <div class="flex items-center gap-1">
                                <button type="button" data-tt-quick-date="${todayISO}" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${activeManualDate === todayISO ? "btn-primary" : "btn-secondary"}">Today</button>
                                <button type="button" data-tt-quick-date="${yesterdayISO}" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${activeManualDate === yesterdayISO ? "btn-primary" : "btn-secondary"}">Yesterday</button>
                            </div>
                        </div>

                        <!-- Date Row -->
                        <div>
                            <label for="tt-manual-date" class="block text-[10.5px] font-bold muted-text mb-1">Date</label>
                            <input
                                type="date"
                                id="tt-manual-date"
                                name="date"
                                value="${escapeHtml(activeManualDate)}"
                                required
                                class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                            >
                        </div>

                        <!-- Start Time -> End Time Row -->
                        <div class="grid grid-cols-2 gap-2.5">
                            <div>
                                <label for="tt-manual-start" class="block text-[10.5px] font-bold muted-text mb-1">Start Time</label>
                                <input
                                    type="time"
                                    id="tt-manual-start"
                                    name="startTime"
                                    value="${escapeHtml(ttManualStartTime)}"
                                    required
                                    class="app-input w-full px-3 py-2 rounded-xl text-xs font-mono font-bold"
                                >
                            </div>
                            <div>
                                <label for="tt-manual-end" class="block text-[10.5px] font-bold muted-text mb-1">End Time</label>
                                <input
                                    type="time"
                                    id="tt-manual-end"
                                    name="endTime"
                                    value="${escapeHtml(ttManualEndTime)}"
                                    required
                                    class="app-input w-full px-3 py-2 rounded-xl text-xs font-mono font-bold"
                                >
                            </div>
                        </div>

                        <!-- Auto-Calculated Duration Pill -->
                        <div class="rounded-2xl px-3.5 py-2.5 bg-white/40 dark:bg-black/25 border app-border flex items-center justify-between gap-2">
                            <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Calculated Duration</span>
                            <div id="tt-calc-duration-badge" class="inline-flex items-center gap-1.5 ${calcManual.valid ? "" : "text-rose-500"}">
                                ${calcManual.valid ? `
                                    <span class="font-mono font-extrabold text-sm">${fmtDurationHuman(calcManual.mins)}</span>
                                    <span class="text-[11px] opacity-75 font-semibold">(${fmtDecimalHours(calcManual.mins)})</span>
                                    ${calcManual.overnight ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300">+1d</span>` : ""}
                                ` : `<span class="text-xs font-bold">End time must differ from start time</span>`}
                            </div>
                        </div>

                        <!-- Quick Duration Presets (Automatically Updates End Time from Start Time) -->
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-bold muted-text mr-0.5">Set span:</span>
                            ${[15, 30, 45, 60, 90, 120].map((m) => `
                                <button type="button" data-tt-quick-span="${m}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold btn-secondary" title="Set End Time to ${fmtDurationHuman(m)} after Start Time">
                                    +${fmtDurationHuman(m)}
                                </button>
                            `).join("")}
                        </div>

                        <!-- Notes & Submit -->
                        <div class="flex gap-2 pt-0.5">
                            <input
                                type="text"
                                id="tt-manual-notes"
                                name="notes"
                                value="${escapeHtml(ttManualNotes)}"
                                class="app-input flex-1 px-3 py-2 rounded-full text-xs"
                                placeholder="Deliverable or session notes (optional)"
                            >
                            <button type="submit" id="tt-manual-submit-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold flex-shrink-0 disabled:opacity-45" ${calcManual.valid ? "" : "disabled"}>
                                + Log Time
                            </button>
                        </div>
                    </form>

                    <!-- COMPACT LIVE STOPWATCH CARD -->
                    <div class="relative z-10 subtle-card rounded-2xl p-4 flex items-center gap-4">
                        <div class="relative w-24 h-24 flex items-center justify-center flex-shrink-0">
                            <svg viewBox="0 0 132 132" class="w-24 h-24 -rotate-90">
                                <defs>
                                    <linearGradient id="ttRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stop-color="${activeCatMeta.color}"/>
                                        <stop offset="55%" stop-color="#ec4899"/>
                                        <stop offset="100%" stop-color="#38bdf8"/>
                                    </linearGradient>
                                </defs>
                                <circle cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="currentColor" class="opacity-10" stroke-width="7.5"/>
                                <circle
                                    id="tt-ring-progress"
                                    cx="66" cy="66" r="${TT_RING_RADIUS}"
                                    fill="none"
                                    stroke="url(#ttRingGrad)"
                                    stroke-width="7.5"
                                    stroke-linecap="round"
                                    stroke-dasharray="${TT_RING_CIRCUMFERENCE.toFixed(2)}"
                                    stroke-dashoffset="${ringOffset}"
                                    style="transition: stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1);"
                                />
                            </svg>
                            <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
                                <span class="text-base leading-none">${activeCatMeta.emoji}</span>
                                <span class="text-[9.5px] font-extrabold uppercase tracking-wider muted-text mt-1">${ttRunning ? "LIVE" : "TIMER"}</span>
                            </div>
                        </div>

                        <div class="flex-1 min-w-0 space-y-2">
                            <div>
                                <p id="tt-clock-display" class="font-mono text-2xl sm:text-[26px] font-extrabold tracking-tight leading-none tabular-nums">${fmtHHMMSS(ttElapsedSec)}</p>
                                <p id="tt-clock-sub" class="text-[11px] muted-text mt-1 truncate">
                                    ${ttRunning
                                        ? (ttLiveStartTime ? `Started ${formatTime12h(ttLiveStartTime)}` : "Live session")
                                        : (ttElapsedSec > 0 ? "Paused • Ready to save" : "Press Start to track live")}
                                </p>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <button type="button" id="tt-start-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">
                                    ${ttRunning ? "⏸ Pause" : (ttElapsedSec > 0 ? "▶ Resume" : "▶ Start")}
                                </button>
                                <button type="button" id="tt-stop-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-extrabold text-emerald-600 dark:text-emerald-300 disabled:opacity-40" ${ttElapsedSec > 0 ? "" : "disabled"}>
                                    ✓ Save
                                </button>
                                <button type="button" id="tt-reset-btn" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold disabled:opacity-35" title="Reset stopwatch" ${ttElapsedSec > 0 || ttRunning ? "" : "disabled"}>
                                    ↺
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- RIGHT COLUMN (7 cols): PHASE ALLOCATION BAR + MONOGRAPH SESSION LEDGER -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">

                    <!-- Category Allocation Strip -->
                    ${catBreakdown.length > 0 ? `
                        <div class="subtle-card rounded-2xl p-4 space-y-2.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Phase Allocation</span>
                                <span class="font-mono text-xs font-extrabold">${fmtDecimalHours(breakdownTotal)} <span class="font-sans font-semibold muted-text">(${fmtDurationHuman(breakdownTotal)})</span></span>
                            </div>
                            <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden flex gap-0.5 p-0.5">
                                ${catBreakdown.map((item) => `
                                    <div
                                        class="h-full rounded-full transition-all"
                                        style="width:${Math.max(4, item.pct)}%; background:${item.meta.color};"
                                        title="${escapeHtml(item.cat)}: ${fmtDurationHuman(item.mins)} (${item.pct}%)"
                                    ></div>
                                `).join("")}
                            </div>
                            <div class="flex flex-wrap gap-1.5">
                                ${catBreakdown.map((item) => `
                                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border" style="background:${item.meta.bg}; border-color:${item.meta.border};">
                                        <span>${item.meta.emoji}</span>
                                        <span>${escapeHtml(item.cat)}</span>
                                        <span class="font-mono opacity-85">${fmtDecimalHours(item.mins)}</span>
                                    </span>
                                `).join("")}
                            </div>
                        </div>
                    ` : ""}

                    <!-- Filter Bar -->
                    <div class="flex flex-wrap items-center justify-between gap-2.5">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <div class="flex items-center gap-1 p-1 rounded-full subtle-card">
                                ${[
                                    { id: "week", label: "This Week" },
                                    { id: "today", label: "Today" },
                                    { id: "all", label: "All Logs" }
                                ].map((tab) => `
                                    <button
                                        type="button"
                                        data-tt-range="${tab.id}"
                                        class="px-3 py-1 rounded-full text-[11px] font-bold transition-all ${(!ttSelectedDayISO && ttFilterRange === tab.id) ? "btn-primary" : "muted-text hover:text-current"}"
                                    >${tab.label}</button>
                                `).join("")}
                            </div>
                            ${ttSelectedDayISO ? `
                                <button type="button" id="tt-clear-day-filter" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-indigo-500/18 text-indigo-600 dark:text-indigo-300 border border-indigo-400/40 inline-flex items-center gap-1 cursor-pointer">
                                    <span>${escapeHtml(formatDateShort(ttSelectedDayISO))}</span>
                                    <span>✕</span>
                                </button>
                            ` : ""}
                        </div>

                        <div class="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
                            <select id="tt-filter-cat" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                                <option value="all" ${ttFilterCat === "all" ? "selected" : ""}>All Phases</option>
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
                                placeholder="Filter entries..."
                            >
                        </div>
                    </div>

                    <!-- Date-Grouped Monograph Ledger -->
                    <div class="space-y-4 max-h-[540px] overflow-y-auto custom-scroll pr-1">
                        ${groupedByDate.length === 0 ? `
                            <div class="subtle-card p-10 text-center space-y-2">
                                <div class="flex justify-center">${renderKawaiiClockBuddy(false)}</div>
                                <p class="font-display font-bold text-sm">${allLogs.length === 0 ? "Your timesheet is clean and ready" : "No entries for this view"}</p>
                                <p class="text-xs muted-text">${allLogs.length === 0 ? "Choose a Date, Start Time, and End Time on the left—or start the live timer." : "Switch to All Logs or clear the active day filter to view other entries."}</p>
                            </div>
                        ` : groupedByDate.map((grp) => `
                            <div class="space-y-2">
                                <div class="flex items-center justify-between px-1.5 pb-1 border-b app-border">
                                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(formatDateGroupHeading(grp.dateISO))}</span>
                                    <span class="font-mono text-xs font-extrabold">${fmtDecimalHours(grp.totalMins)} <span class="font-sans text-[10.5px] font-semibold muted-text">(${fmtDurationHuman(grp.totalMins)})</span></span>
                                </div>

                                <div class="space-y-2">
                                    ${grp.items.map((l) => {
                                        const person = getProfileById(l.profileId);
                                        const meta = getTimeCatMeta(l.category || "Work");
                                        const hasRange = Boolean(l.startTime && l.endTime);
                                        const isBillable = l.billable !== false;
                                        return `
                                            <div data-extra-card="${escapeHtml(l.id)}" class="tt-ledger-row subtle-card px-3.5 py-3 flex items-center justify-between gap-3 relative overflow-hidden" style="border-left: 3.5px solid ${meta.color};">
                                                <div class="min-w-0 flex-1 space-y-1">
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border" style="background:${meta.bg}; border-color:${meta.border}; color:${meta.color};">
                                                            ${meta.emoji} ${escapeHtml(l.category || "Work")}
                                                        </span>
                                                        ${isBillable ? `<span class="text-[9.5px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">$ Billable</span>` : ""}
                                                    </div>

                                                    <div class="flex items-center flex-wrap gap-2 text-[11px] muted-text">
                                                        ${hasRange ? `
                                                            <span class="font-mono font-bold secondary-text px-2 py-0.5 rounded-lg bg-white/40 dark:bg-black/25 border app-border">
                                                                ${escapeHtml(formatTime12h(l.startTime))} – ${escapeHtml(formatTime12h(l.endTime))}${l.overnight ? " (+1d)" : ""}
                                                            </span>
                                                        ` : `<span>${escapeHtml(formatDateShort(l.dueDate || todayISO))}</span>`}
                                                        ${person ? renderMiniPerson(person) : ""}
                                                    </div>

                                                    ${l.notes ? `<p class="text-[11px] secondary-text truncate pt-0.5">${escapeHtml(l.notes)}</p>` : ""}
                                                </div>

                                                <div class="flex items-center gap-1.5 flex-shrink-0">
                                                    <div class="text-right mr-1">
                                                        <span class="block font-mono font-extrabold text-sm leading-tight tabular-nums">${fmtDecimalHours(l.durationMins)}</span>
                                                        <span class="block text-[10px] muted-text font-semibold tabular-nums">${fmtDurationHuman(l.durationMins)}</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        class="tt-resume-log-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center text-[10px]"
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
                                <article data-extra-card="${escapeHtml(r.id)}" class="subtle-card p-4 space-y-2.5 ${isOn ? "" : "opacity-55"}">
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
        <article data-extra-card="${escapeHtml(item.id)}" class="subtle-card p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-60" : ""}">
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
                    ${item.location ? `<p class="flex items-start gap-1 flex-wrap"><span class="flex-shrink-0">Location:</span> ${renderLocationLinkHtml(item.location)}</p>` : ""}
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
        startTime: "",
        endTime: "",
        overnight: false,
        billable: true,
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
        const modalStart = ex.startTime || "09:00";
        const modalEnd = ex.endTime || minsToHHMM((parseTimeToMins(modalStart) ?? 540) + (Number(ex.durationMins) || 30));
        const modalCalc = calcTimeRangeDuration(modalStart, modalEnd);
        const modalMins = modalCalc.valid ? modalCalc.mins : (Number(ex.durationMins) || 30);

        fieldsHtml = `
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Project / Session Title *</label>
                <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Session Title">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Phase / Category</label>
                    <select name="category" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${TIME_CATEGORIES.map((c) => {
                            const m = getTimeCatMeta(c);
                            return `<option value="${c}" ${(ex.category || "Work") === c ? "selected" : ""}>${m.emoji} ${c}</option>`;
                        }).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Date</label>
                    <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Start Time</label>
                    <input type="time" id="tt-edit-start" name="startTime" value="${escapeHtml(modalStart)}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">End Time</label>
                    <input type="time" id="tt-edit-end" name="endTime" value="${escapeHtml(modalEnd)}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono font-bold">
                </div>
            </div>
            <div class="rounded-2xl px-3.5 py-2.5 subtle-card flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Calculated Duration</span>
                <span id="tt-edit-calc-readout" class="font-mono font-extrabold text-sm">${fmtDurationHuman(modalMins)} (${fmtDecimalHours(modalMins)})</span>
                <input type="hidden" id="tt-edit-duration-hidden" name="durationMins" value="${modalMins}">
            </div>
            <div class="grid grid-cols-2 gap-2.5 items-center">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Person</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
                </div>
                <label class="flex items-center gap-2 text-xs font-bold cursor-pointer pt-4">
                    <input type="checkbox" name="billable" class="app-checkbox" ${ex.billable !== false ? "checked" : ""}>
                    <span>Billable / Tracked</span>
                </label>
            </div>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Notes (Optional)</label>
                <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Deliverable or session notes...">${escapeHtml(ex.notes || "")}</textarea>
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
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Location / Venue or Address">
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
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Location / Address">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Impact notes or supervisor contact...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    }

    openModal(isEdit ? `Edit ${mod.label} Entry` : `Add to ${mod.label}`, `
        <form id="extra-entry-form" class="space-y-3">
            ${fieldsHtml}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="extra-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" id="extra-modal-submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Entry"}</button>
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

            if (mod.id === "time_tracker") {
                const startEl = bodyEl.querySelector("#tt-edit-start");
                const endEl = bodyEl.querySelector("#tt-edit-end");
                const readoutEl = bodyEl.querySelector("#tt-edit-calc-readout");
                const hiddenEl = bodyEl.querySelector("#tt-edit-duration-hidden");
                const submitBtn = bodyEl.querySelector("#extra-modal-submit");

                const updateEditCalc = () => {
                    const calc = calcTimeRangeDuration(startEl?.value, endEl?.value);
                    if (calc.valid) {
                        if (readoutEl) {
                            readoutEl.textContent = `${fmtDurationHuman(calc.mins)} (${fmtDecimalHours(calc.mins)})${calc.overnight ? " +1d" : ""}`;
                            readoutEl.classList.remove("text-rose-500");
                        }
                        if (hiddenEl) hiddenEl.value = String(calc.mins);
                        if (submitBtn) submitBtn.disabled = false;
                    } else {
                        if (readoutEl) {
                            readoutEl.textContent = "End time must differ from start";
                            readoutEl.classList.add("text-rose-500");
                        }
                        if (submitBtn) submitBtn.disabled = true;
                    }
                };
                startEl?.addEventListener("input", updateEditCalc);
                endEl?.addEventListener("input", updateEditCalc);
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

                let finalDurationMins = fd.has("durationMins")
                    ? Math.max(1, parseInt(fd.get("durationMins"), 10) || 1)
                    : (Number(ex.durationMins) || 0);
                let finalStartTime = ex.startTime || "";
                let finalEndTime = ex.endTime || "";
                let finalOvernight = Boolean(ex.overnight);
                let finalBillable = ex.billable !== false;

                if (mod.id === "time_tracker") {
                    finalStartTime = String(fd.get("startTime") || "").trim();
                    finalEndTime = String(fd.get("endTime") || "").trim();
                    const calc = calcTimeRangeDuration(finalStartTime, finalEndTime);
                    if (!calc.valid) {
                        showToast("Choose a valid start and end time.", "warning");
                        return;
                    }
                    finalDurationMins = calc.mins;
                    finalOvernight = calc.overnight;
                    finalBillable = fd.get("billable") === "on";
                }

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
                    startTime: finalStartTime,
                    endTime: finalEndTime,
                    overnight: finalOvernight,
                    billable: finalBillable,
                    price: parseFloat(fd.get("price")) || 0,
                    hours: parseFloat(fd.get("hours")) || 0,
                    durationMins: finalDurationMins,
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

    // --- Monograph Time Tracker & Exact Start/End Time Bindings ---
    const labelInp = container.querySelector("#tt-label-input");
    labelInp?.addEventListener("input", (e) => { ttLabelInput = e.target.value; });

    container.querySelector("#tt-billable-toggle")?.addEventListener("click", () => {
        ttBillable = !ttBillable;
        renderMoreModules(container, navigate);
    });

    container.querySelectorAll("[data-tt-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ttCategory = btn.dataset.ttCat || "Work";
            renderMoreModules(container, navigate);
        });
    });

    container.querySelector("#tt-week-prev")?.addEventListener("click", () => {
        ttWeekOffset--;
        ttSelectedDayISO = "";
        renderMoreModules(container, navigate);
    });
    container.querySelector("#tt-week-today")?.addEventListener("click", () => {
        ttWeekOffset = 0;
        ttSelectedDayISO = "";
        ttManualDate = getTodayISO();
        renderMoreModules(container, navigate);
    });
    container.querySelector("#tt-week-next")?.addEventListener("click", () => {
        ttWeekOffset++;
        ttSelectedDayISO = "";
        renderMoreModules(container, navigate);
    });

    container.querySelectorAll("[data-tt-day-col]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const pickedISO = btn.dataset.ttDayCol;
            if (!pickedISO) return;
            ttManualDate = pickedISO;
            ttSelectedDayISO = ttSelectedDayISO === pickedISO ? "" : pickedISO;
            renderMoreModules(container, navigate);
        });
    });

    container.querySelector("#tt-clear-day-filter")?.addEventListener("click", () => {
        ttSelectedDayISO = "";
        renderMoreModules(container, navigate);
    });

    const manualDateInp = container.querySelector("#tt-manual-date");
    const manualStartInp = container.querySelector("#tt-manual-start");
    const manualEndInp = container.querySelector("#tt-manual-end");
    const manualNotesInp = container.querySelector("#tt-manual-notes");

    manualDateInp?.addEventListener("change", (e) => {
        ttManualDate = e.target.value || getTodayISO();
        renderMoreModules(container, navigate);
    });

    manualStartInp?.addEventListener("input", (e) => {
        ttManualStartTime = e.target.value;
        syncManualDurationPreview(container);
    });

    manualEndInp?.addEventListener("input", (e) => {
        ttManualEndTime = e.target.value;
        syncManualDurationPreview(container);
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

    container.querySelectorAll("[data-tt-quick-span]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const spanMins = parseInt(btn.dataset.ttQuickSpan, 10);
            if (!spanMins || spanMins <= 0) return;
            const baseStart = parseTimeToMins(ttManualStartTime);
            const startMins = baseStart !== null ? baseStart : 540;
            ttManualStartTime = minsToHHMM(startMins);
            ttManualEndTime = minsToHHMM(startMins + spanMins);
            if (manualStartInp) manualStartInp.value = ttManualStartTime;
            if (manualEndInp) manualEndInp.value = ttManualEndTime;
            syncManualDurationPreview(container);
        });
    });

    container.querySelectorAll("[data-tt-range]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ttSelectedDayISO = "";
            ttFilterRange = btn.dataset.ttRange || "week";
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

    const saveTimeSession = async (mins, {
        dateISO = getTodayISO(),
        startTime = "",
        endTime = "",
        overnight = false,
        notes = "",
        anchorEl = null
    } = {}) => {
        if (!mins || mins <= 0 || !state.householdId) return;
        const title = (ttLabelInput || "").trim() || `${ttCategory} Session`;
        const cleanDate = dateISO || getTodayISO();

        await addDoc(householdCol(state.householdId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: ttCategory,
            durationMins: mins,
            dueDate: cleanDate,
            startTime,
            endTime,
            overnight: Boolean(overnight),
            billable: Boolean(ttBillable),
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

        const rangeNote = startTime && endTime ? ` (${formatTime12h(startTime)} – ${formatTime12h(endTime)})` : "";
        showToast(`Logged ${fmtDurationHuman(mins)} for "${title}"${rangeNote}!`, "success");
    };

    const startStopwatchLoop = () => {
        if (ttInterval) clearInterval(ttInterval);
        if (!ttLiveStartTime || ttElapsedSec === 0) {
            ttLiveStartTime = getNowHHMM();
        }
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
        const endHHMM = getNowHHMM();
        const startHHMM = ttLiveStartTime || minsToHHMM((parseTimeToMins(endHHMM) ?? 0) - mins);
        const calc = calcTimeRangeDuration(startHHMM, endHHMM);

        ttElapsedSec = 0;
        ttLiveStartTime = "";

        await saveTimeSession(mins, {
            dateISO: getTodayISO(),
            startTime: startHHMM,
            endTime: endHHMM,
            overnight: calc.overnight,
            anchorEl: btnEl
        });
        ttLabelInput = "";
        renderMoreModules(container, navigate);
    });

    container.querySelector("#tt-reset-btn")?.addEventListener("click", () => {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
        ttElapsedSec = 0;
        ttLiveStartTime = "";
        renderMoreModules(container, navigate);
        showToast("Stopwatch reset.", "info");
    });

    container.querySelector("#tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const chosenDate = String(fd.get("date") || "").trim() || getTodayISO();
        const startTime = String(fd.get("startTime") || "").trim();
        const endTime = String(fd.get("endTime") || "").trim();
        const notes = String(fd.get("notes") || "").trim();

        const calc = calcTimeRangeDuration(startTime, endTime);
        if (!calc.valid) {
            showToast("End time must be different from start time.", "warning");
            return;
        }

        const submitBtn = e.target.querySelector('button[type="submit"]');
        await saveTimeSession(calc.mins, {
            dateISO: chosenDate,
            startTime,
            endTime,
            overnight: calc.overnight,
            notes,
            anchorEl: submitBtn
        });

        ttManualStartTime = endTime;
        ttManualEndTime = minsToHHMM((parseTimeToMins(endTime) ?? 540) + 60);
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
            ttBillable = item.billable !== false;
            if (!ttRunning) {
                startStopwatchLoop();
            }
            renderMoreModules(container, navigate);
            showToast(`Timer running for "${item.title}"!`, "info");
        });
    });
}
