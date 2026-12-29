import { escapeHtml } from "./state.js";

export const BABY_CARE_TRACKER_IDS = [
    "baby_feeding",
    "baby_diapers",
    "baby_sleep",
    "toddler_potty",
    "allergen_watch",
    "baby_milestones"
];

export const PET_CARE_TRACKER_IDS = [
    "pet_feeding",
    "pet_vet",
    "pet_meds",
    "pet_grooming"
];

export const SCHOOL_TRACKER_IDS = [
    "child_development",
    "baby_milestones",
    "school_homework",
    "school_exams",
    "school_grades",
    "school_calendar",
    "extracurriculars",
    "toddler_learning",
    "reading"
];

export const WORK_TRACKER_IDS = [
    "work_schedule",
    "work_time",
    "work_projects",
    "work_pto"
];

export const SCHOOL_WORK_TRACKER_IDS = [
    ...SCHOOL_TRACKER_IDS,
    ...WORK_TRACKER_IDS
];

export const SCHOOL_LEVEL_OPTIONS = [
    { id: "preschool",  label: "Preschool & Early Learning", shortLabel: "Pre-K",      icon: "🧸", ageHint: "Ages 0–5 • CDC milestones, skill stars & daily habits" },
    { id: "elementary", label: "Elementary School",          shortLabel: "Elementary", icon: "🎒", ageHint: "Grades K–5 • Child development, homework & rubric badges" },
    { id: "secondary",  label: "Middle & High School",       shortLabel: "Mid / High", icon: "📚", ageHint: "Grades 6–12 • Weighted GPA, exam countdowns & growth" },
    { id: "college",    label: "College & University",       shortLabel: "College",    icon: "🎓", ageHint: "Undergrad, Grad & Trade • Semester courses & final calc" }
];

export const SCHOOL_GRADE_SUGGESTIONS = {
    preschool:  ["Pre-K", "Preschool (Age 3)", "Preschool (Age 4)", "TK / Transitional K"],
    elementary: ["Kindergarten", "1st Grade", "2nd Grade", "3rd Grade", "4th Grade", "5th Grade"],
    secondary:  ["6th Grade", "7th Grade", "8th Grade", "9th Grade (Freshman)", "10th Grade (Sophomore)", "11th Grade (Junior)", "12th Grade (Senior)"],
    college:    ["Freshman (Undergrad)", "Sophomore (Undergrad)", "Junior (Undergrad)", "Senior (Undergrad)", "Graduate / Master's", "PhD / Doctoral", "Trade / Certificate"]
};

export const MONEY_TRACKER_IDS = [
    "finance_budget",
    "allowance_budget"
];

export const HOUSEHOLD_TRACKER_IDS = [
    "chores",
    "household_chores",
    "family_coordination"
];

export const GOALS_TRACKER_IDS = [
    "personal_goals",
    "habits"
];

export const HEALTH_TRACKER_IDS = [
    "pregnancy_tracker",
    "health_wellness",
    "health_fitness",
    "medications",
    "health_appointments",
    "health_records",
    "calm_space",
    "pillbox_4time",
    "elder_mobility",
    "care_routines",
    "care_coordination",
    "baby_vaccines",
    "baby_milestones",
    "baby_sleep",
    "pet_vet",
    "pet_meds"
];

export const MEALS_TRACKER_IDS = [
    "meal_planning",
    "toddler_meals",
    "baby_feeding",
    "allergen_watch",
    "health_wellness",
    "pregnancy_tracker",
    "pet_feeding"
];

export const TRACKER_DESTINATIONS = {
    baby_feeding:        { view: "baby-care", label: "Baby Care",      icon: "🍼" },
    baby_diapers:        { view: "baby-care", label: "Baby Care",      icon: "🧷" },
    baby_sleep:          { view: "baby-care", label: "Baby & Health",  icon: "🌙" },
    baby_milestones:     { view: "health",    label: "Health & Dev",   icon: "📏" },
    baby_vaccines:       { view: "health",    label: "Health",         icon: "💉" },
    toddler_meals:       { view: "meals",     label: "Meals",          icon: "🍓" },
    allergen_watch:      { view: "baby-care", label: "Baby Care",      icon: "🥜" },
    toddler_potty:       { view: "baby-care", label: "Baby Care",      icon: "⭐" },
    toddler_learning:    { view: "school",    label: "School (Dev)",   icon: "🌱" },
    child_development:   { view: "school",    label: "School (Dev)",   icon: "🌱" },
    pregnancy_tracker:   { view: "health",    label: "Health",         icon: "🤰" },
    health_wellness:     { view: "health",    label: "Health",         icon: "💖" },
    health_fitness:      { view: "health",    label: "Health",         icon: "🏃" },
    medications:         { view: "health",    label: "Health",         icon: "💊" },
    health_appointments: { view: "health",    label: "Health & Cal",   icon: "🩺" },
    health_records:      { view: "health",    label: "Health",         icon: "📋" },
    calm_space:          { view: "health",    label: "Health",         icon: "🪷" },
    pillbox_4time:       { view: "health",    label: "Health",         icon: "💊" },
    elder_mobility:      { view: "health",    label: "Health",         icon: "🚶" },
    care_routines:       { view: "health",    label: "Health",         icon: "🌤️" },
    care_coordination:   { view: "health",    label: "Health",         icon: "🫶" },
    school_homework:     { view: "school",    label: "School",         icon: "📚" },
    school_exams:        { view: "school",    label: "School",         icon: "📝" },
    school_grades:       { view: "school",    label: "School",         icon: "🎓" },
    school_calendar:     { view: "school",    label: "School",         icon: "📅" },
    extracurriculars:    { view: "school",    label: "School",         icon: "⚽" },
    reading:             { view: "school",    label: "School (Dev)",   icon: "🌱" },
    work_schedule:       { view: "work",      label: "Work",           icon: "💼" },
    work_time:           { view: "work",      label: "Work",           icon: "⏱️" },
    work_projects:       { view: "work",      label: "Work",           icon: "🗂️" },
    work_pto:            { view: "work",      label: "Work (PTO)",     icon: "🌴" },
    finance_budget:      { view: "money",     label: "Money",          icon: "🐷" },
    allowance_budget:    { view: "money",     label: "Money (Jars)",   icon: "🪙" },
    chores:              { view: "household", label: "Home & Chores",  icon: "🫧" },
    household_chores:    { view: "household", label: "Home & Chores",  icon: "🪴" },
    meal_planning:       { view: "meals",     label: "Meals",          icon: "🍓" },
    family_coordination: { view: "home",      label: "Home Hub",       icon: "🧸" },
    personal_goals:      { view: "goals",     label: "Goals & Habits", icon: "🌟" },
    habits:              { view: "goals",     label: "Goals & Habits", icon: "🔥" },
    travel_hobbies:      { view: "more",      label: "More Modules",   icon: "✈️" },
    reminders:           { view: "calendar",  label: "Calendar",       icon: "🔔" },
    pet_feeding:         { view: "pet-care",  label: "Pet Care",       icon: "🥣" },
    pet_vet:             { view: "pet-care",  label: "Pet Care",       icon: "🩺" },
    pet_meds:            { view: "pet-care",  label: "Pet Care",       icon: "💊" },
    pet_grooming:        { view: "pet-care",  label: "Pet Care",       icon: "🐾" }
};

export function getTrackerDestination(trackerId) {
    return TRACKER_DESTINATIONS[trackerId] || { view: "more", label: "More", icon: "✨" };
}

export const BREAST_MILK_CATEGORY = "Breast Milk Stash";

export const BREAST_MILK_STORAGE_OPTIONS = [
    { id: "Counter", label: "Counter (4 hrs)", icon: "🧺", hours: 4,    desc: "Safe up to 4 hours at room temp (≤77°F)" },
    { id: "Fridge",  label: "Fridge (4 days)", icon: "❄️", hours: 96,   desc: "Safe up to 4 days in refrigerator (40°F)" },
    { id: "Freezer", label: "Freezer (6 mos)", icon: "🧊", hours: 4320, desc: "Best within 6 months (up to 12 mos acceptable)" }
];

