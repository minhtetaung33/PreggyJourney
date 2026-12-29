// ============================================================================
// NestKnot — Deterministic Rule-Based Automation, Allergy Guard & Alert Engine
// Zero AI: 100% predictable rules, lookup tables, and user-defined triggers.
// Split School & Work Routing • Child Development & PTO Search • Exact Deep-Links
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    setDoc,
    serverTimestamp,
    arrayUnion
} from "./firebase.js";

import {
    state,
    emitStateChange,
    getTodayISO,
    getDaysFromToday,
    getNextAnnualDate,
    getWeekId,
    getDayKey,
    formatCurrency,
    getProfileById
} from "./state.js";

import {
    REMINDER_TYPES,
    getRecommendedModulesForStages
} from "./data-catalog.js";

// ============================================================================
// 0. SHARED SCHOOL VS. WORK CLASSIFICATION HELPER
// ============================================================================

function isWorkSchoolWorkEntry(item) {
    if (!item) return false;
    if (["work_deadline", "work_project", "work_pto", "work_gear", "work_goal"].includes(item.kind)) {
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

// ============================================================================
// 1. BUILT-IN & CUSTOM RULE METADATA (Used by Automations UI)
// ============================================================================

export const BUILTIN_RULES_INFO = [
    {
        id: "builtin_overdue",
        name: "Overdue Task Escalation",
        trigger: "IF any uncompleted task passes its due date",
        action: "THEN highlight it in Overdue Tasks and raise an urgent alert."
    },
    {
        id: "builtin_birthdays",
        name: "Birthday & Special Date Watch",
        trigger: "IF a family profile birthday or anniversary is within 14 days",
        action: "THEN show an upcoming countdown reminder on the dashboard and alerts."
    },
    {
        id: "builtin_bills",
        name: "Upcoming Bill & Renewal Alert",
        trigger: "IF a bill, subscription, license, passport, or warranty is due soon",
        action: "THEN generate a prioritized notification based on its lead time."
    },
    {
        id: "builtin_low_stock",
        name: "Low-Stock Pantry to Grocery Sync",
        trigger: "IF a pantry item is marked Low Stock",
        action: "THEN automatically add it to the shared Grocery List (no duplicates)."
    },
    {
        id: "builtin_homework",
        name: "School & Work Deadline Spotlight",
        trigger: "IF a student assignment, exam, or work deadline is due within 2 days",
        action: "THEN surface it on the Home Dashboard, My Day, and Notification Center."
    },
    {
        id: "builtin_med_log",
        name: "Medication Completion Timestamp",
        trigger: "IF a medication reminder is marked completed",
        action: "THEN record the exact completion timestamp in that person's Health Log."
    },
    {
        id: "builtin_allergy_guard",
        name: "Meal Allergy & Diet Safety Guard",
        trigger: "IF a meal or recipe contains an allergen or conflicts with a dietary rule",
        action: "THEN display immediate profile-specific warning banners before saving."
    },
    {
        id: "builtin_life_stage",
        name: "Life-Stage Module Recommendations",
        trigger: "IF a person's life stages change (e.g., Baby → Toddler or Student)",
        action: "THEN offer to activate the matching tracking modules for that profile."
    }
];

export const CUSTOM_RULE_TRIGGERS = [
    { id: "task_completed",   label: "A task is completed" },
    { id: "chore_completed",  label: "A household chore is completed" },
    { id: "expense_added",    label: "An expense is logged" },
    { id: "pantry_low",       label: "A pantry item is marked low stock" },
    { id: "goal_completed",   label: "A personal or family goal reaches 100%" },
    { id: "homework_added",   label: "New homework or exam is added" },
    { id: "medication_taken", label: "A medication dose is marked taken" }
];

export const CUSTOM_RULE_ACTIONS = [
    { id: "add_timeline", label: "Record an entry on the Universal Life Timeline" },
    { id: "add_inbox",    label: "Send a follow-up item to the Life Inbox" },
    { id: "add_grocery",  label: "Add an item to the Grocery List" },
    { id: "add_task",     label: "Create a follow-up task for tomorrow" },
    { id: "notify_toast", label: "Show a custom reminder banner" }
];

// ============================================================================
// 2. CENTRALIZED NOTIFICATION & ALERT ENGINE (WITH EXACT DEEP-LINK TARGETS)
// ============================================================================

const REMINDER_LEAD_MAP = REMINDER_TYPES.reduce((acc, r) => {
    acc[r.id] = r.leadDays;
    return acc;
}, {});

/**
 * Recomputes all deterministic alerts across tasks, reminders, profiles,
 * pantry items, school assignments, work deadlines, upcoming PTO, bills, and home warranties.
 */
export function computeAllNotifications() {
    const alerts = [];
    const todayStr = getTodayISO();

    // --- A. Overdue & Due-Soon Tasks ---
    state.tasks.forEach((task) => {
        if (task.completed || !task.date) return;
        const daysLeft = getDaysFromToday(task.date);
        if (daysLeft === null || daysLeft > 3) return;

        let message = "";
        let severity = "soon";
        if (daysLeft < 0) {
            message = `Overdue by ${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? "day" : "days"}`;
            severity = "urgent";
        } else if (daysLeft === 0) {
            message = task.time ? `Due today at ${task.time}` : "Due TODAY";
            severity = "urgent";
        } else {
            message = `Due in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;
            severity = "soon";
        }

        const goMyDay = daysLeft <= 0;
        alerts.push({
            id: `task_${task.id}`,
            title: task.title || task.text || "Scheduled Task",
            message,
            icon: task.category === "Medication" ? "💊" : task.category === "Appointment" ? "🩺" : "✅",
            category: task.category || "Task",
            severity,
            daysLeft,
            targetView: goMyDay ? "my-day" : "calendar",
            targetSubtab: goMyDay ? "" : "month",
            targetItemId: task.id,
            targetDate: task.date,
            targetKind: "task",
            profileId: task.profileId || "all"
        });
    });

    // --- B. Centralized Reminders & Expiration Dates ---
    state.reminders.forEach((rem) => {
        if (rem.completed || !rem.date) return;
        const effectiveDate = rem.recurring === "yearly" ? getNextAnnualDate(rem.date) : rem.date;
        const daysLeft = getDaysFromToday(effectiveDate);
        const leadDays = Number(rem.leadDays) || REMINDER_LEAD_MAP[rem.type] || 14;
        if (daysLeft === null || daysLeft > leadDays) return;

        const typeMeta = REMINDER_TYPES.find((r) => r.id === rem.type) || { icon: "🔔", label: "Reminder" };
        let severity = daysLeft <= 3 ? "urgent" : daysLeft <= 14 ? "soon" : "info";
        let message = "";
        if (daysLeft < 0) {
            message = `Passed ${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? "day" : "days"} ago`;
            severity = "urgent";
        } else if (daysLeft === 0) {
            message = `${typeMeta.label} is TODAY!`;
            severity = "urgent";
        } else {
            message = `${typeMeta.label} in ${daysLeft} ${daysLeft === 1 ? "day" : "days"} (${effectiveDate})`;
        }

        alerts.push({
            id: `rem_${rem.id}`,
            title: rem.title || typeMeta.label,
            message,
            icon: typeMeta.icon,
            category: typeMeta.label,
            severity,
            daysLeft,
            targetView: "calendar",
            targetSubtab: "reminders",
            targetItemId: rem.id,
            targetDate: effectiveDate,
            targetKind: "reminder",
            profileId: rem.profileId || "all"
        });
    });

    // --- C. Family Profile Birthdays (Auto-Derived from DOB) ---
    state.profiles.forEach((prof) => {
        if (!prof.dob) return;
        const nextBday = getNextAnnualDate(prof.dob);
        const daysLeft = getDaysFromToday(nextBday);
        if (daysLeft === null || daysLeft < 0 || daysLeft > 14) return;

        alerts.push({
            id: `bday_${prof.id}_${nextBday}`,
            title: `${prof.name}'s Birthday`,
            message: daysLeft === 0 ? "Happy Birthday TODAY! 🎉" : `Coming up in ${daysLeft} ${daysLeft === 1 ? "day" : "days"} (${nextBday})`,
            icon: "🎂",
            category: "Birthday",
            severity: daysLeft <= 2 ? "urgent" : "soon",
            daysLeft,
            targetView: "people",
            targetSubtab: "",
            targetItemId: prof.id,
            targetDate: nextBday,
            targetKind: "profile",
            profileId: prof.id
        });
    });

    // --- D. Student Homework, Exams & Projects Due Soon ---
    state.schoolWork.forEach((item) => {
        if (item.completed || !item.dueDate) return;
        if (!["homework", "exam", "project", "skill"].includes(item.kind)) return;
        const daysLeft = getDaysFromToday(item.dueDate);
        if (daysLeft === null || daysLeft > 2) return;

        const prof = getProfileById(item.profileId);
        const ownerPrefix = prof ? `${prof.name}: ` : "";
        alerts.push({
            id: `school_${item.id}`,
            title: `${ownerPrefix}${item.title}`,
            message: daysLeft < 0
                ? `Overdue (${item.subject || "School"})`
                : daysLeft === 0
                    ? `Due TODAY (${item.subject || "School"})`
                    : `Due in ${daysLeft} ${daysLeft === 1 ? "day" : "days"} (${item.subject || "School"})`,
            icon: item.kind === "exam" ? "📝" : "📚",
            category: "School",
            severity: daysLeft <= 1 ? "urgent" : "soon",
            daysLeft,
            targetView: "school",
            targetSubtab: item.kind || "assignments",
            targetItemId: item.id,
            targetDate: item.dueDate,
            targetKind: "school",
            profileId: item.profileId || "all"
        });
    });

    // --- D2. Work Deadlines & Trello Project Due Dates ---
    state.schoolWork.forEach((item) => {
        if (item.completed || item.stage === "done" || !item.dueDate) return;
        if (!["work_deadline", "work_project"].includes(item.kind)) return;
        const daysLeft = getDaysFromToday(item.dueDate);
        if (daysLeft === null || daysLeft > 2) return;

        const tag = item.client || item.subject || "Work";
        alerts.push({
            id: `work_${item.id}`,
            title: item.title || "Work Deadline",
            message: daysLeft < 0
                ? `Overdue by ${Math.abs(daysLeft)}d (${tag})`
                : daysLeft === 0
                    ? `Due TODAY (${tag})`
                    : `Due in ${daysLeft} ${daysLeft === 1 ? "day" : "days"} (${tag})`,
            icon: "💼",
            category: "Work",
            severity: daysLeft <= 1 ? "urgent" : "soon",
            daysLeft,
            targetView: "work",
            targetSubtab: item.kind,
            targetItemId: item.id,
            targetDate: item.dueDate,
            targetKind: "work",
            profileId: item.profileId || "all"
        });
    });

    // --- D3. Upcoming Scheduled PTO Breaks (7-Day Heads-Up) ---
    state.schoolWork.forEach((item) => {
        if (item.kind !== "work_pto" || !item.startDate) return;
        const daysLeft = getDaysFromToday(item.startDate);
        if (daysLeft === null || daysLeft < 0 || daysLeft > 7) return;

        alerts.push({
            id: `pto_${item.id}`,
            title: `🌴 ${item.title || "Scheduled PTO"}`,
            message: daysLeft === 0
                ? `Starts TODAY (${item.totalDaysOff || item.ptoCount || 1} days off)`
                : `Starts in ${daysLeft} ${daysLeft === 1 ? "day" : "days"} (${item.ptoCount || 1} PTO → ${item.totalDaysOff || item.ptoCount || 1}d off)`,
            icon: "🌴",
            category: "Work PTO",
            severity: daysLeft <= 1 ? "soon" : "info",
            daysLeft,
            targetView: "work",
            targetSubtab: "pto",
            targetItemId: item.id,
            targetDate: item.startDate,
            targetKind: "work",
            profileId: item.profileId || "all"
        });
    });

    // --- E. Pantry Food Expiration (Skips "No Expiry Needed" Items) ---
    state.pantry.forEach((item) => {
        if (item.noExpiry || !item.expiryDate) return;
        const daysLeft = getDaysFromToday(item.expiryDate);
        if (daysLeft !== null && daysLeft <= 7) {
            alerts.push({
                id: `pantry_exp_${item.id}`,
                title: `${item.name} (${item.category || "Pantry"})`,
                message: daysLeft < 0
                    ? `Expired ${Math.abs(daysLeft)} day(s) ago`
                    : daysLeft === 0
                        ? "Expires TODAY"
                        : `Expires in ${daysLeft} day(s)`,
                icon: "🥦",
                category: "Food Expiry",
                severity: daysLeft <= 2 ? "urgent" : "soon",
                daysLeft,
                targetView: "meals",
                targetSubtab: "pantry",
                targetItemId: item.id,
                targetDate: item.expiryDate,
                targetKind: "pantry",
                profileId: "all"
            });
        }
    });

    // --- F. Bills, Credit Cards & Subscriptions Due Soon ---
    state.finance.forEach((entry) => {
        if (!["bill", "subscription", "debt"].includes(entry.recordType)) return;
        if (entry.paidForCurrentCycle || !entry.dueDate) return;
        const daysLeft = getDaysFromToday(entry.dueDate);
        if (daysLeft === null || daysLeft > 7) return;

        alerts.push({
            id: `fin_${entry.id}`,
            title: `${entry.title || entry.category} (${formatCurrency(entry.amount)})`,
            message: daysLeft < 0
                ? `Payment overdue by ${Math.abs(daysLeft)} day(s)`
                : daysLeft === 0
                    ? "Payment due TODAY"
                    : `Payment due in ${daysLeft} day(s)`,
            icon: "💳",
            category: "Bills & Finance",
            severity: daysLeft <= 2 ? "urgent" : "soon",
            daysLeft,
            targetView: "money",
            targetSubtab: entry.recordType || "",
            targetItemId: entry.id,
            targetDate: entry.dueDate,
            targetKind: "finance",
            profileId: entry.profileId || "all"
        });
    });

    // --- G. Home Warranties & Scheduled Maintenance ---
    state.homeItems.forEach((item) => {
        if (item.completed) return;
        const targetDate = item.warrantyExpiry || item.dueDate;
        if (!targetDate) return;
        const daysLeft = getDaysFromToday(targetDate);
        const lead = item.recordType === "appliance" ? 30 : 3;
        if (daysLeft === null || daysLeft > lead) return;

        alerts.push({
            id: `home_${item.id}`,
            title: item.title || item.name || "Home Item",
            message: item.recordType === "appliance"
                ? (daysLeft < 0 ? "Warranty expired" : `Warranty expires in ${daysLeft} day(s)`)
                : (daysLeft < 0 ? `Overdue by ${Math.abs(daysLeft)} day(s)` : daysLeft === 0 ? "Scheduled for TODAY" : `Due in ${daysLeft} day(s)`),
            icon: item.recordType === "appliance" ? "📦" : "🏡",
            category: "Household",
            severity: daysLeft <= 1 ? "urgent" : "soon",
            daysLeft,
            targetView: "household",
            targetSubtab: item.recordType || "",
            targetItemId: item.id,
            targetDate,
            targetKind: "home",
            profileId: item.assignedTo || "all"
        });
    });

    // --- H. Pet Vet / Vehicle Service Dates / Events in Extras ---
    state.extras.forEach((ext) => {
        if (!ext.dueDate || ext.completed) return;
        if (!["pet_care", "vehicle", "event"].includes(ext.moduleType)) return;
        const daysLeft = getDaysFromToday(ext.dueDate);
        if (daysLeft === null || daysLeft > 14) return;
        if (ext.dueDate < todayStr && ext.moduleType === "event") return;

        const iconMap = { pet_care: "🐾", vehicle: "🚗", event: "🎉" };
        const isPet = ext.moduleType === "pet_care";
        alerts.push({
            id: `ext_${ext.id}`,
            title: ext.title || "Upcoming Event",
            message: daysLeft === 0 ? "Scheduled TODAY" : daysLeft < 0 ? `Overdue by ${Math.abs(daysLeft)} day(s)` : `In ${daysLeft} day(s)`,
            icon: iconMap[ext.moduleType] || "🧩",
            category: ext.moduleType.replace("_", " "),
            severity: daysLeft <= 2 ? "urgent" : "soon",
            daysLeft,
            targetView: isPet ? "pet-care" : "more",
            targetSubtab: ext.moduleType,
            targetItemId: ext.id,
            targetDate: ext.dueDate,
            targetKind: ext.moduleType,
            profileId: ext.profileId || "all"
        });
    });

    const visible = alerts
        .filter((a) => !state.dismissedNotificationIds.has(a.id))
        .sort((a, b) => a.daysLeft - b.daysLeft);

    state.notifications = visible;
    emitStateChange("notifications");
    return visible;
}

// ============================================================================
// 3. DASHBOARD RULE QUERIES (Overdue, Homework Soon, Work Deadlines, Events)
// ============================================================================

export function getOverdueTasks(profileId = "all") {
    return state.tasks
        .filter((t) => {
            if (t.completed || !t.date) return false;
            if (profileId !== "all" && t.profileId && t.profileId !== "all" && t.profileId !== profileId) return false;
            const diff = getDaysFromToday(t.date);
            return diff !== null && diff < 0;
        })
        .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
}

export function getHomeworkDueSoon(daysAhead = 2) {
    return state.schoolWork
        .filter((item) => {
            if (item.completed || !item.dueDate) return false;
            if (!["homework", "exam", "project", "skill"].includes(item.kind)) return false;
            const diff = getDaysFromToday(item.dueDate);
            return diff !== null && diff <= daysAhead;
        })
        .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));
}

