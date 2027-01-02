// ============================================================================
// NestKnot — My Day & Calendar Planner
// Exports: renderMyDay, renderCalendar
// Live NestVaca Trips & Booki Sync • Home & Vehicle Sync • Celebrations Studio
// Semester-Bounded Classes • Private & Team Work Sync • Hourly Timeline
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
    TASK_CATEGORIES,
    REMINDER_TYPES
} from "../data-catalog.js";

import {
    state,
    filterByActiveProfile,
    getProfileById,
    resolveSchoolWorkDocRef,
    setPendingDeepLink,
    consumePendingDeepLink,
    highlightTargetElement,
    renderLocationLinkHtml,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatDateShort,
    formatTime12h,
    formatCurrency,
    getDaysFromToday,
    getNextAnnualDate,
    escapeHtml
} from "../state.js";

import {
    getOverdueTasks,
    recordMedicationCompletion,
    evaluateCustomRules
} from "../rules-engine.js";

import {
    getTripDaysForISO,
    getTripBookingsForISO,
    parseTripEventTime24h
} from "../nestvaca-bridge.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    renderProfileSelectOptions,
    openNestVacaDeepLink,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../avatars.js";

import {
    isAppointmentTask,
    getAppointmentTypeLabel,
    renderAppointmentFormFields,
    bindAppointmentFormFields,
    extractAppointmentFormData,
    renderAppointmentDetailsSnippet,
    openAppointmentWrapUpModal
} from "../appointments.js";

import {
    resolveLifeStage,
    resolveMealPlanSlot
} from "../life-stage.js";

import {
    CELEBRATION_TYPE_IDS,
    isCelebrationReminder,
    getCelebrationIcon,
    getCelebrationPhase,
    hasActiveCelebrationWindow,
    resolveCelebrationCoverVisual,
    getCelebrationLabelsCatalog,
    getAllCelebrations,
    getCelebrationSummaryForYear,
    cleanupCelebrationsTimers,
    renderCelebrationsTab,
    bindCelebrationsTabEvents,
    launchCelebrationTakeover,
    openCelebrationStudioModal,
    openCelebrationEditorModal
} from "./celebrations.js";

import { advanceByFrequency } from "./home-manager.js";

let myDayDateISO = getTodayISO();
let myDayCategoryFilter = "all";
let myDayPriorityFilter = "all";
let myDayShowCompleted = true;
let myDayVacaCollapsed = false;

