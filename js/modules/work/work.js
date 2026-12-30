// ============================================================================
// NestKnot — Work, Projects, Time & Schedule Studio (Core Store & Privacy Engine)
// Private-by-Default Personal Work • Team-Invited Boards • Expanded Studio Themes
// Scroll-Position Memory • Smart Agenda Templates • Live Session Timing Engine
// Exports: renderWork, cleanupWorkTimers, workStore, shared constants & helpers
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateDocRef,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../../firebase.js";

import {
    state,
    saveUserPrefs,
    filterByActiveProfile,
    getProfileById,
    getPersonalWorkProfileId,
    resolveSchoolWorkDocRef,
    consumePendingDeepLink,
    highlightTargetElement,
    getTodayISO,
    isAdultOrCaregiver
} from "../../state.js";

import { showToast } from "../../ui-core.js";
import { renderWorkViewMarkup } from "./work-detail.js";
import { bindWorkEvents } from "./work-creator.js";

// ============================================================================
// SHARED MUTABLE WORK STORE (Persists smoothly across re-renders)
// ============================================================================

export const workStore = {
    activeWorkTab: "projects", // 'projects' | 'timetracker' | 'schedule' | 'deadlines' | 'gear'
    projectViewMode: "board",  // 'board' | 'list'
    cardDensity: "rich",       // 'rich' | 'compact' (Projects)
    schedCardDensity: "rich",  // 'rich' | 'compact' (Schedule & Meetings)
    schedBackdrop: "aurora_studio",
    activeBoardId: "",

    // Zero-Jump Scroll Position Memory
    boardScrollById: {},       // { [boardId]: scrollLeft }
    lastRenderedTab: "",
    savedScrollTop: 0,

    // Board Filters
    projectSearchTerm: "",
    filterMemberId: "all",
    filterLabelId: "all",
    filterPriority: "all",
    filterOnlyOpen: false,

    // Modal Right-Column State
    showActivityDetails: true,
    schedDetailRightTab: "activity", // 'activity' | 'wrapup'

    // Deadlines & Schedule View State
    showCompletedDeadlines: true,
    schedWeekOffset: 0,
    schedStreamFilter: "all",
    schedStatusFilter: "all",

    // Board Drag & Auto-Scroll Refs
    boardAutoScrollRaf: null,
    boardAutoScrollSpeed: 0,
    suppressCardClickUntil: 0,

    // Time Tracker & Break State
    ttInterval: null,
    ttElapsedSec: 0,
    ttBreakSec: 0,
    ttRunning: false,
    ttOnBreak: false,
    ttLiveStartTime: "",
    ttLabelInput: "",
    ttClientInput: "",
    ttHourlyRateInput: "",
    ttLinkedProjectId: "",
    ttCategory: "Work",
    ttBillable: true,
    ttManualDate: "",
    ttManualStartTime: "",
    ttManualEndTime: "",
    ttManualBreakMins: 0,
    ttManualNotes: "",
    ttWeekOffset: 0,
    ttSelectedDayISO: "",
    ttFilterRange: "week", // 'week' | 'today' | 'all'
    ttFilterCat: "all",
    ttHistorySearch: ""
};

// One-time legacy migration guards
let legacyMigrationTimer = null;
let legacyMigrationInFlight = false;
let legacyMigrationAttemptedKey = "";

// ============================================================================
// CONSTANTS: 14 BACKDROPS • 16 GRADIENT COVERS • 8 PATTERNS • 14 LIST TINTS • 20 COLORS
// ============================================================================

export const COLOR_SWATCHES = [
    "#ef4444", "#fb7185", "#f97316", "#f59e0b", "#eab308",
    "#84cc16", "#10b981", "#34d399", "#14b8a6", "#06b6d4",
    "#0ea5e9", "#2563eb", "#6366f1", "#8b5cf6", "#a855f7",
    "#d946ef", "#ec4899", "#f43f5e", "#b45309", "#64748b"
];

export const TEAM_AVATAR_CHOICES = [
    "🐻", "🐰", "🦊", "🐼", "🐨", "🐱", "🐶", "🐣",
    "🦄", "🐹", "🐸", "🦁", "🐙", "🦋", "🐝", "🧸",
    "🌸", "🍓", "🌈", "🌟"
];

export const BOARD_BACKDROPS = [
    {
        id: "aurora_studio",
        label: "Aurora Studio",
        desc: "Luminous sky & rose glow",
        preview: "linear-gradient(135deg, #38bdf8, #818cf8, #ec4899)"
    },
    {
        id: "blueprint_glass",
        label: "Blueprint Glass",
        desc: "Crisp studio drafting grid",
        preview: "repeating-linear-gradient(0deg, rgba(255,255,255,0.22) 0 1px, transparent 1px 10px), repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 1px, transparent 1px 10px), linear-gradient(135deg, #0284c7, #1e3a8a)"
    },
    {
        id: "sakura_dusk",
        label: "Sakura Dusk",
        desc: "Peach blossom & violet",
        preview: "linear-gradient(135deg, #fb923c, #f472b6, #a855f7)"
    },
    {
        id: "sunlit_studio",
        label: "Sunlit Studio",
        desc: "Warm honey & pastel mint",
        preview: "linear-gradient(135deg, #fde047, #fbcfe8, #6ee7b7)"
    },
    {
        id: "midnight_nebula",
        label: "Midnight Nebula",
        desc: "Deep indigo starlight",
        preview: "linear-gradient(135deg, #1e1b4b, #4c1d95, #0f172a)"
    },
    {
        id: "frosted_atelier",
        label: "Frosted Atelier",
        desc: "Minimal clear spatial glass",
        preview: "linear-gradient(135deg, rgba(255,255,255,0.82), rgba(203,213,225,0.68))"
    },
    {
        id: "matcha_garden",
        label: "Matcha Garden",
        desc: "Calm botanical sage & lemon",
        preview: "linear-gradient(135deg, #34d399, #a3e635, #14b8a6)"
    },
    {
        id: "cotton_candy",
        label: "Cotton Candy",
        desc: "Dreamy blush & sky pastel",
        preview: "linear-gradient(135deg, #f472b6, #c4b5fd, #38bdf8)"
    },
    {
        id: "cyber_synthwave",
        label: "Cyber Synthwave",
        desc: "Neon magenta & electric cyan",
        preview: "linear-gradient(135deg, #ec4899, #6366f1, #22d3ee)"
    },
    {
        id: "golden_desert",
        label: "Golden Desert",
        desc: "Terracotta warmth & amber",
        preview: "linear-gradient(135deg, #fb923c, #facc15, #fb7185)"
    },
    {
        id: "ocean_coral",
        label: "Ocean Coral",
        desc: "Deep lagoon teal & reef rose",
        preview: "linear-gradient(135deg, #0284c7, #14b8a6, #fb7185)"
    },
    {
        id: "drafting_paper",
        label: "Drafting Paper",
        desc: "Clean architectural graph grid",
        preview: "repeating-linear-gradient(0deg, rgba(100,116,139,0.22) 0 1px, transparent 1px 10px), repeating-linear-gradient(90deg, rgba(100,116,139,0.22) 0 1px, transparent 1px 10px), linear-gradient(135deg, #f8fafc, #e2e8f0)"
    },
    {
        id: "lavender_cloud",
        label: "Lavender Cloud",
        desc: "Soft lilac & periwinkle mist",
        preview: "linear-gradient(135deg, #c4b5fd, #a5b4fc, #fbcfe8)"
    },
    {
        id: "obsidian_velvet",
        label: "Obsidian Velvet",
        desc: "Sleek slate studio charcoal",
        preview: "linear-gradient(135deg, #0f172a, #1e293b, #312e81)"
    }
];

const LEGACY_BACKDROP_MAP = {
    aurora_glass:    "aurora_studio",
    midnight_velvet: "midnight_nebula",
    mint_breeze:     "matcha_garden",
    sunset_bloom:    "sakura_dusk",
    warm_slate:      "obsidian_velvet",
    frosted_clear:   "frosted_atelier"
};

