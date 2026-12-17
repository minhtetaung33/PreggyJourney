// ============================================================================
// NestKnot — More Life Modules, Pet Care Studio & Rule-Based Automations
// Exports: renderMoreModules, renderPetCare, cleanupMoreTimers
// Kawaii Icons • Chibi Avatars • Edit Everything • Cute Yes/No Delete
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
    saveUserPrefs,
    filterByActiveProfile,
    setActiveProfile,
    getProfileById,
    getTodayISO,
    formatDateShort,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    canEditModule,
    isAdultOrCaregiver
} from "../state.js";

import {
    BUILTIN_RULES_INFO,
    CUSTOM_RULE_TRIGGERS,
    CUSTOM_RULE_ACTIONS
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
    renderKawaiiIcon,
    renderProductIcon,
    renderProductIconPicker,
    bindProductIconPicker,
    guessProductIcon
} from "../avatars.js";

import {
    hasPetCareEnabled,
    resolvePetCareTrackers
} from "../life-stage.js";

// --- Catalog of Optional "More" Modules ---
const EXTRA_MODULES = [
    { id: "wishlist",     label: "Shopping Wishlist",     kwIcon: "more",      desc: "Track desired items, prices, store links & purchase progress." },
    { id: "travel",       label: "Travel Planner",        kwIcon: "env",       desc: "Destinations, trip dates, itineraries & packing notes." },
    { id: "event",        label: "Events & Activities",   kwIcon: "calendar",  desc: "Parties, family outings, playdates & community events." },
    { id: "gift",         label: "Gift & Birthday Plan",  kwIcon: "sparkles",  desc: "Gift ideas, recipients, budgets & wrapped status." },
    { id: "pet_care",     label: "Pet Care Tracker",      prodIcon: "pet",     desc: "Vet visits, vaccines, medications, feeding & grooming." },
    { id: "vehicle",      label: "Vehicle Maintenance",   kwIcon: "household", desc: "Oil changes, tire rotations, mileage, registration & service costs." },
    { id: "contact",      label: "Contact Directory",     kwIcon: "people",    desc: "Doctors, schools, contractors, emergency & family contacts." },
    { id: "bucket_list",  label: "Bucket List",           kwIcon: "goals",     desc: "Dream experiences, places to see & life adventures." },
    { id: "project",      label: "Personal Projects",     kwIcon: "customize", desc: "Side projects, creative builds & progress milestones." },
    { id: "time_tracker", label: "Time Tracker",          kwIcon: "clock",     desc: "Live stopwatch & logs for work, study, hobbies & caregiving." },
    { id: "volunteer",    label: "Volunteer & Community", kwIcon: "family",    desc: "Community service events, organizations & total hours." },
    { id: "automations",  label: "Rule Automations",      kwIcon: "sparkles",  desc: "Deterministic IF → THEN rules that keep life organized without AI." }
];

const TIME_CATEGORIES = ["Work", "Study", "Personal Project", "Household", "Caregiving", "Hobby", "Fitness", "Volunteer"];

// --- Local Module UI State ---
let activeExtraId = "wishlist";
let moduleSearchTerm = "";
let petCareCatFilter = "all";

// --- Live Time Tracker Stopwatch State ---
let ttInterval = null;
let ttElapsedSec = 0;
let ttRunning = false;
let ttLabelInput = "";
let ttCategory = "Work";

// ============================================================================
// HELPERS & CLEANUP
// ============================================================================

export function cleanupMoreTimers() {
    if (ttInterval) {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
    }
}

function fmtHHMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function safeHref(url) {
    const raw = (url || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
}

function canDeleteExtra(item) {
    return isAdultOrCaregiver() || item.createdBy === state.userId;
}

function renderModuleIcon(mod, size = "xs") {
    if (mod?.prodIcon) {
        return renderProductIcon(mod.prodIcon, { size });
    }
    return renderKawaiiIcon(mod?.kwIcon || "more", { size, animate: false });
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

function getVisibleExtraModules() {
    const hidden = new Set(state.userPrefs.hiddenExtraModules || []);
    return EXTRA_MODULES.filter((m) => !hidden.has(m.id));
}

function getItemsForModule(moduleId) {
    const filtered = filterByActiveProfile(state.extras).filter((e) => e.moduleType === moduleId);
    const q = moduleSearchTerm.trim().toLowerCase();
    if (!q) return filtered;
    return filtered.filter((i) =>
        `${i.title || ""} ${i.category || ""} ${i.location || ""} ${i.recipient || ""} ${i.notes || ""} ${i.phone || ""} ${i.email || ""} ${i.vehicleName || ""}`
            .toLowerCase()
            .includes(q)
    );
}

// ============================================================================
// DEDICATED PET CARE STUDIO (WIRED TO 🐾 PET CARE SIDEBAR ORB)
// ============================================================================

export function renderPetCare(container, navigate) {
    if (!container) return;

    const petMod = EXTRA_MODULES.find((m) => m.id === "pet_care");
    const petProfiles = (state.profiles || []).filter((p) => hasPetCareEnabled(p));
    const focusedPet = state.activeProfileId && state.activeProfileId !== "all"
        ? getProfileById(state.activeProfileId)
        : (petProfiles[0] || null);
    const petFlags = resolvePetCareTrackers(focusedPet);

    const allPetItems = filterByActiveProfile(state.extras)
        .filter((e) => e.moduleType === "pet_care")
        .sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    const visibleItems = petCareCatFilter === "all"
        ? allPetItems
        : allPetItems.filter((i) => (i.category || "Vet & Vaccine") === petCareCatFilter);

    const openVetCount = allPetItems.filter((i) => !i.completed && i.category === "Vet & Vaccine").length;
    const openMedCount = allPetItems.filter((i) => !i.completed && i.category === "Medication").length;
    const openFeedCount = allPetItems.filter((i) => !i.completed && i.category === "Feeding & Supplies").length;
    const openGroomCount = allPetItems.filter((i) => !i.completed && i.category === "Grooming").length;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- PET CARE HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(251,146,60,0.18), rgba(244,114,182,0.12), rgba(253,224,71,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-14 h-14 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${focusedPet
                            ? renderAnimatedAvatar(focusedPet.avatar, { size: "lg", photoUrl: focusedPet.photoUrl || "", name: focusedPet.name, interactive: false })
                            : renderProductIcon("pet", { size: "lg" })
                        }
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-300">
                            Feeding • Vet &amp; Vaccines • Medications • Grooming &amp; Walks
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>🐾 Pet Care Studio</span>
                            ${focusedPet ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full app-pill">${escapeHtml(focusedPet.name)}</span>` : ""}
                        </h1>
                        <p class="text-sm muted-text mt-0.5">Keep every furry friend healthy, fed, vaccinated, and happy in one cozy space.</p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    <button type="button" id="pet-open-cal-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">
                        📅 Vet Calendar →
                    </button>
                    <button type="button" id="pet-add-entry-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                        + Add Pet Care Task
                    </button>
                </div>
            </section>

            <!-- PET PROFILE SWITCHER -->
            ${petProfiles.length > 0 ? `
                <section class="surface-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
                    <span class="text-xs font-extrabold uppercase tracking-wider muted-text mr-1">🐾 Pets:</span>
                    <button type="button" data-pet-scope="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${state.activeProfileId === "all" ? "app-pill" : "btn-secondary"}">All Pets</button>
                    ${petProfiles.map((p) => `
                        <button type="button" data-pet-scope="${escapeHtml(p.id)}" class="pl-1.5 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${state.activeProfileId === p.id ? "app-pill" : "btn-secondary"}">
                            ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                            <span>${escapeHtml(p.name)}</span>
                        </button>
                    `).join("")}
                </section>
            ` : ""}

            <!-- 4 PET CARE KPI STUDIO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                ${petFlags.feeding ? `
                    <button type="button" data-pet-quick-cat="Feeding & Supplies" class="pet-studio-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2 h-full" style="background: linear-gradient(145deg, rgba(251,146,60,0.16), transparent 80%);">
                        <span class="text-2xl">🥣</span>
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Feeding &amp; Supplies</p>
                            <p class="font-display text-xl font-extrabold mt-0.5">${openFeedCount} <span class="text-xs font-semibold muted-text">open</span></p>
                        </div>
                    </button>
                ` : ""}
                ${petFlags.vet ? `
                    <button type="button" data-pet-quick-cat="Vet & Vaccine" class="pet-studio-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2 h-full" style="background: linear-gradient(145deg, rgba(16,185,129,0.16), transparent 80%);">
                        <span class="text-2xl">🩺</span>
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Vet &amp; Vaccines</p>
                            <p class="font-display text-xl font-extrabold mt-0.5">${openVetCount} <span class="text-xs font-semibold muted-text">upcoming</span></p>
                        </div>
                    </button>
                ` : ""}
                ${petFlags.meds ? `
                    <button type="button" data-pet-quick-cat="Medication" class="pet-studio-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2 h-full" style="background: linear-gradient(145deg, rgba(56,189,248,0.16), transparent 80%);">
                        <span class="text-2xl">💊</span>
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Pet Medications</p>
                            <p class="font-display text-xl font-extrabold mt-0.5">${openMedCount} <span class="text-xs font-semibold muted-text">due</span></p>
                        </div>
                    </button>
                ` : ""}
                ${petFlags.grooming ? `
                    <button type="button" data-pet-quick-cat="Grooming" class="pet-studio-card bento-metric-orb gaze-target p-4 text-left flex flex-col justify-between gap-2 h-full" style="background: linear-gradient(145deg, rgba(244,114,182,0.16), transparent 80%);">
                        <span class="text-2xl">🐾</span>
                        <div>
                            <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Grooming &amp; Walks</p>
                            <p class="font-display text-xl font-extrabold mt-0.5">${openGroomCount} <span class="text-xs font-semibold muted-text">scheduled</span></p>
                        </div>
                    </button>
                ` : ""}
            </section>

            <!-- 1-TAP QUICK LOG BAR -->
            <section class="surface-card rounded-2xl p-4 flex flex-wrap items-center gap-2">
                <span class="text-xs font-extrabold uppercase tracking-wider muted-text mr-1">⚡ Quick Log:</span>
                <button type="button" data-pet-instant="Feeding & Supplies|Fed Breakfast / Dinner" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">🥣 Fed Meal</button>
                <button type="button" data-pet-instant="Grooming|Walk & Playtime" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">🐕 Walk &amp; Play</button>
                <button type="button" data-pet-instant="Medication|Flea / Heartworm Dose" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">💊 Monthly Dose</button>
                <button type="button" data-pet-instant="Grooming|Bath & Brush" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">🛁 Bath &amp; Brush</button>
            </section>

            <!-- FILTERED CARE LOGS -->
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap gap-1.5">
                        ${["all", "Feeding & Supplies", "Vet & Vaccine", "Medication", "Grooming"].map((cat) => `
                            <button type="button" data-pet-cat="${escapeHtml(cat)}" class="px-3 py-1.5 rounded-full text-xs font-bold ${petCareCatFilter === cat ? "app-pill" : "btn-secondary"}">
                                ${cat === "all" ? `All (${allPetItems.length})` : escapeHtml(cat)}
                            </button>
                        `).join("")}
                    </div>
                </div>

                ${visibleItems.length === 0 ? `
                    <div class="subtle-card p-10 text-center space-y-2">
                        <div class="flex justify-center">${renderProductIcon("pet", { size: "lg" })}</div>
                        <p class="font-bold text-sm">No pet care entries here yet</p>
                        <p class="text-xs muted-text">Use a Quick Log button above or add a vet appointment, vaccine, medication, or grooming note.</p>
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        ${visibleItems.map((item) => renderExtraCard("pet_care", item)).join("")}
                    </div>
                `}
            </section>
        </div>
    `;

    // Bind Pet Care Events
    container.querySelector("#pet-open-cal-btn")?.addEventListener("click", () => navigate("calendar"));
    container.querySelector("#pet-add-entry-btn")?.addEventListener("click", () => openExtraEntryModal(petMod, null));

    container.querySelectorAll("[data-pet-scope]").forEach((btn) => {
        btn.addEventListener("click", () => setActiveProfile(btn.dataset.petScope));
    });

    container.querySelectorAll("[data-pet-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            petCareCatFilter = btn.dataset.petCat || "all";
            renderPetCare(container, navigate);
        });
    });

    container.querySelectorAll("[data-pet-quick-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
            petCareCatFilter = btn.dataset.petQuickCat || "all";
            renderPetCare(container, navigate);
        });
    });

    container.querySelectorAll("[data-pet-instant]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const [category, title] = (btn.dataset.petInstant || "").split("|");
            const rect = e.currentTarget.getBoundingClientRect();
            await addDoc(householdCol(state.householdId, "extras"), {
                moduleType: "pet_care",
                title: title || "Pet Care",
                category: category || "Feeding & Supplies",
                dueDate: getTodayISO(),
                profileId: focusedPet?.id || state.activeProfileId || "all",
                completed: true,
                isPrivate: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged "${title}" for ${focusedPet?.name || "your pet"}! 🐾`, "success");
        });
    });

    container.querySelectorAll(".extra-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            await updateDoc(householdDocRef(state.householdId, "extras", cb.dataset.exId), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    container.querySelectorAll(".extra-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (item) openExtraEntryModal(petMod, item);
        });
    });

    container.querySelectorAll(".extra-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            const ok = await confirmDeleteModal({
                title: "Delete pet care entry?",
                itemName: item?.title || "Entry"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.exId));
            showToast("Removed entry.", "info");
        });
    });
}

