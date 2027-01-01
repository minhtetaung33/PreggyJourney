// ============================================================================
// NestKnot — Notes, Memory Studio, Sticky-Note Studio & Goals Modals
// Creator Module: Project-Style Family Memory Studio • Sticky-Note Paper Colors
// Exports: openNotesBackdropModal, openMemoryStudioModal, openNoteStudioModal,
//          openNoteEditorModal, openJournalEditorModal, openTimelineModal,
//          openHabitModal, openGoalModal
// ============================================================================

import {
    householdCol,
    householdDocRef,
    addDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "../../firebase.js";

import { TIMELINE_CATEGORIES } from "../../data-catalog.js";

import {
    state,
    saveUserPrefs,
    getProfileById,
    getTodayISO,
    formatDateShort,
    escapeHtml,
    isAdultOrCaregiver
} from "../../state.js";

import {
    openModal,
    closeModal,
    confirmDeleteModal,
    renderProfileSelectOptions,
    showToast,
    createSparkleAnimation
} from "../../ui-core.js";

import {
    renderAnimatedAvatar,
    renderKawaiiIcon
} from "../../avatars.js";

import {
    COLOR_SWATCHES,
    BOARD_BACKDROPS,
    CARD_COVER_PRESETS,
    CARD_COVER_PATTERNS,
    normalizeBackdropId,
    safeHref
} from "../work/work.js";

import { openCelebrationStudioModal } from "../celebrations.js";

import {
    ngStore,
    NOTE_COLORS,
    PAPER_COLORS,
    TAPE_PATTERNS,
    PAPER_STYLES,
    POLAROID_FRAME_STYLES,
    CLOTHESPIN_COLORS,
    POLAROID_ART_GALLERY,
    NOTEBOOKS,
    GOAL_CATEGORIES,
    HABIT_KW_ICONS,
    resolveHabitKwIcon,
    renderMiniPerson,
    getCurrentActor,
    getNotesLabelsCatalog,
    saveNotesLabelsCatalog,
    normalizeItemLinks,
    normalizeItemChecklist,
    getNoteChecklistItems,
    compressImageFileToDataUrl,
    renderPolaroidKawaiiArt,
    bindTimelineArtImages,
    getNoteColRef,
    getNoteDocRef,
    canEditOrDeleteNote,
    getTimelineCategoryMeta,
    resolvePolaroidArtKind,
    resolvePolaroidFrameProps,
    resolveWashiTapeProps,
    ensureTimelineMemoryPersisted
} from "./notes-goals.js";

// ============================================================================
// BACKDROP PICKER MODAL (SHARED 14 LUMINOUS STUDIO BACKDROPS)
// ============================================================================

export function openNotesBackdropModal(currentBackdrop, onSaved = null) {
    let picked = normalizeBackdropId(currentBackdrop || "cotton_candy");
    openModal("🎨 Notes & Scrapbook Backdrop Theme", `
        <div class="space-y-4">
            <p class="text-xs muted-text">Pick any of the 14 Luminous Studio backdrops for your Notes &amp; Life Timeline canvas.</p>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto custom-scroll pr-1">
                ${BOARD_BACKDROPS.map((bd) => `
                    <button type="button" data-nt-bd-pick="${bd.id}" class="p-2 rounded-2xl border text-left transition-all cursor-pointer ${picked === bd.id ? "ring-2 ring-teal-400 border-transparent" : "app-border"}">
                        <div class="h-10 rounded-xl mb-1.5 shadow-inner" style="background:${bd.preview};"></div>
                        <span class="text-[11px] font-extrabold block truncate">${escapeHtml(bd.label)}</span>
                        <span class="text-[9.5px] muted-text block truncate">${escapeHtml(bd.desc)}</span>
                    </button>
                `).join("")}
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="nt-bd-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="button" id="nt-bd-save" class="btn-primary flex-1 py-2.5 rounded-full text-sm font-bold">Apply Theme</button>
            </div>
        </div>
    `, {
        maxWidth: "max-w-xl",
        onMount: (bodyEl) => {
            bodyEl.querySelectorAll("[data-nt-bd-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    picked = btn.dataset.ntBdPick;
                    bodyEl.querySelectorAll("[data-nt-bd-pick]").forEach((x) => {
                        x.classList.toggle("ring-2", x.dataset.ntBdPick === picked);
                        x.classList.toggle("ring-teal-400", x.dataset.ntBdPick === picked);
                    });
                });
            });
            bodyEl.querySelector("#nt-bd-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#nt-bd-save")?.addEventListener("click", async () => {
                ngStore.notesBackdrop = picked;
                await saveUserPrefs({ notesBackdrop: picked });
                closeModal();
                showToast("Scrapbook Studio theme updated!", "success");
                if (typeof onSaved === "function") onSaved();
            });
        }
    });
}

// ============================================================================
// SHARED LABELS DRAWER RENDERER (USED BY BOTH MEMORY & NOTE STUDIOS)
// ============================================================================

