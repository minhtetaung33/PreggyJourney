// ============================================================================
// NestKnot — Reactive Global State Store, Live Sync, Spatial Prefs & Permissions
// Private-by-Default Work Vault + Team-Scoped workBoards & workItems Sync
// Live NestVaca Trips Bridge Integration
// ============================================================================

import {
    userDocRef,
    householdRootRef,
    householdCol,
    householdDocRef,
    privateCol,
    privateDocRef,
    setDoc,
    onSnapshot,
    query,
    where,
    serverTimestamp
} from "./firebase.js";
import { DASHBOARD_PRESETS } from "./data-catalog.js";
import {
    startNestVacaBridge,
    stopNestVacaBridge,
    pushIframeSnapshotToBridge
} from "./nestvaca-bridge.js";

// --- Default User Preferences (Including visionOS Spatial Settings) ---
const DEFAULT_PREFS = {
    mode: "light",               // 'light' (Daylight Glass) | 'dark' (Luminous Smoked Glass)
    theme: "lavender",           // 'lavender' | 'mint' | 'peach' | 'sky' | 'berry'
    environment: "living-room",  // 'living-room' | 'evening-loft' | 'yosemite-dawn' | 'coastal-mist' | 'aurora-night' | 'custom'
    glassIntensity: "balanced",  // 'clear' | 'balanced' | 'frosted'
    customBgUrl: "",             // Optional real-world room photo URL
    savedCustomBgs: [],          // Auto-saved custom backdrop photo URLs
    customFinanceCategories: [], // Saved custom Expense / Income categories
    sidebarCollapsed: false,
    sidebarNavOrder: [],         // Custom dragged order of left sidebar nav views
    layoutLocked: false,         // Locks drag-and-drop rearranging for both Dashboard & Left Bar
    hiddenNavModules: [],
    hiddenExtraModules: [],
    dashboardPreset: "personal",
    dashboardWidgets: JSON.parse(JSON.stringify(DASHBOARD_PRESETS.personal.widgets)),
    dashboardPresetLayouts: {},  // Per-preset saved layouts: { personal: [...], family: [...], ... }
    dashboardGridSettings: {
        density: "balanced",     // 'cozy' | 'balanced' | 'compact'
        showTopMetrics: true     // Toggle the top 4 animated 3D metric orbs
    },
    weatherCity: "",
    weatherLat: null,
    weatherLon: null
};

// --- Global Reactive State Object ---
export const state = {
    user: null,
    userId: null,
    isAnonymous: false,
    userPrefs: {
        ...DEFAULT_PREFS,
        dashboardPresetLayouts: {},
        dashboardGridSettings: { ...DEFAULT_PREFS.dashboardGridSettings }
    },

    householdId: null,
    household: null,
    currentRole: "owner",

    activeView: "home",
    activeProfileId: "all", // 'all' or profile.id
    pendingDeepLink: null,  // { view, subtab, itemId, date, kind, ts } for exact alert/search jumps

    // Household + Merged Private & Team-Scoped Live Data
    profiles: [],
    tasks: [],
    reminders: [],
    healthLogs: {},          // keyed by `${profileId}_${weekId}`
    mealPlans: {},           // keyed by `weekId`
    recipes: [],
    pantry: [],
    groceries: [],
    workBoards: [],          // team-scoped boards visible only to owner & invited memberUids
    schoolWork: [],          // household school + strictly private work + team-shared workItems
    finance: [],             // household finance + strictly private user finance
    homeItems: [],           // chores, maintenance, appliances, inventory, utilities, projects
    notes: [],               // household notes + strictly private notes/journal/vault
    goals: [],
    habits: [],
    timeline: [],
    inbox: [],
    rules: [],
    extras: [],              // household extras + strictly private user time_tracker logs

    // Live-Synced NestVaca Vacation Planner Data
    trips: [],
    activeTripId: "",
    nestvacaLocked: false,
    nestvacaUpdatedAt: 0,

    // Computed / Transient UI Data
    notifications: [],
    dismissedNotificationIds: new Set(),
    weather: null,
    listenersReady: false
};

// Internal split buckets so household + private + team-scoped listeners merge cleanly
const buckets = {
    householdNotes: [],
    privateNotes: [],
    householdFinance: [],
    privateFinance: [],
    householdHealth: {},
    privateHealth: {},
    householdSchoolWork: [],
    privateSchoolWork: [],
    teamWorkItems: [],
    householdExtras: [],
    privateExtras: []
};