export function getWorkDeadlinesDueSoon(daysAhead = 3) {
    return state.schoolWork
        .filter((item) => {
            if (item.completed || item.stage === "done" || !item.dueDate) return false;
            if (!["work_deadline", "work_project"].includes(item.kind)) return false;
            const diff = getDaysFromToday(item.dueDate);
            return diff !== null && diff <= daysAhead;
        })
        .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));
}

export function getUpcomingBirthdaysAndEvents(daysAhead = 45) {
    const events = [];

    state.profiles.forEach((p) => {
        if (!p.dob) return;
        const nextDate = getNextAnnualDate(p.dob);
        const daysLeft = getDaysFromToday(nextDate);
        if (daysLeft !== null && daysLeft >= 0 && daysLeft <= daysAhead) {
            events.push({
                id: `bday_${p.id}`,
                title: `${p.name}'s Birthday`,
                date: nextDate,
                daysLeft,
                icon: "🎂",
                profileId: p.id
            });
        }
    });

    state.reminders.forEach((r) => {
        if (!["birthday", "anniversary", "family_event"].includes(r.type) || !r.date) return;
        const effectiveDate = r.recurring === "yearly" ? getNextAnnualDate(r.date) : r.date;
        const daysLeft = getDaysFromToday(effectiveDate);
        if (daysLeft !== null && daysLeft >= 0 && daysLeft <= daysAhead) {
            const meta = REMINDER_TYPES.find((m) => m.id === r.type);
            events.push({
                id: r.id,
                title: r.title,
                date: effectiveDate,
                daysLeft,
                icon: meta?.icon || "🎉",
                profileId: r.profileId || "all"
            });
        }
    });

    events.sort((a, b) => a.daysLeft - b.daysLeft);
    return events;
}

