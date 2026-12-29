// ============================================================================
// NestKnot — School & Academic Analytics Studio (Standalone)
// Exports: renderSchool(container, navigate, options), cleanupSchoolTimers()
// 3D Animated School Overview Dashboard • Reactive Kawaii Study Buddy
// Chart.js Subject Performance & 7-Day Workload Forecast • Summary PDF
// Assignments • Semester Multi-Day Classes • Grades/GPA • Study Timer & Gear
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
    filterByActiveProfile,
    setActiveProfile,
    getProfileById,
    canEditProfile,
    consumePendingDeepLink,
    highlightTargetElement,
    renderLocationLinkHtml,
    getTodayISO,
    formatDateShort,
    formatTime12h,
    getDaysFromToday,
    escapeHtml
} from "../state.js";

import {
    evaluateCustomRules,
    syncLowStockToGrocery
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
    SCHOOL_TRACKER_IDS,
    SCHOOL_LEVEL_OPTIONS,
    SCHOOL_GRADE_SUGGESTIONS,
    resolveSchoolLevel,
    resolveSchoolTrackers
} from "../life-stage.js";

// --- Local Module UI State ---
let activeSchoolTab = "overview"; // 'overview' | 'assignments' | 'schedule' | 'grades' | 'study'
let assignmentKindFilter = "all"; // 'all' | 'homework' | 'exam' | 'project' | 'skill'
let showCompletedSchool = true;
let showAllSchoolTabs = false;
let levelPreviewOverride = "";
let gradeTermFilter = "all";

// --- Overview Chart Instances ---
let schoolSubjectChart = null;
let schoolWorkloadChart = null;

// --- Final Grade Calculator State (College & Secondary) ---
let finalCalcCurrent = "88";
let finalCalcWeight = "30";
let finalCalcTarget = "90";

// --- Study Focus Timer State (Pomodoro) ---
let studyTimerInterval = null;
let studyMode = "focus"; // 'focus' | 'break'
let studyFocusMins = 25;
let studyBreakMins = 5;
let studySecondsLeft = 25 * 60;
let studyRunning = false;
let completedFocusSessions = 0;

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

