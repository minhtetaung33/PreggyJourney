// ============================================================================
// NestKnot — Celebrations & Special Moments Studio (Unified Luminous Edition)
// 4-Phase Realistic 1-Week Visibility • 7 Anniversary Subtypes • Timeline Sync
// 14 Backdrops • 16 Gradients • 8 Patterns • 20 Colors + Wheel • Rich/Compact
// Before (Countdown, Prep, Secret Vault) • During (Takeover, FX, PNG Card)
// After (Post-Event Wrap-Up -> Universal Life Timeline & Memory Lane)
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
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
    formatTime12h,
    formatCurrency,
    getDaysFromToday,
    getNextAnnualDate,
    renderLocationLinkHtml,
    escapeHtml
} from "../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../avatars.js";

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

// ============================================================================
// CONSTANTS: OCCASION TYPES, 7 ANNIVERSARY SUBTYPES, THEMES, LABELS & TEMPLATES
// ============================================================================

export const CELEBRATION_WINDOW_DAYS = 7;

export const CELEBRATION_TYPE_IDS = new Set([
    "anniversary",
    "birthday",
    "family_event",
    "milestone",
    "graduation",
    "holiday"
]);

export const CELEBRATION_CATEGORIES = [
    { id: "anniversary",  label: "Anniversary",         icon: "💖", defaultTheme: "rose_gold",        defaultCover: "rose_quartz",    fx: "hearts",    recurring: "yearly" },
    { id: "birthday",     label: "Birthday",            icon: "🎂", defaultTheme: "kawaii_confetti",  defaultCover: "cotton_candy",   fx: "confetti",  recurring: "yearly" },
    { id: "family_event", label: "Family Event",        icon: "🏡", defaultTheme: "cozy_family",      defaultCover: "aurora_mint",    fx: "confetti",  recurring: "once"   },
    { id: "milestone",    label: "Special Milestone",   icon: "🌟", defaultTheme: "golden_milestone", defaultCover: "golden_honey",   fx: "fireworks", recurring: "once"   },
    { id: "graduation",   label: "Graduation / Win",    icon: "🎓", defaultTheme: "golden_milestone", defaultCover: "champagne_gold", fx: "fireworks", recurring: "once"   },
    { id: "holiday",      label: "Holiday / Tradition", icon: "✨", defaultTheme: "candlelight",      defaultCover: "midnight_galaxy",fx: "fireworks", recurring: "yearly" }
];

export const ANNIVERSARY_SUBTYPES = [
    {
        id: "wedding",
        label: "Wedding Anniversary",
        shortLabel: "Wedding Anniv.",
        icon: "💍",
        defaultCover: "rose_quartz",
        defaultTheme: "rose_gold",
        fx: "hearts",
        useGiftGuide: true,
        timelineArt: "wedding"
    },
    {
        id: "dating",
        label: "Dating / Together Anniversary",
        shortLabel: "Dating Anniv.",
        icon: "💕",
        defaultCover: "sakura_sunset",
        defaultTheme: "rose_gold",
        fx: "hearts",
        useGiftGuide: false,
        timelineArt: "dating"
    },
    {
        id: "engagement",
        label: "Engagement Anniversary",
        shortLabel: "Engagement",
        icon: "💎",
        defaultCover: "cosmic_lavender",
        defaultTheme: "candlelight",
        fx: "hearts",
        useGiftGuide: false,
        timelineArt: "engagement"
    },
    {
        id: "home",
        label: "Home / Move-In Anniversary",
        shortLabel: "Home Anniv.",
        icon: "🏡",
        defaultCover: "matcha_latte",
        defaultTheme: "cozy_family",
        fx: "confetti",
        useGiftGuide: false,
        timelineArt: "home"
    },
    {
        id: "work",
        label: "Work / Career Anniversary",
        shortLabel: "Work Anniv.",
        icon: "💼",
        defaultCover: "ocean_prism",
        defaultTheme: "golden_milestone",
        fx: "fireworks",
        useGiftGuide: false,
        timelineArt: "work"
    },
    {
        id: "pet_gotcha",
        label: "Pet Gotcha Day",
        shortLabel: "Gotcha Day",
        icon: "🐾",
        defaultCover: "peach_sorbet",
        defaultTheme: "kawaii_confetti",
        fx: "confetti",
        useGiftGuide: false,
        timelineArt: "pet"
    },
    {
        id: "custom",
        label: "Custom Anniversary",
        shortLabel: "Anniversary",
        icon: "✨",
        defaultCover: "golden_honey",
        defaultTheme: "golden_milestone",
        fx: "fireworks",
        useGiftGuide: false,
        timelineArt: "milestone"
    }
];

export const CELEBRATION_THEMES = [
    {
        id: "rose_gold",
        label: "Rose Gold Romance",
        icon: "🌹",
        bgCss: "linear-gradient(135deg, #f43f5e 0%, #ec4899 48%, #fb923c 100%)",
        softBg: "linear-gradient(145deg, rgba(244,63,94,0.18), rgba(236,72,153,0.14), rgba(251,146,60,0.12))",
        tintDark: "linear-gradient(155deg, rgba(244,63,94,0.24), rgba(236,72,153,0.18), rgba(28,18,28,0.90))",
        border: "rgba(244,114,182,0.55)",
        accent: "#ec4899",
        canvasStops: ["#be185d", "#ec4899", "#fb7185", "#fdba74"],
        fx: "hearts"
    },
    {
        id: "kawaii_confetti",
        label: "Kawaii Confetti",
        icon: "🎈",
        bgCss: "linear-gradient(135deg, #a855f7 0%, #ec4899 48%, #38bdf8 100%)",
        softBg: "linear-gradient(145deg, rgba(168,85,247,0.18), rgba(236,72,153,0.14), rgba(56,189,248,0.14))",
        tintDark: "linear-gradient(155deg, rgba(168,85,247,0.24), rgba(56,189,248,0.18), rgba(20,22,40,0.90))",
        border: "rgba(192,132,252,0.55)",
        accent: "#a855f7",
        canvasStops: ["#7c3aed", "#ec4899", "#38bdf8", "#fde047"],
        fx: "confetti"
    },
    {
        id: "candlelight",
        label: "Candlelight Evening",
        icon: "🕯️",
        bgCss: "linear-gradient(135deg, #312e81 0%, #6d28d9 52%, #be185d 100%)",
        softBg: "linear-gradient(145deg, rgba(49,46,129,0.24), rgba(109,40,217,0.18), rgba(190,24,93,0.16))",
        tintDark: "linear-gradient(155deg, rgba(79,70,229,0.26), rgba(190,24,93,0.20), rgba(18,18,36,0.92))",
        border: "rgba(139,92,246,0.55)",
        accent: "#8b5cf6",
        canvasStops: ["#1e1b4b", "#4c1d95", "#9d174d", "#f59e0b"],
        fx: "hearts"
    },
    {
        id: "golden_milestone",
        label: "Golden Milestone",
        icon: "✨",
        bgCss: "linear-gradient(135deg, #f59e0b 0%, #eab308 48%, #f97316 100%)",
        softBg: "linear-gradient(145deg, rgba(245,158,11,0.20), rgba(234,179,8,0.16), rgba(249,115,22,0.12))",
        tintDark: "linear-gradient(155deg, rgba(245,158,11,0.24), rgba(249,115,22,0.18), rgba(28,22,18,0.90))",
        border: "rgba(251,191,36,0.55)",
        accent: "#f59e0b",
        canvasStops: ["#92400e", "#d97706", "#f59e0b", "#fef08a"],
        fx: "fireworks"
    },
    {
        id: "cozy_family",
        label: "Cozy Family Glow",
        icon: "🌸",
        bgCss: "linear-gradient(135deg, #14b8a6 0%, #38bdf8 52%, #818cf8 100%)",
        softBg: "linear-gradient(145deg, rgba(20,184,166,0.18), rgba(56,189,248,0.14), rgba(129,140,248,0.14))",
        tintDark: "linear-gradient(155deg, rgba(20,184,166,0.24), rgba(99,102,241,0.18), rgba(16,26,38,0.90))",
        border: "rgba(45,212,191,0.55)",
        accent: "#14b8a6",
        canvasStops: ["#0f766e", "#0ea5e9", "#6366f1", "#a5f3fc"],
        fx: "confetti"
    }
];

export const DEFAULT_CELEBRATION_LABELS = [
    { id: "cel_lbl_surprise", label: "SURPRISE",      color: "#8b5cf6" },
    { id: "cel_lbl_dinner",   label: "DINNER BOOKED", color: "#ec4899" },
    { id: "cel_lbl_gift",     label: "GIFT READY",    color: "#10b981" },
    { id: "cel_lbl_trip",     label: "FAMILY TRIP",   color: "#0ea5e9" },
    { id: "cel_lbl_vip",      label: "BIG MILESTONE", color: "#f59e0b" },
    { id: "cel_lbl_photos",   label: "PHOTO SHOOT",   color: "#f43f5e" }
];

export const ANNIVERSARY_MILESTONES = {
    1:  { traditional: "Paper",            modern: "Clocks",           gem: "Gold",        flower: "Carnation" },
    2:  { traditional: "Cotton",           modern: "China",            gem: "Garnet",      flower: "Cosmos" },
    3:  { traditional: "Leather",          modern: "Crystal / Glass",  gem: "Pearl",       flower: "Sunflower" },
    4:  { traditional: "Fruit & Flowers",  modern: "Appliances",       gem: "Blue Topaz",  flower: "Geranium" },
    5:  { traditional: "Wood",             modern: "Silverware",       gem: "Sapphire",    flower: "Daisy" },
    6:  { traditional: "Candy / Iron",     modern: "Wood",             gem: "Amethyst",    flower: "Calla Lily" },
    7:  { traditional: "Wool / Copper",    modern: "Desk Sets",        gem: "Onyx",        flower: "Freesia" },
    8:  { traditional: "Bronze / Pottery", modern: "Linen / Lace",     gem: "Tourmaline",  flower: "Lilac" },
    9:  { traditional: "Pottery / Willow", modern: "Leather",          gem: "Lapis Lazuli",flower: "Poppy" },
    10: { traditional: "Tin / Aluminum",   modern: "Diamond Jewelry",  gem: "Diamond",     flower: "Daffodil" },
    11: { traditional: "Steel",            modern: "Fashion Jewelry",  gem: "Turquoise",   flower: "Morning Glory" },
    12: { traditional: "Silk / Linen",     modern: "Pearls",           gem: "Jade",        flower: "Peony" },
    13: { traditional: "Lace",             modern: "Textiles",         gem: "Citrine",     flower: "Chrysanthemum" },
    14: { traditional: "Ivory (Symbolic)", modern: "Gold Jewelry",     gem: "Opal",        flower: "Dahlia" },
    15: { traditional: "Crystal",          modern: "Watches",          gem: "Ruby",        flower: "Rose" },
    20: { traditional: "China",            modern: "Platinum",         gem: "Emerald",     flower: "Aster" },
    25: { traditional: "Silver",           modern: "Silver",           gem: "Silver",      flower: "Iris" },
    30: { traditional: "Pearl",            modern: "Diamond",          gem: "Pearl",       flower: "Lily" },
    35: { traditional: "Coral",            modern: "Jade",             gem: "Emerald",     flower: "Coral Rose" },
    40: { traditional: "Ruby",             modern: "Ruby",             gem: "Ruby",        flower: "Gladiolus" },
    45: { traditional: "Sapphire",         modern: "Sapphire",         gem: "Sapphire",    flower: "Blue Iris" },
    50: { traditional: "Gold",             modern: "Gold",             gem: "Gold",        flower: "Yellow Rose" },
    60: { traditional: "Diamond",          modern: "Diamond",          gem: "Diamond",     flower: "Orchid" }
};

export const CELEBRATION_PREP_TEMPLATES = [
    {
        id: "romantic_anniversary",
        icon: "💖",
        label: "Romantic Dinner & Gift",
        items: [
            "Reserve romantic dinner table (check scenic / pasta spots)",
            "Pick thoughtful gift inspired by this year's milestone theme",
            "Write a heartfelt handwritten anniversary card",
            "Order flowers or favorite dessert surprise",
            "Arrange childcare / confirm evening timeline"
        ]
    },
    {
        id: "birthday_party",
        icon: "🎂",
        label: "Birthday Celebration",
        items: [
            "Order birthday cake & candles",
            "Wrap presents & hide them safely",
            "Confirm dinner / party guest list & RSVPs",
            "Pick up balloons, banner & party hats",
            "Charge phone / camera for birthday photos"
        ]
    },
    {
        id: "family_gathering",
        icon: "🏡",
        label: "Cozy Family Gathering",
        items: [
            "Plan menu & add ingredients to Meals grocery list",
            "Confirm arrival time & share address link",
            "Prepare playlist & cozy table setup",
            "Set aside time for a group family photo"
        ]
    },
    {
        id: "surprise_moment",
        icon: "🎁",
        label: "Secret Surprise Plan",
        items: [
            "Confirm secret delivery or pickup window",
            "Coordinate timing with family helpers",
            "Prep distraction / cover story",
            "Have camera ready for the reaction moment"
        ]
    }
];

// ============================================================================
// LOCAL UI STATE & ONE-TIME INLINE STYLES
// ============================================================================

const celStore = {
    categoryFilter: "all",
    honoreeFilter: "all",
    labelFilter: "all",
    searchTerm: "",
    cardDensity: "rich",         // 'rich' | 'compact'
    backdrop: "sakura_dusk"
};

let celebrationCountdownInterval = null;
let activeTakeoverCleanup = null;

function ensureCelebrationStylesInjected() {
    if (document.getElementById("nk-celebrations-styles")) return;
    const style = document.createElement("style");
    style.id = "nk-celebrations-styles";
    style.textContent = `
        @keyframes celFloatHeart {
            0%, 100% { transform: translateY(0px) scale(1) rotate(-3deg); }
            50%      { transform: translateY(-7px) scale(1.08) rotate(3deg); }
        }
        @keyframes celChibiBounce {
            0%, 100% { transform: translateY(0px) scale(1); }
            45%      { transform: translateY(-8px) scale(1.05); }
            75%      { transform: translateY(-2px) scale(0.98); }
        }
        @keyframes celGlowPulse {
            0%, 100% { box-shadow: 0 0 0 2px rgba(236,72,153,0.42), 0 18px 42px -12px rgba(236,72,153,0.34); }
            50%      { box-shadow: 0 0 0 5px rgba(251,146,60,0.28), 0 24px 50px -10px rgba(168,85,247,0.42); }
        }
        @keyframes celTakeoverIn {
            0%   { opacity: 0; transform: scale(0.90) translateY(18px); }
            100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        .cel-float-emblem { animation: celFloatHeart 3.2s ease-in-out infinite; display: inline-block; }
        .cel-chibi-party  { animation: celChibiBounce 2.1s cubic-bezier(0.34,1.56,0.64,1) infinite; }
        .cel-today-glow   { animation: celGlowPulse 2.4s ease-in-out infinite; }
        .cel-secret-blur  { filter: blur(6px); user-select: none; pointer-events: none; transition: filter 0.25s ease; }
        .cel-takeover-backdrop {
            position: fixed; inset: 0; z-index: 9998;
            background: rgba(15, 23, 42, 0.72);
            backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            display: flex; align-items: center; justify-content: center; padding: 1rem;
        }
        .cel-takeover-card {
            position: relative; z-index: 2; width: 100%; max-width: 560px;
            border-radius: 32px; overflow: hidden;
            box-shadow: 0 32px 80px -14px rgba(0, 0, 0, 0.55);
            animation: celTakeoverIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .cel-fx-canvas {
            position: fixed; inset: 0; width: 100vw; height: 100vh;
            pointer-events: none; z-index: 9999;
        }
        @media (prefers-reduced-motion: reduce) {
            .cel-float-emblem, .cel-chibi-party, .cel-today-glow { animation: none !important; }
        }
    `;
    document.head.appendChild(style);
}

export function cleanupCelebrationsTimers() {
    if (celebrationCountdownInterval) {
        clearInterval(celebrationCountdownInterval);
        celebrationCountdownInterval = null;
    }
    if (typeof activeTakeoverCleanup === "function") {
        activeTakeoverCleanup();
        activeTakeoverCleanup = null;
    }
}

// ============================================================================
// REALISTIC 4-PHASE VISIBILITY + SUBTYPE & COVER HELPERS
// ============================================================================

export function isCelebrationReminder(rem) {
    return Boolean(rem && CELEBRATION_TYPE_IDS.has(rem.type));
}