export const EXTRA_FOOD_DIARY_TYPES = [
    { id: "Breakfast",             label: "Breakfast",             icon: "🍳", slotHint: "breakfast" },
    { id: "Brunch",                label: "Brunch",                icon: "🥐", slotHint: "breakfast" },
    { id: "Lunch",                 label: "Lunch",                 icon: "🍱", slotHint: "lunch" },
    { id: "Dinner",                label: "Dinner",                icon: "🍽️", slotHint: "dinner" },
    { id: "Late Night Bite",       label: "Late Night Bite",       icon: "🌙", slotHint: "snack" },
    { id: "Morning Snack",         label: "Morning Snack",         icon: "🍎", slotHint: "snack" },
    { id: "Afternoon Snack",       label: "Afternoon Snack",       icon: "🥨", slotHint: "snack" },
    { id: "Fruit & Veggies",       label: "Fruit & Veggies",       icon: "🍓", slotHint: "snack" },
    { id: "Coffee & Tea",          label: "Coffee & Tea",          icon: "☕", slotHint: "snack" },
    { id: "Drinks & Smoothies",    label: "Drinks & Smoothies",    icon: "🧋", slotHint: "snack" },
    { id: "Dessert & Treat",       label: "Dessert & Treat",       icon: "🧁", slotHint: "snack" },
    { id: "Pre / Post Workout",    label: "Pre / Post Workout",    icon: "💪", slotHint: "snack" },
    { id: "Milk / Bottle / Puree", label: "Milk / Bottle / Puree", icon: "🍼", slotHint: "snack" },
    { id: "Dining Out / Takeout",  label: "Dining Out / Takeout",  icon: "🥡", slotHint: "dinner" },
    { id: "Custom",                label: "Custom",                icon: "✨", slotHint: "snack" }
];

export const DIAPER_TYPES = [
    { id: "wet",   label: "Wet",   icon: "💧", badgeCls: "bg-sky-500/18 text-sky-600 dark:text-sky-300 border-sky-400/45" },
    { id: "dirty", label: "Dirty", icon: "💩", badgeCls: "bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-400/45" },
    { id: "both",  label: "Both",  icon: "🌈", badgeCls: "bg-pink-500/18 text-pink-600 dark:text-pink-300 border-pink-400/45" },
    { id: "dry",   label: "Dry",   icon: "✨", badgeCls: "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 border-emerald-400/45" }
];

export const DIAPER_TEXTURES = ["Soft", "Seedy", "Runny", "Firm", "Mucus"];
export const DIAPER_COLORS = ["Yellow", "Brown", "Green", "Tan", "Dark"];

export const POTTY_OUTCOMES = [
    { id: "pee",      label: "Pee Win!",         icon: "💧" },
    { id: "poop",     label: "Poop Win!",        icon: "🏆" },
    { id: "both",     label: "Both!",            icon: "🌟" },
    { id: "sat",      label: "Sat & Tried",      icon: "🪑" },
    { id: "dry",      label: "Dry Check",        icon: "✨" },
    { id: "accident", label: "Oops / Try Again", icon: "💛" }
];

export const TOP_9_ALLERGENS = [
    { id: "peanut",    label: "Peanut",    icon: "🥜", tip: "Serve thinned smooth peanut butter or powder—never whole nuts." },
    { id: "egg",       label: "Egg",       icon: "🥚", tip: "Serve well-cooked, mashed, or scrambled." },
    { id: "dairy",     label: "Dairy",     icon: "🥛", tip: "Plain whole-milk yogurt or soft cheese (wait until 12m for milk as main drink)." },
    { id: "wheat",     label: "Wheat",     icon: "🌾", tip: "Soft oatmeal, well-cooked pasta, or soft toast strips." },
    { id: "soy",       label: "Soy",       icon: "🫘", tip: "Soft steamed tofu cubes or plain soy yogurt." },
    { id: "tree_nut",  label: "Tree Nuts", icon: "🌰", tip: "Thinned almond/cashew butter mixed into puree or yogurt." },
    { id: "fish",      label: "Fish",      icon: "🐟", tip: "Fully cooked, boneless, softly flaked (e.g., salmon or cod)." },
    { id: "shellfish", label: "Shellfish", icon: "🦐", tip: "Fully cooked and finely minced." },
    { id: "sesame",    label: "Sesame",    icon: "🫓", tip: "Thinned tahini stirred into hummus or purees." }
];

export const PILLBOX_SLOTS = [
    { id: "morning", label: "Morning", icon: "🌅", timeHint: "7–9 AM" },
    { id: "noon",    label: "Noon",    icon: "☀️", timeHint: "12–1 PM" },
    { id: "evening", label: "Evening", icon: "🌇", timeHint: "5–7 PM" },
    { id: "bedtime", label: "Bedtime", icon: "🌙", timeHint: "9–10 PM" }
];

export const STAGE_ACTIVITIES = {
    baby: {
        tummy_time:   { label: "Tummy Time",     icon: "🧸", calPerMin: 0 },
        sensory_play: { label: "Sensory Play",   icon: "🌈", calPerMin: 0 },
        stroller_out: { label: "Stroller Walk",  icon: "🚼", calPerMin: 0 },
        baby_stretch: { label: "Gentle Kicks",   icon: "👣", calPerMin: 0 },
        water_play:   { label: "Splash & Bath",  icon: "🛁", calPerMin: 0 }
    },
    toddler: {
        park_play:    { label: "Park & Playground", icon: "🛝", calPerMin: 0 },
        dance_party:  { label: "Dance Party",       icon: "💃", calPerMin: 0 },
        trike_bike:   { label: "Balance Bike",      icon: "🚲", calPerMin: 0 },
        toddler_walk: { label: "Neighborhood Walk", icon: "🐾", calPerMin: 0 },
        splash_swim:  { label: "Swim & Splash",     icon: "🏊", calPerMin: 0 },
        climbing:     { label: "Indoor Climbing",   icon: "🧗", calPerMin: 0 }
    },
    kid: {
        outdoor_play: { label: "Outdoor Play",       icon: "⚽", calPerMin: 0 },
        biking:       { label: "Biking / Scooter",   icon: "🚲", calPerMin: 0 },
        swimming:     { label: "Swimming",           icon: "🏊", calPerMin: 0 },
        sports:       { label: "Sports Practice",    icon: "🏀", calPerMin: 0 },
        dance_gym:    { label: "Dance / Gymnastics", icon: "🤸", calPerMin: 0 },
        family_walk:  { label: "Family Walk",        icon: "🚶", calPerMin: 0 }
    },
    senior: {
        gentle_walk:  { label: "Gentle Walk",       icon: "🚶", calPerMin: 3.4, isBalance: false },
        tai_chi:      { label: "Tai Chi & Balance", icon: "🌿", calPerMin: 3.0, isBalance: true },
        chair_yoga:   { label: "Chair Yoga",        icon: "🧘", calPerMin: 2.5, isBalance: true },
        stretching:   { label: "Joint Mobility",    icon: "🤸", calPerMin: 2.4, isBalance: true },
        water_walk:   { label: "Pool / Water Walk", icon: "🏊", calPerMin: 4.2, isBalance: false },
        light_bands:  { label: "Light Strength",    icon: "💪", calPerMin: 3.6, isBalance: false }
    }
};

