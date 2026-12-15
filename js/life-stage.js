import { escapeHtml } from "./state.js";

export const TOP_9_ALLERGENS = [
    { id: "peanut",    label: "Peanut",      icon: "🥜", tip: "Serve thinned smooth peanut butter or powder—never whole nuts." },
    { id: "egg",       label: "Egg",         icon: "🥚", tip: "Serve well-cooked, mashed, or scrambled." },
    { id: "dairy",     label: "Dairy",       icon: "🥛", tip: "Plain whole-milk yogurt or soft cheese (wait until 12m for milk as main drink)." },
    { id: "wheat",     label: "Wheat",       icon: "🌾", tip: "Soft oatmeal, well-cooked pasta, or soft toast strips." },
    { id: "soy",       label: "Soy",         icon: "🫘", tip: "Soft steamed tofu cubes or plain soy yogurt." },
    { id: "tree_nut",  label: "Tree Nuts",   icon: "🌰", tip: "Thinned almond/cashew butter mixed into puree or yogurt." },
    { id: "fish",      label: "Fish",        icon: "🐟", tip: "Fully cooked, boneless, softly flaked (e.g., salmon or cod)." },
    { id: "shellfish", label: "Shellfish",   icon: "🦐", tip: "Fully cooked and finely minced." },
    { id: "sesame",    label: "Sesame",      icon: "🫓", tip: "Thinned tahini stirred into hummus or purees." }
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
        outdoor_play: { label: "Outdoor Play",      icon: "⚽", calPerMin: 0 },
        biking:       { label: "Biking / Scooter",  icon: "🚲", calPerMin: 0 },
        swimming:     { label: "Swimming",          icon: "🏊", calPerMin: 0 },
        sports:       { label: "Sports Practice",   icon: "🏀", calPerMin: 0 },
        dance_gym:    { label: "Dance / Gymnastics",icon: "🤸", calPerMin: 0 },
        family_walk:  { label: "Family Walk",       icon: "🚶", calPerMin: 0 }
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
        { name: "Mini Banana Oat Pancakes & Sliced Berries", category: "breakfast", calories: 220, nutrients: { iron: 2, calcium: 2, folate: 2, fiber: 3, protein: 3, carbs: 4 } },
        { name: "Cheesy Scrambled Eggs & Soft Toast Strips", category: "breakfast", calories: 240, nutrients: { iron: 2, calcium: 3, folate: 2, fiber: 2, protein: 4, carbs: 3 } },
        { name: "Apple Slices (Thin) & Thinned Almond Butter", category: "snack",   calories: 150, nutrients: { iron: 1, calcium: 2, folate: 1, fiber: 3, protein: 2, carbs: 3 } },
        { name: "Whole-Milk Yogurt Cup & Soft Blueberries",  category: "snack",     calories: 140, nutrients: { iron: 1, calcium: 4, folate: 1, fiber: 2, protein: 3, carbs: 3 } },
        { name: "Soft Turkey & Avocado Pinwheels + Quartered Grapes", category: "lunch", calories: 280, nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 4, carbs: 3 } },
        { name: "Mini Mac & Cheese with Steamed Broccoli Trees", category: "lunch", calories: 290, nutrients: { iron: 2, calcium: 4, folate: 3, fiber: 3, protein: 3, carbs: 4 } },
        { name: "Baked Salmon Bites, Rice & Sweet Peas",     category: "dinner",    calories: 310, nutrients: { iron: 3, calcium: 2, folate: 3, fiber: 3, protein: 5, carbs: 4 } },
        { name: "Mild Chicken Meatballs, Pasta & Squash",    category: "dinner",    calories: 320, nutrients: { iron: 3, calcium: 2, folate: 2, fiber: 3, protein: 4, carbs: 4 } }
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
        { title: "60-Min Sport / Movement",    category: "movement",  unit: "days",    targetValue: 5, details: "Mix cardio, sports, and strength sessions." },
        { title: "8–10h Recharge Sleep",       category: "sleep",     unit: "nights",  targetValue: 7, details: "Screens off early for sharp energy." },
        { title: "Hydration Streak",           category: "hydration", unit: "days",    targetValue: 7, details: "Hit daily water target all week." },
        { title: "Balanced Protein & Greens",  category: "nutrition", unit: "meals",   targetValue: 10, details: "Fuel growth, study, and sports recovery." }
    ],
    adult: [
        { title: "Walk 8,000 Steps Daily",     category: "movement",  unit: "days",     targetValue: 7,  details: "Keep a joyful daily walking rhythm all week." },
        { title: "Hydration Hero (8 Glasses)", category: "hydration", unit: "days",     targetValue: 7,  details: "Hit daily hydration goal every day this week." },
        { title: "Restful 8-Hour Sleep",       category: "sleep",     unit: "nights",   targetValue: 7,  details: "Unwind gently and get 7.5–8+ hours of sleep." },
        { title: "3 Active Workouts / Week",   category: "movement",  unit: "sessions", targetValue: 3,  details: "Complete 3 energizing movement sessions." }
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

export function resolveLifeStage(profile) {
    const enabled = Array.isArray(profile?.enabledModules) ? profile.enabledModules : [];
    const stages = Array.isArray(profile?.lifeStages) ? profile.lifeStages : [];
    const role = String(profile?.role || "").toLowerCase();

    const isPet = role === "pet" || stages.includes("pet") || enabled.includes("pet_feeding") || enabled.includes("pet_vet");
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
    } else if (stages.includes("baby") || stages.includes("infant") || enabled.includes("baby_feeding") || enabled.includes("baby_sleep")) {
        tier = "baby";
    } else if (stages.includes("toddler") || enabled.includes("toddler_meals")) {
        tier = "toddler";
    } else if (stages.includes("teen")) {
        tier = "teen";
    } else if (stages.includes("child") || role === "child") {
        tier = "kid";
    } else if (stages.includes("senior") || stages.includes("older_adult") || enabled.includes("elder_mobility")) {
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
            defaultIndependentMeals: true,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: true,
            maxNaps: 3,
            showCaregiverCard: true,
            showAllergenWatch: true,
            showPillbox: false,
            showVitalsFirst: false,
            sleepGoal: { min: 12, max: 16, label: "12–16 hrs (incl. naps)" },
            hydrationUnit: "feeds / oz",
            hydrationIcon: "🍼",
            activityTitle: "Tummy Time & Sensory Play",
            activityGoalMins: 30,
            activityGoalType: "daily",
            activityGoalLabel: "30m daily tummy & play",
            mealSectionTitle: "Little Menu & First Purees",
            nutritionStyle: "growth",
            snapshotLabels: {
                card1: "Cozy Readiness",
                card2: "Little Nourishment",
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
            defaultIndependentMeals: true,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: true,
            maxNaps: 2,
            showCaregiverCard: true,
            showAllergenWatch: true,
            showPillbox: false,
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
            defaultIndependentMeals: false,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: false,
            maxNaps: 0,
            showCaregiverCard: false,
            showAllergenWatch: false,
            showPillbox: false,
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
            defaultIndependentMeals: false,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: false,
            maxNaps: 0,
            showCaregiverCard: false,
            showAllergenWatch: false,
            showPillbox: false,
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
            defaultIndependentMeals: false,
            showCalorieDeficit: !isPregnant,
            showCalorieBurn: !isPregnant,
            showNaps: isPregnant,
            maxNaps: isPregnant ? 1 : 0,
            showCaregiverCard: false,
            showAllergenWatch: false,
            showPillbox: false,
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
            defaultIndependentMeals: false,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: true,
            maxNaps: 1,
            showCaregiverCard: true,
            showAllergenWatch: false,
            showPillbox: true,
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
            defaultIndependentMeals: true,
            showCalorieDeficit: false,
            showCalorieBurn: false,
            showNaps: false,
            maxNaps: 0,
            showCaregiverCard: true,
            showAllergenWatch: false,
            showPillbox: false,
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
    const hasCustom = list.length > 0;
    const hasAny = (keys) => !hasCustom || keys.some((k) => list.includes(k));
    const hasExplicit = (keys) => keys.some((k) => list.includes(k));

    const showDaily = hasAny(["health_wellness", "baby_sleep", "care_routines", "pregnancy_tracker", "elder_mobility"]);
    const showNutrition = hasAny(["meal_planning", "toddler_meals", "baby_feeding", "medications", "health_wellness", "pregnancy_tracker", "pet_feeding"]);
    const showMilestones = hasAny(["baby_milestones", "baby_vaccines", "health_appointments", "health_records", "health_wellness", "pregnancy_tracker", "pet_vet"]);
    const showActivity = hasAny(["health_fitness", "elder_mobility", "health_appointments", "health_records", "health_wellness", "pregnancy_tracker", "pet_vet"]);

    const showMeds = hasAny(["medications", "pet_meds", "pregnancy_tracker"])
        || (Array.isArray(profile?.medications) && profile.medications.length > 0);
    const showNaps = stage.showNaps || hasExplicit(["baby_sleep", "care_routines"]);
    const showAllergenWatch = stage.showAllergenWatch || hasExplicit(["baby_feeding", "toddler_meals", "allergen_watch"]);
    const showPillbox = (stage.showPillbox || hasExplicit(["elder_mobility", "pillbox_4time"])) && showMeds;
    const showDiaperFeed = stage.tier === "baby" && hasAny(["baby_feeding", "care_routines", "diaper_feed"]);
    const showPregnancy = stage.isPregnant;
    const showMobility = stage.tier === "senior" || hasExplicit(["elder_mobility"]);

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
        allergenWatch: showAllergenWatch,
        pillbox: showPillbox,
        diaperFeed: showDiaperFeed,
        pregnancy: showPregnancy,
        mobility: showMobility
    };
}

export function getProfileMealMode(plan = {}, profile = null) {
    if (!profile || !profile.id) return "family";
    const explicit = plan?.memberModes?.[profile.id];
    if (explicit === "independent" || explicit === "family") return explicit;
    const stage = resolveLifeStage(profile);
    return stage.defaultIndependentMeals ? "independent" : "family";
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

    const mode = getProfileMealMode(plan, profile);
    const memberSlotVal = plan?.memberPlans?.[profile.id]?.[slotKey]?.[dayKey];

    if (memberSlotVal === "__SKIP__") {
        return {
            mealName: "",
            sharedMeal,
            source: "skipped",
            isOverride: true,
            isSkipped: true,
            mode
        };
    }

    if (typeof memberSlotVal === "string" && memberSlotVal.trim()) {
        return {
            mealName: memberSlotVal.trim(),
            sharedMeal,
            source: "personal",
            isOverride: true,
            isSkipped: false,
            mode
        };
    }

    if (mode === "independent") {
        return {
            mealName: "",
            sharedMeal,
            source: "empty",
            isOverride: false,
            isSkipped: false,
            mode
        };
    }

    return {
        mealName: sharedMeal,
        sharedMeal,
        source: sharedMeal ? "family" : "empty",
        isOverride: false,
        isSkipped: false,
        mode
    };
}

export function getSlotFamilyBreakdown(plan = {}, slotKey, dayKey, profiles = []) {
    const sharedMeal = String(plan?.[slotKey]?.[dayKey] || "").trim();
    const overrides = [];
    const joiningFamily = [];

    (profiles || []).forEach((p) => {
        if (!p || !p.id) return;
        const resolved = resolveMealPlanSlot(plan, slotKey, dayKey, p);
        if (resolved.source === "personal") {
            overrides.push({ profile: p, mealName: resolved.mealName, isSkipped: false });
        } else if (resolved.source === "skipped") {
            overrides.push({ profile: p, mealName: "Eating out / Skipped", isSkipped: true });
        } else if (resolved.source === "family" && sharedMeal) {
            joiningFamily.push(p);
        }
    });

    return { sharedMeal, overrides, joiningFamily };
}

export function buildMemberMealPatch(plan = {}, profileId, slotKey, dayKey, mealValue) {
    const existingMemberPlans = plan?.memberPlans || {};
    const existingProfilePlan = existingMemberPlans[profileId] || {};
    const existingSlot = existingProfilePlan[slotKey] || {};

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