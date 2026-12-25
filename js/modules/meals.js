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
    consumePendingDeepLink,
    highlightTargetElement,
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
    BREAST_MILK_CATEGORY,
    EXTRA_FOOD_DIARY_TYPES,
    resolveLifeStage,
    resolveMealPlanSlot,
    getSlotFamilyBreakdown,
    buildMemberMealPatch,
    checkFoodSafetyForProfile,
    renderFoodSafetyBadgesHtml,
    getMealCatalogForStage,
    computeBabyFeedsNutrition,
    computeBreastMilkExpiry,
    formatBreastMilkTitle,
    ozToMl,
    hasBabyCareEnabled
} from "../life-stage.js";

import {
    openCombineBreastMilkModal,
    getBreastMilkStashItems
} from "./baby-care/baby-care.js";

import { render3DNutritionPreviewBanner } from "../visual-charts.js";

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
    BREAST_MILK_CATEGORY,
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
    [BREAST_MILK_CATEGORY]: 4,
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
    [BREAST_MILK_CATEGORY]: "Fridge",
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
    [BREAST_MILK_CATEGORY]: "baby",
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
    "Breakfast & Cereal": "cereal",
    "Plant-Based & Tofu": "tofu",
    "Baking Supplies": "flour",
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
let pendingMobileSnapToSlots = false;

// Returns only recipes explicitly added in the Recipes tab (excludes Meal Planner auto-saved ideas)
function getManualRecipes() {
    return (state.recipes || []).filter((r) => !r.autoSavedFromPlanner);
}

function snapMealPlannerToLeftOnMobile(root = document) {
    if (typeof window === "undefined" || window.innerWidth >= 1024) return;
    const scroller = root?.querySelector?.("#meal-planner-grid-scroll")
        || document.getElementById("meal-planner-grid-scroll");
    if (!scroller) return;
    try {
        scroller.scrollTo({ left: 0, behavior: "smooth" });
    } catch (_) {
        scroller.scrollLeft = 0;
    }
}

function requestMobileReturnToSlots(root = document) {
    if (typeof window === "undefined" || window.innerWidth >= 1024) return;
    pendingMobileSnapToSlots = true;
    requestAnimationFrame(() => snapMealPlannerToLeftOnMobile(root));
}

async function autoSaveNewMealToRecipes(mealName, slotMeta, { calories = 0, nutrients = null } = {}) {
    const cleanName = String(mealName || "").trim();
    if (!cleanName || !state.householdId) return false;
    const lower = cleanName.toLowerCase();

    const existsInRecipes = (state.recipes || []).some(
        (r) => String(r.title || "").trim().toLowerCase() === lower
    );
    if (existsInRecipes) return false;

    const existsInBuiltIn = MEAL_CATALOG.some(
        (m) => String(m.name || "").trim().toLowerCase() === lower
    ) || ALL_LITTLE_CATALOG.some(
        (m) => String(m.name || "").trim().toLowerCase() === lower
    );
    if (existsInBuiltIn) return false;

    const catKey = slotMeta?.catalogCat || "dinner";
    const mealTypeLabel = catKey.charAt(0).toUpperCase() + catKey.slice(1);
    const fallbackEst = estimateMealNutrition(cleanName, catKey);
    const finalCal = Number(calories) > 0 ? Number(calories) : fallbackEst.calories;
    const finalNutrients = nutrients && typeof nutrients === "object" ? nutrients : fallbackEst.nutrients;

    await addDoc(householdCol(state.householdId, "recipes"), {
        title: cleanName,
        mealType: mealTypeLabel,
        prepTime: "",
        calories: finalCal,
        nutrients: finalNutrients,
        ingredients: "",
        instructions: "",
        productIcon: smartGuessFoodIcon(cleanName, catKey),
        autoSavedFromPlanner: true,
        createdBy: state.userId,
        createdAt: serverTimestamp()
    });
    return true;
}

function getFocusedMealProfile() {
    if (!state.activeProfileId || state.activeProfileId === "all") return null;
    return getProfileById(state.activeProfileId) || null;
}

function getProfileHealthDoc(profileId, weekId) {
    if (!profileId) return {};
    return state.healthLogs[`${profileId}_${weekId}`] || {};
}

function getProfileHealthCheckins(profileId, weekId) {
    return getProfileHealthDoc(profileId, weekId).mealCheckins || {};
}

function getExtraDiaryMeta(mealType = "") {
    const clean = String(mealType || "").trim();
    return EXTRA_FOOD_DIARY_TYPES.find((t) => t.id.toLowerCase() === clean.toLowerCase())
        || { id: clean || "Custom", label: clean || "Custom", icon: "✨", slotHint: "snack" };
}

async function saveHealthLogForProfile(profileId, weekId, patch) {
    if (!profileId || !state.householdId || !state.userId) return;
    const docId = `${profileId}_${weekId}`;
    const existing = state.healthLogs[docId] || {};
    const isPrivate = existing._storage === "private";
    const targetRef = isPrivate
        ? privateDocRef(state.userId, "healthLogs", docId)
        : householdDocRef(state.householdId, "healthLogs", docId);

    state.healthLogs[docId] = {
        ...existing,
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        ...patch
    };

    await setDoc(targetRef, {
        profileId,
        weekId,
        ownerUid: existing.ownerUid || state.userId,
        sharedWithHousehold: !isPrivate,
        isPrivate,
        ...patch,
        updatedAt: serverTimestamp()
    }, { merge: true });
}

async function toggleMealEatenForProfile(profileId, weekId, dayKey, slotKey, nextVal) {
    if (!profileId || !state.householdId || !state.userId) return;
    const existing = getProfileHealthDoc(profileId, weekId);
    const prevCheckins = existing.mealCheckins || {};
    const dayMap = { ...(prevCheckins[dayKey] || {}), [slotKey]: Boolean(nextVal) };
    await saveHealthLogForProfile(profileId, weekId, {
        mealCheckins: { ...prevCheckins, [dayKey]: dayMap }
    });
}

async function markFamilyAteTogether(plan, weekId, slotKey, dayKey) {
    const sharedMeal = String(plan?.[slotKey]?.[dayKey] || "").trim();
    if (!sharedMeal) return 0;

    const breakdown = getSlotFamilyBreakdown(plan, slotKey, dayKey, state.profiles || []);
    const targets = breakdown.joiningFamily.length > 0
        ? breakdown.joiningFamily
        : (state.profiles || []).filter((p) => {
            const res = resolveMealPlanSlot(plan, slotKey, dayKey, p);
            return !res.mealName;
        });

    if (targets.length === 0) {
        showToast("Everyone has their own personal plate for this slot.", "info");
        return 0;
    }

    let nextPlan = { ...plan };
    for (const p of targets) {
        const res = resolveMealPlanSlot(nextPlan, slotKey, dayKey, p);
        if (!res.mealName) {
            const patch = buildMemberMealPatch(nextPlan, p.id, slotKey, dayKey, sharedMeal, "family");
            nextPlan = { ...nextPlan, ...patch };
        }
    }

    await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
        weekId,
        memberPlans: nextPlan.memberPlans || {},
        memberPlanSources: nextPlan.memberPlanSources || {},
        updatedBy: state.userId,
        updatedAt: serverTimestamp()
    }, { merge: true });

    await Promise.all(
        targets.map((p) => toggleMealEatenForProfile(p.id, weekId, dayKey, slotKey, true))
    );
    showToast(`Marked "${sharedMeal}" eaten for ${targets.map((p) => p.name).join(", ")}!`, "success");
    return targets.length;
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
    if (category === BREAST_MILK_CATEGORY) return "baby";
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