export function getCelebrationCategoryMeta(typeId) {
    return CELEBRATION_CATEGORIES.find((c) => c.id === typeId) || CELEBRATION_CATEGORIES[2];
}

export function inferAnniversarySubtype(item) {
    const explicit = String(item?.anniversarySubtype || "").trim();
    if (explicit && ANNIVERSARY_SUBTYPES.some((s) => s.id === explicit)) return explicit;
    const hay = String(item?.title || "").toLowerCase();
    if (/\bgotcha\b|\badopt/.test(hay)) return "pet_gotcha";
    if (/\bmove[\s-]?in\b|\bhome\b|\bhouse\b/.test(hay)) return "home";
    if (/\bwork\b|\bcareer\b|\bjob\b|\bcompany\b/.test(hay)) return "work";
    if (/\bengag|\bpropos/.test(hay)) return "engagement";
    if (/\bdating\b|\btogether\b|\bfirst date\b|\bcouple\b/.test(hay)) return "dating";
    return "wedding";
}

export function getAnniversarySubtypeMeta(subtypeOrItem) {
    const id = typeof subtypeOrItem === "string"
        ? subtypeOrItem
        : inferAnniversarySubtype(subtypeOrItem);
    return ANNIVERSARY_SUBTYPES.find((s) => s.id === id) || ANNIVERSARY_SUBTYPES[0];
}

export function getCelebrationIcon(cel) {
    if (cel?.type === "anniversary") {
        return getAnniversarySubtypeMeta(cel).icon;
    }
    return getCelebrationCategoryMeta(cel?.type).icon;
}

/**
 * 4-Phase Realistic Celebration Visibility Rule (Default: 7 days before event):
 *  - today     (0d):     Big Day Live — glowing, bouncing Chibis, Celebrate! button
 *  - countdown (1–7d):   Countdown Week — festive 🎉 icon wakes up across Home & Calendar
 *  - memory    (-1–-5d): Memory Window — switches to 📸 Capture Memory
 *  - planning  (> 7d):   Quiet Planning — calm countdown & Open Studio, no party clutter
 */
export function getCelebrationPhase(cel, windowDays = CELEBRATION_WINDOW_DAYS) {
    const daysLeft = cel?.daysLeft ?? null;
    const recentPastDays = cel?.recentPastDays ?? null;

    if (daysLeft === 0) {
        return {
            id: "today",
            label: "Big Day Live",
            showFestiveIcon: true,
            isToday: true,
            isCountdown: false,
            isMemory: false,
            isQuiet: false
        };
    }

    if (daysLeft !== null && daysLeft >= 1 && daysLeft <= windowDays) {
        return {
            id: "countdown",
            label: "Countdown Week",
            showFestiveIcon: true,
            isToday: false,
            isCountdown: true,
            isMemory: false,
            isQuiet: false
        };
    }

    if ((recentPastDays && recentPastDays > 0) || (daysLeft !== null && daysLeft < 0 && daysLeft >= -5)) {
        return {
            id: "memory",
            label: "Memory Window",
            showFestiveIcon: false,
            isToday: false,
            isCountdown: false,
            isMemory: true,
            isQuiet: false
        };
    }

    return {
        id: "planning",
        label: "Quiet Planning",
        showFestiveIcon: false,
        isToday: false,
        isCountdown: false,
        isMemory: false,
        isQuiet: true
    };
}

export function hasActiveCelebrationWindow(list = null, windowDays = CELEBRATION_WINDOW_DAYS) {
    const source = Array.isArray(list) ? list : getAllCelebrations({ respectProfileFilter: true });
    return source.some((c) => getCelebrationPhase(c, windowDays).showFestiveIcon);
}

export function getCelebrationThemeMeta(themeId, fallbackType = "anniversary") {
    const cat = getCelebrationCategoryMeta(fallbackType);
    return CELEBRATION_THEMES.find((t) => t.id === themeId)
        || CELEBRATION_THEMES.find((t) => t.id === cat.defaultTheme)
        || CELEBRATION_THEMES[0];
}

