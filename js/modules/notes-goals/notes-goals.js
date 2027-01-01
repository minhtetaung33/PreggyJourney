// ============================================================================
// NestKnot — Notes, 3D/4D Family History Scrapbook, Journal, Vault & Goals
// Core Module: State, Shared Helpers, Family History Builder & Event Routing
// Exports: renderNotes, renderGoals + shared helpers for detail & creator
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
} from "../../firebase.js";

import { TIMELINE_CATEGORIES } from "../../data-catalog.js";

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
    isAdmin
} from "../../state.js";

import { evaluateCustomRules } from "../../rules-engine.js";

import {
    confirmDeleteModal,
    showToast,
    createSparkleAnimation
} from "../../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../../avatars.js";

import { resolveGoalsTrackers } from "../../life-stage.js";

import {
    normalizeBackdropId,
    getBoardBackdropMeta,
    resolveCardCoverVisual
} from "../work/work.js";

import {
    getAllCelebrations,
    getCelebrationIcon,
    getAnniversarySubtypeMeta,
    openCelebrationEditorModal
} from "../celebrations.js";

import {
    renderScrapbookStudioTab,
    renderJournalGratitudeTab,
    renderVaultTab,
    renderHabitsTab,
    renderGoalsListTab,
    bindClotheslineNaturalScroll,
    bindScrapbook3DPhysics
} from "./notes-goals-detail.js";

import {
    openNotesBackdropModal,
    openMemoryStudioModal,
    openNoteStudioModal,
    openNoteEditorModal,
    openJournalEditorModal,
    openTimelineModal,
    openHabitModal,
    openGoalModal
} from "./notes-goals-creator.js";

// ============================================================================
// SHARED UI STATE STORE
// ============================================================================

export const ngStore = {
    activeNotesTab: "studio",     // 'studio' | 'journal' | 'vault'
    noteNotebookFilter: "all",
    noteSearchTerm: "",
    revealedVaultIds: new Set(),

    timelinePersonFilter: "all",
    timelineCatFilter: "all",
    timelineYearFilter: "all",
    timelineSortOrder: "newest",  // 'newest' | 'oldest'
    notesCardDensity: "rich",     // 'rich' | 'compact'
    notesBackdrop: "cotton_candy",
    clotheslineCleanup: null,

    activeGoalsTab: "habits",     // 'habits' | 'goals'
    goalCategoryFilter: "all",
    showCompletedGoals: true,
    showAllGoalsTabs: false
};

// ============================================================================
// CONSTANTS: WASHI TAPE, PAPER COLORS/TEXTURES, POLAROIDS, LABELS & GOALS
// ============================================================================

const TIMELINE_ART_BASE_PATH = "./assets/timeline";
const TIMELINE_ART_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];
const resolvedTimelineArtCache = new Map();

export const NOTE_COLORS = [
    { id: "pink",     label: "Blush Pink", dot: "#ec4899", tapeCls: "nt-tape-pink"     },
    { id: "sky",      label: "Sky Blue",   dot: "#0ea5e9", tapeCls: "nt-tape-sky"      },
    { id: "yellow",   label: "Butter",     dot: "#eab308", tapeCls: "nt-tape-yellow"   },
    { id: "teal",     label: "Mint Teal",  dot: "#14b8a6", tapeCls: "nt-tape-teal"     },
    { id: "lavender", label: "Lavender",   dot: "#8b5cf6", tapeCls: "nt-tape-lavender" }
];

export const PAPER_COLORS = [
    { id: "white",    label: "Frosted White", dot: "#ffffff", cls: "nt-pcol-white"    },
    { id: "cream",    label: "Warm Cream",    dot: "#fef7e4", cls: "nt-pcol-cream"    },
    { id: "canary",   label: "Canary Yellow", dot: "#fef9c3", cls: "nt-pcol-canary"   },
    { id: "blush",    label: "Blush Pink",    dot: "#fce7f3", cls: "nt-pcol-blush"    },
    { id: "mint",     label: "Mint Note",     dot: "#dcfce7", cls: "nt-pcol-mint"     },
    { id: "sky",      label: "Sky Paper",     dot: "#e0f2fe", cls: "nt-pcol-sky"      },
    { id: "lavender", label: "Lavender",      dot: "#ede9fe", cls: "nt-pcol-lavender" },
    { id: "peach",    label: "Warm Peach",    dot: "#ffedd5", cls: "nt-pcol-peach"    }
];

export const TAPE_PATTERNS = [
    { id: "solid",   label: "Solid",   cls: "" },
    { id: "stripes", label: "Stripes", cls: "nt-tape-pat-stripes" },
    { id: "dots",    label: "Dots",    cls: "nt-tape-pat-dots" },
    { id: "sparkle", label: "Gloss",   cls: "nt-tape-pat-sparkle" }
];

export const PAPER_STYLES = [
    { id: "clean", label: "Clean",    cls: "" },
    { id: "ruled", label: "Ruled",    cls: "nt-paper-ruled" },
    { id: "dots",  label: "Dot Grid", cls: "nt-paper-dots" }
];

export const POLAROID_FRAME_STYLES = [
    { id: "classic",  label: "Classic White" },
    { id: "vintage",  label: "Vintage Cream" },
    { id: "pastel",   label: "Pastel Glass"  },
    { id: "luminous", label: "Luminous Glow" }
];

export const CLOTHESPIN_COLORS = [
    { id: "wood",     label: "Wood",     cls: "tl-pin-wood",     dot: "#d4a373" },
    { id: "pink",     label: "Blush",    cls: "tl-pin-pink",     dot: "#f48fb1" },
    { id: "mint",     label: "Mint",     cls: "tl-pin-mint",     dot: "#6ee7b7" },
    { id: "lavender", label: "Lavender", cls: "tl-pin-lavender", dot: "#a78bfa" },
    { id: "yellow",   label: "Honey",    cls: "tl-pin-yellow",   dot: "#f5c249" },
    { id: "sky",      label: "Sky",      cls: "tl-pin-sky",      dot: "#60a5fa" }
];

export const POLAROID_ART_GALLERY = [
    { id: "cozy",      label: "Cozy Morning",  icon: "☕" },
    { id: "beach",     label: "Beach Escape",  icon: "🏖️" },
    { id: "garden",    label: "Green Thumb",   icon: "🪴" },
    { id: "birthday",  label: "Birthday Cake", icon: "🎂" },
    { id: "travel",    label: "Weekend Trip",  icon: "✈️" },
    { id: "picnic",    label: "Summer Picnic", icon: "🧺" },
    { id: "wedding",   label: "Love & Rings",  icon: "💍" },
    { id: "pet",       label: "Pet Playtime",  icon: "🐾" },
    { id: "milestone", label: "Big Milestone", icon: "🏆" }
];

