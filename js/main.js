import { configError } from "./firebase.js";
import {
    state,
    subscribeState,
    setActiveView,
    saveUserPrefs,
    hydrateLocalAppearance
} from "./state.js";
import { setupAuthentication } from "./auth.js";
import { computeAllNotifications } from "./rules-engine.js";
import { initUICore, showToast } from "./ui-core.js";
import { shouldShowNavView } from "./life-stage.js";

import { renderDashboard } from "./modules/dashboard.js";
import { renderPeople } from "./modules/people.js";
import { renderMyDay, renderCalendar } from "./modules/planner.js";
import { renderHealth, cleanupHealthTimers } from "./modules/health.js";
import { renderBabyCare, cleanupBabyCareTimers } from "./modules/baby-care.js";
import { renderMeals } from "./modules/meals.js";
import { renderSchoolWork, cleanupSchoolWorkTimers } from "./modules/school-work.js";
import { renderMoney, cleanupMoneyCharts } from "./modules/money.js";
import { renderHomeManager } from "./modules/home-manager.js";
import { renderNotes, renderGoals } from "./modules/notes-goals.js";
import { renderMoreModules, cleanupMoreTimers } from "./modules/more-modules.js";
import { renderPetCare } from "./modules/pet-care.js";

const VIEW_RENDERERS = {
    "home":        renderDashboard,
    "my-day":      renderMyDay,
    "calendar":    renderCalendar,
    "people":      renderPeople,
    "baby-care":   renderBabyCare,
    "pet-care":    renderPetCare,
    "health":      renderHealth,
    "meals":       renderMeals,
    "school-work": renderSchoolWork,
    "money":       renderMoney,
    "household":   renderHomeManager,
    "notes":       renderNotes,
    "goals":       renderGoals,
    "more":        renderMoreModules
};

const TRACKER_CONTROLLED_VIEWS = [
    "baby-care",
    "pet-care",
    "health",
    "meals",
    "school-work",
    "money",
    "household",
    "goals"
];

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

const NAV_VISIBILITY_TRIGGER_KEYS = new Set([
    "all",
    "listenersReady",
    "profiles",
    "activeProfileId",
    "userPrefs"
]);

