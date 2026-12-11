// ============================================================================
// LumaLife — Application Bootstrap, Router & Staggered Box-by-Box Orchestrator
// ============================================================================

import { configError } from "./firebase.js";
import {
    state,
    subscribeState,
    setActiveView,
    hydrateLocalAppearance
} from "./state.js";
import { setupAuthentication } from "./auth.js";
import { computeAllNotifications } from "./rules-engine.js";
import { initUICore, showToast } from "./ui-core.js";

// Feature Modules (All 12 Navigation Views)
import { renderDashboard } from "./modules/dashboard.js";
import { renderPeople } from "./modules/people.js";
import { renderMyDay, renderCalendar } from "./modules/planner.js";
import { renderHealth, cleanupHealthTimers } from "./modules/health.js";
import { renderMeals } from "./modules/meals.js";
import { renderSchoolWork, cleanupSchoolWorkTimers } from "./modules/school-work.js";
import { renderMoney, cleanupMoneyCharts } from "./modules/money.js";
import { renderHomeManager } from "./modules/home-manager.js";
import { renderNotes, renderGoals } from "./modules/notes-goals.js";
import { renderMoreModules, cleanupMoreTimers } from "./modules/more-modules.js";

// ============================================================================
// VIEW REGISTRY & REACTIVE DEPENDENCY MAP
// ============================================================================

const VIEW_RENDERERS = {
    "home":        renderDashboard,
    "my-day":      renderMyDay,
    "calendar":    renderCalendar,
    "people":      renderPeople,
    "health":      renderHealth,
    "meals":       renderMeals,
    "school-work": renderSchoolWork,
    "money":       renderMoney,
    "household":   renderHomeManager,
    "notes":       renderNotes,
    "goals":       renderGoals,
    "more":        renderMoreModules
};

// Keys that trigger deterministic Notification Center recomputation
const ALERT_TRIGGER_KEYS = new Set([
    "tasks",
    "reminders",
    "profiles",
    "schoolWork",
    "pantry",
    "finance",
    "homeItems",
    "extras",
    "listenersReady"
]);

// Per-view reactive state keys (prevents unnecessary re-renders of unrelated views)
const VIEW_DEPENDENCIES = {
    "home":        new Set(["all", "listenersReady", "household", "userPrefs", "activeProfileId", "profiles", "tasks", "reminders", "mealPlans", "schoolWork", "finance", "homeItems", "goals", "habits", "inbox", "notifications"]),
    "my-day":      new Set(["all", "listenersReady", "activeProfileId", "profiles", "tasks", "mealPlans"]),
    "calendar":    new Set(["all", "listenersReady", "activeProfileId", "profiles", "tasks", "reminders", "schoolWork"]),
    "people":      new Set(["all", "listenersReady", "household", "activeProfileId", "profiles"]),
    "health":      new Set(["all", "listenersReady", "userPrefs", "activeProfileId", "profiles", "healthLogs", "mealPlans", "recipes", "tasks"]),
    "meals":       new Set(["all", "listenersReady", "activeProfileId", "profiles", "mealPlans", "recipes", "pantry", "groceries"]),
    "school-work": new Set(["all", "listenersReady", "activeProfileId", "profiles", "schoolWork"]),
    "money":       new Set(["all", "listenersReady", "household", "userPrefs", "activeProfileId", "profiles", "finance"]),
    "household":   new Set(["all", "listenersReady", "household", "activeProfileId", "profiles", "homeItems"]),
    "notes":       new Set(["all", "listenersReady", "household", "activeProfileId", "profiles", "notes", "timeline", "goals", "extras"]),
    "goals":       new Set(["all", "listenersReady", "activeProfileId", "profiles", "goals", "habits"]),
    "more":        new Set(["all", "listenersReady", "household", "userPrefs", "activeProfileId", "profiles", "extras", "rules"])
};

const VIEW_ENTER_DURATION_MS = 1900;
const MAX_STAGGER_INDEX = 12;

let lastRenderedView = null;
let renderDebounceTimer = null;
let alertDebounceTimer = null;
let animLockTimer = null;
let initialRevealRenderTimer = null;
let viewAnimLockUntil = 0;
let shellRevealed = false;

// ============================================================================
// RESOURCE CLEANUP & SMOOTH SHELL REVEAL
// ============================================================================

function cleanupViewResources(viewId) {
    if (viewId === "health") cleanupHealthTimers();
    else if (viewId === "school-work") cleanupSchoolWorkTimers();
    else if (viewId === "money") cleanupMoneyCharts();
    else if (viewId === "more") cleanupMoreTimers();
}

function cleanupAllModuleResources() {
    cleanupHealthTimers();
    cleanupSchoolWorkTimers();
    cleanupMoneyCharts();
    cleanupMoreTimers();
}