export const LITTLE_MENU_CATALOG = {
    baby: [
        { name: "Iron-Fortified Oat Cereal & Mashed Banana", category: "breakfast", calories: 110, nutrients: { iron: 4, calcium: 2, folate: 2, fiber: 3, protein: 2, carbs: 4 } },
        { name: "Mashed Avocado & Soft Scrambled Egg",       category: "breakfast", calories: 130, nutrients: { iron: 3, calcium: 1, folate: 3, fiber: 3, protein: 4, carbs: 1 } },
        { name: "Plain Whole Yogurt & Pureed Berries",       category: "snack",     calories: 95,  nutrients: { iron: 1, calcium: 4, folate: 1, fiber: 2, protein: 3, carbs: 2 } },
        { name: "Steamed Pear & Chia Puree",                 category: "snack",     calories: 85,  nutrients: { iron: 1, calcium: 2, folate: 1, fiber: 4, protein: 1, carbs: 3 } },
        { name: "Sweet Potato & Red Lentil Puree",           category: "lunch",     calories: 140, nutrients: { iron: 4, calcium: 1, folate: 4, fiber: 4, protein: 3, carbs: 4 } },
        { name: "Flaked Salmon, Peas & Quinoa Mash",         category: "dinner",    calories: 155, nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 5, carbs: 3 } },
        { name: "Soft Chicken, Carrot & Butternut Mash",     category: "dinner",    calories: 145, nutrients: { iron: 3, calcium: 1, folate: 2, fiber: 3, protein: 4, carbs: 3 } }
    ],
    toddler: [
        { name: "Mini Banana Oat Pancakes & Sliced Berries",            category: "breakfast", calories: 220, nutrients: { iron: 2, calcium: 2, folate: 2, fiber: 3, protein: 3, carbs: 4 } },
        { name: "Cheesy Scrambled Eggs & Soft Toast Strips",            category: "breakfast", calories: 240, nutrients: { iron: 2, calcium: 3, folate: 2, fiber: 2, protein: 4, carbs: 3 } },
        { name: "Apple Slices (Thin) & Thinned Almond Butter",          category: "snack",     calories: 150, nutrients: { iron: 1, calcium: 2, folate: 1, fiber: 3, protein: 2, carbs: 3 } },
        { name: "Whole-Milk Yogurt Cup & Soft Blueberries",             category: "snack",     calories: 140, nutrients: { iron: 1, calcium: 4, folate: 1, fiber: 2, protein: 3, carbs: 3 } },
        { name: "Soft Turkey & Avocado Pinwheels + Quartered Grapes",   category: "lunch",     calories: 280, nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 4, carbs: 3 } },
        { name: "Mini Mac & Cheese with Steamed Broccoli Trees",        category: "lunch",     calories: 290, nutrients: { iron: 2, calcium: 4, folate: 3, fiber: 3, protein: 3, carbs: 4 } },
        { name: "Baked Salmon Bites, Rice & Sweet Peas",                category: "dinner",    calories: 310, nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 5, carbs: 4 } },
        { name: "Mild Chicken Meatballs, Pasta & Squash",               category: "dinner",    calories: 320, nutrients: { iron: 3, calcium: 2, folate: 2, fiber: 3, protein: 4, carbs: 4 } }
    ]
};

export const STAGE_GOAL_TEMPLATES = {
    baby: [
        { title: "Daily Tummy Time Sparks",   category: "movement",  unit: "days",     targetValue: 7, details: "Short, cheerful tummy time sessions every day." },
        { title: "Try 5 New Purees / Foods",  category: "nutrition", unit: "foods",    targetValue: 5, details: "Explore gentle new flavors & textures safely." },
        { title: "Cozy Bedtime Rhythm",       category: "sleep",     unit: "nights",   targetValue: 7, details: "Calm bath, book, and snuggle routine." },
        { title: "Daily Vitamin D Drops",     category: "mind",      unit: "days",     targetValue: 7, details: "Keep little bones growing strong." }
    ],
    toddler: [
        { title: "Eat the Rainbow (5 Colors)", category: "nutrition", unit: "colors",  targetValue: 5, details: "Fun colorful bites across fruits & veggies." },
        { title: "Happy Outdoor Play",         category: "movement",  unit: "days",    targetValue: 7, details: "Park, bubbles, dancing, or balance bike fun!" },
        { title: "Sippy Cup Superstar",        category: "hydration", unit: "days",    targetValue: 7, details: "Steady sips of water throughout play." },
        { title: "Storybook Bedtime Stars",    category: "sleep",     unit: "nights",  targetValue: 7, details: "Consistent nap + peaceful bedtime routine." }
    ],
    kid: [
        { title: "60 Mins of Active Play",     category: "movement",  unit: "days",    targetValue: 7, details: "Sports, biking, swimming, or playground time." },
        { title: "Water Bottle Refill Champ",  category: "hydration", unit: "days",    targetValue: 7, details: "Stay hydrated at school and practice." },
        { title: "School-Night Sleep Hero",    category: "sleep",     unit: "nights",  targetValue: 7, details: "Aim for 9–11 restful hours each night." },
        { title: "Brain-Fuel Breakfast",       category: "nutrition", unit: "days",    targetValue: 7, details: "Protein + fruit to power focus." }
    ],
    teen: [
        { title: "60-Min Sport / Movement",    category: "movement",  unit: "days",    targetValue: 5,  details: "Mix cardio, sports, and strength sessions." },
        { title: "8–10h Recharge Sleep",       category: "sleep",     unit: "nights",  targetValue: 7,  details: "Screens off early for sharp energy." },
        { title: "Hydration Streak",           category: "hydration", unit: "days",    targetValue: 7,  details: "Hit daily water target all week." },
        { title: "Balanced Protein & Greens",  category: "nutrition", unit: "meals",   targetValue: 10, details: "Fuel growth, study, and sports recovery." }
    ],
    adult: [
        { title: "Walk 8,000 Steps Daily",     category: "movement",  unit: "days",     targetValue: 7, details: "Keep a joyful daily walking rhythm all week." },
        { title: "Hydration Hero (8 Glasses)", category: "hydration", unit: "days",     targetValue: 7, details: "Hit daily hydration goal every day this week." },
        { title: "Restful 8-Hour Sleep",       category: "sleep",     unit: "nights",   targetValue: 7, details: "Unwind gently and get 7.5–8+ hours of sleep." },
        { title: "3 Active Workouts / Week",   category: "movement",  unit: "sessions", targetValue: 3, details: "Complete 3 energizing movement sessions." }
    ],
    senior: [
        { title: "3 Balance & Mobility Sessions", category: "movement",  unit: "sessions", targetValue: 3, details: "Tai Chi, chair yoga, or balance drills." },
        { title: "Gentle Daily Walk",             category: "movement",  unit: "days",     targetValue: 5, details: "Fresh air and joint-friendly movement." },
        { title: "Steady Hydration (8 Cups)",     category: "hydration", unit: "days",     targetValue: 7, details: "Keep energy, joints, and mind refreshed." },
        { title: "100% Pillbox Routine",          category: "mind",      unit: "days",     targetValue: 7, details: "On-time morning & evening medications." }
    ]
};

export function getAgeInMonths(dobIso, refIso = "") {
    if (!dobIso || !/^\d{4}-\d{2}-\d{2}/.test(dobIso)) return null;
    const dob = new Date(`${dobIso.slice(0, 10)}T12:00:00`);
    const ref = refIso && /^\d{4}-\d{2}-\d{2}/.test(refIso)
        ? new Date(`${refIso.slice(0, 10)}T12:00:00`)
        : new Date();
    const diffDays = (ref.getTime() - dob.getTime()) / 86400000;
    if (Number.isNaN(diffDays) || diffDays < -14) return null;
    return Math.max(0, Math.round((diffDays / 30.4375) * 10) / 10);
}

export function getAgeInYears(dobIso, refIso = "") {
    const months = getAgeInMonths(dobIso, refIso);
    if (months === null) return null;
    return Math.floor(months / 12);
}

export function formatFriendlyAge(dobIso) {
    const months = getAgeInMonths(dobIso);
    if (months === null) return "";
    if (months < 1) return "Newborn";
    if (months < 24) return `${Math.floor(months)} mo${Math.floor(months) === 1 ? "" : "s"}`;
    const years = Math.floor(months / 12);
    const remMonths = Math.floor(months % 12);
    if (years < 4 && remMonths > 0) return `${years}y ${remMonths}m`;
    return `${years} yrs`;
}

export function resolveSchoolLevel(profile) {
    const explicit = String(profile?.schoolLevel || "").trim().toLowerCase();
    let levelId = "";

    if (SCHOOL_LEVEL_OPTIONS.some((o) => o.id === explicit)) {
        levelId = explicit;
    } else if (profile?.dob) {
        const yrs = getAgeInYears(profile.dob);
        if (yrs !== null) {
            if (yrs < 5)       levelId = "preschool";
            else if (yrs < 11) levelId = "elementary";
            else if (yrs < 18) levelId = "secondary";
            else               levelId = "college";
        }
    }

    if (!levelId) {
        const stages = Array.isArray(profile?.lifeStages) ? profile.lifeStages : [];
        const mods = Array.isArray(profile?.enabledModules) ? profile.enabledModules : [];
        if (stages.includes("preschool") || stages.includes("toddler") || stages.includes("newborn_baby") || mods.includes("toddler_learning")) {
            levelId = "preschool";
        } else if (stages.includes("school_age")) {
            levelId = "elementary";
        } else if (stages.includes("teenager")) {
            levelId = "secondary";
        } else if (stages.includes("young_adult") || stages.includes("adult")) {
            levelId = "college";
        } else {
            levelId = "elementary";
        }
    }

    const opt = SCHOOL_LEVEL_OPTIONS.find((o) => o.id === levelId) || SCHOOL_LEVEL_OPTIONS[1];
    return {
        ...opt,
        gradeLabel: String(profile?.schoolGrade || "").trim(),
        schoolName: String(profile?.schoolName || profile?.schoolOrWork || "").trim()
    };
}

