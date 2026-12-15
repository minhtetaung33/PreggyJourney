import {
    householdCol,
    householdDocRef,
    privateDocRef,
    addDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../firebase.js";

import {
    MEAL_CATALOG,
    STARTER_RECIPES,
    getNutritionTargetsForProfile,
    estimateMealNutrition,
    resolveMealNutrition,
    getNutrientHighlightTags,
    normalizeMealSlotKey
} from "../data-catalog.js";

import {
    state,
    getPrimaryProfile,
    getProfileById,
    setActiveProfile,
    getTodayISO,
    getWeekId,
    getDayKey,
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
    renderAnimatedAvatar,
    renderKawaiiIcon,
    renderProductIcon,
    renderProductIconPicker,
    bindProductIconPicker,
    guessProductIcon
} from "../avatars.js";

import {
    LITTLE_MENU_CATALOG,
    resolveLifeStage,
    getProfileMealMode,
    resolveMealPlanSlot,
    getSlotFamilyBreakdown,
    buildMemberMealPatch,
    checkFoodSafetyForProfile,
    renderFoodSafetyBadgesHtml,
    getMealCatalogForStage
} from "../life-stage.js";

const MEAL_SLOTS = [
    { key: "breakfast", label: "Breakfast", catalogCat: "breakfast", kwIcon: "my-day" },
    { key: "snackAM",   label: "AM Snack",  catalogCat: "snack",     kwIcon: "meals" },
    { key: "lunch",     label: "Lunch",     catalogCat: "lunch",     kwIcon: "meals" },
    { key: "snackPM",   label: "PM Snack",  catalogCat: "snack",     kwIcon: "more" },
    { key: "dinner",    label: "Dinner",    catalogCat: "dinner",    kwIcon: "home" }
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

const NUTRIENT_KEYS = ["iron", "calcium", "folate", "fiber", "protein", "carbs"];
const ALL_LITTLE_CATALOG = [...LITTLE_MENU_CATALOG.baby, ...LITTLE_MENU_CATALOG.toddler];

const CUSTOM_CAT_VALUE = "__custom__";
const CUSTOM_STORAGE_VALUE = "__custom_storage__";

const PRODUCT_CATEGORIES = [
    "Vegetables",
    "Fruits",
    "Meat & Poultry",
    "Seafood & Fish",
    "Dairy & Eggs",
    "Bakery & Bread",
    "Grains, Rice & Pasta",
    "Pantry & Dry Goods",
    "Canned & Jarred",
    "Sauces, Oils & Spices",
    "Frozen Foods",
    "Deli & Prepared",
    "Snacks & Sweets",
    "Beverages & Drinks",
    "Coffee & Tea",
    "Breakfast & Cereal",
    "Plant-Based & Tofu",
    "Baking Supplies",
    "Baby & Kids",
    "Pet Food & Care",
    "Household & Cleaning",
    "Health & Personal Care",
    "Other"
];

const STORAGE_LOCATIONS = ["Fridge", "Freezer", "Pantry", "Counter", "Shelf"];

const DEFAULT_SHELF_LIFE_DAYS = {
    "Vegetables": 7,
    "Fruits": 7,
    "Meat & Poultry": 4,
    "Seafood & Fish": 3,
    "Dairy & Eggs": 10,
    "Bakery & Bread": 5,
    "Grains, Rice & Pasta": 180,
    "Pantry & Dry Goods": 120,
    "Canned & Jarred": 365,
    "Sauces, Oils & Spices": 180,
    "Frozen Foods": 60,
    "Deli & Prepared": 4,
    "Snacks & Sweets": 60,
    "Beverages & Drinks": 30,
    "Coffee & Tea": 180,
    "Breakfast & Cereal": 90,
    "Plant-Based & Tofu": 10,
    "Baking Supplies": 180,
    "Baby & Kids": 120,
    "Pet Food & Care": 90,
    "Household & Cleaning": 365,
    "Health & Personal Care": 180,
    "Other": 30,
    "Produce": 7,
    "Protein": 4,
    "Bakery": 5,
    "Frozen": 60,
    "Pantry": 90,
    "Snacks": 60,
    "Beverages": 30,
    "Household": 365,
    "Health": 180
};

const DEFAULT_STORAGE_BY_CATEGORY = {
    "Vegetables": "Fridge",
    "Fruits": "Fridge",
    "Meat & Poultry": "Fridge",
    "Seafood & Fish": "Fridge",
    "Dairy & Eggs": "Fridge",
    "Bakery & Bread": "Counter",
    "Grains, Rice & Pasta": "Pantry",
    "Pantry & Dry Goods": "Pantry",
    "Canned & Jarred": "Pantry",
    "Sauces, Oils & Spices": "Pantry",
    "Frozen Foods": "Freezer",
    "Deli & Prepared": "Fridge",
    "Snacks & Sweets": "Pantry",
    "Beverages & Drinks": "Fridge",
    "Coffee & Tea": "Shelf",
    "Breakfast & Cereal": "Pantry",
    "Plant-Based & Tofu": "Fridge",
    "Baking Supplies": "Pantry",
    "Baby & Kids": "Shelf",
    "Pet Food & Care": "Pantry",
    "Household & Cleaning": "Shelf",
    "Health & Personal Care": "Shelf",
    "Other": "Pantry",
    "Produce": "Fridge",
    "Protein": "Fridge",
    "Bakery": "Counter",
    "Frozen": "Freezer",
    "Pantry": "Pantry",
    "Snacks": "Pantry",
    "Beverages": "Fridge",
    "Household": "Shelf",
    "Health": "Shelf"
};

const CATEGORY_ICON_HINTS = {
    "Vegetables": "broccoli",
    "Fruits": "strawberry",
    "Meat & Poultry": "meat",
    "Seafood & Fish": "fish",
    "Dairy & Eggs": "milk",
    "Bakery & Bread": "bread",
    "Grains, Rice & Pasta": "rice",
    "Pantry & Dry Goods": "pantry",
    "Canned & Jarred": "soup",
    "Sauces, Oils & Spices": "sauce",
    "Frozen Foods": "frozen",
    "Deli & Prepared": "chicken",
    "Snacks & Sweets": "snack",
    "Beverages & Drinks": "drink",
    "Coffee & Tea": "coffee",
    "Breakfast & Cereal": "eggs",
    "Plant-Based & Tofu": "avocado",
    "Baking Supplies": "bread",
    "Baby & Kids": "babycare",
    "Pet Food & Care": "pet",
    "Household & Cleaning": "cleaning",
    "Health & Personal Care": "medicine",
    "Other": "pantry"
};

let activeSubtab = "planner";
let currentWeekDate = new Date();
let selectedNutritionDayKey = getDayKey(new Date());
let previewCountMode = "planned";
let grocerySearch = "";
let groceryCategoryFilter = "all";
let pantrySearch = "";
let pantryCategoryFilter = "all";
let pantryFilter = "all";
let pantrySort = "expiry";
let recipeSearch = "";

function getFocusedMealProfile() {
    if (!state.activeProfileId || state.activeProfileId === "all") return null;
    return getProfileById(state.activeProfileId) || null;
}

function getProfileHealthCheckins(profileId, weekId) {
    if (!profileId) return {};
    const docId = `${profileId}_${weekId}`;
    return state.healthLogs[docId]?.mealCheckins || {};
}

async function toggleMealEatenForProfile(profileId, weekId, dayKey, slotKey, nextVal) {
    if (!profileId || !state.householdId || !state.userId) return;
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const prevCheckins = existing.mealCheckins || {};
    const dayMap = { ...(prevCheckins[dayKey] || {}), [slotKey]: Boolean(nextVal) };
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap },
        updatedAt: serverTimestamp()
    }, { merge: true });
}

async function markFamilyAteTogether(plan, weekId, slotKey, dayKey) {
    const breakdown = getSlotFamilyBreakdown(plan, slotKey, dayKey, state.profiles || []);
    if (!breakdown.sharedMeal || breakdown.joiningFamily.length === 0) {
        showToast("No household members are on the Family Table for this slot.", "info");
        return 0;
    }

    await Promise.all(
        breakdown.joiningFamily.map((p) => toggleMealEatenForProfile(p.id, weekId, dayKey, slotKey, true))
    );
    showToast(`Marked "${breakdown.sharedMeal}" eaten for ${breakdown.joiningFamily.map((p) => p.name).join(", ")}!`, "success");
    return breakdown.joiningFamily.length;
}

function getSavedCustomCategories() {
    const standardSet = new Set(PRODUCT_CATEGORIES.map((c) => c.toLowerCase()));
    const customMap = new Map();
    [...(state.groceries || []), ...(state.pantry || [])].forEach((item) => {
        const cat = String(item.category || "").trim();
        if (!cat) return;
        const lower = cat.toLowerCase();
        if (!standardSet.has(lower) && !customMap.has(lower)) {
            customMap.set(lower, cat);
        }
    });
    return Array.from(customMap.values()).sort((a, b) => a.localeCompare(b));
}

function getSavedCustomStorageLocations() {
    const standardSet = new Set(STORAGE_LOCATIONS.map((s) => s.toLowerCase()));
    const customMap = new Map();
    (state.pantry || []).forEach((item) => {
        const loc = String(item.storage || "").trim();
        if (!loc) return;
        const lower = loc.toLowerCase();
        if (!standardSet.has(lower) && !customMap.has(lower)) {
            customMap.set(lower, loc);
        }
    });
    return Array.from(customMap.values()).sort((a, b) => a.localeCompare(b));
}

