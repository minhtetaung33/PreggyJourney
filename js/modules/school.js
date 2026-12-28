// ============================================================================
// NestKnot — School & Learning Specialist Studio (Standalone)
// Exports: renderSchool(container, navigate, options), cleanupSchoolTimers()
// Age/Grade/College-Adaptive • Semester Multi-Day Classes • Open Library Search
// Expert Learning Hub • Pro Flip-Card Deck (Self-Quiz & Bulk Import)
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

// --- Open Library Live Search State ---
let bookSearchQuery = "";
let bookSearchResults = [];
let bookSearchLoading = false;
let bookSearchError = "";

// --- Final Grade Calculator State (College & Secondary) ---
let finalCalcCurrent = "88";
let finalCalcWeight = "30";
let finalCalcTarget = "90";

// --- Flashcard Flip Deck & Quiz State ---
let flashSubjectFilter = "all";
let flashCardIdx = 0;
let flashIsFlipped = false;
let flashQuizMode = false;
let flashQuizScore = 0;
let flashQuizAnswered = 0;
let flashQuizFeedback = "";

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
    skill:    { label: "Play / Activity", kwIcon: "sparkles", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300" }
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

// Expert Learning Platforms & Free Book Libraries by Stage
const EXPERT_PLATFORMS_BY_LEVEL = {
    preschool: [
        { name: "Storyline Online", badge: "Read-Aloud", url: "https://storylineonline.net/", desc: "Actors read illustrated children's books aloud with captions." },
        { name: "Unite for Literacy", badge: "Free Books", url: "https://www.uniteforliteracy.com/", desc: "Narration-rich picture books in dozens of languages." },
        { name: "PBS KIDS", badge: "Play & Learn", url: "https://pbskids.org/", desc: "Early phonics, counting games & kindness videos." },
        { name: "Open Library Kids", badge: "Borrow Free", url: "https://openlibrary.org/subjects/juvenile_fiction", desc: "Free digital library catalog for young readers." }
    ],
    elementary: [
        { name: "Khan Academy Kids", badge: "K–5 Lessons", url: "https://www.khanacademy.org/math", desc: "Step-by-step math, reading & mastery quests." },
        { name: "NASA Space Place", badge: "Science", url: "https://spaceplace.nasa.gov/", desc: "Interactive space missions, crafts & real missions." },
        { name: "NatGeo Kids", badge: "Nature", url: "https://kids.nationalgeographic.com/", desc: "Animals, geography & science articles." },
        { name: "Project Gutenberg", badge: "Classics", url: "https://www.gutenberg.org/", desc: "70,000+ free public-domain eBooks." }
    ],
    secondary: [
        { name: "Khan Academy", badge: "AP & Core", url: "https://www.khanacademy.org/", desc: "Algebra, calculus, biology, history & SAT prep." },
        { name: "PhET Simulations", badge: "Virtual Labs", url: "https://phet.colorado.edu/", desc: "Interactive physics, chemistry & math simulations." },
        { name: "CrashCourse", badge: "Video Guides", url: "https://thecrashcourse.com/", desc: "Structured study guides & topic overviews." },
        { name: "Open Library", badge: "Books", url: "https://openlibrary.org/", desc: "Search & borrow real editions online." }
    ],
    college: [
        { name: "MIT OpenCourseWare", badge: "Lectures", url: "https://ocw.mit.edu/", desc: "Full university syllabi, lecture notes & exams." },
        { name: "OpenStax", badge: "Textbooks", url: "https://openstax.org/", desc: "Free peer-reviewed college textbooks." },
        { name: "Google Scholar", badge: "Research", url: "https://scholar.google.com/", desc: "Academic papers, theses & citations." },
        { name: "ZoteroBib", badge: "Citations", url: "https://zbib.org/", desc: "Instant APA, MLA & Chicago citation generator." }
    ]
};

// Curated Offline Activity Ideas (Zero AI)
const AGE_ACTIVITY_IDEAS = {
    preschool: [
        { cat: "Sensory", title: "Color Treasure Hunt", mins: "15m", emoji: "🌈", desc: "Find 3 soft red, yellow, and blue toys around the room and sort them into bowls." },
        { cat: "Craft",   title: "Paper Plate Animal Mask", mins: "20m", emoji: "🦁", desc: "Use crayons, safe glue, and scrap paper ears to make a friendly jungle mask." },
        { cat: "Story",   title: "Puppet Show Retell", mins: "15m", emoji: "🧸", desc: "Use socks or plushies to act out your favorite bedtime picture book." },
        { cat: "Math",    title: "Snack Counting Train", mins: "10m", emoji: "🚂", desc: "Line up crackers or berries by size and count out loud from 1 to 10." },
        { cat: "Outdoor", title: "Leaf & Petal Walk", mins: "20m", emoji: "🍃", desc: "Collect 5 different leaves or flowers and notice big vs. tiny shapes." }
    ],
    elementary: [
        { cat: "STEM",     title: "Paper Airplane Distance Lab", mins: "25m", emoji: "✈️", desc: "Fold 3 wing styles, measure flights with a tape, and chart which glides farthest." },
        { cat: "Reading",  title: "Cozy Blanket Fort Read", mins: "20m", emoji: "⛺", desc: "Build a pillow fort and read 1 chapter aloud with funny character voices." },
        { cat: "Math",     title: "Kitchen Fraction Chef", mins: "20m", emoji: "🧁", desc: "Practice halves, thirds, and quarters while measuring oats, fruit, or water." },
        { cat: "Creative", title: "Comic Strip Storyboard", mins: "25m", emoji: "🎨", desc: "Draw a 4-panel comic summarizing today's reading or science topic." },
        { cat: "Vocab",    title: "Spelling Rainbow Write", mins: "15m", emoji: "✨", desc: "Write each spelling word 3 times in different colors to boost visual memory." }
    ],
    secondary: [
        { cat: "Recall",  title: "Feynman Teach-Back", mins: "20m", emoji: "🧠", desc: "Explain a tricky chapter out loud in 3 simple sentences without checking notes." },
        { cat: "Recall",  title: "Blurting Brain Dump", mins: "15m", emoji: "📝", desc: "Set a 5-min timer, write everything you recall about a topic, then fill gaps in a second color." },
        { cat: "Exam",    title: "Timed Mini-Quiz Drill", mins: "25m", emoji: "⏱️", desc: "Solve 5 practice problems under exam timing, then mark the exact step that slowed you down." },
        { cat: "Writing", title: "Essay Outline Sprint", mins: "20m", emoji: "📚", desc: "Draft a sharp thesis + 3 topic sentences with one piece of evidence each." }
    ],
    college: [
        { cat: "Recall",  title: "Active Recall Question Map", mins: "30m", emoji: "🎓", desc: "Turn lecture headings into exam-style questions and test yourself before re-reading slides." },
        { cat: "Exam",    title: "Past-Paper Simulation", mins: "50m", emoji: "📊", desc: "Run a closed-notes sprint on old problem sets and log error patterns for office hours." },
        { cat: "Writing", title: "Citation & Source Sprint", mins: "25m", emoji: "🔖", desc: "Gather 3 peer-reviewed sources, paste DOI links into Reading notes, and draft key quotes." },
        { cat: "Focus",   title: "Weekly Syllabus Check-In", mins: "15m", emoji: "📅", desc: "Sync next week's lab, paper, and exam weights so nothing sneaks up before midterms." }
    ]
};

const STARTER_BOOKS_BY_LEVEL = {
    preschool: [
        { title: "Goodnight Moon", author: "Margaret Wise Brown", totalPages: 32, genre: "Picture Book", readUrl: "https://openlibrary.org/" },
        { title: "The Very Hungry Caterpillar", author: "Eric Carle", totalPages: 26, genre: "Counting & Nature", readUrl: "https://openlibrary.org/" },
        { title: "The Velveteen Rabbit", author: "Margery Williams", totalPages: 48, genre: "Classic Story", readUrl: "https://www.gutenberg.org/ebooks/11757" }
    ],
    elementary: [
        { title: "Alice's Adventures in Wonderland", author: "Lewis Carroll", totalPages: 192, genre: "Classic Fiction", readUrl: "https://www.gutenberg.org/ebooks/11" },
        { title: "Peter Pan", author: "J.M. Barrie", totalPages: 224, genre: "Adventure", readUrl: "https://www.gutenberg.org/ebooks/16" },
        { title: "Anne of Green Gables", author: "L.M. Montgomery", totalPages: 304, genre: "Fiction", readUrl: "https://www.gutenberg.org/ebooks/45" }
    ],
    secondary: [
        { title: "Pride and Prejudice", author: "Jane Austen", totalPages: 279, genre: "Literature", readUrl: "https://www.gutenberg.org/ebooks/1342" },
        { title: "Frankenstein", author: "Mary Shelley", totalPages: 280, genre: "Sci-Fi / Gothic", readUrl: "https://www.gutenberg.org/ebooks/84" },
        { title: "The Time Machine", author: "H.G. Wells", totalPages: 118, genre: "Sci-Fi", readUrl: "https://www.gutenberg.org/ebooks/35" }
    ],
    college: [
        { title: "Principles of Economics", author: "OpenStax", totalPages: 520, genre: "Textbook", readUrl: "https://openstax.org/details/books/principles-economics-3e" },
        { title: "Introduction to Psychology", author: "OpenStax", totalPages: 480, genre: "Textbook", readUrl: "https://openstax.org/details/books/psychology-2e" },
        { title: "The Art of War", author: "Sun Tzu", totalPages: 120, genre: "Strategy / History", readUrl: "https://www.gutenberg.org/ebooks/132" }
    ]
};

const STARTER_FLASHCARDS_BY_LEVEL = {
    preschool: [
        { subject: "Colors", front: "Red + Yellow = ?", back: "Orange! 🧡" },
        { subject: "Letters", front: "What sound does 'S' make?", back: "Ssss like a smiling snake! 🐍" },
        { subject: "Numbers", front: "Count the fingers on one hand!", back: "1, 2, 3, 4, 5! ✋" }
    ],
    elementary: [
        { subject: "Math", front: "7 × 8 = ?", back: "56! (Tip: 5-6-7-8)" },
        { subject: "Science", front: "What do plants need for photosynthesis?", back: "Sunlight, water & carbon dioxide 🌱" },
        { subject: "Grammar", front: "What is a noun?", back: "A person, place, thing, or idea!" }
    ],
    secondary: [
        { subject: "Biology", front: "Powerhouse of the cell?", back: "Mitochondria — generates ATP energy!" },
        { subject: "Algebra", front: "Slope-intercept form?", back: "y = mx + b (m = slope, b = y-intercept)" },
        { subject: "History", front: "Why use active recall over re-reading?", back: "Retrieving info strengthens long-term memory pathways!" }
    ],
    college: [
        { subject: "Study Skills", front: "What is spaced repetition?", back: "Reviewing material at expanding intervals right before forgetting." },
        { subject: "Statistics", front: "What does a p-value < 0.05 indicate?", back: "Statistically significant evidence against the null hypothesis." },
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
// HELPERS: CLASSIFICATION, SEMESTER MATH, GPA & STUDY BUDDY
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
    return { pct, status };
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

function renderKawaiiStudyBuddy(levelId = "elementary", running = false) {
    const accentByLevel = {
        preschool:  { a: "#fde047", b: "#fb7185" },
        elementary: { a: "#38bdf8", b: "#a855f7" },
        secondary:  { a: "#818cf8", b: "#ec4899" },
        college:    { a: "#6366f1", b: "#14b8a6" }
    };
    const theme = accentByLevel[levelId] || accentByLevel.elementary;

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
        if (!rawTrackers[activeSchoolTab]) showAllSchoolTabs = true;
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

    const boxAnim = animate ? "stagger-box" : "";

    container.innerHTML = `
        <style>
            @keyframes schBuddyFloat { 0%, 100% { transform: translateY(0px) rotate(-1deg); } 50% { transform: translateY(-4px) rotate(1.5deg); } }
            @keyframes schBuddyBounce { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-5px) scale(1.06); } }
            .sch-buddy-float { animation: schBuddyFloat 3.4s ease-in-out infinite; }
            .sch-buddy-bounce { animation: schBuddyBounce 0.95s ease-in-out infinite; }
            .sch-flashcard-scene { perspective: 1100px; }
            .sch-flashcard-inner { position: relative; width: 100%; min-height: 185px; transform-style: preserve-3d; transition: transform 0.55s cubic-bezier(0.34, 1.45, 0.64, 1); cursor: pointer; }
            .sch-flashcard-inner.is-flipped { transform: rotateY(180deg); }
            .sch-flashcard-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1.5rem; border-radius: 1.5rem; }
            .sch-flashcard-back { transform: rotateY(180deg); }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(56,189,248,0.18), rgba(99,102,241,0.14), rgba(20,184,166,0.10));">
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
                                Semester-aware multi-day classes, real Open Library books, expert learning hubs &amp; Anki/Quiz flashcards.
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
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text mr-1">Learner:</span>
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

            <!-- 3. 4 KPI ORBS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-sch-tab-jump="assignments" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isPreschool ? "Play Quests" : "Open Due"}</span>
                        ${overdueCount > 0 ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500">${overdueCount} late</span>` : `<span>📚</span>`}
                    </div>
                    <p class="font-display text-2xl font-extrabold">${openAssignments.length}</p>
                    <p class="text-[11px] muted-text">${completedAssignments} completed total</p>
                </button>

                ${(isPreschool || isElementary) ? `
                    <button type="button" data-sch-tab-jump="grades" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Stars Earned</span>
                        <p class="font-display text-2xl font-extrabold text-amber-500">${totalStars}</p>
                        <p class="text-[11px] muted-text">${gradeItems.length} skill / rubric check${gradeItems.length === 1 ? "" : "s"}</p>
                    </button>
                ` : `
                    <button type="button" data-sch-tab-jump="grades" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isSecondary ? "Weighted GPA" : "Semester GPA"}</span>
                        <p class="font-display text-2xl font-extrabold accent-gradient-text">${isSecondary ? (gpaInfo.weightedGpa ?? "--") : (gpaInfo.gpa ?? "--")}</p>
                        <p class="text-[11px] muted-text">${gpaInfo.avgPct !== null ? `${gpaInfo.avgPct}% avg • ${gpaInfo.totalCredits} cr` : "Log courses/grades"}</p>
                    </button>
                `}

                <button type="button" data-sch-tab-jump="reading" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isPreschool ? "Storybooks" : "Reading Shelf"}</span>
                    <p class="font-display text-2xl font-extrabold">${finishedBooks}/${readingItems.length}</p>
                    <p class="text-[11px] muted-text">${readingItems.reduce((s, b) => s + (Number(b.currentPages) || 0), 0)} pages read</p>
                </button>

                <button type="button" data-sch-tab-jump="${nextExam ? "assignments" : "study"}" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 5;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${nextExam ? "Next Exam / Proj" : "Flashcards"}</span>
                    <p class="font-display text-2xl font-extrabold ${nextExamDays !== null && nextExamDays <= 3 ? "text-rose-500" : ""}">
                        ${nextExam ? (nextExamDays === 0 ? "Today!" : `${nextExamDays}d`) : `${masteredCards}/${flashcardItems.length}`}
                    </p>
                    <p class="text-[11px] muted-text truncate">${nextExam ? escapeHtml(nextExam.title) : "Mastered cards"}</p>
                </button>
            </section>

            <!-- 4. SUBTAB BAR -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${schoolTrackers.assignments ? `<button type="button" data-sch-tab="assignments" class="subtab-btn ${activeSchoolTab === "assignments" ? "active font-bold" : ""}">📝 ${isPreschool ? "Play & Quests" : "Assignments"} (${openAssignments.length})</button>` : ""}
                    ${schoolTrackers.schedule ? `<button type="button" data-sch-tab="schedule" class="subtab-btn ${activeSchoolTab === "schedule" ? "active font-bold" : ""}">📅 ${isCollege ? "Courses & Semesters" : "Classes & Clubs"} (${scheduleItems.length + courseItems.length})</button>` : ""}
                    ${schoolTrackers.grades ? `<button type="button" data-sch-tab="grades" class="subtab-btn ${activeSchoolTab === "grades" ? "active font-bold" : ""}">🎓 ${isPreschool ? "Skill Stars" : isElementary ? "Report Card" : "Grades & GPA"}</button>` : ""}
                    ${schoolTrackers.reading ? `<button type="button" data-sch-tab="reading" class="subtab-btn ${activeSchoolTab === "reading" ? "active font-bold" : ""}">📖 Reading (${readingItems.length})</button>` : ""}
                    ${schoolTrackers.study ? `<button type="button" data-sch-tab="study" class="subtab-btn ${activeSchoolTab === "study" ? "active font-bold" : ""}">🧠 Study, Cards &amp; Hubs</button>` : ""}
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
            if (targetEl) highlightTargetElement(targetEl);
        });
    }
}