export const CARD_COVER_PRESETS = [
    {
        id: "aurora_mint",
        label: "Aurora Mint",
        css: "linear-gradient(135deg, #2dd4bf 0%, #38bdf8 55%, #818cf8 100%)",
        tintLight: "linear-gradient(155deg, rgba(45,212,191,0.16), rgba(56,189,248,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(20,184,166,0.24), rgba(14,165,233,0.16), rgba(18,24,38,0.90))",
        border: "rgba(45, 212, 191, 0.55)"
    },
    {
        id: "sakura_sunset",
        label: "Sakura Sunset",
        css: "linear-gradient(135deg, #fb923c 0%, #f472b6 55%, #c084fc 100%)",
        tintLight: "linear-gradient(155deg, rgba(251,146,60,0.15), rgba(244,114,182,0.13), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(249,115,22,0.22), rgba(236,72,153,0.18), rgba(22,22,38,0.90))",
        border: "rgba(244, 114, 182, 0.55)"
    },
    {
        id: "cosmic_lavender",
        label: "Cosmic Lavender",
        css: "linear-gradient(135deg, #8b5cf6 0%, #6366f1 55%, #38bdf8 100%)",
        tintLight: "linear-gradient(155deg, rgba(139,92,246,0.16), rgba(99,102,241,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(139,92,246,0.26), rgba(99,102,241,0.18), rgba(20,22,42,0.90))",
        border: "rgba(167, 139, 250, 0.55)"
    },
    {
        id: "ocean_prism",
        label: "Ocean Prism",
        css: "linear-gradient(135deg, #0ea5e9 0%, #2563eb 55%, #4f46e5 100%)",
        tintLight: "linear-gradient(155deg, rgba(14,165,233,0.16), rgba(59,130,246,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(14,165,233,0.24), rgba(37,99,235,0.18), rgba(16,24,42,0.90))",
        border: "rgba(56, 189, 248, 0.55)"
    },
    {
        id: "golden_honey",
        label: "Golden Honey",
        css: "linear-gradient(135deg, #facc15 0%, #fb923c 60%, #f43f5e 100%)",
        tintLight: "linear-gradient(155deg, rgba(250,204,21,0.18), rgba(251,146,60,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(234,179,8,0.22), rgba(249,115,22,0.16), rgba(28,24,22,0.90))",
        border: "rgba(251, 191, 36, 0.55)"
    },
    {
        id: "emerald_glow",
        label: "Emerald Glow",
        css: "linear-gradient(135deg, #34d399 0%, #10b981 55%, #14b8a6 100%)",
        tintLight: "linear-gradient(155deg, rgba(52,211,153,0.16), rgba(20,184,166,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(16,185,129,0.24), rgba(20,184,166,0.16), rgba(16,30,32,0.90))",
        border: "rgba(52, 211, 153, 0.55)"
    },
    {
        id: "rose_quartz",
        label: "Rose Quartz",
        css: "linear-gradient(135deg, #fb7185 0%, #ec4899 60%, #a855f7 100%)",
        tintLight: "linear-gradient(155deg, rgba(251,113,133,0.16), rgba(236,72,153,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(244,63,94,0.24), rgba(236,72,153,0.18), rgba(32,18,32,0.90))",
        border: "rgba(251, 113, 133, 0.55)"
    },
    {
        id: "peach_sorbet",
        label: "Peach Sorbet",
        css: "linear-gradient(135deg, #fdba74 0%, #fb7185 55%, #f9a8d4 100%)",
        tintLight: "linear-gradient(155deg, rgba(253,186,116,0.22), rgba(251,113,133,0.13), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(251,146,60,0.24), rgba(244,63,94,0.18), rgba(30,22,26,0.90))",
        border: "rgba(251, 146, 60, 0.55)"
    },
    {
        id: "cotton_candy",
        label: "Cotton Candy",
        css: "linear-gradient(135deg, #f472b6 0%, #c4b5fd 52%, #67e8f9 100%)",
        tintLight: "linear-gradient(155deg, rgba(244,114,182,0.16), rgba(103,232,249,0.15), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(236,72,153,0.22), rgba(56,189,248,0.18), rgba(22,24,42,0.90))",
        border: "rgba(244, 114, 182, 0.55)"
    },
    {
        id: "matcha_latte",
        label: "Matcha Latte",
        css: "linear-gradient(135deg, #86efac 0%, #34d399 52%, #a3e635 100%)",
        tintLight: "linear-gradient(155deg, rgba(134,239,172,0.22), rgba(163,230,53,0.13), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(34,197,94,0.24), rgba(101,163,13,0.16), rgba(18,30,24,0.90))",
        border: "rgba(74, 222, 128, 0.55)"
    },
    {
        id: "sunset_blvd",
        label: "Sunset Blvd",
        css: "linear-gradient(135deg, #f43f5e 0%, #f97316 50%, #facc15 100%)",
        tintLight: "linear-gradient(155deg, rgba(244,63,94,0.16), rgba(249,115,22,0.14), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(225,29,72,0.24), rgba(234,88,12,0.18), rgba(32,20,22,0.90))",
        border: "rgba(249, 115, 22, 0.55)"
    },
    {
        id: "midnight_galaxy",
        label: "Midnight Galaxy",
        css: "linear-gradient(135deg, #312e81 0%, #6d28d9 55%, #0f172a 100%)",
        tintLight: "linear-gradient(155deg, rgba(99,102,241,0.18), rgba(109,40,217,0.14), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(79,70,229,0.28), rgba(109,40,217,0.22), rgba(15,23,42,0.92))",
        border: "rgba(129, 140, 248, 0.55)"
    },
    {
        id: "berry_fizz",
        label: "Berry Fizz",
        css: "linear-gradient(135deg, #d946ef 0%, #9333ea 52%, #ec4899 100%)",
        tintLight: "linear-gradient(155deg, rgba(217,70,239,0.16), rgba(147,51,234,0.12), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(192,38,211,0.26), rgba(147,51,234,0.20), rgba(30,18,38,0.90))",
        border: "rgba(217, 70, 239, 0.55)"
    },
    {
        id: "glacier_ice",
        label: "Glacier Ice",
        css: "linear-gradient(135deg, #bae6fd 0%, #38bdf8 52%, #06b6d4 100%)",
        tintLight: "linear-gradient(155deg, rgba(186,230,253,0.28), rgba(6,182,212,0.13), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(56,189,248,0.24), rgba(6,182,212,0.18), rgba(14,28,38,0.90))",
        border: "rgba(56, 189, 248, 0.58)"
    },
    {
        id: "champagne_gold",
        label: "Champagne Gold",
        css: "linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)",
        tintLight: "linear-gradient(155deg, rgba(254,240,138,0.24), rgba(245,158,11,0.14), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(245,158,11,0.24), rgba(180,83,9,0.18), rgba(30,24,18,0.90))",
        border: "rgba(245, 158, 11, 0.58)"
    },
    {
        id: "neon_cyber",
        label: "Neon Cyber",
        css: "linear-gradient(135deg, #22d3ee 0%, #6366f1 50%, #ec4899 100%)",
        tintLight: "linear-gradient(155deg, rgba(34,211,238,0.16), rgba(236,72,153,0.14), rgba(255,255,255,0.92))",
        tintDark:  "linear-gradient(155deg, rgba(34,211,238,0.24), rgba(236,72,153,0.20), rgba(18,20,38,0.92))",
        border: "rgba(34, 211, 238, 0.58)"
    }
];

export const CARD_COVER_PATTERNS = [
    { id: "none",       label: "Clean Glow",     cls: "" },
    { id: "blueprint",  label: "Blueprint",      cls: "wk-pat-blueprint" },
    { id: "dots",       label: "Sparkle Dots",   cls: "wk-pat-dots" },
    { id: "waves",      label: "Glass Stripes",  cls: "wk-pat-waves" },
    { id: "checker",    label: "Soft Checker",   cls: "wk-pat-checker" },
    { id: "honeycomb",  label: "Honeycomb",      cls: "wk-pat-honeycomb" },
    { id: "crosshatch", label: "Crosshatch",     cls: "wk-pat-crosshatch" },
    { id: "prism",      label: "Diagonal Prism", cls: "wk-pat-prism" }
];

export const LIST_COLOR_THEMES = [
    { id: "neutral",  label: "Neutral Glass", swatch: "#64748b", bg: "rgba(255, 255, 255, 0.58)", darkBg: "rgba(15, 23, 42, 0.52)",  accent: "#94a3b8" },
    { id: "purple",   label: "Royal Purple",  swatch: "#8b5cf6", bg: "rgba(139, 92, 246, 0.16)", darkBg: "rgba(88, 28, 135, 0.48)", accent: "#a78bfa" },
    { id: "green",    label: "Sage Green",    swatch: "#10b981", bg: "rgba(16, 185, 129, 0.16)", darkBg: "rgba(20, 83, 45, 0.48)",  accent: "#34d399" },
    { id: "gold",     label: "Warm Gold",     swatch: "#eab308", bg: "rgba(234, 179, 8, 0.17)",  darkBg: "rgba(113, 63, 18, 0.48)", accent: "#facc15" },
    { id: "blue",     label: "Ocean Blue",    swatch: "#0ea5e9", bg: "rgba(14, 165, 233, 0.16)", darkBg: "rgba(12, 74, 110, 0.48)", accent: "#38bdf8" },
    { id: "rose",     label: "Blush Rose",    swatch: "#ec4899", bg: "rgba(236, 72, 153, 0.16)", darkBg: "rgba(131, 24, 67, 0.48)", accent: "#f472b6" },
    { id: "teal",     label: "Teal Mint",     swatch: "#14b8a6", bg: "rgba(20, 184, 166, 0.16)", darkBg: "rgba(19, 78, 74, 0.48)",  accent: "#2dd4bf" },
    { id: "coral",    label: "Coral Sunset",  swatch: "#fb7185", bg: "rgba(251, 113, 133, 0.17)",darkBg: "rgba(136, 19, 55, 0.48)", accent: "#fb7185" },
    { id: "sky",      label: "Sky Ice",       swatch: "#38bdf8", bg: "rgba(56, 189, 248, 0.16)", darkBg: "rgba(7, 89, 133, 0.48)",  accent: "#7dd3fc" },
    { id: "lavender", label: "Lavender Mist", swatch: "#c084fc", bg: "rgba(192, 132, 252, 0.17)",darkBg: "rgba(76, 29, 149, 0.48)", accent: "#d8b4fe" },
    { id: "peach",    label: "Peach Cream",   swatch: "#fb923c", bg: "rgba(251, 146, 60, 0.17)", darkBg: "rgba(124, 45, 18, 0.48)", accent: "#fdba74" },
    { id: "berry",    label: "Berry Plum",    swatch: "#d946ef", bg: "rgba(217, 70, 239, 0.15)", darkBg: "rgba(112, 26, 117, 0.48)",accent: "#e879f9" },
    { id: "indigo",   label: "Indigo Night",  swatch: "#6366f1", bg: "rgba(99, 102, 241, 0.16)", darkBg: "rgba(49, 46, 129, 0.50)", accent: "#818cf8" },
    { id: "slate",    label: "Slate Studio",  swatch: "#475569", bg: "rgba(71, 85, 105, 0.15)",  darkBg: "rgba(30, 41, 59, 0.58)",  accent: "#94a3b8" }
];