const VIEW_DEPENDENCIES = {
    "home":        new Set(["all", "listenersReady", "household", "userPrefs", "activeProfileId", "profiles", "tasks", "reminders", "mealPlans", "healthLogs", "schoolWork", "finance", "homeItems", "goals", "habits", "inbox", "notifications"]),
    "my-day":      new Set(["all", "listenersReady", "activeProfileId", "profiles", "tasks", "mealPlans", "healthLogs"]),
    "calendar":    new Set(["all", "listenersReady", "activeProfileId", "profiles", "tasks", "reminders", "schoolWork"]),
    "people":      new Set(["all", "listenersReady", "household", "activeProfileId", "profiles"]),
    "baby-care":   new Set(["all", "listenersReady", "activeProfileId", "profiles", "healthLogs", "pantry", "mealPlans", "recipes"]),
    "pet-care":    new Set(["all", "listenersReady", "activeProfileId", "profiles", "extras", "tasks", "reminders", "healthLogs"]),
    "health":      new Set(["all", "listenersReady", "userPrefs", "activeProfileId", "profiles", "healthLogs", "mealPlans", "recipes", "tasks"]),
    "meals":       new Set(["all", "listenersReady", "activeProfileId", "profiles", "mealPlans", "healthLogs", "recipes", "pantry", "groceries"]),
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
// LONG-PRESS DRAG & REORDER ENGINE FOR LEFT SIDEBAR NAVIGATION (#sidebar-nav)
// ============================================================================

const LONG_PRESS_MS = 380;
const MOVE_CANCEL_PX = 9;

let defaultSidebarNavOrder = [];
let navDragInitialized = false;

function getSidebarNavButtons() {
    const nav = document.getElementById("sidebar-nav");
    if (!nav) return [];
    return Array.from(nav.querySelectorAll(":scope > .nav-item[data-view]"));
}

function getCurrentDomNavOrder() {
    return getSidebarNavButtons().map((btn) => btn.dataset.view).filter(Boolean);
}

function isCustomSidebarOrder(orderArr) {
    if (!Array.isArray(orderArr) || orderArr.length === 0 || defaultSidebarNavOrder.length === 0) {
        return false;
    }
    const current = getCurrentDomNavOrder();
    if (current.length !== defaultSidebarNavOrder.length) return false;
    return current.some((id, idx) => id !== defaultSidebarNavOrder[idx]);
}

function syncResetOrderButtonVisibility() {
    const btn = document.getElementById("reset-sidebar-order-btn");
    if (!btn) return;
    const hasCustom = isCustomSidebarOrder(state.userPrefs.sidebarNavOrder);
    btn.classList.toggle("hidden", !hasCustom);
}

function applySidebarNavOrder(preferredOrder = state.userPrefs.sidebarNavOrder) {
    const nav = document.getElementById("sidebar-nav");
    if (!nav) return;

    const buttons = getSidebarNavButtons();
    if (buttons.length === 0) return;

    if (defaultSidebarNavOrder.length === 0) {
        defaultSidebarNavOrder = buttons.map((b) => b.dataset.view);
    }

    const byView = new Map(buttons.map((b) => [b.dataset.view, b]));
    const cleanPreferred = Array.isArray(preferredOrder) ? preferredOrder : [];
    const targetOrder = [];
    const seen = new Set();

    cleanPreferred.forEach((viewId) => {
        if (byView.has(viewId) && !seen.has(viewId)) {
            targetOrder.push(viewId);
            seen.add(viewId);
        }
    });

    defaultSidebarNavOrder.forEach((viewId) => {
        if (byView.has(viewId) && !seen.has(viewId)) {
            targetOrder.push(viewId);
            seen.add(viewId);
        }
    });

    buttons.forEach((b) => {
        const viewId = b.dataset.view;
        if (!seen.has(viewId)) {
            targetOrder.push(viewId);
            seen.add(viewId);
        }
    });

    const currentOrder = buttons.map((b) => b.dataset.view);
    const orderChanged = targetOrder.some((id, idx) => id !== currentOrder[idx]);

    if (orderChanged) {
        const resetBtn = document.getElementById("reset-sidebar-order-btn");
        targetOrder.forEach((viewId) => {
            const el = byView.get(viewId);
            if (!el) return;
            if (resetBtn && resetBtn.parentElement === nav) {
                nav.insertBefore(el, resetBtn);
            } else {
                nav.appendChild(el);
            }
        });
    }

    syncResetOrderButtonVisibility();
}

function initSidebarDragReorder() {
    if (navDragInitialized) return;
    const nav = document.getElementById("sidebar-nav");
    const sidebar = document.getElementById("app-sidebar");
    if (!nav || !sidebar) return;
    navDragInitialized = true;

    defaultSidebarNavOrder = getCurrentDomNavOrder();

    // Inject subtle floating "Drag to reorder" pill (visible only while dragging)
    let banner = document.getElementById("nav-reorder-banner");
    if (!banner) {
        banner = document.createElement("div");
        banner.id = "nav-reorder-banner";
        banner.className = "nav-reorder-banner hidden";
        banner.setAttribute("aria-live", "polite");
        banner.innerHTML = `<span>↕</span><span>Drag to rearrange</span>`;
        nav.parentElement?.insertBefore(banner, nav);
    }

    // Inject unobtrusive "Reset Order" button at the bottom of #sidebar-nav (only shown when customized)
    let resetBtn = document.getElementById("reset-sidebar-order-btn");
    if (!resetBtn) {
        resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.id = "reset-sidebar-order-btn";
        resetBtn.className = "nav-reset-order-btn sidebar-label hidden";
        resetBtn.title = "Restore default menu order";
        resetBtn.innerHTML = `<span>↺</span><span>Reset Menu Order</span>`;
        nav.appendChild(resetBtn);

        resetBtn.addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();
            applySidebarNavOrder([]);
            await saveUserPrefs({ sidebarNavOrder: [] });
            showToast("Menu order restored to default!", "info");
        });
    }

    // Apply any locally saved order immediately before Firestore finishes hydrating
    applySidebarNavOrder(state.userPrefs.sidebarNavOrder);

    let holdTimer = null;
    let pressItem = null;
    let pressPointerId = null;
    let pressStartX = 0;
    let pressStartY = 0;

    let isDragging = false;
    let dragItem = null;
    let dragGhost = null;
    let dragOffsetY = 0;
    let dragStartOrder = [];
    let latestClientY = 0;
    let autoScrollRaf = null;
    let suppressClickUntil = 0;

    const clearHoldTimer = () => {
        if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
        }
        if (pressItem) {
            pressItem.classList.remove("is-hold-pressing");
        }
    };

    const stopAutoScroll = () => {
        if (autoScrollRaf !== null) {
            cancelAnimationFrame(autoScrollRaf);
            autoScrollRaf = null;
        }
    };

    const isItemVisibleInNav = (el) => {
        if (!el || el === dragItem) return false;
        if (el.classList.contains("tracker-hidden") || el.classList.contains("hidden")) return false;
        const rect = el.getBoundingClientRect();
        return rect.height > 0 && rect.width > 0;
    };

    const updateGhostAndReorder = (clientY) => {
        if (!isDragging || !dragItem || !dragGhost) return;
        latestClientY = clientY;

        const navRect = nav.getBoundingClientRect();
        const ghostHeight = dragGhost.offsetHeight || 48;
        const clampedTop = Math.max(
            navRect.top - 10,
            Math.min(navRect.bottom - ghostHeight + 10, clientY - dragOffsetY)
        );
        dragGhost.style.top = `${clampedTop}px`;

        const pointerMidY = clampedTop + ghostHeight / 2;
        const siblings = getSidebarNavButtons().filter(isItemVisibleInNav);

        for (const sib of siblings) {
            const r = sib.getBoundingClientRect();
            const mid = r.top + r.height / 2;
            const dragRect = dragItem.getBoundingClientRect();

            if (pointerMidY < mid && dragRect.top > r.top) {
                nav.insertBefore(dragItem, sib);
                break;
            } else if (pointerMidY > mid && dragRect.top < r.top) {
                nav.insertBefore(dragItem, sib.nextElementSibling);
                break;
            }
        }
    };

    const runAutoScrollLoop = () => {
        if (!isDragging) {
            autoScrollRaf = null;
            return;
        }
        const navRect = nav.getBoundingClientRect();
        const edgeZone = 44;
        let delta = 0;

        if (latestClientY < navRect.top + edgeZone) {
            delta = -Math.ceil(((navRect.top + edgeZone) - latestClientY) / 5);
        } else if (latestClientY > navRect.bottom - edgeZone) {
            delta = Math.ceil((latestClientY - (navRect.bottom - edgeZone)) / 5);
        }

        if (delta !== 0) {
            nav.scrollTop += delta;
            updateGhostAndReorder(latestClientY);
        }

        autoScrollRaf = requestAnimationFrame(runAutoScrollLoop);
    };

    const beginDrag = (item, clientY) => {
        clearHoldTimer();
        isDragging = true;
        dragItem = item;
        dragStartOrder = getCurrentDomNavOrder();
        latestClientY = clientY;

        if (navigator.vibrate) {
            try { navigator.vibrate(18); } catch (_) { /* ignore */ }
        }

        sidebar.classList.add("is-reordering-nav");
        banner.classList.remove("hidden");

        // Measure after locking rail width open so ghost matches expanded pill width
        const rect = item.getBoundingClientRect();
        dragOffsetY = Math.max(8, Math.min(rect.height - 8, clientY - rect.top));

        dragGhost = item.cloneNode(true);
        dragGhost.removeAttribute("id");
        dragGhost.classList.remove("is-hold-pressing", "gaze-target");
        dragGhost.classList.add("nav-drag-ghost");
        dragGhost.style.left = `${rect.left}px`;
        dragGhost.style.top = `${rect.top}px`;
        dragGhost.style.width = `${rect.width}px`;
        document.body.appendChild(dragGhost);

        item.classList.add("is-drag-placeholder");

        stopAutoScroll();
        autoScrollRaf = requestAnimationFrame(runAutoScrollLoop);
    };

    const finishDrag = async ({ cancel = false } = {}) => {
        clearHoldTimer();
        stopAutoScroll();

        pressItem = null;
        pressPointerId = null;

        if (!isDragging) return;

        const droppedItem = dragItem;
        isDragging = false;
        dragItem = null;
        suppressClickUntil = Date.now() + 420;

        if (dragGhost) {
            dragGhost.remove();
            dragGhost = null;
        }

        sidebar.classList.remove("is-reordering-nav");
        banner.classList.add("hidden");

        if (droppedItem) {
            droppedItem.classList.remove("is-drag-placeholder");
        }

        if (cancel) {
            applySidebarNavOrder(dragStartOrder);
            return;
        }

        const nextOrder = getCurrentDomNavOrder();
        const changed = nextOrder.some((id, idx) => id !== dragStartOrder[idx]);

        if (droppedItem) {
            droppedItem.classList.remove("just-reordered");
            void droppedItem.offsetWidth;
            droppedItem.classList.add("just-reordered");
            setTimeout(() => droppedItem.classList.remove("just-reordered"), 450);
        }

        if (changed) {
            const matchesDefault = nextOrder.every((id, idx) => id === defaultSidebarNavOrder[idx]);
            const toSave = matchesDefault ? [] : nextOrder;
            syncResetOrderButtonVisibility();
            await saveUserPrefs({ sidebarNavOrder: toSave });
            showToast("Menu order saved!", "success");
        }
    };

    // Suppress navigation click immediately after a long-press drag
    nav.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil || isDragging) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    // Block native mobile long-press context menu on nav pills
    nav.addEventListener("contextmenu", (e) => {
        if (e.target.closest(".nav-item[data-view]")) {
            e.preventDefault();
        }
    });

    nav.addEventListener("pointerdown", (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
        const item = e.target.closest(".nav-item[data-view]");
        if (!item || !nav.contains(item)) return;

        clearHoldTimer();
        pressItem = item;
        pressPointerId = e.pointerId;
        pressStartX = e.clientX;
        pressStartY = e.clientY;
        item.classList.add("is-hold-pressing");

        holdTimer = setTimeout(() => {
            if (pressItem === item) {
                beginDrag(item, pressStartY);
            }
        }, LONG_PRESS_MS);
    });

    window.addEventListener("pointermove", (e) => {
        if (isDragging) {
            updateGhostAndReorder(e.clientY);
            return;
        }
        if (holdTimer && pressItem && e.pointerId === pressPointerId) {
            const dx = e.clientX - pressStartX;
            const dy = e.clientY - pressStartY;
            if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
                clearHoldTimer();
                pressItem = null;
                pressPointerId = null;
            }
        }
    }, { passive: true });

    // Non-passive touchmove locks scroll ONLY once long-press drag is active (keeps iPhone smooth)
    window.addEventListener("touchmove", (e) => {
        if (!isDragging || !e.touches?.length) return;
        e.preventDefault();
        updateGhostAndReorder(e.touches[0].clientY);
    }, { passive: false });

    window.addEventListener("pointerup", () => {
        if (isDragging) {
            finishDrag({ cancel: false });
        } else {
            clearHoldTimer();
            pressItem = null;
            pressPointerId = null;
        }
    });

    window.addEventListener("pointercancel", (e) => {
        // On iOS touch, ignore pointercancel if already actively dragging (touchend handles drop)
        if (isDragging && e.pointerType === "touch") return;
        if (isDragging) {
            finishDrag({ cancel: false });
        } else {
            clearHoldTimer();
            pressItem = null;
            pressPointerId = null;
        }
    });

    window.addEventListener("touchend", () => {
        if (isDragging) {
            finishDrag({ cancel: false });
        } else {
            clearHoldTimer();
            pressItem = null;
            pressPointerId = null;
        }
    });

    window.addEventListener("touchcancel", () => {
        if (isDragging) {
            finishDrag({ cancel: false });
        } else {
            clearHoldTimer();
            pressItem = null;
            pressPointerId = null;
        }
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isDragging) {
            finishDrag({ cancel: true });
        }
    });
}

