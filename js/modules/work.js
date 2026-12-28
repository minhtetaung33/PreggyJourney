// ============================================================================
// NestKnot — Work, Focus & Freelance Studio (Standalone)
// Exports: renderWork(container, navigate, options), cleanupWorkTimers()
// Individual & Freelancer Modes • Moved Monograph Time Tracker • Animated Desk Buddy
// Kanban / List Projects • Shifts & Meetings • 1-Tap Log Earnings -> Money
// Live-Synced with My Day & Calendar via state.schoolWork (Zero Duplicates)
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateCol,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import {
    state,
    filterByActiveProfile,
    setActiveProfile,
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
let activeWorkTab = "timetracker"; // 'timetracker' | 'deadlines' | 'projects' | 'schedule' | 'gear'
let workMode = "individual";       // 'individual' | 'freelance'
let projectViewMode = "kanban";    // 'kanban' | 'list'
let showCompletedDeadlines = true;

// --- Moved Monograph Time Tracker State (Reads same state.extras records!) ---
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

const PROJECT_STAGES = [
    { id: "backlog",     label: "Backlog",     icon: "🗂️", color: "#94a3b8" },
    { id: "in_progress", label: "In Progress", icon: "⚡", color: "#6366f1" },
    { id: "waiting",     label: "Waiting",     icon: "⏳", color: "#f59e0b" },
    { id: "done",        label: "Done",        icon: "✨", color: "#10b981" }
];

const WORK_SCHEDULE_META = {
    work:    { label: "Work Shift",      kwIcon: "work",   color: "#0d9488" },
    meeting: { label: "Work / Client Call", kwIcon: "family", color: "#6366f1" }
};

// ============================================================================
// CLEANUP & HELPERS
// ============================================================================

export function cleanupWorkTimers() {
    if (ttInterval) {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
    }
}

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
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

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderWork(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;

    // Handle exact deep-link jumps from Alerts, Search, My Day & Calendar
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
    const workSchedule = allSW.filter(isWorkScheduleBlock);
    const gearItems = allSW.filter((i) => i.kind === "work_gear");
    const workGoals = allSW.filter((i) => i.kind === "work_goal");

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
    const activeProjects = projects.filter((p) => (p.stage || "backlog") !== "done" && !p.completed);

    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <style>
            @keyframes wkBuddyTyping {
                0%, 100% { transform: translateY(0) rotate(-2deg); }
                50%      { transform: translateY(-3px) rotate(2deg); }
            }
            @keyframes wkBuddyIdle {
                0%, 100% { transform: translateY(0); }
                50%      { transform: translateY(-2.5px); }
            }
            .wk-buddy-typing { animation: wkBuddyTyping 1.15s ease-in-out infinite; }
            .wk-buddy-idle   { animation: wkBuddyIdle 3.5s ease-in-out infinite; }
            .tt-cat-chip {
                transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.18s ease, border-color 0.18s ease;
            }
            .tt-cat-chip:hover  { transform: translateY(-1px) scale(1.02); }
            .tt-cat-chip:active { transform: scale(0.95); }
            .tt-day-col { transition: transform 0.22s ease, border-color 0.2s ease; }
            .tt-day-col:hover { transform: translateY(-2px); }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. HERO BANNER WITH INDIVIDUAL / FREELANCER SWITCHER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(13,148,136,0.18), rgba(99,102,241,0.14), rgba(56,189,248,0.10));">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                        ${renderKawaiiDeskBuddy(ttRunning)}
                        <div class="min-w-0 space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                                    💼 ${workMode === "freelance" ? "Freelancer &amp; Independent Studio" : "Personal Work &amp; Focus Studio"}
                                </span>
                                ${ttRunning ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">● Clocked In</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">⇄ Synced to My Day &amp; Calendar</span>
                            </div>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s Work Studio` : "Work &amp; Focus Studio"}
                            </h1>
                            <p class="text-xs sm:text-sm muted-text">
                                ${workMode === "freelance"
                                    ? "Track billable hours, clients, hourly rates, copyable invoice summaries, projects &amp; log earnings straight to Money."
                                    : "Your cozy command center for Time Tracker, deadlines, Kanban projects, work shifts, meetings &amp; career goals."
                                }
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        <button type="button" id="wk-add-sched-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Shift / Call</button>
                        <button type="button" id="wk-add-deadline-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Deadline</button>
                    </div>
                </div>

                <!-- Mode Switcher (Individual vs. Freelancer / Independent) -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-wk-mode="individual" class="px-3.5 py-1 rounded-full text-[11px] font-extrabold ${workMode === "individual" ? "btn-primary" : "muted-text"}">
                            👤 Individual
                        </button>
                        <button type="button" data-wk-mode="freelance" class="px-3.5 py-1 rounded-full text-[11px] font-extrabold ${workMode === "freelance" ? "btn-primary" : "muted-text"}">
                            ✨ Freelancer / Independent
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                        ${workMode === "freelance" ? `
                            <button type="button" id="wk-copy-invoice-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">📋 Copy Invoice Summary</button>
                        ` : ""}
                        <button type="button" id="wk-export-csv-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">⬇ Export CSV</button>
                        ${(workMode === "freelance" && weekEarnings > 0 && canEditModule("finance")) ? `
                            <button type="button" id="wk-log-income-btn" class="px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 cursor-pointer">
                                🐷 Log ${formatCurrency(weekEarnings)} → Money
                            </button>
                        ` : ""}
                    </div>
                </div>
            </section>

            <!-- 2. 4 KPI BENTO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 1;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Week Hours</span>
                    <p class="font-display text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-300">${fmtDecimalHours(weekTotalMins)}</p>
                    <p class="text-[11px] muted-text">Today: ${fmtDurationHuman(todayMins)}</p>
                </button>

                ${workMode === "freelance" ? `
                    <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Week Earnings</span>
                        <p class="font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-300 truncate">${formatCurrency(weekEarnings)}</p>
                        <p class="text-[11px] muted-text">${fmtDecimalHours(weekBillableMins)} billable</p>
                    </button>
                ` : `
                    <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Billable / Tracked</span>
                        <p class="font-display text-2xl font-extrabold tabular-nums">${fmtDecimalHours(weekBillableMins)}</p>
                        <p class="text-[11px] muted-text">${weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0}% of week</p>
                    </button>
                `}

                <button type="button" data-wk-tab-jump="deadlines" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Open Deadlines</span>
                    <p class="font-display text-2xl font-extrabold">${openDeadlines.length}</p>
                    <p class="text-[11px] muted-text">${deadlines.length - openDeadlines.length} completed</p>
                </button>

                <button type="button" data-wk-tab-jump="projects" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Active Projects</span>
                    <p class="font-display text-2xl font-extrabold">${activeProjects.length}</p>
                    <p class="text-[11px] muted-text">${projects.length} total on board</p>
                </button>
            </section>

            <!-- 3. SUBTAB BAR -->
            <div class="subtab-bar">
                <button type="button" data-wk-tab="timetracker" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "timetracker" ? "active font-bold" : ""}">
                    <span>⏱️ Time Tracker (${weekLogs.length})</span>
                </button>
                <button type="button" data-wk-tab="deadlines" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "deadlines" ? "active font-bold" : ""}">
                    <span>✅ Deadlines (${openDeadlines.length})</span>
                </button>
                <button type="button" data-wk-tab="projects" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "projects" ? "active font-bold" : ""}">
                    <span>🗂️ Projects (${projects.length})</span>
                </button>
                <button type="button" data-wk-tab="schedule" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "schedule" ? "active font-bold" : ""}">
                    <span>📅 Shifts &amp; Calls (${workSchedule.length})</span>
                </button>
                <button type="button" data-wk-tab="gear" class="subtab-btn inline-flex items-center gap-1.5 ${activeWorkTab === "gear" ? "active font-bold" : ""}">
                    <span>🎯 Goals &amp; Gear</span>
                </button>
            </div>

            <!-- 4. ACTIVE WORKSPACE -->
            <section id="work-workspace">
                ${activeWorkTab === "timetracker"
                    ? renderTimeTrackerTab(timeLogs, weekDays, weekLogs)
                    : activeWorkTab === "deadlines"
                        ? renderDeadlinesTab(deadlines)
                        : activeWorkTab === "projects"
                            ? renderProjectsTab(projects, timeLogs)
                            : activeWorkTab === "schedule"
                                ? renderWorkScheduleTab(workSchedule)
                                : renderGoalsAndGearTab(workGoals, gearItems)
                }
            </section>
        </div>
    `;

    bindWorkEvents(container, navigate, { timeLogs, weekLogs, weekDays, weekEarnings });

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
// TAB 1: MONOGRAPH TIME TRACKER (MOVED FROM MORE MODULES)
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
            <!-- Mon–Sun Monograph Bar Chart -->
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
                <!-- Left Column: Live Stopwatch + Exact Start/End Entry -->
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                    <div class="space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <label for="wk-tt-label" class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Project / Task Name</label>
                            <button type="button" id="wk-tt-billable-toggle" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold border cursor-pointer ${ttBillable ? "bg-emerald-500/18 border-emerald-400/45 text-emerald-600 dark:text-emerald-300" : "subtle-card muted-text"}">
                                ${ttBillable ? "● Billable" : "○ Non-Billable"}
                            </button>
                        </div>
                        <input id="wk-tt-label" value="${escapeHtml(ttLabelInput)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold" placeholder="e.g., Floor Plan Review, Client Call, Design Sprint">

                        ${workMode === "freelance" ? `
                            <div class="grid grid-cols-2 gap-2">
                                <input id="wk-tt-client" value="${escapeHtml(ttClientInput)}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client Name (optional)">
                                <input type="number" step="1" min="0" id="wk-tt-rate" value="${escapeHtml(ttHourlyRateInput)}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Hourly Rate ($/hr)">
                            </div>
                        ` : ""}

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

                    <!-- Live Stopwatch Card -->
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

                    <!-- Manual Exact Start/End Log -->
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

                <!-- Right Column: Session Ledger -->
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
// TAB 2: WORK DEADLINES & DELIVERABLES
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

// ============================================================================
// TAB 3: WORK PROJECTS (KANBAN BOARD & LIST VIEW)
// ============================================================================

function renderProjectsTab(projects, timeLogs) {
    const hoursForProject = (projTitle) => {
        const key = String(projTitle || "").trim().toLowerCase();
        if (!key) return 0;
        return timeLogs
            .filter((l) => `${l.title || ""} ${l.client || ""}`.toLowerCase().includes(key))
            .reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    };

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                    <button type="button" data-wk-proj-view="kanban" class="px-3 py-1 rounded-full text-[11px] font-bold ${projectViewMode === "kanban" ? "btn-primary" : "muted-text"}">Kanban Board</button>
                    <button type="button" data-wk-proj-view="list" class="px-3 py-1 rounded-full text-[11px] font-bold ${projectViewMode === "list" ? "btn-primary" : "muted-text"}">List View</button>
                </div>
                <button type="button" id="wk-add-project-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ New Project</button>
            </div>

            ${projectViewMode === "kanban" ? `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-stretch">
                    ${PROJECT_STAGES.map((st) => {
                        const stageItems = projects.filter((p) => (p.stage || (p.completed ? "done" : "backlog")) === st.id);
                        return `
                            <div class="subtle-card rounded-3xl p-3.5 space-y-2.5 min-h-[200px]">
                                <div class="flex items-center justify-between pb-1.5 border-b app-border">
                                    <span class="text-xs font-extrabold">${st.icon} ${st.label}</span>
                                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${stageItems.length}</span>
                                </div>
                                ${stageItems.length === 0 ? `<p class="text-[11px] muted-text italic text-center py-6">No items</p>` : stageItems.map((p) => {
                                    const mins = hoursForProject(p.title);
                                    return `
                                        <div data-work-card="${escapeHtml(p.id)}" class="p-3 rounded-2xl bg-white/80 dark:bg-slate-900/70 border app-border space-y-2" style="border-left: 3px solid ${st.color};">
                                            <div class="flex items-start justify-between gap-1">
                                                <p class="font-bold text-xs sm:text-sm break-words">${escapeHtml(p.title)}</p>
                                                <button type="button" class="wk-edit-project icon-btn w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0" data-wk-id="${escapeHtml(p.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                            </div>
                                            ${p.client ? `<p class="text-[10.5px] muted-text">🏷️ ${escapeHtml(p.client)}</p>` : ""}
                                            ${mins > 0 ? `<p class="text-[10.5px] font-mono font-bold text-teal-600 dark:text-teal-300">⏱️ ${fmtDecimalHours(mins)} logged</p>` : ""}
                                            <select data-wk-proj-stage="${escapeHtml(p.id)}" class="app-input w-full px-2 py-1 rounded-xl text-[10.5px] font-bold">
                                                ${PROJECT_STAGES.map((opt) => `<option value="${opt.id}" ${st.id === opt.id ? "selected" : ""}>${opt.icon} ${opt.label}</option>`).join("")}
                                            </select>
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        `;
                    }).join("")}
                </div>
            ` : `
                <div class="surface-card rounded-3xl p-4 space-y-2.5">
                    ${projects.length === 0 ? `<p class="text-xs muted-text text-center py-6">No work projects yet.</p>` : projects.map((p) => {
                        const st = PROJECT_STAGES.find((s) => s.id === (p.stage || (p.completed ? "done" : "backlog"))) || PROJECT_STAGES[0];
                        return `
                            <div data-work-card="${escapeHtml(p.id)}" class="subtle-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(p.title)}</p>
                                    <p class="text-[11px] muted-text">${st.icon} ${st.label}${p.client ? ` • ${escapeHtml(p.client)}` : ""}${p.dueDate ? ` • Due ${escapeHtml(formatDateShort(p.dueDate))}` : ""}</p>
                                </div>
                                <div class="flex items-center gap-1.5">
                                    <button type="button" class="wk-edit-project icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(p.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    <button type="button" class="wk-del-sw icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(p.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// TAB 4: WORK SHIFTS & MEETINGS (CLICKABLE MAPS / ZOOM LINKS)
// ============================================================================

function renderWorkScheduleTab(scheduleItems) {
    const meetings = scheduleItems.filter((s) => s.scheduleType === "meeting");
    const shifts = scheduleItems.filter((s) => s.scheduleType !== "meeting");

    return `
        <div class="space-y-6">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">📅 Weekly Work Shifts &amp; Focus Blocks</h2>
                        <p class="text-xs muted-text">Automatically mirrored into My Day &amp; Calendar on matching weekdays.</p>
                    </div>
                    <button type="button" id="wk-tab-add-sched" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Shift</button>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5">
                    ${WEEKDAYS.map((day) => {
                        const blocks = shifts.filter((b) => b.dayOfWeek === day).sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
                        return `
                            <div class="subtle-card p-3 space-y-2 min-h-[140px]">
                                <p class="text-xs font-extrabold uppercase muted-text pb-1 border-b app-border">${day.slice(0, 3)}</p>
                                ${blocks.length === 0 ? `<p class="text-[11px] muted-text italic">Free</p>` : blocks.map((b) => `
                                    <div data-work-card="${escapeHtml(b.id)}" class="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border app-border text-xs space-y-1" style="border-left: 3px solid #0d9488;">
                                        <div class="flex items-start justify-between gap-1">
                                            <p class="font-bold break-words">${escapeHtml(b.title)}</p>
                                            <button type="button" class="wk-edit-sched icon-btn w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" data-wk-id="${escapeHtml(b.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                        </div>
                                        ${b.startTime ? `<p class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}</p>` : ""}
                                        ${b.location ? `<div class="text-[10px]">${renderLocationLinkHtml(b.location)}</div>` : ""}
                                    </div>
                                `).join("")}
                            </div>
                        `;
                    }).join("")}
                </div>
            </section>

            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-base">📞 Work &amp; Client Meetings</h2>
                    <button type="button" id="wk-add-meeting-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add Meeting</button>
                </div>
                ${meetings.length === 0 ? `<p class="text-xs muted-text">No work or client meetings added yet.</p>` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        ${meetings.map((m) => `
                            <div data-work-card="${escapeHtml(m.id)}" class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(m.title)}</p>
                                    <p class="text-xs muted-text">${m.dueDate ? escapeHtml(formatDateShort(m.dueDate)) : escapeHtml(m.dayOfWeek || "")}${m.startTime ? ` at ${escapeHtml(formatTime12h(m.startTime))}` : ""}</p>
                                    ${m.location ? `<div class="text-xs mt-1">${renderLocationLinkHtml(m.location)}</div>` : ""}
                                </div>
                                <div class="flex gap-1 flex-shrink-0">
                                    <button type="button" class="wk-edit-sched icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(m.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    <button type="button" class="wk-del-sw icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(m.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 5: CAREER GOALS & DESK GEAR
// ============================================================================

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
                    <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add tool or gear (e.g., Monitor Arm, Sketchbook, Renew License)...">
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
// MODALS
// ============================================================================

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
                const payload = {
                    kind: "work_deadline",
                    title: fd.get("title").trim(),
                    client: (fd.get("client") || "").trim(),
                    subject: (fd.get("client") || "").trim(),
                    dueDate: fd.get("dueDate"),
                    profileId: fd.get("profileId") || "all",
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", d.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, completed: false, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast(isEdit ? "Deadline updated!" : "Added & synced with My Day & Calendar!", "success");
            });
        }
    });
}

function openWorkProjectModal(existing = null) {
    const isEdit = Boolean(existing);
    const p = existing || { title: "", client: "", stage: "backlog", dueDate: "", notes: "" };
    openModal(isEdit ? "Edit Work Project" : "New Work Project", `
        <form id="wk-proj-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(p.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Project Name">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="client" value="${escapeHtml(p.client || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client / Tag (optional)">
                <select name="stage" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${PROJECT_STAGES.map((st) => `<option value="${st.id}" ${(p.stage || "backlog") === st.id ? "selected" : ""}>${st.icon} ${st.label}</option>`).join("")}
                </select>
            </div>
            <input type="date" name="dueDate" value="${escapeHtml(p.dueDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Scope, milestones, or links...">${escapeHtml(p.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Project"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-proj-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const stage = fd.get("stage") || "backlog";
                const payload = {
                    kind: "work_project",
                    title: fd.get("title").trim(),
                    client: (fd.get("client") || "").trim(),
                    stage,
                    completed: stage === "done",
                    dueDate: fd.get("dueDate") || "",
                    notes: (fd.get("notes") || "").trim(),
                    profileId: state.activeProfileId || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", p.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast(isEdit ? "Project updated!" : "Project added to board!", "success");
            });
        }
    });
}

function openWorkScheduleModal(defaultType = "work", existing = null) {
    const isEdit = Boolean(existing);
    const s = existing || { scheduleType: defaultType, title: "", dayOfWeek: "Monday", startTime: "09:00", endTime: "17:00", location: "", dueDate: "" };
    openModal(isEdit ? "Edit Shift / Call" : "Add Work Shift or Meeting", `
        <form id="wk-sched-form" class="space-y-3">
            <select name="scheduleType" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                ${Object.entries(WORK_SCHEDULE_META).map(([k, m]) => `<option value="${k}" ${s.scheduleType === k ? "selected" : ""}>${m.label}</option>`).join("")}
            </select>
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Office Hours, Design Review Call">
            <div class="grid grid-cols-3 gap-2">
                <select name="dayOfWeek" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                    ${WEEKDAYS.map((d) => `<option value="${d}" ${s.dayOfWeek === d ? "selected" : ""}>${d}</option>`).join("")}
                </select>
                <input type="time" name="startTime" value="${escapeHtml(s.startTime || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
                <input type="time" name="endTime" value="${escapeHtml(s.endTime || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="location" value="${escapeHtml(s.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Address, Office, or Zoom Link">
                <input type="date" name="dueDate" value="${escapeHtml(s.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="One-time date (optional)">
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
                if (!calc.valid) {
                    showToast("End time must differ from start time.", "warning");
                    return;
                }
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

function bindWorkEvents(container, navigate, { weekLogs, weekDays, weekEarnings }) {
    container.querySelectorAll("[data-wk-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            workMode = btn.dataset.wkMode || "individual";
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-wk-tab], [data-wk-tab-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeWorkTab = btn.dataset.wkTab || btn.dataset.wkTabJump || "timetracker";
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelector("#wk-add-deadline-btn")?.addEventListener("click", () => openWorkDeadlineModal(null));
    container.querySelector("#wk-tab-add-deadline")?.addEventListener("click", () => openWorkDeadlineModal(null));
    container.querySelector("#wk-add-project-btn")?.addEventListener("click", () => openWorkProjectModal(null));
    container.querySelector("#wk-add-sched-btn")?.addEventListener("click", () => openWorkScheduleModal("work", null));
    container.querySelector("#wk-tab-add-sched")?.addEventListener("click", () => openWorkScheduleModal("work", null));
    container.querySelector("#wk-add-meeting-btn")?.addEventListener("click", () => openWorkScheduleModal("meeting", null));

    // Export CSV Timesheet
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

    // Copy Freelance Invoice Summary
    container.querySelector("#wk-copy-invoice-btn")?.addEventListener("click", async () => {
        const billable = weekLogs.filter((l) => l.billable !== false);
        const lines = [`Timesheet Summary (${formatWeekSpanLabel(weekDays)})`, ""];
        billable.forEach((l) => {
            const hrs = ((Number(l.durationMins) || 0) / 60).toFixed(2);
            const rate = Number(l.hourlyRate) || 0;
            const amt = rate > 0 ? ` — ${formatCurrency(Number(hrs) * rate)}` : "";
            lines.push(`• ${l.dueDate}: ${l.title}${l.client ? ` [${l.client}]` : ""} (${hrs}h)${amt}`);
        });
        lines.push("", `Total Billable Earnings: ${formatCurrency(weekEarnings)}`);
        try {
            await navigator.clipboard.writeText(lines.join("\n"));
            showToast("Copied invoice summary to clipboard!", "success");
        } catch (_) {
            showToast("Could not access clipboard.", "warning");
        }
    });

    // 1-Tap Log Earnings -> Money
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

    // Time Tracker Bindings
    container.querySelector("#wk-tt-label")?.addEventListener("input", (e) => { ttLabelInput = e.target.value; });
    container.querySelector("#wk-tt-client")?.addEventListener("input", (e) => { ttClientInput = e.target.value; });
    container.querySelector("#wk-tt-rate")?.addEventListener("input", (e) => { ttHourlyRateInput = e.target.value; });
    container.querySelector("#wk-tt-billable-toggle")?.addEventListener("click", () => {
        ttBillable = !ttBillable;
        renderWork(container, navigate, { animate: false });
    });
    container.querySelectorAll("[data-wk-tt-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            ttCategory = btn.dataset.wkTtCat || "Work";
            renderWork(container, navigate, { animate: false });
        });
    });
    container.querySelector("#wk-tt-week-prev")?.addEventListener("click", () => { ttWeekOffset--; ttSelectedDayISO = ""; renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-tt-week-today")?.addEventListener("click", () => { ttWeekOffset = 0; ttSelectedDayISO = ""; ttManualDate = getTodayISO(); renderWork(container, navigate, { animate: false }); });
    container.querySelector("#wk-tt-week-next")?.addEventListener("click", () => { ttWeekOffset++; ttSelectedDayISO = ""; renderWork(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-wk-tt-day-col]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const iso = btn.dataset.wkTtDayCol;
            ttManualDate = iso;
            ttSelectedDayISO = ttSelectedDayISO === iso ? "" : iso;
            renderWork(container, navigate, { animate: false });
        });
    });
    container.querySelector("#wk-tt-clear-day")?.addEventListener("click", () => { ttSelectedDayISO = ""; renderWork(container, navigate, { animate: false }); });

    const mStart = container.querySelector("#wk-tt-m-start");
    const mEnd = container.querySelector("#wk-tt-m-end");
    container.querySelector("#wk-tt-m-date")?.addEventListener("change", (e) => { ttManualDate = e.target.value || getTodayISO(); renderWork(container, navigate, { animate: false }); });
    mStart?.addEventListener("input", (e) => { ttManualStartTime = e.target.value; syncManualDurationPreview(container); });
    mEnd?.addEventListener("input", (e) => { ttManualEndTime = e.target.value; syncManualDurationPreview(container); });
    container.querySelector("#wk-tt-m-notes")?.addEventListener("input", (e) => { ttManualNotes = e.target.value; });
    container.querySelectorAll("[data-wk-tt-qdate]").forEach((btn) => {
        btn.addEventListener("click", () => { ttManualDate = btn.dataset.wkTtQdate; renderWork(container, navigate, { animate: false }); });
    });
    container.querySelectorAll("[data-wk-tt-span]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const span = parseInt(btn.dataset.wkTtSpan, 10) || 60;
            const sM = parseTimeToMins(ttManualStartTime) ?? 540;
            ttManualStartTime = minsToHHMM(sM);
            ttManualEndTime = minsToHHMM(sM + span);
            if (mStart) mStart.value = ttManualStartTime;
            if (mEnd) mEnd.value = ttManualEndTime;
            syncManualDurationPreview(container);
        });
    });
    container.querySelectorAll("[data-wk-tt-range]").forEach((btn) => {
        btn.addEventListener("click", () => { ttSelectedDayISO = ""; ttFilterRange = btn.dataset.wkTtRange; renderWork(container, navigate, { animate: false }); });
    });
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

    const startStopwatchLoop = () => {
        if (ttInterval) clearInterval(ttInterval);
        if (!ttLiveStartTime || ttElapsedSec === 0) ttLiveStartTime = getNowHHMM();
        ttRunning = true;
        ttInterval = setInterval(() => {
            ttElapsedSec++;
            syncLiveStopwatchDom();
        }, 1000);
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

    container.querySelectorAll(".wk-tt-resume").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (!item) return;
            ttLabelInput = item.title || "";
            ttClientInput = item.client || "";
            ttHourlyRateInput = item.hourlyRate ? String(item.hourlyRate) : "";
            if (TIME_CATEGORIES.includes(item.category)) ttCategory = item.category;
            ttBillable = item.billable !== false;
            if (!ttRunning) startStopwatchLoop();
            renderWork(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll(".wk-tt-edit").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (item) openEditTimeLogModal(item);
        });
    });

    container.querySelectorAll(".wk-tt-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            const ok = await confirmDeleteModal({ title: "Delete time entry?", itemName: item?.title || "Session" });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.exId));
            showToast("Time entry removed.", "info");
        });
    });

    // Deadlines / Projects / Schedule / Goals / Gear
    container.querySelector("#wk-show-completed")?.addEventListener("change", (e) => { showCompletedDeadlines = e.target.checked; renderWork(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-wk-proj-view]").forEach((btn) => {
        btn.addEventListener("click", () => { projectViewMode = btn.dataset.wkProjView; renderWork(container, navigate, { animate: false }); });
    });
    container.querySelectorAll("[data-wk-proj-stage]").forEach((sel) => {
        sel.addEventListener("change", async () => {
            if (!state.householdId) return;
            const stage = sel.value;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", sel.dataset.wkProjStage), { stage, completed: stage === "done", updatedAt: serverTimestamp() });
        });
    });

    container.querySelectorAll(".wk-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            if (!state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", cb.dataset.wkId), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    container.querySelectorAll(".wk-edit-deadline").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openWorkDeadlineModal(item);
    }));
    container.querySelectorAll(".wk-edit-project").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openWorkProjectModal(item);
    }));
    container.querySelectorAll(".wk-edit-sched").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openWorkScheduleModal(item.scheduleType || "work", item);
    }));
    container.querySelectorAll(".wk-del-sw").forEach((btn) => btn.addEventListener("click", async () => {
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

    container.querySelectorAll(".wk-goal-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            if (!state.householdId) return;
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", sl.dataset.wkId), { progress: val, completed: val >= 100 });
        });
    });

    container.querySelector("#wk-gear-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.householdId) return;
        const title = new FormData(e.target).get("title").trim();
        if (!title) return;
        await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "work_gear", title, completed: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
        e.target.reset();
    });
}
