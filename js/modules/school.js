// ============================================================================
// NestKnot — School & Child Development Tracking Studio (Standalone)
// Exports: renderSchool(container, navigate, options), cleanupSchoolTimers()
// Child Development & Performance Tracking (CDC-Style Milestones, 6 Domains,
// Chart.js Radar & Monthly/Yearly Reports, Parent Tips, Pediatrician PDF)
// + Assignments, Semester Multi-Day Classes, Grades/GPA, Study Timer & Supplies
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
    resolveSchoolTrackers,
    getAgeInMonths
} from "../life-stage.js";

// --- Local Module UI State ---
let activeSchoolTab = "development"; // 'development' | 'assignments' | 'schedule' | 'grades' | 'study'
let assignmentKindFilter = "all";    // 'all' | 'homework' | 'exam' | 'project' | 'skill'
let showCompletedSchool = true;
let showAllSchoolTabs = false;
let levelPreviewOverride = "";
let gradeTermFilter = "all";

// --- Child Development Tracker State ---
let devAgeBracketOverride = "";
let devDomainFilter = "all";
let devReportRange = "monthly"; // 'monthly' | 'yearly'
let devReportMonth = getTodayISO().slice(0, 7); // YYYY-MM
let devReportYear = new Date().getFullYear();
let devRadarChart = null;
let devTrendChart = null;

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

// ============================================================================
// CHILD DEVELOPMENT DOMAINS, CDC-STYLE MILESTONES & PARENT GUIDANCE
// ============================================================================

const DEV_DOMAINS = [
    {
        id: "cognitive",
        label: "Cognitive Development",
        short: "Cognitive",
        icon: "🧠",
        color: "#6366f1",
        bg: "rgba(99, 102, 241, 0.14)",
        border: "rgba(99, 102, 241, 0.35)",
        benchmark: 78,
        tipEarly: "Play peek-a-boo, sort safe household objects by color/size, and narrate cause-and-effect ('You pushed the button, it lit up!').",
        tipMid:   "Ask open-ended 'Why do you think...?' questions, do age-matched puzzles, and play simple memory or pattern games together.",
        tipOlder: "Encourage breaking multi-step school work into smaller checkpoints, estimating before solving, and explaining concepts back in their own words."
    },
    {
        id: "language",
        label: "Language & Communication",
        short: "Language",
        icon: "💬",
        color: "#0ea5e9",
        bg: "rgba(14, 165, 233, 0.14)",
        border: "rgba(14, 165, 233, 0.35)",
        benchmark: 78,
        tipEarly: "Respond warmly to babbles and gestures, name everyday items slowly, and pause so your child has time to answer back.",
        tipMid:   "Expand on short sentences naturally ('Red truck!' → 'Yes, a big red fire truck is driving fast!') and invite daily dinner-table chats.",
        tipOlder: "Practice summarizing the best part of their day, discussing opinions respectfully, and checking in on listening and writing clarity."
    },
    {
        id: "social_emotional",
        label: "Social & Emotional",
        short: "Social-Emot.",
        icon: "💛",
        color: "#ec4899",
        bg: "rgba(236, 72, 153, 0.14)",
        border: "rgba(236, 72, 153, 0.35)",
        benchmark: 76,
        tipEarly: "Mirror smiles, offer consistent soothing hugs, and name feelings gently ('You're frustrated because the block fell').",
        tipMid:   "Practice taking turns during board games, role-play greeting friends, and build a calm-down breathing ritual for big feelings.",
        tipOlder: "Validate stress without rushing to fix it, coach healthy friendship boundaries, and celebrate empathy and teamwork."
    },
    {
        id: "physical_motor",
        label: "Physical & Motor Skills",
        short: "Physical",
        icon: "🏃",
        color: "#10b981",
        bg: "rgba(16, 185, 129, 0.14)",
        border: "rgba(16, 185, 129, 0.35)",
        benchmark: 80,
        tipEarly: "Offer supervised floor play, reaching/grasping soft toys, and safe climbing cushions to strengthen core and hand coordination.",
        tipMid:   "Mix daily active play (hopping, throwing/catching, balance bike) with fine-motor fun like clay, beads, or child-safe scissors.",
        tipOlder: "Support consistent active movement (sports, biking, swimming, stretching) and ergonomic posture during desk/screen sessions."
    },
    {
        id: "creativity_problem",
        label: "Creativity & Problem-Solving",
        short: "Creativity",
        icon: "🎨",
        color: "#f59e0b",
        bg: "rgba(245, 158, 11, 0.15)",
        border: "rgba(245, 158, 11, 0.38)",
        benchmark: 75,
        tipEarly: "Provide open-ended toys like stacking cups, safe wooden blocks, and simple musical shakers that invite trial-and-error.",
        tipMid:   "Wait a few extra seconds before stepping in when something is tricky—ask 'What's another way we could try?'",
        tipOlder: "Encourage design challenges, music/art projects, coding or DIY builds, and brainstorming two backup plans when stuck."
    },
    {
        id: "independence_habits",
        label: "Independence & Daily Habits",
        short: "Independence",
        icon: "🌟",
        color: "#14b8a6",
        bg: "rgba(20, 184, 166, 0.14)",
        border: "rgba(20, 184, 166, 0.35)",
        benchmark: 75,
        tipEarly: "Offer small two-choice moments ('Blue cup or yellow cup?') and let them help wipe spills or hold their spoon.",
        tipMid:   "Use simple visual morning/bedtime checklists (brush teeth, shoes away, backpack ready) and praise effort over perfection.",
        tipOlder: "Coach self-managed routines—packing school gear the night before, setting alarms, tracking chores, and budgeting allowance."
    }
];