function renderCategorySelectOptions(selectedCat = "Vegetables", { includeAllOption = false, includeCustomOption = true } = {}) {
    const customCats = getSavedCustomCategories();
    const sel = String(selectedCat || "").trim();
    const standardSet = new Set(PRODUCT_CATEGORIES);
    const customSet = new Set(customCats);

    if (sel && sel !== "all" && sel !== CUSTOM_CAT_VALUE && !standardSet.has(sel) && !customSet.has(sel)) {
        customCats.push(sel);
        customCats.sort((a, b) => a.localeCompare(b));
    }

    let html = "";
    if (includeAllOption) {
        html += `<option value="all" ${sel === "all" ? "selected" : ""}>All Categories</option>`;
    }

    html += PRODUCT_CATEGORIES.map((c) => `
        <option value="${escapeHtml(c)}" ${sel === c ? "selected" : ""}>${escapeHtml(c)}</option>
    `).join("");

    if (customCats.length > 0) {
        html += `<optgroup label="Custom Categories">
            ${customCats.map((c) => `<option value="${escapeHtml(c)}" ${sel === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
        </optgroup>`;
    }

    if (includeCustomOption) {
        html += `<option value="${CUSTOM_CAT_VALUE}" ${sel === CUSTOM_CAT_VALUE ? "selected" : ""}>+ Custom Category...</option>`;
    }
    return html;
}

function renderStorageSelectOptions(selectedStorage = "Fridge", { includeCustomOption = true } = {}) {
    const customLocs = getSavedCustomStorageLocations();
    const sel = String(selectedStorage || "").trim();
    const standardSet = new Set(STORAGE_LOCATIONS);
    const customSet = new Set(customLocs);

    if (sel && sel !== CUSTOM_STORAGE_VALUE && !standardSet.has(sel) && !customSet.has(sel)) {
        customLocs.push(sel);
        customLocs.sort((a, b) => a.localeCompare(b));
    }

    let html = STORAGE_LOCATIONS.map((loc) => `
        <option value="${escapeHtml(loc)}" ${sel === loc ? "selected" : ""}>${escapeHtml(loc)}</option>
    `).join("");

    if (customLocs.length > 0) {
        html += `<optgroup label="Custom Storage">
            ${customLocs.map((loc) => `<option value="${escapeHtml(loc)}" ${sel === loc ? "selected" : ""}>${escapeHtml(loc)}</option>`).join("")}
        </optgroup>`;
    }

    if (includeCustomOption) {
        html += `<option value="${CUSTOM_STORAGE_VALUE}" ${sel === CUSTOM_STORAGE_VALUE ? "selected" : ""}>+ Custom Storage...</option>`;
    }
    return html;
}

function smartGuessFoodIcon(name = "", category = "") {
    const byName = guessProductIcon(name, "");
    if (byName && byName !== "pantry") return byName;
    if (CATEGORY_ICON_HINTS[category]) return CATEGORY_ICON_HINTS[category];
    return guessProductIcon(name, category);
}

function resolveCategoryFromForm(formData, defaultCat = "Other") {
    const selected = String(formData.get("category") || "").trim();
    if (selected === CUSTOM_CAT_VALUE) {
        const custom = String(formData.get("customCategory") || "").trim();
        return custom || defaultCat;
    }
    return selected || defaultCat;
}

function resolveStorageFromForm(formData, defaultStorage = "Pantry") {
    const selected = String(formData.get("storage") || "").trim();
    if (selected === CUSTOM_STORAGE_VALUE) {
        const custom = String(formData.get("customStorage") || "").trim();
        return custom || defaultStorage;
    }
    return selected || defaultStorage;
}

function bindCustomSelectToggle(selectEl, wrapEl, inputEl, triggerValue = CUSTOM_CAT_VALUE) {
    if (!selectEl || !wrapEl || !inputEl) return;
    const sync = () => {
        const isCustom = selectEl.value === triggerValue;
        wrapEl.classList.toggle("hidden", !isCustom);
        inputEl.required = isCustom;
        if (isCustom) {
            setTimeout(() => inputEl.focus(), 20);
        } else {
            inputEl.value = "";
        }
    };
    selectEl.addEventListener("change", sync);
    sync();
}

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

function findAllergyMatches(text, explicitAllergens = []) {
    const hay = String(text || "").toLowerCase();
    const expLower = (explicitAllergens || []).map((x) => String(x || "").toLowerCase());
    return getHouseholdAllergies().filter((a) => {
        if (expLower.some((e) => e.includes(a.lower) || a.lower.includes(e))) return true;
        return hay && hay.includes(a.lower);
    });
}

function computePlannedDayNutrition(plan, weekId, dayKey, profile, countMode = "planned") {
    const targets = getNutritionTargetsForProfile(profile);
    const customNutrients = plan?.customNutrients || {};
    const dayCheckins = profile ? (getProfileHealthCheckins(profile.id, weekId)[dayKey] || {}) : {};
    const totals = { calories: 0, iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 };
    let plannedCount = 0;
    let eatenCount = 0;

    MEAL_SLOTS.forEach((slot) => {
        const resolved = resolveMealPlanSlot(plan, slot.key, dayKey, profile);
        const mealName = resolved.mealName;
        if (!mealName) return;
        plannedCount += 1;
        const isEaten = Boolean(dayCheckins[slot.key]);
        if (isEaten) eatenCount += 1;

        if (countMode === "eaten" && !isEaten) return;

        const info = resolveMealNutrition(mealName, {
            customNutrients,
            recipes: state.recipes,
            slot: slot.catalogCat,
            extraCatalog: ALL_LITTLE_CATALOG
        });
        totals.calories += Number(info.calories) || 0;
        NUTRIENT_KEYS.forEach((k) => {
            totals[k] += Number(info.nutrients?.[k]) || 0;
        });
    });

    const evalBar = (val, goal) => {
        const pct = goal > 0 ? Math.min(100, Math.round((val / goal) * 100)) : 0;
        if (pct >= 80) return { status: "Good", pct, textClass: "text-emerald-500", barClass: "bg-emerald-500" };
        if (pct >= 40) return { status: "Okay", pct, textClass: "text-amber-500", barClass: "bg-amber-500" };
        return { status: "Low", pct, textClass: "text-rose-500", barClass: "bg-rose-500" };
    };

    const statusMap = {};
    NUTRIENT_KEYS.forEach((k) => {
        statusMap[k] = evalBar(totals[k], targets[k]);
    });

    return { targets, totals, statusMap, plannedCount, eatenCount };
}

async function smartRestockToGroceries({ name, category = "Pantry & Dry Goods", unit = "", productIcon = "", sourceGroceryId = "" }) {
    if (!state.householdId) return { action: "none" };
    const cleanName = String(name || "").trim();
    if (!cleanName) return { action: "none" };
    const lowerName = cleanName.toLowerCase();

    const existing =
        (sourceGroceryId && state.groceries.find((g) => g.id === sourceGroceryId))
        || state.groceries.find((g) => String(g.name || "").trim().toLowerCase() === lowerName);

    if (existing) {
        if (existing.checked) {
            await updateDoc(householdDocRef(state.householdId, "groceries", existing.id), {
                checked: false,
                pantryItemId: "",
                updatedAt: serverTimestamp()
            });
            return { action: "unchecked", name: existing.name };
        }
        const nextQty = (Number(existing.quantity) || 1) + 1;
        await updateDoc(householdDocRef(state.householdId, "groceries", existing.id), {
            quantity: nextQty,
            updatedAt: serverTimestamp()
        });
        return { action: "incremented", name: existing.name, quantity: nextQty };
    }

    await addDoc(householdCol(state.householdId, "groceries"), {
        name: cleanName,
        category: category || "Pantry & Dry Goods",
        quantity: 1,
        unit: unit || "",
        productIcon: productIcon || smartGuessFoodIcon(cleanName, category),
        checked: false,
        createdBy: state.userId,
        createdAt: serverTimestamp()
    });
    return { action: "added", name: cleanName };
}

function showRestockToast(result) {
    if (!result || result.action === "none") return;
    if (result.action === "unchecked") {
        showToast(`Unchecked "${result.name}" — moved back to To Buy in Groceries!`, "success");
    } else if (result.action === "incremented") {
        showToast(`"${result.name}" is already in Groceries — updated to Qty ${result.quantity}!`, "info");
    } else if (result.action === "added") {
        showToast(`Added "${result.name}" back to Groceries!`, "success");
    }
}

export function renderMeals(container, navigate) {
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

            <section class="module-banner surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-4" style="background: linear-gradient(135deg, rgba(245,158,11,0.14), rgba(244,114,182,0.10));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("meals", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <h1 class="font-display text-2xl font-extrabold tracking-tight">Meals, Groceries &amp; Food Inventory</h1>
                        <p class="text-xs sm:text-sm muted-text mt-0.5">
                            Shared Family Table + Personal Plates &amp; Little Menus, 1-tap Mark as Eaten synced to Health Hub, and smart Food Inventory.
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

            <div id="meals-subtab-body">
                ${activeSubtab === "planner"   ? renderMealPlannerTab()
                : activeSubtab === "groceries" ? renderGroceriesTab()
                : activeSubtab === "pantry"    ? renderPantryTab()
                : renderRecipesTab()}
            </div>
        </div>
    `;

    bindMealsEvents(container, navigate);
}

function renderMealPlannerTab() {
    const weekId = getWeekId(currentWeekDate);
    const plan = state.mealPlans[weekId] || {};
    const customNutrients = plan.customNutrients || {};
    const focusedProfile = getFocusedMealProfile();
    const isAllHousehold = !focusedProfile;
    const nutritionProfile = focusedProfile || getPrimaryProfile();
    const stage = resolveLifeStage(nutritionProfile);
    const focusedStage = focusedProfile ? resolveLifeStage(focusedProfile) : null;
    const focusedMealMode = focusedProfile ? getProfileMealMode(plan, focusedProfile) : "family";

    const activeCountMode = focusedProfile ? previewCountMode : "planned";
    const dayStats = computePlannedDayNutrition(plan, weekId, selectedNutritionDayKey, nutritionProfile, activeCountMode);
    const calPct = dayStats.targets.calories > 0
        ? Math.min(100, Math.round((dayStats.totals.calories / dayStats.targets.calories) * 100))
        : 0;
    const mealFillPct = Math.round((dayStats.plannedCount / 5) * 100);
    const activeDayMeta = WEEK_DAYS.find((d) => d.key === selectedNutritionDayKey) || WEEK_DAYS[0];
    const memberCheckins = focusedProfile ? getProfileHealthCheckins(focusedProfile.id, weekId) : {};

    return `
        <div class="space-y-4">

            <section class="surface-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            data-meal-scope-pick="all"
                            class="plate-scope-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all ${isAllHousehold ? "btn-primary" : "btn-secondary"}"
                        >
                            <span>🏡</span>
                            <span>Family Table (All)</span>
                        </button>
                        ${(state.profiles || []).map((p) => {
                            const pStage = resolveLifeStage(p);
                            const pMode = getProfileMealMode(plan, p);
                            const isSelected = focusedProfile?.id === p.id;
                            return `
                                <button
                                    type="button"
                                    data-meal-scope-pick="${escapeHtml(p.id)}"
                                    class="plate-scope-pill inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-xs font-bold transition-all ${isSelected ? "btn-primary" : "btn-secondary"}"
                                    title="Switch to ${escapeHtml(p.name)}'s ${pMode === "independent" ? "Little / Separate Menu" : "Personal Plate"}"
                                >
                                    ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                    <span>${escapeHtml(p.name)}</span>
                                    <span class="text-[9.5px] opacity-85">${pStage.isLittle ? (pStage.tier === "baby" ? "🍼" : "🧸") : pStage.tier === "senior" ? "🌿" : pStage.tier === "pet" ? "🐾" : ""}</span>
                                </button>
                            `;
                        }).join("")}
                    </div>

                    ${focusedProfile ? `
                        <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-bold">
                            <button type="button" data-member-meal-mode="family" class="px-2.5 py-1 rounded-full ${focusedMealMode === "family" ? "btn-primary" : ""}" title="Inherit shared Family Table meals, with option to swap any slot">
                                🏡 Join Family Table
                            </button>
                            <button type="button" data-member-meal-mode="independent" class="px-2.5 py-1 rounded-full ${focusedMealMode === "independent" ? "btn-primary" : ""}" title="Keep a completely separate menu (ideal for baby/toddler or special diets)">
                                ${focusedStage?.isLittle ? "🧸 Little Menu" : "✨ Separate Menu"}
                            </button>
                        </div>
                    ` : `
                        <span class="text-[11px] font-semibold muted-text">
                            Shared baseline menu — individuals can check ✓ Eaten or swap any slot for workdays!
                        </span>
                    `}
                </div>
            </section>

            <section class="surface-card p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 min-w-0">
                        ${nutritionProfile
                            ? renderAnimatedAvatar(nutritionProfile.avatar, { size: "sm", photoUrl: nutritionProfile.photoUrl || "", name: nutritionProfile.name, interactive: false })
                            : renderKawaiiIcon("health", { size: "sm", animate: false })
                        }
                        <div class="min-w-0">
                            <h2 class="font-display font-extrabold text-sm sm:text-base flex flex-wrap items-center gap-1.5">
                                <span>${stage.isUnder18 ? `${escapeHtml(stage.mealSectionTitle)}` : "Live Nutrition Preview"} • ${escapeHtml(activeDayMeta.full)}</span>
                                <span class="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${stage.pillClass}">${escapeHtml(stage.badge)}</span>
                                <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full app-pill">Synced to Health</span>
                            </h2>
                            <p class="text-[11px] muted-text">
                                ${isAllHousehold
                                    ? `Previewing Family Table nutrition against ${escapeHtml(nutritionProfile?.name || "primary")}'s targets. Select a person above to mark Eaten or swap meals.`
                                    : stage.isUnder18
                                        ? `Positive growth &amp; nutrient balance for ${escapeHtml(focusedProfile.name)} (${dayStats.eatenCount}/${dayStats.plannedCount} eaten today).`
                                        : `Tracking ${escapeHtml(focusedProfile.name)}'s plate (${dayStats.eatenCount}/${dayStats.plannedCount} eaten today) synced 1:1 with Health Hub.`
                                }
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                        ${focusedProfile ? `
                            <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[10.5px] font-bold mr-1">
                                <button type="button" data-preview-count-mode="planned" class="px-2 py-0.5 rounded-full ${previewCountMode === "planned" ? "btn-primary" : ""}">All Planned</button>
                                <button type="button" data-preview-count-mode="eaten" class="px-2 py-0.5 rounded-full ${previewCountMode === "eaten" ? "btn-primary" : ""}">Eaten (${dayStats.eatenCount}/${dayStats.plannedCount})</button>
                            </div>
                        ` : ""}
                        ${WEEK_DAYS.map((d) => `
                            <button
                                type="button"
                                data-nutr-day="${d.key}"
                                class="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${d.key === selectedNutritionDayKey ? "btn-primary" : "btn-secondary"}"
                            >
                                ${d.short}
                            </button>
                        `).join("")}
                        <button type="button" id="mp-open-health-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ml-1">
                            ${renderKawaiiIcon("health", { size: "xs", animate: false })}
                            <span>Health →</span>
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div class="subtle-card p-3.5 lg:col-span-4 space-y-2">
                        ${stage.isUnder18 ? `
                            <div class="flex items-center justify-between text-xs font-bold">
                                <span class="muted-text">${stage.tier === "toddler" ? "🌈 Rainbow Mini-Meals" : "🌱 Growth Fuel Meals"}</span>
                                <span class="font-display font-extrabold text-sm">${dayStats.plannedCount}/5 <span class="text-[11px] font-semibold muted-text">(${dayStats.eatenCount} eaten)</span></span>
                            </div>
                            <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                <div class="h-full rounded-full transition-all duration-500" style="width:${mealFillPct}%; background: linear-gradient(90deg, #34d399, #fbbf24, #f472b6);"></div>
                            </div>
                        ` : `
                            <div class="flex items-center justify-between text-xs font-bold">
                                <span class="muted-text">${activeCountMode === "eaten" ? "Eaten Energy" : "Planned Energy"} (${dayStats.plannedCount}/5)</span>
                                <span class="font-display font-extrabold text-sm">${dayStats.totals.calories} <span class="text-[11px] font-semibold muted-text">/ ${dayStats.targets.calories} kcal</span></span>
                            </div>
                            <div class="w-full h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                <div class="h-full rounded-full transition-all duration-500" style="width:${calPct}%; background: var(--accent-gradient);"></div>
                            </div>
                        `}
                    </div>

                    <div class="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                        ${NUTRIENT_KEYS.map((k) => {
                            const info = dayStats.statusMap[k];
                            return `
                                <div class="subtle-card p-2.5 space-y-1">
                                    <div class="flex items-center justify-between text-[11px] font-bold capitalize">
                                        <span>${escapeHtml(k)}</span>
                                        <span class="${info.textClass}">${info.pct}%</span>
                                    </div>
                                    <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full ${info.barClass}" style="width:${info.pct}%"></div>
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </div>
            </section>

            <div class="surface-card p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-2">
                        <button type="button" id="mp-prev-week" class="icon-btn w-9 h-9 rounded-full flex items-center justify-center font-bold" title="Previous Week">‹</button>
                        <span class="font-display font-extrabold text-sm sm:text-base px-2">${escapeHtml(formatWeekRangeLabel(currentWeekDate))}</span>
                        <button type="button" id="mp-next-week" class="icon-btn w-9 h-9 rounded-full flex items-center justify-center font-bold" title="Next Week">›</button>
                        <button type="button" id="mp-today-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-semibold">This Week</button>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" id="mp-autofill-week-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5" title="Fill empty slots with age- &amp; allergy-safe meals">
                            ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                            <span>${focusedProfile ? `Auto-Fill ${escapeHtml(focusedProfile.name)}'s Menu` : "Auto-Fill Family Table"}</span>
                        </button>
                        <button type="button" id="mp-clear-week-btn" class="btn-danger px-3 py-1.5 rounded-full text-xs font-bold">
                            ${focusedProfile ? "Reset Personal Swaps" : "Clear Family Table"}
                        </button>
                    </div>
                </div>

                <div class="overflow-x-auto custom-scroll pb-1">
                    <div class="min-w-[880px] grid grid-cols-8 gap-2">
                        <div></div>
                        ${WEEK_DAYS.map((d) => {
                            let dayCal = 0;
                            let dayPlanned = 0;
                            let dayEaten = 0;
                            MEAL_SLOTS.forEach((s) => {
                                const res = resolveMealPlanSlot(plan, s.key, d.key, focusedProfile);
                                if (res.mealName) {
                                    dayPlanned += 1;
                                    if (focusedProfile && memberCheckins[d.key]?.[s.key]) dayEaten += 1;
                                    const info = resolveMealNutrition(res.mealName, {
                                        customNutrients,
                                        recipes: state.recipes,
                                        slot: s.catalogCat,
                                        extraCatalog: ALL_LITTLE_CATALOG
                                    });
                                    dayCal += Number(info.calories) || 0;
                                }
                            });
                            const isFocusDay = d.key === selectedNutritionDayKey;
                            const subLabel = focusedStage?.isUnder18
                                ? (dayPlanned > 0 ? `${dayEaten}/${dayPlanned} eaten` : "—")
                                : (dayCal > 0 ? `${dayCal} kcal` : "—");
                            return `
                                <button
                                    type="button"
                                    data-nutr-day="${d.key}"
                                    class="text-center py-1.5 px-2 rounded-2xl transition-all cursor-pointer ${isFocusDay ? "app-pill ring-1 ring-white/70" : "hover:bg-white/15"}"
                                    title="Click to inspect ${d.full}'s nutrition above"
                                >
                                    <p class="font-display font-extrabold text-xs">${d.short}</p>
                                    <p class="text-[10px] ${dayPlanned > 0 ? "font-bold" : "muted-text"}">${subLabel}</p>
                                </button>
                            `;
                        }).join("")}

                        ${MEAL_SLOTS.map((slot) => `
                            <div class="flex items-center gap-1.5 pr-1 text-xs font-extrabold muted-text">
                                ${renderKawaiiIcon(slot.kwIcon, { size: "xs", animate: false })}
                                <span>${slot.label}</span>
                            </div>
                            ${WEEK_DAYS.map((day) => {
                                const resolved = resolveMealPlanSlot(plan, slot.key, day.key, focusedProfile);
                                const mealVal = resolved.mealName;
                                const isFocusDay = day.key === selectedNutritionDayKey;
                                const isEaten = Boolean(focusedProfile && mealVal && memberCheckins[day.key]?.[slot.key]);

                                const info = mealVal
                                    ? resolveMealNutrition(mealVal, {
                                        customNutrients,
                                        recipes: state.recipes,
                                        slot: slot.catalogCat,
                                        extraCatalog: ALL_LITTLE_CATALOG
                                    })
                                    : null;

                                let warnBadge = "";
                                let hasDanger = false;
                                if (mealVal) {
                                    if (focusedProfile) {
                                        const safety = checkFoodSafetyForProfile(mealVal, focusedProfile);
                                        if (safety.length > 0) {
                                            hasDanger = safety[0].severity === "danger";
                                            warnBadge = `<span class="text-[9px] font-extrabold ${hasDanger ? "text-rose-500" : "text-amber-600 dark:text-amber-300"} truncate max-w-full">${safety[0].icon} ${escapeHtml(safety[0].label.split(":")[0])}</span>`;
                                        }
                                    } else {
                                        const catalogHit = MEAL_CATALOG.find((m) => m.name.toLowerCase() === mealVal.toLowerCase());
                                        const allergyHits = findAllergyMatches(mealVal, catalogHit?.allergens || []);
                                        if (allergyHits.length > 0) {
                                            hasDanger = true;
                                            warnBadge = `<span class="text-[9px] font-extrabold text-rose-500">⚠️ ${escapeHtml(allergyHits[0].allergen)}</span>`;
                                        }
                                    }
                                }

                                let breakdownHtml = "";
                                if (isAllHousehold) {
                                    const bd = getSlotFamilyBreakdown(plan, slot.key, day.key, state.profiles || []);
                                    if (bd.overrides.length > 0) {
                                        breakdownHtml = `
                                            <span class="meal-source-badge meal-source-personal">
                                                ✨ ${bd.overrides.length} custom
                                            </span>
                                        `;
                                    }
                                }

                                const sourceChip = focusedProfile
                                    ? (resolved.source === "personal"
                                        ? `<span class="meal-source-badge meal-source-personal">✨ Personal</span>`
                                        : resolved.source === "family"
                                            ? `<span class="meal-source-badge meal-source-family">🏡 Family</span>`
                                            : resolved.source === "skipped"
                                                ? `<span class="meal-source-badge meal-source-skipped">🍽️ Out / Skip</span>`
                                                : "")
                                    : breakdownHtml;

                                return `
                                    <div
                                        role="button"
                                        tabindex="0"
                                        data-meal-slot="${slot.key}"
                                        data-meal-day="${day.key}"
                                        class="meal-slot-card ${mealVal ? "filled" : ""} ${isEaten ? "is-eaten" : ""} ${resolved.source === "personal" ? "is-personal-plate" : ""} ${isFocusDay ? "ring-1 ring-violet-400/55" : ""} ${hasDanger ? "!border-rose-500" : ""}"
                                        title="Tap to edit, swap, or mark ${slot.label} for ${day.full}"
                                    >
                                        ${mealVal ? `
                                            <div class="flex flex-col items-center gap-1 w-full">
                                                <div class="w-full flex items-center justify-between gap-1">
                                                    ${sourceChip || "<span></span>"}
                                                    ${focusedProfile ? `
                                                        <button
                                                            type="button"
                                                            data-toggle-eaten-slot="${slot.key}"
                                                            data-toggle-eaten-day="${day.key}"
                                                            class="meal-eaten-chip ${isEaten ? "checked" : ""}"
                                                            title="${isEaten ? "Marked Eaten (click to undo)" : "Tap to Mark as Eaten"}"
                                                        >
                                                            ${isEaten ? "✓" : "○"}
                                                        </button>
                                                    ` : `
                                                        <button
                                                            type="button"
                                                            data-family-ate-slot="${slot.key}"
                                                            data-family-ate-day="${day.key}"
                                                            class="meal-eaten-chip"
                                                            title="Mark eaten for everyone on Family Table"
                                                        >
                                                            🍽️
                                                        </button>
                                                    `}
                                                </div>
                                                ${renderProductIcon(mealVal, { size: "xs" })}
                                                <span class="text-[11px] font-bold leading-snug line-clamp-2 ${isEaten ? "text-emerald-600 dark:text-emerald-300" : ""}">${escapeHtml(mealVal)}</span>
                                                ${(!focusedStage?.isUnder18 && info?.calories) ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.2 rounded-full subtle-card">${info.calories} kcal</span>` : ""}
                                                ${warnBadge}
                                            </div>
                                        ` : resolved.source === "skipped" ? `
                                            <div class="flex flex-col items-center gap-1">
                                                ${sourceChip}
                                                <span class="text-[10px] muted-text">Tap to edit</span>
                                            </div>
                                        ` : `
                                            <div class="flex flex-col items-center gap-1">
                                                ${sourceChip}
                                                <span class="text-[11px] muted-text">${focusedProfile && focusedMealMode === "independent" && resolved.sharedMeal ? "+ Little Menu" : "+ Plan"}</span>
                                            </div>
                                        `}
                                    </div>
                                `;
                            }).join("")}
                        `).join("")}
                    </div>
                </div>
            </div>
        </div>
    `;
}