export function resolveLifeStage(profile) {
    const enabled = Array.isArray(profile?.enabledModules) ? profile.enabledModules : [];
    const stages = Array.isArray(profile?.lifeStages) ? profile.lifeStages : [];
    const role = String(profile?.role || profile?.relationship || "").toLowerCase();

    const isPet = role === "pet" || stages.includes("pet") || PET_CARE_TRACKER_IDS.some((id) => enabled.includes(id));
    const isPregnant = stages.includes("pregnant") || enabled.includes("pregnancy_tracker");
    const ageMonths = getAgeInMonths(profile?.dob);
    const ageYears = ageMonths !== null ? Math.floor(ageMonths / 12) : null;

    let tier = "adult";
    if (isPet) {
        tier = "pet";
    } else if (ageMonths !== null) {
        if (ageMonths < 12) tier = "baby";
        else if (ageMonths < 48) tier = "toddler";
        else if (ageMonths < 156) tier = "kid";
        else if (ageMonths < 216) tier = "teen";
        else if (ageMonths >= 780) tier = "senior";
        else tier = "adult";
    } else if (stages.includes("newborn_baby") || stages.includes("baby") || stages.includes("infant") || enabled.includes("baby_feeding")) {
        tier = "baby";
    } else if (stages.includes("toddler") || enabled.includes("toddler_meals") || enabled.includes("toddler_potty")) {
        tier = "toddler";
    } else if (stages.includes("teenager") || stages.includes("teen")) {
        tier = "teen";
    } else if (stages.includes("school_age") || stages.includes("preschool") || stages.includes("child") || role === "child") {
        tier = "kid";
    } else if (stages.includes("senior") || stages.includes("older_adult") || stages.includes("retired") || enabled.includes("elder_mobility")) {
        tier = "senior";
    }

    const metaMap = {
        baby: {
            tier: "baby",
            label: "Baby",
            badge: "🍼 Baby Mode",
            pillClass: "bg-pink-500/18 text-pink-600 dark:text-pink-300",
            isUnder18: true,
            isLittle: true,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: true,
            maxNaps: 3,
            showCaregiverCard: true,
            showAllergenWatch: true,
            showVitalsFirst: false,
            sleepGoal: { min: 12, max: 16, label: "12–16 hrs (incl. naps)" },
            hydrationUnit: "feeds / oz",
            hydrationIcon: "🍼",
            activityTitle: "Tummy Time & Sensory Play",
            activityGoalMins: 30,
            activityGoalType: "daily",
            activityGoalLabel: "30m daily tummy & play",
            mealSectionTitle: "Little Menu & Milk Nutrition",
            nutritionStyle: "growth",
            snapshotLabels: {
                card1: "Cozy Readiness",
                card2: "Milk & Bites",
                card3: "Tummy & Play",
                card4: "Growth & Curves"
            }
        },
        toddler: {
            tier: "toddler",
            label: "Toddler",
            badge: "🧸 Toddler Mode",
            pillClass: "bg-amber-500/18 text-amber-700 dark:text-amber-300",
            isUnder18: true,
            isLittle: true,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: true,
            maxNaps: 2,
            showCaregiverCard: true,
            showAllergenWatch: true,
            showVitalsFirst: false,
            sleepGoal: { min: 11, max: 14, label: "11–14 hrs (incl. nap)" },
            hydrationUnit: "cups",
            hydrationIcon: "🥤",
            activityTitle: "Active Play & Movement",
            activityGoalMins: 60,
            activityGoalType: "daily",
            activityGoalLabel: "60m playful movement/day",
            mealSectionTitle: "Toddler Little Menu",
            nutritionStyle: "rainbow",
            snapshotLabels: {
                card1: "Play Readiness",
                card2: "Rainbow Bites",
                card3: "Happy Playtime",
                card4: "Growth & Curves"
            }
        },
        kid: {
            tier: "kid",
            label: "Kid",
            badge: "🌈 Kid Mode",
            pillClass: "bg-sky-500/18 text-sky-600 dark:text-sky-300",
            isUnder18: true,
            isLittle: false,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: false,
            maxNaps: 0,
            showCaregiverCard: false,
            showAllergenWatch: false,
            showVitalsFirst: false,
            sleepGoal: { min: 9, max: 12, label: "9–12 hrs school-night" },
            hydrationUnit: "cups",
            hydrationIcon: "💧",
            activityTitle: "Active Play & Sports Timer",
            activityGoalMins: 60,
            activityGoalType: "daily",
            activityGoalLabel: "60m active play/day",
            mealSectionTitle: "Growth & Brain Fuel",
            nutritionStyle: "growth",
            snapshotLabels: {
                card1: "Daily Readiness",
                card2: "Growth Fuel",
                card3: "Active Play (60m)",
                card4: "Growth & Curves"
            }
        },
        teen: {
            tier: "teen",
            label: "Teen",
            badge: "⚡ Teen Mode",
            pillClass: "bg-violet-500/18 text-violet-600 dark:text-violet-300",
            isUnder18: true,
            isLittle: false,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: false,
            maxNaps: 0,
            showCaregiverCard: false,
            showAllergenWatch: false,
            showVitalsFirst: false,
            sleepGoal: { min: 8, max: 10, label: "8–10 hrs recharge" },
            hydrationUnit: "glasses",
            hydrationIcon: "💧",
            activityTitle: "Sports & Fitness Timer",
            activityGoalMins: 60,
            activityGoalType: "daily",
            activityGoalLabel: "60m active/day",
            mealSectionTitle: "Balanced Fuel & Energy",
            nutritionStyle: "growth",
            snapshotLabels: {
                card1: "Daily Readiness",
                card2: "Daily Fuel",
                card3: "Active Momentum",
                card4: "Growth & Vitals"
            }
        },
        adult: {
            tier: "adult",
            label: isPregnant ? "Expecting" : "Adult",
            badge: isPregnant ? "🤰 Prenatal Mode" : "✨ Adult Mode",
            pillClass: isPregnant
                ? "bg-pink-500/18 text-pink-600 dark:text-pink-300"
                : "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300",
            isUnder18: false,
            isLittle: false,
            showCalorieDeficit: !isPregnant,
            showCalorieBurn: !isPregnant,
            showNaps: isPregnant,
            maxNaps: isPregnant ? 1 : 0,
            showCaregiverCard: false,
            showAllergenWatch: false,
            showVitalsFirst: false,
            sleepGoal: { min: 7, max: 9, label: "7–9 hrs recovery" },
            hydrationUnit: "glasses",
            hydrationIcon: "💧",
            activityTitle: isPregnant ? "Prenatal Gentle Movement" : "Activity & Movement Timer",
            activityGoalMins: 150,
            activityGoalType: "weekly",
            activityGoalLabel: "150m weekly intensity",
            mealSectionTitle: isPregnant ? "Prenatal Nourishment" : "Daily Nutrition",
            nutritionStyle: isPregnant ? "prenatal" : "energy",
            snapshotLabels: {
                card1: "Body Readiness",
                card2: isPregnant ? "Prenatal Fuel" : "Energy Balance",
                card3: "Active Momentum",
                card4: "Body & Vitals"
            }
        },
        senior: {
            tier: "senior",
            label: "Older Adult",
            badge: "🌿 Senior Care Mode",
            pillClass: "bg-teal-500/18 text-teal-700 dark:text-teal-300",
            isUnder18: false,
            isLittle: false,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: true,
            maxNaps: 1,
            showCaregiverCard: true,
            showAllergenWatch: false,
            showVitalsFirst: true,
            sleepGoal: { min: 7, max: 8, label: "7–8 hrs + rest" },
            hydrationUnit: "cups",
            hydrationIcon: "💧",
            activityTitle: "Gentle Mobility & Balance Timer",
            activityGoalMins: 150,
            activityGoalType: "weekly",
            activityGoalLabel: "150m/wk + 3 balance days",
            mealSectionTitle: "Bone, Heart & Hydration Plate",
            nutritionStyle: "senior",
            snapshotLabels: {
                card1: "Vitals & Rest",
                card2: "Heart & Bone Plate",
                card3: "Mobility & Balance",
                card4: "Care & Vitals"
            }
        },
        pet: {
            tier: "pet",
            label: "Pet",
            badge: "🐾 Pet Care Mode",
            pillClass: "bg-orange-500/18 text-orange-600 dark:text-orange-300",
            isUnder18: false,
            isLittle: true,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: false,
            maxNaps: 0,
            showCaregiverCard: true,
            showAllergenWatch: false,
            showVitalsFirst: false,
            sleepGoal: { min: 10, max: 14, label: "Restful naps" },
            hydrationUnit: "bowls",
            hydrationIcon: "🥣",
            activityTitle: "Walk & Playtime Timer",
            activityGoalMins: 45,
            activityGoalType: "daily",
            activityGoalLabel: "45m walks & play/day",
            mealSectionTitle: "Pet Feeding Schedule",
            nutritionStyle: "pet",
            snapshotLabels: {
                card1: "Pet Wellness",
                card2: "Feeding Log",
                card3: "Walks & Play",
                card4: "Vet & Weight"
            }
        }
    };

    const base = metaMap[tier] || metaMap.adult;
    return {
        ...base,
        ageMonths,
        ageYears,
        friendlyAge: formatFriendlyAge(profile?.dob),
        isPregnant,
        isPet
    };
}