// Event Bus Listeners
const stateListeners = new Set();
let activeUnsubscribers = [];
let autoSelectedProfileId = null;

// ============================================================================
// EVENT BUS
// ============================================================================

export function subscribeState(callback) {
    stateListeners.add(callback);
    return () => stateListeners.delete(callback);
}

export function emitStateChange(changedKey = "all") {
    stateListeners.forEach((cb) => {
        try {
            cb(changedKey, state);
        } catch (err) {
            console.error(`State subscriber error on "${changedKey}":`, err);
        }
    });
}

export function syncNestVacaFromIframe(rawPayload) {
    return pushIframeSnapshotToBridge(rawPayload);
}

// ============================================================================
// DEEP-LINKING (NOTIFICATIONS & SEARCH -> EXACT SUBTAB / ITEM HIGHLIGHT)
// ============================================================================

export function setPendingDeepLink(link) {
    if (!link || !link.view) {
        state.pendingDeepLink = null;
        return;
    }
    state.pendingDeepLink = {
        view: String(link.view),
        subtab: link.subtab ? String(link.subtab) : "",
        itemId: link.itemId ? String(link.itemId) : "",
        date: link.date ? String(link.date) : "",
        kind: link.kind ? String(link.kind) : "",
        ts: Date.now()
    };
}

export function consumePendingDeepLink(viewId) {
    const cur = state.pendingDeepLink;
    if (!cur || cur.view !== viewId) return null;
    if (Date.now() - (cur.ts || 0) > 10000) {
        state.pendingDeepLink = null;
        return null;
    }
    state.pendingDeepLink = null;
    return cur;
}