function renderGroceriesListMarkup() {
    const q = grocerySearch.trim().toLowerCase();
    const filtered = state.groceries
        .filter((g) => {
            if (groceryCategoryFilter !== "all" && (g.category || "Pantry & Dry Goods") !== groceryCategoryFilter) return false;
            if (q) {
                const hay = `${g.name || ""} ${g.category || ""} ${g.notes || ""} ${g.unit || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        })
        .sort((a, b) => Number(Boolean(a.checked)) - Number(Boolean(b.checked)) || (a.name || "").localeCompare(b.name || ""));

    const unbought = filtered.filter((g) => !g.checked);
    const bought = filtered.filter((g) => g.checked);
    const isFiltering = Boolean(q || groceryCategoryFilter !== "all");

    return `
        <h2 class="font-display font-bold text-base">To Buy (${unbought.length})</h2>
        ${unbought.length === 0 ? `
            <div class="subtle-card p-6 text-center">
                <div class="mb-2 flex justify-center">${renderProductIcon("strawberry", { size: "lg" })}</div>
                <p class="text-sm font-bold">${isFiltering ? `No unbought items match "${escapeHtml(grocerySearch || groceryCategoryFilter)}"` : "Your shopping list is empty!"}</p>
                <p class="text-xs muted-text mt-1">${isFiltering ? "Try clearing your search or check the stocked items below." : "Add items above — when you check them off at the store, they automatically land in Food Inventory with today's purchase date."}</p>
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
    `;
}

function renderGroceriesTab() {
    const totalChecked = state.groceries.filter((g) => g.checked).length;

    return `
        <div class="space-y-4">
            <form id="inline-add-grocery-form" class="surface-card p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-extrabold uppercase tracking-wider muted-text">Add to Shopping List</p>
                    <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full app-pill">
                        ✓ Checking an item automatically stocks your Food Inventory!
                    </span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input name="name" required class="app-input sm:col-span-5 px-4 py-2.5 rounded-full text-sm" placeholder="e.g., Organic Milk, Broccoli, Mangoes...">
                    <select name="category" id="inline-grocery-cat-select" class="app-input sm:col-span-3 px-3.5 py-2.5 rounded-full text-sm">
                        ${renderCategorySelectOptions("Vegetables", { includeCustomOption: true })}
                    </select>
                    <input type="number" name="quantity" min="1" value="1" class="app-input sm:col-span-2 px-3.5 py-2.5 rounded-full text-sm text-center" title="Quantity">
                    <button type="submit" class="btn-primary sm:col-span-2 py-2.5 px-4 rounded-full text-sm">Add</button>
                </div>
                <div id="inline-custom-cat-wrap" class="hidden">
                    <input name="customCategory" id="inline-custom-cat-input" class="app-input w-full px-4 py-2 rounded-full text-xs sm:text-sm" placeholder="Enter your custom category (e.g., Asian Market, Organic, Costco Bulk)...">
                </div>
            </form>

            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-2 flex-1">
                    <input type="search" id="grocery-search-input" value="${escapeHtml(grocerySearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-64" placeholder="Search groceries...">
                    <select id="grocery-cat-filter" class="app-input px-3.5 py-2 rounded-full text-xs font-semibold">
                        ${renderCategorySelectOptions(groceryCategoryFilter, { includeAllOption: true, includeCustomOption: false })}
                    </select>
                </div>
                ${totalChecked > 0 ? `
                    <button type="button" id="grocery-clear-checked-btn" class="btn-danger px-3.5 py-2 rounded-full text-xs font-bold">
                        Clear Checked (${totalChecked})
                    </button>
                ` : ""}
            </div>

            <div id="groceries-list-mount" class="surface-card p-5 space-y-3">
                ${renderGroceriesListMarkup()}
            </div>
        </div>
    `;
}

function renderGroceryRow(g) {
    const iconId = g.productIcon || smartGuessFoodIcon(g.name, g.category);
    const qty = Math.max(1, Number(g.quantity) || 1);
    const unitText = g.unit ? ` ${g.unit}` : "";

    return `
        <div class="subtle-card px-3.5 py-3 flex items-center gap-3 ${g.checked ? "opacity-75" : ""}" data-grocery-id="${escapeHtml(g.id)}">
            <input type="checkbox" class="app-checkbox grocery-check-toggle flex-shrink-0" ${g.checked ? "checked" : ""} title="${g.checked ? "Uncheck item" : "Check off & auto-add to Food Inventory"}">
            ${renderProductIcon(iconId, { category: g.category, size: "md" })}
            <div class="flex-1 min-w-0">
                <p class="text-sm font-bold truncate ${g.checked ? "line-through" : ""}">${escapeHtml(g.name)}</p>
                <div class="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] muted-text">
                    <span class="font-semibold">${escapeHtml(g.category || "Pantry & Dry Goods")}</span>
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

function renderPantryListMarkup() {
    const q = pantrySearch.trim().toLowerCase();
    const filtered = state.pantry
        .filter((item) => {
            if (pantryCategoryFilter !== "all" && (item.category || "Pantry & Dry Goods") !== pantryCategoryFilter) return false;
            if (q) {
                const hay = `${item.name || ""} ${item.category || ""} ${item.storage || ""} ${item.notes || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (pantryFilter === "soon") {
                const d = diffDaysFromToday(item.expiryDate);
                return d !== null && d >= 0 && d <= 5;
            }
            if (pantryFilter === "expired") {
                const d = diffDaysFromToday(item.expiryDate);
                return d !== null && d < 0;
            }
            if (pantryFilter !== "all") {
                return (item.storage || "Pantry") === pantryFilter;
            }
            return true;
        })
        .sort((a, b) => {
            if (pantrySort === "name") return (a.name || "").localeCompare(b.name || "");
            if (pantrySort === "bought") return (b.boughtDate || "").localeCompare(a.boughtDate || "");
            const ea = a.expiryDate || "9999-12-31";
            const eb = b.expiryDate || "9999-12-31";
            return ea.localeCompare(eb);
        });

    if (filtered.length === 0) {
        return `
            <div class="surface-card p-10 text-center">
                <div class="mb-3 flex justify-center">${renderProductIcon("pantry", { size: "lg" })}</div>
                <p class="font-display font-bold text-base">${q || pantryFilter !== "all" || pantryCategoryFilter !== "all" ? "No matching Food Inventory items" : "No items in Food Inventory yet"}</p>
                <p class="text-xs muted-text mt-1 mb-4">Add items directly with Bought &amp; Expiry dates, or check off items in Groceries to stock them automatically.</p>
                <button type="button" id="pantry-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">+ Add Food Item</button>
            </div>
        `;
    }

    return `
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            ${filtered.map((item) => {
                const iconId = item.productIcon || smartGuessFoodIcon(item.name, item.category);
                const qty = Math.max(0, Number(item.quantity) || 1);
                const unitStr = item.unit ? ` ${item.unit}` : "";
                const freshness = getFreshnessInfo(item.expiryDate);

                const lowerName = String(item.name || "").trim().toLowerCase();
                const linkedGrocery =
                    (item.sourceGroceryId && state.groceries.find((g) => g.id === item.sourceGroceryId))
                    || state.groceries.find((g) => String(g.name || "").trim().toLowerCase() === lowerName);
                const restockLabel = linkedGrocery
                    ? (linkedGrocery.checked ? "↺ Uncheck Grocery" : "✓ In Groceries (+1)")
                    : "+ Groceries";

                return `
                    <article class="surface-card p-4 flex flex-col justify-between gap-3" data-pantry-id="${escapeHtml(item.id)}">
                        <div class="flex items-start gap-3">
                            ${renderProductIcon(iconId, { category: item.category, size: "lg" })}
                            <div class="flex-1 min-w-0">
                                <div class="flex items-start justify-between gap-2">
                                    <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight break-words">${escapeHtml(item.name)}</h3>
                                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(item.storage || "Pantry")}</span>
                                </div>
                                <p class="text-[11px] muted-text mt-0.5">${escapeHtml(item.category || "Pantry & Dry Goods")} • Qty: <strong>${qty}${escapeHtml(unitStr)}</strong></p>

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
                                <button type="button" class="pantry-restock-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold" title="Restock in Groceries (unchecks if already listed)">
                                    ${escapeHtml(restockLabel)}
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
    `;
}

function renderPantryTab() {
    const expiredCount = state.pantry.filter((i) => {
        const d = diffDaysFromToday(i.expiryDate);
        return d !== null && d < 0;
    }).length;
    const soonCount = state.pantry.filter((i) => {
        const d = diffDaysFromToday(i.expiryDate);
        return d !== null && d >= 0 && d <= 5;
    }).length;
    const customStorages = getSavedCustomStorageLocations();

    if (
        pantryFilter !== "all"
        && pantryFilter !== "soon"
        && pantryFilter !== "expired"
        && !STORAGE_LOCATIONS.includes(pantryFilter)
        && !customStorages.includes(pantryFilter)
    ) {
        pantryFilter = "all";
    }

    return `
        <div class="space-y-4">
            <div class="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2">
                    <input type="search" id="pantry-search-input" value="${escapeHtml(pantrySearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-52" placeholder="Search food inventory...">
                    <select id="pantry-cat-filter" class="app-input px-3.5 py-2 rounded-full text-xs font-semibold">
                        ${renderCategorySelectOptions(pantryCategoryFilter, { includeAllOption: true, includeCustomOption: false })}
                    </select>
                    <select id="pantry-filter-select" class="app-input px-3.5 py-2 rounded-full text-xs font-semibold">
                        <option value="all" ${pantryFilter === "all" ? "selected" : ""}>All Storage (${state.pantry.length})</option>
                        <option value="soon" ${pantryFilter === "soon" ? "selected" : ""}>Expiring Soon (${soonCount})</option>
                        <option value="expired" ${pantryFilter === "expired" ? "selected" : ""}>Expired (${expiredCount})</option>
                        ${STORAGE_LOCATIONS.map((loc) => `<option value="${escapeHtml(loc)}" ${pantryFilter === loc ? "selected" : ""}>${escapeHtml(loc)}</option>`).join("")}
                        ${customStorages.length > 0 ? `
                            <optgroup label="Custom Storage">
                                ${customStorages.map((loc) => `<option value="${escapeHtml(loc)}" ${pantryFilter === loc ? "selected" : ""}>${escapeHtml(loc)}</option>`).join("")}
                            </optgroup>
                        ` : ""}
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

            <div id="pantry-list-mount">
                ${renderPantryListMarkup()}
            </div>
        </div>
    `;
}

function renderRecipesListMarkup() {
    const q = recipeSearch.trim().toLowerCase();
    const list = state.recipes.filter((r) => {
        if (!q) return true;
        return (r.title || "").toLowerCase().includes(q)
            || (r.ingredients || "").toLowerCase().includes(q)
            || (r.mealType || "").toLowerCase().includes(q);
    });

    if (list.length === 0) {
        return `
            <div class="surface-card p-10 text-center">
                <div class="mb-3 flex justify-center">${renderProductIcon("soup", { size: "lg" })}</div>
                <p class="font-display font-bold text-base">${q ? `No recipes match "${escapeHtml(recipeSearch)}"` : "No saved recipes yet"}</p>
                <p class="text-xs muted-text mt-1 mb-4">Save family favorites with auto-calculated nutrition, edit them anytime, or send their ingredients straight to Groceries.</p>
                <div class="flex flex-wrap justify-center gap-2">
                    ${state.recipes.length === 0 ? `<button type="button" id="recipe-empty-starters-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Load 3 Starter Recipes</button>` : ""}
                    <button type="button" id="recipe-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">+ Add Recipe</button>
                </div>
            </div>
        `;
    }

    return `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${list.map((r) => {
                const iconId = r.productIcon || guessProductIcon(r.title, r.mealType);
                const allergyHits = findAllergyMatches(`${r.title} ${r.ingredients}`);
                const nutrInfo = resolveMealNutrition(r.title, { recipes: [r], slot: r.mealType || "dinner" });
                const tags = getNutrientHighlightTags(nutrInfo.nutrients);
                const displayCal = Number(r.calories) || nutrInfo.calories;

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
                                        ${r.prepTime ? `⏱️ ${escapeHtml(r.prepTime)}` : ""}${r.prepTime && displayCal ? " • " : ""}${displayCal ? `🔥 ${escapeHtml(String(displayCal))} kcal` : ""}
                                    </p>
                                    ${tags.length > 0 ? `
                                        <div class="flex flex-wrap gap-1 mt-1.5">
                                            ${tags.map((t) => `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${t.cls}">${escapeHtml(t.label)}</span>`).join("")}
                                        </div>
                                    ` : ""}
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
    `;
}

function renderRecipesTab() {
    return `
        <div class="space-y-4">
            <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                <input type="search" id="recipe-search-input" value="${escapeHtml(recipeSearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-64" placeholder="Search recipes or ingredients...">
                <div class="flex flex-wrap gap-2">
                    ${state.recipes.length === 0 ? `
                        <button type="button" id="recipe-load-starters-btn" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                            ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                            <span>Load Starter Recipes</span>
                        </button>
                    ` : ""}
                    <button type="button" id="recipe-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                        ${renderProductIcon("soup", { size: "xs" })}
                        <span>+ New Recipe</span>
                    </button>
                </div>
            </div>

            <div id="recipes-list-mount">
                ${renderRecipesListMarkup()}
            </div>
        </div>
    `;
}

function openFinishedInventoryChoiceModal(item) {
    if (!item || !state.householdId) return;
    const iconId = item.productIcon || smartGuessFoodIcon(item.name, item.category);
    const lowerName = String(item.name || "").trim().toLowerCase();
    const linkedGrocery =
        (item.sourceGroceryId && state.groceries.find((g) => g.id === item.sourceGroceryId))
        || state.groceries.find((g) => String(g.name || "").trim().toLowerCase() === lowerName);

    const restockBtnText = linkedGrocery?.checked
        ? "Uncheck in Groceries & Remove"
        : linkedGrocery
            ? "Keep in Groceries (+1) & Remove"
            : "+ Add to Groceries & Remove";

    openModal("All Finished?", `
        <div class="text-center space-y-4">
            <div class="flex justify-center">
                ${renderProductIcon(iconId, { category: item.category, size: "lg" })}
            </div>
            <div class="space-y-1">
                <h3 class="font-display text-lg font-extrabold">${escapeHtml(item.name)} reached Qty 0</h3>
                <p class="text-xs muted-text">Would you like to add it back to your Grocery List or just remove it from Food Inventory?</p>
            </div>
            <div class="flex flex-col gap-2 pt-1">
                <button type="button" id="fin-add-grocery-btn" class="btn-primary w-full py-2.5 rounded-full text-sm font-bold">
                    ${escapeHtml(restockBtnText)}
                </button>
                <div class="flex gap-2">
                    <button type="button" id="fin-keep-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-xs font-bold">
                        Keep (Qty 1)
                    </button>
                    <button type="button" id="fin-delete-only-btn" class="btn-delete-cute flex-1 py-2.5 rounded-full text-xs">
                        Delete Only
                    </button>
                </div>
            </div>
        </div>
    `, {
        maxWidth: "max-w-sm",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#fin-keep-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#fin-delete-only-btn")?.addEventListener("click", async () => {
                await deleteDoc(householdDocRef(state.householdId, "pantry", item.id));
                closeModal();
                showToast(`Removed "${item.name}" from Food Inventory.`, "info");
            });

            bodyEl.querySelector("#fin-add-grocery-btn")?.addEventListener("click", async (e) => {
                const res = await smartRestockToGroceries({
                    name: item.name,
                    category: item.category,
                    unit: item.unit,
                    productIcon: item.productIcon,
                    sourceGroceryId: item.sourceGroceryId
                });
                await deleteDoc(householdDocRef(state.householdId, "pantry", item.id));
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                closeModal();
                if (res.action === "unchecked") {
                    showToast(`Removed from Inventory & unchecked "${res.name}" in Groceries!`, "success");
                } else if (res.action === "incremented") {
                    showToast(`Removed from Inventory & bumped "${res.name}" to Qty ${res.quantity} in Groceries!`, "success");
                } else {
                    showToast(`Removed from Inventory & added "${item.name}" to Groceries!`, "success");
                }
            });
        }
    });
}

function openMealSlotEditorModal(slotKey, dayKey) {
    const weekId = getWeekId(currentWeekDate);
    const currentPlan = state.mealPlans[weekId] || {};
    const customNutrients = currentPlan.customNutrients || {};
    const focusedProfile = getFocusedMealProfile();
    const focusedStage = focusedProfile ? resolveLifeStage(focusedProfile) : null;
    const resolved = resolveMealPlanSlot(currentPlan, slotKey, dayKey, focusedProfile);
    const currentVal = resolved.mealName;
    const slotMeta = MEAL_SLOTS.find((s) => s.key === slotKey) || MEAL_SLOTS[0];
    const dayMeta = WEEK_DAYS.find((d) => d.key === dayKey) || WEEK_DAYS[0];
    const isCurrentlyEaten = Boolean(
        focusedProfile && getProfileHealthCheckins(focusedProfile.id, weekId)[dayKey]?.[slotKey]
    );
    const familyBreakdown = !focusedProfile
        ? getSlotFamilyBreakdown(currentPlan, slotKey, dayKey, state.profiles || [])
        : null;

    const initialInfo = currentVal
        ? resolveMealNutrition(currentVal, {
            customNutrients,
            recipes: state.recipes,
            slot: slotMeta.catalogCat,
            extraCatalog: ALL_LITTLE_CATALOG
        })
        : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };

    const stageCatalog = focusedStage
        ? getMealCatalogForStage(focusedStage.tier, MEAL_CATALOG)
        : MEAL_CATALOG;

    let showAllCategories = false;
    let pickerQuery = "";
    let manualNutrientsTouched = Boolean(currentVal && customNutrients[currentVal]);

    const buildCandidateCards = () => {
        const q = pickerQuery.trim().toLowerCase();

        const recipeItems = state.recipes
            .filter((r) => {
                if (!r.title) return false;
                if (!showAllCategories && r.mealType && normalizeMealSlotKey(r.mealType) !== slotMeta.catalogCat) return false;
                if (q && !r.title.toLowerCase().includes(q) && !(r.ingredients || "").toLowerCase().includes(q)) return false;
                return true;
            })
            .map((r) => {
                const info = resolveMealNutrition(r.title, { recipes: [r], slot: slotMeta.catalogCat });
                const safetyWarn = focusedProfile
                    ? checkFoodSafetyForProfile(`${r.title} ${r.ingredients || ""}`, focusedProfile)
                    : findAllergyMatches(`${r.title} ${r.ingredients || ""}`).map((a) => ({ severity: "danger", icon: "⚠️", label: a.allergen }));
                return {
                    name: r.title,
                    calories: Number(r.calories) || info.calories,
                    nutrients: info.nutrients,
                    badge: "My Recipe",
                    warnings: safetyWarn
                };
            });

        const catalogItems = stageCatalog
            .filter((m) => {
                if (!showAllCategories && m.category !== slotMeta.catalogCat) return false;
                if (q && !m.name.toLowerCase().includes(q)) return false;
                return true;
            })
            .map((m) => {
                const safetyWarn = focusedProfile
                    ? checkFoodSafetyForProfile(m.name, focusedProfile)
                    : findAllergyMatches(m.name, m.allergens || []).map((a) => ({ severity: "danger", icon: "⚠️", label: a.allergen }));
                return {
                    name: m.name,
                    calories: m.calories,
                    nutrients: m.nutrients,
                    badge: ALL_LITTLE_CATALOG.includes(m) ? "Little Menu" : m.category,
                    warnings: safetyWarn
                };
            });

        const seen = new Set();
        const combined = [...(focusedStage?.isLittle ? catalogItems : recipeItems), ...(focusedStage?.isLittle ? recipeItems : catalogItems)].filter((item) => {
            const key = item.name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        if (combined.length === 0) {
            return `<p class="text-xs muted-text text-center py-4">No suggestions match "${escapeHtml(pickerQuery)}" — type any custom meal above and we'll auto-estimate its nutrition!</p>`;
        }

        return combined.map((item) => {
            const tags = getNutrientHighlightTags(item.nutrients);
            const hasDanger = item.warnings.some((w) => w.severity === "danger");
            return `
                <button
                    type="button"
                    data-pick-meal="${escapeHtml(item.name)}"
                    class="subtle-card w-full text-left px-3 py-2.5 flex items-center gap-2.5 hover:bg-white/25 transition-all ${hasDanger ? "border-rose-400/70" : ""}"
                >
                    ${renderProductIcon(item.name, { size: "sm" })}
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-bold truncate">${escapeHtml(item.name)}</span>
                            ${!focusedStage?.isUnder18 ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${item.calories} kcal</span>` : ""}
                        </div>
                        <div class="flex flex-wrap items-center gap-1 mt-1">
                            <span class="text-[9.5px] font-bold uppercase px-1.5 py-0.2 rounded-full subtle-card">${escapeHtml(item.badge)}</span>
                            ${tags.map((t) => `<span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full ${t.cls}">${escapeHtml(t.label)}</span>`).join("")}
                            ${item.warnings.length > 0 ? `<span class="text-[9.5px] font-extrabold ${hasDanger ? "text-rose-500" : "text-amber-600 dark:text-amber-300"}">${item.warnings[0].icon} ${escapeHtml(item.warnings[0].label)}</span>` : ""}
                        </div>
                    </div>
                </button>
            `;
        }).join("");
    };

    const modalTitle = focusedProfile
        ? `${focusedProfile.name}'s ${slotMeta.label} — ${dayMeta.full}`
        : `🏡 Family Table ${slotMeta.label} — ${dayMeta.full}`;

    openModal(modalTitle, `
        <form id="meal-slot-form" class="space-y-4">

            ${focusedProfile ? `
                <div class="subtle-card p-3 space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-[11px] font-extrabold flex items-center gap-1.5">
                            <span>${resolved.source === "personal" ? "✨ Personal Plate Swap" : resolved.source === "family" ? "🏡 From Family Table" : resolved.source === "skipped" ? "🍽️ Marked Eating Out / Skipped" : focusedStage?.isLittle ? "🧸 Little Menu Slot" : "✨ Personal Slot"}</span>
                        </span>
                        <div class="flex flex-wrap gap-1.5">
                            ${(resolved.isOverride && resolved.mode === "family" && resolved.sharedMeal) ? `
                                <button type="button" id="slot-rejoin-family-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">
                                    ↩ Rejoin Family ("${escapeHtml(resolved.sharedMeal.slice(0, 18))}${resolved.sharedMeal.length > 18 ? "…" : ""}")
                                </button>
                            ` : ""}
                            ${(resolved.mode === "independent" && resolved.sharedMeal) ? `
                                <button type="button" id="slot-copy-family-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">
                                    🏡 Copy Family Meal
                                </button>
                            ` : ""}
                            ${(resolved.mode === "family" && resolved.sharedMeal && !resolved.isSkipped) ? `
                                <button type="button" id="slot-skip-meal-btn" class="btn-secondary px-2.5 py-1 rounded-full text-[10.5px] font-bold">
                                    🍽️ Eating Out / Skip
                                </button>
                            ` : ""}
                        </div>
                    </div>
                    ${resolved.sharedMeal && resolved.mode === "family" && !resolved.isOverride ? `
                        <p class="text-[11px] muted-text">Editing the meal below saves a <strong>Personal Plate</strong> just for ${escapeHtml(focusedProfile.name)} — the Family Table stays unchanged for everyone else!</p>
                    ` : ""}
                </div>
            ` : familyBreakdown ? `
                <div class="subtle-card p-3 space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-[11px] font-extrabold">🏡 Shared Family Table (${familyBreakdown.joiningFamily.length} joining)</span>
                        ${familyBreakdown.sharedMeal && familyBreakdown.joiningFamily.length > 0 ? `
                            <button type="button" id="slot-family-ate-together-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">
                                🍽️ Mark Family Ate Together
                            </button>
                        ` : ""}
                    </div>
                    ${familyBreakdown.overrides.length > 0 ? `
                        <div class="flex flex-wrap gap-1.5 pt-1 border-t app-border">
                            ${familyBreakdown.overrides.map((ov) => `
                                <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full app-pill">
                                    ✨ ${escapeHtml(ov.profile.name)}: ${escapeHtml(ov.mealName)}
                                </span>
                            `).join("")}
                        </div>
                    ` : `<p class="text-[11px] muted-text">Everyone in Family Table mode shares this meal unless they swap to their own Personal Plate.</p>`}
                </div>
            ` : ""}

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">
                    ${focusedProfile ? `Meal for ${escapeHtml(focusedProfile.name)}` : `Family Table ${escapeHtml(slotMeta.label)}`} (Type Anything or Pick Below)
                </label>
                <input name="mealName" id="slot-meal-input" value="${escapeHtml(currentVal)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${focusedStage?.isLittle ? "e.g., Mini Banana Pancakes & Mashed Berries" : "e.g., Grilled Salmon, Rice & Spinach"}">
                <div id="slot-safety-live">${focusedProfile ? renderFoodSafetyBadgesHtml(currentVal, focusedProfile) : ""}</div>
            </div>

            ${focusedProfile ? `
                <label class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                    <span class="text-xs font-bold flex items-center gap-2">
                        <span>✓</span>
                        <span>Mark as Eaten for ${escapeHtml(focusedProfile.name)} (${escapeHtml(dayMeta.short)})</span>
                    </span>
                    <input type="checkbox" id="slot-mark-eaten-cb" class="app-checkbox" ${isCurrentlyEaten ? "checked" : ""}>
                </label>
            ` : ""}

            <div class="subtle-card p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text flex items-center gap-1.5">
                        ${renderKawaiiIcon("health", { size: "xs", animate: false })}
                        <span>Auto-Tracked Nutrition (Syncs to Health)</span>
                    </span>
                    <span id="slot-live-kcal-badge" class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill ${focusedStage?.isUnder18 ? "hidden" : ""}">
                        ${initialInfo.calories || 0} kcal
                    </span>
                </div>
                <div id="slot-live-nutrients-pills" class="flex flex-wrap gap-1.5 text-[11px]"></div>

                <details class="pt-1 border-t app-border">
                    <summary class="text-[11px] font-bold muted-text cursor-pointer select-none">Fine-Tune Calories &amp; 6 Nutrients (Optional) ▾</summary>
                    <div class="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-2.5 text-xs">
                        <div class="col-span-3 sm:col-span-4">
                            <label class="block text-[10px] font-bold uppercase muted-text mb-1">Calories (kcal)</label>
                            <input type="number" name="calories" id="slot-cal-input" min="0" max="2500" step="10" value="${Number(initialInfo.calories) || 0}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-bold">
                        </div>
                        ${NUTRIENT_KEYS.map((k) => `
                            <div>
                                <label class="block text-[10px] font-bold capitalize muted-text mb-1">${k} (0–5)</label>
                                <input type="number" name="nut_${k}" id="slot-nut-${k}" min="0" max="5" value="${Number(initialInfo.nutrients?.[k]) || 0}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs text-center font-bold">
                            </div>
                        `).join("")}
                    </div>
                </details>
            </div>

            <div class="space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-extrabold muted-text">${focusedStage?.isLittle ? `🧸 Little Menu ${escapeHtml(slotMeta.label)} Ideas` : `${escapeHtml(slotMeta.label)} Ideas &amp; Saved Recipes`}</span>
                    <button type="button" id="slot-toggle-all-cats" class="text-[11px] font-bold accent-gradient-text hover:underline">
                        Show All Meal Types
                    </button>
                </div>
                <input type="search" id="slot-picker-search" class="app-input w-full px-3.5 py-2 rounded-full text-xs" placeholder="Filter ideas (e.g., salmon, egg, yogurt, banana)...">
                <div id="slot-ideas-list" class="max-h-48 overflow-y-auto custom-scroll space-y-1.5 pr-1">
                    ${buildCandidateCards()}
                </div>
            </div>

            <div class="flex gap-2 pt-2">
                ${currentVal ? `<button type="button" id="slot-clear-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Clear</button>` : ""}
                <button type="button" id="slot-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${focusedProfile ? "Save Personal Plate" : "Save Family Meal"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const inp = bodyEl.querySelector("#slot-meal-input");
            const calInp = bodyEl.querySelector("#slot-cal-input");
            const kcalBadge = bodyEl.querySelector("#slot-live-kcal-badge");
            const pillsBox = bodyEl.querySelector("#slot-live-nutrients-pills");
            const safetyBox = bodyEl.querySelector("#slot-safety-live");
            const ideasList = bodyEl.querySelector("#slot-ideas-list");
            const eatenCb = bodyEl.querySelector("#slot-mark-eaten-cb");

            const renderPreviewPills = () => {
                const cVal = Number(calInp?.value) || 0;
                if (kcalBadge) kcalBadge.textContent = `${cVal} kcal`;
                if (!pillsBox) return;
                pillsBox.innerHTML = NUTRIENT_KEYS.map((k) => {
                    const v = Number(bodyEl.querySelector(`#slot-nut-${k}`)?.value) || 0;
                    const cls = v >= 3 ? "freshness-pill freshness-fresh" : v >= 1 ? "bought-pill" : "bought-pill opacity-55";
                    return `<span class="${cls} capitalize">${k}: ${v}</span>`;
                }).join("");
                if (safetyBox && focusedProfile) {
                    safetyBox.innerHTML = renderFoodSafetyBadgesHtml(inp?.value || "", focusedProfile);
                }
            };

            const applyNutritionToInputs = (info) => {
                if (calInp) calInp.value = String(Number(info.calories) || 0);
                NUTRIENT_KEYS.forEach((k) => {
                    const el = bodyEl.querySelector(`#slot-nut-${k}`);
                    if (el) el.value = String(Number(info.nutrients?.[k]) || 0);
                });
                renderPreviewPills();
            };

            const bindIdeaButtons = () => {
                ideasList?.querySelectorAll("[data-pick-meal]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        const chosen = btn.dataset.pickMeal || "";
                        if (inp) inp.value = chosen;
                        manualNutrientsTouched = false;
                        const info = resolveMealNutrition(chosen, {
                            customNutrients,
                            recipes: state.recipes,
                            slot: slotMeta.catalogCat,
                            extraCatalog: ALL_LITTLE_CATALOG
                        });
                        applyNutritionToInputs(info);
                    });
                });
            };

            renderPreviewPills();
            bindIdeaButtons();

            inp?.addEventListener("input", () => {
                if (manualNutrientsTouched) {
                    renderPreviewPills();
                    return;
                }
                const val = inp.value.trim();
                const info = val
                    ? resolveMealNutrition(val, {
                        customNutrients,
                        recipes: state.recipes,
                        slot: slotMeta.catalogCat,
                        extraCatalog: ALL_LITTLE_CATALOG
                    })
                    : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };
                applyNutritionToInputs(info);
            });

            calInp?.addEventListener("input", () => {
                manualNutrientsTouched = true;
                renderPreviewPills();
            });
            NUTRIENT_KEYS.forEach((k) => {
                bodyEl.querySelector(`#slot-nut-${k}`)?.addEventListener("input", () => {
                    manualNutrientsTouched = true;
                    renderPreviewPills();
                });
            });

            bodyEl.querySelector("#slot-picker-search")?.addEventListener("input", (e) => {
                pickerQuery = e.target.value;
                if (ideasList) {
                    ideasList.innerHTML = buildCandidateCards();
                    bindIdeaButtons();
                }
            });

            bodyEl.querySelector("#slot-toggle-all-cats")?.addEventListener("click", (e) => {
                showAllCategories = !showAllCategories;
                e.currentTarget.textContent = showAllCategories
                    ? `Show Only ${slotMeta.label} Ideas`
                    : "Show All Meal Types";
                if (ideasList) {
                    ideasList.innerHTML = buildCandidateCards();
                    bindIdeaButtons();
                }
            });

            bodyEl.querySelector("#slot-rejoin-family-btn")?.addEventListener("click", async () => {
                if (!state.householdId || !focusedProfile) return;
                const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, "");
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                    weekId,
                    ...patch,
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                closeModal();
                showToast(`${focusedProfile.name} rejoined the Family Table!`, "success");
            });

            bodyEl.querySelector("#slot-copy-family-btn")?.addEventListener("click", () => {
                if (!resolved.sharedMeal || !inp) return;
                inp.value = resolved.sharedMeal;
                manualNutrientsTouched = false;
                const info = resolveMealNutrition(resolved.sharedMeal, {
                    customNutrients,
                    recipes: state.recipes,
                    slot: slotMeta.catalogCat,
                    extraCatalog: ALL_LITTLE_CATALOG
                });
                applyNutritionToInputs(info);
                showToast("Copied from Family Table — click Save to confirm!", "info");
            });

            bodyEl.querySelector("#slot-skip-meal-btn")?.addEventListener("click", async () => {
                if (!state.householdId || !focusedProfile) return;
                const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, "__SKIP__");
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                    weekId,
                    ...patch,
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, false);
                closeModal();
                showToast(`Marked ${slotMeta.label} as Eating Out / Skipped for ${focusedProfile.name}.`, "info");
            });

            bodyEl.querySelector("#slot-family-ate-together-btn")?.addEventListener("click", async (e) => {
                const count = await markFamilyAteTogether(currentPlan, weekId, slotKey, dayKey);
                if (count > 0) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                    closeModal();
                }
            });

            bodyEl.querySelector("#slot-cancel-btn")?.addEventListener("click", closeModal);

            bodyEl.querySelector("#slot-clear-btn")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({
                    title: "Clear this meal?",
                    itemName: currentVal,
                    confirmLabel: "Yes, Clear"
                });
                if (!ok || !state.householdId) return;

                if (focusedProfile) {
                    const clearVal = resolved.mode === "family" && resolved.sharedMeal ? "__SKIP__" : "";
                    const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, clearVal);
                    await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                        weekId,
                        ...patch,
                        updatedBy: state.userId,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                    await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, false);
                } else {
                    const nextSlotMap = { ...(currentPlan[slotKey] || {}), [dayKey]: "" };
                    await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                        weekId,
                        [slotKey]: nextSlotMap,
                        updatedBy: state.userId,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                }
                closeModal();
                showToast("Meal slot cleared", "info");
            });

            bodyEl.querySelector("#meal-slot-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const val = String(inp?.value || "").trim();
                let payload = {
                    weekId,
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                };

                if (focusedProfile) {
                    const sameAsShared = resolved.mode === "family" && val && val === resolved.sharedMeal;
                    const storedVal = sameAsShared ? "" : val;
                    const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, storedVal);
                    payload = { ...payload, ...patch };
                } else {
                    const nextSlotMap = { ...(currentPlan[slotKey] || {}), [dayKey]: val };
                    payload[slotKey] = nextSlotMap;
                }

                if (val) {
                    const finalCal = Math.max(0, Number(calInp?.value) || 0);
                    const finalNuts = {};
                    NUTRIENT_KEYS.forEach((k) => {
                        finalNuts[k] = Math.max(0, Math.min(5, Number(bodyEl.querySelector(`#slot-nut-${k}`)?.value) || 0));
                    });
                    payload.customNutrients = {
                        ...customNutrients,
                        [val]: { calories: finalCal, ...finalNuts }
                    };
                }

                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), payload, { merge: true });

                if (focusedProfile && eatenCb) {
                    await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, Boolean(val && eatenCb.checked));
                }

                selectedNutritionDayKey = dayKey;
                closeModal();
                showToast(
                    val
                        ? (focusedProfile ? `Saved "${val}" for ${focusedProfile.name}!` : `Saved "${val}" to Family Table!`)
                        : "Meal slot cleared",
                    "success"
                );
            });
        }
    });
}