// ============================================================================
// 4. ALLERGY & DIETARY SAFETY GUARD (ZERO AI)
// ============================================================================

const ALLERGEN_KEYWORDS = {
    "peanuts":        ["peanut", "satay"],
    "tree nuts":      ["almond", "walnut", "cashew", "pecan", "hazelnut", "pistachio", "nut"],
    "dairy":          ["milk", "cheese", "yogurt", "butter", "cream", "feta", "parmesan", "whey"],
    "eggs":           ["egg", "omelet", "mayo"],
    "gluten / wheat": ["wheat", "bread", "toast", "pasta", "noodle", "cracker", "flour", "oat", "cornbread"],
    "soy":            ["soy", "tofu", "miso", "edamame", "tempeh"],
    "fish":           ["fish", "salmon", "tuna", "cod", "tilapia", "sardine"],
    "shellfish":      ["shrimp", "prawn", "crab", "lobster", "clam", "oyster", "mussel"],
    "sesame":         ["sesame", "tahini", "hummus"],
    "corn":           ["corn", "polenta", "tortilla"],
    "strawberries":   ["strawberr", "berry", "berries"],
    "citrus":         ["orange", "lemon", "lime", "grapefruit", "citrus"]
};

const DIET_CONFLICT_KEYWORDS = {
    "vegetarian":     ["chicken", "beef", "pork", "turkey", "fish", "salmon", "tuna", "shrimp", "bacon", "meat"],
    "vegan":          ["chicken", "beef", "pork", "turkey", "fish", "salmon", "egg", "milk", "cheese", "yogurt", "butter", "honey", "feta"],
    "pescatarian":    ["chicken", "beef", "pork", "turkey", "bacon", "meat"],
    "halal":          ["pork", "bacon", "ham", "wine", "alcohol"],
    "kosher":         ["pork", "bacon", "ham", "shrimp", "crab", "lobster", "shellfish"],
    "gluten-free":    ["wheat", "bread", "toast", "pasta", "flour", "cracker"],
    "dairy-free":     ["milk", "cheese", "yogurt", "butter", "cream", "feta"],
    "nut-free":       ["peanut", "almond", "walnut", "cashew", "pecan", "hazelnut", "pistachio", "nut"],
    "pregnancy-safe": ["raw fish", "sushi", "alcohol", "wine", "beer", "unpasteurized", "deli meat", "raw egg"]
};