export const AGENDA_TEMPLATES = [
    {
        id: "client_call",
        icon: "🤝",
        label: "Client Call Agenda",
        items: [
            "Review current progress & open questions",
            "Confirm scope, timeline & key milestones",
            "Align on client approvals & deliverables",
            "Capture next action items & follow-up date"
        ]
    },
    {
        id: "site_visit",
        icon: "🏗️",
        label: "Site Visit / Measure Prep",
        items: [
            "Pack laser measure, tape, tablet & printed plans",
            "Verify site access code & on-site contact",
            "Take wide exterior, interior & detail photos",
            "Verify setbacks, utilities & field dimensions"
        ]
    },
    {
        id: "review_submittal",
        icon: "📋",
        label: "Review / Submittal Check",
        items: [
            "Cross-check plan check comments & redlines",
            "Verify sheet index, title block & scale accuracy",
            "Export clean PDF package & confirm naming",
            "Upload package & log submittal receipt #"
        ]
    },
    {
        id: "deep_focus",
        icon: "🎧",
        label: "Deep Focus Sprint",
        items: [
            "Define 1 clear milestone to finish this block",
            "Silence notifications & gather reference files",
            "Complete core build / drafting work",
            "Save backup & jot quick handoff notes"
        ]
    }
];

export const DEFAULT_CARD_LABELS = [
    { id: "follow_up",     label: "FOLLOW UP",  color: "#ef4444" },
    { id: "pct_50",        label: "50%",        color: "#f97316" },
    { id: "patio",         label: "PATIO",      color: "#0ea5e9" },
    { id: "paused",        label: "PAUSED",     color: "#64748b" },
    { id: "priority_gold", label: "HIGHLIGHT",  color: "#eab308" },
    { id: "plan_check",    label: "PLAN CHECK", color: "#8b5cf6" },
    { id: "approved",      label: "APPROVED",   color: "#10b981" }
];

export const PRIORITY_OPTIONS = [
    { id: "none",   label: "Set priority", short: "",       icon: "✨", color: "#10b981" },
    { id: "urgent", label: "Urgent",       short: "Urgent", icon: "🚨", color: "#ef4444" },
    { id: "high",   label: "High",         short: "High",   icon: "🔥", color: "#f97316" },
    { id: "medium", label: "Medium",       short: "Med",    icon: "⚡", color: "#eab308" },
    { id: "low",    label: "Low",          short: "Low",    icon: "🌿", color: "#10b981" }
];

export const DEFAULT_WORKSTREAMS = [
    { id: "office",      label: "Design / Studio",      icon: "📐", color: "#0d9488" },
    { id: "drafting",    label: "Drafting / CAD",       icon: "✏️", color: "#6366f1" },
    { id: "site",        label: "Site Visit / Measure", icon: "🏗️", color: "#f59e0b" },
    { id: "city",        label: "City / Plan Check",    icon: "🏛️", color: "#ec4899" },
    { id: "engineering", label: "Engineering Coord.",   icon: "⚙️", color: "#8b5cf6" },
    { id: "client",      label: "Client Meeting",       icon: "🤝", color: "#0ea5e9" },
    { id: "inspection",  label: "Site Inspection",      icon: "📋", color: "#10b981" },
    { id: "permit",      label: "Permit Expediting",    icon: "🪪", color: "#f43f5e" },
    { id: "focus",       label: "Deep Focus / Admin",   icon: "🎧", color: "#64748b" },
    { id: "remote",      label: "Call / Remote",        icon: "📞", color: "#14b8a6" }
];

export const DEFAULT_SCHEDULE_STATUSES = [
    { id: "scheduled",      label: "Scheduled",          icon: "🗓️", color: "#0ea5e9" },
    { id: "confirmed",      label: "Confirmed",          icon: "✨", color: "#6366f1" },
    { id: "in_progress",    label: "In Progress",        icon: "⚡", color: "#f59e0b" },
    { id: "waiting_client", label: "Waiting on Client",  icon: "⏳", color: "#a855f7" },
    { id: "waiting_city",   label: "Waiting on City",    icon: "🏛️", color: "#ec4899" },
    { id: "urgent",         label: "Urgent / Emergency", icon: "🚨", color: "#ef4444" },
    { id: "completed",      label: "Completed",          icon: "✅", color: "#10b981" },
    { id: "rescheduled",    label: "Rescheduled",        icon: "🔁", color: "#f97316" },
    { id: "cancelled",      label: "Cancelled",          icon: "⛔", color: "#64748b" }
];

export const TIME_CATEGORIES = [
    "Work", "Client Call", "Design / Build", "Admin",
    "Research", "Deep Focus", "Study", "Personal Project"
];

export const TIME_CATEGORY_META = {
    "Work":             { emoji: "💼", color: "#6366f1", bg: "rgba(99, 102, 241, 0.14)", border: "rgba(99, 102, 241, 0.38)" },
    "Client Call":      { emoji: "📞", color: "#0ea5e9", bg: "rgba(14, 165, 233, 0.14)", border: "rgba(14, 165, 233, 0.38)" },
    "Design / Build":   { emoji: "🛠️", color: "#ec4899", bg: "rgba(236, 72, 153, 0.14)", border: "rgba(236, 72, 153, 0.38)" },
    "Admin":            { emoji: "🗂️", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)", border: "rgba(245, 158, 11, 0.38)" },
    "Research":         { emoji: "🔎", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.14)", border: "rgba(20, 184, 166, 0.38)" },
    "Deep Focus":       { emoji: "🎧", color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.14)", border: "rgba(139, 92, 246, 0.38)" },
    "Study":            { emoji: "📚", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.14)", border: "rgba(59, 130, 246, 0.38)" },
    "Personal Project": { emoji: "🚀", color: "#a855f7", bg: "rgba(168, 85, 247, 0.14)", border: "rgba(168, 85, 247, 0.38)" }
};

export const TT_RING_RADIUS = 54;
export const TT_RING_CIRCUMFERENCE = 2 * Math.PI * TT_RING_RADIUS;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const WEEKDAY_SHORT = {
    Monday: "Mon",
    Tuesday: "Tue",
    Wednesday: "Wed",
    Thursday: "Thu",
    Friday: "Fri",
    Saturday: "Sat",
    Sunday: "Sun"
};

// ============================================================================
// ZERO-JUMP SCROLL MEMORY & CLEANUP
// ============================================================================

function getMainVerticalScroller() {
    const winScroller = document.getElementById("spatial-main-window");
    if (winScroller && winScroller.scrollHeight > winScroller.clientHeight + 8) {
        return winScroller;
    }
    return document.scrollingElement || document.documentElement;
}

export function captureWorkScrollState(container) {
    if (!container) return;
    const scroller = container.querySelector("#wk-board-scroll");
    if (scroller) {
        const bId = scroller.dataset.boardId || workStore.activeBoardId || "";
        if (bId) {
            workStore.boardScrollById[bId] = scroller.scrollLeft;
        }
    }
    const vScroller = getMainVerticalScroller();
    if (vScroller) {
        workStore.savedScrollTop = vScroller.scrollTop || window.scrollY || 0;
    }
}

export function restoreWorkScrollState(container, activeBoard, { preserveVertical = false } = {}) {
    if (!container) return;
    const bId = activeBoard?.id || workStore.activeBoardId || "";
    const targetLeft = bId && typeof workStore.boardScrollById[bId] === "number"
        ? workStore.boardScrollById[bId]
        : 0;
    const targetTop = preserveVertical ? (workStore.savedScrollTop || 0) : null;

    const applyPositions = () => {
        const scroller = container.querySelector("#wk-board-scroll");
        if (scroller && targetLeft > 0) {
            scroller.scrollLeft = targetLeft;
        }
        if (targetTop !== null && targetTop > 0) {
            const vScroller = getMainVerticalScroller();
            if (vScroller) vScroller.scrollTop = targetTop;
        }
    };

    applyPositions();
    requestAnimationFrame(applyPositions);
}

export function stopBoardAutoScroll() {
    workStore.boardAutoScrollSpeed = 0;
    if (workStore.boardAutoScrollRaf !== null) {
        cancelAnimationFrame(workStore.boardAutoScrollRaf);
        workStore.boardAutoScrollRaf = null;
    }
}

export function cleanupWorkTimers() {
    if (workStore.ttInterval) {
        clearInterval(workStore.ttInterval);
        workStore.ttInterval = null;
        workStore.ttRunning = false;
        workStore.ttOnBreak = false;
    }
    if (legacyMigrationTimer) {
        clearTimeout(legacyMigrationTimer);
        legacyMigrationTimer = null;
    }
    stopBoardAutoScroll();
}

// ============================================================================
// PRIVATE-BY-DEFAULT MULTI-BOARD, TEAM INVITES & LEGACY RESTORE ENGINE
// ============================================================================

function getStarterLabelsList() {
    if (Array.isArray(state.userPrefs?.workLabelsCatalog) && state.userPrefs.workLabelsCatalog.length > 0) {
        return state.userPrefs.workLabelsCatalog.map((lb) => ({ ...lb }));
    }
    const legacyCustom = Array.isArray(state.userPrefs?.workBoardLabels) ? state.userPrefs.workBoardLabels : [];
    const seen = new Set();
    const out = [];
    [...DEFAULT_CARD_LABELS, ...legacyCustom].forEach((lb) => {
        if (!lb || !lb.id || seen.has(lb.id)) return;
        seen.add(lb.id);
        out.push({ id: String(lb.id), label: String(lb.label || "Label"), color: String(lb.color || "#6366f1") });
    });
    return out;
}

