// ============================================================================
// NestKnot — Spatial Core UI Shell, Cute Yes/No Delete Modal & Quick Add
// Animated NestKnot Family Logo • Dual Suite Switcher (NestKnot + NestVaca)
// Two-Way NestVaca Bridge (Deep-Links, Profiles Sync, Timeline & Money Handoffs)
// Pinned Pure-Orb Rail • Saved Custom Backdrops • Celebrations & Home/Car Add
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateCol,
    privateDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp,
    offlineCacheEnabled
} from "./firebase.js";

import {
    NAV_MODULES,
    THEMES,
    SPATIAL_ENVIRONMENTS,
    GLASS_CLARITY_LEVELS,
    LUMA_QUIPS,
    TASK_CATEGORIES,
    REMINDER_TYPES,
    FINANCE_CATEGORIES,
    HOUSEHOLD_ROLES
} from "./data-catalog.js";

import {
    state,
    subscribeState,
    setActiveView,
    setActiveProfile,
    setPendingDeepLink,
    saveUserPrefs,
    syncNestVacaFromIframe,
    isAdmin,
    canEditModule,
    canSwitchWorkspace,
    getLinkedProfileForUser,
    getPersonalWorkProfileId,
    getTodayISO,
    escapeHtml,
    getProfileById
} from "./state.js";

import {
    buildNestVacaFamilyPayload
} from "./nestvaca-bridge.js";

import {
    joinHouseholdByCode,
    assignProfileToMember,
    updateHouseholdName,
    regenerateHouseholdInviteCode,
    updateMemberRoleAndPermissions,
    removeMemberFromHousehold
} from "./auth.js";

import {
    runUniversalSearch,
    evaluateCustomRules
} from "./rules-engine.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon,
    hydrateKawaiiIcons,
    renderKawaiiDeleteBuddy,
    renderProductIconPicker,
    bindProductIconPicker,
    guessProductIcon
} from "./avatars.js";

import {
    renderAppointmentFormFields,
    bindAppointmentFormFields,
    extractAppointmentFormData
} from "./appointments.js";

import {
    CELEBRATION_TYPE_IDS,
    CELEBRATION_CATEGORIES,
    CELEBRATION_THEMES,
    getCelebrationCategoryMeta,
    launchFestiveParticles
} from "./modules/celebrations.js";

let navigateHandler = null;
let clockInterval = null;
let currentDrawerMode = null; // 'inbox' | 'notifications' | null
let mascotQuipIndex = 0;
let nestvacaQuipIndex = 0;
let spatialPointerInitialized = false;
let networkMonitorInitialized = false;
let nestvacaBridgeListenerInitialized = false;
let isWindowMinimized = false;
let activeConfirmResolve = null;

// --- Dual Company App Suite State (NestKnot + NestVaca) ---
let activeAppSuite = "nestknot"; // 'nestknot' | 'nestvaca'
let nestvacaIframeMounted = false;
let nestvacaIframeReady = false;
let nestvacaSyncedHouseholdId = null;
let nestvacaLoadFallbackTimer = null;
let pendingNestVacaDeepLink = null;

const NESTKNOT_QUIPS = [
    "Welcome home to NestKnot! 💛",
    "Everything woven in harmony ✨",
    "Cozy family vibes today 🏡",
    "Tap any orb to jump right in 🫧",
    ...(Array.isArray(LUMA_QUIPS) ? LUMA_QUIPS : [])
];

const NESTVACA_QUIPS = [
    "Plan with joy, travel with ease ✈️",
    "Ready for your next family adventure! 🌴",
    "All your trips, maps & budgets in one nest ✨",
    "Pack your bags—adventure awaits! 🧳"
];

// ============================================================================
// CUSTOM FINANCE CATEGORY HELPERS (SHARED WITH MONEY MODULE)
// ============================================================================