function shadeHexColor(hex, percent) {
    const clean = String(hex || "#ec4899").replace("#", "");
    if (clean.length !== 6) return "#ec4899";
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return "#ec4899";
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const r = clamp(((num >> 16) & 255) + (255 * percent) / 100);
    const g = clamp(((num >> 8) & 255) + (255 * percent) / 100);
    const b = clamp((num & 255) + (255 * percent) / 100);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function extractCanvasStopsFromCss(cssStr, fallbackStops) {
    const hexes = String(cssStr || "").match(/#[0-9a-f]{6}/gi) || [];
    if (hexes.length >= 3) {
        return [hexes[0], hexes[1], hexes[2], shadeHexColor(hexes[2], 14)];
    }
    if (hexes.length === 2) {
        return [shadeHexColor(hexes[0], -12), hexes[0], hexes[1], shadeHexColor(hexes[1], 14)];
    }
    if (hexes.length === 1) {
        return [
            shadeHexColor(hexes[0], -22),
            hexes[0],
            shadeHexColor(hexes[0], 12),
            shadeHexColor(hexes[0], 26)
        ];
    }
    return fallbackStops || ["#be185d", "#ec4899", "#fb7185", "#fdba74"];
}

export function resolveCelebrationCoverVisual(cel) {
    const subFx = cel?.type === "anniversary" ? getAnniversarySubtypeMeta(cel).fx : null;
    const fallbackTheme = getCelebrationThemeMeta(cel?.celebrationTheme, cel?.type);
    const cat = getCelebrationCategoryMeta(cel?.type);
    const hasCustomCover = Boolean(String(cel?.coverColor || "").trim());

    if (hasCustomCover) {
        const workCover = resolveCardCoverVisual(cel);
        if (workCover) {
            const stops = extractCanvasStopsFromCss(workCover.css, fallbackTheme.canvasStops);
            return {
                ...workCover,
                accent: stops[1] || fallbackTheme.accent,
                canvasStops: stops,
                fx: subFx || fallbackTheme.fx || cat.fx || "confetti"
            };
        }
    }

    const patternObj = CARD_COVER_PATTERNS.find((p) => p.id === (cel?.coverPattern || "none")) || CARD_COVER_PATTERNS[0];
    return {
        id: fallbackTheme.id,
        css: fallbackTheme.bgCss,
        tintLight: fallbackTheme.softBg,
        tintDark: fallbackTheme.tintDark,
        border: fallbackTheme.border,
        patternCls: patternObj.cls,
        mode: cel?.coverMode === "full" ? "full" : "banner",
        accent: fallbackTheme.accent,
        canvasStops: fallbackTheme.canvasStops,
        fx: subFx || fallbackTheme.fx || cat.fx || "confetti"
    };
}

export function getCelebrationLabelsCatalog() {
    const raw = state.userPrefs?.celLabelsCatalog;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw
            .filter((lb) => lb && lb.id && lb.label)
            .map((lb) => ({ id: String(lb.id), label: String(lb.label), color: String(lb.color || "#ec4899") }));
    }
    return DEFAULT_CELEBRATION_LABELS.map((lb) => ({ ...lb }));
}

async function saveCelebrationLabelsCatalog(nextLabels) {
    const clean = (Array.isArray(nextLabels) ? nextLabels : [])
        .filter((lb) => lb && lb.id && String(lb.label || "").trim())
        .map((lb) => ({
            id: String(lb.id),
            label: String(lb.label).trim(),
            color: String(lb.color || "#ec4899")
        }));
    await saveUserPrefs({ celLabelsCatalog: clean });
}

function normalizeCelLinks(raw) {
    if (Array.isArray(raw?.links)) {
        return raw.links
            .filter((lk) => lk && lk.url)
            .map((lk, idx) => ({
                id: String(lk.id || `clk_${idx}`),
                title: String(lk.title || lk.url),
                url: String(lk.url)
            }));
    }
    if (raw?.giftLink) {
        return [{ id: "clk_legacy", title: "Wishlist / Booking Link", url: String(raw.giftLink) }];
    }
    return [];
}

// ============================================================================
// CORE DATA, YEAR-AWARE MILESTONE & RICH SUMMARY ENGINE
// ============================================================================

export function getOrdinalSuffix(n) {
    const num = Math.abs(Math.round(Number(n) || 0));
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
    const mod10 = num % 10;
    if (mod10 === 1) return `${num}st`;
    if (mod10 === 2) return `${num}nd`;
    if (mod10 === 3) return `${num}rd`;
    return `${num}th`;
}

function parseLocalISO(iso) {
    const parts = String(iso || "").slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

function computeRecentPastDays(originDate, recurring) {
    const today = parseLocalISO(getTodayISO());
    if (recurring !== "yearly") {
        const dt = parseLocalISO(originDate);
        const diff = Math.round((today - dt) / 86400000);
        return diff > 0 && diff <= 5 ? diff : null;
    }
    const md = String(originDate || "").slice(5, 10);
    if (!md || md.length < 5) return null;
    const candidates = [
        parseLocalISO(`${today.getFullYear()}-${md}`),
        parseLocalISO(`${today.getFullYear() - 1}-${md}`)
    ];
    for (const c of candidates) {
        const diff = Math.round((today - c) / 86400000);
        if (diff > 0 && diff <= 5) return diff;
    }
    return null;
}

/**
 * Computes exact year-aware milestone info (e.g., 3rd Wedding Anniversary,
 * 2nd Pet Gotcha Day, 4th Home Anniversary, 34th Birthday).
 */
export function computeCelebrationMilestone(item, targetYearOverride = null) {
    const originISO = String(item?.originDate || item?.date || "").slice(0, 10);
    const md = originISO.length >= 10 ? originISO.slice(5, 10) : "01-01";
    const effectiveISO = targetYearOverride
        ? `${targetYearOverride}-${md}`
        : String(item?.effectiveDate || originISO).slice(0, 10);

    const originDt = parseLocalISO(originISO);
    const nextDt = parseLocalISO(effectiveISO);
    const years = Math.max(0, nextDt.getFullYear() - originDt.getFullYear());
    const totalDays = Math.max(0, Math.round((nextDt - originDt) / 86400000));

    if (item?.type === "anniversary") {
        const sub = getAnniversarySubtypeMeta(item);
        const ord = years > 0 ? getOrdinalSuffix(years) : "";
        const giftGuide = (sub.useGiftGuide && years > 0) ? (ANNIVERSARY_MILESTONES[years] || null) : null;

        let subline = "A meaningful anniversary worth celebrating";
        let specialTag = sub.shortLabel;
        if (years > 0) {
            if (sub.id === "wedding" || sub.id === "dating" || sub.id === "engagement") {
                specialTag = totalDays > 0 ? `${totalDays.toLocaleString()} days together` : `${years} year${years === 1 ? "" : "s"}`;
                subline = totalDays > 0 ? `${totalDays.toLocaleString()} wonderful days together` : `Celebrating ${years} year${years === 1 ? "" : "s"} together`;
            } else if (sub.id === "home") {
                specialTag = `${years} yr${years === 1 ? "" : "s"} at home`;
                subline = `Celebrating ${years} cozy year${years === 1 ? "" : "s"} in your home`;
            } else if (sub.id === "work") {
                specialTag = `${years} yr${years === 1 ? "" : "s"} career`;
                subline = `Celebrating ${years} proud year${years === 1 ? "" : "s"} of growth and hard work`;
            } else if (sub.id === "pet_gotcha") {
                specialTag = `${years} yr${years === 1 ? "" : "s"} adopted`;
                subline = `${years} paw-some year${years === 1 ? "" : "s"} since adoption day!`;
            } else {
                specialTag = `${ord} Year`;
                subline = `Celebrating ${years} special year${years === 1 ? "" : "s"}`;
            }
        }

        const badge = years > 0
            ? `${sub.icon} ${ord} ${sub.shortLabel}`
            : `${sub.icon} ${sub.label}`;
        const headline = years > 0
            ? `Happy ${ord} ${sub.id === "pet_gotcha" ? "Gotcha Day!" : sub.label + "!"}`
            : `Happy ${sub.label}!`;

        return {
            years,
            ordinal: ord,
            totalDays,
            subtypeId: sub.id,
            subtypeLabel: sub.label,
            badge,
            shortTag: years > 0 ? `${ord} ${sub.shortLabel}` : sub.shortLabel,
            specialTag,
            headline,
            subline,
            traditionalGift: giftGuide?.traditional || "",
            modernGift: giftGuide?.modern || "",
            gem: giftGuide?.gem || "",
            flower: giftGuide?.flower || ""
        };
    }

    if (item?.type === "birthday" && years > 0) {
        const ord = getOrdinalSuffix(years);
        const specialTag = years === 1
            ? "First Birthday!"
            : years === 16
                ? "Sweet 16!"
                : years === 18
                    ? "Milestone 18!"
                    : years === 21
                        ? "Cheers to 21!"
                        : (years % 10 === 0 ? `Big ${years}!` : `Turning ${years}!`);
        return {
            years,
            ordinal: ord,
            totalDays,
            badge: `🎂 ${ord} Birthday`,
            shortTag: `${ord} Bday`,
            specialTag,
            headline: `Happy ${ord} Birthday!`,
            subline: `${specialTag} Wishing the happiest ${ord} trip around the sun`,
            traditionalGift: "",
            modernGift: "",
            gem: "",
            flower: ""
        };
    }

    const cat = getCelebrationCategoryMeta(item?.type);
    const ord = years > 0 ? getOrdinalSuffix(years) : "";
    return {
        years,
        ordinal: ord,
        totalDays,
        badge: years > 0 ? `${cat.icon} ${ord} ${cat.label}` : `${cat.icon} ${cat.label}`,
        shortTag: years > 0 ? `${ord} Yr` : cat.label,
        specialTag: years > 0 ? `${ord} Year` : cat.label,
        headline: item?.title || "Time to Celebrate!",
        subline: years > 0 ? `Celebrating ${years} special year${years === 1 ? "" : "s"}` : "A special moment worth celebrating together",
        traditionalGift: "",
        modernGift: "",
        gem: "",
        flower: ""
    };
}

export function formatCelebrationRichTitle(cel, milestone = null) {
    const ms = milestone || cel?.milestone || computeCelebrationMilestone(cel);
    const rawTitle = String(cel?.title || "Special Occasion").trim();
    const ord = ms?.ordinal || "";

    if (!ord || ms.years <= 0) return rawTitle;
    if (rawTitle.toLowerCase().includes(ord.toLowerCase())) return rawTitle;

    if (cel?.type === "birthday") {
        if (/\bbirthday\b/i.test(rawTitle)) {
            return rawTitle.replace(/\bbirthday\b/i, `${ord} Birthday`);
        }
        return `${ord} Birthday — ${rawTitle}`;
    }

    if (cel?.type === "anniversary") {
        const sub = getAnniversarySubtypeMeta(cel);
        if (sub.id === "pet_gotcha") {
            if (/\bgotcha\b/i.test(rawTitle)) {
                return rawTitle.replace(/\bgotcha\b/i, `${ord} Gotcha`);
            }
            return `${ord} Gotcha Day — ${rawTitle}`;
        }
        if (/^our\s+/i.test(rawTitle) && /\banniversary\b/i.test(rawTitle)) {
            return rawTitle.replace(/^our\s+/i, `Our ${ord} `);
        }
        if (/\banniversary\b/i.test(rawTitle)) {
            return `${ord} ${sub.shortLabel} — ${rawTitle.replace(/\banniversary\b/i, "").trim() || rawTitle}`.replace(/\s+—\s*$/, "");
        }
        return `${ord} ${sub.shortLabel} — ${rawTitle}`;
    }

    return `${rawTitle} (${ord} Year)`;
}

export function getCelebrationSummaryForYear(cel, targetYear = null) {
    if (!cel) return null;
    const icon = getCelebrationIcon(cel);
    const isYearly = (cel.recurring || "once") === "yearly";
    const yearToUse = targetYear && isYearly ? Number(targetYear) : null;
    const ms = computeCelebrationMilestone(cel, yearToUse);
    const richTitle = formatCelebrationRichTitle(cel, ms);

    const effectiveDate = yearToUse
        ? `${yearToUse}-${String(cel.originDate || cel.date || "01-01").slice(5, 10)}`
        : String(cel.effectiveDate || cel.date || "");
    const daysLeft = getDaysFromToday(effectiveDate);
    const phase = getCelebrationPhase({ ...cel, daysLeft });

    let compactCellTitle = `${icon} ${richTitle}`;
    if (cel.type === "birthday" && ms.years > 0) {
        const firstHonoree = cel.honorees?.[0]?.name || String(cel.title || "").replace(/('s)?\s*birthday$/i, "").trim();
        compactCellTitle = firstHonoree ? `🎂 ${ms.ordinal} Bday • ${firstHonoree}` : `🎂 ${ms.ordinal} Birthday`;
    } else if (cel.type === "anniversary" && ms.years > 0) {
        const sub = getAnniversarySubtypeMeta(cel);
        const stripped = String(cel.title || "").replace(/^(our\s+)?(wedding\s+|dating\s+|home\s+|work\s+)?(anniversary|gotcha day)$/i, "").trim();
        compactCellTitle = stripped ? `${sub.icon} ${ms.ordinal} ${sub.shortLabel} • ${stripped}` : `${sub.icon} ${ms.ordinal} ${sub.shortLabel}`;
    }

    const prepList = Array.isArray(cel.prepChecklist) ? cel.prepChecklist : [];
    const prepTotal = prepList.length;
    const prepDone = prepList.filter((x) => x.done).length;
    const prepPct = prepTotal > 0 ? Math.round((prepDone / prepTotal) * 100) : 0;
    const wishCount = Array.isArray(cel.wishes) ? cel.wishes.length : 0;
    const honoreeNames = (cel.honorees || []).map((p) => p.name).filter(Boolean).join(" & ");

    const detailParts = [];
    if (cel.type === "anniversary" && ms.years > 0) {
        detailParts.push(ms.specialTag);
    } else if (cel.type === "birthday" && ms.years > 0) {
        detailParts.push(ms.specialTag);
    }
    if (ms.traditionalGift) {
        detailParts.push(`🎁 ${ms.traditionalGift}${ms.modernGift ? ` / ${ms.modernGift}` : ""}`);
    }
    if (cel.venue) {
        detailParts.push(`📍 ${cel.venue}`);
    }
    if (prepTotal > 0) {
        detailParts.push(`☑️ Prep ${prepDone}/${prepTotal}`);
    }
    if (wishCount > 0) {
        detailParts.push(`💌 ${wishCount} wish${wishCount === 1 ? "" : "es"}`);
    }
    if (Number(cel.budget) > 0) {
        detailParts.push(`💰 ${formatCurrency(cel.budget)}`);
    }

    const dateShort = effectiveDate ? formatDateShort(effectiveDate) : "";
    let timingText = dateShort;
    if (daysLeft === 0) {
        timingText = `TODAY! 🎉 (${dateShort})`;
    } else if (daysLeft === 1) {
        timingText = `Tomorrow! ✨ (${dateShort})`;
    } else if (daysLeft !== null && daysLeft > 1) {
        timingText = `In ${daysLeft} days (${dateShort})`;
    } else if (daysLeft !== null && daysLeft < 0) {
        timingText = `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"} ago (${dateShort})`;
    }

    const alertMessage = [timingText, ...detailParts.slice(0, 3)].filter(Boolean).join(" • ");

    return {
        milestone: ms,
        phase,
        icon,
        richTitle,
        compactCellTitle,
        effectiveDate,
        daysLeft,
        timingText,
        honoreeNames,
        prepDone,
        prepTotal,
        prepPct,
        wishCount,
        detailParts,
        detailLine: detailParts.join(" • "),
        alertMessage
    };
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

/**
 * Combines celebration reminders + auto-synced profile birthdays into one rich, sorted list.
 */
export function getAllCelebrations({ respectProfileFilter = true } = {}) {
    const rawReminders = respectProfileFilter
        ? filterByActiveProfile(state.reminders || [])
        : (state.reminders || []);

    const items = [];
    const linkedBirthdayProfileIds = new Set();

    rawReminders.filter(isCelebrationReminder).forEach((r) => {
        if (r.type === "birthday" && r.linkedProfileId) {
            linkedBirthdayProfileIds.add(r.linkedProfileId);
        }
        const isYearly = (r.recurring || "once") === "yearly";
        const effectiveDate = isYearly ? getNextAnnualDate(r.date) : r.date;
        const daysLeft = getDaysFromToday(effectiveDate);
        const recentPastDays = computeRecentPastDays(r.date, r.recurring);

        const honoreeIds = Array.isArray(r.honoreeIds) && r.honoreeIds.length > 0
            ? r.honoreeIds
            : (r.profileId && r.profileId !== "all" ? [r.profileId] : []);
        const honorees = honoreeIds.map((id) => getProfileById(id)).filter(Boolean);

        const anniversarySubtype = r.type === "anniversary" ? inferAnniversarySubtype(r) : "";
        const cover = resolveCelebrationCoverVisual({ ...r, anniversarySubtype });
        const baseTheme = getCelebrationThemeMeta(r.celebrationTheme, r.type);
        const celebrationKey = r.linkedProfileId ? `prof_bday_${r.linkedProfileId}` : `rem_${r.id}`;

        const base = {
            ...r,
            anniversarySubtype,
            celebrationKey,
            source: "reminder",
            originDate: r.date,
            effectiveDate,
            daysLeft,
            isToday: daysLeft === 0,
            recentPastDays,
            honoreeIds,
            honorees,
            coverColor: String(r.coverColor || ""),
            coverPattern: String(r.coverPattern || "none"),
            coverMode: r.coverMode === "full" ? "full" : "banner",
            cover,
            theme: {
                ...baseTheme,
                bgCss: cover.css,
                accent: cover.accent,
                canvasStops: cover.canvasStops,
                fx: cover.fx
            },
            labels: Array.isArray(r.labels) ? [...r.labels] : [],
            links: normalizeCelLinks(r),
            prepChecklist: Array.isArray(r.prepChecklist) ? r.prepChecklist : [],
            wishes: Array.isArray(r.wishes) ? r.wishes : [],
            customMessage: String(r.customMessage || ""),
            venue: String(r.venue || ""),
            budget: Number(r.budget) || 0,
            giftLink: String(r.giftLink || "")
        };
        base.milestone = computeCelebrationMilestone(base);
        base.phase = getCelebrationPhase(base);
        base.summary = getCelebrationSummaryForYear(base);
        items.push(base);
    });

    (state.profiles || []).forEach((p) => {
        if (!p.dob || linkedBirthdayProfileIds.has(p.id)) return;
        if (respectProfileFilter && state.activeProfileId && state.activeProfileId !== "all" && p.id !== state.activeProfileId) {
            return;
        }
        const effectiveDate = getNextAnnualDate(p.dob);
        const daysLeft = getDaysFromToday(effectiveDate);
        const recentPastDays = computeRecentPastDays(p.dob, "yearly");

        const cover = resolveCelebrationCoverVisual({
            type: "birthday",
            celebrationTheme: "kawaii_confetti",
            coverColor: "cotton_candy",
            coverPattern: "dots",
            coverMode: "banner"
        });
        const baseTheme = getCelebrationThemeMeta("kawaii_confetti", "birthday");

        const base = {
            id: `profile_bday_${p.id}`,
            linkedProfileId: p.id,
            celebrationKey: `prof_bday_${p.id}`,
            source: "profile_birthday",
            type: "birthday",
            anniversarySubtype: "",
            title: `${p.name}'s Birthday`,
            date: p.dob,
            originDate: p.dob,
            effectiveDate,
            recurring: "yearly",
            leadDays: 14,
            profileId: p.id,
            honoreeIds: [p.id],
            honorees: [p],
            daysLeft,
            isToday: daysLeft === 0,
            recentPastDays,
            coverColor: "cotton_candy",
            coverPattern: "dots",
            coverMode: "banner",
            cover,
            theme: {
                ...baseTheme,
                bgCss: cover.css,
                accent: cover.accent,
                canvasStops: cover.canvasStops,
                fx: cover.fx
            },
            labels: [],
            links: [],
            prepChecklist: [],
            wishes: [],
            customMessage: "",
            venue: "",
            budget: 0,
            giftLink: "",
            notes: ""
        };
        base.milestone = computeCelebrationMilestone(base);
        base.phase = getCelebrationPhase(base);
        base.summary = getCelebrationSummaryForYear(base);
        items.push(base);
    });

    return items.sort((a, b) => {
        const aDays = a.daysLeft ?? 9999;
        const bDays = b.daysLeft ?? 9999;
        const aBucket = aDays === 0 ? 0 : (aDays > 0 ? 1 : 2);
        const bBucket = bDays === 0 ? 0 : (bDays > 0 ? 1 : 2);
        if (aBucket !== bBucket) return aBucket - bBucket;
        return Math.abs(aDays) - Math.abs(bDays);
    });
}

export function getTodayCelebrations() {
    return getAllCelebrations({ respectProfileFilter: false }).filter((c) => c.isToday);
}

async function ensureCelebrationReminderPersisted(cel) {
    if (!cel || cel.source === "reminder") return cel;
    if (!state.householdId || !state.userId) return cel;

    const payload = {
        title: cel.title,
        type: cel.type || "birthday",
        anniversarySubtype: cel.type === "anniversary" ? inferAnniversarySubtype(cel) : "",
        date: cel.originDate || cel.date,
        time: cel.time || "",
        recurring: cel.recurring || "yearly",
        leadDays: Number(cel.leadDays) || 14,
        notifyPref: "In-App Banner",
        profileId: cel.linkedProfileId || (cel.honoreeIds?.length === 1 ? cel.honoreeIds[0] : "all"),
        linkedProfileId: cel.linkedProfileId || "",
        honoreeIds: cel.honoreeIds || [],
        celebrationTheme: cel.celebrationTheme || "kawaii_confetti",
        coverColor: cel.coverColor || "",
        coverPattern: cel.coverPattern || "none",
        coverMode: cel.coverMode || "banner",
        labels: cel.labels || [],
        links: cel.links || [],
        venue: cel.venue || "",
        budget: Number(cel.budget) || 0,
        giftLink: cel.giftLink || "",
        customMessage: cel.customMessage || "",
        prepChecklist: cel.prepChecklist || [],
        wishes: cel.wishes || [],
        notes: cel.notes || "",
        completed: false,
        createdBy: state.userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };

    const ref = await addDoc(householdCol(state.householdId, "reminders"), payload);
    return { ...cel, id: ref.id, source: "reminder" };
}

// ============================================================================
// 🔒 SECRET SURPRISE VAULT HELPERS (STRICTLY PRIVATE TO SIGNED-IN USER)
// ============================================================================

function getSecretVaultDocId(celebrationKey) {
    const clean = String(celebrationKey || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    return `cel_secret_${clean}`;
}

function getSecretVaultForCelebration(celebrationKey) {
    const docId = getSecretVaultDocId(celebrationKey);
    const found = (state.extras || []).find((e) =>
        e._storage === "private"
        && e.moduleType === "celebration_secret"
        && (e.id === docId || e.celebrationKey === celebrationKey)
    );
    return found || {
        id: docId,
        celebrationKey,
        giftIdeas: "",
        hidingSpot: "",
        secretBudget: "",
        surprisePlan: ""
    };
}

async function saveSecretVaultForCelebration(celebrationKey, data) {
    if (!state.userId) return;
    const docId = getSecretVaultDocId(celebrationKey);
    await setDoc(privateDocRef(state.userId, "extras", docId), {
        moduleType: "celebration_secret",
        celebrationKey,
        giftIdeas: String(data.giftIdeas || "").trim(),
        hidingSpot: String(data.hidingSpot || "").trim(),
        secretBudget: String(data.secretBudget || "").trim(),
        surprisePlan: String(data.surprisePlan || "").trim(),
        ownerUid: state.userId,
        isPrivate: true,
        updatedAt: serverTimestamp()
    }, { merge: true });
}

// ============================================================================
// 📸 YEAR-OVER-YEAR MEMORY LANE HELPERS (CONNECTED TO LIFE TIMELINE)
// ============================================================================

function getPastMemoriesForCelebration(cel) {
    const timeline = Array.isArray(state.timeline) ? state.timeline : [];
    const md = String(cel.originDate || cel.date || "").slice(5, 10);
    return timeline
        .filter((ev) => {
            if (ev.celebrationKey && ev.celebrationKey === cel.celebrationKey) return true;
            if (ev.celebrationReminderId && cel.source === "reminder" && ev.celebrationReminderId === cel.id) return true;
            if (md && String(ev.date || "").slice(5, 10) === md && (ev.category === cel.type || ev.category === "anniversary" || ev.category === "birthday")) {
                return true;
            }
            return false;
        })
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

// ============================================================================
// 🎉 LIVE PARTICLE ENGINE (CONFETTI • HEARTS & PETALS • STARLIGHT FIREWORKS)
// ============================================================================

export function launchFestiveParticles(mode = "confetti", durationMs = 4200) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    const canvas = document.createElement("canvas");
    canvas.className = "cel-fx-canvas";
    document.body.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
        canvas.width = window.innerWidth * dpr;
        canvas.height = window.innerHeight * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isMobile = window.innerWidth < 640;
    const count = isMobile ? 55 : 105;
    const w = window.innerWidth;
    const h = window.innerHeight;

    const palette = mode === "hearts"
        ? ["#f43f5e", "#ec4899", "#fb7185", "#fda4af", "#fb923c", "#fef08a"]
        : mode === "fireworks"
            ? ["#facc15", "#f59e0b", "#38bdf8", "#a855f7", "#ec4899", "#ffffff"]
            : ["#ec4899", "#8b5cf6", "#38bdf8", "#10b981", "#facc15", "#fb923c"];

    const particles = [];
    for (let i = 0; i < count; i++) {
        const isBurst = mode === "fireworks";
        const originX = isBurst ? (w * (0.22 + (i % 3) * 0.28)) : (Math.random() * w);
        const originY = isBurst ? (h * (0.22 + (i % 2) * 0.18)) : (mode === "hearts" ? h + Math.random() * 140 : -20 - Math.random() * 240);
        const angle = Math.random() * Math.PI * 2;
        const speed = isBurst ? (2.2 + Math.random() * 5.2) : (1.6 + Math.random() * 3.4);

        particles.push({
            x: originX,
            y: originY,
            vx: isBurst ? Math.cos(angle) * speed : ((Math.random() - 0.5) * 2.2),
            vy: isBurst ? Math.sin(angle) * speed : (mode === "hearts" ? -(1.8 + Math.random() * 2.8) : (2.2 + Math.random() * 3.2)),
            size: 6 + Math.random() * 8,
            color: palette[i % palette.length],
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.14,
            shape: mode === "hearts" ? (i % 3 === 0 ? "petal" : "heart") : (mode === "fireworks" ? "star" : (i % 4 === 0 ? "circle" : "rect")),
            alpha: 1
        });
    }

    const drawHeart = (s) => {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s * 0.55, -s * 0.25, -s, s * 0.35, 0, s);
        ctx.bezierCurveTo(s, s * 0.35, s * 0.55, -s * 0.25, 0, s * 0.35);
        ctx.fill();
    };

    const drawStar = (s) => {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
            const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
            const r = s * 0.7;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
    };

    const startTs = performance.now();
    let rafId = null;

    const frame = (now) => {
        const elapsed = now - startTs;
        if (elapsed > durationMs) {
            canvas.remove();
            return;
        }
        const fadeStart = durationMs * 0.72;
        const globalAlpha = elapsed > fadeStart ? Math.max(0, 1 - (elapsed - fadeStart) / (durationMs - fadeStart)) : 1;

        ctx.clearRect(0, 0, w, h);
        particles.forEach((p) => {
            p.x += p.vx;
            p.y += p.vy;
            p.rot += p.vrot;
            if (mode === "fireworks") {
                p.vx *= 0.985;
                p.vy = p.vy * 0.985 + 0.06;
            } else if (mode === "hearts") {
                p.vx += Math.sin(elapsed * 0.003 + p.size) * 0.03;
            } else {
                p.vy += 0.035;
                p.vx += Math.sin(elapsed * 0.004 + p.size) * 0.025;
            }

            ctx.save();
            ctx.globalAlpha = globalAlpha * p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;

            if (p.shape === "heart") drawHeart(p.size);
            else if (p.shape === "petal") {
                ctx.beginPath();
                ctx.ellipse(0, 0, p.size * 0.55, p.size * 0.3, 0, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.shape === "star") drawStar(p.size);
            else if (p.shape === "circle") {
                ctx.beginPath();
                ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
            }
            ctx.restore();
        });

        rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
        if (rafId) cancelAnimationFrame(rafId);
        canvas.remove();
    };
}

// ============================================================================
// 🎵 OPTIONAL SOFT MUSIC-BOX CELEBRATION CHIME (PURE WEB AUDIO API)
// ============================================================================

export function playCelebrationChime(type = "anniversary") {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const audio = new AudioCtx();
        const now = audio.currentTime;

        const notes = type === "birthday"
            ? [523.25, 523.25, 587.33, 523.25, 698.46, 659.25]
            : [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];

        notes.forEach((freq, idx) => {
            const osc = audio.createOscillator();
            const gain = audio.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(freq, now + idx * 0.19);
            gain.gain.setValueAtTime(0.001, now + idx * 0.19);
            gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.19 + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.19 + 0.52);
            osc.connect(gain);
            gain.connect(audio.destination);
            osc.start(now + idx * 0.19);
            osc.stop(now + idx * 0.19 + 0.56);
        });
    } catch (_) {
        showToast("Audio playback unavailable in this browser.", "info");
    }
}

// ============================================================================
// 🖼️ PNG KEEPSAKE CARD GENERATOR (SYNCED WITH COVER STUDIO GRADIENTS & COLORS)
// ============================================================================

function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

function drawWrappedCanvasText(ctx, text, cx, startY, maxWidth, lineHeight, maxLines = 5) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    words.forEach((word) => {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && current) {
            lines.push(current);
            current = word;
        } else {
            current = test;
        }
    });
    if (current) lines.push(current);
    const clipped = lines.slice(0, maxLines);
    clipped.forEach((line, idx) => {
        ctx.fillText(line, cx, startY + idx * lineHeight);
    });
    return startY + clipped.length * lineHeight;
}

export function downloadKeepsakeCardPNG(cel, customMessageOverride = "") {
    if (!cel) return;
    const cover = resolveCelebrationCoverVisual(cel);
    const milestone = cel.milestone || computeCelebrationMilestone(cel);
    const emblemIcon = getCelebrationIcon(cel);
    const honoreeNames = (cel.honorees || []).map((p) => p.name).filter(Boolean).join(" & ");
    const message = String(customMessageOverride || cel.customMessage || milestone.subline || "Wishing you endless joy, love, and unforgettable memories!").trim();

    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, 1200, 1500);
    const stops = cover.canvasStops || ["#be185d", "#ec4899", "#fb7185", "#fdba74"];
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.38, stops[1]);
    grad.addColorStop(0.74, stops[2]);
    grad.addColorStop(1, stops[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 1500);

    const orbs = [
        { x: 180, y: 210, r: 220, a: 0.16 },
        { x: 1030, y: 310, r: 250, a: 0.14 },
        { x: 220, y: 1280, r: 260, a: 0.15 },
        { x: 990, y: 1190, r: 210, a: 0.18 }
    ];
    orbs.forEach((o) => {
        const rg = ctx.createRadialGradient(o.x, o.y, 10, o.x, o.y, o.r);
        rg.addColorStop(0, `rgba(255,255,255,${o.a})`);
        rg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
    });

    for (let i = 0; i < 42; i++) {
        const sx = 60 + ((i * 197) % 1080);
        const sy = 55 + ((i * 313) % 1390);
        if (sx > 140 && sx < 1060 && sy > 170 && sy < 1310) continue;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.55)" : "rgba(254,240,138,0.70)";
        ctx.beginPath();
        ctx.arc(sx, sy, 4 + (i % 5) * 2.2, 0, Math.PI * 2);
        ctx.fill();
    }

    drawRoundedRectPath(ctx, 100, 130, 1000, 1240, 56);
    ctx.fillStyle = "rgba(255, 255, 255, 0.91)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.stroke();

    drawRoundedRectPath(ctx, 126, 156, 948, 1188, 42);
    ctx.lineWidth = 2;
    ctx.strokeStyle = `${cover.accent}44`;
    ctx.stroke();

    drawRoundedRectPath(ctx, 320, 220, 560, 62, 31);
    ctx.fillStyle = `${cover.accent}1f`;
    ctx.fill();
    ctx.font = "800 26px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillStyle = cover.accent;
    ctx.textAlign = "center";
    ctx.fillText(milestone.badge.toUpperCase(), 600, 260);

    ctx.save();
    ctx.beginPath();
    ctx.arc(600, 420, 96, 0, Math.PI * 2);
    ctx.fillStyle = `${cover.accent}18`;
    ctx.fill();
    ctx.font = "92px 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif";
    ctx.fillText(emblemIcon, 600, 452);
    ctx.restore();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 58px 'Plus Jakarta Sans', system-ui, sans-serif";
    let nextY = drawWrappedCanvasText(ctx, milestone.headline, 600, 595, 860, 72, 2);

    ctx.fillStyle = cover.accent;
    ctx.font = "700 38px 'Plus Jakarta Sans', system-ui, sans-serif";
    nextY = drawWrappedCanvasText(ctx, honoreeNames || cel.title, 600, nextY + 18, 840, 48, 2);

    const dateLabel = formatDateShort(cel.effectiveDate || cel.date);
    drawRoundedRectPath(ctx, 370, nextY + 18, 460, 58, 29);
    ctx.fillStyle = "#f1f5f9";
    ctx.fill();
    ctx.fillStyle = "#334155";
    ctx.font = "700 26px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`📅  ${dateLabel}`, 600, nextY + 56);

    ctx.strokeStyle = `${cover.accent}35`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(320, nextY + 124);
    ctx.lineTo(880, nextY + 124);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.font = "italic 600 33px Georgia, serif";
    const afterMsgY = drawWrappedCanvasText(ctx, `"${message}"`, 600, nextY + 188, 820, 48, 5);

    if (milestone.traditionalGift) {
        ctx.fillStyle = "#64748b";
        ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.fillText(
            `Traditional: ${milestone.traditionalGift}  •  Modern: ${milestone.modernGift}`,
            600,
            Math.min(1235, afterMsgY + 42)
        );
    }

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("✨ Crafted with love in NestKnot ✨", 600, 1300);

    const safeName = String(cel.title || "celebration").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const fileName = `nestknot-${safeName || "keepsake"}-card.png`;

    if (typeof canvas.toBlob === "function") {
        canvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            showToast(`Saved Keepsake Card (${fileName})! 🖼️`, "success");
        }, "image/png");
    } else {
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = fileName;
        a.click();
        showToast("Saved Keepsake Card! 🖼️", "success");
    }
}

