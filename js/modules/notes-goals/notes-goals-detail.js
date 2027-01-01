// ============================================================================
// NestKnot — Notes, Scrapbook Studio, Journal, Vault, Habits & Goals Views
// Detail Module: UI Renderers, Endless Clothesline & 3D/4D Card Physics
// Exports: renderScrapbookStudioTab, renderJournalGratitudeTab, renderVaultTab,
//          renderHabitsTab, renderGoalsListTab, bindClotheslineNaturalScroll,
//          bindScrapbook3DPhysics
// ============================================================================

import { TIMELINE_CATEGORIES } from "../../data-catalog.js";

import {
    state,
    getProfileById,
    getTodayISO,
    formatDateShort,
    escapeHtml
} from "../../state.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../../avatars.js";

import { safeHref } from "../work/work.js";

import {
    ngStore,
    NOTEBOOKS,
    GOAL_CATEGORIES,
    getNotesLabelsCatalog,
    getNoteChecklistItems,
    canEditOrDeleteNote,
    getTimelineCategoryMeta,
    resolvePolaroidPinClass,
    resolvePolaroidArtKind,
    resolvePolaroidFrameProps,
    resolveWashiTapeProps,
    renderPolaroidKawaiiArt,
    formatPolaroidShortDate,
    getLast7DaysISO,
    calculateHabitStreak,
    resolveHabitKwIcon,
    renderMiniPerson
} from "./notes-goals.js";

// ============================================================================
// SUBTAB 1: SCRAPBOOK STUDIO (ENDLESS CLOTHESLINE TIMELINE + WASHI-TAPE NOTES)
// ============================================================================