const KIND_META = {
    homework: { label: "Homework / Task", kwIcon: "school",   badge: "bg-blue-500/15 text-blue-600 dark:text-blue-300" },
    exam:     { label: "Exam / Quiz",     kwIcon: "notes",    badge: "bg-rose-500/15 text-rose-600 dark:text-rose-300" },
    project:  { label: "Project / Paper", kwIcon: "goals",    badge: "bg-purple-500/15 text-purple-600 dark:text-purple-300" },
    skill:    { label: "Task / Practice", kwIcon: "sparkles", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300" }
};

const SCHOOL_SCHEDULE_META = {
    class:           { label: "Class / Lecture",         kwIcon: "school", color: "#3b82f6" },
    extracurricular: { label: "Club / Sport / Lesson",   kwIcon: "goals",  color: "#f59e0b" },
    meeting:         { label: "Conference / Office Hrs", kwIcon: "family", color: "#ec4899" }
};

const COURSE_LEVELS = [
    { id: "regular", label: "Standard (4.0)",      boost: 0.0 },
    { id: "honors",  label: "Honors (+0.5)",       boost: 0.5 },
    { id: "ap_ib",   label: "AP / IB / DE (+1.0)", boost: 1.0 }
];

const ELEMENTARY_RUBRICS = [
    { id: "exceeding", label: "Exceeding",  icon: "🌟", score: 95, cls: "bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-400/45" },
    { id: "meeting",   label: "Meeting",    icon: "😊", score: 85, cls: "bg-sky-500/18 text-sky-700 dark:text-sky-300 border-sky-400/45" },
    { id: "growing",   label: "Growing",    icon: "🌱", score: 75, cls: "bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-400/45" },
    { id: "practice",  label: "Practicing", icon: "💪", score: 65, cls: "bg-pink-500/18 text-pink-600 dark:text-pink-300 border-pink-400/45" }
];

const PRESCHOOL_SKILLS_TEMPLATE = [
    { title: "ABCs & Letter Sounds", icon: "🔤" },
    { title: "Counting 1–20",         icon: "🔢" },
    { title: "Colors & Shapes",       icon: "🎨" },
    { title: "Fine Motor & Drawing",  icon: "✂️" },
    { title: "Sharing & Kindness",    icon: "💛" },
    { title: "Listening & Focus",     icon: "🌟" }
];

const SUBJECT_BAR_PALETTE = [
    "#38bdf8", "#818cf8", "#ec4899", "#34d399", "#fbbf24", "#a855f7", "#fb7185", "#14b8a6"
];

// ============================================================================
// CLEANUP & GENERAL HELPERS
// ============================================================================

function destroyOverviewCharts() {
    if (schoolSubjectChart) {
        try { schoolSubjectChart.destroy(); } catch (_) { /* ignore */ }
        schoolSubjectChart = null;
    }
    if (schoolWorkloadChart) {
        try { schoolWorkloadChart.destroy(); } catch (_) { /* ignore */ }
        schoolWorkloadChart = null;
    }
}

export function cleanupSchoolTimers() {
    if (studyTimerInterval) {
        clearInterval(studyTimerInterval);
        studyTimerInterval = null;
        studyRunning = false;
    }
    destroyOverviewCharts();
}

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function isSchoolScheduleBlock(item) {
    if (item?.kind !== "schedule") return false;
    if (item.scheduleType === "class" || item.scheduleType === "extracurricular") return true;
    if (item.scheduleType === "meeting") {
        if (item.meetingScope === "school") return true;
        if (item.meetingScope === "work") return false;
        const hay = `${item.title || ""} ${item.notes || ""} ${item.location || ""}`.toLowerCase();
        return /parent[\s-]?teacher|iep|school|professor|advisor|office hour|campus|class|tutor/.test(hay);
    }
    return false;
}

function isSchoolRecord(item) {
    if (!item) return false;
    if (["homework", "exam", "project", "skill", "grade", "supply", "learning_goal", "course"].includes(item.kind)) {
        return true;
    }
    return isSchoolScheduleBlock(item);
}

function getScheduleDaysList(item) {
    if (Array.isArray(item?.daysOfWeek) && item.daysOfWeek.length > 0) {
        return item.daysOfWeek.filter((d) => WEEKDAYS.includes(d));
    }
    return item?.dayOfWeek && WEEKDAYS.includes(item.dayOfWeek) ? [item.dayOfWeek] : [];
}

function computeSemesterProgress(startDate, endDate) {
    if (!startDate || !endDate) return null;
    const s = new Date(`${startDate}T00:00:00`).getTime();
    const e = new Date(`${endDate}T23:59:59`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null;
    const now = Date.now();
    const pct = Math.min(100, Math.max(0, Math.round(((now - s) / (e - s)) * 100)));
    const totalWeeks = Math.max(1, Math.round((e - s) / (7 * 86400000)));
    const curWeek = now < s ? 0 : Math.min(totalWeeks, Math.max(1, Math.ceil((now - s) / (7 * 86400000))));
    const status = now < s ? "Upcoming" : now > e ? "Completed" : `Wk ${curWeek}/${totalWeeks}`;
    return { pct, status, curWeek, totalWeeks };
}

function getTodayActiveClasses(scheduleItems, todayISO) {
    const todayWeekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${todayISO}T00:00:00`).getDay()];
    return scheduleItems
        .filter((b) => {
            if (b.dueDate && String(b.dueDate).length >= 10) {
                return String(b.dueDate).slice(0, 10) === todayISO;
            }
            const days = getScheduleDaysList(b);
            if (!days.includes(todayWeekday)) return false;
            if (b.startDate && todayISO < String(b.startDate).slice(0, 10)) return false;
            if (b.endDate && todayISO > String(b.endDate).slice(0, 10)) return false;
            return true;
        })
        .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
}

function scoreToGradeInfo(scoreNum, courseLevel = "regular") {
    const s = Number(scoreNum);
    if (Number.isNaN(s)) return { letter: "-", points: 0, weightedPoints: 0 };
    let letter = "F";
    let points = 0.0;
    if (s >= 93)      { letter = "A";  points = 4.0; }
    else if (s >= 90) { letter = "A-"; points = 3.7; }
    else if (s >= 87) { letter = "B+"; points = 3.3; }
    else if (s >= 83) { letter = "B";  points = 3.0; }
    else if (s >= 80) { letter = "B-"; points = 2.7; }
    else if (s >= 77) { letter = "C+"; points = 2.3; }
    else if (s >= 73) { letter = "C";  points = 2.0; }
    else if (s >= 70) { letter = "C-"; points = 1.7; }
    else if (s >= 67) { letter = "D+"; points = 1.3; }
    else if (s >= 63) { letter = "D";  points = 1.0; }

    const boost = COURSE_LEVELS.find((l) => l.id === courseLevel)?.boost || 0;
    const weightedPoints = points > 0 ? Math.min(5.0, points + boost) : 0.0;
    return { letter, points, weightedPoints };
}

function getRubricForScore(scoreNum) {
    const s = Number(scoreNum) || 0;
    if (s >= 90) return ELEMENTARY_RUBRICS[0];
    if (s >= 80) return ELEMENTARY_RUBRICS[1];
    if (s >= 70) return ELEMENTARY_RUBRICS[2];
    return ELEMENTARY_RUBRICS[3];
}

function calculateGPA(gradeItems) {
    if (!gradeItems || gradeItems.length === 0) return { gpa: null, weightedGpa: null, avgPct: null, totalCredits: 0 };
    let totalPts = 0;
    let totalWeightedPts = 0;
    let totalCredits = 0;
    let pctSum = 0;

    gradeItems.forEach((g) => {
        const credits = Math.max(0.5, Number(g.credits) || 1);
        const info = scoreToGradeInfo(g.score, g.courseLevel || "regular");
        totalPts += info.points * credits;
        totalWeightedPts += info.weightedPoints * credits;
        totalCredits += credits;
        pctSum += Number(g.score) || 0;
    });

    return {
        gpa: totalCredits > 0 ? (totalPts / totalCredits).toFixed(2) : null,
        weightedGpa: totalCredits > 0 ? (totalWeightedPts / totalCredits).toFixed(2) : null,
        avgPct: Math.round(pctSum / gradeItems.length),
        totalCredits: Math.round(totalCredits * 10) / 10
    };
}

function calculateFinalNeeded(currentPct, weightPct, desiredPct) {
    const c = parseFloat(currentPct);
    const w = parseFloat(weightPct);
    const d = parseFloat(desiredPct);
    if (Number.isNaN(c) || Number.isNaN(w) || Number.isNaN(d) || w <= 0 || w > 100) {
        return { valid: false, message: "Enter a final exam weight between 1% and 100%." };
    }
    const wf = w / 100;
    const needed = Math.round(((d - c * (1 - wf)) / wf) * 10) / 10;
    let note = "Focus on high-weight topics & past papers.";
    if (needed <= 0) note = "Target already locked in! 🎉";
    else if (needed <= 75) note = "Solid cushion — steady review keeps you there. ✨";
    else if (needed <= 100) note = "Challenging target — prioritize practice exams. 🔥";
    else note = "Above 100% — check extra credit or syllabus weights.";
    return { valid: true, needed, note };
}

function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function safeHref(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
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

// ============================================================================
// 3D KAWAII GRAPHICS & REACTIVE STUDY BUDDY
// ============================================================================

function renderKawaiiStudyBuddy(levelId = "elementary", { running = false, mood = "happy" } = {}) {
    const accentByLevel = {
        preschool:  { a: "#fde047", b: "#fb7185", hat: "star" },
        elementary: { a: "#38bdf8", b: "#a855f7", hat: "ribbon" },
        secondary:  { a: "#818cf8", b: "#ec4899", hat: "headphones" },
        college:    { a: "#6366f1", b: "#14b8a6", hat: "grad" }
    };
    const theme = accentByLevel[levelId] || accentByLevel.elementary;

    const hatSvg = theme.hat === "grad"
        ? `
            <polygon points="32,7 55,15 32,23 9,15" fill="#1e293b" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M21 18 L21 24 Q32 28 43 24 L43 18" fill="#334155"/>
            <line x1="51" y1="16" x2="53" y2="27" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
            <circle cx="53" cy="28" r="2.2" fill="#fde047"/>
        `
        : theme.hat === "headphones"
            ? `
                <path d="M12 34 C12 13 52 13 52 34" fill="none" stroke="#ec4899" stroke-width="4" stroke-linecap="round"/>
                <rect x="7" y="29" width="7" height="13" rx="3.5" fill="#f472b6" stroke="#ffffff" stroke-width="1.4"/>
                <rect x="50" y="29" width="7" height="13" rx="3.5" fill="#f472b6" stroke="#ffffff" stroke-width="1.4"/>
            `
            : theme.hat === "star"
                ? `<path d="M32 6 L35 13 L42 14 L36.5 19 L38 26 L32 22.5 L26 26 L27.5 19 L22 14 L29 13 Z" fill="#fde047" stroke="#ffffff" stroke-width="1.3"/>`
                : `<path d="M22 16 Q32 8 42 16 Q36 22 32 18 Q28 22 22 16 Z" fill="#fde047" stroke="#ffffff" stroke-width="1.4"/><circle cx="32" cy="15.5" r="2.5" fill="#fb7185"/>`;

    const eyesSvg = (running || mood === "cheer")
        ? `
            <path d="M22 36 Q25 32 28 36" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M36 36 Q39 32 42 36" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
        `
        : `
            <circle cx="25" cy="36" r="3.1" fill="#1e1b4b"/>
            <circle cx="39" cy="36" r="3.1" fill="#1e1b4b"/>
            <circle cx="26.1" cy="34.7" r="1.2" fill="#ffffff"/>
            <circle cx="40.1" cy="34.7" r="1.2" fill="#ffffff"/>
        `;

    return `
        <svg viewBox="0 0 64 64" class="w-14 h-14 sm:w-16 sm:h-16 overflow-visible flex-shrink-0 ${running ? "sch-buddy-bounce" : "sch-buddy-float"}" aria-hidden="true">
            <defs>
                <linearGradient id="schBuddyGrad_${escapeHtml(levelId)}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${theme.a}"/>
                    <stop offset="100%" stop-color="${theme.b}"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="59" rx="17" ry="3.8" fill="rgba(15,23,42,0.18)"/>
            <rect x="13" y="18" width="38" height="36" rx="17" fill="url(#schBuddyGrad_${escapeHtml(levelId)})" stroke="#ffffff" stroke-width="2.4"/>
            <ellipse cx="24" cy="26" rx="7" ry="2.8" fill="rgba(255,255,255,0.48)" transform="rotate(-18 24 26)"/>
            ${hatSvg}
            ${eyesSvg}
            <ellipse cx="20" cy="41.5" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.65"/>
            <ellipse cx="44" cy="41.5" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.65"/>
            <path d="${mood === "focus" ? "M29 42.5 Q32 44 35 42.5" : "M28 41.5 Q32 46 36 41.5"}" fill="none" stroke="#1e1b4b" stroke-width="2.2" stroke-linecap="round"/>
            <path class="sch-sparkle-pop" d="M56 14 L57.5 10 L59 14 L63 15.5 L59 17 L57.5 21 L56 17 L52 15.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

function render3DTrophySVG(pct = 0) {
    const fillH = Math.round((Math.min(100, Math.max(8, pct)) / 100) * 26);
    const fillY = 42 - fillH;
    return `
        <svg viewBox="0 0 64 64" class="w-14 h-14 overflow-visible sch-3d-float flex-shrink-0" aria-hidden="true">
            <defs>
                <linearGradient id="sch3dTrophyCup" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fef08a"/>
                    <stop offset="52%" stop-color="#f59e0b"/>
                    <stop offset="100%" stop-color="#ea580c"/>
                </linearGradient>
                <linearGradient id="sch3dTrophyFill" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="#34d399"/>
                    <stop offset="100%" stop-color="#059669"/>
                </linearGradient>
                <clipPath id="schTrophyClip"><path d="M18 14 H46 V26 C46 35 40 42 32 42 C24 42 18 35 18 26 Z"/></clipPath>
            </defs>
            <ellipse cx="32" cy="58" rx="16" ry="3.6" fill="rgba(15,23,42,0.18)"/>
            <path d="M18 18 C10 18 9 30 18 31 M46 18 C54 18 55 30 46 31" fill="none" stroke="#fbbf24" stroke-width="3.6" stroke-linecap="round"/>
            <path d="M18 14 H46 V26 C46 35 40 42 32 42 C24 42 18 35 18 26 Z" fill="rgba(255,255,255,0.28)" stroke="#ffffff" stroke-width="2.2"/>
            <rect x="16" y="${fillY}" width="32" height="${fillH + 4}" fill="url(#sch3dTrophyFill)" clip-path="url(#schTrophyClip)" opacity="0.88"/>
            <path d="M18 14 H46 V26 C46 35 40 42 32 42 C24 42 18 35 18 26 Z" fill="url(#sch3dTrophyCup)" opacity="0.52" stroke="#ffffff" stroke-width="2"/>
            <ellipse cx="25" cy="21" rx="3" ry="6" fill="rgba(255,255,255,0.52)" transform="rotate(-14 25 21)"/>
            <rect x="28" y="42" width="8" height="7" rx="2" fill="#f59e0b"/>
            <rect x="21" y="49" width="22" height="6" rx="3" fill="#d97706" stroke="#fef3c7" stroke-width="1.3"/>
            <path class="sch-sparkle-pop" d="M51 8 L52.5 4 L54 8 L58 9.5 L54 11 L52.5 15 L51 11 L47 9.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

function render3DGemOrStarJarSVG(isYoung = false) {
    if (isYoung) {
        return `
            <svg viewBox="0 0 64 64" class="w-14 h-14 overflow-visible sch-3d-float flex-shrink-0" style="animation-delay:-0.8s;" aria-hidden="true">
                <defs>
                    <linearGradient id="schStarJarGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="rgba(254,249,195,0.92)"/>
                        <stop offset="100%" stop-color="rgba(251,191,36,0.42)"/>
                    </linearGradient>
                </defs>
                <ellipse cx="32" cy="58" rx="16" ry="3.5" fill="rgba(15,23,42,0.16)"/>
                <rect x="21" y="10" width="22" height="7" rx="3.5" fill="#fb7185" stroke="#ffffff" stroke-width="1.8"/>
                <rect x="15" y="17" width="34" height="37" rx="12" fill="url(#schStarJarGlass)" stroke="#ffffff" stroke-width="2.2"/>
                <text x="24" y="34" font-size="13">⭐</text>
                <text x="34" y="44" font-size="12">✨</text>
                <text x="22" y="48" font-size="11">🌟</text>
                <ellipse cx="22" cy="27" rx="2.8" ry="7" fill="rgba(255,255,255,0.55)" transform="rotate(-12 22 27)"/>
            </svg>
        `;
    }
    return `
        <svg viewBox="0 0 64 64" class="w-14 h-14 overflow-visible sch-3d-float flex-shrink-0" style="animation-delay:-0.8s;" aria-hidden="true">
            <defs>
                <linearGradient id="sch3dGemA" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#c4b5fd"/>
                    <stop offset="50%" stop-color="#6366f1"/>
                    <stop offset="100%" stop-color="#ec4899"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="58" rx="15" ry="3.5" fill="rgba(15,23,42,0.18)"/>
            <polygon points="32,8 52,24 32,52 12,24" fill="url(#sch3dGemA)" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
            <polygon points="32,8 52,24 32,27" fill="rgba(255,255,255,0.34)"/>
            <polygon points="32,8 12,24 32,27" fill="rgba(255,255,255,0.52)"/>
            <polygon points="12,24 32,27 32,52" fill="rgba(15,23,42,0.16)"/>
            <path class="sch-sparkle-pop" d="M51 11 L52.5 7 L54 11 L58 12.5 L54 14 L52.5 18 L51 14 L47 12.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

function render3DHourglassSVG(urgent = false) {
    return `
        <svg viewBox="0 0 64 64" class="w-14 h-14 overflow-visible sch-3d-float flex-shrink-0" style="animation-delay:-1.5s;" aria-hidden="true">
            <defs>
                <linearGradient id="schSandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${urgent ? "#fb7185" : "#38bdf8"}"/>
                    <stop offset="100%" stop-color="${urgent ? "#e11d48" : "#6366f1"}"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="58" rx="15" ry="3.4" fill="rgba(15,23,42,0.16)"/>
            <rect x="16" y="10" width="32" height="5" rx="2.5" fill="#94a3b8" stroke="#ffffff" stroke-width="1.5"/>
            <rect x="16" y="49" width="32" height="5" rx="2.5" fill="#94a3b8" stroke="#ffffff" stroke-width="1.5"/>
            <path d="M20 15 H44 C44 26 35 30 35 32 C35 34 44 38 44 49 H20 C20 38 29 34 29 32 C29 30 20 26 20 15 Z" fill="rgba(255,255,255,0.45)" stroke="#ffffff" stroke-width="2"/>
            <polygon points="24,19 40,19 32,29" fill="url(#schSandGrad)" opacity="0.88"/>
            <polygon points="32,37 42,48 22,48" fill="url(#schSandGrad)"/>
            <circle cx="32" cy="34" r="1.5" fill="${urgent ? "#fb7185" : "#38bdf8"}"/>
        </svg>
    `;
}

function render3DSemesterCapsuleSVG(pct = 0) {
    const clamped = Math.min(100, Math.max(8, pct));
    const fillW = Math.round((clamped / 100) * 34);
    return `
        <svg viewBox="0 0 64 64" class="w-14 h-14 overflow-visible sch-3d-float flex-shrink-0" style="animation-delay:-2.1s;" aria-hidden="true">
            <defs>
                <linearGradient id="schCapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#14b8a6"/>
                    <stop offset="100%" stop-color="#38bdf8"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="56" rx="18" ry="3.4" fill="rgba(15,23,42,0.16)"/>
            <rect x="10" y="18" width="44" height="28" rx="14" fill="rgba(255,255,255,0.38)" stroke="#ffffff" stroke-width="2.2"/>
            <rect x="15" y="24" width="${fillW}" height="16" rx="8" fill="url(#schCapGrad)"/>
            <ellipse cx="26" cy="23" rx="10" ry="2.6" fill="rgba(255,255,255,0.58)"/>
            <path class="sch-sparkle-pop" d="M51 11 L52.5 7 L54 11 L58 12.5 L54 14 L52.5 18 L51 14 L47 12.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

// ============================================================================
// SCHOOL ANALYTICS ENGINE + SUMMARY PDF EXPORT
// ============================================================================

function computeSchoolAnalytics(assignmentItems, gradeItems, courseItems, scheduleItems, todayISO) {
    const totalAssignments = assignmentItems.length;
    const completedAssignments = assignmentItems.filter((a) => a.completed).length;
    const openAssignments = assignmentItems
        .filter((a) => !a.completed)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
    const overdueCount = openAssignments.filter((a) => a.dueDate && (getDaysFromToday(a.dueDate) ?? 99) < 0).length;
    const completionPct = totalAssignments > 0 ? Math.round((completedAssignments / totalAssignments) * 100) : 100;

    const gpaInfo = calculateGPA(gradeItems);
    const totalStars = (completedAssignments * 2) + gradeItems.reduce((s, g) => s + (Number(g.stars) || 0), 0);

    const nextExam = openAssignments.find((a) =>
        a.dueDate && (a.kind === "exam" || a.kind === "project") && (getDaysFromToday(a.dueDate) ?? -1) >= 0
    ) || null;
    const nextExamDays = nextExam?.dueDate ? getDaysFromToday(nextExam.dueDate) : null;

    // Today's active semester classes
    const todayClasses = getTodayActiveClasses(scheduleItems, todayISO);

    // Average active semester progress across courses + semester-bounded classes
    const semesterEntries = [...courseItems, ...scheduleItems]
        .map((c) => computeSemesterProgress(c.startDate, c.endDate))
        .filter(Boolean);
    const semesterAvgPct = semesterEntries.length > 0
        ? Math.round(semesterEntries.reduce((s, x) => s + x.pct, 0) / semesterEntries.length)
        : 0;
    const primarySem = semesterEntries[0] || null;

    // Subject Performance Breakdown (Grades if available; otherwise Assignment completion %)
    const usesGradesForSubjects = gradeItems.length > 0;
    const subjectMap = new Map();
    if (usesGradesForSubjects) {
        gradeItems.forEach((g) => {
            const sub = String(g.subject || g.title || "General").trim();
            if (!subjectMap.has(sub)) subjectMap.set(sub, { sum: 0, count: 0 });
            const entry = subjectMap.get(sub);
            entry.sum += Number(g.score) || 0;
            entry.count += 1;
        });
    } else {
        assignmentItems.forEach((a) => {
            const sub = String(a.subject || "General").trim();
            if (!subjectMap.has(sub)) subjectMap.set(sub, { done: 0, total: 0 });
            const entry = subjectMap.get(sub);
            entry.total += 1;
            if (a.completed) entry.done += 1;
        });
    }

    const subjectMetrics = Array.from(subjectMap.entries())
        .map(([subject, data]) => ({
            subject,
            value: usesGradesForSubjects
                ? Math.round(data.sum / Math.max(1, data.count))
                : Math.round((data.done / Math.max(1, data.total)) * 100),
            count: usesGradesForSubjects ? data.count : data.total
        }))
        .sort((a, b) => b.value - a.value);

    const strongestSubject = subjectMetrics[0] || null;
    const focusSubject = subjectMetrics.length > 1 ? subjectMetrics[subjectMetrics.length - 1] : null;

    // 7-Day Workload Forecast (Today through +6 days)
    const todayDt = new Date(`${todayISO}T00:00:00`);
    const forecastDays = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(todayDt);
        d.setDate(todayDt.getDate() + i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const label = i === 0 ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" });
        const dayOpen = openAssignments.filter((a) => String(a.dueDate || "").slice(0, 10) === iso);
        const hw = dayOpen.filter((a) => a.kind === "homework" || a.kind === "skill").length;
        const exams = dayOpen.filter((a) => a.kind === "exam").length;
        const projects = dayOpen.filter((a) => a.kind === "project").length;
        forecastDays.push({ iso, label, hw, exams, projects, total: hw + exams + projects });
    }
    const busiestDay = forecastDays.slice().sort((a, b) => b.total - a.total)[0] || null;

    // Reactive Study Buddy Mood & Quip
    let buddyMood = "happy";
    let buddyQuip = "Sparkle mode! Ready to rock today's classes ✨";
    if (studyRunning) {
        buddyMood = "focus";
        buddyQuip = "Deep focus mode active — you've got this! 🎧";
    } else if (overdueCount > 0) {
        buddyMood = "focus";
        buddyQuip = `${overdueCount} overdue item${overdueCount === 1 ? "" : "s"} — let's knock one out first! 💪`;
    } else if (nextExam && nextExamDays !== null && nextExamDays <= 2) {
        buddyMood = "focus";
        buddyQuip = `${nextExam.title} is ${nextExamDays === 0 ? "today" : `in ${nextExamDays}d`} — quick review time! 🔥`;
    } else if (openAssignments.length === 0) {
        buddyMood = "cheer";
        buddyQuip = "All caught up! High-five for staying ahead 🌟";
    } else {
        buddyMood = "happy";
        buddyQuip = `${openAssignments.length} open task${openAssignments.length === 1 ? "" : "s"} & ${todayClasses.length} class${todayClasses.length === 1 ? "" : "es"} today! 🎒`;
    }

    return {
        totalAssignments,
        completedAssignments,
        openAssignments,
        overdueCount,
        completionPct,
        gpaInfo,
        totalStars,
        nextExam,
        nextExamDays,
        todayClasses,
        semesterAvgPct,
        primarySem,
        usesGradesForSubjects,
        subjectMetrics,
        strongestSubject,
        focusSubject,
        forecastDays,
        busiestDay,
        buddyMood,
        buddyQuip
    };
}

function exportSchoolSummaryPdf(studentName, levelLabel, analytics, gradeItems, courseItems) {
    const jsPdfLib = window.jspdf?.jsPDF;
    if (typeof jsPdfLib === "function") {
        const doc = new jsPdfLib({ unit: "pt", format: "letter" });
        const pageW = doc.internal.pageSize.getWidth();
        let y = 46;

        doc.setFillColor(30, 58, 138);
        doc.rect(0, 0, pageW, 84, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(17);
        doc.text("SCHOOL PERFORMANCE & SEMESTER SUMMARY", 40, 38);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.text(`Student: ${studentName}  |  Stage: ${levelLabel}  |  Date: ${getTodayISO()}`, 40, 60);

        y = 112;
        doc.setTextColor(15, 23, 42);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(
            `Completion: ${analytics.completionPct}% (${analytics.completedAssignments}/${analytics.totalAssignments})   |   GPA: ${analytics.gpaInfo.gpa ?? "--"}   |   Avg: ${analytics.gpaInfo.avgPct !== null ? `${analytics.gpaInfo.avgPct}%` : "--"}`,
            40,
            y
        );
        y += 26;

        if (gradeItems.length > 0) {
            doc.setFontSize(11);
            doc.text("Logged Grades & Subjects", 40, y);
            y += 16;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9.5);
            gradeItems.slice(0, 14).forEach((g) => {
                const info = scoreToGradeInfo(g.score, g.courseLevel || "regular");
                doc.text(`• ${g.subject || g.title}${g.assignmentName ? ` (${g.assignmentName})` : ""} — ${info.letter} (${g.score}%) [${g.term || "Current Term"}]`, 48, y);
                y += 15;
            });
            y += 10;
        }

        if (courseItems.length > 0) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.text("Active Courses", 40, y);
            y += 16;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9.5);
            courseItems.slice(0, 10).forEach((c) => {
                doc.text(`• ${c.courseCode ? `${c.courseCode} ` : ""}${c.title} (${c.credits || 3} cr)${c.startDate && c.endDate ? ` | ${c.startDate} to ${c.endDate}` : ""}`, 48, y);
                y += 15;
            });
            y += 10;
        }

        if (analytics.openAssignments.length > 0) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.text("Upcoming Assignments & Exams", 40, y);
            y += 16;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9.5);
            analytics.openAssignments.slice(0, 12).forEach((a) => {
                doc.text(`• [${a.kind}] ${a.title} (${a.subject || "General"}) — Due ${a.dueDate || "TBD"}`, 48, y);
                y += 15;
            });
        }

        const safe = studentName.replace(/[^a-zA-Z0-9_-]/g, "") || "student";
        doc.save(`nestknot-school-summary-${safe}-${getTodayISO()}.pdf`);
        showToast("Downloaded School Summary PDF!", "success");
        return;
    }

    window.print();
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderSchool(container, navigate, { animate = true } = {}) {
    if (!container) return;
    destroyOverviewCharts();

    const focusedProfile = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : null;

    const baseLevelMeta = resolveSchoolLevel(focusedProfile);
    const activeLevelId = levelPreviewOverride || baseLevelMeta.id || "elementary";
    const activeLevelOpt = SCHOOL_LEVEL_OPTIONS.find((o) => o.id === activeLevelId) || SCHOOL_LEVEL_OPTIONS[1];
    const isPreschool = activeLevelId === "preschool";
    const isElementary = activeLevelId === "elementary";
    const isSecondary = activeLevelId === "secondary";
    const isCollege = activeLevelId === "college";

    const rawTrackers = resolveSchoolTrackers(state.profiles, state.activeProfileId);

    const deepLink = consumePendingDeepLink("school");
    if (deepLink) {
        const sub = deepLink.subtab || "";
        if (sub === "overview") {
            activeSchoolTab = "overview";
        } else if (["homework", "exam", "project", "skill", "assignments"].includes(sub)) {
            activeSchoolTab = "assignments";
            assignmentKindFilter = "all";
            showCompletedSchool = true;
        } else if (["schedule", "class", "extracurricular", "meeting", "course"].includes(sub)) {
            activeSchoolTab = "schedule";
        } else if (["grade", "grades"].includes(sub)) {
            activeSchoolTab = "grades";
        } else if (["supply", "learning_goal", "study"].includes(sub)) {
            activeSchoolTab = "study";
        }
        if (activeSchoolTab !== "overview" && !rawTrackers[activeSchoolTab]) {
            showAllSchoolTabs = true;
        }
    }

    const schoolTrackers = showAllSchoolTabs
        ? { overview: true, assignments: true, schedule: true, grades: true, study: true, hiddenTabCount: 0 }
        : {
            overview: true,
            assignments: rawTrackers.assignments,
            schedule: rawTrackers.schedule,
            grades: rawTrackers.grades,
            study: rawTrackers.study,
            hiddenTabCount: rawTrackers.hiddenTabCount || 0
        };

    const tabOrder = ["overview", "assignments", "schedule", "grades", "study"];
    if (!schoolTrackers[activeSchoolTab]) {
        activeSchoolTab = tabOrder.find((t) => schoolTrackers[t]) || "overview";
    }

    const todayISO = getTodayISO();
    const allItems = filterByActiveProfile(state.schoolWork || []).filter(isSchoolRecord);
    const assignmentItems = allItems.filter((i) => ["homework", "exam", "project", "skill"].includes(i.kind));
    const scheduleItems = allItems.filter(isSchoolScheduleBlock);
    const courseItems = allItems.filter((i) => i.kind === "course");
    const gradeItems = allItems.filter((i) => i.kind === "grade");
    const supplyItems = allItems.filter((i) => i.kind === "supply");
    const learningGoals = allItems.filter((i) => i.kind === "learning_goal");

    const analytics = computeSchoolAnalytics(assignmentItems, gradeItems, courseItems, scheduleItems, todayISO);

    const studentProfiles = (state.profiles || []).filter((p) =>
        p.relationship !== "pet"
        && (
            (p.lifeStages || []).some((s) => ["preschool", "school_age", "teenager", "young_adult"].includes(s))
            || (p.enabledModules || []).some((m) => SCHOOL_TRACKER_IDS.includes(m))
            || Boolean(p.schoolLevel || p.schoolGrade)
        )
    );

    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <style>
            @keyframes schBuddyFloat  { 0%, 100% { transform: translateY(0px) rotate(-1.5deg); } 50% { transform: translateY(-5px) rotate(1.5deg); } }
            @keyframes schBuddyBounce { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-6px) scale(1.06); } }
            @keyframes sch3dFloat     { 0%, 100% { transform: translateY(0px) rotateY(-4deg); } 50% { transform: translateY(-4px) rotateY(5deg); } }
            @keyframes schSparklePop  { 0%, 100% { opacity: 0.65; transform: scale(0.9); } 50% { opacity: 1; transform: scale(1.18); } }
            @keyframes schShimmerBar  { 0% { background-position: 0% 50%; } 100% { background-position: 200% 50%; } }
            .sch-buddy-float  { animation: schBuddyFloat 3.4s ease-in-out infinite; }
            .sch-buddy-bounce { animation: schBuddyBounce 0.95s ease-in-out infinite; }
            .sch-3d-float     { animation: sch3dFloat 4.2s ease-in-out infinite; transform-style: preserve-3d; }
            .sch-sparkle-pop  { animation: schSparklePop 2.4s ease-in-out infinite; transform-origin: center; }
            .sch-3d-stage     { perspective: 950px; }
            .sch-3d-tile {
                position: relative;
                transform-style: preserve-3d;
                transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.28s ease;
                box-shadow: inset 0 1px 0 rgba(255,255,255,0.55), 0 12px 24px -16px rgba(15, 23, 42, 0.35);
            }
            .sch-3d-tile:hover {
                transform: translateY(-4px) rotateX(3deg) rotateY(-2deg);
                box-shadow: inset 0 1px 0 rgba(255,255,255,0.75), 0 18px 30px -14px rgba(59, 130, 246, 0.38);
            }
            .sch-shimmer-fill {
                background: linear-gradient(90deg, #38bdf8, #818cf8, #ec4899, #38bdf8);
                background-size: 200% 100%;
                animation: schShimmerBar 3.6s linear infinite;
            }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. 3D PLAYFUL SCHOOL STUDIO HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(56,189,248,0.20), rgba(129,140,248,0.16), rgba(244,114,182,0.12));">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                        ${renderKawaiiStudyBuddy(activeLevelId, { running: studyRunning, mood: analytics.buddyMood })}
                        <div class="min-w-0 space-y-1.5">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-300">
                                    ${activeLevelOpt.icon} ${escapeHtml(activeLevelOpt.label)}
                                </span>
                                ${baseLevelMeta.gradeLabel ? `<span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(baseLevelMeta.gradeLabel)}</span>` : ""}
                                ${baseLevelMeta.schoolName ? `<span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full subtle-card truncate max-w-[180px]">🏫 ${escapeHtml(baseLevelMeta.schoolName)}</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">⇄ Synced to My Day &amp; Calendar</span>
                            </div>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s School Studio` : "School Analytics &amp; Study Studio"}
                            </h1>
                            <p class="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-white/55 dark:bg-black/25 border app-border max-w-full">
                                <span class="truncate">${escapeHtml(analytics.buddyQuip)}</span>
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        <button type="button" id="sch-summary-pdf-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">📄 Summary PDF</button>
                        ${isCollege ? `
                            <button type="button" id="sch-add-course-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Course</button>
                        ` : `
                            <button type="button" id="sch-add-sched-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Class</button>
                        `}
                        <button type="button" id="sch-add-assign-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                            + Assignment / Exam
                        </button>
                    </div>
                </div>

                <!-- Academic Stage Switcher -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mr-1">Stage View:</span>
                        ${SCHOOL_LEVEL_OPTIONS.map((opt) => `
                            <button type="button" data-sch-level="${opt.id}" class="px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-all ${activeLevelId === opt.id ? "btn-primary shadow-sm" : "btn-secondary"}">
                                <span>${opt.icon}</span><span>${escapeHtml(opt.shortLabel)}</span>
                            </button>
                        `).join("")}
                    </div>
                    ${focusedProfile && canEditProfile(focusedProfile) && levelPreviewOverride && levelPreviewOverride !== baseLevelMeta.id ? `
                        <button type="button" id="sch-save-level-btn" class="text-[11px] font-extrabold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer">
                            Save "${escapeHtml(activeLevelOpt.shortLabel)}" to ${escapeHtml(focusedProfile.name)}
                        </button>
                    ` : ""}
                </div>
            </section>

            <!-- 2. STUDENT QUICK-SWITCH BAR -->
            ${studentProfiles.length > 0 ? `
                <section class="surface-card rounded-2xl p-3 flex flex-wrap items-center gap-2 ${boxAnim}" style="--stagger-i: 1;">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text mr-1">Student:</span>
                    <button type="button" data-sch-profile="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${state.activeProfileId === "all" ? "app-pill" : "btn-secondary"}">All Students</button>
                    ${studentProfiles.map((p) => {
                        const lv = resolveSchoolLevel(p);
                        return `
                            <button type="button" data-sch-profile="${escapeHtml(p.id)}" class="pl-1.5 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${state.activeProfileId === p.id ? "app-pill" : "btn-secondary"}">
                                ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                <span>${lv.icon} ${escapeHtml(p.name)}</span>
                            </button>
                        `;
                    }).join("")}
                </section>
            ` : ""}

            <!-- 3. SUBTAB BAR -->
            <div class="flex flex-wrap items-center justify-between gap-2.5 ${boxAnim}" style="--stagger-i: 2;">
                <div class="subtab-bar">
                    <button type="button" data-sch-tab="overview" class="subtab-btn ${activeSchoolTab === "overview" ? "active font-bold" : ""}">✨ Overview &amp; Analytics</button>
                    ${schoolTrackers.assignments ? `<button type="button" data-sch-tab="assignments" class="subtab-btn ${activeSchoolTab === "assignments" ? "active font-bold" : ""}">📝 Assignments (${analytics.openAssignments.length})</button>` : ""}
                    ${schoolTrackers.schedule ? `<button type="button" data-sch-tab="schedule" class="subtab-btn ${activeSchoolTab === "schedule" ? "active font-bold" : ""}">📅 ${isCollege ? "Courses & Semesters" : "Classes & Clubs"} (${scheduleItems.length + courseItems.length})</button>` : ""}
                    ${schoolTrackers.grades ? `<button type="button" data-sch-tab="grades" class="subtab-btn ${activeSchoolTab === "grades" ? "active font-bold" : ""}">🎓 ${isPreschool ? "Skill Stars" : isElementary ? "Report Card" : "Grades & GPA"}</button>` : ""}
                    ${schoolTrackers.study ? `<button type="button" data-sch-tab="study" class="subtab-btn ${activeSchoolTab === "study" ? "active font-bold" : ""}">⏱️ Timer &amp; Supplies</button>` : ""}
                </div>
                ${(rawTrackers.hiddenTabCount > 0 || showAllSchoolTabs) ? `
                    <button type="button" id="sch-toggle-all-tabs-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                        ${showAllSchoolTabs ? "Profile Trackers" : `All Tabs (+${rawTrackers.hiddenTabCount})`}
                    </button>
                ` : ""}
            </div>

            <!-- 4. ACTIVE WORKSPACE -->
            <section id="school-workspace">
                ${activeSchoolTab === "overview"
                    ? renderSchoolOverviewDashboard(analytics, activeLevelId, courseItems, supplyItems, learningGoals)
                    : activeSchoolTab === "assignments"
                        ? renderAssignmentsTab(assignmentItems, activeLevelId)
                        : activeSchoolTab === "schedule"
                            ? renderCoursesAndScheduleTab(scheduleItems, courseItems, activeLevelId)
                            : activeSchoolTab === "grades"
                                ? renderGradesAndSkillsTab(gradeItems, activeLevelId)
                                : renderStudyTimerAndSuppliesTab(learningGoals, supplyItems, activeLevelId)
                }
            </section>
        </div>
    `;

    bindSchoolEvents(container, navigate, { activeLevelId, activeLevelOpt, focusedProfile, analytics, gradeItems, courseItems });

    if (activeSchoolTab === "overview") {
        requestAnimationFrame(() => mountOverviewCharts(analytics));
    }

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-school-card="${safeId}"]`);
            if (targetEl) highlightTargetElement(targetEl);
        });
    }
}

