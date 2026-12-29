// ============================================================================
// NestKnot — Work, Projects, Time & Schedule Studio (Unified Mode)
// Exports: renderWork(container, navigate, options), cleanupWorkTimers()
// Tab Order: Projects • Time Tracker • Schedule & Meetings • Deadlines • Goals & Gear
// Board View w/ Edge Auto-Scroll & ◀/▶ Move • Custom Stages & Custom Labels
// Time Tracker w/ Live & Manual Break Time • Export PDF (Timesheet / Invoice)
// Scoped Independent Daily Schedule Blocks • Drag-and-Drop • Custom Types/Statuses
// Live-Synced with My Day & Calendar via state.schoolWork (Zero Duplicates)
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
    formatTime12h,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    canEditModule,
    isAdultOrCaregiver
} from "../state.js";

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

// --- Local Module UI State (Projects First) ---
let activeWorkTab = "projects"; // 'projects' | 'timetracker' | 'schedule' | 'deadlines' | 'gear'
let projectViewMode = "board";  // 'board' | 'list'
let projectSearchTerm = "";
let showCompletedDeadlines = true;

// --- Schedule & Meetings View State ---
let schedWeekOffset = 0;
let schedStreamFilter = "all";
let schedStatusFilter = "all";

// --- Board Drag & Auto-Scroll State ---
let boardAutoScrollRaf = null;
let boardAutoScrollSpeed = 0;
let suppressCardClickUntil = 0;

// --- Project Board Templates & Starter Labels ---
const BOARD_TEMPLATES = {
    architecture: {
        label: "Architecture & Construction",
        icon: "📐",
        lists: [
            { id: "intake",       label: "Intake & Site Measure",   icon: "📐", color: "#0ea5e9" },
            { id: "drafting",     label: "Drafting & Design",       icon: "✏️", color: "#6366f1" },
            { id: "engineering",  label: "Engineering / Title 24",  icon: "🏗️", color: "#8b5cf6" },
            { id: "submittal",    label: "City Submittal",          icon: "🏛️", color: "#ec4899" },
            { id: "plan_check",   label: "Plan Check Corrections",  icon: "📋", color: "#f59e0b" },
            { id: "permit_rti",   label: "Permit Issued (RTI)",     icon: "✅", color: "#10b981" },
            { id: "construction", label: "Construction / Closeout", icon: "🔨", color: "#14b8a6" }
        ]
    },
    standard: {
        label: "Standard Workflow",
        icon: "🗂️",
        lists: [
            { id: "backlog",     label: "Backlog",          icon: "🗂️", color: "#94a3b8" },
            { id: "in_progress", label: "In Progress",      icon: "⚡", color: "#6366f1" },
            { id: "waiting",     label: "Waiting / Review", icon: "⏳", color: "#f59e0b" },
            { id: "done",        label: "Done",             icon: "✨", color: "#10b981" }
        ]
    }
};

const DEFAULT_CARD_LABELS = [
    { id: "residential",   label: "Residential",   color: "#0ea5e9" },
    { id: "commercial_ti", label: "Commercial TI", color: "#8b5cf6" },
    { id: "plan_check",    label: "Plan Check",    color: "#f59e0b" },
    { id: "urgent",        label: "Urgent",        color: "#ef4444" },
    { id: "revision",      label: "Revision",      color: "#ec4899" },
    { id: "site_measure",  label: "Site Measure",  color: "#14b8a6" },
    { id: "client_review", label: "Client Review", color: "#10b981" }
];

const COLOR_SWATCHES = ["#0ea5e9", "#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#14b8a6", "#f43f5e", "#64748b"];

