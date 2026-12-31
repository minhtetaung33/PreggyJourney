// ============================================================================
// NestKnot — Notes, Scrapbook Studio, Journal, Vault, Life Timeline & Goals
// Exports: renderNotes(container, navigate), renderGoals(container, navigate)
// Twine Clothesline Polaroid Timeline • Washi-Tape Notes w/ Live Checklists
// 14 Studio Backdrops • Auto-Synced Celebrations & 7 Anniversary Subtypes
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
    saveUserPrefs,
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

import {
    BOARD_BACKDROPS,
    normalizeBackdropId,
    getBoardBackdropMeta
} from "./work/work.js";

import {
    getAllCelebrations,
    getCelebrationIcon,
    getCelebrationSummaryForYear,
    getAnniversarySubtypeMeta,
    openCelebrationStudioModal,
    openCelebrationEditorModal
} from "./celebrations.js";

// --- Local UI State: Notes & Scrapbook Timeline ---
let activeNotesTab = "studio"; // 'studio' | 'timeline' | 'journal' | 'vault'
let noteNotebookFilter = "all";
let noteSearchTerm = "";
let revealedVaultIds = new Set();

let timelinePersonFilter = "all";
let timelineCatFilter = "all";
let timelineYearFilter = "all";
let timelineSortOrder = "newest"; // 'newest' | 'oldest'
let notesCardDensity = "rich";    // 'rich' | 'compact'
let notesBackdrop = "cotton_candy";

// --- Local UI State: Goals & Habits ---
let activeGoalsTab = "habits"; // 'habits' | 'goals'
let goalCategoryFilter = "all";
let showCompletedGoals = true;
let showAllGoalsTabs = false;

const NOTE_COLORS = [
    { id: "pink",     label: "Blush Pink", dot: "#ec4899", tapeCls: "nt-tape-pink"     },
    { id: "sky",      label: "Sky Blue",   dot: "#0ea5e9", tapeCls: "nt-tape-sky"      },
    { id: "yellow",   label: "Butter",     dot: "#eab308", tapeCls: "nt-tape-yellow"   },
    { id: "teal",     label: "Mint Teal",  dot: "#14b8a6", tapeCls: "nt-tape-teal"     },
    { id: "lavender", label: "Lavender",   dot: "#8b5cf6", tapeCls: "nt-tape-lavender" }
];

const CLOTHESPIN_COLORS = [
    { id: "wood",     label: "Wood",     cls: "tl-pin-wood",     dot: "#d4a373" },
    { id: "pink",     label: "Blush",    cls: "tl-pin-pink",     dot: "#f48fb1" },
    { id: "mint",     label: "Mint",     cls: "tl-pin-mint",     dot: "#6ee7b7" },
    { id: "lavender", label: "Lavender", cls: "tl-pin-lavender", dot: "#a78bfa" },
    { id: "yellow",   label: "Honey",    cls: "tl-pin-yellow",   dot: "#f5c249" },
    { id: "sky",      label: "Sky",      cls: "tl-pin-sky",      dot: "#60a5fa" }
];

const NOTEBOOKS = ["General", "Family", "Morning", "Grocery", "Ideas", "Work", "School", "Health", "Recipes", "Home"];

const GOAL_CATEGORIES = [
    { id: "Personal", kwIcon: "sparkles" },
    { id: "Fitness",  kwIcon: "health" },
    { id: "Family",   kwIcon: "family" },
    { id: "Career",   kwIcon: "work" },
    { id: "Learning", kwIcon: "school" },
    { id: "Finance",  kwIcon: "money" },
    { id: "Reading",  kwIcon: "notes" },
    { id: "Creative", kwIcon: "customize" }
];