// ============================================================================
// VIEW LIFECYCLE & NAVIGATION
// ============================================================================

function cleanupViewResources(viewId) {
    if (viewId === "health") cleanupHealthTimers();
    else if (viewId === "baby-care") cleanupBabyCareTimers();
    else if (viewId === "school-work") cleanupSchoolWorkTimers();
    else if (viewId === "money") cleanupMoneyCharts();
    else if (viewId === "more") cleanupMoreTimers();
}

function cleanupAllModuleResources() {
    cleanupHealthTimers();
    cleanupBabyCareTimers();
    cleanupSchoolWorkTimers();
    cleanupMoneyCharts();
    cleanupMoreTimers();
}

function syncTrackerNavVisibility() {
    TRACKER_CONTROLLED_VIEWS.forEach((viewId) => {
        const isVisible = shouldShowNavView(viewId, state.profiles, state.activeProfileId);
        document.querySelectorAll(`[data-view="${viewId}"]`).forEach((btn) => {
            if (btn.closest("#modal-overlay") || btn.closest("#drawer-overlay")) return;
            btn.classList.toggle("tracker-hidden", !isVisible);
            btn.setAttribute("aria-hidden", isVisible ? "false" : "true");
        });
    });

    applySidebarNavOrder(state.userPrefs.sidebarNavOrder);

    if (
        state.listenersReady
        && TRACKER_CONTROLLED_VIEWS.includes(state.activeView)
        && !shouldShowNavView(state.activeView, state.profiles, state.activeProfileId)
    ) {
        navigateTo("home");
    }
}