export function resolveProfileTrackers(profile) {
    const stage = resolveLifeStage(profile);
    const list = Array.isArray(profile?.enabledModules) ? profile.enabledModules : [];
    const stages = Array.isArray(profile?.lifeStages) ? profile.lifeStages : [];
    const hasCustom = list.length > 0;
    const hasAny = (keys) => !hasCustom || keys.some((k) => list.includes(k));
    const hasExplicit = (keys) => keys.some((k) => list.includes(k));

    // Health Hub 4 Subtabs
    const showDaily = hasAny(["health_wellness", "baby_sleep", "care_routines", "care_coordination", "pregnancy_tracker", "elder_mobility", "calm_space"]);
    const showNutrition = hasAny(["meal_planning", "toddler_meals", "baby_feeding", "medications", "health_wellness", "pregnancy_tracker", "pet_feeding"]);
    const showMilestones = hasAny(["baby_milestones", "baby_vaccines", "health_appointments", "health_records", "health_wellness", "pregnancy_tracker", "pet_vet"]);
    const showActivity = hasAny(["health_fitness", "elder_mobility", "health_appointments", "health_records", "health_wellness", "pregnancy_tracker", "pet_vet", "calm_space"]);

    const showMeds = hasAny(["medications", "pet_meds", "pregnancy_tracker", "pillbox_4time"])
        || (Array.isArray(profile?.medications) && profile.medications.length > 0);

    // Baby & Early Childhood Studios
    const babyFeeding = hasCustom
        ? hasExplicit(["baby_feeding"])
        : stage.tier === "baby";
    const babyDiapers = hasCustom
        ? hasExplicit(["baby_diapers"])
        : (stage.tier === "baby" || stage.tier === "toddler");
    const babySleep = hasCustom
        ? hasExplicit(["baby_sleep"])
        : (stage.tier === "baby" || stage.tier === "toddler");
    const toddlerPotty = hasCustom
        ? hasExplicit(["toddler_potty"])
        : stage.tier === "toddler";
    const allergenWatch = hasCustom
        ? hasExplicit(["allergen_watch"])
        : (stage.tier === "baby" || stage.tier === "toddler");

    const showNaps = babySleep || stage.showNaps || hasExplicit(["care_routines"]);
    const showPillbox = hasExplicit(["pillbox_4time"]);
    const showPregnancy = stage.isPregnant;
    const showMobility = stage.tier === "senior" || hasExplicit(["elder_mobility"]);
    const hasBabyCare = babyFeeding || babyDiapers || babySleep || toddlerPotty || allergenWatch || hasExplicit(["baby_milestones"]);

    // Pet Care Studios
    const petFeeding = hasCustom ? hasExplicit(["pet_feeding"]) : stage.isPet;
    const petVet = hasCustom ? hasExplicit(["pet_vet"]) : stage.isPet;
    const petMeds = hasCustom ? hasExplicit(["pet_meds"]) : stage.isPet;
    const petGrooming = hasCustom ? hasExplicit(["pet_grooming"]) : stage.isPet;
    const hasPetCare = stage.isPet || petFeeding || petVet || petMeds || petGrooming;

    // Cross-App Modules (Split School/Child Dev & Work)
    const hasHealth = hasCustom ? hasExplicit(HEALTH_TRACKER_IDS) : true;
    const hasMeals = hasCustom ? hasExplicit(MEALS_TRACKER_IDS) : !stage.isPet;
    const hasSchool = hasCustom
        ? (hasExplicit(SCHOOL_TRACKER_IDS) || Boolean(profile?.schoolLevel || profile?.schoolGrade))
        : !["pet", "senior"].includes(stage.tier);
    const hasWork = hasCustom
        ? hasExplicit(WORK_TRACKER_IDS)
        : (!["baby", "toddler", "kid", "pet"].includes(stage.tier) && !stages.includes("retired"));
    const hasSchoolWork = hasSchool || hasWork;

    const hasMoney = hasCustom
        ? hasExplicit(MONEY_TRACKER_IDS)
        : !["baby", "toddler", "kid", "pet"].includes(stage.tier);
    const allowanceOnly = hasCustom
        ? (hasExplicit(["allowance_budget"]) && !hasExplicit(["finance_budget"]))
        : (stage.tier === "kid" || stage.tier === "teen");
    const hasHousehold = hasCustom
        ? hasExplicit(HOUSEHOLD_TRACKER_IDS)
        : !["baby", "pet"].includes(stage.tier);
    const hasGoals = hasCustom
        ? hasExplicit(GOALS_TRACKER_IDS)
        : !["baby", "toddler", "pet"].includes(stage.tier);

    const enabledTabs = [showDaily, showNutrition, showMilestones, showActivity].filter(Boolean).length;

    return {
        stage,
        hasCustom,
        daily: enabledTabs === 0 ? true : showDaily,
        nutrition: enabledTabs === 0 ? true : showNutrition,
        milestones: enabledTabs === 0 ? true : showMilestones,
        activity: enabledTabs === 0 ? true : showActivity,
        hiddenTabCount: enabledTabs === 0 ? 0 : 4 - enabledTabs,
        meds: showMeds,
        naps: showNaps,
        babyFeeding,
        babyDiapers,
        babySleep,
        toddlerPotty,
        allergenWatch,
        hasBabyCare,
        petFeeding,
        petVet,
        petMeds,
        petGrooming,
        hasPetCare,
        hasHealth,
        hasMeals,
        hasSchool,
        hasWork,
        hasSchoolWork,
        hasMoney,
        allowanceOnly,
        hasHousehold,
        hasGoals,
        hasTravelHobbies: hasCustom ? hasExplicit(["travel_hobbies"]) : true,
        hasReminders: hasCustom ? hasExplicit(["reminders", "health_appointments"]) : true,
        pillbox: showPillbox,
        pregnancy: showPregnancy,
        mobility: showMobility
    };
}

export function hasBabyCareEnabled(profile) {
    if (!profile) return false;
    return Boolean(resolveProfileTrackers(profile).hasBabyCare);
}

export function hasPetCareEnabled(profile) {
    if (!profile) return false;
    return Boolean(resolveProfileTrackers(profile).hasPetCare);
}

function getScopedProfiles(profiles = [], activeProfileId = "all") {
    const list = Array.isArray(profiles) ? profiles : [];
    if (activeProfileId && activeProfileId !== "all") {
        const focused = list.find((p) => p.id === activeProfileId);
        if (focused) return [focused];
    }
    return list;
}

export function shouldShowBabyCareNav(profiles = [], activeProfileId = "all") {
    const scoped = getScopedProfiles(profiles, activeProfileId);
    if (scoped.length === 0) return false;
    return scoped.some((p) => hasBabyCareEnabled(p));
}

export function shouldShowPetCareNav(profiles = [], activeProfileId = "all") {
    const scoped = getScopedProfiles(profiles, activeProfileId);
    if (scoped.length === 0) return false;
    return scoped.some((p) => hasPetCareEnabled(p));
}

