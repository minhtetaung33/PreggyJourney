// ============================================================================
// NestKnot — Celebrations & Special Moments Studio (Single-File Module)
// Anniversaries • Birthdays • Family Events • Milestones • Traditions
// Before (Countdown, Prep & Secret Vault) • During (Takeover, FX & PNG Card)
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

// ============================================================================
// CONSTANTS: OCCASION TYPES, THEMES, ANNIVERSARY GUIDE & PREP TEMPLATES
// ============================================================================

export const CELEBRATION_TYPE_IDS = new Set([
    "anniversary",
    "birthday",
    "family_event",
    "milestone",
    "graduation",
    "holiday"
]);

export const CELEBRATION_CATEGORIES = [
    { id: "anniversary",  label: "Anniversary",      icon: "💖", defaultTheme: "rose_gold",        fx: "hearts",    recurring: "yearly" },
    { id: "birthday",     label: "Birthday",         icon: "🎂", defaultTheme: "kawaii_confetti",  fx: "confetti",  recurring: "yearly" },
    { id: "family_event", label: "Family Event",     icon: "🏡", defaultTheme: "cozy_family",      fx: "confetti",  recurring: "once"   },
    { id: "milestone",    label: "Special Milestone",icon: "🌟", defaultTheme: "golden_milestone", fx: "fireworks", recurring: "once"   },
    { id: "graduation",   label: "Graduation / Win", icon: "🎓", defaultTheme: "golden_milestone", fx: "fireworks", recurring: "once"   },
    { id: "holiday",      label: "Holiday / Tradition", icon: "✨", defaultTheme: "candlelight",   fx: "fireworks", recurring: "yearly" }
];

