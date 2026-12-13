// ============================================================================
// NestKnot — Daily Planner, Smart Schedule, Calendar & Reminders Manager
// Exports: renderMyDay(container, navigate), renderCalendar(container, navigate)
// Full Rich Activity & Appointment Cards (All Info + Post-Appointment Wrap-Up)
// Kawaii Icons • Animated Chibi Avatars • Cute Yes/No Delete • Edit Everything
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
    TASK_CATEGORIES,
    REMINDER_TYPES
} from "../data-catalog.js";

import {
    state,
    filterByActiveProfile,
    getProfileById,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatDateShort,
    formatTime12h,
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

import {
    isAppointmentTask,
    getAppointmentTypeLabel,
    renderAppointmentFormFields,
    bindAppointmentFormFields,
    extractAppointmentFormData,
    renderAppointmentDetailsSnippet,
    openAppointmentWrapUpModal
} from "../appointments.js";

// --- Local Module UI State ---
let myDayDateISO = getTodayISO();
let myDayCategoryFilter = "all";
let myDayPriorityFilter = "all";
let myDayShowCompleted = true;

let calendarMode = "month"; // 'month' | 'week' | 'day' | 'reminders'
let calendarCursorDate = new Date();
let calendarSelectedISO = getTodayISO();
let reminderTypeFilter = "all";

const TIMELINE_HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 to 22:00

const PRIORITY_META = {
    high:   { label: "High",   icon: "🔥", badge: "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30" },
    medium: { label: "Medium", icon: "✨", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
    low:    { label: "Low",    icon: "🌿", badge: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30" }
};

function getCategoryMeta(catId) {
    return TASK_CATEGORIES.find((c) => c.id === catId) || { id: catId || "Personal", icon: "✨", color: "#8b5cf6" };
}

function getCategoryKawaiiIcon(catId) {
    const map = {
        Personal:    "sparkles",
        Work:        "school-work",
        School:      "school-work",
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
    return REMINDER_TYPES.find((r) => r.id === typeId) || { id: "family_event", label: "Reminder", icon: "🔔", leadDays: 14 };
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
        family_event: "family"
    };
    return map[typeId] || "bell";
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

// ============================================================================
// 1. MY DAY VIEW — HOURLY DRAG-AND-DROP TIMELINE & SMART TASK LIST
// ============================================================================

export function renderMyDay(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const todayISO = getTodayISO();
    const allFiltered = filterByActiveProfile(state.tasks);
    const dayTasksAll = allFiltered.filter((t) => t.date === myDayDateISO);
    const overdueTasks = getOverdueTasks(state.activeProfileId);

    const completedCount = dayTasksAll.filter((t) => t.completed).length;
    const totalCount = dayTasksAll.length;
    const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const visibleDayTasks = dayTasksAll.filter((t) => {
        if (!myDayShowCompleted && t.completed) return false;
        if (myDayCategoryFilter !== "all" && (t.category || "Personal") !== myDayCategoryFilter) return false;
        if (myDayPriorityFilter !== "all" && (t.priority || "medium") !== myDayPriorityFilter) return false;
        return true;
    });

    const scheduledTasks = visibleDayTasks
        .filter((t) => t.time && t.time.includes(":"))
        .sort((a, b) => a.time.localeCompare(b.time));

    const unscheduledTasks = visibleDayTasks
        .filter((t) => !t.time || !t.time.includes(":"))
        .sort((a, b) => Number(a.completed) - Number(b.completed));

    const mealWeekId = getWeekId(new Date(myDayDateISO + "T00:00:00"));
    const mealDayKey = getDayKey(new Date(myDayDateISO + "T00:00:00"));
    const mealPlan = state.mealPlans[mealWeekId] || {};
    const dayMeals = [
        { label: "Breakfast", val: mealPlan.breakfast?.[mealDayKey] },
        { label: "Lunch",     val: mealPlan.lunch?.[mealDayKey] },
        { label: "Dinner",    val: mealPlan.dinner?.[mealDayKey] }
    ].filter((m) => m.val);

    const dateObj = new Date(myDayDateISO + "T00:00:00");
    const displayDate = dateObj.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(249,115,22,0.13), rgba(245,158,11,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("my-day", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">Daily Planner &amp; Smart Schedule</p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">My Day</h1>
                        <p class="text-sm muted-text mt-0.5">${escapeHtml(displayDate)} ${myDayDateISO === todayISO ? `<span class="ml-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full app-pill">Today</span>` : ""}</p>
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

            <!-- PROGRESS & DAILY CONTEXT STRIP -->
            <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 lg:col-span-7 flex flex-col justify-center" style="--stagger-i: 1;">
                    <div class="flex items-center justify-between text-xs font-bold mb-1.5">
                        <span>Day Progress (${completedCount} of ${totalCount} completed)</span>
                        <span class="accent-gradient-text">${progressPct}%</span>
                    </div>
                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full transition-all duration-500" style="width:${progressPct}%; background: var(--accent-gradient);"></div>
                    </div>
                </div>

                <div class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 lg:col-span-5 flex items-center justify-between gap-3" style="--stagger-i: 2;">
                    <div class="flex items-center gap-2.5 min-w-0">
                        ${renderKawaiiIcon("meals", { size: "md", animate: false })}
                        <div class="min-w-0">
                            <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Meals Planned</p>
                            <p class="text-xs font-semibold truncate mt-0.5">
                                ${dayMeals.length > 0
                                    ? dayMeals.map((m) => `${m.label}: ${escapeHtml(m.val)}`).join(" • ")
                                    : "No meals scheduled for this day"
                                }
                            </p>
                        </div>
                    </div>
                    <button type="button" id="myday-jump-calendar" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 flex-shrink-0">
                        ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                        <span>Calendar</span>
                    </button>
                </div>
            </section>

            <!-- OVERDUE ALERT BAR -->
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

            <!-- MAIN 2-COLUMN PLANNER WORKSPACE -->
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

                <!-- LEFT: DRAG-AND-DROP HOURLY TIMELINE -->
                <section class="surface-card ${boxAnim} rounded-3xl p-4 sm:p-5 xl:col-span-7 space-y-3" style="--stagger-i: 4;">
                    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b app-border">
                        <div class="flex items-center gap-2.5">
                            ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                            <div>
                                <h2 class="font-display font-bold text-lg">Hourly Visual Timeline</h2>
                                <p class="text-xs muted-text">Drag any activity onto an hour slot to reschedule, or click an empty hour to add.</p>
                            </div>
                        </div>
                        <span class="text-xs font-semibold px-2.5 py-1 rounded-full subtle-card">${scheduledTasks.length} timed</span>
                    </div>

                    <div id="hourly-timeline" class="divide-y divide-transparent">
                        ${TIMELINE_HOURS.map((hour) => {
                            const hourStr = `${String(hour).padStart(2, "0")}:00`;
                            const label12 = formatTime12h(hourStr);
                            const slotItems = scheduledTasks.filter((t) => parseInt(t.time.split(":")[0], 10) === hour);

                            return `
                                <div class="timeline-slot flex items-stretch gap-3 py-2 px-2 rounded-xl" data-drop-hour="${hourStr}">
                                    <button
                                        type="button"
                                        data-click-hour="${hourStr}"
                                        class="w-16 sm:w-20 text-left text-xs font-mono font-bold muted-text hover:text-indigo-500 pt-1 flex-shrink-0"
                                        title="Click to schedule at ${label12}"
                                    >
                                        ${escapeHtml(label12)}
                                    </button>
                                    <div class="flex-1 min-w-0 space-y-1.5">
                                        ${slotItems.length === 0 ? `
                                            <button type="button" data-click-hour="${hourStr}" class="w-full h-10 text-left px-3 rounded-xl text-[11px] muted-text opacity-0 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 transition-all">
                                                + Schedule at ${escapeHtml(label12)}
                                            </button>
                                        ` : slotItems.map((t) => renderTimelineEventCard(t)).join("")}
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </section>

                <!-- RIGHT: ANYTIME TASKS, SUBTASKS & FILTERS -->
                <aside class="surface-card ${boxAnim} rounded-3xl p-4 sm:p-5 xl:col-span-5 space-y-4" style="--stagger-i: 5;">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            ${renderKawaiiIcon("goals", { size: "sm", animate: false })}
                            <span>Tasks &amp; Routines</span>
                        </h2>
                        <span class="text-xs font-semibold px-2.5 py-1 rounded-full subtle-card">${unscheduledTasks.length} unscheduled</span>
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

    bindMyDayEvents(container, navigate);
}

function renderTimelineEventCard(task) {
    const cat = getCategoryMeta(task.category);
    const prio = PRIORITY_META[task.priority || "medium"] || PRIORITY_META.medium;
    const person = getProfileById(task.profileId);
    const isAppt = isAppointmentTask(task);
    const kwIcon = isAppt ? "appointment" : getCategoryKawaiiIcon(task.category);

    return `
        <div
            draggable="true"
            data-task-card="${escapeHtml(task.id)}"
            class="draggable-event p-3.5 rounded-2xl border app-border bg-white/80 dark:bg-slate-900/70 space-y-2.5 shadow-sm ${task.completed ? "opacity-75" : ""}"
            style="border-left: 4px solid ${cat.color};"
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
                            <span class="text-[10.5px] font-mono font-extrabold px-2 py-0.5 rounded-full app-pill">⏰ ${escapeHtml(formatTime12h(task.time))}</span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${prio.badge}">${prio.icon} ${prio.label}</span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(task.category || "Personal")}</span>
                            ${person ? renderMiniPersonPill(person) : ""}
                            ${task.recurring && task.recurring !== "none" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(task.recurring)}</span>` : ""}
                        </div>
                        ${(!isAppt && task.location) ? `<p class="text-xs muted-text">📍 ${escapeHtml(task.location)}</p>` : ""}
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
            style="border-left: 4px solid ${cat.color};"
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
                        ${(!isAppt && task.location) ? `<p class="text-xs muted-text">📍 ${escapeHtml(task.location)}</p>` : ""}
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

    return `
        <div class="p-3 rounded-2xl bg-white/70 dark:bg-black/20 border app-border space-y-2">
            <div class="flex items-start justify-between gap-2">
                <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <input type="checkbox" class="app-checkbox mt-0.5 task-complete-cb flex-shrink-0" data-task-id="${escapeHtml(task.id)}" ${task.completed ? "checked" : ""}>
                    <div class="min-w-0 flex-1 space-y-1">
                        <p class="text-xs font-extrabold break-words flex items-center gap-1.5">
                            ${renderKawaiiIcon(kwIcon, { size: "xs", animate: false })}
                            <span>${escapeHtml(task.title || task.text)}</span>
                        </p>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] ${isOverdue ? "text-rose-500 font-bold" : "muted-text"}">${escapeHtml(formatDateShort(task.date))}${task.time ? ` • ${escapeHtml(formatTime12h(task.time))}` : ""}</span>
                            ${person ? renderMiniPersonPill(person) : ""}
                        </div>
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

/**
 * Rich, Cute & Professional Card used in Calendar → Selected Date Inspector & Day Agenda.
 * Displays EVERY saved field: Member Chibi Avatar, Priority, Time, Recurring, Location,
 * Full Notes, Interactive Subtasks, and the Complete Appointment + Post-Appointment Wrap-Up panel.
 */
function renderCalendarDetailCard(ev) {
    const raw = ev.raw || {};
    const person = getProfileById(raw.profileId);

    if (ev.kind === "task") {
        const prio = PRIORITY_META[raw.priority || "medium"] || PRIORITY_META.medium;
        const isAppt = ev.isAppointment;
        const catLabel = isAppt ? "Appointment" : (raw.category || "Personal");

        return `
            <article class="subtle-card p-3.5 space-y-2.5 ${ev.completed ? "opacity-80" : ""}" style="border-left: 4px solid ${ev.color};">
                <!-- Header Row -->
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5 min-w-0 flex-1">
                        <input type="checkbox" class="app-checkbox mt-0.5 task-complete-cb flex-shrink-0" data-task-id="${escapeHtml(ev.id)}" ${ev.completed ? "checked" : ""}>
                        <div class="min-w-0 flex-1 space-y-1.5">
                            <p class="text-sm font-extrabold break-words flex items-center gap-1.5 ${ev.completed ? "line-through opacity-75" : ""}">
                                ${renderKawaiiIcon(ev.kwIcon, { size: "xs", animate: false })}
                                <span>${escapeHtml(ev.title)}</span>
                            </p>

                            <!-- Rich Metadata Pill Row -->
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${ev.time ? `<span class="text-[10.5px] font-mono font-extrabold px-2 py-0.5 rounded-full app-pill">⏰ ${escapeHtml(formatTime12h(ev.time))}</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(catLabel)}</span>
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${prio.badge}">${prio.icon} ${prio.label}</span>
                                ${person ? renderMiniPersonPill(person) : ""}
                                ${raw.recurring && raw.recurring !== "none" ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card">🔁 ${escapeHtml(raw.recurring)}</span>` : ""}
                                ${ev.completed ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">✓ Completed</span>` : ""}
                            </div>

                            ${(!isAppt && raw.location) ? `
                                <p class="text-xs muted-text flex items-center gap-1">
                                    <span>📍</span><span class="break-words">${escapeHtml(raw.location)}</span>
                                </p>
                            ` : ""}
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

                <!-- Full Appointment & Post-Appointment Wrap-Up Card -->
                ${isAppt ? renderAppointmentDetailsSnippet(raw, { compact: false, showWrapUpBtn: true }) : ""}

                <!-- Full Task Notes -->
                ${renderTaskNotesBox(raw.notes)}

                <!-- Interactive Subtasks Checklist -->
                ${renderSubtasksMini(raw)}
            </article>
        `;
    }

    if (ev.kind === "reminder") {
        const meta = getReminderMeta(raw.type);
        return `
            <article class="subtle-card p-3.5 space-y-2 ${ev.completed ? "opacity-70" : ""}" style="border-left: 4px solid ${ev.color};">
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

    // Birthday or School/Work auto-synced event
    const badgeLabel = ev.kind === "birthday" ? "🎂 Family Birthday" : "🎓 School / Work";
    return `
        <article class="subtle-card p-3.5 space-y-1.5" style="border-left: 4px solid ${ev.color};">
            <div class="flex items-start gap-2.5">
                <span class="mt-0.5 flex-shrink-0">${renderKawaiiIcon(ev.kwIcon, { size: "sm", animate: false })}</span>
                <div class="min-w-0 flex-1 space-y-1">
                    <p class="text-sm font-extrabold break-words ${ev.completed ? "line-through opacity-70" : ""}">${escapeHtml(ev.title)}</p>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${badgeLabel}</span>
                        ${person ? renderMiniPersonPill(person) : ""}
                    </div>
                    ${raw.notes ? `<p class="text-xs secondary-text whitespace-pre-wrap pt-1">${escapeHtml(raw.notes)}</p>` : ""}
                </div>
            </div>
        </article>
    `;
}

function bindMyDayEvents(container, navigate) {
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
    container.querySelector("#myday-add-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: myDayDateISO }));
    container.querySelector("#myday-add-appt-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: myDayDateISO, category: "Appointment" }));
    container.querySelector("#myday-jump-calendar")?.addEventListener("click", () => navigate("calendar"));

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

    container.querySelectorAll("[data-click-hour]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openTaskEditorModal(null, { date: myDayDateISO, time: btn.dataset.clickHour });
        });
    });

    let draggedTaskId = null;

    container.querySelectorAll("[data-task-card]").forEach((card) => {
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
            if (!taskId || !newTime || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), {
                date: myDayDateISO,
                time: newTime,
                updatedAt: serverTimestamp()
            });
            showToast(`Rescheduled to ${formatTime12h(newTime)}`, "success");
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
            if (!taskId || !state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "tasks", taskId), {
                time: "",
                updatedAt: serverTimestamp()
            });
            showToast("Moved to Anytime Tasks", "info");
        });
    }

    bindSharedTaskActions(container);
}

// ============================================================================
// 2. CALENDAR & CENTRALIZED REMINDERS MANAGER
// ============================================================================

export function renderCalendar(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(14,165,233,0.13), rgba(99,102,241,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("calendar", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">Personal &amp; Family Schedule + Important Dates</p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">Calendar &amp; Reminders</h1>
                        <p class="text-sm muted-text mt-0.5">View monthly, weekly, and daily plans alongside appointments, birthdays, bills, renewals, and family milestones.</p>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" id="cal-add-reminder-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                        <span>+ Reminder</span>
                    </button>
                    <button type="button" id="cal-add-appt-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("appointment", { size: "xs", animate: false })}
                        <span>+ Appointment</span>
                    </button>
                    <button type="button" id="cal-add-task-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Event / Task
                    </button>
                </div>
            </section>

            <!-- VIEW MODE SUBTABS -->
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
                    <button type="button" data-cal-mode="reminders" class="subtab-btn inline-flex items-center gap-1.5 ${calendarMode === "reminders" ? "active" : ""}">
                        ${renderKawaiiIcon("bell", { size: "xs", animate: false })}
                        <span>Reminders &amp; Expirations (${state.reminders.length})</span>
                    </button>
                </div>
            </div>

            <!-- ACTIVE VIEW CONTENT -->
            <div id="calendar-view-mount" class="${boxAnim}" style="--stagger-i: 2;">
                ${calendarMode === "month"
                    ? renderMonthCalendarView()
                    : calendarMode === "week"
                        ? renderWeekCalendarView()
                        : calendarMode === "day"
                            ? renderDayAgendaView()
                            : renderRemindersManagerView()
                }
            </div>
        </div>
    `;

    bindCalendarEvents(container, navigate);
}

function buildCalendarEventsMap(yearForAnnual) {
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
            color: cat.color,
            kwIcon: isAppt ? "appointment" : getCategoryKawaiiIcon(t.category),
            completed: !!t.completed,
            raw: t
        });
    });

    filterByActiveProfile(state.reminders).forEach((r) => {
        if (!r.date) return;
        const dateToPlace = r.recurring === "yearly"
            ? `${yearForAnnual}-${r.date.slice(5, 10)}`
            : r.date;
        add(dateToPlace, {
            id: r.id,
            kind: "reminder",
            title: r.title,
            time: r.time || "",
            color: "#ec4899",
            kwIcon: getReminderKawaiiIcon(r.type),
            completed: !!r.completed,
            raw: r
        });
    });

    state.profiles.forEach((p) => {
        if (!p.dob) return;
        if (state.activeProfileId !== "all" && p.id !== state.activeProfileId) return;
        add(`${yearForAnnual}-${p.dob.slice(5, 10)}`, {
            id: `bday_${p.id}`,
            kind: "birthday",
            title: `${p.name}'s Birthday`,
            time: "",
            color: "#f59e0b",
            kwIcon: "people",
            completed: false,
            raw: { profileId: p.id }
        });
    });

    filterByActiveProfile(state.schoolWork).forEach((s) => {
        if (!s.dueDate) return;
        add(s.dueDate, {
            id: s.id,
            kind: "school",
            title: `${s.subject ? s.subject + ": " : ""}${s.title}`,
            time: "",
            color: "#2563eb",
            kwIcon: "school-work",
            completed: !!s.completed,
            raw: s
        });
    });

    return map;
}

function renderMonthCalendarView() {
    const year = calendarCursorDate.getFullYear();
    const month = calendarCursorDate.getMonth();
    const monthLabel = calendarCursorDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = firstDay.getDay();
    const todayISO = getTodayISO();

    const eventsMap = buildCalendarEventsMap(year);
    const cells = [];

    for (let i = 0; i < startWeekday; i++) {
        cells.push(`<div class="calendar-cell other-month"></div>`);
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
        const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const items = eventsMap[iso] || [];
        const isToday = iso === todayISO;
        const isSelected = iso === calendarSelectedISO;

        cells.push(`
            <div class="calendar-cell ${isToday ? "is-today" : ""} ${isSelected ? "ring-2 ring-indigo-500" : ""}" data-cal-day="${iso}">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-bold ${isToday ? "px-1.5 py-0.5 rounded-full brand-logo-badge" : ""}">${d}</span>
                    ${items.length > 0 ? `<span class="text-[10px] font-bold muted-text">${items.length}</span>` : ""}
                </div>
                <div class="mt-1.5 space-y-1 overflow-hidden">
                    ${items.slice(0, 2).map((ev) => `
                        <div class="text-[10px] font-semibold truncate px-1.5 py-0.5 rounded-md bg-white/70 dark:bg-black/25 ${ev.completed ? "line-through opacity-55" : ""}" style="border-left: 3px solid ${ev.color};">
                            ${escapeHtml(ev.title)}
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
        .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));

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

            <!-- Selected Day Inspector (Full Rich Details + Complete Wrap-Up) -->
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

    const eventsMap = buildCalendarEventsMap(mondayDate.getFullYear());
    const todayISO = getTodayISO();

    return `
        <div class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <button type="button" id="cal-prev-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">← Prev Week</button>
                <div class="text-center">
                    <h2 class="font-display text-lg font-extrabold">${escapeHtml(weekDays[0].monthShort)} ${weekDays[0].dayNum} – ${escapeHtml(weekDays[6].monthShort)} ${weekDays[6].dayNum}</h2>
                    <p class="text-[11px] muted-text">Drag any task card across days to reschedule, or tap Edit / Delete</p>
                </div>
                <button type="button" id="cal-next-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Next Week →</button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-7 gap-2.5">
                ${weekDays.map((wd) => {
                    const items = eventsMap[wd.iso] || [];
                    const isToday = wd.iso === todayISO;
                    return `
                        <div class="week-drop-col subtle-card p-2.5 min-h-[220px] flex flex-col gap-2 ${isToday ? "ring-2 ring-indigo-500" : ""}" data-week-drop-iso="${wd.iso}">
                            <div class="flex items-center justify-between pb-1.5 border-b app-border">
                                <span class="text-xs font-extrabold">${escapeHtml(wd.dayName)} ${wd.dayNum}</span>
                                <button type="button" class="week-quick-add icon-btn w-6 h-6 rounded-full text-xs font-bold" data-iso="${wd.iso}" title="Add">+</button>
                            </div>
                            <div class="space-y-1.5 flex-1">
                                ${items.map((ev) => `
                                    <div
                                        ${ev.kind === "task" ? `draggable="true" data-week-task-id="${escapeHtml(ev.id)}"` : ""}
                                        class="${ev.kind === "task" ? "draggable-event" : ""} p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border app-border text-xs ${ev.completed ? "opacity-55 line-through" : ""}"
                                        style="border-left: 3px solid ${ev.color};"
                                    >
                                        <div class="flex items-start justify-between gap-1">
                                            <p class="font-bold break-words flex items-start gap-1 min-w-0">
                                                ${renderKawaiiIcon(ev.kwIcon, { size: "xs", animate: false })}
                                                <span class="truncate">${escapeHtml(ev.title)}</span>
                                            </p>
                                            ${ev.kind === "task" ? `
                                                <button type="button" class="edit-task-btn icon-btn w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" data-task-id="${escapeHtml(ev.id)}" title="Edit">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                            ` : ev.kind === "reminder" ? `
                                                <button type="button" class="edit-rem-btn icon-btn w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" data-rem-id="${escapeHtml(ev.id)}" title="Edit">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                            ` : ""}
                                        </div>
                                        ${ev.isAppointment && ev.apptType ? `<p class="text-[10px] font-bold muted-text truncate mt-0.5">${escapeHtml(ev.apptType)}</p>` : ""}
                                        ${ev.time ? `<p class="text-[10px] muted-text mt-0.5">${escapeHtml(formatTime12h(ev.time))}</p>` : ""}
                                    </div>
                                `).join("")}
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
    const eventsMap = buildCalendarEventsMap(Number(iso.slice(0, 4)));
    const items = (eventsMap[iso] || []).sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));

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

function renderRemindersManagerView() {
    const reminders = filterByActiveProfile(state.reminders)
        .filter((r) => reminderTypeFilter === "all" || r.type === reminderTypeFilter)
        .map((r) => {
            const effDate = r.recurring === "yearly" ? getNextAnnualDate(r.date) : r.date;
            return { ...r, effectiveDate: effDate, daysLeft: getDaysFromToday(effDate) };
        })
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));

    const autoBirthdays = state.profiles
        .filter((p) => p.dob)
        .map((p) => {
            const nextDate = getNextAnnualDate(p.dob);
            return { name: p.name, avatar: p.avatar, photoUrl: p.photoUrl || "", date: nextDate, daysLeft: getDaysFromToday(nextDate) };
        })
        .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));

    return `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-rem-filter="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${reminderTypeFilter === "all" ? "app-pill" : "btn-secondary"}">All (${state.reminders.length})</button>
                    ${REMINDER_TYPES.slice(0, 8).map((rt) => `
                        <button type="button" data-rem-filter="${rt.id}" class="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${reminderTypeFilter === rt.id ? "app-pill" : "btn-secondary"}">
                            ${renderKawaiiIcon(getReminderKawaiiIcon(rt.id), { size: "xs", animate: false })}
                            <span>${escapeHtml(rt.label.split(" / ")[0])}</span>
                        </button>
                    `).join("")}
                </div>
                <select id="rem-filter-select" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                    <option value="all" ${reminderTypeFilter === "all" ? "selected" : ""}>All Types</option>
                    ${REMINDER_TYPES.map((rt) => `<option value="${rt.id}" ${reminderTypeFilter === rt.id ? "selected" : ""}>${rt.icon} ${rt.label}</option>`).join("")}
                </select>
            </div>

            ${autoBirthdays.length > 0 && (reminderTypeFilter === "all" || reminderTypeFilter === "birthday") ? `
                <div class="surface-card rounded-3xl p-4 space-y-2.5">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        ${renderKawaiiIcon("people", { size: "xs", animate: false })}
                        <span>Family Birthdays (Auto-Synced from People Profiles)</span>
                    </p>
                    <div class="flex flex-wrap gap-2">
                        ${autoBirthdays.map((b) => `
                            <div class="subtle-card pl-1.5 pr-3 py-1.5 rounded-full flex items-center gap-2 text-xs">
                                ${renderAnimatedAvatar(b.avatar, { size: "xs", photoUrl: b.photoUrl, name: b.name, interactive: false })}
                                <span class="font-bold">${escapeHtml(b.name)}</span>
                                <span class="muted-text">${escapeHtml(formatDateShort(b.date))}</span>
                                <span class="font-extrabold px-2 py-0.5 rounded-full app-pill">${b.daysLeft === 0 ? "Today!" : `${b.daysLeft}d`}</span>
                            </div>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            ${reminders.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="mb-1 flex justify-center">${renderKawaiiIcon("bell", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No reminders in this category</h3>
                    <p class="text-xs muted-text">Track birthdays, anniversaries, bills, rent, insurance renewals, passports, driver's licenses, vehicle registration, and warranties.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${reminders.map((r) => {
                        const meta = getReminderMeta(r.type);
                        const person = getProfileById(r.profileId);
                        const urgent = !r.completed && r.daysLeft !== null && r.daysLeft <= 7;
                        return `
                            <div class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${r.completed ? "opacity-55" : ""}">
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
    container.querySelector("#cal-add-task-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: calendarSelectedISO }));
    container.querySelector("#cal-add-appt-btn")?.addEventListener("click", () => openTaskEditorModal(null, { date: calendarSelectedISO, category: "Appointment" }));
    container.querySelector("#cal-add-reminder-btn")?.addEventListener("click", () => openReminderEditorModal(null));

    container.querySelectorAll("[data-cal-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            calendarMode = btn.dataset.calMode;
            renderCalendar(container, navigate, { animate: false });
        });
    });

    container.querySelector("#cal-prev-month")?.addEventListener("click", () => {
        calendarCursorDate = new Date(calendarCursorDate.getFullYear(), calendarCursorDate.getMonth() - 1, 1);
        renderCalendar(container, navigate, { animate: false });
    });
    container.querySelector("#cal-next-month")?.addEventListener("click", () => {
        calendarCursorDate = new Date(calendarCursorDate.getFullYear(), calendarCursorDate.getMonth() + 1, 1);
        renderCalendar(container, navigate, { animate: false });
    });
    container.querySelector("#cal-today-month")?.addEventListener("click", () => {
        calendarCursorDate = new Date();
        calendarSelectedISO = getTodayISO();
        renderCalendar(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-cal-day]").forEach((cell) => {
        cell.addEventListener("click", () => {
            calendarSelectedISO = cell.dataset.calDay;
            renderCalendar(container, navigate, { animate: false });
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
        renderCalendar(container, navigate, { animate: false });
    });
    container.querySelector("#cal-next-week")?.addEventListener("click", () => {
        calendarCursorDate.setDate(calendarCursorDate.getDate() + 7);
        renderCalendar(container, navigate, { animate: false });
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
        renderCalendar(container, navigate, { animate: false });
    });
    container.querySelector("#cal-day-next")?.addEventListener("click", () => {
        calendarSelectedISO = shiftISO(calendarSelectedISO, 1);
        renderCalendar(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-rem-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            reminderTypeFilter = btn.dataset.remFilter;
            renderCalendar(container, navigate, { animate: false });
        });
    });
    container.querySelector("#rem-filter-select")?.addEventListener("change", (e) => {
        reminderTypeFilter = e.target.value;
        renderCalendar(container, navigate, { animate: false });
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
            if (rem) openReminderEditorModal(rem);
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

    bindSharedTaskActions(container);
}

// ============================================================================
// 3. SHARED TASK ACTIONS (COMPLETE + WRAP-UP + RECURRING + CUTE DELETE)
// ============================================================================

function bindSharedTaskActions(container) {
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

// ============================================================================
// 4. TASK & REMINDER EDITOR MODALS (WITH CONDITIONAL FULL APPOINTMENT FIELDS)
// ============================================================================

function openTaskEditorModal(existingTask = null, defaults = {}) {
    const isEdit = Boolean(existingTask);
    const t = existingTask || {
        title: "",
        date: defaults.date || myDayDateISO,
        time: defaults.time || "",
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

            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                    <input type="date" name="date" value="${escapeHtml(t.date || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Time (Optional for Timeline)</label>
                    <input type="time" name="time" value="${escapeHtml(t.time || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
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
                    <input name="location" value="${escapeHtml(t.location || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Address, room, or link">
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
                        time: fd.get("time") || "",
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

function openReminderEditorModal(existingRem = null) {
    const isEdit = Boolean(existingRem);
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

    openModal(isEdit ? "Edit Important Date / Reminder" : "New Reminder / Expiration", `
        <form id="rem-editor-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Title *</label>
                <input name="title" required value="${escapeHtml(r.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Car Registration Renewal, Passport Expiry, Rent">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Reminder Category</label>
                    <select name="type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${REMINDER_TYPES.map((rt) => `<option value="${rt.id}" ${r.type === rt.id ? "selected" : ""}>${rt.icon} ${rt.label}</option>`).join("")}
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
                    type: fd.get("type") || "family_event",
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