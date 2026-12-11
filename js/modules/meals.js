// ============================================================================
// LumaLife — Meal Planner, Recipe Book, Pantry Inventory & Grocery Sync
// Replaces meal-planner.js (Zero AI • Allergy Guard • Low-Stock Automation)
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
    STARTER_RECIPES,
    COMMON_ALLERGENS,
    DIETARY_RESTRICTIONS
} from "../data-catalog.js";

import {
    state,
    getProfileById,
    getWeekId,
    getDayKey,
    formatWeekRange,
    formatDateShort,
    getDaysFromToday,
    escapeHtml
} from "../state.js";

import {
    checkMealAllergiesAndDiet,
    syncLowStockToGrocery,
    evaluateCustomRules
} from "../rules-engine.js";

import {
    openModal,
    closeModal,
    renderProfileSelectOptions,
    showToast
} from "../ui-core.js";

// --- Local UI State ---
let activeMealsTab = "plan"; // 'plan' | 'recipes' | 'pantry' | 'groceries'
let mealWeekDate = new Date();
let mealTargetProfileId = "all"; // 'all' (whole household) or specific profileId
let mealPlanViewMode = "weekly"; // 'daily' | 'weekly' | 'monthly'
let recipeSearchTerm = "";
let pantrySearchTerm = "";

const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_TITLES = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
const MEAL_SLOTS = [
    { key: "breakfast", label: "Breakfast",  icon: "🌅", catalogCat: "breakfast" },
    { key: "snackAM",   label: "AM Snack",   icon: "🍎", catalogCat: "snack" },
    { key: "lunch",     label: "Lunch",      icon: "☀️", catalogCat: "lunch" },
    { key: "snackPM",   label: "PM Snack",   icon: "🥨", catalogCat: "snack" },
    { key: "dinner",    label: "Dinner",     icon: "🌙", catalogCat: "dinner" }
];

const PANTRY_CATEGORIES = [
    "Produce", "Dairy & Eggs", "Meat & Protein", "Grains & Pasta",
    "Canned & Dry", "Snacks", "Frozen", "Beverages", "Baby Food", "Pet Food", "Spices & Oils"
];

function getPlanDocId(weekId, targetId) {
    return targetId && targetId !== "all" ? `${weekId}_${targetId}` : weekId;
}

function getAllMealChoices(catalogCat = null) {
    const customRecipes = state.recipes.map((r) => ({
        name: r.title,
        category: r.category || "dinner",
        calories: Number(r.calories) || 0,
        allergens: r.allergens || [],
        dietTags: r.dietTags || [],
        ingredients: r.ingredients || [],
        isRecipe: true
    }));
    const combined = [...MEAL_CATALOG, ...customRecipes];
    return catalogCat ? combined.filter((m) => m.category === catalogCat) : combined;
}

function lookupMealMeta(mealName) {
    if (!mealName) return null;
    return MEAL_CATALOG.find((m) => m.name === mealName)
        || state.recipes.find((r) => r.title === mealName)
        || { name: mealName, allergens: [], dietTags: [] };
}

// ============================================================================
// MAIN RENDER ENTRYPOINT
// ============================================================================

export function renderMeals(container, navigate) {
    if (!container) return;

    // Sync default target with global profile if changed
    if (state.activeProfileId !== "all" && mealTargetProfileId === "all") {
        mealTargetProfileId = state.activeProfileId;
    }

    const weekId = getWeekId(mealWeekDate);
    const planDocId = getPlanDocId(weekId, mealTargetProfileId);
    const planData = state.mealPlans[planDocId] || state.mealPlans[weekId] || {};

    const targetProfile = getProfileById(mealTargetProfileId);
    const expiringCount = state.pantry.filter((p) => {
        const d = getDaysFromToday(p.expiryDate);
        return d !== null && d <= 7;
    }).length;
    const uncheckedGroceries = state.groceries.filter((g) => !g.checked).length;

    container.innerHTML = `
        <div class="space-y-6 view-enter">

            <!-- HEADER BANNER -->
            <section class="module-banner surface-card flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(245,158,11,0.14), rgba(249,115,22,0.10));">
                <div>
                    <p class="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">Family Meal Planning, Recipes &amp; Pantry</p>
                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5">🥗 Meals &amp; Groceries</h1>
                    <p class="text-sm muted-text mt-1">Plan meals with automatic allergy &amp; diet warnings, organize recipes, track pantry expirations, and auto-sync low stock to groceries.</p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <select id="meals-target-select" class="topbar-select text-xs font-bold py-2 pl-3 pr-8 rounded-xl" title="Plan meals for household or individual">
                        ${renderProfileSelectOptions(mealTargetProfileId, true)}
                    </select>
                    <button type="button" id="meals-add-recipe-btn" class="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold">+ Recipe</button>
                    <button type="button" id="meals-add-grocery-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ Grocery Item</button>
                </div>
            </section>

            <!-- ACTIVE ALLERGY & DIET GUARD BANNER -->
            ${renderTargetDietContextBanner(targetProfile)}

            <!-- SUBTABS -->
            <div class="subtab-bar">
                <button type="button" data-meals-tab="plan" class="subtab-btn ${activeMealsTab === "plan" ? "active" : ""}">🗓️ Meal Planner</button>
                <button type="button" data-meals-tab="recipes" class="subtab-btn ${activeMealsTab === "recipes" ? "active" : ""}">🍳 Recipes (${state.recipes.length})</button>
                <button type="button" data-meals-tab="pantry" class="subtab-btn ${activeMealsTab === "pantry" ? "active" : ""}">🥫 Food Inventory (${state.pantry.length})${expiringCount > 0 ? ` • ⚠️${expiringCount}` : ""}</button>
                <button type="button" data-meals-tab="groceries" class="subtab-btn ${activeMealsTab === "groceries" ? "active" : ""}">🛒 Groceries (${uncheckedGroceries})</button>
            </div>

            <!-- ACTIVE TAB CONTENT -->
            <div>
                ${activeMealsTab === "plan"
                    ? renderMealPlanTab(weekId, planDocId, planData)
                    : activeMealsTab === "recipes"
                        ? renderRecipesTab()
                        : activeMealsTab === "pantry"
                            ? renderPantryTab()
                            : renderGroceriesTab()
                }
            </div>
        </div>
    `;

    bindMealsEvents(container, navigate, weekId, planDocId, planData);
}

