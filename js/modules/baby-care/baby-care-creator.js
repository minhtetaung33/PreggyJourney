// ============================================================================
// NestKnot — Baby & Little Care Modals, Saves & Event Bindings
// Exports: openCombineBreastMilkModal, bindBabyCareEvents
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../../firebase.js";

import {
    estimateMealNutrition
} from "../../data-catalog.js";

import {
    state,
    setActiveProfile,
    getTodayISO,
    getWeekId,
    getDayKey,
    formatDateShort,
    formatTime12h,
    escapeHtml
} from "../../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    showToast,
    createSparkleAnimation
} from "../../ui-core.js";

import {
    renderProductIcon
} from "../../avatars.js";

import {
    BREAST_MILK_CATEGORY,
    DIAPER_TYPES,
    DIAPER_TEXTURES,
    DIAPER_COLORS,
    POTTY_OUTCOMES,
    EXTRA_FOOD_DIARY_TYPES,
    ozToMl,
    mlToOz,
    formatMilkVolume,
    computeBabyFeedsNutrition,
    computeBreastMilkExpiry,
    formatBreastMilkTitle,
    evaluateMilkCombineBatch,
    splitMilkIntoBags
} from "../../life-stage.js";

import {
    DAYS_ORDER,
    babyStore,
    fmtMMSS,
    getNowHHMM,
    getSelectedDateISO,
    parseLocalDateISO,
    resolveManualTimestamp,
    shiftHHMM,
    focusViewOnTimestamp,
    calcDurationMinsBetween,
    isoToHHMM,
    isoToDateISO,
    getLatestWakeHHMM,
    getActiveNapState,
    togglePersistentNapTimer,
    clearPersistentNapTimer,
    getHealthDocMeta,
    saveBabyHealthPatch,
    getBreastMilkStashItems,
    renderBabyCare
} from "./baby-care.js";

import {
    renderDateTimePickerRow
} from "./baby-care-detail.js";

// ============================================================================
// SHARED FEED LOGGER & CROSS-DATE ENTRY MOVER
// ============================================================================

async function logBabyFeedEntry(profile, entry, customTs = null) {
    const ts = customTs || resolveManualTimestamp(getSelectedDateISO(), getNowHHMM());
    const { data: targetLog } = getHealthDocMeta(profile, ts.dt);
    const prevFeeds = targetLog.babyFeeds || {};
    const dayFeeds = [...(prevFeeds[ts.dayKey] || [])];

    const newItem = {
        id: `bf_${Date.now()}`,
        dateISO: ts.dateISO,
        timeHHMM: ts.hhmm,
        timeLabel: ts.timeLabel,
        loggedAt: ts.iso,
        ...entry
    };
    dayFeeds.push(newItem);

    const milkStats = computeBabyFeedsNutrition(dayFeeds);
    const weekly = { ...(targetLog.weeklyLog || {}) };
    const existingDay = weekly[ts.dayKey] || {};

    const patch = {
        babyFeeds: { ...prevFeeds, [ts.dayKey]: dayFeeds }
    };

    if (entry.feedType !== "pumping") {
        patch.weeklyLog = {
            ...weekly,
            [ts.dayKey]: {
                ...existingDay,
                waterIntake: Math.max(Number(existingDay.waterIntake) || 0, milkStats.hydrationEquivalent)
            }
        };
    }

    await saveBabyHealthPatch(profile, patch, ts.dt);
    return { item: newItem, ts };
}

async function moveOrUpdateDayArrayEntry({ profile, field, oldDateObj, oldDayKey, oldIdx, targetTs, updatedItem, extraSync }) {
    const { weekId: oldWeekId, data: oldDoc } = getHealthDocMeta(profile, oldDateObj);
    const sameBucket = oldWeekId === targetTs.weekId && oldDayKey === targetTs.dayKey;

    if (sameBucket) {
        const list = [...((oldDoc[field] || {})[oldDayKey] || [])];
        list[oldIdx] = updatedItem;
        const patch = { [field]: { ...(oldDoc[field] || {}), [oldDayKey]: list } };
        if (typeof extraSync === "function") Object.assign(patch, extraSync(oldDoc, oldDayKey, list));
        await saveBabyHealthPatch(profile, patch, oldDateObj);
        return;
    }

    const oldList = [...((oldDoc[field] || {})[oldDayKey] || [])];
    oldList.splice(oldIdx, 1);
    const oldPatch = { [field]: { ...(oldDoc[field] || {}), [oldDayKey]: oldList } };
    if (typeof extraSync === "function") Object.assign(oldPatch, extraSync(oldDoc, oldDayKey, oldList));
    await saveBabyHealthPatch(profile, oldPatch, oldDateObj);

    const { data: targetDoc } = getHealthDocMeta(profile, targetTs.dt);
    const targetList = [...((targetDoc[field] || {})[targetTs.dayKey] || [])];
    targetList.push(updatedItem);
    const targetPatch = { [field]: { ...(targetDoc[field] || {}), [targetTs.dayKey]: targetList } };
    if (typeof extraSync === "function") Object.assign(targetPatch, extraSync(targetDoc, targetTs.dayKey, targetList));
    await saveBabyHealthPatch(profile, targetPatch, targetTs.dt);

    focusViewOnTimestamp(targetTs);
}

// ============================================================================
// COMBINE & SPLIT BREAST MILK MODAL (SHARED WITH FOOD INVENTORY)
// ============================================================================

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

// ============================================================================
// USE FROM STASH, NIGHT SLEEP & CROSS-DATE CARE ENTRY EDIT MODALS
// ============================================================================