function revealAppShell() {
    if (shellRevealed) return;
    shellRevealed = true;
    requestAnimationFrame(() => {
        document.body.classList.add("loaded");
    });
}

function applyAutoStaggerToView(mount) {
    if (!mount) return VIEW_ENTER_DURATION_MS;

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

    const computedDuration = 200 + maxIdx * 110 + 770;
    return Math.min(2500, Math.max(VIEW_ENTER_DURATION_MS, computedDuration));
}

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
        console.error(`NestKnot render error in view "${targetView}":`, err);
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
        }
    }

    clearTimeout(renderDebounceTimer);
    renderActiveView({ scrollTop: changed, animate: changed });
}

function scheduleViewRender() {
    clearTimeout(renderDebounceTimer);

    const remainingAnimMs = Math.max(0, viewAnimLockUntil - Date.now());
    const delay = Math.max(130, remainingAnimMs + 40);

    renderDebounceTimer = setTimeout(() => {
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

document.addEventListener("DOMContentLoaded", () => {
    hydrateLocalAppearance();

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

    const hashView = window.location.hash.replace("#", "").trim();
    if (hashView && VIEW_RENDERERS[hashView]) {
        setActiveView(hashView);
    }

    window.addEventListener("hashchange", () => {
        const nextHash = window.location.hash.replace("#", "").trim();
        if (nextHash && VIEW_RENDERERS[nextHash] && nextHash !== state.activeView) {
            navigateTo(nextHash);
        }
    });

    initUICore(navigateTo);
    initSidebarDragReorder();
    syncTrackerNavVisibility();

    subscribeState((changedKey) => {
        if (changedKey === "reset") {
            cleanupAllModuleResources();
            clearTimeout(renderDebounceTimer);
            clearTimeout(animLockTimer);
            clearTimeout(initialRevealRenderTimer);
            lastRenderedView = null;
            viewAnimLockUntil = 0;
            syncTrackerNavVisibility();
            return;
        }

        if (NAV_VISIBILITY_TRIGGER_KEYS.has(changedKey)) {
            syncTrackerNavVisibility();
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

    setupAuthentication({
        onAuthenticated: () => {
            revealAppShell();
            syncTrackerNavVisibility();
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
            syncTrackerNavVisibility();
            const mount = document.getElementById("main-view-container");
            if (mount) {
                mount.classList.remove("no-view-anim");
                mount.innerHTML = "";
            }
            setTimeout(revealAppShell, 120);
        },
        onNotify: (msg, type) => showToast(msg, type)
    });

    setTimeout(revealAppShell, 1400);
});