// ============================================================================
// 🎊 DURING EVENT: FULL-SCREEN CELEBRATION TAKEOVER OVERLAY
// ============================================================================

export function launchCelebrationTakeover(cel, { onOpenStudio = null } = {}) {
    if (!cel) return;
    ensureCelebrationStylesInjected();
    if (typeof activeTakeoverCleanup === "function") activeTakeoverCleanup();

    const cover = resolveCelebrationCoverVisual(cel);
    const milestone = cel.milestone || computeCelebrationMilestone(cel);
    const richTitle = formatCelebrationRichTitle(cel, milestone);
    const emblemIcon = getCelebrationIcon(cel);
    const stopFx = launchFestiveParticles(cover.fx || "confetti", 4800);

    const overlay = document.createElement("div");
    overlay.className = "cel-takeover-backdrop";
    overlay.innerHTML = `
        <div class="cel-takeover-card surface-card ${cover.patternCls}" style="background:${escapeHtml(cover.css)}; color:#ffffff;">
            <div class="p-6 sm:p-8 text-center space-y-5 relative z-10">
                <button type="button" id="cel-takeover-x" class="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/25 hover:bg-black/40 text-white font-extrabold cursor-pointer">✕</button>

                <div class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/25 backdrop-blur-md text-xs font-extrabold tracking-wider uppercase">
                    <span>${escapeHtml(milestone.badge)}</span>
                    ${cel.isToday ? `<span>• TODAY!</span>` : ""}
                </div>

                <div class="flex items-center justify-center gap-3 pt-1">
                    ${(cel.honorees || []).length > 0 ? cel.honorees.slice(0, 4).map((p, idx) => `
                        <div class="cel-chibi-party flex flex-col items-center gap-1" style="animation-delay:${idx * 0.22}s;">
                            ${renderAnimatedAvatar(p.avatar, { size: "lg", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                            <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-black/20">${escapeHtml(p.name)}</span>
                        </div>
                    `).join("") : `
                        <div class="cel-float-emblem text-6xl drop-shadow-lg">${emblemIcon}</div>
                    `}
                </div>

                <div class="space-y-1.5">
                    <h2 class="font-display text-3xl sm:text-4xl font-extrabold leading-tight drop-shadow-sm">
                        ${escapeHtml(milestone.headline)}
                    </h2>
                    <p class="text-sm sm:text-base font-bold opacity-95">${escapeHtml(richTitle)}</p>
                    <p class="text-xs sm:text-sm opacity-90 max-w-md mx-auto">
                        ${escapeHtml(cel.customMessage || milestone.subline)}
                    </p>
                </div>

                ${milestone.traditionalGift ? `
                    <div class="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-black/20 text-xs font-bold">
                        <span>🎁 Traditional: ${escapeHtml(milestone.traditionalGift)}</span>
                        <span>•</span>
                        <span>✨ Modern: ${escapeHtml(milestone.modernGift)}</span>
                    </div>
                ` : ""}

                <div class="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button type="button" id="cel-takeover-replay" class="px-4 py-2 rounded-full bg-white/25 hover:bg-white/35 text-white text-xs font-extrabold cursor-pointer">🎉 More Confetti</button>
                    <button type="button" id="cel-takeover-chime" class="px-4 py-2 rounded-full bg-white/25 hover:bg-white/35 text-white text-xs font-extrabold cursor-pointer">🎵 Play Chime</button>
                    <button type="button" id="cel-takeover-png" class="px-4 py-2 rounded-full bg-white text-slate-900 hover:bg-white/90 text-xs font-extrabold shadow-md cursor-pointer">🖼️ Save PNG Card</button>
                </div>

                <div class="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-white/25">
                    <button type="button" id="cel-takeover-studio" class="px-4 py-2 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer">✨ Open Studio &amp; Capture Memory</button>
                    <button type="button" id="cel-takeover-close" class="px-4 py-2 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer">Close</button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    const cleanup = () => {
        if (typeof stopFx === "function") stopFx();
        overlay.remove();
        activeTakeoverCleanup = null;
    };
    activeTakeoverCleanup = cleanup;

    overlay.addEventListener("click", (e) => { if (e.target === overlay) cleanup(); });
    overlay.querySelector("#cel-takeover-x")?.addEventListener("click", cleanup);
    overlay.querySelector("#cel-takeover-close")?.addEventListener("click", cleanup);
    overlay.querySelector("#cel-takeover-replay")?.addEventListener("click", () => launchFestiveParticles(cover.fx || "confetti", 3800));
    overlay.querySelector("#cel-takeover-chime")?.addEventListener("click", () => playCelebrationChime(cel.type));
    overlay.querySelector("#cel-takeover-png")?.addEventListener("click", () => downloadKeepsakeCardPNG(cel));
    overlay.querySelector("#cel-takeover-studio")?.addEventListener("click", () => {
        cleanup();
        if (typeof onOpenStudio === "function") onOpenStudio(cel);
        else openCelebrationStudioModal(cel);
    });
}

export function maybeAutoShowTodayCelebration() {
    const todays = getTodayCelebrations();
    if (todays.length === 0) return;
    const cel = todays[0];
    const storageKey = `nk_cel_shown_${getTodayISO()}_${cel.celebrationKey}`;
    try {
        if (localStorage.getItem(storageKey)) return;
        localStorage.setItem(storageKey, "1");
    } catch (_) { /* ignore */ }
    setTimeout(() => launchCelebrationTakeover(cel), 650);
}

// ============================================================================
// MAIN CELEBRATIONS TAB RENDERER (UNIFIED WITH PROJECTS & SCHEDULE STUDIO)
// ============================================================================

function formatLiveCountdownParts(targetISO) {
    const target = parseLocalISO(targetISO);
    const now = new Date();
    const diffMs = Math.max(0, target.getTime() - now.getTime());
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return { days, hours, mins };
}

function openCelebrationsBackdropModal(currentBackdrop, onSaved = null) {
    let picked = normalizeBackdropId(currentBackdrop || "sakura_dusk");
    openModal("🎨 Celebrations Studio Backdrop Theme", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Pick any of the 14 Luminous Studio backdrops for your Celebrations Studio canvas.</p>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto custom-scroll pr-1">
                ${BOARD_BACKDROPS.map((bd) => `
                    <button type="button" data-cel-bd-pick="${bd.id}" class="p-2 rounded-2xl border text-left transition-all cursor-pointer ${picked === bd.id ? "ring-2 ring-teal-400 border-transparent" : "app-border"}">
                        <div class="h-10 rounded-xl mb-1.5 shadow-inner" style="background:${bd.preview};"></div>
                        <span class="text-[11px] font-extrabold block truncate">${escapeHtml(bd.label)}</span>
                        <span class="text-[9.5px] muted-text block truncate">${escapeHtml(bd.desc)}</span>
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="cel-bd-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="cel-bd-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Apply Theme</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-cel-bd-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    picked = btn.dataset.celBdPick;
                    bodyEl.querySelectorAll("[data-cel-bd-pick]").forEach((x) => {
                        x.classList.toggle("ring-2", x.dataset.celBdPick === picked);
                        x.classList.toggle("ring-teal-400", x.dataset.celBdPick === picked);
                    });
                });
            });
            bodyEl.querySelector("#cel-bd-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#cel-bd-save")?.addEventListener("click", async () => {
                celStore.backdrop = picked;
                await saveUserPrefs({ celBackdrop: picked });
                closeModal();
                showToast("Celebrations Studio theme updated!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

export function renderCelebrationsTab() {
    ensureCelebrationStylesInjected();

    if (state.userPrefs?.celCardDensity === "compact" || state.userPrefs?.celCardDensity === "rich") {
        celStore.cardDensity = state.userPrefs.celCardDensity;
    }
    if (state.userPrefs?.celBackdrop) {
        celStore.backdrop = normalizeBackdropId(state.userPrefs.celBackdrop);
    }

    const backdrop = getBoardBackdropMeta(celStore.backdrop);
    const isRich = celStore.cardDensity !== "compact";
    const allLabels = getCelebrationLabelsCatalog();
    const allProfiles = state.profiles || [];

    const all = getAllCelebrations({ respectProfileFilter: true });
    const q = celStore.searchTerm.trim().toLowerCase();
    const hasActiveFilter = Boolean(
        celStore.categoryFilter !== "all"
        || celStore.honoreeFilter !== "all"
        || celStore.labelFilter !== "all"
        || q
    );

    const filtered = all.filter((c) => {
        if (celStore.categoryFilter !== "all" && c.type !== celStore.categoryFilter) return false;
        if (celStore.honoreeFilter !== "all" && !(c.honoreeIds || []).includes(celStore.honoreeFilter)) return false;
        if (celStore.labelFilter !== "all" && !(c.labels || []).includes(celStore.labelFilter)) return false;
        if (q) {
            const hay = `${c.title || ""} ${c.summary?.richTitle || ""} ${c.milestone?.badge || ""} ${c.milestone?.subtypeLabel || ""} ${c.venue || ""} ${c.customMessage || ""} ${c.notes || ""} ${(c.honorees || []).map((h) => h.name).join(" ")}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const spotlight = all.find((c) => (c.daysLeft ?? 999) >= 0) || all[0] || null;
    const recentForWrapUp = all.filter((c) => c.recentPastDays && c.recentPastDays > 0).slice(0, 2);

    return `
        <div class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-4" id="nk-celebrations-root">

            <!-- 1. NEXT BIG MOMENT SPOTLIGHT (PHASE-AWARE) -->
            ${spotlight ? (() => {
                const cd = formatLiveCountdownParts(spotlight.effectiveDate);
                const spotIcon = getCelebrationIcon(spotlight);
                const spotCover = spotlight.cover;
                const spotSummary = spotlight.summary || getCelebrationSummaryForYear(spotlight);
                const spotPhase = spotlight.phase || getCelebrationPhase(spotlight);
                return `
                    <section
                        class="surface-card rounded-3xl p-5 sm:p-6 text-white relative overflow-hidden ${spotCover.patternCls} ${spotPhase.isToday ? "cel-today-glow" : ""}"
                        style="background:${escapeHtml(spotCover.css)};"
                    >
                        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
                            <div class="flex items-start sm:items-center gap-4 min-w-0">
                                <div class="flex -space-x-2 flex-shrink-0">
                                    ${spotlight.honorees.length > 0 ? spotlight.honorees.slice(0, 3).map((p, i) => `
                                        <div class="${spotPhase.isToday ? "cel-chibi-party" : ""}" style="animation-delay:${i * 0.2}s;">
                                            ${renderAnimatedAvatar(p.avatar, { size: "lg", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                        </div>
                                    `).join("") : `
                                        <div class="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center text-4xl ${spotPhase.showFestiveIcon ? "cel-float-emblem" : ""}">${spotIcon}</div>
                                    `}
                                </div>

                                <div class="min-w-0 space-y-1">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/25 backdrop-blur-sm">
                                            ${spotPhase.isToday ? "🎉 HAPPENING TODAY!" : spotPhase.isCountdown ? "🎉 COUNTDOWN WEEK" : "📅 NEXT UPCOMING MOMENT"}
                                        </span>
                                        <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-black/20">
                                            ${escapeHtml(spotlight.milestone.badge)}
                                        </span>
                                    </div>
                                    <h2 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight truncate">
                                        ${escapeHtml(spotSummary.richTitle)}
                                    </h2>
                                    <p class="text-xs sm:text-sm font-semibold opacity-95">
                                        📅 ${escapeHtml(formatDateShort(spotlight.effectiveDate))}${spotSummary.detailLine ? ` • ${escapeHtml(spotSummary.detailLine)}` : ""}
                                    </p>
                                </div>
                            </div>

                            <div class="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 flex-shrink-0">
                                ${spotPhase.isToday ? `
                                    <button type="button" data-cel-celebrate="${escapeHtml(spotlight.celebrationKey)}" class="px-5 py-2.5 rounded-full bg-white text-slate-900 font-extrabold text-xs sm:text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer">
                                        🎉 Launch Celebration!
                                    </button>
                                ` : `
                                    <div class="flex items-center gap-2" id="cel-live-countdown" data-target-iso="${escapeHtml(spotlight.effectiveDate)}">
                                        <div class="px-3 py-1.5 rounded-2xl bg-black/25 text-center min-w-[54px]">
                                            <span class="block font-display text-xl font-extrabold leading-none" data-cd-days>${cd.days}</span>
                                            <span class="text-[9.5px] font-bold uppercase opacity-80">Days</span>
                                        </div>
                                        <div class="px-3 py-1.5 rounded-2xl bg-black/25 text-center min-w-[54px]">
                                            <span class="block font-display text-xl font-extrabold leading-none" data-cd-hours>${cd.hours}</span>
                                            <span class="text-[9.5px] font-bold uppercase opacity-80">Hrs</span>
                                        </div>
                                        <div class="px-3 py-1.5 rounded-2xl bg-black/25 text-center min-w-[54px]">
                                            <span class="block font-display text-xl font-extrabold leading-none" data-cd-mins>${cd.mins}</span>
                                            <span class="text-[9.5px] font-bold uppercase opacity-80">Min</span>
                                        </div>
                                    </div>
                                `}

                                <div class="flex flex-wrap gap-1.5">
                                    ${spotPhase.isCountdown ? `<button type="button" data-cel-celebrate="${escapeHtml(spotlight.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-white text-slate-900 text-xs font-extrabold cursor-pointer">🎉 Preview</button>` : ""}
                                    <button type="button" data-cel-open="${escapeHtml(spotlight.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-white/25 hover:bg-white/35 text-white text-xs font-extrabold cursor-pointer">✨ Open Studio</button>
                                    <button type="button" data-cel-png="${escapeHtml(spotlight.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer">🖼️ PNG Card</button>
                                </div>
                            </div>
                        </div>
                    </section>
                `;
            })() : ""}

            <!-- 2. POST-EVENT WRAP-UP BANNER (1–5 DAYS AFTER) -->
            ${recentForWrapUp.length > 0 ? `
                <section class="surface-card rounded-2xl p-3.5 border border-emerald-400/45 flex flex-wrap items-center justify-between gap-2" style="background: linear-gradient(135deg, rgba(16,185,129,0.14), rgba(56,189,248,0.10));">
                    <div class="flex items-center gap-2 text-xs font-bold">
                        <span class="text-lg">📸</span>
                        <span>Just celebrated <strong>${escapeHtml(recentForWrapUp[0].summary?.richTitle || recentForWrapUp[0].title)}</strong> (${recentForWrapUp[0].recentPastDays}d ago)? Capture your favorite moment into your Family Life Timeline!</span>
                    </div>
                    <button type="button" data-cel-open-memory="${escapeHtml(recentForWrapUp[0].celebrationKey)}" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-extrabold">✨ Capture Memory →</button>
                </section>
            ` : ""}

            <!-- 3. STUDIO CONTROL BAR -->
            <div class="surface-card rounded-2xl p-3 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" data-cel-filter="all" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${celStore.categoryFilter === "all" ? "btn-primary" : "btn-secondary"}">✨ All (${all.length})</button>
                        ${CELEBRATION_CATEGORIES.map((c) => `
                            <button type="button" data-cel-filter="${c.id}" class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${celStore.categoryFilter === c.id ? "btn-primary" : "btn-secondary"}">
                                ${c.icon} ${escapeHtml(c.label.split(" ")[0])}
                            </button>
                        `).join("")}
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        ${allProfiles.length > 0 ? `
                            <div class="flex flex-wrap items-center gap-1" title="Click any Chibi avatar to filter celebrations for that family member">
                                ${allProfiles.slice(0, 7).map((p) => {
                                    const active = celStore.honoreeFilter === p.id;
                                    return `
                                        <button
                                            type="button"
                                            data-cel-filter-honoree="${escapeHtml(p.id)}"
                                            class="wk-member-filter-btn ${active ? "is-active" : "opacity-90 hover:opacity-100"}"
                                            title="Filter by ${escapeHtml(p.name)}"
                                        >${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false, className: "!w-7 !h-7" })}</button>
                                    `;
                                }).join("")}
                            </div>
                        ` : ""}

                        <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1" title="Rich: full covers, gift guide, venue & next prep step • Compact: slim bars for fast scanning">
                            <button type="button" data-cel-density="rich" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                            <button type="button" data-cel-density="compact" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                        </div>

                        <button type="button" id="cel-backdrop-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Celebrations Studio Backdrop Theme (14 Themes)">🎨</button>
                    </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <input type="search" id="cel-search-inp" value="${escapeHtml(celStore.searchTerm)}" class="app-input px-3 py-1.5 rounded-full text-xs w-44 sm:w-56" placeholder="Search celebrations, venues, people...">

                        <select id="cel-filter-label" class="app-input px-2.5 py-1.5 rounded-full text-[11px] font-semibold">
                            <option value="all" ${celStore.labelFilter === "all" ? "selected" : ""}>All Labels</option>
                            ${allLabels.map((lb) => `<option value="${escapeHtml(lb.id)}" ${celStore.labelFilter === lb.id ? "selected" : ""}>🏷️ ${escapeHtml(lb.label)}</option>`).join("")}
                        </select>

                        ${hasActiveFilter ? `<button type="button" id="cel-clear-filters" class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/18 text-rose-600 dark:text-rose-300 cursor-pointer">Clear ✕</button>` : ""}
                    </div>

                    <button type="button" id="cel-add-new-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-extrabold">+ New Celebration</button>
                </div>
            </div>

            <!-- 4. LUMINOUS CELEBRATION CARDS GRID (TAP ANY CARD TO OPEN STUDIO) -->
            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2.5">
                    <div class="text-5xl">✨</div>
                    <h3 class="font-display font-extrabold text-lg">${hasActiveFilter ? "No celebrations match your filters" : "No celebrations added yet"}</h3>
                    <p class="text-xs muted-text max-w-md mx-auto">Add wedding, dating, home, work, or pet gotcha anniversaries, birthdays, and family gatherings to unlock smart countdowns, Cover Studio, Secret Vaults, and your Clothesline Life Timeline.</p>
                    <button type="button" id="cel-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold mt-1">+ Add Your First Celebration</button>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${filtered.map((cel) => {
                        const celIcon = getCelebrationIcon(cel);
                        const cover = cel.cover;
                        const summary = cel.summary || getCelebrationSummaryForYear(cel);
                        const phase = cel.phase || getCelebrationPhase(cel);
                        const labels = (cel.labels || []).map((lid) => allLabels.find((x) => x.id === lid)).filter(Boolean);
                        const prepTotal = cel.prepChecklist.length;
                        const prepDone = cel.prepChecklist.filter((x) => x.done).length;
                        const prepPct = prepTotal > 0 ? Math.round((prepDone / prepTotal) * 100) : (phase.isToday ? 100 : 0);
                        const nextPrep = isRich ? cel.prepChecklist.find((x) => !x.done) : null;
                        const secret = getSecretVaultForCelebration(cel.celebrationKey);
                        const hasSecret = Boolean(secret.giftIdeas || secret.hidingSpot || secret.surprisePlan);
                        const memoriesCount = getPastMemoriesForCelebration(cel).length;
                        const linksCount = (cel.links || []).length;
                        const countChip = phase.isToday
                            ? "🎉 TODAY!"
                            : (cel.daysLeft !== null && cel.daysLeft < 0)
                                ? `${Math.abs(cel.daysLeft)}d ago`
                                : cel.daysLeft === 1
                                    ? "🎉 Tomorrow!"
                                    : phase.isCountdown
                                        ? `🎉 In ${cel.daysLeft}d`
                                        : `In ${cel.daysLeft}d`;

                        const fullTintStyle = cover.mode === "full"
                            ? `--card-tint-bg:${cover.tintLight}; --card-tint-bg-dark:${cover.tintDark}; --card-tint-border:${cover.border};`
                            : "";
                        const showMicroBar = prepTotal > 0 || phase.isToday;
                        const hasQuickAction = phase.showFestiveIcon || phase.isMemory;
                        const hasMetaStats = Boolean(prepTotal > 0 || hasSecret || cel.wishes.length > 0 || linksCount > 0 || memoriesCount > 0);

                        return `
                            <article
                                data-cel-card="${escapeHtml(cel.celebrationKey)}"
                                class="wk-project-card rounded-2xl overflow-hidden flex flex-col justify-between !cursor-pointer ${cover.mode === "full" ? "is-full-tint" : ""} ${!isRich ? "is-compact" : ""} ${phase.isToday ? "cel-today-glow" : ""}"
                                style="${fullTintStyle}"
                                title="Click to open Celebration Studio"
                            >
                                <div class="wk-card-cover-banner ${isRich ? cover.patternCls : ""}" style="background:${escapeHtml(cover.css)}; ${cover.mode === "full" ? "height: 8px;" : ""}"></div>

                                <div class="wk-card-body p-3.5 flex flex-col gap-2 flex-1">
                                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                                        <div class="flex flex-wrap items-center gap-1">
                                            <span class="wk-label-pill" style="background:${escapeHtml(cover.accent)};">
                                                ${escapeHtml(cel.milestone.badge)}
                                            </span>
                                            ${labels.map((lb) => `
                                                <span class="wk-label-pill" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>
                                            `).join("")}
                                        </div>
                                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${phase.isToday ? "bg-rose-500 text-white" : phase.isCountdown ? "bg-pink-500/20 text-pink-600 dark:text-pink-300" : "app-pill"}">
                                            ${escapeHtml(countChip)}
                                        </span>
                                    </div>

                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0 flex-1 space-y-0.5">
                                            <h3 class="font-display font-extrabold ${isRich ? "text-sm sm:text-base" : "text-xs sm:text-sm"} leading-snug break-words">${escapeHtml(summary.richTitle)}</h3>
                                            <p class="text-[11px] font-semibold muted-text">
                                                📅 ${escapeHtml(formatDateShort(cel.effectiveDate))}
                                                ${cel.time ? ` • ${escapeHtml(formatTime12h(cel.time))}` : ""}
                                                ${cel.type === "anniversary" && cel.milestone.years > 0 ? ` • ${escapeHtml(cel.milestone.specialTag)}` : ""}
                                                ${cel.recurring === "yearly" ? " • 🔁 Yearly" : ""}
                                            </p>
                                        </div>
                                        ${cel.honorees.length > 0 ? `
                                            <div class="flex items-center -space-x-1.5 flex-shrink-0">
                                                ${cel.honorees.slice(0, 3).map((p) => renderAnimatedAvatar(p.avatar, { size: isRich ? "sm" : "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })).join("")}
                                            </div>
                                        ` : `<span class="text-xl flex-shrink-0">${celIcon}</span>`}
                                    </div>

                                    ${isRich ? `
                                        ${(cel.milestone.traditionalGift || cel.budget > 0) ? `
                                            <div class="flex flex-wrap items-center gap-1">
                                                ${cel.milestone.traditionalGift ? `<span class="wk-card-pro-pill">🎁 ${escapeHtml(cel.milestone.traditionalGift)} / ${escapeHtml(cel.milestone.modernGift)}</span>` : ""}
                                                ${cel.budget > 0 ? `<span class="wk-card-pro-pill font-mono">💰 ${formatCurrency(cel.budget)}</span>` : ""}
                                            </div>
                                        ` : ""}

                                        ${cel.venue ? `<div class="text-[11px] truncate">${renderLocationLinkHtml(cel.venue)}</div>` : ""}

                                        ${cel.customMessage ? `<p class="text-[11px] muted-text italic line-clamp-2 leading-snug">"${escapeHtml(cel.customMessage)}"</p>` : ""}

                                        ${nextPrep ? `
                                            <div class="wk-next-step-pill">
                                                <span class="text-teal-500 flex-shrink-0">↳</span>
                                                <span class="truncate">Next: ${escapeHtml(nextPrep.title)}</span>
                                            </div>
                                        ` : ""}
                                    ` : ""}

                                    ${(hasMetaStats || hasQuickAction) ? `
                                        <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10.5px] font-bold muted-text mt-auto">
                                            <div class="flex flex-wrap items-center gap-1.5">
                                                ${prepTotal > 0 ? `<span class="px-1.5 py-0.2 rounded-md ${prepDone === prepTotal ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : ""}">☑️ ${prepDone}/${prepTotal}</span>` : ""}
                                                ${hasSecret ? `<span class="text-violet-600 dark:text-violet-300" title="Secret Surprise saved privately">🔒 Secret</span>` : ""}
                                                ${cel.wishes.length > 0 ? `<span>💌 ${cel.wishes.length}</span>` : ""}
                                                ${linksCount > 0 ? `<span>🔗 ${linksCount}</span>` : ""}
                                                ${memoriesCount > 0 ? `<span>📸 ${memoriesCount}</span>` : ""}
                                            </div>

                                            ${hasQuickAction ? `
                                                <div class="flex items-center gap-1 ml-auto">
                                                    ${phase.showFestiveIcon ? `<button type="button" data-cel-celebrate="${escapeHtml(cel.celebrationKey)}" class="btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold" title="Launch Celebration FX">🎉</button>` : ""}
                                                    ${phase.isMemory ? `<button type="button" data-cel-open-memory="${escapeHtml(cel.celebrationKey)}" class="btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold">📸 Memory</button>` : ""}
                                                </div>
                                            ` : ""}
                                        </div>
                                    ` : ""}
                                </div>

                                ${showMicroBar ? `
                                    <div class="wk-card-micro-bar" title="Prep progress: ${prepPct}%">
                                        <div class="wk-card-micro-fill ${prepPct >= 100 ? "is-complete" : ""}" style="width:${prepPct}%;"></div>
                                    </div>
                                ` : ""}
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

export function bindCelebrationsTabEvents(container, rerenderFn = null) {
    if (!container) return;
    cleanupCelebrationsTimers();

    const all = getAllCelebrations({ respectProfileFilter: true });
    const findByKey = (key) => all.find((c) => c.celebrationKey === key);

    const cdEl = container.querySelector("#cel-live-countdown");
    if (cdEl && cdEl.dataset.targetIso) {
        const targetISO = cdEl.dataset.targetIso;
        celebrationCountdownInterval = setInterval(() => {
            if (!document.body.contains(cdEl)) {
                cleanupCelebrationsTimers();
                return;
            }
            const parts = formatLiveCountdownParts(targetISO);
            const dEl = cdEl.querySelector("[data-cd-days]");
            const hEl = cdEl.querySelector("[data-cd-hours]");
            const mEl = cdEl.querySelector("[data-cd-mins]");
            if (dEl) dEl.textContent = String(parts.days);
            if (hEl) hEl.textContent = String(parts.hours);
            if (mEl) mEl.textContent = String(parts.mins);
        }, 30000);
    }

    container.querySelectorAll("[data-cel-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            celStore.categoryFilter = btn.dataset.celFilter || "all";
            if (typeof rerenderFn === "function") rerenderFn();
        });
    });

    container.querySelectorAll("[data-cel-filter-honoree]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.celFilterHonoree;
            celStore.honoreeFilter = celStore.honoreeFilter === id ? "all" : id;
            if (typeof rerenderFn === "function") rerenderFn();
        });
    });

    container.querySelectorAll("[data-cel-density]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            celStore.cardDensity = btn.dataset.celDensity === "compact" ? "compact" : "rich";
            await saveUserPrefs({ celCardDensity: celStore.cardDensity });
            if (typeof rerenderFn === "function") rerenderFn();
        });
    });

    container.querySelector("#cel-backdrop-btn")?.addEventListener("click", () => {
        openCelebrationsBackdropModal(celStore.backdrop, rerenderFn);
    });

    container.querySelector("#cel-search-inp")?.addEventListener("input", (e) => {
        const pos = e.target.selectionStart || e.target.value.length;
        celStore.searchTerm = e.target.value;
        if (typeof rerenderFn === "function") {
            rerenderFn();
            const nextInp = container.querySelector("#cel-search-inp");
            if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
        }
    });

    container.querySelector("#cel-filter-label")?.addEventListener("change", (e) => {
        celStore.labelFilter = e.target.value || "all";
        if (typeof rerenderFn === "function") rerenderFn();
    });

    container.querySelector("#cel-clear-filters")?.addEventListener("click", () => {
        celStore.categoryFilter = "all";
        celStore.honoreeFilter = "all";
        celStore.labelFilter = "all";
        celStore.searchTerm = "";
        if (typeof rerenderFn === "function") rerenderFn();
    });

    const openNew = () => openCelebrationEditorModal(null, { onSaved: rerenderFn });
    container.querySelector("#cel-add-new-btn")?.addEventListener("click", openNew);
    container.querySelector("#cel-empty-add-btn")?.addEventListener("click", openNew);

    container.querySelectorAll("[data-cel-celebrate]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = findByKey(btn.dataset.celCelebrate);
            if (cel) launchCelebrationTakeover(cel, { onOpenStudio: (c) => openCelebrationStudioModal(c, { onSaved: rerenderFn }) });
        });
    });

    container.querySelectorAll("[data-cel-png]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = findByKey(btn.dataset.celPng);
            if (cel) downloadKeepsakeCardPNG(cel);
        });
    });

    container.querySelectorAll("[data-cel-open]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = findByKey(btn.dataset.celOpen);
            if (cel) openCelebrationStudioModal(cel, { onSaved: rerenderFn });
        });
    });

    container.querySelectorAll("[data-cel-open-memory]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = findByKey(btn.dataset.celOpenMemory);
            if (cel) openCelebrationStudioModal(cel, { initialRightTab: "memory", onSaved: rerenderFn });
        });
    });

    container.querySelectorAll("[data-cel-card]").forEach((cardEl) => {
        cardEl.addEventListener("click", (e) => {
            if (e.target.closest("button, a")) return;
            const cel = findByKey(cardEl.dataset.celCard);
            if (cel) openCelebrationStudioModal(cel, { onSaved: rerenderFn });
        });
    });
}

// ============================================================================
// 2-COLUMN CELEBRATION STUDIO (INLINE EDITING — IDENTICAL TO PROJECTS STUDIO)
// ============================================================================

export function openCelebrationStudioModal(celObj, { initialRightTab = "wishes", onSaved = null } = {}) {
    if (!celObj) return;
    ensureCelebrationStylesInjected();

    let liveCel = {
        ...celObj,
        anniversarySubtype: celObj.type === "anniversary" ? inferAnniversarySubtype(celObj) : "",
        originDate: String(celObj.originDate || celObj.date || getTodayISO()).slice(0, 10),
        time: String(celObj.time || ""),
        recurring: celObj.recurring || "yearly",
        honoreeIds: Array.isArray(celObj.honoreeIds) ? [...celObj.honoreeIds] : [],
        labels: Array.isArray(celObj.labels) ? [...celObj.labels] : [],
        links: normalizeCelLinks(celObj),
        prepChecklist: (celObj.prepChecklist || []).map((x) => ({ ...x })),
        wishes: (celObj.wishes || []).map((w) => ({ ...w })),
        coverColor: String(celObj.coverColor || ""),
        coverPattern: String(celObj.coverPattern || "none"),
        coverMode: celObj.coverMode === "full" ? "full" : "banner",
        venue: String(celObj.venue || ""),
        budget: Number(celObj.budget) || 0,
        giftLink: String(celObj.giftLink || ""),
        customMessage: String(celObj.customMessage || ""),
        notes: String(celObj.notes || "")
    };

    let openPanel = ""; // "" | "cover" | "details" | "dates" | "labels" | "honorees" | "checklist" | "link"
    let rightTab = initialRightTab; // 'wishes' | 'card' | 'memory'
    let secretRevealed = false;
    let newLabelColor = "#ec4899";
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";

    const recomputeDerived = () => {
        const isYearly = (liveCel.recurring || "once") === "yearly";
        liveCel.date = liveCel.originDate;
        liveCel.effectiveDate = isYearly ? getNextAnnualDate(liveCel.originDate) : liveCel.originDate;
        liveCel.daysLeft = getDaysFromToday(liveCel.effectiveDate);
        liveCel.isToday = liveCel.daysLeft === 0;
        liveCel.honorees = (liveCel.honoreeIds || []).map((id) => getProfileById(id)).filter(Boolean);
        liveCel.cover = resolveCelebrationCoverVisual(liveCel);
        liveCel.milestone = computeCelebrationMilestone(liveCel);
        liveCel.phase = getCelebrationPhase(liveCel);
        liveCel.summary = getCelebrationSummaryForYear(liveCel);
    };

    const persistCelebration = async (patch = {}) => {
        recomputeDerived();
        liveCel = await ensureCelebrationReminderPersisted(liveCel);
        if (!state.householdId || liveCel.source !== "reminder") return;
        await updateDoc(householdDocRef(state.householdId, "reminders", liveCel.id), {
            title: liveCel.title,
            type: liveCel.type,
            anniversarySubtype: liveCel.type === "anniversary" ? inferAnniversarySubtype(liveCel) : "",
            date: liveCel.originDate,
            time: liveCel.time,
            recurring: liveCel.recurring,
            profileId: liveCel.linkedProfileId || (liveCel.honoreeIds.length === 1 ? liveCel.honoreeIds[0] : "all"),
            honoreeIds: liveCel.honoreeIds,
            coverColor: liveCel.coverColor,
            coverPattern: liveCel.coverPattern,
            coverMode: liveCel.coverMode,
            labels: liveCel.labels,
            links: liveCel.links,
            venue: liveCel.venue,
            budget: liveCel.budget,
            giftLink: liveCel.giftLink,
            customMessage: liveCel.customMessage,
            notes: liveCel.notes,
            prepChecklist: liveCel.prepChecklist,
            wishes: liveCel.wishes,
            updatedAt: serverTimestamp(),
            ...patch
        });
        if (typeof onSaved === "function") onSaved();
    };

    const renderBody = (bodyEl) => {
        recomputeDerived();
        const cover = liveCel.cover;
        const milestone = liveCel.milestone;
        const phase = liveCel.phase;
        const celIcon = getCelebrationIcon(liveCel);
        const cat = getCelebrationCategoryMeta(liveCel.type);
        const subMeta = liveCel.type === "anniversary" ? getAnniversarySubtypeMeta(liveCel) : null;
        const allLabels = getCelebrationLabelsCatalog();
        const activeLabels = liveCel.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const secret = getSecretVaultForCelebration(liveCel.celebrationKey);
        const pastMemories = getPastMemoriesForCelebration(liveCel);
        const prepDone = liveCel.prepChecklist.filter((i) => i.done).length;
        const prepTotal = liveCel.prepChecklist.length;
        const prepPct = prepTotal > 0 ? Math.round((prepDone / prepTotal) * 100) : 0;
        const customHex = /^#[0-9a-f]{6}$/i.test(liveCel.coverColor) ? liveCel.coverColor : cover.accent;
        const safeEditHex = /^#[0-9a-f]{6}$/i.test(editingLabelColor) ? editingLabelColor : "#6366f1";
        const safeNewHex = /^#[0-9a-f]{6}$/i.test(newLabelColor) ? newLabelColor : "#ec4899";
        const rerender = () => renderBody(bodyEl);

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <div class="wk-cd-cover-hero ${cover.patternCls} -mx-1 -mt-1" style="background:${escapeHtml(cover.css)};">
                    <span class="${phase.isToday ? "wk-session-live-pill" : "wk-session-countdown-pill"}">
                        ${phase.isToday ? "🎉 HAPPENING TODAY!" : `${escapeHtml(milestone.badge)}${liveCel.daysLeft > 0 ? ` • In ${liveCel.daysLeft}d` : ""}`}
                    </span>
                    <button type="button" data-cs-panel="cover" class="px-2.5 py-1 rounded-full bg-black/30 hover:bg-black/45 text-white text-[10px] font-extrabold backdrop-blur-sm cursor-pointer">
                        🎨 Edit Cover
                    </button>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold subtle-card">
                            ${celIcon} ${escapeHtml(subMeta ? subMeta.label : cat.label)}
                        </span>
                        <button type="button" data-cs-panel="cover" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "cover" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">
                            🎨 Cover
                        </button>
                        <button type="button" id="cs-play-chime" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold subtle-card hover:brightness-105 cursor-pointer" title="Play soft music-box celebration chime">
                            🎵 Chime
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" id="cs-celebrate-now" class="${phase.showFestiveIcon ? "btn-primary" : "btn-secondary"} px-3.5 py-1.5 rounded-full text-[11px] font-extrabold">
                            ${phase.isToday ? "🎉 Celebrate!" : phase.isCountdown ? "🎉 Celebrate" : "✨ Preview FX"}
                        </button>
                        <button type="button" id="cs-dl-png" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">🖼️ PNG Card</button>
                        ${liveCel.source === "reminder" ? `<button type="button" id="cs-del-cel" class="btn-danger px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Delete celebration">🗑</button>` : ""}
                    </div>
                </div>

                ${openPanel === "cover" ? `
                    <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-extrabold">🎨 Celebration Cover Studio</span>
                            <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                        </div>

                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">16 Luminous Gradients</p>
                            <div class="grid grid-cols-4 sm:grid-cols-9 gap-1.5">
                                <button type="button" data-cs-set-cover="" class="h-8 rounded-xl border text-[10px] font-bold btn-secondary ${!liveCel.coverColor ? "ring-2 ring-teal-400" : ""}">Auto</button>
                                ${CARD_COVER_PRESETS.map((cp) => `
                                    <button
                                        type="button"
                                        data-cs-set-cover="${cp.id}"
                                        title="${escapeHtml(cp.label)}"
                                        class="h-8 rounded-xl border-2 cursor-pointer transition-transform hover:scale-105 ${liveCel.coverColor === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}"
                                        style="background:${cp.css};"
                                    ></button>
                                `).join("")}
                            </div>
                        </div>

                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">20 Solid Colors &amp; Custom Wheel</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${COLOR_SWATCHES.map((hex) => `
                                    <button type="button" data-cs-set-cover="${hex}" class="w-5 h-5 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${liveCel.coverColor === hex ? "border-white ring-2 ring-teal-400 scale-110" : "border-white/40"}" style="background:${hex};"></button>
                                `).join("")}
                                <label class="wk-color-wheel-wrap" title="Pick any custom hex cover color">
                                    <input type="color" id="cs-custom-cover-color" value="${escapeHtml(customHex)}">
                                    <span>Custom</span>
                                </label>
                            </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                            <div class="space-y-1">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">8 Pattern Overlays</span>
                                <div class="flex flex-wrap gap-1">
                                    ${CARD_COVER_PATTERNS.map((pat) => `
                                        <button type="button" data-cs-set-pattern="${pat.id}" class="px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${liveCel.coverPattern === pat.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(pat.label)}</button>
                                    `).join("")}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Card Display Style</span>
                                <div class="flex flex-wrap gap-1">
                                    <button type="button" data-cs-set-mode="banner" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveCel.coverMode === "banner" ? "btn-primary" : "btn-secondary"}">Top Banner</button>
                                    <button type="button" data-cs-set-mode="full" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveCel.coverMode === "full" ? "btn-primary" : "btn-secondary"}">✨ Full Tinted Glass</button>
                                </div>
                            </div>
                        </div>
                    </div>
                ` : ""}

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div class="lg:col-span-7 space-y-4">
                        <div class="flex items-center gap-2">
                            <span class="text-2xl flex-shrink-0">${celIcon}</span>
                            <input id="cs-title-input" value="${escapeHtml(liveCel.title)}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none" placeholder="Celebration title...">
                        </div>

                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-cs-panel="details" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "details" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📋 Details</button>
                            <button type="button" data-cs-panel="dates" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "dates" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🕒 Date &amp; Repeat</button>
                            <button type="button" data-cs-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-cs-panel="honorees" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "honorees" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">👥 Honorees</button>
                            <button type="button" data-cs-panel="checklist" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "checklist" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">☑️ Templates</button>
                            <button type="button" data-cs-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 URL Link</button>
                        </div>

                        <div class="flex flex-wrap items-start gap-4 pt-0.5">
                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Labels</p>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${activeLabels.map((lb) => `<button type="button" data-cs-panel="labels" class="wk-label-pill !text-[10.5px] !py-1 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                                    <button type="button" data-cs-panel="labels" class="w-7 h-7 rounded-lg subtle-card font-extrabold text-sm flex items-center justify-center cursor-pointer" title="Add or Edit Labels">+</button>
                                </div>
                            </div>

                            ${liveCel.honorees.length > 0 ? `
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Celebrating</p>
                                    <div class="flex items-center gap-1">
                                        ${liveCel.honorees.map((p) => renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false, className: "!w-7 !h-7" })).join("")}
                                        <button type="button" data-cs-panel="honorees" class="w-7 h-7 rounded-full subtle-card font-extrabold text-sm flex items-center justify-center cursor-pointer">+</button>
                                    </div>
                                </div>
                            ` : ""}

                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Event Date</p>
                                <button type="button" data-cs-panel="dates" class="px-2.5 py-1 rounded-lg subtle-card text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                                    <span>📅</span>
                                    <span>${escapeHtml(formatDateShort(liveCel.effectiveDate))}${liveCel.time ? ` • ${escapeHtml(formatTime12h(liveCel.time))}` : ""}</span>
                                </button>
                            </div>
                        </div>

                        ${(milestone.traditionalGift || liveCel.venue || liveCel.budget > 0 || (liveCel.type === "anniversary" && milestone.years > 0)) ? `
                            <div class="subtle-card p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div class="flex flex-wrap items-center gap-2">
                                    ${liveCel.type === "anniversary" && milestone.years > 0 ? `<span class="wk-card-pro-pill font-bold">${celIcon} ${escapeHtml(milestone.specialTag)}</span>` : ""}
                                    ${milestone.traditionalGift ? `<span class="wk-card-pro-pill">🎁 ${escapeHtml(milestone.ordinal)} Yr: ${escapeHtml(milestone.traditionalGift)} • ${escapeHtml(milestone.modernGift)}${milestone.flower ? ` • 🌸 ${escapeHtml(milestone.flower)}` : ""}</span>` : ""}
                                    ${liveCel.budget > 0 ? `<span class="wk-card-pro-pill font-mono font-bold">💰 Budget: ${formatCurrency(liveCel.budget)}</span>` : ""}
                                    ${liveCel.venue ? `<span class="inline-flex items-center gap-1 text-[11px]">${renderLocationLinkHtml(liveCel.venue)}</span>` : ""}
                                </div>
                                <button type="button" data-cs-panel="details" class="text-[10.5px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Edit</button>
                            </div>
                        ` : ""}

                        ${openPanel === "details" ? `
                            <form id="cs-details-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Edit Celebration Details</span>
                                    <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Occasion Type</label>
                                        <select name="type" id="cs-det-type" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                            ${CELEBRATION_CATEGORIES.map((c) => `<option value="${c.id}" ${liveCel.type === c.id ? "selected" : ""}>${c.icon} ${escapeHtml(c.label)}</option>`).join("")}
                                        </select>
                                    </div>
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Budget ($)</label>
                                        <input type="number" min="0" step="5" name="budget" value="${liveCel.budget > 0 ? liveCel.budget : ""}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="e.g., 250">
                                    </div>
                                </div>
                                <div id="cs-det-subtype-wrap" class="${liveCel.type === "anniversary" ? "" : "hidden"}">
                                    <label class="block text-[10px] muted-text mb-0.5">Anniversary Type (Syncs to Life Timeline)</label>
                                    <select name="anniversarySubtype" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                        ${ANNIVERSARY_SUBTYPES.map((s) => `<option value="${s.id}" ${inferAnniversarySubtype(liveCel) === s.id ? "selected" : ""}>${s.icon} ${escapeHtml(s.label)}</option>`).join("")}
                                    </select>
                                </div>
                                <div>
                                    <label class="block text-[10px] muted-text mb-0.5">Venue / Restaurant / Address (Clickable Maps Link)</label>
                                    <input name="venue" value="${escapeHtml(liveCel.venue)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., Scenic Italian Bistro, Home">
                                </div>
                                <div>
                                    <label class="block text-[10px] muted-text mb-0.5">Custom Keepsake Greeting Message</label>
                                    <textarea name="customMessage" rows="2" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Heartfelt message shown on your Celebration Card...">${escapeHtml(liveCel.customMessage)}</textarea>
                                </div>
                                <div class="flex justify-end gap-2 pt-0.5">
                                    <button type="button" data-cs-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Details</button>
                                </div>
                            </form>
                        ` : ""}

                        ${openPanel === "dates" ? `
                            <form id="cs-dates-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🕒 Original Date, Time &amp; Repeat (Year calculates milestone!)</span>
                                    <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div><label class="block text-[10px] muted-text mb-0.5">Original / Event Date</label><input type="date" name="date" required value="${escapeHtml(liveCel.originDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">Time (Optional)</label><input type="time" name="time" value="${escapeHtml(liveCel.time)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"></div>
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Repeat</label>
                                        <select name="recurring" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                            <option value="yearly" ${liveCel.recurring === "yearly" ? "selected" : ""}>Every Year</option>
                                            <option value="once" ${liveCel.recurring !== "yearly" ? "selected" : ""}>One-Time</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="flex justify-end gap-2">
                                    <button type="button" data-cs-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Date</button>
                                </div>
                            </form>
                        ` : ""}

                        ${openPanel === "labels" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🏷️ Celebration Labels (20 Colors + Custom Wheel)</span>
                                    <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-0.5">
                                    ${allLabels.map((lb) => {
                                        const on = liveCel.labels.includes(lb.id);
                                        if (editingLabelId === lb.id) {
                                            return `
                                                <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-teal-400/50 space-y-2">
                                                    <div class="flex gap-1.5">
                                                        <input id="cs-edit-lbl-name" value="${escapeHtml(lb.label)}" class="app-input flex-1 px-2.5 py-1 rounded-lg text-xs font-bold">
                                                        <button type="button" id="cs-edit-lbl-save" class="btn-primary px-3 py-1 rounded-lg text-[11px] font-bold">Save</button>
                                                        <button type="button" id="cs-edit-lbl-cancel" class="btn-secondary px-2 py-1 rounded-lg text-[11px]">✕</button>
                                                    </div>
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        ${COLOR_SWATCHES.map((hex) => `<button type="button" data-cs-edit-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${editingLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                                        <label class="wk-color-wheel-wrap"><input type="color" id="cs-edit-lbl-wheel" value="${escapeHtml(safeEditHex)}"><span>Custom</span></label>
                                                    </div>
                                                </div>
                                            `;
                                        }
                                        return `
                                            <div class="flex items-center gap-1.5">
                                                <button type="button" data-cs-toggle-label="${escapeHtml(lb.id)}" class="flex-1 text-left px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center justify-between cursor-pointer ${on ? "ring-2 ring-white/90" : "opacity-80 hover:opacity-100"}" style="background:${escapeHtml(lb.color)};">
                                                    <span>${escapeHtml(lb.label)}</span>
                                                    <span>${on ? "✓" : ""}</span>
                                                </button>
                                                <button type="button" class="cs-start-edit-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}" title="Edit label">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                <button type="button" class="cs-delete-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}" title="Delete label">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                            </div>
                                        `;
                                    }).join("")}
                                </div>
                                <div class="pt-2 border-t app-border space-y-2">
                                    <div class="flex gap-1.5">
                                        <input id="cs-new-label-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Create new label (e.g., Date Night, Cake Ordered)...">
                                        <button type="button" id="cs-create-label-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold">+ Create</button>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        ${COLOR_SWATCHES.map((hex) => `<button type="button" data-cs-new-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${newLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                        <label class="wk-color-wheel-wrap"><input type="color" id="cs-new-lbl-wheel" value="${escapeHtml(safeNewHex)}"><span>Custom</span></label>
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        ${openPanel === "honorees" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">👥 Who Are We Celebrating?</span>
                                    <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${(state.profiles || []).map((p) => {
                                        const on = liveCel.honoreeIds.includes(p.id);
                                        return `
                                            <button type="button" data-cs-toggle-honoree="${escapeHtml(p.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${on ? "bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200" : "subtle-card"}">
                                                ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                                <span>${escapeHtml(p.name)}</span>
                                                ${on ? "<span>✓</span>" : ""}
                                            </button>
                                        `;
                                    }).join("")}
                                </div>
                            </div>
                        ` : ""}

                        ${openPanel === "checklist" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">☑️ 1-Click Celebration Prep Templates</span>
                                    <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${CELEBRATION_PREP_TEMPLATES.map((tpl) => `
                                        <button type="button" data-cs-tpl="${tpl.id}" class="wk-agenda-tpl-chip">
                                            <span>${tpl.icon}</span><span>${escapeHtml(tpl.label)}</span>
                                        </button>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        ${openPanel === "link" ? `
                            <form id="cs-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach Link (Restaurant, Registry, Photo Album)</span>
                                    <button type="button" data-cs-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (e.g., OpenTable Reservation, Gift List)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        ${liveCel.links.length > 0 ? `
                            <div class="space-y-1.5">
                                <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text">🔗 Links (${liveCel.links.length})</h4>
                                ${liveCel.links.map((lk) => `
                                    <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                        <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                        <button type="button" class="cs-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>
                                    </div>
                                `).join("")}
                            </div>
                        ` : ""}

                        <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <h4 class="font-display font-extrabold text-xs sm:text-sm">☑️ Celebration Prep Checklist (${prepDone}/${prepTotal})</h4>
                                <button type="button" data-cs-panel="checklist" class="btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-bold">✨ Templates</button>
                            </div>

                            ${prepTotal > 0 ? `
                                <div class="flex items-center gap-2">
                                    <span class="text-[10.5px] font-mono font-extrabold muted-text w-8">${prepPct}%</span>
                                    <div class="flex-1 h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full wk-cl-shimmer-bar ${prepPct === 100 ? "is-complete" : ""}" style="width:${prepPct}%;"></div>
                                    </div>
                                </div>
                                <div class="space-y-1.5">
                                    ${liveCel.prepChecklist.map((it) => `
                                        <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/55 dark:bg-black/20 text-xs">
                                            <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                                <input type="checkbox" class="app-checkbox cs-prep-cb !w-4 !h-4 flex-shrink-0" data-item-id="${escapeHtml(it.id)}" ${it.done ? "checked" : ""}>
                                                <span class="break-words ${it.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(it.title)}</span>
                                            </label>
                                            <button type="button" class="cs-prep-rm text-xs muted-text hover:text-rose-500 px-1 cursor-pointer" data-item-id="${escapeHtml(it.id)}">✕</button>
                                        </div>
                                    `).join("")}
                                </div>
                            ` : `<p class="text-xs muted-text">Add prep steps below or tap <strong>✨ Templates</strong> for ready-made checklists.</p>`}

                            <form id="cs-prep-add-form" class="flex gap-1.5 pt-1">
                                <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add prep step (e.g., Book dinner, order cake)...">
                                <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                            </form>
                        </div>

                        <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-violet-400/45" style="background: linear-gradient(145deg, rgba(139,92,246,0.12), rgba(236,72,153,0.08));">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h4 class="font-display font-extrabold text-xs sm:text-sm text-violet-700 dark:text-violet-300">🔒 Secret Surprise Vault (Only You)</h4>
                                    <p class="text-[10.5px] muted-text">Saved in your private Firestore vault—completely hidden from other family accounts.</p>
                                </div>
                                <button type="button" id="cs-toggle-secret" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-extrabold">
                                    ${secretRevealed ? "🙈 Hide Secret" : "👁 Reveal Secret"}
                                </button>
                            </div>

                            <form id="cs-secret-form" class="space-y-2 ${secretRevealed ? "" : "cel-secret-blur"}">
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input name="giftIdeas" value="${escapeHtml(secret.giftIdeas || "")}" class="app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Secret gift idea(s)...">
                                    <input name="hidingSpot" value="${escapeHtml(secret.hidingSpot || "")}" class="app-input px-3 py-1.5 rounded-xl text-xs" placeholder="Hiding spot / order #...">
                                </div>
                                <textarea name="surprisePlan" rows="2" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Secret dinner reservation, ring size, or surprise notes...">${escapeHtml(secret.surprisePlan || "")}</textarea>
                                <div class="flex justify-end">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-[11px] font-extrabold">🔒 Save to Private Vault</button>
                                </div>
                            </form>
                        </div>
                    </div>

                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3.5">
                        <div class="subtle-card p-1 rounded-full grid grid-cols-3 gap-1">
                            <button type="button" data-cs-rtab="wishes" class="py-1.5 rounded-full text-[10.5px] font-extrabold cursor-pointer ${rightTab === "wishes" ? "btn-primary" : "muted-text"}">💌 Wishes</button>
                            <button type="button" data-cs-rtab="card" class="py-1.5 rounded-full text-[10.5px] font-extrabold cursor-pointer ${rightTab === "card" ? "btn-primary" : "muted-text"}">🖼️ Card</button>
                            <button type="button" data-cs-rtab="memory" class="py-1.5 rounded-full text-[10.5px] font-extrabold cursor-pointer ${rightTab === "memory" ? "btn-primary" : "muted-text"}">✨ Memory</button>
                        </div>

                        ${rightTab === "wishes" ? `
                            <div class="space-y-3">
                                <form id="cs-wish-form" class="space-y-2">
                                    <textarea id="cs-wish-input" rows="2" required class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Leave a warm wish, toast, or love note..."></textarea>
                                    <div class="flex justify-end">
                                        <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">💌 Post Wish</button>
                                    </div>
                                </form>

                                <div class="space-y-2.5 max-h-[370px] overflow-y-auto custom-scroll pr-1">
                                    ${liveCel.wishes.length === 0 ? `
                                        <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">Be the first to leave a wish or note on the wall! 💛</p>
                                    ` : liveCel.wishes.map((w) => `
                                        <div class="flex items-start gap-2.5 text-xs">
                                            ${renderAnimatedAvatar(w.authorAvatar || "chibi-star", { size: "xs", photoUrl: w.authorPhotoUrl || "", name: w.authorName || "Family", interactive: false, className: "!w-7 !h-7 flex-shrink-0 mt-0.5" })}
                                            <div class="min-w-0 flex-1 space-y-1">
                                                <div class="flex items-center justify-between gap-1">
                                                    <span class="font-extrabold">${escapeHtml(w.authorName || "Family")}</span>
                                                    ${w.authorUid === state.userId ? `<button type="button" class="cs-wish-del text-[10px] text-rose-500 font-bold cursor-pointer" data-wish-id="${escapeHtml(w.id)}">✕</button>` : ""}
                                                </div>
                                                <div class="subtle-card px-3 py-2 rounded-2xl whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(w.text)}</div>
                                            </div>
                                        </div>
                                    `).join("")}
                                </div>
                            </div>
                        ` : rightTab === "card" ? `
                            <div class="space-y-3">
                                <div class="rounded-3xl p-4 text-center text-white space-y-2 shadow-md relative overflow-hidden ${cover.patternCls}" style="background:${escapeHtml(cover.css)};">
                                    <div class="rounded-2xl bg-white/92 text-slate-900 p-4 space-y-2 relative z-10">
                                        <span class="text-[9.5px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style="background:${escapeHtml(cover.accent)}22; color:${escapeHtml(cover.accent)};">${escapeHtml(milestone.badge)}</span>
                                        <div class="text-3xl">${celIcon}</div>
                                        <p class="font-display font-extrabold text-base leading-tight">${escapeHtml(milestone.headline)}</p>
                                        <p class="text-xs font-bold" style="color:${escapeHtml(cover.accent)};">${escapeHtml(liveCel.honorees.map((p) => p.name).join(" & ") || liveCel.title)}</p>
                                        <p class="text-[11px] italic text-slate-600 leading-relaxed">"${escapeHtml(liveCel.customMessage || milestone.subline)}"</p>
                                        <p class="text-[10px] font-bold text-slate-400">📅 ${escapeHtml(formatDateShort(liveCel.effectiveDate))}</p>
                                    </div>
                                </div>

                                <form id="cs-card-msg-form" class="space-y-2">
                                    <label class="block text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Personalize Card Message</label>
                                    <textarea id="cs-card-msg-input" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Write a custom message for your keepsake card...">${escapeHtml(liveCel.customMessage || "")}</textarea>
                                    <div class="flex gap-2">
                                        <button type="submit" class="btn-secondary flex-1 py-2 rounded-full text-xs font-bold">Save Text</button>
                                        <button type="button" id="cs-card-export-png" class="btn-primary flex-1 py-2 rounded-full text-xs font-extrabold">⬇ Download PNG</button>
                                    </div>
                                </form>
                            </div>
                        ` : `
                            <div class="space-y-3.5">
                                <form id="cs-memory-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-emerald-400/45">
                                    <p class="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">✨ Save Keepsake to Universal Life Timeline</p>
                                    <input name="title" required value="${escapeHtml(liveCel.summary?.richTitle || liveCel.title)} (${new Date().getFullYear()})" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-bold">
                                    <input name="venue" value="${escapeHtml(liveCel.venue || "")}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Where we celebrated / what we ate...">
                                    <input type="url" name="imageUrl" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Photo URL (optional)">
                                    <textarea name="description" rows="2" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="Favorite moment, laugh, or highlight from the day..."></textarea>
                                    <button type="submit" class="btn-primary w-full py-2 rounded-full text-xs font-extrabold">📸 Save to Life Timeline</button>
                                </form>

                                <div class="space-y-2">
                                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">📸 Memory Lane (${pastMemories.length})</p>
                                    ${pastMemories.length === 0 ? `
                                        <p class="text-xs muted-text text-center py-4 subtle-card rounded-2xl">Past memories for this celebration will appear here every year!</p>
                                    ` : `
                                        <div class="space-y-2 max-h-[210px] overflow-y-auto custom-scroll pr-1">
                                            ${pastMemories.map((mem) => `
                                                <div class="subtle-card p-2.5 rounded-2xl space-y-1 text-xs">
                                                    <div class="flex items-center justify-between gap-2">
                                                        <span class="font-extrabold truncate">${escapeHtml(mem.title)}</span>
                                                        <span class="text-[10px] muted-text flex-shrink-0">${escapeHtml(formatDateShort(mem.date))}</span>
                                                    </div>
                                                    ${mem.description ? `<p class="text-[11px] secondary-text line-clamp-2">${escapeHtml(mem.description)}</p>` : ""}
                                                    ${mem.imageUrl ? `<img src="${escapeHtml(mem.imageUrl)}" alt="" class="w-full h-24 object-cover rounded-xl mt-1">` : ""}
                                                </div>
                                            `).join("")}
                                        </div>
                                    `}
                                </div>
                            </div>
                        `}
                    </div>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-cs-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.csPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cs-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        bodyEl.querySelector("#cs-celebrate-now")?.addEventListener("click", () => {
            closeModal();
            setTimeout(() => launchCelebrationTakeover(liveCel, { onOpenStudio: (c) => openCelebrationStudioModal(c, { onSaved }) }), 220);
        });
        bodyEl.querySelector("#cs-play-chime")?.addEventListener("click", () => playCelebrationChime(liveCel.type));
        bodyEl.querySelector("#cs-dl-png")?.addEventListener("click", () => downloadKeepsakeCardPNG(liveCel));
        bodyEl.querySelector("#cs-del-cel")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete celebration?", itemName: liveCel.title });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "reminders", liveCel.id));
            closeModal();
            showToast("Celebration deleted.", "info");
            if (typeof onSaved === "function") onSaved();
        });

        const titleInp = bodyEl.querySelector("#cs-title-input");
        const saveTitle = async () => {
            const nextTitle = String(titleInp?.value || "").trim();
            if (!nextTitle || nextTitle === liveCel.title) return;
            liveCel.title = nextTitle;
            await persistCelebration({});
            showToast("Title updated!", "success");
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelectorAll("[data-cs-set-cover]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.coverColor = btn.dataset.csSetCover || "";
                await persistCelebration({});
                rerender();
            });
        });
        bodyEl.querySelector("#cs-custom-cover-color")?.addEventListener("change", async (e) => {
            const hex = String(e.target.value || "").trim();
            if (!hex) return;
            liveCel.coverColor = hex;
            await persistCelebration({});
            rerender();
        });
        bodyEl.querySelectorAll("[data-cs-set-pattern]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.coverPattern = btn.dataset.csSetPattern || "none";
                await persistCelebration({});
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cs-set-mode]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.coverMode = btn.dataset.csSetMode === "full" ? "full" : "banner";
                await persistCelebration({});
                rerender();
            });
        });

        const detTypeSel = bodyEl.querySelector("#cs-det-type");
        const detSubWrap = bodyEl.querySelector("#cs-det-subtype-wrap");
        detTypeSel?.addEventListener("change", () => {
            detSubWrap?.classList.toggle("hidden", detTypeSel.value !== "anniversary");
        });

        bodyEl.querySelector("#cs-details-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveCel.type = String(fd.get("type") || liveCel.type);
            liveCel.anniversarySubtype = liveCel.type === "anniversary"
                ? String(fd.get("anniversarySubtype") || "wedding")
                : "";
            liveCel.budget = Math.max(0, parseFloat(fd.get("budget")) || 0);
            liveCel.venue = String(fd.get("venue") || "").trim();
            liveCel.customMessage = String(fd.get("customMessage") || "").trim();
            openPanel = "";
            await persistCelebration({});
            showToast("Celebration details saved!", "success");
            rerender();
        });

        bodyEl.querySelector("#cs-dates-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveCel.originDate = String(fd.get("date") || liveCel.originDate).slice(0, 10);
            liveCel.time = String(fd.get("time") || "");
            liveCel.recurring = String(fd.get("recurring") || "yearly");
            openPanel = "";
            await persistCelebration({});
            showToast("Date & milestone updated!", "success");
            rerender();
        });

        bodyEl.querySelectorAll("[data-cs-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.csToggleLabel;
                liveCel.labels = liveCel.labels.includes(id)
                    ? liveCel.labels.filter((x) => x !== id)
                    : [...liveCel.labels, id];
                await persistCelebration({});
                rerender();
            });
        });
        bodyEl.querySelectorAll(".cs-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cs-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.csEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#cs-edit-lbl-wheel")?.addEventListener("change", (e) => {
            editingLabelColor = e.target.value || editingLabelColor;
            rerender();
        });
        bodyEl.querySelector("#cs-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#cs-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#cs-edit-lbl-name")?.value || "").trim();
            if (!nextName) return;
            const updated = allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb);
            await saveCelebrationLabelsCatalog(updated);
            editingLabelId = "";
            showToast(`Updated label "${nextName}"!`, "success");
            rerender();
        });
        bodyEl.querySelectorAll(".cs-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                const nextLabels = allLabels.filter((x) => x.id !== target.id);
                await saveCelebrationLabelsCatalog(nextLabels);
                if (liveCel.labels.includes(target.id)) {
                    liveCel.labels = liveCel.labels.filter((x) => x !== target.id);
                    await persistCelebration({});
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cs-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.csNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#cs-new-lbl-wheel")?.addEventListener("change", (e) => {
            newLabelColor = e.target.value || newLabelColor;
            rerender();
        });
        bodyEl.querySelector("#cs-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#cs-new-label-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `cel_lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveCelebrationLabelsCatalog([...allLabels, newLbl]);
            liveCel.labels.push(newLbl.id);
            await persistCelebration({});
            rerender();
            showToast(`Created label "${name}"!`, "success");
        });

        bodyEl.querySelectorAll("[data-cs-toggle-honoree]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.csToggleHonoree;
                liveCel.honoreeIds = liveCel.honoreeIds.includes(id)
                    ? liveCel.honoreeIds.filter((x) => x !== id)
                    : [...liveCel.honoreeIds, id];
                await persistCelebration({});
                rerender();
            });
        });

        bodyEl.querySelector("#cs-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveCel.links.unshift({ id: `clk_${Date.now().toString(36)}`, title, url });
            openPanel = "";
            await persistCelebration({});
            showToast("Link added!", "success");
            rerender();
        });
        bodyEl.querySelectorAll(".cs-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.links = liveCel.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistCelebration({});
                rerender();
            });
        });

        bodyEl.querySelectorAll("[data-cs-tpl]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const tpl = CELEBRATION_PREP_TEMPLATES.find((t) => t.id === btn.dataset.csTpl);
                if (!tpl) return;
                const ts = Date.now().toString(36);
                tpl.items.forEach((txt, idx) => liveCel.prepChecklist.push({ id: `cp_${ts}_${idx}`, title: txt, done: false }));
                openPanel = "";
                await persistCelebration({});
                showToast(`Added ${tpl.label} checklist!`, "success");
                rerender();
            });
        });
        bodyEl.querySelector("#cs-prep-add-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "").trim();
            if (!title) return;
            liveCel.prepChecklist.push({ id: `cp_${Date.now().toString(36)}`, title, done: false });
            await persistCelebration({});
            rerender();
        });
        bodyEl.querySelectorAll(".cs-prep-cb").forEach((cb) => {
            cb.addEventListener("change", async (e) => {
                const item = liveCel.prepChecklist.find((x) => x.id === cb.dataset.itemId);
                if (!item) return;
                item.done = cb.checked;
                if (item.done) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
                await persistCelebration({});
                rerender();
            });
        });
        bodyEl.querySelectorAll(".cs-prep-rm").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.prepChecklist = liveCel.prepChecklist.filter((x) => x.id !== btn.dataset.itemId);
                await persistCelebration({});
                rerender();
            });
        });

        bodyEl.querySelector("#cs-toggle-secret")?.addEventListener("click", () => { secretRevealed = !secretRevealed; rerender(); });
        bodyEl.querySelector("#cs-secret-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!secretRevealed) return;
            const fd = new FormData(e.target);
            await saveSecretVaultForCelebration(liveCel.celebrationKey, {
                giftIdeas: fd.get("giftIdeas"),
                hidingSpot: fd.get("hidingSpot"),
                surprisePlan: fd.get("surprisePlan")
            });
            showToast("Saved strictly to your Private Surprise Vault 🔒", "success");
            if (typeof onSaved === "function") onSaved();
        });

        bodyEl.querySelectorAll("[data-cs-rtab]").forEach((btn) => {
            btn.addEventListener("click", () => { rightTab = btn.dataset.csRtab; rerender(); });
        });

        bodyEl.querySelector("#cs-wish-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const txt = String(bodyEl.querySelector("#cs-wish-input")?.value || "").trim();
            if (!txt) return;
            const actor = getCurrentActor();
            liveCel.wishes.unshift({
                id: `w_${Date.now().toString(36)}`,
                text: txt,
                authorName: actor.name,
                authorAvatar: actor.avatar,
                authorPhotoUrl: actor.photoUrl,
                authorUid: actor.uid,
                createdAt: new Date().toISOString()
            });
            await persistCelebration({});
            showToast("Posted wish to the wall! 💌", "success");
            rerender();
        });
        bodyEl.querySelectorAll(".cs-wish-del").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.wishes = liveCel.wishes.filter((w) => w.id !== btn.dataset.wishId);
                await persistCelebration({});
                rerender();
            });
        });

        bodyEl.querySelector("#cs-card-msg-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveCel.customMessage = String(bodyEl.querySelector("#cs-card-msg-input")?.value || "").trim();
            await persistCelebration({});
            showToast("Saved custom keepsake message!", "success");
            rerender();
        });
        bodyEl.querySelector("#cs-card-export-png")?.addEventListener("click", () => {
            const draftMsg = String(bodyEl.querySelector("#cs-card-msg-input")?.value || liveCel.customMessage || "").trim();
            downloadKeepsakeCardPNG(liveCel, draftMsg);
        });

        bodyEl.querySelector("#cs-memory-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!state.householdId) return;
            const fd = new FormData(e.target);
            const venueStr = String(fd.get("venue") || "").trim();
            const descStr = String(fd.get("description") || "").trim();
            const fullDesc = venueStr ? `📍 ${venueStr}\n${descStr}` : descStr;

            await addDoc(householdCol(state.householdId, "timeline"), {
                title: String(fd.get("title") || liveCel.title).trim(),
                category: liveCel.type === "anniversary" ? "anniversary" : liveCel.type === "birthday" ? "birthday" : "memory",
                anniversarySubtype: liveCel.type === "anniversary" ? inferAnniversarySubtype(liveCel) : "",
                date: liveCel.effectiveDate || getTodayISO(),
                profileId: liveCel.honoreeIds?.[0] || "all",
                imageUrl: String(fd.get("imageUrl") || "").trim(),
                description: fullDesc,
                celebrationKey: liveCel.celebrationKey,
                celebrationReminderId: liveCel.source === "reminder" ? liveCel.id : "",
                isPrivate: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            showToast("Saved to Universal Life Timeline & Home Scrapbook! 📸", "success");
            rerender();
        });
    };

    openModal("✨ Celebration Studio", `<div id="cs-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderBody(bodyEl)
    });
}

// ============================================================================
// CREATE NEW CELEBRATION MODAL (WITH 7 ANNIVERSARY SUBTYPES & COVER PRESETS)
// ============================================================================

export function openCelebrationEditorModal(existing = null, { onSaved = null } = {}) {
    if (existing) {
        openCelebrationStudioModal(existing, { onSaved });
        return;
    }

    let pickedType = "anniversary";
    let pickedSubtype = "wedding";
    let pickedCover = getAnniversarySubtypeMeta(pickedSubtype).defaultCover;
    let userPickedCover = false;
    const pickedHonorees = new Set(
        state.activeProfileId && state.activeProfileId !== "all" ? [state.activeProfileId] : []
    );

    openModal("✨ Create Celebration / Special Occasion", `
        <form id="cel-editor-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Our Wedding Anniversary, Baby's 1st Birthday, Pet Gotcha Day">

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Occasion Type</label>
                    <select name="type" id="cel-ed-type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${CELEBRATION_CATEGORIES.map((cat) => `<option value="${cat.id}" ${pickedType === cat.id ? "selected" : ""}>${cat.icon} ${escapeHtml(cat.label)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Original / Event Date * (Year calculates milestone!)</label>
                    <input type="date" name="date" required value="${escapeHtml(getTodayISO())}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>

            <!-- 7 Anniversary Subtypes (Auto-shown when Occasion Type = Anniversary) -->
            <div id="cel-ed-subtype-wrap" class="space-y-1.5">
                <label class="block text-[10.5px] font-semibold muted-text">Anniversary Type (Tailors milestone badge, gift guide &amp; Life Timeline)</label>
                <div class="flex flex-wrap gap-1.5">
                    ${ANNIVERSARY_SUBTYPES.map((sub) => `
                        <button type="button" data-cel-ed-subtype="${sub.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${pickedSubtype === sub.id ? "btn-primary" : "btn-secondary"}">
                            ${sub.icon} ${escapeHtml(sub.shortLabel)}
                        </button>
                    `).join("")}
                </div>
            </div>

            <div class="grid grid-cols-3 gap-2">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Time (Opt.)</label>
                    <input type="time" name="time" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Repeat</label>
                    <select name="recurring" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        <option value="yearly" selected>Every Year</option>
                        <option value="once">One-Time</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Budget ($)</label>
                    <input type="number" min="0" step="5" name="budget" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs" placeholder="Optional">
                </div>
            </div>

            ${(state.profiles || []).length > 0 ? `
                <div class="space-y-1.5">
                    <p class="text-[10.5px] font-semibold muted-text">Who Are We Celebrating? (Pick 1 or More)</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${state.profiles.map((p) => `
                            <button type="button" data-cel-honoree="${escapeHtml(p.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${pickedHonorees.has(p.id) ? "bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200" : "subtle-card"}">
                                ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                <span>${escapeHtml(p.name)}</span>
                            </button>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            <div class="subtle-card p-3 rounded-2xl space-y-1.5">
                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🎨 Cover Studio Preset (Full 16 Gradients, Wheel &amp; 8 Patterns inside Studio)</p>
                <div class="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    ${CARD_COVER_PRESETS.map((cp) => `
                        <button
                            type="button"
                            data-cel-ed-cover="${cp.id}"
                            title="${escapeHtml(cp.label)}"
                            class="h-7 rounded-xl border-2 cursor-pointer transition-transform hover:scale-105 ${pickedCover === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}"
                            style="background:${cp.css};"
                        ></button>
                    `).join("")}
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input name="venue" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Venue / Restaurant / Address (Maps link)">
                <input type="url" name="giftLink" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Wishlist or Reservation URL (opt.)">
            </div>

            <textarea name="customMessage" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Custom greeting message for the Celebration Card (optional)..."></textarea>

            <div class="flex gap-2 pt-1">
                <button type="button" id="cel-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Celebration</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            const subWrap = bodyEl.querySelector("#cel-ed-subtype-wrap");

            const syncCoverUI = () => {
                bodyEl.querySelectorAll("[data-cel-ed-cover]").forEach((b) => {
                    const on = b.dataset.celEdCover === pickedCover;
                    b.classList.toggle("border-white", on);
                    b.classList.toggle("ring-2", on);
                    b.classList.toggle("ring-teal-400", on);
                    b.classList.toggle("scale-105", on);
                    b.classList.toggle("border-white/40", !on);
                });
            };

            const syncSubtypeUI = () => {
                bodyEl.querySelectorAll("[data-cel-ed-subtype]").forEach((b) => {
                    const on = b.dataset.celEdSubtype === pickedSubtype;
                    b.className = `px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${on ? "btn-primary" : "btn-secondary"}`;
                });
            };

            bodyEl.querySelector("#cel-ed-type")?.addEventListener("change", (e) => {
                pickedType = e.target.value;
                subWrap?.classList.toggle("hidden", pickedType !== "anniversary");
                if (!userPickedCover) {
                    pickedCover = pickedType === "anniversary"
                        ? getAnniversarySubtypeMeta(pickedSubtype).defaultCover
                        : getCelebrationCategoryMeta(pickedType).defaultCover;
                    syncCoverUI();
                }
            });

            bodyEl.querySelectorAll("[data-cel-ed-subtype]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedSubtype = btn.dataset.celEdSubtype || "wedding";
                    syncSubtypeUI();
                    if (!userPickedCover) {
                        pickedCover = getAnniversarySubtypeMeta(pickedSubtype).defaultCover;
                        syncCoverUI();
                    }
                });
            });

            bodyEl.querySelectorAll("[data-cel-ed-cover]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    userPickedCover = true;
                    pickedCover = btn.dataset.celEdCover;
                    syncCoverUI();
                });
            });

            bodyEl.querySelectorAll("[data-cel-honoree]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const id = btn.dataset.celHonoree;
                    if (pickedHonorees.has(id)) pickedHonorees.delete(id);
                    else pickedHonorees.add(id);
                    btn.className = `pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${pickedHonorees.has(id) ? "bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200" : "subtle-card"}`;
                });
            });

            bodyEl.querySelector("#cel-ed-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#cel-editor-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const honoreeArr = Array.from(pickedHonorees);
                const catMeta = getCelebrationCategoryMeta(String(fd.get("type") || "anniversary"));
                const subMeta = catMeta.id === "anniversary" ? getAnniversarySubtypeMeta(pickedSubtype) : null;
                const giftUrl = String(fd.get("giftLink") || "").trim();

                await addDoc(householdCol(state.householdId, "reminders"), {
                    title: String(fd.get("title") || "").trim(),
                    type: catMeta.id,
                    anniversarySubtype: subMeta ? subMeta.id : "",
                    date: String(fd.get("date") || getTodayISO()),
                    time: String(fd.get("time") || ""),
                    recurring: String(fd.get("recurring") || "yearly"),
                    leadDays: 14,
                    notifyPref: "In-App Banner",
                    profileId: honoreeArr.length === 1 ? honoreeArr[0] : "all",
                    honoreeIds: honoreeArr,
                    celebrationTheme: subMeta ? subMeta.defaultTheme : catMeta.defaultTheme,
                    coverColor: pickedCover,
                    coverPattern: "none",
                    coverMode: "banner",
                    labels: [],
                    links: giftUrl ? [{ id: `clk_${Date.now().toString(36)}`, title: "Wishlist / Booking", url: giftUrl }] : [],
                    venue: String(fd.get("venue") || "").trim(),
                    budget: Math.max(0, parseFloat(fd.get("budget")) || 0),
                    giftLink: giftUrl,
                    customMessage: String(fd.get("customMessage") || "").trim(),
                    prepChecklist: [],
                    wishes: [],
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });

                closeModal();
                showToast("Celebration saved to your Studio & Life Timeline! ✨", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}
