// ============================================================================
// NestKnot — Work, Focus, PTO & Projects Studio (Unified Mode)
// Exports: renderWork(container, navigate, options), cleanupWorkTimers()
// Intelligent PTO Planner • Fixed Trello Board w/ Edge Auto-Scroll & ◀/▶ Move
// Duplicate Weekly Shifts • Monograph / Monday.com / Hubstaff Shift & Call UI
// Export PDF (Timesheet & Client Invoice) • Live-Synced w/ My Day & Calendar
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

// --- Local Module UI State ---
let activeWorkTab = "timetracker"; // 'timetracker' | 'projects' | 'pto' | 'deadlines' | 'schedule' | 'gear'
let projectViewMode = "board";     // 'board' | 'list'
let projectSearchTerm = "";
let showCompletedDeadlines = true;

// --- PTO Planner State ---
let ptoSelectedYear = new Date().getFullYear();
let ptoFilterMode = "all"; // 'all' | 'short' | 'long' | 'clean'
let ptoSimStart = "";
let ptoSimEnd = "";

// --- Trello Drag & Auto-Scroll State ---
let boardAutoScrollRaf = null;
let boardAutoScrollSpeed = 0;
let suppressCardClickUntil = 0;

// --- Trello Board Templates & Labels ---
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
        label: "Standard Trello",
        icon: "🗂️",
        lists: [
            { id: "backlog",     label: "Backlog",          icon: "🗂️", color: "#94a3b8" },
            { id: "in_progress", label: "In Progress",      icon: "⚡", color: "#6366f1" },
            { id: "waiting",     label: "Waiting / Review", icon: "⏳", color: "#f59e0b" },
            { id: "done",        label: "Done",             icon: "✨", color: "#10b981" }
        ]
    }
};

const TRELLO_LABELS = [
    { id: "residential",   label: "Residential",   color: "#0ea5e9", bg: "rgba(14,165,233,0.16)" },
    { id: "commercial_ti", label: "Commercial TI", color: "#8b5cf6", bg: "rgba(139,92,246,0.16)" },
    { id: "plan_check",    label: "Plan Check",    color: "#f59e0b", bg: "rgba(245,158,11,0.18)" },
    { id: "urgent",        label: "Urgent",        color: "#ef4444", bg: "rgba(239,68,68,0.16)" },
    { id: "revision",      label: "Revision",      color: "#ec4899", bg: "rgba(236,72,153,0.16)" },
    { id: "site_measure",  label: "Site Measure",  color: "#14b8a6", bg: "rgba(20,184,166,0.16)" },
    { id: "client_review", label: "Client Review", color: "#10b981", bg: "rgba(16,185,129,0.16)" }
];

const LIST_COLOR_SWATCHES = ["#0ea5e9", "#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#14b8a6", "#f43f5e", "#64748b"];

// --- Shift Modes (Monograph / Monday.com / Hubstaff Visual Palette) ---
const SHIFT_MODE_STYLES = {
    office: { label: "Office",      icon: "🏢", color: "#0d9488", bg: "rgba(13,148,136,0.14)", border: "rgba(13,148,136,0.38)" },
    remote: { label: "Remote",      icon: "🏡", color: "#6366f1", bg: "rgba(99,102,241,0.14)", border: "rgba(99,102,241,0.38)" },
    site:   { label: "Site Visit",  icon: "🏗️", color: "#f59e0b", bg: "rgba(245,158,11,0.16)", border: "rgba(245,158,11,0.40)" },
    focus:  { label: "Deep Focus",  icon: "🎧", color: "#8b5cf6", bg: "rgba(139,92,246,0.14)", border: "rgba(139,92,246,0.38)" },
    client: { label: "Client Block",icon: "🤝", color: "#ec4899", bg: "rgba(236,72,153,0.14)", border: "rgba(236,72,153,0.38)" }
};

// --- Monograph Time Tracker State ---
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
let ttRunning = false;
let ttLiveStartTime = "";
let ttLabelInput = "";
let ttClientInput = "";
let ttHourlyRateInput = "";
let ttCategory = "Work";
let ttBillable = true;
let ttManualDate = "";
let ttManualStartTime = "";
let ttManualEndTime = "";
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

const WORK_SCHEDULE_META = {
    work:    { label: "Work Shift",         kwIcon: "work",   color: "#0d9488" },
    meeting: { label: "Work / Client Call", kwIcon: "family", color: "#6366f1" }
};

// ============================================================================
// CLEANUP & GENERAL HELPERS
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
    return labels.map((shortLabel, idx) => {
        const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
        const iso = dateObjToISO(d);
        return { shortLabel, dayNum: d.getDate(), iso, isToday: iso === getTodayISO() };
    });
}

function formatWeekSpanLabel(weekDays) {
    if (!weekDays || weekDays.length < 7) return "";
    const first = isoToLocalDate(weekDays[0].iso);
    const last = isoToLocalDate(weekDays[6].iso);
    const opts = { month: "short", day: "numeric" };
    return `${first.toLocaleDateString(undefined, opts)} – ${last.toLocaleDateString(undefined, opts)}`;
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

function renderKawaiiDeskBuddy(running = false) {
    return `
        <svg viewBox="0 0 64 64" class="w-12 h-12 sm:w-14 sm:h-14 overflow-visible flex-shrink-0 ${running ? "wk-buddy-typing" : "wk-buddy-idle"}" aria-hidden="true">
            <defs>
                <linearGradient id="wkBuddyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#5eead4"/>
                    <stop offset="52%" stop-color="#0ea5e9"/>
                    <stop offset="100%" stop-color="#6366f1"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="59" rx="18" ry="3.5" fill="rgba(15,23,42,0.16)"/>
            <rect x="11" y="17" width="42" height="33" rx="11" fill="url(#wkBuddyGrad)" stroke="#ffffff" stroke-width="2.4"/>
            <rect x="16" y="22" width="32" height="21" rx="7" fill="rgba(255,255,255,0.93)"/>
            <path d="M8 50 L56 50 L52 56 L12 56 Z" fill="#cbd5e1" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
            ${running ? `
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
// INTELLIGENT PTO PLANNER ENGINE (US FEDERAL + COMPANY + CLOSURES + CONFLICTS)
// ============================================================================

function getNthWeekdayOfMonth(year, monthZeroIdx, weekday, nth) {
    const first = new Date(year, monthZeroIdx, 1);
    const diff = (weekday - first.getDay() + 7) % 7;
    return new Date(year, monthZeroIdx, 1 + diff + (nth - 1) * 7);
}

function getLastWeekdayOfMonth(year, monthZeroIdx, weekday) {
    const last = new Date(year, monthZeroIdx + 1, 0);
    const diff = (last.getDay() - weekday + 7) % 7;
    return new Date(year, monthZeroIdx, last.getDate() - diff);
}

function getObservedDate(d) {
    const day = d.getDay();
    if (day === 6) return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1); // Sat -> Fri
    if (day === 0) return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); // Sun -> Mon
    return d;
}

function getUSFederalHolidaysForYear(year) {
    const list = [];
    const pushFixed = (m, day, name) => {
        const actual = new Date(year, m, day);
        const obs = getObservedDate(actual);
        const obsIso = dateObjToISO(obs);
        list.push({ date: obsIso, name: obs.getTime() !== actual.getTime() ? `${name} (Observed)` : name, type: "federal" });
    };

    pushFixed(0, 1, "New Year's Day");
    list.push({ date: dateObjToISO(getNthWeekdayOfMonth(year, 0, 1, 3)), name: "MLK Jr. Day", type: "federal" });
    list.push({ date: dateObjToISO(getNthWeekdayOfMonth(year, 1, 1, 3)), name: "Presidents' Day", type: "federal" });
    list.push({ date: dateObjToISO(getLastWeekdayOfMonth(year, 4, 1)), name: "Memorial Day", type: "federal" });
    pushFixed(5, 19, "Juneteenth");
    pushFixed(6, 4, "Independence Day");
    list.push({ date: dateObjToISO(getNthWeekdayOfMonth(year, 8, 1, 1)), name: "Labor Day", type: "federal" });
    list.push({ date: dateObjToISO(getNthWeekdayOfMonth(year, 9, 1, 2)), name: "Indigenous Peoples' / Columbus Day", type: "federal" });
    pushFixed(10, 11, "Veterans Day");
    list.push({ date: dateObjToISO(getNthWeekdayOfMonth(year, 10, 4, 4)), name: "Thanksgiving Day", type: "federal" });
    pushFixed(11, 25, "Christmas Day");

    // Also include next year's New Year's Day if observed on Dec 31 of this year
    const nextNY = getObservedDate(new Date(year + 1, 0, 1));
    if (nextNY.getFullYear() === year) {
        list.push({ date: dateObjToISO(nextNY), name: "New Year's Day (Observed)", type: "federal" });
    }
    return list;
}

function getPtoPreferences() {
    const raw = state.userPrefs?.workPtoConfig || {};
    return {
        annualAllowance: Math.max(0, Number(raw.annualAllowance ?? 15)),
        weeklyTargetHours: Math.max(1, Number(raw.weeklyTargetHours ?? 40)),
        companyHolidays: Array.isArray(raw.companyHolidays) ? raw.companyHolidays : [],
        officeClosures: Array.isArray(raw.officeClosures) ? raw.officeClosures : []
    };
}

function buildCalendarConflictMapForYear(year) {
    const prefix = `${year}-`;
    const map = new Map();
    const pushConflict = (iso, label, kind) => {
        if (!iso || !String(iso).startsWith(prefix)) return;
        const key = String(iso).slice(0, 10);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push({ label, kind });
    };

    filterByActiveProfile(state.tasks || []).forEach((t) => {
        if (t.completed || !t.date) return;
        if (/^🌴\s*PTO:/i.test(t.title || "")) return;
        pushConflict(t.date, t.title || t.text || "Scheduled Task", t.category === "Appointment" ? "Appt" : "Task");
    });

    filterByActiveProfile(state.reminders || []).forEach((r) => {
        if (r.completed || !r.date) return;
        pushConflict(r.date, r.title || "Reminder", "Reminder");
    });

    filterByActiveProfile(state.schoolWork || []).forEach((s) => {
        if (s.completed || !s.dueDate) return;
        if (["work_deadline", "work_project"].includes(s.kind)) {
            pushConflict(s.dueDate, s.title || "Work Deadline", "Deadline");
        } else if (s.kind === "schedule" && s.scheduleType === "meeting") {
            pushConflict(s.dueDate, s.title || "Meeting", "Call");
        }
    });

    return map;
}

function buildYearPtoContext(year, ptoPlans = []) {
    const prefs = getPtoPreferences();
    const holidayMap = new Map();

    getUSFederalHolidaysForYear(year).forEach((h) => {
        holidayMap.set(h.date, { name: h.name, type: "federal", icon: "🏛️" });
    });

    prefs.companyHolidays.forEach((h) => {
        if (!h.date || !String(h.date).startsWith(`${year}-`)) return;
        holidayMap.set(h.date, { name: h.name || "Company Holiday", type: "company", icon: "🏢" });
    });

    prefs.officeClosures.forEach((c) => {
        if (!c.startDate) return;
        const start = isoToLocalDate(c.startDate);
        const end = isoToLocalDate(c.endDate || c.startDate);
        const cursor = new Date(start);
        let guard = 0;
        while (cursor <= end && guard < 45) {
            const iso = dateObjToISO(cursor);
            if (iso.startsWith(`${year}-`)) {
                holidayMap.set(iso, { name: c.name || "Office Closure", type: "closure", icon: "🔒" });
            }
            cursor.setDate(cursor.getDate() + 1);
            guard++;
        }
    });

    const scheduledPtoSet = new Set();
    ptoPlans.forEach((p) => {
        (Array.isArray(p.ptoDates) ? p.ptoDates : []).forEach((iso) => {
            if (String(iso).startsWith(`${year}-`)) scheduledPtoSet.add(iso);
        });
    });

    const conflictMap = buildCalendarConflictMapForYear(year);
    const days = [];
    const cursor = new Date(year, 0, 1);
    while (cursor.getFullYear() === year) {
        const iso = dateObjToISO(cursor);
        const dow = cursor.getDay();
        const isWeekend = dow === 0 || dow === 6;
        const hol = holidayMap.get(iso) || null;
        const isScheduledPto = scheduledPtoSet.has(iso);
        const isFreeOff = isWeekend || Boolean(hol);
        days.push({
            iso,
            dow,
            isWeekend,
            holiday: hol,
            isFreeOff,
            isScheduledPto,
            conflicts: conflictMap.get(iso) || []
        });
        cursor.setDate(cursor.getDate() + 1);
    }

    return { prefs, days, holidayMap, conflictMap, scheduledPtoSet };
}

