// ============================================================================
// NestKnot — Notes, Journal, Vault, Universal Life Timeline, Habits & Goals
// Exports: renderNotes(container, navigate), renderGoals(container, navigate)
// Tracker-Wired Goals & Habits • Exact Deep-Links • Kawaii Icons • Full CRUD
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

import { TIMELINE_CATEGORIES } from "../data-catalog.js";

import {
    state,
    filterByActiveProfile,
    getProfileById,
    consumePendingDeepLink,
    highlightTargetElement,
    getTodayISO,
    formatDateShort,
    escapeHtml,
    canViewModule,
    isAdmin,
    isAdultOrCaregiver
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

import { resolveGoalsTrackers } from "../life-stage.js";

// --- Local UI State: Notes & Timeline ---
let activeNotesTab = "notes"; // 'notes' | 'journal' | 'vault' | 'timeline'
let noteNotebookFilter = "all";
let noteSearchTerm = "";
let revealedVaultIds = new Set();

let timelinePersonFilter = "all";
let timelineCatFilter = "all";
let timelineYearFilter = "all";

// --- Local UI State: Goals & Habits ---
let activeGoalsTab = "habits"; // 'habits' | 'goals'
let goalCategoryFilter = "all";
let showCompletedGoals = true;
let showAllGoalsTabs = false;

const NOTE_COLORS = [
    { id: "lavender", label: "Lavender", dot: "#8b5cf6" },
    { id: "pink",     label: "Rose",     dot: "#ec4899" },
    { id: "teal",     label: "Teal",     dot: "#14b8a6" },
    { id: "yellow",   label: "Amber",    dot: "#eab308" },
    { id: "sky",      label: "Sky",      dot: "#0ea5e9" }
];

const NOTEBOOKS = ["General", "Family", "Work", "School", "Health", "Ideas", "Recipes", "Home"];

const GOAL_CATEGORIES = [
    { id: "Personal", kwIcon: "sparkles" },
    { id: "Fitness",  kwIcon: "health" },
    { id: "Family",   kwIcon: "family" },
    { id: "Career",   kwIcon: "school-work" },
    { id: "Learning", kwIcon: "school-work" },
    { id: "Finance",  kwIcon: "money" },
    { id: "Reading",  kwIcon: "notes" },
    { id: "Creative", kwIcon: "customize" }
];

const HABIT_KW_ICONS = [
    { id: "hydration",   label: "Water" },
    { id: "goals",       label: "Goal" },
    { id: "health",      label: "Health" },
    { id: "meals",       label: "Food" },
    { id: "notes",       label: "Read" },
    { id: "my-day",      label: "Morning" },
    { id: "household",   label: "Home" },
    { id: "school-work", label: "Study" },
    { id: "clock",       label: "Sleep" },
    { id: "family",      label: "Family" },
    { id: "money",       label: "Save" },
    { id: "sparkles",    label: "Sparkle" }
];

const LEGACY_HABIT_EMOJI_TO_KW = {
    "💧": "hydration",
    "🏃": "goals",
    "📖": "notes",
    "🧘": "health",
    "🥗": "meals",
    "💊": "health",
    "🧹": "household",
    "✍️": "notes",
    "😴": "clock",
    "🎸": "more",
    "🚶": "my-day",
    "⭐": "sparkles"
};

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function resolveHabitKwIcon(rawIcon) {
    if (HABIT_KW_ICONS.some((x) => x.id === rawIcon)) return rawIcon;
    if (rawIcon && LEGACY_HABIT_EMOJI_TO_KW[rawIcon]) return LEGACY_HABIT_EMOJI_TO_KW[rawIcon];
    return "sparkles";
}

function getTimelineKwIcon(catId) {
    const map = {
        memory:      "sparkles",
        birthday:    "people",
        milestone:   "goals",
        travel:      "env",
        school:      "school-work",
        work:        "school-work",
        health:      "health",
        family:      "family",
        home:        "home",
        goal:        "goals",
        anniversary: "health"
    };
    return map[catId] || "sparkles";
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
// STORAGE & STREAK HELPERS
// ============================================================================

function getNoteColRef(isPrivate) {
    return isPrivate
        ? privateCol(state.userId, "notes")
        : householdCol(state.householdId, "notes");
}

function getNoteDocRef(note) {
    if (note._storage === "private" || note.isPrivate) {
        return privateDocRef(state.userId, "notes", note.id);
    }
    return householdDocRef(state.householdId, "notes", note.id);
}

function canEditOrDeleteNote(note) {
    if (note._storage === "private") return true;
    if (note.createdBy === state.userId) return true;
    return isAdmin() && !note.isPrivate;
}

function getLast7DaysISO() {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        days.push({
            iso: getTodayISO(d),
            shortDay: d.toLocaleDateString(undefined, { weekday: "narrow" }),
            dayNum: d.getDate()
        });
    }
    return days;
}

function calculateHabitStreak(completedDates = []) {
    const set = new Set(completedDates);
    if (set.size === 0) return 0;

    let streak = 0;
    const cursor = new Date();
    const todayStr = getTodayISO(cursor);

    if (!set.has(todayStr)) {
        cursor.setDate(cursor.getDate() - 1);
    }

    while (set.has(getTodayISO(cursor))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
}

function getTimelineCategoryMeta(catId) {
    return TIMELINE_CATEGORIES.find((c) => c.id === catId) || { id: "memory", label: "Memory", icon: "💛" };
}

// ============================================================================
// VIEW 1: NOTES, JOURNAL, VAULT & UNIVERSAL LIFE TIMELINE
// ============================================================================

export function renderNotes(container, navigate) {
    if (!container) return;

    const allNotes = state.notes || [];
    const regularNotes = allNotes.filter((n) => !n.isVault && !["journal", "gratitude"].includes(n.noteType));
    const journalEntries = allNotes.filter((n) => !n.isVault && ["journal", "gratitude"].includes(n.noteType));
    const vaultItems = allNotes.filter((n) => n.isVault);
    const canUseVault = canViewModule("vault");

    // Handle exact deep-link jumps from Notifications & Universal Search
    const deepLink = consumePendingDeepLink("notes");
    if (deepLink) {
        if (deepLink.subtab === "timeline" || deepLink.kind === "timeline") {
            activeNotesTab = "timeline";
            timelinePersonFilter = "all";
            timelineCatFilter = "all";
            timelineYearFilter = "all";
        } else if (deepLink.itemId) {
            const matchedNote = allNotes.find((n) => n.id === deepLink.itemId);
            if (matchedNote) {
                if (matchedNote.isVault) {
                    activeNotesTab = "vault";
                } else if (["journal", "gratitude"].includes(matchedNote.noteType)) {
                    activeNotesTab = "journal";
                } else {
                    activeNotesTab = "notes";
                    noteNotebookFilter = "all";
                    noteSearchTerm = "";
                }
            } else if (["notes", "journal", "vault", "timeline"].includes(deepLink.subtab)) {
                activeNotesTab = deepLink.subtab;
            }
        } else if (["notes", "journal", "vault", "timeline"].includes(deepLink.subtab)) {
            activeNotesTab = deepLink.subtab;
        }
    }

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(139,92,246,0.14), rgba(236,72,153,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("notes", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                            Notebooks, Personal Journal, Vault &amp; Family History
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Notes &amp; Life Timeline</h1>
                        <p class="text-sm muted-text mt-0.5">Keep personal or shared notebooks, daily gratitude reflections, sensitive document references, and a searchable timeline of life milestones.</p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    <button type="button" id="notes-add-milestone-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("clock", { size: "xs", animate: false })}
                        <span>+ Timeline Memory</span>
                    </button>
                    <button type="button" id="notes-new-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + New Note
                    </button>
                </div>
            </section>

            <!-- SUBTABS -->
            <div class="subtab-bar">
                <button type="button" data-notes-tab="notes" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "notes" ? "active" : ""}">
                    ${renderKawaiiIcon("notes", { size: "xs", animate: false })}
                    <span>Notebooks (${regularNotes.length})</span>
                </button>
                <button type="button" data-notes-tab="journal" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "journal" ? "active" : ""}">
                    ${renderKawaiiIcon("health", { size: "xs", animate: false })}
                    <span>Journal &amp; Gratitude (${journalEntries.length})</span>
                </button>
                <button type="button" data-notes-tab="vault" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "vault" ? "active" : ""}">
                    ${renderKawaiiIcon("family", { size: "xs", animate: false })}
                    <span>Info &amp; Doc Vault (${vaultItems.length})</span>
                </button>
                <button type="button" data-notes-tab="timeline" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "timeline" ? "active" : ""}">
                    ${renderKawaiiIcon("clock", { size: "xs", animate: false })}
                    <span>Universal Life Timeline (${state.timeline.length})</span>
                </button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeNotesTab === "notes"
                    ? renderNotebooksTab(regularNotes)
                    : activeNotesTab === "journal"
                        ? renderJournalGratitudeTab(journalEntries)
                        : activeNotesTab === "vault"
                            ? renderVaultTab(vaultItems, canUseVault)
                            : renderUniversalTimelineTab(deepLink?.itemId || "")
                }
            </div>
        </div>
    `;

    bindNotesEvents(container, navigate, allNotes, canUseVault);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = activeNotesTab === "timeline"
                ? container.querySelector(`[data-tl-card="${safeId}"]`)
                : container.querySelector(`[data-note-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// --- SUBTAB 1: NOTEBOOKS & COLOR-CODED NOTES ---

function renderNotebooksTab(regularNotes) {
    const q = noteSearchTerm.trim().toLowerCase();
    const filtered = regularNotes.filter((n) => {
        if (noteNotebookFilter !== "all" && (n.notebook || "General") !== noteNotebookFilter) return false;
        if (q && !`${n.title || ""} ${n.content || ""} ${n.notebook || ""}`.toLowerCase().includes(q)) return false;
        return true;
    });

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <input id="notes-search-inp" type="search" value="${escapeHtml(noteSearchTerm)}" class="app-input flex-1 min-w-[200px] max-w-md px-4 py-2 rounded-full text-sm" placeholder="Search notes & notebooks...">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-nb-filter="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${noteNotebookFilter === "all" ? "app-pill" : "btn-secondary"}">All</button>
                    ${NOTEBOOKS.slice(0, 6).map((nb) => `
                        <button type="button" data-nb-filter="${escapeHtml(nb)}" class="px-3 py-1.5 rounded-full text-xs font-semibold ${noteNotebookFilter === nb ? "app-pill" : "btn-secondary"}">${escapeHtml(nb)}</button>
                    `).join("")}
                </div>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("notes", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No notes found</h3>
                    <p class="text-xs muted-text">Create personal private notes or shared family notebooks with images and color tags.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    ${filtered.map((n) => {
                        const colorClass = `note-color-${n.color || "lavender"}`;
                        const isPriv = n._storage === "private" || n.isPrivate;
                        return `
                            <article data-note-card="${escapeHtml(n.id)}" class="note-card surface-card flex flex-col justify-between gap-3 cursor-pointer ${colorClass}" data-open-note-id="${escapeHtml(n.id)}">
                                <div class="space-y-2">
                                    ${n.imageUrl ? `<img src="${escapeHtml(n.imageUrl)}" alt="Note attachment" class="w-full h-36 object-cover rounded-xl">` : ""}
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/60 dark:bg-black/25">
                                            ${escapeHtml(n.notebook || "General")}
                                        </span>
                                        <span class="text-[10px] font-bold muted-text">${isPriv ? "🔒 Private" : "Shared"}</span>
                                    </div>
                                    <h3 class="font-display font-bold text-base break-words">${escapeHtml(n.title || "Untitled Note")}</h3>
                                    <p class="text-xs secondary-text whitespace-pre-wrap line-clamp-4">${escapeHtml(n.content || "")}</p>
                                </div>
                                <div class="flex items-center justify-between pt-2 border-t app-border text-[11px] muted-text">
                                    <span>${n.date ? escapeHtml(formatDateShort(n.date)) : (n.createdAtMs ? escapeHtml(new Date(n.createdAtMs).toLocaleDateString()) : "Recent")}</span>
                                    ${canEditOrDeleteNote(n) ? `
                                        <div class="flex gap-1">
                                            <button type="button" class="note-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(n.id)}" title="Edit">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="note-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(n.id)}" title="Delete">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    ` : ""}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// --- SUBTAB 2: PERSONAL JOURNAL & DAILY GRATITUDE ---

function renderJournalGratitudeTab(entries) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("health", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Daily Gratitude &amp; Journal</h2>
                        <p class="text-xs muted-text">Capture today's highlights, reflections, or three things you're grateful for.</p>
                    </div>
                </div>

                <form id="quick-journal-form" class="space-y-3">
                    <div class="grid grid-cols-2 gap-2">
                        <select name="noteType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="gratitude">Daily Gratitude</option>
                            <option value="journal">Personal Journal</option>
                        </select>
                        <input type="date" name="date" value="${getTodayISO()}" class="app-input px-3 py-2 rounded-2xl text-xs">
                    </div>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Headline or Mood (e.g., Grateful for sunny family walk)">
                    <textarea name="content" rows="4" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="1. Something that made me smile today...&#10;2. Someone I appreciate...&#10;3. A small win..."></textarea>
                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input type="checkbox" name="isPrivate" checked class="app-checkbox">
                        <span>🔒 Keep strictly private (only visible to me)</span>
                    </label>
                    <button type="submit" class="btn-primary w-full py-2.5 rounded-full text-sm">Save Entry</button>
                </form>
            </section>

            <section class="lg:col-span-7 space-y-3">
                <h3 class="font-display font-bold text-sm uppercase tracking-wider muted-text px-1">Past Reflections (${entries.length})</h3>
                ${entries.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center text-xs muted-text">Your reflections and gratitude entries will appear here.</div>
                ` : entries.map((e) => {
                    const isGrat = e.noteType === "gratitude";
                    const isPriv = e._storage === "private" || e.isPrivate;
                    return `
                        <article data-note-card="${escapeHtml(e.id)}" class="surface-card rounded-2xl p-4 space-y-2 border-l-4 ${isGrat ? "border-amber-400" : "border-violet-400"}">
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1">
                                        ${renderKawaiiIcon(isGrat ? "sparkles" : "notes", { size: "xs", animate: false })}
                                        <span>${isGrat ? "Gratitude" : "Journal"} • ${isPriv ? "🔒 Private" : "Shared"}</span>
                                    </span>
                                    <h4 class="font-display font-bold text-base mt-1.5 break-words">${escapeHtml(e.title)}</h4>
                                </div>
                                <div class="flex items-center gap-1.5 flex-shrink-0">
                                    <span class="text-[11px] muted-text mr-1">${escapeHtml(formatDateShort(e.date || getTodayISO()))}</span>
                                    ${canEditOrDeleteNote(e) ? `
                                        <button type="button" class="journal-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(e.id)}" title="Edit entry">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="note-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(e.id)}" title="Delete entry">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    ` : ""}
                                </div>
                            </div>
                            <p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(e.content || "")}</p>
                        </article>
                    `;
                }).join("")}
            </section>
        </div>
    `;
}

// --- SUBTAB 3: DIGITAL DOCUMENT STORAGE & IMPORTANT INFO VAULT ---

function renderVaultTab(vaultItems, canUseVault) {
    if (!canUseVault) {
        return `
            <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                <div class="flex justify-center">${renderKawaiiIcon("family", { size: "xl" })}</div>
                <h3 class="font-display font-bold text-lg">Important Information Vault Restricted</h3>
                <p class="text-xs muted-text">Shared vault documents are restricted for Child roles in backend security rules.</p>
            </div>
        `;
    }

    return `
        <div class="space-y-4">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("family", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-base">Digital Document Storage &amp; Important Info Vault</h2>
                        <p class="text-xs muted-text">Store passport IDs, insurance policies, emergency contacts, Wi-Fi/gate codes, or cloud document links with masked viewing.</p>
                    </div>
                </div>
                <button type="button" id="vault-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Vault Record</button>
            </div>

            ${vaultItems.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("family", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">Your vault is empty</h3>
                    <p class="text-xs muted-text">Private vault records are saved strictly to your personal Firestore path; shared vault records are admin-protected.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${vaultItems.map((v) => {
                        const isRevealed = revealedVaultIds.has(v.id);
                        const isPriv = v._storage === "private" || v.isPrivate;
                        return `
                            <article data-note-card="${escapeHtml(v.id)}" class="surface-card rounded-2xl p-4 space-y-3 border-l-4 border-indigo-500">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full subtle-card">
                                            ${escapeHtml(v.notebook || "Document")} • ${isPriv ? "🔒 Personal Only" : "Admins & Creator"}
                                        </span>
                                        <h3 class="font-display font-bold text-base mt-1.5 break-words">${escapeHtml(v.title)}</h3>
                                    </div>
                                    ${canEditOrDeleteNote(v) ? `
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="note-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(v.id)}" title="Edit vault record">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="note-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(v.id)}" title="Delete vault record">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    ` : ""}
                                </div>

                                <div class="subtle-card p-3 font-mono text-xs break-words whitespace-pre-wrap">
                                    ${isRevealed ? escapeHtml(v.content || "") : "••••••••••••••••••••••••"}
                                </div>

                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex gap-1.5">
                                        <button type="button" class="vault-reveal-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-vault-id="${escapeHtml(v.id)}">
                                            ${isRevealed ? "Hide" : "Reveal"}
                                        </button>
                                        <button type="button" class="vault-copy-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-vault-id="${escapeHtml(v.id)}">Copy</button>
                                    </div>
                                    ${v.docUrl ? `<a href="${escapeHtml(safeHref(v.docUrl))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline">Open File ↗</a>` : ""}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// --- SUBTAB 4: UNIVERSAL LIFE TIMELINE ---

function buildCombinedTimelineEvents() {
    const events = [];

    state.timeline.forEach((ev) => {
        events.push({
            id: ev.id,
            source: "timeline",
            title: ev.title,
            category: ev.category || "memory",
            date: ev.date || getTodayISO(),
            profileId: ev.profileId || "all",
            description: ev.description || "",
            imageUrl: ev.imageUrl || ""
        });
    });

    state.profiles.forEach((p) => {
        if (p.dob) {
            events.push({
                id: `auto_dob_${p.id}`,
                source: "auto",
                title: `${p.name} was born`,
                category: "birthday",
                date: p.dob,
                profileId: p.id,
                description: `Profile milestone for ${p.name}.`
            });
        }
    });

    state.goals.forEach((g) => {
        if (g.completed && g.completedAt) {
            events.push({
                id: `auto_goal_${g.id}`,
                source: "auto",
                title: `Completed Goal: ${g.title}`,
                category: "goal",
                date: g.completedAt.slice(0, 10),
                profileId: g.profileId || "all",
                description: g.category ? `Category: ${g.category}` : ""
            });
        }
    });

    state.extras.forEach((ex) => {
        if (ex.moduleType === "travel" && ex.dueDate) {
            events.push({
                id: `auto_trip_${ex.id}`,
                source: "auto",
                title: `Trip: ${ex.title}`,
                category: "travel",
                date: ex.dueDate,
                profileId: ex.profileId || "all",
                description: ex.location ? `Destination: ${ex.location}` : (ex.notes || "")
            });
        }
    });

    return events.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

function renderUniversalTimelineTab(highlightId = "") {
    const allEvents = buildCombinedTimelineEvents();
    const years = Array.from(new Set(allEvents.map((e) => (e.date || "").slice(0, 4)).filter(Boolean))).sort().reverse();

    const effectivePerson = state.activeProfileId !== "all" && timelinePersonFilter === "all"
        ? state.activeProfileId
        : timelinePersonFilter;

    const filtered = allEvents.filter((ev) => {
        if (highlightId && ev.id === highlightId) return true;
        if (effectivePerson !== "all" && ev.profileId !== effectivePerson && ev.profileId !== "all") return false;
        if (timelineCatFilter !== "all" && ev.category !== timelineCatFilter) return false;
        if (timelineYearFilter !== "all" && !(ev.date || "").startsWith(timelineYearFilter)) return false;
        return true;
    });

    return `
        <div class="space-y-5">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-2">
                    <select id="tl-person-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                        ${renderProfileSelectOptions(effectivePerson, true)}
                    </select>
                    <select id="tl-cat-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                        <option value="all" ${timelineCatFilter === "all" ? "selected" : ""}>All Categories</option>
                        ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}" ${timelineCatFilter === c.id ? "selected" : ""}>${c.label}</option>`).join("")}
                    </select>
                    <select id="tl-year-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                        <option value="all" ${timelineYearFilter === "all" ? "selected" : ""}>All Years</option>
                        ${years.map((y) => `<option value="${y}" ${timelineYearFilter === y ? "selected" : ""}>${y}</option>`).join("")}
                    </select>
                </div>
                <button type="button" id="tl-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Life Milestone</button>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("clock", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No timeline events match these filters</h3>
                    <p class="text-xs muted-text">Record graduations, trips, first steps, anniversaries, work milestones, and family memories.</p>
                </div>
            ` : `
                <div class="timeline-rail space-y-4">
                    ${filtered.map((ev) => {
                        const meta = getTimelineCategoryMeta(ev.category);
                        const person = getProfileById(ev.profileId);
                        return `
                            <article data-tl-card="${escapeHtml(ev.id)}" class="timeline-node surface-card rounded-2xl p-4 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1">
                                            ${renderKawaiiIcon(getTimelineKwIcon(ev.category), { size: "xs", animate: false })}
                                            <span>${escapeHtml(meta.label)}</span>
                                        </span>
                                        <span class="text-xs font-bold muted-text">${escapeHtml(formatDateShort(ev.date))}</span>
                                        ${person ? `<span class="text-xs font-semibold subtle-card pl-1 pr-2.5 py-0.5 rounded-full">${renderMiniPerson(person)}</span>` : ""}
                                    </div>
                                    ${ev.source === "timeline" ? `
                                        <div class="flex items-center gap-1">
                                            <button type="button" class="tl-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-tl-id="${escapeHtml(ev.id)}" title="Edit milestone">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="tl-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-tl-id="${escapeHtml(ev.id)}" title="Delete milestone">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    ` : `<span class="text-[10px] font-semibold muted-text">Auto-synced</span>`}
                                </div>
                                <h3 class="font-display font-bold text-base">${escapeHtml(ev.title)}</h3>
                                ${ev.description ? `<p class="text-xs secondary-text whitespace-pre-wrap">${escapeHtml(ev.description)}</p>` : ""}
                                ${ev.imageUrl ? `<img src="${escapeHtml(ev.imageUrl)}" alt="Memory photo" class="w-full max-h-56 object-cover rounded-xl mt-2">` : ""}
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// --- NOTES, JOURNAL, VAULT & TIMELINE MODALS ---

function openNoteEditorModal(existing = null, { isVault = false } = {}) {
    const isEdit = Boolean(existing);
    const n = existing || {
        title: "",
        content: "",
        notebook: isVault ? "IDs & Policies" : "General",
        color: "lavender",
        imageUrl: "",
        docUrl: "",
        isPrivate: isVault ? true : false,
        isVault
    };
    let pickedColor = n.color || "lavender";

    openModal(
        isEdit ? (isVault ? "Edit Vault Record" : "Edit Note") : (isVault ? "Add Vault Document / Secret" : "New Note"),
        `
        <form id="note-editor-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(n.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isVault ? "e.g., Passport Info, Insurance Policy #, Home Wi-Fi" : "Note Title"}">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Category" : "Notebook"}</label>
                    <select name="notebook" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${(isVault ? ["IDs & Policies", "Medical", "Financial", "Home & Wi-Fi", "Legal", "Other"] : NOTEBOOKS).map((nb) => `
                            <option value="${escapeHtml(nb)}" ${n.notebook === nb ? "selected" : ""}>${escapeHtml(nb)}</option>
                        `).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Document Link (Optional)" : "Image URL (Optional)"}</label>
                    <input type="url" name="${isVault ? "docUrl" : "imageUrl"}" value="${escapeHtml(isVault ? (n.docUrl || "") : (n.imageUrl || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="https://...">
                </div>
            </div>

            <textarea name="content" rows="5" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isVault ? "Policy numbers, notes, account details..." : "Write your note..."}">${escapeHtml(n.content || "")}</textarea>

            ${!isVault ? `
                <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold muted-text">Card Color:</span>
                    <div class="flex gap-2" id="note-color-picker">
                        ${NOTE_COLORS.map((c) => `
                            <button type="button" data-ncol="${c.id}" class="w-6 h-6 rounded-full transition-transform ${c.id === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}" style="background:${c.dot};" title="${c.label}"></button>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            ${!isEdit ? `
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="isPrivate" class="app-checkbox" ${n.isPrivate ? "checked" : ""}>
                    <span>🔒 Strictly private (saved to my private vault — invisible to household members)</span>
                </label>
            ` : ""}

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="note-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
        `,
        {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#note-modal-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelectorAll("#note-color-picker button").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedColor = btn.dataset.ncol;
                        bodyEl.querySelectorAll("#note-color-picker button").forEach((b) => {
                            b.className = `w-6 h-6 rounded-full transition-transform ${b.dataset.ncol === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}`;
                        });
                    });
                });

                bodyEl.querySelector("#note-editor-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const payload = {
                        title: fd.get("title").trim(),
                        content: fd.get("content").trim(),
                        notebook: fd.get("notebook") || "General",
                        color: pickedColor,
                        imageUrl: (fd.get("imageUrl") || "").trim(),
                        docUrl: (fd.get("docUrl") || "").trim(),
                        updatedAt: serverTimestamp()
                    };

                    try {
                        if (isEdit) {
                            await updateDoc(getNoteDocRef(n), payload);
                            showToast(isVault ? "Vault record updated!" : "Note updated!", "success");
                        } else {
                            const isPriv = fd.get("isPrivate") === "on";
                            if (isVault && !isPriv && !isAdultOrCaregiver()) {
                                showToast("Shared vault records require an adult/caregiver role—saving privately instead.", "info");
                            }
                            const finalPrivate = isPriv || (isVault && !isAdultOrCaregiver());
                            await addDoc(getNoteColRef(finalPrivate), {
                                ...payload,
                                noteType: isVault ? "vault" : "note",
                                isPrivate: finalPrivate,
                                isVault: Boolean(isVault),
                                date: getTodayISO(),
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                            showToast(isVault ? "Saved to Vault!" : "Note saved!", "success");
                        }
                        closeModal();
                    } catch (err) {
                        console.error("Save note error:", err);
                        showToast("Could not save note. Check your permissions.", "error");
                    }
                });
            }
        }
    );
}

function openJournalEditorModal(existing) {
    if (!existing) return;
    openModal("Edit Reflection / Journal Entry", `
        <form id="journal-edit-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
                <select name="noteType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    <option value="gratitude" ${existing.noteType === "gratitude" ? "selected" : ""}>Daily Gratitude</option>
                    <option value="journal" ${existing.noteType === "journal" ? "selected" : ""}>Personal Journal</option>
                </select>
                <input type="date" name="date" value="${escapeHtml(existing.date || getTodayISO())}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <input name="title" required value="${escapeHtml(existing.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Headline or Mood">
            <textarea name="content" rows="5" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">${escapeHtml(existing.content || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="journal-edit-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#journal-edit-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#journal-edit-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const noteType = fd.get("noteType") || "gratitude";
                await updateDoc(getNoteDocRef(existing), {
                    title: fd.get("title").trim(),
                    content: fd.get("content").trim(),
                    noteType,
                    date: fd.get("date") || getTodayISO(),
                    color: noteType === "gratitude" ? "yellow" : "lavender",
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Reflection updated!", "success");
            });
        }
    });
}

function openTimelineModal(existing = null) {
    const isEdit = Boolean(existing);
    const ev = existing || {
        title: "",
        category: "memory",
        date: getTodayISO(),
        profileId: state.activeProfileId || "all",
        imageUrl: "",
        description: ""
    };

    openModal(isEdit ? "Edit Life Timeline Milestone" : "Add Universal Life Timeline Milestone", `
        <form id="tl-add-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(ev.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., First Day of School, Bought Our First Home, Ran a 5K">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}" ${(ev.category || "memory") === c.id ? "selected" : ""}>${c.label}</option>`).join("")}
                </select>
                <input type="date" name="date" value="${escapeHtml(ev.date || getTodayISO())}" required class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(ev.profileId || "all", true)}
                </select>
                <input type="url" name="imageUrl" value="${escapeHtml(ev.imageUrl || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Photo URL (optional)">
            </div>
            <textarea name="description" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Story, details, or reflection for your family history...">${escapeHtml(ev.description || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="tl-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add to Life Timeline"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#tl-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#tl-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    title: fd.get("title").trim(),
                    category: fd.get("category") || "memory",
                    date: fd.get("date") || getTodayISO(),
                    profileId: fd.get("profileId") || "all",
                    imageUrl: (fd.get("imageUrl") || "").trim(),
                    description: (fd.get("description") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "timeline", ev.id), payload);
                    showToast("Timeline milestone updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "timeline"), {
                        ...payload,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Added to Universal Life Timeline!", "success");
                }
                closeModal();
            });
        }
    });
}

function bindNotesEvents(container, navigate, allNotes, canUseVault) {
    container.querySelector("#notes-new-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: false }));
    container.querySelector("#notes-add-milestone-btn")?.addEventListener("click", () => openTimelineModal(null));
    container.querySelector("#vault-add-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: true }));
    container.querySelector("#tl-add-btn")?.addEventListener("click", () => openTimelineModal(null));

    container.querySelectorAll("[data-notes-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeNotesTab = btn.dataset.notesTab;
            renderNotes(container, navigate);
        });
    });

    container.querySelector("#notes-search-inp")?.addEventListener("input", (e) => {
        noteSearchTerm = e.target.value;
        renderNotes(container, navigate);
    });
    container.querySelectorAll("[data-nb-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            noteNotebookFilter = btn.dataset.nbFilter;
            renderNotes(container, navigate);
        });
    });

    container.querySelectorAll("[data-open-note-id]").forEach((card) => {
        card.addEventListener("click", (e) => {
            if (e.target.closest("button")) return;
            const n = allNotes.find((x) => x.id === card.dataset.openNoteId);
            if (!n) return;
            openModal(n.title || "Note", `
                <div class="space-y-4">
                    ${n.imageUrl ? `<img src="${escapeHtml(n.imageUrl)}" class="w-full max-h-64 object-cover rounded-2xl">` : ""}
                    <p class="text-xs muted-text">${escapeHtml(n.notebook || "General")} • ${n.isPrivate ? "🔒 Private" : "Shared"}</p>
                    <p class="text-sm secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(n.content || "")}</p>
                    ${canEditOrDeleteNote(n) ? `
                        <div class="pt-2 border-t app-border flex justify-end">
                            <button type="button" id="viewer-edit-note-btn" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                <span>Edit Note</span>
                            </button>
                        </div>
                    ` : ""}
                </div>
            `, {
                onMount: (bodyEl) => {
                    bodyEl.querySelector("#viewer-edit-note-btn")?.addEventListener("click", () => {
                        closeModal();
                        setTimeout(() => openNoteEditorModal(n, { isVault: Boolean(n.isVault) }), 250);
                    });
                }
            });
        });
    });

    container.querySelectorAll(".note-edit-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (n) openNoteEditorModal(n, { isVault: Boolean(n.isVault) });
        });
    });

    container.querySelectorAll(".journal-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (n) openJournalEditorModal(n);
        });
    });

    container.querySelectorAll(".note-del-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (!n || !canEditOrDeleteNote(n)) return;
            const ok = await confirmDeleteModal({
                title: n.isVault ? "Delete vault record?" : "Delete entry?",
                itemName: n.title || "Untitled Note"
            });
            if (!ok) return;
            await deleteDoc(getNoteDocRef(n));
            showToast("Deleted entry.", "info");
        });
    });

    container.querySelector("#quick-journal-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const isPriv = fd.get("isPrivate") === "on";
        await addDoc(getNoteColRef(isPriv), {
            title: fd.get("title").trim(),
            content: fd.get("content").trim(),
            noteType: fd.get("noteType") || "gratitude",
            date: fd.get("date") || getTodayISO(),
            notebook: "Journal",
            color: fd.get("noteType") === "gratitude" ? "yellow" : "lavender",
            isPrivate: isPriv,
            isVault: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        e.target.reset();
        showToast("Reflection saved!", "success");
    });

    container.querySelectorAll(".vault-reveal-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.vaultId;
            if (revealedVaultIds.has(id)) revealedVaultIds.delete(id);
            else revealedVaultIds.add(id);
            renderNotes(container, navigate);
        });
    });

    container.querySelectorAll(".vault-copy-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const v = allNotes.find((x) => x.id === btn.dataset.vaultId);
            if (!v) return;
            try {
                await navigator.clipboard.writeText(v.content || "");
                showToast("Copied vault content to clipboard!", "success");
            } catch (_) {
                showToast("Could not access clipboard.", "warning");
            }
        });
    });

    container.querySelector("#tl-person-filter")?.addEventListener("change", (e) => {
        timelinePersonFilter = e.target.value;
        renderNotes(container, navigate);
    });
    container.querySelector("#tl-cat-filter")?.addEventListener("change", (e) => {
        timelineCatFilter = e.target.value;
        renderNotes(container, navigate);
    });
    container.querySelector("#tl-year-filter")?.addEventListener("change", (e) => {
        timelineYearFilter = e.target.value;
        renderNotes(container, navigate);
    });

    container.querySelectorAll(".tl-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const ev = state.timeline.find((x) => x.id === btn.dataset.tlId);
            if (ev) openTimelineModal(ev);
        });
    });

    container.querySelectorAll(".tl-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const ev = state.timeline.find((x) => x.id === btn.dataset.tlId);
            const ok = await confirmDeleteModal({
                title: "Delete milestone?",
                itemName: ev?.title || "Timeline milestone"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "timeline", btn.dataset.tlId));
            showToast("Timeline entry removed.", "info");
        });
    });
}