// --- Expanded Studio Workstreams & Statuses (All Extensible with Custom Items) ---
const DEFAULT_WORKSTREAMS = [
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

const DEFAULT_SCHEDULE_STATUSES = [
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

// --- Time Tracker State (With Break Tracking) ---
const TIME_CATEGORIES = ["Work", "Client Call", "Design / Build", "Admin", "Research", "Deep Focus", "Study", "Personal Project"];

const TIME_CATEGORY_META = {
    "Work":             { emoji: "💼", color: "#6366f1", bg: "rgba(99, 102, 241, 0.14)", border: "rgba(99, 102, 241, 0.38)" },
    "Client Call":      { emoji: "📞", color: "#0ea5e9", bg: "rgba(14, 165, 233, 0.14)", border: "rgba(14, 165, 233, 0.38)" },
    "Design / Build":   { emoji: "🛠️", color: "#ec4899", bg: "rgba(236, 72, 153, 0.14)", border: "rgba(236, 72, 153, 0.38)" },
    "Admin":            { emoji: "🗂️", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)", border: "rgba(245, 158, 11, 0.38)" },
    "Research":         { emoji: "🔎", color: "#14b8a6", bg: "rgba(20, 184, 166, 0.14)", border: "rgba(20, 184, 166, 0.38)" },
    "Deep Focus":       { emoji: "🎧", color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.14)", border: "rgba(139, 92, 246, 0.38)" },
    "Study":            { emoji: "📚", color: "#3b82f6", bg: "rgba(59, 130, 246, 0.14)", border: "rgba(59, 130, 246, 0.38)" },
    "Personal Project": { emoji: "🚀", color: "#a855f7", bg: "rgba(168, 85, 247, 0.14)", border: "rgba(168, 85, 247, 0.38)" }
};

const TT_RING_RADIUS = 54;
const TT_RING_CIRCUMFERENCE = 2 * Math.PI * TT_RING_RADIUS;

let ttInterval = null;
let ttElapsedSec = 0;
let ttBreakSec = 0;
let ttRunning = false;
let ttOnBreak = false;
let ttLiveStartTime = "";
let ttLabelInput = "";
let ttClientInput = "";
let ttHourlyRateInput = "";
let ttLinkedProjectId = "";
let ttCategory = "Work";
let ttBillable = true;
let ttManualDate = "";
let ttManualStartTime = "";
let ttManualEndTime = "";
let ttManualBreakMins = 0;
let ttManualNotes = "";
let ttWeekOffset = 0;
let ttSelectedDayISO = "";
let ttFilterRange = "week"; // 'week' | 'today' | 'all'
let ttFilterCat = "all";
let ttHistorySearch = "";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const WEEKDAY_SHORT = {
    Monday: "Mon",
    Tuesday: "Tue",
    Wednesday: "Wed",
    Thursday: "Thu",
    Friday: "Fri",
    Saturday: "Sat",
    Sunday: "Sun"
};

// ============================================================================
// CLEANUP & CUSTOM METADATA HELPERS
// ============================================================================

function stopBoardAutoScroll() {
    boardAutoScrollSpeed = 0;
    if (boardAutoScrollRaf !== null) {
        cancelAnimationFrame(boardAutoScrollRaf);
        boardAutoScrollRaf = null;
    }
}

export function cleanupWorkTimers() {
    if (ttInterval) {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
        ttOnBreak = false;
    }
    stopBoardAutoScroll();
}

function getBoardLists() {
    const saved = state.userPrefs?.workBoardLists;
    if (Array.isArray(saved) && saved.length > 0) {
        return saved.map((l) => ({
            id: String(l.id || "list"),
            label: String(l.label || "Untitled"),
            icon: String(l.icon || "📌"),
            color: String(l.color || "#6366f1")
        }));
    }
    return BOARD_TEMPLATES.architecture.lists.map((l) => ({ ...l }));
}

function getAllCardLabels() {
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

function getWorkScheduleTypes() {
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

function getWorkScheduleStatuses() {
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

function getWeeklyTargetHours() {
    const direct = Number(state.userPrefs?.workWeeklyTargetHours);
    return direct > 0 ? direct : 40;
}

function resolveWorkstreamMeta(block, allTypes) {
    const key = String(block?.workstream || block?.shiftMode || (block?.scheduleType === "meeting" ? "client" : "office"));
    return allTypes.find((t) => t.id === key) || allTypes[0] || DEFAULT_WORKSTREAMS[0];
}

function resolveStatusMeta(block, allStatuses) {
    const key = String(block?.status || "scheduled");
    return allStatuses.find((s) => s.id === key) || allStatuses[0] || DEFAULT_SCHEDULE_STATUSES[0];
}

function getShiftDays(block) {
    if (Array.isArray(block?.daysOfWeek) && block.daysOfWeek.length > 0) {
        return block.daysOfWeek.filter((d) => WEEKDAYS.includes(d));
    }
    return block?.dayOfWeek && WEEKDAYS.includes(block.dayOfWeek) ? [block.dayOfWeek] : [];
}

function resolveProjectListId(project, lists) {
    const rawStage = String(project?.stage || "").trim();
    if (lists.some((l) => l.id === rawStage)) return rawStage;
    if (project?.completed) return lists[lists.length - 1]?.id || "done";
    return lists[0]?.id || "backlog";
}

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function safeHref(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
}

function pad2(n) {
    return String(n).padStart(2, "0");
}

function fmtHHMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(r)}`;
}

function fmtDurationHuman(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function fmtDecimalHours(mins) {
    return `${(Math.max(0, Number(mins) || 0) / 60).toFixed(2)}h`;
}

function dateObjToISO(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function isoToLocalDate(iso) {
    const parts = String(iso || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getWeekdayNameFromISO(iso) {
    const dt = isoToLocalDate(iso);
    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dt.getDay()] || "Monday";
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
    return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
}

function calcTimeRangeDuration(startHHMM, endHHMM) {
    const s = parseTimeToMins(startHHMM);
    const e = parseTimeToMins(endHHMM);
    if (s === null || e === null || e === s) return { mins: 0, overnight: false, valid: false };
    if (e > s) return { mins: e - s, overnight: false, valid: true };
    return { mins: (1440 - s) + e, overnight: true, valid: true };
}

function ensureDefaultManualTimes() {
    if (!ttManualStartTime || !ttManualEndTime) {
        const now = new Date();
        const rounded = Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) * 5;
        const endMins = rounded >= 60 ? rounded : 600;
        ttManualStartTime = minsToHHMM(Math.max(0, endMins - 60));
        ttManualEndTime = minsToHHMM(endMins);
    }
}

function getWeekDaysForOffset(weekOffset = 0) {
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

function formatWeekSpanLabel(weekDays) {
    if (!weekDays || weekDays.length < 7) return "";
    const first = isoToLocalDate(weekDays[0].iso);
    const last = isoToLocalDate(weekDays[6].iso);
    const opts = { month: "short", day: "numeric" };
    return `${first.toLocaleDateString(undefined, opts)} – ${last.toLocaleDateString(undefined, opts)}`;
}

function computeScopedDates(scopeMode, pickedWeekdaysSet, { singleDate = "", customStart = "", customEnd = "", currentWeekOffset = 0 } = {}) {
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

function getTimeCatMeta(cat) {
    return TIME_CATEGORY_META[cat] || {
        emoji: "⏱️",
        color: "#6366f1",
        bg: "rgba(99, 102, 241, 0.14)",
        border: "rgba(99, 102, 241, 0.38)"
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
    if (iso === getTodayISO()) return "Today";
    if (iso === getOffsetDateISO(1)) return "Yesterday";
    return isoToLocalDate(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function isWorkScheduleBlock(item) {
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

function canDeleteExtra(item) {
    return isAdultOrCaregiver() || item.createdBy === state.userId;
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

function renderKawaiiDeskBuddy(running = false, onBreak = false) {
    return `
        <svg viewBox="0 0 64 64" class="w-12 h-12 sm:w-14 sm:h-14 overflow-visible flex-shrink-0 ${running && !onBreak ? "wk-buddy-typing" : "wk-buddy-idle"}" aria-hidden="true">
            <defs>
                <linearGradient id="wkBuddyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${onBreak ? "#fbbf24" : "#5eead4"}"/>
                    <stop offset="52%" stop-color="${onBreak ? "#fb923c" : "#0ea5e9"}"/>
                    <stop offset="100%" stop-color="${onBreak ? "#f472b6" : "#6366f1"}"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="59" rx="18" ry="3.5" fill="rgba(15,23,42,0.16)"/>
            <rect x="11" y="17" width="42" height="33" rx="11" fill="url(#wkBuddyGrad)" stroke="#ffffff" stroke-width="2.4"/>
            <rect x="16" y="22" width="32" height="21" rx="7" fill="rgba(255,255,255,0.93)"/>
            <path d="M8 50 L56 50 L52 56 L12 56 Z" fill="#cbd5e1" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
            ${onBreak ? `
                <path d="M22.5 32 Q25 35 27.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M36.5 32 Q39 35 41.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
            ` : running ? `
                <path d="M22.5 32 Q25 28.5 27.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M36.5 32 Q39 28.5 41.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
            ` : `
                <circle cx="25" cy="31.5" r="2.7" fill="#1e293b"/>
                <circle cx="39" cy="31.5" r="2.7" fill="#1e293b"/>
                <circle cx="25.9" cy="30.5" r="1" fill="#ffffff"/>
                <circle cx="39.9" cy="30.5" r="1" fill="#ffffff"/>
            `}
            <ellipse cx="21" cy="36.2" rx="2.7" ry="1.5" fill="#fb7185" opacity="0.58"/>
            <ellipse cx="43" cy="36.2" rx="2.7" ry="1.5" fill="#fb7185" opacity="0.58"/>
            <path d="M29 36.2 Q32 39.8 35 36.2" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
            <path d="M55 14 L56.5 10 L58 14 L62 15.5 L58 17 L56.5 21 L55 17 L51 15.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

// ============================================================================
// TIME TRACKER DOM SYNC & PDF EXPORT (WITH BREAK TIME)
// ============================================================================

function syncLiveStopwatchDom() {
    const clk = document.getElementById("wk-tt-clock-display");
    if (clk) clk.textContent = fmtHHMMSS(ttElapsedSec);

    const brkEl = document.getElementById("wk-tt-break-display");
    if (brkEl) {
        brkEl.textContent = `☕ Break ${fmtHHMMSS(ttBreakSec)}`;
        brkEl.classList.toggle("hidden", !ttOnBreak && ttBreakSec === 0);
    }

    const ring = document.getElementById("wk-tt-ring-progress");
    if (ring) {
        const activeSec = ttOnBreak ? ttBreakSec : ttElapsedSec;
        ring.style.strokeDashoffset = computeRingOffset(activeSec).toFixed(2);
    }

    const sub = document.getElementById("wk-tt-clock-sub");
    if (sub) {
        if (ttRunning && ttOnBreak) {
            sub.textContent = "☕ On Break — work timer paused";
        } else if (ttRunning) {
            sub.textContent = ttLiveStartTime ? `Clocked in at ${formatTime12h(ttLiveStartTime)}` : "Live session";
        } else if (ttElapsedSec > 0) {
            sub.textContent = "Paused • Ready to save";
        } else {
            sub.textContent = "Press Start to clock in";
        }
    }
}

function syncManualDurationPreview(container) {
    const previewEl = container.querySelector("#wk-tt-calc-duration-badge");
    const submitBtn = container.querySelector("#wk-tt-manual-submit-btn");
    const calc = calcTimeRangeDuration(ttManualStartTime, ttManualEndTime);
    const brk = Math.max(0, Number(ttManualBreakMins) || 0);
    const netMins = calc.valid ? (calc.mins - brk) : 0;
    const isValid = calc.valid && netMins > 0;

    if (previewEl) {
        if (isValid) {
            previewEl.innerHTML = `
                <span class="font-mono font-extrabold text-sm">${fmtDurationHuman(netMins)}</span>
                <span class="text-[11px] opacity-75 font-semibold">(${fmtDecimalHours(netMins)})</span>
                ${brk > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">−${brk}m brk</span>` : ""}
                ${calc.overnight ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-500">+1d</span>` : ""}
            `;
            previewEl.classList.remove("text-rose-500");
        } else {
            previewEl.innerHTML = `<span class="text-xs font-bold">${calc.valid ? "Break exceeds duration" : "End time must differ from start"}</span>`;
            previewEl.classList.add("text-rose-500");
        }
    }
    if (submitBtn) submitBtn.disabled = !isValid;
}

function openExportPdfModal(allLogs, weekLogs, weekDays) {
    const clients = Array.from(new Set(allLogs.map((l) => String(l.client || "").trim()).filter(Boolean))).sort();
    const defaultStudio = state.user?.displayName || state.household?.name || "NestKnot Work Studio";
    const defaultInvNum = `INV-${getTodayISO().replace(/-/g, "")}`;

    openModal("📄 Export PDF (Timesheet / Invoice)", `
        <form id="wk-pdf-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">PDF Style</label>
                    <select name="pdfType" id="wk-pdf-type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="invoice">🧾 Client Invoice PDF</option>
                        <option value="timesheet">⏱️ Weekly Timesheet PDF</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Date Range</label>
                    <select name="range" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="week">Current Week (${escapeHtml(formatWeekSpanLabel(weekDays))})</option>
                        <option value="all">All Logged Entries (${allLogs.length})</option>
                    </select>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Your Name / Studio</label>
                    <input name="studioName" value="${escapeHtml(defaultStudio)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Filter by Client</label>
                    <select name="clientFilter" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="all">All Clients / Entries</option>
                        ${clients.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
                    </select>
                </div>
            </div>

            <div id="wk-pdf-invoice-extra" class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Invoice #</label>
                    <input name="invoiceNum" value="${escapeHtml(defaultInvNum)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono">
                </div>
                <label class="flex items-center gap-2 text-xs font-bold cursor-pointer pt-5">
                    <input type="checkbox" name="billableOnly" class="app-checkbox" checked>
                    <span>Billable entries only</span>
                </label>
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-pdf-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">⬇ Download PDF</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const typeSel = bodyEl.querySelector("#wk-pdf-type");
            const invExtra = bodyEl.querySelector("#wk-pdf-invoice-extra");
            typeSel?.addEventListener("change", () => {
                invExtra?.classList.toggle("hidden", typeSel.value !== "invoice");
            });

            bodyEl.querySelector("#wk-pdf-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-pdf-form")?.addEventListener("submit", (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const pdfType = fd.get("pdfType") || "invoice";
                const range = fd.get("range") || "week";
                const studioName = String(fd.get("studioName") || "Work Studio").trim();
                const clientFilter = String(fd.get("clientFilter") || "all");
                const invoiceNum = String(fd.get("invoiceNum") || defaultInvNum).trim();
                const billableOnly = pdfType === "invoice" && fd.get("billableOnly") === "on";

                let rows = range === "all" ? [...allLogs] : [...weekLogs];
                if (clientFilter !== "all") {
                    rows = rows.filter((r) => String(r.client || "").trim() === clientFilter);
                }
                if (billableOnly) {
                    rows = rows.filter((r) => r.billable !== false);
                }

                if (rows.length === 0) {
                    showToast("No matching time entries to export.", "warning");
                    return;
                }

                generateWorkPdf({
                    pdfType,
                    studioName,
                    clientLabel: clientFilter === "all" ? "All Clients" : clientFilter,
                    invoiceNum,
                    periodLabel: range === "all" ? "All Logged Sessions" : formatWeekSpanLabel(weekDays),
                    rows
                });
                closeModal();
            });
        }
    });
}

function generateWorkPdf({ pdfType, studioName, clientLabel, invoiceNum, periodLabel, rows }) {
    const isInvoice = pdfType === "invoice";
    const totalMins = rows.reduce((s, r) => s + (Number(r.durationMins) || 0), 0);
    const totalBreakMins = rows.reduce((s, r) => s + (Number(r.breakMins) || 0), 0);
    const totalHrs = (totalMins / 60).toFixed(2);
    const totalAmount = rows.reduce((s, r) => {
        const rate = Number(r.hourlyRate) || 0;
        if (r.billable === false || rate <= 0) return s;
        return s + ((Number(r.durationMins) || 0) / 60) * rate;
    }, 0);

    const jsPdfLib = window.jspdf?.jsPDF;
    if (typeof jsPdfLib === "function") {
        const doc = new jsPdfLib({ unit: "pt", format: "letter" });
        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        let y = 48;

        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, pageW, 88, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(18);
        doc.text(isInvoice ? "INVOICE" : "WEEKLY TIMESHEET", 40, 42);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(studioName, 40, 62);

        doc.setFont("helvetica", "bold");
        doc.text(isInvoice ? `Invoice #: ${invoiceNum}` : `Period: ${periodLabel}`, pageW - 40, 40, { align: "right" });
        doc.setFont("helvetica", "normal");
        doc.text(`Date: ${getTodayISO()}`, pageW - 40, 56, { align: "right" });
        doc.text(`Client: ${clientLabel}`, pageW - 40, 72, { align: "right" });

        y = 114;
        doc.setTextColor(30, 41, 59);
        doc.setFillColor(241, 245, 249);
        doc.rect(40, y - 14, pageW - 80, 22, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text("DATE", 48, y);
        doc.text("DESCRIPTION / PHASE", 118, y);
        doc.text("NET HRS", isInvoice ? 385 : 420, y, { align: "right" });
        if (isInvoice) {
            doc.text("RATE", 455, y, { align: "right" });
            doc.text("AMOUNT", pageW - 48, y, { align: "right" });
        } else {
            doc.text("BREAK", 475, y, { align: "right" });
            doc.text("TIME", pageW - 48, y, { align: "right" });
        }
        y += 20;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        rows.forEach((r) => {
            if (y > pageH - 95) {
                doc.addPage();
                y = 54;
            }
            const hrs = ((Number(r.durationMins) || 0) / 60).toFixed(2);
            const brk = Number(r.breakMins) || 0;
            const rate = Number(r.hourlyRate) || 0;
            const amt = (r.billable !== false && rate > 0) ? (Number(hrs) * rate) : 0;
            const desc = `${r.title || "Session"}${r.client ? ` [${r.client}]` : ""} (${r.category || "Work"})`;
            const clippedDesc = desc.length > 44 ? `${desc.slice(0, 41)}...` : desc;
            const timeSpan = r.startTime && r.endTime ? `${formatTime12h(r.startTime)}-${formatTime12h(r.endTime)}` : "-";

            doc.setTextColor(30, 41, 59);
            doc.text(String(r.dueDate || ""), 48, y);
            doc.text(clippedDesc, 118, y);
            doc.text(`${hrs}h`, isInvoice ? 385 : 420, y, { align: "right" });
            if (isInvoice) {
                doc.text(rate > 0 ? `$${rate.toFixed(0)}/h` : "-", 455, y, { align: "right" });
                doc.text(amt > 0 ? formatCurrency(amt) : "-", pageW - 48, y, { align: "right" });
            } else {
                doc.text(brk > 0 ? `${brk}m` : "-", 475, y, { align: "right" });
                doc.text(timeSpan, pageW - 48, y, { align: "right" });
            }

            doc.setDrawColor(226, 232, 240);
            doc.line(40, y + 7, pageW - 40, y + 7);
            y += 22;
        });

        y += 14;
        if (y > pageH - 80) {
            doc.addPage();
            y = 54;
        }
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(pageW - 250, y - 14, 210, isInvoice ? 58 : 48, 8, 8, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Net Hours: ${totalHrs}h`, pageW - 52, y + 4, { align: "right" });
        if (!isInvoice && totalBreakMins > 0) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.text(`Total Breaks: ${fmtDurationHuman(totalBreakMins)}`, pageW - 52, y + 20, { align: "right" });
        }
        if (isInvoice) {
            doc.setFontSize(12);
            doc.setTextColor(13, 148, 136);
            doc.text(`Total Due: ${formatCurrency(totalAmount)}`, pageW - 52, y + 26, { align: "right" });
        }

        const fileName = isInvoice
            ? `${invoiceNum.replace(/[^a-zA-Z0-9_-]/g, "") || "invoice"}.pdf`
            : `nestknot-timesheet-${getTodayISO()}.pdf`;
        doc.save(fileName);
        showToast(`Downloaded ${fileName}!`, "success");
        return;
    }

    const w = window.open("", "_blank");
    if (!w) {
        showToast("Allow pop-ups to print PDF offline.", "warning");
        return;
    }
    w.document.write(`
        <html><head><title>${escapeHtml(isInvoice ? invoiceNum : "Timesheet")}</title>
        <style>body{font-family:sans-serif;padding:32px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #e2e8f0;padding:8px;text-align:left;font-size:12px}th{background:#f1f5f9}</style>
        </head><body>
        <h2>${escapeHtml(isInvoice ? `Invoice ${invoiceNum}` : "Weekly Timesheet")} — ${escapeHtml(studioName)}</h2>
        <p>Client: ${escapeHtml(clientLabel)} • Period: ${escapeHtml(periodLabel)}</p>
        <table><thead><tr><th>Date</th><th>Task</th><th>Net Hours</th><th>Break</th>${isInvoice ? "<th>Amount</th>" : ""}</tr></thead><tbody>
        ${rows.map((r) => {
            const hrs = ((Number(r.durationMins) || 0) / 60).toFixed(2);
            const brk = Number(r.breakMins) || 0;
            const amt = (r.billable !== false && Number(r.hourlyRate) > 0) ? formatCurrency(Number(hrs) * Number(r.hourlyRate)) : "-";
            return `<tr><td>${escapeHtml(r.dueDate || "")}</td><td>${escapeHtml(r.title || "")}</td><td>${hrs}h</td><td>${brk > 0 ? `${brk}m` : "-"}</td>${isInvoice ? `<td>${amt}</td>` : ""}</tr>`;
        }).join("")}
        </tbody></table>
        <h3>Total Net Hours: ${totalHrs}h ${isInvoice ? `• Total Due: ${formatCurrency(totalAmount)}` : ""}</h3>
        </body></html>
    `);
    w.document.close();
    w.print();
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
            activeWorkTab = "timetracker";
            ttSelectedDayISO = "";
            ttFilterRange = "all";
            ttFilterCat = "all";
            ttHistorySearch = "";
        } else if (sub === "work_project" || sub === "projects") {
            activeWorkTab = "projects";
        } else if (sub === "work" || sub === "meeting" || sub === "schedule") {
            activeWorkTab = "schedule";
        } else if (sub === "work_deadline" || sub === "deadlines") {
            activeWorkTab = "deadlines";
            showCompletedDeadlines = true;
        } else if (sub === "work_gear" || sub === "work_goal" || sub === "gear") {
            activeWorkTab = "gear";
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
    const projects = allSW.filter((i) => i.kind === "work_project");
    const workSchedule = allSW.filter(isWorkScheduleBlock);
    const gearItems = allSW.filter((i) => i.kind === "work_gear");
    const workGoals = allSW.filter((i) => i.kind === "work_goal");

    const boardLists = getBoardLists();
    const cardLabels = getAllCardLabels();
    const scheduleTypes = getWorkScheduleTypes();
    const scheduleStatuses = getWorkScheduleStatuses();
    const weeklyTargetHours = getWeeklyTargetHours();

    const weekDays = getWeekDaysForOffset(ttWeekOffset);
    const schedWeekDays = getWeekDaysForOffset(schedWeekOffset);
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
    const lastListId = boardLists[boardLists.length - 1]?.id || "done";
    const activeProjects = projects.filter((p) => !p.completed && resolveProjectListId(p, boardLists) !== lastListId);

    // Scheduled hours in the viewed schedule week (supports both independent dated blocks & any legacy repeating blocks)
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

    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <style>
            @keyframes wkBuddyTyping { 0%, 100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-3px) rotate(2deg); } }
            @keyframes wkBuddyIdle   { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }
            .wk-buddy-typing { animation: wkBuddyTyping 1.15s ease-in-out infinite; }
            .wk-buddy-idle   { animation: wkBuddyIdle 3.5s ease-in-out infinite; }
            .tt-cat-chip { transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.18s ease, border-color 0.18s ease; }
            .tt-cat-chip:hover { transform: translateY(-1px) scale(1.02); }
            .tt-day-col { transition: transform 0.22s ease, border-color 0.2s ease; }
            .tt-day-col:hover { transform: translateY(-2px); }
            .wk-board-scroll {
                display: flex;
                gap: 0.9rem;
                overflow-x: auto;
                padding-bottom: 0.85rem;
                align-items: flex-start;
                scroll-behavior: auto;
            }
            .wk-list-col {
                width: 290px;
                min-width: 290px;
                flex-shrink: 0;
                transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
            }
            .wk-list-col.drag-over, .wk-sched-day-col.drag-over {
                border-color: #14b8a6 !important;
                box-shadow: 0 0 0 2.5px rgba(20, 184, 166, 0.45);
                background: rgba(20, 184, 166, 0.08);
            }
            .wk-project-card, .wk-sched-block {
                cursor: grab;
                user-select: none;
                transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
            }
            .wk-project-card:active, .wk-sched-block:active { cursor: grabbing; }
            .wk-project-card:hover, .wk-sched-block:hover {
                transform: translateY(-2px);
                box-shadow: 0 10px 22px -12px rgba(15, 23, 42, 0.35);
            }
            .wk-project-card.dragging, .wk-sched-block.dragging { opacity: 0.4; transform: scale(0.97); }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. UNIFIED WORK STUDIO HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(13,148,136,0.20), rgba(99,102,241,0.16), rgba(56,189,248,0.12));">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                        ${renderKawaiiDeskBuddy(ttRunning, ttOnBreak)}
                        <div class="min-w-0 space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                                    💼 Work, Projects &amp; Schedule Studio
                                </span>
                                ${ttRunning ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${ttOnBreak ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300"}">${ttOnBreak ? "☕ On Break" : "● Clocked In"}</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">⇄ Synced to My Day &amp; Calendar</span>
                            </div>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s Work Studio` : "Work &amp; Projects Studio"}
                            </h1>
                            <p class="text-xs sm:text-sm muted-text">
                                Visual project pipelines, smart time &amp; break tracking, flexible independent schedules, PDF invoicing &amp; deadlines.
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        <button type="button" id="wk-add-sched-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Schedule / Meeting</button>
                        <button type="button" id="wk-add-deadline-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Deadline</button>
                    </div>
                </div>

                <!-- Quick Export & Money Sync Bar -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" id="wk-export-pdf-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-extrabold">📄 Export PDF</button>
                        <button type="button" id="wk-export-csv-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">⬇ Export CSV</button>
                    </div>

                    ${(weekEarnings > 0 && canEditModule("finance")) ? `
                        <button type="button" id="wk-log-income-btn" class="px-3.5 py-1.5 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 cursor-pointer">
                            🐷 Log ${formatCurrency(weekEarnings)} → Money
                        </button>
                    ` : `<span class="text-[11px] muted-text">📊 Weekly Capacity: ${fmtDecimalHours(scheduledWeeklyMins)} / ${weeklyTargetHours}h (${capacityPct}%)${weekBreakMins > 0 ? ` • ☕ ${fmtDurationHuman(weekBreakMins)} breaks` : ""}</span>`}
                </div>
            </section>

            <!-- 2. 4 KPI BENTO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-wk-tab-jump="projects" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 1;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Active Projects</span>
                    <p class="font-display text-2xl font-extrabold">${activeProjects.length}</p>
                    <p class="text-[11px] muted-text">${projects.length} cards • ${boardLists.length} stages</p>
                </button>

                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Week Net Hours</span>
                    <p class="font-display text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-300">${fmtDecimalHours(weekTotalMins)}</p>
                    <p class="text-[11px] muted-text">Today: ${fmtDurationHuman(todayMins)}${weekBreakMins > 0 ? ` • ☕ ${fmtDurationHuman(weekBreakMins)}` : ""}</p>
                </button>

                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${weekEarnings > 0 ? "Week Earnings" : "Billable Hours"}</span>
                    <p class="font-display text-2xl font-extrabold ${weekEarnings > 0 ? "text-emerald-600 dark:text-emerald-300" : ""} truncate">
                        ${weekEarnings > 0 ? formatCurrency(weekEarnings) : fmtDecimalHours(weekBillableMins)}
                    </p>
                    <p class="text-[11px] muted-text">${fmtDecimalHours(weekBillableMins)} billable (${weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0}%)</p>
                </button>

                <button type="button" data-wk-tab-jump="schedule" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Capacity &amp; Due</span>
                    <p class="font-display text-2xl font-extrabold text-indigo-600 dark:text-indigo-300">${capacityPct}%</p>
                    <p class="text-[11px] muted-text">${fmtDecimalHours(scheduledWeeklyMins)} / ${weeklyTargetHours}h • ${openDeadlines.length} due</p>
                </button>
            </section>

            <!-- 3. SUBTAB BAR -->
            <div class="subtab-bar">
                <button type="button" data-wk-tab="projects" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "projects" ? "active font-bold" : ""}">
                    <span>🗂️ Projects (${projects.length})</span>
                </button>
                <button type="button" data-wk-tab="timetracker" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "timetracker" ? "active font-bold" : ""}">
                    <span>⏱️ Time Tracker (${weekLogs.length})</span>
                </button>
                <button type="button" data-wk-tab="schedule" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "schedule" ? "active font-bold" : ""}">
                    <span>📅 Schedule &amp; Meetings (${workSchedule.length})</span>
                </button>
                <button type="button" data-wk-tab="deadlines" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "deadlines" ? "active font-bold" : ""}">
                    <span>✅ Deadlines (${openDeadlines.length})</span>
                </button>
                <button type="button" data-wk-tab="gear" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "gear" ? "active font-bold" : ""}">
                    <span>🎯 Goals &amp; Gear</span>
                </button>
            </div>

            <!-- 4. ACTIVE WORKSPACE -->
            <section id="work-workspace">
                ${activeWorkTab === "projects"
                    ? renderProjectsBoardTab(projects, timeLogs, workSchedule, boardLists, cardLabels)
                    : activeWorkTab === "timetracker"
                        ? renderTimeTrackerTab(timeLogs, weekDays, weekLogs)
                        : activeWorkTab === "schedule"
                            ? renderResourceScheduleTab(workSchedule, schedWeekDays, scheduleTypes, scheduleStatuses, weeklyTargetHours)
                            : activeWorkTab === "deadlines"
                                ? renderDeadlinesTab(deadlines)
                                : renderGoalsAndGearTab(workGoals, gearItems)
                }
            </section>
        </div>
    `;

    bindWorkEvents(container, navigate, {
        timeLogs,
        weekLogs,
        weekDays,
        schedWeekDays,
        weekEarnings,
        boardLists,
        cardLabels,
        projects,
        scheduleTypes,
        scheduleStatuses,
        weeklyTargetHours
    });

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-work-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// TAB 1: VISUAL BOARD VIEW (CUSTOM STAGES, CUSTOM LABELS, EDGE AUTO-SCROLL)
// ============================================================================

function renderProjectsBoardTab(projects, timeLogs, workSchedule, boardLists, cardLabels) {
    const q = projectSearchTerm.trim().toLowerCase();
    const filteredProjects = q
        ? projects.filter((p) => `${p.title || ""} ${p.client || ""} ${p.permitNumber || ""} ${p.location || ""} ${p.notes || ""}`.toLowerCase().includes(q))
        : projects;

    const hoursForProject = (proj) => {
        const key = String(proj.title || "").trim().toLowerCase();
        const trackedMins = timeLogs
            .filter((l) => (l.projectId && l.projectId === proj.id) || (key && `${l.title || ""} ${l.client || ""}`.toLowerCase().includes(key)))
            .reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
        const linkedSchedCount = workSchedule.filter((s) => (s.projectId && s.projectId === proj.id) || (key && String(s.projectName || "").trim().toLowerCase() === key)).length;
        return { trackedMins, linkedSchedCount };
    };

    return `
        <div class="space-y-4">
            <div class="surface-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-1.5">
                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-wk-proj-view="board" class="px-3 py-1 rounded-full text-[11px] font-bold ${projectViewMode === "board" ? "btn-primary" : "muted-text"}">📋 Board View</button>
                        <button type="button" data-wk-proj-view="list" class="px-3 py-1 rounded-full text-[11px] font-bold ${projectViewMode === "list" ? "btn-primary" : "muted-text"}">☰ List View</button>
                    </div>
                    <button type="button" data-wk-apply-tpl="architecture" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold" title="Load Architecture & Construction stages">📐 Arch &amp; Const.</button>
                    <button type="button" data-wk-apply-tpl="standard" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold" title="Load Standard workflow stages">🗂️ Standard</button>
                    <button type="button" id="wk-add-list-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">+ Add Stage</button>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    ${projectViewMode === "board" ? `
                        <div class="inline-flex items-center gap-1 p-1 rounded-full subtle-card" title="Scroll board left or right">
                            <button type="button" id="wk-board-scroll-left" class="icon-btn w-7 h-7 rounded-full text-xs font-extrabold" aria-label="Scroll board left">◀</button>
                            <span class="text-[10px] font-extrabold muted-text px-1 hidden sm:inline">Scroll</span>
                            <button type="button" id="wk-board-scroll-right" class="icon-btn w-7 h-7 rounded-full text-xs font-extrabold" aria-label="Scroll board right">▶</button>
                        </div>
                    ` : ""}
                    <input type="search" id="wk-proj-search" value="${escapeHtml(projectSearchTerm)}" class="app-input px-3 py-1.5 rounded-full text-xs w-36 sm:w-44" placeholder="Filter cards, permits...">
                    <button type="button" id="wk-add-project-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">+ New Card</button>
                </div>
            </div>

            ${projectViewMode === "board" ? `
                <p class="text-[11px] muted-text px-1">
                    💡 Drag any card near the left/right edges to glide across stages, scroll sideways with your mouse wheel, or tap <strong>◀ / ▶</strong> on a card to shift it instantly.
                </p>
                <div id="wk-board-scroll" class="wk-board-scroll custom-scroll">
                    ${boardLists.map((list, idx) => {
                        const listCards = filteredProjects
                            .filter((p) => resolveProjectListId(p, boardLists) === list.id)
                            .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

                        return `
                            <div class="wk-list-col subtle-card rounded-3xl p-3 space-y-2.5 border" data-board-drop-list="${escapeHtml(list.id)}" style="border-top: 4px solid ${escapeHtml(list.color)};">
                                <div class="flex items-center justify-between gap-1.5 pb-1.5 border-b app-border">
                                    <div class="flex items-center gap-1.5 min-w-0">
                                        <span>${escapeHtml(list.icon)}</span>
                                        <h3 class="font-display font-extrabold text-xs sm:text-sm truncate">${escapeHtml(list.label)}</h3>
                                        <span class="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full app-pill flex-shrink-0">${listCards.length}</span>
                                    </div>
                                    <div class="flex items-center gap-0.5 flex-shrink-0">
                                        ${idx > 0 ? `<button type="button" class="wk-list-move icon-btn w-5 h-5 rounded-full text-[9px]" data-list-idx="${idx}" data-dir="-1" title="Move stage left">◀</button>` : ""}
                                        ${idx < boardLists.length - 1 ? `<button type="button" class="wk-list-move icon-btn w-5 h-5 rounded-full text-[9px]" data-list-idx="${idx}" data-dir="1" title="Move stage right">▶</button>` : ""}
                                        <button type="button" class="wk-list-edit icon-btn w-5 h-5 rounded-full flex items-center justify-center" data-list-id="${escapeHtml(list.id)}" title="Edit / Delete stage">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    </div>
                                </div>

                                <div class="space-y-2 min-h-[56px]">
                                    ${listCards.map((card) => {
                                        const { trackedMins, linkedSchedCount } = hoursForProject(card);
                                        const labels = (Array.isArray(card.labels) ? card.labels : [])
                                            .map((lid) => cardLabels.find((tl) => tl.id === lid))
                                            .filter(Boolean);
                                        const checklist = Array.isArray(card.checklist) ? card.checklist : [];
                                        const checkDone = checklist.filter((c) => c.done).length;
                                        const daysLeft = getDaysFromToday(card.dueDate);
                                        const isLate = !card.completed && daysLeft !== null && daysLeft < 0;

                                        return `
                                            <article
                                                draggable="true"
                                                data-work-card="${escapeHtml(card.id)}"
                                                data-board-card-id="${escapeHtml(card.id)}"
                                                data-card-list-idx="${idx}"
                                                class="wk-project-card p-3 rounded-2xl bg-white/85 dark:bg-slate-900/75 border app-border space-y-2"
                                                style="${card.coverColor ? `border-top: 4px solid ${escapeHtml(card.coverColor)};` : ""}"
                                            >
                                                ${labels.length > 0 ? `
                                                    <div class="flex flex-wrap gap-1">
                                                        ${labels.map((lb) => `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full" style="background:${escapeHtml(lb.color)}24; color:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                                    </div>
                                                ` : ""}

                                                <p class="font-display font-bold text-xs sm:text-sm leading-snug break-words">${escapeHtml(card.title)}</p>

                                                <div class="flex flex-wrap items-center gap-1.5 text-[10.5px] muted-text">
                                                    ${card.permitNumber ? `<span class="font-mono font-bold px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10">#${escapeHtml(card.permitNumber)}</span>` : ""}
                                                    ${card.client ? `<span class="truncate max-w-[140px]">🏷️ ${escapeHtml(card.client)}</span>` : ""}
                                                </div>

                                                <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px] font-bold">
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        ${card.dueDate ? `<span class="px-2 py-0.5 rounded-full ${isLate ? "bg-rose-500/20 text-rose-500" : "subtle-card"}">📅 ${escapeHtml(formatDateShort(card.dueDate))}</span>` : ""}
                                                        ${checklist.length > 0 ? `<span class="px-2 py-0.5 rounded-full ${checkDone === checklist.length ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "subtle-card"}">☑️ ${checkDone}/${checklist.length}</span>` : ""}
                                                        ${trackedMins > 0 ? `<span class="font-mono text-teal-600 dark:text-teal-300">⏱️ ${fmtDecimalHours(trackedMins)}</span>` : ""}
                                                        ${linkedSchedCount > 0 ? `<span class="text-indigo-500" title="${linkedSchedCount} linked schedule block(s)">📅 ${linkedSchedCount}</span>` : ""}
                                                    </div>
                                                    <div class="flex items-center gap-1 ml-auto">
                                                        ${idx > 0 ? `<button type="button" class="wk-card-shift icon-btn w-6 h-6 rounded-full text-[10px] font-extrabold" data-card-id="${escapeHtml(card.id)}" data-target-list="${escapeHtml(boardLists[idx - 1].id)}" title="Move to ${escapeHtml(boardLists[idx - 1].label)}">◀</button>` : ""}
                                                        ${idx < boardLists.length - 1 ? `<button type="button" class="wk-card-shift icon-btn w-6 h-6 rounded-full text-[10px] font-extrabold" data-card-id="${escapeHtml(card.id)}" data-target-list="${escapeHtml(boardLists[idx + 1].id)}" title="Move to ${escapeHtml(boardLists[idx + 1].label)}">▶</button>` : ""}
                                                    </div>
                                                </div>
                                            </article>
                                        `;
                                    }).join("")}
                                </div>

                                <form class="wk-inline-card-form flex gap-1.5 pt-1" data-list-id="${escapeHtml(list.id)}">
                                    <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="+ Add a card...">
                                    <button type="submit" class="btn-secondary px-2.5 py-1.5 rounded-xl text-xs font-bold">+</button>
                                </form>
                            </div>
                        `;
                    }).join("")}

                    <button type="button" id="wk-board-add-list-col" class="wk-list-col subtle-card rounded-3xl p-4 border-2 border-dashed app-border text-center text-xs font-bold muted-text hover:text-current hover:border-teal-400 transition-all cursor-pointer">
                        + Add Another Stage
                    </button>
                </div>
            ` : `
                <div class="surface-card rounded-3xl p-4 space-y-2.5">
                    ${filteredProjects.length === 0 ? `<p class="text-xs muted-text text-center py-6">No project cards match your filter.</p>` : filteredProjects.map((p) => {
                        const listId = resolveProjectListId(p, boardLists);
                        const listMeta = boardLists.find((l) => l.id === listId) || boardLists[0];
                        return `
                            <div data-work-card="${escapeHtml(p.id)}" data-board-card-id="${escapeHtml(p.id)}" class="wk-project-card subtle-card px-4 py-3 flex flex-wrap items-center justify-between gap-3" style="border-left: 4px solid ${escapeHtml(listMeta?.color || "#6366f1")};">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(p.title)}</p>
                                    <p class="text-[11px] muted-text">${escapeHtml(listMeta?.icon || "")} ${escapeHtml(listMeta?.label || "")}${p.permitNumber ? ` • #${escapeHtml(p.permitNumber)}` : ""}${p.client ? ` • ${escapeHtml(p.client)}` : ""}${p.dueDate ? ` • Due ${escapeHtml(formatDateShort(p.dueDate))}` : ""}</p>
                                </div>
                                <span class="text-xs font-bold text-teal-600 dark:text-teal-300">Open Card →</span>
                            </div>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// TAB 2: SMART TIME TRACKER (LIVE STOPWATCH + BREAK TIME + EXACT LOG)
// ============================================================================

function renderTimeTrackerTab(allLogs, weekDays, weekLogs) {
    ensureDefaultManualTimes();
    const todayISO = getTodayISO();
    const yesterdayISO = getOffsetDateISO(1);
    const activeManualDate = ttManualDate || todayISO;
    const activeCatMeta = getTimeCatMeta(ttCategory);
    const calcManual = calcTimeRangeDuration(ttManualStartTime, ttManualEndTime);
    const netManualMins = calcManual.valid ? Math.max(0, calcManual.mins - (Number(ttManualBreakMins) || 0)) : 0;
    const isManualValid = calcManual.valid && netManualMins > 0;

    const weekStartISO = weekDays[0].iso;
    const weekEndISO = weekDays[6].iso;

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
            segments: Array.from(byCat.entries()).map(([cat, m]) => ({ cat, mins: m, meta: getTimeCatMeta(cat) }))
        };
    });

    const maxDayMins = Math.max(120, ...dayBuckets.map((b) => b.mins));
    const weekTotalMins = weekLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBreakMins = weekLogs.reduce((s, l) => s + (Number(l.breakMins) || 0), 0);
    const weekBillableMins = weekLogs.filter((l) => l.billable !== false).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBillablePct = weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0;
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
        if (q && !`${l.title || ""} ${l.client || ""} ${l.category || ""} ${l.notes || ""}`.toLowerCase().includes(q)) return false;
        return true;
    });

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

    const ringOffset = computeRingOffset(ttOnBreak ? ttBreakSec : ttElapsedSec).toFixed(2);

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-display font-bold text-lg">Weekly Timesheet</h2>
                        ${streakDays > 0 ? `<span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300">🔥 ${streakDays}d streak</span>` : ""}
                        <span class="text-[11px] font-bold muted-text">• ${fmtDecimalHours(weekTotalMins)} net (${weekBillablePct}% billable)${weekBreakMins > 0 ? ` • ☕ ${fmtDurationHuman(weekBreakMins)} breaks` : ""}</span>
                    </div>
                    <div class="flex items-center gap-1.5 p-1 rounded-full subtle-card">
                        <button type="button" id="wk-tt-week-prev" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold">◀</button>
                        <button type="button" id="wk-tt-week-today" class="px-3 py-1 rounded-full text-xs font-extrabold tabular-nums">${escapeHtml(formatWeekSpanLabel(weekDays))}</button>
                        <button type="button" id="wk-tt-week-next" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold">▶</button>
                    </div>
                </div>

                <div class="grid grid-cols-7 gap-1.5 sm:gap-2.5">
                    ${dayBuckets.map((day) => {
                        const isSelected = ttSelectedDayISO === day.iso;
                        const heightPct = day.mins > 0 ? Math.max(14, Math.min(100, Math.round((day.mins / maxDayMins) * 100))) : 0;
                        return `
                            <button
                                type="button"
                                data-wk-tt-day-col="${day.iso}"
                                class="tt-day-col rounded-2xl p-2 flex flex-col items-center justify-between gap-2 text-center border cursor-pointer ${isSelected
                                    ? "bg-teal-500/18 border-teal-400 ring-1 ring-teal-400/60"
                                    : day.isToday
                                        ? "subtle-card border-teal-400/45"
                                        : "subtle-card hover:border-white/40"}"
                            >
                                <div class="leading-tight">
                                    <span class="block text-[10px] font-extrabold uppercase muted-text">${day.shortLabel}</span>
                                    <span class="block text-xs font-extrabold mt-0.5 tabular-nums">${day.dayNum}</span>
                                </div>
                                <div class="w-full max-w-[26px] h-14 rounded-full bg-black/10 dark:bg-white/10 p-0.5 flex flex-col justify-end overflow-hidden">
                                    ${day.mins > 0 ? `
                                        <div class="w-full rounded-full overflow-hidden flex flex-col-reverse gap-[1px]" style="height:${heightPct}%;">
                                            ${day.segments.map((seg) => `<span class="block w-full" style="height:${Math.max(12, Math.round((seg.mins / day.mins) * 100))}%; background:${seg.meta.color};"></span>`).join("")}
                                        </div>
                                    ` : `<span class="block w-full h-1 rounded-full bg-current opacity-15"></span>`}
                                </div>
                                <span class="font-mono text-[10px] font-extrabold tabular-nums ${day.mins > 0 ? "" : "muted-text opacity-50"}">${day.mins > 0 ? fmtDecimalHours(day.mins) : "0.0h"}</span>
                            </button>
                        `;
                    }).join("")}
                </div>
            </section>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                    <div class="space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <label for="wk-tt-label" class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Project / Task Name</label>
                            <button type="button" id="wk-tt-billable-toggle" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold border cursor-pointer ${ttBillable ? "bg-emerald-500/18 border-emerald-400/45 text-emerald-600 dark:text-emerald-300" : "subtle-card muted-text"}">
                                ${ttBillable ? "● Billable" : "○ Non-Billable"}
                            </button>
                        </div>
                        <input id="wk-tt-label" value="${escapeHtml(ttLabelInput)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold" placeholder="e.g., Floor Plan Review, Client Call, Plan Check">

                        <div class="grid grid-cols-2 gap-2">
                            <input id="wk-tt-client" value="${escapeHtml(ttClientInput)}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client / Project (optional)">
                            <input type="number" step="1" min="0" id="wk-tt-rate" value="${escapeHtml(ttHourlyRateInput)}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Rate $/hr (optional)">
                        </div>

                        <div class="flex flex-wrap gap-1.5 pt-0.5">
                            ${TIME_CATEGORIES.map((c) => {
                                const m = getTimeCatMeta(c);
                                const active = ttCategory === c;
                                return `
                                    <button type="button" data-wk-tt-cat="${escapeHtml(c)}" class="tt-cat-chip px-2.5 py-1 rounded-full text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer" style="${active ? `background:${m.color}; border-color:rgba(255,255,255,0.65); color:#fff;` : `background:${m.bg}; border-color:${m.border};`}">
                                        <span>${m.emoji}</span><span>${escapeHtml(c)}</span>
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    </div>

                    <!-- Live Stopwatch with Coffee Break Mode -->
                    <div class="subtle-card rounded-2xl p-4 flex items-center gap-4">
                        <div class="relative w-24 h-24 flex items-center justify-center flex-shrink-0">
                            <svg viewBox="0 0 132 132" class="w-24 h-24 -rotate-90">
                                <circle cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="currentColor" class="opacity-10" stroke-width="7.5"/>
                                <circle id="wk-tt-ring-progress" cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="${ttOnBreak ? "#f59e0b" : activeCatMeta.color}" stroke-width="7.5" stroke-linecap="round" stroke-dasharray="${TT_RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${ringOffset}" style="transition: stroke-dashoffset 0.55s ease;"/>
                            </svg>
                            <div class="absolute inset-0 flex flex-col items-center justify-center">
                                <span class="text-base leading-none">${ttOnBreak ? "☕" : activeCatMeta.emoji}</span>
                                <span class="text-[9.5px] font-extrabold uppercase muted-text mt-1">${ttOnBreak ? "BREAK" : ttRunning ? "LIVE" : "TIMER"}</span>
                            </div>
                        </div>
                        <div class="flex-1 min-w-0 space-y-2">
                            <div class="flex flex-wrap items-baseline gap-2">
                                <p id="wk-tt-clock-display" class="font-mono text-2xl font-extrabold leading-none tabular-nums">${fmtHHMMSS(ttElapsedSec)}</p>
                                <span id="wk-tt-break-display" class="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300 ${ttOnBreak || ttBreakSec > 0 ? "" : "hidden"}">☕ Break ${fmtHHMMSS(ttBreakSec)}</span>
                            </div>
                            <p id="wk-tt-clock-sub" class="text-[11px] muted-text truncate">
                                ${ttRunning && ttOnBreak ? "☕ On Break — work timer paused" : ttRunning ? (ttLiveStartTime ? `Clocked in at ${formatTime12h(ttLiveStartTime)}` : "Live session") : (ttElapsedSec > 0 ? "Paused • Ready to save" : "Press Start to clock in")}
                            </p>
                            <div class="flex flex-wrap gap-1.5">
                                <button type="button" id="wk-tt-start-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">${ttRunning && !ttOnBreak ? "⏸ Pause" : (ttElapsedSec > 0 || ttOnBreak ? "▶ Resume" : "▶ Start")}</button>
                                <button type="button" id="wk-tt-break-btn" class="px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${ttOnBreak ? "bg-amber-500 text-white border-transparent" : "btn-secondary"} disabled:opacity-40" ${ttRunning || ttElapsedSec > 0 ? "" : "disabled"}>☕ ${ttOnBreak ? "End Break" : "Break"}</button>
                                <button type="button" id="wk-tt-stop-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold text-emerald-600 dark:text-emerald-300 disabled:opacity-40" ${ttElapsedSec > 0 ? "" : "disabled"}>✓ Save</button>
                                <button type="button" id="wk-tt-reset-btn" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" ${ttElapsedSec > 0 || ttBreakSec > 0 || ttRunning ? "" : "disabled"}>↺</button>
                            </div>
                        </div>
                    </div>

                    <!-- Manual Log Entry with Break Time Deduction -->
                    <form id="wk-tt-manual-form" class="subtle-card rounded-2xl p-4 space-y-3">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="font-display font-extrabold text-xs uppercase tracking-wider">Log Exact Time &amp; Break</h3>
                            <div class="flex gap-1">
                                <button type="button" data-wk-tt-qdate="${todayISO}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${activeManualDate === todayISO ? "btn-primary" : "btn-secondary"}">Today</button>
                                <button type="button" data-wk-tt-qdate="${yesterdayISO}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${activeManualDate === yesterdayISO ? "btn-primary" : "btn-secondary"}">Yest.</button>
                            </div>
                        </div>
                        <input type="date" id="wk-tt-m-date" name="date" value="${escapeHtml(activeManualDate)}" required class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        <div class="grid grid-cols-3 gap-2">
                            <div>
                                <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5">Start</label>
                                <input type="time" id="wk-tt-m-start" name="startTime" value="${escapeHtml(ttManualStartTime)}" required class="app-input w-full px-2 py-2 rounded-xl text-xs font-mono font-bold">
                            </div>
                            <div>
                                <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5">End</label>
                                <input type="time" id="wk-tt-m-end" name="endTime" value="${escapeHtml(ttManualEndTime)}" required class="app-input w-full px-2 py-2 rounded-xl text-xs font-mono font-bold">
                            </div>
                            <div>
                                <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5">☕ Break (m)</label>
                                <input type="number" id="wk-tt-m-break" name="breakMins" min="0" max="480" step="5" value="${escapeHtml(String(ttManualBreakMins || 0))}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs font-mono font-bold">
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                            <div class="flex flex-wrap gap-1">
                                <span class="text-[9.5px] font-bold uppercase muted-text self-center mr-0.5">Span:</span>
                                ${[30, 60, 120, 480].map((m) => `<button type="button" data-wk-tt-span="${m}" class="px-2 py-0.5 rounded-full text-[10px] font-bold btn-secondary">+${fmtDurationHuman(m)}</button>`).join("")}
                            </div>
                            <div class="flex flex-wrap gap-1">
                                <span class="text-[9.5px] font-bold uppercase muted-text self-center mr-0.5">☕:</span>
                                ${[0, 15, 30, 60].map((b) => `<button type="button" data-wk-tt-brk="${b}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${Number(ttManualBreakMins) === b ? "app-pill" : "btn-secondary"}">${b}m</button>`).join("")}
                            </div>
                        </div>
                        <div class="rounded-2xl px-3 py-2 bg-white/40 dark:bg-black/25 border app-border flex items-center justify-between">
                            <span class="text-[10.5px] font-extrabold uppercase muted-text">Net Duration</span>
                            <div id="wk-tt-calc-duration-badge" class="inline-flex items-center gap-1.5 ${isManualValid ? "" : "text-rose-500"}">
                                ${isManualValid ? `<span class="font-mono font-extrabold text-sm">${fmtDurationHuman(netManualMins)}</span><span class="text-[11px] opacity-75">(${fmtDecimalHours(netManualMins)})</span>${ttManualBreakMins > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">−${ttManualBreakMins}m brk</span>` : ""}` : `<span class="text-xs font-bold">Invalid range</span>`}
                            </div>
                        </div>
                        <div class="flex gap-2">
                            <input type="text" id="wk-tt-m-notes" name="notes" value="${escapeHtml(ttManualNotes)}" class="app-input flex-1 px-3 py-2 rounded-full text-xs" placeholder="Notes (optional)">
                            <button type="submit" id="wk-tt-manual-submit-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold" ${isManualValid ? "" : "disabled"}>+ Log</button>
                        </div>
                    </form>
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <div class="flex items-center gap-1 p-1 rounded-full subtle-card">
                                ${[
                                    { id: "week", label: "This Week" },
                                    { id: "today", label: "Today" },
                                    { id: "all", label: "All Logs" }
                                ].map((tab) => `<button type="button" data-wk-tt-range="${tab.id}" class="px-3 py-1 rounded-full text-[11px] font-bold ${(!ttSelectedDayISO && ttFilterRange === tab.id) ? "btn-primary" : "muted-text"}">${tab.label}</button>`).join("")}
                            </div>
                            ${ttSelectedDayISO ? `<button type="button" id="wk-tt-clear-day" class="px-2.5 py-1 rounded-full text-[11px] font-bold app-pill">${escapeHtml(formatDateShort(ttSelectedDayISO))} ✕</button>` : ""}
                        </div>
                        <div class="flex gap-2">
                            <select id="wk-tt-filter-cat" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                                <option value="all" ${ttFilterCat === "all" ? "selected" : ""}>All Phases</option>
                                ${TIME_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${ttFilterCat === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
                            </select>
                            <input type="search" id="wk-tt-search" value="${escapeHtml(ttHistorySearch)}" class="app-input px-3 py-1.5 rounded-full text-xs w-36" placeholder="Search...">
                        </div>
                    </div>

                    <div class="space-y-4 max-h-[540px] overflow-y-auto custom-scroll pr-1">
                        ${groupedByDate.length === 0 ? `
                            <div class="subtle-card p-10 text-center space-y-2">
                                <div class="flex justify-center">${renderKawaiiDeskBuddy(false, false)}</div>
                                <p class="font-display font-bold text-sm">No time entries for this view</p>
                                <p class="text-xs muted-text">Start the live stopwatch (with built-in break timer) or log an exact Start → End entry.</p>
                            </div>
                        ` : groupedByDate.map((grp) => `
                            <div class="space-y-2">
                                <div class="flex items-center justify-between px-1 pb-1 border-b app-border">
                                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(formatDateGroupHeading(grp.dateISO))}</span>
                                    <span class="font-mono text-xs font-extrabold">${fmtDecimalHours(grp.totalMins)}</span>
                                </div>
                                <div class="space-y-2">
                                    ${grp.items.map((l) => {
                                        const meta = getTimeCatMeta(l.category || "Work");
                                        const rate = Number(l.hourlyRate) || 0;
                                        const brk = Number(l.breakMins) || 0;
                                        const earn = (l.billable !== false && rate > 0) ? ((Number(l.durationMins) || 0) / 60) * rate : 0;
                                        return `
                                            <div data-work-card="${escapeHtml(l.id)}" class="subtle-card px-3.5 py-3 flex items-center justify-between gap-3" style="border-left: 3.5px solid ${meta.color};">
                                                <div class="min-w-0 flex-1 space-y-1">
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="background:${meta.bg}; color:${meta.color};">${meta.emoji} ${escapeHtml(l.category || "Work")}</span>
                                                        ${l.client ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">🏷️ ${escapeHtml(l.client)}</span>` : ""}
                                                        ${brk > 0 ? `<span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">☕ ${brk}m break</span>` : ""}
                                                        ${l.billable !== false ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">${earn > 0 ? formatCurrency(earn) : "$ Billable"}</span>` : ""}
                                                    </div>
                                                    <p class="text-[11px] muted-text font-mono">
                                                        ${l.startTime && l.endTime ? `${escapeHtml(formatTime12h(l.startTime))} – ${escapeHtml(formatTime12h(l.endTime))}` : escapeHtml(formatDateShort(l.dueDate || todayISO))}
                                                    </p>
                                                    ${l.notes ? `<p class="text-[11px] secondary-text truncate">${escapeHtml(l.notes)}</p>` : ""}
                                                </div>
                                                <div class="flex items-center gap-1 flex-shrink-0">
                                                    <div class="text-right mr-1">
                                                        <span class="block font-mono font-extrabold text-sm">${fmtDecimalHours(l.durationMins)}</span>
                                                        <span class="block text-[10px] muted-text">${fmtDurationHuman(l.durationMins)}</span>
                                                    </div>
                                                    <button type="button" class="wk-tt-resume icon-btn w-7 h-7 rounded-full flex items-center justify-center text-[10px]" data-ex-id="${escapeHtml(l.id)}" title="Continue in timer">▶</button>
                                                    <button type="button" class="wk-tt-edit icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(l.id)}" title="Edit">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                    ${canDeleteExtra(l) ? `<button type="button" class="wk-tt-del icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(l.id)}" title="Delete">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>` : ""}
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

// ============================================================================
// TAB 3: SCOPED INDEPENDENT SCHEDULE & MEETINGS (DRAG-AND-DROP + CUSTOM)
// ============================================================================

function renderResourceScheduleTab(scheduleItems, schedWeekDays, scheduleTypes, scheduleStatuses, weeklyTargetHours) {
    const todayISO = getTodayISO();

    const filteredAll = scheduleItems.filter((item) => {
        const ws = resolveWorkstreamMeta(item, scheduleTypes);
        const st = resolveStatusMeta(item, scheduleStatuses);
        if (schedStreamFilter !== "all" && ws.id !== schedStreamFilter) return false;
        if (schedStatusFilter !== "all" && st.id !== schedStatusFilter) return false;
        return true;
    });

    const dayMinutes = {};
    let totalWeeklyMins = 0;
    let billableWeeklyMins = 0;

    schedWeekDays.forEach((wd) => { dayMinutes[wd.iso] = 0; });

    const blocksForDay = (wd, sourceList) => sourceList
        .filter((b) => {
            if (b.dueDate) return String(b.dueDate).slice(0, 10) === wd.iso;
            return getShiftDays(b).includes(wd.fullDay);
        })
        .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));

    schedWeekDays.forEach((wd) => {
        const rawBlocks = blocksForDay(wd, scheduleItems);
        rawBlocks.forEach((b) => {
            const calc = calcTimeRangeDuration(b.startTime, b.endTime);
            if (!calc.valid) return;
            dayMinutes[wd.iso] += calc.mins;
            totalWeeklyMins += calc.mins;
            if (b.billable !== false) billableWeeklyMins += calc.mins;
        });
    });

    const targetMins = Math.max(60, weeklyTargetHours * 60);
    const capPct = Math.min(100, Math.round((totalWeeklyMins / targetMins) * 100));
    const billablePct = totalWeeklyMins > 0 ? Math.round((billableWeeklyMins / totalWeeklyMins) * 100) : 0;
    const dailyGoalMins = Math.round(targetMins / 5);

    const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
    const todayWd = schedWeekDays.find((d) => d.isToday);
    const todayBlocks = todayWd ? blocksForDay(todayWd, scheduleItems) : [];
    const onShiftNow = todayBlocks.some((s) => {
        const st = parseTimeToMins(s.startTime);
        const en = parseTimeToMins(s.endTime);
        return st !== null && en !== null && nowMins >= st && nowMins <= en;
    });

    const upcomingDated = filteredAll
        .filter((s) => Boolean(s.dueDate) && String(s.dueDate).slice(0, 10) >= todayISO)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || (a.startTime || "").localeCompare(b.startTime || ""));

    return `
        <div class="space-y-6">
            <!-- Resource Capacity Cockpit -->
            <section class="surface-card rounded-3xl p-5 space-y-4" style="background: linear-gradient(135deg, rgba(13,148,136,0.14), rgba(99,102,241,0.12), rgba(236,72,153,0.08));">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        ${renderKawaiiDeskBuddy(onShiftNow, false)}
                        <div>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <h2 class="font-display font-extrabold text-lg">Weekly Schedule &amp; Resource Grid</h2>
                                <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${onShiftNow ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "app-pill"}">
                                    ${onShiftNow ? "● Active Session Now" : todayBlocks.length > 0 ? `✨ ${todayBlocks.length} Block${todayBlocks.length === 1 ? "" : "s"} Today` : "☕ Open Schedule"}
                                </span>
                            </div>
                            <p class="text-xs muted-text mt-0.5">Every day card is <strong>independent</strong>—drag to reschedule, change status, or delete any single day without affecting other days.</p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <div class="flex items-center gap-1 p-1 rounded-full subtle-card">
                            <button type="button" id="wk-sched-week-prev" class="icon-btn w-7 h-7 rounded-full text-xs font-bold">◀</button>
                            <button type="button" id="wk-sched-week-today" class="px-3 py-1 rounded-full text-xs font-extrabold tabular-nums">${escapeHtml(formatWeekSpanLabel(schedWeekDays))}</button>
                            <button type="button" id="wk-sched-week-next" class="icon-btn w-7 h-7 rounded-full text-xs font-bold">▶</button>
                        </div>
                        <button type="button" id="wk-manage-types-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">⚙️ Types &amp; Statuses</button>
                        <button type="button" id="wk-tab-add-sched" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Schedule Block</button>
                    </div>
                </div>

                <!-- Weekly Utilization Bar -->
                <div class="subtle-card p-3.5 space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                        <div class="flex flex-wrap items-center gap-2">
                            <span>📊 Week Allocation: <span class="text-teal-600 dark:text-teal-300">${fmtDecimalHours(totalWeeklyMins)}</span> / ${weeklyTargetHours}h</span>
                            <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">${billablePct}% Billable</span>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-full app-pill">${capPct}% capacity</span>
                    </div>
                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full transition-all" style="width:${capPct}%; background: linear-gradient(90deg, #14b8a6, #6366f1, #ec4899);"></div>
                    </div>
                </div>

                <!-- Workstream & Status Filter Bar -->
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" data-sched-stream="all" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${schedStreamFilter === "all" ? "app-pill" : "btn-secondary"}">All Types</button>
                        ${scheduleTypes.slice(0, 7).map((st) => `
                            <button type="button" data-sched-stream="${escapeHtml(st.id)}" class="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${schedStreamFilter === st.id ? "btn-primary" : "btn-secondary"}">
                                ${escapeHtml(st.icon)} ${escapeHtml(st.label)}
                            </button>
                        `).join("")}
                    </div>
                    <select id="wk-sched-status-filter" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                        <option value="all" ${schedStatusFilter === "all" ? "selected" : ""}>All Statuses</option>
                        ${scheduleStatuses.map((sm) => `<option value="${escapeHtml(sm.id)}" ${schedStatusFilter === sm.id ? "selected" : ""}>${escapeHtml(sm.icon)} ${escapeHtml(sm.label)}</option>`).join("")}
                    </select>
                </div>

                <!-- 7-Day Drag-and-Drop Independent Schedule Grid -->
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5 items-stretch">
                    ${schedWeekDays.map((wd, colIdx) => {
                        const blocks = blocksForDay(wd, filteredAll);
                        const dMins = dayMinutes[wd.iso] || 0;
                        const dayFillPct = Math.min(100, Math.round((dMins / Math.max(60, dailyGoalMins)) * 100));
                        const prevIso = colIdx > 0 ? schedWeekDays[colIdx - 1].iso : "";
                        const nextIso = colIdx < 6 ? schedWeekDays[colIdx + 1].iso : "";

                        return `
                            <div
                                class="wk-sched-day-col subtle-card rounded-2xl p-3 space-y-2.5 min-h-[205px] h-full flex flex-col border ${wd.isToday ? "ring-2 ring-teal-400/70" : ""}"
                                data-sched-drop-iso="${wd.iso}"
                                data-sched-drop-day="${wd.fullDay}"
                            >
                                <div class="space-y-1.5 pb-1.5 border-b app-border">
                                    <div class="flex items-center justify-between gap-1">
                                        <span class="text-xs font-extrabold tracking-tight ${wd.isToday ? "text-teal-600 dark:text-teal-300" : "muted-text"}">${wd.shortLabel} ${wd.dayNum}${wd.isToday ? " ●" : ""}</span>
                                        <span class="text-[10px] font-mono font-extrabold px-2 py-0.2 rounded-full ${dMins > 0 ? "app-pill" : "muted-text opacity-50"}">${dMins > 0 ? fmtDecimalHours(dMins) : "Open"}</span>
                                    </div>
                                    <div class="w-full h-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full" style="width:${dayFillPct}%; background: ${dayFillPct >= 100 ? "#f59e0b" : "#14b8a6"};"></div>
                                    </div>
                                </div>

                                <div class="space-y-2 flex-1">
                                    ${blocks.length === 0 ? `
                                        <button type="button" data-wk-quick-day-iso="${wd.iso}" data-wk-quick-day-name="${wd.fullDay}" class="w-full py-5 rounded-xl border border-dashed app-border text-[11px] font-bold muted-text hover:text-current hover:border-teal-400 transition-all cursor-pointer">
                                            + Add ${wd.shortLabel}
                                        </button>
                                    ` : blocks.map((b) => {
                                        const ws = resolveWorkstreamMeta(b, scheduleTypes);
                                        const stMeta = resolveStatusMeta(b, scheduleStatuses);
                                        const dur = calcTimeRangeDuration(b.startTime, b.endTime);
                                        const isLegacyRepeat = !b.dueDate;
                                        return `
                                            <div
                                                draggable="true"
                                                data-work-card="${escapeHtml(b.id)}"
                                                data-sched-drag-id="${escapeHtml(b.id)}"
                                                class="wk-sched-block p-2.5 rounded-2xl bg-white/85 dark:bg-slate-900/75 border app-border text-xs space-y-1.5"
                                                style="border-top: 3.5px solid ${escapeHtml(ws.color)};"
                                            >
                                                <div class="flex items-center justify-between gap-1">
                                                    <span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full truncate" style="background:${escapeHtml(ws.color)}22; color:${escapeHtml(ws.color)};">${escapeHtml(ws.icon)} ${escapeHtml(ws.label)}</span>
                                                    ${dur.valid ? `<span class="text-[10px] font-mono font-extrabold muted-text flex-shrink-0">${fmtDurationHuman(dur.mins)}</span>` : ""}
                                                </div>

                                                <p class="font-display font-bold leading-snug break-words">${escapeHtml(b.title)}</p>
                                                ${(b.projectName || b.projectId) ? `
                                                    <button type="button" class="wk-open-linked-proj text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline truncate max-w-full block text-left cursor-pointer" data-proj-id="${escapeHtml(b.projectId || "")}" data-proj-name="${escapeHtml(b.projectName || "")}" title="Open linked project card">
                                                        📁 ${escapeHtml(b.projectName || "Linked Project")} ↗
                                                    </button>
                                                ` : ""}
                                                ${b.client ? `<p class="text-[10px] muted-text truncate">🏷️ ${escapeHtml(b.client)}</p>` : ""}
                                                ${b.startTime ? `<p class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}</p>` : ""}
                                                ${b.location ? `<div class="text-[10px]">${renderLocationLinkHtml(b.location)}</div>` : ""}

                                                <div class="flex items-center justify-between gap-1 pt-0.5">
                                                    <button type="button" class="wk-cycle-status text-[9.5px] font-extrabold px-2 py-0.5 rounded-full border cursor-pointer truncate max-w-[140px]" style="background:${escapeHtml(stMeta.color)}20; color:${escapeHtml(stMeta.color)}; border-color:${escapeHtml(stMeta.color)}55;" data-wk-id="${escapeHtml(b.id)}" title="Click to cycle status">${escapeHtml(stMeta.icon)} ${escapeHtml(stMeta.label)}</button>
                                                    <div class="flex items-center gap-0.5 flex-shrink-0">
                                                        ${isLegacyRepeat ? `<span class="text-[9px] muted-text" title="Legacy repeating block — drag to pin to a date">🔁</span>` : ""}
                                                        ${prevIso ? `<button type="button" class="wk-sched-nudge icon-btn w-5 h-5 rounded-full text-[9px]" data-wk-id="${escapeHtml(b.id)}" data-target-iso="${prevIso}" title="Move to ${schedWeekDays[colIdx - 1].shortLabel}">◀</button>` : ""}
                                                        ${nextIso ? `<button type="button" class="wk-sched-nudge icon-btn w-5 h-5 rounded-full text-[9px]" data-wk-id="${escapeHtml(b.id)}" data-target-iso="${nextIso}" title="Move to ${schedWeekDays[colIdx + 1].shortLabel}">▶</button>` : ""}
                                                    </div>
                                                </div>

                                                <div class="flex items-center justify-between gap-1 pt-1.5 border-t app-border">
                                                    <button type="button" class="wk-shift-launch-timer text-[10px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer" data-wk-id="${escapeHtml(b.id)}" title="Start stopwatch for this session">▶ Track</button>
                                                    <div class="flex items-center gap-0.5">
                                                        <button type="button" class="wk-dup-shift icon-btn w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Duplicate as independent block(s)">⧉</button>
                                                        <button type="button" class="wk-edit-sched icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Edit this day only">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                        <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Delete this day only">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    }).join("")}
                                </div>
                                ${blocks.length > 0 ? `
                                    <button type="button" data-wk-quick-day-iso="${wd.iso}" data-wk-quick-day-name="${wd.fullDay}" class="w-full py-1 rounded-xl text-[10.5px] font-bold muted-text hover:text-current hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer">
                                        + Add
                                    </button>
                                ` : ""}
                            </div>
                        `;
                    }).join("")}
                </div>
            </section>

            <!-- Upcoming Dated Sessions & Client Calls Feed -->
            <section class="surface-card rounded-3xl p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-base">🤝 Upcoming Dated Sessions, Site Visits &amp; Calls (${upcomingDated.length})</h2>
                        <p class="text-xs muted-text">Every entry is independent and linked live to your Projects, My Day &amp; Calendar.</p>
                    </div>
                    <button type="button" id="wk-add-meeting-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Single Dated Session</button>
                </div>

                ${upcomingDated.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No upcoming dated sessions yet. Use <strong>+ Schedule Block</strong> above to schedule for This Week, Next Week, This Month, or a single date!</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${upcomingDated.slice(0, 9).map((m) => {
                            const ws = resolveWorkstreamMeta(m, scheduleTypes);
                            const stMeta = resolveStatusMeta(m, scheduleStatuses);
                            const dLeft = getDaysFromToday(m.dueDate);
                            const chip = dLeft === 0 ? "🔥 Today" : dLeft === 1 ? "✨ Tomorrow" : `In ${dLeft}d`;
                            const chipCls = dLeft === 0 ? "bg-rose-500/20 text-rose-600 dark:text-rose-300" : dLeft === 1 ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "app-pill";
                            return `
                                <article class="subtle-card p-4 space-y-2" style="border-left: 4px solid ${escapeHtml(ws.color)};">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full" style="background:${escapeHtml(ws.color)}22; color:${escapeHtml(ws.color)};">${escapeHtml(ws.icon)} ${escapeHtml(ws.label)}</span>
                                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${chipCls}">${escapeHtml(chip)}</span>
                                        </div>
                                        <div class="flex items-center gap-0.5 flex-shrink-0">
                                            <button type="button" class="wk-edit-sched icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(m.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                            <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(m.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                        </div>
                                    </div>
                                    <p class="font-display font-bold text-sm break-words">${escapeHtml(m.title)}</p>
                                    ${(m.projectName || m.projectId) ? `
                                        <button type="button" class="wk-open-linked-proj text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer" data-proj-id="${escapeHtml(m.projectId || "")}" data-proj-name="${escapeHtml(m.projectName || "")}">📁 ${escapeHtml(m.projectName || "Linked Project")} ↗</button>
                                    ` : ""}
                                    <p class="text-xs font-mono muted-text">📅 ${escapeHtml(formatDateShort(m.dueDate))}${m.startTime ? ` • ${escapeHtml(formatTime12h(m.startTime))}${m.endTime ? `–${escapeHtml(formatTime12h(m.endTime))}` : ""}` : ""}</p>
                                    ${m.location ? `<div class="text-xs">${renderLocationLinkHtml(m.location)}</div>` : ""}
                                    <div class="flex items-center justify-between gap-2 pt-1.5 border-t app-border">
                                        <button type="button" class="wk-cycle-status text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border cursor-pointer" style="background:${escapeHtml(stMeta.color)}20; color:${escapeHtml(stMeta.color)}; border-color:${escapeHtml(stMeta.color)}55;" data-wk-id="${escapeHtml(m.id)}">${escapeHtml(stMeta.icon)} ${escapeHtml(stMeta.label)}</button>
                                        <button type="button" class="wk-shift-launch-timer text-[11px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer" data-wk-id="${escapeHtml(m.id)}">▶ Track</button>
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
// TAB 4 & 5: DEADLINES + GOALS & GEAR
// ============================================================================

function renderDeadlinesTab(deadlines) {
    const filtered = deadlines
        .filter((d) => showCompletedDeadlines || !d.completed)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="wk-show-completed" class="app-checkbox" ${showCompletedDeadlines ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
                <button type="button" id="wk-tab-add-deadline" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Work Deadline</button>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-8 text-center text-xs muted-text">No work deadlines here—everything stays synced with My Day, Calendar &amp; Alerts!</div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${filtered.map((item) => {
                        const daysLeft = getDaysFromToday(item.dueDate);
                        const isOverdue = !item.completed && daysLeft !== null && daysLeft < 0;
                        const person = getProfileById(item.profileId);
                        return `
                            <article data-work-card="${escapeHtml(item.id)}" class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-60" : ""} ${isOverdue ? "border-rose-500/70" : ""}">
                                <div>
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-300">💼 ${escapeHtml(item.client || item.subject || "Work")}</span>
                                        ${item.dueDate ? `<span class="text-[11px] font-extrabold ${isOverdue ? "text-rose-500" : "muted-text"}">${item.completed ? "Done ✓" : isOverdue ? `Late ${Math.abs(daysLeft)}d` : daysLeft === 0 ? "Due TODAY" : formatDateShort(item.dueDate)}</span>` : ""}
                                    </div>
                                    <div class="flex items-start gap-2.5 mt-2.5">
                                        <input type="checkbox" class="app-checkbox mt-0.5 wk-toggle-cb flex-shrink-0" data-wk-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>
                                        <div class="min-w-0 flex-1">
                                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                                            ${person ? `<div class="text-[11px] muted-text mt-0.5">${renderMiniPerson(person)}</div>` : ""}
                                            ${item.notes ? `<p class="text-xs secondary-text mt-1 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex justify-end gap-1 pt-2 border-t app-border">
                                    <button type="button" class="wk-edit-deadline icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(item.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    <button type="button" class="wk-del-sw icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(item.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

function renderGoalsAndGearTab(workGoals, gearItems) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-base">🎯 Career &amp; Skill Goals</h2>
                    <button type="button" id="wk-add-goal-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add Goal</button>
                </div>
                ${workGoals.length === 0 ? `<p class="text-xs muted-text">Track certifications, promotions, portfolio builds, or quarterly milestones.</p>` : `
                    <div class="space-y-2.5">
                        ${workGoals.map((g) => `
                            <div data-work-card="${escapeHtml(g.id)}" class="subtle-card p-3 space-y-2">
                                <div class="flex items-center justify-between gap-2">
                                    <p class="font-bold text-sm truncate">${escapeHtml(g.title)}</p>
                                    <div class="flex items-center gap-1.5">
                                        <span class="text-xs font-extrabold">${Number(g.progress) || 0}%</span>
                                        <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(g.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                    </div>
                                </div>
                                <input type="range" min="0" max="100" step="5" value="${Number(g.progress) || 0}" class="wk-goal-slider w-full accent-teal-500" data-wk-id="${escapeHtml(g.id)}">
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>

            <section class="surface-card rounded-3xl p-5 space-y-3">
                <h2 class="font-display font-bold text-base">💻 Desk Gear, Tools &amp; Software</h2>
                <form id="wk-gear-form" class="flex gap-2">
                    <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add tool or gear (e.g., Monitor Arm, CAD License)...">
                    <button type="submit" class="btn-primary px-4 rounded-full text-xs font-bold">Add</button>
                </form>
                ${gearItems.length === 0 ? `<p class="text-xs muted-text">Track office gear, software renewals, and work essentials.</p>` : `
                    <div class="space-y-2">
                        ${gearItems.map((g) => `
                            <div data-work-card="${escapeHtml(g.id)}" class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs ${g.completed ? "opacity-55" : ""}">
                                <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                    <input type="checkbox" class="app-checkbox wk-toggle-cb" data-wk-id="${escapeHtml(g.id)}" ${g.completed ? "checked" : ""}>
                                    <span class="font-semibold truncate ${g.completed ? "line-through" : ""}">${escapeHtml(g.title)}</span>
                                </label>
                                <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(g.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// MODALS (CUSTOM TYPES & STATUSES, SCOPED SCHEDULE, DUPLICATE, PROJECT CARD)
// ============================================================================

function openScheduleSettingsModal(scheduleTypes, scheduleStatuses, weeklyTargetHours, onSaved) {
    let customTypes = scheduleTypes.filter((t) => t.isCustom).map((t) => ({ id: t.id, label: t.label, icon: t.icon, color: t.color }));
    let customStatuses = scheduleStatuses.filter((s) => s.isCustom).map((s) => ({ id: s.id, label: s.label, icon: s.icon, color: s.color }));
    let pickedTypeColor = "#0ea5e9";
    let pickedStatusColor = "#ec4899";

    openModal("⚙️ Capacity Target, Custom Types & Statuses", `
        <div class="space-y-4">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Weekly Capacity Target (Hours)</label>
                <input type="number" id="wk-set-target-hrs" min="5" max="80" value="${weeklyTargetHours}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm font-bold">
            </div>

            <!-- Custom Workstreams / Types -->
            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">✨ Custom Workstreams / Types</p>
                <div id="wk-custom-types-list" class="space-y-1.5"></div>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="wk-new-type-icon" value="⭐" class="app-input col-span-2 px-2 py-1.5 rounded-xl text-center text-sm">
                    <input id="wk-new-type-label" class="app-input col-span-7 px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., 3D Rendering, Structural Review">
                    <button type="button" id="wk-add-custom-type-btn" class="btn-secondary col-span-3 rounded-xl text-xs font-bold">+ Add</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-type-color="${hex}" class="w-5 h-5 rounded-full border-2 ${pickedTypeColor === hex ? "border-white scale-110 ring-2 ring-teal-400" : "border-white/40"}" style="background:${hex};"></button>`).join("")}
                </div>
            </div>

            <!-- Custom Statuses -->
            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🚦 Custom Session Statuses</p>
                <div id="wk-custom-statuses-list" class="space-y-1.5"></div>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="wk-new-stat-icon" value="🔥" class="app-input col-span-2 px-2 py-1.5 rounded-xl text-center text-sm">
                    <input id="wk-new-stat-label" class="app-input col-span-7 px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., Ready for Submittal, On Hold">
                    <button type="button" id="wk-add-custom-stat-btn" class="btn-secondary col-span-3 rounded-xl text-xs font-bold">+ Add</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-stat-color="${hex}" class="w-5 h-5 rounded-full border-2 ${pickedStatusColor === hex ? "border-white scale-110 ring-2 ring-pink-400" : "border-white/40"}" style="background:${hex};"></button>`).join("")}
                </div>
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-set-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="wk-set-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Preferences</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            const renderLists = () => {
                const tEl = bodyEl.querySelector("#wk-custom-types-list");
                const sEl = bodyEl.querySelector("#wk-custom-statuses-list");
                if (tEl) {
                    tEl.innerHTML = customTypes.length === 0
                        ? `<p class="text-[11px] muted-text">10 built-in studio types active. Add any custom types here.</p>`
                        : customTypes.map((ct, i) => `
                            <div class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                                <span class="font-bold" style="color:${escapeHtml(ct.color)};">${escapeHtml(ct.icon)} ${escapeHtml(ct.label)}</span>
                                <button type="button" class="wk-rm-ctype text-rose-500 font-bold px-1" data-idx="${i}">✕</button>
                            </div>
                        `).join("");
                    tEl.querySelectorAll(".wk-rm-ctype").forEach((b) => b.addEventListener("click", () => { customTypes.splice(Number(b.dataset.idx), 1); renderLists(); }));
                }
                if (sEl) {
                    sEl.innerHTML = customStatuses.length === 0
                        ? `<p class="text-[11px] muted-text">9 built-in statuses active. Add any custom statuses here.</p>`
                        : customStatuses.map((cs, i) => `
                            <div class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                                <span class="font-bold" style="color:${escapeHtml(cs.color)};">${escapeHtml(cs.icon)} ${escapeHtml(cs.label)}</span>
                                <button type="button" class="wk-rm-cstat text-rose-500 font-bold px-1" data-idx="${i}">✕</button>
                            </div>
                        `).join("");
                    sEl.querySelectorAll(".wk-rm-cstat").forEach((b) => b.addEventListener("click", () => { customStatuses.splice(Number(b.dataset.idx), 1); renderLists(); }));
                }
            };
            renderLists();

            bodyEl.querySelectorAll("[data-type-color]").forEach((btn) => btn.addEventListener("click", () => {
                pickedTypeColor = btn.dataset.typeColor;
                bodyEl.querySelectorAll("[data-type-color]").forEach((b) => {
                    b.classList.toggle("ring-2", b.dataset.typeColor === pickedTypeColor);
                    b.classList.toggle("ring-teal-400", b.dataset.typeColor === pickedTypeColor);
                });
            }));
            bodyEl.querySelectorAll("[data-stat-color]").forEach((btn) => btn.addEventListener("click", () => {
                pickedStatusColor = btn.dataset.statColor;
                bodyEl.querySelectorAll("[data-stat-color]").forEach((b) => {
                    b.classList.toggle("ring-2", b.dataset.statColor === pickedStatusColor);
                    b.classList.toggle("ring-pink-400", b.dataset.statColor === pickedStatusColor);
                });
            }));

            bodyEl.querySelector("#wk-add-custom-type-btn")?.addEventListener("click", () => {
                const label = String(bodyEl.querySelector("#wk-new-type-label")?.value || "").trim();
                const icon = String(bodyEl.querySelector("#wk-new-type-icon")?.value || "⭐").trim();
                if (!label) { showToast("Enter a type name.", "warning"); return; }
                customTypes.push({ id: `ws_${Date.now().toString(36)}`, label, icon, color: pickedTypeColor });
                bodyEl.querySelector("#wk-new-type-label").value = "";
                renderLists();
            });

            bodyEl.querySelector("#wk-add-custom-stat-btn")?.addEventListener("click", () => {
                const label = String(bodyEl.querySelector("#wk-new-stat-label")?.value || "").trim();
                const icon = String(bodyEl.querySelector("#wk-new-stat-icon")?.value || "🔥").trim();
                if (!label) { showToast("Enter a status name.", "warning"); return; }
                customStatuses.push({ id: `st_${Date.now().toString(36)}`, label, icon, color: pickedStatusColor });
                bodyEl.querySelector("#wk-new-stat-label").value = "";
                renderLists();
            });

            bodyEl.querySelector("#wk-set-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-set-save")?.addEventListener("click", async () => {
                const targetHrs = Math.max(5, Number(bodyEl.querySelector("#wk-set-target-hrs")?.value) || 40);
                await saveUserPrefs({
                    workWeeklyTargetHours: targetHrs,
                    workScheduleTypes: customTypes,
                    workScheduleStatuses: customStatuses
                });
                closeModal();
                showToast("Schedule settings saved!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openDuplicateShiftModal(sourceShift, schedWeekDays) {
    if (!sourceShift) return;
    const sourceDate = String(sourceShift.dueDate || "").slice(0, 10);
    const pickedIsos = new Set(
        schedWeekDays
            .filter((wd) => wd.iso !== sourceDate && ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(wd.fullDay))
            .map((wd) => wd.iso)
    );

    openModal(`⧉ Duplicate "${sourceShift.title}"`, `
        <form id="wk-dup-shift-form" class="space-y-4">
            <p class="text-xs muted-text">Creates <strong>independent daily cards</strong> for each selected date in <strong>${escapeHtml(formatWeekSpanLabel(schedWeekDays))}</strong> (so you can edit or delete any day later without affecting the others).</p>
            <div class="flex flex-wrap gap-2">
                ${schedWeekDays.map((wd) => `
                    <button type="button" data-dup-iso="${wd.iso}" class="px-3 py-2 rounded-full text-xs font-bold transition-all ${pickedIsos.has(wd.iso) ? "btn-primary" : "btn-secondary"}">
                        ${wd.shortLabel} ${wd.dayNum}${wd.iso === sourceDate ? " (Orig)" : ""}
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-dup-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">⧉ Create Independent Copies</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-dup-iso]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const iso = btn.dataset.dupIso;
                    if (pickedIsos.has(iso)) pickedIsos.delete(iso);
                    else pickedIsos.add(iso);
                    btn.className = `px-3 py-2 rounded-full text-xs font-bold transition-all ${pickedIsos.has(iso) ? "btn-primary" : "btn-secondary"}`;
                });
            });
            bodyEl.querySelector("#wk-dup-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-dup-shift-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId || pickedIsos.size === 0) {
                    showToast("Pick at least one date.", "warning");
                    return;
                }
                const targetDates = Array.from(pickedIsos).sort();
                await Promise.all(targetDates.map((iso) => {
                    const dayName = getWeekdayNameFromISO(iso);
                    return addDoc(householdCol(state.householdId, "schoolWork"), {
                        kind: "schedule",
                        scheduleType: sourceShift.scheduleType || "work",
                        workstream: sourceShift.workstream || sourceShift.shiftMode || "office",
                        shiftMode: sourceShift.workstream || sourceShift.shiftMode || "office",
                        status: sourceShift.status || "scheduled",
                        billable: sourceShift.billable !== false,
                        projectId: sourceShift.projectId || "",
                        projectName: sourceShift.projectName || "",
                        client: sourceShift.client || "",
                        meetingScope: "work",
                        title: sourceShift.title || "Work Session",
                        dueDate: iso,
                        dayOfWeek: dayName,
                        daysOfWeek: [dayName],
                        startTime: sourceShift.startTime || "",
                        endTime: sourceShift.endTime || "",
                        location: sourceShift.location || "",
                        notes: sourceShift.notes || "",
                        profileId: sourceShift.profileId || state.activeProfileId || "all",
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }));
                closeModal();
                showToast(`Created ${targetDates.length} independent schedule block${targetDates.length === 1 ? "" : "s"}!`, "success");
            });
        }
    });
}

function openWorkScheduleModal({
    defaultScope = "this_week",
    existing = null,
    defaultIso = "",
    defaultDay = "Monday",
    projects = [],
    scheduleTypes = DEFAULT_WORKSTREAMS,
    scheduleStatuses = DEFAULT_SCHEDULE_STATUSES
} = {}) {
    const isEdit = Boolean(existing);
    const s = existing || {
        scheduleType: defaultScope === "single_day" ? "meeting" : "work",
        workstream: defaultScope === "single_day" ? "client" : "office",
        status: "scheduled",
        billable: true,
        projectId: "",
        projectName: "",
        client: "",
        title: "",
        startTime: "09:00",
        endTime: defaultScope === "single_day" ? "10:00" : "17:00",
        location: "",
        dueDate: defaultIso || getTodayISO(),
        notes: ""
    };

    const currentWs = resolveWorkstreamMeta(s, scheduleTypes).id;
    const currentStatus = resolveStatusMeta(s, scheduleStatuses).id;
    let scopeMode = isEdit ? "single_day" : defaultScope;
    const pickedDays = new Set(
        isEdit
            ? [s.dueDate ? getWeekdayNameFromISO(s.dueDate) : (s.dayOfWeek || defaultDay)]
            : (defaultScope === "single_day" ? [defaultDay] : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"])
    );

    const wkSpan = getWeekDaysForOffset(schedWeekOffset);
    const defaultCustomStart = wkSpan[0].iso;
    const defaultCustomEnd = wkSpan[6].iso;

    openModal(isEdit ? "Edit Schedule Block (This Day Only)" : "Schedule Independent Work Blocks", `
        <form id="wk-sched-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., ADU Plan Check Revisions, Site Measure, Client Kickoff">

            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Workstream / Type</label>
                    <select name="workstream" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${scheduleTypes.map((ws) => `<option value="${escapeHtml(ws.id)}" ${currentWs === ws.id ? "selected" : ""}>${escapeHtml(ws.icon)} ${escapeHtml(ws.label)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Status</label>
                    <select name="status" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${scheduleStatuses.map((sm) => `<option value="${escapeHtml(sm.id)}" ${currentStatus === sm.id ? "selected" : ""}>${escapeHtml(sm.icon)} ${escapeHtml(sm.label)}</option>`).join("")}
                    </select>
                </div>
            </div>

            <!-- Deep Linked Project (Auto-fills Client & Site Address) -->
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Linked Project (Auto-fills Client &amp; Address)</label>
                    <select name="projectId" id="wk-sched-proj-select" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="">No linked project</option>
                        ${projects.map((p) => `<option value="${escapeHtml(p.id)}" ${(s.projectId === p.id || (!s.projectId && s.projectName && s.projectName === p.title)) ? "selected" : ""}>📁 ${escapeHtml(p.title)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Client / Jurisdiction</label>
                    <input name="client" id="wk-sched-client-inp" value="${escapeHtml(s.client || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Client, City, or Team">
                </div>
            </div>

            <!-- Scoped Date / Week / Month Selector -->
            <div class="subtle-card p-3.5 space-y-2.5">
                ${!isEdit ? `
                    <div>
                        <label class="block text-[10.5px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Schedule Scope (Creates Independent Daily Cards)</label>
                        <div class="flex flex-wrap gap-1.5">
                            ${[
                                { id: "single_day",   label: "Single Date" },
                                { id: "this_week",    label: "This Week" },
                                { id: "next_week",    label: "Next Week" },
                                { id: "this_month",   label: "This Month" },
                                { id: "custom_range", label: "Date Range" }
                            ].map((opt) => `<button type="button" data-sched-scope="${opt.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${scopeMode === opt.id ? "btn-primary" : "btn-secondary"}">${opt.label}</button>`).join("")}
                        </div>
                    </div>
                ` : ""}

                <div id="wk-scope-single-wrap" class="${scopeMode === "single_day" ? "" : "hidden"}">
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Exact Date</label>
                    <input type="date" name="dueDate" id="wk-sched-single-date" value="${escapeHtml(s.dueDate || defaultIso || getTodayISO())}" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                </div>

                <div id="wk-scope-range-wrap" class="grid grid-cols-2 gap-2 ${scopeMode === "custom_range" ? "" : "hidden"}">
                    <div><label class="block text-[10.5px] muted-text mb-1">Range Start</label><input type="date" id="wk-sched-range-start" value="${escapeHtml(defaultCustomStart)}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                    <div><label class="block text-[10.5px] muted-text mb-1">Range End</label><input type="date" id="wk-sched-range-end" value="${escapeHtml(defaultCustomEnd)}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                </div>

                <div id="wk-scope-days-wrap" class="${scopeMode === "single_day" ? "hidden" : ""}">
                    <p class="text-[10.5px] font-semibold muted-text mb-1.5">Include Days</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${WEEKDAYS.map((d) => `<button type="button" data-wk-day="${d}" class="px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}">${WEEKDAY_SHORT[d]}</button>`).join("")}
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-2 pt-1">
                    <div><label class="block text-[10.5px] font-semibold muted-text mb-1">Start Time</label><input type="time" name="startTime" value="${escapeHtml(s.startTime || "")}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                    <div><label class="block text-[10.5px] font-semibold muted-text mb-1">End Time</label><input type="time" name="endTime" value="${escapeHtml(s.endTime || "")}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                </div>

                ${!isEdit ? `<p id="wk-sched-scope-preview" class="text-[11px] font-bold text-teal-600 dark:text-teal-300 pt-0.5"></p>` : ""}
            </div>

            <div class="grid grid-cols-12 gap-2.5 items-center">
                <input name="location" id="wk-sched-loc-inp" value="${escapeHtml(s.location || "")}" class="app-input col-span-8 px-3 py-2 rounded-2xl text-xs" placeholder="Site Address, Office, or Zoom / Meet URL">
                <label class="col-span-4 flex items-center gap-2 text-xs font-bold cursor-pointer justify-end">
                    <input type="checkbox" name="billable" class="app-checkbox" ${s.billable !== false ? "checked" : ""}>
                    <span>Billable ($)</span>
                </label>
            </div>

            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Agenda, deliverables, or site notes...">${escapeHtml(s.notes || "")}</textarea>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save This Day" : "Create Independent Block(s)"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            // Auto-fill client & address when picking a linked project
            bodyEl.querySelector("#wk-sched-proj-select")?.addEventListener("change", (e) => {
                const proj = projects.find((p) => p.id === e.target.value);
                if (!proj) return;
                const clientInp = bodyEl.querySelector("#wk-sched-client-inp");
                const locInp = bodyEl.querySelector("#wk-sched-loc-inp");
                if (clientInp && !clientInp.value.trim() && proj.client) clientInp.value = proj.client;
                if (locInp && !locInp.value.trim() && proj.location) locInp.value = proj.location;
            });

            const syncPreview = () => {
                const prevEl = bodyEl.querySelector("#wk-sched-scope-preview");
                if (!prevEl) return;
                const dates = computeScopedDates(scopeMode, pickedDays, {
                    singleDate: bodyEl.querySelector("#wk-sched-single-date")?.value || getTodayISO(),
                    customStart: bodyEl.querySelector("#wk-sched-range-start")?.value || "",
                    customEnd: bodyEl.querySelector("#wk-sched-range-end")?.value || "",
                    currentWeekOffset: schedWeekOffset
                });
                prevEl.textContent = dates.length === 0
                    ? "Pick at least one matching day inside the range."
                    : dates.length === 1
                        ? `✨ Creates 1 independent block on ${formatDateShort(dates[0])}`
                        : `✨ Creates ${dates.length} independent daily cards (${formatDateShort(dates[0])} → ${formatDateShort(dates[dates.length - 1])})`;
            };
            syncPreview();

            bodyEl.querySelectorAll("[data-sched-scope]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    scopeMode = btn.dataset.schedScope || "this_week";
                    bodyEl.querySelectorAll("[data-sched-scope]").forEach((b) => {
                        b.className = `px-2.5 py-1 rounded-full text-[11px] font-bold ${b.dataset.schedScope === scopeMode ? "btn-primary" : "btn-secondary"}`;
                    });
                    bodyEl.querySelector("#wk-scope-single-wrap")?.classList.toggle("hidden", scopeMode !== "single_day");
                    bodyEl.querySelector("#wk-scope-range-wrap")?.classList.toggle("hidden", scopeMode !== "custom_range");
                    bodyEl.querySelector("#wk-scope-days-wrap")?.classList.toggle("hidden", scopeMode === "single_day");
                    syncPreview();
                });
            });

            bodyEl.querySelectorAll("[data-wk-day]").forEach((btn) => btn.addEventListener("click", () => {
                const d = btn.dataset.wkDay;
                if (pickedDays.has(d)) pickedDays.delete(d);
                else pickedDays.add(d);
                btn.className = `px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}`;
                syncPreview();
            }));

            ["#wk-sched-single-date", "#wk-sched-range-start", "#wk-sched-range-end"].forEach((sel) => {
                bodyEl.querySelector(sel)?.addEventListener("change", syncPreview);
            });

            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const workstream = String(fd.get("workstream") || "office");
                const projectId = String(fd.get("projectId") || "").trim();
                const linkedProj = projects.find((p) => p.id === projectId);
                const scheduleType = (workstream === "client" || workstream === "remote" || scopeMode === "single_day") ? "meeting" : "work";

                const basePayload = {
                    kind: "schedule",
                    scheduleType,
                    workstream,
                    shiftMode: workstream,
                    status: fd.get("status") || "scheduled",
                    billable: fd.get("billable") === "on",
                    projectId,
                    projectName: linkedProj ? linkedProj.title : "",
                    client: (fd.get("client") || "").trim(),
                    meetingScope: "work",
                    title: fd.get("title").trim(),
                    startTime: fd.get("startTime") || "",
                    endTime: fd.get("endTime") || "",
                    location: (fd.get("location") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    profileId: state.activeProfileId || "all",
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    const nextIso = String(fd.get("dueDate") || s.dueDate || getTodayISO()).trim();
                    const dayName = getWeekdayNameFromISO(nextIso);
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", s.id), {
                        ...basePayload,
                        dueDate: nextIso,
                        dayOfWeek: dayName,
                        daysOfWeek: [dayName]
                    });
                    closeModal();
                    showToast("Updated this day's block!", "success");
                    return;
                }

                const targetDates = computeScopedDates(scopeMode, pickedDays, {
                    singleDate: String(fd.get("dueDate") || getTodayISO()),
                    customStart: bodyEl.querySelector("#wk-sched-range-start")?.value || "",
                    customEnd: bodyEl.querySelector("#wk-sched-range-end")?.value || "",
                    currentWeekOffset: schedWeekOffset
                });

                if (targetDates.length === 0) {
                    showToast("No matching dates in the selected range.", "warning");
                    return;
                }

                await Promise.all(targetDates.map((iso) => {
                    const dayName = getWeekdayNameFromISO(iso);
                    return addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...basePayload,
                        dueDate: iso,
                        dayOfWeek: dayName,
                        daysOfWeek: [dayName],
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }));
                closeModal();
                showToast(`Created ${targetDates.length} independent block${targetDates.length === 1 ? "" : "s"} & synced!`, "success");
            });
        }
    });
}

function openProjectCardModal(existing = null, boardLists = [], cardLabels = [], defaultListId = "", onMetaChanged = null) {
    const isEdit = Boolean(existing);
    let workingLists = boardLists.length > 0 ? boardLists.map((l) => ({ ...l })) : getBoardLists();
    let workingAllLabels = cardLabels.length > 0 ? cardLabels.map((l) => ({ ...l })) : getAllCardLabels();

    const card = existing || {
        title: "",
        stage: defaultListId || workingLists[0]?.id || "intake",
        client: "",
        permitNumber: "",
        location: "",
        dueDate: "",
        link: "",
        coverColor: "",
        labels: [],
        checklist: [],
        notes: ""
    };

    const currentStage = resolveProjectListId(card, workingLists);
    let workingLabels = new Set(Array.isArray(card.labels) ? card.labels : []);
    let workingCover = String(card.coverColor || "");
    let newStageColor = "#6366f1";
    let newLabelColor = "#14b8a6";
    let workingChecklist = Array.isArray(card.checklist)
        ? card.checklist.map((c) => ({ title: String(c.title || ""), done: Boolean(c.done) }))
        : [];

    openModal(isEdit ? "📋 Project Card Details" : "📋 New Project Card", `
        <form id="wk-project-card-form" class="space-y-4">
            <input name="title" required value="${escapeHtml(card.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="Project Name (e.g., 1234 Oak Ave ADU Permit)">

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                    <div class="flex items-center justify-between mb-1">
                        <label class="text-[11px] font-semibold muted-text">List / Stage</label>
                        <button type="button" id="wk-card-toggle-new-stage" class="text-[10px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">+ Custom</button>
                    </div>
                    <select name="stage" id="wk-card-stage-select" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        ${workingLists.map((l) => `<option value="${escapeHtml(l.id)}" ${currentStage === l.id ? "selected" : ""}>${escapeHtml(l.icon)} ${escapeHtml(l.label)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Client / Contact</label>
                    <input name="client" value="${escapeHtml(card.client || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Client or Company">
                </div>
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Permit / Job #</label>
                    <input name="permitNumber" value="${escapeHtml(card.permitNumber || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono" placeholder="e.g., BLD-2026-410">
                </div>
            </div>

            <!-- Inline Custom Stage Creator -->
            <div id="wk-card-new-stage-box" class="hidden subtle-card p-3 space-y-2 border border-teal-400/40">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">+ Create New Board Stage</p>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="wk-inline-stage-icon" value="✨" class="app-input col-span-2 px-2 py-1.5 rounded-xl text-center text-sm">
                    <input id="wk-inline-stage-name" class="app-input col-span-7 px-3 py-1.5 rounded-xl text-xs" placeholder="Stage Name (e.g., Structural Review)">
                    <button type="button" id="wk-inline-stage-add" class="btn-primary col-span-3 rounded-xl text-xs font-bold">Add</button>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Site Address / Jurisdiction</label>
                    <input name="location" value="${escapeHtml(card.location || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Street address or City">
                    ${card.location ? `<div class="text-[11px] mt-1">${renderLocationLinkHtml(card.location)}</div>` : ""}
                </div>
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Target Due Date (Syncs w/ Calendar)</label>
                    <input type="date" name="dueDate" value="${escapeHtml(card.dueDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>

            <div>
                <label class="block text-[11px] font-semibold muted-text mb-1">External Link (Drive / City Portal / Drawings)</label>
                <div class="flex gap-2">
                    <input type="url" name="link" value="${escapeHtml(card.link || "")}" class="app-input flex-1 px-3 py-2 rounded-2xl text-xs" placeholder="https://...">
                    ${card.link ? `<a href="${escapeHtml(safeHref(card.link))}" target="_blank" rel="noopener noreferrer" class="btn-secondary px-3 py-2 rounded-2xl text-xs font-bold flex-shrink-0">Open ↗</a>` : ""}
                </div>
            </div>

            <!-- Built-in + Custom Labels & Cover Color -->
            <div class="subtle-card p-3 space-y-2.5">
                <div>
                    <div class="flex items-center justify-between mb-1.5">
                        <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Labels</p>
                        <button type="button" id="wk-card-toggle-new-label" class="text-[10px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">+ Custom Label</button>
                    </div>
                    <div id="wk-card-labels-wrap" class="flex flex-wrap gap-1.5"></div>
                </div>

                <div id="wk-card-new-label-box" class="hidden pt-2 border-t app-border space-y-2">
                    <div class="flex gap-1.5">
                        <input id="wk-inline-label-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Custom label name (e.g., ADU, Coastal, VIP)...">
                        <button type="button" id="wk-inline-label-add" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">+ Add</button>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${COLOR_SWATCHES.slice(0, 8).map((hex) => `<button type="button" data-new-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${newLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                    </div>
                </div>

                <div class="flex items-center gap-2 pt-1">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Cover:</span>
                    <button type="button" data-card-cover="" class="px-2 py-0.5 rounded-full text-[10px] font-bold btn-secondary ${!workingCover ? "ring-2 ring-teal-400" : ""}">None</button>
                    ${COLOR_SWATCHES.slice(0, 7).map((hex) => `
                        <button type="button" data-card-cover="${hex}" class="w-5 h-5 rounded-full border-2 ${workingCover === hex ? "border-white scale-110 ring-2 ring-teal-400" : "border-white/40"}" style="background:${hex};"></button>
                    `).join("")}
                </div>
            </div>

            <div class="subtle-card p-3.5 space-y-2.5">
                <div class="flex items-center justify-between">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">☑️ Checklist</span>
                    <span id="wk-cl-progress-text" class="text-[11px] font-extrabold"></span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div id="wk-cl-progress-bar" class="h-full rounded-full bg-emerald-500 transition-all" style="width:0%"></div>
                </div>
                <div id="wk-cl-rows" class="space-y-1.5"></div>
                <div class="flex gap-1.5">
                    <input type="text" id="wk-cl-new-input" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add checklist item (e.g., Site Plan, Title 24, Egress)...">
                    <button type="button" id="wk-cl-add-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">+ Add</button>
                </div>
            </div>

            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Plan check comments, scope, or notes...">${escapeHtml(card.notes || "")}</textarea>

            <div class="flex gap-2 pt-1">
                ${isEdit ? `<button type="button" id="wk-card-delete-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Delete</button>` : ""}
                <button type="button" id="wk-card-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Card" : "Create Card"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const renderLabels = () => {
                const wrap = bodyEl.querySelector("#wk-card-labels-wrap");
                if (!wrap) return;
                wrap.innerHTML = workingAllLabels.map((lb) => `
                    <button type="button" data-card-label="${escapeHtml(lb.id)}" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer" style="${workingLabels.has(lb.id) ? `background:${escapeHtml(lb.color)}; color:#fff; border-color:transparent;` : `background:${escapeHtml(lb.color)}22; color:${escapeHtml(lb.color)}; border-color:${escapeHtml(lb.color)}44;`}">
                        ${escapeHtml(lb.label)}
                    </button>
                `).join("");
                wrap.querySelectorAll("[data-card-label]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        const id = btn.dataset.cardLabel;
                        if (workingLabels.has(id)) workingLabels.delete(id);
                        else workingLabels.add(id);
                        renderLabels();
                    });
                });
            };
            renderLabels();

            // Inline Custom Stage
            bodyEl.querySelector("#wk-card-toggle-new-stage")?.addEventListener("click", () => {
                bodyEl.querySelector("#wk-card-new-stage-box")?.classList.toggle("hidden");
            });
            bodyEl.querySelector("#wk-inline-stage-add")?.addEventListener("click", async () => {
                const name = String(bodyEl.querySelector("#wk-inline-stage-name")?.value || "").trim();
                const icon = String(bodyEl.querySelector("#wk-inline-stage-icon")?.value || "✨").trim();
                if (!name) { showToast("Enter a stage name.", "warning"); return; }
                const newStage = { id: `custom_${Date.now().toString(36)}`, label: name, icon, color: newStageColor };
                workingLists.push(newStage);
                await saveUserPrefs({ workBoardLists: workingLists });
                const sel = bodyEl.querySelector("#wk-card-stage-select");
                if (sel) {
                    const opt = document.createElement("option");
                    opt.value = newStage.id;
                    opt.textContent = `${newStage.icon} ${newStage.label}`;
                    sel.appendChild(opt);
                    sel.value = newStage.id;
                }
                bodyEl.querySelector("#wk-inline-stage-name").value = "";
                bodyEl.querySelector("#wk-card-new-stage-box")?.classList.add("hidden");
                showToast(`Added stage "${name}"!`, "success");
            });

            // Inline Custom Label
            bodyEl.querySelector("#wk-card-toggle-new-label")?.addEventListener("click", () => {
                bodyEl.querySelector("#wk-card-new-label-box")?.classList.toggle("hidden");
            });
            bodyEl.querySelectorAll("[data-new-lbl-color]").forEach((btn) => btn.addEventListener("click", () => {
                newLabelColor = btn.dataset.newLblColor;
                bodyEl.querySelectorAll("[data-new-lbl-color]").forEach((b) => {
                    b.classList.toggle("ring-2", b.dataset.newLblColor === newLabelColor);
                    b.classList.toggle("ring-teal-400", b.dataset.newLblColor === newLabelColor);
                });
            }));
            bodyEl.querySelector("#wk-inline-label-add")?.addEventListener("click", async () => {
                const name = String(bodyEl.querySelector("#wk-inline-label-name")?.value || "").trim();
                if (!name) { showToast("Enter a label name.", "warning"); return; }
                const newLbl = { id: `lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor, isCustom: true };
                workingAllLabels.push(newLbl);
                workingLabels.add(newLbl.id);
                const customOnly = workingAllLabels.filter((x) => x.isCustom).map((x) => ({ id: x.id, label: x.label, color: x.color }));
                await saveUserPrefs({ workBoardLabels: customOnly });
                bodyEl.querySelector("#wk-inline-label-name").value = "";
                bodyEl.querySelector("#wk-card-new-label-box")?.classList.add("hidden");
                renderLabels();
                showToast(`Created label "${name}"!`, "success");
            });

            const renderChecklist = () => {
                const rowsEl = bodyEl.querySelector("#wk-cl-rows");
                const txtEl = bodyEl.querySelector("#wk-cl-progress-text");
                const barEl = bodyEl.querySelector("#wk-cl-progress-bar");
                const done = workingChecklist.filter((c) => c.done).length;
                const pct = workingChecklist.length > 0 ? Math.round((done / workingChecklist.length) * 100) : 0;
                if (txtEl) txtEl.textContent = workingChecklist.length > 0 ? `${done}/${workingChecklist.length} (${pct}%)` : "0 items";
                if (barEl) barEl.style.width = `${pct}%`;
                if (!rowsEl) return;

                rowsEl.innerHTML = workingChecklist.map((item, idx) => `
                    <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                        <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                            <input type="checkbox" class="app-checkbox wk-cl-cb !w-3.5 !h-3.5" data-idx="${idx}" ${item.done ? "checked" : ""}>
                            <span class="truncate ${item.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(item.title)}</span>
                        </label>
                        <button type="button" class="wk-cl-rm text-xs muted-text hover:text-rose-500 px-1" data-idx="${idx}">✕</button>
                    </div>
                `).join("");

                rowsEl.querySelectorAll(".wk-cl-cb").forEach((cb) => cb.addEventListener("change", () => { workingChecklist[Number(cb.dataset.idx)].done = cb.checked; renderChecklist(); }));
                rowsEl.querySelectorAll(".wk-cl-rm").forEach((btn) => btn.addEventListener("click", () => { workingChecklist.splice(Number(btn.dataset.idx), 1); renderChecklist(); }));
            };
            renderChecklist();

            const addChecklistItem = () => {
                const inp = bodyEl.querySelector("#wk-cl-new-input");
                const val = String(inp?.value || "").trim();
                if (!val) return;
                workingChecklist.push({ title: val, done: false });
                inp.value = "";
                renderChecklist();
            };
            bodyEl.querySelector("#wk-cl-add-btn")?.addEventListener("click", addChecklistItem);
            bodyEl.querySelector("#wk-cl-new-input")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addChecklistItem(); } });

            bodyEl.querySelectorAll("[data-card-cover]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    workingCover = btn.dataset.cardCover || "";
                    bodyEl.querySelectorAll("[data-card-cover]").forEach((b) => {
                        b.classList.toggle("ring-2", (b.dataset.cardCover || "") === workingCover);
                        b.classList.toggle("ring-teal-400", (b.dataset.cardCover || "") === workingCover);
                    });
                });
            });

            bodyEl.querySelector("#wk-card-delete-btn")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({ title: "Delete project card?", itemName: card.title || "Project" });
                if (!ok || !state.householdId) return;
                await deleteDoc(householdDocRef(state.householdId, "schoolWork", card.id));
                closeModal();
                showToast("Project card deleted.", "info");
            });

            bodyEl.querySelector("#wk-card-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-project-card-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const stage = fd.get("stage") || workingLists[0]?.id || "intake";
                const isLast = stage === workingLists[workingLists.length - 1]?.id;
                const checkPct = workingChecklist.length > 0 ? Math.round((workingChecklist.filter((c) => c.done).length / workingChecklist.length) * 100) : (isLast ? 100 : 25);

                const payload = {
                    kind: "work_project",
                    title: fd.get("title").trim(),
                    stage,
                    completed: isLast,
                    progress: checkPct,
                    client: (fd.get("client") || "").trim(),
                    permitNumber: (fd.get("permitNumber") || "").trim(),
                    location: (fd.get("location") || "").trim(),
                    dueDate: fd.get("dueDate") || "",
                    link: (fd.get("link") || "").trim(),
                    coverColor: workingCover,
                    labels: Array.from(workingLabels),
                    checklist: workingChecklist,
                    notes: (fd.get("notes") || "").trim(),
                    profileId: state.activeProfileId || "all",
                    updatedAt: serverTimestamp()
                };

                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", card.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast(isEdit ? "Project card saved!" : "Project card added!", "success");
                if (typeof onMetaChanged === "function") onMetaChanged();
            });
        }
    });
}

function openBoardListModal(existingList = null, boardLists = [], onSaved = null) {
    const isEdit = Boolean(existingList);
    const l = existingList || { id: "", label: "", icon: "📌", color: "#6366f1" };
    let pickedColor = l.color || "#6366f1";

    openModal(isEdit ? "Edit Board Stage" : "Add Custom Board Stage", `
        <form id="wk-list-form" class="space-y-3.5">
            <div class="grid grid-cols-4 gap-2">
                <input name="icon" value="${escapeHtml(l.icon || "📌")}" class="app-input px-3 py-2 rounded-2xl text-center text-base" placeholder="📌">
                <input name="label" required value="${escapeHtml(l.label || "")}" class="app-input col-span-3 px-3.5 py-2 rounded-2xl text-sm font-semibold" placeholder="Stage Name (e.g., Structural Review)">
            </div>
            <div>
                <p class="text-[11px] font-semibold muted-text mb-1.5">Accent Color</p>
                <div class="flex flex-wrap gap-2">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-list-color="${hex}" class="w-7 h-7 rounded-full border-2 ${pickedColor === hex ? "border-white scale-110 ring-2 ring-teal-400" : "border-white/40"}" style="background:${hex};"></button>`).join("")}
                </div>
            </div>
            <div class="flex gap-2 pt-1">
                ${isEdit && boardLists.length > 1 ? `<button type="button" id="wk-list-del-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Delete</button>` : ""}
                <button type="button" id="wk-list-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Stage" : "Add Stage"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-list-color]").forEach((btn) => btn.addEventListener("click", () => {
                pickedColor = btn.dataset.listColor;
                bodyEl.querySelectorAll("[data-list-color]").forEach((b) => {
                    b.classList.toggle("ring-2", b.dataset.listColor === pickedColor);
                    b.classList.toggle("ring-teal-400", b.dataset.listColor === pickedColor);
                });
            }));
            bodyEl.querySelector("#wk-list-del-btn")?.addEventListener("click", async () => {
                await saveUserPrefs({ workBoardLists: boardLists.filter((x) => x.id !== l.id) });
                closeModal();
                showToast(`Removed stage "${l.label}".`, "info");
                if (typeof onSaved === "function") onSaved();
            });
            bodyEl.querySelector("#wk-list-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-list-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const label = fd.get("label").trim();
                const icon = (fd.get("icon") || "📌").trim();
                const nextLists = isEdit
                    ? boardLists.map((x) => x.id === l.id ? { ...x, label, icon, color: pickedColor } : x)
                    : [...boardLists, { id: `custom_${Date.now().toString(36)}`, label, icon, color: pickedColor }];
                await saveUserPrefs({ workBoardLists: nextLists });
                closeModal();
                showToast(isEdit ? "Stage updated!" : `Added stage "${label}"!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openWorkDeadlineModal(existing = null) {
    const isEdit = Boolean(existing);
    const d = existing || { title: "", client: "", dueDate: getTodayISO(), profileId: state.activeProfileId || "all", notes: "" };
    openModal(isEdit ? "Edit Work Deadline" : "Add Work Deadline", `
        <form id="wk-deadline-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(d.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Submit permit drawings, Send invoice">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="client" value="${escapeHtml(d.client || d.subject || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client / Dept / Project">
                <input type="date" name="dueDate" required value="${escapeHtml(d.dueDate || getTodayISO())}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(d.profileId || "all", true)}</select>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Deliverables, links, or notes...">${escapeHtml(d.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Deadline"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-deadline-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = { kind: "work_deadline", title: fd.get("title").trim(), client: (fd.get("client") || "").trim(), subject: (fd.get("client") || "").trim(), dueDate: fd.get("dueDate"), profileId: fd.get("profileId") || "all", notes: (fd.get("notes") || "").trim(), updatedAt: serverTimestamp() };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", d.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, completed: false, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast(isEdit ? "Deadline updated!" : "Added & synced with My Day & Calendar!", "success");
            });
        }
    });
}

