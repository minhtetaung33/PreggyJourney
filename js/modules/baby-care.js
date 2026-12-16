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

import { estimateMealNutrition } from "../data-catalog.js";

import {
    state,
    getProfileById,
    setActiveProfile,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatWeekRange,
    formatDateShort,
    formatTime12h,
    escapeHtml,
    canEditModule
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
    renderProductIcon
} from "../avatars.js";

import {
    BREAST_MILK_CATEGORY,
    BREAST_MILK_STORAGE_OPTIONS,
    DIAPER_TYPES,
    DIAPER_TEXTURES,
    DIAPER_COLORS,
    POTTY_OUTCOMES,
    TOP_9_ALLERGENS,
    resolveProfileTrackers,
    hasBabyCareEnabled,
    ozToMl,
    mlToOz,
    formatMilkVolume,
    getDailyMilkTargetOz,
    computeBabyFeedsNutrition,
    computeNextNapEstimate,
    computeBreastMilkExpiry,
    formatBreastMilkTitle,
    evaluateMilkCombineBatch,
    splitMilkIntoBags
} from "../life-stage.js";

const DAYS_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_LABELS = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };

let babyWeekDate = new Date();
let selectedDayOverride = null;
let activeFeedTab = "bottle";
let volumeUnit = "oz";
let bottleMilkKind = "Breast Milk";
let bottleOzDraft = 4;
let pumpSideMode = "Double";
let pumpStorageDest = "Fridge";
let pumpAutoInventory = true;
let pumpOzDraft = 4;
let diaperTextureDraft = "";
let diaperColorDraft = "";
let diaperCreamDraft = false;

let nursingInterval = null;
let nursingRunning = false;
let nursingActiveSide = "Left";
let nursingLeftSec = 0;
let nursingRightSec = 0;

let pumpInterval = null;
let pumpRunning = false;
let pumpElapsedSec = 0;

let napInterval = null;
let napRunning = false;
let napElapsedSec = 0;
let napStartedAtIso = "";

function fmtMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function formatAgoLabel(isoStr) {
    if (!isoStr) return "";
    const ms = Date.now() - Date.parse(isoStr);
    if (Number.isNaN(ms) || ms < 0) return "just now";
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs < 24) return rem > 0 ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

export function cleanupBabyCareTimers() {
    if (nursingInterval) {
        clearInterval(nursingInterval);
        nursingInterval = null;
        nursingRunning = false;
    }
    if (pumpInterval) {
        clearInterval(pumpInterval);
        pumpInterval = null;
        pumpRunning = false;
    }
    if (napInterval) {
        clearInterval(napInterval);
        napInterval = null;
        napRunning = false;
    }
}

function getSelectedDayKey() {
    if (selectedDayOverride && DAYS_ORDER.includes(selectedDayOverride)) {
        return selectedDayOverride;
    }
    const viewingWeekId = getWeekId(babyWeekDate);
    const currentWeekId = getWeekId(new Date());
    return viewingWeekId === currentWeekId ? getDayKey(new Date()) : "monday";
}

function getBabyCareProfiles() {
    return (state.profiles || []).filter((p) => hasBabyCareEnabled(p));
}

function resolveFocusedBabyProfile() {
    const enabledProfiles = getBabyCareProfiles();
    if (state.activeProfileId && state.activeProfileId !== "all") {
        const active = getProfileById(state.activeProfileId);
        if (active && hasBabyCareEnabled(active)) return active;
    }
    return enabledProfiles[0] || null;
}

function getHealthDocMeta(profile, dateObj = babyWeekDate) {
    const profileId = profile?.id || "default";
    const weekId = getWeekId(dateObj);
    const docId = `${profileId}_${weekId}`;
    const data = state.healthLogs[docId] || {};
    return { profileId, weekId, docId, data };
}

async function saveBabyHealthPatch(profile, patch, dateObj = babyWeekDate) {
    if (!profile || !state.householdId || !state.userId) return;
    const { profileId, weekId, docId, data: existing } = getHealthDocMeta(profile, dateObj);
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
        ...patch,
        updatedAt: serverTimestamp()
    }, { merge: true });
}

export function getBreastMilkStashItems() {
    return (state.pantry || [])
        .filter((item) => item.category === BREAST_MILK_CATEGORY || item.isBreastMilk)
        .map((item) => {
            const pIso = item.pumpedAt || (item.boughtDate ? `${item.boughtDate}T12:00:00` : new Date().toISOString());
            const exp = computeBreastMilkExpiry(pIso, item.storage || "Fridge", item.milkState || "fresh", item.thawedAt || "");
            const volOz = Number(item.volumeOz) || Number(item.quantity) || 0;
            return { ...item, _pumpedAt: pIso, _volOz: Math.round(volOz * 10) / 10, _exp: exp };
        })
        .sort((a, b) => {
            if (a._exp.isExpired !== b._exp.isExpired) return Number(a._exp.isExpired) - Number(b._exp.isExpired);
            if ((a.milkState === "thawed") !== (b.milkState === "thawed")) return a.milkState === "thawed" ? -1 : 1;
            return (a._pumpedAt || "").localeCompare(b._pumpedAt || "");
        });
}