export function checkMealAllergiesAndDiet(mealOrRecipe, targetProfileId = "all") {
    if (!mealOrRecipe) return [];
    const targetProfiles = targetProfileId === "all"
        ? state.profiles.filter((p) => p.relationship !== "pet")
        : state.profiles.filter((p) => p.id === targetProfileId);

    if (targetProfiles.length === 0) return [];

    const explicitAllergens = (mealOrRecipe.allergens || []).map((a) => a.toLowerCase());
    const explicitDietTags = (mealOrRecipe.dietTags || []).map((d) => d.toLowerCase());
    const haystack = [
        mealOrRecipe.name || mealOrRecipe.title || "",
        ...(Array.isArray(mealOrRecipe.ingredients) ? mealOrRecipe.ingredients : [])
    ].join(" ").toLowerCase();

    const warnings = [];

    targetProfiles.forEach((profile) => {
        (profile.allergies || []).forEach((allergy) => {
            const norm = allergy.trim().toLowerCase();
            if (!norm) return;
            const keywords = ALLERGEN_KEYWORDS[norm] || [norm];
            const matchedExplicit = explicitAllergens.some((a) => a.includes(norm) || norm.includes(a));
            const matchedText = keywords.some((kw) => haystack.includes(kw));

            if (matchedExplicit || matchedText) {
                warnings.push({
                    severity: "danger",
                    profileId: profile.id,
                    profileName: profile.name,
                    reason: `Allergy Alert (${allergy})`
                });
            }
        });

        (profile.dietaryRestrictions || []).forEach((diet) => {
            const norm = diet.trim().toLowerCase();
            if (!norm) return;
            if (explicitDietTags.includes(norm)) return;

            const conflictWords = DIET_CONFLICT_KEYWORDS[norm] || [];
            const matchedConflict = conflictWords.find((kw) => haystack.includes(kw));
            if (matchedConflict) {
                warnings.push({
                    severity: "warning",
                    profileId: profile.id,
                    profileName: profile.name,
                    reason: `Dietary note (${diet}): contains "${matchedConflict}"`
                });
            }
        });
    });

    return warnings;
}

