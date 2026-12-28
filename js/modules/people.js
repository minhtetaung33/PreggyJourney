// ============================================================================
// NestKnot — People & Household Profiles Module
// 16 Chibi Characters • Specific Pet Types & Vet ID • School Level & Grade
// Role-Safe Permissions • Exact Deep-Links • Clickable Vet Clinic & Phone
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
    RELATIONSHIPS,
    PROFILE_COLORS,
    LIFE_STAGES,
    TRACKABLE_MODULES,
    COMMON_ALLERGENS,
    DIETARY_RESTRICTIONS,
    getRecommendedModulesForStages,
    calculateAgeInfo,
    getPregnancyWeekInfo
} from "../data-catalog.js";

import {
    state,
    setActiveProfile,
    consumePendingDeepLink,
    highlightTargetElement,
    renderLocationLinkHtml,
    canManageProfiles,
    isOwnProfile,
    canEditProfile,
    canDeleteProfile,
    canSwitchWorkspace,
    escapeHtml,
    formatDateShort
} from "../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    openHouseholdSettingsModal,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    ANIMATED_AVATARS,
    resolveAvatarId,
    getAvatarMeta,
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../avatars.js";

import {
    SCHOOL_LEVEL_OPTIONS,
    SCHOOL_GRADE_SUGGESTIONS,
    resolveSchoolLevel,
    resolveLifeStage,
    getTrackerDestination,
    getProfileQuickJumps
} from "../life-stage.js";

export const PET_SPECIES_OPTIONS = [
    { id: "dog",     label: "Dog",                icon: "🐶" },
    { id: "cat",     label: "Cat",                icon: "🐱" },
    { id: "bird",    label: "Bird / Parrot",      icon: "🦜" },
    { id: "rabbit",  label: "Rabbit / Bunny",     icon: "🐰" },
    { id: "hamster", label: "Hamster / Guinea",   icon: "🐹" },
    { id: "fish",    label: "Fish / Aquarium",    icon: "🐠" },
    { id: "reptile", label: "Turtle / Reptile",   icon: "🐢" },
    { id: "ferret",  label: "Ferret / Small Pet", icon: "🦦" },
    { id: "horse",   label: "Horse / Farm",       icon: "🐴" },
    { id: "other",   label: "Other Pet",          icon: "🐾" }
];

let activeRelationFilter = "all"; // 'all' | 'adults' | 'kids' | 'pets'

function getPetSpeciesMeta(speciesId) {
    return PET_SPECIES_OPTIONS.find((s) => s.id === speciesId) || null;
}

