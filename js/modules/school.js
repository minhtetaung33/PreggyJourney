// ============================================================================
// NestKnot — School & Learning Specialist Studio (Standalone)
// Exports: renderSchool(container, navigate, options), cleanupSchoolTimers()
// Age/Grade/College-Adaptive • Animated Study Buddy • Activity Idea Bank
// Flip-Card Deck • Final Grade Calculator • Weighted GPA • Course Hub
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
let activeSchoolTab = "assignments"; // 'assignments' | 'schedule' | 'grades' | 'reading' | 'study'
let assignmentKindFilter = "all";    // 'all' | 'homework' | 'exam' | 'project' | 'skill'
let showCompletedSchool = true;
let showAllSchoolTabs = false;
let levelPreviewOverride = "";       // Optional quick preview when viewing All Household
let activityFilterCat = "all";
let gradeTermFilter = "all";

// --- Final Grade Calculator State (College & Secondary) ---
let finalCalcCurrent = "88";
let finalCalcWeight = "30";
let finalCalcTarget = "90";

// --- Flashcard Flip Deck State ---
let flashSubjectFilter = "all";
let flashCardIdx = 0;
let flashIsFlipped = false;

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
    homework: { label: "Homework / Task", kwIcon: "school",   badge: "bg-blue-500/15 text-blue-600 dark:text-blue-300" },
    exam:     { label: "Exam / Quiz",     kwIcon: "notes",    badge: "bg-rose-500/15 text-rose-600 dark:text-rose-300" },
    project:  { label: "Project / Paper", kwIcon: "goals",    badge: "bg-purple-500/15 text-purple-600 dark:text-purple-300" },
    skill:    { label: "Play / Activity", kwIcon: "sparkles", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300" }
};

const SCHOOL_SCHEDULE_META = {
    class:           { label: "Class / Lecture",          kwIcon: "school",   color: "#3b82f6" },
    extracurricular: { label: "Club / Sport / Lesson",    kwIcon: "goals",    color: "#f59e0b" },
    meeting:         { label: "Conference / Office Hrs",  kwIcon: "family",   color: "#ec4899" }
};

const COURSE_LEVELS = [
    { id: "regular", label: "Standard (4.0)",      boost: 0.0 },
    { id: "honors",  label: "Honors (+0.5)",       boost: 0.5 },
    { id: "ap_ib",   label: "AP / IB / DE (+1.0)", boost: 1.0 }
];

const ELEMENTARY_RUBRICS = [
    { id: "exceeding", label: "Exceeding", icon: "🌟", score: 95, cls: "bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-400/45" },
    { id: "meeting",   label: "Meeting",   icon: "😊", score: 85, cls: "bg-sky-500/18 text-sky-700 dark:text-sky-300 border-sky-400/45" },
    { id: "growing",   label: "Growing",   icon: "🌱", score: 75, cls: "bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-400/45" },
    { id: "practice",  label: "Practicing",icon: "💪", score: 65, cls: "bg-pink-500/18 text-pink-600 dark:text-pink-300 border-pink-400/45" }
];

// Curated Offline Activity Ideas (Zero AI)
const AGE_ACTIVITY_IDEAS = {
    preschool: [
        { cat: "Sensory", title: "Color Treasure Hunt", mins: "15m", emoji: "🌈", desc: "Find 3 soft red, yellow, and blue toys around the room and sort them into bowls." },
        { cat: "Craft",   title: "Paper Plate Animal Mask", mins: "20m", emoji: "🦁", desc: "Use crayons, safe glue, and scrap paper ears to make a friendly jungle mask." },
        { cat: "Story",   title: "Puppet Show Retell", mins: "15m", emoji: "🧸", desc: "Use socks or plushies to act out your favorite bedtime picture book." },
        { cat: "Math",    title: "Snack Counting Train", mins: "10m", emoji: "🚂", desc: "Line up crackers or berries by size and count out loud from 1 to 10." },
        { cat: "Outdoor", title: "Leaf & Petal Walk", mins: "20m", emoji: "🍃", desc: "Collect 5 different leaves or flowers and notice big vs. tiny shapes." },
        { cat: "Music",   title: "Freeze Dance Letters", mins: "10m", emoji: "🎵", desc: "Dance to happy music and freeze while shouting a letter sound when paused!" }
    ],
    elementary: [
        { cat: "STEM",     title: "Paper Airplane Distance Lab", mins: "25m", emoji: "✈️", desc: "Fold 3 wing styles, measure flights with a tape, and chart which glides farthest." },
        { cat: "Reading",  title: "Cozy Blanket Fort Read", mins: "20m", emoji: "⛺", desc: "Build a pillow fort and read 1 chapter aloud with funny character voices." },
        { cat: "Math",     title: "Kitchen Fraction Chef", mins: "20m", emoji: "🧁", desc: "Practice halves, thirds, and quarters while measuring oats, fruit, or water." },
        { cat: "Creative", title: "Comic Strip Storyboard", mins: "25m", emoji: "🎨", desc: "Draw a 4-panel comic summarizing today's reading or science topic." },
        { cat: "Outdoor",  title: "Backyard Nature Sketch", mins: "20m", emoji: "🦋", desc: "Pick one bug, tree, or cloud and sketch it with 3 fun observation notes." },
        { cat: "Vocab",    title: "Spelling Rainbow Write", mins: "15m", emoji: "✨", desc: "Write each spelling word 3 times in different colors to boost visual memory." }
    ],
    secondary: [
        { cat: "Recall",  title: "Feynman Teach-Back", mins: "20m", emoji: "🧠", desc: "Explain a tricky chapter out loud in 3 simple sentences without checking notes." },
        { cat: "Recall",  title: "Blurting Brain Dump", mins: "15m", emoji: "📝", desc: "Set a 5-min timer, write everything you recall about a topic, then fill gaps in a second color." },
        { cat: "Exam",    title: "Timed Mini-Quiz Drill", mins: "25m", emoji: "⏱️", desc: "Solve 5 practice problems under exam timing, then mark the exact step that slowed you down." },
        { cat: "Writing", title: "Essay Outline Sprint", mins: "20m", emoji: "📚", desc: "Draft a sharp thesis + 3 topic sentences with one piece of evidence each." },
        { cat: "Break",   title: "Reset Walk & Hydration", mins: "15m", emoji: "🚶", desc: "Step away from screens after a 50-minute block to lock in memory retention." }
    ],
    college: [
        { cat: "Recall",  title: "Active Recall Question Map", mins: "30m", emoji: "🎓", desc: "Turn lecture headings into exam-style questions and test yourself before re-reading slides." },
        { cat: "Exam",    title: "Past-Paper Simulation", mins: "50m", emoji: "📊", desc: "Run a closed-notes sprint on old problem sets and log error patterns for office hours." },
        { cat: "Writing", title: "Citation & Source Sprint", mins: "25m", emoji: "🔖", desc: "Gather 3 peer-reviewed sources, paste DOI links into Reading notes, and draft key quotes." },
        { cat: "Focus",   title: "Weekly Syllabus Check-In", mins: "15m", emoji: "📅", desc: "Sync next week's lab, paper, and exam weights so nothing sneaks up before midterms." },
        { cat: "Break",   title: "Campus Reset & Stretch", mins: "10m", emoji: "☕", desc: "Refill water, do neck/wrist stretches, and clear one distracting browser tab group." }
    ]
};

// Curated Offline Starter Books by Level
const STARTER_BOOKS_BY_LEVEL = {
    preschool: [
        { title: "Goodnight Moon", author: "Margaret Wise Brown", totalPages: 32, genre: "Picture Book" },
        { title: "The Very Hungry Caterpillar", author: "Eric Carle", totalPages: 26, genre: "Counting & Nature" },
        { title: "Brown Bear, Brown Bear, What Do You See?", author: "Bill Martin Jr.", totalPages: 28, genre: "Colors & Animals" }
    ],
    elementary: [
        { title: "Charlotte's Web", author: "E.B. White", totalPages: 184, genre: "Classic Fiction" },
        { title: "The Magic Tree House: Dinosaurs Before Dark", author: "Mary Pope Osborne", totalPages: 68, genre: "Adventure" },
        { title: "Dog Man", author: "Dav Pilkey", totalPages: 240, genre: "Graphic Novel" }
    ],
    secondary: [
        { title: "Percy Jackson: The Lightning Thief", author: "Rick Riordan", totalPages: 377, genre: "Fantasy" },
        { title: "The Giver", author: "Lois Lowry", totalPages: 240, genre: "Sci-Fi / Classic" },
        { title: "Atomic Habits (Teen Summary Notes)", author: "James Clear", totalPages: 320, genre: "Study & Habits" }
    ],
    college: [
        { title: "Make It Stick: The Science of Successful Learning", author: "Peter C. Brown", totalPages: 336, genre: "Study Science" },
        { title: "Deep Work", author: "Cal Newport", totalPages: 296, genre: "Focus & Productivity" },
        { title: "Writing That Works", author: "Kenneth Roman", totalPages: 224, genre: "Academic Writing" }
    ]
};

// Curated Starter Flashcards by Level
const STARTER_FLASHCARDS_BY_LEVEL = {
    preschool: [
        { subject: "Colors", front: "Red + Yellow = ?", back: "Orange! 🧡" },
        { subject: "Letters", front: "What sound does 'S' make?", back: "Ssss like a smiling snake! 🐍" },
        { subject: "Numbers", front: "Count the fingers on one hand!", back: "1, 2, 3, 4, 5! ✋" }
    ],
    elementary: [
        { subject: "Math", front: "7 × 8 = ?", back: "56! (Tip: 5-6-7-8)" },
        { subject: "Science", front: "What do plants need for photosynthesis?", back: "Sunlight, water, and carbon dioxide 🌱" },
        { subject: "Grammar", front: "What is a noun?", back: "A person, place, thing, or idea!" }
    ],
    secondary: [
        { subject: "Biology", front: "Powerhouse of the cell?", back: "Mitochondria — generates ATP energy!" },
        { subject: "Algebra", front: "Slope-intercept form?", back: "y = mx + b (m = slope, b = y-intercept)" },
        { subject: "History", front: "Why use active recall over re-reading?", back: "Retrieving info strengthens long-term memory pathways!" }
    ],
    college: [
        { subject: "Study Skills", front: "What is spaced repetition?", back: "Reviewing material at expanding intervals right before forgetting." },
        { subject: "Statistics", front: "What does a p-value < 0.05 indicate?", back: "Statistically significant evidence against the null hypothesis (under standard α = 0.05)." },
        { subject: "Writing", front: "Key parts of a strong thesis?", back: "Specific claim + reasoning/scope + debatable point." }
    ]
};

const PRESCHOOL_SKILLS_TEMPLATE = [
    { title: "ABCs & Letter Sounds", icon: "🔤" },
    { title: "Counting 1–20",         icon: "🔢" },
    { title: "Colors & Shapes",       icon: "🎨" },
    { title: "Fine Motor & Drawing",  icon: "✂️" },
    { title: "Sharing & Kindness",    icon: "💛" },
    { title: "Listening & Storytime", icon: "📖" }
];

// ============================================================================
// HELPERS: CLASSIFICATION, GPA, RUBRICS, STARS & STUDY BUDDY
// ============================================================================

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
    if (["homework", "exam", "project", "skill", "grade", "reading", "supply", "learning_goal", "course", "flashcard"].includes(item.kind)) {
        return true;
    }
    return isSchoolScheduleBlock(item);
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
    const needed = (d - c * (1 - wf)) / wf;
    const rounded = Math.round(needed * 10) / 10;
    let note = "";
    if (rounded <= 0) note = "You've already locked in that target grade! 🎉";
    else if (rounded <= 70) note = "Comfortable cushion — steady review keeps you golden! ✨";
    else if (rounded <= 90) note = "Totally doable! Run 2–3 active recall sessions this week. 💪";
    else if (rounded <= 100) note = "High target — focus on highest-weight topics & past papers! 🔥";
    else note = "Above 100% — check if extra credit or a realistic step down fits best.";
    return { valid: true, needed: rounded, note };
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