function renderStudioLabelsDrawer({ allLabels, activeIds, editingLabelId, editingLabelColor, newLabelColor }) {
    const safeEditHex = /^#[0-9a-f]{6}$/i.test(editingLabelColor) ? editingLabelColor : "#6366f1";
    const safeNewHex = /^#[0-9a-f]{6}$/i.test(newLabelColor) ? newLabelColor : "#ec4899";

    return `
        <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
            <div class="flex items-center justify-between">
                <span class="text-xs font-extrabold">🏷️ Labels (20 Colors + Custom Wheel)</span>
                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
            </div>
            <div class="space-y-1.5 max-h-48 overflow-y-auto custom-scroll pr-0.5">
                ${allLabels.map((lb) => {
                    const on = activeIds.includes(lb.id);
                    if (editingLabelId === lb.id) {
                        return `
                            <div class="p-2.5 rounded-xl bg-white/60 dark:bg-black/30 border border-teal-400/50 space-y-2">
                                <div class="flex gap-1.5">
                                    <input id="st-edit-lbl-name" value="${escapeHtml(lb.label)}" class="app-input flex-1 px-2.5 py-1 rounded-lg text-xs font-bold">
                                    <button type="button" id="st-edit-lbl-save" class="btn-primary px-3 py-1 rounded-lg text-[11px] font-bold">Save</button>
                                    <button type="button" id="st-edit-lbl-cancel" class="btn-secondary px-2 py-1 rounded-lg text-[11px]">✕</button>
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-st-edit-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${editingLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                                    <label class="wk-color-wheel-wrap"><input type="color" id="st-edit-lbl-wheel" value="${escapeHtml(safeEditHex)}"><span>Custom</span></label>
                                </div>
                            </div>
                        `;
                    }
                    return `
                        <div class="flex items-center gap-1.5">
                            <button type="button" data-st-toggle-label="${escapeHtml(lb.id)}" class="flex-1 text-left px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center justify-between cursor-pointer ${on ? "ring-2 ring-white/90" : "opacity-80 hover:opacity-100"}" style="background:${escapeHtml(lb.color)};">
                                <span>${escapeHtml(lb.label)}</span>
                                <span>${on ? "✓" : ""}</span>
                            </button>
                            <button type="button" class="st-start-edit-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}" title="Edit label">${renderKawaiiIcon("edit", { size: "xs", animate: false })}</button>
                            <button type="button" class="st-delete-lbl icon-btn w-7 h-7 rounded-lg flex items-center justify-center" data-lbl-id="${escapeHtml(lb.id)}" title="Delete label">${renderKawaiiIcon("delete", { size: "xs", animate: false })}</button>
                        </div>
                    `;
                }).join("")}
            </div>
            <div class="pt-2 border-t app-border space-y-2">
                <div class="flex gap-1.5">
                    <input id="st-new-label-name" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Create new label...">
                    <button type="button" id="st-create-label-btn" class="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold">+ Create</button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${COLOR_SWATCHES.map((hex) => `<button type="button" data-st-new-lbl-color="${hex}" class="w-4 h-4 rounded-full border ${newLabelColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>`).join("")}
                    <label class="wk-color-wheel-wrap"><input type="color" id="st-new-lbl-wheel" value="${escapeHtml(safeNewHex)}"><span>Custom</span></label>
                </div>
            </div>
        </div>
    `;
}

// ============================================================================
// 2-COLUMN PROJECT-STYLE FAMILY MEMORY STUDIO (COVER HERO + FULL DESIGN)
// ============================================================================

export function openMemoryStudioModal(evObj, onSaved = null) {
    if (!evObj) return;
    if (evObj.source === "celebration" && evObj.celebration) {
        openCelebrationStudioModal(evObj.celebration, { onSaved });
        return;
    }

    let liveMem = {
        ...evObj,
        pinColor: evObj.pinColor || "wood",
        frameStyle: evObj.frameStyle || "classic",
        coverColor: evObj.coverColor || "",
        coverPattern: evObj.coverPattern || "none",
        artKind: resolvePolaroidArtKind(evObj),
        labels: Array.isArray(evObj.labels) ? [...evObj.labels] : [],
        checklist: normalizeItemChecklist(evObj),
        links: normalizeItemLinks(evObj),
        reflections: Array.isArray(evObj.reflections) ? evObj.reflections.map((r) => ({ ...r })) : []
    };

    let openPanel = ""; // "" | "cover" | "photo" | "details" | "person" | "labels" | "checklist" | "link"
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";
    let newLabelColor = "#ec4899";

    const persistMem = async () => {
        if (!state.householdId) return;
        const wasAuto = liveMem.source !== "timeline";
        liveMem = await ensureTimelineMemoryPersisted(liveMem);
        if (wasAuto) {
            if (typeof onSaved === "function") onSaved();
            return;
        }
        await updateDoc(householdDocRef(state.householdId, "timeline", liveMem.id), {
            title: liveMem.title,
            date: liveMem.date,
            category: liveMem.category,
            profileId: liveMem.profileId,
            birthProfileId: liveMem.birthProfileId || "",
            imageUrl: liveMem.imageUrl || "",
            artKind: liveMem.artKind || "",
            description: liveMem.description || "",
            pinColor: liveMem.pinColor || "wood",
            frameStyle: liveMem.frameStyle || "classic",
            coverColor: liveMem.coverColor || "",
            coverPattern: liveMem.coverPattern || "none",
            labels: liveMem.labels || [],
            checklist: liveMem.checklist || [],
            links: liveMem.links || [],
            reflections: liveMem.reflections,
            updatedAt: serverTimestamp()
        });
        if (typeof onSaved === "function") onSaved();
    };

    const renderStudio = (bodyEl) => {
        const allLabels = getNotesLabelsCatalog();
        const activeLabels = liveMem.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const frameProps = resolvePolaroidFrameProps(liveMem);
        const person = getProfileById(liveMem.profileId);
        const pinObj = CLOTHESPIN_COLORS.find((p) => p.id === liveMem.pinColor) || CLOTHESPIN_COLORS[0];
        const customHex = /^#[0-9a-f]{6}$/i.test(liveMem.coverColor) ? liveMem.coverColor : "#ec4899";
        const clTotal = liveMem.checklist.length;
        const clDone = liveMem.checklist.filter((c) => c.done).length;
        const clPct = clTotal > 0 ? Math.round((clDone / clTotal) * 100) : 0;
        const hasBirthdayLink = Boolean(liveMem.celebration);
        const rerender = () => renderStudio(bodyEl);

        bodyEl.innerHTML = `
            <div class="space-y-4">
                <!-- Project-Style Top Cover Studio Hero -->
                <div class="wk-cd-cover-hero ${frameProps.patCls} -mx-1 -mt-1" style="background:${escapeHtml(frameProps.heroCss)};">
                    <span class="wk-session-countdown-pill">
                        📸 ${escapeHtml(liveMem.badgeLabel || getTimelineCategoryMeta(liveMem.category).label)} • ${escapeHtml(String(liveMem.date || "").slice(0, 4) || "Now")}
                    </span>
                    <button type="button" data-ms-panel="cover" class="px-2.5 py-1 rounded-full bg-black/30 hover:bg-black/45 text-white text-[10px] font-extrabold backdrop-blur-sm cursor-pointer">
                        🎨 Edit Cover
                    </button>
                </div>

                <!-- Top Studio Utility Bar -->
                <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b app-border">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold subtle-card">
                            📅 ${escapeHtml(formatDateShort(liveMem.date))}
                        </span>
                        <button type="button" data-ms-panel="cover" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "cover" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">
                            🎨 Cover &amp; Frame
                        </button>
                        <button type="button" data-ms-panel="photo" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "photo" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">
                            🖼️ Photo / 3D Scene
                        </button>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${hasBirthdayLink ? `
                            <button type="button" id="ms-open-bday-studio" class="btn-primary px-3.5 py-1.5 rounded-full text-[11px] font-extrabold">
                                ✨ Open Birthday Studio →
                            </button>
                        ` : ""}
                        ${liveMem.source === "timeline" ? `
                            <button type="button" id="ms-del-btn" class="btn-danger px-2.5 py-1.5 rounded-full text-[11px] font-bold" title="Delete memory">🗑</button>
                        ` : ""}
                    </div>
                </div>

                <!-- DRAWER: PROJECT-STYLE COVER STUDIO, FRAME STYLE & CLOTHESPIN -->
                ${openPanel === "cover" ? `
                    <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-extrabold">🎨 Memory Cover, Frame &amp; Clothespin Studio</span>
                            <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                        </div>

                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">16 Luminous Gradients</p>
                            <div class="grid grid-cols-4 sm:grid-cols-9 gap-1.5">
                                <button type="button" data-ms-cover="" class="h-8 rounded-xl border text-[10px] font-bold btn-secondary ${!liveMem.coverColor ? "ring-2 ring-teal-400" : ""}">Auto</button>
                                ${CARD_COVER_PRESETS.map((cp) => `
                                    <button type="button" data-ms-cover="${cp.id}" title="${escapeHtml(cp.label)}" class="h-8 rounded-xl border-2 cursor-pointer transition-transform hover:scale-105 ${liveMem.coverColor === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}" style="background:${cp.css};"></button>
                                `).join("")}
                            </div>
                        </div>

                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">20 Solid Colors &amp; Custom Wheel</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${COLOR_SWATCHES.map((hex) => `
                                    <button type="button" data-ms-cover="${hex}" class="w-5 h-5 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${liveMem.coverColor === hex ? "border-white ring-2 ring-teal-400 scale-110" : "border-white/40"}" style="background:${hex};"></button>
                                `).join("")}
                                <label class="wk-color-wheel-wrap"><input type="color" id="ms-custom-cover" value="${escapeHtml(customHex)}"><span>Custom</span></label>
                            </div>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Polaroid Frame Style</p>
                                <div class="flex flex-wrap gap-1">
                                    ${POLAROID_FRAME_STYLES.map((fs) => `
                                        <button type="button" data-ms-frame="${fs.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveMem.frameStyle === fs.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(fs.label)}</button>
                                    `).join("")}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">8 Pattern Overlays</p>
                                <div class="flex flex-wrap gap-1">
                                    ${CARD_COVER_PATTERNS.map((pat) => `
                                        <button type="button" data-ms-pattern="${pat.id}" class="px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${liveMem.coverPattern === pat.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(pat.label)}</button>
                                    `).join("")}
                                </div>
                            </div>
                        </div>

                        <div class="space-y-1 pt-2 border-t app-border">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Clothespin Color</p>
                            <div class="flex flex-wrap items-center gap-1.5">
                                ${CLOTHESPIN_COLORS.map((p) => `
                                    <button type="button" data-ms-pin="${p.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${liveMem.pinColor === p.id ? "btn-primary" : "btn-secondary"}">
                                        <span class="w-3 h-3 rounded-full border border-white/60" style="background:${p.dot};"></span>
                                        <span>${p.label}</span>
                                    </button>
                                `).join("")}
                            </div>
                        </div>
                    </div>
                ` : ""}

                <!-- 2-Column Studio Body -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <!-- Left Column (7 cols) -->
                    <div class="lg:col-span-7 space-y-4">
                        <input id="ms-title-inp" value="${escapeHtml(liveMem.title || "")}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 w-full outline-none" placeholder="Memory title...">

                        <!-- Project-Style Quick-Action Strip -->
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-ms-panel="details" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "details" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">📋 Story &amp; Date</button>
                            <button type="button" data-ms-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-ms-panel="person" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "person" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">👥 Person</button>
                            <button type="button" data-ms-panel="checklist" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "checklist" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">☑️ Checklist</button>
                            <button type="button" data-ms-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 URL Link</button>
                        </div>

                        <!-- Meta Chips Row -->
                        <div class="flex flex-wrap items-center gap-2 text-xs">
                            ${activeLabels.map((lb) => `<button type="button" data-ms-panel="labels" class="wk-label-pill !text-[10px] !py-0.5 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                            <button type="button" data-ms-panel="person" class="subtle-card pl-1.5 pr-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                ${person ? renderMiniPerson(person) : `<span>🏡 Whole Family</span>`}
                            </button>
                            <button type="button" data-ms-panel="cover" class="subtle-card px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                <span class="w-2.5 h-2.5 rounded-full" style="background:${pinObj.dot};"></span>
                                <span>${escapeHtml(pinObj.label)} Pin</span>
                            </button>
                        </div>

                        <!-- Live Polaroid Visual Preview -->
                        <div class="rounded-2xl p-3 border app-border ${frameProps.cls}" style="${frameProps.style}">
                            <div class="tl-polaroid-frame !aspect-[16/9]">
                                ${liveMem.imageUrl
                                    ? `<img src="${escapeHtml(liveMem.imageUrl)}" alt="" class="w-full h-full object-cover">`
                                    : renderPolaroidKawaiiArt(liveMem.artKind)}
                                <span class="tl-polaroid-badge">${escapeHtml(String(liveMem.date || "").slice(0, 4) || "Now")}</span>
                            </div>
                        </div>

                        <!-- DRAWER: PHOTO UPLOAD, URL OR 9-SCENE 3D DIORAMA ART GALLERY -->
                        ${openPanel === "photo" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🖼️ Polaroid Photo or 3D Diorama Scene</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>

                                <div class="flex flex-wrap items-center gap-2">
                                    <label class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                                        <span>📷 Choose Photo (Phone / PC)</span>
                                        <input type="file" id="ms-photo-upload" accept="image/*" class="hidden">
                                    </label>
                                    ${liveMem.imageUrl ? `<button type="button" id="ms-clear-photo" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Use Diorama Scene</button>` : ""}
                                </div>

                                <form id="ms-photo-url-form" class="flex gap-1.5">
                                    <input name="imageUrl" type="text" value="${escapeHtml(liveMem.imageUrl.startsWith("data:") ? "" : liveMem.imageUrl)}" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Or paste image URL (https://...) or ./assets/timeline/...">
                                    <button type="submit" class="btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-bold">Apply</button>
                                </form>

                                <div class="space-y-1.5 pt-1 border-t app-border">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">9 Storybook 3D Diorama Scenes (1-Click)</p>
                                    <div class="grid grid-cols-3 gap-1.5">
                                        ${POLAROID_ART_GALLERY.map((art) => {
                                            const on = !liveMem.imageUrl && liveMem.artKind === art.id;
                                            return `
                                                <button type="button" data-ms-art="${art.id}" class="p-1.5 rounded-xl border text-left transition-all cursor-pointer ${on ? "ring-2 ring-teal-400 border-transparent bg-teal-500/10" : "subtle-card hover:brightness-105"}">
                                                    <div class="h-14 rounded-lg overflow-hidden mb-1">${renderPolaroidKawaiiArt(art.id)}</div>
                                                    <span class="text-[10px] font-bold block truncate">${art.icon} ${escapeHtml(art.label)}</span>
                                                </button>
                                            `;
                                        }).join("")}
                                    </div>
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: STORY & DATE -->
                        ${openPanel === "details" ? `
                            <form id="ms-edit-form" class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">📋 Edit Story, Category &amp; Date</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <div class="grid grid-cols-2 gap-2">
                                    <select name="category" class="app-input px-2.5 py-1.5 rounded-xl text-xs font-semibold">
                                        ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}" ${liveMem.category === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("")}
                                    </select>
                                    <input type="date" name="date" required value="${escapeHtml(liveMem.date || getTodayISO())}" class="app-input px-2.5 py-1.5 rounded-xl text-xs">
                                </div>
                                <textarea name="description" rows="3" class="app-input w-full px-3 py-2 rounded-xl text-xs" placeholder="Tell the story behind this memory...">${escapeHtml(liveMem.description || "")}</textarea>
                                <div class="flex justify-end gap-2">
                                    <button type="button" data-st-close-panel class="btn-secondary px-3 py-1 rounded-full text-[11px] font-bold">Cancel</button>
                                    <button type="submit" class="btn-primary px-4 py-1 rounded-full text-[11px] font-bold">Save Story</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- DRAWER: PERSON PICKER -->
                        ${openPanel === "person" ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">👥 Who Is This Memory For?</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    <button type="button" data-ms-person="all" class="px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${liveMem.profileId === "all" ? "btn-primary" : "btn-secondary"}">🏡 Whole Family</button>
                                    ${(state.profiles || []).map((p) => `
                                        <button type="button" data-ms-person="${escapeHtml(p.id)}" class="pl-1 pr-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${liveMem.profileId === p.id ? "bg-teal-500/20 border-teal-400 text-teal-700 dark:text-teal-200" : "subtle-card"}">
                                            ${renderAnimatedAvatar(p.avatar, { size: "xs", photoUrl: p.photoUrl || "", name: p.name, interactive: false })}
                                            <span>${escapeHtml(p.name)}</span>
                                        </button>
                                    `).join("")}
                                </div>
                            </div>
                        ` : ""}

                        <!-- DRAWER: LABELS -->
                        ${openPanel === "labels" ? renderStudioLabelsDrawer({ allLabels, activeIds: liveMem.labels, editingLabelId, editingLabelColor, newLabelColor }) : ""}

                        <!-- DRAWER: LINK -->
                        ${openPanel === "link" ? `
                            <form id="ms-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-extrabold">🔗 Attach Link (Google Photos Album, Video, Map)</span>
                                    <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                                </div>
                                <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                                <div class="flex gap-2">
                                    <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                    <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                                </div>
                            </form>
                        ` : ""}

                        <!-- Memory Checklist Block (Shown when items exist or Checklist button clicked) -->
                        ${(clTotal > 0 || openPanel === "checklist") ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                                <div class="flex items-center justify-between">
                                    <h4 class="font-display font-extrabold text-xs sm:text-sm">☑️ Memory Checklist (${clDone}/${clTotal})</h4>
                                    ${clTotal > 0 ? `<span class="text-[10.5px] font-mono font-extrabold muted-text">${clPct}%</span>` : ""}
                                </div>
                                ${clTotal > 0 ? `
                                    <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                        <div class="h-full rounded-full wk-cl-shimmer-bar ${clPct === 100 ? "is-complete" : ""}" style="width:${clPct}%;"></div>
                                    </div>
                                    <div class="space-y-1.5">
                                        ${liveMem.checklist.map((ci) => `
                                            <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/55 dark:bg-black/20 text-xs">
                                                <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                                    <input type="checkbox" class="app-checkbox ms-cl-cb !w-4 !h-4 flex-shrink-0" data-cl-id="${escapeHtml(ci.id)}" ${ci.done ? "checked" : ""}>
                                                    <span class="break-words ${ci.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(ci.title)}</span>
                                                </label>
                                                <button type="button" class="ms-cl-rm text-xs muted-text hover:text-rose-500 px-1 cursor-pointer" data-cl-id="${escapeHtml(ci.id)}">✕</button>
                                            </div>
                                        `).join("")}
                                    </div>
                                ` : `<p class="text-xs muted-text">Add highlights, keepsake items to print, or milestone notes.</p>`}
                                <form id="ms-cl-add-form" class="flex gap-1.5 pt-1">
                                    <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add checklist item...">
                                    <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                                </form>
                            </div>
                        ` : ""}

                        ${liveMem.description ? `
                            <div class="subtle-card p-3.5 rounded-2xl space-y-1">
                                <div class="flex items-center justify-between">
                                    <span class="text-[10px] font-extrabold uppercase tracking-wider muted-text">📖 Memory Story</span>
                                    <button type="button" data-ms-panel="details" class="text-[10.5px] font-bold text-teal-600 dark:text-teal-300 hover:underline cursor-pointer">Edit</button>
                                </div>
                                <p class="text-xs secondary-text whitespace-pre-wrap leading-relaxed">${escapeHtml(liveMem.description)}</p>
                            </div>
                        ` : ""}

                        ${liveMem.links.length > 0 ? `
                            <div class="space-y-1.5">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🔗 Links (${liveMem.links.length})</p>
                                ${liveMem.links.map((lk) => `
                                    <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                        <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                        <button type="button" class="ms-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>
                                    </div>
                                `).join("")}
                            </div>
                        ` : ""}
                    </div>

                    <!-- Right Column (5 cols): Family Reflections -->
                    <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-3">
                        <h4 class="font-display font-extrabold text-sm">💌 Family Reflections (${liveMem.reflections.length})</h4>
                        <form id="ms-refl-form" class="space-y-2">
                            <textarea id="ms-refl-inp" rows="2" required class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="Add a favorite quote, laugh, or reflection about this day..."></textarea>
                            <div class="flex justify-end">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Post Reflection</button>
                            </div>
                        </form>

                        <div class="space-y-2.5 max-h-[360px] overflow-y-auto custom-scroll pr-1">
                            ${liveMem.reflections.length === 0 ? `
                                <p class="text-xs muted-text text-center py-6 subtle-card rounded-2xl">
                                    Share a short note, milestone detail, or funny quote from this moment!
                                </p>
                            ` : liveMem.reflections.map((r) => `
                                <div class="flex items-start gap-2.5 text-xs">
                                    ${renderAnimatedAvatar(r.authorAvatar || "chibi-star", { size: "xs", photoUrl: r.authorPhotoUrl || "", name: r.authorName || "Family", interactive: false, className: "!w-7 !h-7 flex-shrink-0 mt-0.5" })}
                                    <div class="min-w-0 flex-1 space-y-1">
                                        <div class="flex items-center justify-between gap-1">
                                            <span class="font-extrabold">${escapeHtml(r.authorName || "Family")}</span>
                                            ${r.authorUid === state.userId ? `<button type="button" class="ms-refl-del text-[10px] text-rose-500 font-bold cursor-pointer" data-refl-id="${escapeHtml(r.id)}">✕</button>` : ""}
                                        </div>
                                        <div class="subtle-card px-3 py-2 rounded-2xl whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(r.text)}</div>
                                    </div>
                                </div>
                            `).join("")}
                        </div>
                    </div>
                </div>
            </div>
        `;

        bindTimelineArtImages(bodyEl);

        bodyEl.querySelectorAll("[data-ms-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.msPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        bodyEl.querySelector("#ms-open-bday-studio")?.addEventListener("click", () => {
            closeModal();
            setTimeout(() => openCelebrationStudioModal(liveMem.celebration, { onSaved }), 220);
        });

        const titleInp = bodyEl.querySelector("#ms-title-inp");
        const saveTitle = async () => {
            const nextT = String(titleInp?.value || "").trim();
            if (!nextT || nextT === liveMem.title) return;
            liveMem.title = nextT;
            await persistMem();
            showToast("Title updated!", "success");
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelectorAll("[data-ms-frame]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveMem.frameStyle = btn.dataset.msFrame || "classic"; await persistMem(); rerender(); });
        });
        bodyEl.querySelectorAll("[data-ms-pin]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveMem.pinColor = btn.dataset.msPin || "wood"; await persistMem(); rerender(); });
        });
        bodyEl.querySelectorAll("[data-ms-cover]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.coverColor = btn.dataset.msCover || "";
                if (liveMem.coverColor && liveMem.frameStyle === "classic") {
                    liveMem.frameStyle = "pastel";
                }
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelector("#ms-custom-cover")?.addEventListener("change", async (e) => {
            liveMem.coverColor = String(e.target.value || "").trim();
            if (liveMem.frameStyle === "classic") liveMem.frameStyle = "pastel";
            await persistMem();
            rerender();
        });
        bodyEl.querySelectorAll("[data-ms-pattern]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveMem.coverPattern = btn.dataset.msPattern || "none"; await persistMem(); rerender(); });
        });

        bodyEl.querySelectorAll("[data-ms-person]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.profileId = btn.dataset.msPerson || "all";
                openPanel = "";
                await persistMem();
                rerender();
            });
        });

        bodyEl.querySelector("#ms-photo-upload")?.addEventListener("change", async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                liveMem.imageUrl = await compressImageFileToDataUrl(file);
                await persistMem();
                showToast("Photo added to Polaroid! 📷", "success");
                rerender();
            } catch (err) {
                showToast(err.message || "Could not load photo.", "error");
            }
        });
        bodyEl.querySelector("#ms-clear-photo")?.addEventListener("click", async () => { liveMem.imageUrl = ""; await persistMem(); rerender(); });
        bodyEl.querySelector("#ms-photo-url-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const url = String(new FormData(e.target).get("imageUrl") || "").trim();
            liveMem.imageUrl = url;
            await persistMem();
            showToast(url ? "Photo applied!" : "Cleared photo.", "success");
            rerender();
        });
        bodyEl.querySelectorAll("[data-ms-art]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveMem.imageUrl = ""; liveMem.artKind = btn.dataset.msArt || "cozy"; await persistMem(); rerender(); });
        });

        bodyEl.querySelector("#ms-edit-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            liveMem.category = String(fd.get("category") || "memory");
            liveMem.date = String(fd.get("date") || liveMem.date);
            liveMem.description = String(fd.get("description") || "").trim();
            openPanel = "";
            await persistMem();
            showToast("Memory story saved!", "success");
            rerender();
        });

        bodyEl.querySelector("#ms-cl-add-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "").trim();
            if (!title) return;
            liveMem.checklist.push({ id: `mcl_${Date.now().toString(36)}`, title, done: false });
            await persistMem();
            rerender();
        });
        bodyEl.querySelectorAll(".ms-cl-cb").forEach((cb) => {
            cb.addEventListener("change", async (e) => {
                const it = liveMem.checklist.find((x) => x.id === cb.dataset.clId);
                if (!it) return;
                it.done = cb.checked;
                if (it.done) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".ms-cl-rm").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.checklist = liveMem.checklist.filter((x) => x.id !== btn.dataset.clId);
                await persistMem();
                rerender();
            });
        });

        // Labels Drawer Actions
        bodyEl.querySelectorAll("[data-st-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.stToggleLabel;
                liveMem.labels = liveMem.labels.includes(id)
                    ? liveMem.labels.filter((x) => x !== id)
                    : [...liveMem.labels, id];
                await persistMem();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".st-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.stEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-edit-lbl-wheel")?.addEventListener("change", (e) => { editingLabelColor = e.target.value || editingLabelColor; rerender(); });
        bodyEl.querySelector("#st-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#st-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#st-edit-lbl-name")?.value || "").trim();
            if (!nextName) return;
            await saveNotesLabelsCatalog(allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb));
            editingLabelId = "";
            rerender();
        });
        bodyEl.querySelectorAll(".st-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                await saveNotesLabelsCatalog(allLabels.filter((x) => x.id !== target.id));
                if (liveMem.labels.includes(target.id)) {
                    liveMem.labels = liveMem.labels.filter((x) => x !== target.id);
                    await persistMem();
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.stNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-new-lbl-wheel")?.addEventListener("change", (e) => { newLabelColor = e.target.value || newLabelColor; rerender(); });
        bodyEl.querySelector("#st-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#st-new-label-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `nt_lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveNotesLabelsCatalog([...allLabels, newLbl]);
            liveMem.labels.push(newLbl.id);
            await persistMem();
            rerender();
        });

        bodyEl.querySelector("#ms-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveMem.links.unshift({ id: `mlk_${Date.now().toString(36)}`, title, url });
            openPanel = "";
            await persistMem();
            rerender();
        });
        bodyEl.querySelectorAll(".ms-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.links = liveMem.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistMem();
                rerender();
            });
        });

        bodyEl.querySelector("#ms-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete memory?", itemName: liveMem.title });
            if (!ok || !state.householdId) return;
            await deleteDoc(householdDocRef(state.householdId, "timeline", liveMem.id));
            closeModal();
            showToast("Memory removed.", "info");
            if (typeof onSaved === "function") onSaved();
        });

        bodyEl.querySelector("#ms-refl-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const txt = String(bodyEl.querySelector("#ms-refl-inp")?.value || "").trim();
            if (!txt) return;
            const actor = getCurrentActor();
            liveMem.reflections.unshift({
                id: `mr_${Date.now().toString(36)}`,
                text: txt,
                authorName: actor.name,
                authorAvatar: actor.avatar,
                authorPhotoUrl: actor.photoUrl,
                authorUid: actor.uid,
                createdAt: new Date().toISOString()
            });
            await persistMem();
            showToast("Reflection added! 💌", "success");
            rerender();
        });
        bodyEl.querySelectorAll(".ms-refl-del").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveMem.reflections = liveMem.reflections.filter((r) => r.id !== btn.dataset.reflId);
                await persistMem();
                rerender();
            });
        });
    };

    openModal("📸 Family Memory Studio", `<div id="ms-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderStudio(bodyEl)
    });
}

// ============================================================================
// 2-COLUMN STICKY-NOTE STUDIO (PAPER COLOR + TAPE COLOR + TEXTURES)
// ============================================================================

export function openNoteStudioModal(noteObj, onSaved = null) {
    if (!noteObj) return;
    const canEdit = canEditOrDeleteNote(noteObj);
    const initProps = resolveWashiTapeProps(noteObj, 0);

    let liveNote = {
        ...noteObj,
        title: String(noteObj.title || ""),
        content: String(noteObj.content || ""),
        notebook: String(noteObj.notebook || "General"),
        color: String(noteObj.color || "pink"),
        tapePattern: String(noteObj.tapePattern || "solid"),
        paperColor: initProps.resolvedPaperColor || "white",
        paperStyle: initProps.resolvedPaperStyle || "clean",
        pinned: Boolean(noteObj.pinned),
        imageUrl: String(noteObj.imageUrl || ""),
        checklist: getNoteChecklistItems(noteObj),
        labels: Array.isArray(noteObj.labels) ? [...noteObj.labels] : [],
        links: normalizeItemLinks(noteObj)
    };

    let openPanel = ""; // "" | "design" | "labels" | "photo" | "link"
    let editingLabelId = "";
    let editingLabelColor = "#6366f1";
    let newLabelColor = "#ec4899";

    const persistNote = async () => {
        if (!canEdit) return;
        await updateDoc(getNoteDocRef(noteObj), {
            title: liveNote.title,
            content: liveNote.content,
            notebook: liveNote.notebook,
            color: liveNote.color,
            tapePattern: liveNote.tapePattern,
            paperColor: liveNote.paperColor,
            paperStyle: liveNote.paperStyle,
            pinned: liveNote.pinned,
            imageUrl: liveNote.imageUrl,
            checklist: liveNote.checklist,
            labels: liveNote.labels,
            links: liveNote.links,
            updatedAt: serverTimestamp()
        });
        if (typeof onSaved === "function") onSaved();
    };

    const renderStudio = (bodyEl) => {
        const allLabels = getNotesLabelsCatalog();
        const activeLabels = liveNote.labels.map((id) => allLabels.find((x) => x.id === id)).filter(Boolean);
        const washi = resolveWashiTapeProps(liveNote, 0);
        const isPriv = noteObj._storage === "private" || noteObj.isPrivate;
        const clTotal = liveNote.checklist.length;
        const clDone = liveNote.checklist.filter((x) => x.done).length;
        const clPct = clTotal > 0 ? Math.round((clDone / clTotal) * 100) : 0;
        const customTapeHex = /^#[0-9a-f]{6}$/i.test(liveNote.color) ? liveNote.color : washi.accentHex;
        const customPaperHex = /^#[0-9a-f]{6}$/i.test(liveNote.paperColor) ? liveNote.paperColor : washi.paperDotHex;
        const rerender = () => renderStudio(bodyEl);

        bodyEl.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <!-- Left Column (7 cols): Inline Editor & Studio Drawers -->
                <div class="lg:col-span-7 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        ${canEdit ? `
                            <input id="ns-title-inp" value="${escapeHtml(liveNote.title)}" class="font-display text-lg sm:text-xl font-extrabold bg-transparent border border-transparent focus:border-teal-400/60 focus:bg-white/40 dark:focus:bg-black/25 rounded-xl px-2 py-1 flex-1 min-w-0 outline-none" placeholder="Note title...">
                        ` : `<h3 class="font-display text-lg sm:text-xl font-extrabold px-1 flex-1">${escapeHtml(liveNote.title)}</h3>`}
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            ${canEdit ? `
                                <button type="button" id="ns-pin-btn" class="px-2.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${liveNote.pinned ? "btn-primary" : "btn-secondary"}" title="Pin to top & Home Scrapbook">📌 ${liveNote.pinned ? "Pinned" : "Pin"}</button>
                                <button type="button" id="ns-del-btn" class="btn-danger px-2.5 py-1.5 rounded-full text-xs font-bold" title="Delete note">🗑</button>
                            ` : ""}
                        </div>
                    </div>

                    ${canEdit ? `
                        <div class="flex flex-wrap items-center gap-1.5">
                            <button type="button" data-ns-panel="design" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "design" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🎨 Tape &amp; Paper</button>
                            <button type="button" data-ns-panel="labels" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "labels" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🏷️ Labels</button>
                            <button type="button" data-ns-panel="photo" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "photo" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🖼️ Photo</button>
                            <button type="button" data-ns-panel="link" class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${openPanel === "link" ? "btn-primary border-transparent" : "subtle-card hover:brightness-105"}">🔗 URL Link</button>
                            <span class="text-[10.5px] font-bold px-2.5 py-1 rounded-full subtle-card muted-text ml-auto">${isPriv ? "🔒 Private" : "🏡 Shared"}</span>
                        </div>
                    ` : ""}

                    ${activeLabels.length > 0 ? `
                        <div class="flex flex-wrap items-center gap-1.5">
                            ${activeLabels.map((lb) => `<button type="button" data-ns-panel="labels" class="wk-label-pill !text-[10px] !py-0.5 !px-2.5 cursor-pointer" style="background:${escapeHtml(lb.color)};">${escapeHtml(lb.label)}</button>`).join("")}
                        </div>
                    ` : ""}

                    ${openPanel === "design" && canEdit ? `
                        <div class="subtle-card p-3.5 rounded-2xl space-y-3 border border-teal-400/45">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">🎨 Washi Tape &amp; Stationery Paper Studio</span>
                                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                            </div>

                            <!-- 1. Washi Tape Color -->
                            <div class="space-y-1.5">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Washi Tape Color &amp; Custom Wheel</p>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${NOTE_COLORS.map((c) => `
                                        <button type="button" data-ns-color="${c.id}" class="w-6 h-6 rounded-full border-2 cursor-pointer ${liveNote.color === c.id ? "ring-2 ring-teal-400 scale-110 border-white" : "border-white/50"}" style="background:${c.dot};" title="${c.label}"></button>
                                    `).join("")}
                                    ${COLOR_SWATCHES.slice(0, 10).map((hex) => `
                                        <button type="button" data-ns-color="${hex}" class="w-5 h-5 rounded-full border cursor-pointer ${liveNote.color === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};"></button>
                                    `).join("")}
                                    <label class="wk-color-wheel-wrap"><input type="color" id="ns-custom-tape" value="${escapeHtml(customTapeHex)}"><span>Custom</span></label>
                                </div>
                            </div>

                            <!-- 2. Sticky-Note Paper Color -->
                            <div class="space-y-1.5 pt-2 border-t app-border">
                                <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Sticky-Note Paper Color &amp; Custom Wheel</p>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${PAPER_COLORS.map((pc) => `
                                        <button type="button" data-ns-pcol="${pc.id}" class="w-6 h-6 rounded-full border-2 cursor-pointer shadow-xs ${liveNote.paperColor === pc.id ? "ring-2 ring-teal-400 scale-110 border-slate-500" : "border-slate-300 dark:border-white/40"}" style="background:${pc.dot};" title="${pc.label}"></button>
                                    `).join("")}
                                    ${COLOR_SWATCHES.slice(0, 8).map((hex) => `
                                        <button type="button" data-ns-pcol="${hex}" class="w-5 h-5 rounded-full border cursor-pointer ${liveNote.paperColor === hex ? "ring-2 ring-teal-400 scale-110" : "border-white/50"}" style="background:${hex};" title="Tint paper with ${hex}"></button>
                                    `).join("")}
                                    <label class="wk-color-wheel-wrap"><input type="color" id="ns-custom-paper" value="${escapeHtml(customPaperHex)}"><span>Custom</span></label>
                                </div>
                            </div>

                            <!-- 3. Tape Pattern & Paper Texture -->
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t app-border">
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Washi Tape Pattern</p>
                                    <div class="flex flex-wrap gap-1">
                                        ${TAPE_PATTERNS.map((tp) => `
                                            <button type="button" data-ns-tpat="${tp.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveNote.tapePattern === tp.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(tp.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>
                                <div class="space-y-1">
                                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Paper Texture</p>
                                    <div class="flex flex-wrap gap-1">
                                        ${PAPER_STYLES.map((ps) => `
                                            <button type="button" data-ns-paper="${ps.id}" class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${liveNote.paperStyle === ps.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(ps.label)}</button>
                                        `).join("")}
                                    </div>
                                </div>
                            </div>

                            <div class="pt-2 border-t app-border flex items-center gap-2">
                                <label class="text-[10.5px] font-bold muted-text">Notebook:</label>
                                <select id="ns-notebook-sel" class="app-input px-3 py-1 rounded-xl text-xs font-semibold flex-1">
                                    ${NOTEBOOKS.map((nb) => `<option value="${escapeHtml(nb)}" ${liveNote.notebook === nb ? "selected" : ""}>${escapeHtml(nb)}</option>`).join("")}
                                </select>
                            </div>
                        </div>
                    ` : ""}

                    ${openPanel === "labels" && canEdit ? renderStudioLabelsDrawer({ allLabels, activeIds: liveNote.labels, editingLabelId, editingLabelColor, newLabelColor }) : ""}

                    ${openPanel === "photo" && canEdit ? `
                        <div class="subtle-card p-3.5 rounded-2xl space-y-2.5 border border-teal-400/45">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">🖼️ Attach Photo to Note</span>
                                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">Done ✕</button>
                            </div>
                            <div class="flex flex-wrap gap-2">
                                <label class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                                    <span>📷 Choose Photo</span>
                                    <input type="file" id="ns-photo-upload" accept="image/*" class="hidden">
                                </label>
                                ${liveNote.imageUrl ? `<button type="button" id="ns-clear-photo" class="btn-secondary px-3 py-1.5 rounded-full text-xs font-bold">Remove Photo</button>` : ""}
                            </div>
                            <form id="ns-photo-url-form" class="flex gap-1.5">
                                <input name="imageUrl" type="text" value="${escapeHtml(liveNote.imageUrl.startsWith("data:") ? "" : liveNote.imageUrl)}" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Or paste image URL (https://...) or path">
                                <button type="submit" class="btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-bold">Apply</button>
                            </form>
                        </div>
                    ` : ""}

                    ${openPanel === "link" && canEdit ? `
                        <form id="ns-add-link-form" class="subtle-card p-3.5 rounded-2xl space-y-2 border border-teal-400/45">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-extrabold">🔗 Attach Reference Link</span>
                                <button type="button" data-st-close-panel class="text-xs muted-text font-bold cursor-pointer">✕</button>
                            </div>
                            <input name="url" type="url" required class="app-input w-full px-3 py-1.5 rounded-xl text-xs" placeholder="https://...">
                            <div class="flex gap-2">
                                <input name="title" class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Display label (optional)">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Add Link</button>
                            </div>
                        </form>
                    ` : ""}

                    <!-- Inline Checklist Studio -->
                    <div class="subtle-card p-3.5 rounded-2xl space-y-2.5">
                        <div class="flex items-center justify-between">
                            <h4 class="font-display font-extrabold text-xs sm:text-sm">☑️ Checklist (${clDone}/${clTotal})</h4>
                            ${clTotal > 0 ? `<span class="text-[10.5px] font-mono font-extrabold muted-text">${clPct}%</span>` : ""}
                        </div>
                        ${clTotal > 0 ? `
                            <div class="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                <div class="h-full rounded-full wk-cl-shimmer-bar ${clPct === 100 ? "is-complete" : ""}" style="width:${clPct}%;"></div>
                            </div>
                            <div class="space-y-1.5">
                                ${liveNote.checklist.map((ci) => `
                                    <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/55 dark:bg-black/20 text-xs">
                                        <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                            <input type="checkbox" class="app-checkbox ns-cl-cb !w-4 !h-4 flex-shrink-0" data-cl-id="${escapeHtml(ci.id)}" ${ci.done ? "checked" : ""} ${canEdit ? "" : "disabled"}>
                                            <span class="break-words ${ci.done ? "line-through muted-text" : "font-semibold"}">${escapeHtml(ci.title)}</span>
                                        </label>
                                        ${canEdit ? `<button type="button" class="ns-cl-rm text-xs muted-text hover:text-rose-500 px-1 cursor-pointer" data-cl-id="${escapeHtml(ci.id)}">✕</button>` : ""}
                                    </div>
                                `).join("")}
                            </div>
                        ` : `<p class="text-xs muted-text">Add checkable items below—they also show right on your sticky note card.</p>`}
                        ${canEdit ? `
                            <form id="ns-cl-add-form" class="flex gap-1.5 pt-1">
                                <input name="title" required class="app-input flex-1 px-3 py-1.5 rounded-xl text-xs" placeholder="Add checklist item...">
                                <button type="submit" class="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Add</button>
                            </form>
                        ` : ""}
                    </div>

                    <!-- Note Body Text -->
                    <form id="ns-body-form" class="space-y-2">
                        <label class="block text-[10.5px] font-extrabold uppercase tracking-wider muted-text">📝 Note Content</label>
                        <textarea id="ns-content-inp" rows="4" ${canEdit ? "" : "readonly"} class="app-input w-full px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed" placeholder="Write freeform thoughts, recipes, brainstorms, or reminders...">${escapeHtml(liveNote.content)}</textarea>
                        ${canEdit ? `
                            <div class="flex justify-end">
                                <button type="submit" class="btn-primary px-4 py-1.5 rounded-full text-xs font-bold">Save Text</button>
                            </div>
                        ` : ""}
                    </form>

                    ${liveNote.links.length > 0 ? `
                        <div class="space-y-1.5">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">🔗 Links (${liveNote.links.length})</p>
                            ${liveNote.links.map((lk) => `
                                <div class="subtle-card px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                                    <a href="${escapeHtml(safeHref(lk.url))}" target="_blank" rel="noopener noreferrer" class="font-bold hover:underline truncate flex-1">🔗 ${escapeHtml(lk.title || lk.url)} ↗</a>
                                    ${canEdit ? `<button type="button" class="ns-rm-link icon-btn w-6 h-6 rounded-full text-xs text-rose-500" data-link-id="${escapeHtml(lk.id)}">✕</button>` : ""}
                                </div>
                            `).join("")}
                        </div>
                    ` : ""}
                </div>

                <!-- Right Column (5 cols): Live Sticky-Note Preview & Quick Actions -->
                <div class="lg:col-span-5 lg:border-l app-border lg:pl-5 space-y-4">
                    <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">✨ Live Sticky-Note Preview</p>

                    <div class="pt-3 px-1">
                        <div class="nt-washi-card !cursor-default ${washi.cardCls}" style="${washi.cardStyle}">
                            <span class="nt-washi-tape ${washi.tapePatCls}" style="--tape-rot: -1.5deg;" aria-hidden="true"></span>
                            <div class="space-y-2">
                                <h4 class="font-display font-extrabold text-sm leading-snug break-words">
                                    ${liveNote.pinned ? "📌 " : ""}${escapeHtml(liveNote.title || "Quick Note")}
                                </h4>
                                ${liveNote.imageUrl ? `<img src="${escapeHtml(liveNote.imageUrl)}" alt="" class="w-full h-28 object-cover rounded-xl">` : ""}
                                ${liveNote.checklist.length > 0 ? `
                                    <div class="space-y-1">
                                        ${liveNote.checklist.slice(0, 6).map((ci) => `
                                            <div class="nt-check-row !cursor-default ${ci.done ? "is-done" : ""}">
                                                <span class="nt-check-dot">${ci.done ? "✓" : ""}</span>
                                                <span class="nt-check-text break-words flex-1">${escapeHtml(ci.title)}</span>
                                            </div>
                                        `).join("")}
                                    </div>
                                ` : `
                                    <p class="text-xs secondary-text whitespace-pre-wrap line-clamp-5 leading-relaxed">${escapeHtml(liveNote.content || "Your sticky note text appears here...")}</p>
                                `}
                            </div>
                            <div class="flex items-center justify-between pt-2 border-t app-border text-[10px] font-bold muted-text">
                                <span>${escapeHtml(liveNote.notebook)}</span>
                                <span>${isPriv ? "🔒 Private" : "🏡 Shared"}</span>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-2">
                        <button type="button" id="ns-copy-btn" class="btn-secondary flex-1 py-2 rounded-full text-xs font-bold">📋 Copy Text</button>
                        <button type="button" id="ns-close-btn" class="btn-primary flex-1 py-2 rounded-full text-xs font-bold">Done</button>
                    </div>
                </div>
            </div>
        `;

        bodyEl.querySelectorAll("[data-ns-panel]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const target = btn.dataset.nsPanel;
                openPanel = openPanel === target ? "" : target;
                editingLabelId = "";
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-close-panel]").forEach((btn) => {
            btn.addEventListener("click", () => { openPanel = ""; editingLabelId = ""; rerender(); });
        });

        const titleInp = bodyEl.querySelector("#ns-title-inp");
        const saveTitle = async () => {
            const nextT = String(titleInp?.value || "").trim();
            if (!nextT || nextT === liveNote.title) return;
            liveNote.title = nextT;
            await persistNote();
            showToast("Title updated!", "success");
            rerender();
        };
        titleInp?.addEventListener("blur", saveTitle);
        titleInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); titleInp.blur(); } });

        bodyEl.querySelector("#ns-pin-btn")?.addEventListener("click", async () => {
            liveNote.pinned = !liveNote.pinned;
            await persistNote();
            showToast(liveNote.pinned ? "📌 Pinned to top & Home!" : "Unpinned note.", "info");
            rerender();
        });

        bodyEl.querySelector("#ns-del-btn")?.addEventListener("click", async () => {
            const ok = await confirmDeleteModal({ title: "Delete note?", itemName: liveNote.title || "Note" });
            if (!ok) return;
            await deleteDoc(getNoteDocRef(noteObj));
            closeModal();
            showToast("Note deleted.", "info");
            if (typeof onSaved === "function") onSaved();
        });

        // Tape Color, Paper Color, Tape Pattern, Paper Texture & Notebook
        bodyEl.querySelectorAll("[data-ns-color]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveNote.color = btn.dataset.nsColor || "pink"; await persistNote(); rerender(); });
        });
        bodyEl.querySelector("#ns-custom-tape")?.addEventListener("change", async (e) => {
            liveNote.color = String(e.target.value || "").trim();
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll("[data-ns-pcol]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveNote.paperColor = btn.dataset.nsPcol || "white"; await persistNote(); rerender(); });
        });
        bodyEl.querySelector("#ns-custom-paper")?.addEventListener("change", async (e) => {
            liveNote.paperColor = String(e.target.value || "").trim();
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll("[data-ns-tpat]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveNote.tapePattern = btn.dataset.nsTpat || "solid"; await persistNote(); rerender(); });
        });
        bodyEl.querySelectorAll("[data-ns-paper]").forEach((btn) => {
            btn.addEventListener("click", async () => { liveNote.paperStyle = btn.dataset.nsPaper || "clean"; await persistNote(); rerender(); });
        });
        bodyEl.querySelector("#ns-notebook-sel")?.addEventListener("change", async (e) => {
            liveNote.notebook = e.target.value || "General";
            await persistNote();
            rerender();
        });

        // Labels Drawer
        bodyEl.querySelectorAll("[data-st-toggle-label]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const id = btn.dataset.stToggleLabel;
                liveNote.labels = liveNote.labels.includes(id)
                    ? liveNote.labels.filter((x) => x !== id)
                    : [...liveNote.labels, id];
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".st-start-edit-lbl").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!found) return;
                editingLabelId = found.id;
                editingLabelColor = found.color;
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-edit-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { editingLabelColor = btn.dataset.stEditLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-edit-lbl-wheel")?.addEventListener("change", (e) => { editingLabelColor = e.target.value || editingLabelColor; rerender(); });
        bodyEl.querySelector("#st-edit-lbl-cancel")?.addEventListener("click", () => { editingLabelId = ""; rerender(); });
        bodyEl.querySelector("#st-edit-lbl-save")?.addEventListener("click", async () => {
            const nextName = String(bodyEl.querySelector("#st-edit-lbl-name")?.value || "").trim();
            if (!nextName) return;
            await saveNotesLabelsCatalog(allLabels.map((lb) => lb.id === editingLabelId ? { ...lb, label: nextName, color: editingLabelColor } : lb));
            editingLabelId = "";
            rerender();
        });
        bodyEl.querySelectorAll(".st-delete-lbl").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const target = allLabels.find((x) => x.id === btn.dataset.lblId);
                if (!target) return;
                const ok = await confirmDeleteModal({ title: "Delete this label?", itemName: target.label });
                if (!ok) return;
                await saveNotesLabelsCatalog(allLabels.filter((x) => x.id !== target.id));
                if (liveNote.labels.includes(target.id)) {
                    liveNote.labels = liveNote.labels.filter((x) => x !== target.id);
                    await persistNote();
                }
                rerender();
            });
        });
        bodyEl.querySelectorAll("[data-st-new-lbl-color]").forEach((btn) => {
            btn.addEventListener("click", () => { newLabelColor = btn.dataset.stNewLblColor; rerender(); });
        });
        bodyEl.querySelector("#st-new-lbl-wheel")?.addEventListener("change", (e) => { newLabelColor = e.target.value || newLabelColor; rerender(); });
        bodyEl.querySelector("#st-create-label-btn")?.addEventListener("click", async () => {
            const name = String(bodyEl.querySelector("#st-new-label-name")?.value || "").trim();
            if (!name) return;
            const newLbl = { id: `nt_lbl_${Date.now().toString(36)}`, label: name, color: newLabelColor };
            await saveNotesLabelsCatalog([...allLabels, newLbl]);
            liveNote.labels.push(newLbl.id);
            await persistNote();
            rerender();
        });

        bodyEl.querySelector("#ns-photo-upload")?.addEventListener("change", async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                liveNote.imageUrl = await compressImageFileToDataUrl(file);
                await persistNote();
                showToast("Photo added to note! 📷", "success");
                rerender();
            } catch (err) {
                showToast(err.message || "Could not load photo.", "error");
            }
        });
        bodyEl.querySelector("#ns-clear-photo")?.addEventListener("click", async () => { liveNote.imageUrl = ""; await persistNote(); rerender(); });
        bodyEl.querySelector("#ns-photo-url-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveNote.imageUrl = String(new FormData(e.target).get("imageUrl") || "").trim();
            await persistNote();
            rerender();
        });

        bodyEl.querySelector("#ns-add-link-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const url = String(fd.get("url") || "").trim();
            if (!url) return;
            const title = String(fd.get("title") || "").trim() || url;
            liveNote.links.unshift({ id: `nlk_${Date.now().toString(36)}`, title, url });
            openPanel = "";
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll(".ns-rm-link").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.links = liveNote.links.filter((lk) => lk.id !== btn.dataset.linkId);
                await persistNote();
                rerender();
            });
        });

        bodyEl.querySelector("#ns-cl-add-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const title = String(new FormData(e.target).get("title") || "").trim();
            if (!title) return;
            liveNote.checklist.push({ id: `nc_${Date.now().toString(36)}`, title, done: false });
            await persistNote();
            rerender();
        });
        bodyEl.querySelectorAll(".ns-cl-cb").forEach((cb) => {
            cb.addEventListener("change", async (e) => {
                const item = liveNote.checklist.find((x) => x.id === cb.dataset.clId);
                if (!item) return;
                item.done = cb.checked;
                if (item.done) createSparkleAnimation(e.target.getBoundingClientRect().left + 8, e.target.getBoundingClientRect().top + 8);
                await persistNote();
                rerender();
            });
        });
        bodyEl.querySelectorAll(".ns-cl-rm").forEach((btn) => {
            btn.addEventListener("click", async () => {
                liveNote.checklist = liveNote.checklist.filter((x) => x.id !== btn.dataset.clId);
                await persistNote();
                rerender();
            });
        });

        bodyEl.querySelector("#ns-body-form")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            liveNote.content = String(bodyEl.querySelector("#ns-content-inp")?.value || "").trim();
            await persistNote();
            showToast("Note saved!", "success");
            rerender();
        });

        bodyEl.querySelector("#ns-copy-btn")?.addEventListener("click", async () => {
            const clText = liveNote.checklist.map((c) => `${c.done ? "[x]" : "[ ]"} ${c.title}`).join("\n");
            const fullText = [liveNote.title, clText, liveNote.content].filter(Boolean).join("\n\n");
            try {
                await navigator.clipboard.writeText(fullText);
                showToast("Copied note to clipboard! 📋", "success");
            } catch (_) {
                showToast("Could not access clipboard.", "warning");
            }
        });
        bodyEl.querySelector("#ns-close-btn")?.addEventListener("click", closeModal);
    };

    openModal("📝 Sticky-Note Studio", `<div id="ns-modal-root"></div>`, {
        maxWidth: "max-w-4xl",
        onMount: (bodyEl) => renderStudio(bodyEl)
    });
}

// ============================================================================
// CREATE MODALS: NEW NOTE / VAULT, JOURNAL EDIT, NEW MEMORY, HABIT & GOAL
// ============================================================================

export function openNoteEditorModal(existing = null, { isVault = false } = {}) {
    if (existing && !isVault) {
        openNoteStudioModal(existing);
        return;
    }

    const isEdit = Boolean(existing);
    const n = existing || {
        title: "",
        content: "",
        checklist: [],
        pinned: false,
        notebook: isVault ? "IDs & Policies" : "General",
        color: "pink",
        tapePattern: "solid",
        paperColor: "white",
        paperStyle: "clean",
        imageUrl: "",
        docUrl: "",
        isPrivate: isVault ? true : false,
        isVault
    };
    let pickedColor = n.color || "pink";
    let pickedPaperColor = n.paperColor || "white";
    let pickedPaper = n.paperStyle || "clean";
    let uploadedPhotoDataUrl = "";
    const existingChecklist = getNoteChecklistItems(n);
    const checklistLines = existingChecklist.map((c) => c.title).join("\n");

    openModal(
        isEdit ? "Edit Vault Record" : (isVault ? "Add Vault Document / Secret" : "New Washi-Tape Note"),
        `
        <form id="note-editor-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(n.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="${isVault ? "e.g., Passport Info, Insurance Policy #, Home Wi-Fi" : "e.g., Morning Routine ☀️, Creative Brainstorm 💡, Grocery List"}">
            <div class="grid grid-cols-2 gap-3">
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Category" : "Notebook"}</label>
                    <select name="notebook" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                        ${(isVault ? ["IDs & Policies", "Medical", "Financial", "Home & Wi-Fi", "Legal", "Other"] : NOTEBOOKS).map((nb) => `
                            <option value="${escapeHtml(nb)}" ${n.notebook === nb ? "selected" : ""}>${escapeHtml(nb)}</option>
                        `).join("")}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Document Link (Optional)" : "Photo / Image (Optional)"}</label>
                    ${isVault ? `
                        <input type="url" name="docUrl" value="${escapeHtml(n.docUrl || "")}" class="app-input w-full px-3 py-2 rounded-2xl text-xs" placeholder="https://...">
                    ` : `
                        <div class="flex gap-1.5">
                            <input type="text" name="imageUrl" value="${escapeHtml(n.imageUrl || "")}" class="app-input flex-1 min-w-0 px-2.5 py-2 rounded-2xl text-xs" placeholder="URL or 📷">
                            <label class="btn-secondary px-2.5 py-2 rounded-2xl text-xs font-bold cursor-pointer flex-shrink-0" title="Upload photo from phone/PC">
                                📷<input type="file" id="new-note-photo-file" accept="image/*" class="hidden">
                            </label>
                        </div>
                    `}
                </div>
            </div>

            ${!isVault ? `
                <div>
                    <label class="block text-xs font-semibold muted-text mb-1">Interactive Checklist Lines (Optional — one per line)</label>
                    <textarea name="checklistLines" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Water plants&#10;15-min stretch&#10;Brew matcha tea">${escapeHtml(checklistLines)}</textarea>
                </div>
            ` : ""}

            <div>
                <label class="block text-xs font-semibold muted-text mb-1">${isVault ? "Secret Details" : "Note Details (Optional if checklist used)"}</label>
                <textarea name="content" rows="${isVault ? 5 : 3}" ${isVault ? "required" : ""} class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="${isVault ? "Policy numbers, notes, account details..." : "Write freeform notes or extra details..."}">${escapeHtml(n.content || "")}</textarea>
            </div>

            ${!isVault ? `
                <div class="subtle-card p-3 rounded-2xl space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="text-[11px] font-bold muted-text">Tape:</span>
                            <div class="flex gap-1.5" id="note-color-picker">
                                ${NOTE_COLORS.map((c) => `
                                    <button type="button" data-ncol="${c.id}" class="w-5 h-5 rounded-full transition-transform cursor-pointer ${c.id === pickedColor ? "scale-125 ring-2 ring-offset-1 ring-teal-400" : ""}" style="background:${c.dot};" title="${c.label}"></button>
                                `).join("")}
                            </div>
                        </div>
                        <div class="flex items-center gap-1">
                            ${PAPER_STYLES.map((ps) => `
                                <button type="button" data-npaper="${ps.id}" class="px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${pickedPaper === ps.id ? "btn-primary" : "btn-secondary"}">${escapeHtml(ps.label)}</button>
                            `).join("")}
                        </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t app-border" id="note-paper-color-picker">
                        <span class="text-[11px] font-bold muted-text mr-0.5">Paper:</span>
                        ${PAPER_COLORS.map((pc) => `
                            <button type="button" data-npcol="${pc.id}" class="w-5 h-5 rounded-full border transition-transform cursor-pointer ${pc.id === pickedPaperColor ? "scale-125 ring-2 ring-teal-400 border-slate-500" : "border-slate-300 dark:border-white/40"}" style="background:${pc.dot};" title="${pc.label}"></button>
                        `).join("")}
                    </div>
                </div>
                <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input type="checkbox" name="pinned" class="app-checkbox !w-4 !h-4" ${n.pinned ? "checked" : ""}>
                    <span>📌 Pin to top &amp; Home Scrapbook</span>
                </label>
            ` : ""}

            ${!isEdit ? `
                <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="isPrivate" class="app-checkbox" ${n.isPrivate ? "checked" : ""}>
                    <span>🔒 Strictly private (saved to my private vault — invisible to household members)</span>
                </label>
            ` : ""}

            <div class="flex gap-2.5 pt-1">
                <button type="button" id="note-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Save Note"}</button>
            </div>
        </form>
        `,
        {
            onMount: (bodyEl) => {
                bodyEl.querySelector("#note-modal-cancel")?.addEventListener("click", closeModal);
                bodyEl.querySelector("#new-note-photo-file")?.addEventListener("change", async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                        uploadedPhotoDataUrl = await compressImageFileToDataUrl(file);
                        showToast("Photo attached! 📷", "success");
                    } catch (err) {
                        showToast(err.message || "Could not load photo.", "error");
                    }
                });
                bodyEl.querySelectorAll("#note-color-picker button").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedColor = btn.dataset.ncol;
                        bodyEl.querySelectorAll("#note-color-picker button").forEach((b) => {
                            b.className = `w-5 h-5 rounded-full transition-transform cursor-pointer ${b.dataset.ncol === pickedColor ? "scale-125 ring-2 ring-offset-1 ring-teal-400" : ""}`;
                        });
                    });
                });
                bodyEl.querySelectorAll("#note-paper-color-picker button").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedPaperColor = btn.dataset.npcol || "white";
                        bodyEl.querySelectorAll("#note-paper-color-picker button").forEach((b) => {
                            b.className = `w-5 h-5 rounded-full border transition-transform cursor-pointer ${b.dataset.npcol === pickedPaperColor ? "scale-125 ring-2 ring-teal-400 border-slate-500" : "border-slate-300 dark:border-white/40"}`;
                        });
                    });
                });
                bodyEl.querySelectorAll("[data-npaper]").forEach((btn) => {
                    btn.addEventListener("click", () => {
                        pickedPaper = btn.dataset.npaper || "clean";
                        bodyEl.querySelectorAll("[data-npaper]").forEach((b) => {
                            b.className = `px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${b.dataset.npaper === pickedPaper ? "btn-primary" : "btn-secondary"}`;
                        });
                    });
                });

                bodyEl.querySelector("#note-editor-form")?.addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const rawLines = String(fd.get("checklistLines") || "")
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean);
                    const ts = Date.now().toString(36);
                    const checklist = rawLines.map((line, i) => ({
                        id: `nc_${ts}_${i}`,
                        title: line,
                        done: false
                    }));

                    const contentVal = String(fd.get("content") || "").trim();
                    if (!isVault && !contentVal && checklist.length === 0) {
                        showToast("Add either a checklist item or note text.", "warning");
                        return;
                    }

                    const payload = {
                        title: String(fd.get("title") || "").trim(),
                        content: contentVal,
                        checklist: isVault ? [] : checklist,
                        pinned: isVault ? false : (fd.get("pinned") === "on"),
                        notebook: fd.get("notebook") || "General",
                        color: pickedColor,
                        tapePattern: "solid",
                        paperColor: pickedPaperColor,
                        paperStyle: pickedPaper,
                        imageUrl: uploadedPhotoDataUrl || (fd.get("imageUrl") || "").trim(),
                        docUrl: (fd.get("docUrl") || "").trim(),
                        labels: [],
                        links: [],
                        updatedAt: serverTimestamp()
                    };

                    try {
                        if (isEdit) {
                            await updateDoc(getNoteDocRef(n), payload);
                            showToast("Vault record updated!", "success");
                        } else {
                            const isPriv = fd.get("isPrivate") === "on";
                            if (isVault && !isPriv && !isAdultOrCaregiver()) {
                                showToast("Shared vault records require an adult/caregiver role—saving privately instead.", "info");
                            }
                            const finalPrivate = isPriv || (isVault && !isAdultOrCaregiver());
                            await addDoc(getNoteColRef(finalPrivate), {
                                ...payload,
                                noteType: isVault ? "vault" : "note",
                                isPrivate: finalPrivate,
                                isVault: Boolean(isVault),
                                date: getTodayISO(),
                                createdBy: state.userId,
                                createdAt: serverTimestamp()
                            });
                            showToast(isVault ? "Saved to Vault!" : "Washi-tape note pinned! ✨", "success");
                        }
                        closeModal();
                    } catch (err) {
                        console.error("Save note error:", err);
                        showToast("Could not save note. Check your permissions.", "error");
                    }
                });
            }
        }
    );
}

export function openJournalEditorModal(existing) {
    if (!existing) return;
    openModal("Edit Reflection / Journal Entry", `
        <form id="journal-edit-form" class="space-y-3.5">
            <div class="grid grid-cols-2 gap-3">
                <select name="noteType" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    <option value="gratitude" ${existing.noteType === "gratitude" ? "selected" : ""}>Daily Gratitude</option>
                    <option value="journal" ${existing.noteType === "journal" ? "selected" : ""}>Personal Journal</option>
                </select>
                <input type="date" name="date" value="${escapeHtml(existing.date || getTodayISO())}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <input name="title" required value="${escapeHtml(existing.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="Headline or Mood">
            <textarea name="content" rows="5" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm">${escapeHtml(existing.content || "")}</textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="journal-edit-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">Save Changes</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#journal-edit-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#journal-edit-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const noteType = fd.get("noteType") || "gratitude";
                await updateDoc(getNoteDocRef(existing), {
                    title: fd.get("title").trim(),
                    content: fd.get("content").trim(),
                    noteType,
                    date: fd.get("date") || getTodayISO(),
                    color: noteType === "gratitude" ? "yellow" : "lavender",
                    updatedAt: serverTimestamp()
                });
                closeModal();
                showToast("Reflection updated!", "success");
            });
        }
    });
}

