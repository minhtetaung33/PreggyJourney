// ============================================================================
// NestKnot — Meals, Smart Groceries, Food Inventory & Recipes Module
// Bought Date + Expiry Tracking • Kawaii Product Icons • Auto Grocery→Inventory
// Edit Everything • Cute Yes/No Delete Confirmation • Household Allergy Guard
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import {
    MEAL_CATALOG,
    getNutritionTargetsForProfile
} from "../data-catalog.js";

import {
    state,
    getPrimaryProfile,
    getTodayISO,
    getWeekId,
    formatDateShort,
    escapeHtml
} from "../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    showToast,
    createSparkleAnimation
} from "../ui-core.js";

import {
    renderKawaiiIcon,
    renderProductIcon,
    renderProductIconPicker,
    bindProductIconPicker,
    guessProductIcon
} from "../avatars.js";

const MEAL_SLOTS = [
    { key: "breakfast", label: "Breakfast", kwIcon: "my-day" },
    { key: "snackAM",   label: "AM Snack",  kwIcon: "meals" },
    { key: "lunch",     label: "Lunch",     kwIcon: "meals" },
    { key: "snackPM",   label: "PM Snack",  kwIcon: "more" },
    { key: "dinner",    label: "Dinner",    kwIcon: "home" }
];

const WEEK_DAYS = [
    { key: "monday",    short: "Mon", full: "Monday" },
    { key: "tuesday",   short: "Tue", full: "Tuesday" },
    { key: "wednesday", short: "Wed", full: "Wednesday" },
    { key: "thursday",  short: "Thu", full: "Thursday" },
    { key: "friday",    short: "Fri", full: "Friday" },
    { key: "saturday",  short: "Sat", full: "Saturday" },
    { key: "sunday",    short: "Sun", full: "Sunday" }
];

const PRODUCT_CATEGORIES = [
    "Produce",
    "Dairy & Eggs",
    "Protein",
    "Bakery",
    "Pantry",
    "Frozen",
    "Snacks",
    "Beverages",
    "Baby & Kids",
    "Household",
    "Health"
];

const STORAGE_LOCATIONS = ["Fridge", "Freezer", "Pantry", "Counter"];

const DEFAULT_SHELF_LIFE_DAYS = {
    "Produce": 7,
    "Dairy & Eggs": 10,
    "Protein": 4,
    "Bakery": 5,
    "Frozen": 60,
    "Pantry": 90,
    "Snacks": 60,
    "Beverages": 30,
    "Baby & Kids": 120,
    "Household": 365,
    "Health": 180
};

const DEFAULT_STORAGE_BY_CATEGORY = {
    "Produce": "Fridge",
    "Dairy & Eggs": "Fridge",
    "Protein": "Fridge",
    "Bakery": "Counter",
    "Frozen": "Freezer",
    "Pantry": "Pantry",
    "Snacks": "Pantry",
    "Beverages": "Fridge",
    "Baby & Kids": "Pantry",
    "Household": "Pantry",
    "Health": "Pantry"
};

let activeSubtab = "planner"; // 'planner' | 'groceries' | 'pantry' | 'recipes'
let currentWeekDate = new Date();
let grocerySearch = "";
let groceryCategoryFilter = "all";
let pantrySearch = "";
let pantryFilter = "all"; // 'all' | 'soon' | 'expired' | 'Fridge' | 'Freezer' | 'Pantry' | 'Counter'
let pantrySort = "expiry"; // 'expiry' | 'bought' | 'name'
let recipeSearch = "";

// ============================================================================
// DATE, FRESHNESS & ALLERGY HELPERS
// ============================================================================

function addDaysISO(baseIso, days) {
    const [y, m, d] = (baseIso || getTodayISO()).split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
    return getTodayISO(dt);
}