// ============================================================================
// VIEW 2: GOALS & HABITS TRACKER (TRACKER-WIRED SUBTABS)
// ============================================================================

export function renderGoals(container, navigate) {
    if (!container) return;

    const rawTrackers = resolveGoalsTrackers(state.profiles, state.activeProfileId);

    // Handle exact deep-link jumps from Notifications & Universal Search
    const deepLink = consumePendingDeepLink("goals");
    if (deepLink) {
        if (deepLink.subtab === "habits" || deepLink.kind === "habit") {
            activeGoalsTab = "habits";
        } else if (deepLink.subtab === "goals" || deepLink.kind === "goal") {
            activeGoalsTab = "goals";
            goalCategoryFilter = "all";
            showCompletedGoals = true;
        } else if (deepLink.itemId) {
            if ((state.goals || []).some((g) => g.id === deepLink.itemId)) {
                activeGoalsTab = "goals";
                goalCategoryFilter = "all";
                showCompletedGoals = true;
            } else if ((state.habits || []).some((h) => h.id === deepLink.itemId)) {
                activeGoalsTab = "habits";
            }
        }
        if (!rawTrackers[activeGoalsTab]) {
            showAllGoalsTabs = true;
        }
    }

    const goalsTrackers = showAllGoalsTabs
        ? { ...rawTrackers, habits: true, goals: true }
        : rawTrackers;

    if (!goalsTrackers[activeGoalsTab]) {
        activeGoalsTab = goalsTrackers.habits ? "habits" : "goals";
    }

    const habitsBase = filterByActiveProfile(state.habits);
    const goalsBase = filterByActiveProfile(state.goals);
    const highlightId = deepLink?.itemId || "";
    const habits = highlightId && !habitsBase.some((h) => h.id === highlightId)
        ? [...habitsBase, ...(state.habits || []).filter((h) => h.id === highlightId)]
        : habitsBase;
    const goals = highlightId && !goalsBase.some((g) => g.id === highlightId)
        ? [...goalsBase, ...(state.goals || []).filter((g) => g.id === highlightId)]
        : goalsBase;

    const todayISO = getTodayISO();

    const doneToday = habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;
    const habitPct = habits.length > 0 ? Math.round((doneToday / habits.length) * 100) : 0;
    const bestStreak = habits.reduce((max, h) => Math.max(max, calculateHabitStreak(h.completedDates || [])), 0);
    const activeGoalsCount = goals.filter((g) => !g.completed).length;
    const completedGoalsCount = goals.filter((g) => g.completed).length;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(234,179,8,0.16), rgba(249,115,22,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("goals", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            Daily Consistency, Fitness, Reading &amp; Life Milestones
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Goals &amp; Habits</h1>
                        <p class="text-sm muted-text mt-0.5">Build daily streaks across a 7-day habit grid and break big personal or family goals into step-by-step milestones.</p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    ${goalsTrackers.habits ? `
                        <button type="button" id="goals-add-habit-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                            + New Habit
                        </button>
                    ` : ""}
                    ${goalsTrackers.goals ? `
                        <button type="button" id="goals-add-goal-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                            + New Goal
                        </button>
                    ` : ""}
                </div>
            </section>

            <!-- KPI SUMMARY -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Today's Habits</p>
                    <p class="font-display text-2xl font-extrabold mt-1">${doneToday} / ${habits.length}</p>
                    <p class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">${habitPct}% complete</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Top Active Streak</p>
                    <p class="font-display text-2xl font-extrabold text-amber-500 mt-1">${bestStreak}d</p>
                    <p class="text-[11px] muted-text">Consecutive days</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Active Goals</p>
                    <p class="font-display text-2xl font-extrabold mt-1">${activeGoalsCount}</p>
                    <p class="text-[11px] muted-text">In progress</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Completed Goals</p>
                    <p class="font-display text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">${completedGoalsCount}</p>
                    <p class="text-[11px] muted-text">Synced to Life Timeline</p>
                </div>
            </section>

            <!-- TRACKER-WIRED SUBTABS -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${goalsTrackers.habits ? `
                        <button type="button" data-goals-tab="habits" class="subtab-btn inline-flex items-center gap-1.5 ${activeGoalsTab === "habits" ? "active" : ""}">
                            ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                            <span>Habit Tracker (${habits.length})</span>
                        </button>
                    ` : ""}
                    ${goalsTrackers.goals ? `
                        <button type="button" data-goals-tab="goals" class="subtab-btn inline-flex items-center gap-1.5 ${activeGoalsTab === "goals" ? "active" : ""}">
                            ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                            <span>Goals &amp; Milestones (${goals.length})</span>
                        </button>
                    ` : ""}
                </div>

                ${(rawTrackers.hiddenTabCount > 0 || showAllGoalsTabs) ? `
                    <button type="button" id="goals-toggle-all-tabs-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                        ${showAllGoalsTabs ? "Profile Trackers" : `All Tabs (+${rawTrackers.hiddenTabCount})`}
                    </button>
                ` : ""}
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeGoalsTab === "habits"
                    ? renderHabitsTab(habits)
                    : renderGoalsListTab(goals)
                }
            </div>
        </div>
    `;

    bindGoalsEvents(container, navigate, habits, goals);

    if (highlightId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(highlightId);
            const targetEl = activeGoalsTab === "habits"
                ? container.querySelector(`[data-habit-card="${safeId}"]`)
                : container.querySelector(`[data-goal-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

function renderHabitsTab(habits) {
    const last7 = getLast7DaysISO();
    const todayISO = getTodayISO();

    if (habits.length === 0) {
        return `
            <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                <div class="flex justify-center">${renderKawaiiIcon("sparkles", { size: "xl" })}</div>
                <h3 class="font-display font-bold text-lg">Start your first daily habit</h3>
                <p class="text-xs muted-text">Track water, 20-minute reading, stretching, family dinner, language practice, or bedtime routines.</p>
            </div>
        `;
    }

    return `
        <div class="surface-card rounded-3xl p-5 overflow-x-auto custom-scroll">
            <table class="w-full min-w-[650px] border-separate border-spacing-y-2">
                <thead>
                    <tr class="text-[11px] font-extrabold uppercase tracking-wider muted-text">
                        <th class="text-left pb-2 pl-2">Habit</th>
                        ${last7.map((d) => `
                            <th class="text-center pb-2 ${d.iso === todayISO ? "text-indigo-500" : ""}">
                                <div>${d.shortDay}</div>
                                <div class="text-[10px] font-semibold">${d.dayNum}</div>
                            </th>
                        `).join("")}
                        <th class="text-center pb-2">Streak</th>
                        <th class="text-right pb-2 pr-2">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${habits.map((h) => {
                        const doneSet = new Set(h.completedDates || []);
                        const streak = calculateHabitStreak(h.completedDates || []);
                        const person = getProfileById(h.profileId);
                        const kwIcon = resolveHabitKwIcon(h.icon);
                        return `
                            <tr data-habit-card="${escapeHtml(h.id)}" class="subtle-card">
                                <td class="py-3 pl-3 pr-2 rounded-l-2xl">
                                    <div class="flex items-center gap-2.5">
                                        <span class="w-9 h-9 rounded-2xl bg-white/50 dark:bg-white/10 inline-flex items-center justify-center flex-shrink-0">
                                            ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                                        </span>
                                        <div class="min-w-0">
                                            <p class="font-bold text-sm truncate">${escapeHtml(h.title)}</p>
                                            <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                                <span>${escapeHtml(h.category || "Daily")}</span>
                                                ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                ${last7.map((d) => {
                                    const checked = doneSet.has(d.iso);
                                    return `
                                        <td class="text-center py-3">
                                            <button
                                                type="button"
                                                class="habit-cell-btn w-8 h-8 rounded-xl font-bold text-xs transition-all ${checked ? "btn-primary shadow-sm" : "btn-secondary"}"
                                                data-habit-id="${escapeHtml(h.id)}"
                                                data-habit-date="${d.iso}"
                                                title="${d.iso}"
                                            >
                                                ${checked ? "✓" : ""}
                                            </button>
                                        </td>
                                    `;
                                }).join("")}
                                <td class="text-center py-3">
                                    <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">${streak}d</span>
                                </td>
                                <td class="text-right py-3 pr-3 rounded-r-2xl">
                                    <div class="inline-flex items-center gap-1">
                                        <button type="button" class="habit-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-habit-id="${escapeHtml(h.id)}" title="Edit habit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="habit-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-habit-id="${escapeHtml(h.id)}" title="Delete habit">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function renderGoalsListTab(goals) {
    const filtered = goals
        .filter((g) => goalCategoryFilter === "all" || (g.category || "Personal") === goalCategoryFilter)
        .filter((g) => showCompletedGoals || !g.completed)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.targetDate || "9999").localeCompare(b.targetDate || "9999"));

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-gcat-filter="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${goalCategoryFilter === "all" ? "app-pill" : "btn-secondary"}">All</button>
                    ${GOAL_CATEGORIES.map((c) => `
                        <button type="button" data-gcat-filter="${c.id}" class="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${goalCategoryFilter === c.id ? "app-pill" : "btn-secondary"}">
                            ${renderKawaiiIcon(c.kwIcon, { size: "xs", animate: false })}
                            <span>${c.id}</span>
                        </button>
                    `).join("")}
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="goals-show-done-cb" class="app-checkbox" ${showCompletedGoals ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("goals", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No goals in this view</h3>
                    <p class="text-xs muted-text">Add fitness goals, reading goals, savings targets, or family milestones.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${filtered.map((g) => {
                        const prog = Number(g.progress) || 0;
                        const person = getProfileById(g.profileId);
                        const steps = Array.isArray(g.milestones) ? g.milestones : [];
                        const catMeta = GOAL_CATEGORIES.find((c) => c.id === g.category) || GOAL_CATEGORIES[0];

                        return `
                            <article data-goal-card="${escapeHtml(g.id)}" class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 ${g.completed ? "border-emerald-400/60" : ""}">
                                <div class="space-y-3">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0">
                                            <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${g.completed ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                                                ${renderKawaiiIcon(g.completed ? "sparkles" : catMeta.kwIcon, { size: "xs", animate: false })}
                                                <span>${g.completed ? "Achieved" : catMeta.id}</span>
                                            </span>
                                            <h3 class="font-display font-bold text-lg mt-1.5 break-words">${escapeHtml(g.title)}</h3>
                                            <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                                <span>${g.targetDate ? `Target: ${escapeHtml(formatDateShort(g.targetDate))}` : "Flexible timeline"}</span>
                                                ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                            </div>
                                        </div>
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="goal-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-goal-id="${escapeHtml(g.id)}" title="Edit goal">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="goal-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-goal-id="${escapeHtml(g.id)}" title="Delete goal">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <div class="flex justify-between text-xs font-bold mb-1">
                                            <span>Progress</span>
                                            <span class="accent-gradient-text">${prog}%</span>
                                        </div>
                                        <input type="range" min="0" max="100" step="5" value="${prog}" class="goal-prog-slider w-full accent-amber-500" data-goal-id="${escapeHtml(g.id)}">
                                    </div>

                                    ${steps.length > 0 ? `
                                        <div class="space-y-1.5 pt-2 border-t app-border">
                                            <p class="text-[11px] font-bold muted-text">Milestones:</p>
                                            ${steps.map((st, idx) => `
                                                <label class="flex items-center gap-2 text-xs cursor-pointer">
                                                    <input type="checkbox" class="app-checkbox goal-step-cb" data-goal-id="${escapeHtml(g.id)}" data-step-idx="${idx}" ${st.done ? "checked" : ""}>
                                                    <span class="${st.done ? "line-through muted-text" : "font-medium"}">${escapeHtml(st.title)}</span>
                                                </label>
                                            `).join("")}
                                        </div>
                                    ` : ""}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// --- HABIT & GOAL ADD/EDIT MODALS ---

function openHabitModal(existing = null) {
    const isEdit = Boolean(existing);
    const h = existing || {
        title: "",
        icon: "sparkles",
        category: "Wellness",
        profileId: state.activeProfileId || "all"
    };
    let pickedIcon = resolveHabitKwIcon(h.icon);

    openModal(isEdit ? "Edit Daily Habit" : "Create Daily Habit", `
        <form id="habit-add-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(h.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Drink 8 glasses of water, Read 20 mins, 10k steps">
            <div>
                <p class="text-xs font-semibold muted-text mb-1.5">Kawaii Icon</p>
                <div class="grid grid-cols-4 sm:grid-cols-6 gap-1.5" id="habit-icon-grid">
                    ${HABIT_KW_ICONS.map((ic) => `
                        <button type="button" data-hic="${ic.id}" class="product-icon-choice ${ic.id === pickedIcon ? "selected" : ""}" title="${escapeHtml(ic.label)}">
                            ${renderKawaiiIcon(ic.id, { size: "sm", animate: false })}
                            <span class="text-[9px] font-bold truncate w-full text-center">${escapeHtml(ic.label)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <input name="category" value="${escapeHtml(h.category || "Wellness")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category (Wellness, Study)">
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(h.profileId || "all", true)}
                </select>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="habit-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add Habit"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#habit-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelectorAll("#habit-icon-grid button").forEach((b) => {
                b.addEventListener("click", () => {
                    pickedIcon = b.dataset.hic;
                    bodyEl.querySelectorAll("#habit-icon-grid button").forEach((x) => {
                        x.classList.toggle("selected", x.dataset.hic === pickedIcon);
                    });
                });
            });
            bodyEl.querySelector("#habit-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    title: fd.get("title").trim(),
                    icon: pickedIcon,
                    category: (fd.get("category") || "Daily").trim(),
                    profileId: fd.get("profileId") || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "habits", h.id), payload);
                    showToast("Habit updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "habits"), {
                        ...payload,
                        completedDates: [],
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Habit added!", "success");
                }
                closeModal();
            });
        }
    });
}

function openGoalModal(existing = null) {
    const isEdit = Boolean(existing);
    const g = existing || {
        title: "",
        category: "Personal",
        targetDate: "",
        profileId: state.activeProfileId || "all",
        milestones: [],
        progress: 0
    };
    const stepsText = (g.milestones || []).map((s) => s.title).join("\n");

    openModal(isEdit ? "Edit Goal" : "Create Personal or Family Goal", `
        <form id="goal-add-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(g.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Run a half-marathon, Read 24 books, Learn Piano">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${GOAL_CATEGORIES.map((c) => `<option value="${c.id}" ${(g.category || "Personal") === c.id ? "selected" : ""}>${c.id}</option>`).join("")}
                </select>
                <input type="date" name="targetDate" value="${escapeHtml(g.targetDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                ${renderProfileSelectOptions(g.profileId || "all", true)}
            </select>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Milestones / Steps (one per line, optional)</label>
                <textarea name="milestones" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Sign up for race&#10;Complete 5K training&#10;Run 10K practice">${escapeHtml(stepsText)}</textarea>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="goal-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Goal"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#goal-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#goal-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const doneMap = new Map((g.milestones || []).map((s) => [s.title, Boolean(s.done)]));
                const milestones = (fd.get("milestones") || "")
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((title) => ({ title, done: Boolean(doneMap.get(title)) }));

                const payload = {
                    title: fd.get("title").trim(),
                    category: fd.get("category") || "Personal",
                    targetDate: fd.get("targetDate") || "",
                    profileId: fd.get("profileId") || "all",
                    milestones,
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "goals", g.id), payload);
                    showToast("Goal updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "goals"), {
                        ...payload,
                        progress: 0,
                        completed: false,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Goal created!", "success");
                }
                closeModal();
            });
        }
    });
}

function bindGoalsEvents(container, navigate, habits, goals) {
    container.querySelector("#goals-add-habit-btn")?.addEventListener("click", () => openHabitModal(null));
    container.querySelector("#goals-add-goal-btn")?.addEventListener("click", () => openGoalModal(null));

    container.querySelector("#goals-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllGoalsTabs = !showAllGoalsTabs;
        renderGoals(container, navigate);
    });

    container.querySelectorAll("[data-goals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeGoalsTab = btn.dataset.goalsTab;
            renderGoals(container, navigate);
        });
    });

    container.querySelectorAll(".habit-cell-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const habit = habits.find((h) => h.id === btn.dataset.habitId);
            const dateStr = btn.dataset.habitDate;
            if (!habit || !dateStr) return;
            const set = new Set(habit.completedDates || []);
            const adding = !set.has(dateStr);
            if (adding) set.add(dateStr);
            else set.delete(dateStr);

            await updateDoc(householdDocRef(state.householdId, "habits", habit.id), {
                completedDates: Array.from(set).sort()
            });

            if (adding) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 16, rect.top + 16);
            }
        });
    });

    container.querySelectorAll(".habit-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const habit = habits.find((h) => h.id === btn.dataset.habitId);
            if (habit) openHabitModal(habit);
        });
    });

    container.querySelectorAll(".habit-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const habit = habits.find((h) => h.id === btn.dataset.habitId);
            const ok = await confirmDeleteModal({
                title: "Delete habit?",
                itemName: habit?.title || "Daily habit"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "habits", btn.dataset.habitId));
            showToast("Habit removed.", "info");
        });
    });

    container.querySelectorAll("[data-gcat-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            goalCategoryFilter = btn.dataset.gcatFilter;
            renderGoals(container, navigate);
        });
    });
    container.querySelector("#goals-show-done-cb")?.addEventListener("change", (e) => {
        showCompletedGoals = e.target.checked;
        renderGoals(container, navigate);
    });

    const updateGoalProgress = async (goal, nextProg, milestonesPatch = null) => {
        const wasDone = Boolean(goal.completed);
        const nowDone = nextProg >= 100;
        const updates = {
            progress: nextProg,
            completed: nowDone,
            completedAt: nowDone ? (goal.completedAt || new Date().toISOString()) : null,
            updatedAt: serverTimestamp()
        };
        if (milestonesPatch) updates.milestones = milestonesPatch;

        await updateDoc(householdDocRef(state.householdId, "goals", goal.id), updates);

        if (nowDone && !wasDone) {
            showToast(`Goal achieved: "${goal.title}"! Logged to Life Timeline.`, "success");
            await evaluateCustomRules("goal_completed", {
                title: goal.title,
                category: goal.category,
                profileId: goal.profileId
            }, showToast);
        }
    };

    container.querySelectorAll(".goal-prog-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const goal = goals.find((g) => g.id === sl.dataset.goalId);
            if (goal) await updateGoalProgress(goal, Number(sl.value) || 0);
        });
    });

    container.querySelectorAll(".goal-step-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            const goal = goals.find((g) => g.id === cb.dataset.goalId);
            if (!goal) return;
            const idx = Number(cb.dataset.stepIdx);
            const nextSteps = (goal.milestones || []).map((s, i) => i === idx ? { ...s, done: cb.checked } : s);
            const doneCount = nextSteps.filter((s) => s.done).length;
            const autoProg = nextSteps.length > 0 ? Math.round((doneCount / nextSteps.length) * 100) : goal.progress;
            await updateGoalProgress(goal, autoProg, nextSteps);
        });
    });

    container.querySelectorAll(".goal-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const goal = goals.find((g) => g.id === btn.dataset.goalId);
            if (goal) openGoalModal(goal);
        });
    });

    container.querySelectorAll(".goal-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const goal = goals.find((g) => g.id === btn.dataset.goalId);
            const ok = await confirmDeleteModal({
                title: "Delete goal?",
                itemName: goal?.title || "Goal"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "goals", btn.dataset.goalId));
            showToast("Goal deleted.", "info");
        });
    });
}
