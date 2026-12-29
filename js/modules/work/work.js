// ============================================================================
// NestKnot — Work, Projects, Time & Schedule Studio (Core Store & Engine)
// Exports: renderWork, cleanupWorkTimers, workStore, shared constants & helpers
// ============================================================================

import {
    state,
    saveUserPrefs,
    filterByActiveProfile,
    getProfileById,
    consumePendingDeepLink,
    highlightTargetElement,
    getTodayISO,
    isAdultOrCaregiver
} from "../../state.js";

import { renderWorkViewMarkup } from "./work-detail.js";
import { bindWorkEvents } from "./work-creator.js";

// ============================================================================
// SHARED MUTABLE WORK STORE (Persists smoothly across re-renders)
// ============================================================================

export const workStore = {
    activeWorkTab: "projects", // 'projects' | 'timetracker' | 'schedule' | 'deadlines' | 'gear'
    projectViewMode: "board",  // 'board' | 'list'
    activeBoardId: "",

    // Board Filters
    projectSearchTerm: "",
    filterMemberId: "all",
    filterLabelId: "all",
    filterPriority: "all",
    filterOnlyOpen: false,

    // Card Detail Modal Right-Column Activity Toggle
    showActivityDetails: true,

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

// ============================================================================
// CONSTANTS: BOARDS, LIST COLORS, LABELS, PRIORITIES, WORKSTREAMS & STATUSES
// ============================================================================

export const COLOR_SWATCHES = [
    "#0ea5e9", "#6366f1", "#8b5cf6", "#ec4899",
    "#f59e0b", "#10b981", "#14b8a6", "#f43f5e", "#64748b"
];

export const BOARD_BACKDROPS = [
    {
        id: "aurora_glass",
        label: "Aurora Glass",
        preview: "linear-gradient(135deg, #0ea5e9, #6366f1, #ec4899)",
        bg: "linear-gradient(135deg, rgba(14,165,233,0.18), rgba(99,102,241,0.16), rgba(236,72,153,0.14))"
    },
    {
        id: "midnight_velvet",
        label: "Midnight Velvet",
        preview: "linear-gradient(135deg, #1e1b4b, #4c1d95, #0f172a)",
        bg: "linear-gradient(135deg, rgba(30,27,75,0.42), rgba(76,29,149,0.34), rgba(15,23,42,0.42))"
    },
    {
        id: "mint_breeze",
        label: "Mint Lagoon",
        preview: "linear-gradient(135deg, #14b8a6, #0ea5e9, #10b981)",
        bg: "linear-gradient(135deg, rgba(20,184,166,0.18), rgba(14,165,233,0.15), rgba(16,185,129,0.14))"
    },
    {
        id: "sunset_bloom",
        label: "Sunset Bloom",
        preview: "linear-gradient(135deg, #fb923c, #f472b6, #a855f7)",
        bg: "linear-gradient(135deg, rgba(251,146,60,0.18), rgba(244,114,182,0.16), rgba(168,85,247,0.14))"
    },
    {
        id: "warm_slate",
        label: "Studio Slate",
        preview: "linear-gradient(135deg, #334155, #475569, #1e293b)",
        bg: "linear-gradient(135deg, rgba(51,65,85,0.26), rgba(30,41,59,0.24), rgba(71,85,105,0.20))"
    },
    {
        id: "frosted_clear",
        label: "Frosted Clear",
        preview: "linear-gradient(135deg, rgba(255,255,255,0.75), rgba(226,232,240,0.55))",
        bg: "linear-gradient(135deg, rgba(255,255,255,0.16), rgba(148,163,184,0.08))"
    }
];

export const LIST_COLOR_THEMES = [
    { id: "neutral", label: "Neutral Glass", swatch: "#64748b", bg: "rgba(15, 23, 42, 0.08)",    darkBg: "rgba(15, 23, 42, 0.44)",    accent: "#94a3b8" },
    { id: "purple",  label: "Royal Purple",  swatch: "#8b5cf6", bg: "rgba(139, 92, 246, 0.16)", darkBg: "rgba(88, 28, 135, 0.48)",   accent: "#a78bfa" },
    { id: "green",   label: "Sage Green",    swatch: "#10b981", bg: "rgba(16, 185, 129, 0.16)", darkBg: "rgba(20, 83, 45, 0.48)",    accent: "#34d399" },
    { id: "gold",    label: "Warm Gold",     swatch: "#eab308", bg: "rgba(234, 179, 8, 0.17)",  darkBg: "rgba(113, 63, 18, 0.48)",   accent: "#facc15" },
    { id: "blue",    label: "Ocean Blue",    swatch: "#0ea5e9", bg: "rgba(14, 165, 233, 0.16)", darkBg: "rgba(12, 74, 110, 0.48)",   accent: "#38bdf8" },
    { id: "rose",    label: "Blush Rose",    swatch: "#ec4899", bg: "rgba(236, 72, 153, 0.16)", darkBg: "rgba(131, 24, 67, 0.48)",   accent: "#f472b6" },
    { id: "teal",    label: "Teal Mint",     swatch: "#14b8a6", bg: "rgba(20, 184, 166, 0.16)", darkBg: "rgba(19, 78, 74, 0.48)",    accent: "#2dd4bf" }
];

export const DEFAULT_CARD_LABELS = [
    { id: "follow_up",     label: "FOLLOW UP", color: "#ef4444" },
    { id: "pct_50",        label: "50%",       color: "#f97316" },
    { id: "patio",         label: "PATIO",     color: "#0ea5e9" },
    { id: "paused",        label: "PAUSED",    color: "#64748b" },
    { id: "priority_gold", label: "HIGHLIGHT", color: "#eab308" },
    { id: "plan_check",    label: "PLAN CHECK",color: "#8b5cf6" },
    { id: "approved",      label: "APPROVED",  color: "#10b981" }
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
// CLEANUP
// ============================================================================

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
    stopBoardAutoScroll();
}

// ============================================================================
// MULTI-BOARD, LIST, LABEL, MEMBER & ACTIVITY ENGINE
// ============================================================================

function buildStarterBoard() {
    return {
        id: "board_main",
        name: "Workspace Board",
        backdrop: "aurora_glass",
        lists: [
            { id: "list_intake",   label: "Pending / Intake", color: "neutral", collapsed: false },
            { id: "list_active",   label: "In Progress",      color: "purple",  collapsed: false },
            { id: "list_review",   label: "Review / Waiting", color: "gold",    collapsed: false },
            { id: "list_complete", label: "Completed",        color: "green",   collapsed: false }
        ]
    };
}

export function getBoardsData() {
    const raw = state.userPrefs?.workBoards;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw.map((b, bIdx) => ({
            id: String(b.id || `board_${bIdx}`),
            name: String(b.name || "Untitled Board"),
            backdrop: String(b.backdrop || "aurora_glass"),
            lists: Array.isArray(b.lists) && b.lists.length > 0
                ? b.lists.map((l, lIdx) => ({
                    id: String(l.id || `list_${lIdx}`),
                    label: String(l.label || "Untitled List"),
                    color: LIST_COLOR_THEMES.some((t) => t.id === l.color) ? l.color : "neutral",
                    collapsed: Boolean(l.collapsed)
                }))
                : [{ id: `list_${Date.now().toString(36)}`, label: "To Do", color: "neutral", collapsed: false }]
        }));
    }
    return [buildStarterBoard()];
}

