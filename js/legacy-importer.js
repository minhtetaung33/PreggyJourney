// ============================================================================
// NestKnot — Legacy PreggyJourney Data Importer
// Reads users/{uid}/... subcollections safely, deduplicates by legacyKey,
// and migrates tasks, appointments, recipes, meals, notes, health & names.
// ============================================================================

import {
    db,
    householdCol,
    householdDocRef,
    privateCol,
    addDoc,
    setDoc,
    getDoc,
    getDocs,
    collection,
    serverTimestamp
} from "./firebase.js";

import {
    state,
    getTodayISO,
    getWeekId,
    getDayKey
} from "./state.js";

const LEGACY_SUBCOLLECTIONS = [
    "todos",
    "wishes",
    "reflections",
    "favoriteNames",
    "mealPlans",
    "mealOptions",
    "mealNutrients",
    "wellness",
    "supplements",
    "calmSummary",
    "symptomLogs"
];

const MOOD_SCORE_TO_EMOJI = {
    1: "😣",
    2: "😐",
    3: "🙂",
    4: "😊",
    5: "🥰"
};

function normalizeIsoDate(rawDate) {
    if (!rawDate) return "";
    if (typeof rawDate === "string") {
        const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
        return match ? match[1] : "";
    }
    if (typeof rawDate?.toDate === "function") {
        const d = rawDate.toDate();
        return getTodayISO(d);
    }
    if (typeof rawDate?.seconds === "number") {
        return getTodayISO(new Date(rawDate.seconds * 1000));
    }
    return "";
}

function mapLegacyTaskCategory(rawCategory) {
    const c = String(rawCategory || "").trim();
    if (!c) return "Personal";
    const lower = c.toLowerCase();
    if (lower === "appointment") return "Appointment";
    if (lower === "health") return "Health";
    if (lower === "baby") return "Family";
    if (lower === "home") return "Home";
    if (lower === "reminder") return "Personal";
    return c;
}

function mapLegacyWishCategory(rawCategory) {
    const c = String(rawCategory || "").trim();
    if (!c) return "Pantry";
    const lower = c.toLowerCase();
    if (lower === "food") return "Pantry";
    if (lower === "baby care" || lower === "nursery" || lower === "hospital bag") return "Baby & Kids";
    if (lower === "health" || lower === "postpartum") return "Health";
    return c;
}

async function safeGetLegacyDocs(uid, subcolName) {
    try {
        const snap = await getDocs(collection(db, "users", uid, subcolName));
        const out = [];
        snap.forEach((docSnap) => {
            out.push({ id: docSnap.id, ...docSnap.data() });
        });
        return out;
    } catch (err) {
        console.warn(`Legacy subcollection ${subcolName} read skipped:`, err?.message || err);
        return [];
    }
}

async function buildExistingKeySet(householdId, uid, colName) {
    const keys = new Set();
    try {
        const snap = await getDocs(householdCol(householdId, colName));
        snap.forEach((d) => {
            const data = d.data() || {};
            if (data.legacyKey) keys.add(String(data.legacyKey));
        });
    } catch (_) {
        // Ignore read error on empty/restricted collection
    }

    if (uid && (colName === "notes" || colName === "finance")) {
        try {
            const pSnap = await getDocs(privateCol(uid, colName));
            pSnap.forEach((d) => {
                const data = d.data() || {};
                if (data.legacyKey) keys.add(String(data.legacyKey));
            });
        } catch (_) {
            // Ignore private read error
        }
    }
    return keys;
}

function isRecipeTodo(todo) {
    const cat = String(todo?.category || "").toLowerCase();
    const txt = String(todo?.text || todo?.title || "");
    return cat === "recipes" || cat === "recipe" || /^recipe\s*:/i.test(txt.trim());
}

/**
 * Runs a non-destructive migration of legacy PreggyJourney data under users/{uid}/...
 * into the active NestKnot household & user collections.
 */