let calendarMode = "month"; // 'month' | 'week' | 'day' | 'celebrations' | 'reminders'
let calendarCursorDate = new Date();
let calendarSelectedISO = getTodayISO();
let reminderTypeFilter = "all";

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const TIMELINE_START_HOUR = 6;
const TIMELINE_END_HOUR = 22;
const TIMELINE_HOURS = Array.from(
    { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
    (_, i) => i + TIMELINE_START_HOUR
);

const DURATION_PRESETS = [
    { label: "+15m",  mins: 15 },
    { label: "+30m",  mins: 30 },
    { label: "+45m",  mins: 45 },
    { label: "+1h",   mins: 60 },
    { label: "+1.5h", mins: 90 },
    { label: "+2h",   mins: 120 }
];

const MYDAY_MEAL_SLOTS = [
    { key: "breakfast", label: "Breakfast", short: "Bfast" },
    { key: "snackAM",   label: "AM Snack",  short: "AM" },
    { key: "lunch",     label: "Lunch",     short: "Lunch" },
    { key: "snackPM",   label: "PM Snack",  short: "PM" },
    { key: "dinner",    label: "Dinner",    short: "Dinner" }
];

const PRIORITY_META = {
    high:   { label: "High",   icon: "🔥", badge: "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30" },
    medium: { label: "Medium", icon: "✨", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
    low:    { label: "Low",    icon: "🌿", badge: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30" }
};

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function getWeekdayNameForISO(isoStr) {
    if (!isoStr || isoStr.length < 10) return "";
    const d = new Date(`${isoStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return "";
    return WEEKDAY_NAMES[d.getDay()] || "";
}

function getCelebrationsForISO(isoStr) {
    if (!isoStr || isoStr.length < 10) return [];
    const target = isoStr.slice(0, 10);
    const md = target.slice(5, 10);
    return getAllCelebrations({ respectProfileFilter: true }).filter((c) => {
        if ((c.recurring || "once") === "yearly") {
            return String(c.originDate || c.date || "").slice(5, 10) === md;
        }
        return String(c.originDate || c.date || "").slice(0, 10) === target;
    });
}

// ============================================================================
// NESTVACA LIVE-MIRRORING HELPERS (MY DAY & CALENDAR)
// ============================================================================

function formatTripStopTimeLabel(ev) {
    if (!ev) return "";
    const parsed = parseTripEventTime24h(ev);
    if (parsed.start) {
        return parsed.end ? `${formatTime12h(parsed.start)} – ${formatTime12h(parsed.end)}` : formatTime12h(parsed.start);
    }
    return String(ev.time || "").trim();
}

function renderMyDayNestVacaSection(isoDate, dayTripMatches, dayTripBookings, boxAnim) {
    if (dayTripMatches.length === 0 && dayTripBookings.length === 0) return "";

    const matchedTripIds = new Set(dayTripMatches.map((m) => m.trip.id));
    const standaloneBookings = dayTripBookings.filter((b) => !matchedTripIds.has(b.trip.id));
    const totalStops = dayTripMatches.reduce((sum, m) => sum + (m.trip.locked ? 0 : (m.day.events?.length || 0)), 0);
    const headingTitle = dayTripMatches.length > 0
        ? `${dayTripMatches[0].trip.title} • Day ${dayTripMatches[0].dayNumber} of ${dayTripMatches[0].totalDays}`
        : "NestVaca Bookings Today";

    return `
        <section class="surface-card ${boxAnim} rounded-3xl overflow-hidden border border-orange-400/35" style="--stagger-i: 1; background: linear-gradient(135deg, rgba(249,115,22,0.10), rgba(14,165,233,0.08));">
            <div class="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <span class="w-10 h-10 rounded-2xl overflow-hidden border border-orange-400/40 shadow-sm flex-shrink-0">
                        <img src="./assets/nestvaca-logo.png" alt="NestVaca" class="w-full h-full object-cover" onerror="this.replaceWith(document.createTextNode('✈️'))">
                    </span>
                    <div class="min-w-0">
                        <p class="text-[10.5px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-300">✈️ NestVaca Vacation Itinerary</p>
                        <h2 class="font-display font-extrabold text-base sm:text-lg truncate">${escapeHtml(headingTitle)}</h2>
                        <p class="text-xs muted-text truncate">
                            ${dayTripMatches[0]?.day?.location ? `📍 ${escapeHtml(dayTripMatches[0].day.location)} • ` : ""}${dayTripMatches[0]?.trip?.locked ? "🔒 Protected by PIN" : `${totalStops} stop${totalStops === 1 ? "" : "s"}${dayTripBookings.length > 0 ? ` • ${dayTripBookings.length} booking${dayTripBookings.length === 1 ? "" : "s"}` : ""}`}
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                    ${dayTripMatches[0] ? `
                        <button
                            type="button"
                            data-planner-vaca-open="1"
                            data-vaca-trip-id="${escapeHtml(dayTripMatches[0].trip.id)}"
                            data-vaca-tab="${dayTripMatches[0].trip.locked ? "dashboard" : "schedule"}"
                            data-vaca-day-id="${escapeHtml(dayTripMatches[0].day.id)}"
                            data-vaca-date="${escapeHtml(isoDate)}"
                            class="btn-primary px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                        >Open in NestVaca →</button>
                        <button
                            type="button"
                            data-planner-vaca-open="1"
                            data-vaca-trip-id="${escapeHtml(dayTripMatches[0].trip.id)}"
                            data-vaca-tab="mapify"
                            data-vaca-day-id="${escapeHtml(dayTripMatches[0].day.id)}"
                            data-vaca-date="${escapeHtml(isoDate)}"
                            class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                        >🗺️ Mapify</button>
                    ` : ""}
                    <button
                        type="button"
                        id="myday-vaca-toggle"
                        class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                        aria-expanded="${myDayVacaCollapsed ? "false" : "true"}"
                    >${myDayVacaCollapsed ? "Show ▾" : "Hide ▴"}</button>
                </div>
            </div>

            ${myDayVacaCollapsed ? "" : `
                <div class="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t app-border space-y-3.5">
                    ${dayTripMatches.map(({ trip, day, dayNumber, totalDays }) => {
                        const bookingsForTripToday = dayTripBookings.filter((b) => b.trip.id === trip.id);
                        return `
                            <div class="space-y-2.5">
                                ${dayTripMatches.length > 1 ? `
                                    <div class="flex items-center justify-between gap-2">
                                        <p class="text-xs font-extrabold">✈️ ${escapeHtml(trip.title)} — Day ${dayNumber}/${totalDays}${day.location ? ` (${escapeHtml(day.location)})` : ""}</p>
                                        <button
                                            type="button"
                                            data-planner-vaca-open="1"
                                            data-vaca-trip-id="${escapeHtml(trip.id)}"
                                            data-vaca-tab="${trip.locked ? "dashboard" : "schedule"}"
                                            data-vaca-day-id="${escapeHtml(day.id)}"
                                            class="text-[11px] font-bold accent-gradient-text hover:underline cursor-pointer"
                                        >Open Day →</button>
                                    </div>
                                ` : ""}

                                ${trip.locked ? `
                                    <div class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <span class="muted-text">🔒 Itinerary stops &amp; Booki confirmations are locked by your NestVaca PIN.</span>
                                        <button
                                            type="button"
                                            data-planner-vaca-open="1"
                                            data-vaca-trip-id="${escapeHtml(trip.id)}"
                                            data-vaca-tab="schedule"
                                            data-vaca-day-id="${escapeHtml(day.id)}"
                                            class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                                        >Unlock in NestVaca →</button>
                                    </div>
                                ` : `
                                    ${(day.events || []).length === 0 ? `
                                        <p class="text-xs muted-text subtle-card p-3">No timed stops added for ${escapeHtml(day.title)} yet.</p>
                                    ` : `
                                        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                                            ${(day.events || []).map((ev) => {
                                                const timeLabel = formatTripStopTimeLabel(ev);
                                                return `
                                                    <div class="subtle-card p-3 flex items-start justify-between gap-2 ${ev.completed ? "opacity-65" : ""}" style="border-left: 3.5px solid ${ev.completed ? "#10b981" : ev.isFixed ? "#f59e0b" : "#f97316"};">
                                                        <div class="min-w-0 flex-1 space-y-1">
                                                            <div class="flex flex-wrap items-center gap-1.5">
                                                                ${timeLabel ? `<span class="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full app-pill">⏰ ${escapeHtml(timeLabel)}</span>` : ""}
                                                                ${ev.isFixed ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">🔒 Fixed</span>` : ""}
                                                                ${ev.completed ? `<span class="text-[9.5px] font-extrabold text-emerald-500">✓ Done</span>` : ""}
                                                            </div>
                                                            <p class="text-xs font-bold break-words ${ev.completed ? "line-through" : ""}">${escapeHtml(ev.text)}</p>
                                                            ${ev.location ? `<p class="text-[11px]">${renderLocationLinkHtml(ev.location)}</p>` : ""}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            data-planner-vaca-open="1"
                                                            data-vaca-trip-id="${escapeHtml(trip.id)}"
                                                            data-vaca-tab="schedule"
                                                            data-vaca-day-id="${escapeHtml(day.id)}"
                                                            data-vaca-event-id="${escapeHtml(ev.id)}"
                                                            class="btn-secondary px-2 py-1 rounded-full text-[10px] font-bold flex-shrink-0 cursor-pointer"
                                                            title="Jump to stop in NestVaca"
                                                        >↗</button>
                                                    </div>
                                                `;
                                            }).join("")}
                                        </div>
                                    `}

                                    ${bookingsForTripToday.length > 0 ? `
                                        <div class="space-y-1.5 pt-1">
                                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🎟️ Booki Reservations Today</p>
                                            <div class="flex flex-wrap gap-2">
                                                ${bookingsForTripToday.map(({ booking }) => `
                                                    <button
                                                        type="button"
                                                        data-planner-vaca-open="1"
                                                        data-vaca-trip-id="${escapeHtml(trip.id)}"
                                                        data-vaca-tab="booki"
                                                        data-vaca-reservation-id="${escapeHtml(booking.id)}"
                                                        class="subtle-card px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
                                                    >
                                                        <span>${booking.status === "confirmed" ? "✅" : "⏳"}</span>
                                                        <span class="truncate max-w-[190px]">${escapeHtml(booking.title)}</span>
                                                        ${booking.startTime ? `<span class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(booking.startTime))}</span>` : ""}
                                                    </button>
                                                `).join("")}
                                            </div>
                                        </div>
                                    ` : ""}
                                `}
                            </div>
                        `;
                    }).join("")}

                    ${standaloneBookings.length > 0 ? `
                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🎟️ Booki Check-Ins &amp; Departures Today</p>
                            <div class="flex flex-wrap gap-2">
                                ${standaloneBookings.map(({ trip, booking }) => `
                                    <button
                                        type="button"
                                        data-planner-vaca-open="1"
                                        data-vaca-trip-id="${escapeHtml(trip.id)}"
                                        data-vaca-tab="booki"
                                        data-vaca-reservation-id="${escapeHtml(trip.locked ? "" : booking.id)}"
                                        class="subtle-card px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
                                    >
                                        <span>${trip.locked ? "🔒" : (booking.status === "confirmed" ? "✅" : "⏳")}</span>
                                        <span>${escapeHtml(trip.locked ? `${trip.title} Booking` : booking.title)}</span>
                                        ${!trip.locked && booking.startTime ? `<span class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(booking.startTime))}</span>` : ""}
                                    </button>
                                `).join("")}
                            </div>
                        </div>
                    ` : ""}
                </div>
            `}
        </section>
    `;
}

// ============================================================================
// HOME & VEHICLE LIVE-MIRRORING HELPERS (CHORES, MAINT, VEHICLES, PROJECTS)
// ============================================================================

function getScopedHomeItemsForPlanner() {
    const activePid = state.activeProfileId;
    const primary = Array.isArray(state.homeItems) ? state.homeItems : [];
    const migratedExtrasIds = new Set(primary.map((i) => i.migratedFromExtrasId).filter(Boolean));

    const legacyVehicles = (state.extras || [])
        .filter((e) => e && e.moduleType === "vehicle" && !migratedExtrasIds.has(e.id))
        .map((e) => ({
            id: `legacy_veh_${e.id}`,
            _legacyExtrasId: e.id,
            recordType: "vehicle",
            title: e.title || "Vehicle Service",
            vehicleName: e.vehicleName || "",
            mileage: e.mileage || "",
            startDate: e.startDate || "",
            dueDate: e.dueDate || "",
            cost: Number(e.price) || 0,
            vendor: e.location || "",
            room: "Garage",
            frequency: "once",
            assignedTo: e.profileId || "all",
            completed: Boolean(e.completed),
            notes: e.notes || ""
        }));

    return [...primary, ...legacyVehicles].filter((item) => {
        if (!item) return false;
        if (activePid && activePid !== "all") {
            if (item.assignedTo && item.assignedTo !== "all" && item.assignedTo !== activePid) {
                return false;
            }
        }
        return true;
    });
}

function getHomeMirrorMeta(item) {
    const type = item?.recordType || "chore";
    if (type === "vehicle") {
        return {
            typeLabel: "Vehicle Maintenance",
            icon: "🚗",
            color: "#ec4899",
            kwIcon: "household",
            subtab: "vehicle",
            canCheck: true,
            dateField: "dueDate"
        };
    }
    if (type === "maintenance") {
        return {
            typeLabel: "Maintenance",
            icon: "🔧",
            color: "#ea580c",
            kwIcon: "customize",
            subtab: "maintenance",
            canCheck: true,
            dateField: "dueDate"
        };
    }
    if (type === "project") {
        return {
            typeLabel: "Home Project",
            icon: "🏡",
            color: "#0ea5e9",
            kwIcon: "home",
            subtab: "project",
            canCheck: true,
            dateField: "dueDate"
        };
    }
    if (type === "appliance") {
        return {
            typeLabel: "Warranty Expiry",
            icon: "🛡️",
            color: "#8b5cf6",
            kwIcon: "home",
            subtab: "appliance",
            canCheck: false,
            dateField: "warrantyExpiry"
        };
    }
    if (type === "utility") {
        return {
            typeLabel: "Utility Bill",
            icon: "⚡",
            color: "#f59e0b",
            kwIcon: "money",
            subtab: "utility",
            canCheck: false,
            dateField: "dueDate"
        };
    }
    return {
        typeLabel: "Chore",
        icon: "🧹",
        color: "#14b8a6",
        kwIcon: "household",
        subtab: "chore",
        canCheck: true,
        dateField: "dueDate"
    };
}

function buildMirroredHomeEntry(item) {
    const meta = getHomeMirrorMeta(item);
    const rawDate = String(item[meta.dateField] || "").slice(0, 10);
    if (!rawDate || rawDate.length < 10) return null;

    const cl = Array.isArray(item.checklist) ? item.checklist : [];
    const checkTotal = cl.length;
    const checkDone = cl.filter((c) => c && c.done).length;
    const baseTitle = String(item.title || item.name || meta.typeLabel).trim();

    let displayTitle = baseTitle;
    let cellTitle = `${meta.icon} ${baseTitle}`;
    if (item.recordType === "vehicle") {
        displayTitle = item.vehicleName ? `${item.vehicleName}: ${baseTitle}` : baseTitle;
        cellTitle = `🚗 ${displayTitle}`;
    } else if (item.recordType === "appliance") {
        displayTitle = `Warranty Ends: ${baseTitle}`;
        cellTitle = `🛡️ Warranty: ${baseTitle}`;
    } else if (item.recordType === "utility") {
        const costStr = Number(item.cost) > 0 ? ` (${formatCurrency(item.cost)})` : "";
        displayTitle = `Utility Due: ${baseTitle}${costStr}`;
        cellTitle = `⚡ ${baseTitle}${costStr}`;
    }

    return {
        id: `home_${item.id}`,
        homeId: item.id,
        legacyExtrasId: item._legacyExtrasId || "",
        kind: "home",
        recordType: item.recordType || "chore",
        meta,
        title: displayTitle,
        cellTitle,
        date: rawDate,
        time: "",
        endTime: "",
        color: meta.color,
        kwIcon: meta.kwIcon,
        canCheck: meta.canCheck,
        completed: Boolean(item.completed),
        checkTotal,
        checkDone,
        raw: item
    };
}

function getMirroredHomeItemsForDay(isoStr) {
    if (!isoStr || isoStr.length < 10) return [];
    const target = isoStr.slice(0, 10);
    const list = [];
    getScopedHomeItemsForPlanner().forEach((item) => {
        if (!["chore", "maintenance", "project", "vehicle", "appliance", "utility"].includes(item.recordType)) return;
        const entry = buildMirroredHomeEntry(item);
        if (entry && entry.date === target) {
            list.push(entry);
        }
    });
    return list.sort((a, b) => Number(a.completed) - Number(b.completed));
}

// ============================================================================
// SCHOOL & WORK LIVE-MIRRORING HELPERS (SEMESTER-AWARE + PRIVATE/TEAM WORK)
// ============================================================================

function getScheduleDaysList(item) {
    if (Array.isArray(item?.daysOfWeek) && item.daysOfWeek.length > 0) {
        return Array.from(new Set(item.daysOfWeek.filter((d) => WEEKDAY_NAMES.includes(d))));
    }
    return item?.dayOfWeek && WEEKDAY_NAMES.includes(item.dayOfWeek) ? [item.dayOfWeek] : [];
}

function isDateWithinSemesterRange(isoStr, startDate, endDate) {
    if (!isoStr || isoStr.length < 10) return false;
    const day = isoStr.slice(0, 10);
    if (startDate && String(startDate).length >= 10 && day < String(startDate).slice(0, 10)) {
        return false;
    }
    if (endDate && String(endDate).length >= 10 && day > String(endDate).slice(0, 10)) {
        return false;
    }
    return true;
}

function isWorkSchoolWorkEntry(item) {
    if (!item) return false;
    if (["work_deadline", "work_project", "work_gear", "work_goal"].includes(item.kind)) {
        return true;
    }
    if (item.kind === "schedule") {
        if (item.scheduleType === "work") return true;
        if (item.scheduleType === "meeting") {
            if (item.meetingScope === "work") return true;
            if (item.meetingScope === "school") return false;
            const hay = `${item.title || ""} ${item.notes || ""} ${item.location || ""}`.toLowerCase();
            return !/parent[\s-]?teacher|iep|school|professor|advisor|office hour|campus|class|tutor/.test(hay);
        }
    }
    return false;
}

function isCompletableSchoolWorkEntry(item) {
    return Boolean(item && ["homework", "exam", "project", "skill", "work_deadline", "work_project"].includes(item.kind));
}

function getMirroredChecklistCounts(item) {
    if (!item) return { total: 0, done: 0 };
    if (Array.isArray(item.checklists) && item.checklists.length > 0) {
        let total = 0;
        let done = 0;
        item.checklists.forEach((cl) => {
            (Array.isArray(cl.items) ? cl.items : []).forEach((it) => {
                total++;
                if (it.done) done++;
            });
        });
        return { total, done };
    }
    if (Array.isArray(item.checklist) && item.checklist.length > 0) {
        return {
            total: item.checklist.length,
            done: item.checklist.filter((c) => c.done).length
        };
    }
    return { total: 0, done: 0 };
}

function renderMirroredWorkScopeBadge(raw) {
    if (!raw || !isWorkSchoolWorkEntry(raw)) return "";
    if (raw._storage === "workItems" && Array.isArray(raw.memberUids) && raw.memberUids.length > 1) {
        const bId = raw.sharedBoardId || raw.boardId || "";
        const board = (state.workBoards || []).find((b) => b.id === bId);
        const name = board?.name || raw.sharedBoardName || "Team";
        return `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-500/18 text-indigo-600 dark:text-indigo-300 border border-indigo-400/35 truncate max-w-[130px]" title="Shared with invited team on ${escapeHtml(name)}">👥 ${escapeHtml(name)}</span>`;
    }
    return `<span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full subtle-card muted-text" title="Private to your account">🔒 Private</span>`;
}

function getSchoolWorkMirrorMeta(item) {
    const isWork = isWorkSchoolWorkEntry(item);
    const view = isWork ? "work" : "school";
    const subtab = item.kind === "schedule" ? "schedule" : (item.kind || "");
    const color = isWork ? "#0d9488" : "#2563eb";
    const kwIcon = isWork ? "work" : "school";

    let typeLabel = isWork ? "Work" : "School";
    if (item.kind === "schedule") {
        if (item.scheduleType === "work") typeLabel = "Work Shift";
        else if (item.scheduleType === "meeting") typeLabel = isWork ? "Work Call" : "School Meeting";
        else if (item.scheduleType === "extracurricular") typeLabel = "Club / Activity";
        else typeLabel = "Class";
    } else if (item.kind === "homework") typeLabel = "Homework";
    else if (item.kind === "exam") typeLabel = "Exam / Quiz";
    else if (item.kind === "project") typeLabel = "School Project";
    else if (item.kind === "skill") typeLabel = "Play / Activity";
    else if (item.kind === "work_deadline") typeLabel = "Work Deadline";
    else if (item.kind === "work_project") typeLabel = "Project Card";

    return { isWork, view, subtab, color, kwIcon, typeLabel };
}

function getMirroredSchoolWorkForDay(isoStr) {
    const targetWeekday = getWeekdayNameForISO(isoStr);
    const scoped = filterByActiveProfile(state.schoolWork || []);

    const timedBlocks = [];
    const untimedSchedule = [];
    const dueItems = [];

    scoped.forEach((item) => {
        if (!item || item.archived) return;

        if (item.kind === "schedule") {
            const hasExactDate = Boolean(item.dueDate && String(item.dueDate).length >= 10);
            let matches = false;
            if (hasExactDate) {
                matches = String(item.dueDate).slice(0, 10) === isoStr;
            } else {
                const days = getScheduleDaysList(item);
                matches = days.includes(targetWeekday) && isDateWithinSemesterRange(isoStr, item.startDate, item.endDate);
            }
            if (!matches) return;

            const meta = getSchoolWorkMirrorMeta(item);
            const mirrored = {
                id: `sw_${item.id}`,
                _isMirroredSW: true,
                _swId: item.id,
                _swRaw: item,
                _swMeta: meta,
                title: item.title || meta.typeLabel,
                time: item.startTime || "",
                endTime: item.endTime || "",
                startDate: item.startDate || "",
                endDate: item.endDate || "",
                category: meta.isWork ? "Work" : "School",
                priority: "medium",
                recurring: hasExactDate ? "none" : "weekly",
                location: item.location || "",
                notes: item.notes || "",
                profileId: item.profileId || "all",
                completed: false
            };

            if (mirrored.time && mirrored.time.includes(":")) {
                timedBlocks.push(mirrored);
            } else {
                untimedSchedule.push(mirrored);
            }
            return;
        }

        if (isCompletableSchoolWorkEntry(item) && item.dueDate && String(item.dueDate).slice(0, 10) === isoStr) {
            const meta = getSchoolWorkMirrorMeta(item);
            const clCounts = getMirroredChecklistCounts(item);
            dueItems.push({
                id: `sw_${item.id}`,
                _isMirroredSW: true,
                _swId: item.id,
                _swRaw: item,
                _swMeta: meta,
                title: item.title || meta.typeLabel,
                category: meta.isWork ? "Work" : "School",
                subject: item.client || item.subject || "",
                permitNumber: item.permitNumber || "",
                location: item.location || "",
                checkTotal: clCounts.total,
                checkDone: clCounts.done,
                dueDate: item.dueDate,
                profileId: item.profileId || "all",
                notes: item.notes || "",
                completed: Boolean(item.completed)
            });
        }
    });

    return { timedBlocks, untimedSchedule, dueItems };
}

async function toggleMyDayMealEaten(profileId, weekId, dayKey, slotKey, nextVal) {
    if (!profileId || !state.householdId || !state.userId) return;
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const prevCheckins = existing.mealCheckins || {};
    const dayMap = { ...(prevCheckins[dayKey] || {}), [slotKey]: Boolean(nextVal) };
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap },
        updatedAt: serverTimestamp()
    }, { merge: true });
}

function getCategoryMeta(catId) {
    return TASK_CATEGORIES.find((c) => c.id === catId) || { id: catId || "Personal", icon: "✨", color: "#8b5cf6" };
}

function getCategoryGradient(color = "#8b5cf6", direction = "90deg") {
    const pairMap = {
        "#8b5cf6": ["#8b5cf6", "#ec4899"],
        "#ec4899": ["#ec4899", "#f472b6"],
        "#3b82f6": ["#3b82f6", "#38bdf8"],
        "#2563eb": ["#2563eb", "#38bdf8"],
        "#0284c7": ["#0ea5e9", "#6366f1"],
        "#10b981": ["#10b981", "#34d399"],
        "#14b8a6": ["#14b8a6", "#38bdf8"],
        "#ef4444": ["#fb7185", "#f43f5e"],
        "#f97316": ["#f97316", "#fbbf24"],
        "#ea580c": ["#ea580c", "#fb923c"],
        "#0d9488": ["#0d9488", "#34d399"],
        "#f59e0b": ["#f59e0b", "#fb7185"],
        "#84cc16": ["#84cc16", "#22c55e"]
    };
    const [c1, c2] = pairMap[color] || [color, "#ec4899"];
    if (direction === "180deg") {
        return `linear-gradient(180deg, ${c1} 0%, ${c2} 50%, ${c1} 100%)`;
    }
    return `linear-gradient(${direction}, ${c1} 0%, ${c2} 100%)`;
}

function getCategoryKawaiiIcon(catId) {
    const map = {
        Personal:    "sparkles",
        Work:        "work",
        School:      "school",
        Health:      "health",
        Medication:  "health",
        Appointment: "appointment",
        Family:      "people",
        Home:        "household",
        Errands:     "meals",
        Finance:     "money",
        Fitness:     "goals"
    };
    return map[catId] || "sparkles";
}

function getReminderMeta(typeId) {
    return REMINDER_TYPES.find((r) => r.id === typeId) || { id: "bill", label: "Reminder", icon: "🔔", leadDays: 14 };
}

function getReminderKawaiiIcon(typeId) {
    const map = {
        birthday:     "people",
        anniversary:  "health",
        bill:         "money",
        rent:         "home",
        subscription: "money",
        insurance:    "family",
        passport:     "calendar",
        license:      "calendar",
        vehicle:      "household",
        warranty:     "household",
        medical:      "appointment",
        school:       "school",
        family_event: "family"
    };
    return map[typeId] || "bell";
}

function parseTimeToMinutes(timeStr) {
    if (!timeStr || !String(timeStr).includes(":")) return null;
    const [h, m] = String(timeStr).split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
}

function minutesToTimeStr(totalMins) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getTaskDurationMinutes(startStr, endStr) {
    const s = parseTimeToMinutes(startStr);
    const e = parseTimeToMinutes(endStr);
    if (s === null || e === null || e <= s) return 0;
    return e - s;
}

function formatDurationBadge(mins) {
    if (!mins || mins <= 0) return "";
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
}

function formatTimeRange12h(startStr, endStr) {
    if (!startStr) return "";
    const start12 = formatTime12h(startStr);
    const dur = getTaskDurationMinutes(startStr, endStr);
    if (dur > 0 && endStr) {
        return `${start12} → ${formatTime12h(endStr)}`;
    }
    return start12;
}

function getSlotHourForTask(task) {
    const startMins = parseTimeToMinutes(task?.time);
    if (startMins === null) return null;
    const h = Math.floor(startMins / 60);
    return Math.max(TIMELINE_START_HOUR, Math.min(TIMELINE_END_HOUR, h));
}

function getSpanInfoForHour(task, hour) {
    const startMins = parseTimeToMinutes(task?.time);
    const endMins = parseTimeToMinutes(task?.endTime);
    if (startMins === null || endMins === null || endMins <= startMins) return null;

    const startHour = getSlotHourForTask(task);
    const endHourRaw = Math.floor(endMins / 60);
    const endRemMins = endMins % 60;
    const finalHour = Math.min(TIMELINE_END_HOUR, endHourRaw);

    if (finalHour <= startHour) return null;
    if (hour <= startHour || hour > finalHour) return null;

    const isFirst = hour === startHour + 1;
    const isEnd = hour === finalHour;
    const endsMidHour = isEnd && (endRemMins > 0 || endHourRaw > TIMELINE_END_HOUR);

    return {
        task,
        isFirst,
        isEnd,
        endsMidHour,
        durMins: endMins - startMins
    };
}

function shiftISO(isoStr, deltaDays) {
    const d = new Date(isoStr + "T00:00:00");
    d.setDate(d.getDate() + deltaDays);
    return getTodayISO(d);
}

function computeNextRecurrenceDate(isoStr, recurring) {
    const base = new Date((isoStr || getTodayISO()) + "T00:00:00");
    if (recurring === "daily") base.setDate(base.getDate() + 1);
    else if (recurring === "weekly") base.setDate(base.getDate() + 7);
    else if (recurring === "monthly") base.setMonth(base.getMonth() + 1);
    else if (recurring === "yearly") base.setFullYear(base.getFullYear() + 1);
    else return null;
    return getTodayISO(base);
}

function renderMiniPersonPill(person) {
    if (!person) return "";
    return `
        <span class="inline-flex items-center gap-1.5 pl-0.5 pr-2 py-0.5 rounded-full bg-white/55 dark:bg-white/10 border app-border text-[10.5px] font-bold align-middle">
            ${renderAnimatedAvatar(person.avatar, {
                size: "xs",
                photoUrl: person.photoUrl || "",
                name: person.name,
                interactive: false
            })}
            <span class="truncate max-w-[110px]">${escapeHtml(person.name)}</span>
        </span>
    `;
}

function renderTaskNotesBox(notes) {
    const clean = String(notes || "").trim();
    if (!clean) return "";
    return `
        <div class="rounded-xl px-3 py-2 bg-white/45 dark:bg-black/20 border app-border">
            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text mb-0.5">📝 Notes</p>
            <p class="text-xs secondary-text whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(clean)}</p>
        </div>
    `;
}

function renderSubtasksMini(task) {
    const subs = Array.isArray(task?.subtasks) ? task.subtasks : [];
    if (subs.length === 0) return "";
    const doneCount = subs.filter((s) => s.done).length;
    return `
        <div class="rounded-xl px-3 py-2 bg-white/45 dark:bg-black/20 border app-border space-y-1.5">
            <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider muted-text">
                <span>☑️ Checklist</span>
                <span class="${doneCount === subs.length ? "text-emerald-500" : ""}">${doneCount}/${subs.length} done</span>
            </div>
            <div class="space-y-1">
                ${subs.map((st, idx) => `
                    <label class="flex items-center gap-2 text-xs cursor-pointer">
                        <input type="checkbox" class="app-checkbox subtask-cb !w-3.5 !h-3.5" data-task-id="${escapeHtml(task.id)}" data-sub-idx="${idx}" ${st.done ? "checked" : ""}>
                        <span class="break-words ${st.done ? "line-through muted-text" : "font-medium"}">${escapeHtml(st.title)}</span>
                    </label>
                `).join("")}
            </div>
        </div>
    `;
}

function renderDayFlowSwimlaneChart(scheduledTasks, isViewingToday) {
    const rangeStart = TIMELINE_START_HOUR * 60;
    const rangeEnd = (TIMELINE_END_HOUR + 1) * 60;
    const totalSpan = rangeEnd - rangeStart;

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const showNowNeedle = isViewingToday && nowMins >= rangeStart && nowMins <= rangeEnd;
    const nowPct = showNowNeedle ? ((nowMins - rangeStart) / totalSpan) * 100 : 0;

    const lanes = [];
    const laneEndMins = [];
    let totalPlannedMins = 0;

    scheduledTasks.forEach((t, idx) => {
        const sRaw = parseTimeToMinutes(t.time);
        if (sRaw === null) return;
        const dur = getTaskDurationMinutes(t.time, t.endTime);
        const visualDur = dur > 0 ? dur : 45;
        totalPlannedMins += visualDur;

        const clampedStart = Math.max(rangeStart, Math.min(rangeEnd - 25, sRaw));
        const clampedEnd = Math.min(rangeEnd, Math.max(clampedStart + 36, clampedStart + visualDur));
        const leftPct = ((clampedStart - rangeStart) / totalSpan) * 100;
        const widthPct = Math.max(5.2, ((clampedEnd - clampedStart) / totalSpan) * 100);

        const effectiveEnd = dur > 0 ? sRaw + dur : sRaw + 45;
        const isLive = isViewingToday && !t.completed && nowMins >= sRaw && nowMins < effectiveEnd;

        let targetLane = laneEndMins.findIndex((endMin) => clampedStart >= endMin + 4);
        if (targetLane === -1) {
            targetLane = lanes.length;
            lanes.push([]);
            laneEndMins.push(0);
        }
        laneEndMins[targetLane] = clampedEnd;
        lanes[targetLane].push({
            task: t,
            idx,
            leftPct,
            widthPct,
            dur,
            isLive
        });
    });

    const ticks = [
        { label: "🌅 6 AM" },
        { label: "10 AM" },
        { label: "☀️ 2 PM" },
        { label: "🌇 6 PM" },
        { label: "🌙 10 PM" }
    ];

    return `
        <div class="day-flow-stage space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span class="font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                    <span>✨</span>
                    <span>Day Flow Chart (6 AM – 11 PM)</span>
                </span>
                <div class="flex items-center gap-1.5">
                    ${showNowNeedle ? `<span class="event-live-pill">● Now ${escapeHtml(formatTime12h(minutesToTimeStr(nowMins)))}</span>` : ""}
                    <span class="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full subtle-card">
                        ${totalPlannedMins > 0 ? `⏱️ ${escapeHtml(formatDurationBadge(totalPlannedMins))} booked` : "Open day ✨"}
                    </span>
                </div>
            </div>

            <div class="day-flow-track-wrap">
                ${[8, 10, 12, 14, 16, 18, 20, 22].map((h) => {
                    const p = (((h * 60) - rangeStart) / totalSpan) * 100;
                    return `<span class="day-flow-gridline" style="left:${p.toFixed(2)}%;"></span>`;
                }).join("")}

                ${lanes.length === 0 ? `
                    <div class="day-flow-lanes items-center justify-center px-3">
                        <span class="text-[11px] font-semibold muted-text text-center">
                            Add Start &amp; End times (or School/Work classes &amp; shifts) to chart your day!
                        </span>
                    </div>
                ` : `
                    <div class="day-flow-lanes">
                        ${lanes.map((laneItems) => `
                            <div class="day-flow-lane">
                                ${laneItems.map(({ task, idx, leftPct, widthPct, dur, isLive }) => {
                                    const baseColor = task._isMirroredSW ? task._swMeta.color : getCategoryMeta(task.category).color;
                                    const grad = task.completed
                                        ? "linear-gradient(90deg, #10b981, #34d399)"
                                        : getCategoryGradient(baseColor, "90deg");
                                    const rangeStr = formatTimeRange12h(task.time, task.endTime);
                                    const durStr = dur > 0 ? ` • ${formatDurationBadge(dur)}` : "";
                                    const tooltip = `${task.title || task.text} (${rangeStr}${durStr})`;
                                    const showDurInline = widthPct >= 16 && dur > 0;

                                    return `
                                        <button
                                            type="button"
                                            data-jump-task="${escapeHtml(task.id)}"
                                            class="day-flow-block ${task.completed ? "is-done" : ""} ${isLive ? "is-live" : ""}"
                                            style="--blk-i: ${idx}; left: ${leftPct.toFixed(2)}%; width: ${widthPct.toFixed(2)}%; background: ${grad};"
                                            title="${escapeHtml(tooltip)}"
                                        >
                                            <span class="truncate">${escapeHtml(task.title || task.text)}</span>
                                            ${showDurInline ? `<span class="text-[9.5px] opacity-85 flex-shrink-0">${escapeHtml(formatDurationBadge(dur))}</span>` : ""}
                                        </button>
                                    `;
                                }).join("")}
                            </div>
                        `).join("")}
                    </div>
                `}

                ${showNowNeedle ? `<span class="day-flow-now-needle" style="left:${nowPct.toFixed(2)}%;" title="Current time"></span>` : ""}
            </div>

            <div class="flex items-center justify-between text-[10px] font-bold muted-text px-0.5">
                ${ticks.map((tk) => `<span>${tk.label}</span>`).join("")}
            </div>
        </div>
    `;
}

// ============================================================================
// VIEW 1: MY DAY (TASKS + NESTVACA + SCHOOL/WORK + HOME/VEHICLE + CELEBRATIONS)
// ============================================================================

export function renderMyDay(container, navigate, { animate = true } = {}) {
    if (!container) return;
    cleanupCelebrationsTimers();

    const deepLink = consumePendingDeepLink("my-day");
    if (deepLink) {
        if (deepLink.date && /^\d{4}-\d{2}-\d{2}/.test(deepLink.date)) {
            myDayDateISO = deepLink.date.slice(0, 10);
        } else if (deepLink.itemId) {
            const matched = state.tasks.find((t) => t.id === deepLink.itemId);
            if (matched?.date) myDayDateISO = matched.date.slice(0, 10);
        }
        myDayCategoryFilter = "all";
        myDayPriorityFilter = "all";
        myDayShowCompleted = true;
    }

    const todayISO = getTodayISO();
    const isViewingToday = myDayDateISO === todayISO;
    const viewingYear = Number(myDayDateISO.slice(0, 4)) || new Date().getFullYear();
    const allFiltered = filterByActiveProfile(state.tasks);
    const dayTasksAll = allFiltered.filter((t) => t.date === myDayDateISO);
    const overdueTasks = getOverdueTasks(state.activeProfileId);
    const dayCelebrations = getCelebrationsForISO(myDayDateISO);
    const celLabelCatalog = getCelebrationLabelsCatalog();

    const dayTripMatches = getTripDaysForISO(state.trips || [], myDayDateISO);
    const dayTripBookings = getTripBookingsForISO(state.trips || [], myDayDateISO);

    const mirroredSW = getMirroredSchoolWorkForDay(myDayDateISO);
    const mirroredHomeAll = getMirroredHomeItemsForDay(myDayDateISO);
    const completableHomeAll = mirroredHomeAll.filter((h) => h.canCheck);

    const completedCount = dayTasksAll.filter((t) => t.completed).length
        + mirroredSW.dueItems.filter((i) => i.completed).length
        + completableHomeAll.filter((h) => h.completed).length;
    const totalCount = dayTasksAll.length + mirroredSW.dueItems.length + completableHomeAll.length;
    const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const visibleDayTasks = dayTasksAll.filter((t) => {
        if (!myDayShowCompleted && t.completed) return false;
        if (myDayCategoryFilter !== "all" && (t.category || "Personal") !== myDayCategoryFilter) return false;
        if (myDayPriorityFilter !== "all" && (t.priority || "medium") !== myDayPriorityFilter) return false;
        return true;
    });

    const visibleMirroredTimed = mirroredSW.timedBlocks.filter((m) => {
        if (myDayCategoryFilter !== "all" && m.category !== myDayCategoryFilter) return false;
        return true;
    });

    const visibleMirroredDue = mirroredSW.dueItems.filter((m) => {
        if (!myDayShowCompleted && m.completed) return false;
        if (myDayCategoryFilter !== "all" && m.category !== myDayCategoryFilter) return false;
        return true;
    });

    const visibleMirroredUntimedSched = mirroredSW.untimedSchedule.filter((m) => {
        if (myDayCategoryFilter !== "all" && m.category !== myDayCategoryFilter) return false;
        return true;
    });

    const visibleMirroredHome = mirroredHomeAll.filter((h) => {
        if (!myDayShowCompleted && h.canCheck && h.completed) return false;
        if (myDayCategoryFilter !== "all" && myDayCategoryFilter !== "Home") return false;
        return true;
    });

    const scheduledTasks = [
        ...visibleDayTasks.filter((t) => t.time && t.time.includes(":")),
        ...visibleMirroredTimed
    ].sort((a, b) => a.time.localeCompare(b.time));

    const unscheduledTasks = visibleDayTasks
        .filter((t) => !t.time || !t.time.includes(":"))
        .sort((a, b) => Number(a.completed) - Number(b.completed));

    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;
    const focusedStage = focusedProfile ? resolveLifeStage(focusedProfile) : null;
    const mealDateObj = new Date(myDayDateISO + "T00:00:00");
    const mealWeekId = getWeekId(mealDateObj);
    const mealDayKey = getDayKey(mealDateObj);
    const mealPlan = state.mealPlans[mealWeekId] || {};
    const mealCheckins = focusedProfile
        ? (state.healthLogs[`${focusedProfile.id}_${mealWeekId}`]?.mealCheckins?.[mealDayKey] || {})
        : {};

    const dayMeals = MYDAY_MEAL_SLOTS
        .map((slot) => {
            const res = resolveMealPlanSlot(mealPlan, slot.key, mealDayKey, focusedProfile);
            return {
                ...slot,
                val: res.mealName,
                source: res.source,
                eaten: Boolean(focusedProfile && res.mealName && mealCheckins[slot.key])
            };
        })
        .filter((m) => m.val);

    const eatenMealsCount = dayMeals.filter((m) => m.eaten).length;
    const mealCardHeading = focusedProfile
        ? (focusedStage?.isLittle ? `🧸 ${focusedProfile.name}'s Little Menu` : `${focusedProfile.name}'s Plate`)
        : "🏡 Family Table Meals";

    const dateObj = new Date(myDayDateISO + "T00:00:00");
    const displayDate = dateObj.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    const boxAnim = animate ? "stagger-box" : "";

    const now = new Date();
    const nowHour = now.getHours();

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <section class="module-banner surface-card gaze-target ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(249,115,22,0.13), rgba(245,158,11,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("my-day", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">Daily Planner &amp; Smart Schedule</p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">My Day</h1>
                        <p class="text-sm muted-text mt-0.5">${escapeHtml(displayDate)} ${isViewingToday ? `<span class="ml-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full app-pill">Today</span>` : ""}</p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                        <button type="button" id="myday-prev-btn" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Day">‹</button>
                        <input type="date" id="myday-date-picker" value="${myDayDateISO}" class="bg-transparent text-xs font-bold px-2 py-1 focus:outline-none">
                        <button type="button" id="myday-today-btn" class="btn-secondary px-2.5 py-1 rounded-full text-xs font-bold">Today</button>
                        <button type="button" id="myday-next-btn" class="icon-btn w-8 h-8 rounded-full font-bold" title="Next Day">›</button>
                    </div>
                    <button type="button" id="myday-add-appt-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("appointment", { size: "xs", animate: false })}
                        <span>+ Appointment</span>
                    </button>
                    <button type="button" id="myday-add-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Add Activity
                    </button>
                </div>
            </section>

            ${renderMyDayNestVacaSection(myDayDateISO, dayTripMatches, dayTripBookings, boxAnim)}

            ${dayCelebrations.length > 0 ? `
                <section class="space-y-2.5 ${boxAnim}" style="--stagger-i: 1;">
                    ${dayCelebrations.map((cel) => {
                        const cover = cel.cover || resolveCelebrationCoverVisual(cel);
                        const summary = getCelebrationSummaryForYear(cel, viewingYear);
                        const phase = summary.phase || getCelebrationPhase(cel);
                        const celIcon = getCelebrationIcon(cel);
                        const labels = (cel.labels || []).map((lid) => celLabelCatalog.find((x) => x.id === lid)).filter(Boolean);
                        const showCelebrateBtn = isViewingToday || phase.showFestiveIcon;
                        return `
                            <div class="surface-card rounded-3xl p-4 sm:p-5 text-white relative overflow-hidden shadow-md ${cover.patternCls}" style="background:${escapeHtml(cover.css)};">
                                <div class="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                                        <div class="flex -space-x-1.5 flex-shrink-0">
                                            ${cel.honorees.length > 0
                                                ? cel.honorees.slice(0, 3).map((p) => renderAnimatedAvatar(p.avatar, { size: "md", photoUrl: p.photoUrl || "", name: p.name, interactive: false })).join("")
                                                : `<span class="text-3xl">${celIcon}</span>`}
                                        </div>
                                        <div class="min-w-0 space-y-1">
                                            <div class="flex flex-wrap items-center gap-1.5">
                                                <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/25">${escapeHtml(summary.milestone.badge)}</span>
                                                ${cel.time ? `<span class="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-white/20">⏰ ${escapeHtml(formatTime12h(cel.time))}</span>` : ""}
                                                ${labels.slice(0, 2).map((lb) => `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                            </div>
                                            <p class="font-display font-extrabold text-base sm:text-xl leading-tight break-words">
                                                ${showCelebrateBtn ? "🎉 " : `${celIcon} `}${escapeHtml(summary.richTitle)}
                                            </p>
                                            ${summary.detailLine ? `<p class="text-xs font-semibold opacity-95 break-words">${escapeHtml(summary.detailLine)}</p>` : ""}
                                            ${cel.customMessage ? `<p class="text-[11px] italic opacity-90 line-clamp-1">"${escapeHtml(cel.customMessage)}"</p>` : ""}
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center">
                                        ${showCelebrateBtn ? `<button type="button" data-myday-cel-celebrate="${escapeHtml(cel.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-white text-slate-900 text-xs font-extrabold shadow-sm cursor-pointer">🎉 Celebrate!</button>` : ""}
                                        ${phase.isMemory ? `<button type="button" data-myday-cel-memory="${escapeHtml(cel.celebrationKey)}" class="px-3.5 py-1.5 rounded-full bg-white text-slate-900 text-xs font-extrabold shadow-sm cursor-pointer">📸 Memory</button>` : ""}
                                        <button type="button" data-myday-cel-studio="${escapeHtml(cel.celebrationKey)}" class="px-3 py-1.5 rounded-full bg-black/25 hover:bg-black/35 text-white text-xs font-bold cursor-pointer">✨ Studio</button>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </section>
            ` : ""}

            <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 lg:col-span-6 flex flex-col justify-center" style="--stagger-i: 1;">
                    <div class="flex items-center justify-between text-xs font-bold mb-1.5">
                        <span>Day Progress (${completedCount} of ${totalCount} completed)</span>
                        <span class="accent-gradient-text">${progressPct}%</span>
                    </div>
                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full transition-all duration-500" style="width:${progressPct}%; background: var(--accent-gradient);"></div>
                    </div>
                </div>

                <div class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 lg:col-span-6 space-y-2" style="--stagger-i: 2;">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                            ${renderKawaiiIcon("meals", { size: "sm", animate: false })}
                            <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text truncate">
                                ${escapeHtml(mealCardHeading)}
                                ${focusedProfile && dayMeals.length > 0 ? `<span class="ml-1.5 px-2 py-0.5 rounded-full app-pill normal-case text-[10px]">${eatenMealsCount}/${dayMeals.length} eaten</span>` : ""}
                            </p>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <button type="button" id="myday-jump-meals" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                                <span>Meals</span>
                            </button>
                            <button type="button" id="myday-jump-calendar" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                                ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                                <span>Calendar</span>
                            </button>
                        </div>
                    </div>

                    ${dayMeals.length === 0 ? `
                        <p class="text-xs muted-text">No meals scheduled for this day yet.</p>
                    ` : `
                        <div class="flex flex-wrap gap-1.5">
                            ${dayMeals.map((m) => `
                                <div class="subtle-card px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 text-[11px] max-w-full ${m.eaten ? "ring-1 ring-emerald-400/60" : ""}">
                                    ${focusedProfile ? `
                                        <button
                                            type="button"
                                            data-myday-meal-eaten="${m.key}"
                                            class="meal-eaten-chip !w-4 !h-4 !text-[9px] ${m.eaten ? "checked" : ""}"
                                            title="${m.eaten ? "Eaten (tap to undo)" : "Mark as Eaten"}"
                                        >
                                            ${m.eaten ? "✓" : "○"}
                                        </button>
                                    ` : ""}
                                    <span class="font-extrabold muted-text flex-shrink-0">${escapeHtml(m.short)}:</span>
                                    <span class="font-semibold truncate max-w-[150px] ${m.eaten ? "text-emerald-600 dark:text-emerald-300" : ""}">${escapeHtml(m.val)}</span>
                                    ${focusedProfile && m.source === "personal" ? `<span class="text-[9.5px]" title="Personal Plate">✨</span>` : ""}
                                </div>
                            `).join("")}
                        </div>
                    `}
                </div>
            </section>

            ${overdueTasks.length > 0 ? `
                <section class="surface-card ${boxAnim} rounded-2xl p-4 border-l-4 border-rose-500 space-y-2.5" style="--stagger-i: 3;">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                            ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                            <span>Overdue Tasks (${overdueTasks.length})</span>
                        </p>
                        <button type="button" id="reschedule-all-overdue-btn" class="btn-secondary px-3 py-1 rounded-full text-xs font-bold">Move All to Today</button>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        ${overdueTasks.slice(0, 6).map((t) => renderCompactTaskCard(t, true)).join("")}
                    </div>
                </section>
            ` : ""}

            <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

                <section class="surface-card ${boxAnim} rounded-3xl p-4 sm:p-5 xl:col-span-7 space-y-4" style="--stagger-i: 4;">
                    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b app-border">
                        <div class="flex items-center gap-2.5">
                            ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">Hourly Visual Timeline</h2>
                                <p class="text-xs muted-text">Drag tasks to shift times • Active semester classes &amp; your work shifts auto-sync here.</p>
                            </div>
                        </div>
                        <span class="text-xs font-semibold px-2.5 py-1 rounded-full subtle-card">${scheduledTasks.length} timed</span>
                    </div>

                    ${renderDayFlowSwimlaneChart(scheduledTasks, isViewingToday)}

                    <div id="hourly-timeline" class="divide-y divide-transparent">
                        ${TIMELINE_HOURS.map((hour) => {
                            const hourStr = `${String(hour).padStart(2, "0")}:00`;
                            const label12 = formatTime12h(hourStr);
                            const slotItems = scheduledTasks.filter((t) => getSlotHourForTask(t) === hour);
                            const spanEntries = scheduledTasks
                                .map((t) => getSpanInfoForHour(t, hour))
                                .filter(Boolean);
                            const endingHere = spanEntries.filter((e) => e.isEnd);
                            const isCurrentHour = isViewingToday && nowHour === hour;

                            return `
                                <div class="timeline-slot flex items-stretch gap-2.5 py-2 px-2 rounded-xl ${isCurrentHour ? "bg-pink-500/[0.06]" : ""}" data-drop-hour="${hourStr}">
                                    <button
                                        type="button"
                                        data-click-hour="${hourStr}"
                                        class="w-16 sm:w-20 text-left text-xs font-mono font-bold pt-1 flex-shrink-0 ${isCurrentHour ? "text-pink-500" : "muted-text hover:text-indigo-500"}"
                                        title="Click to schedule at ${label12}"
                                    >
                                        <span>${escapeHtml(label12)}</span>
                                        ${isCurrentHour ? `<span class="block text-[9px] font-sans font-extrabold uppercase tracking-wider text-pink-500">● Now</span>` : ""}
                                    </button>

                                    ${spanEntries.length > 0 ? `
                                        <div class="timeline-span-rail">
                                            ${spanEntries.map(({ task, isFirst, isEnd, endsMidHour }) => {
                                                const baseColor = task._isMirroredSW ? task._swMeta.color : getCategoryMeta(task.category).color;
                                                const activeColor = task.completed ? "#10b981" : baseColor;
                                                const vGrad = task.completed
                                                    ? "linear-gradient(180deg, #10b981 0%, #34d399 50%, #10b981 100%)"
                                                    : getCategoryGradient(baseColor, "180deg");
                                                const tip = `${task.title || task.text} (${formatTimeRange12h(task.time, task.endTime)})`;
                                                const endCls = isEnd ? (endsMidHour ? "is-end-mid" : "is-end") : "";
                                                return `
                                                    <button
                                                        type="button"
                                                        data-jump-task="${escapeHtml(task.id)}"
                                                        class="timeline-span-beam ${isFirst ? "is-first" : ""} ${endCls}"
                                                        style="background-image:${vGrad}; --beam-glow:${activeColor}66;"
                                                        title="${escapeHtml(tip)}"
                                                        aria-label="${escapeHtml(tip)}"
                                                    >
                                                        ${isEnd ? `<span class="timeline-span-cap"></span>` : ""}
                                                    </button>
                                                `;
                                            }).join("")}
                                        </div>
                                    ` : ""}

                                    <div class="flex-1 min-w-0 space-y-2 flex flex-col justify-center">
                                        ${endingHere.length > 0 ? `
                                            <div class="space-y-1.5">
                                                ${endingHere.map(({ task, durMins }) => {
                                                    const baseColor = task._isMirroredSW ? task._swMeta.color : getCategoryMeta(task.category).color;
                                                    const activeColor = task.completed ? "#10b981" : baseColor;
                                                    const hGrad = task.completed
                                                        ? "linear-gradient(90deg, #10b981, #34d399)"
                                                        : getCategoryGradient(baseColor, "90deg");
                                                    const durStr = formatDurationBadge(durMins);
                                                    const statusIcon = task.completed ? "✨" : "🏁";
                                                    const verb = task.completed ? "Finished" : "Ends";
                                                    const tip = `Jump to ${task.title || task.text} (${formatTimeRange12h(task.time, task.endTime)})`;
                                                    return `
                                                        <div class="timeline-finish-row" style="--beam-glow:${activeColor}55;">
                                                            <span class="timeline-finish-connector" style="background:${hGrad};"></span>
                                                            <button
                                                                type="button"
                                                                data-jump-task="${escapeHtml(task.id)}"
                                                                class="timeline-finish-pill ${task.completed ? "is-done" : ""}"
                                                                style="--finish-border:${activeColor}88;"
                                                                title="${escapeHtml(tip)}"
                                                            >
                                                                <span class="timeline-finish-dot" style="background:${activeColor}; color:${activeColor};"></span>
                                                                <span>${statusIcon} ${verb} ${escapeHtml(formatTime12h(task.endTime))}</span>
                                                                ${durStr ? `<span class="opacity-75 font-bold">• ${escapeHtml(durStr)}</span>` : ""}
                                                            </button>
                                                            <span class="timeline-finish-tail" style="background: linear-gradient(90deg, ${activeColor}, transparent);"></span>
                                                        </div>
                                                    `;
                                                }).join("")}
                                            </div>
                                        ` : ""}

                                        ${slotItems.map((t) => t._isMirroredSW ? renderMirroredTimelineCard(t, isViewingToday) : renderTimelineEventCard(t, isViewingToday)).join("")}

                                        ${slotItems.length === 0 ? `
                                            <button type="button" data-click-hour="${hourStr}" class="w-full h-9 text-left px-3 rounded-xl text-[11px] muted-text opacity-0 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 transition-all">
                                                + Schedule at ${escapeHtml(label12)}
                                            </button>
                                        ` : ""}
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </section>

                <aside class="surface-card ${boxAnim} rounded-3xl p-4 sm:p-5 xl:col-span-5 space-y-4" style="--stagger-i: 5;">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                            <span>Tasks &amp; Routines</span>
                        </h2>
                        <span class="text-xs font-semibold px-2.5 py-1 rounded-full subtle-card">${unscheduledTasks.length + visibleMirroredDue.length + visibleMirroredHome.length} items</span>
                    </div>

                    <div class="grid grid-cols-2 gap-2">
                        <select id="myday-cat-filter" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                            <option value="all" ${myDayCategoryFilter === "all" ? "selected" : ""}>All Categories</option>
                            ${TASK_CATEGORIES.map((c) => `<option value="${c.id}" ${myDayCategoryFilter === c.id ? "selected" : ""}>${c.icon} ${c.id}</option>`).join("")}
                        </select>
                        <select id="myday-prio-filter" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                            <option value="all" ${myDayPriorityFilter === "all" ? "selected" : ""}>All Priorities</option>
                            <option value="high" ${myDayPriorityFilter === "high" ? "selected" : ""}>High Priority</option>
                            <option value="medium" ${myDayPriorityFilter === "medium" ? "selected" : ""}>Medium Priority</option>
                            <option value="low" ${myDayPriorityFilter === "low" ? "selected" : ""}>Low Priority</option>
                        </select>
                    </div>

                    <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                        <input type="checkbox" id="myday-show-completed" class="app-checkbox" ${myDayShowCompleted ? "checked" : ""}>
                        <span>Show completed items</span>
                    </label>

                    ${visibleMirroredHome.length > 0 ? `
                        <div class="space-y-2 pb-2 border-b app-border">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text flex items-center justify-between">
                                <span>🏡 Synced from Home &amp; Vehicles</span>
                                <span>${visibleMirroredHome.length}</span>
                            </p>
                            ${visibleMirroredHome.map((h) => renderMirroredHomeCard(h)).join("")}
                        </div>
                    ` : ""}

                    ${(visibleMirroredDue.length > 0 || visibleMirroredUntimedSched.length > 0) ? `
                        <div class="space-y-2 pb-2 border-b app-border">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text flex items-center justify-between">
                                <span>⇄ Synced from School &amp; Work</span>
                                <span>${visibleMirroredDue.length + visibleMirroredUntimedSched.length}</span>
                            </p>
                            ${visibleMirroredDue.map((m) => renderMirroredDueCard(m)).join("")}
                            ${visibleMirroredUntimedSched.map((m) => renderMirroredUntimedScheduleCard(m)).join("")}
                        </div>
                    ` : ""}

                    <div id="unscheduled-dropzone" class="space-y-2.5 min-h-[140px] p-2 rounded-2xl border border-dashed app-border">
                        ${unscheduledTasks.length === 0 ? `
                            <div class="text-center py-8 px-3">
                                <div class="mb-2 flex justify-center">${renderKawaiiIcon("sparkles", { size: "lg" })}</div>
                                <p class="text-xs font-semibold">No anytime tasks for this filter</p>
                                <p class="text-[11px] muted-text mt-0.5">Add a task or drag a timed event here to make it anytime.</p>
                            </div>
                        ` : unscheduledTasks.map((t) => renderFullTaskCard(t)).join("")}
                    </div>
                </aside>
            </div>
        </div>
    `;

    bindMyDayEvents(container, navigate, { mealWeekId, mealDayKey, focusedProfile, dayCelebrations });

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`#hourly-timeline [data-task-card="${safeId}"]`)
                || container.querySelector(`#unscheduled-dropzone [data-task-card="${safeId}"]`)
                || container.querySelector(`[data-task-card="${safeId}"]`)
                || container.querySelector(`[data-sw-card="${safeId}"]`)
                || container.querySelector(`[data-home-mirror-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

function renderMirroredHomeCard(entry) {
    const raw = entry.raw || {};
    const meta = entry.meta || getHomeMirrorMeta(raw);
    const assignee = getProfileById(raw.assignedTo);

    return `
        <div
            data-home-mirror-card="${escapeHtml(entry.homeId)}"
            class="subtle-card p-3 space-y-1.5 ${entry.completed ? "opacity-65" : ""}"
            style="border-left: 4px solid ${entry.completed ? "#10b981" : meta.color};"
        >
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    ${entry.canCheck ? `
                        <input
                            type="checkbox"
                            class="app-checkbox mt-0.5 home-mirror-toggle-cb flex-shrink-0"
                            data-home-id="${escapeHtml(entry.homeId)}"
                            data-legacy-extras-id="${escapeHtml(entry.legacyExtrasId || "")}"
                            ${entry.completed ? "checked" : ""}
                        >
                    ` : `
                        <span class="mt-0.5 flex-shrink-0 text-sm">${meta.icon}</span>
                    `}
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="text-xs sm:text-sm font-extrabold break-words flex items-center gap-1.5 ${entry.completed ? "line-through opacity-75" : ""}">
                            ${renderKawaiiIcon(meta.kwIcon, { size: "xs", animate: false })}
                            <span>${escapeHtml(entry.title)}</span>
                        </p>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${meta.icon} ${escapeHtml(meta.typeLabel)}</span>
                            ${raw.recordType === "vehicle" && raw.mileage ? `<span class="text-[10px] font-semibold px-2 py-0.2 rounded-full subtle-card">🛣️ ${escapeHtml(raw.mileage)} mi</span>` : ""}
                            ${raw.room && raw.recordType !== "vehicle" ? `<span class="text-[10px] font-semibold px-2 py-0.2 rounded-full subtle-card">🏠 ${escapeHtml(raw.room)}</span>` : ""}
                            ${raw.frequency && raw.frequency !== "once" ? `<span class="text-[10px] font-bold px-2 py-0.2 rounded-full subtle-card">🔁 ${escapeHtml(raw.frequency)}</span>` : ""}
                            ${entry.checkTotal > 0 ? `<span class="text-[10px] font-bold px-2 py-0.2 rounded-full subtle-card">☑️ ${entry.checkDone}/${entry.checkTotal}</span>` : ""}
                            ${raw.recordType === "project" && entry.checkTotal === 0 && Number(raw.progress) > 0 ? `<span class="text-[10px] font-bold px-2 py-0.2 rounded-full subtle-card">📊 ${Number(raw.progress)}%</span>` : ""}
                            ${Number(raw.budget) > 0 ? `<span class="text-[10px] font-mono font-bold px-2 py-0.2 rounded-full subtle-card">💰 ${formatCurrency(raw.budget)}</span>` : ""}
                            ${Number(raw.cost) > 0 && raw.recordType !== "utility" ? `<span class="text-[10px] font-mono font-bold px-2 py-0.2 rounded-full subtle-card">💵 ${formatCurrency(raw.cost)}</span>` : ""}
                            ${raw.vendor ? `<span class="text-[10px] font-semibold muted-text truncate">${raw.recordType === "vehicle" ? "🔧" : "👷"} ${escapeHtml(raw.vendor)}</span>` : ""}
                            ${assignee ? renderMiniPersonPill(assignee) : ""}
                        </div>
                    </div>
                </div>
                <button
                    type="button"
                    data-home-jump-subtab="${escapeHtml(meta.subtab)}"
                    data-home-jump-id="${escapeHtml(entry.homeId)}"
                    class="btn-secondary px-2.5 py-1 rounded-full text-[10px] font-bold flex-shrink-0"
                >
                    Home →
                </button>
            </div>
        </div>
    `;
}

function renderMirroredTimelineCard(item, isViewingToday = false) {
    const meta = item._swMeta;
    const grad = getCategoryGradient(meta.color, "90deg");
    const person = getProfileById(item.profileId);

    const startMins = parseTimeToMinutes(item.time);
    const durMins = getTaskDurationMinutes(item.time, item.endTime);
    const hasEnd = durMins > 0 && Boolean(item.endTime);
    const durBadge = formatDurationBadge(durMins);
    const timeRangeLabel = formatTimeRange12h(item.time, item.endTime);

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const effectiveEnd = hasEnd ? startMins + durMins : (startMins !== null ? startMins + 45 : null);

    let barFillPct = hasEnd ? Math.min(100, Math.max(22, Math.round((durMins / 120) * 100))) : 38;
    let isLiveNow = false;
    let statusChip = durBadge ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full subtle-card">⏱️ ${escapeHtml(durBadge)}</span>` : "";

    if (isViewingToday && startMins !== null && effectiveEnd !== null && nowMins >= startMins && nowMins < effectiveEnd) {
        isLiveNow = true;
        barFillPct = Math.max(12, Math.min(100, Math.round(((nowMins - startMins) / Math.max(1, effectiveEnd - startMins)) * 100)));
        statusChip = `<span class="event-live-pill">✨ In Session • ${barFillPct}%</span>`;
    }

    const hasTermSpan = Boolean(item.startDate && item.endDate);

    return `
        <div
            data-task-card="${escapeHtml(item.id)}"
            data-sw-card="${escapeHtml(item._swId)}"
            class="p-3.5 rounded-2xl border app-border bg-white/80 dark:bg-slate-900/70 space-y-2 shadow-sm transition-all ${isLiveNow ? "ring-2 ring-pink-400/70" : ""}"
            style="border-left: 4px solid ${meta.color};"
        >
            <div class="flex items-start justify-between gap-2.5">
                <div class="min-w-0 flex-1 space-y-1.5">
                    <p class="text-sm font-extrabold break-words flex items-center gap-1.5">
                        ${renderKawaiiIcon(meta.kwIcon, { size: "xs", animate: false })}
                        <span>${escapeHtml(item.title)}</span>
                    </p>

                    <div class="event-graphic-bar-wrap space-y-1.5">
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                            <span class="text-[11px] font-mono font-extrabold flex items-center gap-1">
                                <span>⏰</span>
                                <span>${escapeHtml(timeRangeLabel)}</span>
                            </span>
                            ${statusChip}
                        </div>
                        <div class="event-graphic-track">
                            <div class="event-graphic-fill" style="width: ${barFillPct}%; background: ${grad};"></div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${meta.isWork ? "💼" : "🎒"} ${escapeHtml(meta.typeLabel)}</span>
                        ${renderMirroredWorkScopeBadge(item._swRaw)}
                        ${item.recurring === "weekly" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${hasTermSpan ? `${escapeHtml(formatDateShort(item.startDate))} – ${escapeHtml(formatDateShort(item.endDate))}` : "Weekly"}</span>` : ""}
                        ${person ? renderMiniPersonPill(person) : ""}
                    </div>
                    ${item.location ? `<p class="text-xs">${renderLocationLinkHtml(item.location)}</p>` : ""}
                </div>

                <button
                    type="button"
                    data-sw-jump-view="${escapeHtml(meta.view)}"
                    data-sw-jump-subtab="${escapeHtml(meta.subtab)}"
                    data-sw-jump-id="${escapeHtml(item._swId)}"
                    class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold flex-shrink-0"
                    title="Open in ${meta.isWork ? "Work" : "School"}"
                >
                    ${meta.isWork ? "Work →" : "School →"}
                </button>
            </div>
        </div>
    `;
}

function renderMirroredDueCard(item) {
    const meta = item._swMeta;
    const person = getProfileById(item.profileId);

    return `
        <div
            data-sw-card="${escapeHtml(item._swId)}"
            class="subtle-card p-3 space-y-1.5 ${item.completed ? "opacity-65" : ""}"
            style="border-left: 4px solid ${item.completed ? "#10b981" : meta.color};"
        >
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <input
                        type="checkbox"
                        class="app-checkbox mt-0.5 sw-mirror-toggle-cb flex-shrink-0"
                        data-sw-id="${escapeHtml(item._swId)}"
                        data-sw-kind="${escapeHtml(item._swRaw.kind || "")}"
                        ${item.completed ? "checked" : ""}
                    >
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="text-xs sm:text-sm font-extrabold break-words flex items-center gap-1.5 ${item.completed ? "line-through opacity-75" : ""}">
                            ${renderKawaiiIcon(meta.kwIcon, { size: "xs", animate: false })}
                            <span>${escapeHtml(item.title)}</span>
                        </p>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${meta.isWork ? "💼" : "🎒"} ${escapeHtml(meta.typeLabel)}</span>
                            ${renderMirroredWorkScopeBadge(item._swRaw)}
                            ${item.permitNumber ? `<span class="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10">#${escapeHtml(item.permitNumber)}</span>` : ""}
                            ${item.subject ? `<span class="text-[10px] font-semibold muted-text truncate">${escapeHtml(item.subject)}</span>` : ""}
                            ${item.checkTotal > 0 ? `<span class="text-[10px] font-bold px-2 py-0.2 rounded-full subtle-card">☑️ ${item.checkDone}/${item.checkTotal}</span>` : ""}
                            ${person ? renderMiniPersonPill(person) : ""}
                        </div>
                        ${item.location ? `<p class="text-[11px]">${renderLocationLinkHtml(item.location)}</p>` : ""}
                    </div>
                </div>
                <button
                    type="button"
                    data-sw-jump-view="${escapeHtml(meta.view)}"
                    data-sw-jump-subtab="${escapeHtml(meta.subtab)}"
                    data-sw-jump-id="${escapeHtml(item._swId)}"
                    class="btn-secondary px-2.5 py-1 rounded-full text-[10px] font-bold flex-shrink-0"
                >
                    ${meta.isWork ? "Work →" : "School →"}
                </button>
            </div>
        </div>
    `;
}

function renderMirroredUntimedScheduleCard(item) {
    const meta = item._swMeta;
    const person = getProfileById(item.profileId);

    return `
        <div
            data-sw-card="${escapeHtml(item._swId)}"
            class="subtle-card p-3 flex items-start justify-between gap-2"
            style="border-left: 4px solid ${meta.color};"
        >
            <div class="min-w-0 flex-1 space-y-1">
                <p class="text-xs sm:text-sm font-extrabold break-words flex items-center gap-1.5">
                    ${renderKawaiiIcon(meta.kwIcon, { size: "xs", animate: false })}
                    <span>${escapeHtml(item.title)}</span>
                </p>
                <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${meta.isWork ? "💼" : "🎒"} ${escapeHtml(meta.typeLabel)}</span>
                    ${renderMirroredWorkScopeBadge(item._swRaw)}
                    ${person ? renderMiniPersonPill(person) : ""}
                </div>
                ${item.location ? `<p class="text-xs">${renderLocationLinkHtml(item.location)}</p>` : ""}
            </div>
            <button
                type="button"
                data-sw-jump-view="${escapeHtml(meta.view)}"
                data-sw-jump-subtab="${escapeHtml(meta.subtab)}"
                data-sw-jump-id="${escapeHtml(item._swId)}"
                class="btn-secondary px-2.5 py-1 rounded-full text-[10px] font-bold flex-shrink-0"
            >
                ${meta.isWork ? "Work →" : "School →"}
            </button>
        </div>
    `;
}

function renderTimelineEventCard(task, isViewingToday = false) {
    const cat = getCategoryMeta(task.category);
    const grad = getCategoryGradient(cat.color, "90deg");
    const prio = PRIORITY_META[task.priority || "medium"] || PRIORITY_META.medium;
    const person = getProfileById(task.profileId);
    const isAppt = isAppointmentTask(task);
    const kwIcon = isAppt ? "appointment" : getCategoryKawaiiIcon(task.category);

    const startMins = parseTimeToMinutes(task.time);
    const durMins = getTaskDurationMinutes(task.time, task.endTime);
    const hasEnd = durMins > 0 && Boolean(task.endTime);
    const durBadge = formatDurationBadge(durMins);
    const timeRangeLabel = formatTimeRange12h(task.time, task.endTime);

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const effectiveEnd = hasEnd ? startMins + durMins : (startMins !== null ? startMins + 45 : null);

    let barFillPct = hasEnd ? Math.min(100, Math.max(22, Math.round((durMins / 120) * 100))) : 38;
    let isLiveNow = false;
    let statusChip = "";

    if (task.completed) {
        barFillPct = 100;
        statusChip = `<span class="event-done-pill">✓ Done${durBadge ? ` • ${escapeHtml(durBadge)}` : ""}</span>`;
    } else if (isViewingToday && startMins !== null && effectiveEnd !== null && nowMins >= startMins && nowMins < effectiveEnd) {
        isLiveNow = true;
        barFillPct = Math.max(12, Math.min(100, Math.round(((nowMins - startMins) / Math.max(1, effectiveEnd - startMins)) * 100)));
        statusChip = `<span class="event-live-pill">✨ Happening Now • ${barFillPct}%</span>`;
    } else if (durBadge) {
        statusChip = `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full subtle-card">⏱️ ${escapeHtml(durBadge)}</span>`;
    }

    const borderAccent = task.completed ? "#10b981" : cat.color;

    return `
        <div
            draggable="true"
            data-task-card="${escapeHtml(task.id)}"
            class="draggable-event p-3.5 rounded-2xl border app-border bg-white/80 dark:bg-slate-900/70 space-y-2.5 shadow-sm transition-all ${task.completed ? "opacity-85" : ""} ${isLiveNow ? "ring-2 ring-pink-400/70" : ""}"
            style="border-left: 4px solid ${borderAccent};"
        >
            <div class="flex items-start justify-between gap-2.5">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <input type="checkbox" class="app-checkbox mt-0.5 task-complete-cb flex-shrink-0" data-task-id="${escapeHtml(task.id)}" ${task.completed ? "checked" : ""}>
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <p class="text-sm font-extrabold break-words flex items-center gap-1.5 ${task.completed ? "line-through opacity-80" : ""}">
                            ${renderKawaiiIcon(kwIcon, { size: "xs", animate: false })}
                            <span>${escapeHtml(task.title || task.text)}</span>
                        </p>

                        <div class="event-graphic-bar-wrap space-y-1.5">
                            <div class="flex flex-wrap items-center justify-between gap-1.5">
                                <span class="text-[11px] font-mono font-extrabold flex items-center gap-1">
                                    <span>⏰</span>
                                    <span>${escapeHtml(timeRangeLabel)}</span>
                                </span>
                                ${statusChip}
                            </div>
                            <div class="event-graphic-track">
                                <div
                                    class="event-graphic-fill"
                                    style="width: ${barFillPct}%; background: ${task.completed ? "linear-gradient(90deg, #10b981, #34d399)" : grad};"
                                ></div>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${prio.badge}">${prio.icon} ${prio.label}</span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(task.category || "Personal")}</span>
                            ${person ? renderMiniPersonPill(person) : ""}
                            ${task.recurring && task.recurring !== "none" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(task.recurring)}</span>` : ""}
                        </div>
                        ${(!isAppt && task.location) ? `<p class="text-xs">${renderLocationLinkHtml(task.location)}</p>` : ""}
                    </div>
                </div>
                <div class="flex items-center gap-1 flex-shrink-0">
                    <button type="button" class="edit-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(task.id)}" title="Edit">
                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                    </button>
                    <button type="button" class="del-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(task.id)}" title="Delete">
                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                    </button>
                </div>
            </div>

            ${isAppt ? renderAppointmentDetailsSnippet(task, { compact: false, showWrapUpBtn: true }) : ""}
            ${renderTaskNotesBox(task.notes)}
            ${renderSubtasksMini(task)}
        </div>
    `;
}

function renderFullTaskCard(task) {
    const cat = getCategoryMeta(task.category);
    const prio = PRIORITY_META[task.priority || "medium"] || PRIORITY_META.medium;
    const person = getProfileById(task.profileId);
    const isAppt = isAppointmentTask(task);
    const kwIcon = isAppt ? "appointment" : getCategoryKawaiiIcon(task.category);

    return `
        <div
            draggable="true"
            data-task-card="${escapeHtml(task.id)}"
            class="draggable-event subtle-card p-3.5 space-y-2.5 ${task.completed ? "opacity-75" : ""}"
            style="border-left: 4px solid ${task.completed ? "#10b981" : cat.color};"
        >
            <div class="flex items-start justify-between gap-2.5">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <input type="checkbox" class="app-checkbox mt-0.5 task-complete-cb flex-shrink-0" data-task-id="${escapeHtml(task.id)}" ${task.completed ? "checked" : ""}>
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <p class="text-sm font-extrabold break-words flex items-center gap-1.5 ${task.completed ? "line-through opacity-75" : ""}">
                            ${renderKawaiiIcon(kwIcon, { size: "xs", animate: false })}
                            <span>${escapeHtml(task.title || task.text)}</span>
                        </p>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${prio.badge}">${prio.icon} ${prio.label}</span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(task.category || "Personal")}</span>
                            ${person ? renderMiniPersonPill(person) : ""}
                            ${task.recurring && task.recurring !== "none" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(task.recurring)}</span>` : ""}
                        </div>
                        ${(!isAppt && task.location) ? `<p class="text-xs">${renderLocationLinkHtml(task.location)}</p>` : ""}
                    </div>
                </div>
                <div class="flex items-center gap-1 flex-shrink-0">
                    <button type="button" class="edit-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(task.id)}" title="Edit">
                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                    </button>
                    <button type="button" class="del-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(task.id)}" title="Delete">
                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                    </button>
                </div>
            </div>

            ${isAppt ? renderAppointmentDetailsSnippet(task, { compact: false, showWrapUpBtn: true }) : ""}
            ${renderTaskNotesBox(task.notes)}
            ${renderSubtasksMini(task)}
        </div>
    `;
}

function renderCompactTaskCard(task, isOverdue = false) {
    const isAppt = isAppointmentTask(task);
    const kwIcon = isAppt ? "appointment" : getCategoryKawaiiIcon(task.category);
    const person = getProfileById(task.profileId);
    const timeRange = formatTimeRange12h(task.time, task.endTime);

    return `
        <div data-task-card="${escapeHtml(task.id)}" class="p-3 rounded-2xl bg-white/70 dark:bg-black/20 border app-border space-y-2">
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <input type="checkbox" class="app-checkbox mt-0.5 task-complete-cb flex-shrink-0" data-task-id="${escapeHtml(task.id)}" ${task.completed ? "checked" : ""}>
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="text-xs font-extrabold break-words flex items-center gap-1.5">
                            ${renderKawaiiIcon(kwIcon, { size: "xs", animate: false })}
                            <span>${escapeHtml(task.title || task.text)}</span>
                        </p>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] ${isOverdue ? "text-rose-500 font-bold" : "muted-text"}">${escapeHtml(formatDateShort(task.date))}${timeRange ? ` • ${escapeHtml(timeRange)}` : ""}</span>
                            ${person ? renderMiniPersonPill(person) : ""}
                        </div>
                        ${(!isAppt && task.location) ? `<p class="text-xs">${renderLocationLinkHtml(task.location)}</p>` : ""}
                    </div>
                </div>
                <div class="flex items-center gap-1 flex-shrink-0">
                    <button type="button" class="edit-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(task.id)}" title="Edit">
                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                    </button>
                    <button type="button" class="del-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(task.id)}" title="Delete">
                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                    </button>
                </div>
            </div>
            ${isAppt ? renderAppointmentDetailsSnippet(task, { compact: false, showWrapUpBtn: true }) : ""}
            ${renderTaskNotesBox(task.notes)}
            ${renderSubtasksMini(task)}
        </div>
    `;
}

function renderCalendarDetailCard(ev) {
    const raw = ev.raw || {};
    const person = getProfileById(raw.profileId);

    if (ev.kind === "nestvaca" && ev.trip && ev.day) {
        const { trip, day } = ev;
        const dayBookings = (trip.reservations || []).filter((r) => r.startDate === day.isoDate);
        const stops = Array.isArray(day.events) ? day.events : [];

        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" class="subtle-card rounded-2xl overflow-hidden border border-orange-400/45 shadow-sm">
                <div class="relative h-24 p-3 flex flex-col justify-between text-white" style="background: #0f172a;">
                    <img src="${escapeHtml(day.coverPhoto || trip.coverPhoto)}" alt="${escapeHtml(day.location || trip.title)}" class="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none" loading="lazy">
                    <div class="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-slate-950/30 pointer-events-none"></div>
                    <div class="relative z-10 flex items-center justify-between gap-2">
                        <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-black/45 border border-white/25 backdrop-blur-md">✈️ NestVaca • Day ${day.dayNumber}/${trip.totalDays}</span>
                        <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-black/45 border border-white/25 backdrop-blur-md">${escapeHtml(trip.stageMeta?.icon || "")} ${escapeHtml(trip.stageMeta?.label || "Trip")}</span>
                    </div>
                    <div class="relative z-10 min-w-0">
                        <p class="font-display font-extrabold text-sm truncate">${escapeHtml(trip.title)}</p>
                        <p class="text-[11px] text-white/85 truncate">${day.location ? `📍 ${escapeHtml(day.location)}` : escapeHtml(day.subtitle || day.title)}</p>
                    </div>
                </div>

                <div class="p-3.5 space-y-2.5">
                    ${trip.locked ? `
                        <p class="text-xs muted-text">🔒 Stops &amp; Booki confirmations are protected by your NestVaca PIN.</p>
                    ` : `
                        ${stops.length > 0 ? `
                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Itinerary Stops (${stops.length})</p>
                                ${stops.slice(0, 4).map((st) => `
                                    <button
                                        type="button"
                                        data-planner-vaca-open="1"
                                        data-vaca-trip-id="${escapeHtml(trip.id)}"
                                        data-vaca-tab="schedule"
                                        data-vaca-day-id="${escapeHtml(day.id)}"
                                        data-vaca-event-id="${escapeHtml(st.id)}"
                                        class="w-full text-left px-2.5 py-1.5 rounded-xl bg-white/45 dark:bg-black/20 hover:brightness-105 text-xs flex items-center justify-between gap-2 cursor-pointer"
                                    >
                                        <span class="truncate font-semibold ${st.completed ? "line-through opacity-60" : ""}">${st.isFixed ? "🔒 " : ""}${escapeHtml(st.text)}</span>
                                        ${st.time ? `<span class="text-[10px] font-mono muted-text flex-shrink-0">${escapeHtml(st.time.split("–")[0].trim())}</span>` : ""}
                                    </button>
                                `).join("")}
                                ${stops.length > 4 ? `<p class="text-[10.5px] muted-text pl-1">+${stops.length - 4} more stop${stops.length - 4 === 1 ? "" : "s"} in NestVaca</p>` : ""}
                            </div>
                        ` : `<p class="text-xs muted-text">No stops added for this day yet.</p>`}

                        ${dayBookings.length > 0 ? `
                            <div class="flex flex-wrap gap-1.5 pt-1">
                                ${dayBookings.map((bk) => `
                                    <button
                                        type="button"
                                        data-planner-vaca-open="1"
                                        data-vaca-trip-id="${escapeHtml(trip.id)}"
                                        data-vaca-tab="booki"
                                        data-vaca-reservation-id="${escapeHtml(bk.id)}"
                                        class="px-2.5 py-1 rounded-full subtle-card text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <span>🎟️</span>
                                        <span class="truncate max-w-[160px]">${escapeHtml(bk.title)}</span>
                                    </button>
                                `).join("")}
                            </div>
                        ` : ""}
                    `}

                    <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t app-border">
                        <button
                            type="button"
                            data-planner-vaca-open="1"
                            data-vaca-trip-id="${escapeHtml(trip.id)}"
                            data-vaca-tab="${trip.locked ? "dashboard" : "schedule"}"
                            data-vaca-day-id="${escapeHtml(day.id)}"
                            data-vaca-date="${escapeHtml(day.isoDate)}"
                            class="btn-primary px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                        >Open Day in NestVaca →</button>
                        <button
                            type="button"
                            data-planner-vaca-open="1"
                            data-vaca-trip-id="${escapeHtml(trip.id)}"
                            data-vaca-tab="mapify"
                            data-vaca-day-id="${escapeHtml(day.id)}"
                            data-vaca-date="${escapeHtml(day.isoDate)}"
                            class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                        >🗺️ Mapify</button>
                    </div>
                </div>
            </article>
        `;
    }

    if (ev.kind === "nestvaca_booking" && ev.trip && ev.booking) {
        const { trip, booking } = ev;
        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" class="subtle-card p-3.5 space-y-2" style="border-left: 4px solid #f97316;">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="text-sm font-extrabold break-words">🎟️ ${escapeHtml(booking.title)}</p>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">✈️ ${escapeHtml(trip.title)}</span>
                            ${booking.startTime ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full subtle-card">⏰ ${escapeHtml(formatTime12h(booking.startTime))}</span>` : ""}
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">${booking.status === "confirmed" ? "✅ Confirmed" : "⏳ Pending"}</span>
                        </div>
                        ${booking.location ? `<p class="text-xs">${renderLocationLinkHtml(booking.location)}</p>` : ""}
                    </div>
                    <button
                        type="button"
                        data-planner-vaca-open="1"
                        data-vaca-trip-id="${escapeHtml(trip.id)}"
                        data-vaca-tab="booki"
                        data-vaca-reservation-id="${escapeHtml(booking.id)}"
                        class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold flex-shrink-0 cursor-pointer"
                    >Booki →</button>
                </div>
            </article>
        `;
    }

    if (ev.kind === "task") {
        const prio = PRIORITY_META[raw.priority || "medium"] || PRIORITY_META.medium;
        const isAppt = ev.isAppointment;
        const catLabel = isAppt ? "Appointment" : (raw.category || "Personal");
        const timeRange = formatTimeRange12h(raw.time, raw.endTime);
        const durBadge = formatDurationBadge(getTaskDurationMinutes(raw.time, raw.endTime));

        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" class="subtle-card p-3.5 space-y-2.5 ${ev.completed ? "opacity-85" : ""}" style="border-left: 4px solid ${ev.completed ? "#10b981" : ev.color};">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5 min-w-0 flex-1">
                        <input type="checkbox" class="app-checkbox mt-0.5 task-complete-cb flex-shrink-0" data-task-id="${escapeHtml(ev.id)}" ${ev.completed ? "checked" : ""}>
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <p class="text-sm font-extrabold break-words flex items-center gap-1.5 ${ev.completed ? "line-through opacity-75" : ""}">
                                ${renderKawaiiIcon(ev.kwIcon, { size: "xs", animate: false })}
                                <span>${escapeHtml(ev.title)}</span>
                            </p>

                            <div class="flex flex-wrap items-center gap-1.5">
                                ${timeRange ? `<span class="text-[10.5px] font-mono font-extrabold px-2 py-0.5 rounded-full app-pill">⏰ ${escapeHtml(timeRange)}${durBadge ? ` (${escapeHtml(durBadge)})` : ""}</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(catLabel)}</span>
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${prio.badge}">${prio.icon} ${prio.label}</span>
                                ${person ? renderMiniPersonPill(person) : ""}
                                ${raw.recurring && raw.recurring !== "none" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(raw.recurring)}</span>` : ""}
                                ${ev.completed ? `<span class="event-done-pill">✓ Completed</span>` : ""}
                            </div>

                            ${(!isAppt && raw.location) ? `<p class="text-xs">${renderLocationLinkHtml(raw.location)}</p>` : ""}
                        </div>
                    </div>

                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" class="edit-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(ev.id)}" title="Edit">
                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                        </button>
                        <button type="button" class="del-task-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-task-id="${escapeHtml(ev.id)}" title="Delete">
                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                        </button>
                    </div>
                </div>

                ${isAppt ? renderAppointmentDetailsSnippet(raw, { compact: false, showWrapUpBtn: true }) : ""}
                ${renderTaskNotesBox(raw.notes)}
                ${renderSubtasksMini(raw)}
            </article>
        `;
    }

    if (ev.isCelebration && ev.celebration) {
        const cel = ev.celebration;
        const summary = ev.summary || getCelebrationSummaryForYear(cel);
        const ms = summary.milestone;
        const phase = ev.phase || summary.phase || getCelebrationPhase(cel);
        const cover = ev.cover || resolveCelebrationCoverVisual(cel);
        const celIcon = getCelebrationIcon(cel);
        const labelCatalog = getCelebrationLabelsCatalog();
        const labels = (cel.labels || []).map((lid) => labelCatalog.find((x) => x.id === lid)).filter(Boolean);

        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" class="subtle-card rounded-2xl overflow-hidden shadow-xs">
                <div class="h-2.5 w-full relative ${cover.patternCls}" style="background:${escapeHtml(cover.css)};"></div>
                <div class="p-3.5 space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="wk-label-pill !text-[10px]" style="background:${escapeHtml(cover.accent)};">${escapeHtml(ms.badge)}</span>
                                ${labels.slice(0, 2).map((lb) => `<span class="wk-label-pill !text-[9.5px]" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                ${cel.time ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full subtle-card">⏰ ${escapeHtml(formatTime12h(cel.time))}</span>` : ""}
                            </div>

                            <p class="font-display text-sm sm:text-base font-extrabold break-words">${escapeHtml(summary.richTitle)}</p>

                            ${(cel.type === "anniversary" && ms.years > 0)
                                ? `<p class="text-[11px] font-bold secondary-text">${celIcon} ${escapeHtml(ms.specialTag)}</p>`
                                : (cel.type === "birthday" && ms.years > 0)
                                    ? `<p class="text-[11px] font-bold secondary-text">🎈 ${escapeHtml(ms.specialTag)}</p>`
                                    : ""}
                        </div>

                        ${cel.honorees.length > 0 ? `
                            <div class="flex items-center -space-x-1.5 flex-shrink-0">
                                ${cel.honorees.slice(0, 3).map((p) => renderAnimatedAvatar(p.avatar, { size: "sm", photoUrl: p.photoUrl || "", name: p.name, interactive: false })).join("")}
                            </div>
                        ` : `<span class="text-2xl flex-shrink-0">${celIcon}</span>`}
                    </div>

                    ${(ms.traditionalGift || cel.budget > 0 || summary.prepTotal > 0 || summary.wishCount > 0) ? `
                        <div class="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                            ${ms.traditionalGift ? `<span class="wk-card-pro-pill">🎁 ${escapeHtml(ms.traditionalGift)} / ${escapeHtml(ms.modernGift)}${ms.flower ? ` • 🌸 ${escapeHtml(ms.flower)}` : ""}</span>` : ""}
                            ${cel.budget > 0 ? `<span class="wk-card-pro-pill font-mono">💰 ${formatCurrency(cel.budget)}</span>` : ""}
                            ${summary.prepTotal > 0 ? `<span class="wk-card-pro-pill ${summary.prepDone === summary.prepTotal ? "text-emerald-600 dark:text-emerald-300" : ""}">☑️ Prep ${summary.prepDone}/${summary.prepTotal}</span>` : ""}
                            ${summary.wishCount > 0 ? `<span class="wk-card-pro-pill">💌 ${summary.wishCount} wish${summary.wishCount === 1 ? "" : "es"}</span>` : ""}
                        </div>
                    ` : ""}

                    ${cel.venue ? `<p class="text-xs">${renderLocationLinkHtml(cel.venue)}</p>` : ""}
                    ${cel.customMessage ? `<p class="text-xs italic secondary-text">"${escapeHtml(cel.customMessage)}"</p>` : ""}

                    <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t app-border">
                        ${phase.showFestiveIcon ? `<button type="button" data-cal-cel-celebrate="${escapeHtml(cel.celebrationKey)}" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-extrabold">🎉 Celebrate</button>` : ""}
                        ${phase.isMemory ? `<button type="button" data-cal-cel-memory="${escapeHtml(cel.celebrationKey)}" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-extrabold">📸 Capture Memory</button>` : ""}
                        <button type="button" data-cal-cel-studio="${escapeHtml(cel.celebrationKey)}" class="btn-primary px-3 py-1 rounded-full text-[11px] font-bold">✨ Open Studio →</button>
                    </div>
                </div>
            </article>
        `;
    }

    if (ev.kind === "home") {
        const meta = ev.meta || getHomeMirrorMeta(raw);
        const assignee = getProfileById(raw.assignedTo);
        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" data-home-mirror-card="${escapeHtml(ev.homeId)}" class="subtle-card p-3.5 space-y-2 ${ev.completed ? "opacity-75" : ""}" style="border-left: 4px solid ${ev.completed ? "#10b981" : ev.color};">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5 min-w-0 flex-1">
                        ${ev.canCheck ? `
                            <input
                                type="checkbox"
                                class="app-checkbox mt-0.5 home-mirror-toggle-cb flex-shrink-0"
                                data-home-id="${escapeHtml(ev.homeId)}"
                                data-legacy-extras-id="${escapeHtml(ev.legacyExtrasId || "")}"
                                ${ev.completed ? "checked" : ""}
                            >
                        ` : `
                            <span class="mt-0.5 flex-shrink-0">${renderKawaiiIcon(ev.kwIcon, { size: "sm", animate: false })}</span>
                        `}
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <p class="text-sm font-extrabold break-words ${ev.completed ? "line-through opacity-70" : ""}">${escapeHtml(ev.title)}</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${meta.icon} ${escapeHtml(meta.typeLabel)}</span>
                                ${raw.recordType === "vehicle" && raw.mileage ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full subtle-card">🛣️ ${escapeHtml(raw.mileage)} mi</span>` : ""}
                                ${raw.recordType === "vehicle" && raw.startDate ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full subtle-card">🗓️ Start ${escapeHtml(formatDateShort(raw.startDate))}</span>` : ""}
                                ${raw.room && raw.recordType !== "vehicle" ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full subtle-card">🏠 ${escapeHtml(raw.room)}</span>` : ""}
                                ${raw.frequency && raw.frequency !== "once" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(raw.frequency)}</span>` : ""}
                                ${ev.checkTotal > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">☑️ ${ev.checkDone}/${ev.checkTotal}</span>` : ""}
                                ${raw.recordType === "project" && ev.checkTotal === 0 && Number(raw.progress) > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">📊 ${Number(raw.progress)}%</span>` : ""}
                                ${Number(raw.budget) > 0 ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full subtle-card">💰 ${formatCurrency(raw.budget)}</span>` : ""}
                                ${Number(raw.cost) > 0 && raw.recordType !== "utility" ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full subtle-card">💵 ${formatCurrency(raw.cost)}</span>` : ""}
                                ${raw.vendor ? `<span class="text-[10px] font-semibold muted-text">${raw.recordType === "vehicle" ? "🔧" : "👷"} ${escapeHtml(raw.vendor)}</span>` : ""}
                                ${raw.brand || raw.model ? `<span class="text-[10px] font-semibold muted-text">${escapeHtml([raw.brand, raw.model].filter(Boolean).join(" • "))}</span>` : ""}
                                ${assignee ? renderMiniPersonPill(assignee) : ""}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        data-home-jump-subtab="${escapeHtml(meta.subtab)}"
                        data-home-jump-id="${escapeHtml(ev.homeId)}"
                        class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold flex-shrink-0"
                    >
                        Home →
                    </button>
                </div>
                ${renderTaskNotesBox(raw.notes)}
            </article>
        `;
    }

    if (ev.kind === "reminder") {
        const meta = getReminderMeta(raw.type);
        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" class="subtle-card p-3.5 space-y-2 ${ev.completed ? "opacity-70" : ""}" style="border-left: 4px solid ${ev.color};">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5 min-w-0 flex-1">
                        <span class="mt-0.5 flex-shrink-0">${renderKawaiiIcon(ev.kwIcon, { size: "sm", animate: false })}</span>
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <p class="text-sm font-extrabold break-words ${ev.completed ? "line-through opacity-70" : ""}">${escapeHtml(ev.title)}</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${escapeHtml(meta.label)}</span>
                                ${ev.time ? `<span class="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full subtle-card">⏰ ${escapeHtml(formatTime12h(ev.time))}</span>` : ""}
                                ${person ? renderMiniPersonPill(person) : ""}
                                ${raw.recurring && raw.recurring !== "once" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(raw.recurring)}</span>` : ""}
                                ${raw.leadDays ? `<span class="text-[10px] font-semibold muted-text">🔔 ${Number(raw.leadDays)}d ahead</span>` : ""}
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" class="edit-rem-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-rem-id="${escapeHtml(ev.id)}" title="Edit">
                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                        </button>
                        <button type="button" class="del-rem-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-rem-id="${escapeHtml(ev.id)}" title="Delete">
                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                        </button>
                    </div>
                </div>
                ${renderTaskNotesBox(raw.notes)}
            </article>
        `;
    }

    if (ev.kind === "school" || ev.kind === "work") {
        const meta = getSchoolWorkMirrorMeta(raw);
        const canCheck = isCompletableSchoolWorkEntry(raw);
        const timeRange = formatTimeRange12h(ev.time, ev.endTime);
        const clCounts = getMirroredChecklistCounts(raw);
        const hasTermSpan = Boolean(raw.startDate && raw.endDate);

        return `
            <article data-cal-item-id="${escapeHtml(ev.id)}" data-sw-card="${escapeHtml(raw.id || ev.id)}" class="subtle-card p-3.5 space-y-2 ${ev.completed ? "opacity-75" : ""}" style="border-left: 4px solid ${ev.completed ? "#10b981" : ev.color};">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5 min-w-0 flex-1">
                        ${canCheck ? `
                            <input type="checkbox" class="app-checkbox mt-0.5 sw-mirror-toggle-cb flex-shrink-0" data-sw-id="${escapeHtml(raw.id)}" data-sw-kind="${escapeHtml(raw.kind || "")}" ${ev.completed ? "checked" : ""}>
                        ` : `
                            <span class="mt-0.5 flex-shrink-0">${renderKawaiiIcon(ev.kwIcon, { size: "sm", animate: false })}</span>
                        `}
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <p class="text-sm font-extrabold break-words ${ev.completed ? "line-through opacity-70" : ""}">${escapeHtml(ev.title)}</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${meta.isWork ? "💼" : "🎒"} ${escapeHtml(meta.typeLabel)}</span>
                                ${renderMirroredWorkScopeBadge(raw)}
                                ${raw.permitNumber ? `<span class="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10">#${escapeHtml(raw.permitNumber)}</span>` : ""}
                                ${timeRange ? `<span class="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full subtle-card">⏰ ${escapeHtml(timeRange)}</span>` : ""}
                                ${ev.isRecurringBlock ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${hasTermSpan ? `${escapeHtml(formatDateShort(raw.startDate))} – ${escapeHtml(formatDateShort(raw.endDate))}` : "Weekly"}</span>` : ""}
                                ${clCounts.total > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">☑️ ${clCounts.done}/${clCounts.total}</span>` : ""}
                                ${person ? renderMiniPersonPill(person) : ""}
                            </div>
                            ${raw.location ? `<p class="text-xs">${renderLocationLinkHtml(raw.location)}</p>` : ""}
                        </div>
                    </div>
                    <button
                        type="button"
                        data-sw-jump-view="${escapeHtml(meta.view)}"
                        data-sw-jump-subtab="${escapeHtml(meta.subtab)}"
                        data-sw-jump-id="${escapeHtml(raw.id || "")}"
                        class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold flex-shrink-0"
                    >
                        ${meta.isWork ? "Work →" : "School →"}
                    </button>
                </div>
                ${renderTaskNotesBox(raw.notes)}
            </article>
        `;
    }

    return "";
}

function bindMyDayEvents(container, navigate, { mealWeekId, mealDayKey, focusedProfile, dayCelebrations = [] } = {}) {
    container.querySelector("#myday-prev-btn")?.addEventListener("click", () => {
        myDayDateISO = shiftISO(myDayDateISO, -1);
        renderMyDay(container, navigate, { animate: false });
    });
    container.querySelector("#myday-next-btn")?.addEventListener("click", () => {
        myDayDateISO = shiftISO(myDayDateISO, 1);
        renderMyDay(container, navigate, { animate: false });
    });
    container.querySelector("#myday-today-btn")?.addEventListener("click", () => {
        myDayDateISO = getTodayISO();
        renderMyDay(container, navigate, { animate: false });
    });
    container.querySelector("#myday-date-picker")?.addEventListener("change", (e) => {
        if (e.target.value) {
            myDayDateISO = e.target.value;
            renderMyDay(container, navigate, { animate: false });
        }
    });
    container.querySelector("#myday-vaca-toggle")?.addEventListener("click", () => {
        myDayVacaCollapsed = !myDayVacaCollapsed;
        renderMyDay(container, navigate, { animate: false });
    });
    container.querySelector("#myday-add-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: myDayDateISO }));
    container.querySelector("#myday-add-appt-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: myDayDateISO, category: "Appointment" }));
    container.querySelector("#myday-jump-calendar")?.addEventListener("click", () => navigate("calendar"));
    container.querySelector("#myday-jump-meals")?.addEventListener("click", () => navigate("meals"));

    container.querySelectorAll("[data-myday-cel-celebrate]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const cel = dayCelebrations.find((c) => c.celebrationKey === btn.dataset.mydayCelCelebrate);
            if (cel) launchCelebrationTakeover(cel);
        });
    });
    container.querySelectorAll("[data-myday-cel-memory]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const cel = dayCelebrations.find((c) => c.celebrationKey === btn.dataset.mydayCelMemory);
            if (cel) openCelebrationStudioModal(cel, { initialRightTab: "memory" });
        });
    });
    container.querySelectorAll("[data-myday-cel-studio]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const cel = dayCelebrations.find((c) => c.celebrationKey === btn.dataset.mydayCelStudio);
            if (cel) openCelebrationStudioModal(cel);
        });
    });

    container.querySelectorAll("[data-myday-meal-eaten]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!focusedProfile || !mealWeekId || !mealDayKey) return;
            const slotKey = btn.dataset.mydayMealEaten;
            const cur = Boolean(state.healthLogs[`${focusedProfile.id}_${mealWeekId}`]?.mealCheckins?.[mealDayKey]?.[slotKey]);
            await toggleMyDayMealEaten(focusedProfile.id, mealWeekId, mealDayKey, slotKey, !cur);
            if (!cur) {
                const rect = btn.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked eaten for ${focusedProfile.name}!`, "success");
            }
        });
    });

    container.querySelector("#myday-cat-filter")?.addEventListener("change", (e) => {
        myDayCategoryFilter = e.target.value;
        renderMyDay(container, navigate, { animate: false });
    });
    container.querySelector("#myday-prio-filter")?.addEventListener("change", (e) => {
        myDayPriorityFilter = e.target.value;
        renderMyDay(container, navigate, { animate: false });
    });
    container.querySelector("#myday-show-completed")?.addEventListener("change", (e) => {
        myDayShowCompleted = e.target.checked;
        renderMyDay(container, navigate, { animate: false });
    });

    container.querySelector("#reschedule-all-overdue-btn")?.addEventListener("click", async () => {
        const overdue = getOverdueTasks(state.activeProfileId);
        const today = getTodayISO();
        await Promise.all(
            overdue.map((t) => updateDoc(householdDocRef(state.householdId, "tasks", t.id), { date: today }))
        );
        showToast(`Moved ${overdue.length} overdue task(s) to today!`, "success");
    });

    container.querySelectorAll("[data-jump-task]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const targetId = btn.dataset.jumpTask;
            const card = container.querySelector(`[data-task-card="${safeCssEscape(targetId)}"]`);
            if (!card) return;
            highlightTargetElement(card, 1400);
        });
    });

    container.querySelectorAll("[data-click-hour]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const startStr = btn.dataset.clickHour;
            const startMins = parseTimeToMinutes(startStr);
            const defaultEnd = startMins !== null ? minutesToTimeStr(startMins + 60) : "";
            openTaskEditorModal(null, { date: myDayDateISO, time: startStr, endTime: defaultEnd });
        });
    });

    let draggedTaskId = null;

    container.querySelectorAll("[data-task-card][draggable='true']").forEach((card) => {
        card.addEventListener("dragstart", (e) => {
            draggedTaskId = card.dataset.taskCard;
            card.classList.add("dragging");
            e.dataTransfer.setData("text/plain", draggedTaskId);
            e.dataTransfer.effectAllowed = "move";
        });
        card.addEventListener("dragend", () => {
            card.classList.remove("dragging");
            container.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
        });
    });

    container.querySelectorAll("[data-drop-hour]").forEach((slot) => {
        slot.addEventListener("dragover", (e) => {
            e.preventDefault();
            slot.classList.add("drag-over");
        });
        slot.addEventListener("dragleave", () => slot.classList.remove("drag-over"));
        slot.addEventListener("drop", async (e) => {
            e.preventDefault();
            slot.classList.remove("drag-over");
            const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
            const newTime = slot.dataset.dropHour;
            if (!taskId || taskId.startsWith("sw_") || !newTime || !state.householdId) return;

            const task = state.tasks.find((t) => t.id === taskId);
            const prevDur = task ? getTaskDurationMinutes(task.time, task.endTime) : 0;
            const newStartMins = parseTimeToMinutes(newTime);
            const nextEndTime = prevDur > 0 && newStartMins !== null
                ? minutesToTimeStr(newStartMins + prevDur)
                : "";

            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), {
                date: myDayDateISO,
                time: newTime,
                endTime: nextEndTime,
                updatedAt: serverTimestamp()
            });
            showToast(`Rescheduled to ${formatTimeRange12h(newTime, nextEndTime)}`, "success");
        });
    });

    const unschedZone = container.querySelector("#unscheduled-dropzone");
    if (unschedZone) {
        unschedZone.addEventListener("dragover", (e) => {
            e.preventDefault();
            unschedZone.classList.add("drag-over");
        });
        unschedZone.addEventListener("dragleave", () => unschedZone.classList.remove("drag-over"));
        unschedZone.addEventListener("drop", async (e) => {
            e.preventDefault();
            unschedZone.classList.remove("drag-over");
            const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
            if (!taskId || taskId.startsWith("sw_") || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), {
                time: "",
                endTime: "",
                updatedAt: serverTimestamp()
            });
            showToast("Moved to Anytime Tasks", "info");
        });
    }

    bindSharedTaskActions(container, navigate);
}