function getSavedCustomFinanceCategories() {
    const standardLower = new Set(FINANCE_CATEGORIES.map((c) => c.toLowerCase()));
    const map = new Map();

    const addCat = (raw) => {
        const clean = String(raw || "").trim();
        if (!clean) return;
        const lower = clean.toLowerCase();
        if (!standardLower.has(lower) && !map.has(lower)) {
            map.set(lower, clean);
        }
    };

    const prefCats = Array.isArray(state.userPrefs?.customFinanceCategories)
        ? state.userPrefs.customFinanceCategories
        : [];
    prefCats.forEach(addCat);

    (state.finance || []).forEach((item) => {
        addCat(item.category);
    });

    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

async function persistCustomFinanceCategory(catName) {
    const clean = String(catName || "").trim();
    if (!clean) return false;
    const lower = clean.toLowerCase();

    const isStandard = FINANCE_CATEGORIES.some((c) => c.toLowerCase() === lower);
    if (isStandard) return false;

    const existing = Array.isArray(state.userPrefs?.customFinanceCategories)
        ? state.userPrefs.customFinanceCategories
        : [];
    const alreadySaved = existing.some((c) => String(c || "").trim().toLowerCase() === lower);
    if (alreadySaved) return false;

    const next = [...existing, clean].sort((a, b) => a.localeCompare(b));
    await saveUserPrefs({ customFinanceCategories: next });
    return true;
}

function resolveFinanceCategoryInput(selectedVal, customVal) {
    const sel = String(selectedVal || "").trim();
    if (sel !== "Other") return sel || "Other";

    const typed = String(customVal || "").trim();
    if (!typed) return "Other";

    const lower = typed.toLowerCase();
    const stdMatch = FINANCE_CATEGORIES.find((c) => c.toLowerCase() === lower);
    if (stdMatch) return stdMatch;

    const customMatch = getSavedCustomFinanceCategories().find((c) => c.toLowerCase() === lower);
    if (customMatch) return customMatch;

    return typed;
}

function renderQuickFinanceCategoryOptions(selectedCat = "", { excludeIncome = false } = {}) {
    const baseStandard = FINANCE_CATEGORIES.filter((c) => {
        if (excludeIncome && c === "Income / Salary") return false;
        if (c === "Other") return false;
        return true;
    });

    const customCats = getSavedCustomFinanceCategories();
    const sel = String(selectedCat || "").trim();

    let html = baseStandard
        .map((c) => `<option value="${escapeHtml(c)}" ${sel === c ? "selected" : ""}>${escapeHtml(c)}</option>`)
        .join("");

    if (customCats.length > 0) {
        html += `<optgroup label="Saved Custom Categories">
            ${customCats.map((c) => `<option value="${escapeHtml(c)}" ${sel === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
        </optgroup>`;
    }

    html += `<option value="Other" ${sel === "Other" ? "selected" : ""}>Other (Type Custom...)</option>`;
    return html;
}

// ============================================================================
// SAVED CUSTOM BACKDROP URL HELPERS
// ============================================================================

function getSavedCustomBackdrops() {
    const seen = new Set();
    const list = [];

    const pushUrl = (raw) => {
        const val = typeof raw === "string" ? raw.trim() : String(raw?.url || "").trim();
        if (!val || seen.has(val)) return;
        seen.add(val);
        list.push(val);
    };

    const stored = Array.isArray(state.userPrefs?.savedCustomBgs)
        ? state.userPrefs.savedCustomBgs
        : [];
    stored.forEach(pushUrl);

    const activeCustom = String(state.userPrefs?.customBgUrl || "").trim();
    if (activeCustom) pushUrl(activeCustom);

    return list;
}

function getBackdropDisplayLabel(url, idx) {
    try {
        const parsed = new URL(url);
        const host = parsed.hostname.replace(/^www\./, "");
        return `Photo ${idx + 1} • ${host}`;
    } catch (_) {
        return `Saved Photo ${idx + 1}`;
    }
}

// ============================================================================
// 1. INITIALIZATION & GLOBAL EVENT BINDINGS
// ============================================================================

export function initUICore(onNavigate) {
    navigateHandler = onNavigate;

    hydrateKawaiiIcons(document);

    setupAppSuiteSwitcher();
    setupNestVacaBridgeMessages();
    setupSidebarAndNav();
    setupTopbarControls();
    setupSpatialWindowBar();
    setupUniversalSearch();
    setupModalsAndDrawer();
    setupConfirmDeleteModal();
    setupSpatialInteractions();
    setupNetworkStatusMonitor();
    setupNestKnotMascot();
    startLiveClock();

    subscribeState((changedKey) => {
        if (changedKey === "reset") {
            resetNestVacaStage();
        }
        if (["profiles", "activeProfileId", "household", "reset"].includes(changedKey)) {
            syncProfileDropdown();
            syncUserAvatarBadge();
            if (changedKey === "profiles") {
                postFamilyProfilesToNestVaca();
            }
        }
        if (["household", "reset"].includes(changedKey)) {
            syncHouseholdHeader();
            if (changedKey === "household") {
                syncNestVacaHousehold();
            }
        }
        if (["userPrefs", "activeView"].includes(changedKey)) {
            syncNavigationUI();
            syncAppearanceIcon();
            syncWindowWidthUI();
        }
        if (["inbox", "reset"].includes(changedKey)) {
            syncInboxBadge();
            if (currentDrawerMode === "inbox") renderLifeInboxBody();
        }
        if (["notifications", "reset"].includes(changedKey)) {
            syncNotificationBadge();
            if (currentDrawerMode === "notifications") renderNotificationsBody();
        }
    });

    syncNavigationUI();
    syncAppearanceIcon();
    syncWindowWidthUI();
    syncProfileDropdown();
    syncUserAvatarBadge();
    syncHouseholdHeader();
    syncInboxBadge();
    syncNotificationBadge();
}

function goToView(viewId) {
    if (!viewId) return;
    if (viewId === "nestvaca") {
        setActiveAppSuite("nestvaca");
        return;
    }
    if (activeAppSuite !== "nestknot") {
        setActiveAppSuite("nestknot", { silent: true });
    }
    setActiveView(viewId);
    closeMobileSidebar();
    if (typeof navigateHandler === "function") {
        navigateHandler(viewId);
    }
}

// ============================================================================
// 1B. DUAL COMPANY LOGO APP SWITCHER & TWO-WAY NESTVACA BRIDGE
// ============================================================================

function sanitizeHouseholdParam(rawId) {
    return String(rawId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
}

function buildNestVacaUrl(householdId) {
    const cleanHh = sanitizeHouseholdParam(householdId);
    return cleanHh
        ? `./nestvaca/index.html?hh=${encodeURIComponent(cleanHh)}`
        : "./nestvaca/index.html";
}

function postMessageToNestVaca(payload) {
    const iframe = document.getElementById("nestvaca-iframe");
    if (!iframe?.contentWindow || !payload) return false;
    try {
        const targetOrigin = window.location.origin && window.location.origin !== "null"
            ? window.location.origin
            : "*";
        iframe.contentWindow.postMessage(payload, targetOrigin);
        return true;
    } catch (err) {
        console.warn("NestVaca postMessage skipped:", err);
        return false;
    }
}

function postHouseholdToNestVaca(householdId) {
    const cleanHh = sanitizeHouseholdParam(householdId);
    if (postMessageToNestVaca({ type: "NESTKNOT_SET_HOUSEHOLD", householdId: cleanHh })) {
        nestvacaSyncedHouseholdId = cleanHh;
    }
}

function postFamilyProfilesToNestVaca() {
    if (!nestvacaIframeMounted || !nestvacaIframeReady) return;
    const profilesPayload = buildNestVacaFamilyPayload(state.profiles || []);
    postMessageToNestVaca({
        type: "NESTKNOT_FAMILY_PROFILES",
        profiles: profilesPayload
    });
}

function flushPendingNestVacaDeepLink() {
    if (!pendingNestVacaDeepLink || !nestvacaIframeReady) return;
    const link = pendingNestVacaDeepLink;
    pendingNestVacaDeepLink = null;
    postMessageToNestVaca({
        type: "NESTKNOT_DEEP_LINK",
        deepLink: link
    });
}

/**
 * Opens NestVaca and jumps straight to a specific Trip, Tab, Day, Stop,
 * Booki reservation, Budget tab, or Checklist filter.
 */
export function openNestVacaDeepLink(deepLink = {}) {
    const cleanLink = deepLink && typeof deepLink === "object" ? { ...deepLink } : {};
    setActiveAppSuite("nestvaca", { silent: true });

    if (nestvacaIframeReady) {
        postFamilyProfilesToNestVaca();
        postMessageToNestVaca({
            type: "NESTKNOT_DEEP_LINK",
            deepLink: cleanLink
        });
    } else {
        pendingNestVacaDeepLink = cleanLink;
    }
}

function mountOrSyncNestVacaIframe() {
    const iframe = document.getElementById("nestvaca-iframe");
    const loader = document.getElementById("nestvaca-loading-overlay");
    if (!iframe) return;

    const currentHh = sanitizeHouseholdParam(state.householdId);

    if (!nestvacaIframeMounted) {
        nestvacaIframeMounted = true;
        nestvacaIframeReady = false;
        nestvacaSyncedHouseholdId = currentHh;
        loader?.classList.remove("hidden");
        clearTimeout(nestvacaLoadFallbackTimer);
        nestvacaLoadFallbackTimer = setTimeout(() => {
            loader?.classList.add("hidden");
        }, 4500);
        iframe.src = buildNestVacaUrl(currentHh);
        return;
    }

    if (nestvacaIframeReady) {
        if (currentHh !== nestvacaSyncedHouseholdId) {
            postHouseholdToNestVaca(currentHh);
        }
        postFamilyProfilesToNestVaca();
    }
}

function syncNestVacaHousehold() {
    if (!nestvacaIframeMounted) return;
    const currentHh = sanitizeHouseholdParam(state.householdId);
    if (currentHh === nestvacaSyncedHouseholdId) return;
    if (nestvacaIframeReady) {
        postHouseholdToNestVaca(currentHh);
    }
}

function resetNestVacaStage() {
    clearTimeout(nestvacaLoadFallbackTimer);
    setActiveAppSuite("nestknot", { silent: true });
    const iframe = document.getElementById("nestvaca-iframe");
    const loader = document.getElementById("nestvaca-loading-overlay");
    if (iframe) {
        iframe.removeAttribute("src");
    }
    loader?.classList.add("hidden");
    nestvacaIframeMounted = false;
    nestvacaIframeReady = false;
    nestvacaSyncedHouseholdId = null;
    pendingNestVacaDeepLink = null;
}

export function setActiveAppSuite(suiteId, { silent = false } = {}) {
    const nextSuite = suiteId === "nestvaca" ? "nestvaca" : "nestknot";
    const mainApp = document.getElementById("main-app");
    const stage = document.getElementById("nestvaca-app-stage");

    activeAppSuite = nextSuite;

    if (isWindowMinimized) {
        setWindowMinimized(false);
    }

    mainApp?.classList.toggle("suite-nestvaca", nextSuite === "nestvaca");
    stage?.classList.toggle("hidden", nextSuite !== "nestvaca");

    document.querySelectorAll("[data-app-suite]").forEach((btn) => {
        const isMatch = btn.dataset.appSuite === nextSuite;
        btn.classList.toggle("active", isMatch);
        btn.setAttribute("aria-selected", String(isMatch));
    });

    if (nextSuite === "nestvaca") {
        document.title = "NestVaca — Vacation Organizer";
        closeDrawer();
        document.getElementById("user-menu-dropdown")?.classList.add("hidden");
        mountOrSyncNestVacaIframe();
        if (!silent) {
            showToast("Switched to NestVaca Trips ✈️", "info");
        }
    } else {
        document.title = "NestKnot — Spatial Personal & Family Life Hub";
    }

    closeMobileSidebar();
}

async function handleNestVacaParentAction(actionType, data = {}) {
    const reply = (ok, message) => {
        postMessageToNestVaca({
            type: "NESTKNOT_ACTION_RESULT",
            actionType,
            ok,
            message
        });
    };

    if (!state.householdId || !state.userId) {
        reply(false, "Sign in to NestKnot first to save to your household.");
        return;
    }

    try {
        if (actionType === "save_trip_to_timeline") {
            const tripId = String(data.tripId || "").trim();
            const title = String(data.title || "Family Trip").trim();
            const date = String(data.date || getTodayISO()).slice(0, 10);
            const description = String(data.description || "").trim();
            const imageUrl = String(data.imageUrl || "").trim();

            const existing = tripId
                ? (state.timeline || []).find((ev) => ev.nestvacaTripId === tripId)
                : null;

            if (existing) {
                await updateDoc(householdDocRef(state.householdId, "timeline", existing.id), {
                    title,
                    date,
                    description,
                    imageUrl: imageUrl || existing.imageUrl || "",
                    updatedAt: serverTimestamp()
                });
                reply(true, `Updated "${title}" on NestKnot Life Timeline! 📸`);
            } else {
                await addDoc(householdCol(state.householdId, "timeline"), {
                    title,
                    category: "travel",
                    date,
                    profileId: "all",
                    imageUrl,
                    artKind: "travel",
                    description,
                    pinColor: "yellow",
                    frameStyle: "classic",
                    coverColor: "",
                    coverPattern: "none",
                    labels: [],
                    checklist: [],
                    links: [],
                    reflections: [],
                    nestvacaTripId: tripId,
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });
                reply(true, `Saved "${title}" to NestKnot Life Timeline! 📸`);
            }
            return;
        }

        if (actionType === "log_trip_to_money") {
            if (!canEditModule("finance")) {
                reply(false, "Household finance editing is restricted for your role.");
                return;
            }
            const amount = Math.round((Number(data.amount) || 0) * 100) / 100;
            if (amount <= 0) {
                reply(false, "Add an estimated or final trip cost before logging to Money.");
                return;
            }

            const tripId = String(data.tripId || "").trim();
            const title = String(data.title || "NestVaca Trip").trim();
            const date = String(data.date || getTodayISO()).slice(0, 10);
            const notes = String(data.notes || "").trim();

            const existing = tripId
                ? (state.finance || []).find((f) => f.recordType === "expense" && f.nestvacaTripId === tripId)
                : null;

            if (existing) {
                const targetRef = existing._storage === "private"
                    ? privateDocRef(state.userId, "finance", existing.id)
                    : householdDocRef(state.householdId, "finance", existing.id);
                await updateDoc(targetRef, {
                    title,
                    amount,
                    date,
                    notes,
                    updatedAt: serverTimestamp()
                });
                reply(true, `Updated "${title}" ($${amount.toFixed(2)}) in NestKnot Money! 💰`);
            } else {
                await addDoc(householdCol(state.householdId, "finance"), {
                    recordType: "expense",
                    title,
                    amount,
                    category: "Entertainment & Travel",
                    date,
                    scope: "household",
                    profileId: "all",
                    notes,
                    nestvacaTripId: tripId,
                    ownerUid: state.userId,
                    createdBy: state.userId,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });
                reply(true, `Logged "${title}" ($${amount.toFixed(2)}) to NestKnot Money! 💰`);
            }
            return;
        }
    } catch (err) {
        console.error("NestVaca handoff action error:", err);
        reply(false, "Could not sync to NestKnot right now. Please try again.");
    }
}

function setupNestVacaBridgeMessages() {
    if (nestvacaBridgeListenerInitialized) return;
    nestvacaBridgeListenerInitialized = true;

    window.addEventListener("message", (event) => {
        if (event.origin && event.origin !== "null" && event.origin !== window.location.origin) {
            return;
        }
        const iframe = document.getElementById("nestvaca-iframe");
        if (iframe?.contentWindow && event.source && event.source !== iframe.contentWindow) {
            return;
        }
        const msg = event.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "NESTVACA_READY") {
            clearTimeout(nestvacaLoadFallbackTimer);
            document.getElementById("nestvaca-loading-overlay")?.classList.add("hidden");
            nestvacaIframeReady = true;

            const latestHh = sanitizeHouseholdParam(state.householdId);
            if (latestHh !== nestvacaSyncedHouseholdId) {
                postHouseholdToNestVaca(latestHh);
            }
            postFamilyProfilesToNestVaca();
            flushPendingNestVacaDeepLink();
        } else if (msg.type === "NESTVACA_STATE_SYNC" && msg.payload) {
            syncNestVacaFromIframe(msg.payload);
        } else if (msg.type === "NESTVACA_ACTION" && msg.actionType) {
            handleNestVacaParentAction(msg.actionType, msg.data || {});
        }
    });
}

function triggerSuiteLogoJump(orbEl) {
    if (!orbEl) return;
    orbEl.classList.remove("nk-happy-jump");
    void orbEl.offsetWidth;
    orbEl.classList.add("nk-happy-jump");
    const rect = orbEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    setTimeout(() => {
        orbEl.classList.remove("nk-happy-jump");
    }, 750);
}

function setupAppSuiteSwitcher() {
    document.querySelectorAll("[data-app-suite]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const orb = btn.querySelector(".app-suite-orb");
            triggerSuiteLogoJump(orb);
            btn.blur();
            setActiveAppSuite(btn.dataset.appSuite);
        });
    });

    document.getElementById("nestvaca-mobile-logo")?.addEventListener("click", (e) => {
        const logoBtn = e.currentTarget;
        triggerSuiteLogoJump(logoBtn);
        const quip = NESTVACA_QUIPS[nestvacaQuipIndex % NESTVACA_QUIPS.length];
        nestvacaQuipIndex++;
        showToast(quip, "info");
    });

    document.getElementById("nestvaca-mobile-menu-btn")?.addEventListener("click", () => {
        document.getElementById("app-sidebar")?.classList.add("mobile-open");
        document.getElementById("sidebar-backdrop")?.classList.remove("hidden");
    });

    document.getElementById("nestvaca-back-to-nestknot-btn")?.addEventListener("click", () => {
        setActiveAppSuite("nestknot");
    });

    const iframe = document.getElementById("nestvaca-iframe");
    iframe?.addEventListener("load", () => {
        if (!iframe.getAttribute("src")) return;
        clearTimeout(nestvacaLoadFallbackTimer);
        document.getElementById("nestvaca-loading-overlay")?.classList.add("hidden");
        nestvacaIframeReady = true;

        const latestHh = sanitizeHouseholdParam(state.householdId);
        if (latestHh !== nestvacaSyncedHouseholdId) {
            postHouseholdToNestVaca(latestHh);
        }
        postFamilyProfilesToNestVaca();
        flushPendingNestVacaDeepLink();
    });
}

function setupNetworkStatusMonitor() {
    if (networkMonitorInitialized) return;
    networkMonitorInitialized = true;

    window.addEventListener("offline", () => {
        syncHouseholdHeader();
        showToast(
            offlineCacheEnabled
                ? "Offline mode — changes are saved locally and will sync automatically when you reconnect."
                : "You're offline — reconnect to save and sync changes.",
            "warning"
        );
    });

    window.addEventListener("online", () => {
        syncHouseholdHeader();
        showToast(
            offlineCacheEnabled
                ? "Back online! Syncing your saved changes with NestKnot."
                : "Back online!",
            "success"
        );
    });
}

// ============================================================================
// 2. GAZE GLOW, CLICK-SAFE 3D FLOATING HERO TILT, PARALLAX & NESTKNOT MASCOT
// ============================================================================

function setupSpatialInteractions() {
    if (spatialPointerInitialized) return;
    spatialPointerInitialized = true;

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    let rafPending = false;
    let isPointerDown = false;
    let lastClientX = window.innerWidth / 2;
    let lastClientY = window.innerHeight / 2;
    let lastTargetEl = null;
    let activeTiltHero = null;

    const clearHeroTilt = (el = activeTiltHero) => {
        if (!el) return;
        el.style.setProperty("--hero-rx", "0deg");
        el.style.setProperty("--hero-ry", "0deg");
        if (el === activeTiltHero) activeTiltHero = null;
    };

    document.addEventListener("pointerdown", () => {
        isPointerDown = true;
        if (activeTiltHero) clearHeroTilt(activeTiltHero);
    }, { passive: true });

    const releasePointer = () => {
        isPointerDown = false;
    };
    window.addEventListener("pointerup", releasePointer, { passive: true });
    window.addEventListener("pointercancel", releasePointer, { passive: true });
    window.addEventListener("blur", () => {
        isPointerDown = false;
        clearHeroTilt();
    });
    document.addEventListener("pointerleave", () => clearHeroTilt());

    document.addEventListener("pointermove", (e) => {
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        lastTargetEl = e.target;

        if (rafPending) return;
        rafPending = true;

        requestAnimationFrame(() => {
            rafPending = false;

            const canClosest = lastTargetEl && typeof lastTargetEl.closest === "function";

            if (canClosest) {
                const gazeEl = lastTargetEl.closest(".gaze-target, .surface-card");
                if (gazeEl) {
                    const rect = gazeEl.getBoundingClientRect();
                    gazeEl.style.setProperty("--mx", `${Math.round(lastClientX - rect.left)}px`);
                    gazeEl.style.setProperty("--my", `${Math.round(lastClientY - rect.top)}px`);
                }
            }

            if (prefersReducedMotion) return;

            const heroEl = canClosest ? lastTargetEl.closest(".daily-hero") : null;
            const isOverInteractiveControl = Boolean(
                canClosest && lastTargetEl.closest("button, a, input, select, textarea, [data-dash-nav]")
            );

            if (heroEl && !isPointerDown) {
                const mount = document.getElementById("main-view-container");
                if (mount?.classList.contains("no-view-anim") && heroEl.classList.contains("hero-animate-in")) {
                    heroEl.classList.remove("hero-animate-in");
                }

                if (activeTiltHero && activeTiltHero !== heroEl) {
                    clearHeroTilt(activeTiltHero);
                }

                if (isOverInteractiveControl) {
                    heroEl.style.setProperty("--hero-rx", "0deg");
                    heroEl.style.setProperty("--hero-ry", "0deg");
                } else {
                    const rect = heroEl.getBoundingClientRect();
                    const px = (lastClientX - rect.left) / Math.max(1, rect.width) - 0.5;
                    const py = (lastClientY - rect.top) / Math.max(1, rect.height) - 0.5;
                    heroEl.style.setProperty("--hero-rx", `${(-py * 3.4).toFixed(2)}deg`);
                    heroEl.style.setProperty("--hero-ry", `${(px * 4.4).toFixed(2)}deg`);
                }
                activeTiltHero = heroEl;
            } else if (activeTiltHero) {
                clearHeroTilt(activeTiltHero);
            }

            const normX = (lastClientX / Math.max(1, window.innerWidth)) - 0.5;
            const normY = (lastClientY / Math.max(1, window.innerHeight)) - 0.5;
            document.documentElement.style.setProperty("--env-x", `${(-normX * 20).toFixed(1)}px`);
            document.documentElement.style.setProperty("--env-y", `${(-normY * 14).toFixed(1)}px`);

            document.querySelectorAll(".nk-mascot").forEach((mascot) => {
                if (mascot.offsetParent === null) return;
                const rect = mascot.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                const dx = lastClientX - cx;
                const dy = lastClientY - cy;
                const angle = Math.atan2(dy, dx);
                const dist = Math.min(2.2, Math.hypot(dx, dy) / 65);
                mascot.style.setProperty("--eye-x", `${(Math.cos(angle) * dist).toFixed(2)}px`);
                mascot.style.setProperty("--eye-y", `${(Math.sin(angle) * dist).toFixed(2)}px`);
            });
        });
    }, { passive: true });
}

function triggerNestKnotCelebration(el, showSpeech = false) {
    if (!el) return;
    el.classList.remove("nk-happy-jump", "nk-wink");
    void el.offsetWidth;
    el.classList.add("nk-happy-jump", "nk-wink");

    const rect = el.getBoundingClientRect();
    createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);

    const quip = NESTKNOT_QUIPS[mascotQuipIndex % NESTKNOT_QUIPS.length];
    mascotQuipIndex++;

    if (showSpeech) {
        const bubble = document.getElementById("nestknot-hero-greeting");
        if (bubble) bubble.textContent = quip;
    } else {
        showToast(quip, "info");
    }

    setTimeout(() => {
        el.classList.remove("nk-happy-jump", "nk-wink");
    }, 750);
}

function setupNestKnotMascot() {
    const heroLogo = document.getElementById("nestknot-hero-logo");
    heroLogo?.addEventListener("click", () => triggerNestKnotCelebration(heroLogo, true));

    const brandLogo = document.getElementById("nestknot-brand-logo");
    brandLogo?.addEventListener("click", () => triggerNestKnotCelebration(brandLogo, false));
}

// ============================================================================
// 3. INTERACTIVE SPATIAL WINDOW HANDLE BAR (WIDTH • MINIMIZE • QUICK BACKDROP)
// ============================================================================

function getPreferredWindowWide() {
    if (typeof state.userPrefs.windowWide === "boolean") {
        return state.userPrefs.windowWide;
    }
    try {
        return localStorage.getItem("nestknot_window_wide") === "true";
    } catch (_) {
        return false;
    }
}

function syncWindowWidthUI() {
    const winEl = document.getElementById("spatial-main-window");
    const grabPill = document.getElementById("window-grab-pill");
    const isWide = getPreferredWindowWide();

    winEl?.classList.toggle("window-wide", isWide);
    if (grabPill) {
        grabPill.classList.toggle("is-wide", isWide);
        grabPill.title = isWide
            ? "Switch to Compact window width (1220px)"
            : "Switch to Wide window width (1560px)";
    }
}

function setWindowMinimized(minimized) {
    const mainApp = document.getElementById("main-app");
    const barControls = document.getElementById("window-bar-controls");
    const restoreBar = document.getElementById("window-restore-bar");
    if (!mainApp) return;

    isWindowMinimized = Boolean(minimized);
    mainApp.classList.toggle("window-minimized", isWindowMinimized);

    if (barControls) {
        barControls.classList.toggle("hidden", isWindowMinimized);
        barControls.classList.toggle("flex", !isWindowMinimized);
    }
    if (restoreBar) {
        restoreBar.classList.toggle("hidden", !isWindowMinimized);
        restoreBar.classList.toggle("flex", isWindowMinimized);
    }
}

async function cycleSpatialEnvironment() {
    const savedBgs = getSavedCustomBackdrops();
    const hasCustomPhoto = savedBgs.length > 0;
    const cycleList = SPATIAL_ENVIRONMENTS.filter((e) => e.id !== "custom" || hasCustomPhoto);
    if (cycleList.length === 0) return;

    const currentId = state.userPrefs.environment || "living-room";
    const curIdx = cycleList.findIndex((e) => e.id === currentId);
    const nextEnv = cycleList[(curIdx + 1) % cycleList.length];

    const patch = {
        environment: nextEnv.id,
        mode: nextEnv.suggestedMode || state.userPrefs.mode
    };
    if (nextEnv.id === "custom" && !(state.userPrefs.customBgUrl || "").trim() && savedBgs[0]) {
        patch.customBgUrl = savedBgs[0];
    }

    await saveUserPrefs(patch);
    showToast(`Backdrop: ${nextEnv.name}`, "info");
}

function setupSpatialWindowBar() {
    document.getElementById("window-grab-pill")?.addEventListener("click", async () => {
        const nextWide = !getPreferredWindowWide();
        try {
            localStorage.setItem("nestknot_window_wide", String(nextWide));
        } catch (_) {
            // Ignore storage restriction
        }
        state.userPrefs.windowWide = nextWide;
        syncWindowWidthUI();
        await saveUserPrefs({ windowWide: nextWide });
        showToast(nextWide ? "Expanded to Wide spatial view" : "Switched to Compact spatial view", "info");
    });

    document.getElementById("window-minimize-btn")?.addEventListener("click", () => {
        setWindowMinimized(true);
        showToast("Backdrop view active — click Restore NestKnot or press Esc to return", "info");
    });

    document.getElementById("window-restore-btn")?.addEventListener("click", () => {
        setWindowMinimized(false);
    });

    document.getElementById("window-env-cycle-btn")?.addEventListener("click", () => {
        cycleSpatialEnvironment();
    });
    document.getElementById("window-restore-env-btn")?.addEventListener("click", () => {
        cycleSpatialEnvironment();
    });
}

// ============================================================================
// 4. PINNED LEFT ORB RAIL, MOBILE DOCK & COMBINED WORKSPACE SWITCHER
// ============================================================================

function setupSidebarAndNav() {
    const sidebar = document.getElementById("app-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");

    document.getElementById("brand-home-btn")?.addEventListener("click", () => goToView("home"));

    document.getElementById("mobile-menu-btn")?.addEventListener("click", () => {
        sidebar?.classList.add("mobile-open");
        backdrop?.classList.remove("hidden");
    });

    document.getElementById("mobile-sidebar-close-btn")?.addEventListener("click", closeMobileSidebar);
    backdrop?.addEventListener("click", closeMobileSidebar);

    document.querySelectorAll("#sidebar-nav .nav-item").forEach((btn) => {
        btn.addEventListener("click", () => {
            btn.blur();
            goToView(btn.dataset.view);
        });
    });

    document.querySelectorAll("#mobile-bottom-nav .mobile-nav-item").forEach((btn) => {
        btn.addEventListener("click", () => goToView(btn.dataset.view));
    });

    document.getElementById("customize-nav-btn")?.addEventListener("click", (e) => {
        e.currentTarget.blur();
        closeMobileSidebar();
        openCustomizeNavModal();
    });

    document.getElementById("household-settings-btn")?.addEventListener("click", (e) => {
        e.currentTarget.blur();
        closeMobileSidebar();
        openHouseholdSettingsModal();
    });
}

function closeMobileSidebar() {
    document.getElementById("app-sidebar")?.classList.remove("mobile-open");
    document.getElementById("sidebar-backdrop")?.classList.add("hidden");
}

export function syncNavigationUI() {
    const hiddenSet = new Set(state.userPrefs.hiddenNavModules || []);
    document.querySelectorAll("#sidebar-nav .nav-item").forEach((btn) => {
        const view = btn.dataset.view;
        btn.classList.toggle("active", view === state.activeView);
        btn.classList.toggle("hidden", view !== "home" && hiddenSet.has(view));
    });

    document.querySelectorAll("#mobile-bottom-nav .mobile-nav-item").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.view === state.activeView);
    });
}

function syncHouseholdHeader() {
    const nameEl = document.getElementById("sidebar-household-name");
    if (nameEl) {
        nameEl.textContent = state.household?.name || "My Household";
    }
    const roleEl = document.getElementById("user-menu-role");
    if (roleEl && state.user) {
        const roleLabel = (state.currentRole || "owner").replace(/^\w/, (c) => c.toUpperCase());
        const isOnline = navigator.onLine !== false;
        const statusLabel = !isOnline
            ? (offlineCacheEnabled ? "Offline • Local Save" : "Offline")
            : (state.user.isAnonymous ? "Guest Session" : "Synced");
        roleEl.textContent = `${roleLabel} • ${statusLabel}`;
    }
}

function syncUserAvatarBadge() {
    const badge = document.getElementById("user-avatar-badge");
    const nameLabel = document.getElementById("user-name");
    const activePill = document.getElementById("workspace-active-pill");
    const activeId = state.activeProfileId || "all";
    const activeProfile = activeId === "all" ? null : getProfileById(activeId);

    if (badge) {
        if (activeProfile) {
            badge.innerHTML = renderAnimatedAvatar(activeProfile.avatar, {
                size: "sm",
                photoUrl: activeProfile.photoUrl || "",
                name: activeProfile.name,
                interactive: false,
                className: "!border-0 !shadow-none"
            });
        } else {
            badge.innerHTML = `<span class="workspace-all-orb !w-full !h-full !border-0 !shadow-none" title="All Household">${renderKawaiiIcon("home", { size: "sm", animate: false })}</span>`;
        }
    }

    const displayLabel = activeProfile ? activeProfile.name : "All Household";
    if (nameLabel) nameLabel.textContent = displayLabel;
    if (activePill) activePill.textContent = displayLabel;
}

export function syncProfileDropdown() {
    const listEl = document.getElementById("profile-workspace-list");
    const activeId = state.activeProfileId || "all";
    const canSwitch = canSwitchWorkspace();
    const linked = getLinkedProfileForUser();

    if (listEl) {
        if (!canSwitch && linked) {
            listEl.innerHTML = `
                <div class="workspace-switch-item active cursor-default">
                    <span class="flex items-center gap-2.5 min-w-0">
                        ${renderAnimatedAvatar(linked.avatar, {
                            size: "sm",
                            photoUrl: linked.photoUrl || "",
                            name: linked.name,
                            interactive: false
                        })}
                        <span class="truncate">${escapeHtml(linked.name)}</span>
                    </span>
                    <span class="text-[10px] font-extrabold opacity-80">🔒 Assigned</span>
                </div>
            `;
        } else {
            const isAll = activeId === "all";
            const rows = [`
                <button type="button" data-workspace-pick="all" class="workspace-switch-item ${isAll ? "active" : ""}">
                    <span class="flex items-center gap-2.5 min-w-0">
                        <span class="workspace-all-orb">${renderKawaiiIcon("home", { size: "xs", animate: false })}</span>
                        <span class="truncate">All Household</span>
                    </span>
                    ${isAll ? `<span class="text-xs font-extrabold">✓</span>` : ""}
                </button>
            `];

            state.profiles.forEach((p) => {
                const selected = activeId === p.id;
                const isMine = Boolean(state.userId && p.linkedUid === state.userId);
                rows.push(`
                    <button type="button" data-workspace-pick="${escapeHtml(p.id)}" class="workspace-switch-item ${selected ? "active" : ""}">
                        <span class="flex items-center gap-2.5 min-w-0">
                            ${renderAnimatedAvatar(p.avatar, {
                                size: "sm",
                                photoUrl: p.photoUrl || "",
                                name: p.name,
                                interactive: false
                            })}
                            <span class="truncate">${escapeHtml(p.name)}${isMine ? " (You)" : ""}</span>
                        </span>
                        ${selected ? `<span class="text-xs font-extrabold">✓</span>` : ""}
                    </button>
                `);
            });

            listEl.innerHTML = rows.join("");

            listEl.querySelectorAll("[data-workspace-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const pickedId = btn.dataset.workspacePick || "all";
                    setActiveProfile(pickedId);
                    document.getElementById("user-menu-dropdown")?.classList.add("hidden");
                    const prof = pickedId === "all" ? null : getProfileById(pickedId);
                    showToast(prof ? `Viewing workspace for ${prof.name}` : "Viewing full household", "info");
                });
            });
        }
    }

    const legacySelect = document.getElementById("global-profile-select");
    if (legacySelect) {
        const options = [`<option value="all">All Household</option>`];
        state.profiles.forEach((p) => {
            options.push(`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`);
        });
        legacySelect.innerHTML = options.join("");
        legacySelect.value = activeId;
        legacySelect.disabled = !canSwitch;
    }

    syncUserAvatarBadge();
}

export function renderProfileSelectOptions(selectedId = "all", includeAll = true) {
    const opts = [];
    if (includeAll) {
        opts.push(`<option value="all" ${selectedId === "all" ? "selected" : ""}>All Household / Shared</option>`);
    }
    state.profiles.forEach((p) => {
        opts.push(`<option value="${escapeHtml(p.id)}" ${selectedId === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`);
    });
    return opts.join("");
}

// ============================================================================
// 5. TOPBAR CONTROLS, LIVE CLOCK & ENVIRONMENT TOOLTIP SYNC
// ============================================================================

function setupTopbarControls() {
    document.getElementById("global-profile-select")?.addEventListener("change", (e) => {
        setActiveProfile(e.target.value);
        const prof = getProfileById(e.target.value);
        showToast(prof ? `Viewing workspace for ${prof.name}` : "Viewing full household", "info");
    });

    document.getElementById("quick-add-fab")?.addEventListener("click", () => openQuickAddModal("task"));
    document.getElementById("inbox-btn")?.addEventListener("click", openLifeInboxDrawer);
    document.getElementById("notification-bell-btn")?.addEventListener("click", openNotificationsDrawer);
    document.getElementById("theme-picker-btn")?.addEventListener("click", openAppearanceModal);

    const menuBtn = document.getElementById("user-menu-btn");
    const dropdown = document.getElementById("user-menu-dropdown");

    menuBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        dropdown?.classList.toggle("hidden");
    });

    document.addEventListener("click", (e) => {
        if (dropdown && !dropdown.contains(e.target) && !menuBtn?.contains(e.target)) {
            dropdown.classList.add("hidden");
        }
    });

    document.getElementById("menu-household-btn")?.addEventListener("click", () => {
        dropdown?.classList.add("hidden");
        openHouseholdSettingsModal();
    });

    document.getElementById("menu-appearance-btn")?.addEventListener("click", () => {
        dropdown?.classList.add("hidden");
        openAppearanceModal();
    });
}

function startLiveClock() {
    if (clockInterval) clearInterval(clockInterval);
    const tick = () => {
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });
        const topEl = document.getElementById("topbar-clock-time");
        if (topEl) topEl.textContent = timeStr;

        const heroClock = document.getElementById("hero-live-clock");
        if (heroClock) heroClock.textContent = timeStr;

        const heroGreeting = document.getElementById("hero-greeting-text");
        if (heroGreeting) {
            const hr = now.getHours();
            const greeting = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : hr < 21 ? "Good evening" : "Good night";
            const name = heroGreeting.dataset.userName || "";
            heroGreeting.textContent = name ? `${greeting}, ${name}` : greeting;
        }
    };
    tick();
    clockInterval = setInterval(tick, 1000);
}

function syncAppearanceIcon() {
    const env = SPATIAL_ENVIRONMENTS.find((e) => e.id === state.userPrefs.environment) || SPATIAL_ENVIRONMENTS[0];
    const envName = env?.name || "Living Room";

    const topBtn = document.getElementById("theme-picker-btn");
    if (topBtn) topBtn.title = `Environment: ${envName} — Click to customize`;

    const barEnvBtn = document.getElementById("window-env-cycle-btn");
    if (barEnvBtn) barEnvBtn.title = `Backdrop: ${envName} — Click to switch`;

    const restoreName = document.getElementById("window-restore-env-name");
    if (restoreName) restoreName.textContent = envName;
}

// ============================================================================
// 6. UNIVERSAL SEARCH (DESKTOP POPOVER + CTRL+K + MOBILE MODAL + NESTVACA JUMPS)
// ============================================================================

function setupUniversalSearch() {
    const input = document.getElementById("universal-search-input");
    const resultsBox = document.getElementById("universal-search-results");

    const navigateSearchPick = (item) => {
        if (item.view === "nestvaca") {
            openNestVacaDeepLink(
                item.nestvacaDeepLink || {
                    tripId: item.itemId || "",
                    tab: item.subtab || "dashboard",
                    date: item.date || ""
                }
            );
            return;
        }

        let view = item.view;
        let subtab = item.subtab || "";
        if (view === "more") {
            if (subtab === "vehicle") {
                view = "household";
                subtab = "vehicle";
            } else {
                view = "home";
                subtab = "";
            }
        }
        if (view === "calendar" && item.itemId) {
            const rem = (state.reminders || []).find((r) => r.id === item.itemId);
            if (rem && CELEBRATION_TYPE_IDS.has(rem.type)) {
                subtab = "celebrations";
            }
        }
        setPendingDeepLink({
            view,
            subtab,
            itemId: item.itemId || "",
            date: item.date || "",
            kind: item.kind || ""
        });
        goToView(view);
    };

    const renderResultsInto = (container, queryText, onPick) => {
        const results = runUniversalSearch(queryText);
        if (!queryText || queryText.trim().length < 2) {
            container.innerHTML = `<p class="text-xs muted-text text-center py-4">Type at least 2 characters to search across NestKnot &amp; NestVaca.</p>`;
            return;
        }
        if (results.length === 0) {
            container.innerHTML = `<p class="text-xs muted-text text-center py-4">No matches found for "${escapeHtml(queryText)}".</p>`;
            return;
        }
        container.innerHTML = results.map((r, idx) => `
            <button type="button" data-search-idx="${idx}" class="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-white/20 transition-colors">
                <span class="flex-shrink-0">
                    ${r.view === "nestvaca"
                        ? `<span class="w-6 h-6 inline-flex items-center justify-center text-base leading-none">${escapeHtml(r.icon || "✈️")}</span>`
                        : renderKawaiiIcon(r.view === "more" ? "household" : (r.view || "sparkles"), { size: "sm", animate: false })}
                </span>
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold truncate">${escapeHtml(r.title)}</p>
                    <p class="text-xs muted-text truncate">${escapeHtml(r.subtitle || "")}</p>
                </div>
                <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(r.badge)}</span>
            </button>
        `).join("");

        container.querySelectorAll("[data-search-idx]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const chosen = results[Number(btn.dataset.searchIdx)];
                if (chosen) onPick(chosen);
            });
        });
    };

    if (input && resultsBox) {
        input.addEventListener("input", () => {
            const val = input.value;
            if (val.trim().length < 2) {
                resultsBox.classList.add("hidden");
                return;
            }
            renderResultsInto(resultsBox, val, (item) => {
                resultsBox.classList.add("hidden");
                input.value = "";
                navigateSearchPick(item);
            });
            resultsBox.classList.remove("hidden");
        });

        document.addEventListener("click", (e) => {
            if (!resultsBox.contains(e.target) && e.target !== input) {
                resultsBox.classList.add("hidden");
            }
        });
    }

    document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            if (activeAppSuite === "nestvaca") return;
            e.preventDefault();
            if (isWindowMinimized) setWindowMinimized(false);
            if (input && window.innerWidth >= 640) {
                input.focus();
            } else {
                openMobileSearchModal(renderResultsInto, navigateSearchPick);
            }
        }
        if (e.key === "Escape") {
            if (activeConfirmResolve) {
                closeConfirmDeleteModal(false);
                return;
            }
            if (isWindowMinimized) {
                setWindowMinimized(false);
                return;
            }
            closeModal();
            closeDrawer();
            resultsBox?.classList.add("hidden");
        }
    });

    document.getElementById("mobile-search-btn")?.addEventListener("click", () => {
        openMobileSearchModal(renderResultsInto, navigateSearchPick);
    });
}

function openMobileSearchModal(renderResultsInto, navigateSearchPick) {
    openModal("🔍 Universal Search", `
        <div class="space-y-3">
            <input type="search" id="mobile-search-input" class="app-input w-full px-4 py-2.5 rounded-full text-sm" placeholder="Search tasks, trips, people, recipes, bills, notes..." autofocus>
            <div id="mobile-search-list" class="max-h-80 overflow-y-auto custom-scroll space-y-1">
                <p class="text-xs muted-text text-center py-4">Type at least 2 characters to search across NestKnot &amp; NestVaca.</p>
            </div>
        </div>
    `, {
        onMount: (bodyEl) => {
            const inp = bodyEl.querySelector("#mobile-search-input");
            const list = bodyEl.querySelector("#mobile-search-list");
            inp?.focus();
            inp?.addEventListener("input", () => {
                renderResultsInto(list, inp.value, (item) => {
                    closeModal();
                    navigateSearchPick(item);
                });
            });
        }
    });
}

// ============================================================================
// 7. CUTE KAWAII YES / NO DELETE CONFIRMATION MODAL (GLOBAL)
// ============================================================================

function setupConfirmDeleteModal() {
    const modal = document.getElementById("confirm-delete-modal");
    const stage = document.getElementById("confirm-delete-stage");
    const noBtn = document.getElementById("confirm-delete-no-btn");
    const yesBtn = document.getElementById("confirm-delete-yes-btn");
    if (!modal || !stage || !noBtn || !yesBtn) return;

    const setMood = (mood) => {
        stage.classList.toggle("is-keep", mood === "keep");
        stage.classList.toggle("is-delete", mood === "delete");
    };

    noBtn.addEventListener("mouseenter", () => setMood("keep"));
    noBtn.addEventListener("focus", () => setMood("keep"));
    noBtn.addEventListener("mouseleave", () => setMood("default"));
    noBtn.addEventListener("blur", () => setMood("default"));

    yesBtn.addEventListener("mouseenter", () => setMood("delete"));
    yesBtn.addEventListener("focus", () => setMood("delete"));
    yesBtn.addEventListener("mouseleave", () => setMood("default"));
    yesBtn.addEventListener("blur", () => setMood("default"));

    noBtn.addEventListener("click", (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        closeConfirmDeleteModal(false);
    });

    yesBtn.addEventListener("click", () => {
        closeConfirmDeleteModal(true);
    });

    modal.addEventListener("click", (e) => {
        if (e.target.id === "confirm-delete-modal") {
            closeConfirmDeleteModal(false);
        }
    });
}

function closeConfirmDeleteModal(confirmed) {
    const modal = document.getElementById("confirm-delete-modal");
    const stage = document.getElementById("confirm-delete-stage");
    const resolver = activeConfirmResolve;
    activeConfirmResolve = null;

    stage?.classList.remove("is-keep", "is-delete");
    if (modal && !modal.classList.contains("hidden")) {
        modal.classList.remove("active");
        setTimeout(() => modal.classList.add("hidden"), 230);
    }

    if (typeof resolver === "function") {
        resolver(Boolean(confirmed));
    }
}

export function confirmDeleteModal({
    title = "Say bye-bye?",
    itemName = "",
    message = "",
    confirmLabel = "Yes, Delete",
    cancelLabel = "No, Keep It!"
} = {}) {
    const modal = document.getElementById("confirm-delete-modal");
    const stage = document.getElementById("confirm-delete-stage");
    const buddyEl = document.getElementById("confirm-delete-buddy");
    const titleEl = document.getElementById("confirm-delete-title");
    const msgEl = document.getElementById("confirm-delete-message");
    const noBtn = document.getElementById("confirm-delete-no-btn");
    const yesBtn = document.getElementById("confirm-delete-yes-btn");

    if (!modal || !stage || !buddyEl || !titleEl || !msgEl) {
        return Promise.resolve(window.confirm(message || `Delete "${itemName || "this item"}"?`));
    }

    if (activeConfirmResolve) {
        activeConfirmResolve(false);
        activeConfirmResolve = null;
    }

    stage.classList.remove("is-keep", "is-delete");
    buddyEl.innerHTML = renderKawaiiDeleteBuddy();
    titleEl.textContent = title;

    if (message) {
        msgEl.innerHTML = itemName
            ? `<strong>"${escapeHtml(itemName)}"</strong> — ${escapeHtml(message)}`
            : escapeHtml(message);
    } else if (itemName) {
        msgEl.innerHTML = `Are you sure you want to delete <strong>"${escapeHtml(itemName)}"</strong>? It'll fly away forever!`;
    } else {
        msgEl.textContent = "Are you sure you want to delete this item? It'll fly away forever!";
    }

    if (noBtn) noBtn.innerHTML = `<span>💖</span><span>${escapeHtml(cancelLabel)}</span>`;
    if (yesBtn) yesBtn.innerHTML = `<span>🗑️</span><span>${escapeHtml(confirmLabel)}</span>`;

    modal.classList.remove("hidden");
    requestAnimationFrame(() => modal.classList.add("active"));

    return new Promise((resolve) => {
        activeConfirmResolve = resolve;
    });
}

// ============================================================================
// 8. REUSABLE SPATIAL MODAL, DRAWER, TOAST & SPARKLE APIs
// ============================================================================

function setupModalsAndDrawer() {
    document.getElementById("dynamic-modal-close")?.addEventListener("click", closeModal);
    document.getElementById("dynamic-modal")?.addEventListener("click", (e) => {
        if (e.target.id === "dynamic-modal") closeModal();
    });

    document.getElementById("side-drawer-close")?.addEventListener("click", closeDrawer);
    document.getElementById("side-drawer-backdrop")?.addEventListener("click", closeDrawer);
}

export function openModal(title, bodyHtml, { maxWidth = "max-w-lg", onMount = null } = {}) {
    const modal = document.getElementById("dynamic-modal");
    const panel = document.getElementById("dynamic-modal-panel");
    const titleEl = document.getElementById("dynamic-modal-title");
    const bodyEl = document.getElementById("dynamic-modal-body");
    if (!modal || !panel || !titleEl || !bodyEl) return;

    panel.className = `modal-panel spatial-modal-glass rounded-[30px] w-full ${maxWidth} max-h-[88vh] flex flex-col overflow-hidden`;
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    hydrateKawaiiIcons(bodyEl);

    modal.classList.remove("hidden");
    requestAnimationFrame(() => modal.classList.add("active"));

    if (typeof onMount === "function") {
        onMount(bodyEl);
    }
}

export function closeModal() {
    const modal = document.getElementById("dynamic-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.remove("active");
    setTimeout(() => modal.classList.add("hidden"), 250);
}

export function openDrawer(title, bodyHtml, { actionsHtml = "", mode = null, onMount = null } = {}) {
    const drawer = document.getElementById("side-drawer");
    const backdrop = document.getElementById("side-drawer-backdrop");
    const titleEl = document.getElementById("side-drawer-title");
    const actionsEl = document.getElementById("side-drawer-actions");
    const bodyEl = document.getElementById("side-drawer-body");
    if (!drawer || !backdrop || !titleEl || !bodyEl) return;

    currentDrawerMode = mode;
    titleEl.textContent = title;
    if (actionsEl) actionsEl.innerHTML = actionsHtml;
    bodyEl.innerHTML = bodyHtml;
    hydrateKawaiiIcons(bodyEl);

    backdrop.classList.remove("hidden");
    requestAnimationFrame(() => drawer.classList.add("open"));

    if (typeof onMount === "function") {
        onMount(bodyEl);
    }
}

export function closeDrawer() {
    const drawer = document.getElementById("side-drawer");
    const backdrop = document.getElementById("side-drawer-backdrop");
    currentDrawerMode = null;
    drawer?.classList.remove("open");
    setTimeout(() => backdrop?.classList.add("hidden"), 270);
}

export function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const iconMap = { success: "sparkles", error: "bell", warning: "bell", info: "sparkles" };
    const toast = document.createElement("div");
    toast.className = "toast-item";
    toast.innerHTML = `${renderKawaiiIcon(iconMap[type] || "sparkles", { size: "xs", animate: false })}<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px) scale(0.95)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => toast.remove(), 260);
    }, 3200);
}

export function createSparkleAnimation(x, y) {
    const container = document.getElementById("sparkle-container");
    if (!container) return;
    for (let i = 0; i < 8; i++) {
        const sp = document.createElement("div");
        sp.className = "sparkle";
        const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
        const radius = 14 + Math.random() * 28;
        sp.style.left = `${x + Math.cos(angle) * radius}px`;
        sp.style.top = `${y + Math.sin(angle) * radius}px`;
        container.appendChild(sp);
        setTimeout(() => sp.remove(), 900);
    }
}

// ============================================================================
// 9. UNIVERSAL QUICK ADD MODAL (CELEBRATIONS + HOME/CAR + SCHOOL + WORK)
// ============================================================================

const QUICK_ADD_TYPES = [
    { id: "task",        label: "Task",           kwIcon: "my-day" },
    { id: "appointment", label: "Appointment",    kwIcon: "appointment" },
    { id: "celebration", label: "🎉 Celebration", kwIcon: "sparkles" },
    { id: "reminder",    label: "Reminder",       kwIcon: "bell" },
    { id: "inbox",       label: "Life Inbox",     kwIcon: "inbox" },
    { id: "expense",     label: "Expense",        kwIcon: "money" },
    { id: "income",      label: "Income",         kwIcon: "sparkles" },
    { id: "grocery",     label: "Shopping",       kwIcon: "meals" },
    { id: "home_item",   label: "🏡 Home / Car",  kwIcon: "household" },
    { id: "homework",    label: "School / HW",    kwIcon: "school" },
    { id: "work_item",   label: "Work / Time",    kwIcon: "work" },
    { id: "note",        label: "Note / Doc",     kwIcon: "notes" }
];

export function openQuickAddModal(initialType = "task") {
    let selectedType = QUICK_ADD_TYPES.some((t) => t.id === initialType) ? initialType : "task";
    const today = getTodayISO();

    // Local Celebration Quick Add picker state
    let qaCelTheme = "rose_gold";
    let qaCelThemeManuallyPicked = false;
    const qaCelHonorees = new Set(
        state.activeProfileId && state.activeProfileId !== "all" ? [state.activeProfileId] : []
    );

    const buildFormFields = (type) => {
        const profileSelect = `
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">For Person</label>
                <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    ${renderProfileSelectOptions(state.activeProfileId, true)}
                </select>
            </div>
        `;

        if (type === "task" || type === "appointment") {
            const isAppt = type === "appointment";
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">${isAppt ? "Appointment Title" : "Task Title"}</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isAppt ? "e.g., Well-Baby Checkup with Dr. Lee" : "e.g., Pay electricity bill"}">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${today}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Time</label>
                        <input type="time" name="time" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                        <select name="category" id="qa-task-category-select" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            ${TASK_CATEGORIES.map((c) => `<option value="${c.id}" ${(isAppt && c.id === "Appointment") ? "selected" : ""}>${c.icon} ${c.id}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Priority</label>
                        <select name="priority" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            <option value="low">Low</option>
                            <option value="medium" selected>Medium</option>
                            <option value="high">High</option>
                        </select>
                    </div>
                </div>
                ${profileSelect}
                <div id="qa-appt-fields-wrap" class="${isAppt ? "" : "hidden"}">
                    ${renderAppointmentFormFields(null, { prefix: "qa_appt" })}
                </div>
            `;
        }

        if (type === "celebration") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Celebration Title *</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold" placeholder="e.g., Our Wedding Anniversary, Baby's Birthday, Family Reunion">
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Occasion Type</label>
                        <select name="celType" id="qa-cel-type-select" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                            ${CELEBRATION_CATEGORIES.map((cat) => `<option value="${cat.id}">${cat.icon} ${escapeHtml(cat.label)}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Original / Event Date * (Year calculates milestone)</label>
                        <input type="date" name="date" value="${today}" required class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-2.5">
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Time (Opt.)</label>
                        <input type="time" name="time" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Repeat</label>
                        <select name="recurring" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs font-semibold">
                            <option value="yearly" selected>Every Year</option>
                            <option value="once">One-Time</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold mb-1 muted-text">Budget ($)</label>
                        <input type="number" min="0" step="5" name="budget" class="app-input w-full px-2.5 py-2 rounded-2xl text-xs" placeholder="Optional">
                    </div>
                </div>

                ${(state.profiles || []).length > 0 ? `
                    <div class="space-y-1.5">
                        <p class="text-[11px] font-semibold muted-text">Who Are We Celebrating? (Pick 1 or More)</p>
                        <div class="flex flex-wrap gap-1.5">
                            ${state.profiles.map((p) => `
                                <button type="button" data-qa-cel-honoree="${escapeHtml(p.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${qaCelHonorees.has(p.id) ? "bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200" : "subtle-card"}">
                                    ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                    <span>${escapeHtml(p.name)}</span>
                                </button>
                            `).join("")}
                        </div>
                    </div>
                ` : ""}

                <div class="space-y-1.5">
                    <p class="text-[11px] font-semibold muted-text">Celebration Theme</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${CELEBRATION_THEMES.map((t) => `
                            <button type="button" data-qa-cel-theme="${t.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${qaCelTheme === t.id ? "text-white ring-2 ring-teal-400" : "btn-secondary"}" style="${qaCelTheme === t.id ? `background:${t.bgCss};` : ""}">
                                ${t.icon} ${escapeHtml(t.label.split(" ")[0])}
                            </button>
                        `).join("")}
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input name="venue" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Venue / Restaurant (optional)">
                    <input name="customMessage" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Card greeting note (optional)">
                </div>
            `;
        }

        if (type === "reminder") {
            const adminRemTypes = REMINDER_TYPES.filter((r) => !CELEBRATION_TYPE_IDS.has(r.id));
            return `
                <div class="subtle-card px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px]">
                    <span class="muted-text">Adding a Birthday, Anniversary, or Family Event?</span>
                    <button type="button" id="qa-switch-to-cel" class="font-extrabold text-pink-600 dark:text-pink-300 hover:underline cursor-pointer">🎉 Use Celebration →</button>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Reminder Title</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Passport Renewal, Car Registration, Rent">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Type</label>
                        <select name="remType" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            ${adminRemTypes.map((r) => `<option value="${r.id}">${r.icon} ${r.label}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${today}" required class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Repeat</label>
                        <select name="recurring" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            <option value="once">One-Time</option>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                        </select>
                    </div>
                    ${profileSelect}
                </div>
            `;
        }

        if (type === "home_item") {
            return `
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Home / Vehicle Type</label>
                        <select name="homeRecordType" id="qa-home-type-select" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                            <option value="chore">🧹 Chore / Cleaning</option>
                            <option value="vehicle">🚗 Vehicle Maintenance</option>
                            <option value="maintenance">🔧 Home Maintenance</option>
                            <option value="project">🏡 Home Project</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Due / Service Date</label>
                        <input type="date" name="dueDate" value="${today}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Title *</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Vacuum living room, Oil Change, Replace HVAC Filter">
                </div>
                <div id="qa-home-vehicle-fields" class="hidden grid grid-cols-2 gap-3">
                    <input name="vehicleName" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Vehicle (e.g., 2024 Honda CR-V)">
                    <input name="mileage" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Mileage (e.g., 32,500)">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <input name="vendor" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Room / Shop / Vendor (optional)">
                    <input type="number" step="0.01" min="0" name="cost" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Est. Cost / Budget ($)">
                </div>
                ${profileSelect}
            `;
        }

        if (type === "expense" || type === "income") {
            const isInc = type === "income";
            const defaultCat = isInc
                ? "Income / Salary"
                : (FINANCE_CATEGORIES.find((c) => c !== "Income / Salary") || "Housing & Rent");
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Description</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isInc ? "e.g., Paycheck, Freelance Project, Allowance" : "e.g., Weekly Groceries"}">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Amount ($)</label>
                        <input type="number" step="0.01" min="0.01" name="amount" required class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="${isInc ? "500.00" : "45.00"}">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${today}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                        <select name="category" id="qa-fin-cat-select" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            ${renderQuickFinanceCategoryOptions(defaultCat, { excludeIncome: !isInc })}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Scope</label>
                        <select name="scope" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            <option value="household">Shared Household</option>
                            <option value="personal">Strictly Private (Only Me)</option>
                        </select>
                    </div>
                </div>
                <div id="qa-fin-custom-cat-wrap" class="hidden">
                    <label class="block text-xs font-semibold mb-1 muted-text">Custom Category Name (Auto-Saves to Expense &amp; Income)</label>
                    <input name="customCategory" id="qa-fin-custom-cat-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="${isInc ? "e.g., Side Hustle, Bonus, Gift (leave blank for Other)" : "e.g., Baby Gear, Coffee, Home Decor (leave blank for Other)"}">
                </div>
            `;
        }

        if (type === "grocery") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Shopping / Grocery Item</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Organic Milk, Strawberries, Dish Soap">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                        <select name="category" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            <option value="Produce">Produce</option>
                            <option value="Dairy & Eggs">Dairy &amp; Eggs</option>
                            <option value="Protein">Meat &amp; Protein</option>
                            <option value="Bakery">Bakery &amp; Bread</option>
                            <option value="Pantry">Pantry &amp; Grains</option>
                            <option value="Frozen">Frozen</option>
                            <option value="Snacks">Snacks &amp; Treats</option>
                            <option value="Beverages">Beverages</option>
                            <option value="Household">Household</option>
                            <option value="Baby & Kids">Baby &amp; Kids</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Quantity</label>
                        <input type="number" name="quantity" value="1" min="1" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Kawaii Product Icon (Auto-Matched or Tap to Pick)</label>
                    ${renderProductIconPicker("broccoli", { inputName: "productIcon" })}
                </div>
            `;
        }

        if (type === "homework") {
            return `
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">School Item Type</label>
                        <select name="schoolKind" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                            <option value="homework">📚 Homework / Task</option>
                            <option value="exam">📝 Exam / Quiz</option>
                            <option value="project">🌟 Project / Paper</option>
                            <option value="skill">🧸 Play / Activity</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Due Date</label>
                        <input type="date" name="dueDate" value="${today}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Title</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Chapter 4 Math Worksheet, Science Lab">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Subject / Course</label>
                        <input name="subject" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., Math, Biology">
                    </div>
                    ${profileSelect}
                </div>
            `;
        }

        if (type === "work_item") {
            const availBoards = Array.isArray(state.workBoards) ? state.workBoards : [];
            const defaultBoard = availBoards.find((b) => Array.isArray(b.memberUids) && b.memberUids.length > 1) || availBoards[0] || null;
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Work Entry Type (🔒 Private by Default)</label>
                    <select name="workEntryKind" id="qa-work-kind-select" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                        <option value="work_deadline">💼 Work Deadline (Syncs to My Day &amp; Calendar)</option>
                        <option value="time_tracker">⏱️ Quick Time Log (Private to Your Timesheet)</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Title / Session Name</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Submit permit drawings, Client Review">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Client / Project (Optional)</label>
                        <input name="client" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., Internal, Client A">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="dueDate" value="${today}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                    </div>
                </div>
                <div id="qa-work-time-fields" class="hidden space-y-2.5">
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold mb-1 muted-text">Duration (Minutes)</label>
                            <input type="number" name="durationMins" min="1" value="60" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1 muted-text">Phase</label>
                            <select name="timeCategory" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                                <option value="Work">💼 Work</option>
                                <option value="Client Call">📞 Client Call</option>
                                <option value="Design / Build">🛠️ Design / Build</option>
                                <option value="Admin">🗂️ Admin</option>
                                <option value="Deep Focus">🎧 Deep Focus</option>
                            </select>
                        </div>
                    </div>
                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input type="checkbox" name="billable" class="app-checkbox" checked>
                        <span>Billable / Tracked Time</span>
                    </label>
                </div>
                ${availBoards.length > 0 ? `
                    <div id="qa-work-share-box" class="subtle-card p-3 rounded-2xl space-y-2">
                        <label class="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
                            <span class="flex items-center gap-2">
                                <input type="checkbox" id="qa-work-share-cb" name="shareWithTeam" class="app-checkbox">
                                <span>👥 Share deadline with a Board's invited team</span>
                            </span>
                            <span class="text-[10px] font-bold muted-text">Optional</span>
                        </label>
                        <div id="qa-work-share-board-wrap" class="hidden pt-1">
                            <select name="sharedBoardId" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-semibold">
                                ${availBoards.map((b) => {
                                    const cnt = Array.isArray(b.memberUids) ? b.memberUids.length : 1;
                                    return `<option value="${escapeHtml(b.id)}" ${(defaultBoard && b.id === defaultBoard.id) ? "selected" : ""}>${cnt > 1 ? `👥 ${escapeHtml(b.name)} (${cnt} team)` : `🔒 ${escapeHtml(b.name)} (Only you)`}</option>`;
                                }).join("")}
                            </select>
                        </div>
                    </div>
                ` : `
                    <p class="text-[11px] muted-text">🔒 Saved strictly privately to your account (other family members cannot see it).</p>
                `}
            `;
        }

        if (type === "note") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Title</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Note or Document Title">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Content / Reference Link</label>
                    <textarea name="content" rows="3" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Write details or paste a document link..."></textarea>
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="isPrivate" class="app-checkbox">
                    <span>🔒 Keep strictly private (stored in my personal private vault)</span>
                </label>
            `;
        }

        return `
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Quick Capture (Organize Later in Life Inbox)</label>
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Call dentist next week, buy printer ink...">
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Notes (Optional)</label>
                <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Extra details..."></textarea>
            </div>
        `;
    };

    const bindDynamicFields = (fieldsEl, bodyEl) => {
        if (!fieldsEl) return;

        // Shortcut from Reminder -> Celebration tab
        fieldsEl.querySelector("#qa-switch-to-cel")?.addEventListener("click", () => {
            bodyEl.querySelector('[data-qa-type="celebration"]')?.click();
        });

        // Home / Car sub-type toggle
        const homeTypeSel = fieldsEl.querySelector("#qa-home-type-select");
        const homeVehWrap = fieldsEl.querySelector("#qa-home-vehicle-fields");
        homeTypeSel?.addEventListener("change", () => {
            homeVehWrap?.classList.toggle("hidden", homeTypeSel.value !== "vehicle");
        });

        // Celebration Type -> Auto-Suggest Matching Theme + Honoree & Theme Pills
        const syncCelThemeUI = () => {
            fieldsEl.querySelectorAll("[data-qa-cel-theme]").forEach((b) => {
                const t = CELEBRATION_THEMES.find((x) => x.id === b.dataset.qaCelTheme);
                const on = b.dataset.qaCelTheme === qaCelTheme;
                b.className = `px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${on ? "text-white ring-2 ring-teal-400" : "btn-secondary"}`;
                b.style.background = on && t ? t.bgCss : "";
            });
        };

        fieldsEl.querySelector("#qa-cel-type-select")?.addEventListener("change", (e) => {
            if (qaCelThemeManuallyPicked) return;
            qaCelTheme = getCelebrationCategoryMeta(e.target.value).defaultTheme;
            syncCelThemeUI();
        });

        fieldsEl.querySelectorAll("[data-qa-cel-theme]").forEach((btn) => {
            btn.addEventListener("click", () => {
                qaCelThemeManuallyPicked = true;
                qaCelTheme = btn.dataset.qaCelTheme || "rose_gold";
                syncCelThemeUI();
            });
        });

        fieldsEl.querySelectorAll("[data-qa-cel-honoree]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.dataset.qaCelHonoree;
                if (qaCelHonorees.has(id)) qaCelHonorees.delete(id);
                else qaCelHonorees.add(id);
                btn.className = `pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${qaCelHonorees.has(id) ? "bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200" : "subtle-card"}`;
            });
        });

        const catSel = fieldsEl.querySelector("#qa-task-category-select");
        const apptWrap = fieldsEl.querySelector("#qa-appt-fields-wrap");
        if (apptWrap) {
            bindAppointmentFormFields(apptWrap, { prefix: "qa_appt" });
        }
        catSel?.addEventListener("change", () => {
            const isApptCat = catSel.value === "Appointment";
            apptWrap?.classList.toggle("hidden", !isApptCat);
        });

        const workKindSel = fieldsEl.querySelector("#qa-work-kind-select");
        const workTimeWrap = fieldsEl.querySelector("#qa-work-time-fields");
        const workShareBox = fieldsEl.querySelector("#qa-work-share-box");
        const workShareCb = fieldsEl.querySelector("#qa-work-share-cb");
        const workShareBoardWrap = fieldsEl.querySelector("#qa-work-share-board-wrap");

        workKindSel?.addEventListener("change", () => {
            const isTime = workKindSel.value === "time_tracker";
            workTimeWrap?.classList.toggle("hidden", !isTime);
            workShareBox?.classList.toggle("hidden", isTime);
        });
        workShareCb?.addEventListener("change", () => {
            workShareBoardWrap?.classList.toggle("hidden", !workShareCb.checked);
        });

        const finCatSel = fieldsEl.querySelector("#qa-fin-cat-select");
        const finCustomWrap = fieldsEl.querySelector("#qa-fin-custom-cat-wrap");
        const finCustomInp = fieldsEl.querySelector("#qa-fin-custom-cat-input");
        if (finCatSel && finCustomWrap && finCustomInp) {
            const syncFinOther = (shouldFocus = false) => {
                const isOther = finCatSel.value === "Other";
                finCustomWrap.classList.toggle("hidden", !isOther);
                if (isOther && shouldFocus) {
                    setTimeout(() => finCustomInp.focus(), 20);
                } else if (!isOther) {
                    finCustomInp.value = "";
                }
            };
            finCatSel.addEventListener("change", () => syncFinOther(true));
            syncFinOther(false);
        }

        if (fieldsEl.querySelector(".product-icon-picker-wrap")) {
            bindProductIconPicker(fieldsEl, {
                nameInputSelector: 'input[name="title"]',
                categorySelectSelector: 'select[name="category"]'
            });
        }
    };

    openModal("✨ Quick Add", `
        <div class="space-y-4">
            <div id="qa-type-pills" class="flex flex-wrap gap-1.5">
                ${QUICK_ADD_TYPES.map((t) => `
                    <button type="button" data-qa-type="${t.id}" class="qa-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${t.id === selectedType ? "btn-primary" : "btn-secondary"}">
                        ${renderKawaiiIcon(t.kwIcon, { size: "xs", animate: false })}
                        <span>${t.label}</span>
                    </button>
                `).join("")}
            </div>
            <form id="quick-add-form" class="space-y-3.5">
                <div id="qa-fields" class="space-y-3">${buildFormFields(selectedType)}</div>
                <div class="flex gap-2.5 pt-2">
                    <button type="button" id="qa-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Item</button>
                </div>
            </form>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const fieldsEl = bodyEl.querySelector("#qa-fields");
            bindDynamicFields(fieldsEl, bodyEl);

            bodyEl.querySelectorAll(".qa-pill").forEach((pill) => {
                pill.addEventListener("click", () => {
                    selectedType = pill.dataset.qaType;
                    bodyEl.querySelectorAll(".qa-pill").forEach((p) => {
                        p.className = `qa-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${p.dataset.qaType === selectedType ? "btn-primary" : "btn-secondary"}`;
                    });
                    fieldsEl.innerHTML = buildFormFields(selectedType);
                    bindDynamicFields(fieldsEl, bodyEl);
                });
            });

            bodyEl.querySelector("#qa-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#quick-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const data = Object.fromEntries(fd.entries());
                let toastMessage = "Added successfully!";

                try {
                    if (selectedType === "task" || selectedType === "appointment") {
                        const finalCategory = selectedType === "appointment"
                            ? "Appointment"
                            : (data.category || "Personal");
                        const isAppt = finalCategory === "Appointment";
                        const appointmentPayload = isAppt
                            ? extractAppointmentFormData(fd, { prefix: "qa_appt" })
                            : null;

                        await addDoc(householdCol(state.householdId, "tasks"), {
                            title: data.title.trim(),
                            date: data.date || today,
                            time: data.time || "",
                            category: finalCategory,
                            priority: data.priority || "medium",
                            location: appointmentPayload?.address || "",
                            profileId: data.profileId || "all",
                            completed: false,
                            subtasks: [],
                            appointment: appointmentPayload,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "celebration") {
                        const honoreeArr = Array.from(qaCelHonorees);
                        const celType = data.celType || "anniversary";
                        const themeMeta = CELEBRATION_THEMES.find((t) => t.id === qaCelTheme) || CELEBRATION_THEMES[0];
                        await addDoc(householdCol(state.householdId, "reminders"), {
                            title: data.title.trim(),
                            type: celType,
                            date: data.date || today,
                            time: data.time || "",
                            recurring: data.recurring || "yearly",
                            leadDays: 14,
                            notifyPref: "In-App Banner",
                            profileId: honoreeArr.length === 1 ? honoreeArr[0] : "all",
                            honoreeIds: honoreeArr,
                            celebrationTheme: themeMeta.id,
                            venue: (data.venue || "").trim(),
                            budget: Math.max(0, parseFloat(data.budget) || 0),
                            giftLink: "",
                            customMessage: (data.customMessage || "").trim(),
                            prepChecklist: [],
                            wishes: [],
                            completed: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                        });
                        launchFestiveParticles(themeMeta.fx || "confetti", 2600);
                        toastMessage = "Celebration added to your Studio! 🎉";
                    } else if (selectedType === "reminder") {
                        await addDoc(householdCol(state.householdId, "reminders"), {
                            title: data.title.trim(),
                            type: data.remType || "bill",
                            date: data.date,
                            recurring: data.recurring || "once",
                            profileId: data.profileId || "all",
                            completed: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "home_item") {
                        const rType = data.homeRecordType || "chore";
                        const numCost = Math.max(0, parseFloat(data.cost) || 0);
                        const vendorOrRoom = (data.vendor || "").trim();
                        await addDoc(householdCol(state.householdId, "home"), {
                            recordType: rType,
                            title: data.title.trim(),
                            room: rType === "vehicle" ? "Garage" : (rType === "chore" && vendorOrRoom ? vendorOrRoom : "Whole House"),
                            boardId: "default",
                            listId: "",
                            assignedTo: data.profileId || "all",
                            frequency: rType === "chore" ? "weekly" : "once",
                            startDate: rType === "vehicle" ? today : "",
                            dueDate: data.dueDate || today,
                            status: "planned",
                            progress: 0,
                            completed: false,
                            completionCount: 0,
                            vehicleName: (data.vehicleName || "").trim(),
                            mileage: (data.mileage || "").trim(),
                            vendor: rType !== "chore" ? vendorOrRoom : "",
                            cost: rType === "project" ? 0 : numCost,
                            budget: rType === "project" ? numCost : 0,
                            notes: "",
                            coverColor: "",
                            coverPattern: "none",
                            coverMode: "banner",
                            labels: [],
                            checklist: [],
                            links: [],
                            comments: [],
                            createdBy: state.userId,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                        });
                        toastMessage = rType === "vehicle"
                            ? "Added to Home & Vehicle Maintenance (synced to Calendar)!"
                            : "Added to Home & Household Studio (synced to Calendar)!";
                    } else if (selectedType === "expense" || selectedType === "income") {
                        const amount = parseFloat(data.amount) || 0;
                        const isPersonal = data.scope === "personal";
                        const finalCategory = resolveFinanceCategoryInput(data.category, data.customCategory);
                        const savedNewCategory = await persistCustomFinanceCategory(finalCategory);

                        const targetCol = isPersonal
                            ? privateCol(state.userId, "finance")
                            : householdCol(state.householdId, "finance");
                        await addDoc(targetCol, {
                            recordType: selectedType,
                            title: data.title.trim(),
                            amount,
                            category: finalCategory,
                            date: data.date || today,
                            scope: isPersonal ? "personal" : "household",
                            profileId: state.activeProfileId || "all",
                            ownerUid: state.userId,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        if (selectedType === "expense") {
                            await evaluateCustomRules("expense_added", {
                                title: data.title.trim(),
                                amount,
                                category: finalCategory
                            }, showToast);
                        }
                        if (savedNewCategory) {
                            toastMessage = `${selectedType === "income" ? "Income" : "Expense"} saved & added "${finalCategory}" category!`;
                        }
                    } else if (selectedType === "grocery") {
                        const itemName = data.title.trim();
                        const cat = data.category || "Pantry";
                        await addDoc(householdCol(state.householdId, "groceries"), {
                            name: itemName,
                            category: cat,
                            quantity: Number(data.quantity) || 1,
                            productIcon: data.productIcon || guessProductIcon(itemName, cat),
                            checked: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "homework") {
                        await addDoc(householdCol(state.householdId, "schoolWork"), {
                            kind: data.schoolKind || "homework",
                            title: data.title.trim(),
                            subject: (data.subject || "General").trim(),
                            dueDate: data.dueDate || today,
                            profileId: data.profileId || "all",
                            completed: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        await evaluateCustomRules("homework_added", {
                            title: data.title.trim(),
                            profileId: data.profileId || "all"
                        }, showToast);
                        toastMessage = "Added to School & synced to My Day!";
                    } else if (selectedType === "work_item") {
                        const workProfileId = getPersonalWorkProfileId();
                        if (data.workEntryKind === "time_tracker") {
                            const mins = Math.max(1, parseInt(data.durationMins, 10) || 60);
                            await addDoc(privateCol(state.userId, "extras"), {
                                moduleType: "time_tracker",
                                title: data.title.trim(),
                                client: (data.client || "").trim(),
                                category: data.timeCategory || "Work",
                                durationMins: mins,
                                dueDate: data.dueDate || today,
                                billable: fd.get("billable") === "on",
                                profileId: workProfileId,
                                ownerUid: state.userId,
                                isPrivate: true,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                            toastMessage = `Logged ${mins}m privately to Work Timesheet!`;
                        } else {
                            const wantsShare = fd.get("shareWithTeam") === "on";
                            const pickedBoardId = String(data.sharedBoardId || "").trim();
                            const targetBoard = wantsShare
                                ? (state.workBoards || []).find((b) => b.id === pickedBoardId)
                                : null;

                            if (targetBoard && state.householdId) {
                                const ownerUid = targetBoard.ownerUid || state.userId;
                                const memberUids = Array.from(new Set([ownerUid, state.userId, ...(targetBoard.memberUids || [])].filter(Boolean)));
                                await addDoc(householdCol(state.householdId, "workItems"), {
                                    kind: "work_deadline",
                                    title: data.title.trim(),
                                    client: (data.client || "").trim(),
                                    subject: (data.client || "Work").trim(),
                                    dueDate: data.dueDate || today,
                                    profileId: workProfileId,
                                    sharedBoardId: targetBoard.id,
                                    sharedBoardName: targetBoard.name,
                                    boardId: targetBoard.id,
                                    ownerUid,
                                    memberUids,
                                    isPrivate: false,
                                    completed: false,
                                    createdBy: state.userId,
                                    createdAt: serverTimestamp()
                                });
                                toastMessage = `Shared Work deadline with ${targetBoard.name}!`;
                            } else {
                                await addDoc(privateCol(state.userId, "schoolWork"), {
                                    kind: "work_deadline",
                                    title: data.title.trim(),
                                    client: (data.client || "").trim(),
                                    subject: (data.client || "Work").trim(),
                                    dueDate: data.dueDate || today,
                                    profileId: workProfileId,
                                    ownerUid: state.userId,
                                    isPrivate: true,
                                    completed: false,
                                    createdBy: state.userId,
                                    createdAt: serverTimestamp()
                                });
                                toastMessage = "Private Work deadline saved & synced to My Day!";
                            }
                        }
                    } else if (selectedType === "note") {
                        const isPriv = fd.get("isPrivate") === "on";
                        const colRef = isPriv
                            ? privateCol(state.userId, "notes")
                            : householdCol(state.householdId, "notes");
                        await addDoc(colRef, {
                            title: data.title.trim(),
                            content: data.content.trim(),
                            noteType: "note",
                            notebook: "General",
                            color: "lavender",
                            tapePattern: "solid",
                            paperColor: "white",
                            paperStyle: "clean",
                            checklist: [],
                            labels: [],
                            links: [],
                            isPrivate: isPriv,
                            isVault: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else {
                        await addDoc(householdCol(state.householdId, "inbox"), {
                            title: data.title.trim(),
                            notes: data.notes || "",
                            kind: "general",
                            isPrivate: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    }

                    closeModal();
                    showToast(toastMessage, "success");
                } catch (err) {
                    console.error("Quick Add save error:", err);
                    showToast("Could not save item. Check permissions and try again.", "error");
                }
            });
        }
    });
}

// ============================================================================
// 10. LIFE INBOX DRAWER (CAPTURE, EDIT EVERYTHING & CUTE YES/NO DELETE)
// ============================================================================

function syncInboxBadge() {
    const badge = document.getElementById("inbox-badge");
    if (!badge) return;
    const count = state.inbox.length;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.toggle("hidden", count === 0);
}

export function openLifeInboxDrawer() {
    openDrawer("Life Inbox", "", { mode: "inbox" });
    renderLifeInboxBody();
}

function openEditInboxItemModal(item) {
    if (!item || !state.householdId) return;
    openModal("Edit Inbox Item", `
        <form id="edit-inbox-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Title</label>
                <input name="title" required value="${escapeHtml(item.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Notes</label>
                <textarea name="notes" rows="3" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Optional notes...">${escapeHtml(item.notes || "")}</textarea>
            </div>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="edit-inbox-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#edit-inbox-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#edit-inbox-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const title = String(fd.get("title") || "").trim();
                const notes = String(fd.get("notes") || "").trim();
                if (!title) return;
                await updateDoc(householdDocRef(state.householdId, "inbox", item.id), {
                    title,
                    notes,
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Inbox item updated!", "success");
            });
        }
    });
}