function renderTargetDietContextBanner(targetProfile) {
    const scopeProfiles = targetProfile
        ? [targetProfile]
        : state.profiles.filter((p) => p.relationship !== "pet");

    const allAllergies = [];
    const allDiets = [];
    scopeProfiles.forEach((p) => {
        (p.allergies || []).forEach((a) => allAllergies.push(`${a} (${p.name})`));
        (p.dietaryRestrictions || []).forEach((d) => allDiets.push(`${d} (${p.name})`));
    });

    if (allAllergies.length === 0 && allDiets.length === 0) return "";

    return `
        <div class="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
            <span class="font-extrabold text-rose-500">🛡️ Active Safety Guard:</span>
            ${allAllergies.map((a) => `<span class="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold">⚠️ ${escapeHtml(a)}</span>`).join("")}
            ${allDiets.map((d) => `<span class="px-2.5 py-0.5 rounded-full app-pill font-semibold">🥗 ${escapeHtml(d)}</span>`).join("")}
        </div>
    `;
}

// ============================================================================
// TAB 1: DAILY / WEEKLY / MONTHLY MEAL PLANNER + PREP SCHEDULE
// ============================================================================

function renderMealPlanTab(weekId, planDocId, planData) {
    const todayKey = getDayKey(new Date());
    const prepNotes = planData.prepNotes || [];

    return `
        <div class="space-y-5">
            <!-- Controls Row -->
            <div class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-1.5">
                        <button type="button" data-plan-mode="daily" class="px-3 py-1.5 rounded-xl text-xs font-bold ${mealPlanViewMode === "daily" ? "app-pill" : "btn-secondary"}">Daily</button>
                        <button type="button" data-plan-mode="weekly" class="px-3 py-1.5 rounded-xl text-xs font-bold ${mealPlanViewMode === "weekly" ? "app-pill" : "btn-secondary"}">Weekly Grid</button>
                        <button type="button" data-plan-mode="monthly" class="px-3 py-1.5 rounded-xl text-xs font-bold ${mealPlanViewMode === "monthly" ? "app-pill" : "btn-secondary"}">4-Week View</button>
                    </div>

                    <div class="flex items-center gap-1 subtle-card p-1 rounded-xl">
                        <button type="button" id="meals-prev-week" class="icon-btn w-8 h-8 rounded-lg font-bold">‹</button>
                        <span class="text-xs font-bold px-2">${escapeHtml(formatWeekRange(mealWeekDate))}</span>
                        <button type="button" id="meals-next-week" class="icon-btn w-8 h-8 rounded-lg font-bold">›</button>
                    </div>
                </div>

                ${mealPlanViewMode === "daily"
                    ? renderDailyMealCards(planData, todayKey)
                    : mealPlanViewMode === "monthly"
                        ? renderMonthlyMealOverview(weekId)
                        : renderWeeklyMealGrid(planData, todayKey)
                }
            </div>

            <!-- Meal Prep Schedule -->
            <div class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between">
                    <h2 class="font-display font-bold text-base">🔪 Weekly Meal Prep Schedule</h2>
                    <button type="button" id="add-prep-step-btn" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">+ Add Prep Task</button>
                </div>
                ${prepNotes.length === 0 ? `
                    <p class="text-xs muted-text">Schedule Sunday batch cooking, marinating, chopping veggies, or packing school lunches.</p>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                        ${prepNotes.map((pn, idx) => `
                            <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                <label class="flex items-center gap-2 cursor-pointer min-w-0">
                                    <input type="checkbox" class="app-checkbox toggle-prep-cb" data-prep-idx="${idx}" ${pn.done ? "checked" : ""}>
                                    <span class="${pn.done ? "line-through muted-text" : "font-semibold"} truncate"><strong>${escapeHtml(pn.day || "Prep")}:</strong> ${escapeHtml(pn.text)}</span>
                                </label>
                                <button type="button" class="del-prep-btn icon-btn p-1 text-rose-500" data-prep-idx="${idx}">✕</button>
                            </div>
                        `).join("")}
                    </div>
                `}
            </div>
        </div>
    `;
}

