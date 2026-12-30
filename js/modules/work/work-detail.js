// ============================================================================
// NestKnot — Work, Projects, Time & Schedule Studio (Visual Rendering)
// Unified Luminous Projects & Schedule Canvas • Rich vs. Compact • Cover Studio
// Private-by-Default Studio • Team Board Badges • Real Chibi Avatars
// Exports: renderWorkViewMarkup, renderKawaiiDeskBuddy, renderMemberBadge
// ============================================================================

import {
    getProfileById,
    renderLocationLinkHtml,
    formatDateShort,
    formatTime12h,
    formatCurrency,
    getDaysFromToday,
    escapeHtml,
    canEditModule
} from "../../state.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../../avatars.js";

import {
    workStore,
    TIME_CATEGORIES,
    PRIORITY_OPTIONS,
    TT_RING_RADIUS,
    TT_RING_CIRCUMFERENCE,
    isBoardOwner,
    isBoardShared,
    getListColorTheme,
    getBoardBackdropMeta,
    resolveCardCoverVisual,
    getPriorityMeta,
    resolveWorkstreamMeta,
    resolveStatusMeta,
    getShiftDays,
    getCardChecklistStats,
    getCardNextChecklistItem,
    getCardLinks,
    getCardActivity,
    getCardWorkStats,
    isVideoCallLocation,
    getSessionTimingState,
    getAllCardLabels,
    getBoardMembers,
    safeHref,
    fmtHHMMSS,
    fmtDurationHuman,
    fmtDecimalHours,
    getOffsetDateISO,
    calcTimeRangeDuration,
    ensureDefaultManualTimes,
    formatWeekSpanLabel,
    getTimeCatMeta,
    computeRingOffset,
    computeTimeStreak,
    formatDateGroupHeading,
    canDeleteExtra,
    parseTimeToMins
} from "./work.js";

// ============================================================================
// REUSABLE MINI VISUAL HELPERS (REAL CHIBI / PHOTO AVATARS)
// ============================================================================

export function renderKawaiiDeskBuddy(running = false, onBreak = false) {
    return `
        <svg viewBox="0 0 64 64" class="w-12 h-12 sm:w-14 sm:h-14 overflow-visible flex-shrink-0 ${running && !onBreak ? "wk-buddy-typing" : "wk-buddy-idle"}" aria-hidden="true">
            <defs>
                <linearGradient id="wkBuddyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${onBreak ? "#fbbf24" : "#5eead4"}"/>
                    <stop offset="52%" stop-color="${onBreak ? "#fb923c" : "#0ea5e9"}"/>
                    <stop offset="100%" stop-color="${onBreak ? "#f472b6" : "#6366f1"}"/>
                </linearGradient>
            </defs>
            <ellipse cx="32" cy="59" rx="18" ry="3.5" fill="rgba(15,23,42,0.16)"/>
            <rect x="11" y="17" width="42" height="33" rx="11" fill="url(#wkBuddyGrad)" stroke="#ffffff" stroke-width="2.4"/>
            <rect x="16" y="22" width="32" height="21" rx="7" fill="rgba(255,255,255,0.93)"/>
            <path d="M8 50 L56 50 L52 56 L12 56 Z" fill="#cbd5e1" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
            ${onBreak ? `
                <path d="M22.5 32 Q25 35 27.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M36.5 32 Q39 35 41.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
            ` : running ? `
                <path d="M22.5 32 Q25 28.5 27.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M36.5 32 Q39 28.5 41.5 32" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
            ` : `
                <circle cx="25" cy="31.5" r="2.7" fill="#1e293b"/>
                <circle cx="39" cy="31.5" r="2.7" fill="#1e293b"/>
                <circle cx="25.9" cy="30.5" r="1" fill="#ffffff"/>
                <circle cx="39.9" cy="30.5" r="1" fill="#ffffff"/>
            `}
            <ellipse cx="21" cy="36.2" rx="2.7" ry="1.5" fill="#fb7185" opacity="0.58"/>
            <ellipse cx="43" cy="36.2" rx="2.7" ry="1.5" fill="#fb7185" opacity="0.58"/>
            <path d="M29 36.2 Q32 39.8 35 36.2" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>
            <path d="M55 14 L56.5 10 L58 14 L62 15.5 L58 17 L56.5 21 L55 17 L51 15.5 Z" fill="#fef08a"/>
        </svg>
    `;
}

export function renderMemberBadge(member, { size = "sm", interactive = false } = {}) {
    if (!member) return "";
    const avatarSize = size === "xs" ? "xs" : size === "md" ? "sm" : "xs";
    const extraCls = size === "md" ? "!w-7 !h-7" : size === "sm" ? "!w-6 !h-6" : "!w-5 !h-5";
    return renderAnimatedAvatar(member.avatar || "🐻", {
        size: avatarSize,
        photoUrl: member.photoUrl || "",
        name: member.name || "Member",
        interactive,
        className: `${extraCls} flex-shrink-0`
    });
}

function renderMiniPerson(person) {
    if (!person) return "";
    return `
        <span class="inline-flex items-center gap-1 align-middle">
            ${renderAnimatedAvatar(person.avatar, {
                size: "xs",
                photoUrl: person.photoUrl || "",
                name: person.name,
                interactive: false
            })}
            <span class="truncate">${escapeHtml(person.name)}</span>
        </span>
    `;
}

function resolveSharedBoardBadge(item, allUserBoards = [], { compact = false } = {}) {
    if (!item) return "";
    const isTeamShared = item._storage === "workItems" && Array.isArray(item.memberUids) && item.memberUids.length > 1;
    if (isTeamShared) {
        const bId = item.sharedBoardId || item.boardId || "";
        const board = allUserBoards.find((b) => b.id === bId);
        const label = board?.name || item.sharedBoardName || "Team Board";
        return `<span class="text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-500/18 text-indigo-600 dark:text-indigo-300 border border-indigo-400/35 truncate ${compact ? "max-w-[96px]" : "max-w-[140px]"}" title="Shared with invited team on ${escapeHtml(label)}">👥 ${escapeHtml(label)}</span>`;
    }
    return `<span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full subtle-card muted-text" title="Private to your account">🔒${compact ? "" : " Private"}</span>`;
}

function renderSmartLocationChip(rawLocation) {
    const clean = String(rawLocation || "").trim();
    if (!clean) return "";
    if (isVideoCallLocation(clean)) {
        return `
            <a
                href="${escapeHtml(safeHref(clean))}"
                target="_blank"
                rel="noopener noreferrer"
                onclick="event.stopPropagation()"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-500/18 text-sky-700 dark:text-sky-300 border border-sky-400/40 hover:brightness-110 transition-all"
                title="Join video meeting: ${escapeHtml(clean)}"
            >🎥 Join Call ↗</a>
        `;
    }
    return `<div class="text-[10px] truncate">${renderLocationLinkHtml(clean)}</div>`;
}

// ============================================================================
// MAIN SHELL RENDERER
// ============================================================================