// ============================================================================
// TAB 1: 3D ANIMATED SCHOOL OVERVIEW & ANALYTICS DASHBOARD
// ============================================================================

function renderSchoolOverviewDashboard(analytics, levelId, courseItems, supplyItems, learningGoals) {
    const isYoung = levelId === "preschool" || levelId === "elementary";
    const isSecondary = levelId === "secondary";
    const {
        completionPct,
        completedAssignments,
        totalAssignments,
        openAssignments,
        overdueCount,
        gpaInfo,
        totalStars,
        nextExam,
        nextExamDays,
        todayClasses,
        semesterAvgPct,
        primarySem,
        usesGradesForSubjects,
        subjectMetrics,
        strongestSubject,
        focusSubject,
        busiestDay
    } = analytics;

    const openSupplies = supplyItems.filter((s) => !s.completed).length;

    return `
        <div class="space-y-6">
            <!-- 3D Floating Bento KPI Stage -->
            <section class="sch-3d-stage grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
                <!-- Card 1: 3D Completion Trophy -->
                <button type="button" data-sch-tab-jump="assignments" class="sch-3d-tile surface-card rounded-3xl p-4 text-left flex items-center gap-3.5 h-full cursor-pointer" style="background: linear-gradient(145deg, rgba(16,185,129,0.16), rgba(56,189,248,0.08));">
                    ${render3DTrophySVG(completionPct)}
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Completion</span>
                            ${overdueCount > 0
                                ? `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500">${overdueCount} late</span>`
                                : `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">On Track</span>`}
                        </div>
                        <p class="font-display text-2xl font-extrabold leading-none">${completionPct}%</p>
                        <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                            <div class="h-full rounded-full sch-shimmer-fill" style="width:${completionPct}%;"></div>
                        </div>
                        <p class="text-[10.5px] muted-text truncate">${completedAssignments} of ${totalAssignments} done</p>
                    </div>
                </button>

                <!-- Card 2: 3D Grade Crystal / Star Jar -->
                <button type="button" data-sch-tab-jump="grades" class="sch-3d-tile surface-card rounded-3xl p-4 text-left flex items-center gap-3.5 h-full cursor-pointer" style="background: linear-gradient(145deg, rgba(129,140,248,0.18), rgba(236,72,153,0.10));">
                    ${render3DGemOrStarJarSVG(isYoung)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text block">${isYoung ? "Star Jar" : isSecondary ? "Weighted GPA" : "Semester GPA"}</span>
                        <p class="font-display text-2xl font-extrabold leading-none accent-gradient-text">
                            ${isYoung
                                ? `${totalStars} ⭐`
                                : (isSecondary ? (gpaInfo.weightedGpa ?? "--") : (gpaInfo.gpa ?? "--"))}
                        </p>
                        <p class="text-[11px] font-semibold secondary-text truncate">
                            ${isYoung
                                ? "Earned from tasks & stars"
                                : (gpaInfo.avgPct !== null ? `${gpaInfo.avgPct}% avg • ${gpaInfo.totalCredits} cr` : "Log grades to compute")}
                        </p>
                    </div>
                </button>

                <!-- Card 3: 3D Exam Hourglass -->
                <button type="button" data-sch-tab-jump="assignments" class="sch-3d-tile surface-card rounded-3xl p-4 text-left flex items-center gap-3.5 h-full cursor-pointer" style="background: linear-gradient(145deg, rgba(244,63,94,0.14), rgba(251,146,60,0.09));">
                    ${render3DHourglassSVG(nextExamDays !== null && nextExamDays <= 2)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text block">Next Exam / Proj</span>
                        <p class="font-display text-2xl font-extrabold leading-none ${nextExamDays !== null && nextExamDays <= 2 ? "text-rose-500" : ""}">
                            ${nextExam ? (nextExamDays === 0 ? "Today!" : `${nextExamDays}d`) : "Clear ✨"}
                        </p>
                        <p class="text-[11px] muted-text truncate">
                            ${nextExam ? escapeHtml(nextExam.title) : "No upcoming exams"}
                        </p>
                    </div>
                </button>

                <!-- Card 4: 3D Semester Capsule -->
                <button type="button" data-sch-tab-jump="schedule" class="sch-3d-tile surface-card rounded-3xl p-4 text-left flex items-center gap-3.5 h-full cursor-pointer" style="background: linear-gradient(145deg, rgba(20,184,166,0.16), rgba(56,189,248,0.10));">
                    ${render3DSemesterCapsuleSVG(semesterAvgPct || 25)}
                    <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex items-center justify-between gap-1">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Semester Pulse</span>
                            ${primarySem ? `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(primarySem.status)}</span>` : ""}
                        </div>
                        <p class="font-display text-2xl font-extrabold leading-none">${todayClasses.length} Today</p>
                        <p class="text-[11px] muted-text truncate">
                            ${primarySem ? `${semesterAvgPct}% through term` : `${courseItems.length} course${courseItems.length === 1 ? "" : "s"} tracked`}
                        </p>
                    </div>
                </button>
            </section>

            <!-- Smart Deterministic Highlights Strip -->
            <section class="flex flex-wrap items-center gap-2">
                ${strongestSubject ? `
                    <span class="subtle-card px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                        <span>🏆</span>
                        <span>Top Subject: <strong class="text-emerald-600 dark:text-emerald-300">${escapeHtml(strongestSubject.subject)} (${strongestSubject.value}%)</strong></span>
                    </span>
                ` : ""}
                ${focusSubject ? `
                    <span class="subtle-card px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                        <span>🎯</span>
                        <span>Extra Focus: <strong class="text-amber-600 dark:text-amber-300">${escapeHtml(focusSubject.subject)} (${focusSubject.value}%)</strong></span>
                    </span>
                ` : ""}
                ${busiestDay && busiestDay.total > 0 ? `
                    <span class="subtle-card px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                        <span>📅</span>
                        <span>Busiest Day: <strong>${escapeHtml(busiestDay.label)} (${busiestDay.total} due)</strong></span>
                    </span>
                ` : ""}
                <span class="subtle-card px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                    <span>🎒</span>
                    <span>${openSupplies} supplies • ${learningGoals.length} goals • ${completedFocusSessions} focus sessions</span>
                </span>
            </section>

            <!-- Interactive Chart.js Analytics Row -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <section class="surface-card rounded-3xl p-5 lg:col-span-6 flex flex-col justify-between gap-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-bold text-base">📊 ${usesGradesForSubjects ? "Subject Grade Performance" : "Subject Completion Rate"}</h2>
                            <p class="text-[11px] muted-text">${usesGradesForSubjects ? "Average percentage across logged grades by subject" : "Task completion rate per subject (log grades to switch to score averages)"}</p>
                        </div>
                        <span class="text-[10.5px] font-extrabold px-2.5 py-1 rounded-full app-pill">${subjectMetrics.length} subject${subjectMetrics.length === 1 ? "" : "s"}</span>
                    </div>
                    ${subjectMetrics.length === 0 ? `
                        <div class="subtle-card p-8 text-center text-xs muted-text my-auto">
                            Add assignments or grades with a <strong>Subject</strong> name to light up your live subject performance chart!
                        </div>
                    ` : `
                        <div class="relative w-full h-56">
                            <canvas id="sch-overview-subject-canvas"></canvas>
                        </div>
                    `}
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-6 flex flex-col justify-between gap-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-bold text-base">🗓️ 7-Day Workload Forecast</h2>
                            <p class="text-[11px] muted-text">Spot upcoming crunch days across Homework, Exams &amp; Projects.</p>
                        </div>
                        <span class="text-[10.5px] font-extrabold px-2.5 py-1 rounded-full app-pill">${analytics.forecastDays.reduce((s, d) => s + d.total, 0)} due in 7d</span>
                    </div>
                    <div class="relative w-full h-56">
                        <canvas id="sch-overview-workload-canvas"></canvas>
                    </div>
                </section>
            </div>

            <!-- Today's Live Launchpad (Classes + Priority Check-offs) -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-base">🏫 Today's Active Classes (${todayClasses.length})</h2>
                        <button type="button" data-sch-tab-jump="schedule" class="text-xs font-bold accent-gradient-text hover:underline">Timetable →</button>
                    </div>
                    ${todayClasses.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text space-y-2">
                            <p>No active semester classes scheduled for today.</p>
                            <button type="button" id="sch-ov-add-class-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add Class Block</button>
                        </div>
                    ` : `
                        <div class="space-y-2">
                            ${todayClasses.map((cls) => {
                                const meta = SCHOOL_SCHEDULE_META[cls.scheduleType] || SCHOOL_SCHEDULE_META.class;
                                return `
                                    <div class="subtle-card p-3 flex items-start justify-between gap-2.5" style="border-left: 4px solid ${meta.color};">
                                        <div class="min-w-0 space-y-0.5">
                                            <p class="font-bold text-sm truncate">${escapeHtml(cls.title)}</p>
                                            ${cls.startTime ? `<p class="text-[11px] font-mono muted-text">${escapeHtml(formatTime12h(cls.startTime))}${cls.endTime ? ` – ${escapeHtml(formatTime12h(cls.endTime))}` : ""}</p>` : ""}
                                            ${cls.location ? `<div class="text-[11px]">${renderLocationLinkHtml(cls.location)}</div>` : ""}
                                        </div>
                                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(meta.label.split(" / ")[0])}</span>
                                    </div>
                                `;
                            }).join("")}
                        </div>
                    `}
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-base">🚀 Priority Up Next (${openAssignments.length})</h2>
                        <button type="button" data-sch-tab-jump="assignments" class="text-xs font-bold accent-gradient-text hover:underline">All Assignments →</button>
                    </div>
                    ${openAssignments.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text space-y-2">
                            <p class="font-bold text-sm text-emerald-600 dark:text-emerald-300">🎉 Every assignment is checked off!</p>
                            <button type="button" id="sch-ov-add-assign-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">+ Add Homework / Exam</button>
                        </div>
                    ` : `
                        <div class="space-y-2">
                            ${openAssignments.slice(0, 5).map((item) => {
                                const meta = KIND_META[item.kind] || KIND_META.homework;
                                const dLeft = getDaysFromToday(item.dueDate);
                                const isLate = dLeft !== null && dLeft < 0;
                                const person = getProfileById(item.profileId);
                                return `
                                    <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-3">
                                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                            <input type="checkbox" class="app-checkbox sch-toggle-cb flex-shrink-0" data-sch-id="${escapeHtml(item.id)}">
                                            <div class="min-w-0">
                                                <p class="font-bold text-sm truncate">${escapeHtml(item.title)}</p>
                                                <div class="flex items-center gap-1.5 text-[11px] muted-text">
                                                    <span>${escapeHtml(item.subject || "General")}</span>
                                                    ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                                </div>
                                            </div>
                                        </label>
                                        <div class="flex items-center gap-1.5 flex-shrink-0">
                                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${meta.badge} hidden sm:inline">${escapeHtml(meta.label.split(" / ")[0])}</span>
                                            ${item.dueDate ? `
                                                <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full ${isLate || dLeft === 0 ? "bg-rose-500/20 text-rose-500" : "app-pill"}">
                                                    ${isLate ? `Late ${Math.abs(dLeft)}d` : dLeft === 0 ? "Today" : dLeft === 1 ? "Tomorrow" : formatDateShort(item.dueDate).split(",")[0]}
                                                </span>
                                            ` : ""}
                                        </div>
                                    </div>
                                `;
                            }).join("")}
                        </div>
                    `}
                </section>
            </div>
        </div>
    `;
}

function mountOverviewCharts(analytics) {
    const ChartLib = window.Chart;
    if (typeof ChartLib !== "function") return;
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const gridCol = isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.08)";
    const textCol = isDark ? "#e2e8f0" : "#334155";

    const subCanvas = document.getElementById("sch-overview-subject-canvas");
    if (subCanvas && analytics.subjectMetrics.length > 0) {
        const shown = analytics.subjectMetrics.slice(0, 8);
        schoolSubjectChart = new ChartLib(subCanvas, {
            type: "bar",
            data: {
                labels: shown.map((m) => m.subject.length > 14 ? `${m.subject.slice(0, 13)}…` : m.subject),
                datasets: [{
                    label: analytics.usesGradesForSubjects ? "Avg Score (%)" : "Completion (%)",
                    data: shown.map((m) => m.value),
                    backgroundColor: shown.map((_, idx) => SUBJECT_BAR_PALETTE[idx % SUBJECT_BAR_PALETTE.length]),
                    borderRadius: 10,
                    maxBarThickness: 34
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { grid: { display: false }, ticks: { color: textCol, font: { size: 11, weight: "700" } } },
                    y: { beginAtZero: true, max: 100, grid: { color: gridCol }, ticks: { color: textCol, callback: (v) => `${v}%` } }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }

    const wlCanvas = document.getElementById("sch-overview-workload-canvas");
    if (wlCanvas) {
        schoolWorkloadChart = new ChartLib(wlCanvas, {
            type: "bar",
            data: {
                labels: analytics.forecastDays.map((d) => d.label),
                datasets: [
                    {
                        label: "Homework",
                        data: analytics.forecastDays.map((d) => d.hw),
                        backgroundColor: "rgba(56, 189, 248, 0.85)",
                        borderRadius: 6,
                        maxBarThickness: 28
                    },
                    {
                        label: "Exams",
                        data: analytics.forecastDays.map((d) => d.exams),
                        backgroundColor: "rgba(244, 63, 94, 0.85)",
                        borderRadius: 6,
                        maxBarThickness: 28
                    },
                    {
                        label: "Projects",
                        data: analytics.forecastDays.map((d) => d.projects),
                        backgroundColor: "rgba(168, 85, 247, 0.85)",
                        borderRadius: 6,
                        maxBarThickness: 28
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { stacked: true, grid: { display: false }, ticks: { color: textCol, font: { size: 11, weight: "700" } } },
                    y: { stacked: true, beginAtZero: true, grid: { color: gridCol }, ticks: { stepSize: 1, color: textCol } }
                },
                plugins: {
                    legend: { position: "bottom", labels: { color: textCol, boxWidth: 11, font: { size: 11 } } }
                }
            }
        });
    }
}

// ============================================================================
// TAB 2: ASSIGNMENTS & EXAMS
// ============================================================================

function renderAssignmentsTab(items, levelId) {
    const isPreschool = levelId === "preschool";
    const upcomingExams = items
        .filter((a) => !a.completed && a.dueDate && (a.kind === "exam" || a.kind === "project") && (getDaysFromToday(a.dueDate) ?? -1) >= 0)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
        .slice(0, 4);

    const filtered = items
        .filter((i) => assignmentKindFilter === "all" || i.kind === assignmentKindFilter)
        .filter((i) => showCompletedSchool || !i.completed)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    return `
        <div class="space-y-5">
            ${(!isPreschool && upcomingExams.length > 0) ? `
                <section class="surface-card rounded-3xl p-4 space-y-2.5">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-rose-500">⏳ Exam &amp; Major Project Countdowns</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                        ${upcomingExams.map((ex) => {
                            const d = getDaysFromToday(ex.dueDate);
                            return `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2.5">
                                    <div class="min-w-0">
                                        <p class="text-xs font-extrabold truncate">${escapeHtml(ex.title)}</p>
                                        <p class="text-[10.5px] muted-text truncate">${escapeHtml(ex.subject || "Course")} • ${escapeHtml(formatDateShort(ex.dueDate))}</p>
                                    </div>
                                    <span class="px-2.5 py-1 rounded-full text-xs font-extrabold flex-shrink-0 ${d <= 2 ? "bg-rose-500/20 text-rose-500" : "app-pill"}">${d === 0 ? "Today!" : `${d}d`}</span>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </section>
            ` : ""}

            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-sch-kind="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${assignmentKindFilter === "all" ? "app-pill" : "btn-secondary"}">All (${items.length})</button>
                    ${Object.entries(KIND_META).map(([k, m]) => `
                        <button type="button" data-sch-kind="${k}" class="px-3 py-1.5 rounded-full text-xs font-semibold ${assignmentKindFilter === k ? "app-pill" : "btn-secondary"}">${escapeHtml(m.label)}</button>
                    `).join("")}
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="sch-show-completed" class="app-checkbox" ${showCompletedSchool ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-8 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiStudyBuddy(levelId, { mood: "cheer" })}</div>
                    <h3 class="font-display font-bold text-lg">All clear on tracked assignments!</h3>
                    <p class="text-xs muted-text">Add homework, exams, or school projects—everything syncs automatically to My Day &amp; Calendar.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                    ${filtered.map((item) => {
                        const meta = KIND_META[item.kind] || KIND_META.homework;
                        const person = getProfileById(item.profileId);
                        const daysLeft = getDaysFromToday(item.dueDate);
                        const isOverdue = !item.completed && daysLeft !== null && daysLeft < 0;
                        return `
                            <article data-school-card="${escapeHtml(item.id)}" class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 h-full ${item.completed ? "opacity-60" : ""} ${isOverdue ? "border-rose-500/70" : ""}">
                                <div>
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${meta.badge}">${escapeHtml(meta.label)}</span>
                                        ${item.dueDate ? `<span class="text-[11px] font-extrabold ${isOverdue ? "text-rose-500" : "muted-text"}">${item.completed ? "Done ⭐" : isOverdue ? `Late ${Math.abs(daysLeft)}d` : daysLeft === 0 ? "Due TODAY" : formatDateShort(item.dueDate)}</span>` : ""}
                                    </div>
                                    <div class="flex items-start gap-2.5 mt-2.5">
                                        <input type="checkbox" class="app-checkbox mt-0.5 sch-toggle-cb flex-shrink-0" data-sch-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>
                                        <div class="min-w-0 flex-1">
                                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                                            <div class="flex items-center flex-wrap gap-1.5 text-xs muted-text mt-0.5">
                                                <span>${escapeHtml(item.subject || "General")}</span>
                                                ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                            </div>
                                            ${item.notes ? `<p class="text-xs secondary-text mt-1.5 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex items-center justify-between pt-2 border-t app-border">
                                    <span class="text-[10px] font-semibold muted-text">Synced w/ My Day</span>
                                    <div class="flex gap-1">
                                        <button type="button" class="sch-edit-assign-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(item.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                        <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(item.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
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

// ============================================================================
// TAB 3: SEMESTER-AWARE COURSES & MULTI-DAY CLASSES
// ============================================================================

function renderCoursesAndScheduleTab(scheduleItems, courseItems, levelId) {
    const isCollege = levelId === "college";
    const meetings = scheduleItems.filter((s) => s.scheduleType === "meeting");
    const weeklyBlocks = scheduleItems.filter((s) => s.scheduleType !== "meeting");

    return `
        <div class="space-y-6">
            ${(isCollege || courseItems.length > 0) ? `
                <section class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-bold text-lg">🏛️ Course Hub &amp; Semesters (${courseItems.length})</h2>
                            <p class="text-xs muted-text">Track semester start/end dates, credits, instructors, office hours &amp; syllabi.</p>
                        </div>
                        <button type="button" id="sch-tab-add-course-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Course</button>
                    </div>
                    ${courseItems.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">Add courses with semester start/end dates to track progress.</div>
                    ` : `
                        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            ${courseItems.map((c) => {
                                const sem = computeSemesterProgress(c.startDate, c.endDate);
                                const person = getProfileById(c.profileId);
                                return `
                                    <article data-school-card="${escapeHtml(c.id)}" class="subtle-card p-4 space-y-2.5 border-l-4 border-indigo-500">
                                        <div class="flex items-start justify-between gap-2">
                                            <div class="min-w-0">
                                                <div class="flex flex-wrap items-center gap-1.5">
                                                    ${c.courseCode ? `<span class="text-[10px] font-extrabold font-mono px-2 py-0.5 rounded-full app-pill">${escapeHtml(c.courseCode)}</span>` : ""}
                                                    <span class="text-[10px] font-bold muted-text">${escapeHtml(String(c.credits || 3))} cr</span>
                                                    ${sem ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">${escapeHtml(sem.status)}</span>` : ""}
                                                </div>
                                                <h3 class="font-display font-bold text-base mt-1 break-words">${escapeHtml(c.title)}</h3>
                                                <p class="text-[11px] muted-text">${escapeHtml(c.term || "Current Term")}${c.instructor ? ` • ${escapeHtml(c.instructor)}` : ""}</p>
                                            </div>
                                            <div class="flex gap-1 flex-shrink-0">
                                                <button type="button" class="sch-edit-course-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(c.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(c.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                            </div>
                                        </div>
                                        ${sem ? `
                                            <div class="space-y-1">
                                                <div class="flex justify-between text-[10px] font-bold muted-text">
                                                    <span>${escapeHtml(formatDateShort(c.startDate))} → ${escapeHtml(formatDateShort(c.endDate))}</span>
                                                    <span>${sem.pct}%</span>
                                                </div>
                                                <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                                    <div class="h-full rounded-full bg-indigo-500" style="width:${sem.pct}%"></div>
                                                </div>
                                            </div>
                                        ` : ""}
                                        ${c.officeHours ? `<p class="text-[11px] secondary-text">🕒 Office Hrs: <strong>${escapeHtml(c.officeHours)}</strong></p>` : ""}
                                        ${c.location ? `<div class="text-[11px]">${renderLocationLinkHtml(c.location)}</div>` : ""}
                                        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t app-border text-[11px]">
                                            ${person ? renderMiniPerson(person) : `<span class="muted-text">Student</span>`}
                                            <div class="flex items-center gap-2">
                                                ${c.instructorEmail ? `<a href="mailto:${escapeHtml(c.instructorEmail)}" class="font-bold text-indigo-500 hover:underline">Email ✉</a>` : ""}
                                                ${c.syllabusUrl ? `<a href="${escapeHtml(safeHref(c.syllabusUrl))}" target="_blank" rel="noopener noreferrer" class="font-bold text-sky-600 dark:text-sky-400 hover:underline">Syllabus ↗</a>` : ""}
                                            </div>
                                        </div>
                                    </article>
                                `;
                            }).join("")}
                        </div>
                    `}
                </section>
            ` : ""}

            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">📅 Semester Class &amp; Activity Timetable</h2>
                        <p class="text-xs muted-text">Multi-day blocks sync to My Day &amp; Calendar between each class's start and end dates.</p>
                    </div>
                    <button type="button" id="sch-tab-add-sched-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Class Block</button>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5 items-stretch">
                    ${WEEKDAYS.map((day) => {
                        const blocks = weeklyBlocks
                            .filter((b) => getScheduleDaysList(b).includes(day))
                            .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
                        return `
                            <div class="subtle-card p-3 space-y-2 min-h-[145px] h-full">
                                <p class="text-xs font-extrabold uppercase tracking-wider muted-text pb-1.5 border-b app-border">${day.slice(0, 3)}</p>
                                ${blocks.length === 0 ? `<p class="text-[11px] muted-text italic">Free</p>` : blocks.map((b) => {
                                    const meta = SCHOOL_SCHEDULE_META[b.scheduleType] || SCHOOL_SCHEDULE_META.class;
                                    const days = getScheduleDaysList(b);
                                    const sem = computeSemesterProgress(b.startDate, b.endDate);
                                    return `
                                        <div data-school-card="${escapeHtml(b.id)}" class="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border app-border text-xs space-y-1" style="border-left: 3px solid ${meta.color};">
                                            <div class="flex items-start justify-between gap-1">
                                                <p class="font-bold leading-snug break-words min-w-0">${escapeHtml(b.title)}</p>
                                                <div class="flex items-center gap-0.5 flex-shrink-0">
                                                    <button type="button" class="sch-edit-sched-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(b.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                    <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(b.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                                </div>
                                            </div>
                                            ${b.startTime ? `<p class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}</p>` : ""}
                                            ${days.length > 1 ? `<p class="text-[9.5px] font-bold text-blue-600 dark:text-blue-300">${days.map((d) => WEEKDAY_SHORT[d]).join(" • ")}</p>` : ""}
                                            ${sem ? `<p class="text-[9.5px] muted-text">${escapeHtml(formatDateShort(b.startDate))} – ${escapeHtml(formatDateShort(b.endDate))}</p>` : ""}
                                            ${b.location ? `<div class="text-[10px]">${renderLocationLinkHtml(b.location)}</div>` : ""}
                                        </div>
                                    `;
                                }).join("")}
                            </div>
                        `;
                    }).join("")}
                </div>
            </section>

            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-base">🤝 Parent-Teacher Conferences &amp; Advisor Meetings</h2>
                    <button type="button" id="sch-add-meeting-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add Meeting</button>
                </div>
                ${meetings.length === 0 ? `<p class="text-xs muted-text">No school conferences or advisor meetings scheduled yet.</p>` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        ${meetings.map((m) => `
                            <div data-school-card="${escapeHtml(m.id)}" class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(m.title)}</p>
                                    <p class="text-xs muted-text mt-0.5">${m.dueDate ? escapeHtml(formatDateShort(m.dueDate)) : escapeHtml(getScheduleDaysList(m).join(", "))}${m.startTime ? ` at ${escapeHtml(formatTime12h(m.startTime))}` : ""}</p>
                                    ${m.location ? `<div class="text-xs mt-1">${renderLocationLinkHtml(m.location)}</div>` : ""}
                                </div>
                                <div class="flex gap-1 flex-shrink-0">
                                    <button type="button" class="sch-edit-sched-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(m.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(m.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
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
// TAB 4: GRADES, RUBRICS & FINAL EXAM CALCULATOR
// ============================================================================

function renderGradesAndSkillsTab(gradeItems, levelId) {
    const isPreschool = levelId === "preschool";
    const isElementary = levelId === "elementary";
    const isSecondary = levelId === "secondary";
    const isCollege = levelId === "college";

    if (isPreschool) {
        return `
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">🌟 Preschool Skill Stars</h2>
                        <p class="text-xs muted-text">Tap stars (1–5) to celebrate progress.</p>
                    </div>
                    <div class="flex gap-2">
                        <button type="button" id="sch-load-skills-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">✨ Load Starter Skills</button>
                        <button type="button" id="sch-add-grade-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Skill</button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    ${gradeItems.map((g) => {
                        const stars = Math.min(5, Math.max(0, Number(g.stars) || Math.round((Number(g.score) || 0) / 20)));
                        return `
                            <article data-school-card="${escapeHtml(g.id)}" class="subtle-card p-4 space-y-3">
                                <div class="flex items-start justify-between gap-2">
                                    <p class="font-display font-bold text-sm">${escapeHtml(g.subject || g.title)}</p>
                                    <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(g.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                                <div class="flex items-center gap-1">
                                    ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-sch-skill-star="${n}" data-sch-id="${escapeHtml(g.id)}" class="text-2xl cursor-pointer ${n <= stars ? "" : "opacity-25 grayscale"}">⭐</button>`).join("")}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            </section>
        `;
    }

    const terms = Array.from(new Set(gradeItems.map((g) => g.term || "Current Term")));
    const filteredGrades = gradeTermFilter === "all" ? gradeItems : gradeItems.filter((g) => (g.term || "Current Term") === gradeTermFilter);
    const { gpa, weightedGpa, avgPct, totalCredits } = calculateGPA(filteredGrades);
    const finalPreview = calculateFinalNeeded(finalCalcCurrent, finalCalcWeight, finalCalcTarget);

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-lg">${isElementary ? "🏅 Friendly Rubric Report Card" : "🎓 Grades &amp; GPA Tracker"}</h2>
                    <div class="flex gap-2">
                        ${terms.length > 1 ? `
                            <select id="sch-grade-term-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                                <option value="all">All Terms</option>
                                ${terms.map((tm) => `<option value="${escapeHtml(tm)}" ${gradeTermFilter === tm ? "selected" : ""}>${escapeHtml(tm)}</option>`).join("")}
                            </select>
                        ` : ""}
                        <button type="button" id="sch-add-grade-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Log Grade</button>
                    </div>
                </div>
                ${!isElementary ? `
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div class="subtle-card p-3.5 text-center"><p class="text-[10px] font-bold uppercase muted-text">4.0 GPA</p><p class="font-display text-2xl font-extrabold accent-gradient-text">${gpa ?? "--"}</p></div>
                        <div class="subtle-card p-3.5 text-center"><p class="text-[10px] font-bold uppercase muted-text">${isSecondary ? "Weighted" : "Credits"}</p><p class="font-display text-2xl font-extrabold">${isSecondary ? (weightedGpa ?? "--") : totalCredits}</p></div>
                        <div class="subtle-card p-3.5 text-center"><p class="text-[10px] font-bold uppercase muted-text">Average</p><p class="font-display text-2xl font-extrabold">${avgPct !== null ? `${avgPct}%` : "--"}</p></div>
                        <div class="subtle-card p-3.5 text-center"><p class="text-[10px] font-bold uppercase muted-text">Entries</p><p class="font-display text-2xl font-extrabold">${filteredGrades.length}</p></div>
                    </div>
                ` : ""}
                <div class="space-y-2">
                    ${filteredGrades.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">Log report cards, quizzes, or course scores to update GPA &amp; Overview charts!</div>
                    ` : filteredGrades.map((g) => {
                        const info = scoreToGradeInfo(g.score, g.courseLevel || "regular");
                        const rubric = getRubricForScore(g.score);
                        return `
                            <div data-school-card="${escapeHtml(g.id)}" class="subtle-card px-4 py-3 flex items-center justify-between gap-3">
                                <div class="min-w-0">
                                    <p class="font-bold text-sm truncate">${escapeHtml(g.subject || g.title)}${g.assignmentName ? ` — <span class="font-normal">${escapeHtml(g.assignmentName)}</span>` : ""}</p>
                                    <p class="text-[11px] muted-text">${escapeHtml(g.term || "Current Term")} • ${g.credits || 1} cr</p>
                                </div>
                                <div class="flex items-center gap-2">
                                    ${isElementary ? `<span class="text-xs font-extrabold px-3 py-1 rounded-full border ${rubric.cls}">${rubric.icon} ${rubric.label}</span>` : `<span class="font-display font-extrabold text-base">${escapeHtml(info.letter)} <span class="text-xs muted-text">(${g.score}%)</span></span>`}
                                    <button type="button" class="sch-edit-grade-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(g.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(g.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            </section>

            ${(isCollege || isSecondary) ? `
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h3 class="font-display font-bold text-base">🧮 "What Do I Need on the Final?" Calculator</h3>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input type="number" step="0.1" id="sch-final-cur" value="${escapeHtml(finalCalcCurrent)}" class="app-input px-3 py-2 rounded-2xl text-sm font-bold" placeholder="Current %">
                        <input type="number" step="1" id="sch-final-wt" value="${escapeHtml(finalCalcWeight)}" class="app-input px-3 py-2 rounded-2xl text-sm font-bold" placeholder="Final Weight %">
                        <input type="number" step="0.1" id="sch-final-tgt" value="${escapeHtml(finalCalcTarget)}" class="app-input px-3 py-2 rounded-2xl text-sm font-bold" placeholder="Target %">
                    </div>
                    <div id="sch-final-result" class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                        ${finalPreview.valid ? `<span class="font-display text-2xl font-extrabold text-indigo-600 dark:text-indigo-300">${finalPreview.needed}%</span><p class="text-xs font-semibold">${escapeHtml(finalPreview.note)}</p>` : `<p class="text-xs text-rose-500">${escapeHtml(finalPreview.message)}</p>`}
                    </div>
                </section>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// TAB 5: STUDY TIMER, GOALS & SUPPLIES CHECKLIST
// ============================================================================

function renderStudyTimerAndSuppliesTab(learningGoals, supplyItems, levelId) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section class="surface-card rounded-3xl p-5 lg:col-span-6 text-center space-y-4">
                <div class="flex items-center justify-between text-left">
                    <div class="flex items-center gap-2.5">
                        ${renderKawaiiStudyBuddy(levelId, { running: studyRunning, mood: studyRunning ? "focus" : "happy" })}
                        <div>
                            <h2 class="font-display font-bold text-lg">Study Buddy Timer</h2>
                            <p class="text-xs muted-text">Focus &amp; brain-break intervals.</p>
                        </div>
                    </div>
                    <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">${completedFocusSessions} done</span>
                </div>
                <div class="subtle-card p-5 space-y-1.5">
                    <span class="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full ${studyMode === "focus" ? "bg-blue-500/15 text-blue-600 dark:text-blue-300" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"}">
                        ${studyMode === "focus" ? "Focus Block" : "Brain Break"}
                    </span>
                    <p id="sch-timer-clock" class="font-mono text-5xl font-extrabold py-2">${fmtMMSS(studySecondsLeft)}</p>
                </div>
                <div class="flex flex-wrap justify-center gap-1.5">
                    <button type="button" data-sch-pomo="10-2" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">10 / 2</button>
                    <button type="button" data-sch-pomo="15-3" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">15 / 3</button>
                    <button type="button" data-sch-pomo="25-5" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">25 / 5</button>
                    <button type="button" data-sch-pomo="50-10" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">50 / 10</button>
                </div>
                <div class="flex gap-2">
                    <button type="button" id="sch-timer-toggle" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${studyRunning ? "⏸ Pause" : "▶ Start Focus"}</button>
                    <button type="button" id="sch-timer-reset" class="btn-secondary px-4 py-2.5 rounded-full text-sm font-bold">↺ Reset</button>
                </div>
            </section>

            <div class="lg:col-span-6 space-y-5">
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-base">🌟 Academic &amp; Study Goals</h2>
                        <button type="button" id="sch-add-lgoal-btn" class="btn-secondary px-3 py-1 rounded-full text-xs font-bold">+ Goal</button>
                    </div>
                    ${learningGoals.length === 0 ? `<p class="text-xs muted-text">Track term goals like "A in Biology" or "Finish senior project".</p>` : learningGoals.map((lg) => `
                        <div data-school-card="${escapeHtml(lg.id)}" class="subtle-card p-3 space-y-1.5">
                            <div class="flex items-center justify-between text-xs font-bold gap-2">
                                <span class="truncate">${escapeHtml(lg.title)}</span>
                                <div class="flex items-center gap-1.5">
                                    <span>${Number(lg.progress) || 0}%</span>
                                    <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(lg.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </div>
                            <input type="range" min="0" max="100" step="5" value="${Number(lg.progress) || 0}" class="sch-lgoal-slider w-full accent-blue-500" data-sch-id="${escapeHtml(lg.id)}">
                        </div>
                    `).join("")}
                </section>

                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h2 class="font-display font-bold text-base">🎒 Backpack &amp; Supplies Checklist</h2>
                    <form id="sch-supply-form" class="flex gap-2">
                        <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add supply (calculator, art smock, textbook)...">
                        <button type="submit" class="btn-primary px-4 rounded-full text-xs font-bold">Add</button>
                    </form>
                    <div class="space-y-1.5">
                        ${supplyItems.length === 0 ? `<p class="text-xs muted-text">Track needed school supplies and send missing items right to Shopping!</p>` : supplyItems.map((sup) => `
                            <div data-school-card="${escapeHtml(sup.id)}" class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                    <input type="checkbox" class="app-checkbox sch-toggle-cb" data-sch-id="${escapeHtml(sup.id)}" ${sup.completed ? "checked" : ""}>
                                    <span class="truncate ${sup.completed ? "line-through opacity-60" : "font-semibold"}">${escapeHtml(sup.title)}</span>
                                </label>
                                <button type="button" class="sch-supply-shop-btn icon-btn w-6 h-6 rounded-full text-[11px]" data-sch-id="${escapeHtml(sup.id)}" title="Send to Shopping">🛒</button>
                                <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(sup.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                            </div>
                        `).join("")}
                    </div>
                </section>
            </div>
        </div>
    `;
}

// ============================================================================
// MODALS (ASSIGNMENT, COURSE, SEMESTER MULTI-DAY CLASS, GRADE, GOAL)
// ============================================================================

function openAssignmentModal(existing = null, defaultKind = "homework") {
    const isEdit = Boolean(existing);
    const a = existing || { kind: defaultKind, title: "", subject: "", dueDate: getTodayISO(), profileId: state.activeProfileId || "all", notes: "" };
    openModal(isEdit ? "Edit School Item" : "Add Homework, Exam or Project", `
        <form id="sch-assign-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="kind" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${Object.entries(KIND_META).map(([k, m]) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${m.label}</option>`).join("")}</select>
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(a.profileId || "all", true)}</select>
            </div>
            <input name="title" required value="${escapeHtml(a.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Title">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="subject" value="${escapeHtml(a.subject || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Subject / Course">
                <input type="date" name="dueDate" value="${escapeHtml(a.dueDate || "")}" required class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Notes...">${escapeHtml(a.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save" : "Save Item"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-assign-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = { kind: fd.get("kind"), title: fd.get("title").trim(), subject: (fd.get("subject") || "").trim(), dueDate: fd.get("dueDate"), profileId: fd.get("profileId") || "all", notes: (fd.get("notes") || "").trim(), updatedAt: serverTimestamp() };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", a.id), payload);
                else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, completed: false, createdBy: state.userId, createdAt: serverTimestamp() });
                    await evaluateCustomRules("homework_added", { title: payload.title, profileId: payload.profileId }, showToast);
                }
                closeModal();
                showToast("Synced with My Day & Calendar!", "success");
            });
        }
    });
}

