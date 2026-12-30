// ============================================================================
// NestKnot — Work, Projects, Time & Schedule Studio (Modals, Drag & Actions)
// Private-by-Default Vault Writes + Team Board Invites + Shared Schedules/Deadlines
// Exports: bindWorkEvents, openProjectCardDetailModal
// ============================================================================

import {
    householdCol,
    householdDocRef,
    privateCol,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../../firebase.js";

import {
    state,
    saveUserPrefs,
    getTodayISO,
    getPersonalWorkProfileId,
    resolveSchoolWorkDocRef,
    resolveExtraDocRef,
    formatDateShort,
    formatTime12h,
    formatCurrency,
    renderLocationLinkHtml,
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
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../../avatars.js";

import {
    renderMemberBadge
} from "./work-detail.js";

import {
    workStore,
    COLOR_SWATCHES,
    TEAM_AVATAR_CHOICES,
    BOARD_BACKDROPS,
    CARD_COVER_PRESETS,
    CARD_COVER_PATTERNS,
    LIST_COLOR_THEMES,
    PRIORITY_OPTIONS,
    DEFAULT_WORKSTREAMS,
    DEFAULT_SCHEDULE_STATUSES,
    TIME_CATEGORIES,
    WEEKDAYS,
    WEEKDAY_SHORT,
    stopBoardAutoScroll,
    getBoardsData,
    isBoardOwner,
    isBoardShared,
    ensureBoardPersisted,
    createWorkBoardDoc,
    updateWorkBoardDoc,
    deleteWorkBoardDoc,
    syncBoardTeamMembership,
    getHouseholdAccountsForInvite,
    getAllCardLabels,
    saveCardLabels,
    getBoardMembers,
    getPriorityMeta,
    resolveCardCoverVisual,
    resolveWorkstreamMeta,
    resolveStatusMeta,
    getCardChecklists,
    getCardLinks,
    getCardActivity,
    getCardWorkStats,
    createActivityEntry,
    formatRelativeTime,
    safeCssEscape,
    safeHref,
    fmtHHMMSS,
    fmtDurationHuman,
    fmtDecimalHours,
    getWeekdayNameFromISO,
    getNowHHMM,
    parseTimeToMins,
    minsToHHMM,
    calcTimeRangeDuration,
    getWeekDaysForOffset,
    formatWeekSpanLabel,
    computeScopedDates,
    computeRingOffset,
    renderWork
} from "./work.js";

// ============================================================================
// LIVE STOPWATCH & MANUAL DURATION DOM SYNC
// ============================================================================

function syncLiveStopwatchDom() {
    const clk = document.getElementById("wk-tt-clock-display");
    if (clk) clk.textContent = fmtHHMMSS(workStore.ttElapsedSec);

    const brkEl = document.getElementById("wk-tt-break-display");
    if (brkEl) {
        brkEl.textContent = `☕ Break ${fmtHHMMSS(workStore.ttBreakSec)}`;
        brkEl.classList.toggle("hidden", !workStore.ttOnBreak && workStore.ttBreakSec === 0);
    }

    const ring = document.getElementById("wk-tt-ring-progress");
    if (ring) {
        const activeSec = workStore.ttOnBreak ? workStore.ttBreakSec : workStore.ttElapsedSec;
        ring.style.strokeDashoffset = computeRingOffset(activeSec).toFixed(2);
    }

    const sub = document.getElementById("wk-tt-clock-sub");
    if (sub) {
        if (workStore.ttRunning && workStore.ttOnBreak) {
            sub.textContent = "☕ On Break — work timer paused";
        } else if (workStore.ttRunning) {
            sub.textContent = workStore.ttLiveStartTime ? `Clocked in at ${formatTime12h(workStore.ttLiveStartTime)}` : "Live session";
        } else if (workStore.ttElapsedSec > 0) {
            sub.textContent = "Paused • Ready to save";
        } else {
            sub.textContent = "Press Start to clock in";
        }
    }
}

function syncManualDurationPreview(container) {
    const previewEl = container.querySelector("#wk-tt-calc-duration-badge");
    const submitBtn = container.querySelector("#wk-tt-manual-submit-btn");
    const calc = calcTimeRangeDuration(workStore.ttManualStartTime, workStore.ttManualEndTime);
    const brk = Math.max(0, Number(workStore.ttManualBreakMins) || 0);
    const netMins = calc.valid ? (calc.mins - brk) : 0;
    const isValid = calc.valid && netMins > 0;

    if (previewEl) {
        if (isValid) {
            previewEl.innerHTML = `
                <span class="font-mono font-extrabold text-sm">${fmtDurationHuman(netMins)}</span>
                <span class="text-[11px] opacity-75 font-semibold">(${fmtDecimalHours(netMins)})</span>
                ${brk > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">−${brk}m brk</span>` : ""}
                ${calc.overnight ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-500">+1d</span>` : ""}
            `;
            previewEl.classList.remove("text-rose-500");
        } else {
            previewEl.innerHTML = `<span class="text-xs font-bold">${calc.valid ? "Break exceeds duration" : "End time must differ from start"}</span>`;
            previewEl.classList.add("text-rose-500");
        }
    }
    if (submitBtn) submitBtn.disabled = !isValid;
}

function startStopwatchLoop() {
    if (workStore.ttInterval) clearInterval(workStore.ttInterval);
    if (!workStore.ttLiveStartTime || workStore.ttElapsedSec === 0) {
        workStore.ttLiveStartTime = getNowHHMM();
    }
    workStore.ttRunning = true;
    workStore.ttInterval = setInterval(() => {
        if (workStore.ttOnBreak) workStore.ttBreakSec++;
        else workStore.ttElapsedSec++;
        syncLiveStopwatchDom();
    }, 1000);
}

// ============================================================================
// EXACT 2-COLUMN PROJECT CARD DETAIL MODAL (COVER STUDIO + EDIT LABELS + PRO)
// ============================================================================

export function openProjectCardDetailModal(cardObj, ctx, container, navigate) {
    if (!cardObj || !state.householdId) return;

    const boards = getBoardsData();
    let cardBoard = boards.find((b) => b.id === cardObj.boardId) || boards[0];
    const lists = cardBoard.lists || [];

    const liveCard = {
        ...cardObj,
        boardId: cardBoard.id,
        listId: lists.some((l) => l.id === (cardObj.listId || cardObj.stage)) ? (cardObj.listId || cardObj.stage) : (lists[0]?.id || "list_intake"),
        description: cardObj.description ?? cardObj.notes ?? "",
        priority: cardObj.priority || "none",
        labels: Array.isArray(cardObj.labels) ? [...cardObj.labels] : [],
        memberIds: Array.isArray(cardObj.memberIds) ? [...cardObj.memberIds] : [],
        checklists: getCardChecklists(cardObj),
        links: getCardLinks(cardObj),
        activity: getCardActivity(cardObj).map((a) => ({ ...a })),
        watching: Boolean(cardObj.watching),
        completed: Boolean(cardObj.completed),
        coverColor: String(cardObj.coverColor || ""),
        coverPattern: String(cardObj.coverPattern || "none"),
        coverMode: cardObj.coverMode === "full" ? "full" : "banner",
        client: String(cardObj.client || ""),
        permitNumber: String(cardObj.permitNumber || ""),
        location: String(cardObj.location || ""),
        estimatedHours: Number(cardObj.estimatedHours) || 0,
        startDate: String(cardObj.startDate || ""),
        dueDate: String(cardObj.dueDate || "")
    };

    let openPanel = ""; // "" | "labels" | "priority" | "details" | "dates" | "checklist" | "members" | "link" | "cover"
    let replyToText = "";
    let newLabelColor = "#14b8a6";
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";
    let newMemberAvatar = TEAM_AVATAR_CHOICES[0];

    const canDeleteCard = liveCard._storage === "private"
        || !liveCard.ownerUid
        || liveCard.ownerUid === state.userId
        || liveCard.createdBy === state.userId;

    const persistCard = async (extraPatch = {}, activityMsg = "") => {
        const docRef = resolveSchoolWorkDocRef(liveCard);
        if (!docRef) return;
        if (activityMsg) {
            liveCard.activity.unshift(createActivityEntry("system", activityMsg));
        }
        const totalCl = liveCard.checklists.reduce((s, cl) => s + cl.items.length, 0);
        const doneCl = liveCard.checklists.reduce((s, cl) => s + cl.items.filter((i) => i.done).length, 0);
        const progress = totalCl > 0 ? Math.round((doneCl / totalCl) * 100) : (liveCard.completed ? 100 : 15);

        const payload = {
            title: liveCard.title,
            boardId: liveCard.boardId,
            listId: liveCard.listId,
            stage: liveCard.listId,
            description: liveCard.description,
            notes: liveCard.description,
            priority: liveCard.priority,
            labels: liveCard.labels,
            memberIds: liveCard.memberIds,
            checklists: liveCard.checklists,
            links: liveCard.links,
            activity: liveCard.activity.slice(0, 80),
            watching: liveCard.watching,
            completed: liveCard.completed,
            coverColor: liveCard.coverColor,
            coverPattern: liveCard.coverPattern,
            coverMode: liveCard.coverMode,
            client: liveCard.client,
            permitNumber: liveCard.permitNumber,
            location: liveCard.location,
            estimatedHours: liveCard.estimatedHours,
            startDate: liveCard.startDate,
            dueDate: liveCard.dueDate,
            progress,
            updatedAt: serverTimestamp(),
            ...extraPatch
        };

        await updateDoc(docRef, payload);
    };

    const resolveActivityAvatar = (act, allMembers) => {
        if (act.authorAvatar || act.authorPhotoUrl) {
            return renderAnimatedAvatar(act.authorAvatar || "🐻", {
                size: "xs",
                photoUrl: act.authorPhotoUrl || "",
                name: act.authorName || "Member",
                interactive: false,
                className: "!w-7 !h-7 flex-shrink-0 mt-0.5"
            });
        }
        const match = allMembers.find((m) => m.name.toLowerCase() === String(act.authorName || "").toLowerCase());
        return renderAnimatedAvatar(match?.avatar || "🐻", {
            size: "xs",
            photoUrl: match?.photoUrl || "",
            name: act.authorName || "Member",
            interactive: false,
            className: "!w-7 !h-7 flex-shrink-0 mt-0.5"
        });
    };

    const renderBody = (bodyEl) => {
        const freshBoards = getBoardsData();
        cardBoard = freshBoards.find((b) => b.id === cardBoard.id) || cardBoard;
        const allLabels = getAllCardLabels(cardBoard);
        const allMembers = getBoardMembers(cardBoard);
        const currentList = lists.find((l) => l.id === liveCard.listId) || lists[0];
        const prioMeta = getPriorityMeta(liveCard.priority);
        const cover = resolveCardCoverVisual(liveCard);
        const activeLabels = liveCard.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const activeMembers = liveCard.memberIds.map((id) => allMembers.find((x) => x.id === id)).filter(Boolean);
        const workStats = getCardWorkStats(liveCard, ctx.timeLogs || [], ctx.workSchedule || []);

        const visibleActivity = workStore.showActivityDetails
            ? liveCard.activity
            : liveCard.activity.filter((a) => a.type === "comment");

        const hasDetailsSet = Boolean(liveCard.client || liveCard.permitNumber || liveCard.location || liveCard.estimatedHours > 0);

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <!-- Luminous Cover Studio Hero -->
                ${cover ? `
                    <div class="wk-cd-cover-hero ${cover.patternCls} -mx-1 -mt-1" style="background:${escapeHtml(cover.css)};">
                        <button type="button" data-cd-panel="cover" class="px-2.5 py-1 rounded-full bg-black/30 hover:bg-black/45 text-white text-[10px] font-extrabold backdrop-blur-sm cursor-pointer">
                            🎨 Edit Cover
                        </button>
                    </div>
                ` : ""}

                <!-- Top Header Row -->
                <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
                    <div class="flex flex-wrap items-center gap-2">
                        <select id="cd-list-select" class="app-input px-3 py-1.5 rounded-xl text-xs font-extrabold">
                            ${lists.map((l) => `<option value="${escapeHtml(l.id)}" ${l.id === liveCard.listId ? "selected" : ""}>${escapeHtml(l.label)}</option>`).join("")}
                        </select>
                        <span class="text-[10.5px] font-bold px-2.5 py-1 rounded-xl subtle-card muted-text">
                            ${isBoardShared(cardBoard) ? `👥 Shared (${cardBoard.memberUids.length})` : "🔒 Private"}
                        </span>
                        <button type="button" id="cd-watch-btn" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${liveCard.watching ? "bg-indigo-500/20 border-indigo-400/50 text-indigo-600 dark:text-indigo-300" : "subtle-card muted-text"}">
                            👁 ${liveCard.watching ? "Watching" : "Watch"}
                        </button>
                        <button type="button" data-cd-panel="cover" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "cover" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">
                            🎨 Cover
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" id="cd-track-time-btn" class="btn-primary px-3 py-1.5 rounded-full text-[11px] font-extrabold">▶ Track Time</button>
                        <button type="button" id="cd-copy-card-btn" class="btn-secondary px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Duplicate card">⧉ Copy</button>
                        ${canDeleteCard ? `<button type="button" id="cd-delete-card-btn" class="btn-danger px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Delete card">🗑</button>` : ""}
                    </div>
                </div>

                <!-- COVER STUDIO PANEL -->
                ${openPanel === "cover" ? `
                    <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-extrabold">🎨 Card Cover Studio</span>
                            <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                        </div>

                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Luminous Gradients</p>
                            <div class="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                                <button type="button" data-cd-set-cover="" class="h-8 rounded-xl border text-[10px] font-bold btn-secondary ${!liveCard.coverColor ? "ring-2 ring-teal-400" : ""}">None</button>
                                ${CARD_COVER_PRESETS.map((cp) => `
                                    <button
                                        type="button"
                                        data-cd-set-cover="${cp.id}"
                                        title="${escapeHtml(cp.label)}"
                                        class="h-8 rounded-xl border-2 cursor-pointer transition-transform hover:scale-105 ${liveCard.coverColor === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}"
                                        style="background:${cp.css};"
                                    ></button>
                                `).join("")}
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text mr-1">Solids:</span>
                            ${COLOR_SWATCHES.map((hex) => `
                                <button type="button" data-cd-set-cover="${hex}" class="w-5 h-5 rounded-full border-2 cursor-pointer ${liveCard.coverColor === hex ? "border-white ring-2 ring-teal-400 scale-110" : "border-white/40"}" style="background:${hex};"></button>
                            `).join("")}
                        </div>

                        ${liveCard.coverColor ? `
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                                <div class="space-y-1">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Pattern Overlay</span>
                                    <div class="flex flex-wrap gap-1">
                                        ${CARD_COVER_PATTERNS.map((pat) => `
                                            <button type="button" data-cd-set-pattern="${pat.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveCard.coverPattern === pat.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(pat.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>
                                <div class="space-y-1">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Card Display Style</span>
                                    <div class="flex flex-wrap gap-1">
                                        <button type="button" data-cd-set-cover-mode="banner" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveCard.coverMode === "banner" ? "btn-primary" : "btn-secondary"}">Top Banner</button>
                                        <button type="button" data-cd-set-cover-mode="full" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveCard.coverMode === "full" ? "btn-primary" : "btn-secondary"}">✨ Full Tinted Glass</button>
                                    </div>
                                </div>
                            </div>
                        ` : ""}
                    </div>
                ` : ""}

                <!-- EXACT 2-COLUMN BODY -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

                    <!-- LEFT COLUMN (7 cols) -->
                    <div class="lg:col-span-7 space-y-4">
                        <div class="flex items-start gap-2.5">
                            <button
                                type="button"
                                id="cd-toggle-complete"
                                class="wk-card-check-btn mt-1.5 !w-5 !h-5 !text-xs ${liveCard.completed ? "is-done" : ""}"
                                title="${liveCard.completed ? "Mark incomplete" : "Mark complete"}"
                            >${liveCard.completed ? "✓" : ""}</button>
                            <input
                                id="cd-title-input"
                                value="${escapeHtml(liveCard.title)}"
                                class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none ${liveCard.completed ? "line-through opacity-70" : ""}"
                                placeholder="Card title..."
                            >
                        </div>

                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-cd-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-cd-panel="details" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "details" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📋 Details</button>
                            <button type="button" data-cd-panel="dates" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "dates" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🕒 Dates</button>
                            <button type="button" data-cd-panel="checklist" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "checklist" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">☑️ Checklist</button>
                            <button type="button" data-cd-panel="members" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "members" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">👥 Members</button>
                            <button type="button" data-cd-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 URL Link</button>
                        </div>

                        <div class="flex flex-wrap items-start gap-4 pt-1">
                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Labels</p>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${activeLabels.map((lb) => `
                                        <button type="button" data-cd-panel="labels" class="wk-label-pill !text-[11px] !py-1 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">
                                            ${escapeHtml(lb.label)}
                                        </button>
                                    `).join("")}
                                    <button type="button" data-cd-panel="labels" class="w-7 h-7 rounded-lg subtle-card font-extrabold text-sm flex items-center justify-center cursor-pointer" title="Toggle, Edit or Delete Labels">+</button>
                                </div>
                            </div>

                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Priority</p>
                                <button
                                    type="button"
                                    data-cd-panel="priority"
                                    class="px-3 py-1 rounded-lg text-xs font-extrabold text-white cursor-pointer shadow-xs"
                                    style="background:${prioMeta.color};"
                                >${prioMeta.id === "none" ? "Set priority" : `${prioMeta.icon} ${prioMeta.label}`}</button>
                            </div>

                            ${activeMembers.length > 0 ? `
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Members</p>
                                    <div class="flex items-center gap-1">
                                        ${activeMembers.map((m) => renderMemberBadge(m, { size: "md" })).join("")}
                                        <button type="button" data-cd-panel="members" class="w-7 h-7 rounded-full subtle-card font-extrabold text-sm flex items-center justify-center cursor-pointer">+</button>
                                    </div>
                                </div>
                            ` : ""}

                            ${(liveCard.startDate || liveCard.dueDate) ? `
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Dates</p>
                                    <button type="button" data-cd-panel="dates" class="px-2.5 py-1 rounded-lg subtle-card text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                                        <span>🕒</span>
                                        <span>${liveCard.startDate ? `${escapeHtml(formatDateShort(liveCard.startDate))} → ` : ""}${liveCard.dueDate ? escapeHtml(formatDateShort(liveCard.dueDate)) : "No due date"}</span>
                                    </button>
                                </div>
                            ` : ""}
                        </div>

                        ${hasDetailsSet ? `
                            <div class="subtle-card p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div class="flex flex-wrap items-center gap-2">
                                    ${liveCard.permitNumber ? `<span class="wk-card-pro-pill font-mono font-bold">#${escapeHtml(liveCard.permitNumber)}</span>` : ""}
                                    ${liveCard.client ? `<span class="wk-card-pro-pill">🏢 ${escapeHtml(liveCard.client)}</span>` : ""}
                                    ${liveCard.estimatedHours > 0 ? `<span class="wk-card-pro-pill font-mono ${workStats.overBudget ? "text-rose-500 border-rose-400/50" : ""}">⏱️ Budget: ${workStats.trackedHours} / ${liveCard.estimatedHours}h (${workStats.budgetPct}%)</span>` : ""}
                                    ${liveCard.location ? `<span class="inline-flex items-center gap-1 text-[11px]">${renderLocationLinkHtml(liveCard.location)}</span>` : ""}
                                </div>
                                <button type="button" data-cd-panel="details" class="text-[10.5px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Edit</button>
                            </div>
                        ` : ""}

                        <!-- EDITABLE & DELETABLE LABELS PANEL -->
                        ${openPanel === "labels" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🏷️ Labels (Tap to Toggle • Edit or Delete Any)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>

                                <div class="space-y-1.5 max-h-52 overflow-y-auto custom-scroll pr-0.5">
                                    ${allLabels.length === 0 ? `
                                        <p class="text-[11px] muted-text text-center py-2">No labels yet — create one below!</p>
                                    ` : allLabels.map((lb) => {
                                        const on = liveCard.labels.includes(lb.id);
                                        if (editingLabelId === lb.id) {
                                            return `
                                                <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-teal-400/50 space-y-2">
                                                    <div class="flex gap-1.5">
                                                        <input id="cd-edit-lbl-name" value="${escapeHtml(lb.label)}" class="app-input flex-1 px-2.5 py-1 rounded-lg text-xs font-bold">
                                                        <button type="button" id="cd-edit-lbl-save" class="btn-primary px-3 py-1 rounded-lg text-[11px] font-bold">Save</button>
                                                        <button type="button" id="cd-edit-lbl-cancel" class="btn-secondary px-2 py-1 rounded-lg text-[11px]">✕</button>
                                                    </div>
                                                    <div class="flex flex-wrap gap-1.5">
                                                        ${COLOR_SWATCHES.map((hex) => `<button type="button" data-cd-edit-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${editingLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                                    </div>
                                                </div>
                                            `;
                                        }
                                        return `
                                            <div class="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    data-cd-toggle-label="${escapeHtml(lb.id)}"
                                                    class="flex-1 text-left px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center justify-between transition-all cursor-pointer shadow-xs ${on ? "ring-2 ring-white/90" : "opacity-80 hover:opacity-100"}"
                                                    style="background:${escapeHtml(lb.color)};"
                                                >
                                                    <span>${escapeHtml(lb.label)}</span>
                                                    <span>${on ? "✓" : ""}</span>
                                                </button>
                                                <button type="button" class="cd-start-edit-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" data-lbl-id="${escapeHtml(lb.id)}" title="Edit label">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                <button type="button" class="cd-delete-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" data-lbl-id="${escapeHtml(lb.id)}" title="Delete label">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                            </div>
                                        `;
                                    }).join("")}
                                </div>

                                <div class="pt-2 border-t app-border space-y-2">
                                    <div class="flex gap-1.5">
                                        <input id="cd-new-label-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Create new label (e.g., 50%, ADU, VIP)...">
                                        <button type="button" id="cd-create-label-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold">+ Create</button>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        ${COLOR_SWATCHES.map((hex) => `<button type="button" data-cd-new-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${newLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        <!-- OPTIONAL PRO DETAILS PANEL -->
                        ${openPanel === "details" ? `
                            <form id="cd-details-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Optional Studio Details (Displayed on Rich Cards)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Client / Jurisdiction</label>
                                        <input name="client" value="${escapeHtml(liveCard.client)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., West Covina, Smith Family">
                                    </div>
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Job / Permit #</label>
                                        <input name="permitNumber" value="${escapeHtml(liveCard.permitNumber)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="e.g., BLD-2026-410">
                                    </div>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div class="sm:col-span-2">
                                        <label class="block text-[10px] muted-text mb-0.5">Site Address (Maps Link)</label>
                                        <input name="location" value="${escapeHtml(liveCard.location)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., 816 S. Graybar West Covina, CA">
                                    </div>
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Est. Hours Budget</label>
                                        <input type="number" step="0.5" min="0" name="estimatedHours" value="${liveCard.estimatedHours > 0 ? liveCard.estimatedHours : ""}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="e.g., 12">
                                    </div>
                                </div>
                                <div class="flex justify-end gap-2 pt-1">
                                    <button type="button" data-cd-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Details</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- PRIORITY PANEL -->
                        ${openPanel === "priority" ? `
                            <div class="subtle-card p-3 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🚦 Set Card Priority</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${PRIORITY_OPTIONS.map((p) => `
                                        <button type="button" data-cd-set-prio="${p.id}" class="px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${liveCard.priority === p.id ? "ring-2 ring-white shadow-md" : "opacity-85 hover:opacity-100"}" style="background:${p.id === "none" ? "rgba(148,163,184,0.28)" : p.color}; color:${p.id === "none" ? "inherit" : "#fff"};">
                                            ${p.id === "none" ? "Clear Priority" : `${p.icon} ${p.label}`}
                                        </button>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        <!-- DATES PANEL -->
                        ${openPanel === "dates" ? `
                            <form id="cd-dates-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🕒 Start &amp; Due Date (Syncs w/ Calendar)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-2 gap-2">
                                    <div><label class="block text-[10px] muted-text mb-0.5">Start Date</label><input type="date" name="startDate" value="${escapeHtml(liveCard.startDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">Due Date</label><input type="date" name="dueDate" value="${escapeHtml(liveCard.dueDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                </div>
                                <div class="flex justify-end gap-2">
                                    <button type="button" id="cd-clear-dates-btn" class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Clear</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Dates</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- CHECKLIST CREATOR PANEL -->
                        ${openPanel === "checklist" ? `
                            <form id="cd-add-checklist-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">☑️ Add Named Checklist</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="flex gap-2">
                                    <input name="title" required value="Checklist" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs font-semibold" placeholder="e.g., Plan Check Corrections, Submittal Items...">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- MEMBERS PANEL (REAL CHIBI AVATARS) -->
                        ${openPanel === "members" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">👥 Assign Board Members</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${allMembers.map((m) => {
                                        const on = liveCard.memberIds.includes(m.id);
                                        return `
                                            <button type="button" data-cd-toggle-member="${escapeHtml(m.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${on ? "bg-teal-500/20 border-teal-400 text-teal-700 dark:text-teal-200" : "subtle-card"}">
                                                ${renderMemberBadge(m, { size: "xs" })}
                                                <span>${escapeHtml(m.name)}</span>
                                                ${on ? "<span>✓</span>" : ""}
                                            </button>
                                        `;
                                    }).join("")}
                                </div>
                                <div class="pt-2 border-t app-border space-y-2">
                                    <div class="flex gap-1.5">
                                        <input id="cd-new-member-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add visual coworker (e.g., Daniel Gabay)...">
                                        <button type="button" id="cd-add-member-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold">+ Add</button>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-1">
                                        ${TEAM_AVATAR_CHOICES.slice(0, 12).map((av) => `
                                            <button type="button" data-cd-new-mem-av="${av}" class="w-7 h-7 rounded-full flex items-center justify-center text-sm cursor-pointer transition-transform ${newMemberAvatar === av ? "ring-2 ring-teal-400 bg-teal-500/20 scale-110" : "subtle-card hover:scale-105"}">${av}</button>
                                        `).join("")}
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        <!-- URL LINK PANEL -->
                        ${openPanel === "link" ? `
                            <form id="cd-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach URL Link (Drive, City Portal, Folder)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional, e.g., Permit Packet Drive Link)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- Description -->
                        <div class="space-y-1.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text flex items-center gap-1.5"><span>≡</span><span>Description</span></h4>
                                <button type="button" id="cd-save-desc-btn" class="text-[11px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Save</button>
                            </div>
                            <textarea
                                id="cd-desc-input"
                                rows="3"
                                class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed"
                                placeholder="Add a more detailed description, plan check comments, or project notes..."
                            >${escapeHtml(liveCard.description)}</textarea>
                        </div>

                        <!-- URL Links -->
                        ${liveCard.links.length > 0 ? `
                            <div class="space-y-2">
                                <div class="flex items-center justify-between">
                                    <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text">🔗 Links (${liveCard.links.length})</h4>
                                    <button type="button" data-cd-panel="link" class="text-[11px] font-bold btn-secondary px-2.5 py-0.5 rounded-full">Add</button>
                                </div>
                                <div class="space-y-1.5">
                                    ${liveCard.links.map((lk) => `
                                        <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                            <div class="flex items-center gap-2.5 min-w-0 flex-1">
                                                <span class="w-8 h-8 rounded-lg bg-sky-500/18 text-sky-600 dark:text-sky-300 font-extrabold text-sm flex items-center justify-center flex-shrink-0">🔗</span>
                                                <div class="min-w-0">
                                                    <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate block">${escapeHtml(lk.title || lk.url)}</a>
                                                    <p class="text-[10px] muted-text truncate">${escapeHtml(lk.url)}${lk.addedAt ? ` • ${escapeHtml(formatRelativeTime(lk.addedAt))}` : ""}</p>
                                                </div>
                                            </div>
                                            <div class="flex items-center gap-1 flex-shrink-0">
                                                <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs" title="Open link">↗</a>
                                                <button type="button" class="cd-rm-link icon-btn w-7 h-7 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}" title="Remove link">✕</button>
                                            </div>
                                        </div>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        <!-- Multiple Named Checklists -->
                        ${liveCard.checklists.map((cl) => {
                            const total = cl.items.length;
                            const done = cl.items.filter((i) => i.done).length;
                            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                            const shownItems = cl.hideCompleted ? cl.items.filter((i) => !i.done) : cl.items;
                            return `
                                <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                                    <div class="flex flex-wrap items-center justify-between gap-2">
                                        <h4 class="font-display font-extrabold text-xs sm:text-sm flex items-center gap-1.5"><span>☑️</span><span>${escapeHtml(cl.title)}</span></h4>
                                        <div class="flex items-center gap-1.5">
                                            ${done > 0 ? `<button type="button" class="cd-cl-toggle-hide text-[10.5px] font-bold px-2 py-0.5 rounded-full subtle-card cursor-pointer" data-cl-id="${escapeHtml(cl.id)}">${cl.hideCompleted ? `Show checked (${done})` : "Hide checked"}</button>` : ""}
                                            <button type="button" class="cd-cl-delete text-[10.5px] font-bold px-2 py-0.5 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer" data-cl-id="${escapeHtml(cl.id)}">Delete</button>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-2">
                                        <span class="text-[10.5px] font-mono font-extrabold muted-text w-8">${pct}%</span>
                                        <div class="flex-1 h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full wk-cl-shimmer-bar ${pct === 100 ? "is-complete" : ""}" style="width:${pct}%;"></div>
                                        </div>
                                    </div>
                                    <div class="space-y-1.5">
                                        ${shownItems.map((it) => `
                                            <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/55 dark:bg-black/20 text-xs">
                                                <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                                    <input type="checkbox" class="app-checkbox cd-cl-item-cb !w-4 !h-4 flex-shrink-0" data-cl-id="${escapeHtml(cl.id)}" data-item-id="${escapeHtml(it.id)}" ${it.done ? "checked" : ""}>
                                                    <span class="break-words ${it.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(it.title)}</span>
                                                </label>
                                                <button type="button" class="cd-cl-item-rm text-xs muted-text hover:text-rose-500 px-1 cursor-pointer" data-cl-id="${escapeHtml(cl.id)}" data-item-id="${escapeHtml(it.id)}">✕</button>
                                            </div>
                                        `).join("")}
                                    </div>
                                    <form class="cd-cl-add-item-form flex gap-1.5 pt-0.5" data-cl-id="${escapeHtml(cl.id)}">
                                        <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add an item...">
                                        <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                                    </form>
                                </div>
                            `;
                        }).join("")}

                        <!-- Connected Time & Schedule Strip -->
                        <div class="subtle-card p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div class="flex flex-wrap items-center gap-3 font-bold">
                                <span class="${workStats.overBudget ? "text-rose-500" : "text-teal-600 dark:text-teal-300"}">⏱️ ${workStats.estHours > 0 ? `${workStats.trackedHours}/${workStats.estHours}h` : `${fmtDecimalHours(workStats.trackedMins)} tracked`}</span>
                                <span class="text-indigo-600 dark:text-indigo-300">📅 ${workStats.schedCount} linked schedule block${workStats.schedCount === 1 ? "" : "s"}</span>
                            </div>
                            <span class="text-[10.5px] muted-text">In list: <strong>${escapeHtml(currentList?.label || "List")}</strong></span>
                        </div>
                    </div>

                    <!-- RIGHT COLUMN (5 cols): COMMENTS & ACTIVITY WITH REAL CHIBI AVATARS -->
                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3.5">
                        <div class="flex items-center justify-between gap-2">
                            <h4 class="font-display font-extrabold text-sm flex items-center gap-1.5"><span>💬</span><span>Comments and activity</span></h4>
                            <button type="button" id="cd-toggle-activity-details" class="btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-bold">
                                ${workStore.showActivityDetails ? "Hide details" : "Show details"}
                            </button>
                        </div>

                        <form id="cd-comment-form" class="space-y-2">
                            ${replyToText ? `
                                <div class="px-2.5 py-1.5 rounded-xl bg-indigo-500/15 text-[11px] flex items-center justify-between gap-2">
                                    <span class="truncate">↩ Replying to: <em>${escapeHtml(replyToText)}</em></span>
                                    <button type="button" id="cd-cancel-reply" class="font-bold text-rose-500">✕</button>
                                </div>
                            ` : ""}
                            <textarea id="cd-comment-input" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Write a comment..."></textarea>
                            <div class="flex justify-end">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Save Comment</button>
                            </div>
                        </form>

                        <div class="space-y-3 max-h-[420px] overflow-y-auto custom-scroll pr-1">
                            ${visibleActivity.length === 0 ? `
                                <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">
                                    ${workStore.showActivityDetails ? "No activity yet — post a comment or update this card!" : "No comments yet (system details hidden)."}
                                </p>
                            ` : visibleActivity.map((act) => `
                                <div class="flex items-start gap-2.5 text-xs">
                                    ${resolveActivityAvatar(act, allMembers)}
                                    <div class="min-w-0 flex-1 space-y-1">
                                        ${act.type === "comment" ? `
                                            <div class="flex flex-wrap items-baseline gap-1.5">
                                                <span class="font-extrabold">${escapeHtml(act.authorName || "Member")}</span>
                                                <span class="text-[10px] muted-text">${escapeHtml(formatRelativeTime(act.createdAt))}</span>
                                            </div>
                                            ${act.replyTo ? `<p class="text-[10px] italic muted-text border-l-2 border-indigo-400 pl-2 truncate">↩ ${escapeHtml(act.replyTo)}</p>` : ""}
                                            <div class="subtle-card px-3 py-2 rounded-2xl text-xs whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(act.text)}</div>
                                            <div class="flex items-center gap-2.5 text-[10.5px] font-bold muted-text px-1">
                                                <button type="button" class="cd-reply-comment hover:underline cursor-pointer" data-reply-text="${escapeHtml(act.text.slice(0, 80))}">Reply</button>
                                                ${act.authorUid === (state.userId || "local") ? `<button type="button" class="cd-del-comment text-rose-500 hover:underline cursor-pointer" data-act-id="${escapeHtml(act.id)}">Delete</button>` : ""}
                                            </div>
                                        ` : `
                                            <p class="leading-snug">
                                                <strong class="font-extrabold">${escapeHtml(act.authorName || "Member")}</strong>
                                                <span class="secondary-text"> ${escapeHtml(act.text)}</span>
                                            </p>
                                            <p class="text-[10px] muted-text">${escapeHtml(formatRelativeTime(act.createdAt))}</p>
                                        `}
                                    </div>
                                </div>
                            `).join("")}
                        </div>
                    </div>
                </div>
            </div>
        `;

        // --- Panel Toggles ---
        bodyEl.querySelectorAll("[data-cd-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.cdPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll("[data-cd-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; renderBody(bodyEl); });
        });

        // List Move Dropdown
        bodyEl.querySelector("#cd-list-select")?.addEventListener("change", async (e) => {
            const oldList = lists.find((l) => l.id === liveCard.listId);
            const nextListId = e.target.value;
            const nextList = lists.find((l) => l.id === nextListId);
            if (!nextList || nextListId === liveCard.listId) return;
            liveCard.listId = nextListId;
            await persistCard({}, `moved this card from ${oldList?.label || "List"} to ${nextList.label}`);
            renderBody(bodyEl);
            showToast(`Moved to ${nextList.label}!`, "success");
        });

        // Watch Toggle
        bodyEl.querySelector("#cd-watch-btn")?.addEventListener("click", async () => {
            liveCard.watching = !liveCard.watching;
            await persistCard({});
            renderBody(bodyEl);
        });

        // Cover Studio Controls
        bodyEl.querySelectorAll("[data-cd-set-cover]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.coverColor = btn.dataset.cdSetCover || "";
                if (!liveCard.coverColor) {
                    liveCard.coverPattern = "none";
                    liveCard.coverMode = "banner";
                }
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll("[data-cd-set-pattern]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.coverPattern = btn.dataset.cdSetPattern || "none";
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll("[data-cd-set-cover-mode]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.coverMode = btn.dataset.cdSetCoverMode === "full" ? "full" : "banner";
                await persistCard({});
                renderBody(bodyEl);
            });
        });

        // Track Time Launch
        bodyEl.querySelector("#cd-track-time-btn")?.addEventListener("click", () => {
            workStore.ttLabelInput = liveCard.title || "Project Work";
            workStore.ttClientInput = liveCard.client || "";
            workStore.ttLinkedProjectId = liveCard.id;
            workStore.ttOnBreak = false;
            workStore.activeWorkTab = "timetracker";
            if (!workStore.ttRunning) startStopwatchLoop();
            closeModal();
            showToast(`Clocked in for "${liveCard.title}"!`, "success");
            renderWork(container, navigate, { animate: false });
        });

        // Copy Card (into same board with same team memberUids)
        bodyEl.querySelector("#cd-copy-card-btn")?.addEventListener("click", async () => {
            const persistedBoard = await ensureBoardPersisted(cardBoard);
            const ownerUid = persistedBoard.ownerUid || state.userId;
            const memberUids = Array.from(new Set([ownerUid, state.userId, ...(persistedBoard.memberUids || [])].filter(Boolean)));
            await addDoc(householdCol(state.householdId, "workItems"), {
                kind: "work_project",
                boardId: persistedBoard.id,
                sharedBoardId: persistedBoard.id,
                sharedBoardName: persistedBoard.name,
                listId: liveCard.listId,
                stage: liveCard.listId,
                title: `${liveCard.title} (Copy)`,
                description: liveCard.description,
                notes: liveCard.description,
                priority: liveCard.priority,
                labels: [...liveCard.labels],
                memberIds: [...liveCard.memberIds],
                checklists: liveCard.checklists.map((cl) => ({ ...cl, items: cl.items.map((it) => ({ ...it, done: false })) })),
                links: [...liveCard.links],
                coverColor: liveCard.coverColor,
                coverPattern: liveCard.coverPattern,
                coverMode: liveCard.coverMode,
                client: liveCard.client,
                permitNumber: liveCard.permitNumber,
                location: liveCard.location,
                estimatedHours: liveCard.estimatedHours,
                completed: false,
                order: Date.now(),
                activity: [createActivityEntry("system", `copied this card from "${liveCard.title}"`)],
                ownerUid,
                memberUids,
                profileId: getPersonalWorkProfileId(),
                createdBy: state.userId,
                createdAtMs: Date.now(),
                createdAt: serverTimestamp()
            });
            showToast("Card copied!", "success");
        });

        // Delete Card
        bodyEl.querySelector("#cd-delete-card-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete this card?", itemName: liveCard.title });
            if (!ok) return;
            const ref = resolveSchoolWorkDocRef(liveCard);
            if (!ref) return;
            await deleteDoc(ref);
            closeModal();
            showToast("Card deleted.", "info");
        });

        // Complete Circle Toggle
        bodyEl.querySelector("#cd-toggle-complete")?.addEventListener("click", async (e) => {
            liveCard.completed = !liveCard.completed;
            await persistCard({}, liveCard.completed ? "marked this card complete" : "marked this card incomplete");
            if (liveCard.completed) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
            }
            renderBody(bodyEl);
        });

        // Inline Title Edit
        const titleInp = bodyEl.querySelector("#cd-title-input");
        const saveTitleIfChanged = async () => {
            const nextTitle = String(titleInp?.value || "").trim();
            if (!nextTitle || nextTitle === liveCard.title) return;
            liveCard.title = nextTitle;
            await persistCard({}, `renamed this card to "${nextTitle}"`);
            renderBody(bodyEl);
        };
        titleInp?.addEventListener("blur", saveTitleIfChanged);
        titleInp?.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); }
        });

        // Description Save
        bodyEl.querySelector("#cd-save-desc-btn")?.addEventListener("click", async () => {
            const val = String(bodyEl.querySelector("#cd-desc-input")?.value || "").trim();
            liveCard.description = val;
            await persistCard({}, "updated the description");
            showToast("Description saved!", "success");
            renderBody(bodyEl);
        });

        // Pro Details Form
        bodyEl.querySelector("#cd-details-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveCard.client = String(fd.get("client") || "").trim();
            liveCard.permitNumber = String(fd.get("permitNumber") || "").trim();
            liveCard.location = String(fd.get("location") || "").trim();
            liveCard.estimatedHours = Math.max(0, parseFloat(fd.get("estimatedHours")) || 0);
            openPanel = "";
            await persistCard({}, "updated project details");
            showToast("Project details saved!", "success");
            renderBody(bodyEl);
        });

        // Labels: Toggle, Inline Edit, Delete & Create (Synced per Board)
        bodyEl.querySelectorAll("[data-cd-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.cdToggleLabel;
                if (liveCard.labels.includes(id)) liveCard.labels = liveCard.labels.filter((x) => x !== id);
                else liveCard.labels.push(id);
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll(".cd-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll("[data-cd-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => {
                editingLabelColor = btn.dataset.cdEditLblColor;
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelector("#cd-edit-lbl-cancel")?.addEventListener("click", () => {
            editingLabelId = "";
            renderBody(bodyEl);
        });
        bodyEl.querySelector("#cd-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#cd-edit-lbl-name")?.value || "").trim();
            if (!nextName) { showToast("Label name cannot be empty.", "warning"); return; }
            const updated = allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb);
            await saveCardLabels(updated, cardBoard);
            cardBoard.labels = updated;
            editingLabelId = "";
            showToast(`Updated label "${nextName}"!`, "success");
            renderBody(bodyEl);
        });
        bodyEl.querySelectorAll(".cd-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({
                    title: "Delete this label?",
                    itemName: target.label,
                    message: "This removes the label from this board's label library."
                });
                if (!ok) return;
                const nextLabels = allLabels.filter((x) => x.id !== target.id);
                await saveCardLabels(nextLabels, cardBoard);
                cardBoard.labels = nextLabels;
                if (liveCard.labels.includes(target.id)) {
                    liveCard.labels = liveCard.labels.filter((x) => x !== target.id);
                    await persistCard({});
                }
                showToast(`Deleted label "${target.label}".`, "info");
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll("[data-cd-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => {
                newLabelColor = btn.dataset.cdNewLblColor;
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelector("#cd-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#cd-new-label-name")?.value || "").trim();
            if (!name) { showToast("Enter a label name.", "warning"); return; }
            const newLbl = { id: `lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            const nextLabels = [...allLabels, newLbl];
            await saveCardLabels(nextLabels, cardBoard);
            cardBoard.labels = nextLabels;
            liveCard.labels.push(newLbl.id);
            await persistCard({});
            renderBody(bodyEl);
            showToast(`Created label "${name}"!`, "success");
        });

        // Priority
        bodyEl.querySelectorAll("[data-cd-set-prio]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const nextPrio = btn.dataset.cdSetPrio || "none";
                liveCard.priority = nextPrio;
                openPanel = "";
                const pMeta = getPriorityMeta(nextPrio);
                await persistCard({}, nextPrio === "none" ? "cleared the priority" : `set priority to ${pMeta.label}`);
                renderBody(bodyEl);
            });
        });

        // Dates
        bodyEl.querySelector("#cd-dates-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveCard.startDate = String(fd.get("startDate") || "");
            liveCard.dueDate = String(fd.get("dueDate") || "");
            openPanel = "";
            await persistCard({}, liveCard.dueDate ? `set the due date to ${formatDateShort(liveCard.dueDate)}` : "updated card dates");
            renderBody(bodyEl);
            showToast("Dates synced to Calendar!", "success");
        });
        bodyEl.querySelector("#cd-clear-dates-btn")?.addEventListener("click", async () => {
            liveCard.startDate = "";
            liveCard.dueDate = "";
            openPanel = "";
            await persistCard({}, "removed the due date");
            renderBody(bodyEl);
        });

        // Members Toggle & Quick Add (Board-Scoped Visual Coworkers)
        bodyEl.querySelectorAll("[data-cd-toggle-member]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const mid = btn.dataset.cdToggleMember;
                const mObj = allMembers.find((x) => x.id === mid);
                const had = liveCard.memberIds.includes(mid);
                liveCard.memberIds = had ? liveCard.memberIds.filter((x) => x !== mid) : [...liveCard.memberIds, mid];
                await persistCard({}, had ? `unassigned ${mObj?.name || "member"}` : `assigned ${mObj?.name || "member"} to this card`);
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll("[data-cd-new-mem-av]").forEach((btn) => {
            btn.addEventListener("click", () => {
                newMemberAvatar = btn.dataset.cdNewMemAv || TEAM_AVATAR_CHOICES[0];
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelector("#cd-add-member-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#cd-new-member-name")?.value || "").trim();
            if (!name) return;
            const existing = Array.isArray(cardBoard.customMembers) ? cardBoard.customMembers : [];
            const newM = {
                id: `mem_${Date.now().toString(36)}`,
                name,
                avatar: newMemberAvatar,
                color: COLOR_SWATCHES[(existing.length + 2) % COLOR_SWATCHES.length]
            };
            const nextCustom = [...existing, newM];
            await updateWorkBoardDoc(cardBoard, { customMembers: nextCustom });
            cardBoard.customMembers = nextCustom;
            liveCard.memberIds.push(newM.id);
            await persistCard({}, `assigned ${name} to this card`);
            renderBody(bodyEl);
        });

        // URL Links
        bodyEl.querySelector("#cd-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveCard.links.unshift({ id: `lk_${Date.now().toString(36)}`, title, url, addedAt: new Date().toISOString() });
            openPanel = "";
            await persistCard({}, `linked "${title}" to this card`);
            renderBody(bodyEl);
            showToast("Link added!", "success");
        });
        bodyEl.querySelectorAll(".cd-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.links = liveCard.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistCard({});
                renderBody(bodyEl);
            });
        });

        // Multiple Named Checklists
        bodyEl.querySelector("#cd-add-checklist-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "Checklist").trim();
            liveCard.checklists.push({ id: `cl_${Date.now().toString(36)}`, title, hideCompleted: false, items: [] });
            openPanel = "";
            await persistCard({}, `added checklist "${title}"`);
            renderBody(bodyEl);
        });
        bodyEl.querySelectorAll(".cd-cl-toggle-hide").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const cl = liveCard.checklists.find((c) => c.id === btn.dataset.clId);
                if (!cl) return;
                cl.hideCompleted = !cl.hideCompleted;
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll(".cd-cl-delete").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.checklists = liveCard.checklists.filter((c) => c.id !== btn.dataset.clId);
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll(".cd-cl-add-item-form").forEach((form) => {
            form.addEventListener("submit", async (e) => {
                e.preventDefault();
                const cl = liveCard.checklists.find((c) => c.id === form.dataset.clId);
                const val = String(new FormData(e.target).get("title") || "").trim();
                if (!cl || !val) return;
                cl.items.push({ id: `ci_${Date.now().toString(36)}`, title: val, done: false });
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll(".cd-cl-item-cb").forEach((cb) => {
            cb.addEventListener("change", async (e) => {
                const cl = liveCard.checklists.find((c) => c.id === cb.dataset.clId);
                const it = cl?.items.find((i) => i.id === cb.dataset.itemId);
                if (!it) return;
                it.done = cb.checked;
                if (it.done) {
                    const rect = e.target.getBoundingClientRect();
                    createSparkleAnimation(rect.left + 8, rect.top + 8);
                }
                const allDoneNow = cl.items.length > 0 && cl.items.every((x) => x.done);
                await persistCard({}, allDoneNow ? `completed checklist "${cl.title}"` : "");
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelectorAll(".cd-cl-item-rm").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const cl = liveCard.checklists.find((c) => c.id === btn.dataset.clId);
                if (!cl) return;
                cl.items = cl.items.filter((i) => i.id !== btn.dataset.itemId);
                await persistCard({});
                renderBody(bodyEl);
            });
        });

        // Comments & Activity Right Column
        bodyEl.querySelector("#cd-toggle-activity-details")?.addEventListener("click", () => {
            workStore.showActivityDetails = !workStore.showActivityDetails;
            renderBody(bodyEl);
        });
        bodyEl.querySelector("#cd-cancel-reply")?.addEventListener("click", () => {
            replyToText = "";
            renderBody(bodyEl);
        });
        bodyEl.querySelectorAll(".cd-reply-comment").forEach((btn) => {
            btn.addEventListener("click", () => {
                replyToText = btn.dataset.replyText || "";
                renderBody(bodyEl);
                bodyEl.querySelector("#cd-comment-input")?.focus();
            });
        });
        bodyEl.querySelectorAll(".cd-del-comment").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.activity = liveCard.activity.filter((a) => a.id !== btn.dataset.actId);
                await persistCard({});
                renderBody(bodyEl);
            });
        });
        bodyEl.querySelector("#cd-comment-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const txt = String(bodyEl.querySelector("#cd-comment-input")?.value || "").trim();
            if (!txt) return;
            liveCard.activity.unshift(createActivityEntry("comment", txt, { replyTo: replyToText }));
            replyToText = "";
            await persistCard({});
            renderBody(bodyEl);
        });
    };

    openModal(cardBoard.name, `<div id="cd-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderBody(bodyEl)
    });
}