function getFreshnessInfo(expiryIso, noExpiry = false) {
    if (noExpiry) {
        return { status: "none", label: "No expiry needed", cls: "bought-pill" };
    }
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

function computePlannedDayNutrition(plan, weekId, dayKey, profile, { isAllHousehold = false, countMode = "planned" } = {}) {
    const targets = getNutritionTargetsForProfile(profile);
    const customNutrients = plan?.customNutrients || {};
    const healthDoc = profile ? getProfileHealthDoc(profile.id, weekId) : {};
    const dayCheckins = (healthDoc.mealCheckins || {})[dayKey] || {};
    const totals = { calories: 0, iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 };
    let plannedCount = 0;
    let eatenCount = 0;

    MEAL_SLOTS.forEach((slot) => {
        const resolved = resolveMealPlanSlot(plan, slot.key, dayKey, isAllHousehold ? null : profile);
        const mealName = resolved.mealName;
        if (!mealName) return;
        plannedCount += 1;
        const isEaten = Boolean(!isAllHousehold && dayCheckins[slot.key]);
        if (isEaten) eatenCount += 1;

        if (!isAllHousehold && countMode === "eaten" && !isEaten) return;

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

    const diaryEntries = (healthDoc.foodDiary || [])
        .map((entry, origIdx) => ({ ...entry, _origIdx: origIdx }))
        .filter((f) => f.dayKey === dayKey);

    let milkFeedCount = 0;
    if (!isAllHousehold) {
        diaryEntries.forEach((entry) => {
            const meta = getExtraDiaryMeta(entry.mealType);
            const fallbackEst = estimateMealNutrition(entry.food || "", meta.slotHint);
            const cals = Number(entry.calories) > 0 ? Number(entry.calories) : fallbackEst.calories;
            const nuts = entry.nutrients && typeof entry.nutrients === "object" ? entry.nutrients : fallbackEst.nutrients;
            totals.calories += cals;
            NUTRIENT_KEYS.forEach((k) => {
                totals[k] += Number(nuts[k]) || 0;
            });
        });

        const supps = (healthDoc.dailySupplements || {})[dayKey] || [];
        supps.forEach((s) => {
            NUTRIENT_KEYS.forEach((k) => {
                totals[k] += Number(s[k]) || 0;
            });
        });

        const dayBabyFeeds = (healthDoc.babyFeeds || {})[dayKey] || [];
        if (dayBabyFeeds.length > 0) {
            const milkStats = computeBabyFeedsNutrition(dayBabyFeeds);
            milkFeedCount = milkStats.feedCount;
            totals.calories += milkStats.calories;
            NUTRIENT_KEYS.forEach((k) => {
                totals[k] += Number(milkStats.nutrients?.[k]) || 0;
            });
        }
    }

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

    return { targets, totals, statusMap, plannedCount, eatenCount, diaryEntries, milkFeedCount };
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

    // Handle exact deep-link jumps (e.g., clicking a Food Expiry alert or Search result)
    const deepLink = consumePendingDeepLink("meals");
    if (deepLink) {
        if (["planner", "groceries", "pantry", "recipes"].includes(deepLink.subtab)) {
            activeSubtab = deepLink.subtab;
        }
        if (activeSubtab === "pantry") {
            pantrySearch = "";
            pantryCategoryFilter = "all";
            pantryFilter = "all";
        } else if (activeSubtab === "recipes") {
            recipeSearch = "";
        } else if (activeSubtab === "groceries") {
            grocerySearch = "";
            groceryCategoryFilter = "all";
        }
    }

    const allergies = getHouseholdAllergies();
    const groceryCount = state.groceries.filter((g) => !g.checked).length;
    const pantryCount = state.pantry.length;
    const expiringCount = state.pantry.filter((item) => {
        if (item.category === BREAST_MILK_CATEGORY || item.isBreastMilk) {
            const exp = computeBreastMilkExpiry(item.pumpedAt || item.boughtDate, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
            return exp.isExpired || exp.isUrgent;
        }
        if (item.noExpiry) return false;
        const d = diffDaysFromToday(item.expiryDate);
        return d !== null && d <= 5;
    }).length;
    const recipeCount = getManualRecipes().length;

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
                            Family Table &amp; Personal Plates, Extra Food Diary, instant Mark as Eaten synced to Health Hub, and smart Food Inventory + Liquid Gold Stash.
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

    if (deepLink?.itemId) {
        requestAnimationFrame(() => {
            const safeId = typeof CSS !== "undefined" && typeof CSS.escape === "function"
                ? CSS.escape(deepLink.itemId)
                : deepLink.itemId.replace(/"/g, '\\"');
            const selector = activeSubtab === "pantry"
                ? `[data-pantry-id="${safeId}"]`
                : activeSubtab === "recipes"
                    ? `[data-recipe-id="${safeId}"]`
                    : activeSubtab === "groceries"
                        ? `[data-grocery-id="${safeId}"]`
                        : "";
            const targetEl = selector ? container.querySelector(selector) : null;
            if (targetEl) {
                highlightTargetElement(targetEl);
            }
        });
    }

    if (pendingMobileSnapToSlots && activeSubtab === "planner") {
        pendingMobileSnapToSlots = false;
        requestAnimationFrame(() => snapMealPlannerToLeftOnMobile(container));
    }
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

    const activeCountMode = focusedProfile ? previewCountMode : "planned";
    const dayStats = computePlannedDayNutrition(plan, weekId, selectedNutritionDayKey, nutritionProfile, {
        isAllHousehold,
        countMode: activeCountMode
    });
    const calPct = dayStats.targets.calories > 0
        ? Math.min(100, Math.round((dayStats.totals.calories / dayStats.targets.calories) * 100))
        : 0;
    const mealFillPct = Math.round((dayStats.plannedCount / 5) * 100);
    const activeDayMeta = WEEK_DAYS.find((d) => d.key === selectedNutritionDayKey) || WEEK_DAYS[0];
    const memberCheckins = focusedProfile ? getProfileHealthCheckins(focusedProfile.id, weekId) : {};

    const diaryTargetProfile = focusedProfile || getPrimaryProfile();
    const diaryEntries = diaryTargetProfile
        ? (getProfileHealthDoc(diaryTargetProfile.id, weekId).foodDiary || [])
            .map((entry, origIdx) => ({ ...entry, _origIdx: origIdx }))
            .filter((f) => f.dayKey === selectedNutritionDayKey)
        : [];

    const hasFamilyMealsOnFocusDay = MEAL_SLOTS.some((s) => Boolean(String(plan[s.key]?.[selectedNutritionDayKey] || "").trim()));

    const previewSubtitle = isAllHousehold
        ? `Previewing Family Table nutrition against ${escapeHtml(nutritionProfile?.name || "primary")}'s targets. Select a person above to build their plate &amp; mark Eaten.`
        : stage.isUnder18
            ? `Positive growth &amp; nutrient balance for ${escapeHtml(focusedProfile.name)} (${dayStats.eatenCount}/${dayStats.plannedCount} eaten + ${diaryEntries.length} extra bites).`
            : `Tracking ${escapeHtml(focusedProfile.name)}'s plate (${dayStats.eatenCount}/${dayStats.plannedCount} eaten + ${diaryEntries.length} extra bites) synced 1:1 with Health Hub.`;

    const extraNutrChips = !isAllHousehold && (diaryEntries.length > 0 || dayStats.milkFeedCount > 0)
        ? `
            ${diaryEntries.length > 0 ? `<span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card">✨ ${diaryEntries.length} extra</span>` : ""}
            ${dayStats.milkFeedCount > 0 ? `<span class="text-[9.5px] font-bold px-2 py-0.2 rounded-full subtle-card text-pink-600 dark:text-pink-300">🍼 ${dayStats.milkFeedCount} milk</span>` : ""}
        `
        : "";

    return `
        <div class="space-y-4">

            <section class="surface-card p-4 space-y-2.5">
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
                            const isSelected = focusedProfile?.id === p.id;
                            return `
                                <button
                                    type="button"
                                    data-meal-scope-pick="${escapeHtml(p.id)}"
                                    class="plate-scope-pill inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-xs font-bold transition-all ${isSelected ? "btn-primary" : "btn-secondary"}"
                                    title="Open ${escapeHtml(p.name)}'s personal meal grid"
                                >
                                    ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                    <span>${escapeHtml(p.name)}</span>
                                    <span class="text-[9.5px] opacity-85">${pStage.isLittle ? (pStage.tier === "baby" ? "🍼" : "🧸") : pStage.tier === "senior" ? "🌿" : pStage.tier === "pet" ? "🐾" : ""}</span>
                                </button>
                            `;
                        }).join("")}
                    </div>

                    <span class="text-[11px] font-semibold muted-text">
                        ${isAllHousehold
                            ? "Shared Family Table menu — individuals stay clean until they pick from Family Table or add their own meal!"
                            : `Tap any slot to pick from 🏡 Family Table or add ✨ ${escapeHtml(focusedProfile.name)}'s own meal.`
                        }
                    </span>
                </div>
            </section>

            ${render3DNutritionPreviewBanner({
                profile: nutritionProfile,
                title: stage.isUnder18 ? stage.mealSectionTitle : "Live Nutrition Preview",
                dayFull: activeDayMeta.full,
                stageBadge: stage.badge,
                stagePillClass: stage.pillClass,
                subtitle: previewSubtitle,
                weekDays: WEEK_DAYS,
                selectedDayKey: selectedNutritionDayKey,
                dayBtnAttr: "data-nutr-day",
                healthBtnId: "mp-open-health-btn",
                healthBtnLabel: "Health →",
                showCountToggle: Boolean(focusedProfile),
                countMode: previewCountMode,
                eatenCount: dayStats.eatenCount,
                plannedCount: dayStats.plannedCount,
                isUnder18: stage.isUnder18,
                primaryLabel: stage.isUnder18
                    ? (stage.tier === "toddler" ? "🌈 Rainbow Mini-Meals" : "🌱 Growth Fuel Meals")
                    : `${activeCountMode === "eaten" ? "Eaten Energy" : "Planned Energy"} (${dayStats.plannedCount}/5)`,
                primaryValueHtml: stage.isUnder18
                    ? `${dayStats.plannedCount}/5 <span class="text-[11px] font-semibold muted-text">(${dayStats.eatenCount} eaten)</span>`
                    : `${dayStats.totals.calories} <span class="text-[11px] font-semibold muted-text">/ ${dayStats.targets.calories} kcal</span>`,
                primaryPct: stage.isUnder18 ? mealFillPct : calPct,
                statusMap: dayStats.statusMap,
                extraChipsHtml: extraNutrChips
            })}

            <div class="surface-card p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-2">
                        <button type="button" id="mp-prev-week" class="icon-btn w-9 h-9 rounded-full flex items-center justify-center font-bold" title="Previous Week">‹</button>
                        <span class="font-display font-extrabold text-sm sm:text-base px-2">${escapeHtml(formatWeekRangeLabel(currentWeekDate))}</span>
                        <button type="button" id="mp-next-week" class="icon-btn w-9 h-9 rounded-full flex items-center justify-center font-bold" title="Next Week">›</button>
                        <button type="button" id="mp-today-week" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-semibold">This Week</button>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        ${focusedProfile && hasFamilyMealsOnFocusDay ? `
                            <button type="button" id="mp-copy-family-day-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1" title="Copy Family Table meals for ${activeDayMeta.full} into ${escapeHtml(focusedProfile.name)}'s blank slots">
                                <span>🏡 Copy Family ${activeDayMeta.short}</span>
                            </button>
                        ` : ""}
                        <button type="button" id="mp-autofill-week-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5" title="Fill empty slots with age- &amp; allergy-safe meals">
                            ${renderKawaiiIcon("sparkles", { size: "xs", animate: false })}
                            <span>${focusedProfile ? `Auto-Fill ${escapeHtml(focusedProfile.name)}` : "Auto-Fill Family Table"}</span>
                        </button>
                        <button type="button" id="mp-clear-week-btn" class="btn-danger px-3 py-1.5 rounded-full text-xs font-bold">
                            ${focusedProfile ? "Clear My Week" : "Clear Family Table"}
                        </button>
                    </div>
                </div>

                <div id="meal-planner-grid-scroll" class="overflow-x-auto custom-scroll pb-1">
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
                                    title="Click to inspect ${d.full}'s nutrition &amp; Extra Food Diary"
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
                                if (isAllHousehold && mealVal) {
                                    const bd = getSlotFamilyBreakdown(plan, slot.key, day.key, state.profiles || []);
                                    if (bd.joiningFamily.length > 0) {
                                        breakdownHtml = `<span class="meal-source-badge meal-source-family">🏡 ${bd.joiningFamily.length} joined</span>`;
                                    } else if (bd.overrides.length > 0) {
                                        breakdownHtml = `<span class="meal-source-badge meal-source-personal">✨ ${bd.overrides.length} own</span>`;
                                    }
                                }

                                const sourceChip = focusedProfile
                                    ? (resolved.source === "family"
                                        ? `<span class="meal-source-badge meal-source-family">🏡 Family</span>`
                                        : resolved.source === "personal"
                                            ? `<span class="meal-source-badge meal-source-personal">✨ Own</span>`
                                            : "")
                                    : breakdownHtml;

                                return `
                                    <div
                                        role="button"
                                        tabindex="0"
                                        data-meal-slot="${slot.key}"
                                        data-meal-day="${day.key}"
                                        class="meal-slot-card ${mealVal ? "filled" : ""} ${isEaten ? "is-eaten" : ""} ${resolved.source === "personal" ? "is-personal-plate" : ""} ${isFocusDay ? "ring-1 ring-violet-400/55" : ""} ${hasDanger ? "!border-rose-500" : ""}"
                                        title="${mealVal ? "Tap to edit or tap ✓ to Mark as Eaten" : (focusedProfile && resolved.sharedMeal ? `Tap to pick Family meal (${resolved.sharedMeal}) or add own` : `Tap to plan ${slot.label} for ${day.full}`)}"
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
                                                            title="${isEaten ? "Marked Eaten ✓ (tap to undo)" : "Tap to Mark as Eaten"}"
                                                        >
                                                            ${isEaten ? "✓" : "○"}
                                                        </button>
                                                    ` : `
                                                        <button
                                                            type="button"
                                                            data-family-ate-slot="${slot.key}"
                                                            data-family-ate-day="${day.key}"
                                                            class="meal-eaten-chip"
                                                            title="Mark eaten for everyone eating this Family Table meal"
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
                                        ` : `
                                            <div class="flex flex-col items-center gap-1">
                                                <span class="text-[11px] font-semibold muted-text">+ Plan</span>
                                                ${focusedProfile && resolved.sharedMeal ? `<span class="text-[9px] font-bold px-1.5 py-0.2 rounded-full meal-source-family max-w-[96px] truncate" title="Family Table has: ${escapeHtml(resolved.sharedMeal)}">🏡 Available</span>` : ""}
                                            </div>
                                        `}
                                    </div>
                                `;
                            }).join("")}
                        `).join("")}
                    </div>
                </div>
            </div>

            ${renderConnectedExtraFoodDiarySection(diaryTargetProfile, activeDayMeta, diaryEntries, isAllHousehold)}
        </div>
    `;
}

