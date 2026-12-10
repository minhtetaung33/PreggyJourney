// ============================================================================
// LumaLife — Application Bootstrap, Router & Real-Time Lifecycle Orchestrator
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

let lastRenderedView = null;
let renderDebounceTimer = null;
let alertDebounceTimer = null;

// ============================================================================
// NAVIGATION, CLEANUP & DEBOUNCED RENDERING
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

function renderActiveView({ scrollTop = false } = {}) {
    const mount = document.getElementById("main-view-container");
    if (!mount || !state.userId) return;

    const targetView = VIEW_RENDERERS[state.activeView] ? state.activeView : "home";

    if (lastRenderedView && lastRenderedView !== targetView) {
        cleanupViewResources(lastRenderedView);
    }

    lastRenderedView = targetView;

    try {
        VIEW_RENDERERS[targetView](mount, navigateTo);
        if (scrollTop) {
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    } catch (err) {
        console.error(`LumaLife render error in view "${targetView}":`, err);
        mount.innerHTML = `
            <div class="surface-card rounded-3xl p-8 text-center space-y-3">
                <div class="text-4xl">⚠️</div>
                <h2 class="font-display font-bold text-lg">Something went wrong loading this section</h2>
                <p class="text-xs muted-text">Try refreshing or returning to Home.</p>
                <button type="button" id="recover-home-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">Return Home</button>
            </div>
        `;
        mount.querySelector("#recover-home-btn")?.addEventListener("click", () => navigateTo("home"));
    }
}

export function navigateTo(viewId) {
    const validView = VIEW_RENDERERS[viewId] ? viewId : "home";
    const changed = state.activeView !== validView;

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
    renderActiveView({ scrollTop: changed });
}

function scheduleViewRender() {
    clearTimeout(renderDebounceTimer);
    renderDebounceTimer = setTimeout(() => {
        // Avoid interrupting an open modal or active text input inside main-view-container
        const activeEl = document.activeElement;
        const mount = document.getElementById("main-view-container");
        const isTypingInView = activeEl
            && mount?.contains(activeEl)
            && ["INPUT", "TEXTAREA"].includes(activeEl.tagName)
            && activeEl.type !== "checkbox"
            && activeEl.type !== "range";

        if (isTypingInView) return;
        renderActiveView({ scrollTop: false });
    }, 65);
}

function scheduleNotificationRecompute() {
    clearTimeout(alertDebounceTimer);
    alertDebounceTimer = setTimeout(() => {
        if (state.householdId) {
            computeAllNotifications();
        }
    }, 100);
}

// ============================================================================
// APP BOOTSTRAP
// ============================================================================

document.addEventListener("DOMContentLoaded", () => {
    // 1. Restore saved Light/Dark mode & accent theme before first paint
    hydrateLocalAppearance();

    // 2. Guard against missing Firebase configuration
    if (configError) {
        document.body.classList.add("loaded");
        document.body.innerHTML = `
            <div class="min-h-screen flex items-center justify-center p-6 text-center">
                <div class="surface-card rounded-3xl p-8 max-w-md space-y-3">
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

    // 4. Initialize persistent UI shell (Sidebar, Topbar, Search, Quick Add, Inbox, Drawers)
    initUICore(navigateTo);

    // 5. Subscribe to global reactive state for alerts and active view refreshes
    subscribeState((changedKey) => {
        if (changedKey === "reset") {
            cleanupAllModuleResources();
            lastRenderedView = null;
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
            renderActiveView({ scrollTop: false });
            scheduleNotificationRecompute();
        },
        onSignedOut: () => {
            cleanupAllModuleResources();
            lastRenderedView = null;
            const mount = document.getElementById("main-view-container");
            if (mount) mount.innerHTML = "";
        },
        onNotify: (msg, type) => showToast(msg, type)
    });

    // 7. Reveal workspace by fading out soft load overlay
    setTimeout(() => {
        document.body.classList.add("loaded");
    }, 280);
});