export function highlightTargetElement(el, durationMs = 2400) {
    if (!el || typeof el.scrollIntoView !== "function") return;
    try {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (_) {
        el.scrollIntoView();
    }
    el.classList.remove("timeline-card-highlight");
    void el.offsetWidth;
    el.classList.add("timeline-card-highlight");
    setTimeout(() => {
        el.classList.remove("timeline-card-highlight");
    }, durationMs);
}

// ============================================================================
// NAVIGATION, PROFILE & SPATIAL APPEARANCE MUTATORS
// ============================================================================

export function setActiveView(viewId) {
    if (!viewId) return;
    state.activeView = viewId;
    emitStateChange("activeView");
}

export function getLinkedProfileForUser(uid = state.userId) {
    if (!uid) return null;
    return state.profiles.find((p) => p.linkedUid === uid) || null;
}

export function canSwitchWorkspace() {
    if (isChildRole() && getLinkedProfileForUser()) {
        return false;
    }
    return true;
}

export function setActiveProfile(profileId) {
    const linked = getLinkedProfileForUser();
    if (isChildRole() && linked) {
        if (state.activeProfileId !== linked.id) {
            state.activeProfileId = linked.id;
            emitStateChange("activeProfileId");
        }
        return;
    }
    state.activeProfileId = profileId || "all";
    emitStateChange("activeProfileId");
}

function syncAutoProfileFocus() {
    if (!state.userId || !state.household || state.profiles.length === 0) return;

    const linked = getLinkedProfileForUser(state.userId);
    if (!linked) return;

    if (isChildRole()) {
        autoSelectedProfileId = linked.id;
        if (state.activeProfileId !== linked.id) {
            state.activeProfileId = linked.id;
            emitStateChange("activeProfileId");
        }
        return;
    }

    if (
        state.currentRole !== "owner"
        && autoSelectedProfileId !== linked.id
        && state.activeProfileId === "all"
    ) {
        autoSelectedProfileId = linked.id;
        state.activeProfileId = linked.id;
        emitStateChange("activeProfileId");
    }
}

/**
 * Applies visionOS mode, accent theme, live environment, glass clarity, lock state, and
 * optional custom room background to the document root immediately.
 */
export function applyAppearancePrefs(prefs = state.userPrefs) {
    const html = document.documentElement;
    const mode = prefs.mode === "dark" ? "dark" : "light";
    const theme = prefs.theme || "lavender";
    const environment = prefs.environment || "living-room";
    const glassIntensity = prefs.glassIntensity || "balanced";
    const customBgUrl = (prefs.customBgUrl || "").trim();
    const sidebarNavOrder = Array.isArray(prefs.sidebarNavOrder) ? prefs.sidebarNavOrder : [];
    const layoutLocked = Boolean(prefs.layoutLocked);

    html.setAttribute("data-mode", mode);
    html.setAttribute("data-theme", theme);
    html.setAttribute("data-env", environment);
    html.setAttribute("data-glass", glassIntensity);
    html.classList.toggle("layout-locked", layoutLocked);

    if (environment === "custom" && customBgUrl) {
        const safeUrl = customBgUrl.replace(/["\\]/g, "\\$&");
        html.style.setProperty("--custom-env-url", `url("${safeUrl}")`);
    } else {
        html.style.setProperty("--custom-env-url", "none");
    }

    try {
        localStorage.setItem("lumalife_appearance", JSON.stringify({
            mode,
            theme,
            environment,
            glassIntensity,
            customBgUrl,
            sidebarCollapsed: !!prefs.sidebarCollapsed,
            sidebarNavOrder,
            layoutLocked
        }));
    } catch (_) {
        // Ignore storage quota or private browsing restrictions
    }
}

/**
 * Restores saved spatial environment, glass clarity, lock state, and mode immediately on page boot.
 */
export function hydrateLocalAppearance() {
    try {
        const raw = localStorage.getItem("lumalife_appearance");
        if (raw) {
            const parsed = JSON.parse(raw);
            state.userPrefs = { ...state.userPrefs, ...parsed };
        }
    } catch (_) {
        // Ignore malformed local storage
    }
    applyAppearancePrefs(state.userPrefs);
}

/**
 * Saves partial user preference updates to Firestore (users/{uid}) and local state.
 */
export async function saveUserPrefs(partialPrefs) {
    state.userPrefs = {
        ...state.userPrefs,
        ...partialPrefs,
        dashboardPresetLayouts: {
            ...(state.userPrefs.dashboardPresetLayouts || {}),
            ...(partialPrefs.dashboardPresetLayouts || {})
        },
        dashboardGridSettings: {
            ...DEFAULT_PREFS.dashboardGridSettings,
            ...(state.userPrefs.dashboardGridSettings || {}),
            ...(partialPrefs.dashboardGridSettings || {})
        }
    };
    applyAppearancePrefs(state.userPrefs);
    emitStateChange("userPrefs");

    if (state.userId) {
        try {
            await setDoc(userDocRef(state.userId), {
                prefs: state.userPrefs,
                updatedAt: serverTimestamp()
            }, { merge: true });
        } catch (err) {
            console.error("Failed to save user preferences:", err);
        }
    }
}

// ============================================================================
// PROFILE, FILTERING & STORAGE-AWARE WORK DOC HELPERS
// ============================================================================

export function getProfileById(profileId) {
    if (!profileId || profileId === "all") return null;
    return state.profiles.find((p) => p.id === profileId) || null;
}

export function getActiveProfile() {
    return getProfileById(state.activeProfileId);
}

export function getPrimaryProfile() {
    const active = getActiveProfile();
    if (active) return active;
    if (state.userId) {
        const linked = state.profiles.find((p) => p.linkedUid === state.userId || p.relationship === "me");
        if (linked) return linked;
    }
    return state.profiles[0] || null;
}

/**
 * Resolves the signed-in user's own profile ID for private personal work records
 * so they never default to "all" when a personal profile exists.
 */
export function getPersonalWorkProfileId() {
    const linked = getLinkedProfileForUser(state.userId);
    if (linked) return linked.id;
    const meProf = state.profiles.find((p) => p.relationship === "me" && (!p.linkedUid || p.linkedUid === state.userId));
    if (meProf) return meProf.id;
    if (state.activeProfileId && state.activeProfileId !== "all") return state.activeProfileId;
    return state.userId ? `uid_${state.userId}` : "all";
}

/**
 * Resolves the exact Firestore document reference for any item in `state.schoolWork`
 * across strictly private work, team-scoped workItems, and household schoolWork.
 */
export function resolveSchoolWorkDocRef(item) {
    if (!item?.id) return null;
    if (item._storage === "private") {
        return state.userId ? privateDocRef(state.userId, "schoolWork", item.id) : null;
    }
    if (item._storage === "workItems") {
        return state.householdId ? householdDocRef(state.householdId, "workItems", item.id) : null;
    }
    return state.householdId ? householdDocRef(state.householdId, "schoolWork", item.id) : null;
}

/**
 * Resolves the exact Firestore document reference for any item in `state.extras`
 * across strictly private time logs and shared household extras.
 */
export function resolveExtraDocRef(item) {
    if (!item?.id) return null;
    if (item._storage === "private") {
        return state.userId ? privateDocRef(state.userId, "extras", item.id) : null;
    }
    return state.householdId ? householdDocRef(state.householdId, "extras", item.id) : null;
}

export function filterByActiveProfile(items = [], { field = "profileId", includeShared = true } = {}) {
    if (state.activeProfileId === "all") return items;
    const activeProf = getProfileById(state.activeProfileId);
    const activeLinkedUid = activeProf?.linkedUid || "";

    return items.filter((item) => {
        // Team-scoped work items (private boards or invited team boards):
        // Show when the focused profile belongs to an invited member of that board/item.
        if (item._storage === "workItems" && Array.isArray(item.memberUids)) {
            if (activeLinkedUid && item.memberUids.includes(activeLinkedUid)) return true;
            if (!activeLinkedUid && activeProf?.relationship === "me" && item.memberUids.includes(state.userId)) return true;
            return item[field] === state.activeProfileId;
        }

        // Strictly private personal work items belong to the signed-in user's profile
        if (item._storage === "private") {
            if (item[field] === state.activeProfileId) return true;
            if (activeLinkedUid && activeLinkedUid === state.userId) return true;
            if (!activeLinkedUid && activeProf?.relationship === "me" && item.ownerUid === state.userId) return true;
            return false;
        }

        const val = item[field];
        if (val === state.activeProfileId) return true;
        if (includeShared && (!val || val === "all" || val === "household")) return true;
        return false;
    });
}

// ============================================================================
// ROLE & PERMISSION HELPERS (Mirrors firestore.rules for UI Controls)
// ============================================================================

export function getCurrentRole() {
    return state.currentRole || "member";
}

export function isOwner() {
    return getCurrentRole() === "owner";
}

export function isAdmin() {
    return ["owner", "parent"].includes(getCurrentRole());
}

export function isCareTeam() {
    return ["owner", "parent", "caregiver"].includes(getCurrentRole());
}

export function isAdultOrCaregiver() {
    return ["owner", "parent", "caregiver", "member"].includes(getCurrentRole());
}

export function isChildRole() {
    return getCurrentRole() === "child";
}

export function canManageProfiles() {
    return isAdmin();
}

export function isOwnProfile(profile) {
    if (!profile || !state.userId) return false;
    if (profile.linkedUid && profile.linkedUid === state.userId) return true;
    const hasLinked = state.profiles.some((p) => p.linkedUid === state.userId);
    if (!hasLinked && profile.createdBy === state.userId && profile.relationship === "me") {
        return true;
    }
    return false;
}

export function canEditProfile(profile) {
    if (!profile) return false;
    return isAdmin() || isOwnProfile(profile);
}

export function canDeleteProfile(profile) {
    if (!profile) return false;
    return isAdmin();
}

function getModulePermissionOverride(moduleName) {
    if (!state.household || !state.userId) return "default";
    return state.household.memberPermissions?.[state.userId]?.[moduleName] || "default";
}

export function canViewModule(moduleName) {
    const role = getCurrentRole();
    const perm = getModulePermissionOverride(moduleName);
    if (role === "owner" || role === "parent") return true;
    if (perm === "none") return false;
    if (moduleName === "finance") {
        if (role === "child") return perm === "view" || perm === "edit";
        return true;
    }
    if (moduleName === "vault") {
        return role !== "child";
    }
    return true;
}

export function canEditModule(moduleName) {
    const role = getCurrentRole();
    const perm = getModulePermissionOverride(moduleName);
    if (role === "owner" || role === "parent") return true;
    if (perm === "none" || perm === "view") return false;
    if (moduleName === "finance") {
        return role === "member" || perm === "edit";
    }
    if (moduleName === "health") {
        return role === "caregiver" || perm === "edit";
    }
    if (moduleName === "profiles") {
        return isAdmin();
    }
    if (moduleName === "rules") {
        return isAdultOrCaregiver();
    }
    return true;
}

// ============================================================================
// LIVE FIRESTORE SUBSCRIPTIONS & PRIVATE/TEAM MERGERS
// ============================================================================

function isLegacyHouseholdWorkEntry(item) {
    if (!item) return false;
    if (["work_project", "work_deadline", "work_goal", "work_gear"].includes(item.kind)) {
        return true;
    }
    if (item.kind === "schedule") {
        if (item.scheduleType === "work") return true;
        if (item.scheduleType === "meeting" && item.meetingScope === "work") return true;
    }
    return false;
}

function mergeNotes() {
    const combined = [...buckets.householdNotes, ...buckets.privateNotes];
    combined.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    state.notes = combined;
    emitStateChange("notes");
}

function mergeFinance() {
    const combined = [...buckets.householdFinance, ...buckets.privateFinance];
    combined.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));
    state.finance = combined;
    emitStateChange("finance");
}

function mergeHealth() {
    state.healthLogs = { ...buckets.householdHealth, ...buckets.privateHealth };
    emitStateChange("healthLogs");
}

function mergeSchoolWork() {
    const uid = state.userId;
    // Keep all household School records; isolate any legacy Work records in household schoolWork to their creator
    const safeHousehold = buckets.householdSchoolWork.filter((item) => {
        if (!isLegacyHouseholdWorkEntry(item)) return true;
        if (!uid) return false;
        if (Array.isArray(item.memberUids) && item.memberUids.includes(uid)) return true;
        const owner = item.ownerUid || item.createdBy || "";
        return !owner || owner === uid;
    });

    const combined = [
        ...safeHousehold,
        ...buckets.privateSchoolWork,
        ...buckets.teamWorkItems
    ];
    state.schoolWork = combined;
    emitStateChange("schoolWork");
}

function mergeExtras() {
    const uid = state.userId;
    // Keep all shared household extras; isolate any legacy time_tracker logs to their creator
    const safeHousehold = buckets.householdExtras.filter((item) => {
        if (item.moduleType !== "time_tracker") return true;
        if (!uid) return false;
        const owner = item.ownerUid || item.createdBy || "";
        return !owner || owner === uid;
    });

    state.extras = [...safeHousehold, ...buckets.privateExtras];
    emitStateChange("extras");
}

function normalizeDoc(docSnap, storage = "household") {
    const data = docSnap.data() || {};
    let createdAtMs = 0;
    if (data.createdAt?.toMillis) {
        createdAtMs = data.createdAt.toMillis();
    } else if (typeof data.createdAt === "number") {
        createdAtMs = data.createdAt;
    } else if (typeof data.createdAtMs === "number") {
        createdAtMs = data.createdAtMs;
    }
    return {
        id: docSnap.id,
        ...data,
        _storage: storage,
        createdAtMs
    };
}

function safeListen(ref, onData, label) {
    const unsub = onSnapshot(
        ref,
        (snapshot) => onData(snapshot),
        (err) => {
            if (err.code === "permission-denied") {
                console.info(`NestKnot: Restricted access for "${label}" under role "${state.currentRole}".`);
            } else {
                console.error(`NestKnot listener error (${label}):`, err);
            }
        }
    );
    activeUnsubscribers.push(unsub);
}

export function startHouseholdListeners(uid, householdId) {
    stopAllListeners();

    state.userId = uid;
    state.householdId = householdId;
    state.activeProfileId = "all";
    autoSelectedProfileId = null;

    // 1. User root document (preferences & active household)
    safeListen(userDocRef(uid), (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.prefs) {
                const incoming = data.prefs;
                const activePresetKey = incoming.dashboardPreset || DEFAULT_PREFS.dashboardPreset;
                const mergedPresetLayouts = { ...(incoming.dashboardPresetLayouts || {}) };

                state.userPrefs = {
                    ...DEFAULT_PREFS,
                    ...incoming,
                    dashboardPresetLayouts: mergedPresetLayouts,
                    dashboardGridSettings: {
                        ...DEFAULT_PREFS.dashboardGridSettings,
                        ...(incoming.dashboardGridSettings || {})
                    }
                };

                if (Array.isArray(mergedPresetLayouts[activePresetKey]) && mergedPresetLayouts[activePresetKey].length > 0) {
                    state.userPrefs.dashboardWidgets = JSON.parse(JSON.stringify(mergedPresetLayouts[activePresetKey]));
                } else if (!Array.isArray(state.userPrefs.dashboardWidgets) || state.userPrefs.dashboardWidgets.length === 0) {
                    const preset = DASHBOARD_PRESETS[activePresetKey] || DASHBOARD_PRESETS.personal;
                    state.userPrefs.dashboardWidgets = JSON.parse(JSON.stringify(preset.widgets));
                }

                applyAppearancePrefs(state.userPrefs);
                emitStateChange("userPrefs");
            }
        }
    }, "userDoc");

    // 2. Household root document
    safeListen(householdRootRef(householdId), (docSnap) => {
        if (docSnap.exists()) {
            state.household = { id: docSnap.id, ...docSnap.data() };
            state.currentRole = state.household.memberRoles?.[uid] || "member";
            syncAutoProfileFocus();
            emitStateChange("household");
        }
    }, "householdRoot");

    // 3. Profiles
    safeListen(householdCol(householdId, "profiles"), (snap) => {
        const list = snap.docs.map((d) => normalizeDoc(d, "household"));
        list.sort((a, b) => {
            if (a.relationship === "me" && b.relationship !== "me") return -1;
            if (b.relationship === "me" && a.relationship !== "me") return 1;
            return (a.name || "").localeCompare(b.name || "");
        });
        state.profiles = list;
        if (state.activeProfileId !== "all" && !list.some((p) => p.id === state.activeProfileId)) {
            state.activeProfileId = "all";
        }
        syncAutoProfileFocus();
        emitStateChange("profiles");
    }, "profiles");

    // 4. Tasks & Daily Schedule
    safeListen(householdCol(householdId, "tasks"), (snap) => {
        state.tasks = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("tasks");
    }, "tasks");

    // 5. Reminders & Important Dates
    safeListen(householdCol(householdId, "reminders"), (snap) => {
        state.reminders = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("reminders");
    }, "reminders");

    // 6. Health Logs (Household + Private)
    safeListen(householdCol(householdId, "healthLogs"), (snap) => {
        const map = {};
        snap.docs.forEach((d) => {
            map[d.id] = normalizeDoc(d, "household");
        });
        buckets.householdHealth = map;
        mergeHealth();
    }, "householdHealthLogs");

    safeListen(privateCol(uid, "healthLogs"), (snap) => {
        const map = {};
        snap.docs.forEach((d) => {
            map[d.id] = normalizeDoc(d, "private");
        });
        buckets.privateHealth = map;
        mergeHealth();
    }, "privateHealthLogs");

    // 7. Meals: Meal Plans, Recipes, Pantry, Groceries
    safeListen(householdCol(householdId, "mealPlans"), (snap) => {
        const map = {};
        snap.docs.forEach((d) => {
            map[d.id] = normalizeDoc(d, "household");
        });
        state.mealPlans = map;
        emitStateChange("mealPlans");
    }, "mealPlans");

    safeListen(householdCol(householdId, "recipes"), (snap) => {
        state.recipes = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("recipes");
    }, "recipes");

    safeListen(householdCol(householdId, "pantry"), (snap) => {
        state.pantry = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("pantry");
    }, "pantry");

    safeListen(householdCol(householdId, "groceries"), (snap) => {
        state.groceries = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("groceries");
    }, "groceries");

    // 8. School & Work (Household School + Strictly Private Work + Team-Scoped Work Boards/Items)
    safeListen(householdCol(householdId, "schoolWork"), (snap) => {
        buckets.householdSchoolWork = snap.docs.map((d) => normalizeDoc(d, "household"));
        mergeSchoolWork();
    }, "householdSchoolWork");

    safeListen(privateCol(uid, "schoolWork"), (snap) => {
        buckets.privateSchoolWork = snap.docs.map((d) => normalizeDoc(d, "private"));
        mergeSchoolWork();
    }, "privateSchoolWork");

    safeListen(
        query(householdCol(householdId, "workItems"), where("memberUids", "array-contains", uid)),
        (snap) => {
            buckets.teamWorkItems = snap.docs.map((d) => normalizeDoc(d, "workItems"));
            mergeSchoolWork();
        },
        "teamWorkItems"
    );

    safeListen(
        query(householdCol(householdId, "workBoards"), where("memberUids", "array-contains", uid)),
        (snap) => {
            const list = snap.docs.map((d) => normalizeDoc(d, "workBoards"));
            list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
            state.workBoards = list;
            emitStateChange("workBoards");
            emitStateChange("schoolWork");
        },
        "workBoards"
    );

    // 9. Finance (Household + Strictly Private Personal Finance)
    safeListen(householdCol(householdId, "finance"), (snap) => {
        buckets.householdFinance = snap.docs.map((d) => normalizeDoc(d, "household"));
        mergeFinance();
    }, "householdFinance");

    safeListen(privateCol(uid, "finance"), (snap) => {
        buckets.privateFinance = snap.docs.map((d) => normalizeDoc(d, "private"));
        mergeFinance();
    }, "privateFinance");

    // 10. Home & Household Management
    safeListen(householdCol(householdId, "home"), (snap) => {
        state.homeItems = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("homeItems");
    }, "home");

    // 11. Notes, Journal & Vault (Household + Strictly Private)
    safeListen(householdCol(householdId, "notes"), (snap) => {
        buckets.householdNotes = snap.docs.map((d) => normalizeDoc(d, "household"));
        mergeNotes();
    }, "householdNotes");

    safeListen(privateCol(uid, "notes"), (snap) => {
        buckets.privateNotes = snap.docs.map((d) => normalizeDoc(d, "private"));
        mergeNotes();
    }, "privateNotes");

    // 12. Goals & Habits
    safeListen(householdCol(householdId, "goals"), (snap) => {
        state.goals = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("goals");
    }, "goals");

    safeListen(householdCol(householdId, "habits"), (snap) => {
        state.habits = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("habits");
    }, "habits");

    // 13. Universal Life Timeline
    safeListen(householdCol(householdId, "timeline"), (snap) => {
        const list = snap.docs.map((d) => normalizeDoc(d, "household"));
        list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAtMs || 0) - (a.createdAtMs || 0));
        state.timeline = list;
        emitStateChange("timeline");
    }, "timeline");

    // 14. Life Inbox
    safeListen(householdCol(householdId, "inbox"), (snap) => {
        const list = snap.docs.map((d) => normalizeDoc(d, "household"));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        state.inbox = list;
        emitStateChange("inbox");
    }, "inbox");

    // 15. Custom Rule-Based Automations
    safeListen(householdCol(householdId, "rules"), (snap) => {
        state.rules = snap.docs.map((d) => normalizeDoc(d, "household"));
        emitStateChange("rules");
    }, "rules");

    // 16. Extra Modules (Household Extras + Strictly Private Time Tracker Logs)
    safeListen(householdCol(householdId, "extras"), (snap) => {
        buckets.householdExtras = snap.docs.map((d) => normalizeDoc(d, "household"));
        mergeExtras();
    }, "householdExtras");

    safeListen(privateCol(uid, "extras"), (snap) => {
        buckets.privateExtras = snap.docs.map((d) => normalizeDoc(d, "private"));
        mergeExtras();
    }, "privateExtras");

    // 17. Live NestVaca Trips Bridge (Read-Only Secondary Firestore Listener)
    startNestVacaBridge(householdId, ({ trips, activeTripId, locked, updatedAt }) => {
        state.trips = Array.isArray(trips) ? trips : [];
        state.activeTripId = activeTripId || "";
        state.nestvacaLocked = Boolean(locked);
        state.nestvacaUpdatedAt = Number(updatedAt) || Date.now();
        emitStateChange("trips");
    });

    state.listenersReady = true;
    emitStateChange("listenersReady");
}