export const DEFAULT_NOTES_LABELS = [
    { id: "nt_lbl_fav",      label: "FAVORITE",  color: "#ec4899" },
    { id: "nt_lbl_family",   label: "FAMILY",    color: "#8b5cf6" },
    { id: "nt_lbl_trip",     label: "TRIP",      color: "#0ea5e9" },
    { id: "nt_lbl_routine",  label: "ROUTINE",   color: "#10b981" },
    { id: "nt_lbl_idea",     label: "IDEA",      color: "#f59e0b" },
    { id: "nt_lbl_memories", label: "KEEPSAKE",  color: "#f43f5e" }
];

export const NOTEBOOKS = ["General", "Family", "Morning", "Grocery", "Ideas", "Work", "School", "Health", "Recipes", "Home"];

export const GOAL_CATEGORIES = [
    { id: "Personal", kwIcon: "sparkles" },
    { id: "Fitness",  kwIcon: "health" },
    { id: "Family",   kwIcon: "family" },
    { id: "Career",   kwIcon: "work" },
    { id: "Learning", kwIcon: "school" },
    { id: "Finance",  kwIcon: "money" },
    { id: "Reading",  kwIcon: "notes" },
    { id: "Creative", kwIcon: "customize" }
];

export const HABIT_KW_ICONS = [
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

// ============================================================================
// SHARED HELPER UTILITIES
// ============================================================================

export function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

export function resolveHabitKwIcon(rawIcon) {
    if (HABIT_KW_ICONS.some((x) => x.id === rawIcon)) return rawIcon;
    if (rawIcon && LEGACY_HABIT_EMOJI_TO_KW[rawIcon]) return LEGACY_HABIT_EMOJI_TO_KW[rawIcon];
    return "sparkles";
}

export function renderMiniPerson(person) {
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

export function formatPolaroidShortDate(iso) {
    if (!iso || iso.length < 10) return "Memory";
    const dt = new Date(`${iso.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
    return dt.toLocaleDateString(undefined, { month: "short", day: "2-digit" });
}

export function computeYearsSince(iso) {
    if (!iso || iso.length < 10) return 0;
    const dt = new Date(`${iso.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return 0;
    const now = new Date();
    let yrs = now.getFullYear() - dt.getFullYear();
    const hadAnniv = (now.getMonth() > dt.getMonth()) || (now.getMonth() === dt.getMonth() && now.getDate() >= dt.getDate());
    if (!hadAnniv) yrs -= 1;
    return Math.max(0, yrs);
}

export function getCurrentActor() {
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

export function getNotesLabelsCatalog() {
    const raw = state.userPrefs?.notesLabelsCatalog;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw
            .filter((lb) => lb && lb.id && lb.label)
            .map((lb) => ({ id: String(lb.id), label: String(lb.label), color: String(lb.color || "#8b5cf6") }));
    }
    return DEFAULT_NOTES_LABELS.map((lb) => ({ ...lb }));
}

export async function saveNotesLabelsCatalog(nextLabels) {
    const clean = (Array.isArray(nextLabels) ? nextLabels : [])
        .filter((lb) => lb && lb.id && String(lb.label || "").trim())
        .map((lb) => ({
            id: String(lb.id),
            label: String(lb.label).trim(),
            color: String(lb.color || "#8b5cf6")
        }));
    await saveUserPrefs({ notesLabelsCatalog: clean });
}

export function normalizeItemLinks(raw) {
    if (Array.isArray(raw?.links)) {
        return raw.links
            .filter((lk) => lk && lk.url)
            .map((lk, idx) => ({
                id: String(lk.id || `nlk_${idx}`),
                title: String(lk.title || lk.url),
                url: String(lk.url)
            }));
    }
    return [];
}

export function normalizeItemChecklist(raw) {
    if (Array.isArray(raw?.checklist) && raw.checklist.length > 0) {
        return raw.checklist
            .filter((item) => item && String(item.title || "").trim())
            .map((item, idx) => ({
                id: String(item.id || `cl_${idx}`),
                title: String(item.title || "").trim(),
                done: Boolean(item.done)
            }));
    }
    return [];
}

export function getNoteChecklistItems(note) {
    return normalizeItemChecklist(note);
}

export function compressImageFileToDataUrl(file, maxDim = 540, quality = 0.78) {
    return new Promise((resolve, reject) => {
        if (!file) { reject(new Error("No file selected.")); return; }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Unsupported image format."));
            img.onload = () => {
                const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                const w = Math.max(1, Math.round(img.width * scale));
                const h = Math.max(1, Math.round(img.height * scale));
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
    });
}

function mixHexForDarkSurface(hex) {
    const clean = String(hex || "").replace("#", "");
    if (clean.length !== 6) return "rgba(30, 38, 56, 0.92)";
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return "rgba(30, 38, 56, 0.92)";
    const r = Math.round(((num >> 16) & 255) * 0.24 + 14);
    const g = Math.round(((num >> 8) & 255) * 0.24 + 16);
    const b = Math.round((num & 255) * 0.24 + 26);
    return `rgba(${r}, ${g}, ${b}, 0.94)`;
}

function mixHexForLightPastel(hex) {
    const clean = String(hex || "").replace("#", "");
    if (clean.length !== 6) return "rgba(255, 255, 255, 0.92)";
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return "rgba(255, 255, 255, 0.92)";
    const r = Math.round(((num >> 16) & 255) * 0.28 + 255 * 0.72);
    const g = Math.round(((num >> 8) & 255) * 0.28 + 255 * 0.72);
    const b = Math.round((num & 255) * 0.28 + 255 * 0.72);
    return `rgb(${r}, ${g}, ${b})`;
}

// ============================================================================
// CUSTOM ./assets/timeline/ 3D DIORAMA LOADER + 9 BUILT-IN SVG FALLBACKS
// ============================================================================

export function normalizeTimelineArtKey(artKind = "cozy") {
    const key = String(artKind || "cozy").toLowerCase().trim();
    if (["wedding", "engagement", "dating"].includes(key)) return "wedding";
    if (["home", "garden"].includes(key)) return "garden";
    if (["pet", "pet_gotcha"].includes(key)) return "pet";
    if (["goal", "work", "school", "graduation", "milestone"].includes(key)) return "milestone";
    if (["cozy", "beach", "birthday", "travel", "picnic"].includes(key)) return key;
    return "cozy";
}

function renderPolaroidFallbackSVG(artKey = "cozy") {
    switch (artKey) {
        case "beach":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <defs>
                        <linearGradient id="polBeachSky" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#e0f2fe"/>
                        </linearGradient>
                    </defs>
                    <rect width="180" height="72" fill="url(#polBeachSky)"/>
                    <path d="M24 28 C18 28 16 20 22 18 C25 12 36 12 39 18 C45 18 46 28 38 28 Z" fill="#ffffff" opacity="0.9"/>
                    <path d="M128 24 C122 24 120 17 126 15 C129 10 138 10 141 15 C147 15 148 24 140 24 Z" fill="#ffffff" opacity="0.88"/>
                    <rect y="64" width="180" height="30" fill="#38bdf8"/>
                    <path d="M0 90 Q30 82 60 90 T120 90 T180 90 L180 100 L0 100 Z" fill="#e0f2fe"/>
                    <rect y="94" width="180" height="56" fill="#fef3c7"/>
                    <ellipse cx="66" cy="112" rx="40" ry="16" fill="#fcd34d" stroke="#d97706" stroke-width="2"/>
                    <path d="M44 106 C46 86 86 86 88 106 Z" fill="#fde68a" stroke="#d97706" stroke-width="2"/>
                    <path d="M44 103 Q66 111 88 103" fill="none" stroke="#f472b6" stroke-width="4.5" stroke-linecap="round"/>
                    <path d="M124 118 C118 110 130 104 134 114 C138 118 128 124 124 118 Z" fill="#fda4af" stroke="#e11d48" stroke-width="1.5"/>
                    <path d="M142 126 C136 117 154 115 154 126 C154 132 142 132 142 126 Z" fill="#fbcfe8" stroke="#db2777" stroke-width="1.5"/>
                    <circle cx="108" cy="128" r="5" fill="#fb923c" opacity="0.8"/>
                </svg>
            `;
        case "picnic":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="62" fill="#e0f2fe"/>
                    <circle cx="30" cy="24" r="14" fill="#fde047"/>
                    <path d="M0 58 Q50 42 100 56 T180 54 L180 150 L0 150 Z" fill="#bbf7d0"/>
                    <polygon points="18,144 58,92 162,100 134,148" fill="#ffffff" stroke="#fca5a5" stroke-width="2"/>
                    <path d="M42 114 L148 122 M30 130 L142 138 M72 94 L50 144 M104 96 L84 146 M136 98 L116 147" stroke="#f87171" stroke-width="4" opacity="0.45"/>
                    <path d="M62 74 C62 46 118 46 118 74" fill="none" stroke="#b45309" stroke-width="4.5" stroke-linecap="round"/>
                    <path d="M54 74 L126 74 L118 112 L62 112 Z" fill="#f59e0b" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
                    <circle cx="76" cy="68" r="9" fill="#ef4444"/><circle cx="94" cy="66" r="10" fill="#fde047"/><circle cx="110" cy="70" r="8" fill="#fb923c"/>
                    <path d="M110 124 Q124 108 138 124 Z" fill="#fb7185" stroke="#16a34a" stroke-width="3.5" stroke-linejoin="round"/>
                </svg>
            `;
        case "birthday":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fdf2f8"/>
                    <path d="M0 24 Q30 38 60 22 Q90 38 120 22 Q150 38 180 24" fill="none" stroke="#f9a8d4" stroke-width="2"/>
                    <ellipse cx="90" cy="126" rx="58" ry="12" fill="#e2e8f0"/>
                    <rect x="44" y="78" width="92" height="44" rx="10" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
                    <path d="M44 86 Q56 100 68 86 Q80 100 92 86 Q104 100 116 86 Q128 100 136 86 L136 78 Q136 72 128 72 L52 72 Q44 72 44 78 Z" fill="#fbcfe8" stroke="#ec4899" stroke-width="1.6"/>
                    <rect x="64" y="48" width="7" height="24" rx="3" fill="#93c5fd"/>
                    <rect x="86" y="44" width="7" height="28" rx="3" fill="#f472b6"/>
                    <rect x="108" y="48" width="7" height="24" rx="3" fill="#a78bfa"/>
                    <ellipse cx="67.5" cy="42" rx="4" ry="6" fill="#fde047"/><ellipse cx="89.5" cy="38" rx="4.5" ry="6.5" fill="#fb923c"/><ellipse cx="111.5" cy="42" rx="4" ry="6" fill="#fde047"/>
                    <circle cx="78" cy="108" r="2.6" fill="#334155"/><circle cx="102" cy="108" r="2.6" fill="#334155"/>
                    <path d="M86 112 Q90 116 94 112" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round"/>
                </svg>
            `;
        case "wedding":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fff1f2"/>
                    <path d="M90 54 C90 54 66 39 66 26 C66 19 72 14 78 14 C83 14 87 17 90 22 C93 17 97 14 102 14 C108 14 114 19 114 26 C114 39 90 54 90 54 Z" fill="#f43f5e" opacity="0.88"/>
                    <circle cx="74" cy="94" r="28" fill="none" stroke="#f59e0b" stroke-width="7"/>
                    <circle cx="106" cy="94" r="28" fill="none" stroke="#fbbf24" stroke-width="7"/>
                    <polygon points="74,56 84,66 74,74 64,66" fill="#bae6fd" stroke="#0ea5e9" stroke-width="2"/>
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
                    </g>
                    <g transform="rotate(9 116 94)">
                        <rect x="86" y="68" width="60" height="44" rx="10" fill="#f8fafc" stroke="#334155" stroke-width="2.2"/>
                        <circle cx="116" cy="90" r="13" fill="#38bdf8" stroke="#1e293b" stroke-width="3"/>
                    </g>
                </svg>
            `;
        case "garden":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#ecfdf5"/>
                    <path d="M62 84 L118 84 L110 124 L70 124 Z" fill="#f97316" stroke="#c2410c" stroke-width="2"/>
                    <rect x="57" y="76" width="66" height="11" rx="5" fill="#fb923c" stroke="#c2410c" stroke-width="2"/>
                    <path d="M90 76 C84 52 76 34 90 26 C104 34 96 52 90 76 Z" fill="#34d399" stroke="#059669" stroke-width="2"/>
                    <path d="M88 76 C68 68 58 50 68 42 C80 44 86 60 88 76 Z" fill="#6ee7b7" stroke="#059669" stroke-width="2"/>
                    <path d="M92 76 C112 68 122 50 112 42 C100 44 94 60 92 76 Z" fill="#6ee7b7" stroke="#059669" stroke-width="2"/>
                </svg>
            `;
        case "pet":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fff7ed"/>
                    <ellipse cx="56" cy="64" rx="13" ry="17" transform="rotate(-18 56 64)" fill="#fb923c"/>
                    <ellipse cx="78" cy="46" rx="13" ry="18" transform="rotate(-6 78 46)" fill="#fb923c"/>
                    <ellipse cx="104" cy="46" rx="13" ry="18" transform="rotate(6 104 46)" fill="#fb923c"/>
                    <ellipse cx="126" cy="64" rx="13" ry="17" transform="rotate(18 126 64)" fill="#fb923c"/>
                    <path d="M90 68 C66 68 54 88 58 106 C62 120 74 124 86 120 C89 119 91 119 94 120 C106 124 118 120 122 106 C126 88 114 68 90 68 Z" fill="#f97316"/>
                </svg>
            `;
        case "milestone":
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fefce8"/>
                    <path d="M62 42 L118 42 L112 78 C110 92 101 100 90 100 C79 100 70 92 68 78 Z" fill="#fbbf24" stroke="#d97706" stroke-width="2.5"/>
                    <rect x="84" y="100" width="12" height="16" fill="#d97706"/>
                    <rect x="66" y="114" width="48" height="12" rx="5" fill="#f59e0b" stroke="#b45309" stroke-width="2"/>
                    <path d="M90 54 L94 64 L104 65 L96 72 L98 82 L90 77 L82 82 L84 72 L76 65 L86 64 Z" fill="#ffffff"/>
                </svg>
            `;
        case "cozy":
        default:
            return `
                <svg viewBox="0 0 180 150" class="w-full h-full block" aria-hidden="true">
                    <rect width="180" height="150" fill="#fef3c7"/>
                    <rect x="104" y="16" width="58" height="58" rx="8" fill="#bae6fd" stroke="#d97706" stroke-width="3"/>
                    <rect x="0" y="96" width="180" height="54" fill="#fed7aa"/>
                    <path d="M42 80 L82 80 L78 106 C76 112 48 112 46 106 Z" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
                    <ellipse cx="62" cy="82" rx="18" ry="4" fill="#92400e"/>
                </svg>
            `;
    }
}

export function renderPolaroidKawaiiArt(artKind = "cozy") {
    const key = normalizeTimelineArtKey(artKind);
    const cached = resolvedTimelineArtCache.get(key);

    if (cached === null) {
        return renderPolaroidFallbackSVG(key);
    }

    if (typeof cached === "string") {
        return `<img src="${escapeHtml(cached)}" alt="" class="w-full h-full object-cover block" loading="lazy" decoding="async" draggable="false">`;
    }

    return `
        <div class="relative w-full h-full overflow-hidden">
            ${renderPolaroidFallbackSVG(key)}
            <img
                data-tl-art-key="${escapeHtml(key)}"
                data-ext-idx="0"
                src="${TIMELINE_ART_BASE_PATH}/${escapeHtml(key)}.${TIMELINE_ART_EXTENSIONS[0]}"
                alt=""
                class="absolute inset-0 w-full h-full object-cover block"
                style="opacity: 0; transition: opacity 0.25s ease, transform 0.45s var(--smooth);"
                loading="lazy"
                decoding="async"
                draggable="false"
            >
        </div>
    `;
}

export function bindTimelineArtImages(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("img[data-tl-art-key]").forEach((img) => {
        if (img.dataset.artBound === "1") return;
        img.dataset.artBound = "1";

        const key = img.dataset.tlArtKey || "cozy";

        const markReady = () => {
            resolvedTimelineArtCache.set(key, img.getAttribute("src") || `${TIMELINE_ART_BASE_PATH}/${key}.png`);
            img.style.opacity = "1";
        };

        const handleError = () => {
            const nextIdx = (Number(img.dataset.extIdx) || 0) + 1;
            if (nextIdx < TIMELINE_ART_EXTENSIONS.length) {
                img.dataset.extIdx = String(nextIdx);
                img.src = `${TIMELINE_ART_BASE_PATH}/${key}.${TIMELINE_ART_EXTENSIONS[nextIdx]}`;
            } else {
                resolvedTimelineArtCache.set(key, null);
                img.remove();
            }
        };

        img.addEventListener("load", markReady);
        img.addEventListener("error", handleError);

        if (img.complete) {
            if (img.naturalWidth > 0) markReady();
            else handleError();
        }
    });
}

// ============================================================================
// STORAGE, CARD VISUALS & STREAK HELPERS
// ============================================================================

export function getNoteColRef(isPrivate) {
    return isPrivate
        ? privateCol(state.userId, "notes")
        : householdCol(state.householdId, "notes");
}

export function getNoteDocRef(note) {
    if (note._storage === "private" || note.isPrivate) {
        return privateDocRef(state.userId, "notes", note.id);
    }
    return householdDocRef(state.householdId, "notes", note.id);
}

export function canEditOrDeleteNote(note) {
    if (note._storage === "private") return true;
    if (note.createdBy === state.userId) return true;
    return isAdmin() && !note.isPrivate;
}

export function getLast7DaysISO() {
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

export function calculateHabitStreak(completedDates = []) {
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

export function getTimelineCategoryMeta(catId) {
    return TIMELINE_CATEGORIES.find((c) => c.id === catId) || { id: "memory", label: "Memory", icon: "💛" };
}

export function resolvePolaroidPinClass(ev, idx) {
    const explicit = CLOTHESPIN_COLORS.find((p) => p.id === ev.pinColor);
    if (explicit) return explicit.cls;
    if (ev.category === "anniversary") return "tl-pin-pink";
    if (ev.category === "birthday") return "tl-pin-lavender";
    if (ev.category === "travel") return "tl-pin-yellow";
    if (ev.category === "home" || ev.category === "goal") return "tl-pin-mint";
    if (ev.category === "pet") return "tl-pin-wood";
    return CLOTHESPIN_COLORS[idx % CLOTHESPIN_COLORS.length].cls;
}

export function resolvePolaroidArtKind(ev) {
    if (ev.artKind && POLAROID_ART_GALLERY.some((a) => a.id === ev.artKind)) {
        return ev.artKind;
    }
    if (ev.category === "anniversary") {
        const sub = getAnniversarySubtypeMeta(ev.anniversarySubtype || ev);
        return normalizeTimelineArtKey(sub.timelineArt || "wedding");
    }
    if (ev.category === "birthday") return "birthday";
    if (ev.category === "travel") return "travel";
    if (ev.category === "home") return "garden";
    if (ev.category === "pet") return "pet";
    if (["goal", "work", "school", "milestone", "graduation"].includes(ev.category)) return "milestone";
    return "cozy";
}

export function resolvePolaroidFrameProps(ev) {
    const styleId = String(ev?.frameStyle || "classic");
    const coverVisual = resolveCardCoverVisual({
        coverColor: ev?.coverColor || (styleId === "luminous" ? "sakura_sunset" : "cotton_candy"),
        coverPattern: ev?.coverPattern || "none",
        coverMode: "full"
    });
    const patCls = coverVisual?.patternCls || "";

    if (styleId === "vintage") {
        return { cls: `tl-frame-vintage ${patCls}`, style: "", heroCss: coverVisual?.css || "linear-gradient(135deg, #f59e0b, #fbbf24)", patCls };
    }
    if (styleId === "pastel" && coverVisual) {
        return {
            cls: `tl-frame-pastel ${patCls}`,
            style: `--pol-frame-tint:${coverVisual.tintLight}; --pol-frame-tint-dark:${coverVisual.tintDark}; --pol-frame-border:${coverVisual.border};`,
            heroCss: coverVisual.css,
            patCls
        };
    }
    if (styleId === "luminous" && coverVisual) {
        return {
            cls: `tl-frame-luminous ${patCls}`,
            style: `--pol-frame-bg:${coverVisual.css};`,
            heroCss: coverVisual.css,
            patCls
        };
    }
    return {
        cls: patCls,
        style: "",
        heroCss: coverVisual?.css || "linear-gradient(135deg, #ec4899, #8b5cf6, #38bdf8)",
        patCls
    };
}

export function resolveWashiTapeProps(note, fallbackIdx = 0) {
    const rawTape = String(note?.color || "").trim();
    const stdTape = NOTE_COLORS.find((c) => c.id === rawTape);
    const patObj = TAPE_PATTERNS.find((p) => p.id === (note?.tapePattern || "solid")) || TAPE_PATTERNS[0];

    // Paper Texture (clean | ruled | dots — legacy paperStyle="cream" migrates cleanly to paperColor="cream")
    const rawPaperStyle = String(note?.paperStyle || "clean");
    const texObj = PAPER_STYLES.find((p) => p.id === rawPaperStyle) || PAPER_STYLES[0];

    // Paper Color (8 pastel presets OR custom hex from color wheel)
    const rawPaperColor = String(note?.paperColor || (rawPaperStyle === "cream" ? "cream" : "white")).trim();
    const stdPaper = PAPER_COLORS.find((p) => p.id === rawPaperColor);

    const classes = [texObj.cls];
    const styles = [];
    let accentHex = NOTE_COLORS[fallbackIdx % NOTE_COLORS.length].dot;
    let paperDotHex = "#ffffff";

    if (stdTape) {
        classes.push(stdTape.tapeCls);
        accentHex = stdTape.dot;
    } else if (/^#[0-9a-f]{6}$/i.test(rawTape)) {
        styles.push(`--tape-bg:${rawTape}b8; --tape-dot:${rawTape};`);
        accentHex = rawTape;
    } else {
        const defTape = NOTE_COLORS[fallbackIdx % NOTE_COLORS.length];
        classes.push(defTape.tapeCls);
        accentHex = defTape.dot;
    }

    if (stdPaper) {
        classes.push(stdPaper.cls);
        paperDotHex = stdPaper.dot;
    } else if (/^#[0-9a-f]{6}$/i.test(rawPaperColor)) {
        const lightPastel = mixHexForLightPastel(rawPaperColor);
        const darkTint = mixHexForDarkSurface(rawPaperColor);
        styles.push(`--nt-paper-bg:${lightPastel}; --nt-paper-border:${rawPaperColor}77; --nt-paper-bg-dark:${darkTint}; --nt-paper-border-dark:${rawPaperColor}66;`);
        paperDotHex = rawPaperColor;
    } else {
        classes.push("nt-pcol-white");
    }

    return {
        cardCls: classes.filter(Boolean).join(" "),
        cardStyle: styles.join(" "),
        tapePatCls: patObj.cls,
        accentHex,
        paperDotHex,
        resolvedPaperColor: rawPaperColor,
        resolvedPaperStyle: texObj.id
    };
}

/**
 * Auto-persists an auto-synced Family Birth / Goal / Trip Polaroid into Firestore
 * `timeline` on first customization so you can style covers, pins, photos & reflections!
 */
export async function ensureTimelineMemoryPersisted(mem) {
    if (!mem || mem.source === "timeline") return mem;
    if (!state.householdId || !state.userId) return mem;

    const payload = {
        title: String(mem.title || "Family Memory").trim(),
        category: mem.category || "memory",
        anniversarySubtype: mem.anniversarySubtype || "",
        date: String(mem.date || getTodayISO()).slice(0, 10),
        profileId: mem.profileId || "all",
        birthProfileId: mem.birthProfileId || "",
        imageUrl: mem.imageUrl || "",
        artKind: mem.artKind || resolvePolaroidArtKind(mem),
        description: mem.description || "",
        pinColor: mem.pinColor || "wood",
        frameStyle: mem.frameStyle || "classic",
        coverColor: mem.coverColor || "",
        coverPattern: mem.coverPattern || "none",
        labels: Array.isArray(mem.labels) ? mem.labels : [],
        checklist: normalizeItemChecklist(mem),
        links: normalizeItemLinks(mem),
        reflections: Array.isArray(mem.reflections) ? mem.reflections : [],
        isPrivate: false,
        createdBy: state.userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };

    const ref = await addDoc(householdCol(state.householdId, "timeline"), payload);
    return { ...mem, id: ref.id, source: "timeline" };
}

// ============================================================================
// FAMILY HISTORY TIMELINE BUILDER (DEDUPLICATED BIRTHS • ANNIVERSARIES • ETC.)
// ============================================================================

function formatOriginAnniversaryTitle(cel, sub) {
    const raw = String(cel.title || "").trim();
    const names = (cel.honorees || []).map((p) => p.name).filter(Boolean).join(" & ");

    if (sub.id === "wedding") {
        if (/^our\s+wedding\s+anniversary$/i.test(raw) || /^wedding\s+anniversary$/i.test(raw)) {
            return names ? `${names} Married` : "Wedding Day";
        }
        return raw;
    }
    if (sub.id === "engagement" && /^engagement\s+anniversary$/i.test(raw)) {
        return names ? `${names} Engaged` : "Engagement Day";
    }
    if (sub.id === "pet_gotcha" && /^gotcha\s+day$/i.test(raw)) {
        return names ? `${names}'s Gotcha Day` : "Pet Gotcha Day";
    }
    return raw || sub.label;
}

export function buildFamilyHistoryTimelineEvents() {
    const events = [];
    const savedMemoryKeys = new Set();
    const savedBirthProfileIds = new Set();
    const allCels = getAllCelebrations({ respectProfileFilter: false });
    const celByProfileBirthday = new Map();

    // Match birthdays reliably across linkedProfileId, honoreeIds, and profileId
    allCels.forEach((c) => {
        if (c.type !== "birthday") return;
        if (c.linkedProfileId) celByProfileBirthday.set(c.linkedProfileId, c);
        (c.honoreeIds || []).forEach((hid) => {
            if (hid && !celByProfileBirthday.has(hid)) celByProfileBirthday.set(hid, c);
        });
        if (c.profileId && c.profileId !== "all" && !celByProfileBirthday.has(c.profileId)) {
            celByProfileBirthday.set(c.profileId, c);
        }
    });

    const profileDobIds = new Set(
        (state.profiles || []).filter((p) => p.dob && String(p.dob).length >= 10).map((p) => p.id)
    );

    // 1. Manual & Persisted Life Timeline Memories
    (state.timeline || []).forEach((ev) => {
        const dt = String(ev.date || getTodayISO()).slice(0, 10);
        if (ev.celebrationKey && dt) {
            savedMemoryKeys.add(`${ev.celebrationKey}_${dt}`);
        }
        if (ev.birthProfileId) {
            savedBirthProfileIds.add(ev.birthProfileId);
        }
        const subMeta = ev.category === "anniversary" && ev.anniversarySubtype
            ? getAnniversarySubtypeMeta(ev.anniversarySubtype)
            : null;
        const linkedBday = ev.birthProfileId
            ? (celByProfileBirthday.get(ev.birthProfileId) || null)
            : (ev.category === "birthday" && ev.profileId && ev.profileId !== "all" ? (celByProfileBirthday.get(ev.profileId) || null) : null);

        events.push({
            id: ev.id,
            source: "timeline",
            birthProfileId: ev.birthProfileId || "",
            celebration: linkedBday,
            title: ev.title,
            category: ev.category || "memory",
            anniversarySubtype: ev.anniversarySubtype || "",
            badgeLabel: subMeta ? `${subMeta.icon} ${subMeta.shortLabel}` : (ev.birthProfileId ? `🎂 Born ${dt.slice(0, 4)}` : getTimelineCategoryMeta(ev.category).label),
            date: dt,
            profileId: ev.profileId || "all",
            description: ev.description || "",
            imageUrl: ev.imageUrl || "",
            artKind: ev.artKind || "",
            pinColor: ev.pinColor || "",
            frameStyle: ev.frameStyle || "classic",
            coverColor: ev.coverColor || "",
            coverPattern: ev.coverPattern || "none",
            labels: Array.isArray(ev.labels) ? [...ev.labels] : [],
            checklist: normalizeItemChecklist(ev),
            links: normalizeItemLinks(ev),
            reflections: Array.isArray(ev.reflections) ? ev.reflections : [],
            raw: ev
        });
    });

    // 2. Real Family Birth Origins (e.g., 1956 • Dad Born)
    (state.profiles || []).forEach((p) => {
        if (!p.dob || String(p.dob).length < 10) return;
        if (savedBirthProfileIds.has(p.id)) return;
        const dobISO = String(p.dob).slice(0, 10);
        const birthYear = dobISO.slice(0, 4);
        const ageYrs = computeYearsSince(dobISO);
        const isPet = p.relationship === "pet" || (p.lifeStages || []).includes("pet");
        const linkedBdayCel = celByProfileBirthday.get(p.id) || null;

        events.push({
            id: `auto_dob_${p.id}`,
            source: "family_birth",
            birthProfileId: p.id,
            celebration: linkedBdayCel,
            title: `${p.name} Born`,
            category: isPet ? "pet" : "birthday",
            anniversarySubtype: "",
            badgeLabel: isPet ? `🐾 Born ${birthYear}` : `🎂 Born ${birthYear}`,
            date: dobISO,
            profileId: p.id,
            description: `${p.name} was born on ${formatDateShort(dobISO)}${ageYrs > 0 ? ` (${ageYrs} ${ageYrs === 1 ? "year" : "years"} ago)` : ""}.`,
            imageUrl: p.photoUrl || "",
            artKind: isPet ? "pet" : "birthday",
            pinColor: isPet ? "wood" : "lavender",
            frameStyle: "classic",
            coverColor: "",
            coverPattern: "none",
            labels: [],
            checklist: [],
            links: [],
            reflections: [],
            raw: p
        });
    });

    // 3. Real Celebration & Anniversary Origins (e.g., Jan 2024 • Min & Aki Married)
    allCels.forEach((cel) => {
        if (cel.source === "profile_birthday") return;
        if (cel.type === "birthday") {
            const matchedProfileHasDob = Boolean(
                (cel.linkedProfileId && profileDobIds.has(cel.linkedProfileId))
                || (cel.honoreeIds || []).some((id) => profileDobIds.has(id))
                || (cel.profileId && profileDobIds.has(cel.profileId))
            );
            if (matchedProfileHasDob) return;
        }

        const originISO = String(cel.originDate || cel.date || "").slice(0, 10);
        if (!originISO || originISO.length < 10) return;
        if (savedMemoryKeys.has(`${cel.celebrationKey}_${originISO}`)) return;

        const yrsSince = computeYearsSince(originISO);
        const originYr = originISO.slice(0, 4);

        if (cel.type === "anniversary") {
            const sub = getAnniversarySubtypeMeta(cel);
            const title = formatOriginAnniversaryTitle(cel, sub);
            const originVerb = sub.id === "wedding"
                ? "Married"
                : sub.id === "engagement"
                    ? "Engaged"
                    : sub.id === "dating"
                        ? "Together Since"
                        : sub.id === "home"
                            ? "Moved In"
                            : sub.id === "work"
                                ? "Career Start"
                                : sub.id === "pet_gotcha"
                                    ? "Gotcha Day"
                                    : "Origin";

            const catForFilter = sub.id === "pet_gotcha"
                ? "pet"
                : sub.id === "home"
                    ? "home"
                    : sub.id === "work"
                        ? "work"
                        : "anniversary";

            events.push({
                id: `auto_origin_${cel.celebrationKey}`,
                source: "celebration",
                celebrationKey: cel.celebrationKey,
                celebration: cel,
                title,
                category: catForFilter,
                anniversarySubtype: sub.id,
                badgeLabel: `${sub.icon} ${originVerb} ${originYr}`,
                date: originISO,
                profileId: cel.honoreeIds?.[0] || cel.profileId || "all",
                description: cel.customMessage
                    || `${sub.label} began on ${formatDateShort(originISO)}${yrsSince > 0 ? ` (${yrsSince} ${yrsSince === 1 ? "year" : "years"} ago)` : ""}.`,
                imageUrl: "",
                artKind: normalizeTimelineArtKey(sub.timelineArt || "wedding"),
                pinColor: sub.id === "home" ? "mint" : sub.id === "work" ? "sky" : sub.id === "pet_gotcha" ? "wood" : "pink",
                frameStyle: cel.coverMode === "full" ? "pastel" : "classic",
                coverColor: cel.coverColor || "",
                coverPattern: cel.coverPattern || "none",
                labels: [],
                checklist: [],
                links: [],
                reflections: [],
                raw: cel
            });
            return;
        }

        const icon = getCelebrationIcon(cel);
        events.push({
            id: `auto_origin_${cel.celebrationKey}`,
            source: "celebration",
            celebrationKey: cel.celebrationKey,
            celebration: cel,
            title: cel.type === "birthday" ? `${String(cel.title || "").replace(/('s)?\s*birthday$/i, "").trim() || cel.title} Born` : cel.title,
            category: cel.type || "milestone",
            anniversarySubtype: "",
            badgeLabel: cel.type === "birthday" ? `🎂 Born ${originYr}` : `${icon} ${originYr}`,
            date: originISO,
            profileId: cel.honoreeIds?.[0] || cel.profileId || "all",
            description: cel.customMessage || `${formatDateShort(originISO)}${cel.venue ? ` • 📍 ${cel.venue}` : ""}`,
            imageUrl: "",
            artKind: cel.type === "birthday" ? "birthday" : "milestone",
            pinColor: cel.type === "birthday" ? "lavender" : "yellow",
            frameStyle: "classic",
            coverColor: cel.coverColor || "",
            coverPattern: cel.coverPattern || "none",
            labels: [],
            checklist: [],
            links: [],
            reflections: [],
            raw: cel
        });
    });

    // 4. Completed Goals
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
                artKind: "milestone",
                pinColor: "mint",
                frameStyle: "classic",
                coverColor: "",
                coverPattern: "none",
                labels: [],
                checklist: [],
                links: [],
                reflections: [],
                raw: g
            });
        }
    });

    // 5. Trips from Extras (legacy safe)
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
                artKind: "travel",
                pinColor: "yellow",
                frameStyle: "classic",
                coverColor: "",
                coverPattern: "none",
                labels: [],
                checklist: [],
                links: [],
                reflections: [],
                raw: ex
            });
        }
    });

    return events;
}