function openEditTimeLogModal(item) {
    if (!item) return;
    const modalStart = item.startTime || "09:00";
    const modalBreak = Number(item.breakMins) || 0;
    const modalEnd = item.endTime || minsToHHMM((parseTimeToMins(modalStart) ?? 540) + (Number(item.durationMins) || 30) + modalBreak);

    openModal("Edit Time Entry", `
        <form id="wk-edit-tt-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(item.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">
            <div class="grid grid-cols-2 gap-2">
                <input name="client" value="${escapeHtml(item.client || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client (optional)">
                <input type="number" step="1" min="0" name="hourlyRate" value="${escapeHtml(String(item.hourlyRate || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Rate ($/hr)">
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input type="date" name="dueDate" value="${escapeHtml(item.dueDate || getTodayISO())}" required class="app-input px-2 py-2 rounded-2xl text-xs">
                <input type="time" name="startTime" value="${escapeHtml(modalStart)}" required class="app-input px-2 py-2 rounded-2xl text-xs font-mono">
                <input type="time" name="endTime" value="${escapeHtml(modalEnd)}" required class="app-input px-2 py-2 rounded-2xl text-xs font-mono">
                <input type="number" name="breakMins" min="0" max="480" step="5" value="${modalBreak}" class="app-input px-2.5 py-2 rounded-2xl text-xs font-mono" placeholder="Break m">
            </div>
            <div class="grid grid-cols-2 gap-2 items-center">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${TIME_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${(item.category || "Work") === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
                </select>
                <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input type="checkbox" name="billable" class="app-checkbox" ${item.billable !== false ? "checked" : ""}>
                    <span>Billable</span>
                </label>
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Notes...">${escapeHtml(item.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-edit-tt-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const sT = String(fd.get("startTime") || "");
                const eT = String(fd.get("endTime") || "");
                const brk = Math.max(0, Number(fd.get("breakMins")) || 0);
                const calc = calcTimeRangeDuration(sT, eT);
                const netMins = calc.valid ? (calc.mins - brk) : 0;
                if (!calc.valid || netMins <= 0) { showToast("Net duration after break must be greater than 0.", "warning"); return; }
                await updateDoc(householdDocRef(state.householdId, "extras", item.id), {
                    title: fd.get("title").trim(),
                    client: (fd.get("client") || "").trim(),
                    hourlyRate: parseFloat(fd.get("hourlyRate")) || 0,
                    category: fd.get("category") || "Work",
                    dueDate: fd.get("dueDate"),
                    startTime: sT,
                    endTime: eT,
                    overnight: calc.overnight,
                    breakMins: brk,
                    durationMins: netMins,
                    billable: fd.get("billable") === "on",
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Time entry updated!", "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindWorkEvents(container, navigate, {
    timeLogs,
    weekLogs,
    weekDays,
    schedWeekDays,
    weekEarnings,
    boardLists,
    cardLabels,
    projects,
    scheduleTypes,
    scheduleStatuses,
    weeklyTargetHours
}) {
    container.querySelectorAll("[data-wk-tab], [data-wk-tab-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeWorkTab = btn.dataset.wkTab || btn.dataset.wkTabJump || "projects";
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelector("#wk-add-deadline-btn")?.addEventListener("click", () => openWorkDeadlineModal(null));
    container.querySelector("#wk-tab-add-deadline")?.addEventListener("click", () => openWorkDeadlineModal(null));
    container.querySelector("#wk-add-project-btn")?.addEventListener("click", () => openProjectCardModal(null, boardLists, cardLabels, "", () => renderWork(container, navigate, { animate: false })));

    const openSched = (opts = {}) => openWorkScheduleModal({
        projects,
        scheduleTypes,
        scheduleStatuses,
        ...opts
    });
    container.querySelector("#wk-add-sched-btn")?.addEventListener("click", () => openSched({ defaultScope: "this_week" }));
    container.querySelector("#wk-tab-add-sched")?.addEventListener("click", () => openSched({ defaultScope: "this_week" }));
    container.querySelector("#wk-add-meeting-btn")?.addEventListener("click", () => openSched({ defaultScope: "single_day", defaultIso: getTodayISO() }));
    container.querySelector("#wk-manage-types-btn")?.addEventListener("click", () => openScheduleSettingsModal(scheduleTypes, scheduleStatuses, weeklyTargetHours, () => renderWork(container, navigate, { animate: false })));

    // Schedule Week Navigation & Filters
    container.querySelector("#wk-sched-week-prev")?.addEventListener("click", () => { schedWeekOffset--; renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-sched-week-today")?.addEventListener("click", () => { schedWeekOffset = 0; renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-sched-week-next")?.addEventListener("click", () => { schedWeekOffset++; renderWork(container, navigate, { animate: false }); });

    container.querySelectorAll("[data-wk-quick-day-iso]").forEach((btn) => {
        btn.addEventListener("click", () => openSched({
            defaultScope: "single_day",
            defaultIso: btn.dataset.wkQuickDayIso || getTodayISO(),
            defaultDay: btn.dataset.wkQuickDayName || "Monday"
        }));
    });

    container.querySelectorAll("[data-sched-stream]").forEach((btn) => {
        btn.addEventListener("click", () => {
            schedStreamFilter = btn.dataset.schedStream || "all";
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelector("#wk-sched-status-filter")?.addEventListener("change", (e) => {
        schedStatusFilter = e.target.value || "all";
        renderWork(container, navigate, { animate: false });
    });

    // Click Linked Project Pill -> Jump Straight to Project Card Modal
    container.querySelectorAll(".wk-open-linked-proj").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const pid = btn.dataset.projId;
            const pname = String(btn.dataset.projName || "").trim().toLowerCase();
            const found = projects.find((p) => (pid && p.id === pid) || (pname && String(p.title || "").trim().toLowerCase() === pname));
            if (found) {
                openProjectCardModal(found, boardLists, cardLabels, "", () => renderWork(container, navigate, { animate: false }));
            } else {
                showToast("Linked project card not found.", "info");
            }
        });
    });

    // 1-Click Independent Status Cycle
    container.querySelectorAll(".wk-cycle-status").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!state.householdId) return;
            const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (!item) return;
            const curIdx = scheduleStatuses.findIndex((s) => s.id === (item.status || "scheduled"));
            const nextMeta = scheduleStatuses[(curIdx + 1 + scheduleStatuses.length) % scheduleStatuses.length] || scheduleStatuses[0];
            await updateDoc(householdDocRef(state.householdId, "schoolWork", item.id), {
                status: nextMeta.id,
                updatedAt: serverTimestamp()
            });
            if (nextMeta.id === "completed") {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
            showToast(`Status → ${nextMeta.icon} ${nextMeta.label}`, "info");
        });
    });

    // Drag-and-Drop & ◀/▶ Independent Day Move on Schedule Grid
    const moveScheduleToIso = async (blockId, targetIso) => {
        if (!blockId || !targetIso || !state.householdId) return;
        const dayName = getWeekdayNameFromISO(targetIso);
        await updateDoc(householdDocRef(state.householdId, "schoolWork", blockId), {
            dueDate: targetIso,
            dayOfWeek: dayName,
            daysOfWeek: [dayName],
            updatedAt: serverTimestamp()
        });
        showToast(`Moved block to ${formatDateShort(targetIso)}!`, "success");
    };

    container.querySelectorAll(".wk-sched-nudge").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            await moveScheduleToIso(btn.dataset.wkId, btn.dataset.targetIso);
        });
    });

    let draggedSchedId = null;
    container.querySelectorAll("[data-sched-drag-id]").forEach((cardEl) => {
        cardEl.addEventListener("dragstart", (e) => {
            draggedSchedId = cardEl.dataset.schedDragId;
            cardEl.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", draggedSchedId);
        });
        cardEl.addEventListener("dragend", () => {
            cardEl.classList.remove("dragging");
            container.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
            draggedSchedId = null;
        });
    });

    container.querySelectorAll("[data-sched-drop-iso]").forEach((col) => {
        col.addEventListener("dragover", (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            col.classList.add("drag-over");
        });
        col.addEventListener("dragleave", (e) => {
            if (!col.contains(e.relatedTarget)) col.classList.remove("drag-over");
        });
        col.addEventListener("drop", async (e) => {
            e.preventDefault();
            col.classList.remove("drag-over");
            const id = e.dataTransfer.getData("text/plain") || draggedSchedId;
            const targetIso = col.dataset.schedDropIso;
            if (!id || !targetIso) return;
            await moveScheduleToIso(id, targetIso);
        });
    });

    container.querySelectorAll(".wk-dup-shift").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (item) openDuplicateShiftModal(item, schedWeekDays);
        });
    });

    // Export PDF & CSV
    container.querySelector("#wk-export-pdf-btn")?.addEventListener("click", () => openExportPdfModal(timeLogs, weekLogs, weekDays));

    container.querySelector("#wk-export-csv-btn")?.addEventListener("click", () => {
        const header = ["Date", "Start", "End", "Net Duration (hrs)", "Break (mins)", "Project/Task", "Client", "Phase", "Billable", "Rate ($/hr)", "Amount ($)", "Notes"];
        const rows = weekLogs.map((l) => {
            const hrs = ((Number(l.durationMins) || 0) / 60).toFixed(2);
            const brk = Number(l.breakMins) || 0;
            const rate = Number(l.hourlyRate) || 0;
            const amt = (l.billable !== false && rate > 0) ? (Number(hrs) * rate).toFixed(2) : "0.00";
            return [l.dueDate || "", l.startTime || "", l.endTime || "", hrs, brk, l.title || "", l.client || "", l.category || "Work", l.billable !== false ? "Yes" : "No", rate, amt, l.notes || ""]
                .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
        });
        const csv = [header.join(","), ...rows].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `nestknot-timesheet-${weekDays[0]?.iso || getTodayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("Exported weekly timesheet CSV!", "success");
    });

    container.querySelector("#wk-log-income-btn")?.addEventListener("click", async () => {
        if (!state.householdId || weekEarnings <= 0) return;
        await addDoc(householdCol(state.householdId, "finance"), {
            recordType: "income",
            title: `Work Earnings (${formatWeekSpanLabel(weekDays)})`,
            amount: Math.round(weekEarnings * 100) / 100,
            category: "Income / Salary",
            date: getTodayISO(),
            scope: "household",
            profileId: state.activeProfileId || "all",
            ownerUid: state.userId,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        showToast(`Logged ${formatCurrency(weekEarnings)} to Money Income!`, "success");
    });

    // --- Board View Bindings (Edge Auto-Scroll + Wheel Scroll + ◀/▶ Move) ---
    container.querySelectorAll("[data-wk-proj-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
            projectViewMode = btn.dataset.wkProjView || "board";
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelector("#wk-proj-search")?.addEventListener("input", (e) => {
        projectSearchTerm = e.target.value;
        renderWork(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-wk-apply-tpl]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const tpl = BOARD_TEMPLATES[btn.dataset.wkApplyTpl];
            if (!tpl) return;
            await saveUserPrefs({ workBoardLists: tpl.lists.map((l) => ({ ...l })) });
            showToast(`Loaded "${tpl.label}" stages!`, "success");
            renderWork(container, navigate, { animate: false });
        });
    });

    const openAddList = () => openBoardListModal(null, boardLists, () => renderWork(container, navigate, { animate: false }));
    container.querySelector("#wk-add-list-btn")?.addEventListener("click", openAddList);
    container.querySelector("#wk-board-add-list-col")?.addEventListener("click", openAddList);

    const boardScroller = container.querySelector("#wk-board-scroll");
    if (boardScroller) {
        container.querySelector("#wk-board-scroll-left")?.addEventListener("click", () => {
            boardScroller.scrollBy({ left: -310, behavior: "smooth" });
        });
        container.querySelector("#wk-board-scroll-right")?.addEventListener("click", () => {
            boardScroller.scrollBy({ left: 310, behavior: "smooth" });
        });

        boardScroller.addEventListener("wheel", (e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && boardScroller.scrollWidth > boardScroller.clientWidth) {
                e.preventDefault();
                boardScroller.scrollLeft += e.deltaY;
            }
        }, { passive: false });

        const runEdgeScroll = () => {
            if (!boardAutoScrollSpeed || !boardScroller) {
                boardAutoScrollRaf = null;
                return;
            }
            boardScroller.scrollLeft += boardAutoScrollSpeed;
            boardAutoScrollRaf = requestAnimationFrame(runEdgeScroll);
        };

        boardScroller.addEventListener("dragover", (e) => {
            e.preventDefault();
            const rect = boardScroller.getBoundingClientRect();
            const edgePx = 95;
            if (e.clientX < rect.left + edgePx) {
                boardAutoScrollSpeed = -14;
                if (boardAutoScrollRaf === null) boardAutoScrollRaf = requestAnimationFrame(runEdgeScroll);
            } else if (e.clientX > rect.right - edgePx) {
                boardAutoScrollSpeed = 14;
                if (boardAutoScrollRaf === null) boardAutoScrollRaf = requestAnimationFrame(runEdgeScroll);
            } else {
                stopBoardAutoScroll();
            }
        });
        boardScroller.addEventListener("dragleave", (e) => {
            if (!boardScroller.contains(e.relatedTarget)) stopBoardAutoScroll();
        });
        boardScroller.addEventListener("drop", () => stopBoardAutoScroll());
    }

    container.querySelectorAll(".wk-list-edit").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const list = boardLists.find((l) => l.id === btn.dataset.listId);
            if (list) openBoardListModal(list, boardLists, () => renderWork(container, navigate, { animate: false }));
        });
    });

    container.querySelectorAll(".wk-list-move").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.listIdx);
            const dir = Number(btn.dataset.dir);
            const target = idx + dir;
            if (target < 0 || target >= boardLists.length) return;
            const next = [...boardLists];
            [next[idx], next[target]] = [next[target], next[idx]];
            await saveUserPrefs({ workBoardLists: next });
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll(".wk-inline-card-form").forEach((form) => {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!state.householdId) return;
            const title = new FormData(e.target).get("title").trim();
            if (!title) return;
            const stage = form.dataset.listId || boardLists[0]?.id || "intake";
            await addDoc(householdCol(state.householdId, "schoolWork"), {
                kind: "work_project",
                title,
                stage,
                completed: stage === boardLists[boardLists.length - 1]?.id,
                progress: 10,
                labels: [],
                checklist: [],
                profileId: state.activeProfileId || "all",
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            e.target.reset();
        });
    });

    const moveCardToList = async (cardId, targetListId) => {
        if (!cardId || !targetListId || !state.householdId) return;
        const isLast = targetListId === boardLists[boardLists.length - 1]?.id;
        await updateDoc(householdDocRef(state.householdId, "schoolWork", cardId), {
            stage: targetListId,
            completed: isLast,
            updatedAt: serverTimestamp()
        });
        const destList = boardLists.find((l) => l.id === targetListId);
        showToast(`Moved to ${destList?.icon || ""} ${destList?.label || "stage"}!`, "success");
        requestAnimationFrame(() => {
            const colEl = container.querySelector(`[data-board-drop-list="${safeCssEscape(targetListId)}"]`);
            colEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        });
    };

    container.querySelectorAll(".wk-card-shift").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            await moveCardToList(btn.dataset.cardId, btn.dataset.targetList);
        });
    });

    let draggedCardId = null;
    container.querySelectorAll("[data-board-card-id]").forEach((cardEl) => {
        cardEl.addEventListener("click", (e) => {
            if (Date.now() < suppressCardClickUntil) return;
            if (e.target.closest("button")) return;
            const card = state.schoolWork.find((x) => x.id === cardEl.dataset.boardCardId);
            if (card) openProjectCardModal(card, boardLists, cardLabels, "", () => renderWork(container, navigate, { animate: false }));
        });
        cardEl.addEventListener("dragstart", (e) => {
            draggedCardId = cardEl.dataset.boardCardId;
            cardEl.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", draggedCardId);
        });
        cardEl.addEventListener("dragend", () => {
            suppressCardClickUntil = Date.now() + 260;
            stopBoardAutoScroll();
            cardEl.classList.remove("dragging");
            container.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
            draggedCardId = null;
        });
    });

    container.querySelectorAll("[data-board-drop-list]").forEach((col) => {
        col.addEventListener("dragover", (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            col.classList.add("drag-over");
        });
        col.addEventListener("dragleave", (e) => {
            if (!col.contains(e.relatedTarget)) col.classList.remove("drag-over");
        });
        col.addEventListener("drop", async (e) => {
            e.preventDefault();
            stopBoardAutoScroll();
            col.classList.remove("drag-over");
            const id = e.dataTransfer.getData("text/plain") || draggedCardId;
            const targetListId = col.dataset.boardDropList;
            if (!id || !targetListId) return;
            await moveCardToList(id, targetListId);
        });
    });

    // --- Time Tracker + Break Timer Bindings ---
    const startStopwatchLoop = () => {
        if (ttInterval) clearInterval(ttInterval);
        if (!ttLiveStartTime || ttElapsedSec === 0) ttLiveStartTime = getNowHHMM();
        ttRunning = true;
        ttInterval = setInterval(() => {
            if (ttOnBreak) ttBreakSec++;
            else ttElapsedSec++;
            syncLiveStopwatchDom();
        }, 1000);
    };

    container.querySelectorAll(".wk-shift-launch-timer").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const shift = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (!shift) return;
            ttLabelInput = shift.projectName ? `${shift.projectName} — ${shift.title}` : (shift.title || "Work Session");
            ttClientInput = shift.client || "";
            ttLinkedProjectId = shift.projectId || "";
            ttBillable = shift.billable !== false;
            ttOnBreak = false;
            const ws = shift.workstream || shift.shiftMode || "office";
            ttCategory = ws === "focus" ? "Deep Focus" : (ws === "client" || ws === "remote") ? "Client Call" : (ws === "office" || ws === "drafting") ? "Design / Build" : "Work";
            activeWorkTab = "timetracker";
            if (!ttRunning) startStopwatchLoop();
            showToast(`Clocked in for "${ttLabelInput}"!`, "success");
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelector("#wk-tt-label")?.addEventListener("input", (e) => { ttLabelInput = e.target.value; });
    container.querySelector("#wk-tt-client")?.addEventListener("input", (e) => { ttClientInput = e.target.value; });
    container.querySelector("#wk-tt-rate")?.addEventListener("input", (e) => { ttHourlyRateInput = e.target.value; });
    container.querySelector("#wk-tt-billable-toggle")?.addEventListener("click", () => { ttBillable = !ttBillable; renderWork(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-wk-tt-cat]").forEach((btn) => btn.addEventListener("click", () => { ttCategory = btn.dataset.wkTtCat || "Work"; renderWork(container, navigate, { animate: false }); }));
    container.querySelector("#wk-tt-week-prev")?.addEventListener("click", () => { ttWeekOffset--; ttSelectedDayISO = ""; renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-tt-week-today")?.addEventListener("click", () => { ttWeekOffset = 0; ttSelectedDayISO = ""; ttManualDate = getTodayISO(); renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-tt-week-next")?.addEventListener("click", () => { ttWeekOffset++; ttSelectedDayISO = ""; renderWork(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-wk-tt-day-col]").forEach((btn) => btn.addEventListener("click", () => {
        const iso = btn.dataset.wkTtDayCol;
        ttManualDate = iso;
        ttSelectedDayISO = ttSelectedDayISO === iso ? "" : iso;
        renderWork(container, navigate, { animate: false });
    }));
    container.querySelector("#wk-tt-clear-day")?.addEventListener("click", () => { ttSelectedDayISO = ""; renderWork(container, navigate, { animate: false }); });

    const mStart = container.querySelector("#wk-tt-m-start");
    const mEnd = container.querySelector("#wk-tt-m-end");
    const mBreak = container.querySelector("#wk-tt-m-break");
    container.querySelector("#wk-tt-m-date")?.addEventListener("change", (e) => { ttManualDate = e.target.value || getTodayISO(); renderWork(container, navigate, { animate: false }); });
    mStart?.addEventListener("input", (e) => { ttManualStartTime = e.target.value; syncManualDurationPreview(container); });
    mEnd?.addEventListener("input", (e) => { ttManualEndTime = e.target.value; syncManualDurationPreview(container); });
    mBreak?.addEventListener("input", (e) => { ttManualBreakMins = Math.max(0, Number(e.target.value) || 0); syncManualDurationPreview(container); });
    container.querySelector("#wk-tt-m-notes")?.addEventListener("input", (e) => { ttManualNotes = e.target.value; });
    container.querySelectorAll("[data-wk-tt-qdate]").forEach((btn) => btn.addEventListener("click", () => { ttManualDate = btn.dataset.wkTtQdate; renderWork(container, navigate, { animate: false }); }));
    container.querySelectorAll("[data-wk-tt-span]").forEach((btn) => btn.addEventListener("click", () => {
        const span = parseInt(btn.dataset.wkTtSpan, 10) || 60;
        const sM = parseTimeToMins(ttManualStartTime) ?? 540;
        ttManualStartTime = minsToHHMM(sM);
        ttManualEndTime = minsToHHMM(sM + span);
        if (mStart) mStart.value = ttManualStartTime;
        if (mEnd) mEnd.value = ttManualEndTime;
        syncManualDurationPreview(container);
    }));
    container.querySelectorAll("[data-wk-tt-brk]").forEach((btn) => btn.addEventListener("click", () => {
        ttManualBreakMins = parseInt(btn.dataset.wkTtBrk, 10) || 0;
        if (mBreak) mBreak.value = String(ttManualBreakMins);
        renderWork(container, navigate, { animate: false });
    }));
    container.querySelectorAll("[data-wk-tt-range]").forEach((btn) => btn.addEventListener("click", () => { ttSelectedDayISO = ""; ttFilterRange = btn.dataset.wkTtRange; renderWork(container, navigate, { animate: false }); }));
    container.querySelector("#wk-tt-filter-cat")?.addEventListener("change", (e) => { ttFilterCat = e.target.value; renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-tt-search")?.addEventListener("input", (e) => { ttHistorySearch = e.target.value; renderWork(container, navigate, { animate: false }); });

    const saveTimeSession = async (mins, { dateISO = getTodayISO(), startTime = "", endTime = "", breakMins = 0, overnight = false, notes = "", anchorEl = null } = {}) => {
        if (!mins || mins <= 0 || !state.householdId) return;
        const title = (ttLabelInput || "").trim() || `${ttCategory} Session`;
        await addDoc(householdCol(state.householdId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: ttCategory,
            projectId: ttLinkedProjectId || "",
            client: (ttClientInput || "").trim(),
            hourlyRate: parseFloat(ttHourlyRateInput) || 0,
            durationMins: mins,
            breakMins: Math.max(0, Math.round(Number(breakMins) || 0)),
            dueDate: dateISO,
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
            if (rect.width > 0) createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        }
        showToast(`Logged ${fmtDurationHuman(mins)} net${breakMins > 0 ? ` (${breakMins}m break)` : ""} for "${title}"!`, "success");
    };

    container.querySelector("#wk-tt-start-btn")?.addEventListener("click", () => {
        if (ttRunning && !ttOnBreak) {
            clearInterval(ttInterval);
            ttInterval = null;
            ttRunning = false;
        } else {
            ttOnBreak = false;
            startStopwatchLoop();
        }
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-break-btn")?.addEventListener("click", () => {
        if (ttOnBreak) {
            ttOnBreak = false;
            startStopwatchLoop();
            showToast("Break ended — back in focus! ✨", "info");
        } else {
            ttOnBreak = true;
            startStopwatchLoop();
            showToast("Coffee break started ☕", "info");
        }
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-stop-btn")?.addEventListener("click", async (e) => {
        if (ttElapsedSec <= 0) return;
        clearInterval(ttInterval); ttInterval = null; ttRunning = false; ttOnBreak = false;
        const mins = Math.max(1, Math.round(ttElapsedSec / 60));
        const brkMins = Math.round(ttBreakSec / 60);
        const endHHMM = getNowHHMM();
        const startHHMM = ttLiveStartTime || minsToHHMM((parseTimeToMins(endHHMM) ?? 0) - (mins + brkMins));
        const calc = calcTimeRangeDuration(startHHMM, endHHMM);
        ttElapsedSec = 0; ttBreakSec = 0; ttLiveStartTime = "";
        await saveTimeSession(mins, { dateISO: getTodayISO(), startTime: startHHMM, endTime: endHHMM, breakMins: brkMins, overnight: calc.overnight, anchorEl: e.currentTarget });
        ttLabelInput = "";
        ttLinkedProjectId = "";
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-reset-btn")?.addEventListener("click", () => {
        clearInterval(ttInterval); ttInterval = null; ttRunning = false; ttOnBreak = false; ttElapsedSec = 0; ttBreakSec = 0; ttLiveStartTime = "";
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const sT = String(fd.get("startTime") || "");
        const eT = String(fd.get("endTime") || "");
        const brk = Math.max(0, Number(fd.get("breakMins")) || 0);
        const calc = calcTimeRangeDuration(sT, eT);
        const netMins = calc.valid ? (calc.mins - brk) : 0;
        if (!calc.valid || netMins <= 0) { showToast("Net work duration after break must be > 0.", "warning"); return; }
        await saveTimeSession(netMins, { dateISO: String(fd.get("date") || getTodayISO()), startTime: sT, endTime: eT, breakMins: brk, overnight: calc.overnight, notes: String(fd.get("notes") || ""), anchorEl: e.target.querySelector('button[type="submit"]') });
        ttManualStartTime = eT;
        ttManualEndTime = minsToHHMM((parseTimeToMins(eT) ?? 540) + 60);
        ttManualBreakMins = 0;
        ttManualNotes = "";
        renderWork(container, navigate, { animate: false });
    });

    container.querySelectorAll(".wk-tt-resume").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        if (!item) return;
        ttLabelInput = item.title || "";
        ttClientInput = item.client || "";
        ttLinkedProjectId = item.projectId || "";
        ttHourlyRateInput = item.hourlyRate ? String(item.hourlyRate) : "";
        if (TIME_CATEGORIES.includes(item.category)) ttCategory = item.category;
        ttBillable = item.billable !== false;
        ttOnBreak = false;
        if (!ttRunning) startStopwatchLoop();
        renderWork(container, navigate, { animate: false });
    }));

    container.querySelectorAll(".wk-tt-edit").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        if (item) openEditTimeLogModal(item);
    }));

    container.querySelectorAll(".wk-tt-del").forEach((btn) => btn.addEventListener("click", async () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        const ok = await confirmDeleteModal({ title: "Delete time entry?", itemName: item?.title || "Session" });
        if (!ok || !state.householdId) return;
        await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.exId));
        showToast("Time entry removed.", "info");
    }));

    // Deadlines / Schedule / Goals / Gear
    container.querySelector("#wk-show-completed")?.addEventListener("change", (e) => { showCompletedDeadlines = e.target.checked; renderWork(container, navigate, { animate: false }); });

    container.querySelectorAll(".wk-toggle-cb").forEach((cb) => cb.addEventListener("change", async (e) => {
        if (!state.householdId) return;
        await updateDoc(householdDocRef(state.householdId, "schoolWork", cb.dataset.wkId), { completed: cb.checked });
        if (cb.checked) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
    }));

    container.querySelectorAll(".wk-edit-deadline").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openWorkDeadlineModal(item);
    }));
    container.querySelectorAll(".wk-edit-sched").forEach((btn) => btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openSched({ existing: item, defaultScope: "single_day", defaultIso: item.dueDate || getTodayISO() });
    }));
    container.querySelectorAll(".wk-del-sw").forEach((btn) => btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        const ok = await confirmDeleteModal({ title: "Delete this item?", itemName: item?.title || "Work item" });
        if (!ok || !state.householdId) return;
        await deleteDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.wkId));
        showToast("Item removed.", "info");
    }));

    container.querySelector("#wk-add-goal-btn")?.addEventListener("click", () => {
        openModal("Add Career Goal", `
            <form id="wk-goal-form" class="space-y-3">
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Launch portfolio v2, Pass licensing exam">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Goal</button>
                </div>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#wk-goal-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    if (!state.householdId) return;
                    const title = new FormData(e.target).get("title").trim();
                    if (!title) return;
                    await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "work_goal", title, progress: 0, completed: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
                    closeModal();
                    showToast("Career goal added!", "success");
                });
            }
        });
    });

    container.querySelectorAll(".wk-goal-slider").forEach((sl) => sl.addEventListener("change", async () => {
        if (!state.householdId) return;
        const val = Number(sl.value) || 0;
        await updateDoc(householdDocRef(state.householdId, "schoolWork", sl.dataset.wkId), { progress: val, completed: val >= 100 });
    }));

    container.querySelector("#wk-gear-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.householdId) return;
        const title = new FormData(e.target).get("title").trim();
        if (!title) return;
        await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "work_gear", title, completed: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
        e.target.reset();
    });
}
