// ============================================================================
// NestKnot — Veterinary Specialist Studio (Pet Care Module)
// Species-Tailored Daily Care • Vaccine & Preventative Shield • Auto-Boosters
// Clickable Map Locations • Exact Deep-Links • Weight & BCS (1–9) • Grooming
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
    getProfileById,
    consumePendingDeepLink,
    highlightTargetElement,
    renderLocationLinkHtml,
    getTodayISO,
    formatDateShort,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    isAdultOrCaregiver,
    canEditProfile,
    canManageProfiles
} from "../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon
} from "../avatars.js";

import {
    hasPetCareEnabled,
    resolvePetCareTrackers,
    formatFriendlyAge
} from "../life-stage.js";

import {
    PET_SPECIES_OPTIONS,
    openProfileModal
} from "./people.js";

// ============================================================================
// VETERINARY SPECIES PLAYBOOKS, PRESET PACKS & INTERVALS
// ============================================================================

const REPEAT_OPTIONS = [
    { days: 0,    label: "One-Time (No Repeat)" },
    { days: 7,    label: "Weekly (Every 7 days)" },
    { days: 14,   label: "Every 2 Weeks (14 days)" },
    { days: 21,   label: "Every 3 Weeks (21 days)" },
    { days: 30,   label: "Monthly (30 days)" },
    { days: 42,   label: "Every 6 Weeks (42 days)" },
    { days: 60,   label: "Every 2 Months (60 days)" },
    { days: 90,   label: "Quarterly (90 days)" },
    { days: 180,  label: "Every 6 Months (180 days)" },
    { days: 365,  label: "Annual (1 Year)" },
    { days: 1095, label: "Every 3 Years" }
];

const PET_CATEGORIES = [
    { id: "Vet & Vaccine",      label: "Vet & Vaccine",      icon: "💉", badge: "bg-emerald-500/18 text-emerald-700 dark:text-emerald-300" },
    { id: "Preventative",       label: "Preventative",       icon: "🛡️", badge: "bg-sky-500/18 text-sky-700 dark:text-sky-300" },
    { id: "Medication",         label: "Medication",         icon: "💊", badge: "bg-violet-500/18 text-violet-700 dark:text-violet-300" },
    { id: "Grooming",           label: "Grooming & Spa",     icon: "🛁", badge: "bg-pink-500/18 text-pink-700 dark:text-pink-300" },
    { id: "Feeding & Supplies", label: "Feeding & Supplies", icon: "🥣", badge: "bg-orange-500/18 text-orange-700 dark:text-orange-300" },
    { id: "Vitals & Weight",    label: "Vitals & Weight",    icon: "⚖️", badge: "bg-teal-500/18 text-teal-700 dark:text-teal-300" }
];

const SPECIES_PLAYBOOKS = {
    dog: {
        weightUnit: "lbs",
        careTip: "Keep Rabies, DHPP, and monthly Heartworm + Flea/Tick shield active year-round.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fed Meal (Breakfast / Dinner)", icon: "🥣" },
            { cat: "Feeding & Supplies", title: "Fresh Water Bowl Refill",       icon: "💧" },
            { cat: "Grooming",           title: "Walk & Outdoor Exercise",       icon: "🦮" },
            { cat: "Grooming",           title: "Dental Brush / Chew",           icon: "🦷" },
            { cat: "Medication",         title: "Daily Vitamin / Meds Given",    icon: "💊" }
        ],
        presets: [
            { title: "Rabies Vaccination",          category: "Vet & Vaccine", repeatDays: 365,  notes: "Core legal vaccine (1-yr or 3-yr booster)." },
            { title: "DHPP (Distemper / Parvo)",    category: "Vet & Vaccine", repeatDays: 365,  notes: "Core canine combination vaccine." },
            { title: "Bordetella (Kennel Cough)",   category: "Vet & Vaccine", repeatDays: 180,  notes: "Recommended every 6–12 months for social/boarding dogs." },
            { title: "Heartworm Preventative Chew", category: "Preventative",  repeatDays: 30,   notes: "Monthly parasite & heartworm shield." },
            { title: "Flea & Tick Protection",      category: "Preventative",  repeatDays: 30,   notes: "Monthly chew or topical protection." },
            { title: "Annual Wellness & Dental",    category: "Vet & Vaccine", repeatDays: 365,  notes: "Full physical, fecal test & dental check." },
            { title: "Bath, Brush & Nail Trim",     category: "Grooming",      repeatDays: 30,   notes: "Coat care, ear check & paw pad trim." }
        ]
    },
    cat: {
        weightUnit: "lbs",
        careTip: "Indoor cats still benefit from annual wellness exams, FVRCP boosters, and fresh water encouragement.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fed Wet / Dry Meal",         icon: "🐟" },
            { cat: "Feeding & Supplies", title: "Fresh Water / Fountain",     icon: "💧" },
            { cat: "Grooming",           title: "Scooped Litter Box",         icon: "🧹" },
            { cat: "Grooming",           title: "Interactive Play Session",   icon: "🧶" },
            { cat: "Medication",         title: "Daily Med / Supplement",     icon: "💊" }
        ],
        presets: [
            { title: "Rabies Vaccination",          category: "Vet & Vaccine", repeatDays: 365,  notes: "Core feline rabies protection." },
            { title: "FVRCP Core Vaccine",          category: "Vet & Vaccine", repeatDays: 365,  notes: "Feline viral rhinotracheitis, calicivirus & panleukopenia." },
            { title: "Flea, Tick & Dewormer",       category: "Preventative",  repeatDays: 30,   notes: "Monthly topical preventative." },
            { title: "Annual Feline Wellness Exam", category: "Vet & Vaccine", repeatDays: 365,  notes: "Weight, kidney/dental check & bloodwork." },
            { title: "Nail Trim & Coat Brush",      category: "Grooming",      repeatDays: 21,   notes: "Keep claws tidy and prevent hairballs." },
            { title: "Full Litter Box Deep Clean",  category: "Grooming",      repeatDays: 14,   notes: "Wash tray and refresh full litter." }
        ]
    },
    bird: {
        weightUnit: "g",
        careTip: "Weighing birds regularly in grams is one of the best early health checks in avian medicine.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fresh Pellets & Chop",        icon: "🥬" },
            { cat: "Feeding & Supplies", title: "Changed Drinking Water",      icon: "💧" },
            { cat: "Grooming",           title: "Changed Cage Liner",          icon: "🧻" },
            { cat: "Grooming",           title: "Out-of-Cage Flight / Play",   icon: "🦜" }
        ],
        presets: [
            { title: "Annual Avian Wellness Exam",  category: "Vet & Vaccine", repeatDays: 365,  notes: "Avian vet checkup, gram weight & feather review." },
            { title: "Beak & Nail Grooming",        category: "Grooming",      repeatDays: 60,   notes: "Gentle trim if overgrown." },
            { title: "Cage & Perch Deep Sanitize",  category: "Grooming",      repeatDays: 14,   notes: "Wash perches, bowls & grates with bird-safe cleaner." }
        ]
    },
    rabbit: {
        weightUnit: "lbs",
        careTip: "Unlimited timothy hay, steady eating, and normal droppings are key daily bunny health signals.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fresh Hay & Leafy Greens",    icon: "🥬" },
            { cat: "Feeding & Supplies", title: "Fresh Water Refill",          icon: "💧" },
            { cat: "Grooming",           title: "Litter & Hutch Spot Clean",   icon: "🧹" },
            { cat: "Grooming",           title: "Free-Roam Hop & Play",        icon: "🐰" }
        ],
        presets: [
            { title: "RHDV2 Vaccination",           category: "Vet & Vaccine", repeatDays: 365,  notes: "Annual Rabbit Hemorrhagic Disease protection." },
            { title: "Exotic Vet & Molar Check",    category: "Vet & Vaccine", repeatDays: 180,  notes: "Check continuously growing teeth & weight." },
            { title: "Bunny Nail Trim & Brush",     category: "Grooming",      repeatDays: 30,   notes: "Prevent sore hocks and wool block." }
        ]
    },
    hamster: {
        weightUnit: "g",
        careTip: "Spot-clean bedding frequently and check teeth, cheek pouches, and weekly gram weight.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fresh Pellets & Veggies",     icon: "🥕" },
            { cat: "Feeding & Supplies", title: "Refilled Water Bottle",       icon: "💧" },
            { cat: "Grooming",           title: "Enclosure Spot Clean",        icon: "🧹" },
            { cat: "Grooming",           title: "Playpen / Enrichment Time",   icon: "🐹" }
        ],
        presets: [
            { title: "Exotic Vet Wellness Check",   category: "Vet & Vaccine", repeatDays: 365,  notes: "Teeth, coat & respiratory check." },
            { title: "Enclosure Bedding Refresh",   category: "Grooming",      repeatDays: 14,   notes: "Partial clean leaving familiar scent." },
            { title: "Monthly Gram Weight Check",   category: "Vitals & Weight", repeatDays: 30, notes: "Track steady healthy body weight." }
        ]
    },
    fish: {
        weightUnit: "g",
        careTip: "Stable water temperature, low ammonia/nitrites, and consistent partial water changes keep fish thriving.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fed Fish (Measured Pinch)",   icon: "🐠" },
            { cat: "Grooming",           title: "Checked Temp & Filter Flow",  icon: "🌡️" },
            { cat: "Grooming",           title: "Topped Off Treated Water",    icon: "💧" }
        ],
        presets: [
            { title: "25% Partial Water Change",    category: "Grooming",      repeatDays: 7,    notes: "Siphon gravel & add water conditioner." },
            { title: "Water Chemistry Test (pH/NH3)", category: "Preventative", repeatDays: 7,   notes: "Verify pH, ammonia, nitrite & nitrate." },
            { title: "Filter Media Gentle Rinse",   category: "Grooming",      repeatDays: 30,   notes: "Rinse in tank water to protect beneficial bacteria." }
        ]
    },
    reptile: {
        weightUnit: "g",
        careTip: "Replace UVB bulbs every 6 months even if they still glow—UV output fades over time.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fed & Calcium Dusted Meal",   icon: "🦗" },
            { cat: "Grooming",           title: "Checked Basking & Cool Temps", icon: "🌡️" },
            { cat: "Grooming",           title: "Misted Habitat / Fresh Water", icon: "💧" }
        ],
        presets: [
            { title: "UVB Bulb Replacement",        category: "Preventative",  repeatDays: 180,  notes: "Essential for calcium & bone health." },
            { title: "Reptile Exotic Vet Exam",     category: "Vet & Vaccine", repeatDays: 365,  notes: "Annual wellness & fecal parasite screen." },
            { title: "Habitat Deep Clean",          category: "Grooming",      repeatDays: 30,   notes: "Refresh substrate and sanitize decor." }
        ]
    },
    ferret: {
        weightUnit: "lbs",
        careTip: "Ferrets need both Rabies and Canine Distemper protection plus regular ear & nail care.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "High-Protein Meal & Water",   icon: "🥣" },
            { cat: "Grooming",           title: "Cleaned Litter & Hammocks",   icon: "🧹" },
            { cat: "Grooming",           title: "Supervised Play & Explore",   icon: "🦦" }
        ],
        presets: [
            { title: "Rabies Vaccination",          category: "Vet & Vaccine", repeatDays: 365,  notes: "Annual ferret-approved rabies vaccine." },
            { title: "Canine Distemper Vaccine",    category: "Vet & Vaccine", repeatDays: 365,  notes: "Core ferret protection." },
            { title: "Heartworm & Flea Shield",     category: "Preventative",  repeatDays: 30,   notes: "Vet-approved monthly preventative." },
            { title: "Ear Clean & Nail Trim",       category: "Grooming",      repeatDays: 14,   notes: "Keep ears wax-free and nails short." }
        ]
    },
    horse: {
        weightUnit: "lbs",
        careTip: "Consistent 6-week farrier trims, annual dental floats, and seasonal vaccines keep horses sound.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Hay, Grain & Fresh Water",    icon: "🌾" },
            { cat: "Grooming",           title: "Hoof Pick & Full Groom",      icon: "🐴" },
            { cat: "Grooming",           title: "Turnout / Exercise Session",  icon: "🐎" }
        ],
        presets: [
            { title: "Core Equine Vaccines (EWT/WNV)", category: "Vet & Vaccine", repeatDays: 365, notes: "Spring/annual core equine immunizations." },
            { title: "Farrier / Hoof Trim",            category: "Grooming",      repeatDays: 42,  notes: "Every 6 weeks hoof balance & shoeing." },
            { title: "Deworming / Fecal Egg Count",    category: "Preventative",  repeatDays: 90,  notes: "Seasonal parasite control." },
            { title: "Annual Equine Dental Float",     category: "Vet & Vaccine", repeatDays: 365, notes: "Veterinary dental check & float." }
        ]
    },
    other: {
        weightUnit: "lbs",
        careTip: "Track feeding routines, weight trends, and upcoming checkups so every detail is ready for your vet.",
        quickLogs: [
            { cat: "Feeding & Supplies", title: "Fed Meal",                    icon: "🥣" },
            { cat: "Feeding & Supplies", title: "Fresh Water Refill",          icon: "💧" },
            { cat: "Grooming",           title: "Habitat / Care Check",        icon: "✨" },
            { cat: "Grooming",           title: "Play & Bonding Time",         icon: "🐾" }
        ],
        presets: [
            { title: "Annual Vet Wellness Exam",    category: "Vet & Vaccine", repeatDays: 365,  notes: "Routine checkup & health review." },
            { title: "Preventative Care Check",     category: "Preventative",  repeatDays: 30,   notes: "Monthly routine check." },
            { title: "Grooming / Habitat Refresh",  category: "Grooming",      repeatDays: 14,   notes: "Regular hygiene & comfort routine." }
        ]
    }
};