function renderConnectedExtraFoodDiarySection(diaryProfile, activeDayMeta, diaryEntries, isAllHousehold) {
    if (!diaryProfile) return "";
    const stage = resolveLifeStage(diaryProfile);

    return `
        <section class="surface-card rounded-3xl p-5 space-y-4" style="background: linear-gradient(145deg, rgba(244,114,182,0.08), rgba(251,191,36,0.08), rgba(56,189,248,0.06));">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-11 h-11 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderProductIcon("icecream", { size: "md" })}
                    </div>
                    <div class="min-w-0">
                        <h2 class="font-display font-extrabold text-base sm:text-lg flex flex-wrap items-center gap-2">
                            <span>Extra Food Diary • ${escapeHtml(activeDayMeta.full)}</span>
                            <span class="text-[10.5px] font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1">
                                ${renderAnimatedAvatar(diaryProfile.avatar, { size: "xs", photoUrl: diaryProfile.photoUrl || "", name: diaryProfile.name, interactive: false })}
                                <span>${escapeHtml(diaryProfile.name)}${isAllHousehold ? " (Primary)" : ""}</span>
                            </span>
                        </h2>
                        <p class="text-[11px] muted-text">
                            Log coffee, boba, fruit, treats, workouts, takeout, or extra bites — connects directly with Live Nutrition Preview &amp; Health Hub!
                        </p>
                    </div>
                </div>

                <button type="button" id="mp-add-extra-diary-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 flex-shrink-0">
                    <span>✨ + Log Extra Food / Drink</span>
                </button>
            </div>

            <div class="flex flex-wrap gap-1.5">
                ${EXTRA_FOOD_DIARY_TYPES.slice(0, 10).map((t) => `
                    <button type="button" data-quick-diary-type="${escapeHtml(t.id)}" class="diary-choice-pill" title="Quick log ${escapeHtml(t.label)}">
                        <span>${t.icon}</span>
                        <span>${escapeHtml(t.label)}</span>
                    </button>
                `).join("")}
            </div>

            ${diaryEntries.length === 0 ? `
                <div class="subtle-card p-6 text-center space-y-1.5">
                    <div class="flex justify-center">${renderProductIcon("coffee", { size: "md" })}</div>
                    <p class="text-xs font-bold">No extra bites or drinks logged for ${escapeHtml(diaryProfile.name)} on ${escapeHtml(activeDayMeta.full)} yet</p>
                    <p class="text-[11px] muted-text">Tap any choice pill above (Coffee, Fruit, Dessert, Dining Out, Workout Fuel &amp; more) to log in 2 seconds!</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    ${diaryEntries.map((entry) => {
                        const typeMeta = getExtraDiaryMeta(entry.mealType);
                        const est = estimateMealNutrition(entry.food || "", typeMeta.slotHint);
                        const cals = Number(entry.calories) > 0 ? Number(entry.calories) : est.calories;
                        const nuts = entry.nutrients || est.nutrients;
                        const tags = getNutrientHighlightTags(nuts);
                        return `
                            <article class="subtle-card p-3.5 flex flex-col justify-between gap-2.5">
                                <div class="flex items-start gap-2.5">
                                    ${renderProductIcon(entry.food, { size: "md" })}
                                    <div class="flex-1 min-w-0">
                                        <div class="flex items-center justify-between gap-1.5">
                                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill truncate">
                                                ${typeMeta.icon} ${escapeHtml(typeMeta.label)}
                                            </span>
                                            ${!stage.isUnder18 ? `<span class="text-[10.5px] font-extrabold muted-text flex-shrink-0">${cals} kcal</span>` : ""}
                                        </div>
                                        <p class="text-sm font-bold mt-1.5 leading-snug break-words">${escapeHtml(entry.food)}</p>
                                        ${tags.length > 0 ? `
                                            <div class="flex flex-wrap gap-1 mt-1.5">
                                                ${tags.map((t) => `<span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full ${t.cls}">${escapeHtml(t.label)}</span>`).join("")}
                                            </div>
                                        ` : ""}
                                        ${renderFoodSafetyBadgesHtml(entry.food, diaryProfile)}
                                        ${entry.notes ? `<p class="text-[11px] muted-text mt-1 break-words">${escapeHtml(entry.notes)}</p>` : ""}
                                    </div>
                                </div>
                                <div class="pt-2 border-t app-border flex items-center justify-between gap-2">
                                    <span class="text-[10px] muted-text">
                                        ${entry.loggedAt ? escapeHtml(new Date(entry.loggedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) : "Logged"}
                                    </span>
                                    <div class="flex items-center gap-1">
                                        <button type="button" data-mp-edit-diary="${entry._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Edit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" data-mp-del-diary="${entry._origIdx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center" title="Delete">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </section>
    `;
}

function openExtraFoodDiaryModal(profile, weekId, dayKey, { preselectedType = "Afternoon Snack", editOrigIdx = null, onSaved = null } = {}) {
    if (!profile) return;
    const healthDoc = getProfileHealthDoc(profile.id, weekId);
    const allDiary = [...(healthDoc.foodDiary || [])];
    const isEdit = editOrigIdx !== null && allDiary[editOrigIdx];
    const cur = isEdit ? allDiary[editOrigIdx] : { mealType: preselectedType, food: "", calories: "", notes: "", nutrients: null };
    const isStandardType = EXTRA_FOOD_DIARY_TYPES.some((t) => t.id === cur.mealType && t.id !== "Custom");
    const initSelectedType = isStandardType ? cur.mealType : (cur.mealType ? "Custom" : preselectedType);
    const initCustomTypeVal = isStandardType ? "" : (cur.mealType === "Custom" ? "" : cur.mealType);

    const initMeta = getExtraDiaryMeta(cur.mealType);
    const initEst = cur.food
        ? {
            calories: Number(cur.calories) || estimateMealNutrition(cur.food, initMeta.slotHint).calories,
            nutrients: cur.nutrients || estimateMealNutrition(cur.food, initMeta.slotHint).nutrients
        }
        : { calories: 0, nutrients: { iron: 0, calcium: 0, folate: 0, fiber: 0, protein: 0, carbs: 0 } };

    const stage = resolveLifeStage(profile);
    let selectedType = initSelectedType;
    let manualTouched = Boolean(isEdit && cur.nutrients);
    const dayMeta = WEEK_DAYS.find((d) => d.key === dayKey) || WEEK_DAYS[0];

    openModal(isEdit ? `Edit Extra Food • ${profile.name}` : `✨ Log Extra Food / Drink (${dayMeta.full})`, `
        <form id="mp-diary-form" class="space-y-4">
            <div class="space-y-2">
                <label class="block text-xs font-extrabold muted-text">Choose Type (15 Choices)</label>
                <div class="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto custom-scroll p-0.5">
                    ${EXTRA_FOOD_DIARY_TYPES.map((t) => `
                        <button type="button" data-diary-modal-type="${escapeHtml(t.id)}" class="diary-choice-pill ${selectedType === t.id ? "active" : ""}">
                            <span>${t.icon}</span>
                            <span>${escapeHtml(t.label)}</span>
                        </button>
                    `).join("")}
                </div>
                <div id="mp-diary-custom-type-wrap" class="${selectedType === "Custom" ? "" : "hidden"}">
                    <input name="customType" id="mp-diary-custom-type-inp" value="${escapeHtml(initCustomTypeVal)}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Enter your custom category (e.g., Boba Run, Party Cake, Post-Swim)...">
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div class="${stage.isUnder18 ? "sm:col-span-12" : "sm:col-span-8"}">
                    <label class="block text-xs font-semibold muted-text mb-1">Food or Drink Name *</label>
                    <input name="food" id="mp-diary-food-inp" required value="${escapeHtml(cur.food || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Iced Matcha Latte, Mango Slices, Protein Shake, Tacos">
                </div>
                ${!stage.isUnder18 ? `
                    <div class="sm:col-span-4">
                        <label class="block text-xs font-semibold muted-text mb-1">Calories (Auto)</label>
                        <input type="number" name="calories" id="mp-diary-cal-inp" min="0" value="${escapeHtml(String(initEst.calories || ""))}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold text-center" placeholder="Auto">
                    </div>
                ` : ""}
            </div>

            <div id="mp-diary-safety">${renderFoodSafetyBadgesHtml(cur.food, profile)}</div>

            <div class="subtle-card p-3 space-y-2">
                <div class="flex items-center justify-between text-[11px] font-bold">
                    <span class="muted-text uppercase tracking-wider">Auto-Tracked Nutrients (Syncs to Health)</span>
                    <span id="mp-diary-kcal-pill" class="px-2 py-0.5 rounded-full app-pill ${stage.isUnder18 ? "hidden" : ""}">${initEst.calories || 0} kcal</span>
                </div>
                <div id="mp-diary-nut-pills" class="flex flex-wrap gap-1.5 text-[10.5px]"></div>
                <details class="pt-1 border-t app-border">
                    <summary class="text-[11px] font-semibold muted-text cursor-pointer select-none">Fine-Tune 6 Nutrients (Optional) ▾</summary>
                    <div class="grid grid-cols-3 gap-2 pt-2 text-xs">
                        ${NUTRIENT_KEYS.map((k) => `
                            <div>
                                <label class="block text-[10px] font-bold capitalize muted-text mb-0.5">${k} (0–5)</label>
                                <input type="number" name="nut_${k}" id="mp-diary-nut-${k}" min="0" max="5" value="${Number(initEst.nutrients?.[k]) || 0}" class="app-input w-full px-2 py-1 rounded-xl text-xs text-center font-bold">
                            </div>
                        `).join("")}
                    </div>
                </details>
            </div>

            <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Notes (e.g., iced, oat milk, half portion, loved it!)">

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="mp-diary-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add to Food Diary"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            const foodInp = bodyEl.querySelector("#mp-diary-food-inp");
            const calInp = bodyEl.querySelector("#mp-diary-cal-inp");
            const kcalPill = bodyEl.querySelector("#mp-diary-kcal-pill");
            const pillsEl = bodyEl.querySelector("#mp-diary-nut-pills");
            const safetyEl = bodyEl.querySelector("#mp-diary-safety");
            const customWrap = bodyEl.querySelector("#mp-diary-custom-type-wrap");
            const customInp = bodyEl.querySelector("#mp-diary-custom-type-inp");

            const syncPills = () => {
                if (kcalPill) kcalPill.textContent = `${Number(calInp?.value) || 0} kcal`;
                if (pillsEl) {
                    pillsEl.innerHTML = NUTRIENT_KEYS.map((k) => {
                        const v = Number(bodyEl.querySelector(`#mp-diary-nut-${k}`)?.value) || 0;
                        const cls = v >= 3 ? "freshness-pill freshness-fresh" : v >= 1 ? "bought-pill" : "bought-pill opacity-55";
                        return `<span class="${cls} capitalize">${k}: ${v}</span>`;
                    }).join("");
                }
                if (safetyEl) safetyEl.innerHTML = renderFoodSafetyBadgesHtml(foodInp?.value || "", profile);
            };

            const autoEstimate = () => {
                if (manualTouched) {
                    syncPills();
                    return;
                }
                const meta = getExtraDiaryMeta(selectedType);
                const est = estimateMealNutrition(foodInp?.value || "", meta.slotHint);
                if (calInp) calInp.value = est.calories ? String(est.calories) : "";
                NUTRIENT_KEYS.forEach((k) => {
                    const el = bodyEl.querySelector(`#mp-diary-nut-${k}`);
                    if (el) el.value = String(Number(est.nutrients?.[k]) || 0);
                });
                syncPills();
            };

            bodyEl.querySelectorAll("[data-diary-modal-type]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    selectedType = btn.dataset.diaryModalType || "Custom";
                    bodyEl.querySelectorAll("[data-diary-modal-type]").forEach((b) => b.classList.toggle("active", b === btn));
                    const isCustom = selectedType === "Custom";
                    customWrap?.classList.toggle("hidden", !isCustom);
                    if (isCustom) setTimeout(() => customInp?.focus(), 20);
                    autoEstimate();
                });
            });

            syncPills();
            foodInp?.addEventListener("input", autoEstimate);
            calInp?.addEventListener("input", () => { manualTouched = true; syncPills(); });
            NUTRIENT_KEYS.forEach((k) => {
                bodyEl.querySelector(`#mp-diary-nut-${k}`)?.addEventListener("input", () => {
                    manualTouched = true;
                    syncPills();
                });
            });

            bodyEl.querySelector("#mp-diary-cancel-btn")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#mp-diary-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const food = String(fd.get("food") || "").trim();
                if (!food) return;
                const finalType = selectedType === "Custom"
                    ? (String(fd.get("customType") || "").trim() || "Custom")
                    : selectedType;
                const meta = getExtraDiaryMeta(finalType);
                const fallback = estimateMealNutrition(food, meta.slotHint);
                const nutrients = {};
                NUTRIENT_KEYS.forEach((k) => {
                    nutrients[k] = Math.max(0, Math.min(5, Number(fd.get(`nut_${k}`)) || 0));
                });

                const payload = {
                    id: isEdit ? (cur.id || `fd_${Date.now()}`) : `fd_${Date.now()}`,
                    dayKey: isEdit ? (cur.dayKey || dayKey) : dayKey,
                    mealType: finalType,
                    food,
                    calories: Number(fd.get("calories")) || fallback.calories,
                    nutrients,
                    notes: String(fd.get("notes") || "").trim(),
                    loggedAt: isEdit ? (cur.loggedAt || new Date().toISOString()) : new Date().toISOString()
                };

                if (isEdit) allDiary[editOrigIdx] = payload;
                else allDiary.push(payload);

                await saveHealthLogForProfile(profile.id, weekId, { foodDiary: allDiary });
                closeModal();
                showToast(isEdit ? "Extra Food Diary updated!" : `Logged "${food}" & synced nutrition!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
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
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-display font-bold text-base">To Buy (${unbought.length})</h2>
            ${unbought.length > 0 ? `<span class="sm:hidden text-[10.5px] font-semibold muted-text">← Slide left on long names</span>` : ""}
        </div>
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
        <div class="grocery-swipe-row subtle-card px-3.5 py-3 flex items-center gap-3 ${g.checked ? "opacity-75" : ""}" data-grocery-id="${escapeHtml(g.id)}">
            <input type="checkbox" class="app-checkbox grocery-check-toggle flex-shrink-0" ${g.checked ? "checked" : ""} title="${g.checked ? "Uncheck item" : "Check off & auto-add to Food Inventory"}">
            ${renderProductIcon(iconId, { category: g.category, size: "md" })}
            <div class="flex-1 min-w-0">
                <div class="grocery-name-viewport" title="${escapeHtml(g.name)}">
                    <span class="grocery-name-track text-sm font-bold ${g.checked ? "line-through" : ""}">${escapeHtml(g.name)}</span>
                </div>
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

function bindGrocerySlideGliders(listRoot) {
    if (!listRoot) return;

    const measureAll = () => {
        listRoot.querySelectorAll("[data-grocery-id]").forEach((row) => {
            const viewport = row.querySelector(".grocery-name-viewport");
            const track = row.querySelector(".grocery-name-track");
            if (!viewport || !track) return;

            const overflow = Math.ceil(track.scrollWidth - viewport.clientWidth);
            const hasOverflow = overflow > 4;
            viewport.classList.toggle("is-overflowing", hasOverflow);

            if (hasOverflow) {
                const shiftPx = overflow + 14;
                const durSec = Math.min(7.5, Math.max(1.8, shiftPx / 34));
                track.style.setProperty("--glide-x", `-${shiftPx}px`);
                track.style.setProperty("--glide-dur", `${durSec.toFixed(2)}s`);
            } else {
                viewport.classList.remove("is-gliding");
                track.style.removeProperty("--glide-x");
                track.style.removeProperty("--glide-dur");
            }
        });
    };

    requestAnimationFrame(measureAll);
    setTimeout(measureAll, 180);

    listRoot.querySelectorAll("[data-grocery-id]").forEach((row) => {
        const viewport = row.querySelector(".grocery-name-viewport");
        const track = row.querySelector(".grocery-name-track");
        if (!viewport || !track) return;

        let startX = 0;
        let startY = 0;
        let tracking = false;
        let autoResetTimer = null;

        const startSlowGlideLeft = () => {
            const overflow = Math.ceil(track.scrollWidth - viewport.clientWidth);
            if (overflow <= 4) return;
            const shiftPx = overflow + 14;
            const durSec = Math.min(7.5, Math.max(1.8, shiftPx / 34));
            track.style.setProperty("--glide-x", `-${shiftPx}px`);
            track.style.setProperty("--glide-dur", `${durSec.toFixed(2)}s`);
            viewport.classList.add("is-overflowing", "is-gliding");

            clearTimeout(autoResetTimer);
            autoResetTimer = setTimeout(() => {
                viewport.classList.remove("is-gliding");
            }, Math.round(durSec * 1000) + 2800);
        };

        const resetGlide = () => {
            clearTimeout(autoResetTimer);
            viewport.classList.remove("is-gliding");
        };

        row.addEventListener("touchstart", (e) => {
            if (e.target.closest("button, input, label, select")) return;
            const pt = e.touches?.[0];
            if (!pt) return;
            startX = pt.clientX;
            startY = pt.clientY;
            tracking = true;
        }, { passive: true });

        row.addEventListener("touchmove", (e) => {
            if (!tracking) return;
            const pt = e.touches?.[0];
            if (!pt) return;
            const dx = pt.clientX - startX;
            const dy = pt.clientY - startY;

            if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.15) {
                if (dx < -16) startSlowGlideLeft();
                else if (dx > 16) resetGlide();
                tracking = false;
            }
        }, { passive: true });

        row.addEventListener("touchend", () => {
            tracking = false;
        }, { passive: true });

        viewport.addEventListener("click", (e) => {
            const overflow = Math.ceil(track.scrollWidth - viewport.clientWidth);
            if (overflow <= 4) return;
            e.stopPropagation();
            if (viewport.classList.contains("is-gliding")) resetGlide();
            else startSlowGlideLeft();
        });
    });
}

function openFeedFromInventoryMilkModal(item) {
    if (!item || !state.householdId) return;
    const volOz = Math.round((Number(item.volumeOz) || Number(item.quantity) || 0) * 10) / 10;
    const babyProfiles = (state.profiles || []).filter((p) => hasBabyCareEnabled(p));
    const choices = babyProfiles.length > 0 ? babyProfiles : (state.profiles || []);
    const defaultProfileId = item.profileId && choices.some((p) => p.id === item.profileId)
        ? item.profileId
        : (choices[0]?.id || "");

    openModal("🍼 Feed Baby from Liquid Gold Stash", `
        <form id="inv-feed-milk-form" class="space-y-4">
            <div class="subtle-card p-3 flex items-center gap-3">
                ${renderProductIcon("baby", { size: "md" })}
                <div class="min-w-0">
                    <p class="text-xs font-extrabold truncate">${escapeHtml(item.name)}</p>
                    <p class="text-[11px] muted-text">${volOz} oz (${ozToMl(volOz)} mL) • ${escapeHtml(item.storage || "Fridge")}</p>
                </div>
            </div>

            ${choices.length > 0 ? `
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Feed Which Child?</label>
                    <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                        ${choices.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === defaultProfileId ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
                    </select>
                </div>
            ` : ""}

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Amount Used (oz)</label>
                <div class="flex gap-2">
                    <input type="number" step="0.25" min="0.25" max="${volOz}" inputmode="decimal" name="useOz" id="inv-milk-use-oz" value="${volOz}" required class="app-input flex-1 px-3.5 py-2 rounded-2xl text-sm font-bold">
                    <button type="button" id="inv-milk-use-all" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">All (${volOz} oz)</button>
                </div>
                <p class="text-[10.5px] muted-text mt-1">Logs a bottle feed in Baby Care &amp; Nutrition and updates remaining oz in Food Inventory.</p>
            </div>

            <div class="flex gap-2.5">
                <button type="button" id="inv-milk-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">🍼 Feed &amp; Log</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-md",
        onMount: (bodyEl) => {
            const ozInp = bodyEl.querySelector("#inv-milk-use-oz");
            bodyEl.querySelector("#inv-milk-use-all")?.addEventListener("click", () => {
                if (ozInp) ozInp.value = String(volOz);
            });
            bodyEl.querySelector("#inv-milk-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#inv-feed-milk-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const pid = String(fd.get("profileId") || defaultProfileId);
                const useOz = Math.round(Math.max(0.25, Math.min(volOz, parseFloat(fd.get("useOz")) || volOz)) * 100) / 100;
                const remaining = Math.round((volOz - useOz) * 10) / 10;

                if (pid) {
                    const today = new Date();
                    const wkId = getWeekId(today);
                    const dKey = getDayKey(today);
                    const existing = getProfileHealthDoc(pid, wkId);
                    const prevFeeds = existing.babyFeeds || {};
                    const dayFeeds = [...(prevFeeds[dKey] || [])];
                    dayFeeds.push({
                        id: `bf_${Date.now()}`,
                        feedType: "bottle",
                        milkKind: "Breast Milk (Stash)",
                        volumeOz: useOz,
                        volumeMl: ozToMl(useOz),
                        notes: `Fed from ${item.storage || "Fridge"} Stash`,
                        timeLabel: today.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
                        loggedAt: today.toISOString()
                    });
                    const milkStats = computeBabyFeedsNutrition(dayFeeds);
                    const weekly = { ...(existing.weeklyLog || {}) };
                    const curDay = weekly[dKey] || {};
                    await saveHealthLogForProfile(pid, wkId, {
                        babyFeeds: { ...prevFeeds, [dKey]: dayFeeds },
                        weeklyLog: {
                            ...weekly,
                            [dKey]: { ...curDay, waterIntake: Math.max(Number(curDay.waterIntake) || 0, milkStats.hydrationEquivalent) }
                        }
                    });
                }

                if (remaining <= 0.1) {
                    await deleteDoc(householdDocRef(state.householdId, "pantry", item.id));
                } else {
                    const pIso = item.pumpedAt || new Date().toISOString();
                    await updateDoc(householdDocRef(state.householdId, "pantry", item.id), {
                        volumeOz: remaining,
                        name: formatBreastMilkTitle({ pumpedAtIso: pIso, volumeOz: remaining, unit: item.volumeUnit || "oz" }),
                        updatedAt: serverTimestamp()
                    });
                }

                closeModal();
                showToast(
                    remaining <= 0.1
                        ? `Fed ${useOz} oz & logged to Baby Care & Nutrition!`
                        : `Fed ${useOz} oz (${remaining} oz remaining in stash)!`,
                    "success"
                );
            });
        }
    });
}