export function stopAllListeners() {
    activeUnsubscribers.forEach((unsub) => {
        try {
            if (typeof unsub === "function") unsub();
        } catch (_) {
            // ignore
        }
    });
    activeUnsubscribers = [];
    autoSelectedProfileId = null;

    stopNestVacaBridge();

    buckets.householdNotes = [];
    buckets.privateNotes = [];
    buckets.householdFinance = [];
    buckets.privateFinance = [];
    buckets.householdHealth = {};
    buckets.privateHealth = {};
    buckets.householdSchoolWork = [];
    buckets.privateSchoolWork = [];
    buckets.teamWorkItems = [];
    buckets.householdExtras = [];
    buckets.privateExtras = [];

    state.householdId = null;
    state.household = null;
    state.activeProfileId = "all";
    state.pendingDeepLink = null;
    state.profiles = [];
    state.tasks = [];
    state.reminders = [];
    state.healthLogs = {};
    state.mealPlans = {};
    state.recipes = [];
    state.pantry = [];
    state.groceries = [];
    state.workBoards = [];
    state.schoolWork = [];
    state.finance = [];
    state.homeItems = [];
    state.notes = [];
    state.goals = [];
    state.habits = [];
    state.timeline = [];
    state.inbox = [];
    state.rules = [];
    state.extras = [];
    state.trips = [];
    state.activeTripId = "";
    state.nestvacaLocked = false;
    state.nestvacaUpdatedAt = 0;
    state.notifications = [];
    state.listenersReady = false;

    emitStateChange("reset");
}