export function shouldShowNavView(viewId, profiles = [], activeProfileId = "all") {
    if (["home", "my-day", "calendar", "people", "notes", "more"].includes(viewId)) {
        return true;
    }

    const scoped = getScopedProfiles(profiles, activeProfileId);

    if (viewId === "baby-care") {
        return scoped.some((p) => hasBabyCareEnabled(p));
    }
    if (viewId === "pet-care") {
        return scoped.some((p) => hasPetCareEnabled(p));
    }

    // For a brand-new household with no profiles yet, show standard modules
    if (scoped.length === 0) return true;

    if (viewId === "health") {
        return scoped.some((p) => resolveProfileTrackers(p).hasHealth);
    }
    if (viewId === "meals") {
        return scoped.some((p) => resolveProfileTrackers(p).hasMeals);
    }
    if (viewId === "school") {
        return scoped.some((p) => resolveProfileTrackers(p).hasSchool);
    }
    if (viewId === "work") {
        return scoped.some((p) => resolveProfileTrackers(p).hasWork);
    }
    if (viewId === "school-work") {
        return scoped.some((p) => resolveProfileTrackers(p).hasSchoolWork);
    }
    if (viewId === "money") {
        return scoped.some((p) => resolveProfileTrackers(p).hasMoney);
    }
    if (viewId === "household") {
        return scoped.some((p) => resolveProfileTrackers(p).hasHousehold);
    }
    if (viewId === "goals") {
        return scoped.some((p) => resolveProfileTrackers(p).hasGoals);
    }
    return true;
}

export function resolveSchoolTrackers(profiles = [], activeProfileId = "all") {
    const scoped = getScopedProfiles(profiles, activeProfileId);
    if (scoped.length === 0) {
        return { development: true, assignments: true, schedule: true, grades: true, study: true, reading: true, hiddenTabCount: 0 };
    }

    let anyCustom = false;
    let development = false;
    let assignments = false;
    let schedule = false;
    let grades = false;
    let study = false;

    scoped.forEach((p) => {
        const mods = Array.isArray(p?.enabledModules) ? p.enabledModules : [];
        if (mods.length === 0) {
            development = assignments = schedule = grades = study = true;
            return;
        }
        anyCustom = true;
        const has = (ids) => ids.some((id) => mods.includes(id));
        if (has(["child_development", "baby_milestones", "toddler_learning", "reading", "school_homework", "school_grades"])) development = true;
        if (has(["school_homework", "school_exams", "toddler_learning"])) assignments = true;
        if (has(["school_calendar", "extracurriculars", "toddler_learning"])) schedule = true;
        if (has(["school_grades", "toddler_learning"])) grades = true;
        if (has(["school_exams", "school_homework", "toddler_learning", "child_development", "reading"])) study = true;
    });

    if (!anyCustom || (!development && !assignments && !schedule && !grades && !study)) {
        return { development: true, assignments: true, schedule: true, grades: true, study: true, reading: true, hiddenTabCount: 0 };
    }

    const visibleCount = [development, assignments, schedule, grades, study].filter(Boolean).length;
    return {
        development,
        assignments,
        schedule,
        grades,
        study,
        reading: development,
        hiddenTabCount: 5 - visibleCount
    };
}

export function resolveSchoolWorkTrackers(profiles = [], activeProfileId = "all") {
    const s = resolveSchoolTrackers(profiles, activeProfileId);
    return {
        development: s.development,
        assignments: s.assignments,
        schedule: s.schedule,
        grades: s.grades || s.development,
        study: s.study,
        hiddenTabCount: s.hiddenTabCount,
        isWorkOnly: false
    };
}

export function resolveHomeManagerTrackers(profiles = [], activeProfileId = "all") {
    const scoped = getScopedProfiles(profiles, activeProfileId);
    if (scoped.length === 0) {
        return { chores: true, maintenance: true, appliances: true, docs: true, hiddenTabCount: 0, isChoresOnly: false };
    }

    let anyCustom = false;
    let hasChores = false;
    let hasFullHome = false;

    scoped.forEach((p) => {
        const mods = Array.isArray(p?.enabledModules) ? p.enabledModules : [];
        if (mods.length === 0) {
            hasChores = true;
            hasFullHome = true;
            return;
        }
        anyCustom = true;
        if (mods.includes("chores")) hasChores = true;
        if (mods.includes("household_chores") || mods.includes("family_coordination")) hasFullHome = true;
    });

    if (!anyCustom || hasFullHome || (!hasChores && !hasFullHome)) {
        return { chores: true, maintenance: true, appliances: true, docs: true, hiddenTabCount: 0, isChoresOnly: false };
    }

    return { chores: true, maintenance: false, appliances: false, docs: false, hiddenTabCount: 3, isChoresOnly: true };
}

export function resolveGoalsTrackers(profiles = [], activeProfileId = "all") {
    const scoped = getScopedProfiles(profiles, activeProfileId);
    if (scoped.length === 0) {
        return { habits: true, goals: true, hiddenTabCount: 0 };
    }

    let anyCustom = false;
    let habits = false;
    let goals = false;

    scoped.forEach((p) => {
        const mods = Array.isArray(p?.enabledModules) ? p.enabledModules : [];
        if (mods.length === 0) {
            habits = true;
            goals = true;
            return;
        }
        anyCustom = true;
        if (mods.includes("habits")) habits = true;
        if (mods.includes("personal_goals")) goals = true;
    });

    if (!anyCustom || (!habits && !goals)) {
        return { habits: true, goals: true, hiddenTabCount: 0 };
    }

    const visibleCount = [habits, goals].filter(Boolean).length;
    return { habits, goals, hiddenTabCount: 2 - visibleCount };
}

export function resolvePetCareTrackers(profile) {
    const flags = resolveProfileTrackers(profile);
    return {
        feeding: flags.petFeeding,
        vet: flags.petVet,
        meds: flags.petMeds,
        grooming: flags.petGrooming,
        hasAny: flags.hasPetCare
    };
}

export function getProfileQuickJumps(profile) {
    if (!profile) return [];
    const flags = resolveProfileTrackers(profile);
    const jumps = [];

    if (flags.hasBabyCare) jumps.push({ view: "baby-care", label: "Baby Care", icon: "🍼" });
    if (flags.hasPetCare)  jumps.push({ view: "pet-care",  label: "Pet Care",  icon: "🐾" });
    if (flags.hasHealth)   jumps.push({ view: "health",    label: "Health",    icon: "💖" });
    if (flags.hasSchool)   jumps.push({ view: "school",    label: "School",    icon: "🎒" });
    if (flags.hasWork)     jumps.push({ view: "work",      label: "Work",      icon: "💼" });
    if (flags.hasMoney)    jumps.push({ view: "money",     label: flags.allowanceOnly ? "Allowance" : "Money", icon: flags.allowanceOnly ? "🪙" : "🐷" });
    if (flags.hasGoals)    jumps.push({ view: "goals",     label: "Goals",     icon: "🌟" });

    return jumps.slice(0, 3);
}

export function getProfileMealMode(plan = {}, profile = null) {
    return profile && profile.id ? "personal" : "family";
}

export function resolveMealPlanSlot(plan = {}, slotKey, dayKey, profile = null) {
    const sharedMeal = String(plan?.[slotKey]?.[dayKey] || "").trim();

    if (!profile || !profile.id) {
        return {
            mealName: sharedMeal,
            sharedMeal,
            source: sharedMeal ? "family" : "empty",
            isOverride: false,
            isSkipped: false,
            mode: "family"
        };
    }

    const rawMemberVal = plan?.memberPlans?.[profile.id]?.[slotKey]?.[dayKey];
    const cleanVal = (typeof rawMemberVal === "string" && rawMemberVal !== "__SKIP__")
        ? rawMemberVal.trim()
        : "";

    if (!cleanVal) {
        return {
            mealName: "",
            sharedMeal,
            source: "empty",
            isOverride: false,
            isSkipped: false,
            mode: "personal"
        };
    }

    const explicitSource = plan?.memberPlanSources?.[profile.id]?.[slotKey]?.[dayKey];
    const matchesFamily = explicitSource === "family"
        || (Boolean(sharedMeal) && cleanVal.toLowerCase() === sharedMeal.toLowerCase());

    return {
        mealName: cleanVal,
        sharedMeal,
        source: matchesFamily ? "family" : "personal",
        isOverride: !matchesFamily,
        isSkipped: false,
        mode: "personal"
    };
}