const HABIT_KW_ICONS = [
    { id: "hydration", label: "Water" },
    { id: "goals",     label: "Goal" },
    { id: "health",    label: "Health" },
    { id: "meals",     label: "Food" },
    { id: "notes",     label: "Read" },
    { id: "my-day",    label: "Morning" },
    { id: "household", label: "Home" },
    { id: "school",    label: "Study" },
    { id: "clock",     label: "Sleep" },
    { id: "family",    label: "Family" },
    { id: "money",     label: "Save" },
    { id: "sparkles",  label: "Sparkle" }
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
        school:      "school",
        work:        "work",
        health:      "health",
        family:      "family",
        home:        "home",
        goal:        "goals",
        anniversary: "health",
        pet:         "sparkles"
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

function formatPolaroidShortDate(iso) {
    if (!iso || iso.length < 10) return "Memory";
    const dt = new Date(`${iso.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
    return dt.toLocaleDateString(undefined, { month: "short", day: "2-digit" });
}

function getCurrentActor() {
    const linked = (state.profiles || []).find((p) => p.linkedUid === state.userId)
        || (state.activeProfileId && state.activeProfileId !== "all" ? getProfileById(state.activeProfileId) : null)
        || state.profiles?.[0]
        || null;
    return {
        uid: state.userId || "local",
        name: linked?.name || state.user?.displayName || "Family Member",
        avatar: linked?.avatar || "chibi-star",
        photoUrl: linked?.photoUrl || ""
    };
}

// ============================================================================
// CUSTOM KAWAII POLAROID ARTWORK SVGs (WHEN NO PHOTO URL IS ATTACHED)
// ============================================================================

function renderPolaroidKawaiiArt(artKind = "cozy") {
    switch (artKind) {
        case "birthday":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fdf2f8"/>
                    <path d="M0 24 Q30 38 60 22 Q90 38 120 22 Q150 38 180 24" fill="none" stroke="#f9a8d4" stroke-width="2"/>
                    <polygon points="18,28 28,28 23,40" fill="#fde047"/><polygon points="44,27 54,27 49,39" fill="#93c5fd"/>
                    <polygon points="74,29 84,29 79,41" fill="#f472b6"/><polygon points="104,27 114,27 109,39" fill="#86efac"/>
                    <polygon points="134,29 144,29 139,41" fill="#c4b5fd"/><polygon points="158,27 168,27 163,39" fill="#fda4af"/>
                    <ellipse cx="90" cy="126" rx="58" ry="12" fill="#e2e8f0"/>
                    <rect x="44" y="78" width="92" height="44" rx="10" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
                    <path d="M44 86 Q56 100 68 86 Q80 100 92 86 Q104 100 116 86 Q128 100 136 86 L136 78 Q136 72 128 72 L52 72 Q44 72 44 78 Z" fill="#fbcfe8" stroke="#ec4899" stroke-width="1.6"/>
                    <rect x="64" y="48" width="7" height="24" rx="3" fill="#93c5fd"/>
                    <rect x="86" y="44" width="7" height="28" rx="3" fill="#f472b6"/>
                    <rect x="108" y="48" width="7" height="24" rx="3" fill="#a78bfa"/>
                    <ellipse cx="67.5" cy="42" rx="4" ry="6" fill="#fde047"/><ellipse cx="89.5" cy="38" rx="4.5" ry="6.5" fill="#fb923c"/><ellipse cx="111.5" cy="42" rx="4" ry="6" fill="#fde047"/>
                    <circle cx="78" cy="108" r="2.6" fill="#334155"/><circle cx="102" cy="108" r="2.6" fill="#334155"/>
                    <path d="M86 112 Q90 116 94 112" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round"/>
                    <ellipse cx="71" cy="112" rx="4" ry="2.2" fill="#f472b6" opacity="0.6"/><ellipse cx="109" cy="112" rx="4" ry="2.2" fill="#f472b6" opacity="0.6"/>
                </svg>
            `;
        case "wedding":
        case "engagement":
        case "dating":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <defs>
                        <linearGradient id="polRomBg" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#fff1f2"/><stop offset="100%" stop-color="#fce7f3"/>
                        </linearGradient>
                    </defs>
                    <rect width="180" height="150" fill="url(#polRomBg)"/>
                    <path d="M90 54 C90 54 66 39 66 26 C66 19 72 14 78 14 C83 14 87 17 90 22 C93 17 97 14 102 14 C108 14 114 19 114 26 C114 39 90 54 90 54 Z" fill="#f43f5e" opacity="0.88"/>
                    <circle cx="74" cy="94" r="28" fill="none" stroke="#f59e0b" stroke-width="7"/>
                    <circle cx="106" cy="94" r="28" fill="none" stroke="#fbbf24" stroke-width="7"/>
                    <polygon points="74,56 84,66 74,74 64,66" fill="#bae6fd" stroke="#0ea5e9" stroke-width="2"/>
                    <path d="M36 42 L38 35 L40 42 L47 44 L40 46 L38 53 L36 46 L29 44 Z" fill="#fbbf24"/>
                    <path d="M142 46 L144 40 L146 46 L152 48 L146 50 L144 56 L142 50 L136 48 Z" fill="#f472b6"/>
                </svg>
            `;
        case "travel":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#e0f2fe"/>
                    <circle cx="144" cy="30" r="16" fill="#fde047"/>
                    <g transform="rotate(-12 68 84)">
                        <rect x="34" y="42" width="54" height="74" rx="8" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="2"/>
                        <circle cx="61" cy="74" r="13" fill="none" stroke="#fde047" stroke-width="2"/>
                        <line x1="48" y1="74" x2="74" y2="74" stroke="#fde047" stroke-width="1.6"/>
                        <ellipse cx="61" cy="74" rx="6" ry="13" fill="none" stroke="#fde047" stroke-width="1.6"/>
                    </g>
                    <g transform="rotate(9 116 94)">
                        <rect x="86" y="68" width="60" height="44" rx="10" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>
                        <rect x="100" y="60" width="22" height="9" rx="3" fill="#94a3b8"/>
                        <circle cx="116" cy="90" r="13" fill="#38bdf8" stroke="#1e293b" stroke-width="3"/>
                        <circle cx="112" cy="86" r="3.5" fill="#ffffff" opacity="0.85"/>
                        <circle cx="136" cy="77" r="3" fill="#fb7185"/>
                    </g>
                </svg>
            `;
        case "home":
        case "garden":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#ecfdf5"/>
                    <ellipse cx="90" cy="128" rx="48" ry="10" fill="#d1fae5"/>
                    <path d="M62 84 L118 84 L110 124 L70 124 Z" fill="#f97316" stroke="#c2410c" stroke-width="2" stroke-linejoin="round"/>
                    <rect x="57" y="76" width="66" height="11" rx="5" fill="#fb923c" stroke="#c2410c" stroke-width="2"/>
                    <path d="M90 76 C84 52 76 34 90 26 C104 34 96 52 90 76 Z" fill="#34d399" stroke="#059669" stroke-width="2"/>
                    <path d="M88 76 C68 68 58 50 68 42 C80 44 86 60 88 76 Z" fill="#6ee7b7" stroke="#059669" stroke-width="2"/>
                    <path d="M92 76 C112 68 122 50 112 42 C100 44 94 60 92 76 Z" fill="#6ee7b7" stroke="#059669" stroke-width="2"/>
                    <circle cx="84" cy="56" r="2.2" fill="#064e3b"/><circle cx="96" cy="56" r="2.2" fill="#064e3b"/>
                    <path d="M87 60 Q90 63 93 60" fill="none" stroke="#064e3b" stroke-width="1.8" stroke-linecap="round"/>
                </svg>
            `;
        case "pet":
        case "pet_gotcha":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fff7ed"/>
                    <ellipse cx="56" cy="64" rx="13" ry="17" transform="rotate(-18 56 64)" fill="#fb923c"/>
                    <ellipse cx="78" cy="46" rx="13" ry="18" transform="rotate(-6 78 46)" fill="#fb923c"/>
                    <ellipse cx="104" cy="46" rx="13" ry="18" transform="rotate(6 104 46)" fill="#fb923c"/>
                    <ellipse cx="126" cy="64" rx="13" ry="17" transform="rotate(18 126 64)" fill="#fb923c"/>
                    <path d="M90 68 C66 68 54 88 58 106 C62 120 74 124 86 120 C89 119 91 119 94 120 C106 124 118 120 122 106 C126 88 114 68 90 68 Z" fill="#f97316"/>
                    <path d="M90 107 C90 107 79 99 79 93 C79 89.5 81.8 87 85 87 C87.2 87 89 88.4 90 90.2 C91 88.4 92.8 87 95 87 C98.2 87 101 89.5 101 93 C101 99 90 107 90 107 Z" fill="#ffffff"/>
                </svg>
            `;
        case "goal":
        case "work":
        case "school":
        case "graduation":
        case "milestone":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fefce8"/>
                    <path d="M62 42 L118 42 L112 78 C110 92 101 100 90 100 C79 100 70 92 68 78 Z" fill="#fbbf24" stroke="#d97706" stroke-width="2.5"/>
                    <path d="M64 48 C46 48 46 72 67 74" fill="none" stroke="#d97706" stroke-width="4" stroke-linecap="round"/>
                    <path d="M116 48 C134 48 134 72 113 74" fill="none" stroke="#d97706" stroke-width="4" stroke-linecap="round"/>
                    <rect x="84" y="100" width="12" height="16" fill="#d97706"/>
                    <rect x="66" y="114" width="48" height="12" rx="5" fill="#f59e0b" stroke="#b45309" stroke-width="2"/>
                    <path d="M90 54 L94 64 L104 65 L96 72 L98 82 L90 77 L82 82 L84 72 L76 65 L86 64 Z" fill="#ffffff"/>
                    <path d="M36 34 L38 27 L40 34 L47 36 L40 38 L38 45 L36 38 L29 36 Z" fill="#f472b6"/>
                    <path d="M144 38 L146 31 L148 38 L155 40 L148 42 L146 49 L144 42 L137 40 Z" fill="#38bdf8"/>
                </svg>
            `;
        case "cozy":
        default:
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fef3c7"/>
                    <rect x="104" y="16" width="58" height="58" rx="8" fill="#bae6fd" stroke="#d97706" stroke-width="3"/>
                    <line x1="133" y1="16" x2="133" y2="74" stroke="#d97706" stroke-width="2.5"/>
                    <line x1="104" y1="45" x2="162" y2="45" stroke="#d97706" stroke-width="2.5"/>
                    <rect x="0" y="96" width="180" height="54" fill="#fed7aa"/>
                    <ellipse cx="62" cy="112" rx="30" ry="9" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
                    <path d="M42 80 L82 80 L78 106 C76 112 48 112 46 106 Z" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
                    <path d="M81 86 C92 86 92 100 79 101" fill="none" stroke="#94a3b8" stroke-width="3" stroke-linecap="round"/>
                    <ellipse cx="62" cy="82" rx="18" ry="4" fill="#92400e"/>
                    <path d="M55 68 Q52 60 56 54 M66 66 Q63 58 67 52" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
                    <path d="M98 116 L132 104 L162 114 L128 128 Z" fill="#ffffff" stroke="#94a3b8" stroke-width="2" stroke-linejoin="round"/>
                </svg>
            `;
    }
}

// ============================================================================
// STORAGE, CHECKLIST & STREAK HELPERS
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

function getNoteChecklistItems(note) {
    if (Array.isArray(note?.checklist) && note.checklist.length > 0) {
        return note.checklist.map((item, idx) => ({
            id: String(item.id || `nc_${idx}`),
            title: String(item.title || ""),
            done: Boolean(item.done)
        }));
    }
    return [];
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

function resolvePolaroidPinClass(ev, idx) {
    const explicit = CLOTHESPIN_COLORS.find((p) => p.id === ev.pinColor);
    if (explicit) return explicit.cls;
    if (ev.category === "anniversary") return "tl-pin-pink";
    if (ev.category === "birthday") return "tl-pin-lavender";
    if (ev.category === "travel") return "tl-pin-yellow";
    if (ev.category === "home" || ev.category === "goal") return "tl-pin-mint";
    if (ev.category === "pet") return "tl-pin-wood";
    return CLOTHESPIN_COLORS[idx % CLOTHESPIN_COLORS.length].cls;
}

function resolvePolaroidArtKind(ev) {
    if (ev.category === "anniversary") {
        const sub = getAnniversarySubtypeMeta(ev.anniversarySubtype || ev);
        return sub.timelineArt || "wedding";
    }
    if (ev.category === "birthday") return "birthday";
    if (ev.category === "travel") return "travel";
    if (ev.category === "home") return "home";
    if (ev.category === "pet") return "pet";
    if (["goal", "work", "school", "milestone", "graduation"].includes(ev.category)) return ev.category;
    return "cozy";
}

// ============================================================================
// COMBINED LIFE TIMELINE BUILDER (MEMORIES + CELEBRATIONS + GOALS + TRIPS)
// ============================================================================

function buildCombinedTimelineEvents() {
    const events = [];
    const savedMemoryKeys = new Set();

    // 1. Manual Life Timeline Memories
    (state.timeline || []).forEach((ev) => {
        if (ev.celebrationKey && ev.date) {
            savedMemoryKeys.add(`${ev.celebrationKey}_${String(ev.date).slice(0, 4)}`);
        }
        const subMeta = ev.category === "anniversary" && ev.anniversarySubtype
            ? getAnniversarySubtypeMeta(ev.anniversarySubtype)
            : null;
        events.push({
            id: ev.id,
            source: "timeline",
            title: ev.title,
            category: ev.category || "memory",
            anniversarySubtype: ev.anniversarySubtype || "",
            badgeLabel: subMeta ? `${subMeta.icon} ${subMeta.shortLabel}` : getTimelineCategoryMeta(ev.category).label,
            date: ev.date || getTodayISO(),
            profileId: ev.profileId || "all",
            description: ev.description || "",
            imageUrl: ev.imageUrl || "",
            pinColor: ev.pinColor || "",
            reflections: Array.isArray(ev.reflections) ? ev.reflections : [],
            raw: ev
        });
    });

    // 2. Synced Celebrations & All 7 Anniversary Subtypes + Birthdays
    getAllCelebrations({ respectProfileFilter: false }).forEach((cel) => {
        const effDate = String(cel.effectiveDate || cel.date || "").slice(0, 10);
        if (!effDate) return;
        const yr = effDate.slice(0, 4);
        if (savedMemoryKeys.has(`${cel.celebrationKey}_${yr}`)) return;

        const summary = cel.summary || getCelebrationSummaryForYear(cel);
        const icon = getCelebrationIcon(cel);
        const catForFilter = cel.type === "anniversary" && cel.anniversarySubtype === "pet_gotcha"
            ? "pet"
            : cel.type === "anniversary" && cel.anniversarySubtype === "home"
                ? "home"
                : cel.type === "anniversary" && cel.anniversarySubtype === "work"
                    ? "work"
                    : (cel.type || "milestone");

        events.push({
            id: `auto_cel_${cel.celebrationKey}_${yr}`,
            source: "celebration",
            celebrationKey: cel.celebrationKey,
            celebration: cel,
            title: summary.richTitle,
            category: cel.type === "anniversary" ? "anniversary" : catForFilter,
            anniversarySubtype: cel.anniversarySubtype || "",
            badgeLabel: summary.milestone.badge,
            date: effDate,
            profileId: cel.honoreeIds?.[0] || cel.profileId || "all",
            description: cel.customMessage || summary.detailLine || `${icon} ${summary.milestone.subline}`,
            imageUrl: "",
            pinColor: cel.type === "anniversary" ? "pink" : cel.type === "birthday" ? "lavender" : "yellow",
            raw: cel
        });
    });

    // 3. Completed Goals
    (state.goals || []).forEach((g) => {
        if (g.completed && g.completedAt) {
            events.push({
                id: `auto_goal_${g.id}`,
                source: "auto_goal",
                title: `Goal: ${g.title}`,
                category: "goal",
                badgeLabel: "🎯 Goal Achieved",
                date: String(g.completedAt).slice(0, 10),
                profileId: g.profileId || "all",
                description: g.category ? `Completed ${g.category} goal` : "Goal achieved!",
                imageUrl: "",
                pinColor: "mint",
                raw: g
            });
        }
    });

    // 4. Trips from Extras
    (state.extras || []).forEach((ex) => {
        if (ex.moduleType === "travel" && ex.dueDate) {
            events.push({
                id: `auto_trip_${ex.id}`,
                source: "auto_trip",
                title: ex.title || "Family Trip",
                category: "travel",
                badgeLabel: "✈️ Trip",
                date: String(ex.dueDate).slice(0, 10),
                profileId: ex.profileId || "all",
                description: ex.location ? `📍 ${ex.location}` : (ex.notes || ""),
                imageUrl: ex.imageUrl || "",
                pinColor: "yellow",
                raw: ex
            });
        }
    });

    return events;
}

// ============================================================================
// BACKDROP PICKER MODAL (SHARED 14 LUMINOUS STUDIO BACKDROPS)
// ============================================================================

function openNotesBackdropModal(currentBackdrop, onSaved = null) {
    let picked = normalizeBackdropId(currentBackdrop || "cotton_candy");
    openModal("🎨 Notes & Scrapbook Backdrop Theme", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Pick any of the 14 Luminous Studio backdrops for your Notes &amp; Life Timeline canvas.</p>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto custom-scroll pr-1">
                ${BOARD_BACKDROPS.map((bd) => `
                    <button type="button" data-nt-bd-pick="${bd.id}" class="p-2 rounded-2xl border text-left transition-all cursor-pointer ${picked === bd.id ? "ring-2 ring-teal-400 border-transparent" : "app-border"}">
                        <div class="h-10 rounded-xl mb-1.5 shadow-inner" style="background:${bd.preview};"></div>
                        <span class="text-[11px] font-extrabold block truncate">${escapeHtml(bd.label)}</span>
                        <span class="text-[9.5px] muted-text block truncate">${escapeHtml(bd.desc)}</span>
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="nt-bd-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="nt-bd-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Apply Theme</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-nt-bd-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    picked = btn.dataset.ntBdPick;
                    bodyEl.querySelectorAll("[data-nt-bd-pick]").forEach((x) => {
                        x.classList.toggle("ring-2", x.dataset.ntBdPick === picked);
                        x.classList.toggle("ring-teal-400", x.dataset.ntBdPick === picked);
                    });
                });
            });
            bodyEl.querySelector("#nt-bd-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#nt-bd-save")?.addEventListener("click", async () => {
                notesBackdrop = picked;
                await saveUserPrefs({ notesBackdrop: picked });
                closeModal();
                showToast("Scrapbook Studio theme updated!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

// ============================================================================
// VIEW 1: NOTES, SCRAPBOOK CLOTHESLINE STUDIO, JOURNAL & VAULT
// ============================================================================

export function renderNotes(container, navigate) {
    if (!container) return;

    if (state.userPrefs?.notesCardDensity === "compact" || state.userPrefs?.notesCardDensity === "rich") {
        notesCardDensity = state.userPrefs.notesCardDensity;
    }
    if (state.userPrefs?.notesBackdrop) {
        notesBackdrop = normalizeBackdropId(state.userPrefs.notesBackdrop);
    }

    const allNotes = state.notes || [];
    const regularNotes = allNotes
        .filter((n) => !n.isVault && !["journal", "gratitude"].includes(n.noteType))
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
    const journalEntries = allNotes.filter((n) => !n.isVault && ["journal", "gratitude"].includes(n.noteType));
    const vaultItems = allNotes.filter((n) => n.isVault);
    const canUseVault = canViewModule("vault");
    const combinedTimeline = buildCombinedTimelineEvents();

    const deepLink = consumePendingDeepLink("notes");
    if (deepLink) {
        if (deepLink.subtab === "timeline" || deepLink.kind === "timeline") {
            activeNotesTab = "studio";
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
                    activeNotesTab = "studio";
                    noteNotebookFilter = "all";
                    noteSearchTerm = "";
                }
            } else if (["studio", "timeline", "journal", "vault"].includes(deepLink.subtab)) {
                activeNotesTab = deepLink.subtab;
            }
        } else if (["studio", "timeline", "journal", "vault"].includes(deepLink.subtab)) {
            activeNotesTab = deepLink.subtab;
        }
    }

    const backdrop = getBoardBackdropMeta(notesBackdrop);

    container.innerHTML = `
        <div class="space-y-5 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(139,92,246,0.14), rgba(236,72,153,0.10), rgba(56,189,248,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("notes", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                            Clothesline Memories, Washi-Tape Notes, Journal &amp; Vault
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Notes &amp; Life Timeline</h1>
                        <p class="text-sm muted-text mt-0.5">Pin life memories, anniversaries, trips &amp; milestones on your twine clothesline and organize daily checklists with washi-tape notes.</p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    <button type="button" id="notes-add-anniv-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        <span>💍</span>
                        <span>+ Anniversary</span>
                    </button>
                    <button type="button" id="notes-add-milestone-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        <span>📸</span>
                        <span>+ Memory</span>
                    </button>
                    <button type="button" id="notes-new-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + New Note
                    </button>
                </div>
            </section>

            <!-- SUBTABS -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    <button type="button" data-notes-tab="studio" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "studio" ? "active font-bold" : ""}">
                        <span>✨</span>
                        <span>Scrapbook Studio (${combinedTimeline.length + regularNotes.length})</span>
                    </button>
                    <button type="button" data-notes-tab="timeline" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "timeline" ? "active" : ""}">
                        ${renderKawaiiIcon("clock", { size: "xs", animate: false })}
                        <span>Vertical List (${combinedTimeline.length})</span>
                    </button>
                    <button type="button" data-notes-tab="journal" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "journal" ? "active" : ""}">
                        ${renderKawaiiIcon("health", { size: "xs", animate: false })}
                        <span>Journal &amp; Gratitude (${journalEntries.length})</span>
                    </button>
                    <button type="button" data-notes-tab="vault" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "vault" ? "active" : ""}">
                        ${renderKawaiiIcon("family", { size: "xs", animate: false })}
                        <span>Info &amp; Doc Vault (${vaultItems.length})</span>
                    </button>
                </div>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeNotesTab === "studio"
                    ? renderScrapbookStudioTab(combinedTimeline, regularNotes, backdrop, deepLink?.itemId || "")
                    : activeNotesTab === "timeline"
                        ? renderUniversalTimelineTab(combinedTimeline, deepLink?.itemId || "")
                        : activeNotesTab === "journal"
                            ? renderJournalGratitudeTab(journalEntries)
                            : renderVaultTab(vaultItems, canUseVault)
                }
            </div>
        </div>
    `;

    bindNotesEvents(container, navigate, allNotes, combinedTimeline, canUseVault);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-tl-card="${safeId}"]`)
                || container.querySelector(`[data-note-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// SUBTAB 1: SCRAPBOOK STUDIO (TWINE CLOTHESLINE POLAROIDS + WASHI-TAPE NOTES)
// ============================================================================

function renderScrapbookStudioTab(allEvents, regularNotes, backdrop, highlightId = "") {
    const isRich = notesCardDensity !== "compact";
    const allProfiles = state.profiles || [];
    const years = Array.from(new Set(allEvents.map((e) => String(e.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))).sort();

    const effectivePerson = state.activeProfileId !== "all" && timelinePersonFilter === "all"
        ? state.activeProfileId
        : timelinePersonFilter;

    const filteredEvents = allEvents
        .filter((ev) => {
            if (highlightId && ev.id === highlightId) return true;
            if (effectivePerson !== "all" && ev.profileId !== effectivePerson && ev.profileId !== "all") return false;
            if (timelineCatFilter !== "all" && ev.category !== timelineCatFilter) return false;
            if (timelineYearFilter !== "all" && !String(ev.date || "").startsWith(timelineYearFilter)) return false;
            return true;
        })
        .sort((a, b) => timelineSortOrder === "oldest"
            ? (a.date || "").localeCompare(b.date || "")
            : (b.date || "").localeCompare(a.date || "")
        );

    const q = noteSearchTerm.trim().toLowerCase();
    const filteredNotes = regularNotes.filter((n) => {
        if (noteNotebookFilter !== "all" && (n.notebook || "General") !== noteNotebookFilter) return false;
        if (q) {
            const clText = getNoteChecklistItems(n).map((c) => c.title).join(" ");
            if (!`${n.title || ""} ${n.content || ""} ${n.notebook || ""} ${clText}`.toLowerCase().includes(q)) return false;
        }
        return true;
    });

    const tilts = ["-3.2deg", "1.6deg", "-0.6deg", "-2.4deg", "2.8deg", "-1.8deg"];
    const sags = ["4px", "11px", "15px", "14px", "10px", "4px"];
    const tapeRots = ["-2deg", "1.8deg", "-1.2deg", "2.2deg"];

    return `
        <div class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-6">

            <!-- STUDIO TOP BAR: YEARS • CATEGORY • CHIBI FILTER • SORT • DENSITY • BACKDROP -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-1.5">
                    <div class="inline-flex flex-wrap items-center gap-1 p-1 rounded-full surface-card !rounded-full">
                        <button type="button" data-tl-year-pill="all" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${timelineYearFilter === "all" ? "btn-primary" : "muted-text hover:text-current"}">All</button>
                        ${years.slice(-6).map((yr) => `
                            <button type="button" data-tl-year-pill="${yr}" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${timelineYearFilter === yr ? "btn-primary" : "muted-text hover:text-current"}">${yr}</button>
                        `).join("")}
                    </div>

                    <select id="tl-cat-filter" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                        <option value="all" ${timelineCatFilter === "all" ? "selected" : ""}>✨ All Moments</option>
                        <option value="anniversary" ${timelineCatFilter === "anniversary" ? "selected" : ""}>💍 Anniversaries</option>
                        <option value="birthday" ${timelineCatFilter === "birthday" ? "selected" : ""}>🎂 Birthdays</option>
                        ${TIMELINE_CATEGORIES.filter((c) => !["anniversary", "birthday"].includes(c.id)).map((c) => `
                            <option value="${c.id}" ${timelineCatFilter === c.id ? "selected" : ""}>${c.icon || "✨"} ${escapeHtml(c.label)}</option>
                        `).join("")}
                    </select>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    ${allProfiles.length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1" title="Filter timeline memories by family member">
                            ${allProfiles.slice(0, 6).map((p) => {
                                const active = timelinePersonFilter === p.id;
                                return `
                                    <button type="button" data-tl-person-pill="${escapeHtml(p.id)}" class="wk-member-filter-btn ${active ? "is-active" : "opacity-90 hover:opacity-100"}" title="Filter by ${escapeHtml(p.name)}">
                                        ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false, className: "!w-7 !h-7" })}
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    ` : ""}

                    <select id="tl-sort-select" class="app-input px-3 py-1.5 rounded-full text-[11px] font-bold">
                        <option value="newest" ${timelineSortOrder === "newest" ? "selected" : ""}>⇅ Newest first</option>
                        <option value="oldest" ${timelineSortOrder === "oldest" ? "selected" : ""}>⇅ Oldest first</option>
                    </select>

                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-nt-density="rich" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                        <button type="button" data-nt-density="compact" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                    </div>

                    <button type="button" id="notes-backdrop-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Scrapbook Backdrop Theme (14 Themes)">🎨</button>
                </div>
            </div>

            <!-- TOP STAGE: TWINE CLOTHESLINE POLAROID TIMELINE -->
            <section class="tl-clothesline-stage">
                <!-- Curved Twine Rope with Wooden End Pegs -->
                <svg class="tl-rope-svg" viewBox="0 0 1200 48" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                        <linearGradient id="nkTwineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stop-color="#b08968"/>
                            <stop offset="50%" stop-color="#ddb892"/>
                            <stop offset="100%" stop-color="#b08968"/>
                        </linearGradient>
                    </defs>
                    <path d="M 16 12 Q 600 44 1184 12" fill="none" stroke="rgba(15,23,42,0.16)" stroke-width="5" stroke-linecap="round" transform="translate(0, 3)"/>
                    <path d="M 16 12 Q 600 44 1184 12" fill="none" stroke="url(#nkTwineGrad)" stroke-width="3.6" stroke-linecap="round"/>
                    <path d="M 16 12 Q 600 44 1184 12" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" stroke-dasharray="6 8" stroke-linecap="round"/>
                    <circle cx="16" cy="12" r="7" fill="#c99768" stroke="#8d633b" stroke-width="2"/>
                    <circle cx="1184" cy="12" r="7" fill="#c99768" stroke="#8d633b" stroke-width="2"/>
                </svg>

                ${filteredEvents.length > 0 ? `
                    <button type="button" id="tl-carousel-prev" class="tl-carousel-nav-btn is-prev" aria-label="Scroll timeline left">‹</button>
                    <button type="button" id="tl-carousel-next" class="tl-carousel-nav-btn is-next" aria-label="Scroll timeline right">›</button>
                ` : ""}

                ${filteredEvents.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center space-y-2.5 mt-6 mx-2">
                        <div class="text-4xl">📸</div>
                        <h3 class="font-display font-extrabold text-base">Hang your first Polaroid memory!</h3>
                        <p class="text-xs muted-text max-w-md mx-auto">Add a family highlight, wedding/dating/home/pet anniversary, trip, or milestone and watch your twine clothesline come to life.</p>
                        <div class="flex flex-wrap justify-center gap-2 pt-1">
                            <button type="button" id="tl-empty-add-mem" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Pin a Memory</button>
                            <button type="button" id="tl-empty-add-cel" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold">💍 Add Anniversary</button>
                        </div>
                    </div>
                ` : `
                    <div id="tl-clothesline-track" class="tl-clothesline-viewport">
                        ${filteredEvents.map((ev, idx) => {
                            const pinCls = resolvePolaroidPinClass(ev, idx);
                            const tilt = tilts[idx % tilts.length];
                            const sag = sags[idx % sags.length];
                            const shortDt = formatPolaroidShortDate(ev.date);
                            const artKind = resolvePolaroidArtKind(ev);
                            const person = getProfileById(ev.profileId);
                            const isCel = ev.source === "celebration";

                            return `
                                <div
                                    data-tl-card="${escapeHtml(ev.id)}"
                                    class="tl-polaroid-item ${!isRich ? "is-compact" : ""}"
                                    style="--rope-sag: ${sag};"
                                >
                                    <span class="tl-clothespin ${pinCls}" style="--pin-tilt: ${idx % 2 === 0 ? "-3deg" : "3deg"};" aria-hidden="true"></span>
                                    <button
                                        type="button"
                                        data-tl-open-id="${escapeHtml(ev.id)}"
                                        class="tl-polaroid-card ${isCel ? "is-celebration-pol" : ""}"
                                        style="--pol-tilt: ${tilt};"
                                        title="${escapeHtml(ev.title)} — ${escapeHtml(formatDateShort(ev.date))}"
                                    >
                                        <div class="tl-polaroid-frame">
                                            ${ev.imageUrl
                                                ? `<img src="${escapeHtml(ev.imageUrl)}" alt="" loading="lazy">`
                                                : renderPolaroidKawaiiArt(artKind)}
                                            <span class="tl-polaroid-badge">${escapeHtml(String(ev.date || "").slice(0, 4) || "Now")}</span>
                                        </div>

                                        <div class="mt-2 space-y-1 px-0.5">
                                            <p class="text-[11.5px] font-extrabold leading-snug truncate">
                                                ${escapeHtml(shortDt)} • ${escapeHtml(ev.title)}
                                            </p>
                                            ${isRich ? `
                                                <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold muted-text">
                                                    <span class="truncate">${escapeHtml(ev.badgeLabel || getTimelineCategoryMeta(ev.category).label)}</span>
                                                    ${person ? renderAnimatedAvatar(person.avatar, { size: "xs", photoUrl: person.photoUrl || "", name: person.name, interactive: false, className: "!w-4 !h-4 flex-shrink-0" }) : ""}
                                                </div>
                                            ` : ""}
                                        </div>
                                    </button>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- BOTTOM STAGE: WASHI-TAPE QUICK NOTES & REMINDERS -->
            <section class="space-y-3.5 pt-2 border-t app-border">
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                    <div class="flex flex-wrap items-center gap-2.5">
                        <h2 class="font-display font-extrabold text-base sm:text-lg">Quick Notes &amp; Reminders</h2>
                        <input id="notes-search-inp" type="search" value="${escapeHtml(noteSearchTerm)}" class="app-input px-3.5 py-1.5 rounded-full text-xs w-44 sm:w-56" placeholder="Search notes & checklists...">
                    </div>
                    <button type="button" id="washi-new-note-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-extrabold">+ New Note</button>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" data-nb-filter="all" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${noteNotebookFilter === "all" ? "btn-primary" : "btn-secondary"}">All (${regularNotes.length})</button>
                    ${NOTEBOOKS.slice(0, 7).map((nb) => `
                        <button type="button" data-nb-filter="${escapeHtml(nb)}" class="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${noteNotebookFilter === nb ? "btn-primary" : "btn-secondary"}">${escapeHtml(nb)}</button>
                    `).join("")}
                </div>

                ${filteredNotes.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center space-y-2">
                        <p class="font-display font-bold text-sm">No pinned notes yet</p>
                        <p class="text-xs muted-text">Create a Washi-Tape Quick Note with checkable routines, brainstorms, grocery ideas, or private reminders.</p>
                    </div>
                ` : `
                    <div class="nt-washi-grid">
                        ${filteredNotes.map((n, idx) => {
                            const colMeta = NOTE_COLORS.find((c) => c.id === n.color) || NOTE_COLORS[idx % NOTE_COLORS.length];
                            const checklist = getNoteChecklistItems(n);
                            const isPriv = n._storage === "private" || n.isPrivate;
                            const tapeRot = tapeRots[idx % tapeRots.length];
                            const canEdit = canEditOrDeleteNote(n);

                            return `
                                <article
                                    data-note-card="${escapeHtml(n.id)}"
                                    data-open-note-id="${escapeHtml(n.id)}"
                                    class="nt-washi-card ${colMeta.tapeCls} ${!isRich ? "is-compact" : ""}"
                                >
                                    <span class="nt-washi-tape" style="--tape-rot: ${tapeRot};" aria-hidden="true"></span>

                                    <div class="space-y-2">
                                        <div class="flex items-start justify-between gap-1.5">
                                            <h3 class="font-display font-extrabold text-sm leading-snug break-words flex-1">
                                                ${n.pinned ? "📌 " : ""}${escapeHtml(n.title || "Quick Note")}
                                            </h3>
                                            ${isPriv ? `<span class="text-[10px] muted-text flex-shrink-0" title="Private">🔒</span>` : ""}
                                        </div>

                                        ${n.imageUrl && isRich ? `<img src="${escapeHtml(n.imageUrl)}" alt="" class="w-full h-24 object-cover rounded-xl">` : ""}

                                        ${checklist.length > 0 ? `
                                            <div class="space-y-1">
                                                ${checklist.slice(0, isRich ? 5 : 3).map((ci) => `
                                                    <div class="nt-check-row ${ci.done ? "is-done" : ""}" data-note-cl-toggle="${escapeHtml(n.id)}" data-cl-id="${escapeHtml(ci.id)}">
                                                        <span class="nt-check-dot">${ci.done ? "✓" : ""}</span>
                                                        <span class="nt-check-text break-words flex-1">${escapeHtml(ci.title)}</span>
                                                    </div>
                                                `).join("")}
                                                ${checklist.length > (isRich ? 5 : 3) ? `<p class="text-[10px] font-bold muted-text pl-5">+${checklist.length - (isRich ? 5 : 3)} more...</p>` : ""}
                                            </div>
                                        ` : `
                                            <p class="text-xs secondary-text whitespace-pre-wrap ${isRich ? "line-clamp-4" : "line-clamp-2"} leading-relaxed">${escapeHtml(n.content || "")}</p>
                                        `}
                                    </div>

                                    <div class="flex items-center justify-between gap-1.5 pt-2 border-t app-border text-[10px] font-bold muted-text">
                                        <span class="truncate">${escapeHtml(n.notebook || "General")}</span>
                                        ${canEdit ? `
                                            <div class="flex items-center gap-0.5 flex-shrink-0">
                                                <button type="button" class="note-pin-btn icon-btn w-6 h-6 rounded-full text-[10px] flex items-center justify-center ${n.pinned ? "text-amber-500" : ""}" data-note-id="${escapeHtml(n.id)}" title="${n.pinned ? "Unpin from top & Home" : "Pin to top & Home"}">📌</button>
                                                <button type="button" class="note-edit-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(n.id)}" title="Edit note">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                <button type="button" class="note-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(n.id)}" title="Delete note">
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
            </section>
        </div>
    `;
}

// ============================================================================
// SUBTAB 2: VERTICAL TIMELINE LIST VIEW (CLASSIC SEARCHABLE LIST)
// ============================================================================

function renderUniversalTimelineTab(allEvents, highlightId = "") {
    const years = Array.from(new Set(allEvents.map((e) => String(e.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))).sort().reverse();

    const effectivePerson = state.activeProfileId !== "all" && timelinePersonFilter === "all"
        ? state.activeProfileId
        : timelinePersonFilter;

    const filtered = allEvents
        .filter((ev) => {
            if (highlightId && ev.id === highlightId) return true;
            if (effectivePerson !== "all" && ev.profileId !== effectivePerson && ev.profileId !== "all") return false;
            if (timelineCatFilter !== "all" && ev.category !== timelineCatFilter) return false;
            if (timelineYearFilter !== "all" && !String(ev.date || "").startsWith(timelineYearFilter)) return false;
            return true;
        })
        .sort((a, b) => timelineSortOrder === "oldest"
            ? (a.date || "").localeCompare(b.date || "")
            : (b.date || "").localeCompare(a.date || "")
        );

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
                        const person = getProfileById(ev.profileId);
                        return `
                            <article data-tl-card="${escapeHtml(ev.id)}" class="timeline-node surface-card rounded-2xl p-4 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1">
                                            ${renderKawaiiIcon(getTimelineKwIcon(ev.category), { size: "xs", animate: false })}
                                            <span>${escapeHtml(ev.badgeLabel || getTimelineCategoryMeta(ev.category).label)}</span>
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
                                    ` : ev.source === "celebration" ? `
                                        <button type="button" data-tl-open-id="${escapeHtml(ev.id)}" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">✨ Open Studio →</button>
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

// ============================================================================
// SUBTAB 3: PERSONAL JOURNAL & DAILY GRATITUDE
// ============================================================================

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

// ============================================================================
// SUBTAB 4: DIGITAL DOCUMENT STORAGE & IMPORTANT INFO VAULT
// ============================================================================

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

// ============================================================================
// 2-COLUMN MEMORY STUDIO MODAL (CONSISTENT WITH PROJECTS & CELEBRATIONS)
// ============================================================================

function openMemoryStudioModal(evObj, onSaved = null) {
    if (!evObj) return;
    if (evObj.source === "celebration" && evObj.celebration) {
        openCelebrationStudioModal(evObj.celebration, { onSaved });
        return;
    }

    const isEditable = evObj.source === "timeline";
    let liveMem = {
        ...evObj,
        pinColor: evObj.pinColor || "wood",
        reflections: Array.isArray(evObj.reflections) ? evObj.reflections.map((r) => ({ ...r })) : []
    };

    const persistMem = async () => {
        if (!isEditable || !state.householdId) return;
        await updateDoc(householdDocRef(state.householdId, "timeline", liveMem.id), {
            title: liveMem.title,
            date: liveMem.date,
            category: liveMem.category,
            profileId: liveMem.profileId,
            imageUrl: liveMem.imageUrl || "",
            description: liveMem.description || "",
            pinColor: liveMem.pinColor || "wood",
            reflections: liveMem.reflections,
            updatedAt: serverTimestamp()
        });
        if (typeof onSaved === "function") onSaved();
    };

    const renderStudio = (bodyEl) => {
        const artKind = resolvePolaroidArtKind(liveMem);
        const person = getProfileById(liveMem.profileId);

        bodyEl.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <!-- Left Column (7 cols): Polaroid Preview & Inline Details -->
                <div class="lg:col-span-7 space-y-4">
                    <div class="rounded-2xl overflow-hidden border app-border bg-white/80 dark:bg-slate-900/60">
                        <div class="w-full h-52 overflow-hidden">
                            ${liveMem.imageUrl
                                ? `<img src="${escapeHtml(liveMem.imageUrl)}" alt="" class="w-full h-full object-cover">`
                                : renderPolaroidKawaiiArt(artKind)}
                        </div>
                        <div class="p-3.5 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full app-pill">${escapeHtml(liveMem.badgeLabel || getTimelineCategoryMeta(liveMem.category).label)}</span>
                                <span class="text-xs font-bold muted-text ml-2">📅 ${escapeHtml(formatDateShort(liveMem.date))}</span>
                            </div>
                            ${person ? renderMiniPerson(person) : ""}
                        </div>
                    </div>

                    ${isEditable ? `
                        <form id="ms-edit-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">📋 Edit Memory Details</span>
                                <button type="button" id="ms-del-btn" class="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer">🗑 Delete</button>
                            </div>
                            <input name="title" required value="${escapeHtml(liveMem.title || "")}" class="app-input w-full px-3 py-2 rounded-xl text-sm font-bold">
                            <div class="grid grid-cols-2 gap-2">
                                <select name="category" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                    ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}" ${liveMem.category === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("")}
                                </select>
                                <input type="date" name="date" required value="${escapeHtml(liveMem.date || getTodayISO())}" class="app-input px-2.5 py-1.5 rounded-xl text-xs">
                            </div>
                            <div class="grid grid-cols-2 gap-2">
                                <select name="profileId" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                    ${renderProfileSelectOptions(liveMem.profileId || "all", true)}
                                </select>
                                <input type="url" name="imageUrl" value="${escapeHtml(liveMem.imageUrl || "")}" class="app-input px-2.5 py-1.5 rounded-xl text-xs" placeholder="Photo URL (optional)">
                            </div>
                            <textarea name="description" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Tell the story behind this memory...">${escapeHtml(liveMem.description || "")}</textarea>
                            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-[10px] font-extrabold uppercase muted-text">Clothespin:</span>
                                    ${CLOTHESPIN_COLORS.map((p) => `
                                        <button type="button" data-ms-pin="${p.id}" class="w-5 h-5 rounded-full border-2 cursor-pointer ${liveMem.pinColor === p.id ? "ring-2 ring-teal-400 scale-110 border-white" : "border-white/50"}" style="background:${p.dot};" title="${p.label}"></button>
                                    `).join("")}
                                </div>
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Save Changes</button>
                            </div>
                        </form>
                    ` : `
                        <div class="subtle-card p-4 rounded-2xl space-y-2">
                            <h3 class="font-display font-extrabold text-lg">${escapeHtml(liveMem.title)}</h3>
                            ${liveMem.description ? `<p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(liveMem.description)}</p>` : ""}
                            <p class="text-[11px] muted-text pt-1">Auto-synced to your Clothesline Timeline.</p>
                        </div>
                    `}
                </div>

                <!-- Right Column (5 cols): Family Reflections -->
                <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3">
                    <h4 class="font-display font-extrabold text-sm">💌 Family Reflections (${liveMem.reflections.length})</h4>
                    ${isEditable ? `
                        <form id="ms-refl-form" class="space-y-2">
                            <textarea id="ms-refl-inp" rows="2" required class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Add a favorite quote, laugh, or reflection about this day..."></textarea>
                            <div class="flex justify-end">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Post Reflection</button>
                            </div>
                        </form>
                    ` : ""}

                    <div class="space-y-2.5 max-h-[340px] overflow-y-auto custom-scroll pr-1">
                        ${liveMem.reflections.length === 0 ? `
                            <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">
                                ${isEditable ? "Share a short note or funny memory from this moment!" : "Save a manual Memory to collect family reflections."}
                            </p>
                        ` : liveMem.reflections.map((r) => `
                            <div class="flex items-start gap-2.5 text-xs">
                                ${renderAnimatedAvatar(r.authorAvatar || "chibi-star", { size: "xs", photoUrl: r.authorPhotoUrl || "", name: r.authorName || "Family", interactive: false, className: "!w-7 !h-7 flex-shrink-0 mt-0.5" })}
                                <div class="min-w-0 flex-1 space-y-1">
                                    <div class="flex items-center justify-between gap-1">
                                        <span class="font-extrabold">${escapeHtml(r.authorName || "Family")}</span>
                                        ${r.authorUid === state.userId ? `<button type="button" class="ms-refl-del text-[10px] text-rose-500 font-bold cursor-pointer" data-refl-id="${escapeHtml(r.id)}">✕</button>` : ""}
                                    </div>
                                    <div class="subtle-card px-3 py-2 rounded-2xl whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(r.text)}</div>
                                </div>
                            </div>
                        `).join("")}
                    </div>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-ms-pin]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.pinColor = btn.dataset.msPin || "wood";
                await persistMem();
                renderStudio(bodyEl);
            });
        });

        bodyEl.querySelector("#ms-edit-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveMem.title = String(fd.get("title") || "").trim();
            liveMem.category = String(fd.get("category") || "memory");
            liveMem.date = String(fd.get("date") || liveMem.date);
            liveMem.profileId = String(fd.get("profileId") || "all");
            liveMem.imageUrl = String(fd.get("imageUrl") || "").trim();
            liveMem.description = String(fd.get("description") || "").trim();
            await persistMem();
            showToast("Memory updated!", "success");
            renderStudio(bodyEl);
        });

        bodyEl.querySelector("#ms-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete memory?", itemName: liveMem.title });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "timeline", liveMem.id));
            closeModal();
            showToast("Memory removed.", "info");
            if (typeof onSaved === "function") onSaved();
        });

        bodyEl.querySelector("#ms-refl-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const txt = String(bodyEl.querySelector("#ms-refl-inp")?.value || "").trim();
            if (!txt) return;
            const actor = getCurrentActor();
            liveMem.reflections.unshift({
                id: `mr_${Date.now().toString(36)}`,
                text: txt,
                authorName: actor.name,
                authorAvatar: actor.avatar,
                authorPhotoUrl: actor.photoUrl,
                authorUid: actor.uid,
                createdAt: new Date().toISOString()
            });
            await persistMem();
            showToast("Reflection added! 💌", "success");
            renderStudio(bodyEl);
        });

        bodyEl.querySelectorAll(".ms-refl-del").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.reflections = liveMem.reflections.filter((r) => r.id !== btn.dataset.reflId);
                await persistMem();
                renderStudio(bodyEl);
            });
        });
    };

    openModal("📸 Memory Studio", `<div id="ms-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderStudio(bodyEl)
    });
}

// ============================================================================
// NOTES, JOURNAL, VAULT & TIMELINE CREATE / EDIT MODALS
// ============================================================================

function openNoteEditorModal(existing = null, { isVault = false } = {}) {
    const isEdit = Boolean(existing);
    const n = existing || {
        title: "",
        content: "",
        checklist: [],
        pinned: false,
        notebook: isVault ? "IDs & Policies" : "General",
        color: "pink",
        imageUrl: "",
        docUrl: "",
        isPrivate: isVault ? true : false,
        isVault
    };
    let pickedColor = n.color || "pink";
    const existingChecklist = getNoteChecklistItems(n);
    const checklistLines = existingChecklist.map((c) => c.title).join("\n");

    openModal(
        isEdit ? (isVault ? "Edit Vault Record" : "Edit Washi-Tape Note") : (isVault ? "Add Vault Document / Secret" : "New Washi-Tape Note"),
        `
        <form id="note-editor-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(n.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="${isVault ? "e.g., Passport Info, Insurance Policy #, Home Wi-Fi" : "e.g., Morning Routine ☀️, Creative Brainstorm 💡, Grocery List"}">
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

            ${!isVault ? `
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Interactive Checklist Lines (Optional — one item per line, checkable on card)</label>
                    <textarea name="checklistLines" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Water plants&#10;15-min stretch&#10;Brew matcha tea">${escapeHtml(checklistLines)}</textarea>
                </div>
            ` : ""}

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Secret Details" : "Note Details (Optional if checklist used)"}</label>
                <textarea name="content" rows="${isVault ? 5 : 3}" ${isVault ? "required" : ""} class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isVault ? "Policy numbers, notes, account details..." : "Write freeform notes or extra details..."}">${escapeHtml(n.content || "")}</textarea>
            </div>

            ${!isVault ? `
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-semibold muted-text">Washi Tape:</span>
                        <div class="flex gap-2" id="note-color-picker">
                            ${NOTE_COLORS.map((c) => `
                                <button type="button" data-ncol="${c.id}" class="w-6 h-6 rounded-full transition-transform cursor-pointer ${c.id === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}" style="background:${c.dot};" title="${c.label}"></button>
                            `).join("")}
                        </div>
                    </div>
                    <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                        <input type="checkbox" name="pinned" class="app-checkbox !w-4 !h-4" ${n.pinned ? "checked" : ""}>
                        <span>📌 Pin to top &amp; Home</span>
                    </label>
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
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Note"}</button>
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
                            b.className = `w-6 h-6 rounded-full transition-transform cursor-pointer ${b.dataset.ncol === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}`;
                        });
                    });
                });

                bodyEl.querySelector("#note-editor-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const doneMap = new Map(existingChecklist.map((c) => [c.title, c.done]));
                    const rawLines = String(fd.get("checklistLines") || "")
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean);
                    const ts = Date.now().toString(36);
                    const checklist = rawLines.map((line, i) => ({
                        id: `nc_${ts}_${i}`,
                        title: line,
                        done: Boolean(doneMap.get(line))
                    }));

                    const contentVal = String(fd.get("content") || "").trim();
                    if (!isVault && !contentVal && checklist.length === 0) {
                        showToast("Add either a checklist item or note text.", "warning");
                        return;
                    }

                    const payload = {
                        title: String(fd.get("title") || "").trim(),
                        content: contentVal,
                        checklist: isVault ? [] : checklist,
                        pinned: isVault ? false : (fd.get("pinned") === "on"),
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
                            showToast(isVault ? "Saved to Vault!" : "Washi-tape note pinned! ✨", "success");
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
        description: "",
        pinColor: "wood"
    };
    let pickedPin = ev.pinColor || "wood";

    openModal(isEdit ? "Edit Life Timeline Memory" : "📸 Pin a Polaroid Memory to Clothesline", `
        <form id="tl-add-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(ev.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Cozy Mornings, Beach Escape, Bought Our First Home">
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
            <div class="flex items-center gap-2">
                <span class="text-xs font-semibold muted-text">Clothespin:</span>
                ${CLOTHESPIN_COLORS.map((p) => `
                    <button type="button" data-tl-pin-pick="${p.id}" class="w-5 h-5 rounded-full border-2 cursor-pointer ${pickedPin === p.id ? "ring-2 ring-teal-400 scale-110 border-white" : "border-white/50"}" style="background:${p.dot};" title="${p.label}"></button>
                `).join("")}
            </div>
            <textarea name="description" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Story, details, or reflection for your family history...">${escapeHtml(ev.description || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="tl-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "📸 Pin to Clothesline"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#tl-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelectorAll("[data-tl-pin-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedPin = btn.dataset.tlPinPick || "wood";
                    bodyEl.querySelectorAll("[data-tl-pin-pick]").forEach((b) => {
                        const on = b.dataset.tlPinPick === pickedPin;
                        b.classList.toggle("ring-2", on);
                        b.classList.toggle("ring-teal-400", on);
                        b.classList.toggle("scale-110", on);
                    });
                });
            });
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
                    pinColor: pickedPin,
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "timeline", ev.id), payload);
                    showToast("Timeline memory updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "timeline"), {
                        ...payload,
                        reflections: [],
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Pinned Polaroid to your Clothesline Timeline! 📸", "success");
                }
                closeModal();
            });
        }
    });
}

function bindNotesEvents(container, navigate, allNotes, combinedTimeline, canUseVault) {
    const rerenderNotes = () => renderNotes(container, navigate);

    container.querySelector("#notes-new-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: false }));
    container.querySelector("#washi-new-note-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: false }));
    container.querySelector("#notes-add-milestone-btn")?.addEventListener("click", () => openTimelineModal(null));
    container.querySelector("#tl-empty-add-mem")?.addEventListener("click", () => openTimelineModal(null));
    container.querySelector("#tl-add-btn")?.addEventListener("click", () => openTimelineModal(null));
    container.querySelector("#vault-add-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: true }));

    const openNewAnniv = () => openCelebrationEditorModal(null, { onSaved: rerenderNotes });
    container.querySelector("#notes-add-anniv-btn")?.addEventListener("click", openNewAnniv);
    container.querySelector("#tl-empty-add-cel")?.addEventListener("click", openNewAnniv);

    container.querySelectorAll("[data-notes-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeNotesTab = btn.dataset.notesTab;
            rerenderNotes();
        });
    });

    // Studio Backdrop & Density
    container.querySelector("#notes-backdrop-btn")?.addEventListener("click", () => {
        openNotesBackdropModal(notesBackdrop, rerenderNotes);
    });
    container.querySelectorAll("[data-nt-density]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            notesCardDensity = btn.dataset.ntDensity === "compact" ? "compact" : "rich";
            await saveUserPrefs({ notesCardDensity });
            rerenderNotes();
        });
    });

    // Clothesline Carousel Prev / Next Arrows
    const track = container.querySelector("#tl-clothesline-track");
    container.querySelector("#tl-carousel-prev")?.addEventListener("click", () => {
        track?.scrollBy({ left: -240, behavior: "smooth" });
    });
    container.querySelector("#tl-carousel-next")?.addEventListener("click", () => {
        track?.scrollBy({ left: 240, behavior: "smooth" });
    });

    // Timeline Filters & Sort
    container.querySelectorAll("[data-tl-year-pill]").forEach((btn) => {
        btn.addEventListener("click", () => {
            timelineYearFilter = btn.dataset.tlYearPill || "all";
            rerenderNotes();
        });
    });
    container.querySelectorAll("[data-tl-person-pill]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.tlPersonPill;
            timelinePersonFilter = timelinePersonFilter === id ? "all" : id;
            rerenderNotes();
        });
    });
    container.querySelector("#tl-sort-select")?.addEventListener("change", (e) => {
        timelineSortOrder = e.target.value || "newest";
        rerenderNotes();
    });
    container.querySelector("#tl-person-filter")?.addEventListener("change", (e) => {
        timelinePersonFilter = e.target.value;
        rerenderNotes();
    });
    container.querySelector("#tl-cat-filter")?.addEventListener("change", (e) => {
        timelineCatFilter = e.target.value;
        rerenderNotes();
    });
    container.querySelector("#tl-year-filter")?.addEventListener("change", (e) => {
        timelineYearFilter = e.target.value;
        rerenderNotes();
    });

    // Open Polaroid Memory Studio or Celebration Studio
    container.querySelectorAll("[data-tl-open-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const ev = combinedTimeline.find((x) => x.id === btn.dataset.tlOpenId);
            if (ev) openMemoryStudioModal(ev, rerenderNotes);
        });
    });

    // Washi Note Search & Notebook Filters
    container.querySelector("#notes-search-inp")?.addEventListener("input", (e) => {
        const pos = e.target.selectionStart || e.target.value.length;
        noteSearchTerm = e.target.value;
        rerenderNotes();
        const nextInp = container.querySelector("#notes-search-inp");
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll("[data-nb-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            noteNotebookFilter = btn.dataset.nbFilter;
            rerenderNotes();
        });
    });

    // Inline Washi-Tape Checklist Toggle Directly on Card Front
    container.querySelectorAll("[data-note-cl-toggle]").forEach((row) => {
        row.addEventListener("click", async (e) => {
            e.stopPropagation();
            const noteId = row.dataset.noteClToggle;
            const clId = row.dataset.clId;
            const note = allNotes.find((x) => x.id === noteId);
            if (!note || !canEditOrDeleteNote(note)) return;

            let becameDone = false;
            const nextList = getNoteChecklistItems(note).map((ci) => {
                if (ci.id === clId) {
                    becameDone = !ci.done;
                    return { ...ci, done: becameDone };
                }
                return ci;
            });

            await updateDoc(getNoteDocRef(note), {
                checklist: nextList,
                updatedAt: serverTimestamp()
            });

            if (becameDone) {
                const rect = row.getBoundingClientRect();
                createSparkleAnimation(rect.left + 12, rect.top + 8);
            }
        });
    });

    // 1-Tap Pin / Unpin Note (Syncs to Top & Home Polaroid Scrapbook)
    container.querySelectorAll(".note-pin-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (!n || !canEditOrDeleteNote(n)) return;
            const nextPin = !Boolean(n.pinned);
            await updateDoc(getNoteDocRef(n), {
                pinned: nextPin,
                updatedAt: serverTimestamp()
            });
            showToast(nextPin ? "📌 Pinned to top & Home Scrapbook!" : "Unpinned note.", "info");
        });
    });

    // Open Note Viewer / Quick Edit
    container.querySelectorAll("[data-open-note-id]").forEach((card) => {
        card.addEventListener("click", (e) => {
            if (e.target.closest("button, [data-note-cl-toggle]")) return;
            const n = allNotes.find((x) => x.id === card.dataset.openNoteId);
            if (!n) return;
            const cl = getNoteChecklistItems(n);
            openModal(n.title || "Note", `
                <div class="space-y-4">
                    ${n.imageUrl ? `<img src="${escapeHtml(n.imageUrl)}" class="w-full max-h-64 object-cover rounded-2xl">` : ""}
                    <p class="text-xs muted-text">${escapeHtml(n.notebook || "General")} • ${n.isPrivate ? "🔒 Private" : "Shared"}${n.pinned ? " • 📌 Pinned" : ""}</p>
                    ${cl.length > 0 ? `
                        <div class="subtle-card p-3.5 rounded-2xl space-y-1.5">
                            ${cl.map((ci) => `
                                <div class="flex items-center gap-2 text-xs ${ci.done ? "line-through muted-text" : "font-semibold"}">
                                    <span>${ci.done ? "☑️" : "⬜"}</span>
                                    <span>${escapeHtml(ci.title)}</span>
                                </div>
                            `).join("")}
                        </div>
                    ` : ""}
                    ${n.content ? `<p class="text-sm secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(n.content)}</p>` : ""}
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
            rerenderNotes();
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