function getLegacySavedBoardsFromPrefs() {
    if (state.userPrefs?.workBoardsMigrated) return [];
    const raw = state.userPrefs?.workBoards;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw;
    }
    const rawLists = state.userPrefs?.workBoardLists;
    if (Array.isArray(rawLists) && rawLists.length > 0) {
        return [{
            id: "board_main",
            name: "Workspace Board",
            backdrop: "aurora_studio",
            lists: rawLists.map((l, i) => ({
                id: String(l.id || `list_${i}`),
                label: String(l.label || "List"),
                color: LIST_COLOR_THEMES.some((t) => t.id === l.color) ? l.color : "neutral",
                collapsed: Boolean(l.collapsed)
            }))
        }];
    }
    return [];
}

function buildVirtualStarterBoard() {
    const uid = state.userId || "local";
    return {
        id: `virtual_board_${uid.slice(0, 10)}`,
        legacyBoardId: "board_main",
        _isVirtual: true,
        _storage: "workBoards",
        name: "My Work Board",
        backdrop: "aurora_studio",
        ownerUid: uid,
        memberUids: [uid],
        labels: getStarterLabelsList(),
        customMembers: Array.isArray(state.userPrefs?.workBoardMembers)
            ? state.userPrefs.workBoardMembers.map((m) => ({ ...m }))
            : [],
        lists: [
            { id: "list_intake",   label: "Pending / Intake", color: "neutral", collapsed: false },
            { id: "list_active",   label: "In Progress",      color: "purple",  collapsed: false },
            { id: "list_review",   label: "Review / Waiting", color: "gold",    collapsed: false },
            { id: "list_complete", label: "Completed",        color: "green",   collapsed: false }
        ]
    };
}

export function normalizeBackdropId(rawId) {
    const mapped = LEGACY_BACKDROP_MAP[rawId] || rawId;
    return BOARD_BACKDROPS.some((b) => b.id === mapped) ? mapped : "aurora_studio";
}

function normalizeBoardObj(b, bIdx = 0) {
    const ownerUid = String(b.ownerUid || state.userId || "local");
    const rawMems = Array.isArray(b.memberUids) ? b.memberUids.filter(Boolean) : [ownerUid];
    const memberUids = Array.from(new Set([ownerUid, ...rawMems]));
    return {
        ...b,
        id: String(b.id || `board_${bIdx}`),
        legacyBoardId: b.legacyBoardId ? String(b.legacyBoardId) : "",
        _isVirtual: Boolean(b._isVirtual),
        _storage: b._storage || "workBoards",
        name: String(b.name || "Untitled Board"),
        backdrop: normalizeBackdropId(b.backdrop),
        ownerUid,
        memberUids,
        labels: Array.isArray(b.labels) ? b.labels.map((lb) => ({ ...lb })) : getStarterLabelsList(),
        customMembers: Array.isArray(b.customMembers) ? b.customMembers.map((m) => ({ ...m })) : [],
        lists: Array.isArray(b.lists) && b.lists.length > 0
            ? b.lists.map((l, lIdx) => ({
                id: String(l.id || `list_${lIdx}`),
                label: String(l.label || "Untitled List"),
                color: LIST_COLOR_THEMES.some((t) => t.id === l.color) ? l.color : "neutral",
                collapsed: Boolean(l.collapsed)
            }))
            : [{ id: `list_${Date.now().toString(36)}`, label: "To Do", color: "neutral", collapsed: false }]
    };
}

export function getBoardsData() {
    const raw = Array.isArray(state.workBoards) ? state.workBoards : [];
    if (raw.length > 0) {
        return raw.map((b, idx) => normalizeBoardObj(b, idx));
    }

    const legacyBoards = getLegacySavedBoardsFromPrefs();
    if (legacyBoards.length > 0) {
        const uid = state.userId || "local";
        return legacyBoards.map((b, idx) => normalizeBoardObj({
            ...b,
            id: String(b.id || `board_${idx}`),
            legacyBoardId: String(b.id || `board_${idx}`),
            _isVirtual: true,
            _storage: "workBoards",
            ownerUid: uid,
            memberUids: [uid],
            labels: Array.isArray(b.labels) ? b.labels : getStarterLabelsList(),
            customMembers: Array.isArray(b.customMembers)
                ? b.customMembers
                : (Array.isArray(state.userPrefs?.workBoardMembers) ? state.userPrefs.workBoardMembers : [])
        }, idx));
    }

    return [buildVirtualStarterBoard()];
}

export function getActiveBoard(boards) {
    const list = Array.isArray(boards) && boards.length > 0 ? boards : getBoardsData();
    const preferredId = workStore.activeBoardId || state.userPrefs?.workActiveBoardId || "";
    const match = list.find((b) => b.id === preferredId)
        || list.find((b) => b.legacyBoardId && b.legacyBoardId === preferredId)
        || list[0];
    workStore.activeBoardId = match.id;
    return match;
}

export function isBoardOwner(board) {
    if (!board || !state.userId) return true;
    return !board.ownerUid || board.ownerUid === state.userId;
}

export function isBoardShared(board) {
    return Array.isArray(board?.memberUids) && board.memberUids.length > 1;
}

function canOwnLegacyRecord(item, uid) {
    if (!item || !uid) return false;
    const owner = item.ownerUid || item.createdBy || "";
    if (owner) return owner === uid;
    return state.currentRole === "owner";
}

function stripInternalDocFields(item) {
    const clean = { ...item };
    delete clean.id;
    delete clean._storage;
    return clean;
}

async function runLegacyWorkMigration() {
    if (legacyMigrationInFlight || !state.userId || !state.householdId) return;
    const uid = state.userId;
    const hid = state.householdId;

    const legacyBoards = getLegacySavedBoardsFromPrefs();
    const legacySchoolWork = (state.schoolWork || []).filter((item) =>
        item._storage === "household"
        && canOwnLegacyRecord(item, uid)
        && (
            ["work_project", "work_deadline", "work_goal", "work_gear"].includes(item.kind)
            || isWorkScheduleBlock(item)
        )
    );
    const legacyProjects = legacySchoolWork.filter((i) => i.kind === "work_project");
    const legacyPersonalSW = legacySchoolWork.filter((i) => i.kind !== "work_project");
    const legacyTimeLogs = (state.extras || []).filter((item) =>
        item._storage === "household"
        && item.moduleType === "time_tracker"
        && canOwnLegacyRecord(item, uid)
    );

    const needsBoardMigration = legacyBoards.length > 0 || (legacyProjects.length > 0 && state.workBoards.length === 0);
    const hasAnything = needsBoardMigration || legacyProjects.length > 0 || legacyPersonalSW.length > 0 || legacyTimeLogs.length > 0;
    if (!hasAnything) return;

    legacyMigrationInFlight = true;
    let migratedBoardsCount = 0;
    let migratedItemsCount = 0;

    try {
        const legacyIdToNewBoard = new Map();
        (state.workBoards || []).forEach((b) => {
            if (b.legacyBoardId) legacyIdToNewBoard.set(b.legacyBoardId, b);
            legacyIdToNewBoard.set(b.id, b);
        });

        if (needsBoardMigration) {
            const boardsToSeed = legacyBoards.length > 0 ? legacyBoards : [buildVirtualStarterBoard()];
            const starterLabels = getStarterLabelsList();
            const starterMembers = Array.isArray(state.userPrefs?.workBoardMembers)
                ? state.userPrefs.workBoardMembers.map((m) => ({ ...m }))
                : [];

            for (let i = 0; i < boardsToSeed.length; i++) {
                const rawB = boardsToSeed[i];
                const oldId = String(rawB.id || `board_${i}`);
                if (legacyIdToNewBoard.has(oldId)) continue;

                const cleanSuffix = oldId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || `b${i}`;
                const targetBoardId = `wb_${uid.slice(0, 8)}_${cleanSuffix}`;
                const payload = {
                    name: String(rawB.name || "Workspace Board"),
                    backdrop: normalizeBackdropId(rawB.backdrop),
                    legacyBoardId: oldId,
                    ownerUid: uid,
                    memberUids: [uid],
                    lists: Array.isArray(rawB.lists) && rawB.lists.length > 0
                        ? rawB.lists.map((l, lIdx) => ({
                            id: String(l.id || `list_${lIdx}`),
                            label: String(l.label || "List"),
                            color: LIST_COLOR_THEMES.some((t) => t.id === l.color) ? l.color : "neutral",
                            collapsed: Boolean(l.collapsed)
                        }))
                        : buildVirtualStarterBoard().lists,
                    labels: Array.isArray(rawB.labels) && rawB.labels.length > 0 ? rawB.labels : starterLabels,
                    customMembers: Array.isArray(rawB.customMembers) && rawB.customMembers.length > 0 ? rawB.customMembers : starterMembers,
                    createdBy: uid,
                    createdAtMs: Date.now() + i,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                };

                try {
                    await setDoc(householdDocRef(hid, "workBoards", targetBoardId), payload);
                    const createdObj = normalizeBoardObj({ ...payload, id: targetBoardId, _isVirtual: false, _storage: "workBoards" });
                    legacyIdToNewBoard.set(oldId, createdObj);
                    legacyIdToNewBoard.set(targetBoardId, createdObj);
                    migratedBoardsCount++;
                } catch (err) {
                    console.warn("Work board migration skipped for", oldId, err);
                }
            }

            const prefActiveOld = state.userPrefs?.workActiveBoardId || "";
            const mappedActive = legacyIdToNewBoard.get(prefActiveOld) || Array.from(legacyIdToNewBoard.values())[0] || null;
            if (mappedActive) {
                workStore.activeBoardId = mappedActive.id;
            }
            await saveUserPrefs({
                workBoardsMigrated: true,
                ...(mappedActive ? { workActiveBoardId: mappedActive.id } : {})
            });
        }

        const fallbackBoard = Array.from(legacyIdToNewBoard.values())[0]
            || (state.workBoards || [])[0]
            || null;

        const personalProfileId = getPersonalWorkProfileId();
        const existingWorkItemIds = new Set(
            (state.schoolWork || []).filter((x) => x._storage === "workItems").map((x) => x.id)
        );

        for (const card of legacyProjects) {
            try {
                const targetBoard = legacyIdToNewBoard.get(card.boardId) || fallbackBoard;
                if (!targetBoard) continue;
                const ownerUid = targetBoard.ownerUid || uid;
                const memberUids = Array.from(new Set([ownerUid, uid, ...(targetBoard.memberUids || [])].filter(Boolean)));
                if (!existingWorkItemIds.has(card.id)) {
                    const cleanCard = stripInternalDocFields(card);
                    await setDoc(householdDocRef(hid, "workItems", card.id), {
                        ...cleanCard,
                        kind: "work_project",
                        boardId: targetBoard.id,
                        sharedBoardId: targetBoard.id,
                        sharedBoardName: targetBoard.name,
                        ownerUid,
                        memberUids,
                        isPrivate: memberUids.length <= 1,
                        profileId: personalProfileId,
                        createdBy: uid,
                        updatedAt: serverTimestamp()
                    });
                }
                await deleteDoc(householdDocRef(hid, "schoolWork", card.id));
                migratedItemsCount++;
            } catch (err) {
                console.warn("Work card migration skipped for", card.id, err);
            }
        }

        const existingPrivateSWIds = new Set(
            (state.schoolWork || []).filter((x) => x._storage === "private").map((x) => x.id)
        );
        for (const item of legacyPersonalSW) {
            try {
                if (!existingPrivateSWIds.has(item.id)) {
                    const cleanItem = stripInternalDocFields(item);
                    await setDoc(privateDocRef(uid, "schoolWork", item.id), {
                        ...cleanItem,
                        profileId: personalProfileId,
                        ownerUid: uid,
                        isPrivate: true,
                        createdBy: uid,
                        updatedAt: serverTimestamp()
                    });
                }
                await deleteDoc(householdDocRef(hid, "schoolWork", item.id));
                migratedItemsCount++;
            } catch (err) {
                console.warn("Personal work item migration skipped for", item.id, err);
            }
        }

        const existingPrivateExtraIds = new Set(
            (state.extras || []).filter((x) => x._storage === "private").map((x) => x.id)
        );
        for (const log of legacyTimeLogs) {
            try {
                if (!existingPrivateExtraIds.has(log.id)) {
                    const cleanLog = stripInternalDocFields(log);
                    await setDoc(privateDocRef(uid, "extras", log.id), {
                        ...cleanLog,
                        profileId: personalProfileId,
                        ownerUid: uid,
                        isPrivate: true,
                        createdBy: uid,
                        updatedAt: serverTimestamp()
                    });
                }
                await deleteDoc(householdDocRef(hid, "extras", log.id));
                migratedItemsCount++;
            } catch (err) {
                console.warn("Time log migration skipped for", log.id, err);
            }
        }

        if (migratedBoardsCount > 0 || migratedItemsCount > 0) {
            showToast("Restored your Work board & moved your items to your private vault 🔒", "success");
        }
    } finally {
        legacyMigrationInFlight = false;
    }
}