export function renderScrapbookStudioTab(allEvents, regularNotes, backdrop, highlightId = "") {
    const isRich = ngStore.notesCardDensity !== "compact";
    const allProfiles = state.profiles || [];
    const labelCatalog = getNotesLabelsCatalog();

    const effectivePerson = state.activeProfileId !== "all" && ngStore.timelinePersonFilter === "all"
        ? state.activeProfileId
        : ngStore.timelinePersonFilter;

    const personAndCatEvents = allEvents.filter((ev) => {
        if (highlightId && ev.id === highlightId) return true;
        if (effectivePerson !== "all" && ev.profileId !== effectivePerson && ev.profileId !== "all") return false;
        if (ngStore.timelineCatFilter !== "all" && ev.category !== ngStore.timelineCatFilter) return false;
        return true;
    });

    const years = Array.from(new Set(
        personAndCatEvents.map((e) => String(e.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y))
    )).sort((a, b) => ngStore.timelineSortOrder === "oldest" ? a.localeCompare(b) : b.localeCompare(a));

    if (ngStore.timelineYearFilter !== "all" && !years.includes(ngStore.timelineYearFilter)) {
        ngStore.timelineYearFilter = "all";
    }

    const filteredEvents = personAndCatEvents
        .filter((ev) => {
            if (highlightId && ev.id === highlightId) return true;
            if (ngStore.timelineYearFilter !== "all" && !String(ev.date || "").startsWith(ngStore.timelineYearFilter)) return false;
            return true;
        })
        .sort((a, b) => ngStore.timelineSortOrder === "oldest"
            ? (a.date || "").localeCompare(b.date || "")
            : (b.date || "").localeCompare(a.date || "")
        );

    const countByYear = {};
    filteredEvents.forEach((ev) => {
        const yr = String(ev.date || "").slice(0, 4);
        if (/^\d{4}$/.test(yr)) countByYear[yr] = (countByYear[yr] || 0) + 1;
    });

    const q = ngStore.noteSearchTerm.trim().toLowerCase();
    const filteredNotes = regularNotes.filter((n) => {
        if (ngStore.noteNotebookFilter !== "all" && (n.notebook || "General") !== ngStore.noteNotebookFilter) return false;
        if (q) {
            const clText = getNoteChecklistItems(n).map((c) => c.title).join(" ");
            if (!`${n.title || ""} ${n.content || ""} ${n.notebook || ""} ${clText}`.toLowerCase().includes(q)) return false;
        }
        return true;
    });

    const tilts = ["-3deg", "1.6deg", "-0.8deg", "-2.4deg", "2.6deg", "-1.6deg"];
    const sags = ["3px", "7px", "4px", "8px", "5px", "3px"];
    const tapeRots = ["-2deg", "1.8deg", "-1.2deg", "2.2deg"];

    let lastShownYear = "";
    const showYearMarkers = ngStore.timelineYearFilter === "all" && Object.keys(countByYear).length > 1;
    const trackItemsHtml = filteredEvents.map((ev, idx) => {
        const yr = String(ev.date || "").slice(0, 4);
        let markerHtml = "";
        if (showYearMarkers && /^\d{4}$/.test(yr) && yr !== lastShownYear) {
            lastShownYear = yr;
            const cnt = countByYear[yr] || 1;
            markerHtml = `
                <div class="tl-year-marker" data-year-anchor="${yr}">
                    <div class="tl-year-tag">
                        <span class="tl-year-tag-num">${yr}</span>
                        <span class="tl-year-tag-sub">${cnt} ${cnt === 1 ? "moment" : "moments"}</span>
                    </div>
                </div>
            `;
        }

        const pinCls = resolvePolaroidPinClass(ev, idx);
        const frameProps = resolvePolaroidFrameProps(ev);
        const tilt = tilts[idx % tilts.length];
        const sag = sags[idx % sags.length];
        const breezeDur = `${(4.6 + (idx % 4) * 0.65).toFixed(1)}s`;
        const breezeDelay = `${(-(idx * 0.7)).toFixed(1)}s`;
        const breezeDeg = idx % 2 === 0 ? "0.85deg" : "-0.85deg";
        const shortDt = formatPolaroidShortDate(ev.date);
        const artKind = resolvePolaroidArtKind(ev);
        const person = getProfileById(ev.profileId);
        const isCel = ev.source === "celebration" || ev.source === "family_birth" || Boolean(ev.birthProfileId);
        const itemLabels = (ev.labels || []).map((id) => labelCatalog.find((x) => x.id === id)).filter(Boolean);
        const clTotal = Array.isArray(ev.checklist) ? ev.checklist.length : 0;
        const clDone = clTotal > 0 ? ev.checklist.filter((c) => c.done).length : 0;
        const reflCount = Array.isArray(ev.reflections) ? ev.reflections.length : 0;

        return `
            ${markerHtml}
            <div
                data-tl-card="${escapeHtml(ev.id)}"
                class="tl-polaroid-item ${!isRich ? "is-compact" : ""}"
                style="--rope-sag: ${sag}; --breeze-dur: ${breezeDur}; --breeze-delay: ${breezeDelay}; --breeze-deg: ${breezeDeg};"
            >
                <span class="tl-clothespin ${pinCls}" style="--pin-tilt: ${idx % 2 === 0 ? "-3deg" : "3deg"};" aria-hidden="true"></span>
                <button
                    type="button"
                    data-tl-open-id="${escapeHtml(ev.id)}"
                    class="tl-polaroid-card ${frameProps.cls} ${isCel ? "is-celebration-pol" : ""}"
                    style="--pol-tilt: ${tilt}; ${frameProps.style}"
                    title="${escapeHtml(ev.title)} — ${escapeHtml(formatDateShort(ev.date))}"
                >
                    <div class="tl-polaroid-frame">
                        ${ev.imageUrl
                            ? `<img src="${escapeHtml(ev.imageUrl)}" alt="" loading="lazy" draggable="false">`
                            : renderPolaroidKawaiiArt(artKind)}
                        <span class="tl-polaroid-badge">${escapeHtml(yr || "Now")}</span>
                    </div>

                    <div class="mt-2 space-y-1 px-0.5">
                        <p class="text-[11.5px] font-extrabold leading-snug truncate">
                            ${escapeHtml(shortDt)} • ${escapeHtml(ev.title)}
                        </p>
                        ${isRich ? `
                            ${itemLabels.length > 0 ? `
                                <div class="flex flex-wrap gap-1 pt-0.5">
                                    ${itemLabels.slice(0, 2).map((lb) => `<span class="wk-label-pill !text-[8px] !px-1.5 !py-0.2" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                </div>
                            ` : ""}
                            <div class="flex items-center justify-between gap-1 text-[9.5px] font-bold muted-text">
                                <span class="truncate">${escapeHtml(ev.badgeLabel || getTimelineCategoryMeta(ev.category).label)}</span>
                                <div class="flex items-center gap-1 flex-shrink-0">
                                    ${clTotal > 0 ? `<span>☑️${clDone}/${clTotal}</span>` : ""}
                                    ${reflCount > 0 ? `<span>💌${reflCount}</span>` : ""}
                                    ${person ? renderAnimatedAvatar(person.avatar, { size: "xs", photoUrl: person.photoUrl || "", name: person.name, interactive: false, className: "!w-4 !h-4 flex-shrink-0" }) : ""}
                                </div>
                            </div>
                        ` : ""}
                    </div>
                </button>
            </div>
        `;
    }).join("");

    return `
        <div class="wk-board-canvas wk-bd-${escapeHtml(backdrop.id)} space-y-6">

            <!-- STUDIO TOP BAR: YEARS • CATEGORY • CHIBI FILTER • SORT • DENSITY • BACKDROP -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                    <div class="inline-flex items-center gap-1 p-1 rounded-full surface-card !rounded-full max-w-full overflow-x-auto">
                        <button type="button" data-tl-year-pill="all" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer flex-shrink-0 ${ngStore.timelineYearFilter === "all" ? "btn-primary" : "muted-text hover:text-current"}">All</button>
                        ${years.map((yr) => `
                            <button type="button" data-tl-year-pill="${yr}" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer flex-shrink-0 ${ngStore.timelineYearFilter === yr ? "btn-primary" : "muted-text hover:text-current"}">${yr}</button>
                        `).join("")}
                    </div>

                    <select id="tl-cat-filter" class="app-input px-3 py-1.5 rounded-full text-[11px] font-semibold">
                        <option value="all" ${ngStore.timelineCatFilter === "all" ? "selected" : ""}>✨ All Moments</option>
                        <option value="anniversary" ${ngStore.timelineCatFilter === "anniversary" ? "selected" : ""}>💍 Anniversaries</option>
                        <option value="birthday" ${ngStore.timelineCatFilter === "birthday" ? "selected" : ""}>🎂 Family Births</option>
                        ${TIMELINE_CATEGORIES.filter((c) => !["anniversary", "birthday"].includes(c.id)).map((c) => `
                            <option value="${c.id}" ${ngStore.timelineCatFilter === c.id ? "selected" : ""}>${c.icon || "✨"} ${escapeHtml(c.label)}</option>
                        `).join("")}
                    </select>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    ${allProfiles.length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1" title="Filter family timeline by person">
                            ${allProfiles.slice(0, 6).map((p) => {
                                const active = ngStore.timelinePersonFilter === p.id;
                                return `
                                    <button type="button" data-tl-person-pill="${escapeHtml(p.id)}" class="wk-member-filter-btn ${active ? "is-active" : "opacity-90 hover:opacity-100"}" title="Filter by ${escapeHtml(p.name)}">
                                        ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false, className: "!w-7 !h-7" })}
                                    </button>
                                `;
                            }).join("")}
                        </div>
                    ` : ""}

                    <select id="tl-sort-select" class="app-input px-3 py-1.5 rounded-full text-[11px] font-bold" title="Newest first shows recent moments on the left; Oldest first reads your family history chronologically">
                        <option value="newest" ${ngStore.timelineSortOrder === "newest" ? "selected" : ""}>⇅ Newest first</option>
                        <option value="oldest" ${ngStore.timelineSortOrder === "oldest" ? "selected" : ""}>⇅ Oldest first (Story)</option>
                    </select>

                    <div class="subtle-card p-1 rounded-full inline-flex items-center gap-1">
                        <button type="button" data-nt-density="rich" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${isRich ? "btn-primary" : "muted-text"}">✨ Rich</button>
                        <button type="button" data-nt-density="compact" class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${!isRich ? "btn-primary" : "muted-text"}">Compact</button>
                    </div>

                    <button type="button" id="notes-backdrop-btn" class="icon-btn w-8 h-8 rounded-full text-xs flex items-center justify-center" title="Scrapbook Backdrop Theme (14 Themes)">🎨</button>
                </div>
            </div>

            <!-- TOP STAGE: ENDLESS TWINE CLOTHESLINE FAMILY TIMELINE -->
            <section class="tl-clothesline-stage">
                ${filteredEvents.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center space-y-2.5 mx-1">
                        <div class="text-4xl">📸</div>
                        <h3 class="font-display font-extrabold text-base">Hang your first Family Timeline Polaroid!</h3>
                        <p class="text-xs muted-text max-w-md mx-auto">Add family birth dates in People, wedding/dating/home/pet anniversaries in Celebrations, or pin any favorite life memory right here.</p>
                        <div class="flex flex-wrap justify-center gap-2 pt-1">
                            <button type="button" id="tl-empty-add-mem" class="btn-primary px-4 py-2 rounded-full text-xs font-bold">+ Pin a Memory</button>
                            <button type="button" id="tl-empty-add-cel" class="btn-secondary px-4 py-2 rounded-full text-xs font-bold">💍 Add Anniversary</button>
                        </div>
                    </div>
                ` : `
                    <div id="tl-clothesline-viewport" class="tl-clothesline-viewport" title="Swipe, drag, or scroll horizontally through your family timeline">
                        <div class="tl-clothesline-track">
                            ${trackItemsHtml}
                        </div>
                    </div>
                `}
            </section>

            <!-- BOTTOM STAGE: STICKY-NOTE WASHI-TAPE QUICK NOTES & REMINDERS -->
            <section class="space-y-3.5 pt-2 border-t app-border">
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                    <div class="flex flex-wrap items-center gap-2.5">
                        <h2 class="font-display font-extrabold text-base sm:text-lg">Quick Notes &amp; Reminders</h2>
                        <input id="notes-search-inp" type="search" value="${escapeHtml(ngStore.noteSearchTerm)}" class="app-input px-3.5 py-1.5 rounded-full text-xs w-44 sm:w-56" placeholder="Search notes & checklists...">
                    </div>
                    <button type="button" id="washi-new-note-btn" class="btn-primary px-4 py-1.5 rounded-full text-xs font-extrabold">+ New Note</button>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" data-nb-filter="all" class="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${ngStore.noteNotebookFilter === "all" ? "btn-primary" : "btn-secondary"}">All (${regularNotes.length})</button>
                    ${NOTEBOOKS.slice(0, 7).map((nb) => `
                        <button type="button" data-nb-filter="${escapeHtml(nb)}" class="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${ngStore.noteNotebookFilter === nb ? "btn-primary" : "btn-secondary"}">${escapeHtml(nb)}</button>
                    `).join("")}
                </div>

                ${filteredNotes.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center space-y-2">
                        <p class="font-display font-bold text-sm">No pinned notes yet</p>
                        <p class="text-xs muted-text">Create a Washi-Tape Quick Note with custom paper colors, checkable routines, grocery ideas, or private reminders.</p>
                    </div>
                ` : `
                    <div class="nt-washi-grid">
                        ${filteredNotes.map((n, idx) => {
                            const washi = resolveWashiTapeProps(n, idx);
                            const checklist = getNoteChecklistItems(n);
                            const isPriv = n._storage === "private" || n.isPrivate;
                            const tapeRot = tapeRots[idx % tapeRots.length];
                            const canEdit = canEditOrDeleteNote(n);
                            const noteLabels = (n.labels || []).map((id) => labelCatalog.find((x) => x.id === id)).filter(Boolean);

                            return `
                                <article
                                    data-note-card="${escapeHtml(n.id)}"
                                    data-open-note-id="${escapeHtml(n.id)}"
                                    class="nt-washi-card ${washi.cardCls} ${!isRich ? "is-compact" : ""}"
                                    style="${washi.cardStyle}"
                                    title="Click to open Sticky-Note Studio"
                                >
                                    <span class="nt-washi-tape ${washi.tapePatCls}" style="--tape-rot: ${tapeRot};" aria-hidden="true"></span>

                                    <div class="space-y-2">
                                        <div class="flex items-start justify-between gap-1.5">
                                            <h3 class="font-display font-extrabold text-sm leading-snug break-words flex-1">
                                                ${n.pinned ? "📌 " : ""}${escapeHtml(n.title || "Quick Note")}
                                            </h3>
                                            ${isPriv ? `<span class="text-[10px] muted-text flex-shrink-0" title="Private">🔒</span>` : ""}
                                        </div>

                                        ${noteLabels.length > 0 && isRich ? `
                                            <div class="flex flex-wrap gap-1">
                                                ${noteLabels.slice(0, 3).map((lb) => `<span class="wk-label-pill !text-[8.5px] !px-1.5 !py-0.2" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</span>`).join("")}
                                            </div>
                                        ` : ""}

                                        ${n.imageUrl && isRich ? `<img src="${escapeHtml(n.imageUrl)}" alt="" class="w-full h-24 object-cover rounded-xl">` : ""}

                                        ${checklist.length > 0 ? `
                                            <div class="space-y-1">
                                                ${checklist.slice(0, isRich ? 5 : 3).map((ci) => `
                                                    <div class="nt-check-row ${ci.done ? "is-done" : ""}" data-note-cl-toggle="${escapeHtml(n.id)}" data-cl-id="${escapeHtml(ci.id)}">
                                                        <span class="nt-check-dot">${ci.done ? "✓" : ""}</span>
                                                        <span class="nt-check-text break-words flex-1">${escapeHtml(ci.title)}</span>
                                                    </div>
                                                `).join("")}
                                                ${checklist.length > (isRich ? 5 : 3) ? `<p class="text-[10px] font-bold muted-text pl-5">+${checklist.length - (isRich ? 5 : 3)} more...</p>` : ""}
                                            </div>
                                        ` : `
                                            <p class="text-xs secondary-text whitespace-pre-wrap ${isRich ? "line-clamp-4" : "line-clamp-2"} leading-relaxed">${escapeHtml(n.content || "")}</p>
                                        `}
                                    </div>

                                    <div class="flex items-center justify-between gap-1.5 pt-2 border-t app-border text-[10px] font-bold muted-text">
                                        <span class="truncate">${escapeHtml(n.notebook || "General")}</span>
                                        ${canEdit ? `
                                            <div class="flex items-center gap-0.5 flex-shrink-0">
                                                <button type="button" class="note-pin-btn icon-btn w-6 h-6 rounded-full text-[10px] flex items-center justify-center ${n.pinned ? "text-amber-500" : ""}" data-note-id="${escapeHtml(n.id)}" title="${n.pinned ? "Unpin from top & Home" : "Pin to top & Home"}">📌</button>
                                                <button type="button" class="note-del-btn icon-btn w-6 h-6 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(n.id)}" title="Delete note">
                                                    ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                                </button>
                                            </div>
                                        ` : ""}
                                    </div>
                                </article>
                            `;
                        }).join("")}
                    </div>
                `}
            </section>
        </div>
    `;
}

// ============================================================================
// SUBTAB 2: PERSONAL JOURNAL & DAILY GRATITUDE
// ============================================================================

export function renderJournalGratitudeTab(entries) {
    return `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section class="surface-card rounded-3xl p-5 lg:col-span-5 space-y-4">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("health", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-lg">Daily Gratitude &amp; Journal</h2>
                        <p class="text-xs muted-text">Capture today's highlights, reflections, or three things you're grateful for.</p>
                    </div>
                </div>

                <form id="quick-journal-form" class="space-y-3">
                    <div class="grid grid-cols-2 gap-2">
                        <select name="noteType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                            <option value="gratitude">Daily Gratitude</option>
                            <option value="journal">Personal Journal</option>
                        </select>
                        <input type="date" name="date" value="${getTodayISO()}" class="app-input px-3 py-2 rounded-2xl text-xs">
                    </div>
                    <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Headline or Mood (e.g., Grateful for sunny family walk)">
                    <textarea name="content" rows="4" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="1. Something that made me smile today...&#10;2. Someone I appreciate...&#10;3. A small win..."></textarea>
                    <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input type="checkbox" name="isPrivate" checked class="app-checkbox">
                        <span>🔒 Keep strictly private (only visible to me)</span>
                    </label>
                    <button type="submit" class="btn-primary w-full py-2.5 rounded-full text-sm">Save Entry</button>
                </form>
            </section>

            <section class="lg:col-span-7 space-y-3">
                <h3 class="font-display font-bold text-sm uppercase tracking-wider muted-text px-1">Past Reflections (${entries.length})</h3>
                ${entries.length === 0 ? `
                    <div class="surface-card rounded-3xl p-8 text-center text-xs muted-text">Your reflections and gratitude entries will appear here.</div>
                ` : entries.map((e) => {
                    const isGrat = e.noteType === "gratitude";
                    const isPriv = e._storage === "private" || e.isPrivate;
                    return `
                        <article data-note-card="${escapeHtml(e.id)}" class="surface-card rounded-2xl p-4 space-y-2 border-l-4 ${isGrat ? "border-amber-400" : "border-violet-400"}">
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full app-pill inline-flex items-center gap-1">
                                        ${renderKawaiiIcon(isGrat ? "sparkles" : "notes", { size: "xs", animate: false })}
                                        <span>${isGrat ? "Gratitude" : "Journal"} • ${isPriv ? "🔒 Private" : "Shared"}</span>
                                    </span>
                                    <h4 class="font-display font-bold text-base mt-1.5 break-words">${escapeHtml(e.title)}</h4>
                                </div>
                                <div class="flex items-center gap-1.5 flex-shrink-0">
                                    <span class="text-[11px] muted-text mr-1">${escapeHtml(formatDateShort(e.date || getTodayISO()))}</span>
                                    ${canEditOrDeleteNote(e) ? `
                                        <button type="button" class="journal-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(e.id)}" title="Edit entry">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="note-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(e.id)}" title="Delete entry">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    ` : ""}
                                </div>
                            </div>
                            <p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(e.content || "")}</p>
                        </article>
                    `;
                }).join("")}
            </section>
        </div>
    `;
}

// ============================================================================
// SUBTAB 3: DIGITAL DOCUMENT STORAGE & IMPORTANT INFO VAULT
// ============================================================================

export function renderVaultTab(vaultItems, canUseVault) {
    if (!canUseVault) {
        return `
            <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                <div class="flex justify-center">${renderKawaiiIcon("family", { size: "xl" })}</div>
                <h3 class="font-display font-bold text-lg">Important Information Vault Restricted</h3>
                <p class="text-xs muted-text">Shared vault documents are restricted for Child roles in backend security rules.</p>
            </div>
        `;
    }

    return `
        <div class="space-y-4">
            <div class="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                    ${renderKawaiiIcon("family", { size: "sm", animate: false })}
                    <div>
                        <h2 class="font-display font-bold text-base">Digital Document Storage &amp; Important Info Vault</h2>
                        <p class="text-xs muted-text">Store passport IDs, insurance policies, emergency contacts, Wi-Fi/gate codes, or cloud document links with masked viewing.</p>
                    </div>
                </div>
                <button type="button" id="vault-add-btn" class="btn-primary px-4 py-2 rounded-full text-xs">+ Add Vault Record</button>
            </div>

            ${vaultItems.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("family", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">Your vault is empty</h3>
                    <p class="text-xs muted-text">Private vault records are saved strictly to your personal Firestore path; shared vault records are admin-protected.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${vaultItems.map((v) => {
                        const isRevealed = ngStore.revealedVaultIds.has(v.id);
                        const isPriv = v._storage === "private" || v.isPrivate;
                        return `
                            <article data-note-card="${escapeHtml(v.id)}" class="surface-card rounded-2xl p-4 space-y-3 border-l-4 border-indigo-500">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full subtle-card">
                                            ${escapeHtml(v.notebook || "Document")} • ${isPriv ? "🔒 Personal Only" : "Admins & Creator"}
                                        </span>
                                        <h3 class="font-display font-bold text-base mt-1.5 break-words">${escapeHtml(v.title)}</h3>
                                    </div>
                                    ${canEditOrDeleteNote(v) ? `
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="vault-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(v.id)}" title="Edit vault record">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="note-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-note-id="${escapeHtml(v.id)}" title="Delete vault record">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    ` : ""}
                                </div>

                                <div class="subtle-card p-3 font-mono text-xs break-words whitespace-pre-wrap">
                                    ${isRevealed ? escapeHtml(v.content || "") : "••••••••••••••••••••••••"}
                                </div>

                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex gap-1.5">
                                        <button type="button" class="vault-reveal-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-vault-id="${escapeHtml(v.id)}">
                                            ${isRevealed ? "Hide" : "Reveal"}
                                        </button>
                                        <button type="button" class="vault-copy-btn btn-secondary px-3 py-1 rounded-full text-xs font-bold" data-vault-id="${escapeHtml(v.id)}">Copy</button>
                                    </div>
                                    ${v.docUrl ? `<a href="${escapeHtml(safeHref(v.docUrl))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline">Open File ↗</a>` : ""}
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
// GOALS & HABITS TABS
// ============================================================================

export function renderHabitsTab(habits) {
    const last7 = getLast7DaysISO();
    const todayISO = getTodayISO();

    if (habits.length === 0) {
        return `
            <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                <div class="flex justify-center">${renderKawaiiIcon("sparkles", { size: "xl" })}</div>
                <h3 class="font-display font-bold text-lg">Start your first daily habit</h3>
                <p class="text-xs muted-text">Track water, 20-minute reading, stretching, family dinner, language practice, or bedtime routines.</p>
            </div>
        `;
    }

    return `
        <div class="surface-card rounded-3xl p-5 overflow-x-auto custom-scroll">
            <table class="w-full min-w-[650px] border-separate border-spacing-y-2">
                <thead>
                    <tr class="text-[11px] font-extrabold uppercase tracking-wider muted-text">
                        <th class="text-left pb-2 pl-2">Habit</th>
                        ${last7.map((d) => `
                            <th class="text-center pb-2 ${d.iso === todayISO ? "text-indigo-500" : ""}">
                                <div>${d.shortDay}</div>
                                <div class="text-[10px] font-semibold">${d.dayNum}</div>
                            </th>
                        `).join("")}
                        <th class="text-center pb-2">Streak</th>
                        <th class="text-right pb-2 pr-2">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${habits.map((h) => {
                        const doneSet = new Set(h.completedDates || []);
                        const streak = calculateHabitStreak(h.completedDates || []);
                        const person = getProfileById(h.profileId);
                        const kwIcon = resolveHabitKwIcon(h.icon);
                        return `
                            <tr data-habit-card="${escapeHtml(h.id)}" class="subtle-card">
                                <td class="py-3 pl-3 pr-2 rounded-l-2xl">
                                    <div class="flex items-center gap-2.5">
                                        <span class="w-9 h-9 rounded-2xl bg-white/50 dark:bg-white/10 inline-flex items-center justify-center flex-shrink-0">
                                            ${renderKawaiiIcon(kwIcon, { size: "sm", animate: false })}
                                        </span>
                                        <div class="min-w-0">
                                            <p class="font-bold text-sm truncate">${escapeHtml(h.title)}</p>
                                            <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                                <span>${escapeHtml(h.category || "Daily")}</span>
                                                ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                ${last7.map((d) => {
                                    const checked = doneSet.has(d.iso);
                                    return `
                                        <td class="text-center py-3">
                                            <button
                                                type="button"
                                                class="habit-cell-btn w-8 h-8 rounded-xl font-bold text-xs transition-all ${checked ? "btn-primary shadow-sm" : "btn-secondary"}"
                                                data-habit-id="${escapeHtml(h.id)}"
                                                data-habit-date="${d.iso}"
                                                title="${d.iso}"
                                            >
                                                ${checked ? "✓" : ""}
                                            </button>
                                        </td>
                                    `;
                                }).join("")}
                                <td class="text-center py-3">
                                    <span class="text-xs font-extrabold px-2.5 py-1 rounded-full app-pill">${streak}d</span>
                                </td>
                                <td class="text-right py-3 pr-3 rounded-r-2xl">
                                    <div class="inline-flex items-center gap-1">
                                        <button type="button" class="habit-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-habit-id="${escapeHtml(h.id)}" title="Edit habit">
                                            ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                        </button>
                                        <button type="button" class="habit-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-habit-id="${escapeHtml(h.id)}" title="Delete habit">
                                            ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join("")}
                </tbody>
            </table>
        </div>
    `;
}

export function renderGoalsListTab(goals) {
    const filtered = goals
        .filter((g) => ngStore.goalCategoryFilter === "all" || (g.category || "Personal") === ngStore.goalCategoryFilter)
        .filter((g) => ngStore.showCompletedGoals || !g.completed)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.targetDate || "9999").localeCompare(b.targetDate || "9999"));

    return `
        <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-gcat-filter="all" class="px-3 py-1.5 rounded-full text-xs font-bold ${ngStore.goalCategoryFilter === "all" ? "app-pill" : "btn-secondary"}">All</button>
                    ${GOAL_CATEGORIES.map((c) => `
                        <button type="button" data-gcat-filter="${c.id}" class="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${ngStore.goalCategoryFilter === c.id ? "app-pill" : "btn-secondary"}">
                            ${renderKawaiiIcon(c.kwIcon, { size: "xs", animate: false })}
                            <span>${c.id}</span>
                        </button>
                    `).join("")}
                </div>
                <label class="flex items-center gap-2 text-xs font-semibold muted-text cursor-pointer">
                    <input type="checkbox" id="goals-show-done-cb" class="app-checkbox" ${ngStore.showCompletedGoals ? "checked" : ""}>
                    <span>Show completed</span>
                </label>
            </div>

            ${filtered.length === 0 ? `
                <div class="surface-card rounded-3xl p-10 text-center space-y-2">
                    <div class="flex justify-center">${renderKawaiiIcon("goals", { size: "xl" })}</div>
                    <h3 class="font-display font-bold text-lg">No goals in this view</h3>
                    <p class="text-xs muted-text">Add fitness goals, reading goals, savings targets, or family milestones.</p>
                </div>
            ` : `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${filtered.map((g) => {
                        const prog = Number(g.progress) || 0;
                        const person = getProfileById(g.profileId);
                        const steps = Array.isArray(g.milestones) ? g.milestones : [];
                        const catMeta = GOAL_CATEGORIES.find((c) => c.id === g.category) || GOAL_CATEGORIES[0];

                        return `
                            <article data-goal-card="${escapeHtml(g.id)}" class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4 ${g.completed ? "border-emerald-400/60" : ""}">
                                <div class="space-y-3">
                                    <div class="flex items-start justify-between gap-2">
                                        <div class="min-w-0">
                                            <span class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${g.completed ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" : "app-pill"}">
                                                ${renderKawaiiIcon(g.completed ? "sparkles" : catMeta.kwIcon, { size: "xs", animate: false })}
                                                <span>${g.completed ? "Achieved" : catMeta.id}</span>
                                            </span>
                                            <h3 class="font-display font-bold text-lg mt-1.5 break-words">${escapeHtml(g.title)}</h3>
                                            <div class="flex items-center flex-wrap gap-1.5 text-[11px] muted-text mt-0.5">
                                                <span>${g.targetDate ? `Target: ${escapeHtml(formatDateShort(g.targetDate))}` : "Flexible timeline"}</span>
                                                ${person ? `<span>•</span>${renderMiniPerson(person)}` : ""}
                                            </div>
                                        </div>
                                        <div class="flex items-center gap-1 flex-shrink-0">
                                            <button type="button" class="goal-edit-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-goal-id="${escapeHtml(g.id)}" title="Edit goal">
                                                ${renderKawaiiIcon("edit", { size: "xs", animate: false })}
                                            </button>
                                            <button type="button" class="goal-del-btn icon-btn w-7 h-7 rounded-full flex items-center justify-center" data-goal-id="${escapeHtml(g.id)}" title="Delete goal">
                                                ${renderKawaiiIcon("delete", { size: "xs", animate: false })}
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <div class="flex justify-between text-xs font-bold mb-1">
                                            <span>Progress</span>
                                            <span class="accent-gradient-text">${prog}%</span>
                                        </div>
                                        <input type="range" min="0" max="100" step="5" value="${prog}" class="goal-prog-slider w-full accent-amber-500" data-goal-id="${escapeHtml(g.id)}">
                                    </div>

                                    ${steps.length > 0 ? `
                                        <div class="space-y-1.5 pt-2 border-t app-border">
                                            <p class="text-[11px] font-bold muted-text">Milestones:</p>
                                            ${steps.map((st, idx) => `
                                                <label class="flex items-center gap-2 text-xs cursor-pointer">
                                                    <input type="checkbox" class="app-checkbox goal-step-cb" data-goal-id="${escapeHtml(g.id)}" data-step-idx="${idx}" ${st.done ? "checked" : ""}>
                                                    <span class="${st.done ? "line-through muted-text" : "font-medium"}">${escapeHtml(st.title)}</span>
                                                </label>
                                            `).join("")}
                                        </div>
                                    ` : ""}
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
// SMOOTH DESKTOP DRAG / WHEEL SCROLL & 3D/4D PENDULUM + STICKY-NOTE PHYSICS
// ============================================================================

export function bindClotheslineNaturalScroll(viewport) {
    if (!viewport) return null;

    let isPointerDown = false;
    let isDragging = false;
    let startX = 0;
    let startScrollLeft = 0;
    let suppressClickUntil = 0;

    const onMouseDown = (e) => {
        if (e.button !== 0) return;
        isPointerDown = true;
        isDragging = false;
        startX = e.pageX;
        startScrollLeft = viewport.scrollLeft;
    };

    const onMouseMove = (e) => {
        if (!isPointerDown) return;
        const dx = e.pageX - startX;
        if (!isDragging && Math.abs(dx) > 6) {
            isDragging = true;
            viewport.classList.add("is-dragging");
        }
        if (isDragging) {
            e.preventDefault();
            viewport.scrollLeft = startScrollLeft - dx * 1.15;
        }
    };

    const stopDrag = () => {
        if (isDragging) suppressClickUntil = Date.now() + 260;
        isPointerDown = false;
        isDragging = false;
        viewport.classList.remove("is-dragging");
    };

    viewport.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopDrag);
    viewport.addEventListener("mouseleave", stopDrag);

    viewport.addEventListener("click", (e) => {
        if (Date.now() < suppressClickUntil) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    viewport.addEventListener("wheel", (e) => {
        if (viewport.scrollWidth <= viewport.clientWidth + 4) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            const atLeft = viewport.scrollLeft <= 0 && e.deltaY < 0;
            const atRight = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2 && e.deltaY > 0;
            if (!atLeft && !atRight) {
                e.preventDefault();
                viewport.scrollLeft += e.deltaY;
            }
        }
    }, { passive: false });

    return () => {
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", stopDrag);
    };
}

export function bindScrapbook3DPhysics(container) {
    if (!container) return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    // 1. Hanging Polaroid: Directional Brush Swing + Live 4D Specular Tilt
    container.querySelectorAll(".tl-polaroid-card").forEach((card) => {
        let tiltDelayTimer = null;

        card.addEventListener("pointerenter", (e) => {
            const rect = card.getBoundingClientRect();
            const enteredFromLeft = (e.clientX - rect.left) < rect.width / 2;
            card.style.setProperty("--swing-dir", enteredFromLeft ? "1" : "-1");
            clearTimeout(tiltDelayTimer);
            tiltDelayTimer = setTimeout(() => {
                if (card.matches(":hover")) card.classList.add("is-tilting");
            }, 340);
        });

        card.addEventListener("pointermove", (e) => {
            const rect = card.getBoundingClientRect();
            const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
            const rx = ((0.5 - py) * 11).toFixed(2);
            const ry = ((px - 0.5) * 13).toFixed(2);
            const sx = ((0.5 - px) * 16).toFixed(1);
            const sy = (22 + (0.5 - py) * 10).toFixed(1);

            card.style.setProperty("--pol-rx", `${rx}deg`);
            card.style.setProperty("--pol-ry", `${ry}deg`);
            card.style.setProperty("--pol-sx", `${sx}px`);
            card.style.setProperty("--pol-sy", `${sy}px`);
            card.style.setProperty("--pol-gx", `${Math.round(px * 100)}%`);
            card.style.setProperty("--pol-gy", `${Math.round(py * 100)}%`);
        });

        card.addEventListener("pointerleave", () => {
            clearTimeout(tiltDelayTimer);
            card.classList.remove("is-tilting");
            card.style.removeProperty("--pol-rx");
            card.style.removeProperty("--pol-ry");
            card.style.removeProperty("--pol-sx");
            card.style.removeProperty("--pol-sy");
        });
    });

    // 2. Washi-Tape Sticky Notes: Top-Anchored Paper Lift & Angle Tilt
    container.querySelectorAll(".nt-washi-card").forEach((card) => {
        let liftTimer = null;

        card.addEventListener("pointerenter", () => {
            clearTimeout(liftTimer);
            liftTimer = setTimeout(() => {
                if (card.matches(":hover")) card.classList.add("is-tilting");
            }, 260);
        });

        card.addEventListener("pointermove", (e) => {
            if (!card.classList.contains("is-tilting")) return;
            const rect = card.getBoundingClientRect();
            const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
            const rx = (2.5 + py * 6.5).toFixed(2);
            const ry = ((px - 0.5) * 7.5).toFixed(2);
            card.style.setProperty("--nt-rx", `${rx}deg`);
            card.style.setProperty("--nt-ry", `${ry}deg`);
        });

        card.addEventListener("pointerleave", () => {
            clearTimeout(liftTimer);
            card.classList.remove("is-tilting");
            card.style.removeProperty("--nt-rx");
            card.style.removeProperty("--nt-ry");
        });
    });
}