export function renderWorkViewMarkup(ctx) {
    const {
        animate,
        focusedProfile,
        isViewingOtherAccountProfile,
        allUserBoards,
        boards,
        activeBoard,
        allProjects,
        boardProjects,
        cardLabels,
        boardMembers,
        timeLogs,
        weekLogs,
        weekDays,
        schedWeekDays,
        weekTotalMins,
        weekBreakMins,
        weekBillableMins,
        weekEarnings,
        todayMins,
        deadlines,
        openDeadlines,
        activeProjectsCount,
        workSchedule,
        scheduleTypes,
        scheduleStatuses,
        weeklyTargetHours,
        scheduledWeeklyMins,
        capacityPct,
        schedBackdrop,
        schedCardDensity,
        workGoals,
        gearItems
    } = ctx;

    const boxAnim = animate ? "stagger-box" : "";

    return `
        <div class="space-y-6 ${animate ? "view-enter" : ""}">

            <!-- 1. UNIFIED WORK STUDIO HERO BANNER -->
            <section class="module-banner surface-card gaze-target ${boxAnim} space-y-4" style="--stagger-i: 0; background: linear-gradient(135deg, rgba(13,148,136,0.20), rgba(99,102,241,0.16), rgba(56,189,248,0.12));">
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
                        ${renderKawaiiDeskBuddy(workStore.ttRunning, workStore.ttOnBreak)}
                        <div class="min-w-0 space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                                    💼 Work, Projects &amp; Schedule Studio
                                </span>
                                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/18 text-violet-700 dark:text-violet-300 border border-violet-400/35">🔒 Private by Default</span>
                                ${workStore.ttRunning ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${workStore.ttOnBreak ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300"}">${workStore.ttOnBreak ? "☕ On Break" : "● Clocked In"}</span>` : ""}
                                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">⇄ Synced to My Day &amp; Calendar</span>
                            </div>
                            <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                                ${focusedProfile ? `${escapeHtml(focusedProfile.name)}'s Work Studio` : "Work &amp; Projects Studio"}
                            </h1>
                            <p class="text-xs sm:text-sm muted-text">
                                Your boards, hours, schedules &amp; deadlines stay strictly private to your account—invite family teammates onto specific boards anytime.
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2 flex-shrink-0">
                        <button type="button" id="wk-add-sched-btn" class="btn-secondary px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Schedule / Meeting</button>
                        <button type="button" id="wk-add-deadline-btn" class="btn-primary px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold">+ Deadline</button>
                    </div>
                </div>

                ${isViewingOtherAccountProfile ? `
                    <div class="subtle-card px-3.5 py-2.5 rounded-2xl border border-indigo-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span class="font-semibold">
                            🔒 <strong>${escapeHtml(focusedProfile?.name || "This member")}'s</strong> personal Work Studio is private to their account. Only Team Boards &amp; items you collaborate on together are shown below.
                        </span>
                    </div>
                ` : ""}

                <!-- Quick Export & Money Sync Bar -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" id="wk-export-pdf-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-extrabold">📄 Export PDF</button>
                        <button type="button" id="wk-export-csv-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">⬇ Export CSV</button>
                    </div>

                    ${(weekEarnings > 0 && canEditModule("finance")) ? `
                        <button type="button" id="wk-log-income-btn" class="px-3.5 py-1.5 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 cursor-pointer">
                            🐷 Log ${formatCurrency(weekEarnings)} → Money
                        </button>
                    ` : `<span class="text-[11px] muted-text">📊 Weekly Capacity: ${fmtDecimalHours(scheduledWeeklyMins)} / ${weeklyTargetHours}h (${capacityPct}%)${weekBreakMins > 0 ? ` • ☕ ${fmtDurationHuman(weekBreakMins)} breaks` : ""}</span>`}
                </div>
            </section>

            <!-- 2. 4 KPI BENTO CARDS -->
            <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                <button type="button" data-wk-tab-jump="projects" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 1;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Active Cards</span>
                    <p class="font-display text-2xl font-extrabold">${activeProjectsCount}</p>
                    <p class="text-[11px] muted-text">${boards.length} board${boards.length === 1 ? "" : "s"} • ${activeBoard ? activeBoard.lists.length : 0} lists</p>
                </button>

                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 2;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Week Net Hours</span>
                    <p class="font-display text-2xl font-extrabold tabular-nums text-teal-600 dark:text-teal-300">${fmtDecimalHours(weekTotalMins)}</p>
                    <p class="text-[11px] muted-text">Today: ${fmtDurationHuman(todayMins)}${weekBreakMins > 0 ? ` • ☕ ${fmtDurationHuman(weekBreakMins)}` : ""}</p>
                </button>

                <button type="button" data-wk-tab-jump="timetracker" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 3;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">${weekEarnings > 0 ? "Week Earnings" : "Billable Hours"}</span>
                    <p class="font-display text-2xl font-extrabold ${weekEarnings > 0 ? "text-emerald-600 dark:text-emerald-300" : ""} truncate">
                        ${weekEarnings > 0 ? formatCurrency(weekEarnings) : fmtDecimalHours(weekBillableMins)}
                    </p>
                    <p class="text-[11px] muted-text">${fmtDecimalHours(weekBillableMins)} billable (${weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0}%)</p>
                </button>

                <button type="button" data-wk-tab-jump="schedule" class="surface-card gaze-target ${boxAnim} rounded-2xl p-4 text-left flex flex-col justify-between gap-1.5 h-full" style="--stagger-i: 4;">
                    <span class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Capacity &amp; Due</span>
                    <p class="font-display text-2xl font-extrabold text-indigo-600 dark:text-indigo-300">${capacityPct}%</p>
                    <p class="text-[11px] muted-text">${fmtDecimalHours(scheduledWeeklyMins)} / ${weeklyTargetHours}h • ${openDeadlines.length} due</p>
                </button>
            </section>

            <!-- 3. SUBTAB BAR -->
            <div class="subtab-bar">
                <button type="button" data-wk-tab="projects" class="subtab-btn inline-flex items-center gap-1.5 ${workStore.activeWorkTab === "projects" ? "active font-bold" : ""}">
                    <span>🗂️ Projects (${allProjects.length})</span>
                </button>
                <button type="button" data-wk-tab="timetracker" class="subtab-btn inline-flex items-center gap-1.5 ${workStore.activeWorkTab === "timetracker" ? "active font-bold" : ""}">
                    <span>⏱️ Time Tracker (${weekLogs.length})</span>
                </button>
                <button type="button" data-wk-tab="schedule" class="subtab-btn inline-flex items-center gap-1.5 ${workStore.activeWorkTab === "schedule" ? "active font-bold" : ""}">
                    <span>📅 Schedule &amp; Meetings (${workSchedule.length})</span>
                </button>
                <button type="button" data-wk-tab="deadlines" class="subtab-btn inline-flex items-center gap-1.5 ${workStore.activeWorkTab === "deadlines" ? "active font-bold" : ""}">
                    <span>✅ Deadlines (${openDeadlines.length})</span>
                </button>
                <button type="button" data-wk-tab="gear" class="subtab-btn inline-flex items-center gap-1.5 ${workStore.activeWorkTab === "gear" ? "active font-bold" : ""}">
                    <span>🎯 Goals &amp; Gear</span>
                </button>
            </div>

            <!-- 4. ACTIVE WORKSPACE -->
            <section id="work-workspace">
                ${workStore.activeWorkTab === "projects"
                    ? renderProjectsBoardTab({ boards, activeBoard, boardProjects, timeLogs, workSchedule, cardLabels, boardMembers, focusedProfile, isViewingOtherAccountProfile })
                    : workStore.activeWorkTab === "timetracker"
                        ? renderTimeTrackerTab(timeLogs, weekDays, weekLogs)
                        : workStore.activeWorkTab === "schedule"
                            ? renderResourceScheduleTab({
                                scheduleItems: workSchedule,
                                schedWeekDays,
                                scheduleTypes,
                                scheduleStatuses,
                                weeklyTargetHours,
                                allUserBoards,
                                activeBoard,
                                schedBackdrop,
                                schedCardDensity
                            })
                            : workStore.activeWorkTab === "deadlines"
                                ? renderDeadlinesTab(deadlines, allUserBoards)
                                : renderGoalsAndGearTab(workGoals, gearItems)
                }
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 1: LUMINOUS STUDIO BOARD (14 BACKDROPS • RICH/COMPACT • ZERO-JUMP SCROLL)
// ============================================================================