function diffDaysFromToday(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return null;
    const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatWeekRangeLabel(dateObj) {
    const mondayIso = getWeekId(dateObj);
    const [y, m, d] = mondayIso.split("-").map(Number);
    const mon = new Date(y, m - 1, d);
    const sun = new Date(y, m - 1, d + 6);
    const opts = { month: "short", day: "numeric" };
    return `${mon.toLocaleDateString(undefined, opts)} – ${sun.toLocaleDateString(undefined, opts)}`;
}

function getFreshnessInfo(expiryIso) {
    const diff = diffDaysFromToday(expiryIso);
    if (diff === null) {
        return { status: "none", label: "No expiry set", cls: "bought-pill" };
    }
    if (diff < 0) {
        const ago = Math.abs(diff);
        return {
            status: "expired",
            label: `Expired ${ago}d ago (${formatDateShort(expiryIso)})`,
            cls: "freshness-pill freshness-expired"
        };
    }
    if (diff === 0) {
        return {
            status: "soon",
            label: "Expires Today!",
            cls: "freshness-pill freshness-expired"
        };
    }
    if (diff <= 5) {
        return {
            status: "soon",
            label: `Expires in ${diff}d (${formatDateShort(expiryIso)})`,
            cls: "freshness-pill freshness-soon"
        };
    }
    return {
        status: "fresh",
        label: `Fresh • ${diff}d left (${formatDateShort(expiryIso)})`,
        cls: "freshness-pill freshness-fresh"
    };
}

function getHouseholdAllergies() {
    const list = [];
    (state.profiles || []).forEach((p) => {
        const raw = Array.isArray(p.allergies)
            ? p.allergies
            : String(p.allergies || "").split(",");
        raw.forEach((a) => {
            const clean = String(a || "").trim();
            if (clean) list.push({ allergen: clean, lower: clean.toLowerCase(), person: p.name });
        });
    });
    return list;
}

function findAllergyMatches(text) {
    const hay = String(text || "").toLowerCase();
    if (!hay) return [];
    return getHouseholdAllergies().filter((a) => hay.includes(a.lower));
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderMeals(container) {
    if (!container) return;

    const allergies = getHouseholdAllergies();
    const groceryCount = state.groceries.filter((g) => !g.checked).length;
    const pantryCount = state.pantry.length;
    const expiringCount = state.pantry.filter((item) => {
        const d = diffDaysFromToday(item.expiryDate);
        return d !== null && d <= 5;
    }).length;
    const recipeCount = state.recipes.length;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- Module Header Banner -->
            <section class="module-banner surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("meals", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <h1 class="font-display text-2xl font-extrabold tracking-tight">Meals, Groceries &amp; Food Inventory</h1>
                        <p class="text-xs sm:text-sm muted-text mt-0.5">
                            Plan weekly meals, check groceries to auto-stock your Food Inventory, and track purchase &amp; expiry dates.
                        </p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <button type="button" id="meals-add-grocery-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                        ${renderProductIcon("strawberry", { size: "xs" })}
                        <span>+ Grocery</span>
                    </button>
                    <button type="button" id="meals-add-pantry-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                        ${renderProductIcon("pantry", { size: "xs" })}
                        <span>+ Food Inventory</span>
                    </button>
                </div>
            </section>

            ${allergies.length > 0 ? `
                <div class="allergy-banner flex items-center gap-2.5 text-xs font-semibold">
                    <span>🛡️</span>
                    <span>Active Household Allergy Guard: ${allergies.map((a) => `${escapeHtml(a.allergen)} (${escapeHtml(a.person)})`).join(" • ")}</span>
                </div>
            ` : ""}

            <!-- Subtab Switcher -->
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="subtab-bar">
                    <button type="button" data-meals-tab="planner" class="subtab-btn inline-flex items-center gap-1.5 ${activeSubtab === "planner" ? "active font-bold" : ""}">
                        ${renderKawaiiIcon("calendar", { size: "xs", animate: false })}
                        <span>Meal Planner</span>
                    </button>
                    <button type="button" data-meals-tab="groceries" class="subtab-btn inline-flex items-center gap-1.5 ${activeSubtab === "groceries" ? "active font-bold" : ""}">
                        ${renderProductIcon("strawberry", { size: "xs" })}
                        <span>Groceries (${groceryCount})</span>
                    </button>
                    <button type="button" data-meals-tab="pantry" class="subtab-btn inline-flex items-center gap-1.5 ${activeSubtab === "pantry" ? "active font-bold" : ""}">
                        ${renderProductIcon("pantry", { size: "xs" })}
                        <span>Food Inventory (${pantryCount})${expiringCount > 0 ? ` • ${expiringCount}!` : ""}</span>
                    </button>
                    <button type="button" data-meals-tab="recipes" class="subtab-btn inline-flex items-center gap-1.5 ${activeSubtab === "recipes" ? "active font-bold" : ""}">
                        ${renderProductIcon("soup", { size: "xs" })}
                        <span>Recipes (${recipeCount})</span>
                    </button>
                </div>
            </div>

            <!-- Active Subtab Body -->
            <div id="meals-subtab-body">
                ${activeSubtab === "planner"   ? renderMealPlannerTab()
                : activeSubtab === "groceries" ? renderGroceriesTab()
                : activeSubtab === "pantry"    ? renderPantryTab()
                : renderRecipesTab()}
            </div>
        </div>
    `;

    bindMealsEvents(container);
}

// ============================================================================
// SUBTAB 1: WEEKLY MEAL PLANNER
// ============================================================================

function renderMealPlannerTab() {
    const weekId = getWeekId(currentWeekDate);
    const plan = state.mealPlans[weekId] || {};
    const primary = getPrimaryProfile();
    const targets = getNutritionTargetsForProfile(primary);

    // Estimate calories per day
    const catalogList = Array.isArray(MEAL_CATALOG) ? MEAL_CATALOG : [];
    const calMap = new Map();
    catalogList.forEach((m) => calMap.set(m.name, Number(m.calories) || 0));
    state.recipes.forEach((r) => {
        if (r.title) calMap.set(r.title, Number(r.calories) || 0);
    });

    return `
        <div class="surface-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2">
                    <button type="button" id="mp-prev-week" class="icon-btn w-9 h-9 rounded-full flex items-center justify-center font-bold" title="Previous Week">‹</button>
                    <span class="font-display font-extrabold text-sm sm:text-base px-2">${escapeHtml(formatWeekRangeLabel(currentWeekDate))}</span>
                    <button type="button" id="mp-next-week" class="icon-btn w-9 h-9 rounded-full flex items-center justify-center font-bold" title="Next Week">›</button>
                    <button type="button" id="mp-today-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-semibold">This Week</button>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs muted-text font-semibold">Daily Target (${escapeHtml(primary?.name || "Default")}): ${targets.calories} kcal</span>
                    <button type="button" id="mp-clear-week-btn" class="btn-danger px-3 py-1.5 rounded-full text-xs font-bold">Clear Week</button>
                </div>
            </div>

            <div class="overflow-x-auto custom-scroll pb-1">
                <div class="min-w-[820px] grid grid-cols-8 gap-2">
                    <div></div>
                    ${WEEK_DAYS.map((d) => {
                        let dayCal = 0;
                        MEAL_SLOTS.forEach((s) => {
                            const val = plan[s.key]?.[d.key];
                            if (val) dayCal += calMap.get(val) || 0;
                        });
                        return `
                            <div class="text-center pb-1">
                                <p class="font-display font-extrabold text-xs">${d.short}</p>
                                <p class="text-[10px] muted-text">${dayCal > 0 ? `${dayCal} kcal` : "—"}</p>
                            </div>
                        `;
                    }).join("")}

                    ${MEAL_SLOTS.map((slot) => `
                        <div class="flex items-center gap-1.5 pr-1 text-xs font-extrabold muted-text">
                            ${renderKawaiiIcon(slot.kwIcon, { size: "xs", animate: false })}
                            <span>${slot.label}</span>
                        </div>
                        ${WEEK_DAYS.map((day) => {
                            const mealVal = plan[slot.key]?.[day.key] || "";
                            const allergyHits = mealVal ? findAllergyMatches(mealVal) : [];
                            return `
                                <button
                                    type="button"
                                    data-meal-slot="${slot.key}"
                                    data-meal-day="${day.key}"
                                    class="meal-slot-card ${mealVal ? "filled" : ""} ${allergyHits.length > 0 ? "!border-rose-500" : ""}"
                                    title="Tap to edit ${slot.label} for ${day.full}"
                                >
                                    ${mealVal ? `
                                        <div class="flex flex-col items-center gap-1">
                                            ${renderProductIcon(mealVal, { size: "xs" })}
                                            <span class="text-[11px] font-bold leading-snug line-clamp-2">${escapeHtml(mealVal)}</span>
                                            ${allergyHits.length > 0 ? `<span class="text-[9px] font-extrabold text-rose-500">⚠️ ${escapeHtml(allergyHits[0].allergen)}</span>` : ""}
                                        </div>
                                    ` : `<span class="text-[11px] muted-text">+ Plan</span>`}
                                </button>
                            `;
                        }).join("")}
                    `).join("")}
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// SUBTAB 2: SMART GROCERIES (CHECK → AUTO-ADD TO FOOD INVENTORY)
// ============================================================================

function renderGroceriesTab() {
    const q = grocerySearch.trim().toLowerCase();
    const filtered = state.groceries
        .filter((g) => {
            if (groceryCategoryFilter !== "all" && (g.category || "Pantry") !== groceryCategoryFilter) return false;
            if (q && !(g.name || "").toLowerCase().includes(q) && !(g.category || "").toLowerCase().includes(q)) return false;
            return true;
        })
        .sort((a, b) => Number(Boolean(a.checked)) - Number(Boolean(b.checked)) || (a.name || "").localeCompare(b.name || ""));

    const unbought = filtered.filter((g) => !g.checked);
    const bought = filtered.filter((g) => g.checked);
    const totalChecked = state.groceries.filter((g) => g.checked).length;

    return `
        <div class="space-y-4">
            <!-- Quick Inline Add Grocery Card -->
            <form id="inline-add-grocery-form" class="surface-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Add to Shopping List</p>
                    <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">
                        ✓ Checking an item automatically stocks your Food Inventory!
                    </span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input name="name" required class="app-input sm:col-span-5 px-4 py-2.5 rounded-full text-sm" placeholder="e.g., Organic Milk, Strawberries, Avocados...">
                    <select name="category" class="app-input sm:col-span-3 px-3.5 py-2.5 rounded-full text-sm">
                        ${PRODUCT_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                    </select>
                    <input type="number" name="quantity" min="1" value="1" class="app-input sm:col-span-2 px-3.5 py-2.5 rounded-full text-sm text-center" title="Quantity">
                    <button type="submit" class="btn-primary sm:col-span-2 py-2.5 px-4 rounded-full text-sm">Add</button>
                </div>
            </form>

            <!-- Search & Category Filter Bar -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-2 flex-1">
                    <input type="search" id="grocery-search-input" value="${escapeHtml(grocerySearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-64" placeholder="Search groceries...">
                    <select id="grocery-cat-filter" class="app-input px-3.5 py-2 rounded-full text-xs font-semibold">
                        <option value="all" ${groceryCategoryFilter === "all" ? "selected" : ""}>All Categories</option>
                        ${PRODUCT_CATEGORIES.map((c) => `<option value="${c}" ${groceryCategoryFilter === c ? "selected" : ""}>${c}</option>`).join("")}
                    </select>
                </div>
                ${totalChecked > 0 ? `
                    <button type="button" id="grocery-clear-checked-btn" class="btn-danger px-3.5 py-2 rounded-full text-xs font-bold">
                        Clear Checked (${totalChecked})
                    </button>
                ` : ""}
            </div>

            <!-- Unchecked (To Buy) List -->
            <div class="surface-card p-5 space-y-3">
                <h2 class="font-display font-bold text-base">To Buy (${unbought.length})</h2>
                ${unbought.length === 0 ? `
                    <div class="subtle-card p-6 text-center">
                        <div class="mb-2 flex justify-center">${renderProductIcon("strawberry", { size: "lg" })}</div>
                        <p class="text-sm font-bold">Your shopping list is empty!</p>
                        <p class="text-xs muted-text mt-1">Add items above — when you check them off at the store, they automatically land in Food Inventory with today's purchase date.</p>
                    </div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        ${unbought.map((g) => renderGroceryRow(g)).join("")}
                    </div>
                `}

                ${bought.length > 0 ? `
                    <div class="pt-4 border-t app-border space-y-2.5">
                        <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Checked &amp; Stocked in Food Inventory (${bought.length})</p>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            ${bought.map((g) => renderGroceryRow(g)).join("")}
                        </div>
                    </div>
                ` : ""}
            </div>
        </div>
    `;
}

function renderGroceryRow(g) {
    const iconId = g.productIcon || guessProductIcon(g.name, g.category);
    const qty = Math.max(1, Number(g.quantity) || 1);
    const unitText = g.unit ? ` ${g.unit}` : "";

    return `
        <div class="subtle-card px-3.5 py-3 flex items-center gap-3 ${g.checked ? "opacity-75" : ""}" data-grocery-id="${escapeHtml(g.id)}">
            <input type="checkbox" class="app-checkbox grocery-check-toggle flex-shrink-0" ${g.checked ? "checked" : ""} title="${g.checked ? "Uncheck item" : "Check off & auto-add to Food Inventory"}">
            ${renderProductIcon(iconId, { category: g.category, size: "md" })}
            <div class="flex-1 min-w-0">
                <p class="text-sm font-bold truncate ${g.checked ? "line-through" : ""}">${escapeHtml(g.name)}</p>
                <div class="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] muted-text">
                    <span class="font-semibold">${escapeHtml(g.category || "Pantry")}</span>
                    <span>•</span>
                    <span>Qty ${qty}${escapeHtml(unitText)}</span>
                    ${g.checked && g.pantryItemId ? `<span class="freshness-pill freshness-fresh !py-0">✓ In Inventory</span>` : ""}
                </div>
                ${g.notes ? `<p class="text-[11px] muted-text truncate mt-0.5">${escapeHtml(g.notes)}</p>` : ""}
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
                <button type="button" class="grocery-edit-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Edit item">
                    ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                </button>
                <button type="button" class="grocery-del-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Delete item">
                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                </button>
            </div>
        </div>
    `;
}

// ============================================================================
// SUBTAB 3: FOOD INVENTORY (BOUGHT DATE + EXPIRY DATE + KAWAII PRODUCT ICONS)
// ============================================================================

function renderPantryTab() {
    const q = pantrySearch.trim().toLowerCase();
    const filtered = state.pantry
        .filter((item) => {
            if (q && !(item.name || "").toLowerCase().includes(q) && !(item.category || "").toLowerCase().includes(q)) return false;
            if (pantryFilter === "soon") {
                const d = diffDaysFromToday(item.expiryDate);
                return d !== null && d >= 0 && d <= 5;
            }
            if (pantryFilter === "expired") {
                const d = diffDaysFromToday(item.expiryDate);
                return d !== null && d < 0;
            }
            if (STORAGE_LOCATIONS.includes(pantryFilter)) {
                return (item.storage || "Pantry") === pantryFilter;
            }
            return true;
        })
        .sort((a, b) => {
            if (pantrySort === "name") return (a.name || "").localeCompare(b.name || "");
            if (pantrySort === "bought") return (b.boughtDate || "").localeCompare(a.boughtDate || "");
            // Default: soonest expiry first, no-expiry last
            const ea = a.expiryDate || "9999-12-31";
            const eb = b.expiryDate || "9999-12-31";
            return ea.localeCompare(eb);
        });

    const expiredCount = state.pantry.filter((i) => {
        const d = diffDaysFromToday(i.expiryDate);
        return d !== null && d < 0;
    }).length;
    const soonCount = state.pantry.filter((i) => {
        const d = diffDaysFromToday(i.expiryDate);
        return d !== null && d >= 0 && d <= 5;
    }).length;

    return `
        <div class="space-y-4">
            <!-- Filter, Search & Sort Controls -->
            <div class="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2">
                    <input type="search" id="pantry-search-input" value="${escapeHtml(pantrySearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-56" placeholder="Search food inventory...">
                    <select id="pantry-filter-select" class="app-input px-3.5 py-2 rounded-full text-xs font-semibold">
                        <option value="all" ${pantryFilter === "all" ? "selected" : ""}>All Items (${state.pantry.length})</option>
                        <option value="soon" ${pantryFilter === "soon" ? "selected" : ""}>Expiring Soon (${soonCount})</option>
                        <option value="expired" ${pantryFilter === "expired" ? "selected" : ""}>Expired (${expiredCount})</option>
                        ${STORAGE_LOCATIONS.map((loc) => `<option value="${loc}" ${pantryFilter === loc ? "selected" : ""}>${loc}</option>`).join("")}
                    </select>
                    <select id="pantry-sort-select" class="app-input px-3.5 py-2 rounded-full text-xs font-semibold">
                        <option value="expiry" ${pantrySort === "expiry" ? "selected" : ""}>Sort: Soonest Expiry</option>
                        <option value="bought" ${pantrySort === "bought" ? "selected" : ""}>Sort: Recently Bought</option>
                        <option value="name" ${pantrySort === "name" ? "selected" : ""}>Sort: A–Z</option>
                    </select>
                </div>
                <button type="button" id="pantry-open-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 flex-shrink-0">
                    ${renderProductIcon("pantry", { size: "xs" })}
                    <span>+ Add to Food Inventory</span>
                </button>
            </div>

            <!-- Inventory Grid -->
            ${filtered.length === 0 ? `
                <div class="surface-card p-10 text-center">
                    <div class="mb-3 flex justify-center">${renderProductIcon("pantry", { size: "lg" })}</div>
                    <p class="font-display font-bold text-base">No items in Food Inventory yet</p>
                    <p class="text-xs muted-text mt-1 mb-4">Add items directly with Bought &amp; Expiry dates, or check off items in Groceries to stock them automatically.</p>
                    <button type="button" id="pantry-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">+ Add First Food Item</button>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    ${filtered.map((item) => {
                        const iconId = item.productIcon || guessProductIcon(item.name, item.category);
                        const qty = Math.max(0, Number(item.quantity) || 1);
                        const unitStr = item.unit ? ` ${item.unit}` : "";
                        const freshness = getFreshnessInfo(item.expiryDate);

                        return `
                            <article class="surface-card p-4 flex flex-col justify-between gap-3" data-pantry-id="${escapeHtml(item.id)}">
                                <div class="flex items-start gap-3">
                                    ${renderProductIcon(iconId, { category: item.category, size: "lg" })}
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-start justify-between gap-2">
                                            <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight break-words">${escapeHtml(item.name)}</h3>
                                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(item.storage || "Pantry")}</span>
                                        </div>
                                        <p class="text-[11px] muted-text mt-0.5">${escapeHtml(item.category || "Pantry")} • Qty: <strong>${qty}${escapeHtml(unitStr)}</strong></p>

                                        <!-- Bought Date & Expiry Freshness Badges -->
                                        <div class="flex flex-wrap gap-1.5 mt-2">
                                            <span class="bought-pill" title="Date Purchased">
                                                🛍️ Bought: ${item.boughtDate ? escapeHtml(formatDateShort(item.boughtDate)) : "Not set"}
                                            </span>
                                            <span class="${freshness.cls}" title="Expiration Status">
                                                ⏳ ${escapeHtml(freshness.label)}
                                            </span>
                                        </div>
                                        ${item.notes ? `<p class="text-[11px] muted-text mt-1.5 break-words">${escapeHtml(item.notes)}</p>` : ""}
                                    </div>
                                </div>

                                <div class="pt-2.5 border-t app-border flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-1">
                                        <button type="button" class="pantry-qty-minus icon-btn w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center" title="Decrease quantity">−</button>
                                        <span class="text-xs font-extrabold px-1.5">${qty}</span>
                                        <button type="button" class="pantry-qty-plus icon-btn w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center" title="Increase quantity">+</button>
                                    </div>

                                    <div class="flex items-center gap-1.5">
                                        <button type="button" class="pantry-restock-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold" title="Add back to Groceries list">
                                            + Groceries
                                        </button>
                                        <button type="button" class="pantry-edit-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Edit item">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="pantry-del-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Delete item">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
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

// ============================================================================
// SUBTAB 4: RECIPES (ADD, EDIT EVERYTHING, ADD TO GROCERIES & CUTE DELETE)
// ============================================================================

function renderRecipesTab() {
    const q = recipeSearch.trim().toLowerCase();
    const list = state.recipes.filter((r) => {
        if (!q) return true;
        return (r.title || "").toLowerCase().includes(q)
            || (r.ingredients || "").toLowerCase().includes(q)
            || (r.mealType || "").toLowerCase().includes(q);
    });

    return `
        <div class="space-y-4">
            <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                <input type="search" id="recipe-search-input" value="${escapeHtml(recipeSearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-64" placeholder="Search recipes or ingredients...">
                <button type="button" id="recipe-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                    ${renderProductIcon("soup", { size: "xs" })}
                    <span>+ New Recipe</span>
                </button>
            </div>

            ${list.length === 0 ? `
                <div class="surface-card p-10 text-center">
                    <div class="mb-3 flex justify-center">${renderProductIcon("soup", { size: "lg" })}</div>
                    <p class="font-display font-bold text-base">No saved recipes yet</p>
                    <p class="text-xs muted-text mt-1 mb-4">Save family favorites, edit them anytime, or send their ingredients straight to Groceries.</p>
                    <button type="button" id="recipe-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">+ Add First Recipe</button>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${list.map((r) => {
                        const iconId = r.productIcon || guessProductIcon(r.title, r.mealType);
                        const allergyHits = findAllergyMatches(`${r.title} ${r.ingredients}`);
                        return `
                            <article class="surface-card p-5 flex flex-col justify-between gap-3" data-recipe-id="${escapeHtml(r.id)}">
                                <div class="space-y-2.5">
                                    <div class="flex items-start gap-3">
                                        ${renderProductIcon(iconId, { size: "lg" })}
                                        <div class="flex-1 min-w-0">
                                            <div class="flex items-start justify-between gap-2">
                                                <h3 class="font-display font-extrabold text-base leading-snug break-words">${escapeHtml(r.title)}</h3>
                                                <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(r.mealType || "Meal")}</span>
                                            </div>
                                            <p class="text-xs muted-text mt-0.5">
                                                ${r.prepTime ? `⏱️ ${escapeHtml(r.prepTime)}` : ""}${r.prepTime && r.calories ? " • " : ""}${r.calories ? `🔥 ${escapeHtml(String(r.calories))} kcal` : ""}
                                            </p>
                                            ${allergyHits.length > 0 ? `<p class="text-[11px] font-bold text-rose-500 mt-1">⚠️ Allergy Alert: ${allergyHits.map((a) => escapeHtml(a.allergen)).join(", ")}</p>` : ""}
                                        </div>
                                    </div>
                                    ${r.ingredients ? `
                                        <div class="subtle-card p-3">
                                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text mb-1">Ingredients</p>
                                            <p class="text-xs whitespace-pre-line break-words">${escapeHtml(r.ingredients)}</p>
                                        </div>
                                    ` : ""}
                                    ${r.instructions ? `
                                        <div class="subtle-card p-3">
                                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text mb-1">Steps</p>
                                            <p class="text-xs whitespace-pre-line break-words line-clamp-5">${escapeHtml(r.instructions)}</p>
                                        </div>
                                    ` : ""}
                                </div>

                                <div class="pt-2.5 border-t app-border flex flex-wrap items-center justify-between gap-2">
                                    <button type="button" class="recipe-to-groceries-btn btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">
                                        + Send Ingredients to Groceries
                                    </button>
                                    <div class="flex items-center gap-1.5">
                                        <button type="button" class="recipe-edit-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Edit recipe">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="recipe-del-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Delete recipe">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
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

// ============================================================================
// MODALS: ADD/EDIT FOOD INVENTORY, ADD/EDIT GROCERY, EDIT MEAL SLOT & RECIPES
// ============================================================================

function openFoodInventoryModal(existingItem = null) {
    const isEdit = Boolean(existingItem);
    const today = getTodayISO();
    const initialCat = existingItem?.category || "Produce";
    const initialIcon = existingItem?.productIcon || guessProductIcon(existingItem?.name || "", initialCat);
    const initialBought = existingItem?.boughtDate || today;
    const initialExpiry = existingItem?.expiryDate || "";
    const initialStorage = existingItem?.storage || DEFAULT_STORAGE_BY_CATEGORY[initialCat] || "Fridge";

    openModal(isEdit ? "Edit Food Inventory Item" : "Add to Food Inventory", `
        <form id="pantry-item-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Item Name</label>
                <input name="name" required value="${escapeHtml(existingItem?.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Organic Milk, Fresh Strawberries, Chicken Breast">
            </div>

            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                    <select name="category" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${PRODUCT_CATEGORIES.map((c) => `<option value="${c}" ${initialCat === c ? "selected" : ""}>${c}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Storage Location</label>
                    <select name="storage" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${STORAGE_LOCATIONS.map((loc) => `<option value="${loc}" ${initialStorage === loc ? "selected" : ""}>${loc}</option>`).join("")}
                    </select>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Quantity</label>
                    <input type="number" name="quantity" min="1" value="${escapeHtml(String(existingItem?.quantity || 1))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Unit (Optional)</label>
                    <input name="unit" value="${escapeHtml(existingItem?.unit || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., lbs, pack, carton">
                </div>
            </div>

            <!-- Bought Date & Expiry Date -->
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">🛍️ Bought Date</label>
                    <input type="date" name="boughtDate" value="${escapeHtml(initialBought)}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">⏳ Expiry Date</label>
                    <input type="date" name="expiryDate" value="${escapeHtml(initialExpiry)}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            </div>

            <!-- Quick Expiry Presets -->
            <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase tracking-wider muted-text mr-1">Quick Expiry:</span>
                ${[
                    { label: "+3 Days", days: 3 },
                    { label: "+7 Days", days: 7 },
                    { label: "+14 Days", days: 14 },
                    { label: "+30 Days", days: 30 },
                    { label: "+90 Days", days: 90 }
                ].map((p) => `
                    <button type="button" data-quick-exp="${p.days}" class="wrapup-quick-date-btn">${p.label}</button>
                `).join("")}
            </div>

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Kawaii Product Icon (Auto-Matched or Tap to Pick)</label>
                ${renderProductIconPicker(initialIcon, { inputName: "productIcon" })}
            </div>

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Notes (Optional)</label>
                <input name="notes" value="${escapeHtml(existingItem?.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., Opened on Tuesday, Costco brand...">
            </div>

            <div class="flex gap-2.5 pt-2">
                <button type="button" id="pantry-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add to Inventory"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#pantry-item-form");
            bindProductIconPicker(form, {
                nameInputSelector: 'input[name="name"]',
                categorySelectSelector: 'select[name="category"]'
            });

            bodyEl.querySelectorAll("[data-quick-exp]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const days = Number(btn.dataset.quickExp) || 7;
                    const boughtInput = form.querySelector('input[name="boughtDate"]');
                    const expInput = form.querySelector('input[name="expiryDate"]');
                    const base = boughtInput?.value || getTodayISO();
                    if (expInput) expInput.value = addDaysISO(base, days);
                });
            });

            bodyEl.querySelector("#pantry-modal-cancel")?.addEventListener("click", closeModal);

            form?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(form);
                const name = String(fd.get("name") || "").trim();
                if (!name) return;
                const category = String(fd.get("category") || "Pantry");
                const payload = {
                    name,
                    category,
                    storage: String(fd.get("storage") || "Pantry"),
                    quantity: Math.max(1, Number(fd.get("quantity")) || 1),
                    unit: String(fd.get("unit") || "").trim(),
                    boughtDate: String(fd.get("boughtDate") || today),
                    expiryDate: String(fd.get("expiryDate") || ""),
                    productIcon: String(fd.get("productIcon") || guessProductIcon(name, category)),
                    notes: String(fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "pantry", existingItem.id), payload);
                    showToast(`Updated "${name}" in Food Inventory!`, "success");
                } else {
                    await addDoc(householdCol(state.householdId, "pantry"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Added "${name}" to Food Inventory!`, "success");
                }
                closeModal();
            });
        }
    });
}

function openGroceryModal(existingItem = null) {
    const isEdit = Boolean(existingItem);
    const initialCat = existingItem?.category || "Produce";
    const initialIcon = existingItem?.productIcon || guessProductIcon(existingItem?.name || "", initialCat);

    openModal(isEdit ? "Edit Grocery Item" : "Add Grocery Item", `
        <form id="grocery-item-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Item Name</label>
                <input name="name" required value="${escapeHtml(existingItem?.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Organic Strawberries">
            </div>
            <div class="grid grid-cols-3 gap-2.5">
                <div class="col-span-2">
                    <label class="block text-xs font-semibold mb-1 muted-text">Category</label>
                    <select name="category" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${PRODUCT_CATEGORIES.map((c) => `<option value="${c}" ${initialCat === c ? "selected" : ""}>${c}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Quantity</label>
                    <input type="number" name="quantity" min="1" value="${escapeHtml(String(existingItem?.quantity || 1))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Unit (Optional)</label>
                    <input name="unit" value="${escapeHtml(existingItem?.unit || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., box, bag, oz">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Notes (Optional)</label>
                    <input name="notes" value="${escapeHtml(existingItem?.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="Brand or store note">
                </div>
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Kawaii Product Icon</label>
                ${renderProductIconPicker(initialIcon, { inputName: "productIcon" })}
            </div>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="grocery-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add to Groceries"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#grocery-item-form");
            bindProductIconPicker(form, {
                nameInputSelector: 'input[name="name"]',
                categorySelectSelector: 'select[name="category"]'
            });
            bodyEl.querySelector("#grocery-modal-cancel")?.addEventListener("click", closeModal);
            form?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(form);
                const name = String(fd.get("name") || "").trim();
                if (!name) return;
                const category = String(fd.get("category") || "Pantry");
                const payload = {
                    name,
                    category,
                    quantity: Math.max(1, Number(fd.get("quantity")) || 1),
                    unit: String(fd.get("unit") || "").trim(),
                    notes: String(fd.get("notes") || "").trim(),
                    productIcon: String(fd.get("productIcon") || guessProductIcon(name, category)),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "groceries", existingItem.id), payload);
                    showToast(`Updated "${name}"!`, "success");
                } else {
                    await addDoc(householdCol(state.householdId, "groceries"), {
                        ...payload,
                        checked: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Added "${name}" to Groceries!`, "success");
                }
                closeModal();
            });
        }
    });
}

function openRecipeModal(existingRecipe = null) {
    const isEdit = Boolean(existingRecipe);
    const initialIcon = existingRecipe?.productIcon || guessProductIcon(existingRecipe?.title || "", "soup");

    openModal(isEdit ? "Edit Recipe" : "New Recipe", `
        <form id="recipe-item-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Recipe Title</label>
                <input name="title" required value="${escapeHtml(existingRecipe?.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Honey Ginger Salmon Bowl">
            </div>
            <div class="grid grid-cols-3 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Meal Type</label>
                    <select name="mealType" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${["Breakfast", "Lunch", "Dinner", "Snack", "Dessert"].map((m) => `<option value="${m}" ${(existingRecipe?.mealType || "Dinner") === m ? "selected" : ""}>${m}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Prep Time</label>
                    <input name="prepTime" value="${escapeHtml(existingRecipe?.prepTime || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="25 min">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Calories</label>
                    <input type="number" name="calories" value="${escapeHtml(String(existingRecipe?.calories || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="480">
                </div>
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Ingredients (One per line)</label>
                <textarea name="ingredients" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="2 salmon fillets&#10;1 cup steamed rice&#10;1 cup broccoli">${escapeHtml(existingRecipe?.ingredients || "")}</textarea>
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Cooking Steps</label>
                <textarea name="instructions" rows="4" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="1. Season salmon...&#10;2. Bake at 400°F for 15 min...">${escapeHtml(existingRecipe?.instructions || "")}</textarea>
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Kawaii Dish Icon</label>
                ${renderProductIconPicker(initialIcon, { inputName: "productIcon" })}
            </div>
            <div class="flex gap-2.5 pt-2">
                <button type="button" id="recipe-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Recipe"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const form = bodyEl.querySelector("#recipe-item-form");
            bindProductIconPicker(form, { nameInputSelector: 'input[name="title"]' });
            bodyEl.querySelector("#recipe-modal-cancel")?.addEventListener("click", closeModal);
            form?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(form);
                const title = String(fd.get("title") || "").trim();
                if (!title) return;
                const payload = {
                    title,
                    mealType: String(fd.get("mealType") || "Dinner"),
                    prepTime: String(fd.get("prepTime") || "").trim(),
                    calories: Number(fd.get("calories")) || "",
                    ingredients: String(fd.get("ingredients") || "").trim(),
                    instructions: String(fd.get("instructions") || "").trim(),
                    productIcon: String(fd.get("productIcon") || guessProductIcon(title, "soup")),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "recipes", existingRecipe.id), payload);
                    showToast(`Updated recipe "${title}"!`, "success");
                } else {
                    await addDoc(householdCol(state.householdId, "recipes"), {
                        ...payload,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast(`Saved recipe "${title}"!`, "success");
                }
                closeModal();
            });
        }
    });
}

