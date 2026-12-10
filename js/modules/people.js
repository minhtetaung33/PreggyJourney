// ============================================================================
// LumaLife — People & Family Management Module
// Multi-Profile Household, Multi-Role Life Stages & Specialty Trackers (No AI)
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp,
    arrayUnion
} from "../firebase.js";

import {
    RELATIONSHIPS,
    PROFILE_AVATARS,
    PROFILE_COLORS,
    LIFE_STAGES,
    TRACKABLE_MODULES,
    COMMON_ALLERGENS,
    DIETARY_RESTRICTIONS,
    BABY_MILESTONES_TEMPLATE,
    getRecommendedModulesForStages,
    calculateAgeInfo,
    getPregnancyWeekInfo
} from "../data-catalog.js";

import {
    state,
    setActiveProfile,
    isAdmin,
    isAdultOrCaregiver,
    getTodayISO,
    formatDateShort,
    escapeHtml
} from "../state.js";

import {
    getLifeStageModuleDiff,
    recordMedicationCompletion,
    evaluateCustomRules
} from "../rules-engine.js";

import {
    openModal,
    closeModal,
    openHouseholdSettingsModal,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

let selectedProfileId = null;
let activeProfileSubtab = "overview"; // 'overview' | 'trackers' | 'modules'

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderPeople(container, navigate) {
    if (!container) return;

    const profiles = state.profiles || [];
    if (selectedProfileId && !profiles.some((p) => p.id === selectedProfileId)) {
        selectedProfileId = null;
    }
    if (!selectedProfileId && profiles.length > 0) {
        selectedProfileId = state.activeProfileId !== "all"
            ? state.activeProfileId
            : profiles[0].id;
    }

    const selectedProfile = profiles.find((p) => p.id === selectedProfileId) || null;
    const canAdd = isAdultOrCaregiver();

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- MODULE HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col md:flex-row md:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(244,63,94,0.12), rgba(168,85,247,0.10));">
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-rose-500">People &amp; Household Profiles</p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">👨‍👩‍👧‍👦 Family, Care &amp; Profiles</h1>
                    <p class="text-sm muted-text mt-1">Manage everyone in your life—babies, kids, teens, adults, parents, older adults, caregivers, and pets—with profile-based tracking modules.</p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" id="people-sharing-btn" class="btn-secondary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold">
                        🤝 Sharing &amp; Roles
                    </button>
                    ${canAdd ? `
                        <button type="button" id="add-profile-btn" class="btn-primary px-5 py-2.5 rounded-xl text-xs sm:text-sm">
                            + Add Person / Pet
                        </button>
                    ` : ""}
                </div>
            </section>

            <!-- MAIN TWO-COLUMN LAYOUT -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                <!-- LEFT: PROFILE DIRECTORY LIST -->
                <aside class="lg:col-span-4 space-y-3">
                    <div class="flex items-center justify-between px-1">
                        <h2 class="font-display text-sm font-extrabold uppercase tracking-wider muted-text">
                            Household Members (${profiles.length})
                        </h2>
                    </div>

                    ${profiles.length === 0 ? `
                        <div class="surface-card rounded-3xl p-6 text-center space-y-3">
                            <div class="text-4xl">👨‍👩‍👧‍👦</div>
                            <p class="font-bold text-sm">No profiles created yet</p>
                            <p class="text-xs muted-text">Add yourself, family members, care recipients, or pets to personalize every module.</p>
                            ${canAdd ? `<button type="button" id="empty-add-profile-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ Create First Profile</button>` : ""}
                        </div>
                    ` : `
                        <div class="space-y-2.5">
                            ${profiles.map((p) => renderProfileListCard(p, p.id === selectedProfileId)).join("")}
                        </div>
                    `}
                </aside>

                <!-- RIGHT: SELECTED PROFILE DETAIL WORKSPACE -->
                <section class="lg:col-span-8">
                    ${selectedProfile
                        ? renderSelectedProfileWorkspace(selectedProfile)
                        : `
                            <div class="surface-card rounded-3xl p-10 text-center">
                                <div class="text-5xl mb-3">✨</div>
                                <h2 class="font-display text-xl font-bold">Select a profile to view details</h2>
                                <p class="text-sm muted-text mt-1">Manage life stages, allergies, medications, custom modules, and specialty logs.</p>
                            </div>
                        `
                    }
                </section>
            </div>
        </div>
    `;

    bindPeopleEvents(container, navigate, selectedProfile);
}

// ============================================================================
// PROFILE LIST CARD
// ============================================================================

function renderProfileListCard(profile, isSelected) {
    const rel = RELATIONSHIPS.find((r) => r.id === profile.relationship);
    const age = calculateAgeInfo(profile.dob);
    const stages = (profile.lifeStages || []).slice(0, 2).map((s) => LIFE_STAGES[s]?.label || s);
    const allergyCount = (profile.allergies || []).length;

    return `
        <button
            type="button"
            data-select-profile="${escapeHtml(profile.id)}"
            class="surface-card interactive-card w-full text-left p-4 rounded-2xl flex items-center gap-3.5 transition-all ${isSelected ? "ring-2 ring-offset-1" : ""}"
            style="${isSelected ? `border-color: ${escapeHtml(profile.color || "#7c3aed")}; --tw-ring-color: ${escapeHtml(profile.color || "#7c3aed")};` : ""}"
        >
            <div
                class="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 shadow-sm overflow-hidden"
                style="background: ${escapeHtml(profile.color || "#7c3aed")}22; border: 2px solid ${escapeHtml(profile.color || "#7c3aed")};"
            >
                ${profile.photoUrl
                    ? `<img src="${escapeHtml(profile.photoUrl)}" alt="${escapeHtml(profile.name)}" class="w-full h-full object-cover">`
                    : escapeHtml(profile.avatar || "👤")
                }
            </div>
            <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-2">
                    <p class="font-display font-bold text-base truncate">${escapeHtml(profile.name)}</p>
                    ${age.label ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full subtle-card flex-shrink-0">${escapeHtml(age.label)}</span>` : ""}
                </div>
                <p class="text-xs muted-text truncate mt-0.5">
                    ${rel ? `${rel.icon} ${rel.label}` : escapeHtml(profile.relationship || "Member")}
                    ${stages.length > 0 ? ` • ${escapeHtml(stages.join(", "))}` : ""}
                </p>
                <div class="flex flex-wrap gap-1.5 mt-1.5">
                    ${allergyCount > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300">⚠️ ${allergyCount} Allerg${allergyCount === 1 ? "y" : "ies"}</span>` : ""}
                    <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full app-pill">${(profile.enabledModules || []).length} modules</span>
                </div>
            </div>
        </button>
    `;
}

// ============================================================================
// SELECTED PROFILE DETAIL WORKSPACE
// ============================================================================

function renderSelectedProfileWorkspace(profile) {
    const rel = RELATIONSHIPS.find((r) => r.id === profile.relationship);
    const age = calculateAgeInfo(profile.dob);
    const stages = (profile.lifeStages || []).map((id) => LIFE_STAGES[id]).filter(Boolean);
    const canEdit = isAdultOrCaregiver() || profile.linkedUid === state.userId || profile.createdBy === state.userId;

    return `
        <div class="surface-card rounded-3xl p-5 sm:p-6 space-y-6">
            <!-- Profile Header -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b app-border">
                <div class="flex items-center gap-4">
                    <div
                        class="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl flex-shrink-0 shadow-md overflow-hidden"
                        style="background: ${escapeHtml(profile.color || "#7c3aed")}22; border: 3px solid ${escapeHtml(profile.color || "#7c3aed")};"
                    >
                        ${profile.photoUrl
                            ? `<img src="${escapeHtml(profile.photoUrl)}" alt="${escapeHtml(profile.name)}" class="w-full h-full object-cover">`
                            : escapeHtml(profile.avatar || "👤")
                        }
                    </div>
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="font-display text-2xl font-extrabold">${escapeHtml(profile.name)}</h2>
                            ${age.label ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full app-pill">${escapeHtml(age.label)}</span>` : ""}
                        </div>
                        <p class="text-xs muted-text mt-0.5">
                            ${rel ? `${rel.icon} ${rel.label}` : ""}
                            ${profile.dob ? ` • Born ${escapeHtml(formatDateShort(profile.dob))}` : ""}
                            ${profile.gender ? ` • ${escapeHtml(profile.gender)}` : ""}
                        </p>
                        <div class="flex flex-wrap gap-1.5 mt-2">
                            ${stages.map((s) => `
                                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full subtle-card">${s.icon} ${escapeHtml(s.label)}</span>
                            `).join("")}
                        </div>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2">
                    <button type="button" id="focus-profile-workspace-btn" class="btn-secondary px-3 py-2 rounded-xl text-xs font-bold" title="Filter entire app to this person">
                        🔍 Focus App
                    </button>
                    ${canEdit ? `
                        <button type="button" id="edit-profile-btn" class="btn-primary px-3.5 py-2 rounded-xl text-xs">✏️ Edit Profile</button>
                    ` : ""}
                    ${isAdmin() && state.profiles.length > 1 ? `
                        <button type="button" id="delete-profile-btn" class="btn-danger px-3 py-2 rounded-xl text-xs font-bold">🗑️</button>
                    ` : ""}
                </div>
            </div>

            <!-- Quick Jump Module Shortcuts -->
            <div class="flex flex-wrap gap-2">
                <button type="button" data-profile-jump="health" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">💚 Health &amp; Wellness</button>
                <button type="button" data-profile-jump="meals" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">🥗 Meal Plan</button>
                <button type="button" data-profile-jump="my-day" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">☀️ Schedule</button>
                <button type="button" data-profile-jump="school-work" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">🎓 School &amp; Work</button>
                <button type="button" data-profile-jump="goals" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">🎯 Goals &amp; Habits</button>
            </div>

            <!-- Sub-tab Bar -->
            <div class="subtab-bar">
                <button type="button" data-prof-tab="overview" class="subtab-btn ${activeProfileSubtab === "overview" ? "active" : ""}">📋 Profile &amp; Health Info</button>
                <button type="button" data-prof-tab="trackers" class="subtab-btn ${activeProfileSubtab === "trackers" ? "active" : ""}">✨ Life-Stage Trackers</button>
                <button type="button" data-prof-tab="modules" class="subtab-btn ${activeProfileSubtab === "modules" ? "active" : ""}">🧩 Customize Modules</button>
            </div>

            <!-- Sub-tab Content -->
            <div>
                ${activeProfileSubtab === "overview"
                    ? renderProfileOverviewTab(profile, canEdit)
                    : activeProfileSubtab === "trackers"
                        ? renderLifeStageTrackersTab(profile, canEdit)
                        : renderCustomizeModulesTab(profile, canEdit)
                }
            </div>
        </div>
    `;
}

// --- SUBTAB 1: PROFILE OVERVIEW, ALLERGIES, MEDS & INFO ---

function renderProfileOverviewTab(profile, canEdit) {
    const allergies = profile.allergies || [];
    const diets = profile.dietaryRestrictions || [];
    const meds = profile.medications || [];
    const customFields = profile.customFields || [];

    return `
        <div class="space-y-5">
            <!-- Allergies & Diet -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider text-rose-500">⚠️ Allergies (Active in Meal Guard)</p>
                    ${allergies.length === 0
                        ? `<p class="text-xs muted-text">None recorded.</p>`
                        : `<div class="flex flex-wrap gap-1.5">${allergies.map((a) => `<span class="text-xs font-bold px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300">${escapeHtml(a)}</span>`).join("")}</div>`
                    }
                </div>
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">🥗 Dietary Restrictions &amp; Preferences</p>
                    ${diets.length === 0
                        ? `<p class="text-xs muted-text">No dietary restrictions.</p>`
                        : `<div class="flex flex-wrap gap-1.5">${diets.map((d) => `<span class="text-xs font-bold px-2.5 py-1 rounded-full app-pill">${escapeHtml(d)}</span>`).join("")}</div>`
                    }
                    ${profile.foodPreferences ? `<p class="text-xs secondary-text pt-1"><strong>Preferences:</strong> ${escapeHtml(profile.foodPreferences)}</p>` : ""}
                </div>
            </div>

            <!-- Medications & Supplements with One-Click Timestamp Log -->
            <div class="subtle-card p-4 space-y-3">
                <div class="flex items-center justify-between">
                    <p class="text-xs font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">💊 Medications &amp; Supplements</p>
                    ${canEdit ? `<button type="button" id="add-profile-med-btn" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ Add</button>` : ""}
                </div>
                ${meds.length === 0 ? `
                    <p class="text-xs muted-text">No medications or supplements listed. Add items to log completion timestamps.</p>
                ` : `
                    <div class="space-y-2">
                        ${meds.map((m, idx) => `
                            <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/20 border app-border flex flex-wrap items-center justify-between gap-2">
                                <div class="min-w-0">
                                    <p class="text-sm font-bold">${escapeHtml(m.name)} ${m.dosage ? `<span class="text-xs muted-text font-medium">(${escapeHtml(m.dosage)})</span>` : ""}</p>
                                    <p class="text-[11px] muted-text">${escapeHtml(m.schedule || "As needed")}${m.lastTaken ? ` • Last taken: ${escapeHtml(new Date(m.lastTaken).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}` : ""}</p>
                                </div>
                                <div class="flex items-center gap-1.5">
                                    <button type="button" data-log-med-idx="${idx}" class="btn-primary px-3 py-1.5 rounded-lg text-xs">✓ Taken Now</button>
                                    ${canEdit ? `<button type="button" data-del-med-idx="${idx}" class="icon-btn p-1.5 rounded-lg text-rose-500 text-xs" title="Remove">✕</button>` : ""}
                                </div>
                            </div>
                        `).join("")}
                    </div>
                `}
            </div>

            <!-- Details Grid: School/Work, Emergency, Medical Notes, Goals -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🎓 School / Workplace</p>
                    <p class="text-sm font-semibold">${profile.schoolOrWork ? escapeHtml(profile.schoolOrWork) : `<span class="muted-text font-normal">Not specified</span>`}</p>
                </div>
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🚨 Emergency Contact</p>
                    <p class="text-sm font-semibold">${profile.emergencyContact ? escapeHtml(profile.emergencyContact) : `<span class="muted-text font-normal">Not specified</span>`}</p>
                </div>
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🩺 Optional Health &amp; Medical Notes</p>
                    <p class="text-xs secondary-text whitespace-pre-wrap">${profile.medicalNotes ? escapeHtml(profile.medicalNotes) : `<span class="muted-text">No notes recorded. (Informational only—not medical advice.)</span>`}</p>
                </div>
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">📝 Important Notes &amp; Personal Goals</p>
                    <p class="text-xs secondary-text whitespace-pre-wrap">${profile.notes ? escapeHtml(profile.notes) : `<span class="muted-text">No notes yet.</span>`}</p>
                </div>
            </div>

            <!-- Custom Profile Information -->
            ${customFields.length > 0 ? `
                <div class="subtle-card p-4 space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">✨ Custom Profile Details</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        ${customFields.map((cf) => `
                            <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/20 border app-border">
                                <p class="text-[11px] font-bold muted-text">${escapeHtml(cf.label)}</p>
                                <p class="text-sm font-semibold">${escapeHtml(cf.value)}</p>
                            </div>
                        `).join("")}
                    </div>
                </div>
            ` : ""}
        </div>
    `;
}

// --- SUBTAB 2: LIFE-STAGE SPECIALTY TRACKERS ---

function renderLifeStageTrackersTab(profile, canEdit) {
    const enabled = new Set(profile.enabledModules || []);
    const stages = new Set(profile.lifeStages || []);

    const showBabyToddler = ["baby_feeding", "baby_diapers", "baby_sleep", "baby_milestones", "baby_vaccines", "toddler_potty", "toddler_meals", "toddler_learning"].some((m) => enabled.has(m))
        || stages.has("newborn_baby") || stages.has("toddler") || stages.has("preschool");

    const showPregnancy = enabled.has("pregnancy_tracker") || stages.has("pregnant");
    const showSeniorCare = ["elder_mobility", "care_routines", "care_coordination"].some((m) => enabled.has(m))
        || stages.has("older_adult") || stages.has("caregiver");
    const showPetCare = ["pet_feeding", "pet_vet", "pet_meds", "pet_grooming"].some((m) => enabled.has(m))
        || stages.has("pet") || profile.relationship === "pet";

    const stageLogs = (profile.stageLogs || []).slice().sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""));
    const achievedMilestones = new Set(profile.achievedMilestones || []);

    let sectionsHtml = "";

    // 1. Optional Pregnancy Tracker Card
    if (showPregnancy) {
        const pregInfo = getPregnancyWeekInfo(profile.pregnancyStartDate);
        sectionsHtml += `
            <div class="subtle-card p-4 space-y-3 border-l-4 border-pink-400">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p class="text-xs font-extrabold uppercase tracking-wider text-pink-500">🤰 Optional Pregnancy Tracker</p>
                        <h3 class="font-display font-bold text-lg mt-0.5">
                            ${pregInfo
                                ? `Week ${pregInfo.week} (Trimester ${pregInfo.trimester}) — ${pregInfo.size.fruit} ${pregInfo.size.emoji}`
                                : "Set start date to calculate week & trimester"
                            }
                        </h3>
                    </div>
                    ${canEdit ? `<button type="button" id="edit-pregnancy-dates-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">📅 Update Dates</button>` : ""}
                </div>
                ${pregInfo ? `
                    <p class="text-xs secondary-text">${escapeHtml(pregInfo.tip)}</p>
                    <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full bg-gradient-to-r from-pink-400 to-purple-500" style="width:${Math.min(100, Math.round((pregInfo.week / 40) * 100))}%"></div>
                    </div>
                    <p class="text-[11px] muted-text">Start: ${escapeHtml(formatDateShort(profile.pregnancyStartDate))}${profile.pregnancyDueDate ? ` • Est. Due Date: ${escapeHtml(formatDateShort(profile.pregnancyDueDate))}` : ""}</p>
                ` : ""}
            </div>
        `;
    }

    // 2. Baby & Toddler Care & Milestones
    if (showBabyToddler) {
        sectionsHtml += `
            <div class="subtle-card p-4 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">🍼 Baby &amp; Toddler Care Log</p>
                    ${canEdit ? `
                        <div class="flex flex-wrap gap-1.5">
                            <button type="button" data-quick-stage-log="feeding" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🍼 Feed</button>
                            <button type="button" data-quick-stage-log="diaper" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🧷 Diaper</button>
                            <button type="button" data-quick-stage-log="nap" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🌙 Nap</button>
                            <button type="button" data-quick-stage-log="potty" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ ⭐ Potty</button>
                            <button type="button" data-quick-stage-log="vaccine" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 💉 Vaccine</button>
                        </div>
                    ` : ""}
                </div>

                <!-- Milestones Checklist -->
                <div>
                    <p class="text-xs font-bold mb-2">📏 Growth &amp; Development Milestones (${achievedMilestones.size}/${BABY_MILESTONES_TEMPLATE.length})</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        ${BABY_MILESTONES_TEMPLATE.map((m) => {
                            const key = `${m.age}:${m.title}`;
                            const done = achievedMilestones.has(key);
                            return `
                                <label class="p-2 rounded-xl bg-white/60 dark:bg-black/20 border app-border flex items-center gap-2 cursor-pointer text-xs">
                                    <input type="checkbox" class="app-checkbox milestone-toggle-cb" data-milestone-key="${escapeHtml(key)}" ${done ? "checked" : ""} ${canEdit ? "" : "disabled"}>
                                    <span class="${done ? "line-through muted-text" : "font-semibold"}"><strong>${escapeHtml(m.age)}:</strong> ${escapeHtml(m.title)}</span>
                                </label>
                            `;
                        }).join("")}
                    </div>
                </div>
            </div>
        `;
    }

    // 3. Senior / Caregiver Care & Mobility Log
    if (showSeniorCare) {
        sectionsHtml += `
            <div class="subtle-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">🫶 Caregiver &amp; Senior Care Coordination</p>
                    ${canEdit ? `
                        <div class="flex flex-wrap gap-1.5">
                            <button type="button" data-quick-stage-log="mobility" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🚶 Mobility</button>
                            <button type="button" data-quick-stage-log="care_routine" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ ☀️ Care Check-In</button>
                            <button type="button" data-quick-stage-log="handoff" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 📋 Handoff Note</button>
                        </div>
                    ` : ""}
                </div>
                <p class="text-xs muted-text">Track daily mobility walks, care routines, and caregiver shift handoff notes in one shared feed.</p>
            </div>
        `;
    }

    // 4. Pet Care Quick Log
    if (showPetCare) {
        sectionsHtml += `
            <div class="subtle-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider text-lime-600 dark:text-lime-400">🐾 Pet Care Log</p>
                    ${canEdit ? `
                        <div class="flex flex-wrap gap-1.5">
                            <button type="button" data-quick-stage-log="pet_feed" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🥣 Meal</button>
                            <button type="button" data-quick-stage-log="pet_walk" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🐕 Walk</button>
                            <button type="button" data-quick-stage-log="pet_vet" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ 🩺 Vet / Vaccine</button>
                            <button type="button" data-quick-stage-log="pet_groom" class="btn-secondary px-2.5 py-1 rounded-lg text-xs font-bold">+ ✂️ Grooming</button>
                        </div>
                    ` : ""}
                </div>
            </div>
        `;
    }

    // General Log Button for any life stage (Adult, Teen, Student, etc.)
    sectionsHtml += `
        <div class="subtle-card p-4 space-y-3">
            <div class="flex items-center justify-between">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🕒 Recent Profile Activity Log (${stageLogs.length})</p>
                ${canEdit ? `<button type="button" data-quick-stage-log="general" class="btn-primary px-3 py-1.5 rounded-xl text-xs">+ Log Entry</button>` : ""}
            </div>
            ${stageLogs.length === 0 ? `
                <p class="text-xs muted-text text-center py-4">No specialty log entries yet. Use the quick buttons above to log feeding, naps, milestones, mobility, pet care, or check-ins.</p>
            ` : `
                <div class="space-y-2 max-h-72 overflow-y-auto custom-scroll pr-1">
                    ${stageLogs.slice(0, 20).map((entry) => `
                        <div class="p-3 rounded-xl bg-white/60 dark:bg-black/20 border app-border flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <p class="text-xs font-bold">${escapeHtml(entry.icon || "✨")} ${escapeHtml(entry.label)} ${entry.detail ? `— <span class="font-normal">${escapeHtml(entry.detail)}</span>` : ""}</p>
                                <p class="text-[11px] muted-text mt-0.5">${escapeHtml(new Date(entry.timestamp).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</p>
                            </div>
                        </div>
                    `).join("")}
                </div>
            `}
        </div>
    `;

    return `<div class="space-y-4">${sectionsHtml}</div>`;
}

// --- SUBTAB 3: PROFILE-BASED MODULE CUSTOMIZATION (ZERO AI) ---

function renderCustomizeModulesTab(profile, canEdit) {
    const enabledSet = new Set(profile.enabledModules || []);
    const recommendedSet = new Set(getRecommendedModulesForStages(profile.lifeStages || []));

    // Group modules cleanly
    const grouped = {};
    TRACKABLE_MODULES.forEach((m) => {
        if (!grouped[m.group]) grouped[m.group] = [];
        grouped[m.group].push(m);
    });

    return `
        <div class="space-y-4">
            <div class="subtle-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p class="text-xs font-bold">Rule-Based Module Controls (No AI)</p>
                    <p class="text-[11px] muted-text">Modules marked with ★ are automatically recommended for ${escapeHtml(profile.name)}'s selected life stages. Turn any module on or off anytime.</p>
                </div>
                ${canEdit ? `<button type="button" id="apply-stage-defaults-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">✨ Reset to Stage Defaults</button>` : ""}
            </div>

            ${Object.entries(grouped).map(([groupName, items]) => `
                <div class="space-y-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text px-1">${escapeHtml(groupName)}</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        ${items.map((m) => {
                            const isOn = enabledSet.has(m.id);
                            const isRec = recommendedSet.has(m.id);
                            return `
                                <label class="subtle-card px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${isOn ? "border-indigo-400/50" : "opacity-75"}">
                                    <span class="flex items-center gap-2 text-xs font-semibold min-w-0">
                                        <span>${m.icon}</span>
                                        <span class="truncate">${escapeHtml(m.label)}</span>
                                        ${isRec ? `<span class="text-[10px] font-bold text-amber-500" title="Recommended for selected life stages">★</span>` : ""}
                                    </span>
                                    <input type="checkbox" class="app-checkbox prof-module-toggle" data-mod-id="${m.id}" ${isOn ? "checked" : ""} ${canEdit ? "" : "disabled"}>
                                </label>
                            `;
                        }).join("")}
                    </div>
                </div>
            `).join("")}
        </div>
    `;
}

// ============================================================================
// ADD / EDIT PROFILE MODAL
// ============================================================================

function openProfileFormModal(existingProfile = null) {
    const isEdit = Boolean(existingProfile);
    const p = existingProfile || {
        name: "",
        relationship: "child",
        avatar: "😊",
        color: PROFILE_COLORS[state.profiles.length % PROFILE_COLORS.length],
        dob: "",
        gender: "",
        photoUrl: "",
        lifeStages: ["adult"],
        allergies: [],
        dietaryRestrictions: [],
        foodPreferences: "",
        schoolOrWork: "",
        emergencyContact: "",
        medicalNotes: "",
        notes: "",
        customFields: []
    };

    let pickedAvatar = p.avatar || "😊";
    let pickedColor = p.color || "#7c3aed";
    const selectedStages = new Set(p.lifeStages || []);
    const selectedAllergies = new Set(p.allergies || []);
    const selectedDiets = new Set(p.dietaryRestrictions || []);

    const extraAllergies = (p.allergies || []).filter((a) => !COMMON_ALLERGENS.includes(a)).join(", ");
    const customFieldsText = (p.customFields || []).map((cf) => `${cf.label}: ${cf.value}`).join("\n");

    openModal(isEdit ? `✏️ Edit ${p.name}` : "➕ Add Person or Pet Profile", `
        <form id="profile-editor-form" class="space-y-4">
            <!-- Name & Relationship -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Full Name *</label>
                    <input name="name" required value="${escapeHtml(p.name)}" class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Maya, Leo, Grandma, Buddy">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Relationship</label>
                    <select name="relationship" class="app-input w-full px-3 py-2.5 rounded-xl text-sm">
                        ${RELATIONSHIPS.map((r) => `<option value="${r.id}" ${p.relationship === r.id ? "selected" : ""}>${r.icon} ${r.label}</option>`).join("")}
                    </select>
                </div>
            </div>

            <!-- DOB, Gender, Photo Link -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Date of Birth</label>
                    <input type="date" name="dob" value="${escapeHtml(p.dob || "")}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Gender (Optional)</label>
                    <input name="gender" value="${escapeHtml(p.gender || "")}" class="app-input w-full px-3 py-2 rounded-xl text-sm" placeholder="Optional">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Photo URL (Optional)</label>
                    <input type="url" name="photoUrl" value="${escapeHtml(p.photoUrl || "")}" class="app-input w-full px-3 py-2 rounded-xl text-sm" placeholder="https://...">
                </div>
            </div>

            <!-- Avatar & Color Picker -->
            <div class="subtle-card p-3 space-y-2.5">
                <p class="text-xs font-bold muted-text">Avatar &amp; Profile Accent Color</p>
                <div class="flex flex-wrap gap-1.5" id="prof-avatar-grid">
                    ${PROFILE_AVATARS.map((av) => `
                        <button type="button" data-av="${av}" class="w-9 h-9 rounded-xl text-lg flex items-center justify-center border transition-all ${av === pickedAvatar ? "app-pill scale-105" : "btn-secondary"}">${av}</button>
                    `).join("")}
                </div>
                <div class="flex flex-wrap gap-2 pt-1" id="prof-color-grid">
                    ${PROFILE_COLORS.map((col) => `
                        <button type="button" data-col="${col}" class="w-6 h-6 rounded-full transition-transform ${col === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}" style="background:${col};"></button>
                    `).join("")}
                </div>
            </div>

            <!-- Multi-Select Life Stages -->
            <div class="subtle-card p-3.5 space-y-2">
                <p class="text-xs font-bold">Life Stages &amp; Roles (Select all that apply)</p>
                <p class="text-[11px] muted-text">Example: someone can be an Adult, Parent, Student, and Caregiver at the same time.</p>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    ${Object.values(LIFE_STAGES).map((st) => `
                        <label class="px-2.5 py-1.5 rounded-xl bg-white/60 dark:bg-black/20 border app-border flex items-center gap-2 cursor-pointer text-xs">
                            <input type="checkbox" class="app-checkbox stage-cb" value="${st.id}" ${selectedStages.has(st.id) ? "checked" : ""}>
                            <span class="truncate">${st.icon} ${escapeHtml(st.label)}</span>
                        </label>
                    `).join("")}
                </div>
            </div>

            <!-- Allergies & Dietary Restrictions -->
            <div class="subtle-card p-3.5 space-y-3">
                <div>
                    <p class="text-xs font-bold mb-1.5">⚠️ Allergies</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${COMMON_ALLERGENS.map((a) => `
                            <label class="px-2 py-1 rounded-lg bg-white/60 dark:bg-black/20 border app-border flex items-center gap-1.5 text-[11px] cursor-pointer">
                                <input type="checkbox" class="allergy-cb" value="${escapeHtml(a)}" ${selectedAllergies.has(a) ? "checked" : ""}>
                                <span>${escapeHtml(a)}</span>
                            </label>
                        `).join("")}
                    </div>
                    <input name="extraAllergies" value="${escapeHtml(extraAllergies)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs mt-2" placeholder="Other custom allergies (comma-separated)">
                </div>

                <div>
                    <p class="text-xs font-bold mb-1.5">🥗 Dietary Restrictions</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${DIETARY_RESTRICTIONS.map((d) => `
                            <label class="px-2 py-1 rounded-lg bg-white/60 dark:bg-black/20 border app-border flex items-center gap-1.5 text-[11px] cursor-pointer">
                                <input type="checkbox" class="diet-cb" value="${escapeHtml(d)}" ${selectedDiets.has(d) ? "checked" : ""}>
                                <span>${escapeHtml(d)}</span>
                            </label>
                        `).join("")}
                    </div>
                </div>
            </div>

            <!-- Food Prefs, School/Work, Emergency, Medical, Notes -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input name="foodPreferences" value="${escapeHtml(p.foodPreferences || "")}" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Food likes / dislikes">
                <input name="schoolOrWork" value="${escapeHtml(p.schoolOrWork || "")}" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="School / Grade / Workplace">
                <input name="emergencyContact" value="${escapeHtml(p.emergencyContact || "")}" class="app-input w-full px-3 py-2 rounded-xl text-xs sm:col-span-2" placeholder="Emergency contact name & phone">
            </div>

            <textarea name="medicalNotes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Optional health info (blood type, doctor name, notes)...">${escapeHtml(p.medicalNotes || "")}</textarea>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Personal goals, important dates, or notes...">${escapeHtml(p.notes || "")}</textarea>
            <textarea name="customFields" rows="2" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Custom info (one per line, e.g. Shirt Size: M)">${escapeHtml(customFieldsText)}</textarea>

            <div class="flex gap-2.5 pt-2">
                <button type="button" id="prof-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-xl text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-xl text-sm">${isEdit ? "Save Changes" : "Create Profile"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-2xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("#prof-avatar-grid button").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedAvatar = btn.dataset.av;
                    bodyEl.querySelectorAll("#prof-avatar-grid button").forEach((b) => {
                        b.className = `w-9 h-9 rounded-xl text-lg flex items-center justify-center border transition-all ${b.dataset.av === pickedAvatar ? "app-pill scale-105" : "btn-secondary"}`;
                    });
                });
            });

            bodyEl.querySelectorAll("#prof-color-grid button").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedColor = btn.dataset.col;
                    bodyEl.querySelectorAll("#prof-color-grid button").forEach((b) => {
                        b.className = `w-6 h-6 rounded-full transition-transform ${b.dataset.col === pickedColor ? "scale-125 ring-2 ring-offset-2 ring-slate-400" : ""}`;
                    });
                });
            });

            bodyEl.querySelector("#prof-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#profile-editor-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;

                const fd = new FormData(e.target);
                const lifeStages = Array.from(bodyEl.querySelectorAll(".stage-cb:checked")).map((cb) => cb.value);
                if (lifeStages.length === 0) lifeStages.push(fd.get("relationship") === "pet" ? "pet" : "adult");

                const checkedAllergies = Array.from(bodyEl.querySelectorAll(".allergy-cb:checked")).map((cb) => cb.value);
                const extraAll = (fd.get("extraAllergies") || "")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                const allergies = Array.from(new Set([...checkedAllergies, ...extraAll]));
                const dietaryRestrictions = Array.from(bodyEl.querySelectorAll(".diet-cb:checked")).map((cb) => cb.value);

                const customFields = (fd.get("customFields") || "")
                    .split("\n")
                    .map((line) => line.trim())
                    .filter((line) => line.includes(":"))
                    .map((line) => {
                        const idx = line.indexOf(":");
                        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
                    });

                let enabledModules = isEdit
                    ? [...(p.enabledModules || [])]
                    : getRecommendedModulesForStages(lifeStages);

                // Rule: When life stages change on an existing profile, auto-offer newly recommended modules
                let newlySuggested = [];
                if (isEdit) {
                    const diff = getLifeStageModuleDiff(p.lifeStages || [], lifeStages, enabledModules);
                    newlySuggested = diff.newlyRecommended;
                    if (newlySuggested.length > 0) {
                        enabledModules = Array.from(new Set([...enabledModules, ...newlySuggested]));
                    }
                }

                const payload = {
                    name: fd.get("name").trim(),
                    relationship: fd.get("relationship"),
                    avatar: pickedAvatar,
                    color: pickedColor,
                    dob: fd.get("dob") || "",
                    gender: (fd.get("gender") || "").trim(),
                    photoUrl: (fd.get("photoUrl") || "").trim(),
                    lifeStages,
                    enabledModules,
                    allergies,
                    dietaryRestrictions,
                    foodPreferences: (fd.get("foodPreferences") || "").trim(),
                    schoolOrWork: (fd.get("schoolOrWork") || "").trim(),
                    emergencyContact: (fd.get("emergencyContact") || "").trim(),
                    medicalNotes: (fd.get("medicalNotes") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    customFields,
                    updatedAt: serverTimestamp()
                };

                try {
                    if (isEdit) {
                        await updateDoc(householdDocRef(state.householdId, "profiles", p.id), payload);
                        showToast(
                            newlySuggested.length > 0
                                ? `Updated ${payload.name} & activated ${newlySuggested.length} life-stage modules!`
                                : `Updated ${payload.name}'s profile!`,
                            "success"
                        );
                    } else {
                        const docRef = await addDoc(householdCol(state.householdId, "profiles"), {
                            ...payload,
                            medications: [],
                            stageLogs: [],
                            achievedMilestones: [],
                            visibility: "household",
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        selectedProfileId = docRef.id;
                        showToast(`Added ${payload.name} with ${enabledModules.length} matching modules!`, "success");
                    }
                    closeModal();
                } catch (err) {
                    console.error("Save profile error:", err);
                    showToast("Could not save profile. Check your permissions.", "error");
                }
            });
        }
    });
}