function openFoodInventoryModal(existingItem = null) {
    const isEdit = Boolean(existingItem);
    const today = getTodayISO();
    const initialCat = existingItem?.category || "Vegetables";
    const initialIcon = existingItem?.productIcon || smartGuessFoodIcon(existingItem?.name || "", initialCat);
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
                    <label class="block text-xs font-semibold mb-1 muted-text">Food Category</label>
                    <select name="category" id="pantry-modal-cat-sel" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${renderCategorySelectOptions(initialCat, { includeCustomOption: true })}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Storage Location</label>
                    <select name="storage" id="pantry-modal-storage-sel" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${renderStorageSelectOptions(initialStorage, { includeCustomOption: true })}
                    </select>
                </div>
            </div>

            <div id="pantry-custom-cat-wrap" class="hidden">
                <label class="block text-xs font-semibold mb-1 muted-text">Custom Category Name</label>
                <input name="customCategory" id="pantry-custom-cat-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., Asian Market, Organic, Costco Bulk, Meal Prep">
            </div>

            <div id="pantry-custom-storage-wrap" class="hidden">
                <label class="block text-xs font-semibold mb-1 muted-text">Custom Storage Location</label>
                <input name="customStorage" id="pantry-custom-storage-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., Garage Freezer, Spice Rack, Under Sink, Snack Bin">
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
            const catSel = bodyEl.querySelector("#pantry-modal-cat-sel");
            const storageSel = bodyEl.querySelector("#pantry-modal-storage-sel");
            let userTouchedStorage = isEdit;

            bindCustomSelectToggle(
                catSel,
                bodyEl.querySelector("#pantry-custom-cat-wrap"),
                bodyEl.querySelector("#pantry-custom-cat-input"),
                CUSTOM_CAT_VALUE
            );

            bindCustomSelectToggle(
                storageSel,
                bodyEl.querySelector("#pantry-custom-storage-wrap"),
                bodyEl.querySelector("#pantry-custom-storage-input"),
                CUSTOM_STORAGE_VALUE
            );

            storageSel?.addEventListener("change", () => { userTouchedStorage = true; });
            catSel?.addEventListener("change", () => {
                if (!userTouchedStorage && storageSel && storageSel.value !== CUSTOM_STORAGE_VALUE && DEFAULT_STORAGE_BY_CATEGORY[catSel.value]) {
                    storageSel.value = DEFAULT_STORAGE_BY_CATEGORY[catSel.value];
                }
            });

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
                const category = resolveCategoryFromForm(fd, "Pantry & Dry Goods");
                const storage = resolveStorageFromForm(fd, "Pantry");
                const payload = {
                    name,
                    category,
                    storage,
                    quantity: Math.max(1, Number(fd.get("quantity")) || 1),
                    unit: String(fd.get("unit") || "").trim(),
                    boughtDate: String(fd.get("boughtDate") || today),
                    expiryDate: String(fd.get("expiryDate") || ""),
                    productIcon: String(fd.get("productIcon") || smartGuessFoodIcon(name, category)),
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
                    showToast(`Added "${name}" to ${storage}!`, "success");
                }
                closeModal();
            });
        }
    });
}