export const CELEBRATION_THEMES = [
    {
        id: "rose_gold",
        label: "Rose Gold Romance",
        icon: "🌹",
        bgCss: "linear-gradient(135deg, #f43f5e 0%, #ec4899 48%, #fb923c 100%)",
        softBg: "linear-gradient(145deg, rgba(244,63,94,0.18), rgba(236,72,153,0.14), rgba(251,146,60,0.12))",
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
        accent: "#14b8a6",
        canvasStops: ["#0f766e", "#0ea5e9", "#6366f1", "#a5f3fc"],
        fx: "confetti"
    }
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

let activeCelebrationFilter = "all";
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
// CORE DATA & MILESTONE ENGINE
// ============================================================================

export function isCelebrationReminder(rem) {
    return Boolean(rem && CELEBRATION_TYPE_IDS.has(rem.type));
}

export function getCelebrationCategoryMeta(typeId) {
    return CELEBRATION_CATEGORIES.find((c) => c.id === typeId) || CELEBRATION_CATEGORIES[2];
}

export function getCelebrationThemeMeta(themeId, fallbackType = "anniversary") {
    const cat = getCelebrationCategoryMeta(fallbackType);
    return CELEBRATION_THEMES.find((t) => t.id === themeId)
        || CELEBRATION_THEMES.find((t) => t.id === cat.defaultTheme)
        || CELEBRATION_THEMES[0];
}

function getOrdinalSuffix(n) {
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

export function computeCelebrationMilestone(item) {
    const originISO = String(item.originDate || item.date || "").slice(0, 10);
    const effectiveISO = String(item.effectiveDate || originISO).slice(0, 10);
    const originDt = parseLocalISO(originISO);
    const nextDt = parseLocalISO(effectiveISO);
    const years = Math.max(0, nextDt.getFullYear() - originDt.getFullYear());
    const totalDays = Math.max(0, Math.round((nextDt - originDt) / 86400000));

    if (item.type === "anniversary" && years > 0) {
        const ord = getOrdinalSuffix(years);
        const giftGuide = ANNIVERSARY_MILESTONES[years] || null;
        return {
            years,
            ordinal: ord,
            totalDays,
            badge: `💍 ${ord} Anniversary`,
            headline: `Happy ${ord} Anniversary!`,
            subline: totalDays > 0 ? `${totalDays.toLocaleString()} wonderful days together` : `Celebrating ${years} year${years === 1 ? "" : "s"} together`,
            traditionalGift: giftGuide?.traditional || "",
            modernGift: giftGuide?.modern || "",
            gem: giftGuide?.gem || "",
            flower: giftGuide?.flower || ""
        };
    }

    if (item.type === "birthday" && years > 0) {
        const ord = getOrdinalSuffix(years);
        const specialTag = years === 1 ? "First Birthday!" : years === 16 ? "Sweet 16!" : years === 18 ? "Milestone 18!" : years === 21 ? "Cheers to 21!" : (years % 10 === 0 ? `Big ${years}!` : `Turning ${years}!`);
        return {
            years,
            ordinal: ord,
            totalDays,
            badge: `🎂 ${specialTag}`,
            headline: `Happy ${ord} Birthday!`,
            subline: `Wishing the happiest ${ord} trip around the sun`,
            traditionalGift: "",
            modernGift: "",
            gem: "",
            flower: ""
        };
    }

    const cat = getCelebrationCategoryMeta(item.type);
    return {
        years,
        ordinal: years > 0 ? getOrdinalSuffix(years) : "",
        totalDays,
        badge: `${cat.icon} ${cat.label}`,
        headline: item.title || "Time to Celebrate!",
        subline: years > 0 ? `Celebrating ${years} special year${years === 1 ? "" : "s"}` : "A special moment worth celebrating together",
        traditionalGift: "",
        modernGift: "",
        gem: "",
        flower: ""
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

        const base = {
            ...r,
            celebrationKey: `rem_${r.id}`,
            source: "reminder",
            originDate: r.date,
            effectiveDate,
            daysLeft,
            isToday: daysLeft === 0,
            recentPastDays,
            honoreeIds,
            honorees,
            theme: getCelebrationThemeMeta(r.celebrationTheme, r.type),
            prepChecklist: Array.isArray(r.prepChecklist) ? r.prepChecklist : [],
            wishes: Array.isArray(r.wishes) ? r.wishes : [],
            customMessage: String(r.customMessage || ""),
            venue: String(r.venue || ""),
            budget: Number(r.budget) || 0,
            giftLink: String(r.giftLink || "")
        };
        base.milestone = computeCelebrationMilestone(base);
        items.push(base);
    });

    // Auto-synced Birthdays from People Profiles
    (state.profiles || []).forEach((p) => {
        if (!p.dob || linkedBirthdayProfileIds.has(p.id)) return;
        if (respectProfileFilter && state.activeProfileId && state.activeProfileId !== "all" && p.id !== state.activeProfileId) {
            return;
        }
        const effectiveDate = getNextAnnualDate(p.dob);
        const daysLeft = getDaysFromToday(effectiveDate);
        const recentPastDays = computeRecentPastDays(p.dob, "yearly");

        const base = {
            id: `profile_bday_${p.id}`,
            linkedProfileId: p.id,
            celebrationKey: `prof_bday_${p.id}`,
            source: "profile_birthday",
            type: "birthday",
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
            theme: getCelebrationThemeMeta("kawaii_confetti", "birthday"),
            prepChecklist: [],
            wishes: [],
            customMessage: "",
            venue: "",
            budget: 0,
            giftLink: "",
            notes: ""
        };
        base.milestone = computeCelebrationMilestone(base);
        items.push(base);
    });

    return items.sort((a, b) => {
        const aDays = a.daysLeft ?? 9999;
        const bDays = b.daysLeft ?? 9999;
        // Today first, then upcoming soonest, then past one-time events at the end
        const aBucket = aDays === 0 ? 0 : (aDays > 0 ? 1 : 2);
        const bBucket = bDays === 0 ? 0 : (bDays > 0 ? 1 : 2);
        if (aBucket !== bBucket) return aBucket - bBucket;
        return Math.abs(aDays) - Math.abs(bDays);
    });
}

export function getTodayCelebrations() {
    return getAllCelebrations({ respectProfileFilter: false }).filter((c) => c.isToday);
}

/**
 * Ensures a synced Profile Birthday becomes a real Firestore reminder doc
 * when the user adds wishes, checklists, or custom themes to it.
 */
async function ensureCelebrationReminderPersisted(cel) {
    if (!cel || cel.source === "reminder") return cel;
    if (!state.householdId || !state.userId) return cel;

    const payload = {
        title: cel.title,
        type: cel.type || "birthday",
        date: cel.originDate || cel.date,
        time: cel.time || "",
        recurring: cel.recurring || "yearly",
        leadDays: Number(cel.leadDays) || 14,
        notifyPref: "In-App Banner",
        profileId: cel.linkedProfileId || cel.profileId || "all",
        linkedProfileId: cel.linkedProfileId || "",
        honoreeIds: cel.honoreeIds || [],
        celebrationTheme: cel.theme?.id || "kawaii_confetti",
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
            ? [523.25, 523.25, 587.33, 523.25, 698.46, 659.25] // Cheerful birthday motif
            : [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5]; // Warm music-box arpeggio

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
// 🖼️ PNG KEEPSAKE CARD GENERATOR (HIGH-RES 1200x1500 CANVAS EXPORT)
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
    const theme = cel.theme || getCelebrationThemeMeta("", cel.type);
    const milestone = cel.milestone || computeCelebrationMilestone(cel);
    const cat = getCelebrationCategoryMeta(cel.type);
    const honoreeNames = (cel.honorees || []).map((p) => p.name).filter(Boolean).join(" & ");
    const message = String(customMessageOverride || cel.customMessage || milestone.subline || "Wishing you endless joy, love, and unforgettable memories!").trim();

    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext("2d");

    // 1. Rich Multi-Stop Theme Gradient Background
    const grad = ctx.createLinearGradient(0, 0, 1200, 1500);
    const stops = theme.canvasStops || ["#be185d", "#ec4899", "#fb7185", "#fdba74"];
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.38, stops[1]);
    grad.addColorStop(0.74, stops[2]);
    grad.addColorStop(1, stops[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 1500);

    // 2. Soft Luminous Bokeh Orbs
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

    // 3. Decorative Sparkles & Confetti Dots around edges
    for (let i = 0; i < 42; i++) {
        const sx = 60 + ((i * 197) % 1080);
        const sy = 55 + ((i * 313) % 1390);
        if (sx > 140 && sx < 1060 && sy > 170 && sy < 1310) continue;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.55)" : "rgba(254,240,138,0.70)";
        ctx.beginPath();
        ctx.arc(sx, sy, 4 + (i % 5) * 2.2, 0, Math.PI * 2);
        ctx.fill();
    }

    // 4. Frosted Glass Inner Card Frame
    drawRoundedRectPath(ctx, 100, 130, 1000, 1240, 56);
    ctx.fillStyle = "rgba(255, 255, 255, 0.90)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.stroke();

    // Soft inner accent border
    drawRoundedRectPath(ctx, 126, 156, 948, 1188, 42);
    ctx.lineWidth = 2;
    ctx.strokeStyle = `${theme.accent}44`;
    ctx.stroke();

    // 5. Top Badge Pill
    drawRoundedRectPath(ctx, 360, 220, 480, 62, 31);
    ctx.fillStyle = `${theme.accent}1f`;
    ctx.fill();
    ctx.font = "800 28px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillStyle = theme.accent;
    ctx.textAlign = "center";
    ctx.fillText(milestone.badge.toUpperCase(), 600, 261);

    // 6. Big Celebration Emblem Circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(600, 420, 96, 0, Math.PI * 2);
    ctx.fillStyle = `${theme.accent}18`;
    ctx.fill();
    ctx.font = "92px 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif";
    ctx.fillText(cat.icon, 600, 452);
    ctx.restore();

    // 7. Headline & Title
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 62px 'Plus Jakarta Sans', system-ui, sans-serif";
    let nextY = drawWrappedCanvasText(ctx, milestone.headline, 600, 595, 860, 74, 2);

    ctx.fillStyle = theme.accent;
    ctx.font = "700 38px 'Plus Jakarta Sans', system-ui, sans-serif";
    nextY = drawWrappedCanvasText(ctx, honoreeNames || cel.title, 600, nextY + 18, 840, 48, 2);

    // 8. Date Pill
    const dateLabel = formatDateShort(cel.effectiveDate || cel.date);
    drawRoundedRectPath(ctx, 370, nextY + 18, 460, 58, 29);
    ctx.fillStyle = "#f1f5f9";
    ctx.fill();
    ctx.fillStyle = "#334155";
    ctx.font = "700 26px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`📅  ${dateLabel}`, 600, nextY + 56);

    // 9. Divider Line
    ctx.strokeStyle = `${theme.accent}35`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(320, nextY + 124);
    ctx.lineTo(880, nextY + 124);
    ctx.stroke();

    // 10. Heartfelt Personal Message
    ctx.fillStyle = "#334155";
    ctx.font = "italic 600 33px Georgia, serif";
    const afterMsgY = drawWrappedCanvasText(ctx, `"${message}"`, 600, nextY + 188, 820, 48, 5);

    // 11. Optional Anniversary Traditional/Modern Footnote
    if (milestone.traditionalGift) {
        ctx.fillStyle = "#64748b";
        ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.fillText(
            `Traditional: ${milestone.traditionalGift}  •  Modern: ${milestone.modernGift}`,
            600,
            Math.min(1235, afterMsgY + 42)
        );
    }

    // 12. Footer Signature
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

    const theme = cel.theme || getCelebrationThemeMeta("", cel.type);
    const milestone = cel.milestone || computeCelebrationMilestone(cel);
    const cat = getCelebrationCategoryMeta(cel.type);
    const stopFx = launchFestiveParticles(theme.fx || cat.fx || "confetti", 4800);

    const overlay = document.createElement("div");
    overlay.className = "cel-takeover-backdrop";
    overlay.innerHTML = `
        <div class="cel-takeover-card surface-card" style="background:${escapeHtml(theme.bgCss)}; color:#ffffff;">
            <div class="p-6 sm:p-8 text-center space-y-5 relative">
                <button type="button" id="cel-takeover-x" class="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/25 hover:bg-black/40 text-white font-extrabold cursor-pointer">✕</button>

                <div class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/25 backdrop-blur-md text-xs font-extrabold tracking-wider uppercase">
                    <span>${escapeHtml(milestone.badge)}</span>
                    ${cel.isToday ? `<span>• TODAY!</span>` : ""}
                </div>

                <!-- Animated Chibi Party Stage -->
                <div class="flex items-center justify-center gap-3 pt-1">
                    ${(cel.honorees || []).length > 0 ? cel.honorees.slice(0, 4).map((p, idx) => `
                        <div class="cel-chibi-party flex flex-col items-center gap-1" style="animation-delay:${idx * 0.22}s;">
                            ${renderAnimatedAvatar(p.avatar, { size: "lg", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                            <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-black/20">${escapeHtml(p.name)}</span>
                        </div>
                    `).join("") : `
                        <div class="cel-float-emblem text-6xl drop-shadow-lg">${cat.icon}</div>
                    `}
                </div>

                <div class="space-y-1.5">
                    <h2 class="font-display text-3xl sm:text-4xl font-extrabold leading-tight drop-shadow-sm">
                        ${escapeHtml(milestone.headline)}
                    </h2>
                    <p class="text-sm sm:text-base font-bold opacity-95">${escapeHtml(cel.title)}</p>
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
    overlay.querySelector("#cel-takeover-replay")?.addEventListener("click", () => launchFestiveParticles(theme.fx || "confetti", 3800));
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
// MAIN CELEBRATIONS TAB RENDERER (DROP-IN FOR CALENDAR OR DEDICATED VIEW)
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

export function renderCelebrationsTab() {
    ensureCelebrationStylesInjected();
    const all = getAllCelebrations({ respectProfileFilter: true });
    const filtered = activeCelebrationFilter === "all"
        ? all
        : all.filter((c) => c.type === activeCelebrationFilter);

    const spotlight = all.find((c) => (c.daysLeft ?? 999) >= 0) || all[0] || null;
    const recentForWrapUp = all.filter((c) => c.recentPastDays && c.recentPastDays > 0).slice(0, 2);

    return `
        <div class="space-y-5" id="nk-celebrations-root">

            <!-- 1. NEXT BIG MOMENT ANIMATED SPOTLIGHT -->
            ${spotlight ? (() => {
                const cd = formatLiveCountdownParts(spotlight.effectiveDate);
                const cat = getCelebrationCategoryMeta(spotlight.type);
                return `
                    <section
                        class="surface-card rounded-3xl p-5 sm:p-6 text-white relative overflow-hidden ${spotlight.isToday ? "cel-today-glow" : ""}"
                        style="background:${escapeHtml(spotlight.theme.bgCss)};"
                    >
                        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
                            <div class="flex items-start sm:items-center gap-4 min-w-0">
                                <div class="flex -space-x-2 flex-shrink-0">
                                    ${spotlight.honorees.length > 0 ? spotlight.honorees.slice(0, 3).map((p, i) => `
                                        <div class="${spotlight.isToday ? "cel-chibi-party" : ""}" style="animation-delay:${i * 0.2}s;">
                                            ${renderAnimatedAvatar(p.avatar, { size: "lg", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                        </div>
                                    `).join("") : `
                                        <div class="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center text-4xl cel-float-emblem">${cat.icon}</div>
                                    `}
                                </div>

                                <div class="min-w-0 space-y-1">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/25 backdrop-blur-sm">
                                            ${spotlight.isToday ? "🎉 HAPPENING TODAY!" : "✨ NEXT BIG MOMENT"}
                                        </span>
                                        <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-black/20">
                                            ${escapeHtml(spotlight.milestone.badge)}
                                        </span>
                                    </div>
                                    <h2 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight truncate">
                                        ${escapeHtml(spotlight.title)}
                                    </h2>
                                    <p class="text-xs sm:text-sm font-semibold opacity-95">
                                        📅 ${escapeHtml(formatDateShort(spotlight.effectiveDate))}
                                        ${spotlight.milestone.traditionalGift ? ` • 🎁 ${escapeHtml(spotlight.milestone.traditionalGift)} / ${escapeHtml(spotlight.milestone.modernGift)}` : ""}
                                    </p>
                                </div>
                            </div>

                            <!-- Live Countdown Tiles + Quick Celebrate Buttons -->
                            <div class="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 flex-shrink-0">
                                ${spotlight.isToday ? `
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
                                    <button type="button" data-cel-open="${escapeHtml(spotlight.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-white/25 hover:bg-white/35 text-white text-xs font-extrabold cursor-pointer">✨ Open Studio</button>
                                    <button type="button" data-cel-png="${escapeHtml(spotlight.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer">🖼️ PNG Card</button>
                                </div>
                            </div>
                        </div>
                    </section>
                `;
            })() : ""}

            <!-- 2. POST-EVENT WRAP-UP BANNER (RECENT CELEBRATIONS IN LAST 5 DAYS) -->
            ${recentForWrapUp.length > 0 ? `
                <section class="surface-card rounded-2xl p-3.5 border border-emerald-400/45 flex flex-wrap items-center justify-between gap-2" style="background: linear-gradient(135deg, rgba(16,185,129,0.14), rgba(56,189,248,0.10));">
                    <div class="flex items-center gap-2 text-xs font-bold">
                        <span class="text-lg">📸</span>
                        <span>Just celebrated <strong>${escapeHtml(recentForWrapUp[0].title)}</strong> (${recentForWrapUp[0].recentPastDays}d ago)? Capture your favorite moment into your Family Life Timeline!</span>
                    </div>
                    <button type="button" data-cel-open-memory="${escapeHtml(recentForWrapUp[0].celebrationKey)}" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-extrabold">✨ Capture Memory →</button>
                </section>
            ` : ""}

            <!-- 3. FILTER STRIP + NEW CELEBRATION BUTTON -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-cel-filter="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${activeCelebrationFilter === "all" ? "app-pill" : "btn-secondary"}">✨ All (${all.length})</button>
                    ${CELEBRATION_CATEGORIES.map((c) => `
                        <button type="button" data-cel-filter="${c.id}" class="px-3 py-1.5 rounded-full text-xs font-semibold ${activeCelebrationFilter === c.id ? "app-pill" : "btn-secondary"}">
                            ${c.icon} ${escapeHtml(c.label)}
                        </button>
                    `).join("")}
                </div>
                <button type="button" id="cel-add-new-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-extrabold">🎉 + New Celebration</button>
            </div>

            <!-- 4. CELEBRATION CARDS GRID -->
            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2.5">
                    <div class="text-5xl cel-float-emblem">🎉</div>
                    <h3 class="font-display font-extrabold text-lg">No celebrations in this category yet</h3>
                    <p class="text-xs muted-text max-w-md mx-auto">Add your wedding anniversary, birthdays, family gatherings, or special traditions to unlock live countdowns, Secret Surprise Vaults, Keepsake PNG Cards, and Memory Lane.</p>
                    <button type="button" id="cel-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold mt-1">🎉 Add Your First Celebration</button>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${filtered.map((cel) => {
                        const cat = getCelebrationCategoryMeta(cel.type);
                        const prepTotal = cel.prepChecklist.length;
                        const prepDone = cel.prepChecklist.filter((x) => x.done).length;
                        const prepPct = prepTotal > 0 ? Math.round((prepDone / prepTotal) * 100) : 0;
                        const secret = getSecretVaultForCelebration(cel.celebrationKey);
                        const hasSecret = Boolean(secret.giftIdeas || secret.hidingSpot || secret.surprisePlan);
                        const memoriesCount = getPastMemoriesForCelebration(cel).length;
                        const countChip = cel.isToday
                            ? "🎉 TODAY!"
                            : (cel.daysLeft !== null && cel.daysLeft < 0)
                                ? `${Math.abs(cel.daysLeft)}d ago`
                                : cel.daysLeft === 1
                                    ? "✨ Tomorrow!"
                                    : `In ${cel.daysLeft}d`;

                        return `
                            <article
                                data-cel-card="${escapeHtml(cel.celebrationKey)}"
                                class="surface-card rounded-3xl overflow-hidden flex flex-col justify-between cursor-pointer transition-transform hover:-translate-y-1 ${cel.isToday ? "cel-today-glow" : ""}"
                            >
                                <!-- Festive Top Gradient Ribbon -->
                                <div class="px-4 py-3 text-white flex items-center justify-between gap-2" style="background:${escapeHtml(cel.theme.bgCss)};">
                                    <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-black/20 backdrop-blur-sm truncate">
                                        ${escapeHtml(cel.milestone.badge)}
                                    </span>
                                    <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${cel.isToday ? "bg-white text-slate-900" : "bg-white/25"} flex-shrink-0">
                                        ${escapeHtml(countChip)}
                                    </span>
                                </div>

                                <div class="p-4 space-y-3 flex-1">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0 flex-1 space-y-1">
                                            <h3 class="font-display font-extrabold text-base leading-snug break-words">${escapeHtml(cel.title)}</h3>
                                            <p class="text-xs font-semibold muted-text">
                                                📅 ${escapeHtml(formatDateShort(cel.effectiveDate))}
                                                ${cel.time ? ` • ${escapeHtml(formatTime12h(cel.time))}` : ""}
                                                ${cel.recurring === "yearly" ? " • 🔁 Yearly" : ""}
                                            </p>
                                        </div>
                                        ${cel.honorees.length > 0 ? `
                                            <div class="flex items-center -space-x-1.5 flex-shrink-0">
                                                ${cel.honorees.slice(0, 3).map((p) => renderAnimatedAvatar(p.avatar, { size: "sm", photoUrl: p.photoUrl || "", name: p.name, interactive: false })).join("")}
                                            </div>
                                        ` : `<span class="text-2xl">${cat.icon}</span>`}
                                    </div>

                                    ${cel.milestone.traditionalGift ? `
                                        <p class="text-[11px] font-semibold px-2.5 py-1.5 rounded-xl subtle-card">
                                            🎁 <strong>${escapeHtml(cel.milestone.traditionalGift)}</strong> (Trad.) • <strong>${escapeHtml(cel.milestone.modernGift)}</strong> (Mod.)
                                        </p>
                                    ` : ""}

                                    ${cel.venue ? `<div class="text-xs truncate">${renderLocationLinkHtml(cel.venue)}</div>` : ""}

                                    ${prepTotal > 0 ? `
                                        <div class="space-y-1">
                                            <div class="flex justify-between text-[10.5px] font-bold muted-text">
                                                <span>☑️ Prep Checklist</span>
                                                <span>${prepDone}/${prepTotal} (${prepPct}%)</span>
                                            </div>
                                            <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                                <div class="h-full rounded-full" style="width:${prepPct}%; background:${escapeHtml(cel.theme.bgCss)};"></div>
                                            </div>
                                        </div>
                                    ` : ""}

                                    <!-- Status Badges -->
                                    <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-bold muted-text">
                                        ${hasSecret ? `<span class="px-2 py-0.5 rounded-full bg-violet-500/18 text-violet-700 dark:text-violet-300">🔒 Secret Saved</span>` : ""}
                                        ${cel.wishes.length > 0 ? `<span class="px-2 py-0.5 rounded-full subtle-card">💌 ${cel.wishes.length} wish${cel.wishes.length === 1 ? "" : "es"}</span>` : ""}
                                        ${memoriesCount > 0 ? `<span class="px-2 py-0.5 rounded-full subtle-card">📸 ${memoriesCount} memor${memoriesCount === 1 ? "y" : "ies"}</span>` : ""}
                                        ${cel.budget > 0 ? `<span class="px-2 py-0.5 rounded-full subtle-card">💰 ${formatCurrency(cel.budget)}</span>` : ""}
                                    </div>
                                </div>

                                <div class="px-4 py-2.5 border-t app-border flex items-center justify-between gap-1.5">
                                    <button type="button" data-cel-celebrate="${escapeHtml(cel.celebrationKey)}" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-extrabold">🎉 Celebrate</button>
                                    <div class="flex items-center gap-1">
                                        <button type="button" data-cel-open="${escapeHtml(cel.celebrationKey)}" class="btn-primary px-3 py-1 rounded-full text-[11px] font-bold">Open Studio →</button>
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

export function bindCelebrationsTabEvents(container, rerenderFn = null) {
    if (!container) return;
    cleanupCelebrationsTimers();

    const all = getAllCelebrations({ respectProfileFilter: true });
    const findByKey = (key) => all.find((c) => c.celebrationKey === key);

    // Live 60s countdown ticker for Spotlight card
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
            activeCelebrationFilter = btn.dataset.celFilter || "all";
            if (typeof rerenderFn === "function") rerenderFn();
        });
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
// 2-COLUMN CELEBRATION STUDIO (PREP • SECRET VAULT • WISH WALL • PNG • MEMORY)
// ============================================================================

export function openCelebrationStudioModal(celObj, { initialRightTab = "wishes", onSaved = null } = {}) {
    if (!celObj) return;
    ensureCelebrationStylesInjected();

    let liveCel = {
        ...celObj,
        prepChecklist: (celObj.prepChecklist || []).map((x) => ({ ...x })),
        wishes: (celObj.wishes || []).map((w) => ({ ...w }))
    };

    let rightTab = initialRightTab; // 'wishes' | 'card' | 'memory'
    let secretRevealed = false;
    let showTemplates = false;

    const persistCelebration = async (patch = {}) => {
        liveCel = await ensureCelebrationReminderPersisted(liveCel);
        if (!state.householdId || liveCel.source !== "reminder") return;
        await updateDoc(householdDocRef(state.householdId, "reminders", liveCel.id), {
            celebrationTheme: liveCel.theme?.id || "rose_gold",
            customMessage: liveCel.customMessage || "",
            prepChecklist: liveCel.prepChecklist,
            wishes: liveCel.wishes,
            updatedAt: serverTimestamp(),
            ...patch
        });
    };

    const renderBody = (bodyEl) => {
        const theme = liveCel.theme || getCelebrationThemeMeta("", liveCel.type);
        const milestone = liveCel.milestone || computeCelebrationMilestone(liveCel);
        const cat = getCelebrationCategoryMeta(liveCel.type);
        const secret = getSecretVaultForCelebration(liveCel.celebrationKey);
        const pastMemories = getPastMemoriesForCelebration(liveCel);
        const prepDone = liveCel.prepChecklist.filter((i) => i.done).length;
        const prepTotal = liveCel.prepChecklist.length;
        const prepPct = prepTotal > 0 ? Math.round((prepDone / prepTotal) * 100) : 0;
        const rerender = () => renderBody(bodyEl);

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <!-- Festive Hero Banner -->
                <div class="rounded-2xl p-4 sm:p-5 text-white relative overflow-hidden" style="background:${escapeHtml(theme.bgCss)};">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                            <div class="flex -space-x-2 flex-shrink-0">
                                ${liveCel.honorees.length > 0
                                    ? liveCel.honorees.slice(0, 3).map((p) => renderAnimatedAvatar(p.avatar, { size: "md", photoUrl: p.photoUrl || "", name: p.name, interactive: false })).join("")
                                    : `<span class="text-3xl">${cat.icon}</span>`}
                            </div>
                            <div class="min-w-0">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/20">${escapeHtml(milestone.badge)}</span>
                                <h3 class="font-display text-xl font-extrabold truncate mt-0.5">${escapeHtml(liveCel.title)}</h3>
                                <p class="text-xs opacity-90">📅 ${escapeHtml(formatDateShort(liveCel.effectiveDate))}${liveCel.isToday ? " • 🎉 TODAY!" : (liveCel.daysLeft > 0 ? ` • In ${liveCel.daysLeft} days` : "")}</p>
                            </div>
                        </div>

                        <div class="flex flex-wrap gap-1.5">
                            <button type="button" id="cs-celebrate-now" class="px-3 py-1.5 rounded-full bg-white text-slate-900 text-xs font-extrabold shadow-sm cursor-pointer">🎉 Celebrate</button>
                            <button type="button" id="cs-play-chime" class="px-2.5 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer" title="Play gentle celebration chime">🎵</button>
                            <button type="button" id="cs-dl-png" class="px-3 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer">🖼️ PNG Card</button>
                            <button type="button" id="cs-edit-meta" class="px-2.5 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer" title="Edit details">✏️</button>
                        </div>
                    </div>
                </div>

                <!-- 2-COLUMN BODY -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

                    <!-- LEFT COLUMN (7 cols): MILESTONE GUIDE • PREP CHECKLIST • 🔒 SECRET SURPRISE VAULT -->
                    <div class="lg:col-span-7 space-y-4">

                        <!-- Theme Picker Strip -->
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mr-1">Theme:</span>
                            ${CELEBRATION_THEMES.map((t) => `
                                <button type="button" data-cs-theme="${t.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${theme.id === t.id ? "ring-2 ring-teal-400 border-transparent text-white" : "subtle-card"}" style="${theme.id === t.id ? `background:${t.bgCss};` : ""}">
                                    ${t.icon} ${escapeHtml(t.label.split(" ")[0])}
                                </button>
                            `).join("")}
                        </div>

                        <!-- Smart Anniversary / Milestone Guide + Venue & Budget -->
                        ${(milestone.traditionalGift || liveCel.venue || liveCel.budget > 0 || liveCel.giftLink) ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2 text-xs">
                                ${milestone.traditionalGift ? `
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="font-extrabold">✨ ${escapeHtml(milestone.ordinal)} Year Guide:</span>
                                        <span class="px-2 py-0.5 rounded-full app-pill">🎁 Traditional: ${escapeHtml(milestone.traditionalGift)}</span>
                                        <span class="px-2 py-0.5 rounded-full app-pill">💎 Modern: ${escapeHtml(milestone.modernGift)}</span>
                                        ${milestone.flower ? `<span class="px-2 py-0.5 rounded-full subtle-card">🌸 ${escapeHtml(milestone.flower)}</span>` : ""}
                                    </div>
                                ` : ""}
                                <div class="flex flex-wrap items-center gap-2.5">
                                    ${liveCel.venue ? `<span>${renderLocationLinkHtml(liveCel.venue)}</span>` : ""}
                                    ${liveCel.budget > 0 ? `<span class="px-2.5 py-0.5 rounded-full subtle-card font-bold">💰 Budget: ${formatCurrency(liveCel.budget)}</span>` : ""}
                                    ${liveCel.giftLink ? `<a href="${escapeHtml(/^https?:\/\//i.test(liveCel.giftLink) ? liveCel.giftLink : `https://${liveCel.giftLink}`)}" target="_blank" rel="noopener noreferrer" class="text-sky-600 dark:text-sky-400 font-bold hover:underline">🎁 Wishlist / Booking ↗</a>` : ""}
                                </div>
                            </div>
                        ` : ""}

                        <!-- Prep Checklist with 1-Click Starter Templates -->
                        <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <h4 class="font-display font-extrabold text-xs sm:text-sm">☑️ Celebration Prep Checklist (${prepDone}/${prepTotal})</h4>
                                <button type="button" id="cs-toggle-tpls" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">✨ Smart Templates</button>
                            </div>

                            ${showTemplates ? `
                                <div class="flex flex-wrap gap-1.5 pb-2 border-b app-border">
                                    ${CELEBRATION_PREP_TEMPLATES.map((tpl) => `
                                        <button type="button" data-cs-tpl="${tpl.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold btn-secondary hover:brightness-110 cursor-pointer">
                                            ${tpl.icon} ${escapeHtml(tpl.label)}
                                        </button>
                                    `).join("")}
                                </div>
                            ` : ""}

                            ${prepTotal > 0 ? `
                                <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                    <div class="h-full rounded-full transition-all" style="width:${prepPct}%; background:${escapeHtml(theme.bgCss)};"></div>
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
                            ` : `<p class="text-xs muted-text">Add prep tasks or tap <strong>✨ Smart Templates</strong> above to load a ready-made checklist.</p>`}

                            <form id="cs-prep-add-form" class="flex gap-1.5 pt-1">
                                <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add prep step (e.g., Book dinner, order cake)...">
                                <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                            </form>
                        </div>

                        <!-- 🔒 SECRET SURPRISE VAULT (STRICTLY PRIVATE + OVER-THE-SHOULDER BLUR SHIELD) -->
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

                    <!-- RIGHT COLUMN (5 cols): 3-TAB SWITCHER (WISH WALL | PNG CARD | MEMORY LANE) -->
                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3.5">
                        <div class="subtle-card p-1 rounded-full grid grid-cols-3 gap-1">
                            <button type="button" data-cs-rtab="wishes" class="py-1.5 rounded-full text-[10.5px] font-extrabold cursor-pointer ${rightTab === "wishes" ? "btn-primary" : "muted-text"}">💌 Wishes</button>
                            <button type="button" data-cs-rtab="card" class="py-1.5 rounded-full text-[10.5px] font-extrabold cursor-pointer ${rightTab === "card" ? "btn-primary" : "muted-text"}">🖼️ Card</button>
                            <button type="button" data-cs-rtab="memory" class="py-1.5 rounded-full text-[10.5px] font-extrabold cursor-pointer ${rightTab === "memory" ? "btn-primary" : "muted-text"}">✨ Memory</button>
                        </div>

                        ${rightTab === "wishes" ? `
                            <!-- TAB 1: FAMILY WISH WALL -->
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
                            <!-- TAB 2: LIVE KEEPSAKE CARD PREVIEW & PNG DOWNLOAD -->
                            <div class="space-y-3">
                                <div class="rounded-3xl p-4 text-center text-white space-y-2 shadow-md" style="background:${escapeHtml(theme.bgCss)};">
                                    <div class="rounded-2xl bg-white/92 text-slate-900 p-4 space-y-2">
                                        <span class="text-[9.5px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style="background:${escapeHtml(theme.accent)}22; color:${escapeHtml(theme.accent)};">${escapeHtml(milestone.badge)}</span>
                                        <div class="text-3xl">${cat.icon}</div>
                                        <p class="font-display font-extrabold text-base leading-tight">${escapeHtml(milestone.headline)}</p>
                                        <p class="text-xs font-bold" style="color:${escapeHtml(theme.accent)};">${escapeHtml(liveCel.honorees.map((p) => p.name).join(" & ") || liveCel.title)}</p>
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
                            <!-- TAB 3: POST-EVENT MEMORY WRAP-UP -> LIFE TIMELINE & MEMORY LANE -->
                            <div class="space-y-3.5">
                                <form id="cs-memory-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-emerald-400/45">
                                    <p class="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">✨ Save Keepsake to Universal Life Timeline</p>
                                    <input name="title" required value="${escapeHtml(liveCel.title)} (${new Date().getFullYear()})" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-bold">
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

        // --- Bind Studio Controls ---
        bodyEl.querySelector("#cs-celebrate-now")?.addEventListener("click", () => {
            closeModal();
            setTimeout(() => launchCelebrationTakeover(liveCel, { onOpenStudio: (c) => openCelebrationStudioModal(c, { onSaved }) }), 220);
        });
        bodyEl.querySelector("#cs-play-chime")?.addEventListener("click", () => playCelebrationChime(liveCel.type));
        bodyEl.querySelector("#cs-dl-png")?.addEventListener("click", () => downloadKeepsakeCardPNG(liveCel));
        bodyEl.querySelector("#cs-edit-meta")?.addEventListener("click", () => {
            closeModal();
            setTimeout(() => openCelebrationEditorModal(liveCel, { onSaved }), 240);
        });

        bodyEl.querySelectorAll("[data-cs-theme]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCel.theme = getCelebrationThemeMeta(btn.dataset.csTheme, liveCel.type);
                await persistCelebration({ celebrationTheme: liveCel.theme.id });
                rerender();
                if (typeof onSaved === "function") onSaved();
            });
        });

        bodyEl.querySelector("#cs-toggle-tpls")?.addEventListener("click", () => { showTemplates = !showTemplates; rerender(); });
        bodyEl.querySelectorAll("[data-cs-tpl]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const tpl = CELEBRATION_PREP_TEMPLATES.find((t) => t.id === btn.dataset.csTpl);
                if (!tpl) return;
                const ts = Date.now().toString(36);
                tpl.items.forEach((txt, idx) => liveCel.prepChecklist.push({ id: `cp_${ts}_${idx}`, title: txt, done: false }));
                showTemplates = false;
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

        // Secret Surprise Vault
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

        // Right Column Switcher
        bodyEl.querySelectorAll("[data-cs-rtab]").forEach((btn) => {
            btn.addEventListener("click", () => { rightTab = btn.dataset.csRtab; rerender(); });
        });

        // Wishes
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

        // Keepsake Card Preview & Export
        bodyEl.querySelector("#cs-card-msg-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveCel.customMessage = String(bodyEl.querySelector("#cs-card-msg-input")?.value || "").trim();
            await persistCelebration({ customMessage: liveCel.customMessage });
            showToast("Saved custom keepsake message!", "success");
            rerender();
        });
        bodyEl.querySelector("#cs-card-export-png")?.addEventListener("click", () => {
            const draftMsg = String(bodyEl.querySelector("#cs-card-msg-input")?.value || liveCel.customMessage || "").trim();
            downloadKeepsakeCardPNG(liveCel, draftMsg);
        });

        // Save Memory to Universal Life Timeline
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

    openModal("🎉 Celebration Studio", `<div id="cs-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderBody(bodyEl)
    });
}

// ============================================================================
// CREATE / EDIT CELEBRATION MODAL
// ============================================================================

export function openCelebrationEditorModal(existing = null, { onSaved = null } = {}) {
    const isEdit = Boolean(existing && existing.source === "reminder");
    const c = existing || {
        title: "",
        type: "anniversary",
        originDate: getTodayISO(),
        date: getTodayISO(),
        time: "",
        recurring: "yearly",
        leadDays: 14,
        honoreeIds: [],
        theme: CELEBRATION_THEMES[0],
        venue: "",
        budget: "",
        giftLink: "",
        customMessage: ""
    };

    let pickedType = c.type || "anniversary";
    let pickedTheme = c.theme?.id || c.celebrationTheme || getCelebrationCategoryMeta(pickedType).defaultTheme;
    const pickedHonorees = new Set(Array.isArray(c.honoreeIds) ? c.honoreeIds : (c.profileId && c.profileId !== "all" ? [c.profileId] : []));

    openModal(isEdit ? "Edit Celebration" : "🎉 Create Celebration / Special Occasion", `
        <form id="cel-editor-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(c.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Our Wedding Anniversary, Baby's 1st Birthday, Family Reunion">

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Occasion Type</label>
                    <select name="type" id="cel-ed-type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${CELEBRATION_CATEGORIES.map((cat) => `<option value="${cat.id}" ${pickedType === cat.id ? "selected" : ""}>${cat.icon} ${escapeHtml(cat.label)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Original / Event Date * (Year calculates milestone!)</label>
                    <input type="date" name="date" required value="${escapeHtml(c.originDate || c.date || getTodayISO())}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>

            <div class="grid grid-cols-3 gap-2">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Time (Opt.)</label>
                    <input type="time" name="time" value="${escapeHtml(c.time || "")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Repeat</label>
                    <select name="recurring" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        <option value="yearly" ${(c.recurring || "yearly") === "yearly" ? "selected" : ""}>Every Year</option>
                        <option value="once" ${c.recurring === "once" ? "selected" : ""}>One-Time</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Budget ($)</label>
                    <input type="number" min="0" step="5" name="budget" value="${escapeHtml(c.budget ? String(c.budget) : "")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs" placeholder="Optional">
                </div>
            </div>

            <!-- Honoree Chibi Multi-Select (Great for Couples & Family!) -->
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

            <!-- Celebration Theme Swatches -->
            <div class="space-y-1.5">
                <p class="text-[10.5px] font-semibold muted-text">Celebration Theme</p>
                <div class="flex flex-wrap gap-1.5">
                    ${CELEBRATION_THEMES.map((t) => `
                        <button type="button" data-cel-ed-theme="${t.id}" class="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${pickedTheme === t.id ? "text-white ring-2 ring-teal-400" : "btn-secondary"}" style="${pickedTheme === t.id ? `background:${t.bgCss};` : ""}">
                            ${t.icon} ${escapeHtml(t.label)}
                        </button>
                    `).join("")}
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input name="venue" value="${escapeHtml(c.venue || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Venue / Restaurant / Address (Maps link)">
                <input type="url" name="giftLink" value="${escapeHtml(c.giftLink || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Wishlist or Reservation URL (opt.)">
            </div>

            <textarea name="customMessage" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Custom greeting message for the Celebration Card (optional)...">${escapeHtml(c.customMessage || "")}</textarea>

            <div class="flex gap-2 pt-1">
                ${isEdit ? `<button type="button" id="cel-ed-del" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Delete</button>` : ""}
                <button type="button" id="cel-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Changes" : "🎉 Save Celebration"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-cel-honoree]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const id = btn.dataset.celHonoree;
                    if (pickedHonorees.has(id)) pickedHonorees.delete(id);
                    else pickedHonorees.add(id);
                    btn.className = `pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${pickedHonorees.has(id) ? "bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200" : "subtle-card"}`;
                });
            });

            bodyEl.querySelectorAll("[data-cel-ed-theme]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedTheme = btn.dataset.celEdTheme;
                    bodyEl.querySelectorAll("[data-cel-ed-theme]").forEach((b) => {
                        const t = CELEBRATION_THEMES.find((x) => x.id === b.dataset.celEdTheme);
                        const on = b.dataset.celEdTheme === pickedTheme;
                        b.className = `px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${on ? "text-white ring-2 ring-teal-400" : "btn-secondary"}`;
                        b.style.background = on && t ? t.bgCss : "";
                    });
                });
            });

            bodyEl.querySelector("#cel-ed-del")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({ title: "Delete celebration?", itemName: c.title });
                if (!ok || !state.householdId) return;
                await deleteDoc(householdDocRef(state.householdId, "reminders", c.id));
                closeModal();
                showToast("Celebration removed.", "info");
                if (typeof onSaved === "function") onSaved();
            });

            bodyEl.querySelector("#cel-ed-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#cel-editor-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const honoreeArr = Array.from(pickedHonorees);
                const payload = {
                    title: String(fd.get("title") || "").trim(),
                    type: String(fd.get("type") || "anniversary"),
                    date: String(fd.get("date") || getTodayISO()),
                    time: String(fd.get("time") || ""),
                    recurring: String(fd.get("recurring") || "yearly"),
                    leadDays: 14,
                    notifyPref: "In-App Banner",
                    profileId: honoreeArr.length === 1 ? honoreeArr[0] : "all",
                    honoreeIds: honoreeArr,
                    celebrationTheme: pickedTheme,
                    venue: String(fd.get("venue") || "").trim(),
                    budget: Math.max(0, parseFloat(fd.get("budget")) || 0),
                    giftLink: String(fd.get("giftLink") || "").trim(),
                    customMessage: String(fd.get("customMessage") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "reminders", c.id), payload);
                    showToast("Celebration updated! 🎉", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "reminders"), {
                        ...payload,
                        prepChecklist: [],
                        wishes: [],
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    launchFestiveParticles("confetti", 2600);
                    showToast("Celebration added! 🎉", "success");
                }
                closeModal();
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}