function scheduleLegacyWorkMigration() {
    if (!state.userId || !state.householdId || legacyMigrationInFlight) return;

    const uid = state.userId;
    const legacyBoards = getLegacySavedBoardsFromPrefs();
    const hasLegacySW = (state.schoolWork || []).some((item) =>
        item._storage === "household"
        && canOwnLegacyRecord(item, uid)
        && (
            ["work_project", "work_deadline", "work_goal", "work_gear"].includes(item.kind)
            || isWorkScheduleBlock(item)
        )
    );
    const hasLegacyTT = (state.extras || []).some((item) =>
        item._storage === "household"
        && item.moduleType === "time_tracker"
        && canOwnLegacyRecord(item, uid)
    );

    if (legacyBoards.length === 0 && !hasLegacySW && !hasLegacyTT) return;

    const attemptSig = `${uid}_${state.householdId}_${legacyBoards.length}_${hasLegacySW}_${hasLegacyTT}`;
    if (legacyMigrationAttemptedKey === attemptSig) return;
    legacyMigrationAttemptedKey = attemptSig;

    if (legacyMigrationTimer) clearTimeout(legacyMigrationTimer);
    legacyMigrationTimer = setTimeout(() => {
        runLegacyWorkMigration();
    }, 500);
}

export async function ensureBoardPersisted(board) {
    if (!board || !state.householdId || !state.userId) return board;
    if (!board._isVirtual) return board;

    const uid = state.userId;
    const existingMatch = (state.workBoards || []).find((b) =>
        b.id === board.id || (board.legacyBoardId && b.legacyBoardId === board.legacyBoardId)
    );
    if (existingMatch) {
        return normalizeBoardObj(existingMatch);
    }

    const oldId = String(board.legacyBoardId || board.id || "board_main");
    const cleanSuffix = oldId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "main";
    const targetId = `wb_${uid.slice(0, 8)}_${cleanSuffix}`;

    const payload = {
        name: board.name || "My Work Board",
        backdrop: normalizeBackdropId(board.backdrop),
        legacyBoardId: oldId,
        ownerUid: uid,
        memberUids: [uid],
        lists: board.lists || [],
        labels: board.labels || getStarterLabelsList(),
        customMembers: board.customMembers || [],
        createdBy: uid,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };

    await setDoc(householdDocRef(state.householdId, "workBoards", targetId), payload);
    const persisted = normalizeBoardObj({ ...payload, id: targetId, _isVirtual: false, _storage: "workBoards" });
    workStore.activeBoardId = persisted.id;
    await saveUserPrefs({ workActiveBoardId: persisted.id, workBoardsMigrated: true });
    return persisted;
}

export async function createWorkBoardDoc({ name, backdrop = "aurora_studio", memberUids = null, lists = null } = {}) {
    if (!state.householdId || !state.userId) return null;
    const uid = state.userId;
    const cleanMembers = Array.from(new Set([uid, ...(Array.isArray(memberUids) ? memberUids : [])]));
    const defaultLists = Array.isArray(lists) && lists.length > 0 ? lists : [
        { id: `list_${Date.now().toString(36)}_1`, label: "To Do", color: "neutral", collapsed: false },
        { id: `list_${Date.now().toString(36)}_2`, label: "Doing", color: "purple",  collapsed: false },
        { id: `list_${Date.now().toString(36)}_3`, label: "Done",  color: "green",   collapsed: false }
    ];

    const payload = {
        name: String(name || "New Board").trim(),
        backdrop: normalizeBackdropId(backdrop),
        ownerUid: uid,
        memberUids: cleanMembers,
        lists: defaultLists,
        labels: getStarterLabelsList(),
        customMembers: [],
        createdBy: uid,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };

    const ref = await addDoc(householdCol(state.householdId, "workBoards"), payload);
    workStore.activeBoardId = ref.id;
    await saveUserPrefs({ workActiveBoardId: ref.id });
    return normalizeBoardObj({ ...payload, id: ref.id, _isVirtual: false, _storage: "workBoards" });
}

export async function updateWorkBoardDoc(board, patch = {}) {
    if (!board || !state.householdId) return board;
    const persisted = await ensureBoardPersisted(board);
    await updateDoc(householdDocRef(state.householdId, "workBoards", persisted.id), {
        ...patch,
        updatedAt: serverTimestamp()
    });
    return normalizeBoardObj({ ...persisted, ...patch });
}

export async function deleteWorkBoardDoc(board) {
    if (!board || !state.householdId || board._isVirtual) return;
    const linkedItems = (state.schoolWork || []).filter((i) => i._storage === "workItems" && i.boardId === board.id);
    await Promise.all(
        linkedItems.map((item) => {
            const ref = resolveSchoolWorkDocRef(item);
            return ref ? deleteDoc(ref).catch(() => {}) : Promise.resolve();
        })
    );
    await deleteDoc(householdDocRef(state.householdId, "workBoards", board.id));
}

export async function syncBoardTeamMembership(board, invitedUids = []) {
    if (!board || !state.householdId || !state.userId) return board;
    const persisted = await ensureBoardPersisted(board);
    const ownerUid = persisted.ownerUid || state.userId;
    const nextMemberUids = Array.from(new Set([ownerUid, ...(Array.isArray(invitedUids) ? invitedUids.filter(Boolean) : [])]));

    await updateDoc(householdDocRef(state.householdId, "workBoards", persisted.id), {
        memberUids: nextMemberUids,
        updatedAt: serverTimestamp()
    });

    const boardItems = (state.schoolWork || []).filter((item) =>
        item._storage === "workItems"
        && (item.boardId === persisted.id || item.sharedBoardId === persisted.id)
    );

    if (boardItems.length > 0) {
        await Promise.all(
            boardItems.map((item) =>
                updateDoc(householdDocRef(state.householdId, "workItems", item.id), {
                    memberUids: nextMemberUids,
                    updatedAt: serverTimestamp()
                })
            )
        );
    }

    return normalizeBoardObj({ ...persisted, memberUids: nextMemberUids });
}

export function getHouseholdAccountsForInvite() {
    const roles = state.household?.memberRoles || {};
    const names = state.household?.memberNames || {};
    const profiles = state.profiles || [];

    return Object.entries(roles).map(([uid, role], idx) => {
        const linkedProf = profiles.find((p) => p.linkedUid === uid) || null;
        const name = linkedProf?.name || names[uid] || (uid === state.userId ? "Me" : `Member (${uid.slice(0, 6)})`);
        return {
            uid,
            role: String(role || "member"),
            name,
            profileId: linkedProf?.id || "",
            avatar: linkedProf?.avatar || TEAM_AVATAR_CHOICES[idx % TEAM_AVATAR_CHOICES.length],
            photoUrl: linkedProf?.photoUrl || "",
            color: linkedProf?.color || COLOR_SWATCHES[idx % COLOR_SWATCHES.length],
            isSelf: uid === state.userId
        };
    }).sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.name.localeCompare(b.name));
}

