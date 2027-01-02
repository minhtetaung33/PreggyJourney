export const NAV_MODULES = [
    { id: "home",        label: "Home",             icon: "🏡", color: "indigo",  alwaysVisible: true },
    { id: "my-day",      label: "My Day",           icon: "🌤️", color: "coral" },
    { id: "calendar",    label: "Calendar",         icon: "📅", color: "sky" },
    { id: "people",      label: "People",           icon: "🧸", color: "rose" },
    { id: "health",      label: "Health",           icon: "💖", color: "emerald" },
    { id: "meals",       label: "Meals",            icon: "🍓", color: "amber" },
    { id: "school",      label: "School",           icon: "🎒", color: "blue" },
    { id: "work",        label: "Work",             icon: "💼", color: "teal" },
    { id: "money",       label: "Money",            icon: "🐷", color: "teal" },
    { id: "household",   label: "Home & Chores",    icon: "🪴", color: "orange" },
    { id: "notes",       label: "Notes & Timeline", icon: "💌", color: "violet" },
    { id: "goals",       label: "Goals & Habits",   icon: "🌟", color: "yellow" }
];

export const THEMES = [
    { id: "lavender", name: "Lavender Bloom", swatch: "linear-gradient(135deg, #8b5cf6, #ec4899)" },
    { id: "mint",     name: "Mint Breeze",    swatch: "linear-gradient(135deg, #10b981, #06b6d4)" },
    { id: "peach",    name: "Peach Sunset",   swatch: "linear-gradient(135deg, #fb923c, #fb7185)" },
    { id: "sky",      name: "Sky Harbor",     swatch: "linear-gradient(135deg, #38bdf8, #6366f1)" },
    { id: "berry",    name: "Berry Pop",      swatch: "linear-gradient(135deg, #f472b6, #8b5cf6)" }
];

export const SPATIAL_ENVIRONMENTS = [
    {
        id: "living-room",
        name: "Sunlit Living Room",
        icon: "🛋️",
        desc: "Warm daylight interior",
        suggestedMode: "light",
        preview: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=420&q=70"
    },
    {
        id: "evening-loft",
        name: "Cozy Evening Loft",
        icon: "🕯️",
        desc: "Soft golden-hour room",
        suggestedMode: "dark",
        preview: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=420&q=70"
    },
    {
        id: "yosemite-dawn",
        name: "Yosemite Dawn",
        icon: "🏔️",
        desc: "Alpine sunrise vista",
        suggestedMode: "dark",
        preview: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=420&q=70"
    },
    {
        id: "coastal-mist",
        name: "Coastal Horizon",
        icon: "🌊",
        desc: "Breezy ocean sunlight",
        suggestedMode: "light",
        preview: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=420&q=70"
    },
    {
        id: "aurora-night",
        name: "Aurora Night",
        icon: "🌌",
        desc: "Starlit northern sky",
        suggestedMode: "dark",
        preview: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=420&q=70"
    },
    {
        id: "custom",
        name: "My Room Photo",
        icon: "📷",
        desc: "Use your own backdrop URL",
        suggestedMode: "dark",
        preview: ""
    }
];

export const GLASS_CLARITY_LEVELS = [
    { id: "clear",    label: "Crystal Clear", desc: "Light blur, strong room passthrough" },
    { id: "balanced", label: "Spatial Glass", desc: "Balanced frosted glass depth" },
    { id: "frosted",  label: "Deep Frost",    desc: "Extra blur for maximum contrast" }
];

export const LUMA_QUIPS = [
    "Boop! Ready for a great day ✨",
    "One calm step at a time 🫧",
    "Hydration check! 💧",
    "You've got this! 🌟",
    "Floating right beside you ☁️",
    "High five! 🙌",
    "Sparkle mode activated 🪄",
    "Take a deep breath 🌸"
];

export const DAILY_HERO_THEMES = [
    {
        id: "pastel-family-cozy",
        number: "01",
        name: "Pastel Family Cozy",
        tone: "light",
        accentIcon: "☀️",
        taglineLine1: "Plan • Organize • Track • Thrive",
        taglineLine2: "for You and Your Family",
        particleType: "motes",
        customArtPath: "./assets/hero-01.png",
        tiles: [
            { label: "Plan",   icon: "📅", view: "my-day" },
            { label: "Track",  icon: "📊", view: "goals" },
            { label: "Family", icon: "🧸", view: "people" },
            { label: "Budget", icon: "🐷", view: "money" },
            { label: "Home",   icon: "🪴", view: "household" }
        ]
    },
    {
        id: "nature-productivity",
        number: "02",
        name: "Nature & Productivity",
        tone: "dark",
        accentIcon: "🌱",
        taglineLine1: "Organize Your Life, Achieve Your Goals,",
        taglineLine2: "and Enjoy the Journey",
        particleType: "fireflies",
        customArtPath: "./assets/hero-02.png",
        tiles: [
            { label: "Tasks",    icon: "✅", view: "my-day" },
            { label: "Calendar", icon: "📅", view: "calendar" },
            { label: "Goals",    icon: "🎯", view: "goals" },
            { label: "Notes",    icon: "💌", view: "notes" },
            { label: "School",   icon: "🎒", view: "school" }
        ]
    },
    {
        id: "galaxy-dream",
        number: "03",
        name: "Galaxy Dream",
        tone: "dark",
        accentIcon: "✨",
        taglineLine1: "Wind Down • Plan Tomorrow •",
        taglineLine2: "Keep Life in Balance",
        particleType: "stars",
        customArtPath: "./assets/hero-03.png",
        tiles: [
            { label: "My Day",   icon: "🌤️", view: "my-day" },
            { label: "Journal",  icon: "💌", view: "notes" },
            { label: "Goals",    icon: "🌟", view: "goals" },
            { label: "Wellness", icon: "🪷", view: "health" },
            { label: "Calendar", icon: "📅", view: "calendar" }
        ]
    },
    {
        id: "cherry-blossom",
        number: "04",
        name: "Cherry Blossom Serenity",
        tone: "light",
        accentIcon: "🌸",
        taglineLine1: "Stay Organized, Healthy,",
        taglineLine2: "and Happier Every Day",
        particleType: "petals",
        customArtPath: "./assets/hero-04.png",
        tiles: [
            { label: "Schedule", icon: "📅", view: "calendar" },
            { label: "Meals",    icon: "🍓", view: "meals" },
            { label: "Health",   icon: "💖", view: "health" },
            { label: "Budget",   icon: "🐷", view: "money" },
            { label: "Home",     icon: "🪴", view: "household" }
        ]
    },
    {
        id: "ocean-breeze",
        number: "05",
        name: "Ocean Breeze",
        tone: "light",
        accentIcon: "🌊",
        taglineLine1: "Plan Your Day, Track Your Goals,",
        taglineLine2: "and Make Time for What You Love",
        particleType: "shimmer",
        customArtPath: "./assets/hero-05.png",
        tiles: [
            { label: "Planner",  icon: "🌤️", view: "my-day" },
            { label: "Calendar", icon: "📅", view: "calendar" },
            { label: "Fitness",  icon: "💖", view: "health" },
            { label: "Budget",   icon: "🐷", view: "money" },
            { label: "Notes",    icon: "💌", view: "notes" }
        ]
    },
    {
        id: "urban-modern",
        number: "06",
        name: "Urban Modern",
        tone: "dark",
        accentIcon: "👋",
        taglineLine1: "Stay Productive, Organized,",
        taglineLine2: "and in Control of Your Life",
        particleType: "bokeh",
        customArtPath: "./assets/hero-06.png",
        tiles: [
            { label: "Work",     icon: "💼", view: "work" },
            { label: "Tasks",    icon: "✅", view: "my-day" },
            { label: "Finance",  icon: "🐷", view: "money" },
            { label: "Schedule", icon: "📅", view: "calendar" },
            { label: "Notes",    icon: "💌", view: "notes" }
        ]
    },
    {
        id: "autumn-cozy",
        number: "07",
        name: "Autumn Cozy",
        tone: "dark",
        accentIcon: "🍁",
        taglineLine1: "Plan • Cook • Organize • Enjoy",
        taglineLine2: "Life's Cozy Moments",
        particleType: "leaves",
        customArtPath: "./assets/hero-07.png",
        tiles: [
            { label: "Meals",  icon: "🍓", view: "meals" },
            { label: "Home",   icon: "🪴", view: "household" },
            { label: "Budget", icon: "🐷", view: "money" },
            { label: "Notes",  icon: "💌", view: "notes" },
            { label: "Family", icon: "🧸", view: "people" }
        ]
    },
    {
        id: "winter-wonderland",
        number: "08",
        name: "Winter Wonderland",
        tone: "dark",
        accentIcon: "❄️",
        taglineLine1: "Relax • Reflect • Plan Ahead",
        taglineLine2: "for a Balanced Life",
        particleType: "snow",
        customArtPath: "./assets/hero-08.png",
        tiles: [
            { label: "Wellness", icon: "💖", view: "health" },
            { label: "Journal",  icon: "💌", view: "notes" },
            { label: "Goals",    icon: "🌟", view: "goals" },
            { label: "Plan",     icon: "🌤️", view: "my-day" },
            { label: "Calendar", icon: "📅", view: "calendar" }
        ]
    },
    {
        id: "minimal-glass",
        number: "09",
        name: "Minimal Glass Elegance",
        tone: "light",
        accentIcon: "✨",
        taglineLine1: "A Simpler, Smarter Way to Organize",
        taglineLine2: "Your Life",
        particleType: "bubbles",
        customArtPath: "./assets/hero-09.png",
        tiles: [
            { label: "Tasks",    icon: "✅", view: "my-day" },
            { label: "Calendar", icon: "📅", view: "calendar" },
            { label: "Notes",    icon: "💌", view: "notes" },
            { label: "Goals",    icon: "🌟", view: "goals" },
            { label: "Home",     icon: "🪴", view: "household" }
        ]
    },
    {
        id: "kawaii-fantasy",
        number: "10",
        name: "Kawaii Fantasy",
        tone: "dark",
        accentIcon: "🌙",
        taglineLine1: "Reflect • Plan • Rest Well",
        taglineLine2: "for a Brighter Tomorrow.",
        particleType: "sparkles",
        customArtPath: "./assets/hero-10.png",
        tiles: [
            { label: "Sleep",    icon: "🛏️", view: "health" },
            { label: "Wellness", icon: "🪷", view: "health" },
            { label: "Journal",  icon: "💌", view: "notes" },
            { label: "Goals",    icon: "🌟", view: "goals" },
            { label: "Calendar", icon: "📅", view: "calendar" }
        ]
    }
];

export function getDailyHeroTheme(overrideIndex = null, baseDate = new Date()) {
    const total = DAILY_HERO_THEMES.length;
    if (typeof overrideIndex === "number" && overrideIndex >= 0 && overrideIndex < total) {
        return { theme: DAILY_HERO_THEMES[overrideIndex], index: overrideIndex, isAuto: false };
    }
    const startOfYear = new Date(baseDate.getFullYear(), 0, 0);
    const diffMs = baseDate - startOfYear;
    const dayOfYear = Math.floor(diffMs / 86400000);
    const index = ((dayOfYear - 1) % total + total) % total;
    return { theme: DAILY_HERO_THEMES[index], index, isAuto: true };
}