function renderWeeklyMealGrid(planData, todayKey) {
    return `
        <div class="overflow-x-auto custom-scroll pb-2">
            <div class="grid grid-cols-8 gap-2 min-w-[780px]">
                <div class="text-[11px] font-extrabold uppercase muted-text flex items-center justify-center">Meal</div>
                ${DAYS_ORDER.map((dk) => `
                    <div class="text-center py-2 rounded-xl text-xs font-extrabold uppercase ${dk === todayKey ? "app-pill" : "muted-text"}">
                        ${DAY_TITLES[dk]}
                    </div>
                `).join("")}

                ${MEAL_SLOTS.map((slot) => `
                    <div class="flex flex-col items-center justify-center text-center px-1 text-xs font-bold secondary-text">
                        <span class="text-base">${slot.icon}</span>
                        <span>${slot.label}</span>
                    </div>
                    ${DAYS_ORDER.map((dk) => {
                        const mealName = planData[slot.key]?.[dk] || "";
                        const meta = mealName ? lookupMealMeta(mealName) : null;
                        const warnings = meta ? checkMealAllergiesAndDiet(meta, mealTargetProfileId) : [];
                        const hasDanger = warnings.some((w) => w.severity === "danger");
                        const hasWarn = warnings.length > 0 && !hasDanger;

                        return `
                            <button
                                type="button"
                                class="meal-slot-card ${mealName ? "filled" : ""} ${hasDanger ? "border-rose-500 ring-1 ring-rose-400" : hasWarn ? "border-amber-400" : ""}"
                                data-slot-meal="${slot.key}"
                                data-slot-day="${dk}"
                            >
                                ${mealName ? `
                                    <span class="text-xs font-bold leading-snug line-clamp-3">${escapeHtml(mealName)}</span>
                                    ${hasDanger ? `<span class="text-[10px] font-extrabold text-rose-500 mt-1">⚠️ Allergy Alert</span>` : ""}
                                    ${hasWarn ? `<span class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1">⚡ Diet Note</span>` : ""}
                                ` : `
                                    <span class="text-[11px] muted-text italic">+ Plan</span>
                                `}
                            </button>
                        `;
                    }).join("")}
                `).join("")}
            </div>
        </div>
    `;
}

function renderDailyMealCards(planData, dayKey) {
    return `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${MEAL_SLOTS.map((slot) => {
                const mealName = planData[slot.key]?.[dayKey] || "";
                const meta = mealName ? lookupMealMeta(mealName) : null;
                const warnings = meta ? checkMealAllergiesAndDiet(meta, mealTargetProfileId) : [];
                return `
                    <button type="button" class="subtle-card p-4 text-left hover:border-amber-400 transition-all space-y-2" data-slot-meal="${slot.key}" data-slot-day="${dayKey}">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-extrabold uppercase muted-text">${slot.icon} ${slot.label}</span>
                            <span class="text-xs font-bold accent-gradient-text">${mealName ? "Change" : "+ Add"}</span>
                        </div>
                        <p class="font-display font-bold text-base">${mealName ? escapeHtml(mealName) : `<span class="muted-text font-normal italic">Not scheduled</span>`}</p>
                        ${warnings.map((w) => `
                            <p class="text-[11px] font-bold ${w.severity === "danger" ? "text-rose-500" : "text-amber-600"}">
                                ${w.severity === "danger" ? "⚠️" : "⚡"} ${escapeHtml(w.profileName)}: ${escapeHtml(w.reason)}
                            </p>
                        `).join("")}
                    </button>
                `;
            }).join("")}
        </div>
    `;
}

function renderMonthlyMealOverview(startWeekId) {
    const startMonday = new Date(startWeekId + "T00:00:00");
    const weeks = [];
    for (let w = 0; w < 4; w++) {
        const d = new Date(startMonday);
        d.setDate(startMonday.getDate() + w * 7);
        const wkId = getWeekId(d);
        const docId = getPlanDocId(wkId, mealTargetProfileId);
        const pData = state.mealPlans[docId] || state.mealPlans[wkId] || {};
        let plannedCount = 0;
        MEAL_SLOTS.forEach((s) => DAYS_ORDER.forEach((dk) => {
            if (pData[s.key]?.[dk]) plannedCount++;
        }));
        weeks.push({ wkId, range: formatWeekRange(d), plannedCount, dinners: DAYS_ORDER.map((dk) => pData.dinner?.[dk]).filter(Boolean) });
    }

    return `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${weeks.map((wk) => `
                <div class="subtle-card p-4 space-y-2">
                    <div class="flex items-center justify-between">
                        <p class="font-display font-bold text-sm">Week of ${escapeHtml(wk.range)}</p>
                        <span class="text-xs font-bold px-2.5 py-0.5 rounded-full app-pill">${wk.plannedCount}/35 slots</span>
                    </div>
                    <p class="text-xs muted-text">
                        ${wk.dinners.length > 0 ? `Dinners: ${escapeHtml(wk.dinners.slice(0, 4).join(" • "))}` : "No dinners planned for this week yet."}
                    </p>
                    <button type="button" data-jump-meal-week="${wk.wkId}" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Open Week Grid →</button>
                </div>
            `).join("")}
        </div>
    `;
}

// ============================================================================
// TAB 2: RECIPE COLLECTION (WITH ALLERGY CHECK & ONE-CLICK TO GROCERIES)
// ============================================================================