// ============================================================================
// BOARD TEAM INVITES MODAL (REAL FIRESTORE ACCESS CONTROL)
// ============================================================================

function openBoardInviteModal(board, onSaved = null) {
    if (!board) return;
    const owner = isBoardOwner(board);
    const accounts = getHouseholdAccountsForInvite();
    const otherAccounts = accounts.filter((a) => a.uid !== board.ownerUid);
    const ownerAcc = accounts.find((a) => a.uid === board.ownerUid) || accounts.find((a) => a.isSelf);
    const selectedUids = new Set(Array.isArray(board.memberUids) ? board.memberUids : [state.userId].filter(Boolean));

    openModal(`👥 Team Access — ${board.name}`, `
        <div class="space-y-4">
            <div class="subtle-card p-3.5 rounded-2xl text-xs space-y-1">
                <p class="font-extrabold">
                    ${selectedUids.size > 1 ? `👥 Shared Team Board (${selectedUids.size} accounts)` : "🔒 Strictly Private (Just You)"}
                </p>
                <p class="muted-text">
                    Invited household accounts see this board, its cards, and any Schedule blocks or Deadlines you explicitly share with this board. Your personal Time Tracker, private schedules, goals &amp; gear always stay private.
                </p>
            </div>

            <div class="space-y-2">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Board Owner</p>
                ${ownerAcc ? `
                    <div class="subtle-card px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 text-xs">
                        <div class="flex items-center gap-2.5 min-w-0">
                            ${renderMemberBadge(ownerAcc, { size: "md" })}
                            <div class="min-w-0">
                                <p class="font-extrabold truncate">${escapeHtml(ownerAcc.name)} ${ownerAcc.isSelf ? "(You)" : ""}</p>
                                <p class="text-[10.5px] muted-text capitalize">${escapeHtml(ownerAcc.role)} • Full Owner Access</p>
                            </div>
                        </div>
                        <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full app-pill">Owner</span>
                    </div>
                ` : ""}
            </div>

            <div class="space-y-2">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Household Accounts (${otherAccounts.length})</p>
                ${otherAccounts.length === 0 ? `
                    <div class="subtle-card p-4 rounded-2xl text-center text-xs muted-text space-y-1">
                        <p class="font-bold">No other signed-in family accounts in this household yet.</p>
                        <p>Once a family member joins using your Household Invite Code (in Household Sharing), you can invite them right here!</p>
                    </div>
                ` : `
                    <div class="space-y-1.5 max-h-56 overflow-y-auto custom-scroll pr-0.5">
                        ${otherAccounts.map((acc) => {
                            const invited = selectedUids.has(acc.uid);
                            return `
                                <label class="subtle-card px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 text-xs ${owner ? "cursor-pointer hover:brightness-105" : "opacity-85"}">
                                    <div class="flex items-center gap-2.5 min-w-0">
                                        ${renderMemberBadge(acc, { size: "md" })}
                                        <div class="min-w-0">
                                            <p class="font-bold truncate">${escapeHtml(acc.name)} ${acc.isSelf ? "(You)" : ""}</p>
                                            <p class="text-[10.5px] muted-text capitalize">${escapeHtml(acc.role)}</p>
                                        </div>
                                    </div>
                                    <input
                                        type="checkbox"
                                        class="app-checkbox wk-invite-uid-cb"
                                        data-uid="${escapeHtml(acc.uid)}"
                                        ${invited ? "checked" : ""}
                                        ${owner ? "" : "disabled"}
                                    >
                                </label>
                            `;
                        }).join("")}
                    </div>
                `}
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-inv-close" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">${owner ? "Cancel" : "Close"}</button>
                ${owner ? `<button type="button" id="wk-inv-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Team Access</button>` : ""}
            </div>
        </div>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-inv-close")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-inv-save")?.addEventListener("click", async () => {
                const picked = [board.ownerUid || state.userId];
                bodyEl.querySelectorAll(".wk-invite-uid-cb").forEach((cb) => {
                    if (cb.checked && cb.dataset.uid) picked.push(cb.dataset.uid);
                });
                const btn = bodyEl.querySelector("#wk-inv-save");
                if (btn) { btn.disabled = true; btn.textContent = "Syncing..."; }
                try {
                    await syncBoardTeamMembership(board, picked);
                    closeModal();
                    const teamCount = new Set(picked).size;
                    showToast(
                        teamCount > 1
                            ? `Updated team access (${teamCount} accounts on "${board.name}")!`
                            : `"${board.name}" is now strictly private 🔒`,
                        "success"
                    );
                    if (typeof onSaved === "function") onSaved();
                } catch (err) {
                    console.error("Team sync error:", err);
                    showToast("Could not update team access.", "error");
                    if (btn) { btn.disabled = false; btn.textContent = "Save Team Access"; }
                }
            });
        }
    });
}