export async function runLegacyDataImport({ onProgress = null } = {}) {
    if (!state.user || state.user.isAnonymous) {
        throw new Error("Please sign in with your Google account first so your old user ID data can be read.");
    }
    if (!state.householdId || !state.userId) {
        throw new Error("No active household found. Please reload and try again.");
    }

    const uid = state.userId;
    const hhId = state.householdId;
    const targetProfileId = (state.activeProfileId && state.activeProfileId !== "all")
        ? state.activeProfileId
        : (state.profiles[0]?.id || "all");

    const counts = {
        tasks: 0,
        appointments: 0,
        recipes: 0,
        wishes: 0,
        notes: 0,
        mealPlans: 0,
        healthLogs: 0,
        favoriteNames: 0,
        skippedDuplicates: 0
    };

    const report = (label) => {
        if (typeof onProgress === "function") onProgress(label, counts);
    };

    report("Reading old collections...");

    const [
        legacyTodos,
        legacyWishes,
        legacyReflections,
        legacyFavNames,
        legacyMealPlans,
        legacyMealOptions,
        legacyMealNutrients,
        legacyWellness,
        legacySupplements,
        legacyCalmSummary
    ] = await Promise.all([
        safeGetLegacyDocs(uid, "todos"),
        safeGetLegacyDocs(uid, "wishes"),
        safeGetLegacyDocs(uid, "reflections"),
        safeGetLegacyDocs(uid, "favoriteNames"),
        safeGetLegacyDocs(uid, "mealPlans"),
        safeGetLegacyDocs(uid, "mealOptions"),
        safeGetLegacyDocs(uid, "mealNutrients"),
        safeGetLegacyDocs(uid, "wellness"),
        safeGetLegacyDocs(uid, "supplements"),
        safeGetLegacyDocs(uid, "calmSummary")
    ]);

    const existingTaskKeys = await buildExistingKeySet(hhId, uid, "tasks");
    const existingRecipeKeys = await buildExistingKeySet(hhId, uid, "recipes");
    const existingGroceryKeys = await buildExistingKeySet(hhId, uid, "groceries");
    const existingPantryKeys = await buildExistingKeySet(hhId, uid, "pantry");
    const existingNoteKeys = await buildExistingKeySet(hhId, uid, "notes");
    const existingGoalKeys = await buildExistingKeySet(hhId, uid, "goals");

    // 1. Migrate legacy todos (Appointments, Regular Tasks & Recipes)
    report("Importing tasks, appointments & recipes...");
    for (const todo of legacyTodos) {
        const key = `todo:${todo.id}`;
        const rawText = String(todo.text || todo.title || "").trim();
        if (!rawText) continue;

        if (isRecipeTodo(todo)) {
            if (existingRecipeKeys.has(key)) {
                counts.skippedDuplicates++;
                continue;
            }
            const cleanTitle = rawText
                .replace(/^recipe\s*:\s*/i, "")
                .split("\n")[0]
                .trim() || "Saved Recipe";
            const stepsPart = rawText.includes("\n")
                ? rawText.slice(rawText.indexOf("\n")).trim()
                : "";

            await addDoc(householdCol(hhId, "recipes"), {
                title: cleanTitle,
                mealType: "Dinner",
                prepTime: "",
                calories: "",
                ingredients: "",
                instructions: stepsPart || cleanTitle,
                legacyKey: key,
                createdBy: uid,
                createdAt: serverTimestamp()
            });
            existingRecipeKeys.add(key);
            counts.recipes++;
            continue;
        }

        if (existingTaskKeys.has(key)) {
            counts.skippedDuplicates++;
            continue;
        }

        const isAppt = String(todo.category || "").toLowerCase() === "appointment" || Boolean(todo.appointment);
        const appt = todo.appointment || null;
        const normalizedAppt = isAppt
            ? {
                fname: String(appt?.fname || "").trim(),
                lname: String(appt?.lname || "").trim(),
                clinic: String(appt?.clinic || "").trim(),
                address: String(appt?.address || "").trim(),
                phone: String(appt?.phone || appt?.contact || "").trim(),
                contact: String(appt?.phone || appt?.contact || "").trim(),
                email: String(appt?.email || "").trim(),
                type: String(appt?.type || "").trim(),
                customType: String(appt?.customType || "").trim(),
                prepNotes: String(appt?.prepNotes || "").trim()
            }
            : null;

        await addDoc(householdCol(hhId, "tasks"), {
            title: rawText,
            date: normalizeIsoDate(todo.date),
            time: String(todo.time || "").trim(),
            category: isAppt ? "Appointment" : mapLegacyTaskCategory(todo.category),
            priority: "medium",
            location: normalizedAppt?.address || "",
            profileId: targetProfileId,
            completed: Boolean(todo.completed),
            subtasks: [],
            appointment: normalizedAppt,
            legacyKey: key,
            createdBy: uid,
            createdAt: serverTimestamp()
        });
        existingTaskKeys.add(key);
        if (isAppt) counts.appointments++;
        else counts.tasks++;
    }

    // 2. Migrate legacy wishes (Shopping / Pantry / Expiring Food)
    report("Importing wishes & pantry items...");
    for (const wish of legacyWishes) {
        const key = `wish:${wish.id}`;
        const name = String(wish.item || wish.name || wish.title || "").trim();
        if (!name) continue;

        const qty = Math.max(1, Number(wish.quantity) || 1);
        const purchased = Math.max(0, Math.min(qty, Number(wish.purchasedCount) || 0));
        const isFood = String(wish.category || "").toLowerCase() === "food" || Boolean(wish.foodDetails);
        const expiryIso = normalizeIsoDate(wish.foodDetails?.expiry || wish.expiry);

        if (isFood && expiryIso) {
            if (existingPantryKeys.has(key)) {
                counts.skippedDuplicates++;
                continue;
            }
            await addDoc(householdCol(hhId, "pantry"), {
                name,
                category: wish.foodDetails?.type || "Pantry",
                quantity: qty,
                expiryDate: expiryIso,
                legacyKey: key,
                createdBy: uid,
                createdAt: serverTimestamp()
            });
            existingPantryKeys.add(key);
            counts.wishes++;
        } else {
            if (existingGroceryKeys.has(key)) {
                counts.skippedDuplicates++;
                continue;
            }
            const metaNotes = [
                wish.price ? `Est. $${wish.price}` : "",
                wish.link ? `Link: ${wish.link}` : ""
            ].filter(Boolean).join(" • ");

            await addDoc(householdCol(hhId, "groceries"), {
                name: metaNotes ? `${name} (${metaNotes})` : name,
                category: mapLegacyWishCategory(wish.category),
                quantity: qty,
                checked: purchased >= qty,
                legacyKey: key,
                createdBy: uid,
                createdAt: serverTimestamp()
            });
            existingGroceryKeys.add(key);
            counts.wishes++;
        }
    }

    // 3. Migrate legacy reflections -> Notes & Timeline
    report("Importing reflections & notes...");
    const validColors = new Set(["pink", "teal", "yellow", "lavender", "sky"]);
    for (const note of legacyReflections) {
        const key = `reflection:${note.id}`;
        if (existingNoteKeys.has(key)) {
            counts.skippedDuplicates++;
            continue;
        }
        const title = String(note.title || "Reflection Note").trim();
        const bodyParts = [String(note.content || "").trim()];
        if (note.imageUrl) {
            bodyParts.push(`\nPhoto Link: ${String(note.imageUrl).trim()}`);
        }
        const content = bodyParts.filter(Boolean).join("\n");
        if (!content) continue;

        const color = validColors.has(note.color) ? note.color : "lavender";
        await addDoc(householdCol(hhId, "notes"), {
            title,
            content,
            noteType: "note",
            color,
            isPrivate: false,
            isVault: false,
            profileId: targetProfileId,
            legacyKey: key,
            createdBy: uid,
            createdAt: serverTimestamp()
        });
        existingNoteKeys.add(key);
        counts.notes++;
    }

    // 4. Migrate legacy favoriteNames -> Goals / Name Ideas
    report("Importing favorite names...");
    for (const fav of legacyFavNames) {
        const key = `favname:${fav.id}`;
        if (existingGoalKeys.has(key)) {
            counts.skippedDuplicates++;
            continue;
        }
        const favName = String(fav.name || fav.id || "").trim();
        if (!favName) continue;
        const details = [fav.origin, fav.meaning].filter(Boolean).join(" — ");

        await addDoc(householdCol(hhId, "goals"), {
            kind: "idea",
            title: details ? `Name Idea: ${favName} (${details})` : `Name Idea: ${favName}`,
            category: "Family",
            progress: 0,
            completed: false,
            profileId: targetProfileId,
            legacyKey: key,
            createdBy: uid,
            createdAt: serverTimestamp()
        });
        existingGoalKeys.add(key);
        counts.favoriteNames++;
    }

    // 5. Migrate legacy weekly mealPlans -> households/{hhId}/mealPlans/{weekId}
    report("Importing meal plans...");
    for (const mp of legacyMealPlans) {
        const weekId = /^\d{4}-\d{2}-\d{2}$/.test(mp.id) ? mp.id : getWeekId(new Date());
        const slots = ["breakfast", "lunch", "snackAM", "snackPM", "dinner"];
        const weekDayKeys = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
        const payload = {
            weekId,
            legacyKey: `mealPlan:${mp.id}`,
            updatedBy: uid,
            updatedAt: serverTimestamp()
        };
        let hasMeal = false;

        slots.forEach((slot) => {
            const slotObj = mp[slot];
            if (slotObj && typeof slotObj === "object") {
                const cleaned = {};
                weekDayKeys.forEach((dk) => {
                    if (slotObj[dk]) {
                        cleaned[dk] = String(slotObj[dk]);
                        hasMeal = true;
                    }
                });
                if (Object.keys(cleaned).length > 0) {
                    payload[slot] = cleaned;
                }
            }
        });

        if (hasMeal) {
            await setDoc(householdDocRef(hhId, "mealPlans", weekId), payload, { merge: true });
            counts.mealPlans++;
        }
    }

    // 6. Migrate legacy wellness logs, daily pregnancy dates & calmSummary -> healthLogs
    report("Importing wellness & health logs...");
    const dailyDoc = legacyWellness.find((w) => w.id === "daily") || null;
    const weeklyDocs = legacyWellness.filter((w) => w.id !== "daily");

    for (const wDoc of weeklyDocs) {
        const docId = `${targetProfileId === "all" ? "default" : targetProfileId}_${wDoc.id}`;
        const existingSnap = await getDoc(householdDocRef(hhId, "healthLogs", docId));
        if (existingSnap.exists() && existingSnap.data()?.legacyKey === `wellness:${wDoc.id}`) {
            counts.skippedDuplicates++;
            continue;
        }

        const logPayload = {
            profileId: targetProfileId === "all" ? (state.profiles[0]?.id || "default") : targetProfileId,
            weekId: wDoc.id,
            waterGoal: Number(wDoc.waterGoal) || 8,
            weeklyLog: wDoc.weeklyLog || {},
            sleep: wDoc.sleep || {},
            dailySupplements: wDoc.dailySupplements || {},
            legacyKey: `wellness:${wDoc.id}`,
            updatedBy: uid,
            updatedAt: serverTimestamp()
        };

        if (dailyDoc?.pregnancyStartDate) {
            logPayload.pregnancyStartDate = dailyDoc.pregnancyStartDate;
        }
        if (dailyDoc?.pregnancyEndDate) {
            logPayload.pregnancyEndDate = dailyDoc.pregnancyEndDate;
        }

        await setDoc(householdDocRef(hhId, "healthLogs", docId), logPayload, { merge: true });
        counts.healthLogs++;
    }

    // Merge any calmSummary entries into matching weekly healthLogs
    for (const cs of legacyCalmSummary) {
        const dateIso = normalizeIsoDate(cs.date) || (/^\d{4}-\d{2}-\d{2}$/.test(cs.id) ? cs.id : "");
        if (!dateIso) continue;
        const dObj = new Date(`${dateIso}T12:00:00`);
        const weekId = getWeekId(dObj);
        const dayKey = getDayKey(dObj);
        const docId = `${targetProfileId === "all" ? "default" : targetProfileId}_${weekId}`;
        const existingSnap = await getDoc(householdDocRef(hhId, "healthLogs", docId));
        const prev = existingSnap.exists() ? existingSnap.data() : {};
        const prevDay = (prev.weeklyLog || {})[dayKey] || {};

        const moodsArr = Array.isArray(cs.moods) ? cs.moods : [];
        const avgMoodVal = moodsArr.length > 0
            ? Math.round(moodsArr.reduce((a, b) => a + Number(b || 3), 0) / moodsArr.length)
            : null;
        const mappedMood = avgMoodVal ? (MOOD_SCORE_TO_EMOJI[avgMoodVal] || prevDay.mood || "🙂") : (prevDay.mood || "🙂");

        const totalCalmMin = (Number(cs.breathingMinutes) || 0)
            + (Number(cs.stretchMinutes) || 0)
            + (Number(cs.meditationMinutes) || 0)
            + (Number(cs.movementMinutes) || 0);

        await setDoc(householdDocRef(hhId, "healthLogs", docId), {
            profileId: targetProfileId === "all" ? (state.profiles[0]?.id || "default") : targetProfileId,
            weekId,
            weeklyLog: {
                ...(prev.weeklyLog || {}),
                [dayKey]: {
                    ...prevDay,
                    mood: mappedMood,
                    calmMinutes: Math.max(Number(prevDay.calmMinutes) || 0, totalCalmMin)
                }
            },
            updatedAt: serverTimestamp()
        }, { merge: true });
    }

    // Preserve custom meal options / supplements / nutrients in household extras if present
    if (legacyMealOptions.length > 0 || legacySupplements.length > 0 || legacyMealNutrients.length > 0) {
        await setDoc(householdDocRef(hhId, "extras", "legacy_catalog_v1"), {
            moduleType: "legacy_backup",
            mealOptions: legacyMealOptions,
            mealNutrients: legacyMealNutrients,
            supplements: legacySupplements,
            importedBy: uid,
            updatedAt: serverTimestamp()
        }, { merge: true });
    }

    report("Import complete!");
    return counts;
}