// ============================================================================
// 5. BUILT-IN DETERMINISTIC AUTOMATION ACTIONS
// ============================================================================

export async function syncLowStockToGrocery(pantryItem) {
    if (!state.householdId || !pantryItem?.name) return false;
    const lowerName = pantryItem.name.trim().toLowerCase();
    const alreadyExists = state.groceries.some(
        (g) => !g.checked && (g.name || "").trim().toLowerCase() === lowerName
    );
    if (alreadyExists) return false;

    await addDoc(householdCol(state.householdId, "groceries"), {
        name: pantryItem.name.trim(),
        category: pantryItem.category || "Pantry",
        quantity: 1,
        checked: false,
        addedByRule: true,
        sourcePantryId: pantryItem.id || null,
        createdBy: state.userId,
        createdAt: serverTimestamp()
    });
    return true;
}

export async function recordMedicationCompletion(medName, profileId, notes = "") {
    if (!state.householdId || !medName) return null;
    const targetId = profileId && profileId !== "all"
        ? profileId
        : (state.profiles[0]?.id || "default");
    const weekId = getWeekId(new Date());
    const dayKey = getDayKey(new Date());
    const docId = `${targetId}_${weekId}`;
    const completedAt = new Date().toISOString();

    const logEntry = {
        name: medName,
        dayKey,
        completedAt,
        notes,
        recordedBy: state.userId
    };

    await setDoc(
        householdDocRef(state.householdId, "healthLogs", docId),
        {
            profileId: targetId,
            weekId,
            ownerUid: state.userId,
            sharedWithHousehold: true,
            isPrivate: false,
            medicationCompletions: arrayUnion(logEntry),
            updatedAt: serverTimestamp()
        },
        { merge: true }
    );

    return logEntry;
}