export function getListColorTheme(colorId) {
    return LIST_COLOR_THEMES.find((t) => t.id === colorId) || LIST_COLOR_THEMES[0];
}

export function getBoardBackdropMeta(backdropId) {
    const cleanId = normalizeBackdropId(backdropId);
    return BOARD_BACKDROPS.find((b) => b.id === cleanId) || BOARD_BACKDROPS[0];
}

export function resolveCardCoverVisual(card) {
    const rawCover = String(card?.coverColor || "").trim();
    if (!rawCover) return null;

    const preset = CARD_COVER_PRESETS.find((p) => p.id === rawCover);
    const patternObj = CARD_COVER_PATTERNS.find((p) => p.id === (card?.coverPattern || "none")) || CARD_COVER_PATTERNS[0];
    const mode = card?.coverMode === "full" ? "full" : "banner";

    if (preset) {
        return {
            id: preset.id,
            css: preset.css,
            tintLight: preset.tintLight,
            tintDark: preset.tintDark,
            border: preset.border,
            patternCls: patternObj.cls,
            mode
        };
    }

    return {
        id: rawCover,
        css: rawCover,
        tintLight: `linear-gradient(155deg, ${rawCover}24, rgba(255,255,255,0.92))`,
        tintDark:  `linear-gradient(155deg, ${rawCover}30, rgba(18,24,38,0.90))`,
        border: `${rawCover}88`,
        patternCls: patternObj.cls,
        mode
    };
}

// Unified Editable & Deletable Labels Store (Board-Scoped + Personal Fallback)
export function getAllCardLabels(board = null) {
    const source = Array.isArray(board?.labels)
        ? board.labels
        : getStarterLabelsList();

    return source
        .filter((lb) => lb && lb.id && lb.label)
        .map((lb) => ({
            id: String(lb.id),
            label: String(lb.label),
            color: String(lb.color || "#6366f1")
        }));
}

export async function saveCardLabels(nextLabels, board = null) {
    const clean = (Array.isArray(nextLabels) ? nextLabels : [])
        .filter((lb) => lb && lb.id && String(lb.label || "").trim())
        .map((lb) => ({
            id: String(lb.id),
            label: String(lb.label).trim(),
            color: String(lb.color || "#6366f1")
        }));

    if (board && state.householdId) {
        await updateWorkBoardDoc(board, { labels: clean });
    }
    if (!board || isBoardOwner(board)) {
        await saveUserPrefs({ workLabelsCatalog: clean });
    }
}

export function getPriorityMeta(priorityId) {
    return PRIORITY_OPTIONS.find((p) => p.id === priorityId) || PRIORITY_OPTIONS[0];
}

export function getWorkScheduleTypes() {
    const custom = Array.isArray(state.userPrefs?.workScheduleTypes) ? state.userPrefs.workScheduleTypes : [];
    const seen = new Set();
    const out = [];
    [...DEFAULT_WORKSTREAMS, ...custom].forEach((t) => {
        if (!t || !t.id || seen.has(t.id)) return;
        seen.add(t.id);
        out.push({
            id: String(t.id),
            label: String(t.label || "Workstream"),
            icon: String(t.icon || "💼"),
            color: String(t.color || "#0d9488"),
            isCustom: !DEFAULT_WORKSTREAMS.some((d) => d.id === t.id)
        });
    });
    return out;
}

export function getWorkScheduleStatuses() {
    const custom = Array.isArray(state.userPrefs?.workScheduleStatuses) ? state.userPrefs.workScheduleStatuses : [];
    const seen = new Set();
    const out = [];
    [...DEFAULT_SCHEDULE_STATUSES, ...custom].forEach((s) => {
        if (!s || !s.id || seen.has(s.id)) return;
        seen.add(s.id);
        out.push({
            id: String(s.id),
            label: String(s.label || "Status"),
            icon: String(s.icon || "✨"),
            color: String(s.color || "#6366f1"),
            isCustom: !DEFAULT_SCHEDULE_STATUSES.some((d) => d.id === s.id)
        });
    });
    return out;
}

export function getWeeklyTargetHours() {
    const direct = Number(state.userPrefs?.workWeeklyTargetHours);
    return direct > 0 ? direct : 40;
}

export function resolveWorkstreamMeta(block, allTypes) {
    const key = String(block?.workstream || block?.shiftMode || (block?.scheduleType === "meeting" ? "client" : "office"));
    return allTypes.find((t) => t.id === key) || allTypes[0] || DEFAULT_WORKSTREAMS[0];
}

export function resolveStatusMeta(block, allStatuses) {
    const key = String(block?.status || "scheduled");
    return allStatuses.find((s) => s.id === key) || allStatuses[0] || DEFAULT_SCHEDULE_STATUSES[0];
}

export function getShiftDays(block) {
    if (Array.isArray(block?.daysOfWeek) && block.daysOfWeek.length > 0) {
        return block.daysOfWeek.filter((d) => WEEKDAYS.includes(d));
    }
    return block?.dayOfWeek && WEEKDAYS.includes(block.dayOfWeek) ? [block.dayOfWeek] : [];
}

// ============================================================================
// CHECKLISTS, LINKS, ACTIVITY & LIVE SCHEDULE SESSION HELPERS
// ============================================================================

export function getCardChecklists(card) {
    if (Array.isArray(card?.checklists) && card.checklists.length > 0) {
        return card.checklists.map((cl, idx) => ({
            id: String(cl.id || `cl_${idx}`),
            title: String(cl.title || "Checklist"),
            hideCompleted: Boolean(cl.hideCompleted),
            items: Array.isArray(cl.items)
                ? cl.items.map((it, i) => ({
                    id: String(it.id || `ci_${idx}_${i}`),
                    title: String(it.title || ""),
                    done: Boolean(it.done)
                }))
                : []
        }));
    }
    if (Array.isArray(card?.checklist) && card.checklist.length > 0) {
        return [{
            id: "cl_legacy",
            title: "Checklist",
            hideCompleted: false,
            items: card.checklist.map((it, i) => ({
                id: `ci_legacy_${i}`,
                title: String(it.title || ""),
                done: Boolean(it.done)
            }))
        }];
    }
    return [];
}

export function getCardChecklistStats(card) {
    const lists = getCardChecklists(card);
    let total = 0;
    let done = 0;
    lists.forEach((cl) => {
        cl.items.forEach((it) => {
            total++;
            if (it.done) done++;
        });
    });
    const pct = total > 0 ? Math.round((done / total) * 100) : (card?.completed ? 100 : 0);
    return { total, done, pct, allDone: total > 0 && done === total };
}

export function getCardNextChecklistItem(card) {
    const lists = getCardChecklists(card);
    for (const cl of lists) {
        for (const it of cl.items) {
            if (!it.done && it.title) {
                return { checklistTitle: cl.title, title: it.title };
            }
        }
    }
    return null;
}

export function getCardLinks(card) {
    if (Array.isArray(card?.links)) {
        return card.links
            .filter((lk) => lk && lk.url)
            .map((lk, idx) => ({
                id: String(lk.id || `lk_${idx}`),
                title: String(lk.title || lk.url),
                url: String(lk.url),
                addedAt: lk.addedAt || ""
            }));
    }
    if (card?.link) {
        return [{ id: "lk_legacy", title: card.link, url: card.link, addedAt: "" }];
    }
    return [];
}

export function getCardActivity(card) {
    return Array.isArray(card?.activity) ? card.activity : [];
}

export function getCardWorkStats(card, timeLogs = [], workSchedule = []) {
    const key = String(card?.title || "").trim().toLowerCase();
    const trackedMins = (timeLogs || [])
        .filter((l) => (l.projectId && l.projectId === card.id) || (key && `${l.title || ""}`.toLowerCase().includes(key)))
        .reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const linkedSessions = (workSchedule || []).filter((s) =>
        (s.projectId && s.projectId === card.id)
        || (key && String(s.projectName || "").trim().toLowerCase() === key)
    );
    const estHours = Math.max(0, Number(card?.estimatedHours) || 0);
    const trackedHours = Math.round((trackedMins / 60) * 10) / 10;
    const budgetPct = estHours > 0 ? Math.min(100, Math.round((trackedHours / estHours) * 100)) : 0;
    const overBudget = estHours > 0 && trackedHours > estHours;

    return {
        trackedMins,
        trackedHours,
        estHours,
        budgetPct,
        overBudget,
        linkedSessions,
        schedCount: linkedSessions.length
    };
}

export function isVideoCallLocation(rawLoc) {
    const clean = String(rawLoc || "").trim();
    if (!clean) return false;
    return /zoom\.us|meet\.google\.com|teams\.microsoft\.com|webex\.com|whereby\.com|facetime\.apple\.com|discord\.gg/i.test(clean);
}