function openMealSlotEditorModal(slotKey, dayKey) {
    const weekId = getWeekId(currentWeekDate);
    const currentPlan = state.mealPlans[weekId] || {};
    const currentVal = currentPlan[slotKey]?.[dayKey] || "";
    const slotMeta = MEAL_SLOTS.find((s) => s.key === slotKey);
    const dayMeta = WEEK_DAYS.find((d) => d.key === dayKey);

    const catalogOptions = (Array.isArray(MEAL_CATALOG) ? MEAL_CATALOG : []).map((m) => m.name);
    const recipeOptions = state.recipes.map((r) => r.title).filter(Boolean);
    const combinedOptions = Array.from(new Set([...recipeOptions, ...catalogOptions]));

    openModal(`${slotMeta?.label || "Meal"} — ${dayMeta?.full || dayKey}`, `
        <form id="meal-slot-form" class="space-y-4">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Meal Name (Type Anything or Pick Below)</label>
                <input name="mealName" id="slot-meal-input" value="${escapeHtml(currentVal)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Avocado Toast & Boiled Eggs">
            </div>

            ${combinedOptions.length > 0 ? `
                <div>
                    <label class="block text-xs font-semibold mb-1.5 muted-text">Quick Pick from Saved Recipes &amp; Ideas</label>
                    <div class="max-h-48 overflow-y-auto custom-scroll space-y-1.5 pr-1">
                        ${combinedOptions.map((opt) => `
                            <button type="button" data-pick-meal="${escapeHtml(opt)}" class="subtle-card w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs font-semibold hover:bg-white/25 transition-all">
                                ${renderProductIcon(opt, { size: "xs" })}
                                <span class="truncate">${escapeHtml(opt)}</span>
                            </button>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            <div class="flex gap-2 pt-2">
                ${currentVal ? `<button type="button" id="slot-clear-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Clear</button>` : ""}
                <button type="button" id="slot-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Meal</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const inp = bodyEl.querySelector("#slot-meal-input");
            bodyEl.querySelectorAll("[data-pick-meal]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    if (inp) inp.value = btn.dataset.pickMeal || "";
                });
            });

            bodyEl.querySelector("#slot-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#slot-clear-btn")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({
                    title: "Clear this meal?",
                    itemName: currentVal,
                    confirmLabel: "Yes, Clear"
                });
                if (!ok || !state.householdId) return;
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                    weekId,
                    [slotKey]: { [dayKey]: "" },
                    updatedAt: serverTimestamp()
                }, { merge: true });
                closeModal();
                showToast("Meal slot cleared", "info");
            });

            bodyEl.querySelector("#meal-slot-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const val = String(inp?.value || "").trim();
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                    weekId,
                    [slotKey]: { [dayKey]: val },
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                closeModal();
                showToast(val ? `Saved "${val}"!` : "Meal slot cleared", "success");
            });
        }
    });
}