function openCourseModal(existing = null) {
    const isEdit = Boolean(existing);
    const c = existing || { title: "", courseCode: "", credits: 3, term: "Spring 2027", startDate: "", endDate: "", instructor: "", instructorEmail: "", officeHours: "", location: "", syllabusUrl: "", profileId: state.activeProfileId || "all" };
    openModal(isEdit ? "Edit Course" : "Add Course", `
        <form id="sch-course-form" class="space-y-3">
            <div class="grid grid-cols-3 gap-2">
                <input name="courseCode" value="${escapeHtml(c.courseCode || "")}" class="app-input px-3 py-2 rounded-2xl text-xs font-mono" placeholder="BIO 201">
                <input name="title" required value="${escapeHtml(c.title || "")}" class="app-input col-span-2 px-3 py-2 rounded-2xl text-sm" placeholder="Course Name">
            </div>
            <div class="grid grid-cols-3 gap-2">
                <input name="term" value="${escapeHtml(c.term || "Spring 2027")}" class="app-input col-span-2 px-3 py-2 rounded-2xl text-xs" placeholder="Semester / Term">
                <input type="number" step="0.5" name="credits" value="${escapeHtml(String(c.credits || 3))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Credits">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div><label class="block text-[10.5px] muted-text mb-1">Semester Start</label><input type="date" name="startDate" value="${escapeHtml(c.startDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs"></div>
                <div><label class="block text-[10.5px] muted-text mb-1">Semester End</label><input type="date" name="endDate" value="${escapeHtml(c.endDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs"></div>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="instructor" value="${escapeHtml(c.instructor || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Professor">
                <input type="email" name="instructorEmail" value="${escapeHtml(c.instructorEmail || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Professor Email">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="officeHours" value="${escapeHtml(c.officeHours || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Office Hours">
                <input name="location" value="${escapeHtml(c.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Room / Zoom Link">
            </div>
            <input type="url" name="syllabusUrl" value="${escapeHtml(c.syllabusUrl || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Syllabus URL">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(c.profileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-course-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save" : "Add Course"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-course-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-course-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = { kind: "course", title: fd.get("title").trim(), courseCode: (fd.get("courseCode") || "").trim(), credits: Number(fd.get("credits")) || 3, term: (fd.get("term") || "Current Term").trim(), startDate: fd.get("startDate") || "", endDate: fd.get("endDate") || "", instructor: (fd.get("instructor") || "").trim(), instructorEmail: (fd.get("instructorEmail") || "").trim(), officeHours: (fd.get("officeHours") || "").trim(), location: (fd.get("location") || "").trim(), syllabusUrl: (fd.get("syllabusUrl") || "").trim(), profileId: fd.get("profileId") || "all", updatedAt: serverTimestamp() };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", c.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Course saved!", "success");
            });
        }
    });
}

function openSchoolScheduleModal(defaultType = "class", existing = null) {
    const isEdit = Boolean(existing);
    const s = existing || { scheduleType: defaultType, profileId: state.activeProfileId || "all", title: "", daysOfWeek: ["Monday", "Wednesday"], startTime: "09:00", endTime: "10:15", startDate: "", endDate: "", location: "" };
    const pickedDays = new Set(getScheduleDaysList(s));

    openModal(isEdit ? "Edit Class / Club" : "Add Semester Class / Multi-Day Block", `
        <form id="sch-sched-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="scheduleType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${Object.entries(SCHOOL_SCHEDULE_META).map(([k, m]) => `<option value="${k}" ${s.scheduleType === k ? "selected" : ""}>${m.label}</option>`).join("")}</select>
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(s.profileId || "all", true)}</select>
            </div>
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Math, Architecture Studio, Soccer Practice">
            <div>
                <p class="text-[11px] font-semibold muted-text mb-1.5">Days of Week (Multi-Select)</p>
                <div class="flex flex-wrap gap-1.5">
                    ${WEEKDAYS.map((d) => `<button type="button" data-sch-day="${d}" class="px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}">${WEEKDAY_SHORT[d]}</button>`).join("")}
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div><label class="block text-[10.5px] muted-text mb-1">Start Time</label><input type="time" name="startTime" value="${escapeHtml(s.startTime || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs"></div>
                <div><label class="block text-[10.5px] muted-text mb-1">End Time</label><input type="time" name="endTime" value="${escapeHtml(s.endTime || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs"></div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div><label class="block text-[10.5px] muted-text mb-1">Semester Start (Optional)</label><input type="date" name="startDate" value="${escapeHtml(s.startDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs"></div>
                <div><label class="block text-[10.5px] muted-text mb-1">Semester End (Optional)</label><input type="date" name="endDate" value="${escapeHtml(s.endDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs"></div>
            </div>
            <input name="location" value="${escapeHtml(s.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Room, Building, or Zoom Link">
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-sched-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save" : "Save Block"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-sch-day]").forEach((btn) => btn.addEventListener("click", () => {
                const d = btn.dataset.schDay;
                if (pickedDays.has(d)) pickedDays.delete(d);
                else pickedDays.add(d);
                btn.className = `px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}`;
            }));
            bodyEl.querySelector("#sch-sched-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const daysArr = Array.from(pickedDays);
                const payload = { kind: "schedule", scheduleType: fd.get("scheduleType"), meetingScope: "school", profileId: fd.get("profileId") || "all", title: fd.get("title").trim(), dayOfWeek: daysArr[0] || "Monday", daysOfWeek: daysArr.length > 0 ? daysArr : ["Monday"], startTime: fd.get("startTime") || "", endTime: fd.get("endTime") || "", startDate: fd.get("startDate") || "", endDate: fd.get("endDate") || "", location: (fd.get("location") || "").trim(), dueDate: "", updatedAt: serverTimestamp() };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", s.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Semester schedule synced to My Day & Calendar!", "success");
            });
        }
    });
}