export function getSessionTimingState(block) {
    const dur = calcTimeRangeDuration(block?.startTime, block?.endTime);
    const durMins = dur.valid ? dur.mins : 0;
    const isCompleted = Boolean(block?.completed || block?.status === "completed");

    if (isCompleted) {
        return { state: "completed", label: "✓ Completed", pct: 100, isLive: false, isCompleted: true, durMins };
    }
    if (block?.status === "cancelled") {
        return { state: "cancelled", label: "⛔ Cancelled", pct: 0, isLive: false, isCompleted: false, durMins };
    }

    const statusFallbackPct = block?.status === "in_progress"
        ? 62
        : (block?.status === "waiting_client" || block?.status === "waiting_city")
            ? 75
            : block?.status === "confirmed"
                ? 36
                : 18;

    const todayISO = getTodayISO();
    const blockIso = String(block?.dueDate || "").slice(0, 10);
    const startMins = parseTimeToMins(block?.startTime);

    if (blockIso === todayISO && startMins !== null) {
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();
        const endMins = dur.valid ? startMins + dur.mins : startMins + 60;

        if (nowMins >= startMins && nowMins < endMins) {
            const minsLeft = Math.max(1, endMins - nowMins);
            const pct = Math.max(10, Math.min(96, Math.round(((nowMins - startMins) / Math.max(1, endMins - startMins)) * 100)));
            return {
                state: "live",
                label: `● Happening Now (${fmtDurationHuman(minsLeft)} left)`,
                pct,
                isLive: true,
                isCompleted: false,
                minsLeft,
                durMins
            };
        }
        if (nowMins < startMins) {
            const minsUntil = startMins - nowMins;
            return {
                state: "upcoming",
                label: `⏳ Starts in ${fmtDurationHuman(minsUntil)}`,
                pct: statusFallbackPct,
                isLive: false,
                isCompleted: false,
                minsUntil,
                durMins
            };
        }
        return {
            state: "past",
            label: "✨ Session Ended • Wrap Up",
            pct: 86,
            isLive: false,
            isCompleted: false,
            durMins
        };
    }

    if (blockIso && blockIso > todayISO) {
        const d1 = isoToLocalDate(todayISO);
        const d2 = isoToLocalDate(blockIso);
        const daysUntil = Math.round((d2 - d1) / 86400000);
        return {
            state: "upcoming",
            label: daysUntil === 1 ? "✨ Tomorrow" : `🗓️ In ${daysUntil}d`,
            pct: statusFallbackPct,
            isLive: false,
            isCompleted: false,
            durMins
        };
    }

    if (blockIso && blockIso < todayISO) {
        return {
            state: "past",
            label: "⏱️ Past Session • Wrap Up",
            pct: 80,
            isLive: false,
            isCompleted: false,
            durMins
        };
    }

    return { state: "scheduled", label: "🗓️ Scheduled", pct: statusFallbackPct, isLive: false, isCompleted: false, durMins };
}

export function getBoardMembers(board = null) {
    const accounts = getHouseholdAccountsForInvite();
    const allowedUids = new Set(
        Array.isArray(board?.memberUids) && board.memberUids.length > 0
            ? board.memberUids
            : [state.userId].filter(Boolean)
    );

    const seen = new Set();
    const out = [];

    accounts.forEach((acc) => {
        if (!allowedUids.has(acc.uid)) return;
        const memberId = acc.profileId || `uid_${acc.uid}`;
        if (seen.has(memberId)) return;
        seen.add(memberId);
        out.push({
            id: memberId,
            uid: acc.uid,
            name: acc.name,
            avatar: acc.avatar,
            photoUrl: acc.photoUrl,
            color: acc.color,
            isAccountMember: true,
            isOwner: board ? acc.uid === board.ownerUid : acc.isSelf,
            isCustom: false
        });
    });

    const boardCustom = Array.isArray(board?.customMembers) ? board.customMembers : [];
    const prefCustom = (!board || isBoardOwner(board)) && Array.isArray(state.userPrefs?.workBoardMembers)
        ? state.userPrefs.workBoardMembers
        : [];

    [...boardCustom, ...prefCustom].forEach((m, idx) => {
        if (!m || !m.id || seen.has(m.id)) return;
        seen.add(m.id);
        out.push({
            id: String(m.id),
            uid: "",
            name: String(m.name || "Teammate").trim(),
            avatar: m.avatar || TEAM_AVATAR_CHOICES[(idx + 4) % TEAM_AVATAR_CHOICES.length],
            photoUrl: m.photoUrl || "",
            color: String(m.color || COLOR_SWATCHES[(idx + 3) % COLOR_SWATCHES.length]),
            isAccountMember: false,
            isOwner: false,
            isCustom: true
        });
    });

    return out;
}

export function getCurrentActorMeta() {
    const linked = (state.profiles || []).find((p) => p.linkedUid === state.userId)
        || (state.activeProfileId && state.activeProfileId !== "all" ? getProfileById(state.activeProfileId) : null)
        || state.profiles?.[0]
        || null;
    const name = linked?.name
        || state.user?.displayName
        || "Me";
    return {
        uid: state.userId || "local",
        name,
        avatar: linked?.avatar || "🐻",
        photoUrl: linked?.photoUrl || "",
        color: linked?.color || "#6366f1"
    };
}

export function createActivityEntry(type, text, extra = {}) {
    const actor = getCurrentActorMeta();
    return {
        id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        type, // 'comment' | 'system'
        authorName: actor.name,
        authorAvatar: actor.avatar,
        authorPhotoUrl: actor.photoUrl,
        authorColor: actor.color,
        authorUid: actor.uid,
        text: String(text || ""),
        replyTo: extra.replyTo || "",
        createdAt: new Date().toISOString()
    };
}

export function formatRelativeTime(isoStr) {
    if (!isoStr) return "";
    const ts = Date.parse(isoStr);
    if (Number.isNaN(ts)) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 45) return "just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    const dt = new Date(ts);
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
        + ", "
        + dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// ============================================================================
// GENERAL DATE, TIME & FORMATTING HELPERS
// ============================================================================

export function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

export function safeHref(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
}

export function pad2(n) {
    return String(n).padStart(2, "0");
}