function renderProjectsBoardTab({
    boards,
    activeBoard,
    boardProjects,
    timeLogs,
    workSchedule,
    cardLabels,
    boardMembers,
    focusedProfile,
    isViewingOtherAccountProfile
}) {
    if (!activeBoard) {
        return `
            <div class="surface-card rounded-3xl p-8 text-center space-y-3">
                <div class="text-4xl">🔒</div>
                <h2 class="font-display font-extrabold text-lg">No Shared Team Boards with ${escapeHtml(focusedProfile?.name || "This Member")} Yet</h2>
                <p class="text-xs muted-text max-w-md mx-auto">
                    Personal Work boards stay private to each family member. Create a board or invite ${escapeHtml(focusedProfile?.name || "them")} from any of your boards using <strong>👥 Invite Team</strong> to collaborate together!
                </p>
                <div class="flex justify-center gap-2 pt-1">
                    <button type="button" id="wk-new-board-btn" class="btn-primary px-5 py-2.5 rounded-full text-xs font-bold">+ Create Shared Team Board</button>
                </div>
            </div>
        `;
    }

    const backdrop = getBoardBackdropMeta(activeBoard.backdrop);
    const lists = activeBoard.lists || [];
    const listIds = new Set(lists.map((l) => l.id));
    const fallbackListId = lists[0]?.id || "list_default";
    const isRich = workStore.cardDensity !== "compact";
    const sharedBoard = isBoardShared(activeBoard);
    const ownerOfBoard = isBoardOwner(activeBoard);
    const teamCount = Array.isArray(activeBoard.memberUids) ? activeBoard.memberUids.length : 1;

    const q = workStore.projectSearchTerm.trim().toLowerCase();
    const hasActiveFilter = Boolean(
        q
        || workStore.filterMemberId !== "all"
        || workStore.filterLabelId !== "all"
        || workStore.filterPriority !== "all"
        || workStore.filterOnlyOpen
    );

    const filteredCards = boardProjects.filter((card) => {
        if (workStore.filterOnlyOpen && card.completed) return false;
        if (workStore.filterMemberId !== "all") {
            const mems = Array.isArray(card.memberIds) ? card.memberIds : [];
            if (!mems.includes(workStore.filterMemberId)) return false;
        }
        if (workStore.filterLabelId !== "all") {
            const lbs = Array.isArray(card.labels) ? card.labels : [];
            if (!lbs.includes(workStore.filterLabelId)) return false;
        }
        if (workStore.filterPriority !== "all") {
            if ((card.priority || "none") !== workStore.filterPriority) return false;
        }
        if (q) {
            const desc = card.description || card.notes || "";
            const hay = `${card.title || ""} ${desc} ${card.client || ""} ${card.permitNumber || ""} ${card.location || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const resolveCardList = (card) => {
        const raw = card.listId || card.stage || "";
        return listIds.has(raw) ? raw : fallbackListId;
    };

    return `
        <div class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-4">
            <!-- Board Studio Control Bar -->
            <div class="surface-card rounded-2xl p-3 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="inline-flex flex-wrap items-center gap-1.5">
                            <select id="wk-board-switcher" class="app-input px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold">
                                ${boards.map((b) => {
                                    const bShared = isBoardShared(b);
                                    return `<option value="${escapeHtml(b.id)}" ${b.id === activeBoard.id ? "selected" : ""}>${bShared ? "👥" : "🔒"} ${escapeHtml(b.name)}</option>`;
                                }).join("")}
                            </select>
                            ${!isViewingOtherAccountProfile ? `<button type="button" id="wk-new-board-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold" title="Create a new private or team board">+ Board</button>` : ""}
                            <button
                                type="button"
                                id="wk-board-invite-btn"
                                class="px-3 py-1.5 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-1 cursor-pointer transition-all ${sharedBoard
                                    ? "bg-indigo-500/18 border-indigo-400/50 text-indigo-700 dark:text-indigo-300"
                                    : "btn-secondary"}"
                                title="${ownerOfBoard ? "Invite or remove family accounts on this board" : "View team members on this shared board"}"
                            >
                                <span>${sharedBoard ? "👥" : "🔒"}</span>
                                <span>${sharedBoard ? `Team (${teamCount})` : "Private • Invite"}</span>
                            </button>
                            <button type="button" id="wk-board-settings-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Board Name &amp; 14 Studio Themes">🎨</button>
                        </div>

                        <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                            <button type="button" data-wk-proj-view="board" class="px-3 py-1 rounded-full text-[11px] font-bold ${workStore.projectViewMode === "board" ? "btn-primary" : "muted-text"}">📋 Board View</button>
                            <button type="button" data-wk-proj-view="list" class="px-3 py-1 rounded-full text-[11px] font-bold ${workStore.projectViewMode === "list" ? "btn-primary" : "muted-text"}">☰ List View</button>
                        </div>

                        ${workStore.projectViewMode === "board" ? `
                            <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1" title="Rich: full covers, details, description & next step • Compact: slim bars for fast scanning">
                                <button type="button" data-wk-density="rich" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                                <button type="button" data-wk-density="compact" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                            </div>
                        ` : ""}
                    </div>

                    <!-- Chibi Member Avatar Filter Strip -->
                    <div class="flex flex-wrap items-center gap-1.5" title="Click any avatar to filter cards by member">
                        ${boardMembers.slice(0, 8).map((m) => {
                            const active = workStore.filterMemberId === m.id;
                            return `
                                <button
                                    type="button"
                                    data-wk-filter-member="${escapeHtml(m.id)}"
                                    class="wk-member-filter-btn ${active ? "is-active" : "opacity-90 hover:opacity-100"}"
                                    title="Filter by ${escapeHtml(m.name)}${m.isAccountMember ? " (Team Member)" : " (Assignee)"}"
                                >${renderMemberBadge(m, { size: "md" })}</button>
                            `;
                        }).join("")}
                        <button type="button" id="wk-manage-members-btn" class="icon-btn w-7 h-7 rounded-full text-xs font-extrabold" title="Add Visual Card Assignees">+</button>
                    </div>
                </div>

                <!-- Second Row: Search, Label Filter, Priority Filter, Open Toggle -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <input type="search" id="wk-proj-search" value="${escapeHtml(workStore.projectSearchTerm)}" class="app-input px-3 py-1.5 rounded-full text-xs w-40 sm:w-52" placeholder="Search cards, permits, sites...">

                        <select id="wk-filter-label" class="app-input px-2.5 py-1.5 rounded-full text-[11px] font-semibold">
                            <option value="all" ${workStore.filterLabelId === "all" ? "selected" : ""}>All Labels</option>
                            ${cardLabels.map((lb) => `<option value="${escapeHtml(lb.id)}" ${workStore.filterLabelId === lb.id ? "selected" : ""}>🏷️ ${escapeHtml(lb.label)}</option>`).join("")}
                        </select>

                        <select id="wk-filter-priority" class="app-input px-2.5 py-1.5 rounded-full text-[11px] font-semibold">
                            <option value="all" ${workStore.filterPriority === "all" ? "selected" : ""}>All Priorities</option>
                            ${PRIORITY_OPTIONS.filter((p) => p.id !== "none").map((p) => `<option value="${p.id}" ${workStore.filterPriority === p.id ? "selected" : ""}>${p.icon} ${p.label}</option>`).join("")}
                        </select>

                        <button type="button" id="wk-filter-open-btn" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${workStore.filterOnlyOpen ? "btn-primary" : "btn-secondary"}">
                            ${workStore.filterOnlyOpen ? "✓ Open Only" : "Show All"}
                        </button>

                        ${hasActiveFilter ? `<button type="button" id="wk-clear-board-filters" class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/18 text-rose-600 dark:text-rose-300 cursor-pointer">Clear ✕</button>` : ""}
                    </div>

                    <button type="button" id="wk-add-list-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-[11px] font-bold">+ Add another list</button>
                </div>
            </div>

            <!-- BOARD VIEW (PURE DRAG-AND-DROP LISTS & CARDS) -->
            ${workStore.projectViewMode === "board" ? `
                <div id="wk-board-scroll" data-board-id="${escapeHtml(activeBoard.id)}" class="wk-board-scroll custom-scroll">
                    ${lists.map((list) => {
                        const theme = getListColorTheme(list.color);
                        const listCards = filteredCards
                            .filter((c) => resolveCardList(c) === list.id)
                            .sort((a, b) => ((Number(a.order) || 0) - (Number(b.order) || 0)) || ((a.createdAtMs || 0) - (b.createdAtMs || 0)));

                        if (list.collapsed) {
                            return `
                                <div
                                    draggable="true"
                                    class="wk-list-collapsed rounded-3xl p-2.5 flex flex-col items-center justify-between gap-3"
                                    data-board-drop-list="${escapeHtml(list.id)}"
                                    data-list-drag-id="${escapeHtml(list.id)}"
                                    data-expand-list="${escapeHtml(list.id)}"
                                    style="--list-bg-light:${theme.bg}; --list-bg-dark:${theme.darkBg}; border-top: 4px solid ${theme.accent};"
                                    title="Click to expand • Drag to reorder ${escapeHtml(list.label)}"
                                >
                                    <span class="text-[11px] font-extrabold opacity-75">⟨⟩</span>
                                    <span class="wk-vertical-label font-display font-extrabold text-xs tracking-wide">${escapeHtml(list.label)}</span>
                                    <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full app-pill">${listCards.length}</span>
                                </div>
                            `;
                        }

                        return `
                            <div
                                draggable="true"
                                class="wk-list-col rounded-3xl p-3 space-y-2.5"
                                data-board-drop-list="${escapeHtml(list.id)}"
                                data-list-drag-id="${escapeHtml(list.id)}"
                                style="--list-bg-light:${theme.bg}; --list-bg-dark:${theme.darkBg}; border-top: 4px solid ${theme.accent};"
                            >
                                <!-- Draggable List Header -->
                                <div class="wk-list-drag-handle flex items-center justify-between gap-1.5 px-0.5" title="Drag header to reorder list">
                                    <div class="flex items-center gap-1.5 min-w-0">
                                        <span class="text-[11px] muted-text opacity-60 select-none">⋮⋮</span>
                                        <h3 class="font-display font-extrabold text-xs sm:text-sm truncate">${escapeHtml(list.label)}</h3>
                                        <span class="text-[10px] font-extrabold px-2 py-0.2 rounded-full app-pill flex-shrink-0">${listCards.length}</span>
                                    </div>
                                    <div class="flex items-center gap-0.5 flex-shrink-0">
                                        <button type="button" class="wk-list-collapse icon-btn w-6 h-6 rounded-full text-[10px] font-extrabold" data-list-id="${escapeHtml(list.id)}" title="Collapse list">⟩⟨</button>
                                        <button type="button" class="wk-list-edit icon-btn w-6 h-6 rounded-full text-xs font-extrabold" data-list-id="${escapeHtml(list.id)}" title="List options (Rename, 14 Tints, Sort, Delete)">⋯</button>
                                    </div>
                                </div>

                                <!-- Cards Stack -->
                                <div class="space-y-2 min-h-[28px]" data-list-cards-wrap="${escapeHtml(list.id)}">
                                    ${listCards.map((card) => {
                                        const cover = resolveCardCoverVisual(card);
                                        const workStats = getCardWorkStats(card, timeLogs, workSchedule);
                                        const labels = (Array.isArray(card.labels) ? card.labels : [])
                                            .map((lid) => cardLabels.find((x) => x.id === lid))
                                            .filter(Boolean);
                                        const clStats = getCardChecklistStats(card);
                                        const nextStep = isRich && !card.completed ? getCardNextChecklistItem(card) : null;
                                        const links = getCardLinks(card);
                                        const commentsCount = getCardActivity(card).filter((a) => a.type === "comment").length;
                                        const descText = String(card.description || card.notes || "").trim();
                                        const hasDesc = Boolean(descText);
                                        const prio = getPriorityMeta(card.priority || "none");
                                        const members = (Array.isArray(card.memberIds) ? card.memberIds : [])
                                            .map((mid) => boardMembers.find((m) => m.id === mid))
                                            .filter(Boolean);
                                        const dLeft = getDaysFromToday(card.dueDate);
                                        const dueCls = card.completed
                                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                            : dLeft !== null && dLeft < 0
                                                ? "bg-rose-500 text-white"
                                                : dLeft !== null && dLeft <= 1
                                                    ? "bg-amber-500/25 text-amber-700 dark:text-amber-300"
                                                    : "subtle-card";

                                        const hasProChips = isRich && Boolean(card.client || card.permitNumber || card.location);
                                        const hasHoursChip = workStats.trackedMins > 0 || workStats.estHours > 0;
                                        const hoursText = workStats.estHours > 0
                                            ? `${workStats.trackedHours}/${workStats.estHours}h`
                                            : fmtDecimalHours(workStats.trackedMins);
                                        const showMicroBar = clStats.total > 0 || card.completed;

                                        const fullTintStyle = cover && cover.mode === "full"
                                            ? `--card-tint-bg:${cover.tintLight}; --card-tint-bg-dark:${cover.tintDark}; --card-tint-border:${cover.border};`
                                            : "";

                                        const hasAnyMeta = Boolean(
                                            card.watching || (!isRich && hasDesc) || commentsCount > 0 || links.length > 0
                                            || clStats.total > 0 || card.dueDate || hasHoursChip || workStats.schedCount > 0
                                            || prio.id !== "none" || members.length > 0
                                        );

                                        return `
                                            <article
                                                draggable="true"
                                                data-work-card="${escapeHtml(card.id)}"
                                                data-board-card-id="${escapeHtml(card.id)}"
                                                data-card-list-id="${escapeHtml(list.id)}"
                                                class="wk-project-card rounded-2xl overflow-hidden ${cover && cover.mode === "full" ? "is-full-tint" : ""} ${!isRich ? "is-compact" : ""}"
                                                style="${fullTintStyle}"
                                            >
                                                ${cover ? `
                                                    <div class="wk-card-cover-banner ${isRich ? cover.patternCls : ""}" style="background:${escapeHtml(cover.css)}; ${cover.mode === "full" ? "height: 8px;" : ""}"></div>
                                                ` : ""}

                                                <div class="wk-card-body p-3 flex flex-col gap-2">
                                                    ${labels.length > 0 ? `
                                                        <div class="flex flex-wrap gap-1">
                                                            ${labels.map((lb) => `
                                                                <span class="wk-label-pill" style="background:${escapeHtml(lb.color)};">
                                                                    ${escapeHtml(lb.label)}
                                                                </span>
                                                            `).join("")}
                                                        </div>
                                                    ` : ""}

                                                    <!-- Title + 1-Tap Completion Circle -->
                                                    <div class="flex items-start gap-2">
                                                        <button
                                                            type="button"
                                                            class="wk-card-check-btn mt-0.5 ${card.completed ? "is-done" : ""}"
                                                            data-card-toggle-done="${escapeHtml(card.id)}"
                                                            title="${card.completed ? "Mark incomplete" : "Mark complete"}"
                                                        >${card.completed ? "✓" : ""}</button>
                                                        <p class="font-display font-bold ${isRich ? "text-xs sm:text-[13px]" : "text-xs"} leading-snug break-words flex-1 ${card.completed ? "line-through opacity-65" : ""}">
                                                            ${escapeHtml(card.title)}
                                                        </p>
                                                    </div>

                                                    <!-- Rich Studio Pro Details Pills -->
                                                    ${hasProChips ? `
                                                        <div class="flex flex-wrap items-center gap-1">
                                                            ${card.permitNumber ? `<span class="wk-card-pro-pill font-mono">#${escapeHtml(card.permitNumber)}</span>` : ""}
                                                            ${card.client ? `<span class="wk-card-pro-pill truncate max-w-[140px]">🏢 ${escapeHtml(card.client)}</span>` : ""}
                                                            ${card.location ? `<span class="wk-card-pro-pill truncate max-w-[170px]">📍 ${escapeHtml(card.location)}</span>` : ""}
                                                        </div>
                                                    ` : ""}

                                                    <!-- Rich Studio Description Preview -->
                                                    ${(isRich && hasDesc) ? `
                                                        <p class="text-[11px] muted-text line-clamp-2 leading-snug">${escapeHtml(descText)}</p>
                                                    ` : ""}

                                                    <!-- Rich Studio Next Checklist Step Preview -->
                                                    ${nextStep ? `
                                                        <div class="wk-next-step-pill">
                                                            <span class="text-teal-500 flex-shrink-0">↳</span>
                                                            <span class="truncate">Next: ${escapeHtml(nextStep.title)}</span>
                                                        </div>
                                                    ` : ""}

                                                    <!-- Scannable Bottom Metadata Row + Chibi Avatars -->
                                                    ${hasAnyMeta ? `
                                                        <div class="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[10.5px] font-bold muted-text">
                                                            <div class="flex flex-wrap items-center gap-1.5">
                                                                ${card.watching ? `<span title="Watching">👁</span>` : ""}
                                                                ${card.dueDate ? `<span class="px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${dueCls}">🕒 ${escapeHtml(formatDateShort(card.dueDate).split(",")[0])}</span>` : ""}
                                                                ${prio.id !== "none" ? `<span class="px-1.5 py-0.2 rounded-md text-[9.5px] font-extrabold" style="background:${prio.color}22; color:${prio.color};">${prio.icon} ${escapeHtml(prio.short)}</span>` : ""}
                                                                ${(!isRich && hasDesc) ? `<span title="Has description">≡</span>` : ""}
                                                                ${commentsCount > 0 ? `<span title="${commentsCount} comment(s)">💬 ${commentsCount}</span>` : ""}
                                                                ${links.length > 0 ? `<span title="${links.length} URL link(s)">🔗 ${links.length}</span>` : ""}
                                                                ${clStats.total > 0 ? `<span class="px-1.5 py-0.2 rounded-md ${clStats.allDone ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : ""}">☑️ ${clStats.done}/${clStats.total}</span>` : ""}
                                                                ${hasHoursChip ? `<span class="font-mono px-1.5 py-0.2 rounded-md ${workStats.overBudget ? "bg-rose-500/20 text-rose-500" : "text-teal-600 dark:text-teal-300"}">⏱️ ${escapeHtml(hoursText)}</span>` : ""}
                                                                ${workStats.schedCount > 0 ? `<span class="text-indigo-500" title="${workStats.schedCount} linked schedule block(s)">📅 ${workStats.schedCount}</span>` : ""}
                                                            </div>

                                                            ${members.length > 0 ? `
                                                                <div class="flex items-center -space-x-1 ml-auto">
                                                                    ${members.slice(0, 4).map((m) => renderMemberBadge(m, { size: "xs" })).join("")}
                                                                </div>
                                                            ` : ""}
                                                        </div>
                                                    ` : ""}
                                                </div>

                                                <!-- Sleek Micro Progress Bar Along Bottom Edge -->
                                                ${showMicroBar ? `
                                                    <div class="wk-card-micro-bar" title="Progress: ${clStats.pct}%">
                                                        <div class="wk-card-micro-fill ${clStats.pct >= 100 ? "is-complete" : ""}" style="width:${clStats.pct}%;"></div>
                                                    </div>
                                                ` : ""}
                                            </article>
                                        `;
                                    }).join("")}
                                </div>

                                <!-- Inline + Add a card composer for THIS list -->
                                <form class="wk-inline-card-form flex gap-1.5 pt-1" data-list-id="${escapeHtml(list.id)}">
                                    <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="+ Add a card">
                                    <button type="submit" class="btn-secondary px-2.5 py-1.5 rounded-xl text-xs font-extrabold">+</button>
                                </form>
                            </div>
                        `;
                    }).join("")}

                    <!-- Add Another List Column -->
                    <button type="button" id="wk-board-add-list-col" class="wk-list-col rounded-3xl p-4 border-2 border-dashed app-border text-center text-xs font-extrabold muted-text hover:text-current hover:border-teal-400 transition-all cursor-pointer">
                        + Add another list
                    </button>
                </div>
            ` : `
                <!-- LIST VIEW -->
                <div class="surface-card rounded-3xl p-4 space-y-2.5">
                    ${filteredCards.length === 0 ? `
                        <p class="text-xs muted-text text-center py-6">No cards match your current filters.</p>
                    ` : filteredCards.map((card) => {
                        const listId = resolveCardList(card);
                        const listObj = lists.find((l) => l.id === listId) || lists[0];
                        const theme = getListColorTheme(listObj?.color);
                        const clStats = getCardChecklistStats(card);
                        const workStats = getCardWorkStats(card, timeLogs, workSchedule);
                        const labels = (Array.isArray(card.labels) ? card.labels : [])
                            .map((lid) => cardLabels.find((x) => x.id === lid))
                            .filter(Boolean);
                        const members = (Array.isArray(card.memberIds) ? card.memberIds : [])
                            .map((mid) => boardMembers.find((m) => m.id === mid))
                            .filter(Boolean);
                        return `
                            <div data-work-card="${escapeHtml(card.id)}" data-board-card-id="${escapeHtml(card.id)}" class="wk-project-card subtle-card px-4 py-3 flex flex-wrap items-center justify-between gap-3" style="border-left: 4px solid ${theme.accent};">
                                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                                    <button type="button" class="wk-card-check-btn ${card.completed ? "is-done" : ""}" data-card-toggle-done="${escapeHtml(card.id)}">${card.completed ? "✓" : ""}</button>
                                    <div class="min-w-0 space-y-0.5">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <p class="font-bold text-sm truncate ${card.completed ? "line-through opacity-65" : ""}">${escapeHtml(card.title)}</p>
                                            ${labels.slice(0, 3).map((lb) => `<span class="wk-label-pill" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                        </div>
                                        <p class="text-[11px] muted-text">
                                            ${escapeHtml(listObj?.label || "List")}
                                            ${card.permitNumber ? ` • #${escapeHtml(card.permitNumber)}` : ""}
                                            ${card.client ? ` • ${escapeHtml(card.client)}` : ""}
                                            ${clStats.total > 0 ? ` • ☑️ ${clStats.done}/${clStats.total}` : ""}
                                            ${workStats.trackedMins > 0 ? ` • ⏱️ ${fmtDecimalHours(workStats.trackedMins)}` : ""}
                                            ${card.dueDate ? ` • 🕒 ${escapeHtml(formatDateShort(card.dueDate))}` : ""}
                                        </p>
                                    </div>
                                </div>
                                <div class="flex items-center gap-2 flex-shrink-0">
                                    ${members.length > 0 ? `<div class="flex -space-x-1">${members.slice(0, 4).map((m) => renderMemberBadge(m, { size: "xs" })).join("")}</div>` : ""}
                                    <span class="text-xs font-bold text-teal-600 dark:text-teal-300">Open →</span>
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
// TAB 2: SMART TIME TRACKER (STRICTLY PRIVATE TO SIGNED-IN ACCOUNT)
// ============================================================================

function renderTimeTrackerTab(allLogs, weekDays, weekLogs) {
    ensureDefaultManualTimes();
    const todayISO = getOffsetDateISO(0);
    const yesterdayISO = getOffsetDateISO(1);
    const activeManualDate = workStore.ttManualDate || todayISO;
    const activeCatMeta = getTimeCatMeta(workStore.ttCategory);
    const calcManual = calcTimeRangeDuration(workStore.ttManualStartTime, workStore.ttManualEndTime);
    const netManualMins = calcManual.valid ? Math.max(0, calcManual.mins - (Number(workStore.ttManualBreakMins) || 0)) : 0;
    const isManualValid = calcManual.valid && netManualMins > 0;

    const weekStartISO = weekDays[0].iso;
    const weekEndISO = weekDays[6].iso;

    const dayBuckets = weekDays.map((wd) => {
        const dayItems = weekLogs.filter((l) => (l.dueDate || todayISO) === wd.iso);
        const mins = dayItems.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
        const byCat = new Map();
        dayItems.forEach((l) => {
            const c = l.category || "Work";
            byCat.set(c, (byCat.get(c) || 0) + (Number(l.durationMins) || 0));
        });
        return {
            ...wd,
            mins,
            segments: Array.from(byCat.entries()).map(([cat, m]) => ({ cat, mins: m, meta: getTimeCatMeta(cat) }))
        };
    });

    const maxDayMins = Math.max(120, ...dayBuckets.map((b) => b.mins));
    const weekTotalMins = weekLogs.reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBreakMins = weekLogs.reduce((s, l) => s + (Number(l.breakMins) || 0), 0);
    const weekBillableMins = weekLogs.filter((l) => l.billable !== false).reduce((s, l) => s + (Number(l.durationMins) || 0), 0);
    const weekBillablePct = weekTotalMins > 0 ? Math.round((weekBillableMins / weekTotalMins) * 100) : 0;
    const streakDays = computeTimeStreak(allLogs);

    const q = workStore.ttHistorySearch.trim().toLowerCase();
    const visibleLogs = allLogs.filter((l) => {
        const d = l.dueDate || todayISO;
        if (workStore.ttSelectedDayISO) {
            if (d !== workStore.ttSelectedDayISO) return false;
        } else if (workStore.ttFilterRange === "today") {
            if (d !== todayISO) return false;
        } else if (workStore.ttFilterRange === "week") {
            if (d < weekStartISO || d > weekEndISO) return false;
        }
        if (workStore.ttFilterCat !== "all" && (l.category || "Work") !== workStore.ttFilterCat) return false;
        if (q && !`${l.title || ""} ${l.client || ""} ${l.category || ""} ${l.notes || ""}`.toLowerCase().includes(q)) return false;
        return true;
    });

    const groupedByDate = [];
    const groupIndex = new Map();
    visibleLogs.forEach((l) => {
        const key = l.dueDate || todayISO;
        if (!groupIndex.has(key)) {
            groupIndex.set(key, groupedByDate.length);
            groupedByDate.push({ dateISO: key, totalMins: 0, items: [] });
        }
        const grp = groupedByDate[groupIndex.get(key)];
        grp.items.push(l);
        grp.totalMins += Number(l.durationMins) || 0;
    });

    const ringOffset = computeRingOffset(workStore.ttOnBreak ? workStore.ttBreakSec : workStore.ttElapsedSec).toFixed(2);

    return `
        <div class="space-y-5">
            <section class="surface-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                        <h2 class="font-display font-bold text-lg">Weekly Timesheet</h2>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card muted-text">🔒 Private to You</span>
                        ${streakDays > 0 ? `<span class="text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300">🔥 ${streakDays}d streak</span>` : ""}
                        <span class="text-[11px] font-bold muted-text">• ${fmtDecimalHours(weekTotalMins)} net (${weekBillablePct}% billable)${weekBreakMins > 0 ? ` • ☕ ${fmtDurationHuman(weekBreakMins)} breaks` : ""}</span>
                    </div>
                    <div class="flex items-center gap-1.5 p-1 rounded-full subtle-card">
                        <button type="button" id="wk-tt-week-prev" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold">◀</button>
                        <button type="button" id="wk-tt-week-today" class="px-3 py-1 rounded-full text-xs font-extrabold tabular-nums">${escapeHtml(formatWeekSpanLabel(weekDays))}</button>
                        <button type="button" id="wk-tt-week-next" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold">▶</button>
                    </div>
                </div>

                <div class="grid grid-cols-7 gap-1.5 sm:gap-2.5">
                    ${dayBuckets.map((day) => {
                        const isSelected = workStore.ttSelectedDayISO === day.iso;
                        const heightPct = day.mins > 0 ? Math.max(14, Math.min(100, Math.round((day.mins / maxDayMins) * 100))) : 0;
                        return `
                            <button
                                type="button"
                                data-wk-tt-day-col="${day.iso}"
                                class="tt-day-col rounded-2xl p-2 flex flex-col items-center justify-between gap-2 text-center border cursor-pointer ${isSelected
                                    ? "bg-teal-500/18 border-teal-400 ring-1 ring-teal-400/60"
                                    : day.isToday
                                        ? "subtle-card border-teal-400/45"
                                        : "subtle-card hover:border-white/40"}"
                            >
                                <div class="leading-tight">
                                    <span class="block text-[10px] font-extrabold uppercase muted-text">${day.shortLabel}</span>
                                    <span class="block text-xs font-extrabold mt-0.5 tabular-nums">${day.dayNum}</span>
                                </div>
                                <div class="w-full max-w-[26px] h-14 rounded-full bg-black/10 dark:bg-white/10 p-0.5 flex flex-col justify-end overflow-hidden">
                                    ${day.mins > 0 ? `
                                        <div class="w-full rounded-full overflow-hidden flex flex-col-reverse gap-[1px]" style="height:${heightPct}%;">
                                            ${day.segments.map((seg) => `<span class="block w-full" style="height:${Math.max(12, Math.round((seg.mins / day.mins) * 100))}%; background:${seg.meta.color};"></span>`).join("")}
                                        </div>
                                    ` : `<span class="block w-full h-1 rounded-full bg-current opacity-15"></span>`}
                                </div>
                                <span class="font-mono text-[10px] font-extrabold tabular-nums ${day.mins > 0 ? "" : "muted-text opacity-50"}">${day.mins > 0 ? fmtDecimalHours(day.mins) : "0.0h"}</span>
                            </button>
                        `;
                    }).join("")}
                </div>
            </section>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                    <div class="space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <label for="wk-tt-label" class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">Project / Task Name</label>
                            <button type="button" id="wk-tt-billable-toggle" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold border cursor-pointer ${workStore.ttBillable ? "bg-emerald-500/18 border-emerald-400/45 text-emerald-600 dark:text-emerald-300" : "subtle-card muted-text"}">
                                ${workStore.ttBillable ? "● Billable" : "○ Non-Billable"}
                            </button>
                        </div>
                        <input id="wk-tt-label" value="${escapeHtml(workStore.ttLabelInput)}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-semibold" placeholder="e.g., Floor Plan Review, Client Call, Plan Check">

                        <div class="grid grid-cols-2 gap-2">
                            <input id="wk-tt-client" value="${escapeHtml(workStore.ttClientInput)}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Client / Project (optional)">
                            <input type="number" step="1" min="0" id="wk-tt-rate" value="${escapeHtml(workStore.ttHourlyRateInput)}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Rate $/hr (optional)">
                        </div>

                        <div class="flex flex-wrap gap-1.5 pt-0.5">
                            ${TIME_CATEGORIES.map((c) => {
                                const m = getTimeCatMeta(c);
                                const active = workStore.ttCategory === c;
                                return `
                                    <button type="button" data-wk-tt-cat="${escapeHtml(c)}" class="tt-cat-chip px-2.5 py-1 rounded-full text-[10.5px] font-bold border inline-flex items-center gap-1 cursor-pointer" style="${active ? `background:${m.color}; border-color:rgba(255,255,255,0.65); color:#fff;` : `background:${m.bg}; border-color:${m.border};`}">
                                        <span>${m.emoji}</span><span>${escapeHtml(c)}</span>
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    </div>

                    <!-- Live Stopwatch with Coffee Break Mode -->
                    <div class="subtle-card rounded-2xl p-4 flex items-center gap-4">
                        <div class="relative w-24 h-24 flex items-center justify-center flex-shrink-0">
                            <svg viewBox="0 0 132 132" class="w-24 h-24 -rotate-90">
                                <circle cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="currentColor" class="opacity-10" stroke-width="7.5"/>
                                <circle id="wk-tt-ring-progress" cx="66" cy="66" r="${TT_RING_RADIUS}" fill="none" stroke="${workStore.ttOnBreak ? "#f59e0b" : activeCatMeta.color}" stroke-width="7.5" stroke-linecap="round" stroke-dasharray="${TT_RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${ringOffset}" style="transition: stroke-dashoffset 0.55s ease;"/>
                            </svg>
                            <div class="absolute inset-0 flex flex-col items-center justify-center">
                                <span class="text-base leading-none">${workStore.ttOnBreak ? "☕" : activeCatMeta.emoji}</span>
                                <span class="text-[9.5px] font-extrabold uppercase muted-text mt-1">${workStore.ttOnBreak ? "BREAK" : workStore.ttRunning ? "LIVE" : "TIMER"}</span>
                            </div>
                        </div>
                        <div class="flex-1 min-w-0 space-y-2">
                            <div class="flex flex-wrap items-baseline gap-2">
                                <p id="wk-tt-clock-display" class="font-mono text-2xl font-extrabold leading-none tabular-nums">${fmtHHMMSS(workStore.ttElapsedSec)}</p>
                                <span id="wk-tt-break-display" class="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300 ${workStore.ttOnBreak || workStore.ttBreakSec > 0 ? "" : "hidden"}">☕ Break ${fmtHHMMSS(workStore.ttBreakSec)}</span>
                            </div>
                            <p id="wk-tt-clock-sub" class="text-[11px] muted-text truncate">
                                ${workStore.ttRunning && workStore.ttOnBreak ? "☕ On Break — work timer paused" : workStore.ttRunning ? (workStore.ttLiveStartTime ? `Clocked in at ${formatTime12h(workStore.ttLiveStartTime)}` : "Live session") : (workStore.ttElapsedSec > 0 ? "Paused • Ready to save" : "Press Start to clock in")}
                            </p>
                            <div class="flex flex-wrap gap-1.5">
                                <button type="button" id="wk-tt-start-btn" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold">${workStore.ttRunning && !workStore.ttOnBreak ? "⏸ Pause" : (workStore.ttElapsedSec > 0 || workStore.ttOnBreak ? "▶ Resume" : "▶ Start")}</button>
                                <button type="button" id="wk-tt-break-btn" class="px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${workStore.ttOnBreak ? "bg-amber-500 text-white border-transparent" : "btn-secondary"} disabled:opacity-40" ${workStore.ttRunning || workStore.ttElapsedSec > 0 ? "" : "disabled"}>☕ ${workStore.ttOnBreak ? "End Break" : "Break"}</button>
                                <button type="button" id="wk-tt-stop-btn" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold text-emerald-600 dark:text-emerald-300 disabled:opacity-40" ${workStore.ttElapsedSec > 0 ? "" : "disabled"}>✓ Save</button>
                                <button type="button" id="wk-tt-reset-btn" class="icon-btn w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" ${workStore.ttElapsedSec > 0 || workStore.ttBreakSec > 0 || workStore.ttRunning ? "" : "disabled"}>↺</button>
                            </div>
                        </div>
                    </div>

                    <!-- Manual Log Entry with Break Time Deduction -->
                    <form id="wk-tt-manual-form" class="subtle-card rounded-2xl p-4 space-y-3">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="font-display font-extrabold text-xs uppercase tracking-wider">Log Exact Time &amp; Break</h3>
                            <div class="flex gap-1">
                                <button type="button" data-wk-tt-qdate="${todayISO}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${activeManualDate === todayISO ? "btn-primary" : "btn-secondary"}">Today</button>
                                <button type="button" data-wk-tt-qdate="${yesterdayISO}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${activeManualDate === yesterdayISO ? "btn-primary" : "btn-secondary"}">Yest.</button>
                            </div>
                        </div>
                        <input type="date" id="wk-tt-m-date" name="date" value="${escapeHtml(activeManualDate)}" required class="app-input w-full px-3 py-2 rounded-xl text-xs font-semibold">
                        <div class="grid grid-cols-3 gap-2">
                            <div>
                                <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5">Start</label>
                                <input type="time" id="wk-tt-m-start" name="startTime" value="${escapeHtml(workStore.ttManualStartTime)}" required class="app-input w-full px-2 py-2 rounded-xl text-xs font-mono font-bold">
                            </div>
                            <div>
                                <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5">End</label>
                                <input type="time" id="wk-tt-m-end" name="endTime" value="${escapeHtml(workStore.ttManualEndTime)}" required class="app-input w-full px-2 py-2 rounded-xl text-xs font-mono font-bold">
                            </div>
                            <div>
                                <label class="block text-[9.5px] font-bold uppercase muted-text mb-0.5">☕ Break (m)</label>
                                <input type="number" id="wk-tt-m-break" name="breakMins" min="0" max="480" step="5" value="${escapeHtml(String(workStore.ttManualBreakMins || 0))}" class="app-input w-full px-2.5 py-2 rounded-xl text-xs font-mono font-bold">
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                            <div class="flex flex-wrap gap-1">
                                <span class="text-[9.5px] font-bold uppercase muted-text self-center mr-0.5">Span:</span>
                                ${[30, 60, 120, 480].map((m) => `<button type="button" data-wk-tt-span="${m}" class="px-2 py-0.5 rounded-full text-[10px] font-bold btn-secondary">+${fmtDurationHuman(m)}</button>`).join("")}
                            </div>
                            <div class="flex flex-wrap gap-1">
                                <span class="text-[9.5px] font-bold uppercase muted-text self-center mr-0.5">☕:</span>
                                ${[0, 15, 30, 60].map((b) => `<button type="button" data-wk-tt-brk="${b}" class="px-2 py-0.5 rounded-full text-[10px] font-bold ${Number(workStore.ttManualBreakMins) === b ? "app-pill" : "btn-secondary"}">${b}m</button>`).join("")}
                            </div>
                        </div>
                        <div class="rounded-2xl px-3 py-2 bg-white/40 dark:bg-black/25 border app-border flex items-center justify-between">
                            <span class="text-[10.5px] font-extrabold uppercase muted-text">Net Duration</span>
                            <div id="wk-tt-calc-duration-badge" class="inline-flex items-center gap-1.5 ${isManualValid ? "" : "text-rose-500"}">
                                ${isManualValid ? `<span class="font-mono font-extrabold text-sm">${fmtDurationHuman(netManualMins)}</span><span class="text-[11px] opacity-75">(${fmtDecimalHours(netManualMins)})</span>${workStore.ttManualBreakMins > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">−${workStore.ttManualBreakMins}m brk</span>` : ""}` : `<span class="text-xs font-bold">Invalid range</span>`}
                            </div>
                        </div>
                        <div class="flex gap-2">
                            <input type="text" id="wk-tt-m-notes" name="notes" value="${escapeHtml(workStore.ttManualNotes)}" class="app-input flex-1 px-3 py-2 rounded-full text-xs" placeholder="Notes (optional)">
                            <button type="submit" id="wk-tt-manual-submit-btn" class="btn-primary px-4 py-2 rounded-full text-xs font-bold" ${isManualValid ? "" : "disabled"}>+ Log</button>
                        </div>
                    </form>
                </section>

                <section class="surface-card rounded-3xl p-5 lg:col-span-7 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <div class="flex items-center gap-1 p-1 rounded-full subtle-card">
                                ${[
                                    { id: "week", label: "This Week" },
                                    { id: "today", label: "Today" },
                                    { id: "all", label: "All Logs" }
                                ].map((tab) => `<button type="button" data-wk-tt-range="${tab.id}" class="px-3 py-1 rounded-full text-[11px] font-bold ${(!workStore.ttSelectedDayISO && workStore.ttFilterRange === tab.id) ? "btn-primary" : "muted-text"}">${tab.label}</button>`).join("")}
                            </div>
                            ${workStore.ttSelectedDayISO ? `<button type="button" id="wk-tt-clear-day" class="px-2.5 py-1 rounded-full text-[11px] font-bold app-pill">${escapeHtml(formatDateShort(workStore.ttSelectedDayISO))} ✕</button>` : ""}
                        </div>
                        <div class="flex gap-2">
                            <select id="wk-tt-filter-cat" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                                <option value="all" ${workStore.ttFilterCat === "all" ? "selected" : ""}>All Phases</option>
                                ${TIME_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${workStore.ttFilterCat === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
                            </select>
                            <input type="search" id="wk-tt-search" value="${escapeHtml(workStore.ttHistorySearch)}" class="app-input px-3 py-1.5 rounded-full text-xs w-36" placeholder="Search...">
                        </div>
                    </div>

                    <div class="space-y-4 max-h-[540px] overflow-y-auto custom-scroll pr-1">
                        ${groupedByDate.length === 0 ? `
                            <div class="subtle-card p-10 text-center space-y-2">
                                <div class="flex justify-center">${renderKawaiiDeskBuddy(false, false)}</div>
                                <p class="font-display font-bold text-sm">No time entries for this view</p>
                                <p class="text-xs muted-text">Start the live stopwatch (with built-in break timer) or log an exact Start → End entry.</p>
                            </div>
                        ` : groupedByDate.map((grp) => `
                            <div class="space-y-2">
                                <div class="flex items-center justify-between px-1 pb-1 border-b app-border">
                                    <span class="text-[11px] font-extrabold uppercase tracking-wider muted-text">${escapeHtml(formatDateGroupHeading(grp.dateISO))}</span>
                                    <span class="font-mono text-xs font-extrabold">${fmtDecimalHours(grp.totalMins)}</span>
                                </div>
                                <div class="space-y-2">
                                    ${grp.items.map((l) => {
                                        const meta = getTimeCatMeta(l.category || "Work");
                                        const rate = Number(l.hourlyRate) || 0;
                                        const brk = Number(l.breakMins) || 0;
                                        const earn = (l.billable !== false && rate > 0) ? ((Number(l.durationMins) || 0) / 60) * rate : 0;
                                        return `
                                            <div data-work-card="${escapeHtml(l.id)}" class="subtle-card px-3.5 py-3 flex items-center justify-between gap-3" style="border-left: 3.5px solid ${meta.color};">
                                                <div class="min-w-0 flex-1 space-y-1">
                                                    <div class="flex flex-wrap items-center gap-1.5">
                                                        <p class="font-bold text-sm truncate">${escapeHtml(l.title)}</p>
                                                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" style="background:${meta.bg}; color:${meta.color};">${meta.emoji} ${escapeHtml(l.category || "Work")}</span>
                                                        ${l.client ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full app-pill">🏷️ ${escapeHtml(l.client)}</span>` : ""}
                                                        ${brk > 0 ? `<span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-amber-500/18 text-amber-700 dark:text-amber-300">☕ ${brk}m break</span>` : ""}
                                                        ${l.billable !== false ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">${earn > 0 ? formatCurrency(earn) : "$ Billable"}</span>` : ""}
                                                    </div>
                                                    <p class="text-[11px] muted-text font-mono">
                                                        ${l.startTime && l.endTime ? `${escapeHtml(formatTime12h(l.startTime))} – ${escapeHtml(formatTime12h(l.endTime))}` : escapeHtml(formatDateShort(l.dueDate || todayISO))}
                                                    </p>
                                                    ${l.notes ? `<p class="text-[11px] secondary-text truncate">${escapeHtml(l.notes)}</p>` : ""}
                                                </div>
                                                <div class="flex items-center gap-1 flex-shrink-0">
                                                    <div class="text-right mr-1">
                                                        <span class="block font-mono font-extrabold text-sm">${fmtDecimalHours(l.durationMins)}</span>
                                                        <span class="block text-[10px] muted-text">${fmtDurationHuman(l.durationMins)}</span>
                                                    </div>
                                                    <button type="button" class="wk-tt-resume icon-btn w-7 h-7 rounded-full flex items-center justify-center text-[10px]" data-ex-id="${escapeHtml(l.id)}" title="Continue in timer">▶</button>
                                                    <button type="button" class="wk-tt-edit icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(l.id)}" title="Edit">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                                    ${canDeleteExtra(l) ? `<button type="button" class="wk-tt-del icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-ex-id="${escapeHtml(l.id)}" title="Delete">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>` : ""}
                                                </div>
                                            </div>
                                        `;
                                    }).join("")}
                                </div>
                            </div>
                        `).join("")}
                    </div>
                </section>
            </div>
        </div>
    `;
}

// ============================================================================
// TAB 3: LUMINOUS SCHEDULE & MEETINGS STUDIO (MATCHES PROJECTS STUDIO)
// ============================================================================

function renderResourceScheduleTab({
    scheduleItems,
    schedWeekDays,
    scheduleTypes,
    scheduleStatuses,
    weeklyTargetHours,
    allUserBoards = [],
    activeBoard = null,
    schedBackdrop = "aurora_studio",
    schedCardDensity = "rich"
}) {
    const todayISO = getOffsetDateISO(0);
    const backdrop = getBoardBackdropMeta(schedBackdrop);
    const isRich = schedCardDensity !== "compact";

    // Build combined lookup maps for Labels & Chibi Members across user boards
    const labelMap = new Map();
    const memberMap = new Map();
    getAllCardLabels(activeBoard).forEach((lb) => labelMap.set(lb.id, lb));
    getBoardMembers(activeBoard).forEach((m) => memberMap.set(m.id, m));
    allUserBoards.forEach((b) => {
        getAllCardLabels(b).forEach((lb) => { if (!labelMap.has(lb.id)) labelMap.set(lb.id, lb); });
        getBoardMembers(b).forEach((m) => { if (!memberMap.has(m.id)) memberMap.set(m.id, m); });
    });

    const filteredAll = scheduleItems.filter((item) => {
        const ws = resolveWorkstreamMeta(item, scheduleTypes);
        const st = resolveStatusMeta(item, scheduleStatuses);
        if (workStore.schedStreamFilter !== "all" && ws.id !== workStore.schedStreamFilter) return false;
        if (workStore.schedStatusFilter !== "all" && st.id !== workStore.schedStatusFilter) return false;
        return true;
    });

    const dayMinutes = {};
    let totalWeeklyMins = 0;
    let billableWeeklyMins = 0;
    schedWeekDays.forEach((wd) => { dayMinutes[wd.iso] = 0; });

    const blocksForDay = (wd, sourceList) => sourceList
        .filter((b) => {
            if (b.dueDate) return String(b.dueDate).slice(0, 10) === wd.iso;
            return getShiftDays(b).includes(wd.fullDay);
        })
        .sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));

    schedWeekDays.forEach((wd) => {
        blocksForDay(wd, scheduleItems).forEach((b) => {
            const calc = calcTimeRangeDuration(b.startTime, b.endTime);
            if (!calc.valid) return;
            dayMinutes[wd.iso] += calc.mins;
            totalWeeklyMins += calc.mins;
            if (b.billable !== false) billableWeeklyMins += calc.mins;
        });
    });

    const targetMins = Math.max(60, weeklyTargetHours * 60);
    const capPct = Math.min(100, Math.round((totalWeeklyMins / targetMins) * 100));
    const billablePct = totalWeeklyMins > 0 ? Math.round((billableWeeklyMins / totalWeeklyMins) * 100) : 0;
    const dailyGoalMins = Math.round(targetMins / 5);

    const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
    const todayWd = schedWeekDays.find((d) => d.isToday);
    const todayBlocks = todayWd ? blocksForDay(todayWd, scheduleItems) : [];
    const onShiftNow = todayBlocks.some((s) => {
        const st = parseTimeToMins(s.startTime);
        const en = parseTimeToMins(s.endTime);
        return st !== null && en !== null && nowMins >= st && nowMins <= en && !s.completed && s.status !== "completed";
    });

    const upcomingDated = filteredAll
        .filter((s) => Boolean(s.dueDate) && String(s.dueDate).slice(0, 10) >= todayISO)
        .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || (a.startTime || "").localeCompare(b.startTime || ""));

    const renderScheduleBlockCard = (b, { showDatePill = false } = {}) => {
        const ws = resolveWorkstreamMeta(b, scheduleTypes);
        const stMeta = resolveStatusMeta(b, scheduleStatuses);
        const dur = calcTimeRangeDuration(b.startTime, b.endTime);
        const cover = resolveCardCoverVisual(b);
        const timing = getSessionTimingState(b);
        const clStats = getCardChecklistStats(b);
        const nextAgenda = isRich && !timing.isCompleted ? getCardNextChecklistItem(b) : null;
        const links = getCardLinks(b);
        const commentsCount = getCardActivity(b).filter((a) => a.type === "comment").length;
        const labels = (Array.isArray(b.labels) ? b.labels : [])
            .map((lid) => labelMap.get(lid))
            .filter(Boolean);
        const members = (Array.isArray(b.memberIds) ? b.memberIds : [])
            .map((mid) => memberMap.get(mid))
            .filter(Boolean);
        const isTeamShared = b._storage === "workItems" && Array.isArray(b.memberUids) && b.memberUids.length > 1;
        const recapText = String(b.wrapUpSummary || "").trim();
        const notesText = String(b.notes || "").trim();

        const fullTintStyle = cover && cover.mode === "full"
            ? `--card-tint-bg:${cover.tintLight}; --card-tint-bg-dark:${cover.tintDark}; --card-tint-border:${cover.border};`
            : "";
        const fallbackTopBorder = !cover ? `border-top: 3.5px solid ${escapeHtml(ws.color)};` : "";
        const barPct = clStats.total > 0 ? clStats.pct : timing.pct;

        return `
            <article
                draggable="true"
                data-work-card="${escapeHtml(b.id)}"
                data-sched-drag-id="${escapeHtml(b.id)}"
                data-sched-open-id="${escapeHtml(b.id)}"
                class="wk-sched-block rounded-2xl overflow-hidden text-xs ${cover && cover.mode === "full" ? "is-full-tint" : ""} ${!isRich ? "is-compact" : ""} ${timing.isLive ? "is-live-now" : ""}"
                style="${fallbackTopBorder} ${fullTintStyle}"
                title="Click to open Session Studio • Drag to reschedule"
            >
                ${cover ? `
                    <div class="wk-card-cover-banner ${isRich ? cover.patternCls : ""}" style="background:${escapeHtml(cover.css)}; ${cover.mode === "full" ? "height: 8px;" : ""}"></div>
                ` : ""}

                <div class="wk-card-body p-2.5 flex flex-col gap-1.5">
                    ${labels.length > 0 ? `
                        <div class="flex flex-wrap gap-1">
                            ${labels.map((lb) => `<span class="wk-label-pill" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                        </div>
                    ` : ""}

                    <!-- Top Row: Workstream + Live/Duration Pill -->
                    <div class="flex items-center justify-between gap-1">
                        <span class="text-[9.5px] font-extrabold px-2 py-0.2 rounded-full truncate" style="background:${escapeHtml(ws.color)}22; color:${escapeHtml(ws.color)};">${escapeHtml(ws.icon)} ${escapeHtml(ws.label)}</span>
                        ${timing.isLive
                            ? `<span class="wk-session-live-pill !text-[9px] !py-0.2 !px-1.5 flex-shrink-0">● Live</span>`
                            : (dur.valid ? `<span class="text-[10px] font-mono font-extrabold muted-text flex-shrink-0">${fmtDurationHuman(dur.mins)}</span>` : "")}
                    </div>

                    <!-- 1-Tap Completion Circle + Title -->
                    <div class="flex items-start gap-1.5">
                        <button
                            type="button"
                            class="wk-card-check-btn mt-0.5 ${timing.isCompleted ? "is-done" : ""}"
                            data-sched-toggle-done="${escapeHtml(b.id)}"
                            title="${timing.isCompleted ? "Reopen session" : "Mark session complete"}"
                        >${timing.isCompleted ? "✓" : ""}</button>
                        <p class="font-display font-bold leading-snug break-words flex-1 ${timing.isCompleted ? "line-through opacity-65" : ""}">
                            ${escapeHtml(b.title)}
                        </p>
                    </div>

                    <!-- Date / Time Span -->
                    ${(showDatePill || b.startTime) ? `
                        <p class="text-[10px] font-mono muted-text truncate">
                            ${showDatePill && b.dueDate ? `📅 ${escapeHtml(formatDateShort(b.dueDate).split(",")[0])}${b.startTime ? " • " : ""}` : ""}
                            ${b.startTime ? `${escapeHtml(formatTime12h(b.startTime))}${b.endTime ? ` – ${escapeHtml(formatTime12h(b.endTime))}` : ""}` : ""}
                        </p>
                    ` : ""}

                    <!-- Rich Studio Details: Team Badge, Linked Project, Client, Smart Call/Maps, Next Agenda, Recap -->
                    ${isRich ? `
                        ${(isTeamShared || b.projectName || b.projectId || b.client) ? `
                            <div class="flex flex-wrap items-center gap-1">
                                ${isTeamShared ? resolveSharedBoardBadge(b, allUserBoards, { compact: true }) : ""}
                                ${(b.projectName || b.projectId) ? `
                                    <button type="button" class="wk-open-linked-proj wk-card-pro-pill text-indigo-600 dark:text-indigo-300 hover:underline truncate max-w-full cursor-pointer" data-proj-id="${escapeHtml(b.projectId || "")}" data-proj-name="${escapeHtml(b.projectName || "")}" title="Open linked project card">
                                        📁 ${escapeHtml(b.projectName || "Linked Project")} ↗
                                    </button>
                                ` : ""}
                                ${b.client ? `<span class="wk-card-pro-pill truncate max-w-[130px]">🏢 ${escapeHtml(b.client)}</span>` : ""}
                            </div>
                        ` : ""}

                        ${b.location ? renderSmartLocationChip(b.location) : ""}

                        ${recapText ? `
                            <div class="wk-session-recap-box text-[10px] leading-snug">
                                <span class="font-extrabold text-emerald-700 dark:text-emerald-300">✨ Outcome:</span>
                                <span class="line-clamp-2 secondary-text">${escapeHtml(recapText)}</span>
                            </div>
                        ` : (notesText ? `<p class="text-[10.5px] muted-text line-clamp-2 leading-snug">${escapeHtml(notesText)}</p>` : "")}

                        ${nextAgenda ? `
                            <div class="wk-next-step-pill">
                                <span class="text-teal-500 flex-shrink-0">↳</span>
                                <span class="truncate">${escapeHtml(nextAgenda.title)}</span>
                            </div>
                        ` : ""}
                    ` : ""}

                    <!-- Status Cycle + Metadata Badges + Chibi Avatars -->
                    <div class="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                        <button type="button" class="wk-cycle-status text-[9.5px] font-extrabold px-2 py-0.5 rounded-full border cursor-pointer truncate max-w-[125px]" style="background:${escapeHtml(stMeta.color)}20; color:${escapeHtml(stMeta.color)}; border-color:${escapeHtml(stMeta.color)}55;" data-wk-id="${escapeHtml(b.id)}" title="Click to cycle status">${escapeHtml(stMeta.icon)} ${escapeHtml(stMeta.label)}</button>

                        <div class="flex items-center gap-1 text-[10px] font-bold muted-text ml-auto">
                            ${clStats.total > 0 ? `<span class="${clStats.allDone ? "text-emerald-600 dark:text-emerald-300" : ""}">☑️${clStats.done}/${clStats.total}</span>` : ""}
                            ${commentsCount > 0 ? `<span>💬${commentsCount}</span>` : ""}
                            ${links.length > 0 ? `<span>🔗${links.length}</span>` : ""}
                            ${b.billable !== false ? `<span class="text-emerald-600 dark:text-emerald-300" title="Billable">$</span>` : ""}
                            ${members.length > 0 ? `<div class="flex items-center -space-x-1">${members.slice(0, 3).map((m) => renderMemberBadge(m, { size: "xs" })).join("")}</div>` : ""}
                        </div>
                    </div>

                    <!-- Clean Footer Actions -->
                    <div class="flex items-center justify-between gap-1 pt-1 border-t app-border">
                        <button type="button" class="wk-shift-launch-timer text-[10px] font-extrabold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer" data-wk-id="${escapeHtml(b.id)}" title="Start stopwatch for this session">▶ Track</button>
                        <div class="flex items-center gap-0.5">
                            <button type="button" class="wk-dup-shift icon-btn w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Duplicate to other days">⧉</button>
                            <button type="button" class="wk-open-sched-studio icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Open 2-Column Session Studio">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                            <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(b.id)}" title="Delete this block">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                        </div>
                    </div>
                </div>

                <!-- Micro Session Progress Bar Along Bottom Edge -->
                <div class="wk-card-micro-bar" title="Session progress: ${barPct}%">
                    <div class="wk-card-micro-fill ${timing.isCompleted || clStats.allDone ? "is-complete" : ""}" style="width:${barPct}%;"></div>
                </div>
            </article>
        `;
    };

    return `
        <div class="space-y-6">
            <!-- LUMINOUS SCHEDULE STUDIO CANVAS (MATCHES PROJECTS STUDIO) -->
            <section class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-4">
                <!-- Schedule Studio Control Bar -->
                <div class="surface-card rounded-2xl p-3.5 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                            ${renderKawaiiDeskBuddy(onShiftNow, false)}
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <h2 class="font-display font-extrabold text-base sm:text-lg">Weekly Schedule &amp; Session Studio</h2>
                                    <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${onShiftNow ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "app-pill"}">
                                        ${onShiftNow ? "● Active Session Now" : todayBlocks.length > 0 ? `✨ ${todayBlocks.length} Block${todayBlocks.length === 1 ? "" : "s"} Today` : "☕ Open Schedule"}
                                    </span>
                                </div>
                                <p class="text-[11px] sm:text-xs muted-text mt-0.5">Click any block for the <strong>2-Column Session Studio</strong> (Agenda, Cover, Wrap-Up &amp; Follow-Ups) • Drag across days to reschedule.</p>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-1.5">
                            <div class="flex items-center gap-1 p-1 rounded-full subtle-card">
                                <button type="button" id="wk-sched-week-prev" class="icon-btn w-7 h-7 rounded-full text-xs font-bold">◀</button>
                                <button type="button" id="wk-sched-week-today" class="px-3 py-1 rounded-full text-xs font-extrabold tabular-nums">${escapeHtml(formatWeekSpanLabel(schedWeekDays))}</button>
                                <button type="button" id="wk-sched-week-next" class="icon-btn w-7 h-7 rounded-full text-xs font-bold">▶</button>
                            </div>

                            <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1" title="Switch Schedule block density">
                                <button type="button" data-wk-sched-density="rich" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                                <button type="button" data-wk-sched-density="compact" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                            </div>

                            <button type="button" id="wk-sched-theme-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Schedule Studio Backdrop Theme (14 Themes)">🎨</button>
                            <button type="button" id="wk-manage-types-btn" class="btn-secondary px-3 py-1.5 rounded-full text-[11px] font-bold">⚙️ Types</button>
                            <button type="button" id="wk-tab-add-sched" class="btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-bold">+ Schedule Block</button>
                        </div>
                    </div>

                    <!-- Capacity Allocation Bar -->
                    <div class="subtle-card p-3 space-y-1.5">
                        <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                            <div class="flex flex-wrap items-center gap-2">
                                <span>📊 Week Allocation: <span class="text-teal-600 dark:text-teal-300">${fmtDecimalHours(totalWeeklyMins)}</span> / ${weeklyTargetHours}h</span>
                                <span class="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">${billablePct}% Billable</span>
                            </div>
                            <span class="px-2.5 py-0.5 rounded-full app-pill">${capPct}% capacity</span>
                        </div>
                        <div class="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full transition-all" style="width:${capPct}%; background: linear-gradient(90deg, #14b8a6, #6366f1, #ec4899);"></div>
                        </div>
                    </div>

                    <!-- Workstream & Status Filter Strip -->
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-sched-stream="all" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${workStore.schedStreamFilter === "all" ? "app-pill" : "btn-secondary"}">All Types</button>
                            ${scheduleTypes.slice(0, 7).map((st) => `
                                <button type="button" data-sched-stream="${escapeHtml(st.id)}" class="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${workStore.schedStreamFilter === st.id ? "btn-primary" : "btn-secondary"}">
                                    ${escapeHtml(st.icon)} ${escapeHtml(st.label)}
                                </button>
                            `).join("")}
                        </div>
                        <select id="wk-sched-status-filter" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                            <option value="all" ${workStore.schedStatusFilter === "all" ? "selected" : ""}>All Statuses</option>
                            ${scheduleStatuses.map((sm) => `<option value="${escapeHtml(sm.id)}" ${workStore.schedStatusFilter === sm.id ? "selected" : ""}>${escapeHtml(sm.icon)} ${escapeHtml(sm.label)}</option>`).join("")}
                        </select>
                    </div>
                </div>

                <!-- 7-Day Schedule Columns (Matching Project Lists Glass Styling) -->
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2.5 items-stretch">
                    ${schedWeekDays.map((wd) => {
                        const blocks = blocksForDay(wd, filteredAll);
                        const dMins = dayMinutes[wd.iso] || 0;
                        const dayFillPct = Math.min(100, Math.round((dMins / Math.max(60, dailyGoalMins)) * 100));
                        const dayAccent = wd.isToday ? "#14b8a6" : (dMins > 0 ? "#818cf8" : "#94a3b8");

                        return `
                            <div
                                class="wk-sched-day-col rounded-3xl p-2.5 space-y-2.5 min-h-[225px] h-full flex flex-col ${wd.isToday ? "is-today" : ""}"
                                data-sched-drop-iso="${wd.iso}"
                                data-sched-drop-day="${wd.fullDay}"
                                style="border-top: 4px solid ${dayAccent};"
                            >
                                <div class="space-y-1.5 pb-1.5 border-b app-border px-0.5">
                                    <div class="flex items-center justify-between gap-1">
                                        <span class="font-display text-xs font-extrabold tracking-tight ${wd.isToday ? "text-teal-600 dark:text-teal-300" : ""}">${wd.shortLabel} ${wd.dayNum}${wd.isToday ? " ●" : ""}</span>
                                        <span class="text-[10px] font-mono font-extrabold px-2 py-0.2 rounded-full ${dMins > 0 ? "app-pill" : "muted-text opacity-55"}">${dMins > 0 ? fmtDecimalHours(dMins) : "Open"}</span>
                                    </div>
                                    <div class="w-full h-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full transition-all" style="width:${dayFillPct}%; background: ${dayFillPct >= 100 ? "#f59e0b" : "linear-gradient(90deg, #14b8a6, #6366f1)"};"></div>
                                    </div>
                                </div>

                                <div class="space-y-2 flex-1">
                                    ${blocks.length === 0 ? `
                                        <button type="button" data-wk-quick-day-iso="${wd.iso}" data-wk-quick-day-name="${wd.fullDay}" class="w-full py-6 rounded-2xl border border-dashed app-border text-[11px] font-bold muted-text hover:text-current hover:border-teal-400 transition-all cursor-pointer">
                                            + Add ${wd.shortLabel}
                                        </button>
                                    ` : blocks.map((b) => renderScheduleBlockCard(b)).join("")}
                                </div>

                                ${blocks.length > 0 ? `
                                    <button type="button" data-wk-quick-day-iso="${wd.iso}" data-wk-quick-day-name="${wd.fullDay}" class="w-full py-1.5 rounded-xl text-[10.5px] font-bold muted-text hover:text-current hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer">
                                        + Add block
                                    </button>
                                ` : ""}
                            </div>
                        `;
                    }).join("")}
                </div>
            </section>

            <!-- UPCOMING DATED SESSIONS (SAME STUDIO CARDS & 2-COLUMN CLICK) -->
            <section class="surface-card rounded-3xl p-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="font-display font-bold text-base">🤝 Upcoming Dated Sessions, Site Visits &amp; Calls (${upcomingDated.length})</h2>
                        <p class="text-xs muted-text">Click any card to open its Agenda, Cover Studio, Live Activity &amp; Post-Session Wrap-Up.</p>
                    </div>
                    <button type="button" id="wk-add-meeting-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Single Dated Session</button>
                </div>

                ${upcomingDated.length === 0 ? `
                    <div class="subtle-card p-6 text-center text-xs muted-text">No upcoming dated sessions yet. Use <strong>+ Schedule Block</strong> above to schedule for This Week, Next Week, This Month, or a single date!</div>
                ` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        ${upcomingDated.slice(0, 9).map((m) => renderScheduleBlockCard(m, { showDatePill: true })).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// TAB 4 & 5: DEADLINES (PRIVATE OR TEAM-SHARED) + PRIVATE GOALS & GEAR
// ============================================================================

function renderDeadlinesTab(deadlines, allUserBoards = []) {
    const filtered = deadlines
        .filter((d) => workStore.showCompletedDeadlines || !d.completed)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="wk-show-completed" class="app-checkbox" ${workStore.showCompletedDeadlines ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
                <button type="button" id="wk-tab-add-deadline" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Add Work Deadline</button>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-8 text-center text-xs muted-text">No work deadlines here—private by default, or share specific ones with an invited board's team!</div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${filtered.map((item) => {
                        const daysLeft = getDaysFromToday(item.dueDate);
                        const isOverdue = !item.completed && daysLeft !== null && daysLeft < 0;
                        const person = getProfileById(item.profileId);
                        return `
                            <article data-work-card="${escapeHtml(item.id)}" class="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${item.completed ? "opacity-60" : ""} ${isOverdue ? "border-rose-500/70" : ""}">
                                <div>
                                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                                        <div class="flex flex-wrap items-center gap-1.5">
                                            <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-300">💼 ${escapeHtml(item.client || item.subject || "Work")}</span>
                                            ${resolveSharedBoardBadge(item, allUserBoards)}
                                        </div>
                                        ${item.dueDate ? `<span class="text-[11px] font-extrabold ${isOverdue ? "text-rose-500" : "muted-text"}">${item.completed ? "Done ✓" : isOverdue ? `Late ${Math.abs(daysLeft)}d` : daysLeft === 0 ? "Due TODAY" : formatDateShort(item.dueDate)}</span>` : ""}
                                    </div>
                                    <div class="flex items-start gap-2.5 mt-2.5">
                                        <input type="checkbox" class="app-checkbox mt-0.5 wk-toggle-cb flex-shrink-0" data-wk-id="${escapeHtml(item.id)}" ${item.completed ? "checked" : ""}>
                                        <div class="min-w-0 flex-1">
                                            <h3 class="font-display font-bold text-base break-words ${item.completed ? "line-through" : ""}">${escapeHtml(item.title)}</h3>
                                            ${person ? `<div class="text-[11px] muted-text mt-0.5">${renderMiniPerson(person)}</div>` : ""}
                                            ${item.notes ? `<p class="text-xs secondary-text mt-1 whitespace-pre-wrap">${escapeHtml(item.notes)}</p>` : ""}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex justify-end gap-1 pt-2 border-t app-border">
                                    <button type="button" class="wk-edit-deadline icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(item.id)}">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                                    <button type="button" class="wk-del-sw icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(item.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                </div>
                            </article>
                        `;
                    }).join("")}
                </div>
            `}
        </div>
    `;
}

function renderGoalsAndGearTab(workGoals, gearItems) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <h2 class="font-display font-bold text-base">🎯 Career &amp; Skill Goals</h2>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card muted-text">🔒 Private</span>
                    </div>
                    <button type="button" id="wk-add-goal-btn" class="btn-secondary px-3.5 py-1.5 rounded-full text-xs font-bold">+ Add Goal</button>
                </div>
                ${workGoals.length === 0 ? `<p class="text-xs muted-text">Track certifications, promotions, portfolio builds, or quarterly milestones—strictly private to your account.</p>` : `
                    <div class="space-y-2.5">
                        ${workGoals.map((g) => `
                            <div data-work-card="${escapeHtml(g.id)}" class="subtle-card p-3 space-y-2">
                                <div class="flex items-center justify-between gap-2">
                                    <p class="font-bold text-sm truncate">${escapeHtml(g.title)}</p>
                                    <div class="flex items-center gap-1.5">
                                        <span class="text-xs font-extrabold">${Number(g.progress) || 0}%</span>
                                        <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(g.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                                    </div>
                                </div>
                                <input type="range" min="0" max="100" step="5" value="${Number(g.progress) || 0}" class="wk-goal-slider w-full accent-teal-500" data-wk-id="${escapeHtml(g.id)}">
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>

            <section class="surface-card rounded-3xl p-5 space-y-3">
                <div class="flex items-center gap-2">
                    <h2 class="font-display font-bold text-base">💻 Desk Gear, Tools &amp; Software</h2>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full subtle-card muted-text">🔒 Private</span>
                </div>
                <form id="wk-gear-form" class="flex gap-2">
                    <input name="title" required class="app-input flex-1 px-4 py-2 rounded-full text-xs" placeholder="Add tool or gear (e.g., Monitor Arm, CAD License)...">
                    <button type="submit" class="btn-primary px-4 rounded-full text-xs font-bold">Add</button>
                </form>
                ${gearItems.length === 0 ? `<p class="text-xs muted-text">Track office gear, software renewals, and work essentials—strictly private to your account.</p>` : `
                    <div class="space-y-2">
                        ${gearItems.map((g) => `
                            <div data-work-card="${escapeHtml(g.id)}" class="subtle-card px-3 py-2 flex items-center justify-between gap-2 text-xs ${g.completed ? "opacity-55" : ""}">
                                <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                    <input type="checkbox" class="app-checkbox wk-toggle-cb" data-wk-id="${escapeHtml(g.id)}" ${g.completed ? "checked" : ""}>
                                    <span class="font-semibold truncate ${g.completed ? "line-through" : ""}">${escapeHtml(g.title)}</span>
                                </label>
                                <button type="button" class="wk-del-sw icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-wk-id="${escapeHtml(g.id)}">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                            </div>
                        `).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}