function safeCssEscape(val) {
    const str = String(val || "");
    return typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(str)
        : str.replace(/"/g, '\\"');
}

function sanitizeTelHref(phone) {
    return String(phone || "").replace(/[^0-9+*#]/g, "");
}

function getGradeSuggestionsList(levelId = "") {
    if (levelId && SCHOOL_GRADE_SUGGESTIONS[levelId]) {
        return SCHOOL_GRADE_SUGGESTIONS[levelId];
    }
    return [
        ...SCHOOL_GRADE_SUGGESTIONS.preschool,
        ...SCHOOL_GRADE_SUGGESTIONS.elementary,
        ...SCHOOL_GRADE_SUGGESTIONS.secondary,
        ...SCHOOL_GRADE_SUGGESTIONS.college
    ];
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderPeople(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const profiles = state.profiles || [];

    // Handle exact deep-link jumps from Birthday Alerts & Universal Search
    const deepLink = consumePendingDeepLink("people");
    if (deepLink?.itemId) {
        const targetProf = profiles.find((p) => p.id === deepLink.itemId);
        if (targetProf && !matchesRelationFilter(targetProf, activeRelationFilter)) {
            activeRelationFilter = "all";
        }
    }

    const filtered = profiles.filter((p) => matchesRelationFilter(p, activeRelationFilter));
    const canManageAll = canManageProfiles();
    const canSwitch = canSwitchWorkspace();

    const totalAllergies = profiles.reduce((acc, p) => acc + (Array.isArray(p.allergies) ? p.allergies.length : 0), 0);
    const totalTrackers = profiles.reduce((acc, p) => acc + (Array.isArray(p.enabledModules) ? p.enabledModules.length : 0), 0);
    const petCount = profiles.filter((p) => p.relationship === "pet" || (p.lifeStages || []).includes("pet")).length;
    const boxAnimClass = animate ? "stagger-box" : "";

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. PEOPLE & HOUSEHOLD HEADER BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnimClass}" style="--stagger-i: 0;">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div class="space-y-2">
                        <div class="flex items-center gap-3">
                            <div class="flex -space-x-2.5">
                                ${(profiles.length > 0
                                    ? profiles.slice(0, 4)
                                    : [{ avatar: "chibi-dad", name: "Dad (Cozy)" }, { avatar: "chibi-mom", name: "Mom (Sweet)" }]
                                ).map((p) =>
                                    renderAnimatedAvatar(p.avatar, {
                                        size: "md",
                                        photoUrl: p.photoUrl || "",
                                        name: p.name || "Member"
                                    })
                                ).join("")}
                            </div>
                            <div>
                                <h1 class="font-display text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
                                    ${renderKawaiiIcon("people", { size: "md" })}
                                    <span>People &amp; Profiles</span>
                                </h1>
                                <p class="text-xs sm:text-sm muted-text">
                                    ${canManageAll
                                        ? "Manage animated Chibi family avatars, school grades, pet types, life stages, allergies, medications, and active trackers."
                                        : "View your household roster and update your own personal profile settings."}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2.5">
                        ${!canManageAll ? `
                            <span class="text-[11px] font-bold px-3 py-1.5 rounded-full subtle-card muted-text">
                                🔒 Edit your own profile only
                            </span>
                        ` : ""}
                        <button type="button" id="people-roles-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                            ${renderKawaiiIcon("family", { size: "xs", animate: false })}
                            <span>Family &amp; Roles</span>
                        </button>
                        ${canManageAll ? `
                            <button type="button" id="people-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                                <span>+</span>
                                <span>Add Profile</span>
                            </button>
                        ` : ""}
                    </div>
                </div>
            </section>

            <!-- 2. QUICK HOUSEHOLD SNAPSHOT ORBS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <div class="bento-metric-orb gaze-target ${boxAnimClass} p-4 flex items-center gap-3 h-full" style="--stagger-i: 1;">
                    ${renderAnimatedAvatar(profiles[0]?.avatar || "chibi-dad", { size: "md", photoUrl: profiles[0]?.photoUrl || "", name: "Household" })}
                    <div class="min-w-0">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Profiles</p>
                        <p class="font-display text-xl font-extrabold">${profiles.length}</p>
                        <p class="text-[11px] muted-text truncate">${petCount > 0 ? `Includes ${petCount} pet${petCount > 1 ? "s" : ""}` : "Household members"}</p>
                    </div>
                </div>

                <div class="bento-metric-orb gaze-target ${boxAnimClass} p-4 flex items-center gap-3 h-full" style="--stagger-i: 2;">
                    ${renderAnimatedAvatar("chibi-star", { size: "md", name: "Active Focus" })}
                    <div class="min-w-0">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Active View</p>
                        <p class="font-display text-base sm:text-lg font-extrabold truncate">${escapeHtml(getActiveProfileLabel())}</p>
                        <p class="text-[11px] muted-text truncate">Workspace filter</p>
                    </div>
                </div>

                <div class="bento-metric-orb gaze-target ${boxAnimClass} p-4 flex items-center gap-3 h-full" style="--stagger-i: 3;">
                    ${renderAnimatedAvatar("chibi-chef", { size: "md", name: "Allergy Guards" })}
                    <div class="min-w-0">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Allergy Guards</p>
                        <p class="font-display text-xl font-extrabold">${totalAllergies}</p>
                        <p class="text-[11px] muted-text truncate">Synced to Meals</p>
                    </div>
                </div>

                <div class="bento-metric-orb gaze-target ${boxAnimClass} p-4 flex items-center gap-3 h-full" style="--stagger-i: 4;">
                    ${renderAnimatedAvatar("chibi-blossom", { size: "md", name: "Active Trackers" })}
                    <div class="min-w-0">
                        <p class="text-[11px] font-bold uppercase tracking-wider muted-text">Life Trackers</p>
                        <p class="font-display text-xl font-extrabold">${totalTrackers}</p>
                        <p class="text-[11px] muted-text truncate">Wires sidebar orbs &amp; tabs</p>
                    </div>
                </div>
            </section>

            <!-- 3. FILTER TABS & WORKSPACE RESET -->
            <section class="flex flex-wrap items-center justify-between gap-3 ${boxAnimClass}" style="--stagger-i: 5;">
                <div class="subtab-bar">
                    ${[
                        { id: "all",    label: `All (${profiles.length})` },
                        { id: "adults", label: "Adults & Seniors" },
                        { id: "kids",   label: "Babies, Kids & Teens" },
                        { id: "pets",   label: `Pets (${petCount})` }
                    ].map((tab) => `
                        <button type="button" data-rel-filter="${tab.id}" class="subtab-btn ${activeRelationFilter === tab.id ? "active font-bold" : ""}">
                            ${escapeHtml(tab.label)}
                        </button>
                    `).join("")}
                </div>

                ${canSwitch && state.activeProfileId !== "all" ? `
                    <button type="button" id="people-reset-scope-btn" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold">
                        Show All Household
                    </button>
                ` : ""}
            </section>

            <!-- 4. ANIMATED PROFILE CARDS GRID -->
            ${filtered.length === 0 ? `
                <section class="surface-card rounded-[30px] p-10 text-center space-y-3 ${boxAnimClass}" style="--stagger-i: 6;">
                    <div class="flex justify-center">
                        ${renderAnimatedAvatar("chibi-mom", { size: "xl", name: "Add a Profile" })}
                    </div>
                    <h2 class="font-display text-lg font-bold">${profiles.length === 0 ? "Create your first animated profile" : "No profiles match this filter"}</h2>
                    <p class="text-sm muted-text max-w-md mx-auto">
                        ${canManageAll
                            ? "Add family members, kids, babies, parents, roommates, or pets with animated Chibi characters and custom life-stage trackers."
                            : "Ask the Household Owner or a Parent to add new profiles to this household."}
                    </p>
                    ${canManageAll ? `<button type="button" id="people-empty-add-btn" class="btn-primary px-6 py-2.5 rounded-full text-sm">+ Add Profile</button>` : ""}
                </section>
            ` : `
                <section class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                    ${filtered.map((profile, idx) => renderProfileCard(profile, 6 + idx, boxAnimClass)).join("")}
                </section>
            `}
        </div>
    `;

    bindPeopleEvents(container, navigate);

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = safeCssEscape(deepLink.itemId);
            const targetEl = container.querySelector(`[data-profile-card-id="${safeId}"]`);
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }
}

// ============================================================================
// INDIVIDUAL ANIMATED PROFILE CARD
// ============================================================================

function renderProfileCard(profile, staggerIdx, animClass) {
    const relMeta = RELATIONSHIPS.find((r) => r.id === profile.relationship) || { label: "Member" };
    const ageInfo = calculateAgeInfo(profile.dob);
    const stageMeta = resolveLifeStage(profile);
    const schoolMeta = resolveSchoolLevel(profile);
    const quickJumps = getProfileQuickJumps(profile);
    const stages = Array.isArray(profile.lifeStages) ? profile.lifeStages : [];
    const allergies = Array.isArray(profile.allergies) ? profile.allergies : [];
    const diets = Array.isArray(profile.dietaryRestrictions) ? profile.dietaryRestrictions : [];
    const meds = Array.isArray(profile.medications) ? profile.medications : [];
    const modules = Array.isArray(profile.enabledModules) ? profile.enabledModules : [];
    const isFocused = state.activeProfileId === profile.id;
    const isMine = isOwnProfile(profile);
    const allowEdit = canEditProfile(profile);
    const allowDelete = canDeleteProfile(profile);
    const allowWorkspaceSwitch = canSwitchWorkspace() || isMine;
    const accentColor = profile.color || "#8b5cf6";
    const avatarMeta = getAvatarMeta(profile.avatar);

    const isPet = profile.relationship === "pet" || stages.includes("pet") || stageMeta.isPet;
    const petSpecies = isPet ? getPetSpeciesMeta(profile.petType) : null;
    const hasSchoolInfo = !isPet && Boolean(profile.schoolLevel || profile.schoolGrade || profile.schoolName || profile.schoolOrWork);

    const pregnancyInfo = stages.includes("pregnant") && profile.pregnancyStartDate
        ? getPregnancyWeekInfo(profile.pregnancyStartDate)
        : null;

    const openTasksCount = (state.tasks || []).filter((t) => !t.completed && t.profileId === profile.id).length;

    return `
        <article
            class="surface-card interactive-card gaze-target ${animClass} rounded-[28px] p-5 flex flex-col justify-between gap-4 h-full ${isFocused ? "ring-2 ring-white/80" : ""}"
            style="--stagger-i: ${staggerIdx}; border-top: 3px solid ${escapeHtml(accentColor)};"
            data-profile-card-id="${escapeHtml(profile.id)}"
        >
            <div class="space-y-4">
                <!-- Header: Animated Chibi Avatar + Name + Relationship + Age -->
                <div class="flex items-start justify-between gap-3">
                    <div class="flex items-center gap-3.5 min-w-0">
                        <div class="relative flex-shrink-0">
                            ${renderAnimatedAvatar(profile.avatar, {
                                size: "xl",
                                photoUrl: profile.photoUrl || "",
                                name: profile.name
                            })}
                            <span
                                class="absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white shadow-sm"
                                style="background:${escapeHtml(accentColor)};"
                                title="Profile Accent"
                            ></span>
                        </div>

                        <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <h2 class="font-display text-lg font-extrabold truncate">${escapeHtml(profile.name)}</h2>
                                ${isMine ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">You</span>` : ""}
                                ${isFocused ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">Active</span>` : ""}
                            </div>
                            <p class="text-xs font-semibold muted-text truncate">
                                ${isPet && petSpecies
                                    ? `${petSpecies.icon} ${escapeHtml(petSpecies.label)}${profile.petBreed ? ` • ${escapeHtml(profile.petBreed)}` : ""}`
                                    : `${escapeHtml(relMeta.label)} • ${escapeHtml(avatarMeta.name)}`
                                }
                            </p>
                            <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${stageMeta.pillClass}">${escapeHtml(stageMeta.badge)}</span>
                                ${ageInfo.label ? `<span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(ageInfo.label)}</span>` : ""}
                                ${profile.dob ? `<span class="text-[10.5px] muted-text">DOB ${escapeHtml(formatDateShort(profile.dob))}</span>` : ""}
                            </div>
                        </div>
                    </div>

                    ${(allowEdit || allowDelete) ? `
                        <div class="flex items-center gap-1 flex-shrink-0">
                            ${allowEdit ? `
                                <button type="button" class="prof-edit-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Edit Profile" aria-label="Edit Profile">
                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                </button>
                            ` : ""}
                            ${allowDelete ? `
                                <button type="button" class="prof-del-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Delete Profile" aria-label="Delete Profile">
                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                </button>
                            ` : ""}
                        </div>
                    ` : ""}
                </div>

                <!-- School / Grade / College Strip -->
                ${hasSchoolInfo ? `
                    <div class="px-3.5 py-2.5 rounded-2xl bg-blue-500/12 border border-blue-400/30 text-xs space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5 font-bold text-blue-700 dark:text-blue-300">
                            <span>${schoolMeta.icon} ${escapeHtml(schoolMeta.label)}</span>
                            ${schoolMeta.gradeLabel ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-white/55 dark:bg-white/10">${escapeHtml(schoolMeta.gradeLabel)}</span>` : ""}
                        </div>
                        ${schoolMeta.schoolName ? `<p class="text-[11px] muted-text truncate">🏫 <strong class="secondary-text">${escapeHtml(schoolMeta.schoolName)}</strong></p>` : ""}
                    </div>
                ` : ""}

                <!-- Pet Veterinary ID Quick Strip -->
                ${isPet && (petSpecies || profile.petBreed || profile.vetClinic || profile.vetPhone || profile.petMicrochip || profile.petFixed) ? `
                    <div class="px-3.5 py-2.5 rounded-2xl bg-orange-500/12 border border-orange-400/30 text-xs space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5 font-bold text-orange-700 dark:text-orange-300">
                            <span>${petSpecies?.icon || "🐾"} ${escapeHtml(petSpecies?.label || "Pet")}${profile.petBreed ? ` — ${escapeHtml(profile.petBreed)}` : ""}</span>
                            ${profile.petFixed ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-white/50 dark:bg-white/10">${escapeHtml(profile.petFixed)}</span>` : ""}
                        </div>
                        ${(profile.vetClinic || profile.vetPhone) ? `
                            <p class="text-[11px] muted-text flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                ${profile.vetClinic ? `<span class="inline-flex items-center gap-1 flex-wrap"><span>🏥 Vet:</span> ${renderLocationLinkHtml(profile.vetClinic)}</span>` : ""}
                                ${profile.vetPhone ? `<a href="tel:${escapeHtml(sanitizeTelHref(profile.vetPhone))}" onclick="event.stopPropagation()" class="appt-action-link" title="Call ${escapeHtml(profile.vetPhone)}">📞 ${escapeHtml(profile.vetPhone)}</a>` : ""}
                            </p>
                        ` : ""}
                        ${profile.petMicrochip ? `<p class="text-[10.5px] muted-text font-mono">Chip: ${escapeHtml(profile.petMicrochip)}</p>` : ""}
                    </div>
                ` : ""}

                <!-- Optional Pregnancy Week Banner -->
                ${pregnancyInfo ? `
                    <div class="px-3.5 py-2.5 rounded-2xl bg-pink-500/15 border border-pink-400/35 text-xs space-y-0.5">
                        <p class="font-extrabold text-pink-600 dark:text-pink-300">
                            Week ${pregnancyInfo.week} • Trimester ${pregnancyInfo.trimester} (Size of a ${escapeHtml(pregnancyInfo.size.fruit)})
                        </p>
                        <p class="muted-text text-[11px] leading-snug">${escapeHtml(pregnancyInfo.tip)}</p>
                    </div>
                ` : ""}

                <!-- Multi-Role Life Stages -->
                ${stages.length > 0 ? `
                    <div class="flex flex-wrap gap-1.5">
                        ${stages.map((sid) => {
                            const s = LIFE_STAGES[sid];
                            return s ? `<span class="text-[11px] font-bold px-2.5 py-1 rounded-full app-pill">${escapeHtml(s.label)}</span>` : "";
                        }).join("")}
                    </div>
                ` : ""}

                <!-- Allergies, Dietary Guards & Medications -->
                ${(allergies.length > 0 || diets.length > 0 || meds.length > 0) ? `
                    <div class="space-y-1.5">
                        ${allergies.length > 0 ? `
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider text-rose-500">Allergies:</span>
                                ${allergies.map((a) => `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-300">${escapeHtml(a)}</span>`).join("")}
                            </div>
                        ` : ""}
                        ${diets.length > 0 ? `
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Diet:</span>
                                ${diets.map((d) => `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(d)}</span>`).join("")}
                            </div>
                        ` : ""}
                        ${meds.length > 0 ? `
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Meds:</span>
                                ${meds.slice(0, 3).map((m) => `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(m.name)}${m.dosage ? ` (${escapeHtml(m.dosage)})` : ""}</span>`).join("")}
                                ${meds.length > 3 ? `<span class="text-[10px] muted-text">+${meds.length - 3} more</span>` : ""}
                            </div>
                        ` : ""}
                    </div>
                ` : ""}

                <!-- Enabled Trackers Preview (Clickable to Jump Straight to Destination) -->
                ${modules.length > 0 ? `
                    <div class="subtle-card p-3 space-y-1.5">
                        <div class="flex items-center justify-between text-[11px]">
                            <span class="font-bold uppercase tracking-wider muted-text">Enabled Trackers (${modules.length})</span>
                            <span class="font-bold">${openTasksCount} open tasks</span>
                        </div>
                        <div class="flex flex-wrap gap-1">
                            ${modules.slice(0, 4).map((mid) => {
                                const m = TRACKABLE_MODULES.find((tm) => tm.id === mid);
                                if (!m) return "";
                                const dest = getTrackerDestination(mid);
                                return allowWorkspaceSwitch ? `
                                    <button
                                        type="button"
                                        data-prof-jump-view="${escapeHtml(dest.view)}"
                                        class="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-white/35 dark:bg-white/10 hover:bg-white/55 dark:hover:bg-white/20 transition-all cursor-pointer inline-flex items-center gap-1"
                                        title="Open ${escapeHtml(dest.label)} for ${escapeHtml(profile.name)}"
                                    >
                                        <span>${escapeHtml(m.label)}</span>
                                        <span class="opacity-70 text-[9.5px]">→ ${escapeHtml(dest.label)}</span>
                                    </button>
                                ` : `
                                    <span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-white/35 dark:bg-white/10 inline-flex items-center gap-1">
                                        <span>${escapeHtml(m.label)}</span>
                                    </span>
                                `;
                            }).join("")}
                            ${modules.length > 4 ? `<span class="text-[11px] muted-text px-1.5 py-0.5">+${modules.length - 4} more</span>` : ""}
                        </div>
                    </div>
                ` : ""}

                <!-- Care / Medical Notes -->
                ${profile.notes ? `
                    <p class="text-xs muted-text line-clamp-2 italic">"${escapeHtml(profile.notes)}"</p>
                ` : ""}
            </div>

            <!-- Card Footer Actions: Workspace Focus + Tailored Tracker Quick-Jumps -->
            ${allowWorkspaceSwitch ? `
                <div class="space-y-2 pt-2.5 border-t app-border">
                    ${quickJumps.length > 0 ? `
                        <div class="flex flex-wrap gap-1.5">
                            ${quickJumps.map((j) => `
                                <button
                                    type="button"
                                    data-prof-jump-view="${escapeHtml(j.view)}"
                                    class="btn-secondary flex-1 min-w-[92px] px-2.5 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                                    title="Focus ${escapeHtml(profile.name)} and open ${escapeHtml(j.label)}"
                                >
                                    <span>${j.icon}</span>
                                    <span>${escapeHtml(j.label)} →</span>
                                </button>
                            `).join("")}
                        </div>
                    ` : ""}
                    ${canSwitchWorkspace() ? `
                        <button type="button" class="prof-focus-btn w-full py-2 rounded-full text-xs font-bold ${isFocused ? "btn-primary" : "btn-secondary"}">
                            ${isFocused ? "✓ Focused Workspace (Tap to Show All)" : `Focus ${escapeHtml(profile.name)}'s Workspace`}
                        </button>
                    ` : ""}
                </div>
            ` : ""}
        </article>
    `;
}

// ============================================================================
// ADD / EDIT PROFILE MODAL WITH 16 CHIBI GALLERY, SCHOOL STAGE & PET PICKER
// ============================================================================

export function openProfileModal(existingProfile = null) {
    const isEdit = Boolean(existingProfile);

    if (!isEdit && !canManageProfiles()) {
        showToast("Only the Household Owner or a Parent can add new profiles.", "warning");
        return;
    }
    if (isEdit && !canEditProfile(existingProfile)) {
        showToast("You can only edit your own profile.", "warning");
        return;
    }

    const canManageAll = canManageProfiles();
    let selectedAvatarId = resolveAvatarId(existingProfile?.avatar);
    let userPickedAvatar = isEdit;
    let selectedColor = existingProfile?.color || PROFILE_COLORS[0];
    let selectedStages = new Set(existingProfile?.lifeStages || (isEdit ? [] : ["adult"]));
    let selectedPetType = existingProfile?.petType || "dog";
    let selectedAllergies = new Set(existingProfile?.allergies || []);
    let selectedDiets = new Set(existingProfile?.dietaryRestrictions || []);
    let selectedModules = new Set(
        existingProfile?.enabledModules || getRecommendedModulesForStages(Array.from(selectedStages))
    );
    let workingMeds = Array.isArray(existingProfile?.medications)
        ? existingProfile.medications.map((m) => ({
            name: String(m.name || ""),
            dosage: String(m.dosage || ""),
            schedule: String(m.schedule || "")
        }))
        : [];

    const initialIsPet = (existingProfile?.relationship === "pet") || selectedStages.has("pet");
    const initialSchoolLevel = existingProfile?.schoolLevel || "";
    const initialSchoolGrade = existingProfile?.schoolGrade || "";
    const initialSchoolName = existingProfile?.schoolName || existingProfile?.schoolOrWork || "";

    const modulesByGroup = TRACKABLE_MODULES.reduce((map, mod) => {
        if (!map[mod.group]) map[mod.group] = [];
        map[mod.group].push(mod);
        return map;
    }, {});

    openModal(isEdit ? `Edit Profile — ${existingProfile.name}` : "Create Animated Profile", `
        <form id="profile-editor-form" class="space-y-5">

            <!-- 1. LIVE CHIBI / KAWAII AVATAR PREVIEW & ORIGINAL 16-CHARACTER GALLERY -->
            <div class="subtle-card p-4 space-y-4">
                <div class="flex flex-col sm:flex-row items-center gap-4">
                    <div id="prof-live-avatar-preview" class="flex-shrink-0">
                        ${renderAnimatedAvatar(selectedAvatarId, {
                            size: "xl",
                            photoUrl: existingProfile?.photoUrl || "",
                            name: existingProfile?.name || "Preview"
                        })}
                    </div>
                    <div class="flex-1 w-full space-y-2 text-center sm:text-left">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Choose Chibi / Kawaii Character</p>
                        <p id="prof-selected-avatar-name" class="font-display font-bold text-sm">${escapeHtml(getAvatarMeta(selectedAvatarId).name)}</p>
                        <input
                            type="url"
                            name="photoUrl"
                            id="prof-photo-url-input"
                            value="${escapeHtml(existingProfile?.photoUrl || "")}"
                            class="app-input w-full px-3.5 py-2 rounded-full text-xs"
                            placeholder="Optional: paste a custom photo URL (leave blank for Chibi character)"
                        >
                    </div>
                </div>

                <div id="prof-avatar-gallery" class="grid grid-cols-4 sm:grid-cols-8 gap-2 max-h-56 overflow-y-auto custom-scroll p-1">
                    ${ANIMATED_AVATARS.map((av) => `
                        <button
                            type="button"
                            data-avatar-id="${escapeHtml(av.id)}"
                            class="avatar-choice-btn ${av.id === selectedAvatarId ? "selected" : ""}"
                            title="${escapeHtml(av.name)}"
                        >
                            ${renderAnimatedAvatar(av.id, { size: "md", name: av.name, interactive: false })}
                            <span class="text-[10px] font-bold truncate w-full text-center">${escapeHtml(av.name.split(" ")[0])}</span>
                        </button>
                    `).join("")}
                </div>
            </div>

            <!-- 2. CORE IDENTITY & COLOR -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Name *</label>
                    <input name="name" required value="${escapeHtml(existingProfile?.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Maya, Leo, Mochi">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Relationship</label>
                    <select name="relationship" id="prof-rel-select" class="app-input w-full px-3 py-2.5 rounded-2xl text-sm" ${canManageAll ? "" : "disabled"}>
                        ${RELATIONSHIPS.map((r) => `
                            <option value="${escapeHtml(r.id)}" ${(existingProfile?.relationship || "child") === r.id ? "selected" : ""}>
                                ${escapeHtml(r.label)}
                            </option>
                        `).join("")}
                    </select>
                </div>
            </div>

            <!-- 2A. SCHOOL STAGE, GRADE & COLLEGE (OPTIONAL — HIDDEN FOR PETS) -->
            <div id="prof-school-details-wrap" class="${initialIsPet ? "hidden" : ""} subtle-card p-4 space-y-3 border border-blue-400/30" style="background: linear-gradient(145deg, rgba(59,130,246,0.10), rgba(168,85,247,0.05));">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-300">🎒 School, Grade &amp; College (Optional)</span>
                    <span class="text-[10.5px] muted-text">Tailors School Studio automatically</span>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">School Stage</label>
                        <select name="schoolLevel" id="prof-school-level-select" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="" ${!initialSchoolLevel ? "selected" : ""}>✨ Auto-Detect (by Age)</option>
                            ${SCHOOL_LEVEL_OPTIONS.map((opt) => `
                                <option value="${escapeHtml(opt.id)}" ${initialSchoolLevel === opt.id ? "selected" : ""}>
                                    ${opt.icon} ${escapeHtml(opt.shortLabel)}
                                </option>
                            `).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Grade / Year / Major</label>
                        <input
                            name="schoolGrade"
                            id="prof-school-grade-input"
                            list="prof-school-grade-datalist"
                            value="${escapeHtml(initialSchoolGrade)}"
                            class="app-input w-full px-3 py-2 rounded-2xl text-xs"
                            placeholder="e.g., 3rd Grade, Junior, CS Major"
                        >
                        <datalist id="prof-school-grade-datalist">
                            ${getGradeSuggestionsList(initialSchoolLevel).map((g) => `<option value="${escapeHtml(g)}"></option>`).join("")}
                        </datalist>
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">School / University Name</label>
                        <input
                            name="schoolName"
                            value="${escapeHtml(initialSchoolName)}"
                            class="app-input w-full px-3 py-2 rounded-2xl text-xs"
                            placeholder="e.g., Oak Elementary, UCLA"
                        >
                    </div>
                </div>
            </div>

            <!-- 2B. SPECIFIC PET TYPE & VETERINARY ID (AUTO-SHOWN FOR PET PROFILES) -->
            <div id="prof-pet-details-wrap" class="${initialIsPet ? "" : "hidden"} subtle-card p-4 space-y-3 border border-orange-400/35" style="background: linear-gradient(145deg, rgba(251,146,60,0.12), rgba(244,114,182,0.06));">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-300">🐾 Specific Pet Type &amp; Vet ID</span>
                    <span class="text-[10.5px] muted-text">Powers Veterinary Specialist Studio</span>
                </div>

                <div>
                    <label class="block text-[11px] font-semibold mb-1.5 muted-text">Select Specific Pet Type *</label>
                    <div id="prof-pet-species-grid" class="flex flex-wrap gap-1.5">
                        ${PET_SPECIES_OPTIONS.map((sp) => `
                            <button
                                type="button"
                                data-pet-species="${escapeHtml(sp.id)}"
                                class="px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-all ${selectedPetType === sp.id ? "btn-primary" : "btn-secondary"}"
                            >
                                <span>${sp.icon}</span>
                                <span>${escapeHtml(sp.label)}</span>
                            </button>
                        `).join("")}
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Breed / Variety</label>
                        <input name="petBreed" value="${escapeHtml(existingProfile?.petBreed || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., Golden Retriever, Ragdoll, Holland Lop">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Spayed / Neutered Status</label>
                        <select name="petFixed" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                            <option value="" ${!existingProfile?.petFixed ? "selected" : ""}>Not specified</option>
                            <option value="Spayed / Neutered" ${existingProfile?.petFixed === "Spayed / Neutered" ? "selected" : ""}>Spayed / Neutered</option>
                            <option value="Intact" ${existingProfile?.petFixed === "Intact" ? "selected" : ""}>Intact</option>
                        </select>
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Microchip #</label>
                        <input name="petMicrochip" value="${escapeHtml(existingProfile?.petMicrochip || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono" placeholder="e.g., 9851120045...">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Primary Vet Clinic</label>
                        <input name="vetClinic" value="${escapeHtml(existingProfile?.vetClinic || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Clinic name or street address">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Vet / Emergency Phone</label>
                        <input type="tel" name="vetPhone" value="${escapeHtml(existingProfile?.vetPhone || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="(555) 123-4567">
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Date of Birth / Gotcha Day (for Age &amp; Birthday)</label>
                    <input type="date" name="dob" id="prof-dob-input" value="${escapeHtml(existingProfile?.dob || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1.5 muted-text">Profile Accent Color</label>
                    <div id="prof-color-swatches" class="flex flex-wrap gap-2">
                        ${PROFILE_COLORS.map((hex) => `
                            <button
                                type="button"
                                data-color-pick="${hex}"
                                class="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${selectedColor === hex ? "border-white scale-110 ring-2 ring-violet-400" : "border-white/40"}"
                                style="background:${hex};"
                                aria-label="Accent ${hex}"
                            ></button>
                        `).join("")}
                    </div>
                </div>
            </div>

            <!-- 3. MULTI-ROLE LIFE STAGES -->
            <div class="space-y-2">
                <div class="flex items-center justify-between">
                    <label class="text-xs font-extrabold uppercase tracking-wider muted-text">Life Stages &amp; Roles (Multi-Select)</label>
                    <button type="button" id="prof-auto-modules-btn" class="text-xs font-bold accent-gradient-text hover:underline">
                        Auto-Match Trackers
                    </button>
                </div>
                <div id="prof-stages-grid" class="flex flex-wrap gap-1.5">
                    ${Object.values(LIFE_STAGES).map((st) => `
                        <button
                            type="button"
                            data-stage-id="${escapeHtml(st.id)}"
                            class="px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${selectedStages.has(st.id) ? "btn-primary" : "btn-secondary"}"
                        >
                            ${escapeHtml(st.label)}
                        </button>
                    `).join("")}
                </div>

                <div id="prof-pregnancy-wrap" class="${selectedStages.has("pregnant") ? "" : "hidden"} subtle-card p-3 mt-2">
                    <label class="block text-xs font-semibold mb-1 muted-text">Pregnancy Start Date / Last Period (Optional)</label>
                    <input type="date" name="pregnancyStartDate" value="${escapeHtml(existingProfile?.pregnancyStartDate || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            </div>

            <!-- 4. ALLERGIES & DIETARY RESTRICTIONS -->
            <div class="space-y-3">
                <div>
                    <label class="block text-xs font-extrabold uppercase tracking-wider muted-text mb-1.5">Allergies (Auto-Warned in Meals &amp; Pet Care)</label>
                    <div id="prof-allergies-grid" class="flex flex-wrap gap-1.5">
                        ${COMMON_ALLERGENS.map((al) => `
                            <button
                                type="button"
                                data-allergy="${escapeHtml(al)}"
                                class="px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${selectedAllergies.has(al) ? "bg-rose-500 text-white shadow-sm" : "btn-secondary"}"
                            >
                                ${escapeHtml(al)}
                            </button>
                        `).join("")}
                    </div>
                    <input
                        type="text"
                        name="customAllergies"
                        value="${escapeHtml(Array.from(selectedAllergies).filter((a) => !COMMON_ALLERGENS.includes(a)).join(", "))}"
                        class="app-input w-full mt-2 px-3.5 py-2 rounded-2xl text-xs"
                        placeholder="Other allergies (comma-separated, e.g., Chicken, Grain, Pollen)"
                    >
                </div>

                <div>
                    <label class="block text-xs font-extrabold uppercase tracking-wider muted-text mb-1.5">Dietary Preferences</label>
                    <div id="prof-diets-grid" class="flex flex-wrap gap-1.5">
                        ${DIETARY_RESTRICTIONS.map((diet) => `
                            <button
                                type="button"
                                data-diet="${escapeHtml(diet)}"
                                class="px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${selectedDiets.has(diet) ? "btn-primary" : "btn-secondary"}"
                            >
                                ${escapeHtml(diet)}
                            </button>
                        `).join("")}
                    </div>
                </div>
            </div>

            <!-- 5. SCHEDULED MEDICATIONS & SUPPLEMENTS -->
            <div class="subtle-card p-3.5 space-y-2.5">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold uppercase tracking-wider muted-text">Scheduled Medications &amp; Vitamins</span>
                    <button type="button" id="prof-add-med-row-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">+ Add Med</button>
                </div>
                <div id="prof-meds-list" class="space-y-2"></div>
            </div>

            <!-- 6. ENABLED TRACKERS (DYNAMICALLY SHOWS / HIDES SIDEBAR ORBS & SUBTABS) -->
            <details class="subtle-card p-3.5" open>
                <summary class="text-xs font-extrabold uppercase tracking-wider cursor-pointer select-none flex items-center justify-between gap-2">
                    <span>Enabled Trackers (<span id="prof-mod-count">${selectedModules.size}</span> selected)</span>
                    <span class="muted-text text-[11px] font-semibold">Toggle ▾</span>
                </summary>
                <div class="flex flex-wrap items-center justify-between gap-2 mt-2 pb-2 border-b app-border">
                    <p class="text-[11px] muted-text flex-1 min-w-[200px]">
                        Every checked tracker dynamically shows its sidebar orb &amp; tabs when viewing this person. Each badge shows where it appears:
                    </p>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        <button type="button" id="prof-mods-match-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">✨ Auto-Match</button>
                        <button type="button" id="prof-mods-clear-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">Clear</button>
                    </div>
                </div>
                <div id="prof-modules-groups" class="mt-3 space-y-3 max-h-64 overflow-y-auto custom-scroll pr-1">
                    ${Object.entries(modulesByGroup).map(([groupName, mods]) => `
                        <div>
                            <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text mb-1.5">${escapeHtml(groupName)}</p>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                ${mods.map((m) => {
                                    const dest = getTrackerDestination(m.id);
                                    return `
                                        <label class="tracker-dest-row flex items-center justify-between gap-2 text-xs font-medium px-2.5 py-1.5 rounded-xl bg-white/25 dark:bg-white/5 cursor-pointer hover:bg-white/40 dark:hover:bg-white/10 transition-colors">
                                            <span class="flex items-center gap-2 min-w-0">
                                                <input type="checkbox" class="app-checkbox prof-mod-cb flex-shrink-0" value="${escapeHtml(m.id)}" ${selectedModules.has(m.id) ? "checked" : ""}>
                                                <span class="truncate">${escapeHtml(m.label)}</span>
                                            </span>
                                            <span class="tracker-dest-pill flex-shrink-0" title="Appears in ${escapeHtml(dest.label)}">
                                                → ${escapeHtml(dest.label)}
                                            </span>
                                        </label>
                                    `;
                                }).join("")}
                            </div>
                        </div>
                    `).join("")}
                </div>
            </details>

            <!-- 7. MEDICAL / SCHOOL / PET CARE NOTES -->
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Important Care, School, Doctor, or Pet Notes</label>
                <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Pediatrician Dr. Kim, blood type, school teacher, vet clinic, favorite treats...">${escapeHtml(existingProfile?.notes || "")}</textarea>
            </div>

            <!-- SUBMIT BAR -->
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="prof-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Changes" : "Create Profile"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-2xl",
        onMount: (bodyEl) => {
            const syncRoleSectionsVisibility = () => {
                const relVal = bodyEl.querySelector("#prof-rel-select")?.value || existingProfile?.relationship || "";
                const showPet = relVal === "pet" || selectedStages.has("pet");
                bodyEl.querySelector("#prof-pet-details-wrap")?.classList.toggle("hidden", !showPet);
                bodyEl.querySelector("#prof-school-details-wrap")?.classList.toggle("hidden", showPet);
            };

            const schoolLevelSel = bodyEl.querySelector("#prof-school-level-select");
            const gradeDatalist = bodyEl.querySelector("#prof-school-grade-datalist");
            schoolLevelSel?.addEventListener("change", () => {
                if (!gradeDatalist) return;
                const list = getGradeSuggestionsList(schoolLevelSel.value);
                gradeDatalist.innerHTML = list.map((g) => `<option value="${escapeHtml(g)}"></option>`).join("");
            });

            const selectAvatarInUI = (avatarId) => {
                selectedAvatarId = resolveAvatarId(avatarId);
                bodyEl.querySelectorAll("[data-avatar-id]").forEach((b) => {
                    b.classList.toggle("selected", b.dataset.avatarId === selectedAvatarId);
                });
                refreshPreview();
            };

            const refreshPreview = () => {
                const previewEl = bodyEl.querySelector("#prof-live-avatar-preview");
                const nameLabel = bodyEl.querySelector("#prof-selected-avatar-name");
                const photoVal = bodyEl.querySelector("#prof-photo-url-input")?.value.trim() || "";
                const meta = getAvatarMeta(selectedAvatarId);
                if (previewEl) {
                    previewEl.innerHTML = renderAnimatedAvatar(selectedAvatarId, {
                        size: "xl",
                        photoUrl: photoVal,
                        name: meta.name
                    });
                }
                if (nameLabel) {
                    nameLabel.textContent = photoVal ? "Custom Photo (Active)" : meta.name;
                }
            };

            const syncModuleCheckboxes = () => {
                bodyEl.querySelectorAll(".prof-mod-cb").forEach((cb) => {
                    cb.checked = selectedModules.has(cb.value);
                });
                const countEl = bodyEl.querySelector("#prof-mod-count");
                if (countEl) countEl.textContent = String(selectedModules.size);
            };

            const renderMedsRows = () => {
                const listEl = bodyEl.querySelector("#prof-meds-list");
                if (!listEl) return;
                if (workingMeds.length === 0) {
                    listEl.innerHTML = `<p class="text-[11px] muted-text">No scheduled medications yet. Add daily vitamins or prescriptions to track doses.</p>`;
                    return;
                }
                listEl.innerHTML = workingMeds.map((m, idx) => `
                    <div class="grid grid-cols-12 gap-1.5 items-center" data-med-idx="${idx}">
                        <input type="text" class="med-name-inp app-input col-span-5 px-2.5 py-1.5 rounded-xl text-xs" value="${escapeHtml(m.name)}" placeholder="Name (e.g., Vitamin D)">
                        <input type="text" class="med-dose-inp app-input col-span-3 px-2.5 py-1.5 rounded-xl text-xs" value="${escapeHtml(m.dosage)}" placeholder="Dosage">
                        <input type="text" class="med-sched-inp app-input col-span-3 px-2.5 py-1.5 rounded-xl text-xs" value="${escapeHtml(m.schedule)}" placeholder="Morning">
                        <button type="button" class="med-rm-btn icon-btn col-span-1 h-7 rounded-full flex items-center justify-center" title="Remove">
                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                        </button>
                    </div>
                `).join("");

                listEl.querySelectorAll("[data-med-idx]").forEach((row) => {
                    const idx = Number(row.dataset.medIdx);
                    row.querySelector(".med-name-inp")?.addEventListener("input", (e) => { workingMeds[idx].name = e.target.value; });
                    row.querySelector(".med-dose-inp")?.addEventListener("input", (e) => { workingMeds[idx].dosage = e.target.value; });
                    row.querySelector(".med-sched-inp")?.addEventListener("input", (e) => { workingMeds[idx].schedule = e.target.value; });
                    row.querySelector(".med-rm-btn")?.addEventListener("click", async () => {
                        const medName = workingMeds[idx]?.name?.trim() || "this medication";
                        const ok = await confirmDeleteModal({
                            title: "Remove medication?",
                            itemName: medName,
                            confirmLabel: "Yes, Remove"
                        });
                        if (!ok) return;
                        workingMeds.splice(idx, 1);
                        renderMedsRows();
                    });
                });
            };

            renderMedsRows();
            bodyEl.querySelector("#prof-add-med-row-btn")?.addEventListener("click", () => {
                workingMeds.push({ name: "", dosage: "", schedule: "Daily" });
                renderMedsRows();
            });

            bodyEl.querySelectorAll("[data-avatar-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    userPickedAvatar = true;
                    selectAvatarInUI(btn.dataset.avatarId);
                });
            });

            bodyEl.querySelectorAll("[data-pet-species]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    selectedPetType = btn.dataset.petSpecies || "dog";
                    bodyEl.querySelectorAll("[data-pet-species]").forEach((b) => {
                        b.className = `px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-all ${b.dataset.petSpecies === selectedPetType ? "btn-primary" : "btn-secondary"}`;
                    });
                });
            });

            bodyEl.querySelector("#prof-photo-url-input")?.addEventListener("input", refreshPreview);

            bodyEl.querySelectorAll("[data-color-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    selectedColor = btn.dataset.colorPick;
                    bodyEl.querySelectorAll("[data-color-pick]").forEach((b) => {
                        const active = b.dataset.colorPick === selectedColor;
                        b.classList.toggle("border-white", active);
                        b.classList.toggle("scale-110", active);
                        b.classList.toggle("ring-2", active);
                        b.classList.toggle("ring-violet-400", active);
                        b.classList.toggle("border-white/40", !active);
                    });
                });
            });

            const relAvatarHints = {
                me: "chibi-dad",
                spouse: "chibi-mom",
                child: "chibi-girl",
                baby: "chibi-baby",
                parent: "chibi-dad",
                grandparent: "chibi-grandma",
                pet: "chibi-puppy"
            };
            bodyEl.querySelector("#prof-rel-select")?.addEventListener("change", (e) => {
                const rel = e.target.value;
                if (!userPickedAvatar && relAvatarHints[rel]) {
                    selectAvatarInUI(relAvatarHints[rel]);
                }
                if (rel === "pet" && !selectedStages.has("pet")) {
                    selectedStages = new Set(["pet"]);
                    bodyEl.querySelectorAll("[data-stage-id]").forEach((b) => {
                        b.className = `px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${selectedStages.has(b.dataset.stageId) ? "btn-primary" : "btn-secondary"}`;
                    });
                    selectedModules = new Set(getRecommendedModulesForStages(["pet"]));
                    syncModuleCheckboxes();
                }
                syncRoleSectionsVisibility();
            });

            bodyEl.querySelectorAll("[data-stage-id]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const sid = btn.dataset.stageId;
                    if (selectedStages.has(sid)) selectedStages.delete(sid);
                    else selectedStages.add(sid);
                    btn.className = `px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${selectedStages.has(sid) ? "btn-primary" : "btn-secondary"}`;
                    bodyEl.querySelector("#prof-pregnancy-wrap")?.classList.toggle("hidden", !selectedStages.has("pregnant"));
                    syncRoleSectionsVisibility();
                });
            });

            const autoMatchTrackers = () => {
                const rec = getRecommendedModulesForStages(Array.from(selectedStages));
                selectedModules = new Set(rec);
                syncModuleCheckboxes();
                showToast(`Matched ${rec.length} recommended trackers!`, "info");
            };

            bodyEl.querySelector("#prof-auto-modules-btn")?.addEventListener("click", autoMatchTrackers);
            bodyEl.querySelector("#prof-mods-match-btn")?.addEventListener("click", autoMatchTrackers);
            bodyEl.querySelector("#prof-mods-clear-btn")?.addEventListener("click", () => {
                selectedModules = new Set();
                syncModuleCheckboxes();
            });

            bodyEl.querySelectorAll("[data-allergy]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const al = btn.dataset.allergy;
                    if (selectedAllergies.has(al)) selectedAllergies.delete(al);
                    else selectedAllergies.add(al);
                    btn.className = `px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${selectedAllergies.has(al) ? "bg-rose-500 text-white shadow-sm" : "btn-secondary"}`;
                });
            });

            bodyEl.querySelectorAll("[data-diet]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const d = btn.dataset.diet;
                    if (selectedDiets.has(d)) selectedDiets.delete(d);
                    else selectedDiets.add(d);
                    btn.className = `px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${selectedDiets.has(d) ? "btn-primary" : "btn-secondary"}`;
                });
            });

            bodyEl.querySelectorAll(".prof-mod-cb").forEach((cb) => {
                cb.addEventListener("change", () => {
                    if (cb.checked) selectedModules.add(cb.value);
                    else selectedModules.delete(cb.value);
                    const countEl = bodyEl.querySelector("#prof-mod-count");
                    if (countEl) countEl.textContent = String(selectedModules.size);
                });
            });

            bodyEl.querySelector("#prof-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#profile-editor-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;

                if (!isEdit && !canManageProfiles()) {
                    showToast("Only Owner or Parent can add new profiles.", "error");
                    return;
                }
                if (isEdit && !canEditProfile(existingProfile)) {
                    showToast("You can only edit your own profile.", "error");
                    return;
                }

                const fd = new FormData(e.target);
                const name = String(fd.get("name") || "").trim();
                if (!name) return;

                const finalRelationship = canManageAll
                    ? String(fd.get("relationship") || "member")
                    : (existingProfile?.relationship || "member");
                const isPetProfile = finalRelationship === "pet" || selectedStages.has("pet");

                const customAllergies = String(fd.get("customAllergies") || "")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);

                const cleanedMeds = workingMeds
                    .map((m) => ({
                        name: String(m.name || "").trim(),
                        dosage: String(m.dosage || "").trim(),
                        schedule: String(m.schedule || "").trim()
                    }))
                    .filter((m) => m.name);

                const finalAllergies = Array.from(new Set([...selectedAllergies, ...customAllergies]));
                const schoolNameClean = isPetProfile ? "" : String(fd.get("schoolName") || "").trim();

                const payload = {
                    name,
                    avatar: selectedAvatarId,
                    photoUrl: String(fd.get("photoUrl") || "").trim(),
                    color: selectedColor,
                    relationship: finalRelationship,
                    dob: String(fd.get("dob") || ""),
                    lifeStages: Array.from(selectedStages),
                    pregnancyStartDate: selectedStages.has("pregnant") ? String(fd.get("pregnancyStartDate") || "") : "",
                    schoolLevel: isPetProfile ? "" : String(fd.get("schoolLevel") || "").trim(),
                    schoolGrade: isPetProfile ? "" : String(fd.get("schoolGrade") || "").trim(),
                    schoolName: schoolNameClean,
                    schoolOrWork: schoolNameClean,
                    petType: isPetProfile ? (selectedPetType || "dog") : "",
                    petBreed: isPetProfile ? String(fd.get("petBreed") || "").trim() : "",
                    petFixed: isPetProfile ? String(fd.get("petFixed") || "") : "",
                    petMicrochip: isPetProfile ? String(fd.get("petMicrochip") || "").trim() : "",
                    vetClinic: isPetProfile ? String(fd.get("vetClinic") || "").trim() : "",
                    vetPhone: isPetProfile ? String(fd.get("vetPhone") || "").trim() : "",
                    allergies: finalAllergies,
                    dietaryRestrictions: Array.from(selectedDiets),
                    medications: cleanedMeds,
                    enabledModules: Array.from(selectedModules),
                    notes: String(fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                try {
                    if (isEdit && existingProfile?.id) {
                        await updateDoc(householdDocRef(state.householdId, "profiles", existingProfile.id), payload);
                        showToast(`Updated ${name}'s profile & active trackers!`, "success");
                    } else {
                        await addDoc(householdCol(state.householdId, "profiles"), {
                            ...payload,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        showToast(`Added ${name} to your household!`, "success");
                    }
                    closeModal();
                } catch (err) {
                    console.error("Profile save error:", err);
                    showToast("Could not save profile. Check permissions and try again.", "error");
                }
            });
        }
    });
}