// ============================================================================
// QUICK MODALS FOR MEDICATIONS, PREGNANCY DATES & STAGE LOGS
// ============================================================================

function openAddMedicationModal(profile) {
    openModal(`💊 Add Medication / Supplement for ${profile.name}`, `
        <form id="add-med-form" class="space-y-3">
            <input name="name" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Vitamin D3, Prenatal Vitamin, Blood Pressure Med">
            <input name="dosage" class="app-input w-full px-3.5 py-2 rounded-xl text-sm" placeholder="Dosage (e.g., 1000 IU, 1 tablet)">
            <input name="schedule" class="app-input w-full px-3.5 py-2 rounded-xl text-sm" placeholder="Schedule (e.g., Daily at 8:00 AM with breakfast)">
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add to Profile</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#add-med-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const nextMeds = [
                    ...(profile.medications || []),
                    {
                        name: fd.get("name").trim(),
                        dosage: (fd.get("dosage") || "").trim(),
                        schedule: (fd.get("schedule") || "").trim(),
                        lastTaken: null
                    }
                ];
                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    medications: nextMeds,
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Medication added!", "success");
            });
        }
    });
}

function openPregnancyDatesModal(profile) {
    openModal(`🤰 Pregnancy Dates — ${profile.name}`, `
        <form id="preg-dates-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Start Date (First Day of Last Period)</label>
                <input type="date" name="startDate" required value="${escapeHtml(profile.pregnancyStartDate || getTodayISO())}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Estimated Due Date (Optional — defaults to +40 weeks)</label>
                <input type="date" name="dueDate" value="${escapeHtml(profile.pregnancyDueDate || "")}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Dates</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#preg-dates-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const startDate = fd.get("startDate");
                let dueDate = fd.get("dueDate");
                if (!dueDate && startDate) {
                    const d = new Date(startDate + "T00:00:00");
                    d.setDate(d.getDate() + 280);
                    dueDate = getTodayISO(d);
                }
                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    pregnancyStartDate: startDate,
                    pregnancyDueDate: dueDate || "",
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Pregnancy dates saved!", "success");
            });
        }
    });
}