export function getSlotFamilyBreakdown(plan = {}, slotKey, dayKey, profiles = []) {
    const sharedMeal = String(plan?.[slotKey]?.[dayKey] || "").trim();
    const overrides = [];
    const joiningFamily = [];

    (profiles || []).forEach((p) => {
        if (!p || !p.id) return;
        const resolved = resolveMealPlanSlot(plan, slotKey, dayKey, p);
        if (resolved.source === "family" && resolved.mealName) {
            joiningFamily.push(p);
        } else if (resolved.source === "personal" && resolved.mealName) {
            overrides.push({ profile: p, mealName: resolved.mealName, isSkipped: false });
        }
    });

    return { sharedMeal, overrides, joiningFamily };
}

export function buildMemberMealPatch(plan = {}, profileId, slotKey, dayKey, mealValue, sourceTag = "") {
    const existingMemberPlans = plan?.memberPlans || {};
    const existingProfilePlan = existingMemberPlans[profileId] || {};
    const existingSlot = existingProfilePlan[slotKey] || {};

    const existingSources = plan?.memberPlanSources || {};
    const existingProfileSources = existingSources[profileId] || {};
    const existingSlotSources = existingProfileSources[slotKey] || {};

    return {
        memberPlans: {
            ...existingMemberPlans,
            [profileId]: {
                ...existingProfilePlan,
                [slotKey]: {
                    ...existingSlot,
                    [dayKey]: mealValue
                }
            }
        },
        memberPlanSources: {
            ...existingSources,
            [profileId]: {
                ...existingProfileSources,
                [slotKey]: {
                    ...existingSlotSources,
                    [dayKey]: mealValue ? (sourceTag || "personal") : ""
                }
            }
        }
    };
}

