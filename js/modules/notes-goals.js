// ============================================================================
// LumaLife — Notes, Journal, Vault, Universal Life Timeline, Habits & Goals
// Exports: renderNotes(container, navigate), renderGoals(container, navigate)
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
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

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

const NOTE_COLORS = [
    { id: "lavender", label: "Lavender", dot: "#8b5cf6" },
    { id: "pink",     label: "Rose",     dot: "#ec4899" },
    { id: "teal",     label: "Teal",     dot: "#14b8a6" },
    { id: "yellow",   label: "Amber",    dot: "#eab308" },
    { id: "sky",      label: "Sky",      dot: "#0ea5e9" }
];

const NOTEBOOKS = ["General", "Family", "Work", "School", "Health", "Ideas", "Recipes", "Home"];

const GOAL_CATEGORIES = [
    { id: "Personal", icon: "✨" },
    { id: "Fitness",  icon: "🏃" },
    { id: "Family",   icon: "👨‍👩‍👧" },
    { id: "Career",   icon: "💼" },
    { id: "Learning", icon: "🎓" },
    { id: "Finance",  icon: "💰" },
    { id: "Reading",  icon: "📖" },
    { id: "Creative", icon: "🎨" }
];

const HABIT_ICONS = ["💧", "🏃", "📖", "🧘", "🥗", "💊", "🧹", "✍️", "😴", "🎸", "🚶", "⭐"];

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

    // If not done today yet, allow streak to continue from yesterday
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

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(139,92,246,0.14), rgba(236,72,153,0.10));">
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                        Notebooks, Personal Journal, Vault &amp; Family History
                    </p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">📓 Notes &amp; Life Timeline</h1>
                    <p class="text-sm muted-text mt-1">Keep personal or shared notebooks, daily gratitude reflections, sensitive document references, and a searchable timeline of life milestones.</p>
                </div>

                <div class="flex flex-wrap gap-2">
                    <button type="button" id="notes-add-milestone-btn" class="btn-secondary px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold">
                        + Timeline Memory
                    </button>
                    <button type="button" id="notes-new-btn" class="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm">
                        + New Note
                    </button>
                </div>
            </section>

            <!-- SUBTABS -->
            <div class="subtab-bar">
                <button type="button" data-notes-tab="notes" class="subtab-btn ${activeNotesTab === "notes" ? "active" : ""}">📓 Notebooks (${regularNotes.length})</button>
                <button type="button" data-notes-tab="journal" class="subtab-btn ${activeNotesTab === "journal" ? "active" : ""}">💛 Journal &amp; Gratitude (${journalEntries.length})</button>
                <button type="button" data-notes-tab="vault" class="subtab-btn ${activeNotesTab === "vault" ? "active" : ""}">🔐 Info &amp; Doc Vault (${vaultItems.length})</button>
                <button type="button" data-notes-tab="timeline" class="subtab-btn ${activeNotesTab === "timeline" ? "active" : ""}">🕰️ Universal Life Timeline (${state.timeline.length})</button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeNotesTab === "notes"
                    ? renderNotebooksTab(regularNotes)
                    : activeNotesTab === "journal"
                        ? renderJournalGratitudeTab(journalEntries)
                        : activeNotesTab === "vault"
                            ? renderVaultTab(vaultItems, canUseVault)
                            : renderUniversalTimelineTab()
                }
            </div>
        </div>
    `;

    bindNotesEvents(container, navigate, allNotes, canUseVault);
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
                <input id="notes-search-inp" type="search" value="${escapeHtml(noteSearchTerm)}" class="app-input flex-1 min-w-[200px] max-w-md px-3.5 py-2 rounded-xl text-sm" placeholder="Search notes & notebooks...">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-nb-filter="all" class="px-3 py-1.5 rounded-xl text-xs font-bold ${noteNotebookFilter === "all" ? "app-pill" : "btn-secondary"}">All</button>
                    ${NOTEBOOKS.slice(0, 6).map((nb) => `
                        <button type="button" data-nb-filter="${escapeHtml(nb)}" class="px-3 py-1.5 rounded-xl text-xs font-semibold ${noteNotebookFilter === nb ? "app-pill" : "btn-secondary"}">${escapeHtml(nb)}</button>
                    `).join("")}
                </div>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">📓</div>
                    <h3 class="font-display font-bold text-lg">No notes found</h3>
                    <p class="text-xs muted-text">Create personal private notes or shared family notebooks with images and color tags.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    ${filtered.map((n) => {
                        const colorClass = `note-color-${n.color || "lavender"}`;
                        const isPriv = n._storage === "private" || n.isPrivate;
                        return `
                            <article class="note-card surface-card flex flex-col justify-between gap-3 cursor-pointer ${colorClass}" data-open-note-id="${escapeHtml(n.id)}">
                                <div class="space-y-2">
                                    ${n.imageUrl ? `<img src="${escapeHtml(n.imageUrl)}" alt="Note attachment" class="w-full h-36 object-cover rounded-xl">` : ""}
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/25">
                                            ${escapeHtml(n.notebook || "General")}
                                        </span>
                                        <span class="text-[10px] font-bold muted-text">${isPriv ? "🔒 Private" : "🏡 Shared"}</span>
                                    </div>
                                    <h3 class="font-display font-bold text-base break-words">${escapeHtml(n.title || "Untitled Note")}</h3>
                                    <p class="text-xs secondary-text whitespace-pre-wrap line-clamp-4">${escapeHtml(n.content || "")}</p>
                                </div>
                                <div class="flex items-center justify-between pt-2 border-t app-border text-[11px] muted-text">
                                    <span>${n.date ? escapeHtml(formatDateShort(n.date)) : (n.createdAtMs ? escapeHtml(new Date(n.createdAtMs).toLocaleDateString()) : "Recent")}</span>
                                    ${canEditOrDeleteNote(n) ? `
                                        <div class="flex gap-1">
                                            <button type="button" class="note-edit-btn icon-btn p-1 rounded-lg" data-note-id="${escapeHtml(n.id)}" title="Edit">✏️</button>
                                            <button type="button" class="note-del-btn icon-btn p-1 rounded-lg text-rose-500" data-note-id="${escapeHtml(n.id)}" title="Delete">🗑️</button>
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
            <!-- Quick Gratitude & Reflection Composer -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div>
                    <h2 class="font-display font-bold text-lg">💛 Daily Gratitude &amp; Journal</h2>
                    <p class="text-xs muted-text">Capture today's highlights, reflections, or three things you're grateful for.</p>
                </div>

                <form id="quick-journal-form" class="space-y-3">
                    <div class="grid grid-cols-2 gap-2">
                        <select name="noteType" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                            <option value="gratitude">💛 Daily Gratitude</option>
                            <option value="journal">✍️ Personal Journal</option>
                        </select>
                        <input type="date" name="date" value="${getTodayISO()}" class="app-input px-3 py-2 rounded-xl text-xs">
                    </div>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Headline or Mood (e.g., Grateful for sunny family walk)">
                    <textarea name="content" rows="4" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="1. Something that made me smile today...&#10;2. Someone I appreciate...&#10;3. A small win..."></textarea>
                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input type="checkbox" name="isPrivate" checked class="app-checkbox">
                        <span>🔒 Keep strictly private (only visible to me)</span>
                    </label>
                    <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Entry</button>
                </form>
            </section>

            <!-- Chronological Journal Feed -->
            <section class="lg:col-span-7 space-y-3">
                <h3 class="font-display font-bold text-sm uppercase tracking-wider muted-text px-1">Past Reflections (${entries.length})</h3>
                ${entries.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center text-xs muted-text">Your reflections and gratitude entries will appear here.</div>
                ` : entries.map((e) => {
                    const isGrat = e.noteType === "gratitude";
                    const isPriv = e._storage === "private" || e.isPrivate;
                    return `
                        <article class="surface-card rounded-2xl p-4 space-y-2 border-l-4 ${isGrat ? "border-amber-400" : "border-violet-400"}">
                            <div class="flex items-start justify-between gap-2">
                                <div>
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full app-pill">
                                        ${isGrat ? "💛 Gratitude" : "✍️ Journal"} • ${isPriv ? "🔒 Private" : "🏡 Shared"}
                                    </span>
                                    <h4 class="font-display font-bold text-base mt-1.5">${escapeHtml(e.title)}</h4>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-[11px] muted-text">${escapeHtml(formatDateShort(e.date || getTodayISO()))}</span>
                                    ${canEditOrDeleteNote(e) ? `<button type="button" class="note-del-btn icon-btn p-1 text-rose-500 text-xs" data-note-id="${escapeHtml(e.id)}">🗑️</button>` : ""}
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
                <div class="text-4xl">🔒</div>
                <h3 class="font-display font-bold text-lg">Important Information Vault Restricted</h3>
                <p class="text-xs muted-text">Shared vault documents are restricted for Child roles in backend security rules.</p>
            </div>
        `;
    }

    return `
        <div class="space-y-4">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="font-display font-bold text-base">🔐 Digital Document Storage &amp; Important Info Vault</h2>
                    <p class="text-xs muted-text">Store passport IDs, insurance policies, emergency contacts, Wi-Fi/gate codes, or cloud document links with masked viewing.</p>
                </div>
                <button type="button" id="vault-add-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ Add Vault Record</button>
            </div>

            ${vaultItems.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">🔐</div>
                    <h3 class="font-display font-bold text-lg">Your vault is empty</h3>
                    <p class="text-xs muted-text">Private vault records are saved strictly to your personal Firestore path; shared vault records are admin-protected.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${vaultItems.map((v) => {
                        const isRevealed = revealedVaultIds.has(v.id);
                        const isPriv = v._storage === "private" || v.isPrivate;
                        return `
                            <article class="surface-card rounded-2xl p-4 space-y-3 border-l-4 border-indigo-500">
                                <div class="flex items-start justify-between gap-2">
                                    <div>
                                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full subtle-card">
                                            ${escapeHtml(v.notebook || "Document")} • ${isPriv ? "🔒 Personal Only" : "🛡️ Admins & Creator"}
                                        </span>
                                        <h3 class="font-display font-bold text-base mt-1.5">${escapeHtml(v.title)}</h3>
                                    </div>
                                    ${canEditOrDeleteNote(v) ? `<button type="button" class="note-del-btn icon-btn p-1 text-rose-500 text-xs" data-note-id="${escapeHtml(v.id)}">🗑️</button>` : ""}
                                </div>

                                <div class="subtle-card p-3 font-mono text-xs break-words whitespace-pre-wrap">
                                    ${isRevealed ? escapeHtml(v.content || "") : "••••••••••••••••••••••••"}
                                </div>

                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex gap-1.5">
                                        <button type="button" class="vault-reveal-btn btn-secondary px-3 py-1 rounded-lg text-xs font-bold" data-vault-id="${escapeHtml(v.id)}">
                                            ${isRevealed ? "🙈 Hide" : "👁️ Reveal"}
                                        </button>
                                        <button type="button" class="vault-copy-btn btn-secondary px-3 py-1 rounded-lg text-xs font-bold" data-vault-id="${escapeHtml(v.id)}">📋 Copy</button>
                                    </div>
                                    ${v.docUrl ? `<a href="${escapeHtml(v.docUrl)}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline">Open File ↗</a>` : ""}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// --- SUBTAB 4: UNIVERSAL LIFE TIMELINE & ACTIVITY HISTORY ---

function buildCombinedTimelineEvents() {
    const events = [];

    // 1. Explicit Universal Life Timeline records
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

    // 2. Auto-included Profile Birthdates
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

    // 3. Auto-included Completed Goals (if not already explicitly logged)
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

    // 4. Auto-included Travel Memories from Extras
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

function renderUniversalTimelineTab() {
    const allEvents = buildCombinedTimelineEvents();
    const years = Array.from(new Set(allEvents.map((e) => (e.date || "").slice(0, 4)).filter(Boolean))).sort().reverse();

    const effectivePerson = state.activeProfileId !== "all" && timelinePersonFilter === "all"
        ? state.activeProfileId
        : timelinePersonFilter;

    const filtered = allEvents.filter((ev) => {
        if (effectivePerson !== "all" && ev.profileId !== effectivePerson && ev.profileId !== "all") return false;
        if (timelineCatFilter !== "all" && ev.category !== timelineCatFilter) return false;
        if (timelineYearFilter !== "all" && !(ev.date || "").startsWith(timelineYearFilter)) return false;
        return true;
    });

    return `
        <div class="space-y-5">
            <!-- Filter Bar -->
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-2">
                    <select id="tl-person-filter" class="app-input px-3 py-1.5 rounded-xl text-xs font-semibold">
                        ${renderProfileSelectOptions(effectivePerson, true)}
                    </select>
                    <select id="tl-cat-filter" class="app-input px-3 py-1.5 rounded-xl text-xs font-semibold">
                        <option value="all" ${timelineCatFilter === "all" ? "selected" : ""}>All Categories</option>
                        ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}" ${timelineCatFilter === c.id ? "selected" : ""}>${c.icon} ${c.label}</option>`).join("")}
                    </select>
                    <select id="tl-year-filter" class="app-input px-3 py-1.5 rounded-xl text-xs font-semibold">
                        <option value="all" ${timelineYearFilter === "all" ? "selected" : ""}>All Years</option>
                        ${years.map((y) => `<option value="${y}" ${timelineYearFilter === y ? "selected" : ""}>${y}</option>`).join("")}
                    </select>
                </div>
                <button type="button" id="tl-add-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ Add Life Milestone</button>
            </div>

            <!-- Timeline Rail -->
            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">🕰️</div>
                    <h3 class="font-display font-bold text-lg">No timeline events match these filters</h3>
                    <p class="text-xs muted-text">Record graduations, trips, first steps, anniversaries, work milestones, and family memories.</p>
                </div>
            ` : `
                <div class="timeline-rail space-y-4">
                    ${filtered.map((ev) => {
                        const meta = getTimelineCategoryMeta(ev.category);
                        const person = getProfileById(ev.profileId);
                        return `
                            <article class="timeline-node surface-card rounded-2xl p-4 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill">${meta.icon} ${escapeHtml(meta.label)}</span>
                                        <span class="text-xs font-bold muted-text">📅 ${escapeHtml(formatDateShort(ev.date))}</span>
                                        ${person ? `<span class="text-xs font-semibold subtle-card px-2 py-0.5">${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}</span>` : ""}
                                    </div>
                                    ${ev.source === "timeline" ? `<button type="button" class="tl-del-btn icon-btn p-1 text-rose-500 text-xs" data-tl-id="${escapeHtml(ev.id)}" title="Delete">🗑️</button>` : `<span class="text-[10px] font-semibold muted-text">Auto-synced</span>`}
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

// --- NOTES, VAULT & TIMELINE MODALS ---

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

    openModal(isEdit ? "✏️ Edit Note" : (isVault ? "🔐 Add Vault Document / Secret" : "📓 New Note"), `
        <form id="note-editor-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(n.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="${isVault ? "e.g., Passport Info, Insurance Policy #, Home Wi-Fi" : "Note Title"}">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Category" : "Notebook"}</label>
                    <select name="notebook" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        ${(isVault ? ["IDs & Policies", "Medical", "Financial", "Home & Wi-Fi", "Legal", "Other"] : NOTEBOOKS).map((nb) => `
                            <option value="${escapeHtml(nb)}" ${n.notebook === nb ? "selected" : ""}>${escapeHtml(nb)}</option>
                        `).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Document Link (Optional)" : "Image URL (Optional)"}</label>
                    <input type="url" name="${isVault ? "docUrl" : "imageUrl"}" value="${escapeHtml(isVault ? (n.docUrl || "") : (n.imageUrl || ""))}" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="https://...">
                </div>
            </div>

            <textarea name="content" rows="5" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="${isVault ? "Policy numbers, notes, account details..." : "Write your note..."}">${escapeHtml(n.content || "")}</textarea>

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

            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">${isEdit ? "Save Changes" : "Save"}</button>
        </form>
    `, {
        onMount: (bodyEl) => {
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
                        showToast("Note updated!", "success");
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
    });
}

function openAddTimelineModal() {
    openModal("🕰️ Add Universal Life Timeline Milestone", `
        <form id="tl-add-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., First Day of School, Bought Our First Home, Ran a 5K">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}">${c.icon} ${c.label}</option>`).join("")}
                </select>
                <input type="date" name="date" value="${getTodayISO()}" required class="app-input px-3 py-2 rounded-xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="profileId" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
                <input type="url" name="imageUrl" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Photo URL (optional)">
            </div>
            <textarea name="description" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Story, details, or reflection for your family history..."></textarea>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add to Life Timeline</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#tl-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "timeline"), {
                    title: fd.get("title").trim(),
                    category: fd.get("category") || "memory",
                    date: fd.get("date") || getTodayISO(),
                    profileId: fd.get("profileId") || "all",
                    imageUrl: (fd.get("imageUrl") || "").trim(),
                    description: (fd.get("description") || "").trim(),
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Added to Universal Life Timeline! 🕰️", "success");
            });
        }
    });
}