function computePtoRecommendations(yearCtx, year) {
    const { days } = yearCtx;
    const todayISO = getTodayISO();
    const candidates = [];

    for (let i = 0; i < days.length; i++) {
        // Only start a PTO span on a workday (not already weekend/holiday)
        if (days[i].isFreeOff) continue;
        // Skip past dates when viewing current year
        if (year === new Date().getFullYear() && days[i].iso < todayISO) continue;

        for (let targetPto = 1; targetPto <= 5; targetPto++) {
            const ptoIndices = [];
            let j = i;
            while (j < days.length && ptoIndices.length < targetPto) {
                if (!days[j].isFreeOff) ptoIndices.push(j);
                j++;
            }
            if (ptoIndices.length < targetPto) break;

            // Expand backward and forward across adjacent free days (weekends/holidays/closures)
            let spanStart = i;
            while (spanStart > 0 && days[spanStart - 1].isFreeOff) spanStart--;

            let spanEnd = ptoIndices[ptoIndices.length - 1];
            while (spanEnd < days.length - 1 && days[spanEnd + 1].isFreeOff) spanEnd++;

            const totalDaysOff = spanEnd - spanStart + 1;
            const ratio = totalDaysOff / targetPto;

            // Must meaningfully beat a plain 1-PTO = 3-day weekend or be a 4+ day leverage bridge
            const qualifies = (targetPto === 1 && totalDaysOff >= 4)
                || (targetPto === 2 && totalDaysOff >= 5)
                || (targetPto === 3 && totalDaysOff >= 7)
                || (targetPto === 4 && totalDaysOff >= 9)
                || (targetPto === 5 && totalDaysOff >= 10);

            if (!qualifies) continue;

            const anchorHolidays = [];
            const seenHol = new Set();
            const conflicts = [];
            let alreadyBooked = false;

            for (let k = spanStart; k <= spanEnd; k++) {
                if (days[k].holiday && !seenHol.has(days[k].holiday.name)) {
                    seenHol.add(days[k].holiday.name);
                    anchorHolidays.push(days[k].holiday);
                }
                if (days[k].conflicts.length > 0) {
                    days[k].conflicts.forEach((c) => conflicts.push({ date: days[k].iso, ...c }));
                }
                if (days[k].isScheduledPto) alreadyBooked = true;
            }

            if (anchorHolidays.length === 0) continue;

            const ptoDates = ptoIndices.map((idx) => days[idx].iso);
            const score = (ratio * 24) + (totalDaysOff * 2.2) - (conflicts.length * 6);

            candidates.push({
                id: `${days[spanStart].iso}_${days[spanEnd].iso}_${targetPto}`,
                startDate: days[spanStart].iso,
                endDate: days[spanEnd].iso,
                ptoDates,
                ptoCount: targetPto,
                totalDaysOff,
                ratio: Math.round(ratio * 10) / 10,
                anchorHolidays,
                conflicts,
                alreadyBooked,
                score
            });
        }
    }

    // Deduplicate overlapping clusters so we show crisp, distinct top opportunities
    candidates.sort((a, b) => b.score - a.score || a.startDate.localeCompare(b.startDate));
    const picked = [];
    for (const c of candidates) {
        const overlapsExisting = picked.some((p) =>
            p.ptoCount === c.ptoCount && !(c.endDate < p.startDate || c.startDate > p.endDate)
        );
        const sameSpan = picked.some((p) => p.startDate === c.startDate && p.endDate === c.endDate);
        if (overlapsExisting || sameSpan) continue;
        picked.push(c);
        if (picked.length >= 14) break;
    }

    return picked.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

function evaluateCustomPtoSpan(startISO, endISO, yearCtx) {
    if (!startISO || !endISO || endISO < startISO) return null;
    const dayByIso = new Map(yearCtx.days.map((d) => [d.iso, d]));
    const ptoDates = [];
    const holidays = [];
    const conflicts = [];
    let weekendCount = 0;

    const startDt = isoToLocalDate(startISO);
    const endDt = isoToLocalDate(endISO);
    const cursor = new Date(startDt);
    let guard = 0;

    while (cursor <= endDt && guard < 60) {
        const iso = dateObjToISO(cursor);
        const info = dayByIso.get(iso);
        const dow = cursor.getDay();
        const isWknd = dow === 0 || dow === 6;
        if (info) {
            if (info.isWeekend) weekendCount++;
            else if (info.holiday) holidays.push(info.holiday.name);
            else ptoDates.push(iso);
            info.conflicts.forEach((c) => conflicts.push({ date: iso, ...c }));
        } else {
            if (isWknd) weekendCount++;
            else ptoDates.push(iso);
        }
        cursor.setDate(cursor.getDate() + 1);
        guard++;
    }

    // Expand edges to include adjacent weekend/holiday days automatically
    let fullStart = new Date(startDt);
    let guardBack = 0;
    while (guardBack < 7) {
        const prev = new Date(fullStart.getFullYear(), fullStart.getMonth(), fullStart.getDate() - 1);
        const pInfo = dayByIso.get(dateObjToISO(prev));
        if (pInfo ? pInfo.isFreeOff : (prev.getDay() === 0 || prev.getDay() === 6)) {
            fullStart = prev;
            guardBack++;
        } else break;
    }

    let fullEnd = new Date(endDt);
    let guardFwd = 0;
    while (guardFwd < 7) {
        const next = new Date(fullEnd.getFullYear(), fullEnd.getMonth(), fullEnd.getDate() + 1);
        const nInfo = dayByIso.get(dateObjToISO(next));
        if (nInfo ? nInfo.isFreeOff : (next.getDay() === 0 || next.getDay() === 6)) {
            fullEnd = next;
            guardFwd++;
        } else break;
    }

    const totalDaysOff = Math.round((fullEnd - fullStart) / 86400000) + 1;
    const ptoCount = ptoDates.length;
    const ratio = ptoCount > 0 ? Math.round((totalDaysOff / ptoCount) * 10) / 10 : totalDaysOff;

    return {
        startDate: dateObjToISO(fullStart),
        endDate: dateObjToISO(fullEnd),
        ptoDates,
        ptoCount,
        totalDaysOff,
        weekendCount,
        holidays: Array.from(new Set(holidays)),
        conflicts,
        ratio
    };
}

// ============================================================================
// TIME TRACKER DOM SYNC & PDF EXPORT
// ============================================================================

function syncLiveStopwatchDom() {
    const clk = document.getElementById("wk-tt-clock-display");
    if (clk) clk.textContent = fmtHHMMSS(ttElapsedSec);

    const ring = document.getElementById("wk-tt-ring-progress");
    if (ring) ring.style.strokeDashoffset = computeRingOffset(ttElapsedSec).toFixed(2);

    const sub = document.getElementById("wk-tt-clock-sub");
    if (sub) {
        if (ttRunning) {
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

    if (previewEl) {
        if (calc.valid) {
            previewEl.innerHTML = `
                <span class="font-mono font-extrabold text-sm">${fmtDurationHuman(calc.mins)}</span>
                <span class="text-[11px] opacity-75 font-semibold">(${fmtDecimalHours(calc.mins)})</span>
                ${calc.overnight ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300">+1d</span>` : ""}
            `;
            previewEl.classList.remove("text-rose-500");
        } else {
            previewEl.innerHTML = `<span class="text-xs font-bold">End time must differ from start time</span>`;
            previewEl.classList.add("text-rose-500");
        }
    }
    if (submitBtn) submitBtn.disabled = !calc.valid;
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
        doc.text("HOURS", isInvoice ? 385 : 465, y, { align: "right" });
        if (isInvoice) {
            doc.text("RATE", 455, y, { align: "right" });
            doc.text("AMOUNT", pageW - 48, y, { align: "right" });
        } else {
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
            const rate = Number(r.hourlyRate) || 0;
            const amt = (r.billable !== false && rate > 0) ? (Number(hrs) * rate) : 0;
            const desc = `${r.title || "Session"}${r.client ? ` [${r.client}]` : ""} (${r.category || "Work"})`;
            const clippedDesc = desc.length > 46 ? `${desc.slice(0, 43)}...` : desc;
            const timeSpan = r.startTime && r.endTime ? `${formatTime12h(r.startTime)}-${formatTime12h(r.endTime)}` : "-";

            doc.setTextColor(30, 41, 59);
            doc.text(String(r.dueDate || ""), 48, y);
            doc.text(clippedDesc, 118, y);
            doc.text(`${hrs}h`, isInvoice ? 385 : 465, y, { align: "right" });
            if (isInvoice) {
                doc.text(rate > 0 ? `$${rate.toFixed(0)}/h` : "-", 455, y, { align: "right" });
                doc.text(amt > 0 ? formatCurrency(amt) : "-", pageW - 48, y, { align: "right" });
            } else {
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
        doc.roundedRect(pageW - 240, y - 14, 200, isInvoice ? 54 : 36, 8, 8, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Hours: ${totalHrs}h`, pageW - 52, y + 4, { align: "right" });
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
        <table><thead><tr><th>Date</th><th>Task</th><th>Hours</th>${isInvoice ? "<th>Amount</th>" : ""}</tr></thead><tbody>
        ${rows.map((r) => {
            const hrs = ((Number(r.durationMins) || 0) / 60).toFixed(2);
            const amt = (r.billable !== false && Number(r.hourlyRate) > 0) ? formatCurrency(Number(hrs) * Number(r.hourlyRate)) : "-";
            return `<tr><td>${escapeHtml(r.dueDate || "")}</td><td>${escapeHtml(r.title || "")}</td><td>${hrs}h</td>${isInvoice ? `<td>${amt}</td>` : ""}</tr>`;
        }).join("")}
        </tbody></table>
        <h3>Total Hours: ${totalHrs}h ${isInvoice ? `• Total Due: ${formatCurrency(totalAmount)}` : ""}</h3>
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
        } else if (sub === "work_deadline" || sub === "deadlines") {
            activeWorkTab = "deadlines";
            showCompletedDeadlines = true;
        } else if (sub === "work_project" || sub === "projects") {
            activeWorkTab = "projects";
        } else if (sub === "work_pto" || sub === "pto") {
            activeWorkTab = "pto";
        } else if (sub === "work" || sub === "meeting" || sub === "schedule") {
            activeWorkTab = "schedule";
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
    const ptoPlans = allSW.filter((i) => i.kind === "work_pto");
    const workSchedule = allSW.filter(isWorkScheduleBlock);
    const gearItems = allSW.filter((i) => i.kind === "work_gear");
    const workGoals = allSW.filter((i) => i.kind === "work_goal");

    const boardLists = getBoardLists();
    const ptoPrefs = getPtoPreferences();
    const weekDays = getWeekDaysForOffset(ttWeekOffset);
    const weekStartISO = weekDays[0].iso;
    const weekEndISO = weekDays[6].iso;
    const todayISO = getTodayISO();

    const weekLogs = timeLogs.filter((l) => {
        const d = l.dueDate || todayISO;
        return d >= weekStartISO && d <= weekEndISO;
    });
    const weekTotalMins = weekLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBillableMins = weekLogs.filter((l) => l.billable !== false).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekEarnings = weekLogs
        .filter((l) => l.billable !== false && Number(l.hourlyRate) > 0)
        .reduce((s, l) => s + ((Number(l.durationMins) || 0) / 60) * Number(l.hourlyRate), 0);

    const todayMins = timeLogs.filter((l) => (l.dueDate || todayISO) === todayISO).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const openDeadlines = deadlines.filter((d) => !d.completed);
    const lastListId = boardLists[boardLists.length - 1]?.id || "done";
    const activeProjects = projects.filter((p) => !p.completed && resolveProjectListId(p, boardLists) !== lastListId);

    const yearPtoUsed = ptoPlans
        .filter((p) => String(p.startDate || "").startsWith(`${ptoSelectedYear}-`))
        .reduce((s, p) => s + (Number(p.ptoCount) || 0), 0);
    const yearPtoLeft = Math.max(0, ptoPrefs.annualAllowance - yearPtoUsed);

    const yearPtoCtx = activeWorkTab === "pto" ? buildYearPtoContext(ptoSelectedYear, ptoPlans) : null;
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
            .trello-board-scroll {
                display: flex;
                gap: 0.9rem;
                overflow-x: auto;
                padding-bottom: 0.85rem;
                align-items: flex-start;
                scroll-behavior: auto;
            }
            .trello-list-col {
                width: 288px;
                min-width: 288px;
                flex-shrink: 0;
                transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
            }
            .trello-list-col.drag-over {
                border-color: #14b8a6 !important;
                box-shadow: 0 0 0 2.5px rgba(20, 184, 166, 0.45);
                background: rgba(20, 184, 166, 0.08);
            }
            .trello-card {
                cursor: grab;
                user-select: none;
                transition: transform 0.18s ease, box-shadow 0.18s ease;
            }
            .trello-card:active { cursor: grabbing; }
            .trello-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 20px -10px rgba(15, 23, 42, 0.35);
            }
            .trello-card.dragging { opacity: 0.4; transform: scale(0.97); }
            .shift-pill-card {
                transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
            }
            .shift-pill-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 10px 22px -12px rgba(15, 23, 42, 0.35);
            }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. UNIFIED WORK STUDIO HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(13,148,136,0.18), rgba(99,102,241,0.14), rgba(56,189,248,0.10));">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                        ${renderKawaiiDeskBuddy(ttRunning)}
                        <div class="min-w-0 space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                                    💼 Work, Focus, PTO &amp; Projects Studio
                                </span>
                                ${ttRunning ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">● Clocked In</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">⇄ Synced to My Day &amp; Calendar</span>
                            </div>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s Work Studio` : "Work &amp; Focus Studio"}
                            </h1>
                            <p class="text-xs sm:text-sm muted-text">
                                Unified timesheet &amp; PDF invoicing, Trello Architecture/Custom boards, smart PTO planner &amp; visual shift studio.
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        <button type="button" id="wk-add-sched-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Shift / Call</button>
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
                    ` : `<span class="text-[11px] muted-text">🌴 ${yearPtoLeft} of ${ptoPrefs.annualAllowance} PTO days available in ${ptoSelectedYear}</span>`}
                </div>
            </section>

            <!-- 2. 4 KPI BENTO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 1;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Week Hours</span>
                    <p class="font-display text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-300">${fmtDecimalHours(weekTotalMins)}</p>
                    <p class="text-[11px] muted-text">Today: ${fmtDurationHuman(todayMins)}</p>
                </button>

                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${weekEarnings > 0 ? "Week Earnings" : "Billable Hours"}</span>
                    <p class="font-display text-2xl font-extrabold ${weekEarnings > 0 ? "text-emerald-600 dark:text-emerald-300" : ""} truncate">
                        ${weekEarnings > 0 ? formatCurrency(weekEarnings) : fmtDecimalHours(weekBillableMins)}
                    </p>
                    <p class="text-[11px] muted-text">${fmtDecimalHours(weekBillableMins)} billable (${weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0}%)</p>
                </button>

                <button type="button" data-wk-tab-jump="pto" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">PTO Balance</span>
                    <p class="font-display text-2xl font-extrabold text-amber-500">${yearPtoLeft}d left</p>
                    <p class="text-[11px] muted-text">${yearPtoUsed} planned / ${ptoPrefs.annualAllowance} total</p>
                </button>

                <button type="button" data-wk-tab-jump="projects" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Active Projects</span>
                    <p class="font-display text-2xl font-extrabold">${activeProjects.length}</p>
                    <p class="text-[11px] muted-text">${projects.length} cards • ${openDeadlines.length} deadlines</p>
                </button>
            </section>

            <!-- 3. SUBTAB BAR -->
            <div class="subtab-bar">
                <button type="button" data-wk-tab="timetracker" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "timetracker" ? "active font-bold" : ""}">
                    <span>⏱️ Time Tracker (${weekLogs.length})</span>
                </button>
                <button type="button" data-wk-tab="projects" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "projects" ? "active font-bold" : ""}">
                    <span>🗂️ Projects (${projects.length})</span>
                </button>
                <button type="button" data-wk-tab="pto" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "pto" ? "active font-bold" : ""}">
                    <span>🌴 PTO Planner</span>
                </button>
                <button type="button" data-wk-tab="schedule" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "schedule" ? "active font-bold" : ""}">
                    <span>📅 Shifts &amp; Calls (${workSchedule.length})</span>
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
                ${activeWorkTab === "timetracker"
                    ? renderTimeTrackerTab(timeLogs, weekDays, weekLogs)
                    : activeWorkTab === "projects"
                        ? renderTrelloProjectsTab(projects, timeLogs, boardLists)
                        : activeWorkTab === "pto"
                            ? renderIntelligentPtoTab(yearPtoCtx, ptoPlans)
                            : activeWorkTab === "schedule"
                                ? renderWorkScheduleTab(workSchedule, ptoPrefs)
                                : activeWorkTab === "deadlines"
                                    ? renderDeadlinesTab(deadlines)
                                    : renderGoalsAndGearTab(workGoals, gearItems)
                }
            </section>
        </div>
    `;

    bindWorkEvents(container, navigate, { timeLogs, weekLogs, weekDays, weekEarnings, boardLists, ptoPlans, yearPtoCtx, ptoPrefs });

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
// TAB 1: UNIFIED MONOGRAPH TIME TRACKER
// ============================================================================

function renderTimeTrackerTab(allLogs, weekDays, weekLogs) {
    ensureDefaultManualTimes();
    const todayISO = getTodayISO();
    const yesterdayISO = getOffsetDateISO(1);
    const activeManualDate = ttManualDate || todayISO;
    const activeCatMeta = getTimeCatMeta(ttCategory);
    const calcManual = calcTimeRangeDuration(ttManualStartTime, ttManualEndTime);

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

    const ringOffset = computeRingOffset(ttElapsedSec).toFixed(2);

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-display font-bold text-lg">Weekly Timesheet</h2>
                        ${streakDays > 0 ? `<span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300">🔥 ${streakDays}d streak</span>` : ""}
                        <span class="text-[11px] font-bold muted-text">• ${fmtDecimalHours(weekTotalMins)} (${weekBillablePct}% billable)</span>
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

                    <div class="subtle-card rounded-2xl p-4 flex items-center gap-4">
                        <div class="relative w-24 h-24 flex items-center justify-center flex-shrink-0">
                            <svg viewBox="0 0 132 132" class="w-24 h-24 -rotate-90">
                                <circle cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="currentColor" class="opacity-10" stroke-width="7.5"/>
                                <circle id="wk-tt-ring-progress" cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="${activeCatMeta.color}" stroke-width="7.5" stroke-linecap="round" stroke-dasharray="${TT_RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${ringOffset}" style="transition: stroke-dashoffset 0.55s ease;"/>
                            </svg>
                            <div class="absolute inset-0 flex flex-col items-center justify-center">
                                <span class="text-base leading-none">${activeCatMeta.emoji}</span>
                                <span class="text-[9.5px] font-extrabold uppercase muted-text mt-1">${ttRunning ? "LIVE" : "TIMER"}</span>
                            </div>
                        </div>
                        <div class="flex-1 min-w-0 space-y-2">
                            <p id="wk-tt-clock-display" class="font-mono text-2xl font-extrabold leading-none tabular-nums">${fmtHHMMSS(ttElapsedSec)}</p>
                            <p id="wk-tt-clock-sub" class="text-[11px] muted-text truncate">
                                ${ttRunning ? (ttLiveStartTime ? `Clocked in at ${formatTime12h(ttLiveStartTime)}` : "Live session") : (ttElapsedSec > 0 ? "Paused • Ready to save" : "Press Start to clock in")}
                            </p>
                            <div class="flex flex-wrap gap-1.5">
                                <button type="button" id="wk-tt-start-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">${ttRunning ? "⏸ Pause" : (ttElapsedSec > 0 ? "▶ Resume" : "▶ Start")}</button>
                                <button type="button" id="wk-tt-stop-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold text-emerald-600 dark:text-emerald-300 disabled:opacity-40" ${ttElapsedSec > 0 ? "" : "disabled"}>✓ Save</button>
                                <button type="button" id="wk-tt-reset-btn" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" ${ttElapsedSec > 0 || ttRunning ? "" : "disabled"}>↺</button>
                            </div>
                        </div>
                    </div>

                    <form id="wk-tt-manual-form" class="subtle-card rounded-2xl p-4 space-y-3">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="font-display font-extrabold text-xs uppercase tracking-wider">Log Exact Time Entry</h3>
                            <div class="flex gap-1">
                                <button type="button" data-wk-tt-qdate="${todayISO}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${activeManualDate === todayISO ? "btn-primary" : "btn-secondary"}">Today</button>
                                <button type="button" data-wk-tt-qdate="${yesterdayISO}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${activeManualDate === yesterdayISO ? "btn-primary" : "btn-secondary"}">Yest.</button>
                            </div>
                        </div>
                        <input type="date" id="wk-tt-m-date" name="date" value="${escapeHtml(activeManualDate)}" required class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        <div class="grid grid-cols-2 gap-2">
                            <input type="time" id="wk-tt-m-start" name="startTime" value="${escapeHtml(ttManualStartTime)}" required class="app-input px-3 py-2 rounded-xl text-xs font-mono font-bold">
                            <input type="time" id="wk-tt-m-end" name="endTime" value="${escapeHtml(ttManualEndTime)}" required class="app-input px-3 py-2 rounded-xl text-xs font-mono font-bold">
                        </div>
                        <div class="rounded-2xl px-3 py-2 bg-white/40 dark:bg-black/25 border app-border flex items-center justify-between">
                            <span class="text-[10.5px] font-extrabold uppercase muted-text">Duration</span>
                            <div id="wk-tt-calc-duration-badge" class="inline-flex items-center gap-1.5 ${calcManual.valid ? "" : "text-rose-500"}">
                                ${calcManual.valid ? `<span class="font-mono font-extrabold text-sm">${fmtDurationHuman(calcManual.mins)}</span><span class="text-[11px] opacity-75">(${fmtDecimalHours(calcManual.mins)})</span>` : `<span class="text-xs font-bold">Invalid range</span>`}
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-1">
                            ${[15, 30, 60, 90, 120].map((m) => `<button type="button" data-wk-tt-span="${m}" class="px-2 py-0.5 rounded-full text-[10.5px] font-bold btn-secondary">+${fmtDurationHuman(m)}</button>`).join("")}
                        </div>
                        <div class="flex gap-2">
                            <input type="text" id="wk-tt-m-notes" name="notes" value="${escapeHtml(ttManualNotes)}" class="app-input flex-1 px-3 py-2 rounded-full text-xs" placeholder="Notes (optional)">
                            <button type="submit" id="wk-tt-manual-submit-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold" ${calcManual.valid ? "" : "disabled"}>+ Log</button>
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
                                <div class="flex justify-center">${renderKawaiiDeskBuddy(false)}</div>
                                <p class="font-display font-bold text-sm">No time entries for this view</p>
                                <p class="text-xs muted-text">Start the live stopwatch or log an exact Start → End entry.</p>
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
                                        const earn = (l.billable !== false && rate > 0) ? ((Number(l.durationMins) || 0) / 60) * rate : 0;
                                        return `
                                            <div data-work-card="${escapeHtml(l.id)}" class="subtle-card px-3.5 py-3 flex items-center justify-between gap-3" style="border-left: 3.5px solid ${meta.color};">
                                                <div class="min-w-0 flex-1 space-y-1">
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="background:${meta.bg}; color:${meta.color};">${meta.emoji} ${escapeHtml(l.category || "Work")}</span>
                                                        ${l.client ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">🏷️ ${escapeHtml(l.client)}</span>` : ""}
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
// TAB 2: FULL TRELLO-STYLE PROJECTS BOARD (FIXED DRAG + EDGE SCROLL + ◀/▶ MOVE)
// ============================================================================