// ============================================================================
// BOARD, LIST & VISUAL ASSIGNEE MANAGEMENT MODALS
// ============================================================================

function openBoardModal(existingBoard = null, boards = [], onSaved = null) {
    const isEdit = Boolean(existingBoard);
    const b = existingBoard || { id: "", name: "", backdrop: "aurora_studio", ownerUid: state.userId, memberUids: [state.userId] };
    const canDeleteBoard = isEdit && isBoardOwner(b) && !b._isVirtual;
    let pickedBackdrop = b.backdrop || "aurora_studio";
    const otherAccounts = !isEdit ? getHouseholdAccountsForInvite().filter((a) => !a.isSelf) : [];

    openModal(isEdit ? "🎨 Board Studio Settings" : "✨ Create New Board", `
        <form id="wk-board-meta-form" class="space-y-4">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Board Title</label>
                <input name="name" required value="${escapeHtml(b.name)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Architectural Department, Client Builds, Personal">
            </div>

            <div>
                <p class="text-xs font-semibold muted-text mb-2">Studio Backdrop Theme</p>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    ${BOARD_BACKDROPS.map((bd) => `
                        <button type="button" data-bd-pick="${bd.id}" class="p-2 rounded-2xl border text-left transition-all cursor-pointer ${pickedBackdrop === bd.id ? "ring-2 ring-teal-400 border-transparent" : "app-border"}">
                            <div class="h-11 rounded-xl mb-1.5 shadow-inner" style="background:${bd.preview};"></div>
                            <span class="text-[11px] font-extrabold block truncate">${escapeHtml(bd.label)}</span>
                            <span class="text-[9.5px] muted-text block truncate">${escapeHtml(bd.desc)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>

            ${!isEdit && otherAccounts.length > 0 ? `
                <div class="subtle-card p-3.5 rounded-2xl space-y-2">
                    <p class="text-xs font-extrabold">🔒 Private by Default — Optional Team Invite</p>
                    <p class="text-[11px] muted-text">Leave unchecked to keep this board strictly private to you, or invite household teammates right away:</p>
                    <div class="flex flex-wrap gap-1.5 pt-0.5">
                        ${otherAccounts.map((acc) => `
                            <label class="subtle-card pl-1.5 pr-3 py-1 rounded-full inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                <input type="checkbox" class="app-checkbox wk-new-board-inv !w-3.5 !h-3.5" value="${escapeHtml(acc.uid)}">
                                ${renderMemberBadge(acc, { size: "xs" })}
                                <span>${escapeHtml(acc.name)}</span>
                            </label>
                        `).join("")}
                    </div>
                </div>
            ` : ""}

            <div class="flex gap-2 pt-1">
                ${canDeleteBoard ? `<button type="button" id="wk-board-del-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Delete</button>` : ""}
                <button type="button" id="wk-board-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save Board" : "Create Board"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-bd-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedBackdrop = btn.dataset.bdPick;
                    bodyEl.querySelectorAll("[data-bd-pick]").forEach((x) => {
                        x.classList.toggle("ring-2", x.dataset.bdPick === pickedBackdrop);
                        x.classList.toggle("ring-teal-400", x.dataset.bdPick === pickedBackdrop);
                    });
                });
            });
            bodyEl.querySelector("#wk-board-del-btn")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({
                    title: "Delete this board?",
                    itemName: b.name,
                    message: "All cards inside this board will also be removed."
                });
                if (!ok) return;
                await deleteWorkBoardDoc(b);
                const nextFallback = boards.find((x) => x.id !== b.id);
                workStore.activeBoardId = nextFallback?.id || "";
                await saveUserPrefs({ workActiveBoardId: workStore.activeBoardId });
                closeModal();
                showToast(`Deleted board "${b.name}".`, "info");
                if (typeof onSaved === "function") onSaved();
            });
            bodyEl.querySelector("#wk-board-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-board-meta-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const name = String(new FormData(e.target).get("name") || "").trim();
                if (!name) return;
                if (isEdit) {
                    await updateWorkBoardDoc(b, { name, backdrop: pickedBackdrop });
                } else {
                    const invitedUids = Array.from(bodyEl.querySelectorAll(".wk-new-board-inv:checked")).map((cb) => cb.value);
                    await createWorkBoardDoc({
                        name,
                        backdrop: pickedBackdrop,
                        memberUids: [state.userId, ...invitedUids]
                    });
                }
                closeModal();
                showToast(isEdit ? "Board updated!" : `Created board "${name}"!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openListOptionsModal(existingList = null, activeBoard = null, boardProjects = [], onSaved = null) {
    const isEdit = Boolean(existingList);
    const l = existingList || { id: "", label: "", color: "neutral", collapsed: false };
    let pickedColor = l.color || "neutral";

    openModal(isEdit ? `List Actions — ${l.label}` : "Add New List", `
        <form id="wk-list-opt-form" class="space-y-4">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">List Name</label>
                <input name="label" required value="${escapeHtml(l.label)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Pending/Intake, PATIOS, Min, Daniel">
            </div>

            <div>
                <p class="text-xs font-semibold muted-text mb-2">List Color Tint</p>
                <div class="flex flex-wrap gap-2">
                    ${LIST_COLOR_THEMES.map((t) => `
                        <button type="button" data-list-theme="${t.id}" class="px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${pickedColor === t.id ? "ring-2 ring-teal-400 border-transparent" : "subtle-card"}">
                            <span class="w-3.5 h-3.5 rounded-full" style="background:${t.swatch};"></span>
                            <span>${escapeHtml(t.label)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>

            ${isEdit ? `
                <div class="subtle-card p-3 rounded-2xl space-y-2">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">List Utilities</p>
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" id="wk-list-sort-due" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">🕒 Sort by Due Date</button>
                        <button type="button" id="wk-list-sort-prio" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">🚨 Sort by Priority</button>
                    </div>
                </div>
            ` : ""}

            <div class="flex gap-2 pt-1">
                ${isEdit && activeBoard.lists.length > 1 ? `<button type="button" id="wk-list-del-btn" class="btn-danger px-4 py-2.5 rounded-full text-xs font-bold">Delete</button>` : ""}
                <button type="button" id="wk-list-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save List" : "Add List"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-list-theme]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedColor = btn.dataset.listTheme;
                    bodyEl.querySelectorAll("[data-list-theme]").forEach((x) => {
                        x.classList.toggle("ring-2", x.dataset.listTheme === pickedColor);
                        x.classList.toggle("ring-teal-400", x.dataset.listTheme === pickedColor);
                    });
                });
            });

            const sortCardsInList = async (mode) => {
                const prioRank = { urgent: 0, high: 1, medium: 2, low: 3, none: 4 };
                const cards = boardProjects
                    .filter((c) => (c.listId || c.stage) === l.id)
                    .sort((a, b) => mode === "due"
                        ? (a.dueDate || "9999").localeCompare(b.dueDate || "9999")
                        : (prioRank[a.priority || "none"] ?? 4) - (prioRank[b.priority || "none"] ?? 4));
                await Promise.all(cards.map((c, idx) => {
                    const ref = resolveSchoolWorkDocRef(c);
                    return ref ? updateDoc(ref, { order: (idx + 1) * 100 }) : Promise.resolve();
                }));
                closeModal();
                showToast(`Sorted "${l.label}"!`, "success");
            };
            bodyEl.querySelector("#wk-list-sort-due")?.addEventListener("click", () => sortCardsInList("due"));
            bodyEl.querySelector("#wk-list-sort-prio")?.addEventListener("click", () => sortCardsInList("prio"));

            bodyEl.querySelector("#wk-list-del-btn")?.addEventListener("click", async () => {
                const ok = await confirmDeleteModal({ title: "Delete this list?", itemName: l.label });
                if (!ok) return;
                const nextLists = activeBoard.lists.filter((x) => x.id !== l.id);
                await updateWorkBoardDoc(activeBoard, { lists: nextLists });
                closeModal();
                showToast(`Removed list "${l.label}".`, "info");
                if (typeof onSaved === "function") onSaved();
            });

            bodyEl.querySelector("#wk-list-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-list-opt-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const label = String(new FormData(e.target).get("label") || "").trim();
                if (!label) return;
                const nextLists = isEdit
                    ? activeBoard.lists.map((x) => x.id === l.id ? { ...x, label, color: pickedColor } : x)
                    : [...activeBoard.lists, { id: `list_${Date.now().toString(36)}`, label, color: pickedColor, collapsed: false }];
                await updateWorkBoardDoc(activeBoard, { lists: nextLists });
                closeModal();
                showToast(isEdit ? "List updated!" : `Added list "${label}"!`, "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openBoardMembersModal(activeBoard, onSaved = null) {
    let customMembers = Array.isArray(activeBoard?.customMembers)
        ? activeBoard.customMembers.map((m) => ({ ...m }))
        : [];
    let pickedAvatar = TEAM_AVATAR_CHOICES[0];

    openModal("👥 Visual Card Assignees (Coworkers)", `
        <div class="space-y-4">
            <div class="subtle-card p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="muted-text flex-1">Want to share this board with another family member's NestKnot account?</span>
                <button type="button" id="wk-bm-open-invite" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-extrabold">👥 Invite Team Account →</button>
            </div>

            <p class="text-xs muted-text">Add non-account coworkers or contractors below as visual Chibi avatars you can tag on cards.</p>
            <div id="wk-bm-list" class="space-y-1.5 max-h-44 overflow-y-auto custom-scroll pr-1"></div>

            <div class="subtle-card p-3.5 space-y-3">
                <div class="flex gap-2">
                    <input id="wk-bm-name" class="app-input flex-1 px-3 py-2 rounded-xl text-xs font-semibold" placeholder="Coworker name (e.g., Daniel Gabay, Jeff)...">
                    <button type="button" id="wk-bm-add" class="btn-primary px-4 py-2 rounded-xl text-xs font-bold">+ Add</button>
                </div>
                <div class="space-y-1.5">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Pick Chibi Avatar</p>
                    <div id="wk-bm-avatar-grid" class="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                        ${TEAM_AVATAR_CHOICES.map((av) => `
                            <button type="button" data-bm-avatar="${av}" class="p-1 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${pickedAvatar === av ? "ring-2 ring-teal-400 bg-teal-500/20 scale-105" : "subtle-card hover:scale-105"}">
                                ${renderAnimatedAvatar(av, { size: "xs", interactive: false })}
                            </button>
                        `).join("")}
                    </div>
                </div>
            </div>

            <div class="flex justify-end gap-2">
                <button type="button" id="wk-bm-close" class="btn-primary px-5 py-2 rounded-full text-xs font-bold">Done</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-bm-open-invite")?.addEventListener("click", () => {
                closeModal();
                setTimeout(() => openBoardInviteModal(activeBoard, onSaved), 260);
            });

            const persistCustomMembers = async () => {
                if (activeBoard) {
                    await updateWorkBoardDoc(activeBoard, { customMembers });
                }
                if (!activeBoard || isBoardOwner(activeBoard)) {
                    await saveUserPrefs({ workBoardMembers: customMembers });
                }
            };

            const renderList = () => {
                const el = bodyEl.querySelector("#wk-bm-list");
                if (!el) return;
                el.innerHTML = customMembers.length === 0
                    ? `<p class="text-xs muted-text text-center py-2">No visual coworkers added yet.</p>`
                    : customMembers.map((m, idx) => `
                        <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                            <div class="flex items-center gap-2.5">
                                ${renderMemberBadge({ ...m, avatar: m.avatar || TEAM_AVATAR_CHOICES[idx % TEAM_AVATAR_CHOICES.length] }, { size: "md" })}
                                <span class="font-bold">${escapeHtml(m.name)}</span>
                            </div>
                            <button type="button" class="wk-bm-rm text-rose-500 font-bold px-1.5 cursor-pointer" data-idx="${idx}" title="Remove">✕</button>
                        </div>
                    `).join("");
                el.querySelectorAll(".wk-bm-rm").forEach((b) => b.addEventListener("click", async () => {
                    customMembers.splice(Number(b.dataset.idx), 1);
                    await persistCustomMembers();
                    renderList();
                }));
            };
            renderList();

            bodyEl.querySelectorAll("[data-bm-avatar]").forEach((btn) => btn.addEventListener("click", () => {
                pickedAvatar = btn.dataset.bmAvatar;
                bodyEl.querySelectorAll("[data-bm-avatar]").forEach((x) => {
                    const active = x.dataset.bmAvatar === pickedAvatar;
                    x.classList.toggle("ring-2", active);
                    x.classList.toggle("ring-teal-400", active);
                    x.classList.toggle("bg-teal-500/20", active);
                    x.classList.toggle("scale-105", active);
                });
            }));

            bodyEl.querySelector("#wk-bm-add")?.addEventListener("click", async () => {
                const name = String(bodyEl.querySelector("#wk-bm-name")?.value || "").trim();
                if (!name) { showToast("Enter a name.", "warning"); return; }
                customMembers.push({
                    id: `mem_${Date.now().toString(36)}`,
                    name,
                    avatar: pickedAvatar,
                    color: COLOR_SWATCHES[customMembers.length % COLOR_SWATCHES.length]
                });
                await persistCustomMembers();
                bodyEl.querySelector("#wk-bm-name").value = "";
                renderList();
                showToast(`Added ${name}!`, "success");
            });

            bodyEl.querySelector("#wk-bm-close")?.addEventListener("click", () => {
                closeModal();
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

// ============================================================================
// PDF EXPORT MODAL & GENERATOR
// ============================================================================

function openExportPdfModal(allLogs, weekLogs, weekDays) {
    const clients = Array.from(new Set(allLogs.map((l) => String(l.client || "").trim()).filter(Boolean))).sort();
    const defaultStudio = state.user?.displayName || state.household?.name || "NestKnot Work Studio";
    const defaultInvNum = `INV-${getTodayISO().replace(/-/g, "")}`;

    openModal("📄 Export PDF (Timesheet / Invoice)", `
        <form id="wk-pdf-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">PDF Style</label>
                    <select name="pdfType" id="wk-pdf-type" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="invoice">🧾 Client Invoice PDF</option>
                        <option value="timesheet">⏱️ Weekly Timesheet PDF</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Date Range</label>
                    <select name="range" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="week">Current Week (${escapeHtml(formatWeekSpanLabel(weekDays))})</option>
                        <option value="all">All Logged Entries (${allLogs.length})</option>
                    </select>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Your Name / Studio</label>
                    <input name="studioName" value="${escapeHtml(defaultStudio)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs">
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Filter by Client</label>
                    <select name="clientFilter" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="all">All Clients / Entries</option>
                        ${clients.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
                    </select>
                </div>
            </div>

            <div id="wk-pdf-invoice-extra" class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Invoice #</label>
                    <input name="invoiceNum" value="${escapeHtml(defaultInvNum)}" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-mono">
                </div>
                <label class="flex items-center gap-2 text-xs font-bold cursor-pointer pt-5">
                    <input type="checkbox" name="billableOnly" class="app-checkbox" checked>
                    <span>Billable entries only</span>
                </label>
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-pdf-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">⬇ Download PDF</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const typeSel = bodyEl.querySelector("#wk-pdf-type");
            const invExtra = bodyEl.querySelector("#wk-pdf-invoice-extra");
            typeSel?.addEventListener("change", () => {
                invExtra?.classList.toggle("hidden", typeSel.value !== "invoice");
            });

            bodyEl.querySelector("#wk-pdf-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-pdf-form")?.addEventListener("submit", (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const pdfType = fd.get("pdfType") || "invoice";
                const range = fd.get("range") || "week";
                const studioName = String(fd.get("studioName") || "Work Studio").trim();
                const clientFilter = String(fd.get("clientFilter") || "all");
                const invoiceNum = String(fd.get("invoiceNum") || defaultInvNum).trim();
                const billableOnly = pdfType === "invoice" && fd.get("billableOnly") === "on";

                let rows = range === "all" ? [...allLogs] : [...weekLogs];
                if (clientFilter !== "all") rows = rows.filter((r) => String(r.client || "").trim() === clientFilter);
                if (billableOnly) rows = rows.filter((r) => r.billable !== false);

                if (rows.length === 0) {
                    showToast("No matching time entries to export.", "warning");
                    return;
                }

                generateWorkPdf({
                    pdfType,
                    studioName,
                    clientLabel: clientFilter === "all" ? "All Clients" : clientFilter,
                    invoiceNum,
                    periodLabel: range === "all" ? "All Logged Sessions" : formatWeekSpanLabel(weekDays),
                    rows
                });
                closeModal();
            });
        }
    });
}

function generateWorkPdf({ pdfType, studioName, clientLabel, invoiceNum, periodLabel, rows }) {
    const isInvoice = pdfType === "invoice";
    const totalMins = rows.reduce((s, r) => s + (Number(r.durationMins) || 0), 0);
    const totalBreakMins = rows.reduce((s, r) => s + (Number(r.breakMins) || 0), 0);
    const totalHrs = (totalMins / 60).toFixed(2);
    const totalAmount = rows.reduce((s, r) => {
        const rate = Number(r.hourlyRate) || 0;
        if (r.billable === false || rate <= 0) return s;
        return s + ((Number(r.durationMins) || 0) / 60) * rate;
    }, 0);

    const jsPdfLib = window.jspdf?.jsPDF;
    if (typeof jsPdfLib === "function") {
        const doc = new jsPdfLib({ unit: "pt", format: "letter" });
        const pageW = doc.internal.pageSize.getWidth();
        const pageH = doc.internal.pageSize.getHeight();
        let y = 48;

        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, pageW, 88, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(18);
        doc.text(isInvoice ? "INVOICE" : "WEEKLY TIMESHEET", 40, 42);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(studioName, 40, 62);

        doc.setFont("helvetica", "bold");
        doc.text(isInvoice ? `Invoice #: ${invoiceNum}` : `Period: ${periodLabel}`, pageW - 40, 40, { align: "right" });
        doc.setFont("helvetica", "normal");
        doc.text(`Date: ${getTodayISO()}`, pageW - 40, 56, { align: "right" });
        doc.text(`Client: ${clientLabel}`, pageW - 40, 72, { align: "right" });

        y = 114;
        doc.setTextColor(30, 41, 59);
        doc.setFillColor(241, 245, 249);
        doc.rect(40, y - 14, pageW - 80, 22, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text("DATE", 48, y);
        doc.text("DESCRIPTION / PHASE", 118, y);
        doc.text("NET HRS", isInvoice ? 385 : 420, y, { align: "right" });
        if (isInvoice) {
            doc.text("RATE", 455, y, { align: "right" });
            doc.text("AMOUNT", pageW - 48, y, { align: "right" });
        } else {
            doc.text("BREAK", 475, y, { align: "right" });
            doc.text("TIME", pageW - 48, y, { align: "right" });
        }
        y += 20;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        rows.forEach((r) => {
            if (y > pageH - 95) { doc.addPage(); y = 54; }
            const hrs = ((Number(r.durationMins) || 0) / 60).toFixed(2);
            const brk = Number(r.breakMins) || 0;
            const rate = Number(r.hourlyRate) || 0;
            const amt = (r.billable !== false && rate > 0) ? (Number(hrs) * rate) : 0;
            const desc = `${r.title || "Session"}${r.client ? ` [${r.client}]` : ""} (${r.category || "Work"})`;
            const clippedDesc = desc.length > 44 ? `${desc.slice(0, 41)}...` : desc;
            const timeSpan = r.startTime && r.endTime ? `${formatTime12h(r.startTime)}-${formatTime12h(r.endTime)}` : "-";

            doc.setTextColor(30, 41, 59);
            doc.text(String(r.dueDate || ""), 48, y);
            doc.text(clippedDesc, 118, y);
            doc.text(`${hrs}h`, isInvoice ? 385 : 420, y, { align: "right" });
            if (isInvoice) {
                doc.text(rate > 0 ? `$${rate.toFixed(0)}/h` : "-", 455, y, { align: "right" });
                doc.text(amt > 0 ? formatCurrency(amt) : "-", pageW - 48, y, { align: "right" });
            } else {
                doc.text(brk > 0 ? `${brk}m` : "-", 475, y, { align: "right" });
                doc.text(timeSpan, pageW - 48, y, { align: "right" });
            }

            doc.setDrawColor(226, 232, 240);
            doc.line(40, y + 7, pageW - 40, y + 7);
            y += 22;
        });

        y += 14;
        if (y > pageH - 80) { doc.addPage(); y = 54; }
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(pageW - 250, y - 14, 210, isInvoice ? 58 : 48, 8, 8, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Net Hours: ${totalHrs}h`, pageW - 52, y + 4, { align: "right" });
        if (!isInvoice && totalBreakMins > 0) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.text(`Total Breaks: ${fmtDurationHuman(totalBreakMins)}`, pageW - 52, y + 20, { align: "right" });
        }
        if (isInvoice) {
            doc.setFontSize(12);
            doc.setTextColor(13, 148, 136);
            doc.text(`Total Due: ${formatCurrency(totalAmount)}`, pageW - 52, y + 26, { align: "right" });
        }

        const fileName = isInvoice
            ? `${invoiceNum.replace(/[^a-zA-Z0-9_-]/g, "") || "invoice"}.pdf`
            : `nestknot-timesheet-${getTodayISO()}.pdf`;
        doc.save(fileName);
        showToast(`Downloaded ${fileName}!`, "success");
        return;
    }

    window.print();
}

// ============================================================================
// SCHEDULE, DUPLICATE, DEADLINE & TIME EDIT MODALS (WITH TEAM SHARE TOGGLE)
// ============================================================================

function openScheduleSettingsModal(scheduleTypes, scheduleStatuses, weeklyTargetHours, onSaved) {
    let customTypes = scheduleTypes.filter((t) => t.isCustom).map((t) => ({ id: t.id, label: t.label, icon: t.icon, color: t.color }));
    let customStatuses = scheduleStatuses.filter((s) => s.isCustom).map((s) => ({ id: s.id, label: s.label, icon: s.icon, color: s.color }));
    let pickedTypeColor = "#0ea5e9";
    let pickedStatusColor = "#ec4899";

    openModal("⚙️ Capacity Target, Custom Types & Statuses", `
        <div class="space-y-4">
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Weekly Capacity Target (Hours)</label>
                <input type="number" id="wk-set-target-hrs" min="5" max="80" value="${weeklyTargetHours}" class="app-input w-full px-3.5 py-2 rounded-2xl text-sm font-bold">
            </div>

            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">✨ Custom Workstreams / Types</p>
                <div id="wk-custom-types-list" class="space-y-1.5"></div>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="wk-new-type-icon" value="⭐" class="app-input col-span-2 px-2 py-1.5 rounded-xl text-center text-sm">
                    <input id="wk-new-type-label" class="app-input col-span-7 px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., 3D Rendering, Structural Review">
                    <button type="button" id="wk-add-custom-type-btn" class="btn-secondary col-span-3 rounded-xl text-xs font-bold">+ Add</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-type-color="${hex}" class="w-5 h-5 rounded-full border-2 ${pickedTypeColor === hex ? "border-white scale-110 ring-2 ring-teal-400" : "border-white/40"}" style="background:${hex};"></button>`).join("")}
                </div>
            </div>

            <div class="subtle-card p-3.5 space-y-2.5">
                <p class="text-xs font-extrabold uppercase tracking-wider muted-text">🚦 Custom Session Statuses</p>
                <div id="wk-custom-statuses-list" class="space-y-1.5"></div>
                <div class="grid grid-cols-12 gap-1.5">
                    <input id="wk-new-stat-icon" value="🔥" class="app-input col-span-2 px-2 py-1.5 rounded-xl text-center text-sm">
                    <input id="wk-new-stat-label" class="app-input col-span-7 px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., Ready for Submittal, On Hold">
                    <button type="button" id="wk-add-custom-stat-btn" class="btn-secondary col-span-3 rounded-xl text-xs font-bold">+ Add</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-stat-color="${hex}" class="w-5 h-5 rounded-full border-2 ${pickedStatusColor === hex ? "border-white scale-110 ring-2 ring-pink-400" : "border-white/40"}" style="background:${hex};"></button>`).join("")}
                </div>
            </div>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-set-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="wk-set-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Save Preferences</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            const renderLists = () => {
                const tEl = bodyEl.querySelector("#wk-custom-types-list");
                const sEl = bodyEl.querySelector("#wk-custom-statuses-list");
                if (tEl) {
                    tEl.innerHTML = customTypes.length === 0
                        ? `<p class="text-[11px] muted-text">10 built-in studio types active. Add any custom types here.</p>`
                        : customTypes.map((ct, i) => `
                            <div class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                                <span class="font-bold" style="color:${escapeHtml(ct.color)};">${escapeHtml(ct.icon)} ${escapeHtml(ct.label)}</span>
                                <button type="button" class="wk-rm-ctype text-rose-500 font-bold px-1" data-idx="${i}">✕</button>
                            </div>
                        `).join("");
                    tEl.querySelectorAll(".wk-rm-ctype").forEach((b) => b.addEventListener("click", () => { customTypes.splice(Number(b.dataset.idx), 1); renderLists(); }));
                }
                if (sEl) {
                    sEl.innerHTML = customStatuses.length === 0
                        ? `<p class="text-[11px] muted-text">9 built-in statuses active. Add any custom statuses here.</p>`
                        : customStatuses.map((cs, i) => `
                            <div class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/50 dark:bg-black/20 text-xs">
                                <span class="font-bold" style="color:${escapeHtml(cs.color)};">${escapeHtml(cs.icon)} ${escapeHtml(cs.label)}</span>
                                <button type="button" class="wk-rm-cstat text-rose-500 font-bold px-1" data-idx="${i}">✕</button>
                            </div>
                        `).join("");
                    sEl.querySelectorAll(".wk-rm-cstat").forEach((b) => b.addEventListener("click", () => { customStatuses.splice(Number(b.dataset.idx), 1); renderLists(); }));
                }
            };
            renderLists();

            bodyEl.querySelectorAll("[data-type-color]").forEach((btn) => btn.addEventListener("click", () => {
                pickedTypeColor = btn.dataset.typeColor;
                bodyEl.querySelectorAll("[data-type-color]").forEach((b) => {
                    b.classList.toggle("ring-2", b.dataset.typeColor === pickedTypeColor);
                    b.classList.toggle("ring-teal-400", b.dataset.typeColor === pickedTypeColor);
                });
            }));
            bodyEl.querySelectorAll("[data-stat-color]").forEach((btn) => btn.addEventListener("click", () => {
                pickedStatusColor = btn.dataset.statColor;
                bodyEl.querySelectorAll("[data-stat-color]").forEach((b) => {
                    b.classList.toggle("ring-2", b.dataset.statColor === pickedStatusColor);
                    b.classList.toggle("ring-pink-400", b.dataset.statColor === pickedStatusColor);
                });
            }));

            bodyEl.querySelector("#wk-add-custom-type-btn")?.addEventListener("click", () => {
                const label = String(bodyEl.querySelector("#wk-new-type-label")?.value || "").trim();
                const icon = String(bodyEl.querySelector("#wk-new-type-icon")?.value || "⭐").trim();
                if (!label) { showToast("Enter a type name.", "warning"); return; }
                customTypes.push({ id: `ws_${Date.now().toString(36)}`, label, icon, color: pickedTypeColor });
                bodyEl.querySelector("#wk-new-type-label").value = "";
                renderLists();
            });
            bodyEl.querySelector("#wk-add-custom-stat-btn")?.addEventListener("click", () => {
                const label = String(bodyEl.querySelector("#wk-new-stat-label")?.value || "").trim();
                const icon = String(bodyEl.querySelector("#wk-new-stat-icon")?.value || "🔥").trim();
                if (!label) { showToast("Enter a status name.", "warning"); return; }
                customStatuses.push({ id: `st_${Date.now().toString(36)}`, label, icon, color: pickedStatusColor });
                bodyEl.querySelector("#wk-new-stat-label").value = "";
                renderLists();
            });

            bodyEl.querySelector("#wk-set-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-set-save")?.addEventListener("click", async () => {
                const targetHrs = Math.max(5, Number(bodyEl.querySelector("#wk-set-target-hrs")?.value) || 40);
                await saveUserPrefs({
                    workWeeklyTargetHours: targetHrs,
                    workScheduleTypes: customTypes,
                    workScheduleStatuses: customStatuses
                });
                closeModal();
                showToast("Schedule settings saved!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

function openDuplicateShiftModal(sourceShift, schedWeekDays, allUserBoards = []) {
    if (!sourceShift) return;
    const sourceDate = String(sourceShift.dueDate || "").slice(0, 10);
    const pickedIsos = new Set(
        schedWeekDays
            .filter((wd) => wd.iso !== sourceDate && ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].includes(wd.fullDay))
            .map((wd) => wd.iso)
    );

    openModal(`⧉ Duplicate "${sourceShift.title}"`, `
        <form id="wk-dup-shift-form" class="space-y-4">
            <p class="text-xs muted-text">Creates <strong>independent daily cards</strong> for each selected date in <strong>${escapeHtml(formatWeekSpanLabel(schedWeekDays))}</strong>.</p>
            <div class="flex flex-wrap gap-2">
                ${schedWeekDays.map((wd) => `
                    <button type="button" data-dup-iso="${wd.iso}" class="px-3 py-2 rounded-full text-xs font-bold transition-all ${pickedIsos.has(wd.iso) ? "btn-primary" : "btn-secondary"}">
                        ${wd.shortLabel} ${wd.dayNum}${wd.iso === sourceDate ? " (Orig)" : ""}
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-dup-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">⧉ Create Independent Copies</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-dup-iso]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const iso = btn.dataset.dupIso;
                    if (pickedIsos.has(iso)) pickedIsos.delete(iso);
                    else pickedIsos.add(iso);
                    btn.className = `px-3 py-2 rounded-full text-xs font-bold transition-all ${pickedIsos.has(iso) ? "btn-primary" : "btn-secondary"}`;
                });
            });
            bodyEl.querySelector("#wk-dup-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-dup-shift-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.userId || pickedIsos.size === 0) { showToast("Pick at least one date.", "warning"); return; }
                const targetDates = Array.from(pickedIsos).sort();
                const isShared = sourceShift._storage === "workItems" && Boolean(sourceShift.sharedBoardId || sourceShift.boardId);
                const sharedBoard = isShared
                    ? allUserBoards.find((b) => b.id === (sourceShift.sharedBoardId || sourceShift.boardId))
                    : null;

                await Promise.all(targetDates.map((iso) => {
                    const dayName = getWeekdayNameFromISO(iso);
                    const base = {
                        kind: "schedule",
                        scheduleType: sourceShift.scheduleType || "work",
                        workstream: sourceShift.workstream || sourceShift.shiftMode || "office",
                        shiftMode: sourceShift.workstream || sourceShift.shiftMode || "office",
                        status: sourceShift.status || "scheduled",
                        billable: sourceShift.billable !== false,
                        projectId: sourceShift.projectId || "",
                        projectName: sourceShift.projectName || "",
                        client: sourceShift.client || "",
                        meetingScope: "work",
                        title: sourceShift.title || "Work Session",
                        dueDate: iso,
                        dayOfWeek: dayName,
                        daysOfWeek: [dayName],
                        startTime: sourceShift.startTime || "",
                        endTime: sourceShift.endTime || "",
                        location: sourceShift.location || "",
                        notes: sourceShift.notes || "",
                        profileId: getPersonalWorkProfileId(),
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    };

                    if (sharedBoard && state.householdId) {
                        const ownerUid = sharedBoard.ownerUid || state.userId;
                        const memberUids = Array.from(new Set([ownerUid, state.userId, ...(sharedBoard.memberUids || [])].filter(Boolean)));
                        return addDoc(householdCol(state.householdId, "workItems"), {
                            ...base,
                            sharedBoardId: sharedBoard.id,
                            sharedBoardName: sharedBoard.name,
                            boardId: sharedBoard.id,
                            ownerUid,
                            memberUids,
                            isPrivate: false
                        });
                    }

                    return addDoc(privateCol(state.userId, "schoolWork"), {
                        ...base,
                        ownerUid: state.userId,
                        isPrivate: true
                    });
                }));
                closeModal();
                showToast(`Created ${targetDates.length} independent block${targetDates.length === 1 ? "" : "s"}!`, "success");
            });
        }
    });
}

