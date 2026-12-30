// ============================================================================
// NestKnot — Work 2-Column Studios (Project Card Studio + Schedule Block Studio)
// Shared Cover Studio (16 Gradients • 20 Solids + Color Wheel • 8 Patterns)
// Shared Editable Labels • Smart Agenda Templates • Post-Session Wrap-Up
// Exports: openProjectCardDetailModal, openScheduleBlockStudioModal
// ============================================================================

import {
    householdCol,
    privateCol,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../../firebase.js";

import {
    state,
    getTodayISO,
    getPersonalWorkProfileId,
    resolveSchoolWorkDocRef,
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
    CARD_COVER_PRESETS,
    CARD_COVER_PATTERNS,
    PRIORITY_OPTIONS,
    AGENDA_TEMPLATES,
    DEFAULT_WORKSTREAMS,
    DEFAULT_SCHEDULE_STATUSES,
    getBoardsData,
    isBoardShared,
    ensureBoardPersisted,
    updateWorkBoardDoc,
    getAllCardLabels,
    saveCardLabels,
    getBoardMembers,
    getPriorityMeta,
    resolveCardCoverVisual,
    resolveWorkstreamMeta,
    resolveStatusMeta,
    getCardChecklists,
    getCardChecklistStats,
    getCardLinks,
    getCardActivity,
    getCardWorkStats,
    isVideoCallLocation,
    getSessionTimingState,
    createActivityEntry,
    formatRelativeTime,
    safeHref,
    fmtDurationHuman,
    fmtDecimalHours,
    getWeekdayNameFromISO,
    parseTimeToMins,
    minsToHHMM,
    calcTimeRangeDuration,
    isoToLocalDate,
    dateObjToISO,
    renderWork
} from "./work.js";

// ============================================================================
// SHARED STUDIO UI BUILDERS (COVER STUDIO • EDITABLE LABELS • ACTIVITY • AVATARS)
// ============================================================================

function resolveActivityAvatarHtml(act, allMembers) {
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
}

function renderCoverStudioPanelMarkup(item, { title = "🎨 Card Cover Studio" } = {}) {
    const customHex = /^#[0-9a-f]{6}$/i.test(item.coverColor || "") ? item.coverColor : "#6366f1";
    return `
        <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
            <div class="flex items-center justify-between">
                <span class="text-xs font-extrabold">${escapeHtml(title)}</span>
                <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
            </div>

            <div class="space-y-1.5">
                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">16 Luminous Gradients</p>
                <div class="grid grid-cols-4 sm:grid-cols-9 gap-1.5">
                    <button type="button" data-cd-set-cover="" class="h-8 rounded-xl border text-[10px] font-bold btn-secondary ${!item.coverColor ? "ring-2 ring-teal-400" : ""}">None</button>
                    ${CARD_COVER_PRESETS.map((cp) => `
                        <button
                            type="button"
                            data-cd-set-cover="${cp.id}"
                            title="${escapeHtml(cp.label)}"
                            class="h-8 rounded-xl border-2 cursor-pointer transition-transform hover:scale-105 ${item.coverColor === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}"
                            style="background:${cp.css};"
                        ></button>
                    `).join("")}
                </div>
            </div>

            <div class="space-y-1.5">
                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">20 Solid Colors &amp; Custom Wheel</p>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `
                        <button type="button" data-cd-set-cover="${hex}" class="w-5 h-5 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${item.coverColor === hex ? "border-white ring-2 ring-teal-400 scale-110" : "border-white/40"}" style="background:${hex};"></button>
                    `).join("")}
                    <label class="wk-color-wheel-wrap" title="Pick any custom hex cover color">
                        <input type="color" id="cd-custom-cover-color" value="${escapeHtml(customHex)}">
                        <span>Custom</span>
                    </label>
                </div>
            </div>

            ${item.coverColor ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                    <div class="space-y-1">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">8 Pattern Overlays</span>
                        <div class="flex flex-wrap gap-1">
                            ${CARD_COVER_PATTERNS.map((pat) => `
                                <button type="button" data-cd-set-pattern="${pat.id}" class="px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${item.coverPattern === pat.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(pat.label)}</button>
                            `).join("")}
                        </div>
                    </div>
                    <div class="space-y-1">
                        <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Card Display Style</span>
                        <div class="flex flex-wrap gap-1">
                            <button type="button" data-cd-set-cover-mode="banner" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${item.coverMode === "banner" ? "btn-primary" : "btn-secondary"}">Top Banner</button>
                            <button type="button" data-cd-set-cover-mode="full" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${item.coverMode === "full" ? "btn-primary" : "btn-secondary"}">✨ Full Tinted Glass</button>
                        </div>
                    </div>
                </div>
            ` : ""}
        </div>
    `;
}

function bindCoverStudioPanel(bodyEl, item, persistFn, rerenderFn) {
    bodyEl.querySelectorAll("[data-cd-set-cover]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            item.coverColor = btn.dataset.cdSetCover || "";
            if (!item.coverColor) {
                item.coverPattern = "none";
                item.coverMode = "banner";
            }
            await persistFn({});
            rerenderFn();
        });
    });
    bodyEl.querySelector("#cd-custom-cover-color")?.addEventListener("change", async (e) => {
        const hex = String(e.target.value || "").trim();
        if (!hex) return;
        item.coverColor = hex;
        await persistFn({});
        rerenderFn();
    });
    bodyEl.querySelectorAll("[data-cd-set-pattern]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            item.coverPattern = btn.dataset.cdSetPattern || "none";
            await persistFn({});
            rerenderFn();
        });
    });
    bodyEl.querySelectorAll("[data-cd-set-cover-mode]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            item.coverMode = btn.dataset.cdSetCoverMode === "full" ? "full" : "banner";
            await persistFn({});
            rerenderFn();
        });
    });
}

function renderLabelsPanelMarkup(item, allLabels, { editingLabelId, editingLabelColor, newLabelColor }) {
    const safeEditHex = /^#[0-9a-f]{6}$/i.test(editingLabelColor) ? editingLabelColor : "#6366f1";
    const safeNewHex = /^#[0-9a-f]{6}$/i.test(newLabelColor) ? newLabelColor : "#14b8a6";
    return `
        <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
            <div class="flex items-center justify-between">
                <span class="text-xs font-extrabold">🏷️ Labels (20 Colors + Custom Wheel • Edit or Delete Any)</span>
                <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
            </div>

            <div class="space-y-1.5 max-h-52 overflow-y-auto custom-scroll pr-0.5">
                ${allLabels.length === 0 ? `
                    <p class="text-[11px] muted-text text-center py-2">No labels yet — create one below!</p>
                ` : allLabels.map((lb) => {
                    const on = item.labels.includes(lb.id);
                    if (editingLabelId === lb.id) {
                        return `
                            <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-teal-400/50 space-y-2">
                                <div class="flex gap-1.5">
                                    <input id="cd-edit-lbl-name" value="${escapeHtml(lb.label)}" class="app-input flex-1 px-2.5 py-1 rounded-lg text-xs font-bold">
                                    <button type="button" id="cd-edit-lbl-save" class="btn-primary px-3 py-1 rounded-lg text-[11px] font-bold">Save</button>
                                    <button type="button" id="cd-edit-lbl-cancel" class="btn-secondary px-2 py-1 rounded-lg text-[11px]">✕</button>
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-cd-edit-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${editingLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                    <label class="wk-color-wheel-wrap">
                                        <input type="color" id="cd-edit-lbl-wheel" value="${escapeHtml(safeEditHex)}">
                                        <span>Custom</span>
                                    </label>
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
                    <label class="wk-color-wheel-wrap">
                        <input type="color" id="cd-new-lbl-wheel" value="${escapeHtml(safeNewHex)}">
                        <span>Custom</span>
                    </label>
                </div>
            </div>
        </div>
    `;
}

function renderChecklistsSectionMarkup(item) {
    return item.checklists.map((cl) => {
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
    }).join("");
}

function bindChecklistsEvents(bodyEl, item, persistFn, rerenderFn) {
    bodyEl.querySelectorAll(".cd-cl-toggle-hide").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const cl = item.checklists.find((c) => c.id === btn.dataset.clId);
            if (!cl) return;
            cl.hideCompleted = !cl.hideCompleted;
            await persistFn({});
            rerenderFn();
        });
    });
    bodyEl.querySelectorAll(".cd-cl-delete").forEach((btn) => {
        btn.addEventListener("click", async () => {
            item.checklists = item.checklists.filter((c) => c.id !== btn.dataset.clId);
            await persistFn({});
            rerenderFn();
        });
    });
    bodyEl.querySelectorAll(".cd-cl-add-item-form").forEach((form) => {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const cl = item.checklists.find((c) => c.id === form.dataset.clId);
            const val = String(new FormData(e.target).get("title") || "").trim();
            if (!cl || !val) return;
            cl.items.push({ id: `ci_${Date.now().toString(36)}`, title: val, done: false });
            await persistFn({});
            rerenderFn();
        });
    });
    bodyEl.querySelectorAll(".cd-cl-item-cb").forEach((cb) => {
        cb.addEventListener("change", async (e) => {
            const cl = item.checklists.find((c) => c.id === cb.dataset.clId);
            const it = cl?.items.find((i) => i.id === cb.dataset.itemId);
            if (!it) return;
            it.done = cb.checked;
            if (it.done) {
                const rect = e.target.getBoundingClientRect();
                createSparkleAnimation(rect.left + 8, rect.top + 8);
            }
            const allDoneNow = cl.items.length > 0 && cl.items.every((x) => x.done);
            await persistFn({}, allDoneNow ? `completed checklist "${cl.title}"` : "");
            rerenderFn();
        });
    });
    bodyEl.querySelectorAll(".cd-cl-item-rm").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const cl = item.checklists.find((c) => c.id === btn.dataset.clId);
            if (!cl) return;
            cl.items = cl.items.filter((i) => i.id !== btn.dataset.itemId);
            await persistFn({});
            rerenderFn();
        });
    });
}