function openQuickStageLogModal(profile, logType) {
    const presets = {
        feeding:      { icon: "🍼", label: "Feeding / Milk",     placeholder: "e.g., 5 oz bottle / 15 min nursing / pureed avocado" },
        diaper:       { icon: "🧷", label: "Diaper Change",      placeholder: "e.g., Wet, Dirty, or Both" },
        nap:          { icon: "🌙", label: "Nap / Sleep",        placeholder: "e.g., 1h 30m afternoon nap" },
        potty:        { icon: "⭐", label: "Potty Training",     placeholder: "e.g., Success on potty!" },
        vaccine:      { icon: "💉", label: "Vaccination Record", placeholder: "e.g., 6-month checkup vaccines at Dr. Kim" },
        mobility:     { icon: "🚶", label: "Mobility & Activity",placeholder: "e.g., 20 min neighborhood walk, steady balance" },
        care_routine: { icon: "☀️", label: "Daily Care Routine", placeholder: "e.g., Morning routine, blood pressure checked 122/78" },
        handoff:      { icon: "📋", label: "Caregiver Handoff",  placeholder: "e.g., Ate full lunch, took afternoon meds at 1 PM" },
        pet_feed:     { icon: "🥣", label: "Pet Feeding",        placeholder: "e.g., 1 cup dry kibble + fresh water" },
        pet_walk:     { icon: "🐕", label: "Pet Walk / Play",    placeholder: "e.g., 30 min evening park walk" },
        pet_vet:      { icon: "🩺", label: "Vet / Vaccination",  placeholder: "e.g., Annual rabies booster" },
        pet_groom:    { icon: "✂️", label: "Grooming",           placeholder: "e.g., Bath & nail trim" },
        general:      { icon: "✨", label: "Profile Activity",   placeholder: "Describe milestone, routine, or check-in..." }
    };
    const meta = presets[logType] || presets.general;

    openModal(`${meta.icon} Log ${meta.label} — ${profile.name}`, `
        <form id="stage-log-form" class="space-y-3">
            <input name="label" required value="${escapeHtml(meta.label)}" class="app-input w-full px-3.5 py-2 rounded-xl text-sm font-semibold">
            <textarea name="detail" rows="2" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="${escapeHtml(meta.placeholder)}"></textarea>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Log Entry</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#stage-log-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                    stageLogs: arrayUnion({
                        type: logType,
                        icon: meta.icon,
                        label: fd.get("label").trim(),
                        detail: fd.get("detail").trim(),
                        timestamp: new Date().toISOString(),
                        loggedBy: state.userId
                    }),
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast(`Logged ${meta.label}!`, "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindPeopleEvents(container, navigate, selectedProfile) {
    container.querySelector("#people-sharing-btn")?.addEventListener("click", openHouseholdSettingsModal);
    container.querySelector("#add-profile-btn")?.addEventListener("click", () => openProfileFormModal(null));
    container.querySelector("#empty-add-profile-btn")?.addEventListener("click", () => openProfileFormModal(null));

    container.querySelectorAll("[data-select-profile]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedProfileId = btn.dataset.selectProfile;
            renderPeople(container, navigate);
        });
    });

    if (!selectedProfile) return;

    container.querySelector("#focus-profile-workspace-btn")?.addEventListener("click", () => {
        setActiveProfile(selectedProfile.id);
        showToast(`Workspace filtered to ${selectedProfile.name}`, "info");
    });

    container.querySelector("#edit-profile-btn")?.addEventListener("click", () => openProfileFormModal(selectedProfile));

    container.querySelector("#delete-profile-btn")?.addEventListener("click", async () => {
        if (!confirm(`Delete ${selectedProfile.name}'s profile? Existing tasks and timeline memories will remain intact.`)) return;
        await deleteDoc(householdDocRef(state.householdId, "profiles", selectedProfile.id));
        selectedProfileId = null;
        showToast("Profile removed.", "info");
    });

    // Quick jump buttons (auto-focuses this person in the target module)
    container.querySelectorAll("[data-profile-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            setActiveProfile(selectedProfile.id);
            navigate(btn.dataset.profileJump);
        });
    });

    // Sub-tabs
    container.querySelectorAll("[data-prof-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeProfileSubtab = btn.dataset.profTab;
            renderPeople(container, navigate);
        });
    });

    // Medications add / log completion / remove
    container.querySelector("#add-profile-med-btn")?.addEventListener("click", () => openAddMedicationModal(selectedProfile));

    container.querySelectorAll("[data-log-med-idx]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const idx = Number(btn.dataset.logMedIdx);
            const meds = [...(selectedProfile.medications || [])];
            const med = meds[idx];
            if (!med) return;

            const nowIso = new Date().toISOString();
            meds[idx] = { ...med, lastTaken: nowIso };

            await updateDoc(householdDocRef(state.householdId, "profiles", selectedProfile.id), {
                medications: meds,
                updatedAt: serverTimestamp()
            });
            await recordMedicationCompletion(med.name, selectedProfile.id, med.dosage || "");
            await evaluateCustomRules("medication_taken", {
                title: med.name,
                profileId: selectedProfile.id
            }, showToast);

            const rect = e.target.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Recorded ${med.name} at ${new Date(nowIso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`, "success");
        });
    });

    container.querySelectorAll("[data-del-med-idx]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.delMedIdx);
            const meds = [...(selectedProfile.medications || [])];
            meds.splice(idx, 1);
            await updateDoc(householdDocRef(state.householdId, "profiles", selectedProfile.id), {
                medications: meds,
                updatedAt: serverTimestamp()
            });
        });
    });

    // Specialty Trackers
    container.querySelector("#edit-pregnancy-dates-btn")?.addEventListener("click", () => openPregnancyDatesModal(selectedProfile));

    container.querySelectorAll("[data-quick-stage-log]").forEach((btn) => {
        btn.addEventListener("click", () => openQuickStageLogModal(selectedProfile, btn.dataset.quickStageLog));
    });

    container.querySelectorAll(".milestone-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            const key = cb.dataset.milestoneKey;
            const current = new Set(selectedProfile.achievedMilestones || []);
            if (cb.checked) current.add(key);
            else current.delete(key);
            await updateDoc(householdDocRef(state.householdId, "profiles", selectedProfile.id), {
                achievedMilestones: Array.from(current),
                updatedAt: serverTimestamp()
            });
            if (cb.checked) showToast("Milestone recorded! 🎉", "success");
        });
    });

    // Customize Modules toggles
    container.querySelector("#apply-stage-defaults-btn")?.addEventListener("click", async () => {
        const recommended = getRecommendedModulesForStages(selectedProfile.lifeStages || []);
        await updateDoc(householdDocRef(state.householdId, "profiles", selectedProfile.id), {
            enabledModules: recommended,
            updatedAt: serverTimestamp()
        });
        showToast("Reset to life-stage defaults!", "success");
    });

    container.querySelectorAll(".prof-module-toggle").forEach((cb) => {
        cb.addEventListener("change", async () => {
            const modId = cb.dataset.modId;
            const current = new Set(selectedProfile.enabledModules || []);
            if (cb.checked) current.add(modId);
            else current.delete(modId);
            await updateDoc(householdDocRef(state.householdId, "profiles", selectedProfile.id), {
                enabledModules: Array.from(current),
                updatedAt: serverTimestamp()
            });
        });
    });
}