function renderKawaiiStudyBuddy(levelId = "elementary", running = false) {
    const accentByLevel = {
        preschool:  { a: "#fde047", b: "#fb7185", hat: "sprout" },
        elementary: { a: "#38bdf8", b: "#a855f7", hat: "ribbon" },
        secondary:  { a: "#818cf8", b: "#ec4899", hat: "headphones" },
        college:    { a: "#6366f1", b: "#14b8a6", hat: "grad" }
    };
    const theme = accentByLevel[levelId] || accentByLevel.elementary;

    const hatSvg = theme.hat === "grad"
        ? `
            <polygon points="32,8 56,16 32,24 8,16" fill="#1e293b" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M20 19 L20 26 Q32 30 44 26 L44 19" fill="#334155"/>
            <line x1="52" y1="17" x2="54" y2="28" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
            <circle cx="54" cy="29" r="2.2" fill="#fde047"/>
        `
        : theme.hat === "headphones"
            ? `
                <path d="M12 34 C12 14 52 14 52 34" fill="none" stroke="#ec4899" stroke-width="4" stroke-linecap="round"/>
                <rect x="7" y="29" width="7" height="13" rx="3.5" fill="#f472b6" stroke="#ffffff" stroke-width="1.4"/>
                <rect x="50" y="29" width="7" height="13" rx="3.5" fill="#f472b6" stroke="#ffffff" stroke-width="1.4"/>
            `
            : theme.hat === "sprout"
                ? `
                    <path d="M32 18 Q25 9 18 13 Q22 20 32 18 Z" fill="#4ade80" stroke="#15803d" stroke-width="1.3"/>
                    <path d="M32 18 Q39 8 46 13 Q42 20 32 18 Z" fill="#86efac" stroke="#15803d" stroke-width="1.3"/>
                `
                : `
                    <path d="M23 16 Q32 8 41 16 Q36 22 32 18 Q28 22 23 16 Z" fill="#fde047" stroke="#ffffff" stroke-width="1.4"/>
                    <circle cx="32" cy="15.5" r="2.6" fill="#fb7185"/>
                `;

    return `
        <svg viewBox="0 0 64 64" class="w-12 h-12 sm:w-14 sm:h-14 overflow-visible flex-shrink-0 ${running ? "sch-buddy-bounce" : "sch-buddy-float"}" aria-hidden="true">
            <defs>
                <linearGradient id="schBuddyGrad_${escapeHtml(levelId)}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${theme.a}"/>
                    <stop offset="100%" stop-color="${theme.b}"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="59" rx="16" ry="3.6" fill="rgba(15,23,42,0.16)"/>
            <rect x="13" y="18" width="38" height="36" rx="17" fill="url(#schBuddyGrad_${escapeHtml(levelId)})" stroke="#ffffff" stroke-width="2.4"/>
            <ellipse cx="24" cy="26" rx="7" ry="2.8" fill="rgba(255,255,255,0.45)" transform="rotate(-18 24 26)"/>
            ${hatSvg}
            ${running ? `
                <path d="M22.5 36 Q25 32.5 27.5 36" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
                <path d="M36.5 36 Q39 32.5 41.5 36" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
            ` : `
                <circle cx="25" cy="36" r="3" fill="#1e1b4b"/>
                <circle cx="39" cy="36" r="3" fill="#1e1b4b"/>
                <circle cx="26" cy="34.8" r="1.1" fill="#ffffff"/>
                <circle cx="40" cy="34.8" r="1.1" fill="#ffffff"/>
            `}
            <ellipse cx="20.5" cy="41.5" rx="3" ry="1.7" fill="#fb7185" opacity="0.62"/>
            <ellipse cx="43.5" cy="41.5" rx="3" ry="1.7" fill="#fb7185" opacity="0.62"/>
            <path d="M28.5 41.5 Q32 45.5 35.5 41.5" fill="none" stroke="#1e1b4b" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M56 14 L57.5 10 L59 14 L63 15.5 L59 17 L57.5 21 L56 17 L52 15.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

export function cleanupSchoolTimers() {
    if (studyTimerInterval) {
        clearInterval(studyTimerInterval);
        studyTimerInterval = null;
        studyRunning = false;
    }
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderSchool(container, navigate, { animate = true } = {}) {
    if (!container) return;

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

    // Handle exact deep-link jumps from Alerts, Search, My Day & Calendar
    const deepLink = consumePendingDeepLink("school");
    if (deepLink) {
        const sub = deepLink.subtab || "";
        if (["homework", "exam", "project", "skill", "assignments"].includes(sub)) {
            activeSchoolTab = "assignments";
            assignmentKindFilter = "all";
            showCompletedSchool = true;
        } else if (["schedule", "class", "extracurricular", "meeting", "course"].includes(sub)) {
            activeSchoolTab = "schedule";
        } else if (["grade", "grades"].includes(sub)) {
            activeSchoolTab = "grades";
        } else if (["reading", "book"].includes(sub)) {
            activeSchoolTab = "reading";
        } else if (["supply", "learning_goal", "flashcard", "study"].includes(sub)) {
            activeSchoolTab = "study";
        }
        if (!rawTrackers[activeSchoolTab]) {
            showAllSchoolTabs = true;
        }
    }

    const schoolTrackers = showAllSchoolTabs
        ? { assignments: true, schedule: true, grades: true, reading: true, study: true, hiddenTabCount: 0 }
        : rawTrackers;

    const tabOrder = ["assignments", "schedule", "grades", "reading", "study"];
    if (!schoolTrackers[activeSchoolTab]) {
        activeSchoolTab = tabOrder.find((t) => schoolTrackers[t]) || "assignments";
    }

    const allItems = filterByActiveProfile(state.schoolWork || []).filter(isSchoolRecord);
    const assignmentItems = allItems.filter((i) => ["homework", "exam", "project", "skill"].includes(i.kind));
    const scheduleItems = allItems.filter(isSchoolScheduleBlock);
    const courseItems = allItems.filter((i) => i.kind === "course");
    const gradeItems = allItems.filter((i) => i.kind === "grade");
    const readingItems = allItems.filter((i) => i.kind === "reading");
    const flashcardItems = allItems.filter((i) => i.kind === "flashcard");
    const supplyItems = allItems.filter((i) => i.kind === "supply");
    const learningGoals = allItems.filter((i) => i.kind === "learning_goal");

    const openAssignments = assignmentItems.filter((a) => !a.completed);
    const overdueCount = openAssignments.filter((a) => a.dueDate && (getDaysFromToday(a.dueDate) ?? 99) < 0).length;
    const completedAssignments = assignmentItems.filter((a) => a.completed).length;
    const finishedBooks = readingItems.filter((b) => b.completed).length;
    const masteredCards = flashcardItems.filter((c) => c.mastered).length;
    const totalStars = (completedAssignments * 2) + (finishedBooks * 5) + masteredCards + gradeItems.reduce((s, g) => s + (Number(g.stars) || 0), 0);

    const nextExam = assignmentItems
        .filter((a) => !a.completed && a.dueDate && (a.kind === "exam" || a.kind === "project") && (getDaysFromToday(a.dueDate) ?? -1) >= 0)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))[0] || null;
    const nextExamDays = nextExam?.dueDate ? getDaysFromToday(nextExam.dueDate) : null;

    const gpaInfo = calculateGPA(gradeItems);

    const studentProfiles = (state.profiles || []).filter((p) =>
        p.relationship !== "pet"
        && (
            (p.lifeStages || []).some((s) => ["preschool", "school_age", "teenager", "young_adult"].includes(s))
            || (p.enabledModules || []).some((m) => SCHOOL_TRACKER_IDS.includes(m))
            || Boolean(p.schoolLevel || p.schoolGrade)
        )
    );

    const bannerTint = isPreschool
        ? "linear-gradient(135deg, rgba(251,191,36,0.20), rgba(244,114,182,0.14), rgba(56,189,248,0.10))"
        : isElementary
            ? "linear-gradient(135deg, rgba(56,189,248,0.18), rgba(168,85,247,0.14), rgba(251,191,36,0.10))"
            : isSecondary
                ? "linear-gradient(135deg, rgba(99,102,241,0.18), rgba(236,72,153,0.12), rgba(14,165,233,0.10))"
                : "linear-gradient(135deg, rgba(79,70,229,0.18), rgba(20,184,166,0.14), rgba(56,189,248,0.10))";

    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <style>
            @keyframes schBuddyFloat {
                0%, 100% { transform: translateY(0px) rotate(-1deg); }
                50%      { transform: translateY(-4px) rotate(1.5deg); }
            }
            @keyframes schBuddyBounce {
                0%, 100% { transform: translateY(0px) scale(1); }
                50%      { transform: translateY(-5px) scale(1.06); }
            }
            .sch-buddy-float  { animation: schBuddyFloat 3.4s ease-in-out infinite; }
            .sch-buddy-bounce { animation: schBuddyBounce 0.95s ease-in-out infinite; }
            .sch-flashcard-scene { perspective: 1100px; }
            .sch-flashcard-inner {
                position: relative;
                width: 100%;
                min-height: 185px;
                transform-style: preserve-3d;
                transition: transform 0.55s cubic-bezier(0.34, 1.45, 0.64, 1);
                cursor: pointer;
            }
            .sch-flashcard-inner.is-flipped { transform: rotateY(180deg); }
            .sch-flashcard-face {
                position: absolute;
                inset: 0;
                backface-visibility: hidden;
                -webkit-backface-visibility: hidden;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                text-align: center;
                padding: 1.5rem;
                border-radius: 1.5rem;
            }
            .sch-flashcard-back { transform: rotateY(180deg); }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. AGE / GRADE / COLLEGE ADAPTIVE HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: ${bannerTint};">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                        ${renderKawaiiStudyBuddy(activeLevelId, studyRunning)}
                        <div class="min-w-0 space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-300">
                                    ${activeLevelOpt.icon} ${escapeHtml(activeLevelOpt.label)}
                                </span>
                                ${baseLevelMeta.gradeLabel ? `<span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(baseLevelMeta.gradeLabel)}</span>` : ""}
                                ${baseLevelMeta.schoolName ? `<span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full subtle-card truncate max-w-[180px]">🏫 ${escapeHtml(baseLevelMeta.schoolName)}</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">⇄ Synced to My Day &amp; Calendar</span>
                            </div>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s School Studio` : "School &amp; Learning Studio"}
                            </h1>
                            <p class="text-xs sm:text-sm muted-text">
                                ${isPreschool
                                    ? "Play-based early learning, sticker stars, storytime books & cozy sensory activities."
                                    : isElementary
                                        ? "Homework quests, spelling & math flip-cards, reading adventures & cheerful rubric badges."
                                        : isSecondary
                                            ? "Smart academic planner, Honors/AP weighted GPA, exam countdowns & active-recall flashcards."
                                            : "Course hub with syllabus links, final exam grade calculator, GPA simulator & research shelf."
                                }
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        ${isCollege ? `
                            <button type="button" id="sch-add-course-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Course</button>
                        ` : `
                            <button type="button" id="sch-add-sched-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Class / Club</button>
                        `}
                        <button type="button" id="sch-add-assign-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                            ${isPreschool ? "+ Play Activity" : isElementary ? "+ Homework Quest" : "+ Assignment / Exam"}
                        </button>
                    </div>
                </div>

                <!-- Level / Stage Quick Switcher (Tailors Preschool -> Elementary -> Middle/High -> College) -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mr-1">Stage View:</span>
                        ${SCHOOL_LEVEL_OPTIONS.map((opt) => `
                            <button
                                type="button"
                                data-sch-level="${opt.id}"
                                class="px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-all ${activeLevelId === opt.id ? "btn-primary shadow-sm" : "btn-secondary"}"
                                title="${escapeHtml(opt.ageHint)}"
                            >
                                <span>${opt.icon}</span>
                                <span>${escapeHtml(opt.shortLabel)}</span>
                            </button>
                        `).join("")}
                    </div>
                    ${focusedProfile && canEditProfile(focusedProfile) && levelPreviewOverride && levelPreviewOverride !== baseLevelMeta.id ? `
                        <button type="button" id="sch-save-level-btn" class="text-[11px] font-extrabold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:brightness-105 cursor-pointer">
                            Save "${escapeHtml(activeLevelOpt.shortLabel)}" to ${escapeHtml(focusedProfile.name)}
                        </button>
                    ` : ""}
                </div>
            </section>

            <!-- 2. STUDENT QUICK-SWITCH MONITOR BAR -->
            ${studentProfiles.length > 0 ? `
                <section class="surface-card rounded-2xl p-3 flex flex-wrap items-center gap-2 ${boxAnim}" style="--stagger-i: 1;">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text mr-1 inline-flex items-center gap-1">
                        ${renderKawaiiIcon("people", { size: "xs", animate: false })}
                        <span>Learner:</span>
                    </span>
                    <button type="button" data-sch-profile="all" class="px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${state.activeProfileId === "all" ? "app-pill" : "btn-secondary"}">
                        <span>All Students</span>
                    </button>
                    ${studentProfiles.map((p) => {
                        const lv = resolveSchoolLevel(p);
                        const pOpen = (state.schoolWork || []).filter((i) => i.profileId === p.id && !i.completed && ["homework", "exam", "project", "skill"].includes(i.kind)).length;
                        return `
                            <button type="button" data-sch-profile="${escapeHtml(p.id)}" class="pl-1.5 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${state.activeProfileId === p.id ? "app-pill" : "btn-secondary"}">
                                ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                <span>${lv.icon} ${escapeHtml(p.name)}</span>
                                ${pOpen > 0 ? `<span class="px-1.5 py-0.2 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-300 text-[10px]">${pOpen}</span>` : ""}
                            </button>
                        `;
                    }).join("")}
                </section>
            ` : ""}

            <!-- 3. 4 ADAPTIVE KPI BENTO ORBS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-sch-tab-jump="assignments" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isPreschool ? "Play Quests" : "Open Due"}</span>
                        ${overdueCount > 0 ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500">${overdueCount} late</span>` : `<span class="text-lg">📚</span>`}
                    </div>
                    <p class="font-display text-2xl font-extrabold">${openAssignments.length}</p>
                    <p class="text-[11px] muted-text">${completedAssignments} completed total</p>
                </button>

                ${(isPreschool || isElementary) ? `
                    <button type="button" data-sch-tab-jump="grades" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                        <div class="flex items-center justify-between">
                            <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Stars Earned</span>
                            <span class="text-lg">⭐</span>
                        </div>
                        <p class="font-display text-2xl font-extrabold text-amber-500">${totalStars}</p>
                        <p class="text-[11px] muted-text">${gradeItems.length} skill / rubric check${gradeItems.length === 1 ? "" : "s"}</p>
                    </button>
                ` : `
                    <button type="button" data-sch-tab-jump="grades" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                        <div class="flex items-center justify-between">
                            <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isSecondary ? "Weighted GPA" : "Semester GPA"}</span>
                            <span class="text-lg">🎓</span>
                        </div>
                        <p class="font-display text-2xl font-extrabold accent-gradient-text">${isSecondary ? (gpaInfo.weightedGpa ?? "--") : (gpaInfo.gpa ?? "--")}</p>
                        <p class="text-[11px] muted-text">${gpaInfo.avgPct !== null ? `${gpaInfo.avgPct}% avg • ${gpaInfo.totalCredits} cr` : "Log courses/grades"}</p>
                    </button>
                `}

                <button type="button" data-sch-tab-jump="reading" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isPreschool ? "Storybooks" : "Reading Shelf"}</span>
                        <span class="text-lg">📖</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold">${finishedBooks}/${readingItems.length}</p>
                    <p class="text-[11px] muted-text">${readingItems.reduce((s, b) => s + (Number(b.currentPages) || 0), 0)} pages read</p>
                </button>

                <button type="button" data-sch-tab-jump="${nextExam ? "assignments" : "study"}" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 5;">
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${nextExam ? "Next Exam / Proj" : "Flashcards"}</span>
                        <span class="text-lg">${nextExam ? "⏳" : "🃏"}</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold ${nextExamDays !== null && nextExamDays <= 3 ? "text-rose-500" : ""}">
                        ${nextExam ? (nextExamDays === 0 ? "Today!" : `${nextExamDays}d`) : `${masteredCards}/${flashcardItems.length}`}
                    </p>
                    <p class="text-[11px] muted-text truncate">${nextExam ? escapeHtml(nextExam.title) : "Mastered cards"}</p>
                </button>
            </section>

            <!-- 4. ADAPTIVE SUBTAB BAR -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${schoolTrackers.assignments ? `
                        <button type="button" data-sch-tab="assignments" class="subtab-btn inline-flex items-center gap-1.5 ${activeSchoolTab === "assignments" ? "active font-bold" : ""}">
                            <span>${isPreschool ? "🧸 Play & Quests" : isElementary ? "⭐ Quests & HW" : "📝 Assignments & Exams"} (${openAssignments.length})</span>
                        </button>
                    ` : ""}
                    ${schoolTrackers.schedule ? `
                        <button type="button" data-sch-tab="schedule" class="subtab-btn inline-flex items-center gap-1.5 ${activeSchoolTab === "schedule" ? "active font-bold" : ""}">
                            <span>${isCollege ? "🏛️ Courses & Schedule" : "📅 Classes & Clubs"} (${scheduleItems.length + courseItems.length})</span>
                        </button>
                    ` : ""}
                    ${schoolTrackers.grades ? `
                        <button type="button" data-sch-tab="grades" class="subtab-btn inline-flex items-center gap-1.5 ${activeSchoolTab === "grades" ? "active font-bold" : ""}">
                            <span>${isPreschool ? "🌟 Skill Stars" : isElementary ? "🏅 Report Card" : "🎓 Grades & GPA"}</span>
                        </button>
                    ` : ""}
                    ${schoolTrackers.reading ? `
                        <button type="button" data-sch-tab="reading" class="subtab-btn inline-flex items-center gap-1.5 ${activeSchoolTab === "reading" ? "active font-bold" : ""}">
                            <span>📖 ${isPreschool ? "Storytime" : "Reading"} (${readingItems.length})</span>
                        </button>
                    ` : ""}
                    ${schoolTrackers.study ? `
                        <button type="button" data-sch-tab="study" class="subtab-btn inline-flex items-center gap-1.5 ${activeSchoolTab === "study" ? "active font-bold" : ""}">
                            <span>🧠 Study, Cards &amp; Gear</span>
                        </button>
                    ` : ""}
                </div>

                ${(rawTrackers.hiddenTabCount > 0 || showAllSchoolTabs) ? `
                    <button type="button" id="sch-toggle-all-tabs-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                        ${showAllSchoolTabs ? "Profile Trackers" : `All Tabs (+${rawTrackers.hiddenTabCount})`}
                    </button>
                ` : ""}
            </div>

            <!-- 5. ACTIVE WORKSPACE -->
            <section id="school-workspace">
                ${activeSchoolTab === "assignments"
                    ? renderAssignmentsAndActivitiesTab(assignmentItems, activeLevelId)
                    : activeSchoolTab === "schedule"
                        ? renderCoursesAndScheduleTab(scheduleItems, courseItems, activeLevelId)
                        : activeSchoolTab === "grades"
                            ? renderGradesAndSkillsTab(gradeItems, activeLevelId)
                            : activeSchoolTab === "reading"
                                ? renderReadingShelfTab(readingItems, activeLevelId)
                                : renderStudyCardsAndSuppliesTab(flashcardItems, learningGoals, supplyItems, activeLevelId)
                }
            </section>
        </div>
    `;

    bindSchoolEvents(container, navigate, { activeLevelId, focusedProfile, flashcardItems });

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-school-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// TAB 1: ASSIGNMENTS / PLAY QUESTS + EXAM COUNTDOWNS + OFFLINE ACTIVITY BANK
// ============================================================================

function renderAssignmentsAndActivitiesTab(items, levelId) {
    const isPreschool = levelId === "preschool";
    const isElementary = levelId === "elementary";
    const ideas = AGE_ACTIVITY_IDEAS[levelId] || AGE_ACTIVITY_IDEAS.elementary;
    const ideaCats = ["all", ...Array.from(new Set(ideas.map((i) => i.cat)))];
    const shownIdeas = activityFilterCat === "all" ? ideas : ideas.filter((i) => i.cat === activityFilterCat);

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
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                        <span>⏳</span>
                        <span>Exam &amp; Major Project Countdowns</span>
                    </p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                        ${upcomingExams.map((ex) => {
                            const d = getDaysFromToday(ex.dueDate);
                            return `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2.5 ${d <= 2 ? "border-rose-400/60" : ""}">
                                    <div class="min-w-0">
                                        <p class="text-xs font-extrabold truncate">${escapeHtml(ex.title)}</p>
                                        <p class="text-[10.5px] muted-text truncate">${escapeHtml(ex.subject || "Course")} • ${escapeHtml(formatDateShort(ex.dueDate))}</p>
                                    </div>
                                    <span class="px-2.5 py-1 rounded-full text-xs font-extrabold flex-shrink-0 ${d <= 2 ? "bg-rose-500/20 text-rose-500" : "app-pill"}">
                                        ${d === 0 ? "Today!" : `${d}d`}
                                    </span>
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
                        <button type="button" data-sch-kind="${k}" class="px-3 py-1.5 rounded-full text-xs font-semibold ${assignmentKindFilter === k ? "app-pill" : "btn-secondary"}">
                            ${escapeHtml(m.label)}
                        </button>
                    `).join("")}
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="sch-show-completed" class="app-checkbox" ${showCompletedSchool ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-8 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiStudyBuddy(levelId, false)}</div>
                    <h3 class="font-display font-bold text-lg">${isPreschool ? "Ready for a playful day!" : "All clear on assignments!"}</h3>
                    <p class="text-xs muted-text">Add an assignment, exam, or tap any curated idea below to put it right on today's schedule.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                    ${filtered.map((item) => {
                        const meta = KIND_META[item.kind] || KIND_META.homework;
                        const person = getProfileById(item.profileId);
                        const daysLeft = getDaysFromToday(item.dueDate);
                        const isOverdue = !item.completed && daysLeft !== null && daysLeft < 0;
                        const isSoon = !item.completed && daysLeft !== null && daysLeft >= 0 && daysLeft <= 2;

                        return `
                            <article data-school-card="${escapeHtml(item.id)}" class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 h-full ${item.completed ? "opacity-60" : ""} ${isOverdue ? "border-rose-500/70" : ""}">
                                <div>
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${meta.badge}">${escapeHtml(meta.label)}</span>
                                        ${item.dueDate ? `
                                            <span class="text-[11px] font-extrabold ${isOverdue ? "text-rose-500" : isSoon ? "text-amber-600 dark:text-amber-400" : "muted-text"}">
                                                ${item.completed ? "Done ⭐" : isOverdue ? `Late ${Math.abs(daysLeft)}d` : daysLeft === 0 ? "Due TODAY" : daysLeft === 1 ? "Tomorrow" : formatDateShort(item.dueDate)}
                                            </span>
                                        ` : ""}
                                    </div>
                                    <div class="flex items-start gap-2.5 mt-2.5">
                                        <input type="checkbox" class="app-checkbox mt-0.5 sch-toggle-cb flex-shrink-0" data-sch-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>
                                        <div class="min-w-0 flex-1">
                                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                                            <div class="flex items-center flex-wrap gap-1.5 text-xs muted-text mt-0.5">
                                                <span>${escapeHtml(item.subject || "General")}</span>
                                                ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                                ${item.weightPct ? `<span>• <strong>${escapeHtml(item.weightPct)}%</strong> weight</span>` : ""}
                                            </div>
                                            ${item.notes ? `<p class="text-xs secondary-text mt-1.5 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex items-center justify-between pt-2 border-t app-border">
                                    <span class="text-[10px] font-semibold muted-text">Synced w/ My Day</span>
                                    <div class="flex gap-1">
                                        <button type="button" class="sch-edit-assign-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(item.id)}" title="Edit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(item.id)}" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}

            <!-- Curated Age-Matched Activity & Study Strategy Bank (Offline, Zero AI) -->
            <section class="surface-card rounded-3xl p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-base flex items-center gap-2">
                            <span>${isPreschool ? "🎨" : isElementary ? "🧩" : "💡"}</span>
                            <span>${isPreschool || isElementary ? "Curated Fun Learning &amp; Play Ideas" : "Curated Active-Study Sprint Ideas"}</span>
                        </h2>
                        <p class="text-xs muted-text">Tap <strong>+ Plan Today</strong> to drop an age-matched idea directly onto your assignments, My Day &amp; Calendar.</p>
                    </div>
                    <div class="flex flex-wrap gap-1">
                        ${ideaCats.map((c) => `
                            <button type="button" data-sch-idea-cat="${escapeHtml(c)}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${activityFilterCat === c ? "app-pill" : "btn-secondary"}">${c === "all" ? "All" : escapeHtml(c)}</button>
                        `).join("")}
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    ${shownIdeas.map((idea, idx) => `
                        <div class="subtle-card p-3.5 flex flex-col justify-between gap-2.5">
                            <div class="space-y-1">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${idea.emoji} ${escapeHtml(idea.cat)}</span>
                                    <span class="text-[10.5px] font-bold muted-text">⏱️ ${escapeHtml(idea.mins)}</span>
                                </div>
                                <p class="font-display font-bold text-sm">${escapeHtml(idea.title)}</p>
                                <p class="text-[11.5px] secondary-text leading-snug">${escapeHtml(idea.desc)}</p>
                            </div>
                            <button type="button" data-sch-plan-idea="${idx}" data-idea-cat="${escapeHtml(activityFilterCat)}" class="btn-secondary w-full py-1.5 rounded-full text-[11px] font-bold">
                                + Plan Today
                            </button>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 2: COURSES (COLLEGE/SECONDARY) & WEEKLY CLASSES / CLUBS / MEETINGS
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
                            <h2 class="font-display font-bold text-lg">🏛️ Course Hub &amp; Syllabus Directory (${courseItems.length})</h2>
                            <p class="text-xs muted-text">Keep course codes, credits, professors, office hours, room/Zoom links &amp; syllabi in one place.</p>
                        </div>
                        <button type="button" id="sch-tab-add-course-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Course</button>
                    </div>
                    ${courseItems.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">Add your current classes (e.g., BIO 201, CS 105, Design Studio) to track credits, office hours, and syllabus links.</div>
                    ` : `
                        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            ${courseItems.map((c) => {
                                const person = getProfileById(c.profileId);
                                return `
                                    <article data-school-card="${escapeHtml(c.id)}" class="subtle-card p-4 space-y-2 border-l-4 border-indigo-500">
                                        <div class="flex items-start justify-between gap-2">
                                            <div class="min-w-0">
                                                <div class="flex flex-wrap items-center gap-1.5">
                                                    ${c.courseCode ? `<span class="text-[10px] font-extrabold font-mono px-2 py-0.5 rounded-full app-pill">${escapeHtml(c.courseCode)}</span>` : ""}
                                                    <span class="text-[10px] font-bold muted-text">${escapeHtml(String(c.credits || 3))} cr</span>
                                                </div>
                                                <h3 class="font-display font-bold text-base mt-1 break-words">${escapeHtml(c.title)}</h3>
                                                <p class="text-[11px] muted-text">${escapeHtml(c.term || "Current Term")}${c.instructor ? ` • ${escapeHtml(c.instructor)}` : ""}</p>
                                            </div>
                                            <div class="flex gap-1 flex-shrink-0">
                                                <button type="button" class="sch-edit-course-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(c.id)}" title="Edit course">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(c.id)}" title="Delete course">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            </div>
                                        </div>
                                        ${c.officeHours ? `<p class="text-[11px] secondary-text">🕒 Office Hrs: <strong>${escapeHtml(c.officeHours)}</strong></p>` : ""}
                                        ${c.location ? `<div class="text-[11px]">${renderLocationLinkHtml(c.location)}</div>` : ""}
                                        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t app-border text-[11px]">
                                            ${person ? renderMiniPerson(person) : `<span class="muted-text">Student</span>`}
                                            ${c.syllabusUrl ? `<a href="${escapeHtml(safeHref(c.syllabusUrl))}" target="_blank" rel="noopener noreferrer" class="font-bold text-sky-600 dark:text-sky-400 hover:underline">Syllabus ↗</a>` : ""}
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
                        <h2 class="font-display font-bold text-lg">📅 Weekly Class &amp; Activity Timetable</h2>
                        <p class="text-xs muted-text">Repeating weekly blocks automatically appear on matching days in My Day &amp; Calendar.</p>
                    </div>
                    <button type="button" id="sch-tab-add-sched-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Block</button>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5 items-stretch">
                    ${WEEKDAYS.map((day) => {
                        const blocks = weeklyBlocks
                            .filter((b) => b.dayOfWeek === day)
                            .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
                        return `
                            <div class="subtle-card p-3 space-y-2 min-h-[145px] h-full">
                                <p class="text-xs font-extrabold uppercase tracking-wider muted-text pb-1.5 border-b app-border">${day.slice(0, 3)}</p>
                                ${blocks.length === 0 ? `<p class="text-[11px] muted-text italic">Free</p>` : blocks.map((b) => {
                                    const meta = SCHOOL_SCHEDULE_META[b.scheduleType] || SCHOOL_SCHEDULE_META.class;
                                    const person = getProfileById(b.profileId);
                                    return `
                                        <div data-school-card="${escapeHtml(b.id)}" class="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border app-border text-xs space-y-1" style="border-left: 3px solid ${meta.color};">
                                            <div class="flex items-start justify-between gap-1">
                                                <p class="font-bold leading-snug break-words min-w-0">${escapeHtml(b.title)}</p>
                                                <div class="flex items-center gap-0.5 flex-shrink-0">
                                                    <button type="button" class="sch-edit-sched-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(b.id)}" title="Edit">
                                                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                    </button>
                                                    <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(b.id)}" title="Delete">
                                                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                    </button>
                                                </div>
                                            </div>
                                            ${b.startTime ? `<p class="text-[10px] font-mono muted-text">${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}</p>` : ""}
                                            ${b.location ? `<div class="text-[10px] leading-snug">${renderLocationLinkHtml(b.location)}</div>` : ""}
                                            ${person ? `<div class="text-[10px] font-semibold">${renderMiniPerson(person)}</div>` : ""}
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
                ${meetings.length === 0 ? `
                    <p class="text-xs muted-text">No school conferences or advisor meetings scheduled yet.</p>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        ${meetings.map((m) => {
                            const person = getProfileById(m.profileId);
                            return `
                                <div data-school-card="${escapeHtml(m.id)}" class="subtle-card p-3.5 flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm truncate">${escapeHtml(m.title)}</p>
                                        <p class="text-xs muted-text mt-0.5">
                                            ${m.dueDate ? escapeHtml(formatDateShort(m.dueDate)) : escapeHtml(m.dayOfWeek || "")}
                                            ${m.startTime ? ` at ${escapeHtml(formatTime12h(m.startTime))}` : ""}
                                        </p>
                                        ${m.location ? `<div class="text-xs mt-1">${renderLocationLinkHtml(m.location)}</div>` : ""}
                                        ${person ? `<div class="text-[11px] font-semibold mt-1">${renderMiniPerson(person)}</div>` : ""}
                                    </div>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        <button type="button" class="sch-edit-sched-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(m.id)}" title="Edit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(m.id)}" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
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
// TAB 3: SKILL STARS (PRE-K) | RUBRIC (K–5) | WEIGHTED GPA & FINAL CALC (6–UNI)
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
                        <h2 class="font-display font-bold text-lg">🌟 Early Learning Skill Stars</h2>
                        <p class="text-xs muted-text">Tap stars (1–5) to celebrate progress—no stressful grades or percentages!</p>
                    </div>
                    <div class="flex gap-2">
                        <button type="button" id="sch-load-skills-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">✨ Load Starter Skills</button>
                        <button type="button" id="sch-add-grade-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Skill</button>
                    </div>
                </div>
                ${gradeItems.length === 0 ? `
                    <div class="subtle-card p-8 text-center text-xs muted-text">Tap <strong>Load Starter Skills</strong> for ABCs, Counting, Shapes, Fine Motor &amp; Kindness!</div>
                ` : `
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        ${gradeItems.map((g) => {
                            const stars = Math.min(5, Math.max(0, Number(g.stars) || Math.round((Number(g.score) || 0) / 20)));
                            return `
                                <article data-school-card="${escapeHtml(g.id)}" class="subtle-card p-4 space-y-3">
                                    <div class="flex items-start justify-between gap-2">
                                        <p class="font-display font-bold text-sm">${escapeHtml(g.subject || g.title)}</p>
                                        <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(g.id)}" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                    <div class="flex items-center gap-1">
                                        ${[1, 2, 3, 4, 5].map((n) => `
                                            <button type="button" data-sch-skill-star="${n}" data-sch-id="${escapeHtml(g.id)}" class="text-2xl transition-transform hover:scale-125 cursor-pointer ${n <= stars ? "" : "opacity-25 grayscale"}" title="Set ${n} stars">⭐</button>
                                        `).join("")}
                                    </div>
                                </article>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>
        `;
    }

    const terms = Array.from(new Set(gradeItems.map((g) => g.term || "Current Term")));
    const filteredGrades = gradeTermFilter === "all"
        ? gradeItems
        : gradeItems.filter((g) => (g.term || "Current Term") === gradeTermFilter);
    const { gpa, weightedGpa, avgPct, totalCredits } = calculateGPA(filteredGrades);
    const finalPreview = calculateFinalNeeded(finalCalcCurrent, finalCalcWeight, finalCalcTarget);

    // Volunteer Hours pulled smoothly from state.extras
    const volHours = (state.extras || [])
        .filter((e) => e.moduleType === "volunteer" && (state.activeProfileId === "all" || !e.profileId || e.profileId === "all" || e.profileId === state.activeProfileId))
        .reduce((s, e) => s + (Number(e.hours) || 0), 0);

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">${isElementary ? "🏅 Friendly Rubric Report Card" : "🎓 Grades &amp; GPA Tracker"}</h2>
                        <p class="text-xs muted-text">
                            ${isElementary
                                ? "Celebrate effort with Exceeding / Meeting / Growing / Practicing badges."
                                : isSecondary
                                    ? "Tracks both Standard 4.0 and Weighted Honors (+0.5) / AP (+1.0) GPA."
                                    : "Weighted credit-hour GPA simulator across semesters."}
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${terms.length > 1 ? `
                            <select id="sch-grade-term-filter" class="app-input px-3 py-1.5 rounded-full text-xs font-semibold">
                                <option value="all" ${gradeTermFilter === "all" ? "selected" : ""}>All Terms</option>
                                ${terms.map((tm) => `<option value="${escapeHtml(tm)}" ${gradeTermFilter === tm ? "selected" : ""}>${escapeHtml(tm)}</option>`).join("")}
                            </select>
                        ` : ""}
                        <button type="button" id="sch-add-grade-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Log Grade</button>
                    </div>
                </div>

                ${!isElementary ? `
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div class="subtle-card p-3.5 text-center">
                            <p class="text-[10.5px] font-bold uppercase muted-text">Unweighted (4.0)</p>
                            <p class="font-display text-2xl font-extrabold accent-gradient-text mt-0.5">${gpa ?? "--"}</p>
                        </div>
                        <div class="subtle-card p-3.5 text-center">
                            <p class="text-[10.5px] font-bold uppercase muted-text">${isSecondary ? "Weighted GPA" : "Total Credits"}</p>
                            <p class="font-display text-2xl font-extrabold mt-0.5">${isSecondary ? (weightedGpa ?? "--") : totalCredits}</p>
                        </div>
                        <div class="subtle-card p-3.5 text-center">
                            <p class="text-[10.5px] font-bold uppercase muted-text">Average Score</p>
                            <p class="font-display text-2xl font-extrabold mt-0.5">${avgPct !== null ? `${avgPct}%` : "--"}</p>
                        </div>
                        <div class="subtle-card p-3.5 text-center">
                            <p class="text-[10.5px] font-bold uppercase muted-text">${isSecondary ? "Service Hrs" : "Graded Items"}</p>
                            <p class="font-display text-2xl font-extrabold mt-0.5">${isSecondary ? volHours.toFixed(1) : filteredGrades.length}</p>
                        </div>
                    </div>
                ` : ""}

                ${filteredGrades.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">Log report cards, quizzes, or course grades to track progress!</div>
                ` : `
                    <div class="space-y-2">
                        ${filteredGrades.map((g) => {
                            const info = scoreToGradeInfo(g.score, g.courseLevel || "regular");
                            const rubric = getRubricForScore(g.score);
                            const person = getProfileById(g.profileId);
                            const lvlMeta = COURSE_LEVELS.find((l) => l.id === g.courseLevel);
                            return `
                                <div data-school-card="${escapeHtml(g.id)}" class="subtle-card px-4 py-3 flex items-center justify-between gap-3">
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <p class="font-bold text-sm truncate">${escapeHtml(g.subject || g.title)}${g.assignmentName ? ` — <span class="font-normal">${escapeHtml(g.assignmentName)}</span>` : ""}</p>
                                            ${lvlMeta && lvlMeta.boost > 0 && !isElementary ? `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(lvlMeta.id === "ap_ib" ? "AP/IB" : "Honors")}</span>` : ""}
                                        </div>
                                        <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                            <span>${escapeHtml(g.term || "Current Term")} • ${g.credits || 1} cr</span>
                                            ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-2 flex-shrink-0">
                                        ${isElementary ? `
                                            <span class="text-xs font-extrabold px-3 py-1 rounded-full border ${rubric.cls}">${rubric.icon} ${rubric.label}</span>
                                        ` : `
                                            <div class="text-right pr-1">
                                                <span class="font-display font-extrabold text-base">${escapeHtml(info.letter)}</span>
                                                <span class="block text-[11px] muted-text">${g.score}%</span>
                                            </div>
                                        `}
                                        <button type="button" class="sch-edit-grade-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(g.id)}" title="Edit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(g.id)}" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            ${(isCollege || isSecondary) ? `
                <section class="surface-card rounded-3xl p-5 space-y-3" style="background: linear-gradient(145deg, rgba(99,102,241,0.10), rgba(20,184,166,0.08));">
                    <div>
                        <h3 class="font-display font-bold text-base">🧮 "What Do I Need on the Final?" Calculator</h3>
                        <p class="text-xs muted-text">Instant offline weighted grade math for midterms, finals, and AP/university courses.</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-[11px] font-semibold muted-text mb-1">Current Grade (%)</label>
                            <input type="number" step="0.1" id="sch-final-cur" value="${escapeHtml(finalCalcCurrent)}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                        </div>
                        <div>
                            <label class="block text-[11px] font-semibold muted-text mb-1">Final Exam Weight (%)</label>
                            <input type="number" step="1" min="1" max="100" id="sch-final-wt" value="${escapeHtml(finalCalcWeight)}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                        </div>
                        <div>
                            <label class="block text-[11px] font-semibold muted-text mb-1">Target Course Grade (%)</label>
                            <input type="number" step="0.1" id="sch-final-tgt" value="${escapeHtml(finalCalcTarget)}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                        </div>
                    </div>
                    <div id="sch-final-result" class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                        ${finalPreview.valid ? `
                            <div>
                                <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text block">Score Needed on Final</span>
                                <span class="font-display text-2xl font-extrabold ${finalPreview.needed > 100 ? "text-rose-500" : "text-indigo-600 dark:text-indigo-300"}">${finalPreview.needed}%</span>
                            </div>
                            <p class="text-xs font-semibold secondary-text">${escapeHtml(finalPreview.note)}</p>
                        ` : `<p class="text-xs font-bold text-rose-500">${escapeHtml(finalPreview.message)}</p>`}
                    </div>
                </section>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// TAB 4: READING SHELF, STORYTIME & STARTER BOOK PICKS
// ============================================================================

function renderReadingShelfTab(readingItems, levelId) {
    const starterBooks = STARTER_BOOKS_BY_LEVEL[levelId] || STARTER_BOOKS_BY_LEVEL.elementary;
    const isPreschool = levelId === "preschool";

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">📖 ${isPreschool ? "Storytime &amp; Picture Book Shelf" : "Reading &amp; Research Shelf"}</h2>
                        <p class="text-xs muted-text">Track pages, ratings, genres &amp; optional citations/DOIs for school or pleasure reading.</p>
                    </div>
                    <button type="button" id="sch-add-book-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Book</button>
                </div>

                ${readingItems.length === 0 ? `
                    <div class="subtle-card p-8 text-center text-xs muted-text">Add books below or pick a starter favorite from our age-matched shelf!</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        ${readingItems.map((b) => {
                            const cur = Number(b.currentPages) || 0;
                            const tot = Math.max(1, Number(b.totalPages) || 100);
                            const pct = Math.min(100, Math.round((cur / tot) * 100));
                            const person = getProfileById(b.profileId);
                            const rating = Number(b.rating) || 0;
                            return `
                                <article data-school-card="${escapeHtml(b.id)}" class="subtle-card p-4 space-y-2.5">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0">
                                            <div class="flex flex-wrap items-center gap-1.5">
                                                ${b.genre ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${escapeHtml(b.genre)}</span>` : ""}
                                                ${b.completed ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-600 dark:text-emerald-300">Finished!</span>` : ""}
                                            </div>
                                            <p class="font-display font-bold text-base mt-1 break-words">${escapeHtml(b.title)}</p>
                                            <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                                ${b.author ? `<span>${escapeHtml(b.author)}</span>` : ""}
                                                ${b.author && person ? `<span>•</span>` : ""}
                                                ${person ? renderMiniPerson(person) : ""}
                                            </div>
                                        </div>
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="sch-edit-book-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(b.id)}" title="Edit">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(b.id)}" title="Delete">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <div class="flex justify-between text-[11px] font-semibold mb-1">
                                            <span>${cur} / ${tot} pages</span>
                                            <span>${pct}%</span>
                                        </div>
                                        <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all" style="width:${pct}%"></div>
                                        </div>
                                    </div>
                                    ${b.citation ? `<p class="text-[10.5px] font-mono muted-text truncate" title="${escapeHtml(b.citation)}">🔖 ${escapeHtml(b.citation)}</p>` : ""}
                                    <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        <div class="flex gap-1.5">
                                            <button type="button" class="sch-book-prog-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold" data-sch-id="${escapeHtml(b.id)}" data-delta="10">+10p</button>
                                            <button type="button" class="sch-book-prog-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold" data-sch-id="${escapeHtml(b.id)}" data-delta="25">+25p</button>
                                            <button type="button" class="sch-book-prog-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold" data-sch-id="${escapeHtml(b.id)}" data-finish="1">✓ Done</button>
                                        </div>
                                        <div class="flex items-center gap-0.5">
                                            ${[1, 2, 3, 4, 5].map((n) => `
                                                <button type="button" data-sch-book-rate="${n}" data-sch-id="${escapeHtml(b.id)}" class="text-xs cursor-pointer ${n <= rating ? "" : "opacity-25 grayscale"}" title="Rate ${n} stars">⭐</button>
                                            `).join("")}
                                        </div>
                                    </div>
                                </article>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <section class="surface-card rounded-3xl p-5 space-y-3">
                <h3 class="font-display font-bold text-sm">✨ Popular Picks for This Stage (1-Tap Add)</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                    ${starterBooks.map((bk, idx) => `
                        <div class="subtle-card p-3.5 flex flex-col justify-between gap-2">
                            <div>
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${escapeHtml(bk.genre)}</span>
                                <p class="font-bold text-sm mt-1.5">${escapeHtml(bk.title)}</p>
                                <p class="text-[11px] muted-text">${escapeHtml(bk.author)} • ${bk.totalPages} pages</p>
                            </div>
                            <button type="button" data-sch-add-starter-book="${idx}" class="btn-secondary w-full py-1.5 rounded-full text-[11px] font-bold">+ Add to Shelf</button>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 5: POMODORO STUDY BUDDY, FLIP-CARDS, LEARNING GOALS & SUPPLIES
// ============================================================================

function renderStudyCardsAndSuppliesTab(flashcardItems, learningGoals, supplyItems, levelId) {
    const subjects = Array.from(new Set(flashcardItems.map((c) => c.subject || "General")));
    const filteredCards = flashSubjectFilter === "all"
        ? flashcardItems
        : flashcardItems.filter((c) => (c.subject || "General") === flashSubjectFilter);

    if (flashCardIdx >= filteredCards.length) flashCardIdx = 0;
    const currentCard = filteredCards[flashCardIdx] || null;

    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

            <!-- Left Column: Study Buddy Pomodoro + Flashcard Flip Deck -->
            <div class="lg:col-span-6 space-y-5">
                <section class="surface-card rounded-3xl p-5 text-center space-y-4">
                    <div class="flex items-center justify-between text-left">
                        <div class="flex items-center gap-2.5">
                            ${renderKawaiiStudyBuddy(levelId, studyRunning)}
                            <div>
                                <h2 class="font-display font-bold text-lg">Study Buddy Timer</h2>
                                <p class="text-xs muted-text">Age-friendly focus &amp; brain-break intervals.</p>
                            </div>
                        </div>
                        <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">${completedFocusSessions} done</span>
                    </div>

                    <div class="subtle-card p-5 space-y-1.5">
                        <span id="sch-mode-pill" class="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full ${studyMode === "focus" ? "bg-blue-500/15 text-blue-600 dark:text-blue-300" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"}">
                            ${studyMode === "focus" ? "Deep Focus" : "Brain Break"}
                        </span>
                        <p id="sch-timer-clock" class="font-mono text-5xl font-extrabold tracking-tight py-2">${fmtMMSS(studySecondsLeft)}</p>
                    </div>

                    <div class="flex flex-wrap justify-center gap-1.5">
                        <button type="button" data-sch-pomo="10-2" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">10 / 2 (Pre-K)</button>
                        <button type="button" data-sch-pomo="15-3" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">15 / 3 (Kids)</button>
                        <button type="button" data-sch-pomo="25-5" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">25 / 5</button>
                        <button type="button" data-sch-pomo="50-10" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">50 / 10 (Uni)</button>
                    </div>

                    <div class="flex gap-2">
                        <button type="button" id="sch-timer-toggle" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${studyRunning ? "⏸ Pause" : "▶ Start Focus"}</button>
                        <button type="button" id="sch-timer-reset" class="btn-secondary px-4 py-2.5 rounded-full text-sm font-bold">↺ Reset</button>
                    </div>
                </section>

                <!-- Interactive 3D Flip-Card Practice Deck -->
                <section class="surface-card rounded-3xl p-5 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 class="font-display font-bold text-lg">🃏 Interactive Flip-Card Deck</h2>
                            <p class="text-xs muted-text">Tap a card to flip! Practice spelling, math facts, vocab &amp; exam terms.</p>
                        </div>
                        <div class="flex gap-1.5">
                            ${flashcardItems.length === 0 ? `<button type="button" id="sch-load-cards-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">✨ Starter Cards</button>` : ""}
                            <button type="button" id="sch-add-card-btn" class="btn-primary px-3 py-1.5 rounded-full text-[11px] font-bold">+ Card</button>
                        </div>
                    </div>

                    ${subjects.length > 1 ? `
                        <select id="sch-flash-subject" class="app-input w-full px-3 py-1.5 rounded-full text-xs font-semibold">
                            <option value="all" ${flashSubjectFilter === "all" ? "selected" : ""}>All Subjects (${flashcardItems.length})</option>
                            ${subjects.map((sub) => `<option value="${escapeHtml(sub)}" ${flashSubjectFilter === sub ? "selected" : ""}>${escapeHtml(sub)}</option>`).join("")}
                        </select>
                    ` : ""}

                    ${!currentCard ? `
                        <div class="subtle-card p-7 text-center text-xs muted-text">Add flashcards or tap <strong>Starter Cards</strong> to start active-recall practice!</div>
                    ` : `
                        <div data-school-card="${escapeHtml(currentCard.id)}" class="sch-flashcard-scene">
                            <div id="sch-active-flashcard" class="sch-flashcard-inner ${flashIsFlipped ? "is-flipped" : ""}">
                                <div class="sch-flashcard-face subtle-card border-indigo-400/35">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full app-pill mb-3">${escapeHtml(currentCard.subject || "Study")} • Question</span>
                                    <p class="font-display font-bold text-lg sm:text-xl leading-snug">${escapeHtml(currentCard.front || currentCard.title)}</p>
                                    <span class="text-[10.5px] muted-text mt-4">Tap to flip ✨</span>
                                </div>
                                <div class="sch-flashcard-face sch-flashcard-back subtle-card border-emerald-400/45" style="background: linear-gradient(145deg, rgba(16,185,129,0.16), rgba(56,189,248,0.10));">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 mb-3">Answer</span>
                                    <p class="font-display font-bold text-lg sm:text-xl leading-snug">${escapeHtml(currentCard.back || "")}</p>
                                    <span class="text-[10.5px] muted-text mt-4">Tap to flip back</span>
                                </div>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div class="flex items-center gap-1.5">
                                <button type="button" id="sch-card-prev" class="icon-btn w-8 h-8 rounded-full font-bold text-xs">‹</button>
                                <span class="text-xs font-extrabold tabular-nums">${flashCardIdx + 1} / ${filteredCards.length}</span>
                                <button type="button" id="sch-card-next" class="icon-btn w-8 h-8 rounded-full font-bold text-xs">›</button>
                            </div>
                            <div class="flex items-center gap-1.5">
                                <button type="button" id="sch-card-master-btn" data-sch-id="${escapeHtml(currentCard.id)}" class="px-3 py-1.5 rounded-full text-xs font-bold ${currentCard.mastered ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "btn-secondary"}">
                                    ${currentCard.mastered ? "✓ Mastered" : "Mark Got It"}
                                </button>
                                <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(currentCard.id)}" title="Delete card">
                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                </button>
                            </div>
                        </div>
                    `}
                </section>
            </div>

            <!-- Right Column: Learning Goals & Backpack/Supplies Checklist -->
            <div class="lg:col-span-6 space-y-5">
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="font-display font-bold text-base">🌟 Learning Goals</h2>
                        <button type="button" id="sch-add-lgoal-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add Goal</button>
                    </div>
                    ${learningGoals.length === 0 ? `
                        <p class="text-xs muted-text">Set learning goals like "Learn times tables", "Pass AP Chem", or "Finish senior thesis".</p>
                    ` : `
                        <div class="space-y-2.5">
                            ${learningGoals.map((lg) => {
                                const person = getProfileById(lg.profileId);
                                return `
                                    <div data-school-card="${escapeHtml(lg.id)}" class="subtle-card p-3 space-y-2">
                                        <div class="flex items-center justify-between gap-2">
                                            <div class="min-w-0">
                                                <p class="font-bold text-sm truncate">${escapeHtml(lg.title)}</p>
                                                ${person ? `<div class="text-[11px] muted-text mt-0.5">${renderMiniPerson(person)}</div>` : ""}
                                            </div>
                                            <div class="flex items-center gap-1.5 flex-shrink-0">
                                                <span class="text-xs font-extrabold pr-1">${Number(lg.progress) || 0}%</span>
                                                <button type="button" class="sch-edit-lgoal-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(lg.id)}" title="Edit">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(lg.id)}" title="Delete">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            </div>
                                        </div>
                                        <input type="range" min="0" max="100" step="5" value="${Number(lg.progress) || 0}" class="sch-lgoal-slider w-full accent-blue-500" data-sch-id="${escapeHtml(lg.id)}">
                                    </div>
                                `;
                            }).join("")}
                        </div>
                    `}
                </section>

                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h2 class="font-display font-bold text-base">🎒 Backpack, Textbooks &amp; Supplies</h2>
                    <form id="sch-supply-form" class="flex gap-2">
                        <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add item (e.g., Graphing Calculator, Art Smock, Lab Goggles)...">
                        <button type="submit" class="btn-primary px-4 rounded-full text-xs font-bold">Add</button>
                    </form>
                    ${supplyItems.length === 0 ? `
                        <p class="text-xs muted-text">Track uniforms, backpacks, permission slips, and textbooks—send missing items right to Shopping!</p>
                    ` : `
                        <div class="space-y-2">
                            ${supplyItems.map((sup) => `
                                <div data-school-card="${escapeHtml(sup.id)}" class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs ${sup.completed ? "opacity-55" : ""}">
                                    <label class="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                                        <input type="checkbox" class="app-checkbox sch-toggle-cb flex-shrink-0" data-sch-id="${escapeHtml(sup.id)}" ${sup.completed ? "checked" : ""}>
                                        <span class="font-semibold truncate ${sup.completed ? "line-through" : ""}">${escapeHtml(sup.title)}</span>
                                    </label>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        <button type="button" class="sch-supply-shop-btn icon-btn w-6 h-6 rounded-full text-[11px] flex items-center justify-center" data-sch-id="${escapeHtml(sup.id)}" title="Add to Shared Shopping List">🛒</button>
                                        <button type="button" class="sch-edit-supply-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(sup.id)}" title="Edit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="sch-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(sup.id)}" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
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
// MODALS (FULL CRUD FOR EVERY SCHOOL RECORD TYPE)
// ============================================================================

function openAssignmentModal(existing = null, defaultKind = "homework") {
    const isEdit = Boolean(existing);
    const a = existing || {
        kind: defaultKind,
        title: "",
        subject: "",
        dueDate: getTodayISO(),
        weightPct: "",
        profileId: state.activeProfileId || "all",
        notes: ""
    };

    openModal(isEdit ? "Edit School Item" : "Add Homework, Exam or Activity", `
        <form id="sch-assign-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Type</label>
                    <select name="kind" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${Object.entries(KIND_META).map(([k, m]) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${m.label}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Student</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${renderProfileSelectOptions(a.profileId || "all", true)}
                    </select>
                </div>
            </div>
            <input name="title" required value="${escapeHtml(a.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Chapter 5 Quiz, Show & Tell Leaf, Research Paper">
            <div class="grid grid-cols-3 gap-2">
                <input name="subject" value="${escapeHtml(a.subject || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Subject / Course">
                <input type="date" name="dueDate" value="${escapeHtml(a.dueDate || "")}" required class="app-input px-2.5 py-2 rounded-2xl text-xs">
                <input type="number" step="1" min="0" max="100" name="weightPct" value="${escapeHtml(String(a.weightPct || ""))}" class="app-input px-2.5 py-2 rounded-2xl text-xs" placeholder="Weight %">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Chapters, rubric, links, or supplies needed...">${escapeHtml(a.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Item"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-assign-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = {
                    kind: fd.get("kind"),
                    title: fd.get("title").trim(),
                    subject: (fd.get("subject") || "").trim(),
                    dueDate: fd.get("dueDate"),
                    weightPct: fd.get("weightPct") ? Number(fd.get("weightPct")) : 0,
                    profileId: fd.get("profileId") || "all",
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", a.id), payload);
                    showToast("School item updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...payload,
                        completed: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    await evaluateCustomRules("homework_added", { title: payload.title, profileId: payload.profileId }, showToast);
                    showToast("Added & synced with My Day & Calendar!", "success");
                }
                closeModal();
            });
        }
    });
}

function openCourseModal(existing = null) {
    const isEdit = Boolean(existing);
    const c = existing || {
        title: "",
        courseCode: "",
        credits: 3,
        instructor: "",
        officeHours: "",
        location: "",
        syllabusUrl: "",
        term: "Fall 2026",
        profileId: state.activeProfileId || "all"
    };

    openModal(isEdit ? "Edit Course" : "Add Course to Hub", `
        <form id="sch-course-form" class="space-y-3">
            <div class="grid grid-cols-3 gap-2">
                <input name="courseCode" value="${escapeHtml(c.courseCode || "")}" class="app-input px-3 py-2 rounded-2xl text-xs font-mono" placeholder="Code (e.g., BIO 201)">
                <input name="title" required value="${escapeHtml(c.title || "")}" class="app-input col-span-2 px-3 py-2 rounded-2xl text-sm" placeholder="Course Name">
            </div>
            <div class="grid grid-cols-3 gap-2">
                <input type="number" step="0.5" min="0.5" max="10" name="credits" value="${escapeHtml(String(c.credits || 3))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Credits">
                <input name="term" value="${escapeHtml(c.term || "Fall 2026")}" class="app-input col-span-2 px-3 py-2 rounded-2xl text-xs" placeholder="Semester / Quarter">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="instructor" value="${escapeHtml(c.instructor || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Professor / Teacher">
                <input name="officeHours" value="${escapeHtml(c.officeHours || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Office Hours">
            </div>
            <input name="location" value="${escapeHtml(c.location || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Building / Room or Zoom Link">
            <input type="url" name="syllabusUrl" value="${escapeHtml(c.syllabusUrl || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Syllabus URL (optional)">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(c.profileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-course-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add Course"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-course-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-course-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = {
                    kind: "course",
                    title: fd.get("title").trim(),
                    courseCode: (fd.get("courseCode") || "").trim(),
                    credits: Number(fd.get("credits")) || 3,
                    term: (fd.get("term") || "Current Term").trim(),
                    instructor: (fd.get("instructor") || "").trim(),
                    officeHours: (fd.get("officeHours") || "").trim(),
                    location: (fd.get("location") || "").trim(),
                    syllabusUrl: (fd.get("syllabusUrl") || "").trim(),
                    profileId: fd.get("profileId") || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", c.id), payload);
                    showToast("Course updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Course added to hub!", "success");
                }
                closeModal();
            });
        }
    });
}

function openSchoolScheduleModal(defaultType = "class", existing = null) {
    const isEdit = Boolean(existing);
    const s = existing || {
        scheduleType: defaultType,
        profileId: state.activeProfileId || "all",
        title: "",
        dayOfWeek: "Monday",
        startTime: "",
        endTime: "",
        location: "",
        dueDate: ""
    };

    openModal(isEdit ? "Edit Class / Club / Meeting" : "Add Class, Club or School Meeting", `
        <form id="sch-sched-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-3">
                <select name="scheduleType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${Object.entries(SCHOOL_SCHEDULE_META).map(([k, m]) => `<option value="${k}" ${s.scheduleType === k ? "selected" : ""}>${m.label}</option>`).join("")}
                </select>
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(s.profileId || "all", true)}
                </select>
            </div>
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Piano Lesson, Algebra II, Parent-Teacher Conf">
            <div class="grid grid-cols-3 gap-2">
                <select name="dayOfWeek" class="app-input px-2.5 py-2 rounded-2xl text-xs font-semibold">
                    ${WEEKDAYS.map((d) => `<option value="${d}" ${s.dayOfWeek === d ? "selected" : ""}>${d}</option>`).join("")}
                </select>
                <input type="time" name="startTime" value="${escapeHtml(s.startTime || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
                <input type="time" name="endTime" value="${escapeHtml(s.endTime || "")}" class="app-input px-2.5 py-2 rounded-2xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input name="location" value="${escapeHtml(s.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Address, Room, or Zoom Link">
                <input type="date" name="dueDate" value="${escapeHtml(s.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="One-time date (leave blank for weekly repeating)">
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-sched-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Block"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-sched-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const payload = {
                    kind: "schedule",
                    scheduleType: fd.get("scheduleType"),
                    meetingScope: "school",
                    profileId: fd.get("profileId") || "all",
                    title: fd.get("title").trim(),
                    dayOfWeek: fd.get("dayOfWeek"),
                    startTime: fd.get("startTime") || "",
                    endTime: fd.get("endTime") || "",
                    location: (fd.get("location") || "").trim(),
                    dueDate: fd.get("dueDate") || "",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", s.id), payload);
                    showToast("Schedule updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Synced with My Day & Calendar!", "success");
                }
                closeModal();
            });
        }
    });
}

function openGradeModal(existing = null, levelId = "secondary") {
    const isEdit = Boolean(existing);
    const isPreschool = levelId === "preschool";
    const isElementary = levelId === "elementary";
    const g = existing || {
        subject: "",
        assignmentName: "",
        score: isElementary ? 85 : "",
        stars: 3,
        credits: 1,
        courseLevel: "regular",
        term: "Fall 2026",
        profileId: state.activeProfileId || "all"
    };

    openModal(
        isPreschool ? "Add Early Learning Skill" : isEdit ? "Edit Grade / Rubric" : "Log Grade / Report Card",
        `
        <form id="sch-grade-form" class="space-y-3">
            <input name="subject" required value="${escapeHtml(g.subject || g.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isPreschool ? "Skill (e.g., Counting to 20, Shapes)" : "Course / Subject"}">
            ${!isPreschool ? `
                <input name="assignmentName" value="${escapeHtml(g.assignmentName || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Exam / Report Card / Assignment (optional)">
            ` : ""}
            ${isPreschool ? `
                <div>
                    <label class="block text-[11px] muted-text mb-1">Starting Stars (1–5)</label>
                    <input type="number" name="stars" min="1" max="5" value="${Number(g.stars) || 3}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            ` : isElementary ? `
                <div>
                    <label class="block text-[11px] muted-text mb-1">Rubric Level</label>
                    <select name="score" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${ELEMENTARY_RUBRICS.map((r) => `<option value="${r.score}" ${getRubricForScore(g.score).id === r.id ? "selected" : ""}>${r.icon} ${r.label}</option>`).join("")}
                    </select>
                </div>
            ` : `
                <div class="grid grid-cols-3 gap-2">
                    <div>
                        <label class="block text-[11px] muted-text mb-1">Score (%)</label>
                        <input type="number" name="score" min="0" max="115" step="0.1" required value="${escapeHtml(String(g.score ?? ""))}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                    </div>
                    <div>
                        <label class="block text-[11px] muted-text mb-1">Credits</label>
                        <input type="number" name="credits" min="0.5" max="6" step="0.5" value="${escapeHtml(String(g.credits || 1))}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                    </div>
                    <div>
                        <label class="block text-[11px] muted-text mb-1">Term</label>
                        <input name="term" value="${escapeHtml(g.term || "Fall 2026")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                    </div>
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Course Rigor (for Weighted GPA)</label>
                    <select name="courseLevel" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${COURSE_LEVELS.map((l) => `<option value="${l.id}" ${(g.courseLevel || "regular") === l.id ? "selected" : ""}>${escapeHtml(l.label)}</option>`).join("")}
                    </select>
                </div>
            `}
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(g.profileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-grade-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save"}</button>
            </div>
        </form>
        `,
        {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#sch-grade-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#sch-grade-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    if (!state.householdId) return;
                    const fd = new FormData(e.target);
                    const stars = isPreschool ? Math.min(5, Math.max(1, Number(fd.get("stars")) || 3)) : (Number(g.stars) || 0);
                    const scoreVal = isPreschool ? stars * 20 : (Number(fd.get("score")) || 0);
                    const payload = {
                        kind: "grade",
                        title: fd.get("subject").trim(),
                        subject: fd.get("subject").trim(),
                        assignmentName: (fd.get("assignmentName") || "").trim(),
                        score: scoreVal,
                        stars,
                        credits: Number(fd.get("credits")) || 1,
                        courseLevel: fd.get("courseLevel") || "regular",
                        term: (fd.get("term") || "Current Term").trim(),
                        profileId: fd.get("profileId") || "all",
                        updatedAt: serverTimestamp()
                    };
                    if (isEdit) {
                        await updateDoc(householdDocRef(state.householdId, "schoolWork", g.id), payload);
                        showToast("Updated!", "success");
                    } else {
                        await addDoc(householdCol(state.householdId, "schoolWork"), {
                            ...payload,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        showToast("Saved & GPA/Stars updated!", "success");
                    }
                    closeModal();
                });
            }
        }
    );
}

function openBookModal(existing = null) {
    const isEdit = Boolean(existing);
    const b = existing || {
        title: "",
        author: "",
        genre: "",
        currentPages: 0,
        totalPages: 200,
        citation: "",
        profileId: state.activeProfileId || "all"
    };

    openModal(isEdit ? "Edit Book" : "Add Book to Reading Shelf", `
        <form id="sch-book-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(b.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Book / Paper Title">
            <div class="grid grid-cols-2 gap-2">
                <input name="author" value="${escapeHtml(b.author || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Author">
                <input name="genre" value="${escapeHtml(b.genre || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Genre / Topic">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-[11px] muted-text mb-1">Current Page</label>
                    <input type="number" name="currentPages" min="0" value="${escapeHtml(String(b.currentPages || 0))}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-[11px] muted-text mb-1">Total Pages</label>
                    <input type="number" name="totalPages" min="1" value="${escapeHtml(String(b.totalPages || 200))}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>
            <input name="citation" value="${escapeHtml(b.citation || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono" placeholder="Citation / DOI link (optional for essays)">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(b.profileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-book-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add Book"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-book-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-book-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const cur = Math.max(0, Number(fd.get("currentPages")) || 0);
                const tot = Math.max(1, Number(fd.get("totalPages")) || 100);
                const payload = {
                    kind: "reading",
                    title: fd.get("title").trim(),
                    author: (fd.get("author") || "").trim(),
                    genre: (fd.get("genre") || "").trim(),
                    citation: (fd.get("citation") || "").trim(),
                    currentPages: Math.min(cur, tot),
                    totalPages: tot,
                    profileId: fd.get("profileId") || "all",
                    completed: cur >= tot,
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", b.id), payload);
                    showToast("Book updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...payload,
                        rating: 0,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Added to Reading Shelf!", "success");
                }
                closeModal();
            });
        }
    });
}

function openFlashcardModal() {
    openModal("Add Study Flashcard", `
        <form id="sch-card-form" class="space-y-3">
            <input name="subject" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Subject (e.g., Math, Vocab, Biology)">
            <textarea name="front" rows="2" required class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="Front / Question..."></textarea>
            <textarea name="back" rows="2" required class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="Back / Answer..."></textarea>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(state.activeProfileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-card-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Flashcard</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-card-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-card-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const front = fd.get("front").trim();
                await addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "flashcard",
                    title: front,
                    front,
                    back: fd.get("back").trim(),
                    subject: (fd.get("subject") || "General").trim(),
                    mastered: false,
                    profileId: fd.get("profileId") || "all",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                flashIsFlipped = false;
                closeModal();
                showToast("Flashcard added to deck!", "success");
            });
        }
    });
}

function openLearningGoalModal(existing = null) {
    const isEdit = Boolean(existing);
    const lg = existing || { title: "", profileId: state.activeProfileId || "all", progress: 0 };

    openModal(isEdit ? "Edit Learning Goal" : "New Learning Goal", `
        <form id="sch-lgoal-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(lg.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Master Multiplication Tables, Finish Thesis Draft">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(lg.profileId || "all", true)}</select>
            ${isEdit ? `
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Progress (%)</label>
                    <input type="number" name="progress" min="0" max="100" value="${Number(lg.progress) || 0}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            ` : ""}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-lgoal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Goal"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-lgoal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-lgoal-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const prog = isEdit ? Math.min(100, Math.max(0, Number(fd.get("progress")) || 0)) : 0;
                const payload = {
                    kind: "learning_goal",
                    title: fd.get("title").trim(),
                    profileId: fd.get("profileId") || "all",
                    progress: prog,
                    completed: prog >= 100,
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", lg.id), payload);
                    showToast("Goal updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Learning goal saved!", "success");
                }
                closeModal();
            });
        }
    });
}

function openSupplyModal(existing) {
    if (!existing) return;
    openModal("Edit Supply Item", `
        <form id="sch-edit-supply-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(existing.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(existing.profileId || "all", true)}</select>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-sup-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-sup-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-edit-supply-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                await updateDoc(householdDocRef(state.householdId, "schoolWork", existing.id), {
                    title: fd.get("title").trim(),
                    profileId: fd.get("profileId") || "all",
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Supply updated!", "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindSchoolEvents(container, navigate, { activeLevelId, focusedProfile, flashcardItems }) {
    const defKind = activeLevelId === "preschool" ? "skill" : "homework";

    container.querySelector("#sch-add-assign-btn")?.addEventListener("click", () => openAssignmentModal(null, defKind));
    container.querySelector("#sch-add-course-btn")?.addEventListener("click", () => openCourseModal(null));
    container.querySelector("#sch-tab-add-course-btn")?.addEventListener("click", () => openCourseModal(null));
    container.querySelector("#sch-add-sched-btn")?.addEventListener("click", () => openSchoolScheduleModal("class", null));
    container.querySelector("#sch-tab-add-sched-btn")?.addEventListener("click", () => openSchoolScheduleModal("class", null));
    container.querySelector("#sch-add-meeting-btn")?.addEventListener("click", () => openSchoolScheduleModal("meeting", null));
    container.querySelector("#sch-add-grade-btn")?.addEventListener("click", () => openGradeModal(null, activeLevelId));
    container.querySelector("#sch-add-book-btn")?.addEventListener("click", () => openBookModal(null));
    container.querySelector("#sch-add-card-btn")?.addEventListener("click", () => openFlashcardModal());
    container.querySelector("#sch-add-lgoal-btn")?.addEventListener("click", () => openLearningGoalModal(null));

    container.querySelectorAll("[data-sch-level]").forEach((btn) => {
        btn.addEventListener("click", () => {
            levelPreviewOverride = btn.dataset.schLevel || "";
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelector("#sch-save-level-btn")?.addEventListener("click", async () => {
        if (!focusedProfile || !state.householdId || !levelPreviewOverride) return;
        const suggested = (SCHOOL_GRADE_SUGGESTIONS[levelPreviewOverride] || [])[0] || "";
        await updateDoc(householdDocRef(state.householdId, "profiles", focusedProfile.id), {
            schoolLevel: levelPreviewOverride,
            schoolGrade: focusedProfile.schoolGrade || suggested,
            updatedAt: serverTimestamp()
        });
        levelPreviewOverride = "";
        showToast(`Saved stage view to ${focusedProfile.name}'s profile!`, "success");
    });

    container.querySelectorAll("[data-sch-profile]").forEach((btn) => {
        btn.addEventListener("click", () => {
            levelPreviewOverride = "";
            setActiveProfile(btn.dataset.schProfile);
        });
    });

    container.querySelector("#sch-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllSchoolTabs = !showAllSchoolTabs;
        renderSchool(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-sch-tab], [data-sch-tab-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeSchoolTab = btn.dataset.schTab || btn.dataset.schTabJump || "assignments";
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-sch-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
            assignmentKindFilter = btn.dataset.schKind;
            renderSchool(container, navigate, { animate: false });
        });
    });
    container.querySelector("#sch-show-completed")?.addEventListener("change", (e) => {
        showCompletedSchool = e.target.checked;
        renderSchool(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-sch-idea-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activityFilterCat = btn.dataset.schIdeaCat || "all";
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-sch-plan-idea]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const ideas = AGE_ACTIVITY_IDEAS[activeLevelId] || AGE_ACTIVITY_IDEAS.elementary;
            const list = activityFilterCat === "all" ? ideas : ideas.filter((i) => i.cat === activityFilterCat);
            const idea = list[Number(btn.dataset.schPlanIdea)];
            if (!idea) return;
            await addDoc(householdCol(state.householdId, "schoolWork"), {
                kind: activeLevelId === "preschool" ? "skill" : "homework",
                title: `${idea.emoji} ${idea.title}`,
                subject: idea.cat,
                dueDate: getTodayISO(),
                profileId: state.activeProfileId || "all",
                notes: `${idea.mins} — ${idea.desc}`,
                completed: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Planned "${idea.title}" for today & synced to My Day!`, "success");
        });
    });

    container.querySelector("#sch-load-skills-btn")?.addEventListener("click", async () => {
        if (!state.householdId) return;
        for (const sk of PRESCHOOL_SKILLS_TEMPLATE) {
            await addDoc(householdCol(state.householdId, "schoolWork"), {
                kind: "grade",
                title: `${sk.icon} ${sk.title}`,
                subject: `${sk.icon} ${sk.title}`,
                stars: 3,
                score: 60,
                profileId: state.activeProfileId || "all",
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
        }
        showToast("Starter skills added! Tap stars to celebrate progress 🌟", "success");
    });

    container.querySelectorAll("[data-sch-skill-star]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const n = Number(btn.dataset.schSkillStar) || 1;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId), {
                stars: n,
                score: n * 20
            });
            if (n >= 4) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    container.querySelector("#sch-grade-term-filter")?.addEventListener("change", (e) => {
        gradeTermFilter = e.target.value || "all";
        renderSchool(container, navigate, { animate: false });
    });

    // Live "What Do I Need on the Final?" Calculator
    const syncFinalCalc = () => {
        finalCalcCurrent = container.querySelector("#sch-final-cur")?.value ?? finalCalcCurrent;
        finalCalcWeight = container.querySelector("#sch-final-wt")?.value ?? finalCalcWeight;
        finalCalcTarget = container.querySelector("#sch-final-tgt")?.value ?? finalCalcTarget;
        const outEl = container.querySelector("#sch-final-result");
        if (!outEl) return;
        const res = calculateFinalNeeded(finalCalcCurrent, finalCalcWeight, finalCalcTarget);
        outEl.innerHTML = res.valid
            ? `<div><span class="text-[11px] font-extrabold uppercase tracking-wider muted-text block">Score Needed on Final</span><span class="font-display text-2xl font-extrabold ${res.needed > 100 ? "text-rose-500" : "text-indigo-600 dark:text-indigo-300"}">${res.needed}%</span></div><p class="text-xs font-semibold secondary-text">${escapeHtml(res.note)}</p>`
            : `<p class="text-xs font-bold text-rose-500">${escapeHtml(res.message)}</p>`;
    };
    ["#sch-final-cur", "#sch-final-wt", "#sch-final-tgt"].forEach((sel) => {
        container.querySelector(sel)?.addEventListener("input", syncFinalCalc);
    });

    // Reading Shelf Actions
    container.querySelectorAll("[data-sch-add-starter-book]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            const starter = (STARTER_BOOKS_BY_LEVEL[activeLevelId] || STARTER_BOOKS_BY_LEVEL.elementary)[Number(btn.dataset.schAddStarterBook)];
            if (!starter) return;
            await addDoc(householdCol(state.householdId, "schoolWork"), {
                kind: "reading",
                title: starter.title,
                author: starter.author,
                genre: starter.genre,
                currentPages: 0,
                totalPages: starter.totalPages,
                rating: 0,
                completed: false,
                profileId: state.activeProfileId || "all",
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            showToast(`Added "${starter.title}" to your shelf!`, "success");
        });
    });

    container.querySelectorAll(".sch-book-prog-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const book = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (!book || !state.householdId) return;
            const tot = Math.max(1, Number(book.totalPages) || 100);
            const nextPages = btn.dataset.finish
                ? tot
                : Math.min(tot, (Number(book.currentPages) || 0) + (Number(btn.dataset.delta) || 10));
            await updateDoc(householdDocRef(state.householdId, "schoolWork", book.id), {
                currentPages: nextPages,
                completed: nextPages >= tot
            });
            if (nextPages >= tot) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 12, rect.top + 8);
                showToast(`Finished "${book.title}"! +5 stars ⭐`, "success");
            }
        });
    });

    container.querySelectorAll("[data-sch-book-rate]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId), {
                rating: Number(btn.dataset.schBookRate) || 5
            });
        });
    });

    // Flashcard Controls
    container.querySelector("#sch-load-cards-btn")?.addEventListener("click", async () => {
        if (!state.householdId) return;
        const starter = STARTER_FLASHCARDS_BY_LEVEL[activeLevelId] || STARTER_FLASHCARDS_BY_LEVEL.elementary;
        for (const c of starter) {
            await addDoc(householdCol(state.householdId, "schoolWork"), {
                kind: "flashcard",
                title: c.front,
                front: c.front,
                back: c.back,
                subject: c.subject,
                mastered: false,
                profileId: state.activeProfileId || "all",
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
        }
        showToast("Starter flashcard deck loaded! Tap to flip 🃏", "success");
    });

    container.querySelector("#sch-flash-subject")?.addEventListener("change", (e) => {
        flashSubjectFilter = e.target.value || "all";
        flashCardIdx = 0;
        flashIsFlipped = false;
        renderSchool(container, navigate, { animate: false });
    });

    container.querySelector("#sch-active-flashcard")?.addEventListener("click", (e) => {
        flashIsFlipped = !flashIsFlipped;
        e.currentTarget.classList.toggle("is-flipped", flashIsFlipped);
    });

    container.querySelector("#sch-card-prev")?.addEventListener("click", () => {
        const len = (flashSubjectFilter === "all" ? flashcardItems : flashcardItems.filter((c) => (c.subject || "General") === flashSubjectFilter)).length;
        if (len === 0) return;
        flashCardIdx = (flashCardIdx - 1 + len) % len;
        flashIsFlipped = false;
        renderSchool(container, navigate, { animate: false });
    });
    container.querySelector("#sch-card-next")?.addEventListener("click", () => {
        const len = (flashSubjectFilter === "all" ? flashcardItems : flashcardItems.filter((c) => (c.subject || "General") === flashSubjectFilter)).length;
        if (len === 0) return;
        flashCardIdx = (flashCardIdx + 1) % len;
        flashIsFlipped = false;
        renderSchool(container, navigate, { animate: false });
    });
    container.querySelector("#sch-card-master-btn")?.addEventListener("click", async (e) => {
        if (!state.householdId) return;
        const card = state.schoolWork.find((x) => x.id === e.currentTarget.dataset.schId);
        if (!card) return;
        const nextVal = !card.mastered;
        await updateDoc(householdDocRef(state.householdId, "schoolWork", card.id), { mastered: nextVal });
        if (nextVal) {
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + 12, rect.top + 8);
            showToast("Card mastered! +1 star ⭐", "success");
        }
    });

    // Shared Checkboxes & CRUD
    container.querySelectorAll(".sch-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            if (!state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", cb.dataset.schId), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
                showToast("Awesome work! +2 stars ⭐", "success");
            }
        });
    });

    container.querySelectorAll(".sch-edit-assign-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openAssignmentModal(item);
        });
    });
    container.querySelectorAll(".sch-edit-course-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openCourseModal(item);
        });
    });
    container.querySelectorAll(".sch-edit-sched-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openSchoolScheduleModal(item.scheduleType || "class", item);
        });
    });
    container.querySelectorAll(".sch-edit-grade-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openGradeModal(item, activeLevelId);
        });
    });
    container.querySelectorAll(".sch-edit-book-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openBookModal(item);
        });
    });
    container.querySelectorAll(".sch-edit-lgoal-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openLearningGoalModal(item);
        });
    });
    container.querySelectorAll(".sch-edit-supply-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (item) openSupplyModal(item);
        });
    });

    container.querySelectorAll(".sch-supply-shop-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (!item) return;
            const added = await syncLowStockToGrocery({ name: item.title, category: "School Supplies" });
            showToast(added ? `Sent "${item.title}" to Shopping List!` : `"${item.title}" is already on your shopping list.`, "success");
        });
    });

    container.querySelectorAll(".sch-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            const ok = await confirmDeleteModal({
                title: "Delete school item?",
                itemName: item?.title || item?.subject || "School item"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId));
            showToast("Item removed.", "info");
        });
    });

    container.querySelectorAll(".sch-lgoal-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            if (!state.householdId) return;
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", sl.dataset.schId), {
                progress: val,
                completed: val >= 100
            });
        });
    });

    container.querySelector("#sch-supply-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.householdId) return;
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

    // Study Buddy Pomodoro Controls
    const syncTimerDOM = () => {
        const clk = container.querySelector("#sch-timer-clock");
        const pill = container.querySelector("#sch-mode-pill");
        const btn = container.querySelector("#sch-timer-toggle");
        if (clk) clk.textContent = fmtMMSS(studySecondsLeft);
        if (pill) pill.textContent = studyMode === "focus" ? "Deep Focus" : "Brain Break";
        if (btn) btn.textContent = studyRunning ? "⏸ Pause" : "▶ Start Focus";
    };

    container.querySelectorAll("[data-sch-pomo]").forEach((btn) => {
        btn.addEventListener("click", () => {
            cleanupSchoolTimers();
            const [f, b] = btn.dataset.schPomo.split("-").map(Number);
            studyFocusMins = f;
            studyBreakMins = b;
            studyMode = "focus";
            studySecondsLeft = f * 60;
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelector("#sch-timer-toggle")?.addEventListener("click", () => {
        if (studyRunning) {
            cleanupSchoolTimers();
            renderSchool(container, navigate, { animate: false });
        } else {
            studyRunning = true;
            syncTimerDOM();
            studyTimerInterval = setInterval(() => {
                studySecondsLeft--;
                if (studySecondsLeft <= 0) {
                    cleanupSchoolTimers();
                    if (studyMode === "focus") {
                        completedFocusSessions++;
                        studyMode = "break";
                        studySecondsLeft = studyBreakMins * 60;
                        showToast(`Focus done! Take a ${studyBreakMins}-minute brain break 🌟`, "success");
                    } else {
                        studyMode = "focus";
                        studySecondsLeft = studyFocusMins * 60;
                        showToast("Break finished! Ready for round two? ✨", "info");
                    }
                    renderSchool(container, navigate, { animate: false });
                    return;
                }
                syncTimerDOM();
            }, 1000);
        }
    });

    container.querySelector("#sch-timer-reset")?.addEventListener("click", () => {
        cleanupSchoolTimers();
        studyMode = "focus";
        studySecondsLeft = studyFocusMins * 60;
        renderSchool(container, navigate, { animate: false });
    });
}