function renderActivityColumnMarkup(item, allMembers, replyToText) {
    const visibleActivity = workStore.showActivityDetails
        ? item.activity
        : item.activity.filter((a) => a.type === "comment");

    return `
        <div class="space-y-3.5">
            <div class="flex items-center justify-between gap-2">
                <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text flex items-center gap-1.5"><span>💬</span><span>Comments &amp; Activity</span></h4>
                <button type="button" id="cd-toggle-activity-details" class="btn-secondary px-2.5 py-1 rounded-xl text-[10.5px] font-bold">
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
                <textarea id="cd-comment-input" rows="2" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Write a comment or note..."></textarea>
                <div class="flex justify-end">
                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Save Comment</button>
                </div>
            </form>

            <div class="space-y-3 max-h-[410px] overflow-y-auto custom-scroll pr-1">
                ${visibleActivity.length === 0 ? `
                    <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">
                        ${workStore.showActivityDetails ? "No activity yet — post a comment or update this item!" : "No comments yet (system details hidden)."}
                    </p>
                ` : visibleActivity.map((act) => `
                    <div class="flex items-start gap-2.5 text-xs">
                        ${resolveActivityAvatarHtml(act, allMembers)}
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
    `;
}

function bindActivityColumnEvents(bodyEl, item, persistFn, { getReply, setReply, rerenderFn }) {
    bodyEl.querySelector("#cd-toggle-activity-details")?.addEventListener("click", () => {
        workStore.showActivityDetails = !workStore.showActivityDetails;
        rerenderFn();
    });
    bodyEl.querySelector("#cd-cancel-reply")?.addEventListener("click", () => {
        setReply("");
        rerenderFn();
    });
    bodyEl.querySelectorAll(".cd-reply-comment").forEach((btn) => {
        btn.addEventListener("click", () => {
            setReply(btn.dataset.replyText || "");
            rerenderFn();
            bodyEl.querySelector("#cd-comment-input")?.focus();
        });
    });
    bodyEl.querySelectorAll(".cd-del-comment").forEach((btn) => {
        btn.addEventListener("click", async () => {
            item.activity = item.activity.filter((a) => a.id !== btn.dataset.actId);
            await persistFn({});
            rerenderFn();
        });
    });
    bodyEl.querySelector("#cd-comment-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const txt = String(bodyEl.querySelector("#cd-comment-input")?.value || "").trim();
        if (!txt) return;
        item.activity.unshift(createActivityEntry("comment", txt, { replyTo: getReply() }));
        setReply("");
        await persistFn({});
        rerenderFn();
    });
}

// ============================================================================
// STUDIO 1: 2-COLUMN PROJECT CARD DETAIL MODAL
// ============================================================================

export function openProjectCardDetailModal(cardObj, ctx, container, navigate, hooks = {}) {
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

    let openPanel = "";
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

        await updateDoc(docRef, {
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
        const hasDetailsSet = Boolean(liveCard.client || liveCard.permitNumber || liveCard.location || liveCard.estimatedHours > 0);
        const rerender = () => renderBody(bodyEl);

        bodyEl.innerHTML = `
            <div class="space-y-4">
                ${cover ? `
                    <div class="wk-cd-cover-hero ${cover.patternCls} -mx-1 -mt-1" style="background:${escapeHtml(cover.css)};">
                        <span></span>
                        <button type="button" data-cd-panel="cover" class="px-2.5 py-1 rounded-full bg-black/30 hover:bg-black/45 text-white text-[10px] font-extrabold backdrop-blur-sm cursor-pointer">
                            🎨 Edit Cover
                        </button>
                    </div>
                ` : ""}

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

                ${openPanel === "cover" ? renderCoverStudioPanelMarkup(liveCard) : ""}

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <!-- LEFT COLUMN (7 cols) -->
                    <div class="lg:col-span-7 space-y-4">
                        <div class="flex items-start gap-2.5">
                            <button type="button" id="cd-toggle-complete" class="wk-card-check-btn mt-1.5 !w-5 !h-5 !text-xs ${liveCard.completed ? "is-done" : ""}" title="${liveCard.completed ? "Mark incomplete" : "Mark complete"}">${liveCard.completed ? "✓" : ""}</button>
                            <input id="cd-title-input" value="${escapeHtml(liveCard.title)}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none ${liveCard.completed ? "line-through opacity-70" : ""}" placeholder="Card title...">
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
                                    ${activeLabels.map((lb) => `<button type="button" data-cd-panel="labels" class="wk-label-pill !text-[11px] !py-1 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                                    <button type="button" data-cd-panel="labels" class="w-7 h-7 rounded-lg subtle-card font-extrabold text-sm flex items-center justify-center cursor-pointer" title="Toggle, Edit or Delete Labels">+</button>
                                </div>
                            </div>

                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Priority</p>
                                <button type="button" data-cd-panel="priority" class="px-3 py-1 rounded-lg text-xs font-extrabold text-white cursor-pointer shadow-xs" style="background:${prioMeta.color};">${prioMeta.id === "none" ? "Set priority" : `${prioMeta.icon} ${prioMeta.label}`}</button>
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

                        ${openPanel === "labels" ? renderLabelsPanelMarkup(liveCard, allLabels, { editingLabelId, editingLabelColor, newLabelColor }) : ""}

                        ${openPanel === "details" ? `
                            <form id="cd-details-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Optional Studio Details (Displayed on Rich Cards)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div><label class="block text-[10px] muted-text mb-0.5">Client / Jurisdiction</label><input name="client" value="${escapeHtml(liveCard.client)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., West Covina, Smith Family"></div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">Job / Permit #</label><input name="permitNumber" value="${escapeHtml(liveCard.permitNumber)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="e.g., BLD-2026-410"></div>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div class="sm:col-span-2"><label class="block text-[10px] muted-text mb-0.5">Site Address (Maps Link)</label><input name="location" value="${escapeHtml(liveCard.location)}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., 816 S. Graybar West Covina, CA"></div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">Est. Hours Budget</label><input type="number" step="0.5" min="0" name="estimatedHours" value="${liveCard.estimatedHours > 0 ? liveCard.estimatedHours : ""}" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-mono" placeholder="e.g., 12"></div>
                                </div>
                                <div class="flex justify-end gap-2 pt-1">
                                    <button type="button" data-cd-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Details</button>
                                </div>
                            </form>
                        ` : ""}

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

                        ${openPanel === "link" ? `
                            <form id="cd-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach URL Link (Drive, City Portal, Folder)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        <div class="space-y-1.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text flex items-center gap-1.5"><span>≡</span><span>Description</span></h4>
                                <button type="button" id="cd-save-desc-btn" class="text-[11px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Save</button>
                            </div>
                            <textarea id="cd-desc-input" rows="3" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed" placeholder="Add a more detailed description, plan check comments, or project notes...">${escapeHtml(liveCard.description)}</textarea>
                        </div>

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
                                                <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs">↗</a>
                                                <button type="button" class="cd-rm-link icon-btn w-7 h-7 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>
                                            </div>
                                        </div>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        ${renderChecklistsSectionMarkup(liveCard)}

                        <div class="subtle-card p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div class="flex flex-wrap items-center gap-3 font-bold">
                                <span class="${workStats.overBudget ? "text-rose-500" : "text-teal-600 dark:text-teal-300"}">⏱️ ${workStats.estHours > 0 ? `${workStats.trackedHours}/${workStats.estHours}h` : `${fmtDecimalHours(workStats.trackedMins)} tracked`}</span>
                                <span class="text-indigo-600 dark:text-indigo-300">📅 ${workStats.schedCount} linked schedule block${workStats.schedCount === 1 ? "" : "s"}</span>
                            </div>
                            <span class="text-[10.5px] muted-text">In list: <strong>${escapeHtml(currentList?.label || "List")}</strong></span>
                        </div>
                    </div>

                    <!-- RIGHT COLUMN (5 cols) -->
                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5">
                        ${renderActivityColumnMarkup(liveCard, allMembers, replyToText)}
                    </div>
                </div>
            </div>
        `;

        // Panel toggles
        bodyEl.querySelectorAll("[data-cd-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.cdPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        // List move
        bodyEl.querySelector("#cd-list-select")?.addEventListener("change", async (e) => {
            const oldList = lists.find((l) => l.id === liveCard.listId);
            const nextListId = e.target.value;
            const nextList = lists.find((l) => l.id === nextListId);
            if (!nextList || nextListId === liveCard.listId) return;
            liveCard.listId = nextListId;
            await persistCard({}, `moved this card from ${oldList?.label || "List"} to ${nextList.label}`);
            rerender();
            showToast(`Moved to ${nextList.label}!`, "success");
        });

        bodyEl.querySelector("#cd-watch-btn")?.addEventListener("click", async () => {
            liveCard.watching = !liveCard.watching;
            await persistCard({});
            rerender();
        });

        bindCoverStudioPanel(bodyEl, liveCard, persistCard, rerender);

        bodyEl.querySelector("#cd-track-time-btn")?.addEventListener("click", () => {
            workStore.ttLabelInput = liveCard.title || "Project Work";
            workStore.ttClientInput = liveCard.client || "";
            workStore.ttLinkedProjectId = liveCard.id;
            workStore.ttOnBreak = false;
            workStore.activeWorkTab = "timetracker";
            if (typeof hooks.startStopwatch === "function" && !workStore.ttRunning) {
                hooks.startStopwatch();
            }
            closeModal();
            showToast(`Clocked in for "${liveCard.title}"!`, "success");
            renderWork(container, navigate, { animate: false });
        });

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

        bodyEl.querySelector("#cd-delete-card-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete this card?", itemName: liveCard.title });
            if (!ok) return;
            const ref = resolveSchoolWorkDocRef(liveCard);
            if (!ref) return;
            await deleteDoc(ref);
            closeModal();
            showToast("Card deleted.", "info");
        });

        bodyEl.querySelector("#cd-toggle-complete")?.addEventListener("click", async (e) => {
            liveCard.completed = !liveCard.completed;
            await persistCard({}, liveCard.completed ? "marked this card complete" : "marked this card incomplete");
            if (liveCard.completed) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
            }
            rerender();
        });

        const titleInp = bodyEl.querySelector("#cd-title-input");
        const saveTitleIfChanged = async () => {
            const nextTitle = String(titleInp?.value || "").trim();
            if (!nextTitle || nextTitle === liveCard.title) return;
            liveCard.title = nextTitle;
            await persistCard({}, `renamed this card to "${nextTitle}"`);
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitleIfChanged);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelector("#cd-save-desc-btn")?.addEventListener("click", async () => {
            liveCard.description = String(bodyEl.querySelector("#cd-desc-input")?.value || "").trim();
            await persistCard({}, "updated the description");
            showToast("Description saved!", "success");
            rerender();
        });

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
            rerender();
        });

        // Labels bindings (with custom color wheel)
        bodyEl.querySelectorAll("[data-cd-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.cdToggleLabel;
                liveCard.labels = liveCard.labels.includes(id)
                    ? liveCard.labels.filter((x) => x !== id)
                    : [...liveCard.labels, id];
                await persistCard({});
                rerender();
            });
        });
        bodyEl.querySelectorAll(".cd-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.cdEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#cd-edit-lbl-wheel")?.addEventListener("change", (e) => {
            editingLabelColor = e.target.value || editingLabelColor;
            rerender();
        });
        bodyEl.querySelector("#cd-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#cd-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#cd-edit-lbl-name")?.value || "").trim();
            if (!nextName) { showToast("Label name cannot be empty.", "warning"); return; }
            const updated = allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb);
            await saveCardLabels(updated, cardBoard);
            cardBoard.labels = updated;
            editingLabelId = "";
            showToast(`Updated label "${nextName}"!`, "success");
            rerender();
        });
        bodyEl.querySelectorAll(".cd-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label, message: "This removes the label from this board's label library." });
                if (!ok) return;
                const nextLabels = allLabels.filter((x) => x.id !== target.id);
                await saveCardLabels(nextLabels, cardBoard);
                cardBoard.labels = nextLabels;
                if (liveCard.labels.includes(target.id)) {
                    liveCard.labels = liveCard.labels.filter((x) => x !== target.id);
                    await persistCard({});
                }
                showToast(`Deleted label "${target.label}".`, "info");
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.cdNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#cd-new-lbl-wheel")?.addEventListener("change", (e) => {
            newLabelColor = e.target.value || newLabelColor;
            rerender();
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
            rerender();
            showToast(`Created label "${name}"!`, "success");
        });

        bodyEl.querySelectorAll("[data-cd-set-prio]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const nextPrio = btn.dataset.cdSetPrio || "none";
                liveCard.priority = nextPrio;
                openPanel = "";
                const pMeta = getPriorityMeta(nextPrio);
                await persistCard({}, nextPrio === "none" ? "cleared the priority" : `set priority to ${pMeta.label}`);
                rerender();
            });
        });

        bodyEl.querySelector("#cd-dates-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveCard.startDate = String(fd.get("startDate") || "");
            liveCard.dueDate = String(fd.get("dueDate") || "");
            openPanel = "";
            await persistCard({}, liveCard.dueDate ? `set the due date to ${formatDateShort(liveCard.dueDate)}` : "updated card dates");
            rerender();
            showToast("Dates synced to Calendar!", "success");
        });
        bodyEl.querySelector("#cd-clear-dates-btn")?.addEventListener("click", async () => {
            liveCard.startDate = "";
            liveCard.dueDate = "";
            openPanel = "";
            await persistCard({}, "removed the due date");
            rerender();
        });

        bodyEl.querySelectorAll("[data-cd-toggle-member]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const mid = btn.dataset.cdToggleMember;
                const mObj = allMembers.find((x) => x.id === mid);
                const had = liveCard.memberIds.includes(mid);
                liveCard.memberIds = had ? liveCard.memberIds.filter((x) => x !== mid) : [...liveCard.memberIds, mid];
                await persistCard({}, had ? `unassigned ${mObj?.name || "member"}` : `assigned ${mObj?.name || "member"} to this card`);
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-new-mem-av]").forEach((btn) => {
            btn.addEventListener("click", () => { newMemberAvatar = btn.dataset.cdNewMemAv || TEAM_AVATAR_CHOICES[0]; rerender(); });
        });
        bodyEl.querySelector("#cd-add-member-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#cd-new-member-name")?.value || "").trim();
            if (!name) return;
            const existing = Array.isArray(cardBoard.customMembers) ? cardBoard.customMembers : [];
            const newM = { id: `mem_${Date.now().toString(36)}`, name, avatar: newMemberAvatar, color: COLOR_SWATCHES[(existing.length + 2) % COLOR_SWATCHES.length] };
            const nextCustom = [...existing, newM];
            await updateWorkBoardDoc(cardBoard, { customMembers: nextCustom });
            cardBoard.customMembers = nextCustom;
            liveCard.memberIds.push(newM.id);
            await persistCard({}, `assigned ${name} to this card`);
            rerender();
        });

        bodyEl.querySelector("#cd-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveCard.links.unshift({ id: `lk_${Date.now().toString(36)}`, title, url, addedAt: new Date().toISOString() });
            openPanel = "";
            await persistCard({}, `linked "${title}" to this card`);
            rerender();
            showToast("Link added!", "success");
        });
        bodyEl.querySelectorAll(".cd-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveCard.links = liveCard.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistCard({});
                rerender();
            });
        });

        bodyEl.querySelector("#cd-add-checklist-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "Checklist").trim();
            liveCard.checklists.push({ id: `cl_${Date.now().toString(36)}`, title, hideCompleted: false, items: [] });
            openPanel = "";
            await persistCard({}, `added checklist "${title}"`);
            rerender();
        });

        bindChecklistsEvents(bodyEl, liveCard, persistCard, rerender);
        bindActivityColumnEvents(bodyEl, liveCard, persistCard, {
            getReply: () => replyToText,
            setReply: (v) => { replyToText = v; },
            rerenderFn: rerender
        });
    };

    openModal(cardBoard.name, `<div id="cd-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderBody(bodyEl)
    });
}

// ============================================================================
// STUDIO 2: 2-COLUMN SCHEDULE BLOCK STUDIO (LIVE SESSION + AGENDA + WRAP-UP)
// ============================================================================

export function openScheduleBlockStudioModal(blockObj, ctx, container, navigate, hooks = {}) {
    if (!blockObj || !state.userId) return;

    const scheduleTypes = ctx.scheduleTypes || DEFAULT_WORKSTREAMS;
    const scheduleStatuses = ctx.scheduleStatuses || DEFAULT_SCHEDULE_STATUSES;
    const allProjects = ctx.allProjects || [];
    const allUserBoards = ctx.allUserBoards || getBoardsData();

    let scopeBoard = allUserBoards.find((b) => b.id === (blockObj.sharedBoardId || blockObj.boardId))
        || ctx.activeBoard
        || allUserBoards[0]
        || null;

    const liveBlock = {
        ...blockObj,
        title: String(blockObj.title || "Work Session"),
        workstream: resolveWorkstreamMeta(blockObj, scheduleTypes).id,
        status: resolveStatusMeta(blockObj, scheduleStatuses).id,
        completed: Boolean(blockObj.completed || blockObj.status === "completed"),
        dueDate: String(blockObj.dueDate || getTodayISO()).slice(0, 10),
        startTime: String(blockObj.startTime || "09:00"),
        endTime: String(blockObj.endTime || "10:00"),
        projectId: String(blockObj.projectId || ""),
        projectName: String(blockObj.projectName || ""),
        client: String(blockObj.client || ""),
        location: String(blockObj.location || ""),
        billable: blockObj.billable !== false,
        hourlyRate: Number(blockObj.hourlyRate) || 0,
        notes: String(blockObj.notes || ""),
        wrapUpSummary: String(blockObj.wrapUpSummary || ""),
        coverColor: String(blockObj.coverColor || ""),
        coverPattern: String(blockObj.coverPattern || "none"),
        coverMode: blockObj.coverMode === "full" ? "full" : "banner",
        labels: Array.isArray(blockObj.labels) ? [...blockObj.labels] : [],
        memberIds: Array.isArray(blockObj.memberIds) ? [...blockObj.memberIds] : [],
        checklists: getCardChecklists(blockObj),
        links: getCardLinks(blockObj),
        activity: getCardActivity(blockObj).map((a) => ({ ...a }))
    };

    let openPanel = ""; // "" | "cover" | "labels" | "details" | "time" | "agenda" | "members" | "link" | "share"
    let replyToText = "";
    let newLabelColor = "#14b8a6";
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";

    const canChangeVisibility = liveBlock._storage === "private"
        || !liveBlock.ownerUid
        || liveBlock.ownerUid === state.userId
        || liveBlock.createdBy === state.userId;

    const buildBlockPayload = (extraPatch = {}) => {
        const dayName = getWeekdayNameFromISO(liveBlock.dueDate);
        return {
            kind: "schedule",
            scheduleType: (liveBlock.workstream === "client" || liveBlock.workstream === "remote") ? "meeting" : "work",
            meetingScope: "work",
            title: liveBlock.title,
            workstream: liveBlock.workstream,
            shiftMode: liveBlock.workstream,
            status: liveBlock.status,
            completed: liveBlock.completed,
            dueDate: liveBlock.dueDate,
            dayOfWeek: dayName,
            daysOfWeek: [dayName],
            startTime: liveBlock.startTime,
            endTime: liveBlock.endTime,
            projectId: liveBlock.projectId,
            projectName: liveBlock.projectName,
            client: liveBlock.client,
            location: liveBlock.location,
            billable: liveBlock.billable,
            hourlyRate: liveBlock.hourlyRate,
            notes: liveBlock.notes,
            wrapUpSummary: liveBlock.wrapUpSummary,
            coverColor: liveBlock.coverColor,
            coverPattern: liveBlock.coverPattern,
            coverMode: liveBlock.coverMode,
            labels: liveBlock.labels,
            memberIds: liveBlock.memberIds,
            checklists: liveBlock.checklists,
            links: liveBlock.links,
            activity: liveBlock.activity.slice(0, 80),
            profileId: liveBlock.profileId || getPersonalWorkProfileId(),
            updatedAt: serverTimestamp(),
            ...extraPatch
        };
    };

    const persistBlock = async (extraPatch = {}, activityMsg = "") => {
        const docRef = resolveSchoolWorkDocRef(liveBlock);
        if (!docRef) return;
        if (activityMsg) {
            liveBlock.activity.unshift(createActivityEntry("system", activityMsg));
        }
        await updateDoc(docRef, buildBlockPayload(extraPatch));
    };

    const migrateBlockVisibility = async (wantsShare, targetBoardId) => {
        const oldRef = resolveSchoolWorkDocRef(liveBlock);
        if (wantsShare && state.householdId) {
            const rawBoard = allUserBoards.find((b) => b.id === targetBoardId) || allUserBoards[0];
            if (!rawBoard) return;
            const targetBoard = await ensureBoardPersisted(rawBoard);
            const ownerUid = targetBoard.ownerUid || state.userId;
            const memberUids = Array.from(new Set([ownerUid, state.userId, ...(targetBoard.memberUids || [])].filter(Boolean)));
            const alreadySame = liveBlock._storage === "workItems" && (liveBlock.sharedBoardId || liveBlock.boardId) === targetBoard.id;
            if (alreadySame) {
                showToast(`Already shared with ${targetBoard.name}.`, "info");
                return;
            }
            liveBlock.activity.unshift(createActivityEntry("system", `shared this session with "${targetBoard.name}"`));
            const newRef = await addDoc(householdCol(state.householdId, "workItems"), {
                ...buildBlockPayload(),
                sharedBoardId: targetBoard.id,
                sharedBoardName: targetBoard.name,
                boardId: targetBoard.id,
                ownerUid,
                memberUids,
                isPrivate: false,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            if (oldRef) await deleteDoc(oldRef);
            liveBlock.id = newRef.id;
            liveBlock._storage = "workItems";
            liveBlock.sharedBoardId = targetBoard.id;
            liveBlock.sharedBoardName = targetBoard.name;
            liveBlock.boardId = targetBoard.id;
            liveBlock.ownerUid = ownerUid;
            liveBlock.memberUids = memberUids;
            liveBlock.isPrivate = false;
            scopeBoard = targetBoard;
            showToast(`Shared session with ${targetBoard.name}!`, "success");
        } else {
            if (liveBlock._storage === "private") {
                showToast("Session is already strictly private 🔒", "info");
                return;
            }
            liveBlock.activity.unshift(createActivityEntry("system", "switched this session to strictly private"));
            const newRef = await addDoc(privateCol(state.userId, "schoolWork"), {
                ...buildBlockPayload(),
                sharedBoardId: "",
                sharedBoardName: "",
                boardId: "",
                ownerUid: state.userId,
                isPrivate: true,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            if (oldRef) await deleteDoc(oldRef);
            liveBlock.id = newRef.id;
            liveBlock._storage = "private";
            liveBlock.sharedBoardId = "";
            liveBlock.sharedBoardName = "";
            liveBlock.boardId = "";
            liveBlock.ownerUid = state.userId;
            liveBlock.memberUids = [state.userId];
            liveBlock.isPrivate = true;
            showToast("Session is now strictly private 🔒", "success");
        }
    };

    const renderBody = (bodyEl) => {
        const freshBoards = getBoardsData();
        const labelBoard = freshBoards.find((b) => b.id === scopeBoard?.id) || freshBoards[0] || null;
        const allLabels = getAllCardLabels(labelBoard);
        const allMembers = getBoardMembers(labelBoard);
        const ws = resolveWorkstreamMeta(liveBlock, scheduleTypes);
        const stMeta = resolveStatusMeta(liveBlock, scheduleStatuses);
        const cover = resolveCardCoverVisual(liveBlock);
        const timing = getSessionTimingState(liveBlock);
        const dur = calcTimeRangeDuration(liveBlock.startTime, liveBlock.endTime);
        const activeLabels = liveBlock.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const activeMembers = liveBlock.memberIds.map((id) => allMembers.find((x) => x.id === id)).filter(Boolean);
        const linkedProject = allProjects.find((p) =>
            (liveBlock.projectId && p.id === liveBlock.projectId)
            || (liveBlock.projectName && String(p.title || "").trim().toLowerCase() === liveBlock.projectName.trim().toLowerCase())
        ) || null;
        const linkedProjStats = linkedProject ? getCardChecklistStats(linkedProject) : null;
        const isTeamShared = liveBlock._storage === "workItems" && Array.isArray(liveBlock.memberUids) && liveBlock.memberUids.length > 1;
        const estValue = (liveBlock.billable && liveBlock.hourlyRate > 0 && dur.valid)
            ? (dur.mins / 60) * liveBlock.hourlyRate
            : 0;
        const isVideoLoc = isVideoCallLocation(liveBlock.location);
        const rerender = () => renderBody(bodyEl);

        const heroBgCss = cover ? cover.css : `linear-gradient(135deg, ${ws.color} 0%, #6366f1 100%)`;
        const heroPatCls = cover ? cover.patternCls : "";

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <!-- TOP LUMINOUS COVER HERO WITH LIVE SESSION STATUS PILL -->
                <div class="wk-cd-cover-hero ${heroPatCls} -mx-1 -mt-1" style="background:${escapeHtml(heroBgCss)};">
                    <span class="${timing.isLive ? "wk-session-live-pill" : "wk-session-countdown-pill"}">
                        ${escapeHtml(timing.label)}
                    </span>
                    <button type="button" data-cd-panel="cover" class="px-2.5 py-1 rounded-full bg-black/30 hover:bg-black/45 text-white text-[10px] font-extrabold backdrop-blur-sm cursor-pointer">
                        🎨 ${cover ? "Edit Cover" : "Customize Cover"}
                    </button>
                </div>

                <!-- TOP ACTION BAR -->
                <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" data-cd-panel="share" class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer ${isTeamShared ? "bg-indigo-500/18 border-indigo-400/50 text-indigo-700 dark:text-indigo-300" : "subtle-card muted-text"}">
                            ${isTeamShared ? `👥 ${escapeHtml(liveBlock.sharedBoardName || "Team Board")}` : "🔒 Private • Share"}
                        </button>
                        <button type="button" id="sb-cycle-status-btn" class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer" style="background:${escapeHtml(stMeta.color)}20; color:${escapeHtml(stMeta.color)}; border-color:${escapeHtml(stMeta.color)}55;" title="Click to cycle status">
                            ${escapeHtml(stMeta.icon)} ${escapeHtml(stMeta.label)}
                        </button>
                        <button type="button" data-cd-panel="cover" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "cover" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">
                            🎨 Cover
                        </button>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" id="sb-start-timer-btn" class="btn-primary px-3 py-1.5 rounded-full text-[11px] font-extrabold">▶ Start Timer</button>
                        <button type="button" id="sb-quick-log-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-extrabold text-emerald-600 dark:text-emerald-300" title="Log this block's exact hours straight to your private Timesheet">✓ Log Hours</button>
                        <button type="button" id="sb-dup-btn" class="btn-secondary px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Duplicate to other days">⧉ Duplicate</button>
                        ${canChangeVisibility ? `<button type="button" id="sb-del-btn" class="btn-danger px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Delete session">🗑</button>` : ""}
                    </div>
                </div>

                <!-- COVER STUDIO PANEL -->
                ${openPanel === "cover" ? renderCoverStudioPanelMarkup(liveBlock, { title: "🎨 Session Cover Studio" }) : ""}

                <!-- TEAM SHARE PANEL -->
                ${openPanel === "share" ? `
                    <form id="sb-share-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-indigo-400/50">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-extrabold">👥 Visibility &amp; Board Team Sharing</span>
                            <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                        </div>
                        <label class="flex items-center gap-2 text-xs font-bold ${canChangeVisibility ? "cursor-pointer" : "opacity-60"}">
                            <input type="checkbox" id="sb-share-cb" class="app-checkbox !w-4 !h-4" ${liveBlock._storage === "workItems" ? "checked" : ""} ${canChangeVisibility ? "" : "disabled"}>
                            <span>Share this schedule block with a Board's invited team</span>
                        </label>
                        <div id="sb-share-select-wrap" class="${liveBlock._storage === "workItems" ? "" : "hidden"}">
                            <select id="sb-share-board-sel" class="app-input w-full px-3 py-1.5 rounded-xl text-xs font-semibold" ${canChangeVisibility ? "" : "disabled"}>
                                ${freshBoards.map((b) => {
                                    const cnt = Array.isArray(b.memberUids) ? b.memberUids.length : 1;
                                    const sel = (liveBlock.sharedBoardId || liveBlock.boardId || labelBoard?.id) === b.id;
                                    return `<option value="${escapeHtml(b.id)}" ${sel ? "selected" : ""}>${cnt > 1 ? `👥 ${escapeHtml(b.name)} (${cnt} team)` : `🔒 ${escapeHtml(b.name)} (Only you so far)`}</option>`;
                                }).join("")}
                            </select>
                        </div>
                        <div class="flex justify-end gap-2 pt-0.5">
                            <button type="button" data-cd-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                            ${canChangeVisibility ? `<button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Update Sharing</button>` : ""}
                        </div>
                    </form>
                ` : ""}

                <!-- EXACT 2-COLUMN BODY -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

                    <!-- LEFT COLUMN (7 cols) — SESSION WORKSPACE & PREP -->
                    <div class="lg:col-span-7 space-y-4">
                        <div class="flex items-start gap-2.5">
                            <button type="button" id="sb-toggle-complete" class="wk-card-check-btn mt-1.5 !w-5 !h-5 !text-xs ${liveBlock.completed ? "is-done" : ""}" title="${liveBlock.completed ? "Reopen session" : "Mark session complete"}">${liveBlock.completed ? "✓" : ""}</button>
                            <input id="sb-title-input" value="${escapeHtml(liveBlock.title)}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none ${liveBlock.completed ? "line-through opacity-70" : ""}" placeholder="Session title...">
                        </div>

                        <!-- VISUAL TIME & DURATION CAPSULE -->
                        <div class="subtle-card p-3 rounded-2xl space-y-2">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div class="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                                    <span class="px-2.5 py-1 rounded-xl bg-white/55 dark:bg-black/25 font-mono">📅 ${escapeHtml(formatDateShort(liveBlock.dueDate))}</span>
                                    <span class="px-2.5 py-1 rounded-xl bg-white/55 dark:bg-black/25 font-mono">⏰ ${liveBlock.startTime ? escapeHtml(formatTime12h(liveBlock.startTime)) : "--"}${liveBlock.endTime ? ` → ${escapeHtml(formatTime12h(liveBlock.endTime))}` : ""}</span>
                                    ${dur.valid ? `<span class="px-2 py-0.5 rounded-full app-pill font-mono text-[10.5px]">${fmtDurationHuman(dur.mins)}</span>` : ""}
                                    ${estValue > 0 ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 font-mono text-[10.5px]">${formatCurrency(estValue)} est.</span>` : ""}
                                </div>
                                <button type="button" data-cd-panel="time" class="text-[11px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">✏️ Edit</button>
                            </div>
                            <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t app-border text-[10.5px]">
                                <div class="flex flex-wrap items-center gap-1">
                                    <span class="font-bold muted-text mr-0.5">Extend:</span>
                                    ${[15, 30, 60].map((m) => `<button type="button" data-sb-extend="${m}" class="px-2 py-0.5 rounded-full btn-secondary font-bold cursor-pointer">+${fmtDurationHuman(m)}</button>`).join("")}
                                </div>
                                <div class="flex flex-wrap items-center gap-1">
                                    <span class="font-bold muted-text mr-0.5">Shift:</span>
                                    <button type="button" data-sb-shift-days="1" class="px-2 py-0.5 rounded-full btn-secondary font-bold cursor-pointer">Tomorrow</button>
                                    <button type="button" data-sb-shift-days="7" class="px-2 py-0.5 rounded-full btn-secondary font-bold cursor-pointer">+1 Week</button>
                                </div>
                            </div>
                        </div>

                        <!-- QUICK-ADD ACTION STRIP -->
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-cd-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-cd-panel="details" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "details" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📋 Details</button>
                            <button type="button" data-cd-panel="agenda" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "agenda" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">☑️ Agenda</button>
                            <button type="button" data-cd-panel="members" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "members" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">👥 People</button>
                            <button type="button" data-cd-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 Links</button>
                        </div>

                        <!-- AT-A-GLANCE PRO CHIPS: WORKSTREAM, CONNECTED PROJECT BRIDGE, SMART CALL/MAPS, BILLABLE -->
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="text-[11px] font-extrabold px-2.5 py-1 rounded-full" style="background:${escapeHtml(ws.color)}22; color:${escapeHtml(ws.color)};">${escapeHtml(ws.icon)} ${escapeHtml(ws.label)}</span>

                            ${linkedProject ? `
                                <button type="button" id="sb-open-project-bridge" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-indigo-500/18 text-indigo-700 dark:text-indigo-300 border border-indigo-400/40 inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110">
                                    <span>📁 ${escapeHtml(linkedProject.title)}</span>
                                    ${linkedProjStats ? `<span class="opacity-80 font-mono text-[10px]">${linkedProjStats.pct}%</span>` : ""}
                                    <span>↗</span>
                                </button>
                            ` : ""}

                            ${liveBlock.client ? `<span class="wk-card-pro-pill !text-[11px] !py-1 !px-2.5">🏢 ${escapeHtml(liveBlock.client)}</span>` : ""}

                            <button type="button" id="sb-toggle-billable" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer ${liveBlock.billable ? "bg-emerald-500/18 border-emerald-400/45 text-emerald-700 dark:text-emerald-300" : "subtle-card muted-text"}">
                                ${liveBlock.billable ? (liveBlock.hourlyRate > 0 ? `$${liveBlock.hourlyRate}/hr Billable` : "● $ Billable") : "○ Non-Billable"}
                            </button>

                            ${liveBlock.location ? (
                                isVideoLoc
                                    ? `<a href="${escapeHtml(safeHref(liveBlock.location))}" target="_blank" rel="noopener noreferrer" class="btn-primary px-3 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1">🎥 Join Meeting ↗</a>`
                                    : `<span class="text-xs inline-flex items-center">${renderLocationLinkHtml(liveBlock.location)}</span>`
                            ) : ""}
                        </div>

                        ${(activeLabels.length > 0 || activeMembers.length > 0) ? `
                            <div class="flex flex-wrap items-center gap-3">
                                ${activeLabels.length > 0 ? `
                                    <div class="flex flex-wrap items-center gap-1">
                                        ${activeLabels.map((lb) => `<button type="button" data-cd-panel="labels" class="wk-label-pill !text-[10.5px] !py-0.5 !px-2 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                                    </div>
                                ` : ""}
                                ${activeMembers.length > 0 ? `
                                    <div class="flex items-center gap-1">
                                        ${activeMembers.map((m) => renderMemberBadge(m, { size: "sm" })).join("")}
                                    </div>
                                ` : ""}
                            </div>
                        ` : ""}

                        <!-- EXPANDABLE PANELS -->
                        ${openPanel === "time" ? `
                            <form id="sb-time-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">⏰ Edit Date &amp; Time</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div><label class="block text-[10px] muted-text mb-0.5">Date</label><input type="date" name="dueDate" required value="${escapeHtml(liveBlock.dueDate)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs"></div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">Start Time</label><input type="time" name="startTime" value="${escapeHtml(liveBlock.startTime)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"></div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">End Time</label><input type="time" name="endTime" value="${escapeHtml(liveBlock.endTime)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono"></div>
                                </div>
                                <div class="flex justify-end gap-2">
                                    <button type="button" data-cd-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Time</button>
                                </div>
                            </form>
                        ` : ""}

                        ${openPanel === "details" ? `
                            <form id="sb-details-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Session Details &amp; Connected Project</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-2 gap-2">
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Workstream</label>
                                        <select name="workstream" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                            ${scheduleTypes.map((t) => `<option value="${escapeHtml(t.id)}" ${liveBlock.workstream === t.id ? "selected" : ""}>${escapeHtml(t.icon)} ${escapeHtml(t.label)}</option>`).join("")}
                                        </select>
                                    </div>
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Status</label>
                                        <select name="status" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                            ${scheduleStatuses.map((sm) => `<option value="${escapeHtml(sm.id)}" ${liveBlock.status === sm.id ? "selected" : ""}>${escapeHtml(sm.icon)} ${escapeHtml(sm.label)}</option>`).join("")}
                                        </select>
                                    </div>
                                </div>
                                <div class="grid grid-cols-2 gap-2">
                                    <div>
                                        <label class="block text-[10px] muted-text mb-0.5">Linked Project Card</label>
                                        <select name="projectId" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                            <option value="">No linked project</option>
                                            ${allProjects.map((p) => `<option value="${escapeHtml(p.id)}" ${liveBlock.projectId === p.id ? "selected" : ""}>📁 ${escapeHtml(p.title)}</option>`).join("")}
                                        </select>
                                    </div>
                                    <div><label class="block text-[10px] muted-text mb-0.5">Client / Jurisdiction</label><input name="client" value="${escapeHtml(liveBlock.client)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs" placeholder="Client or City"></div>
                                </div>
                                <div class="grid grid-cols-12 gap-2">
                                    <div class="col-span-8"><label class="block text-[10px] muted-text mb-0.5">Address or Zoom/Meet Link</label><input name="location" value="${escapeHtml(liveBlock.location)}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs" placeholder="Street address or meeting URL"></div>
                                    <div class="col-span-4"><label class="block text-[10px] muted-text mb-0.5">Rate ($/hr)</label><input type="number" min="0" step="1" name="hourlyRate" value="${liveBlock.hourlyRate > 0 ? liveBlock.hourlyRate : ""}" class="app-input w-full px-2.5 py-1.5 rounded-xl text-xs font-mono" placeholder="Optional"></div>
                                </div>
                                <div class="flex justify-end gap-2 pt-1">
                                    <button type="button" data-cd-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Details</button>
                                </div>
                            </form>
                        ` : ""}

                        ${openPanel === "labels" ? renderLabelsPanelMarkup(liveBlock, allLabels, { editingLabelId, editingLabelColor, newLabelColor }) : ""}

                        <!-- SMART AGENDA & PREP TEMPLATES PANEL -->
                        ${openPanel === "agenda" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">☑️ Smart Agenda &amp; Prep Checklists</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="space-y-1.5">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">1-Click Starter Templates</p>
                                    <div class="flex flex-wrap gap-1.5">
                                        ${AGENDA_TEMPLATES.map((tpl) => `
                                            <button type="button" data-sb-agenda-tpl="${tpl.id}" class="wk-agenda-tpl-chip">
                                                <span>${tpl.icon}</span><span>${escapeHtml(tpl.label)}</span>
                                            </button>
                                        `).join("")}
                                    </div>
                                </div>
                                <form id="sb-add-checklist-form" class="flex gap-2 pt-2 border-t app-border">
                                    <input name="title" required value="Meeting Agenda" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs font-semibold" placeholder="Custom checklist title...">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">+ Add</button>
                                </form>
                            </div>
                        ` : ""}

                        ${openPanel === "members" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">👥 Attendees &amp; Assignees</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${allMembers.map((m) => {
                                        const on = liveBlock.memberIds.includes(m.id);
                                        return `
                                            <button type="button" data-sb-toggle-member="${escapeHtml(m.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${on ? "bg-teal-500/20 border-teal-400 text-teal-700 dark:text-teal-200" : "subtle-card"}">
                                                ${renderMemberBadge(m, { size: "xs" })}
                                                <span>${escapeHtml(m.name)}</span>
                                                ${on ? "<span>✓</span>" : ""}
                                            </button>
                                        `;
                                    }).join("")}
                                </div>
                            </div>
                        ` : ""}

                        ${openPanel === "link" ? `
                            <form id="sb-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach Reference Link (Plans, Folder, Meeting Doc)</span>
                                    <button type="button" data-cd-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- SESSION BRIEF & LOGISTICS -->
                        <div class="space-y-1.5">
                            <div class="flex items-center justify-between">
                                <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text flex items-center gap-1.5"><span>≡</span><span>Session Brief &amp; Logistics</span></h4>
                                <button type="button" id="sb-save-notes-btn" class="text-[11px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Save</button>
                            </div>
                            <textarea id="sb-notes-input" rows="3" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed" placeholder="Talking points, gate/parking info, site notes, or prep deliverables...">${escapeHtml(liveBlock.notes)}</textarea>
                        </div>

                        ${liveBlock.links.length > 0 ? `
                            <div class="space-y-1.5">
                                <h4 class="font-display font-extrabold text-xs uppercase tracking-wider muted-text">🔗 Reference Links (${liveBlock.links.length})</h4>
                                ${liveBlock.links.map((lk) => `
                                    <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                        <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                        <button type="button" class="sb-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>
                                    </div>
                                `).join("")}
                            </div>
                        ` : ""}

                        <!-- AGENDA & PREP CHECKLISTS -->
                        ${renderChecklistsSectionMarkup(liveBlock)}
                    </div>

                    <!-- RIGHT COLUMN (5 cols): 2-TAB SWITCHER (ACTIVITY | POST-SESSION WRAP-UP) -->
                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3.5">
                        <div class="subtle-card p-1 rounded-full grid grid-cols-2 gap-1">
                            <button type="button" data-sb-rtab="activity" class="py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer transition-all ${workStore.schedDetailRightTab === "activity" ? "btn-primary" : "muted-text"}">💬 Activity</button>
                            <button type="button" data-sb-rtab="wrapup" class="py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer transition-all ${workStore.schedDetailRightTab === "wrapup" ? "btn-primary" : "muted-text"}">✨ Wrap-Up</button>
                        </div>

                        ${workStore.schedDetailRightTab === "activity"
                            ? renderActivityColumnMarkup(liveBlock, allMembers, replyToText)
                            : `
                                <!-- POST-SESSION WRAP-UP & 1-CLICK FOLLOW-UP LAUNCHERS -->
                                <div class="space-y-3.5">
                                    <!-- 1. Outcome & Key Decisions -->
                                    <div class="wk-session-recap-box space-y-2">
                                        <div class="flex items-center justify-between">
                                            <span class="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">✨ Outcome &amp; Key Decisions</span>
                                            <button type="button" id="sb-save-wrapup-btn" class="text-[11px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Save Recap</button>
                                        </div>
                                        <textarea id="sb-wrapup-input" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Summarize decisions, approvals, or deliverables finished during this session...">${escapeHtml(liveBlock.wrapUpSummary)}</textarea>
                                    </div>

                                    <!-- 2. Push Action Item -> Linked Project Card -->
                                    ${linkedProject ? `
                                        <form id="sb-push-proj-action" class="subtle-card p-3 rounded-2xl space-y-2">
                                            <p class="text-[11px] font-extrabold">☑️ Push Action Item → <span class="text-indigo-600 dark:text-indigo-300">${escapeHtml(linkedProject.title)}</span></p>
                                            <div class="flex gap-1.5">
                                                <input name="itemTitle" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="e.g., Revise sheet A2.1 per client call...">
                                                <button type="submit" class="btn-primary px-3 py-1.5 rounded-xl text-[11px] font-bold">Push</button>
                                            </div>
                                        </form>
                                    ` : `
                                        <div class="subtle-card p-3 rounded-2xl text-[11px] muted-text flex items-center justify-between gap-2">
                                            <span>Link a Project Card in <strong>Details</strong> to push action items straight to its checklist.</span>
                                            <button type="button" data-cd-panel="details" class="btn-secondary px-2.5 py-1 rounded-full text-[10px] font-bold flex-shrink-0">Link →</button>
                                        </div>
                                    `}

                                    <!-- 3. Create Follow-Up Deadline -->
                                    <form id="sb-create-followup-dl" class="subtle-card p-3 rounded-2xl space-y-2">
                                        <p class="text-[11px] font-extrabold">✅ Create Follow-Up Deadline</p>
                                        <input name="title" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" value="Follow up: ${escapeHtml(liveBlock.title)}">
                                        <div class="flex gap-1.5">
                                            <input type="date" name="dueDate" required value="${escapeHtml(dateObjToISO(new Date(isoToLocalDate(liveBlock.dueDate).getTime() + 3 * 86400000)))}" class="app-input flex-1 px-2.5 py-1.5 rounded-xl text-xs">
                                            <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold">+ Deadline</button>
                                        </div>
                                    </form>

                                    <!-- 4. Book Next Follow-Up Session -->
                                    <div class="subtle-card p-3 rounded-2xl space-y-2">
                                        <p class="text-[11px] font-extrabold">📅 Book Next Follow-Up Session</p>
                                        <div class="flex flex-wrap gap-1.5">
                                            <button type="button" data-sb-book-next="1" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">Tomorrow</button>
                                            <button type="button" data-sb-book-next="7" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">+1 Week</button>
                                            <button type="button" data-sb-book-next="14" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">+2 Weeks</button>
                                        </div>
                                    </div>

                                    <!-- 5. Log Exact Hours to Private Timesheet -->
                                    <form id="sb-wrapup-log-time" class="subtle-card p-3 rounded-2xl space-y-2">
                                        <div class="flex items-center justify-between">
                                            <p class="text-[11px] font-extrabold">⏱️ Log Hours → Private Timesheet</p>
                                            <span class="text-[10px] font-mono font-bold text-teal-600 dark:text-teal-300">${dur.valid ? fmtDurationHuman(dur.mins) : "60m"}</span>
                                        </div>
                                        <div class="flex items-center gap-2">
                                            <label class="text-[10.5px] muted-text flex-shrink-0">☕ Break (m):</label>
                                            <input type="number" name="breakMins" min="0" max="240" step="5" value="0" class="app-input w-20 px-2.5 py-1 rounded-xl text-xs font-mono font-bold">
                                            <button type="submit" class="btn-primary flex-1 py-1.5 rounded-full text-[11px] font-extrabold">✓ Log to Timesheet</button>
                                        </div>
                                    </form>
                                </div>
                            `
                        }
                    </div>
                </div>
            </div>
        `;

        // --- Panel Toggles & Right Tab Switcher ---
        bodyEl.querySelectorAll("[data-cd-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.cdPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });
        bodyEl.querySelectorAll("[data-sb-rtab]").forEach((btn) => {
            btn.addEventListener("click", () => {
                workStore.schedDetailRightTab = btn.dataset.sbRtab === "wrapup" ? "wrapup" : "activity";
                rerender();
            });
        });

        bindCoverStudioPanel(bodyEl, liveBlock, persistBlock, rerender);

        // Share form
        const shareCb = bodyEl.querySelector("#sb-share-cb");
        const shareSelWrap = bodyEl.querySelector("#sb-share-select-wrap");
        shareCb?.addEventListener("change", () => shareSelWrap?.classList.toggle("hidden", !shareCb.checked));
        bodyEl.querySelector("#sb-share-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!canChangeVisibility) return;
            const wantsShare = Boolean(shareCb?.checked);
            const pickedBoardId = String(bodyEl.querySelector("#sb-share-board-sel")?.value || "");
            await migrateBlockVisibility(wantsShare, pickedBoardId);
            openPanel = "";
            rerender();
        });

        // Top Actions: Cycle Status, Start Timer, Quick Log Hours, Duplicate, Delete
        bodyEl.querySelector("#sb-cycle-status-btn")?.addEventListener("click", async (e) => {
            const curIdx = scheduleStatuses.findIndex((s) => s.id === liveBlock.status);
            const nextMeta = scheduleStatuses[(curIdx + 1 + scheduleStatuses.length) % scheduleStatuses.length] || scheduleStatuses[0];
            liveBlock.status = nextMeta.id;
            liveBlock.completed = nextMeta.id === "completed";
            await persistBlock({}, `changed status to ${nextMeta.label}`);
            if (liveBlock.completed) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
            rerender();
        });

        const logBlockHoursToTimesheet = async (breakMins = 0, anchorEl = null) => {
            const rawMins = dur.valid ? dur.mins : 60;
            const netMins = Math.max(1, rawMins - Math.max(0, Number(breakMins) || 0));
            const wsKey = liveBlock.workstream || "office";
            const cat = wsKey === "focus" ? "Deep Focus" : (wsKey === "client" || wsKey === "remote") ? "Client Call" : (wsKey === "office" || wsKey === "drafting") ? "Design / Build" : "Work";
            await addDoc(privateCol(state.userId, "extras"), {
                moduleType: "time_tracker",
                title: liveBlock.projectName ? `${liveBlock.projectName} — ${liveBlock.title}` : liveBlock.title,
                category: cat,
                projectId: liveBlock.projectId || "",
                client: liveBlock.client || "",
                hourlyRate: liveBlock.hourlyRate || 0,
                durationMins: netMins,
                breakMins: Math.max(0, Number(breakMins) || 0),
                dueDate: liveBlock.dueDate || getTodayISO(),
                startTime: liveBlock.startTime || "",
                endTime: liveBlock.endTime || "",
                overnight: Boolean(dur.overnight),
                billable: liveBlock.billable !== false,
                notes: liveBlock.wrapUpSummary || liveBlock.notes || "",
                profileId: getPersonalWorkProfileId(),
                ownerUid: state.userId,
                isPrivate: true,
                createdBy: state.userId,
                createdAt: serverTimestamp()
            });
            await persistBlock({}, `logged ${fmtDurationHuman(netMins)} to private Timesheet`);
            if (anchorEl) {
                const rect = anchorEl.getBoundingClientRect();
                if (rect.width > 0) createSparkleAnimation(rect.left + rect.width / 2, rect.top + rect.height / 2);
            }
            showToast(`Logged ${fmtDurationHuman(netMins)} to your private Timesheet!`, "success");
            rerender();
        };

        bodyEl.querySelector("#sb-quick-log-btn")?.addEventListener("click", (e) => logBlockHoursToTimesheet(0, e.currentTarget));

        bodyEl.querySelector("#sb-start-timer-btn")?.addEventListener("click", () => {
            workStore.ttLabelInput = liveBlock.projectName ? `${liveBlock.projectName} — ${liveBlock.title}` : liveBlock.title;
            workStore.ttClientInput = liveBlock.client || "";
            workStore.ttLinkedProjectId = liveBlock.projectId || "";
            workStore.ttHourlyRateInput = liveBlock.hourlyRate > 0 ? String(liveBlock.hourlyRate) : "";
            workStore.ttBillable = liveBlock.billable !== false;
            workStore.ttOnBreak = false;
            const wsKey = liveBlock.workstream || "office";
            workStore.ttCategory = wsKey === "focus" ? "Deep Focus" : (wsKey === "client" || wsKey === "remote") ? "Client Call" : (wsKey === "office" || wsKey === "drafting") ? "Design / Build" : "Work";
            workStore.activeWorkTab = "timetracker";
            if (typeof hooks.startStopwatch === "function" && !workStore.ttRunning) {
                hooks.startStopwatch();
            }
            closeModal();
            showToast(`Clocked in for "${workStore.ttLabelInput}"!`, "success");
            renderWork(container, navigate, { animate: false });
        });

        bodyEl.querySelector("#sb-dup-btn")?.addEventListener("click", () => {
            closeModal();
            if (typeof hooks.openDuplicateShift === "function") {
                setTimeout(() => hooks.openDuplicateShift(liveBlock), 260);
            }
        });

        bodyEl.querySelector("#sb-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete this session?", itemName: liveBlock.title });
            if (!ok) return;
            const ref = resolveSchoolWorkDocRef(liveBlock);
            if (!ref) return;
            await deleteDoc(ref);
            closeModal();
            showToast("Session deleted.", "info");
        });

        // Complete Circle & Inline Title
        bodyEl.querySelector("#sb-toggle-complete")?.addEventListener("click", async (e) => {
            liveBlock.completed = !liveBlock.completed;
            liveBlock.status = liveBlock.completed ? "completed" : "scheduled";
            await persistBlock({}, liveBlock.completed ? "marked this session complete" : "reopened this session");
            if (liveBlock.completed) {
                const rect = e.currentTarget.getBoundingClientRect();
                createSparkleAnimation(rect.left + 10, rect.top + 10);
            }
            rerender();
        });

        const titleInp = bodyEl.querySelector("#sb-title-input");
        const saveTitle = async () => {
            const nextTitle = String(titleInp?.value || "").trim();
            if (!nextTitle || nextTitle === liveBlock.title) return;
            liveBlock.title = nextTitle;
            await persistBlock({}, `renamed this session to "${nextTitle}"`);
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        // Quick Extend & Quick Reschedule Chips
        bodyEl.querySelectorAll("[data-sb-extend]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const addMins = parseInt(btn.dataset.sbExtend, 10) || 15;
                const baseEnd = parseTimeToMins(liveBlock.endTime) ?? ((parseTimeToMins(liveBlock.startTime) ?? 540) + 60);
                liveBlock.endTime = minsToHHMM(baseEnd + addMins);
                await persistBlock({}, `extended end time by +${fmtDurationHuman(addMins)} to ${formatTime12h(liveBlock.endTime)}`);
                showToast(`Extended to ${formatTime12h(liveBlock.endTime)}`, "success");
                rerender();
            });
        });

        bodyEl.querySelectorAll("[data-sb-shift-days]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const delta = parseInt(btn.dataset.sbShiftDays, 10) || 1;
                const base = isoToLocalDate(liveBlock.dueDate);
                base.setDate(base.getDate() + delta);
                liveBlock.dueDate = dateObjToISO(base);
                await persistBlock({}, `rescheduled to ${formatDateShort(liveBlock.dueDate)}`);
                showToast(`Rescheduled to ${formatDateShort(liveBlock.dueDate)}!`, "success");
                rerender();
            });
        });

        // Connected Project Bridge & Billable Toggle
        bodyEl.querySelector("#sb-open-project-bridge")?.addEventListener("click", () => {
            if (!linkedProject) return;
            closeModal();
            setTimeout(() => openProjectCardDetailModal(linkedProject, ctx, container, navigate, hooks), 260);
        });
        bodyEl.querySelector("#sb-toggle-billable")?.addEventListener("click", async () => {
            liveBlock.billable = !liveBlock.billable;
            await persistBlock({}, liveBlock.billable ? "marked session billable" : "marked session non-billable");
            rerender();
        });

        // Edit Time Form
        bodyEl.querySelector("#sb-time-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveBlock.dueDate = String(fd.get("dueDate") || liveBlock.dueDate);
            liveBlock.startTime = String(fd.get("startTime") || "");
            liveBlock.endTime = String(fd.get("endTime") || "");
            openPanel = "";
            await persistBlock({}, `updated schedule to ${formatDateShort(liveBlock.dueDate)} ${liveBlock.startTime ? formatTime12h(liveBlock.startTime) : ""}`);
            showToast("Session time updated!", "success");
            rerender();
        });

        // Edit Details Form
        bodyEl.querySelector("#sb-details-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveBlock.workstream = String(fd.get("workstream") || "office");
            liveBlock.status = String(fd.get("status") || "scheduled");
            liveBlock.completed = liveBlock.status === "completed";
            liveBlock.projectId = String(fd.get("projectId") || "").trim();
            const matchedP = allProjects.find((p) => p.id === liveBlock.projectId);
            liveBlock.projectName = matchedP ? matchedP.title : "";
            liveBlock.client = String(fd.get("client") || "").trim();
            liveBlock.location = String(fd.get("location") || "").trim();
            liveBlock.hourlyRate = Math.max(0, parseFloat(fd.get("hourlyRate")) || 0);
            openPanel = "";
            await persistBlock({}, "updated session details");
            showToast("Session details saved!", "success");
            rerender();
        });

        // Labels (20 colors + custom color wheel)
        bodyEl.querySelectorAll("[data-cd-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.cdToggleLabel;
                liveBlock.labels = liveBlock.labels.includes(id)
                    ? liveBlock.labels.filter((x) => x !== id)
                    : [...liveBlock.labels, id];
                await persistBlock({});
                rerender();
            });
        });
        bodyEl.querySelectorAll(".cd-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.cdEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#cd-edit-lbl-wheel")?.addEventListener("change", (e) => {
            editingLabelColor = e.target.value || editingLabelColor;
            rerender();
        });
        bodyEl.querySelector("#cd-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#cd-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#cd-edit-lbl-name")?.value || "").trim();
            if (!nextName) return;
            const updated = allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb);
            await saveCardLabels(updated, labelBoard);
            editingLabelId = "";
            showToast(`Updated label "${nextName}"!`, "success");
            rerender();
        });
        bodyEl.querySelectorAll(".cd-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                const nextLabels = allLabels.filter((x) => x.id !== target.id);
                await saveCardLabels(nextLabels, labelBoard);
                if (liveBlock.labels.includes(target.id)) {
                    liveBlock.labels = liveBlock.labels.filter((x) => x !== target.id);
                    await persistBlock({});
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-cd-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.cdNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#cd-new-lbl-wheel")?.addEventListener("change", (e) => {
            newLabelColor = e.target.value || newLabelColor;
            rerender();
        });
        bodyEl.querySelector("#cd-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#cd-new-label-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveCardLabels([...allLabels, newLbl], labelBoard);
            liveBlock.labels.push(newLbl.id);
            await persistBlock({});
            rerender();
            showToast(`Created label "${name}"!`, "success");
        });

        // Smart Agenda Templates + Custom Checklist
        bodyEl.querySelectorAll("[data-sb-agenda-tpl]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const tpl = AGENDA_TEMPLATES.find((t) => t.id === btn.dataset.sbAgendaTpl);
                if (!tpl) return;
                const ts = Date.now().toString(36);
                liveBlock.checklists.push({
                    id: `cl_${ts}`,
                    title: `${tpl.icon} ${tpl.label}`,
                    hideCompleted: false,
                    items: tpl.items.map((text, idx) => ({ id: `ci_${ts}_${idx}`, title: text, done: false }))
                });
                openPanel = "";
                await persistBlock({}, `applied "${tpl.label}" template`);
                showToast(`Added ${tpl.label}!`, "success");
                rerender();
            });
        });
        bodyEl.querySelector("#sb-add-checklist-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "Agenda").trim();
            liveBlock.checklists.push({ id: `cl_${Date.now().toString(36)}`, title, hideCompleted: false, items: [] });
            openPanel = "";
            await persistBlock({}, `added agenda "${title}"`);
            rerender();
        });

        // Members & Links
        bodyEl.querySelectorAll("[data-sb-toggle-member]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const mid = btn.dataset.sbToggleMember;
                liveBlock.memberIds = liveBlock.memberIds.includes(mid)
                    ? liveBlock.memberIds.filter((x) => x !== mid)
                    : [...liveBlock.memberIds, mid];
                await persistBlock({});
                rerender();
            });
        });
        bodyEl.querySelector("#sb-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveBlock.links.unshift({ id: `lk_${Date.now().toString(36)}`, title, url, addedAt: new Date().toISOString() });
            openPanel = "";
            await persistBlock({}, `attached link "${title}"`);
            rerender();
        });
        bodyEl.querySelectorAll(".sb-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveBlock.links = liveBlock.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistBlock({});
                rerender();
            });
        });

        // Brief Notes Save
        bodyEl.querySelector("#sb-save-notes-btn")?.addEventListener("click", async () => {
            liveBlock.notes = String(bodyEl.querySelector("#sb-notes-input")?.value || "").trim();
            await persistBlock({}, "updated session brief");
            showToast("Session brief saved!", "success");
            rerender();
        });

        bindChecklistsEvents(bodyEl, liveBlock, persistBlock, rerender);

        // Right Column Bindings: Activity OR Post-Session Wrap-Up
        if (workStore.schedDetailRightTab === "activity") {
            bindActivityColumnEvents(bodyEl, liveBlock, persistBlock, {
                getReply: () => replyToText,
                setReply: (v) => { replyToText = v; },
                rerenderFn: rerender
            });
        } else {
            bodyEl.querySelector("#sb-save-wrapup-btn")?.addEventListener("click", async () => {
                liveBlock.wrapUpSummary = String(bodyEl.querySelector("#sb-wrapup-input")?.value || "").trim();
                await persistBlock({}, "saved Post-Session Wrap-Up recap");
                showToast("Session recap saved!", "success");
                rerender();
            });

            bodyEl.querySelector("#sb-push-proj-action")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                if (!linkedProject) return;
                const itemTitle = String(new FormData(e.target).get("itemTitle") || "").trim();
                if (!itemTitle) return;
                const projRef = resolveSchoolWorkDocRef(linkedProject);
                if (!projRef) return;
                const projLists = getCardChecklists(linkedProject);
                const ts = Date.now().toString(36);
                if (projLists.length === 0) {
                    projLists.push({ id: `cl_${ts}`, title: "Follow-Up Actions", hideCompleted: false, items: [] });
                }
                projLists[0].items.push({ id: `ci_${ts}`, title: itemTitle, done: false });
                const projAct = [createActivityEntry("system", `pushed follow-up "${itemTitle}" from "${liveBlock.title}"`), ...getCardActivity(linkedProject)].slice(0, 80);
                await updateDoc(projRef, { checklists: projLists, activity: projAct, updatedAt: serverTimestamp() });
                await persistBlock({}, `pushed action item "${itemTitle}" to "${linkedProject.title}"`);
                e.target.reset();
                showToast(`Pushed to "${linkedProject.title}" checklist!`, "success");
                rerender();
            });

            bodyEl.querySelector("#sb-create-followup-dl")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const title = String(fd.get("title") || "").trim();
                const dueDate = String(fd.get("dueDate") || getTodayISO());
                if (!title) return;
                const baseDl = {
                    kind: "work_deadline",
                    title,
                    client: liveBlock.client || "",
                    subject: liveBlock.client || liveBlock.projectName || "Work",
                    dueDate,
                    profileId: getPersonalWorkProfileId(),
                    notes: `Follow-up from session "${liveBlock.title}" on ${formatDateShort(liveBlock.dueDate)}`,
                    completed: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                };
                if (liveBlock._storage === "workItems" && state.householdId && liveBlock.sharedBoardId) {
                    await addDoc(householdCol(state.householdId, "workItems"), {
                        ...baseDl,
                        sharedBoardId: liveBlock.sharedBoardId,
                        sharedBoardName: liveBlock.sharedBoardName || "",
                        boardId: liveBlock.sharedBoardId,
                        ownerUid: liveBlock.ownerUid || state.userId,
                        memberUids: liveBlock.memberUids || [state.userId],
                        isPrivate: false
                    });
                } else {
                    await addDoc(privateCol(state.userId, "schoolWork"), {
                        ...baseDl,
                        ownerUid: state.userId,
                        isPrivate: true
                    });
                }
                await persistBlock({}, `created follow-up deadline "${title}" (${formatDateShort(dueDate)})`);
                showToast("Follow-up deadline created & synced!", "success");
                rerender();
            });

            bodyEl.querySelectorAll("[data-sb-book-next]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const deltaDays = parseInt(btn.dataset.sbBookNext, 10) || 7;
                    const nextDt = isoToLocalDate(liveBlock.dueDate);
                    nextDt.setDate(nextDt.getDate() + deltaDays);
                    const nextIso = dateObjToISO(nextDt);
                    const nextDayName = getWeekdayNameFromISO(nextIso);
                    const followPayload = {
                        kind: "schedule",
                        scheduleType: (liveBlock.workstream === "client" || liveBlock.workstream === "remote") ? "meeting" : "work",
                        meetingScope: "work",
                        title: liveBlock.title,
                        workstream: liveBlock.workstream,
                        shiftMode: liveBlock.workstream,
                        status: "scheduled",
                        completed: false,
                        dueDate: nextIso,
                        dayOfWeek: nextDayName,
                        daysOfWeek: [nextDayName],
                        startTime: liveBlock.startTime,
                        endTime: liveBlock.endTime,
                        projectId: liveBlock.projectId,
                        projectName: liveBlock.projectName,
                        client: liveBlock.client,
                        location: liveBlock.location,
                        billable: liveBlock.billable,
                        hourlyRate: liveBlock.hourlyRate,
                        coverColor: liveBlock.coverColor,
                        coverPattern: liveBlock.coverPattern,
                        coverMode: liveBlock.coverMode,
                        labels: [...liveBlock.labels],
                        memberIds: [...liveBlock.memberIds],
                        notes: liveBlock.notes,
                        profileId: getPersonalWorkProfileId(),
                        activity: [createActivityEntry("system", `booked follow-up from ${formatDateShort(liveBlock.dueDate)}`)],
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    };
                    if (liveBlock._storage === "workItems" && state.householdId && liveBlock.sharedBoardId) {
                        await addDoc(householdCol(state.householdId, "workItems"), {
                            ...followPayload,
                            sharedBoardId: liveBlock.sharedBoardId,
                            sharedBoardName: liveBlock.sharedBoardName || "",
                            boardId: liveBlock.sharedBoardId,
                            ownerUid: liveBlock.ownerUid || state.userId,
                            memberUids: liveBlock.memberUids || [state.userId],
                            isPrivate: false
                        });
                    } else {
                        await addDoc(privateCol(state.userId, "schoolWork"), {
                            ...followPayload,
                            ownerUid: state.userId,
                            isPrivate: true
                        });
                    }
                    await persistBlock({}, `booked next session for ${formatDateShort(nextIso)}`);
                    showToast(`Booked follow-up for ${formatDateShort(nextIso)}!`, "success");
                    rerender();
                });
            });

            bodyEl.querySelector("#sb-wrapup-log-time")?.addEventListener("submit", (e) => {
                e.preventDefault();
                const brk = Math.max(0, Number(new FormData(e.target).get("breakMins")) || 0);
                logBlockHoursToTimesheet(brk, e.target.querySelector('button[type="submit"]'));
            });
        }
    };

    openModal("📅 Session Studio", `<div id="sb-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderBody(bodyEl)
    });
}