export function getActiveBoard(boards) {
    const list = Array.isArray(boards) && boards.length > 0 ? boards : getBoardsData();
    const preferredId = workStore.activeBoardId || state.userPrefs?.workActiveBoardId || "";
    const match = list.find((b) => b.id === preferredId) || list[0];
    workStore.activeBoardId = match.id;
    return match;
}

export async function saveBoardsData(nextBoards, activeBoardId = null) {
    const clean = Array.isArray(nextBoards) && nextBoards.length > 0 ? nextBoards : [buildStarterBoard()];
    const nextActive = activeBoardId || workStore.activeBoardId || clean[0].id;
    workStore.activeBoardId = nextActive;
    await saveUserPrefs({
        workBoards: clean,
        workActiveBoardId: nextActive
    });
}

export function getListColorTheme(colorId) {
    return LIST_COLOR_THEMES.find((t) => t.id === colorId) || LIST_COLOR_THEMES[0];
}

export function getBoardBackdropMeta(backdropId) {
    return BOARD_BACKDROPS.find((b) => b.id === backdropId) || BOARD_BACKDROPS[0];
}

export function getAllCardLabels() {
    const custom = Array.isArray(state.userPrefs?.workBoardLabels) ? state.userPrefs.workBoardLabels : [];
    const seen = new Set();
    const out = [];
    [...DEFAULT_CARD_LABELS, ...custom].forEach((lb) => {
        if (!lb || !lb.id || seen.has(lb.id)) return;
        seen.add(lb.id);
        out.push({
            id: String(lb.id),
            label: String(lb.label || "Label"),
            color: String(lb.color || "#6366f1"),
            isCustom: !DEFAULT_CARD_LABELS.some((d) => d.id === lb.id)
        });
    });
    return out;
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

// Multiple Named Checklists Normalizer (backward compatible with single `checklist`)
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
    return { total, done, allDone: total > 0 && done === total };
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

export function getBoardMembers() {
    const profiles = (state.profiles || []).filter((p) => p.relationship !== "pet" && !(p.lifeStages || []).includes("pet"));
    const customMembers = Array.isArray(state.userPrefs?.workBoardMembers) ? state.userPrefs.workBoardMembers : [];
    const seen = new Set();
    const out = [];

    profiles.forEach((p, idx) => {
        const name = String(p.name || "Member").trim();
        const initials = name.split(/\s+/).map((w) => w[0] || "").join("").toUpperCase().slice(0, 2) || "M";
        seen.add(p.id);
        out.push({
            id: p.id,
            name,
            initials,
            avatar: p.avatar || "",
            photoUrl: p.photoUrl || "",
            color: p.color || COLOR_SWATCHES[idx % COLOR_SWATCHES.length],
            isCustom: false
        });
    });

    customMembers.forEach((m, idx) => {
        if (!m || !m.id || seen.has(m.id)) return;
        seen.add(m.id);
        const name = String(m.name || "Teammate").trim();
        const initials = String(m.initials || name.split(/\s+/).map((w) => w[0] || "").join("").toUpperCase().slice(0, 2) || "T");
        out.push({
            id: String(m.id),
            name,
            initials,
            avatar: "",
            photoUrl: "",
            color: String(m.color || COLOR_SWATCHES[(idx + 3) % COLOR_SWATCHES.length]),
            isCustom: true
        });
    });

    return out;
}

export function getCurrentActorMeta() {
    const active = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;
    const name = active?.name
        || state.user?.displayName
        || (state.profiles?.[0]?.name)
        || "Me";
    const initials = name.split(/\s+/).map((w) => w[0] || "").join("").toUpperCase().slice(0, 2) || "ME";
    return {
        uid: state.userId || "local",
        name,
        initials,
        color: active?.color || "#6366f1"
    };
}

export function createActivityEntry(type, text, extra = {}) {
    const actor = getCurrentActorMeta();
    return {
        id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        type, // 'comment' | 'system'
        authorName: actor.name,
        authorInitials: actor.initials,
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
    return isAdultOrCaregiver() || item.createdBy === state.userId;
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderWork(container, navigate, { animate = true } = {}) {
    if (!container) return;
    stopBoardAutoScroll();

    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;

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

    const timeLogs = filterByActiveProfile(state.extras || [])
        .filter((e) => e.moduleType === "time_tracker")
        .sort((a, b) =>
            (b.dueDate || "").localeCompare(a.dueDate || "")
            || (b.startTime || "").localeCompare(a.startTime || "")
            || (b.createdAtMs || 0) - (a.createdAtMs || 0)
        );

    const allSW = filterByActiveProfile(state.schoolWork || []);
    const deadlines = allSW.filter((i) => i.kind === "work_deadline");
    const allProjects = allSW.filter((i) => i.kind === "work_project" && !i.archived);
    const workSchedule = allSW.filter(isWorkScheduleBlock);
    const gearItems = allSW.filter((i) => i.kind === "work_gear");
    const workGoals = allSW.filter((i) => i.kind === "work_goal");

    const boards = getBoardsData();
    const activeBoard = getActiveBoard(boards);
    const boardProjects = allProjects.filter((p) => (p.boardId || boards[0].id) === activeBoard.id);

    const cardLabels = getAllCardLabels();
    const boardMembers = getBoardMembers();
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
        workGoals,
        gearItems
    };

    container.innerHTML = renderWorkViewMarkup(ctx);
    bindWorkEvents(container, navigate, ctx);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-work-card="${safeId}"]`);
            if (targetEl) highlightTargetElement(targetEl);
        });
    }
}