const DEV_STATUS_META = {
    achieved:   { label: "Achieved",     short: "Done",     icon: "🌟", score: 1.0, cls: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400/50" },
    practicing: { label: "Practicing",   short: "Growing",  icon: "🌱", score: 0.5, cls: "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50" },
    not_yet:    { label: "Not Yet",      short: "Not Yet",  icon: "⏳", score: 0.0, cls: "subtle-card muted-text" },
    ask_pro:    { label: "Ask Doctor",   short: "Ask Pro",  icon: "🩺", score: 0.0, cls: "bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-400/50" }
};

const DEV_AGE_BRACKETS = [
    { id: "6m",      label: "6 Months",     short: "6m",     maxMonths: 9,   tier: "early" },
    { id: "12m",     label: "12 Months",    short: "12m",    maxMonths: 15,  tier: "early" },
    { id: "18m",     label: "18 Months",    short: "18m",    maxMonths: 21,  tier: "early" },
    { id: "2yr",     label: "2 Years",      short: "2y",     maxMonths: 30,  tier: "early" },
    { id: "3yr",     label: "3 Years",      short: "3y",     maxMonths: 42,  tier: "mid"   },
    { id: "4yr",     label: "4 Years",      short: "4y",     maxMonths: 54,  tier: "mid"   },
    { id: "5yr",     label: "5 Years",      short: "5y",     maxMonths: 71,  tier: "mid"   },
    { id: "6_8yr",   label: "Ages 6–8",     short: "6–8y",   maxMonths: 107, tier: "mid"   },
    { id: "9_12yr",  label: "Ages 9–12",    short: "9–12y",  maxMonths: 155, tier: "older" },
    { id: "13_17yr", label: "Ages 13–17",   short: "13–17y", maxMonths: 240, tier: "older" }
];

// Reliable, CDC/AAP-inspired age-appropriate developmental milestones across all 6 domains
const DEV_MILESTONES_CATALOG = {
    "6m": [
        { id: "6m_cog_1", domain: "cognitive", title: "Reaches to grab a favorite toy nearby" },
        { id: "6m_cog_2", domain: "cognitive", title: "Explores safe objects by looking closely and mouthing" },
        { id: "6m_lan_1", domain: "language", title: "Takes turns making playful sounds with you" },
        { id: "6m_lan_2", domain: "language", title: "Squeals, blows raspberries, or laughs happily" },
        { id: "6m_soc_1", domain: "social_emotional", title: "Recognizes familiar family faces and smiles warmly" },
        { id: "6m_soc_2", domain: "social_emotional", title: "Likes looking at themselves in a baby-safe mirror" },
        { id: "6m_phy_1", domain: "physical_motor", title: "Rolls from tummy to back during floor play" },
        { id: "6m_phy_2", domain: "physical_motor", title: "Pushes up with straight arms when on tummy" },
        { id: "6m_cre_1", domain: "creativity_problem", title: "Shakes or taps toys to discover new sounds" },
        { id: "6m_cre_2", domain: "creativity_problem", title: "Passes a soft toy smoothly from one hand to the other" },
        { id: "6m_ind_1", domain: "independence_habits", title: "Closes lips to signal when full during feeding" },
        { id: "6m_ind_2", domain: "independence_habits", title: "Leans on hands to sit briefly with cozy support" }
    ],
    "12m": [
        { id: "12m_cog_1", domain: "cognitive", title: "Finds a hidden toy under a blanket or cup" },
        { id: "12m_cog_2", domain: "cognitive", title: "Puts blocks or objects into a container" },
        { id: "12m_lan_1", domain: "language", title: "Waves 'bye-bye' or uses simple gestures" },
        { id: "12m_lan_2", domain: "language", title: "Says 'mama', 'dada', or 1–2 special words" },
        { id: "12m_soc_1", domain: "social_emotional", title: "Plays interactive games like pat-a-cake or peek-a-boo" },
        { id: "12m_soc_2", domain: "social_emotional", title: "Looks to trusted caregiver for reassurance in new spots" },
        { id: "12m_phy_1", domain: "physical_motor", title: "Pulls up to stand and cruises along furniture" },
        { id: "12m_phy_2", domain: "physical_motor", title: "Picks up small snacks using thumb and pointer finger" },
        { id: "12m_cre_1", domain: "creativity_problem", title: "Bangs two cups or blocks together to make rhythms" },
        { id: "12m_cre_2", domain: "creativity_problem", title: "Imitates playful actions like stirring or brushing hair" },
        { id: "12m_ind_1", domain: "independence_habits", title: "Drinks from a cup held by an adult or trainer cup" },
        { id: "12m_ind_2", domain: "independence_habits", title: "Holds out an arm or foot to help get dressed" }
    ],
    "18m": [
        { id: "18m_cog_1", domain: "cognitive", title: "Copies simple household chores like sweeping or wiping" },
        { id: "18m_cog_2", domain: "cognitive", title: "Plays with simple toys correctly (pushes toy car, stacks rings)" },
        { id: "18m_lan_1", domain: "language", title: "Tries to say 3 or more words besides mama/dada" },
        { id: "18m_lan_2", domain: "language", title: "Follows 1-step directions without gestures ('Give me the ball')" },
        { id: "18m_soc_1", domain: "social_emotional", title: "Points to show you something exciting they spotted" },
        { id: "18m_soc_2", domain: "social_emotional", title: "Moves away briefly to explore while checking back on you" },
        { id: "18m_phy_1", domain: "physical_motor", title: "Walks independently without holding onto anyone" },
        { id: "18m_phy_2", domain: "physical_motor", title: "Scribbles joyfully with a chunky crayon" },
        { id: "18m_cre_1", domain: "creativity_problem", title: "Stacks 2–3 blocks and tries again when they tumble" },
        { id: "18m_cre_2", domain: "creativity_problem", title: "Turns knobs, opens flaps, or tests how toys fit together" },
        { id: "18m_ind_1", domain: "independence_habits", title: "Feeds self with fingers and tries using a spoon" },
        { id: "18m_ind_2", domain: "independence_habits", title: "Drinks from an open cup with minimal spills" }
    ],
    "2yr": [
        { id: "2yr_cog_1", domain: "cognitive", title: "Holds something in one hand while using the other (e.g., opens lid)" },
        { id: "2yr_cog_2", domain: "cognitive", title: "Plays with more than one toy at once (puts toy food on plate)" },
        { id: "2yr_lan_1", domain: "language", title: "Says at least two words together ('More milk', 'Big dog')" },
        { id: "2yr_lan_2", domain: "language", title: "Points to familiar body parts or pictures when asked" },
        { id: "2yr_soc_1", domain: "social_emotional", title: "Notices when someone is hurt or upset and pauses to look" },
        { id: "2yr_soc_2", domain: "social_emotional", title: "Looks at your face to check how to react in a new situation" },
        { id: "2yr_phy_1", domain: "physical_motor", title: "Runs steadily and kicks a ball forward" },
        { id: "2yr_phy_2", domain: "physical_motor", title: "Walks up a few stairs with or without holding a hand" },
        { id: "2yr_cre_1", domain: "creativity_problem", title: "Engages in early pretend play (feeds a doll or plushie)" },
        { id: "2yr_cre_2", domain: "creativity_problem", title: "Matches basic shapes into a shape sorter" },
        { id: "2yr_ind_1", domain: "independence_habits", title: "Eats independently with a spoon" },
        { id: "2yr_ind_2", domain: "independence_habits", title: "Helps pull off socks or put toys into a bin" }
    ],
    "3yr": [
        { id: "3yr_cog_1", domain: "cognitive", title: "Draws a simple circle when shown how" },
        { id: "3yr_cog_2", domain: "cognitive", title: "Avoids hot or unsafe items when reminded" },
        { id: "3yr_lan_1", domain: "language", title: "Has a back-and-forth conversation of 2+ exchanges" },
        { id: "3yr_lan_2", domain: "language", title: "Asks 'Who?', 'What?', 'Where?', or 'Why?' questions" },
        { id: "3yr_soc_1", domain: "social_emotional", title: "Calms down within ~10 minutes after drop-off or separation" },
        { id: "3yr_soc_2", domain: "social_emotional", title: "Notices other children and joins them to play" },
        { id: "3yr_phy_1", domain: "physical_motor", title: "Strings large beads or pasta onto yarn" },
        { id: "3yr_phy_2", domain: "physical_motor", title: "Uses a fork and climbs playground ladders confidently" },
        { id: "3yr_cre_1", domain: "creativity_problem", title: "Builds taller block towers and invents pretend scenarios" },
        { id: "3yr_cre_2", domain: "creativity_problem", title: "Completes simple 4–6 piece wooden puzzles" },
        { id: "3yr_ind_1", domain: "independence_habits", title: "Puts on loose clothing like pants or a jacket mostly solo" },
        { id: "3yr_ind_2", domain: "independence_habits", title: "Washes and dries hands with gentle reminders" }
    ],
    "4yr": [
        { id: "4yr_cog_1", domain: "cognitive", title: "Names several colors and remembers parts of favorite routines" },
        { id: "4yr_cog_2", domain: "cognitive", title: "Draws a person with 3 or more body parts" },
        { id: "4yr_lan_1", domain: "language", title: "Speaks in sentences of 4+ words clearly enough to understand" },
        { id: "4yr_lan_2", domain: "language", title: "Answers simple questions like 'What is a coat for?'" },
        { id: "4yr_soc_1", domain: "social_emotional", title: "Comforts a friend or family member who feels sad" },
        { id: "4yr_soc_2", domain: "social_emotional", title: "Adapts behavior to setting (quiet voice indoors, active outside)" },
        { id: "4yr_phy_1", domain: "physical_motor", title: "Catches a large bouncy ball most of the time" },
        { id: "4yr_phy_2", domain: "physical_motor", title: "Holds a crayon or pencil between fingers and thumb (not fist)" },
        { id: "4yr_cre_1", domain: "creativity_problem", title: "Pretends to be characters (teacher, chef, superhero) during play" },
        { id: "4yr_cre_2", domain: "creativity_problem", title: "Predicts what might happen next in a playful situation" },
        { id: "4yr_ind_1", domain: "independence_habits", title: "Serves self food or pours water with supervision" },
        { id: "4yr_ind_2", domain: "independence_habits", title: "Unbuttons large buttons and follows bedtime steps" }
    ],
    "5yr": [
        { id: "5yr_cog_1", domain: "cognitive", title: "Counts to 10+ and recognizes basic numbers or letters" },
        { id: "5yr_cog_2", domain: "cognitive", title: "Pays attention to a single activity for 5–10 minutes" },
        { id: "5yr_lan_1", domain: "language", title: "Uses simple rhymes and tells a short event in order" },
        { id: "5yr_lan_2", domain: "language", title: "Understands words about time like 'yesterday' and 'tomorrow'" },
        { id: "5yr_soc_1", domain: "social_emotional", title: "Follows rules and takes turns cleanly in group games" },
        { id: "5yr_soc_2", domain: "social_emotional", title: "Expresses pride in accomplishments and enjoys helping" },
        { id: "5yr_phy_1", domain: "physical_motor", title: "Hops on one foot and balances steadily" },
        { id: "5yr_phy_2", domain: "physical_motor", title: "Writes some letters of their own name" },
        { id: "5yr_cre_1", domain: "creativity_problem", title: "Sings, dances, or builds imaginative structures from scratch" },
        { id: "5yr_cre_2", domain: "creativity_problem", title: "Tries 2+ approaches when a puzzle or craft doesn't fit" },
        { id: "5yr_ind_1", domain: "independence_habits", title: "Buttons shirts and manages daytime bathroom routine independently" },
        { id: "5yr_ind_2", domain: "independence_habits", title: "Helps with simple daily chores like clearing their plate" }
    ],
    "6_8yr": [
        { id: "68_cog_1", domain: "cognitive", title: "Solves multi-step math/logic problems and tells time" },
        { id: "68_cog_2", domain: "cognitive", title: "Stays focused on homework or tasks for 15–20 minutes" },
        { id: "68_lan_1", domain: "language", title: "Explains thoughts clearly in complete paragraphs or conversations" },
        { id: "68_lan_2", domain: "language", title: "Follows 3-step spoken or written directions accurately" },
        { id: "68_soc_1", domain: "social_emotional", title: "Shows empathy for classmates and handles minor setbacks calmly" },
        { id: "68_soc_2", domain: "social_emotional", title: "Cooperates in group projects and resolves small disagreements" },
        { id: "68_phy_1", domain: "physical_motor", title: "Coordinates active skills (bike riding, swimming, or team games)" },
        { id: "68_phy_2", domain: "physical_motor", title: "Writes legibly with steady spacing and ties shoelaces" },
        { id: "68_cre_1", domain: "creativity_problem", title: "Plans creative builds, drawings, or experiments with details" },
        { id: "68_cre_2", domain: "creativity_problem", title: "Asks thoughtful questions to troubleshoot mistakes" },
        { id: "68_ind_1", domain: "independence_habits", title: "Completes morning & bedtime hygiene routines with minimal prompts" },
        { id: "68_ind_2", domain: "independence_habits", title: "Keeps backpack, homework folder, and room tidy" }
    ],
    "9_12yr": [
        { id: "912_cog_1", domain: "cognitive", title: "Plans multi-day school projects and checks work for accuracy" },
        { id: "912_cog_2", domain: "cognitive", title: "Compares evidence and sees multiple viewpoints on a topic" },
        { id: "912_lan_1", domain: "language", title: "Summarizes complex ideas clearly in speaking and writing" },
        { id: "912_lan_2", domain: "language", title: "Asks teachers or adults clarifying questions when unsure" },
        { id: "912_soc_1", domain: "social_emotional", title: "Maintains supportive friendships and handles peer pressure" },
        { id: "912_soc_2", domain: "social_emotional", title: "Uses healthy coping strategies when stressed or frustrated" },
        { id: "912_phy_1", domain: "physical_motor", title: "Stays consistently active (sports, cycling, dance, or fitness)" },
        { id: "912_phy_2", domain: "physical_motor", title: "Balances healthy sleep, hydration, and ergonomic study posture" },
        { id: "912_cre_1", domain: "creativity_problem", title: "Applies original ideas to STEM, art, music, or coding builds" },
        { id: "912_cre_2", domain: "creativity_problem", title: "Evaluates pros & cons before making a decision" },
        { id: "912_ind_1", domain: "independence_habits", title: "Manages homework schedule and packs gear independently" },
        { id: "912_ind_2", domain: "independence_habits", title: "Helps with weekly household chores and simple meal prep" }
    ],
    "13_17yr": [
        { id: "1317_cog_1", domain: "cognitive", title: "Uses abstract reasoning, study calendars & long-term goal planning" },
        { id: "1317_cog_2", domain: "cognitive", title: "Critically evaluates sources and manages exam prep proactively" },
        { id: "1317_lan_1", domain: "language", title: "Communicates professionally via email, presentations & essays" },
        { id: "1317_lan_2", domain: "language", title: "Self-advocates with teachers, coaches, or advisors respectfully" },
        { id: "1317_soc_1", domain: "social_emotional", title: "Navigates stress, boundaries & relationships with emotional maturity" },
        { id: "1317_soc_2", domain: "social_emotional", title: "Demonstrates accountability, empathy & digital citizenship" },
        { id: "1317_phy_1", domain: "physical_motor", title: "Maintains regular physical fitness and restorative sleep habits" },
        { id: "1317_phy_2", domain: "physical_motor", title: "Practices balanced nutrition and screen-time boundaries" },
        { id: "1317_cre_1", domain: "creativity_problem", title: "Designs independent creative, technical, or portfolio projects" },
        { id: "1317_cre_2", domain: "creativity_problem", title: "Adapts flexibly when plans change or setbacks occur" },
        { id: "1317_ind_1", domain: "independence_habits", title: "Wakes up on time, tracks deadlines & manages personal budget" },
        { id: "1317_ind_2", domain: "independence_habits", title: "Handles laundry, basic cooking & life-admin responsibilities" }
    ]
};

// ============================================================================
// HELPERS: CHARTS, AGE BRACKETS, DEVELOPMENT ANALYSIS & PDF REPORT
// ============================================================================

function destroyDevCharts() {
    if (devRadarChart) {
        try { devRadarChart.destroy(); } catch (_) { /* ignore */ }
        devRadarChart = null;
    }
    if (devTrendChart) {
        try { devTrendChart.destroy(); } catch (_) { /* ignore */ }
        devTrendChart = null;
    }
}

export function cleanupSchoolTimers() {
    if (studyTimerInterval) {
        clearInterval(studyTimerInterval);
        studyTimerInterval = null;
        studyRunning = false;
    }
    destroyDevCharts();
}

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function resolveDevAgeBracket(profile) {
    if (devAgeBracketOverride && DEV_MILESTONES_CATALOG[devAgeBracketOverride]) {
        return devAgeBracketOverride;
    }
    const months = getAgeInMonths(profile?.dob);
    if (months !== null) {
        const match = DEV_AGE_BRACKETS.find((b) => months <= b.maxMonths);
        return match ? match.id : "13_17yr";
    }
    const lv = resolveSchoolLevel(profile).id;
    if (lv === "preschool") return "4yr";
    if (lv === "elementary") return "6_8yr";
    if (lv === "secondary") return "13_17yr";
    return "6_8yr";
}

function getEffectiveDevRecords(bracketId, savedDevDocs) {
    const templateList = DEV_MILESTONES_CATALOG[bracketId] || DEV_MILESTONES_CATALOG["4yr"];
    const byKey = new Map();
    savedDevDocs.forEach((doc) => {
        if (doc.milestoneKey) byKey.set(doc.milestoneKey, doc);
    });

    const combined = templateList.map((tpl) => {
        const saved = byKey.get(tpl.id);
        return {
            milestoneKey: tpl.id,
            docId: saved?.id || null,
            bracketId,
            domain: tpl.domain,
            title: tpl.title,
            status: saved?.status || "not_yet",
            achievedDate: saved?.achievedDate || "",
            notes: saved?.notes || "",
            isCustom: false,
            profileId: saved?.profileId || state.activeProfileId || "all"
        };
    });

    // Include parent-added custom milestones for this age bracket
    savedDevDocs
        .filter((d) => d.isCustom && (d.bracketId === bracketId || !d.bracketId))
        .forEach((d) => {
            combined.push({
                milestoneKey: d.milestoneKey || d.id,
                docId: d.id,
                bracketId: d.bracketId || bracketId,
                domain: d.domain || "cognitive",
                title: d.title || "Custom Milestone",
                status: d.status || "not_yet",
                achievedDate: d.achievedDate || "",
                notes: d.notes || "",
                isCustom: true,
                profileId: d.profileId || state.activeProfileId || "all"
            });
        });

    return combined;
}

function computeDevelopmentAnalytics(records, bracketId, allSavedDevDocs) {
    const bracketMeta = DEV_AGE_BRACKETS.find((b) => b.id === bracketId) || DEV_AGE_BRACKETS[4];
    const domainStats = DEV_DOMAINS.map((dom) => {
        const list = records.filter((r) => r.domain === dom.id);
        const achieved = list.filter((r) => r.status === "achieved").length;
        const practicing = list.filter((r) => r.status === "practicing").length;
        const askPro = list.filter((r) => r.status === "ask_pro").length;
        const notYet = list.filter((r) => r.status === "not_yet").length;
        const points = list.reduce((s, r) => s + (DEV_STATUS_META[r.status]?.score ?? 0), 0);
        const pct = list.length > 0 ? Math.round((points / list.length) * 100) : 0;
        const deltaVsBench = pct - dom.benchmark;
        const tip = bracketMeta.tier === "early"
            ? dom.tipEarly
            : bracketMeta.tier === "older"
                ? dom.tipOlder
                : dom.tipMid;

        return {
            ...dom,
            total: list.length,
            achieved,
            practicing,
            askPro,
            notYet,
            pct,
            deltaVsBench,
            tip
        };
    });

    const totalCount = records.length;
    const totalAchieved = records.filter((r) => r.status === "achieved").length;
    const totalPracticing = records.filter((r) => r.status === "practicing").length;
    const totalAskPro = records.filter((r) => r.status === "ask_pro").length;
    const overallPct = domainStats.length > 0
        ? Math.round(domainStats.reduce((s, d) => s + d.pct, 0) / domainStats.length)
        : 0;
    const avgBenchmark = Math.round(DEV_DOMAINS.reduce((s, d) => s + d.benchmark, 0) / DEV_DOMAINS.length);

    const strengths = domainStats
        .filter((d) => d.pct >= 70 && d.askPro === 0)
        .sort((a, b) => b.pct - a.pct);

    const attentionAreas = domainStats
        .filter((d) => d.askPro > 0 || d.pct < 65)
        .sort((a, b) => (b.askPro - a.askPro) || (a.pct - b.pct));

    const checkupQuestions = records.filter((r) => r.status === "ask_pro");

    // Monthly & Yearly report metrics (from achievedDate across all saved docs)
    const achievedDocs = allSavedDevDocs.filter((d) => d.status === "achieved" && d.achievedDate);
    const thisMonthCount = achievedDocs.filter((d) => String(d.achievedDate).startsWith(devReportMonth)).length;

    const [rmY, rmM] = devReportMonth.split("-").map(Number);
    const prevDate = new Date(rmY || new Date().getFullYear(), (rmM || 1) - 2, 1);
    const prevMonthPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
    const prevMonthCount = achievedDocs.filter((d) => String(d.achievedDate).startsWith(prevMonthPrefix)).length;

    const monthlyByDomain = DEV_DOMAINS.map((dom) => ({
        ...dom,
        monthCount: achievedDocs.filter((d) => d.domain === dom.id && String(d.achievedDate).startsWith(devReportMonth)).length,
        yearCount: achievedDocs.filter((d) => d.domain === dom.id && String(d.achievedDate).startsWith(`${devReportYear}-`)).length
    }));

    const yearlyMonthlyCounts = Array.from({ length: 12 }, (_, idx) => {
        const prefix = `${devReportYear}-${String(idx + 1).padStart(2, "0")}`;
        return achievedDocs.filter((d) => String(d.achievedDate).startsWith(prefix)).length;
    });
    const yearTotalAchieved = yearlyMonthlyCounts.reduce((s, n) => s + n, 0);

    return {
        bracketMeta,
        domainStats,
        totalCount,
        totalAchieved,
        totalPracticing,
        totalAskPro,
        overallPct,
        avgBenchmark,
        strengths,
        attentionAreas,
        checkupQuestions,
        thisMonthCount,
        prevMonthCount,
        monthlyByDomain,
        yearlyMonthlyCounts,
        yearTotalAchieved
    };
}

function exportDevelopmentReportPdf(childName, analytics, records) {
    const jsPdfLib = window.jspdf?.jsPDF;
    if (typeof jsPdfLib === "function") {
        const doc = new jsPdfLib({ unit: "pt", format: "letter" });
        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        let y = 46;

        doc.setFillColor(30, 41, 59);
        doc.rect(0, 0, pageW, 84, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(17);
        doc.text("CHILD DEVELOPMENT & MILESTONE REPORT", 40, 38);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.text(`Child: ${childName}  |  Stage: ${analytics.bracketMeta.label}  |  Generated: ${getTodayISO()}`, 40, 60);

        y = 108;
        doc.setTextColor(15, 23, 42);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text(`Overall Progress: ${analytics.overallPct}% (${analytics.totalAchieved}/${analytics.totalCount} Achieved, ${analytics.totalPracticing} Practicing)`, 40, y);
        y += 22;

        doc.setFillColor(241, 245, 249);
        doc.rect(40, y - 13, pageW - 80, 20, "F");
        doc.setFontSize(9);
        doc.text("DOMAIN", 48, y);
        doc.text("PROGRESS", 260, y);
        doc.text("AGE BENCHMARK", 355, y);
        doc.text("STATUS", pageW - 48, y, { align: "right" });
        y += 20;

        doc.setFont("helvetica", "normal");
        analytics.domainStats.forEach((d) => {
            const st = d.askPro > 0 ? `${d.askPro} Flagged for Checkup` : d.pct >= d.benchmark ? "On / Above Track" : "Growing";
            doc.text(d.label, 48, y);
            doc.text(`${d.pct}% (${d.achieved}/${d.total})`, 260, y);
            doc.text(`${d.benchmark}%`, 355, y);
            doc.text(st, pageW - 48, y, { align: "right" });
            doc.setDrawColor(226, 232, 240);
            doc.line(40, y + 6, pageW - 40, y + 6);
            y += 20;
        });

        if (analytics.checkupQuestions.length > 0) {
            y += 14;
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(190, 18, 60);
            doc.text("Questions to Discuss with Pediatrician / Teacher:", 40, y);
            y += 16;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9.5);
            doc.setTextColor(30, 41, 59);
            analytics.checkupQuestions.forEach((q) => {
                if (y > pageH - 60) { doc.addPage(); y = 48; }
                doc.text(`• ${q.title}${q.notes ? ` — Note: ${q.notes}` : ""}`, 48, y);
                y += 15;
            });
        }

        const noted = records.filter((r) => r.notes);
        if (noted.length > 0) {
            y += 14;
            if (y > pageH - 90) { doc.addPage(); y = 48; }
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(15, 23, 42);
            doc.text("Parent Observation Notes:", 40, y);
            y += 16;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            noted.slice(0, 12).forEach((n) => {
                if (y > pageH - 55) { doc.addPage(); y = 48; }
                doc.text(`• ${n.title}: ${n.notes.slice(0, 88)}`, 48, y);
                y += 15;
            });
        }

        y = Math.min(pageH - 36, y + 24);
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text("Note: This NestKnot summary supports everyday parent tracking and checkup discussions; it is not a medical diagnosis.", 40, y);

        const safeName = childName.replace(/[^a-zA-Z0-9_-]/g, "") || "child";
        doc.save(`nestknot-development-${safeName}-${getTodayISO()}.pdf`);
        showToast("Downloaded Development Progress PDF!", "success");
        return;
    }

    window.print();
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
    if (["homework", "exam", "project", "skill", "grade", "supply", "learning_goal", "course", "dev_milestone"].includes(item.kind)) {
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
            <path d="M29 18 Q24 9 18 13 Q23 19 29 18 Z" fill="#4ade80" stroke="#15803d" stroke-width="1.2"/>
            <path d="M35 18 Q40 9 46 13 Q41 19 35 18 Z" fill="#86efac" stroke="#15803d" stroke-width="1.2"/>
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

function renderProgressRingSVG(pct, color, icon) {
    const r = 24;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - Math.min(100, Math.max(0, pct)) / 100);
    return `
        <div class="relative w-14 h-14 flex items-center justify-center flex-shrink-0">
            <svg viewBox="0 0 60 60" class="w-14 h-14 -rotate-90">
                <circle cx="30" cy="30" r="${r}" fill="none" stroke="currentColor" class="opacity-10" stroke-width="5.5"/>
                <circle cx="30" cy="30" r="${r}" fill="none" stroke="${escapeHtml(color)}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" style="transition: stroke-dashoffset 0.7s cubic-bezier(0.34,1.2,0.64,1);"/>
            </svg>
            <span class="absolute text-base leading-none">${icon}</span>
        </div>
    `;
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderSchool(container, navigate, { animate = true } = {}) {
    if (!container) return;
    destroyDevCharts();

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
        if (["dev_milestone", "development", "reading"].includes(sub)) {
            activeSchoolTab = "development";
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
        if (!rawTrackers[activeSchoolTab]) showAllSchoolTabs = true;
    }

    const schoolTrackers = showAllSchoolTabs
        ? { development: true, assignments: true, schedule: true, grades: true, study: true, hiddenTabCount: 0 }
        : {
            development: rawTrackers.development ?? rawTrackers.reading ?? true,
            assignments: rawTrackers.assignments,
            schedule: rawTrackers.schedule,
            grades: rawTrackers.grades,
            study: rawTrackers.study,
            hiddenTabCount: rawTrackers.hiddenTabCount || 0
        };

    const tabOrder = ["development", "assignments", "schedule", "grades", "study"];
    if (!schoolTrackers[activeSchoolTab]) {
        activeSchoolTab = tabOrder.find((t) => schoolTrackers[t]) || "development";
    }

    const allItems = filterByActiveProfile(state.schoolWork || []).filter(isSchoolRecord);
    const assignmentItems = allItems.filter((i) => ["homework", "exam", "project", "skill"].includes(i.kind));
    const scheduleItems = allItems.filter(isSchoolScheduleBlock);
    const courseItems = allItems.filter((i) => i.kind === "course");
    const gradeItems = allItems.filter((i) => i.kind === "grade");
    const devMilestoneDocs = allItems.filter((i) => i.kind === "dev_milestone");
    const supplyItems = allItems.filter((i) => i.kind === "supply");
    const learningGoals = allItems.filter((i) => i.kind === "learning_goal");

    const activeBracketId = resolveDevAgeBracket(focusedProfile);
    const devRecords = getEffectiveDevRecords(activeBracketId, devMilestoneDocs);
    const devAnalytics = computeDevelopmentAnalytics(devRecords, activeBracketId, devMilestoneDocs);

    const openAssignments = assignmentItems.filter((a) => !a.completed);
    const overdueCount = openAssignments.filter((a) => a.dueDate && (getDaysFromToday(a.dueDate) ?? 99) < 0).length;
    const completedAssignments = assignmentItems.filter((a) => a.completed).length;
    const gpaInfo = calculateGPA(gradeItems);

    const studentProfiles = (state.profiles || []).filter((p) =>
        p.relationship !== "pet"
        && (
            (p.lifeStages || []).some((s) => ["newborn_baby", "toddler", "preschool", "school_age", "teenager", "young_adult"].includes(s))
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
            .dev-domain-card { transition: transform 0.2s cubic-bezier(0.34,1.45,0.64,1), box-shadow 0.2s ease; }
            .dev-domain-card:hover { transform: translateY(-2px); }
        </style>

        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(56,189,248,0.18), rgba(168,85,247,0.14), rgba(16,185,129,0.12));">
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
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s School &amp; Growth Studio` : "School &amp; Child Development Studio"}
                            </h1>
                            <p class="text-xs sm:text-sm muted-text">
                                CDC-style 6-domain developmental tracking, age milestone analysis, monthly/yearly reports, semester classes &amp; study tracker.
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        <button type="button" id="sch-dev-pdf-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">📄 Growth PDF</button>
                        <button type="button" id="sch-add-assign-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                            + Assignment / Exam
                        </button>
                    </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mr-1">Academic Stage:</span>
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

            <!-- 2. CHILD / STUDENT QUICK-SWITCH BAR -->
            ${studentProfiles.length > 0 ? `
                <section class="surface-card rounded-2xl p-3 flex flex-wrap items-center gap-2 ${boxAnim}" style="--stagger-i: 1;">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text mr-1">Child / Student:</span>
                    <button type="button" data-sch-profile="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${state.activeProfileId === "all" ? "app-pill" : "btn-secondary"}">All Learners</button>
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

            <!-- 3. 4 KPI BENTO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-sch-tab-jump="development" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Dev Progress</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${escapeHtml(devAnalytics.bracketMeta.short)}</span>
                    </div>
                    <p class="font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-300">${devAnalytics.overallPct}%</p>
                    <p class="text-[11px] muted-text">${devAnalytics.totalAchieved}/${devAnalytics.totalCount} achieved • ${devAnalytics.totalPracticing} growing</p>
                </button>

                <button type="button" data-sch-tab-jump="assignments" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                    <div class="flex items-center justify-between">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Open Due</span>
                        ${overdueCount > 0 ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-500">${overdueCount} late</span>` : `<span>📝</span>`}
                    </div>
                    <p class="font-display text-2xl font-extrabold">${openAssignments.length}</p>
                    <p class="text-[11px] muted-text">${completedAssignments} completed total</p>
                </button>

                <button type="button" data-sch-tab-jump="grades" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${isPreschool || isElementary ? "Report Checks" : isSecondary ? "Weighted GPA" : "Semester GPA"}</span>
                    <p class="font-display text-2xl font-extrabold accent-gradient-text">
                        ${isPreschool || isElementary ? gradeItems.length : (isSecondary ? (gpaInfo.weightedGpa ?? "--") : (gpaInfo.gpa ?? "--"))}
                    </p>
                    <p class="text-[11px] muted-text">${gpaInfo.avgPct !== null ? `${gpaInfo.avgPct}% avg` : "Log report cards"}</p>
                </button>

                <button type="button" data-sch-tab-jump="study" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 5;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Focus &amp; Supplies</span>
                    <p class="font-display text-2xl font-extrabold">${supplyItems.filter((s) => !s.completed).length} left</p>
                    <p class="text-[11px] muted-text">${completedFocusSessions} timer sessions • ${learningGoals.length} goals</p>
                </button>
            </section>

            <!-- 4. SUBTAB BAR -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="subtab-bar">
                    ${schoolTrackers.development ? `<button type="button" data-sch-tab="development" class="subtab-btn ${activeSchoolTab === "development" ? "active font-bold" : ""}">🌱 Child Development (${devAnalytics.overallPct}%)</button>` : ""}
                    ${schoolTrackers.assignments ? `<button type="button" data-sch-tab="assignments" class="subtab-btn ${activeSchoolTab === "assignments" ? "active font-bold" : ""}">📝 Assignments (${openAssignments.length})</button>` : ""}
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

            <!-- 5. ACTIVE WORKSPACE -->
            <section id="school-workspace">
                ${activeSchoolTab === "development"
                    ? renderChildDevelopmentTab(devRecords, devAnalytics, focusedProfile)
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

    bindSchoolEvents(container, navigate, { activeLevelId, focusedProfile, activeBracketId, devRecords, devAnalytics });

    if (activeSchoolTab === "development") {
        requestAnimationFrame(() => mountDevelopmentCharts(devAnalytics));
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
// TAB 1 (FLAGSHIP): CHILD DEVELOPMENT & PERFORMANCE TRACKING (CDC-STYLE)
// ============================================================================

function renderChildDevelopmentTab(records, analytics, focusedProfile) {
    const childLabel = focusedProfile?.name || "Your Child";
    const visibleRecords = devDomainFilter === "all"
        ? records
        : records.filter((r) => r.domain === devDomainFilter);

    const monthDelta = analytics.thisMonthCount - analytics.prevMonthCount;
    const deltaLabel = monthDelta > 0 ? `+${monthDelta} vs last mo` : monthDelta < 0 ? `${monthDelta} vs last mo` : "Steady pace";
    const curYr = new Date().getFullYear();

    return `
        <div class="space-y-6">
            <!-- Age Bracket Selector & Top Summary -->
            <section class="surface-card rounded-3xl p-5 space-y-4" style="background: linear-gradient(135deg, rgba(16,185,129,0.12), rgba(56,189,248,0.10), rgba(168,85,247,0.08));">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="font-display font-extrabold text-lg">🌱 ${escapeHtml(childLabel)}'s Developmental Growth</h2>
                            <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full app-pill">Stage: ${escapeHtml(analytics.bracketMeta.label)}</span>
                        </div>
                        <p class="text-xs muted-text mt-0.5">Compare progress across all 6 core developmental domains against age-appropriate CDC/AAP-inspired benchmarks.</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" id="sch-dev-add-custom-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">+ Custom Milestone</button>
                        <button type="button" id="sch-dev-export-pdf-2" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">📄 Parent / Doctor PDF</button>
                    </div>
                </div>

                <!-- Age Bracket Pills -->
                <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t app-border">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text mr-1">Age Milestone Set:</span>
                    ${DEV_AGE_BRACKETS.map((b) => `
                        <button
                            type="button"
                            data-dev-bracket="${b.id}"
                            class="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${analytics.bracketMeta.id === b.id ? "btn-primary shadow-sm" : "btn-secondary"}"
                        >
                            ${escapeHtml(b.short)}
                        </button>
                    `).join("")}
                </div>

                <!-- 6-Domain Animated Progress Ring Cards -->
                <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    ${analytics.domainStats.map((d) => {
                        const isSelected = devDomainFilter === d.id;
                        const statusText = d.askPro > 0
                            ? `🩺 ${d.askPro} to discuss`
                            : d.pct >= d.benchmark
                                ? `✨ On / Above benchmark (${d.benchmark}%)`
                                : `🌱 Growing toward ${d.benchmark}%`;
                        return `
                            <button
                                type="button"
                                data-dev-domain="${d.id}"
                                class="dev-domain-card subtle-card p-3.5 text-left flex items-center gap-3.5 border cursor-pointer ${isSelected ? "ring-2 ring-indigo-400" : ""}"
                                style="background: ${d.bg}; border-color: ${d.border};"
                            >
                                ${renderProgressRingSVG(d.pct, d.color, d.icon)}
                                <div class="min-w-0 flex-1 space-y-1">
                                    <div class="flex items-center justify-between gap-1">
                                        <p class="font-display font-extrabold text-xs sm:text-sm truncate">${escapeHtml(d.label)}</p>
                                        <span class="font-mono text-xs font-extrabold" style="color:${d.color};">${d.pct}%</span>
                                    </div>
                                    <p class="text-[10.5px] font-semibold secondary-text truncate">${escapeHtml(statusText)}</p>
                                    <div class="flex items-center gap-1.5 text-[10px] font-bold muted-text">
                                        <span>🌟 ${d.achieved}/${d.total}</span>
                                        <span>• 🌱 ${d.practicing}</span>
                                    </div>
                                </div>
                            </button>
                        `;
                    }).join("")}
                </div>
            </section>

            <!-- Analysis Dashboard: Radar Chart + Strengths / Areas Needing Support -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <section class="surface-card rounded-3xl p-5 lg:col-span-6 flex flex-col justify-between gap-3">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h3 class="font-display font-bold text-base">📊 Age-Based Milestone Comparison</h3>
                            <p class="text-[11px] muted-text">Solid fill = ${escapeHtml(childLabel)} • Dashed line = typical ${escapeHtml(analytics.bracketMeta.label)} benchmark</p>
                        </div>
                        <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">${analytics.overallPct}% vs ${analytics.avgBenchmark}%</span>
                    </div>
                    <div class="relative w-full h-64 flex items-center justify-center">
                        <canvas id="sch-dev-radar-canvas"></canvas>
                    </div>
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-6 flex flex-col justify-between gap-4">
                    <div class="space-y-3">
                        <h3 class="font-display font-bold text-base">✨ Strengths &amp; Gentle Support Areas</h3>

                        <!-- Shining Strengths -->
                        <div class="subtle-card p-3.5 space-y-1.5 border border-emerald-400/35" style="background: rgba(16,185,129,0.08);">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">🌟 Shining Strengths</p>
                            ${analytics.strengths.length === 0 ? `
                                <p class="text-xs muted-text">Tap milestones below as <strong>Achieved</strong> or <strong>Practicing</strong> to light up ${escapeHtml(childLabel)}'s top strengths!</p>
                            ` : `
                                <div class="flex flex-wrap gap-1.5">
                                    ${analytics.strengths.map((s) => `
                                        <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                            ${s.icon} ${escapeHtml(s.short)} (${s.pct}%)
                                        </span>
                                    `).join("")}
                                </div>
                            `}
                        </div>

                        <!-- Areas Needing Attention / Gentle Support -->
                        <div class="subtle-card p-3.5 space-y-1.5 border border-amber-400/35" style="background: rgba(245,158,11,0.08);">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">🌱 Areas to Nurture Next</p>
                            ${analytics.attentionAreas.length === 0 ? `
                                <p class="text-xs font-semibold text-emerald-600 dark:text-emerald-300">Wonderful balance across all 6 developmental domains!</p>
                            ` : `
                                <div class="space-y-1.5">
                                    ${analytics.attentionAreas.slice(0, 3).map((a) => `
                                        <div class="text-xs space-y-0.5">
                                            <p class="font-bold">${a.icon} ${escapeHtml(a.label)} <span class="font-mono text-[11px] muted-text">(${a.pct}%${a.askPro > 0 ? ` • 🩺 ${a.askPro} flagged` : ""})</span></p>
                                            <p class="text-[11px] secondary-text leading-snug">${escapeHtml(a.tip)}</p>
                                        </div>
                                    `).join("")}
                                </div>
                            `}
                        </div>
                    </div>

                    ${analytics.checkupQuestions.length > 0 ? `
                        <div class="rounded-2xl p-3 bg-rose-500/12 border border-rose-400/35 space-y-1">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-300">🩺 Questions for Your Next Pediatrician / Teacher Visit (${analytics.checkupQuestions.length})</p>
                            ${analytics.checkupQuestions.slice(0, 3).map((q) => `<p class="text-[11px] font-semibold truncate">• ${escapeHtml(q.title)}</p>`).join("")}
                        </div>
                    ` : `
                        <p class="text-[10.5px] muted-text leading-snug">ℹ️ Developmental milestones vary widely from child to child. This tracker is designed to celebrate growth and help prepare checkup notes—not to provide a medical diagnosis.</p>
                    `}
                </section>
            </div>

            <!-- Interactive Milestone Checklist (CDC Milestone Tracker Experience) -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-display font-bold text-base">📋 ${escapeHtml(analytics.bracketMeta.label)} Milestone Checklist (${visibleRecords.length})</h3>
                        <p class="text-xs muted-text">Tap a status pill to update live—click 📝 on any item to record parent observation notes.</p>
                    </div>
                    <div class="flex flex-wrap gap-1">
                        <button type="button" data-dev-domain="all" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${devDomainFilter === "all" ? "app-pill" : "btn-secondary"}">All 6</button>
                        ${DEV_DOMAINS.map((d) => `
                            <button type="button" data-dev-domain="${d.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${devDomainFilter === d.id ? "app-pill" : "btn-secondary"}">${d.icon} ${escapeHtml(d.short)}</button>
                        `).join("")}
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${visibleRecords.map((rec) => {
                        const dom = DEV_DOMAINS.find((d) => d.id === rec.domain) || DEV_DOMAINS[0];
                        return `
                            <article data-school-card="${escapeHtml(rec.docId || rec.milestoneKey)}" class="subtle-card p-3.5 space-y-2.5" style="border-left: 4px solid ${dom.color};">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0 flex-1 space-y-1">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <span class="text-[10px] font-extrabold px-2 py-0.2 rounded-full" style="background:${dom.bg}; color:${dom.color};">${dom.icon} ${escapeHtml(dom.short)}</span>
                                            ${rec.achievedDate && rec.status === "achieved" ? `<span class="text-[10px] font-bold text-emerald-600 dark:text-emerald-300">✓ ${escapeHtml(formatDateShort(rec.achievedDate))}</span>` : ""}
                                            ${rec.isCustom ? `<span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full subtle-card">Custom</span>` : ""}
                                        </div>
                                        <p class="font-bold text-xs sm:text-sm leading-snug break-words">${escapeHtml(rec.title)}</p>
                                        ${rec.notes ? `<p class="text-[11px] italic secondary-text bg-white/40 dark:bg-black/20 rounded-xl px-2.5 py-1.5">📝 "${escapeHtml(rec.notes)}"</p>` : ""}
                                    </div>
                                    <div class="flex items-center gap-1 flex-shrink-0">
                                        <button type="button" class="dev-note-btn icon-btn w-7 h-7 rounded-full text-xs flex items-center justify-center" data-mkey="${escapeHtml(rec.milestoneKey)}" title="Add parent observation note">📝</button>
                                        ${rec.isCustom && rec.docId ? `<button type="button" class="sch-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-sch-id="${escapeHtml(rec.docId)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>` : ""}
                                    </div>
                                </div>

                                <div class="grid grid-cols-4 gap-1.5 pt-1">
                                    ${Object.entries(DEV_STATUS_META).map(([stId, stMeta]) => {
                                        const active = rec.status === stId;
                                        return `
                                            <button
                                                type="button"
                                                data-dev-set-status="${stId}"
                                                data-mkey="${escapeHtml(rec.milestoneKey)}"
                                                class="py-1.5 px-1.5 rounded-xl text-[10px] font-extrabold border transition-all cursor-pointer truncate ${active ? `${stMeta.cls} ring-1 ring-current` : "bg-white/35 dark:bg-white/5 border-transparent muted-text hover:text-current"}"
                                                title="${escapeHtml(stMeta.label)}"
                                            >
                                                ${stMeta.icon} ${escapeHtml(stMeta.short)}
                                            </button>
                                        `;
                                    }).join("")}
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            </section>

            <!-- Monthly & Yearly Progress Reports -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="font-display font-bold text-base">📈 Monthly &amp; Yearly Progress Reports</h3>
                        <p class="text-xs muted-text">Track growth momentum month-by-month and across the entire year.</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="subtle-card p-1 rounded-full inline-flex gap-1">
                            <button type="button" data-dev-rep-mode="monthly" class="px-3 py-1 rounded-full text-xs font-bold ${devReportRange === "monthly" ? "btn-primary" : "muted-text"}">Monthly</button>
                            <button type="button" data-dev-rep-mode="yearly" class="px-3 py-1 rounded-full text-xs font-bold ${devReportRange === "yearly" ? "btn-primary" : "muted-text"}">Yearly</button>
                        </div>
                        ${devReportRange === "monthly" ? `
                            <input type="month" id="dev-rep-month-picker" value="${escapeHtml(devReportMonth)}" class="app-input px-3 py-1.5 rounded-full text-xs font-bold">
                        ` : `
                            <div class="subtle-card p-1 rounded-full inline-flex gap-1">
                                ${[curYr - 1, curYr, curYr + 1].map((y) => `<button type="button" data-dev-rep-year="${y}" class="px-2.5 py-1 rounded-full text-xs font-bold ${devReportYear === y ? "app-pill" : "muted-text"}">${y}</button>`).join("")}
                            </div>
                        `}
                    </div>
                </div>

                ${devReportRange === "monthly" ? `
                    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                        <div class="md:col-span-4 subtle-card p-4 text-center space-y-1">
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Milestones Achieved (${escapeHtml(devReportMonth)})</p>
                            <p class="font-display text-4xl font-extrabold text-emerald-600 dark:text-emerald-300">${analytics.thisMonthCount}</p>
                            <p class="text-xs font-bold muted-text">${escapeHtml(deltaLabel)}</p>
                        </div>
                        <div class="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            ${analytics.monthlyByDomain.map((d) => `
                                <div class="subtle-card p-3 space-y-1">
                                    <p class="text-[11px] font-bold truncate">${d.icon} ${escapeHtml(d.short)}</p>
                                    <p class="font-display text-lg font-extrabold" style="color:${d.color};">+${d.monthCount}</p>
                                    <p class="text-[10px] muted-text">achieved this month</p>
                                </div>
                            `).join("")}
                        </div>
                    </div>
                ` : `
                    <div class="space-y-3">
                        <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                            <span>Yearly Milestones Achieved in ${devReportYear}: <strong class="text-emerald-600 dark:text-emerald-300">${analytics.yearTotalAchieved}</strong></span>
                            <span class="muted-text">Jan – Dec monthly velocity</span>
                        </div>
                        <div class="relative w-full h-56">
                            <canvas id="sch-dev-trend-canvas"></canvas>
                        </div>
                    </div>
                `}
            </section>
        </div>
    `;
}

function mountDevelopmentCharts(analytics) {
    const ChartLib = window.Chart;
    if (typeof ChartLib !== "function") return;
    const isDark = document.documentElement.getAttribute("data-mode") === "dark";
    const gridCol = isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.10)";
    const textCol = isDark ? "#e2e8f0" : "#334155";

    const radarCanvas = document.getElementById("sch-dev-radar-canvas");
    if (radarCanvas) {
        devRadarChart = new ChartLib(radarCanvas, {
            type: "radar",
            data: {
                labels: analytics.domainStats.map((d) => d.short),
                datasets: [
                    {
                        label: "Child Progress (%)",
                        data: analytics.domainStats.map((d) => d.pct),
                        backgroundColor: "rgba(16, 185, 129, 0.24)",
                        borderColor: "#10b981",
                        pointBackgroundColor: analytics.domainStats.map((d) => d.color),
                        pointRadius: 4,
                        borderWidth: 2.5
                    },
                    {
                        label: "Age Benchmark (%)",
                        data: analytics.domainStats.map((d) => d.benchmark),
                        backgroundColor: "rgba(99, 102, 241, 0.08)",
                        borderColor: "#6366f1",
                        borderDash: [5, 4],
                        pointRadius: 2.5,
                        borderWidth: 1.8
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: {
                        min: 0,
                        max: 100,
                        ticks: { display: false, stepSize: 25 },
                        grid: { color: gridCol },
                        angleLines: { color: gridCol },
                        pointLabels: { color: textCol, font: { size: 11, weight: "700" } }
                    }
                },
                plugins: {
                    legend: { position: "bottom", labels: { color: textCol, boxWidth: 12, font: { size: 11 } } }
                }
            }
        });
    }

    const trendCanvas = document.getElementById("sch-dev-trend-canvas");
    if (trendCanvas) {
        devTrendChart = new ChartLib(trendCanvas, {
            type: "bar",
            data: {
                labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
                datasets: [{
                    label: "Milestones Achieved",
                    data: analytics.yearlyMonthlyCounts,
                    backgroundColor: "rgba(16, 185, 129, 0.72)",
                    borderRadius: 8,
                    maxBarThickness: 28
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { grid: { display: false }, ticks: { color: textCol, font: { size: 11 } } },
                    y: { beginAtZero: true, ticks: { stepSize: 1, color: textCol }, grid: { color: gridCol } }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }
}

// ============================================================================
// TAB 2: ASSIGNMENTS & EXAMS (PURE TRACKING — NO LEARNING ACTIVITY BANK)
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
                    <div class="flex justify-center">${renderKawaiiStudyBuddy(levelId, false)}</div>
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
// TAB 5: STUDY TIMER, GOALS & SUPPLIES CHECKLIST (KEPT CLEAN ALONGSIDE DEV)
// ============================================================================

function renderStudyTimerAndSuppliesTab(learningGoals, supplyItems, levelId) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section class="surface-card rounded-3xl p-5 lg:col-span-6 text-center space-y-4">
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
                        <h2 class="font-display font-bold text-base">🌟 Growth &amp; School Goals</h2>
                        <button type="button" id="sch-add-lgoal-btn" class="btn-secondary px-3 py-1 rounded-full text-xs font-bold">+ Goal</button>
                    </div>
                    ${learningGoals.length === 0 ? `<p class="text-xs muted-text">Track personal school or habit milestones over the term.</p>` : learningGoals.map((lg) => `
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
                        <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add supply (calculator, art smock, uniform)...">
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
// MODALS (CUSTOM MILESTONE, OBSERVATION NOTE, ASSIGNMENT, COURSE, CLASS, GRADE)
// ============================================================================

function openCustomMilestoneModal(bracketId) {
    openModal("🌱 Add Custom Developmental Milestone", `
        <form id="dev-custom-m-form" class="space-y-3">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Domain</label>
                <select name="domain" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${DEV_DOMAINS.map((d) => `<option value="${d.id}">${d.icon} ${escapeHtml(d.label)}</option>`).join("")}
                </select>
            </div>
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Rides balance bike uphill, Says 'please' unprompted">
            <select name="status" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                ${Object.entries(DEV_STATUS_META).map(([k, m]) => `<option value="${k}">${m.icon} ${escapeHtml(m.label)}</option>`).join("")}
            </select>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Parent observation note (optional)..."></textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="dev-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Milestone</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#dev-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#dev-custom-m-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const status = fd.get("status") || "practicing";
                await addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "dev_milestone",
                    isCustom: true,
                    milestoneKey: `custom_${Date.now().toString(36)}`,
                    bracketId,
                    domain: fd.get("domain") || "cognitive",
                    title: fd.get("title").trim(),
                    status,
                    achievedDate: status === "achieved" ? getTodayISO() : "",
                    notes: (fd.get("notes") || "").trim(),
                    profileId: state.activeProfileId || "all",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Custom milestone added!", "success");
            });
        }
    });
}

function openMilestoneNoteModal(rec, bracketId) {
    openModal("📝 Parent Observation Note", `
        <form id="dev-note-form" class="space-y-3">
            <p class="text-xs font-bold">${escapeHtml(rec.title)}</p>
            <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Record what you noticed, date details, or a question for your doctor/teacher...">${escapeHtml(rec.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="dev-note-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Note</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#dev-note-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#dev-note-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const notes = String(new FormData(e.target).get("notes") || "").trim();
                if (rec.docId) {
                    await updateDoc(householdDocRef(state.householdId, "schoolWork", rec.docId), { notes, updatedAt: serverTimestamp() });
                } else {
                    await addDoc(householdCol(state.householdId, "schoolWork"), {
                        kind: "dev_milestone",
                        milestoneKey: rec.milestoneKey,
                        bracketId,
                        domain: rec.domain,
                        title: rec.title,
                        status: rec.status || "not_yet",
                        achievedDate: rec.achievedDate || "",
                        notes,
                        isCustom: false,
                        profileId: state.activeProfileId || "all",
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }
                closeModal();
                showToast("Observation note saved!", "success");
            });
        }
    });
}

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
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Preschool Circle, Math, Soccer Practice">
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
    openModal("New Growth / School Goal", `
        <form id="sch-lgoal-form" class="space-y-3">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Pack backpack nightly, Master multiplication">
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

function bindSchoolEvents(container, navigate, { activeLevelId, focusedProfile, activeBracketId, devRecords, devAnalytics }) {
    const defKind = activeLevelId === "preschool" ? "skill" : "homework";

    container.querySelector("#sch-add-assign-btn")?.addEventListener("click", () => openAssignmentModal(null, defKind));
    container.querySelector("#sch-tab-add-course-btn")?.addEventListener("click", () => openCourseModal(null));
    container.querySelector("#sch-tab-add-sched-btn")?.addEventListener("click", () => openSchoolScheduleModal("class", null));
    container.querySelector("#sch-add-meeting-btn")?.addEventListener("click", () => openSchoolScheduleModal("meeting", null));
    container.querySelector("#sch-add-grade-btn")?.addEventListener("click", () => openGradeModal(null, activeLevelId));
    container.querySelector("#sch-add-lgoal-btn")?.addEventListener("click", () => openLearningGoalModal());

    const runPdfExport = () => exportDevelopmentReportPdf(focusedProfile?.name || "Child", devAnalytics, devRecords);
    container.querySelector("#sch-dev-pdf-btn")?.addEventListener("click", runPdfExport);
    container.querySelector("#sch-dev-export-pdf-2")?.addEventListener("click", runPdfExport);
    container.querySelector("#sch-dev-add-custom-btn")?.addEventListener("click", () => openCustomMilestoneModal(activeBracketId));

    // Development Controls
    container.querySelectorAll("[data-dev-bracket]").forEach((btn) => {
        btn.addEventListener("click", () => {
            devAgeBracketOverride = btn.dataset.devBracket || "";
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-dev-domain]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const next = btn.dataset.devDomain || "all";
            devDomainFilter = (devDomainFilter === next && next !== "all") ? "all" : next;
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-dev-rep-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            devReportRange = btn.dataset.devRepMode || "monthly";
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelector("#dev-rep-month-picker")?.addEventListener("change", (e) => {
        if (e.target.value) {
            devReportMonth = e.target.value;
            renderSchool(container, navigate, { animate: false });
        }
    });

    container.querySelectorAll("[data-dev-rep-year]").forEach((btn) => {
        btn.addEventListener("click", () => {
            devReportYear = Number(btn.dataset.devRepYear) || new Date().getFullYear();
            renderSchool(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-dev-set-status]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const status = btn.dataset.devSetStatus;
            const mkey = btn.dataset.mkey;
            const rec = devRecords.find((r) => r.milestoneKey === mkey);
            if (!rec) return;

            const achievedDate = status === "achieved" ? (rec.achievedDate || getTodayISO()) : "";
            if (rec.docId) {
                await updateDoc(householdDocRef(state.householdId, "schoolWork", rec.docId), {
                    status,
                    achievedDate,
                    updatedAt: serverTimestamp()
                });
            } else {
                await addDoc(householdCol(state.householdId, "schoolWork"), {
                    kind: "dev_milestone",
                    milestoneKey: rec.milestoneKey,
                    bracketId: activeBracketId,
                    domain: rec.domain,
                    title: rec.title,
                    status,
                    achievedDate,
                    notes: rec.notes || "",
                    isCustom: false,
                    profileId: state.activeProfileId || "all",
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            }
            if (status === "achieved") {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast("Milestone celebrated! 🌟", "success");
            }
        });
    });

    container.querySelectorAll(".dev-note-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const rec = devRecords.find((r) => r.milestoneKey === btn.dataset.mkey);
            if (rec) openMilestoneNoteModal(rec, activeBracketId);
        });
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
        devAgeBracketOverride = "";
        setActiveProfile(btn.dataset.schProfile);
    }));
    container.querySelector("#sch-toggle-all-tabs-btn")?.addEventListener("click", () => {
        showAllSchoolTabs = !showAllSchoolTabs;
        renderSchool(container, navigate, { animate: false });
    });
    container.querySelectorAll("[data-sch-tab], [data-sch-tab-jump]").forEach((btn) => btn.addEventListener("click", () => {
        activeSchoolTab = btn.dataset.schTab || btn.dataset.schTabJump || "development";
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
        if (cb.checked) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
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