function openUseFromStashModal(profile, onRefresh = null) {
    const stash = getBreastMilkStashItems().filter((it) => !it._exp.isExpired);
    if (stash.length === 0) {
        showToast("No fresh or frozen breast milk batches in Food Inventory yet.", "info");
        return;
    }

    let pickedId = stash[0].id;
    let useOz = Math.min(stash[0]._volOz, 4);
    let draftDate = getSelectedDateISO();
    let draftTime = getNowHHMM();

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
                                    <p class="text-xs font-bold truncate">${idx === 0 ? "⭐ " : ""}${escapeHtml(it.name)}</p>
                                    <p class="text-[10.5px] muted-text">${escapeHtml(it.storage || "Fridge")}${it.milkState === "thawed" ? " • Thawed" : ""} • ⏳ ${escapeHtml(it._exp.countdownLabel)}</p>
                                </div>
                            </div>
                            <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full app-pill flex-shrink-0">${escapeHtml(formatMilkVolume(it._volOz, babyStore.volumeUnit))}</span>
                        </button>
                    `).join("")}
                </div>

                <div class="subtle-card p-3.5 space-y-3">
                    <div class="flex items-center justify-between text-xs font-bold">
                        <span>Amount to Feed ${escapeHtml(profile.name)} (oz)</span>
                        <span class="text-pink-500">Available: ${picked._volOz} oz</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <input type="number" step="0.25" min="0.25" max="${picked._volOz}" inputmode="decimal" id="stash-use-oz-inp" value="${useOz}" class="app-input flex-1 px-3 py-2 rounded-2xl text-sm font-bold">
                        <button type="button" id="stash-use-all-btn" class="btn-secondary px-3.5 py-2 rounded-full text-xs font-bold">Use All (${picked._volOz} oz)</button>
                    </div>
                    ${renderDateTimePickerRow({
                        dateId: "stash-feed-date",
                        timeId: "stash-feed-time",
                        dateVal: draftDate,
                        timeVal: draftTime
                    })}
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
            useOz = Math.max(0.25, Math.min(picked._volOz, parseFloat(ozInp.value) || 0.25));
        });

        bodyEl.querySelector("#stash-feed-date")?.addEventListener("change", (e) => { draftDate = e.target.value || draftDate; });
        bodyEl.querySelector("#stash-feed-time")?.addEventListener("change", (e) => { draftTime = e.target.value || draftTime; });
        bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
            draftDate = getTodayISO();
            draftTime = getNowHHMM();
            const dEl = bodyEl.querySelector("#stash-feed-date");
            const tEl = bodyEl.querySelector("#stash-feed-time");
            if (dEl) dEl.value = draftDate;
            if (tEl) tEl.value = draftTime;
        });

        bodyEl.querySelector("#stash-use-all-btn")?.addEventListener("click", () => {
            useOz = picked._volOz;
            if (ozInp) ozInp.value = String(picked._volOz);
        });

        bodyEl.querySelector("#stash-cancel-btn")?.addEventListener("click", closeModal);

        bodyEl.querySelector("#stash-feed-confirm-btn")?.addEventListener("click", async (e) => {
            const finalOz = Math.round(Math.max(0.25, Math.min(picked._volOz, parseFloat(ozInp?.value) || useOz)) * 100) / 100;
            const remaining = Math.round((picked._volOz - finalOz) * 10) / 10;
            const ts = resolveManualTimestamp(
                bodyEl.querySelector("#stash-feed-date")?.value || draftDate,
                bodyEl.querySelector("#stash-feed-time")?.value || draftTime
            );

            await logBabyFeedEntry(profile, {
                feedType: "bottle",
                milkKind: "Breast Milk (Stash)",
                volumeOz: finalOz,
                volumeMl: ozToMl(finalOz),
                notes: `From Liquid Gold Stash (${picked.storage || "Fridge"})`
            }, ts);

            if (remaining <= 0.1) {
                await deleteDoc(householdDocRef(state.householdId, "pantry", picked.id));
            } else {
                await updateDoc(householdDocRef(state.householdId, "pantry", picked.id), {
                    volumeOz: remaining,
                    name: formatBreastMilkTitle({ pumpedAtIso: picked._pumpedAt, volumeOz: remaining, unit: picked.volumeUnit || babyStore.volumeUnit }),
                    updatedAt: serverTimestamp()
                });
            }

            focusViewOnTimestamp(ts);
            const rect = e.currentTarget.getBoundingClientRect();
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            closeModal();
            showToast(
                remaining <= 0.1
                    ? `Fed ${finalOz} oz at ${ts.timeLabel} & cleared empty batch!`
                    : `Fed ${finalOz} oz at ${ts.timeLabel} — ${remaining} oz left in stash!`,
                "success"
            );
            if (typeof onRefresh === "function") onRefresh();
        });
    };

    openModal("🍼 Feed from Liquid Gold Stash", `<div id="use-stash-mount"></div>`, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => renderBody(bodyEl.querySelector("#use-stash-mount") || bodyEl)
    });
}

function openNightSleepEditModal(profile, dayKey, logData, onRefresh = null) {
    const initWakeDate = getSelectedDateISO(babyStore.babyWeekDate, dayKey);
    const getNightPairForWakeDate = (wakeDateISO) => {
        const dt = parseLocalDateISO(wakeDateISO);
        const wDayKey = getDayKey(dt);
        const wIdx = DAYS_ORDER.indexOf(wDayKey);
        const pKey = DAYS_ORDER[wIdx === 0 ? 6 : wIdx - 1];
        const { data: docData } = getHealthDocMeta(profile, dt);
        return { dt, wDayKey, pKey, docData, pair: (docData.sleep || {})[pKey] || { sleep: "", wake: "" } };
    };

    const initMeta = getNightPairForWakeDate(initWakeDate);

    openModal(`🌙 Night Sleep Log`, `
        <form id="bc-night-sleep-form" class="space-y-4">
            <p class="text-xs muted-text">Synced 1:1 with Health Hub's Sleep Monitor &amp; automatically feeds morning wake time into SweetSpot!</p>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">📅 Morning Wake Date</label>
                <input type="date" name="wakeDate" id="bc-ns-date" value="${escapeHtml(initWakeDate)}" required class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">🌙 Bedtime (Night Before)</label>
                    <input type="time" name="sleep" id="bc-ns-sleep" value="${escapeHtml(initMeta.pair.sleep || "")}" class="app-input w-full px-3 py-2.5 rounded-2xl text-sm font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">🌅 Morning Wake</label>
                    <input type="time" name="wake" id="bc-ns-wake" value="${escapeHtml(initMeta.pair.wake || "")}" class="app-input w-full px-3 py-2.5 rounded-2xl text-sm font-bold">
                </div>
            </div>
            <div class="flex gap-2.5">
                <button type="button" id="bc-ns-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Night Sleep</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-sm",
        onMount: (bodyEl) => {
            const dateInp = bodyEl.querySelector("#bc-ns-date");
            const sleepInp = bodyEl.querySelector("#bc-ns-sleep");
            const wakeInp = bodyEl.querySelector("#bc-ns-wake");

            dateInp?.addEventListener("change", () => {
                const next = getNightPairForWakeDate(dateInp.value || initWakeDate);
                if (sleepInp) sleepInp.value = next.pair.sleep || "";
                if (wakeInp) wakeInp.value = next.pair.wake || "";
            });

            bodyEl.querySelector("#bc-ns-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#bc-night-sleep-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const wakeDateISO = String(fd.get("wakeDate") || initWakeDate);
                const sleepVal = String(fd.get("sleep") || "");
                const wakeVal = String(fd.get("wake") || "");
                const target = getNightPairForWakeDate(wakeDateISO);
                const sleepMap = target.docData.sleep || {};
                const patch = {
                    sleep: { ...sleepMap, [target.pKey]: { sleep: sleepVal, wake: wakeVal } }
                };
                if (wakeVal && !((target.docData.lastWakeTime || {})[target.wDayKey])) {
                    patch.lastWakeTime = { ...(target.docData.lastWakeTime || {}), [target.wDayKey]: wakeVal };
                }
                await saveBabyHealthPatch(profile, patch, target.dt);
                focusViewOnTimestamp({ dt: target.dt, weekId: getWeekId(target.dt), dayKey: target.wDayKey });
                closeModal();
                showToast(`Night sleep saved for ${formatDateShort(wakeDateISO)} & synced!`, "success");
                if (typeof onRefresh === "function") onRefresh();
            });
        }
    });
}