export function fmtHHMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(r)}`;
}

export function fmtDurationHuman(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function fmtDecimalHours(mins) {
    return `${(Math.max(0, Number(mins) || 0) / 60).toFixed(2)}h`;
}

export function dateObjToISO(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isoToLocalDate(iso) {
    const parts = String(iso || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function getWeekdayNameFromISO(iso) {
    const dt = isoToLocalDate(iso);
    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dt.getDay()] || "Monday";
}

export function getOffsetDateISO(daysAgo = 0) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return dateObjToISO(d);
}

export function getNowHHMM() {
    const now = new Date();
    return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function parseTimeToMins(hhmm) {
    if (!hhmm || typeof hhmm !== "string" || !hhmm.includes(":")) return null;
    const [hStr, mStr] = hhmm.split(":");
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
}

export function minsToHHMM(totalMins) {
    const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
}

export function calcTimeRangeDuration(startHHMM, endHHMM) {
    const s = parseTimeToMins(startHHMM);
    const e = parseTimeToMins(endHHMM);
    if (s === null || e === null || e === s) return { mins: 0, overnight: false, valid: false };
    if (e > s) return { mins: e - s, overnight: false, valid: true };
    return { mins: (1440 - s) + e, overnight: true, valid: true };
}

export function ensureDefaultManualTimes() {
    if (!workStore.ttManualStartTime || !workStore.ttManualEndTime) {
        const now = new Date();
        const rounded = Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
        const endMins = rounded >= 60 ? rounded : 600;
        workStore.ttManualStartTime = minsToHHMM(Math.max(0, endMins - 60));
        workStore.ttManualEndTime = minsToHHMM(endMins);
    }
}

export function getWeekDaysForOffset(weekOffset = 0) {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMonday + (weekOffset * 7));
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const fullNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    return labels.map((shortLabel, idx) => {
        const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
        const iso = dateObjToISO(d);
        return {
            shortLabel,
            fullDay: fullNames[idx],
            dayNum: d.getDate(),
            monthShort: d.toLocaleDateString(undefined, { month: "short" }),
            iso,
            isToday: iso === getTodayISO()
        };
    });
}

export function formatWeekSpanLabel(weekDays) {
    if (!weekDays || weekDays.length < 7) return "";
    const first = isoToLocalDate(weekDays[0].iso);
    const last = isoToLocalDate(weekDays[6].iso);
    const opts = { month: "short", day: "numeric" };
    return `${first.toLocaleDateString(undefined, opts)} – ${last.toLocaleDateString(undefined, opts)}`;
}

export function computeScopedDates(scopeMode, pickedWeekdaysSet, { singleDate = "", customStart = "", customEnd = "", currentWeekOffset = 0 } = {}) {
    if (scopeMode === "single_day") {
        return singleDate ? [singleDate] : [getTodayISO()];
    }

    let startDt;
    let endDt;
    if (scopeMode === "this_week") {
        const wk = getWeekDaysForOffset(currentWeekOffset);
        startDt = isoToLocalDate(wk[0].iso);
        endDt = isoToLocalDate(wk[6].iso);
    } else if (scopeMode === "next_week") {
        const wk = getWeekDaysForOffset(currentWeekOffset + 1);
        startDt = isoToLocalDate(wk[0].iso);
        endDt = isoToLocalDate(wk[6].iso);
    } else if (scopeMode === "this_month") {
        const ref = isoToLocalDate(getWeekDaysForOffset(currentWeekOffset)[0].iso);
        const todayDt = isoToLocalDate(getTodayISO());
        const monthStart = new Date(ref.getFullYear(), ref.getMonth(), 1);
        startDt = (todayDt.getFullYear() === ref.getFullYear() && todayDt.getMonth() === ref.getMonth()) ? todayDt : monthStart;
        endDt = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    } else {
        if (!customStart) return [];
        startDt = isoToLocalDate(customStart);
        endDt = isoToLocalDate(customEnd && customEnd >= customStart ? customEnd : customStart);
    }

    const dates = [];
    const cursor = new Date(startDt);
    let guard = 0;
    while (cursor <= endDt && guard < 62) {
        const iso = dateObjToISO(cursor);
        const dayName = getWeekdayNameFromISO(iso);
        if (pickedWeekdaysSet.has(dayName)) {
            dates.push(iso);
        }
        cursor.setDate(cursor.getDate() + 1);
        guard++;
    }
    return dates;
}

export function getTimeCatMeta(cat) {
    return TIME_CATEGORY_META[cat] || {
        emoji: "⏱️",
        color: "#6366f1",
        bg: "rgba(99, 102, 241, 0.14)",
        border: "rgba(99, 102, 241, 0.38)"
    };
}

export function computeRingOffset(elapsedSec) {
    if (elapsedSec <= 0) return TT_RING_CIRCUMFERENCE;
    const secInMin = elapsedSec % 60;
    const progress = secInMin === 0 ? 1 : secInMin / 60;
    return TT_RING_CIRCUMFERENCE * (1 - progress);
}

export function computeTimeStreak(logs) {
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

export function formatDateGroupHeading(iso) {
    if (iso === getTodayISO()) return "Today";
    if (iso === getOffsetDateISO(1)) return "Yesterday";
    return isoToLocalDate(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export function isWorkScheduleBlock(item) {
    if (item?.kind !== "schedule") return false;
    if (item.scheduleType === "work") return true;
    if (item.scheduleType === "meeting") {
        if (item.meetingScope === "work") return true;
        if (item.meetingScope === "school") return false;
        const hay = `${item.title || ""} ${item.notes || ""} ${item.location || ""}`.toLowerCase();
        return !/parent[\s-]?teacher|iep|school|professor|advisor|office hour|campus|class|tutor/.test(hay);
    }
    return false;
}

export function canDeleteExtra(item) {
    if (item?._storage === "private") return true;
    return isAdultOrCaregiver() || item.createdBy === state.userId;
}

function dedupeByIdPreferringPrivateOrTeam(list = []) {
    const rank = { workItems: 3, private: 2, household: 1 };
    const map = new Map();
    list.forEach((item) => {
        if (!item?.id) return;
        const existing = map.get(item.id);
        if (!existing || (rank[item._storage] || 0) >= (rank[existing._storage] || 0)) {
            map.set(item.id, item);
        }
    });
    return Array.from(map.values());
}

// ============================================================================
// MAIN RENDER ENTRYPOINT (WITH ZERO-JUMP SCROLL PRESERVATION)
// ============================================================================

export function renderWork(container, navigate, { animate = true } = {}) {
    if (!container) return;

    // 1. Capture live scroll positions BEFORE replacing DOM
    captureWorkScrollState(container);
    stopBoardAutoScroll();

    if (state.userPrefs?.workCardDensity === "compact" || state.userPrefs?.workCardDensity === "rich") {
        workStore.cardDensity = state.userPrefs.workCardDensity;
    }
    if (state.userPrefs?.workSchedCardDensity === "compact" || state.userPrefs?.workSchedCardDensity === "rich") {
        workStore.schedCardDensity = state.userPrefs.workSchedCardDensity;
    }
    if (state.userPrefs?.workSchedBackdrop) {
        workStore.schedBackdrop = normalizeBackdropId(state.userPrefs.workSchedBackdrop);
    }

    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;
    const isViewingOtherAccountProfile = Boolean(
        focusedProfile?.linkedUid && state.userId && focusedProfile.linkedUid !== state.userId
    );

    const deepLink = consumePendingDeepLink("work");
    if (deepLink) {
        const sub = deepLink.subtab || "";
        if (sub === "time_tracker" || sub === "timetracker") {
            workStore.activeWorkTab = "timetracker";
            workStore.ttSelectedDayISO = "";
            workStore.ttFilterRange = "all";
            workStore.ttFilterCat = "all";
            workStore.ttHistorySearch = "";
        } else if (sub === "work_project" || sub === "projects") {
            workStore.activeWorkTab = "projects";
        } else if (sub === "work" || sub === "meeting" || sub === "schedule") {
            workStore.activeWorkTab = "schedule";
        } else if (sub === "work_deadline" || sub === "deadlines") {
            workStore.activeWorkTab = "deadlines";
            workStore.showCompletedDeadlines = true;
        } else if (sub === "work_gear" || sub === "work_goal" || sub === "gear") {
            workStore.activeWorkTab = "gear";
        }
    }

    const isSameTabRerender = !animate && workStore.lastRenderedTab === workStore.activeWorkTab;
    workStore.lastRenderedTab = workStore.activeWorkTab;

    const timeLogs = dedupeByIdPreferringPrivateOrTeam(
        filterByActiveProfile(state.extras || []).filter((e) => e.moduleType === "time_tracker")
    ).sort((a, b) =>
        (b.dueDate || "").localeCompare(a.dueDate || "")
        || (b.startTime || "").localeCompare(a.startTime || "")
        || (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );

    const allSW = dedupeByIdPreferringPrivateOrTeam(filterByActiveProfile(state.schoolWork || []));
    const deadlines = allSW.filter((i) => i.kind === "work_deadline");
    const allProjects = allSW.filter((i) => i.kind === "work_project" && !i.archived);
    const workSchedule = allSW.filter(isWorkScheduleBlock);
    const gearItems = allSW.filter((i) => i.kind === "work_gear");
    const workGoals = allSW.filter((i) => i.kind === "work_goal");

    const allUserBoards = getBoardsData();
    const boards = isViewingOtherAccountProfile
        ? allUserBoards.filter((b) => !b._isVirtual && Array.isArray(b.memberUids) && b.memberUids.includes(focusedProfile.linkedUid))
        : allUserBoards;

    const activeBoard = boards.length > 0 ? getActiveBoard(boards) : null;

    const knownBoardIds = new Set();
    allUserBoards.forEach((b) => {
        knownBoardIds.add(b.id);
        if (b.legacyBoardId) knownBoardIds.add(b.legacyBoardId);
    });
    const firstBoardId = allUserBoards[0]?.id || "";

    const boardProjects = activeBoard
        ? allProjects.filter((p) => {
            if (p.boardId === activeBoard.id) return true;
            if (activeBoard.legacyBoardId && p.boardId === activeBoard.legacyBoardId) return true;
            if (activeBoard.id === firstBoardId && (!p.boardId || !knownBoardIds.has(p.boardId))) return true;
            return false;
        })
        : [];

    const cardLabels = getAllCardLabels(activeBoard);
    const boardMembers = getBoardMembers(activeBoard);
    const scheduleTypes = getWorkScheduleTypes();
    const scheduleStatuses = getWorkScheduleStatuses();
    const weeklyTargetHours = getWeeklyTargetHours();

    const weekDays = getWeekDaysForOffset(workStore.ttWeekOffset);
    const schedWeekDays = getWeekDaysForOffset(workStore.schedWeekOffset);
    const weekStartISO = weekDays[0].iso;
    const weekEndISO = weekDays[6].iso;
    const todayISO = getTodayISO();

    const weekLogs = timeLogs.filter((l) => {
        const d = l.dueDate || todayISO;
        return d >= weekStartISO && d <= weekEndISO;
    });
    const weekTotalMins = weekLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBreakMins = weekLogs.reduce((s, l) => s + (Number(l.breakMins) || 0), 0);
    const weekBillableMins = weekLogs.filter((l) => l.billable !== false).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekEarnings = weekLogs
        .filter((l) => l.billable !== false && Number(l.hourlyRate) > 0)
        .reduce((s, l) => s + ((Number(l.durationMins) || 0) / 60) * Number(l.hourlyRate), 0);

    const todayMins = timeLogs.filter((l) => (l.dueDate || todayISO) === todayISO).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const openDeadlines = deadlines.filter((d) => !d.completed);
    const activeProjectsCount = allProjects.filter((p) => !p.completed).length;

    const schedWeekIsoSet = new Set(schedWeekDays.map((d) => d.iso));
    let scheduledWeeklyMins = 0;
    workSchedule.forEach((b) => {
        const calc = calcTimeRangeDuration(b.startTime, b.endTime);
        if (!calc.valid) return;
        if (b.dueDate) {
            if (schedWeekIsoSet.has(String(b.dueDate).slice(0, 10))) scheduledWeeklyMins += calc.mins;
        } else {
            scheduledWeeklyMins += calc.mins * Math.max(1, getShiftDays(b).length);
        }
    });
    const capacityPct = Math.min(100, Math.round((scheduledWeeklyMins / Math.max(60, weeklyTargetHours * 60)) * 100));

    const ctx = {
        animate,
        todayISO,
        focusedProfile,
        isViewingOtherAccountProfile,
        personalProfileId: getPersonalWorkProfileId(),
        allUserBoards,
        boards,
        activeBoard,
        allProjects,
        boardProjects,
        cardLabels,
        boardMembers,
        timeLogs,
        weekLogs,
        weekDays,
        schedWeekDays,
        weekTotalMins,
        weekBreakMins,
        weekBillableMins,
        weekEarnings,
        todayMins,
        deadlines,
        openDeadlines,
        activeProjectsCount,
        workSchedule,
        scheduleTypes,
        scheduleStatuses,
        weeklyTargetHours,
        scheduledWeeklyMins,
        capacityPct,
        schedBackdrop: normalizeBackdropId(workStore.schedBackdrop),
        schedCardDensity: workStore.schedCardDensity,
        workGoals,
        gearItems
    };

    container.innerHTML = renderWorkViewMarkup(ctx);
    bindWorkEvents(container, navigate, ctx);

    // 2. Restore exact horizontal & vertical scroll positions so board never snaps back left
    if (!deepLink?.itemId) {
        restoreWorkScrollState(container, activeBoard, { preserveVertical: isSameTabRerender });
    }

    // 3. Trigger safe one-time migration for any remaining legacy boards/cards/work items
    scheduleLegacyWorkMigration();

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-work-card="${safeId}"]`);
            if (targetEl) highlightTargetElement(targetEl);
        });
    }
}