function openGroceryModal(existingItem = null) {
    const isEdit = Boolean(existingItem);
    const initialCat = existingItem?.category || "Vegetables";
    const initialIcon = existingItem?.productIcon || smartGuessFoodIcon(existingItem?.name || "", initialCat);

    openModal(isEdit ? "Edit Grocery Item" : "Add Grocery Item", `
        <form id="grocery-item-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Item Name</label>
                <input name="name" required value="${escapeHtml(existingItem?.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Organic Strawberries">
            </div>
            <div class="grid grid-cols-3 gap-2.5">
                <div class="col-span-2">
                    <label class="block text-xs font-semibold mb-1 muted-text">Food Category</label>
                    <select name="category" id="grocery-modal-cat-sel" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                        ${renderCategorySelectOptions(initialCat, { includeCustomOption: true })}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Quantity</label>
                    <input type="number" name="quantity" min="1" value="${escapeHtml(String(existingItem?.quantity || 1))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
            </div>
            <div id="grocery-custom-cat-wrap" class="hidden">
                <label class="block text-xs font-semibold mb-1 muted-text">Custom Category Name</label>
                <input name="customCategory" id="grocery-custom-cat-input" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm" placeholder="e.g., Asian Market, Organic, Costco Bulk">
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
            bindCustomSelectToggle(
                bodyEl.querySelector("#grocery-modal-cat-sel"),
                bodyEl.querySelector("#grocery-custom-cat-wrap"),
                bodyEl.querySelector("#grocery-custom-cat-input"),
                CUSTOM_CAT_VALUE
            );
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
                const category = resolveCategoryFromForm(fd, "Pantry & Dry Goods");
                const payload = {
                    name,
                    category,
                    quantity: Math.max(1, Number(fd.get("quantity")) || 1),
                    unit: String(fd.get("unit") || "").trim(),
                    notes: String(fd.get("notes") || "").trim(),
                    productIcon: String(fd.get("productIcon") || smartGuessFoodIcon(name, category)),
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
                    <label class="block text-xs font-semibold mb-1 muted-text">Calories (Auto if blank)</label>
                    <input type="number" name="calories" value="${escapeHtml(String(existingRecipe?.calories || ""))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="Auto">
                </div>
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Ingredients (One per line — auto-calculates nutrients)</label>
                <textarea name="ingredients" rows="3" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="2 salmon fillets&#10;1 cup steamed rice&#10;1 cup broccoli">${escapeHtml(existingRecipe?.ingredients || "")}</textarea>
            </div>
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Cooking Steps</label>
                <textarea name="instructions" rows="4" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="1. Season salmon...&#10;2. Bake at 400°F for 15 min...">${escapeHtml(existingRecipe?.instructions || "")}</textarea>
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
                const mealType = String(fd.get("mealType") || "Dinner");
                const ingredients = String(fd.get("ingredients") || "").trim();
                const autoEst = estimateMealNutrition(`${title} ${ingredients}`, mealType);
                const typedCal = Number(fd.get("calories")) || 0;

                const payload = {
                    title,
                    mealType,
                    prepTime: String(fd.get("prepTime") || "").trim(),
                    calories: typedCal > 0 ? typedCal : autoEst.calories,
                    nutrients: autoEst.nutrients,
                    ingredients,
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
            const cat = groceryItem.category || "Pantry & Dry Goods";
            const shelfDays = DEFAULT_SHELF_LIFE_DAYS[cat] || 14;
            const iconId = groceryItem.productIcon || smartGuessFoodIcon(groceryItem.name, cat);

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

async function handleAutoFillBalancedWeek() {
    if (!state.householdId) return;
    const weekId = getWeekId(currentWeekDate);
    const currentPlan = state.mealPlans[weekId] || {};
    const focusedProfile = getFocusedMealProfile();
    const focusedStage = focusedProfile ? resolveLifeStage(focusedProfile) : null;
    const baseCatalog = focusedStage
        ? getMealCatalogForStage(focusedStage.tier, MEAL_CATALOG)
        : MEAL_CATALOG;

    const getSafePool = (catalogCat) => {
        const safeCatalog = baseCatalog
            .filter((m) => {
                if (m.category !== catalogCat) return false;
                if (focusedProfile) {
                    return !checkFoodSafetyForProfile(m.name, focusedProfile).some((w) => w.severity === "danger");
                }
                return findAllergyMatches(m.name, m.allergens || []).length === 0;
            })
            .map((m) => m.name);

        const safeRecipes = focusedStage?.isLittle
            ? []
            : state.recipes
                .filter((r) => {
                    if (!r.title || normalizeMealSlotKey(r.mealType) !== catalogCat) return false;
                    if (focusedProfile) {
                        return !checkFoodSafetyForProfile(`${r.title} ${r.ingredients || ""}`, focusedProfile).some((w) => w.severity === "danger");
                    }
                    return findAllergyMatches(`${r.title} ${r.ingredients || ""}`).length === 0;
                })
                .map((r) => r.title);

        const merged = Array.from(new Set([...safeRecipes, ...safeCatalog]));
        if (merged.length > 0) return merged;
        return baseCatalog.filter((m) => m.category === catalogCat).map((m) => m.name);
    };

    const pools = {
        breakfast: getSafePool("breakfast"),
        snack:     getSafePool("snack"),
        lunch:     getSafePool("lunch"),
        dinner:    getSafePool("dinner")
    };

    let filledCount = 0;

    if (focusedProfile) {
        const existingMemberPlans = currentPlan.memberPlans || {};
        const nextMemberPlan = { ...(existingMemberPlans[focusedProfile.id] || {}) };

        MEAL_SLOTS.forEach((slot, sIdx) => {
            const pool = pools[slot.catalogCat] || [];
            const nextSlot = { ...(nextMemberPlan[slot.key] || {}) };
            WEEK_DAYS.forEach((day, dIdx) => {
                const resolved = resolveMealPlanSlot(currentPlan, slot.key, day.key, focusedProfile);
                if (!resolved.mealName && !resolved.isSkipped && pool.length > 0) {
                    nextSlot[day.key] = pool[(dIdx + sIdx * 2) % pool.length];
                    filledCount += 1;
                }
            });
            nextMemberPlan[slot.key] = nextSlot;
        });

        if (filledCount === 0) {
            showToast(`${focusedProfile.name}'s meal slots are already filled this week!`, "info");
            return;
        }

        await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
            weekId,
            memberPlans: { ...existingMemberPlans, [focusedProfile.id]: nextMemberPlan },
            updatedBy: state.userId,
            updatedAt: serverTimestamp()
        }, { merge: true });
        showToast(`Filled ${filledCount} empty slots for ${focusedProfile.name} with age-safe meals!`, "success");
        return;
    }

    const nextPatch = { weekId, updatedBy: state.userId, updatedAt: serverTimestamp() };
    MEAL_SLOTS.forEach((slot, sIdx) => {
        const pool = pools[slot.catalogCat] || [];
        const existingSlot = { ...(currentPlan[slot.key] || {}) };
        WEEK_DAYS.forEach((day, dIdx) => {
            if (!existingSlot[day.key] && pool.length > 0) {
                existingSlot[day.key] = pool[(dIdx + sIdx * 2) % pool.length];
                filledCount += 1;
            }
        });
        nextPatch[slot.key] = existingSlot;
    });

    if (filledCount === 0) {
        showToast("Every Family Table slot this week is already planned!", "info");
        return;
    }

    await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), nextPatch, { merge: true });
    showToast(`Filled ${filledCount} Family Table slots with allergy-safe meals!`, "success");
}