export const RELATIONSHIPS = [
    { id: "me",            label: "Me (Account Owner)", icon: "🌟" },
    { id: "spouse",        label: "Spouse / Partner",   icon: "💕" },
    { id: "child",         label: "Child",              icon: "🐣" },
    { id: "baby",          label: "Baby / Infant",      icon: "🍼" },
    { id: "parent",        label: "Parent",             icon: "🏡" },
    { id: "grandparent",   label: "Grandparent",        icon: "🌻" },
    { id: "sibling",       label: "Sibling / Relative", icon: "🎀" },
    { id: "roommate",      label: "Roommate",           icon: "🪴" },
    { id: "care_recipient",label: "Care Recipient",     icon: "💖" },
    { id: "pet",           label: "Pet",                icon: "🐾" }
];

export const PROFILE_AVATARS = [
    "🐻", "🐰", "🦊", "🐼", "🐨", "🐱", "🐶", "🐣", "🦄", "🐹",
    "🐸", "🦁", "🐙", "🦋", "🐝", "🧸", "🌸", "🍓", "🌈", "☁️",
    "🥰", "👶", "👧", "👦", "👩", "👨", "👵", "👴"
];

export const PROFILE_COLORS = [
    "#7c3aed", "#ec4899", "#0ea5e9", "#10b981", "#f59e0b",
    "#ef4444", "#14b8a6", "#6366f1", "#f97316", "#84cc16"
];

export const HOUSEHOLD_ROLES = [
    { id: "owner",     label: "Owner",        desc: "Full access to all household modules, settings, and roles." },
    { id: "parent",    label: "Parent",       desc: "Manage family profiles, school, health, finances, and chores." },
    { id: "caregiver", label: "Caregiver",    desc: "Manage health, schedules, meals, and care logs." },
    { id: "member",    label: "Member",       desc: "Manage shared daily tasks, meals, chores, and own private items." },
    { id: "child",     label: "Child / Teen", desc: "Access own schedule, schoolwork, habits, chores, and allowance." }
];

export const LIFE_STAGES = {
    newborn_baby: {
        id: "newborn_baby",
        label: "Newborn / Baby",
        icon: "🍼",
        recommendedModules: ["baby_feeding", "baby_diapers", "baby_sleep", "baby_milestones", "baby_vaccines", "allergen_watch", "health_appointments"],
        trackers: ["Feeding & Milk Log", "Diaper Tracker", "Nap & Sleep Schedule", "Growth Milestones", "First Foods & Allergen Watch", "Pediatric Visits"]
    },
    toddler: {
        id: "toddler",
        label: "Infant / Toddler",
        icon: "🧸",
        recommendedModules: ["toddler_meals", "allergen_watch", "toddler_potty", "baby_sleep", "baby_milestones", "toddler_learning", "baby_vaccines"],
        trackers: ["Little Menu & Snacks", "Allergen Watch", "Nap Routines", "Potty Training", "Growth Milestones", "Early School Routines"]
    },
    preschool: {
        id: "preschool",
        label: "Preschool Child",
        icon: "🎨",
        recommendedModules: ["toddler_meals", "toddler_learning", "school_calendar", "chores", "health_wellness"],
        trackers: ["Preschool Routines", "School Overview & Stars", "Class Schedule", "Simple Chores", "Nutrition & Sleep"]
    },
    school_age: {
        id: "school_age",
        label: "School-Age Child",
        icon: "🎒",
        recommendedModules: ["school_homework", "school_grades", "school_calendar", "extracurriculars", "school_study", "chores"],
        trackers: ["Homework & Assignments", "Report Card & Grades", "School Timetable", "Extracurriculars", "Study Timer & Supplies", "Chores"]
    },
    teenager: {
        id: "teenager",
        label: "Teenager",
        icon: "🎧",
        recommendedModules: ["school_homework", "school_exams", "school_grades", "school_study", "personal_goals", "allowance_budget", "health_fitness", "chores"],
        trackers: ["Exams & Projects", "Homework & Weighted GPA", "Allowance & Spending", "Fitness & Sports", "Personal Goals", "Study Timer"]
    },
    young_adult: {
        id: "young_adult",
        label: "Young Adult / Student",
        icon: "🎓",
        recommendedModules: ["school_homework", "school_grades", "school_calendar", "school_study", "work_schedule", "work_time", "finance_budget", "health_wellness", "personal_goals", "habits"],
        trackers: ["Courses, Semesters & GPA", "Work & Time Tracker", "Personal Budget", "Fitness & Meals", "Habits & Goals", "Important Documents"]
    },
    adult: {
        id: "adult",
        label: "Adult / Professional",
        icon: "💼",
        recommendedModules: ["work_schedule", "work_time", "work_projects", "finance_budget", "health_wellness", "household_chores", "personal_goals", "habits"],
        trackers: ["Visual Projects Board", "Work Schedule & Time Tracker", "Budgets & Bills", "Health & Fitness", "Household Tasks", "Habits & Goals"]
    },
    pregnant: {
        id: "pregnant",
        label: "Pregnant (Optional)",
        icon: "🤰",
        recommendedModules: ["pregnancy_tracker", "health_wellness", "medications", "health_appointments", "calm_space"],
        trackers: ["Week & Trimester Tracker", "Prenatal Visits", "Prenatal Nutrition", "Supplements", "Calm Space"]
    },
    new_parent: {
        id: "new_parent",
        label: "New Parent / Parent",
        icon: "🏡",
        recommendedModules: ["family_coordination", "household_chores", "finance_budget", "meal_planning", "health_wellness"],
        trackers: ["Family Schedule", "Meal & Grocery Sync", "Household Budget", "School Monitoring", "Self-Care"]
    },
    older_adult: {
        id: "older_adult",
        label: "Older Adult",
        icon: "🌻",
        recommendedModules: ["medications", "pillbox_4time", "health_appointments", "elder_mobility", "care_routines", "health_records"],
        trackers: ["4-Time Pillbox", "Medical Appointments", "Daily Care Routines", "Mobility & Balance", "Health Records"]
    },
    retired: {
        id: "retired",
        label: "Retired",
        icon: "🍵",
        recommendedModules: ["health_wellness", "medications", "pillbox_4time", "elder_mobility", "finance_budget", "travel_hobbies", "personal_goals"],
        trackers: ["Wellness & Mobility", "4-Time Pillbox", "Retirement Budget", "Travel & Hobbies", "Community & Volunteering"]
    },
    caregiver: {
        id: "caregiver",
        label: "Caregiver",
        icon: "🫶",
        recommendedModules: ["care_coordination", "medications", "pillbox_4time", "health_appointments", "calm_space", "reminders"],
        trackers: ["Caregiver Handoff Log", "Medication Tracking", "Appointments", "Respite & Stress Recovery"]
    },
    pet: {
        id: "pet",
        label: "Pet",
        icon: "🐾",
        recommendedModules: ["pet_feeding", "pet_vet", "pet_meds", "pet_grooming"],
        trackers: ["Feeding Schedule", "Vet & Vaccines", "Medications", "Grooming & Walks"]
    }
};

export const TRACKABLE_MODULES = [
    { id: "baby_feeding",        label: "Baby Feeding & Milk Log",         icon: "🍼", group: "Early Childhood" },
    { id: "baby_diapers",        label: "Diaper Tracking",                 icon: "🧷", group: "Early Childhood" },
    { id: "baby_sleep",          label: "Nap & Sleep Routine",             icon: "🌙", group: "Early Childhood" },
    { id: "baby_milestones",     label: "Growth & Milestones",             icon: "📏", group: "Early Childhood" },
    { id: "baby_vaccines",       label: "Vaccination Records",             icon: "💉", group: "Early Childhood" },
    { id: "toddler_meals",       label: "Toddler Little Menu & Snacks",    icon: "🍓", group: "Early Childhood" },
    { id: "allergen_watch",      label: "First Foods & Top-9 Allergens",   icon: "🥜", group: "Early Childhood" },
    { id: "toddler_potty",       label: "Potty Training Log",              icon: "⭐", group: "Early Childhood" },
    { id: "toddler_learning",    label: "Preschool & Early Stars",         icon: "🧩", group: "Early Childhood" },
    { id: "pregnancy_tracker",   label: "Pregnancy Week & Trimester",      icon: "🤰", group: "Health & Care" },
    { id: "health_wellness",     label: "Daily Health & Hydration",        icon: "💖", group: "Health & Care" },
    { id: "health_fitness",      label: "Exercise & Activity",             icon: "🏃", group: "Health & Care" },
    { id: "medications",         label: "Medications & Supplements",       icon: "💊", group: "Health & Care" },
    { id: "health_appointments", label: "Medical Appointments",            icon: "🩺", group: "Health & Care" },
    { id: "health_records",      label: "Health Records & Notes",          icon: "📋", group: "Health & Care" },
    { id: "calm_space",          label: "Breathing & Mindfulness",         icon: "🪷", group: "Health & Care" },
    { id: "pillbox_4time",       label: "4-Time Daily Pillbox (AM–Bed)",   icon: "💊", group: "Care & Senior" },
    { id: "elder_mobility",      label: "Gentle Mobility & Balance",       icon: "🚶", group: "Care & Senior" },
    { id: "care_routines",       label: "Daily Care Routines",             icon: "🌤️", group: "Care & Senior" },
    { id: "care_coordination",   label: "Caregiver Coordination",          icon: "🫶", group: "Care & Senior" },
    { id: "school_homework",     label: "Homework & Assignments",          icon: "📚", group: "School" },
    { id: "school_exams",        label: "Exams & Countdowns",              icon: "📝", group: "School" },
    { id: "school_grades",       label: "Grades, GPA & Courses",           icon: "🎓", group: "School" },
    { id: "school_calendar",     label: "Semester Classes & Timetable",    icon: "📅", group: "School" },
    { id: "extracurriculars",    label: "Clubs, Sports & Lessons",         icon: "⚽", group: "School" },
    { id: "school_study",        label: "Study Timer & Supplies",          icon: "⏱️", group: "School" },
    { id: "work_projects",       label: "Visual Projects Board",           icon: "🗂️", group: "Work & Focus" },
    { id: "work_time",           label: "Time & Break Tracker",            icon: "⏱️", group: "Work & Focus" },
    { id: "work_schedule",       label: "Schedule, Meetings & Deadlines",  icon: "💼", group: "Work & Focus" },
    { id: "finance_budget",      label: "Budget & Finance",                icon: "🐷", group: "Money & Home" },
    { id: "allowance_budget",    label: "Allowance & Teen Spending",       icon: "🪙", group: "Money & Home" },
    { id: "chores",              label: "Chores & Responsibilities",       icon: "🫧", group: "Money & Home" },
    { id: "household_chores",    label: "Household Management",            icon: "🪴", group: "Money & Home" },
    { id: "meal_planning",       label: "Meal & Grocery Planning",         icon: "🍓", group: "Money & Home" },
    { id: "family_coordination", label: "Family Dashboard & Sync",         icon: "🧸", group: "Money & Home" },
    { id: "personal_goals",      label: "Personal Goals",                  icon: "🌟", group: "Growth" },
    { id: "habits",              label: "Daily Habits",                    icon: "🔥", group: "Growth" },
    { id: "travel_hobbies",      label: "Travel & Hobbies",                icon: "✈️", group: "Growth" },
    { id: "reminders",           label: "Important Dates & Renewals",      icon: "🔔", group: "Growth" },
    { id: "pet_feeding",         label: "Pet Feeding Schedule",            icon: "🥣", group: "Pet Care" },
    { id: "pet_vet",             label: "Vet Visits & Vaccinations",       icon: "🩺", group: "Pet Care" },
    { id: "pet_meds",            label: "Pet Medications",                 icon: "💊", group: "Pet Care" },
    { id: "pet_grooming",        label: "Pet Grooming & Walks",            icon: "🐾", group: "Pet Care" }
];