function renderLifeInboxBody() {
    const bodyEl = document.getElementById("side-drawer-body");
    if (!bodyEl) return;

    bodyEl.innerHTML = `
        <div class="space-y-4">
            <form id="inbox-quick-capture" class="flex gap-2">
                <input id="inbox-new-input" required class="app-input flex-1 px-4 py-2.5 rounded-full text-sm" placeholder="Capture a thought, task, item, or link...">
                <button type="submit" class="btn-primary px-4 rounded-full text-sm">Add</button>
            </form>

            <p class="text-xs muted-text">Drop anything here quickly, edit anytime, or file each item into the right module.</p>

            <div class="space-y-2.5">
                ${state.inbox.length === 0 ? `
                    <div class="subtle-card p-6 text-center">
                        <div class="mb-2 flex justify-center">${renderKawaiiIcon("sparkles", { size: "lg" })}</div>
                        <p class="text-sm font-semibold">Inbox Zero!</p>
                        <p class="text-xs muted-text mt-1">All captured notes and items are organized.</p>
                    </div>
                ` : state.inbox.map((item) => `
                    <div class="subtle-card p-3.5 space-y-2.5" data-inbox-id="${escapeHtml(item.id)}">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <p class="text-sm font-bold break-words">${escapeHtml(item.title)}</p>
                                ${item.notes ? `<p class="text-xs muted-text mt-0.5 break-words">${escapeHtml(item.notes)}</p>` : ""}
                            </div>
                            <div class="flex items-center gap-1 flex-shrink-0">
                                <button type="button" class="inbox-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit item">
                                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                </button>
                                <button type="button" class="inbox-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete item">
                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                </button>
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-1.5 pt-1 border-t app-border">
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-full" data-dest="task">→ Today's Task</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-full" data-dest="grocery">→ Grocery</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-full" data-dest="note">→ Note</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-full" data-dest="celebration">→ 🎉 Celebration</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-full" data-dest="reminder">→ Reminder</button>
                        </div>
                    </div>
                `).join("")}
            </div>
        </div>
    `;

    bodyEl.querySelector("#inbox-quick-capture")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const inp = bodyEl.querySelector("#inbox-new-input");
        const val = inp?.value.trim();
        if (!val || !state.householdId) return;
        await addDoc(householdCol(state.householdId, "inbox"), {
            title: val,
            notes: "",
            kind: "general",
            isPrivate: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        inp.value = "";
    });

    bodyEl.querySelectorAll(".inbox-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.closest("[data-inbox-id]")?.dataset.inboxId;
            const item = state.inbox.find((i) => i.id === id);
            if (item) openEditInboxItemModal(item);
        });
    });

    bodyEl.querySelectorAll(".inbox-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const id = btn.closest("[data-inbox-id]")?.dataset.inboxId;
            const item = state.inbox.find((i) => i.id === id);
            if (!id || !state.householdId) return;
            const ok = await confirmDeleteModal({
                title: "Delete Inbox Item?",
                itemName: item?.title || "Inbox item"
            });
            if (!ok) return;
            await deleteDoc(householdDocRef(state.householdId, "inbox", id));
            showToast("Inbox item deleted", "info");
        });
    });

    bodyEl.querySelectorAll(".inbox-move-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const card = btn.closest("[data-inbox-id]");
            const id = card?.dataset.inboxId;
            const dest = btn.dataset.dest;
            const item = state.inbox.find((i) => i.id === id);
            if (!item || !state.householdId) return;

            const today = getTodayISO();
            if (dest === "task") {
                await addDoc(householdCol(state.householdId, "tasks"), {
                    title: item.title,
                    notes: item.notes || "",
                    date: today,
                    time: "",
                    category: "Personal",
                    priority: "medium",
                    profileId: state.activeProfileId || "all",
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            } else if (dest === "grocery") {
                await addDoc(householdCol(state.householdId, "groceries"), {
                    name: item.title,
                    category: "Pantry",
                    quantity: 1,
                    productIcon: guessProductIcon(item.title, "Pantry"),
                    checked: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            } else if (dest === "note") {
                await addDoc(householdCol(state.householdId, "notes"), {
                    title: item.title,
                    content: item.notes || item.title,
                    noteType: "note",
                    notebook: "General",
                    color: "teal",
                    tapePattern: "solid",
                    paperColor: "white",
                    paperStyle: "clean",
                    checklist: [],
                    labels: [],
                    links: [],
                    isPrivate: false,
                    isVault: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            } else if (dest === "celebration") {
                await addDoc(householdCol(state.householdId, "reminders"), {
                    title: item.title,
                    notes: item.notes || "",
                    type: "family_event",
                    date: today,
                    recurring: "once",
                    leadDays: 14,
                    notifyPref: "In-App Banner",
                    profileId: state.activeProfileId || "all",
                    honoreeIds: [],
                    celebrationTheme: "cozy_family",
                    prepChecklist: [],
                    wishes: [],
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            } else if (dest === "reminder") {
                await addDoc(householdCol(state.householdId, "reminders"), {
                    title: item.title,
                    notes: item.notes || "",
                    type: "bill",
                    date: today,
                    recurring: "once",
                    profileId: state.activeProfileId || "all",
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            }

            await deleteDoc(householdDocRef(state.householdId, "inbox", id));
            showToast(`Moved "${item.title}" to ${dest}!`, "success");
        });
    });
}

// ============================================================================
// 11. NOTIFICATION CENTER DRAWER (EXACT ITEM & NESTVACA DEEP-LINK NAVIGATION)
// ============================================================================

function syncNotificationBadge() {
    const badge = document.getElementById("notification-badge");
    if (!badge) return;
    const count = state.notifications.length;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.toggle("hidden", count === 0);
}

export function openNotificationsDrawer() {
    openDrawer("Notifications & Alerts", "", {
        mode: "notifications",
        actionsHtml: state.notifications.length > 0
            ? `<button id="drawer-clear-alerts" class="text-xs font-semibold text-rose-400 hover:underline">Dismiss All</button>`
            : ""
    });
    renderNotificationsBody();
}

function renderNotificationsBody() {
    const bodyEl = document.getElementById("side-drawer-body");
    const actionsEl = document.getElementById("side-drawer-actions");
    if (!bodyEl) return;

    if (actionsEl) {
        actionsEl.innerHTML = state.notifications.length > 0
            ? `<button id="drawer-clear-alerts" class="text-xs font-semibold text-rose-400 hover:underline">Dismiss All</button>`
            : "";
        actionsEl.querySelector("#drawer-clear-alerts")?.addEventListener("click", () => {
            state.notifications.forEach((n) => state.dismissedNotificationIds.add(n.id));
            state.notifications = [];
            syncNotificationBadge();
            renderNotificationsBody();
        });
    }

    if (state.notifications.length === 0) {
        bodyEl.innerHTML = `
            <div class="subtle-card p-8 text-center">
                <div class="mb-2 flex justify-center">${renderKawaiiIcon("sparkles", { size: "lg" })}</div>
                <p class="font-display font-bold text-base">All caught up!</p>
                <p class="text-xs muted-text mt-1">No overdue tasks, upcoming expirations, or urgent alerts right now.</p>
            </div>
        `;
        return;
    }

    bodyEl.innerHTML = `
        <div class="space-y-2.5">
            ${state.notifications.map((alert) => {
                const badgeClass = alert.severity === "urgent"
                    ? "bg-rose-500/20 text-rose-500 dark:text-rose-300 border-rose-500/35"
                    : "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/35";
                const isVaca = alert.targetView === "nestvaca";
                const iconView = alert.targetView === "more" ? "household" : (alert.targetView || "bell");
                return `
                    <div class="subtle-card gaze-target p-3.5 flex items-start gap-3 cursor-pointer" data-alert-view="${escapeHtml(alert.targetView)}" data-alert-id="${escapeHtml(alert.id)}">
                        <span class="flex-shrink-0 mt-0.5">
                            ${isVaca
                                ? `<span class="w-6 h-6 inline-flex items-center justify-center text-base leading-none">${escapeHtml(alert.icon || "✈️")}</span>`
                                : renderKawaiiIcon(iconView, { size: "sm", animate: false })}
                        </span>
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${badgeClass}">${escapeHtml(alert.category)}</span>
                                <button type="button" class="dismiss-single-alert text-xs muted-text hover:text-rose-400 px-1" title="Dismiss">✕</button>
                            </div>
                            <p class="text-sm font-bold mt-1.5 break-words">${escapeHtml(alert.title)}</p>
                            <p class="text-xs muted-text mt-0.5">${escapeHtml(alert.message)}</p>
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;

    bodyEl.querySelectorAll("[data-alert-id]").forEach((card) => {
        card.addEventListener("click", (e) => {
            const alertId = card.dataset.alertId;
            if (e.target.closest(".dismiss-single-alert")) {
                state.dismissedNotificationIds.add(alertId);
                state.notifications = state.notifications.filter((n) => n.id !== alertId);
                syncNotificationBadge();
                renderNotificationsBody();
                return;
            }
            const alertObj = state.notifications.find((n) => n.id === alertId);
            let targetView = alertObj?.targetView || card.dataset.alertView || "home";
            let targetSubtab = alertObj?.targetSubtab || "";

            if (targetView === "nestvaca") {
                closeDrawer();
                openNestVacaDeepLink(
                    alertObj?.nestvacaDeepLink || {
                        tripId: alertObj?.targetItemId || "",
                        tab: targetSubtab || "dashboard",
                        date: alertObj?.targetDate || ""
                    }
                );
                return;
            }

            if (targetView === "more") {
                if (targetSubtab === "vehicle") {
                    targetView = "household";
                    targetSubtab = "vehicle";
                } else {
                    targetView = "home";
                    targetSubtab = "";
                }
            }

            if (alertObj) {
                if (targetView === "calendar" && alertObj.targetItemId) {
                    const matchedRem = (state.reminders || []).find((r) => r.id === alertObj.targetItemId);
                    if (matchedRem && CELEBRATION_TYPE_IDS.has(matchedRem.type)) {
                        targetSubtab = "celebrations";
                    }
                }
                setPendingDeepLink({
                    view: targetView,
                    subtab: targetSubtab,
                    itemId: alertObj.targetItemId || "",
                    date: alertObj.targetDate || "",
                    kind: alertObj.targetKind || ""
                });
            }
            closeDrawer();
            goToView(targetView);
        });
    });
}

// ============================================================================
// 12. ENVIRONMENTS, SAVED CUSTOM BACKDROPS, GLASS CLARITY & ACCENT THEMES
// ============================================================================

export function openAppearanceModal() {
    const currentMode = state.userPrefs.mode || "light";
    const currentTheme = state.userPrefs.theme || "lavender";
    const currentEnv = state.userPrefs.environment || "living-room";
    const currentGlass = state.userPrefs.glassIntensity || "balanced";
    const customUrl = String(state.userPrefs.customBgUrl || "").trim();
    const savedCustomBgs = getSavedCustomBackdrops();

    openModal("Spatial Environments & Glass", `
        <div class="space-y-6">

            <!-- 1. Live Physical & Nature Environments -->
            <div>
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text mb-2.5">Live Room &amp; Nature Backdrop</p>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    ${SPATIAL_ENVIRONMENTS.map((env) => {
                        const active = currentEnv === env.id;
                        const customPreviewImg = env.id === "custom" ? (customUrl || savedCustomBgs[0] || "") : "";
                        const previewSrc = env.preview || customPreviewImg;
                        return `
                            <button
                                type="button"
                                data-env-pick="${env.id}"
                                class="group relative rounded-2xl overflow-hidden text-left border transition-all h-24 p-2.5 flex flex-col justify-end ${active ? "ring-2 ring-white border-white scale-[1.02]" : "border-white/25 hover:scale-[1.02]"}"
                                style="${previewSrc ? "background: #0f172a;" : "background: var(--glass-subtle-bg);"}"
                            >
                                ${previewSrc ? `
                                    <img src="${escapeHtml(previewSrc)}" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover pointer-events-none">
                                    <span class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent pointer-events-none"></span>
                                ` : ""}
                                <span class="relative z-10 text-xs font-extrabold ${previewSrc ? "text-white" : ""} mt-1 leading-tight">${escapeHtml(env.name)}</span>
                                <span class="relative z-10 text-[10px] ${previewSrc ? "text-white/75" : "muted-text"} truncate">${escapeHtml(env.desc)}</span>
                            </button>
                        `;
                    }).join("")}
                </div>

                <!-- Add & Auto-Save Custom Room / Nature Photo URL -->
                <form id="custom-env-form" class="mt-3 flex gap-2">
                    <input
                        type="url"
                        id="custom-env-url-input"
                        value=""
                        class="app-input flex-1 px-3.5 py-2 rounded-full text-xs"
                        placeholder="Paste a room / panorama photo URL (https://...) to apply &amp; save"
                    >
                    <button type="submit" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold flex-shrink-0">Apply &amp; Save</button>
                </form>

                ${savedCustomBgs.length > 0 ? `
                    <div class="mt-3.5 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <p class="text-[11px] font-extrabold uppercase tracking-wider muted-text">Saved Custom Backdrops (${savedCustomBgs.length})</p>
                            <span class="text-[10px] muted-text">Tap to switch • ✕ to remove</span>
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            ${savedCustomBgs.map((bgUrl, idx) => {
                                const isActiveBg = currentEnv === "custom" && customUrl === bgUrl;
                                const shortLabel = getBackdropDisplayLabel(bgUrl, idx);
                                return `
                                    <div
                                        role="button"
                                        tabindex="0"
                                        data-saved-bg-idx="${idx}"
                                        class="group relative rounded-2xl overflow-hidden text-left border transition-all h-20 p-2 flex flex-col justify-end cursor-pointer ${isActiveBg ? "ring-2 ring-white border-white scale-[1.02]" : "border-white/25 hover:scale-[1.02]"}"
                                        style="background: #0f172a;"
                                        title="${escapeHtml(bgUrl)}"
                                    >
                                        <img src="${escapeHtml(bgUrl)}" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover pointer-events-none">
                                        <span class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-slate-950/15 pointer-events-none"></span>
                                        <button
                                            type="button"
                                            data-remove-saved-bg="${idx}"
                                            class="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-full bg-black/65 hover:bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center transition-colors"
                                            title="Remove saved backdrop"
                                            aria-label="Remove saved backdrop"
                                        >✕</button>
                                        ${isActiveBg ? `
                                            <span class="absolute top-1.5 left-1.5 z-20 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500 text-white shadow-sm">Active</span>
                                        ` : ""}
                                        <span class="relative z-10 text-[10.5px] font-bold text-white truncate pr-1">${escapeHtml(shortLabel)}</span>
                                    </div>
                                `;
                            }).join("")}
                        </div>
                    </div>
                ` : ""}
            </div>

            <!-- 2. Spatial Glass Material Tone -->
            <div>
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text mb-2.5">Spatial Glass Material</p>
                <div class="grid grid-cols-2 gap-3">
                    <button type="button" data-mode-pick="light" class="p-3.5 rounded-2xl border text-left transition-all ${currentMode === "light" ? "app-pill ring-1 ring-white/80" : "subtle-card"}">
                        <span class="block mb-1.5">${renderKawaiiIcon("my-day", { size: "md", animate: false })}</span>
                        <span class="font-bold text-sm block">Daylight Frosted Glass</span>
                        <span class="text-xs muted-text">Bright translucent ceramic glass</span>
                    </button>
                    <button type="button" data-mode-pick="dark" class="p-3.5 rounded-2xl border text-left transition-all ${currentMode === "dark" ? "app-pill ring-1 ring-white/80" : "subtle-card"}">
                        <span class="block mb-1.5">${renderKawaiiIcon("sparkles", { size: "md", animate: false })}</span>
                        <span class="font-bold text-sm block">Luminous Smoked Glass</span>
                        <span class="text-xs muted-text">Native visionOS dark glass</span>
                    </button>
                </div>
            </div>

            <!-- 3. Glass Frost Clarity -->
            <div>
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text mb-2.5">Glass Frost Depth</p>
                <div class="grid grid-cols-3 gap-2">
                    ${GLASS_CLARITY_LEVELS.map((g) => `
                        <button type="button" data-glass-pick="${g.id}" class="p-2.5 rounded-2xl border text-center transition-all ${currentGlass === g.id ? "app-pill ring-1 ring-white/80" : "subtle-card"}">
                            <span class="font-bold text-xs block">${escapeHtml(g.label)}</span>
                            <span class="text-[10px] muted-text block mt-0.5">${escapeHtml(g.desc)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>

            <!-- 4. Orb & Highlight Accent Glow -->
            <div>
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text mb-2.5">Orb Accent Glow</p>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    ${THEMES.map((t) => `
                        <button type="button" data-theme-pick="${t.id}" class="flex items-center gap-2.5 p-2.5 rounded-2xl border transition-all ${currentTheme === t.id ? "app-pill ring-1 ring-white/80" : "subtle-card"}">
                            <span class="w-7 h-7 rounded-full flex-shrink-0 shadow-sm border border-white/50" style="background: ${t.swatch};"></span>
                            <span class="font-bold text-xs truncate">${escapeHtml(t.name)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-env-pick]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const envId = btn.dataset.envPick;
                    const envMeta = SPATIAL_ENVIRONMENTS.find((e) => e.id === envId);
                    if (envId === "custom") {
                        const fallbackUrl = customUrl || savedCustomBgs[0] || "";
                        if (!fallbackUrl) {
                            bodyEl.querySelector("#custom-env-url-input")?.focus();
                            showToast("Paste an image URL below and click Apply & Save.", "info");
                            return;
                        }
                        await saveUserPrefs({
                            environment: "custom",
                            customBgUrl: fallbackUrl
                        });
                        openAppearanceModal();
                        return;
                    }
                    await saveUserPrefs({
                        environment: envId,
                        mode: envMeta?.suggestedMode || state.userPrefs.mode
                    });
                    openAppearanceModal();
                });
            });

            bodyEl.querySelector("#custom-env-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const inp = bodyEl.querySelector("#custom-env-url-input");
                const url = String(inp?.value || "").trim();
                if (!url) return;
                if (!/^https?:\/\/|^data:image\//i.test(url)) {
                    showToast("Please enter a valid image URL starting with https://", "warning");
                    inp?.focus();
                    return;
                }
                const existing = getSavedCustomBackdrops();
                const isNew = !existing.includes(url);
                const nextSaved = [url, ...existing.filter((u) => u !== url)];

                await saveUserPrefs({
                    environment: "custom",
                    customBgUrl: url,
                    savedCustomBgs: nextSaved
                });
                showToast(
                    isNew ? "Custom backdrop applied & saved!" : "Switched to your saved backdrop!",
                    "success"
                );
                openAppearanceModal();
            });

            bodyEl.querySelectorAll("[data-saved-bg-idx]").forEach((card) => {
                const pickSavedBg = async () => {
                    const idx = Number(card.dataset.savedBgIdx);
                    const pickedUrl = savedCustomBgs[idx];
                    if (!pickedUrl) return;
                    await saveUserPrefs({
                        environment: "custom",
                        customBgUrl: pickedUrl,
                        savedCustomBgs
                    });
                    showToast("Switched to saved backdrop!", "success");
                    openAppearanceModal();
                };

                card.addEventListener("click", (e) => {
                    if (e.target.closest("[data-remove-saved-bg]")) return;
                    pickSavedBg();
                });

                card.addEventListener("keydown", (e) => {
                    if (e.target !== card) return;
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pickSavedBg();
                    }
                });
            });

            bodyEl.querySelectorAll("[data-remove-saved-bg]").forEach((delBtn) => {
                delBtn.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    const idx = Number(delBtn.dataset.removeSavedBg);
                    const removedUrl = savedCustomBgs[idx];
                    if (!removedUrl) return;

                    const nextSaved = savedCustomBgs.filter((_, i) => i !== idx);
                    const patch = { savedCustomBgs: nextSaved };

                    if (customUrl === removedUrl) {
                        if (nextSaved.length > 0) {
                            patch.customBgUrl = nextSaved[0];
                        } else {
                            patch.customBgUrl = "";
                            if (currentEnv === "custom") {
                                patch.environment = "living-room";
                            }
                        }
                    }

                    await saveUserPrefs(patch);
                    showToast("Removed saved backdrop.", "info");
                    openAppearanceModal();
                });
            });

            bodyEl.querySelectorAll("[data-mode-pick]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    await saveUserPrefs({ mode: btn.dataset.modePick });
                    openAppearanceModal();
                });
            });

            bodyEl.querySelectorAll("[data-glass-pick]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    await saveUserPrefs({ glassIntensity: btn.dataset.glassPick });
                    openAppearanceModal();
                });
            });

            bodyEl.querySelectorAll("[data-theme-pick]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    await saveUserPrefs({ theme: btn.dataset.themePick });
                    openAppearanceModal();
                });
            });
        }
    });
}