// ============================================================================
// TAB 1: ASSIGNMENTS & ACTIVITY IDEAS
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
                    <div class="flex justify-center">${renderKawaiiStudyBuddy(levelId, false)}</div>
                    <h3 class="font-display font-bold text-lg">${isPreschool ? "Ready for a playful day!" : "All clear on assignments!"}</h3>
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

            <section class="surface-card rounded-3xl p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-base">${isPreschool || isElementary ? "🎨 Curated Fun Learning &amp; Play Ideas" : "💡 Curated Active-Study Sprint Ideas"}</h2>
                    <div class="flex flex-wrap gap-1">
                        ${ideaCats.map((c) => `<button type="button" data-sch-idea-cat="${escapeHtml(c)}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${activityFilterCat === c ? "app-pill" : "btn-secondary"}">${c === "all" ? "All" : escapeHtml(c)}</button>`).join("")}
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
                                <p class="text-[11.5px] secondary-text">${escapeHtml(idea.desc)}</p>
                            </div>
                            <button type="button" data-sch-plan-idea="${idx}" class="btn-secondary w-full py-1.5 rounded-full text-[11px] font-bold">+ Plan Today</button>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 2: SEMESTER-AWARE COURSES & MULTI-DAY CLASSES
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
// TAB 3: GRADES, RUBRICS & FINAL EXAM CALCULATOR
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
                    ${filteredGrades.map((g) => {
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
// TAB 4: READING SHELF + LIVE OPEN LIBRARY BOOK SEARCH
// ============================================================================

function renderReadingShelfTab(readingItems, levelId) {
    const starterBooks = STARTER_BOOKS_BY_LEVEL[levelId] || STARTER_BOOKS_BY_LEVEL.elementary;

    return `
        <div class="space-y-5">
            <!-- Live Open Library Book Search -->
            <section class="surface-card rounded-3xl p-5 space-y-3.5" style="background: linear-gradient(135deg, rgba(14,165,233,0.12), rgba(99,102,241,0.08));">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-base">🔎 Search Real Books (Open Library)</h2>
                        <p class="text-xs muted-text">Find real titles, covers, page counts &amp; free borrow/read links—add straight to your shelf.</p>
                    </div>
                    <button type="button" id="sch-add-book-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Manual Book</button>
                </div>
                <form id="sch-book-search-form" class="flex gap-2">
                    <input type="search" id="sch-book-search-input" value="${escapeHtml(bookSearchQuery)}" class="app-input flex-1 px-4 py-2 rounded-full text-sm" placeholder="Search title, author, or topic (e.g., Atomic Habits, Calculus, Dinos)...">
                    <button type="submit" class="btn-primary px-5 rounded-full text-xs font-bold">${bookSearchLoading ? "Searching..." : "Search"}</button>
                </form>
                ${bookSearchError ? `<p class="text-xs font-semibold text-rose-500">${escapeHtml(bookSearchError)}</p>` : ""}
                ${bookSearchResults.length > 0 ? `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        ${bookSearchResults.map((bk, idx) => `
                            <div class="subtle-card p-3 flex items-start gap-3">
                                ${bk.coverUrl
                                    ? `<img src="${escapeHtml(bk.coverUrl)}" alt="" class="w-12 h-16 object-cover rounded-lg flex-shrink-0 border app-border">`
                                    : `<div class="w-12 h-16 rounded-lg subtle-card flex items-center justify-center text-lg flex-shrink-0">📖</div>`
                                }
                                <div class="min-w-0 flex-1 space-y-1">
                                    <p class="font-bold text-xs sm:text-sm truncate">${escapeHtml(bk.title)}</p>
                                    <p class="text-[11px] muted-text truncate">${escapeHtml(bk.author)}${bk.year ? ` • ${bk.year}` : ""} • ${bk.totalPages}p</p>
                                    <div class="flex flex-wrap items-center gap-2 pt-1">
                                        <button type="button" data-sch-import-lib="${idx}" class="btn-primary px-2.5 py-1 rounded-full text-[10.5px] font-bold">+ Add to Shelf</button>
                                        <a href="${escapeHtml(bk.readUrl)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline">Read / Borrow ↗</a>
                                    </div>
                                </div>
                            </div>
                        `).join("")}
                    </div>
                ` : ""}
            </section>

            <!-- Saved Reading Shelf -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <h2 class="font-display font-bold text-lg">📖 Your Reading Shelf (${readingItems.length})</h2>
                ${readingItems.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">Search Open Library above or add a starter book below.</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        ${readingItems.map((b) => {
                            const cur = Number(b.currentPages) || 0;
                            const tot = Math.max(1, Number(b.totalPages) || 100);
                            const pct = Math.min(100, Math.round((cur / tot) * 100));
                            return `
                                <article data-school-card="${escapeHtml(b.id)}" class="subtle-card p-4 flex items-start gap-3">
                                    ${b.coverUrl ? `<img src="${escapeHtml(b.coverUrl)}" alt="" class="w-12 h-16 object-cover rounded-lg flex-shrink-0 border app-border">` : ""}
                                    <div class="min-w-0 flex-1 space-y-2">
                                        <div class="flex items-start justify-between gap-2">
                                            <div class="min-w-0">
                                                <p class="font-display font-bold text-sm truncate">${escapeHtml(b.title)}</p>
                                                <p class="text-[11px] muted-text truncate">${escapeHtml(b.author || "")}${b.genre ? ` • ${escapeHtml(b.genre)}` : ""}</p>
                                            </div>
                                            <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" data-sch-id="${escapeHtml(b.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                        </div>
                                        <div>
                                            <div class="flex justify-between text-[10.5px] font-semibold mb-1"><span>${cur}/${tot}p</span><span>${pct}%</span></div>
                                            <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden"><div class="h-full rounded-full bg-sky-500" style="width:${pct}%"></div></div>
                                        </div>
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <button type="button" class="sch-book-prog-btn btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-bold" data-sch-id="${escapeHtml(b.id)}" data-delta="15">+15p</button>
                                            <button type="button" class="sch-book-prog-btn btn-secondary px-2.5 py-0.5 rounded-full text-[10.5px] font-bold" data-sch-id="${escapeHtml(b.id)}" data-finish="1">✓ Done</button>
                                            ${b.readUrl ? `<a href="${escapeHtml(safeHref(b.readUrl))}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline ml-auto">Read ↗</a>` : ""}
                                        </div>
                                    </div>
                                </article>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <!-- Starter Picks -->
            <section class="surface-card rounded-3xl p-5 space-y-3">
                <h3 class="font-display font-bold text-sm">✨ Free Starter Books for This Stage</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                    ${starterBooks.map((bk, idx) => `
                        <div class="subtle-card p-3.5 flex flex-col justify-between gap-2">
                            <div>
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">${escapeHtml(bk.genre)}</span>
                                <p class="font-bold text-sm mt-1.5">${escapeHtml(bk.title)}</p>
                                <p class="text-[11px] muted-text">${escapeHtml(bk.author)} • ${bk.totalPages}p</p>
                            </div>
                            <div class="flex items-center gap-2">
                                <button type="button" data-sch-add-starter-book="${idx}" class="btn-secondary flex-1 py-1.5 rounded-full text-[11px] font-bold">+ Add</button>
                                <a href="${escapeHtml(bk.readUrl)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline">Read ↗</a>
                            </div>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 5: STUDY TIMER, ANKI/QUIZ FLIP-CARDS, EXPERT LEARNING HUB & SUPPLIES
// ============================================================================

function renderStudyCardsAndSuppliesTab(flashcardItems, learningGoals, supplyItems, levelId) {
    const platforms = EXPERT_PLATFORMS_BY_LEVEL[levelId] || EXPERT_PLATFORMS_BY_LEVEL.elementary;
    const subjects = Array.from(new Set(flashcardItems.map((c) => c.subject || "General")));
    const filteredCards = flashSubjectFilter === "all" ? flashcardItems : flashcardItems.filter((c) => (c.subject || "General") === flashSubjectFilter);
    if (flashCardIdx >= filteredCards.length) flashCardIdx = 0;
    const currentCard = filteredCards[flashCardIdx] || null;

    const quizChoices = (flashQuizMode && currentCard && flashcardItems.length >= 2)
        ? Array.from(new Set([
            currentCard.back || "",
            ...flashcardItems.filter((c) => c.id !== currentCard.id).map((c) => c.back || "").filter(Boolean)
        ])).slice(0, 4).sort((a, b) => a.localeCompare(b))
        : [];

    return `
        <div class="space-y-5">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <!-- Left: Pomodoro + Anki/Quiz Flip-Card Deck -->
                <div class="lg:col-span-6 space-y-5">
                    <section class="surface-card rounded-3xl p-5 text-center space-y-3.5">
                        <div class="flex items-center justify-between text-left">
                            <div class="flex items-center gap-2.5">
                                ${renderKawaiiStudyBuddy(levelId, studyRunning)}
                                <div>
                                    <h2 class="font-display font-bold text-lg">Study Buddy Timer</h2>
                                    <p class="text-xs muted-text">Focus &amp; brain-break intervals.</p>
                                </div>
                            </div>
                            <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">${completedFocusSessions} done</span>
                        </div>
                        <p id="sch-timer-clock" class="font-mono text-5xl font-extrabold py-1">${fmtMMSS(studySecondsLeft)}</p>
                        <div class="flex flex-wrap justify-center gap-1.5">
                            <button type="button" data-sch-pomo="15-3" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">15 / 3</button>
                            <button type="button" data-sch-pomo="25-5" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">25 / 5</button>
                            <button type="button" data-sch-pomo="50-10" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">50 / 10</button>
                        </div>
                        <div class="flex gap-2">
                            <button type="button" id="sch-timer-toggle" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${studyRunning ? "⏸ Pause" : "▶ Start Focus"}</button>
                            <button type="button" id="sch-timer-reset" class="btn-secondary px-4 py-2.5 rounded-full text-sm font-bold">↺ Reset</button>
                        </div>
                    </section>

                    <section class="surface-card rounded-3xl p-5 space-y-3.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h2 class="font-display font-bold text-lg">🃏 Flip-Card Deck</h2>
                            <div class="flex flex-wrap gap-1.5">
                                <button type="button" id="sch-quiz-toggle-btn" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${flashQuizMode ? "app-pill" : "btn-secondary"}">${flashQuizMode ? "📝 Quiz On" : "📝 Self-Quiz"}</button>
                                <button type="button" id="sch-bulk-import-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">📋 Bulk Import</button>
                                <button type="button" id="sch-add-card-btn" class="btn-primary px-3 py-1 rounded-full text-[11px] font-bold">+ Card</button>
                            </div>
                        </div>

                        ${flashcardItems.length === 0 ? `<button type="button" id="sch-load-cards-btn" class="btn-secondary w-full py-2.5 rounded-2xl text-xs font-bold">✨ Load Starter Cards</button>` : ""}

                        ${subjects.length > 1 ? `
                            <select id="sch-flash-subject" class="app-input w-full px-3 py-1.5 rounded-full text-xs font-semibold">
                                <option value="all">All Subjects (${flashcardItems.length})</option>
                                ${subjects.map((sub) => `<option value="${escapeHtml(sub)}" ${flashSubjectFilter === sub ? "selected" : ""}>${escapeHtml(sub)}</option>`).join("")}
                            </select>
                        ` : ""}

                        ${currentCard ? `
                            <div data-school-card="${escapeHtml(currentCard.id)}" class="sch-flashcard-scene">
                                <div id="sch-active-flashcard" class="sch-flashcard-inner ${flashIsFlipped ? "is-flipped" : ""}">
                                    <div class="sch-flashcard-face subtle-card border-indigo-400/35">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full app-pill mb-2">${escapeHtml(currentCard.subject || "Study")}</span>
                                        <p class="font-display font-bold text-lg">${escapeHtml(currentCard.front || currentCard.title)}</p>
                                        <span class="text-[10.5px] muted-text mt-3">Tap to flip ✨</span>
                                    </div>
                                    <div class="sch-flashcard-face sch-flashcard-back subtle-card border-emerald-400/45">
                                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 mb-2">Answer</span>
                                        <p class="font-display font-bold text-lg">${escapeHtml(currentCard.back || "")}</p>
                                    </div>
                                </div>
                            </div>

                            ${flashQuizMode && quizChoices.length >= 2 ? `
                                <div class="space-y-1.5 pt-1">
                                    <p class="text-[10.5px] font-extrabold muted-text">Quiz Score: ${flashQuizScore}/${flashQuizAnswered}${flashQuizFeedback ? ` • ${escapeHtml(flashQuizFeedback)}` : ""}</p>
                                    <div class="grid grid-cols-1 gap-1.5">
                                        ${quizChoices.map((ch) => `<button type="button" data-sch-quiz-pick="${escapeHtml(ch)}" class="btn-secondary w-full text-left px-3 py-2 rounded-xl text-xs font-semibold">${escapeHtml(ch)}</button>`).join("")}
                                    </div>
                                </div>
                            ` : ""}

                            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div class="flex items-center gap-1.5">
                                    <button type="button" id="sch-card-prev" class="icon-btn w-8 h-8 rounded-full font-bold text-xs">‹</button>
                                    <span class="text-xs font-extrabold tabular-nums">${flashCardIdx + 1} / ${filteredCards.length}</span>
                                    <button type="button" id="sch-card-next" class="icon-btn w-8 h-8 rounded-full font-bold text-xs">›</button>
                                </div>
                                <div class="flex items-center gap-1">
                                    <button type="button" class="sch-recall-btn btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold" data-sch-id="${escapeHtml(currentCard.id)}" data-mastered="false">Again</button>
                                    <button type="button" class="sch-recall-btn px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" data-sch-id="${escapeHtml(currentCard.id)}" data-mastered="true">${currentCard.mastered ? "✓ Mastered" : "Got It"}</button>
                                    <button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(currentCard.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </div>
                        ` : ""}
                    </section>
                </div>

                <!-- Right: Expert Learning Hub + Goals + Supplies -->
                <div class="lg:col-span-6 space-y-5">
                    <section class="surface-card rounded-3xl p-5 space-y-3">
                        <h2 class="font-display font-bold text-base">🎓 Expert Learning Hub &amp; Tools</h2>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            ${platforms.map((pl) => `
                                <a href="${escapeHtml(pl.url)}" target="_blank" rel="noopener noreferrer" class="subtle-card p-3 space-y-1 hover:border-blue-400 transition-all block">
                                    <div class="flex items-center justify-between gap-1">
                                        <span class="font-bold text-xs sm:text-sm">${escapeHtml(pl.name)}</span>
                                        <span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(pl.badge)}</span>
                                    </div>
                                    <p class="text-[11px] muted-text leading-snug">${escapeHtml(pl.desc)}</p>
                                </a>
                            `).join("")}
                        </div>
                    </section>

                    <section class="surface-card rounded-3xl p-5 space-y-3">
                        <div class="flex items-center justify-between">
                            <h2 class="font-display font-bold text-base">🌟 Learning Goals</h2>
                            <button type="button" id="sch-add-lgoal-btn" class="btn-secondary px-3 py-1 rounded-full text-xs font-bold">+ Goal</button>
                        </div>
                        ${learningGoals.map((lg) => `
                            <div data-school-card="${escapeHtml(lg.id)}" class="subtle-card p-3 space-y-1.5">
                                <div class="flex items-center justify-between text-xs font-bold">
                                    <span class="truncate">${escapeHtml(lg.title)}</span>
                                    <span>${Number(lg.progress) || 0}%</span>
                                </div>
                                <input type="range" min="0" max="100" step="5" value="${Number(lg.progress) || 0}" class="sch-lgoal-slider w-full accent-blue-500" data-sch-id="${escapeHtml(lg.id)}">
                            </div>
                        `).join("")}
                    </section>

                    <section class="surface-card rounded-3xl p-5 space-y-3">
                        <h2 class="font-display font-bold text-base">🎒 Supplies</h2>
                        <form id="sch-supply-form" class="flex gap-2">
                            <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add supply (calculator, lab goggles)...">
                            <button type="submit" class="btn-primary px-4 rounded-full text-xs font-bold">Add</button>
                        </form>
                        <div class="space-y-1.5">
                            ${supplyItems.map((sup) => `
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
        </div>
    `;
}

// ============================================================================
// MODALS (ASSIGNMENT, COURSE, SEMESTER MULTI-DAY CLASS, GRADE, BOOK, BULK CARDS)
// ============================================================================

function openAssignmentModal(existing = null, defaultKind = "homework") {
    const isEdit = Boolean(existing);
    const a = existing || { kind: defaultKind, title: "", subject: "", dueDate: getTodayISO(), profileId: state.activeProfileId || "all", notes: "" };
    openModal(isEdit ? "Edit School Item" : "Add Homework, Exam or Activity", `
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
                const payload = {
                    kind: "course",
                    title: fd.get("title").trim(),
                    courseCode: (fd.get("courseCode") || "").trim(),
                    credits: Number(fd.get("credits")) || 3,
                    term: (fd.get("term") || "Current Term").trim(),
                    startDate: fd.get("startDate") || "",
                    endDate: fd.get("endDate") || "",
                    instructor: (fd.get("instructor") || "").trim(),
                    instructorEmail: (fd.get("instructorEmail") || "").trim(),
                    officeHours: (fd.get("officeHours") || "").trim(),
                    location: (fd.get("location") || "").trim(),
                    syllabusUrl: (fd.get("syllabusUrl") || "").trim(),
                    profileId: fd.get("profileId") || "all",
                    updatedAt: serverTimestamp()
                };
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
    const s = existing || { scheduleType: defaultType, profileId: state.activeProfileId || "all", title: "", daysOfWeek: ["Monday", "Wednesday"], startTime: "09:00", endTime: "10:15", startDate: "", endDate: "", location: "", dueDate: "" };
    const pickedDays = new Set(getScheduleDaysList(s));

    openModal(isEdit ? "Edit Class / Club" : "Add Semester Class / Multi-Day Block", `
        <form id="sch-sched-form" class="space-y-3">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="scheduleType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${Object.entries(SCHOOL_SCHEDULE_META).map(([k, m]) => `<option value="${k}" ${s.scheduleType === k ? "selected" : ""}>${m.label}</option>`).join("")}</select>
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(s.profileId || "all", true)}</select>
            </div>
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Architecture Studio, Calculus II, Piano">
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
            bodyEl.querySelectorAll("[data-sch-day]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const d = btn.dataset.schDay;
                    if (pickedDays.has(d)) pickedDays.delete(d);
                    else pickedDays.add(d);
                    btn.className = `px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}`;
                });
            });
            bodyEl.querySelector("#sch-sched-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const daysArr = Array.from(pickedDays);
                const payload = {
                    kind: "schedule",
                    scheduleType: fd.get("scheduleType"),
                    meetingScope: "school",
                    profileId: fd.get("profileId") || "all",
                    title: fd.get("title").trim(),
                    dayOfWeek: daysArr[0] || "Monday",
                    daysOfWeek: daysArr.length > 0 ? daysArr : ["Monday"],
                    startTime: fd.get("startTime") || "",
                    endTime: fd.get("endTime") || "",
                    startDate: fd.get("startDate") || "",
                    endDate: fd.get("endDate") || "",
                    location: (fd.get("location") || "").trim(),
                    dueDate: "",
                    updatedAt: serverTimestamp()
                };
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

function openBookModal(existing = null) {
    const b = existing || { title: "", author: "", genre: "", currentPages: 0, totalPages: 200, readUrl: "", profileId: state.activeProfileId || "all" };
    openModal("Add Book", `
        <form id="sch-book-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(b.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Book Title">
            <div class="grid grid-cols-2 gap-2">
                <input name="author" value="${escapeHtml(b.author || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Author">
                <input name="genre" value="${escapeHtml(b.genre || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Genre">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <input type="number" name="currentPages" min="0" value="${escapeHtml(String(b.currentPages || 0))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Current Page">
                <input type="number" name="totalPages" min="1" required value="${escapeHtml(String(b.totalPages || 200))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Total Pages">
            </div>
            <input type="url" name="readUrl" value="${escapeHtml(b.readUrl || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Read / Borrow Link (optional)">
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-book-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Book</button>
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
                await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "reading", title: fd.get("title").trim(), author: (fd.get("author") || "").trim(), genre: (fd.get("genre") || "").trim(), readUrl: (fd.get("readUrl") || "").trim(), currentPages: Math.min(cur, tot), totalPages: tot, completed: cur >= tot, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Added to Reading Shelf!", "success");
            });
        }
    });
}

function openFlashcardModal() {
    openModal("Add Flashcard", `
        <form id="sch-card-form" class="space-y-3">
            <input name="subject" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Subject (e.g., Biology, Spanish)">
            <textarea name="front" rows="2" required class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="Front / Question..."></textarea>
            <textarea name="back" rows="2" required class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="Back / Answer..."></textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-card-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Card</button>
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
                await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "flashcard", title: front, front, back: fd.get("back").trim(), subject: (fd.get("subject") || "General").trim(), mastered: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
                closeModal();
                showToast("Flashcard added!", "success");
            });
        }
    });
}

function openBulkImportCardsModal() {
    openModal("📋 Bulk Import Flashcards", `
        <form id="sch-bulk-form" class="space-y-3">
            <p class="text-xs muted-text">Paste one card per line using <strong>-</strong> or <strong>|</strong> between Front and Back (great for Quizlet/study guide exports).</p>
            <input name="subject" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Subject (e.g., Anatomy, Vocab)">
            <textarea name="lines" rows="6" required class="app-input w-full px-3.5 py-2 rounded-2xl text-xs font-mono" placeholder="Osmosis - Movement of water across a membrane&#10;Mitosis - Cell division producing two identical cells"></textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="sch-bulk-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Import Deck</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#sch-bulk-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#sch-bulk-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const sub = (fd.get("subject") || "General").trim();
                const lines = String(fd.get("lines") || "").split("\n").map((l) => l.trim()).filter(Boolean);
                let count = 0;
                for (const line of lines) {
                    const sep = line.includes(" | ") ? " | " : line.includes(" - ") ? " - " : null;
                    if (!sep) continue;
                    const [front, ...rest] = line.split(sep);
                    const back = rest.join(sep).trim();
                    if (!front.trim() || !back) continue;
                    await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "flashcard", title: front.trim(), front: front.trim(), back, subject: sub, mastered: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
                    count++;
                }
                closeModal();
                showToast(count > 0 ? `Imported ${count} flashcard(s)!` : "Use 'Front - Back' format per line.", count > 0 ? "success" : "warning");
            });
        }
    });
}

function openLearningGoalModal() {
    openModal("New Learning Goal", `
        <form id="sch-lgoal-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Master Multiplication, Finish Thesis">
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
                showToast("Learning goal saved!", "success");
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
    container.querySelector("#sch-bulk-import-btn")?.addEventListener("click", () => openBulkImportCardsModal());
    container.querySelector("#sch-add-lgoal-btn")?.addEventListener("click", () => openLearningGoalModal());

    container.querySelectorAll("[data-sch-level]").forEach((btn) => btn.addEventListener("click", () => { levelPreviewOverride = btn.dataset.schLevel || ""; renderSchool(container, navigate, { animate: false }); }));
    container.querySelector("#sch-save-level-btn")?.addEventListener("click", async () => {
        if (!focusedProfile || !state.householdId || !levelPreviewOverride) return;
        const suggested = (SCHOOL_GRADE_SUGGESTIONS[levelPreviewOverride] || [])[0] || "";
        await updateDoc(householdDocRef(state.householdId, "profiles", focusedProfile.id), { schoolLevel: levelPreviewOverride, schoolGrade: focusedProfile.schoolGrade || suggested, updatedAt: serverTimestamp() });
        levelPreviewOverride = "";
        showToast(`Saved stage to ${focusedProfile.name}'s profile!`, "success");
    });

    container.querySelectorAll("[data-sch-profile]").forEach((btn) => btn.addEventListener("click", () => { levelPreviewOverride = ""; setActiveProfile(btn.dataset.schProfile); }));
    container.querySelector("#sch-toggle-all-tabs-btn")?.addEventListener("click", () => { showAllSchoolTabs = !showAllSchoolTabs; renderSchool(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-sch-tab], [data-sch-tab-jump]").forEach((btn) => btn.addEventListener("click", () => { activeSchoolTab = btn.dataset.schTab || btn.dataset.schTabJump || "assignments"; renderSchool(container, navigate, { animate: false }); }));

    container.querySelectorAll("[data-sch-kind]").forEach((btn) => btn.addEventListener("click", () => { assignmentKindFilter = btn.dataset.schKind; renderSchool(container, navigate, { animate: false }); }));
    container.querySelector("#sch-show-completed")?.addEventListener("change", (e) => { showCompletedSchool = e.target.checked; renderSchool(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-sch-idea-cat]").forEach((btn) => btn.addEventListener("click", () => { activityFilterCat = btn.dataset.schIdeaCat || "all"; renderSchool(container, navigate, { animate: false }); }));

    container.querySelectorAll("[data-sch-plan-idea]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const ideas = AGE_ACTIVITY_IDEAS[activeLevelId] || AGE_ACTIVITY_IDEAS.elementary;
            const list = activityFilterCat === "all" ? ideas : ideas.filter((i) => i.cat === activityFilterCat);
            const idea = list[Number(btn.dataset.schPlanIdea)];
            if (!idea) return;
            await addDoc(householdCol(state.householdId, "schoolWork"), { kind: activeLevelId === "preschool" ? "skill" : "homework", title: `${idea.emoji} ${idea.title}`, subject: idea.cat, dueDate: getTodayISO(), profileId: state.activeProfileId || "all", notes: `${idea.mins} — ${idea.desc}`, completed: false, createdBy: state.userId, createdAt: serverTimestamp() });
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Planned "${idea.title}" for today!`, "success");
        });
    });

    // Open Library Live Search
    container.querySelector("#sch-book-search-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const q = String(container.querySelector("#sch-book-search-input")?.value || "").trim();
        bookSearchQuery = q;
        if (!q) return;
        bookSearchLoading = true;
        bookSearchError = "";
        renderSchool(container, navigate, { animate: false });
        try {
            const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6`);
            if (!res.ok) throw new Error("Search failed");
            const data = await res.json();
            bookSearchResults = (data.docs || []).map((d) => ({
                title: d.title || "Untitled",
                author: (d.author_name && d.author_name[0]) || "Unknown Author",
                year: d.first_publish_year || "",
                totalPages: Number(d.number_of_pages_median) || 200,
                genre: (d.subject && d.subject[0]) || "Library",
                coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
                readUrl: d.key ? `https://openlibrary.org${d.key}` : "https://openlibrary.org/"
            }));
        } catch (_) {
            bookSearchError = "Could not reach Open Library right now. Try starter books below.";
            bookSearchResults = [];
        }
        bookSearchLoading = false;
        renderSchool(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-sch-import-lib]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            const bk = bookSearchResults[Number(btn.dataset.schImportLib)];
            if (!bk) return;
            await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "reading", title: bk.title, author: bk.author, genre: bk.genre, coverUrl: bk.coverUrl, readUrl: bk.readUrl, currentPages: 0, totalPages: bk.totalPages, completed: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
            showToast(`Added "${bk.title}" to shelf!`, "success");
        });
    });

    container.querySelectorAll("[data-sch-add-starter-book]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            const bk = (STARTER_BOOKS_BY_LEVEL[activeLevelId] || STARTER_BOOKS_BY_LEVEL.elementary)[Number(btn.dataset.schAddStarterBook)];
            if (!bk) return;
            await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "reading", title: bk.title, author: bk.author, genre: bk.genre, readUrl: bk.readUrl, currentPages: 0, totalPages: bk.totalPages, completed: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
            showToast(`Added "${bk.title}"!`, "success");
        });
    });

    container.querySelectorAll(".sch-book-prog-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const book = state.schoolWork.find((x) => x.id === btn.dataset.schId);
            if (!book || !state.householdId) return;
            const tot = Math.max(1, Number(book.totalPages) || 100);
            const nextPages = btn.dataset.finish ? tot : Math.min(tot, (Number(book.currentPages) || 0) + (Number(btn.dataset.delta) || 15));
            await updateDoc(householdDocRef(state.householdId, "schoolWork", book.id), { currentPages: nextPages, completed: nextPages >= tot });
        });
    });

    // Flashcard Controls + Quiz Mode
    container.querySelector("#sch-load-cards-btn")?.addEventListener("click", async () => {
        if (!state.householdId) return;
        for (const c of (STARTER_FLASHCARDS_BY_LEVEL[activeLevelId] || STARTER_FLASHCARDS_BY_LEVEL.elementary)) {
            await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "flashcard", title: c.front, front: c.front, back: c.back, subject: c.subject, mastered: false, profileId: state.activeProfileId || "all", createdBy: state.userId, createdAt: serverTimestamp() });
        }
        showToast("Starter cards loaded!", "success");
    });
    container.querySelector("#sch-quiz-toggle-btn")?.addEventListener("click", () => { flashQuizMode = !flashQuizMode; flashQuizFeedback = ""; renderSchool(container, navigate, { animate: false }); });
    container.querySelector("#sch-flash-subject")?.addEventListener("change", (e) => { flashSubjectFilter = e.target.value || "all"; flashCardIdx = 0; flashIsFlipped = false; renderSchool(container, navigate, { animate: false }); });
    container.querySelector("#sch-active-flashcard")?.addEventListener("click", (e) => { flashIsFlipped = !flashIsFlipped; e.currentTarget.classList.toggle("is-flipped", flashIsFlipped); });
    container.querySelector("#sch-card-prev")?.addEventListener("click", () => { const len = flashcardItems.length || 1; flashCardIdx = (flashCardIdx - 1 + len) % len; flashIsFlipped = false; flashQuizFeedback = ""; renderSchool(container, navigate, { animate: false }); });
    container.querySelector("#sch-card-next")?.addEventListener("click", () => { const len = flashcardItems.length || 1; flashCardIdx = (flashCardIdx + 1) % len; flashIsFlipped = false; flashQuizFeedback = ""; renderSchool(container, navigate, { animate: false }); });
    container.querySelectorAll("[data-sch-quiz-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const card = flashcardItems[flashCardIdx];
            if (!card) return;
            flashQuizAnswered++;
            if (btn.dataset.schQuizPick === (card.back || "")) {
                flashQuizScore++;
                flashQuizFeedback = "Correct! 🎉";
            } else {
                flashQuizFeedback = `Answer: ${card.back || ""}`;
            }
            renderSchool(container, navigate, { animate: false });
        });
    });
    container.querySelectorAll(".sch-recall-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId), { mastered: btn.dataset.mastered === "true" });
            flashCardIdx = (flashCardIdx + 1) % Math.max(1, flashcardItems.length);
            flashIsFlipped = false;
        });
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
        if (cb.checked) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
    }));
    container.querySelectorAll(".sch-edit-assign-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openAssignmentModal(it); }));
    container.querySelectorAll(".sch-edit-course-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openCourseModal(it); }));
    container.querySelectorAll(".sch-edit-sched-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openSchoolScheduleModal(it.scheduleType || "class", it); }));
    container.querySelectorAll(".sch-edit-grade-btn").forEach((btn) => btn.addEventListener("click", () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (it) openGradeModal(it, activeLevelId); }));
    container.querySelectorAll("[data-sch-skill-star]").forEach((btn) => btn.addEventListener("click", async () => { if (!state.householdId) return; const n = Number(btn.dataset.schSkillStar) || 1; await updateDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId), { stars: n, score: n * 20 }); }));
    container.querySelectorAll(".sch-supply-shop-btn").forEach((btn) => btn.addEventListener("click", async () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); if (!it) return; const ok = await syncLowStockToGrocery({ name: it.title, category: "School Supplies" }); showToast(ok ? `Sent "${it.title}" to Shopping!` : "Already in Shopping.", "success"); }));
    container.querySelectorAll(".sch-del-btn").forEach((btn) => btn.addEventListener("click", async () => { const it = state.schoolWork.find((x) => x.id === btn.dataset.schId); const ok = await confirmDeleteModal({ title: "Delete school item?", itemName: it?.title || "Item" }); if (!ok || !state.householdId) return; await deleteDoc(householdDocRef(state.householdId, "schoolWork", btn.dataset.schId)); showToast("Removed.", "info"); }));
    container.querySelectorAll(".sch-lgoal-slider").forEach((sl) => sl.addEventListener("change", async () => { if (!state.householdId) return; const val = Number(sl.value) || 0; await updateDoc(householdDocRef(state.householdId, "schoolWork", sl.dataset.schId), { progress: val, completed: val >= 100 }); }));
    container.querySelector("#sch-supply-form")?.addEventListener("submit", async (e) => { e.preventDefault(); if (!state.householdId) return; const title = new FormData(e.target).get("title").trim(); if (!title) return; await addDoc(householdCol(state.householdId, "schoolWork"), { kind: "supply", title, profileId: state.activeProfileId || "all", completed: false, createdBy: state.userId, createdAt: serverTimestamp() }); e.target.reset(); });

    // Pomodoro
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
                if (studySecondsLeft <= 0) { cleanupSchoolTimers(); if (studyMode === "focus") { completedFocusSessions++; studyMode = "break"; studySecondsLeft = studyBreakMins * 60; } else { studyMode = "focus"; studySecondsLeft = studyFocusMins * 60; } renderSchool(container, navigate, { animate: false }); return; }
                syncTimerDOM();
            }, 1000);
        }
    });
    container.querySelector("#sch-timer-reset")?.addEventListener("click", () => { cleanupSchoolTimers(); studyMode = "focus"; studySecondsLeft = studyFocusMins * 60; renderSchool(container, navigate, { animate: false }); });
}