function openEditCareEntryModal(profile, dayKey, logData, kind, entryIdx, onRefresh = null) {
    const selectedDateISO = getSelectedDateISO(babyStore.babyWeekDate, dayKey);
    const unit = babyStore.volumeUnit;

    if (kind === "nightsleep") {
        openNightSleepEditModal(profile, dayKey, logData, onRefresh);
        return;
    }

    const feedHydrationSync = (docData, dk, feedList) => {
        const stats = computeBabyFeedsNutrition(feedList);
        const weekly = { ...(docData.weeklyLog || {}) };
        const curDay = weekly[dk] || {};
        return {
            weeklyLog: {
                ...weekly,
                [dk]: { ...curDay, waterIntake: Math.max(Number(curDay.waterIntake) || 0, stats.hydrationEquivalent) }
            }
        };
    };

    if (kind === "feed" || kind === "pump") {
        const list = [...((logData.babyFeeds || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        if (cur.feedType === "nursing") {
            openModal("✏️ Edit Nursing Session", `
                <form id="bc-edit-entry-form" class="space-y-3.5">
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Side</label>
                            <select name="side" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                                ${["Left", "Right", "Both"].map((s) => `<option value="${s}" ${(cur.side || "Both") === s ? "selected" : ""}>${s}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold muted-text mb-1">Duration (mins)</label>
                            <input type="number" name="durationMins" min="1" max="180" required value="${Number(cur.durationMins) || 10}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                        </div>
                    </div>
                    ${renderDateTimePickerRow({
                        dateId: "bc-ed-date",
                        timeId: "bc-ed-time",
                        dateVal: curDate,
                        timeVal: curHHMM
                    })}
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Notes</label>
                        <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional notes...">
                    </div>
                    <div class="flex gap-2.5 pt-1">
                        <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                        <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                    </div>
                </form>
            `, {
                maxWidth: "max-w-sm",
                onMount: (bodyEl) => {
                    bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                        bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                        bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                    });
                    bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                    bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                        e.preventDefault();
                        const fd = new FormData(e.target);
                        const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                        const updated = {
                            ...cur,
                            side: String(fd.get("side") || "Both"),
                            durationMins: Math.max(1, Number(fd.get("durationMins")) || 10),
                            notes: String(fd.get("notes") || "").trim(),
                            dateISO: ts.dateISO,
                            timeHHMM: ts.hhmm,
                            loggedAt: ts.iso,
                            timeLabel: ts.timeLabel
                        };
                        await moveOrUpdateDayArrayEntry({
                            profile,
                            field: "babyFeeds",
                            oldDateObj: babyStore.babyWeekDate,
                            oldDayKey: dayKey,
                            oldIdx: entryIdx,
                            targetTs: ts,
                            updatedItem: updated,
                            extraSync: feedHydrationSync
                        });
                        closeModal();
                        showToast("Nursing session updated!", "success");
                        if (typeof onRefresh === "function") onRefresh();
                    });
                }
            });
            return;
        }

        const isPump = cur.feedType === "pumping";
        const initDisplayVol = unit === "mL" ? ozToMl(cur.volumeOz || 0) : (cur.volumeOz || 0);

        openModal(isPump ? "✏️ Edit Pumping Session" : "✏️ Edit Bottle Feed", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">${isPump ? "Pump Side" : "Milk Type"}</label>
                        ${isPump ? `
                            <select name="side" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                                ${["Double", "Left", "Right"].map((s) => `<option value="${s}" ${(cur.side || "Double") === s ? "selected" : ""}>${s}</option>`).join("")}
                            </select>
                        ` : `
                            <select name="milkKind" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                                ${["Breast Milk", "Breast Milk (Stash)", "Formula", "Whole Milk", "Mixed"].map((k) => `<option value="${k}" ${(cur.milkKind || "Breast Milk") === k ? "selected" : ""}>${k}</option>`).join("")}
                            </select>
                        `}
                    </div>
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Volume (${unit})</label>
                        <input type="number" step="${unit === "mL" ? "5" : "0.25"}" min="0.25" inputmode="decimal" name="vol" required value="${initDisplayVol}" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-bold">
                    </div>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                ${isPump ? `
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Storage</label>
                        <select name="storage" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                            ${["Counter", "Fridge", "Freezer"].map((st) => `<option value="${st}" ${(cur.storage || "Fridge") === st ? "selected" : ""}>${st}</option>`).join("")}
                        </select>
                    </div>
                ` : ""}
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Notes</label>
                    <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional notes">
                </div>
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const rawVol = parseFloat(fd.get("vol")) || 0;
                    const volOz = Math.round((unit === "mL" ? mlToOz(rawVol) : rawVol) * 100) / 100;
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                    const nextStorage = isPump ? String(fd.get("storage") || "Fridge") : "";

                    const updated = {
                        ...cur,
                        volumeOz: volOz,
                        volumeMl: ozToMl(volOz),
                        ...(isPump
                            ? { side: String(fd.get("side") || "Double"), storage: nextStorage }
                            : { milkKind: String(fd.get("milkKind") || "Breast Milk") }
                        ),
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        loggedAt: ts.iso,
                        timeLabel: ts.timeLabel
                    };

                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "babyFeeds",
                        oldDateObj: babyStore.babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated,
                        extraSync: isPump ? null : feedHydrationSync
                    });

                    if (isPump && cur.pantryItemId && state.householdId && (state.pantry || []).some((p) => p.id === cur.pantryItemId)) {
                        const milkState = nextStorage === "Freezer" ? "frozen" : "fresh";
                        const exp = computeBreastMilkExpiry(ts.iso, nextStorage, milkState);
                        await updateDoc(householdDocRef(state.householdId, "pantry", cur.pantryItemId), {
                            name: formatBreastMilkTitle({ pumpedAtIso: ts.iso, volumeOz: volOz, unit }),
                            storage: nextStorage,
                            milkState,
                            volumeOz: volOz,
                            pumpedAt: ts.iso,
                            boughtDate: ts.dateISO,
                            expiryDate: exp.expiryDate,
                            expiryIso: exp.expiryIso,
                            updatedAt: serverTimestamp()
                        });
                    }

                    closeModal();
                    showToast(isPump ? "Pumping session & stash updated!" : "Bottle feed updated!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "diaper") {
        const list = [...((logData.diaperLogs || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        openModal("✏️ Edit Diaper Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Type</label>
                    <select name="type" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                        ${DIAPER_TYPES.map((d) => `<option value="${escapeHtml(d.id)}" ${cur.type === d.id ? "selected" : ""}>${d.icon} ${escapeHtml(d.label)}</option>`).join("")}
                    </select>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Texture</label>
                        <select name="texture" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="">None</option>
                            ${DIAPER_TEXTURES.map((tx) => `<option value="${escapeHtml(tx)}" ${cur.texture === tx ? "selected" : ""}>${escapeHtml(tx)}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Color</label>
                        <select name="color" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="">None</option>
                            ${DIAPER_COLORS.map((cl) => `<option value="${escapeHtml(cl)}" ${cur.color === cl ? "selected" : ""}>${escapeHtml(cl)}</option>`).join("")}
                        </select>
                    </div>
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="creamApplied" class="app-checkbox" ${cur.creamApplied ? "checked" : ""}>
                    <span>🩹 Diaper cream / balm applied</span>
                </label>
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional notes...">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                    const updated = {
                        ...cur,
                        type: String(fd.get("type") || "wet"),
                        texture: String(fd.get("texture") || ""),
                        color: String(fd.get("color") || ""),
                        creamApplied: Boolean(fd.get("creamApplied")),
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        loggedAt: ts.iso,
                        timeLabel: ts.timeLabel
                    };
                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "diaperLogs",
                        oldDateObj: babyStore.babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated
                    });
                    closeModal();
                    showToast("Diaper log updated!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "nap") {
        const list = [...((logData.naps || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;

        openModal("✏️ Edit Nap Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">📅 Date</label>
                        <input type="date" name="date" id="bc-ed-nap-date" value="${escapeHtml(curDate)}" required class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold muted-text mb-1">Nap Label</label>
                        <input name="label" value="${escapeHtml(cur.label || `Nap ${entryIdx + 1}`)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-bold">
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-2">
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Start</label>
                        <input type="time" name="startTime" id="bc-ed-nap-start" value="${escapeHtml(cur.startTime || "")}" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">End</label>
                        <input type="time" name="endTime" id="bc-ed-nap-end" value="${escapeHtml(cur.endTime || "")}" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-bold">
                    </div>
                    <div>
                        <label class="block text-[11px] font-semibold muted-text mb-1">Mins</label>
                        <input type="number" name="mins" id="bc-ed-nap-mins" min="1" max="480" required value="${Number(cur.mins) || 45}" class="app-input w-full px-2 py-2 rounded-2xl text-xs font-bold text-center">
                    </div>
                </div>
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional note (e.g., crib nap, contact nap)">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                const sInp = bodyEl.querySelector("#bc-ed-nap-start");
                const eInp = bodyEl.querySelector("#bc-ed-nap-end");
                const mInp = bodyEl.querySelector("#bc-ed-nap-mins");
                const syncDur = () => {
                    const d = calcDurationMinsBetween(sInp?.value, eInp?.value);
                    if (d > 0 && mInp) mInp.value = String(d);
                };
                sInp?.addEventListener("change", syncDur);
                eInp?.addEventListener("change", syncDur);
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const dateVal = String(fd.get("date") || curDate);
                    let startTime = String(fd.get("startTime") || "");
                    let endTime = String(fd.get("endTime") || "");
                    const mins = Math.max(1, Number(fd.get("mins")) || calcDurationMinsBetween(startTime, endTime) || 30);

                    if (startTime && !endTime) endTime = shiftHHMM(startTime, mins);
                    else if (!startTime && endTime) startTime = shiftHHMM(endTime, -mins);

                    const anchorTime = endTime || startTime || getNowHHMM();
                    const ts = resolveManualTimestamp(dateVal, anchorTime);

                    const updated = {
                        ...cur,
                        label: String(fd.get("label") || `Nap ${entryIdx + 1}`).trim(),
                        startTime,
                        endTime: endTime || ts.hhmm,
                        mins,
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: startTime || ts.hhmm,
                        timeLabel: formatTime12h(endTime || ts.hhmm),
                        loggedAt: ts.iso
                    };

                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "naps",
                        oldDateObj: babyStore.babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated,
                        extraSync: (docData, dk, napList) => {
                            const latestWake = getLatestWakeHHMM(napList, (docData.lastWakeTime || {})[dk]);
                            return latestWake ? { lastWakeTime: { ...(docData.lastWakeTime || {}), [dk]: latestWake } } : {};
                        }
                    });
                    closeModal();
                    showToast("Nap updated & synced with Health Hub!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "potty") {
        const list = [...((logData.pottyLogs || {})[dayKey] || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        openModal("✏️ Edit Potty Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Outcome</label>
                    <select name="outcome" class="app-input w-full px-3 py-2 rounded-2xl text-sm font-semibold">
                        ${POTTY_OUTCOMES.map((po) => `<option value="${po.id}" ${cur.outcome === po.id ? "selected" : ""}>${po.icon} ${escapeHtml(po.label)}</option>`).join("")}
                    </select>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Optional note...">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));
                    const updated = {
                        ...cur,
                        outcome: String(fd.get("outcome") || "pee"),
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        loggedAt: ts.iso,
                        timeLabel: ts.timeLabel
                    };
                    await moveOrUpdateDayArrayEntry({
                        profile,
                        field: "pottyLogs",
                        oldDateObj: babyStore.babyWeekDate,
                        oldDayKey: dayKey,
                        oldIdx: entryIdx,
                        targetTs: ts,
                        updatedItem: updated
                    });
                    closeModal();
                    showToast("Potty entry updated!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
        return;
    }

    if (kind === "solid") {
        const list = [...(logData.foodDiary || [])];
        const cur = list[entryIdx];
        if (!cur) return;
        const curDate = cur.dateISO || isoToDateISO(cur.loggedAt) || selectedDateISO;
        const curHHMM = cur.timeHHMM || isoToHHMM(cur.loggedAt) || getNowHHMM();

        openModal("✏️ Edit Solid / Bite Entry", `
            <form id="bc-edit-entry-form" class="space-y-3.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Food / Puree Name</label>
                    <input name="food" required value="${escapeHtml(cur.food || "")}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Type</label>
                    <select name="mealType" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${EXTRA_FOOD_DIARY_TYPES.map((t) => `<option value="${escapeHtml(t.id)}" ${cur.mealType === t.id ? "selected" : ""}>${t.icon} ${escapeHtml(t.label)}</option>`).join("")}
                    </select>
                </div>
                ${renderDateTimePickerRow({
                    dateId: "bc-ed-date",
                    timeId: "bc-ed-time",
                    dateVal: curDate,
                    timeVal: curHHMM
                })}
                <input name="notes" value="${escapeHtml(cur.notes || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Reaction or amount...">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="bc-ed-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
                </div>
            </form>
        `, {
            maxWidth: "max-w-sm",
            onMount: (bodyEl) => {
                bodyEl.querySelector("[data-bc-reset-now]")?.addEventListener("click", () => {
                    bodyEl.querySelector("#bc-ed-date").value = getTodayISO();
                    bodyEl.querySelector("#bc-ed-time").value = getNowHHMM();
                });
                bodyEl.querySelector("#bc-ed-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#bc-edit-entry-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const food = String(fd.get("food") || "").trim();
                    if (!food) return;
                    const mealType = String(fd.get("mealType") || "Milk / Bottle / Puree");
                    const est = estimateMealNutrition(food, "snack");
                    const ts = resolveManualTimestamp(String(fd.get("date") || curDate), String(fd.get("time") || curHHMM));

                    const updated = {
                        ...cur,
                        dayKey: ts.dayKey,
                        food,
                        mealType,
                        calories: est.calories,
                        nutrients: est.nutrients,
                        notes: String(fd.get("notes") || "").trim(),
                        dateISO: ts.dateISO,
                        timeHHMM: ts.hhmm,
                        timeLabel: ts.timeLabel,
                        loggedAt: ts.iso
                    };

                    const oldWeekId = getWeekId(babyStore.babyWeekDate);
                    if (ts.weekId === oldWeekId) {
                        list[entryIdx] = updated;
                        await saveBabyHealthPatch(profile, { foodDiary: list }, babyStore.babyWeekDate);
                    } else {
                        list.splice(entryIdx, 1);
                        await saveBabyHealthPatch(profile, { foodDiary: list }, babyStore.babyWeekDate);
                        const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
                        const targetDiary = [...(targetDoc.foodDiary || []), updated];
                        await saveBabyHealthPatch(profile, { foodDiary: targetDiary }, ts.dt);
                    }

                    focusViewOnTimestamp(ts);
                    closeModal();
                    showToast("Food entry updated & nutrition synced!", "success");
                    if (typeof onRefresh === "function") onRefresh();
                });
            }
        });
    }
}

// ============================================================================
// MASTER EVENT BINDINGS (ALL 3 TABS + EXIT-PROOF NAP TIMER TICKER)
// ============================================================================

export function bindBabyCareEvents(container, navigate, ctx) {
    const { profile, dayKey, selectedDateISO, logData, canEdit } = ctx;
    const refresh = () => renderBabyCare(container, navigate, { animate: false });

    // --- Tab Switching (Care Studio / Care Story Timeline / Charts & Insights) ---
    container.querySelectorAll("[data-bc-subtab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const nextTab = btn.dataset.bcSubtab || "studio";
            if (babyStore.activeBabyTab !== nextTab) {
                babyStore.activeBabyTab = nextTab;
                refresh();
            }
        });
    });

    // --- Charts & Insights Navigation ---
    container.querySelectorAll("[data-bc-chart-period]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const p = btn.dataset.bcChartPeriod || "week";
            babyStore.chartPeriod = p;
            babyStore.chartOffset = 0;
            refresh();
        });
    });

    container.querySelector("#bc-chart-prev")?.addEventListener("click", () => {
        babyStore.chartOffset -= 1;
        refresh();
    });

    container.querySelector("#bc-chart-next")?.addEventListener("click", () => {
        if (babyStore.chartOffset < 0) {
            babyStore.chartOffset += 1;
            refresh();
        }
    });

    container.querySelector("#bc-chart-reset")?.addEventListener("click", () => {
        if (babyStore.chartOffset !== 0) {
            babyStore.chartOffset = 0;
            refresh();
        }
    });

    // --- Shared Top Bar, Unit, Week & Profile Controls ---
    container.querySelectorAll(".bc-dt-input").forEach((inp) => {
        inp.addEventListener("change", () => {
            inp.dataset.userEdited = "1";
        });
    });

    container.querySelectorAll("[data-bc-reset-now]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const [dId, tId] = String(btn.dataset.bcResetNow || "").split("|");
            const dEl = dId ? container.querySelector(`#${dId}`) : null;
            const tEl = tId ? container.querySelector(`#${tId}`) : null;
            if (dEl) {
                dEl.value = getTodayISO();
                delete dEl.dataset.userEdited;
            }
            if (tEl) {
                tEl.value = getNowHHMM();
                delete tEl.dataset.userEdited;
            }
        });
    });

    container.querySelector("#bc-prev-week")?.addEventListener("click", () => {
        babyStore.babyWeekDate = new Date(babyStore.babyWeekDate.getTime() - 7 * 86400000);
        babyStore.selectedDayOverride = null;
        refresh();
    });
    container.querySelector("#bc-next-week")?.addEventListener("click", () => {
        babyStore.babyWeekDate = new Date(babyStore.babyWeekDate.getTime() + 7 * 86400000);
        babyStore.selectedDayOverride = null;
        refresh();
    });

    container.querySelectorAll("[data-bc-unit]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.volumeUnit = btn.dataset.bcUnit === "mL" ? "mL" : "oz";
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-profile]").forEach((btn) => {
        btn.addEventListener("click", () => setActiveProfile(btn.dataset.bcProfile));
    });

    container.querySelectorAll("[data-bc-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.selectedDayOverride = btn.dataset.bcDay;
            refresh();
        });
    });

    container.querySelector("#bc-open-health-btn")?.addEventListener("click", () => navigate("health"));
    container.querySelector("#bc-open-health-nutr-btn")?.addEventListener("click", () => navigate("health"));
    container.querySelector("#bc-open-inventory-btn")?.addEventListener("click", () => navigate("meals"));
    container.querySelector("#bc-open-meals-btn")?.addEventListener("click", () => navigate("meals"));

    // --- Feeding Studio Bindings ---
    container.querySelectorAll("[data-feed-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.activeFeedTab = btn.dataset.feedMode || "bottle";
            refresh();
        });
    });

    container.querySelectorAll("[data-bottle-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.bottleMilkKind = btn.dataset.bottleKind || "Breast Milk";
            refresh();
        });
    });

    const syncBottleVolumeUI = (newOz, updateInput = true) => {
        const unit = babyStore.volumeUnit;
        babyStore.bottleOzDraft = Math.max(0.25, Math.round(newOz * 100) / 100);
        const inp = container.querySelector("#bc-bottle-custom-inp");
        const lbl = container.querySelector("#bc-bottle-vol-label");
        const alt = container.querySelector("#bc-bottle-alt-label");
        if (updateInput && inp) inp.value = String(unit === "mL" ? ozToMl(babyStore.bottleOzDraft) : babyStore.bottleOzDraft);
        if (lbl) lbl.textContent = formatMilkVolume(babyStore.bottleOzDraft, unit);
        if (alt) alt.textContent = `≈ ${unit === "mL" ? `${babyStore.bottleOzDraft} oz` : `${ozToMl(babyStore.bottleOzDraft)} mL`}`;
        container.querySelectorAll("[data-bottle-quick]").forEach((b) => {
            const raw = parseFloat(b.dataset.bottleQuick) || 0;
            const bOz = unit === "mL" ? mlToOz(raw) : raw;
            b.classList.toggle("active", Math.abs(babyStore.bottleOzDraft - bOz) < 0.15);
        });
    };

    container.querySelectorAll("[data-bottle-quick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const raw = parseFloat(btn.dataset.bottleQuick) || 4;
            syncBottleVolumeUI(babyStore.volumeUnit === "mL" ? mlToOz(raw) : raw, true);
        });
    });

    container.querySelector("#bc-bottle-step-minus")?.addEventListener("click", () => {
        const delta = babyStore.volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncBottleVolumeUI(babyStore.bottleOzDraft - delta, true);
    });
    container.querySelector("#bc-bottle-step-plus")?.addEventListener("click", () => {
        const delta = babyStore.volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncBottleVolumeUI(babyStore.bottleOzDraft + delta, true);
    });

    container.querySelector("#bc-bottle-custom-inp")?.addEventListener("input", (e) => {
        const raw = parseFloat(e.target.value);
        if (Number.isNaN(raw) || raw <= 0) return;
        syncBottleVolumeUI(babyStore.volumeUnit === "mL" ? mlToOz(raw) : raw, false);
    });

    container.querySelector("#bc-use-stash-btn")?.addEventListener("click", () => {
        openUseFromStashModal(profile, refresh);
    });

    container.querySelector("#bc-log-bottle-btn")?.addEventListener("click", async (e) => {
        const unit = babyStore.volumeUnit;
        const raw = parseFloat(container.querySelector("#bc-bottle-custom-inp")?.value) || 0;
        const oz = Math.round((unit === "mL" ? mlToOz(raw) : raw) * 100) / 100;
        if (oz <= 0) {
            showToast("Please enter a volume greater than 0.", "warning");
            return;
        }
        const notes = String(container.querySelector("#bc-bottle-notes-inp")?.value || "").trim();
        const ts = resolveManualTimestamp(
            container.querySelector("#bc-bottle-date-inp")?.value || selectedDateISO,
            container.querySelector("#bc-bottle-time-inp")?.value || getNowHHMM()
        );
        const rect = e.currentTarget.getBoundingClientRect();
        await logBabyFeedEntry(profile, {
            feedType: "bottle",
            milkKind: babyStore.bottleMilkKind,
            volumeOz: oz,
            volumeMl: ozToMl(oz),
            notes
        }, ts);
        focusViewOnTimestamp(ts);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Logged ${formatMilkVolume(oz, unit)} ${babyStore.bottleMilkKind} (${formatDateShort(ts.dateISO)}, ${ts.timeLabel})!`, "success");
        refresh();
    });

    // --- Nursing Timer Bindings ---
    const syncNursingDisplays = () => {
        const lEl = container.querySelector("#bc-nurse-left-time");
        const rEl = container.querySelector("#bc-nurse-right-time");
        const saveBtn = container.querySelector("#bc-nurse-save-btn");
        if (lEl) lEl.textContent = fmtMMSS(babyStore.nursingLeftSec);
        if (rEl) rEl.textContent = fmtMMSS(babyStore.nursingRightSec);
        if (saveBtn) {
            saveBtn.textContent = `✓ Save Live Nursing (${fmtMMSS(babyStore.nursingLeftSec + babyStore.nursingRightSec)})`;
            saveBtn.disabled = !canEdit || (babyStore.nursingLeftSec + babyStore.nursingRightSec) === 0;
        }
    };

    const toggleNursingSide = (side) => {
        if (babyStore.nursingRunning && babyStore.nursingActiveSide === side) {
            clearInterval(babyStore.nursingInterval);
            babyStore.nursingInterval = null;
            babyStore.nursingRunning = false;
        } else {
            babyStore.nursingActiveSide = side;
            babyStore.nursingRunning = true;
            clearInterval(babyStore.nursingInterval);
            babyStore.nursingInterval = setInterval(() => {
                if (babyStore.nursingActiveSide === "Left") babyStore.nursingLeftSec += 1;
                else babyStore.nursingRightSec += 1;
                syncNursingDisplays();
            }, 1000);
        }
        refresh();
    };

    if (babyStore.nursingRunning && !babyStore.nursingInterval) {
        babyStore.nursingInterval = setInterval(() => {
            if (babyStore.nursingActiveSide === "Left") babyStore.nursingLeftSec += 1;
            else babyStore.nursingRightSec += 1;
            syncNursingDisplays();
        }, 1000);
    }

    container.querySelector("#bc-nurse-left-btn")?.addEventListener("click", () => toggleNursingSide("Left"));
    container.querySelector("#bc-nurse-right-btn")?.addEventListener("click", () => toggleNursingSide("Right"));

    container.querySelector("#bc-nurse-reset-btn")?.addEventListener("click", () => {
        clearInterval(babyStore.nursingInterval);
        babyStore.nursingInterval = null;
        babyStore.nursingRunning = false;
        babyStore.nursingLeftSec = 0;
        babyStore.nursingRightSec = 0;
        refresh();
    });

    container.querySelector("#bc-nurse-save-btn")?.addEventListener("click", async (e) => {
        clearInterval(babyStore.nursingInterval);
        babyStore.nursingInterval = null;
        babyStore.nursingRunning = false;
        const leftMins = Math.round(babyStore.nursingLeftSec / 60);
        const rightMins = Math.round(babyStore.nursingRightSec / 60);
        const totalMins = Math.max(1, Math.round((babyStore.nursingLeftSec + babyStore.nursingRightSec) / 60));
        const side = babyStore.nursingLeftSec > 0 && babyStore.nursingRightSec > 0
            ? "Both"
            : (babyStore.nursingLeftSec > 0 ? "Left" : "Right");
        babyStore.nursingLeftSec = 0;
        babyStore.nursingRightSec = 0;

        const dEl = container.querySelector("#bc-nurse-date-inp");
        const tEl = container.querySelector("#bc-nurse-time-inp");
        const ts = resolveManualTimestamp(
            dEl?.value || selectedDateISO,
            tEl?.dataset.userEdited ? tEl.value : getNowHHMM()
        );
        const rect = e.currentTarget.getBoundingClientRect();

        await logBabyFeedEntry(profile, {
            feedType: "nursing",
            side,
            leftMins,
            rightMins,
            durationMins: totalMins,
            notes: side === "Both" ? `L ${leftMins}m • R ${rightMins}m` : ""
        }, ts);
        focusViewOnTimestamp(ts);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(`Logged ${totalMins}m nursing (${side}) at ${ts.timeLabel}!`, "success");
        refresh();
    });

    container.querySelector("#bc-nurse-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const mins = Math.max(1, parseInt(fd.get("mins"), 10) || 10);
        const side = String(fd.get("side") || "Both");
        const notes = String(fd.get("notes") || "").trim();
        const ts = resolveManualTimestamp(
            container.querySelector("#bc-nurse-date-inp")?.value || selectedDateISO,
            container.querySelector("#bc-nurse-time-inp")?.value || getNowHHMM()
        );
        await logBabyFeedEntry(profile, {
            feedType: "nursing",
            side,
            durationMins: mins,
            notes
        }, ts);
        focusViewOnTimestamp(ts);
        e.target.reset();
        showToast(`Logged ${mins}m nursing (${side}) on ${formatDateShort(ts.dateISO)} at ${ts.timeLabel}!`, "success");
        refresh();
    });

    // --- Pumping & Liquid Gold Bindings ---
    container.querySelectorAll("[data-pump-side]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.pumpSideMode = btn.dataset.pumpSide || "Double";
            refresh();
        });
    });

    const syncPumpVolumeUI = (newOz, updateInput = true) => {
        const unit = babyStore.volumeUnit;
        babyStore.pumpOzDraft = Math.max(0.25, Math.round(newOz * 100) / 100);
        const inp = container.querySelector("#bc-pump-custom-inp");
        const lbl = container.querySelector("#bc-pump-vol-label");
        const alt = container.querySelector("#bc-pump-alt-label");
        if (updateInput && inp) inp.value = String(unit === "mL" ? ozToMl(babyStore.pumpOzDraft) : babyStore.pumpOzDraft);
        if (lbl) lbl.textContent = formatMilkVolume(babyStore.pumpOzDraft, unit);
        if (alt) alt.textContent = `≈ ${unit === "mL" ? `${babyStore.pumpOzDraft} oz` : `${ozToMl(babyStore.pumpOzDraft)} mL`}`;
        container.querySelectorAll("[data-pump-quick]").forEach((b) => {
            const raw = parseFloat(b.dataset.pumpQuick) || 0;
            const bOz = unit === "mL" ? mlToOz(raw) : raw;
            b.classList.toggle("active", Math.abs(babyStore.pumpOzDraft - bOz) < 0.15);
        });
    };

    container.querySelectorAll("[data-pump-quick]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const raw = parseFloat(btn.dataset.pumpQuick) || 4;
            syncPumpVolumeUI(babyStore.volumeUnit === "mL" ? mlToOz(raw) : raw, true);
        });
    });

    container.querySelector("#bc-pump-step-minus")?.addEventListener("click", () => {
        const delta = babyStore.volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncPumpVolumeUI(babyStore.pumpOzDraft - delta, true);
    });
    container.querySelector("#bc-pump-step-plus")?.addEventListener("click", () => {
        const delta = babyStore.volumeUnit === "mL" ? mlToOz(15) : 0.5;
        syncPumpVolumeUI(babyStore.pumpOzDraft + delta, true);
    });

    container.querySelector("#bc-pump-custom-inp")?.addEventListener("input", (e) => {
        const raw = parseFloat(e.target.value);
        if (Number.isNaN(raw) || raw <= 0) return;
        syncPumpVolumeUI(babyStore.volumeUnit === "mL" ? mlToOz(raw) : raw, false);
    });

    container.querySelectorAll("[data-pump-storage]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.pumpStorageDest = btn.dataset.pumpStorage || "Fridge";
            refresh();
        });
    });

    container.querySelector("#bc-pump-auto-inv")?.addEventListener("change", (e) => {
        babyStore.pumpAutoInventory = e.target.checked;
    });

    const syncPumpTimer = () => {
        const el = container.querySelector("#bc-pump-timer-disp");
        if (el) el.textContent = fmtMMSS(babyStore.pumpElapsedSec);
    };
    if (babyStore.pumpRunning && !babyStore.pumpInterval) {
        babyStore.pumpInterval = setInterval(() => {
            babyStore.pumpElapsedSec += 1;
            syncPumpTimer();
        }, 1000);
    }

    container.querySelector("#bc-pump-timer-btn")?.addEventListener("click", () => {
        if (babyStore.pumpRunning) {
            clearInterval(babyStore.pumpInterval);
            babyStore.pumpInterval = null;
            babyStore.pumpRunning = false;
        } else {
            babyStore.pumpRunning = true;
            babyStore.pumpInterval = setInterval(() => {
                babyStore.pumpElapsedSec += 1;
                syncPumpTimer();
            }, 1000);
        }
        refresh();
    });

    container.querySelector("#bc-log-pump-btn")?.addEventListener("click", async (e) => {
        const unit = babyStore.volumeUnit;
        clearInterval(babyStore.pumpInterval);
        babyStore.pumpInterval = null;
        babyStore.pumpRunning = false;
        const raw = parseFloat(container.querySelector("#bc-pump-custom-inp")?.value) || 0;
        const oz = Math.round((unit === "mL" ? mlToOz(raw) : raw) * 100) / 100;
        if (oz <= 0) {
            showToast("Please enter a pumped volume greater than 0.", "warning");
            return;
        }

        const durMins = babyStore.pumpElapsedSec > 0 ? Math.max(1, Math.round(babyStore.pumpElapsedSec / 60)) : 0;
        babyStore.pumpElapsedSec = 0;

        const dEl = container.querySelector("#bc-pump-date-inp");
        const tEl = container.querySelector("#bc-pump-time-inp");
        const ts = resolveManualTimestamp(
            dEl?.value || selectedDateISO,
            tEl?.value || getNowHHMM()
        );
        const pumpedAtIso = ts.iso;
        const rect = e.currentTarget.getBoundingClientRect();
        let pantryItemId = "";

        if (babyStore.pumpAutoInventory && state.householdId) {
            const milkState = babyStore.pumpStorageDest === "Freezer" ? "frozen" : "fresh";
            const exp = computeBreastMilkExpiry(pumpedAtIso, babyStore.pumpStorageDest, milkState);
            const title = formatBreastMilkTitle({ pumpedAtIso, volumeOz: oz, unit });
            const ref = await addDoc(householdCol(state.householdId, "pantry"), {
                name: title,
                category: BREAST_MILK_CATEGORY,
                isBreastMilk: true,
                storage: babyStore.pumpStorageDest,
                milkState,
                quantity: 1,
                unit: babyStore.pumpStorageDest === "Freezer" ? "bag" : "bottle",
                volumeOz: oz,
                volumeUnit: unit,
                pumpedAt: pumpedAtIso,
                boughtDate: ts.dateISO,
                expiryDate: exp.expiryDate,
                expiryIso: exp.expiryIso,
                profileId: profile.id,
                productIcon: "baby",
                notes: `Pumped (${babyStore.pumpSideMode}${durMins ? ` • ${durMins}m` : ""}) • ${exp.ruleLabel}`,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            pantryItemId = ref.id;
        }

        await logBabyFeedEntry(profile, {
            feedType: "pumping",
            side: babyStore.pumpSideMode,
            volumeOz: oz,
            volumeMl: ozToMl(oz),
            durationMins: durMins,
            storage: babyStore.pumpStorageDest,
            pantryItemId,
            notes: babyStore.pumpAutoInventory ? `Added to Food Inventory (${babyStore.pumpStorageDest})` : ""
        }, ts);

        focusViewOnTimestamp(ts);
        createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        showToast(
            babyStore.pumpAutoInventory
                ? `Logged ${formatMilkVolume(oz, unit)} pumped (${formatDateShort(ts.dateISO)}, ${ts.timeLabel}) & stocked in ${babyStore.pumpStorageDest}!`
                : `Logged ${formatMilkVolume(oz, unit)} pumping session (${ts.timeLabel})!`,
            "success"
        );
        refresh();
    });

    container.querySelector("#bc-open-combine-btn")?.addEventListener("click", () => {
        openCombineBreastMilkModal({ preferredUnit: babyStore.volumeUnit });
    });

    // --- Solids Logger ---
    container.querySelector("#bc-solids-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const food = String(fd.get("food") || "").trim();
        if (!food) return;
        const notes = String(fd.get("notes") || "").trim();
        const ts = resolveManualTimestamp(
            String(fd.get("date") || selectedDateISO),
            String(fd.get("time") || getNowHHMM())
        );
        const est = estimateMealNutrition(food, "snack");
        const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
        const allDiary = [...(targetDoc.foodDiary || [])];
        allDiary.push({
            id: `fd_${Date.now()}`,
            dayKey: ts.dayKey,
            mealType: "Milk / Bottle / Puree",
            food,
            calories: est.calories,
            nutrients: est.nutrients,
            notes,
            dateISO: ts.dateISO,
            timeHHMM: ts.hhmm,
            timeLabel: ts.timeLabel,
            loggedAt: ts.iso
        });
        await saveBabyHealthPatch(profile, { foodDiary: allDiary }, ts.dt);
        focusViewOnTimestamp(ts);
        e.target.reset();
        showToast(`Logged "${food}" (${formatDateShort(ts.dateISO)}, ${ts.timeLabel}) — synced!`, "success");
        refresh();
    });

    // --- Sleep & Exit-Proof Persistent Live Nap Timer ---
    container.querySelector("#bc-edit-night-sleep-btn")?.addEventListener("click", () => {
        openNightSleepEditModal(profile, dayKey, logData, refresh);
    });

    container.querySelector("#bc-last-wake-inp")?.addEventListener("change", async (e) => {
        const val = e.target.value || "";
        await saveBabyHealthPatch(profile, {
            lastWakeTime: { ...(logData.lastWakeTime || {}), [dayKey]: val }
        });
        refresh();
    });

    const syncPersistentNapDisplay = () => {
        const live = getActiveNapState(profile);
        const el = document.getElementById("bc-nap-timer-disp");
        const saveBtn = document.getElementById("bc-nap-save-btn");
        const bannerChip = document.getElementById("bc-banner-nap-chip");
        if (el) el.textContent = fmtMMSS(live.elapsedSec);
        if (bannerChip) bannerChip.textContent = `Napping ${fmtMMSS(live.elapsedSec)}`;
        if (saveBtn) saveBtn.disabled = !canEdit || live.elapsedSec === 0;
    };

    if (babyStore.napInterval) {
        clearInterval(babyStore.napInterval);
        babyStore.napInterval = null;
    }

    const currentNapLive = getActiveNapState(profile);
    if (currentNapLive.running) {
        syncPersistentNapDisplay();
        babyStore.napInterval = setInterval(syncPersistentNapDisplay, 1000);
    }

    if (!babyStore.napVisibilityBound) {
        babyStore.napVisibilityBound = true;
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && state.activeView === "baby-care") {
                const activeP = state.profiles.find((p) => p.id === (state.activeProfileId !== "all" ? state.activeProfileId : p.id));
                if (!activeP) return;
                const live = getActiveNapState(activeP);
                const el = document.getElementById("bc-nap-timer-disp");
                const bannerChip = document.getElementById("bc-banner-nap-chip");
                if (el && (live.running || live.elapsedSec > 0)) el.textContent = fmtMMSS(live.elapsedSec);
                if (bannerChip && live.running) bannerChip.textContent = `Napping ${fmtMMSS(live.elapsedSec)}`;
            }
        });
    }

    container.querySelector("#bc-nap-toggle-btn")?.addEventListener("click", async () => {
        await togglePersistentNapTimer(profile);
        refresh();
    });

    container.querySelector("#bc-nap-reset-btn")?.addEventListener("click", async () => {
        await clearPersistentNapTimer(profile);
        showToast("Live nap timer cleared.", "info");
        refresh();
    });

    const saveNapEntry = async ({ mins, label = "", dateISO = selectedDateISO, startTime = "", endTime = "" }) => {
        const finalMins = Math.max(1, Number(mins) || 30);
        let finalStart = startTime;
        let finalEnd = endTime;

        if (!finalStart && !finalEnd) {
            finalEnd = getNowHHMM();
            finalStart = shiftHHMM(finalEnd, -finalMins);
        } else if (finalStart && !finalEnd) {
            finalEnd = shiftHHMM(finalStart, finalMins);
        } else if (!finalStart && finalEnd) {
            finalStart = shiftHHMM(finalEnd, -finalMins);
        }

        const ts = resolveManualTimestamp(dateISO, finalEnd);
        const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
        const existingNaps = [...((targetDoc.naps || {})[ts.dayKey] || [])];
        const finalLabel = label || (existingNaps.length === 0 ? "Morning Nap" : existingNaps.length === 1 ? "Afternoon Nap" : `Nap ${existingNaps.length + 1}`);

        existingNaps.push({
            id: `nap_${Date.now()}`,
            label: finalLabel,
            mins: finalMins,
            startTime: finalStart,
            endTime: finalEnd,
            dateISO: ts.dateISO,
            timeHHMM: finalStart || ts.hhmm,
            timeLabel: formatTime12h(finalEnd),
            loggedAt: ts.iso
        });

        const latestWake = getLatestWakeHHMM(existingNaps, (targetDoc.lastWakeTime || {})[ts.dayKey]);
        await saveBabyHealthPatch(profile, {
            naps: { ...(targetDoc.naps || {}), [ts.dayKey]: existingNaps },
            lastWakeTime: { ...(targetDoc.lastWakeTime || {}), [ts.dayKey]: latestWake || finalEnd }
        }, ts.dt);

        focusViewOnTimestamp(ts);
        showToast(`Logged ${finalLabel} (${finalMins}m • ${formatTime12h(finalStart)}–${formatTime12h(finalEnd)})!`, "success");
        refresh();
    };

    container.querySelector("#bc-nap-save-btn")?.addEventListener("click", async () => {
        const snap = getActiveNapState(profile);
        if (snap.elapsedSec <= 0) return;
        const mins = Math.max(1, Math.round(snap.elapsedSec / 60));
        const startHHMM = isoToHHMM(snap.startedAtIso);
        const endHHMM = getNowHHMM();
        await clearPersistentNapTimer(profile);
        await saveNapEntry({ mins, dateISO: getTodayISO(), startTime: startHHMM, endTime: endHHMM });
    });

    container.querySelectorAll("[data-bc-quick-nap]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const dVal = container.querySelector("#bc-mnap-date")?.value || selectedDateISO;
            const eVal = container.querySelector("#bc-mnap-end")?.value || getNowHHMM();
            saveNapEntry({ mins: Number(btn.dataset.bcQuickNap) || 45, dateISO: dVal, endTime: eVal });
        });
    });

    const mnapDate = container.querySelector("#bc-mnap-date");
    const mnapStart = container.querySelector("#bc-mnap-start");
    const mnapEnd = container.querySelector("#bc-mnap-end");
    const mnapMins = container.querySelector("#bc-mnap-mins");

    const syncManualNapMins = () => {
        const d = calcDurationMinsBetween(mnapStart?.value, mnapEnd?.value);
        if (d > 0 && mnapMins) mnapMins.value = String(d);
    };
    mnapStart?.addEventListener("change", syncManualNapMins);
    mnapEnd?.addEventListener("change", syncManualNapMins);
    mnapMins?.addEventListener("change", () => {
        const m = parseInt(mnapMins.value, 10) || 0;
        if (m <= 0) return;
        if (mnapStart?.value && !mnapEnd?.value) {
            mnapEnd.value = shiftHHMM(mnapStart.value, m);
        } else if (!mnapStart?.value && mnapEnd?.value) {
            mnapStart.value = shiftHHMM(mnapEnd.value, -m);
        }
    });

    container.querySelector("#bc-mnap-now-btn")?.addEventListener("click", () => {
        if (mnapDate) mnapDate.value = getTodayISO();
        if (mnapEnd) mnapEnd.value = getNowHHMM();
        syncManualNapMins();
    });

    container.querySelector("#bc-nap-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const dateISO = String(fd.get("date") || selectedDateISO);
        const startTime = String(fd.get("startTime") || "");
        const endTime = String(fd.get("endTime") || "");
        const mins = Math.max(1, parseInt(fd.get("mins"), 10) || calcDurationMinsBetween(startTime, endTime) || 30);
        const label = String(fd.get("label") || "").trim();
        await saveNapEntry({ mins, label, dateISO, startTime, endTime });
    });

    container.querySelectorAll("[data-bc-del-nap]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.bcDelNap);
            const list = [...((logData.naps || {})[dayKey] || [])];
            list.splice(idx, 1);
            await saveBabyHealthPatch(profile, { naps: { ...(logData.naps || {}), [dayKey]: list } });
            showToast("Nap removed.", "info");
            refresh();
        });
    });

    // --- Diaper, Potty & Allergen Watch Bindings ---
    container.querySelectorAll("[data-dp-texture]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const val = btn.dataset.dpTexture;
            babyStore.diaperTextureDraft = babyStore.diaperTextureDraft === val ? "" : val;
            container.querySelectorAll("[data-dp-texture]").forEach((b) => b.classList.toggle("active", b.dataset.dpTexture === babyStore.diaperTextureDraft));
        });
    });

    container.querySelectorAll("[data-dp-color]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const val = btn.dataset.dpColor;
            babyStore.diaperColorDraft = babyStore.diaperColorDraft === val ? "" : val;
            container.querySelectorAll("[data-dp-color]").forEach((b) => b.classList.toggle("active", b.dataset.dpColor === babyStore.diaperColorDraft));
        });
    });

    container.querySelector("#bc-dp-cream")?.addEventListener("change", (e) => {
        babyStore.diaperCreamDraft = e.target.checked;
    });

    container.querySelectorAll("[data-bc-diaper-log]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const type = btn.dataset.bcDiaperLog;
            const dEl = container.querySelector("#bc-dp-date-inp");
            const tEl = container.querySelector("#bc-dp-time-inp");
            const ts = resolveManualTimestamp(
                dEl?.dataset.userEdited ? dEl.value : selectedDateISO,
                tEl?.dataset.userEdited ? tEl.value : getNowHHMM()
            );
            const { data: targetDoc } = getHealthDocMeta(profile, ts.dt);
            const prev = targetDoc.diaperLogs || {};
            const dayList = [...(prev[ts.dayKey] || [])];
            const rect = e.currentTarget.getBoundingClientRect();
            dayList.push({
                id: `dp_${Date.now()}`,
                type,
                texture: babyStore.diaperTextureDraft,
                color: babyStore.diaperColorDraft,
                creamApplied: babyStore.diaperCreamDraft,
                dateISO: ts.dateISO,
                timeHHMM: ts.hhmm,
                timeLabel: ts.timeLabel,
                loggedAt: ts.iso
            });
            babyStore.diaperTextureDraft = "";
            babyStore.diaperColorDraft = "";
            babyStore.diaperCreamDraft = false;

            await saveBabyHealthPatch(profile, { diaperLogs: { ...prev, [ts.dayKey]: dayList } }, ts.dt);
            focusViewOnTimestamp(ts);
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast(`Logged ${type} diaper (${ts.timeLabel})!`, "success");
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-potty-log]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            const outcome = btn.dataset.bcPottyLog;
            const ts = resolveManualTimestamp(selectedDateISO, getNowHHMM());
            const prev = logData.pottyLogs || {};
            const dayList = [...(prev[dayKey] || [])];
            const rect = e.currentTarget.getBoundingClientRect();
            dayList.push({
                id: `pt_${Date.now()}`,
                outcome,
                dateISO: ts.dateISO,
                timeHHMM: ts.hhmm,
                timeLabel: ts.timeLabel,
                loggedAt: ts.iso
            });
            await saveBabyHealthPatch(profile, { pottyLogs: { ...prev, [dayKey]: dayList } });
            createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            showToast("Potty progress logged! ⭐", "success");
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-allergen]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            if (!state.householdId) return;
            const id = btn.dataset.bcAllergen;
            const curMap = { ...(profile.allergenWatch || {}) };
            const nextState = (curMap[id] || "none") === "none" ? "safe" : curMap[id] === "safe" ? "watch" : "none";
            curMap[id] = nextState;
            const rect = e.currentTarget.getBoundingClientRect();
            await updateDoc(householdDocRef(state.householdId, "profiles", profile.id), {
                allergenWatch: curMap,
                updatedAt: serverTimestamp()
            });
            if (nextState === "safe") {
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
        });
    });

    // --- Care Story Timeline Filters, Edit & Delete Bindings ---
    container.querySelectorAll("[data-bc-tl-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.timelineFilter = btn.dataset.bcTlFilter || "all";
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-tl-sort]").forEach((btn) => {
        btn.addEventListener("click", () => {
            babyStore.timelineSortOrder = btn.dataset.bcTlSort === "asc" ? "asc" : "desc";
            refresh();
        });
    });

    container.querySelectorAll("[data-bc-edit-kind]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            openEditCareEntryModal(profile, dayKey, logData, btn.dataset.bcEditKind, Number(btn.dataset.bcEditIdx), refresh);
        });
    });

    container.querySelectorAll("[data-bc-del-kind]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const kind = btn.dataset.bcDelKind;
            const idx = Number(btn.dataset.bcDelIdx);
            const ok = await confirmDeleteModal({
                title: kind === "nightsleep" ? "Clear night sleep?" : "Delete care log?",
                itemName: kind === "nightsleep" ? "Night sleep log" : "Selected entry"
            });
            if (!ok) return;

            if (kind === "nightsleep") {
                const dIdx = DAYS_ORDER.indexOf(dayKey);
                const pKey = DAYS_ORDER[dIdx === 0 ? 6 : dIdx - 1];
                const sleepMap = { ...(logData.sleep || {}) };
                sleepMap[pKey] = { sleep: "", wake: "" };
                await saveBabyHealthPatch(profile, { sleep: sleepMap });
            } else if (kind === "feed" || kind === "pump") {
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
            } else if (kind === "solid") {
                const list = [...(logData.foodDiary || [])];
                list.splice(idx, 1);
                await saveBabyHealthPatch(profile, { foodDiary: list });
            }
            showToast("Care log removed.", "info");
            refresh();
        });
    });
}