export function getLifeStageModuleDiff(oldStages = [], newStages = [], currentEnabled = []) {
    const recommended = getRecommendedModulesForStages(newStages);
    const enabledSet = new Set(currentEnabled);
    const addedStages = newStages.filter((s) => !oldStages.includes(s));
    const newlyRecommended = recommended.filter((m) => !enabledSet.has(m));
    return {
        addedStages,
        newlyRecommended,
        allRecommended: recommended
    };
}

// ============================================================================
// 6. CUSTOM USER-DEFINED RULE EVALUATOR (IF condition THEN action)
// ============================================================================

export async function evaluateCustomRules(triggerType, payload = {}, onToast = null) {
    if (!state.householdId || payload._fromRule) return [];
    const matchingRules = state.rules.filter(
        (rule) => rule.enabled !== false && rule.trigger === triggerType
    );

    const executed = [];

    for (const rule of matchingRules) {
        if (!matchesRuleCondition(rule, payload)) continue;

        try {
            await executeRuleAction(rule, payload, onToast);
            executed.push(rule.name || rule.id);
        } catch (err) {
            console.error(`Custom rule "${rule.name}" failed:`, err);
        }
    }

    return executed;
}

function matchesRuleCondition(rule, payload) {
    const condType = rule.conditionType || "always";
    const condVal = (rule.conditionValue || "").toString().trim().toLowerCase();

    if (condType === "always") return true;
    if (condType === "category_equals") {
        return (payload.category || "").toLowerCase() === condVal;
    }
    if (condType === "amount_gt") {
        const threshold = parseFloat(rule.conditionValue);
        return !Number.isNaN(threshold) && Number(payload.amount || 0) > threshold;
    }
    if (condType === "title_contains") {
        return (payload.title || payload.name || "").toLowerCase().includes(condVal);
    }
    if (condType === "profile_equals") {
        return payload.profileId === rule.conditionValue;
    }
    return true;
}