export const COMMON_ALLERGENS = [
    "Peanuts", "Tree Nuts", "Dairy", "Eggs", "Gluten / Wheat",
    "Soy", "Fish", "Shellfish", "Sesame", "Corn", "Strawberries", "Citrus"
];

export const DIETARY_RESTRICTIONS = [
    "Vegetarian", "Vegan", "Pescatarian", "Halal", "Kosher",
    "Gluten-Free", "Dairy-Free", "Low-Sodium", "Low-Sugar / Diabetic-Friendly",
    "High-Protein", "Nut-Free", "Pregnancy-Safe", "Soft / Pureed"
];

export const NUTRITION_TARGETS_BY_STAGE = {
    newborn_baby: { waterGoal: 6,  calories: 650,  iron: 4,  calcium: 6,  folate: 4,  fiber: 2,  protein: 5,  carbs: 6 },
    toddler:      { waterGoal: 5,  calories: 1100, iron: 6,  calcium: 8,  folate: 6,  fiber: 5,  protein: 6,  carbs: 8 },
    preschool:    { waterGoal: 5,  calories: 1300, iron: 6,  calcium: 8,  folate: 6,  fiber: 6,  protein: 7,  carbs: 8 },
    school_age:   { waterGoal: 6,  calories: 1650, iron: 7,  calcium: 9,  folate: 7,  fiber: 7,  protein: 8,  carbs: 9 },
    teenager:     { waterGoal: 8,  calories: 2200, iron: 9,  calcium: 11, folate: 8,  fiber: 8,  protein: 10, carbs: 11 },
    young_adult:  { waterGoal: 8,  calories: 2100, iron: 8,  calcium: 9,  folate: 8,  fiber: 8,  protein: 10, carbs: 10 },
    adult:        { waterGoal: 8,  calories: 2000, iron: 8,  calcium: 9,  folate: 8,  fiber: 8,  protein: 10, carbs: 10 },
    pregnant:     { waterGoal: 10, calories: 2300, iron: 10, calcium: 11, folate: 12, fiber: 9,  protein: 11, carbs: 10 },
    new_parent:   { waterGoal: 10, calories: 2200, iron: 9,  calcium: 10, folate: 9,  fiber: 8,  protein: 11, carbs: 10 },
    older_adult:  { waterGoal: 8,  calories: 1800, iron: 7,  calcium: 11, folate: 8,  fiber: 9,  protein: 10, carbs: 8 },
    retired:      { waterGoal: 8,  calories: 1850, iron: 7,  calcium: 10, folate: 8,  fiber: 9,  protein: 9,  carbs: 8 },
    caregiver:    { waterGoal: 8,  calories: 2000, iron: 8,  calcium: 9,  folate: 8,  fiber: 8,  protein: 10, carbs: 10 },
    default:      { waterGoal: 8,  calories: 2000, iron: 8,  calcium: 10, folate: 8,  fiber: 8,  protein: 10, carbs: 10 }
};