function revealAppShell() {
    if (shellRevealed) return;
    shellRevealed = true;
    requestAnimationFrame(() => {
        document.body.classList.add("loaded");
    });
}

// ============================================================================
// AUTO-STAGGER HELPER (EXTENDS BOX-BY-BOX ARRIVAL TO ALL 12 MODULES)
// ============================================================================

function applyAutoStaggerToView(mount) {
    if (!mount) return VIEW_ENTER_DURATION_MS;

    // If the module already defined its own staggered boxes (e.g., Home Dashboard),
    // measure the highest index so the lock covers the entire wave cleanly.
    const existingStaggered = mount.querySelectorAll(".stagger-box");
    let maxIdx = 0;

    if (existingStaggered.length > 0) {
        existingStaggered.forEach((el) => {
            const raw = parseInt(el.style.getPropertyValue("--stagger-i"), 10);
            if (!Number.isNaN(raw)) {
                const clamped = Math.min(raw, MAX_STAGGER_INDEX);
                if (raw > MAX_STAGGER_INDEX) {
                    el.style.setProperty("--stagger-i", String(clamped));
                }
                if (clamped > maxIdx) maxIdx = clamped;
            }
        });
    } else {
        // Auto-stagger primary top-level boxes in all other modules without double-animating nested cards
        const candidates = Array.from(
            mount.querySelectorAll(".module-banner, .subtab-bar, .surface-card, .bento-metric-orb, .note-card")
        );
        const topLevelBoxes = [];

        candidates.forEach((el) => {
            const hasStaggeredAncestor = topLevelBoxes.some((parent) => parent !== el && parent.contains(el));
            if (!hasStaggeredAncestor) {
                topLevelBoxes.push(el);
            }
        });

        topLevelBoxes.forEach((el, idx) => {
            const clamped = Math.min(idx, MAX_STAGGER_INDEX);
            el.classList.add("stagger-box");
            el.style.setProperty("--stagger-i", String(clamped));
            if (clamped > maxIdx) maxIdx = clamped;
        });
    }

    // Match CSS timing: 200ms base delay + (maxIdx * 110ms) + 680ms rise + 90ms buffer
    const computedDuration = 200 + maxIdx * 110 + 770;
    return Math.min(2500, Math.max(VIEW_ENTER_DURATION_MS, computedDuration));
}

// ============================================================================
// NAVIGATION & GLITCH-FREE RENDERING ENGINE
// ============================================================================