function renderRecipesTab() {
    const q = recipeSearchTerm.trim().toLowerCase();
    const filtered = state.recipes.filter((r) =>
        !q || `${r.title} ${(r.ingredients || []).join(" ")} ${(r.dietTags || []).join(" ")}`.toLowerCase().includes(q)
    );

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <input id="recipe-search-input" type="search" value="${escapeHtml(recipeSearchTerm)}" class="app-input flex-1 min-w-[220px] max-w-md px-3.5 py-2 rounded-xl text-sm" placeholder="Search recipes, ingredients, or diet tags...">
                <div class="flex gap-2">
                    ${state.recipes.length === 0 ? `<button type="button" id="seed-starter-recipes-btn" class="btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold">✨ Load Starter Recipes</button>` : ""}
                    <button type="button" id="recipes-new-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ New Recipe</button>
                </div>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">🍳</div>
                    <h3 class="font-display font-bold text-lg">No recipes saved yet</h3>
                    <p class="text-xs muted-text">Build your family cookbook with ingredients, cooking steps, nutrition, and allergen tags.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${filtered.map((r) => {
                        const warnings = checkMealAllergiesAndDiet(r, mealTargetProfileId);
                        return `
                            <article class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-3">
                                <div class="space-y-2.5">
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill capitalize">${escapeHtml(r.category || "dinner")}</span>
                                        <span class="text-xs muted-text font-semibold">${escapeHtml(r.prepTime || "")} ${r.calories ? `• ${r.calories} kcal` : ""}</span>
                                    </div>
                                    <h3 class="font-display font-bold text-lg">${escapeHtml(r.title)}</h3>

                                    ${warnings.length > 0 ? `
                                        <div class="allergy-banner text-xs space-y-0.5">
                                            ${warnings.map((w) => `<p class="font-bold">${w.severity === "danger" ? "⚠️" : "⚡"} ${escapeHtml(w.profileName)}: ${escapeHtml(w.reason)}</p>`).join("")}
                                        </div>
                                    ` : ""}

                                    ${(r.dietTags || []).length > 0 ? `
                                        <div class="flex flex-wrap gap-1">
                                            ${r.dietTags.slice(0, 4).map((d) => `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full subtle-card">${escapeHtml(d)}</span>`).join("")}
                                        </div>
                                    ` : ""}

                                    <div class="text-xs secondary-text">
                                        <p class="font-bold mb-1">Ingredients (${(r.ingredients || []).length}):</p>
                                        <ul class="list-disc list-inside space-y-0.5 muted-text">
                                            ${(r.ingredients || []).slice(0, 5).map((ing) => `<li class="truncate">${escapeHtml(ing)}</li>`).join("")}
                                            ${(r.ingredients || []).length > 5 ? `<li>+${r.ingredients.length - 5} more...</li>` : ""}
                                        </ul>
                                    </div>
                                </div>

                                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t app-border">
                                    <button type="button" class="recipe-to-grocery-btn btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold" data-recipe-id="${escapeHtml(r.id)}">🛒 Add Ingredients</button>
                                    <div class="flex gap-1">
                                        <button type="button" class="recipe-view-btn btn-secondary px-2.5 py-1.5 rounded-xl text-xs font-bold" data-recipe-id="${escapeHtml(r.id)}">📖 View</button>
                                        <button type="button" class="recipe-del-btn icon-btn p-1.5 rounded-lg text-rose-500 text-xs" data-recipe-id="${escapeHtml(r.id)}">🗑️</button>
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
// TAB 3: FOOD INVENTORY & PANTRY (EXPIRATION TRACKING + LOW-STOCK RULE)
// ============================================================================

function renderPantryTab() {
    const q = pantrySearchTerm.trim().toLowerCase();
    const list = state.pantry
        .filter((p) => !q || `${p.name} ${p.category || ""}`.toLowerCase().includes(q))
        .sort((a, b) => (a.expiryDate || "9999").localeCompare(b.expiryDate || "9999"));

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <input id="pantry-search-input" type="search" value="${escapeHtml(pantrySearchTerm)}" class="app-input flex-1 min-w-[220px] max-w-md px-3.5 py-2 rounded-xl text-sm" placeholder="Search pantry, fridge, or freezer items...">
                <button type="button" id="pantry-add-btn" class="btn-primary px-4 py-2 rounded-xl text-xs">+ Add Food Item</button>
            </div>

            <div class="subtle-card p-3 text-xs secondary-text">
                ⚡ <strong>Auto-Rule Active:</strong> Marking any item as <strong>Low Stock</strong> automatically adds it to your Grocery List. Items expiring within 7 days appear in Notifications.
            </div>

            ${list.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="text-4xl">🥫</div>
                    <h3 class="font-display font-bold text-lg">Your pantry inventory is empty</h3>
                    <p class="text-xs muted-text">Track fridge, freezer, and pantry stock with expiration dates to cut down on food waste.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    ${list.map((item) => {
                        const daysLeft = getDaysFromToday(item.expiryDate);
                        const expClass = daysLeft !== null && daysLeft <= 3
                            ? "text-rose-500 font-extrabold"
                            : daysLeft !== null && daysLeft <= 7
                                ? "text-amber-600 dark:text-amber-400 font-bold"
                                : "muted-text";

                        return `
                            <div class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3">
                                <div>
                                    <div class="flex items-start justify-between gap-2">
                                        <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full subtle-card">${escapeHtml(item.category || "Pantry")}</span>
                                        ${item.lowStock ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">Low Stock</span>` : ""}
                                    </div>
                                    <h3 class="font-display font-bold text-base mt-2">${escapeHtml(item.name)}</h3>
                                    <p class="text-xs muted-text mt-0.5">Quantity: <strong>${escapeHtml(item.quantity || 1)} ${escapeHtml(item.unit || "")}</strong>${item.location ? ` • ${escapeHtml(item.location)}` : ""}</p>
                                    ${item.expiryDate ? `
                                        <p class="text-xs mt-1 ${expClass}">
                                            ${daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : daysLeft === 0 ? "Expires TODAY!" : `Expires ${escapeHtml(formatDateShort(item.expiryDate))} (${daysLeft}d)`}
                                        </p>
                                    ` : ""}
                                </div>

                                <div class="flex items-center justify-between gap-2 pt-2 border-t app-border">
                                    <button type="button" class="pantry-low-btn btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold" data-pantry-id="${escapeHtml(item.id)}">
                                        ${item.lowStock ? "✓ Restocked" : "⚠️ Mark Low Stock"}
                                    </button>
                                    <button type="button" class="pantry-del-btn icon-btn p-1.5 rounded-lg text-rose-500 text-xs" data-pantry-id="${escapeHtml(item.id)}">🗑️</button>
                                </div>
                            </div>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// TAB 4: SHARED GROCERY SHOPPING LIST
// ============================================================================

function renderGroceriesTab() {
    const items = [...state.groceries].sort((a, b) => Number(a.checked) - Number(b.checked) || (a.category || "").localeCompare(b.category || ""));
    const doneCount = items.filter((i) => i.checked).length;

    return `
        <div class="surface-card rounded-3xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 class="font-display font-bold text-lg">🛒 Shared Grocery List</h2>
                    <p class="text-xs muted-text">${doneCount} of ${items.length} items checked off</p>
                </div>
                ${doneCount > 0 ? `<button type="button" id="clear-checked-groceries-btn" class="btn-danger px-3 py-1.5 rounded-xl text-xs font-bold">Clear Checked (${doneCount})</button>` : ""}
            </div>

            <form id="inline-grocery-form" class="flex flex-wrap sm:flex-nowrap gap-2">
                <input name="name" required class="app-input flex-1 min-w-[180px] px-3.5 py-2.5 rounded-xl text-sm" placeholder="Add grocery item (e.g., Eggs, Spinach, Oat Milk)...">
                <select name="category" class="app-input px-3 py-2.5 rounded-xl text-xs font-semibold">
                    ${PANTRY_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
                <input type="number" name="quantity" value="1" min="1" class="app-input w-20 px-3 py-2.5 rounded-xl text-xs font-bold text-center">
                <button type="submit" class="btn-primary px-5 py-2.5 rounded-xl text-xs">Add</button>
            </form>

            ${items.length === 0 ? `
                <div class="subtle-card p-8 text-center text-sm muted-text">🛒 Your grocery list is empty!</div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    ${items.map((g) => `
                        <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 ${g.checked ? "opacity-55" : ""}">
                            <label class="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                                <input type="checkbox" class="app-checkbox grocery-toggle-cb" data-groc-id="${escapeHtml(g.id)}" ${g.checked ? "checked" : ""}>
                                <div class="min-w-0">
                                    <p class="text-sm font-bold truncate ${g.checked ? "line-through" : ""}">${escapeHtml(g.name)} <span class="text-xs font-semibold muted-text">×${g.quantity || 1}</span></p>
                                    <p class="text-[11px] muted-text">${escapeHtml(g.category || "Pantry")}${g.addedByRule ? " • ⚡ Auto-added from Low Stock" : ""}</p>
                                </div>
                            </label>
                            <button type="button" class="grocery-del-btn icon-btn p-1 text-rose-500 text-xs" data-groc-id="${escapeHtml(g.id)}">✕</button>
                        </div>
                    `).join("")}
                </div>
            `}
        </div>
    `;
}

// ============================================================================
// MODALS (PICK MEAL WITH LIVE ALLERGY WARNINGS, RECIPE EDITOR, PANTRY ADD)
// ============================================================================

function openMealSlotModal(planDocId, planData, mealKey, dayKey) {
    const slotInfo = MEAL_SLOTS.find((s) => s.key === mealKey) || MEAL_SLOTS[0];
    const currentMeal = planData[mealKey]?.[dayKey] || "";
    const choices = getAllMealChoices(slotInfo.catalogCat);
    const allChoices = getAllMealChoices(null);

    const renderWarningHtml = (mealName) => {
        if (!mealName) return "";
        const meta = lookupMealMeta(mealName);
        const warnings = checkMealAllergiesAndDiet(meta, mealTargetProfileId);
        if (warnings.length === 0) {
            return `<div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-600 dark:text-emerald-300">✅ No allergy or dietary conflicts detected for selected profile(s).</div>`;
        }
        return `
            <div class="allergy-banner text-xs space-y-1">
                <p class="font-extrabold">Safety Warnings Detected:</p>
                ${warnings.map((w) => `<p>${w.severity === "danger" ? "⚠️" : "⚡"} <strong>${escapeHtml(w.profileName)}</strong> — ${escapeHtml(w.reason)}</p>`).join("")}
            </div>
        `;
    };

    openModal(`${slotInfo.icon} ${slotInfo.label} — ${DAY_TITLES[dayKey]}`, `
        <form id="meal-slot-form" class="space-y-4">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Choose from Predefined Catalog &amp; Saved Recipes</label>
                <select id="slot-preset-select" class="app-input w-full px-3 py-2.5 rounded-xl text-sm">
                    <option value="">-- Select a meal or type custom below --</option>
                    <optgroup label="Recommended for ${slotInfo.label}">
                        ${choices.map((m) => `<option value="${escapeHtml(m.name)}" ${m.name === currentMeal ? "selected" : ""}>${escapeHtml(m.name)} (${m.calories || 0} kcal)</option>`).join("")}
                    </optgroup>
                    <optgroup label="All Other Meals &amp; Recipes">
                        ${allChoices.filter((m) => m.category !== slotInfo.catalogCat).map((m) => `<option value="${escapeHtml(m.name)}" ${m.name === currentMeal ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("")}
                    </optgroup>
                </select>
            </div>

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Or Enter Custom Meal Name</label>
                <input id="slot-custom-input" value="${escapeHtml(currentMeal)}" class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Homemade Veggie Fried Rice">
            </div>

            <!-- Live Allergy & Dietary Safety Check -->
            <div id="slot-allergy-preview">${renderWarningHtml(currentMeal)}</div>

            <!-- Optional Custom Nutrient Ratings (No AI) -->
            <details class="subtle-card p-3">
                <summary class="text-xs font-bold cursor-pointer">Optional: Set Nutrient Scores for Custom Meal (0-3)</summary>
                <div class="grid grid-cols-3 gap-2 mt-3 text-xs">
                    ${["iron", "calcium", "folate", "fiber", "protein", "carbs"].map((k) => `
                        <div>
                            <label class="block capitalize muted-text mb-0.5">${k}</label>
                            <input type="number" name="n_${k}" min="0" max="3" value="1" class="app-input w-full px-2 py-1 rounded-lg">
                        </div>
                    `).join("")}
                </div>
            </details>

            <div class="flex gap-2">
                ${currentMeal ? `<button type="button" id="slot-clear-btn" class="btn-danger px-4 py-2.5 rounded-xl text-xs font-bold">Clear</button>` : ""}
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-xl text-sm">Save Meal</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const sel = bodyEl.querySelector("#slot-preset-select");
            const inp = bodyEl.querySelector("#slot-custom-input");
            const prev = bodyEl.querySelector("#slot-allergy-preview");

            sel?.addEventListener("change", () => {
                if (sel.value) inp.value = sel.value;
                prev.innerHTML = renderWarningHtml(inp.value.trim());
            });
            inp?.addEventListener("input", () => {
                prev.innerHTML = renderWarningHtml(inp.value.trim());
            });

            const saveVal = async (val, customNutrientsPatch = null) => {
                const updatedSlot = { ...(planData[mealKey] || {}), [dayKey]: val };
                const payload = {
                    [mealKey]: updatedSlot,
                    updatedAt: serverTimestamp()
                };
                if (customNutrientsPatch) {
                    payload.customNutrients = { ...(planData.customNutrients || {}), ...customNutrientsPatch };
                }
                await setDoc(householdDocRef(state.householdId, "mealPlans", planDocId), payload, { merge: true });
                closeModal();
            };

            bodyEl.querySelector("#slot-clear-btn")?.addEventListener("click", () => saveVal(""));

            bodyEl.querySelector("#meal-slot-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const val = inp.value.trim();
                const fd = new FormData(e.target);
                const isCustom = val && !MEAL_CATALOG.some((m) => m.name === val);
                const customN = isCustom ? {
                    [val]: {
                        iron: Number(fd.get("n_iron")) || 1,
                        calcium: Number(fd.get("n_calcium")) || 1,
                        folate: Number(fd.get("n_folate")) || 1,
                        fiber: Number(fd.get("n_fiber")) || 1,
                        protein: Number(fd.get("n_protein")) || 1,
                        carbs: Number(fd.get("n_carbs")) || 1
                    }
                } : null;
                await saveVal(val, customN);
                showToast("Meal plan updated!", "success");
            });
        }
    });
}

function openRecipeEditorModal() {
    openModal("🍳 Add Family Recipe", `
        <form id="recipe-editor-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Recipe Title (e.g., Grandma's Chicken Soup)">
            <div class="grid grid-cols-3 gap-2">
                <select name="category" class="app-input px-2.5 py-2 rounded-xl text-xs font-semibold">
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner" selected>Dinner</option>
                    <option value="snack">Snack</option>
                </select>
                <input name="prepTime" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="Prep (25 min)">
                <input type="number" name="calories" min="0" class="app-input px-2.5 py-2 rounded-xl text-xs" placeholder="kcal / srv">
            </div>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Ingredients (one per line)</label>
                <textarea name="ingredients" rows="3" required class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="2 chicken breasts&#10;1 cup jasmine rice&#10;2 carrots, diced"></textarea>
            </div>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Cooking Instructions</label>
                <textarea name="instructions" rows="3" required class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Step-by-step directions..."></textarea>
            </div>
            <div class="subtle-card p-3 space-y-2">
                <p class="text-xs font-bold">⚠️ Contains Allergens</p>
                <div class="flex flex-wrap gap-1.5">
                    ${COMMON_ALLERGENS.map((a) => `<label class="text-[11px] flex items-center gap-1"><input type="checkbox" class="rec-allergy-cb" value="${escapeHtml(a)}">${escapeHtml(a)}</label>`).join("")}
                </div>
                <p class="text-xs font-bold pt-1">🥗 Dietary Tags</p>
                <div class="flex flex-wrap gap-1.5">
                    ${DIETARY_RESTRICTIONS.slice(0, 8).map((d) => `<label class="text-[11px] flex items-center gap-1"><input type="checkbox" class="rec-diet-cb" value="${escapeHtml(d)}">${escapeHtml(d)}</label>`).join("")}
                </div>
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save Recipe</button>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#recipe-editor-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const ingredients = (fd.get("ingredients") || "").split("\n").map((s) => s.trim()).filter(Boolean);
                const allergens = Array.from(bodyEl.querySelectorAll(".rec-allergy-cb:checked")).map((c) => c.value);
                const dietTags = Array.from(bodyEl.querySelectorAll(".rec-diet-cb:checked")).map((c) => c.value);

                await addDoc(householdCol(state.householdId, "recipes"), {
                    title: fd.get("title").trim(),
                    category: fd.get("category"),
                    prepTime: (fd.get("prepTime") || "").trim(),
                    calories: Number(fd.get("calories")) || 0,
                    ingredients,
                    instructions: fd.get("instructions").trim(),
                    allergens,
                    dietTags,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Recipe saved to family cookbook!", "success");
            });
        }
    });
}

function openPantryAddModal() {
    openModal("🥫 Add to Food Inventory", `
        <form id="pantry-add-form" class="space-y-3">
            <input name="name" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="Food name (e.g., Greek Yogurt, Chicken Breast, Baby Cereal)">
            <div class="grid grid-cols-2 gap-2.5">
                <select name="category" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    ${PANTRY_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
                <select name="location" class="app-input px-3 py-2 rounded-xl text-xs font-semibold">
                    <option value="Fridge">🧊 Fridge</option>
                    <option value="Pantry">🥫 Pantry</option>
                    <option value="Freezer">❄️ Freezer</option>
                </select>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <input type="number" name="quantity" value="1" min="1" class="app-input px-3 py-2 rounded-xl text-xs">
                <input name="unit" class="app-input px-3 py-2 rounded-xl text-xs" placeholder="Unit (box, lb)">
                <input type="date" name="expiryDate" class="app-input px-2 py-2 rounded-xl text-xs" title="Expiration Date">
            </div>
            <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Save to Inventory</button>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#pantry-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "pantry"), {
                    name: fd.get("name").trim(),
                    category: fd.get("category"),
                    location: fd.get("location"),
                    quantity: Number(fd.get("quantity")) || 1,
                    unit: (fd.get("unit") || "").trim(),
                    expiryDate: fd.get("expiryDate") || "",
                    lowStock: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                closeModal();
                showToast("Added to Food Inventory!", "success");
            });
        }
    });
}

