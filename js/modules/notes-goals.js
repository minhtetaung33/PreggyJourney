// ============================================================================
// NestKnot — Notes, 3D/4D Family History Scrapbook, Journal, Vault & Goals
// Exports: renderNotes(container, navigate), renderGoals(container, navigate)
// Auto-Loads ./assets/timeline/*.png|jpg|jpeg|webp w/ Instant SVG Fallback
// 2-Col Memory & Note Studios • Auto-Compressed Photos • 3D/4D Card Physics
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
    COLOR_SWATCHES,
    BOARD_BACKDROPS,
    CARD_COVER_PRESETS,
    CARD_COVER_PATTERNS,
    normalizeBackdropId,
    getBoardBackdropMeta,
    resolveCardCoverVisual,
    safeHref
} from "./work/work.js";

import {
    getAllCelebrations,
    getCelebrationIcon,
    getAnniversarySubtypeMeta,
    openCelebrationStudioModal,
    openCelebrationEditorModal
} from "./celebrations.js";

// --- Local UI State: Notes & Family History Timeline ---
let activeNotesTab = "studio";    // 'studio' | 'journal' | 'vault'
let noteNotebookFilter = "all";
let noteSearchTerm = "";
let revealedVaultIds = new Set();

let timelinePersonFilter = "all";
let timelineCatFilter = "all";
let timelineYearFilter = "all";
let timelineSortOrder = "newest"; // 'newest' | 'oldest'
let notesCardDensity = "rich";    // 'rich' | 'compact'
let notesBackdrop = "cotton_candy";
let clotheslineScrollCleanup = null;

// --- Local UI State: Goals & Habits ---
let activeGoalsTab = "habits";    // 'habits' | 'goals'
let goalCategoryFilter = "all";
let showCompletedGoals = true;
let showAllGoalsTabs = false;

const TIMELINE_ART_BASE_PATH = "./assets/timeline";
const TIMELINE_ART_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];
const resolvedTimelineArtCache = new Map();

const NOTE_COLORS = [
    { id: "pink",     label: "Blush Pink", dot: "#ec4899", tapeCls: "nt-tape-pink"     },
    { id: "sky",      label: "Sky Blue",   dot: "#0ea5e9", tapeCls: "nt-tape-sky"      },
    { id: "yellow",   label: "Butter",     dot: "#eab308", tapeCls: "nt-tape-yellow"   },
    { id: "teal",     label: "Mint Teal",  dot: "#14b8a6", tapeCls: "nt-tape-teal"     },
    { id: "lavender", label: "Lavender",   dot: "#8b5cf6", tapeCls: "nt-tape-lavender" }
];

const TAPE_PATTERNS = [
    { id: "solid",   label: "Solid",   cls: "" },
    { id: "stripes", label: "Stripes", cls: "nt-tape-pat-stripes" },
    { id: "dots",    label: "Dots",    cls: "nt-tape-pat-dots" },
    { id: "sparkle", label: "Gloss",   cls: "nt-tape-pat-sparkle" }
];

const PAPER_STYLES = [
    { id: "clean", label: "Frosted",  cls: "" },
    { id: "cream", label: "Cream",    cls: "nt-paper-cream" },
    { id: "ruled", label: "Ruled",    cls: "nt-paper-ruled" },
    { id: "dots",  label: "Dot Grid", cls: "nt-paper-dots" }
];

const POLAROID_FRAME_STYLES = [
    { id: "classic",  label: "Classic White" },
    { id: "vintage",  label: "Vintage Cream" },
    { id: "pastel",   label: "Pastel Glass"  },
    { id: "luminous", label: "Luminous Glow" }
];

const CLOTHESPIN_COLORS = [
    { id: "wood",     label: "Wood",     cls: "tl-pin-wood",     dot: "#d4a373" },
    { id: "pink",     label: "Blush",    cls: "tl-pin-pink",     dot: "#f48fb1" },
    { id: "mint",     label: "Mint",     cls: "tl-pin-mint",     dot: "#6ee7b7" },
    { id: "lavender", label: "Lavender", cls: "tl-pin-lavender", dot: "#a78bfa" },
    { id: "yellow",   label: "Honey",    cls: "tl-pin-yellow",   dot: "#f5c249" },
    { id: "sky",      label: "Sky",      cls: "tl-pin-sky",      dot: "#60a5fa" }
];