function renderTeamSharePickerMarkup({ isShared, selectedBoardId, allUserBoards, canChangeVisibility, checkboxId, selectId, wrapId }) {
    const boardsList = Array.isArray(allUserBoards) ? allUserBoards : [];
    const defaultBoard = boardsList.find((b) => b.id === selectedBoardId)
        || boardsList.find((b) => isBoardShared(b))
        || boardsList[0]
        || null;

    return `
        <div class="subtle-card p-3 rounded-2xl space-y-2 border ${isShared ? "border-indigo-400/50" : "app-border"}">
            <label class="flex items-center justify-between gap-2 text-xs font-bold ${canChangeVisibility ? "cursor-pointer" : "opacity-75"}">
                <span class="flex items-center gap-2">
                    <input type="checkbox" id="${checkboxId}" name="shareWithTeam" class="app-checkbox !w-4 !h-4" ${isShared ? "checked" : ""} ${canChangeVisibility ? "" : "disabled"}>
                    <span>👥 Share with a Board's Invited Team</span>
                </span>
                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${isShared ? "bg-indigo-500/20 text-indigo-600 dark:text-indigo-300" : "app-pill"}">
                    ${isShared ? "Team" : "🔒 Private"}
                </span>
            </label>
            <div id="${wrapId}" class="${isShared ? "" : "hidden"} pt-1 space-y-1">
                <select id="${selectId}" name="sharedBoardId" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-semibold" ${canChangeVisibility ? "" : "disabled"}>
                    ${boardsList.map((b) => {
                        const cnt = Array.isArray(b.memberUids) ? b.memberUids.length : 1;
                        return `<option value="${escapeHtml(b.id)}" ${(defaultBoard && b.id === defaultBoard.id) ? "selected" : ""}>${cnt > 1 ? `👥 ${escapeHtml(b.name)} (${cnt} team)` : `🔒 ${escapeHtml(b.name)} (Only you so far)`}</option>`;
                    }).join("")}
                </select>
                <p class="text-[10px] muted-text">Visible only to accounts invited to this board. Uncheck to keep strictly private to you.</p>
            </div>
        </div>
    `;
}