// ============================================================================
// MAIN RENDER ENTRYPOINT (MORE LIFE MODULES)
// ============================================================================

export function renderMoreModules(container, navigate) {
    if (!container) return;

    const visibleModules = getVisibleExtraModules();
    if (visibleModules.length > 0 && !visibleModules.some((m) => m.id === activeExtraId)) {
        activeExtraId = visibleModules[0].id;
    }

    const activeMod = EXTRA_MODULES.find((m) => m.id === activeExtraId) || EXTRA_MODULES[0];

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(100,116,139,0.16), rgba(139,92,246,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("more", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">
                            Optional Life Organizers &amp; Rule-Based Automations
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">More Life Modules</h1>
                        <p class="text-sm muted-text mt-0.5">Turn optional modules on or off to tailor your hub—from travel, pets, vehicles, and wishlists to custom automations.</p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 flex-shrink-0">
                    <button type="button" id="more-customize-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                        ${renderKawaiiIcon("customize", { size: "xs", animate: false })}
                        <span>Choose Modules</span>
                    </button>
                    ${activeMod.id === "automations" ? (
                        canEditModule("rules")
                            ? `<button type="button" id="more-primary-add-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">+ Create Rule</button>`
                            : ""
                    ) : activeMod.id !== "time_tracker" ? `
                        <button type="button" id="more-primary-add-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm">
                            + Add ${escapeHtml(activeMod.label.split(" ")[0])}
                        </button>
                    ` : ""}
                </div>
            </section>

            <!-- MODULE LAUNCHER PILLS -->
            <section class="flex flex-wrap gap-2">
                ${visibleModules.map((m) => {
                    const count = m.id === "automations"
                        ? state.rules.length
                        : state.extras.filter((e) => e.moduleType === m.id).length;
                    const isActive = m.id === activeExtraId;
                    return `
                        <button
                            type="button"
                            data-extra-mod="${m.id}"
                            class="px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all ${isActive ? "btn-primary shadow-sm" : "surface-card hover:border-indigo-400"}"
                        >
                            ${renderModuleIcon(m, "xs")}
                            <span>${escapeHtml(m.label)}</span>
                            ${count > 0 ? `<span class="text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? "bg-white/25" : "subtle-card"}">${count}</span>` : ""}
                        </button>
                    `;
                }).join("")}
            </section>

            <!-- ACTIVE MODULE WORKSPACE -->
            <section id="more-active-workspace">
                ${visibleModules.length === 0 ? `
                    <div class="surface-card rounded-3xl p-10 text-center space-y-3">
                        <div class="flex justify-center">${renderKawaiiIcon("more", { size: "xl" })}</div>
                        <h2 class="font-display font-bold text-lg">All optional modules are currently hidden</h2>
                        <button type="button" id="more-empty-customize-btn" class="btn-primary px-5 py-2.5 rounded-full text-sm">Enable Modules</button>
                    </div>
                ` : renderActiveExtraWorkspace(activeMod)}
            </section>
        </div>
    `;

    bindMoreEvents(container, navigate, activeMod);
}

// ============================================================================
// WORKSPACE ROUTER FOR THE 12 MODULES
// ============================================================================

function renderActiveExtraWorkspace(mod) {
    if (mod.id === "wishlist") return renderWishlistModule(mod);
    if (mod.id === "time_tracker") return renderTimeTrackerModule(mod);
    if (mod.id === "automations") return renderAutomationsModule(mod);
    return renderStructuredCardsModule(mod);
}

function renderWishlistModule(mod) {
    const allWishes = getItemsForModule("wishlist").sort((a, b) => {
        const aDone = (a.purchasedCount || 0) >= (a.quantity || 1);
        const bDone = (b.purchasedCount || 0) >= (b.quantity || 1);
        return Number(aDone) - Number(bDone) || (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });

    const totalQty = allWishes.reduce((s, w) => s + (Number(w.quantity) || 1), 0);
    const boughtQty = allWishes.reduce((s, w) => s + Math.min(Number(w.purchasedCount) || 0, Number(w.quantity) || 1), 0);
    const totalEstCost = allWishes.reduce((s, w) => s + ((Number(w.price) || 0) * Math.max(0, (Number(w.quantity) || 1) - (Number(w.purchasedCount) || 0))), 0);
    const pct = totalQty > 0 ? Math.round((boughtQty / totalQty) * 100) : 0;

    return `
        <div class="surface-card rounded-3xl p-5 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                    ${renderModuleIcon(mod, "sm")}
                    <div>
                        <h2 class="font-display font-bold text-lg">${escapeHtml(mod.label)}</h2>
                        <p class="text-xs muted-text">${escapeHtml(mod.desc)}</p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <input id="more-search-input" type="search" value="${escapeHtml(moduleSearchTerm)}" class="app-input px-3.5 py-1.5 rounded-full text-xs" placeholder="Filter wishlist...">
                    <button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Wish</button>
                </div>
            </div>

            <div class="subtle-card p-3.5 space-y-1.5">
                <div class="flex flex-wrap justify-between text-xs font-bold gap-2">
                    <span>Purchased Progress: ${boughtQty} / ${totalQty} items (${pct}%)</span>
                    <span class="text-teal-600 dark:text-teal-400">Est. Remaining: ${formatCurrency(totalEstCost)}</span>
                </div>
                <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-teal-400 to-indigo-500 transition-all" style="width:${pct}%"></div>
                </div>
            </div>

            ${allWishes.length === 0 ? `
                <div class="subtle-card p-8 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("more", { size: "lg" })}</div>
                    <p class="text-xs muted-text">No wishlist items yet. Add tech gear, baby items, home decor, books, or holiday wishes.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${allWishes.map((w) => {
                        const qty = Math.max(1, Number(w.quantity) || 1);
                        const bought = Math.min(qty, Number(w.purchasedCount) || 0);
                        const done = bought >= qty;
                        const person = getProfileById(w.profileId);
                        const prodIcon = w.productIcon || guessProductIcon(w.title, w.category);

                        return `
                            <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${done ? "opacity-60" : ""}">
                                <div class="flex items-start gap-3">
                                    ${renderProductIcon(prodIcon, { category: w.category, size: "md" })}
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-start justify-between gap-2">
                                            <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full app-pill">${escapeHtml(w.category || "General")}</span>
                                            ${w.price ? `<span class="text-xs font-extrabold text-teal-600 dark:text-teal-400">${formatCurrency(w.price)}</span>` : ""}
                                        </div>
                                        <h3 class="font-display font-bold text-base mt-1.5 break-words ${done ? "line-through" : ""}">${escapeHtml(w.title)}</h3>
                                        <div class="text-[11px] muted-text mt-1">
                                            ${person ? renderMiniPerson(person) : "Shared Household"}
                                        </div>
                                        ${w.notes ? `<p class="text-xs secondary-text mt-1">${escapeHtml(w.notes)}</p>` : ""}
                                        ${w.link ? `<a href="${escapeHtml(safeHref(w.link))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline mt-1.5 inline-block">Open Store Link ↗</a>` : ""}
                                    </div>
                                </div>

                                <div class="flex items-center justify-between pt-2.5 border-t app-border">
                                    <div class="flex items-center gap-2">
                                        <button type="button" class="wish-qty-btn btn-secondary w-7 h-7 rounded-full font-bold text-xs" data-ex-id="${escapeHtml(w.id)}" data-delta="-1" ${bought <= 0 ? "disabled" : ""}>−</button>
                                        <span class="text-xs font-extrabold">${bought} / ${qty}</span>
                                        <button type="button" class="wish-qty-btn btn-secondary w-7 h-7 rounded-full font-bold text-xs" data-ex-id="${escapeHtml(w.id)}" data-delta="1" ${done ? "disabled" : ""}>+</button>
                                    </div>
                                    <div class="flex items-center gap-1">
                                        <button type="button" class="extra-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(w.id)}" title="Edit wish">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        ${canDeleteExtra(w) ? `
                                            <button type="button" class="extra-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(w.id)}" title="Delete wish">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        ` : ""}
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

function renderTimeTrackerModule(mod) {
    const logs = getItemsForModule("time_tracker").sort((a, b) => (b.dueDate || "").localeCompare(a.dueDate || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));
    const todayISO = getTodayISO();
    const todayMins = logs.filter((l) => l.dueDate === todayISO).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const totalMins = logs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);

    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div class="flex items-center gap-2.5">
                    ${renderModuleIcon(mod, "sm")}
                    <div>
                        <h2 class="font-display font-bold text-lg">Live Time Tracker</h2>
                        <p class="text-xs muted-text">Track billable work, study blocks, hobbies, chores, or caregiving hours.</p>
                    </div>
                </div>

                <div class="subtle-card p-6 text-center">
                    <p id="tt-clock-display" class="font-mono text-4xl font-extrabold tracking-tight">${fmtHHMMSS(ttElapsedSec)}</p>
                    <p class="text-xs muted-text mt-1">Today Logged: <strong>${(todayMins / 60).toFixed(1)} hrs</strong> • All-Time: <strong>${(totalMins / 60).toFixed(1)} hrs</strong></p>
                </div>

                <div class="space-y-2.5">
                    <input id="tt-label-input" value="${escapeHtml(ttLabelInput)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="What are you working on?">
                    <select id="tt-cat-select" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${TIME_CATEGORIES.map((c) => `
                            <option value="${c}" ${ttCategory === c ? "selected" : ""}>${c}</option>
                        `).join("")}
                    </select>
                </div>

                <div class="flex gap-2">
                    <button type="button" id="tt-start-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${ttRunning ? "⏸ Pause" : (ttElapsedSec > 0 ? "▶ Resume" : "▶ Start Timer")}</button>
                    <button type="button" id="tt-stop-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold" ${ttElapsedSec > 0 ? "" : "disabled"}>✓ Stop &amp; Save</button>
                </div>

                <form id="tt-manual-form" class="pt-3 border-t app-border flex gap-2">
                    <input type="number" name="mins" min="1" max="1440" required class="app-input flex-1 px-3.5 py-2 rounded-full text-xs" placeholder="Or log minutes manually (e.g., 45)">
                    <button type="submit" class="btn-secondary px-4 rounded-full text-xs font-bold">Add Manual</button>
                </form>
            </section>

            <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                <h3 class="font-display font-bold text-base flex items-center gap-2">
                    ${renderKawaiiIcon("notes", { size: "sm", animate: false })}
                    <span>Logged Time Sessions (${logs.length})</span>
                </h3>
                ${logs.length === 0 ? `
                    <div class="subtle-card p-8 text-center text-xs muted-text">No time logs recorded yet. Start the timer or enter minutes manually.</div>
                ` : `
                    <div class="space-y-2 max-h-[420px] overflow-y-auto custom-scroll pr-1">
                        ${logs.map((l) => {
                            const person = getProfileById(l.profileId);
                            return `
                                <div class="subtle-card px-4 py-3 flex items-center justify-between gap-3">
                                    <div class="min-w-0">
                                        <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                        <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                            <span>${escapeHtml(l.category || "General")} • ${escapeHtml(formatDateShort(l.dueDate || getTodayISO()))}</span>
                                            ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1.5 flex-shrink-0">
                                        <span class="font-display font-extrabold text-xs app-pill px-2.5 py-0.5 rounded-full mr-1">${Number(l.durationMins) || 0} min</span>
                                        <button type="button" class="extra-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(l.id)}" title="Edit session">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        ${canDeleteExtra(l) ? `
                                            <button type="button" class="extra-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(l.id)}" title="Delete session">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        ` : ""}
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

function renderAutomationsModule(mod) {
    const canManage = canEditModule("rules");

    return `
        <div class="space-y-6">
            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        ${renderModuleIcon(mod, "sm")}
                        <div>
                            <h2 class="font-display font-bold text-lg">Your Custom IF → THEN Rules (${state.rules.length})</h2>
                            <p class="text-xs muted-text">Create predictable, zero-AI automations that connect tasks, chores, expenses, groceries, and your Life Timeline.</p>
                        </div>
                    </div>
                    ${canManage ? `<button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Create Custom Rule</button>` : ""}
                </div>

                ${state.rules.length === 0 ? `
                    <div class="subtle-card p-6 text-center space-y-1">
                        <p class="font-bold text-sm">No custom rules yet</p>
                        <p class="text-xs muted-text">Example: "IF an expense is logged &gt; $200 THEN add a review reminder to Life Inbox" or "IF a goal reaches 100% THEN log to Life Timeline".</p>
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        ${state.rules.map((r) => {
                            const trig = CUSTOM_RULE_TRIGGERS.find((t) => t.id === r.trigger);
                            const act = CUSTOM_RULE_ACTIONS.find((a) => a.id === r.action);
                            const isOn = r.enabled !== false;
                            return `
                                <article class="subtle-card p-4 space-y-2.5 ${isOn ? "" : "opacity-55"}">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0">
                                            <span class="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${isOn ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "subtle-card"}">${isOn ? "Active" : "Paused"}</span>
                                            <h3 class="font-display font-bold text-base mt-1.5 break-words">${escapeHtml(r.name)}</h3>
                                        </div>
                                        ${canManage ? `
                                            <div class="flex items-center gap-1.5 flex-shrink-0">
                                                <input type="checkbox" class="app-checkbox rule-toggle-cb" data-rule-id="${escapeHtml(r.id)}" ${isOn ? "checked" : ""} title="Enable / Disable Rule">
                                                <button type="button" class="rule-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-rule-id="${escapeHtml(r.id)}" title="Edit rule">
                                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                                </button>
                                                <button type="button" class="rule-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-rule-id="${escapeHtml(r.id)}" title="Delete rule">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            </div>
                                        ` : ""}
                                    </div>
                                    <div class="text-xs space-y-1 secondary-text">
                                        <p><strong>IF:</strong> ${escapeHtml(trig?.label || r.trigger)}${r.conditionType && r.conditionType !== "always" ? ` (${escapeHtml(r.conditionType.replace("_", " "))}: "${escapeHtml(r.conditionValue || "")}")` : ""}</p>
                                        <p><strong>THEN:</strong> ${escapeHtml(act?.label || r.action)}${r.actionValue ? ` → "${escapeHtml(r.actionValue)}"` : ""}</p>
                                    </div>
                                </article>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>

            <section class="surface-card rounded-3xl p-5 space-y-4">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("family", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Built-In Smart Rules (Always Active • 100% Non-AI)</h2>
                        <p class="text-xs muted-text">These deterministic programming rules run automatically across NestKnot.</p>
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${BUILTIN_RULES_INFO.map((br) => `
                        <div class="subtle-card p-3.5 space-y-1">
                            <p class="font-bold text-sm flex items-center gap-1.5">
                                ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                                <span>${escapeHtml(br.name)}</span>
                            </p>
                            <p class="text-xs muted-text">${escapeHtml(br.trigger)}</p>
                            <p class="text-xs secondary-text font-medium">${escapeHtml(br.action)}</p>
                        </div>
                    `).join("")}
                </div>
            </section>
        </div>
    `;
}

function renderStructuredCardsModule(mod) {
    const items = getItemsForModule(mod.id).sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    let kpiHtml = "";
    if (mod.id === "volunteer") {
        const hrs = items.reduce((s, i) => s + (Number(i.hours) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Total Hours: ${hrs.toFixed(1)} hrs</span>`;
    } else if (mod.id === "gift") {
        const budget = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Total Gift Budget: ${formatCurrency(budget)}</span>`;
    } else if (mod.id === "bucket_list") {
        const done = items.filter((i) => i.completed).length;
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Achieved: ${done} / ${items.length}</span>`;
    } else if (mod.id === "vehicle") {
        const cost = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
        kpiHtml = `<span class="text-xs font-extrabold px-3 py-1 rounded-full app-pill">Logged Service Costs: ${formatCurrency(cost)}</span>`;
    }

    return `
        <div class="surface-card rounded-3xl p-5 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                    ${renderModuleIcon(mod, "sm")}
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="font-display font-bold text-lg">${escapeHtml(mod.label)}</h2>
                            ${kpiHtml}
                        </div>
                        <p class="text-xs muted-text mt-0.5">${escapeHtml(mod.desc)}</p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <input id="more-search-input" type="search" value="${escapeHtml(moduleSearchTerm)}" class="app-input px-3.5 py-1.5 rounded-full text-xs" placeholder="Search ${escapeHtml(mod.label.toLowerCase())}...">
                    <button type="button" id="more-inner-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add New</button>
                </div>
            </div>

            ${items.length === 0 ? `
                <div class="subtle-card p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderModuleIcon(mod, "lg")}</div>
                    <p class="font-bold text-sm">No entries in ${escapeHtml(mod.label)} yet</p>
                    <p class="text-xs muted-text">${escapeHtml(mod.desc)}</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${items.map((item) => renderExtraCard(mod.id, item)).join("")}
                </div>
            `}
        </div>
    `;
}

function renderExtraCard(modId, item) {
    const person = getProfileById(item.profileId);
    const daysLeft = getDaysFromToday(item.dueDate);
    const hasCheck = ["bucket_list", "gift", "event", "pet_care", "vehicle", "travel"].includes(modId);

    return `
        <article class="subtle-card p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-60" : ""}">
            <div class="space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2 min-w-0 flex-1">
                        ${hasCheck ? `<input type="checkbox" class="app-checkbox mt-0.5 extra-toggle-cb flex-shrink-0" data-ex-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>` : ""}
                        <div class="min-w-0">
                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                            ${item.category ? `<span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full app-pill inline-block mt-0.5">${escapeHtml(item.category)}</span>` : ""}
                        </div>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" class="extra-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(item.id)}" title="Edit entry">
                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                        </button>
                        ${canDeleteExtra(item) ? `
                            <button type="button" class="extra-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(item.id)}" title="Delete entry">
                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                            </button>
                        ` : ""}
                    </div>
                </div>

                <div class="text-xs muted-text space-y-1 pt-1">
                    ${item.location ? `<p>Location: <span class="secondary-text font-medium">${escapeHtml(item.location)}</span></p>` : ""}
                    ${item.recipient ? `<p>For: <strong class="secondary-text">${escapeHtml(item.recipient)}</strong></p>` : ""}
                    ${item.vehicleName ? `<p>Vehicle: <strong class="secondary-text">${escapeHtml(item.vehicleName)}</strong>${item.mileage ? ` • ${escapeHtml(item.mileage)} mi` : ""}</p>` : ""}
                    ${item.phone ? `<p>Phone: <a href="tel:${escapeHtml(item.phone)}" class="hover:underline font-semibold">${escapeHtml(item.phone)}</a></p>` : ""}
                    ${item.email ? `<p>Email: <a href="mailto:${escapeHtml(item.email)}" class="hover:underline font-semibold">${escapeHtml(item.email)}</a></p>` : ""}
                    ${item.dueDate ? `
                        <p class="${!item.completed && daysLeft !== null && daysLeft <= 7 ? "text-amber-600 dark:text-amber-400 font-bold" : ""}">
                            Date: ${escapeHtml(formatDateShort(item.dueDate))}${item.endDate ? ` → ${escapeHtml(formatDateShort(item.endDate))}` : ""}
                        </p>
                    ` : ""}
                    ${item.price ? `<p class="font-semibold text-teal-600 dark:text-teal-400">Budget / Cost: ${formatCurrency(item.price)}</p>` : ""}
                    ${item.hours ? `<p class="font-semibold text-indigo-500">${escapeHtml(item.hours)} volunteer hr(s)</p>` : ""}
                    ${person ? `<div class="pt-0.5">${renderMiniPerson(person)}</div>` : ""}
                </div>

                ${modId === "project" ? `
                    <div class="pt-2">
                        <div class="flex justify-between text-[11px] font-bold mb-1">
                            <span>Progress</span>
                            <span>${Number(item.progress) || 0}%</span>
                        </div>
                        <input type="range" min="0" max="100" step="5" value="${Number(item.progress) || 0}" class="extra-proj-slider w-full accent-indigo-500" data-ex-id="${escapeHtml(item.id)}">
                    </div>
                ` : ""}

                ${item.notes ? `<p class="text-xs secondary-text pt-1 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                ${item.link ? `<a href="${escapeHtml(safeHref(item.link))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline inline-block pt-1">Open Link ↗</a>` : ""}
            </div>
        </article>
    `;
}

// ============================================================================
// MODALS: CUSTOMIZE MODULES, ADD/EDIT EXTRA ENTRY, CREATE/EDIT AUTOMATION RULE
// ============================================================================

function openCustomizeExtrasModal(container, navigate) {
    const hiddenSet = new Set(state.userPrefs.hiddenExtraModules || []);

    openModal("Choose Optional Life Modules", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Enable only the modules you want to use. Hidden modules keep their saved data safe.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto custom-scroll pr-1">
                ${EXTRA_MODULES.map((m) => `
                    <label class="subtle-card px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs font-semibold">
                        <span class="flex items-center gap-2 truncate">
                            ${renderModuleIcon(m, "xs")}
                            <span class="truncate">${escapeHtml(m.label)}</span>
                        </span>
                        <input type="checkbox" class="app-checkbox extra-vis-cb" data-ex-mod="${m.id}" ${!hiddenSet.has(m.id) ? "checked" : ""}>
                    </label>
                `).join("")}
            </div>
            <button type="button" id="save-extra-mods-btn" class="btn-primary w-full py-2.5 rounded-full text-sm">Save Module Preferences</button>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#save-extra-mods-btn")?.addEventListener("click", async () => {
                const nextHidden = [];
                bodyEl.querySelectorAll(".extra-vis-cb").forEach((cb) => {
                    if (!cb.checked) nextHidden.push(cb.dataset.exMod);
                });
                await saveUserPrefs({ hiddenExtraModules: nextHidden });
                closeModal();
                showToast("Updated optional modules!", "success");
                renderMoreModules(container, navigate);
            });
        }
    });
}

function openRuleModal(existing = null) {
    const isEdit = Boolean(existing);
    const r = existing || {
        name: "",
        trigger: CUSTOM_RULE_TRIGGERS[0]?.id || "task_completed",
        conditionType: "always",
        conditionValue: "",
        action: CUSTOM_RULE_ACTIONS[0]?.id || "notify",
        actionValue: ""
    };

    openModal(isEdit ? "Edit Automation Rule" : "Create Rule-Based Automation (No AI)", `
        <form id="custom-rule-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Rule Name *</label>
                <input name="name" required value="${escapeHtml(r.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Log big expenses to Inbox / Celebrate completed chores">
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">WHEN (Trigger Event)</label>
                <select name="trigger" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${CUSTOM_RULE_TRIGGERS.map((t) => `<option value="${t.id}" ${r.trigger === t.id ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
                </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">IF Condition</label>
                    <select name="conditionType" id="rule-cond-type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="always" ${(r.conditionType || "always") === "always" ? "selected" : ""}>Always run</option>
                        <option value="category_equals" ${r.conditionType === "category_equals" ? "selected" : ""}>Category equals...</option>
                        <option value="amount_gt" ${r.conditionType === "amount_gt" ? "selected" : ""}>Amount is greater than ($)...</option>
                        <option value="title_contains" ${r.conditionType === "title_contains" ? "selected" : ""}>Title contains text...</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Condition Value</label>
                    <input name="conditionValue" value="${escapeHtml(r.conditionValue || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., 200 or Cleaning">
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">THEN (Action)</label>
                <select name="action" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${CUSTOM_RULE_ACTIONS.map((a) => `<option value="${a.id}" ${r.action === a.id ? "selected" : ""}>${escapeHtml(a.label)}</option>`).join("")}
                </select>
            </div>

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Custom Message / Item Text (Optional — use {title} or {amount})</label>
                <input name="actionValue" value="${escapeHtml(r.actionValue || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="e.g., Review high expense: {title} ({amount})">
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="rule-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Automation Rule"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#rule-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#custom-rule-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    name: fd.get("name").trim(),
                    trigger: fd.get("trigger"),
                    conditionType: fd.get("conditionType") || "always",
                    conditionValue: (fd.get("conditionValue") || "").trim(),
                    action: fd.get("action"),
                    actionValue: (fd.get("actionValue") || "").trim(),
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "rules", r.id), payload);
                    showToast("Automation rule updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "rules"), {
                        ...payload,
                        enabled: true,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Custom automation rule activated!", "success");
                }
                closeModal();
            });
        }
    });
}

function openExtraEntryModal(mod, existing = null) {
    const isEdit = Boolean(existing);
    const today = getTodayISO();
    const ex = existing || {
        title: "",
        category: "",
        location: "",
        recipient: "",
        vehicleName: "",
        mileage: "",
        phone: "",
        email: "",
        dueDate: today,
        endDate: "",
        price: "",
        hours: "",
        durationMins: 30,
        quantity: 1,
        purchasedCount: 0,
        progress: 0,
        productIcon: "pantry",
        link: "",
        notes: "",
        profileId: state.activeProfileId || "all"
    };

    let fieldsHtml = "";

    if (mod.id === "wishlist") {
        const initIcon = ex.productIcon || guessProductIcon(ex.title, ex.category);
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Item Name (e.g., Noise-Canceling Headphones, Stroller)">
            <div class="grid grid-cols-3 gap-2">
                <input name="category" value="${escapeHtml(ex.category || "General")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Price ($)">
                <input type="number" min="1" name="quantity" value="${escapeHtml(String(ex.quantity || 1))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Qty">
            </div>
            <input type="url" name="link" value="${escapeHtml(ex.link || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Store Link (https://...)">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Kawaii Product Icon</label>
                ${renderProductIconPicker(initIcon, { inputName: "productIcon" })}
            </div>
            <input name="notes" value="${escapeHtml(ex.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Size, color, or preference notes">
        `;
    } else if (mod.id === "time_tracker") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Session Title">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${TIME_CATEGORIES.map((c) => `<option value="${c}" ${(ex.category || "Work") === c ? "selected" : ""}>${c}</option>`).join("")}
                </select>
                <input type="number" name="durationMins" min="1" max="1440" required value="${escapeHtml(String(ex.durationMins || 30))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Minutes">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs">
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            </div>
        `;
    } else if (mod.id === "travel") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Trip Name (e.g., Summer Japan Trip, Weekend Beach Getaway)">
            <input name="location" required value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Destination City / Country">
            <div class="grid grid-cols-2 gap-2.5">
                <div><label class="block text-[11px] muted-text mb-1">Start Date</label><input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs"></div>
                <div><label class="block text-[11px] muted-text mb-1">Return Date</label><input type="date" name="endDate" value="${escapeHtml(ex.endDate || "")}" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs"></div>
            </div>
            <input type="number" step="1" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Estimated Budget ($)">
            <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Flights, hotel confirmations, packing reminders...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "event") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Event / Activity (e.g., Zoo Day, Birthday Party, Game Night)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="${escapeHtml(ex.category || "Family Activity")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Type (Party, Outing)">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Location / Venue">
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Guest list, tickets, or items to bring...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "gift") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Gift Idea (e.g., Espresso Machine, LEGO Set)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="recipient" required value="${escapeHtml(ex.recipient || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Recipient Name">
                <input name="category" value="${escapeHtml(ex.category || "Birthday")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Occasion (Birthday, Anniversary)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Budget / Price ($)">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="Occasion Date">
            </div>
            <input type="url" name="link" value="${escapeHtml(ex.link || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Store Link (optional)">
            <input name="notes" value="${escapeHtml(ex.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Gift wrap or delivery notes (optional)">
        `;
    } else if (mod.id === "pet_care") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Care Task (e.g., Annual Rabies Vaccine, Flea Meds, Grooming)">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${["Vet & Vaccine", "Medication", "Grooming", "Feeding & Supplies"].map((c) => `
                        <option value="${c}" ${(ex.category || "Vet & Vaccine") === c ? "selected" : ""}>${c}</option>
                    `).join("")}
                </select>
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Vet Clinic / Groomer">
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Dosage, weight, or notes...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "vehicle") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Service (e.g., Oil Change, Brake Inspection, Tire Rotation, Smog)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="vehicleName" required value="${escapeHtml(ex.vehicleName || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Vehicle (e.g., 2024 Honda CR-V)">
                <input name="mileage" value="${escapeHtml(ex.mileage || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Mileage (e.g., 32,500)">
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs" title="Service / Next Due Date">
                <input type="number" step="0.01" min="0" name="price" value="${escapeHtml(String(ex.price || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Cost ($)">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Mechanic / Dealership">
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Parts replaced, warranty info...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "contact") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Contact Name (e.g., Dr. Sarah Chen, Mike's Plumbing)">
            <input name="category" value="${escapeHtml(ex.category || "Medical")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Role / Group (Doctor, School, Family, Emergency, Contractor)">
            <div class="grid grid-cols-2 gap-2.5">
                <input type="tel" name="phone" value="${escapeHtml(ex.phone || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Phone Number">
                <input type="email" name="email" value="${escapeHtml(ex.email || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Email Address">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Address / Office">
            <input name="notes" value="${escapeHtml(ex.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Notes / Hours">
        `;
    } else if (mod.id === "bucket_list") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Dream Experience (e.g., See the Northern Lights, Learn to Surf)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="${escapeHtml(ex.category || "Travel")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category (Travel, Adventure, Skill)">
                <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Where? (optional)">
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Why it matters or steps to make it happen...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "project") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Project Title (e.g., Build Family Photo Album, Launch Website)">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="category" value="${escapeHtml(ex.category || "Personal")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category (Creative, Tech, DIY)">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" title="Target Date">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            ${isEdit ? `
                <div>
                    <label class="block text-[11px] muted-text mb-1">Progress (%)</label>
                    <input type="number" name="progress" min="0" max="100" value="${Number(ex.progress) || 0}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
            ` : ""}
            <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Key milestones, tools, or next actions...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    } else if (mod.id === "volunteer") {
        fieldsHtml = `
            <input name="title" required value="${escapeHtml(ex.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Organization / Activity (e.g., Local Food Bank, School PTA)">
            <div class="grid grid-cols-2 gap-2.5">
                <input type="date" name="dueDate" value="${escapeHtml(ex.dueDate || today)}" class="app-input px-3 py-2 rounded-2xl text-xs">
                <input type="number" step="0.5" min="0.5" name="hours" required value="${escapeHtml(String(ex.hours || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Hours Logged (e.g., 3.5)">
            </div>
            <input name="location" value="${escapeHtml(ex.location || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Location">
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">${renderProfileSelectOptions(ex.profileId || "all", true)}</select>
            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Impact notes or supervisor contact...">${escapeHtml(ex.notes || "")}</textarea>
        `;
    }

    openModal(isEdit ? `Edit ${mod.label} Entry` : `Add to ${mod.label}`, `
        <form id="extra-entry-form" class="space-y-3">
            ${fieldsHtml}
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="extra-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Entry"}</button>
            </div>
        </form>
    `, {
        maxWidth: mod.id === "wishlist" ? "max-w-xl" : "max-w-lg",
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#extra-entry-form");
            if (form?.querySelector(".product-icon-picker-wrap")) {
                bindProductIconPicker(form, {
                    nameInputSelector: 'input[name="title"]',
                    categorySelectSelector: 'input[name="category"]'
                });
            }
            bodyEl.querySelector("#extra-modal-cancel")?.addEventListener("click", closeModal);
            form?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const title = (fd.get("title") || "").trim();
                const category = (fd.get("category") || "").trim();
                const qty = Math.max(1, parseInt(fd.get("quantity"), 10) || Number(ex.quantity) || 1);
                const prog = fd.has("progress")
                    ? Math.min(100, Math.max(0, Number(fd.get("progress")) || 0))
                    : (Number(ex.progress) || 0);

                const payload = {
                    moduleType: mod.id,
                    title,
                    category,
                    location: (fd.get("location") || "").trim(),
                    recipient: (fd.get("recipient") || "").trim(),
                    vehicleName: (fd.get("vehicleName") || "").trim(),
                    mileage: (fd.get("mileage") || "").trim(),
                    phone: (fd.get("phone") || "").trim(),
                    email: (fd.get("email") || "").trim(),
                    dueDate: fd.get("dueDate") || "",
                    endDate: fd.get("endDate") || "",
                    price: parseFloat(fd.get("price")) || 0,
                    hours: parseFloat(fd.get("hours")) || 0,
                    durationMins: fd.has("durationMins") ? Math.max(1, parseInt(fd.get("durationMins"), 10) || 1) : (Number(ex.durationMins) || 0),
                    quantity: qty,
                    purchasedCount: Math.min(qty, Number(ex.purchasedCount) || 0),
                    progress: prog,
                    productIcon: mod.id === "wishlist"
                        ? String(fd.get("productIcon") || guessProductIcon(title, category))
                        : (ex.productIcon || ""),
                    link: (fd.get("link") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    profileId: fd.get("profileId") || ex.profileId || state.activeProfileId || "all",
                    updatedAt: serverTimestamp()
                };

                if (mod.id === "project") {
                    payload.completed = prog >= 100;
                } else if (mod.id === "wishlist") {
                    payload.completed = payload.purchasedCount >= qty;
                }

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "extras", ex.id), payload);
                    showToast(`Updated "${title}"!`, "success");
                } else {
                    await addDoc(householdCol(state.householdId, "extras"), {
                        ...payload,
                        completed: false,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Added to ${mod.label}!`, "success");
                }
                closeModal();
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindMoreEvents(container, navigate, activeMod) {
    container.querySelector("#more-customize-btn")?.addEventListener("click", () => openCustomizeExtrasModal(container, navigate));
    container.querySelector("#more-empty-customize-btn")?.addEventListener("click", () => openCustomizeExtrasModal(container, navigate));

    const openPrimaryAction = () => {
        if (activeMod.id === "automations") openRuleModal(null);
        else openExtraEntryModal(activeMod, null);
    };
    container.querySelector("#more-primary-add-btn")?.addEventListener("click", openPrimaryAction);
    container.querySelector("#more-inner-add-btn")?.addEventListener("click", openPrimaryAction);

    container.querySelectorAll("[data-extra-mod]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeExtraId = btn.dataset.extraMod;
            moduleSearchTerm = "";
            renderMoreModules(container, navigate);
        });
    });

    container.querySelector("#more-search-input")?.addEventListener("input", (e) => {
        moduleSearchTerm = e.target.value;
        renderMoreModules(container, navigate);
    });

    container.querySelectorAll(".wish-qty-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (!item) return;
            const qty = Math.max(1, Number(item.quantity) || 1);
            const cur = Number(item.purchasedCount) || 0;
            const next = Math.max(0, Math.min(qty, cur + Number(btn.dataset.delta)));
            await updateDoc(householdDocRef(state.householdId, "extras", item.id), {
                purchasedCount: next,
                completed: next >= qty
            });
        });
    });

    container.querySelectorAll(".extra-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            await updateDoc(householdDocRef(state.householdId, "extras", cb.dataset.exId), { completed: cb.checked });
            if (cb.checked) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    container.querySelectorAll(".extra-proj-slider").forEach((sl) => {
        sl.addEventListener("change", async () => {
            const val = Number(sl.value) || 0;
            await updateDoc(householdDocRef(state.householdId, "extras", sl.dataset.exId), {
                progress: val,
                completed: val >= 100
            });
        });
    });

    container.querySelectorAll(".extra-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            if (!item) return;
            const modMeta = EXTRA_MODULES.find((m) => m.id === item.moduleType) || activeMod;
            openExtraEntryModal(modMeta, item);
        });
    });

    container.querySelectorAll(".extra-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.extras.find((x) => x.id === btn.dataset.exId);
            const ok = await confirmDeleteModal({
                title: "Delete entry?",
                itemName: item?.title || "Entry"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "extras", btn.dataset.exId));
            showToast("Removed entry.", "info");
        });
    });

    container.querySelectorAll(".rule-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            await updateDoc(householdDocRef(state.householdId, "rules", cb.dataset.ruleId), { enabled: cb.checked });
            showToast(cb.checked ? "Rule enabled." : "Rule paused.", "info");
        });
    });
    container.querySelectorAll(".rule-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const rule = state.rules.find((r) => r.id === btn.dataset.ruleId);
            if (rule) openRuleModal(rule);
        });
    });
    container.querySelectorAll(".rule-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const rule = state.rules.find((r) => r.id === btn.dataset.ruleId);
            const ok = await confirmDeleteModal({
                title: "Delete automation rule?",
                itemName: rule?.name || "Rule"
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "rules", btn.dataset.ruleId));
            showToast("Rule deleted.", "info");
        });
    });

    const labelInp = container.querySelector("#tt-label-input");
    const catSel = container.querySelector("#tt-cat-select");
    labelInp?.addEventListener("input", (e) => { ttLabelInput = e.target.value; });
    catSel?.addEventListener("change", (e) => { ttCategory = e.target.value; });

    const saveTimeSession = async (mins) => {
        if (!mins || mins <= 0 || !state.householdId) return;
        const title = (ttLabelInput || "").trim() || `${ttCategory} Session`;
        await addDoc(householdCol(state.householdId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: ttCategory,
            durationMins: mins,
            dueDate: getTodayISO(),
            profileId: state.activeProfileId || "all",
            isPrivate: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        showToast(`Logged ${mins} min for "${title}"!`, "success");
    };

    container.querySelector("#tt-start-btn")?.addEventListener("click", () => {
        const startBtn = container.querySelector("#tt-start-btn");
        const stopBtn = container.querySelector("#tt-stop-btn");
        if (ttRunning) {
            clearInterval(ttInterval);
            ttInterval = null;
            ttRunning = false;
            if (startBtn) startBtn.textContent = "▶ Resume";
        } else {
            ttRunning = true;
            if (startBtn) startBtn.textContent = "⏸ Pause";
            if (stopBtn) stopBtn.disabled = false;
            ttInterval = setInterval(() => {
                ttElapsedSec++;
                const clk = container.querySelector("#tt-clock-display");
                if (clk) clk.textContent = fmtHHMMSS(ttElapsedSec);
            }, 1000);
        }
    });

    container.querySelector("#tt-stop-btn")?.addEventListener("click", async () => {
        clearInterval(ttInterval);
        ttInterval = null;
        ttRunning = false;
        const mins = Math.max(1, Math.round(ttElapsedSec / 60));
        ttElapsedSec = 0;
        await saveTimeSession(mins);
        ttLabelInput = "";
        renderMoreModules(container, navigate);
    });

    container.querySelector("#tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const mins = parseInt(new FormData(e.target).get("mins"), 10);
        if (!mins || mins <= 0) return;
        await saveTimeSession(mins);
        e.target.reset();
    });
}
