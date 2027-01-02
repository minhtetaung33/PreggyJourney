// ============================================================================
// NestKnot — Deterministic Rule-Based Automation, Allergy Guard & Alert Engine
// Zero AI: 100% predictable rules, lookup tables, and user-defined triggers.
// Rich Celebration Milestones • Home & Vehicle Alerts • Live NestVaca Alerts & Search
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

import {
    isCelebrationReminder,
    getCelebrationCategoryMeta,
    getAllCelebrations,
    getCelebrationSummaryForYear
} from "./modules/celebrations.js";

import {
    getUpcomingTrips
} from "./nestvaca-bridge.js";

// ============================================================================
// 0. SHARED SCHOOL VS. WORK CLASSIFICATION HELPER
// ============================================================================

function isWorkSchoolWorkEntry(item) {
    if (!item) return false;
    if (["work_deadline", "work_project", "work_gear", "work_goal"].includes(item.kind)) {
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
        name: "Birthday, Anniversary & Celebration Watch",
        trigger: "IF a family birthday, anniversary, or special occasion is within 14 days",
        action: "THEN show a rich milestone countdown with gift themes & prep status on Home and Alerts."
    },
    {
        id: "builtin_vacations",
        name: "NestVaca Trip & Packing Watch",
        trigger: "IF a NestVaca trip is within 14 days, has pending Booki bookings (7d), or unpacked must-haves (3d)",
        action: "THEN surface departure alerts & deep-links on Home, Calendar, My Day, and Notifications."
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
 * Recomputes all deterministic alerts across tasks, admin reminders,
 * celebrations & birthdays (with exact milestone details), pantry items,
 * school assignments, work deadlines, bills, home warranties, vehicles & NestVaca trips.
 */
export function computeAllNotifications() {
    const alerts = [];
    const todayISO = getTodayISO();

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

    // --- B. Admin Reminders & Expiration Dates (Bills, Passports, Licenses, etc.) ---
    state.reminders.forEach((rem) => {
        if (rem.completed || !rem.date || isCelebrationReminder(rem)) return;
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

    // --- C. Celebrations, Anniversaries & Family Birthdays (Rich Milestone Details) ---
    getAllCelebrations({ respectProfileFilter: false }).forEach((cel) => {
        if (cel.completed) return;
        const daysLeft = cel.daysLeft;
        const leadDays = Number(cel.leadDays) || REMINDER_LEAD_MAP[cel.type] || 14;
        if (daysLeft === null || daysLeft > leadDays) return;
        if (daysLeft < -5) return; // Keep recent 5-day post-event wrap-up window only

        const cat = getCelebrationCategoryMeta(cel.type);
        const summary = cel.summary || getCelebrationSummaryForYear(cel);
        const severity = daysLeft <= 2 ? "urgent" : daysLeft <= 14 ? "soon" : "info";
        const message = daysLeft < 0
            ? `Celebrated ${Math.abs(daysLeft)}d ago • Tap to capture a keepsake memory! 📸`
            : summary.alertMessage;

        alerts.push({
            id: `cel_${cel.celebrationKey}_${cel.effectiveDate}`,
            title: summary.richTitle,
            message,
            icon: cat.icon,
            category: summary.milestone.badge,
            severity,
            daysLeft,
            targetView: "calendar",
            targetSubtab: "celebrations",
            targetItemId: cel.celebrationKey,
            targetDate: cel.effectiveDate,
            targetKind: "celebration",
            profileId: cel.honoreeIds?.[0] || cel.profileId || "all"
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

    // --- D2. Work Deadlines & Project Card Due Dates ---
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

    // --- G. Home Warranties, Maintenance, Chores & Vehicle Maintenance ---
    const migratedExtrasIds = new Set();
    state.homeItems.forEach((item) => {
        if (item.migratedFromExtrasId) migratedExtrasIds.add(item.migratedFromExtrasId);
        if (item.completed) return;
        const targetDate = item.recordType === "appliance" ? item.warrantyExpiry : item.dueDate;
        if (!targetDate) return;
        const daysLeft = getDaysFromToday(targetDate);
        const lead = item.recordType === "appliance"
            ? 30
            : item.recordType === "vehicle"
                ? 14
                : item.recordType === "maintenance"
                    ? 7
                    : 3;
        if (daysLeft === null || daysLeft > lead) return;

        const isVehicle = item.recordType === "vehicle";
        const baseTitle = item.title || item.name || "Home Item";
        const title = isVehicle && item.vehicleName ? `${item.vehicleName}: ${baseTitle}` : baseTitle;
        const icon = item.recordType === "appliance"
            ? "📦"
            : isVehicle
                ? "🚗"
                : item.recordType === "maintenance"
                    ? "🔧"
                    : "🏡";

        alerts.push({
            id: `home_${item.id}`,
            title,
            message: item.recordType === "appliance"
                ? (daysLeft < 0 ? "Warranty expired" : `Warranty expires in ${daysLeft} day(s)`)
                : (daysLeft < 0 ? `Overdue by ${Math.abs(daysLeft)} day(s)` : daysLeft === 0 ? "Scheduled for TODAY" : `Due in ${daysLeft} day(s)`),
            icon,
            category: isVehicle ? "Vehicle Maintenance" : "Household",
            severity: daysLeft <= (isVehicle ? 2 : 1) ? "urgent" : "soon",
            daysLeft,
            targetView: "household",
            targetSubtab: item.recordType || "",
            targetItemId: item.id,
            targetDate,
            targetKind: "home",
            profileId: item.assignedTo || "all"
        });
    });

    // --- H. Pet Vet & Un-migrated Legacy Vehicle Service Dates in Extras ---
    state.extras.forEach((ext) => {
        if (!ext.dueDate || ext.completed) return;
        if (!["pet_care", "vehicle"].includes(ext.moduleType)) return;
        if (ext.moduleType === "vehicle" && migratedExtrasIds.has(ext.id)) return;
        const daysLeft = getDaysFromToday(ext.dueDate);
        if (daysLeft === null || daysLeft > 14) return;

        const isPet = ext.moduleType === "pet_care";
        const title = !isPet && ext.vehicleName
            ? `${ext.vehicleName}: ${ext.title || "Vehicle Service"}`
            : (ext.title || "Upcoming Care");

        alerts.push({
            id: `ext_${ext.id}`,
            title,
            message: daysLeft === 0 ? "Scheduled TODAY" : daysLeft < 0 ? `Overdue by ${Math.abs(daysLeft)} day(s)` : `In ${daysLeft} day(s)`,
            icon: isPet ? "🐾" : "🚗",
            category: isPet ? "Pet Care" : "Vehicle Maintenance",
            severity: daysLeft <= 2 ? "urgent" : "soon",
            daysLeft,
            targetView: isPet ? "pet-care" : "household",
            targetSubtab: isPet ? "pet_care" : "vehicle",
            targetItemId: ext.id,
            targetDate: ext.dueDate,
            targetKind: isPet ? "pet_care" : "home",
            profileId: ext.profileId || "all"
        });
    });

    // --- I. NestVaca Trips, Pending Booki Bookings & Unpacked Must-Have Items ---
    const upcomingTrips = getUpcomingTrips(state.trips || [], todayISO);
    upcomingTrips.forEach((trip) => {
        if (trip.isPast || trip.stage === "completed") return;
        const dStart = trip.daysUntilStart;

        // 1. Active Vacation or Departure within 14 days
        if (trip.isHappeningNow) {
            const matchedDay = (trip.days || []).find((d) => d.isoDate === todayISO);
            const dayNum = matchedDay ? matchedDay.dayNumber : Math.max(1, Math.abs(dStart || 0) + 1);
            const locLabel = matchedDay?.location || trip.location || "";
            alerts.push({
                id: `vaca_live_${trip.id}_${todayISO}`,
                title: `✈️ ${trip.title} (Day ${dayNum} of ${trip.totalDays})`,
                message: locLabel ? `Vacation Day ${dayNum} in ${locLabel} • Tap for today's Schedule` : `Vacation Day ${dayNum} is live!`,
                icon: "✈️",
                category: "NestVaca Live",
                severity: dayNum === 1 ? "urgent" : "soon",
                daysLeft: 0,
                targetView: "nestvaca",
                targetSubtab: "schedule",
                targetItemId: trip.id,
                targetDate: todayISO,
                targetKind: "nestvaca",
                nestvacaDeepLink: {
                    tripId: trip.id,
                    tab: "schedule",
                    dayId: matchedDay?.id || "",
                    date: todayISO
                },
                profileId: "all"
            });
        } else if (dStart !== null && dStart > 0 && dStart <= 14) {
            const readyPct = trip.readiness?.percent || 0;
            alerts.push({
                id: `vaca_dep_${trip.id}`,
                title: `🌴 ${trip.title}`,
                message: dStart === 1
                    ? `Departs TOMORROW (${trip.location || trip.tripLength}) • ${readyPct}% packed`
                    : `Departs in ${dStart} days (${trip.startDate}) • ${readyPct}% packed`,
                icon: "✈️",
                category: "NestVaca Trip",
                severity: dStart <= 3 ? "urgent" : "soon",
                daysLeft: dStart,
                targetView: "nestvaca",
                targetSubtab: "dashboard",
                targetItemId: trip.id,
                targetDate: trip.startDate,
                targetKind: "nestvaca",
                nestvacaDeepLink: {
                    tripId: trip.id,
                    tab: "dashboard"
                },
                profileId: "all"
            });
        }

        // 2. Pending Booki Reservations (within 7 days of departure or during trip)
        const pendingBookings = trip.bookingsSummary?.pendingList || [];
        if (pendingBookings.length > 0 && (trip.isHappeningNow || (dStart !== null && dStart >= 0 && dStart <= 7))) {
            const daysVal = trip.isHappeningNow ? 0 : dStart;
            if (trip.locked || pendingBookings.length > 2) {
                alerts.push({
                    id: `vaca_booki_group_${trip.id}`,
                    title: `${trip.locked ? "🔒 " : "🎟️ "}${pendingBookings.length} pending booking${pendingBookings.length === 1 ? "" : "s"} • ${trip.title}`,
                    message: trip.locked
                        ? "Unlock Booki in NestVaca to review pending reservations"
                        : `Unconfirmed: ${pendingBookings.slice(0, 2).map((r) => r.title).join(", ")}${pendingBookings.length > 2 ? ` +${pendingBookings.length - 2}` : ""}`,
                    icon: "🎟️",
                    category: "Booki Pending",
                    severity: daysVal <= 2 ? "urgent" : "soon",
                    daysLeft: daysVal,
                    targetView: "nestvaca",
                    targetSubtab: "booki",
                    targetItemId: trip.id,
                    targetDate: trip.startDate || todayISO,
                    targetKind: "nestvaca",
                    nestvacaDeepLink: {
                        tripId: trip.id,
                        tab: "booki"
                    },
                    profileId: "all"
                });
            } else {
                pendingBookings.forEach((res) => {
                    alerts.push({
                        id: `vaca_booki_${trip.id}_${res.id}`,
                        title: `Pending Booking: ${res.title}`,
                        message: `${trip.title}${res.checkIn ? ` • ${res.checkIn}` : ""}`,
                        icon: "🎟️",
                        category: "Booki Pending",
                        severity: daysVal <= 2 ? "urgent" : "soon",
                        daysLeft: daysVal,
                        targetView: "nestvaca",
                        targetSubtab: "booki",
                        targetItemId: res.id,
                        targetDate: res.startDate || trip.startDate || todayISO,
                        targetKind: "nestvaca",
                        nestvacaDeepLink: {
                            tripId: trip.id,
                            tab: "booki",
                            reservationId: res.id
                        },
                        profileId: "all"
                    });
                });
            }
        }

        // 3. Unpacked Must-Have Checklist Items (within 3 days of departure)
        const priorityLeft = trip.readiness?.priorityLeft || 0;
        if (priorityLeft > 0 && dStart !== null && dStart >= 0 && dStart <= 3) {
            alerts.push({
                id: `vaca_pack_${trip.id}`,
                title: `🧳 ${priorityLeft} must-have packing item${priorityLeft === 1 ? "" : "s"} left`,
                message: trip.locked
                    ? `${trip.title} • Unlock Checklist in NestVaca to finish packing`
                    : `${trip.title} (${trip.readiness.percent}% ready) • Tap to open Must-Haves`,
                icon: "🧳",
                category: "Trip Packing",
                severity: dStart <= 1 ? "urgent" : "soon",
                daysLeft: dStart,
                targetView: "nestvaca",
                targetSubtab: "checklist",
                targetItemId: trip.id,
                targetDate: trip.startDate || todayISO,
                targetKind: "nestvaca",
                nestvacaDeepLink: {
                    tripId: trip.id,
                    tab: "checklist",
                    checklistFilter: "priority"
                },
                profileId: "all"
            });
        }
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
    return getAllCelebrations({ respectProfileFilter: false })
        .filter((cel) => !cel.completed && cel.daysLeft !== null && cel.daysLeft >= 0 && cel.daysLeft <= daysAhead)
        .map((cel) => {
            const cat = getCelebrationCategoryMeta(cel.type);
            const summary = cel.summary || getCelebrationSummaryForYear(cel);
            return {
                id: cel.celebrationKey,
                celebrationKey: cel.celebrationKey,
                title: summary.richTitle,
                badge: summary.milestone.badge,
                detailLine: summary.detailLine,
                date: cel.effectiveDate,
                daysLeft: cel.daysLeft,
                icon: cat.icon,
                profileId: cel.honoreeIds?.[0] || cel.profileId || "all"
            };
        })
        .sort((a, b) => a.daysLeft - b.daysLeft);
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

    // Celebrations, Anniversaries & Synced Birthdays (Rich Milestone Search)
    getAllCelebrations({ respectProfileFilter: false }).forEach((cel) => {
        const cat = getCelebrationCategoryMeta(cel.type);
        const summary = cel.summary || getCelebrationSummaryForYear(cel);
        const ms = summary.milestone;
        const haystack = [
            cel.title,
            summary.richTitle,
            cel.type,
            cat.label,
            ms.badge,
            ms.ordinal,
            ms.traditionalGift,
            ms.modernGift,
            cel.venue,
            cel.customMessage,
            cel.notes,
            summary.honoreeNames
        ].filter(Boolean).join(" ");

        pushIfMatch(haystack, {
            title: summary.richTitle,
            subtitle: summary.alertMessage,
            icon: cat.icon,
            view: "calendar",
            subtab: "celebrations",
            itemId: cel.celebrationKey,
            date: cel.effectiveDate || "",
            kind: "celebration",
            badge: ms.badge
        });
    });

    // NestVaca Trips, Days, Itinerary Stops, Booki Bookings & Packing Checklist
    (state.trips || []).forEach((trip) => {
        const stageLabel = trip.stageMeta?.label || "Trip";
        pushIfMatch(`${trip.title} ${trip.subtitle} ${trip.location} ${(trip.destinations || []).join(" ")} ${stageLabel}`, {
            title: trip.title,
            subtitle: `${stageLabel}${trip.startDate ? ` • ${trip.startDate}` : ""}${trip.location ? ` • ${trip.location}` : ""}`,
            icon: "✈️",
            view: "nestvaca",
            subtab: "dashboard",
            itemId: trip.id,
            date: trip.startDate || "",
            kind: "nestvaca",
            badge: "NestVaca",
            nestvacaDeepLink: { tripId: trip.id, tab: "dashboard" }
        });

        (trip.days || []).forEach((day) => {
            pushIfMatch(`${day.title} ${day.location} ${day.subtitle} ${day.tag} ${day.shortDate}`, {
                title: `${day.title} (${trip.title})`,
                subtitle: `${day.location || "Trip Day"}${day.isoDate ? ` • ${day.isoDate}` : ""}`,
                icon: "🗺️",
                view: "nestvaca",
                subtab: trip.locked ? "dashboard" : "schedule",
                itemId: day.id,
                date: day.isoDate || "",
                kind: "nestvaca",
                badge: "Trip Day",
                nestvacaDeepLink: {
                    tripId: trip.id,
                    tab: trip.locked ? "dashboard" : "schedule",
                    dayId: day.id,
                    date: day.isoDate || ""
                }
            });

            if (trip.locked) return;

            (day.events || []).forEach((ev) => {
                pushIfMatch(`${ev.text} ${ev.location} ${ev.time} ${ev.category}`, {
                    title: ev.text,
                    subtitle: `${trip.title} • ${day.shortDay}${ev.time ? ` • ${ev.time}` : ""}${ev.location ? ` • ${ev.location}` : ""}`,
                    icon: "📍",
                    view: "nestvaca",
                    subtab: "schedule",
                    itemId: ev.id,
                    date: day.isoDate || "",
                    kind: "nestvaca",
                    badge: "Trip Stop",
                    nestvacaDeepLink: {
                        tripId: trip.id,
                        tab: "schedule",
                        dayId: day.id,
                        eventId: ev.id
                    }
                });
            });
        });

        if (trip.locked) return;

        (trip.reservations || []).forEach((res) => {
            pushIfMatch(`${res.title} ${res.provider} ${res.location} ${res.confirmationNumber} ${res.notes}`, {
                title: res.title,
                subtitle: `Booki • ${trip.title}${res.checkIn ? ` • ${res.checkIn}` : ""}`,
                icon: "🎟️",
                view: "nestvaca",
                subtab: "booki",
                itemId: res.id,
                date: res.startDate || "",
                kind: "nestvaca",
                badge: "Booki",
                nestvacaDeepLink: {
                    tripId: trip.id,
                    tab: "booki",
                    reservationId: res.id
                }
            });
        });

        (trip.checklists || []).forEach((grp) => {
            (grp.items || []).forEach((it) => {
                pushIfMatch(`${it.text} ${grp.title}`, {
                    title: it.text || grp.title,
                    subtitle: `Packing • ${trip.title} • ${it.done ? "Packed ✓" : "To Pack"}`,
                    icon: "🧳",
                    view: "nestvaca",
                    subtab: "checklist",
                    itemId: it.id || "",
                    date: trip.startDate || "",
                    kind: "nestvaca",
                    badge: "Trip Pack",
                    nestvacaDeepLink: {
                        tripId: trip.id,
                        tab: "checklist"
                    }
                });
            });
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
        if (isCelebrationReminder(r)) return;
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
        if (["reading", "flashcard", "dev_milestone", "work_pto"].includes(s.kind)) return;

        const isWork = isWorkSchoolWorkEntry(s);
        if (isWork) {
            pushIfMatch(`${s.title || ""} ${s.projectName || ""} ${s.client || ""} ${s.permitNumber || ""} ${s.workstream || ""} ${s.subject || ""} ${s.location || ""} ${s.notes || ""} ${s.kind || ""}`, {
                title: s.title || "Work Item",
                subtitle: `${s.permitNumber ? "#" + s.permitNumber + " • " : ""}${s.projectName || s.client || s.subject || (s.kind || "Work").replace("_", " ")} ${s.dueDate ? "• Due " + s.dueDate : ""}`,
                icon: s.kind === "work_project" ? "🗂️" : s.kind === "schedule" ? "📅" : "💼",
                view: "work",
                subtab: s.kind === "schedule" ? "schedule" : (s.kind || ""),
                itemId: s.id,
                date: s.dueDate || "",
                kind: "work",
                badge: s.kind === "work_project" ? "Project" : s.kind === "schedule" ? "Work Sched" : "Work"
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

    const migratedExtrasIds = new Set();
    state.homeItems.forEach((h) => {
        if (h.migratedFromExtrasId) migratedExtrasIds.add(h.migratedFromExtrasId);
        const isVehicle = h.recordType === "vehicle";
        pushIfMatch(`${h.title || h.name} ${h.vehicleName || ""} ${h.mileage || ""} ${h.room || ""} ${h.vendor || ""} ${h.brand || ""} ${h.model || ""} ${h.recordType} ${h.notes || ""}`, {
            title: isVehicle && h.vehicleName ? `${h.vehicleName}: ${h.title || "Service"}` : (h.title || h.name),
            subtitle: isVehicle
                ? `Vehicle • ${h.dueDate ? "Due " + h.dueDate : (h.mileage ? h.mileage + " mi" : "Maintenance")}`
                : `Home • ${h.recordType || "Item"}${h.room ? " • " + h.room : ""}`,
            icon: isVehicle ? "🚗" : "🏡",
            view: "household",
            subtab: h.recordType || "",
            itemId: h.id,
            date: h.dueDate || h.warrantyExpiry || "",
            kind: "home",
            badge: isVehicle ? "Vehicle" : "Home"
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
        const isLegacyVehicle = ex.moduleType === "vehicle" && !migratedExtrasIds.has(ex.id);
        if (!isPet && !isTime && !isLegacyVehicle) return;

        pushIfMatch(`${ex.title || ""} ${ex.client || ""} ${ex.category || ""} ${ex.location || ""} ${ex.vehicleName || ""} ${ex.notes || ""} ${ex.moduleType || ""}`, {
            title: isLegacyVehicle && ex.vehicleName ? `${ex.vehicleName}: ${ex.title || "Service"}` : ex.title,
            subtitle: isTime
                ? `Time Log • ${ex.category || "Work"}${ex.client ? " • " + ex.client : ""}${ex.dueDate ? " • " + ex.dueDate : ""}`
                : isPet
                    ? `Pet Care • ${ex.category || "Log"}`
                    : `Vehicle • ${ex.dueDate ? "Due " + ex.dueDate : "Maintenance"}`,
            icon: isTime ? "⏱️" : isPet ? "🐾" : "🚗",
            view: isTime ? "work" : isPet ? "pet-care" : "household",
            subtab: isTime ? "time_tracker" : isPet ? "pet_care" : "vehicle",
            itemId: ex.id,
            date: ex.dueDate || "",
            kind: isLegacyVehicle ? "home" : (ex.moduleType || "extra"),
            badge: isTime ? "Work Time" : isPet ? "Pet Care" : "Vehicle"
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
