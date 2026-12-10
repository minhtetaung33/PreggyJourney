// ============================================================================
// LumaLife — Core UI Shell, Modals, Drawers, Search, Quick Add & Life Inbox
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateCol,
    addDoc,
    deleteDoc,
    serverTimestamp
} from "./firebase.js";

import {
    NAV_MODULES,
    THEMES,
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
    saveUserPrefs,
    isAdmin,
    getTodayISO,
    escapeHtml,
    formatDateShort,
    getProfileById
} from "./state.js";

import {
    joinHouseholdByCode,
    updateHouseholdName,
    regenerateHouseholdInviteCode,
    updateMemberRoleAndPermissions,
    removeMemberFromHousehold
} from "./auth.js";

import {
    runUniversalSearch,
    evaluateCustomRules
} from "./rules-engine.js";

let navigateHandler = null;
let clockInterval = null;
let currentDrawerMode = null; // 'inbox' | 'notifications' | null

// ============================================================================
// 1. INITIALIZATION & GLOBAL EVENT BINDINGS
// ============================================================================

export function initUICore(onNavigate) {
    navigateHandler = onNavigate;

    setupSidebarAndNav();
    setupTopbarControls();
    setupUniversalSearch();
    setupModalsAndDrawer();
    startLiveClock();

    // Keep shell badges, profile dropdown, household name, and open drawers live-synced
    subscribeState((changedKey) => {
        if (["profiles", "activeProfileId", "reset"].includes(changedKey)) {
            syncProfileDropdown();
        }
        if (["household", "reset"].includes(changedKey)) {
            syncHouseholdHeader();
        }
        if (["userPrefs", "activeView"].includes(changedKey)) {
            syncNavigationUI();
            syncAppearanceIcon();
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
    syncProfileDropdown();
    syncInboxBadge();
    syncNotificationBadge();
}

function goToView(viewId) {
    if (!viewId) return;
    setActiveView(viewId);
    closeMobileSidebar();
    if (typeof navigateHandler === "function") {
        navigateHandler(viewId);
    }
}

// ============================================================================
// 2. SIDEBAR, MOBILE NAV & NAVIGATION CUSTOMIZATION
// ============================================================================

function setupSidebarAndNav() {
    const sidebar = document.getElementById("app-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");

    document.getElementById("brand-home-btn")?.addEventListener("click", () => goToView("home"));

    document.getElementById("sidebar-collapse-btn")?.addEventListener("click", () => {
        const nextCollapsed = !state.userPrefs.sidebarCollapsed;
        saveUserPrefs({ sidebarCollapsed: nextCollapsed });
    });

    document.getElementById("mobile-menu-btn")?.addEventListener("click", () => {
        sidebar?.classList.add("mobile-open");
        backdrop?.classList.remove("hidden");
    });

    document.getElementById("mobile-sidebar-close-btn")?.addEventListener("click", closeMobileSidebar);
    backdrop?.addEventListener("click", closeMobileSidebar);

    // Sidebar navigation buttons
    document.querySelectorAll("#sidebar-nav .nav-item").forEach((btn) => {
        btn.addEventListener("click", () => goToView(btn.dataset.view));
    });

    // Mobile bottom navigation buttons
    document.querySelectorAll("#mobile-bottom-nav .mobile-nav-item").forEach((btn) => {
        btn.addEventListener("click", () => goToView(btn.dataset.view));
    });

    document.getElementById("customize-nav-btn")?.addEventListener("click", () => {
        closeMobileSidebar();
        openCustomizeNavModal();
    });

    document.getElementById("household-settings-btn")?.addEventListener("click", () => {
        closeMobileSidebar();
        openHouseholdSettingsModal();
    });
}

function closeMobileSidebar() {
    document.getElementById("app-sidebar")?.classList.remove("mobile-open");
    document.getElementById("sidebar-backdrop")?.classList.add("hidden");
}

export function syncNavigationUI() {
    const sidebar = document.getElementById("app-sidebar");
    if (sidebar) {
        sidebar.classList.toggle("collapsed", !!state.userPrefs.sidebarCollapsed);
    }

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
        roleEl.textContent = state.user.isAnonymous ? `${roleLabel} • Guest Session` : `${roleLabel} • Synced`;
    }
}

export function syncProfileDropdown() {
    const select = document.getElementById("global-profile-select");
    if (!select) return;

    const options = [`<option value="all">🏡 All Household</option>`];
    state.profiles.forEach((p) => {
        options.push(`<option value="${escapeHtml(p.id)}">${escapeHtml(p.avatar || "👤")} ${escapeHtml(p.name)}</option>`);
    });
    select.innerHTML = options.join("");
    select.value = state.activeProfileId || "all";
}

export function renderProfileSelectOptions(selectedId = "all", includeAll = true) {
    const opts = [];
    if (includeAll) {
        opts.push(`<option value="all" ${selectedId === "all" ? "selected" : ""}>🏡 All Household / Shared</option>`);
    }
    state.profiles.forEach((p) => {
        opts.push(`<option value="${escapeHtml(p.id)}" ${selectedId === p.id ? "selected" : ""}>${escapeHtml(p.avatar || "👤")} ${escapeHtml(p.name)}</option>`);
    });
    return opts.join("");
}

// ============================================================================
// 3. TOPBAR CONTROLS, LIVE CLOCK & APPEARANCE
// ============================================================================

function setupTopbarControls() {
    // Global profile switcher
    document.getElementById("global-profile-select")?.addEventListener("change", (e) => {
        setActiveProfile(e.target.value);
        const prof = getProfileById(e.target.value);
        showToast(prof ? `Viewing workspace for ${prof.name}` : "Viewing full household", "info");
    });

    // Inbox & Notifications
    document.getElementById("inbox-btn")?.addEventListener("click", openLifeInboxDrawer);
    document.getElementById("notification-bell-btn")?.addEventListener("click", openNotificationsDrawer);

    // Appearance modal
    document.getElementById("theme-picker-btn")?.addEventListener("click", openAppearanceModal);

    // Quick Add Floating Button
    document.getElementById("quick-add-fab")?.addEventListener("click", () => openQuickAddModal("task"));

    // User Menu Dropdown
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
    const iconEl = document.getElementById("theme-mode-icon");
    if (iconEl) {
        iconEl.textContent = state.userPrefs.mode === "dark" ? "🌙" : "🎨";
    }
}

// ============================================================================
// 4. UNIVERSAL SEARCH (DESKTOP POPOVER + CTRL+K + MOBILE MODAL)
// ============================================================================

function setupUniversalSearch() {
    const input = document.getElementById("universal-search-input");
    const resultsBox = document.getElementById("universal-search-results");

    const renderResultsInto = (container, queryText, onPick) => {
        const results = runUniversalSearch(queryText);
        if (!queryText || queryText.trim().length < 2) {
            container.innerHTML = `<p class="text-xs muted-text text-center py-4">Type at least 2 characters to search across your entire platform.</p>`;
            return;
        }
        if (results.length === 0) {
            container.innerHTML = `<p class="text-xs muted-text text-center py-4">No matches found for "${escapeHtml(queryText)}".</p>`;
            return;
        }
        container.innerHTML = results.map((r, idx) => `
            <button type="button" data-search-idx="${idx}" class="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
                <span class="text-lg flex-shrink-0">${escapeHtml(r.icon)}</span>
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold truncate">${escapeHtml(r.title)}</p>
                    <p class="text-xs muted-text truncate">${escapeHtml(r.subtitle || "")}</p>
                </div>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(r.badge)}</span>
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
                goToView(item.view);
            });
            resultsBox.classList.remove("hidden");
        });

        document.addEventListener("click", (e) => {
            if (!resultsBox.contains(e.target) && e.target !== input) {
                resultsBox.classList.add("hidden");
            }
        });
    }

    // Keyboard shortcut: Ctrl+K / Cmd+K
    document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            if (input && window.innerWidth >= 640) {
                input.focus();
            } else {
                openMobileSearchModal(renderResultsInto);
            }
        }
        if (e.key === "Escape") {
            closeModal();
            closeDrawer();
            resultsBox?.classList.add("hidden");
        }
    });

    document.getElementById("mobile-search-btn")?.addEventListener("click", () => {
        openMobileSearchModal(renderResultsInto);
    });
}

function openMobileSearchModal(renderResultsInto) {
    openModal("🔍 Universal Search", `
        <div class="space-y-3">
            <input type="search" id="mobile-search-input" class="app-input w-full px-4 py-2.5 rounded-xl text-sm" placeholder="Search tasks, people, recipes, bills, notes..." autofocus>
            <div id="mobile-search-list" class="max-h-80 overflow-y-auto custom-scroll space-y-1">
                <p class="text-xs muted-text text-center py-4">Type at least 2 characters to search across all modules.</p>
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
                    goToView(item.view);
                });
            });
        }
    });
}