// ============================================================================
// VIEW 2: CALENDAR, CELEBRATIONS STUDIO & ADMIN REMINDERS
// ============================================================================

export function renderCalendar(container, navigate, { animate = true } = {}) {
    if (!container) return;
    cleanupCelebrationsTimers();

    const deepLink = consumePendingDeepLink("calendar");
    if (deepLink) {
        if (["month", "week", "day", "celebrations", "reminders"].includes(deepLink.subtab)) {
            calendarMode = deepLink.subtab;
        }
        if (deepLink.kind === "celebration") {
            calendarMode = "celebrations";
        } else if (deepLink.itemId && calendarMode === "reminders") {
            const matchedRem = (state.reminders || []).find((r) => r.id === deepLink.itemId);
            if (matchedRem && isCelebrationReminder(matchedRem)) {
                calendarMode = "celebrations";
            }
        }
        if (deepLink.date && /^\d{4}-\d{2}-\d{2}/.test(deepLink.date)) {
            calendarSelectedISO = deepLink.date.slice(0, 10);
            calendarCursorDate = new Date(calendarSelectedISO + "T00:00:00");
        }
        if (calendarMode === "reminders") {
            reminderTypeFilter = "all";
        }
    }

    const allCelebrations = getAllCelebrations({ respectProfileFilter: true });
    const hasActiveWindow = hasActiveCelebrationWindow(allCelebrations);
    const adminRemindersCount = filterByActiveProfile(state.reminders || []).filter((r) => !isCelebrationReminder(r)).length;
    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <section class="module-banner surface-card gaze-target ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(14,165,233,0.13), rgba(236,72,153,0.10), rgba(99,102,241,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("calendar", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">Schedule, Trips, Celebrations &amp; Dates</p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Calendar &amp; Celebrations</h1>
                        <p class="text-sm muted-text mt-0.5">Synced with NestVaca trips, Home chores, vehicles &amp; maintenance, classes, work projects, anniversaries &amp; renewals.</p>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" id="cal-add-celebration-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 border border-pink-400/45 text-pink-600 dark:text-pink-300">
                        <span>${hasActiveWindow ? "🎉" : "✨"}</span>
                        <span>+ Celebration</span>
                    </button>
                    <button type="button" id="cal-add-reminder-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                        <span>+ Reminder</span>
                    </button>
                    <button type="button" id="cal-add-appt-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("appointment", { size: "xs", animate: false })}
                        <span>+ Appt</span>
                    </button>
                    <button type="button" id="cal-add-task-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Event / Task
                    </button>
                </div>
            </section>

            <div class="flex flex-wrap items-center justify-between gap-3 ${boxAnim}" style="--stagger-i: 1;">
                <div class="subtab-bar">
                    <button type="button" data-cal-mode="month" class="subtab-btn inline-flex items-center gap-1.5 ${calendarMode === "month" ? "active" : ""}">
                        ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                        <span>Month</span>
                    </button>
                    <button type="button" data-cal-mode="week" class="subtab-btn inline-flex items-center gap-1.5 ${calendarMode === "week" ? "active" : ""}">
                        ${renderKawaiiIcon("clock", { size: "xs", animate: false })}
                        <span>Week (Drag &amp; Drop)</span>
                    </button>
                    <button type="button" data-cal-mode="day" class="subtab-btn inline-flex items-center gap-1.5 ${calendarMode === "day" ? "active" : ""}">
                        ${renderKawaiiIcon("my-day", { size: "xs", animate: false })}
                        <span>Day Agenda</span>
                    </button>
                    <button type="button" data-cal-mode="celebrations" class="subtab-btn inline-flex items-center gap-1.5 ${calendarMode === "celebrations" ? "active font-bold" : ""}">
                        <span>${hasActiveWindow ? "🎉" : "✨"}</span>
                        <span>Celebrations (${allCelebrations.length})</span>
                        ${hasActiveWindow ? `<span class="w-2 h-2 rounded-full bg-pink-500 animate-pulse" title="Celebration within 7 days!"></span>` : ""}
                    </button>
                    <button type="button" data-cal-mode="reminders" class="subtab-btn inline-flex items-center gap-1.5 ${calendarMode === "reminders" ? "active" : ""}">
                        ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                        <span>Reminders &amp; Expirations (${adminRemindersCount})</span>
                    </button>
                </div>
            </div>

            <div id="calendar-view-mount" class="${boxAnim}" style="--stagger-i: 2;">
                ${calendarMode === "month"
                    ? renderMonthCalendarView()
                    : calendarMode === "week"
                        ? renderWeekCalendarView()
                        : calendarMode === "day"
                            ? renderDayAgendaView()
                            : calendarMode === "celebrations"
                                ? renderCelebrationsTab()
                                : renderRemindersManagerView(hasActiveWindow)
                }
            </div>
        </div>
    `;

    bindCalendarEvents(container, navigate);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-cel-card="${safeId}"]`)
                || container.querySelector(`[data-cel-card="rem_${safeId}"]`)
                || container.querySelector(`[data-cel-card="prof_bday_${safeId}"]`)
                || container.querySelector(`[data-rem-card="${safeId}"]`)
                || container.querySelector(`[data-cal-item-id="${safeId}"]`)
                || container.querySelector(`[data-home-mirror-card="${safeId}"]`)
                || container.querySelector(`[data-week-task-id="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

function buildCalendarEventsMap(yearForAnnual, visibleDateISOs = []) {
    const map = {};
    const add = (iso, entry) => {
        if (!iso || iso.length < 10) return;
        const key = iso.slice(0, 10);
        if (!map[key]) map[key] = [];
        map[key].push(entry);
    };

    filterByActiveProfile(state.tasks).forEach((t) => {
        if (!t.date) return;
        const cat = getCategoryMeta(t.category);
        const isAppt = isAppointmentTask(t);
        add(t.date, {
            id: t.id,
            kind: "task",
            isAppointment: isAppt,
            apptType: isAppt ? getAppointmentTypeLabel(t.appointment) : "",
            title: t.title || t.text,
            time: t.time || "",
            endTime: t.endTime || "",
            color: cat.color,
            kwIcon: isAppt ? "appointment" : getCategoryKawaiiIcon(t.category),
            completed: !!t.completed,
            raw: t
        });
    });

    // Live-Mirror NestVaca Trips & Standalone Booki Dates
    (state.trips || []).forEach((trip) => {
        if (!trip || ["cancelled", "wishlist"].includes(trip.stage)) return;
        const tripDayDates = new Set();

        (trip.days || []).forEach((day) => {
            if (!day?.isoDate) return;
            tripDayDates.add(day.isoDate);
            const locShort = day.location ? day.location.split(",")[0].trim() : "";
            add(day.isoDate, {
                id: `nv_day_${trip.id}_${day.id}`,
                kind: "nestvaca",
                isNestVaca: true,
                trip,
                day,
                title: `${trip.title} — Day ${day.dayNumber}/${trip.totalDays}`,
                cellTitle: `✈️ Day ${day.dayNumber}${locShort ? `: ${locShort}` : ` · ${trip.title}`}`,
                tooltip: `${trip.title} • Day ${day.dayNumber} of ${trip.totalDays}${day.location ? ` • ${day.location}` : ""}`,
                time: "",
                endTime: "",
                color: "#f97316",
                kwIcon: "calendar",
                completed: trip.stage === "completed",
                raw: day
            });
        });

        if (!trip.locked) {
            (trip.reservations || []).forEach((bk) => {
                if (!bk?.startDate || tripDayDates.has(bk.startDate)) return;
                add(bk.startDate, {
                    id: `nv_bk_${trip.id}_${bk.id}`,
                    kind: "nestvaca_booking",
                    isNestVaca: true,
                    trip,
                    booking: bk,
                    title: bk.title,
                    cellTitle: `🎟️ ${bk.title}`,
                    tooltip: `Booki • ${trip.title} • ${bk.title}`,
                    time: bk.startTime || "",
                    endTime: "",
                    color: "#f97316",
                    kwIcon: "calendar",
                    completed: false,
                    raw: bk
                });
            });
        }
    });

    // Live-Mirror Home & Vehicle Items (Chores, Maintenance, Vehicles, Projects, Warranties, Utilities)
    getScopedHomeItemsForPlanner().forEach((item) => {
        if (!["chore", "maintenance", "project", "vehicle", "appliance", "utility"].includes(item.recordType)) return;
        const entry = buildMirroredHomeEntry(item);
        if (entry) {
            add(entry.date, entry);
        }
    });

    filterByActiveProfile(state.reminders).forEach((r) => {
        if (!r.date || isCelebrationReminder(r)) return;
        const dateToPlace = r.recurring === "yearly"
            ? `${yearForAnnual}-${r.date.slice(5, 10)}`
            : r.date;
        add(dateToPlace, {
            id: r.id,
            kind: "reminder",
            isCelebration: false,
            title: r.title,
            time: r.time || "",
            endTime: "",
            color: "#ec4899",
            kwIcon: getReminderKawaiiIcon(r.type),
            completed: !!r.completed,
            raw: r
        });
    });

    const visibleYears = new Set([Number(yearForAnnual)]);
    (visibleDateISOs || []).forEach((iso) => {
        const yr = Number(String(iso || "").slice(0, 4));
        if (!Number.isNaN(yr) && yr > 1900) visibleYears.add(yr);
    });

    getAllCelebrations({ respectProfileFilter: true }).forEach((cel) => {
        const originISO = String(cel.originDate || cel.date || "").slice(0, 10);
        if (!originISO || originISO.length < 10) return;
        const isYearly = (cel.recurring || "once") === "yearly";
        const cover = cel.cover || resolveCelebrationCoverVisual(cel);

        if (isYearly) {
            visibleYears.forEach((yr) => {
                const dateToPlace = `${yr}-${originISO.slice(5, 10)}`;
                const summary = getCelebrationSummaryForYear(cel, yr);
                add(dateToPlace, {
                    id: `${cel.celebrationKey}_${yr}`,
                    kind: "celebration",
                    isCelebration: true,
                    celebrationKey: cel.celebrationKey,
                    celebration: cel,
                    summary,
                    phase: summary.phase,
                    cover,
                    title: summary.richTitle,
                    cellTitle: summary.compactCellTitle,
                    tooltip: `${summary.richTitle} — ${summary.alertMessage}`,
                    time: cel.time || "",
                    endTime: "",
                    color: cover.accent,
                    kwIcon: "sparkles",
                    completed: Boolean(cel.completed),
                    raw: cel
                });
            });
        } else {
            const summary = getCelebrationSummaryForYear(cel);
            add(originISO, {
                id: cel.celebrationKey,
                kind: "celebration",
                isCelebration: true,
                celebrationKey: cel.celebrationKey,
                celebration: cel,
                summary,
                phase: summary.phase,
                cover,
                title: summary.richTitle,
                cellTitle: summary.compactCellTitle,
                tooltip: `${summary.richTitle} — ${summary.alertMessage}`,
                time: cel.time || "",
                endTime: "",
                color: cover.accent,
                kwIcon: "sparkles",
                completed: Boolean(cel.completed),
                raw: cel
            });
        }
    });

    const datesByWeekday = {};
    (visibleDateISOs || []).forEach((iso) => {
        const wd = getWeekdayNameForISO(iso);
        if (!wd) return;
        if (!datesByWeekday[wd]) datesByWeekday[wd] = [];
        datesByWeekday[wd].push(iso);
    });

    filterByActiveProfile(state.schoolWork).forEach((s) => {
        if (!s || s.archived) return;
        const meta = getSchoolWorkMirrorMeta(s);

        if (s.kind === "schedule" && !s.dueDate) {
            const daysList = getScheduleDaysList(s);
            daysList.forEach((wd) => {
                const matchingDates = datesByWeekday[wd] || [];
                matchingDates.forEach((iso) => {
                    if (!isDateWithinSemesterRange(iso, s.startDate, s.endDate)) return;
                    add(iso, {
                        id: `sw_${s.id}_${iso}`,
                        kind: meta.isWork ? "work" : "school",
                        isRecurringBlock: true,
                        title: s.title || meta.typeLabel,
                        time: s.startTime || "",
                        endTime: s.endTime || "",
                        color: meta.color,
                        kwIcon: meta.kwIcon,
                        completed: false,
                        raw: s
                    });
                });
            });
            return;
        }

        if (!s.dueDate) return;
        const prefix = s.client || s.subject;
        add(s.dueDate, {
            id: s.id,
            kind: meta.isWork ? "work" : "school",
            isRecurringBlock: false,
            title: `${prefix ? prefix + ": " : ""}${s.title || meta.typeLabel}`,
            time: s.startTime || "",
            endTime: s.endTime || "",
            color: meta.color,
            kwIcon: meta.kwIcon,
            completed: Boolean(s.completed),
            raw: s
        });
    });

    return map;
}

function getCalItemPriority(ev) {
    if (ev.isCelebration) return 3;
    if (ev.isNestVaca) return 2;
    return 0;
}

function renderMonthCalendarView() {
    const year = calendarCursorDate.getFullYear();
    const month = calendarCursorDate.getMonth();
    const monthLabel = calendarCursorDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = firstDay.getDay();
    const todayISO = getTodayISO();

    const monthISOs = [];
    for (let d = 1; d <= lastDay.getDate(); d++) {
        monthISOs.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    if (calendarSelectedISO && !monthISOs.includes(calendarSelectedISO)) {
        monthISOs.push(calendarSelectedISO);
    }

    const eventsMap = buildCalendarEventsMap(year, monthISOs);
    const cells = [];

    for (let i = 0; i < startWeekday; i++) {
        cells.push(`<div class="calendar-cell other-month"></div>`);
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
        const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const items = (eventsMap[iso] || []).sort((a, b) => getCalItemPriority(b) - getCalItemPriority(a));
        const isToday = iso === todayISO;
        const isSelected = iso === calendarSelectedISO;
        const hasAnyCel = items.some((ev) => ev.isCelebration);
        const hasSoonCel = items.some((ev) => ev.isCelebration && ev.phase?.showFestiveIcon);
        const hasNestVaca = items.some((ev) => ev.isNestVaca);

        cells.push(`
            <div class="calendar-cell ${isToday ? "is-today" : ""} ${isSelected ? "ring-2 ring-indigo-500" : ""} ${hasAnyCel ? "border-pink-400/55" : hasNestVaca ? "border-orange-400/55" : ""}" data-cal-day="${iso}">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-bold ${isToday ? "px-1.5 py-0.5 rounded-full brand-logo-badge" : ""}">${d}</span>
                    <div class="flex items-center gap-0.5">
                        ${hasNestVaca ? `<span class="text-[10px]" title="NestVaca Trip">✈️</span>` : ""}
                        ${hasSoonCel ? `<span class="text-[10px]" title="Celebration within 7 days!">🎉</span>` : ""}
                        ${items.length > 0 ? `<span class="text-[10px] font-bold muted-text">${items.length}</span>` : ""}
                    </div>
                </div>
                <div class="mt-1.5 space-y-1 overflow-hidden">
                    ${items.slice(0, 2).map((ev) => `
                        <div
                            class="text-[10px] font-semibold truncate px-1.5 py-0.5 rounded-md ${ev.isCelebration ? "bg-pink-500/18 text-pink-700 dark:text-pink-200 font-bold" : ev.isNestVaca ? "bg-orange-500/18 text-orange-700 dark:text-orange-200 font-bold" : "bg-white/70 dark:bg-black/25"} ${ev.completed ? "line-through opacity-55" : ""}"
                            style="border-left: 3px solid ${ev.color};"
                            title="${escapeHtml(ev.tooltip || ev.title)}"
                        >
                            ${escapeHtml(ev.cellTitle || ev.title)}
                        </div>
                    `).join("")}
                    ${items.length > 2 ? `
                        <div class="flex gap-1 pt-0.5">
                            ${items.slice(2, 6).map((ev) => `<span class="calendar-dot" style="background:${ev.color};"></span>`).join("")}
                        </div>
                    ` : ""}
                </div>
            </div>
        `);
    }

    const selectedItems = (eventsMap[calendarSelectedISO] || [])
        .sort((a, b) => getCalItemPriority(b) - getCalItemPriority(a) || (a.time || "99:99").localeCompare(b.time || "99:99"));

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div class="surface-card rounded-3xl p-4 sm:p-5 xl:col-span-7 space-y-4">
                <div class="flex items-center justify-between">
                    <button type="button" id="cal-prev-month" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">← Prev</button>
                    <h2 class="font-display text-lg sm:text-xl font-extrabold">${escapeHtml(monthLabel)}</h2>
                    <div class="flex items-center gap-1.5">
                        <button type="button" id="cal-today-month" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Today</button>
                        <button type="button" id="cal-next-month" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Next →</button>
                    </div>
                </div>

                <div class="grid grid-cols-7 gap-1.5 text-center text-[11px] font-extrabold uppercase tracking-wider muted-text">
                    <div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div>
                </div>

                <div class="calendar-grid">
                    ${cells.join("")}
                </div>
            </div>

            <aside class="surface-card rounded-3xl p-5 xl:col-span-5 space-y-4">
                <div class="flex items-center justify-between">
                    <div>
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Selected Date</p>
                        <h3 class="font-display text-lg font-extrabold">${escapeHtml(formatDateShort(calendarSelectedISO))}</h3>
                    </div>
                    <button type="button" id="cal-add-selected-day" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">+ Add</button>
                </div>

                ${selectedItems.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No scheduled items on this day.</div>
                ` : `
                    <div class="space-y-3">
                        ${selectedItems.map((ev) => renderCalendarDetailCard(ev)).join("")}
                    </div>
                `}

                <button type="button" id="cal-open-day-timeline" class="btn-secondary w-full py-2 rounded-full text-xs font-bold">
                    Open Hourly Timeline for This Day →
                </button>
            </aside>
        </div>
    `;
}

function renderWeekCalendarView() {
    const mondayISO = getWeekId(calendarCursorDate);
    const mondayDate = new Date(mondayISO + "T00:00:00");
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(mondayDate);
        d.setDate(mondayDate.getDate() + i);
        weekDays.push({
            iso: getTodayISO(d),
            dayName: d.toLocaleDateString(undefined, { weekday: "short" }),
            dayNum: d.getDate(),
            monthShort: d.toLocaleDateString(undefined, { month: "short" })
        });
    }

    const eventsMap = buildCalendarEventsMap(mondayDate.getFullYear(), weekDays.map((w) => w.iso));
    const todayISO = getTodayISO();

    return `
        <div class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <button type="button" id="cal-prev-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">← Prev Week</button>
                <div class="text-center">
                    <h2 class="font-display text-lg font-extrabold">${escapeHtml(weekDays[0].monthShort)} ${weekDays[0].dayNum} – ${escapeHtml(weekDays[6].monthShort)} ${weekDays[6].dayNum}</h2>
                    <p class="text-[11px] muted-text">Drag tasks across days • NestVaca trips, Home chores, vehicles, classes &amp; celebrations auto-populate</p>
                </div>
                <button type="button" id="cal-next-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Next Week →</button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-7 gap-2.5">
                ${weekDays.map((wd) => {
                    const items = (eventsMap[wd.iso] || []).sort((a, b) => getCalItemPriority(b) - getCalItemPriority(a) || (a.time || "99:99").localeCompare(b.time || "99:99"));
                    const isToday = wd.iso === todayISO;
                    return `
                        <div class="week-drop-col subtle-card p-2.5 min-h-[220px] flex flex-col gap-2 ${isToday ? "ring-2 ring-indigo-500" : ""}" data-week-drop-iso="${wd.iso}">
                            <div class="flex items-center justify-between pb-1.5 border-b app-border">
                                <span class="text-xs font-extrabold">${escapeHtml(wd.dayName)} ${wd.dayNum}</span>
                                <button type="button" class="week-quick-add icon-btn w-6 h-6 rounded-full text-xs font-bold" data-iso="${wd.iso}" title="Add">+</button>
                            </div>
                            <div class="space-y-1.5 flex-1">
                                ${items.map((ev) => {
                                    const timeRange = formatTimeRange12h(ev.time, ev.endTime);
                                    const swMeta = (ev.kind === "school" || ev.kind === "work") ? getSchoolWorkMirrorMeta(ev.raw) : null;
                                    const celSub = ev.isCelebration && ev.summary?.detailParts?.length > 0
                                        ? ev.summary.detailParts.slice(0, 2).join(" • ")
                                        : "";
                                    return `
                                        <div
                                            ${ev.kind === "task" ? `draggable="true" data-week-task-id="${escapeHtml(ev.id)}"` : ""}
                                            class="${ev.kind === "task" ? "draggable-event" : ""} p-2 rounded-xl ${ev.isCelebration ? "bg-pink-500/15 border-pink-400/45" : ev.isNestVaca ? "bg-orange-500/15 border-orange-400/45" : "bg-white/80 dark:bg-slate-900/70"} border app-border text-xs ${ev.completed ? "opacity-55 line-through" : ""}"
                                            style="border-left: 3px solid ${ev.completed ? "#10b981" : ev.color};"
                                            title="${escapeHtml(ev.tooltip || ev.title)}"
                                        >
                                            <div class="flex items-start justify-between gap-1">
                                                <p class="font-bold break-words flex items-start gap-1 min-w-0">
                                                    ${(ev.isCelebration || ev.isNestVaca || ev.kind === "home") ? "" : renderKawaiiIcon(ev.kwIcon, { size: "xs", animate: false })}
                                                    <span class="truncate">${escapeHtml(ev.cellTitle || ev.title)}</span>
                                                </p>
                                                ${ev.kind === "task" ? `
                                                    <button type="button" class="edit-task-btn icon-btn w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" data-task-id="${escapeHtml(ev.id)}" title="Edit">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                ` : ev.kind === "nestvaca" ? `
                                                    <button
                                                        type="button"
                                                        data-planner-vaca-open="1"
                                                        data-vaca-trip-id="${escapeHtml(ev.trip.id)}"
                                                        data-vaca-tab="${ev.trip.locked ? "dashboard" : "schedule"}"
                                                        data-vaca-day-id="${escapeHtml(ev.day.id)}"
                                                        data-vaca-date="${escapeHtml(ev.day.isoDate)}"
                                                        class="icon-btn w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 cursor-pointer"
                                                        title="Open Day in NestVaca"
                                                    >↗</button>
                                                ` : ev.kind === "nestvaca_booking" ? `
                                                    <button
                                                        type="button"
                                                        data-planner-vaca-open="1"
                                                        data-vaca-trip-id="${escapeHtml(ev.trip.id)}"
                                                        data-vaca-tab="booki"
                                                        data-vaca-reservation-id="${escapeHtml(ev.booking.id)}"
                                                        class="icon-btn w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 cursor-pointer"
                                                        title="Open Booking in NestVaca"
                                                    >↗</button>
                                                ` : ev.isCelebration ? `
                                                    <button type="button" data-cal-cel-studio="${escapeHtml(ev.celebrationKey)}" class="icon-btn w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0" title="Open Celebration Studio">${ev.phase?.showFestiveIcon ? "🎉" : "✨"}</button>
                                                ` : ev.kind === "home" ? `
                                                    <button
                                                        type="button"
                                                        data-home-jump-subtab="${escapeHtml(ev.meta?.subtab || "chore")}"
                                                        data-home-jump-id="${escapeHtml(ev.homeId)}"
                                                        class="icon-btn w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0"
                                                        title="Open in Home & Household"
                                                    >↗</button>
                                                ` : ev.kind === "reminder" ? `
                                                    <button type="button" class="edit-rem-btn icon-btn w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" data-rem-id="${escapeHtml(ev.id)}" title="Edit">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                ` : swMeta ? `
                                                    <button
                                                        type="button"
                                                        data-sw-jump-view="${escapeHtml(swMeta.view)}"
                                                        data-sw-jump-subtab="${escapeHtml(swMeta.subtab)}"
                                                        data-sw-jump-id="${escapeHtml(ev.raw?.id || "")}"
                                                        class="icon-btn w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0"
                                                        title="Open in ${swMeta.isWork ? "Work" : "School"}"
                                                    >↗</button>
                                                ` : ""}
                                            </div>
                                            ${celSub ? `<p class="text-[9.5px] font-semibold secondary-text truncate mt-0.5">${escapeHtml(celSub)}</p>` : ""}
                                            ${ev.kind === "nestvaca" ? `<p class="text-[9.5px] muted-text truncate mt-0.5">${escapeHtml(ev.trip.title)}${!ev.trip.locked ? ` • ${(ev.day.events || []).length} stops` : ""}</p>` : ""}
                                            ${ev.kind === "home" && ev.raw?.recordType === "vehicle" && ev.raw?.mileage ? `<p class="text-[9.5px] muted-text truncate mt-0.5">🛣️ ${escapeHtml(ev.raw.mileage)} mi</p>` : (ev.kind === "home" && ev.raw?.room ? `<p class="text-[9.5px] muted-text truncate mt-0.5">🏠 ${escapeHtml(ev.raw.room)}</p>` : "")}
                                            ${ev.isAppointment && ev.apptType ? `<p class="text-[10px] font-bold muted-text truncate mt-0.5">${escapeHtml(ev.apptType)}</p>` : ""}
                                            ${timeRange ? `<p class="text-[10px] muted-text mt-0.5 truncate">${escapeHtml(timeRange)}</p>` : ""}
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        </div>
                    `;
                }).join("")}
            </div>
        </div>
    `;
}

function renderDayAgendaView() {
    const iso = calendarSelectedISO;
    const eventsMap = buildCalendarEventsMap(Number(iso.slice(0, 4)), [iso]);
    const items = (eventsMap[iso] || []).sort((a, b) => getCalItemPriority(b) - getCalItemPriority(a) || (a.time || "99:99").localeCompare(b.time || "99:99"));

    return `
        <div class="surface-card rounded-3xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <button type="button" id="cal-day-prev" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">← Prev Day</button>
                <h2 class="font-display text-lg font-extrabold">${escapeHtml(formatDateShort(iso))}</h2>
                <div class="flex gap-2">
                    <button type="button" id="cal-day-next" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Next Day →</button>
                    <button type="button" id="cal-open-day-timeline" class="btn-primary px-3.5 py-1.5 rounded-full text-xs">Open Drag-and-Drop Timeline</button>
                </div>
            </div>

            ${items.length === 0 ? `
                <div class="subtle-card p-8 text-center text-sm muted-text">Nothing scheduled for ${escapeHtml(formatDateShort(iso))}.</div>
            ` : `
                <div class="space-y-3">
                    ${items.map((ev) => renderCalendarDetailCard(ev)).join("")}
                </div>
            `}
        </div>
    `;
}

function renderRemindersManagerView(hasActiveWindow = false) {
    const adminTypes = REMINDER_TYPES.filter((rt) => !CELEBRATION_TYPE_IDS.has(rt.id));
    const adminRemindersAll = filterByActiveProfile(state.reminders || []).filter((r) => !isCelebrationReminder(r));
    const reminders = adminRemindersAll
        .filter((r) => reminderTypeFilter === "all" || r.type === reminderTypeFilter)
        .map((r) => {
            const effDate = r.recurring === "yearly" ? getNextAnnualDate(r.date) : r.date;
            return { ...r, effectiveDate: effDate, daysLeft: getDaysFromToday(effDate) };
        })
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));

    return `
        <div class="space-y-5">
            <div class="subtle-card px-4 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="muted-text">${hasActiveWindow ? "🎉" : "✨"} <strong>Birthdays, Anniversaries &amp; Family Events</strong> live in their own studio with countdowns, Secret Vaults &amp; PNG Keepsake Cards.</span>
                <button type="button" id="rem-jump-celebrations" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-extrabold text-pink-600 dark:text-pink-300">Open ${hasActiveWindow ? "🎉" : "✨"} Celebrations →</button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-rem-filter="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${reminderTypeFilter === "all" ? "app-pill" : "btn-secondary"}">All (${adminRemindersAll.length})</button>
                    ${adminTypes.slice(0, 7).map((rt) => `
                        <button type="button" data-rem-filter="${rt.id}" class="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${reminderTypeFilter === rt.id ? "app-pill" : "btn-secondary"}">
                            ${renderKawaiiIcon(getReminderKawaiiIcon(rt.id), { size: "xs", animate: false })}
                            <span>${escapeHtml(rt.label.split(" / ")[0])}</span>
                        </button>
                    `).join("")}
                </div>
                <select id="rem-filter-select" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                    <option value="all" ${reminderTypeFilter === "all" ? "selected" : ""}>All Admin Types</option>
                    ${adminTypes.map((rt) => `<option value="${rt.id}" ${reminderTypeFilter === rt.id ? "selected" : ""}>${rt.icon} ${rt.label}</option>`).join("")}
                </select>
            </div>

            ${reminders.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="mb-1 flex justify-center">${renderKawaiiIcon("bell", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No admin reminders in this category</h3>
                    <p class="text-xs muted-text">Track bills, rent, insurance renewals, passports, driver's licenses, vehicle registration, and warranties here.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${reminders.map((r) => {
                        const meta = getReminderMeta(r.type);
                        const person = getProfileById(r.profileId);
                        const urgent = !r.completed && r.daysLeft !== null && r.daysLeft <= 7;
                        return `
                            <div data-rem-card="${escapeHtml(r.id)}" class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${r.completed ? "opacity-55" : ""}">
                                <div>
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${urgent ? "bg-rose-500/15 text-rose-600 dark:text-rose-300" : "app-pill"}">
                                            ${renderKawaiiIcon(getReminderKawaiiIcon(r.type), { size: "xs", animate: false })}
                                            <span>${escapeHtml(meta.label)}</span>
                                        </span>
                                        <span class="text-xs font-extrabold ${urgent ? "text-rose-500" : "muted-text"}">
                                            ${r.completed ? "Done ✓" : (r.daysLeft === 0 ? "TODAY!" : r.daysLeft < 0 ? `${Math.abs(r.daysLeft)}d ago` : `In ${r.daysLeft}d`)}
                                        </span>
                                    </div>
                                    <h3 class="font-display font-bold text-base mt-2 ${r.completed ? "line-through" : ""}">${escapeHtml(r.title)}</h3>
                                    <p class="text-xs muted-text mt-1">
                                        ${escapeHtml(formatDateShort(r.effectiveDate))}
                                        ${r.time ? ` • ${escapeHtml(formatTime12h(r.time))}` : ""}
                                        ${r.recurring && r.recurring !== "once" ? ` • 🔁 ${escapeHtml(r.recurring)}` : ""}
                                    </p>
                                    <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-1">
                                        <span>Alert ${Number(r.leadDays) || meta.leadDays}d before (${escapeHtml(r.notifyPref || "In-App Banner")})</span>
                                        ${person ? renderMiniPersonPill(person) : ""}
                                    </div>
                                    ${r.notes ? `<p class="text-xs secondary-text mt-2 whitespace-pre-wrap">${escapeHtml(r.notes)}</p>` : ""}
                                </div>
                                <div class="flex items-center justify-between pt-2 border-t app-border">
                                    <button type="button" class="toggle-rem-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-rem-id="${escapeHtml(r.id)}">
                                        ${r.completed ? "Reopen" : "✓ Complete"}
                                    </button>
                                    <div class="flex gap-1">
                                        <button type="button" class="edit-rem-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" data-rem-id="${escapeHtml(r.id)}" title="Edit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="del-rem-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" data-rem-id="${escapeHtml(r.id)}" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

function bindCalendarEvents(container, navigate) {
    const rerenderCal = () => renderCalendar(container, navigate, { animate: false });

    container.querySelector("#cal-add-task-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: calendarSelectedISO }));
    container.querySelector("#cal-add-appt-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: calendarSelectedISO, category: "Appointment" }));
    container.querySelector("#cal-add-reminder-btn")?.addEventListener("click", () => openReminderEditorModal(null, rerenderCal));
    container.querySelector("#cal-add-celebration-btn")?.addEventListener("click", () => openCelebrationEditorModal(null, { onSaved: rerenderCal }));

    container.querySelectorAll("[data-cal-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            cleanupCelebrationsTimers();
            calendarMode = btn.dataset.calMode;
            rerenderCal();
        });
    });

    if (calendarMode === "celebrations") {
        bindCelebrationsTabEvents(container, rerenderCal);
        return;
    }

    const allCels = getAllCelebrations({ respectProfileFilter: false });
    container.querySelectorAll("[data-cal-cel-celebrate]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = allCels.find((c) => c.celebrationKey === btn.dataset.calCelCelebrate);
            if (cel) launchCelebrationTakeover(cel, { onOpenStudio: (c) => openCelebrationStudioModal(c, { onSaved: rerenderCal }) });
        });
    });
    container.querySelectorAll("[data-cal-cel-memory]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = allCels.find((c) => c.celebrationKey === btn.dataset.calCelMemory);
            if (cel) openCelebrationStudioModal(cel, { initialRightTab: "memory", onSaved: rerenderCal });
        });
    });
    container.querySelectorAll("[data-cal-cel-studio]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const cel = allCels.find((c) => c.celebrationKey === btn.dataset.calCelStudio);
            if (cel) openCelebrationStudioModal(cel, { onSaved: rerenderCal });
        });
    });

    container.querySelector("#rem-jump-celebrations")?.addEventListener("click", () => {
        calendarMode = "celebrations";
        rerenderCal();
    });

    container.querySelector("#cal-prev-month")?.addEventListener("click", () => {
        calendarCursorDate = new Date(calendarCursorDate.getFullYear(), calendarCursorDate.getMonth() - 1, 1);
        rerenderCal();
    });
    container.querySelector("#cal-next-month")?.addEventListener("click", () => {
        calendarCursorDate = new Date(calendarCursorDate.getFullYear(), calendarCursorDate.getMonth() + 1, 1);
        rerenderCal();
    });
    container.querySelector("#cal-today-month")?.addEventListener("click", () => {
        calendarCursorDate = new Date();
        calendarSelectedISO = getTodayISO();
        rerenderCal();
    });

    container.querySelectorAll("[data-cal-day]").forEach((cell) => {
        cell.addEventListener("click", () => {
            calendarSelectedISO = cell.dataset.calDay;
            rerenderCal();
        });
    });

    container.querySelector("#cal-add-selected-day")?.addEventListener("click", () => {
        openTaskEditorModal(null, { date: calendarSelectedISO });
    });

    container.querySelector("#cal-open-day-timeline")?.addEventListener("click", () => {
        myDayDateISO = calendarSelectedISO;
        navigate("my-day");
    });

    container.querySelector("#cal-prev-week")?.addEventListener("click", () => {
        calendarCursorDate.setDate(calendarCursorDate.getDate() - 7);
        rerenderCal();
    });
    container.querySelector("#cal-next-week")?.addEventListener("click", () => {
        calendarCursorDate.setDate(calendarCursorDate.getDate() + 7);
        rerenderCal();
    });

    container.querySelectorAll(".week-quick-add").forEach((btn) => {
        btn.addEventListener("click", () => openTaskEditorModal(null, { date: btn.dataset.iso }));
    });

    let draggedWeekTaskId = null;
    container.querySelectorAll("[data-week-task-id]").forEach((card) => {
        card.addEventListener("dragstart", (e) => {
            draggedWeekTaskId = card.dataset.weekTaskId;
            card.classList.add("dragging");
            e.dataTransfer.setData("text/plain", draggedWeekTaskId);
        });
        card.addEventListener("dragend", () => card.classList.remove("dragging"));
    });

    container.querySelectorAll("[data-week-drop-iso]").forEach((col) => {
        col.addEventListener("dragover", (e) => {
            e.preventDefault();
            col.classList.add("drag-over");
        });
        col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
        col.addEventListener("drop", async (e) => {
            e.preventDefault();
            col.classList.remove("drag-over");
            const id = e.dataTransfer.getData("text/plain") || draggedWeekTaskId;
            const targetDate = col.dataset.weekDropIso;
            if (!id || !targetDate || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "tasks", id), {
                date: targetDate,
                updatedAt: serverTimestamp()
            });
            showToast(`Moved to ${formatDateShort(targetDate)}`, "success");
        });
    });

    container.querySelector("#cal-day-prev")?.addEventListener("click", () => {
        calendarSelectedISO = shiftISO(calendarSelectedISO, -1);
        rerenderCal();
    });
    container.querySelector("#cal-day-next")?.addEventListener("click", () => {
        calendarSelectedISO = shiftISO(calendarSelectedISO, 1);
        rerenderCal();
    });

    container.querySelectorAll("[data-rem-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            reminderTypeFilter = btn.dataset.remFilter;
            rerenderCal();
        });
    });
    container.querySelector("#rem-filter-select")?.addEventListener("change", (e) => {
        reminderTypeFilter = e.target.value;
        rerenderCal();
    });

    container.querySelectorAll(".toggle-rem-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const rem = state.reminders.find((r) => r.id === btn.dataset.remId);
            if (!rem || !state.householdId) return;
            const nextDone = !rem.completed;
            if (nextDone && rem.recurring && rem.recurring !== "once") {
                const nextDate = computeNextRecurrenceDate(rem.date, rem.recurring);
                await updateDoc(householdDocRef(state.householdId, "reminders", rem.id), {
                    date: nextDate,
                    lastCompletedAt: new Date().toISOString()
                });
                showToast(`Completed! Next ${rem.recurring} reminder set for ${formatDateShort(nextDate)}.`, "success");
            } else {
                await updateDoc(householdDocRef(state.householdId, "reminders", rem.id), {
                    completed: nextDone
                });
            }
        });
    });

    container.querySelectorAll(".edit-rem-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const rem = state.reminders.find((r) => r.id === btn.dataset.remId);
            if (rem) openReminderEditorModal(rem, rerenderCal);
        });
    });

    container.querySelectorAll(".del-rem-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const rem = state.reminders.find((r) => r.id === btn.dataset.remId);
            const ok = await confirmDeleteModal({
                title: "Delete reminder?",
                itemName: rem?.title || "Reminder"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "reminders", btn.dataset.remId));
            showToast("Reminder deleted.", "info");
        });
    });

    bindSharedTaskActions(container, navigate);
}