export function openCombineBreastMilkModal({ preferredUnit = "oz" } = {}) {
    const stash = getBreastMilkStashItems();
    const eligible = stash.filter((item) => !item._exp.isExpired && item.milkState !== "thawed" && item.storage !== "Freezer");

    if (eligible.length < 2) {
        openModal("✨ Combine Breast Milk Batches", `
            <div class="text-center space-y-4 py-3">
                <div class="flex justify-center">${renderProductIcon("baby", { size: "lg" })}</div>
                <div class="space-y-1.5">
                    <h3 class="font-display font-extrabold text-base">Need 2+ Chilled Fresh Batches</h3>
                    <p class="text-xs muted-text leading-relaxed">
                        You currently have <strong>${eligible.length}</strong> eligible chilled batch${eligible.length === 1 ? "" : "es"} in Food Inventory.
                        Per CDC rules, only fresh, non-expired Fridge or Counter milk can be combined (thawed or frozen batches are kept separate).
                    </p>
                </div>
                <button type="button" id="combine-close-only" class="btn-primary px-6 py-2.5 rounded-full text-xs font-bold">Got It</button>
            </div>
        `, {
            maxWidth: "max-w-md",
            onMount: (bodyEl) => {
                bodyEl.querySelector("#combine-close-only")?.addEventListener("click", closeModal);
            }
        });
        return;
    }

    const selectedIds = new Set(eligible.slice(0, Math.min(3, eligible.length)).map((x) => x.id));
    let destMode = "fridge";
    let bagSizeOz = 4;

    const renderBody = (bodyEl) => {
        const pickedItems = eligible.filter((x) => selectedIds.has(x.id));
        const evalRes = evaluateMilkCombineBatch(pickedItems);
        const bagsPreview = evalRes.valid && destMode === "split-freezer"
            ? splitMilkIntoBags(evalRes.totalOz, bagSizeOz)
            : [];

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <div class="subtle-card p-3 text-xs space-y-1 border-l-4 border-sky-400">
                    <p class="font-extrabold">🛡️ CDC / ABM Safe Combining Rules</p>
                    <p class="muted-text">• Chill freshly pumped warm milk before pouring into older cold milk.<br>• Combined batch always inherits the <strong>oldest pump date &amp; time</strong> (4-day fridge / 6-mo freezer).</p>
                </div>

                <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-1">
                    ${eligible.map((item) => {
                        const checked = selectedIds.has(item.id);
                        const dtStr = new Date(item._pumpedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
                        return `
                            <label class="subtle-card px-3 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer ${checked ? "ring-1 ring-pink-400/65" : ""}">
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <input type="checkbox" class="app-checkbox combine-pick-cb" value="${escapeHtml(item.id)}" ${checked ? "checked" : ""}>
                                    ${renderProductIcon("baby", { size: "sm" })}
                                    <div class="min-w-0">
                                        <p class="text-xs font-bold truncate">${escapeHtml(item.name)}</p>
                                        <p class="text-[10.5px] muted-text">${escapeHtml(dtStr)} • ${escapeHtml(item.storage || "Fridge")} • ⏳ ${escapeHtml(item._exp.countdownLabel)}</p>
                                    </div>
                                </div>
                                <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(formatMilkVolume(item._volOz, preferredUnit))}</span>
                            </label>
                        `;
                    }).join("")}
                </div>

                ${evalRes.valid ? `
                    <div class="liquid-gold-summary p-3.5 rounded-2xl space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-xs font-extrabold">✨ Combined Total (${pickedItems.length} batches)</span>
                            <span class="font-display text-lg font-extrabold text-amber-600 dark:text-amber-300">${evalRes.totalOz} oz <span class="text-xs font-semibold muted-text">(${ozToMl(evalRes.totalOz)} mL)</span></span>
                        </div>
                        <p class="text-[11px] font-semibold">
                            🕒 Oldest Milk Date (Inherited): <strong>${escapeHtml(evalRes.oldestLabel)}</strong>
                        </p>
                        ${evalRes.needsCoolFirstWarning ? `
                            <div class="p-2 rounded-xl bg-amber-500/18 border border-amber-400/45 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                                ❄️ Cool-First Tip: At least one selected batch was pumped under 2 hours ago—make sure it is chilled in the fridge before mixing into colder milk!
                            </div>
                        ` : ""}
                    </div>

                    <div class="space-y-2">
                        <p class="text-xs font-extrabold muted-text">Choose Destination</p>
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button type="button" data-comb-dest="fridge" class="subtle-card p-2.5 text-left ${destMode === "fridge" ? "ring-2 ring-sky-400 bg-sky-500/15" : ""}">
                                <p class="text-xs font-extrabold">❄️ Fridge Pitcher</p>
                                <p class="text-[10px] muted-text mt-0.5">1 container • Exp ${escapeHtml(formatDateShort(evalRes.fridgeExpiry.expiryDate))}</p>
                            </button>
                            <button type="button" data-comb-dest="freezer" class="subtle-card p-2.5 text-left ${destMode === "freezer" ? "ring-2 ring-indigo-400 bg-indigo-500/15" : ""}">
                                <p class="text-xs font-extrabold">🧊 1 Freezer Bag</p>
                                <p class="text-[10px] muted-text mt-0.5">Best by ${escapeHtml(formatDateShort(evalRes.freezerExpiry.expiryDate))}</p>
                            </button>
                            <button type="button" data-comb-dest="split-freezer" class="subtle-card p-2.5 text-left ${destMode === "split-freezer" ? "ring-2 ring-pink-400 bg-pink-500/15" : ""}">
                                <p class="text-xs font-extrabold">🧊✨ Split Into Bags</p>
                                <p class="text-[10px] muted-text mt-0.5">Zero-waste portions!</p>
                            </button>
                        </div>

                        ${destMode === "split-freezer" ? `
                            <div class="subtle-card p-3 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <span class="text-[11px] font-bold muted-text">Bag Size (oz each):</span>
                                    <div class="flex flex-wrap gap-1.5">
                                        ${[2, 3, 4, 5, 6].map((sz) => `
                                            <button type="button" data-bag-size="${sz}" class="duration-chip-btn ${bagSizeOz === sz ? "active" : ""}">${sz} oz</button>
                                        `).join("")}
                                    </div>
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span class="text-[10.5px] font-bold muted-text">Will create ${bagsPreview.length} freezer bag${bagsPreview.length === 1 ? "" : "s"}:</span>
                                    ${bagsPreview.map((oz, i) => `
                                        <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-500/18 text-indigo-700 dark:text-indigo-200 border border-indigo-400/40">
                                            🧊 Bag ${i + 1}: ${oz} oz
                                        </span>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}
                    </div>
                ` : `
                    <div class="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/45 text-xs font-bold text-rose-600 dark:text-rose-300">
                        ⚠️ ${escapeHtml(evalRes.reason)}
                    </div>
                `}

                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="combine-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="button" id="combine-confirm-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm" ${evalRes.valid ? "" : "disabled"}>
                        ${destMode === "split-freezer" ? `Create ${bagsPreview.length} Freezer Bags` : "Combine Batches ✨"}
                    </button>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll(".combine-pick-cb").forEach((cb) => {
            cb.addEventListener("change", () => {
                if (cb.checked) selectedIds.add(cb.value);
                else selectedIds.delete(cb.value);
                renderBody(bodyEl);
            });
        });

        bodyEl.querySelectorAll("[data-comb-dest]").forEach((btn) => {
            btn.addEventListener("click", () => {
                destMode = btn.dataset.combDest;
                renderBody(bodyEl);
            });
        });

        bodyEl.querySelectorAll("[data-bag-size]").forEach((btn) => {
            btn.addEventListener("click", () => {
                bagSizeOz = Number(btn.dataset.bagSize) || 4;
                renderBody(bodyEl);
            });
        });

        bodyEl.querySelector("#combine-cancel-btn")?.addEventListener("click", closeModal);

        bodyEl.querySelector("#combine-confirm-btn")?.addEventListener("click", async (e) => {
            if (!evalRes.valid || !state.householdId) return;
            const sourceLogLines = pickedItems
                .map((it) => `• ${new Date(it._pumpedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} (${it._volOz} oz)`)
                .join("\n");
            const profileId = pickedItems[0]?.profileId || "";
            const boughtDate = evalRes.oldestPumpedAt.slice(0, 10);

            if (destMode === "split-freezer") {
                const exp = evalRes.freezerExpiry;
                await Promise.all(bagsPreview.map((bagOz, idx) => {
                    const title = formatBreastMilkTitle({
                        pumpedAtIso: evalRes.oldestPumpedAt,
                        volumeOz: bagOz,
                        unit: preferredUnit,
                        bagIndex: idx + 1,
                        bagTotal: bagsPreview.length
                    });
                    return addDoc(householdCol(state.householdId, "pantry"), {
                        name: title,
                        category: BREAST_MILK_CATEGORY,
                        isBreastMilk: true,
                        storage: "Freezer",
                        milkState: "frozen",
                        quantity: 1,
                        unit: "bag",
                        volumeOz: bagOz,
                        volumeUnit: preferredUnit,
                        pumpedAt: evalRes.oldestPumpedAt,
                        boughtDate,
                        expiryDate: exp.expiryDate,
                        expiryIso: exp.expiryIso,
                        profileId,
                        productIcon: "baby",
                        notes: `Split from ${pickedItems.length} combined batches (${evalRes.totalOz} oz total):\n${sourceLogLines}`,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }));
            } else {
                const isFreezer = destMode === "freezer";
                const exp = isFreezer ? evalRes.freezerExpiry : evalRes.fridgeExpiry;
                const title = formatBreastMilkTitle({
                    pumpedAtIso: evalRes.oldestPumpedAt,
                    volumeOz: evalRes.totalOz,
                    unit: preferredUnit,
                    batchCount: pickedItems.length
                });
                await addDoc(householdCol(state.householdId, "pantry"), {
                    name: title,
                    category: BREAST_MILK_CATEGORY,
                    isBreastMilk: true,
                    storage: isFreezer ? "Freezer" : "Fridge",
                    milkState: isFreezer ? "frozen" : "fresh",
                    quantity: 1,
                    unit: isFreezer ? "bag" : "pitcher",
                    volumeOz: evalRes.totalOz,
                    volumeUnit: preferredUnit,
                    pumpedAt: evalRes.oldestPumpedAt,
                    boughtDate,
                    expiryDate: exp.expiryDate,
                    expiryIso: exp.expiryIso,
                    profileId,
                    productIcon: "baby",
                    notes: `Combined ${pickedItems.length} sessions (oldest date inherited):\n${sourceLogLines}`,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
            }

            await Promise.all(
                pickedItems.map((it) => deleteDoc(householdDocRef(state.householdId, "pantry", it.id)))
            );

            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            closeModal();
            showToast(
                destMode === "split-freezer"
                    ? `Split ${evalRes.totalOz} oz into ${bagsPreview.length} labeled freezer bags!`
                    : `Combined ${pickedItems.length} batches (${evalRes.totalOz} oz) safely!`,
                "success"
            );
        });
    };

    openModal("✨ Combine & Split Liquid Gold", `<div id="combine-milk-mount"></div>`, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => renderBody(bodyEl.querySelector("#combine-milk-mount") || bodyEl)
    });
}

function openUseFromStashModal(profile, dayKey, logData) {
    const stash = getBreastMilkStashItems().filter((it) => !it._exp.isExpired);
    if (stash.length === 0) {
        showToast("No fresh or frozen breast milk batches in Food Inventory yet.", "info");
        return;
    }

    let pickedId = stash[0].id;
    let useOz = Math.min(stash[0]._volOz, 4);

    const renderBody = (bodyEl) => {
        const picked = stash.find((x) => x.id === pickedId) || stash[0];
        bodyEl.innerHTML = `
            <div class="space-y-4">
                <p class="text-xs muted-text">Batches are sorted <strong>FIFO (Use First)</strong>—thawed &amp; oldest milk appear at the top.</p>
                <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-1">
                    ${stash.map((it, idx) => `
                        <button type="button" data-stash-pick="${escapeHtml(it.id)}" class="subtle-card w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 ${it.id === picked.id ? "ring-2 ring-pink-400" : ""}">
                            <div class="flex items-center gap-2.5 min-w-0">
                                ${renderProductIcon("baby", { size: "sm" })}
                                <div class="min-w-0">
                                    <p class="text-xs font-bold truncate">
                                        ${idx === 0 ? "⭐ " : ""}${escapeHtml(it.name)}
                                    </p>
                                    <p class="text-[10.5px] muted-text">
                                        ${escapeHtml(it.storage || "Fridge")}${it.milkState === "thawed" ? " • Thawed" : ""} • ⏳ ${escapeHtml(it._exp.countdownLabel)}
                                    </p>
                                </div>
                            </div>
                            <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(formatMilkVolume(it._volOz, volumeUnit))}</span>
                        </button>
                    `).join("")}
                </div>

                <div class="subtle-card p-3.5 space-y-2">
                    <div class="flex items-center justify-between text-xs font-bold">
                        <span>Amount to Feed ${escapeHtml(profile.name)} (oz)</span>
                        <span class="text-pink-500">Available: ${picked._volOz} oz</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <input type="number" step="0.5" min="0.5" max="${picked._volOz}" id="stash-use-oz-inp" value="${useOz}" class="app-input flex-1 px-3 py-2 rounded-2xl text-sm font-bold">
                        <button type="button" id="stash-use-all-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">Use All (${picked._volOz} oz)</button>
                    </div>
                    <p class="text-[10.5px] muted-text">If you use part of a batch, the remaining oz stays updated in Food Inventory automatically.</p>
                </div>

                <div class="flex gap-2.5">
                    <button type="button" id="stash-cancel-btn" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="button" id="stash-feed-confirm-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm">🍼 Feed &amp; Deduct</button>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-stash-pick]").forEach((btn) => {
            btn.addEventListener("click", () => {
                pickedId = btn.dataset.stashPick;
                const found = stash.find((x) => x.id === pickedId);
                if (found) useOz = found._volOz;
                renderBody(bodyEl);
            });
        });

        const ozInp = bodyEl.querySelector("#stash-use-oz-inp");
        ozInp?.addEventListener("input", () => {
            useOz = Math.max(0.5, Math.min(picked._volOz, parseFloat(ozInp.value) || 0.5));
        });

        bodyEl.querySelector("#stash-use-all-btn")?.addEventListener("click", () => {
            useOz = picked._volOz;
            if (ozInp) ozInp.value = String(picked._volOz);
        });

        bodyEl.querySelector("#stash-cancel-btn")?.addEventListener("click", closeModal);

        bodyEl.querySelector("#stash-feed-confirm-btn")?.addEventListener("click", async (e) => {
            const finalOz = Math.round(Math.max(0.5, Math.min(picked._volOz, parseFloat(ozInp?.value) || useOz)) * 10) / 10;
            const remaining = Math.round((picked._volOz - finalOz) * 10) / 10;

            await logBabyFeedEntry(profile, dayKey, logData, {
                feedType: "bottle",
                milkKind: "Breast Milk (Stash)",
                volumeOz: finalOz,
                notes: `From Liquid Gold Stash (${picked.storage || "Fridge"})`
            });

            if (remaining <= 0.1) {
                await deleteDoc(householdDocRef(state.householdId, "pantry", picked.id));
            } else {
                await updateDoc(householdDocRef(state.householdId, "pantry", picked.id), {
                    volumeOz: remaining,
                    name: formatBreastMilkTitle({ pumpedAtIso: picked._pumpedAt, volumeOz: remaining, unit: picked.volumeUnit || volumeUnit }),
                    updatedAt: serverTimestamp()
                });
            }

            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            closeModal();
            showToast(
                remaining <= 0.1
                    ? `Fed ${finalOz} oz & cleared empty batch from Food Inventory!`
                    : `Fed ${finalOz} oz — ${remaining} oz left in Food Inventory!`,
                "success"
            );
        });
    };

    openModal("🍼 Feed from Liquid Gold Stash", `<div id="use-stash-mount"></div>`, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => renderBody(bodyEl.querySelector("#use-stash-mount") || bodyEl)
    });
}

async function logBabyFeedEntry(profile, dayKey, logData, entry) {
    const prevFeeds = logData.babyFeeds || {};
    const dayFeeds = [...(prevFeeds[dayKey] || [])];
    const nowIso = new Date().toISOString();
    const timeLabel = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    const newItem = {
        id: `bf_${Date.now()}`,
        timeLabel,
        loggedAt: nowIso,
        ...entry
    };
    dayFeeds.push(newItem);

    const milkStats = computeBabyFeedsNutrition(dayFeeds);
    const weekly = { ...(logData.weeklyLog || {}) };
    const existingDay = weekly[dayKey] || {};

    const patch = {
        babyFeeds: { ...prevFeeds, [dayKey]: dayFeeds }
    };

    if (entry.feedType !== "pumping") {
        patch.weeklyLog = {
            ...weekly,
            [dayKey]: {
                ...existingDay,
                waterIntake: Math.max(Number(existingDay.waterIntake) || 0, milkStats.hydrationEquivalent)
            }
        };
    }

    await saveBabyHealthPatch(profile, patch);
    return newItem;
}

export function renderBabyCare(container, navigate, { animate = true } = {}) {
    if (!container) return;

    const enabledProfiles = getBabyCareProfiles();
    const profile = resolveFocusedBabyProfile();
    const canEdit = canEditModule("health");
    const boxAnim = animate ? "stagger-box" : "";

    if (!profile) {
        container.innerHTML = `
            <div class="space-y-6 ${animate ? "view-enter" : ""}">
                <section class="surface-card rounded-[30px] p-10 text-center space-y-4">
                    <div class="flex justify-center">${renderKawaiiIcon("baby-care", { size: "xl" })}</div>
                    <h1 class="font-display text-2xl font-extrabold">Baby &amp; Little Care Studio</h1>
                    <p class="text-sm muted-text max-w-md mx-auto">
                        Enable any Early Childhood tracker (<strong>Baby Feeding &amp; Milk Log</strong>, <strong>Diaper Tracking</strong>, <strong>Nap &amp; Sleep</strong>, <strong>Potty Training</strong>, or <strong>Top-9 Allergens</strong>) in <strong>People → Edit Profile</strong> to unlock this studio.
                    </p>
                    <button type="button" id="bc-goto-people-empty" class="btn-primary px-6 py-2.5 rounded-full text-sm font-bold">Open People &amp; Trackers →</button>
                </section>
            </div>
        `;
        container.querySelector("#bc-goto-people-empty")?.addEventListener("click", () => navigate("people"));
        return;
    }

    const trackerFlags = resolveProfileTrackers(profile);
    const stage = trackerFlags.stage;
    const { data: logData } = getHealthDocMeta(profile, babyWeekDate);
    const dayKey = getSelectedDayKey();

    const dayFeeds = (logData.babyFeeds || {})[dayKey] || [];
    const dayDiapers = (logData.diaperLogs || {})[dayKey] || [];
    const dayNaps = (logData.naps || {})[dayKey] || [];
    const dayPotty = (logData.pottyLogs || {})[dayKey] || [];
    const lastWakeHHMM = (logData.lastWakeTime || {})[dayKey] || "";

    const milkStats = computeBabyFeedsNutrition(dayFeeds);
    const dailyMilkGoalOz = getDailyMilkTargetOz(profile);
    const milkPct = Math.min(100, Math.round((milkStats.totalOz / Math.max(1, dailyMilkGoalOz)) * 100));

    const pumpedToday = dayFeeds.filter((f) => f.feedType === "pumping");
    const pumpedTodayOz = Math.round(pumpedToday.reduce((s, f) => s + (Number(f.volumeOz) || 0), 0) * 10) / 10;

    const nonPumpFeeds = dayFeeds.filter((f) => f.feedType !== "pumping");
    const lastFeed = nonPumpFeeds.length > 0 ? nonPumpFeeds[nonPumpFeeds.length - 1] : null;
    const lastNursing = nonPumpFeeds.slice().reverse().find((f) => f.feedType === "nursing");
    const lastDiaper = dayDiapers.length > 0 ? dayDiapers[dayDiapers.length - 1] : null;
    const wetCount = dayDiapers.filter((d) => d.type === "wet" || d.type === "both").length;
    const dirtyCount = dayDiapers.filter((d) => d.type === "dirty" || d.type === "both").length;
    const napTotalMins = dayNaps.reduce((s, n) => s + (Number(n.mins) || 0), 0);
    const napEstimate = computeNextNapEstimate(lastWakeHHMM, profile);

    const stashItems = getBreastMilkStashItems().filter((it) => !it._exp.isExpired);
    const fridgeOz = Math.round(stashItems.filter((x) => x.storage !== "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const freezerOz = Math.round(stashItems.filter((x) => x.storage === "Freezer").reduce((s, x) => s + x._volOz, 0) * 10) / 10;
    const eligibleCombineCount = stashItems.filter((x) => x.milkState !== "thawed" && x.storage !== "Freezer").length;

    const allergenWatch = profile.allergenWatch || {};
    const safeAllergens = TOP_9_ALLERGENS.filter((a) => allergenWatch[a.id] === "safe").length;
    const pottyWins = dayPotty.filter((p) => ["pee", "poop", "both"].includes(p.outcome)).length;

    const unifiedTimeline = [
        ...dayFeeds.map((f, idx) => ({
            kind: f.feedType === "pumping" ? "pump" : "feed",
            idx,
            icon: f.feedType === "pumping" ? "✨" : f.feedType === "nursing" ? "🤱" : "🍼",
            title: f.feedType === "pumping"
                ? `Pumped ${formatMilkVolume(f.volumeOz, volumeUnit)} (${f.side || "Double"}) → ${f.storage || "Fridge"}`
                : f.feedType === "nursing"
                    ? `Nursing ${f.durationMins}m (${f.side || "Both"})`
                    : `Bottle: ${formatMilkVolume(f.volumeOz, volumeUnit)} ${f.milkKind || "Milk"}`,
            sub: f.notes || "",
            timeLabel: f.timeLabel || "",
            loggedAt: f.loggedAt || ""
        })),
        ...dayDiapers.map((d, idx) => {
            const meta = DIAPER_TYPES.find((x) => x.id === d.type) || DIAPER_TYPES[0];
            const extras = [d.texture, d.color, d.creamApplied ? "🩹 Cream" : "", d.notes].filter(Boolean).join(" • ");
            return {
                kind: "diaper",
                idx,
                icon: meta.icon,
                title: `Diaper: ${meta.label}`,
                sub: extras,
                timeLabel: d.timeLabel || "",
                loggedAt: d.loggedAt || ""
            };
        }),
        ...dayNaps.map((n, idx) => ({
            kind: "nap",
            idx,
            icon: "🌙",
            title: `${n.label || "Nap"} • ${n.mins} min`,
            sub: n.startTime && n.endTime ? `${formatTime12h(n.startTime)} → ${formatTime12h(n.endTime)}` : "",
            timeLabel: n.endTime ? formatTime12h(n.endTime) : (n.timeLabel || ""),
            loggedAt: n.loggedAt || ""
        })),
        ...dayPotty.map((p, idx) => {
            const meta = POTTY_OUTCOMES.find((x) => x.id === p.outcome) || POTTY_OUTCOMES[0];
            return {
                kind: "potty",
                idx,
                icon: meta.icon,
                title: `Potty: ${meta.label}`,
                sub: p.notes || "",
                timeLabel: p.timeLabel || "",
                loggedAt: p.loggedAt || ""
            };
        })
    ].sort((a, b) => (b.loggedAt || "").localeCompare(a.loggedAt || ""));

    const quickVols = volumeUnit === "mL" ? [60, 90, 120, 150, 180, 240] : [2, 3, 4, 5, 6, 8];

    container.innerHTML = `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <section class="module-banner surface-card ${boxAnim} flex flex-col lg:flex-row lg:items-center justify-between gap-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(244,114,182,0.16), rgba(251,191,36,0.13), rgba(56,189,248,0.12));">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-12 h-12 rounded-2xl subtle-card flex items-center justify-center flex-shrink-0">
                        ${renderKawaiiIcon("baby-care", { size: "lg" })}
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold uppercase tracking-wider text-pink-600 dark:text-pink-300">
                            Feeding Studio • Liquid Gold Stash • Diapers &amp; SweetSpot Naps
                        </p>
                        <h1 class="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                            <span>Baby &amp; Little Care</span>
                            <span class="text-xs font-bold pl-1 pr-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1.5">
                                ${renderAnimatedAvatar(profile.avatar, { size: "xs", photoUrl: profile.photoUrl || "", name: profile.name, interactive: false })}
                                <span>${escapeHtml(profile.name)}</span>
                                ${stage.friendlyAge ? `<span class="opacity-75">• ${escapeHtml(stage.friendlyAge)}</span>` : ""}
                            </span>
                        </h1>
                        <p class="text-xs sm:text-sm muted-text mt-1">
                            Feeds sync automatically into <strong>Health Hub Nutrition &amp; Hydration</strong>, and pumped sessions auto-stock <strong>Food Inventory</strong>.
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <div class="subtle-card p-0.5 rounded-full inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                        <button type="button" data-bc-unit="oz" class="px-2.5 py-1 rounded-full ${volumeUnit === "oz" ? "btn-primary" : ""}">oz</button>
                        <button type="button" data-bc-unit="mL" class="px-2.5 py-1 rounded-full ${volumeUnit === "mL" ? "btn-primary" : ""}">mL</button>
                    </div>
                    <div class="flex items-center gap-1 subtle-card p-1 rounded-full">
                        <button type="button" id="bc-prev-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Previous Week">‹</button>
                        <span class="text-xs font-bold px-2">${escapeHtml(formatWeekRange(babyWeekDate))}</span>
                        <button type="button" id="bc-next-week" class="icon-btn w-8 h-8 rounded-full font-bold" title="Next Week">›</button>
                    </div>
                </div>
            </section>

            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-1.5">
                    ${enabledProfiles.map((p) => `
                        <button type="button" data-bc-profile="${escapeHtml(p.id)}" class="inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-xs font-bold ${p.id === profile.id ? "btn-primary" : "btn-secondary"}">
                            ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                            <span>${escapeHtml(p.name)}</span>
                        </button>
                    `).join("")}
                    <button type="button" id="bc-open-health-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">💖 Health Nutrition →</button>
                    <button type="button" id="bc-open-inventory-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">🍼 Stash Inventory →</button>
                </div>

                <div class="flex flex-wrap items-center gap-1">
                    ${DAYS_ORDER.map((dk) => `
                        <button type="button" data-bc-day="${dk}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${dk === dayKey ? "btn-primary" : "btn-secondary"}">
                            ${DAY_LABELS[dk]}
                        </button>
                    `).join("")}
                </div>
            </div>

            <section class="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div class="bento-metric-orb p-4 space-y-1">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">🍼 Milk Today (${DAY_LABELS[dayKey]})</p>
                    <p class="font-display text-xl font-extrabold">${escapeHtml(formatMilkVolume(milkStats.totalOz, volumeUnit))} <span class="text-xs font-semibold muted-text">/ ${escapeHtml(formatMilkVolume(dailyMilkGoalOz, volumeUnit))}</span></p>
                    <p class="text-[11px] muted-text truncate">${lastFeed ? `Last: ${escapeHtml(formatAgoLabel(lastFeed.loggedAt))} (${milkStats.feedCount} feeds)` : "No feeds logged yet"}</p>
                </div>

                <div class="bento-metric-orb p-4 space-y-1">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">✨ Liquid Gold Stash</p>
                    <p class="font-display text-xl font-extrabold text-amber-600 dark:text-amber-300">${escapeHtml(formatMilkVolume(fridgeOz + freezerOz, volumeUnit))}</p>
                    <p class="text-[11px] muted-text truncate">❄️ ${escapeHtml(formatMilkVolume(fridgeOz, volumeUnit))} • 🧊 ${escapeHtml(formatMilkVolume(freezerOz, volumeUnit))}</p>
                </div>

                <div class="bento-metric-orb p-4 space-y-1">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">🧷 Diapers (${DAY_LABELS[dayKey]})</p>
                    <p class="font-display text-xl font-extrabold text-sky-500">💧 ${wetCount} <span class="text-amber-500 ml-1">💩 ${dirtyCount}</span></p>
                    <p class="text-[11px] muted-text truncate">${lastDiaper ? `Last: ${escapeHtml(formatAgoLabel(lastDiaper.loggedAt))}` : (wetCount >= 6 ? "Well hydrated!" : "Tap to log")}</p>
                </div>

                <div class="bento-metric-orb p-4 space-y-1">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">🌙 SweetSpot &amp; Naps</p>
                    <p class="font-display text-xl font-extrabold text-violet-500">${dayNaps.length} nap${dayNaps.length === 1 ? "" : "s"} <span class="text-xs font-semibold muted-text">(${napTotalMins}m)</span></p>
                    <p class="text-[11px] muted-text truncate">${escapeHtml(napEstimate.statusLabel)}</p>
                </div>
            </section>

            <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">

                <div class="xl:col-span-7 space-y-6">

                    ${trackerFlags.babyFeeding ? `
                        <section class="surface-card rounded-3xl p-5 space-y-4">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div class="flex items-center gap-2.5">
                                    ${renderProductIcon("baby", { size: "md" })}
                                    <div>
                                        <h2 class="font-display font-bold text-lg">Smart Feeding &amp; Pumping Studio</h2>
                                        <p class="text-[11px] muted-text">Synced live with Health Hub Nutrition (${milkStats.calories} kcal milk) &amp; Food Inventory</p>
                                    </div>
                                </div>
                                <div class="w-full sm:w-44 space-y-1">
                                    <div class="flex justify-between text-[10.5px] font-bold">
                                        <span class="muted-text">Daily Milk Goal</span>
                                        <span class="text-pink-500">${milkPct}%</span>
                                    </div>
                                    <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full transition-all duration-500" style="width:${milkPct}%; background: linear-gradient(90deg, #f472b6, #fbbf24);"></div>
                                    </div>
                                </div>
                            </div>

                            <div class="subtab-bar w-full justify-between">
                                <button type="button" data-feed-mode="bottle" class="subtab-btn flex-1 text-center ${activeFeedTab === "bottle" ? "active font-bold" : ""}">🍼 Bottle</button>
                                <button type="button" data-feed-mode="nursing" class="subtab-btn flex-1 text-center ${activeFeedTab === "nursing" ? "active font-bold" : ""}">🤱 Nursing</button>
                                <button type="button" data-feed-mode="pumping" class="subtab-btn flex-1 text-center ${activeFeedTab === "pumping" ? "active font-bold" : ""}">✨ Pumping</button>
                                <button type="button" data-feed-mode="solids" class="subtab-btn flex-1 text-center ${activeFeedTab === "solids" ? "active font-bold" : ""}">🥣 Solids</button>
                            </div>

                            ${activeFeedTab === "bottle" ? `
                                <div class="space-y-3.5">
                                    <div class="flex flex-wrap items-center justify-between gap-2">
                                        <div class="flex flex-wrap gap-1.5">
                                            ${["Breast Milk", "Formula", "Whole Milk", "Mixed"].map((kind) => `
                                                <button type="button" data-bottle-kind="${kind}" class="duration-chip-btn ${bottleMilkKind === kind ? "active" : ""}">${kind}</button>
                                            `).join("")}
                                        </div>
                                        ${stashItems.length > 0 && canEdit ? `
                                            <button type="button" id="bc-use-stash-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-extrabold border-amber-400/60">
                                                ✨ Use from Stash (${stashItems.length})
                                            </button>
                                        ` : ""}
                                    </div>

                                    <div class="subtle-card p-4 space-y-3">
                                        <div class="flex items-center justify-between">
                                            <span class="text-xs font-bold muted-text">Select Volume (${volumeUnit})</span>
                                            <span id="bc-bottle-vol-label" class="font-display text-2xl font-extrabold text-pink-500">${escapeHtml(formatMilkVolume(bottleOzDraft, volumeUnit))}</span>
                                        </div>
                                        <div class="flex flex-wrap gap-1.5">
                                            ${quickVols.map((v) => {
                                                const vOz = volumeUnit === "mL" ? mlToOz(v) : v;
                                                const isAct = Math.abs(bottleOzDraft - vOz) < 0.2;
                                                return `<button type="button" data-bottle-quick="${v}" class="duration-chip-btn ${isAct ? "active" : ""}">${v} ${volumeUnit}</button>`;
                                            }).join("")}
                                        </div>
                                        <div class="grid grid-cols-12 gap-2 pt-1">
                                            <input type="number" step="${volumeUnit === "mL" ? "10" : "0.5"}" min="0.5" id="bc-bottle-custom-inp" value="${volumeUnit === "mL" ? ozToMl(bottleOzDraft) : bottleOzDraft}" class="app-input col-span-5 px-3.5 py-2 rounded-full text-sm font-bold text-center">
                                            <input type="text" id="bc-bottle-notes-inp" class="app-input col-span-7 px-3.5 py-2 rounded-full text-xs" placeholder="Optional note (e.g., warmed, finished happy)">
                                        </div>
                                        ${canEdit ? `<button type="button" id="bc-log-bottle-btn" class="btn-primary w-full py-2.5 rounded-full text-sm font-bold">🍼 Log Bottle Feed</button>` : ""}
                                    </div>
                                </div>
                            ` : activeFeedTab === "nursing" ? `
                                <div class="space-y-3.5">
                                    ${lastNursing ? `
                                        <div class="subtle-card px-3.5 py-2 text-xs font-bold flex items-center justify-between">
                                            <span>🤱 Last side: <strong>${escapeHtml(lastNursing.side || "Left")}</strong> (${lastNursing.durationMins}m • ${escapeHtml(formatAgoLabel(lastNursing.loggedAt))})</span>
                                            <span class="text-pink-500">Try ${lastNursing.side === "Left" ? "Right" : "Left"} next ✨</span>
                                        </div>
                                    ` : ""}

                                    <div class="grid grid-cols-2 gap-3">
                                        <button type="button" id="bc-nurse-left-btn" class="nursing-orb-btn ${nursingRunning && nursingActiveSide === "Left" ? "is-live" : ""}">
                                            <span class="text-xs font-extrabold uppercase tracking-wider">Left Side</span>
                                            <span id="bc-nurse-left-time" class="font-mono text-2xl font-extrabold mt-1">${fmtMMSS(nursingLeftSec)}</span>
                                            <span class="text-[11px] font-bold mt-1">${nursingRunning && nursingActiveSide === "Left" ? "⏸ Pause Left" : "▶ Start Left"}</span>
                                        </button>
                                        <button type="button" id="bc-nurse-right-btn" class="nursing-orb-btn ${nursingRunning && nursingActiveSide === "Right" ? "is-live" : ""}">
                                            <span class="text-xs font-extrabold uppercase tracking-wider">Right Side</span>
                                            <span id="bc-nurse-right-time" class="font-mono text-2xl font-extrabold mt-1">${fmtMMSS(nursingRightSec)}</span>
                                            <span class="text-[11px] font-bold mt-1">${nursingRunning && nursingActiveSide === "Right" ? "⏸ Pause Right" : "▶ Start Right"}</span>
                                        </button>
                                    </div>

                                    <div class="flex flex-wrap gap-2">
                                        <button type="button" id="bc-nurse-save-btn" class="btn-primary flex-1 py-2.5 rounded-full text-xs font-bold" ${(nursingLeftSec + nursingRightSec) > 0 && canEdit ? "" : "disabled"}>
                                            ✓ Save Nursing (${fmtMMSS(nursingLeftSec + nursingRightSec)})
                                        </button>
                                        <button type="button" id="bc-nurse-reset-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold" ${(nursingLeftSec + nursingRightSec) > 0 ? "" : "disabled"}>Reset</button>
                                    </div>

                                    ${canEdit ? `
                                        <form id="bc-nurse-manual-form" class="grid grid-cols-12 gap-2 pt-2 border-t app-border">
                                            <select name="side" class="app-input col-span-4 px-2.5 py-2 rounded-full text-xs font-bold">
                                                <option value="Left">Left</option>
                                                <option value="Right">Right</option>
                                                <option value="Both">Both</option>
                                            </select>
                                            <input type="number" name="mins" min="1" max="120" required class="app-input col-span-5 px-3 py-2 rounded-full text-xs font-bold" placeholder="Minutes (e.g. 15)">
                                            <button type="submit" class="btn-secondary col-span-3 rounded-full text-xs font-bold">Log</button>
                                        </form>
                                    ` : ""}
                                </div>
                            ` : activeFeedTab === "pumping" ? `
                                <div class="space-y-3.5">
                                    <div class="liquid-gold-summary p-4 rounded-2xl space-y-3">
                                        <div class="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <p class="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">✨ Pumping Timer &amp; Liquid Gold Logger</p>
                                                <p class="text-xs muted-text">Pumped today: <strong>${escapeHtml(formatMilkVolume(pumpedTodayOz, volumeUnit))}</strong> (${pumpedToday.length} session${pumpedToday.length === 1 ? "" : "s"})</p>
                                            </div>
                                            <div class="flex items-center gap-1.5">
                                                <span id="bc-pump-timer-disp" class="font-mono text-xl font-extrabold px-3 py-1 rounded-full subtle-card">${fmtMMSS(pumpElapsedSec)}</span>
                                                <button type="button" id="bc-pump-timer-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">${pumpRunning ? "⏸ Pause" : "▶ Timer"}</button>
                                            </div>
                                        </div>

                                        <div class="flex flex-wrap gap-1.5">
                                            ${["Double", "Left", "Right"].map((s) => `
                                                <button type="button" data-pump-side="${s}" class="duration-chip-btn ${pumpSideMode === s ? "active" : ""}">${s} Pump</button>
                                            `).join("")}
                                        </div>

                                        <div class="space-y-2">
                                            <div class="flex items-center justify-between text-xs font-bold">
                                                <span class="muted-text">Total Pumped Volume (${volumeUnit})</span>
                                                <span id="bc-pump-vol-label" class="font-display text-lg font-extrabold text-amber-600 dark:text-amber-300">${escapeHtml(formatMilkVolume(pumpOzDraft, volumeUnit))}</span>
                                            </div>
                                            <div class="flex flex-wrap gap-1.5">
                                                ${quickVols.map((v) => {
                                                    const vOz = volumeUnit === "mL" ? mlToOz(v) : v;
                                                    const isAct = Math.abs(pumpOzDraft - vOz) < 0.2;
                                                    return `<button type="button" data-pump-quick="${v}" class="duration-chip-btn ${isAct ? "active" : ""}">${v} ${volumeUnit}</button>`;
                                                }).join("")}
                                            </div>
                                            <input type="number" step="${volumeUnit === "mL" ? "10" : "0.5"}" min="0.5" id="bc-pump-custom-inp" value="${volumeUnit === "mL" ? ozToMl(pumpOzDraft) : pumpOzDraft}" class="app-input w-full px-3.5 py-2 rounded-full text-sm font-bold text-center">
                                        </div>

                                        <div class="space-y-1.5">
                                            <p class="text-[11px] font-bold muted-text">Storage Location (Auto-Sets CDC Safety Expiry)</p>
                                            <div class="grid grid-cols-3 gap-2">
                                                ${BREAST_MILK_STORAGE_OPTIONS.map((opt) => `
                                                    <button type="button" data-pump-storage="${opt.id}" class="subtle-card p-2 text-center ${pumpStorageDest === opt.id ? "ring-2 ring-amber-400 bg-amber-500/15" : ""}">
                                                        <p class="text-xs font-extrabold">${opt.icon} ${opt.id}</p>
                                                        <p class="text-[9.5px] muted-text">${opt.id === "Counter" ? "4 hrs" : opt.id === "Fridge" ? "4 days" : "6 mos"}</p>
                                                    </button>
                                                `).join("")}
                                            </div>
                                        </div>

                                        <label class="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer pt-1">
                                            <span>📦 Auto-add labeled batch to Food Inventory</span>
                                            <input type="checkbox" id="bc-pump-auto-inv" class="app-checkbox" ${pumpAutoInventory ? "checked" : ""}>
                                        </label>

                                        ${canEdit ? `
                                            <div class="flex flex-wrap gap-2 pt-1">
                                                <button type="button" id="bc-log-pump-btn" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">✨ Save Pumping Session</button>
                                                <button type="button" id="bc-open-combine-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-extrabold" title="Combine 2+ chilled batches or split into freezer bags">
                                                    🧊 Combine / Split (${eligibleCombineCount})
                                                </button>
                                            </div>
                                        ` : ""}
                                    </div>
                                </div>
                            ` : `
                                <form id="bc-solids-form" class="subtle-card p-4 space-y-3">
                                    <p class="text-xs font-bold">Log a puree, finger food, or solid bite — automatically syncs to <strong>Meal Planner's Extra Food Diary</strong> &amp; <strong>Health Nutrition</strong>.</p>
                                    <input name="food" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Mashed avocado &amp; soft egg, Sweet potato puree">
                                    <input name="notes" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Reaction or favorite note (e.g., loved it!, 3 tbsp)">
                                    <div class="flex gap-2">
                                        <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">🥣 Log Solid Meal</button>
                                        <button type="button" id="bc-open-meals-btn" class="btn-secondary px-4 py-2.5 rounded-full text-xs font-bold">Little Menu →</button>
                                    </div>
                                </form>
                            `}
                        </section>
                    ` : ""}

                    ${trackerFlags.babySleep ? `
                        <section class="surface-card rounded-3xl p-5 space-y-4">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div class="flex items-center gap-2.5">
                                    ${renderKawaiiIcon("clock", { size: "sm", animate: false })}
                                    <div>
                                        <h2 class="font-display font-bold text-lg">Naps &amp; SweetSpot Wake Window</h2>
                                        <p class="text-[11px] muted-text">${escapeHtml(napEstimate.statusLabel)}${napEstimate.nextNapHHMM ? ` (Target ~${escapeHtml(formatTime12h(napEstimate.nextNapHHMM))})` : ""}</p>
                                    </div>
                                </div>
                                <div class="flex items-center gap-1.5 text-xs">
                                    <span class="muted-text font-semibold">Last Woke:</span>
                                    <input type="time" id="bc-last-wake-inp" value="${escapeHtml(lastWakeHHMM)}" class="app-input px-2.5 py-1 rounded-full text-xs font-bold">
                                </div>
                            </div>

                            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                                <div class="sm:col-span-5 subtle-card p-3.5 text-center space-y-2">
                                    <p id="bc-nap-timer-disp" class="font-mono text-2xl font-extrabold">${fmtMMSS(napElapsedSec)}</p>
                                    <div class="flex gap-1.5 justify-center">
                                        <button type="button" id="bc-nap-toggle-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">${napRunning ? "⏸ Pause" : "🌙 Start Nap"}</button>
                                        <button type="button" id="bc-nap-save-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold" ${napElapsedSec > 0 && canEdit ? "" : "disabled"}>✓ Save</button>
                                    </div>
                                </div>

                                <div class="sm:col-span-7 space-y-2">
                                    ${canEdit ? `
                                        <form id="bc-nap-quick-form" class="flex flex-wrap gap-1.5">
                                            ${[30, 45, 60, 90, 120].map((m) => `
                                                <button type="button" data-bc-quick-nap="${m}" class="duration-chip-btn">+${m >= 60 ? `${m / 60}h` : `${m}m`}</button>
                                            `).join("")}
                                        </form>
                                    ` : ""}
                                    ${dayNaps.length === 0 ? `
                                        <p class="text-xs muted-text">No naps logged for ${DAY_LABELS[dayKey]} yet.</p>
                                    ` : `
                                        <div class="flex flex-wrap gap-1.5">
                                            ${dayNaps.map((n, idx) => `
                                                <span class="nap-pill">
                                                    <span>🌙 ${escapeHtml(n.label || `Nap ${idx + 1}`)}: ${n.mins}m</span>
                                                    ${canEdit ? `<button type="button" data-bc-del-nap="${idx}" class="opacity-70 hover:text-rose-500 font-bold">✕</button>` : ""}
                                                </span>
                                            `).join("")}
                                        </div>
                                    `}
                                </div>
                            </div>
                        </section>
                    ` : ""}
                </div>

                <aside class="xl:col-span-5 space-y-6">

                    ${trackerFlags.babyDiapers ? `
                        <section class="surface-card rounded-3xl p-5 space-y-3.5">
                            <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2">
                                    ${renderProductIcon("babycare", { size: "sm" })}
                                    <div>
                                        <h2 class="font-display font-bold text-lg">Diaper Studio</h2>
                                        <p class="text-[11px] muted-text">💧 ${wetCount} wet • 💩 ${dirtyCount} dirty ${wetCount >= 6 ? "• ✨ Well Hydrated!" : ""}</p>
                                    </div>
                                </div>
                            </div>

                            <div class="grid grid-cols-4 gap-2">
                                ${DIAPER_TYPES.map((dt) => `
                                    <button type="button" data-bc-diaper-log="${dt.id}" class="diaper-action-btn" ${canEdit ? "" : "disabled"}>
                                        <span class="text-xl leading-none">${dt.icon}</span>
                                        <span class="text-[11px] font-extrabold mt-1">${dt.label}</span>
                                    </button>
                                `).join("")}
                            </div>

                            <details class="subtle-card px-3.5 py-2.5">
                                <summary class="text-[11px] font-bold muted-text cursor-pointer select-none">Optional Details (Texture, Color &amp; Rash Cream) ▾</summary>
                                <div class="space-y-2.5 pt-2.5">
                                    <div class="flex flex-wrap gap-1">
                                        ${DIAPER_TEXTURES.map((tx) => `
                                            <button type="button" data-dp-texture="${tx}" class="duration-chip-btn !text-[10px] ${diaperTextureDraft === tx ? "active" : ""}">${tx}</button>
                                        `).join("")}
                                    </div>
                                    <div class="flex flex-wrap gap-1">
                                        ${DIAPER_COLORS.map((cl) => `
                                            <button type="button" data-dp-color="${cl}" class="duration-chip-btn !text-[10px] ${diaperColorDraft === cl ? "active" : ""}">${cl}</button>
                                        `).join("")}
                                    </div>
                                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                        <input type="checkbox" id="bc-dp-cream" class="app-checkbox" ${diaperCreamDraft ? "checked" : ""}>
                                        <span>🩹 Diaper cream / balm applied</span>
                                    </label>
                                </div>
                            </details>
                        </section>
                    ` : ""}

                    ${trackerFlags.toddlerPotty ? `
                        <section class="surface-card rounded-3xl p-5 space-y-3.5">
                            <div class="flex items-center justify-between gap-2">
                                <div>
                                    <h2 class="font-display font-bold text-base">⭐ Potty Wins (${DAY_LABELS[dayKey]})</h2>
                                    <p class="text-[11px] muted-text">Tap to celebrate every potty try &amp; success!</p>
                                </div>
                                <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">
                                    ⭐ ${pottyWins} Win${pottyWins === 1 ? "" : "s"}
                                </span>
                            </div>
                            <div class="grid grid-cols-3 gap-2">
                                ${POTTY_OUTCOMES.map((po) => `
                                    <button type="button" data-bc-potty-log="${po.id}" class="diaper-action-btn" ${canEdit ? "" : "disabled"}>
                                        <span class="text-lg leading-none">${po.icon}</span>
                                        <span class="text-[10px] font-extrabold mt-1">${escapeHtml(po.label)}</span>
                                    </button>
                                `).join("")}
                            </div>
                        </section>
                    ` : ""}

                    ${trackerFlags.allergenWatch ? `
                        <section class="surface-card rounded-3xl p-5 space-y-3.5" style="background: linear-gradient(145deg, rgba(245,158,11,0.10), rgba(236,72,153,0.08));">
                            <div class="flex items-center justify-between gap-2">
                                <div>
                                    <h2 class="font-display font-bold text-base">🥜 First Foods &amp; Top-9 Allergens</h2>
                                    <p class="text-[11px] muted-text">Tap to cycle: Not Yet → ✓ Safe → ⚠️ Watch</p>
                                </div>
                                <span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/18 text-emerald-600 dark:text-emerald-300">${safeAllergens}/9 Safe</span>
                            </div>
                            <div class="grid grid-cols-3 gap-2">
                                ${TOP_9_ALLERGENS.map((a) => {
                                    const st = allergenWatch[a.id] || "none";
                                    const stCls = st === "safe" ? "is-safe" : st === "watch" ? "is-watch" : "";
                                    const stMark = st === "safe" ? "✓ Safe" : st === "watch" ? "⚠️ Watch" : "Not yet";
                                    return `
                                        <button type="button" data-bc-allergen="${a.id}" class="allergen-watch-tile ${stCls}" title="${escapeHtml(a.tip)}" ${canEdit ? "" : "disabled"}>
                                            <span class="text-lg leading-none">${a.icon}</span>
                                            <span class="text-[11px] font-extrabold mt-1">${escapeHtml(a.label)}</span>
                                            <span class="text-[9.5px] font-bold opacity-85">${stMark}</span>
                                        </button>
                                    `;
                                }).join("")}
                            </div>
                        </section>
                    ` : ""}
                </aside>
            </div>

            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="font-display font-bold text-lg flex items-center gap-2">
                        ${renderKawaiiIcon("notes", { size: "sm", animate: false })}
                        <span>Today's Care Timeline (${DAY_LABELS[dayKey]} • ${unifiedTimeline.length} events)</span>
                    </h2>
                </div>
                ${unifiedTimeline.length === 0 ? `
                    <p class="text-xs muted-text text-center py-5">Logged bottles, nursing, pumping, diapers, naps, and potty wins appear here in chronological order.</p>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        ${unifiedTimeline.map((ev) => `
                            <div class="subtle-card px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <span class="text-lg flex-shrink-0">${ev.icon}</span>
                                    <div class="min-w-0">
                                        <p class="text-xs sm:text-sm font-bold truncate">${escapeHtml(ev.title)}</p>
                                        <p class="text-[11px] muted-text truncate">${escapeHtml(ev.timeLabel)}${ev.sub ? ` • ${escapeHtml(ev.sub)}` : ""}</p>
                                    </div>
                                </div>
                                ${canEdit ? `
                                    <button type="button" data-bc-del-kind="${ev.kind}" data-bc-del-idx="${ev.idx}" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" title="Remove entry">
                                        ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                    </button>
                                ` : ""}
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;

    bindBabyCareEvents(container, navigate, profile, dayKey, logData, canEdit);
}

function bindBabyCareEvents(container, navigate, profile, dayKey, logData, canEdit) {
    container.querySelector("#bc-prev-week")?.addEventListener("click", () => {
        babyWeekDate = new Date(babyWeekDate.getTime() - 7 * 86400000);
        selectedDayOverride = null;
        renderBabyCare(container, navigate, { animate: false });
    });
    container.querySelector("#bc-next-week")?.addEventListener("click", () => {
        babyWeekDate = new Date(babyWeekDate.getTime() + 7 * 86400000);
        selectedDayOverride = null;
        renderBabyCare(container, navigate, { animate: false });
    });

    container.querySelectorAll("[data-bc-unit]").forEach((btn) => {
        btn.addEventListener("click", () => {
            volumeUnit = btn.dataset.bcUnit === "mL" ? "mL" : "oz";
            renderBabyCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-bc-profile]").forEach((btn) => {
        btn.addEventListener("click", () => {
            setActiveProfile(btn.dataset.bcProfile);
        });
    });

    container.querySelectorAll("[data-bc-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            selectedDayOverride = btn.dataset.bcDay;
            renderBabyCare(container, navigate, { animate: false });
        });
    });

    container.querySelector("#bc-open-health-btn")?.addEventListener("click", () => navigate("health"));
    container.querySelector("#bc-open-inventory-btn")?.addEventListener("click", () => navigate("meals"));
    container.querySelector("#bc-open-meals-btn")?.addEventListener("click", () => navigate("meals"));

    container.querySelectorAll("[data-feed-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeFeedTab = btn.dataset.feedMode || "bottle";
            renderBabyCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-bottle-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
            bottleMilkKind = btn.dataset.bottleKind || "Breast Milk";
            renderBabyCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-bottle-quick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const raw = parseFloat(btn.dataset.bottleQuick) || 4;
            bottleOzDraft = volumeUnit === "mL" ? mlToOz(raw) : raw;
            const inp = container.querySelector("#bc-bottle-custom-inp");
            const lbl = container.querySelector("#bc-bottle-vol-label");
            if (inp) inp.value = String(raw);
            if (lbl) lbl.textContent = formatMilkVolume(bottleOzDraft, volumeUnit);
            container.querySelectorAll("[data-bottle-quick]").forEach((b) => b.classList.toggle("active", b === btn));
        });
    });

    container.querySelector("#bc-bottle-custom-inp")?.addEventListener("input", (e) => {
        const raw = parseFloat(e.target.value) || 0;
        bottleOzDraft = volumeUnit === "mL" ? mlToOz(raw) : raw;
        const lbl = container.querySelector("#bc-bottle-vol-label");
        if (lbl) lbl.textContent = formatMilkVolume(bottleOzDraft, volumeUnit);
    });

    container.querySelector("#bc-use-stash-btn")?.addEventListener("click", () => {
        openUseFromStashModal(profile, dayKey, logData);
    });

    container.querySelector("#bc-log-bottle-btn")?.addEventListener("click", async (e) => {
        const raw = parseFloat(container.querySelector("#bc-bottle-custom-inp")?.value) || 0;
        const oz = Math.round((volumeUnit === "mL" ? mlToOz(raw) : raw) * 10) / 10;
        if (oz <= 0) return;
        const notes = String(container.querySelector("#bc-bottle-notes-inp")?.value || "").trim();
        await logBabyFeedEntry(profile, dayKey, logData, {
            feedType: "bottle",
            milkKind: bottleMilkKind,
            volumeOz: oz,
            volumeMl: ozToMl(oz),
            notes
        });
        const rect = e.currentTarget.getBoundingClientRect();
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Logged ${formatMilkVolume(oz, volumeUnit)} ${bottleMilkKind} — synced to Nutrition!`, "success");
    });

    const syncNursingDisplays = () => {
        const lEl = container.querySelector("#bc-nurse-left-time");
        const rEl = container.querySelector("#bc-nurse-right-time");
        const saveBtn = container.querySelector("#bc-nurse-save-btn");
        if (lEl) lEl.textContent = fmtMMSS(nursingLeftSec);
        if (rEl) rEl.textContent = fmtMMSS(nursingRightSec);
        if (saveBtn) {
            saveBtn.textContent = `✓ Save Nursing (${fmtMMSS(nursingLeftSec + nursingRightSec)})`;
            saveBtn.disabled = !canEdit || (nursingLeftSec + nursingRightSec) === 0;
        }
    };

    const toggleNursingSide = (side) => {
        if (nursingRunning && nursingActiveSide === side) {
            clearInterval(nursingInterval);
            nursingInterval = null;
            nursingRunning = false;
        } else {
            nursingActiveSide = side;
            nursingRunning = true;
            clearInterval(nursingInterval);
            nursingInterval = setInterval(() => {
                if (nursingActiveSide === "Left") nursingLeftSec += 1;
                else nursingRightSec += 1;
                syncNursingDisplays();
            }, 1000);
        }
        renderBabyCare(container, navigate, { animate: false });
    };

    if (nursingRunning && !nursingInterval) {
        nursingInterval = setInterval(() => {
            if (nursingActiveSide === "Left") nursingLeftSec += 1;
            else nursingRightSec += 1;
            syncNursingDisplays();
        }, 1000);
    }

    container.querySelector("#bc-nurse-left-btn")?.addEventListener("click", () => toggleNursingSide("Left"));
    container.querySelector("#bc-nurse-right-btn")?.addEventListener("click", () => toggleNursingSide("Right"));

    container.querySelector("#bc-nurse-reset-btn")?.addEventListener("click", () => {
        clearInterval(nursingInterval);
        nursingInterval = null;
        nursingRunning = false;
        nursingLeftSec = 0;
        nursingRightSec = 0;
        renderBabyCare(container, navigate, { animate: false });
    });

    container.querySelector("#bc-nurse-save-btn")?.addEventListener("click", async (e) => {
        clearInterval(nursingInterval);
        nursingInterval = null;
        nursingRunning = false;
        const leftMins = Math.round(nursingLeftSec / 60);
        const rightMins = Math.round(nursingRightSec / 60);
        const totalMins = Math.max(1, Math.round((nursingLeftSec + nursingRightSec) / 60));
        const side = nursingLeftSec > 0 && nursingRightSec > 0 ? "Both" : (nursingLeftSec > 0 ? "Left" : "Right");
        nursingLeftSec = 0;
        nursingRightSec = 0;

        await logBabyFeedEntry(profile, dayKey, logData, {
            feedType: "nursing",
            side,
            leftMins,
            rightMins,
            durationMins: totalMins,
            notes: side === "Both" ? `L ${leftMins}m • R ${rightMins}m` : ""
        });
        const rect = e.currentTarget.getBoundingClientRect();
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Logged ${totalMins}m nursing (${side})!`, "success");
    });

    container.querySelector("#bc-nurse-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const mins = Math.max(1, parseInt(fd.get("mins"), 10) || 10);
        const side = String(fd.get("side") || "Both");
        await logBabyFeedEntry(profile, dayKey, logData, {
            feedType: "nursing",
            side,
            durationMins: mins
        });
        e.target.reset();
        showToast(`Logged ${mins}m nursing (${side})!`, "success");
    });

    container.querySelectorAll("[data-pump-side]").forEach((btn) => {
        btn.addEventListener("click", () => {
            pumpSideMode = btn.dataset.pumpSide || "Double";
            renderBabyCare(container, navigate, { animate: false });
        });
    });

    container.querySelectorAll("[data-pump-quick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const raw = parseFloat(btn.dataset.pumpQuick) || 4;
            pumpOzDraft = volumeUnit === "mL" ? mlToOz(raw) : raw;
            const inp = container.querySelector("#bc-pump-custom-inp");
            const lbl = container.querySelector("#bc-pump-vol-label");
            if (inp) inp.value = String(raw);
            if (lbl) lbl.textContent = formatMilkVolume(pumpOzDraft, volumeUnit);
            container.querySelectorAll("[data-pump-quick]").forEach((b) => b.classList.toggle("active", b === btn));
        });
    });

    container.querySelector("#bc-pump-custom-inp")?.addEventListener("input", (e) => {
        const raw = parseFloat(e.target.value) || 0;
        pumpOzDraft = volumeUnit === "mL" ? mlToOz(raw) : raw;
        const lbl = container.querySelector("#bc-pump-vol-label");
        if (lbl) lbl.textContent = formatMilkVolume(pumpOzDraft, volumeUnit);
    });

    container.querySelectorAll("[data-pump-storage]").forEach((btn) => {
        btn.addEventListener("click", () => {
            pumpStorageDest = btn.dataset.pumpStorage || "Fridge";
            renderBabyCare(container, navigate, { animate: false });
        });
    });

    container.querySelector("#bc-pump-auto-inv")?.addEventListener("change", (e) => {
        pumpAutoInventory = e.target.checked;
    });

    const syncPumpTimer = () => {
        const el = container.querySelector("#bc-pump-timer-disp");
        if (el) el.textContent = fmtMMSS(pumpElapsedSec);
    };
    if (pumpRunning && !pumpInterval) {
        pumpInterval = setInterval(() => {
            pumpElapsedSec += 1;
            syncPumpTimer();
        }, 1000);
    }

    container.querySelector("#bc-pump-timer-btn")?.addEventListener("click", () => {
        if (pumpRunning) {
            clearInterval(pumpInterval);
            pumpInterval = null;
            pumpRunning = false;
        } else {
            pumpRunning = true;
            pumpInterval = setInterval(() => {
                pumpElapsedSec += 1;
                syncPumpTimer();
            }, 1000);
        }
        renderBabyCare(container, navigate, { animate: false });
    });

    container.querySelector("#bc-log-pump-btn")?.addEventListener("click", async (e) => {
        clearInterval(pumpInterval);
        pumpInterval = null;
        pumpRunning = false;
        const raw = parseFloat(container.querySelector("#bc-pump-custom-inp")?.value) || 0;
        const oz = Math.round((volumeUnit === "mL" ? mlToOz(raw) : raw) * 10) / 10;
        if (oz <= 0) return;

        const durMins = pumpElapsedSec > 0 ? Math.max(1, Math.round(pumpElapsedSec / 60)) : 0;
        pumpElapsedSec = 0;
        const pumpedAtIso = new Date().toISOString();
        let pantryItemId = "";

        if (pumpAutoInventory && state.householdId) {
            const milkState = pumpStorageDest === "Freezer" ? "frozen" : "fresh";
            const exp = computeBreastMilkExpiry(pumpedAtIso, pumpStorageDest, milkState);
            const title = formatBreastMilkTitle({ pumpedAtIso, volumeOz: oz, unit: volumeUnit });
            const ref = await addDoc(householdCol(state.householdId, "pantry"), {
                name: title,
                category: BREAST_MILK_CATEGORY,
                isBreastMilk: true,
                storage: pumpStorageDest,
                milkState,
                quantity: 1,
                unit: pumpStorageDest === "Freezer" ? "bag" : "bottle",
                volumeOz: oz,
                volumeUnit,
                pumpedAt: pumpedAtIso,
                boughtDate: getTodayISO(),
                expiryDate: exp.expiryDate,
                expiryIso: exp.expiryIso,
                profileId: profile.id,
                productIcon: "baby",
                notes: `Pumped (${pumpSideMode}${durMins ? ` • ${durMins}m` : ""}) • ${exp.ruleLabel}`,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            pantryItemId = ref.id;
        }

        await logBabyFeedEntry(profile, dayKey, logData, {
            feedType: "pumping",
            side: pumpSideMode,
            volumeOz: oz,
            volumeMl: ozToMl(oz),
            durationMins: durMins,
            storage: pumpStorageDest,
            pantryItemId,
            notes: pumpAutoInventory ? `Added to Food Inventory (${pumpStorageDest})` : ""
        });

        const rect = e.currentTarget.getBoundingClientRect();
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(
            pumpAutoInventory
                ? `Logged ${formatMilkVolume(oz, volumeUnit)} pumped & stocked in Food Inventory (${pumpStorageDest})!`
                : `Logged ${formatMilkVolume(oz, volumeUnit)} pumping session!`,
            "success"
        );
    });

    container.querySelector("#bc-open-combine-btn")?.addEventListener("click", () => {
        openCombineBreastMilkModal({ preferredUnit: volumeUnit });
    });

    container.querySelector("#bc-solids-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const food = String(fd.get("food") || "").trim();
        if (!food) return;
        const notes = String(fd.get("notes") || "").trim();
        const est = estimateMealNutrition(food, "snack");
        const allDiary = [...(logData.foodDiary || [])];
        allDiary.push({
            id: `fd_${Date.now()}`,
            dayKey,
            mealType: "Milk / Bottle / Puree",
            food,
            calories: est.calories,
            nutrients: est.nutrients,
            notes,
            loggedAt: new Date().toISOString()
        });
        await saveBabyHealthPatch(profile, { foodDiary: allDiary });
        e.target.reset();
        showToast(`Logged "${food}" — synced to Meal Planner & Nutrition!`, "success");
    });

    container.querySelector("#bc-last-wake-inp")?.addEventListener("change", async (e) => {
        const val = e.target.value || "";
        await saveBabyHealthPatch(profile, {
            lastWakeTime: { ...(logData.lastWakeTime || {}), [dayKey]: val }
        });
    });

    const syncNapDisp = () => {
        const el = container.querySelector("#bc-nap-timer-disp");
        const saveBtn = container.querySelector("#bc-nap-save-btn");
        if (el) el.textContent = fmtMMSS(napElapsedSec);
        if (saveBtn) saveBtn.disabled = !canEdit || napElapsedSec === 0;
    };
    if (napRunning && !napInterval) {
        napInterval = setInterval(() => {
            napElapsedSec += 1;
            syncNapDisp();
        }, 1000);
    }

    container.querySelector("#bc-nap-toggle-btn")?.addEventListener("click", () => {
        if (napRunning) {
            clearInterval(napInterval);
            napInterval = null;
            napRunning = false;
        } else {
            napRunning = true;
            if (!napStartedAtIso) napStartedAtIso = new Date().toISOString();
            napInterval = setInterval(() => {
                napElapsedSec += 1;
                syncNapDisp();
            }, 1000);
        }
        renderBabyCare(container, navigate, { animate: false });
    });

    const saveNapEntry = async (mins) => {
        const existingNaps = [...((logData.naps || {})[dayKey] || [])];
        const label = existingNaps.length === 0 ? "Morning Nap" : existingNaps.length === 1 ? "Afternoon Nap" : `Nap ${existingNaps.length + 1}`;
        const now = new Date();
        const endHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
        existingNaps.push({
            id: `nap_${Date.now()}`,
            label,
            mins,
            endTime: endHHMM,
            timeLabel: now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
            loggedAt: now.toISOString()
        });
        await saveBabyHealthPatch(profile, {
            naps: { ...(logData.naps || {}), [dayKey]: existingNaps },
            lastWakeTime: { ...(logData.lastWakeTime || {}), [dayKey]: endHHMM }
        });
        showToast(`Logged ${label} (${mins}m) & updated Wake Window!`, "success");
    };

    container.querySelector("#bc-nap-save-btn")?.addEventListener("click", async () => {
        clearInterval(napInterval);
        napInterval = null;
        napRunning = false;
        const mins = Math.max(1, Math.round(napElapsedSec / 60));
        napElapsedSec = 0;
        napStartedAtIso = "";
        await saveNapEntry(mins);
    });

    container.querySelectorAll("[data-bc-quick-nap]").forEach((btn) => {
        btn.addEventListener("click", () => saveNapEntry(Number(btn.dataset.bcQuickNap) || 45));
    });

    container.querySelectorAll("[data-bc-del-nap]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.bcDelNap);
            const list = [...((logData.naps || {})[dayKey] || [])];
            list.splice(idx, 1);
            await saveBabyHealthPatch(profile, { naps: { ...(logData.naps || {}), [dayKey]: list } });
            showToast("Nap removed.", "info");
        });
    });

    container.querySelectorAll("[data-dp-texture]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const val = btn.dataset.dpTexture;
            diaperTextureDraft = diaperTextureDraft === val ? "" : val;
            container.querySelectorAll("[data-dp-texture]").forEach((b) => b.classList.toggle("active", b.dataset.dpTexture === diaperTextureDraft));
        });
    });

    container.querySelectorAll("[data-dp-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const val = btn.dataset.dpColor;
            diaperColorDraft = diaperColorDraft === val ? "" : val;
            container.querySelectorAll("[data-dp-color]").forEach((b) => b.classList.toggle("active", b.dataset.dpColor === diaperColorDraft));
        });
    });

    container.querySelector("#bc-dp-cream")?.addEventListener("change", (e) => {
        diaperCreamDraft = e.target.checked;
    });

    container.querySelectorAll("[data-bc-diaper-log]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const type = btn.dataset.bcDiaperLog;
            const prev = logData.diaperLogs || {};
            const dayList = [...(prev[dayKey] || [])];
            dayList.push({
                id: `dp_${Date.now()}`,
                type,
                texture: diaperTextureDraft,
                color: diaperColorDraft,
                creamApplied: diaperCreamDraft,
                timeLabel: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
                loggedAt: new Date().toISOString()
            });
            diaperTextureDraft = "";
            diaperColorDraft = "";
            diaperCreamDraft = false;

            await saveBabyHealthPatch(profile, { diaperLogs: { ...prev, [dayKey]: dayList } });
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged ${type} diaper!`, "success");
        });
    });

    container.querySelectorAll("[data-bc-potty-log]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const outcome = btn.dataset.bcPottyLog;
            const prev = logData.pottyLogs || {};
            const dayList = [...(prev[dayKey] || [])];
            dayList.push({
                id: `pt_${Date.now()}`,
                outcome,
                timeLabel: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
                loggedAt: new Date().toISOString()
            });
            await saveBabyHealthPatch(profile, { pottyLogs: { ...prev, [dayKey]: dayList } });
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast("Potty progress logged! ⭐", "success");
        });
    });

    container.querySelectorAll("[data-bc-allergen]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const id = btn.dataset.bcAllergen;
            const curMap = { ...(profile.allergenWatch || {}) };
            const nextState = (curMap[id] || "none") === "none" ? "safe" : curMap[id] === "safe" ? "watch" : "none";
            curMap[id] = nextState;
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                allergenWatch: curMap,
                updatedAt: serverTimestamp()
            });
            if (nextState === "safe") {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    });

    container.querySelectorAll("[data-bc-del-kind]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const kind = btn.dataset.bcDelKind;
            const idx = Number(btn.dataset.bcDelIdx);
            const ok = await confirmDeleteModal({ title: "Delete care log?", itemName: "Selected entry" });
            if (!ok) return;

            if (kind === "feed" || kind === "pump") {
                const list = [...((logData.babyFeeds || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { babyFeeds: { ...(logData.babyFeeds || {}), [dayKey]: list } });
            } else if (kind === "diaper") {
                const list = [...((logData.diaperLogs || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { diaperLogs: { ...(logData.diaperLogs || {}), [dayKey]: list } });
            } else if (kind === "nap") {
                const list = [...((logData.naps || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { naps: { ...(logData.naps || {}), [dayKey]: list } });
            } else if (kind === "potty") {
                const list = [...((logData.pottyLogs || {})[dayKey] || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { pottyLogs: { ...(logData.pottyLogs || {}), [dayKey]: list } });
            }
            showToast("Care log removed.", "info");
        });
    });
}