// ============================================================================
// 5. REUSABLE MODAL, DRAWER, TOAST & SPARKLE APIs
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

    panel.className = `modal-panel surface-card rounded-3xl w-full ${maxWidth} max-h-[88vh] flex flex-col shadow-2xl border app-border overflow-hidden`;
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;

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
    setTimeout(() => modal.classList.add("hidden"), 230);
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
    setTimeout(() => backdrop?.classList.add("hidden"), 260);
}

export function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const iconMap = { success: "✅", error: "⚠️", warning: "🔔", info: "✨" };
    const toast = document.createElement("div");
    toast.className = "toast-item";
    toast.innerHTML = `<span>${iconMap[type] || "✨"}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => toast.remove(), 260);
    }, 3200);
}

export function createSparkleAnimation(x, y) {
    const container = document.getElementById("sparkle-container");
    if (!container) return;
    for (let i = 0; i < 6; i++) {
        const sp = document.createElement("div");
        sp.className = "sparkle";
        const offsetX = (Math.random() - 0.5) * 44;
        const offsetY = (Math.random() - 0.5) * 44;
        sp.style.left = `${x + offsetX}px`;
        sp.style.top = `${y + offsetY}px`;
        container.appendChild(sp);
        setTimeout(() => sp.remove(), 900);
    }
}

// ============================================================================
// 6. UNIVERSAL QUICK ADD MODAL (+ BUTTON)
// ============================================================================

const QUICK_ADD_TYPES = [
    { id: "task",        label: "Task",        icon: "✅" },
    { id: "appointment", label: "Appointment", icon: "🩺" },
    { id: "reminder",    label: "Reminder",    icon: "🔔" },
    { id: "inbox",       label: "Life Inbox",  icon: "📥" },
    { id: "expense",     label: "Expense",     icon: "💰" },
    { id: "grocery",     label: "Shopping",    icon: "🛒" },
    { id: "homework",    label: "Homework",    icon: "📚" },
    { id: "note",        label: "Note / Doc",  icon: "📓" },
    { id: "event",       label: "Event",       icon: "🎉" }
];

export function openQuickAddModal(initialType = "task") {
    let selectedType = initialType;
    const today = getTodayISO();

    const buildFormFields = (type) => {
        const profileSelect = `
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">For Person</label>
                <select name="profileId" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    ${renderProfileSelectOptions(state.activeProfileId, true)}
                </select>
            </div>
        `;

        if (type === "task" || type === "appointment") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">${type === "appointment" ? "Appointment Title" : "Task Title"}</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="${type === "appointment" ? "e.g., Pediatric Checkup with Dr. Lee" : "e.g., Pay electricity bill"}">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${today}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Time</label>
                        <input type="time" name="time" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                        <select name="category" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            ${TASK_CATEGORIES.map((c) => `<option value="${c.id}" ${(type === "appointment" && c.id === "Appointment") ? "selected" : ""}>${c.icon} ${c.id}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Priority</label>
                        <select name="priority" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            <option value="low">Low</option>
                            <option value="medium" selected>Medium</option>
                            <option value="high">High</option>
                        </select>
                    </div>
                </div>
                ${type === "appointment" ? `<input name="location" class="app-input w-full px-3.5 py-2 rounded-xl text-sm" placeholder="Clinic / Location / Contact (optional)">` : ""}
                ${profileSelect}
            `;
        }

        if (type === "reminder") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Reminder Title</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Passport Renewal or Mom's Birthday">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Type</label>
                        <select name="remType" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            ${REMINDER_TYPES.map((r) => `<option value="${r.id}">${r.icon} ${r.label}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${today}" required class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Repeat</label>
                        <select name="recurring" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            <option value="once">One-Time</option>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                        </select>
                    </div>
                    ${profileSelect}
                </div>
            `;
        }

        if (type === "expense") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Description</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Weekly Groceries">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Amount ($)</label>
                        <input type="number" step="0.01" min="0.01" name="amount" required class="app-input w-full px-3 py-2 rounded-xl text-sm" placeholder="45.00">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="date" value="${today}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                        <select name="category" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            ${FINANCE_CATEGORIES.filter((c) => c !== "Income / Salary").map((c) => `<option value="${c}">${c}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Scope</label>
                        <select name="scope" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            <option value="household">Shared Household</option>
                            <option value="personal">Strictly Private (Only Me)</option>
                        </select>
                    </div>
                </div>
            `;
        }

        if (type === "grocery") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Shopping / Grocery Item</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Organic Milk, Diapers, Dish Soap">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                        <select name="category" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                            <option value="Produce">🥦 Produce</option>
                            <option value="Dairy & Eggs">🥛 Dairy &amp; Eggs</option>
                            <option value="Protein">🍗 Meat &amp; Protein</option>
                            <option value="Pantry">🥫 Pantry &amp; Grains</option>
                            <option value="Household">🧻 Household</option>
                            <option value="Baby & Kids">🍼 Baby &amp; Kids</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Quantity</label>
                        <input type="number" name="quantity" value="1" min="1" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                </div>
            `;
        }

        if (type === "homework") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Assignment / Exam Title</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Chapter 4 Math Worksheet">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Subject / Course</label>
                        <input name="subject" class="app-input w-full px-3 py-2 rounded-xl text-sm" placeholder="e.g., Math, Biology">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Due Date</label>
                        <input type="date" name="dueDate" value="${today}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                </div>
                ${profileSelect}
            `;
        }

        if (type === "note") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Title</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Note or Document Title">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Content / Reference Link</label>
                    <textarea name="content" rows="3" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Write details or paste a document link..."></textarea>
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="isPrivate" class="app-checkbox">
                    <span>🔒 Keep strictly private (stored in my personal private vault)</span>
                </label>
            `;
        }

        if (type === "event") {
            return `
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Event Name</label>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Saturday Family Picnic">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Date</label>
                        <input type="date" name="dueDate" value="${today}" class="app-input w-full px-3 py-2 rounded-xl text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1 muted-text">Location</label>
                        <input name="location" class="app-input w-full px-3 py-2 rounded-xl text-sm" placeholder="Park / Home">
                    </div>
                </div>
                ${profileSelect}
            `;
        }

        // Default: Life Inbox capture
        return `
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Quick Capture (Organize Later in Life Inbox)</label>
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Call dentist next week, buy printer ink...">
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Notes (Optional)</label>
                <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-xl text-sm" placeholder="Extra details..."></textarea>
            </div>
        `;
    };

    openModal("⚡ Quick Add", `
        <div class="space-y-4">
            <div id="qa-type-pills" class="flex flex-wrap gap-1.5">
                ${QUICK_ADD_TYPES.map((t) => `
                    <button type="button" data-qa-type="${t.id}" class="qa-pill px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${t.id === selectedType ? "app-pill" : "btn-secondary"}">
                        ${t.icon} ${t.label}
                    </button>
                `).join("")}
            </div>
            <form id="quick-add-form" class="space-y-3.5">
                <div id="qa-fields" class="space-y-3">${buildFormFields(selectedType)}</div>
                <div class="flex gap-2.5 pt-2">
                    <button type="button" id="qa-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-xl text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-xl text-sm">Save Item</button>
                </div>
            </form>
        </div>
    `, {
        onMount: (bodyEl) => {
            const fieldsEl = bodyEl.querySelector("#qa-fields");
            bodyEl.querySelectorAll(".qa-pill").forEach((pill) => {
                pill.addEventListener("click", () => {
                    selectedType = pill.dataset.qaType;
                    bodyEl.querySelectorAll(".qa-pill").forEach((p) => {
                        p.className = `qa-pill px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${p.dataset.qaType === selectedType ? "app-pill" : "btn-secondary"}`;
                    });
                    fieldsEl.innerHTML = buildFormFields(selectedType);
                });
            });

            bodyEl.querySelector("#qa-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#quick-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(e.target);
                const data = Object.fromEntries(fd.entries());

                try {
                    if (selectedType === "task" || selectedType === "appointment") {
                        await addDoc(householdCol(state.householdId, "tasks"), {
                            title: data.title.trim(),
                            date: data.date || today,
                            time: data.time || "",
                            category: selectedType === "appointment" ? "Appointment" : (data.category || "Personal"),
                            priority: data.priority || "medium",
                            location: data.location || "",
                            profileId: data.profileId || "all",
                            completed: false,
                            subtasks: [],
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "reminder") {
                        await addDoc(householdCol(state.householdId, "reminders"), {
                            title: data.title.trim(),
                            type: data.remType || "family_event",
                            date: data.date,
                            recurring: data.recurring || "once",
                            profileId: data.profileId || "all",
                            completed: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "expense") {
                        const amount = parseFloat(data.amount) || 0;
                        const isPersonal = data.scope === "personal";
                        const targetCol = isPersonal
                            ? privateCol(state.userId, "finance")
                            : householdCol(state.householdId, "finance");
                        await addDoc(targetCol, {
                            recordType: "expense",
                            title: data.title.trim(),
                            amount,
                            category: data.category || "Other",
                            date: data.date || today,
                            scope: isPersonal ? "personal" : "household",
                            ownerUid: state.userId,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                        await evaluateCustomRules("expense_added", {
                            title: data.title.trim(),
                            amount,
                            category: data.category
                        }, showToast);
                    } else if (selectedType === "grocery") {
                        await addDoc(householdCol(state.householdId, "groceries"), {
                            name: data.title.trim(),
                            category: data.category || "Pantry",
                            quantity: Number(data.quantity) || 1,
                            checked: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "homework") {
                        await addDoc(householdCol(state.householdId, "schoolWork"), {
                            kind: "homework",
                            title: data.title.trim(),
                            subject: data.subject || "General",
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
                    } else if (selectedType === "note") {
                        const isPriv = fd.get("isPrivate") === "on";
                        const colRef = isPriv
                            ? privateCol(state.userId, "notes")
                            : householdCol(state.householdId, "notes");
                        await addDoc(colRef, {
                            title: data.title.trim(),
                            content: data.content.trim(),
                            noteType: "note",
                            color: "lavender",
                            isPrivate: isPriv,
                            isVault: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    } else if (selectedType === "event") {
                        await addDoc(householdCol(state.householdId, "extras"), {
                            moduleType: "event",
                            title: data.title.trim(),
                            dueDate: data.dueDate || today,
                            location: data.location || "",
                            profileId: data.profileId || "all",
                            completed: false,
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
                    showToast("Added successfully!", "success");
                } catch (err) {
                    console.error("Quick Add save error:", err);
                    showToast("Could not save item. Check permissions and try again.", "error");
                }
            });
        }
    });
}

// ============================================================================
// 7. LIFE INBOX DRAWER (CAPTURE NOW, ORGANIZE LATER)
// ============================================================================

function syncInboxBadge() {
    const badge = document.getElementById("inbox-badge");
    if (!badge) return;
    const count = state.inbox.length;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.toggle("hidden", count === 0);
}

export function openLifeInboxDrawer() {
    openDrawer("📥 Life Inbox", "", { mode: "inbox" });
    renderLifeInboxBody();
}

function renderLifeInboxBody() {
    const bodyEl = document.getElementById("side-drawer-body");
    if (!bodyEl) return;

    bodyEl.innerHTML = `
        <div class="space-y-4">
            <form id="inbox-quick-capture" class="flex gap-2">
                <input id="inbox-new-input" required class="app-input flex-1 px-3.5 py-2.5 rounded-xl text-sm" placeholder="Capture a thought, task, item, or link...">
                <button type="submit" class="btn-primary px-4 rounded-xl text-sm">Add</button>
            </form>

            <p class="text-xs muted-text">Drop anything here quickly, then file each item into the right module when you're ready.</p>

            <div class="space-y-2.5">
                ${state.inbox.length === 0 ? `
                    <div class="subtle-card p-6 text-center">
                        <div class="text-3xl mb-2">✨</div>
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
                            <button class="inbox-del-btn icon-btn p-1 rounded-lg text-rose-500" title="Delete">✕</button>
                        </div>
                        <div class="flex flex-wrap gap-1.5 pt-1 border-t app-border">
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-lg" data-dest="task">→ Today's Task</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-lg" data-dest="grocery">→ Grocery</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-lg" data-dest="note">→ Note</button>
                            <button class="inbox-move-btn btn-secondary text-[11px] font-semibold px-2.5 py-1 rounded-lg" data-dest="reminder">→ Reminder</button>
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

    bodyEl.querySelectorAll(".inbox-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const id = btn.closest("[data-inbox-id]")?.dataset.inboxId;
            if (id && state.householdId) {
                await deleteDoc(householdDocRef(state.householdId, "inbox", id));
            }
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
                    checked: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            } else if (dest === "note") {
                await addDoc(householdCol(state.householdId, "notes"), {
                    title: item.title,
                    content: item.notes || item.title,
                    noteType: "note",
                    color: "teal",
                    isPrivate: false,
                    isVault: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            } else if (dest === "reminder") {
                await addDoc(householdCol(state.householdId, "reminders"), {
                    title: item.title,
                    type: "family_event",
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
// 8. NOTIFICATION CENTER DRAWER
// ============================================================================

function syncNotificationBadge() {
    const badge = document.getElementById("notification-badge");
    if (!badge) return;
    const count = state.notifications.length;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.classList.toggle("hidden", count === 0);
}

export function openNotificationsDrawer() {
    openDrawer("🔔 Notifications & Alerts", "", {
        mode: "notifications",
        actionsHtml: state.notifications.length > 0
            ? `<button id="drawer-clear-alerts" class="text-xs font-semibold text-rose-500 hover:underline">Dismiss All</button>`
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
            ? `<button id="drawer-clear-alerts" class="text-xs font-semibold text-rose-500 hover:underline">Dismiss All</button>`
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
                <div class="text-4xl mb-2">🎉</div>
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
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
                return `
                    <div class="subtle-card p-3.5 flex items-start gap-3 cursor-pointer hover:border-indigo-400 transition-all" data-alert-view="${escapeHtml(alert.targetView)}" data-alert-id="${escapeHtml(alert.id)}">
                        <span class="text-xl flex-shrink-0 mt-0.5">${escapeHtml(alert.icon)}</span>
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${badgeClass}">${escapeHtml(alert.category)}</span>
                                <button type="button" class="dismiss-single-alert text-xs muted-text hover:text-rose-500 px-1" title="Dismiss">✕</button>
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
            if (e.target.closest(".dismiss-single-alert")) {
                state.dismissedNotificationIds.add(card.dataset.alertId);
                state.notifications = state.notifications.filter((n) => n.id !== card.dataset.alertId);
                syncNotificationBadge();
                renderNotificationsBody();
                return;
            }
            closeDrawer();
            goToView(card.dataset.alertView || "home");
        });
    });
}

// ============================================================================
// 9. APPEARANCE (LIGHT/DARK + 5 THEMES) & CUSTOMIZE MENU MODALS
// ============================================================================

export function openAppearanceModal() {
    const currentMode = state.userPrefs.mode || "light";
    const currentTheme = state.userPrefs.theme || "lavender";

    openModal("🎨 Appearance & Themes", `
        <div class="space-y-6">
            <div>
                <p class="text-xs font-bold uppercase tracking-wider muted-text mb-2.5">Display Mode</p>
                <div class="grid grid-cols-2 gap-3">
                    <button type="button" data-mode-pick="light" class="p-3.5 rounded-2xl border text-left transition-all ${currentMode === "light" ? "app-pill" : "subtle-card"}">
                        <span class="text-xl block mb-1">☀️</span>
                        <span class="font-bold text-sm block">Light Mode</span>
                        <span class="text-xs muted-text">Bright, clean &amp; airy</span>
                    </button>
                    <button type="button" data-mode-pick="dark" class="p-3.5 rounded-2xl border text-left transition-all ${currentMode === "dark" ? "app-pill" : "subtle-card"}">
                        <span class="text-xl block mb-1">🌙</span>
                        <span class="font-bold text-sm block">Dark Mode</span>
                        <span class="text-xs muted-text">Calm &amp; easy on eyes</span>
                    </button>
                </div>
            </div>

            <div>
                <p class="text-xs font-bold uppercase tracking-wider muted-text mb-2.5">Color Theme</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${THEMES.map((t) => `
                        <button type="button" data-theme-pick="${t.id}" class="flex items-center gap-3 p-3 rounded-2xl border transition-all ${currentTheme === t.id ? "app-pill" : "subtle-card"}">
                            <span class="w-8 h-8 rounded-xl flex-shrink-0 shadow-sm" style="background: ${t.swatch};"></span>
                            <span class="font-bold text-sm">${escapeHtml(t.name)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>
        </div>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-mode-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    saveUserPrefs({ mode: btn.dataset.modePick });
                    openAppearanceModal();
                });
            });
            bodyEl.querySelectorAll("[data-theme-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    saveUserPrefs({ theme: btn.dataset.themePick });
                    openAppearanceModal();
                });
            });
        }
    });
}

export function openCustomizeNavModal() {
    const hiddenSet = new Set(state.userPrefs.hiddenNavModules || []);

    openModal("⚙️ Customize Navigation Menu", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Choose which modules appear in your sidebar. Hidden modules are never deleted—you can turn them back on anytime.</p>
            <div class="space-y-2">
                ${NAV_MODULES.map((m) => `
                    <label class="subtle-card px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                        <span class="flex items-center gap-2.5 text-sm font-semibold">
                            <span>${m.icon}</span>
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
            <button id="save-nav-prefs-btn" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Navigation</button>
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
                showToast("Navigation menu updated!", "success");
            });
        }
    });
}

// ============================================================================
// 10. HOUSEHOLD SHARING, INVITE CODES & ROLE PERMISSIONS MODAL
// ============================================================================

export function openHouseholdSettingsModal() {
    const hh = state.household;
    const canAdmin = isAdmin();
    const memberRoles = hh?.memberRoles || {};
    const memberNames = hh?.memberNames || {};
    const memberPerms = hh?.memberPermissions || {};

    openModal("🤝 Household Sharing & Permissions", `
        <div class="space-y-5">
            <!-- Household Name & Invite Code -->
            <div class="subtle-card p-4 space-y-3">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-bold uppercase tracking-wider muted-text">Active Household</span>
                    <span class="text-xs font-bold px-2.5 py-0.5 rounded-full app-pill capitalize">${escapeHtml(state.currentRole)}</span>
                </div>
                <div class="flex gap-2">
                    <input id="hh-name-input" class="app-input flex-1 px-3 py-2 rounded-xl text-sm font-semibold" value="${escapeHtml(hh?.name || "My Household")}" ${canAdmin ? "" : "disabled"}>
                    ${canAdmin ? `<button id="hh-save-name-btn" class="btn-primary px-4 rounded-xl text-xs">Save</button>` : ""}
                </div>
                <div class="pt-2 border-t app-border flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p class="text-xs muted-text">Household Invite Code</p>
                        <p id="hh-invite-code-display" class="font-mono text-lg font-extrabold tracking-widest">${escapeHtml(hh?.inviteCode || "--------")}</p>
                    </div>
                    <div class="flex gap-2">
                        <button id="hh-copy-code-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">📋 Copy</button>
                        ${canAdmin ? `<button id="hh-regen-code-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold">🔄 New Code</button>` : ""}
                    </div>
                </div>
            </div>

            <!-- Join Another Household -->
            <div class="subtle-card p-4 space-y-2.5">
                <p class="text-xs font-bold uppercase tracking-wider muted-text">Join a Family Household</p>
                <p class="text-xs muted-text">Have an invite code from your partner, parent, or roommate? Enter it below.</p>
                <form id="hh-join-form" class="flex gap-2">
                    <input id="hh-join-code-input" required class="app-input flex-1 px-3 py-2 rounded-xl text-sm font-mono uppercase" placeholder="Enter 8-char code">
                    <button type="submit" class="btn-primary px-4 rounded-xl text-xs">Join</button>
                </form>
            </div>

            <!-- Member Roles & Privacy Enforcement -->
            <div class="space-y-2.5">
                <p class="text-xs font-bold uppercase tracking-wider muted-text">Members &amp; Backend Permissions (${Object.keys(memberRoles).length})</p>
                ${Object.entries(memberRoles).map(([uid, role]) => {
                    const isSelfRow = uid === state.userId;
                    const isOwnerRow = uid === hh?.ownerId;
                    const linkedProfile = state.profiles.find((p) => p.linkedUid === uid);
                    const display = linkedProfile?.name || memberNames[uid] || (isSelfRow ? "You" : `Member (${uid.slice(0, 6)})`);
                    const perms = memberPerms[uid] || {};

                    return `
                        <div class="subtle-card p-3.5 space-y-2.5" data-member-uid="${escapeHtml(uid)}">
                            <div class="flex items-center justify-between gap-2">
                                <div>
                                    <p class="text-sm font-bold">${escapeHtml(display)} ${isSelfRow ? '<span class="text-xs muted-text">(You)</span>' : ""}</p>
                                    <p class="text-[11px] muted-text">${isOwnerRow ? "Household Owner" : `Role: ${role}`}</p>
                                </div>
                                ${canAdmin && !isOwnerRow ? `
                                    <button type="button" class="hh-remove-member-btn btn-danger px-2.5 py-1 rounded-lg text-xs font-semibold">Remove</button>
                                ` : ""}
                            </div>
                            ${canAdmin && !isOwnerRow ? `
                                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t app-border">
                                    <div>
                                        <label class="block text-[10px] font-bold muted-text mb-1">Role</label>
                                        <select class="hh-role-select app-input w-full px-2 py-1.5 rounded-lg text-xs">
                                            ${HOUSEHOLD_ROLES.filter((r) => r.id !== "owner").map((r) => `<option value="${r.id}" ${role === r.id ? "selected" : ""}>${r.label}</option>`).join("")}
                                        </select>
                                    </div>
                                    <div>
                                        <label class="block text-[10px] font-bold muted-text mb-1">Health Access</label>
                                        <select class="hh-health-perm app-input w-full px-2 py-1.5 rounded-lg text-xs">
                                            <option value="default" ${(perms.health || "default") === "default" ? "selected" : ""}>Role Default</option>
                                            <option value="view" ${perms.health === "view" ? "selected" : ""}>View Shared</option>
                                            <option value="edit" ${perms.health === "edit" ? "selected" : ""}>View &amp; Edit</option>
                                            <option value="none" ${perms.health === "none" ? "selected" : ""}>Restricted</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label class="block text-[10px] font-bold muted-text mb-1">Finance Access</label>
                                        <select class="hh-finance-perm app-input w-full px-2 py-1.5 rounded-lg text-xs">
                                            <option value="default" ${(perms.finance || "default") === "default" ? "selected" : ""}>Role Default</option>
                                            <option value="view" ${perms.finance === "view" ? "selected" : ""}>View Shared</option>
                                            <option value="edit" ${perms.finance === "edit" ? "selected" : ""}>View &amp; Edit</option>
                                            <option value="none" ${perms.finance === "none" ? "selected" : ""}>Restricted</option>
                                        </select>
                                    </div>
                                </div>
                                <button type="button" class="hh-save-member-btn btn-secondary w-full py-1.5 rounded-lg text-xs font-semibold">Save Member Permissions</button>
                            ` : ""}
                        </div>
                    `;
                }).join("")}
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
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
                try {
                    await joinHouseholdByCode(code);
                    closeModal();
                } catch (err) {
                    showToast(err.message || "Could not join household.", "error");
                }
            });

            bodyEl.querySelectorAll(".hh-save-member-btn").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const card = btn.closest("[data-member-uid]");
                    const targetUid = card.dataset.memberUid;
                    const newRole = card.querySelector(".hh-role-select").value;
                    const healthPerm = card.querySelector(".hh-health-perm").value;
                    const financePerm = card.querySelector(".hh-finance-perm").value;
                    await updateMemberRoleAndPermissions(targetUid, newRole, {
                        health: healthPerm,
                        finance: financePerm
                    });
                });
            });

            bodyEl.querySelectorAll(".hh-remove-member-btn").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const card = btn.closest("[data-member-uid]");
                    const targetUid = card.dataset.memberUid;
                    if (!confirm("Remove this member from the household?")) return;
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