function bindSharedTaskActions(container, navigate) {
    // 1-Tap Deep-Link Jumps into NestVaca (My Day & Calendar)
    container.querySelectorAll("[data-planner-vaca-open]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            openNestVacaDeepLink({
                tripId: btn.dataset.vacaTripId || "",
                tab: btn.dataset.vacaTab || "dashboard",
                dayId: btn.dataset.vacaDayId || "",
                eventId: btn.dataset.vacaEventId || "",
                reservationId: btn.dataset.vacaReservationId || "",
                date: btn.dataset.vacaDate || ""
            });
        });
    });

    // 1-Tap Completion for Live-Mirrored Home & Vehicle Items
    container.querySelectorAll(".home-mirror-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const homeId = cb.dataset.homeId;
            const legacyExtrasId = cb.dataset.legacyExtrasId || "";
            if (!state.householdId) return;

            const isDone = cb.checked;
            const rect = e.target.getBoundingClientRect();

            if (legacyExtrasId) {
                await updateDoc(householdDocRef(state.householdId, "extras", legacyExtrasId), {
                    completed: isDone,
                    updatedAt: serverTimestamp()
                });
                if (isDone) createSparkleAnimation(rect.left + 10, rect.top + 10);
                return;
            }

            const item = (state.homeItems || []).find((h) => h.id === homeId);
            if (!item) return;

            if (item.recordType === "chore") {
                const nextCount = isDone
                    ? (Number(item.completionCount) || 0) + 1
                    : Math.max(0, (Number(item.completionCount) || 1) - 1);

                if (isDone && item.frequency && item.frequency !== "once") {
                    const nextDue = advanceByFrequency(item.dueDate, item.frequency);
                    await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                        dueDate: nextDue,
                        completionCount: nextCount,
                        lastCompletedAt: new Date().toISOString(),
                        completed: false,
                        updatedAt: serverTimestamp()
                    });
                    showToast(`Nice work! "${item.title}" rescheduled for ${formatDateShort(nextDue)}.`, "success");
                } else {
                    await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                        completed: isDone,
                        completionCount: nextCount,
                        lastCompletedAt: isDone ? new Date().toISOString() : null,
                        updatedAt: serverTimestamp()
                    });
                }

                if (isDone) {
                    createSparkleAnimation(rect.left + 10, rect.top + 10);
                    await evaluateCustomRules("chore_completed", {
                        title: item.title,
                        category: item.room || "Cleaning",
                        profileId: item.assignedTo || "all"
                    }, showToast);
                }
                return;
            }

            if (item.recordType === "maintenance" || item.recordType === "vehicle") {
                if (isDone && item.frequency && item.frequency !== "once") {
                    const nextDue = advanceByFrequency(item.dueDate, item.frequency);
                    await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                        dueDate: nextDue,
                        lastCompletedAt: getTodayISO(),
                        status: "planned",
                        completed: false,
                        updatedAt: serverTimestamp()
                    });
                    showToast(`Logged! Next ${item.frequency} service due ${formatDateShort(nextDue)}.`, "success");
                } else {
                    await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                        completed: isDone,
                        status: isDone ? "done" : "in_progress",
                        lastCompletedAt: isDone ? getTodayISO() : (item.lastCompletedAt || null),
                        updatedAt: serverTimestamp()
                    });
                    if (isDone) showToast(`Completed "${item.title}"! ✨`, "success");
                }
                if (isDone) createSparkleAnimation(rect.left + 10, rect.top + 10);
                return;
            }

            if (item.recordType === "project") {
                await updateDoc(householdDocRef(state.householdId, "home", item.id), {
                    completed: isDone,
                    status: isDone ? "done" : "in_progress",
                    progress: isDone ? 100 : (Number(item.progress) >= 100 ? 50 : (Number(item.progress) || 0)),
                    updatedAt: serverTimestamp()
                });
                if (isDone) {
                    createSparkleAnimation(rect.left + 10, rect.top + 10);
                    showToast(`Completed home project "${item.title}"!`, "success");
                }
            }
        });
    });

    // Direct Deep-Link Jump to Home & Household
    container.querySelectorAll("[data-home-jump-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (typeof navigate !== "function") return;
            setPendingDeepLink({
                view: "household",
                subtab: btn.dataset.homeJumpSubtab || "chore",
                itemId: btn.dataset.homeJumpId || "",
                kind: "home"
            });
            navigate("household");
        });
    });

    container.querySelectorAll(".sw-mirror-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const swId = cb.dataset.swId;
            if (!swId) return;
            const existing = state.schoolWork.find((x) => x.id === swId);
            const docRef = resolveSchoolWorkDocRef(existing);
            if (!existing || !docRef) return;

            const nextDone = cb.checked;
            await updateDoc(docRef, {
                completed: nextDone,
                updatedAt: serverTimestamp()
            });
            if (nextDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
                showToast("Completed & synced!", "success");
            }
        });
    });

    container.querySelectorAll("[data-sw-jump-view]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const view = btn.dataset.swJumpView;
            if (!view || typeof navigate !== "function") return;
            setPendingDeepLink({
                view,
                subtab: btn.dataset.swJumpSubtab || "",
                itemId: btn.dataset.swJumpId || "",
                kind: view
            });
            navigate(view);
        });
    });

    container.querySelectorAll("[data-appt-wrapup-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const task = state.tasks.find((t) => t.id === btn.dataset.apptWrapupId);
            if (task) openAppointmentWrapUpModal(task);
        });
    });

    container.querySelectorAll(".task-complete-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const taskId = cb.dataset.taskId;
            const task = state.tasks.find((t) => t.id === taskId);
            if (!task || !state.householdId) return;

            const nextDone = cb.checked;
            const updates = {
                completed: nextDone,
                completedAt: nextDone ? new Date().toISOString() : null
            };

            if (nextDone && task.category === "Medication") {
                await recordMedicationCompletion(task.title || task.text, task.profileId, task.notes || "");
                showToast(`Medication timestamp logged for "${task.title || task.text}"`, "success");
            }

            if (nextDone && task.recurring && task.recurring !== "none" && !task.nextSpawned) {
                const nextDate = computeNextRecurrenceDate(task.date, task.recurring);
                if (nextDate) {
                    updates.nextSpawned = true;
                    await addDoc(householdCol(state.householdId, "tasks"), {
                        title: task.title || task.text,
                        date: nextDate,
                        time: task.time || "",
                        endTime: task.endTime || "",
                        category: task.category || "Personal",
                        priority: task.priority || "medium",
                        recurring: task.recurring,
                        location: task.location || "",
                        notes: task.notes || "",
                        profileId: task.profileId || "all",
                        appointment: task.appointment ? { ...task.appointment } : null,
                        subtasks: (task.subtasks || []).map((s) => ({ title: s.title, done: false })),
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Next ${task.recurring} occurrence scheduled for ${formatDateShort(nextDate)}`, "info");
                }
            }

            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), updates);

            if (nextDone) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
                await evaluateCustomRules("task_completed", {
                    title: task.title || task.text,
                    category: task.category,
                    profileId: task.profileId
                }, showToast);

                if (isAppointmentTask(task)) {
                    openAppointmentWrapUpModal({ ...task, completed: true });
                }
            }
        });
    });

    container.querySelectorAll(".subtask-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            const task = state.tasks.find((t) => t.id === cb.dataset.taskId);
            if (!task || !state.householdId) return;
            const idx = Number(cb.dataset.subIdx);
            const nextSubs = (task.subtasks || []).map((s, i) => i === idx ? { ...s, done: cb.checked } : s);
            await updateDoc(householdDocRef(state.householdId, "tasks", task.id), { subtasks: nextSubs });
        });
    });

    container.querySelectorAll(".edit-task-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const task = state.tasks.find((t) => t.id === btn.dataset.taskId);
            if (task) openTaskEditorModal(task);
        });
    });

    container.querySelectorAll(".del-task-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const task = state.tasks.find((t) => t.id === btn.dataset.taskId);
            const isAppt = task && isAppointmentTask(task);
            const ok = await confirmDeleteModal({
                title: isAppt ? "Delete appointment?" : "Delete activity?",
                itemName: task?.title || task?.text || "Activity"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "tasks", btn.dataset.taskId));
            showToast(isAppt ? "Appointment deleted." : "Activity deleted.", "info");
        });
    });
}

function openTaskEditorModal(existingTask = null, defaults = {}) {
    const isEdit = Boolean(existingTask);
    const t = existingTask || {
        title: "",
        date: defaults.date || myDayDateISO,
        time: defaults.time || "",
        endTime: defaults.endTime || "",
        category: defaults.category || "Personal",
        priority: "medium",
        recurring: "none",
        profileId: state.activeProfileId || "all",
        location: "",
        notes: "",
        subtasks: [],
        appointment: null
    };

    const startsAsAppt = t.category === "Appointment" || Boolean(t.appointment);
    const seedAppt = t.appointment || (t.location ? { address: t.location } : null);
    const subtasksText = (t.subtasks || []).map((s) => s.title).join("\n");
    const initDurMins = getTaskDurationMinutes(t.time, t.endTime);

    openModal(
        isEdit
            ? (startsAsAppt ? "Edit Appointment" : "Edit Activity / Task")
            : (startsAsAppt ? "New Appointment" : "New Activity / Task"),
        `
        <form id="task-editor-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Title *</label>
                <input name="title" required value="${escapeHtml(t.title || t.text || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${startsAsAppt ? "e.g., Well-Baby Checkup with Dr. Lee" : "e.g., Soccer practice, Take morning meds, Team meeting"}">
            </div>

            <div class="subtle-card p-3.5 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        <span>⏰</span>
                        <span>Schedule (Optional for Visual Timeline)</span>
                    </span>
                    <span id="task-duration-live-badge" class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full app-pill ${initDurMins > 0 ? "" : "hidden"}">
                        ${initDurMins > 0 ? `⏱️ ${escapeHtml(formatDurationBadge(initDurMins))}` : ""}
                    </span>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${escapeHtml(t.date || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Start Time</label>
                        <input type="time" name="time" id="task-start-time-input" value="${escapeHtml(t.time || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">End Time</label>
                        <input type="time" name="endTime" id="task-end-time-input" value="${escapeHtml(t.endTime || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs sm:text-sm">
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span class="text-[10px] font-bold uppercase tracking-wider muted-text mr-0.5">Duration:</span>
                    ${DURATION_PRESETS.map((p) => `
                        <button type="button" data-dur-mins="${p.mins}" class="duration-chip-btn ${initDurMins === p.mins ? "active" : ""}">
                            ${p.label}
                        </button>
                    `).join("")}
                    <button type="button" id="task-clear-times-btn" class="duration-chip-btn ml-auto ${t.time || t.endTime ? "" : "hidden"}" title="Clear times to make this an Anytime task">
                        ✕ Clear
                    </button>
                </div>
                <p id="task-time-warn" class="text-[11px] font-bold text-rose-500 hidden">End Time should be after Start Time.</p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                    <select name="category" id="task-editor-cat-select" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        ${TASK_CATEGORIES.map((c) => `<option value="${c.id}" ${t.category === c.id ? "selected" : ""}>${c.icon} ${c.id}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Priority</label>
                    <select name="priority" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        <option value="low" ${t.priority === "low" ? "selected" : ""}>Low</option>
                        <option value="medium" ${(t.priority || "medium") === "medium" ? "selected" : ""}>Medium</option>
                        <option value="high" ${t.priority === "high" ? "selected" : ""}>High</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Recurring</label>
                    <select name="recurring" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        <option value="none" ${(t.recurring || "none") === "none" ? "selected" : ""}>One-Time</option>
                        <option value="daily" ${t.recurring === "daily" ? "selected" : ""}>Daily</option>
                        <option value="weekly" ${t.recurring === "weekly" ? "selected" : ""}>Weekly</option>
                        <option value="monthly" ${t.recurring === "monthly" ? "selected" : ""}>Monthly</option>
                        <option value="yearly" ${t.recurring === "yearly" ? "selected" : ""}>Yearly</option>
                    </select>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="${startsAsAppt ? "sm:col-span-2" : ""}" id="task-editor-person-col">
                    <label class="block text-xs font-semibold mb-1 muted-text">Assign to Person</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${renderProfileSelectOptions(t.profileId || "all", true)}
                    </select>
                </div>
                <div id="task-generic-location-wrap" class="${startsAsAppt ? "hidden" : ""}">
                    <label class="block text-xs font-semibold mb-1 muted-text">Location / Link</label>
                    <input name="location" value="${escapeHtml(t.location || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Address, place name, or link">
                </div>
            </div>

            <div id="task-appt-fields-wrap" class="${startsAsAppt ? "" : "hidden"}">
                ${renderAppointmentFormFields(seedAppt, { prefix: "task_appt" })}
            </div>

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Subtasks (one per line)</label>
                <textarea name="subtasks" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Pack lunch&#10;Confirm appointment">${escapeHtml(subtasksText)}</textarea>
            </div>

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Notes</label>
                <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Additional details...">${escapeHtml(t.notes || "")}</textarea>
            </div>

            <div class="flex flex-wrap gap-2.5 pt-1">
                ${isEdit && startsAsAppt ? `
                    <button type="button" id="task-open-wrapup-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">
                        Post-Visit Wrap-Up
                    </button>
                ` : ""}
                ${isEdit ? `
                    <button type="button" id="task-modal-delete" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">
                        Delete
                    </button>
                ` : ""}
                <button type="button" id="task-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
        `,
        {
            maxWidth: "max-w-xl",
            onMount: (bodyEl) => {
                const startInp = bodyEl.querySelector("#task-start-time-input");
                const endInp = bodyEl.querySelector("#task-end-time-input");
                const durBadge = bodyEl.querySelector("#task-duration-live-badge");
                const warnEl = bodyEl.querySelector("#task-time-warn");
                const clearBtn = bodyEl.querySelector("#task-clear-times-btn");
                const durChips = bodyEl.querySelectorAll("[data-dur-mins]");

                let lockedDurationMins = initDurMins;

                const syncTimeFeedback = () => {
                    const sVal = startInp?.value || "";
                    const eVal = endInp?.value || "";
                    const sMins = parseTimeToMinutes(sVal);
                    const eMins = parseTimeToMinutes(eVal);
                    const dur = getTaskDurationMinutes(sVal, eVal);
                    const isInvalid = sMins !== null && eMins !== null && eMins <= sMins;

                    warnEl?.classList.toggle("hidden", !isInvalid);
                    clearBtn?.classList.toggle("hidden", !(sVal || eVal));

                    if (durBadge) {
                        if (dur > 0) {
                            durBadge.textContent = `⏱️ ${formatDurationBadge(dur)}`;
                            durBadge.classList.remove("hidden");
                        } else {
                            durBadge.classList.add("hidden");
                        }
                    }

                    durChips.forEach((chip) => {
                        chip.classList.toggle("active", dur > 0 && Number(chip.dataset.durMins) === dur);
                    });
                };

                startInp?.addEventListener("change", () => {
                    const sMins = parseTimeToMinutes(startInp.value);
                    if (sMins !== null && lockedDurationMins > 0 && endInp) {
                        endInp.value = minutesToTimeStr(sMins + lockedDurationMins);
                    }
                    syncTimeFeedback();
                });

                endInp?.addEventListener("change", () => {
                    const dur = getTaskDurationMinutes(startInp?.value || "", endInp.value);
                    lockedDurationMins = dur > 0 ? dur : 0;
                    syncTimeFeedback();
                });

                durChips.forEach((chip) => {
                    chip.addEventListener("click", () => {
                        const mins = Number(chip.dataset.durMins) || 30;
                        lockedDurationMins = mins;
                        if (startInp && !startInp.value) {
                            startInp.value = "09:00";
                        }
                        const sMins = parseTimeToMinutes(startInp?.value || "09:00");
                        if (endInp && sMins !== null) {
                            endInp.value = minutesToTimeStr(sMins + mins);
                        }
                        syncTimeFeedback();
                    });
                });

                clearBtn?.addEventListener("click", () => {
                    if (startInp) startInp.value = "";
                    if (endInp) endInp.value = "";
                    lockedDurationMins = 0;
                    syncTimeFeedback();
                });

                syncTimeFeedback();

                const catSel = bodyEl.querySelector("#task-editor-cat-select");
                const apptWrap = bodyEl.querySelector("#task-appt-fields-wrap");
                const locWrap = bodyEl.querySelector("#task-generic-location-wrap");
                const personCol = bodyEl.querySelector("#task-editor-person-col");

                if (apptWrap) {
                    bindAppointmentFormFields(apptWrap, { prefix: "task_appt" });
                }

                catSel?.addEventListener("change", () => {
                    const isAppt = catSel.value === "Appointment";
                    apptWrap?.classList.toggle("hidden", !isAppt);
                    locWrap?.classList.toggle("hidden", isAppt);
                    personCol?.classList.toggle("sm:col-span-2", isAppt);
                });

                bodyEl.querySelector("#task-open-wrapup-btn")?.addEventListener("click", () => {
                    closeModal();
                    setTimeout(() => openAppointmentWrapUpModal(t), 260);
                });

                bodyEl.querySelector("#task-modal-delete")?.addEventListener("click", async () => {
                    const ok = await confirmDeleteModal({
                        title: startsAsAppt ? "Delete appointment?" : "Delete activity?",
                        itemName: t.title || t.text || "Activity"
                    });
                    if (!ok || !state.householdId) return;
                    await deleteDoc(householdDocRef(state.householdId, "tasks", t.id));
                    closeModal();
                    showToast(startsAsAppt ? "Appointment deleted." : "Activity deleted.", "info");
                });

                bodyEl.querySelector("#task-modal-cancel")?.addEventListener("click", closeModal);

                bodyEl.querySelector("#task-editor-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    if (!state.householdId) return;
                    const fd = new FormData(e.target);

                    const rawStart = String(fd.get("time") || "").trim();
                    let rawEnd = String(fd.get("endTime") || "").trim();

                    if (!rawStart) {
                        rawEnd = "";
                    } else if (rawEnd) {
                        const sM = parseTimeToMinutes(rawStart);
                        const eM = parseTimeToMinutes(rawEnd);
                        if (sM !== null && eM !== null && eM <= sM) {
                            warnEl?.classList.remove("hidden");
                            endInp?.focus();
                            showToast("End Time must be later than Start Time.", "error");
                            return;
                        }
                    }

                    const oldMap = new Map((t.subtasks || []).map((s) => [s.title, s.done]));
                    const subtasks = (fd.get("subtasks") || "")
                        .split("\n")
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((title) => ({ title, done: !!oldMap.get(title) }));

                    const category = fd.get("category") || "Personal";
                    const isAppt = category === "Appointment";
                    const appointmentPayload = isAppt
                        ? extractAppointmentFormData(fd, { prefix: "task_appt" })
                        : null;

                    const payload = {
                        title: fd.get("title").trim(),
                        date: fd.get("date") || "",
                        time: rawStart,
                        endTime: rawEnd,
                        category,
                        priority: fd.get("priority") || "medium",
                        recurring: fd.get("recurring") || "none",
                        profileId: fd.get("profileId") || "all",
                        location: isAppt ? (appointmentPayload?.address || "") : (fd.get("location") || "").trim(),
                        notes: (fd.get("notes") || "").trim(),
                        subtasks,
                        appointment: appointmentPayload,
                        updatedAt: serverTimestamp()
                    };

                    if (isEdit) {
                        await updateDoc(householdDocRef(state.householdId, "tasks", t.id), payload);
                        showToast(isAppt ? "Appointment updated!" : "Activity updated!", "success");
                    } else {
                        await addDoc(householdCol(state.householdId, "tasks"), {
                            ...payload,
                            completed: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        showToast(isAppt ? "Appointment added!" : "Activity added!", "success");
                    }
                    closeModal();
                });
            }
        }
    );
}

function openReminderEditorModal(existingRem = null, onSaved = null) {
    const isEdit = Boolean(existingRem);
    const adminTypes = REMINDER_TYPES.filter((rt) => !CELEBRATION_TYPE_IDS.has(rt.id));
    const r = existingRem || {
        title: "",
        type: "bill",
        date: getTodayISO(),
        time: "",
        recurring: "once",
        leadDays: 14,
        notifyPref: "In-App Banner",
        profileId: state.activeProfileId || "all",
        notes: ""
    };

    openModal(isEdit ? "Edit Admin Reminder / Expiration" : "New Admin Reminder / Expiration", `
        <form id="rem-editor-form" class="space-y-3.5">
            ${!isEdit ? `
                <div class="subtle-card px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px]">
                    <span class="muted-text">Adding a Birthday, Anniversary, or Family Event?</span>
                    <button type="button" id="rem-switch-to-cel" class="font-extrabold text-pink-600 dark:text-pink-300 hover:underline cursor-pointer">✨ Use Celebrations →</button>
                </div>
            ` : ""}

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Title *</label>
                <input name="title" required value="${escapeHtml(r.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Car Registration Renewal, Passport Expiry, Rent">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Reminder Category</label>
                    <select name="type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${adminTypes.map((rt) => `<option value="${rt.id}" ${r.type === rt.id ? "selected" : ""}>${rt.icon} ${rt.label}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Person / Scope</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${renderProfileSelectOptions(r.profileId || "all", true)}
                    </select>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Target / Expiry Date *</label>
                    <input type="date" name="date" required value="${escapeHtml(r.date || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Time (Optional)</label>
                    <input type="time" name="time" value="${escapeHtml(r.time || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Repeat</label>
                    <select name="recurring" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        <option value="once" ${r.recurring === "once" ? "selected" : ""}>One-Time</option>
                        <option value="daily" ${r.recurring === "daily" ? "selected" : ""}>Daily</option>
                        <option value="weekly" ${r.recurring === "weekly" ? "selected" : ""}>Weekly</option>
                        <option value="monthly" ${r.recurring === "monthly" ? "selected" : ""}>Monthly</option>
                        <option value="yearly" ${r.recurring === "yearly" ? "selected" : ""}>Yearly</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Remind Before (Days)</label>
                    <input type="number" name="leadDays" min="0" max="180" value="${Number(r.leadDays) || 14}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Notification Style</label>
                    <select name="notifyPref" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                        <option value="In-App Banner" ${r.notifyPref === "In-App Banner" ? "selected" : ""}>In-App Banner</option>
                        <option value="Urgent Highlight" ${r.notifyPref === "Urgent Highlight" ? "selected" : ""}>Urgent Highlight</option>
                        <option value="Silent Log" ${r.notifyPref === "Silent Log" ? "selected" : ""}>Silent Log</option>
                    </select>
                </div>
            </div>

            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Policy number, renewal link, or details...">${escapeHtml(r.notes || "")}</textarea>

            <div class="flex gap-2.5 pt-1">
                ${isEdit ? `
                    <button type="button" id="rem-modal-delete" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">
                        Delete
                    </button>
                ` : ""}
                <button type="button" id="rem-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Reminder"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#rem-switch-to-cel")?.addEventListener("click", () => {
                closeModal();
                setTimeout(() => openCelebrationEditorModal(null, { onSaved }), 240);
            });

            bodyEl.querySelector("#rem-modal-delete")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({
                    title: "Delete reminder?",
                    itemName: r.title || "Reminder"
                });
                if (!ok || !state.householdId) return;
                await deleteDoc(householdDocRef(state.householdId, "reminders", r.id));
                closeModal();
                showToast("Reminder deleted.", "info");
            });

            bodyEl.querySelector("#rem-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#rem-editor-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = {
                    title: fd.get("title").trim(),
                    type: fd.get("type") || "bill",
                    date: fd.get("date"),
                    time: fd.get("time") || "",
                    recurring: fd.get("recurring") || "once",
                    leadDays: Number(fd.get("leadDays")) || 14,
                    notifyPref: fd.get("notifyPref") || "In-App Banner",
                    profileId: fd.get("profileId") || "all",
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "reminders", r.id), payload);
                    showToast("Reminder updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "reminders"), {
                        ...payload,
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Reminder saved!", "success");
                }
                closeModal();
            });
        }
    });
}