export function openTimelineModal(existing = null) {
    if (existing) {
        openMemoryStudioModal(existing);
        return;
    }

    let pickedPin = "wood";
    let pickedArt = "cozy";
    let pickedCover = "";
    let uploadedPhotoDataUrl = "";

    openModal("📸 Pin a Polaroid Memory to Clothesline", `
        <form id="tl-add-form" class="space-y-3.5">
            <input name="title" required class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold" placeholder="e.g., Cozy Mornings, Beach Escape, Bought Our First Home">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${TIMELINE_CATEGORIES.map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join("")}
                </select>
                <input type="date" name="date" value="${getTodayISO()}" required class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <div class="grid grid-cols-2 gap-3">
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(state.activeProfileId || "all", true)}
                </select>
                <div class="flex gap-1.5">
                    <input type="text" name="imageUrl" class="app-input flex-1 min-w-0 px-2.5 py-2 rounded-2xl text-xs" placeholder="Photo URL or 📷">
                    <label class="btn-secondary px-2.5 py-2 rounded-2xl text-xs font-bold cursor-pointer flex-shrink-0" title="Choose photo from iPhone / PC">
                        📷<input type="file" id="tl-new-photo-file" accept="image/*" class="hidden">
                    </label>
                </div>
            </div>

            <div class="space-y-1.5">
                <p class="text-[10.5px] font-extrabold uppercase tracking-wider muted-text">3D Diorama Scene (Used if no photo uploaded)</p>
                <div class="grid grid-cols-3 gap-1.5">
                    ${POLAROID_ART_GALLERY.map((art) => `
                        <button type="button" data-tl-art-pick="${art.id}" class="p-1.5 rounded-xl border text-left transition-all cursor-pointer ${pickedArt === art.id ? "ring-2 ring-teal-400 border-transparent bg-teal-500/10" : "subtle-card hover:brightness-105"}">
                            <div class="h-14 rounded-lg overflow-hidden mb-1">${renderPolaroidKawaiiArt(art.id)}</div>
                            <span class="text-[10px] font-bold block truncate">${art.icon} ${escapeHtml(art.label)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>

            <div class="subtle-card p-3 rounded-2xl space-y-2">
                <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold muted-text">Clothespin:</span>
                    ${CLOTHESPIN_COLORS.map((p) => `
                        <button type="button" data-tl-pin-pick="${p.id}" class="w-5 h-5 rounded-full border-2 cursor-pointer ${pickedPin === p.id ? "ring-2 ring-teal-400 scale-110 border-white" : "border-white/50"}" style="background:${p.dot};" title="${p.label}"></button>
                    `).join("")}
                </div>
                <div class="space-y-1 pt-1.5 border-t app-border">
                    <p class="text-[10px] font-extrabold uppercase tracking-wider muted-text">Optional Cover Theme (Full Studio inside card)</p>
                    <div class="grid grid-cols-5 sm:grid-cols-9 gap-1">
                        <button type="button" data-tl-cov-pick="" class="h-6 rounded-lg border text-[9.5px] font-bold btn-secondary ${!pickedCover ? "ring-2 ring-teal-400" : ""}">Classic</button>
                        ${CARD_COVER_PRESETS.slice(0, 8).map((cp) => `
                            <button type="button" data-tl-cov-pick="${cp.id}" title="${escapeHtml(cp.label)}" class="h-6 rounded-lg border-2 cursor-pointer ${pickedCover === cp.id ? "border-white ring-2 ring-teal-400 scale-105" : "border-white/40"}" style="background:${cp.css};"></button>
                        `).join("")}
                    </div>
                </div>
            </div>

            <textarea name="description" rows="2" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Story, details, or reflection for your family history..."></textarea>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="tl-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">📸 Pin to Clothesline</button>
            </div>
        </form>
    `, {
        maxWidth: "max-w-lg",
        onMount: (bodyEl) => {
            bindTimelineArtImages(bodyEl);
            bodyEl.querySelector("#tl-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#tl-new-photo-file")?.addEventListener("change", async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                    uploadedPhotoDataUrl = await compressImageFileToDataUrl(file);
                    showToast("Photo attached! 📷", "success");
                } catch (err) {
                    showToast(err.message || "Could not load photo.", "error");
                }
            });
            bodyEl.querySelectorAll("[data-tl-art-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedArt = btn.dataset.tlArtPick || "cozy";
                    bodyEl.querySelectorAll("[data-tl-art-pick]").forEach((b) => {
                        const on = b.dataset.tlArtPick === pickedArt;
                        b.className = `p-1.5 rounded-xl border text-left transition-all cursor-pointer ${on ? "ring-2 ring-teal-400 border-transparent bg-teal-500/10" : "subtle-card hover:brightness-105"}`;
                    });
                });
            });
            bodyEl.querySelectorAll("[data-tl-pin-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedPin = btn.dataset.tlPinPick || "wood";
                    bodyEl.querySelectorAll("[data-tl-pin-pick]").forEach((b) => {
                        const on = b.dataset.tlPinPick === pickedPin;
                        b.classList.toggle("ring-2", on);
                        b.classList.toggle("ring-teal-400", on);
                        b.classList.toggle("scale-110", on);
                    });
                });
            });
            bodyEl.querySelectorAll("[data-tl-cov-pick]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    pickedCover = btn.dataset.tlCovPick || "";
                    bodyEl.querySelectorAll("[data-tl-cov-pick]").forEach((b) => {
                        const on = b.dataset.tlCovPick === pickedCover;
                        b.classList.toggle("ring-2", on);
                        b.classList.toggle("ring-teal-400", on);
                    });
                });
            });
            bodyEl.querySelector("#tl-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                await addDoc(householdCol(state.householdId, "timeline"), {
                    title: String(fd.get("title") || "").trim(),
                    category: fd.get("category") || "memory",
                    date: fd.get("date") || getTodayISO(),
                    profileId: fd.get("profileId") || "all",
                    imageUrl: uploadedPhotoDataUrl || (fd.get("imageUrl") || "").trim(),
                    artKind: pickedArt,
                    description: (fd.get("description") || "").trim(),
                    pinColor: pickedPin,
                    frameStyle: pickedCover ? "pastel" : "classic",
                    coverColor: pickedCover,
                    coverPattern: "none",
                    labels: [],
                    checklist: [],
                    links: [],
                    reflections: [],
                    isPrivate: false,
                    createdBy: state.userId,
                    createdAt: serverTimestamp()
                });
                showToast("Pinned Polaroid to your Clothesline Timeline! 📸", "success");
                closeModal();
            });
        }
    });
}

export function openHabitModal(existing = null) {
    const isEdit = Boolean(existing);
    const h = existing || {
        title: "",
        icon: "sparkles",
        category: "Wellness",
        profileId: state.activeProfileId || "all"
    };
    let pickedIcon = resolveHabitKwIcon(h.icon);

    openModal(isEdit ? "Edit Daily Habit" : "Create Daily Habit", `
        <form id="habit-add-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(h.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Drink 8 glasses of water, Read 20 mins, 10k steps">
            <div>
                <p class="text-xs font-semibold muted-text mb-1.5">Kawaii Icon</p>
                <div class="grid grid-cols-4 sm:grid-cols-6 gap-1.5" id="habit-icon-grid">
                    ${HABIT_KW_ICONS.map((ic) => `
                        <button type="button" data-hic="${ic.id}" class="product-icon-choice ${ic.id === pickedIcon ? "selected" : ""}" title="${escapeHtml(ic.label)}">
                            ${renderKawaiiIcon(ic.id, { size: "sm", animate: false })}
                            <span class="text-[9px] font-bold truncate w-full text-center">${escapeHtml(ic.label)}</span>
                        </button>
                    `).join("")}
                </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
                <input name="category" value="${escapeHtml(h.category || "Wellness")}" class="app-input px-3 py-2 rounded-2xl text-xs" placeholder="Category (Wellness, Study)">
                <select name="profileId" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${renderProfileSelectOptions(h.profileId || "all", true)}
                </select>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="habit-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Add Habit"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#habit-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelectorAll("#habit-icon-grid button").forEach((b) => {
                b.addEventListener("click", () => {
                    pickedIcon = b.dataset.hic;
                    bodyEl.querySelectorAll("#habit-icon-grid button").forEach((x) => {
                        x.classList.toggle("selected", x.dataset.hic === pickedIcon);
                    });
                });
            });
            bodyEl.querySelector("#habit-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const payload = {
                    title: fd.get("title").trim(),
                    icon: pickedIcon,
                    category: (fd.get("category") || "Daily").trim(),
                    profileId: fd.get("profileId") || "all",
                    updatedAt: serverTimestamp()
                };
                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "habits", h.id), payload);
                    showToast("Habit updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "habits"), {
                        ...payload,
                        completedDates: [],
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Habit added!", "success");
                }
                closeModal();
            });
        }
    });
}