async function handleLoadStarterRecipes() {
    if (!state.householdId) return;
    const starters = Array.isArray(STARTER_RECIPES) ? STARTER_RECIPES : [];
    await Promise.all(starters.map((r) => {
        const ingredientsText = Array.isArray(r.ingredients) ? r.ingredients.join("\n") : String(r.ingredients || "");
        const autoEst = estimateMealNutrition(`${r.title} ${ingredientsText}`, r.category || "dinner");
        const mealTypeLabel = (r.category || "dinner").replace(/^\w/, (c) => c.toUpperCase());
        return addDoc(householdCol(state.householdId, "recipes"), {
            title: r.title,
            mealType: mealTypeLabel,
            prepTime: r.prepTime || "",
            calories: Number(r.calories) || autoEst.calories,
            nutrients: autoEst.nutrients,
            ingredients: ingredientsText,
            instructions: r.instructions || "",
            productIcon: guessProductIcon(r.title, r.category),
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
    }));
    showToast("Added 3 family starter recipes!", "success");
}

function bindGroceryListEvents(listRoot) {
    if (!listRoot) return;
    listRoot.querySelectorAll("[data-grocery-id]").forEach((row) => {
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
}

function bindPantryListEvents(listRoot) {
    if (!listRoot) return;

    listRoot.querySelector("#pantry-empty-add-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    listRoot.querySelectorAll("[data-pantry-id]").forEach((card) => {
        const id = card.dataset.pantryId;
        const item = state.pantry.find((p) => p.id === id);
        if (!item) return;

        card.querySelector(".pantry-qty-minus")?.addEventListener("click", async () => {
            const nextQty = Math.max(0, (Number(item.quantity) || 1) - 1);
            if (nextQty === 0) {
                openFinishedInventoryChoiceModal(item);
                return;
            }
            await updateDoc(householdDocRef(state.householdId, "pantry", id), { quantity: nextQty });
        });

        card.querySelector(".pantry-qty-plus")?.addEventListener("click", async () => {
            const nextQty = (Number(item.quantity) || 1) + 1;
            await updateDoc(householdDocRef(state.householdId, "pantry", id), { quantity: nextQty });
        });

        card.querySelector(".pantry-restock-btn")?.addEventListener("click", async (e) => {
            const res = await smartRestockToGroceries({
                name: item.name,
                category: item.category,
                unit: item.unit,
                productIcon: item.productIcon,
                sourceGroceryId: item.sourceGroceryId
            });
            const rect = e.target.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showRestockToast(res);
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
}

function bindRecipesListEvents(listRoot) {
    if (!listRoot) return;

    listRoot.querySelector("#recipe-empty-add-btn")?.addEventListener("click", () => openRecipeModal(null));
    listRoot.querySelector("#recipe-empty-starters-btn")?.addEventListener("click", handleLoadStarterRecipes);

    listRoot.querySelectorAll("[data-recipe-id]").forEach((card) => {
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
            for (const line of lines) {
                await smartRestockToGroceries({
                    name: line,
                    category: "Vegetables",
                    productIcon: smartGuessFoodIcon(line, "Vegetables")
                });
            }
            showToast(`Synced ${lines.length} ingredients to Groceries!`, "success");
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

function bindMealsEvents(container, navigate) {
    container.querySelector("#meals-add-grocery-btn")?.addEventListener("click", () => openGroceryModal(null));
    container.querySelector("#meals-add-pantry-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    container.querySelectorAll("[data-meals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeSubtab = btn.dataset.mealsTab || "planner";
            renderMeals(container, navigate);
        });
    });

    container.querySelectorAll("[data-meal-scope-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const picked = btn.dataset.mealScopePick || "all";
            setActiveProfile(picked);
            const prof = picked === "all" ? null : getProfileById(picked);
            showToast(prof ? `Viewing ${prof.name}'s meal plan` : "Viewing Family Table (All Household)", "info");
        });
    });

    container.querySelectorAll("[data-member-meal-mode]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const focusedProfile = getFocusedMealProfile();
            if (!focusedProfile || !state.householdId) return;
            const nextMode = btn.dataset.memberMealMode === "independent" ? "independent" : "family";
            const weekId = getWeekId(currentWeekDate);
            const plan = state.mealPlans[weekId] || {};
            await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                weekId,
                memberModes: { ...(plan.memberModes || {}), [focusedProfile.id]: nextMode },
                updatedBy: state.userId,
                updatedAt: serverTimestamp()
            }, { merge: true });
            showToast(
                nextMode === "independent"
                    ? `${focusedProfile.name} switched to Separate Menu mode!`
                    : `${focusedProfile.name} joined the shared Family Table!`,
                "success"
            );
        });
    });

    container.querySelectorAll("[data-preview-count-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            previewCountMode = btn.dataset.previewCountMode === "eaten" ? "eaten" : "planned";
            renderMeals(container, navigate);
        });
    });

    container.querySelectorAll("[data-nutr-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedNutritionDayKey = btn.dataset.nutrDay || "monday";
            renderMeals(container, navigate);
        });
    });

    container.querySelector("#mp-open-health-btn")?.addEventListener("click", () => {
        if (typeof navigate === "function") navigate("health");
    });

    container.querySelector("#mp-prev-week")?.addEventListener("click", () => {
        currentWeekDate = new Date(currentWeekDate.getFullYear(), currentWeekDate.getMonth(), currentWeekDate.getDate() - 7);
        renderMeals(container, navigate);
    });
    container.querySelector("#mp-next-week")?.addEventListener("click", () => {
        currentWeekDate = new Date(currentWeekDate.getFullYear(), currentWeekDate.getMonth(), currentWeekDate.getDate() + 7);
        renderMeals(container, navigate);
    });
    container.querySelector("#mp-today-week")?.addEventListener("click", () => {
        currentWeekDate = new Date();
        selectedNutritionDayKey = getDayKey(new Date());
        renderMeals(container, navigate);
    });
    container.querySelector("#mp-autofill-week-btn")?.addEventListener("click", handleAutoFillBalancedWeek);

    container.querySelector("#mp-clear-week-btn")?.addEventListener("click", async () => {
        const weekId = getWeekId(currentWeekDate);
        const focusedProfile = getFocusedMealProfile();
        const plan = state.mealPlans[weekId] || {};

        const ok = await confirmDeleteModal({
            title: focusedProfile ? `Reset ${focusedProfile.name}'s swaps?` : "Clear Family Table meals?",
            itemName: formatWeekRangeLabel(currentWeekDate),
            message: focusedProfile
                ? `Clears ${focusedProfile.name}'s personal meals for this week (Family Table stays untouched).`
                : "Clears all shared Family Table meals for this week.",
            confirmLabel: focusedProfile ? "Yes, Reset" : "Yes, Clear Week"
        });
        if (!ok || !state.householdId) return;

        const emptyDays = { monday: "", tuesday: "", wednesday: "", thursday: "", friday: "", saturday: "", sunday: "" };
        if (focusedProfile) {
            const existingMemberPlans = { ...(plan.memberPlans || {}) };
            existingMemberPlans[focusedProfile.id] = {
                breakfast: { ...emptyDays },
                snackAM: { ...emptyDays },
                lunch: { ...emptyDays },
                snackPM: { ...emptyDays },
                dinner: { ...emptyDays }
            };
            await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                weekId,
                memberPlans: existingMemberPlans,
                updatedAt: serverTimestamp()
            }, { merge: true });
            showToast(`Reset ${focusedProfile.name}'s personal menu for this week.`, "info");
        } else {
            await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                weekId,
                breakfast: { ...emptyDays },
                snackAM: { ...emptyDays },
                lunch: { ...emptyDays },
                snackPM: { ...emptyDays },
                dinner: { ...emptyDays },
                updatedAt: serverTimestamp()
            }, { merge: true });
            showToast("Cleared Family Table meals for the week.", "info");
        }
    });

    container.querySelectorAll("[data-toggle-eaten-slot]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const focusedProfile = getFocusedMealProfile();
            if (!focusedProfile) return;
            const slotKey = btn.dataset.toggleEatenSlot;
            const dayKey = btn.dataset.toggleEatenDay;
            const weekId = getWeekId(currentWeekDate);
            const cur = Boolean(getProfileHealthCheckins(focusedProfile.id, weekId)[dayKey]?.[slotKey]);
            await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, !cur);
            if (!cur) {
                const rect = btn.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked eaten for ${focusedProfile.name}! Synced to Health.`, "success");
            }
        });
    });

    container.querySelectorAll("[data-family-ate-slot]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const weekId = getWeekId(currentWeekDate);
            const plan = state.mealPlans[weekId] || {};
            const count = await markFamilyAteTogether(plan, weekId, btn.dataset.familyAteSlot, btn.dataset.familyAteDay);
            if (count > 0) {
                const rect = btn.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    });

    container.querySelectorAll("[data-meal-slot]").forEach((card) => {
        const openEditor = () => openMealSlotEditorModal(card.dataset.mealSlot, card.dataset.mealDay);
        card.addEventListener("click", (e) => {
            if (e.target.closest("[data-toggle-eaten-slot], [data-family-ate-slot]")) return;
            openEditor();
        });
        card.addEventListener("keydown", (e) => {
            if (e.target !== card) return;
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openEditor();
            }
        });
    });

    const groceriesMount = container.querySelector("#groceries-list-mount");
    const refreshGroceriesList = () => {
        if (!groceriesMount) return;
        groceriesMount.innerHTML = renderGroceriesListMarkup();
        bindGroceryListEvents(groceriesMount);
    };
    bindGroceryListEvents(groceriesMount);

    bindCustomSelectToggle(
        container.querySelector("#inline-grocery-cat-select"),
        container.querySelector("#inline-custom-cat-wrap"),
        container.querySelector("#inline-custom-cat-input"),
        CUSTOM_CAT_VALUE
    );

    container.querySelector("#inline-add-grocery-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.householdId) return;
        const fd = new FormData(e.target);
        const name = String(fd.get("name") || "").trim();
        if (!name) return;
        const category = resolveCategoryFromForm(fd, "Pantry & Dry Goods");
        const qty = Math.max(1, Number(fd.get("quantity")) || 1);

        const lowerName = name.toLowerCase();
        const existing = state.groceries.find((g) => String(g.name || "").trim().toLowerCase() === lowerName);
        if (existing) {
            if (existing.checked) {
                await updateDoc(householdDocRef(state.householdId, "groceries", existing.id), {
                    checked: false,
                    pantryItemId: "",
                    category,
                    quantity: qty,
                    updatedAt: serverTimestamp()
                });
                showToast(`Moved "${existing.name}" back to To Buy!`, "success");
            } else {
                const nextQty = (Number(existing.quantity) || 1) + qty;
                await updateDoc(householdDocRef(state.householdId, "groceries", existing.id), {
                    quantity: nextQty,
                    updatedAt: serverTimestamp()
                });
                showToast(`Updated "${existing.name}" to Qty ${nextQty}!`, "info");
            }
        } else {
            await addDoc(householdCol(state.householdId, "groceries"), {
                name,
                category,
                quantity: qty,
                productIcon: smartGuessFoodIcon(name, category),
                checked: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            showToast(`Added "${name}" (${category}) to Groceries!`, "success");
        }
        e.target.reset();
        container.querySelector("#inline-custom-cat-wrap")?.classList.add("hidden");
    });

    container.querySelector("#grocery-search-input")?.addEventListener("input", (e) => {
        grocerySearch = e.target.value;
        refreshGroceriesList();
    });
    container.querySelector("#grocery-cat-filter")?.addEventListener("change", (e) => {
        groceryCategoryFilter = e.target.value;
        refreshGroceriesList();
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

    const pantryMount = container.querySelector("#pantry-list-mount");
    const refreshPantryList = () => {
        if (!pantryMount) return;
        pantryMount.innerHTML = renderPantryListMarkup();
        bindPantryListEvents(pantryMount);
    };
    bindPantryListEvents(pantryMount);

    container.querySelector("#pantry-search-input")?.addEventListener("input", (e) => {
        pantrySearch = e.target.value;
        refreshPantryList();
    });
    container.querySelector("#pantry-cat-filter")?.addEventListener("change", (e) => {
        pantryCategoryFilter = e.target.value;
        refreshPantryList();
    });
    container.querySelector("#pantry-filter-select")?.addEventListener("change", (e) => {
        pantryFilter = e.target.value;
        refreshPantryList();
    });
    container.querySelector("#pantry-sort-select")?.addEventListener("change", (e) => {
        pantrySort = e.target.value;
        refreshPantryList();
    });
    container.querySelector("#pantry-open-add-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    const recipesMount = container.querySelector("#recipes-list-mount");
    const refreshRecipesList = () => {
        if (!recipesMount) return;
        recipesMount.innerHTML = renderRecipesListMarkup();
        bindRecipesListEvents(recipesMount);
    };
    bindRecipesListEvents(recipesMount);

    container.querySelector("#recipe-search-input")?.addEventListener("input", (e) => {
        recipeSearch = e.target.value;
        refreshRecipesList();
    });
    container.querySelector("#recipe-add-btn")?.addEventListener("click", () => openRecipeModal(null));
    container.querySelector("#recipe-load-starters-btn")?.addEventListener("click", handleLoadStarterRecipes);
}