// ============================================================================
// 13. CUSTOMIZE ORB RAIL MENU MODAL (KAWAII ICONS)
// ============================================================================

export function openCustomizeNavModal() {
    const hiddenSet = new Set(state.userPrefs.hiddenNavModules || []);

    openModal("Customize Spatial Orb Rail", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Choose which module orbs appear in your floating left rail. Hidden modules keep all saved data safe.</p>
            <div class="space-y-2">
                ${NAV_MODULES.map((m) => `
                    <label class="subtle-card px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                        <span class="flex items-center gap-2.5 text-sm font-semibold">
                            ${renderKawaiiIcon(m.id, { size: "sm", animate: false })}
                            <span>${escapeHtml(m.label)}</span>
                        </span>
                        <input
                            type="checkbox"
                            class="app-checkbox nav-toggle-cb"
                            data-nav-id="${m.id}"
                            ${m.alwaysVisible ? "checked disabled" : (!hiddenSet.has(m.id) ? "checked" : "")}
                        >
                    </label>
                `).join("")}
            </div>
            <button id="save-nav-prefs-btn" class="btn-primary w-full py-2.5 rounded-full text-sm">Save Orb Rail</button>
        </div>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#save-nav-prefs-btn")?.addEventListener("click", async () => {
                const nextHidden = [];
                bodyEl.querySelectorAll(".nav-toggle-cb").forEach((cb) => {
                    if (!cb.checked && cb.dataset.navId !== "home") {
                        nextHidden.push(cb.dataset.navId);
                    }
                });
                await saveUserPrefs({ hiddenNavModules: nextHidden });
                closeModal();
                showToast("Spatial orb rail updated!", "success");
            });
        }
    });
}