function bindNotesEvents(container, navigate, allNotes, canUseVault) {
    container.querySelector("#notes-new-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: false }));
    container.querySelector("#notes-add-milestone-btn")?.addEventListener("click", openAddTimelineModal);
    container.querySelector("#vault-add-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: true }));
    container.querySelector("#tl-add-btn")?.addEventListener("click", openAddTimelineModal);

    container.querySelectorAll("[data-notes-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeNotesTab = btn.dataset.notesTab;
            renderNotes(container, navigate);
        });
    });

    // Notebooks filter & search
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

    // Open note viewer on card click
    container.querySelectorAll("[data-open-note-id]").forEach((card) => {
        card.addEventListener("click", (e) => {
            if (e.target.closest("button")) return;
            const n = allNotes.find((x) => x.id === card.dataset.openNoteId);
            if (!n) return;
            openModal(n.title || "Note", `
                <div class="space-y-3">
                    ${n.imageUrl ? `<img src="${escapeHtml(n.imageUrl)}" class="w-full max-h-64 object-cover rounded-2xl">` : ""}
                    <p class="text-xs muted-text">${escapeHtml(n.notebook || "General")} • ${n.isPrivate ? "🔒 Private" : "🏡 Shared"}</p>
                    <p class="text-sm secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(n.content || "")}</p>
                </div>
            `);
        });
    });

    container.querySelectorAll(".note-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (n) openNoteEditorModal(n, { isVault: Boolean(n.isVault) });
        });
    });

    container.querySelectorAll(".note-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (!n || !canEditOrDeleteNote(n)) return;
            await deleteDoc(getNoteDocRef(n));
            showToast("Deleted entry.", "info");
        });
    });

    // Quick Journal / Gratitude form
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
        showToast("Reflection saved! 💛", "success");
    });

    // Vault Reveal & Copy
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

    // Timeline Filters & Delete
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

    container.querySelectorAll(".tl-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "timeline", btn.dataset.tlId));
            showToast("Timeline entry removed.", "info");
        });
    });
}