// ============================================================================
// HELPERS & EVENT BINDINGS
// ============================================================================

function matchesRelationFilter(profile, filter) {
    if (filter === "all") return true;
    const stages = profile.lifeStages || [];
    const rel = profile.relationship || "";
    if (filter === "pets") return rel === "pet" || stages.includes("pet");
    if (filter === "kids") {
        return ["child", "baby"].includes(rel)
            || stages.some((s) => ["newborn_baby", "toddler", "preschool", "school_age", "teenager"].includes(s));
    }
    if (filter === "adults") {
        return rel !== "pet" && !["child", "baby"].includes(rel);
    }
    return true;
}

function getActiveProfileLabel() {
    if (state.activeProfileId === "all") return "All Household";
    const found = (state.profiles || []).find((p) => p.id === state.activeProfileId);
    return found ? found.name : "All Household";
}

function bindPeopleEvents(container, navigate) {
    container.querySelector("#people-add-btn")?.addEventListener("click", () => openProfileModal(null));
    container.querySelector("#people-empty-add-btn")?.addEventListener("click", () => openProfileModal(null));
    container.querySelector("#people-roles-btn")?.addEventListener("click", openHouseholdSettingsModal);

    container.querySelector("#people-reset-scope-btn")?.addEventListener("click", () => {
        setActiveProfile("all");
        showToast("Showing full household workspace", "info");
    });

    container.querySelectorAll("[data-rel-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeRelationFilter = btn.dataset.relFilter;
            renderPeople(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-profile-card-id]").forEach((card) => {
        const profId = card.dataset.profileCardId;
        const profile = (state.profiles || []).find((p) => p.id === profId);
        if (!profile) return;

        card.querySelector(".prof-edit-btn")?.addEventListener("click", () => openProfileModal(profile));

        card.querySelector(".prof-focus-btn")?.addEventListener("click", (e) => {
            const nextId = state.activeProfileId === profId ? "all" : profId;
            setActiveProfile(nextId);
            if (nextId !== "all") {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Workspace focused on ${profile.name}`, "success");
            } else {
                showToast("Viewing full household", "info");
            }
        });

        card.querySelectorAll("[data-prof-jump-view]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const targetView = btn.dataset.profJumpView || "health";
                setActiveProfile(profId);
                navigate(targetView);
            });
        });

        card.querySelector(".prof-del-btn")?.addEventListener("click", async () => {
            if (!state.householdId) return;
            if (!canDeleteProfile(profile)) {
                showToast("Only Owner or Parent can delete profiles.", "warning");
                return;
            }
            const ok = await confirmDeleteModal({
                title: "Delete profile?",
                itemName: profile.name,
                message: "Their shared tasks and notes will stay safe in the household."
            });
            if (!ok) return;
            try {
                await deleteDoc(householdDocRef(state.householdId, "profiles", profId));
                if (state.activeProfileId === profId) setActiveProfile("all");
                showToast(`Removed ${profile.name}`, "info");
            } catch (err) {
                console.error("Profile delete error:", err);
                showToast("Could not delete profile.", "error");
            }
        });
    });
}