const BCS_GUIDE = [
    { score: 1, label: "Emaciated",   zone: "under" },
    { score: 2, label: "Very Thin",   zone: "under" },
    { score: 3, label: "Thin",        zone: "under" },
    { score: 4, label: "Ideal Lean",  zone: "ideal" },
    { score: 5, label: "Ideal",       zone: "ideal" },
    { score: 6, label: "Above Ideal", zone: "over" },
    { score: 7, label: "Heavy",       zone: "over" },
    { score: 8, label: "Obese",       zone: "over" },
    { score: 9, label: "Severe",      zone: "over" }
];

// --- Local Studio UI State ---
let activePetTab = "daily";       // 'daily' | 'vaccines' | 'clinical' | 'grooming'
let selectedPetScope = "auto";    // 'auto' | 'all' | profileId

// ============================================================================
// DATE, SELECTOR & STATUS HELPERS
// ============================================================================

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function addDaysISO(isoDate, days) {
    const base = isoDate && /^\d{4}-\d{2}-\d{2}/.test(isoDate)
        ? new Date(`${isoDate.slice(0, 10)}T12:00:00`)
        : new Date();
    base.setDate(base.getDate() + (Number(days) || 0));
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, "0");
    const d = String(base.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function getRepeatLabel(days) {
    const num = Number(days) || 0;
    const found = REPEAT_OPTIONS.find((r) => r.days === num);
    if (found) return found.label.split(" (")[0];
    if (num > 0) return `Every ${num}d`;
    return "One-Time";
}

function getSpeciesMeta(petType) {
    return PET_SPECIES_OPTIONS.find((s) => s.id === petType) || { id: "other", label: "Pet", icon: "🐾" };
}

function getSpeciesPlaybook(petType) {
    return SPECIES_PLAYBOOKS[petType] || SPECIES_PLAYBOOKS.dog;
}

function getDueStatusBadge(item) {
    if (item.completed) {
        return {
            state: "done",
            label: item.completedDate ? `Completed ${formatDateShort(item.completedDate)}` : "Completed",
            cls: "med-badge-healthy"
        };
    }
    if (!item.dueDate) {
        return { state: "nodate", label: "No Due Date", cls: "subtle-card muted-text" };
    }
    const diff = getDaysFromToday(item.dueDate);
    if (diff === null) return { state: "nodate", label: formatDateShort(item.dueDate), cls: "subtle-card" };
    if (diff < 0) {
        return { state: "overdue", label: `Overdue ${Math.abs(diff)}d`, cls: "med-badge-alert" };
    }
    if (diff === 0) {
        return { state: "soon", label: "Due Today!", cls: "med-badge-warn" };
    }
    if (diff <= 14) {
        return { state: "soon", label: `Due in ${diff}d`, cls: "med-badge-warn" };
    }
    return { state: "ok", label: `In ${diff}d`, cls: "med-badge-healthy" };
}

function canDeletePetRecord(item) {
    return isAdultOrCaregiver() || item.createdBy === state.userId;
}

function resolveFocusedPet(petProfiles) {
    if (selectedPetScope === "all") return null;

    if (selectedPetScope !== "auto") {
        const picked = petProfiles.find((p) => p.id === selectedPetScope);
        if (picked) return picked;
    }

    if (state.activeProfileId && state.activeProfileId !== "all") {
        const active = petProfiles.find((p) => p.id === state.activeProfileId);
        if (active) return active;
    }

    return petProfiles[0] || null;
}

function computeWellnessReadiness(items, todayISO) {
    const openClinical = items.filter((i) => !i.completed && ["Vet & Vaccine", "Preventative", "Medication"].includes(i.category));
    const overdueCount = openClinical.filter((i) => i.dueDate && getDaysFromToday(i.dueDate) < 0).length;
    const soonCount = openClinical.filter((i) => {
        const d = getDaysFromToday(i.dueDate);
        return d !== null && d >= 0 && d <= 7;
    }).length;
    const todayCareDone = items.filter((i) =>
        (i.completedDate === todayISO || (i.completed && i.dueDate === todayISO) || i.startDate === todayISO)
        && ["Feeding & Supplies", "Grooming", "Daily Wellness", "Medication"].includes(i.category)
    ).length;

    let score = 92;
    score -= overdueCount * 22;
    score -= soonCount * 6;
    if (todayCareDone > 0) score += 8;
    else score -= 8;
    score = Math.max(15, Math.min(100, Math.round(score)));

    let statusText = "Thriving & Protected ✨";
    let strokeColor = "#10b981";
    if (overdueCount > 0 || score < 60) {
        statusText = `${overdueCount} Overdue Care Item${overdueCount === 1 ? "" : "s"}`;
        strokeColor = "#f43f5e";
    } else if (soonCount > 0 || score < 85) {
        statusText = soonCount > 0 ? `${soonCount} Coming Due Soon` : "Log Today's Care";
        strokeColor = "#f59e0b";
    }

    return { score, overdueCount, soonCount, todayCareDone, statusText, strokeColor };
}

// ============================================================================
// MAIN RENDER ENTRYPOINT (WIRED TO 🐾 PET CARE SIDEBAR ORB)
// ============================================================================

export function renderPetCare(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const todayISO = getTodayISO();
    const petProfiles = (state.profiles || []).filter((p) => hasPetCareEnabled(p));

    // Handle exact deep-link jumps from Notifications & Universal Search
    const deepLink = consumePendingDeepLink("pet-care");
    const highlightId = deepLink?.itemId || "";
    if (deepLink?.itemId) {
        const matched = (state.extras || []).find((e) => e.id === deepLink.itemId && e.moduleType === "pet_care");
        if (matched) {
            if (matched.profileId && matched.profileId !== "all" && petProfiles.some((p) => p.id === matched.profileId)) {
                selectedPetScope = matched.profileId;
            } else if (matched.profileId === "all" && petProfiles.length > 1) {
                selectedPetScope = "all";
            }
            const cat = matched.category || "";
            if (["Vet & Vaccine", "Preventative"].includes(cat)) {
                activePetTab = "vaccines";
            } else if (["Medication", "Vitals & Weight"].includes(cat)) {
                activePetTab = "clinical";
            } else if (["Grooming", "Feeding & Supplies"].includes(cat)) {
                activePetTab = "grooming";
            } else if (cat === "Daily Wellness") {
                activePetTab = "daily";
            }
        }
    }

    const focusedPet = resolveFocusedPet(petProfiles);
    const speciesMeta = getSpeciesMeta(focusedPet?.petType);
    const playbook = getSpeciesPlaybook(focusedPet?.petType);
    const petFlags = resolvePetCareTrackers(focusedPet);
    const boxAnimClass = animate ? "stagger-box" : "";

    // Filter pet_care items to the selected pet (or all pets)
    const allPetRecords = (state.extras || [])
        .filter((e) => e.moduleType === "pet_care")
        .filter((e) => {
            if (!focusedPet) return true;
            return !e.profileId || e.profileId === "all" || e.profileId === focusedPet.id;
        });

    const readiness = computeWellnessReadiness(allPetRecords, todayISO);

    // Urgent triage items (overdue or due within 14 days)
    const urgentItems = allPetRecords
        .filter((i) => !i.completed && i.dueDate)
        .filter((i) => {
            const d = getDaysFromToday(i.dueDate);
            return d !== null && d <= 14;
        })
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    // Weight records for KPI & Chart
    const weightLogs = allPetRecords
        .filter((i) => i.category === "Vitals & Weight" && Number(i.weightVal) > 0)
        .sort((a, b) => (a.startDate || a.dueDate || "").localeCompare(b.startDate || b.dueDate || ""));
    const latestWeight = weightLogs[weightLogs.length - 1] || null;
    const prevWeight = weightLogs.length > 1 ? weightLogs[weightLogs.length - 2] : null;

    const vaccineShieldItems = allPetRecords.filter((i) => ["Vet & Vaccine", "Preventative"].includes(i.category));
    const medItems = allPetRecords.filter((i) => i.category === "Medication");
    const groomingItems = allPetRecords.filter((i) => i.category === "Grooming" || i.category === "Feeding & Supplies");

    const openVaccines = vaccineShieldItems.filter((i) => !i.completed).length;
    const openMeds = medItems.filter((i) => !i.completed).length;
    const openGroom = groomingItems.filter((i) => !i.completed).length;

    const ringRadius = 30;
    const ringCirc = 2 * Math.PI * ringRadius;
    const ringOffset = ringCirc * (1 - readiness.score / 100);

    const petAge = focusedPet?.dob ? formatFriendlyAge(focusedPet.dob) : "";
    const petAllergies = Array.isArray(focusedPet?.allergies) ? focusedPet.allergies : [];

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. VETERINARY SPECIALIST PATIENT BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnimClass}" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(251,146,60,0.18), rgba(244,114,182,0.12), rgba(16,185,129,0.12));">
                <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-4 min-w-0">
                        <div class="relative flex-shrink-0">
                            ${focusedPet
                                ? renderAnimatedAvatar(focusedPet.avatar, {
                                    size: "xl",
                                    photoUrl: focusedPet.photoUrl || "",
                                    name: focusedPet.name
                                })
                                : `<div class="w-16 h-16 rounded-3xl subtle-card flex items-center justify-center">${renderProductIcon("pet", { size: "lg" })}</div>`
                            }
                            <span class="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-white dark:bg-slate-800 border border-white/80 shadow-md flex items-center justify-center text-sm" title="${escapeHtml(speciesMeta.label)}">
                                ${speciesMeta.icon}
                            </span>
                        </div>

                        <div class="min-w-0 space-y-1">
                            <p class="text-[11px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-300 flex items-center gap-1.5 flex-wrap">
                                <span>🩺 Veterinary Specialist Studio</span>
                                <span>•</span>
                                <span>${focusedPet ? escapeHtml(speciesMeta.label) : "All Household Pets"}</span>
                                ${focusedPet?.petBreed ? `<span>• ${escapeHtml(focusedPet.petBreed)}</span>` : ""}
                            </p>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight flex flex-wrap items-center gap-2">
                                <span>${focusedPet ? `${escapeHtml(focusedPet.name)}'s Care Chart` : "Pet Care Studio"}</span>
                                ${petAge ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full app-pill">${escapeHtml(petAge)}</span>` : ""}
                                ${focusedPet?.petFixed ? `<span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full subtle-card">${escapeHtml(focusedPet.petFixed)}</span>` : ""}
                            </h1>

                            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs muted-text">
                                ${focusedPet?.vetClinic ? `
                                    <span class="inline-flex items-center gap-1 flex-wrap"><span>🏥 Vet:</span> ${renderLocationLinkHtml(focusedPet.vetClinic)}</span>
                                ` : `<span>${escapeHtml(playbook.careTip)}</span>`}
                                ${focusedPet?.vetPhone ? `
                                    <a href="tel:${escapeHtml(focusedPet.vetPhone)}" class="appt-action-link">📞 ${escapeHtml(focusedPet.vetPhone)}</a>
                                ` : ""}
                                ${focusedPet?.petMicrochip ? `
                                    <span class="font-mono text-[11px] px-2 py-0.5 rounded-full subtle-card">Chip: ${escapeHtml(focusedPet.petMicrochip)}</span>
                                ` : ""}
                            </div>

                            ${petAllergies.length > 0 ? `
                                <div class="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span class="text-[10px] font-extrabold uppercase text-rose-500">⚠️ Allergies:</span>
                                    ${petAllergies.map((al) => `<span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-rose-500/18 text-rose-600 dark:text-rose-300 border border-rose-400/40">${escapeHtml(al)}</span>`).join("")}
                                </div>
                            ` : ""}
                        </div>
                    </div>

                    <!-- Wellness Readiness Ring + Primary Actions -->
                    <div class="flex flex-wrap sm:flex-nowrap items-center gap-3.5 flex-shrink-0">
                        <div class="subtle-card px-3.5 py-2.5 rounded-2xl flex items-center gap-3">
                            <div class="relative w-16 h-16 flex-shrink-0">
                                <svg class="w-16 h-16" viewBox="0 0 72 72">
                                    <circle cx="36" cy="36" r="${ringRadius}" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="6"></circle>
                                    <circle
                                        cx="36" cy="36" r="${ringRadius}"
                                        fill="none"
                                        stroke="${readiness.strokeColor}"
                                        stroke-width="6"
                                        stroke-linecap="round"
                                        stroke-dasharray="${ringCirc.toFixed(1)}"
                                        stroke-dashoffset="${ringOffset.toFixed(1)}"
                                        class="progress-ring-circle"
                                    ></circle>
                                </svg>
                                <span class="absolute inset-0 flex items-center justify-center font-display text-sm font-extrabold">${readiness.score}%</span>
                            </div>
                            <div class="min-w-0">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Vet Readiness</p>
                                <p class="text-xs font-extrabold leading-snug">${escapeHtml(readiness.statusText)}</p>
                                <p class="text-[10.5px] muted-text">${readiness.todayCareDone} logged today</p>
                            </div>
                        </div>

                        <div class="flex flex-col gap-2">
                            <button type="button" id="pet-add-record-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs font-bold whitespace-nowrap">
                                + Add Vet / Care Record
                            </button>
                            <div class="flex gap-1.5">
                                ${focusedPet && canEditProfile(focusedPet) ? `
                                    <button type="button" id="pet-edit-vetid-btn" class="btn-secondary flex-1 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap">
                                        ✏️ Vet ID
                                    </button>
                                ` : ""}
                                <button type="button" id="pet-open-cal-btn" class="btn-secondary flex-1 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap">
                                    📅 Calendar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <!-- 2. MULTI-PET SWITCHER BAR -->
            ${petProfiles.length > 0 ? `
                <section class="surface-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 ${boxAnimClass}" style="--stagger-i: 1;">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs font-extrabold uppercase tracking-wider muted-text mr-1">🐾 Patient:</span>
                        ${petProfiles.map((p) => {
                            const sp = getSpeciesMeta(p.petType);
                            const isSel = focusedPet?.id === p.id;
                            return `
                                <button type="button" data-pet-pick="${escapeHtml(p.id)}" class="pl-1.5 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all ${isSel ? "btn-primary" : "btn-secondary"}">
                                    ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                    <span>${sp.icon} ${escapeHtml(p.name)}</span>
                                </button>
                            `;
                        }).join("")}
                        ${petProfiles.length > 1 ? `
                            <button type="button" data-pet-pick="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${!focusedPet ? "btn-primary" : "btn-secondary"}">
                                All Pets (${petProfiles.length})
                            </button>
                        ` : ""}
                    </div>
                    <button type="button" id="pet-preset-pack-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1">
                        <span>✨</span>
                        <span>Load ${escapeHtml(speciesMeta.label)} Care Pack</span>
                    </button>
                </section>
            ` : `
                <section class="surface-card rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-3 ${boxAnimClass}" style="--stagger-i: 1;">
                    <div class="flex items-center gap-3">
                        ${renderProductIcon("pet", { size: "md" })}
                        <div>
                            <p class="font-display font-bold text-sm">Add a Pet Profile for Species-Tailored Vet Care</p>
                            <p class="text-xs muted-text">Choose Dog, Cat, Bird, Rabbit, Fish, Reptile &amp; more to unlock custom vaccine schedules and Vet ID.</p>
                        </div>
                    </div>
                    ${canManageProfiles() ? `
                        <button type="button" id="pet-create-profile-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold flex-shrink-0">+ Add Pet Profile</button>
                    ` : ""}
                </section>
            `}

            <!-- 3. DUE-DATE TRIAGE ALERT STRIP (OVERDUE & DUE WITHIN 14 DAYS) -->
            ${urgentItems.length > 0 ? `
                <section class="surface-card rounded-3xl p-4 space-y-2.5 border border-amber-400/45 ${boxAnimClass}" style="--stagger-i: 2; background: linear-gradient(135deg, rgba(244,63,94,0.10), rgba(245,158,11,0.10));">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h2 class="font-display font-extrabold text-sm flex items-center gap-1.5">
                            <span>🚨</span>
                            <span>Upcoming &amp; Overdue Due Dates (${urgentItems.length})</span>
                        </h2>
                        <span class="text-[11px] muted-text">Tap Complete to log today &amp; auto-schedule the next booster</span>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                        ${urgentItems.slice(0, 6).map((item) => {
                            const badge = getDueStatusBadge(item);
                            const pet = getProfileById(item.profileId);
                            const hasRepeat = Number(item.repeatDays) > 0;
                            return `
                                <div class="subtle-card p-3 flex items-center justify-between gap-2.5">
                                    <div class="min-w-0">
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            <span class="med-status-badge ${badge.cls}">${escapeHtml(badge.label)}</span>
                                            ${pet ? `<span class="text-[10.5px] font-bold muted-text">${escapeHtml(pet.name)}</span>` : ""}
                                        </div>
                                        <p class="font-bold text-xs sm:text-sm truncate mt-1">${escapeHtml(item.title)}</p>
                                        <p class="text-[10.5px] muted-text">Due ${escapeHtml(formatDateShort(item.dueDate))}${hasRepeat ? ` • ${escapeHtml(getRepeatLabel(item.repeatDays))}` : ""}</p>
                                    </div>
                                    <button type="button" class="pet-complete-advance-btn btn-primary px-3 py-1.5 rounded-full text-[11px] font-bold flex-shrink-0" data-pet-id="${escapeHtml(item.id)}" title="${hasRepeat ? "Log done today & schedule next due date" : "Mark completed"}">
                                        ✓ Done
                                    </button>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </section>
            ` : ""}

            <!-- 4. CLINICAL KPI STUDIO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-pet-tab-jump="daily" class="pet-studio-card bento-metric-orb gaze-target ${boxAnimClass} p-4 text-left flex flex-col justify-between gap-2 h-full" style="--stagger-i: 3; background: linear-gradient(145deg, rgba(251,146,60,0.16), transparent 80%);">
                    <div class="flex items-center justify-between">
                        <span class="text-2xl">🥣</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full subtle-card">Today</span>
                    </div>
                    <div>
                        <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Daily Care Logged</p>
                        <p class="font-display text-xl font-extrabold mt-0.5">${readiness.todayCareDone} <span class="text-xs font-semibold muted-text">entries</span></p>
                    </div>
                </button>

                <button type="button" data-pet-tab-jump="vaccines" class="pet-studio-card bento-metric-orb gaze-target ${boxAnimClass} p-4 text-left flex flex-col justify-between gap-2 h-full" style="--stagger-i: 4; background: linear-gradient(145deg, rgba(16,185,129,0.16), transparent 80%);">
                    <div class="flex items-center justify-between">
                        <span class="text-2xl">💉</span>
                        ${readiness.overdueCount > 0
                            ? `<span class="med-status-badge med-badge-alert">${readiness.overdueCount} overdue</span>`
                            : `<span class="med-status-badge med-badge-healthy">Shield On</span>`}
                    </div>
                    <div>
                        <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Vaccines &amp; Shield</p>
                        <p class="font-display text-xl font-extrabold mt-0.5">${openVaccines} <span class="text-xs font-semibold muted-text">tracked</span></p>
                    </div>
                </button>

                <button type="button" data-pet-tab-jump="clinical" class="pet-studio-card bento-metric-orb gaze-target ${boxAnimClass} p-4 text-left flex flex-col justify-between gap-2 h-full" style="--stagger-i: 5; background: linear-gradient(145deg, rgba(56,189,248,0.16), transparent 80%);">
                    <div class="flex items-center justify-between">
                        <span class="text-2xl">⚖️</span>
                        ${latestWeight?.bcsScore ? `<span class="med-status-badge ${latestWeight.bcsScore >= 4 && latestWeight.bcsScore <= 5 ? "med-badge-healthy" : "med-badge-warn"}">BCS ${latestWeight.bcsScore}/9</span>` : ""}
                    </div>
                    <div>
                        <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Weight &amp; Meds</p>
                        <p class="font-display text-xl font-extrabold mt-0.5">
                            ${latestWeight ? `${escapeHtml(latestWeight.weightVal)} ${escapeHtml(latestWeight.weightUnit || playbook.weightUnit)}` : `${openMeds} meds`}
                        </p>
                    </div>
                </button>

                <button type="button" data-pet-tab-jump="grooming" class="pet-studio-card bento-metric-orb gaze-target ${boxAnimClass} p-4 text-left flex flex-col justify-between gap-2 h-full" style="--stagger-i: 6; background: linear-gradient(145deg, rgba(244,114,182,0.16), transparent 80%);">
                    <div class="flex items-center justify-between">
                        <span class="text-2xl">🛁</span>
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full subtle-card">Spa</span>
                    </div>
                    <div>
                        <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Grooming &amp; Supply</p>
                        <p class="font-display text-xl font-extrabold mt-0.5">${openGroom} <span class="text-xs font-semibold muted-text">scheduled</span></p>
                    </div>
                </button>
            </section>

            <!-- 5. STUDIO SUB-TAB NAVIGATION -->
            <section class="flex flex-wrap items-center justify-between gap-3">
                <div class="subtab-bar">
                    ${[
                        { id: "daily",    label: "🐾 Daily Care & Triage",       show: true },
                        { id: "vaccines", label: `💉 Vaccines & Shield (${vaccineShieldItems.length})`, show: petFlags.vet || true },
                        { id: "clinical", label: `🩺 Clinical, Meds & Weight`,   show: petFlags.meds || petFlags.vet || true },
                        { id: "grooming", label: `🛁 Grooming & Supplies (${groomingItems.length})`, show: petFlags.grooming || petFlags.feeding || true }
                    ].filter((t) => t.show).map((tab) => `
                        <button type="button" data-pet-subtab="${tab.id}" class="subtab-btn ${activePetTab === tab.id ? "active font-bold" : ""}">
                            ${escapeHtml(tab.label)}
                        </button>
                    `).join("")}
                </div>
            </section>

            <!-- 6. ACTIVE SUB-TAB WORKSPACE -->
            <section id="pet-studio-workspace">
                ${activePetTab === "daily" ? renderDailyCareTab(focusedPet, speciesMeta, playbook, allPetRecords, todayISO) : ""}
                ${activePetTab === "vaccines" ? renderVaccinesTab(focusedPet, speciesMeta, vaccineShieldItems, highlightId) : ""}
                ${activePetTab === "clinical" ? renderClinicalTab(focusedPet, playbook, weightLogs, prevWeight, medItems, allPetRecords, highlightId) : ""}
                ${activePetTab === "grooming" ? renderGroomingTab(focusedPet, groomingItems) : ""}
            </section>
        </div>
    `;

    bindPetCareEvents(container, navigate, focusedPet, petProfiles, speciesMeta, playbook);

    if (highlightId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(highlightId);
            const targetEl = container.querySelector(`#pet-studio-workspace [data-pet-card="${safeId}"]`)
                || container.querySelector(`[data-pet-card="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// SUB-TAB 1: DAILY CARE & VETERINARY TRIAGE CHECK-IN
// ============================================================================

function renderDailyCareTab(focusedPet, speciesMeta, playbook, allRecords, todayISO) {
    const todayLogs = allRecords
        .filter((r) => r.completedDate === todayISO || (r.startDate === todayISO && r.completed) || r.category === "Daily Wellness" && r.startDate === todayISO)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

    const latestTriage = allRecords
        .filter((r) => r.category === "Daily Wellness")
        .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0))[0] || null;

    const triageIsToday = latestTriage?.startDate === todayISO;

    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <!-- Left: Species-Tailored 1-Tap Care Buttons + Today's Log -->
            <div class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg flex items-center gap-2">
                            <span>${speciesMeta.icon}</span>
                            <span>1-Tap ${escapeHtml(speciesMeta.label)} Care Log</span>
                        </h2>
                        <p class="text-xs muted-text">Tap once to record today's feeding, hydration, walks, or habitat checks.</p>
                    </div>
                    <button type="button" class="pet-quick-add-cat btn-secondary px-3 py-1.5 rounded-full text-xs font-bold" data-cat="Feeding & Supplies">+ Custom</button>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    ${playbook.quickLogs.map((q) => `
                        <button
                            type="button"
                            class="pet-instant-log-btn subtle-card p-3.5 text-left flex flex-col justify-between gap-2 hover:border-orange-400 transition-all cursor-pointer"
                            data-instant-cat="${escapeHtml(q.cat)}"
                            data-instant-title="${escapeHtml(q.title)}"
                        >
                            <span class="text-2xl">${q.icon}</span>
                            <span class="text-xs font-bold leading-snug">${escapeHtml(q.title)}</span>
                        </button>
                    `).join("")}
                </div>

                <div class="pt-3 border-t app-border space-y-2.5">
                    <div class="flex items-center justify-between">
                        <h3 class="text-xs font-extrabold uppercase tracking-wider muted-text">Today's Care Timeline (${todayLogs.length})</h3>
                        <span class="text-[11px] muted-text">${escapeHtml(formatDateShort(todayISO))}</span>
                    </div>
                    ${todayLogs.length === 0 ? `
                        <div class="subtle-card p-6 text-center text-xs muted-text">
                            No care entries logged yet today. Tap any button above to start ${escapeHtml(focusedPet?.name || "your pet")}'s daily rhythm!
                        </div>
                    ` : `
                        <div class="space-y-2 max-h-80 overflow-y-auto custom-scroll pr-1">
                            ${todayLogs.map((item) => renderCompactLogRow(item)).join("")}
                        </div>
                    `}
                </div>
            </div>

            <!-- Right: Veterinary Daily Triage Check-In (Appetite, Energy, Stool) -->
            <div ${triageIsToday && latestTriage ? `data-pet-card="${escapeHtml(latestTriage.id)}"` : ""} class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div class="flex items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">🩺 Daily Vet Triage Check</h2>
                        <p class="text-xs muted-text">The 3 daily signals veterinarians ask about first.</p>
                    </div>
                    ${triageIsToday ? `<span class="med-status-badge med-badge-healthy">✓ Logged Today</span>` : ""}
                </div>

                <form id="pet-triage-form" class="space-y-3.5">
                    <div>
                        <label class="block text-[11px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Appetite &amp; Hydration</label>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${["Eager 😋", "Normal 🙂", "Picky / Low 😕"].map((opt) => {
                                const active = (triageIsToday ? latestTriage.appetite : "Eager 😋") === opt;
                                return `
                                    <label class="cursor-pointer">
                                        <input type="radio" name="appetite" value="${escapeHtml(opt)}" class="sr-only peer" ${active ? "checked" : ""}>
                                        <span class="block text-center px-2 py-2 rounded-2xl text-[11px] font-bold subtle-card peer-checked:bg-emerald-500/20 peer-checked:border-emerald-500/60 peer-checked:text-emerald-700 dark:peer-checked:text-emerald-300 transition-all">${escapeHtml(opt)}</span>
                                    </label>
                                `;
                            }).join("")}
                        </div>
                    </div>

                    <div>
                        <label class="block text-[11px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Energy &amp; Mood</label>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${["Playful ⚡", "Calm / Cozy 💛", "Lethargic 🛌"].map((opt) => {
                                const active = (triageIsToday ? latestTriage.energy : "Playful ⚡") === opt;
                                return `
                                    <label class="cursor-pointer">
                                        <input type="radio" name="energy" value="${escapeHtml(opt)}" class="sr-only peer" ${active ? "checked" : ""}>
                                        <span class="block text-center px-2 py-2 rounded-2xl text-[11px] font-bold subtle-card peer-checked:bg-sky-500/20 peer-checked:border-sky-500/60 peer-checked:text-sky-700 dark:peer-checked:text-sky-300 transition-all">${escapeHtml(opt)}</span>
                                    </label>
                                `;
                            }).join("")}
                        </div>
                    </div>

                    <div>
                        <label class="block text-[11px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Stool / Habitat Output</label>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${["Healthy ✓", "Soft / Watch 👀", "Needs Vet ⚠️"].map((opt) => {
                                const active = (triageIsToday ? latestTriage.stool : "Healthy ✓") === opt;
                                return `
                                    <label class="cursor-pointer">
                                        <input type="radio" name="stool" value="${escapeHtml(opt)}" class="sr-only peer" ${active ? "checked" : ""}>
                                        <span class="block text-center px-2 py-2 rounded-2xl text-[11px] font-bold subtle-card peer-checked:bg-amber-500/20 peer-checked:border-amber-500/60 peer-checked:text-amber-700 dark:peer-checked:text-amber-300 transition-all">${escapeHtml(opt)}</span>
                                    </label>
                                `;
                            }).join("")}
                        </div>
                    </div>

                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Symptom or Behavior Note (Optional)</label>
                        <input name="notes" value="${triageIsToday ? escapeHtml(latestTriage.notes || "") : ""}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="e.g., Great walk, scratching ear slightly, loved salmon treat...">
                    </div>

                    <button type="submit" class="btn-primary w-full py-2.5 rounded-full text-xs font-bold">
                        ${triageIsToday ? "Update Today's Vet Triage" : "Save Today's Vet Triage"}
                    </button>
                </form>

                ${latestTriage && !triageIsToday ? `
                    <div data-pet-card="${escapeHtml(latestTriage.id)}" class="subtle-card p-3 text-xs space-y-1">
                        <p class="text-[10.5px] font-extrabold uppercase muted-text">Last Check-In (${escapeHtml(formatDateShort(latestTriage.startDate))})</p>
                        <p class="font-semibold">${escapeHtml(latestTriage.appetite || "")} • ${escapeHtml(latestTriage.energy || "")} • ${escapeHtml(latestTriage.stool || "")}</p>
                        ${latestTriage.notes ? `<p class="muted-text italic">"${escapeHtml(latestTriage.notes)}"</p>` : ""}
                    </div>
                ` : ""}
            </div>
        </div>
    `;
}

// ============================================================================
// SUB-TAB 2: VACCINES & PREVENTATIVE SHIELD (START DATE -> DUE DATE)
// ============================================================================

function renderVaccinesTab(focusedPet, speciesMeta, items, highlightId = "") {
    const sorted = [...items].sort((a, b) =>
        Number(Boolean(a.completed)) - Number(Boolean(b.completed))
        || (a.dueDate || "9999").localeCompare(b.dueDate || "9999")
    );
    const activeList = sorted.filter((i) => !i.completed);
    const historyList = sorted.filter((i) => i.completed);
    const shownHistory = historyList.slice(0, 12);
    if (highlightId && !shownHistory.some((x) => x.id === highlightId)) {
        const extraMatch = historyList.find((x) => x.id === highlightId);
        if (extraMatch) shownHistory.push(extraMatch);
    }

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="font-display font-bold text-lg">💉 Vaccines &amp; Parasite Protection Shield</h2>
                        <p class="text-xs muted-text">Track Given Date, Next Due Date, and auto-rescheduling boosters for ${escapeHtml(focusedPet?.name || "your pets")}.</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" id="pet-tab-preset-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">
                            ✨ Load ${escapeHtml(speciesMeta.label)} Preset Pack
                        </button>
                        <button type="button" class="pet-quick-add-cat btn-primary px-4 py-2 rounded-full text-xs font-bold" data-cat="Vet & Vaccine">
                            + Add Vaccine / Shield
                        </button>
                    </div>
                </div>

                ${activeList.length === 0 ? `
                    <div class="subtle-card p-8 text-center space-y-2.5">
                        <div class="text-4xl">🛡️</div>
                        <p class="font-bold text-sm">No active vaccines or preventatives scheduled</p>
                        <p class="text-xs muted-text max-w-md mx-auto">Use the 1-tap <strong>${escapeHtml(speciesMeta.label)} Preset Pack</strong> to pre-fill standard vaccines and monthly shields with automatic due dates.</p>
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        ${activeList.map((item) => renderVetRecordCard(item)).join("")}
                    </div>
                `}
            </section>

            ${historyList.length > 0 ? `
                <section class="surface-card rounded-3xl p-5 space-y-3">
                    <h3 class="font-display font-bold text-base">📋 Completed Immunization &amp; Shield History (${historyList.length})</h3>
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${shownHistory.map((item) => renderVetRecordCard(item)).join("")}
                    </div>
                </section>
            ` : ""}
        </div>
    `;
}

// ============================================================================
// SUB-TAB 3: CLINICAL — WEIGHT / BCS (1–9), MEDICATIONS & VET HISTORY
// ============================================================================

function renderClinicalTab(focusedPet, playbook, weightLogs, prevWeight, medItems, allRecords, highlightId = "") {
    const latestWeight = weightLogs[weightLogs.length - 1] || null;
    const unit = latestWeight?.weightUnit || playbook.weightUnit;
    const delta = latestWeight && prevWeight
        ? Math.round((Number(latestWeight.weightVal) - Number(prevWeight.weightVal)) * 10) / 10
        : null;

    const bcsVal = Number(latestWeight?.bcsScore) || 5;
    const bcsMeta = BCS_GUIDE.find((b) => b.score === bcsVal) || BCS_GUIDE[4];
    const bcsPinPct = ((bcsVal - 1) / 8) * 100;

    const totalVetCost = allRecords.reduce((sum, i) => sum + (Number(i.price) || 0), 0);

    const sortedMeds = [...medItems].sort((a, b) =>
        Number(Boolean(a.completed)) - Number(Boolean(b.completed))
        || (a.dueDate || "9999").localeCompare(b.dueDate || "9999")
    );

    const shownWeightPills = weightLogs.slice(-5).reverse();
    if (highlightId && !shownWeightPills.some((w) => w.id === highlightId)) {
        const extraWeight = weightLogs.find((w) => w.id === highlightId);
        if (extraWeight) shownWeightPills.push(extraWeight);
    }

    return `
        <div class="space-y-5">
            <!-- Weight & Body Condition Score (1–9) Clinical Panel -->
            <section class="surface-card med-clinical-panel rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="font-display font-bold text-lg">⚖️ Weight &amp; Body Condition Score (BCS 1–9)</h2>
                        <p class="text-xs muted-text">Track weight shifts and veterinary ideal body score (4–5/9 is the healthy target zone).</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Total Care Spend: ${formatCurrency(totalVetCost)}</span>
                        <button type="button" class="pet-quick-add-cat btn-primary px-4 py-2 rounded-full text-xs font-bold" data-cat="Vitals & Weight">
                            + Log Weigh-In
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    <!-- Latest Weight & BCS Gauge -->
                    <div class="subtle-card p-4 lg:col-span-5 flex flex-col justify-between gap-4">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Latest Recorded Weight</p>
                                <p class="font-display text-3xl font-extrabold mt-0.5">
                                    ${latestWeight ? `${escapeHtml(latestWeight.weightVal)} <span class="text-sm font-bold muted-text">${escapeHtml(unit)}</span>` : "—"}
                                </p>
                                <p class="text-[11px] muted-text mt-0.5">
                                    ${latestWeight ? `Measured ${escapeHtml(formatDateShort(latestWeight.startDate || latestWeight.dueDate))}` : "Log your first weigh-in to start tracking trends"}
                                </p>
                            </div>
                            ${delta !== null ? `
                                <span class="med-delta-chip ${Math.abs(delta) < 0.5 ? "med-delta-good" : "med-delta-warn"}">
                                    ${delta > 0 ? `+${delta}` : delta} ${escapeHtml(unit)}
                                </span>
                            ` : ""}
                        </div>

                        <!-- Veterinary 1–9 Body Condition Score Bullet Track -->
                        <div class="space-y-2">
                            <div class="flex items-center justify-between text-xs">
                                <span class="font-bold">Body Condition Score (BCS)</span>
                                <span class="med-status-badge ${bcsMeta.zone === "ideal" ? "med-badge-healthy" : "med-badge-warn"}">
                                    ${latestWeight?.bcsScore ? `${bcsVal}/9 • ${bcsMeta.label}` : "Ideal Target: 4–5/9"}
                                </span>
                            </div>
                            <div class="med-bullet-track">
                                <div class="med-bullet-healthy-zone" style="left: 34%; width: 22%;" title="Ideal Veterinary Zone (4–5/9)"></div>
                                ${latestWeight?.bcsScore ? `<div class="med-bullet-pin" style="left: ${bcsPinPct.toFixed(1)}%;" title="BCS ${bcsVal}/9"></div>` : ""}
                            </div>
                            <div class="flex justify-between text-[10px] muted-text font-semibold">
                                <span>1 Thin</span>
                                <span class="text-emerald-600 dark:text-emerald-400 font-bold">4–5 Ideal</span>
                                <span>9 Overweight</span>
                            </div>
                        </div>
                    </div>

                    <!-- Weight Trend Sparkline & History -->
                    <div class="subtle-card p-4 lg:col-span-7 flex flex-col justify-between gap-3">
                        <div class="flex items-center justify-between">
                            <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Weight Trend (${weightLogs.length} weigh-in${weightLogs.length === 1 ? "" : "s"})</p>
                        </div>

                        ${weightLogs.length >= 2 ? renderWeightSparkline(weightLogs, unit) : `
                            <div class="py-6 text-center text-xs muted-text">
                                Log at least 2 weigh-ins to see ${escapeHtml(focusedPet?.name || "your pet")}'s growth &amp; weight curve.
                            </div>
                        `}

                        ${weightLogs.length > 0 ? `
                            <div class="flex flex-wrap gap-1.5 pt-2 border-t app-border">
                                ${shownWeightPills.map((w) => `
                                    <button type="button" data-pet-card="${escapeHtml(w.id)}" class="pet-edit-btn text-[11px] font-semibold px-2.5 py-1 rounded-full subtle-card hover:border-indigo-400 transition-colors" data-pet-id="${escapeHtml(w.id)}" title="Edit weigh-in">
                                        ${escapeHtml(formatDateShort(w.startDate || w.dueDate))}: <strong>${escapeHtml(w.weightVal)} ${escapeHtml(w.weightUnit || unit)}</strong>${w.bcsScore ? ` (BCS ${w.bcsScore})` : ""}
                                    </button>
                                `).join("")}
                            </div>
                        ` : ""}
                    </div>
                </div>
            </section>

            <!-- Active Prescriptions & Supplements -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-lg">💊 Prescriptions &amp; Supplements (${sortedMeds.length})</h2>
                        <p class="text-xs muted-text">Track dosage, Start Date, Refill / Next Dose Due Date, and vet instructions.</p>
                    </div>
                    <button type="button" class="pet-quick-add-cat btn-primary px-4 py-2 rounded-full text-xs font-bold" data-cat="Medication">
                        + Add Medication
                    </button>
                </div>

                ${sortedMeds.length === 0 ? `
                    <div class="subtle-card p-7 text-center text-xs muted-text">
                        No pet medications or supplements logged yet. Add prescriptions, antibiotics, or joint/coat vitamins here.
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        ${sortedMeds.map((item) => renderVetRecordCard(item)).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

function renderWeightSparkline(logs, unit) {
    const recent = logs.slice(-8);
    const vals = recent.map((l) => Number(l.weightVal) || 0);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(0.5, maxV - minV);
    const padX = 24;
    const padY = 18;
    const width = 420;
    const height = 110;

    const points = recent.map((l, idx) => {
        const x = recent.length === 1
            ? width / 2
            : padX + (idx / (recent.length - 1)) * (width - padX * 2);
        const y = height - padY - (((Number(l.weightVal) - minV) / span) * (height - padY * 2));
        return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), val: l.weightVal, date: formatDateShort(l.startDate || l.dueDate) };
    });

    const polyLine = points.map((p) => `${p.x},${p.y}`).join(" ");
    const areaPath = `M ${points[0].x},${height - padY} L ${points.map((p) => `${p.x},${p.y}`).join(" L ")} L ${points[points.length - 1].x},${height - padY} Z`;

    return `
        <svg viewBox="0 0 ${width} ${height}" class="w-full h-28 overflow-visible">
            <defs>
                <linearGradient id="petWeightArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#10b981" stop-opacity="0.34"/>
                    <stop offset="100%" stop-color="#10b981" stop-opacity="0.02"/>
                </linearGradient>
            </defs>
            <path d="${areaPath}" fill="url(#petWeightArea)"></path>
            <polyline fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${polyLine}"></polyline>
            ${points.map((p) => `
                <g>
                    <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#ffffff" stroke="#10b981" stroke-width="2.5"></circle>
                    <text x="${p.x}" y="${Math.max(11, p.y - 9)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="currentColor">${escapeHtml(p.val)}${escapeHtml(unit)}</text>
                </g>
            `).join("")}
        </svg>
    `;
}

// ============================================================================
// SUB-TAB 4: GROOMING, SPA & SUPPLIES
// ============================================================================

function renderGroomingTab(focusedPet, items) {
    const sorted = [...items].sort((a, b) =>
        Number(Boolean(a.completed)) - Number(Boolean(b.completed))
        || (a.dueDate || "9999").localeCompare(b.dueDate || "9999")
    );

    return `
        <section class="surface-card rounded-3xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="font-display font-bold text-lg">🛁 Grooming, Spa &amp; Supply Restocks</h2>
                    <p class="text-xs muted-text">Baths, nail trims, dental brushing, habitat cleans, and food/litter restock dates.</p>
                </div>
                <div class="flex gap-2">
                    <button type="button" class="pet-quick-add-cat btn-secondary px-3.5 py-2 rounded-full text-xs font-bold" data-cat="Feeding & Supplies">
                        + Supply Restock
                    </button>
                    <button type="button" class="pet-quick-add-cat btn-primary px-4 py-2 rounded-full text-xs font-bold" data-cat="Grooming">
                        + Add Grooming / Spa
                    </button>
                </div>
            </div>

            ${sorted.length === 0 ? `
                <div class="subtle-card p-8 text-center space-y-2">
                    <div class="text-4xl">🛁</div>
                    <p class="font-bold text-sm">No grooming or supply schedules yet</p>
                    <p class="text-xs muted-text">Add nail trims, baths, filter changes, or food bag restock reminders with repeating due dates.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${sorted.map((item) => renderVetRecordCard(item)).join("")}
                </div>
            `}
        </section>
    `;
}

// ============================================================================
// SHARED VETERINARY RECORD CARD & COMPACT DAILY ROW
// ============================================================================

function renderVetRecordCard(item) {
    const pet = getProfileById(item.profileId);
    const catMeta = PET_CATEGORIES.find((c) => c.id === item.category) || PET_CATEGORIES[0];
    const status = getDueStatusBadge(item);
    const hasRepeat = Number(item.repeatDays) > 0;

    return `
        <article data-pet-card="${escapeHtml(item.id)}" class="subtle-card p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-70" : ""}">
            <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${catMeta.badge}">${catMeta.icon} ${escapeHtml(catMeta.label)}</span>
                        <span class="med-status-badge ${status.cls}">${escapeHtml(status.label)}</span>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" class="pet-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-pet-id="${escapeHtml(item.id)}" title="Edit record">
                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                        </button>
                        ${canDeletePetRecord(item) ? `
                            <button type="button" class="pet-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-pet-id="${escapeHtml(item.id)}" title="Delete record">
                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                            </button>
                        ` : ""}
                    </div>
                </div>

                <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">
                    ${escapeHtml(item.title)}
                </h3>

                <!-- Start / Given Date -> Next Due Date Timeline Box -->
                <div class="rounded-2xl px-3 py-2 bg-white/35 dark:bg-white/5 border app-border text-[11px] space-y-1">
                    ${item.startDate ? `
                        <p class="flex justify-between gap-2">
                            <span class="muted-text font-semibold">Start / Given:</span>
                            <span class="font-bold">${escapeHtml(formatDateShort(item.startDate))}</span>
                        </p>
                    ` : ""}
                    ${item.dueDate ? `
                        <p class="flex justify-between gap-2">
                            <span class="muted-text font-semibold">Next Due Date:</span>
                            <span class="font-extrabold ${status.state === "overdue" ? "text-rose-500" : status.state === "soon" ? "text-amber-600 dark:text-amber-300" : ""}">
                                ${escapeHtml(formatDateShort(item.dueDate))}
                            </span>
                        </p>
                    ` : ""}
                    ${hasRepeat ? `
                        <p class="flex justify-between gap-2">
                            <span class="muted-text font-semibold">Cycle:</span>
                            <span class="font-bold text-indigo-600 dark:text-indigo-300">🔁 ${escapeHtml(getRepeatLabel(item.repeatDays))}</span>
                        </p>
                    ` : ""}
                </div>

                <div class="text-xs muted-text space-y-1">
                    ${item.dosage ? `<p>💊 Dosage: <strong class="secondary-text">${escapeHtml(item.dosage)}</strong></p>` : ""}
                    ${item.location ? `<p class="flex items-start gap-1 flex-wrap"><span class="flex-shrink-0">🏥 Clinic / Place:</span> ${renderLocationLinkHtml(item.location)}${item.vetDoctor ? `<span class="secondary-text font-semibold">(${escapeHtml(item.vetDoctor)})</span>` : ""}</p>` : ""}
                    ${item.price ? `<p class="font-semibold text-teal-600 dark:text-teal-400">Cost: ${formatCurrency(item.price)}</p>` : ""}
                    ${pet ? `
                        <div class="inline-flex items-center gap-1.5 pt-0.5">
                            ${renderAnimatedAvatar(pet.avatar, { size: "xs", photoUrl: pet.photoUrl || "", name: pet.name, interactive: false })}
                            <span class="font-semibold">${escapeHtml(pet.name)}</span>
                        </div>
                    ` : ""}
                    ${item.notes ? `<p class="secondary-text pt-0.5 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                </div>
            </div>

            <!-- Action Footer -->
            <div class="flex flex-wrap items-center gap-1.5 pt-2.5 border-t app-border">
                ${!item.completed ? `
                    <button type="button" class="pet-complete-advance-btn btn-primary flex-1 py-1.5 px-3 rounded-full text-[11px] font-bold" data-pet-id="${escapeHtml(item.id)}">
                        ${hasRepeat ? "✓ Done & Schedule Next" : "✓ Mark Done"}
                    </button>
                    ${item.dueDate ? `
                        <button type="button" class="pet-add-cal-btn btn-secondary py-1.5 px-3 rounded-full text-[11px] font-bold" data-pet-id="${escapeHtml(item.id)}" title="Sync due date to Calendar & Alerts">
                            📅 Sync
                        </button>
                    ` : ""}
                ` : `
                    <button type="button" class="pet-reopen-btn btn-secondary flex-1 py-1.5 px-3 rounded-full text-[11px] font-bold" data-pet-id="${escapeHtml(item.id)}">
                        ↩ Reopen
                    </button>
                `}
            </div>
        </article>
    `;
}

function renderCompactLogRow(item) {
    const pet = getProfileById(item.profileId);
    const catMeta = PET_CATEGORIES.find((c) => c.id === item.category) || { icon: "🐾", label: item.category || "Care" };
    return `
        <div data-pet-card="${escapeHtml(item.id)}" class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-base flex-shrink-0">${catMeta.icon}</span>
                <div class="min-w-0">
                    <p class="font-bold text-xs sm:text-sm truncate">${escapeHtml(item.title)}</p>
                    <p class="text-[11px] muted-text truncate">
                        ${escapeHtml(catMeta.label)}${pet ? ` • ${escapeHtml(pet.name)}` : ""}${item.notes ? ` • ${escapeHtml(item.notes)}` : ""}
                    </p>
                </div>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
                <button type="button" class="pet-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-pet-id="${escapeHtml(item.id)}" title="Edit">
                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                </button>
                ${canDeletePetRecord(item) ? `
                    <button type="button" class="pet-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-pet-id="${escapeHtml(item.id)}" title="Delete">
                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                    </button>
                ` : ""}
            </div>
        </div>
    `;
}

// ============================================================================
// MODALS: ADD / EDIT VETERINARY RECORD & 1-TAP SPECIES PRESET PACK
// ============================================================================

function buildPetProfileOptions(selectedId, petProfiles) {
    const opts = [];
    if (petProfiles.length > 0) {
        petProfiles.forEach((p) => {
            const sp = getSpeciesMeta(p.petType);
            opts.push(`<option value="${escapeHtml(p.id)}" ${selectedId === p.id ? "selected" : ""}>${sp.icon} ${escapeHtml(p.name)} (${escapeHtml(sp.label)})</option>`);
        });
    }
    opts.push(`<option value="all" ${selectedId === "all" || petProfiles.length === 0 ? "selected" : ""}>🐾 All Household Pets</option>`);
    return opts.join("");
}

function openPetRecordModal({ existing = null, defaultCategory = "Vet & Vaccine", focusedPet = null, petProfiles = [] } = {}) {
    const isEdit = Boolean(existing);
    const today = getTodayISO();
    const initCat = existing?.category || defaultCategory;
    const defaultPetId = existing?.profileId || focusedPet?.id || petProfiles[0]?.id || "all";
    const defaultPlaybook = getSpeciesPlaybook(focusedPet?.petType);
    const initRepeat = Number(existing?.repeatDays) || (initCat === "Preventative" ? 30 : initCat === "Vet & Vaccine" ? 365 : 0);
    const initStart = existing?.startDate || today;
    const initDue = existing?.dueDate || (initRepeat > 0 ? addDaysISO(initStart, initRepeat) : today);

    openModal(isEdit ? `Edit Vet / Care Record` : `🩺 Add Veterinary / Pet Care Record`, `
        <form id="pet-record-form" class="space-y-3.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Care Category *</label>
                    <select name="category" id="pet-rec-cat" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                        ${PET_CATEGORIES.map((c) => `
                            <option value="${escapeHtml(c.id)}" ${initCat === c.id ? "selected" : ""}>${c.icon} ${escapeHtml(c.label)}</option>
                        `).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">For Pet</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                        ${buildPetProfileOptions(defaultPetId, petProfiles)}
                    </select>
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Title *</label>
                <input name="title" required value="${escapeHtml(existing?.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Annual Rabies Booster, Heartworm Chew, Nail Trim, Weight Check">
            </div>

            <!-- Weight & BCS Fields (Shown for Vitals & Weight) -->
            <div id="pet-weight-fields-wrap" class="${initCat === "Vitals & Weight" ? "" : "hidden"} subtle-card p-3.5 space-y-2.5">
                <p class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-300">⚖️ Weight &amp; Body Condition Score</p>
                <div class="grid grid-cols-3 gap-2">
                    <div>
                        <label class="block text-[11px] muted-text mb-1">Weight</label>
                        <input type="number" step="0.1" min="0" name="weightVal" value="${escapeHtml(String(existing?.weightVal || ""))}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs" placeholder="e.g., 24.5">
                    </div>
                    <div>
                        <label class="block text-[11px] muted-text mb-1">Unit</label>
                        <select name="weightUnit" class="app-input w-full px-2.5 py-2 rounded-xl text-xs">
                            ${["lbs", "kg", "g"].map((u) => `<option value="${u}" ${(existing?.weightUnit || defaultPlaybook.weightUnit) === u ? "selected" : ""}>${u}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] muted-text mb-1">BCS (1–9)</label>
                        <select name="bcsScore" class="app-input w-full px-2.5 py-2 rounded-xl text-xs">
                            ${BCS_GUIDE.map((b) => `<option value="${b.score}" ${(Number(existing?.bcsScore) || 5) === b.score ? "selected" : ""}>${b.score}/9 ${b.label}</option>`).join("")}
                        </select>
                    </div>
                </div>
            </div>

            <!-- Start / Given Date, Next Due Date & Auto-Repeat -->
            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">📅 Schedule &amp; Due-Date Tracker</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Start / Given Date</label>
                        <input type="date" name="startDate" id="pet-rec-start" value="${escapeHtml(initStart)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Next Due / Booster Date</label>
                        <input type="date" name="dueDate" id="pet-rec-due" value="${escapeHtml(initDue)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                    </div>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Repeat Interval (Auto-calculates Next Due Date)</label>
                    <select name="repeatDays" id="pet-rec-repeat" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${REPEAT_OPTIONS.map((r) => `<option value="${r.days}" ${initRepeat === r.days ? "selected" : ""}>${escapeHtml(r.label)}</option>`).join("")}
                    </select>
                </div>
            </div>

            <!-- Dosage, Clinic, Doctor & Cost -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input name="dosage" value="${escapeHtml(existing?.dosage || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Dosage / Frequency (e.g., 1 chew monthly)">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(existing?.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Cost ($) — optional">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input name="location" value="${escapeHtml(existing?.location || focusedPet?.vetClinic || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Vet Clinic / Groomer / Address">
                <input name="vetDoctor" value="${escapeHtml(existing?.vetDoctor || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Veterinarian / Specialist Name">
            </div>

            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Lot #, reactions, dietary notes, follow-up instructions...">${escapeHtml(existing?.notes || "")}</textarea>

            ${!isEdit ? `
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="syncCalendar" class="app-checkbox" checked>
                    <span>📅 Also add Next Due Date to Household Calendar &amp; Alerts</span>
                </label>
            ` : ""}

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="pet-rec-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Changes" : "Save Record"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const catSel = bodyEl.querySelector("#pet-rec-cat");
            const weightWrap = bodyEl.querySelector("#pet-weight-fields-wrap");
            const startInp = bodyEl.querySelector("#pet-rec-start");
            const dueInp = bodyEl.querySelector("#pet-rec-due");
            const repeatSel = bodyEl.querySelector("#pet-rec-repeat");

            const autoComputeDue = () => {
                const days = Number(repeatSel?.value) || 0;
                if (days > 0 && startInp?.value && dueInp) {
                    dueInp.value = addDaysISO(startInp.value, days);
                }
            };

            catSel?.addEventListener("change", () => {
                weightWrap?.classList.toggle("hidden", catSel.value !== "Vitals & Weight");
            });
            startInp?.addEventListener("change", autoComputeDue);
            repeatSel?.addEventListener("change", autoComputeDue);

            bodyEl.querySelector("#pet-rec-cancel")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#pet-record-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const category = String(fd.get("category") || "Vet & Vaccine");
                const title = String(fd.get("title") || "").trim();
                if (!title) return;

                const startDate = String(fd.get("startDate") || "");
                const dueDate = String(fd.get("dueDate") || "");
                const repeatDays = Math.max(0, parseInt(fd.get("repeatDays"), 10) || 0);
                const profileId = String(fd.get("profileId") || "all");
                const isWeightEntry = category === "Vitals & Weight";

                const payload = {
                    moduleType: "pet_care",
                    category,
                    title,
                    profileId,
                    startDate,
                    dueDate,
                    repeatDays,
                    dosage: String(fd.get("dosage") || "").trim(),
                    price: parseFloat(fd.get("price")) || 0,
                    location: String(fd.get("location") || "").trim(),
                    vetDoctor: String(fd.get("vetDoctor") || "").trim(),
                    weightVal: isWeightEntry ? (parseFloat(fd.get("weightVal")) || 0) : (existing?.weightVal || 0),
                    weightUnit: isWeightEntry ? String(fd.get("weightUnit") || "lbs") : (existing?.weightUnit || ""),
                    bcsScore: isWeightEntry ? (parseInt(fd.get("bcsScore"), 10) || 5) : (existing?.bcsScore || 0),
                    notes: String(fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                try {
                    if (isEdit && existing?.id) {
                        await updateDoc(householdDocRef(state.householdId, "extras", existing.id), payload);
                        showToast(`Updated "${title}"!`, "success");
                    } else {
                        await addDoc(householdCol(state.householdId, "extras"), {
                            ...payload,
                            completed: isWeightEntry,
                            completedDate: isWeightEntry ? (startDate || today) : "",
                            isPrivate: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });

                        if (fd.get("syncCalendar") === "on" && dueDate && !isWeightEntry) {
                            const pet = getProfileById(profileId);
                            await addDoc(householdCol(state.householdId, "reminders"), {
                                title: `🐾 ${pet ? `${pet.name}: ` : ""}${title}`,
                                type: "family_event",
                                date: dueDate,
                                recurring: repeatDays === 30 ? "monthly" : repeatDays === 365 ? "yearly" : "once",
                                profileId,
                                completed: false,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                        }

                        showToast(`Saved "${title}" to Pet Care Studio!`, "success");
                    }
                    closeModal();
                } catch (err) {
                    console.error("Pet record save error:", err);
                    showToast("Could not save pet record.", "error");
                }
            });
        }
    });
}

function openSpeciesPresetPackModal(focusedPet, speciesMeta, playbook, petProfiles) {
    const today = getTodayISO();
    const targetPetId = focusedPet?.id || petProfiles[0]?.id || "all";

    openModal(`✨ ${speciesMeta.icon} ${speciesMeta.label} Veterinary Preset Pack`, `
        <form id="pet-preset-form" class="space-y-4">
            <p class="text-xs muted-text">Select the vaccines, preventatives, and spa routines you want to track. Pick the last date given and NestKnot will auto-calculate every Next Due Date.</p>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Apply to Pet</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                        ${buildPetProfileOptions(targetPetId, petProfiles)}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold muted-text mb-1">Last Given / Start Date</label>
                    <input type="date" name="baseStartDate" value="${today}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            </div>

            <div class="space-y-2 max-h-72 overflow-y-auto custom-scroll pr-1">
                ${playbook.presets.map((pr, idx) => `
                    <label class="subtle-card p-3 flex items-start justify-between gap-2.5 cursor-pointer">
                        <span class="flex items-start gap-2.5 min-w-0">
                            <input type="checkbox" class="app-checkbox mt-0.5 pet-preset-cb" value="${idx}" checked>
                            <span class="min-w-0">
                                <span class="block text-xs font-extrabold">${escapeHtml(pr.title)}</span>
                                <span class="block text-[11px] muted-text">${escapeHtml(pr.category)} • 🔁 ${escapeHtml(getRepeatLabel(pr.repeatDays))}</span>
                                <span class="block text-[10.5px] secondary-text mt-0.5">${escapeHtml(pr.notes)}</span>
                            </span>
                        </span>
                    </label>
                `).join("")}
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="pet-preset-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Add Selected to Care Chart</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#pet-preset-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#pet-preset-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const profileId = String(fd.get("profileId") || "all");
                const startDate = String(fd.get("baseStartDate") || today);
                const chosenIdx = Array.from(bodyEl.querySelectorAll(".pet-preset-cb:checked")).map((cb) => Number(cb.value));

                if (chosenIdx.length === 0) {
                    showToast("Select at least one preset item.", "warning");
                    return;
                }

                for (const idx of chosenIdx) {
                    const pr = playbook.presets[idx];
                    if (!pr) continue;
                    const dueDate = pr.repeatDays > 0 ? addDaysISO(startDate, pr.repeatDays) : startDate;
                    await addDoc(householdCol(state.householdId, "extras"), {
                        moduleType: "pet_care",
                        title: pr.title,
                        category: pr.category,
                        startDate,
                        dueDate,
                        repeatDays: pr.repeatDays,
                        location: focusedPet?.vetClinic || "",
                        notes: pr.notes,
                        profileId,
                        completed: false,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }

                closeModal();
                activePetTab = "vaccines";
                showToast(`Added ${chosenIdx.length} ${speciesMeta.label} veterinary schedules! 🩺`, "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindPetCareEvents(container, navigate, focusedPet, petProfiles, speciesMeta, playbook) {
    const todayISO = getTodayISO();

    container.querySelector("#pet-open-cal-btn")?.addEventListener("click", () => navigate("calendar"));
    container.querySelector("#pet-create-profile-btn")?.addEventListener("click", () => openProfileModal(null));
    container.querySelector("#pet-edit-vetid-btn")?.addEventListener("click", () => {
        if (focusedPet) openProfileModal(focusedPet);
    });

    container.querySelector("#pet-add-record-btn")?.addEventListener("click", () => {
        openPetRecordModal({ defaultCategory: "Vet & Vaccine", focusedPet, petProfiles });
    });

    const openPack = () => openSpeciesPresetPackModal(focusedPet, speciesMeta, playbook, petProfiles);
    container.querySelector("#pet-preset-pack-btn")?.addEventListener("click", openPack);
    container.querySelector("#pet-tab-preset-btn")?.addEventListener("click", openPack);

    container.querySelectorAll("[data-pet-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedPetScope = btn.dataset.petPick || "auto";
            renderPetCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-pet-subtab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activePetTab = btn.dataset.petSubtab || "daily";
            renderPetCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-pet-tab-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activePetTab = btn.dataset.petTabJump || "daily";
            renderPetCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll(".pet-quick-add-cat").forEach((btn) => {
        btn.addEventListener("click", () => {
            openPetRecordModal({
                defaultCategory: btn.dataset.cat || "Vet & Vaccine",
                focusedPet,
                petProfiles
            });
        });
    });

    // 1-Tap Instant Care Logs
    container.querySelectorAll(".pet-instant-log-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const category = btn.dataset.instantCat || "Feeding & Supplies";
            const title = btn.dataset.instantTitle || "Pet Care";
            const rect = e.currentTarget.getBoundingClientRect();

            await addDoc(householdCol(state.householdId, "extras"), {
                moduleType: "pet_care",
                title,
                category,
                startDate: todayISO,
                dueDate: todayISO,
                completedDate: todayISO,
                repeatDays: 0,
                profileId: focusedPet?.id || petProfiles[0]?.id || "all",
                completed: true,
                isPrivate: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });

            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged "${title}" for ${focusedPet?.name || "your pet"}! ${speciesMeta.icon}`, "success");
        });
    });

    // Daily Vet Triage Check-In Form
    container.querySelector("#pet-triage-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.householdId) return;
        const fd = new FormData(e.target);
        const appetite = String(fd.get("appetite") || "Eager 😋");
        const energy = String(fd.get("energy") || "Playful ⚡");
        const stool = String(fd.get("stool") || "Healthy ✓");
        const notes = String(fd.get("notes") || "").trim();
        const targetPetId = focusedPet?.id || petProfiles[0]?.id || "all";

        const existingToday = (state.extras || []).find((x) =>
            x.moduleType === "pet_care"
            && x.category === "Daily Wellness"
            && x.startDate === todayISO
            && (x.profileId === targetPetId || targetPetId === "all")
        );

        const payload = {
            moduleType: "pet_care",
            category: "Daily Wellness",
            title: `Vet Triage: ${appetite} • ${energy} • ${stool}`,
            appetite,
            energy,
            stool,
            notes,
            startDate: todayISO,
            dueDate: todayISO,
            completedDate: todayISO,
            profileId: targetPetId,
            completed: true,
            updatedAt: serverTimestamp()
        };

        if (existingToday) {
            await updateDoc(householdDocRef(state.householdId, "extras", existingToday.id), payload);
            showToast("Updated today's vet triage check-in! 🩺", "success");
        } else {
            await addDoc(householdCol(state.householdId, "extras"), {
                ...payload,
                isPrivate: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            showToast("Saved today's vet triage check-in! 🩺", "success");
        }
    });

    // Complete & Auto-Schedule Next Booster / Cycle
    container.querySelectorAll(".pet-complete-advance-btn").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const item = (state.extras || []).find((x) => x.id === btn.dataset.petId);
            if (!item) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const repeatDays = Number(item.repeatDays) || 0;

            await updateDoc(householdDocRef(state.householdId, "extras", item.id), {
                completed: true,
                completedDate: todayISO,
                updatedAt: serverTimestamp()
            });

            if (repeatDays > 0) {
                const nextDue = addDaysISO(todayISO, repeatDays);
                await addDoc(householdCol(state.householdId, "extras"), {
                    moduleType: "pet_care",
                    title: item.title,
                    category: item.category,
                    startDate: todayISO,
                    dueDate: nextDue,
                    repeatDays,
                    dosage: item.dosage || "",
                    price: Number(item.price) || 0,
                    location: item.location || "",
                    vetDoctor: item.vetDoctor || "",
                    notes: item.notes || "",
                    profileId: item.profileId || "all",
                    completed: false,
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Completed! Next "${item.title}" auto-scheduled for ${formatDateShort(nextDue)} 🩺`, "success");
            } else {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked "${item.title}" complete!`, "success");
            }
        });
    });

    // Reopen completed record
    container.querySelectorAll(".pet-reopen-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            await updateDoc(householdDocRef(state.householdId, "extras", btn.dataset.petId), {
                completed: false,
                completedDate: "",
                updatedAt: serverTimestamp()
            });
            showToast("Reopened record.", "info");
        });
    });

    // 1-Tap Sync Due Date to Calendar / Reminders
    container.querySelectorAll(".pet-add-cal-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!state.householdId) return;
            const item = (state.extras || []).find((x) => x.id === btn.dataset.petId);
            if (!item || !item.dueDate) return;
            const pet = getProfileById(item.profileId);
            const repeatDays = Number(item.repeatDays) || 0;

            await addDoc(householdCol(state.householdId, "reminders"), {
                title: `🐾 ${pet ? `${pet.name}: ` : ""}${item.title}`,
                type: "family_event",
                date: item.dueDate,
                recurring: repeatDays === 30 ? "monthly" : repeatDays === 365 ? "yearly" : "once",
                profileId: item.profileId || "all",
                completed: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            showToast(`Added "${item.title}" (${formatDateShort(item.dueDate)}) to Calendar & Alerts! 📅`, "success");
        });
    });

    // Edit & Delete
    container.querySelectorAll(".pet-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = (state.extras || []).find((x) => x.id === btn.dataset.petId);
            if (item) openPetRecordModal({ existing: item, focusedPet, petProfiles });
        });
    });

    container.querySelectorAll(".pet-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = (state.extras || []).find((x) => x.id === btn.dataset.petId);
            const ok = await confirmDeleteModal({
                title: "Delete pet care record?",
                itemName: item?.title || "Record"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.petId));
            showToast("Removed pet care record.", "info");
        });
    });
}