// ============================================================================
// VIEW 2: GOALS & HABITS TRACKER
// ============================================================================

export function renderGoals(container, navigate) {
    if (!container) return;

    const habits = filterByActiveProfile(state.habits);
    const goals = filterByActiveProfile(state.goals);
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
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Daily Consistency, Fitness, Reading &amp; Life Milestones
                    </p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">🎯 Goals &amp; Habits</h1>
                    <p class="text-sm muted-text mt-1">Build daily streaks across a 7-day habit grid and break big personal or family goals into step-by-step milestones.</p>
                </div>

                <div class="flex flex-wrap gap-2">
                    <button type="button" id="goals-add-habit-btn" class="btn-secondary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold">
                        + New Habit
                    </button>
                    <button type="button" id="goals-add-goal-btn" class="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm">
                        + New Goal
                    </button>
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
                    <p class="font-display text-2xl font-extrabold text-amber-500 mt-1">🔥 ${bestStreak}d</p>
                    <p class="text-[11px] muted-text">Consecutive days</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Active Goals</p>
                    <p class="font-display text-2xl font-extrabold mt-1">${activeGoalsCount}</p>
                    <p class="text-[11px] muted-text">In progress</p>
                </div>
                <div class="surface-card rounded-2xl p-4">
                    <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Completed Goals</p>
                    <p class="font-display text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">🏆 ${completedGoalsCount}</p>
                    <p class="text-[11px] muted-text">Synced to Life Timeline</p>
                </div>
            </section>

            <!-- SUBTABS -->
            <div class="subtab-bar">
                <button type="button" data-goals-tab="habits" class="subtab-btn ${activeGoalsTab === "habits" ? "active" : ""}">🔥 Habit Tracker (${habits.length})</button>
                <button type="button" data-goals-tab="goals" class="subtab-btn ${activeGoalsTab === "goals" ? "active" : ""}">🎯 Goals &amp; Milestones (${goals.length})</button>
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
}