function renderActiveView({ scrollTop = false, animate = false } = {}) {
    const mount = document.getElementById("main-view-container");
    if (!mount || !state.userId) return;

    const targetView = VIEW_RENDERERS[state.activeView] ? state.activeView : "home";
    const isNewView = lastRenderedView !== targetView;
    const shouldAnimate = animate || isNewView;

    if (lastRenderedView && lastRenderedView !== targetView) {
        cleanupViewResources(lastRenderedView);
    }

    lastRenderedView = targetView;

    clearTimeout(animLockTimer);
    if (shouldAnimate) {
        mount.classList.remove("no-view-anim");
    } else {
        mount.classList.add("no-view-anim");
    }

    try {
        VIEW_RENDERERS[targetView](mount, navigateTo, { animate: shouldAnimate });

        if (shouldAnimate) {
            const lockDuration = applyAutoStaggerToView(mount);
            viewAnimLockUntil = Date.now() + lockDuration;
            animLockTimer = setTimeout(() => {
                mount.classList.add("no-view-anim");
            }, lockDuration + 40);
        }

        if (scrollTop) {
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    } catch (err) {
        console.error(`LumaLife render error in view "${targetView}":`, err);
        mount.innerHTML = `
            <div class="surface-card rounded-[28px] p-8 text-center space-y-3">
                <div class="text-4xl">⚠️</div>
                <h2 class="font-display font-bold text-lg">Something went wrong loading this section</h2>
                <p class="text-xs muted-text">Try refreshing or returning to Home.</p>
                <button type="button" id="recover-home-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs">Return Home</button>
            </div>
        `;
        mount.querySelector("#recover-home-btn")?.addEventListener("click", () => navigateTo("home"));
    }
}

export function navigateTo(viewId) {
    const validView = VIEW_RENDERERS[viewId] ? viewId : "home";
    const changed = state.activeView !== validView;

    clearTimeout(initialRevealRenderTimer);

    if (changed) {
        if (lastRenderedView) cleanupViewResources(lastRenderedView);
        setActiveView(validView);
    }

    if (window.location.hash !== `#${validView}`) {
        try {
            history.replaceState(null, "", `#${validView}`);
        } catch (_) {
            // Ignore restricted history contexts (e.g., file://)
        }
    }

    clearTimeout(renderDebounceTimer);
    renderActiveView({ scrollTop: changed, animate: changed });
}

function scheduleViewRender() {
    clearTimeout(renderDebounceTimer);

    // Wait for any active box-by-box entrance wave to finish before silent live-data sync
    const remainingAnimMs = Math.max(0, viewAnimLockUntil - Date.now());
    const delay = Math.max(130, remainingAnimMs + 40);

    renderDebounceTimer = setTimeout(() => {
        // Avoid interrupting an active text input inside main-view-container
        const activeEl = document.activeElement;
        const mount = document.getElementById("main-view-container");
        const isTypingInView = activeEl
            && mount?.contains(activeEl)
            && ["INPUT", "TEXTAREA"].includes(activeEl.tagName)
            && activeEl.type !== "checkbox"
            && activeEl.type !== "range";

        if (isTypingInView) return;
        renderActiveView({ scrollTop: false, animate: false });
    }, delay);
}

function scheduleNotificationRecompute() {
    clearTimeout(alertDebounceTimer);
    alertDebounceTimer = setTimeout(() => {
        if (state.householdId) {
            computeAllNotifications();
        }
    }, 140);
}

// ============================================================================
// APP BOOTSTRAP
// ============================================================================

document.addEventListener("DOMContentLoaded", () => {
    // 1. Restore saved Light/Dark mode, spatial environment & accent before first paint
    hydrateLocalAppearance();

    // 2. Guard against missing Firebase configuration
    if (configError) {
        revealAppShell();
        document.body.innerHTML = `
            <div class="min-h-screen flex items-center justify-center p-6 text-center relative z-10">
                <div class="surface-card rounded-[30px] p-8 max-w-md space-y-3">
                    <div class="text-4xl">⚠️</div>
                    <h1 class="font-display text-xl font-extrabold">Firebase Configuration Missing</h1>
                    <p class="text-sm muted-text">Check <code>js/firebase.js</code> to verify your Firebase project settings.</p>
                </div>
            </div>
        `;
        return;
    }

    // 3. Respect initial URL hash if valid (e.g., #people, #money)
    const hashView = window.location.hash.replace("#", "").trim();
    if (hashView && VIEW_RENDERERS[hashView]) {
        setActiveView(hashView);
    }

    // Support browser hash navigation cleanly
    window.addEventListener("hashchange", () => {
        const nextHash = window.location.hash.replace("#", "").trim();
        if (nextHash && VIEW_RENDERERS[nextHash] && nextHash !== state.activeView) {
            navigateTo(nextHash);
        }
    });

    // 4. Initialize persistent spatial UI shell (Hover Orb Rail, Topbar, Search, Quick Add, Inbox, Drawers)
    initUICore(navigateTo);

    // 5. Subscribe to global reactive state for alerts and silent live view refreshes
    subscribeState((changedKey) => {
        if (changedKey === "reset") {
            cleanupAllModuleResources();
            clearTimeout(renderDebounceTimer);
            clearTimeout(animLockTimer);
            clearTimeout(initialRevealRenderTimer);
            lastRenderedView = null;
            viewAnimLockUntil = 0;
            return;
        }

        if (ALERT_TRIGGER_KEYS.has(changedKey)) {
            scheduleNotificationRecompute();
        }

        if (!state.userId) return;

        const deps = VIEW_DEPENDENCIES[state.activeView] || VIEW_DEPENDENCIES.home;
        if (deps.has(changedKey)) {
            scheduleViewRender();
        }
    });

    // 6. Initialize Firebase Auth & Household Provisioning
    setupAuthentication({
        onAuthenticated: () => {
            // Clear the load overlay first, then trigger the box-by-box wave so every box is visibly seen arriving
            revealAppShell();
            scheduleNotificationRecompute();
            clearTimeout(initialRevealRenderTimer);
            viewAnimLockUntil = Date.now() + VIEW_ENTER_DURATION_MS + 200;
            initialRevealRenderTimer = setTimeout(() => {
                renderActiveView({ scrollTop: false, animate: true });
            }, 130);
        },
        onSignedOut: () => {
            cleanupAllModuleResources();
            clearTimeout(renderDebounceTimer);
            clearTimeout(animLockTimer);
            clearTimeout(initialRevealRenderTimer);
            lastRenderedView = null;
            viewAnimLockUntil = 0;
            const mount = document.getElementById("main-view-container");
            if (mount) {
                mount.classList.remove("no-view-anim");
                mount.innerHTML = "";
            }
            setTimeout(revealAppShell, 120);
        },
        onNotify: (msg, type) => showToast(msg, type)
    });

    // 7. Safety fallback so load overlay always clears even on slow networks
    setTimeout(revealAppShell, 1400);
});