function renderBreastMilkInventoryCard(item, isFifoFirst = false) {
    const pIso = item.pumpedAt || (item.boughtDate ? `${item.boughtDate}T12:00:00` : new Date().toISOString());
    const exp = computeBreastMilkExpiry(pIso, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
    const volOz = Math.round((Number(item.volumeOz) || Number(item.quantity) || 0) * 10) / 10;
    const pumpedDisplay = new Date(pIso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const freshnessCls = exp.isExpired ? "freshness-pill freshness-expired" : exp.isUrgent ? "freshness-pill freshness-soon" : "freshness-pill freshness-fresh";
    const canFreeze = !exp.isExpired && item.milkState !== "thawed" && item.storage !== "Freezer";
    const canThaw = !exp.isExpired && item.storage === "Freezer";

    return `
        <article class="surface-card liquid-gold-card p-4 flex flex-col justify-between gap-3" data-pantry-id="${escapeHtml(item.id)}">
            <div class="flex items-start gap-3">
                ${renderProductIcon("baby", { size: "lg" })}
                <div class="flex-1 min-w-0">
                    <div class="flex items-start justify-between gap-2">
                        <h3 class="font-display font-extrabold text-sm leading-tight break-words">${escapeHtml(item.name)}</h3>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(item.storage || "Fridge")}</span>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5 mt-1">
                        <span class="text-xs font-extrabold text-amber-600 dark:text-amber-300">${volOz} oz <span class="text-[10.5px] font-semibold muted-text">(${ozToMl(volOz)} mL)</span></span>
                        ${isFifoFirst && !exp.isExpired ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full bg-amber-400/25 text-amber-700 dark:text-amber-200 border border-amber-400/50">⭐ Use First (FIFO)</span>` : ""}
                        ${item.milkState === "thawed" ? `<span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full bg-rose-500/18 text-rose-600 dark:text-rose-300">🔒 Never Refreeze</span>` : ""}
                    </div>

                    <div class="flex flex-wrap gap-1.5 mt-2">
                        <span class="bought-pill">🕒 Pumped: ${escapeHtml(pumpedDisplay)}</span>
                        <span class="${freshnessCls}" title="${escapeHtml(exp.ruleLabel)}">⏳ ${escapeHtml(exp.countdownLabel)}</span>
                    </div>
                    ${item.notes ? `<p class="text-[10.5px] muted-text mt-1.5 whitespace-pre-line break-words">${escapeHtml(item.notes)}</p>` : ""}
                </div>
            </div>

            <div class="pt-2.5 border-t app-border flex flex-wrap items-center justify-between gap-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                    ${!exp.isExpired ? `<button type="button" class="milk-feed-now-btn btn-primary px-2.5 py-1 rounded-full text-[11px] font-bold">🍼 Feed Now</button>` : ""}
                    ${canFreeze ? `<button type="button" class="milk-move-freezer-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">🧊 Freeze</button>` : ""}
                    ${canThaw ? `<button type="button" class="milk-start-thaw-btn btn-secondary px-2.5 py-1 rounded-full text-[11px] font-bold">💧 Thaw (24h)</button>` : ""}
                </div>

                <div class="flex items-center gap-1">
                    <button type="button" class="pantry-edit-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Edit batch">
                        ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                    </button>
                    <button type="button" class="pantry-del-btn icon-btn w-8 h-8 rounded-full flex items-center justify-center" title="Delete batch">
                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                    </button>
                </div>
            </div>
        </article>
    `;
}

function renderPantryListMarkup() {
    const q = pantrySearch.trim().toLowerCase();
    const stashOrdered = getBreastMilkStashItems().filter((x) => !x._exp.isExpired);
    const fifoFirstId = stashOrdered[0]?.id || "";

    const filtered = state.pantry
        .filter((item) => {
            if (pantryCategoryFilter !== "all" && (item.category || "Pantry & Dry Goods") !== pantryCategoryFilter) return false;
            if (q) {
                const hay = `${item.name || ""} ${item.category || ""} ${item.storage || ""} ${item.notes || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (pantryFilter === "soon") {
                if (item.category === BREAST_MILK_CATEGORY || item.isBreastMilk) {
                    const exp = computeBreastMilkExpiry(item.pumpedAt || item.boughtDate, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
                    return !exp.isExpired && exp.isUrgent;
                }
                if (item.noExpiry) return false;
                const d = diffDaysFromToday(item.expiryDate);
                return d !== null && d >= 0 && d <= 5;
            }
            if (pantryFilter === "expired") {
                if (item.category === BREAST_MILK_CATEGORY || item.isBreastMilk) {
                    const exp = computeBreastMilkExpiry(item.pumpedAt || item.boughtDate, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
                    return exp.isExpired;
                }
                if (item.noExpiry) return false;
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
            const ea = (!a.noExpiry && a.expiryDate) ? a.expiryDate : "9999-12-31";
            const eb = (!b.noExpiry && b.expiryDate) ? b.expiryDate : "9999-12-31";
            return ea.localeCompare(eb);
        });

    if (filtered.length === 0) {
        return `
            <div class="surface-card p-10 text-center">
                <div class="mb-3 flex justify-center">${renderProductIcon("pantry", { size: "lg" })}</div>
                <p class="font-display font-bold text-base">${q || pantryFilter !== "all" || pantryCategoryFilter !== "all" ? "No matching Food Inventory items" : "No items in Food Inventory yet"}</p>
                <p class="text-xs muted-text mt-1 mb-4">Add items directly with Bought &amp; Expiry dates, check off Groceries, or pump in Baby Care to stock Liquid Gold automatically.</p>
                <button type="button" id="pantry-empty-add-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">+ Add Food Item</button>
            </div>
        `;
    }

    return `
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            ${filtered.map((item) => {
                if (item.category === BREAST_MILK_CATEGORY || item.isBreastMilk) {
                    return renderBreastMilkInventoryCard(item, item.id === fifoFirstId);
                }

                const iconId = item.productIcon || smartGuessFoodIcon(item.name, item.category);
                const qty = Math.max(0, Number(item.quantity) || 1);
                const unitStr = item.unit ? ` ${item.unit}` : "";
                const freshness = getFreshnessInfo(item.expiryDate, Boolean(item.noExpiry));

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
                                        ${item.noExpiry ? "∞" : "⏳"} ${escapeHtml(freshness.label)}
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
        if (i.category === BREAST_MILK_CATEGORY || i.isBreastMilk) {
            return computeBreastMilkExpiry(i.pumpedAt || i.boughtDate, i.storage || "Fridge", i.milkState || "fresh", i.thawedAt || "").isExpired;
        }
        if (i.noExpiry) return false;
        const d = diffDaysFromToday(i.expiryDate);
        return d !== null && d < 0;
    }).length;
    const soonCount = state.pantry.filter((i) => {
        if (i.category === BREAST_MILK_CATEGORY || i.isBreastMilk) {
            const e = computeBreastMilkExpiry(i.pumpedAt || i.boughtDate, i.storage || "Fridge", i.milkState || "fresh", i.thawedAt || "");
            return !e.isExpired && e.isUrgent;
        }
        if (i.noExpiry) return false;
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

    const stashItems = getBreastMilkStashItems().filter((x) => !x._exp.isExpired);
    const fridgeOz = Math.round(stashItems.filter((x) => x.storage !== "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const freezerOz = Math.round(stashItems.filter((x) => x.storage === "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const combineEligible = stashItems.filter((x) => x.milkState !== "thawed" && x.storage !== "Freezer").length;

    return `
        <div class="space-y-4">
            ${stashItems.length > 0 ? `
                <section class="surface-card liquid-gold-summary p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        ${renderProductIcon("baby", { size: "md" })}
                        <div>
                            <p class="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">✨ Liquid Gold Breast Milk Stash (CDC Safe)</p>
                            <p class="text-xs sm:text-sm font-bold mt-0.5">
                                Total: <strong>${Math.round((fridgeOz + freezerOz) * 10) / 10} oz</strong>
                                <span class="muted-text font-semibold">• ❄️ Fridge ${fridgeOz} oz • 🧊 Freezer ${freezerOz} oz (${stashItems.length} batch${stashItems.length === 1 ? "" : "es"})</span>
                            </p>
                        </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" id="pantry-filter-milk-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">
                            ${pantryCategoryFilter === BREAST_MILK_CATEGORY ? "Show All Foods" : "Filter Milk Stash"}
                        </button>
                        <button type="button" id="pantry-combine-milk-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">
                            🧊 Combine / Split Bags (${combineEligible})
                        </button>
                    </div>
                </section>
            ` : ""}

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
    const manualRecipes = getManualRecipes();
    const list = manualRecipes.filter((r) => {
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
                    ${manualRecipes.length === 0 ? `<button type="button" id="recipe-empty-starters-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Load 3 Starter Recipes</button>` : ""}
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
    const manualRecipes = getManualRecipes();
    return `
        <div class="space-y-4">
            <div class="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                <input type="search" id="recipe-search-input" value="${escapeHtml(recipeSearch)}" class="app-input px-4 py-2 rounded-full text-xs sm:text-sm w-full sm:w-64" placeholder="Search recipes or ingredients...">
                <div class="flex flex-wrap gap-2">
                    ${manualRecipes.length === 0 ? `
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

function openMealSlotEditorModal(slotKey, dayKey, onRefresh = null) {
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

    const familyMealsToday = focusedProfile
        ? MEAL_SLOTS
            .map((s) => ({ slotLabel: s.label, slotKey: s.key, meal: String(currentPlan[s.key]?.[dayKey] || "").trim() }))
            .filter((x) => x.meal)
        : [];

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
    let pickedSourceTag = resolved.source === "family" ? "family" : "personal";

    const buildCandidateCards = () => {
        const q = pickerQuery.trim().toLowerCase();

        // Keep manually created Recipes first, followed by planner-saved meal ideas
        const orderedRecipes = [...(state.recipes || [])].sort(
            (a, b) => Number(Boolean(a.autoSavedFromPlanner)) - Number(Boolean(b.autoSavedFromPlanner))
        );

        const recipeItems = orderedRecipes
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
                    badge: r.autoSavedFromPlanner ? "Saved Meal" : "My Recipe",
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
        const combined = [...recipeItems, ...catalogItems].filter((item) => {
            const key = item.name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        if (combined.length === 0) {
            return `<p class="text-xs muted-text text-center py-4">No suggestions match "${escapeHtml(pickerQuery)}" — type any custom meal above and we'll save it to Ideas &amp; Saved Recipes for quick reuse!</p>`;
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
                <div class="subtle-card p-3.5 space-y-2.5 border-l-4 border-sky-400">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-xs font-extrabold flex items-center gap-1.5">
                            <span>🏡</span>
                            <span>Option 1: Choose from Family Table (${dayMeta.short})</span>
                        </span>
                    </div>

                    ${resolved.sharedMeal ? `
                        <button type="button" id="slot-use-family-now-btn" class="w-full text-left px-3.5 py-2.5 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 flex items-center justify-between gap-2.5 transition-all cursor-pointer">
                            <span class="flex items-center gap-2 min-w-0">
                                ${renderProductIcon(resolved.sharedMeal, { size: "sm" })}
                                <span class="min-w-0">
                                    <span class="block text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-300">Family ${escapeHtml(slotMeta.label)}</span>
                                    <span class="block text-xs sm:text-sm font-extrabold truncate">${escapeHtml(resolved.sharedMeal)}</span>
                                </span>
                            </span>
                            <span class="btn-primary px-3 py-1 rounded-full text-[11px] font-bold flex-shrink-0">Use This ✓</span>
                        </button>
                    ` : `
                        <p class="text-[11px] muted-text">No Family Table ${escapeHtml(slotMeta.label)} planned for ${escapeHtml(dayMeta.full)} yet.</p>
                    `}

                    ${familyMealsToday.filter((x) => x.slotKey !== slotKey).length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-1">
                            <span class="text-[10px] font-bold muted-text">Other Family meals today:</span>
                            ${familyMealsToday.filter((x) => x.slotKey !== slotKey).map((x) => `
                                <button type="button" data-pick-family-meal="${escapeHtml(x.meal)}" class="duration-chip-btn !text-[10.5px]">
                                    🏡 ${escapeHtml(x.slotLabel)}: ${escapeHtml(x.meal.slice(0, 22))}${x.meal.length > 22 ? "…" : ""}
                                </button>
                            `).join("")}
                        </div>
                    ` : ""}
                </div>
            ` : familyBreakdown ? `
                <div class="subtle-card p-3 space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-[11px] font-extrabold">🏡 Shared Family Table (${familyBreakdown.joiningFamily.length} picked this)</span>
                        ${familyBreakdown.sharedMeal ? `
                            <button type="button" id="slot-family-ate-together-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">
                                🍽️ Family Ate Together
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
                    ` : `<p class="text-[11px] muted-text">Family members can pick this meal from their own grid or add their own dish.</p>`}
                </div>
            ` : ""}

            <div>
                <label class="block text-xs font-extrabold mb-1 muted-text">
                    ${focusedProfile ? `✨ Option 2: Add ${escapeHtml(focusedProfile.name)}'s Own Meal` : `Family Table ${escapeHtml(slotMeta.label)}`} (New meals save to Ideas below)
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
                    <span class="text-xs font-extrabold muted-text">${focusedStage?.isLittle ? `🧸 Little Menu ${escapeHtml(slotMeta.label)} Ideas &amp; Saved Recipes` : `${escapeHtml(slotMeta.label)} Ideas &amp; Saved Recipes`}</span>
                    <button type="button" id="slot-toggle-all-cats" class="text-[11px] font-bold accent-gradient-text hover:underline">
                        Show All Meal Types
                    </button>
                </div>
                <input type="search" id="slot-picker-search" class="app-input w-full px-3.5 py-2 rounded-full text-xs" placeholder="Filter ideas &amp; saved recipes...">
                <div id="slot-ideas-list" class="max-h-44 overflow-y-auto custom-scroll space-y-1.5 pr-1">
                    ${buildCandidateCards()}
                </div>
            </div>

            <div class="flex gap-2 pt-2">
                ${currentVal ? `<button type="button" id="slot-clear-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Clear</button>` : ""}
                <button type="button" id="slot-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${focusedProfile ? "Save Meal" : "Save Family Meal"}</button>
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
                        pickedSourceTag = "personal";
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
                pickedSourceTag = "personal";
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

            bodyEl.querySelector("#slot-use-family-now-btn")?.addEventListener("click", async () => {
                if (!state.householdId || !focusedProfile || !resolved.sharedMeal) return;
                const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, resolved.sharedMeal, "family");
                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                    weekId,
                    ...patch,
                    updatedBy: state.userId,
                    updatedAt: serverTimestamp()
                }, { merge: true });
                if (eatenCb) {
                    await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, Boolean(eatenCb.checked));
                }
                selectedNutritionDayKey = dayKey;
                requestMobileReturnToSlots();
                closeModal();
                showToast(`Picked "${resolved.sharedMeal}" from Family Table for ${focusedProfile.name}!`, "success");
                if (typeof onRefresh === "function") onRefresh();
            });

            bodyEl.querySelectorAll("[data-pick-family-meal]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const chosen = btn.dataset.pickFamilyMeal || "";
                    if (inp) inp.value = chosen;
                    pickedSourceTag = "family";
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

            bodyEl.querySelector("#slot-family-ate-together-btn")?.addEventListener("click", async (e) => {
                const count = await markFamilyAteTogether(currentPlan, weekId, slotKey, dayKey);
                if (count > 0) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                    requestMobileReturnToSlots();
                    closeModal();
                    if (typeof onRefresh === "function") onRefresh();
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
                    const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, "", "");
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
                requestMobileReturnToSlots();
                closeModal();
                showToast("Meal slot cleared", "info");
                if (typeof onRefresh === "function") onRefresh();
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
                    const src = (val && resolved.sharedMeal && val.toLowerCase() === resolved.sharedMeal.toLowerCase())
                        ? "family"
                        : pickedSourceTag;
                    const patch = buildMemberMealPatch(currentPlan, focusedProfile.id, slotKey, dayKey, val, src);
                    payload = { ...payload, ...patch };
                } else {
                    payload[slotKey] = { ...(currentPlan[slotKey] || {}), [dayKey]: val };
                }

                let finalCal = 0;
                const finalNuts = {};
                if (val) {
                    finalCal = Math.max(0, Number(calInp?.value) || 0);
                    NUTRIENT_KEYS.forEach((k) => {
                        finalNuts[k] = Math.max(0, Math.min(5, Number(bodyEl.querySelector(`#slot-nut-${k}`)?.value) || 0));
                    });
                    payload.customNutrients = {
                        ...customNutrients,
                        [val]: { calories: finalCal, ...finalNuts }
                    };
                }

                await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), payload, { merge: true });

                let autoSavedNewIdea = false;
                if (val) {
                    autoSavedNewIdea = await autoSaveNewMealToRecipes(val, slotMeta, {
                        calories: finalCal,
                        nutrients: finalNuts
                    });
                }

                if (focusedProfile && eatenCb) {
                    await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, Boolean(val && eatenCb.checked));
                }

                selectedNutritionDayKey = dayKey;
                requestMobileReturnToSlots();
                closeModal();
                showToast(
                    val
                        ? (autoSavedNewIdea
                            ? `Saved "${val}" & added to Planner Ideas!`
                            : (focusedProfile ? `Saved "${val}" for ${focusedProfile.name}!` : `Saved "${val}" to Family Table!`))
                        : "Meal slot cleared",
                    "success"
                );
                if (typeof onRefresh === "function") onRefresh();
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
    const initialNoExpiry = Boolean(existingItem?.noExpiry);
    const initialExpiry = initialNoExpiry ? "" : (existingItem?.expiryDate || "");
    const initialStorage = existingItem?.storage || DEFAULT_STORAGE_BY_CATEGORY[initialCat] || "Fridge";

    openModal(isEdit ? "Edit Food Inventory Item" : "Add to Food Inventory", `
        <form id="pantry-item-form" class="space-y-3.5">
            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Item Name</label>
                <input name="name" required value="${escapeHtml(existingItem?.name || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Organic Milk, Russet Potatoes, Chicken Breast">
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
                    <label class="block text-xs font-semibold mb-1 muted-text">${initialCat === BREAST_MILK_CATEGORY ? "Volume (oz)" : "Quantity"}</label>
                    <input type="number" step="${initialCat === BREAST_MILK_CATEGORY ? "0.25" : "1"}" name="quantity" min="${initialCat === BREAST_MILK_CATEGORY ? "0.25" : "1"}" value="${escapeHtml(String(existingItem?.volumeOz || existingItem?.quantity || 1))}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">Unit (Optional)</label>
                    <input name="unit" value="${escapeHtml(existingItem?.unit || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-sm" placeholder="e.g., lbs, pack, carton, oz">
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold mb-1 muted-text">🛍️ Bought / Pumped Date</label>
                    <input type="date" name="boughtDate" value="${escapeHtml(initialBought)}" class="app-input w-full px-3 py-2 rounded-2xl text-sm">
                </div>
                <div>
                    <div class="flex items-center justify-between gap-2 mb-1">
                        <label class="block text-xs font-semibold muted-text">⏳ Expiry Date <span class="font-normal opacity-75">(Optional)</span></label>
                        <button
                            type="button"
                            id="pantry-clear-expiry-btn"
                            class="text-[11px] font-extrabold text-rose-500 hover:underline px-1.5 py-0.5 rounded-full ${initialExpiry ? "" : "hidden"}"
                            title="Clear expiry date"
                        >✕ Clear</button>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <input
                            type="date"
                            name="expiryDate"
                            id="pantry-expiry-date-inp"
                            value="${escapeHtml(initialExpiry)}"
                            ${initialNoExpiry ? "disabled" : ""}
                            class="app-input flex-1 min-w-0 px-3 py-2 rounded-2xl text-sm ${initialNoExpiry ? "opacity-45" : ""}"
                        >
                    </div>
                    <p id="pantry-no-expiry-note" class="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-300 mt-1 ${initialNoExpiry ? "" : "hidden"}">
                        ∞ Marked as No Expiry Needed (never shows expiry warnings)
                    </p>
                </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase tracking-wider muted-text mr-1">Quick Expiry:</span>
                <button
                    type="button"
                    id="pantry-no-expiry-btn"
                    class="wrapup-quick-date-btn ${initialNoExpiry ? "!bg-emerald-500/20 !border-emerald-400/60 !text-emerald-700 dark:!text-emerald-300 font-extrabold" : ""}"
                >∞ No Expiry Needed</button>
                ${[
                    { label: "+3 Days", days: 3 },
                    { label: "+4 Days", days: 4 },
                    { label: "+7 Days", days: 7 },
                    { label: "+14 Days", days: 14 },
                    { label: "+30 Days", days: 30 },
                    { label: "+180 Days", days: 180 }
                ].map((p) => `
                    <button type="button" data-quick-exp="${p.days}" class="wrapup-quick-date-btn">${p.label}</button>
                `).join("")}
            </div>

            <div>
                <label class="block text-xs font-semibold mb-1 muted-text">Kawaii Product Icon (Auto-Matched or Search Below)</label>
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
            const expInput = bodyEl.querySelector("#pantry-expiry-date-inp");
            const clearExpBtn = bodyEl.querySelector("#pantry-clear-expiry-btn");
            const noExpBtn = bodyEl.querySelector("#pantry-no-expiry-btn");
            const noExpNote = bodyEl.querySelector("#pantry-no-expiry-note");
            let userTouchedStorage = isEdit;
            let noExpiryFlag = initialNoExpiry;

            const syncExpiryUi = () => {
                if (expInput) {
                    expInput.disabled = noExpiryFlag;
                    expInput.classList.toggle("opacity-45", noExpiryFlag);
                    if (noExpiryFlag) expInput.value = "";
                }
                if (clearExpBtn) {
                    clearExpBtn.classList.toggle("hidden", noExpiryFlag || !expInput?.value);
                }
                if (noExpNote) {
                    noExpNote.classList.toggle("hidden", !noExpiryFlag);
                }
                if (noExpBtn) {
                    noExpBtn.className = noExpiryFlag
                        ? "wrapup-quick-date-btn !bg-emerald-500/20 !border-emerald-400/60 !text-emerald-700 dark:!text-emerald-300 font-extrabold"
                        : "wrapup-quick-date-btn";
                }
            };

            clearExpBtn?.addEventListener("click", () => {
                noExpiryFlag = false;
                if (expInput) expInput.value = "";
                syncExpiryUi();
            });

            noExpBtn?.addEventListener("click", () => {
                noExpiryFlag = !noExpiryFlag;
                syncExpiryUi();
            });

            expInput?.addEventListener("change", () => {
                if (expInput.value) noExpiryFlag = false;
                syncExpiryUi();
            });

            expInput?.addEventListener("input", () => {
                if (expInput.value) noExpiryFlag = false;
                syncExpiryUi();
            });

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
                    const base = boughtInput?.value || getTodayISO();
                    noExpiryFlag = false;
                    if (expInput) {
                        expInput.disabled = false;
                        expInput.value = addDaysISO(base, days);
                    }
                    syncExpiryUi();
                });
            });

            syncExpiryUi();

            bodyEl.querySelector("#pantry-modal-cancel")?.addEventListener("click", closeModal);

            form?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.householdId) return;
                const fd = new FormData(form);
                const name = String(fd.get("name") || "").trim();
                if (!name) return;
                const category = resolveCategoryFromForm(fd, "Pantry & Dry Goods");
                const storage = resolveStorageFromForm(fd, "Pantry");
                const isMilk = category === BREAST_MILK_CATEGORY || Boolean(existingItem?.isBreastMilk);
                const rawQty = parseFloat(fd.get("quantity")) || 1;
                const finalExpiry = noExpiryFlag ? "" : String(expInput?.value || "").trim();

                const payload = {
                    name,
                    category,
                    storage,
                    quantity: isMilk ? 1 : Math.max(1, Math.round(rawQty)),
                    unit: String(fd.get("unit") || "").trim(),
                    boughtDate: String(fd.get("boughtDate") || today),
                    expiryDate: finalExpiry,
                    noExpiry: Boolean(noExpiryFlag),
                    productIcon: String(fd.get("productIcon") || smartGuessFoodIcon(name, category)),
                    notes: String(fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                if (isMilk) {
                    payload.isBreastMilk = true;
                    payload.volumeOz = Math.max(0.25, Math.round(rawQty * 100) / 100);
                    payload.pumpedAt = existingItem?.pumpedAt || `${payload.boughtDate}T12:00:00`;
                    payload.milkState = existingItem?.milkState || (storage === "Freezer" ? "frozen" : "fresh");
                }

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
                    autoSavedFromPlanner: false,
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "recipes", existingRecipe.id), payload);
                    showToast(`Updated recipe "${title}"!`, "success");
                } else {
                    const lowerTitle = title.toLowerCase();
                    const duplicateAuto = (state.recipes || []).find(
                        (r) => r.autoSavedFromPlanner && String(r.title || "").trim().toLowerCase() === lowerTitle
                    );
                    if (duplicateAuto) {
                        await deleteDoc(householdDocRef(state.householdId, "recipes", duplicateAuto.id));
                    }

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
                noExpiry: false,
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
        const existingMemberSources = currentPlan.memberPlanSources || {};
        const nextMemberPlan = { ...(existingMemberPlans[focusedProfile.id] || {}) };
        const nextMemberSrc = { ...(existingMemberSources[focusedProfile.id] || {}) };

        MEAL_SLOTS.forEach((slot, sIdx) => {
            const pool = pools[slot.catalogCat] || [];
            const nextSlot = { ...(nextMemberPlan[slot.key] || {}) };
            const nextSlotSrc = { ...(nextMemberSrc[slot.key] || {}) };
            WEEK_DAYS.forEach((day, dIdx) => {
                const resolved = resolveMealPlanSlot(currentPlan, slot.key, day.key, focusedProfile);
                if (!resolved.mealName && pool.length > 0) {
                    nextSlot[day.key] = pool[(dIdx + sIdx * 2) % pool.length];
                    nextSlotSrc[day.key] = "personal";
                    filledCount += 1;
                }
            });
            nextMemberPlan[slot.key] = nextSlot;
            nextMemberSrc[slot.key] = nextSlotSrc;
        });

        if (filledCount === 0) {
            showToast(`${focusedProfile.name}'s meal slots are already filled this week!`, "info");
            return;
        }

        await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
            weekId,
            memberPlans: { ...existingMemberPlans, [focusedProfile.id]: nextMemberPlan },
            memberPlanSources: { ...existingMemberSources, [focusedProfile.id]: nextMemberSrc },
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
            autoSavedFromPlanner: false,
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

    bindGrocerySlideGliders(listRoot);
}

function bindPantryListEvents(listRoot) {
    if (!listRoot) return;

    listRoot.querySelector("#pantry-empty-add-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    listRoot.querySelectorAll("[data-pantry-id]").forEach((card) => {
        const id = card.dataset.pantryId;
        const item = state.pantry.find((p) => p.id === id);
        if (!item) return;

        card.querySelector(".milk-feed-now-btn")?.addEventListener("click", () => {
            openFeedFromInventoryMilkModal(item);
        });

        card.querySelector(".milk-move-freezer-btn")?.addEventListener("click", async () => {
            if (!state.householdId) return;
            const pIso = item.pumpedAt || (item.boughtDate ? `${item.boughtDate}T12:00:00` : new Date().toISOString());
            const exp = computeBreastMilkExpiry(pIso, "Freezer", "frozen");
            await updateDoc(householdDocRef(state.householdId, "pantry", id), {
                storage: "Freezer",
                milkState: "frozen",
                unit: "bag",
                expiryDate: exp.expiryDate,
                expiryIso: exp.expiryIso,
                updatedAt: serverTimestamp()
            });
            showToast(`Moved "${item.name}" to Freezer (6-mo CDC Best By ${formatDateShort(exp.expiryDate)})!`, "success");
        });

        card.querySelector(".milk-start-thaw-btn")?.addEventListener("click", async () => {
            if (!state.householdId) return;
            const nowIso = new Date().toISOString();
            const pIso = item.pumpedAt || nowIso;
            const exp = computeBreastMilkExpiry(pIso, "Fridge", "thawed", nowIso);
            await updateDoc(householdDocRef(state.householdId, "pantry", id), {
                storage: "Fridge",
                milkState: "thawed",
                thawedAt: nowIso,
                expiryDate: exp.expiryDate,
                expiryIso: exp.expiryIso,
                updatedAt: serverTimestamp()
            });
            showToast(`Started 24-hour thaw timer for "${item.name}" — never refreeze!`, "info");
        });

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
    const refreshView = () => renderMeals(container, navigate);

    container.querySelector("#meals-add-grocery-btn")?.addEventListener("click", () => openGroceryModal(null));
    container.querySelector("#meals-add-pantry-btn")?.addEventListener("click", () => openFoodInventoryModal(null));

    container.querySelectorAll("[data-meals-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeSubtab = btn.dataset.mealsTab || "planner";
            refreshView();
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

    container.querySelectorAll("[data-preview-count-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            previewCountMode = btn.dataset.previewCountMode === "eaten" ? "eaten" : "planned";
            refreshView();
        });
    });

    container.querySelectorAll("[data-nutr-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedNutritionDayKey = btn.dataset.nutrDay || "monday";
            refreshView();
        });
    });

    container.querySelector("#mp-open-health-btn")?.addEventListener("click", () => {
        if (typeof navigate === "function") navigate("health");
    });

    container.querySelector("#mp-prev-week")?.addEventListener("click", () => {
        currentWeekDate = new Date(currentWeekDate.getFullYear(), currentWeekDate.getMonth(), currentWeekDate.getDate() - 7);
        refreshView();
    });
    container.querySelector("#mp-next-week")?.addEventListener("click", () => {
        currentWeekDate = new Date(currentWeekDate.getFullYear(), currentWeekDate.getMonth(), currentWeekDate.getDate() + 7);
        refreshView();
    });
    container.querySelector("#mp-today-week")?.addEventListener("click", () => {
        currentWeekDate = new Date();
        selectedNutritionDayKey = getDayKey(new Date());
        refreshView();
    });

    container.querySelector("#mp-copy-family-day-btn")?.addEventListener("click", async () => {
        const focusedProfile = getFocusedMealProfile();
        if (!focusedProfile || !state.householdId) return;
        const weekId = getWeekId(currentWeekDate);
        const plan = state.mealPlans[weekId] || {};
        let workingPlan = { ...plan };
        let copied = 0;

        MEAL_SLOTS.forEach((slot) => {
            const shared = String(plan[slot.key]?.[selectedNutritionDayKey] || "").trim();
            const existing = resolveMealPlanSlot(workingPlan, slot.key, selectedNutritionDayKey, focusedProfile);
            if (shared && !existing.mealName) {
                const patch = buildMemberMealPatch(workingPlan, focusedProfile.id, slot.key, selectedNutritionDayKey, shared, "family");
                workingPlan = { ...workingPlan, ...patch };
                copied += 1;
            }
        });

        if (copied === 0) {
            showToast(`${focusedProfile.name}'s slots for this day are already filled!`, "info");
            return;
        }

        await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
            weekId,
            memberPlans: workingPlan.memberPlans || {},
            memberPlanSources: workingPlan.memberPlanSources || {},
            updatedBy: state.userId,
            updatedAt: serverTimestamp()
        }, { merge: true });
        showToast(`Copied ${copied} Family Table meal${copied === 1 ? "" : "s"} for ${focusedProfile.name}!`, "success");
    });

    container.querySelector("#mp-autofill-week-btn")?.addEventListener("click", handleAutoFillBalancedWeek);

    container.querySelector("#mp-clear-week-btn")?.addEventListener("click", async () => {
        const weekId = getWeekId(currentWeekDate);
        const focusedProfile = getFocusedMealProfile();
        const plan = state.mealPlans[weekId] || {};

        const ok = await confirmDeleteModal({
            title: focusedProfile ? `Clear ${focusedProfile.name}'s week?` : "Clear Family Table meals?",
            itemName: formatWeekRangeLabel(currentWeekDate),
            message: focusedProfile
                ? `Clears ${focusedProfile.name}'s meals for this week (Family Table stays untouched).`
                : "Clears all shared Family Table meals for this week.",
            confirmLabel: "Yes, Clear Week"
        });
        if (!ok || !state.householdId) return;

        const emptyDays = { monday: "", tuesday: "", wednesday: "", thursday: "", friday: "", saturday: "", sunday: "" };
        if (focusedProfile) {
            const existingMemberPlans = { ...(plan.memberPlans || {}) };
            const existingMemberSources = { ...(plan.memberPlanSources || {}) };
            existingMemberPlans[focusedProfile.id] = {
                breakfast: { ...emptyDays },
                snackAM: { ...emptyDays },
                lunch: { ...emptyDays },
                snackPM: { ...emptyDays },
                dinner: { ...emptyDays }
            };
            existingMemberSources[focusedProfile.id] = {
                breakfast: { ...emptyDays },
                snackAM: { ...emptyDays },
                lunch: { ...emptyDays },
                snackPM: { ...emptyDays },
                dinner: { ...emptyDays }
            };
            await setDoc(householdDocRef(state.householdId, "mealPlans", weekId), {
                weekId,
                memberPlans: existingMemberPlans,
                memberPlanSources: existingMemberSources,
                updatedAt: serverTimestamp()
            }, { merge: true });
            showToast(`Cleared ${focusedProfile.name}'s meal plan for this week.`, "info");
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
            const rect = btn.getBoundingClientRect();

            await toggleMealEatenForProfile(focusedProfile.id, weekId, dayKey, slotKey, !cur);
            requestMobileReturnToSlots(container);
            refreshView();

            if (!cur) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                showToast(`Marked eaten ✓ for ${focusedProfile.name}! Synced to Health.`, "success");
            }
        });
    });

    container.querySelectorAll("[data-family-ate-slot]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const weekId = getWeekId(currentWeekDate);
            const plan = state.mealPlans[weekId] || {};
            const rect = btn.getBoundingClientRect();
            const count = await markFamilyAteTogether(plan, weekId, btn.dataset.familyAteSlot, btn.dataset.familyAteDay);
            if (count > 0) {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
                requestMobileReturnToSlots(container);
                refreshView();
            }
        });
    });

    container.querySelectorAll("[data-meal-slot]").forEach((card) => {
        const openEditor = () => openMealSlotEditorModal(card.dataset.mealSlot, card.dataset.mealDay, refreshView);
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

    const diaryTargetProfile = getFocusedMealProfile() || getPrimaryProfile();
    const weekId = getWeekId(currentWeekDate);

    container.querySelector("#mp-add-extra-diary-btn")?.addEventListener("click", () => {
        openExtraFoodDiaryModal(diaryTargetProfile, weekId, selectedNutritionDayKey, { onSaved: refreshView });
    });

    container.querySelectorAll("[data-quick-diary-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openExtraFoodDiaryModal(diaryTargetProfile, weekId, selectedNutritionDayKey, {
                preselectedType: btn.dataset.quickDiaryType || "Afternoon Snack",
                onSaved: refreshView
            });
        });
    });

    container.querySelectorAll("[data-mp-edit-diary]").forEach((btn) => {
        btn.addEventListener("click", () => {
            openExtraFoodDiaryModal(diaryTargetProfile, weekId, selectedNutritionDayKey, {
                editOrigIdx: Number(btn.dataset.mpEditDiary),
                onSaved: refreshView
            });
        });
    });

    container.querySelectorAll("[data-mp-del-diary]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!diaryTargetProfile) return;
            const idx = Number(btn.dataset.mpDelDiary);
            const healthDoc = getProfileHealthDoc(diaryTargetProfile.id, weekId);
            const allDiary = [...(healthDoc.foodDiary || [])];
            const target = allDiary[idx];
            const ok = await confirmDeleteModal({
                title: "Delete food entry?",
                itemName: target?.food || "Food entry"
            });
            if (!ok) return;
            allDiary.splice(idx, 1);
            await saveHealthLogForProfile(diaryTargetProfile.id, weekId, { foodDiary: allDiary });
            showToast("Extra food entry removed.", "info");
            refreshView();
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

    container.querySelector("#pantry-filter-milk-btn")?.addEventListener("click", () => {
        pantryCategoryFilter = pantryCategoryFilter === BREAST_MILK_CATEGORY ? "all" : BREAST_MILK_CATEGORY;
        refreshView();
    });

    container.querySelector("#pantry-combine-milk-btn")?.addEventListener("click", () => {
        openCombineBreastMilkModal({ preferredUnit: "oz" });
    });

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