function openWorkScheduleModal({
    defaultScope = "this_week",
    existing = null,
    defaultIso = "",
    defaultDay = "Monday",
    projects = [],
    allUserBoards = [],
    activeBoard = null,
    scheduleTypes = DEFAULT_WORKSTREAMS,
    scheduleStatuses = DEFAULT_SCHEDULE_STATUSES
} = {}) {
    const isEdit = Boolean(existing);
    const s = existing || {
        scheduleType: defaultScope === "single_day" ? "meeting" : "work",
        workstream: defaultScope === "single_day" ? "client" : "office",
        status: "scheduled",
        billable: true,
        projectId: "",
        projectName: "",
        client: "",
        title: "",
        startTime: "09:00",
        endTime: defaultScope === "single_day" ? "10:00" : "17:00",
        location: "",
        dueDate: defaultIso || getTodayISO(),
        notes: ""
    };

    const currentWs = resolveWorkstreamMeta(s, scheduleTypes).id;
    const currentStatus = resolveStatusMeta(s, scheduleStatuses).id;
    const startsShared = Boolean(isEdit && s._storage === "workItems" && (s.sharedBoardId || s.boardId));
    const initSharedBoardId = s.sharedBoardId || s.boardId || activeBoard?.id || allUserBoards[0]?.id || "";
    const canChangeVisibility = !isEdit || s._storage === "private" || s.ownerUid === state.userId || s.createdBy === state.userId;

    let scopeMode = isEdit ? "single_day" : defaultScope;
    const pickedDays = new Set(
        isEdit
            ? [s.dueDate ? getWeekdayNameFromISO(s.dueDate) : (s.dayOfWeek || defaultDay)]
            : (defaultScope === "single_day" ? [defaultDay] : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"])
    );

    const wkSpan = getWeekDaysForOffset(workStore.schedWeekOffset);

    openModal(isEdit ? "Edit Schedule Block (This Day Only)" : "Schedule Independent Work Blocks", `
        <form id="wk-sched-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(s.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., ADU Plan Check Revisions, Site Measure, Client Kickoff">

            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Workstream / Type</label>
                    <select name="workstream" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${scheduleTypes.map((ws) => `<option value="${escapeHtml(ws.id)}" ${currentWs === ws.id ? "selected" : ""}>${escapeHtml(ws.icon)} ${escapeHtml(ws.label)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Status</label>
                    <select name="status" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${scheduleStatuses.map((sm) => `<option value="${escapeHtml(sm.id)}" ${currentStatus === sm.id ? "selected" : ""}>${escapeHtml(sm.icon)} ${escapeHtml(sm.label)}</option>`).join("")}
                    </select>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Linked Project Card</label>
                    <select name="projectId" id="wk-sched-proj-select" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        <option value="">No linked project</option>
                        ${projects.map((p) => `<option value="${escapeHtml(p.id)}" ${(s.projectId === p.id || (!s.projectId && s.projectName && s.projectName === p.title)) ? "selected" : ""}>📁 ${escapeHtml(p.title)}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Client / Jurisdiction</label>
                    <input name="client" id="wk-sched-client-inp" value="${escapeHtml(s.client || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Client, City, or Team">
                </div>
            </div>

            ${renderTeamSharePickerMarkup({
                isShared: startsShared,
                selectedBoardId: initSharedBoardId,
                allUserBoards,
                canChangeVisibility,
                checkboxId: "wk-sched-share-cb",
                selectId: "wk-sched-share-board",
                wrapId: "wk-sched-share-wrap"
            })}

            <div class="subtle-card p-3.5 space-y-2.5">
                ${!isEdit ? `
                    <div>
                        <label class="block text-[10.5px] font-extrabold uppercase tracking-wider muted-text mb-1.5">Schedule Scope (Independent Daily Cards)</label>
                        <div class="flex flex-wrap gap-1.5">
                            ${[
                                { id: "single_day",   label: "Single Date" },
                                { id: "this_week",    label: "This Week" },
                                { id: "next_week",    label: "Next Week" },
                                { id: "this_month",   label: "This Month" },
                                { id: "custom_range", label: "Date Range" }
                            ].map((opt) => `<button type="button" data-sched-scope="${opt.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${scopeMode === opt.id ? "btn-primary" : "btn-secondary"}">${opt.label}</button>`).join("")}
                        </div>
                    </div>
                ` : ""}

                <div id="wk-scope-single-wrap" class="${scopeMode === "single_day" ? "" : "hidden"}">
                    <label class="block text-[10.5px] font-semibold muted-text mb-1">Exact Date</label>
                    <input type="date" name="dueDate" id="wk-sched-single-date" value="${escapeHtml(s.dueDate || defaultIso || getTodayISO())}" class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                </div>

                <div id="wk-scope-range-wrap" class="grid grid-cols-2 gap-2 ${scopeMode === "custom_range" ? "" : "hidden"}">
                    <div><label class="block text-[10.5px] muted-text mb-1">Range Start</label><input type="date" id="wk-sched-range-start" value="${escapeHtml(wkSpan[0].iso)}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                    <div><label class="block text-[10.5px] muted-text mb-1">Range End</label><input type="date" id="wk-sched-range-end" value="${escapeHtml(wkSpan[6].iso)}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                </div>

                <div id="wk-scope-days-wrap" class="${scopeMode === "single_day" ? "hidden" : ""}">
                    <p class="text-[10.5px] font-semibold muted-text mb-1.5">Include Days</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${WEEKDAYS.map((d) => `<button type="button" data-wk-day="${d}" class="px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}">${WEEKDAY_SHORT[d]}</button>`).join("")}
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-2 pt-1">
                    <div><label class="block text-[10.5px] font-semibold muted-text mb-1">Start Time</label><input type="time" name="startTime" value="${escapeHtml(s.startTime || "")}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                    <div><label class="block text-[10.5px] font-semibold muted-text mb-1">End Time</label><input type="time" name="endTime" value="${escapeHtml(s.endTime || "")}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs"></div>
                </div>

                ${!isEdit ? `<p id="wk-sched-scope-preview" class="text-[11px] font-bold text-teal-600 dark:text-teal-300 pt-0.5"></p>` : ""}
            </div>

            <div class="grid grid-cols-12 gap-2.5 items-center">
                <input name="location" id="wk-sched-loc-inp" value="${escapeHtml(s.location || "")}" class="app-input col-span-8 px-3 py-2 rounded-2xl text-xs" placeholder="Site Address, Office, or Zoom / Meet URL">
                <label class="col-span-4 flex items-center gap-2 text-xs font-bold cursor-pointer justify-end">
                    <input type="checkbox" name="billable" class="app-checkbox" ${s.billable !== false ? "checked" : ""}>
                    <span>Billable ($)</span>
                </label>
            </div>

            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Agenda, deliverables, or site notes...">${escapeHtml(s.notes || "")}</textarea>

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">${isEdit ? "Save This Day" : "Create Independent Block(s)"}</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            const shareCb = bodyEl.querySelector("#wk-sched-share-cb");
            const shareWrap = bodyEl.querySelector("#wk-sched-share-wrap");
            const shareBoardSel = bodyEl.querySelector("#wk-sched-share-board");

            shareCb?.addEventListener("change", () => {
                shareWrap?.classList.toggle("hidden", !shareCb.checked);
            });

            bodyEl.querySelector("#wk-sched-proj-select")?.addEventListener("change", (e) => {
                const proj = projects.find((p) => p.id === e.target.value);
                if (!proj) return;
                const clientInp = bodyEl.querySelector("#wk-sched-client-inp");
                const locInp = bodyEl.querySelector("#wk-sched-loc-inp");
                if (clientInp && !clientInp.value.trim() && proj.client) clientInp.value = proj.client;
                if (locInp && !locInp.value.trim() && proj.location) locInp.value = proj.location;
                if (shareBoardSel && proj.boardId && Array.from(shareBoardSel.options).some((o) => o.value === proj.boardId)) {
                    shareBoardSel.value = proj.boardId;
                }
            });

            const syncPreview = () => {
                const prevEl = bodyEl.querySelector("#wk-sched-scope-preview");
                if (!prevEl) return;
                const dates = computeScopedDates(scopeMode, pickedDays, {
                    singleDate: bodyEl.querySelector("#wk-sched-single-date")?.value || getTodayISO(),
                    customStart: bodyEl.querySelector("#wk-sched-range-start")?.value || "",
                    customEnd: bodyEl.querySelector("#wk-sched-range-end")?.value || "",
                    currentWeekOffset: workStore.schedWeekOffset
                });
                prevEl.textContent = dates.length === 0
                    ? "Pick at least one matching day inside the range."
                    : dates.length === 1
                        ? `✨ Creates 1 independent block on ${formatDateShort(dates[0])}`
                        : `✨ Creates ${dates.length} independent daily cards (${formatDateShort(dates[0])} → ${formatDateShort(dates[dates.length - 1])})`;
            };
            syncPreview();

            bodyEl.querySelectorAll("[data-sched-scope]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    scopeMode = btn.dataset.schedScope || "this_week";
                    bodyEl.querySelectorAll("[data-sched-scope]").forEach((b) => {
                        b.className = `px-2.5 py-1 rounded-full text-[11px] font-bold ${b.dataset.schedScope === scopeMode ? "btn-primary" : "btn-secondary"}`;
                    });
                    bodyEl.querySelector("#wk-scope-single-wrap")?.classList.toggle("hidden", scopeMode !== "single_day");
                    bodyEl.querySelector("#wk-scope-range-wrap")?.classList.toggle("hidden", scopeMode !== "custom_range");
                    bodyEl.querySelector("#wk-scope-days-wrap")?.classList.toggle("hidden", scopeMode === "single_day");
                    syncPreview();
                });
            });

            bodyEl.querySelectorAll("[data-wk-day]").forEach((btn) => btn.addEventListener("click", () => {
                const d = btn.dataset.wkDay;
                if (pickedDays.has(d)) pickedDays.delete(d);
                else pickedDays.add(d);
                btn.className = `px-2.5 py-1 rounded-full text-xs font-bold ${pickedDays.has(d) ? "btn-primary" : "btn-secondary"}`;
                syncPreview();
            }));

            ["#wk-sched-single-date", "#wk-sched-range-start", "#wk-sched-range-end"].forEach((sel) => {
                bodyEl.querySelector(sel)?.addEventListener("change", syncPreview);
            });

            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-sched-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.userId) return;
                const fd = new FormData(e.target);
                const workstream = String(fd.get("workstream") || "office");
                const projectId = String(fd.get("projectId") || "").trim();
                const linkedProj = projects.find((p) => p.id === projectId);
                const scheduleType = (workstream === "client" || workstream === "remote" || scopeMode === "single_day") ? "meeting" : "work";

                const wantsShare = canChangeVisibility ? Boolean(shareCb?.checked) : startsShared;
                let targetBoard = null;
                if (wantsShare && state.householdId) {
                    const pickedBoardId = String(shareBoardSel?.value || initSharedBoardId);
                    const foundBoard = allUserBoards.find((b) => b.id === pickedBoardId) || allUserBoards[0];
                    if (foundBoard) targetBoard = await ensureBoardPersisted(foundBoard);
                }

                const basePayload = {
                    kind: "schedule",
                    scheduleType,
                    workstream,
                    shiftMode: workstream,
                    status: fd.get("status") || "scheduled",
                    billable: fd.get("billable") === "on",
                    projectId,
                    projectName: linkedProj ? linkedProj.title : "",
                    client: (fd.get("client") || "").trim(),
                    meetingScope: "work",
                    title: fd.get("title").trim(),
                    startTime: fd.get("startTime") || "",
                    endTime: fd.get("endTime") || "",
                    location: (fd.get("location") || "").trim(),
                    notes: (fd.get("notes") || "").trim(),
                    profileId: getPersonalWorkProfileId(),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    const nextIso = String(fd.get("dueDate") || s.dueDate || getTodayISO()).trim();
                    const dayName = getWeekdayNameFromISO(nextIso);
                    const oldStorage = s._storage || "household";
                    const oldBoardId = s.sharedBoardId || s.boardId || "";
                    const needsMigration = (wantsShare && oldStorage !== "workItems")
                        || (!wantsShare && oldStorage !== "private")
                        || (wantsShare && targetBoard && oldBoardId !== targetBoard.id);

                    if (!needsMigration) {
                        const ref = resolveSchoolWorkDocRef(s);
                        if (ref) {
                            await updateDoc(ref, {
                                ...basePayload,
                                dueDate: nextIso,
                                dayOfWeek: dayName,
                                daysOfWeek: [dayName]
                            });
                        }
                    } else {
                        if (wantsShare && targetBoard && state.householdId) {
                            const ownerUid = targetBoard.ownerUid || state.userId;
                            const memberUids = Array.from(new Set([ownerUid, state.userId, ...(targetBoard.memberUids || [])].filter(Boolean)));
                            await addDoc(householdCol(state.householdId, "workItems"), {
                                ...basePayload,
                                dueDate: nextIso,
                                dayOfWeek: dayName,
                                daysOfWeek: [dayName],
                                sharedBoardId: targetBoard.id,
                                sharedBoardName: targetBoard.name,
                                boardId: targetBoard.id,
                                ownerUid,
                                memberUids,
                                isPrivate: false,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                        } else {
                            await addDoc(privateCol(state.userId, "schoolWork"), {
                                ...basePayload,
                                dueDate: nextIso,
                                dayOfWeek: dayName,
                                daysOfWeek: [dayName],
                                sharedBoardId: "",
                                sharedBoardName: "",
                                ownerUid: state.userId,
                                isPrivate: true,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                        }
                        const oldRef = resolveSchoolWorkDocRef(s);
                        if (oldRef) await deleteDoc(oldRef);
                    }
                    closeModal();
                    showToast(wantsShare && targetBoard ? `Saved & shared with ${targetBoard.name}!` : "Saved privately!", "success");
                    return;
                }

                const targetDates = computeScopedDates(scopeMode, pickedDays, {
                    singleDate: String(fd.get("dueDate") || getTodayISO()),
                    customStart: bodyEl.querySelector("#wk-sched-range-start")?.value || "",
                    customEnd: bodyEl.querySelector("#wk-sched-range-end")?.value || "",
                    currentWeekOffset: workStore.schedWeekOffset
                });

                if (targetDates.length === 0) { showToast("No matching dates in the selected range.", "warning"); return; }

                await Promise.all(targetDates.map((iso) => {
                    const dayName = getWeekdayNameFromISO(iso);
                    if (wantsShare && targetBoard && state.householdId) {
                        const ownerUid = targetBoard.ownerUid || state.userId;
                        const memberUids = Array.from(new Set([ownerUid, state.userId, ...(targetBoard.memberUids || [])].filter(Boolean)));
                        return addDoc(householdCol(state.householdId, "workItems"), {
                            ...basePayload,
                            dueDate: iso,
                            dayOfWeek: dayName,
                            daysOfWeek: [dayName],
                            sharedBoardId: targetBoard.id,
                            sharedBoardName: targetBoard.name,
                            boardId: targetBoard.id,
                            ownerUid,
                            memberUids,
                            isPrivate: false,
                            createdBy: state.userId,
                            createdAt: serverTimestamp()
                        });
                    }
                    return addDoc(privateCol(state.userId, "schoolWork"), {
                        ...basePayload,
                        dueDate: iso,
                        dayOfWeek: dayName,
                        daysOfWeek: [dayName],
                        ownerUid: state.userId,
                        isPrivate: true,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                }));
                closeModal();
                showToast(
                    wantsShare && targetBoard
                        ? `Created ${targetDates.length} block${targetDates.length === 1 ? "" : "s"} shared with ${targetBoard.name}!`
                        : `Created ${targetDates.length} private block${targetDates.length === 1 ? "" : "s"} & synced!`,
                    "success"
                );
            });
        }
    });
}

function openWorkDeadlineModal(existing = null, { allUserBoards = [], activeBoard = null } = {}) {
    const isEdit = Boolean(existing);
    const d = existing || { title: "", client: "", dueDate: getTodayISO(), notes: "" };
    const startsShared = Boolean(isEdit && d._storage === "workItems" && (d.sharedBoardId || d.boardId));
    const initSharedBoardId = d.sharedBoardId || d.boardId || activeBoard?.id || allUserBoards[0]?.id || "";
    const canChangeVisibility = !isEdit || d._storage === "private" || d.ownerUid === state.userId || d.createdBy === state.userId;

    openModal(isEdit ? "Edit Work Deadline" : "Add Work Deadline", `
        <form id="wk-deadline-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(d.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Submit permit drawings, Send invoice">
            <div class="grid grid-cols-2 gap-2.5">
                <input name="client" value="${escapeHtml(d.client || d.subject || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client / Dept / Project">
                <input type="date" name="dueDate" required value="${escapeHtml(d.dueDate || getTodayISO())}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>

            ${renderTeamSharePickerMarkup({
                isShared: startsShared,
                selectedBoardId: initSharedBoardId,
                allUserBoards,
                canChangeVisibility,
                checkboxId: "wk-dl-share-cb",
                selectId: "wk-dl-share-board",
                wrapId: "wk-dl-share-wrap"
            })}

            <textarea name="notes" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Deliverables, links, or notes...">${escapeHtml(d.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Deadline"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            const shareCb = bodyEl.querySelector("#wk-dl-share-cb");
            const shareWrap = bodyEl.querySelector("#wk-dl-share-wrap");
            const shareBoardSel = bodyEl.querySelector("#wk-dl-share-board");

            shareCb?.addEventListener("change", () => {
                shareWrap?.classList.toggle("hidden", !shareCb.checked);
            });

            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-deadline-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!state.userId) return;
                const fd = new FormData(e.target);

                const wantsShare = canChangeVisibility ? Boolean(shareCb?.checked) : startsShared;
                let targetBoard = null;
                if (wantsShare && state.householdId) {
                    const pickedBoardId = String(shareBoardSel?.value || initSharedBoardId);
                    const foundBoard = allUserBoards.find((b) => b.id === pickedBoardId) || allUserBoards[0];
                    if (foundBoard) targetBoard = await ensureBoardPersisted(foundBoard);
                }

                const basePayload = {
                    kind: "work_deadline",
                    title: fd.get("title").trim(),
                    client: (fd.get("client") || "").trim(),
                    subject: (fd.get("client") || "").trim(),
                    dueDate: fd.get("dueDate"),
                    profileId: getPersonalWorkProfileId(),
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    const oldStorage = d._storage || "household";
                    const oldBoardId = d.sharedBoardId || d.boardId || "";
                    const needsMigration = (wantsShare && oldStorage !== "workItems")
                        || (!wantsShare && oldStorage !== "private")
                        || (wantsShare && targetBoard && oldBoardId !== targetBoard.id);

                    if (!needsMigration) {
                        const ref = resolveSchoolWorkDocRef(d);
                        if (ref) await updateDoc(ref, basePayload);
                    } else {
                        if (wantsShare && targetBoard && state.householdId) {
                            const ownerUid = targetBoard.ownerUid || state.userId;
                            const memberUids = Array.from(new Set([ownerUid, state.userId, ...(targetBoard.memberUids || [])].filter(Boolean)));
                            await addDoc(householdCol(state.householdId, "workItems"), {
                                ...basePayload,
                                completed: Boolean(d.completed),
                                sharedBoardId: targetBoard.id,
                                sharedBoardName: targetBoard.name,
                                boardId: targetBoard.id,
                                ownerUid,
                                memberUids,
                                isPrivate: false,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                        } else {
                            await addDoc(privateCol(state.userId, "schoolWork"), {
                                ...basePayload,
                                completed: Boolean(d.completed),
                                sharedBoardId: "",
                                sharedBoardName: "",
                                ownerUid: state.userId,
                                isPrivate: true,
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                        }
                        const oldRef = resolveSchoolWorkDocRef(d);
                        if (oldRef) await deleteDoc(oldRef);
                    }
                    closeModal();
                    showToast("Deadline updated!", "success");
                    return;
                }

                if (wantsShare && targetBoard && state.householdId) {
                    const ownerUid = targetBoard.ownerUid || state.userId;
                    const memberUids = Array.from(new Set([ownerUid, state.userId, ...(targetBoard.memberUids || [])].filter(Boolean)));
                    await addDoc(householdCol(state.householdId, "workItems"), {
                        ...basePayload,
                        completed: false,
                        sharedBoardId: targetBoard.id,
                        sharedBoardName: targetBoard.name,
                        boardId: targetBoard.id,
                        ownerUid,
                        memberUids,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    closeModal();
                    showToast(`Shared deadline with ${targetBoard.name}!`, "success");
                } else {
                    await addDoc(privateCol(state.userId, "schoolWork"), {
                        ...basePayload,
                        completed: false,
                        ownerUid: state.userId,
                        isPrivate: true,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    closeModal();
                    showToast("Private deadline saved & synced!", "success");
                }
            });
        }
    });
}

function openEditTimeLogModal(item) {
    if (!item) return;
    const modalStart = item.startTime || "09:00";
    const modalBreak = Number(item.breakMins) || 0;
    const modalEnd = item.endTime || minsToHHMM((parseTimeToMins(modalStart) ?? 540) + (Number(item.durationMins) || 30) + modalBreak);

    openModal("Edit Time Entry", `
        <form id="wk-edit-tt-form" class="space-y-3">
            <input name="title" required value="${escapeHtml(item.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">
            <div class="grid grid-cols-2 gap-2">
                <input name="client" value="${escapeHtml(item.client || "")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client (optional)">
                <input type="number" step="1" min="0" name="hourlyRate" value="${escapeHtml(String(item.hourlyRate || ""))}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Rate ($/hr)">
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input type="date" name="dueDate" value="${escapeHtml(item.dueDate || getTodayISO())}" required class="app-input px-2 py-2 rounded-2xl text-xs">
                <input type="time" name="startTime" value="${escapeHtml(modalStart)}" required class="app-input px-2 py-2 rounded-2xl text-xs font-mono">
                <input type="time" name="endTime" value="${escapeHtml(modalEnd)}" required class="app-input px-2 py-2 rounded-2xl text-xs font-mono">
                <input type="number" name="breakMins" min="0" max="480" step="5" value="${modalBreak}" class="app-input px-2.5 py-2 rounded-2xl text-xs font-mono" placeholder="Break m">
            </div>
            <div class="grid grid-cols-2 gap-2 items-center">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${TIME_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${(item.category || "Work") === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
                </select>
                <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input type="checkbox" name="billable" class="app-checkbox" ${item.billable !== false ? "checked" : ""}>
                    <span>Billable</span>
                </label>
            </div>
            <textarea name="notes" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Notes...">${escapeHtml(item.notes || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#wk-edit-tt-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const ref = resolveExtraDocRef(item);
                if (!ref) return;
                const fd = new FormData(e.target);
                const sT = String(fd.get("startTime") || "");
                const eT = String(fd.get("endTime") || "");
                const brk = Math.max(0, Number(fd.get("breakMins")) || 0);
                const calc = calcTimeRangeDuration(sT, eT);
                const netMins = calc.valid ? (calc.mins - brk) : 0;
                if (!calc.valid || netMins <= 0) { showToast("Net duration after break must be greater than 0.", "warning"); return; }
                await updateDoc(ref, {
                    title: fd.get("title").trim(),
                    client: (fd.get("client") || "").trim(),
                    hourlyRate: parseFloat(fd.get("hourlyRate")) || 0,
                    category: fd.get("category") || "Work",
                    dueDate: fd.get("dueDate"),
                    startTime: sT,
                    endTime: eT,
                    overnight: calc.overnight,
                    breakMins: brk,
                    durationMins: netMins,
                    billable: fd.get("billable") === "on",
                    notes: (fd.get("notes") || "").trim(),
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Time entry updated!", "success");
            });
        }
    });
}

// ============================================================================
// MASTER EVENT BINDINGS
// ============================================================================

export function bindWorkEvents(container, navigate, ctx) {
    const {
        allUserBoards,
        boards,
        activeBoard,
        allProjects,
        boardProjects,
        timeLogs,
        weekLogs,
        weekDays,
        schedWeekDays,
        weekEarnings,
        scheduleTypes,
        scheduleStatuses,
        weeklyTargetHours
    } = ctx;

    const rerender = () => renderWork(container, navigate, { animate: false });

    // --- Tab Switching ---
    container.querySelectorAll("[data-wk-tab], [data-wk-tab-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
            workStore.activeWorkTab = btn.dataset.wkTab || btn.dataset.wkTabJump || "projects";
            rerender();
        });
    });

    // --- Top Hero Actions ---
    const openDeadline = (existing = null) => openWorkDeadlineModal(existing, { allUserBoards, activeBoard });
    container.querySelector("#wk-add-deadline-btn")?.addEventListener("click", () => openDeadline(null));
    container.querySelector("#wk-tab-add-deadline")?.addEventListener("click", () => openDeadline(null));

    const openSched = (opts = {}) => openWorkScheduleModal({
        projects: allProjects,
        allUserBoards,
        activeBoard,
        scheduleTypes,
        scheduleStatuses,
        ...opts
    });
    container.querySelector("#wk-add-sched-btn")?.addEventListener("click", () => openSched({ defaultScope: "this_week" }));
    container.querySelector("#wk-tab-add-sched")?.addEventListener("click", () => openSched({ defaultScope: "this_week" }));
    container.querySelector("#wk-add-meeting-btn")?.addEventListener("click", () => openSched({ defaultScope: "single_day", defaultIso: getTodayISO() }));
    container.querySelector("#wk-manage-types-btn")?.addEventListener("click", () => openScheduleSettingsModal(scheduleTypes, scheduleStatuses, weeklyTargetHours, rerender));

    container.querySelector("#wk-export-pdf-btn")?.addEventListener("click", () => openExportPdfModal(timeLogs, weekLogs, weekDays));

    container.querySelector("#wk-export-csv-btn")?.addEventListener("click", () => {
        const header = ["Date", "Start", "End", "Net Duration (hrs)", "Break (mins)", "Project/Task", "Client", "Phase", "Billable", "Rate ($/hr)", "Amount ($)", "Notes"];
        const rows = weekLogs.map((l) => {
            const hrs = ((Number(l.durationMins) || 0) / 60).toFixed(2);
            const brk = Number(l.breakMins) || 0;
            const rate = Number(l.hourlyRate) || 0;
            const amt = (l.billable !== false && rate > 0) ? (Number(hrs) * rate).toFixed(2) : "0.00";
            return [l.dueDate || "", l.startTime || "", l.endTime || "", hrs, brk, l.title || "", l.client || "", l.category || "Work", l.billable !== false ? "Yes" : "No", rate, amt, l.notes || ""]
                .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
        });
        const csv = [header.join(","), ...rows].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `nestknot-timesheet-${weekDays[0]?.iso || getTodayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("Exported weekly timesheet CSV!", "success");
    });

    container.querySelector("#wk-log-income-btn")?.addEventListener("click", async () => {
        if (!state.householdId || weekEarnings <= 0) return;
        await addDoc(householdCol(state.householdId, "finance"), {
            recordType: "income",
            title: `Work Earnings (${formatWeekSpanLabel(weekDays)})`,
            amount: Math.round(weekEarnings * 100) / 100,
            category: "Income / Salary",
            date: getTodayISO(),
            scope: "household",
            profileId: getPersonalWorkProfileId(),
            ownerUid: state.userId,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        showToast(`Logged ${formatCurrency(weekEarnings)} to Money Income!`, "success");
    });

    // ========================================================================
    // TAB 1: MULTI-BOARD, TEAM INVITES, DRAGGABLE LISTS & 2D DRAGGABLE CARDS
    // ========================================================================

    container.querySelector("#wk-board-switcher")?.addEventListener("change", async (e) => {
        workStore.activeBoardId = e.target.value;
        await saveUserPrefs({ workActiveBoardId: workStore.activeBoardId });
        rerender();
    });
    container.querySelector("#wk-new-board-btn")?.addEventListener("click", () => openBoardModal(null, allUserBoards, rerender));
    container.querySelector("#wk-board-settings-btn")?.addEventListener("click", () => {
        if (activeBoard) openBoardModal(activeBoard, allUserBoards, rerender);
    });
    container.querySelector("#wk-board-invite-btn")?.addEventListener("click", () => {
        if (activeBoard) openBoardInviteModal(activeBoard, rerender);
    });
    container.querySelector("#wk-manage-members-btn")?.addEventListener("click", () => {
        if (activeBoard) openBoardMembersModal(activeBoard, rerender);
    });

    container.querySelectorAll("[data-wk-proj-view]").forEach((btn) => {
        btn.addEventListener("click", () => { workStore.projectViewMode = btn.dataset.wkProjView || "board"; rerender(); });
    });

    container.querySelectorAll("[data-wk-density]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            workStore.cardDensity = btn.dataset.wkDensity === "compact" ? "compact" : "rich";
            await saveUserPrefs({ workCardDensity: workStore.cardDensity });
            rerender();
        });
    });

    // Board Filters
    container.querySelectorAll("[data-wk-filter-member]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.wkFilterMember;
            workStore.filterMemberId = workStore.filterMemberId === id ? "all" : id;
            rerender();
        });
    });
    container.querySelector("#wk-proj-search")?.addEventListener("input", (e) => { workStore.projectSearchTerm = e.target.value; rerender(); });
    container.querySelector("#wk-filter-label")?.addEventListener("change", (e) => { workStore.filterLabelId = e.target.value || "all"; rerender(); });
    container.querySelector("#wk-filter-priority")?.addEventListener("change", (e) => { workStore.filterPriority = e.target.value || "all"; rerender(); });
    container.querySelector("#wk-filter-open-btn")?.addEventListener("click", () => { workStore.filterOnlyOpen = !workStore.filterOnlyOpen; rerender(); });
    container.querySelector("#wk-clear-board-filters")?.addEventListener("click", () => {
        workStore.projectSearchTerm = "";
        workStore.filterMemberId = "all";
        workStore.filterLabelId = "all";
        workStore.filterPriority = "all";
        workStore.filterOnlyOpen = false;
        rerender();
    });

    // List Actions (Add, Collapse/Expand, Options)
    const openAddList = () => {
        if (activeBoard) openListOptionsModal(null, activeBoard, boardProjects, rerender);
    };
    container.querySelector("#wk-add-list-btn")?.addEventListener("click", openAddList);
    container.querySelector("#wk-board-add-list-col")?.addEventListener("click", openAddList);

    const toggleListCollapsed = async (listId, nextVal) => {
        if (!activeBoard) return;
        const nextLists = activeBoard.lists.map((l) => l.id === listId ? { ...l, collapsed: nextVal } : l);
        await updateWorkBoardDoc(activeBoard, { lists: nextLists });
        rerender();
    };
    container.querySelectorAll(".wk-list-collapse").forEach((btn) => {
        btn.addEventListener("click", (e) => { e.stopPropagation(); toggleListCollapsed(btn.dataset.listId, true); });
    });
    container.querySelectorAll("[data-expand-list]").forEach((el) => {
        el.addEventListener("click", () => {
            if (Date.now() < workStore.suppressCardClickUntil) return;
            toggleListCollapsed(el.dataset.expandList, false);
        });
    });

    container.querySelectorAll(".wk-list-edit").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const listObj = activeBoard?.lists?.find((l) => l.id === btn.dataset.listId);
            if (listObj) openListOptionsModal(listObj, activeBoard, boardProjects, rerender);
        });
    });

    // Inline + Add a card straight into THAT specific list (saved in workItems with board memberUids)
    container.querySelectorAll(".wk-inline-card-form").forEach((form) => {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!state.householdId || !state.userId || !activeBoard) return;
            const title = String(new FormData(e.target).get("title") || "").trim();
            if (!title) return;
            const listId = form.dataset.listId || activeBoard.lists[0]?.id || "list_intake";
            const listObj = activeBoard.lists.find((l) => l.id === listId);
            const maxOrder = boardProjects
                .filter((c) => (c.listId || c.stage) === listId)
                .reduce((m, c) => Math.max(m, Number(c.order) || 0), 0);

            const persistedBoard = await ensureBoardPersisted(activeBoard);
            const ownerUid = persistedBoard.ownerUid || state.userId;
            const memberUids = Array.from(new Set([ownerUid, state.userId, ...(persistedBoard.memberUids || [])].filter(Boolean)));

            await addDoc(householdCol(state.householdId, "workItems"), {
                kind: "work_project",
                boardId: persistedBoard.id,
                sharedBoardId: persistedBoard.id,
                sharedBoardName: persistedBoard.name,
                listId,
                stage: listId,
                title,
                description: "",
                notes: "",
                priority: "none",
                labels: [],
                memberIds: [],
                checklists: [],
                links: [],
                coverColor: "",
                coverPattern: "none",
                coverMode: "banner",
                client: "",
                permitNumber: "",
                location: "",
                estimatedHours: 0,
                watching: false,
                completed: false,
                order: maxOrder + 100,
                activity: [createActivityEntry("system", `added this card to ${listObj?.label || "List"}`)],
                ownerUid,
                memberUids,
                isPrivate: memberUids.length <= 1,
                profileId: getPersonalWorkProfileId(),
                createdBy: state.userId,
                createdAtMs: Date.now(),
                createdAt: serverTimestamp()
            });
            e.target.reset();
        });
    });

    // 1-Tap Completion Circle on Card Front
    container.querySelectorAll("[data-card-toggle-done]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const card = allProjects.find((c) => c.id === btn.dataset.cardToggleDone);
            const ref = resolveSchoolWorkDocRef(card);
            if (!card || !ref) return;
            const nextDone = !Boolean(card.completed);
            const nextAct = [createActivityEntry("system", nextDone ? "marked this card complete" : "marked this card incomplete"), ...getCardActivity(card)].slice(0, 80);
            await updateDoc(ref, {
                completed: nextDone,
                activity: nextAct,
                updatedAt: serverTimestamp()
            });
            if (nextDone) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
        });
    });

    // Board Wheel Scroll & Edge Auto-Scrolling While Dragging Lists OR Cards
    const boardScroller = container.querySelector("#wk-board-scroll");
    if (boardScroller) {
        boardScroller.addEventListener("wheel", (e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && boardScroller.scrollWidth > boardScroller.clientWidth) {
                e.preventDefault();
                boardScroller.scrollLeft += e.deltaY;
            }
        }, { passive: false });

        const runEdgeScroll = () => {
            if (!workStore.boardAutoScrollSpeed || !boardScroller) {
                workStore.boardAutoScrollRaf = null;
                return;
            }
            boardScroller.scrollLeft += workStore.boardAutoScrollSpeed;
            workStore.boardAutoScrollRaf = requestAnimationFrame(runEdgeScroll);
        };

        boardScroller.addEventListener("dragover", (e) => {
            e.preventDefault();
            const rect = boardScroller.getBoundingClientRect();
            const edgePx = 95;
            if (e.clientX < rect.left + edgePx) {
                workStore.boardAutoScrollSpeed = -14;
                if (workStore.boardAutoScrollRaf === null) workStore.boardAutoScrollRaf = requestAnimationFrame(runEdgeScroll);
            } else if (e.clientX > rect.right - edgePx) {
                workStore.boardAutoScrollSpeed = 14;
                if (workStore.boardAutoScrollRaf === null) workStore.boardAutoScrollRaf = requestAnimationFrame(runEdgeScroll);
            } else {
                stopBoardAutoScroll();
            }
        });
        boardScroller.addEventListener("dragleave", (e) => { if (!boardScroller.contains(e.relatedTarget)) stopBoardAutoScroll(); });
        boardScroller.addEventListener("drop", () => stopBoardAutoScroll());
    }

    // Unified Drag State: BOTH List Reordering AND 2D Card Dragging
    let dragKind = null; // "card" | "list" | null
    let draggedCardId = null;
    let draggedListId = null;

    const clearDropIndicators = () => {
        container.querySelectorAll(".drag-over, .drop-before, .drop-after, .list-drop-left, .list-drop-right").forEach((el) => {
            el.classList.remove("drag-over", "drop-before", "drop-after", "list-drop-left", "list-drop-right");
        });
    };

    const reorderListsByDrag = async (sourceId, targetId, insertBefore = true) => {
        if (!activeBoard || !sourceId || !targetId || sourceId === targetId) return;
        const lists = [...activeBoard.lists];
        const srcIdx = lists.findIndex((l) => l.id === sourceId);
        if (srcIdx < 0) return;
        const [moved] = lists.splice(srcIdx, 1);
        const destIdx = lists.findIndex((l) => l.id === targetId);
        if (destIdx < 0) return;
        lists.splice(insertBefore ? destIdx : destIdx + 1, 0, moved);
        await updateWorkBoardDoc(activeBoard, { lists });
        showToast(`Moved list "${moved.label}"!`, "success");
        rerender();
    };

    const moveOrReorderCard = async (cardId, targetListId, beforeCardId = null) => {
        if (!cardId || !targetListId || !activeBoard) return;
        const card = allProjects.find((c) => c.id === cardId);
        if (!card) return;

        const oldListId = card.listId || card.stage || activeBoard.lists[0]?.id;
        const sameList = oldListId === targetListId;

        const destCards = boardProjects
            .filter((c) => c.id !== cardId && (c.listId || c.stage || activeBoard.lists[0]?.id) === targetListId)
            .sort((a, b) => ((Number(a.order) || 0) - (Number(b.order) || 0)) || ((a.createdAtMs || 0) - (b.createdAtMs || 0)));

        let insertIdx = destCards.length;
        if (beforeCardId) {
            const idx = destCards.findIndex((c) => c.id === beforeCardId);
            if (idx >= 0) insertIdx = idx;
        }
        destCards.splice(insertIdx, 0, card);

        const oldListLabel = activeBoard.lists.find((l) => l.id === oldListId)?.label || "List";
        const newListLabel = activeBoard.lists.find((l) => l.id === targetListId)?.label || "List";
        const nextAct = sameList
            ? getCardActivity(card)
            : [createActivityEntry("system", `moved this card from ${oldListLabel} to ${newListLabel}`), ...getCardActivity(card)].slice(0, 80);

        await Promise.all(destCards.map((c, idx) => {
            const ord = (idx + 1) * 100;
            const ref = resolveSchoolWorkDocRef(c);
            if (!ref) return Promise.resolve();
            if (c.id === cardId) {
                return updateDoc(ref, {
                    listId: targetListId,
                    stage: targetListId,
                    order: ord,
                    activity: nextAct,
                    updatedAt: serverTimestamp()
                });
            }
            if ((Number(c.order) || 0) !== ord) {
                return updateDoc(ref, { order: ord });
            }
            return Promise.resolve();
        }));

        if (!sameList) {
            showToast(`Moved to ${newListLabel}!`, "success");
            requestAnimationFrame(() => {
                const colEl = container.querySelector(`[data-board-drop-list="${safeCssEscape(targetListId)}"]`);
                colEl?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
            });
        }
    };

    // Card Drag & Click Bindings
    container.querySelectorAll("[data-board-card-id]").forEach((cardEl) => {
        cardEl.addEventListener("click", (e) => {
            if (Date.now() < workStore.suppressCardClickUntil) return;
            if (e.target.closest("button, a")) return;
            const card = allProjects.find((x) => x.id === cardEl.dataset.boardCardId);
            if (card) openProjectCardDetailModal(card, ctx, container, navigate);
        });

        cardEl.addEventListener("dragstart", (e) => {
            e.stopPropagation();
            dragKind = "card";
            draggedCardId = cardEl.dataset.boardCardId;
            draggedListId = null;
            cardEl.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", `card:${draggedCardId}`);
        });

        cardEl.addEventListener("dragend", () => {
            workStore.suppressCardClickUntil = Date.now() + 260;
            stopBoardAutoScroll();
            cardEl.classList.remove("dragging");
            clearDropIndicators();
            dragKind = null;
            draggedCardId = null;
        });

        cardEl.addEventListener("dragover", (e) => {
            if (dragKind !== "card" || !draggedCardId || draggedCardId === cardEl.dataset.boardCardId) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = cardEl.getBoundingClientRect();
            const isTopHalf = e.clientY < rect.top + rect.height / 2;
            cardEl.classList.toggle("drop-before", isTopHalf);
            cardEl.classList.toggle("drop-after", !isTopHalf);
        });

        cardEl.addEventListener("dragleave", () => {
            cardEl.classList.remove("drop-before", "drop-after");
        });

        cardEl.addEventListener("drop", async (e) => {
            if (dragKind !== "card" || !draggedCardId || draggedCardId === cardEl.dataset.boardCardId) return;
            e.preventDefault();
            e.stopPropagation();
            stopBoardAutoScroll();
            const rect = cardEl.getBoundingClientRect();
            const isTopHalf = e.clientY < rect.top + rect.height / 2;
            const targetListId = cardEl.dataset.cardListId;
            const siblingCards = Array.from(cardEl.parentElement.querySelectorAll("[data-board-card-id]"));
            const selfIdx = siblingCards.indexOf(cardEl);
            const beforeId = isTopHalf
                ? cardEl.dataset.boardCardId
                : (siblingCards[selfIdx + 1]?.dataset?.boardCardId || null);
            const movingId = draggedCardId;
            clearDropIndicators();
            dragKind = null;
            draggedCardId = null;
            await moveOrReorderCard(movingId, targetListId, beforeId);
        });
    });

    // List Column Drag & Drop Bindings
    container.querySelectorAll("[data-list-drag-id]").forEach((col) => {
        col.addEventListener("dragstart", (e) => {
            if (e.target.closest("[data-board-card-id], input, textarea, button")) {
                e.preventDefault();
                return;
            }
            dragKind = "list";
            draggedListId = col.dataset.listDragId;
            draggedCardId = null;
            col.classList.add("is-dragging-list");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", `list:${draggedListId}`);
        });

        col.addEventListener("dragend", () => {
            workStore.suppressCardClickUntil = Date.now() + 260;
            stopBoardAutoScroll();
            col.classList.remove("is-dragging-list");
            clearDropIndicators();
            dragKind = null;
            draggedListId = null;
        });

        col.addEventListener("dragover", (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (dragKind === "list" && draggedListId && draggedListId !== col.dataset.listDragId) {
                const rect = col.getBoundingClientRect();
                const isLeftHalf = e.clientX < rect.left + rect.width / 2;
                col.classList.toggle("list-drop-left", isLeftHalf);
                col.classList.toggle("list-drop-right", !isLeftHalf);
            } else if (dragKind === "card") {
                col.classList.add("drag-over");
            }
        });

        col.addEventListener("dragleave", (e) => {
            if (!col.contains(e.relatedTarget)) {
                col.classList.remove("drag-over", "list-drop-left", "list-drop-right");
            }
        });

        col.addEventListener("drop", async (e) => {
            e.preventDefault();
            stopBoardAutoScroll();
            const targetListId = col.dataset.listDragId || col.dataset.boardDropList;

            if (dragKind === "list" && draggedListId && targetListId && draggedListId !== targetListId) {
                const rect = col.getBoundingClientRect();
                const isLeftHalf = e.clientX < rect.left + rect.width / 2;
                const movingListId = draggedListId;
                clearDropIndicators();
                dragKind = null;
                draggedListId = null;
                await reorderListsByDrag(movingListId, targetListId, isLeftHalf);
                return;
            }

            if (dragKind === "card" && draggedCardId && targetListId) {
                const movingCardId = draggedCardId;
                clearDropIndicators();
                dragKind = null;
                draggedCardId = null;
                await moveOrReorderCard(movingCardId, targetListId, null);
                return;
            }

            clearDropIndicators();
        });
    });

    // ========================================================================
    // TAB 2: STRICTLY PRIVATE TIME TRACKER + BREAK TIME BINDINGS
    // ========================================================================

    container.querySelector("#wk-tt-label")?.addEventListener("input", (e) => { workStore.ttLabelInput = e.target.value; });
    container.querySelector("#wk-tt-client")?.addEventListener("input", (e) => { workStore.ttClientInput = e.target.value; });
    container.querySelector("#wk-tt-rate")?.addEventListener("input", (e) => { workStore.ttHourlyRateInput = e.target.value; });
    container.querySelector("#wk-tt-billable-toggle")?.addEventListener("click", () => { workStore.ttBillable = !workStore.ttBillable; rerender(); });
    container.querySelectorAll("[data-wk-tt-cat]").forEach((btn) => btn.addEventListener("click", () => { workStore.ttCategory = btn.dataset.wkTtCat || "Work"; rerender(); }));
    container.querySelector("#wk-tt-week-prev")?.addEventListener("click", () => { workStore.ttWeekOffset--; workStore.ttSelectedDayISO = ""; rerender(); });
    container.querySelector("#wk-tt-week-today")?.addEventListener("click", () => { workStore.ttWeekOffset = 0; workStore.ttSelectedDayISO = ""; workStore.ttManualDate = getTodayISO(); rerender(); });
    container.querySelector("#wk-tt-week-next")?.addEventListener("click", () => { workStore.ttWeekOffset++; workStore.ttSelectedDayISO = ""; rerender(); });
    container.querySelectorAll("[data-wk-tt-day-col]").forEach((btn) => btn.addEventListener("click", () => {
        const iso = btn.dataset.wkTtDayCol;
        workStore.ttManualDate = iso;
        workStore.ttSelectedDayISO = workStore.ttSelectedDayISO === iso ? "" : iso;
        rerender();
    }));
    container.querySelector("#wk-tt-clear-day")?.addEventListener("click", () => { workStore.ttSelectedDayISO = ""; rerender(); });

    const mStart = container.querySelector("#wk-tt-m-start");
    const mEnd = container.querySelector("#wk-tt-m-end");
    const mBreak = container.querySelector("#wk-tt-m-break");
    container.querySelector("#wk-tt-m-date")?.addEventListener("change", (e) => { workStore.ttManualDate = e.target.value || getTodayISO(); rerender(); });
    mStart?.addEventListener("input", (e) => { workStore.ttManualStartTime = e.target.value; syncManualDurationPreview(container); });
    mEnd?.addEventListener("input", (e) => { workStore.ttManualEndTime = e.target.value; syncManualDurationPreview(container); });
    mBreak?.addEventListener("input", (e) => { workStore.ttManualBreakMins = Math.max(0, Number(e.target.value) || 0); syncManualDurationPreview(container); });
    container.querySelector("#wk-tt-m-notes")?.addEventListener("input", (e) => { workStore.ttManualNotes = e.target.value; });
    container.querySelectorAll("[data-wk-tt-qdate]").forEach((btn) => btn.addEventListener("click", () => { workStore.ttManualDate = btn.dataset.wkTtQdate; rerender(); }));
    container.querySelectorAll("[data-wk-tt-span]").forEach((btn) => btn.addEventListener("click", () => {
        const span = parseInt(btn.dataset.wkTtSpan, 10) || 60;
        const sM = parseTimeToMins(workStore.ttManualStartTime) ?? 540;
        workStore.ttManualStartTime = minsToHHMM(sM);
        workStore.ttManualEndTime = minsToHHMM(sM + span);
        if (mStart) mStart.value = workStore.ttManualStartTime;
        if (mEnd) mEnd.value = workStore.ttManualEndTime;
        syncManualDurationPreview(container);
    }));
    container.querySelectorAll("[data-wk-tt-brk]").forEach((btn) => btn.addEventListener("click", () => {
        workStore.ttManualBreakMins = parseInt(btn.dataset.wkTtBrk, 10) || 0;
        if (mBreak) mBreak.value = String(workStore.ttManualBreakMins);
        rerender();
    }));
    container.querySelectorAll("[data-wk-tt-range]").forEach((btn) => btn.addEventListener("click", () => { workStore.ttSelectedDayISO = ""; workStore.ttFilterRange = btn.dataset.wkTtRange; rerender(); }));
    container.querySelector("#wk-tt-filter-cat")?.addEventListener("change", (e) => { workStore.ttFilterCat = e.target.value; rerender(); });
    container.querySelector("#wk-tt-search")?.addEventListener("input", (e) => { workStore.ttHistorySearch = e.target.value; rerender(); });

    const saveTimeSession = async (mins, { dateISO = getTodayISO(), startTime = "", endTime = "", breakMins = 0, overnight = false, notes = "", anchorEl = null } = {}) => {
        if (!mins || mins <= 0 || !state.userId) return;
        const title = (workStore.ttLabelInput || "").trim() || `${workStore.ttCategory} Session`;
        await addDoc(privateCol(state.userId, "extras"), {
            moduleType: "time_tracker",
            title,
            category: workStore.ttCategory,
            projectId: workStore.ttLinkedProjectId || "",
            client: (workStore.ttClientInput || "").trim(),
            hourlyRate: parseFloat(workStore.ttHourlyRateInput) || 0,
            durationMins: mins,
            breakMins: Math.max(0, Math.round(Number(breakMins) || 0)),
            dueDate: dateISO,
            startTime,
            endTime,
            overnight: Boolean(overnight),
            billable: Boolean(workStore.ttBillable),
            notes: (notes || "").trim(),
            profileId: getPersonalWorkProfileId(),
            ownerUid: state.userId,
            isPrivate: true,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        if (anchorEl) {
            const rect = anchorEl.getBoundingClientRect();
            if (rect.width > 0) createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
        }
        showToast(`Logged ${fmtDurationHuman(mins)} net${breakMins > 0 ? ` (${breakMins}m break)` : ""} privately!`, "success");
    };

    container.querySelector("#wk-tt-start-btn")?.addEventListener("click", () => {
        if (workStore.ttRunning && !workStore.ttOnBreak) {
            clearInterval(workStore.ttInterval);
            workStore.ttInterval = null;
            workStore.ttRunning = false;
        } else {
            workStore.ttOnBreak = false;
            startStopwatchLoop();
        }
        rerender();
    });

    container.querySelector("#wk-tt-break-btn")?.addEventListener("click", () => {
        if (workStore.ttOnBreak) {
            workStore.ttOnBreak = false;
            startStopwatchLoop();
            showToast("Break ended — back in focus! ✨", "info");
        } else {
            workStore.ttOnBreak = true;
            startStopwatchLoop();
            showToast("Coffee break started ☕", "info");
        }
        rerender();
    });

    container.querySelector("#wk-tt-stop-btn")?.addEventListener("click", async (e) => {
        if (workStore.ttElapsedSec <= 0) return;
        clearInterval(workStore.ttInterval); workStore.ttInterval = null; workStore.ttRunning = false; workStore.ttOnBreak = false;
        const mins = Math.max(1, Math.round(workStore.ttElapsedSec / 60));
        const brkMins = Math.round(workStore.ttBreakSec / 60);
        const endHHMM = getNowHHMM();
        const startHHMM = workStore.ttLiveStartTime || minsToHHMM((parseTimeToMins(endHHMM) ?? 0) - (mins + brkMins));
        const calc = calcTimeRangeDuration(startHHMM, endHHMM);
        workStore.ttElapsedSec = 0; workStore.ttBreakSec = 0; workStore.ttLiveStartTime = "";
        await saveTimeSession(mins, { dateISO: getTodayISO(), startTime: startHHMM, endTime: endHHMM, breakMins: brkMins, overnight: calc.overnight, anchorEl: e.currentTarget });
        workStore.ttLabelInput = "";
        workStore.ttLinkedProjectId = "";
        rerender();
    });

    container.querySelector("#wk-tt-reset-btn")?.addEventListener("click", () => {
        clearInterval(workStore.ttInterval); workStore.ttInterval = null; workStore.ttRunning = false; workStore.ttOnBreak = false; workStore.ttElapsedSec = 0; workStore.ttBreakSec = 0; workStore.ttLiveStartTime = "";
        rerender();
    });

    container.querySelector("#wk-tt-manual-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const sT = String(fd.get("startTime") || "");
        const eT = String(fd.get("endTime") || "");
        const brk = Math.max(0, Number(fd.get("breakMins")) || 0);
        const calc = calcTimeRangeDuration(sT, eT);
        const netMins = calc.valid ? (calc.mins - brk) : 0;
        if (!calc.valid || netMins <= 0) { showToast("Net work duration after break must be > 0.", "warning"); return; }
        await saveTimeSession(netMins, { dateISO: String(fd.get("date") || getTodayISO()), startTime: sT, endTime: eT, breakMins: brk, overnight: calc.overnight, notes: String(fd.get("notes") || ""), anchorEl: e.target.querySelector('button[type="submit"]') });
        workStore.ttManualStartTime = eT;
        workStore.ttManualEndTime = minsToHHMM((parseTimeToMins(eT) ?? 540) + 60);
        workStore.ttManualBreakMins = 0;
        workStore.ttManualNotes = "";
        rerender();
    });

    container.querySelectorAll(".wk-tt-resume").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        if (!item) return;
        workStore.ttLabelInput = item.title || "";
        workStore.ttClientInput = item.client || "";
        workStore.ttLinkedProjectId = item.projectId || "";
        workStore.ttHourlyRateInput = item.hourlyRate ? String(item.hourlyRate) : "";
        if (TIME_CATEGORIES.includes(item.category)) workStore.ttCategory = item.category;
        workStore.ttBillable = item.billable !== false;
        workStore.ttOnBreak = false;
        if (!workStore.ttRunning) startStopwatchLoop();
        rerender();
    }));
    container.querySelectorAll(".wk-tt-edit").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        if (item) openEditTimeLogModal(item);
    }));
    container.querySelectorAll(".wk-tt-del").forEach((btn) => btn.addEventListener("click", async () => {
        const item = state.extras.find((x) => x.id === btn.dataset.exId);
        const ok = await confirmDeleteModal({ title: "Delete time entry?", itemName: item?.title || "Session" });
        const ref = resolveExtraDocRef(item);
        if (!ok || !ref) return;
        await deleteDoc(ref);
        showToast("Time entry removed.", "info");
    }));

    // ========================================================================
    // TAB 3: INDEPENDENT SCHEDULE & MEETINGS (PURE DRAG-AND-DROP + PROJECT LINK)
    // ========================================================================

    container.querySelector("#wk-sched-week-prev")?.addEventListener("click", () => { workStore.schedWeekOffset--; rerender(); });
    container.querySelector("#wk-sched-week-today")?.addEventListener("click", () => { workStore.schedWeekOffset = 0; rerender(); });
    container.querySelector("#wk-sched-week-next")?.addEventListener("click", () => { workStore.schedWeekOffset++; rerender(); });

    container.querySelectorAll("[data-wk-quick-day-iso]").forEach((btn) => {
        btn.addEventListener("click", () => openSched({
            defaultScope: "single_day",
            defaultIso: btn.dataset.wkQuickDayIso || getTodayISO(),
            defaultDay: btn.dataset.wkQuickDayName || "Monday"
        }));
    });
    container.querySelectorAll("[data-sched-stream]").forEach((btn) => {
        btn.addEventListener("click", () => { workStore.schedStreamFilter = btn.dataset.schedStream || "all"; rerender(); });
    });
    container.querySelector("#wk-sched-status-filter")?.addEventListener("change", (e) => { workStore.schedStatusFilter = e.target.value || "all"; rerender(); });

    // Click Linked Project Pill -> Jump straight into the 2-column Card Detail Modal
    container.querySelectorAll(".wk-open-linked-proj").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const pid = btn.dataset.projId;
            const pname = String(btn.dataset.projName || "").trim().toLowerCase();
            const found = allProjects.find((p) => (pid && p.id === pid) || (pname && String(p.title || "").trim().toLowerCase() === pname));
            if (found) openProjectCardDetailModal(found, ctx, container, navigate);
            else showToast("Linked project card not found.", "info");
        });
    });

    container.querySelectorAll(".wk-cycle-status").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            const ref = resolveSchoolWorkDocRef(item);
            if (!item || !ref) return;
            const curIdx = scheduleStatuses.findIndex((s) => s.id === (item.status || "scheduled"));
            const nextMeta = scheduleStatuses[(curIdx + 1 + scheduleStatuses.length) % scheduleStatuses.length] || scheduleStatuses[0];
            await updateDoc(ref, {
                status: nextMeta.id,
                updatedAt: serverTimestamp()
            });
            if (nextMeta.id === "completed") {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
            showToast(`Status → ${nextMeta.icon} ${nextMeta.label}`, "info");
        });
    });

    const moveScheduleToIso = async (blockId, targetIso) => {
        if (!blockId || !targetIso) return;
        const item = state.schoolWork.find((x) => x.id === blockId);
        const ref = resolveSchoolWorkDocRef(item);
        if (!item || !ref) return;
        const dayName = getWeekdayNameFromISO(targetIso);
        await updateDoc(ref, {
            dueDate: targetIso,
            dayOfWeek: dayName,
            daysOfWeek: [dayName],
            updatedAt: serverTimestamp()
        });
        showToast(`Moved block to ${formatDateShort(targetIso)}!`, "success");
    };

    let draggedSchedId = null;
    container.querySelectorAll("[data-sched-drag-id]").forEach((cardEl) => {
        cardEl.addEventListener("dragstart", (e) => {
            draggedSchedId = cardEl.dataset.schedDragId;
            cardEl.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", draggedSchedId);
        });
        cardEl.addEventListener("dragend", () => {
            cardEl.classList.remove("dragging");
            container.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
            draggedSchedId = null;
        });
    });

    container.querySelectorAll("[data-sched-drop-iso]").forEach((col) => {
        col.addEventListener("dragover", (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; col.classList.add("drag-over"); });
        col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("drag-over"); });
        col.addEventListener("drop", async (e) => {
            e.preventDefault();
            col.classList.remove("drag-over");
            const id = e.dataTransfer.getData("text/plain") || draggedSchedId;
            const targetIso = col.dataset.schedDropIso;
            if (!id || !targetIso) return;
            await moveScheduleToIso(id, targetIso);
        });
    });

    container.querySelectorAll(".wk-shift-launch-timer").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const shift = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (!shift) return;
            workStore.ttLabelInput = shift.projectName ? `${shift.projectName} — ${shift.title}` : (shift.title || "Work Session");
            workStore.ttClientInput = shift.client || "";
            workStore.ttLinkedProjectId = shift.projectId || "";
            workStore.ttBillable = shift.billable !== false;
            workStore.ttOnBreak = false;
            const ws = shift.workstream || shift.shiftMode || "office";
            workStore.ttCategory = ws === "focus" ? "Deep Focus" : (ws === "client" || ws === "remote") ? "Client Call" : (ws === "office" || ws === "drafting") ? "Design / Build" : "Work";
            workStore.activeWorkTab = "timetracker";
            if (!workStore.ttRunning) startStopwatchLoop();
            showToast(`Clocked in for "${workStore.ttLabelInput}"!`, "success");
            rerender();
        });
    });

    container.querySelectorAll(".wk-dup-shift").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
            if (item) openDuplicateShiftModal(item, schedWeekDays, allUserBoards);
        });
    });

    // ========================================================================
    // TAB 4 & 5: DEADLINES + STRICTLY PRIVATE GOALS & GEAR
    // ========================================================================

    container.querySelector("#wk-show-completed")?.addEventListener("change", (e) => { workStore.showCompletedDeadlines = e.target.checked; rerender(); });
    container.querySelectorAll(".wk-toggle-cb").forEach((cb) => cb.addEventListener("change", async (e) => {
        const item = state.schoolWork.find((x) => x.id === cb.dataset.wkId);
        const ref = resolveSchoolWorkDocRef(item);
        if (!ref) return;
        await updateDoc(ref, { completed: cb.checked, updatedAt: serverTimestamp() });
        if (cb.checked) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
    }));
    container.querySelectorAll(".wk-edit-deadline").forEach((btn) => btn.addEventListener("click", () => {
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openDeadline(item);
    }));
    container.querySelectorAll(".wk-edit-sched").forEach((btn) => btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (item) openSched({ existing: item, defaultScope: "single_day", defaultIso: item.dueDate || getTodayISO() });
    }));
    container.querySelectorAll(".wk-del-sw").forEach((btn) => btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const item = state.schoolWork.find((x) => x.id === btn.dataset.wkId);
        if (!item) return;
        if (item._storage === "workItems" && item.ownerUid !== state.userId && item.createdBy !== state.userId) {
            showToast("Only the creator or board owner can delete this shared team item.", "warning");
            return;
        }
        const ok = await confirmDeleteModal({ title: "Delete this item?", itemName: item?.title || "Work item" });
        const ref = resolveSchoolWorkDocRef(item);
        if (!ok || !ref) return;
        await deleteDoc(ref);
        showToast("Item removed.", "info");
    }));

    container.querySelector("#wk-add-goal-btn")?.addEventListener("click", () => {
        openModal("Add Career Goal (Private)", `
            <form id="wk-goal-form" class="space-y-3">
                <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Launch portfolio v2, Pass licensing exam">
                <div class="flex gap-2.5 pt-1">
                    <button type="button" id="wk-m-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                    <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Goal</button>
                </div>
            </form>
        `, {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#wk-m-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#wk-goal-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    if (!state.userId) return;
                    const title = new FormData(e.target).get("title").trim();
                    if (!title) return;
                    await addDoc(privateCol(state.userId, "schoolWork"), {
                        kind: "work_goal",
                        title,
                        progress: 0,
                        completed: false,
                        profileId: getPersonalWorkProfileId(),
                        ownerUid: state.userId,
                        isPrivate: true,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    closeModal();
                    showToast("Private career goal added!", "success");
                });
            }
        });
    });

    container.querySelectorAll(".wk-goal-slider").forEach((sl) => sl.addEventListener("change", async () => {
        const item = state.schoolWork.find((x) => x.id === sl.dataset.wkId);
        const ref = resolveSchoolWorkDocRef(item);
        if (!ref) return;
        const val = Number(sl.value) || 0;
        await updateDoc(ref, { progress: val, completed: val >= 100, updatedAt: serverTimestamp() });
    }));

    container.querySelector("#wk-gear-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state.userId) return;
        const title = new FormData(e.target).get("title").trim();
        if (!title) return;
        await addDoc(privateCol(state.userId, "schoolWork"), {
            kind: "work_gear",
            title,
            completed: false,
            profileId: getPersonalWorkProfileId(),
            ownerUid: state.userId,
            isPrivate: true,
            createdBy: state.userId,
            createdAt: serverTimestamp()
        });
        e.target.reset();
    });
}