const POLAROID_ART_GALLERY = [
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

const DEFAULT_NOTES_LABELS = [
    { id: "nt_lbl_fav",      label: "FAVORITE",  color: "#ec4899" },
    { id: "nt_lbl_family",   label: "FAMILY",    color: "#8b5cf6" },
    { id: "nt_lbl_trip",     label: "TRIP",      color: "#0ea5e9" },
    { id: "nt_lbl_routine",  label: "ROUTINE",   color: "#10b981" },
    { id: "nt_lbl_idea",     label: "IDEA",      color: "#f59e0b" },
    { id: "nt_lbl_memories", label: "KEEPSAKE",  color: "#f43f5e" }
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

function computeYearsSince(iso) {
    if (!iso || iso.length < 10) return 0;
    const dt = new Date(`${iso.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return 0;
    const now = new Date();
    let yrs = now.getFullYear() - dt.getFullYear();
    const hadAnniv = (now.getMonth() > dt.getMonth()) || (now.getMonth() === dt.getMonth() && now.getDate() >= dt.getDate());
    if (!hadAnniv) yrs -= 1;
    return Math.max(0, yrs);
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

function getNotesLabelsCatalog() {
    const raw = state.userPrefs?.notesLabelsCatalog;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw
            .filter((lb) => lb && lb.id && lb.label)
            .map((lb) => ({ id: String(lb.id), label: String(lb.label), color: String(lb.color || "#8b5cf6") }));
    }
    return DEFAULT_NOTES_LABELS.map((lb) => ({ ...lb }));
}

async function saveNotesLabelsCatalog(nextLabels) {
    const clean = (Array.isArray(nextLabels) ? nextLabels : [])
        .filter((lb) => lb && lb.id && String(lb.label || "").trim())
        .map((lb) => ({
            id: String(lb.id),
            label: String(lb.label).trim(),
            color: String(lb.color || "#8b5cf6")
        }));
    await saveUserPrefs({ notesLabelsCatalog: clean });
}

function normalizeItemLinks(raw) {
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

/**
 * Compresses an uploaded image file from iPhone / PC into a compact JPEG Data URL
 * (~25–55 KB) so Polaroids and Notes load instantaneously and work offline.
 */
function compressImageFileToDataUrl(file, maxDim = 540, quality = 0.78) {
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

// ============================================================================
// CUSTOM ./assets/timeline/ 3D DIORAMA LOADER + 9 BUILT-IN SVG FALLBACKS
// ============================================================================

function normalizeTimelineArtKey(artKind = "cozy") {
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
                    <line x1="60" y1="86" x2="122" y2="86" stroke="#92400e" stroke-width="1.5" opacity="0.55"/>
                    <line x1="62" y1="98" x2="120" y2="98" stroke="#92400e" stroke-width="1.5" opacity="0.55"/>
                    <circle cx="76" cy="68" r="9" fill="#ef4444"/><circle cx="94" cy="66" r="10" fill="#fde047"/><circle cx="110" cy="70" r="8" fill="#fb923c"/>
                    <path d="M110 124 Q124 108 138 124 Z" fill="#fb7185" stroke="#16a34a" stroke-width="3.5" stroke-linejoin="round"/>
                    <circle cx="120" cy="120" r="1.4" fill="#1e293b"/><circle cx="127" cy="120" r="1.4" fill="#1e293b"/>
                </svg>
            `;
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

function renderPolaroidKawaiiArt(artKind = "cozy") {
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

function bindTimelineArtImages(rootEl) {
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
// STORAGE, VISUAL DESIGN, CHECKLIST & STREAK HELPERS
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

function resolvePolaroidFrameProps(ev) {
    const styleId = String(ev?.frameStyle || "classic");
    const coverVisual = resolveCardCoverVisual({
        coverColor: ev?.coverColor || (styleId === "luminous" ? "sakura_sunset" : "cotton_candy"),
        coverPattern: ev?.coverPattern || "none",
        coverMode: "full"
    });
    const patCls = coverVisual?.patternCls || "";

    if (styleId === "vintage") {
        return { cls: `tl-frame-vintage ${patCls}`, style: "" };
    }
    if (styleId === "pastel" && coverVisual) {
        return {
            cls: `tl-frame-pastel ${patCls}`,
            style: `--pol-frame-tint:${coverVisual.tintLight}; --pol-frame-tint-dark:${coverVisual.tintDark}; --pol-frame-border:${coverVisual.border};`
        };
    }
    if (styleId === "luminous" && coverVisual) {
        return {
            cls: `tl-frame-luminous ${patCls}`,
            style: `--pol-frame-bg:${coverVisual.css};`
        };
    }
    return { cls: patCls, style: "" };
}

function resolveWashiTapeProps(note, fallbackIdx = 0) {
    const rawColor = String(note?.color || "").trim();
    const std = NOTE_COLORS.find((c) => c.id === rawColor);
    const patObj = TAPE_PATTERNS.find((p) => p.id === (note?.tapePattern || "solid")) || TAPE_PATTERNS[0];
    const paperObj = PAPER_STYLES.find((p) => p.id === (note?.paperStyle || "clean")) || PAPER_STYLES[0];

    if (std) {
        return {
            cardCls: `${std.tapeCls} ${paperObj.cls}`,
            cardStyle: "",
            tapePatCls: patObj.cls,
            accentHex: std.dot
        };
    }
    if (/^#[0-9a-f]{6}$/i.test(rawColor)) {
        return {
            cardCls: paperObj.cls,
            cardStyle: `--tape-bg:${rawColor}b8; --tape-dot:${rawColor};`,
            tapePatCls: patObj.cls,
            accentHex: rawColor
        };
    }
    const def = NOTE_COLORS[fallbackIdx % NOTE_COLORS.length];
    return {
        cardCls: `${def.tapeCls} ${paperObj.cls}`,
        cardStyle: "",
        tapePatCls: patObj.cls,
        accentHex: def.dot
    };
}

// ============================================================================
// FAMILY HISTORY TIMELINE BUILDER (REAL ORIGIN YEARS: BIRTHS • WEDDINGS • ETC.)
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

function buildFamilyHistoryTimelineEvents() {
    const events = [];
    const savedMemoryKeys = new Set();
    const allCels = getAllCelebrations({ respectProfileFilter: false });
    const celByProfileBirthday = new Map();

    allCels.forEach((c) => {
        if (c.type === "birthday" && c.linkedProfileId) {
            celByProfileBirthday.set(c.linkedProfileId, c);
        }
    });

    // 1. Manual Life Timeline Memories
    (state.timeline || []).forEach((ev) => {
        const dt = String(ev.date || getTodayISO()).slice(0, 10);
        if (ev.celebrationKey && dt) {
            savedMemoryKeys.add(`${ev.celebrationKey}_${dt}`);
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
            links: normalizeItemLinks(ev),
            reflections: Array.isArray(ev.reflections) ? ev.reflections : [],
            raw: ev
        });
    });

    // 2. Real Family Birth Origins (e.g., 1956 • Dad Born)
    (state.profiles || []).forEach((p) => {
        if (!p.dob || String(p.dob).length < 10) return;
        const dobISO = String(p.dob).slice(0, 10);
        const birthYear = dobISO.slice(0, 4);
        const ageYrs = computeYearsSince(dobISO);
        const isPet = p.relationship === "pet" || (p.lifeStages || []).includes("pet");
        const linkedBdayCel = celByProfileBirthday.get(p.id) || null;

        events.push({
            id: `auto_dob_${p.id}`,
            source: "family_birth",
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
            links: [],
            raw: p
        });
    });

    // 3. Real Celebration & Anniversary Origins (e.g., Jan 2024 • Min & Aki Married)
    allCels.forEach((cel) => {
        if (cel.source === "profile_birthday" || (cel.type === "birthday" && cel.linkedProfileId)) return;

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
                links: [],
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
            links: [],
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
                links: [],
                raw: g
            });
        }
    });

    // 5. Trips from Extras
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
                links: [],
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
// VIEW 1: NOTES, FAMILY HISTORY SCRAPBOOK, JOURNAL & VAULT (3 CLEAN TABS)
// ============================================================================

export function renderNotes(container, navigate) {
    if (!container) return;

    if (typeof clotheslineScrollCleanup === "function") {
        clotheslineScrollCleanup();
        clotheslineScrollCleanup = null;
    }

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
    const combinedTimeline = buildFamilyHistoryTimelineEvents();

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
            } else if (["studio", "journal", "vault"].includes(deepLink.subtab)) {
                activeNotesTab = deepLink.subtab;
            }
        } else if (["studio", "journal", "vault"].includes(deepLink.subtab)) {
            activeNotesTab = deepLink.subtab;
        }
    }

    if (!["studio", "journal", "vault"].includes(activeNotesTab)) {
        activeNotesTab = "studio";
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

            <!-- 3 CLEAN SUBTABS -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    <button type="button" data-notes-tab="studio" class="subtab-btn inline-flex items-center gap-1.5 ${activeNotesTab === "studio" ? "active font-bold" : ""}">
                        <span>✨</span>
                        <span>Scrapbook Studio (${combinedTimeline.length + regularNotes.length})</span>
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
// SUBTAB 1: SCRAPBOOK STUDIO (ENDLESS CLOTHESLINE TIMELINE + WASHI-TAPE NOTES)
// ============================================================================

function renderScrapbookStudioTab(allEvents, regularNotes, backdrop, highlightId = "") {
    const isRich = notesCardDensity !== "compact";
    const allProfiles = state.profiles || [];
    const labelCatalog = getNotesLabelsCatalog();

    const effectivePerson = state.activeProfileId !== "all" && timelinePersonFilter === "all"
        ? state.activeProfileId
        : timelinePersonFilter;

    const personAndCatEvents = allEvents.filter((ev) => {
        if (highlightId && ev.id === highlightId) return true;
        if (effectivePerson !== "all" && ev.profileId !== effectivePerson && ev.profileId !== "all") return false;
        if (timelineCatFilter !== "all" && ev.category !== timelineCatFilter) return false;
        return true;
    });

    const years = Array.from(new Set(
        personAndCatEvents.map((e) => String(e.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y))
    )).sort((a, b) => timelineSortOrder === "oldest" ? a.localeCompare(b) : b.localeCompare(a));

    if (timelineYearFilter !== "all" && !years.includes(timelineYearFilter)) {
        timelineYearFilter = "all";
    }

    const filteredEvents = personAndCatEvents
        .filter((ev) => {
            if (highlightId && ev.id === highlightId) return true;
            if (timelineYearFilter !== "all" && !String(ev.date || "").startsWith(timelineYearFilter)) return false;
            return true;
        })
        .sort((a, b) => timelineSortOrder === "oldest"
            ? (a.date || "").localeCompare(b.date || "")
            : (b.date || "").localeCompare(a.date || "")
        );

    const countByYear = {};
    filteredEvents.forEach((ev) => {
        const yr = String(ev.date || "").slice(0, 4);
        if (/^\d{4}$/.test(yr)) countByYear[yr] = (countByYear[yr] || 0) + 1;
    });

    const q = noteSearchTerm.trim().toLowerCase();
    const filteredNotes = regularNotes.filter((n) => {
        if (noteNotebookFilter !== "all" && (n.notebook || "General") !== noteNotebookFilter) return false;
        if (q) {
            const clText = getNoteChecklistItems(n).map((c) => c.title).join(" ");
            if (!`${n.title || ""} ${n.content || ""} ${n.notebook || ""} ${clText}`.toLowerCase().includes(q)) return false;
        }
        return true;
    });

    const tilts = ["-3deg", "1.6deg", "-0.8deg", "-2.4deg", "2.6deg", "-1.6deg"];
    const sags = ["3px", "7px", "4px", "8px", "5px", "3px"];
    const tapeRots = ["-2deg", "1.8deg", "-1.2deg", "2.2deg"];

    let lastShownYear = "";
    const showYearMarkers = timelineYearFilter === "all" && Object.keys(countByYear).length > 1;
    const trackItemsHtml = filteredEvents.map((ev, idx) => {
        const yr = String(ev.date || "").slice(0, 4);
        let markerHtml = "";
        if (showYearMarkers && /^\d{4}$/.test(yr) && yr !== lastShownYear) {
            lastShownYear = yr;
            const cnt = countByYear[yr] || 1;
            markerHtml = `
                <div class="tl-year-marker" data-year-anchor="${yr}">
                    <div class="tl-year-tag">
                        <span class="tl-year-tag-num">${yr}</span>
                        <span class="tl-year-tag-sub">${cnt} ${cnt === 1 ? "moment" : "moments"}</span>
                    </div>
                </div>
            `;
        }

        const pinCls = resolvePolaroidPinClass(ev, idx);
        const frameProps = resolvePolaroidFrameProps(ev);
        const tilt = tilts[idx % tilts.length];
        const sag = sags[idx % sags.length];
        const breezeDur = `${(4.6 + (idx % 4) * 0.65).toFixed(1)}s`;
        const breezeDelay = `${(-(idx * 0.7)).toFixed(1)}s`;
        const breezeDeg = idx % 2 === 0 ? "0.85deg" : "-0.85deg";
        const shortDt = formatPolaroidShortDate(ev.date);
        const artKind = resolvePolaroidArtKind(ev);
        const person = getProfileById(ev.profileId);
        const isCel = ev.source === "celebration" || ev.source === "family_birth";
        const itemLabels = (ev.labels || []).map((id) => labelCatalog.find((x) => x.id === id)).filter(Boolean);

        return `
            ${markerHtml}
            <div
                data-tl-card="${escapeHtml(ev.id)}"
                class="tl-polaroid-item ${!isRich ? "is-compact" : ""}"
                style="--rope-sag: ${sag}; --breeze-dur: ${breezeDur}; --breeze-delay: ${breezeDelay}; --breeze-deg: ${breezeDeg};"
            >
                <span class="tl-clothespin ${pinCls}" style="--pin-tilt: ${idx % 2 === 0 ? "-3deg" : "3deg"};" aria-hidden="true"></span>
                <button
                    type="button"
                    data-tl-open-id="${escapeHtml(ev.id)}"
                    class="tl-polaroid-card ${frameProps.cls} ${isCel ? "is-celebration-pol" : ""}"
                    style="--pol-tilt: ${tilt}; ${frameProps.style}"
                    title="${escapeHtml(ev.title)} — ${escapeHtml(formatDateShort(ev.date))}"
                >
                    <div class="tl-polaroid-frame">
                        ${ev.imageUrl
                            ? `<img src="${escapeHtml(ev.imageUrl)}" alt="" loading="lazy" draggable="false">`
                            : renderPolaroidKawaiiArt(artKind)}
                        <span class="tl-polaroid-badge">${escapeHtml(yr || "Now")}</span>
                    </div>

                    <div class="mt-2 space-y-1 px-0.5">
                        <p class="text-[11.5px] font-extrabold leading-snug truncate">
                            ${escapeHtml(shortDt)} • ${escapeHtml(ev.title)}
                        </p>
                        ${isRich ? `
                            ${itemLabels.length > 0 ? `
                                <div class="flex flex-wrap gap-1 pt-0.5">
                                    ${itemLabels.slice(0, 2).map((lb) => `<span class="wk-label-pill !text-[8px] !px-1.5 !py-0.2" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                </div>
                            ` : ""}
                            <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold muted-text">
                                <span class="truncate">${escapeHtml(ev.badgeLabel || getTimelineCategoryMeta(ev.category).label)}</span>
                                ${person ? renderAnimatedAvatar(person.avatar, { size: "xs", photoUrl: person.photoUrl || "", name: person.name, interactive: false, className: "!w-4 !h-4 flex-shrink-0" }) : ""}
                            </div>
                        ` : ""}
                    </div>
                </button>
            </div>
        `;
    }).join("");

    return `
        <div class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-6">

            <!-- STUDIO TOP BAR: YEARS • CATEGORY • CHIBI FILTER • SORT • DENSITY • BACKDROP -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <div class="inline-flex items-center gap-1 p-1 rounded-full surface-card !rounded-full max-w-full overflow-x-auto">
                        <button type="button" data-tl-year-pill="all" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer flex-shrink-0 ${timelineYearFilter === "all" ? "btn-primary" : "muted-text hover:text-current"}">All</button>
                        ${years.map((yr) => `
                            <button type="button" data-tl-year-pill="${yr}" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer flex-shrink-0 ${timelineYearFilter === yr ? "btn-primary" : "muted-text hover:text-current"}">${yr}</button>
                        `).join("")}
                    </div>

                    <select id="tl-cat-filter" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                        <option value="all" ${timelineCatFilter === "all" ? "selected" : ""}>✨ All Moments</option>
                        <option value="anniversary" ${timelineCatFilter === "anniversary" ? "selected" : ""}>💍 Anniversaries</option>
                        <option value="birthday" ${timelineCatFilter === "birthday" ? "selected" : ""}>🎂 Family Births</option>
                        ${TIMELINE_CATEGORIES.filter((c) => !["anniversary", "birthday"].includes(c.id)).map((c) => `
                            <option value="${c.id}" ${timelineCatFilter === c.id ? "selected" : ""}>${c.icon || "✨"} ${escapeHtml(c.label)}</option>
                        `).join("")}
                    </select>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    ${allProfiles.length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1" title="Filter family timeline by person">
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

                    <select id="tl-sort-select" class="app-input px-3 py-1.5 rounded-full text-[11px] font-bold" title="Newest first shows recent moments on the left; Oldest first reads your family history chronologically">
                        <option value="newest" ${timelineSortOrder === "newest" ? "selected" : ""}>⇅ Newest first</option>
                        <option value="oldest" ${timelineSortOrder === "oldest" ? "selected" : ""}>⇅ Oldest first (Story)</option>
                    </select>

                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-nt-density="rich" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                        <button type="button" data-nt-density="compact" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                    </div>

                    <button type="button" id="notes-backdrop-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Scrapbook Backdrop Theme (14 Themes)">🎨</button>
                </div>
            </div>

            <!-- TOP STAGE: ENDLESS TWINE CLOTHESLINE FAMILY TIMELINE -->
            <section class="tl-clothesline-stage">
                ${filteredEvents.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center space-y-2.5 mx-1">
                        <div class="text-4xl">📸</div>
                        <h3 class="font-display font-extrabold text-base">Hang your first Family Timeline Polaroid!</h3>
                        <p class="text-xs muted-text max-w-md mx-auto">Add family birth dates in People, wedding/dating/home/pet anniversaries in Celebrations, or pin any favorite life memory right here.</p>
                        <div class="flex flex-wrap justify-center gap-2 pt-1">
                            <button type="button" id="tl-empty-add-mem" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Pin a Memory</button>
                            <button type="button" id="tl-empty-add-cel" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold">💍 Add Anniversary</button>
                        </div>
                    </div>
                ` : `
                    <div id="tl-clothesline-viewport" class="tl-clothesline-viewport" title="Swipe, drag, or scroll horizontally through your family timeline">
                        <div class="tl-clothesline-track">
                            ${trackItemsHtml}
                        </div>
                    </div>
                `}
            </section>

            <!-- BOTTOM STAGE: STICKY-NOTE WASHI-TAPE QUICK NOTES & REMINDERS -->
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
                            const washi = resolveWashiTapeProps(n, idx);
                            const checklist = getNoteChecklistItems(n);
                            const isPriv = n._storage === "private" || n.isPrivate;
                            const tapeRot = tapeRots[idx % tapeRots.length];
                            const canEdit = canEditOrDeleteNote(n);
                            const noteLabels = (n.labels || []).map((id) => labelCatalog.find((x) => x.id === id)).filter(Boolean);

                            return `
                                <article
                                    data-note-card="${escapeHtml(n.id)}"
                                    data-open-note-id="${escapeHtml(n.id)}"
                                    class="nt-washi-card ${washi.cardCls} ${!isRich ? "is-compact" : ""}"
                                    style="${washi.cardStyle}"
                                    title="Click to open Note Studio"
                                >
                                    <span class="nt-washi-tape ${washi.tapePatCls}" style="--tape-rot: ${tapeRot};" aria-hidden="true"></span>

                                    <div class="space-y-2">
                                        <div class="flex items-start justify-between gap-1.5">
                                            <h3 class="font-display font-extrabold text-sm leading-snug break-words flex-1">
                                                ${n.pinned ? "📌 " : ""}${escapeHtml(n.title || "Quick Note")}
                                            </h3>
                                            ${isPriv ? `<span class="text-[10px] muted-text flex-shrink-0" title="Private">🔒</span>` : ""}
                                        </div>

                                        ${noteLabels.length > 0 && isRich ? `
                                            <div class="flex flex-wrap gap-1">
                                                ${noteLabels.slice(0, 3).map((lb) => `<span class="wk-label-pill !text-[8.5px] !px-1.5 !py-0.2" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                            </div>
                                        ` : ""}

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
// SUBTAB 2: PERSONAL JOURNAL & DAILY GRATITUDE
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
// SUBTAB 3: DIGITAL DOCUMENT STORAGE & IMPORTANT INFO VAULT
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
                                            <button type="button" class="vault-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(v.id)}" title="Edit vault record">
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
// SHARED LABELS DRAWER RENDERER (USED BY BOTH MEMORY & NOTE STUDIOS)
// ============================================================================

function renderStudioLabelsDrawer({ allLabels, activeIds, editingLabelId, editingLabelColor, newLabelColor }) {
    const safeEditHex = /^#[0-9a-f]{6}$/i.test(editingLabelColor) ? editingLabelColor : "#6366f1";
    const safeNewHex = /^#[0-9a-f]{6}$/i.test(newLabelColor) ? newLabelColor : "#ec4899";

    return `
        <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
            <div class="flex items-center justify-between">
                <span class="text-xs font-extrabold">🏷️ Labels (20 Colors + Custom Wheel)</span>
                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
            </div>
            <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-0.5">
                ${allLabels.map((lb) => {
                    const on = activeIds.includes(lb.id);
                    if (editingLabelId === lb.id) {
                        return `
                            <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-teal-400/50 space-y-2">
                                <div class="flex gap-1.5">
                                    <input id="st-edit-lbl-name" value="${escapeHtml(lb.label)}" class="app-input flex-1 px-2.5 py-1 rounded-lg text-xs font-bold">
                                    <button type="button" id="st-edit-lbl-save" class="btn-primary px-3 py-1 rounded-lg text-[11px] font-bold">Save</button>
                                    <button type="button" id="st-edit-lbl-cancel" class="btn-secondary px-2 py-1 rounded-lg text-[11px]">✕</button>
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-st-edit-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${editingLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                    <label class="wk-color-wheel-wrap"><input type="color" id="st-edit-lbl-wheel" value="${escapeHtml(safeEditHex)}"><span>Custom</span></label>
                                </div>
                            </div>
                        `;
                    }
                    return `
                        <div class="flex items-center gap-1.5">
                            <button type="button" data-st-toggle-label="${escapeHtml(lb.id)}" class="flex-1 text-left px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center justify-between cursor-pointer ${on ? "ring-2 ring-white/90" : "opacity-80 hover:opacity-100"}" style="background:${escapeHtml(lb.color)};">
                                <span>${escapeHtml(lb.label)}</span>
                                <span>${on ? "✓" : ""}</span>
                            </button>
                            <button type="button" class="st-start-edit-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}" title="Edit label">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                            <button type="button" class="st-delete-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}" title="Delete label">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                        </div>
                    `;
                }).join("")}
            </div>
            <div class="pt-2 border-t app-border space-y-2">
                <div class="flex gap-1.5">
                    <input id="st-new-label-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Create new label...">
                    <button type="button" id="st-create-label-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold">+ Create</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-st-new-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${newLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                    <label class="wk-color-wheel-wrap"><input type="color" id="st-new-lbl-wheel" value="${escapeHtml(safeNewHex)}"><span>Custom</span></label>
                </div>
            </div>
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
        frameStyle: evObj.frameStyle || "classic",
        coverColor: evObj.coverColor || "",
        coverPattern: evObj.coverPattern || "none",
        artKind: resolvePolaroidArtKind(evObj),
        labels: Array.isArray(evObj.labels) ? [...evObj.labels] : [],
        links: normalizeItemLinks(evObj),
        reflections: Array.isArray(evObj.reflections) ? evObj.reflections.map((r) => ({ ...r })) : []
    };

    let openPanel = ""; // "" | "design" | "photo" | "details" | "labels" | "link"
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";
    let newLabelColor = "#ec4899";

    const persistMem = async () => {
        if (!isEditable || !state.householdId) return;
        await updateDoc(householdDocRef(state.householdId, "timeline", liveMem.id), {
            title: liveMem.title,
            date: liveMem.date,
            category: liveMem.category,
            profileId: liveMem.profileId,
            imageUrl: liveMem.imageUrl || "",
            artKind: liveMem.artKind || "",
            description: liveMem.description || "",
            pinColor: liveMem.pinColor || "wood",
            frameStyle: liveMem.frameStyle || "classic",
            coverColor: liveMem.coverColor || "",
            coverPattern: liveMem.coverPattern || "none",
            labels: liveMem.labels || [],
            links: liveMem.links || [],
            reflections: liveMem.reflections,
            updatedAt: serverTimestamp()
        });
        if (typeof onSaved === "function") onSaved();
    };

    const renderStudio = (bodyEl) => {
        const allLabels = getNotesLabelsCatalog();
        const activeLabels = liveMem.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const frameProps = resolvePolaroidFrameProps(liveMem);
        const person = getProfileById(liveMem.profileId);
        const customHex = /^#[0-9a-f]{6}$/i.test(liveMem.coverColor) ? liveMem.coverColor : "#ec4899";
        const rerender = () => renderStudio(bodyEl);

        bodyEl.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <!-- Left Column (7 cols): Live Polaroid Preview + Inline Studio Drawers -->
                <div class="lg:col-span-7 space-y-4">
                    <div class="rounded-2xl p-3 border app-border ${frameProps.cls}" style="${frameProps.style}">
                        <div class="tl-polaroid-frame !aspect-[16/9]">
                            ${liveMem.imageUrl
                                ? `<img src="${escapeHtml(liveMem.imageUrl)}" alt="" class="w-full h-full object-cover">`
                                : renderPolaroidKawaiiArt(liveMem.artKind)}
                            <span class="tl-polaroid-badge">${escapeHtml(String(liveMem.date || "").slice(0, 4) || "Now")}</span>
                        </div>
                        <div class="pt-3 flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/10 dark:bg-white/15">${escapeHtml(liveMem.badgeLabel || getTimelineCategoryMeta(liveMem.category).label)}</span>
                                <span class="text-xs font-bold opacity-85">📅 ${escapeHtml(formatDateShort(liveMem.date))}</span>
                            </div>
                            ${person ? renderMiniPerson(person) : ""}
                        </div>
                    </div>

                    ${isEditable ? `
                        <div class="flex items-center gap-2">
                            <input id="ms-title-inp" value="${escapeHtml(liveMem.title || "")}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none" placeholder="Memory title...">
                            <button type="button" id="ms-del-btn" class="btn-danger px-2.5 py-1.5 rounded-full text-[11px] font-bold flex-shrink-0" title="Delete memory">🗑</button>
                        </div>

                        <!-- Studio Quick-Action Strip -->
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-ms-panel="design" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "design" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🎨 Frame &amp; Pin</button>
                            <button type="button" data-ms-panel="photo" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "photo" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🖼️ Photo / Art</button>
                            <button type="button" data-ms-panel="details" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "details" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📋 Story &amp; Date</button>
                            <button type="button" data-ms-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-ms-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 URL Link</button>
                        </div>

                        ${activeLabels.length > 0 ? `
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${activeLabels.map((lb) => `<button type="button" data-ms-panel="labels" class="wk-label-pill !text-[10px] !py-0.5 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                            </div>
                        ` : ""}

                        <!-- DRAWER: FRAME STYLE, COVER GRADIENT/WHEEL, PATTERNS & CLOTHESPIN -->
                        ${openPanel === "design" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🎨 Polaroid Frame &amp; Clothespin Studio</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>

                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Polaroid Frame Style</p>
                                    <div class="flex flex-wrap gap-1.5">
                                        ${POLAROID_FRAME_STYLES.map((fs) => `
                                            <button type="button" data-ms-frame="${fs.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveMem.frameStyle === fs.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(fs.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>

                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Clothespin Color</p>
                                    <div class="flex flex-wrap items-center gap-2">
                                        ${CLOTHESPIN_COLORS.map((p) => `
                                            <button type="button" data-ms-pin="${p.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${liveMem.pinColor === p.id ? "btn-primary" : "btn-secondary"}">
                                                <span class="w-3 h-3 rounded-full border border-white/60" style="background:${p.dot};"></span>
                                                <span>${p.label}</span>
                                            </button>
                                        `).join("")}
                                    </div>
                                </div>

                                ${(liveMem.frameStyle === "pastel" || liveMem.frameStyle === "luminous") ? `
                                    <div class="space-y-1.5 pt-2 border-t app-border">
                                        <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">16 Luminous Gradients &amp; Custom Color Wheel</p>
                                        <div class="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                                            ${CARD_COVER_PRESETS.map((cp) => `
                                                <button type="button" data-ms-cover="${cp.id}" title="${escapeHtml(cp.label)}" class="h-7 rounded-xl border-2 cursor-pointer ${liveMem.coverColor === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}" style="background:${cp.css};"></button>
                                            `).join("")}
                                        </div>
                                        <div class="flex flex-wrap items-center gap-1.5 pt-1">
                                            ${COLOR_SWATCHES.map((hex) => `
                                                <button type="button" data-ms-cover="${hex}" class="w-4 h-4 rounded-full border cursor-pointer ${liveMem.coverColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>
                                            `).join("")}
                                            <label class="wk-color-wheel-wrap"><input type="color" id="ms-custom-cover" value="${escapeHtml(customHex)}"><span>Custom</span></label>
                                        </div>
                                    </div>
                                ` : ""}

                                <div class="space-y-1 pt-2 border-t app-border">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">8 Frame Pattern Overlays</p>
                                    <div class="flex flex-wrap gap-1">
                                        ${CARD_COVER_PATTERNS.map((pat) => `
                                            <button type="button" data-ms-pattern="${pat.id}" class="px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${liveMem.coverPattern === pat.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(pat.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: PHOTO UPLOAD, URL OR 9-SCENE 3D DIORAMA ART GALLERY -->
                        ${openPanel === "photo" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🖼️ Polaroid Photo or 3D Diorama Scene</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>

                                <div class="flex flex-wrap items-center gap-2">
                                    <label class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                                        <span>📷 Choose Photo (Phone / PC)</span>
                                        <input type="file" id="ms-photo-upload" accept="image/*" class="hidden">
                                    </label>
                                    ${liveMem.imageUrl ? `<button type="button" id="ms-clear-photo" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Use Diorama Scene</button>` : ""}
                                </div>

                                <form id="ms-photo-url-form" class="flex gap-1.5">
                                    <input name="imageUrl" type="text" value="${escapeHtml(liveMem.imageUrl.startsWith("data:") ? "" : liveMem.imageUrl)}" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Or paste image URL (https://...) or ./assets/timeline/...">
                                    <button type="submit" class="btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-bold">Apply</button>
                                </form>

                                <div class="space-y-1.5 pt-1 border-t app-border">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">9 Storybook 3D Diorama Scenes (1-Click)</p>
                                    <div class="grid grid-cols-3 gap-1.5">
                                        ${POLAROID_ART_GALLERY.map((art) => {
                                            const on = !liveMem.imageUrl && liveMem.artKind === art.id;
                                            return `
                                                <button type="button" data-ms-art="${art.id}" class="p-1.5 rounded-xl border text-left transition-all cursor-pointer ${on ? "ring-2 ring-teal-400 border-transparent bg-teal-500/10" : "subtle-card hover:brightness-105"}">
                                                    <div class="h-14 rounded-lg overflow-hidden mb-1">${renderPolaroidKawaiiArt(art.id)}</div>
                                                    <span class="text-[10px] font-bold block truncate">${art.icon} ${escapeHtml(art.label)}</span>
                                                </button>
                                            `;
                                        }).join("")}
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: STORY, CATEGORY, DATE & PERSON -->
                        ${openPanel === "details" ? `
                            <form id="ms-edit-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Edit Story, Date &amp; Person</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-2 gap-2">
                                    <select name="category" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                        ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}" ${liveMem.category === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("")}
                                    </select>
                                    <input type="date" name="date" required value="${escapeHtml(liveMem.date || getTodayISO())}" class="app-input px-2.5 py-1.5 rounded-xl text-xs">
                                </div>
                                <select name="profileId" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                    ${renderProfileSelectOptions(liveMem.profileId || "all", true)}
                                </select>
                                <textarea name="description" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Tell the story behind this memory...">${escapeHtml(liveMem.description || "")}</textarea>
                                <div class="flex justify-end gap-2">
                                    <button type="button" data-st-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Story</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- DRAWER: LABELS -->
                        ${openPanel === "labels" ? renderStudioLabelsDrawer({ allLabels, activeIds: liveMem.labels, editingLabelId, editingLabelColor, newLabelColor }) : ""}

                        <!-- DRAWER: ATTACH LINK -->
                        ${openPanel === "link" ? `
                            <form id="ms-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach Link (Google Photos Album, Video, Map)</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        ${liveMem.description ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-1">
                                <div class="flex items-center justify-between">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">📖 Memory Story</span>
                                    <button type="button" data-ms-panel="details" class="text-[10.5px] font-bold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Edit</button>
                                </div>
                                <p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(liveMem.description)}</p>
                            </div>
                        ` : ""}

                        ${liveMem.links.length > 0 ? `
                            <div class="space-y-1.5">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🔗 Links (${liveMem.links.length})</p>
                                ${liveMem.links.map((lk) => `
                                    <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                        <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                        <button type="button" class="ms-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>
                                    </div>
                                `).join("")}
                            </div>
                        ` : ""}
                    ` : `
                        <div class="subtle-card p-4 rounded-2xl space-y-2.5">
                            <h3 class="font-display font-extrabold text-lg">${escapeHtml(liveMem.title)}</h3>
                            ${liveMem.description ? `<p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(liveMem.description)}</p>` : ""}
                            ${liveMem.source === "family_birth" && liveMem.celebration ? `
                                <div class="pt-1">
                                    <button type="button" id="ms-open-bday-studio" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">✨ Open Birthday Studio →</button>
                                </div>
                            ` : `<p class="text-[11px] muted-text pt-1">Auto-synced to your Family History Timeline.</p>`}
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

                    <div class="space-y-2.5 max-h-[360px] overflow-y-auto custom-scroll pr-1">
                        ${liveMem.reflections.length === 0 ? `
                            <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">
                                ${isEditable ? "Share a short note or funny memory from this moment!" : "Pin a manual Memory Polaroid to collect family reflections."}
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

        bindTimelineArtImages(bodyEl);

        bodyEl.querySelectorAll("[data-ms-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.msPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        bodyEl.querySelector("#ms-open-bday-studio")?.addEventListener("click", () => {
            closeModal();
            setTimeout(() => openCelebrationStudioModal(liveMem.celebration, { onSaved }), 220);
        });

        const titleInp = bodyEl.querySelector("#ms-title-inp");
        const saveTitle = async () => {
            const nextT = String(titleInp?.value || "").trim();
            if (!nextT || nextT === liveMem.title) return;
            liveMem.title = nextT;
            await persistMem();
            showToast("Title updated!", "success");
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelectorAll("[data-ms-frame]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.frameStyle = btn.dataset.msFrame || "classic";
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-ms-pin]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.pinColor = btn.dataset.msPin || "wood";
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-ms-cover]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.coverColor = btn.dataset.msCover || "";
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelector("#ms-custom-cover")?.addEventListener("change", async (e) => {
            liveMem.coverColor = String(e.target.value || "").trim();
            await persistMem();
            rerender();
        });
        bodyEl.querySelectorAll("[data-ms-pattern]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.coverPattern = btn.dataset.msPattern || "none";
                await persistMem();
                rerender();
            });
        });

        bodyEl.querySelector("#ms-photo-upload")?.addEventListener("change", async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                const compressed = await compressImageFileToDataUrl(file);
                liveMem.imageUrl = compressed;
                await persistMem();
                showToast("Photo added to Polaroid! 📷", "success");
                rerender();
            } catch (err) {
                showToast(err.message || "Could not load photo.", "error");
            }
        });
        bodyEl.querySelector("#ms-clear-photo")?.addEventListener("click", async () => {
            liveMem.imageUrl = "";
            await persistMem();
            rerender();
        });
        bodyEl.querySelector("#ms-photo-url-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const url = String(new FormData(e.target).get("imageUrl") || "").trim();
            liveMem.imageUrl = url;
            await persistMem();
            showToast(url ? "Photo applied!" : "Cleared photo.", "success");
            rerender();
        });
        bodyEl.querySelectorAll("[data-ms-art]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.imageUrl = "";
                liveMem.artKind = btn.dataset.msArt || "cozy";
                await persistMem();
                rerender();
            });
        });

        bodyEl.querySelector("#ms-edit-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveMem.category = String(fd.get("category") || "memory");
            liveMem.date = String(fd.get("date") || liveMem.date);
            liveMem.profileId = String(fd.get("profileId") || "all");
            liveMem.description = String(fd.get("description") || "").trim();
            openPanel = "";
            await persistMem();
            showToast("Memory story saved!", "success");
            rerender();
        });

        bodyEl.querySelectorAll("[data-st-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.stToggleLabel;
                liveMem.labels = liveMem.labels.includes(id)
                    ? liveMem.labels.filter((x) => x !== id)
                    : [...liveMem.labels, id];
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".st-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.stEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-edit-lbl-wheel")?.addEventListener("change", (e) => {
            editingLabelColor = e.target.value || editingLabelColor;
            rerender();
        });
        bodyEl.querySelector("#st-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#st-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#st-edit-lbl-name")?.value || "").trim();
            if (!nextName) return;
            await saveNotesLabelsCatalog(allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb));
            editingLabelId = "";
            rerender();
        });
        bodyEl.querySelectorAll(".st-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                await saveNotesLabelsCatalog(allLabels.filter((x) => x.id !== target.id));
                if (liveMem.labels.includes(target.id)) {
                    liveMem.labels = liveMem.labels.filter((x) => x !== target.id);
                    await persistMem();
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.stNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-new-lbl-wheel")?.addEventListener("change", (e) => {
            newLabelColor = e.target.value || newLabelColor;
            rerender();
        });
        bodyEl.querySelector("#st-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#st-new-label-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `nt_lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveNotesLabelsCatalog([...allLabels, newLbl]);
            liveMem.labels.push(newLbl.id);
            await persistMem();
            rerender();
        });

        bodyEl.querySelector("#ms-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveMem.links.unshift({ id: `mlk_${Date.now().toString(36)}`, title, url });
            openPanel = "";
            await persistMem();
            rerender();
        });
        bodyEl.querySelectorAll(".ms-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.links = liveMem.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistMem();
                rerender();
            });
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
            rerender();
        });
        bodyEl.querySelectorAll(".ms-refl-del").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.reflections = liveMem.reflections.filter((r) => r.id !== btn.dataset.reflId);
                await persistMem();
                rerender();
            });
        });
    };

    openModal("📸 Family Memory Studio", `<div id="ms-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderStudio(bodyEl)
    });
}

// ============================================================================
// 2-COLUMN WASHI-TAPE NOTE STUDIO (INLINE EDITING — CONSISTENT WITH PROJECTS)
// ============================================================================

function openNoteStudioModal(noteObj, onSaved = null) {
    if (!noteObj) return;
    const canEdit = canEditOrDeleteNote(noteObj);

    let liveNote = {
        ...noteObj,
        title: String(noteObj.title || ""),
        content: String(noteObj.content || ""),
        notebook: String(noteObj.notebook || "General"),
        color: String(noteObj.color || "pink"),
        tapePattern: String(noteObj.tapePattern || "solid"),
        paperStyle: String(noteObj.paperStyle || "clean"),
        pinned: Boolean(noteObj.pinned),
        imageUrl: String(noteObj.imageUrl || ""),
        checklist: getNoteChecklistItems(noteObj),
        labels: Array.isArray(noteObj.labels) ? [...noteObj.labels] : [],
        links: normalizeItemLinks(noteObj)
    };

    let openPanel = ""; // "" | "design" | "labels" | "photo" | "link"
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";
    let newLabelColor = "#ec4899";

    const persistNote = async () => {
        if (!canEdit) return;
        await updateDoc(getNoteDocRef(noteObj), {
            title: liveNote.title,
            content: liveNote.content,
            notebook: liveNote.notebook,
            color: liveNote.color,
            tapePattern: liveNote.tapePattern,
            paperStyle: liveNote.paperStyle,
            pinned: liveNote.pinned,
            imageUrl: liveNote.imageUrl,
            checklist: liveNote.checklist,
            labels: liveNote.labels,
            links: liveNote.links,
            updatedAt: serverTimestamp()
        });
        if (typeof onSaved === "function") onSaved();
    };

    const renderStudio = (bodyEl) => {
        const allLabels = getNotesLabelsCatalog();
        const activeLabels = liveNote.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const washi = resolveWashiTapeProps(liveNote, 0);
        const isPriv = noteObj._storage === "private" || noteObj.isPrivate;
        const clTotal = liveNote.checklist.length;
        const clDone = liveNote.checklist.filter((x) => x.done).length;
        const clPct = clTotal > 0 ? Math.round((clDone / clTotal) * 100) : 0;
        const customTapeHex = /^#[0-9a-f]{6}$/i.test(liveNote.color) ? liveNote.color : washi.accentHex;
        const rerender = () => renderStudio(bodyEl);

        bodyEl.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <!-- Left Column (7 cols): Inline Editor & Studio Drawers -->
                <div class="lg:col-span-7 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        ${canEdit ? `
                            <input id="ns-title-inp" value="${escapeHtml(liveNote.title)}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none" placeholder="Note title...">
                        ` : `<h3 class="font-display text-lg sm:text-xl font-extrabold px-1 flex-1">${escapeHtml(liveNote.title)}</h3>`}
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            ${canEdit ? `
                                <button type="button" id="ns-pin-btn" class="px-2.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${liveNote.pinned ? "btn-primary" : "btn-secondary"}" title="Pin to top & Home Scrapbook">📌 ${liveNote.pinned ? "Pinned" : "Pin"}</button>
                                <button type="button" id="ns-del-btn" class="btn-danger px-2.5 py-1.5 rounded-full text-xs font-bold" title="Delete note">🗑</button>
                            ` : ""}
                        </div>
                    </div>

                    ${canEdit ? `
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-ns-panel="design" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "design" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🎨 Tape &amp; Paper</button>
                            <button type="button" data-ns-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-ns-panel="photo" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "photo" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🖼️ Photo</button>
                            <button type="button" data-ns-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 URL Link</button>
                            <span class="text-[10.5px] font-bold px-2.5 py-1 rounded-full subtle-card muted-text ml-auto">${isPriv ? "🔒 Private" : "🏡 Shared"}</span>
                        </div>
                    ` : ""}

                    ${activeLabels.length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1.5">
                            ${activeLabels.map((lb) => `<button type="button" data-ns-panel="labels" class="wk-label-pill !text-[10px] !py-0.5 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                        </div>
                    ` : ""}

                    ${openPanel === "design" && canEdit ? `
                        <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">🎨 Washi Tape &amp; Stationery Paper Studio</span>
                                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                            </div>

                            <div class="space-y-1.5">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Washi Tape Color &amp; Custom Wheel</p>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${NOTE_COLORS.map((c) => `
                                        <button type="button" data-ns-color="${c.id}" class="w-6 h-6 rounded-full border-2 cursor-pointer ${liveNote.color === c.id ? "ring-2 ring-teal-400 scale-110 border-white" : "border-white/50"}" style="background:${c.dot};" title="${c.label}"></button>
                                    `).join("")}
                                    ${COLOR_SWATCHES.slice(0, 10).map((hex) => `
                                        <button type="button" data-ns-color="${hex}" class="w-5 h-5 rounded-full border cursor-pointer ${liveNote.color === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>
                                    `).join("")}
                                    <label class="wk-color-wheel-wrap"><input type="color" id="ns-custom-tape" value="${escapeHtml(customTapeHex)}"><span>Custom</span></label>
                                </div>
                            </div>

                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Washi Tape Pattern</p>
                                    <div class="flex flex-wrap gap-1">
                                        ${TAPE_PATTERNS.map((tp) => `
                                            <button type="button" data-ns-tpat="${tp.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveNote.tapePattern === tp.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(tp.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Paper Texture</p>
                                    <div class="flex flex-wrap gap-1">
                                        ${PAPER_STYLES.map((ps) => `
                                            <button type="button" data-ns-paper="${ps.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveNote.paperStyle === ps.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(ps.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>
                            </div>

                            <div class="pt-2 border-t app-border flex items-center gap-2">
                                <label class="text-[10.5px] font-bold muted-text">Notebook:</label>
                                <select id="ns-notebook-sel" class="app-input px-3 py-1 rounded-xl text-xs font-semibold flex-1">
                                    ${NOTEBOOKS.map((nb) => `<option value="${escapeHtml(nb)}" ${liveNote.notebook === nb ? "selected" : ""}>${escapeHtml(nb)}</option>`).join("")}
                                </select>
                            </div>
                        </div>
                    ` : ""}

                    ${openPanel === "labels" && canEdit ? renderStudioLabelsDrawer({ allLabels, activeIds: liveNote.labels, editingLabelId, editingLabelColor, newLabelColor }) : ""}

                    ${openPanel === "photo" && canEdit ? `
                        <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">🖼️ Attach Photo to Note</span>
                                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                            </div>
                            <div class="flex flex-wrap gap-2">
                                <label class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                                    <span>📷 Choose Photo</span>
                                    <input type="file" id="ns-photo-upload" accept="image/*" class="hidden">
                                </label>
                                ${liveNote.imageUrl ? `<button type="button" id="ns-clear-photo" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Remove Photo</button>` : ""}
                            </div>
                            <form id="ns-photo-url-form" class="flex gap-1.5">
                                <input name="imageUrl" type="text" value="${escapeHtml(liveNote.imageUrl.startsWith("data:") ? "" : liveNote.imageUrl)}" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Or paste image URL (https://...) or path">
                                <button type="submit" class="btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-bold">Apply</button>
                            </form>
                        </div>
                    ` : ""}

                    ${openPanel === "link" && canEdit ? `
                        <form id="ns-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">🔗 Attach Reference Link</span>
                                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                            </div>
                            <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                            <div class="flex gap-2">
                                <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                            </div>
                        </form>
                    ` : ""}

                    <!-- Inline Checklist Studio -->
                    <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                        <div class="flex items-center justify-between">
                            <h4 class="font-display font-extrabold text-xs sm:text-sm">☑️ Checklist (${clDone}/${clTotal})</h4>
                            ${clTotal > 0 ? `<span class="text-[10.5px] font-mono font-extrabold muted-text">${clPct}%</span>` : ""}
                        </div>
                        ${clTotal > 0 ? `
                            <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                <div class="h-full rounded-full wk-cl-shimmer-bar ${clPct === 100 ? "is-complete" : ""}" style="width:${clPct}%;"></div>
                            </div>
                            <div class="space-y-1.5">
                                ${liveNote.checklist.map((ci) => `
                                    <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/55 dark:bg-black/20 text-xs">
                                        <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                            <input type="checkbox" class="app-checkbox ns-cl-cb !w-4 !h-4 flex-shrink-0" data-cl-id="${escapeHtml(ci.id)}" ${ci.done ? "checked" : ""} ${canEdit ? "" : "disabled"}>
                                            <span class="break-words ${ci.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(ci.title)}</span>
                                        </label>
                                        ${canEdit ? `<button type="button" class="ns-cl-rm text-xs muted-text hover:text-rose-500 px-1 cursor-pointer" data-cl-id="${escapeHtml(ci.id)}">✕</button>` : ""}
                                    </div>
                                `).join("")}
                            </div>
                        ` : `<p class="text-xs muted-text">Add checkable items below—they also show right on your sticky note card.</p>`}
                        ${canEdit ? `
                            <form id="ns-cl-add-form" class="flex gap-1.5 pt-1">
                                <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add checklist item...">
                                <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                            </form>
                        ` : ""}
                    </div>

                    <!-- Note Body Text -->
                    <form id="ns-body-form" class="space-y-2">
                        <label class="block text-[10.5px] font-extrabold uppercase tracking-wider muted-text">📝 Note Content</label>
                        <textarea id="ns-content-inp" rows="4" ${canEdit ? "" : "readonly"} class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed" placeholder="Write freeform thoughts, recipes, brainstorms, or reminders...">${escapeHtml(liveNote.content)}</textarea>
                        ${canEdit ? `
                            <div class="flex justify-end">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Save Text</button>
                            </div>
                        ` : ""}
                    </form>

                    ${liveNote.links.length > 0 ? `
                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🔗 Links (${liveNote.links.length})</p>
                            ${liveNote.links.map((lk) => `
                                <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                    <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                    ${canEdit ? `<button type="button" class="ns-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>` : ""}
                                </div>
                            `).join("")}
                        </div>
                    ` : ""}
                </div>

                <!-- Right Column (5 cols): Live Sticky-Note Preview & Quick Actions -->
                <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-4">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">✨ Live Sticky-Note Preview</p>

                    <div class="pt-3 px-1">
                        <div class="nt-washi-card !cursor-default ${washi.cardCls}" style="${washi.cardStyle}">
                            <span class="nt-washi-tape ${washi.tapePatCls}" style="--tape-rot: -1.5deg;" aria-hidden="true"></span>
                            <div class="space-y-2">
                                <h4 class="font-display font-extrabold text-sm leading-snug break-words">
                                    ${liveNote.pinned ? "📌 " : ""}${escapeHtml(liveNote.title || "Quick Note")}
                                </h4>
                                ${liveNote.imageUrl ? `<img src="${escapeHtml(liveNote.imageUrl)}" alt="" class="w-full h-28 object-cover rounded-xl">` : ""}
                                ${liveNote.checklist.length > 0 ? `
                                    <div class="space-y-1">
                                        ${liveNote.checklist.slice(0, 6).map((ci) => `
                                            <div class="nt-check-row !cursor-default ${ci.done ? "is-done" : ""}">
                                                <span class="nt-check-dot">${ci.done ? "✓" : ""}</span>
                                                <span class="nt-check-text break-words flex-1">${escapeHtml(ci.title)}</span>
                                            </div>
                                        `).join("")}
                                    </div>
                                ` : `
                                    <p class="text-xs secondary-text whitespace-pre-wrap line-clamp-5 leading-relaxed">${escapeHtml(liveNote.content || "Your sticky note text appears here...")}</p>
                                `}
                            </div>
                            <div class="flex items-center justify-between pt-2 border-t app-border text-[10px] font-bold muted-text">
                                <span>${escapeHtml(liveNote.notebook)}</span>
                                <span>${isPriv ? "🔒 Private" : "🏡 Shared"}</span>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2">
                        <button type="button" id="ns-copy-btn" class="btn-secondary flex-1 py-2 rounded-full text-xs font-bold">📋 Copy Text</button>
                        <button type="button" id="ns-close-btn" class="btn-primary flex-1 py-2 rounded-full text-xs font-bold">Done</button>
                    </div>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-ns-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.nsPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        const titleInp = bodyEl.querySelector("#ns-title-inp");
        const saveTitle = async () => {
            const nextT = String(titleInp?.value || "").trim();
            if (!nextT || nextT === liveNote.title) return;
            liveNote.title = nextT;
            await persistNote();
            showToast("Title updated!", "success");
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelector("#ns-pin-btn")?.addEventListener("click", async () => {
            liveNote.pinned = !liveNote.pinned;
            await persistNote();
            showToast(liveNote.pinned ? "📌 Pinned to top & Home!" : "Unpinned note.", "info");
            rerender();
        });

        bodyEl.querySelector("#ns-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete note?", itemName: liveNote.title || "Note" });
            if (!ok) return;
            await deleteDoc(getNoteDocRef(noteObj));
            closeModal();
            showToast("Note deleted.", "info");
            if (typeof onSaved === "function") onSaved();
        });

        bodyEl.querySelectorAll("[data-ns-color]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.color = btn.dataset.nsColor || "pink";
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelector("#ns-custom-tape")?.addEventListener("change", async (e) => {
            liveNote.color = String(e.target.value || "").trim();
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll("[data-ns-tpat]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.tapePattern = btn.dataset.nsTpat || "solid";
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-ns-paper]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.paperStyle = btn.dataset.nsPaper || "clean";
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelector("#ns-notebook-sel")?.addEventListener("change", async (e) => {
            liveNote.notebook = e.target.value || "General";
            await persistNote();
            rerender();
        });

        bodyEl.querySelectorAll("[data-st-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.stToggleLabel;
                liveNote.labels = liveNote.labels.includes(id)
                    ? liveNote.labels.filter((x) => x !== id)
                    : [...liveNote.labels, id];
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".st-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.stEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-edit-lbl-wheel")?.addEventListener("change", (e) => {
            editingLabelColor = e.target.value || editingLabelColor;
            rerender();
        });
        bodyEl.querySelector("#st-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#st-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#st-edit-lbl-name")?.value || "").trim();
            if (!nextName) return;
            await saveNotesLabelsCatalog(allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb));
            editingLabelId = "";
            rerender();
        });
        bodyEl.querySelectorAll(".st-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                await saveNotesLabelsCatalog(allLabels.filter((x) => x.id !== target.id));
                if (liveNote.labels.includes(target.id)) {
                    liveNote.labels = liveNote.labels.filter((x) => x !== target.id);
                    await persistNote();
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.stNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-new-lbl-wheel")?.addEventListener("change", (e) => {
            newLabelColor = e.target.value || newLabelColor;
            rerender();
        });
        bodyEl.querySelector("#st-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#st-new-label-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `nt_lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveNotesLabelsCatalog([...allLabels, newLbl]);
            liveNote.labels.push(newLbl.id);
            await persistNote();
            rerender();
        });

        bodyEl.querySelector("#ns-photo-upload")?.addEventListener("change", async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                liveNote.imageUrl = await compressImageFileToDataUrl(file);
                await persistNote();
                showToast("Photo added to note! 📷", "success");
                rerender();
            } catch (err) {
                showToast(err.message || "Could not load photo.", "error");
            }
        });
        bodyEl.querySelector("#ns-clear-photo")?.addEventListener("click", async () => {
            liveNote.imageUrl = "";
            await persistNote();
            rerender();
        });
        bodyEl.querySelector("#ns-photo-url-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveNote.imageUrl = String(new FormData(e.target).get("imageUrl") || "").trim();
            await persistNote();
            rerender();
        });

        bodyEl.querySelector("#ns-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveNote.links.unshift({ id: `nlk_${Date.now().toString(36)}`, title, url });
            openPanel = "";
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll(".ns-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.links = liveNote.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistNote();
                rerender();
            });
        });

        bodyEl.querySelector("#ns-cl-add-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "").trim();
            if (!title) return;
            liveNote.checklist.push({ id: `nc_${Date.now().toString(36)}`, title, done: false });
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll(".ns-cl-cb").forEach((cb) => {
            cb.addEventListener("change", async (e) => {
                const item = liveNote.checklist.find((x) => x.id === cb.dataset.clId);
                if (!item) return;
                item.done = cb.checked;
                if (item.done) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".ns-cl-rm").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.checklist = liveNote.checklist.filter((x) => x.id !== btn.dataset.clId);
                await persistNote();
                rerender();
            });
        });

        bodyEl.querySelector("#ns-body-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveNote.content = String(bodyEl.querySelector("#ns-content-inp")?.value || "").trim();
            await persistNote();
            showToast("Note saved!", "success");
            rerender();
        });

        bodyEl.querySelector("#ns-copy-btn")?.addEventListener("click", async () => {
            const clText = liveNote.checklist.map((c) => `${c.done ? "[x]" : "[ ]"} ${c.title}`).join("\n");
            const fullText = [liveNote.title, clText, liveNote.content].filter(Boolean).join("\n\n");
            try {
                await navigator.clipboard.writeText(fullText);
                showToast("Copied note to clipboard! 📋", "success");
            } catch (_) {
                showToast("Could not access clipboard.", "warning");
            }
        });
        bodyEl.querySelector("#ns-close-btn")?.addEventListener("click", closeModal);
    };

    openModal("📝 Sticky-Note Studio", `<div id="ns-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderStudio(bodyEl)
    });
}

// ============================================================================
// CREATE MODALS: NEW NOTE / VAULT, JOURNAL EDIT & NEW POLAROID MEMORY
// ============================================================================

function openNoteEditorModal(existing = null, { isVault = false } = {}) {
    if (existing && !isVault) {
        openNoteStudioModal(existing);
        return;
    }

    const isEdit = Boolean(existing);
    const n = existing || {
        title: "",
        content: "",
        checklist: [],
        pinned: false,
        notebook: isVault ? "IDs & Policies" : "General",
        color: "pink",
        tapePattern: "solid",
        paperStyle: "clean",
        imageUrl: "",
        docUrl: "",
        isPrivate: isVault ? true : false,
        isVault
    };
    let pickedColor = n.color || "pink";
    let pickedPaper = n.paperStyle || "clean";
    let uploadedPhotoDataUrl = "";
    const existingChecklist = getNoteChecklistItems(n);
    const checklistLines = existingChecklist.map((c) => c.title).join("\n");

    openModal(
        isEdit ? "Edit Vault Record" : (isVault ? "Add Vault Document / Secret" : "New Washi-Tape Note"),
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
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Document Link (Optional)" : "Photo / Image (Optional)"}</label>
                    ${isVault ? `
                        <input type="url" name="docUrl" value="${escapeHtml(n.docUrl || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="https://...">
                    ` : `
                        <div class="flex gap-1.5">
                            <input type="text" name="imageUrl" value="${escapeHtml(n.imageUrl || "")}" class="app-input flex-1 min-w-0 px-2.5 py-2 rounded-2xl text-xs" placeholder="URL or 📷">
                            <label class="btn-secondary px-2.5 py-2 rounded-2xl text-xs font-bold cursor-pointer flex-shrink-0" title="Upload photo from phone/PC">
                                📷<input type="file" id="new-note-photo-file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    `}
                </div>
            </div>

            ${!isVault ? `
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Interactive Checklist Lines (Optional — one per line)</label>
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
                    <div class="flex items-center gap-1">
                        ${PAPER_STYLES.map((ps) => `
                            <button type="button" data-npaper="${ps.id}" class="px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${pickedPaper === ps.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(ps.label)}</button>
                        `).join("")}
                    </div>
                </div>
                <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input type="checkbox" name="pinned" class="app-checkbox !w-4 !h-4" ${n.pinned ? "checked" : ""}>
                    <span>📌 Pin to top &amp; Home Scrapbook</span>
                </label>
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
                bodyEl.querySelector("#new-note-photo-file")?.addEventListener("change", async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                        uploadedPhotoDataUrl = await compressImageFileToDataUrl(file);
                        showToast("Photo attached! 📷", "success");
                    } catch (err) {
                        showToast(err.message || "Could not load photo.", "error");
                    }
                });
                bodyEl.querySelectorAll("#note-color-picker button").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedColor = btn.dataset.ncol;
                        bodyEl.querySelectorAll("#note-color-picker button").forEach((b) => {
                            b.className = `w-6 h-6 rounded-full transition-transform cursor-pointer ${b.dataset.ncol === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}`;
                        });
                    });
                });
                bodyEl.querySelectorAll("[data-npaper]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedPaper = btn.dataset.npaper || "clean";
                        bodyEl.querySelectorAll("[data-npaper]").forEach((b) => {
                            b.className = `px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${b.dataset.npaper === pickedPaper ? "btn-primary" : "btn-secondary"}`;
                        });
                    });
                });

                bodyEl.querySelector("#note-editor-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const rawLines = String(fd.get("checklistLines") || "")
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean);
                    const ts = Date.now().toString(36);
                    const checklist = rawLines.map((line, i) => ({
                        id: `nc_${ts}_${i}`,
                        title: line,
                        done: false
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
                        tapePattern: "solid",
                        paperStyle: pickedPaper,
                        imageUrl: uploadedPhotoDataUrl || (fd.get("imageUrl") || "").trim(),
                        docUrl: (fd.get("docUrl") || "").trim(),
                        labels: [],
                        links: [],
                        updatedAt: serverTimestamp()
                    };

                    try {
                        if (isEdit) {
                            await updateDoc(getNoteDocRef(n), payload);
                            showToast("Vault record updated!", "success");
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
    if (existing) {
        openMemoryStudioModal(existing);
        return;
    }

    let pickedPin = "wood";
    let pickedArt = "cozy";
    let uploadedPhotoDataUrl = "";

    openModal("📸 Pin a Polaroid Memory to Clothesline", `
        <form id="tl-add-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Cozy Mornings, Beach Escape, Bought Our First Home">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join("")}
                </select>
                <input type="date" name="date" value="${getTodayISO()}" required class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
                <div class="flex gap-1.5">
                    <input type="text" name="imageUrl" class="app-input flex-1 min-w-0 px-2.5 py-2 rounded-2xl text-xs" placeholder="Photo URL or 📷">
                    <label class="btn-secondary px-2.5 py-2 rounded-2xl text-xs font-bold cursor-pointer flex-shrink-0" title="Choose photo from iPhone / PC">
                        📷<input type="file" id="tl-new-photo-file" accept="image/*" class="hidden">
                    </label>
                </div>
            </div>

            <div class="space-y-1.5">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">3D Diorama Scene (Used if no photo uploaded)</p>
                <div class="grid grid-cols-3 gap-1.5">
                    ${POLAROID_ART_GALLERY.map((art) => `
                        <button type="button" data-tl-art-pick="${art.id}" class="p-1.5 rounded-xl border text-left transition-all cursor-pointer ${pickedArt === art.id ? "ring-2 ring-teal-400 border-transparent bg-teal-500/10" : "subtle-card hover:brightness-105"}">
                            <div class="h-14 rounded-lg overflow-hidden mb-1">${renderPolaroidKawaiiArt(art.id)}</div>
                            <span class="text-[10px] font-bold block truncate">${art.icon} ${escapeHtml(art.label)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>

            <div class="flex items-center gap-2">
                <span class="text-xs font-semibold muted-text">Clothespin:</span>
                ${CLOTHESPIN_COLORS.map((p) => `
                    <button type="button" data-tl-pin-pick="${p.id}" class="w-5 h-5 rounded-full border-2 cursor-pointer ${pickedPin === p.id ? "ring-2 ring-teal-400 scale-110 border-white" : "border-white/50"}" style="background:${p.dot};" title="${p.label}"></button>
                `).join("")}
            </div>

            <textarea name="description" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Story, details, or reflection for your family history..."></textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="tl-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">📸 Pin to Clothesline</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            bindTimelineArtImages(bodyEl);
            bodyEl.querySelector("#tl-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#tl-new-photo-file")?.addEventListener("change", async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                    uploadedPhotoDataUrl = await compressImageFileToDataUrl(file);
                    showToast("Photo attached! 📷", "success");
                } catch (err) {
                    showToast(err.message || "Could not load photo.", "error");
                }
            });
            bodyEl.querySelectorAll("[data-tl-art-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedArt = btn.dataset.tlArtPick || "cozy";
                    bodyEl.querySelectorAll("[data-tl-art-pick]").forEach((b) => {
                        const on = b.dataset.tlArtPick === pickedArt;
                        b.className = `p-1.5 rounded-xl border text-left transition-all cursor-pointer ${on ? "ring-2 ring-teal-400 border-transparent bg-teal-500/10" : "subtle-card hover:brightness-105"}`;
                    });
                });
            });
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
                await addDoc(householdCol(state.householdId, "timeline"), {
                    title: String(fd.get("title") || "").trim(),
                    category: fd.get("category") || "memory",
                    date: fd.get("date") || getTodayISO(),
                    profileId: fd.get("profileId") || "all",
                    imageUrl: uploadedPhotoDataUrl || (fd.get("imageUrl") || "").trim(),
                    artKind: pickedArt,
                    description: (fd.get("description") || "").trim(),
                    pinColor: pickedPin,
                    frameStyle: "classic",
                    coverColor: "",
                    coverPattern: "none",
                    labels: [],
                    links: [],
                    reflections: [],
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                showToast("Pinned Polaroid to your Clothesline Timeline! 📸", "success");
                closeModal();
            });
        }
    });
}

// ============================================================================
// SMOOTH DESKTOP DRAG / WHEEL SCROLL & 3D/4D PENDULUM + STICKY-NOTE PHYSICS
// ============================================================================

function bindClotheslineNaturalScroll(viewport) {
    if (!viewport) return;

    let isPointerDown = false;
    let isDragging = false;
    let startX = 0;
    let startScrollLeft = 0;
    let suppressClickUntil = 0;

    const onMouseDown = (e) => {
        if (e.button !== 0) return;
        isPointerDown = true;
        isDragging = false;
        startX = e.pageX;
        startScrollLeft = viewport.scrollLeft;
    };

    const onMouseMove = (e) => {
        if (!isPointerDown) return;
        const dx = e.pageX - startX;
        if (!isDragging && Math.abs(dx) > 6) {
            isDragging = true;
            viewport.classList.add("is-dragging");
        }
        if (isDragging) {
            e.preventDefault();
            viewport.scrollLeft = startScrollLeft - dx * 1.15;
        }
    };

    const stopDrag = () => {
        if (isDragging) {
            suppressClickUntil = Date.now() + 260;
        }
        isPointerDown = false;
        isDragging = false;
        viewport.classList.remove("is-dragging");
    };

    viewport.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopDrag);
    viewport.addEventListener("mouseleave", stopDrag);

    viewport.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    viewport.addEventListener("wheel", (e) => {
        if (viewport.scrollWidth <= viewport.clientWidth + 4) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            const atLeft = viewport.scrollLeft <= 0 && e.deltaY < 0;
            const atRight = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2 && e.deltaY > 0;
            if (!atLeft && !atRight) {
                e.preventDefault();
                viewport.scrollLeft += e.deltaY;
            }
        }
    }, { passive: false });

    clotheslineScrollCleanup = () => {
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", stopDrag);
    };
}

function bindScrapbook3DPhysics(container) {
    if (!container) return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    // 1. Hanging Polaroid: Directional Brush Swing + Live 4D Specular Tilt
    container.querySelectorAll(".tl-polaroid-card").forEach((card) => {
        let tiltDelayTimer = null;

        card.addEventListener("pointerenter", (e) => {
            const rect = card.getBoundingClientRect();
            const enteredFromLeft = (e.clientX - rect.left) < rect.width / 2;
            card.style.setProperty("--swing-dir", enteredFromLeft ? "1" : "-1");
            clearTimeout(tiltDelayTimer);
            tiltDelayTimer = setTimeout(() => {
                if (card.matches(":hover")) card.classList.add("is-tilting");
            }, 340);
        });

        card.addEventListener("pointermove", (e) => {
            const rect = card.getBoundingClientRect();
            const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
            const rx = ((0.5 - py) * 11).toFixed(2);
            const ry = ((px - 0.5) * 13).toFixed(2);
            const sx = ((0.5 - px) * 16).toFixed(1);
            const sy = (22 + (0.5 - py) * 10).toFixed(1);

            card.style.setProperty("--pol-rx", `${rx}deg`);
            card.style.setProperty("--pol-ry", `${ry}deg`);
            card.style.setProperty("--pol-sx", `${sx}px`);
            card.style.setProperty("--pol-sy", `${sy}px`);
            card.style.setProperty("--pol-gx", `${Math.round(px * 100)}%`);
            card.style.setProperty("--pol-gy", `${Math.round(py * 100)}%`);
        });

        card.addEventListener("pointerleave", () => {
            clearTimeout(tiltDelayTimer);
            card.classList.remove("is-tilting");
            card.style.removeProperty("--pol-rx");
            card.style.removeProperty("--pol-ry");
            card.style.removeProperty("--pol-sx");
            card.style.removeProperty("--pol-sy");
        });
    });

    // 2. Washi-Tape Sticky Notes: Top-Anchored Paper Lift & Angle Tilt
    container.querySelectorAll(".nt-washi-card").forEach((card) => {
        let liftTimer = null;

        card.addEventListener("pointerenter", () => {
            clearTimeout(liftTimer);
            liftTimer = setTimeout(() => {
                if (card.matches(":hover")) card.classList.add("is-tilting");
            }, 260);
        });

        card.addEventListener("pointermove", (e) => {
            if (!card.classList.contains("is-tilting")) return;
            const rect = card.getBoundingClientRect();
            const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
            const rx = (2.5 + py * 6.5).toFixed(2);
            const ry = ((px - 0.5) * 7.5).toFixed(2);
            card.style.setProperty("--nt-rx", `${rx}deg`);
            card.style.setProperty("--nt-ry", `${ry}deg`);
        });

        card.addEventListener("pointerleave", () => {
            clearTimeout(liftTimer);
            card.classList.remove("is-tilting");
            card.style.removeProperty("--nt-rx");
            card.style.removeProperty("--nt-ry");
        });
    });
}

function bindNotesEvents(container, navigate, allNotes, combinedTimeline, canUseVault) {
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

    // Endless Clothesline Drag/Wheel Scrolling & Desktop 3D/4D Physics
    bindClotheslineNaturalScroll(container.querySelector("#tl-clothesline-viewport"));
    bindScrapbook3DPhysics(container);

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
    container.querySelector("#tl-cat-filter")?.addEventListener("change", (e) => {
        timelineCatFilter = e.target.value;
        rerenderNotes();
    });

    // Open 2-Column Polaroid Memory Studio or Celebration Studio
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

    // Click Any Washi-Tape Note Card -> Open 2-Column Sticky-Note Studio Directly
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