function renderTrelloProjectsTab(projects, timeLogs, boardLists) {
    const q = projectSearchTerm.trim().toLowerCase();
    const filteredProjects = q
        ? projects.filter((p) => `${p.title || ""} ${p.client || ""} ${p.permitNumber || ""} ${p.location || ""} ${p.notes || ""}`.toLowerCase().includes(q))
        : projects;

    const hoursForProject = (projTitle) => {
        const key = String(projTitle || "").trim().toLowerCase();
        if (!key) return 0;
        return timeLogs
            .filter((l) => `${l.title || ""} ${l.client || ""}`.toLowerCase().includes(key))
            .reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    };

    return `
        <div class="space-y-4">
            <div class="surface-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-1.5">
                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-wk-proj-view="board" class="px-3 py-1 rounded-full text-[11px] font-bold ${projectViewMode === "board" ? "btn-primary" : "muted-text"}">📋 Trello Board</button>
                        <button type="button" data-wk-proj-view="list" class="px-3 py-1 rounded-full text-[11px] font-bold ${projectViewMode === "list" ? "btn-primary" : "muted-text"}">☰ List View</button>
                    </div>
                    <button type="button" data-wk-apply-tpl="architecture" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold" title="Load Architecture & Construction columns">📐 Arch &amp; Const.</button>
                    <button type="button" data-wk-apply-tpl="standard" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold" title="Load Standard Trello columns">🗂️ Standard</button>
                    <button type="button" id="wk-add-list-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">+ Add List</button>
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
                    <button type="button" id="wk-add-project-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">+ Card</button>
                </div>
            </div>

            ${projectViewMode === "board" ? `
                <p class="text-[11px] muted-text px-1">
                    💡 Drag any card near the left/right edges to glide across columns, scroll sideways with your mouse wheel, or tap <strong>◀ / ▶</strong> on a card to shift it instantly.
                </p>
                <div id="wk-trello-board-scroll" class="trello-board-scroll custom-scroll">
                    ${boardLists.map((list, idx) => {
                        const listCards = filteredProjects
                            .filter((p) => resolveProjectListId(p, boardLists) === list.id)
                            .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

                        return `
                            <div class="trello-list-col subtle-card rounded-3xl p-3 space-y-2.5 border" data-trello-drop-list="${escapeHtml(list.id)}" style="border-top: 4px solid ${escapeHtml(list.color)};">
                                <div class="flex items-center justify-between gap-1.5 pb-1.5 border-b app-border">
                                    <div class="flex items-center gap-1.5 min-w-0">
                                        <span>${escapeHtml(list.icon)}</span>
                                        <h3 class="font-display font-extrabold text-xs sm:text-sm truncate">${escapeHtml(list.label)}</h3>
                                        <span class="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full app-pill flex-shrink-0">${listCards.length}</span>
                                    </div>
                                    <div class="flex items-center gap-0.5 flex-shrink-0">
                                        ${idx > 0 ? `<button type="button" class="wk-list-move icon-btn w-5 h-5 rounded-full text-[9px]" data-list-idx="${idx}" data-dir="-1" title="Move list left">◀</button>` : ""}
                                        ${idx < boardLists.length - 1 ? `<button type="button" class="wk-list-move icon-btn w-5 h-5 rounded-full text-[9px]" data-list-idx="${idx}" data-dir="1" title="Move list right">▶</button>` : ""}
                                        <button type="button" class="wk-list-edit icon-btn w-5 h-5 rounded-full flex items-center justify-center" data-list-id="${escapeHtml(list.id)}" title="Edit / Delete list">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    </div>
                                </div>

                                <div class="space-y-2 min-h-[56px]">
                                    ${listCards.map((card) => {
                                        const mins = hoursForProject(card.title);
                                        const labels = (Array.isArray(card.labels) ? card.labels : [])
                                            .map((lid) => TRELLO_LABELS.find((tl) => tl.id === lid))
                                            .filter(Boolean);
                                        const checklist = Array.isArray(card.checklist) ? card.checklist : [];
                                        const checkDone = checklist.filter((c) => c.done).length;
                                        const daysLeft = getDaysFromToday(card.dueDate);
                                        const isLate = !card.completed && daysLeft !== null && daysLeft < 0;

                                        return `
                                            <article
                                                draggable="true"
                                                data-work-card="${escapeHtml(card.id)}"
                                                data-trello-card-id="${escapeHtml(card.id)}"
                                                data-card-list-idx="${idx}"
                                                class="trello-card p-3 rounded-2xl bg-white/85 dark:bg-slate-900/75 border app-border space-y-2"
                                                style="${card.coverColor ? `border-top: 4px solid ${escapeHtml(card.coverColor)};` : ""}"
                                            >
                                                ${labels.length > 0 ? `
                                                    <div class="flex flex-wrap gap-1">
                                                        ${labels.map((lb) => `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full" style="background:${lb.bg}; color:${lb.color};">${escapeHtml(lb.label)}</span>`).join("")}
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
                                                        ${mins > 0 ? `<span class="font-mono text-teal-600 dark:text-teal-300">⏱️ ${fmtDecimalHours(mins)}</span>` : ""}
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

                    <button type="button" id="wk-board-add-list-col" class="trello-list-col subtle-card rounded-3xl p-4 border-2 border-dashed app-border text-center text-xs font-bold muted-text hover:text-current hover:border-teal-400 transition-all cursor-pointer">
                        + Add Another List
                    </button>
                </div>
            ` : `
                <div class="surface-card rounded-3xl p-4 space-y-2.5">
                    ${filteredProjects.length === 0 ? `<p class="text-xs muted-text text-center py-6">No project cards match your filter.</p>` : filteredProjects.map((p) => {
                        const listId = resolveProjectListId(p, boardLists);
                        const listMeta = boardLists.find((l) => l.id === listId) || boardLists[0];
                        return `
                            <div data-work-card="${escapeHtml(p.id)}" data-trello-card-id="${escapeHtml(p.id)}" class="trello-card subtle-card px-4 py-3 flex flex-wrap items-center justify-between gap-3" style="border-left: 4px solid ${escapeHtml(listMeta?.color || "#6366f1")};">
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
// TAB 3: INTELLIGENT PTO PLANNER
// ============================================================================

function renderIntelligentPtoTab(yearCtx, ptoPlans) {
    const { prefs, holidayMap } = yearCtx;
    const allRecs = computePtoRecommendations(yearCtx, ptoSelectedYear);
    const filteredRecs = allRecs.filter((r) => {
        if (ptoFilterMode === "short") return r.ptoCount <= 2;
        if (ptoFilterMode === "long") return r.totalDaysOff >= 7;
        if (ptoFilterMode === "clean") return r.conflicts.length === 0;
        return true;
    });

    const yearPlans = ptoPlans
        .filter((p) => String(p.startDate || "").startsWith(`${ptoSelectedYear}-`))
        .sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""));
    const usedDays = yearPlans.reduce((s, p) => s + (Number(p.ptoCount) || 0), 0);
    const totalOffEarned = yearPlans.reduce((s, p) => s + (Number(p.totalDaysOff) || 0), 0);
    const remainingDays = Math.max(0, prefs.annualAllowance - usedDays);
    const usedPct = prefs.annualAllowance > 0 ? Math.min(100, Math.round((usedDays / prefs.annualAllowance) * 100)) : 0;

    const customSim = (ptoSimStart && ptoSimEnd) ? evaluateCustomPtoSpan(ptoSimStart, ptoSimEnd, yearCtx) : null;
    const yearHolidaysSorted = Array.from(holidayMap.entries())
        .map(([date, info]) => ({ date, ...info }))
        .sort((a, b) => a.date.localeCompare(b.date));

    const curYr = new Date().getFullYear();
    const yearChoices = [curYr, curYr + 1, curYr + 2];

    return `
        <div class="space-y-5">
            <!-- PTO Balance Bank & Year Switcher -->
            <section class="surface-card rounded-3xl p-5 space-y-4" style="background: linear-gradient(135deg, rgba(245,158,11,0.14), rgba(16,185,129,0.10), rgba(14,165,233,0.08));">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="font-display font-bold text-lg">🌴 Intelligent PTO Optimizer (${ptoSelectedYear})</h2>
                        <p class="text-xs muted-text">Checks your Calendar, weekends, US Federal Holidays, Company Holidays &amp; Office Closures to maximize consecutive days off.</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="subtle-card p-1 rounded-full inline-flex gap-1">
                            ${yearChoices.map((y) => `<button type="button" data-pto-year="${y}" class="px-3 py-1 rounded-full text-xs font-extrabold ${ptoSelectedYear === y ? "btn-primary" : "muted-text"}">${y}</button>`).join("")}
                        </div>
                        <button type="button" id="wk-pto-settings-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">⚙️ Allowance &amp; Closures</button>
                    </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[10px] font-extrabold uppercase muted-text">Annual Bank</p>
                        <p class="font-display text-2xl font-extrabold mt-0.5">${prefs.annualAllowance}d</p>
                    </div>
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[10px] font-extrabold uppercase muted-text">PTO Scheduled</p>
                        <p class="font-display text-2xl font-extrabold text-amber-500 mt-0.5">${usedDays}d</p>
                    </div>
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[10px] font-extrabold uppercase muted-text">Remaining</p>
                        <p class="font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-300 mt-0.5">${remainingDays}d</p>
                    </div>
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[10px] font-extrabold uppercase muted-text">Total Days Off</p>
                        <p class="font-display text-2xl font-extrabold text-sky-600 dark:text-sky-300 mt-0.5">${totalOffEarned}d</p>
                    </div>
                </div>

                <div class="space-y-1">
                    <div class="flex justify-between text-[11px] font-bold">
                        <span>PTO Used (${usedDays}/${prefs.annualAllowance} days)</span>
                        <span>${usedPct}%</span>
                    </div>
                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 transition-all" style="width:${usedPct}%;"></div>
                    </div>
                </div>
            </section>

            <!-- Recommended High-Leverage PTO Windows -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-display font-bold text-base">✨ Best Recommended Dates for ${ptoSelectedYear} (${filteredRecs.length})</h3>
                        <p class="text-xs muted-text">Sorted chronologically — compare PTO cost vs. consecutive days off and Calendar conflicts.</p>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                        ${[
                            { id: "all",   label: "All Bridges" },
                            { id: "short", label: "Quick (1–2 PTO)" },
                            { id: "long",  label: "Week+ (7+ Off)" },
                            { id: "clean", label: "Zero Conflicts" }
                        ].map((f) => `<button type="button" data-pto-filter="${f.id}" class="px-3 py-1 rounded-full text-[11px] font-bold ${ptoFilterMode === f.id ? "app-pill" : "btn-secondary"}">${f.label}</button>`).join("")}
                    </div>
                </div>

                ${filteredRecs.length === 0 ? `
                    <div class="subtle-card p-7 text-center text-xs muted-text">No upcoming PTO bridges match this filter for ${ptoSelectedYear}. Try switching to ${ptoSelectedYear + 1} or "All Bridges".</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${filteredRecs.map((rec, idx) => `
                            <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${rec.alreadyBooked ? "ring-2 ring-emerald-400/60" : ""}">
                                <div class="space-y-2">
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">
                                            Use ${rec.ptoCount} PTO → ${rec.totalDaysOff} Days Off
                                        </span>
                                        <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${rec.ratio}x</span>
                                    </div>

                                    <div>
                                        <p class="font-display font-extrabold text-sm">${escapeHtml(formatDateShort(rec.startDate))} → ${escapeHtml(formatDateShort(rec.endDate))}</p>
                                        <p class="text-[11px] muted-text mt-0.5">
                                            Anchors: ${rec.anchorHolidays.map((h) => `${h.icon} ${escapeHtml(h.name)}`).join(", ")}
                                        </p>
                                    </div>

                                    <div class="flex flex-wrap gap-1">
                                        <span class="text-[10px] font-bold muted-text">Take PTO:</span>
                                        ${rec.ptoDates.map((d) => `<span class="text-[10px] font-mono font-bold px-2 py-0.2 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">${escapeHtml(formatDateShort(d).split(",")[0])}</span>`).join("")}
                                    </div>

                                    ${rec.conflicts.length > 0 ? `
                                        <div class="rounded-xl px-2.5 py-1.5 bg-rose-500/12 border border-rose-400/35 text-[10.5px] text-rose-600 dark:text-rose-300 space-y-0.5">
                                            <p class="font-extrabold">⚠️ ${rec.conflicts.length} Calendar Conflict${rec.conflicts.length === 1 ? "" : "s"}:</p>
                                            ${rec.conflicts.slice(0, 2).map((c) => `<p class="truncate">• ${escapeHtml(formatDateShort(c.date).split(",")[0])}: ${escapeHtml(c.label)} (${escapeHtml(c.kind)})</p>`).join("")}
                                        </div>
                                    ` : `
                                        <p class="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-300">✓ Calendar looks clear on these dates</p>
                                    `}
                                </div>

                                <button
                                    type="button"
                                    data-pto-book-idx="${idx}"
                                    class="${rec.alreadyBooked ? "btn-secondary" : "btn-primary"} w-full py-2 rounded-full text-xs font-bold"
                                    ${rec.alreadyBooked ? "disabled" : ""}
                                >
                                    ${rec.alreadyBooked ? "✓ Already Scheduled" : "📅 Schedule PTO → Calendar"}
                                </button>
                            </article>
                        `).join("")}
                    </div>
                `}
            </section>

            <!-- Custom PTO Simulator + Company Holidays / Office Closures -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section class="surface-card rounded-3xl p-5 lg:col-span-6 space-y-3.5">
                    <h3 class="font-display font-bold text-base">🧮 Custom PTO Span Checker</h3>
                    <p class="text-xs muted-text">Pick any dates to see exact PTO days needed, bonus adjacent weekend/holiday days, and Calendar conflicts.</p>
                    <div class="grid grid-cols-2 gap-2.5">
                        <div>
                            <label class="block text-[10.5px] font-semibold muted-text mb-1">First Day Off</label>
                            <input type="date" id="wk-pto-sim-start" value="${escapeHtml(ptoSimStart)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                        </div>
                        <div>
                            <label class="block text-[10.5px] font-semibold muted-text mb-1">Last Day Off</label>
                            <input type="date" id="wk-pto-sim-end" value="${escapeHtml(ptoSimEnd)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                        </div>
                    </div>

                    ${customSim ? `
                        <div class="subtle-card p-3.5 space-y-2">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <span class="font-display font-extrabold text-sm text-emerald-600 dark:text-emerald-300">
                                    Use ${customSim.ptoCount} PTO → Get ${customSim.totalDaysOff} Consecutive Days Off (${customSim.ratio}x)
                                </span>
                                <span class="text-[11px] font-bold muted-text">${escapeHtml(formatDateShort(customSim.startDate))} → ${escapeHtml(formatDateShort(customSim.endDate))}</span>
                            </div>
                            ${customSim.holidays.length > 0 ? `<p class="text-[11px] muted-text">Includes holidays: ${escapeHtml(customSim.holidays.join(", "))}</p>` : ""}
                            ${customSim.conflicts.length > 0 ? `<p class="text-[11px] font-bold text-rose-500">⚠️ ${customSim.conflicts.length} conflict(s): ${escapeHtml(customSim.conflicts.slice(0, 2).map((c) => c.label).join(", "))}</p>` : `<p class="text-[11px] font-bold text-emerald-600 dark:text-emerald-300">✓ Zero calendar conflicts!</p>`}
                            <button type="button" id="wk-pto-book-custom-btn" class="btn-primary w-full py-2 rounded-full text-xs font-bold" ${customSim.ptoCount <= 0 ? "disabled" : ""}>📅 Schedule Custom PTO → Calendar</button>
                        </div>
                    ` : ""}

                    ${yearPlans.length > 0 ? `
                        <div class="space-y-2 pt-2 border-t app-border">
                            <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Booked PTO Trips (${yearPlans.length})</p>
                            ${yearPlans.map((p) => `
                                <div data-work-card="${escapeHtml(p.id)}" class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                    <div class="min-w-0">
                                        <p class="font-bold truncate">🌴 ${escapeHtml(p.title || "Planned PTO")}</p>
                                        <p class="text-[11px] muted-text">${escapeHtml(formatDateShort(p.startDate))} → ${escapeHtml(formatDateShort(p.endDate))} • Used ${p.ptoCount} PTO (${p.totalDaysOff}d off)</p>
                                    </div>
                                    <button type="button" class="wk-del-sw icon-btn w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" data-wk-id="${escapeHtml(p.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            `).join("")}
                        </div>
                    ` : ""}
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-6 space-y-3.5">
                    <div class="flex items-center justify-between gap-2">
                        <h3 class="font-display font-bold text-base">🏛️ Holidays &amp; Office Closures (${yearHolidaysSorted.length})</h3>
                        <button type="button" id="wk-pto-add-holiday-btn" class="btn-secondary px-3 py-1 rounded-full text-xs font-bold">+ Add Company Day</button>
                    </div>
                    <div class="space-y-1.5 max-h-[340px] overflow-y-auto custom-scroll pr-1">
                        ${yearHolidaysSorted.map((h) => `
                            <div class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                <span class="font-bold truncate">${h.icon} ${escapeHtml(h.name)}</span>
                                <span class="font-mono text-[11px] muted-text flex-shrink-0">${escapeHtml(formatDateShort(h.date))}</span>
                            </div>
                        `).join("")}
                    </div>
                </section>
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 4: MONOGRAPH / MONDAY.COM / HUBSTAFF REDESIGNED SHIFTS & CALLS
// ============================================================================

function renderWorkScheduleTab(scheduleItems, ptoPrefs) {
    const meetings = scheduleItems
        .filter((s) => s.scheduleType === "meeting")
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || (a.startTime || "").localeCompare(b.startTime || ""));
    const shifts = scheduleItems.filter((s) => s.scheduleType !== "meeting");

    const dayMinutes = {};
    let totalWeeklyMins = 0;
    WEEKDAYS.forEach((d) => { dayMinutes[d] = 0; });

    shifts.forEach((b) => {
        const calc = calcTimeRangeDuration(b.startTime, b.endTime);
        const mins = calc.valid ? calc.mins : 0;
        if (b.dayOfWeek && dayMinutes[b.dayOfWeek] !== undefined) {
            dayMinutes[b.dayOfWeek] += mins;
        }
        totalWeeklyMins += mins;
    });

    const targetMins = Math.max(60, (ptoPrefs.weeklyTargetHours || 40) * 60);
    const capPct = Math.min(100, Math.round((totalWeeklyMins / targetMins) * 100));
    const todayWeekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
    const nowMins = new Date().getHours() * 60 + new Date().getMinutes();

    const todayShifts = shifts.filter((s) => s.dayOfWeek === todayWeekday);
    const onShiftNow = todayShifts.some((s) => {
        const st = parseTimeToMins(s.startTime);
        const en = parseTimeToMins(s.endTime);
        return st !== null && en !== null && nowMins >= st && nowMins <= en;
    });

    return `
        <div class="space-y-6">
            <!-- Monograph / Hubstaff Capacity Cockpit -->
            <section class="surface-card rounded-3xl p-5 space-y-4" style="background: linear-gradient(135deg, rgba(13,148,136,0.14), rgba(99,102,241,0.12), rgba(236,72,153,0.08));">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        ${renderKawaiiDeskBuddy(onShiftNow)}
                        <div>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <h2 class="font-display font-extrabold text-lg">Weekly Shift Board</h2>
                                <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${onShiftNow ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "app-pill"}">
                                    ${onShiftNow ? "● Live On Shift" : todayShifts.length > 0 ? "✨ Shift Today" : "☕ Cozy Off-Duty"}
                                </span>
                            </div>
                            <p class="text-xs muted-text mt-0.5">Duplicate shifts across any weekday in one tap, or launch the stopwatch straight from a block.</p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" id="wk-tab-add-sched" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ New Shift</button>
                        <button type="button" id="wk-add-meeting-btn" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold">+ Client / Team Call</button>
                    </div>
                </div>

                <!-- Capacity Meter -->
                <div class="subtle-card p-3.5 space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                        <span>📊 Weekly Capacity: <span class="text-teal-600 dark:text-teal-300">${fmtDecimalHours(totalWeeklyMins)}</span> / ${ptoPrefs.weeklyTargetHours}h target</span>
                        <span class="px-2.5 py-0.5 rounded-full app-pill">${capPct}% booked</span>
                    </div>
                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full transition-all" style="width:${capPct}%; background: linear-gradient(90deg, #14b8a6, #6366f1, #ec4899);"></div>
                    </div>
                </div>

                <!-- 7-Day Visual Shift Columns -->
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5 items-stretch">
                    ${WEEKDAYS.map((day) => {
                        const blocks = shifts.filter((b) => b.dayOfWeek === day).sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
                        const dMins = dayMinutes[day] || 0;
                        const isTodayCol = day === todayWeekday;
                        return `
                            <div class="subtle-card rounded-2xl p-3 space-y-2.5 min-h-[175px] h-full flex flex-col ${isTodayCol ? "ring-2 ring-teal-400/70" : ""}">
                                <div class="flex items-center justify-between pb-1.5 border-b app-border">
                                    <span class="text-xs font-extrabold uppercase tracking-wider ${isTodayCol ? "text-teal-600 dark:text-teal-300" : "muted-text"}">${WEEKDAY_SHORT[day]}${isTodayCol ? " ●" : ""}</span>
                                    <span class="text-[10px] font-mono font-extrabold px-2 py-0.2 rounded-full ${dMins > 0 ? "app-pill" : "muted-text opacity-50"}">${dMins > 0 ? fmtDecimalHours(dMins) : "Off"}</span>
                                </div>

                                <div class="space-y-2 flex-1">
                                    ${blocks.length === 0 ? `
                                        <button type="button" data-wk-quick-day-shift="${day}" class="w-full py-5 rounded-xl border border-dashed app-border text-[11px] font-bold muted-text hover:text-current hover:border-teal-400 transition-all cursor-pointer">
                                            + Add ${WEEKDAY_SHORT[day]}
                                        </button>
                                    ` : blocks.map((b) => {
                                        const stStyle = SHIFT_MODE_STYLES[b.shiftMode || "office"] || SHIFT_MODE_STYLES.office;
                                        const dur = calcTimeRangeDuration(b.startTime, b.endTime);
                                        return `
                                            <div data-work-card="${escapeHtml(b.id)}" class="shift-pill-card p-2.5 rounded-2xl bg-white/85 dark:bg-slate-900/75 border app-border text-xs space-y-1.5" style="border-top: 3.5px solid ${stStyle.color};">
                                                <div class="flex items-center justify-between gap-1">
                                                    <span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full" style="background:${stStyle.bg}; color:${stStyle.color};">${stStyle.icon} ${stStyle.label}</span>
                                                    ${dur.valid ? `<span class="text-[10px] font-mono font-extrabold muted-text">${fmtDurationHuman(dur.mins)}</span>` : ""}
                                                </div>

                                                <p class="font-display font-bold leading-snug break-words">${escapeHtml(b.title)}</p>
                                                ${b.startTime ? `<p class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}</p>` : ""}
                                                ${b.location ? `<div class="text-[10px]">${renderLocationLinkHtml(b.location)}</div>` : ""}

                                                <div class="flex items-center justify-between gap-1 pt-1.5 border-t app-border">
                                                    <button type="button" class="wk-shift-launch-timer text-[10px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer" data-wk-id="${escapeHtml(b.id)}" title="Start stopwatch for this shift">▶ Track</button>
                                                    <div class="flex items-center gap-0.5">
                                                        <button type="button" class="wk-dup-shift icon-btn w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Duplicate shift to other days">⧉</button>
                                                        <button type="button" class="wk-edit-sched icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Edit">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                        <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Delete">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    }).join("")}
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            </section>

            <!-- Client & Team Calls Hub -->
            <section class="surface-card rounded-3xl p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-base">📞 Client &amp; Team Calls (${meetings.length})</h2>
                        <p class="text-xs muted-text">Synced with Calendar &amp; My Day with live countdown chips.</p>
                    </div>
                    <button type="button" id="wk-add-meeting-btn-2" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Schedule Call</button>
                </div>

                ${meetings.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No work or client calls scheduled yet. Add Zoom/Meet links or site walkthroughs here!</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        ${meetings.map((m) => {
                            const dLeft = m.dueDate ? getDaysFromToday(m.dueDate) : null;
                            const chip = dLeft === null
                                ? `🔁 ${m.dayOfWeek || "Weekly"}`
                                : dLeft < 0
                                    ? "Past"
                                    : dLeft === 0
                                        ? "🔥 Today"
                                        : dLeft === 1
                                            ? "✨ Tomorrow"
                                            : `In ${dLeft}d`;
                            const chipCls = dLeft === 0
                                ? "bg-rose-500/20 text-rose-600 dark:text-rose-300"
                                : dLeft === 1
                                    ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                    : "app-pill";
                            return `
                                <div data-work-card="${escapeHtml(m.id)}" class="shift-pill-card subtle-card p-4 space-y-2 border-l-4 border-indigo-500">
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${chipCls}">${escapeHtml(chip)}</span>
                                        <div class="flex items-center gap-0.5">
                                            <button type="button" class="wk-dup-shift icon-btn w-6 h-6 rounded-full text-[11px] font-bold" data-wk-id="${escapeHtml(m.id)}" title="Duplicate">⧉</button>
                                            <button type="button" class="wk-edit-sched icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(m.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                            <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(m.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                        </div>
                                    </div>
                                    <p class="font-display font-bold text-sm break-words">${escapeHtml(m.title)}</p>
                                    <p class="text-xs font-mono muted-text">
                                        ${m.dueDate ? escapeHtml(formatDateShort(m.dueDate)) : escapeHtml(m.dayOfWeek || "")}
                                        ${m.startTime ? ` • ${escapeHtml(formatTime12h(m.startTime))}${m.endTime ? `–${escapeHtml(formatTime12h(m.endTime))}` : ""}` : ""}
                                    </p>
                                    ${m.location ? `<div class="text-xs pt-0.5">${renderLocationLinkHtml(m.location)}</div>` : ""}
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 5 & 6: DEADLINES + GOALS & GEAR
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
                <div class="surface-card rounded-3xl p-8 text-center text-xs muted-text">No work deadlines here—everything stays synced with My Day, Calendar &amp; PTO Conflict Checker!</div>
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
// MODALS (PTO SETTINGS, DUPLICATE SHIFT, TRELLO CARD, BOARD LIST, SHIFT, TIME)
// ============================================================================

function openPtoSettingsModal(onSaved) {
    const prefs = getPtoPreferences();
    let companyHolidays = prefs.companyHolidays.map((h) => ({ ...h }));
    let officeClosures = prefs.officeClosures.map((c) => ({ ...c }));

    openModal("⚙️ PTO Bank, Company Holidays & Office Closures", `
        <div class="space-y-4">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Annual PTO Allowance (Days)</label>
                    <input type="number" id="pto-set-allowance" min="0" max="90" value="${prefs.annualAllowance}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Weekly Shift Target (Hours)</label>
                    <input type="number" id="pto-set-target-hrs" min="5" max="80" value="${prefs.weeklyTargetHours}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                </div>
            </div>

            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🏢 Company Holidays (Single Days)</p>
                <div id="pto-comp-list" class="space-y-1.5"></div>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="pto-comp-name" class="app-input col-span-6 px-2.5 py-1.5 rounded-xl text-xs" placeholder="e.g., Day After Thanksgiving">
                    <input type="date" id="pto-comp-date" class="app-input col-span-4 px-2 py-1.5 rounded-xl text-xs">
                    <button type="button" id="pto-comp-add" class="btn-secondary col-span-2 rounded-xl text-xs font-bold">+ Add</button>
                </div>
            </div>

            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🔒 Office Closure Ranges (e.g., Winter Shutdown)</p>
                <div id="pto-close-list" class="space-y-1.5"></div>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="pto-close-name" class="app-input col-span-4 px-2.5 py-1.5 rounded-xl text-xs" placeholder="Winter Break">
                    <input type="date" id="pto-close-start" class="app-input col-span-3 px-1.5 py-1.5 rounded-xl text-[11px]">
                    <input type="date" id="pto-close-end" class="app-input col-span-3 px-1.5 py-1.5 rounded-xl text-[11px]">
                    <button type="button" id="pto-close-add" class="btn-secondary col-span-2 rounded-xl text-xs font-bold">+ Add</button>
                </div>
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="pto-set-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="pto-set-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Settings</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const renderLists = () => {
                const cEl = bodyEl.querySelector("#pto-comp-list");
                const clEl = bodyEl.querySelector("#pto-close-list");
                if (cEl) {
                    cEl.innerHTML = companyHolidays.length === 0
                        ? `<p class="text-[11px] muted-text">None added yet (US Federal Holidays are already included automatically).</p>`
                        : companyHolidays.map((h, i) => `
                            <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                                <span class="truncate font-semibold">${escapeHtml(h.name)} (${escapeHtml(h.date)})</span>
                                <button type="button" class="pto-rm-comp text-rose-500 font-bold px-1" data-i="${i}">✕</button>
                            </div>
                        `).join("");
                    cEl.querySelectorAll(".pto-rm-comp").forEach((b) => b.addEventListener("click", () => { companyHolidays.splice(Number(b.dataset.i), 1); renderLists(); }));
                }
                if (clEl) {
                    clEl.innerHTML = officeClosures.length === 0
                        ? `<p class="text-[11px] muted-text">No office closure ranges added.</p>`
                        : officeClosures.map((c, i) => `
                            <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                                <span class="truncate font-semibold">${escapeHtml(c.name)} (${escapeHtml(c.startDate)} → ${escapeHtml(c.endDate)})</span>
                                <button type="button" class="pto-rm-close text-rose-500 font-bold px-1" data-i="${i}">✕</button>
                            </div>
                        `).join("");
                    clEl.querySelectorAll(".pto-rm-close").forEach((b) => b.addEventListener("click", () => { officeClosures.splice(Number(b.dataset.i), 1); renderLists(); }));
                }
            };
            renderLists();

            bodyEl.querySelector("#pto-comp-add")?.addEventListener("click", () => {
                const name = String(bodyEl.querySelector("#pto-comp-name")?.value || "").trim();
                const date = String(bodyEl.querySelector("#pto-comp-date")?.value || "").trim();
                if (!name || !date) { showToast("Enter holiday name & date.", "warning"); return; }
                companyHolidays.push({ name, date });
                bodyEl.querySelector("#pto-comp-name").value = "";
                bodyEl.querySelector("#pto-comp-date").value = "";
                renderLists();
            });

            bodyEl.querySelector("#pto-close-add")?.addEventListener("click", () => {
                const name = String(bodyEl.querySelector("#pto-close-name")?.value || "").trim() || "Office Closure";
                const startDate = String(bodyEl.querySelector("#pto-close-start")?.value || "").trim();
                const endDate = String(bodyEl.querySelector("#pto-close-end")?.value || "").trim() || startDate;
                if (!startDate) { showToast("Choose closure start date.", "warning"); return; }
                officeClosures.push({ name, startDate, endDate: endDate < startDate ? startDate : endDate });
                bodyEl.querySelector("#pto-close-name").value = "";
                bodyEl.querySelector("#pto-close-start").value = "";
                bodyEl.querySelector("#pto-close-end").value = "";
                renderLists();
            });

            bodyEl.querySelector("#pto-set-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#pto-set-save")?.addEventListener("click", async () => {
                const annualAllowance = Math.max(0, Number(bodyEl.querySelector("#pto-set-allowance")?.value) || 0);
                const weeklyTargetHours = Math.max(1, Number(bodyEl.querySelector("#pto-set-target-hrs")?.value) || 40);
                await saveUserPrefs({
                    workPtoConfig: { annualAllowance, weeklyTargetHours, companyHolidays, officeClosures }
                });
                closeModal();
                showToast("PTO & holiday calendar updated!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openDuplicateShiftModal(sourceShift) {
    if (!sourceShift) return;
    const pickedDays = new Set(WEEKDAYS.filter((d) => d !== sourceShift.dayOfWeek && ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(d)));

    openModal(`⧉ Duplicate "${sourceShift.title}"`, `
        <form id="wk-dup-shift-form" class="space-y-4">
            <p class="text-xs muted-text">Select which weekdays to copy <strong>${escapeHtml(sourceShift.title)}</strong> (${sourceShift.startTime ? escapeHtml(formatTime12h(sourceShift.startTime)) : "Anytime"}${sourceShift.endTime ? ` – ${escapeHtml(formatTime12h(sourceShift.endTime))}` : ""}) onto:</p>
            <div class="flex flex-wrap gap-2">
                ${WEEKDAYS.map((d) => `
                    <button type="button" data-dup-day="${d}" class="px-3.5 py-2 rounded-full text-xs font-bold transition-all ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}">
                        ${WEEKDAY_SHORT[d]}${d === sourceShift.dayOfWeek ? " (Current)" : ""}
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-dup-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">⧉ Duplicate Selected</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-dup-day]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const d = btn.dataset.dupDay;
                    if (pickedDays.has(d)) pickedDays.delete(d);
                    else pickedDays.add(d);
                    btn.className = `px-3.5 py-2 rounded-full text-xs font-bold transition-all ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}`;
                });
            });
            bodyEl.querySelector("#wk-dup-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-dup-shift-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId || pickedDays.size === 0) {
                    showToast("Pick at least one weekday.", "warning");
                    return;
                }
                const targetDays = Array.from(pickedDays);
                await Promise.all(targetDays.map((dayName) => addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "schedule",
                    scheduleType: sourceShift.scheduleType || "work",
                    shiftMode: sourceShift.shiftMode || "office",
                    meetingScope: "work",
                    title: sourceShift.title || "Work Shift",
                    dayOfWeek: dayName,
                    startTime: sourceShift.startTime || "",
                    endTime: sourceShift.endTime || "",
                    location: sourceShift.location || "",
                    dueDate: "",
                    profileId: sourceShift.profileId || state.activeProfileId || "all",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                })));
                closeModal();
                showToast(`Duplicated onto ${targetDays.length} day${targetDays.length === 1 ? "" : "s"} & synced!`, "success");
            });
        }
    });
}

function openTrelloCardModal(existing = null, boardLists = [], defaultListId = "") {
    const isEdit = Boolean(existing);
    const lists = boardLists.length > 0 ? boardLists : getBoardLists();
    const card = existing || {
        title: "",
        stage: defaultListId || lists[0]?.id || "intake",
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

    const currentStage = resolveProjectListId(card, lists);
    let workingLabels = new Set(Array.isArray(card.labels) ? card.labels : []);
    let workingCover = String(card.coverColor || "");
    let workingChecklist = Array.isArray(card.checklist)
        ? card.checklist.map((c) => ({ title: String(c.title || ""), done: Boolean(c.done) }))
        : [];

    openModal(isEdit ? "📋 Project Card Details" : "📋 New Project Card", `
        <form id="wk-trello-card-form" class="space-y-4">
            <input name="title" required value="${escapeHtml(card.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="Project Name (e.g., 1234 Oak Ave ADU Permit)">

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">List / Stage</label>
                    <select name="stage" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        ${lists.map((l) => `<option value="${escapeHtml(l.id)}" ${currentStage === l.id ? "selected" : ""}>${escapeHtml(l.icon)} ${escapeHtml(l.label)}</option>`).join("")}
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

            <div class="subtle-card p-3 space-y-2.5">
                <div>
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Labels</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${TRELLO_LABELS.map((lb) => `
                            <button type="button" data-card-label="${lb.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer" style="${workingLabels.has(lb.id) ? `background:${lb.color}; color:#fff; border-color:transparent;` : `background:${lb.bg}; color:${lb.color}; border-color:${lb.color}44;`}">
                                ${escapeHtml(lb.label)}
                            </button>
                        `).join("")}
                    </div>
                </div>
                <div class="flex items-center gap-2 pt-1">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Cover:</span>
                    <button type="button" data-card-cover="" class="px-2 py-0.5 rounded-full text-[10px] font-bold btn-secondary ${!workingCover ? "ring-2 ring-teal-400" : ""}">None</button>
                    ${LIST_COLOR_SWATCHES.slice(0, 7).map((hex) => `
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

            bodyEl.querySelectorAll("[data-card-label]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const id = btn.dataset.cardLabel;
                    const lb = TRELLO_LABELS.find((t) => t.id === id);
                    if (workingLabels.has(id)) workingLabels.delete(id);
                    else workingLabels.add(id);
                    if (lb) btn.style.cssText = workingLabels.has(id) ? `background:${lb.color}; color:#fff; border-color:transparent;` : `background:${lb.bg}; color:${lb.color}; border-color:${lb.color}44;`;
                });
            });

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
            bodyEl.querySelector("#wk-trello-card-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const stage = fd.get("stage") || lists[0]?.id || "intake";
                const isLast = stage === lists[lists.length - 1]?.id;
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
            });
        }
    });
}

function openBoardListModal(existingList = null, boardLists = [], onSaved = null) {
    const isEdit = Boolean(existingList);
    const l = existingList || { id: "", label: "", icon: "📌", color: "#6366f1" };
    let pickedColor = l.color || "#6366f1";

    openModal(isEdit ? "Edit Board List" : "Add Custom Board List", `
        <form id="wk-list-form" class="space-y-3.5">
            <div class="grid grid-cols-4 gap-2">
                <input name="icon" value="${escapeHtml(l.icon || "📌")}" class="app-input px-3 py-2 rounded-2xl text-center text-base" placeholder="📌">
                <input name="label" required value="${escapeHtml(l.label || "")}" class="app-input col-span-3 px-3.5 py-2 rounded-2xl text-sm font-semibold" placeholder="List Name (e.g., Structural Review)">
            </div>
            <div>
                <p class="text-[11px] font-semibold muted-text mb-1.5">Accent Color</p>
                <div class="flex flex-wrap gap-2">
                    ${LIST_COLOR_SWATCHES.map((hex) => `<button type="button" data-list-color="${hex}" class="w-7 h-7 rounded-full border-2 ${pickedColor === hex ? "border-white scale-110 ring-2 ring-teal-400" : "border-white/40"}" style="background:${hex};"></button>`).join("")}
                </div>
            </div>
            <div class="flex gap-2 pt-1">
                ${isEdit && boardLists.length > 1 ? `<button type="button" id="wk-list-del-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Delete</button>` : ""}
                <button type="button" id="wk-list-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save List" : "Add List"}</button>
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
                showToast(`Removed list "${l.label}".`, "info");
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
                showToast(isEdit ? "List updated!" : `Added list "${label}"!`, "success");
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

function openWorkScheduleModal(defaultType = "work", existing = null, defaultDay = "Monday") {
    const isEdit = Boolean(existing);
    const s = existing || { scheduleType: defaultType, shiftMode: "office", title: "", dayOfWeek: defaultDay, startTime: "09:00", endTime: "17:00", location: "", dueDate: "" };
    openModal(isEdit ? "Edit Shift / Call" : "Add Work Shift or Meeting", `
        <form id="wk-sched-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="scheduleType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${Object.entries(WORK_SCHEDULE_META).map(([k, m]) => `<option value="${k}" ${s.scheduleType === k ? "selected" : ""}>${m.label}</option>`).join("")}
                </select>
                <select name="shiftMode" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${Object.entries(SHIFT_MODE_STYLES).map(([k, m]) => `<option value="${k}" ${(s.shiftMode || "office") === k ? "selected" : ""}>${m.icon} ${m.label}</option>`).join("")}
                </select>
            </div>
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Studio Hours, Site Walkthrough, Design Review">
            <div class="grid grid-cols-3 gap-2">
                <select name="dayOfWeek" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                    ${WEEKDAYS.map((d) => `<option value="${d}" ${s.dayOfWeek === d ? "selected" : ""}>${d}</option>`).join("")}
                </select>
                <input type="time" name="startTime" value="${escapeHtml(s.startTime || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
                <input type="time" name="endTime" value="${escapeHtml(s.endTime || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="location" value="${escapeHtml(s.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Address, Office, or Zoom Link">
                <input type="date" name="dueDate" value="${escapeHtml(s.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="One-time date (leave blank for weekly shift)">
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = {
                    kind: "schedule",
                    scheduleType: fd.get("scheduleType"),
                    shiftMode: fd.get("shiftMode") || "office",
                    meetingScope: "work",
                    title: fd.get("title").trim(),
                    dayOfWeek: fd.get("dayOfWeek"),
                    startTime: fd.get("startTime") || "",
                    endTime: fd.get("endTime") || "",
                    location: (fd.get("location") || "").trim(),
                    dueDate: fd.get("dueDate") || "",
                    profileId: state.activeProfileId || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", s.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Synced with My Day & Calendar!", "success");
            });
        }
    });
}

function openEditTimeLogModal(item) {
    if (!item) return;
    const modalStart = item.startTime || "09:00";
    const modalEnd = item.endTime || minsToHHMM((parseTimeToMins(modalStart) ?? 540) + (Number(item.durationMins) || 30));
    openModal("Edit Time Entry", `
        <form id="wk-edit-tt-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(item.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">
            <div class="grid grid-cols-2 gap-2">
                <input name="client" value="${escapeHtml(item.client || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client (optional)">
                <input type="number" step="1" min="0" name="hourlyRate" value="${escapeHtml(String(item.hourlyRate || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Rate ($/hr)">
            </div>
            <div class="grid grid-cols-3 gap-2">
                <input type="date" name="dueDate" value="${escapeHtml(item.dueDate || getTodayISO())}" required class="app-input px-2.5 py-2 rounded-2xl text-xs">
                <input type="time" name="startTime" value="${escapeHtml(modalStart)}" required class="app-input px-2.5 py-2 rounded-2xl text-xs font-mono">
                <input type="time" name="endTime" value="${escapeHtml(modalEnd)}" required class="app-input px-2.5 py-2 rounded-2xl text-xs font-mono">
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
                const calc = calcTimeRangeDuration(sT, eT);
                if (!calc.valid) { showToast("End time must differ from start time.", "warning"); return; }
                await updateDoc(householdDocRef(state.householdId, "extras", item.id), {
                    title: fd.get("title").trim(),
                    client: (fd.get("client") || "").trim(),
                    hourlyRate: parseFloat(fd.get("hourlyRate")) || 0,
                    category: fd.get("category") || "Work",
                    dueDate: fd.get("dueDate"),
                    startTime: sT,
                    endTime: eT,
                    overnight: calc.overnight,
                    durationMins: calc.mins,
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

function bindWorkEvents(container, navigate, { timeLogs, weekLogs, weekDays, weekEarnings, boardLists, yearPtoCtx }) {
    container.querySelectorAll("[data-wk-tab], [data-wk-tab-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeWorkTab = btn.dataset.wkTab || btn.dataset.wkTabJump || "timetracker";
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelector("#wk-add-deadline-btn")?.addEventListener("click", () => openWorkDeadlineModal(null));
    container.querySelector("#wk-tab-add-deadline")?.addEventListener("click", () => openWorkDeadlineModal(null));
    container.querySelector("#wk-add-project-btn")?.addEventListener("click", () => openTrelloCardModal(null, boardLists));
    container.querySelector("#wk-add-sched-btn")?.addEventListener("click", () => openWorkScheduleModal("work", null));
    container.querySelector("#wk-tab-add-sched")?.addEventListener("click", () => openWorkScheduleModal("work", null));
    container.querySelector("#wk-add-meeting-btn")?.addEventListener("click", () => openWorkScheduleModal("meeting", null));
    container.querySelector("#wk-add-meeting-btn-2")?.addEventListener("click", () => openWorkScheduleModal("meeting", null));

    container.querySelectorAll("[data-wk-quick-day-shift]").forEach((btn) => {
        btn.addEventListener("click", () => openWorkScheduleModal("work", null, btn.dataset.wkQuickDayShift || "Monday"));
    });

    container.querySelectorAll(".wk-dup-shift").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (item) openDuplicateShiftModal(item);
        });
    });

    // Export PDF & CSV
    container.querySelector("#wk-export-pdf-btn")?.addEventListener("click", () => openExportPdfModal(timeLogs, weekLogs, weekDays));

    container.querySelector("#wk-export-csv-btn")?.addEventListener("click", () => {
        const header = ["Date", "Start", "End", "Duration (hrs)", "Project/Task", "Client", "Phase", "Billable", "Rate ($/hr)", "Amount ($)", "Notes"];
        const rows = weekLogs.map((l) => {
            const hrs = ((Number(l.durationMins) || 0) / 60).toFixed(2);
            const rate = Number(l.hourlyRate) || 0;
            const amt = (l.billable !== false && rate > 0) ? (Number(hrs) * rate).toFixed(2) : "0.00";
            return [l.dueDate || "", l.startTime || "", l.endTime || "", hrs, l.title || "", l.client || "", l.category || "Work", l.billable !== false ? "Yes" : "No", rate, amt, l.notes || ""]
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

    // --- PTO Planner Bindings ---
    const bookPtoSpan = async ({ title, startDate, endDate, ptoDates, ptoCount, totalDaysOff }) => {
        if (!state.householdId || !ptoDates || ptoDates.length === 0) return;
        await addDoc(householdCol(state.householdId, "schoolWork"), {
            kind: "work_pto",
            title: title || `PTO (${formatDateShort(startDate)} → ${formatDateShort(endDate)})`,
            startDate,
            endDate,
            ptoDates,
            ptoCount,
            totalDaysOff,
            profileId: state.activeProfileId || "all",
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        await Promise.all(ptoDates.map((iso) => addDoc(householdCol(state.householdId, "tasks"), {
            title: `🌴 PTO: ${title || "Day Off"}`,
            date: iso,
            time: "",
            category: "Work",
            priority: "low",
            profileId: state.activeProfileId || "all",
            completed: false,
            notes: `Part of ${totalDaysOff}-day break (${formatDateShort(startDate)} → ${formatDateShort(endDate)})`,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        })));
        showToast(`Scheduled ${ptoCount} PTO day${ptoCount === 1 ? "" : "s"} (${totalDaysOff} consecutive days off) to Calendar!`, "success");
    };

    container.querySelectorAll("[data-pto-year]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ptoSelectedYear = Number(btn.dataset.ptoYear) || new Date().getFullYear();
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-pto-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ptoFilterMode = btn.dataset.ptoFilter || "all";
            renderWork(container, navigate, { animate: false });
        });
    });

    const openPtoConfig = () => openPtoSettingsModal(() => renderWork(container, navigate, { animate: false }));
    container.querySelector("#wk-pto-settings-btn")?.addEventListener("click", openPtoConfig);
    container.querySelector("#wk-pto-add-holiday-btn")?.addEventListener("click", openPtoConfig);

    if (yearPtoCtx) {
        const activeRecs = computePtoRecommendations(yearPtoCtx, ptoSelectedYear).filter((r) => {
            if (ptoFilterMode === "short") return r.ptoCount <= 2;
            if (ptoFilterMode === "long") return r.totalDaysOff >= 7;
            if (ptoFilterMode === "clean") return r.conflicts.length === 0;
            return true;
        });

        container.querySelectorAll("[data-pto-book-idx]").forEach((btn) => {
            btn.addEventListener("click", async (e) => {
                const rec = activeRecs[Number(btn.dataset.ptoBookIdx)];
                if (!rec) return;
                const label = rec.anchorHolidays[0]?.name ? `${rec.anchorHolidays[0].name} Bridge` : "PTO Break";
                await bookPtoSpan({ title: label, ...rec });
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            });
        });

        container.querySelector("#wk-pto-sim-start")?.addEventListener("change", (e) => {
            ptoSimStart = e.target.value;
            if (!ptoSimEnd || ptoSimEnd < ptoSimStart) ptoSimEnd = ptoSimStart;
            renderWork(container, navigate, { animate: false });
        });
        container.querySelector("#wk-pto-sim-end")?.addEventListener("change", (e) => {
            ptoSimEnd = e.target.value;
            renderWork(container, navigate, { animate: false });
        });
        container.querySelector("#wk-pto-book-custom-btn")?.addEventListener("click", async () => {
            const sim = evaluateCustomPtoSpan(ptoSimStart, ptoSimEnd, yearPtoCtx);
            if (!sim || sim.ptoCount <= 0) return;
            await bookPtoSpan({ title: "Custom PTO Vacation", ...sim });
            ptoSimStart = "";
            ptoSimEnd = "";
        });
    }

    // --- Fixed Trello Board Bindings (Edge Auto-Scroll + Wheel Scroll + ◀/▶ Move) ---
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
            showToast(`Loaded "${tpl.label}" board lists!`, "success");
            renderWork(container, navigate, { animate: false });
        });
    });

    const openAddList = () => openBoardListModal(null, boardLists, () => renderWork(container, navigate, { animate: false }));
    container.querySelector("#wk-add-list-btn")?.addEventListener("click", openAddList);
    container.querySelector("#wk-board-add-list-col")?.addEventListener("click", openAddList);

    const boardScroller = container.querySelector("#wk-trello-board-scroll");
    if (boardScroller) {
        container.querySelector("#wk-board-scroll-left")?.addEventListener("click", () => {
            boardScroller.scrollBy({ left: -310, behavior: "smooth" });
        });
        container.querySelector("#wk-board-scroll-right")?.addEventListener("click", () => {
            boardScroller.scrollBy({ left: 310, behavior: "smooth" });
        });

        // Smooth horizontal scroll when using mouse wheel over the Trello board
        boardScroller.addEventListener("wheel", (e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && boardScroller.scrollWidth > boardScroller.clientWidth) {
                e.preventDefault();
                boardScroller.scrollLeft += e.deltaY;
            }
        }, { passive: false });

        // Edge auto-scroll while dragging a card left or right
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
        showToast(`Moved to ${destList?.icon || ""} ${destList?.label || "list"}!`, "success");
        requestAnimationFrame(() => {
            const colEl = container.querySelector(`[data-trello-drop-list="${safeCssEscape(targetListId)}"]`);
            colEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        });
    };

    // 1-Tap ◀ / ▶ card buttons
    container.querySelectorAll(".wk-card-shift").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            await moveCardToList(btn.dataset.cardId, btn.dataset.targetList);
        });
    });

    let draggedCardId = null;
    container.querySelectorAll("[data-trello-card-id]").forEach((cardEl) => {
        cardEl.addEventListener("click", (e) => {
            if (Date.now() < suppressCardClickUntil) return;
            if (e.target.closest("button")) return;
            const card = state.schoolWork.find((x) => x.id === cardEl.dataset.trelloCardId);
            if (card) openTrelloCardModal(card, boardLists);
        });
        cardEl.addEventListener("dragstart", (e) => {
            draggedCardId = cardEl.dataset.trelloCardId;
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

    container.querySelectorAll("[data-trello-drop-list]").forEach((col) => {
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
            const targetListId = col.dataset.trelloDropList;
            if (!id || !targetListId) return;
            await moveCardToList(id, targetListId);
        });
    });

    // --- Time Tracker Bindings ---
    const startStopwatchLoop = () => {
        if (ttInterval) clearInterval(ttInterval);
        if (!ttLiveStartTime || ttElapsedSec === 0) ttLiveStartTime = getNowHHMM();
        ttRunning = true;
        ttInterval = setInterval(() => {
            ttElapsedSec++;
            syncLiveStopwatchDom();
        }, 1000);
    };

    container.querySelectorAll(".wk-shift-launch-timer").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const shift = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (!shift) return;
            ttLabelInput = shift.title || "Work Shift";
            ttCategory = shift.shiftMode === "focus" ? "Deep Focus" : shift.shiftMode === "client" ? "Client Call" : "Work";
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
    container.querySelector("#wk-tt-m-date")?.addEventListener("change", (e) => { ttManualDate = e.target.value || getTodayISO(); renderWork(container, navigate, { animate: false }); });
    mStart?.addEventListener("input", (e) => { ttManualStartTime = e.target.value; syncManualDurationPreview(container); });
    mEnd?.addEventListener("input", (e) => { ttManualEndTime = e.target.value; syncManualDurationPreview(container); });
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
    container.querySelectorAll("[data-wk-tt-range]").forEach((btn) => btn.addEventListener("click", () => { ttSelectedDayISO = ""; ttFilterRange = btn.dataset.wkTtRange; renderWork(container, navigate, { animate: false }); }));
    container.querySelector("#wk-tt-filter-cat")?.addEventListener("change", (e) => { ttFilterCat = e.target.value; renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-tt-search")?.addEventListener("input", (e) => { ttHistorySearch = e.target.value; renderWork(container, navigate, { animate: false }); });

    const saveTimeSession = async (mins, { dateISO = getTodayISO(), startTime = "", endTime = "", overnight = false, notes = "", anchorEl = null } = {}) => {
        if (!mins || mins <= 0 || !state.householdId) return;
        const title = (ttLabelInput || "").trim() || `${ttCategory} Session`;
        await addDoc(householdCol(state.householdId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: ttCategory,
            client: (ttClientInput || "").trim(),
            hourlyRate: parseFloat(ttHourlyRateInput) || 0,
            durationMins: mins,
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
        showToast(`Logged ${fmtDurationHuman(mins)} for "${title}"!`, "success");
    };

    container.querySelector("#wk-tt-start-btn")?.addEventListener("click", () => {
        if (ttRunning) { clearInterval(ttInterval); ttInterval = null; ttRunning = false; }
        else startStopwatchLoop();
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-stop-btn")?.addEventListener("click", async (e) => {
        if (ttElapsedSec <= 0) return;
        clearInterval(ttInterval); ttInterval = null; ttRunning = false;
        const mins = Math.max(1, Math.round(ttElapsedSec / 60));
        const endHHMM = getNowHHMM();
        const startHHMM = ttLiveStartTime || minsToHHMM((parseTimeToMins(endHHMM) ?? 0) - mins);
        const calc = calcTimeRangeDuration(startHHMM, endHHMM);
        ttElapsedSec = 0; ttLiveStartTime = "";
        await saveTimeSession(mins, { dateISO: getTodayISO(), startTime: startHHMM, endTime: endHHMM, overnight: calc.overnight, anchorEl: e.currentTarget });
        ttLabelInput = "";
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-reset-btn")?.addEventListener("click", () => {
        clearInterval(ttInterval); ttInterval = null; ttRunning = false; ttElapsedSec = 0; ttLiveStartTime = "";
        renderWork(container, navigate, { animate: false });
    });

    container.querySelector("#wk-tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const sT = String(fd.get("startTime") || "");
        const eT = String(fd.get("endTime") || "");
        const calc = calcTimeRangeDuration(sT, eT);
        if (!calc.valid) { showToast("End time must differ from start time.", "warning"); return; }
        await saveTimeSession(calc.mins, { dateISO: String(fd.get("date") || getTodayISO()), startTime: sT, endTime: eT, overnight: calc.overnight, notes: String(fd.get("notes") || ""), anchorEl: e.target.querySelector('button[type="submit"]') });
        ttManualStartTime = eT;
        ttManualEndTime = minsToHHMM((parseTimeToMins(eT) ?? 540) + 60);
        ttManualNotes = "";
        renderWork(container, navigate, { animate: false });
    });

    container.querySelectorAll(".wk-tt-resume").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        if (!item) return;
        ttLabelInput = item.title || "";
        ttClientInput = item.client || "";
        ttHourlyRateInput = item.hourlyRate ? String(item.hourlyRate) : "";
        if (TIME_CATEGORIES.includes(item.category)) ttCategory = item.category;
        ttBillable = item.billable !== false;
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
        if (item) openWorkScheduleModal(item.scheduleType || "work", item);
    }));
    container.querySelectorAll(".wk-del-sw").forEach((btn) => btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        const ok = await confirmDeleteModal({ title: "Delete work item?", itemName: item?.title || "Work item" });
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