function openGradeModal(existing = null, levelId = "secondary") {
    const isEdit = Boolean(existing);
    const isPreschool = levelId === "preschool";
    const isElementary = levelId === "elementary";
    const g = existing || { subject: "", assignmentName: "", score: isElementary ? 85 : "", stars: 3, credits: 1, courseLevel: "regular", term: "Spring 2027", profileId: state.activeProfileId || "all" };
    openModal(isPreschool ? "Add Skill" : isEdit ? "Edit Grade" : "Log Grade", `
        <form id="sch-grade-form" class="space-y-3">
            <input name="subject" required value="${escapeHtml(g.subject || g.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Subject / Skill">
            ${!isPreschool ? `<input name="assignmentName" value="${escapeHtml(g.assignmentName || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Exam / Term (optional)">` : ""}
            ${isPreschool ? `<input type="number" name="stars" min="1" max="5" value="${Number(g.stars) || 3}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">` : isElementary ? `
                <select name="score" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${ELEMENTARY_RUBRICS.map((r) => `<option value="${r.score}" ${getRubricForScore(g.score).id === r.id ? "selected" : ""}>${r.icon} ${r.label}</option>`).join("")}</select>
            ` : `
                <div class="grid grid-cols-3 gap-2">
                    <input type="number" name="score" min="0" max="115" step="0.1" required value="${escapeHtml(String(g.score ?? ""))}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Score %">
                    <input type="number" name="credits" min="0.5" max="6" step="0.5" value="${escapeHtml(String(g.credits || 1))}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Credits">
                    <input name="term" value="${escapeHtml(g.term || "Spring 2027")}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Term">
                </div>
                <select name="courseLevel" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${COURSE_LEVELS.map((l) => `<option value="${l.id}" ${(g.courseLevel || "regular") === l.id ? "selected" : ""}>${escapeHtml(l.label)}</option>`).join("")}</select>
            `}
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(g.profileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-grade-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-grade-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-grade-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const stars = isPreschool ? Math.min(5, Math.max(1, Number(fd.get("stars")) || 3)) : (Number(g.stars) || 0);
                const payload = { kind: "grade", title: fd.get("subject").trim(), subject: fd.get("subject").trim(), assignmentName: (fd.get("assignmentName") || "").trim(), score: isPreschool ? stars * 20 : (Number(fd.get("score")) || 0), stars, credits: Number(fd.get("credits")) || 1, courseLevel: fd.get("courseLevel") || "regular", term: (fd.get("term") || "Current Term").trim(), profileId: fd.get("profileId") || "all", updatedAt: serverTimestamp() };
                if (isEdit) await updateDoc(householdDocRef(state.householdId, "schoolWork", g.id), payload);
                else await addDoc(householdCol(state.householdId, "schoolWork"), { ...payload, createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Saved!", "success");
            });
        }
    });
}

function openLearningGoalModal() {
    openModal("New Academic / Study Goal", `
        <form id="sch-lgoal-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Earn an A in Geometry, Finish term paper early">
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-lgoal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Goal</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-lgoal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-lgoal-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "learning_goal", title: new FormData(e.target).get("title").trim(), progress: 0, completed: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Goal saved!", "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindSchoolEvents(container, navigate, { activeLevelId, activeLevelOpt, focusedProfile, analytics, gradeItems, courseItems }) {
    const defKind = activeLevelId === "preschool" ? "skill" : "homework";

    container.querySelector("#sch-add-assign-btn")?.addEventListener("click", () => openAssignmentModal(null, defKind));
    container.querySelector("#sch-ov-add-assign-btn")?.addEventListener("click", () => openAssignmentModal(null, defKind));
    container.querySelector("#sch-add-course-btn")?.addEventListener("click", () => openCourseModal(null));
    container.querySelector("#sch-tab-add-course-btn")?.addEventListener("click", () => openCourseModal(null));
    container.querySelector("#sch-add-sched-btn")?.addEventListener("click", () => openSchoolScheduleModal("class", null));
    container.querySelector("#sch-ov-add-class-btn")?.addEventListener("click", () => openSchoolScheduleModal("class", null));
    container.querySelector("#sch-tab-add-sched-btn")?.addEventListener("click", () => openSchoolScheduleModal("class", null));
    container.querySelector("#sch-add-meeting-btn")?.addEventListener("click", () => openSchoolScheduleModal("meeting", null));
    container.querySelector("#sch-add-grade-btn")?.addEventListener("click", () => openGradeModal(null, activeLevelId));
    container.querySelector("#sch-add-lgoal-btn")?.addEventListener("click", () => openLearningGoalModal());

    container.querySelector("#sch-summary-pdf-btn")?.addEventListener("click", () => {
        exportSchoolSummaryPdf(focusedProfile?.name || "Student", activeLevelOpt.label, analytics, gradeItems, courseItems);
    });

    // Stage & Profile Switching
    container.querySelectorAll("[data-sch-level]").forEach((btn) => btn.addEventListener("click", () => {
        levelPreviewOverride = btn.dataset.schLevel || "";
        renderSchool(container, navigate, { animate: false });
    }));
    container.querySelector("#sch-save-level-btn")?.addEventListener("click", async () => {
        if (!focusedProfile || !state.householdId || !levelPreviewOverride) return;
        const suggested = (SCHOOL_GRADE_SUGGESTIONS[levelPreviewOverride] || [])[0] || "";
        await updateDoc(householdDocRef(state.householdId, "profiles", focusedProfile.id), { schoolLevel: levelPreviewOverride, schoolGrade: focusedProfile.schoolGrade || suggested, updatedAt: serverTimestamp() });
        levelPreviewOverride = "";
        showToast(`Saved stage to ${focusedProfile.name}'s profile!`, "success");
    });
    container.querySelectorAll("[data-sch-profile]").forEach((btn) => btn.addEventListener("click", () => {
        levelPreviewOverride = "";
        setActiveProfile(btn.dataset.schProfile);
    }));
    container.querySelector("#sch-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllSchoolTabs = !showAllSchoolTabs;
        renderSchool(container, navigate, { animate: false });
    });
    container.querySelectorAll("[data-sch-tab], [data-sch-tab-jump]").forEach((btn) => btn.addEventListener("click", () => {
        activeSchoolTab = btn.dataset.schTab || btn.dataset.schTabJump || "overview";
        renderSchool(container, navigate, { animate: false });
    }));

    container.querySelectorAll("[data-sch-kind]").forEach((btn) => btn.addEventListener("click", () => { assignmentKindFilter = btn.dataset.schKind; renderSchool(container, navigate, { animate: false }); }));
    container.querySelector("#sch-show-completed")?.addEventListener("change", (e) => { showCompletedSchool = e.target.checked; renderSchool(container, navigate, { animate: false }); });
    container.querySelector("#sch-grade-term-filter")?.addEventListener("change", (e) => { gradeTermFilter = e.target.value || "all"; renderSchool(container, navigate, { animate: false }); });

    container.querySelector("#sch-load-skills-btn")?.addEventListener("click", async () => {
        if (!state.householdId) return;
        for (const sk of PRESCHOOL_SKILLS_TEMPLATE) {
            await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "grade", title: `${sk.icon} ${sk.title}`, subject: `${sk.icon} ${sk.title}`, stars: 3, score: 60, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
        }
        showToast("Starter skills added! 🌟", "success");
    });

    // Final Calc
    const syncFinalCalc = () => {
        finalCalcCurrent = container.querySelector("#sch-final-cur")?.value ?? finalCalcCurrent;
        finalCalcWeight = container.querySelector("#sch-final-wt")?.value ?? finalCalcWeight;
        finalCalcTarget = container.querySelector("#sch-final-tgt")?.value ?? finalCalcTarget;
        const out = container.querySelector("#sch-final-result");
        if (!out) return;
        const res = calculateFinalNeeded(finalCalcCurrent, finalCalcWeight, finalCalcTarget);
        out.innerHTML = res.valid ? `<span class="font-display text-2xl font-extrabold text-indigo-600 dark:text-indigo-300">${res.needed}%</span><p class="text-xs font-semibold">${escapeHtml(res.note)}</p>` : `<p class="text-xs text-rose-500">${escapeHtml(res.message)}</p>`;
    };
    ["#sch-final-cur", "#sch-final-wt", "#sch-final-tgt"].forEach((s) => container.querySelector(s)?.addEventListener("input", syncFinalCalc));

    // Shared CRUD
    container.querySelectorAll(".sch-toggle-cb").forEach((cb) => cb.addEventListener("change", async (e) => {
        if (!state.householdId) return;
        await updateDoc(householdDocRef(state.householdId, "schoolWork", cb.dataset.schId), { completed: cb.checked });
        if (cb.checked) {
            const rect = e.target.getBoundingClientRect();
            createSparkleAnimation(rect.left + 8, rect.top + 8);
            showToast("Awesome work! ⭐", "success");
        }
    }));
    container.querySelectorAll(".sch-edit-assign-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openAssignmentModal(it); }));
    container.querySelectorAll(".sch-edit-course-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openCourseModal(it); }));
    container.querySelectorAll(".sch-edit-sched-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openSchoolScheduleModal(it.scheduleType || "class", it); }));
    container.querySelectorAll(".sch-edit-grade-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openGradeModal(it, activeLevelId); }));
    container.querySelectorAll("[data-sch-skill-star]").forEach((btn) => btn.addEventListener("click", async () => { if (!state.householdId) return; const n = Number(btn.dataset.schSkillStar) || 1; await updateDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId), { stars: n, score: n * 20 }); }));
    container.querySelectorAll(".sch-supply-shop-btn").forEach((btn) => btn.addEventListener("click", async () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (!it) return; const ok = await syncLowStockToGrocery({ name: it.title, category: "School Supplies" }); showToast(ok ? `Sent "${it.title}" to Shopping!` : "Already in Shopping.", "success"); }));
    container.querySelectorAll(".sch-del-btn").forEach((btn) => btn.addEventListener("click", async () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); const ok = await confirmDeleteModal({ title: "Delete item?", itemName: it?.title || "Item" }); if (!ok || !state.householdId) return; await deleteDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId)); showToast("Removed.", "info"); }));
    container.querySelectorAll(".sch-lgoal-slider").forEach((sl) => sl.addEventListener("change", async () => { if (!state.householdId) return; const val = Number(sl.value) || 0; await updateDoc(householdDocRef(state.householdId, "schoolWork", sl.dataset.schId), { progress: val, completed: val >= 100 }); }));
    container.querySelector("#sch-supply-form")?.addEventListener("submit", async (e) => { e.preventDefault(); if (!state.householdId) return; const title = new FormData(e.target).get("title").trim(); if (!title) return; await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "supply", title, profileId: state.activeProfileId || "all", completed: false, createdBy: state.userId, createdAt: serverTimestamp() }); e.target.reset(); });

    // Pomodoro Timer
    const syncTimerDOM = () => {
        const clk = container.querySelector("#sch-timer-clock");
        const btn = container.querySelector("#sch-timer-toggle");
        if (clk) clk.textContent = fmtMMSS(studySecondsLeft);
        if (btn) btn.textContent = studyRunning ? "⏸ Pause" : "▶ Start Focus";
    };
    container.querySelectorAll("[data-sch-pomo]").forEach((btn) => btn.addEventListener("click", () => { cleanupSchoolTimers(); const [f, b] = btn.dataset.schPomo.split("-").map(Number); studyFocusMins = f; studyBreakMins = b; studyMode = "focus"; studySecondsLeft = f * 60; renderSchool(container, navigate, { animate: false }); }));
    container.querySelector("#sch-timer-toggle")?.addEventListener("click", () => {
        if (studyRunning) { cleanupSchoolTimers(); renderSchool(container, navigate, { animate: false }); }
        else {
            studyRunning = true;
            syncTimerDOM();
            studyTimerInterval = setInterval(() => {
                studySecondsLeft--;
                if (studySecondsLeft <= 0) {
                    cleanupSchoolTimers();
                    if (studyMode === "focus") { completedFocusSessions++; studyMode = "break"; studySecondsLeft = studyBreakMins * 60; }
                    else { studyMode = "focus"; studySecondsLeft = studyFocusMins * 60; }
                    renderSchool(container, navigate, { animate: false });
                    return;
                }
                syncTimerDOM();
            }, 1000);
        }
    });
    container.querySelector("#sch-timer-reset")?.addEventListener("click", () => { cleanupSchoolTimers(); studyMode = "focus"; studySecondsLeft = studyFocusMins * 60; renderSchool(container, navigate, { animate: false }); });
}