export function checkFoodSafetyForProfile(mealName, profile) {
    const warnings = [];
    const text = String(mealName || "").trim().toLowerCase();
    if (!text || !profile) return warnings;

    const allergies = Array.isArray(profile.allergies) ? profile.allergies : [];
    allergies.forEach((allergy) => {
        const clean = String(allergy || "").trim();
        if (clean && text.includes(clean.toLowerCase())) {
            warnings.push({
                severity: "danger",
                icon: "⚠️",
                label: `Allergy Alert: ${clean}`
            });
        }
    });

    const stage = resolveLifeStage(profile);

    if (stage.tier === "baby") {
        if (/\bhoney\b/.test(text)) {
            warnings.push({
                severity: "danger",
                icon: "🍯",
                label: "Avoid honey under 12 mos (AAP safety)"
            });
        }
        if (/\b(whole milk|cow'?s? milk|glass of milk)\b/.test(text) && !/\b(yogurt|cheese|oat|almond|breast)\b/.test(text)) {
            warnings.push({
                severity: "warn",
                icon: "🥛",
                label: "Wait until 12 mos for cow's milk as a main drink"
            });
        }
    }

    if (stage.tier === "baby" || stage.tier === "toddler") {
        if (/\b(popcorn|whole nut|peanuts|almonds|walnuts|cashews|hot dog|hotdog|marshmallow|hard candy)\b/.test(text) && !/\b(butter|powder|thinned|chopped|ground)\b/.test(text)) {
            warnings.push({
                severity: "warn",
                icon: "🛡️",
                label: "Choking prep: avoid whole nuts/popcorn; finely chop or thin nut butter under age 4"
            });
        }
        if (/\b(grape|grapes|cherry tomato|cherry tomatoes|blueberry|blueberries)\b/.test(text) && !/\b(quarter|quartered|mash|mashed|puree|pureed|smash)\b/.test(text)) {
            warnings.push({
                severity: "info",
                icon: "✂️",
                label: "Safety tip: quarter grapes/berries lengthwise under age 4"
            });
        }
    }

    if (stage.isPregnant) {
        if (/\b(raw sushi|sashimi|unpasteurized|raw oyster|tartare|swordfish|king mackerel|alcohol|wine|beer)\b/.test(text)) {
            warnings.push({
                severity: "warn",
                icon: "🤰",
                label: "Prenatal caution: check pasteurization / low-mercury & fully cooked prep"
            });
        }
    }

    return warnings;
}

export function renderFoodSafetyBadgesHtml(mealName, profile) {
    const warnings = checkFoodSafetyForProfile(mealName, profile);
    if (warnings.length === 0) return "";
    return `
        <div class="flex flex-wrap gap-1 mt-1">
            ${warnings.map((w) => {
                const cls = w.severity === "danger"
                    ? "bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-400/50"
                    : w.severity === "warn"
                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50"
                        : "bg-sky-500/18 text-sky-700 dark:text-sky-300 border-sky-400/45";
                return `<span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${cls}">${w.icon} ${escapeHtml(w.label)}</span>`;
            }).join("")}
        </div>
    `;
}

export function ozToMl(oz) {
    return Math.round((Number(oz) || 0) * 29.5735);
}

export function mlToOz(ml) {
    return Math.round(((Number(ml) || 0) / 29.5735) * 10) / 10;
}

export function formatMilkVolume(oz, unit = "oz") {
    const val = Math.max(0, Number(oz) || 0);
    if (unit === "mL" || unit === "ml") {
        return `${ozToMl(val)} mL`;
    }
    const clean = Math.round(val * 10) / 10;
    return `${clean} oz`;
}

export function getDailyMilkTargetOz(profile) {
    const months = getAgeInMonths(profile?.dob);
    if (months === null) return 24;
    if (months < 2)  return 24;
    if (months < 6)  return 28;
    if (months < 9)  return 26;
    if (months < 12) return 22;
    if (months < 24) return 16;
    return 12;
}

export function computeBabyFeedsNutrition(feedLogs = []) {
    const list = Array.isArray(feedLogs) ? feedLogs : [];
    let totalOz = 0;
    let bottleCount = 0;
    let nursingCount = 0;
    let nursingMins = 0;
    let formulaOz = 0;
    let breastMilkOz = 0;

    list.forEach((f) => {
        if (!f || f.feedType === "pumping") return;
        if (f.feedType === "nursing") {
            nursingCount += 1;
            const mins = Math.max(1, Number(f.durationMins) || 10);
            nursingMins += mins;
            const estOz = Math.min(6, Math.max(1.5, Math.round(mins * 0.28 * 10) / 10));
            totalOz += estOz;
            breastMilkOz += estOz;
        } else {
            bottleCount += 1;
            const oz = Number(f.volumeOz) || (Number(f.volumeMl) ? mlToOz(f.volumeMl) : 0);
            totalOz += oz;
            if (String(f.milkKind || "").toLowerCase().includes("formula")) {
                formulaOz += oz;
            } else {
                breastMilkOz += oz;
            }
        }
    });

    totalOz = Math.round(totalOz * 10) / 10;
    const calories = Math.round(totalOz * 20);
    const scale = totalOz / 6;

    return {
        feedCount: bottleCount + nursingCount,
        bottleCount,
        nursingCount,
        nursingMins,
        totalOz,
        totalMl: ozToMl(totalOz),
        formulaOz: Math.round(formulaOz * 10) / 10,
        breastMilkOz: Math.round(breastMilkOz * 10) / 10,
        calories,
        hydrationEquivalent: Math.round(totalOz / 4),
        nutrients: {
            iron:    Math.round(((formulaOz / 6) * 1.1 + (breastMilkOz / 6) * 0.45) * 10) / 10,
            calcium: Math.round(scale * 1.35 * 10) / 10,
            folate:  Math.round(scale * 0.9 * 10) / 10,
            fiber:   0,
            protein: Math.round(scale * 1.15 * 10) / 10,
            carbs:   Math.round(scale * 1.3 * 10) / 10
        }
    };
}

export function getWakeWindowMins(profile) {
    const months = getAgeInMonths(profile?.dob);
    if (months === null) return 150;
    if (months < 2)  return 60;
    if (months < 4)  return 95;
    if (months < 6)  return 130;
    if (months < 9)  return 165;
    if (months < 12) return 210;
    if (months < 18) return 270;
    if (months < 36) return 330;
    return 360;
}

export function computeNextNapEstimate(lastWakeHHMM, profile) {
    const windowMins = getWakeWindowMins(profile);
    if (!lastWakeHHMM || !String(lastWakeHHMM).includes(":")) {
        return { windowMins, awakeMins: null, nextNapHHMM: "", statusLabel: `Typical wake window: ${Math.round(windowMins / 60 * 10) / 10}h` };
    }
    const [h, m] = String(lastWakeHHMM).split(":").map(Number);
    const now = new Date();
    const wakeDt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (wakeDt > now) wakeDt.setDate(wakeDt.getDate() - 1);

    const awakeMins = Math.max(0, Math.round((now.getTime() - wakeDt.getTime()) / 60000));
    const nextDt = new Date(wakeDt.getTime() + windowMins * 60000);
    const nextNapHHMM = `${String(nextDt.getHours()).padStart(2, "0")}:${String(nextDt.getMinutes()).padStart(2, "0")}`;
    const minsUntil = Math.round((nextDt.getTime() - now.getTime()) / 60000);

    let statusLabel = "";
    if (minsUntil <= 0) statusLabel = "Cozy SweetSpot now ✨";
    else if (minsUntil <= 25) statusLabel = `SweetSpot in ${minsUntil}m`;
    else {
        const hrs = Math.floor(minsUntil / 60);
        const rem = minsUntil % 60;
        statusLabel = `Next cozy nap in ${hrs > 0 ? `${hrs}h ` : ""}${rem}m`;
    }

    return { windowMins, awakeMins, nextNapHHMM, minsUntil, statusLabel };
}

function toLocalISODate(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function computeBreastMilkExpiry(pumpedAtIso, storage = "Fridge", milkState = "fresh", thawedAtIso = "") {
    const now = Date.now();
    const baseIso = (milkState === "thawed" && thawedAtIso) ? thawedAtIso : (pumpedAtIso || new Date().toISOString());
    const baseMs = Date.parse(baseIso) || now;

    let ttlMs = 96 * 3600000;
    let ruleLabel = "4-day Fridge (CDC)";
    let maxExpiryDate = "";

    if (milkState === "thawed") {
        ttlMs = 24 * 3600000;
        ruleLabel = "24-hr Thawed • Never Refreeze";
    } else if (storage === "Counter") {
        ttlMs = 4 * 3600000;
        ruleLabel = "4-hr Counter (CDC)";
    } else if (storage === "Freezer") {
        ttlMs = 180 * 86400000;
        ruleLabel = "6-mo Best / 12-mo Max Freezer";
        maxExpiryDate = toLocalISODate(new Date(baseMs + 365 * 86400000));
    } else {
        ttlMs = 96 * 3600000;
        ruleLabel = "4-day Fridge (CDC)";
    }

    const expMs = baseMs + ttlMs;
    const expDateObj = new Date(expMs);
    const diffMs = expMs - now;
    const hoursLeft = Math.round((diffMs / 3600000) * 10) / 10;
    const daysLeft = Math.floor(diffMs / 86400000);
    const isExpired = diffMs <= 0;
    const isUrgent = !isExpired && (
        (storage === "Counter" && hoursLeft <= 1.5)
        || (milkState === "thawed" && hoursLeft <= 6)
        || (storage === "Fridge" && hoursLeft <= 24)
        || (storage === "Freezer" && daysLeft <= 14)
    );

    let countdownLabel = "";
    if (isExpired) {
        countdownLabel = "Expired — Discard";
    } else if (hoursLeft < 48) {
        const hrs = Math.floor(hoursLeft);
        const mins = Math.max(0, Math.round((hoursLeft - hrs) * 60));
        countdownLabel = hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
    } else {
        countdownLabel = `${daysLeft}d left`;
    }

    return {
        expiryIso: expDateObj.toISOString(),
        expiryDate: toLocalISODate(expDateObj),
        maxExpiryDate,
        ruleLabel,
        hoursLeft,
        daysLeft,
        isExpired,
        isUrgent,
        countdownLabel
    };
}

export function formatBreastMilkTitle({
    pumpedAtIso,
    volumeOz,
    unit = "oz",
    batchCount = 1,
    bagIndex = 0,
    bagTotal = 0
} = {}) {
    const dt = new Date(pumpedAtIso || Date.now());
    const datePart = dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const timePart = dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const volText = formatMilkVolume(volumeOz, unit);

    if (bagTotal > 1 && bagIndex > 0) {
        return `Breast Milk Bag ${bagIndex}/${bagTotal} • ${datePart} (${volText})`;
    }
    if (batchCount > 1) {
        return `Combined Breast Milk (${batchCount} batches • ${volText})`;
    }
    return `Breast Milk • ${datePart}, ${timePart} (${volText})`;
}

export function evaluateMilkCombineBatch(items = []) {
    const list = (items || []).filter(Boolean);
    if (list.length < 2) {
        return { valid: false, reason: "Select 2 or more breast milk batches to combine." };
    }

    const now = Date.now();
    let oldestMs = Infinity;
    let oldestPumpedAt = "";
    let totalOz = 0;
    const recentBatches = [];

    for (const item of list) {
        if (item.milkState === "thawed") {
            return { valid: false, reason: `Cannot combine "${item.name}" — thawed breast milk should never be mixed with fresh batches.` };
        }
        if (item.storage === "Freezer" || item.milkState === "frozen") {
            return { valid: false, reason: `Cannot combine frozen batch "${item.name}" — only chilled Fridge/Counter fresh batches can be combined.` };
        }
        const pIso = item.pumpedAt || (item.boughtDate ? `${item.boughtDate}T12:00:00` : new Date().toISOString());
        const exp = computeBreastMilkExpiry(pIso, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt);
        if (exp.isExpired) {
            return { valid: false, reason: `"${item.name}" is past its CDC safety window and cannot be combined.` };
        }
        const pMs = Date.parse(pIso) || now;
        if (pMs < oldestMs) {
            oldestMs = pMs;
            oldestPumpedAt = pIso;
        }
        if ((now - pMs) < 2 * 3600000) {
            recentBatches.push(item);
        }
        const oz = Number(item.volumeOz) || Number(item.quantity) || 0;
        totalOz += oz;
    }

    totalOz = Math.round(totalOz * 10) / 10;
    const oldestDt = new Date(oldestPumpedAt);
    const oldestLabel = oldestDt.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const fridgeExpiry = computeBreastMilkExpiry(oldestPumpedAt, "Fridge", "fresh");
    const freezerExpiry = computeBreastMilkExpiry(oldestPumpedAt, "Freezer", "fresh");

    if (fridgeExpiry.isExpired) {
        return { valid: false, reason: "The oldest selected batch is already past the 4-day refrigerator window." };
    }

    return {
        valid: true,
        reason: "",
        totalOz,
        oldestPumpedAt,
        oldestLabel,
        needsCoolFirstWarning: recentBatches.length > 0,
        recentBatches,
        fridgeExpiry,
        freezerExpiry
    };
}

export function splitMilkIntoBags(totalOz, bagSizeOz = 4) {
    const total = Math.round((Number(totalOz) || 0) * 10) / 10;
    const size = Math.max(1, Math.round((Number(bagSizeOz) || 4) * 10) / 10);
    if (total <= 0) return [];
    if (total <= size) return [total];

    const bags = [];
    let rem = total;
    while (rem > 0.05) {
        if (rem >= size) {
            bags.push(size);
            rem = Math.round((rem - size) * 10) / 10;
        } else {
            if (rem < 0.5 && bags.length > 0) {
                bags[bags.length - 1] = Math.round((bags[bags.length - 1] + rem) * 10) / 10;
            } else {
                bags.push(rem);
            }
            rem = 0;
        }
    }
    return bags;
}

export function getActivitiesForStage(stageTier, defaultActivities = {}) {
    if (stageTier === "baby") return STAGE_ACTIVITIES.baby;
    if (stageTier === "toddler") return STAGE_ACTIVITIES.toddler;
    if (stageTier === "kid") return STAGE_ACTIVITIES.kid;
    if (stageTier === "senior") return STAGE_ACTIVITIES.senior;
    return defaultActivities;
}

export function getMealCatalogForStage(stageTier, defaultCatalog = []) {
    if (stageTier === "baby") return [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];
    if (stageTier === "toddler") return [...LITTLE_MENU_CATALOG.toddler, ...defaultCatalog];
    return defaultCatalog;
}

export function getGoalTemplatesForStage(stageTier) {
    return STAGE_GOAL_TEMPLATES[stageTier] || STAGE_GOAL_TEMPLATES.adult;
}