// ============================================================================
// SHARED FORMATTING, DATE, MAP LOCATION LINK & SAFETY UTILITIES
// ============================================================================

export function buildLocationMapUrl(rawLocation) {
    const clean = String(rawLocation || "").trim();
    if (!clean) return "";
    if (/^https?:\/\//i.test(clean)) return clean;
    if (/^(www\.|maps\.|goo\.gl\/|maps\.app\.goo\.gl\/|zoom\.us\/|meet\.google\.com\/|teams\.microsoft\.com\/)/i.test(clean)) {
        return `https://${clean}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
}

export function renderLocationLinkHtml(rawLocation, { className = "", stopPropagation = true } = {}) {
    const clean = String(rawLocation || "").trim();
    if (!clean) return "";
    const href = buildLocationMapUrl(clean);
    const isDirectWebLink = /^https?:\/\//i.test(clean)
        || /^(www\.|zoom\.us\/|meet\.google\.com\/|teams\.microsoft\.com\/)/i.test(clean);
    const isMapLink = !isDirectWebLink
        || /google\.com\/maps|maps\.app\.goo\.gl|maps\.apple\.com|waze\.com/i.test(href);
    const icon = isMapLink ? "📍" : "🔗";
    const title = isMapLink ? `Open "${clean}" in Google Maps` : `Open link: ${clean}`;
    const stopAttr = stopPropagation ? ` onclick="event.stopPropagation()"` : "";

    return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"${stopAttr} title="${escapeHtml(title)}" class="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-semibold break-words ${className}"><span>${icon}</span><span class="break-words">${escapeHtml(clean)}</span><span class="text-[10px] opacity-75 flex-shrink-0">↗</span></a>`;
}

export function getTodayISO(baseDate = new Date()) {
    const d = new Date(baseDate);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

export function getWeekId(date = new Date()) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return getTodayISO(d);
}

export function getDayKey(date = new Date()) {
    const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    return days[new Date(date).getDay()];
}

export function formatWeekRange(date = new Date()) {
    const mondayStr = getWeekId(date);
    const monday = new Date(mondayStr + "T00:00:00");
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const opts = { month: "short", day: "numeric" };
    return `${monday.toLocaleDateString(undefined, opts)} – ${sunday.toLocaleDateString(undefined, opts)}`;
}

export function formatDateShort(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr.length === 10 ? isoStr + "T00:00:00" : isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function formatTime12h(timeStr) {
    if (!timeStr || !timeStr.includes(":")) return "";
    const [h, m] = timeStr.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
    const ampm = h >= 12 ? "PM" : "AM";
    const hr = h % 12 || 12;
    return `${hr}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function getDaysFromToday(isoStr) {
    if (!isoStr) return null;
    const today = new Date(getTodayISO() + "T00:00:00").getTime();
    const target = new Date(isoStr.slice(0, 10) + "T00:00:00").getTime();
    if (Number.isNaN(target)) return null;
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function getNextAnnualDate(isoStr) {
    if (!isoStr || isoStr.length < 10) return null;
    const todayStr = getTodayISO();
    const now = new Date(todayStr + "T00:00:00");
    const monthDay = isoStr.slice(5, 10);
    const thisYear = `${now.getFullYear()}-${monthDay}`;
    if (thisYear >= todayStr) return thisYear;
    return `${now.getFullYear() + 1}-${monthDay}`;
}

export function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2
    }).format(num);
}

export function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
