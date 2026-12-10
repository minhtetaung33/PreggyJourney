// ============================================================================
// LumaLife — Homework, School, Learning & Work Management Module
// Exports: renderSchoolWork(container, navigate), cleanupSchoolWorkTimers()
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
    filterByActiveProfile,
    setActiveProfile,
    getProfileById,
    getTodayISO,
    formatDateShort,
    formatTime12h,
    getDaysFromToday,
    escapeHtml
} from "../state.js";

import { evaluateCustomRules } from "../rules-engine.js";

import {
    openModal,
    closeModal,
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

// --- Local Module UI State ---
let activeSWTab = "assignments"; // 'assignments' | 'schedule' | 'grades' | 'study'
let assignmentKindFilter = "all"; // 'all' | 'homework' | 'exam' | 'project' | 'work_deadline'
let showCompletedSW = true;

// --- Study Focus Timer State (Pomodoro) ---
let studyTimerInterval = null;
let studyMode = "focus"; // 'focus' | 'break'
let studyFocusMins = 25;
let studyBreakMins = 5;
let studySecondsLeft = 25 * 60;
let studyRunning = false;
let completedFocusSessions = 0;

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const KIND_META = {
    homework:      { label: "Homework",      icon: "📚", badge: "bg-blue-500/15 text-blue-600 dark:text-blue-300" },
    exam:          { label: "Exam / Test",   icon: "📝", badge: "bg-rose-500/15 text-rose-600 dark:text-rose-300" },
    project:       { label: "Project / Pres.", icon: "📊", badge: "bg-purple-500/15 text-purple-600 dark:text-purple-300" },
    work_deadline: { label: "Work Deadline", icon: "💼", badge: "bg-teal-500/15 text-teal-600 dark:text-teal-300" }
};

const SCHEDULE_TYPE_META = {
    class:           { label: "Class",          icon: "🎓", color: "#3b82f6" },
    work:            { label: "Work Shift",     icon: "💼", color: "#0d9488" },
    extracurricular: { label: "Extracurricular",icon: "⚽", color: "#f59e0b" },
    meeting:         { label: "Parent-Teacher / Meeting", icon: "🤝", color: "#ec4899" }
};

// ============================================================================
// HELPERS: GPA & TIMER CLEANUP
// ============================================================================

function scoreToGradeInfo(scoreNum) {
    const s = Number(scoreNum);
    if (Number.isNaN(s)) return { letter: "-", points: 0 };
    if (s >= 93) return { letter: "A",  points: 4.0 };
    if (s >= 90) return { letter: "A-", points: 3.7 };
    if (s >= 87) return { letter: "B+", points: 3.3 };
    if (s >= 83) return { letter: "B",  points: 3.0 };
    if (s >= 80) return { letter: "B-", points: 2.7 };
    if (s >= 77) return { letter: "C+", points: 2.3 };
    if (s >= 73) return { letter: "C",  points: 2.0 };
    if (s >= 70) return { letter: "C-", points: 1.7 };
    if (s >= 67) return { letter: "D+", points: 1.3 };
    if (s >= 63) return { letter: "D",  points: 1.0 };
    return { letter: "F", points: 0.0 };
}

function calculateGPA(gradeItems) {
    if (!gradeItems || gradeItems.length === 0) return { gpa: null, avgPct: null };
    let totalPoints = 0;
    let totalCredits = 0;
    let pctSum = 0;

    gradeItems.forEach((g) => {
        const credits = Math.max(0.5, Number(g.credits) || 1);
        const info = scoreToGradeInfo(g.score);
        totalPoints += info.points * credits;
        totalCredits += credits;
        pctSum += Number(g.score) || 0;
    });

    return {
        gpa: totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : null,
        avgPct: Math.round(pctSum / gradeItems.length)
    };
}

function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function cleanupSchoolWorkTimers() {
    if (studyTimerInterval) {
        clearInterval(studyTimerInterval);
        studyTimerInterval = null;
        studyRunning = false;
    }
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderSchoolWork(container, navigate) {
    if (!container) return;

    const allItems = filterByActiveProfile(state.schoolWork);
    const assignmentItems = allItems.filter((i) => ["homework", "exam", "project", "work_deadline"].includes(i.kind));
    const scheduleItems = allItems.filter((i) => i.kind === "schedule");
    const gradeItems = allItems.filter((i) => i.kind === "grade");
    const readingItems = allItems.filter((i) => i.kind === "reading");
    const supplyItems = allItems.filter((i) => i.kind === "supply");
    const learningGoals = allItems.filter((i) => i.kind === "learning_goal");

    const openAssignments = assignmentItems.filter((a) => !a.completed).length;

    // Student profiles for Parent Quick-Monitor bar
    const studentProfiles = state.profiles.filter((p) =>
        (p.lifeStages || []).some((s) => ["preschool", "school_age", "teenager", "young_adult"].includes(s))
        || (p.enabledModules || []).some((m) => ["school_homework", "school_grades", "school_exams"].includes(m))
    );

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(59,130,246,0.14), rgba(99,102,241,0.10));">
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">Homework, Learning, Grades &amp; Work Schedules</p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">🎓 School &amp; Work</h1>
                    <p class="text-sm muted-text mt-1">Track assignments, exams, projects, class &amp; work schedules, GPA, reading progress, study sessions, and supplies.</p>
                </div>

                <div class="flex flex-wrap gap-2">
                    <button type="button" id="sw-add-schedule-btn" class="btn-secondary px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold">
                        + Class / Work Shift
                    </button>
                    <button type="button" id="sw-add-assignment-btn" class="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm">
                        + Homework / Exam / Deadline
                    </button>
                </div>
            </section>

            <!-- PARENT & STUDENT QUICK-SWITCH MONITOR BAR -->
            ${studentProfiles.length > 0 ? `
                <section class="surface-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider muted-text mr-1">👀 Quick Monitor:</span>
                    <button type="button" data-sw-profile="all" class="px-3 py-1.5 rounded-xl text-xs font-bold ${state.activeProfileId === "all" ? "app-pill" : "btn-secondary"}">
                        🏡 Everyone
                    </button>
                    ${studentProfiles.map((p) => {
                        const pPending = state.schoolWork.filter((i) => i.profileId === p.id && !i.completed && ["homework", "exam", "project"].includes(i.kind)).length;
                        return `
                            <button type="button" data-sw-profile="${escapeHtml(p.id)}" class="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${state.activeProfileId === p.id ? "app-pill" : "btn-secondary"}">
                                <span>${escapeHtml(p.avatar || "🎓")}</span>
                                <span>${escapeHtml(p.name)}</span>
                                ${pPending > 0 ? `<span class="px-1.5 py-0.2 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-300 text-[10px]">${pPending}</span>` : ""}
                            </button>
                        `;
                    }).join("")}
                </section>
            ` : ""}

            <!-- SUBTAB BAR -->
            <div class="subtab-bar">
                <button type="button" data-sw-tab="assignments" class="subtab-btn ${activeSWTab === "assignments" ? "active" : ""}">📚 Assignments &amp; Deadlines (${openAssignments})</button>
                <button type="button" data-sw-tab="schedule" class="subtab-btn ${activeSWTab === "schedule" ? "active" : ""}">🗓️ Class, Work &amp; Activities (${scheduleItems.length})</button>
                <button type="button" data-sw-tab="grades" class="subtab-btn ${activeSWTab === "grades" ? "active" : ""}">🎓 Grades, GPA &amp; Reading</button>
                <button type="button" data-sw-tab="study" class="subtab-btn ${activeSWTab === "study" ? "active" : ""}">⏱️ Study Timer, Goals &amp; Supplies</button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeSWTab === "assignments"
                    ? renderAssignmentsTab(assignmentItems)
                    : activeSWTab === "schedule"
                        ? renderScheduleTab(scheduleItems)
                        : activeSWTab === "grades"
                            ? renderGradesAndReadingTab(gradeItems, readingItems)
                            : renderStudyAndSuppliesTab(learningGoals, supplyItems)
                }
            </div>
        </div>
    `;

    bindSchoolWorkEvents(container, navigate);
}

// ============================================================================
// TAB 1: HOMEWORK, EXAMS, PROJECTS & WORK DEADLINES
// ============================================================================

function renderAssignmentsTab(items) {
    const filtered = items
        .filter((i) => assignmentKindFilter === "all" || i.kind === assignmentKindFilter)
        .filter((i) => showCompletedSW || !i.completed)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-kind-filter="all" class="px-3 py-1.5 rounded-xl text-xs font-bold ${assignmentKindFilter === "all" ? "app-pill" : "btn-secondary"}">All (${items.length})</button>
                    ${Object.entries(KIND_META).map(([k, m]) => `
                        <button type="button" data-kind-filter="${k}" class="px-3 py-1.5 rounded-xl text-xs font-semibold ${assignmentKindFilter === k ? "app-pill" : "btn-secondary"}">${m.icon} ${m.label}</button>
                    `).join("")}
                </div>

                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="sw-show-completed" class="app-checkbox" ${showCompletedSW ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">📚</div>
                    <h3 class="font-display font-bold text-lg">No assignments or deadlines here</h3>
                    <p class="text-xs muted-text">Add homework, tests, group projects, presentations, or work milestones.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${filtered.map((item) => {
                        const meta = KIND_META[item.kind] || KIND_META.homework;
                        const person = getProfileById(item.profileId);
                        const daysLeft = getDaysFromToday(item.dueDate);
                        const isOverdue = !item.completed && daysLeft !== null && daysLeft < 0;
                        const isSoon = !item.completed && daysLeft !== null && daysLeft >= 0 && daysLeft <= 2;

                        return `
                            <article class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-55" : ""} ${isOverdue ? "border-rose-500" : ""}">
                                <div>
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${meta.badge}">${meta.icon} ${meta.label}</span>
                                        ${item.dueDate ? `
                                            <span class="text-[11px] font-extrabold ${isOverdue ? "text-rose-500" : isSoon ? "text-amber-600 dark:text-amber-400" : "muted-text"}">
                                                ${item.completed ? "Done ✓" : isOverdue ? `Overdue ${Math.abs(daysLeft)}d` : daysLeft === 0 ? "Due TODAY" : daysLeft === 1 ? "Tomorrow" : formatDateShort(item.dueDate)}
                                            </span>
                                        ` : ""}
                                    </div>

                                    <div class="flex items-start gap-2.5 mt-2.5">
                                        <input type="checkbox" class="app-checkbox mt-0.5 sw-toggle-cb" data-sw-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>
                                        <div class="min-w-0 flex-1">
                                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                                            <p class="text-xs muted-text mt-0.5">
                                                ${escapeHtml(item.subject || "General")}
                                                ${person ? ` • ${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}` : ""}
                                            </p>
                                            ${item.notes ? `<p class="text-xs secondary-text mt-1.5 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                                        </div>
                                    </div>
                                </div>

                                <div class="flex justify-end gap-1 pt-2 border-t app-border">
                                    <button type="button" class="sw-edit-assign-btn icon-btn p-1.5 rounded-lg text-xs" data-sw-id="${escapeHtml(item.id)}" title="Edit">✏️</button>
                                    <button type="button" class="sw-del-btn icon-btn p-1.5 rounded-lg text-xs text-rose-500" data-sw-id="${escapeHtml(item.id)}" title="Delete">🗑️</button>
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
// TAB 2: CLASS, WORK & EXTRACURRICULAR WEEKLY SCHEDULE + MEETINGS
// ============================================================================

function renderScheduleTab(scheduleItems) {
    const meetings = scheduleItems.filter((s) => s.scheduleType === "meeting");
    const weeklyBlocks = scheduleItems.filter((s) => s.scheduleType !== "meeting");

    return `
        <div class="space-y-6">
            <!-- Weekly Timetable Grid -->
            <div class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">🗓️ Weekly Class, Work &amp; Extracurricular Timetable</h2>
                        <p class="text-xs muted-text">Organize school periods, work shifts, sports practices, music lessons, and clubs.</p>
                    </div>
                    <button type="button" id="sw-sched-tab-add-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add Block</button>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5">
                    ${WEEKDAYS.map((day) => {
                        const blocks = weeklyBlocks
                            .filter((b) => b.dayOfWeek === day)
                            .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
                        return `
                            <div class="subtle-card p-3 space-y-2 min-h-[150px]">
                                <p class="text-xs font-extrabold uppercase tracking-wider muted-text pb-1.5 border-b app-border">${day.slice(0, 3)}</p>
                                ${blocks.length === 0 ? `<p class="text-[11px] muted-text italic">Free</p>` : blocks.map((b) => {
                                    const meta = SCHEDULE_TYPE_META[b.scheduleType] || SCHEDULE_TYPE_META.class;
                                    const person = getProfileById(b.profileId);
                                    return `
                                        <div class="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border app-border text-xs space-y-0.5" style="border-left: 3px solid ${meta.color};">
                                            <div class="flex items-start justify-between gap-1">
                                                <p class="font-bold leading-snug">${meta.icon} ${escapeHtml(b.title)}</p>
                                                <button type="button" class="sw-del-btn text-[10px] muted-text hover:text-rose-500" data-sw-id="${escapeHtml(b.id)}">✕</button>
                                            </div>
                                            ${b.startTime ? `<p class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}</p>` : ""}
                                            ${b.location ? `<p class="text-[10px] muted-text truncate">📍 ${escapeHtml(b.location)}</p>` : ""}
                                            ${person ? `<p class="text-[10px] font-semibold">${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}</p>` : ""}
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        `;
                    }).join("")}
                </div>
            </div>

            <!-- Parent-Teacher & Work Meetings -->
            <div class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between">
                    <h2 class="font-display font-bold text-base">🤝 Parent-Teacher Conferences &amp; School/Work Meetings</h2>
                    <button type="button" id="sw-add-meeting-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">+ Add Meeting</button>
                </div>
                ${meetings.length === 0 ? `
                    <p class="text-xs muted-text">No parent-teacher conferences or advisor meetings recorded yet.</p>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        ${meetings.map((m) => {
                            const person = getProfileById(m.profileId);
                            return `
                                <div class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                    <div>
                                        <p class="font-bold text-sm">🤝 ${escapeHtml(m.title)}</p>
                                        <p class="text-xs muted-text mt-0.5">
                                            ${m.dueDate ? escapeHtml(formatDateShort(m.dueDate)) : escapeHtml(m.dayOfWeek || "")}
                                            ${m.startTime ? ` at ${escapeHtml(formatTime12h(m.startTime))}` : ""}
                                            ${m.location ? ` • ${escapeHtml(m.location)}` : ""}
                                        </p>
                                        ${person ? `<p class="text-[11px] font-semibold mt-1">${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}</p>` : ""}
                                    </div>
                                    <button type="button" class="sw-del-btn icon-btn p-1 text-rose-500 text-xs" data-sw-id="${escapeHtml(m.id)}">🗑️</button>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 3: GRADES, GPA CALCULATOR & READING TRACKER
// ============================================================================

function renderGradesAndReadingTab(gradeItems, readingItems) {
    const { gpa, avgPct } = calculateGPA(gradeItems);

    return `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

            <!-- LEFT: GRADES & GPA TRACKER -->
            <section class="surface-card rounded-3xl p-5 xl:col-span-7 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">🎓 Grades &amp; GPA Tracker</h2>
                        <p class="text-xs muted-text">Automatically calculates weighted 4.0 GPA and average score.</p>
                    </div>
                    <button type="button" id="sw-add-grade-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">+ Add Grade</button>
                </div>

                <!-- GPA Summary KPIs -->
                <div class="grid grid-cols-3 gap-3">
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[11px] font-bold uppercase muted-text">Calculated GPA</p>
                        <p class="font-display text-2xl font-extrabold accent-gradient-text mt-0.5">${gpa !== null ? gpa : "--"}</p>
                    </div>
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[11px] font-bold uppercase muted-text">Average Score</p>
                        <p class="font-display text-2xl font-extrabold mt-0.5">${avgPct !== null ? `${avgPct}%` : "--"}</p>
                    </div>
                    <div class="subtle-card p-3.5 text-center">
                        <p class="text-[11px] font-bold uppercase muted-text">Graded Entries</p>
                        <p class="font-display text-2xl font-extrabold mt-0.5">${gradeItems.length}</p>
                    </div>
                </div>

                ${gradeItems.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">Log report cards, quizzes, or course grades to track GPA over the term.</div>
                ` : `
                    <div class="space-y-2">
                        ${gradeItems.map((g) => {
                            const info = scoreToGradeInfo(g.score);
                            const person = getProfileById(g.profileId);
                            return `
                                <div class="subtle-card px-4 py-3 flex items-center justify-between gap-3">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm truncate">${escapeHtml(g.subject || g.title)} ${g.assignmentName ? `— <span class="font-normal">${escapeHtml(g.assignmentName)}</span>` : ""}</p>
                                        <p class="text-[11px] muted-text">
                                            ${escapeHtml(g.term || "Current Term")} • ${g.credits || 1} cr
                                            ${person ? ` • ${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}` : ""}
                                        </p>
                                    </div>
                                    <div class="flex items-center gap-3 flex-shrink-0">
                                        <div class="text-right">
                                            <span class="font-display font-extrabold text-base">${escapeHtml(info.letter)}</span>
                                            <span class="block text-[11px] muted-text">${g.score}%</span>
                                        </div>
                                        <button type="button" class="sw-del-btn icon-btn p-1 text-rose-500 text-xs" data-sw-id="${escapeHtml(g.id)}">✕</button>
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- RIGHT: READING TRACKER -->
            <aside class="surface-card rounded-3xl p-5 xl:col-span-5 space-y-4">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-lg">📖 Reading Tracker</h2>
                    <button type="button" id="sw-add-book-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Add Book</button>
                </div>

                ${readingItems.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">Track school reading assignments, bedtime storybooks, or personal books.</div>
                ` : `
                    <div class="space-y-3">
                        ${readingItems.map((b) => {
                            const cur = Number(b.currentPages) || 0;
                            const tot = Math.max(1, Number(b.totalPages) || 100);
                            const pct = Math.min(100, Math.round((cur / tot) * 100));
                            const person = getProfileById(b.profileId);
                            return `
                                <div class="subtle-card p-3.5 space-y-2">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0">
                                            <p class="font-bold text-sm truncate">${escapeHtml(b.title)}</p>
                                            <p class="text-[11px] muted-text">${escapeHtml(b.author || "")}${person ? ` • ${escapeHtml(person.avatar || "")} ${escapeHtml(person.name)}` : ""}</p>
                                        </div>
                                        <button type="button" class="sw-del-btn icon-btn p-1 text-rose-500 text-xs" data-sw-id="${escapeHtml(b.id)}">✕</button>
                                    </div>
                                    <div>
                                        <div class="flex justify-between text-[11px] font-semibold mb-1">
                                            <span>${cur} / ${tot} pages</span>
                                            <span>${pct}%</span>
                                        </div>
                                        <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full bg-blue-500" style="width:${pct}%"></div>
                                        </div>
                                    </div>
                                    <div class="flex gap-1.5">
                                        <button type="button" class="sw-book-prog-btn btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-bold" data-sw-id="${escapeHtml(b.id)}" data-delta="10">+10 pgs</button>
                                        <button type="button" class="sw-book-prog-btn btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-bold" data-sw-id="${escapeHtml(b.id)}" data-delta="25">+25 pgs</button>
                                        <button type="button" class="sw-book-prog-btn btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-bold ml-auto" data-sw-id="${escapeHtml(b.id)}" data-finish="1">✓ Finish</button>
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </aside>
        </div>
    `;
}

// ============================================================================
// TAB 4: POMODORO STUDY PLANNER, LEARNING GOALS & SUPPLIES CHECKLIST
// ============================================================================

function renderStudyAndSuppliesTab(learningGoals, supplyItems) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            <!-- 1. POMODORO STUDY PLANNER TIMER -->
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4 text-center">
                <div class="flex items-center justify-between text-left">
                    <div>
                        <h2 class="font-display font-bold text-lg">⏱️ Focus &amp; Study Timer</h2>
                        <p class="text-xs muted-text">Built-in Pomodoro sessions for deep work or homework.</p>
                    </div>
                    <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">🔥 ${completedFocusSessions} done</span>
                </div>

                <div class="subtle-card p-6 space-y-2">
                    <span id="study-mode-pill" class="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full ${studyMode === "focus" ? "bg-blue-500/15 text-blue-600 dark:text-blue-300" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"}">
                        ${studyMode === "focus" ? "🎯 Deep Focus" : "☕ Short Break"}
                    </span>
                    <p id="study-timer-clock" class="font-mono text-5xl font-extrabold tracking-tight py-2">${fmtMMSS(studySecondsLeft)}</p>
                </div>

                <div class="flex justify-center gap-2">
                    <button type="button" data-pomo-preset="25-5" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">25 / 5</button>
                    <button type="button" data-pomo-preset="50-10" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">50 / 10</button>
                    <button type="button" data-pomo-preset="15-3" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">15 / 3 (Kids)</button>
                </div>

                <div class="flex gap-2">
                    <button type="button" id="study-start-pause-btn" class="btn-primary flex-1 py-2.5 rounded-xl text-sm">${studyRunning ? "⏸ Pause" : "▶ Start Session"}</button>
                    <button type="button" id="study-reset-btn" class="btn-secondary px-4 py-2.5 rounded-xl text-sm font-bold">↺ Reset</button>
                </div>
            </section>

            <!-- 2. LEARNING GOALS & SCHOOL SUPPLIES -->
            <div class="lg:col-span-7 space-y-5">

                <!-- Learning Goals -->
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-base">🌟 Learning Goals</h2>
                        <button type="button" id="sw-add-lgoal-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">+ Add Goal</button>
                    </div>
                    ${learningGoals.length === 0 ? `
                        <p class="text-xs muted-text">Set study milestones like "Master multiplication tables", "Learn Spanish B1", or "Finish certification".</p>
                    ` : `
                        <div class="space-y-2.5">
                            ${learningGoals.map((lg) => `
                                <div class="subtle-card p-3 space-y-2">
                                    <div class="flex items-center justify-between gap-2">
                                        <p class="font-bold text-sm">${escapeHtml(lg.title)}</p>
                                        <div class="flex items-center gap-2">
                                            <span class="text-xs font-extrabold">${Number(lg.progress) || 0}%</span>
                                            <button type="button" class="sw-del-btn icon-btn p-1 text-rose-500 text-xs" data-sw-id="${escapeHtml(lg.id)}">✕</button>
                                        </div>
                                    </div>
                                    <input type="range" min="0" max="100" step="5" value="${Number(lg.progress) || 0}" class="sw-lgoal-slider w-full accent-blue-500" data-sw-id="${escapeHtml(lg.id)}">
                                </div>
                            `).join("")}
                        </div>
                    `}
                </section>

                <!-- School Supplies & Gear Checklist -->
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h2 class="font-display font-bold text-base">🎒 School Supplies &amp; Work Gear Checklist</h2>
                    <form id="sw-supply-form" class="flex gap-2">
                        <input name="title" required class="app-input flex-1 px-3.5 py-2 rounded-xl text-xs" placeholder="Add supply item (e.g., Scientific Calculator, Notebooks, Lab Coat)...">
                        <button type="submit" class="btn-primary px-4 rounded-xl text-xs">Add</button>
                    </form>
                    ${supplyItems.length === 0 ? `
                        <p class="text-xs muted-text">Keep track of backpacks, uniforms, stationery, and desk gear.</p>
                    ` : `
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            ${supplyItems.map((sup) => `
                                <div class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs ${sup.completed ? "opacity-55" : ""}">
                                    <label class="flex items-center gap-2 cursor-pointer min-w-0">
                                        <input type="checkbox" class="app-checkbox sw-toggle-cb" data-sw-id="${escapeHtml(sup.id)}" ${sup.completed ? "checked" : ""}>
                                        <span class="font-semibold truncate ${sup.completed ? "line-through" : ""}">${escapeHtml(sup.title)}</span>
                                    </label>
                                    <button type="button" class="sw-del-btn icon-btn p-1 text-rose-500" data-sw-id="${escapeHtml(sup.id)}">✕</button>
                                </div>
                            `).join("")}
                        </div>
                    `}
                </section>
            </div>
        </div>
    `;
}

// ============================================================================
// MODALS (ASSIGNMENTS, SCHEDULE/MEETING, GRADE, BOOK, LEARNING GOAL)
// ============================================================================

function openAssignmentModal(existing = null) {
    const isEdit = Boolean(existing);
    const a = existing || {
        kind: "homework",
        title: "",
        subject: "",
        dueDate: getTodayISO(),
        profileId: state.activeProfileId || "all",
        notes: ""
    };

    openModal(isEdit ? "✏️ Edit Assignment / Deadline" : "📚 Add Homework, Exam or Deadline", `
        <form id="sw-assign-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Type</label>
                    <select name="kind" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        ${Object.entries(KIND_META).map(([k, m]) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${m.icon} ${m.label}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Student / Person</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        ${renderProfileSelectOptions(a.profileId || "all", true)}
                    </select>
                </div>
            </div>
            <input name="title" required value="${escapeHtml(a.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Title (e.g., Chapter 5 Algebra Quiz, Client Proposal)">
            <div class="grid grid-cols-2 gap-3">
                <input name="subject" value="${escapeHtml(a.subject || "")}" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Subject / Project / Dept">
                <input type="date" name="dueDate" value="${escapeHtml(a.dueDate || "")}" required class="app-input px-3 py-2 rounded-xl text-xs">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Chapters to review, rubric, or links...">${escapeHtml(a.notes || "")}</textarea>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">${isEdit ? "Save Changes" : "Add Item"}</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sw-assign-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    kind: fd.get("kind"),
                    title: fd.get("title").trim(),
                    subject: (fd.get("subject") || "").trim(),
                    dueDate: fd.get("dueDate"),
                    profileId: fd.get("profileId") || "all",
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", a.id), payload);
                    showToast("Updated successfully!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...payload,
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    await evaluateCustomRules("homework_added", { title: payload.title, profileId: payload.profileId }, showToast);
                    showToast("Added to School & Work!", "success");
                }
                closeModal();
            });
        }
    });
}

function openScheduleBlockModal(defaultType = "class") {
    openModal("🗓️ Add Class, Work Shift or Activity", `
        <form id="sw-sched-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-3">
                <select name="scheduleType" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${Object.entries(SCHEDULE_TYPE_META).map(([k, m]) => `<option value="${k}" ${defaultType === k ? "selected" : ""}>${m.icon} ${m.label}</option>`).join("")}
                </select>
                <select name="profileId" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
            </div>
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Biology 101, Piano Lesson, Office Hours, Parent-Teacher Conf">
            <div class="grid grid-cols-3 gap-2">
                <select name="dayOfWeek" class="app-input px-2 py-2 rounded-xl text-xs font-semibold">
                    ${WEEKDAYS.map((d) => `<option value="${d}">${d}</option>`).join("")}
                </select>
                <input type="time" name="startTime" class="app-input px-2 py-2 rounded-xl text-xs" title="Start Time">
                <input type="time" name="endTime" class="app-input px-2 py-2 rounded-xl text-xs" title="End Time">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="location" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Room / Building / Link">
                <input type="date" name="dueDate" class="app-input px-3 py-2 rounded-xl text-xs" title="Specific date (optional for meetings)">
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save to Schedule</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sw-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "schedule",
                    scheduleType: fd.get("scheduleType"),
                    profileId: fd.get("profileId") || "all",
                    title: fd.get("title").trim(),
                    dayOfWeek: fd.get("dayOfWeek"),
                    startTime: fd.get("startTime") || "",
                    endTime: fd.get("endTime") || "",
                    location: (fd.get("location") || "").trim(),
                    dueDate: fd.get("dueDate") || "",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Added to schedule!", "success");
            });
        }
    });
}

function openAddGradeModal() {
    openModal("🎓 Log Course Grade / Score", `
        <form id="sw-grade-form" class="space-y-3">
            <input name="subject" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Course / Subject (e.g., Mathematics, History)">
            <input name="assignmentName" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Exam / Report Card / Assignment (optional)">
            <div class="grid grid-cols-3 gap-2">
                <div>
                    <label class="block text-[11px] muted-text mb-1">Score (%)</label>
                    <input type="number" name="score" min="0" max="110" step="0.1" required class="app-input w-full px-2.5 py-2 rounded-xl text-xs" placeholder="92">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Credits</label>
                    <input type="number" name="credits" min="0.5" max="6" step="0.5" value="1" class="app-input w-full px-2.5 py-2 rounded-xl text-xs">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Term</label>
                    <input name="term" value="Fall 2026" class="app-input w-full px-2.5 py-2 rounded-xl text-xs">
                </div>
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
            </select>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Grade</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sw-grade-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "grade",
                    title: fd.get("subject").trim(),
                    subject: fd.get("subject").trim(),
                    assignmentName: (fd.get("assignmentName") || "").trim(),
                    score: Number(fd.get("score")) || 0,
                    credits: Number(fd.get("credits")) || 1,
                    term: (fd.get("term") || "Current Term").trim(),
                    profileId: fd.get("profileId") || "all",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Grade recorded & GPA updated!", "success");
            });
        }
    });
}

function openAddBookModal() {
    openModal("📖 Add Book to Reading Tracker", `
        <form id="sw-book-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Book Title">
            <input name="author" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Author (optional)">
            <div class="grid grid-cols-2 gap-2">
                <input type="number" name="currentPages" min="0" value="0" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Current Page">
                <input type="number" name="totalPages" min="1" value="200" required class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Total Pages">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
            </select>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add Book</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sw-book-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "reading",
                    title: fd.get("title").trim(),
                    author: (fd.get("author") || "").trim(),
                    currentPages: Number(fd.get("currentPages")) || 0,
                    totalPages: Math.max(1, Number(fd.get("totalPages")) || 100),
                    profileId: fd.get("profileId") || "all",
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Book added to reading tracker!", "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindSchoolWorkEvents(container, navigate) {
    container.querySelector("#sw-add-assignment-btn")?.addEventListener("click", () => openAssignmentModal(null));
    container.querySelector("#sw-add-schedule-btn")?.addEventListener("click", () => openScheduleBlockModal("class"));
    container.querySelector("#sw-sched-tab-add-btn")?.addEventListener("click", () => openScheduleBlockModal("class"));
    container.querySelector("#sw-add-meeting-btn")?.addEventListener("click", () => openScheduleBlockModal("meeting"));
    container.querySelector("#sw-add-grade-btn")?.addEventListener("click", openAddGradeModal);
    container.querySelector("#sw-add-book-btn")?.addEventListener("click", openAddBookModal);

    // Quick profile monitor buttons
    container.querySelectorAll("[data-sw-profile]").forEach((btn) => {
        btn.addEventListener("click", () => setActiveProfile(btn.dataset.swProfile));
    });

    // Subtabs
    container.querySelectorAll("[data-sw-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeSWTab = btn.dataset.swTab;
            renderSchoolWork(container, navigate);
        });
    });

    // Assignment filters
    container.querySelectorAll("[data-kind-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            assignmentKindFilter = btn.dataset.kindFilter;
            renderSchoolWork(container, navigate);
        });
    });
    container.querySelector("#sw-show-completed")?.addEventListener("change", (e) => {
        showCompletedSW = e.target.checked;
        renderSchoolWork(container, navigate);
    });

    // Toggle complete (assignments & supplies)
    container.querySelectorAll(".sw-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const id = cb.dataset.swId;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", id), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    // Edit assignment
    container.querySelectorAll(".sw-edit-assign-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.swId);
            if (item) openAssignmentModal(item);
        });
    });

    // Delete any schoolWork item
    container.querySelectorAll(".sw-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.swId));
            showToast("Item removed.", "info");
        });
    });

    // Reading page updates
    container.querySelectorAll(".sw-book-prog-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const book = state.schoolWork.find((x) => x.id === btn.dataset.swId);
            if (!book) return;
            const tot = Math.max(1, Number(book.totalPages) || 100);
            const nextPages = btn.dataset.finish
                ? tot
                : Math.min(tot, (Number(book.currentPages) || 0) + (Number(btn.dataset.delta) || 10));
            await updateDoc(householdDocRef(state.householdId, "schoolWork", book.id), {
                currentPages: nextPages,
                completed: nextPages >= tot
            });
            if (nextPages >= tot) showToast(`Finished reading "${book.title}"! 🎉`, "success");
        });
    });

    // Learning Goal Modal + Slider
    container.querySelector("#sw-add-lgoal-btn")?.addEventListener("click", () => {
        openModal("🌟 New Learning Goal", `
            <form id="sw-lgoal-form" class="space-y-3">
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Complete Python Basics Course">
                <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
                <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Goal</button>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#sw-lgoal-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        kind: "learning_goal",
                        title: fd.get("title").trim(),
                        profileId: fd.get("profileId") || "all",
                        progress: 0,
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    closeModal();
                    showToast("Learning goal added!", "success");
                });
            }
        });
    });

    container.querySelectorAll(".sw-lgoal-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", sl.dataset.swId), {
                progress: val,
                completed: val >= 100
            });
        });
    });

    // Supplies inline add
    container.querySelector("#sw-supply-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = new FormData(e.target).get("title").trim();
        if (!title) return;
        await addDoc(householdCol(state.householdId, "schoolWork"), {
            kind: "supply",
            title,
            profileId: state.activeProfileId || "all",
            completed: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        e.target.reset();
    });

    // Pomodoro Timer Controls
    const syncTimerDOM = () => {
        const clk = container.querySelector("#study-timer-clock");
        const pill = container.querySelector("#study-mode-pill");
        const btn = container.querySelector("#study-start-pause-btn");
        if (clk) clk.textContent = fmtMMSS(studySecondsLeft);
        if (pill) pill.textContent = studyMode === "focus" ? "🎯 Deep Focus" : "☕ Short Break";
        if (btn) btn.textContent = studyRunning ? "⏸ Pause" : "▶ Start Session";
    };

    container.querySelectorAll("[data-pomo-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
            cleanupSchoolWorkTimers();
            const [f, b] = btn.dataset.pomoPreset.split("-").map(Number);
            studyFocusMins = f;
            studyBreakMins = b;
            studyMode = "focus";
            studySecondsLeft = f * 60;
            syncTimerDOM();
        });
    });

    container.querySelector("#study-start-pause-btn")?.addEventListener("click", () => {
        if (studyRunning) {
            cleanupSchoolWorkTimers();
            syncTimerDOM();
        } else {
            studyRunning = true;
            syncTimerDOM();
            studyTimerInterval = setInterval(() => {
                studySecondsLeft--;
                if (studySecondsLeft <= 0) {
                    cleanupSchoolWorkTimers();
                    if (studyMode === "focus") {
                        completedFocusSessions++;
                        studyMode = "break";
                        studySecondsLeft = studyBreakMins * 60;
                        showToast(`Focus session complete! Time for a ${studyBreakMins}-minute break. 🎉`, "success");
                    } else {
                        studyMode = "focus";
                        studySecondsLeft = studyFocusMins * 60;
                        showToast("Break finished! Ready for the next study block.", "info");
                    }
                    renderSchoolWork(container, navigate);
                    return;
                }
                syncTimerDOM();
            }, 1000);
        }
    });

    container.querySelector("#study-reset-btn")?.addEventListener("click", () => {
        cleanupSchoolWorkTimers();
        studyMode = "focus";
        studySecondsLeft = studyFocusMins * 60;
        syncTimerDOM();
    });
}