export function openGoalModal(existing = null) {
    const isEdit = Boolean(existing);
    const g = existing || {
        title: "",
        category: "Personal",
        targetDate: "",
        profileId: state.activeProfileId || "all",
        milestones: [],
        progress: 0
    };
    const stepsText = (g.milestones || []).map((s) => s.title).join("\n");

    openModal(isEdit ? "Edit Goal" : "Create Personal or Family Goal", `
        <form id="goal-add-form" class="space-y-3.5">
            <input name="title" required value="${escapeHtml(g.title || "")}" class="app-input w-full px-3.5 py-2.5 rounded-2xl text-sm" placeholder="e.g., Run a half-marathon, Read 24 books, Learn Piano">
            <div class="grid grid-cols-2 gap-3">
                <select name="category" class="app-input px-3 py-2 rounded-2xl text-xs font-semibold">
                    ${GOAL_CATEGORIES.map((c) => `<option value="${c.id}" ${(g.category || "Personal") === c.id ? "selected" : ""}>${c.id}</option>`).join("")}
                </select>
                <input type="date" name="targetDate" value="${escapeHtml(g.targetDate || "")}" class="app-input px-3 py-2 rounded-2xl text-xs">
            </div>
            <select name="profileId" class="app-input w-full px-3 py-2 rounded-2xl text-xs font-semibold">
                ${renderProfileSelectOptions(g.profileId || "all", true)}
            </select>
            <div>
                <label class="block text-xs font-semibold muted-text mb-1">Milestones / Steps (one per line, optional)</label>
                <textarea name="milestones" rows="3" class="app-input w-full px-3.5 py-2 rounded-2xl text-xs" placeholder="Sign up for race&#10;Complete 5K training&#10;Run 10K practice">${escapeHtml(stepsText)}</textarea>
            </div>
            <div class="flex gap-2.5 pt-1">
                <button type="button" id="goal-modal-cancel" class="btn-secondary flex-1 py-2.5 rounded-full text-sm font-semibold">Cancel</button>
                <button type="submit" class="btn-primary flex-1 py-2.5 rounded-full text-sm">${isEdit ? "Save Changes" : "Create Goal"}</button>
            </div>
        </form>
    `, {
        onMount: (bodyEl) => {
            bodyEl.querySelector("#goal-modal-cancel")?.addEventListener("click", closeModal);
            bodyEl.querySelector("#goal-add-form")?.addEventListener("submit", async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const doneMap = new Map((g.milestones || []).map((s) => [s.title, Boolean(s.done)]));
                const milestones = (fd.get("milestones") || "")
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((title) => ({ title, done: Boolean(doneMap.get(title)) }));

                const payload = {
                    title: fd.get("title").trim(),
                    category: fd.get("category") || "Personal",
                    targetDate: fd.get("targetDate") || "",
                    profileId: fd.get("profileId") || "all",
                    milestones,
                    updatedAt: serverTimestamp()
                };

                if (isEdit) {
                    await updateDoc(householdDocRef(state.householdId, "goals", g.id), payload);
                    showToast("Goal updated!", "success");
                } else {
                    await addDoc(householdCol(state.householdId, "goals"), {
                        ...payload,
                        progress: 0,
                        completed: false,
                        isPrivate: false,
                        createdBy: state.userId,
                        createdAt: serverTimestamp()
                    });
                    showToast("Goal created!", "success");
                }
                closeModal();
            });
        }
    });
}