// ============================================================================
// 14. HOUSEHOLD SHARING, CLICK-TO-EXPAND PROFILE ASSIGNMENT & PERMISSIONS
// ============================================================================

function buildProfileAssignmentOptions(targetUid, linkedProfileId = "") {
    const opts = [`<option value="">— Not linked yet (Choose profile) —</option>`];
    (state.profiles || []).forEach((p) => {
        const isTakenByOther = Boolean(p.linkedUid && p.linkedUid !== targetUid);
        const label = `${p.name}${p.relationship ? ` (${p.relationship})` : ""}${isTakenByOther ? " • Linked to another account" : ""}`;
        opts.push(`
            <option value="${escapeHtml(p.id)}" ${linkedProfileId === p.id ? "selected" : ""}>
                ${escapeHtml(label)}
            </option>
        `);
    });
    return opts.join("");
}

export function openHouseholdSettingsModal() {
    const hh = state.household;
    const canAdmin = isAdmin();
    const memberRoles = hh?.memberRoles || {};
    const memberNames = hh?.memberNames || {};
    const memberPerms = hh?.memberPermissions || {};

    openModal("Household Sharing & Permissions", `
        <div class="space-y-5">
            <div class="subtle-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-bold uppercase tracking-wider muted-text">Active Household</span>
                    <div class="flex items-center gap-1.5">
                        ${offlineCacheEnabled ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card" title="IndexedDB offline sync enabled">⚡ Offline Sync Ready</span>` : ""}
                        <span class="text-xs font-bold px-2.5 py-0.5 rounded-full app-pill capitalize">${escapeHtml(state.currentRole)}</span>
                    </div>
                </div>
                <div class="flex gap-2">
                    <input id="hh-name-input" class="app-input flex-1 px-3.5 py-2 rounded-full text-sm font-semibold" value="${escapeHtml(hh?.name || "My Household")}" ${canAdmin ? "" : "disabled"}>
                    ${canAdmin ? `<button id="hh-save-name-btn" class="btn-primary px-4 rounded-full text-xs">Save</button>` : ""}
                </div>
                <div class="pt-2 border-t app-border flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p class="text-xs muted-text">Household Invite Code</p>
                        <p id="hh-invite-code-display" class="font-mono text-lg font-extrabold tracking-widest">${escapeHtml(hh?.inviteCode || "--------")}</p>
                    </div>
                    <div class="flex gap-2">
                        <button id="hh-copy-code-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-semibold">Copy</button>
                        ${canAdmin ? `<button id="hh-regen-code-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-semibold">New Code</button>` : ""}
                    </div>
                </div>
            </div>

            <div class="subtle-card p-4 space-y-2.5">
                <p class="text-xs font-bold uppercase tracking-wider muted-text">Join a Family Household</p>
                <p class="text-xs muted-text">Have an invite code from your partner, parent, or roommate? Enter it below.</p>
                <form id="hh-join-form" class="space-y-2.5">
                    <div class="flex gap-2">
                        <input id="hh-join-code-input" required class="app-input flex-1 px-3.5 py-2 rounded-full text-sm font-mono uppercase" placeholder="Enter 8-char code">
                        <button type="submit" class="btn-primary px-4 rounded-full text-xs">Join</button>
                    </div>
                    <label class="flex items-center gap-2 text-[11px] muted-text cursor-pointer select-none">
                        <input type="checkbox" id="hh-join-create-profile-cb" class="app-checkbox">
                        <span>Also create a new profile for me (leave unchecked if the owner already created your profile)</span>
                    </label>
                </form>
            </div>

            <div class="space-y-2.5">
                <div>
                    <p class="text-xs font-bold uppercase tracking-wider muted-text">
                        ${canAdmin ? `Members, Assigned Profiles &amp; Permissions (${Object.keys(memberRoles).length})` : `Household Members (${Object.keys(memberRoles).length})`}
                    </p>
                    <p class="text-[11px] muted-text mt-0.5">
                        ${canAdmin
                            ? "Click any member to assign their Family Profile, role, and Health or Finance access."
                            : "People currently sharing this household."}
                    </p>
                </div>

                ${Object.entries(memberRoles).map(([uid, role]) => {
                    const isSelfRow = uid === state.userId;
                    const isOwnerRow = uid === hh?.ownerId;
                    const linkedProfile = state.profiles.find((p) => p.linkedUid === uid);
                    const display = linkedProfile?.name || memberNames[uid] || (isSelfRow ? "You" : `Member (${uid.slice(0, 6)})`);
                    const perms = memberPerms[uid] || {};
                    const roleMeta = HOUSEHOLD_ROLES.find((r) => r.id === role);
                    const roleDisplay = isOwnerRow ? "Owner" : (roleMeta?.label || role);

                    const canExpandRow = canAdmin && (!isOwnerRow || isSelfRow || state.currentRole === "owner");

                    const rowHeaderInner = `
                        <div class="flex items-center gap-2.5 min-w-0">
                            ${renderAnimatedAvatar(linkedProfile?.avatar, {
                                size: "sm",
                                photoUrl: linkedProfile?.photoUrl || "",
                                name: display
                            })}
                            <div class="min-w-0">
                                <p class="text-sm font-bold truncate">
                                    ${escapeHtml(display)}
                                    ${isSelfRow ? '<span class="text-xs font-semibold muted-text">(You)</span>' : ""}
                                </p>
                                <p class="text-[11px] muted-text truncate">
                                    ${escapeHtml(roleDisplay)}${linkedProfile ? ` • Linked to ${escapeHtml(linkedProfile.name)}` : (canAdmin ? " • Tap to assign profile" : "")}
                                </p>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full app-pill capitalize">${escapeHtml(roleDisplay)}</span>
                            ${canExpandRow ? `<span class="hh-member-chevron text-xs font-bold muted-text px-1 transition-transform">▾</span>` : ""}
                        </div>
                    `;

                    return `
                        <div class="subtle-card overflow-hidden transition-all" data-member-uid="${escapeHtml(uid)}" data-member-name="${escapeHtml(display)}">
                            ${canExpandRow ? `
                                <button type="button" class="hh-member-toggle w-full p-3.5 flex items-center justify-between gap-2 text-left hover:bg-white/10 transition-colors" aria-expanded="false">
                                    ${rowHeaderInner}
                                </button>
                            ` : `
                                <div class="p-3.5 flex items-center justify-between gap-2">
                                    ${rowHeaderInner}
                                </div>
                            `}

                            ${canExpandRow && isOwnerRow ? `
                                <div class="hh-member-panel hidden px-3.5 pb-3.5 pt-2.5 border-t app-border space-y-2.5">
                                    <div class="flex items-end gap-2">
                                        <div class="flex-1 min-w-0">
                                            <label class="block text-[10px] font-bold muted-text mb-1">Assigned Family Profile</label>
                                            <select class="hh-profile-select app-input w-full px-2.5 py-1.5 rounded-xl text-xs">
                                                ${buildProfileAssignmentOptions(uid, linkedProfile?.id || "")}
                                            </select>
                                        </div>
                                        <button type="button" class="hh-save-owner-profile-btn btn-primary px-3.5 py-1.5 rounded-full text-xs font-semibold flex-shrink-0">Save Link</button>
                                    </div>
                                </div>
                            ` : ""}

                            ${canExpandRow && !isOwnerRow ? `
                                <div class="hh-member-panel hidden px-3.5 pb-3.5 pt-2.5 border-t app-border space-y-2.5">
                                    <div>
                                        <label class="block text-[10px] font-bold muted-text mb-1">Assigned Family Profile (Auto-opens on sign-in)</label>
                                        <select class="hh-profile-select app-input w-full px-2.5 py-1.5 rounded-xl text-xs">
                                            ${buildProfileAssignmentOptions(uid, linkedProfile?.id || "")}
                                        </select>
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <div>
                                            <label class="block text-[10px] font-bold muted-text mb-1">Role</label>
                                            <select class="hh-role-select app-input w-full px-2 py-1.5 rounded-xl text-xs">
                                                ${HOUSEHOLD_ROLES.filter((r) => r.id !== "owner").map((r) => `<option value="${r.id}" ${role === r.id ? "selected" : ""}>${r.label}</option>`).join("")}
                                            </select>
                                        </div>
                                        <div>
                                            <label class="block text-[10px] font-bold muted-text mb-1">Health Access</label>
                                            <select class="hh-health-perm app-input w-full px-2 py-1.5 rounded-xl text-xs">
                                                <option value="default" ${(perms.health || "default") === "default" ? "selected" : ""}>Role Default</option>
                                                <option value="view" ${perms.health === "view" ? "selected" : ""}>View Shared</option>
                                                <option value="edit" ${perms.health === "edit" ? "selected" : ""}>View &amp; Edit</option>
                                                <option value="none" ${perms.health === "none" ? "selected" : ""}>Restricted</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label class="block text-[10px] font-bold muted-text mb-1">Finance Access</label>
                                            <select class="hh-finance-perm app-input w-full px-2 py-1.5 rounded-xl text-xs">
                                                <option value="default" ${(perms.finance || "default") === "default" ? "selected" : ""}>Role Default</option>
                                                <option value="view" ${perms.finance === "view" ? "selected" : ""}>View Shared</option>
                                                <option value="edit" ${perms.finance === "edit" ? "selected" : ""}>View &amp; Edit</option>
                                                <option value="none" ${perms.finance === "none" ? "selected" : ""}>Restricted</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-2 pt-1">
                                        <button type="button" class="hh-save-member-btn btn-primary flex-1 py-2 rounded-full text-xs font-semibold">Save Profile &amp; Permissions</button>
                                        <button type="button" class="hh-remove-member-btn btn-danger px-3.5 py-2 rounded-full text-xs font-semibold flex-shrink-0">Remove</button>
                                    </div>
                                </div>
                            ` : ""}
                        </div>
                    `;
                }).join("")}
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll(".hh-member-toggle").forEach((toggleBtn) => {
                toggleBtn.addEventListener("click", () => {
                    const card = toggleBtn.closest("[data-member-uid]");
                    const panel = card?.querySelector(".hh-member-panel");
                    const chev = toggleBtn.querySelector(".hh-member-chevron");
                    if (!panel) return;

                    const isOpening = panel.classList.contains("hidden");

                    bodyEl.querySelectorAll(".hh-member-panel").forEach((otherPanel) => {
                        if (otherPanel !== panel) {
                            otherPanel.classList.add("hidden");
                            const otherCard = otherPanel.closest("[data-member-uid]");
                            const otherBtn = otherCard?.querySelector(".hh-member-toggle");
                            const otherChev = otherCard?.querySelector(".hh-member-chevron");
                            otherBtn?.setAttribute("aria-expanded", "false");
                            if (otherChev) otherChev.style.transform = "";
                        }
                    });

                    panel.classList.toggle("hidden", !isOpening);
                    toggleBtn.setAttribute("aria-expanded", String(isOpening));
                    if (chev) chev.style.transform = isOpening ? "rotate(180deg)" : "";
                });
            });

            bodyEl.querySelector("#hh-save-name-btn")?.addEventListener("click", async () => {
                const val = bodyEl.querySelector("#hh-name-input")?.value;
                await updateHouseholdName(val);
            });

            bodyEl.querySelector("#hh-copy-code-btn")?.addEventListener("click", async () => {
                const code = hh?.inviteCode || "";
                if (!code) return;
                try {
                    await navigator.clipboard.writeText(code);
                    showToast(`Copied invite code: ${code}`, "success");
                } catch (_) {
                    showToast(`Invite code: ${code}`, "info");
                }
            });

            bodyEl.querySelector("#hh-regen-code-btn")?.addEventListener("click", async () => {
                const nextCode = await regenerateHouseholdInviteCode();
                const el = bodyEl.querySelector("#hh-invite-code-display");
                if (el && nextCode) el.textContent = nextCode;
            });

            bodyEl.querySelector("#hh-join-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const code = bodyEl.querySelector("#hh-join-code-input")?.value;
                const createProfile = Boolean(bodyEl.querySelector("#hh-join-create-profile-cb")?.checked);
                try {
                    await joinHouseholdByCode(code, { createProfile });
                    closeModal();
                } catch (err) {
                    showToast(err.message || "Could not join household.", "error");
                }
            });

            bodyEl.querySelectorAll(".hh-save-owner-profile-btn").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const card = btn.closest("[data-member-uid]");
                    const targetUid = card?.dataset.memberUid;
                    const assignedProfileId = card?.querySelector(".hh-profile-select")?.value || "";
                    try {
                        await assignProfileToMember(targetUid, assignedProfileId);
                        openHouseholdSettingsModal();
                    } catch (err) {
                        showToast(err.message || "Could not link profile.", "error");
                    }
                });
            });

            bodyEl.querySelectorAll(".hh-save-member-btn").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const card = btn.closest("[data-member-uid]");
                    const targetUid = card.dataset.memberUid;
                    const newRole = card.querySelector(".hh-role-select").value;
                    const healthPerm = card.querySelector(".hh-health-perm").value;
                    const financePerm = card.querySelector(".hh-finance-perm").value;
                    const assignedProfileId = card.querySelector(".hh-profile-select")?.value || "";

                    btn.disabled = true;
                    const prevText = btn.textContent;
                    btn.textContent = "Saving...";
                    try {
                        await updateMemberRoleAndPermissions(targetUid, newRole, {
                            health: healthPerm,
                            finance: financePerm
                        }, { silent: true });
                        await assignProfileToMember(targetUid, assignedProfileId, { silent: true });
                        const chosen = getProfileById(assignedProfileId);
                        showToast(
                            chosen
                                ? `Saved permissions & assigned ${chosen.name}'s profile!`
                                : "Saved member permissions!",
                            "success"
                        );
                        openHouseholdSettingsModal();
                    } catch (err) {
                        console.error("Save member error:", err);
                        showToast(err.message || "Could not save member settings.", "error");
                        btn.disabled = false;
                        btn.textContent = prevText;
                    }
                });
            });

            bodyEl.querySelectorAll(".hh-remove-member-btn").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const card = btn.closest("[data-member-uid]");
                    const targetUid = card.dataset.memberUid;
                    const memberName = card.dataset.memberName || "this member";
                    const ok = await confirmDeleteModal({
                        title: "Remove member?",
                        itemName: memberName,
                        message: "They will lose access to this shared household (their profile stays safe in People).",
                        confirmLabel: "Yes, Remove"
                    });
                    if (!ok) return;
                    try {
                        await removeMemberFromHousehold(targetUid);
                        closeModal();
                    } catch (err) {
                        showToast(err.message, "error");
                    }
                });
            });
        }
    });
}