async function executeRuleAction(rule, payload, onToast) {
    const label = payload.title || payload.name || "Activity";
    const actionText = rule.actionValue
        ? rule.actionValue.replace(/\{title\}/gi, label).replace(/\{amount\}/gi, formatCurrency(payload.amount || 0))
        : `Rule "${rule.name}": ${label}`;

    if (rule.action === "add_timeline") {
        await addDoc(householdCol(state.householdId, "timeline"), {
            title: actionText,
            category: "achievement",
            date: getTodayISO(),
            profileId: payload.profileId || "all",
            description: `Automatically logged by rule: ${rule.name}`,
            isPrivate: false,
            _fromRule: true,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
    } else if (rule.action === "add_inbox") {
        await addDoc(householdCol(state.householdId, "inbox"), {
            title: actionText,
            kind: "reminder",
            notes: `Triggered by rule "${rule.name}"`,
            isPrivate: false,
            _fromRule: true,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
    } else if (rule.action === "add_grocery") {
        const itemToBuy = rule.actionValue || label;
        await syncLowStockToGrocery({ name: itemToBuy, category: "Rule Added" });
    } else if (rule.action === "add_task") {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        await addDoc(householdCol(state.householdId, "tasks"), {
            title: actionText,
            category: "Personal",
            priority: "medium",
            date: getTodayISO(tomorrow),
            time: "",
            completed: false,
            profileId: payload.profileId || "all",
            _fromRule: true,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
    }

    if (typeof onToast === "function") {
        onToast(`⚡ Rule "${rule.name}" ran: ${actionText}`, "info");
    }
}

// ============================================================================
// 7. UNIVERSAL CROSS-MODULE SEARCH ENGINE (WITH EXACT DEEP-LINK TARGETS)
// ============================================================================

export function runUniversalSearch(rawQuery) {
    const q = (rawQuery || "").trim().toLowerCase();
    if (!q || q.length < 2) return [];

    const results = [];
    const pushIfMatch = (haystack, entry) => {
        if ((haystack || "").toLowerCase().includes(q)) {
            results.push(entry);
        }
    };

    state.profiles.forEach((p) => {
        pushIfMatch(`${p.name} ${p.relationship} ${(p.allergies || []).join(" ")} ${p.schoolName || ""} ${p.schoolGrade || ""} ${p.schoolOrWork || ""}`, {
            title: p.name,
            subtitle: `${p.relationship} • ${(p.lifeStages || []).join(", ")}`,
            icon: p.avatar || "👤",
            view: "people",
            subtab: "",
            itemId: p.id,
            kind: "profile",
            badge: "Person"
        });
    });

    state.tasks.forEach((t) => {
        pushIfMatch(`${t.title || t.text} ${t.category} ${t.location || ""} ${t.appointment?.address || ""} ${t.notes || ""}`, {
            title: t.title || t.text,
            subtitle: `${t.category || "Task"} ${t.date ? "• " + t.date : ""}`,
            icon: t.completed ? "✅" : "☀️",
            view: "my-day",
            subtab: "",
            itemId: t.id,
            date: t.date || "",
            kind: "task",
            badge: "Task"
        });
    });

    state.reminders.forEach((r) => {
        pushIfMatch(`${r.title} ${r.type} ${r.notes || ""}`, {
            title: r.title,
            subtitle: `Date: ${r.date || "Unscheduled"}`,
            icon: "🔔",
            view: "calendar",
            subtab: "reminders",
            itemId: r.id,
            date: r.date || "",
            kind: "reminder",
            badge: "Reminder"
        });
    });

    state.recipes.forEach((r) => {
        if (r.autoSavedFromPlanner) return;
        const ingText = Array.isArray(r.ingredients) ? r.ingredients.join(" ") : String(r.ingredients || "");
        pushIfMatch(`${r.title} ${ingText} ${(r.dietTags || []).join(" ")}`, {
            title: r.title,
            subtitle: `${r.mealType || r.category || "Recipe"} ${r.prepTime ? "• " + r.prepTime : ""}`,
            icon: "🍳",
            view: "meals",
            subtab: "recipes",
            itemId: r.id,
            kind: "recipe",
            badge: "Recipe"
        });
    });

    state.pantry.forEach((p) => {
        pushIfMatch(`${p.name} ${p.category} ${p.storage || ""} ${p.notes || ""}`, {
            title: p.name,
            subtitle: `Food Inventory • Qty: ${p.quantity || 1} ${p.storage ? "• " + p.storage : ""}`,
            icon: "🥫",
            view: "meals",
            subtab: "pantry",
            itemId: p.id,
            kind: "pantry",
            badge: "Food Inventory"
        });
    });

    state.schoolWork.forEach((s) => {
        // Skip retired reading/flashcard docs
        if (s.kind === "reading" || s.kind === "flashcard") return;

        const isWork = isWorkSchoolWorkEntry(s);
        if (isWork) {
            const isPto = s.kind === "work_pto";
            pushIfMatch(`${s.title || ""} ${s.client || ""} ${s.permitNumber || ""} ${s.subject || ""} ${s.location || ""} ${s.notes || ""} ${s.kind || ""}`, {
                title: s.title || (isPto ? "Scheduled PTO" : "Work Item"),
                subtitle: isPto
                    ? `PTO • ${s.startDate || ""} → ${s.endDate || ""} (${s.ptoCount || 0}d PTO)`
                    : `${s.permitNumber ? "#" + s.permitNumber + " • " : ""}${s.client || s.subject || (s.kind || "Work").replace("_", " ")} ${s.dueDate ? "• Due " + s.dueDate : ""}`,
                icon: isPto ? "🌴" : "💼",
                view: "work",
                subtab: s.kind === "schedule" ? "schedule" : isPto ? "pto" : (s.kind || ""),
                itemId: s.id,
                date: s.startDate || s.dueDate || "",
                kind: "work",
                badge: isPto ? "Work PTO" : s.kind === "work_project" ? "Project" : "Work"
            });
        } else if (s.kind === "dev_milestone") {
            pushIfMatch(`${s.title || ""} ${s.domain || ""} ${s.notes || ""} ${s.status || ""} ${s.bracketId || ""}`, {
                title: s.title || "Development Milestone",
                subtitle: `Child Dev • ${(s.domain || "").replace("_", " ")} • ${(s.status || "tracked").replace("_", " ")}`,
                icon: "🌱",
                view: "school",
                subtab: "development",
                itemId: s.id,
                date: s.achievedDate || "",
                kind: "school",
                badge: "Child Dev"
            });
        } else {
            pushIfMatch(`${s.title || ""} ${s.subject || ""} ${s.courseCode || ""} ${s.instructor || ""} ${s.location || ""} ${s.notes || ""} ${s.kind || ""}`, {
                title: s.title || s.subject || "School Item",
                subtitle: `${s.courseCode ? s.courseCode + " • " : ""}${s.subject || s.kind || "School"} ${s.dueDate ? "• Due " + s.dueDate : ""}`,
                icon: "🎒",
                view: "school",
                subtab: s.kind === "schedule" ? "schedule" : (s.kind || ""),
                itemId: s.id,
                date: s.dueDate || "",
                kind: "school",
                badge: "School"
            });
        }
    });

    state.finance.forEach((f) => {
        pushIfMatch(`${f.title} ${f.category} ${f.recordType}`, {
            title: f.title || f.category,
            subtitle: `${formatCurrency(f.amount)} • ${f.recordType}`,
            icon: "💰",
            view: "money",
            subtab: f.recordType || "",
            itemId: f.id,
            date: f.dueDate || f.date || "",
            kind: "finance",
            badge: "Money"
        });
    });

    state.homeItems.forEach((h) => {
        pushIfMatch(`${h.title || h.name} ${h.recordType} ${h.notes || ""}`, {
            title: h.title || h.name,
            subtitle: `Home • ${h.recordType || "Item"}`,
            icon: "🏡",
            view: "household",
            subtab: h.recordType || "",
            itemId: h.id,
            kind: "home",
            badge: "Home"
        });
    });

    state.notes.forEach((n) => {
        pushIfMatch(`${n.title} ${n.content || ""} ${n.notebook || ""}`, {
            title: n.title || "Untitled Note",
            subtitle: `${n.isVault ? "🔒 Vault" : n.noteType || "Note"} ${n.isPrivate ? "• Private" : ""}`,
            icon: n.isVault ? "🔐" : "📓",
            view: "notes",
            subtab: "",
            itemId: n.id,
            kind: "note",
            badge: "Note"
        });
    });

    state.goals.forEach((g) => {
        pushIfMatch(`${g.title} ${g.category || ""}`, {
            title: g.title,
            subtitle: `Goal • ${g.progress || 0}% complete`,
            icon: "🎯",
            view: "goals",
            subtab: "",
            itemId: g.id,
            kind: "goal",
            badge: "Goal"
        });
    });

    state.timeline.forEach((ev) => {
        pushIfMatch(`${ev.title} ${ev.description || ""} ${ev.category || ""}`, {
            title: ev.title,
            subtitle: `Timeline • ${ev.date || ""}`,
            icon: "🕰️",
            view: "notes",
            subtab: "timeline",
            itemId: ev.id,
            date: ev.date || "",
            kind: "timeline",
            badge: "Timeline"
        });
    });

    state.extras.forEach((ex) => {
        const isPet = ex.moduleType === "pet_care";
        const isTime = ex.moduleType === "time_tracker";
        pushIfMatch(`${ex.title || ""} ${ex.client || ""} ${ex.category || ""} ${ex.location || ""} ${ex.vehicleName || ""} ${ex.notes || ""} ${ex.moduleType || ""}`, {
            title: ex.title,
            subtitle: isTime
                ? `Time Log • ${ex.category || "Work"}${ex.client ? " • " + ex.client : ""}${ex.dueDate ? " • " + ex.dueDate : ""}`
                : `${isPet ? "Pet Care" : "More"} • ${(ex.moduleType || "").replace("_", " ")}`,
            icon: isTime ? "⏱️" : isPet ? "🐾" : "🧩",
            view: isTime ? "work" : isPet ? "pet-care" : "more",
            subtab: ex.moduleType || "",
            itemId: ex.id,
            date: ex.dueDate || "",
            kind: ex.moduleType || "extra",
            badge: isTime ? "Work Time" : isPet ? "Pet Care" : "More"
        });
    });

    return results.slice(0, 25);
}

// ============================================================================
// 8. DETERMINISTIC WELLNESS & NUTRITION FEEDBACK (ZERO AI)
// ============================================================================

export function getDeterministicWellnessSummary({ moodScore = 3, energy = 3, waterIntake = 0, waterGoal = 8, sleepHours = 0 }) {
    if (sleepHours > 0 && sleepHours < 6.5 && energy <= 2) {
        return "Sleep was below 6.5 hours and energy is low—consider scheduling a lighter evening or short rest.";
    }
    if (waterIntake < Math.ceil(waterGoal / 2)) {
        return `Hydration is at ${waterIntake}/${waterGoal} glasses—keeping water nearby helps reach your daily target.`;
    }
    if (moodScore >= 4 && energy >= 4) {
        return "Strong mood and steady energy today—great momentum for your habits and priorities.";
    }
    if (moodScore <= 2) {
        return "Taking a 3-minute breathing reset in Calm Space or logging a short reflection can help decompress.";
    }
    return "Steady balance across today's wellness logs. Keep tracking consistently to spot weekly patterns.";
}

export function getDeterministicNutritionFeedback(statusMap) {
    const low = Object.keys(statusMap).filter((k) => statusMap[k].status === "Low");
    const good = Object.keys(statusMap).filter((k) => statusMap[k].status === "Good");

    if (low.length === 0 && good.length >= 4) {
        return `Well-balanced meal plan today—strong levels in ${good.join(", ")}.`;
    }
    if (low.length > 0) {
        return `Today's logged meals are lower in ${low.join(", ")}. Consider adding a nutrient-rich snack or side.`;
    }
    return "Nutrition totals are tracking steadily against this profile's daily targets.";
}