// ============================================================================
// VIEW 1: NOTES, FAMILY HISTORY SCRAPBOOK, JOURNAL & VAULT
// ============================================================================

export function renderNotes(container, navigate) {
    if (!container) return;

    if (typeof ngStore.clotheslineCleanup === "function") {
        ngStore.clotheslineCleanup();
        ngStore.clotheslineCleanup = null;
    }

    if (state.userPrefs?.notesCardDensity === "compact" || state.userPrefs?.notesCardDensity === "rich") {
        ngStore.notesCardDensity = state.userPrefs.notesCardDensity;
    }
    if (state.userPrefs?.notesBackdrop) {
        ngStore.notesBackdrop = normalizeBackdropId(state.userPrefs.notesBackdrop);
    }

    const allNotes = state.notes || [];
    const regularNotes = allNotes
        .filter((n) => !n.isVault && !["journal", "gratitude"].includes(n.noteType))
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
    const journalEntries = allNotes.filter((n) => !n.isVault && ["journal", "gratitude"].includes(n.noteType));
    const vaultItems = allNotes.filter((n) => n.isVault);
    const canUseVault = canViewModule("vault");
    const combinedTimeline = buildFamilyHistoryTimelineEvents();

    const deepLink = consumePendingDeepLink("notes");
    if (deepLink) {
        if (deepLink.subtab === "timeline" || deepLink.kind === "timeline") {
            ngStore.activeNotesTab = "studio";
            ngStore.timelinePersonFilter = "all";
            ngStore.timelineCatFilter = "all";
            ngStore.timelineYearFilter = "all";
        } else if (deepLink.itemId) {
            const matchedNote = allNotes.find((n) => n.id === deepLink.itemId);
            if (matchedNote) {
                if (matchedNote.isVault) {
                    ngStore.activeNotesTab = "vault";
                } else if (["journal", "gratitude"].includes(matchedNote.noteType)) {
                    ngStore.activeNotesTab = "journal";
                } else {
                    ngStore.activeNotesTab = "studio";
                    ngStore.noteNotebookFilter = "all";
                    ngStore.noteSearchTerm = "";
                }
            } else if (["studio", "journal", "vault"].includes(deepLink.subtab)) {
                ngStore.activeNotesTab = deepLink.subtab;
            }
        } else if (["studio", "journal", "vault"].includes(deepLink.subtab)) {
            ngStore.activeNotesTab = deepLink.subtab;
        }
    }

    if (!["studio", "journal", "vault"].includes(ngStore.activeNotesTab)) {
        ngStore.activeNotesTab = "studio";
    }

    const backdrop = getBoardBackdropMeta(ngStore.notesBackdrop);

    container.innerHTML = `
        <div class="space-y-5 view-enter">
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(139,92,246,0.14), rgba(236,72,153,0.10), rgba(56,189,248,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("notes", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                            Family History Clothesline, Washi-Tape Notes, Journal &amp; Vault
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Notes &amp; Life Timeline</h1>
                        <p class="text-sm muted-text mt-0.5">Your family story across the decades—births, marriages, anniversaries, trips &amp; memories clipped onto an endless clothesline above your sticky notes.</p>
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

            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    <button type="button" data-notes-tab="studio" class="subtab-btn inline-flex items-center gap-1.5 ${ngStore.activeNotesTab === "studio" ? "active font-bold" : ""}">
                        <span>✨</span>
                        <span>Scrapbook Studio (${combinedTimeline.length + regularNotes.length})</span>
                    </button>
                    <button type="button" data-notes-tab="journal" class="subtab-btn inline-flex items-center gap-1.5 ${ngStore.activeNotesTab === "journal" ? "active" : ""}">
                        ${renderKawaiiIcon("health", { size: "xs", animate: false })}
                        <span>Journal &amp; Gratitude (${journalEntries.length})</span>
                    </button>
                    <button type="button" data-notes-tab="vault" class="subtab-btn inline-flex items-center gap-1.5 ${ngStore.activeNotesTab === "vault" ? "active" : ""}">
                        ${renderKawaiiIcon("family", { size: "xs", animate: false })}
                        <span>Info &amp; Doc Vault (${vaultItems.length})</span>
                    </button>
                </div>
            </div>

            <div>
                ${ngStore.activeNotesTab === "studio"
                    ? renderScrapbookStudioTab(combinedTimeline, regularNotes, backdrop, deepLink?.itemId || "")
                    : ngStore.activeNotesTab === "journal"
                        ? renderJournalGratitudeTab(journalEntries)
                        : renderVaultTab(vaultItems, canUseVault)
                }
            </div>
        </div>
    `;

    bindNotesEvents(container, navigate, allNotes, combinedTimeline);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-tl-card="${safeId}"]`)
                || container.querySelector(`[data-note-card="${safeId}"]`);
            if (targetEl) highlightTargetElement(targetEl);
        });
    }
}

function bindNotesEvents(container, navigate, allNotes, combinedTimeline) {
    const rerenderNotes = () => renderNotes(container, navigate);

    bindTimelineArtImages(container);

    container.querySelector("#notes-new-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: false }));
    container.querySelector("#washi-new-note-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: false }));
    container.querySelector("#notes-add-milestone-btn")?.addEventListener("click", () => openTimelineModal(null));
    container.querySelector("#tl-empty-add-mem")?.addEventListener("click", () => openTimelineModal(null));
    container.querySelector("#vault-add-btn")?.addEventListener("click", () => openNoteEditorModal(null, { isVault: true }));

    const openNewAnniv = () => openCelebrationEditorModal(null, { onSaved: rerenderNotes });
    container.querySelector("#notes-add-anniv-btn")?.addEventListener("click", openNewAnniv);
    container.querySelector("#tl-empty-add-cel")?.addEventListener("click", openNewAnniv);

    container.querySelectorAll("[data-notes-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ngStore.activeNotesTab = btn.dataset.notesTab;
            rerenderNotes();
        });
    });

    container.querySelector("#notes-backdrop-btn")?.addEventListener("click", () => {
        openNotesBackdropModal(ngStore.notesBackdrop, rerenderNotes);
    });
    container.querySelectorAll("[data-nt-density]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            ngStore.notesCardDensity = btn.dataset.ntDensity === "compact" ? "compact" : "rich";
            await saveUserPrefs({ notesCardDensity: ngStore.notesCardDensity });
            rerenderNotes();
        });
    });

    ngStore.clotheslineCleanup = bindClotheslineNaturalScroll(container.querySelector("#tl-clothesline-viewport"));
    bindScrapbook3DPhysics(container);

    container.querySelectorAll("[data-tl-year-pill]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ngStore.timelineYearFilter = btn.dataset.tlYearPill || "all";
            rerenderNotes();
        });
    });
    container.querySelectorAll("[data-tl-person-pill]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.tlPersonPill;
            ngStore.timelinePersonFilter = ngStore.timelinePersonFilter === id ? "all" : id;
            rerenderNotes();
        });
    });
    container.querySelector("#tl-sort-select")?.addEventListener("change", (e) => {
        ngStore.timelineSortOrder = e.target.value || "newest";
        rerenderNotes();
    });
    container.querySelector("#tl-cat-filter")?.addEventListener("change", (e) => {
        ngStore.timelineCatFilter = e.target.value;
        rerenderNotes();
    });

    container.querySelectorAll("[data-tl-open-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const ev = combinedTimeline.find((x) => x.id === btn.dataset.tlOpenId);
            if (ev) openMemoryStudioModal(ev, rerenderNotes);
        });
    });

    container.querySelector("#notes-search-inp")?.addEventListener("input", (e) => {
        const pos = e.target.selectionStart || e.target.value.length;
        ngStore.noteSearchTerm = e.target.value;
        rerenderNotes();
        const nextInp = container.querySelector("#notes-search-inp");
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll("[data-nb-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ngStore.noteNotebookFilter = btn.dataset.nbFilter;
            rerenderNotes();
        });
    });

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

    container.querySelectorAll("[data-open-note-id]").forEach((card) => {
        card.addEventListener("click", (e) => {
            if (e.target.closest("button, [data-note-cl-toggle]")) return;
            const n = allNotes.find((x) => x.id === card.dataset.openNoteId);
            if (n) openNoteStudioModal(n, rerenderNotes);
        });
    });

    container.querySelectorAll(".vault-edit-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const n = allNotes.find((x) => x.id === btn.dataset.noteId);
            if (n) openNoteEditorModal(n, { isVault: true });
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
            if (ngStore.revealedVaultIds.has(id)) ngStore.revealedVaultIds.delete(id);
            else ngStore.revealedVaultIds.add(id);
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
            ngStore.activeGoalsTab = "habits";
        } else if (deepLink.subtab === "goals" || deepLink.kind === "goal") {
            ngStore.activeGoalsTab = "goals";
            ngStore.goalCategoryFilter = "all";
            ngStore.showCompletedGoals = true;
        } else if (deepLink.itemId) {
            if ((state.goals || []).some((g) => g.id === deepLink.itemId)) {
                ngStore.activeGoalsTab = "goals";
                ngStore.goalCategoryFilter = "all";
                ngStore.showCompletedGoals = true;
            } else if ((state.habits || []).some((h) => h.id === deepLink.itemId)) {
                ngStore.activeGoalsTab = "habits";
            }
        }
        if (!rawTrackers[ngStore.activeGoalsTab]) {
            ngStore.showAllGoalsTabs = true;
        }
    }

    const goalsTrackers = ngStore.showAllGoalsTabs
        ? { ...rawTrackers, habits: true, goals: true }
        : rawTrackers;

    if (!goalsTrackers[ngStore.activeGoalsTab]) {
        ngStore.activeGoalsTab = goalsTrackers.habits ? "habits" : "goals";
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
                    ${goalsTrackers.habits ? `<button type="button" id="goals-add-habit-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ New Habit</button>` : ""}
                    ${goalsTrackers.goals ? `<button type="button" id="goals-add-goal-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">+ New Goal</button>` : ""}
                </div>
            </section>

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

            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${goalsTrackers.habits ? `
                        <button type="button" data-goals-tab="habits" class="subtab-btn inline-flex items-center gap-1.5 ${ngStore.activeGoalsTab === "habits" ? "active" : ""}">
                            ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                            <span>Habit Tracker (${habits.length})</span>
                        </button>
                    ` : ""}
                    ${goalsTrackers.goals ? `
                        <button type="button" data-goals-tab="goals" class="subtab-btn inline-flex items-center gap-1.5 ${ngStore.activeGoalsTab === "goals" ? "active" : ""}">
                            ${renderKawaiiIcon("goals", { size: "xs", animate: false })}
                            <span>Goals &amp; Milestones (${goals.length})</span>
                        </button>
                    ` : ""}
                </div>

                ${(rawTrackers.hiddenTabCount > 0 || ngStore.showAllGoalsTabs) ? `
                    <button type="button" id="goals-toggle-all-tabs-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                        ${ngStore.showAllGoalsTabs ? "Profile Trackers" : `All Tabs (+${rawTrackers.hiddenTabCount})`}
                    </button>
                ` : ""}
            </div>

            <div>
                ${ngStore.activeGoalsTab === "habits" ? renderHabitsTab(habits) : renderGoalsListTab(goals)}
            </div>
        </div>
    `;

    bindGoalsEvents(container, navigate, habits, goals);

    if (highlightId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(highlightId);
            const targetEl = ngStore.activeGoalsTab === "habits"
                ? container.querySelector(`[data-habit-card="${safeId}"]`)
                : container.querySelector(`[data-goal-card="${safeId}"]`);
            if (targetEl) highlightTargetElement(targetEl);
        });
    }
}

function bindGoalsEvents(container, navigate, habits, goals) {
    container.querySelector("#goals-add-habit-btn")?.addEventListener("click", () => openHabitModal(null));
    container.querySelector("#goals-add-goal-btn")?.addEventListener("click", () => openGoalModal(null));

    container.querySelector("#goals-toggle-all-tabs-btn")?.addEventListener("click", () => {
        ngStore.showAllGoalsTabs = !ngStore.showAllGoalsTabs;
        renderGoals(container, navigate);
    });

    container.querySelectorAll("[data-goals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ngStore.activeGoalsTab = btn.dataset.goalsTab;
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
            ngStore.goalCategoryFilter = btn.dataset.gcatFilter;
            renderGoals(container, navigate);
        });
    });
    container.querySelector("#goals-show-done-cb")?.addEventListener("change", (e) => {
        ngStore.showCompletedGoals = e.target.checked;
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