// ============================================================================
// EVENT BINDINGS
// ============================================================================

function bindMealsEvents(container, navigate, weekId, planDocId, planData) {
    container.querySelector("#meals-target-select")?.addEventListener("change", (e) => {
        mealTargetProfileId = e.target.value;
        renderMeals(container, navigate);
    });

    container.querySelector("#meals-add-recipe-btn")?.addEventListener("click", openRecipeEditorModal);
    container.querySelector("#meals-add-grocery-btn")?.addEventListener("click", () => {
        activeMealsTab = "groceries";
        renderMeals(container, navigate);
    });

    container.querySelectorAll("[data-meals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeMealsTab = btn.dataset.mealsTab;
            renderMeals(container, navigate);
        });
    });

    // Plan tab controls
    container.querySelectorAll("[data-plan-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            mealPlanViewMode = btn.dataset.planMode;
            renderMeals(container, navigate);
        });
    });

    container.querySelector("#meals-prev-week")?.addEventListener("click", () => {
        mealWeekDate = new Date(mealWeekDate.getTime() - 7 * 86400000);
        renderMeals(container, navigate);
    });
    container.querySelector("#meals-next-week")?.addEventListener("click", () => {
        mealWeekDate = new Date(mealWeekDate.getTime() + 7 * 86400000);
        renderMeals(container, navigate);
    });

    container.querySelectorAll("[data-jump-meal-week]").forEach((btn) => {
        btn.addEventListener("click", () => {
            mealWeekDate = new Date(btn.dataset.jumpMealWeek + "T00:00:00");
            mealPlanViewMode = "weekly";
            renderMeals(container, navigate);
        });
    });

    container.querySelectorAll("[data-slot-meal]").forEach((btn) => {
        btn.addEventListener("click", () => openMealSlotModal(planDocId, planData, btn.dataset.slotMeal, btn.dataset.slotDay));
    });

    // Meal Prep Schedule
    container.querySelector("#add-prep-step-btn")?.addEventListener("click", () => {
        openModal("🔪 Add Meal Prep Step", `
            <form id="prep-add-form" class="space-y-3">
                <input name="day" value="Sunday Prep" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                <input name="text" required class="app-input w-full px-3.5 py-2.5 rounded-xl text-sm" placeholder="e.g., Wash & chop veggies, marinate chicken">
                <button type="submit" class="btn-primary w-full py-2.5 rounded-xl text-sm">Add Prep Step</button>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#prep-add-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const next = [...(planData.prepNotes || []), { day: fd.get("day").trim(), text: fd.get("text").trim(), done: false }];
                    await setDoc(householdDocRef(state.householdId, "mealPlans", planDocId), { prepNotes: next }, { merge: true });
                    closeModal();
                });
            }
        });
    });

    container.querySelectorAll(".toggle-prep-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            const idx = Number(cb.dataset.prepIdx);
            const next = (planData.prepNotes || []).map((p, i) => i === idx ? { ...p, done: cb.checked } : p);
            await setDoc(householdDocRef(state.householdId, "mealPlans", planDocId), { prepNotes: next }, { merge: true });
        });
    });

    container.querySelectorAll(".del-prep-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.prepIdx);
            const next = (planData.prepNotes || []).filter((_, i) => i !== idx);
            await setDoc(householdDocRef(state.householdId, "mealPlans", planDocId), { prepNotes: next }, { merge: true });
        });
    });

    // Recipes tab
    container.querySelector("#recipe-search-input")?.addEventListener("input", (e) => {
        recipeSearchTerm = e.target.value;
        renderMeals(container, navigate);
    });
    container.querySelector("#recipes-new-btn")?.addEventListener("click", openRecipeEditorModal);
    container.querySelector("#seed-starter-recipes-btn")?.addEventListener("click", async () => {
        await Promise.all(STARTER_RECIPES.map((r) => addDoc(householdCol(state.householdId, "recipes"), {
            ...r,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        })));
        showToast("Loaded starter family recipes!", "success");
    });

    container.querySelectorAll(".recipe-view-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const r = state.recipes.find((x) => x.id === btn.dataset.recipeId);
            if (!r) return;
            openModal(`🍳 ${r.title}`, `
                <div class="space-y-4 text-sm">
                    <p class="text-xs muted-text">${escapeHtml(r.prepTime || "")} ${r.calories ? `• ${r.calories} kcal/serving` : ""}</p>
                    <div>
                        <h4 class="font-bold mb-1.5">Ingredients</h4>
                        <ul class="list-disc list-inside space-y-1 text-xs secondary-text">
                            ${(r.ingredients || []).map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
                        </ul>
                    </div>
                    <div>
                        <h4 class="font-bold mb-1.5">Instructions</h4>
                        <p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(r.instructions || "")}</p>
                    </div>
                </div>
            `);
        });
    });

    container.querySelectorAll(".recipe-to-grocery-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const r = state.recipes.find((x) => x.id === btn.dataset.recipeId);
            if (!r || !Array.isArray(r.ingredients)) return;
            let added = 0;
            for (const ing of r.ingredients) {
                const ok = await syncLowStockToGrocery({ name: ing, category: "Recipe Ingredients" });
                if (ok) added++;
            }
            showToast(`Added ${added} ingredient(s) to Grocery List!`, "success");
        });
    });

    container.querySelectorAll(".recipe-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "recipes", btn.dataset.recipeId));
            showToast("Recipe removed.", "info");
        });
    });

    // Pantry tab
    container.querySelector("#pantry-search-input")?.addEventListener("input", (e) => {
        pantrySearchTerm = e.target.value;
        renderMeals(container, navigate);
    });
    container.querySelector("#pantry-add-btn")?.addEventListener("click", openPantryAddModal);

    container.querySelectorAll(".pantry-low-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const item = state.pantry.find((p) => p.id === btn.dataset.pantryId);
            if (!item) return;
            const nextLow = !item.lowStock;
            await updateDoc(householdDocRef(state.householdId, "pantry", item.id), { lowStock: nextLow });
            if (nextLow) {
                const added = await syncLowStockToGrocery(item);
                await evaluateCustomRules("pantry_low", { title: item.name, category: item.category }, showToast);
                showToast(added ? `⚡ Low Stock: "${item.name}" auto-added to Groceries!` : `Marked "${item.name}" low stock.`, "success");
            }
        });
    });

    container.querySelectorAll(".pantry-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "pantry", btn.dataset.pantryId));
        });
    });

    // Groceries tab
    container.querySelector("#inline-grocery-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await addDoc(householdCol(state.householdId, "groceries"), {
            name: fd.get("name").trim(),
            category: fd.get("category") || "Pantry",
            quantity: Number(fd.get("quantity")) || 1,
            checked: false,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        e.target.reset();
    });

    container.querySelectorAll(".grocery-toggle-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
            await updateDoc(householdDocRef(state.householdId, "groceries", cb.dataset.grocId), { checked: cb.checked });
        });
    });

    container.querySelectorAll(".grocery-del-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            await deleteDoc(householdDocRef(state.householdId, "groceries", btn.dataset.grocId));
        });
    });

    container.querySelector("#clear-checked-groceries-btn")?.addEventListener("click", async () => {
        const checked = state.groceries.filter((g) => g.checked);
        await Promise.all(checked.map((g) => deleteDoc(householdDocRef(state.householdId, "groceries", g.id))));
        showToast(`Cleared ${checked.length} checked item(s).`, "info");
    });
}