export const MEAL_CATALOG = [
    {
        name: "Oatmeal with banana and honey",
        category: "breakfast",
        calories: 340,
        nutrients: { iron: 1, calcium: 1, folate: 1, fiber: 3, protein: 1, carbs: 3 },
        allergens: ["Gluten / Wheat"],
        dietTags: ["Vegetarian", "Dairy-Free", "Nut-Free", "Pregnancy-Safe", "Halal", "Kosher"]
    },
    {
        name: "Chicken rice porridge with ginger",
        category: "breakfast",
        calories: 360,
        nutrients: { iron: 2, calcium: 1, folate: 1, fiber: 1, protein: 2, carbs: 2 },
        allergens: [],
        dietTags: ["Gluten-Free", "Dairy-Free", "Nut-Free", "Pregnancy-Safe", "Soft / Pureed", "Halal"]
    },
    {
        name: "Toast with peanut butter & warm soy milk",
        category: "breakfast",
        calories: 410,
        nutrients: { iron: 1, calcium: 2, folate: 2, fiber: 2, protein: 2, carbs: 2 },
        allergens: ["Peanuts", "Gluten / Wheat", "Soy"],
        dietTags: ["Vegetarian", "Vegan", "Dairy-Free", "Pregnancy-Safe"]
    },
    {
        name: "Boiled egg, whole-grain toast & orange slices",
        category: "breakfast",
        calories: 350,
        nutrients: { iron: 2, calcium: 1, folate: 3, fiber: 2, protein: 2, carbs: 2 },
        allergens: ["Eggs", "Gluten / Wheat", "Citrus"],
        dietTags: ["Vegetarian", "Dairy-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Greek yogurt parfait with berries & chia",
        category: "breakfast",
        calories: 310,
        nutrients: { iron: 1, calcium: 3, folate: 2, fiber: 3, protein: 3, carbs: 2 },
        allergens: ["Dairy", "Strawberries"],
        dietTags: ["Vegetarian", "Gluten-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Avocado toast with scrambled eggs",
        category: "breakfast",
        calories: 430,
        nutrients: { iron: 2, calcium: 1, folate: 3, fiber: 3, protein: 3, carbs: 2 },
        allergens: ["Eggs", "Gluten / Wheat"],
        dietTags: ["Vegetarian", "Dairy-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Warm soft banana & oat puree (Baby/Toddler)",
        category: "breakfast",
        calories: 180,
        nutrients: { iron: 2, calcium: 1, folate: 1, fiber: 2, protein: 1, carbs: 2 },
        allergens: [],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Nut-Free", "Soft / Pureed"]
    },
    {
        name: "Blueberry pancakes with Greek yogurt",
        category: "breakfast",
        calories: 420,
        nutrients: { iron: 1, calcium: 2, folate: 1, fiber: 2, protein: 2, carbs: 3 },
        allergens: ["Gluten / Wheat", "Dairy", "Eggs"],
        dietTags: ["Vegetarian", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Steamed rice, grilled chicken & broccoli",
        category: "lunch",
        calories: 520,
        nutrients: { iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 3, carbs: 2 },
        allergens: [],
        dietTags: ["Gluten-Free", "Dairy-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe", "Halal"]
    },
    {
        name: "Rice noodle soup with tofu & spinach",
        category: "lunch",
        calories: 440,
        nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 2, protein: 2, carbs: 2 },
        allergens: ["Soy"],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Whole-wheat pasta with tomato & ground turkey",
        category: "lunch",
        calories: 540,
        nutrients: { iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 3, carbs: 3 },
        allergens: ["Gluten / Wheat"],
        dietTags: ["Dairy-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Steamed ginger fish, rice & bok choy",
        category: "lunch",
        calories: 480,
        nutrients: { iron: 2, calcium: 2, folate: 3, fiber: 2, protein: 3, carbs: 2 },
        allergens: ["Fish"],
        dietTags: ["Pescatarian", "Gluten-Free", "Dairy-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Mediterranean quinoa bowl with chickpeas & feta",
        category: "lunch",
        calories: 490,
        nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 2, carbs: 2 },
        allergens: ["Dairy"],
        dietTags: ["Vegetarian", "Gluten-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Lentil & sweet potato comfort soup",
        category: "lunch",
        calories: 390,
        nutrients: { iron: 3, calcium: 1, folate: 3, fiber: 3, protein: 2, carbs: 2 },
        allergens: [],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Nut-Free", "Low-Sodium", "Soft / Pureed", "Pregnancy-Safe"]
    },
    {
        name: "Turkey, avocado & spinach whole-grain wrap",
        category: "lunch",
        calories: 460,
        nutrients: { iron: 2, calcium: 1, folate: 3, fiber: 3, protein: 3, carbs: 2 },
        allergens: ["Gluten / Wheat"],
        dietTags: ["Dairy-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Apple slices with almond butter",
        category: "snack",
        calories: 210,
        nutrients: { iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 1, carbs: 2 },
        allergens: ["Tree Nuts"],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Pregnancy-Safe"]
    },
    {
        name: "Yogurt cup with honey",
        category: "snack",
        calories: 160,
        nutrients: { iron: 0, calcium: 3, folate: 0, fiber: 0, protein: 2, carbs: 1 },
        allergens: ["Dairy"],
        dietTags: ["Vegetarian", "Gluten-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Mixed roasted nuts (almonds & walnuts)",
        category: "snack",
        calories: 200,
        nutrients: { iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 1 },
        allergens: ["Tree Nuts"],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Low-Sugar / Diabetic-Friendly", "Pregnancy-Safe"]
    },
    {
        name: "Banana, oat & milk smoothie",
        category: "snack",
        calories: 250,
        nutrients: { iron: 1, calcium: 2, folate: 1, fiber: 3, protein: 2, carbs: 2 },
        allergens: ["Dairy", "Gluten / Wheat"],
        dietTags: ["Vegetarian", "Nut-Free", "Pregnancy-Safe", "Soft / Pureed"]
    },
    {
        name: "Hummus with cucumber & carrot sticks",
        category: "snack",
        calories: 170,
        nutrients: { iron: 1, calcium: 1, folate: 2, fiber: 3, protein: 1, carbs: 1 },
        allergens: ["Sesame"],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Nut-Free", "Low-Sugar / Diabetic-Friendly", "Pregnancy-Safe"]
    },
    {
        name: "Whole-grain crackers & herbal tea",
        category: "snack",
        calories: 140,
        nutrients: { iron: 0, calcium: 0, folate: 1, fiber: 2, protein: 1, carbs: 2 },
        allergens: ["Gluten / Wheat"],
        dietTags: ["Vegetarian", "Vegan", "Dairy-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Cheese cubes, grapes & whole-grain crackers",
        category: "snack",
        calories: 220,
        nutrients: { iron: 0, calcium: 3, folate: 1, fiber: 1, protein: 2, carbs: 2 },
        allergens: ["Dairy", "Gluten / Wheat"],
        dietTags: ["Vegetarian", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Baked salmon, roasted sweet potato & asparagus",
        category: "dinner",
        calories: 580,
        nutrients: { iron: 2, calcium: 1, folate: 3, fiber: 3, protein: 3, carbs: 2 },
        allergens: ["Fish"],
        dietTags: ["Pescatarian", "Gluten-Free", "Dairy-Free", "Nut-Free", "High-Protein", "Low-Sodium", "Pregnancy-Safe"]
    },
    {
        name: "Chicken vegetable soup with steamed rice",
        category: "dinner",
        calories: 470,
        nutrients: { iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 3, carbs: 2 },
        allergens: [],
        dietTags: ["Gluten-Free", "Dairy-Free", "Nut-Free", "Pregnancy-Safe", "Halal"]
    },
    {
        name: "Tofu & mushroom miso soup with brown rice",
        category: "dinner",
        calories: 430,
        nutrients: { iron: 2, calcium: 2, folate: 2, fiber: 2, protein: 2, carbs: 2 },
        allergens: ["Soy"],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Mild beef & bean chili with cornbread",
        category: "dinner",
        calories: 610,
        nutrients: { iron: 3, calcium: 1, folate: 2, fiber: 3, protein: 3, carbs: 3 },
        allergens: ["Corn", "Gluten / Wheat", "Dairy", "Eggs"],
        dietTags: ["Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Clear veggie soup, rice & soft-boiled egg",
        category: "dinner",
        calories: 410,
        nutrients: { iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 2, carbs: 2 },
        allergens: ["Eggs"],
        dietTags: ["Vegetarian", "Gluten-Free", "Dairy-Free", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Creamy spinach & white bean pasta",
        category: "dinner",
        calories: 510,
        nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 2, carbs: 3 },
        allergens: ["Gluten / Wheat", "Dairy"],
        dietTags: ["Vegetarian", "Nut-Free", "Pregnancy-Safe"]
    },
    {
        name: "Garlic beef & broccoli stir-fry over jasmine rice",
        category: "dinner",
        calories: 590,
        nutrients: { iron: 3, calcium: 1, folate: 2, fiber: 2, protein: 3, carbs: 3 },
        allergens: ["Soy"],
        dietTags: ["Dairy-Free", "Nut-Free", "High-Protein", "Pregnancy-Safe"]
    },
    {
        name: "Soft chicken & black bean tacos with avocado",
        category: "dinner",
        calories: 540,
        nutrients: { iron: 2, calcium: 2, folate: 3, fiber: 3, protein: 3, carbs: 3 },
        allergens: ["Dairy"],
        dietTags: ["Nut-Free", "High-Protein", "Pregnancy-Safe"]
    }
];

export const STARTER_RECIPES = [
    {
        title: "One-Pot Chicken & Ginger Rice Porridge",
        category: "breakfast",
        prepTime: "30 mins",
        servings: 4,
        calories: 360,
        allergens: [],
        dietTags: ["Gluten-Free", "Dairy-Free", "Nut-Free", "Pregnancy-Safe"],
        ingredients: ["1 cup jasmine rice", "6 cups low-sodium chicken broth", "300g shredded chicken breast", "2 tbsp grated fresh ginger", "2 scallions, sliced", "Pinch of salt & white pepper"],
        instructions: "Rinse rice well. Simmer rice, broth, and ginger over medium-low heat for 22 minutes, stirring occasionally until creamy. Stir in shredded chicken for 5 minutes. Top with scallions."
    },
    {
        title: "Sheet-Pan Honey Garlic Salmon & Asparagus",
        category: "dinner",
        prepTime: "25 mins",
        servings: 4,
        calories: 580,
        allergens: ["Fish"],
        dietTags: ["Pescatarian", "Gluten-Free", "Dairy-Free", "High-Protein"],
        ingredients: ["4 salmon fillets", "1 bunch asparagus, trimmed", "2 sweet potatoes, cubed", "2 tbsp olive oil", "1 tbsp honey", "2 cloves garlic, minced", "1 lemon, sliced"],
        instructions: "Preheat oven to 400°F (200°C). Roast cubed sweet potatoes with half the oil for 12 minutes. Add salmon and asparagus to sheet pan, brush with honey, garlic, and remaining oil, and bake 12-14 minutes until salmon flakes easily."
    },
    {
        title: "Golden Lentil & Sweet Potato Family Soup",
        category: "lunch",
        prepTime: "35 mins",
        servings: 6,
        calories: 390,
        allergens: [],
        dietTags: ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free", "Nut-Free"],
        ingredients: ["1.5 cups red lentils, rinsed", "2 medium sweet potatoes, diced", "1 onion, diced", "2 carrots, chopped", "5 cups vegetable broth", "1 tsp turmeric", "1 tbsp olive oil"],
        instructions: "Sauté onion and carrots in olive oil for 5 minutes. Add turmeric, sweet potatoes, lentils, and broth. Bring to a boil, then simmer covered for 22 minutes until tender. Blend partially for a silky texture."
    }
];

export const FOOD_NUTRITION_INDEX = [
    { kw: "peanut butter",   cal: 190, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 2, carbs: 1 },
    { kw: "almond butter",   cal: 190, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 1 },
    { kw: "sweet potato",    cal: 160, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 0, carbs: 2 },
    { kw: "greek yogurt",    cal: 150, iron: 0, calcium: 3, folate: 0, fiber: 0, protein: 3, carbs: 1 },
    { kw: "cottage cheese",  cal: 160, iron: 0, calcium: 2, folate: 0, fiber: 0, protein: 3, carbs: 1 },
    { kw: "soy milk",        cal: 110, iron: 1, calcium: 3, folate: 1, fiber: 1, protein: 2, carbs: 1 },
    { kw: "almond milk",     cal: 60,  iron: 0, calcium: 3, folate: 0, fiber: 0, protein: 0, carbs: 0 },
    { kw: "oat milk",        cal: 110, iron: 0, calcium: 3, folate: 0, fiber: 1, protein: 1, carbs: 2 },
    { kw: "brown rice",      cal: 215, iron: 1, calcium: 0, folate: 1, fiber: 2, protein: 1, carbs: 3 },
    { kw: "fried rice",      cal: 340, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "bok choy",        cal: 30,  iron: 1, calcium: 2, folate: 2, fiber: 1, protein: 0, carbs: 0 },
    { kw: "black bean",      cal: 160, iron: 2, calcium: 1, folate: 2, fiber: 3, protein: 2, carbs: 2 },
    { kw: "white bean",      cal: 160, iron: 2, calcium: 1, folate: 2, fiber: 3, protein: 2, carbs: 2 },
    { kw: "kidney bean",     cal: 160, iron: 2, calcium: 1, folate: 2, fiber: 3, protein: 2, carbs: 2 },
    { kw: "green bean",      cal: 45,  iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 0, carbs: 1 },
    { kw: "bell pepper",     cal: 35,  iron: 0, calcium: 0, folate: 1, fiber: 1, protein: 0, carbs: 1 },
    { kw: "chia seed",       cal: 120, iron: 1, calcium: 2, folate: 0, fiber: 3, protein: 1, carbs: 1 },
    { kw: "ice cream",       cal: 260, iron: 0, calcium: 2, folate: 0, fiber: 0, protein: 1, carbs: 3 },
    { kw: "french toast",    cal: 340, iron: 1, calcium: 2, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "miso soup",       cal: 90,  iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 1 },
    { kw: "stir fry",        cal: 280, iron: 1, calcium: 1, folate: 2, fiber: 2, protein: 2, carbs: 2 },
    { kw: "stir-fry",        cal: 280, iron: 1, calcium: 1, folate: 2, fiber: 2, protein: 2, carbs: 2 },
    { kw: "mac and cheese",  cal: 460, iron: 1, calcium: 3, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "grilled cheese",  cal: 380, iron: 1, calcium: 3, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "chicken nugget",  cal: 320, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 2, carbs: 2 },
    { kw: "salmon",          cal: 280, iron: 1, calcium: 1, folate: 1, fiber: 0, protein: 3, carbs: 0 },
    { kw: "tuna",            cal: 210, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "shrimp",          cal: 170, iron: 1, calcium: 1, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "prawn",           cal: 170, iron: 1, calcium: 1, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "fish",            cal: 220, iron: 1, calcium: 1, folate: 1, fiber: 0, protein: 3, carbs: 0 },
    { kw: "sushi",           cal: 380, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "chicken",         cal: 240, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "turkey",          cal: 220, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "beef",            cal: 290, iron: 3, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "steak",           cal: 320, iron: 3, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "pork",            cal: 270, iron: 2, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "bacon",           cal: 180, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 2, carbs: 0 },
    { kw: "ham",             cal: 180, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 2, carbs: 0 },
    { kw: "sausage",         cal: 250, iron: 1, calcium: 0, folate: 0, fiber: 0, protein: 2, carbs: 0 },
    { kw: "lamb",            cal: 290, iron: 3, calcium: 0, folate: 0, fiber: 0, protein: 3, carbs: 0 },
    { kw: "egg",             cal: 145, iron: 1, calcium: 1, folate: 1, fiber: 0, protein: 2, carbs: 0 },
    { kw: "omelet",          cal: 260, iron: 2, calcium: 1, folate: 1, fiber: 0, protein: 3, carbs: 0 },
    { kw: "tofu",            cal: 160, iron: 2, calcium: 2, folate: 1, fiber: 1, protein: 2, carbs: 0 },
    { kw: "edamame",         cal: 150, iron: 2, calcium: 1, folate: 3, fiber: 2, protein: 2, carbs: 1 },
    { kw: "lentil",          cal: 180, iron: 3, calcium: 1, folate: 3, fiber: 3, protein: 2, carbs: 2 },
    { kw: "chickpea",        cal: 180, iron: 2, calcium: 1, folate: 3, fiber: 3, protein: 2, carbs: 2 },
    { kw: "hummus",          cal: 140, iron: 1, calcium: 1, folate: 2, fiber: 2, protein: 1, carbs: 1 },
    { kw: "bean",            cal: 160, iron: 2, calcium: 1, folate: 2, fiber: 3, protein: 2, carbs: 2 },
    { kw: "milk",            cal: 120, iron: 0, calcium: 3, folate: 0, fiber: 0, protein: 1, carbs: 1 },
    { kw: "yogurt",          cal: 140, iron: 0, calcium: 3, folate: 0, fiber: 0, protein: 2, carbs: 1 },
    { kw: "cheese",          cal: 140, iron: 0, calcium: 3, folate: 0, fiber: 0, protein: 2, carbs: 0 },
    { kw: "feta",            cal: 110, iron: 0, calcium: 2, folate: 0, fiber: 0, protein: 1, carbs: 0 },
    { kw: "parmesan",        cal: 90,  iron: 0, calcium: 2, folate: 0, fiber: 0, protein: 1, carbs: 0 },
    { kw: "latte",           cal: 140, iron: 0, calcium: 2, folate: 0, fiber: 0, protein: 1, carbs: 1 },
    { kw: "oatmeal",         cal: 210, iron: 1, calcium: 1, folate: 1, fiber: 3, protein: 1, carbs: 3 },
    { kw: "oat",             cal: 170, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 1, carbs: 2 },
    { kw: "quinoa",          cal: 220, iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 2, carbs: 2 },
    { kw: "rice",            cal: 210, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "porridge",        cal: 220, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "congee",          cal: 220, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "pasta",           cal: 260, iron: 1, calcium: 0, folate: 2, fiber: 1, protein: 1, carbs: 3 },
    { kw: "spaghetti",       cal: 310, iron: 1, calcium: 0, folate: 2, fiber: 1, protein: 2, carbs: 3 },
    { kw: "noodle",          cal: 270, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "ramen",           cal: 420, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "pho",             cal: 420, iron: 2, calcium: 1, folate: 1, fiber: 1, protein: 3, carbs: 3 },
    { kw: "udon",            cal: 360, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "bread",           cal: 160, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 2 },
    { kw: "toast",           cal: 150, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 2 },
    { kw: "bagel",           cal: 260, iron: 1, calcium: 0, folate: 2, fiber: 1, protein: 1, carbs: 3 },
    { kw: "croissant",       cal: 280, iron: 1, calcium: 0, folate: 1, fiber: 0, protein: 1, carbs: 2 },
    { kw: "pancake",         cal: 290, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "waffle",          cal: 290, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "cereal",          cal: 200, iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 1, carbs: 3 },
    { kw: "granola",         cal: 220, iron: 1, calcium: 0, folate: 1, fiber: 2, protein: 1, carbs: 2 },
    { kw: "tortilla",        cal: 150, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 2 },
    { kw: "taco",            cal: 340, iron: 2, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 2 },
    { kw: "burrito",         cal: 520, iron: 2, calcium: 2, folate: 2, fiber: 3, protein: 3, carbs: 3 },
    { kw: "sandwich",        cal: 360, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 3 },
    { kw: "wrap",            cal: 320, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 2 },
    { kw: "burger",          cal: 520, iron: 2, calcium: 1, folate: 1, fiber: 1, protein: 3, carbs: 3 },
    { kw: "pizza",           cal: 480, iron: 1, calcium: 2, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "dumpling",        cal: 320, iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 2, carbs: 3 },
    { kw: "curry",           cal: 380, iron: 2, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 2 },
    { kw: "chili",           cal: 360, iron: 3, calcium: 1, folate: 2, fiber: 3, protein: 3, carbs: 2 },
    { kw: "soup",            cal: 190, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 1 },
    { kw: "potato",          cal: 160, iron: 1, calcium: 0, folate: 1, fiber: 2, protein: 0, carbs: 2 },
    { kw: "cracker",         cal: 130, iron: 0, calcium: 0, folate: 1, fiber: 1, protein: 0, carbs: 2 },
    { kw: "muffin",          cal: 260, iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 3 },
    { kw: "spinach",         cal: 30,  iron: 3, calcium: 2, folate: 3, fiber: 2, protein: 1, carbs: 0 },
    { kw: "kale",            cal: 35,  iron: 2, calcium: 2, folate: 2, fiber: 2, protein: 1, carbs: 0 },
    { kw: "broccoli",        cal: 50,  iron: 1, calcium: 1, folate: 3, fiber: 2, protein: 1, carbs: 1 },
    { kw: "asparagus",       cal: 40,  iron: 1, calcium: 0, folate: 3, fiber: 2, protein: 1, carbs: 0 },
    { kw: "avocado",         cal: 180, iron: 1, calcium: 0, folate: 3, fiber: 3, protein: 1, carbs: 1 },
    { kw: "salad",           cal: 120, iron: 1, calcium: 1, folate: 2, fiber: 2, protein: 0, carbs: 1 },
    { kw: "lettuce",         cal: 20,  iron: 0, calcium: 0, folate: 2, fiber: 1, protein: 0, carbs: 0 },
    { kw: "carrot",          cal: 45,  iron: 0, calcium: 1, folate: 1, fiber: 2, protein: 0, carbs: 1 },
    { kw: "tomato",          cal: 35,  iron: 0, calcium: 0, folate: 1, fiber: 1, protein: 0, carbs: 1 },
    { kw: "cucumber",        cal: 25,  iron: 0, calcium: 0, folate: 1, fiber: 1, protein: 0, carbs: 0 },
    { kw: "mushroom",        cal: 35,  iron: 1, calcium: 0, folate: 1, fiber: 1, protein: 1, carbs: 0 },
    { kw: "corn",            cal: 110, iron: 0, calcium: 0, folate: 1, fiber: 2, protein: 1, carbs: 2 },
    { kw: "pea",             cal: 80,  iron: 1, calcium: 0, folate: 2, fiber: 2, protein: 1, carbs: 1 },
    { kw: "veggie",          cal: 70,  iron: 1, calcium: 1, folate: 2, fiber: 2, protein: 0, carbs: 1 },
    { kw: "vegetable",       cal: 70,  iron: 1, calcium: 1, folate: 2, fiber: 2, protein: 0, carbs: 1 },
    { kw: "banana",          cal: 105, iron: 0, calcium: 0, folate: 1, fiber: 2, protein: 0, carbs: 2 },
    { kw: "apple",           cal: 95,  iron: 0, calcium: 0, folate: 0, fiber: 2, protein: 0, carbs: 2 },
    { kw: "orange",          cal: 70,  iron: 0, calcium: 1, folate: 2, fiber: 2, protein: 0, carbs: 1 },
    { kw: "strawberr",       cal: 55,  iron: 0, calcium: 0, folate: 2, fiber: 2, protein: 0, carbs: 1 },
    { kw: "blueberr",        cal: 65,  iron: 0, calcium: 0, folate: 1, fiber: 2, protein: 0, carbs: 1 },
    { kw: "berr",            cal: 65,  iron: 0, calcium: 0, folate: 1, fiber: 2, protein: 0, carbs: 1 },
    { kw: "grape",           cal: 75,  iron: 0, calcium: 0, folate: 0, fiber: 1, protein: 0, carbs: 2 },
    { kw: "mango",           cal: 100, iron: 0, calcium: 0, folate: 2, fiber: 2, protein: 0, carbs: 2 },
    { kw: "peach",           cal: 65,  iron: 0, calcium: 0, folate: 0, fiber: 1, protein: 0, carbs: 1 },
    { kw: "pear",            cal: 100, iron: 0, calcium: 0, folate: 0, fiber: 3, protein: 0, carbs: 2 },
    { kw: "fruit",           cal: 90,  iron: 0, calcium: 0, folate: 1, fiber: 2, protein: 0, carbs: 2 },
    { kw: "almond",          cal: 170, iron: 1, calcium: 2, folate: 1, fiber: 2, protein: 2, carbs: 1 },
    { kw: "walnut",          cal: 185, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 1, carbs: 1 },
    { kw: "nut",             cal: 175, iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 1 },
    { kw: "chia",            cal: 100, iron: 1, calcium: 2, folate: 0, fiber: 3, protein: 1, carbs: 1 },
    { kw: "smoothie",        cal: 240, iron: 1, calcium: 2, folate: 2, fiber: 2, protein: 2, carbs: 2 },
    { kw: "honey",           cal: 60,  iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 1 },
    { kw: "chocolate",       cal: 180, iron: 1, calcium: 1, folate: 0, fiber: 1, protein: 1, carbs: 2 },
    { kw: "cookie",          cal: 190, iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 2 },
    { kw: "cake",            cal: 280, iron: 0, calcium: 1, folate: 0, fiber: 0, protein: 1, carbs: 3 },
    { kw: "chip",            cal: 180, iron: 0, calcium: 0, folate: 0, fiber: 1, protein: 0, carbs: 2 },
    { kw: "popcorn",         cal: 120, iron: 0, calcium: 0, folate: 0, fiber: 2, protein: 1, carbs: 2 }
];

const SLOT_BASELINE_ESTIMATES = {
    breakfast: { calories: 340, nutrients: { iron: 1, calcium: 1, folate: 1, fiber: 2, protein: 2, carbs: 2 } },
    lunch:     { calories: 470, nutrients: { iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 2, carbs: 2 } },
    dinner:    { calories: 520, nutrients: { iron: 2, calcium: 1, folate: 2, fiber: 2, protein: 3, carbs: 2 } },
    snack:     { calories: 180, nutrients: { iron: 1, calcium: 1, folate: 1, fiber: 1, protein: 1, carbs: 1 } }
};

export function normalizeMealSlotKey(slot = "") {
    const s = String(slot || "").toLowerCase();
    if (s.includes("break")) return "breakfast";
    if (s.includes("lunch")) return "lunch";
    if (s.includes("dinner")) return "dinner";
    if (s.includes("snack")) return "snack";
    return "lunch";
}

export function estimateMealNutrition(text = "", slotHint = "lunch") {
    const clean = String(text || "").trim();
    const slotKey = normalizeMealSlotKey(slotHint);
    const baseline = SLOT_BASELINE_ESTIMATES[slotKey] || SLOT_BASELINE_ESTIMATES.lunch;

    if (!clean) {
        return {
            calories: 0,
            nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 },
            matchedKeywords: [],
            source: "empty"
        };
    }

    const lower = clean.toLowerCase();
    const catalogHit = MEAL_CATALOG.find((m) => m.name.toLowerCase() === lower);
    if (catalogHit) {
        return {
            calories: Number(catalogHit.calories) || baseline.calories,
            nutrients: { ...catalogHit.nutrients },
            matchedKeywords: [catalogHit.name],
            source: "catalog"
        };
    }

    let masked = lower;
    let totalCal = 0;
    const sums = { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 };
    const matchedKeywords = [];

    for (const entry of FOOD_NUTRITION_INDEX) {
        if (masked.includes(entry.kw)) {
            matchedKeywords.push(entry.kw);
            totalCal += entry.cal;
            sums.iron += entry.iron;
            sums.calcium += entry.calcium;
            sums.folate += entry.folate;
            sums.fiber += entry.fiber;
            sums.protein += entry.protein;
            sums.carbs += entry.carbs;
            masked = masked.split(entry.kw).join(" ");
        }
    }

    if (matchedKeywords.length === 0) {
        return {
            calories: baseline.calories,
            nutrients: { ...baseline.nutrients },
            matchedKeywords: [],
            source: "slot-default"
        };
    }

    const minCal = slotKey === "snack" ? 90 : 180;
    const maxCal = slotKey === "snack" ? 420 : 880;
    const finalCalories = Math.round(Math.min(maxCal, Math.max(minCal, totalCal)) / 10) * 10;

    return {
        calories: finalCalories,
        nutrients: {
            iron:    Math.min(4, sums.iron),
            calcium: Math.min(4, sums.calcium),
            folate:  Math.min(4, sums.folate),
            fiber:   Math.min(4, sums.fiber),
            protein: Math.min(4, sums.protein),
            carbs:   Math.min(4, sums.carbs)
        },
        matchedKeywords,
        source: "estimated"
    };
}

export function resolveMealNutrition(mealName, { customNutrients = {}, recipes = [], slot = "lunch", extraCatalog = [] } = {}) {
    const clean = String(mealName || "").trim();
    if (!clean) {
        return {
            calories: 0,
            nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 },
            source: "empty"
        };
    }

    const savedCustom = customNutrients?.[clean];
    if (savedCustom && typeof savedCustom === "object") {
        const nObj = savedCustom.nutrients || savedCustom;
        const estFallback = estimateMealNutrition(clean, slot);
        return {
            calories: Number(savedCustom.calories) > 0 ? Number(savedCustom.calories) : estFallback.calories,
            nutrients: {
                iron:    Number(nObj.iron) || 0,
                calcium: Number(nObj.calcium) || 0,
                folate:  Number(nObj.folate) || 0,
                fiber:   Number(nObj.fiber) || 0,
                protein: Number(nObj.protein) || 0,
                carbs:   Number(nObj.carbs) || 0
            },
            source: "custom"
        };
    }

    const lower = clean.toLowerCase();
    const extraHit = (extraCatalog || []).find((m) => String(m.name || "").toLowerCase() === lower);
    if (extraHit) {
        return {
            calories: Number(extraHit.calories) || 0,
            nutrients: { ...extraHit.nutrients },
            source: "little-catalog"
        };
    }

    const catalogHit = MEAL_CATALOG.find((m) => m.name.toLowerCase() === lower);
    if (catalogHit) {
        return {
            calories: Number(catalogHit.calories) || 0,
            nutrients: { ...catalogHit.nutrients },
            source: "catalog"
        };
    }

    const recipeHit = (recipes || []).find((r) => String(r.title || "").trim().toLowerCase() === lower);
    if (recipeHit) {
        const est = estimateMealNutrition(`${recipeHit.title} ${recipeHit.ingredients || ""}`, recipeHit.mealType || slot);
        return {
            calories: Number(recipeHit.calories) > 0 ? Number(recipeHit.calories) : est.calories,
            nutrients: recipeHit.nutrients ? { ...est.nutrients, ...recipeHit.nutrients } : est.nutrients,
            source: "recipe"
        };
    }

    return estimateMealNutrition(clean, slot);
}

export function getNutrientHighlightTags(nutrients = {}) {
    const tags = [];
    if ((Number(nutrients.protein) || 0) >= 3) tags.push({ label: "High Protein", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" });
    if ((Number(nutrients.iron) || 0) >= 2)    tags.push({ label: "Iron+",        cls: "bg-rose-500/15 text-rose-600 dark:text-rose-300" });
    if ((Number(nutrients.calcium) || 0) >= 2) tags.push({ label: "Calcium+",     cls: "bg-sky-500/15 text-sky-600 dark:text-sky-300" });
    if ((Number(nutrients.folate) || 0) >= 2)  tags.push({ label: "Folate+",      cls: "bg-violet-500/15 text-violet-600 dark:text-violet-300" });
    if ((Number(nutrients.fiber) || 0) >= 3)   tags.push({ label: "High Fiber",   cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" });
    return tags.slice(0, 3);
}

export const BREATHING_EXERCISES = {
    "4-7-8": {
        name: "4-7-8 Relaxation",
        color: "#60a5fa",
        visual: "orb",
        steps: [
            { instruction: "Inhale quietly through your nose (4s)", duration: 4000, type: "inhale" },
            { instruction: "Hold your breath gently (7s)", duration: 7000, type: "hold" },
            { instruction: "Exhale slowly through your mouth (8s)", duration: 8000, type: "exhale" }
        ],
        tips: "Calms the nervous system and helps ease stress or prepare for sleep."
    },
    "box": {
        name: "Box Breathing (4-4-4-4)",
        color: "#34d399",
        visual: "orb",
        steps: [
            { instruction: "Inhale steadily (4s)", duration: 4000, type: "inhale" },
            { instruction: "Hold calmly at the top (4s)", duration: 4000, type: "hold" },
            { instruction: "Exhale smoothly (4s)", duration: 4000, type: "exhale" },
            { instruction: "Pause empty and relaxed (4s)", duration: 4000, type: "hold" }
        ],
        tips: "Great for students before exams, busy parents, or mid-workday focus."
    },
    "wave": {
        name: "Ocean Wave (5-5)",
        color: "#22d3ee",
        visual: "wave",
        steps: [
            { instruction: "Inhale as the ocean wave rises (5s)", duration: 5000, type: "inhale" },
            { instruction: "Exhale as the wave softly recedes (5s)", duration: 5000, type: "exhale" }
        ],
        tips: "Continuous rhythmic breathing with no hold—ideal for kids and beginners."
    },
    "heartbeat": {
        name: "Heartbeat Sync (4-6)",
        color: "#f472b6",
        visual: "heartbeat",
        steps: [
            { instruction: "Breathe in warmth and steadiness (4s)", duration: 4000, type: "inhale" },
            { instruction: "Breathe out tension and soften shoulders (6s)", duration: 6000, type: "exhale" }
        ],
        tips: "A longer exhale naturally signals the heart rate to slow down."
    },
    "energizer": {
        name: "Morning Energizer (3-3)",
        color: "#facc15",
        visual: "orb",
        steps: [
            { instruction: "Bright inhale, lift your chest (3s)", duration: 3000, type: "inhale" },
            { instruction: "Crisp, refreshed exhale (3s)", duration: 3000, type: "exhale" }
        ],
        tips: "Quick uplifting breath to wake up your focus in the morning."
    },
    "sleep": {
        name: "Sleep Wind-Down (5-2-7)",
        color: "#818cf8",
        visual: "orb",
        steps: [
            { instruction: "Slow deep inhale (5s)", duration: 5000, type: "inhale" },
            { instruction: "Soft pause (2s)", duration: 2000, type: "hold" },
            { instruction: "Long, heavy exhale into the pillow (7s)", duration: 7000, type: "exhale" }
        ],
        tips: "Gentle bedtime sequence to release the day."
    }
};

export const MINDFULNESS_SESSIONS = {
    "grounding": {
        name: "5-Minute Grounding",
        emoji: "🌿",
        color: "#10b981",
        instructions: [
            "Sit comfortably with your feet resting on the floor and soften your shoulders.",
            "Take a slow breath in through your nose, and let it out with a gentle sigh.",
            "Notice five things you can see around you, letting your eyes rest softly.",
            "Notice the weight of your body supported by your chair or cushion.",
            "Breathe in steadiness. Breathe out hurry and tension.",
            "Remind yourself: in this exact moment, you have enough time to breathe."
        ]
    },
    "family-gratitude": {
        name: "Daily Gratitude",
        emoji: "🌻",
        color: "#f59e0b",
        instructions: [
            "Close your eyes or soften your gaze, and rest your hands comfortably.",
            "Bring to mind one small moment from today that made you smile.",
            "Think of one person in your life you appreciate and silently send them warmth.",
            "Take a deep breath in, welcoming gratitude into your chest.",
            "Exhale slowly, carrying this calm appreciation into the rest of your day."
        ]
    },
    "study-focus": {
        name: "Study & Work Reset",
        emoji: "🌟",
        color: "#3b82f6",
        instructions: [
            "Step back from the screen for a moment and unclench your jaw.",
            "Drop your shoulders away from your ears and straighten your spine.",
            "Inhale clarity for four counts. Exhale scattered thoughts for six counts.",
            "Picture finishing just one small task next—not everything at once.",
            "Open your eyes feeling clear, calm, and ready."
        ]
    },
    "peaceful-night": {
        name: "Peaceful Night Rest",
        emoji: "🌙",
        color: "#6366f1",
        instructions: [
            "Lie down comfortably and let the mattress fully support your weight.",
            "Relax the muscles around your forehead, eyes, and jaw.",
            "Feel your arms and legs grow pleasantly heavy and warm.",
            "With each slow exhale, set down any unfinished plans for tomorrow.",
            "Rest peacefully—tonight is for recovery."
        ]
    },
    "prenatal-bond": {
        name: "Prenatal Baby Bond (Optional)",
        emoji: "💕",
        color: "#ec4899",
        instructions: [
            "Find a cozy seat or lie on your side and rest your hands gently on your belly.",
            "Breathe in warmth and welcome, feeling the gentle rise beneath your hands.",
            "Imagine wrapping yourself and your little one in a soft, glowing blanket of peace.",
            "Silently whisper: You are safe, you are loved, we are taking this one day at a time.",
            "Stay in this quiet connection for a few more gentle breaths."
        ]
    }
};

export const STRETCH_ROUTINES = {
    "morning-flow": {
        name: "Morning Wake-Up Flow",
        poses: [
            { name: "Stand Tall & Ground", emoji: "🧍", duration: 20000, instruction: "Stand with feet hip-width apart. Roll shoulders back and take two deep breaths." },
            { name: "Overhead Sky Reach", emoji: "🙌", duration: 20000, instruction: "Inhale and sweep arms overhead, lengthening your spine gently." },
            { name: "Gentle Side Stretch", emoji: "🌙", duration: 25000, instruction: "Lean gently to the right for 10 seconds, then to the left, breathing into your ribs." },
            { name: "Shoulder Rolls", emoji: "🙆", duration: 25000, instruction: "Roll shoulders up, back, and down slowly five times to release tension." }
        ]
    },
    "desk-relief": {
        name: "Desk & Neck Relief",
        poses: [
            { name: "Seated Tall Posture", emoji: "🪑", duration: 15000, instruction: "Sit upright with both feet flat on the floor and relax your hands." },
            { name: "Neck Side Tilts", emoji: "↪️", duration: 30000, instruction: "Tilt your right ear gently toward your right shoulder. Hold, then switch sides." },
            { name: "Chest Opener", emoji: "💖", duration: 25000, instruction: "Clasp hands behind your back or hold the chair sides, lifting your chest softly." },
            { name: "Wrist & Finger Stretch", emoji: "🖐️", duration: 20000, instruction: "Extend one arm forward and gently flex fingers back, then switch hands." }
        ]
    },
    "back-hip": {
        name: "Back & Hip Mobility",
        poses: [
            { name: "Tabletop Alignment", emoji: "🐾", duration: 15000, instruction: "Come onto hands and knees with wrists under shoulders and knees under hips." },
            { name: "Cat-Cow Flow", emoji: "🔄", duration: 40000, instruction: "Inhale to gently arch your back (Cow), exhale to round your spine (Cat)." },
            { name: "Child's Pose", emoji: "🙇", duration: 35000, instruction: "Take knees wide, sink hips back toward heels, and breathe deeply into your lower back." }
        ]
    },
    "sleep-wind": {
        name: "Evening Wind-Down",
        poses: [
            { name: "Seated Butterfly", emoji: "🦋", duration: 35000, instruction: "Bring soles of your feet together and let knees relax outward while breathing slowly." },
            { name: "Ankle & Foot Circles", emoji: "🦶", duration: 25000, instruction: "Slowly circle both ankles five times in each direction to boost circulation." },
            { name: "Relaxed Rest", emoji: "😴", duration: 35000, instruction: "Lie comfortably with pillows as needed and take five slow, unhurried breaths." }
        ]
    }
};

export const MOVEMENT_ACTIVITIES = {
    walking:        { label: "Walking",                   icon: "🚶", calPerMin: 4.0 },
    running:        { label: "Jog / Run",                 icon: "🏃", calPerMin: 9.0 },
    cycling:        { label: "Cycling",                   icon: "🚴", calPerMin: 7.0 },
    yoga:           { label: "Yoga / Mobility",           icon: "🪷", calPerMin: 3.0 },
    stretching:     { label: "Stretching",                icon: "🤸", calPerMin: 2.5 },
    strength:       { label: "Strength Training",         icon: "💪", calPerMin: 5.5 },
    swimming:       { label: "Swimming",                  icon: "🏊", calPerMin: 7.5 },
    play_sports:    { label: "Family Play / Sports",      icon: "⚽", calPerMin: 6.0 },
    light_exercise: { label: "Light / Prenatal Exercise", icon: "✨", calPerMin: 3.5 }
};

export const INTENSITY_MULTIPLIERS = { 1: 0.75, 2: 0.9, 3: 1.0, 4: 1.25, 5: 1.5 };

export const CALM_AFFIRMATIONS = [
    "Small steady steps build calm, joyful days.",
    "Resting is productive—your body and mind deserve recovery.",
    "One breath at a time is more than enough.",
    "You listened to yourself today, and that matters.",
    "Progress over perfection—celebrate what you completed."
];

export const PREGNANCY_BABY_SIZES = {
    4:  { fruit: "poppy seed", emoji: "🌱" },       5:  { fruit: "peppercorn", emoji: "🌶️" },
    6:  { fruit: "sweet pea", emoji: "🟢" },        7:  { fruit: "blueberry", emoji: "🫐" },
    8:  { fruit: "raspberry", emoji: "🍓" },        9:  { fruit: "cherry", emoji: "🍒" },
    10: { fruit: "strawberry", emoji: "🍓" },       11: { fruit: "lime", emoji: "🍈" },
    12: { fruit: "plum", emoji: "🍑" },             13: { fruit: "peach", emoji: "🍑" },
    14: { fruit: "lemon", emoji: "🍋" },            15: { fruit: "apple", emoji: "🍎" },
    16: { fruit: "avocado", emoji: "🥑" },          17: { fruit: "pear", emoji: "🍐" },
    18: { fruit: "bell pepper", emoji: "🫑" },      19: { fruit: "mango", emoji: "🥭" },
    20: { fruit: "banana", emoji: "🍌" },           21: { fruit: "carrot", emoji: "🥕" },
    22: { fruit: "spaghetti squash", emoji: "🎃" }, 23: { fruit: "large mango", emoji: "🥭" },
    24: { fruit: "ear of corn", emoji: "🌽" },      25: { fruit: "turnip", emoji: "🥗" },
    26: { fruit: "head of lettuce", emoji: "🥬" },  27: { fruit: "cauliflower", emoji: "🥦" },
    28: { fruit: "eggplant", emoji: "🍆" },         29: { fruit: "butternut squash", emoji: "🎃" },
    30: { fruit: "cabbage", emoji: "🥬" },          31: { fruit: "coconut", emoji: "🥥" },
    32: { fruit: "jicama", emoji: "🥔" },           33: { fruit: "pineapple", emoji: "🍍" },
    34: { fruit: "cantaloupe", emoji: "🍈" },       35: { fruit: "honeydew melon", emoji: "🍈" },
    36: { fruit: "romaine lettuce", emoji: "🥬" },  37: { fruit: "swiss chard", emoji: "🥬" },
    38: { fruit: "pumpkin", emoji: "🎃" },          39: { fruit: "watermelon", emoji: "🍉" },
    40: { fruit: "small pumpkin", emoji: "🎃" }
};

export const PREGNANCY_WEEKLY_TIPS = {
    1: "Early beginnings—rest well, stay hydrated, and focus on balanced meals.",
    4: "Consider starting prenatal vitamins with folate as recommended by your provider.",
    6: "Feeling tired or queasy is common; keep light snacks and ginger tea nearby.",
    10: "Light walks and gentle stretching can boost energy and circulation.",
    12: "Approaching the end of the first trimester—celebrate every milestone.",
    16: "You may soon notice gentle flutters; comfortable side-sleeping pillows help.",
    20: "Halfway mark! Anatomy scan checkup time—keep logging appointments and questions.",
    24: "Focus on calcium, iron, and steady hydration for healthy growth.",
    28: "Third trimester begins! Track prenatal appointments and glucose screening reminders.",
    32: "Move gently, rest your feet when swollen, and review your birth preferences.",
    35: "Great time to start packing hospital bag essentials and testing the car seat.",
    37: "Almost full term—keep emergency contacts and provider numbers handy.",
    40: "Final countdown—rest, breathe deeply, and check your hospital bag checklist."
};

export const BABY_MILESTONES_TEMPLATE = [
    { age: "0-3 mo",  title: "First social smile" },
    { age: "0-3 mo",  title: "Lifts head during tummy time" },
    { age: "4-6 mo",  title: "Rolls over both ways" },
    { age: "6 mo",    title: "Sits with minimal support & starts solids" },
    { age: "7-9 mo",  title: "Crawls & responds to own name" },
    { age: "9-12 mo", title: "Pulls to stand & waves bye-bye" },
    { age: "12-15 mo",title: "First independent steps & first words" },
    { age: "18-24 mo",title: "Two-word phrases & kicks a ball" },
    { age: "2-3 yr",  title: "Potty training readiness & dresses with help" }
];

export const DASHBOARD_WIDGETS = [
    { id: "budget",         title: "Money Wallet Deck",                  icon: "💳", defaultSize: "standard", styleTag: "Wallet Deck",   desc: "3 frosted glass passes: Safe-to-Spend, Bills & Savings Jars." },
    { id: "vacations",      title: "NestVaca Trips",                     icon: "✈️", defaultSize: "standard", styleTag: "Live Trips",    desc: "Active & upcoming NestVaca trips, countdowns, packing progress & quick tab jumps." },
    { id: "baby_studio",    title: "Baby & Little Live Care",            icon: "🍼", defaultSize: "standard", styleTag: "3D Carousel",   desc: "Interactive 3D slides for Milk, SweetSpot Naps, Diapers & Stash." },
    { id: "schedule",       title: "Today's Schedule & Timeline",        icon: "🌤️", defaultSize: "standard", styleTag: "Timeline",      desc: "Today's timed activities, appointments & wrap-up shortcuts." },
    { id: "tasks",          title: "Priority & Overdue Tasks",           icon: "🌸", defaultSize: "standard", styleTag: "Checklist",     desc: "Overdue alerts and upcoming high-priority tasks to check off." },
    { id: "health_pulse",   title: "Health & Meds Pulse",                icon: "💖", defaultSize: "standard", styleTag: "Split Cockpit", desc: "Body Readiness dial, sleep, active mins & 1-tap Meds/Pillbox." },
    { id: "kitchen_pulse",  title: "Kitchen Pulse (Pantry & Groceries)", icon: "🥑", defaultSize: "standard", styleTag: "Live Glide",    desc: "Silky live-gliding Food Inventory icons & next-up Grocery items." },
    { id: "meals",          title: "Today's Meals & Nutrition",          icon: "🍓", defaultSize: "standard", styleTag: "Meal Grid",     desc: "Breakfast, Lunch, Snack & Dinner with 1-tap Mark as Eaten." },
    { id: "time_projects",  title: "Work Time & Projects",               icon: "⏱️", defaultSize: "standard", styleTag: "Live 3-Slide",  desc: "Live rotating weekly hours, active project pipeline & schedule pulse." },
    { id: "school_pulse",   title: "School Spotlight",                   icon: "🎒", defaultSize: "standard", styleTag: "3D Live Deck",  desc: "Auto-rotating 3D academic prism, GPA/stars, semester classes & homework." },
    { id: "family",         title: "Family Activity Hub",                icon: "🧸", defaultSize: "standard", styleTag: "Family Hub",    desc: "Live Chibi family roster, household momentum bar & 1-tap shared chores." },
    { id: "home_vehicle",   title: "Home & Vehicle Watch",               icon: "🚗", defaultSize: "standard", styleTag: "Status Board",  desc: "1-tap Household Chores beside Vehicle & Home maintenance." },
    { id: "pet_studio",     title: "Pet Care Pass",                      icon: "🐾", defaultSize: "compact",  styleTag: "Paw Pass",      desc: "Chibi pet avatar with daily care tasks & vet reminders." },
    { id: "memories_notes", title: "Memories & Pinned Note",             icon: "📸", defaultSize: "compact",  styleTag: "Live Polaroid", desc: "Live rotating 2 Life Memories + 2 Pinned Notes scrapbook." },
    { id: "goals",          title: "Daily Goals & Habit Rings",          icon: "🌟", defaultSize: "compact",  styleTag: "Ring Tracker",  desc: "Habit completion ring with quick toggles & goal bars." },
    { id: "reminders",      title: "Reminders & Expirations",            icon: "🔔", defaultSize: "compact",  styleTag: "Alert Feed",    desc: "Upcoming renewals, deadlines & smart rule alerts." },
    { id: "events",         title: "Birthdays & Special Dates",          icon: "🎂", defaultSize: "compact",  styleTag: "Countdowns",    desc: "Countdown pills for upcoming family birthdays & anniversaries." },
    { id: "inbox",          title: "Life Inbox Quick Triage",            icon: "💌", defaultSize: "compact",  styleTag: "Quick Capture", desc: "Instant thought & task capture synced to Life Inbox." }
];

export const DASHBOARD_PRESETS = {
    personal: {
        label: "Personal",
        icon: "✨",
        widgets: [
            { id: "schedule",       visible: true,  size: "standard" },
            { id: "budget",         visible: true,  size: "standard" },
            { id: "vacations",      visible: true,  size: "standard" },
            { id: "baby_studio",    visible: true,  size: "standard" },
            { id: "health_pulse",   visible: true,  size: "standard" },
            { id: "tasks",          visible: true,  size: "standard" },
            { id: "kitchen_pulse",  visible: true,  size: "standard" },
            { id: "time_projects",  visible: true,  size: "standard" },
            { id: "home_vehicle",   visible: true,  size: "standard" },
            { id: "pet_studio",     visible: true,  size: "compact" },
            { id: "memories_notes", visible: true,  size: "compact" },
            { id: "goals",          visible: true,  size: "compact" },
            { id: "meals",          visible: true,  size: "compact" },
            { id: "reminders",      visible: true,  size: "compact" },
            { id: "events",         visible: true,  size: "compact" },
            { id: "inbox",          visible: true,  size: "compact" },
            { id: "school_pulse",   visible: false, size: "standard" },
            { id: "family",         visible: false, size: "standard" }
        ]
    },
    family: {
        label: "Family",
        icon: "🧸",
        widgets: [
            { id: "baby_studio",    visible: true,  size: "standard" },
            { id: "vacations",      visible: true,  size: "standard" },
            { id: "budget",         visible: true,  size: "standard" },
            { id: "family",         visible: true,  size: "standard" },
            { id: "school_pulse",   visible: true,  size: "standard" },
            { id: "schedule",       visible: true,  size: "standard" },
            { id: "kitchen_pulse",  visible: true,  size: "standard" },
            { id: "meals",          visible: true,  size: "standard" },
            { id: "home_vehicle",   visible: true,  size: "standard" },
            { id: "health_pulse",   visible: true,  size: "standard" },
            { id: "pet_studio",     visible: true,  size: "compact" },
            { id: "memories_notes", visible: true,  size: "compact" },
            { id: "events",         visible: true,  size: "compact" },
            { id: "reminders",      visible: true,  size: "compact" },
            { id: "tasks",          visible: true,  size: "compact" },
            { id: "inbox",          visible: true,  size: "compact" },
            { id: "time_projects",  visible: false, size: "standard" },
            { id: "goals",          visible: false, size: "compact" }
        ]
    },
    student: {
        label: "Student",
        icon: "🎒",
        widgets: [
            { id: "school_pulse",   visible: true,  size: "standard" },
            { id: "schedule",       visible: true,  size: "standard" },
            { id: "tasks",          visible: true,  size: "standard" },
            { id: "goals",          visible: true,  size: "standard" },
            { id: "time_projects",  visible: true,  size: "standard" },
            { id: "budget",         visible: true,  size: "standard" },
            { id: "memories_notes", visible: true,  size: "compact" },
            { id: "reminders",      visible: true,  size: "compact" },
            { id: "inbox",          visible: true,  size: "compact" },
            { id: "vacations",      visible: false, size: "standard" },
            { id: "family",         visible: false, size: "standard" },
            { id: "health_pulse",   visible: false, size: "standard" },
            { id: "kitchen_pulse",  visible: false, size: "standard" },
            { id: "baby_studio",    visible: false, size: "standard" },
            { id: "pet_studio",     visible: false, size: "compact" },
            { id: "home_vehicle",   visible: false, size: "standard" },
            { id: "meals",          visible: false, size: "compact" },
            { id: "events",         visible: false, size: "compact" }
        ]
    },
    work: {
        label: "Work",
        icon: "💼",
        widgets: [
            { id: "time_projects",  visible: true,  size: "standard" },
            { id: "schedule",       visible: true,  size: "standard" },
            { id: "tasks",          visible: true,  size: "standard" },
            { id: "budget",         visible: true,  size: "standard" },
            { id: "inbox",          visible: true,  size: "compact" },
            { id: "reminders",      visible: true,  size: "compact" },
            { id: "memories_notes", visible: true,  size: "compact" },
            { id: "goals",          visible: true,  size: "compact" },
            { id: "vacations",      visible: false, size: "standard" },
            { id: "school_pulse",   visible: false, size: "standard" },
            { id: "health_pulse",   visible: false, size: "standard" },
            { id: "kitchen_pulse",  visible: false, size: "standard" },
            { id: "baby_studio",    visible: false, size: "standard" },
            { id: "pet_studio",     visible: false, size: "compact" },
            { id: "home_vehicle",   visible: false, size: "standard" },
            { id: "family",         visible: false, size: "compact" },
            { id: "meals",          visible: false, size: "compact" },
            { id: "events",         visible: false, size: "compact" }
        ]
    },
    household: {
        label: "Household",
        icon: "🪴",
        widgets: [
            { id: "budget",         visible: true,  size: "standard" },
            { id: "vacations",      visible: true,  size: "standard" },
            { id: "kitchen_pulse",  visible: true,  size: "standard" },
            { id: "home_vehicle",   visible: true,  size: "standard" },
            { id: "meals",          visible: true,  size: "standard" },
            { id: "baby_studio",    visible: true,  size: "standard" },
            { id: "family",         visible: true,  size: "standard" },
            { id: "pet_studio",     visible: true,  size: "compact" },
            { id: "reminders",      visible: true,  size: "compact" },
            { id: "events",         visible: true,  size: "compact" },
            { id: "tasks",          visible: true,  size: "compact" },
            { id: "inbox",          visible: true,  size: "compact" },
            { id: "memories_notes", visible: true,  size: "compact" },
            { id: "school_pulse",   visible: false, size: "standard" },
            { id: "health_pulse",   visible: false, size: "standard" },
            { id: "time_projects",  visible: false, size: "standard" },
            { id: "schedule",       visible: false, size: "compact" },
            { id: "goals",          visible: false, size: "compact" }
        ]
    }
};

export const TASK_CATEGORIES = [
    { id: "Personal",    icon: "✨", color: "#8b5cf6" },
    { id: "Family",      icon: "🧸", color: "#ec4899" },
    { id: "Work",        icon: "💼", color: "#3b82f6" },
    { id: "School",      icon: "🎒", color: "#0284c7" },
    { id: "Health",      icon: "💖", color: "#10b981" },
    { id: "Medication",  icon: "💊", color: "#14b8a6" },
    { id: "Appointment", icon: "🩺", color: "#ef4444" },
    { id: "Home",        icon: "🪴", color: "#f97316" },
    { id: "Finance",     icon: "🐷", color: "#0d9488" },
    { id: "Meal",        icon: "🍓", color: "#f59e0b" },
    { id: "Pet",         icon: "🐾", color: "#84cc16" }
];

export const REMINDER_TYPES = [
    { id: "birthday",       label: "Birthday",                icon: "🎂", leadDays: 14 },
    { id: "anniversary",    label: "Anniversary",             icon: "💍", leadDays: 14 },
    { id: "medical",        label: "Medical Appointment",     icon: "🩺", leadDays: 7 },
    { id: "medication",     label: "Medication / Refill",     icon: "💊", leadDays: 3 },
    { id: "school",         label: "School / Exam Deadline",  icon: "🎒", leadDays: 7 },
    { id: "bill",           label: "Bill / Rent / Mortgage",  icon: "💳", leadDays: 7 },
    { id: "insurance",      label: "Insurance Renewal",       icon: "🛡️", leadDays: 30 },
    { id: "vehicle",        label: "Vehicle Registration",    icon: "🚗", leadDays: 30 },
    { id: "license",        label: "Driver's License Expiry", icon: "🪪", leadDays: 45 },
    { id: "passport",       label: "Passport / Visa Expiry",  icon: "🛂", leadDays: 90 },
    { id: "subscription",   label: "Subscription Renewal",    icon: "🔁", leadDays: 7 },
    { id: "warranty",       label: "Warranty Expiration",     icon: "📦", leadDays: 30 },
    { id: "home_maint",     label: "Home Maintenance",        icon: "🔧", leadDays: 14 },
    { id: "family_event",   label: "Family / Special Event",  icon: "🎉", leadDays: 14 }
];

export const FINANCE_CATEGORIES = [
    "Housing & Rent", "Groceries", "Dining & Takeout", "Utilities & Internet",
    "Transportation & Fuel", "Healthcare & Meds", "Childcare & School",
    "Subscriptions", "Shopping & Clothes", "Entertainment & Travel",
    "Pet Care", "Insurance", "Debt Payment", "Savings & Emergency", "Income / Salary", "Allowance", "Other"
];

export const TIMELINE_CATEGORIES = [
    { id: "birthday",     label: "Birthday",            icon: "🎂" },
    { id: "school",       label: "School Milestone",    icon: "🎒" },
    { id: "medical",      label: "Medical / Health",    icon: "🩺" },
    { id: "pregnancy",    label: "Pregnancy / Baby",    icon: "🍼" },
    { id: "achievement",  label: "Achievement",         icon: "🏆" },
    { id: "family",       label: "Family Event",        icon: "🧸" },
    { id: "work",         label: "Work Milestone",      icon: "💼" },
    { id: "document",     label: "Important Document",  icon: "📄" },
    { id: "goal",         label: "Completed Goal",      icon: "🌟" },
    { id: "travel",       label: "Travel Memory",       icon: "✈️" },
    { id: "memory",       label: "Personal Memory",     icon: "💛" }
];

export function getWeatherMeta(code, isDay = 1) {
    if (!isDay) {
        if (code >= 51 && code <= 82) return { label: "Rainy Night", icon: "🌧️", themeClass: "weather-rainy" };
        if (code >= 71 && code <= 86) return { label: "Snowy Night", icon: "❄️", themeClass: "weather-snowy" };
        return { label: code <= 1 ? "Clear Night" : "Cloudy Night", icon: code <= 1 ? "🌙" : "☁️", themeClass: "weather-night" };
    }
    if (code === 0) return { label: "Clear & Sunny", icon: "☀️", themeClass: "weather-sunny" };
    if (code <= 2) return { label: "Partly Cloudy", icon: "⛅", themeClass: "weather-sunny" };
    if (code === 3 || (code >= 45 && code <= 48)) return { label: "Cloudy", icon: "☁️", themeClass: "weather-cloudy" };
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: "Rain Showers", icon: "🌧️", themeClass: "weather-rainy" };
    if (code >= 71 && code <= 86) return { label: "Snowfall", icon: "❄️", themeClass: "weather-snowy" };
    if (code >= 95) return { label: "Thunderstorm", icon: "⛈️", themeClass: "weather-rainy" };
    return { label: "Mild Weather", icon: "🌤️", themeClass: "weather-sunny" };
}

export function getRecommendedModulesForStages(stageIds = []) {
    const set = new Set();
    stageIds.forEach((stageId) => {
        const stage = LIFE_STAGES[stageId];
        if (stage && Array.isArray(stage.recommendedModules)) {
            stage.recommendedModules.forEach((m) => set.add(m));
        }
    });
    return Array.from(set);
}

export function hasEnabledTracker(profile, trackerIds = [], { fallbackWhenEmpty = true } = {}) {
    if (!profile) return fallbackWhenEmpty;
    const mods = Array.isArray(profile.enabledModules) ? profile.enabledModules : [];
    if (mods.length === 0) return fallbackWhenEmpty;
    const list = Array.isArray(trackerIds) ? trackerIds : [trackerIds];
    return list.some((id) => mods.includes(id));
}

export function calculateAgeInfo(dobStr) {
    if (!dobStr) return { years: null, months: null, label: "" };
    const dob = new Date(dobStr + "T00:00:00");
    if (Number.isNaN(dob.getTime())) return { years: null, months: null, label: "" };
    const now = new Date();
    let years = now.getFullYear() - dob.getFullYear();
    let months = now.getMonth() - dob.getMonth();
    if (now.getDate() < dob.getDate()) months--;
    if (months < 0) {
        years--;
        months += 12;
    }
    const totalMonths = Math.max(0, years * 12 + months);
    if (years < 1) {
        return { years: 0, months: totalMonths, label: `${totalMonths} mo` };
    }
    if (years < 3) {
        return { years, months: totalMonths, label: `${years} yr ${months} mo` };
    }
    return { years, months: totalMonths, label: `${years} yrs` };
}

export function getNutritionTargetsForProfile(profile) {
    if (!profile) return NUTRITION_TARGETS_BY_STAGE.default;
    const stages = profile.lifeStages || [];
    const mods = profile.enabledModules || [];
    if (stages.includes("pregnant") || mods.includes("pregnancy_tracker")) {
        return NUTRITION_TARGETS_BY_STAGE.pregnant;
    }
    const priorityOrder = [
        "newborn_baby", "toddler", "preschool", "school_age",
        "teenager", "older_adult", "retired", "new_parent", "young_adult", "adult", "caregiver"
    ];
    for (const s of priorityOrder) {
        if (stages.includes(s)) return NUTRITION_TARGETS_BY_STAGE[s];
    }
    if (profile.dob) {
        const age = calculateAgeInfo(profile.dob);
        if (age.months !== null) {
            if (age.months < 12) return NUTRITION_TARGETS_BY_STAGE.newborn_baby;
            if (age.months < 36) return NUTRITION_TARGETS_BY_STAGE.toddler;
            if (age.years < 6)   return NUTRITION_TARGETS_BY_STAGE.preschool;
            if (age.years < 13)  return NUTRITION_TARGETS_BY_STAGE.school_age;
            if (age.years < 18)  return NUTRITION_TARGETS_BY_STAGE.teenager;
            if (age.years >= 65) return NUTRITION_TARGETS_BY_STAGE.older_adult;
            return NUTRITION_TARGETS_BY_STAGE.adult;
        }
    }
    return NUTRITION_TARGETS_BY_STAGE.default;
}

export function getPregnancyWeekInfo(startDateStr) {
    if (!startDateStr) return null;
    const start = new Date(startDateStr + "T00:00:00");
    if (Number.isNaN(start.getTime())) return null;
    const diffMs = Math.max(0, Date.now() - start.getTime());
    const rawWeek = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 7)) + 1;
    const week = Math.min(40, Math.max(1, rawWeek));
    const trimester = week <= 13 ? 1 : week <= 27 ? 2 : 3;
    const size = PREGNANCY_BABY_SIZES[week] || { fruit: "a tiny miracle", emoji: "✨" };
    const tipWeeks = Object.keys(PREGNANCY_WEEKLY_TIPS).map(Number).sort((a, b) => b - a);
    const matchedWeek = tipWeeks.find((w) => w <= week) || 1;
    return {
        week,
        trimester,
        size,
        tip: PREGNANCY_WEEKLY_TIPS[matchedWeek]
    };
}