// ============================================================================
// CHECK GROCERY → AUTO-ADD TO FOOD INVENTORY LOGIC
// ============================================================================

async function handleGroceryCheckToggle(groceryItem, nextChecked, sourceEvent) {
    if (!groceryItem || !state.householdId) return;

    const updates = {
        checked: nextChecked,
        updatedAt: serverTimestamp()
    };

    if (nextChecked) {
        const linkedExists = groceryItem.pantryItemId
            && state.pantry.some((p) => p.id === groceryItem.pantryItemId);

        if (!linkedExists) {
            const today = getTodayISO();
            const cat = groceryItem.category || "Pantry";
            const shelfDays = DEFAULT_SHELF_LIFE_DAYS[cat] || 14;
            const iconId = groceryItem.productIcon || guessProductIcon(groceryItem.name, cat);

            const pantryRef = await addDoc(householdCol(state.householdId, "pantry"), {
                name: groceryItem.name,
                category: cat,
                storage: DEFAULT_STORAGE_BY_CATEGORY[cat] || "Fridge",
                quantity: Math.max(1, Number(groceryItem.quantity) || 1),
                unit: groceryItem.unit || "",
                boughtDate: today,
                expiryDate: addDaysISO(today, shelfDays),
                productIcon: iconId,
                notes: groceryItem.notes || "",
                sourceGroceryId: groceryItem.id,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });

            updates.pantryItemId = pantryRef.id;
            showToast(`"${groceryItem.name}" automatically added to Food Inventory! (Bought today)`, "success");
        } else {
            showToast(`"${groceryItem.name}" checked off!`, "info");
        }

        if (sourceEvent?.target) {
            const rect = sourceEvent.target.getBoundingClientRect();
            createSparkleAnimation(rect.left + 10, rect.top + 10);
        }
    }

    await updateDoc(householdDocRef(state.householdId, "groceries", groceryItem.id), updates);
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindMealsEvents(container) {
    // Header Action Buttons
    container.querySelector("#meals-add-grocery-btn")?.addEventListener("click", () => openGroceryModal(null));
    container.querySelector("#meals-add-pantry-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    // Subtab Switching
    container.querySelectorAll("[data-meals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeSubtab = btn.dataset.mealsTab || "planner";
            renderMeals(container);
        });
    });

    // --- Meal Planner Bindings ---
    container.querySelector("#mp-prev-week")?.addEventListener("click", () => {
        currentWeekDate = new Date(currentWeekDate.getFullYear(), currentWeekDate.getMonth(), currentWeekDate.getDate() - 7);
        renderMeals(container);
    });
    container.querySelector("#mp-next-week")?.addEventListener("click", () => {
        currentWeekDate = new Date(currentWeekDate.getFullYear(), currentWeekDate.getMonth(), currentWeekDate.getDate() + 7);
        renderMeals(container);
    });
    container.querySelector("#mp-today-week")?.addEventListener("click", () => {
        currentWeekDate = new Date();
        renderMeals(container);
    });
    container.querySelector("#mp-clear-week-btn")?.addEventListener("click", async () => {
        const weekId = getWeekId(currentWeekDate);
        const ok = await confirmDeleteModal({
            title: "Clear this week's meals?",
            itemName: formatWeekRangeLabel(currentWeekDate),
            message: "All planned meals for this week will be cleared.",
            confirmLabel: "Yes, Clear Week"
        });
        if (!ok || !state.householdId) return;
        const emptyDays = { monday: "", tuesday: "", wednesday: "", thursday: "", friday: "", saturday: "", sunday: "" };
        await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
            weekId,
            breakfast: { ...emptyDays },
            snackAM: { ...emptyDays },
            lunch: { ...emptyDays },
            snackPM: { ...emptyDays },
            dinner: { ...emptyDays },
            updatedAt: serverTimestamp()
        }, { merge: true });
        showToast("Cleared meal plan for the week", "info");
    });

    container.querySelectorAll("[data-meal-slot]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openMealSlotEditorModal(btn.dataset.mealSlot, btn.dataset.mealDay);
        });
    });

    // --- Groceries Bindings ---
    container.querySelector("#inline-add-grocery-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.householdId) return;
        const fd = new FormData(e.target);
        const name = String(fd.get("name") || "").trim();
        if (!name) return;
        const category = String(fd.get("category") || "Produce");
        await addDoc(householdCol(state.householdId, "groceries"), {
            name,
            category,
            quantity: Math.max(1, Number(fd.get("quantity")) || 1),
            productIcon: guessProductIcon(name, category),
            checked: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        e.target.reset();
        showToast(`Added "${name}" to Groceries!`, "success");
    });

    container.querySelector("#grocery-search-input")?.addEventListener("input", (e) => {
        grocerySearch = e.target.value;
        renderMeals(container);
    });
    container.querySelector("#grocery-cat-filter")?.addEventListener("change", (e) => {
        groceryCategoryFilter = e.target.value;
        renderMeals(container);
    });

    container.querySelector("#grocery-clear-checked-btn")?.addEventListener("click", async () => {
        const checkedItems = state.groceries.filter((g) => g.checked);
        if (checkedItems.length === 0 || !state.householdId) return;
        const ok = await confirmDeleteModal({
            title: "Clear checked groceries?",
            itemName: `${checkedItems.length} checked item${checkedItems.length === 1 ? "" : "s"}`,
            message: "Your stocked items in Food Inventory will stay safe!",
            confirmLabel: "Yes, Clear"
        });
        if (!ok) return;
        await Promise.all(checkedItems.map((g) => deleteDoc(householdDocRef(state.householdId, "groceries", g.id))));
        showToast("Cleared checked grocery items!", "info");
    });

    container.querySelectorAll("[data-grocery-id]").forEach((row) => {
        const id = row.dataset.groceryId;
        const item = state.groceries.find((g) => g.id === id);
        if (!item) return;

        row.querySelector(".grocery-check-toggle")?.addEventListener("change", (e) => {
            handleGroceryCheckToggle(item, e.target.checked, e);
        });

        row.querySelector(".grocery-edit-btn")?.addEventListener("click", () => {
            openGroceryModal(item);
        });

        row.querySelector(".grocery-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({
                title: "Delete Grocery Item?",
                itemName: item.name
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "groceries", id));
            showToast(`Deleted "${item.name}"`, "info");
        });
    });

    // --- Food Inventory Bindings ---
    container.querySelector("#pantry-search-input")?.addEventListener("input", (e) => {
        pantrySearch = e.target.value;
        renderMeals(container);
    });
    container.querySelector("#pantry-filter-select")?.addEventListener("change", (e) => {
        pantryFilter = e.target.value;
        renderMeals(container);
    });
    container.querySelector("#pantry-sort-select")?.addEventListener("change", (e) => {
        pantrySort = e.target.value;
        renderMeals(container);
    });
    container.querySelector("#pantry-open-add-btn")?.addEventListener("click", () => openFoodInventoryModal(null));
    container.querySelector("#pantry-empty-add-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    container.querySelectorAll("[data-pantry-id]").forEach((card) => {
        const id = card.dataset.pantryId;
        const item = state.pantry.find((p) => p.id === id);
        if (!item) return;

        card.querySelector(".pantry-qty-minus")?.addEventListener("click", async () => {
            const nextQty = Math.max(0, (Number(item.quantity) || 1) - 1);
            if (nextQty === 0) {
                const ok = await confirmDeleteModal({
                    title: "All finished?",
                    itemName: item.name,
                    message: "Quantity reached 0 — delete this item from Food Inventory?",
                    confirmLabel: "Yes, Remove"
                });
                if (ok && state.householdId) {
                    await deleteDoc(householdDocRef(state.householdId, "pantry", id));
                    showToast(`Removed "${item.name}" from Food Inventory`, "info");
                }
                return;
            }
            await updateDoc(householdDocRef(state.householdId, "pantry", id), { quantity: nextQty });
        });

        card.querySelector(".pantry-qty-plus")?.addEventListener("click", async () => {
            const nextQty = (Number(item.quantity) || 1) + 1;
            await updateDoc(householdDocRef(state.householdId, "pantry", id), { quantity: nextQty });
        });

        card.querySelector(".pantry-restock-btn")?.addEventListener("click", async () => {
            if (!state.householdId) return;
            await addDoc(householdCol(state.householdId, "groceries"), {
                name: item.name,
                category: item.category || "Pantry",
                quantity: 1,
                unit: item.unit || "",
                productIcon: item.productIcon || guessProductIcon(item.name, item.category),
                checked: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            showToast(`Added "${item.name}" back to Groceries!`, "success");
        });

        card.querySelector(".pantry-edit-btn")?.addEventListener("click", () => {
            openFoodInventoryModal(item);
        });

        card.querySelector(".pantry-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({
                title: "Remove from Inventory?",
                itemName: item.name
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "pantry", id));
            showToast(`Deleted "${item.name}"`, "info");
        });
    });

    // --- Recipes Bindings ---
    container.querySelector("#recipe-search-input")?.addEventListener("input", (e) => {
        recipeSearch = e.target.value;
        renderMeals(container);
    });
    container.querySelector("#recipe-add-btn")?.addEventListener("click", () => openRecipeModal(null));
    container.querySelector("#recipe-empty-add-btn")?.addEventListener("click", () => openRecipeModal(null));

    container.querySelectorAll("[data-recipe-id]").forEach((card) => {
        const id = card.dataset.recipeId;
        const recipe = state.recipes.find((r) => r.id === id);
        if (!recipe) return;

        card.querySelector(".recipe-to-groceries-btn")?.addEventListener("click", async () => {
            if (!state.householdId) return;
            const lines = String(recipe.ingredients || "")
                .split(/\r?\n|,/)
                .map((l) => l.trim())
                .filter(Boolean);
            if (lines.length === 0) {
                showToast("Add ingredients to this recipe first (click Edit).", "info");
                return;
            }
            await Promise.all(lines.map((line) => addDoc(householdCol(state.householdId, "groceries"), {
                name: line,
                category: "Produce",
                quantity: 1,
                productIcon: guessProductIcon(line, "Produce"),
                checked: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            })));
            showToast(`Added ${lines.length} ingredients to Groceries!`, "success");
        });

        card.querySelector(".recipe-edit-btn")?.addEventListener("click", () => {
            openRecipeModal(recipe);
        });

        card.querySelector(".recipe-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({
                title: "Delete Recipe?",
                itemName: recipe.title
            });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "recipes", id));
            showToast(`Deleted "${recipe.title}"`, "info");
        });
    });
}