function renderHabitsTab(habits) {
    const last7 = getLast7DaysISO();
    const todayISO = getTodayISO();

    if (habits.length === 0) {
        return `
            <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                <div class="text-4xl">🔥</div>
                <h3 class="font-display font-bold text-lg">Start your first daily habit</h3>
                <p class="text-xs muted-text">Track water, 20-minute reading, stretching, family dinner, language practice, or bedtime routines.</p>
            </div>
        `;
    }

    return `
        <div class="surface-card rounded-3xl p-5 overflow-x-auto custom-scroll">
            <table class="w-full min-w-[620px] border-separate border-spacing-y-2">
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
                        return `
                            <tr class="subtle-card">
                                <td class="py-3 pl-3 pr-2 rounded-l-2xl">
                                    <div class="flex items-center gap-2.5">
                                        <span class="text-xl">${escapeHtml(h.icon || "⭐")}</span>
                                        <div class="min-w-0">
                                            <p class="font-bold text-sm truncate">${escapeHtml(h.title)}</p>
                                            <p class="text-[11px] muted-text">${escapeHtml(h.category || "Daily")}${person ? ` • ${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}` : ""}</p>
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
                                    <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">🔥 ${streak}d</span>
                                </td>
                                <td class="text-right py-3 pr-3 rounded-r-2xl">
                                    <button type="button" class="habit-del-btn icon-btn p-1.5 text-rose-500 text-xs" data-habit-id="${escapeHtml(h.id)}" title="Delete">🗑️</button>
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
                    <button type="button" data-gcat-filter="all" class="px-3 py-1.5 rounded-xl text-xs font-bold ${goalCategoryFilter === "all" ? "app-pill" : "btn-secondary"}">All</button>
                    ${GOAL_CATEGORIES.map((c) => `
                        <button type="button" data-gcat-filter="${c.id}" class="px-3 py-1.5 rounded-xl text-xs font-semibold ${goalCategoryFilter === c.id ? "app-pill" : "btn-secondary"}">${c.icon} ${c.id}</button>
                    `).join("")}
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="goals-show-done-cb" class="app-checkbox" ${showCompletedGoals ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">🎯</div>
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
                            <article class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 ${g.completed ? "border-emerald-400/60" : ""}">
                                <div class="space-y-3">
                                    <div class="flex items-start justify-between gap-2">
                                        <div>
                                            <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${g.completed ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                                                ${g.completed ? "🏆 Achieved" : `${catMeta.icon} ${catMeta.id}`}
                                            </span>
                                            <h3 class="font-display font-bold text-lg mt-1.5">${escapeHtml(g.title)}</h3>
                                            <p class="text-[11px] muted-text">
                                                ${g.targetDate ? `Target: ${escapeHtml(formatDateShort(g.targetDate))}` : "Flexible timeline"}
                                                ${person ? ` • ${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}` : ""}
                                            </p>
                                        </div>
                                        <button type="button" class="goal-del-btn icon-btn p-1 text-rose-500 text-xs" data-goal-id="${escapeHtml(g.id)}">🗑️</button>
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

// --- HABIT & GOAL MODALS ---

function openAddHabitModal() {
    let pickedIcon = "⭐";
    openModal("🔥 Create Daily Habit", `
        <form id="habit-add-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Drink 8 glasses of water, Read 20 mins, 10k steps">
            <div>
                <p class="text-xs font-semibold muted-text mb-1.5">Icon</p>
                <div class="flex flex-wrap gap-1.5" id="habit-icon-grid">
                    ${HABIT_ICONS.map((ic) => `<button type="button" data-hic="${ic}" class="w-9 h-9 rounded-xl text-lg flex items-center justify-center border ${ic === pickedIcon ? "app-pill" : "btn-secondary"}">${ic}</button>`).join("")}
                </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <input name="category" value="Wellness" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Category (Wellness, Study)">
                <select name="profileId" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add Habit</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("#habit-icon-grid button").forEach((b) => {
                b.addEventListener("click", () => {
                    pickedIcon = b.dataset.hic;
                    bodyEl.querySelectorAll("#habit-icon-grid button").forEach((x) => {
                        x.className = `w-9 h-9 rounded-xl text-lg flex items-center justify-center border ${x.dataset.hic === pickedIcon ? "app-pill" : "btn-secondary"}`;
                    });
                });
            });
            bodyEl.querySelector("#habit-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "habits"), {
                    title: fd.get("title").trim(),
                    icon: pickedIcon,
                    category: (fd.get("category") || "Daily").trim(),
                    profileId: fd.get("profileId") || "all",
                    completedDates: [],
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Habit added!", "success");
            });
        }
    });
}

function openAddGoalModal() {
    openModal("🎯 Create Personal or Family Goal", `
        <form id="goal-add-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Run a half-marathon, Read 24 books, Learn Piano">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${GOAL_CATEGORIES.map((c) => `<option value="${c.id}">${c.icon} ${c.id}</option>`).join("")}
                </select>
                <input type="date" name="targetDate" class="app-input px-3 py-2 rounded-xl text-xs">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
            </select>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Milestones / Steps (one per line, optional)</label>
                <textarea name="milestones" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Sign up for race&#10;Complete 5K training&#10;Run 10K practice"></textarea>
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Create Goal</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#goal-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const milestones = (fd.get("milestones") || "")
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((title) => ({ title, done: false }));

                await addDoc(householdCol(state.householdId, "goals"), {
                    title: fd.get("title").trim(),
                    category: fd.get("category") || "Personal",
                    targetDate: fd.get("targetDate") || "",
                    profileId: fd.get("profileId") || "all",
                    milestones,
                    progress: 0,
                    completed: false,
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Goal created! 🎯", "success");
            });
        }
    });
}

function bindGoalsEvents(container, navigate, habits, goals) {
    container.querySelector("#goals-add-habit-btn")?.addEventListener("click", openAddHabitModal);
    container.querySelector("#goals-add-goal-btn")?.addEventListener("click", openAddGoalModal);

    container.querySelectorAll("[data-goals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeGoalsTab = btn.dataset.goalsTab;
            renderGoals(container, navigate);
        });
    });

    // Habit 7-day cell toggle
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

    container.querySelectorAll(".habit-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "habits", btn.dataset.habitId));
            showToast("Habit removed.", "info");
        });
    });

    // Goal filters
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

    // Goal progress update (auto-triggers rules & celebration at 100%)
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
            showToast(`🏆 Goal achieved: "${goal.title}"! Logged to Life Timeline.`, "success");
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

    container.querySelectorAll(".goal-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "goals", btn.dataset.goalId));
            showToast("Goal deleted.", "info");
        });
    });
}